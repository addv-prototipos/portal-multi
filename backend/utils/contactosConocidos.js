// "Contactos conocidos" = union de 3 fuentes de "quién es cliente":
//   1. `usuarios` (perfil='cliente') — tiene cuenta de portal.
//   2. `ordenes_compra`/`pedidos` capturados solo con `email`/
//      `nombre_cliente_manual` sueltos, SIN fila en `usuarios` — nunca
//      entraron al portal, solo los conoce el negocio por haberles
//      vendido o cotizado algo.
//   3. `clientes_directorio` (punto en curso, CRM Opción D) — alta
//      directa desde CRM, sin venta/cotización ni portal todavía.
// Usado por GET /api/admin/crm/contactos (con métricas de cartera) y
// GET /api/admin/correos-registrados (identidad simple, para el
// buscador de "Cliente ya registrado" en Ventas/Pedidos — ese endpoint
// NO está gateado por crmHabilitado, Ventas debe seguir funcionando
// aunque el tenant no tenga el módulo CRM activo).
//
// Deduplicación: por correo cuando existe (LOWER(email), igual criterio
// que la unicidad de usuarios.email del punto 377); sin correo, por el
// nombre capturado normalizado — es una aproximación, no una garantía:
// dos personas distintas que nunca dieron correo y que un cajero
// escribió con el mismo nombre ("Juan Pérez") se van a ver como UN
// solo contacto. No hay forma de saberlo sin un identificador real, así
// que es el mejor corte razonable, no una regla de negocio ya validada.
// Un captado sin cuenta nunca se duplica con un cliente de portal que
// comparta su correo — el NOT EXISTS de abajo lo excluye a propósito,
// esas operaciones ya se cuentan del lado del usuario real.

// Subquery de identidad: una fila por contacto real (o aproximado,
// ver nota de arriba), con su `contact_key` — el mismo criterio de
// agrupación que usan después los JOIN de métricas, así que cualquier
// cambio aquí debe reflejarse también en SQL_METRICAS_PEDIDOS/VENTAS.
const SQL_IDENTIDAD_CONTACTOS = `
  SELECT
    contact_key,
    MAX(usuario_id) AS usuario_id,
    MAX(rfc) AS rfc,
    MAX(nombre) AS nombre,
    MAX(email) AS email,
    MAX(celular) AS celular,
    MIN(creado_en) AS creado_en,
    MAX(activo) AS activo,
    MAX(portal) AS portal
  FROM (
    SELECT
      COALESCE(LOWER(u.email), CONCAT('u:', u.id)) AS contact_key,
      u.id AS usuario_id, u.rfc AS rfc, u.nombre AS nombre, u.email AS email,
      u.telefono AS celular, u.creado_en AS creado_en, u.activo AS activo, 1 AS portal
    FROM usuarios u
    WHERE u.perfil = 'cliente'

    UNION ALL

    SELECT
      CASE WHEN cap.email IS NOT NULL THEN LOWER(cap.email)
           ELSE CONCAT('n:', LOWER(TRIM(cap.nombre_cliente_manual))) END AS contact_key,
      NULL AS usuario_id, NULL AS rfc, cap.nombre_cliente_manual AS nombre, cap.email AS email,
      NULL AS celular, cap.creado_en AS creado_en, 1 AS activo, 0 AS portal
    FROM (
      SELECT o.email AS email, o.nombre_cliente_manual AS nombre_cliente_manual, o.fecha_compra AS creado_en
        FROM ordenes_compra o
       WHERE o.eliminado_en IS NULL
         AND (o.email IS NOT NULL OR o.nombre_cliente_manual IS NOT NULL)
         AND (o.email IS NULL OR NOT EXISTS (
               SELECT 1 FROM usuarios u2
                WHERE u2.perfil = 'cliente' AND u2.email IS NOT NULL AND LOWER(u2.email) = LOWER(o.email)
             ))
      UNION ALL
      SELECT p.email AS email, p.nombre_cliente_manual AS nombre_cliente_manual, p.creado_en AS creado_en
        FROM pedidos p
       WHERE p.eliminado_en IS NULL
         AND (p.email IS NOT NULL OR p.nombre_cliente_manual IS NOT NULL)
         AND (p.email IS NULL OR NOT EXISTS (
               SELECT 1 FROM usuarios u2
                WHERE u2.perfil = 'cliente' AND u2.email IS NOT NULL AND LOWER(u2.email) = LOWER(p.email)
             ))
    ) cap

    UNION ALL

    -- clientes_directorio: a diferencia de las 2 fuentes de arriba, SÍ
    -- tiene un id real propio — cuando trae correo, el contact_key sigue
    -- siendo LOWER(email) (mismo criterio, para que una venta posterior
    -- con ese correo se fusione solo en este mismo contacto); sin correo,
    -- usa 'd:<id>' en vez de la clave aproximada por nombre ('n:...') que
    -- usan las otras 2 fuentes — más confiable, porque sí hay un id real
    -- detrás, no una coincidencia de texto.
    SELECT
      CASE WHEN d.email IS NOT NULL THEN LOWER(d.email) ELSE CONCAT('d:', d.id) END AS contact_key,
      NULL AS usuario_id, NULL AS rfc, d.nombre AS nombre, d.email AS email,
      d.telefono AS celular, d.creado_en AS creado_en, 1 AS activo, 0 AS portal
    FROM clientes_directorio d
    WHERE d.eliminado_en IS NULL
      AND (d.email IS NULL OR NOT EXISTS (
            SELECT 1 FROM usuarios u2
             WHERE u2.perfil = 'cliente' AND u2.email IS NOT NULL AND LOWER(u2.email) = LOWER(d.email)
          ))
  ) base
  GROUP BY contact_key
`;

// Mismo `contact_key` que arriba, para poder cruzar métricas de
// pedidos/ventas contra CUALQUIER contacto (con o sin cuenta de portal).
const SQL_METRICA_PEDIDOS = `
  SELECT
    CASE WHEN pe.email IS NOT NULL THEN LOWER(pe.email)
         ELSE CONCAT('n:', LOWER(TRIM(pe.nombre_cliente_manual))) END AS contact_key,
    COUNT(*) AS total_pedidos, MAX(pe.estado_actualizado_en) AS ultima_actividad_pedido
  FROM pedidos pe
  WHERE pe.eliminado_en IS NULL AND (pe.email IS NOT NULL OR pe.nombre_cliente_manual IS NOT NULL)
  GROUP BY contact_key
`;

const SQL_METRICA_VENTAS = `
  SELECT
    CASE WHEN oc.email IS NOT NULL THEN LOWER(oc.email)
         ELSE CONCAT('n:', LOWER(TRIM(oc.nombre_cliente_manual))) END AS contact_key,
    COUNT(*) AS total_ventas, SUM(oc.total) AS valor_total, MAX(oc.fecha_compra) AS ultima_venta
  FROM ordenes_compra oc
  WHERE oc.eliminado_en IS NULL AND (oc.email IS NOT NULL OR oc.nombre_cliente_manual IS NOT NULL)
  GROUP BY contact_key
`;

// Para CRM: identidad + métricas de cartera (pedidos/ventas/valor).
function sqlContactosConMetricas() {
  return `
    SELECT
      ident.contact_key AS id, ident.usuario_id, ident.rfc, ident.nombre, ident.email,
      ident.celular AS telefono, ident.creado_en, ident.activo, ident.portal,
      COALESCE(ped.total_pedidos, 0) AS total_pedidos, ped.ultima_actividad_pedido,
      COALESCE(vt.total_ventas, 0) AS total_ventas, COALESCE(vt.valor_total, 0) AS valor_total, vt.ultima_venta
    FROM (${SQL_IDENTIDAD_CONTACTOS}) ident
    LEFT JOIN (${SQL_METRICA_PEDIDOS}) ped ON ped.contact_key = ident.contact_key
    LEFT JOIN (${SQL_METRICA_VENTAS}) vt ON vt.contact_key = ident.contact_key
    ORDER BY COALESCE(ident.nombre, ident.email, ident.rfc) ASC
    LIMIT 1000
  `;
}

// Para el buscador de Ventas/Pedidos: solo identidad + datos fiscales de
// `registros` (CSF) cuando el contacto sí tiene portal — un contacto
// capturado nunca tiene fila en `registros` (no hay cuenta a la que
// ligarla), así que el LEFT JOIN simplemente no encuentra nada ahí.
function sqlContactosParaBuscador() {
  return `
    SELECT
      ident.contact_key AS id, ident.rfc AS rfc_cuenta, ident.nombre, ident.email,
      ident.celular AS telefono, ident.portal,
      CASE WHEN r.rfc IS NOT NULL THEN r.rfc ELSE NULL END AS rfc,
      r.regimen_fiscal AS regimen_fiscal,
      COALESCE(r.nombre, ident.nombre) AS nombre_mostrar
    FROM (${SQL_IDENTIDAD_CONTACTOS}) ident
    LEFT JOIN registros r ON r.email = ident.email AND r.eliminado_en IS NULL
    ORDER BY COALESCE(ident.nombre, ident.email) ASC
    LIMIT 1000
  `;
}

module.exports = { sqlContactosConMetricas, sqlContactosParaBuscador };
