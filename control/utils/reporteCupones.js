// Reporte de cupones — SOLO datos reales, nunca inventados. Redenciones
// reales desde onboarding_borradores.stripe_promotion_code (se llena
// únicamente cuando Stripe confirma un pago con ese código — ver
// stripePagos.js:manejarPagoConfirmado). El nombre humano del código
// ("LANZAMIENTO20") se resuelve cruzando contra Stripe (fuente de verdad
// real de cupones, nunca se duplica aquí). Fuente de tráfico: utm_source
// capturado en el momento de crear el borrador — si esa captura no
// existía todavía cuando se creó un borrador viejo, queda `null` y el
// reporte lo muestra como "Sin datos", nunca lo adivina.
//
// stripe_livemode = 1 obligatorio (punto en curso, cupones prueba vs
// producción): un pago hecho con la llave de PRUEBA de Stripe nunca debe
// sumar a "Ingreso atribuido a cupones" ni a ninguna métrica real — filas
// con 0 o NULL (sin clasificar todavía, de antes de que existiera esta
// columna) quedan fuera a propósito. Ver script de backfill
// (control/scripts/backfill-stripe-livemode-cupones.js) para clasificar
// filas viejas contra Stripe real, nunca a ojo.

const { obtenerPool } = require('../db');
const { listarCodigosDescuento } = require('./stripeConfig');
const { resolverPlanPorClave } = require('./onboardingConversion');

async function listarReporteCupones(db = obtenerPool()) {
  // LEFT JOIN tenants por slug (no todo borrador tiene un tenant real
  // asociado todavía) — se excluye solo cuando SÍ hay tenant y quedó
  // marcado como demo; un borrador sin tenant (slug NULL o aún no
  // aprovisionado) nunca se excluye por esto.
  const [borradores] = await db.query(
    `SELECT ob.plan_clave, ob.ciclo, ob.estado, ob.stripe_promotion_code, ob.utm_source
       FROM onboarding_borradores ob
       LEFT JOIN tenants t ON t.slug = ob.slug
      WHERE ob.stripe_promotion_code IS NOT NULL AND ob.stripe_livemode = 1
        AND (t.es_demo IS NULL OR t.es_demo = 0)`
  );

  let codigosStripe = [];
  try {
    codigosStripe = await listarCodigosDescuento();
  } catch (err) {
    // Sin Stripe configurado (entorno sin llave, por ejemplo) — el
    // reporte sigue siendo útil mostrando el ID crudo en vez del código
    // humano, nunca debe tronar por esto.
    console.error('No se pudo resolver nombres de cupones desde Stripe para el reporte:', err.message);
  }
  const nombrePorId = Object.fromEntries(codigosStripe.map((c) => [c.id, c.codigo]));

  const planPrecioCache = {};
  async function precioDePlan(planClave, ciclo) {
    const clave = `${planClave}:${ciclo}`;
    if (planPrecioCache[clave] !== undefined) return planPrecioCache[clave];
    const plan = await resolverPlanPorClave(planClave, db);
    const precio = plan ? Number(ciclo === 'anual' ? plan.precio_anual : plan.precio_mensual) || 0 : 0;
    planPrecioCache[clave] = precio;
    return precio;
  }

  const porCodigo = {};
  for (const b of borradores) {
    const id = b.stripe_promotion_code;
    if (!porCodigo[id]) {
      porCodigo[id] = { codigo: nombrePorId[id] || id, redenciones: 0, compradas: 0, ingreso: 0, fuentes: {} };
    }
    const entrada = porCodigo[id];
    entrada.redenciones++;
    if (b.estado === 'convertido') {
      entrada.compradas++;
      entrada.ingreso += await precioDePlan(b.plan_clave, b.ciclo);
    }
    const fuente = b.utm_source || 'Sin datos';
    entrada.fuentes[fuente] = (entrada.fuentes[fuente] || 0) + 1;
  }

  return Object.values(porCodigo).map((e) => {
    const fuenteTop = Object.entries(e.fuentes).sort((a, b) => b[1] - a[1])[0];
    return {
      codigo: e.codigo,
      redenciones: e.redenciones,
      compradas: e.compradas,
      ingreso: Math.round(e.ingreso * 100) / 100,
      fuenteTop: fuenteTop ? fuenteTop[0] : 'Sin datos',
    };
  });
}

module.exports = { listarReporteCupones };
