// Cambio de giro con archivado (Arquitectura A, punto en curso) — Segmento
// (c): caso BLOQUEANTE de "solicitudes de factura pendientes", distinto
// del borrado definitivo del Segmento (b) (ver cambioGiroLimpieza.js).
//
// Corrección real sobre el plan original (ver Segmento (b)): esto NO vive
// en `control_tenants.tenant_solicitudes_factura` — esa tabla es Clarvo
// facturándole la SUSCRIPCIÓN al tenant, sin relación con su giro. Lo que
// de verdad corresponde aquí es la tabla `tickets` de CADA tenant (este
// mismo backend, misma BD) — el cliente del tenant pidiendo su CFDI por
// una compra real (`orden_compra_id`), exactamente lo que se archivaría
// en el Segmento (d). Más simple de lo planeado: misma BD, sin ninguna
// llamada entre servicios.
//
// "Pendiente" = no resuelto todavía — mismo criterio que ya usa
// frontend/admin.js para agrupar "en proceso" (`estatus 'pendiente'` o
// 'en_curso') vs. "completadas" (`estatus 'listo'`): solo 'listo' cuenta
// como resuelto.

const storage = require('./storage');

const FRASE_CONFIRMACION_FORZAR = 'estoy de acuerdo en borrarlo';

class ErrorFraseConfirmacionInvalida extends Error {
  constructor() {
    super('Debes escribir la frase exacta para confirmar que entiendes que se borrarán sin poder recuperarlas.');
    this.codigo = 'frase_confirmacion_invalida';
  }
}

function fraseConfirmacionValida(frase) {
  return typeof frase === 'string' && frase.trim().toLowerCase() === FRASE_CONFIRMACION_FORZAR;
}

async function contarTicketsPendientes(poolTenant) {
  const [[fila]] = await poolTenant.query(
    "SELECT COUNT(*) AS n FROM tickets WHERE estatus <> 'listo' AND eliminado_en IS NULL"
  );
  return fila.n;
}

// Para el enlace real del modal de confirmación ("resuélvelas aquí antes
// de continuar") — solo los datos mínimos para listarlas, nunca el
// contenido del archivo.
async function listarTicketsPendientes(poolTenant) {
  const [filas] = await poolTenant.query(
    "SELECT id, folio, rfc, estatus, creado_en FROM tickets WHERE estatus <> 'listo' AND eliminado_en IS NULL ORDER BY creado_en ASC"
  );
  return filas;
}

// Borra de verdad las solicitudes de factura pendientes — solo se llama
// cuando el admin ya escribió la frase de override exacta. Mismo patrón
// que `eliminarTickets()` de ticketsCleanup.js (retención por días): por
// cada ticket, borra imagen + factura (si existe) de Garage, y hasta
// entonces borra la fila — un error en un ticket individual nunca detiene
// el resto del lote.
async function forzarEliminarTicketsPendientes({ poolTenant, slug }, frase) {
  if (!fraseConfirmacionValida(frase)) {
    throw new ErrorFraseConfirmacionInvalida();
  }
  const pendientes = await listarTicketsPendientes(poolTenant);
  let eliminados = 0;
  for (const ticket of pendientes) {
    try {
      const [[fila]] = await poolTenant.query(
        'SELECT imagen_nombre_guardado, factura_nombre_guardado FROM tickets WHERE id = ?',
        [ticket.id]
      );
      if (fila && fila.imagen_nombre_guardado) {
        await storage.eliminarArchivo(slug, 'tickets', fila.imagen_nombre_guardado);
      }
      if (fila && fila.factura_nombre_guardado) {
        await storage.eliminarArchivo(slug, 'facturas', fila.factura_nombre_guardado);
      }
      await poolTenant.query('DELETE FROM tickets WHERE id = ?', [ticket.id]);
      eliminados += 1;
    } catch (err) {
      console.error(`Cambio de giro: no se pudo eliminar el ticket pendiente ${ticket.id} (folio ${ticket.folio}):`, err.message);
    }
  }
  return { eliminados, total: pendientes.length };
}

module.exports = {
  FRASE_CONFIRMACION_FORZAR,
  ErrorFraseConfirmacionInvalida,
  fraseConfirmacionValida,
  contarTicketsPendientes,
  listarTicketsPendientes,
  forzarEliminarTicketsPendientes,
};
