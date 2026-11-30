// Reactivación de un tenant archivado por trial vencido sin pago (o pago
// desde el muro de /admin mientras sigue 'activo' pero bloqueado, antes
// de que el job lo archive) — mismo Checkout Session hosted de Stripe
// para ambos caminos, mismo webhook handler. El link de 15 días que llega
// por correo NUNCA pasa por /admin ni por el candado anti-enumeración de
// slugs (ver CLAUDE.md, punto 422: cualquier estado != 'activo' responde
// 404 genérico) — usa un token propio, público, independiente de
// cualquier sesión de administrador.

const crypto = require('crypto');
const { obtenerPool } = require('../db');
const { obtenerStripe, montoCentavos, obtenerTaxRateIva, APP_BASE_URL } = require('./stripePagos');
const { reactivarTenant, darDeBajaTenant, MOTIVO_BAJA_TRIAL_VENCIDO } = require('./tenantLifecycle');
const { enviarCorreoBase } = require('./notificarBackend');
const { sumarCiclo } = require('./tenantSuscripcion');

class ErrorReactivacion extends Error {
  constructor(motivo, codigo) {
    super(motivo);
    this.name = 'ErrorReactivacion';
    this.codigo = codigo; // 'no_encontrado' | 'token_invalido' | 'validacion'
  }
}

// Medianoche (inicio de día) en CDMX del día SIGUIENTE a `expiraEn` —
// mismo instante en que evaluarBloqueoSuscripcion() empezaría a
// bloquear localmente (hoyStr > expiraEnSoloDia, ver
// backend/utils/suscripcionTenant.js) — Stripe cobra EXACTO cuando el
// bloqueo local arrancaría, ni antes ni después. México abolió el
// horario de verano en 2022, así que un offset fijo UTC-6 es seguro
// aquí (nunca se corre por DST).
function trialEndUnixDesdeFecha(expiraEnYYYYMMDD) {
  const [anio, mes, dia] = expiraEnYYYYMMDD.split('-').map(Number);
  const inicioDiaSiguienteUTC = Date.UTC(anio, mes - 1, dia + 1, 6, 0, 0); // 00:00 CDMX = 06:00 UTC
  return Math.floor(inicioDiaSiguienteUTC / 1000);
}

// Vigencia del link de correo — mismo número que
// DIAS_RETENCION_BAJA_TRIAL_VENCIDO hoy, pero una constante propia a
// propósito: son dos conceptos distintos (cuándo deja de servir el link
// vs. cuándo se purga el tenant) que solo COINCIDEN en valor por ahora.
const DIAS_VIGENCIA_TOKEN = 15;

function generarToken() {
  return crypto.randomBytes(24).toString('hex');
}

// Mismo criterio de zona fija ya usado en backend/utils/suscripcionTenant.js
// y control/utils/tenantSuscripcion.js — esto es administrativo (cuándo
// vence un trial/token), no un corte financiero por tenant.
function hoyYYYYMMDD(zonaHoraria = 'America/Mexico_City') {
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: zonaHoraria,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const obj = {};
  for (const parte of partes) obj[parte.type] = parte.value;
  return `${obj.year}-${obj.month}-${obj.day}`;
}

// Reusa un token vigente si ya hay uno sin usar y sin vencer — nunca
// genera uno nuevo en cada llamada, para que reintentar (ej. un futuro
// recordatorio) no invalide un link que el cliente ya tenía abierto.
async function obtenerOCrearTokenReactivacion(tenantId, db = obtenerPool()) {
  const ahora = new Date();
  const [vigentes] = await db.query(
    `SELECT token FROM reactivacion_tokens WHERE tenant_id = ? AND usado_en IS NULL AND expira_en > ? ORDER BY creado_en DESC LIMIT 1`,
    [tenantId, ahora]
  );
  if (vigentes.length > 0) return vigentes[0].token;
  const token = generarToken();
  const expiraEn = new Date(ahora.getTime() + DIAS_VIGENCIA_TOKEN * 24 * 60 * 60 * 1000);
  await db.query(
    `INSERT INTO reactivacion_tokens (tenant_id, token, expira_en, creado_en) VALUES (?, ?, ?, ?)`,
    [tenantId, token, expiraEn, ahora]
  );
  return token;
}

async function validarToken(token, db = obtenerPool()) {
  const [filas] = await db.query(
    `SELECT rt.id, rt.tenant_id, rt.expira_en, rt.usado_en, t.slug, t.nombre_empresa
       FROM reactivacion_tokens rt JOIN tenants t ON t.id = rt.tenant_id
      WHERE rt.token = ?`,
    [token]
  );
  const fila = filas[0];
  if (!fila) throw new ErrorReactivacion('Este link no es válido.', 'token_invalido');
  if (fila.usado_en) throw new ErrorReactivacion('Este link ya se usó — tu cuenta ya debería estar activa. Si no es así, contáctanos.', 'token_invalido');
  if (new Date(fila.expira_en).getTime() < Date.now()) {
    throw new ErrorReactivacion('Este link ya venció.', 'token_invalido');
  }
  return fila;
}

// Resuelve el precio real del plan YA asignado al tenant (nunca un monto
// que llegue de fuera) — mismo criterio que crearCheckoutSession() del
// onboarding (stripePagos.js), adaptado: aquí el plan no viene de un
// borrador, viene de `tenants.plan_id` (el operador ya se lo asignó al
// dar de alta manual).
async function crearCheckoutSessionReactivacion(tenantId, { db = obtenerPool() } = {}) {
  const [filas] = await db.query(
    `SELECT t.id, t.slug, t.nombre_empresa, t.plan_id, t.suscripcion_ciclo,
            t.suscripcion_estatus, t.suscripcion_expira_en,
            p.nombre AS plan_nombre, p.precio_mensual, p.precio_anual
       FROM tenants t LEFT JOIN planes p ON p.id = t.plan_id
      WHERE t.id = ?`,
    [tenantId]
  );
  const tenant = filas[0];
  if (!tenant) throw new ErrorReactivacion('Empresa no encontrada.', 'no_encontrado');
  if (!tenant.plan_id) {
    throw new ErrorReactivacion('Esta empresa no tiene un plan asignado todavía — asígnalo desde /control antes de poder cobrar.', 'validacion');
  }
  const ciclo = tenant.suscripcion_ciclo === 'anual' ? 'anual' : 'mensual';
  const precio = ciclo === 'anual' ? tenant.precio_anual : tenant.precio_mensual;
  if (precio === null || precio === undefined) {
    throw new ErrorReactivacion('Este plan todavía no tiene un precio configurado. Contacta a soporte.', 'validacion');
  }

  const stripe = await obtenerStripe();
  const intervaloStripe = ciclo === 'anual' ? 'year' : 'month';
  const intervaloNombre = ciclo === 'anual' ? 'año' : 'mes';

  // Mismo criterio ya documentado en el proyecto: el Price nunca vive en
  // el catálogo de Stripe, se arma al vuelo (price_data) con el precio
  // real resuelto arriba — el Product/Price que Stripe genera es efímero.
  // `precio` es el NETO sin IVA — el Tax Rate real suma el 16% (ver
  // stripePagos.js:obtenerTaxRateIva), nunca un monto recalculado aquí.
  const taxRateId = await obtenerTaxRateIva(stripe);

  // Punto en curso (prueba gratis de 10 días): si el tenant TODAVÍA está
  // en prueba y no ha vencido, este checkout es "agregar método de pago"
  // (día 7-9), no una reactivación real — Stripe no debe cobrar hoy,
  // solo guardar la tarjeta y programar el primer cobro para el mismo
  // instante en que la prueba terminaría localmente. Si ya venció o el
  // estatus es otro (vencida/cancelada/pendiente, el caso real de
  // reactivación), se cobra de inmediato como siempre — sin trial_end.
  let trialEnd = null;
  if (tenant.suscripcion_estatus === 'prueba' && tenant.suscripcion_expira_en) {
    const expiraEnStr = String(tenant.suscripcion_expira_en).slice(0, 10);
    const candidato = trialEndUnixDesdeFecha(expiraEnStr);
    if (candidato * 1000 > Date.now()) trialEnd = candidato;
  }

  const subscriptionData = { metadata: { tipo: 'reactivacion', tenantId: String(tenant.id) } };
  if (trialEnd) subscriptionData.trial_end = trialEnd;

  const session = await stripe.checkout.sessions.create({
    mode: 'subscription',
    allow_promotion_codes: true,
    line_items: [
      {
        price_data: {
          currency: 'mxn',
          unit_amount: montoCentavos(precio),
          recurring: { interval: intervaloStripe },
          product_data: { name: `Clarvo — ${tenant.plan_nombre || 'tu plan'} (${intervaloNombre})` },
        },
        tax_rates: [taxRateId],
        quantity: 1,
      },
    ],
    metadata: { tipo: 'reactivacion', tenantId: String(tenant.id) },
    subscription_data: subscriptionData,
    success_url: `${APP_BASE_URL}/${tenant.slug}/admin?reactivado=1`,
    cancel_url: `${APP_BASE_URL}/${tenant.slug}/admin`,
  });

  return { checkoutUrl: session.url, sessionId: session.id };
}

// Entry point del link público (token del correo) — valida y arma el
// Checkout en un solo paso, para que el router de server.js solo tenga
// que hacer el redirect.
async function crearCheckoutSessionDesdeToken(token, db = obtenerPool()) {
  const fila = await validarToken(token, db);
  return crearCheckoutSessionReactivacion(fila.tenant_id, { db });
}

// "Generar link de pago" de /control (requerimiento documentado en el
// punto 417, "Generar link de pago debe crear una Payment Link real y
// guardarla/reenviarla"): mismo mecanismo de Checkout recurrente que
// reactivación — aquí la diferencia es que el alta la hace un operador de
// ADDV (no self-service) y la entrega es copiar/pegar manual, no correo.
// Reusa crearCheckoutSessionReactivacion tal cual, nunca duplica la
// resolución de precio/IVA/tax rate.
//
// "Ciclo de facturación" NUNCA puede quedar "Sin configurar" al generar
// (decisión explícita del usuario) — a diferencia de
// crearCheckoutSessionReactivacion(), que por compatibilidad con
// tenants viejos sin este campo asume 'mensual' en silencio si viene
// NULL, aquí se bloquea con un error claro para que el operador guarde un
// ciclo real primero.
//
// El checkout session se reusa mientras siga 'open' (persistido en
// `stripe_checkout_session_id_pendiente`) — evita generar una Payment
// Link nueva en Stripe cada vez que el operador vuelve a dar clic. No se
// limpia al pagar (decisión explícita del usuario, "no es necesario
// guardarlo" más allá de eso) — queda obsoleta sola en cuanto Stripe la
// marca 'complete'/'expired', el siguiente clic la detecta y regenera.
async function obtenerOCrearLinkPagoTenant(slug, { db = obtenerPool() } = {}) {
  const [filas] = await db.query(
    'SELECT id, suscripcion_ciclo, stripe_checkout_session_id_pendiente FROM tenants WHERE slug = ?',
    [slug]
  );
  const tenant = filas[0];
  if (!tenant) throw new ErrorReactivacion('Empresa no encontrada.', 'no_encontrado');
  if (tenant.suscripcion_ciclo !== 'mensual' && tenant.suscripcion_ciclo !== 'anual') {
    throw new ErrorReactivacion(
      'Selecciona un ciclo de facturación (mensual o anual) y guarda la suscripción antes de generar el link.',
      'validacion'
    );
  }

  if (tenant.stripe_checkout_session_id_pendiente) {
    try {
      const stripe = await obtenerStripe();
      const sesionExistente = await stripe.checkout.sessions.retrieve(tenant.stripe_checkout_session_id_pendiente);
      if (sesionExistente.status === 'open') {
        return { checkoutUrl: sesionExistente.url };
      }
    } catch (err) {
      // Session id viejo/inválido en Stripe — se regenera abajo, nunca
      // tronar por esto.
    }
  }

  const { checkoutUrl, sessionId } = await crearCheckoutSessionReactivacion(tenant.id, { db });
  await db.query('UPDATE tenants SET stripe_checkout_session_id_pendiente = ? WHERE id = ?', [sessionId, tenant.id]);
  return { checkoutUrl };
}

// Webhook (enrutado desde stripePagos.js por metadata.tipo==='reactivacion').
// Idempotente vía yaProcesado(event.id), que ya corre ANTES de llegar aquí.
async function manejarReactivacionConfirmada(session, db) {
  const tenantId = session.metadata && Number(session.metadata.tenantId);
  if (!tenantId) {
    console.error('checkout.session de reactivación sin metadata.tenantId — no se puede reactivar nada con esto.', session.id);
    return;
  }
  const [filas] = await db.query(
    'SELECT id, slug, suscripcion_ciclo, suscripcion_estatus, suscripcion_expira_en FROM tenants WHERE id = ?',
    [tenantId]
  );
  const tenant = filas[0];
  if (!tenant) {
    console.error(`Reactivación confirmada para tenant_id=${tenantId}, pero ya no existe.`, session.id);
    return;
  }

  const stripeCustomerId = typeof session.customer === 'string' ? session.customer : session.customer?.id || null;
  const stripeSubscriptionId = typeof session.subscription === 'string' ? session.subscription : session.subscription?.id || null;

  // Punto en curso (prueba gratis): si la tarjeta se agregó a MEDIO
  // trial vigente (crearCheckoutSessionReactivacion le puso trial_end a
  // esta Subscription), todavía no se cobró nada — no adelantar
  // suscripcion_estatus/expira_en/ciclo_inicia_en aquí, o se perdería la
  // fecha real de fin de prueba (y se fijaría mal la ancla del ciclo de
  // pago, antes de que exista un primer cobro real). Solo se guardan los
  // identificadores de Stripe; invoice.payment_succeeded (ya cableado en
  // webhooksSuscripcion.js) es quien de verdad mueve el estatus a
  // 'pagada' con la fecha real, cuando Stripe cobre al llegar trial_end.
  const expiraEnStr = tenant.suscripcion_expira_en ? String(tenant.suscripcion_expira_en).slice(0, 10) : null;
  const siguePruebaVigente =
    tenant.suscripcion_estatus === 'prueba' && expiraEnStr && hoyYYYYMMDD() <= expiraEnStr;

  if (siguePruebaVigente) {
    await db.query(
      `UPDATE tenants SET stripe_customer_id = ?, stripe_subscription_id = ? WHERE id = ?`,
      [stripeCustomerId, stripeSubscriptionId, tenant.id]
    );
  } else {
    const ciclo = tenant.suscripcion_ciclo === 'anual' ? 'anual' : 'mensual';
    const hoy = hoyYYYYMMDD();
    const expiraEn = sumarCiclo(hoy, ciclo);

    // suscripcion_origen NUNCA se toca aquí — sigue siendo 'manual' u
    // 'onboarding', la verdad histórica de cómo nació este tenant, aunque
    // ya esté pagando.
    await db.query(
      `UPDATE tenants
          SET suscripcion_estatus = 'pagada', stripe_customer_id = ?, stripe_subscription_id = ?,
              suscripcion_ciclo_inicia_en = ?, suscripcion_expira_en = ?
        WHERE id = ?`,
      [stripeCustomerId, stripeSubscriptionId, hoy, expiraEn, tenant.id]
    );
  }

  // Si estaba archivado (vino del link de 15 días), lo reactiva — si
  // seguía 'activo' (pagó desde el muro antes de que el job lo
  // archivara), reactivarTenant() es un no-op seguro: solo transiciona
  // desde 'suspendido'/'baja', nunca desde 'activo'.
  await reactivarTenant(tenant.slug, { actor: 'stripe-webhook:reactivacion' }, db).catch((err) => {
    console.error(`No se pudo reactivar "${tenant.slug}" tras el pago (puede que ya estuviera activo):`, err.message);
  });

  await db.query(`UPDATE reactivacion_tokens SET usado_en = ? WHERE tenant_id = ? AND usado_en IS NULL`, [new Date(), tenant.id]);

  console.log(`Tenant "${tenant.slug}" pagado/reactivado tras confirmar Stripe (reactivación).`);
}

// Job automático (llamado desde un temporizador propio en
// control/server.js:iniciar(), mismo patrón que purga/recordatorios).
// Archiva cualquier trial vencido sin pago (nunca tocó Stripe de verdad
// — `stripe_subscription_id IS NULL` es la señal real de "nunca agregó
// tarjeta", sin importar si el trial nació manual desde /control u
// onboarding self-service) y manda el correo con el link de 15 días —
// mismo correo que de paso cubre el "avisar a quien no concretó la
// compra" pedido para la prueba gratis de 10 días: cero campaña nueva
// que construir, el mismo job ya alcanza ambos orígenes (antes solo
// `suscripcion_origen='manual'`, filtro quitado a propósito en este
// punto). Un tenant que falla no detiene al resto del barrido.
async function archivarTrialsVencidosSinPago(db = obtenerPool()) {
  const hoy = hoyYYYYMMDD();
  const [candidatos] = await db.query(
    `SELECT id, slug, nombre_empresa, contacto_email
       FROM tenants
      WHERE estado IN ('activo','suspendido')
        AND suscripcion_estatus = 'prueba'
        AND stripe_subscription_id IS NULL
        AND suscripcion_expira_en IS NOT NULL
        AND suscripcion_expira_en < ?`,
    [hoy]
  );

  let archivados = 0;
  for (const t of candidatos) {
    try {
      await darDeBajaTenant(t.slug, { actor: 'sistema:trial-vencido', motivo: MOTIVO_BAJA_TRIAL_VENCIDO }, db);
      archivados++;
      if (t.contacto_email) {
        const token = await obtenerOCrearTokenReactivacion(t.id, db);
        const link = `${APP_BASE_URL}/api/public/reactivacion/${token}`;
        // Homologado al diseño del ticket de venta (auditoría de correos
        // de salida, punto en curso): antes era texto plano sin logo ni
        // marca — un correo con amenaza real de borrado permanente es
        // justo donde más importa que se vea legítimo, no como phishing.
        await enviarCorreoBase({
          destinatario: t.contacto_email,
          asunto: 'Tu periodo de prueba terminó — tienes 15 días para reactivar tu cuenta',
          eyebrow: 'Tu cuenta Clarvo',
          titulo: 'Tu periodo de prueba terminó',
          parrafos: [
            `Tu periodo de prueba de Clarvo para "${t.nombre_empresa}" terminó sin que se agregara un método de pago, así que pausamos tu cuenta.`,
            'Tus datos siguen intactos, nada se perdió. Si quieres seguir usando Clarvo, agrega tu método de pago.',
            `Si no hacemos nada de tu parte en los próximos ${DIAS_VIGENCIA_TOKEN} días, tu cuenta y toda su información se eliminarán de forma permanente — sin posibilidad de recuperarla después.`,
          ],
          cta: { href: link, texto: 'Reactivar mi cuenta' },
        }).catch((err) => console.error(`No se pudo enviar el correo de trial vencido a "${t.slug}":`, err.message));
      } else {
        console.error(`Trial vencido archivado para "${t.slug}" pero sin contacto_email — no se pudo avisar.`);
      }
    } catch (err) {
      console.error(`No se pudo archivar el trial vencido de "${t.slug}":`, err.message);
    }
  }
  return { archivados, total: candidatos.length };
}

module.exports = {
  ErrorReactivacion,
  crearCheckoutSessionReactivacion,
  crearCheckoutSessionDesdeToken,
  obtenerOCrearLinkPagoTenant,
  manejarReactivacionConfirmada,
  archivarTrialsVencidosSinPago,
  validarToken,
  DIAS_VIGENCIA_TOKEN,
};
