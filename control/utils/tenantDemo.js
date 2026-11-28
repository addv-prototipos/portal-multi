// Cuenta de demostración (/control — "Editar empresa", propuesta 3: chip +
// confirmación): marca un tenant como demo/prueba interna sin tocar
// login/plan/facturación real. Acción propia, independiente del submit
// general de "Guardar cambios" (mismo criterio ya usado para Identidad
// visual/Suscripción — ver tenantTema.js/tenantSuscripcion.js), porque la
// confirmación explícita del operador debe aplicarse al instante, sin que
// dependa de que el resto del formulario también se guarde.
//
// Efecto real: control_tenants.tenants.es_demo = 1/0. Los agregados
// cross-tenant que SÍ importan dinero/crecimiento real (financieroResumen.js,
// crecimientoTenantsHistorico, reporte de cupones) filtran con
// WHERE/AND es_demo = 0 — nunca el login, el plan ni el cobro de la propia
// empresa marcada.

const { obtenerPool } = require('../db');
const { validarSlug } = require('./tenant');
const { notificarInvalidacionCache } = require('./notificarBackend');

class ErrorDemoTenant extends Error {
  constructor(motivo, codigo) {
    super(motivo);
    this.name = 'ErrorDemoTenant';
    this.codigo = codigo; // 'validacion' | 'no_encontrado'
  }
}

async function registrarEvento(db, tenantId, tipo, detalle, actor) {
  await db.query(
    `INSERT INTO tenant_eventos (tenant_id, tipo, detalle, actor, creado_en)
     VALUES (?, ?, ?, ?, ?)`,
    [tenantId, tipo, detalle, actor, new Date()]
  );
}

async function marcarDemoTenant(slug, esDemo, { actor, db = obtenerPool() } = {}) {
  const errorSlug = validarSlug(slug);
  if (errorSlug) {
    throw new ErrorDemoTenant(errorSlug, 'validacion');
  }
  const valor = esDemo === true || esDemo === 1 || esDemo === '1' ? 1 : 0;

  const [resultado] = await db.query('UPDATE tenants SET es_demo = ? WHERE slug = ?', [valor, slug]);
  if (resultado.affectedRows === 0) {
    throw new ErrorDemoTenant(`El tenant "${slug}" no existe.`, 'no_encontrado');
  }

  const [filas] = await db.query('SELECT * FROM tenants WHERE slug = ?', [slug]);
  const tenant = filas[0];

  await registrarEvento(
    db,
    tenant.id,
    'demo_actualizado',
    valor ? 'marcada como demo' : 'quitada la marca de demo',
    actor || null
  );

  try {
    await notificarInvalidacionCache(slug);
  } catch (err) {
    console.error(`No se pudo invalidar la caché del backend para "${slug}":`, err.message);
  }

  return tenant;
}

module.exports = { ErrorDemoTenant, marcarDemoTenant };
