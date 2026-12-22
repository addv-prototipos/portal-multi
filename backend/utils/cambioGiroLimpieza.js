// Cambio de giro con archivado (Arquitectura A, punto en curso) — Segmento
// (b): borrado DEFINITIVO, sin respaldo ni restauración posible. Esto
// cubre solo lo que la especificación marcó como "se pierde para
// siempre" — lo que se ARCHIVA con ventana de 1 año (productos, ventas,
// inventario) vive en un segmento aparte (archivado, todavía sin
// construir), igual que el caso bloqueante de "solicitudes de factura"
// pendientes (también aparte).
//
// Promociones = filas de `notificaciones_cliente` con tipo='promocion'
// (no hay tabla propia — ver POST/GET /api/admin/promociones en
// server.js). "Activa" se calcula exactamente igual que
// calcularEstadoPromocion() de ahí: archivada_en gana sobre
// vigencia_hasta — se duplica aquí a propósito (función de 3 líneas,
// mismo criterio del proyecto de no crear un import cruzado para algo
// tan pequeño).

const storage = require('./storage');
const { ajustarUsoDisco } = require('./discoUso');

function promocionEstaActiva(fila, ahora) {
  if (fila.archivada_en) return false;
  if (fila.vigencia_hasta && new Date(fila.vigencia_hasta) < ahora) return false;
  return true;
}

// Solo lectura — para que el modal de confirmación (segmento aparte)
// pueda mostrarle al admin, ANTES de que decida, cuántas filas de cada
// cosa se van a perder. Nunca borra nada por sí sola.
async function contarImpactoBorradoDefinitivo(poolTenant, ahora = new Date()) {
  const [[pedidos]] = await poolTenant.query('SELECT COUNT(*) AS n FROM pedidos');
  const [promos] = await poolTenant.query(
    "SELECT archivada_en, vigencia_hasta FROM notificaciones_cliente WHERE tipo = 'promocion'"
  );
  const promocionesActivas = promos.filter((p) => promocionEstaActiva(p, ahora)).length;
  const [[notificaciones]] = await poolTenant.query(
    "SELECT COUNT(*) AS n FROM notificaciones_cliente WHERE tipo IN ('pago_registrado','venta_registrada')"
  );
  const [[productosConImagen]] = await poolTenant.query(
    'SELECT COUNT(*) AS n FROM productos WHERE imagen_key IS NOT NULL OR imagen_thumb_key IS NOT NULL'
  );
  return {
    pedidos: pedidos.n,
    promocionesActivas,
    notificaciones: notificaciones.n,
    productosConImagen: productosConImagen.n,
  };
}

// Borra TODAS las fotos de producto del tenant en Garage/S3 de un jalón
// (prefijo completo "<slug>/productos/", mismo folder que usa cada
// producto individual vía eliminarImagenProducto) y descuenta lo
// liberado de disco_bytes_usados_cache. Mide los bytes ANTES de borrar
// porque no hay ninguna columna que guarde el tamaño ya subido (gap ya
// documentado en discoUso.js) — aquí sí se puede medir porque se borra
// el prefijo completo de una vez, no producto por producto.
async function borrarFotosYLiberarDisco(slug) {
  const prefijoProductos = `${slug}/productos`;
  const bytes = await storage.calcularBytesPrefijo(prefijoProductos);
  await storage.eliminarPrefijo(prefijoProductos);
  if (bytes > 0) {
    await ajustarUsoDisco({ slug }, -bytes);
  }
  return bytes;
}

// Ejecuta el borrado definitivo completo. `poolTenant` ya debe estar
// corriendo dentro de `ejecutarComoTenant()` (lo decide el llamador, el
// orquestador del cambio de giro completo) — esta función no lo hace por
// sí misma para no imponer esa decisión aquí.
async function ejecutarBorradoDefinitivoGiro({ poolTenant, slug }, ahora = new Date()) {
  const impactoPrevio = await contarImpactoBorradoDefinitivo(poolTenant, ahora);

  // Pedidos y cotizaciones: operación diaria, sin sentido mantener
  // respaldo — se borran TODOS, sin importar su estado actual (incluido
  // 'entregado': la venta real que haya generado queda archivada aparte,
  // en ordenes_compra, no en esta tabla).
  await poolTenant.query('DELETE FROM pedido_historial');
  await poolTenant.query('DELETE FROM pedidos');

  // Promociones ACTIVAS únicamente — las ya archivadas/vencidas se
  // quedan como estaban (son historial, no algo "en curso" que perder).
  const [promos] = await poolTenant.query(
    "SELECT id, archivada_en, vigencia_hasta FROM notificaciones_cliente WHERE tipo = 'promocion'"
  );
  const idsPromocionesActivas = promos.filter((p) => promocionEstaActiva(p, ahora)).map((p) => p.id);
  if (idsPromocionesActivas.length > 0) {
    await poolTenant.query('DELETE FROM notificaciones_cliente WHERE id IN (?)', [idsPromocionesActivas]);
  }

  // Notificaciones transaccionales del cliente (pago/venta registrada) —
  // se borran todas y se reemplazan por UN aviso genérico, nunca
  // específico del giro ni de qué se perdió.
  await poolTenant.query("DELETE FROM notificaciones_cliente WHERE tipo IN ('pago_registrado','venta_registrada')");
  await poolTenant.query(
    `INSERT INTO notificaciones_cliente (rfc, tipo, titulo, mensaje, orden_id, vigencia_hasta, creado_por, creado_en)
     VALUES (NULL, 'aviso_general', 'Aviso', 'La configuración de la empresa cambió.', NULL, NULL, NULL, ?)`,
    [ahora]
  );

  // Fotos de producto: borrado inmediato y definitivo, incluso para los
  // productos que SÍ se van a archivar (segmento aparte) — las imágenes
  // nunca esperan la ventana de 1 año. Limpia también los punteros en BD
  // (imagen_key/imagen_thumb_key/imagen_actualizada_en) para que un
  // producto restaurado después no apunte a un archivo que ya no existe.
  const bytesLiberados = await borrarFotosYLiberarDisco(slug);
  await poolTenant.query(
    'UPDATE productos SET imagen_key = NULL, imagen_thumb_key = NULL, imagen_actualizada_en = NULL WHERE imagen_key IS NOT NULL OR imagen_thumb_key IS NOT NULL'
  );

  return { ...impactoPrevio, bytesLiberados };
}

module.exports = {
  promocionEstaActiva,
  contarImpactoBorradoDefinitivo,
  borrarFotosYLiberarDisco,
  ejecutarBorradoDefinitivoGiro,
};
