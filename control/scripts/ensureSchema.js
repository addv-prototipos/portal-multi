// Agrega la(s) columna(s) que todavía no existan en `tenants` (segmento
// 9 y 9c, duplicado aquí en el segmento 9b — ver PROJECT_STATE.md). Se
// duplica desde backend/scripts/lib/controlDb.js porque control/ es un
// contexto de build de Docker completamente aparte y no puede importar
// código de backend/ en producción (mismo principio ya usado en este
// proyecto: páginas del frontend duplican lógica pequeña porque no hay
// build step/bundler compartido).
//
// Asume que las tablas `tenants`/`tenant_eventos` YA existen — las crea
// backend/scripts/lib/controlDb.js (asegurarControlYPrivilegios, corrido
// con privilegios root vía provisionar-tenant.js), no este servicio, que
// nunca tiene ni necesita CREATE DATABASE.

// Segmento 9c: datos fiscales capturados en el intake de empresa nueva
// (ver control/utils/tenantIntake.js) — todas nullable, el intake es
// especulativo (la empresa ni siquiera tiene su propia BD todavía).
// Mismos nombres/tipos que sus equivalentes en la BD de cada tenant
// (backend/utils/config.js), para que el pre-llenado al aprovisionar
// (backend/scripts/lib/controlDb.js) sea una copia directa sin mapear
// nombres de columna distintos.
const COLUMNAS_NUEVAS = [
  { nombre: 'baja_en', definicion: 'DATETIME NULL' },
  { nombre: 'rfc_compania', definicion: 'VARCHAR(13) NULL' },
  { nombre: 'razon_social_compania', definicion: 'VARCHAR(255) NULL' },
  { nombre: 'regimen_fiscal_compania', definicion: 'VARCHAR(255) NULL' },
  { nombre: 'tipo_persona_compania', definicion: "ENUM('fisica','moral') NULL" },
  { nombre: 'clave_sat', definicion: 'VARCHAR(8) NULL' },
  { nombre: 'link_codigos_sat', definicion: 'VARCHAR(500) NULL' },
  { nombre: 'correo_reportes', definicion: 'VARCHAR(200) NULL' },
  // Marca de la empresa (segmento "marca"): nombre con el que la empresa
  // quiere ser reconocida en los correos del portal (en vez del nombre
  // por defecto "ADDV"), y ruta pública del logo cargado (si se subió
  // uno) — si no hay logo, el correo genera un logo de texto con la marca.
  { nombre: 'marca', definicion: 'VARCHAR(255) NULL' },
  { nombre: 'marca_logo_url', definicion: 'VARCHAR(500) NULL' },
  // Identidad visual de la empresa (segmento "Look & Feel"): JSON
  // completo del tema (paleta de colores, tipografías, radio de esquinas,
  // favicon) validado por control/utils/tenantTema.js — NULL = identidad
  // base "ADDV" por defecto. TEXT (no JSON nativo) para que el esquema de
  // lectura del backend no dependa de la versión de MySQL.
  { nombre: 'tema_json', definicion: 'TEXT NULL' },
  // Punto 244 (mapeo con CLARVO_Planes.md, 2026-09-10): gate de "marca" +
  // "Look & Feel" — hasta ahora cualquier tenant podía usarlos sin
  // restricción; con este switch, el backend cae al diseño/marca por
  // defecto de CLARVO aunque la fila tenga marca/tema_json capturados.
  // DEFAULT 1 (encendido) a propósito: ningún tenant ya configurado
  // pierde su identidad visual solo por agregar esta columna.
  { nombre: 'marca_lookfeel_habilitado', definicion: 'TINYINT(1) NOT NULL DEFAULT 1' },
  // Separación del flag de "Marca propia" (punto en curso, 2026-10-10):
  // el ticket de impresión (logo + plantilla del recibo) compartía bit
  // con marca_lookfeel_habilitado desde el punto 368 — ahora es su
  // propio módulo, togglable aparte desde /control (regla de dependencia
  // 13: requiere ventas_habilitado). DEFAULT 0 aquí a propósito: el
  // backfill real que preserva lo que cada tenant ya tenía vive en
  // asegurarColumnasCicloVidaTenant() de abajo (hereda el valor de
  // marca_lookfeel_habilitado SOLO en la corrida que agrega la columna),
  // mismo criterio que sucursales_habilitado.
  { nombre: 'ticket_impresion_habilitado', definicion: 'TINYINT(1) NOT NULL DEFAULT 0' },
  // Cuota de cuentas de panel (administrador/fiscal/ventas) por tenant —
  // NULL = sin límite (comportamiento de siempre). Enforcement real en
  // backend/server.js POST /api/admin/usuarios.
  { nombre: 'max_usuarios', definicion: 'INT NULL' },
  // Gobierno de funcionalidades por plan (ver PROJECT_STATE.md — "Gobierno
  // de funcionalidades por tenant desde /control"): plan_id sin FK a
  // propósito — control_app no tiene privilegio REFERENCES (mismo motivo
  // que grupo_sucursal_id abajo, ya documentado en asegurarTablasSucursales).
  // Al asignar un plan, sus valores se COPIAN a las columnas de abajo (no
  // es una referencia viva) — editar un plan después nunca pisa en
  // silencio un tenant ya asignado; para eso existe "Reaplicar valores del
  // plan" en /control, una acción explícita.
  { nombre: 'plan_id', definicion: 'INT NULL' },
  { nombre: 'plan_actualizado_en', definicion: 'DATETIME NULL' },
  // DEFAULT 1 en estas dos: todo tenant existente YA usa Facturación y el
  // portal de clientes hoy sin ninguna restricción — el flag nace
  // encendido para que agregar la columna no apague nada el día de la
  // migración (mismo criterio que marca_lookfeel_habilitado arriba).
  { nombre: 'facturacion_habilitada', definicion: 'TINYINT(1) NOT NULL DEFAULT 1' },
  { nombre: 'portal_clientes_habilitado', definicion: 'TINYINT(1) NOT NULL DEFAULT 1' },
  // Punto 375 (2026-10-06): pausa de autoservicio del PROPIO administrador
  // ("pendiente 269"), independiente del gate de plan de arriba —
  // portal_clientes_habilitado decide si el tenant TIENE el módulo (solo
  // /control lo prende/apaga); esta columna decide si el admin lo dejó
  // temporalmente en pausa él mismo (Mi Cuenta → "Portal de clientes"),
  // sin pasar por /control. El efectivo es el AND de las dos — ver
  // tenantContext.js. A propósito NO se copia al asignar un plan
  // (control/utils/planes.js no la toca): un cambio de plan nunca debe
  // reactivar en silencio algo que el admin pausó a propósito. DEFAULT 0
  // (no pausado) — agregar la columna no apaga nada el día de la migración.
  { nombre: 'portal_clientes_pausado', definicion: 'TINYINT(1) NOT NULL DEFAULT 0' },
  // Punto 377 (2026-10-07): mismo patrón que portal_clientes_pausado justo
  // arriba, ahora para Facturación — facturacion_habilitada decide si el
  // tenant TIENE el módulo (solo /control lo prende/apaga por plan); esta
  // columna decide si el admin lo dejó temporalmente en pausa él mismo
  // (Configuraciones → "Facturación"), sin pasar por /control. El efectivo
  // es el AND de las dos — ver tenantContext.js:facturacionEfectiva(). A
  // propósito NO se copia al asignar un plan (mismo motivo que
  // portal_clientes_pausado). DEFAULT 0 (no pausado) — agregar la columna
  // no apaga nada el día de la migración.
  { nombre: 'facturacion_pausada', definicion: 'TINYINT(1) NOT NULL DEFAULT 0' },
  // DEFAULT 0: feature nueva, nadie la tenía antes de esta columna salvo
  // quien ya esté en un grupo real — ver el backfill condicional abajo.
  { nombre: 'sucursales_habilitado', definicion: 'TINYINT(1) NOT NULL DEFAULT 0' },
  // Cuota de disco en MB para imágenes (gobernada desde /control, top-down
  // — distinta de inv_imagen_cuota_mb, que el propio tenant se configura a
  // sí mismo en sus Configuraciones). NULL = sin límite impuesto desde
  // /control. El uso real se mide async, nunca en vivo por request — ver
  // disco_bytes_usados_cache.
  { nombre: 'disco_cuota_mb', definicion: 'INT NULL' },
  { nombre: 'disco_bytes_usados_cache', definicion: 'BIGINT NULL' },
  { nombre: 'disco_cache_actualizado_en', definicion: 'DATETIME NULL' },
  // Upscale de almacenamiento (punto en curso): suma denormalizada de lo
  // que este tenant ya acumuló en tenant_upscales_activos — disco_cuota_mb
  // de arriba YA incluye este monto (se suma ahí al momento de la compra),
  // estas 2 columnas existen solo para no tener que hacer JOIN/SUM cada
  // vez que se pinta "tu cuota base + upscales" en Mi Cuenta o en el
  // desglose de /control. DEFAULT 0 — ningún tenant existente tiene
  // upscales comprados todavía.
  { nombre: 'disco_upscale_mb', definicion: 'INT NOT NULL DEFAULT 0' },
  { nombre: 'disco_upscale_monto', definicion: 'DECIMAL(10,2) NOT NULL DEFAULT 0' },
  // Segundo recurso comprable (punto en curso, "+1 usuario de panel"):
  // mismo patrón que disco_upscale_mb/monto arriba — max_usuarios (ya
  // existente) sigue siendo el tope FINAL resuelto (base del plan +
  // esto), usuarios_upscale es solo la porción comprada por separado,
  // para poder mostrar "tu plan trae 3, compraste 2 más" en Mi Cuenta y
  // en el reporte de /control sin tener que restar a mano.
  { nombre: 'usuarios_upscale', definicion: 'INT NOT NULL DEFAULT 0' },
  { nombre: 'usuarios_upscale_monto', definicion: 'DECIMAL(10,2) NOT NULL DEFAULT 0' },
  // Ampliación del gobierno de funcionalidades (punto 349-350, ver
  // stitch/gobierno-funcionalidades/NOTAS.md — 12 reglas de dependencia):
  // Ventas, Gastos, Inventarios, Auditoría (de /admin, por tenant — no
  // confundir con la auditoría cross-tenant de /control, que no tiene
  // toggle y nunca se apaga), Cuentas por cobrar, Resumen financiero y
  // las 4 pestañas de Reportes. DEFAULT 1 en las 10 — mismo criterio que
  // facturacion_habilitada/portal_clientes_habilitado/
  // marca_lookfeel_habilitado arriba: son funcionalidades que todo tenant
  // existente YA usa hoy sin restricción, el flag nace encendido para que
  // agregar la columna no le apague nada a nadie el día de la migración.
  { nombre: 'ventas_habilitado', definicion: 'TINYINT(1) NOT NULL DEFAULT 1' },
  { nombre: 'gastos_habilitado', definicion: 'TINYINT(1) NOT NULL DEFAULT 1' },
  { nombre: 'inventarios_habilitado', definicion: 'TINYINT(1) NOT NULL DEFAULT 1' },
  { nombre: 'auditoria_habilitado', definicion: 'TINYINT(1) NOT NULL DEFAULT 1' },
  // Cuentas por cobrar depende de Ventas (regla de dependencia, no de
  // esquema) — columna propia de todos modos porque es "opcional, no se
  // activa sola aunque Ventas esté encendido" (decisión del usuario).
  { nombre: 'cxc_habilitado', definicion: 'TINYINT(1) NOT NULL DEFAULT 1' },
  // Punto 508: "Pedidos" (kanban de pre-ventas/cotizaciones) — depende de
  // Ventas igual que cxc_habilitado (misma regla, independiente/opt-out,
  // nunca se activa sola). DEFAULT 1: decisión explícita del usuario,
  // "activo para todos" — a diferencia del criterio normal de una
  // funcionalidad NUEVA (que nacería en 0), aquí se arranca encendida para
  // todo tenant existente desde el día uno.
  { nombre: 'pedidos_habilitado', definicion: 'TINYINT(1) NOT NULL DEFAULT 1' },
  // Se auto-activa en /control cuando Ventas o Gastos se enciende por
  // primera vez (regla 2) — la columna en sí es un simple TINYINT, la
  // regla de auto-activación/bloqueo vive en control/utils/planes.js.
  { nombre: 'resumen_financiero_habilitado', definicion: 'TINYINT(1) NOT NULL DEFAULT 1' },
  // Las 4 pestañas reales de "Reportes" (frontend/admin.js,
  // PESTANAS_REPORTES) — independientes entre sí y de
  // resumen_financiero_habilitado (regla confirmada explícitamente por el
  // usuario, 2026-10-01).
  { nombre: 'reportes_por_reporte_habilitado', definicion: 'TINYINT(1) NOT NULL DEFAULT 1' },
  { nombre: 'reportes_cortes_habilitado', definicion: 'TINYINT(1) NOT NULL DEFAULT 1' },
  { nombre: 'reportes_eliminados_habilitado', definicion: 'TINYINT(1) NOT NULL DEFAULT 1' },
  { nombre: 'reportes_estado_inventario_habilitado', definicion: 'TINYINT(1) NOT NULL DEFAULT 1' },
  // 5ta pestaña de Reportes (punto 360, ver PROJECT_STATE.md): el
  // contenido que antes vivía en "Inicio" (KPIs/dona/recientes de
  // tickets) se movió aquí — mismo criterio DEFAULT 1 que las otras 4,
  // ya era visible para todo tenant existente, la columna nace encendida.
  { nombre: 'reportes_estado_tickets_habilitado', definicion: 'TINYINT(1) NOT NULL DEFAULT 1' },
  // Campana de notificaciones del portal de cliente → Promociones (punto
  // en curso): a diferencia de las columnas de arriba, esta NO es un
  // mapeo retroactivo de algo que el tenant ya usaba — "enviar
  // promociones a clientes" nunca existió en el código. DEFAULT 0 a
  // propósito (ningún tenant real queda con una capacidad nueva
  // encendida sin haberla pedido) — distinto del criterio DEFAULT 1 de
  // arriba, que es solo para no apagarle algo a nadie el día de la
  // migración.
  { nombre: 'promociones_habilitado', definicion: 'TINYINT(1) NOT NULL DEFAULT 0' },
  // CRM (punto en curso): ficha de contacto de clientes + métricas de
  // cartera, separado de "Usuarios" (administración de cuentas). Nunca
  // existió antes como funcionalidad — mismo criterio DEFAULT 0 que
  // promociones_habilitado arriba, ningún tenant real queda con una
  // capacidad nueva encendida sin haberla pedido.
  { nombre: 'crm_habilitado', definicion: 'TINYINT(1) NOT NULL DEFAULT 0' },
  // Suscripción por tenant (punto en curso, propuesta 3 aprobada): modo
  // de prueba, ciclo de facturación, fecha de expiración y estatus de
  // cobro. Todas NULL/0 por default — a diferencia de los flags de
  // arriba (que "ya se usaba, nace encendido para no apagar nada"), esta
  // es información nueva que nadie ha capturado todavía; NULL significa
  // "sin configurar", nunca se asume prueba ni pagada por default. El
  // estatus de cobro se edita A MANO por ahora (sin integración real de
  // Stripe, confirmado con el usuario) — la columna queda lista para que
  // un futuro webhook la actualice sola.
  { nombre: 'suscripcion_en_prueba', definicion: 'TINYINT(1) NOT NULL DEFAULT 0' },
  { nombre: 'suscripcion_dias_prueba', definicion: 'INT NULL' },
  { nombre: 'suscripcion_prueba_inicia_en', definicion: 'DATE NULL' },
  { nombre: 'suscripcion_ciclo', definicion: "ENUM('mensual','anual') NULL" },
  { nombre: 'suscripcion_expira_en', definicion: 'DATE NULL' },
  { nombre: 'suscripcion_estatus', definicion: "ENUM('prueba','pagada','pendiente','vencida','cancelada') NULL" },
  // Punto 416: quién creó la suscripción — determina si la fecha de
  // inicio del ciclo se protege (onboarding) o se puede volver a anclar
  // en el primer guardado manual desde /control (ver
  // tenantSuscripcion.js). NULL = tenant anterior a este punto, se
  // trata igual que 'manual' (nunca bloquea un guardado existente).
  { nombre: 'suscripcion_origen', definicion: "ENUM('onboarding','manual') NULL" },
  // Ancla de la suscripción DE PAGO (no-prueba) — mismo patrón que
  // suscripcion_prueba_inicia_en pero para el ciclo mensual/anual: se
  // fija sola la primera vez (NUNCA se mueve después, ni siquiera si el
  // ciclo cambia de mensual a anual — solo expira_en se recalcula desde
  // esta misma fecha). Ver tenantSuscripcion.js.
  { nombre: 'suscripcion_ciclo_inicia_en', definicion: 'DATE NULL' },
  // Punto 416: identificador de Stripe Customer — NUNCA se guarda un
  // número de tarjeta real aquí ni en ningún lado del repo (alcance
  // PCI, decisión explícita del usuario). Stripe aún no está integrado
  // de verdad (confirmado: "por ahora usa solo mocks, al final
  // integramos") — la columna queda lista para cuando sí lo esté.
  { nombre: 'stripe_customer_id', definicion: 'VARCHAR(255) NULL' },
  // Suscripción recurrente real (punto en curso, reemplaza el cobro
  // único: ver control/utils/stripePagos.js). stripe_subscription_id se
  // llena al convertir el borrador de onboarding — con él se cancela/
  // actualiza la Subscription real vía API. suscripcion_cancelar_al_corte
  // espeja localmente cancel_at_period_end de Stripe (para pintar la UI
  // sin llamar a la API en cada carga de Mi Cuenta) — la fuente de verdad
  // real sigue siendo Stripe, este campo se sincroniza desde el webhook
  // customer.subscription.updated. suscripcion_descuento_retencion_usado
  // es el candado de "la oferta de descuento al cancelar (A2) solo se
  // aplica una vez por tenant" — en el segundo intento de cancelar solo
  // se ofrece pausar (A1), nunca el descuento otra vez.
  { nombre: 'suscripcion_cancelar_al_corte', definicion: 'TINYINT(1) NOT NULL DEFAULT 0' },
  { nombre: 'suscripcion_descuento_retencion_usado', definicion: 'TINYINT(1) NOT NULL DEFAULT 0' },
  { nombre: 'stripe_subscription_id', definicion: 'VARCHAR(255) NULL' },
  // Punto en curso (archivado automático de trial vencido sin pago):
  // NULL = baja manual del operador (sigue aplicando DIAS_RETENCION_BAJA,
  // 30 días, en purgarBajasVencidas()) — un valor no-NULL identifica una
  // causa específica con SU PROPIO umbral de retención, sin tocar el
  // global. Nunca se usa para nada más que elegir cuántos días esperar
  // antes de purgar; el mensaje real que ve el cliente vive en el correo
  // enviado al momento de archivar, no aquí. Agregada al FINAL del
  // array a propósito (nunca en medio) — un test existente asume
  // posiciones fijas para columnas ya presentes (ver ensureSchema.test.js).
  { nombre: 'baja_motivo', definicion: 'VARCHAR(50) NULL' },
  // Cuenta de demostración (/control, propuesta 3 — chip + confirmación):
  // marca un tenant como demo/prueba interna, sin tocar login/plan/
  // facturación real. DEFAULT 0 a propósito — ningún tenant existente
  // queda excluido de sus propias métricas solo por agregar la columna.
  // Se filtra con WHERE/AND es_demo = 0 en los agregados cross-tenant que
  // sí importan dinero/crecimiento real (financieroResumen.js,
  // crecimientoTenantsHistorico, reporte de cupones) — nunca en el login,
  // el plan ni el cobro de la propia empresa marcada.
  { nombre: 'es_demo', definicion: 'TINYINT(1) NOT NULL DEFAULT 0' },
  // Link de pago generado desde /control para regularizar una suscripción
  // (punto en curso): guarda el Checkout Session id mientras sigue sin
  // pagarse, para que "Generar link de pago" reuse el mismo link en vez
  // de crear uno nuevo en Stripe cada vez que el operador le da clic — no
  // se limpia al pagar (decisión explícita del usuario, "no es necesario
  // guardarlo" más allá de eso): queda obsoleto solo, el checkout session
  // ya no es reusable (status deja de ser 'open') y el siguiente clic
  // genera uno nuevo si hiciera falta.
  { nombre: 'stripe_checkout_session_id_pendiente', definicion: 'VARCHAR(255) NULL' },
  // Punto en curso (Arquitectura A — "Registrar venta" por giro de
  // negocio): elegido en el onboarding público (con ejemplos por giro) o
  // editable después desde /control → Editar empresa → Datos básicos.
  // DEFAULT 'producto' a propósito: es EXACTAMENTE el modal de venta que
  // ya existe hoy, sin ningún cambio — un tenant que nunca contestó la
  // pregunta (la pospuso, no la vio, o ya existía antes de esta columna)
  // se queda con el comportamiento de siempre, cero regresión.
  {
    nombre: 'modo_venta',
    definicion:
      "ENUM('producto','servicio','farmacia','abarrotes','eventos','salon','bebidas','refaccionaria','materiaprima') NOT NULL DEFAULT 'producto'",
  },
  // Cambio de giro con archivado (Arquitectura A, punto en curso): al
  // confirmar un cambio de `modo_venta` con datos reales, el catálogo/
  // historial del giro ANTERIOR se archiva (ver `archivado_giro_en` en
  // productos/ordenes_compra/movimientos_inventario, backend/db.js) en vez
  // de borrarse de inmediato. Estas 3 columnas viven a nivel TENANT (no
  // por fila) porque solo puede haber UN lote archivado pendiente de
  // restaurar a la vez — si el tenant vuelve a elegir exactamente
  // `giro_anterior_archivado` dentro del año de `giro_archivo_en`, se
  // restaura; si no, el job de `control/utils/cambioGiroJob.js` purga
  // definitivamente al cumplirse el año (con aviso 3 días antes, marcado
  // en `giro_aviso_purga_enviado_en` para no mandarlo dos veces). NULL en
  // las 3 = no hay nada archivado pendiente (el caso normal, y también el
  // estado tras una restauración o una purga ya ejecutada).
  { nombre: 'giro_anterior_archivado', definicion: "ENUM('producto','servicio','farmacia','abarrotes','eventos','salon','bebidas','refaccionaria','materiaprima') NULL" },
  { nombre: 'giro_archivo_en', definicion: 'DATETIME NULL' },
  { nombre: 'giro_aviso_purga_enviado_en', definicion: 'DATETIME NULL' },
];

async function asegurarColumnasCicloVidaTenant(db) {
  const [columnas] = await db.query(
    `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'tenants'`
  );
  const nombres = columnas.map((c) => c.COLUMN_NAME);
  // Se recuerda si ESTA corrida fue la que agregó sucursales_habilitado —
  // el backfill de abajo solo debe disparar esa única vez (el momento en
  // que la columna nace), nunca en cada restart, o revertiría en silencio
  // una excepción que un operador haya apagado a mano para un tenant que
  // sigue en un grupo (la misma lección ya aprendida con ensureSchema()
  // del backend: un backfill debe ser condicional a un estado viejo
  // conocido, nunca incondicional).
  let sucursalesHabilitadoReciénAgregada = false;
  let ticketImpresionReciénAgregada = false;
  for (const { nombre, definicion } of COLUMNAS_NUEVAS) {
    if (!nombres.includes(nombre)) {
      await db.query(`ALTER TABLE tenants ADD COLUMN ${nombre} ${definicion}`);
      if (nombre === 'sucursales_habilitado') sucursalesHabilitadoReciénAgregada = true;
      if (nombre === 'ticket_impresion_habilitado') ticketImpresionReciénAgregada = true;
    }
  }
  if (sucursalesHabilitadoReciénAgregada) {
    await db.query(
      `UPDATE tenants SET sucursales_habilitado = 1
       WHERE grupo_sucursal_id IS NOT NULL AND sucursales_habilitado = 0`
    );
  }
  if (ticketImpresionReciénAgregada) {
    // Hereda el valor que cada tenant ya tenía en marca_lookfeel_habilitado
    // (único momento en que corre: la columna acaba de nacer en 0 para
    // todos). Nadie pierde el ticket de impresión que ya estaba usando.
    await db.query(
      `UPDATE tenants SET ticket_impresion_habilitado = marca_lookfeel_habilitado`
    );
  }

  // Giro "Refaccionaria"/"Materias primas" (punto en curso, dic 2026):
  // agregar un valor nuevo a un ENUM ya existente NUNCA basta con cambiar
  // el literal de arriba — una instalación que ya tenía la columna se
  // queda con el ENUM viejo hasta un ALTER MODIFY real (mismo patrón ya
  // documentado en backend/db.js para notificaciones_cliente.tipo). Se
  // revisan las 2 columnas que usan este mismo ENUM (modo_venta y
  // giro_anterior_archivado) por separado — nada garantiza que avancen
  // juntas si una sesión futura solo corrige una a mano. El check es por
  // 'materiaprima' (el valor más nuevo), no por 'refaccionaria' — así
  // cubre tanto la instalación que nunca tuvo ninguno de los 2 como la
  // que ya migró a refaccionaria pero no a materiaprima, en un solo
  // chequeo por columna.
  const [colsGiroEnum] = await db.query(
    `SELECT COLUMN_NAME, COLUMN_TYPE FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'tenants' AND COLUMN_NAME IN ('modo_venta', 'giro_anterior_archivado')`
  );
  const colModoVenta = colsGiroEnum.find((c) => c.COLUMN_NAME === 'modo_venta');
  if (colModoVenta && !colModoVenta.COLUMN_TYPE.includes('materiaprima')) {
    await db.query(
      "ALTER TABLE tenants MODIFY COLUMN modo_venta ENUM('producto','servicio','farmacia','abarrotes','eventos','salon','bebidas','refaccionaria','materiaprima') NOT NULL DEFAULT 'producto'"
    );
  }
  const colGiroAnterior = colsGiroEnum.find((c) => c.COLUMN_NAME === 'giro_anterior_archivado');
  if (colGiroAnterior && !colGiroAnterior.COLUMN_TYPE.includes('materiaprima')) {
    await db.query(
      "ALTER TABLE tenants MODIFY COLUMN giro_anterior_archivado ENUM('producto','servicio','farmacia','abarrotes','eventos','salon','bebidas','refaccionaria','materiaprima') NULL"
    );
  }
}

async function asegurarTablaApiCredenciales(db) {
  await db.query(`
    CREATE TABLE IF NOT EXISTS api_credenciales (
      id INT AUTO_INCREMENT PRIMARY KEY,
      tenant_slug VARCHAR(50) NOT NULL,
      api_usuario VARCHAR(100) NOT NULL,
      password_hash VARCHAR(255) NOT NULL,
      api_key_hash VARCHAR(255) NULL,
      activo TINYINT(1) NOT NULL DEFAULT 1,
      creado_por VARCHAR(100) NULL,
      creado_en DATETIME NOT NULL,
      actualizado_en DATETIME NOT NULL,
      UNIQUE KEY uq_api_credenciales_usuario (api_usuario),
      KEY idx_api_credenciales_tenant (tenant_slug)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  // Migración: instalaciones que ya crearon la tabla antes de cookieAuth (clave API)
  const [cols] = await db.query(
    `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'api_credenciales'`
  );
  const nombres = cols.map((c) => c.COLUMN_NAME);
  if (!nombres.includes('api_key_hash')) {
    await db.query('ALTER TABLE api_credenciales ADD COLUMN api_key_hash VARCHAR(255) NULL');
  }
  if (!nombres.includes('api_key')) {
    // columna legacy por si se usó nombre sin _hash en pruebas locales
    await db.query('ALTER TABLE api_credenciales ADD COLUMN api_key VARCHAR(255) NULL');
  }
}

// §58: agrupar tenants como sucursales del mismo negocio + usuarios
// compartidos válidos en cualquier sucursal del grupo. Un tenant
// pertenece a lo más un grupo (`tenants.grupo_sucursal_id`, NULL si no
// está asociado). La credencial vive SOLO aquí (BD de control) — el
// backend la verifica en vivo contra esta misma tabla (vía
// obtenerPoolControl(), la conexión que ya usa para resolver cualquier
// tenant por slug) en vez de replicarla en la tabla `usuarios` de cada
// tenant: una sola fuente de verdad, sin fan-out ni riesgo de
// inconsistencia entre sucursales.
//
// SIN FOREIGN KEY y SIN DELETE real, a propósito — validado contra MySQL
// real (2026-08-26): el usuario `control_app` solo tiene
// SELECT/INSERT/UPDATE/CREATE/ALTER (ver backend/scripts/lib/controlDb.js,
// decisión de seguridad del segmento 9b: credencial angosta) — le falta
// REFERENCES para crear un FK y DELETE para borrar filas. Mismo patrón ya
// usado en `orden_productos` (sin FK "porque productos se crea después")
// y en `api_credenciales.revocarCredencialApi()` (baja lógica con
// `activo = 0`, nunca DELETE). "Eliminar" un grupo aquí es soft-delete:
// se desactiva, se sueltan sus tenants y se desactivan sus usuarios —
// ver eliminarGrupoSucursal() en utils/sucursales.js.
async function asegurarTablasSucursales(db) {
  await db.query(`
    CREATE TABLE IF NOT EXISTS grupos_sucursal (
      id INT AUTO_INCREMENT PRIMARY KEY,
      nombre VARCHAR(200) NOT NULL,
      activo TINYINT(1) NOT NULL DEFAULT 1,
      creado_en DATETIME NOT NULL,
      actualizado_en DATETIME NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  // Migración: una instalación que ya tenía `grupos_sucursal` de un
  // intento anterior de este mismo segmento (antes de que `activo`
  // existiera) no tendría esta columna — CREATE TABLE IF NOT EXISTS es
  // no-op si la tabla ya existe.
  const [columnasGrupos] = await db.query(
    `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'grupos_sucursal'`
  );
  if (!columnasGrupos.map((c) => c.COLUMN_NAME).includes('activo')) {
    await db.query('ALTER TABLE grupos_sucursal ADD COLUMN activo TINYINT(1) NOT NULL DEFAULT 1');
  }

  const [columnasTenants] = await db.query(
    `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'tenants'`
  );
  const nombresTenants = columnasTenants.map((c) => c.COLUMN_NAME);
  if (!nombresTenants.includes('grupo_sucursal_id')) {
    await db.query('ALTER TABLE tenants ADD COLUMN grupo_sucursal_id INT NULL');
    await db.query('ALTER TABLE tenants ADD KEY idx_tenants_grupo_sucursal (grupo_sucursal_id)');
  }

  await db.query(`
    CREATE TABLE IF NOT EXISTS usuarios_sucursal (
      id INT AUTO_INCREMENT PRIMARY KEY,
      grupo_sucursal_id INT NOT NULL,
      usuario VARCHAR(100) NOT NULL,
      password_hash VARCHAR(255) NOT NULL,
      perfil VARCHAR(20) NOT NULL DEFAULT 'administrador',
      activo TINYINT(1) NOT NULL DEFAULT 1,
      creado_en DATETIME NOT NULL,
      actualizado_en DATETIME NOT NULL,
      UNIQUE KEY uq_usuarios_sucursal_grupo_usuario (grupo_sucursal_id, usuario),
      KEY idx_usuarios_sucursal_grupo (grupo_sucursal_id),
      CONSTRAINT chk_usuarios_sucursal_perfil CHECK (perfil IN ('administrador', 'fiscal'))
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
}

// Catálogo de planes (gobierno de funcionalidades por tenant, ver
// PROJECT_STATE.md). Vive solo — sin referencia a ningún tenant — un plan
// se crea y nombra ANTES de tener ningún cliente en mente; se asigna
// después desde la ficha de empresa (sección "Plan y funciones"), que
// copia estas columnas a `tenants` en ese momento. Editar el plan después
// no toca tenants ya asignados (ver nota de plan_id en COLUMNAS_NUEVAS).
//
// Sin DELETE físico una vez que algún tenant lo tiene asignado — se
// archiva con `activo = 0` (deja de ofrecerse para asignar a empresas
// nuevas, pero los tenants que ya lo tienen siguen funcionando igual).
// Mismo criterio soft-delete que el resto de este archivo.
// Columnas del catálogo de planes para los 10 flags nuevos (punto
// 349-350, ver stitch/gobierno-funcionalidades/NOTAS.md). DEFAULT 0 aquí
// (a diferencia de DEFAULT 1 en `tenants`) — mismo criterio que
// facturacion_habilitada/sucursales_habilitado/marca_lookfeel_habilitado
// ya existentes en esta tabla: un plan NUEVO que se crea desde /control
// no incluye nada por default, el operador lo elige a propósito. Las
// columnas de `tenants` son distintas a propósito (DEFAULT 1, para no
// romper tenants ya en producción) — un plan nuevo no tiene ese problema.
const COLUMNAS_PLANES_NUEVAS = [
  { nombre: 'ventas_habilitado', definicion: 'TINYINT(1) NOT NULL DEFAULT 0' },
  { nombre: 'gastos_habilitado', definicion: 'TINYINT(1) NOT NULL DEFAULT 0' },
  { nombre: 'inventarios_habilitado', definicion: 'TINYINT(1) NOT NULL DEFAULT 0' },
  { nombre: 'auditoria_habilitado', definicion: 'TINYINT(1) NOT NULL DEFAULT 0' },
  { nombre: 'cxc_habilitado', definicion: 'TINYINT(1) NOT NULL DEFAULT 0' },
  // Punto 508: a diferencia del resto de esta tabla (un plan NUEVO nace
  // sin nada, el operador lo elige), "Pedidos" se agrega aquí también en 0
  // — el "activo para todos" del usuario aplica solo a lo que YA existe
  // hoy (tenants reales + planes ya creados, ver backfill incondicional
  // más abajo), nunca a un plan que se cree DESPUÉS de este punto.
  { nombre: 'pedidos_habilitado', definicion: 'TINYINT(1) NOT NULL DEFAULT 0' },
  { nombre: 'resumen_financiero_habilitado', definicion: 'TINYINT(1) NOT NULL DEFAULT 0' },
  { nombre: 'reportes_por_reporte_habilitado', definicion: 'TINYINT(1) NOT NULL DEFAULT 0' },
  { nombre: 'reportes_cortes_habilitado', definicion: 'TINYINT(1) NOT NULL DEFAULT 0' },
  { nombre: 'reportes_eliminados_habilitado', definicion: 'TINYINT(1) NOT NULL DEFAULT 0' },
  { nombre: 'reportes_estado_inventario_habilitado', definicion: 'TINYINT(1) NOT NULL DEFAULT 0' },
  { nombre: 'reportes_estado_tickets_habilitado', definicion: 'TINYINT(1) NOT NULL DEFAULT 0' },
  { nombre: 'promociones_habilitado', definicion: 'TINYINT(1) NOT NULL DEFAULT 0' },
  // CRM (punto en curso) — mismo criterio que en `tenants`: DEFAULT 0,
  // ningún plan nuevo lo trae incluido hasta que el operador lo elige en
  // el asistente de /control. Sin regla de dependencia (no requiere
  // Ventas/Pedidos: lee la base de clientes directo de `usuarios`).
  { nombre: 'crm_habilitado', definicion: 'TINYINT(1) NOT NULL DEFAULT 0' },
  // Mismo criterio que en `tenants` arriba: columna propia, DEFAULT 0, con
  // backfill condicional desde marca_lookfeel_habilitado en
  // asegurarTablaPlanes() — ningún plan ya creado pierde el ticket de
  // impresión que ya traía incluido en "Marca propia".
  { nombre: 'ticket_impresion_habilitado', definicion: 'TINYINT(1) NOT NULL DEFAULT 0' },
  // Punto en curso (integración de pagos): gobierna si el plan se muestra
  // en el sitio público (clarvo.mx) — DEFAULT 0 a propósito, mismo
  // criterio que el resto de esta tabla: un plan nuevo (o ya existente,
  // incluidos los 3 registros de prueba E2E de este entorno) no se
  // publica solo porque exista la columna. El operador lo activa a
  // propósito desde /control.
  { nombre: 'publicado_sitio', definicion: 'TINYINT(1) NOT NULL DEFAULT 0' },
  // Punto en curso (2026-10-31): "Plan más elegido" en la isla pública —
  // ANTES vivía hardcodeado en clarvo-Site (`clave === "controla"`), sin
  // ningún campo real. DEFAULT 0, exclusivo (nunca más de un plan en 1 a
  // la vez — se aplica en control/utils/planes.js:marcarPlanDestacado(),
  // mismo patrón de "desmarca la anterior en el mismo endpoint" ya usado
  // para usuarios.es_cuenta_raiz, backend/server.js).
  { nombre: 'destacado', definicion: 'TINYINT(1) NOT NULL DEFAULT 0' },
  // Punto en curso (2026-10-27): segundo soft-delete de esta tabla, ver
  // cabecera de control/utils/planes.js — NULL = vivo (filtrado por
  // listarPlanes/obtenerPlan), con fecha = eliminado para siempre. DEFAULT
  // NULL implícito — ningún plan existente queda eliminado por agregar la
  // columna.
  { nombre: 'eliminado_en', definicion: 'DATETIME NULL' },
];

async function asegurarTablaPlanes(db) {
  await db.query(`
    CREATE TABLE IF NOT EXISTS planes (
      id INT AUTO_INCREMENT PRIMARY KEY,
      nombre VARCHAR(80) NOT NULL,
      descripcion VARCHAR(255) NULL,
      precio_mensual DECIMAL(10,2) NULL,
      precio_anual DECIMAL(10,2) NULL,
      max_usuarios INT NULL,
      sucursales_habilitado TINYINT(1) NOT NULL DEFAULT 0,
      facturacion_habilitada TINYINT(1) NOT NULL DEFAULT 0,
      portal_clientes_habilitado TINYINT(1) NOT NULL DEFAULT 1,
      marca_lookfeel_habilitado TINYINT(1) NOT NULL DEFAULT 0,
      disco_cuota_mb INT NULL,
      activo TINYINT(1) NOT NULL DEFAULT 1,
      eliminado_en DATETIME NULL,
      orden INT NOT NULL DEFAULT 0,
      creado_en DATETIME NOT NULL,
      actualizado_en DATETIME NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  // Migración: instalaciones que ya crearon `planes` antes del punto
  // 349-350 no tienen estas 10 columnas — mismo patrón de migración que
  // api_credenciales/api_key_hash más abajo en este archivo.
  const [columnasPlanes] = await db.query(
    `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'planes'`
  );
  const nombresPlanes = columnasPlanes.map((c) => c.COLUMN_NAME);
  let ticketImpresionPlanesReciénAgregada = false;
  let destacadoPlanesReciénAgregada = false;
  let pedidosPlanesReciénAgregada = false;
  for (const { nombre, definicion } of COLUMNAS_PLANES_NUEVAS) {
    if (!nombresPlanes.includes(nombre)) {
      await db.query(`ALTER TABLE planes ADD COLUMN ${nombre} ${definicion}`);
      if (nombre === 'ticket_impresion_habilitado') ticketImpresionPlanesReciénAgregada = true;
      if (nombre === 'destacado') destacadoPlanesReciénAgregada = true;
      if (nombre === 'pedidos_habilitado') pedidosPlanesReciénAgregada = true;
    }
  }
  if (ticketImpresionPlanesReciénAgregada) {
    await db.query('UPDATE planes SET ticket_impresion_habilitado = marca_lookfeel_habilitado');
  }
  // Punto 508: "activo para todos" — a diferencia de ticket_impresion
  // (backfill condicionado a otra columna) o destacado (solo el plan
  // "Controla"), aquí el usuario pidió explícitamente TODOS los planes ya
  // existentes en 1, sin condición. Solo corre la primera vez que la
  // columna se crea (misma guarda que las otras 2 de arriba) — nunca
  // vuelve a tocar un plan que un operador haya apagado a propósito
  // después.
  if (pedidosPlanesReciénAgregada) {
    await db.query('UPDATE planes SET pedidos_habilitado = 1');
  }
  if (destacadoPlanesReciénAgregada) {
    // Continuidad visual: hasta este punto "Plan más elegido" en la isla
    // pública estaba hardcodeado a la clave "controla" — este backfill de
    // una sola vez mantiene exactamente ese mismo resultado en cuanto la
    // columna real toma el control, para que el sitio no pierda la
    // insignia el día del deploy. `LIMIT 1`: si por error hay más de un
    // "Controla", nunca marca dos a la vez.
    await db.query("UPDATE planes SET destacado = 1 WHERE nombre LIKE '%Controla%' ORDER BY id LIMIT 1");
  }

  // Decisión del usuario (2026-11-23): "Clientes (CRM)" deja de ser
  // opt-in plan por plan como el resto del catálogo — va habilitado en
  // TODOS los planes salvo "Solicita". `crm_habilitado` nació con
  // DEFAULT 0 (punto 500-ish, construcción del CRM) ANTES de que esta
  // política existiera, así que no se puede reusar el patrón de
  // "recién agregada" de arriba (esa ventana de una sola vez ya se gastó
  // en esa sesión, con la política todavía sin decidir). Este backfill
  // usa su propio sentinel en `ajustes_globales` para que corra UNA sola
  // vez sin importar cuántos restarts pasen — después de aplicado, un
  // operador puede apagar CRM a mano en cualquier plan (incluso uno que
  // no sea Solicita) desde /control y ese valor nunca se vuelve a pisar.
  // v2 (no v1): la v1 de esta misma sesión solo backfilleaba `planes` —
  // al agregar el segundo UPDATE (tabla `tenants`, 2 líneas abajo) justo
  // después de que v1 ya había quedado marcada como aplicada en este
  // mismo entorno de prueba, re-usar la clave vieja habría dejado el
  // UPDATE de tenants sin correr NUNCA aquí. Mismo criterio que cualquier
  // sentinel de este archivo: si el EFECTO de un backfill cambia después
  // de que ya quedó marcado aplicado, la clave sube de versión — nunca se
  // reinicia a mano (`control_app` no tiene DELETE).
  const CLAVE_CRM_DEFAULT_APLICADO = 'crm_default_aplicado_v2';
  const [[{ total: crmDefaultAplicado }]] = await db.query(
    'SELECT COUNT(*) AS total FROM ajustes_globales WHERE clave = ?',
    [CLAVE_CRM_DEFAULT_APLICADO]
  );
  if (!crmDefaultAplicado) {
    await db.query("UPDATE planes SET crm_habilitado = 1 WHERE nombre NOT LIKE '%Solicita%'");
    // Modelo de 2 capas (igual que cualquier otro flag de gobierno, ver
    // CLAUDE.md): cambiar el catálogo de `planes` NUNCA se refleja solo
    // con eso en un tenant ya aprovisionado — `tenants.crm_habilitado` es
    // su propia copia, hecha en el momento en que se le asignó el plan.
    // Sin este segundo UPDATE, un tenant existente (como el de pruebas
    // "t1") seguiría viendo el candado 404 pese a que su plan ya dice
    // crm_habilitado=1 en el catálogo — exactamente el síntoma que el
    // usuario reportó ("que se vea en el sitio también"). Solo toca
    // tenants cuyo valor difiere del de su plan — un tenant sin plan
    // asignado (plan_id NULL) no matchea el JOIN y se queda como está.
    await db.query(
      `UPDATE tenants t
       JOIN planes p ON t.plan_id = p.id
       SET t.crm_habilitado = p.crm_habilitado
       WHERE t.crm_habilitado <> p.crm_habilitado`
    );
    await db.query(
      `INSERT INTO ajustes_globales (clave, valor) VALUES (?, ?)
       ON DUPLICATE KEY UPDATE valor = VALUES(valor)`,
      [CLAVE_CRM_DEFAULT_APLICADO, '1']
    );
  }

  // Semilla de arranque — solo si el catálogo está vacío (primera
  // instalación de este segmento). Nunca se reinserta ni se corrige
  // después: una vez que existe un solo plan, el operador es dueño del
  // catálogo desde /control.
  const [[{ total }]] = await db.query('SELECT COUNT(*) AS total FROM planes');
  if (total === 0) {
    const ahora = new Date();
    await db.query(
      `INSERT INTO planes
         (nombre, descripcion, precio_mensual, precio_anual, max_usuarios,
          sucursales_habilitado, facturacion_habilitada, portal_clientes_habilitado,
          marca_lookfeel_habilitado, disco_cuota_mb,
          ventas_habilitado, gastos_habilitado, inventarios_habilitado,
          auditoria_habilitado, cxc_habilitado, resumen_financiero_habilitado,
          reportes_por_reporte_habilitado, reportes_cortes_habilitado,
          reportes_eliminados_habilitado, reportes_estado_inventario_habilitado,
          reportes_estado_tickets_habilitado,
          activo, orden, creado_en, actualizado_en)
       VALUES ?`,
      [
        [
          ['Básico', 'Plan de entrada — sin sucursales ni Facturación.', 490, 4900, 5, 0, 0, 1, 0, 500, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, ahora, ahora],
          ['Pro', 'Incluye sucursales, Facturación, Ventas y Gastos.', 1490, 14900, 15, 1, 1, 1, 0, 2048, 1, 1, 1, 0, 1, 1, 1, 1, 1, 0, 1, 1, 2, ahora, ahora],
          ['Enterprise', 'Sin límite de usuarios, marca propia y todos los módulos incluidos.', null, null, null, 1, 1, 1, 1, 10240, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 3, ahora, ahora],
        ],
      ]
    );
  }

  // Punto en curso (integración de pagos): el catálogo público REAL vive
  // en clarvo-Site/src/data/plans.ts (confirmado por el usuario,
  // 2026-10-09 — fuente CLARVO_Planes.md) y en
  // OnboardingModal.tsx (mismos 4 nombres/precios duplicados a
  // propósito, repos separados). resolverPlanIdPorClave() en
  // control/utils/onboardingConversion.js busca esos nombres exactos
  // ("CLARVO Solicita", etc.).
  //
  // Primera versión de esta migración (ya corregida aquí) heredaba
  // módulos de 3 filas de prueba viejas (Básico/Pro/Enterprise) con una
  // asignación placeholder que NO coincidía con la copia real — el caso
  // más notorio: dejaba facturacion_habilitada=0 en Solicita, cuando la
  // propuesta de valor completa de ese plan ES facturación/CFDI. Esta
  // versión mapea cada módulo directo desde los `items` reales de
  // plans.ts. Sigue siendo best-effort en 2 cosas que esa fuente NO
  // especifica y el esquema de `planes` no modela todavía: (1) máximo de
  // usuarios de Solicita/Controla (plans.ts solo marca el límite a partir
  // de Crece: "Hasta 5 usuarios") — se infiere una progresión ascendente
  // razonable (1 y 3); (2) cuota de disco (no aparece en plans.ts en
  // absoluto) y máximo de SUCURSALES por cantidad ("Hasta 2"/"Hasta 5" —
  // la columna actual `sucursales_habilitado` es un booleano, no soporta
  // un tope numérico) quedan fuera de alcance de esta migración; ambos
  // confirmarlos/resolverlos con el usuario antes de depender de ellos
  // en producción.
  //
  // Idempotente de una sola vez: solo corre si ninguno de los 4 nombres
  // reales existe todavía, para no pisar ajustes que el operador ya haya
  // hecho a mano desde /control.
  const [[{ totalReal }]] = await db.query(
    `SELECT COUNT(*) AS totalReal FROM planes WHERE nombre IN ('CLARVO Solicita','CLARVO Controla','CLARVO Crece','CLARVO Domina')`
  );
  if (totalReal === 0) {
    const ahora2 = new Date();
    const columnasComunes = `
      (nombre, descripcion, precio_mensual, precio_anual, max_usuarios, disco_cuota_mb,
       facturacion_habilitada, portal_clientes_habilitado,
       ventas_habilitado, gastos_habilitado, cxc_habilitado, resumen_financiero_habilitado,
       reportes_por_reporte_habilitado, reportes_cortes_habilitado, reportes_eliminados_habilitado,
       reportes_estado_inventario_habilitado, reportes_estado_tickets_habilitado,
       ticket_impresion_habilitado,
       inventarios_habilitado, sucursales_habilitado, auditoria_habilitado, marca_lookfeel_habilitado,
       promociones_habilitado,
       publicado_sitio, activo, orden, creado_en, actualizado_en)`;

    await db.query(
      `INSERT INTO planes ${columnasComunes} VALUES
         ('CLARVO Solicita', 'Deja de perseguir facturas por WhatsApp.', 199, 1990, 1, 500,
          1, 1,
          0, 0, 0, 0,
          0, 0, 0,
          0, 0,
          0,
          0, 0, 0, 0,
          0,
          1, 1, 1, ?, ?),
         ('CLARVO Controla', 'Deja de administrar tu negocio a ciegas.', 599, 5990, 3, 1024,
          1, 1,
          1, 1, 1, 1,
          1, 0, 0,
          0, 0,
          1,
          0, 0, 0, 0,
          0,
          1, 1, 2, ?, ?),
         ('CLARVO Crece', 'Controla tu operación mientras tu negocio crece.', 799, 7990, 5, 2048,
          1, 1,
          1, 1, 1, 1,
          1, 1, 0,
          1, 0,
          1,
          1, 1, 1, 1,
          0,
          1, 1, 3, ?, ?),
         ('CLARVO Domina', 'Ten una visión completa de tu negocio.', 999, 9990, 10, 5120,
          1, 1,
          1, 1, 1, 1,
          1, 1, 1,
          1, 1,
          1,
          1, 1, 1, 1,
          1,
          1, 1, 4, ?, ?)`,
      [ahora2, ahora2, ahora2, ahora2, ahora2, ahora2, ahora2, ahora2]
    );
  }
}

// Punto 370: ajustes globales de la plataforma (clave/valor) — mismo
// patrón exacto que la tabla `configuracion` de cada tenant
// (backend/utils/config.js), pero a nivel plataforma (una sola fila por
// clave, sin importar el tenant). Primer uso: `imagen_max_mb` — el
// tamaño máximo de imagen (producto, foto de ticket, logo de ticket,
// marca, favicon) en TODA la app, configurable desde /control en vez de
// vivir en variables de entorno (antes 2 env vars distintas y
// desincronizadas entre sí — ver control/utils/ajustesGlobales.js).
async function asegurarTablaAjustesGlobales(db) {
  await db.query(`
    CREATE TABLE IF NOT EXISTS ajustes_globales (
      clave VARCHAR(100) PRIMARY KEY,
      valor TEXT NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
}

// Onboarding público (clarvo.mx → modal de alta, Segmento A, 2026-10-13):
// borrador especulativo de "empresa que está contratando el servicio",
// guardado ANTES de que exista ningún tenant real — ver
// control/utils/onboardingBorrador.js para toda la lógica de validación.
// Sin FK (mismo motivo que el resto de este archivo: control_app no tiene
// REFERENCES) y sin UNIQUE en slug/admin_email a propósito — un borrador
// especulativo puede chocar en teoría con otro, el candado real es contra
// `tenants.slug` en el momento de aprovisionar (Segmento B).
async function asegurarTablaOnboardingBorradores(db) {
  await db.query(`
    CREATE TABLE IF NOT EXISTS onboarding_borradores (
      id INT AUTO_INCREMENT PRIMARY KEY,
      token VARCHAR(64) NOT NULL,
      plan_clave VARCHAR(30) NOT NULL,
      ciclo ENUM('mensual','anual') NOT NULL DEFAULT 'mensual',
      nombre_empresa VARCHAR(255) NULL,
      slug VARCHAR(50) NULL,
      contacto_email VARCHAR(200) NULL,
      nombre_comercial VARCHAR(255) NULL,
      zona_horaria VARCHAR(64) NOT NULL DEFAULT 'America/Mexico_City',
      admin_email VARCHAR(200) NULL,
      admin_password_hash VARCHAR(255) NULL,
      paso_actual VARCHAR(30) NOT NULL DEFAULT 'plan',
      estado ENUM('activo','convertido','abandonado') NOT NULL DEFAULT 'activo',
      creado_en DATETIME NOT NULL,
      actualizado_en DATETIME NOT NULL,
      UNIQUE KEY uq_onboarding_borradores_token (token)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  // Punto en curso (cobrar primero): el pago se rastrea APARTE de
  // `estado` — `estado` sigue describiendo el ciclo de vida del borrador
  // (activo→convertido), nunca "ya pagó". `pago_estado` es NULL mientras
  // el prospecto no llega al paso Pago; 'pendiente' cubre tanto tarjeta en
  // vuelo como OXXO/SPEI esperando confirmación — el webhook es el único
  // que lo pasa a 'confirmado' (y dispara convertirBorrador()) o
  // 'fallido' (nunca aprovisiona). metodo_pago se guarda solo para mostrar
  // el mensaje correcto en el paso Completado (tarjeta vs OXXO/SPEI).
  const [columnasBorradores] = await db.query(
    `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'onboarding_borradores'`
  );
  const nombresBorradores = columnasBorradores.map((c) => c.COLUMN_NAME);
  const COLUMNAS_BORRADOR_PAGO = [
    { nombre: 'stripe_checkout_session_id', definicion: 'VARCHAR(255) NULL' },
    { nombre: 'metodo_pago', definicion: "VARCHAR(20) NULL" },
    { nombre: 'pago_estado', definicion: "ENUM('pendiente','confirmado','fallido') NULL" },
    // Reporte de cupones (punto en curso): código de Stripe realmente
    // usado al pagar (si el prospecto escribió uno en la página de
    // Checkout — allow_promotion_codes, ver stripePagos.js) y el
    // utm_source con el que llegó a clarvo.mx, si clarvo-Site lo captura
    // y lo manda al crear el borrador. NULL es honesto: "no se sabe",
    // nunca un valor inventado.
    { nombre: 'stripe_promotion_code', definicion: 'VARCHAR(100) NULL' },
    { nombre: 'utm_source', definicion: 'VARCHAR(100) NULL' },
    // Punto en curso (cupones prueba vs producción): `session.livemode`
    // real de Stripe (nunca el toggle de plataforma, que puede cambiar
    // después del pago) — 1 = cobro real, 0 = modo prueba. NULL = fila
    // de antes de esta columna, sin clasificar todavía (ver script de
    // backfill, que resuelve contra Stripe con las 2 llaves). El reporte
    // de cupones (reporteCupones.js) excluye todo lo que no sea 1.
    { nombre: 'stripe_livemode', definicion: 'TINYINT(1) NULL' },
    // Recordatorios de activación (punto en curso): cuándo se mandó el
    // último, y cuántos van — el scheduler de control/utils/recordatorios.js
    // los usa para decidir si ya toca otro o si hay que archivar.
    { nombre: 'ultimo_recordatorio_en', definicion: 'DATETIME NULL' },
    { nombre: 'intentos_recordatorio', definicion: 'INT NOT NULL DEFAULT 0' },
    // Punto en curso (nombre real + evidencia de T&C): el onboarding
    // nunca pedía el nombre de la persona — usuarios.nombre (backend)
    // quedaba NULL para toda cuenta creada aquí. Un solo campo, mismo
    // dato que ya usa "Mi Cuenta" (nunca nombre/apellidos separados).
    { nombre: 'admin_nombre', definicion: 'VARCHAR(200) NULL' },
    // Arquitectura A ("Registrar venta" por giro de negocio, punto en
    // curso): giro elegido en el wizard público (clarvo-Site) — NULL si
    // el visitante lo pospuso o nunca llegó a ese paso. Se copia a
    // `tenants.modo_venta` al convertir el borrador (ver
    // onboardingConversion.js); sin valor aquí, ese default ya es
    // 'producto' (el modal actual, cero cambio).
    { nombre: 'giro_negocio', definicion: 'VARCHAR(20) NULL' },
  ];
  for (const { nombre, definicion } of COLUMNAS_BORRADOR_PAGO) {
    if (!nombresBorradores.includes(nombre)) {
      await db.query(`ALTER TABLE onboarding_borradores ADD COLUMN ${nombre} ${definicion}`);
    }
  }
}

// Punto en curso (Upscale): catálogo de funcionalidades vendibles por
// separado, encima del plan base de un tenant — su costo se suma a la
// mensualidad/anualidad de la suscripción bajo la misma regla de ciclo
// que el plan (tipo_cobro='recurrente'), o se cobra una sola vez
// (tipo_cobro='unico', solo usa precio_unico). Esta tabla es SOLO el
// catálogo (qué funcionalidades existen y cuánto cuestan) — asignar una
// funcionalidad a un tenant específico y facturarla de verdad es trabajo
// aparte, fuera de alcance de este punto.
async function asegurarTablaUpscale(db) {
  await db.query(`
    CREATE TABLE IF NOT EXISTS funcionalidades_upscale (
      id INT AUTO_INCREMENT PRIMARY KEY,
      nombre VARCHAR(120) NOT NULL,
      descripcion VARCHAR(255) NULL,
      tipo_cobro ENUM('recurrente','unico') NOT NULL DEFAULT 'recurrente',
      precio_mensual DECIMAL(10,2) NULL,
      precio_anual DECIMAL(10,2) NULL,
      precio_unico DECIMAL(10,2) NULL,
      activo TINYINT(1) NOT NULL DEFAULT 1,
      orden INT NOT NULL DEFAULT 0,
      creado_en DATETIME NOT NULL,
      actualizado_en DATETIME NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  // Primer caso real de funcionalidad con un efecto concreto en el
  // sistema (punto en curso, "Almacenamiento +500 MB"): NULL para
  // cualquier funcionalidad que NO otorgue disco (ej. "Soporte
  // prioritario 24/7") — ver utils/tenantUpscaleCompra.js, que es el
  // único lugar que lee esta columna para decidir cuánta cuota sumar.
  const [columnasUpscale] = await db.query(
    `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'funcionalidades_upscale'`
  );
  if (!columnasUpscale.map((c) => c.COLUMN_NAME).includes('disco_mb')) {
    await db.query('ALTER TABLE funcionalidades_upscale ADD COLUMN disco_mb INT NULL');
  }
  // Segundo efecto real (punto en curso, "+1 usuario de panel"): mismo
  // patrón que disco_mb arriba, NULL para cualquier funcionalidad que no
  // otorgue usuarios. Generaliza el catálogo a un segundo tipo de
  // recurso sin tocar disco_mb ni su lectura existente.
  if (!columnasUpscale.map((c) => c.COLUMN_NAME).includes('usuarios_otorgados')) {
    await db.query('ALTER TABLE funcionalidades_upscale ADD COLUMN usuarios_otorgados INT NULL');
  }
  // Único caso de este archivo que SÍ persiste algo en el catálogo de
  // Stripe (punto en curso, descubierto validando contra la API real de
  // Stripe): a diferencia de un Checkout Session (price_data.product_data
  // inline, siempre efímero), `stripe.subscriptionItems.create()` EXIGE
  // un Product ya existente — no acepta product_data. Se crea una sola
  // vez por funcionalidad (lazy, la primera compra que la necesite) y se
  // reusa siempre después — ver tenantUpscaleCompra.js:obtenerOCrearProductoStripe().
  // El PRECIO sigue siendo ad-hoc (price_data con unit_amount/recurring
  // calculado en cada compra) — solo el contenedor "Product" se persiste.
  if (!columnasUpscale.map((c) => c.COLUMN_NAME).includes('stripe_product_id')) {
    await db.query('ALTER TABLE funcionalidades_upscale ADD COLUMN stripe_product_id VARCHAR(255) NULL');
  }
}

// Asignación real de una funcionalidad_upscale a un tenant (el "trabajo
// aparte" que el comentario de arriba dejaba fuera de alcance a
// propósito) — un renglón por cada compra. tenant_id/funcionalidad_id sin
// FK (mismo motivo que plan_id en tenants: control_app no tiene privilegio
// REFERENCES). primer_cobro_estado describe SOLO el cobro del primer
// ciclo: 'cobrado_hoy' si se pagó de inmediato vía Stripe Checkout
// (faltaban más de 20 días para el corte), 'pendiente_corte' si se aplicó
// sin cobrar porque faltaban 20 días o menos — a partir de ahí, el monto
// ya vive en tenants.disco_upscale_monto y se cobra junto con el plan en
// cada corte futuro sin distinción (ver tenantUpscaleCompra.js).
async function asegurarTablaUpscaleActivos(db) {
  await db.query(`
    CREATE TABLE IF NOT EXISTS tenant_upscales_activos (
      id INT AUTO_INCREMENT PRIMARY KEY,
      tenant_id INT NOT NULL,
      funcionalidad_id INT NOT NULL,
      cantidad INT NOT NULL DEFAULT 1,
      disco_mb_otorgado INT NULL,
      usuarios_otorgados INT NULL,
      monto_recurrente DECIMAL(10,2) NOT NULL,
      ciclo ENUM('mensual','anual') NOT NULL,
      primer_cobro_estado ENUM('cobrado_hoy','pendiente_corte') NOT NULL,
      stripe_checkout_session_id VARCHAR(255) NULL,
      activo TINYINT(1) NOT NULL DEFAULT 1,
      creado_en DATETIME NOT NULL,
      actualizado_en DATETIME NOT NULL,
      KEY idx_tenant_upscales_tenant (tenant_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  const [columnas] = await db.query(
    `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'tenant_upscales_activos'`
  );
  const nombres = columnas.map((c) => c.COLUMN_NAME);
  if (!nombres.includes('usuarios_otorgados')) {
    await db.query('ALTER TABLE tenant_upscales_activos ADD COLUMN usuarios_otorgados INT NULL');
  }
  // Decisión del usuario (punto en curso): el upscale recurrente ya NO
  // solo se "suma a tenants.disco_upscale_monto para cobrarse junto con
  // el plan" de forma conceptual — ahora SE AGREGA como un Subscription
  // Item real a la misma Subscription de Stripe del tenant
  // (stripe.subscriptionItems.create), para que Stripe lo cobre de
  // verdad en cada corte sin intervención manual. Este id es necesario
  // para poder quitar/actualizar ese item si el tenant cancela el
  // upscale o cambia de cantidad.
  if (!nombres.includes('stripe_subscription_item_id')) {
    await db.query('ALTER TABLE tenant_upscales_activos ADD COLUMN stripe_subscription_item_id VARCHAR(255) NULL');
  }
}

// Idempotencia de webhooks de Stripe: un mismo evento puede reenviarse
// (reintentos de red, redelivery manual desde el Dashboard) — sin esto,
// un checkout.session.completed duplicado reintentaría
// convertirBorrador()/el correo de credenciales dos veces. Solo guarda el
// id del evento, nunca el payload completo (no hace falta, y evita
// guardar datos de pago innecesarios).
async function asegurarTablaStripeEventos(db) {
  await db.query(`
    CREATE TABLE IF NOT EXISTS stripe_eventos_procesados (
      event_id VARCHAR(255) PRIMARY KEY,
      tipo VARCHAR(100) NOT NULL,
      procesado_en DATETIME NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
}

// Punto en curso (archivado automático de trial vencido sin pago): el
// link de "tienes 15 días para cambiar de opinión" que se manda por
// correo cuando se archiva un tenant NUNCA puede pasar por /admin ni por
// el candado anti-enumeración de slugs (ver CLAUDE.md, punto 422) — un
// tenant en estado='baja' responde 404 genérico ahí a propósito. Mismo
// patrón que `onboarding_borradores` (token aleatorio de 48 hex,
// sin FK — control_app no tiene REFERENCES) pero mucho más simple: solo
// necesita identificar el tenant y expirar. `usado_en` NULL = el link
// sigue vigente; se llena al completar el pago (nunca se borra la fila,
// mismo criterio de "nunca DELETE real" del resto de esta BD — un token
// ya usado simplemente deja de ser válido de nuevo, ver validarToken()).
async function asegurarTablaReactivacionTokens(db) {
  await db.query(`
    CREATE TABLE IF NOT EXISTS reactivacion_tokens (
      id INT AUTO_INCREMENT PRIMARY KEY,
      tenant_id INT NOT NULL,
      token VARCHAR(64) NOT NULL,
      expira_en DATETIME NOT NULL,
      usado_en DATETIME NULL,
      creado_en DATETIME NOT NULL,
      UNIQUE KEY uq_reactivacion_tokens_token (token),
      KEY idx_reactivacion_tokens_tenant (tenant_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
}

// Encuesta de salida (propuesta C1, siempre antes de confirmar la
// cancelación — ver control/utils/cancelacionSuscripcion.js). tenant_id
// SIN FK (mismo motivo que el resto de esta BD: control_app no tiene
// REFERENCES) y `slug` DENORMALIZADO a propósito — el reporte de
// Control (Sección E) debe seguir leyendo el nombre del tenant aunque
// ese tenant se dé de baja/elimine después; un JOIN contra `tenants` lo
// perdería. SIN DELETE real: control_app no tiene ese privilegio en
// ninguna tabla (ver nota de `grupos_sucursal` arriba) y de todas formas
// un historial de motivos de cancelación nunca debería borrarse.
async function asegurarTablaCancelacionesEncuesta(db) {
  await db.query(`
    CREATE TABLE IF NOT EXISTS cancelaciones_encuesta (
      id INT AUTO_INCREMENT PRIMARY KEY,
      tenant_id INT NOT NULL,
      slug VARCHAR(50) NOT NULL,
      motivo VARCHAR(60) NOT NULL,
      comentario TEXT NULL,
      creado_en DATETIME NOT NULL,
      KEY idx_cancelaciones_encuesta_tenant (tenant_id),
      KEY idx_cancelaciones_encuesta_motivo (motivo)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  // Propuesta de retención por correo (punto en curso, reemplaza el
  // botón "Subir plan" del reporte — no tenía sentido subir de plan a
  // alguien que ya cancela): el operador dispara el envío a mano desde
  // el reporte de Control, NUNCA automático (no hay operadores de
  // llamada todavía, decisión explícita del usuario — el contenido real
  // de la campaña se programa después, esto solo deja la mecánica
  // lista). NULL = nunca se le envió una propuesta por esta cancelación.
  const [columnas] = await db.query(
    `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'cancelaciones_encuesta'`
  );
  if (!columnas.map((c) => c.COLUMN_NAME).includes('propuesta_enviada_en')) {
    await db.query('ALTER TABLE cancelaciones_encuesta ADD COLUMN propuesta_enviada_en DATETIME NULL');
  }
}

// Gate de Términos y Condiciones al final del onboarding (solo cuenta
// raíz, Propuesta 1 — scroll obligatorio). `terminos_versiones` guarda el
// contenido COMPLETO de cada versión publicada, nunca solo la vigente —
// igual que `cancelaciones_encuesta`, es un historial que nunca se borra
// (control_app no tiene DELETE, ver nota de `grupos_sucursal` arriba).
// Solo una fila puede tener `activo=1` a la vez; publicar una versión
// nueva desactiva la anterior en la misma transacción lógica (ver
// control/utils/terminosCondiciones.js:publicarVersion). `tenant_slug` en
// `terminos_aceptaciones` usa el sentinel `__base__` para el sitio base
// (sin tenant) — mismo criterio que "aplica a tenant y sitio base por
// igual" ya establecido en el resto del proyecto.
async function asegurarTablasTerminos(db) {
  await db.query(`
    CREATE TABLE IF NOT EXISTS terminos_versiones (
      id INT AUTO_INCREMENT PRIMARY KEY,
      version VARCHAR(20) NOT NULL,
      contenido LONGTEXT NOT NULL,
      resumen_cambios TEXT NULL,
      activo TINYINT(1) NOT NULL DEFAULT 0,
      publicado_por VARCHAR(200) NULL,
      creado_en DATETIME NOT NULL,
      UNIQUE KEY uq_terminos_versiones_version (version),
      KEY idx_terminos_versiones_activo (activo)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  await db.query(`
    CREATE TABLE IF NOT EXISTS terminos_aceptaciones (
      id INT AUTO_INCREMENT PRIMARY KEY,
      tenant_slug VARCHAR(100) NOT NULL,
      usuario VARCHAR(200) NOT NULL,
      version_id INT NOT NULL,
      aceptado_en DATETIME NOT NULL,
      ip VARCHAR(64) NULL,
      KEY idx_terminos_aceptaciones_tenant (tenant_slug),
      KEY idx_terminos_aceptaciones_version (version_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  // Punto en curso (nombre real + evidencia de T&C): `usuario` es solo el
  // login/RFC (puede ser un SINFISCAL-xxxx generado) — nunca prueba quién
  // aceptó de verdad. Estas 2 columnas guardan una FOTO del nombre/correo
  // reales de `usuarios` tomada en el instante exacto del clic en
  // Aceptar — nunca se resuelven por JOIN contra el valor ACTUAL, porque
  // si el cliente cambia su nombre después en Mi Cuenta, el historial
  // legal debe seguir mostrando lo que era cierto EN ESE MOMENTO.
  const [columnasAceptaciones] = await db.query(
    `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'terminos_aceptaciones'`
  );
  const nombresAceptaciones = columnasAceptaciones.map((c) => c.COLUMN_NAME);
  if (!nombresAceptaciones.includes('nombre_completo')) {
    await db.query('ALTER TABLE terminos_aceptaciones ADD COLUMN nombre_completo VARCHAR(200) NULL');
  }
  if (!nombresAceptaciones.includes('email')) {
    await db.query('ALTER TABLE terminos_aceptaciones ADD COLUMN email VARCHAR(200) NULL');
  }

  // Punto en curso (editor Markdown seguro, nunca HTML): `formato`
  // distingue filas publicadas con el editor VIEJO (HTML de confianza,
  // renderizado tal cual — único hueco de inyección real que tenía este
  // feature) de las publicadas con el editor NUEVO (Markdown, siempre
  // convertido a DOM vía nodos reales, nunca innerHTML con el texto del
  // usuario). El DEFAULT 'markdown' es correcto para toda fila FUTURA —
  // el backfill de abajo corre UNA SOLA VEZ (dentro de este mismo `if`,
  // que solo entra si la columna no existía) y solo puede tocar filas
  // que YA existían antes de este punto, nunca una publicada después.
  const [columnasVersiones] = await db.query(
    `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'terminos_versiones'`
  );
  const nombresVersiones = columnasVersiones.map((c) => c.COLUMN_NAME);
  if (!nombresVersiones.includes('formato')) {
    await db.query(
      "ALTER TABLE terminos_versiones ADD COLUMN formato ENUM('markdown','html_legacy') NOT NULL DEFAULT 'markdown'"
    );
    await db.query("UPDATE terminos_versiones SET formato = 'html_legacy'");
  }
}

// Punto 467 — vista "Financiero" de /control: gasto operativo de la
// PLATAFORMA (lo que a Clarvo le cuesta operar Clarvo: VPS, Garage/S3,
// comisión Stripe, licencias), nunca el gasto de un tenant (eso ya
// existe aparte, por tenant, en `gastos` dentro de cada BD tenant_*).
// Se captura a mano porque viene de otras plataformas sin API propia que
// lo reporte — mismo criterio que el usuario confirmó explícito. Sin
// columna de tipo "ingreso": el ingreso NUNCA se captura aquí, es 100%
// digital (Stripe) — ver financieroResumen.js. `eliminado_en` en vez de
// DELETE real: control_app no tiene privilegio DELETE (mismo gotcha que
// el resto de `control_tenants`, ver comentario de
// asegurarTablasSucursales/api_credenciales).
async function asegurarTablaFinanciero(db) {
  await db.query(`
    CREATE TABLE IF NOT EXISTS control_gastos_operativos (
      id INT AUTO_INCREMENT PRIMARY KEY,
      fecha DATE NOT NULL,
      concepto VARCHAR(200) NOT NULL,
      proveedor VARCHAR(150) NULL,
      categoria VARCHAR(100) NOT NULL,
      monto DECIMAL(10,2) NOT NULL,
      iva_incluido TINYINT(1) NOT NULL DEFAULT 0,
      tiene_factura TINYINT(1) NOT NULL DEFAULT 1,
      recurrente TINYINT(1) NOT NULL DEFAULT 0,
      notas TEXT NULL,
      creado_por VARCHAR(200) NULL,
      creado_en DATETIME NOT NULL,
      eliminado_en DATETIME NULL,
      KEY idx_gastos_operativos_fecha (fecha),
      KEY idx_gastos_operativos_categoria (categoria)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  // Snapshot mensual de utilidad — se escribe (UPSERT) cada vez que se
  // calcula el resumen financiero del mes EN CURSO (ver
  // financieroResumen.js:upsertUtilidadMensual). Nunca se reescribe un
  // mes ya cerrado (deja de recibir upserts en cuanto cambia el mes
  // calendario) — así se construye historial real hacia adelante en vez
  // de fabricar datos retroactivos que no existen. `fuente_ingreso`
  // documenta la limitación conocida: hoy el ingreso es el MRR vigente
  // (proxy razonable, no es lo mismo que "ya cobrado"), cambia a
  // 'facturacion_real' el día que exista el módulo de facturación y se
  // pueda leer el ingreso facturado/cobrado real — motivo exacto por el
  // que esta tabla existe desde ahora en vez de calcular todo al vuelo.
  await db.query(`
    CREATE TABLE IF NOT EXISTS control_utilidad_mensual (
      periodo CHAR(7) PRIMARY KEY,
      ingreso DECIMAL(12,2) NOT NULL DEFAULT 0,
      gasto DECIMAL(12,2) NOT NULL DEFAULT 0,
      fuente_ingreso ENUM('mrr_estimado','facturacion_real') NOT NULL DEFAULT 'mrr_estimado',
      actualizado_en DATETIME NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
}

// Punto 469+ — ciclo de vida de "Solicitar factura" (CFDI real, vía SAT)
// desde Mi Cuenta hasta el ZIP que Control sube. UNIQUE(tenant_slug,
// invoice_id): un tenant no puede abrir 2 solicitudes para el MISMO cobro
// — si la rechazan, reenviar reutiliza la misma fila (nunca una fila
// nueva), mismo criterio que "un ticket, una bitácora" del resto del
// sitio. Los datos fiscales (razón social/RFC/régimen/CP) se guardan
// como SNAPSHOT del momento de la solicitud — si el tenant corrige su
// CSF después, la solicitud ya enviada conserva los datos con los que se
// generó, nunca se actualiza sola.
async function asegurarTablaSolicitudesFactura(db) {
  await db.query(`
    CREATE TABLE IF NOT EXISTS tenant_solicitudes_factura (
      id INT AUTO_INCREMENT PRIMARY KEY,
      tenant_slug VARCHAR(80) NOT NULL,
      folio VARCHAR(20) NOT NULL,
      invoice_id VARCHAR(60) NOT NULL,
      periodo_etiqueta VARCHAR(40) NOT NULL,
      monto DECIMAL(10,2) NOT NULL,
      razon_social VARCHAR(255) NOT NULL,
      rfc VARCHAR(20) NOT NULL,
      regimen_fiscal VARCHAR(255) NOT NULL,
      codigo_postal VARCHAR(10) NOT NULL,
      estado ENUM('solicitada','en_proceso','lista','rechazada') NOT NULL DEFAULT 'solicitada',
      motivo_rechazo TEXT NULL,
      factura_zip_nombre VARCHAR(255) NULL,
      creado_en DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      actualizado_en DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      UNIQUE KEY uq_solicitud_tenant_invoice (tenant_slug, invoice_id),
      UNIQUE KEY uq_solicitud_folio (folio),
      KEY idx_solicitud_estado (estado)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  // Retención de 30 días para facturas "lista" (bug real reportado: se
  // quedaban indefinidas, nunca se borraban ni la fila ni el ZIP real en
  // Garage) — soft-delete, control_app no tiene DELETE (ver nota de
  // grupos_sucursal/api_credenciales arriba, mismo motivo). NULL = fila
  // viva; con fecha = purgada (automático a los 30 días desde
  // actualizado_en) o borrada a mano desde /control. Ver
  // facturacionGestion.js:eliminarSolicitud/purgarSolicitudesListasVencidas.
  const [columnasSolicitudFactura] = await db.query(
    `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'tenant_solicitudes_factura'`
  );
  if (!columnasSolicitudFactura.map((c) => c.COLUMN_NAME).includes('eliminado_en')) {
    await db.query('ALTER TABLE tenant_solicitudes_factura ADD COLUMN eliminado_en DATETIME NULL');
  }
}

module.exports = {
  asegurarColumnasCicloVidaTenant,
  asegurarTablaFinanciero,
  asegurarTablaSolicitudesFactura,
  asegurarTablaApiCredenciales,
  asegurarTablasSucursales,
  asegurarTablaPlanes,
  asegurarTablaAjustesGlobales,
  asegurarTablaOnboardingBorradores,
  asegurarTablaStripeEventos,
  asegurarTablaUpscale,
  asegurarTablaUpscaleActivos,
  asegurarTablaCancelacionesEncuesta,
  asegurarTablasTerminos,
  asegurarTablaReactivacionTokens,
  // Exportadas solo para que test/unit/ensureSchema.test.js derive sus
  // fixtures y conteos esperados de la fuente real, en vez de mantener una
  // copia a mano que se desincroniza cada vez que se agrega una columna
  // (hallazgo N-02, sonar_1.1.html — 2 veces ya se rompió por esto).
  COLUMNAS_NUEVAS,
  COLUMNAS_PLANES_NUEVAS,
};
