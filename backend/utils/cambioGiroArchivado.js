// Cambio de giro con archivado (Arquitectura A, punto en curso) — Segmento
// (d): archivado con ventana de 1 año + restauración de
// productos/ordenes_compra/movimientos_inventario, y el export de Cuentas
// por cobrar pendientes (se pierden al archivar, filosofía "cobra desde
// cero" — este export es la única forma de seguir cobrándolas a mano
// después).
//
// Separado a propósito de cambioGiroLimpieza.js (Segmento b, borrado
// DEFINITIVO sin respaldo) — aquí nada se borra, solo se marca con
// `archivado_giro_en` (estado DISTINTO del soft-delete manual y del
// archivado mensual, ver backend/db.js) para que el job de
// cambioGiroArchivo.js (Segmento a) lo purgue de verdad al año si nadie
// restaura antes. Desde el giro "refaccionaria" son 5 tablas, no 3 —
// compatibilidad_vehiculo/devoluciones se sumaron a TABLAS_ARCHIVABLES
// sin tocar esta función (genérica por diseño). Desde "materiaprima"
// (punto en curso) son 7 — lotes_inventario/precios_volumen se suman
// igual, sin tocar nada de esta lógica. `pedido_productos` NO se agrega
// aquí a propósito: su padre, `pedidos`, nunca estuvo en esta lista (los
// pedidos/cotizaciones son genéricos entre giros, nunca se archivan al
// cambiar de giro) — archivar al hijo sin archivar al padre dejaría un
// estado inconsistente (línea archivada colgando de un pedido activo).
//
// Nota de alcance, sin resolver todavía (reportado, no decidido en
// silencio): la especificación cubre UN solo swap de giro. Si un tenant
// ya tiene un archivo pendiente (de un cambio anterior, aún sin
// restaurar ni purgar) e intenta cambiar de giro OTRA VEZ sin volver al
// giro que archivó, `marcarArchivadoGiro()` rechaza la operación
// (`ErrorArchivoGiroYaPendiente`) en vez de adivinar cómo apilar 2
// generaciones de archivo con un solo juego de columnas por tenant — el
// orquestador (segmento aparte, el que conecta esto al endpoint real)
// debe decidir qué mostrarle al admin en ese caso, no asumirlo aquí.

const { obtenerPoolControl } = require('../db');

const TABLAS_ARCHIVABLES = [
  'productos',
  'ordenes_compra',
  'movimientos_inventario',
  'compatibilidad_vehiculo',
  'devoluciones',
  'lotes_inventario',
  'precios_volumen',
];

class ErrorArchivoGiroYaPendiente extends Error {
  constructor() {
    super(
      'Ya hay datos archivados de un cambio de giro anterior sin restaurar ni vencer. Resuelve eso antes de cambiar de giro otra vez.'
    );
    this.codigo = 'archivo_giro_ya_pendiente';
  }
}

// Marca TODO lo que hoy está activo (archivado_giro_en IS NULL) en las 3
// tablas con la fecha de archivado — "empieza de cero": no filtra por
// antigüedad ni por estado, todo el catálogo/historial actual del giro
// que se abandona queda archivado de un jalón.
async function marcarArchivadoGiro(poolTenant, ahora = new Date()) {
  const [[yaPendiente]] = await poolTenant.query(
    `SELECT (${TABLAS_ARCHIVABLES.map((t) => `(SELECT COUNT(*) FROM ${t} WHERE archivado_giro_en IS NOT NULL)`).join(' + ')}) AS n`
  );
  if (yaPendiente.n > 0) {
    throw new ErrorArchivoGiroYaPendiente();
  }

  const conteos = {};
  for (const tabla of TABLAS_ARCHIVABLES) {
    const [resultado] = await poolTenant.query(
      `UPDATE ${tabla} SET archivado_giro_en = ? WHERE archivado_giro_en IS NULL`,
      [ahora]
    );
    conteos[tabla] = resultado.affectedRows || 0;
  }
  return conteos;
}

// Reversa de marcarArchivadoGiro — vuelve a dejar activo todo lo que
// estaba archivado por este motivo. Nunca toca filas archivadas por el
// cierre mensual (`archivado_en`) ni por soft-delete manual (`activo=0`)
// porque son columnas DISTINTAS.
async function restaurarArchivadoGiro(poolTenant) {
  const conteos = {};
  for (const tabla of TABLAS_ARCHIVABLES) {
    const [resultado] = await poolTenant.query(`UPDATE ${tabla} SET archivado_giro_en = NULL WHERE archivado_giro_en IS NOT NULL`);
    conteos[tabla] = resultado.affectedRows || 0;
  }
  return conteos;
}

// Estado por-tenant en control_tenants (quién archivó qué y cuándo) —
// pool distinto del de arriba, mismo criterio que discoUso.js/
// cambioGiroArchivo.js (backend SÍ tiene CRUD completo ahí).
async function marcarEstadoArchivoGiroEnControl(slug, giroAnterior, ahora = new Date()) {
  await obtenerPoolControl().query(
    `UPDATE tenants
        SET giro_anterior_archivado = ?, giro_archivo_en = ?, giro_aviso_purga_enviado_en = NULL
      WHERE slug = ?`,
    [giroAnterior, ahora, slug]
  );
}

async function limpiarEstadoArchivoGiroEnControl(slug) {
  await obtenerPoolControl().query(
    `UPDATE tenants
        SET giro_anterior_archivado = NULL, giro_archivo_en = NULL, giro_aviso_purga_enviado_en = NULL
      WHERE slug = ?`,
    [slug]
  );
}

function escaparCeldaCSV(valor) {
  const texto = String(valor === null || valor === undefined ? '' : valor);
  if (/[",\n]/.test(texto)) return `"${texto.replace(/"/g, '""')}"`;
  return texto;
}

// Solo lectura — para el modal de impacto (antes del export real).
async function contarCxcPendiente(poolTenant) {
  const [[fila]] = await poolTenant.query(
    "SELECT COUNT(*) AS n FROM ordenes_compra WHERE estado_pago = 'pendiente' AND archivado_giro_en IS NULL"
  );
  return fila.n;
}

// Export descargable UNA SOLA VEZ, en el momento de confirmar el cambio
// de giro — nunca una vista navegable después (ver especificación). Solo
// lo que TODAVÍA no está archivado (si se vuelve a exportar por error
// antes de confirmar dos veces, no repite filas ya archivadas de un
// cambio previo).
async function exportarCxcPendienteCSV(poolTenant) {
  const [filas] = await poolTenant.query(
    `SELECT numero_compra, concepto, nombre_cliente_manual, email, total, monto_cobrado, fecha_vencimiento, creado_en
       FROM ordenes_compra
      WHERE estado_pago = 'pendiente' AND archivado_giro_en IS NULL
      ORDER BY fecha_vencimiento ASC, creado_en ASC`
  );
  const encabezados = ['Folio', 'Concepto', 'Cliente', 'Correo', 'Total', 'Cobrado', 'Saldo', 'Vence', 'Registrada'];
  const datos = filas.map((f) => [
    f.numero_compra || '',
    f.concepto || '',
    f.nombre_cliente_manual || '',
    f.email || '',
    Number(f.total),
    Number(f.monto_cobrado),
    Number(f.total) - Number(f.monto_cobrado),
    f.fecha_vencimiento || '',
    f.creado_en,
  ]);
  const todasLasFilas = [encabezados, ...datos];
  const bom = String.fromCharCode(0xfeff);
  return bom + todasLasFilas.map((fila) => fila.map(escaparCeldaCSV).join(',')).join('\r\n');
}

module.exports = {
  ErrorArchivoGiroYaPendiente,
  TABLAS_ARCHIVABLES,
  marcarArchivadoGiro,
  restaurarArchivadoGiro,
  marcarEstadoArchivoGiroEnControl,
  limpiarEstadoArchivoGiroEnControl,
  contarCxcPendiente,
  exportarCxcPendienteCSV,
};
