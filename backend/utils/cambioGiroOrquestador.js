// Cambio de giro con archivado (Arquitectura A, punto en curso) — Segmento
// (e): orquesta los segmentos (b)/(c)/(d) y decide QUÉ pasa al confirmar
// un cambio de `modo_venta` real. Nada de doble fricción aquí — esa es
// puramente de UI (frontend/admin.js, mismo patrón que cancelación de
// suscripción) y el backend nunca la valida (mismo criterio ya
// documentado para ese flujo: la fricción es para la intención del
// humano, el candado real ya es `requireAdminAuth`/`requireAdminArea`).

const cambioGiroLimpieza = require('./cambioGiroLimpieza');
const cambioGiroFactura = require('./cambioGiroFactura');
const cambioGiroArchivado = require('./cambioGiroArchivado');
const { DIAS_VENTANA_RESTAURACION } = require('./cambioGiroArchivo');

class ErrorArchivoGiroPendienteOtroGiro extends Error {
  constructor(giroAnterior) {
    super(
      `Ya hay datos archivados de tu cambio anterior (desde "${giroAnterior}") sin restaurar ni vencer. ` +
        'Elige de nuevo ese giro para restaurarlos, o espera a que se cumpla el año, antes de cambiar a otro distinto.'
    );
    this.codigo = 'archivo_giro_ya_pendiente';
    this.giroAnterior = giroAnterior;
  }
}

class ErrorFacturasPendientesBloquean extends Error {
  constructor(ticketsPendientes) {
    super('Hay solicitudes de factura pendientes del giro anterior. Resuélvelas o confirma que entiendes que se perderán.');
    this.codigo = 'facturas_pendientes';
    this.ticketsPendientes = ticketsPendientes;
  }
}

async function tenantTieneDatosReales(poolTenant) {
  const [[fila]] = await poolTenant.query(
    `SELECT
       (SELECT COUNT(*) FROM productos WHERE archivado_giro_en IS NULL) AS productos,
       (SELECT COUNT(*) FROM ordenes_compra WHERE archivado_giro_en IS NULL) AS ordenes,
       (SELECT COUNT(*) FROM movimientos_inventario WHERE archivado_giro_en IS NULL) AS movimientos`
  );
  return fila.productos > 0 || fila.ordenes > 0 || fila.movimientos > 0;
}

function dentroDeVentanaRestauracion(giroArchivoEn, ahora) {
  if (!giroArchivoEn) return false;
  const dias = (ahora.getTime() - new Date(giroArchivoEn).getTime()) / (24 * 60 * 60 * 1000);
  return dias < DIAS_VENTANA_RESTAURACION;
}

// Solo lectura — alimenta el modal de confirmación (frontend) ANTES de
// que el admin decida. `estadoControl` = fila real de
// `control_tenants.tenants` (giro_anterior_archivado/giro_archivo_en),
// resuelta por el llamador (el endpoint), no aquí — este módulo no
// conoce `obtenerPoolControl()` a propósito, para poder probarse sin
// mockear 2 pools a la vez.
async function evaluarImpactoCambioGiro({ poolTenant, giroActual, nuevoModoVenta, estadoControl }, ahora = new Date()) {
  if (nuevoModoVenta === giroActual) {
    return { disparaCambio: false };
  }

  // Este check va ANTES de "hay datos reales" a propósito — bug real
  // encontrado en prueba funcional: justo después de archivar, el
  // catálogo activo queda en 0 (es lo esperado, "empieza de cero"), así
  // que `tenantTieneDatosReales` por sí solo nunca vuelve a disparar
  // nada — ni el candado de "ya pendiente" ni la restauración — mientras
  // el admin no haya creado datos nuevos bajo el giro actual. Un archivo
  // pendiente (restaurable o bloqueante) importa sin importar cuántos
  // datos ACTIVOS haya en este momento.
  if (estadoControl && estadoControl.giro_archivo_en) {
    const dentroVentana = dentroDeVentanaRestauracion(estadoControl.giro_archivo_en, ahora);
    if (dentroVentana && nuevoModoVenta === estadoControl.giro_anterior_archivado) {
      return {
        disparaCambio: true,
        esRestauracion: true,
        giroAnterior: estadoControl.giro_anterior_archivado,
        archivadoEn: estadoControl.giro_archivo_en,
      };
    }
    return {
      disparaCambio: true,
      bloqueadoPorArchivoPendiente: true,
      giroAnterior: estadoControl.giro_anterior_archivado,
      archivadoEn: estadoControl.giro_archivo_en,
    };
  }

  const hayDatos = await tenantTieneDatosReales(poolTenant);
  if (!hayDatos) {
    return { disparaCambio: false };
  }

  const impactoBorrado = await cambioGiroLimpieza.contarImpactoBorradoDefinitivo(poolTenant, ahora);
  const ticketsPendientes = await cambioGiroFactura.contarTicketsPendientes(poolTenant);
  const cxcPendiente = await cambioGiroArchivado.contarCxcPendiente(poolTenant);
  return {
    disparaCambio: true,
    esRestauracion: false,
    bloqueadoPorArchivoPendiente: false,
    impactoBorrado,
    ticketsPendientes,
    cxcPendiente,
  };
}

// Ejecuta de verdad. `fraseFacturaPendiente` solo se exige/valida si hay
// tickets pendientes (segmento c) — en cualquier otro caso se ignora.
async function ejecutarCambioGiroConImpacto(
  { poolTenant, slug, giroActual, nuevoModoVenta, fraseFacturaPendiente, estadoControl },
  ahora = new Date()
) {
  const evaluacion = await evaluarImpactoCambioGiro({ poolTenant, giroActual, nuevoModoVenta, estadoControl }, ahora);

  if (!evaluacion.disparaCambio) {
    return { tipo: 'sin_impacto' };
  }
  if (evaluacion.bloqueadoPorArchivoPendiente) {
    throw new ErrorArchivoGiroPendienteOtroGiro(evaluacion.giroAnterior);
  }
  if (evaluacion.esRestauracion) {
    const restaurado = await cambioGiroArchivado.restaurarArchivadoGiro(poolTenant);
    await cambioGiroArchivado.limpiarEstadoArchivoGiroEnControl(slug);
    return { tipo: 'restaurado', restaurado };
  }

  if (evaluacion.ticketsPendientes > 0 && !cambioGiroFactura.fraseConfirmacionValida(fraseFacturaPendiente)) {
    throw new ErrorFacturasPendientesBloquean(evaluacion.ticketsPendientes);
  }
  if (evaluacion.ticketsPendientes > 0) {
    await cambioGiroFactura.forzarEliminarTicketsPendientes({ poolTenant, slug }, fraseFacturaPendiente);
  }

  const borrado = await cambioGiroLimpieza.ejecutarBorradoDefinitivoGiro({ poolTenant, slug }, ahora);
  const archivado = await cambioGiroArchivado.marcarArchivadoGiro(poolTenant, ahora);
  await cambioGiroArchivado.marcarEstadoArchivoGiroEnControl(slug, giroActual, ahora);
  return { tipo: 'archivado', borrado, archivado };
}

module.exports = {
  ErrorArchivoGiroPendienteOtroGiro,
  ErrorFacturasPendientesBloquean,
  tenantTieneDatosReales,
  dentroDeVentanaRestauracion,
  evaluarImpactoCambioGiro,
  ejecutarCambioGiroConImpacto,
};
