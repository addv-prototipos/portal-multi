// Ciclo de vida de tenants ya existentes (segmento 9, movido a este
// contenedor propio en el segmento 9b — ver PROJECT_STATE.md) —
// listar/suspender/reactivar/dar de baja/activar empresas.
// "Activar" (completar el aprovisionamiento físico de una fila en
// "provisioning") es la única transición que este contenedor no puede
// hacer con su propia credencial (`control_app`, sin acceso a
// `tenant_*`) — delega esa parte al backend vía
// notificarBackend.js:activarTenantFisico() (secreto compartido, mismo
// patrón que la invalidación de caché), que la ejecuta con las
// credenciales de aplicación que YA tiene montadas (nunca root — ver el
// endpoint interno en backend/server.js para el detalle completo). El
// CLI `backend/scripts/provisionar-tenant.js` sigue existiendo como
// respaldo manual si ese privilegio llegara a faltar.

const { obtenerPool } = require('../db');
const { notificarInvalidacionCache, activarTenantFisico, eliminarTenantFisico, calcularUsoDiscoFisico, ErrorCalculoDisco } = require('./notificarBackend');
const { registrarAccesoAdmin } = require('./adminAuditoria');
// Cancelación de la suscripción real de Stripe al dar de baja/eliminar
// (punto en curso, bug real encontrado por el usuario: ninguna de las 2
// transiciones tocaba Stripe — la suscripción seguía cobrando para
// siempre aunque el tenant ya no existiera físicamente).
//
// Punto 503 (14 nov 2026, incidente real en producción): el import
// directo de `obtenerStripe` desde `stripePagos.js` SÍ era un require
// circular, solo que de 3 saltos en vez de 2 — `stripePagos.js` importa
// `convertirBorrador` de `onboardingConversion.js`, que a su vez importa
// `obtenerTenantPorSlug`/`activarTenant` de ESTE MISMO archivo. El
// comentario anterior ya reconocía el riesgo de un ciclo de 2 saltos
// (contra `cancelacionSuscripcion.js`) pero no vio este de 3. Según cuál
// de los 3 archivos cargara primero, Node devolvía el `module.exports`
// de `tenantLifecycle.js` A MEDIO LLENAR al resto del ciclo — confirmado
// real: un pago de Stripe confirmado de verdad nunca aprovisionó el
// tenant ("obtenerTenantPorSlug is not a function"), el mismo tipo de
// incidente que originó el punto 465. Fix: duplicar aquí la función
// (5 líneas, ver stripePagos.js:obtenerStripe) en vez de cruzar con ese
// archivo — mismo criterio de "duplicar en vez de cruzar" que ya aplica
// el resto del proyecto, ahora aplicado también a ESTE cruce.
const Stripe = require('stripe');
const { obtenerCredencialesActivas } = require('./stripeModo');
async function obtenerStripeLocal() {
  const { secretKey } = await obtenerCredencialesActivas();
  if (!secretKey) throw new Error('El cobro con Stripe no está configurado todavía.');
  return new Stripe(secretKey);
}

// Días que un tenant permanece en "baja" (Papelera) antes de que
// purgarBajasVencidas() lo borre para siempre — decisión confirmada con
// el usuario junto con el mecanismo de disparo (temporizador propio en
// control/server.js, sin cron externo). Mismo valor usado en el aviso
// del frontend al dar de baja ("tienes 30 días para reactivar").
const DIAS_RETENCION_BAJA = 30;

// Punto en curso (archivado automático de trial vencido sin pago): ventana
// de retención propia, más corta que la baja manual — confirmado
// explícitamente con el usuario (15 días, no los 30 de siempre). Nunca
// cambia DIAS_RETENCION_BAJA, que sigue aplicando a cualquier otra baja.
const DIAS_RETENCION_BAJA_TRIAL_VENCIDO = 15;
const MOTIVO_BAJA_TRIAL_VENCIDO = 'trial_vencido_sin_pago';

// Error tipado para que la capa de rutas distinga "el tenant no existe"
// (404) de "el tenant existe pero no está en un estado válido para esta
// transición" (409) sin tener que volver a consultar la fila.
class ErrorTransicionTenant extends Error {
  constructor(motivo, codigo) {
    super(motivo);
    this.name = 'ErrorTransicionTenant';
    this.codigo = codigo; // 'no_encontrado' | 'estado_invalido'
  }
}

async function registrarEvento(db, tenantId, tipo, detalle, actor) {
  await db.query(
    `INSERT INTO tenant_eventos (tenant_id, tipo, detalle, actor, creado_en)
     VALUES (?, ?, ?, ?, ?)`,
    [tenantId, tipo, detalle, actor, new Date()]
  );
}

async function listarTenants({ estado, q } = {}, db = obtenerPool()) {
  const condiciones = [];
  const parametros = [];
  if (estado) {
    condiciones.push('t.estado = ?');
    parametros.push(estado);
  } else {
    // Sin filtro explícito, "baja" nunca aparece en el listado general —
    // vive solo en Papelera (que sí pide estado='baja' a propósito, ver
    // cargarPapelera() en frontend/control.js). Decisión confirmada con
    // el usuario: la lista de trabajo diario no debe mezclar tenants ya
    // dados de baja con los operativos.
    condiciones.push("t.estado != 'baja'");
  }
  if (q) {
    condiciones.push('(t.slug LIKE ? OR t.nombre_empresa LIKE ?)');
    parametros.push(`%${q}%`, `%${q}%`);
  }
  const where = condiciones.length ? `WHERE ${condiciones.join(' AND ')}` : '';
  const [filas] = await db.query(
    `SELECT t.id, t.slug, t.nombre_empresa, t.estado, t.contacto_email, t.creado_en, t.activado_en, t.suspendido_en, t.baja_en, t.baja_motivo,
            t.es_demo, t.modo_venta,
            t.marca, t.marca_logo_url, t.tema_json,
            t.marca_lookfeel_habilitado, t.max_usuarios,
            t.plan_id, t.plan_actualizado_en, p.nombre AS plan_nombre,
            t.facturacion_habilitada, t.portal_clientes_habilitado, t.sucursales_habilitado,
            t.disco_cuota_mb, t.disco_bytes_usados_cache, t.disco_cache_actualizado_en,
            t.disco_upscale_mb, t.usuarios_upscale,
            t.suscripcion_en_prueba, t.suscripcion_dias_prueba, t.suscripcion_prueba_inicia_en,
            t.suscripcion_ciclo, t.suscripcion_ciclo_inicia_en, t.suscripcion_expira_en, t.suscripcion_estatus, t.suscripcion_origen
     FROM tenants t LEFT JOIN planes p ON p.id = t.plan_id
     ${where}
     ORDER BY t.creado_en DESC`,
    parametros
  );
  return filas;
}

async function obtenerTenantPorSlug(slug, db = obtenerPool()) {
  const [filas] = await db.query(
    `SELECT id, slug, nombre_empresa, estado, contacto_email, creado_en, activado_en, suspendido_en, baja_en, stripe_subscription_id
     FROM tenants WHERE slug = ?`,
    [slug]
  );
  return filas[0] || null;
}

// Best-effort: cancelar la suscripción real NUNCA debe tumbar la
// transición de baja/eliminación que el operador ya pidió — un hipo de
// la API de Stripe se reporta en el resultado para que quede visible en
// /control, pero jamás revierte lo que ya se aplicó en la BD.
async function cancelarSuscripcionBestEffort(stripeSubscriptionId, { inmediato }) {
  if (!stripeSubscriptionId) return null;
  try {
    const stripe = await obtenerStripeLocal();
    if (inmediato) {
      await stripe.subscriptions.cancel(stripeSubscriptionId);
      return 'inmediato';
    }
    await stripe.subscriptions.update(stripeSubscriptionId, { cancel_at_period_end: true });
    return 'al_corte';
  } catch (err) {
    console.error(`No se pudo cancelar la suscripción de Stripe (${stripeSubscriptionId}):`, err.message);
    return 'error';
  }
}

// Aplica una transición de estado con guarda atómica en el propio UPDATE
// (WHERE slug=? AND estado IN (...)) en vez de SELECT-luego-UPDATE, para
// que una condición de carrera entre dos acciones concurrentes sobre el
// mismo tenant no aplique una transición inválida. affectedRows === 0
// distingue "no existe" de "existe pero en el estado equivocado" con una
// consulta de más, solo cuando hace falta el mensaje de error exacto.
//
// notificarInvalidacionCache(slug) es fire-and-forget a propósito: si
// falla (backend no alcanzable), el estado en BD ya quedó correcto — en
// el peor caso, la caché de tenant del backend tarda su TTL normal
// (hasta 45s) en corregirse sola, degradando con gracia en vez de
// tumbar una transición que sí se aplicó.
// `camposExtra` (opcional): columnas adicionales a setear en el MISMO
// UPDATE atómico — ej. baja_motivo al archivar por trial vencido sin
// pago. Nunca una segunda query separada: evita una ventana donde el
// estado ya cambió pero el motivo todavía no, visible a una lectura
// concurrente justo en medio.
async function aplicarTransicion(db, { slug, estadosOrigen, estadoDestino, columnaTimestamp, tipoEvento, actor, camposExtra = {} }) {
  const nombresExtra = Object.keys(camposExtra);
  const asignacionesExtra = nombresExtra.map((c) => `${c} = ?`).join(', ');
  const [resultado] = await db.query(
    `UPDATE tenants SET estado = ?, ${columnaTimestamp} = NOW()${asignacionesExtra ? ', ' + asignacionesExtra : ''} WHERE slug = ? AND estado IN (${estadosOrigen.map(() => '?').join(',')})`,
    [estadoDestino, ...nombresExtra.map((c) => camposExtra[c]), slug, ...estadosOrigen]
  );

  if (resultado.affectedRows === 0) {
    const tenant = await obtenerTenantPorSlug(slug, db);
    if (!tenant) {
      throw new ErrorTransicionTenant(`El tenant "${slug}" no existe.`, 'no_encontrado');
    }
    throw new ErrorTransicionTenant(
      `El tenant "${slug}" está en estado "${tenant.estado}", no se puede pasar a "${estadoDestino}" desde ahí.`,
      'estado_invalido'
    );
  }

  const tenant = await obtenerTenantPorSlug(slug, db);
  await registrarEvento(db, tenant.id, tipoEvento, `estado -> ${estadoDestino}`, actor);
  notificarInvalidacionCache(slug).catch((err) =>
    console.error('No se pudo notificar al backend para invalidar la caché de tenant:', err.message)
  );
  return tenant;
}

// A diferencia de aplicarTransicion() (guarda atómica en un solo UPDATE),
// "activar" necesita un paso intermedio que SÍ puede fallar (crear la
// base de datos física en el backend) — por eso se verifica el estado
// ANTES de intentarlo, en vez de confiar solo en el UPDATE con guarda:
// si el paso físico falla, no debe quedar ninguna escritura a medias en
// `tenants`. Sigue siendo seguro ante 2 clics concurrentes: si ambos
// pasan la verificación y ambos llaman a activarTenantFisico() (CREATE
// DATABASE IF NOT EXISTS es idempotente, inofensivo repetirlo), solo uno
// gana la carrera del UPDATE atómico de aplicarTransicion() — el otro
// recibe 409 "ya no está en provisioning", nunca una doble aplicación.
async function activarTenant(slug, { actor } = {}, db = obtenerPool()) {
  const tenant = await obtenerTenantPorSlug(slug, db);
  if (!tenant) {
    throw new ErrorTransicionTenant(`El tenant "${slug}" no existe.`, 'no_encontrado');
  }
  if (tenant.estado !== 'provisioning') {
    throw new ErrorTransicionTenant(
      `El tenant "${slug}" está en estado "${tenant.estado}", no se puede activar desde ahí (solo aplica a "Provisionando").`,
      'estado_invalido'
    );
  }

  try {
    await activarTenantFisico(slug);
  } catch (err) {
    throw new ErrorTransicionTenant(
      err.message || 'No se pudo crear la base de datos del tenant.',
      'error_fisico'
    );
  }

  return aplicarTransicion(db, {
    slug,
    estadosOrigen: ['provisioning'],
    estadoDestino: 'activo',
    columnaTimestamp: 'activado_en',
    tipoEvento: 'alta_completada',
    actor,
  });
}

async function suspenderTenant(slug, { actor } = {}, db = obtenerPool()) {
  return aplicarTransicion(db, {
    slug,
    estadosOrigen: ['activo'],
    estadoDestino: 'suspendido',
    columnaTimestamp: 'suspendido_en',
    tipoEvento: 'suspension',
    actor,
  });
}

async function reactivarTenant(slug, { actor } = {}, db = obtenerPool()) {
  return aplicarTransicion(db, {
    slug,
    estadosOrigen: ['suspendido', 'baja'],
    estadoDestino: 'activo',
    columnaTimestamp: 'activado_en',
    tipoEvento: 'reactivacion',
    actor,
    // Limpia baja_motivo siempre (inofensivo si ya era NULL) — sin esto,
    // un tenant reactivado desde el pago del link de 15 días quedaría con
    // baja_motivo='trial_vencido_sin_pago' residual, y si algún día vuelve
    // a archivarse MANUALMENTE (operador, sin motivo explícito) heredaría
    // por accidente el umbral corto de 15 días en vez del global de 30.
    camposExtra: { baja_motivo: null },
  });
}

// `motivo` (opcional): NULL/omitido = baja manual del operador desde
// /control (sigue aplicando DIAS_RETENCION_BAJA, 30 días). Un motivo
// explícito identifica una causa automática con su propio umbral de
// retención — ver purgarBajasVencidas() más abajo, nunca toca el global.
async function darDeBajaTenant(slug, { actor, motivo = null } = {}, db = obtenerPool()) {
  // No-destructivo por diseño: solo cambia "estado" — NUNCA borra la base
  // de datos tenant_<slug> ni su prefijo en MinIO. Mismo espíritu que
  // cutover-tenant-piloto.js, que tampoco toca nunca los datos origen.
  const tenant = await aplicarTransicion(db, {
    slug,
    estadosOrigen: ['activo', 'suspendido'],
    estadoDestino: 'baja',
    columnaTimestamp: 'baja_en',
    tipoEvento: 'baja',
    actor,
    camposExtra: motivo ? { baja_motivo: motivo } : {},
  });

  // Cancela la suscripción real AL CORTE (nunca de inmediato) — "baja"
  // sigue siendo reversible y el tenant ya pagó el periodo en curso;
  // decisión explícita del usuario (punto en curso, bug real: Stripe
  // seguía cobrando para siempre aunque el tenant se diera de baja).
  tenant.stripeCancelado = await cancelarSuscripcionBestEffort(tenant.stripe_subscription_id, { inmediato: false });
  return tenant;
}

// Elimina un tenant PARA SIEMPRE (punto 345, "papelera") — DROP DATABASE
// + purga de MinIO + borrado de sus filas en control_tenants
// (tenants/tenant_eventos/api_credenciales). Candado de seguridad:
// SOLO se puede eliminar desde "baja" (fin de la relación comercial ya
// confirmado antes) o desde "provisioning" (nunca hubo alta real que
// cerrar, así que no tiene sentido obligarlo a pasar por baja/papelera
// primero — decisión confirmada con el usuario) — nunca directo desde
// "activo"/"suspendido", pasos deliberados para algo irreversible.
//
// `control_app` no tiene privilegio DELETE (angosto a propósito, ver
// control/scripts/ensureSchema.js) — ni para las filas de aquí ni para
// nada físico, así que TODO el borrado (base de datos + archivos + las
// 3 tablas de control) se delega al backend en una sola llamada
// (eliminarTenantFisico → POST /internal/eliminar-tenant/:slug, que
// hace su propia verificación atómica de "sigue en baja" antes de
// borrar nada — nunca confía ciegamente en lo que ya revisó control).
// admin_auditoria NUNCA se toca — se conserva como rastro histórico, a
// petición explícita del usuario.
async function eliminarTenantDefinitivo(slug, { actor } = {}, db = obtenerPool()) {
  const tenant = await obtenerTenantPorSlug(slug, db);
  if (!tenant) {
    throw new ErrorTransicionTenant(`El tenant "${slug}" no existe.`, 'no_encontrado');
  }
  if (!['baja', 'provisioning'].includes(tenant.estado)) {
    throw new ErrorTransicionTenant(
      `El tenant "${slug}" está en estado "${tenant.estado}", no se puede eliminar desde ahí (solo aplica a "Baja" o "Provisionando").`,
      'estado_invalido'
    );
  }

  // Cancela la suscripción real DE INMEDIATO — ya no queda ningún
  // servicio que seguir cobrando, la base de datos física se borra en
  // este mismo paso; decisión explícita del usuario (punto en curso).
  // Se intenta ANTES del borrado físico (si Stripe tarda/falla, mejor
  // saberlo con el tenant todavía identificable que después).
  tenant.stripeCancelado = await cancelarSuscripcionBestEffort(tenant.stripe_subscription_id, { inmediato: true });

  try {
    await eliminarTenantFisico(slug);
  } catch (err) {
    throw new ErrorTransicionTenant(
      err.message || 'No se pudo eliminar la base de datos del tenant.',
      'error_fisico'
    );
  }

  return tenant;
}

// Vacía TODA la papelera de una sentada — llama a eliminarTenantDefinitivo
// una vez por cada tenant en "baja", secuencial (nunca en paralelo: N
// DROP DATABASE simultáneos son innecesariamente pesados para MySQL). Un
// tenant que falla NO detiene a los demás — se acumula en `fallidos` y
// se sigue con el resto, para que un solo error no deje la papelera a
// medio vaciar sin ninguna explicación de qué sí y qué no.
async function vaciarPapelera({ actor } = {}, db = obtenerPool()) {
  const enBaja = await listarTenants({ estado: 'baja' }, db);
  const eliminados = [];
  const fallidos = [];
  for (const t of enBaja) {
    try {
      await eliminarTenantDefinitivo(t.slug, { actor }, db);
      eliminados.push(t.slug);
    } catch (err) {
      fallidos.push({ slug: t.slug, error: err.message });
    }
  }
  return { eliminados, fallidos };
}

// Purga automática a los DIAS_RETENCION_BAJA días en "baja" (propuesta
// confirmada con el usuario) — llamada desde un temporizador propio en
// control/server.js (iniciar()), nunca desde una request HTTP normal, así
// que NO pasa por el middleware de auditoría de ruta: cada eliminación
// exitosa se registra a mano en admin_auditoria aquí mismo (actor
// 'sistema:purga-automatica-30d'), porque sin eso la purga automática de
// datos de cliente quedaría sin rastro una vez que la fila del tenant
// (y sus tenant_eventos) desaparece junto con ella. Reutiliza
// eliminarTenantDefinitivo() — mismo candado atómico, mismo borrado
// completo (BD + MinIO + 3 tablas) que el botón manual, cero lógica
// duplicada. Un tenant que falla no detiene a los demás (mismo criterio
// que vaciarPapelera).
async function purgarBajasVencidas(db = obtenerPool()) {
  const ACTOR_PURGA = 'sistema:purga-automatica-30d';
  const enBaja = await listarTenants({ estado: 'baja' }, db);
  const ahora = Date.now();
  // Umbral por motivo (punto en curso): trial vencido sin pago se purga a
  // los DIAS_RETENCION_BAJA_TRIAL_VENCIDO (15) días — cualquier otro
  // motivo (incluido NULL, la baja manual del operador de siempre) sigue
  // en DIAS_RETENCION_BAJA (30), sin tocar esa constante global.
  const limiteMsPara = (t) =>
    (t.baja_motivo === MOTIVO_BAJA_TRIAL_VENCIDO ? DIAS_RETENCION_BAJA_TRIAL_VENCIDO : DIAS_RETENCION_BAJA) *
    24 * 60 * 60 * 1000;
  // baja_en llega como 'YYYY-MM-DD HH:MM:SS' (dateStrings:true, guardado
  // en UTC, sin indicador de zona en el texto) — `new Date()` a secas lo
  // interpretaría como hora LOCAL del proceso, no UTC. En este contenedor
  // probablemente da lo mismo (TZ=UTC por default), pero no hay que
  // confiar en eso: mismo gotcha de fechas documentado en CLAUDE.md,
  // resuelto igual que en frontend/control.js (instanteUtc()).
  const instanteUtc = (fechaHora) => {
    const texto = String(fechaHora);
    return new Date(texto.endsWith('Z') ? texto : `${texto.replace(' ', 'T')}Z`);
  };
  const vencidos = enBaja.filter((t) => t.baja_en && ahora - instanteUtc(t.baja_en).getTime() >= limiteMsPara(t));

  const eliminados = [];
  const fallidos = [];
  for (const t of vencidos) {
    try {
      await eliminarTenantDefinitivo(t.slug, { actor: ACTOR_PURGA }, db);
      eliminados.push(t.slug);
      await registrarAccesoAdmin(
        {
          actor: ACTOR_PURGA,
          mecanismo: 'admin_users',
          perfil: 'super',
          tenantSlug: t.slug,
          metodo: 'AUTO',
          ruta: '/internal/purga-automatica-30d',
          estatus: 200,
        },
        db
      ).catch((err) => console.error('No se pudo auditar la purga automática:', err.message));
    } catch (err) {
      fallidos.push({ slug: t.slug, error: err.message });
    }
  }
  return { eliminados, fallidos };
}

// Punto 347 (gobierno de funcionalidades): recalcula el uso real de disco
// de un tenant — le pide al backend que sume los bytes en MinIO (única
// credencial que los tiene, ver notificarBackend.js) y guarda el
// resultado en caché. Nunca se llama en el camino de una request normal
// de otra ruta — solo bajo demanda del botón "Recalcular" en /control.
async function recalcularUsoDisco(slug, { actor } = {}, db = obtenerPool()) {
  const tenant = await obtenerTenantPorSlug(slug, db);
  if (!tenant) {
    throw new ErrorTransicionTenant(`El tenant "${slug}" no existe.`, 'no_encontrado');
  }

  const bytes = await calcularUsoDiscoFisico(slug); // propaga ErrorCalculoDisco si falla — nunca escribe 0 a ciegas

  const ahora = new Date();
  await db.query('UPDATE tenants SET disco_bytes_usados_cache = ?, disco_cache_actualizado_en = ? WHERE id = ?', [
    bytes,
    ahora,
    tenant.id,
  ]);
  await registrarEvento(db, tenant.id, 'disco_recalculado', `disco_bytes_usados_cache: ${bytes}`, actor || null);

  return { ...tenant, disco_bytes_usados_cache: bytes, disco_cache_actualizado_en: ahora };
}

module.exports = {
  ErrorTransicionTenant,
  listarTenants,
  obtenerTenantPorSlug,
  activarTenant,
  suspenderTenant,
  reactivarTenant,
  darDeBajaTenant,
  eliminarTenantDefinitivo,
  vaciarPapelera,
  purgarBajasVencidas,
  DIAS_RETENCION_BAJA,
  DIAS_RETENCION_BAJA_TRIAL_VENCIDO,
  MOTIVO_BAJA_TRIAL_VENCIDO,
  recalcularUsoDisco,
  ErrorCalculoDisco,
};
