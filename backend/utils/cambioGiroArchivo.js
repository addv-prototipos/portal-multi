// Cambio de giro con archivado (Arquitectura A, punto en curso) — Segmento
// (a): esquema + job de purga/aviso. El resto del flujo (qué se marca
// como archivado al confirmar un cambio de giro) se construye en
// segmentos posteriores; este archivo solo gobierna lo que pasa DESPUÉS
// de que algo ya quedó archivado.
//
// Vive en backend/ (no en control/) porque la ejecución real (borrar
// filas dentro de la BD de CADA tenant) solo es posible desde aquí —
// control/ nunca tiene acceso a bases `tenant_*`. El estado por-tenant
// (qué giro se archivó y cuándo) sí vive en `control_tenants.tenants`
// (columnas `giro_anterior_archivado`/`giro_archivo_en`/
// `giro_aviso_purga_enviado_en`, ver control/scripts/ensureSchema.js) —
// el usuario "app" de backend SÍ tiene CRUD completo ahí (confirmado en
// backend/scripts/lib/controlDb.js: sin DROP, pero con SELECT/UPDATE),
// así que esto se lee/escribe directo, sin ninguna llamada HTTP interna
// nueva — mismo patrón ya usado por discoUso.js/tenantContext.js contra
// `obtenerPoolControl()`.
//
// Mismo patrón de scheduler que ejecutarLimpiezaAutomatica()/
// ejecutarCierreMensualAutomatico() (ver server.js): se dispara al
// arrancar y cada hora, nunca cron de sistema operativo. Con la ventana
// medida en días (3 días de aviso, 365 de purga) una vez por hora es más
// que suficiente, no hace falta mayor frecuencia.

const { obtenerPoolControl, obtenerPoolTenant, ejecutarComoTenant } = require('../db');
const { construirCorreoBase, formatearParrafosCuerpo, MARCA_DEFECTO } = require('./correoMarca');
const { enviarCorreo } = require('./email');

const DIAS_VENTANA_RESTAURACION = 365;
const DIAS_ANTES_DE_AVISAR = 3;
const UMBRAL_AVISO_DIAS = DIAS_VENTANA_RESTAURACION - DIAS_ANTES_DE_AVISAR;

function diasTranscurridos(fecha, ahora) {
  const ms = ahora.getTime() - new Date(fecha).getTime();
  return ms / (24 * 60 * 60 * 1000);
}

// Exportada aparte de ejecutarPurgaGiroAutomatica() para que las pruebas
// unitarias prueben el cálculo de umbrales sin BD real (ver spec del
// prompt de implementación: "unitarias cubren el cálculo de la fecha de
// purga").
function calcularAccionGiro({ giroArchivoEn, avisoPurgaEnviadoEn }, ahora = new Date()) {
  if (!giroArchivoEn) return 'ninguna';
  const dias = diasTranscurridos(giroArchivoEn, ahora);
  if (dias >= DIAS_VENTANA_RESTAURACION) return 'purgar';
  if (dias >= UMBRAL_AVISO_DIAS && !avisoPurgaEnviadoEn) return 'avisar';
  return 'ninguna';
}

async function obtenerAdminsParaAviso(poolTenant) {
  const [filas] = await poolTenant.query(
    "SELECT email, nombre FROM usuarios WHERE perfil = 'administrador' AND activo = 1 AND email IS NOT NULL AND email <> ''"
  );
  return filas;
}

async function enviarAvisoPurgaGiro({ slug, giroAnterior, destinatarios }) {
  const { html, texto } = construirCorreoBase({
    marca: MARCA_DEFECTO,
    eyebrow: 'Aviso importante',
    titulo: 'En 3 días se borra definitivamente tu historial del giro anterior',
    parrafos: formatearParrafosCuerpo(
      `Cambiaste el giro de tu negocio hace casi un año (venías de "${giroAnterior}"). ` +
        'El catálogo, las ventas y el historial de inventario de ese giro anterior se ' +
        'archivaron en ese momento y están a punto de borrarse de forma permanente. ' +
        `Si quieres recuperarlos, elige de nuevo el giro "${giroAnterior}" antes de que ` +
        'pasen 3 días — después de eso ya no será posible restaurarlos (las imágenes de ' +
        'producto de ese giro ya se habían eliminado desde el cambio, no se recuperan).'
    ),
  });
  for (const admin of destinatarios) {
    await enviarCorreo({
      destinatario: admin.email,
      asunto: 'Aviso: tu historial de giro anterior se borra en 3 días',
      cuerpo: texto,
      html,
    });
  }
}

async function purgarArchivadoGiro(poolTenant) {
  const [resProductos] = await poolTenant.query('DELETE FROM productos WHERE archivado_giro_en IS NOT NULL');
  const [resOrdenes] = await poolTenant.query('DELETE FROM ordenes_compra WHERE archivado_giro_en IS NOT NULL');
  const [resMovimientos] = await poolTenant.query(
    'DELETE FROM movimientos_inventario WHERE archivado_giro_en IS NOT NULL'
  );
  return {
    productos: resProductos.affectedRows || 0,
    ordenes: resOrdenes.affectedRows || 0,
    movimientos: resMovimientos.affectedRows || 0,
  };
}

let purgaGiroEnCurso = false;

async function ejecutarPurgaGiroAutomatica() {
  if (purgaGiroEnCurso) return;
  purgaGiroEnCurso = true;
  try {
    const poolControl = obtenerPoolControl();
    const [tenants] = await poolControl.query(
      `SELECT slug, db_host, db_name, db_user, giro_anterior_archivado, giro_archivo_en, giro_aviso_purga_enviado_en
         FROM tenants
        WHERE giro_archivo_en IS NOT NULL`
    );
    const ahora = new Date();
    for (const tenant of tenants) {
      const accion = calcularAccionGiro(
        { giroArchivoEn: tenant.giro_archivo_en, avisoPurgaEnviadoEn: tenant.giro_aviso_purga_enviado_en },
        ahora
      );
      if (accion === 'ninguna') continue;
      try {
        const poolTenant = obtenerPoolTenant({
          slug: tenant.slug,
          host: tenant.db_host,
          port: Number(process.env.DB_PORT || 3306),
          user: tenant.db_user,
          password: process.env.DB_PASSWORD,
          database: tenant.db_name,
        });
        if (accion === 'avisar') {
          const destinatarios = await ejecutarComoTenant(poolTenant, () => obtenerAdminsParaAviso(poolTenant));
          if (destinatarios.length > 0) {
            await enviarAvisoPurgaGiro({
              slug: tenant.slug,
              giroAnterior: tenant.giro_anterior_archivado,
              destinatarios,
            });
          }
          await poolControl.query('UPDATE tenants SET giro_aviso_purga_enviado_en = ? WHERE slug = ?', [
            ahora,
            tenant.slug,
          ]);
        } else if (accion === 'purgar') {
          await ejecutarComoTenant(poolTenant, () => purgarArchivadoGiro(poolTenant));
          await poolControl.query(
            `UPDATE tenants
                SET giro_anterior_archivado = NULL, giro_archivo_en = NULL, giro_aviso_purga_enviado_en = NULL
              WHERE slug = ?`,
            [tenant.slug]
          );
          console.log(`Cambio de giro: purga definitiva aplicada para el tenant "${tenant.slug}".`);
        }
      } catch (err) {
        console.error(`Error en el job de cambio de giro para el tenant "${tenant.slug}":`, err.message);
      }
    }
  } catch (err) {
    console.error('Error general en ejecutarPurgaGiroAutomatica:', err.message);
  } finally {
    purgaGiroEnCurso = false;
  }
}

module.exports = {
  calcularAccionGiro,
  purgarArchivadoGiro,
  ejecutarPurgaGiroAutomatica,
  DIAS_VENTANA_RESTAURACION,
  DIAS_ANTES_DE_AVISAR,
};
