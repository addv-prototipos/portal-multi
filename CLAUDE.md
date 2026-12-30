# CLAUDE.md — Portal de Facturación ADDV (Clarvo)

Contexto operativo persistente para cualquier sesión de Claude que trabaje
en este repo. Este archivo es el **master prompt** — reglas, protocolo,
stack, convenciones y estado arquitectónico de alto nivel. NO es el
historial de features: para eso existen `PROJECT_STATE.md` (fuente de
verdad punto por punto, ~325+ entradas), `cmem.md` (respaldo manual estilo
claude-mem de esta misma conversación) y Claude Mem
(`mcp__plugin_claude-mem_mcp-search__*`, observaciones automáticas
cross-sesión). Para instrucciones de instalación/operación, ver
`README.md`.

**Si necesitas el detalle de una feature/bug pasado**: busca primero en
`PROJECT_STATE.md` por número de punto o palabra clave; si no aparece o
falta contexto de decisión, consulta Claude Mem (`mem-search` o
`get_observations`) y `cmem.md`. Este archivo solo debe crecer con reglas
**nuevas y persistentes** (convenciones, gotchas, decisiones de
arquitectura), nunca con narrativa de "qué se hizo hoy" — esa va a
`PROJECT_STATE.md`.

## Protocolo de trabajo

Este proyecto opera bajo el protocolo `addv-web-app` (skill de Claude Code,
`~/.claude/skills/addv-web-app/SKILL.md`, global — actualizada 2026-08-31
desde su repo propio `github.com/antonioprado-sketch/addv-web-app`): sitio
corporativo/reputacional, flujo obligatorio de **8 pasos** — Analizar →
Revisar impacto → Criticar y mejorar el requerimiento → Propuesta visual
(antes/después) → Confirmar → Implementar → Probar (unitarias **y**
funcionales) → Asegurar (nada sensible en el frontend, todo cifrado en
tránsito/reposo) — no asumir requisitos ambiguos, no implementar sin
aprobación explícita del segmento, piso no negociable de UX/accesibilidad/
rendimiento/seguridad/Docker/pruebas/calidad de código. Mantener siempre
actualizados `PROJECT_STATE.md`, este archivo, `README.md` y
`pendientes.html`.

**Coexistencia con opencode** (2026-11-06): el mismo repo se trabaja también
con opencode bajo este protocolo. `opencode.jsonc` declara
`instructions: ["opencode.md"]` y `default_agent: "addv-orchestrator"`;
`.opencode/agent/` contiene el orquestador y 5 subagentes
(`claude-memory`, `vultr-operator`, `skills-sync`, `project-auditor`,
`docs-keeper`). `opencode.md` es el espejo operativo de `AGENTS.md`/
`CLAUDE.md`; si una regla persistente cambia, se actualiza en ambos. Claude
Mem se lee solo en modo lectura y no sustituye `cmem.md`. Después de tocar
`opencode.jsonc` o los agentes hay que reiniciar opencode. La skill
`addv-web-app` es dual desde esta fecha: la canónica vive en
`D:\srv\addv-web-app\SKILL.md` y se sincroniza a
`~/.claude/skills/addv-web-app/` y `~/.agents/skills/addv-web-app/`.

**Herramientas de eficiencia instaladas para este protocolo** (ver la
skill `addv-web-app`, sección "Herramientas complementarias"):
`agent-skills` (24 skills de vercel-labs/addyosmani, symlinkeadas en
`.agents/skills/` — gitignored, estado de entorno local, no código del
sitio) y `prompt-master` (`~/.claude/skills/prompt-master`, solo se activa
si se pide explícitamente redactar/mejorar un prompt).

## Gobernanza de funcionalidades: todo módulo se mapea en Control (no negociable)

Decisión del usuario, 2026-10-01 — esta regla no se omite por ningún
motivo, en ninguna sesión futura.

Cualquier funcionalidad, módulo, submenú o pestaña — **existente o
nueva** — del portal de cliente o del panel admin (Ventas, Gastos,
Inventarios, Auditoría, Proveedores, Reportes y sus sub-pestañas
("Por reporte"/"Cortes"/"Eliminados"/"Estado del inventario"), Cuentas
por cobrar, Resumen financiero, Sucursales, Marca propia, Facturación,
el portal de clientes mismo, y cualquier superficie futura) DEBE quedar
activable/desactivable desde `/control`. `/control` es quien gobierna el
onboarding del cliente que compra Clarvo, su configuración inicial y
cualquier upscale futuro — ninguna funcionalidad puede quedar fuera de
ese punto único de gobierno.

**"Mapeado en Control" significa, en concreto** (patrón ya implementado
en el punto 347, Fase 0-1 — replicar exacto, nunca reinventar):
1. Columna/flag en `control_tenants.tenants` (o en el catálogo `planes`).
2. Expuesta en el SELECT de `tenantContext.js` (backend) + equivalente
   de `control`.
3. `requiereFeature()` en CADA ruta del módulo — 404, nunca 403, y
   SIEMPRE antes de `requireAdminAuth`/`requireUserAuth` (el 404 no
   puede depender de tener credenciales válidas).
4. Toggle visible en `/control` para prenderla/apagarla por tenant o
   por plan.
5. Si el módulo depende de otro (ej. Proveedores depende de Inventarios
   o Gastos), la regla de dependencia (bloqueo/cascada/auto-activación/
   advertencia) se documenta y valida con el mismo criterio que el
   catálogo ya diseñado en `stitch/gobierno-funcionalidades/NOTAS.md`.

**Módulos nuevos ya mapeados con este patrón (23 nov 2026, trabajo
local, sin desplegar)**: Pedidos (`pedidos_habilitado`, punto 508,
dependiente de Ventas) y "Clientes (CRM)" (`crm_habilitado`, puntos
514-515, sin dependencia, activo por default salvo plan Solicita). Ver
gotchas de gobierno en la sección de abajo antes de tocar cualquiera de
los dos.

**Proveedores**: no es una superficie/app separada — vive dentro del
mismo ecosistema admin/portal de clientes (confirmado por el usuario,
2026-10-01). Si en el futuro gana una vía de acceso propia (tipo portal,
login propio), le aplica esta misma regla de mapeo en Control desde el
momento en que se construya esa vía.

**Alcance: retroactivo y obligatorio, no solo hacia adelante.** El
usuario decidió explícitamente (2026-10-01) que esta regla cubre TAMBIÉN
los módulos ya existentes, no solo los nuevos — ver histórico en
`PROJECT_STATE.md` punto 348.

**Estado real al 2026-10-02 (punto 352, CERRADO):** la deuda retroactiva
del punto 348 — Ventas, Gastos, Inventarios, Auditoría, Proveedores,
Reportes (y sus 4 sub-pestañas), Cuentas por cobrar y Resumen
financiero — **ya está mapeada en Control**, con los 5 elementos
obligatorios de arriba completos para los 8 módulos (esquema en
`control_tenants.tenants`, `tenantContext.js`, `requiereFeature()` en
106 sitios de `backend/server.js`, asistente de 4 pasos con las 11
reglas de dependencia en `frontend/control.js`, ocultamiento de
menú/tarjetas por plan en `frontend/admin.js`). Validado con Playwright
real contra Docker/MySQL reales
(`e2e/tests/admin-plan-gating.spec.ts` + `control-planes-wizard.spec.ts`,
5/5 en verde, 2026-10-02). El commit `31059c7` implementó esto de hecho
aunque su mensaje y la documentación de esa sesión decían lo contrario
("aún sin implementar") — **esta nota queda aquí precisamente para que
ninguna sesión futura repita ese desfase**: antes de asumir que algo
"sigue pendiente" por lo que dice un commit message o este archivo,
revisar el código real (`grep -c "requiereFeature("`, columnas de
`ensureSchema.js`, etc.) como se hizo en el punto 352. Catálogo de
reglas de dependencia: 12 en total (11 del asistente + regla 9 de
suspensión automática a nivel de asignación de plan) — detalle completo
en `stitch/gobierno-funcionalidades/NOTAS.md` — **reubicado a
`.trash/stitch/gobierno-funcionalidades/NOTAS.md` (punto 414,
2026-10-23)**: el usuario confirmó que, con el diseño ya implementado y
estable, puede salir del área activa del repo; sigue existiendo íntegro
ahí para consulta, ya no en la raíz. Esta nota reemplaza la anterior
("se mantiene como referencia viva... aunque ya esté implementado") —
si una sesión futura necesita el catálogo completo de las 12 reglas de
dependencia, está en esa ruta dentro de `.trash/`, no se perdió nada.

**Mismo error, variante nueva (punto 369, 2026-10-04)**: una sesión dio
por no-implementado el flag "Marca propia / Look & Feel" (el switch ya
real en el wizard de planes de `/control`) porque grepeó el string
`marca_propia` — el nombre real en código es `marcaLookfeelHabilitado`
(columna `marca_lookfeel_habilitado`, punto 244, ya gatea
`marca_logo_url`/`tema_json` con endpoints reales y 1177 tests detrás).
Lección: cuando se busque si un flag de gobernanza "ya existe", `grep`
por el NOMBRE REAL en código (`grep -rn marcaLookfeel`), nunca solo por
la frase en español que usó el usuario o la UI de `/control` — el label
visible y el identificador interno no siempre coinciden.

**`marcaLookfeelHabilitado` ya NO gatea el ticket de impresión (punto
387, 2026-10-10)**: desde el punto 368 y hasta el punto 387,
"Marca e identidad visual" y "Ticket de impresión" compartían el MISMO
flag — varias notas de este archivo y comentarios en código viejo (ya
corregidos en el punto 387, pero por si queda alguno sin tocar en el
futuro) decían literalmente "mismo flag que Ticket de impresión". Ahora
son dos flags independientes: `marcaLookfeelHabilitado` solo gatea
logo/colores/tema del sitio (`marca-tema-card` en `/admin`,
`marca_logo_url`/`tema_json`); `ticketImpresionHabilitado` (columna
`ticket_impresion_habilitado`, regla de dependencia 13: requiere Ventas)
gatea las 5 rutas de `/api/admin/configuraciones/ticket*` y la tarjeta
`ticket-config-card`. Si una sesión futura encuentra código o docs que
asuma que apagar "Marca propia" también apaga el ticket (o viceversa),
es un rastro de ANTES del punto 387 — corregirlo, no asumir que sigue
siendo así.

**Ventanas "hoy/mes" en queries: nunca usar `Date.UTC` ni `toISOString()`
(punto 371, 2026-10-05)**: `limitesDia()`/`limitesMes()` construían el
día local con `Date.UTC(...)`, anclando "hoy" a medianoche **UTC** — con
México en UTC−6 la ventana se corría 6 h y **todo lo ocurrido a partir de
las 18:00 hora local quedaba fuera de la tarjeta "Ventas hoy"** (reproducido
en navegador: $0.00 tras registrar una venta). Ahora la fuente de verdad es
`backend/utils/limitesPeriodo.js`, que devuelve **dos familias y hay que
usar la correcta según el tipo de columna**:
- `instantes.*` (Date UTC de medianoche local) → columnas `DATETIME`
  guardadas en UTC (`fecha_compra`, `creado_en`).
- `fechas.*` (`'YYYY-MM-DD'` de calendario local) → columnas `DATE`
  (`gastos.fecha`). Meter un `Date` ahí desplazaría el inicio del mes.
Zona del tenant vía `ZONAS_HORARIAS_MEXICO` con **2 pasadas** (solo
`America/Tijuana` tiene DST). Atajo para no recaer: `toISOString().slice(0,10)`
y `CURDATE()`/`DATE_FORMAT(...,'%Y-%m')` con `NOW()` son **fechas UTC o del
servidor**, no del tenant. Ver `PROJECT_STATE.md` punto 371 (incluye la
lista de 5 sitios hermanos aún sin corregir, que requieren aprobación).

**Pruebas funcionales, siempre, sin excepción** (ya es piso no negociable
del protocolo `addv-web-app` global — esto solo lo precisa para este
proyecto): "funcional" significa uno de dos — (a) Playwright/E2E real
contra Docker+MySQL reales, o (b) confirmación explícita del usuario con
clics reales en navegador. Jest + supertest sobre BD mockeada (el patrón
usado en todo este repo hasta hoy) cuenta como prueba de
**integración**, nunca como sustituto del paso 8 del protocolo.

## Reglas persistentes de coordinación

- **Piso de pruebas aritméticas/contables por giro** (decisión explícita
  del usuario, 30 dic 2026, dada al pedir mejoras a Cotizaciones y
  pedidos — "que sean de regresión y consistencia en cortes, sumas,
  balances y todas las operaciones aritméticas, matemáticas,
  estadísticas, contabilidad etcétera"): **cualquier** cambio que toque
  una suma de línea, subtotal, total, corte de caja, balance, promedio,
  proyección, IVA, descuento o utilidad debe traer pruebas de regresión
  y consistencia corridas contra **los 9 giros de negocio soportados**
  (`MODOS_VENTA_VALIDOS_ADMIN` en `backend/server.js`: `producto`,
  `servicio`, `farmacia`, `abarrotes`, `eventos`, `salon`, `bebidas`,
  `refaccionaria`, `materiaprima`), no solo contra el giro donde se
  originó el requerimiento — esta lista puede crecer, verificar en
  código antes de asumir que sigue siendo la misma. Precedente real que
  motivó la regla: el bug de coma de miles en `Number(input.value)` se
  encontró y corrigió 3 veces en archivos distintos (puntos 552/555/556)
  porque ninguna corrección anterior había grepeado sistemáticamente los
  9 giros desde el principio. Nunca basta un solo caso feliz con datos
  genéricos — cubrir cantidades con decimales (permitidas en
  materiaprima/refaccionaria, enteras en el resto), montos con coma de
  miles tecleados, varias líneas sumando a un total, y
  descuento/IVA aplicados sobre el total ya sumado (nunca sobre una
  sola línea). Esto se suma al piso ya existente del protocolo
  `addv-web-app` (pruebas unitarias+funcionales siempre) — lo precisa
  para el dominio aritmético/contable, no lo reemplaza.
- **Playwright para pruebas funcionales y propuestas visuales** (decisión
  del usuario, 2026-10-02): toda prueba funcional se ejecuta con
  Playwright (E2E real contra Docker+MySQL reales), y toda propuesta
  visual antes/después se muestra al usuario mediante capturas de
  Playwright — nunca solo descripción en texto ni mockups estáticos.
  Esto aplica a cualquier cambio de UI/UX, no solo a los segmentos
  nuevos.
- Después de cualquier cambio relevante de código, arquitectura,
  operación, pruebas, decisiones de producto o estado del proyecto:
  actualizar siempre `PROJECT_STATE.md`, `CLAUDE.md`, `pendientes.html` y
  `AGENTS.md` antes de cerrar el trabajo. Si la sesión tiene acceso de
  escritura a Claude Mem, registrar también ahí la decisión/estado para
  que futuras sesiones de Claude y Codex se coordinen sin depender del
  historial del chat; si solo hay acceso de lectura, dejar constancia
  explícita en estos archivos (Claude Mem, confirmado 2026-08-12, solo
  expone lectura/consulta vía MCP — el registro automático pasa por el
  hook de cierre de sesión, no por llamada manual).
- `pendientes.html` tiene columna `Hecho` + pestaña `Histórico` con
  `localStorage` (`portalClarvo_pendientes_checks_v1`). Al marcar,
  desaparece del listado/buscador/filtros y pasa al histórico local.
  Cuando el usuario diga "revisa pendientes": leer ese `localStorage`
  (botón "Copiar estado") y, si hay cambios, consolidar a "Completado"
  permanente en el repo (pill verde en `pendientes.html` + `PROJECT_STATE.md`).
  No requiere confirmación por pendiente individual.
- Toda vista/feature nueva aplica a **tenant y sitio base por igual**,
  salvo que se indique explícitamente lo contrario.
- Todo cambio de diseño visual (nuevo o ajuste) lleva **propuesta
  antes/después** (markdown o Artifact) antes de implementar, sin que el
  usuario tenga que pedirlo cada vez.
- Esta regla se ejecuta junto con el protocolo `addv-web-app`: analizar
  primero, proponer un segmento acotado, esperar confirmación explícita
  del usuario, implementar solo el segmento aprobado, manteniendo el piso
  obligatorio de UX/accesibilidad/rendimiento/seguridad/Docker/pruebas/
  calidad.

## Gotchas operativos recurrentes (leer antes de tocar Docker/nginx/CSP/tests)

- **Reemplazar un `<input type="file">` nativo por el `.dropzone` de
  marca (puntos 560-561, 29 dic 2026): el truco es `DataTransfer`, nunca
  tocar el código de guardado existente** — `wireDropzoneArchivo()`
  (`frontend/admin.js`, duplicado en `frontend/control.js`, mismo
  criterio de siempre: archivos de build separados, sin import) inyecta
  el archivo soltado en el `input` real vía
  `const dt = new DataTransfer(); dt.items.add(archivo); input.files =
  dt.files;` — asignar `.files` por JS NUNCA dispara `'change'`, así que
  el código de submit que YA leía `input.files[0]` sigue funcionando sin
  tocarlo, y drag-drop + selección por clic no se disparan dos veces.
  Gotcha aparte: cualquier `.focus()` que antes apuntaba al input ahora
  tiene que apuntar al `.dropzone` (`tabindex="0"`) — un input `hidden`
  nunca puede recibir foco, se perdía en silencio.
- **Validar que un correo "exista" gratis, sin librería/servicio
  externo: solo hay un nivel honesto (punto 562, 29 dic 2026)** —
  confirmar el REGISTRO MX del dominio (`dns.promises.resolveMx`, nativo
  de Node, cero dependencia). Nunca confirma que la CUENTA exista:
  Gmail/Outlook/Yahoo responden "OK" a cualquier buzón a propósito
  (anti-enumeración), así que el viejo truco de probe SMTP (`RCPT TO`
  sin `DATA`) no sirve contra los proveedores grandes — lo único 100%
  confiable es una confirmación real (correo con link). `dominioTieneMX()`
  (`backend/utils/validate.js`) **falla ABIERTO** ante cualquier error
  que no sea `ENOTFOUND`/`ENODATA` — un timeout o una falla del propio
  resolver DNS del contenedor nunca debe bloquear un alta real. Cualquier
  validación de correo nueva que use este mismo criterio debe mockear
  `dns` en sus tests (`jest.mock('dns', () => ({ promises: {
  resolveMx: jest.fn()... } }))`) — sin esto la suite hace consultas DNS
  reales, lenta y no determinista.
- **`showToast()`/`contenedorAvisoActivo()` (punto 551, 29 dic 2026,
  auditoría UX/UI): un `.modal` cuyo contenido interno es una FILA flex
  (sidebar + panel — Configuraciones, Centro de conocimiento) rompe el
  aviso si se le hace `prepend()` directo** — sin ancho definido, se
  estira a toda la altura de la fila y tapa casi todo el modal.
  Confirmado real en los 2 únicos modales anchos de 2 paneles del sitio.
  Fix ya aplicado: cada uno trae su propio
  `<div class="config-modal-main-toast"></div>` (columna de contenido,
  entre el header y el body) y `contenedorAvisoActivo()` lo busca
  primero antes de caer al `.modal` completo. Cualquier modal NUEVO con
  este mismo patrón de 2 paneles (sidebar+contenido) debe traer el mismo
  slot desde el día uno, nunca asumir que `prepend()` al `.modal` basta
  solo porque funciona en el resto del sitio (que son todos de una sola
  columna).
- **`.modal` (style.css) ya trae `max-height:calc(100vh - 40px);
  overflow-y:auto` desde el punto 551** — antes, cualquier modal que NO
  tuviera su propia clase de alto (el patrón ya usado por Gastos/
  Producto/Orden/Ticket/Pedido) podía perder el título y los botones
  fuera de pantalla sin ningún scroll, con contenido simplemente lo
  bastante largo (confirmado con prueba de estrés en "Cambiar giro de
  negocio", nunca con datos reales de un tenant chico). Ya no hace falta
  agregar esa regla a mano a un modal nuevo — se hereda de la base.
- **La burbuja "Solicitar aclaraciones" (`.aclaraciones-burbuja`) tiene 2
  anchos propios, no uno — cualquier reserva de espacio alrededor debe
  cubrir AMBOS** (punto 551): píldora completa (texto+ícono, ~198px +
  22px de margen) entre 481-900px, círculo compacto solo-ícono (~46px +
  16px) en &le;480px (su propio `@media (max-width:480px)` la colapsa).
  `.app-footer` ya reserva los 2 anchos correctos bajo 900px — el primer
  intento de esa sesión calibró un solo valor pensado solo para el
  círculo compacto y seguía fallando en tablet (768px) hasta corregirlo.
  Cualquier elemento nuevo que deba evitar la esquina de esta burbuja
  tiene que repetir el mismo criterio de 2 tramos, nunca uno solo.
- **`getAuthHeader()` regresa un STRING ("Bearer xxx"), nunca un objeto —
  pasarlo directo o con spread como `headers` rompe el fetch EN SILENCIO**
  (punto 550, giro "materiaprima", 28-29 dic 2026, encontrado solo con
  clics reales en navegador, nunca por `node --check` ni Jest): el
  patrón correcto, ya usado en TODO el código viejo de `admin.js`, es
  `headers: { Authorization: getAuthHeader() }` — escribir
  `headers: getAuthHeader()` (string crudo) o
  `headers: { ...getAuthHeader(), 'Content-Type': ... }` (spread de un
  string, itera sus caracteres como `{0:'B',1:'e',...}`) hace que
  `fetch()` lance `TypeError: Failed to execute 'fetch' ... headers
  property ... not of type record<ByteString,ByteString>` — atrapado
  por el propio `try/catch` de la función, así que el síntoma nunca es
  un error visible: es una lista que se queda vacía o un botón
  "Agregar" que no hace nada, sin ningún mensaje. Esta sesión escribió
  el bug 13 VECES seguidas (9 con el string directo, 4 con spread) en
  funciones nuevas — incluidas 2 del punto 549 (Refaccionaria:
  compatibilidad vehicular y devoluciones) que llevaban desde esa sesión
  sin detectarse porque nunca se probaron en navegador real, solo con
  Jest (que mockea `fetch` a través de supertest contra el servidor, no
  contra el navegador — nunca iba a atrapar esto). Antes de dar por
  bueno un `fetch(...)` nuevo en `admin.js`, copiar literalmente un
  `authHeader`/`getAuthHeader()` ya usado cerca (`grep -n "Authorization:
  getAuthHeader()"` para ver el patrón real), y verificar con clics
  reales en el navegador — nunca asumir que "compila y pasa Jest" basta
  para una llamada de red del lado del cliente.
- **`Number(input.value)` sobre un campo de dinero/cantidad con
  `type="text"`/`type="tel"` rompe con coma de miles — regla ya
  establecida, pero se violó 2 veces en archivos distintos (puntos 552
  y 556, dic 2026)**: `Number("4,000")` es `NaN`. `type="number"` nativo
  bloquea la coma a nivel navegador (inmune); `type="text"
  inputmode="numeric|decimal"` NO — ahí hay que usar siempre
  `obtenerValorNumerico(elemento)` (frontend, limpia la coma antes de
  `Number()`) y `numeroOpcional(valor)` (backend, mismo criterio,
  `validarCuerpoProducto()`). Encontrado primero en el modal de producto
  de Inventarios (precio/costo/cantidad mínima de pedido/costo de
  movimientos), reportado por el usuario con captura real desde
  producción — nunca detectado por `node --check` ni Jest (ambos validan
  con números ya parseados, no con el string crudo que teclea un
  usuario mexicano). Segunda pasada (punto 556, misma sesión, a petición
  explícita del usuario "revisaste para todos los giros?"): grep
  sistemático de `Number(els.X.value)` en todo `admin.js` encontró un
  tercer sitio con el mismo riesgo, "Cantidad" del modal "Nuevo pedido"
  (Pedidos, `type="text"`) — nunca cubierto por el fix original porque
  nadie lo había probado con coma. **Antes de dar por cerrado cualquier
  bug de este tipo, grepear el patrón completo en el archivo
  (`grep -n "Number(els\." frontend/admin.js`), no solo los sitios que
  salieron del reporte puntual** — y verificar al menos un caso real en
  navegador con el giro donde ese campo existe (algunos campos solo se
  ven en giros específicos, ej. "Cantidad mínima de pedido" solo en
  materiaprima/refaccionaria).
- **`pedidos.tipo` ('cotizacion'/'pedido') y los campos nuevos de
  "pedido especial a proveedor" (`proveedor_pedido`/
  `fecha_estimada_llegada`, giro Refaccionaria, punto 549) son DOS EJES
  ORTOGONALES, nunca el mismo concepto**: `tipo` es el eje de compromiso
  del CLIENTE (¿ya aceptó pagar, o sigue cotizando?); los campos nuevos
  son el eje de backorder al PROVEEDOR (¿esta pieza hay que pedirla
  porque no hay stock?). Un mismo pedido puede ser `tipo='pedido'` (el
  cliente ya se comprometió) Y tener `proveedor_pedido` lleno (porque
  además hay que esperar a que llegue la pieza) — nunca asumir que
  agregar un estado a uno de los dos ejes debería fusionarse con el otro,
  ni reusar `tipo` para representar "está en camino del proveedor".
- **`backend/server.js` también tiene el `adminCredencialesLimiter`
  montado GLOBAL sobre `/api/admin`, mismo bug-shape ya documentado para
  `control/server.js`** (punto 546, 24 dic 2026, encontrado en prueba de
  carga real, no en revisión de código): `app.use('/api/admin',
  adminCredencialesLimiter)` (línea ~690) cuenta cualquier respuesta
  no-2xx de CUALQUIER ruta de `/api/admin/*` (no solo login) contra un
  presupuesto de 50 "intentos fallidos" por tenant+IP/15min
  (`skipSuccessfulRequests: true`). Bajo concurrencia real alta en UN
  tenant (60-300 ventas simultáneas, nada descabellado en hora pico), el
  contador se incrementa al LLEGAR cada petición y solo se decrementa si
  esa petición individual tiene éxito — con decenas llegando a la vez, el
  techo de 50 se ve superado antes de que las primeras decrementen, y
  empieza a rechazar ventas 100% legítimas con "Demasiados intentos
  fallidos" (confirmado real: 0% error a 60 simultáneas, 32% a 100, 57% a
  150, 72% a 300 — la latencia de las que sí pasan nunca sube de ~1.7s,
  descartando que sea un problema de capacidad/CPU). Una vez disparado,
  ESE tenant queda bloqueado 15 minutos completos. **Ya corregido y
  desplegado (punto 547, mismo día)**: `saltarCredencialesLimiterSiBearer()`
  (`backend/server.js`, montada en `app.use('/api/admin', ...)` en vez
  del limiter directo) salta `adminCredencialesLimiter` por completo
  cuando la petición trae `Authorization: Bearer` válido — Basic Auth
  sigue exactamente igual de protegido. Verificado real post-deploy:
  mismo tenant, 550 simultáneas → 0% error; 1000 → el único error que
  queda es el tope INTENCIONAL de `adminApiLimiter` (600/15min), no el
  bug. `control/server.js` **sigue sin este mismo fix** (fuera de
  alcance de este punto, nunca se tocó) — si una prueba de carga futura
  encuentra el mismo síntoma contra `/control`, aplicar el mismo patrón
  ahí.
- **Cualquier `scryptSync()`/hash costoso que corra en CADA petición de
  Basic Auth hace que medir capacidad con Basic Auth en loop sea medir
  "logins por segundo", no "transacciones por segundo"** (punto 546): un
  cliente real (`admin.js`) paga ese costo UNA vez al entrar y usa el
  token de sesión (`X-Admin-Session-Token`, HMAC barato) después — un
  script de prueba de carga que manda `Authorization: Basic` en cada
  llamada da un número de capacidad artificialmente bajo (confirmado
  real: p50 pasó de ~2.1s a ~77-390ms cambiando solo el mecanismo de
  auth, mismo endpoint, carga similar). Cualquier prueba de capacidad
  futura de este proyecto debe loguear UNA vez y reusar el token Bearer,
  nunca Basic Auth por petición, o el resultado no refleja la capacidad
  real del servidor.
- **Patrón "INSERT con placeholder → UPDATE con el folio real": el
  placeholder NUNCA puede ser un literal fijo repetido** (punto 545, 23-24
  dic 2026, bug real encontrado en una prueba de carga contra producción,
  no en revisión de código ni en pruebas unitarias): `ordenes_compra.
  numero_compra`, `folios_conciliacion.folio`, `tickets.folio` y `pedidos.
  numero_pedido` tienen columna `UNIQUE` y se llenan con el patrón
  `INSERT ... ('TEMP', ...)` seguido de `UPDATE ... SET folio = <real>
  WHERE id = <insertId>` (hace falta el id autoincremental para construir
  el folio real) — con el literal `'TEMP'` fijo, dos inserciones reales
  simultáneas (dos cajeros cobrando al mismo tiempo, nada exótico)
  chocan con `Duplicate entry 'TEMP'` antes de que la primera libere el
  placeholder con su `UPDATE`. Fix real: `folioTemporalUnico()`
  (`backend/server.js`, junto a `generarFolio`/`generarNumeroCompra`) —
  placeholder único por request (`TEMP-<timestamp>-<random>`), mismo
  flujo de 2 pasos, sin tocar esquema. Cualquier tabla NUEVA que use este
  mismo patrón (placeholder + UPDATE posterior) debe usar
  `folioTemporalUnico()` desde el día uno, nunca un literal fijo nuevo —
  ni siquiera como parámetro (`pedidos.numero_pedido` tenía el literal
  escrito directo en el SQL, no como parámetro `?`, mismo riesgo exacto).
- **"Solicitud de factura" tiene DOS significados completamente distintos
  en este proyecto — no asumir cuál es sin verificar el contexto real**
  (punto 538, 22 dic 2026, corrección real a mitad de implementación):
  (1) `control_tenants.tenant_solicitudes_factura`
  (`control/utils/facturacionGestion.js`) es Clarvo facturándole la
  SUSCRIPCIÓN al tenant — cross-tenant, vive en `control/`, sin ninguna
  relación con el giro ni las ventas del tenant. (2) la tabla `tickets`
  de CADA base `tenant_*` (`backend/db.js`, `estatus`, ligada a
  `orden_compra_id`) es el cliente FINAL del tenant pidiendo su propio
  CFDI por una compra real — vive en `backend/`, misma BD que las
  ventas. Una sesión anterior de este mismo punto conflactó las dos en
  la Fase 0 de análisis (asumió la (1) cuando el caso real necesitaba la
  (2)) — se detectó releyendo el código real antes de implementar, no
  después. Antes de tocar "solicitud de factura" en cualquier contexto
  nuevo, confirmar primero CUÁL de las dos con un grep real
  (`grep -rn tenant_solicitudes_factura` vs `grep -rn "FROM tickets"`),
  nunca asumir por el nombre.
- **Un candado de "ya hay algo pendiente sin resolver" que depende de
  "¿hay datos activos?" se vuelve invisible en cuanto esos datos se
  archivan/borran — el propio archivado deja la condición en cero**
  (punto 538, bug real encontrado en prueba funcional, no en unitarias):
  el cambio de giro con archivado revisaba primero si el tenant "tenía
  datos reales" (filas sin archivar) antes de revisar si ya había un
  archivo de un swap anterior pendiente de restaurar — justo DESPUÉS de
  archivar, el catálogo activo queda en 0 por diseño ("empieza de
  cero"), así que ese candado nunca se volvía a evaluar y se podía
  seguir cambiando de giro libremente con el archivo anterior abandonado
  sin resolver. Fix: el check de "¿hay algo pendiente de otro
  swap/operación?" va SIEMPRE antes que cualquier check de "¿hay datos
  activos ahora mismo?" — el primero importa sin importar el segundo.
  Mismo bug-shape aplicable a cualquier candado futuro de "una operación
  a la vez" cuya propia ejecución vacíe la condición que lo dispara.
- **`control_tenants.tenants.es_demo` (punto 530, "Cuenta de
  demostración" de `/control`) NO es un flag de gobierno de
  funcionalidades — no le aplica el patrón de "4 sitios" de un flag de
  feature nuevo (punto 514, `tenantContext.js`/`requiereFeature()`/
  `tenantEdicion.js`)**: es puramente administrativo/de reporting,
  decidido a propósito así (ver el mockup aprobado, "nunca afecta login,
  plan ni facturación real de la empresa"). Solo filtra 2 archivos de
  `control/utils/` (`financieroResumen.js` — MRR, altas/bajas,
  crecimiento, kanban de ciclo de vida, compras de upscale, retención/
  cancelaciones — y `reporteCupones.js`, vía `LEFT JOIN tenants`). Si se
  agrega un agregado cross-tenant NUEVO a cualquiera de esos 2 archivos
  (u otro con el mismo propósito: dinero/crecimiento real de la
  plataforma), replicar el mismo `WHERE/AND es_demo = 0` desde el día
  uno — pero nunca propagarlo a `backend/` ni a ningún candado de
  `requiereFeature()`, el tenant marcado como demo sigue operando
  exactamente igual dentro de su propia app.
- **Un `<button>` nunca puede anidar otro `<button>` — al agregarle una
  2da acción a una tarjeta que YA es un `<button>` entero, hay que
  reestructurar a un `<div>` contenedor con 2 `<button>` hermanos, y
  conservar el atributo que ya usa un E2E existente en el elemento
  correcto** (punto en curso, 2026-11-24, "Ver detalle" del asistente de
  planes): `.planes-wizard-modulo-card` era un solo `<button
  data-modulo="...">` — al agregarle el botón ⓘ de detalle, se cambió a
  `<div class="planes-wizard-modulo-card" data-modulo="...">` con el
  toggle real en un `<button data-toggle-modulo="...">` hijo (atributo
  DISTINTO, nunca el mismo nombre, o el `querySelectorAll('[data-modulo]')`
  que engancha el listener de alternar encontraría también el div
  contenedor y dispararía dos veces). El atributo `data-modulo` se dejó
  a propósito en el `<div>` exterior — `e2e/tests/control-planes-wizard.spec.ts`
  ya lo usa (`.planes-wizard-modulo-card[data-modulo="..."]`) y
  `tarjetaVentas.click()` sigue funcionando porque Playwright clickea el
  punto central del elemento, que cae dentro del botón de alternar hijo.
  Confirmado corriendo el E2E real (no asumido): el click de la tarjeta
  y la cascada de Resumen financiero siguen funcionando idénticos a
  antes. **Hallazgo aparte, sin relación con este cambio**: ese mismo
  spec sigue esperando el título de paso "Dependientes" en el paso 3,
  pero el wizard real ya se renombró a 5 pasos
  ("Datos básicos/Módulos/**Reglas automáticas**/Reportes/Resumen") en
  una sesión anterior — deuda de test preexistente, no tocada aquí (fuera
  de alcance de este punto).
- **Centro de conocimiento (`CONOCIMIENTO_CATEGORIAS`) es un 4to sitio que
  replica el AND de dependencia de un módulo — además de los 3 ya
  documentados (botón de sidebar, pestaña de Reportes, tarjetas del
  dashboard)** (punto 517, 2026-11-23): al ampliar la dependencia de
  Pedidos de solo Ventas a Ventas+Inventarios, `categoriaConocimientoVisible()`
  tenía su PROPIA copia del mismo `if (catKey === 'pedidos' && ...)` que
  las otras 3 superficies — un cuarto sitio que el punto 508 original
  nunca había cubierto en su momento. Antes de dar por "ya replicado en
  todos lados" el AND de un módulo con dependencia declarada, grepear
  también `CONOCIMIENTO_CATEGORIAS`/`categoriaConocimientoVisible` en
  `frontend/admin.js`, no solo los 3 sitios ya conocidos.
- **Una regla de dependencia "requiere A" que pasa a "requiere A Y B":
  tocar los 2 archivos que la validan (catálogo de planes Y excepción por
  tenant), no solo uno** (punto 517): `control/utils/planes.js` y
  `control/utils/tenantEdicion.js` llevan SIEMPRE una copia espejo de cada
  regla de `validarReglasDependencia()` (nombres snake_case vs camelCase,
  mismo criterio). Al tocar este punto se descubrió que
  `pedidosHabilitado` nunca se había conectado en `tenantEdicion.js` desde
  que existe Pedidos (punto 508) — faltaba en los 3 snapshots
  (`base`/plan nuevo/excepción explícita), el `UPDATE` y
  `CAMPOS_GOBIERNO_AMPLIADO`, los mismos 6 sitios que cualquier flag de
  gobierno nuevo necesita en ese archivo. Un flag que vive en
  `planes.js` pero no en `tenantEdicion.js` nunca se puede fijar como
  excepción puntual por tenant vía API, aunque el toggle del wizard
  funcione perfecto para el catálogo.
- **`backend/scripts/provisionar-tenant.js` está desactualizado desde el
  Segmento 9b y NUNCA debe correrse tal cual en este entorno local**
  (punto 508, cierre, 2026-11-23): el script conecta como root a UN SOLO
  `DB_HOST`/`DB_PORT` y asume que ahí viven TANTO `control_tenants` COMO
  las bases `tenant_*` — cierto cuando se escribió, falso desde que
  `mysql-control` se volvió su propio contenedor (hoy `mysql` solo tiene
  `portal_facturacion`+`tenant_*`; `control_tenants` vive aparte en
  `mysql-control`, confirmado con `SHOW DATABASES` en ambos). Correrlo
  contra `DB_HOST=localhost:3306` crearía una `control_tenants` DUPLICADA
  y desincronizada dentro de `mysql` — nunca la que de verdad lee
  `backend`/`control`. **Para dar de alta un tenant de prueba en local
  sin este script**, replicar el mecanismo real de onboarding a mano: (1)
  `INSERT` directo en `control_tenants.tenants` (vía `mysql-control`) con
  los flags que se necesiten; (2) `POST /internal/activar-tenant/<slug>`
  (crea la BD física + esquema); (3) `POST /internal/crear-admin-inicial/<slug>`
  (cuenta administradora, con `passwordHash` en formato real
  `salt:hash` de `authUsuario.js:hashPassword` — nunca contraseña en
  texto plano). Las 2 rutas `/internal/*` solo piden `X-Internal-Secret`
  (`INTERNAL_CACHE_SECRET` del `.env`), igual que cualquier otra llamada
  interna control→backend ya documentada. Si se necesita arreglar esto
  de raíz algún día, el fix real es separar `provisionar-tenant.js` en 2
  conexiones (una a `mysql-control`, otra a `mysql`) — no se hizo en este
  punto por no ser parte del alcance pedido.
- **Un módulo que depende de OTRO flag (ej. Pedidos depende de Ventas):
  cada superficie nueva que lo expone debe repetir el AND completo, no
  solo chequear su propio flag** (punto 508, Segmento 7, 2026-11-21):
  `#btn-vista-pedidos` (sidebar) ya combinaba `ventasHabilitado &&
  pedidosHabilitado` desde el Segmento 1 — pero al construir después la
  pestaña de Reportes (`pestanaReportesVisible`), las 6 tarjetas
  gateadas de Resumen financiero (`aplicarVisibilidadTarjetasDashboard`)
  y la categoría del Centro de conocimiento
  (`categoriaConocimientoVisible`), las 3 solo revisaban
  `planPermite('pedidosHabilitado')`, copiando el patrón genérico de
  flag único en vez del combinado del sidebar. Con un plan viejo que
  tuviera el flag dependiente en 1 (heredado de un backfill
  incondicional "activo para todos") y su dependencia en 0 — estado real
  encontrado en `prueba-cancel-8`, no hipotético — las 3 superficies
  mostraban un control que el backend ya rechazaba con 404
  (`requiereFeature` sigue bien). Se detectó escribiendo el E2E del
  candado negativo, no por inspección de código. Antes de dar por
  "ya gateada" cualquier superficie nueva de un módulo con dependencia
  declarada (`validarReglasDependencia()` en `control/utils/planes.js`),
  grepear dónde más vive el flag propio (`planPermite('<flagDependiente>')`)
  y confirmar que cada sitio nuevo replique el MISMO AND que el primer
  punto de entrada (normalmente el botón del sidebar), nunca solo el
  flag suelto.
- **Todo correo automático nuevo DEBE usar el cascarón de marca
  `construirCorreoBase()`, nunca `cuerpo` de texto plano** (punto 491,
  2026-11-11): auditoría encontró 7 plantillas (5 archivos) mandando
  correos reales en texto plano sin logo/colores — incluido el de
  bienvenida del onboarding (`backend/server.js`,
  `/internal/crear-admin-inicial/:slug`). Patrón correcto, ya usado por
  los 10 correos branded existentes: desde `control/` (que nunca arma
  HTML de correo por sí mismo) pasar `{eyebrow, titulo, parrafos, cta}` a
  `enviarCorreoBase()` (`notificarBackend.js`) en vez de `{cuerpo:
  'texto...'}` — el backend arma el HTML real con
  `construirCorreoBase()` del lado del servidor
  (`POST /internal/enviar-correo-base`). Sin tenant en contexto
  (onboarding/trial/cancelación, pre-activación o cross-tenant), cae
  sola al logo/colores genéricos de CLARVO — correcto, no hace falta
  pasar `colorPrimario`/`colorAccent` ahí. Antes de agregar un
  `enviarCorreo()`/`enviarCorreoBase()` nuevo en cualquier archivo,
  `grep -n "cuerpo:" <archivo>` — si el valor es un string armado a mano
  con `\n`, falta branding.
- **`window.print()` real abre el diálogo nativo del SO, no un modal JS —
  bloquea Chrome DevTools MCP por completo y no lo captura `handle_dialog`**
  (punto 487, 2026-11-07): al probar cualquier flujo que llame
  `window.print()` con automatización (`evaluate_script`, `click`), el
  diálogo de impresión del navegador congela el renderer — `evaluate_script`
  se queda colgado (timeout de 120s, va a background), `handle_dialog`
  responde "No open dialog found" (no es un `alert`/`confirm`/`prompt`, CDP
  no lo trackea igual), y `press_key Escape` tampoco lo cierra de forma
  confiable. Única salida confirmada: `close_page` + `new_page` (pierde
  sesión, hay que loguear de nuevo). Patrón correcto para validar HTML/CSS
  de impresión sin bloquear la sesión: `evaluate_script` ANTES de cualquier
  clic real, para parchar `window.print = function(){ window.__printCalls++; }`
  — así el clic real dispara el flujo completo (incluida la construcción
  del HTML/CSS inyectado) sin abrir el diálogo nativo, y se puede inspeccionar
  `document.getElementById(...)` después con tranquilidad.
- **Tocar un endpoint `/internal/*` ya cubierto por un test de integración
  con `jest.mock('../../db', ...)` manual: cualquier función nueva de
  `db.js` que el endpoint empiece a usar (ej. `ejecutarComoTenant`) debe
  agregarse también al mock, o la llamada real revienta en silencio con
  `TypeError` y el handler lo atrapa como 502** (punto 487, 2026-11-07):
  al conectar el sembrado/sync del catálogo SAT a
  `POST /internal/activar-tenant/:slug` (punto 486), el mock de `db` en
  `backend/test/integration/internal.test.js` no tenía `ejecutarComoTenant`
  — rompió el test "crea la BD física y aplica el esquema" (200→502) sin
  que `node --check` lo detectara. Mismo criterio para cualquier módulo
  nuevo que el endpoint empiece a importar y usar de verdad (no solo
  mockear el módulo del endpoint, revisar también sus dependencias nuevas)
  — en este caso también hubo que mockear `utils/claveProdServ` completo,
  para que ese test siga aislado de la lógica real del catálogo.
- **Un `<select>`/`<input>` propio metido DENTRO de `<div class="field">`
  hereda las reglas globales de ese contenedor por especificidad, no por
  intención** (punto 475, 2026-11-05): `.field select`/`.field input`
  (`style.css`, width:100%, chevron SVG de 18px, padding 11px) es 1 clase
  + 1 elemento (especificidad 0-1-1) — cualquier clase propia de 1 sola
  clase (ej. `.gastos-categoria-tipo`, pensada para un select pequeño
  tipo badge) pierde ese empate aunque esté definida DESPUÉS en el
  archivo, porque el orden en CSS solo desempata especificidad IGUAL, y
  aquí `.field select` ya gana por tener un elemento de más en el
  selector. Bug real: el select Fijo/Variable de cada fila del panel
  "Categorías" (Gastos) vivía anidado dentro del mismo `<div class="field">`
  que el select "Categoría" de arriba — se estiraba a ancho completo con
  el chevron grande, empujando el nombre de la categoría a 0px de ancho
  (invisible). Fix: subir especificidad calificando con la clase padre
  real (`.gastos-categoria-fila .gastos-categoria-tipo`, 2 clases) y
  repetir EXPLÍCITAMENTE cada propiedad que la regla global toca
  (`appearance`, `background-image`, `width`, `padding`) — no basta con
  ganar en las propiedades que la clase propia ya declaraba, hay que
  cubrir también las que nunca declaró pero el padre sí. Antes de dar por
  "ya tiene su propio estilo" cualquier `<select>`/`<input>` dentro de un
  `.field`, verificar el nesting real en el HTML, no solo la clase que
  parece dueña del elemento.
- **SSH desde esta máquina Windows: el cliente de Git Bash puede fallar
  en silencio** (punto 442, 2026-10-29): `/usr/bin/ssh` dentro de Git
  Bash (OpenSSH_9.7p1/OpenSSL) tiene un bug real firmando con la
  extensión `publickey-hostbound@openssh.com` que un sshd reciente
  negocia por default — el servidor acepta la llave ("Server accepts
  key") pero el cliente nunca manda la firma ("we did not send a
  packet, disable method") y el acceso SSH parece completamente roto
  ("Permission denied (publickey,password)") sin ningún mensaje de
  error claro, aunque la llave/permisos/config del servidor estén
  perfectos. Diagnóstico: `ssh -vvv` muestra exactamente esa secuencia.
  **Fix**: usar el OpenSSH nativo de Windows en su lugar —
  `/c/Windows/System32/OpenSSH/ssh.exe` (mismos flags `-i`) — funciona
  sin el bug. Detalle completo en memoria
  (`project_ssh_gitbash_hostbound_bug.md`).
- **Cualquier ruta remota que empiece con `/` (un solo slash) pasada como
  argumento de `ssh.exe`/`scp.exe` nativo (o de `docker exec ... sh -c`)
  desde Git Bash se traduce a una ruta de Windows ANTES de llegar al
  destino** (punto 521, 2026-11-26): MSYS/Git Bash convierte
  automáticamente cualquier argumento que "parezca" una ruta POSIX
  absoluta a su equivalente de Windows cuando el binario invocado es un
  `.exe` nativo (no un binario MSYS) — `/opt/clarvo/scripts/x.sh` llega
  al remoto como algo como `C:/Program Files/Git/opt/clarvo/scripts/x.sh`,
  y el espacio sin escapar de "Program Files" trunca el comando en el
  shell remoto: `bash: line 1: C:/Program: No such file or directory`,
  sin relación aparente con la ruta real que se quiso ejecutar. Mismo
  mecanismo con `docker exec <contenedor> sh -c "grep ... /usr/src/app/..."`
  (la ruta DENTRO del `sh -c` también se traduce). **Fix, ya usado varias
  veces en este repo**: doblar la primera barra (`//opt/clarvo/...`,
  `//usr/src/app/...`) — MSYS no traduce una ruta que empieza con `//`.
  Aplica a CUALQUIER ruta absoluta de este tipo pasada a un `.exe` nativo
  desde Git Bash — `ssh.exe`, `scp.exe`, `docker.exe exec` — no solo al
  caso puntual donde se detectó.
- **Garage (`dxflrs/garage`): nunca copiar el `command:` de MinIO**
  (punto 442, 2026-10-29): la imagen no trae `ENTRYPOINT` (solo
  `CMD=[/garage server]`) — un `command:` en compose/stack REEMPLAZA el
  CMD completo. `garage server` NO acepta argumentos (ni ruta de datos
  ni `--console-address`, eso es sintaxis de MinIO) — todo lo lee de
  `garage.toml` ya montado. Un `command: server /data --console-address
  ":9001"` (arrastrado por error de la migración MinIO→Garage, punto
  415) revienta con `error: Found argument '/data' which wasn't
  expected`. El comando correcto es `/garage server` a secas.
- **`control_tenants.tenants` no se crea sola en un servidor 100% nuevo**
  (punto 442, 2026-10-29): ni `backend` ni `control` la crean al
  arrancar — requiere correr `asegurarControlYPrivilegios()`
  (`backend/scripts/lib/controlDb.js`, normalmente invocada por
  `provisionar-tenant.js`) una sola vez a mano. Como `scripts/` está
  excluido a propósito de la imagen de producción del backend
  (`.dockerignore`), hay que montarla desde el host en un contenedor
  temporal (ej. un servicio Swarm efímero con `--entrypoint node` y
  `--mount type=bind,src=<host>/backend/scripts,dst=/scripts,readonly`)
  — nunca meter `scripts/` a la imagen real solo para este paso único.
- **`TRUST_PROXY_HOPS` depende de cuántos nginx hay delante, no de un
  default fijo** (puntos 327 y 442): con nginx del HOST (fuera de
  Docker, con certbot) delante del contenedor `frontend`, son 2 saltos
  reales (host nginx + frontend nginx), no 1 — mismo criterio en
  cualquier VPS de un solo nodo con ese patrón (`yt.addv.com.mx`,
  `clarvo.mx`). Con el valor equivocado, `admin_auditoria` registra la
  IP del proxy, no la del cliente real. Verificar la topología real
  (cuántos reverse proxies hay antes de llegar a Express) antes de
  asumir que el default de `docker-compose.yml` (pensado para un solo
  nginx local) aplica igual en un VPS real.
- **Rebuild que no se refleja**: `docker compose build <servicio>` a
  veces no recoge cambios de archivo — usar `--no-cache` seguido de
  `up -d --force-recreate <servicio>` cuando un cambio no aparece al
  probar.
- **`git archive HEAD -- <paths> | gzip` en Windows exporta con CRLF,
  aunque el blob commiteado esté en LF** (punto 476, 6 nov 2026): el
  checksum del archivo extraído en el VPS NUNCA va a coincidir contra
  `git show HEAD:<path> | md5sum` sin normalizar — no es un deploy
  corrupto, es `core.autocrlf` del Git de Windows aplicando la misma
  conversión que usaría un `checkout` normal, también al exportar. Antes
  de alarmarse por un checksum que no cuadra tras un deploy, comparar
  con `tr -d '\r'` de ambos lados (remoto Y `git show`) antes de asumir
  que el contenido real difiere.
- **`docker compose restart <servicio>` nunca re-lee `env_file`/`.env`**
  (punto 403, hallazgo M-11, 2026-10-16): solo reinicia el proceso
  dentro del contenedor YA existente — un cambio en una variable que
  viene de `env_file:` (o de la interpolación `${VAR}` del `.env` host)
  necesita `up -d --force-recreate <servicio>` (o un rebuild real) para
  tomar efecto. Confirmado real al probar la persistencia de
  `admin-users.env`: `restart` seguía viendo el valor viejo, `--force-recreate`
  sí vio el nuevo.
- **La extensión de Chrome para navegación automatizada NO puede abrir
  `file://`** (punto en curso, 2026-10-16): cualquier intento de
  `navigate` a una ruta `file:///...` devuelve "Can't interact with
  browser-internal or unparseable URLs", sin importar desde qué pestaña
  se navegue — es una restricción de la extensión, no algo que se pueda
  activar desde esta sesión. Afecta sobre todo a `pendientes.html`
  (vive en el repo, nunca servido por nginx, se abre siempre como
  archivo local) — su `localStorage` de checks NO es legible por
  automatización; si se necesita leerlo, pedirle al usuario el botón
  "Copiar estado" y que pegue el resultado, nunca intentar navegar ahí
  directo.
- **Después de recrear `backend`, `frontend` (nginx) puede quedar
  apuntando a la IP vieja del contenedor** (observado repetidamente
  2026-10-15/16, no es un bug de esta sesión): nginx resuelve el nombre
  "backend" a una IP de Docker una sola vez y no siempre la refresca
  tras un `--force-recreate` de ese servicio — síntoma: `/api/health`
  responde la página de `mantenimiento.html` (502/503) aunque
  `docker compose ps` muestre `backend` como `healthy`. Fix de un paso:
  `docker compose restart frontend` después de recrear `backend`.
- **Scripts de `hostinger/` horneados en la imagen**: el backend de
  producción construye desde `hostinger/backend` sin bind mount (solo
  `uploads` es volumen) — un cambio en `hostinger/backend/scripts/*` (p. ej.
  `sembrar-prod.js`) NO llega al contenedor con `./sembrar.sh` (que solo
  hace `exec` sobre la imagen ya construida): reconstruir primero
  (`hostinger/actualizar.sh` lo hace, o `docker compose build backend` +
  recreate) o se ejecutará el script viejo (punto 366). El flujo
  histórico no lo notaba porque `./actualizar.sh` (rebuild) corre ANTES
  de `./sembrar.sh`; además el seed es determinista (misma semilla →
  mismos datos), así que re-correr la versión vieja regenera
  exactamente los mismos datos y el síntoma es "sigue todo igual" sin
  ningún error. Chequeo en el VPS: comparar `grep -c "<marca nueva>"`
  en el archivo de disco contra el mismo grep sobre
  `/usr/src/app/scripts/sembrar-prod.js` dentro del contenedor — disco
  con matches y contenedor en 0 = falta rebuild.
- **Página HTML/JS nueva del frontend que da 404 aunque nginx esté bien
  configurado**: `frontend/Dockerfile` enumera cada archivo a mano en su
  `COPY` (no copia el directorio completo) — toda página nueva
  (`.html`/`.js`) debe agregarse a esa lista o nunca llega a la imagen,
  sin importar que `nginx.conf.template` y `portal.js`
  (`RUTAS_PAGINA_MULTITENANT`) estén correctos (confirmado con
  `mi-cuenta.html`, punto 353).
- **Caché de navegador**: tras un rebuild de frontend, forzar
  `Ctrl+Shift+R` — el navegador sirve HTML/CSS viejo desde disco.
- **Modales anidados**: un modal de confirmación/escáner abierto DESDE
  otro modal ya abierto puede quedar invisible si comparten
  `z-index` — dar más z-index al hijo (patrón ya resuelto en
  `#confirm-modal-overlay`/`#scanner-modal-overlay`, ambos en 70, y
  desde el punto 419 también `#control-confirm-modal-overlay` de
  `/control`, mismo valor). El bug no es "este modal ya está roto" sino
  "este CAMINO de apertura es nuevo" — `confirmarAccion()` de
  `control.js` llevaba meses sin el fix porque nunca se había disparado
  desde DENTRO de otro modal (siempre desde la lista de tenants) hasta
  que la pestaña "Usuarios" del modal "Editar empresa" la invocó por
  primera vez. Si se agrega un modal de confirmación nuevo (en
  cualquiera de las 3 apps) y se dispara desde dentro de otro modal ya
  abierto, aplicar el mismo `z-index: 70` desde el inicio — no asumir
  que "ya está resuelto" porque otros casos en el mismo archivo ya lo
  están.
- **Pruebas de responsive**: replicar el `@media` real y su breakpoint
  exacto en el arnés de prueba — angostar solo `body{max-width}` no
  cambia `window.innerWidth` y no dispara el `@media` real.
- **Playwright en este entorno: chromium NO instalado + transiciones a
  medio camino** (punto 400, 2026-10-14): los binarios de chromium no
  existen aquí — usar `--channel msedge` (Edge del sistema) en el CLI, o
  `chromium.launch({ channel: 'msedge' })` en scripts con
  `playwright-core` instalado en un temporal FUERA del repo (nunca en el
  `node_modules` del proyecto). Y al capturar pantallas justo después de
  un clic, esperar ~400 ms: cualquier `transition` de 150 ms dispara el
  screenshot a medio camino y un estado a medio pintar se confunde con
  un bug de estilos (falso positivo de `aria-pressed`/colores).
- **`setFieldError(id)`** ya antepone `"error-"` internamente — nunca
  volver a prefijarlo en el call site (bug repetido varias veces).
- **Fechas "hoy/mes" por zona horaria** (punto 371, 2026-10-05): nunca
  anclar la ventana local con `Date.UTC(...)` ni usar
  `toISOString().slice(0,10)`/`CURDATE()` como si fueran la fecha del
  tenant — con México en UTC−6 la ventana "hoy" se corre 6 h y toda venta
  de las 18:00 en adelante desaparece de "Ventas hoy". Fuente de verdad:
  `backend/utils/limitesPeriodo.js` con dos familias (`instantes.*` para
  columnas `DATETIME` en UTC, `fechas.*` `'YYYY-MM-DD'` para columnas
  `DATE`); ver la nota completa arriba y `PROJECT_STATE.md` punto 371
  (incluye 5 sitios hermanos aún sin corregir, requieren aprobación).
- **Primer cifrado reversible del repo: `control/utils/accesoMinio.js`**
  (punto 390, 2026-10-12) — hasta ahora TODO lo que el proyecto cifraba
  era un hash irreversible de login (`crypto.scrypt`). "Accesos — MinIO"
  necesitaba guardar un password que el operador pudiera volver a VER
  (bloc de notas, no autenticación), así que es AES-256-GCM con una clave
  nueva (`CONTROL_VAULT_KEY`, 32 bytes hex) que vive SOLO en el `.env` del
  servidor, nunca en la BD — si se necesita otro campo reversible en el
  futuro (otro servicio, otra credencial), replicar este patrón
  (`cifrar`/`descifrar` con IV aleatorio por valor, formato guardado
  `iv:tag:cifrado` en hex) en vez de reinventar uno nuevo o, peor,
  reusar `scrypt` para algo que necesita volver a leerse. **No es un
  vault vivo y la decisión fue explícita del usuario**: editar este
  registro NUNCA rota la contraseña real de ningún servicio ni cambia
  cómo `backend/` se autentica — eso sigue siendo el `.env` real. Antes
  de replicar este patrón para otro servicio, confirmar con el usuario
  si de verdad quiere "solo un bloc de notas" (como aquí) o algo que de
  verdad sincronice — son decisiones de producto distintas, no asumir.
- **Relajar un candado de estado en `control/` tiene un espejo en
  `backend/` que también hay que tocar** (punto 389, 2026-10-12): el
  borrado definitivo de un tenant vive en 2 capas —
  `eliminarTenantDefinitivo()` en `control/utils/tenantLifecycle.js`
  decide SI se puede borrar (gate de estado), pero el borrado físico real
  (DROP DATABASE + MinIO + DELETE de las 3 tablas) lo ejecuta
  `backend/server.js:POST /internal/eliminar-tenant/:slug`, que hace su
  PROPIA verificación atómica de estado (a propósito, "nunca confía en lo
  que ya revisó control" — ver comentario en el archivo). Al ampliar los
  estados permitidos para eliminar (baja → baja+provisioning), el
  candado de `control/` se relajó pero el de `backend/` seguía
  hardcodeado a `estado !== 'baja'` en 2 sitios (el check inicial Y el
  `DELETE ... AND estado = 'baja'` final) — sin tocar ambos, un borrado
  desde "provisioning" habría pasado el check de `control/` y reventado
  con 409 al llegar al backend. Antes de dar por "ya relajado" cualquier
  candado de estado de ciclo de vida de tenant, buscar su espejo en el
  endpoint interno correspondiente de `backend/server.js`
  (`grep -n "estado !== '" backend/server.js`).
- **Mismo gotcha, variante "formatear para mostrar" (punto 388,
  2026-10-12)**: `frontend/admin.js:formatearFechaSoloDia()` hace
  `new Date(fechaISO)` + `toLocaleDateString` — para una columna `DATE`
  pura (`suscripcion_expira_en`, `rango_inicio`/`rango_fin` de Cortes,
  `vigenciaHasta` de Promociones) eso interpreta "2026-11-04" como
  medianoche UTC y la repinta en la zona LOCAL del navegador — con
  México en UTC−6 el día mostrado se corre uno hacia atrás ("04 nov
  2026" en BD se veía "03 nov 2026" en pantalla, reproducido real en
  Docker). No es solo un gotcha de ventanas "hoy/mes": cualquier
  `new Date('YYYY-MM-DD')` + formateo en zona local tiene el mismo
  riesgo, sea para calcular un rango o solo para pintar una fecha en la
  UI. Fix aplicado SOLO en el uso que tocaba ese punto
  (`formatearFechaSoloDiaSinTZ()`, aritmética de texto sin `Date`,
  usada en `micuentaSuscripcionVence`) — los otros 2 usos de
  `formatearFechaSoloDia()` (Cortes/Reportes, Promociones) **siguen con
  el bug sin corregir**, fuera de alcance de esa sesión a propósito. Si
  una sesión futura toca cualquiera de esos 2 sitios, aplicar el mismo
  fix ahí (o migrar `formatearFechaSoloDia()` completo a la variante sin
  `Date`, con aprobación explícita primero — cambia el formato de salida
  de los 3 usos a la vez).
- **nginx intercepta 502/503/504 globalmente** (`error_page 502 503 504`
  → `mantenimiento.html`) — cualquier error real de la API debe responder
  **500**, nunca 502/503/504, o se disfraza de "sitio caído".
- **ExcelJS no lee `.xls` real** (punto 394, 2026-10-13): ExcelJS (ya
  usado en el proyecto para exportar plantillas/reportes) solo entiende
  XLSX/OOXML — un `.xls` binario viejo (Excel 97-2003, OLE2/BIFF8) con
  esa extensión aceptada pero parseado con ExcelJS simplemente truena.
  Para leer `.xls` real se agregó SheetJS (`xlsx` en npm) SOLO en la rama
  de lectura (`listarHojasXLS`/`parsearArchivoXLS` en
  `backend/utils/inventarioImportacion.js`) — ExcelJS sigue siendo la
  librería para todo lo que el sitio YA escribía. **Trampa de npm**: el
  paquete `xlsx` publicado en el registro de npm está fijo en 0.18.5
  (SheetJS dejó de publicar ahí) y esa versión trae 2 CVE altas
  (prototype pollution, ReDoS) sin fix vía `npm audit fix` — la propia
  documentación de SheetJS recomienda instalar el tarball oficial
  parcheado directo de su CDN
  (`npm install https://cdn.sheetjs.com/xlsx-<version>/xlsx-<version>.tgz`)
  en vez del nombre del paquete a secas. Si se vuelve a tocar esta
  dependencia (actualizarla, reinstalar node_modules desde cero en otra
  máquina), confirmar con `npm audit` que sigue siendo la version del CDN
  y no la del registro — `npm install` sin el URL completo reinstala la
  0.18.5 vulnerable silenciosamente.
- **`Cache-Control: public, max-age=N` en un endpoint cuyo estado puede
  cambiar por un toggle de usuario es una trampa** (punto 375,
  2026-10-07): `GET /api/tema/:slug`/`GET /api/tema-base` cacheaban
  `max-age=300` mientras el portal de clientes estaba activo —
  reproducido con Playwright headed (misma pestaña reutilizada, como un
  usuario real): pausar → reactivar (vuelve a cachearse 300s) → pausar
  de nuevo DENTRO de esa ventana ya no mostraba el aviso, porque el
  navegador servía el `fetch` viejo sin volver a pedirlo. Una pestaña
  nueva sí lo mostraba — confirma que era caché del navegador, no lógica
  de pausado. Fix: `no-store` siempre, sin condicional por estado — si
  el dato puede cambiar por acción del propio usuario/admin en caliente,
  no se cachea client-side con `max-age`, punto. El servidor ya cachea
  internamente donde hace falta (`tenantContext.js`, 45s).
- **CSP y `blob:`/`data:`**: `default-src 'self'` NO cubre esos schemes
  para `img-src`/`frame-src` — declararlos explícitos
  (`img-src 'self' data: blob:`, `frame-src 'self' blob:`) si se usan
  imágenes/iframes con blob URLs.
- **Whitelist de extensiones estáticas en nginx**: `frontend/nginx.conf.template`
  (y su espejo `hostinger/frontend/nginx.conf.template`) tiene un `location`
  con regex explícito de extensiones cacheables
  (`\.(?:svg|png|jpg|jpeg|webp|woff2?)$`) — cualquier extensión nueva de
  asset (ej. un formato de imagen que nunca se había usado) que NO esté
  en esa lista cae al catch-all anti-enumeración de tenants
  (`^/(?<tenant_slug>...)/.+$` → `return 404;`, el primer segmento del
  path se confunde con un slug) y sirve 404 plano en vez de la imagen,
  aunque el archivo exista en el contenedor y nginx esté bien
  configurado en todo lo demás (bug descubierto con `branding.webp`,
  punto 358 — `.webp` nunca había estado en la lista porque nunca se
  había usado ese formato en el sitio). Antes de dar un asset por "mal
  servido", revisar esta lista además de nginx.conf/Dockerfile/caché de
  navegador.
- **`error_page 404` nunca a nivel `server{}` global si hay rutas
  `/api/*` proxyadas en el mismo server** (punto 376, 2026-10-07):
  `error_page` + `proxy_intercept_errors on` reescribe CUALQUIER
  respuesta con ese status que pase por ese server, incluida la de un
  proxy_pass — un 404 JSON real de `requiereFeature()` o de cualquier
  endpoint quedaría reescrito a HTML, rompiendo cualquier `fetch` del
  frontend que espere `res.json()` en un 404. La página 404 con
  identidad Clarvo (`frontend/404-clarvo.html`) se enganchó DENTRO del
  único `location` que hoy emite un 404 real sin pasar por un proxy (el
  catch-all `^/(?<tenant_slug>...)/.+$ { return 404; }`, mismo
  anti-enumeración de tenants), nunca en el bloque `server{}` — mismo
  criterio que ya aplica `requiereFeature()` en el backend (nunca tocar
  una superficie más ancha de la necesaria). Sin `=` en `error_page`: el
  status code se mantiene en 404 real, nunca se reescribe a 200.
- **Tests que mockean `ensureSchema.js`/`controlDb.js`: derivar las
  fixtures de la lista de columnas real, nunca copiarla a mano** (punto
  407, 2026-10-19 — N-02 de `sonar_1.1.html`): `COLUMNAS_NUEVAS`/
  `COLUMNAS_PLANES_NUEVAS` (`control/scripts/ensureSchema.js`) ya se
  desincronizaron 2 veces de la copia manual en
  `test/unit/ensureSchema.test.js` (conteos `toHaveBeenCalledTimes(N)`
  hardcodeados) — cada columna nueva agregada en una sesión posterior
  rompía el test en silencio hasta que alguien corría la suite. Fix
  aplicado: ambas constantes se exportan desde `ensureSchema.js` y el
  test las importa para construir `TODAS_LAS_COLUMNAS` y los conteos
  esperados en tiempo de ejecución — ninguna columna nueva debe volver a
  romper este test. Si se escribe un test nuevo sobre una función que
  itera un array de columnas/definiciones para migrar un esquema, aplicar
  el mismo patrón desde el inicio (exportar el array, nunca duplicarlo).
- **Dos fuentes distintas de 413 en las rutas de logo/favicon — no
  confundirlas al escribir un test de tamaño** (punto 408, 2026-10-19,
  M-05): (1) el límite del body parser (`express.json({limit:...})`,
  ahora 2mb global + 30mb scoped a `/internal/marca-logo` y
  `/internal/favicon`, `backend/server.js`) rechaza por tamaño del BODY
  JSON crudo (la cadena base64 + overhead); (2) el candado de negocio
  `IMAGEN_MAX_MB`/`IMAGEN_MAX_MB_MAX` (`backend/utils/ajustesGlobales.js`,
  default 2MB) rechaza por tamaño del BUFFER ya decodificado, con su
  propio 413 (`server.js:787` y hermanos). Un buffer de imagen de prueba
  que coincida por casualidad con el límite del body parser (ej. ambos en
  "2") puede disparar el candado de negocio en vez del que se quiere
  probar — al generar un payload de prueba para una ruta de imagen,
  calcular aparte: tamaño DECODIFICADO (contra `IMAGEN_MAX_MB`) vs tamaño
  del BODY JSON/base64 (contra el límite del parser), nunca asumir que
  son el mismo número.
- **`control/server.js` tiene un rate limiter GLOBAL sin prefijo de
  ruta** (`adminCredencialesLimiter`, `app.use(adminCredencialesLimiter)`
  sin path, M-05/sonar.html) — cuenta CUALQUIER respuesta no-2xx de
  CUALQUIER ruta contra un presupuesto compartido de 50 por IP/15min, y
  `control/test/integration/control.test.js` hace `require('../../server')`
  una sola vez al inicio del archivo, así que ese presupuesto se comparte
  entre TODOS los tests del archivo. Agregar un puñado de tests nuevos
  que esperan una respuesta de error (400/401/403/404) puede agotar ese
  presupuesto en silencio y tumbar con 429 tests completamente ajenos más
  abajo en el mismo archivo (reproducido real, punto 410: 3 tests 400 del
  candado de Turnstile rompieron las pruebas de `/health` del final).
  Fix: para un bloque de tests que vaya a provocar varias respuestas de
  error, aislar su propia `app` con `jest.resetModules()` +
  `require('../../server')` fresco dentro de CADA test (mismo patrón ya
  usado en `docsEnabled.test.js`), nunca reusar la `app` compartida del
  resto del archivo.
- **Patrón para integrar un servicio anti-bot/captcha externo (Cloudflare
  Turnstile, punto 410, M-06)**: falla CERRADO sin la llave real — sin
  `TURNSTILE_SECRET_KEY` configurado, `control/utils/turnstile.js`
  rechaza el onboarding en vez de omitir la verificación (decisión
  explícita del usuario, no asumir "fail open" para no romper flujos sin
  configurar). El default de desarrollo usa las llaves PÚBLICAS DE PRUEBA
  que el propio proveedor documenta (`1x00000000000000000000AA`/
  `1x0000000000000000000000000000000AA` para Turnstile, siempre
  aprueban) — nunca un secreto real hardcodeado, y SOLO en
  `docker-compose.yml` (desarrollo), nunca en `hostinger/`. El token del
  widget se verifica en el paso donde de verdad importa (la operación
  sensible/cara), no en el primer paso de un wizard multi-paso: los
  tokens de este tipo de servicio son de un solo uso y expiran en
  minutos, así que pedirlo al INICIO de un flujo largo lo invalida antes
  de que el usuario llegue al final. Replicar este mismo criterio
  (fail-closed + llaves de prueba públicas solo en dev + verificar en el
  paso sensible, no en el primero) si se integra otro servicio similar en
  el futuro.
- **Cloudflare Turnstile reemplazado por Google reCAPTCHA v2 Checkbox
  (2026-11-12, decisión explícita del usuario)**: mismo candado, mismo
  punto único de uso (`POST /api/public/onboarding/pagar/:token`), mismo
  criterio fail-closed del punto anterior — solo cambió el proveedor.
  `control/utils/turnstile.js` → `control/utils/recaptcha.js`
  (`verificarRecaptcha`, endpoint `google.com/recaptcha/api/siteverify`),
  var de entorno `TURNSTILE_SECRET_KEY` → `RECAPTCHA_SECRET_KEY`
  (backend/`control`) y `PUBLIC_TURNSTILE_SITE_KEY` →
  `PUBLIC_RECAPTCHA_SITE_KEY` (frontend/`clarvo-Site`, incluye el `ARG`
  del `Dockerfile` de ese repo — fácil de pasar por alto, no solo el
  `docker-compose.prod.yml`). Widget: `TurnstileWidget.tsx` →
  `RecaptchaWidget.tsx` — mismo patrón de carga de script + callback de
  token, salvo que `grecaptcha` solo expone `reset()`, no `remove()`
  (Turnstile sí tenía `remove`), así que el cleanup del `useEffect` ya no
  llama a nada al desmontar. Guía completa paso a paso para sacar las
  llaves reales de Google: `DOCS/recaptcha.html`. Si una sesión futura
  encuentra código o docs que mencionen Turnstile en este proyecto fuera
  de un comentario histórico ("migrado de..."), es rastro de ANTES de
  este punto — corregirlo, no asumir que sigue vigente.
- **"Ingreso atribuido a cupones" (/control → Cuenta Stripe) contaba
  redenciones de modo PRUEBA como ingreso real** (punto 497, 2026-11-13):
  `onboarding_borradores.stripe_promotion_code` se llenaba en
  `stripePagos.js:manejarPagoConfirmado` sin importar si el Checkout se
  pagó con la llave de prueba o la llave live — `reporteCupones.js` sumaba
  TODO lo que tuviera código, sin distinguir modo. Fix: columna nueva
  `stripe_livemode` (TINYINT NULL, `ensureSchema.js`), poblada desde
  `session.livemode` real de Stripe (nunca desde `stripeModo.modoActivo()`,
  que describe el toggle de plataforma AHORA, no el modo en que ese pago
  específico se procesó) — `reporteCupones.js` ahora exige
  `stripe_livemode = 1`. Filas viejas (de antes de esta columna) quedan
  NULL hasta correr `control/scripts/backfill-stripe-livemode-cupones.js`
  (dry-run por default, `--confirmar` para escribir) — clasifica cada
  código contra Stripe real probando ambas llaves
  (`stripe.promotionCodes.retrieve`), nunca por formato del id. Si se
  agrega otro KPI/reporte futuro que lea `onboarding_borradores` y
  agregue montos reales (ingreso, MRR, lo que sea), aplicar el mismo
  filtro `stripe_livemode = 1` desde el día uno — cualquier fila sin
  clasificar o de modo prueba NUNCA debe sumar a una métrica real.
- **`ensureSchema()` corre en cada restart/deploy** — cualquier backfill o
  valor forzado debe ser CONDICIONAL (solo si el dato está en un estado
  viejo conocido), nunca incondicional, o revierte en silencio datos
  legítimos ya guardados en producción. **Esto SOLO aplica al pool base**
  (`ensureSchema()` sin argumento, server.js arranque) — las bases
  `tenant_*` de tenants YA aprovisionados **nunca** se vuelven a migrar
  solas: `ensureSchema(poolTenant)` solo se invoca una vez, desde
  `/internal/activar-tenant/:slug`, al momento del aprovisionamiento
  (confirmado dos veces — `suspendido_motivo` en Fase 6/7 del punto 350,
  y la tabla `abonos` del punto 359). Cualquier tabla/columna nueva
  agregada a `ensureSchema()` en una sesión posterior a que un tenant ya
  exista **no aparece en su base** hasta reinvocar ese mismo endpoint
  interno (idempotente, `CREATE TABLE IF NOT EXISTS`/`CREATE DATABASE IF
  NOT EXISTS` de por medio) con `X-Internal-Secret` —
  `docker compose exec backend sh -c 'node -e "require(\"http\").request({host:\"localhost\",port:4000,path:\"/internal/activar-tenant/<slug>\",method:\"POST\",headers:{\"X-Internal-Secret\":process.env.INTERNAL_CACHE_SECRET}}, r=>{let b=\"\";r.on(\"data\",d=>b+=d);r.on(\"end\",()=>console.log(r.statusCode,b));}).end()"'`
  — en local basta correrlo contra cada tenant de prueba (`t1`, etc.)
  después de tocar el esquema; **en producción real, con tenants activos
  de verdad, esto es un paso de deploy obligatorio** (reinvocar por cada
  slug, o un script de migración masiva) que `docker compose up` por sí
  solo NO cubre — no asumir que un rebuild/restart normal ya propagó un
  cambio de esquema a los tenants existentes. **Incidente real que
  confirma esta advertencia (punto 526, 27 nov 2026)**: el tenant
  `mas-computo` en producción se quedó sin las tablas
  `pedidos`/`pedido_historial` del punto 508 — Pedidos Y CRM (que hace
  `LEFT JOIN` contra `pedidos` aunque CRM no dependa de ese flag)
  reventaron en vivo con `ER_NO_SUCH_TABLE`, mientras
  `control_tenants.tenants.pedidos_habilitado` seguía en `1` (el flag no
  sabe que el esquema físico quedó atrás). El "script de migración
  masiva" mencionado arriba ya existe: `VULTR/sincronizar-esquema-tenants.sh`
  — lee los slugs `activo` reales y reinvoca el endpoint por cada uno.
  Correrlo es ahora un paso documentado en `VULTR/README-VULTR.md`
  después de CUALQUIER deploy que toque `ensureSchema()` — nunca confiar
  en que "pocos tenants activos" hace innecesario el paso, el mismo
  descuido es el que causó este incidente con uno solo.
- **NUNCA subir un `.env` de `VULTR/` a producción sin diffearlo primero
  contra el que YA está corriendo en el servidor** (punto 496, incidente
  real, 2026-11-12): el `.env` local gitignored puede divergir del
  servidor si una sesión anterior agregó una variable DIRECTO ahí (vía
  `ssh`/edición manual) sin sincronizarla de vuelta — pasó real con
  `STRIPE_SECRET_KEY_LIVE`/`STRIPE_PUBLISHABLE_KEY_LIVE` (agregadas al
  servidor en el punto 489, nunca al archivo local). Un `scp` de la copia
  local vieja + `docker stack deploy` **pisó y borró silenciosamente**
  esas 2 líneas — con `stripe_modo_cobro='produccion'` ya activo, Stripe
  quedó "no configurado" en cobros reales de producción hasta que el
  usuario lo notó por accidente en la UI. Nada en el runbook de ese
  deploy lo hubiera atrapado: solo se verificaban checksums de
  `backend/control/frontend` (código), nunca un diff del `.env`.
  **Patrón obligatorio antes de cualquier `scp ... /opt/clarvo/.env`**:
  `ssh ... "cat /opt/clarvo/.env" > /tmp/servidor.env.tmp` →
  `diff <(sort /tmp/servidor.env.tmp) <(sort VULTR/.env)` (nunca imprimir
  los valores completos en el diff si no hace falta — truncar o solo
  mirar qué CLAVES difieren) → borrar el temporal → solo entonces subir.
  Si el servidor tiene una variable que el local no, copiarla al local
  ANTES de subir (nunca dejar que el deploy la borre). Mismo criterio de
  "el código real manda sobre lo que un archivo dice" que ya aplica en
  este proyecto para catálogos/esquemas — aquí aplica a `.env` también.
- **Desincronización MySQL/`.env`**: MySQL solo aplica las credenciales
  de `.env` en la PRIMERA inicialización del volumen — editar `.env`
  después desincroniza contra el password real ya grabado. Runbook en
  memoria `project_mysql_credential_desync_prod.md`; preflight ya
  integrado en `hostinger/actualizar.sh`.
- **`verificar-mysql.js` (punto 468): correr desde el HOST, nunca con
  `docker compose exec`** — `backend/.dockerignore:13` excluye `scripts/`
  de la imagen, así que el archivo NO está dentro del contenedor (el
  comando que decía el propio encabezado del script era imposible, ya
  corregido aquí y pendiente en el script). Requiere las variables de
  `.env`: `DB_HOST=127.0.0.1` `DB_PORT=3306` `DB_USER=app`
  `DB_NAME=portal_facturacion` `DB_PASSWORD` (= `MYSQL_PASSWORD`), y
  **también** `MINIO_ENDPOINT=http://127.0.0.1:9000`
  `MINIO_REGION=garage` + `MINIO_BUCKET/ROOT_USER/ROOT_PASSWORD` — sin
  esas 4 de almacenamiento, `storage.eliminarArchivo` lanza por fila
  (default `http://minio:9000` ya no existe; Garage rechaza
  `us-east-1`), el `catch` por fila se traga el error y el script
  reporta falsos negativos: **14 rojos en vez de 9** (verificado hoy:
  282/296 sin ellas, 287/296 con ellas). Baseline esperado hoy:
  287/296 con 9 rojos que son de SCRIPT desactualizado (N-14 de
  `calidad/sonar_1.4.html`), no del producto.
- **Candado de feature-flag por tenant**: `backend/utils/requiereFeature.js`
  (punto 347) — responde **404, nunca 403**, un tenant sin el módulo se
  comporta como si la ruta no existiera (mismo criterio que la
  anti-enumeración de tenants). `server.js` NO tiene routers modulares por
  feature (son rutas sueltas en un solo archivo) — el candado se inserta
  ruta por ruta, nunca con un `app.use(prefijo, ...)` único. **Siempre
  ANTES de `requireAdminAuth`/`requireUserAuth`** en la cadena de
  middlewares, nunca después — si no, el 404 solo se ve con credenciales
  válidas, revelando que el módulo existe a quien no las tiene. Portal de
  clientes se gatea en un solo punto (`requireUserAuth`, cubre todas las
  rutas de sesión de cliente de un jalón) + el endpoint de login aparte
  (nace la sesión antes de que exista `requireUserAuth` que la proteja).
  **Backend-only no es suficiente**: el 404 evita que la ruta responda,
  pero el frontend también debe ocultar la entrada (tile/botón/campo) que
  llevaría ahí — si no, el usuario ve un control que simplemente no hace
  nada al usarlo (mismo criterio que `planPermite()` ya aplica en
  `admin.js`, extendido a `dashboard.js`/`portal.js`/`login.js` en el
  punto 356). Antes de dar un módulo por "ya gateado", revisar las 3
  capas: ruta bloqueada (`requiereFeature`), menú/tile oculto, y
  cualquier formulario de alta que capture datos específicos de ese
  módulo (ver el siguiente punto, RFC/Facturación).
  **Nunca compartir una ruta entre dos superficies con flags de gobierno
  distintos**: cada pestaña de Reportes tiene su propio flag (punto
  349-350) que apaga esa pestaña sin tocar el módulo del que depende —
  si la ruta que la alimenta también sirve a OTRA vista (ej. un botón
  dentro de Ventas/Gastos), apagar la pestaña de Reportes rompe esa otra
  vista de encima. Caso real detectado (no corregido, fuera de alcance
  de la sesión que lo encontró, punto 361): `POST /api/admin/reportes/corte`
  sirve a la vez el botón "Corte del día" de Ventas y "Reporte por
  rango" de Reportes → Cortes, con AMBOS flags (`ventasHabilitado` +
  `reportesCortesHabilitado`) en la misma ruta — apagar solo "Cortes" en
  /control rompería "Corte del día" en Ventas. El patrón correcto (ya
  usado para "Estado de tickets", que a propósito NO reutiliza
  `GET /api/admin/tickets`) es una ruta dedicada por pestaña cuando hay
  riesgo de compartirla con otra vista.
- **Máximo de imagen = un solo valor global, en BD, no en env** (punto
  370, 2026-10-06): `ajustes_globales` (tabla clave/valor en
  `control_tenants`, clave `imagen_max_mb`, default 2, rango 1-20) es la
  única fuente de verdad para el tamaño máximo de producto/foto de
  ticket/logo de ticket/logo de marca/favicon — reemplazó
  `MAX_FILE_SIZE_MB`/`MAX_MARCA_LOGO_MB` para esos 5 puntos de subida.
  `control/utils/ajustesGlobales.js` lee/escribe (vive en `control/`,
  dueño del dato); `backend/utils/ajustesGlobales.js` solo LEE, vía
  `obtenerPoolControl()` con caché de 45s (mismo patrón que
  `tenantContext.js`) — nunca llamar a `control` por HTTP para esto.
  `MAX_FILE_SIZE_MB` sigue viva y sin tocar para subidas NO imagen (CSF
  PDF, comprobante de Gastos, factura ZIP, importador CSV/XLSX) — un
  cambio futuro al máximo de imagen nunca debe tocar esa variable ni esas
  rutas. **Gotcha real ya corregido, no repetir**: subir el máximo de
  imagen sin subir también el límite de `express.json()` (backend Y
  control, ambos en `30mb`) revienta en un rechazo de body silencioso
  bastante antes del límite configurado — un archivo de 20 MB en base64
  pesa ~27.4 MB de texto. Si `IMAGEN_MAX_MB_MAX` (hoy 20, en
  `backend/utils/ajustesGlobales.js`) sube alguna vez, ese límite de body
  en ambos `server.js` debe subir con él (base64 × ~1.37 + margen).
- **Detección de "página de portal de cliente" por path: la raíz pelada
  `/` cuenta como 0 segmentos** (punto 375, 2026-10-07):
  `frontend/theme.js:paginaEsPortalCliente()` partía
  `window.location.pathname` y solo reconocía rutas con nombre
  (`/login`, `/dashboard`, etc.) — nginx sirve `login.html` tanto en
  `/login` como en la raíz `/` (su `location /` catch-all), pero `/` no
  tiene ningún segmento nombrado que matchear. Cualquier lógica nueva que
  distinga "página de cliente" por path debe tratar explícitamente el
  caso de 0 segmentos, no solo iterar sobre nombres conocidos.
- **Dos tablas de flags globales que NO son la misma cosa**: un flag de
  **tenant** siempre vive en `control_tenants.tenants` (columna propia);
  un flag de **sitio base** (sin tenant) vive en `configuracion_global`
  dentro de la tabla `configuracion` del propio `backend`, vía
  `backend/utils/config.js` (`getConfiguracionGlobal`/
  `setConfiguracionGlobal`) — **nunca** en
  `control_tenants.ajustes_globales` (esa tabla es solo para el máximo de
  imagen global del punto 370, clave/valor sin relación). Confundir las
  dos al verificar el estado de un flag de sitio base da un resultado
  "limpio" falso — ver punto 375.
- **`ordenesCache` ya NO es "todas las ventas"** (punto 380, 2026-10-08):
  desde que `GET /api/admin/ordenes-compra` se paginó server-side,
  `frontend/admin.js:ordenesCache` es solo la PÁGINA actual de Ventas
  (25 filas por defecto). Cuentas por cobrar/Resumen financiero NUNCA
  deben leer `ordenesCache` para sus KPIs — tienen su propia fuente,
  `cxcBaseCache` (pendientes + cobradas recientes, tope 500,
  `cargarCxcBase()`), que alimenta `calcularMetricasCxc()` sin cambiarla.
  El histórico paginable sin tope de "Cobradas" vive aparte en
  `cxcCobradasCache`/`cargarCxcCobradasPagina()`. Antes de reusar
  cualquiera de estas 3 variables en código nuevo, confirmar cuál es:
  página de Ventas, agregado acotado de CxC, o histórico paginado de
  Cobradas — son 3 cosas distintas a propósito, nunca intercambiables.
  Mismo criterio aplica a cualquier vista futura que necesite "todo el
  histórico sin límite" (nunca un solo fetch sin paginar) vs. "un
  agregado financiero" (nunca necesita el dataset completo si se puede
  calcular con SQL, ver `resumenCxc` en el mismo endpoint).
- **RFC solo si Facturación está activa**: con `facturacion_habilitada`
  apagada, ningún flujo de alta de cliente (`POST /api/auth/registro`,
  `POST /api/admin/usuarios`) pide RFC — genera un identificador interno
  con `generarIdentificadorSinFiscalUnico()` (`backend/server.js`,
  formato `SINFISCAL-<16 hex>`, nunca coincide con `isValidRFCRequerido()`
  a propósito). `usuarios.rfc` **sigue `NOT NULL`+`UNIQUE` sin tocar
  esquema** — decouplar la sesión de un RFC real tocaría 19+ usos de
  `req.userRfc` (folio de tickets, "Solicitar aclaraciones", Mi Cuenta),
  mucho más riesgo que generar un valor interno. **Cualquier pantalla que
  muestre "RFC" a un humano debe filtrar con
  `isValidRFCRequerido()`/`tieneRfcReal()` primero** — nunca mostrar el
  identificador interno tal cual (header del portal, "Solicitar
  aclaraciones", tabla de usuarios). Editar un cliente con Facturación
  apagada **conserva** el RFC/identificador que ya tenga — nunca lo
  regenera ni lo borra.
- **Registro sin RFC también por elección individual, no solo por
  Facturación apagada a nivel tenant** (punto 567, 30 dic 2026, trabajo
  local sin desplegar): con Facturación ACTIVA, `POST /api/auth/registro`
  ahora acepta `quiereFacturar` (boolean, default `true`) — si el
  visitante elige explícitamente "no quiero facturar por ahora" (wizard
  de 2 pasos en `login.html`), se genera el mismo `SINFISCAL-*` de
  siempre aunque el tenant sí tenga Facturación prendida. Esto abrió un
  gap nuevo: con Facturación activa a nivel tenant, `requiereFacturacionActiva`
  (404 si el tenant no la tiene) YA NO basta para bloquear a una cuenta
  SINFISCAL de llegar a `/api/tickets` — se agregó
  `requiereRfcReal()` (403 + `codigo:'RFC_REQUERIDO'`, nunca 404 — la
  ruta sí existe, solo falta RFC en ESTA cuenta), montado junto a
  `requiereFacturacionActiva` en las 3 rutas que de verdad dependen de
  `req.userRfc` siendo real (`POST`/`GET /api/tickets`,
  `GET /api/tickets/:id/factura`) — **nunca** replicado a las ~22 rutas
  restantes que usan `requiereFacturacionActiva` (son admin-side, sin
  relación con la cuenta del cliente). Si se agrega una ruta nueva de
  "pedir factura" del lado del cliente, aplicar el mismo criterio:
  `requiereFacturacionActiva` SIEMPRE antes de `requiereRfcReal` (el
  segundo da por hecho que `req.userRfc` ya existe, vía
  `requireUserAuth`). Agregar el RFC real DESPUÉS del registro
  (`PUT /api/mi-cuenta/rfc`, nuevo) reemite la cookie de sesión porque
  el RFC **es** la llave del token (`authUsuario.js:crearTokenSesion`) —
  nunca un UPDATE simple. Ese endpoint solo permite AGREGAR un RFC a una
  cuenta SINFISCAL, nunca CAMBIAR uno real ya guardado (alcance
  distinto, no resuelto aquí). Caveat aceptado a propósito: tablas con
  copia denormalizada de `rfc` en el momento de un evento pasado
  (`notificaciones_cliente.rfc`, `reporte_items.rfc`) no se actualizan
  retroactivamente al agregar el RFC — inofensivo porque, con
  `requiereRfcReal` ya gateando tickets, una cuenta SINFISCAL nunca pudo
  generar ese historial. Dashboard (`dashboard.js`) y Mi Cuenta ya
  reflejan `tieneRfc` (no solo `facturacionHabilitada`) para ocultar/
  mostrar "Subir constancia"/"Subir tickets"/tarjeta "Datos fiscales" —
  cualquier tile nuevo del portal de cliente que dependa de un RFC real
  debe replicar este mismo doble criterio, no solo el flag de tenant.
- **`db_host` mal grabado**: correr un script de aprovisionamiento con
  `DB_HOST=127.0.0.1` desde el host graba ese valor en
  `control_tenants.tenants.db_host` — el backend (dentro de Docker)
  necesita `mysql`, no `127.0.0.1` (bug recurrente, corregir con
  `UPDATE` + restart de `backend`).
- **Tooltip único**: todo el sitio usa un solo componente
  (`[data-tooltip]`/`.campo-ayuda`, `inicializarTooltips()`) — sin build
  step, se duplica manualmente por archivo (`admin.js`/`control.js`/
  `login.js`). Portar ahí, nunca reinventar un popover nuevo.
- **Botón de acción con ícono (fila de tabla)**: patrón único —
  `.btn-icono-accion`/`.btn-icono-accion-peligro` (30x30, SVG feather,
  `data-tooltip`+`aria-label`) + contenedor `admin-row-actions
  admin-row-actions-iconos` (la 2da clase es la que mantiene la fila
  horizontal en móvil, no apilada). `frontend/admin.js` ya trae un
  factory reutilizable, `botonAccionInv({tooltip, peligro, icono,
  onClick})`, con las constantes `ICONO_EDITAR`/`ICONO_PAPELERA`/
  `ICONO_RESTAURAR`/`ICONO_OJO`/etc. ya definidas — reusar eso antes de
  escribir un `<svg>` a mano o inventar un cuarto sistema de botones-ícono
  (`frontend/control.js` tiene el equivalente propio, `crearBotonAccion`,
  por ser build de Docker separado — no mezclar entre archivos). Nunca un
  botón de texto completo ("Gestionar"/"Editar"/"Eliminar") como acción de
  fila — ver PROJECT_STATE.md punto 336.
- **`class="btn-secondary ..."` (o `btn-primary`) SIN la clase base
  `.btn` se ve como un `<button>` sin ningún estilo** (punto 553,
  2026-12-29, reportado por el usuario con captura): `.btn-secondary`/
  `.btn-primary` (`style.css`) solo definen color/fondo/borde —
  padding, border-radius, tipografía y cursor viven en `.btn`. Sin esa
  clase base, el botón cae al estilo por defecto del navegador (blanco,
  borde gris, Arial), y a simple vista no se nota el motivo (ninguna
  clase "falta" visualmente en el HTML, solo falta UNA de las dos que
  se necesitan juntas). Encontrado 5 veces en `admin.js`/`admin.html`
  (2 del CRM de ese mismo punto + 3 preexistentes de Refaccionaria/
  Pedidos) — antes de dar por bueno cualquier botón con `btn-secondary`/
  `btn-primary`, confirmar que también lleve `btn` (`grep -noE
  'class="[^"]*btn-(secondary|primary)[^"]*"' <archivo> | grep -vE
  '"btn '`). Control usa su propio sistema de botones
  (`crearBotonAccion()`) y nunca comparte esta clase, no aplica ahí.
- **Cero emojis** en producción, correos y también en
  propuestas/mockups/Artifacts de diseño — sustituir por los SVG
  feather-like ya usados en el sitio o un `<span>` circular de color. Esto
  incluye glifos Unicode de señalización usados como texto crudo
  (`✕`/`✓`/`⚠`/`⏳`/`⟳`/`✗`, etc.), no solo emojis de color — hallazgo
  m-15 (`sonar_1.1.html`, punto 409) encontró 70 de estos en 7 archivos
  del frontend, todos ya migrados a SVG inline. `frontend/admin.js` ya
  define `ICONO_PENDIENTE_ALERTA` (triángulo de alerta) e
  `ICONO_PENDIENTE_RELOJ` (reloj) para los badges de "pendiente de
  sincronizar" del modo offline — reusar esos antes de volver a escribir
  un glifo o un `<svg>` nuevo para ese mismo significado.
- **`backend/` y `control/` son builds de Docker separados** — nunca
  copiar código entre ellos en producción; código pequeño compartido se
  duplica a propósito (mismo patrón que el frontend sin bundler).
- **`hostinger/`** (paquete de despliegue para `yt.addv.com.mx`, el
  server de pruebas real del usuario alojado en Hostinger — carpeta
  renombrada de `prod/` a `hostinger/` el 2026-10-28, petición explícita
  del usuario, "que quede registrado en el proyecto"; `.gitignore` ya
  trae la entrada `hostinger/` para que nunca se trackeé por accidente)
  **NO es parte del producto, es la herramienta de despliegue** (decisión
  del usuario, 2026-10-22, punto 412 de PROJECT_STATE.md): se reescribe
  con cada actualización y puede borrarse y regenerarse completa.
  Sincronizarlo por CONTENIDO tras cualquier sesión relevante, nunca
  `git add`. Un desfase contra su fuente **nunca se cuenta como hallazgo
  del producto** en auditorías (métricas, quality gate, code smells) —
  es un paso del proceso de deploy, no deuda de código. **La ruta
  REMOTA en el VPS sigue siendo `/root/clarvo/prod/`** (sin renombrar —
  ese es un cambio aparte, en el servidor en vivo, nunca asumido ni
  hecho sin pedirlo explícito) — no confundir el nombre de la carpeta
  LOCAL (ahora `hostinger/`) con la ruta remota (sigue `prod/`) al armar
  cualquier comando de despliegue.
- **Credenciales angostas cross-tenant** (`control_app`): sin
  `REFERENCES`/`DELETE` en tablas de otros tenants — usar soft-delete en
  vez de FK/DELETE físico en cualquier tabla cross-tenant. **El alcance es
  más amplio de lo que suena** (punto 433, bug real encontrado probando
  en vivo, no en revisión de código): `control_app` no tiene `DELETE` en
  NINGUNA tabla, ni siquiera las propias de `control_tenants` como
  `ajustes_globales` (confirmado: `grep -rn "DELETE FROM" control/` da
  cero resultados en todo el código existente — nadie lo había
  necesitado hasta este punto). Un `DELETE FROM ajustes_globales WHERE
  clave=?` para implementar "borrar este ajuste" truena en runtime con
  `DELETE command denied to user 'control_app'` — nunca se detecta con
  `node --check` ni con tests que mockeen el pool. Patrón correcto para
  "sin valor" en una tabla clave/valor: guardar cadena vacía (`''`) en
  vez de borrar la fila, y que el getter trate `''` igual que "la fila no
  existe" (ver `ajustesGlobales.js:getValorTexto/setValorTexto`). Antes
  de escribir cualquier `DELETE FROM` nuevo en `control/`, asumir que
  fallará y usar soft-delete/valor vacío en su lugar — no es una
  excepción rara, es la regla por defecto en este servicio.
- **Inputs numéricos**: asignar `.value =` a un `<input type="number">`
  sanea silenciosamente valores intermedios inválidos (efecto que NO
  ocurre con tecleo real) — validar con tecleo real (CDP/`computer`
  tool), nunca con asignación directa.
- **Orden de reglas CSS con la misma especificidad**: un selector sin
  media query y el MISMO selector dentro de un `@media` tienen la misma
  especificidad — gana el que aparece DESPUÉS en el archivo, sin
  importar cuál "se ve" más específico al leerlo. Bug real (punto 365):
  `.admin-movil-cta { display: inline-flex; }` vivía dentro de un
  `@media(max-width:900px)` que aparecía ANTES en `admin.css` que la
  regla base `.admin-movil-cta { display: none; }` — la base (posterior)
  ganaba siempre, botón invisible en móvil pese a `hidden=false` en el
  DOM. Al agregar un override mobile-only para una clase nueva, verificar
  que el `@media` quede DESPUÉS de la regla base en el archivo, o usar
  `grep -n` para confirmar el orden real antes de dar el CSS por bueno.
- **Reusar un widget con `position: absolute` (dropdown de sugerencias,
  tooltip, lo que sea) en un contenedor nuevo: el `position: relative`
  del padre NO viaja solo, hay que copiar también la clase que lo da**
  (punto 510, 2026-11-23): `.orden-inventario-sugerencias`
  (`position:absolute; left:0; right:0; top:100%`, compartida por el
  buscador de inventario de Ventas y de Pedidos) depende por completo de
  que su contenedor directo tenga `position:relative` — en Ventas ese
  contenedor lleva la clase `.orden-inventario-buscar-field` para eso.
  Al construir el buscador de Pedidos (punto 508) el wrapper nuevo
  (`#pedido-nuevo-producto-buscar-wrap`) se escribió sin esa clase —
  **el dropdown SÍ tenía los resultados reales en el DOM
  (`hidden:false`, 15 `<button>`), solo se dibujaba en el lugar
  equivocado** (`getBoundingClientRect()` real:
  `{top:831, left:0, width:1440}`, ancho completo de la página en vez de
  los ~250px del campo) — desde el screenshot del usuario se veía
  exactamente como "no cargó nada", aunque el bug real era 100% de
  posicionamiento, cero de datos/red/JS roto. Antes de dar un
  `position:absolute` reusado por "no me aparece" o "no carga", medir
  `getBoundingClientRect()` del elemento real en vez de asumir que el
  problema está en quien llena los datos — puede estar perfectamente
  lleno y simplemente invisible fuera del viewport del contenedor.
  **Mismo bug-shape, segunda vez en el mismo componente (punto 511,
  misma sesión)**: `.orden-inventario-seleccionado` (tarjeta del producto
  YA elegido) también se reusó en Pedidos sin copiar la estructura
  interna real de Ventas — ahí nombre+detalle+botón van como 3 hijos
  flex sueltos (`justify-content:space-between` compitiendo por espacio
  en 250px) en vez de agrupar nombre+detalle en
  `.orden-inventario-seleccionado-info` (como hace Ventas) y usar el
  botón ÍCONO compacto (`.btn-icon`, X de 12px) en vez de un botón de
  texto completo ("Quitar", ancho fijo). Resultado: texto envuelto a 3
  líneas y botón encimado — visible a simple vista en captura del
  usuario. Lección reforzada: copiar un componente de un contexto ANCHO
  a uno angosto nunca es solo "pegar la clase CSS" — hay que leer el
  HTML completo del original (anidamiento, tipo de botón) antes de
  reescribirlo a mano, no re-derivarlo de memoria.
- **`locator.dragTo()` de Playwright NUNCA dispara drag and drop HTML5
  real (`draggable="true"` + `dragstart`/`dragover`/`drop`)** (punto 513,
  2026-11-23): `dragTo()` simula `mousedown`→`mousemove`→`mouseup` —
  funciona para implementaciones de "arrastre" hechas a mano con eventos
  de mouse, pero el kanban de Pedidos usa la API nativa HTML5 Drag and
  Drop (`draggable="true"` en la tarjeta, `dragstart` ahí,
  `dragover`/`drop` en la columna destino) — con `dragTo()` el primer
  intento de este punto no movía la tarjeta de columna, sin ningún error
  ambiguo (falló limpio comparando el texto de la columna, no un
  timeout). Fix real: disparar los 4 eventos a mano con
  `page.evaluate()` y un `DataTransfer` real
  (`new DragEvent('dragstart'/'dragover'/'drop'/'dragend', {
  dataTransfer: dt, bubbles: true })`) — mismo mecanismo ya confirmado a
  mano con Chrome DevTools MCP antes de escribir el test. Cualquier
  drag-and-drop futuro en este sitio (otro kanban, reordenar una lista)
  necesita este mismo patrón en su E2E, nunca `dragTo()` a secas.
- **Desalinear una fila de 3 campos por labels de longitud distinta:
  acortar el texto solo mueve el problema al siguiente label más largo,
  nunca lo resuelve de raíz** (punto 512, 2026-11-23): en
  `.pedido-nuevo-row3` (Cantidad/Monto/Descuento de "Nuevo pedido"), el
  punto 511 acortó "Monto estimado (MXN)" → "Monto (MXN)" para que no
  envolviera a 2 líneas y desalineara los inputs — funcionó hasta que el
  punto 512 (homologar el stepper al círculo de 40px de Ventas) ensanchó
  la primera columna y achicó la tercera lo suficiente para que
  "Descuento (opcional)" empezara a envolver en su lugar, mismo bug,
  columna distinta. Fix real: `.pedido-nuevo-row3 .field > label {
  min-height: 34px; }` — reserva el mismo alto para los 3 labels sin
  importar cuántas líneas use cada uno, los inputs quedan siempre a la
  misma altura pase lo que pase con el ancho de columna en el futuro. Se
  revirtió el acortamiento de copy (ya no hacía falta). Ante cualquier
  fila de N campos con labels de longitud variable, usar `min-height` en
  el label desde el día uno en vez de ir ajustando el texto cada vez que
  cambie el layout — es la diferencia entre resolver la causa y
  perseguir el síntoma.
- **`.field-error` dentro de CUALQUIER `.modal` nunca se pintaba rojo —
  bug sitewide, no de un formulario en particular** (punto 508, rediseño
  "Nuevo pedido", 2026-11-23): `.modal p { color: var(--color-ink-soft);
  font-size: 14px; }` (style.css) tiene especificidad (0,1,1) — un tipo +
  una clase — que SIEMPRE le gana a `.field-error` (0,1,0, solo una
  clase), sin importar el orden en el archivo ni que `.field-error` se
  declare después. Cualquier `<p class="field-error">` anidado dentro de
  `.modal` (prácticamente todos los mensajes de validación del sitio)
  terminaba en gris, nunca en el rojo real (`--color-error`) — pasó
  inadvertido porque el color de error nunca fue el único indicador (la
  posición + el texto ya comunicaban el problema), hasta que un rediseño
  pidió explícitamente un aviso rojo visible y se verificó el
  `getComputedStyle` real en vez de confiar en el nombre de la clase.
  Fix aplicado como regla global (`.modal p.field-error { color:
  var(--color-error); font-size: 12.5px; }`, justo debajo de `.modal p`
  en `style.css`) — cubre las 3 apps y cualquier modal existente o
  futuro, no solo Pedidos. Lección replicable: con cualquier color/estilo
  que "debería" aplicar por nombre de clase pero el elemento vive dentro
  de un contenedor con su propio selector descendiente de tipo+clase,
  verificar `getComputedStyle(el).color` real en el navegador antes de
  dar el estilo por bueno — el nombre de la clase no garantiza que su
  regla gane la cascada.
- **Contraste WCAG en JS: nunca le quites el `#` al hex antes de medir
  luminancia** (punto 373, 2026-10-06): `luminancia(hex)` lee los canales
  con `hex.slice(1,3)/(3,5)/(5,7)` — asume el `#` en la posición 0 (mismo
  patrón en `backend/utils/tenantTema.js`, `control/utils/tenantTema.js`
  y `frontend/marcaTemaEditor.js`). Un `contraste(a,b)` que hace
  `a.replace('#','')` ANTES de llamar a `luminancia()` corre los índices
  un lugar y calcula un contraste completamente distinto al real — bug
  real en `marcaTemaEditor.js`: con los colores base default, el aviso
  "en vivo" del cliente marcaba inválido un par que en realidad pasaba
  AA. El backend nunca tuvo el bug (nunca quita el `#`); solo la
  validación duplicada del cliente divergió en silencio. Al escribir o
  copiar esta fórmula en un archivo nuevo: o se mantiene el `#` en el hex
  SIEMPRE hasta `luminancia()`, o se cambia `luminancia()` para aceptar
  ambos formatos — nunca asumir que "ya está probado en otro archivo" sin
  correr el cálculo contra un par conocido (ej. `#0F6E5D` vs `#ffffff`
  ≈ 5.8:1, debe pasar AA de 3:1) o un E2E real que ejercite el aviso.
- **`theme.js` es el chokepoint del frontend para "esta página debe
  comportarse distinto según el tenant"** (punto 374, 2026-10-06): ya se
  carga en las 6 páginas del portal de cliente (login/dashboard/tickets/
  csf/restablecer/mi-cuenta) y en `/admin`, vía `GET /api/tema/:slug`
  (público). Un override de página completa (ej. "portal desactivado")
  se agrega AHÍ, nunca repitiendo el chequeo en cada script de página —
  mismo principio que `requireUserAuth` del lado del backend. Al agregar
  un override así: (1) nunca aplicarlo a `/admin` aunque `theme.js`
  también corra ahí (ver `RUTAS_PORTAL_CLIENTE` vs
  `RUTAS_PAGINA_MULTITENANT`, listas separadas a propósito); (2) revisar
  si la página nueva ya estaba en la lista de detección de slug — `theme.js`
  tenía a `mi-cuenta.html` cargando el script pero faltaba en
  `RUTAS_PAGINA_MULTITENANT`, así que nunca pintaba tema ahí (gap
  preexistente, cerrado al agregar este override porque lo necesitaba
  directamente) — al tocar `theme.js`, verificar que la lista de rutas
  cubra TODAS las páginas que de verdad cargan el script, no solo las que
  "deberían".
- **Exponer un dato del tenant solo cuando de verdad hace falta, no
  siempre "por si acaso"** (mismo punto 374): `GET /api/tema/:slug` ya
  tenía el precedente de no exponer `contacto_email` en crudo (solo un
  booleano, `tieneAclaraciones`) — al necesitar el correo real para la
  página de portal desactivado, se agregó un campo NUEVO
  (`contactoEmailPortalApagado`) que solo trae el valor cuando
  `portalClientesHabilitado` es `false`; con el portal activo sigue
  `null`. Antes de ampliar un endpoint público existente para que
  devuelva un dato que antes ocultaba a propósito, preguntarse si el caso
  de uso nuevo requiere SIEMPRE ese dato o solo en un estado específico —
  condicionar la exposición en vez de aflojar el campo para todos los
  casos.
- Antes de dar por "no disponible" una skill/herramienta mencionada por
  el usuario: revisar el catálogo de skills activas, luego `D:\cc`,
  luego el repositorio oficial — nunca asumir su función.
- **Unicidad de `usuarios.email`: acotada a `perfil='cliente'`, nunca
  global** (punto 377, 2026-10-07, decisión explícita del usuario): dos
  cuentas `perfil='cliente'` NUNCA pueden compartir correo, pero una
  cuenta admin (`administrador`/`fiscal`/`ventas`/`inventario`) SÍ puede
  compartir correo con una cuenta cliente — el lado admin nunca usa
  correo para login (usa `rfc` como nombre de usuario,
  `backend/utils/auth.js:194`, ya acotado a esos 4 perfiles). Cualquier
  query nueva sobre `usuarios` que busque/valide por `email` debe decidir
  conscientemente su alcance: candado de duplicado (`PUT /api/mi-cuenta`),
  login del portal de clientes (`POST /api/auth/login`), desplegable de
  Ventas (`GET /api/admin/correos-registrados`) y el check de "cliente ya
  registrado" en `POST /api/admin/ordenes-compra` SIEMPRE llevan
  `AND perfil = 'cliente'` — omitirlo en login es especialmente grave: un
  correo compartido puede traer la fila ADMIN en vez de la CLIENTE (orden
  de MySQL no garantizado) y el cliente real recibe "contraseña
  incorrecta" con su contraseña correcta (bug real, reproducido y
  corregido en el punto 377). **Pendiente, fuera de alcance a propósito**:
  `POST /api/auth/recuperar` sigue sin este filtro (`LIMIT 1` liso) — con
  un correo compartido admin/cliente, el token de recuperación se genera
  para una sola de las 2 filas, no determinístico cuál; resolverlo
  requiere decidir cuál cuenta debe ganar o pedir que se especifique, no
  es un one-liner.
- **Tarjeta nueva en Configuraciones (`/admin`): 3 registros obligatorios
  en `frontend/admin.js`, no solo el HTML** (punto 378, 2026-10-08): el
  nav `.config-modal-nav-item[data-tarjeta="..."]` solo funciona si la
  tarjeta está en los 3 — `CONFIG_SECCIONES` (si falta, el clic en el nav
  no hace NADA: `seleccionarSeccionConfig()` retorna temprano, la tarjeta
  queda oculta para siempre aunque el HTML esté perfecto),
  `GRUPOS_CONFIG_NAV` (oculta el título del grupo si ninguna tarjeta hija
  es visible) y `tarjetasConfigPermitidas` por perfil en
  `RESTRICCIONES_PERFIL` (qué perfiles la ven). Bug real: se escribió el
  HTML completo de `facturacion-toggle-card` sin las 2 primeras entradas
  — el E2E nuevo lo atrapó (`toBeVisible()` fallando con "hidden"), no la
  inspección visual. **Además**: una tarjeta que es ELLA MISMA el
  interruptor de un flag (ej. "Habilitar Facturación") nunca debe tener
  entrada en `PLAN_GATE_TARJETA_CONFIG` con ese mismo flag — si
  `global-config-card` se oculta cuando `facturacionHabilitada` es falso,
  una tarjeta nueva que también dependiera de ese flag para su propia
  visibilidad se escondería a sí misma en cuanto el admin la apagara, sin
  forma de volver a encenderla desde la UI (mismo motivo por el que
  "Portal de clientes" vive en Mi Cuenta en vez de dentro de
  `global-config-card`, punto 375).
- **Vista nueva del sidebar de `/admin`: mismo patrón de 3 registros que
  las tarjetas de Configuraciones, pero en su propio sistema** (punto
  379, 2026-10-08): una vista nueva (botón del sidebar + contenedor
  `#vista-X`) necesita `mapaNavPorVista()` (dispatch de
  `cambiarVistaPrincipal`), `GRUPOS_SIDEBAR_NAV` (oculta el título del
  grupo si ninguna vista hija es visible) y `vistasPermitidas` por perfil
  en `RESTRICCIONES_PERFIL` — además de las 2 líneas en
  `cambiarVistaPrincipal()` (toggle de clase `is-active` + `hidden`) y el
  `if (vista === 'X') cargarX();` del loader. Es un sistema HERMANO del
  de tarjetas de Configuraciones (CONFIG_SECCIONES/GRUPOS_CONFIG_NAV/
  tarjetasConfigPermitidas), nunca el mismo — no confundir cuál checklist
  aplica según si lo nuevo es una vista del sidebar o una tarjeta dentro
  del modal de Configuraciones.
- **Pestaña nueva del modal de edición de `/control` (`cambiarTabEditar`)**:
  el array `TABS` en `frontend/control.js` es la única fuente de verdad —
  agregar el panel HTML sin sumar la clave ahí dejaría la pestaña
  seleccionable pero su panel nunca visible (mismo bug-shape que
  `CONFIG_SECCIONES`/`mapaNavPorVista` de `/admin`, punto 378-379, versión
  `/control`). Una pestaña que es INDEPENDIENTE del form general
  (`#control-form-editar`) — como "Identidad visual" y ahora "Suscripción"
  (punto 381) — necesita su PROPIO botón de guardar + su PROPIO
  `PUT`/endpoint, nunca agregarse al submit compartido: mezclar los dos
  patrones (campos que viajan en el submit general de "Guardar cambios" +
  campos que se guardan solos) en una misma pestaña confunde al operador
  sobre qué botón persiste qué.
- **`.algo[hidden]{display:none}` explícito es obligatorio en cualquier
  clase nueva con `display` distinto de `none`** (punto 379): el
  atributo HTML `hidden` se cancela si una regla de la hoja de estilo del
  AUTOR (no la del user-agent) le da `display` a esa clase con la MISMA
  especificidad — mismo principio ya aplicado en `admin.css` para
  `.admin-notif-dot`/`.admin-notif-empty`. Bug real atrapado antes de
  probar en vivo: `.portal-notif-wrap { display: inline-flex; }` sin su
  `[hidden]` explícito habría dejado la campana del portal de cliente
  SIEMPRE visible sin importar el atributo `hidden` en el DOM.
- **Un `style="display:none"` INLINE en el HTML le gana a CUALQUIER
  regla CSS de clase, sin importar especificidad — toggear una clase
  `.is-open{display:flex}` contra eso nunca abre nada** (punto 525,
  2026-11-26, `clarvo-Site/PlanPicker.astro`): el overlay nacía con
  `style="display:none;"` como baseline (mismo patrón usado en otros
  overlays del sitio, pensado para que no ocupe layout antes de
  hidratar JS) — el script sí corría bien (`classList.add("is-open")`
  se confirmó real con `evaluate_script`), pero el inline style, al
  vivir en el atributo `style` del elemento (la capa de mayor
  precedencia en CSS, por encima de cualquier selector por más
  específico que sea), nunca se dejaba pisar por la regla de la hoja de
  estilo — el modal quedaba invisible para siempre con
  `getComputedStyle(el).display === "none"` pese al `classList`
  correcto. Fix: cuando el estado base de visibilidad se fija con
  `style="display:none"` inline, el toggle de apertura/cierre debe
  tocar `el.style.display` DIRECTO (`"flex"`/`"none"`), nunca una clase
  CSS — o, alternativa, nunca usar `style=` inline para el estado base
  y dejar que una clase controle todo desde el inicio. Antes de dar un
  overlay/modal nuevo por "no abre" tras confirmar que el JS sí corrió
  (estado/clase cambiando bien), revisar si el elemento tiene un
  `style=` inline de por medio — es la explicación más probable, antes
  que sospechar del propio listener.
- **Carpeta `calidad/` (punto 414, 2026-10-23)**: los informes tipo
  SonarQube/auditoría (`eval.html`, `sonar.html`, `sonar_1.1.html`,
  `sonar_1.2.html`) viven ahí, no en la raíz — moverlos con `git mv` no
  rompe nada: ningún script los abre por ruta, solo se citan como texto
  en comentarios (`// Hallazgo M-XX (sonar.html)...`). Un informe nuevo
  de esta familia se crea directo dentro de `calidad/`, no en la raíz.
- **`uploads/` (carpeta raíz) era un bind mount vestigial, ya movido a
  `.trash/` (punto 414)**: desde el segmento 5 (MinIO), los 5 `multer(...)`
  de `backend/server.js` usan `memoryStorage` — `UPLOAD_DIR`/
  `TICKETS_UPLOAD_DIR`/`FACTURAS_UPLOAD_DIR` solo hacían `mkdirSync` al
  arrancar, ningún handler leía/escribía ahí. `docker-compose.yml` y
  `hostinger/docker-compose.prod.yml` **siguen** con el bind mount
  `./uploads:/app/uploads` y `UPLOAD_DIR=/app/uploads` sin tocar (fuera de
  alcance de este punto, no se editó infraestructura) — Docker recrea la
  carpeta vacía en el host si no existe, así que no rompe `docker compose
  up`, pero es config muerta que una sesión futura puede retirar con
  aprobación explícita. La carpeta `webp/` (punto 400, módulo de
  compresión aislado y nunca integrado a Clarvo) y un `test-results/`
  suelto en la raíz (artefacto de Playwright corrido desde el directorio
  equivocado, duplica `e2e/test-results/` que sí está en `.gitignore`)
  también se movieron a `.trash/` en el mismo punto.
- **El servicio de almacenamiento S3 en `docker-compose.yml` ya NO es
  MinIO — es Garage (punto 415, 2026-10-23)**: las 3 vías gratuitas de
  MinIO (quay.io, bitnami, binario directo de dl.min.io) cerraron el
  mismo día. `backend/utils/storage.js` no cambió — mismas variables
  `MINIO_*`, solo se agregó `MINIO_REGION=garage` (Garage SÍ valida
  región, a diferencia de MinIO). Garage no crea el bucket vía S3
  `CreateBucket` — lo hace el servicio one-shot `garage-init`
  (`docker/garage-init/`, solo REST contra el puerto admin 3903, nunca
  el binario/RPC) antes de que `backend` arranque. Solo se tocó
  `docker-compose.yml` (desarrollo local) — `hostinger/` sigue con su MinIO
  tal cual, fuera de alcance a propósito.
- **`control/server.js:iniciar()` tenía un bug de orden invisible hasta
  un wipe 100% de Docker (punto 415)**: `asegurarColumnasCicloVidaTenant()`
  corría ANTES que `asegurarTablasSucursales()`, pero la primera hace un
  `UPDATE` sobre `tenants.grupo_sucursal_id`, columna que crea la
  segunda. Todo ambiente existente ya tenía esa columna de una corrida
  anterior, así que ningún `docker compose up` normal lo disparaba —
  solo una base `control_tenants` 100% nueva lo expone. Ya corregido
  (orden invertido); si se agrega una función nueva a `ensureSchema.js`
  que dependa de una columna de OTRA función, verificar el orden real de
  llamadas en `iniciar()`, no asumir que "ya existe" porque siempre
  existió en los ambientes de prueba usados hasta ahora.
- **`mysql-control` no publica puerto al host** (a propósito, aislado en
  `fiscal-net`) — si `backend/scripts/provisionar-tenant.js` necesita
  correrse desde el host después de un wipe completo (el README todavía
  documenta la arquitectura vieja de una sola instancia compartida), usar
  un `docker-compose.override.yml` temporal con
  `ports: ["127.0.0.1:3307:3306"]` solo en `mysql-control`, correr el
  script con `DB_HOST=127.0.0.1 DB_PORT=3307`, y borrar el override +
  recrear `mysql-control` al terminar — nunca dejar ese puerto expuesto
  de forma permanente sin que el usuario lo pida explícito.
- **Correr un script de `backend/scripts/` contra producción real (Swarm):
  una red overlay NO es "attachable" por `docker run`** (punto 495,
  2026-11-12) — `docker run --network clarvo_fiscal-net ...` revienta con
  `PermissionDenied: network ... not manually attachable`. La única vía
  real es un **servicio Swarm efímero**: `docker service create --network
  clarvo_fiscal-net --restart-condition=none --mount
  type=bind,src=/opt/clarvo/backend/scripts,dst=/usr/src/app/scripts,readonly
  clrv-backend:latest node scripts/<script>.js --confirmar` (el mount
  SOLO de `scripts/` basta — el resto del código/`node_modules` ya vive en
  la imagen; `scripts/` se excluye vía `.dockerignore` a propósito). Leer
  con `docker service logs <nombre>`, limpiar con `docker service rm
  <nombre>` SIEMPRE al terminar (éxito o error) — nunca dejar el servicio
  efímero huérfano en `docker service ls`. La variable del password de
  MySQL en `/opt/clarvo/.env` es **`MYSQL_PASSWORD`**, nunca `DB_PASSWORD`
  (ese es el nombre que sí espera el código — `docker-stack.yml` hace el
  mapeo) — pasarle el nombre equivocado como env var del contenedor
  efímero da `Access denied ... (using password: NO)`, no un error de
  variable inexistente. Cualquier script de siembra/mantenimiento que
  escriba en la BD de UN tenant debe validar `DB_NAME` con prefijo
  `tenant_` antes de borrar nada (ver
  `sembrar-mas-computo.js:borrarDatosTransaccionales()`) — nunca confiar
  en que el env var de afuera esté bien apuntado.
- **Un plan del catálogo de `/control` puede diverger del default que
  `ensureSchema.js` siembra la primera vez** (punto 495) — ese INSERT solo
  corre si la tabla `planes` está vacía; un operador pudo editarlo después
  desde la UI de `/control` → Planes. Antes de asumir qué incluye un plan
  real (ej. para armar datos de demo o explicarle algo al usuario),
  consultar `SELECT * FROM control_tenants.planes WHERE id=<n>` en
  producción — nunca el `INSERT` default de `ensureSchema.js` como fuente
  de verdad. Caso real: CLARVO Crece en producción tiene
  `sucursales_habilitado=0` (el default dice 1) y
  `reportes_eliminados_habilitado`/`reportes_estado_tickets_habilitado=1`
  (el default dice 0) — exactamente al revés de lo que el código fuente
  sugiere.
- **Bloqueo por suscripción (punto 417): `adminPerfil === 'super'` NO es
  lo mismo que "el super admin real"** — `api_credencial`/`api_clave`
  (acceso tenant-scoped) también reciben `adminPerfil = 'super'`, pero
  SÍ deben bloquearse si la suscripción está vencida; solo
  `adminMecanismo === 'admin_users'` (el mismo mecanismo que usa
  `/control`) es el super admin real que nunca se bloquea. Filtrar por
  `adminPerfil` ahí habría dejado pasar cualquier credencial API de un
  tenant moroso. Ver `backend/utils/auth.js:finalizarAutenticacionAdmin`.
  Regla no-retroactiva: `suscripcion_estatus = NULL` ("sin configurar")
  nunca bloquea — todo tenant existente antes de este punto tiene ese
  valor, bloquear ahí habría apagado la administración de cada cliente
  activo el día del despliegue.
- **Un flag de tenant nuevo son 4 sitios, no 3 — el SELECT explícito de
  `tenantContext.js` es el que nadie recuerda** (punto 514, 2026-11-23,
  bug real encontrado probando en Docker, nunca por `node --check` ni
  Jest): agregar la columna a `COLUMNAS_NUEVAS`
  (`control/scripts/ensureSchema.js`) y exponerla en el objeto `req.tenant`
  de `tenantContext.js` NO basta — `resolverTenantPorSlug()` arma esa fila
  con una lista de columnas EXPLÍCITA en el propio `SELECT` (no
  `SELECT *`), y si el nombre no está ahí también, `tenant.<flag>` llega
  `undefined` para siempre sin importar lo que diga la BD — el candado
  `requiereFeature()` responde 404 aunque la columna esté en 1. Los mocks
  de Jest (que arman la fila completa a mano) nunca lo atrapan. Antes de
  dar por "ya conectado" un flag nuevo, grepear su nombre snake_case
  dentro de ese `SELECT` de `tenantContext.js` — y si el flag también debe
  poder asignarse/editarse desde `/control`, revisar además
  `control/utils/tenantEdicion.js` (tiene SU PROPIA copia del flag en 4
  lugares: base del tenant, base del plan, excepción explícita por
  tenant, y el `UPDATE tenants SET ...` con columna+placeholder+param —
  más `CAMPOS_GOBIERNO_AMPLIADO` si quieres que aparezca en el log de
  cambios). Y si el módulo tiene un botón de sidebar nuevo en `/admin`:
  el listener de clic (`els.btnVistaX.addEventListener('click', ...)`,
  alrededor de la línea 9690 de `admin.js`) es una QUINTA pieza aparte de
  `mapaNavPorVista`/`GRUPOS_SIDEBAR_NAV`/`RESTRICCIONES_PERFIL` — sin él,
  el botón se ve, se puede seleccionar por teclado/a11y, pero el clic no
  hace nada y no hay ningún error en consola.
- **Un flag de gobierno que pasa de "opt-in por plan" a "activo por
  default salvo excepción" necesita backfill de 2 CAPAS, nunca solo el
  catálogo** (punto 515, 2026-11-23): `UPDATE planes SET flag=1 WHERE ...`
  (capa 1, catálogo — rige asignaciones futuras) NO alcanza a ningún
  tenant YA aprovisionado, porque `resolverPlanYFunciones()`
  (`control/utils/tenantEdicion.js`) solo copia el valor del plan a
  `tenants.<flag>` al REASIGNAR/reaplicar un plan a mano, nunca solo.
  Falta la capa 2: `UPDATE tenants t JOIN planes p ON t.plan_id=p.id SET
  t.<flag>=p.<flag> WHERE t.<flag> <> p.<flag>` — sin ella, un tenant ya
  existente se queda con 404 pese a que su plan ya dice `1` en el
  catálogo (síntoma real reportado por el usuario: "que se vea en el
  sitio también"). Ambos UPDATE corren detrás de un sentinel de una sola
  vez en `ajustes_globales` (nunca incondicional, mismo criterio que
  cualquier backfill de `ensureSchema()`) — si el sentinel ya se marcó
  aplicado en una versión anterior del backfill (ej. se agregó la capa 2
  después de que la capa 1 ya corrió), subir el nombre de la clave
  (`_v1` → `_v2`), nunca reutilizar la misma — `control_app` no tiene
  `DELETE` para borrarla a mano. Si el backfill lee/escribe el sentinel
  en `ajustes_globales`, `asegurarTablaAjustesGlobales()` debe correr
  ANTES que la función que hace el backfill en `control/server.js:iniciar()`
  — verificar el orden real, no asumirlo.
- **IVA (16%) real sobre la facturación de Clarvo a sus tenants: faltaba
  por completo hasta el punto 516, 2026-11-23** — los 7 cobros reales de
  la suscripción (onboarding, reactivación, upscale, cambio de plan)
  cobraban el NETO de `planes.precio_mensual/anual` tal cual, sin ningún
  impuesto. Fix: un Stripe Tax Rate real (`stripe.taxRates.create`,
  16%, `inclusive:false`, `country:'MX'`), nunca un monto recalculado a
  mano — se crea una sola vez por modo (lazy) y se cachea en
  `ajustes_globales` con 2 claves separadas
  (`stripe_tax_rate_id_iva_prueba`/`_produccion`, mismo criterio que
  `stripe_webhook_secret_actual_prueba/_produccion` del punto 489: un
  Tax Rate de modo prueba NO es válido contra la cuenta live). Helper
  único `stripePagos.js:obtenerTaxRateIva(stripe)` + constante
  `PORCENTAJE_IVA_CLARVO`, reusados en los 7 sitios — nunca un `16`
  repetido a mano en otro archivo. Cualquier cobro NUEVO a la
  suscripción de un tenant (otro tipo de upscale, otro flujo de pago)
  debe pasar por este mismo helper, nunca cobrar `unit_amount` pelado.
- **`invoice.subtotal - invoice.total` para calcular un descuento se
  rompe en cuanto el invoice también tiene IVA** (punto 516): con IVA,
  `total` puede terminar MAYOR que `subtotal` (antes solo un cupón podía
  hacer que `total` fuera MENOR) — la resta se va a negativo y
  `Math.max(0, ...)` oculta un descuento real si lo hubiera. Fix en
  `facturacionClarvo.js`: comparar contra `invoice.total_excluding_tax`
  (campo real de Stripe: subtotal menos descuentos, SIN impuesto), nunca
  contra `invoice.total`. El IVA en sí se lee de `linea.taxes[].amount`
  (desglose real de Stripe por línea), nunca se prorratea a mano como sí
  se hace con descuento/comisión de Stripe (esos 2 sí son agregados a
  nivel invoice sin desglose por línea en la API, el IVA no). Cualquier
  cálculo futuro que reste `subtotal - total` de un invoice de Stripe
  para inferir "cuánto se descontó" debe verificar primero si ese
  invoice puede tener impuesto — si puede, usar `total_excluding_tax`.
- **Agregar un Tax Rate a un flujo de cobro solo afecta a los
  Subscription Items CREADOS o ACTUALIZADOS después de ese cambio —
  cualquier suscripción YA ACTIVA sigue renovando SIN el impuesto para
  siempre, Stripe no re-deriva el tax_rate de un item en cada
  renovación** (punto 516, 23 nov 2026, encontrado por el usuario con un
  recibo viejo real): el IVA del punto 516 solo se adjuntaba a un
  Subscription Item en el momento de un checkout nuevo/upscale nuevo/
  cambio de plan — un tenant con suscripción activa de ANTES de ese
  cambio de código iba a renovar sin IVA indefinidamente si nadie tocaba
  su item. Confirmado real con `stripe.invoices.createPreview({subscription})`
  (muestra la SIGUIENTE factura sin generarla) antes/después de
  `stripe.subscriptionItems.update(id, {tax_rates:[...]})` **sin**
  `price_data` — ese update NO dispara ninguna proración/cargo inmediato
  (confirmado: cero invoices nuevas), solo cambia el cálculo de la
  factura futura. Backfill real:
  `control/scripts/backfill-tax-rate-suscripciones.js` (dry-run por
  default, `--confirmar` para escribir, idempotente — recorre TODOS los
  `tenants.stripe_subscription_id`). **Regla general**: cualquier cambio
  futuro que agregue/modifique un Tax Rate, un precio ad-hoc, o
  cualquier otro atributo de facturación a un flujo de cobro, necesita
  preguntarse explícitamente "¿esto también debe aplicar a las
  suscripciones YA existentes?" — si sí, el fix del código nuevo
  NUNCA alcanza solo, hace falta un backfill real corrido una vez
  (mismo criterio que reinvocar `/internal/activar-tenant/:slug` tras un
  cambio de `ensureSchema()`) como paso obligatorio del deploy.
- **Insertar una columna nueva EN MEDIO de un `UPDATE ... SET` rompe
  cualquier test que indexe los parámetros por posición** (patrón ya
  usado en `tenantSuscripcion.js` antes del punto 417) — al agregar
  columnas a un `UPDATE` con tests que hacen
  `pool.query.mock.calls[1][1][N]`, agregarlas siempre al FINAL de la
  lista de columnas/params, nunca intercaladas, o hay que tocar cada
  test existente que referencia un índice.

- **`PUT /api/admin/usuarios/:id/password` ya NO pide la contraseña del
  operador** (punto 418, 2026-10-23 — reemplaza el Hallazgo M-09
  anterior): decisión explícita del usuario, confunde resetear la
  contraseña de OTRO usuario pidiendo la PROPIA. El control
  compensatorio es la bitácora de auditoría de `/api/admin`
  (`adminAuditoria.js`), sin cambios. `PUT /api/admin/mi-cuenta/password`
  (cambiar TU PROPIA contraseña) nunca tuvo este problema y sigue
  exigiendo la actual — no confundir ambas rutas al tocar password
  flows en el futuro.
- **"Cuenta raíz/maestra" (`usuarios.es_cuenta_raiz`, punto 418)**:
  única por tenant/sitio base, solo perfil `administrador` puede
  serlo, exclusiva (marcar una nueva desmarca la anterior en el mismo
  endpoint). Es quien ve "Datos de pago" en Mi Cuenta — `admin_users`
  (super real, sin fila en `usuarios`) también lo ve siempre, mismo
  criterio que su acceso total ya documentado. Backfill de la columna
  nueva es CONDICIONAL (solo al crear la columna, nunca en cada
  restart) — mismo gotcha de `ensureSchema()` ya documentado abajo para
  cualquier columna nueva que necesite un valor inicial no trivial.

- **Vista del SPA sin botón en el sidebar** (`#vista-metodo-pago`, punto
  418): no toda vista necesita entrada en `mapaNavPorVista`/
  `GRUPOS_SIDEBAR_NAV` (puntos 378-379) — si solo se entra desde un botón
  específico (ej. "Actualizar método de pago" en Mi Cuenta), basta con
  agregar su `els.vistaX.hidden = vista !== 'x';` dentro de
  `cambiarVistaPrincipal()` (sin togglear ningún botón de nav que no
  existe) y cablear el botón de origen para llamar
  `cambiarVistaPrincipal('x')` directamente.
- **Nunca inventar un monto en una pantalla de pago, ni siquiera en un
  mock** (punto 418, Deck A2): el precio mostrado en "Actualizar método
  de pago" viene de `control_tenants.planes.precio_mensual/anual` (dato
  real), expuesto en `GET /api/admin/mi-cuenta` como
  `empresa.suscripcion.precioMensual/precioAnual` — si el plan no tiene
  precio capturado, se muestra "Sin definir", nunca un número de
  relleno.

- **El "toast" ya NO es flotante** (punto 423, 2026-10-24): `showToast()`
  en `admin.js`/`control.js`/`login.js`/`portal.js`/`app.js` inserta el
  mismo nodo `#toast`/`#control-toast` dentro del contenido afectado
  (`contenedorAvisoActivo()`: modal abierto > vista activa > panel de
  auth > `<main>` > `body`) en vez de flotar fijo. Ningún call site de
  `showToast(mensaje, esError)` cambió — si se agrega un `.js` nuevo con
  su propio toast, replicar `contenedorAvisoActivo()` ahí (duplicar, no
  importar) en vez de volver a un `position:fixed`. Fase 2 pendiente
  (generalizar la palomita de éxito de "Registrar venta"/"Cobro CxC" a
  cada guardado del sitio) — el usuario todavía no elige entre las 6
  propuestas del segundo Artifact; no asumir que ya se hizo.
- **Consecuencia del punto anterior: `showToast()` ANTES de cerrar el
  modal lo oculta sin que nadie lo vea** (punto 434, 2026-10-27): como el
  toast nace DENTRO de `.modal-overlay:not([hidden]) .modal` cuando hay
  un modal abierto, el patrón `showToast(...); cerrarXModal();` inserta
  el toast como hijo del modal y lo oculta un instante después al
  ocultar ese mismo modal — el usuario ve el modal cerrarse sin ningún
  mensaje (bug real reportado por el usuario en Planes de `/control`,
  encontrado también en Super Admins, y en Tickets/Usuarios/Producto de
  `admin.js`, 8 sitios en total). Orden correcto: cerrar el modal
  PRIMERO, mostrar el toast DESPUÉS — con el modal ya oculto,
  `contenedorAvisoActivo()` cae a la vista activa detrás de él, que sigue
  visible. Si el mensaje del toast lee una variable que la propia función
  de cierre resetea (`editandoId`, `usuarioActual`, etc. — pasa en
  Planes y en "Cambiar contraseña"), capturar el mensaje en una constante
  ANTES de cerrar, no después. Cualquier flujo nuevo de
  guardar-y-cerrar-modal: grepear `showToast(` seguido de un cierre de
  modal antes de dar el orden por bueno.

- **Un bloqueo de plan/negocio nunca se pinta igual que un error de
  campo** (punto 424, 2026-10-25): `.field-error` (clase compartida de
  todo el sitio) es para "corrige este dato" — un `codigo` propio en la
  respuesta 400 (ej. `CUOTA_USUARIOS_EXCEDIDA`) que señala un límite de
  plan/suscripción se redibuja como banner independiente
  (`.field-error.aviso-cuota` en `admin.css`, mismo lenguaje que
  `.micuenta-banner-market`: `--color-warn`/`--color-warn-soft`, nunca
  `--color-error`) con CTA real, nunca texto plano en el mismo contenedor
  que un typo de RFC. Patrón: `mostrarAvisoCuotaUsuarios()` en
  `frontend/admin.js` (Crear/Editar usuario) — replicar la misma idea
  (detectar `data.codigo`, banner propio + CTA a la sección relevante de
  Mi Cuenta, foco automático vía `tabindex="-1"` + `.focus()`) para
  cualquier otro 400 futuro que sea un límite de plan y no un error de
  formulario.

- **Anti-enumeración de tenants: una sola excepción deliberada**
  (punto 422, 2026-10-24): `backend/utils/tenantContext.js` responde
  SIEMPRE el mismo 404 "Tenant no encontrado" para cualquier `estado !=
  'activo'` (incluido un slug que nunca existió) — salvo
  `estado === 'suspendido'`, que desde este punto devuelve 403
  `TENANT_SUSPENDIDO` con mensaje explícito (decisión consciente del
  usuario, acepta el leak de "este slug fue cliente real" porque
  `suspendido` **solo** lo pone `/control`, siempre por irregularidades
  — nunca un estado que el propio tenant pueda alcanzar). `baja` y
  `provisioning` siguen 100% detrás del 404 genérico — si se necesita
  distinguir OTRO estado en el futuro, es una decisión nueva, no asumir
  que "ya se abrió la puerta" a mostrar cualquier estado.

- **Stripe: los planes NUNCA viven como Product/Price en el catálogo de
  Stripe** (punto 425, 2026-10-26/27): cada Checkout Session
  (`control/utils/stripePagos.js:crearCheckoutSession`) arma el precio al
  vuelo con `price_data`/`product_data` inline, usando el precio real
  resuelto de `control_tenants.planes` (`resolverPlanPorClave()`) —
  Stripe genera un Product/Price efímero por sesión (puede aparecer
  listado en el Dashboard) pero NUNCA es la fuente de verdad ni algo
  reusable/editable ahí. Cambiar un precio en `/control` se refleja en el
  siguiente Checkout sin tocar Stripe. Excepción real: los **cupones**
  (`control/utils/stripeConfig.js`) sí son objetos reales de Stripe
  (`stripe.coupons.create()`/`stripe.promotionCodes.create()`) — por eso
  "Reporte de cupones" tiene que cruzar contra la API en vez de leer solo
  la BD local. No confundir ambos mecanismos al tocar código de pagos.
  **Segunda excepción real (punto 440)**: `stripe.subscriptionItems.create()`/
  `subscriptions.create()` (llamadas directas, fuera de un Checkout
  Session — usadas para upscale/subir de plan sobre una Subscription ya
  activa) NO soportan `product_data` inline, exigen un `product` ya
  existente — ver el gotcha dedicado más abajo. El Checkout Session del
  onboarding sigue 100% efímero como describe este punto, sin cambios.
- **CFDI real (facturas fiscales) se emiten a mano por el portal del
  SAT — por el NETO real que llega a la cuenta de Clarvo, nunca por lo
  que el cliente pagó ni por precio de catálogo** (punto 480, 2026-11-06,
  **reemplaza por completo** el criterio del punto 477, que ya usaba el
  invoice real de Stripe pero el BRUTO — `invoice.total` — sin restar la
  comisión real que Stripe retiene por procesar el cobro; y el del punto
  470 addendum, "precio de catálogo", bug real con cupón activo).
  Decisión explícita y reafirmada del usuario: "no se factura el monto
  que Stripe retiene, porque ese no llega a la cuenta de Clarvo".
  "Solicitar factura" recibe un `invoiceId` real y
  `montoRealInvoiceTenant(slug, invoiceId, db)`
  (`control/utils/facturacionClarvo.js`) regresa
  `bruto − descuento(cupón) − comisiónStripe` — nunca el bruto. La
  comisión real vive en `charge.balance_transaction.fee`/`.net`
  (`obtenerComisionStripe()`), solo resoluble para invoices YA pagadas.
  Sin comisión resoluble (edge case raro), se cae al bruto en vez de
  bloquear el CFDI. `invoiceId` nunca se confía a ciegas: verifica
  `invoice.customer === stripe_customer_id` del tenant (candado
  cross-tenant de siempre). El historial "Facturación de Clarvo" y el
  modal "Ver recibo" muestran AHORA 2 cifras a propósito —
  "Total cobrado (tu banco)" (bruto, lo que el cliente vio en su estado
  de cuenta) y "Total facturado (tu CFDI)" (neto, lo que de verdad
  respalda la factura) — fundirlas en una sola, como hacía el mockup
  original, haría que el recibo contradijera el estado de cuenta real
  del cliente.
- **Stripe rechaza expand anidado de más de 4 niveles** (punto 480,
  confirmado real: `"You cannot expand more than 4 levels of a
  property"` con
  `payments.data.payment.payment_intent.latest_charge.balance_transaction`
  de un solo jalón) — para llegar del Invoice a su comisión real
  (`balance_transaction.fee`/`.net`) hacen falta 2 llamadas encadenadas,
  nunca una: `stripe.invoices.retrieve(id, {expand:
  ['payments.data.payment.payment_intent']})` (4 niveles exactos) y
  luego `stripe.paymentIntents.retrieve(piId, {expand:
  ['latest_charge.balance_transaction']})` (2 niveles) sobre el
  `payment_intent` ya resuelto. Antes de escribir cualquier expand
  anidado nuevo de Stripe, contar los segmentos separados por `.` — 5 o
  más revienta en runtime, nunca en build/lint.
- **`payment_method_types` ya no se acepta al crear un Checkout Session**
  (confirmado real contra Stripe, 2026-10-26, ver `DOCS/confStripe.html`
  paso 5): Stripe gobierna 100% los métodos de pago habilitados desde el
  Dashboard (Settings → Payment methods) — pasar ese parámetro revienta
  con `StripeInvalidRequestError`. `control/utils/stripeConfig.js:
  metodosPagoInfo()` es deliberadamente solo texto + link al Dashboard,
  nunca un estado real controlable por API (sí añade `modo`
  prueba/producción y `webhookConfigurado`, ambos leídos de variables de
  entorno del propio proceso — gratis, reales, nunca inventados).
- **`stripe.promotionCodes.create()` ya no acepta `coupon: id` plano** —
  la forma real (confirmada leyendo
  `node_modules/stripe/cjs/resources/PromotionCodes.d.ts` de la versión
  instalada, nunca asumida de memoria/docs viejas) es anidada:
  `promotion: { type: 'coupon', coupon: id }`. Mismo criterio al LEER:
  `listarCodigosDescuento()` lee `p.promotion.coupon`, nunca `p.coupon`.
  Si la librería `stripe` se actualiza alguna vez, volver a verificar
  contra el `.d.ts` real antes de asumir que la forma sigue igual.
- **Sin `stripe listen` corriendo, el webhook de pago NUNCA llega en
  local** (punto 430, 2026-10-27): Stripe no puede alcanzar
  `localhost`/`127.0.0.1` desde sus servidores — un pago real completado
  en Checkout test se queda para siempre en `pago_estado='pendiente'`
  (confirmado real: el modal del sitio quedó en "Casi listo, falta
  confirmar tu pago" indefinidamente pese a que Stripe ya marcaba
  `payment_status:'paid'`). Esto NO es un bug del código — es que nadie
  reenvía el evento. Dos formas de probar el flujo completo en local:
  (1) correr `stripe listen --forward-to localhost:8088/api/control/webhooks/stripe`
  ANTES de pagar (recibe eventos nuevos en tiempo real); (2) si el pago ya
  se hizo sin listener activo, recuperar el evento real
  (`GET https://api.stripe.com/v1/events?type=checkout.session.completed`,
  buscar por el `cs_test_...` de la sesión) y reenviarlo firmado a mano
  con `stripe.webhooks.generateTestHeaderString({payload, secret})` +
  POST directo al puerto interno de `control` (4001, no el 8088 de
  nginx) en `/api/control/webhooks/stripe` — nunca fabricar el evento
  con `stripe trigger` genérico, usa datos reales de la sesión real.
  `stripe events resend <id>` (CLI) es la vía oficial si el CLI está
  instalado y logueado; el POST firmado a mano es el respaldo cuando no.
- **`127.0.0.1` y `localhost` son orígenes DISTINTOS para CORS/CSP,
  aunque sea la misma máquina** (punto 430, 2026-10-27): el sitio
  público en local a veces corre en una forma, a veces en la otra —
  mezclarlos entre `ONBOARDING_CORS_ORIGIN`/`PUBLIC_APP_BASE_URL`
  (`portalFac/.env`) y la URL real que el navegador usa rompe el
  onboarding con "No se pudo conectar" (sin ningún error de CORS visible
  en consola si el mismatch es solo de host, no de CSP). Estandarizado a
  `localhost` en los 3 lugares (los 2 de `portalFac/.env` +
  `clarvo-Site/.env`) — si se vuelve a tocar esta config, los 3 deben
  usar la MISMA forma, nunca mezclar.
- **El wizard de onboarding público: "Pagar" DEBE ser el último paso,
  nunca uno intermedio** (punto 430, 2026-10-27): el webhook de Stripe
  confirma el pago en 1-3 segundos — si quedan pasos de captura de datos
  DESPUÉS de pagar (como estaba antes: Pago era el paso 2 de 5),
  `convertirBorrador()` casi siempre falla por falta de datos cuando el
  webhook llega, Y el evento de Stripe queda marcado "ya procesado"
  ANTES de intentar la conversión — sin ningún reintento automático
  posible, ni siquiera reenviando el mismo evento a mano. Reproducido
  real 2 veces. El orden correcto, ya implementado
  (`clarvo-Site/OnboardingModal.tsx`): Plan → Empresa → Config →
  Credenciales → Pago (último) → Completado. Cualquier campo nuevo que
  el wizard necesite capturar debe ir ANTES del paso de pago, nunca
  después.
- **El resume-from-URL tras volver de Stripe NUNCA debe usar
  `obtenerBorrador()` para el caso de éxito** (punto 430, 2026-10-27):
  esa función exige `estado='activo'` en el servidor — en cuanto el
  webhook convierte el borrador (`estado='convertido'`), carrera real
  contra la misma carga de la página de éxito (~1-3s ambos), ese fetch
  da 404 y el visitante que SÍ pagó ve el sitio normal sin ningún
  mensaje. `estadoPago()`/`obtenerEstadoPago()` nunca exige ese estado
  (a propósito) — es la única fuente confiable para
  `paso==='completado'`. Si se agrega otro paso de retorno que dependa
  de leer el borrador YA convertido, usar `estadoPago()`, nunca
  `obtenerBorrador()`.
- **`stripe.subscriptionItems.create()`/`subscriptions.create()` NO
  aceptan `price_data.product_data` inline** (punto 440, 2026-10-28,
  confirmado real contra la API de prueba) — a diferencia de un Checkout
  Session (`line_items[].price_data.product_data`, que SÍ lo soporta y
  es como está hecho el plan del onboarding), estas 2 llamadas directas
  exigen un `product` ya existente (ID de un Product real). Patrón: crear
  el Product una sola vez (lazy, la primera vez que se necesita) y
  cachear su id — `funcionalidades_upscale.stripe_product_id` para
  upscale, `ajustes_globales` clave `stripe_product_id_plan` para cambios
  de plan — el PRECIO sigue siendo ad-hoc en cada operación, solo el
  contenedor se persiste, por requisito de la API, no por elección de
  diseño. Si se agrega un tercer caso que toque Subscription Items
  directamente (no vía Checkout), aplicar el mismo patrón desde el
  inicio — `product_data` ahí truena con
  `Received unknown parameter: ... [price_data][product_data]`.
- **Tercer caso confirmado, ya sin tocar Subscription Items a mano**
  (punto 462, 2026-10-30, "Extras" en el modal de upscale):
  `cobrarUpscaleRecurrenteViaSubscription()`/`obtenerOCrearProductoStripe()`
  (`control/utils/tenantUpscaleCompra.js`) nunca dependían de
  `RECURSOS[tipo]` (el mapa que sí exige 'disco'/'usuarios') — se
  reusaron tal cual pasándoles `tipo='extra'`, cero código de cobro
  duplicado. Al agregar un CUARTO tipo de upscale comprable en el
  futuro, reusar esas 2 funciones primero (son genéricas por diseño) en
  vez de escribir un tercer camino de cobro a Stripe desde cero.
- **`funcionalidades_upscale` con `recurso_tipo='ninguno'` (features
  binarias sin disco/usuarios asociado) existía en el catálogo de
  `/control` desde antes, pero el flujo de COMPRA completo (`backend/
  server.js` + `tenantUpscaleCompra.js`) solo aceptaba `tipo`
  'disco'/'usuarios' hasta el punto 462** — un extra creado en el
  catálogo no tenía ninguna forma de comprarse (mismo bug-shape que el
  punto 433, "un campo preparado pero nunca conectado"). Ahora tiene su
  propio flujo ("Extras", pestaña 4 del modal "Ampliar tu plan") —
  `exigirExtraNoActivo()` bloquea recompra de la misma feature (a
  diferencia de disco/usuarios, un extra es binario, no tiene cantidad
  variable). Antes de dar por "no implementada" una feature del catálogo
  de upscale, revisar si ya tiene flujo de compra real o solo existe en
  el CRUD de `/control`.
- **Una acción de retención/upsell nunca tiene sentido en la fila de un
  tenant que YA cancela, si esa acción no toca `cancel_at_period_end`**
  (punto 440, encontrado por el usuario revisando el reporte, no por mí):
  "Subir plan" en el reporte de cancelaciones cobraba una mejora real en
  Stripe sin reactivar nada — el tenant pagaba por algo que de todas
  formas se cancela en el corte. Vino de copiar el botón del mockup
  equivocado (D2 era para "tenants cerca de su límite", no para
  cancelaciones). Reemplazado por "Enviar propuesta de retención"
  (correo manual, visible solo si `suscripcion_descuento_retencion_usado=0`).
  Antes de poner un botón de upsell en una fila de "ya se fue", preguntar
  primero si esa acción de verdad revierte la salida — si no, no
  pertenece ahí.
- **`invoice.subscription` ya NO existe en la versión de API de Stripe
  que trae el SDK instalado — CRÍTICO, bug real encontrado hasta probar
  una renovación de verdad (punto 440, addendum 2)**: el id de la
  Subscription de una Invoice vive ahora en
  `invoice.parent.subscription_details.subscription`. El webhook
  `invoice.payment_succeeded` leía el campo viejo, resolvía `undefined`,
  no encontraba el tenant y retornaba SIN actualizar nada —
  **respondiendo 200 igual, sin ningún error**. En producción esto
  habría significado: Stripe cobra bien cada corte, pero
  `suscripcion_expira_en` se queda congelada para siempre en la fecha
  del primer cobro, en completo silencio. Fix:
  `webhooksSuscripcion.js:resolverSubscriptionIdDeInvoice()` lee el
  campo nuevo primero, cae al viejo como fallback. `lines[0].period`
  SÍ sigue en su lugar de siempre (no se movió) — solo `subscription` se
  reestructuró. Si se lee cualquier otro campo "de nivel superior" de
  un objeto Invoice en código nuevo, verificar primero contra un objeto
  real (`stripe.invoices.retrieve()`) si también migró a vivir bajo
  `invoice.parent.*` — no asumir que la forma de hace unos puntos sigue
  igual. Solo se detectó probando una renovación real completa (Test
  Clock avanzado + webhook real entregado) — ni `node --check` ni mocks
  lo hubieran atrapado nunca.
- **Nunca cobrar en Stripe antes de correr la validación local que podría
  rechazar el cambio** (punto 440): un flujo que (a) cobra una proración
  real y (b) después aplica el cambio en la BD local con su propia
  validación, puede cobrar dinero real por un cambio que la validación
  rechaza después — bug real encontrado subiendo de plan (D1): el cargo
  a Stripe pasaba ANTES de que `tenantEdicion.js:resolverPlanYFunciones`
  revisara el tope de disco por tenant, así que un rechazo dejaba al
  tenant cobrado sin el plan nuevo. Fix: correr (duplicada a propósito,
  nunca tocar la función compartida con `/control`) la misma validación
  ANTES de tocar Stripe. Antes de escribir cualquier flujo nuevo que
  cobre y después aplique un cambio con su propia validación interna,
  invertir el orden: validar primero, cobrar después.
- **`tenantEdicion.js:actualizarDatosTenant` fija `disco_cuota_mb`/
  `max_usuarios` al valor BASE del plan nuevo al reasignar plan — pisa
  cualquier upscale que el tenant ya hubiera comprado y pagado por
  separado** (punto 440, bug preexistente desde que existe el upscale de
  disco, punto 433 — nunca antes expuesto porque nadie había comprado un
  upscale Y cambiado de plan en la misma sesión hasta que D1 lo hizo
  posible desde Mi Cuenta). Afecta TAMBIÉN el camino manual de `/control`
  → "Editar empresa" → cambiar plan, no solo D1 — **sigue sin corregirse
  ahí**, fuera de alcance a propósito (cambiar una función tan compartida
  necesita aprobación explícita). El fix en D1
  (`control/utils/upgradePlan.js:confirmarSubirPlan`) re-suma
  `disco_upscale_mb`/`usuarios_upscale` DESPUÉS de llamar a
  `actualizarDatosTenant()`, nunca antes. Si se toca el flujo de
  `/control` para esto en el futuro, replicar el mismo re-sumado ahí.
- **Cupones de este catálogo: `duration` SIEMPRE `'once'`, decisión de
  producto, no limitación técnica de Stripe** (punto 477, 2026-11-06):
  `crearCodigoDescuento()` (`control/utils/stripeConfig.js`) rechaza
  cualquier `duracion !== 'once'` — el formulario de `/control` (Descuentos)
  ya ni siquiera muestra el selector "Duración"/"Número de meses" que
  antes permitía `'repeating'`/`'forever'`. Razón: un descuento "solo al
  primer cobro" se resuelve solo (la invoice del mes siguiente de la
  misma Subscription ya no trae el cupón, Stripe lo maneja internamente)
  sin que el código de la app tenga que decidir nada sobre "cada
  cuánto". Si se necesita alguna vez un descuento repetido/permanente,
  es una decisión de producto nueva que requiere aprobación explícita —
  no asumir que basta reabrir el selector viejo.
- **Un Promotion Code de Stripe nunca "desaparece" al eliminar su
  Coupon** (punto 427, 2026-10-27): `stripe.coupons.del()` invalida el
  código para siempre, pero `stripe.promotionCodes.list()` lo sigue
  devolviendo indefinidamente con `coupon.deleted===true` y sus demás
  campos (`percent_off`/`amount_off`/etc.) en `null` — confirmado real
  al probar, se veía como una fila fantasma "$0" en la tabla de
  `/control`. `listarCodigosDescuento()`
  (`control/utils/stripeConfig.js`) filtra `coupon.deleted` antes de
  mapear — cualquier código nuevo que lea esta lista debe mantener ese
  filtro, no asumir que "eliminado" significa "ya no aparece en
  `.list()`".
- **"Editar" un cupón de Stripe = archivar el viejo y crear uno nuevo,
  nunca una edición in-place** (punto 427): ni `Coupons.update()`
  (solo metadata) ni `PromotionCodes.update()` (solo
  `active`/`metadata`/`restrictions`) permiten tocar
  valor/código/vigencia — confirmado en el `.d.ts` real. El patrón
  implementado (`reemplazarCodigoDescuento()`) archiva el código viejo
  **antes** de crear el nuevo, nunca después — Stripe exige que el
  texto del código sea único solo entre códigos ACTIVOS, así que
  reutilizar el mismo código (el caso típico al editar) chocaría si el
  nuevo se creara primero. Si crear el nuevo falla, reintentar
  reactivar el viejo (no dejar al operador sin ningún código vigente).
  Replicar este orden (archivar→crear, nunca crear→archivar) en
  cualquier flujo futuro de "reemplazar" un objeto de Stripe con
  restricción de unicidad.
- **`<a class="btn ...">` no se ve como botón solo con las clases —
  falta un reset** (punto 426, 2026-10-27): `.btn`/`.btn-secondary` en
  `style.css` nunca definieron `text-decoration` ni `display` propio, así
  que un `<a>` con esas clases conserva el subrayado azul de fábrica del
  navegador (bug real encontrado en "Abrir Dashboard de Stripe", se veía
  como texto plano pese a llevar `btn btn-secondary`). Fix aplicado como
  regla global (`a.btn { text-decoration:none; display:inline-flex;
  align-items:center; justify-content:center; gap:8px; }`, cerca de
  `.btn-secondary:hover` en `style.css`) — cubre las 3 apps, no solo el
  sitio donde se encontró. Si se agrega un `<a>` nuevo con clases `.btn*`
  en cualquier app, ya no hace falta convertirlo a `<button>` para que se
  vea bien — pero si la acción no navega a otra URL (ej. abre algo con
  JS), seguir prefiriendo `<button>` real, no `<a href="#">`.
- **Accesos → Garage (S3), no MinIO** (punto 426, 2026-10-27): el bloc de
  notas de credenciales en `/control` (`frontend/control.html`,
  `control/utils/accesoMinio.js`) seguía 100% rotulado "MinIO" pese al
  reemplazo por Garage del punto 415 — ya corregido a "Garage (S3)" /
  "Access Key ID" / "Secret Access Key" / "Abrir endpoint" (Garage no
  trae panel web propio, a diferencia de MinIO con su consola en el
  puerto 9001). Cambio **solo de rótulos visibles** — IDs del DOM
  (`accesos-minio-*`) y claves de `ajustes_globales`
  (`minio_url`/`minio_usuario`/`minio_password_cifrado`/`minio_notas`)
  se conservan tal cual a propósito, cero migración de esquema. Si se
  toca este archivo otra vez, no renombrar esas claves internas sin
  decisión explícita — son invisibles para el operador.
- **Un "Eliminar" definitivo en `control/` casi nunca puede ser un
  `DELETE` físico real** (punto 432, 2026-10-27): `control_app` (la
  credencial de BD de `control/`) no tiene privilegio `DELETE` ni
  `REFERENCES` — a propósito, hardening del segmento 9b, confirmado en
  `control/scripts/ensureSchema.js:268-272` (mismo motivo documentado ya
  para `grupos_sucursal`/`orden_productos`/`api_credenciales`). Antes de
  implementar un botón "Eliminar" nuevo en cualquier tabla de
  `control_tenants`, grepear ese comentario primero — si aplica, la
  única vía sin ampliar privilegios de MySQL (cambio de seguridad, pide
  confirmación explícita del usuario, no se asume) es un SEGUNDO
  soft-delete propio de esa tabla (columna `eliminado_en DATETIME NULL`,
  independiente de `activo`) que la deje invisible PARA SIEMPRE en todas
  las vistas, incluida cualquier "incluir archivados". Patrón real
  aplicado en `planes.js:eliminarPlan()`: 2 candados en orden (1) debe
  estar ya archivado (`activo=0`) — mismo criterio de fricción
  intencional que `stripeConfig.js:eliminarCodigoDescuento()` (Eliminar
  nunca convive con Archivar en la misma fila, solo con Reactivar); (2)
  `total_tenants === 0`, bloqueando con `codigo:'tiene_empresas'` →
  **409** (no 400 genérico) para que el frontend distinga ese caso de un
  error de validación.
- **Capacidad real de Garage: correcta, pero en este entorno (Docker
  Desktop + WSL2 en Windows) NO coincide con el disco real de Windows —
  no es un bug, es la VM** (punto 433, addendum, 2026-10-27): el admin
  API de Garage (`dataPartition.total`/`available`) reporta las
  estadísticas REALES del filesystem ext4 dentro de la VM de WSL2
  (`docker-desktop`), que vive en un disco virtual (vhdx) separado —
  confirmado real: ese vhdx pesaba 38.1 GB en disco (sparse, poco
  usado), pero el ext4 que Garage ve adentro reporta ~1007 GB
  total/~945 GB libres, mientras los discos C:/D: de Windows tenían
  36.9/43.8 GB libres reales. **La lectura de Garage es honesta sobre SU
  PROPIO filesystem** — el desfase es 100% la capa de virtualización de
  Docker Desktop en Windows, no un error de cálculo. En producción (VPS
  Linux real, sin WSL2 de por medio) este mismo mecanismo SÍ refleja el
  disco físico real del servidor — no hay nada que corregir ahí. Si una
  sesión futura ve "el disponible no cuadra" en un entorno Windows de
  desarrollo, esto es la explicación antes de asumir que el código está
  mal — sí revisar primero que la fórmula use el dato real de Garage y
  no una resta contra lo "comprometido" (ese SÍ fue un bug real, ya
  corregido, ver el punto completo). **Superado por el addendum 2 de
  abajo**: el usuario pidió (con razón) el número del disco real del
  host, no el de la VM de Garage — ya implementado.
- **Capacidad total de disco: fuente primaria es el HOST real, no
  Garage** (punto 433, addendum 2, 2026-10-27, reemplaza el criterio del
  punto anterior): `control/utils/hostDiscoCapacidad.js` lee
  `fs.statfsSync('/hostdisk')` contra un bind mount de solo lectura de
  una carpeta VACÍA (`C:/ProgramData/clarvo-disk-probe` por defecto,
  `HOST_DISK_PROBE_PATH` configurable — ver `docker-compose.yml`,
  servicio `control`) — `statfsSync` reporta el filesystem COMPLETO
  donde vive esa carpeta, nunca su contenido, así que el mount no expone
  ningún archivo real del host. Verificado real contra
  `Get-PSDrive`/`docker run` antes de implementar: coincide exacto con
  el disco de Windows. `discoCapacidad.js:resolverCapacidadTotal()`
  prueba host → Garage (fallback) → caché, en ese orden —
  `resumen.capacidadFuente` ahora es `'host'|'garage'|'cache'|'sin_datos'`.
  **Si se agrega una tercera fuente a un campo que ya tenía un check
  `fuente === 'garage'` en algún lado, revisar TODOS los sitios con ese
  mismo check** — el bug real de este addendum fue exactamente eso: el
  cálculo de `disponibleMb` seguía comparando solo contra `'garage'`,
  así que con `fuente === 'host'` caía al número por promesas equivocado
  otra vez (mismo bug-shape que el addendum 1, en la rama nueva).
- **Primera llamada interna en sentido backend→control** (punto 433,
  2026-10-27): hasta entonces TODAS las llamadas `/internal/*` entre los
  2 servicios eran control→backend (`notificarBackend.js`:
  `notificarInvalidacionCache`/`activarTenantFisico`/`enviarCorreoBase`).
  La compra de upscale desde Mi Cuenta necesitó el sentido contrario (el
  admin del tenant está autenticado en `backend`, pero el catálogo/
  Stripe/`disco_cuota_mb` viven en `control`) — mismo mecanismo exacto
  (`INTERNAL_CACHE_SECRET` compartido, `secretoInternoValido()`
  duplicado en los 2 `server.js`, nunca importado entre servicios), solo
  invertido. Si se necesita otra llamada backend→control en el futuro,
  replicar este patrón (`CONTROL_INTERNAL_URL` en `docker-compose.yml`,
  default `http://control:4001`) en vez de inventar uno nuevo.
- **`control/` nunca mueve bytes de archivo directo — ni siquiera cuando
  el operador sube el archivo ahí mismo** (punto 470, 2026-11-05,
  "Gestión de facturas" — Control sube el ZIP de una factura real):
  `control/` no tiene cliente S3/Garage propio (confirmado,
  `grep -rn multer control/` y `grep -rn S3Client control/` dan cero) —
  construir uno nuevo solo para un caso habría duplicado toda la capa de
  storage que `backend/` ya tiene. Patrón real: el archivo llega a
  Control como base64 en el body JSON (límite ya en 30mb en ambos
  `server.js`, de sobra para un PDF/ZIP típico) y Control lo reenvía de
  inmediato a una ruta interna NUEVA de backend (dueño real de Garage) —
  mismo patrón exacto que `/internal/marca-logo/:slug` (sin `req.tenant`,
  el slug viaja en la URL, solo storage, sin tocar ninguna BD de
  tenant). Si se necesita un tercer caso de "Control maneja un archivo"
  en el futuro, replicar este relay-por-base64-vía-backend antes de
  considerar darle credenciales S3 propias a Control — mismo criterio de
  "nunca ampliar privilegios sin decisión explícita" que ya aplica a
  `control_app` en MySQL.
- **Una app nueva montada bajo un prefijo de ruta (ej. `/kerberos`) con
  redirect bare→con-diagonal necesita 2 reglas de nginx en el HOST, no
  1** (punto 473, 2026-11-05): `location = /prefijo` (exacta) cubre la
  primera petición, pero si la app redirige a `/prefijo/` (con diagonal,
  patrón normal de cualquier Express `app.use('/prefijo', estático)`),
  esa SEGUNDA petición no coincide ni con esa regla exacta ni con el
  regex de tenant-slug ya existente (`^/(?<tenant_slug>...)/.+$`, exige
  1+ caracteres DESPUÉS de la segunda barra — "/prefijo/" a secas no
  tiene nada ahí) y cae en el catch-all genérico (confirmado real:
  terminaba sirviendo el 404 de Astro del sitio de marketing). Agregar
  siempre las 2 formas (`location = /prefijo` y
  `location ^~ /prefijo/`), nunca asumir que la exacta cubre también el
  caso con diagonal.
- **Express sin "strict routing" (el default) matchea TANTO `/x` como
  `/x/` con la misma ruta `app.get('/x', ...)`** (punto 473): un handler
  que redirige la versión sin diagonal a la versión CON diagonal
  (`res.redirect(301, '/x/')`) se dispara también para la petición que
  YA trae la diagonal si no se filtra explícitamente — loop infinito,
  reproducido real. Fix: comparar `req.path === '/x'` (el valor exacto
  sin diagonal) dentro del handler antes de redirigir, `next()` en
  cualquier otro caso — nunca asumir que una sola ruta Express cubre la
  distinción bare/con-diagonal por sí sola.
- **El grupo dueño de `/var/run/docker.sock` NO es el mismo en Docker
  Desktop (Windows/Mac) que en un Linux real** (punto 473, addendum):
  Docker Desktop monta el socket como grupo "root" (GID 0) visto desde
  dentro del contenedor; un Linux real (cualquier VPS de producción) usa
  `root:docker`, típicamente GID **999** — un grupo totalmente distinto.
  Una imagen que solo agrega su usuario no-root a `root(0)` (probado y
  funcionando en Docker Desktop) truena con `EACCES` en producción, sin
  ningún error al hacer build — solo se ve en los logs del contenedor ya
  corriendo (`docker logs`, spam de `EACCES /var/run/docker.sock`).
  Patrón correcto (`kerberos/Dockerfile`): `ARG DOCKER_GID` (default
  999) + agregar el usuario a un grupo adicional con ese GID (reusar uno
  existente si ya hay uno con ese GID, el nombre no importa, solo el
  número), SIN quitar la membresía a root(0) que ya cubre Docker
  Desktop. Antes de dar por buena cualquier imagen que monte el socket
  de Docker, verificar `ls -la /var/run/docker.sock` en el host REAL de
  destino — nunca asumir que "ya funcionaba en local" es evidencia
  suficiente cuando local es Docker Desktop y destino es Linux real.
- **Bind-montar un archivo que no existe todavía en el host crea un
  DIRECTORIO vacío en su lugar — monta siempre el directorio contenedor,
  nunca el archivo suelto** (punto 479, 6 nov 2026): al exponerle a
  Kerberos el log de limpieza de Docker (`clarvo-limpieza/limpieza.jsonl`,
  solo lectura, mismo criterio que el socket de Docker), la tentación es
  montar `host/limpieza.jsonl:contenedor/limpieza.jsonl:ro` directo — si
  ese `.jsonl` no existe en el host en el momento del primer `docker
  stack deploy`/`compose up` (ej. servidor nuevo, o el script que lo
  escribe nunca corrió todavía), Docker crea silenciosamente un
  DIRECTORIO vacío con ese nombre en el host, y el archivo real que el
  script escriba después queda tapado/ignorado dentro de ese directorio
  fantasma — sin ningún error visible. Patrón correcto: montar el
  DIRECTORIO completo que contiene el archivo
  (`/var/log/clarvo-limpieza:/var/log/clarvo-limpieza:ro`), nunca el
  archivo individual — un directorio bind-montado si no existe en el host
  se crea bien solo, sin la trampa de arriba. Mismo criterio aplica a
  cualquier archivo nuevo que un proceso vaya a escribir DESPUÉS de que
  el contenedor que lo lee ya esté corriendo.
- **Un campo "preparado pero nunca conectado" puede llevar meses en el
  código sin que nadie lo note** (punto 433): `inventarioImagen.js:guardarImagenProducto()`
  ya regresaba `pesoBytes` desde antes de este punto — ningún call site
  lo usaba. Al construir el uso incremental de disco (punto 433), ese
  campo ya estaba listo para conectarse, cero cambio de firma necesario.
  Antes de agregar un campo "para después" a un valor de retorno, dejar
  un comentario corto explicando para qué es — si no, una sesión futura
  tiene que adivinar o re-derivarlo desde cero (en este caso se dedujo
  bien, pero no siempre es tan obvio).
- **Uso de disco incremental (punto 433): solo SUMA, nunca resta** —
  `backend/utils/discoUso.js:ajustarUsoDisco()` se conectó en los 3
  puntos ya gateados por cuota (punto 347: foto de ticket, CSF, imagen
  de producto) pero SOLO en el camino de subida nueva. Reemplazar o
  borrar una imagen de producto no resta el tamaño del archivo viejo —
  no hay ninguna columna que guarde cuánto pesaba un archivo ya subido
  para poder restarlo después. El caché (`disco_bytes_usados_cache`)
  puede ir quedando por encima del uso real con el tiempo; el botón
  "Recalcular" de /control (que antes era la ÚNICA fuente del dato)
  ahora es la reconciliación periódica que lo corrige — sigue siendo
  necesario, no quedó obsoleto. Si una sesión futura necesita exactitud
  real en cada operación, el camino es un `HeadObjectCommand` contra la
  key vieja antes de sobrescribirla (no implementado a propósito, para
  no completar algo sin aprobación explícita del costo que agrega).
- **`funcionalidades_upscale` (catálogo de /control → "Upscale y
  Stripe") existía desde antes, sin conectar a ningún tenant — primer
  uso real en el punto 433**: antes de construir una pantalla nueva para
  "vender algo encima del plan base", revisar si esta tabla/UI ya cubre
  el caso (CRUD completo: nombre, tipo_cobro recurrente/único, precios).
  El patrón para conectarla a un efecto real del sistema es agregar UNA
  columna nullable con ese efecto (ej. `disco_mb`, punto 433) — nunca
  construir un catálogo paralelo. La asignación real a un tenant
  específico (cuál funcionalidad, cuánto, cobrado cómo) es una tabla
  aparte (`tenant_upscales_activos`), el catálogo nunca sabe quién lo
  compró.
- **Agregar hijos (ícono/texto) dentro de un `.campo-ayuda`/botón con
  delegación por `classList.contains` exacto rompe el clic en silencio**
  (punto 438, 2026-10-28): 3 listeners en `admin.js` (modal de ayuda de
  inventario) hacían `e.target.classList.contains('campo-ayuda')` — al
  meter un `<svg>` + texto "Ayuda" DENTRO del botón (rediseño del
  componente), un clic sobre esos hijos vuelve `e.target` el hijo, nunca
  el botón, y el check exacto deja de matchear. Mismo bug-shape que el
  toast del punto 434 (ahí era orden de cierre, aquí es contenido
  anidado) — siempre `.closest('.campo-ayuda')`, nunca `e.target`
  directo, en cualquier delegación sobre un elemento que pueda ganar
  hijos después. `theme.js` es el único script que se carga en las 6
  páginas con `.campo-ayuda` sin excepción — comportamiento de UI global
  no ligado a tenant se agrupa ahí en vez de duplicarlo 5 veces (ver
  bloque de descubribilidad del halo, mismo punto). **Nota de
  verificación**: el clic sintético de la extensión de Chrome en esta
  sesión no disparó ningún evento observable por `document` en fase de
  captura (ni por coordenadas ni por referencia) — confirmado que es
  limitación de la herramienta, no del código, disparando el mismo
  evento a mano con `dispatchEvent(new PointerEvent('pointerdown'))`
  (funcionó al instante) y con `.focus()` programático (equivalente a
  Tab real, también funcionó). Si una sesión futura ve un clic que "no
  hace nada" solo en pruebas automatizadas de Chrome, probar primero con
  `dispatchEvent` manual antes de asumir que el código está roto.
- **`setInterval` de polling corto (≤5s) NUNCA debe compartir rate
  limiter con tráfico de escritura/uso general** (punto 441,
  2026-10-29): bug real en vivo — `GET estado-pago` (onboarding, 5s)
  compartía `onboardingPublicLimiter` (40/15min) con las rutas de
  escritura del wizard, lo topaba a los ~3 min, el 429 quedaba
  silencioso en el frontend (`catch` sin mostrar error, pensado para
  fallos de red transitorios) — la UI se congelaba para siempre sin
  avisar nada, aunque el backend ya tuviera todo confirmado. Mismo
  bug-shape encontrado en `admin.js:pollImportacionEjecucion` (2s,
  compartía `adminApiLimiter` 600/15min con TODO lo demás del admin).
  Fix: limiter propio y holgado por cada ruta de polling
  (`onboardingEstadoPagoLimiter` 300/15min, `importPollingLimiter`
  1200/15min), calculado contra intervalo × duración máxima esperada de
  espera. Cualquier endpoint nuevo pensado para `setInterval` corto:
  nunca reusar un limiter de escritura, calcular el suyo propio desde
  el día uno.
- **SMTP default de plataforma (punto 443, 2026-10-29)**: todo
  tenant/sitio base sin su propia conexión SMTP completa ya cae en el
  default configurado en `/control` → Accesos → SMTP, en vez de fallar
  al enviar correos. Cadena real: `control/utils/accesoSmtp.js`
  (storage + AES-256-GCM, igual que MinIO) → `POST /internal/smtp-default`
  (nuevo, mismo secreto `X-Internal-Secret` que el resto de `/internal/*`)
  → `backend/utils/smtpDefault.js` (cacheado 45s, mismo patrón que
  `ajustesGlobales.js`) → `backend/utils/email.js:resolverConfigConexion()`
  (nunca mezcla host propio con password default: o el juego completo es
  propio, o el juego completo es el default). `configSmtpParaMostrar()`
  ahora es **async** (antes síncrona) y expone `usandoDefault` — cualquier
  caller nuevo debe `await`. En `/admin`, `usandoDefault=true` oculta el
  header+body de la sección "conexion" del acordeón SMTP
  (`#smtp-acc-header-conexion`/`#smtp-acc-body-conexion`, IDs nuevos) y
  muestra `#smtp-default-banner` (verde, "Correo electrónico ya
  configurado" + link "Usar mi propio correo en su lugar", solo revela el
  formulario localmente, no guarda nada todavía). Con conexión propia
  guardada (`configurado=true`), aparece `#smtp-revertir-franja` →
  `POST /api/admin/config/smtp/revertir` (nuevo, llama a
  `limpiarConexionSmtp()`) borra host/usuario/password propios y regresa a
  `usandoDefault=true`. "Correo de quien va a facturar" y "Plantillas de
  correo" **nunca** se ocultan — son independientes de la conexión SMTP,
  a propósito fuera del acordeón que se oculta. **`CONTROL_VAULT_KEY`
  estaba vacía en `.env`** desde que existe (ningún "Accesos" —ni MinIO ni
  SMTP— pudo cifrar/descifrar nada hasta ahora) — se generó y sembró en
  esta sesión; si otra sesión ve `"CONTROL_VAULT_KEY no está configurada"`
  en un entorno nuevo, generar con
  `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`
  y `up -d --force-recreate control` (nunca `restart`, no relee `.env`).
  `/control` → Accesos → SMTP ahora replica la MISMA richness visual que
  `/admin` (acordeón, 3 subsecciones con puntos de color, franja
  "Verificar conexión ahora" con timestamp) reusando las clases
  `.smtp-*` de `admin.css` (control.html ya enlaza `admin.css`, cero CSS
  duplicado) — la única pieza NO replicada a propósito es la guía
  "¿Cómo configuro Gmail paso a paso?" colapsable (vive como un array de
  datos grande en `admin.js`, de poco valor para el operador de
  `/control`, que no es quien configura su propio Gmail).
- **Ocultar la SECCIÓN completa de un grupo de pestañas por plan no es lo
  mismo que filtrar CADA pestaña por su propio flag** (punto 444,
  2026-10-29): `reportesPlanVisible()` en `frontend/admin.js` solo decide
  si el bloque "Reportes" del sidebar se oculta entero (las 5 flags en
  0) — un plan con solo 1 de 5 flags activo (ej. Solicita, solo
  `reportesEstadoTicketsHabilitado`) mostraba igual las 5 pestañas, el
  backend ya las rechazaba con 404 (`requiereFeature()` bien gateado en
  las 5 rutas) pero la UI ofrecía 4 controles muertos — mismo bug-shape
  que "backend-only no es suficiente" ya documentado arriba para
  cualquier módulo, aplicado aquí a pestañas DENTRO de un módulo ya
  visible, no solo al módulo completo. Patrón correcto, ya aplicado
  (`PESTANAS_REPORTES` con propiedad `flag` por entrada +
  `pestanaReportesVisible(clave)` que combina perfil Y plan +
  `primeraPestanaReportesVisible()` para nunca aterrizar en una pestaña
  que el plan no incluye): si un módulo futuro tiene sub-pestañas con
  flags de plan INDEPENDIENTES entre sí (no todo-o-nada), replicar este
  patrón desde el día uno — nunca asumir que ocultar el contenedor basta.
  Validado real con 3 tenants (1/5, 5/5 y 3/5 flags, este último con un
  subconjunto que NO arranca en la primera pestaña declarada, para
  probar que el fallback de pestaña default también elige bien).
- **Un switch "autoservicio por tenant" (`inventario_activo` y
  cualquier futuro equivalente) nunca debe defaultear apagado si el
  PLAN ya lo paga** (punto 446, 2026-10-29, pedido explícito del
  usuario): `backend/utils/inventarioConfig.js` tenía
  `inventario_activo` con default fijo `'0'` — un tenant con plan
  Domina/Crece/Controla (que SÍ incluye Inventarios) seguía sin poder
  usar el módulo hasta que un admin entraba a Configuraciones y lo
  prendía a mano, aunque ya lo estuviera pagando. Fix:
  `obtenerValorConfig()`/`inventarioActivo()`/`obtenerConfigInventario()`
  ganaron `{ planIncluyeInventarios = true }` — sin fila guardada en
  `configuracion`, el default es `'1'` si el plan lo incluye (o no hay
  `req.tenant`, sitio base, siempre tratado como que lo incluye) y
  `'0'` si no. Una fila YA guardada (el admin tocó el switch, en
  cualquier sentido) **siempre gana** — cero backfill/migración
  necesaria, el nuevo default solo aplica donde nunca se había tocado
  nada. Si se agrega otro switch "autoservicio por tenant" en el
  futuro que dependa de un flag de plan (mismo patrón que
  `ventasHabilitadaGlobalmente`/`auditoriaHabilitadaGlobalmente`),
  replicar este criterio — el usuario fue explícito: si ya pagó el
  módulo, debe estar prendido desde el día uno, no requerir un paso
  manual extra.
- **Asignar un perfil (`ventas`/`inventario`/`fiscal`) a un usuario no
  valida por sí sola que el PLAN del tenant incluya el módulo de ese
  perfil — resuelto en el ORIGEN (alta de usuarios), no parchando el
  checklist/tour** (punto 444/446/447, 2026-10-29): el formulario de
  alta no filtraba la lista de perfiles por los flags del plan — se
  podía crear un usuario perfil "inventario" en un tenant Solicita (sin
  Inventarios) sin ningún aviso; `aplicarRestriccionesPerfil()` ocultaba
  bien el sidebar, pero el checklist "Primeros pasos" y el recorrido
  guiado (`ONBOARDING_TOUR_PASOS`) mostraban pasos muertos ("Da de alta
  tu primer producto") para un módulo inexistente en su sidebar.
  **Decisión explícita del usuario, vía `AskUserQuestion`** (de 3
  propuestas ofrecidas — ocultar checklist/tour, mensaje genérico,
  filtrar pasos individuales — ninguna fue la elegida): en vez de
  parchar el síntoma en el checklist/tour, se oculta la opción de
  perfil en el ORIGEN. `perfilPlanVisible(perfil)` (fiscal→
  `facturacionHabilitada`, inventario→`inventariosHabilitado`, ventas→
  ANY de `ventasHabilitado`/`cxcHabilitado`/`gastosHabilitado`,
  administrador/cliente siempre visibles) +
  `aplicarPerfilesDisponiblesPorPlan()` oculta (`option.hidden`, nunca
  quita) las opciones no disponibles en los 2 selects de perfil
  (`crear-usuario-perfil`/`editar-usuario-perfil`) — llamada en
  `showDashboard()` y de nuevo al abrir cada modal. Un usuario YA creado
  con un perfil que el plan dejó de incluir conserva su perfil al
  editar (nunca se le fuerza un cambio), solo deja de poder RE-elegirse
  desde ese select. Si se agrega un perfil nuevo en el futuro con un
  módulo de plan asociado, replicar este patrón — filtrar en el origen
  (quién puede asignarse qué) es más robusto que intentar cubrir cada
  superficie downstream (checklist, tour, cualquier futura) una por una.
- **El recorrido guiado necesita el sidebar completamente expandido,
  nunca solo el grupo de la vista activa** (punto 447, 2026-10-29,
  pedido explícito del usuario con captura): `aplicarEstadoGruposSidebar()`
  solo auto-expande el grupo de la vista ACTIVA — un paso del tour
  apuntando a un botón dentro de un grupo colapsado (ej. "GESTIÓN DE
  FACTURAS" mientras el usuario está en "Inicio") deja ese paso
  señalando un elemento invisible. Fix:
  `expandirTodosLosGruposSidebarParaTour()` (nueva), llamada al inicio
  de `construirYMostrarTour()` — fuerza `aria-expanded="true"` +
  `data-colapsado="false"` en TODOS los grupos, sin tocar los overrides
  de `localStorage` (el usuario puede recolapsar después normalmente,
  esto es solo el estado visual mientras dura el tour). Si se agrega un
  spotlight/tour nuevo en cualquier otra pantalla con secciones
  colapsables, aplicar el mismo criterio desde el día uno.
- **2 overlays de bienvenida compitiendo a la vez = uno tapa al otro con
  su propio blur** (punto 447, 2026-10-29, bug real reportado con
  captura): el aviso "Falta configurar los datos fiscales"
  (`mostrarAvisoFiscalSiFalta()`, perfil fiscal con RFC/Clave SAT
  vacíos) se disparaba en el MISMO login que el recorrido guiado —
  ambos son `modal-overlay` de pantalla completa, el del aviso fiscal
  se montaba encima y dejaba el globo del tour invisible. Mismo
  bug-shape que el toast del punto 434 (2 piezas de UI de "bienvenida"
  nunca antes habían coincidido en el tiempo hasta que ambas condiciones
  se dieron juntas). Fix: `mostrarAvisoFiscalSiFalta()` revisa
  `els.onboardingTourOverlay.hidden` — si el tour está abierto, difiere
  (`avisoFiscalPendienteTrasTour = true`) en vez de mostrar;
  `cerrarTourBienvenida()` (dispara con "Saltar" o al terminar el último
  paso) revisa esa bandera y muestra el aviso justo después. Sin tour
  (perfil sin recorrido, ya visto, o móvil <900px), se muestra de
  inmediato como siempre — "la prioridad es el tour", decisión explícita
  del usuario. Si se agrega otro overlay de "primera vez" en el futuro,
  revisar contra este mismo riesgo (2 modales de bienvenida en el mismo
  login) antes de darlo por aislado.
- **Antes de implementar una feature "nueva" que suena a algo ya
  construido en una sesión anterior, confirmar código real primero**
  (punto 449, 2026-10-29): el usuario pidió "implementar" cancelación de
  suscripción con persuasión — resultó que el backend COMPLETO
  (`control/utils/cancelacionSuscripcion.js`, rutas
  `/api/admin/mi-cuenta/suscripcion/*`) y el frontend completo
  (`frontend/admin.js`, modal de 3 pasos) ya existían desde el punto 440,
  solo faltaba lo que de verdad se pidió: mover el trigger de Mi Cuenta a
  Configuraciones y agregar 2 pantallas de fricción al final. Si se
  hubiera reimplementado desde cero sin este grep previo, se habría
  duplicado lógica real contra Stripe ya probada. Mismo principio que el
  punto 352 ("antes de asumir que algo sigue pendiente, revisar el
  código real"), aplicado aquí a una feature completa, no solo un flag.
- **Doble fricción de confirmación (escribir palabra + código generado):
  100% client-side, nunca se le pide al backend validar** (punto 449):
  `#cancelacion-paso-confirmar` (escribir "cancelar") +
  `#cancelacion-paso-codigo` (código de 6 caracteres,
  `generarCodigoCancelacion()`, alfabeto sin 0/O/1/I/L, regenerado cada
  vez que se entra al paso — nunca reusado) solo habilitan el botón
  siguiente por comparación exacta en el navegador — el candado real ya
  es `exigirAdminRaizConTenant()` del lado del servidor. Mismo criterio
  que "escribe el nombre del repo para borrarlo" de GitHub: la fricción
  es para la INTENCIÓN del humano, no para la autorización (eso ya está
  resuelto aparte). Replicar este patrón (nunca mandar la palabra/código
  tecleado al backend) en cualquier confirmación de doble fricción
  futura — el backend no necesita saberlo, solo necesita el candado real
  que ya tenía antes de agregar la fricción.
- **Mover un botón de un card a otro: el modal/overlay que abre casi
  nunca necesita moverse** (punto 449): `#cancelacion-modal-overlay` ya
  vivía como overlay independiente al final del `<body>`, sin relación
  de anidamiento con el botón que lo abría — mover "Cancelar
  suscripción" de Mi Cuenta a Configuraciones fue solo cambiar QUIÉN
  dispara `abrirModalCancelacion()` (nuevo `#btn-config-cancelar-suscripcion`
  en vez de `#btn-micuenta-cancelar-suscripcion`, eliminado), cero
  cambios al modal en sí. Antes de mover un modal completo al reubicar
  su trigger, confirmar primero si el modal ya es un overlay top-level
  independiente (patrón de todos los modales de este archivo) — casi
  siempre lo es.
- **Punto 450 (29-30 oct 2026, CERRADO)**: trabajo recuperado tras un cierre
  abrupto del IDE a mitad de sesión; pasó `node --check` + suite Jest, y
  el 30 oct se completó la verificación funcional con clics reales
  (Playwright + msedge) que había quedado pendiente — un reinicio de la
  PC cortó esa verificación a medio FLOW 4 (reactivar suscripción), se
  retomó en la sesión siguiente y se cerró: overlay "¿Seguro que quieres
  irte?" con texto dinámico correcto, clic real en "Cambié de opinión,
  reactivar cobro" → toast real → llamada real a Stripe test mode
  (`cancel_at_period_end:false`) → UI revertida sola (desaparece aviso,
  reaparece "Cancelar suscripción"). Detalle completo de los 5 sub-puntos
  verificados en `PROJECT_STATE.md` punto 450.
  - **Cualquier conteo "cuántos operadores cuentan contra la cuota" debe
    replicar EXACTO el filtro de `PERFILES_CUOTA`, nunca escribirse a mano
    de nuevo**: `GET /api/admin/mi-cuenta` contaba `totalOperadores` con
    `WHERE perfil IN ('administrador','fiscal','ventas')` sin `activo=1` y
    sin `'inventario'` — desalineado con `PERFILES_CUOTA` (creación/edición
    de usuarios, puntos 418/444). Bug real: un tenant con `maxUsuarios=1`
    podía mostrar 4 operadores activos sin bloqueo. Fix:
    `WHERE activo = 1 AND perfil IN ('administrador', 'fiscal', 'ventas',
    'inventario')`. Cualquier `COUNT(*)` nuevo sobre `usuarios` que se
    muestre como "cuenta contra tu cuota" debe copiar este mismo filtro,
    nunca redefinirlo a ojo. **Mismo bug, 2 sitios más que SÍ bloquean
    (no solo muestran), encontrados y corregidos en la sesión de
    recuperación**: `POST /api/admin/usuarios` (`PERFILES_CUOTA`) no
    filtraba `activo=1` en su `COUNT(*)`; `PUT /api/admin/usuarios/:id`
    (`PERFILES_CUOTA_EDIT`) ni filtraba `activo=1` NI incluía
    `'inventario'` en el array — editar una cuenta a ese perfil se
    saltaba la cuota por completo. Ambos ya alineados a los mismos 4
    perfiles + `activo=1`, con tests nuevos en
    `backend/test/integration/cuotaUsuarios.test.js` que verifican el SQL
    real por regex, no solo el resultado.
  - **El catálogo de upscale (`funcionalidades_upscale`) solo permite UN
    recurso por fila**: `control/utils/upscale.js:normalizarDatos()` fija
    el recurso elegido (disco/usuarios, columnas `disco_mb`/
    `usuarios_otorgados`) y limpia el otro a `null` siempre — nunca los dos
    a la vez. Si se agrega un tercer tipo de recurso al catálogo en el
    futuro, mantener el mismo criterio "uno a la vez, limpiar los demás".
  - **Columna "Plan" de `/control` depende de que `listarTenants()` traiga
    `disco_upscale_mb`/`usuarios_upscale` en el SELECT**
    (`control/utils/tenantLifecycle.js`) — si se agrega otro upscale
    comprado a futuro que deba mostrarse ahí, agregarlo también a ese
    SELECT, o el chip nuevo nunca aparece aunque la tabla `tenant_upscales_activos`
    ya tenga el dato.
  - **Reactivar una suscripción cancelada nunca crea una Subscription
    nueva**: `reactivarSuscripcion()` solo hace
    `stripe.subscriptions.update(id, {cancel_at_period_end:false})` sobre
    la MISMA Subscription + `UPDATE tenants SET suscripcion_cancelar_al_corte
    = 0` — reversa exacta de la cancelación del punto 440/449, nunca tocar
    precio/plan al reactivar.
  - **Tercer caso del mismo bug-shape de "2 overlays de bienvenida
    compiten"** (ya documentado en el punto 447 para el aviso fiscal vs.
    el tour): el aviso "te quedan N días para que se cancele tu
    suscripción" también se difiere si el tour está abierto
    (`avisoSuscripcionPorVencerTextoPendiente`) y se muestra justo al
    cerrarlo — cualquier overlay de "primera vez"/aviso urgente nuevo debe
    revisarse contra este mismo riesgo antes de darlo por aislado.
- **`geoip-lite@2.0.3`: el warning `EBADENGINE` al instalar es ruido, no un
  paquete roto** (punto 452, 2026-10-30): declara `engines: {"node":
  ">=24.0.0"}` pero el proyecto corre Node 20 en Docker — probado real en
  un contenedor `node:20-alpine` antes de decidir: `npm install` solo
  emite el warning, `geoip.lookup()` funciona idéntico en Node 20.20.2.
  Es la única versión de `geoip-lite` sin el CVE real de `ip-address`
  (XSS/SSRF/ReDoS, 6 avisos) — la versión anterior compatible con Node 10
  (`1.4.10`) depende de `ip-address@5.x`, sin fix en esa rama mayor, y
  **no aplica el patrón de `overrides` ya usado en este proyecto para
  `qs`/`uuid`** (ver abajo) porque el salto a la versión parcheada de
  `ip-address` es de 5 versiones mayores con API incompatible — habría
  roto `geoip-lite` en silencio. Si se actualiza esta dependencia en el
  futuro, repetir la prueba real en `node:20-alpine` antes de asumir que
  un `engines` más alto significa que de verdad no corre en Node 20.
- **Traducir región ISO 3166-2 de `geoip-lite` a nombre de estado
  mexicano requiere mapa propio** (punto 452): `geoip-lite` solo da el
  código corto (ej. `"MIC"`), nunca el nombre completo — `backend/utils/geoIp.js`/
  `control/utils/geoIp.js` (duplicado, mismo criterio de siempre) traen
  un mapa de las 32 entradas. Fuera de México se muestra `"Ciudad, País"`
  sin intentar traducir subdivisiones de otros países — no extender ese
  mapa a otros países sin que se pida.
- **Dockerfile: la ruta que `mkdir`/`chown` prepara DEBE ser exactamente
  la misma que `UPLOAD_DIR` (o cualquier env var de ruta) resuelve en
  runtime, nunca una derivada de `WORKDIR` por comodidad** (punto 454,
  2026-10-30): al retirar el bind mount `./uploads` y pasar a
  `USER appuser` directo en `backend/Dockerfile`, el `RUN mkdir -p`
  preparó `/usr/src/app/uploads` (bajo `WORKDIR`) mientras
  `docker-compose.yml` seguía con `UPLOAD_DIR: /app/uploads` (ruta
  DISTINTA, fuera del `WORKDIR`) — el contenedor reventó real con
  `EACCES: permission denied, mkdir '/app/uploads'` en cuanto arrancó
  como `appuser` no-root (ya no hay un paso previo como root que pueda
  crear esa carpeta en caliente). Solo se detectó al reconstruir
  `frontend` y que Docker recreara `backend` en cascada — un
  `docker build` + `docker run --entrypoint whoami` aislado (sin pasar
  por el `CMD` real) NO lo atrapa, porque nunca ejecuta el
  `fs.mkdirSync(UPLOAD_DIR)` real de `server.js`. Antes de dar por
  bueno un cambio de Dockerfile que toca `USER`/permisos de carpetas,
  levantar el contenedor con su `CMD` real (`docker compose up`) y
  confirmar que la app arranca limpio — nunca solo verificar el usuario
  del proceso con un comando sustituto.
- **`geoip-lite@2.0.3` vs `1.4.10`: el patrón de `overrides` para forzar
  una dependencia transitiva parcheada NO siempre aplica** (punto 454,
  sonar_1.3.html N-06): `geoip-lite@1.4.10` depende de `ip-address@5.x`
  (vulnerable, 6 CVEs reales) — a diferencia del precedente ya usado en
  este proyecto para `qs`/`uuid` (forzar la versión parcheada dentro del
  mismo árbol de dependencias de un paquete de primer nivel sin tocar su
  versión declarada), aquí el fix real de `ip-address` vive en la rama
  10.x — un salto de 5 versiones MAYORES con API incompatible que
  habría roto `geoip-lite` en silencio si se forzaba vía `overrides`. El
  criterio correcto cuando el patrón de `overrides` no aplica: usar la
  versión del paquete de primer nivel que YA trae el fix integrado
  (`geoip-lite@2.0.3`), aunque declare un `engines` más exigente — ver
  el gotcha de arriba sobre `EBADENGINE` siendo solo advertencia en
  Node 20.
- **Un archivo suelto (`docker-stack.yml`, `.env`, etc.) empacado junto a
  directorios en el mismo `tar` puede NO sobreescribirse en el servidor
  aunque `tar tzf` confirme que está en el paquete** (punto 455,
  2026-10-30, **downtime real en producción**): `/opt/clarvo/docker-stack.yml`
  en Vultr quedó desactualizado desde el 28 de octubre (con un servicio
  `minio:` real que ya no debería existir desde el punto 415) pese a que
  el `tar` de esta sesión (y probablemente los de los puntos 442/451/453
  también) sí lo incluía — causa raíz no confirmada (posible interacción
  de `bsdtar`/Git Bash en Windows con un archivo suelto junto a
  directorios en el mismo `tar`), nunca reproducida a propósito para no
  arriesgar otro incidente. Efecto real: un `docker stack deploy -c
  docker-stack.yml clarvo` con el archivo viejo tumbó `backend` y
  `mysql-primary` a 0/1 (downtime real, breve) y creó un servicio
  `minio` huérfano. **Regla nueva, aplica a cualquier despliegue futuro
  con un archivo suelto en el paquete `tar`**: después de extraer en el
  servidor, verificar SIEMPRE con `md5sum`/`diff` contra el archivo
  local — un `grep` de una línea esperada NO basta (ese `grep` pasó en
  este incidente real, apuntando a una línea que coincidía por
  casualidad con un offset distinto del archivo viejo). Si el archivo es
  crítico para el servicio, hacer `scp` del archivo individual aparte,
  nunca confiar solo en el `tar` del paquete completo.
- **`docker stack deploy` nunca purga solo un servicio que ya no está en
  el YAML** (punto 455): hace falta `--prune` en el comando, o
  `docker service rm <nombre>` a mano después — un servicio eliminado
  del `docker-stack.yml` sigue corriendo indefinidamente si no se hace
  ninguna de las dos cosas.
- **Para probar un endpoint de `/admin` con `curl` directo (Basic Auth),
  la ruta real es `/<slug>/api/admin/...` con `-u usuario:password` —
  nunca `X-Tenant-Slug` por header contra `/api/admin/...` a secas, y
  el login real es `GET /api/admin/login` (no `POST`)** (punto 456,
  2026-10-30): probado real contra el stack local — `curl -u ... -H
  "X-Tenant-Slug: prueba-cancel-8" http://localhost:8088/api/admin/...`
  da 401 siempre (el header no resuelve el tenant para esta ruta); el
  formato que sí funciona es
  `curl -u usuario:pass http://localhost:8088/<slug>/api/admin/...`
  (nginx resuelve el tenant por el PATH, igual que en el navegador).
  Antes de asumir que Basic Auth "no funciona" contra una ruta de
  `/admin`, verificar primero el formato real de la URL.
- **Tests de `control/` con `jest.resetModules()` + `require('../../server')`
  en frío: timeout default de Jest (5000ms) es frágil, no un hang real**
  (punto 459, 2026-10-30): el patrón ya documentado arriba
  (`docsEnabled.test.js`/credenciales compartidas) tiene un segundo
  gotcha independiente — requerir `control/server.js` desde cero tras
  `jest.resetModules()` (recompila regex, rate limiters, swagger spec,
  etc.) ya tardaba ~2.5s en baseline, antes de que este archivo creciera;
  cualquier sesión que agregue rutas/comentarios a `control/server.js`
  puede empujar ese cold-start justo sobre el límite default de Jest en
  los 1-2 tests que usan ese patrón exacto
  (`docsEnabled.test.js`/`usuariosAdminControl.test.js`, confirmados
  reales: pasan limpio con `--testTimeout=20000` o con timeout explícito
  por test). Antes de investigar un "hang" en uno de estos tests,
  re-correr con timeout más alto primero — si pasa, es este gotcha, no
  un bug nuevo; el fix es agregar el tercer argumento de `test(...)`
  (`}, 10000);`) solo a los tests afectados, nunca subir el timeout
  global del proyecto por esto.
- **Todo fetch nuevo en `frontend/admin.js` DEBE usar `getAuthHeader()` +
  `${API_BASE}/...` — `fetch(url, { credentials:'include' })` es un
  patrón de `control.js`/`portal.js`, no de `admin.js`** (punto 459,
  2026-10-30, bug real encontrado solo con clics reales, ni `node --check`
  ni Jest lo atrapan): `admin.js` autentica con
  `Authorization: Bearer <token>` (token en `sessionStorage`, via
  `getAuthHeader()`) y `API_BASE` ya trae el prefijo de tenant
  (`/<slug>/api` o `/api` en sitio base) — nunca una ruta pelada
  `/api/admin/...`. 2 endpoints nuevos escritos con
  `fetch('/api/admin/...', {credentials:'include'})` (sin header, sin
  prefijo) respondían 401 siempre, en silencio (atrapado por un `catch`
  genérico) — el síntoma en pantalla fue "la función simplemente nunca
  hace nada", no un error visible. Antes de dar por buena una llamada
  `fetch` nueva en `admin.js`, copiar el patrón real de una función
  cercana que ya funcione (ej. `cargarConfigGlobal`), nunca inventar uno
  nuevo con `credentials:'include'`.
- **Un gate/overlay bloqueante nuevo que se dispara en `showDashboard()`
  puede perder la carrera contra el tour de bienvenida/aviso fiscal si su
  verificación es async** (punto 459, 2026-10-30, bug real reproducido en
  navegador: el tour se mostró ENCIMA de donde debía aparecer el gate,
  en la primera corrida real): los 3 avisos existentes
  (`construirYMostrarTour`/`mostrarAvisoFiscalSiFalta`/
  `evaluarAvisoSuscripcionPorVencer`) ya se diferían entre sí revisando
  si el overlay del otro estaba abierto (`!els.onboardingTourOverlay.hidden`,
  etc.) — pero esa revisión solo cubre "ya está abierto", no "se está
  decidiendo si abrir" mientras un fetch real sigue en vuelo. Cualquier
  gate nuevo cuya condición de mostrarse dependa de una llamada de red
  necesita una bandera de "verificando" aparte de la de "abierto"
  (`terminosGateVerificando` además de `terminosGateAbierta`), y los
  guards de los demás avisos deben revisar AMBAS — de lo contrario un
  aviso síncrono/más rápido puede colarse mientras el fetch del gate
  nuevo sigue resolviendo.
- **Un 3er overlay bloqueante en la cadena de login (T&C → X → tour) debe
  excluir al tour en la MISMA pasada al resolverse, no solo diferir
  contra él** (punto 504, 2026-11-19, Asistente de Facturación):
  extender el patrón del punto 459 a un eslabón intermedio nuevo tiene un
  riesgo propio — si `reanudarAvisosTrasTerminos()` resuelve la bandera
  del nuevo overlay Y la del tour en la misma llamada (ambas pueden
  quedar en `true` a la vez si el usuario tardó en responder el gate de
  T&C), el tour se abriría ANTES de que el usuario alcance a responder
  el overlay nuevo. Fix: la rama del overlay nuevo hace `return` después
  de mostrarse, sin caer a la rama del tour en esa misma pasada — el
  propio resolver del overlay nuevo es quien llama
  `iniciarTourBienvenidaSiAplica()` después, cuando el usuario responde.
  Mismo criterio para el aviso fiscal/de suscripción: ya se diferían
  contra `els.onboardingTourOverlay`, pero un gate intermedio nuevo
  también necesita su propio check (`els.<nuevoOverlay> && !...hidden`)
  en los mismos 2 sitios, o quedan huérfanos si el tour nunca termina
  abriéndose después (celular, o `tourVisto` ya true) — por eso el
  resolver del overlay nuevo también llama al resume compartido
  (`reanudarAvisosTrasOnboardingBloqueante()`, extraído de
  `cerrarTourBienvenida()`) como fallback cuando el tour no abrió.
- **El `return` del punto anterior (504) también descarta en silencio
  CUALQUIER aviso nuevo que se agregue después a la cadena de
  `reanudarAvisosTrasTerminos()` — no solo protege al tour, también
  esconde la trampa** (punto 521, 2026-11-26, aviso de pago de la prueba
  gratis de 10 días): el fix del punto 504 hace `return` apenas
  `mostrarAsistenteFacturacionSiAplica()` muestra el modal, sin caer al
  `if/else-if` de abajo — correcto para el tour (que de todas formas se
  re-dispara aparte, ver el punto 504), pero CUALQUIER variable
  `...PendienteTrasTerminos` nueva que se agregue a ese mismo
  `if/else-if` (fiscal, suscripción por vencer, pago-prueba) nunca se
  consume si coincide con el Asistente de Facturación en la misma
  pasada — el valor queda diferido para siempre, `evaluarAvisoPagoPrueba()`
  (o la función equivalente) nunca vuelve a decidir porque ya marcó su
  propio flag de "ya until decidí" (`avisoPagoPruebaMostrado`) la
  primera vez. Confirmado real con un trial de 10 días forzado a 2 días
  desde el día 0 (nunca pasa con el trial real, que siempre arranca con
  10 días — por eso nadie lo había visto): el aviso "¡Ya casi! Faltan N
  días" se perdía en silencio tras aceptar T&C con el Asistente de
  Facturación sin responder. Fix aplicado SOLO a la variable del
  pago-prueba (`reanudarAvisosTrasTerminos()`, `frontend/admin.js`): si
  `mostrarAsistenteFacturacionSiAplica()` muestra el modal, el valor de
  `avisoPagoPruebaDiasPendienteTrasTerminos` se transfiere a
  `avisoPagoPruebaDiasPendiente` (la variable que SÍ se consume al
  cerrar ese modal, vía `reanudarAvisosTrasOnboardingBloqueante()`) antes
  del `return`, en vez de perderse. **Mismo hueco sigue sin corregir
  para fiscal y suscripción-por-vencer** — nunca se había necesitado
  porque ninguno de los 2 puede coincidir con el Asistente de
  Facturación en un día 0 real (fiscal sí podría, en teoría, si el admin
  tarda en aceptar T&C Y ya tiene datos fiscales incompletos Y el
  Asistente de Facturación sigue sin responder, los 3 a la vez) — si una
  sesión futura agrega otra variable `...PendienteTrasTerminos` a esta
  cadena, aplicar el mismo patrón de transferencia antes del `return`,
  o mejor, generalizar las 3 variables sueltas a una sola cola — no se
  hizo aquí por mantenerse dentro del alcance aprobado (solo el trial).
- **Cualquier job largo en segundo plano que viva DENTRO del proceso de
  Node (no una cola externa) necesita autosanado por staleness, no solo
  un estado "en progreso"** (punto 458, 2026-10-30, patrón ya aplicado al
  importador de inventarios — `backend/server.js`): una fila marcada
  `estado='ejecutando'` que el propio proceso debía actualizar al
  terminar se queda así PARA SIEMPRE si el proceso muere a mitad de
  camino (reinicio de contenedor, deploy, OOM — no hipotético, pasó
  real esta semana, puntos 454/455). Si ese mismo estado también
  alimenta un candado de "una operación a la vez", el candado queda
  cerrado para siempre sin que nadie pueda destrabarlo desde la UI; si
  además el navegador seguía haciendo polling, la UI se congela sin
  ningún mensaje — exactamente el síntoma que un usuario no técnico
  describe como "ya no carga". Patrón correcto, replicar en cualquier
  job futuro con esta forma: comparar `actualizado_en` contra un umbral
  generoso (varias veces la duración real observada del caso más lento,
  nunca un número inventado) en TODOS los puntos que leen ese estado —
  nunca solo uno — y reclasificar sola la fila abandonada sin
  intervención manual. El mensaje de error terminal mostrado al usuario
  nunca debe pedirle revisar logs de servidor ni ningún detalle técnico
  — explicar que no se perdió su trabajo y cómo reintentar (regla de
  `/impeccable clarify`, ver también memoria de task-observer
  `0008-async-job-needs-staleness-recovery.md`).

- **Incidente real de producción (punto 465, 2026-11-03): un tenant pagó
  de verdad y se quedó atorado 3h45min porque NUNCA hubo un webhook de
  Stripe registrado en el servidor de Vultr** — confirmado consultando
  `stripe.webhookEndpoints.list()` directo (0 resultados) y el log de
  nginx del host (0 hits en `/api/control/webhooks/stripe`, en TODAS las
  rotaciones retenidas). No fue un crash ni una firma inválida —
  simplemente nadie lo había registrado nunca en ese servidor
  específico. **Fix: `control/utils/stripeWebhookHealth.js`**, self-healing
  real — verifica/crea/reactiva el webhook (los 7 eventos que
  `procesarEventoWebhook` maneja) al arrancar `control` y cada hora.
  **Los webhooks de Stripe son por MODO** (prueba vs. live = registros
  completamente separados, cada API key solo ve/crea los de su propio
  modo) — este self-healing corre con la API key que esté activa, así
  que se auto-registra solo en AMBOS modos sin pedirlo, pero **nunca dar
  por bueno un cambio de modo sin correr el smoke-test real** (ver abajo)
  — el self-healing demuestra que el ENDPOINT existe, no que una compra
  real de punta a punta funciona.
- **Un contenedor de Swarm NO puede escribir el `.env` del host** —
  `STRIPE_WEBHOOK_SECRET` (y cualquier otra var) llega vía
  `environment:` interpolado por `docker stack deploy` en el momento del
  deploy, nunca por bind mount ni `env_file` dentro del contenedor. Por
  eso el secreto nuevo que crea el self-healing se guarda en
  `ajustes_globales` (clave `stripe_webhook_secret_actual`), NUNCA en un
  archivo — y el propio endpoint `/api/control/webhooks/stripe` intenta
  verificar la firma con `process.env.STRIPE_WEBHOOK_SECRET` primero y,
  si falla, reintenta con ese valor de BD (`secretosCandidatos()`) antes
  de rechazar. Un `.env` desactualizado en el host YA NUNCA puede volver
  a bloquear un pago real — la base de datos manda, no el archivo. Si se
  necesita otro valor que un contenedor deba "recordar" entre restarts
  sin tocar el host, replicar este mismo patrón (BD como fuente de
  verdad + fallback en el punto de uso), nunca intentar escribir al
  filesystem del host desde dentro de un servicio de Swarm.
- **Switch prueba/producción de Stripe (punto 489, 2026-11-10):
  `STRIPE_WEBHOOK_SECRET` por modo, no uno solo** — desde que existe el
  switch (`control/utils/stripeModo.js`, flag en `ajustes_globales` clave
  `stripe_modo_cobro`), el secreto del webhook que guarda
  `stripeWebhookHealth.js` vive en 2 claves separadas
  (`stripe_webhook_secret_actual_prueba`/`_produccion`), no en la única
  clave plana de antes — Stripe trata prueba y live como universos
  completamente separados (cada uno con su propio endpoint/secreto de
  webhook), y puede llegar un evento de CUALQUIERA de los dos modos en
  cualquier momento, sin importar cuál esté activo en el switch ahora
  mismo (ej. un tenant con suscripción live sigue renovando aunque el
  switch público ya regresara a modo prueba). `secretosCandidatos()`
  prueba ambas claves de BD + el fallback de `process.env`, nunca solo
  una. Las llaves reales: `STRIPE_SECRET_KEY`/`STRIPE_PUBLISHABLE_KEY`
  (ya existentes, prueba, sin tocar) + `STRIPE_SECRET_KEY_LIVE`/
  `STRIPE_PUBLISHABLE_KEY_LIVE` (nuevas, opcionales, producción) —
  `obtenerStripe()` (`stripePagos.js`/`stripeConfig.js`) pasó de síncrono
  a async para leer `stripeModo.obtenerCredencialesActivas()`; si se
  agrega un call site nuevo a cualquiera de esas 2 funciones, no olvidar
  el `await` (`node --check` lo atrapa solo si el caller también es
  async — confirmar que lo sea). Un cambio de modo real en `docker-compose.yml`/
  `VULTR/docker-stack.yml` necesita las 2 vars `_LIVE` también en el
  bloque `environment:` del servicio `control` — tenerlas en `.env` no
  basta, Docker no las pasa al contenedor si el compose no las declara
  (encontrado real probando el ciclo completo contra Docker real).
  **Nunca dejar 2 fuentes de verdad del mismo concepto**: la card
  "Cuenta Stripe" ya existente (`stripeConfig.js:metodosPagoInfo()`)
  adivinaba el modo por el PREFIJO de `STRIPE_SECRET_KEY` — con el
  switch real, ese var siempre es la llave de PRUEBA, así que la card
  vieja se habría quedado mostrando "Modo: prueba" para siempre sin
  importar lo que diga el switch nuevo; se corrigió para leer del mismo
  `stripeModo.js`. Antes de agregar un indicador de estado nuevo que
  "se parezca" a uno ya existente en otra pantalla, revisar si ya hay
  uno — y si sí, apuntar ambos a la MISMA fuente, nunca duplicar la
  lógica de detección.
- **Mismo bug-shape, versión `clarvo-Site` (punto 489, mismo día — bug
  real reportado por el usuario con captura del wizard mostrando precio
  viejo)**: `OnboardingModal.tsx` tenía su PROPIA tabla de precios
  hardcodeada (`PLAN_PRECIO_MENSUAL`/`PLAN_PRECIO_ANUAL`) y su propio
  `PLAN_NOMBRE`, totalmente desincronizados del catálogo real de
  `/control` → Planes — `PricingSection.astro` (la landing) ya leía el
  catálogo real desde el punto 461, pero el wizard de compra nunca se
  actualizó al mismo patrón. Consecuencia real: cambiar un precio en
  `/control` se veía en la landing pero el visitante seguía viendo (y a
  punto de pagar) el precio VIEJO en el wizard — el cobro real server-side
  (`resolverPlanPorClave()`) sí usaba el precio correcto, así que el
  visitante veía un número y Stripe le cobraba otro. Fix:
  `onboardingApi.ts:planesPublicos()` (misma fuente que la landing,
  `GET /api/public/planes`) + `resolverPreciosPlanes()` en
  `OnboardingModal.tsx` (mismo patrón de caché de módulo que
  `resolverModoCobro()`, pero con reintento si falla — un precio nunca
  puede caer a un valor inventado, a diferencia del modo de cobro que sí
  tiene un fallback seguro). Lección: cualquier dato que YA se muestra en
  la landing desde el catálogo real (precio, nombre, lo que sea) debe
  leerse de la MISMA fuente en cualquier otro componente que lo necesite
  — nunca copiar el valor a una constante local "por ahora", ni siquiera
  en un wizard que se siente como una pieza aislada.
- **Segundo hallazgo del mismo incidente, independiente del webhook: el
  usuario `app` de MySQL en Vultr nunca tuvo el GRANT sobre `tenant_%`**
  que `backend/scripts/lib/controlDb.js:asegurarControlYPrivilegios()` ya
  define — `SHOW GRANTS FOR 'app'@'%'` solo mostraba `portal_facturacion`.
  Sin ese privilegio, `POST /internal/activar-tenant/:slug` (aprovisionamiento
  físico real) truena con "No se pudo crear la base de datos del tenant"
  — **ningún alta real podía completarse en ese servidor, incluso con el
  webhook ya reparado**. El webhook nunca llegó a exponer este segundo
  bug porque el primero siempre fallaba antes. Ya corregido (GRANT exacto
  replicado a mano — sin DROP ni GRANT OPTION, mismo privilegio mínimo
  que el proyecto ya documenta). **Lección**: cuando un servidor de
  producción se levanta por fuera del flujo normal de
  `provisionar-tenant.js` (este VPS se armó directo con `docker stack
  deploy`, nunca corrió ese CLI), cualquier GRANT que ese script aplica
  "una sola vez, a mano" (ver el otro gotcha ya documentado sobre
  `control_tenants.tenants`) puede faltar en silencio — confirmar
  `SHOW GRANTS` para `app`/`control_app` contra un servidor nuevo antes
  de asumir que el aprovisionamiento automático de tenants va a funcionar.
- **Tercer hallazgo, misma familia, encontrado al borrar las 15 empresas
  de prueba de este punto: `app_tenant_drop` tenía sus credenciales YA en
  `.env` (`DB_DROP_USER`/`DB_DROP_PASSWORD`, backend) pero el usuario
  NUNCA se había creado en MySQL** — `eliminarTenantDefinitivo()` fallaba
  con "No se pudo borrar la base de datos del tenant" en las 15/15,
  siempre, hasta correr a mano `CREATE USER 'app_tenant_drop'@'%'
  IDENTIFIED BY '<la misma password ya en .env>'` +
  `GRANT DROP ON \`tenant\_%\`.* TO 'app_tenant_drop'@'%'` (confirmado con
  `SHOW GRANTS`: solo DROP, nada más — mismo criterio de privilegio
  mínimo que `app`). Mismo patrón exacto que el gotcha anterior —
  cualquier credencial que `asegurarControlYPrivilegios()` crea "una sola
  vez, a mano" puede tener la CONTRASEÑA ya en `.env` (copiada de un
  template) sin que el USUARIO exista de verdad en MySQL — tener la
  variable de entorno configurada NO es evidencia de que el usuario
  fue creado. Antes de confiar en que un borrado/aprovisionamiento físico
  va a funcionar en un servidor nuevo, confirmar con `SHOW GRANTS` los 3
  usuarios (`app`, `control_app`, `app_tenant_drop`), no solo que las
  variables de entorno tengan valor.
- **El mismo hueco de `app_tenant_drop` también existe en el Docker
  Desktop LOCAL de desarrollo, no solo en un servidor nuevo** (punto 521,
  2026-11-26): confirmado real al limpiar 2 tenants de prueba del trial
  de 10 días — `POST /api/control/tenants/<slug>/eliminar` respondía
  `503` (interceptado por el `error_page 502/503/504` de nginx, mismo
  gotcha de siempre) y el log real de `backend` mostraba
  `Access denied for user 'app_tenant_drop'@'172.19.0.2' (using
  password: YES)` — el usuario simplemente nunca se había creado en
  `clrv-mysql-companies` desde que este stack local existe (nadie había
  necesitado borrar un tenant de verdad hasta ahora). Mismo fix exacto
  que en producción, corrido contra el MySQL local:
  `CREATE USER IF NOT EXISTS 'app_tenant_drop'@'%' IDENTIFIED BY
  '<DB_DROP_PASSWORD del .env>'; GRANT DROP ON \`tenant\_%\`.* TO
  'app_tenant_drop'@'%'; FLUSH PRIVILEGES;` — confirmado con
  `SHOW GRANTS` (solo DROP) y con un borrado real exitoso justo después.
  Antes de dar por "raro"/"bug nuevo" un 503 en el borrado de un tenant
  en CUALQUIER entorno (local o VPS), revisar primero los logs reales de
  `backend` buscando `Access denied for user 'app_tenant_drop'` — es más
  probable que sea este gap de aprovisionamiento manual nunca corrido
  que un bug de código.
- **`onboardingPublicLimiter` (40 req/15min por IP, 7 rutas del wizard
  público comparten el mismo balde) es real y se agota rápido probando
  en serio — y es de VENTANA FIJA, un pacing fijo no basta**: una alta
  completa por el wizard gasta ~7 llamadas (crearBorrador + slugDisponible
  + 4× actualizarBorrador, uno por transición de paso + pagarBorrador) —
  5-6 altas seguidas desde el mismo IP ya tumban el balde
  (`RateLimit-Remaining: 0`). **Primer intento real de automatizar 15
  altas en lote usó un pacing fijo de 180s entre cada una — falló 2 de 15
  veces igual** ("Demasiadas solicitudes" visible en la UI, confirmado
  con captura) porque la ventana es FIJA (resetea completa cuando expiran
  los 900s desde el primer request de esa ventana, no se va vaciando
  gradual) — un pacing fijo puede seguir cayendo dentro de una ventana ya
  cargada por corridas previas. **Fix real**: leer `RateLimit-Remaining`/
  `RateLimit-Reset` de un GET barato (`slug-disponible`) antes de CADA
  alta y esperar el reset real si no alcanza — nunca una duración
  adivinada. Implementado en `VULTR/smoke-test-onboarding.js`
  (`esperarCuotaSuficiente()`) — replicar ese patrón (headers reales,
  nunca `sleep(N)` fijo) en cualquier automatización futura contra una
  ruta con rate limit. El polling de `estado-pago` NO cuenta aquí (tiene
  su propio limiter, `onboardingEstadoPagoLimiter`, 300/15min — punto
  441). A 7 llamadas por alta real, son ~5-6 altas por ventana de 900s,
  no 40.
- **Smoke-test obligatorio tras cualquier deploy a producción que toque
  backend/control/frontend, y SIEMPRE al cambiar Stripe de modo prueba a
  modo live** (decisión explícita del usuario, "es una prueba que no te
  puedes saltar"): `VULTR/smoke-test-onboarding.js --borrar` — alta real
  desde `https://clarvo.mx`, Checkout real de Stripe, confirma que el
  webhook activa el tenant SOLO (sin tocar nada a mano) en hasta 2
  minutos, y lo borra. Mapa completo de dónde vive cada log del stack
  (para diagnosticar si este smoke-test falla): `VULTR/MAPA-LOGS.md`.
- **`control_tenants.tenants` NO tiene una columna genérica
  `actualizado_en`** (punto 466, 2026-11-04) — solo timestamps
  específicos por campo (`plan_actualizado_en`,
  `disco_cache_actualizado_en`, etc.). Un `UPDATE tenants SET ...
  actualizado_en = ?` nuevo truena en runtime con `ER_BAD_FIELD_ERROR`
  ("Unknown column 'actualizado_en' in 'field list'") — bug real que
  viajó sin detectar hasta una prueba funcional completa (pago real de
  Stripe test mode + webhook real), nunca atrapado por `node --check` ni
  por un test unitario con el pool mockeado (el mock no valida columnas
  reales). Antes de escribir un `UPDATE tenants SET ...` nuevo con un
  campo de "última modificación", verificar con
  `SHOW COLUMNS FROM tenants LIKE '%actualiz%'` si ya existe una columna
  específica para ese campo — y si no existe ninguna, omitir el
  timestamp genérico en vez de inventar el nombre de una columna que no
  está en el esquema.
- **Dos sesiones compartiendo el mismo working tree (sin worktrees
  separados): un commit de la sesión A puede arrastrar cambios sin
  terminar de la sesión B** (punto 466, 2026-11-04): casi todo el código
  del punto 466 (`reactivacionTenant.js`, columna `baja_motivo`, rutas
  nuevas, tests) quedó commiteado como colateral dentro de los commits
  de otra sesión sobre un incidente no relacionado (punto 465) — ninguna
  de las dos sesiones lo notó hasta que la prueba funcional de la
  primera encontró un bug real (ver el gotcha de `actualizado_en` de
  arriba) que viajó sin corregir en ese commit ajeno. Si una sesión
  futura encuentra código "ya commiteado" en `git log` que no reconoce
  haber revisado/probado antes, no asumir que ya pasó por su propio
  ciclo completo de prueba — puede ser colateral de otra sesión.
  **Mismo riesgo, versión SIN commitear (punto 525, 2026-11-26,
  `clarvo-Site`)**: un diff de otra sesión que llevaba HORAS en el
  working tree sin commitear (`activarPruebaGratis` del punto 521) no
  solo AGREGABA el paso final nuevo del wizard de onboarding —
  **REEMPLAZABA por completo** el paso final viejo
  (`PasoPago`/`irAPagar`, Stripe Checkout real), sin ninguna rama que
  distinguiera entre quien abrió el wizard. Como ese wizard es un
  componente ÚNICO compartido por el flujo de prueba gratis Y por el de
  contratación directa, comitearlo tal cual habría apagado el cobro
  real del sitio para TODOS los visitantes la próxima vez que alguien
  tocara ese repo — nadie lo había notado porque, hasta ese mismo
  punto, ningún CTA genérico disparaba el wizard en absoluto (bug
  aparte, mismo punto). Antes de comitear un diff ajeno encontrado sin
  terminar, no basta con leer qué AGREGA — hay que confirmar si algo
  que SIRVE A OTRO camino ya existente (otro caller del mismo
  componente/función) quedó reemplazado en vez de extendido, sobre todo
  si ese diff toca el único paso compartido de un flujo con múltiples
  puntos de entrada.
- **Un KPI que necesita serie histórica pero solo tiene el dato de HOY:
  snapshot-por-UPSERT hacia adelante, nunca fabricar el pasado** (punto
  467, "Financiero" de `/control`): `control_utilidad_mensual` guarda un
  renglón por mes (PK = `YYYY-MM`), y `upsertUtilidadMensual()` lo
  actualiza cada vez que se carga la vista — pero SOLO mientras ese
  periodo siga siendo el mes en curso; en cuanto cambia el mes
  calendario, ese renglón deja de recibir upserts y queda congelado como
  historial real. El resultado es honesto desde el día uno: con 1 mes de
  datos, la gráfica muestra 1 punto y el cálculo que necesita más
  historial (ej. una regresión lineal) se apaga solo con un mensaje
  ("acumulando historial, N/3 mínimo") en vez de mostrar un ajuste
  calculado sobre basura. Replicar este patrón para cualquier KPI futuro
  que necesite tendencia pero arranque sin ningún dato pasado real — la
  alternativa (reconstruir el pasado a ojo, o peor, inventar puntos) es
  lo que esta sesión evitó a propósito.
- **Cuando SÍ hay forma de reconstruir el pasado real sin inventar nada,
  hacerlo en vez de depender de un snapshot que recién empieza** (mismo
  punto 467): `crecimientoTenantsHistorico()` no espera a que se
  acumule un snapshot — reconstruye el tenant-count activo en cada corte
  de mes de los últimos 24 directo de `tenants.creado_en`/`baja_en`
  ("¿ya existía? ¿ya se había dado de baja?"), así que ese KPI tiene
  historial completo desde el primer `GET`, a diferencia de la utilidad
  (que si depende del snapshot porque el MRR de un mes pasado no se
  puede recalcular retroactivamente). Antes de resignarse a "vamos a
  tener que esperar a acumular datos", revisar si el dato de origen
  (una fecha ya guardada, un estado ya guardado) permite reconstruir el
  histórico real sin esperar nada.

- **Una tarjeta ANIDADA dentro de otra `.admin-config-card` queda oculta
  para siempre si el selector de visibilidad no distingue nesting**
  (punto 481, 2026-11-06): `seleccionarSeccionConfig()`
  (`frontend/admin.js`) itera TODAS las `.admin-config-card` del modal de
  Configuraciones comparando cada `id` contra la sección elegida —
  `#retencion-config-card` (anidada dentro de
  `#facturacion-toggle-card`, mismo patrón que cualquier tarjeta-dentro-
  de-tarjeta) nunca coincide con ningún `idTarjeta` posible, así que
  quedaba `display:none` sin importar qué sección estuviera activa —
  "Borrado automático de tickets" existía completo en el código (nunca
  se borró, confirmado por `git log`) pero era invisible desde que se
  anidó dentro de "Módulo Gestión de facturas". Fix: antes de comparar
  el `id` propio, buscar un ancestro `.admin-config-card`
  (`el.parentElement.closest(...)`) y heredar el estado activo de ESE
  ancestro; no tocar el `.admin-config-body` de la anidada (tiene su
  propio botón de colapso interno). Cualquier tarjeta nueva que se anide
  dentro de otra con la misma clase debe pasar por este mismo chequeo —
  nunca asumir que un selector pensado para hermanos de nivel superior
  es seguro con nesting.
- **Mismo riesgo de nesting, versión CSS puro** (punto 481, addendum,
  2026-11-06): `.config-modal-main-body .admin-config-toggle {
  pointer-events: none; ... }` (anula el acordeón propio de cada
  tarjeta de NIVEL SUPERIOR del modal de Configuraciones, porque ahí ya
  lo gobierna el nav de la izquierda) usaba selector DESCENDIENTE —
  alcanzaba también el botón de `retencion-config-card` (anidada dentro
  de `facturacion-toggle-card`), que SÍ necesita seguir siendo un
  acordeón funcional. Efecto real: el botón se veía y comportaba como
  texto plano (sin chevron, `pointer-events:none`), aunque el fix de
  visibilidad de arriba ya mostraba la tarjeta. Fix: `>` directo entre
  `.config-modal-main-body` y `.admin-config-card` en los 4 selectores
  — alcanza solo las tarjetas que son hijas DIRECTAS del contenedor,
  nunca una anidada más abajo. Cualquier regla CSS que "apague el
  comportamiento propio de las tarjetas de nivel superior" de un
  contenedor debe usar `>` directo, nunca descendiente, si existe
  alguna tarjeta anidada que deba conservar su propio comportamiento.
- **Un flag de validación client-side calculado una sola vez al
  login/carga nunca se refresca solo** (punto 481): `datosFiscalesCompletos`
  (`frontend/admin.js`) se computaba únicamente en
  `verificarDatosFiscalesFaltantes(config)` en el único call site de
  carga inicial — guardar Configuraciones fiscales o subir la constancia
  SÍ actualiza el dato real en el servidor (y ambos devuelven el config
  COMPLETO fusionado, confirmado en `backend/utils/config.js`), pero
  nunca volvían a llamar esa función, así que el aviso "Falta configurar
  los datos fiscales" seguía apareciendo con datos ya completos. Fix:
  llamar `verificarDatosFiscalesFaltantes(data)` también en los 2
  handlers de guardado, con la respuesta real del servidor. Cualquier
  flag de este tipo (calculado una vez, usado para bloquear/avisar) debe
  refrescarse en TODO call site que reciba datos frescos capaces de
  cambiarlo — nunca asumir que el cálculo inicial sigue vigente tras un
  guardado exitoso.
- **Script de siembra demo: "Sin movimiento" nunca puede salir distinto
  de 0 solo vendiendo del stock inicial** (punto 498, 13 nov 2026): la
  query real (`NOT EXISTS movimientos_inventario`) nunca se cumple para
  ningún producto del catálogo normal porque TODOS reciben su movimiento
  `inventario_inicial` al sembrar el stock — para que esa tarjeta
  muestre datos en una demo hace falta un producto "fantasma" sembrado
  FUERA de ese flujo (alta en `productos` + fila en `existencias` con
  `disponible=0`, CERO filas en `movimientos_inventario`), nunca más
  stock/ventas del catálogo existente. Mismo criterio aplica a
  "bajo mínimo"/"sin existencia"/"mermas del mes"/"por vencer": el
  script de siembra original (punto 495) nunca forzaba ninguno de esos 5
  casos límite — hace falta sembrarlos a propósito
  (`sembrarSenalesRiesgoInventario()` en `sembrar-mas-computo.js`), con
  las fechas de mermas/vencimiento ancladas al reloj REAL (no a la línea
  de tiempo simulada), porque esas 2 queries usan `NOW()`/`CURDATE()` y
  decaen con el tiempo — si se resiembra meses después sin este paso,
  vuelven a 0 aunque las otras 3 (estructurales) sigan con datos.
  Replicar este mismo patrón en cualquier script de siembra demo futuro
  que necesite poblar tarjetas de "riesgo"/"estado actual", no solo
  historial transaccional.
- **`requireAdminAuth()` nunca debe mandar `WWW-Authenticate: Basic` en
  un 401 de la rama Bearer** (punto 500, 13 nov 2026, incidente real en
  producción): el navegador intercepta CUALQUIER 401 con ese header —
  sin importar que el request real haya sido `Authorization: Bearer
  ...`, no Basic — y saca su propio diálogo nativo de login en vez de
  dejar que `admin.js`/`control.js` manejen el 401 con su pantalla
  propia de "sesión expirada". Reproducido real: el usuario quedó
  bloqueado en el panel de un tenant de producción cuando su token de
  sesión (deslizante, 30 min) expiró a mitad de uso. El challenge Basic
  SOLO pertenece al camino Basic real (login inicial, Swagger, curl,
  api_clave/api_credencial/usuario_sucursal) — las 6 ramas de 401 dentro
  de `if (scheme === 'Bearer' ...)` en `backend/utils/auth.js` y
  `control/utils/auth.js` ya NO lo mandan. Si se agrega un mecanismo de
  auth nuevo basado en token (no Basic), aplicar el mismo criterio desde
  el día uno: el header de challenge debe coincidir con el ESQUEMA que
  el cliente intentó, nunca mandarse incondicionalmente en cualquier 401
  de `requireAdminAuth`.
- **Agregar un valor nuevo a una columna `ENUM` existente: el
  `CREATE TABLE IF NOT EXISTS` de `ensureSchema()` NUNCA basta, hace
  falta un `ALTER TABLE ... MODIFY COLUMN` idempotente aparte** (punto
  502, 13 nov 2026, bug real encontrado solo con prueba funcional —
  `node --check` y los mocks de Jest nunca lo atraparon): `tipo ENUM(...)`
  de `notificaciones_cliente` (`backend/db.js`) solo tenía 2 valores —
  agregar un tercero (`venta_registrada`) al literal del `CREATE TABLE`
  no tocó ninguna BD que ya existiera (igual que cualquier columna nueva,
  pero un `ENUM` no es una columna nueva, es una redefinición de una ya
  existente). El primer `INSERT` con el valor nuevo reventó en runtime
  con `WARN_DATA_TRUNCATED`/"Data truncated for column 'tipo'" — y como
  ese `INSERT` vivía DESPUÉS de la venta ya insertada, el cliente vio "no
  se pudo registrar la venta" con la venta en realidad ya guardada
  (mismo bug-shape que un 500 a medio camino puede duplicar/confundir,
  ya documentado para flujos de Stripe). Patrón correcto, igual que
  cualquier `ALTER TABLE ADD COLUMN` condicional de este archivo: leer
  `INFORMATION_SCHEMA.COLUMNS.COLUMN_TYPE` de la columna, y si el valor
  nuevo no aparece en ese string, correr
  `ALTER TABLE ... MODIFY COLUMN tipo ENUM('a','b','c') NOT NULL` (nunca
  quita valores, siempre seguro de re-correr). Antes de agregar un valor
  nuevo a cualquier `ENUM` ya existente en este proyecto, aplicar este
  mismo patrón desde el día uno — y recordar que, como con cualquier
  cambio de `ensureSchema()`, una base `tenant_*` ya aprovisionada NO lo
  recibe sola (requiere reinvocar `/internal/activar-tenant/:slug`).

- **Un require circular entre 3+ archivos puede tardar meses en explotar
  — "duplicar en vez de cruzar" no basta si solo se revisa el salto
  directo** (punto 503, 14 nov 2026, incidente real en producción):
  `tenantLifecycle.js` evitó a propósito un ciclo de 2 saltos contra
  `cancelacionSuscripcion.js`, pero no vio que su import de
  `stripePagos.js` (solo para `obtenerStripe`) cerraba un ciclo de 3
  saltos distinto: `tenantLifecycle → stripePagos → onboardingConversion
  → tenantLifecycle`. Según el orden real en que Node cargara los 3
  módulos, uno de ellos recibía el `module.exports` de otro A MEDIO
  LLENAR (funciones como `undefined`) — nunca en `node --check` ni en
  tests que mockean el módulo completo, solo en producción real con el
  orden de carga real. Antes de importar una función de otro archivo
  "solo para una cosa chiquita" en cualquier `utils/` de `backend/` o
  `control/`, trazar el árbol de requires de ESE archivo completo (no
  solo el import directo) buscando si algo en esa cadena importa de
  vuelta al archivo actual — si lo encuentra, duplicar la función
  (patrón ya establecido, ver `obtenerStripeLocal` en
  `tenantLifecycle.js`) en vez de cruzar, aunque el import parezca
  inocente.
- **Selectores contra una página de un tercero (Stripe Checkout, Stripe
  Elements) no son estables — nunca adivinar, siempre dumpear primero**
  (punto 503): Stripe migró su Checkout a un Payment Element unificado
  donde el formulario completo vive dentro de un iframe propio
  (`elements-inner-habanero-<hash>.html`), no en la página top-level —
  un selector viejo (`#cardNumber`, `button[type="submit"]` sobre
  `page` directo) se queda esperando para siempre sin ningún error
  claro. Antes de tocar cualquier selector contra una página externa que
  ya falló, navegar ahí con Playwright y volcar `page.frames()` +
  `$$eval('input'/'button', ...)` de cada frame — nunca copiar un
  selector de memoria ni de documentación vieja.
- **`{` + backtick-template-literal como único hijo de un `<script
  define:vars>` en Astro es código inerte, nunca se ejecuta** (punto 505,
  2026-11-19, `clarvo-Site/src/components/Analytics.astro`): el patrón
  `<script define:vars={{x}}>{`...codigo...`}</script>` hace que Astro
  evalúe la expresión `{`...`}` (una STRING literal) y la DESCARTE —
  nunca la inserta como el texto ejecutable del script. El bug existía
  desde que el componente se creó pero nunca se detectó porque
  `PUBLIC_GA_MEASUREMENT_ID` siempre estuvo vacío (`measurementId &&
  (<script>...)` ni renderizaba el tag). Se expuso al activar el
  contenedor real de Google Tag Manager en producción — `window.gtag`
  nunca se definía, `__clarvoGaLoaded` nunca pasaba de `undefined`. Fix:
  el código va DIRECTO como hijo del `<script define:vars>`, nunca
  envuelto en `{` + backtick. Si se repite este patrón en otro
  `define:vars` de Astro, verificar con `document.querySelectorAll('script')`
  en el navegador real que el `textContent` sea el código JS, no el
  string con backticks todavía visibles — el servidor SSR y el build
  estático renderizan el HTML "con buena pinta" (el string ahí sentado se
  ve igual a simple vista), solo se nota al confirmar que
  `window.__clarvoGaLoaded`/`window.gtag` de verdad existen en runtime.
  GA4/GTM (contenedor `GTM-MWPWGKQ5`, decisión del usuario — GTM en vez
  de gtag.js directo) ya está en producción real desde este punto;
  `Analytics.astro` detecta el prefijo `GTM-` vs `G-` para elegir entre
  `gtm.js` y `gtag/js`. CSP de `clarvo-Site` (`security-headers.conf`)
  necesitó agregar `googletagmanager.com` también a `connect-src`, no
  solo a `script-src` — GTM hace sus propias llamadas XHR además de
  inyectar scripts.

## Stack

Node.js 20 + Express 4, MySQL 8 (`mysql2/promise`, SQL crudo, sin ORM),
Nginx sirviendo frontend estático (HTML/CSS/JS vanilla, sin build step),
todo sobre Docker/Docker Compose. Ver README para la lista completa de
dependencias. Prefijo de contenedores: `clrv-*` (proyecto Docker Compose "clarvo-app", antes "portalManager-*"/"portalfac", renombrado punto 436).

**Tres servicios de aplicación, tres directorios de build separados**
(segmento 9b, ver PROJECT_STATE.md punto 99): `backend/` (portal de
cliente + panel `/admin` por tenant), `control/` (app de control
`/control`, cross-tenant, en su PROPIO contenedor por seguridad —
credencial MySQL angosta `control_app`, sin acceso a ninguna base
`tenant_*`, auth solo `ADMIN_USERS`), `frontend/` (nginx, sirve estático
+ reenvía `/api/*` a `backend` y `/api/control/*` a `control` vía
plantilla `nginx.conf.template` con `envsubst`, así `control` puede vivir
en otro servidor cambiando `CONTROL_UPSTREAM_HOST`/`PORT`). NO copies
código entre `backend/` y `control/` en producción — son contextos de
build de Docker separados, código pequeño compartido se duplica a
propósito (mismo patrón que el frontend sin bundler).

## Comandos frecuentes

```bash
# Levantar todo el stack
docker compose up -d --build

# Health check
curl http://localhost/api/health

# Pruebas unitarias (mockeadas, sin DB real)
cd backend && npm test          # o: npx jest test/unit
cd control && npm test          # app de control, contenedor/paquete aparte

# Pruebas de integración (supertest, sin DB real)
npx jest test/integration

# Regresión contra MySQL real (requiere el stack levantado)
# OJO (punto 468): NO existe dentro del contenedor — backend/.dockerignore
# excluye scripts/. Correr desde el HOST con DB_* + MINIO_* de .env:
node backend/scripts/verificar-mysql.js   # (ver gotcha "verificar-mysql")

# MySQL HA (segmento 8, docker-stack.yml/Swarm — ver README, sección
# "MySQL en alta disponibilidad") — enganchar/verificar/promover réplica:
node backend/scripts/configure-replica.js
node backend/scripts/verify-replication.js
node backend/scripts/promote-replica.js

# node --check en cualquier archivo tocado, antes de dar un cambio por bueno
node --check backend/ruta/al/archivo.js
```

## Convenciones establecidas

- Nombres de variables/funciones y comentarios en **español**.
- Tablas nuevas en MySQL: `CREATE TABLE IF NOT EXISTS` con el esquema
  completo + revisión de `INFORMATION_SCHEMA.COLUMNS` antes de cualquier
  `ALTER TABLE ADD COLUMN` (para que `ensureSchema()` sea seguro de
  re-correr). Ver `backend/db.js`.
- Fechas: objetos `Date` de JS al escribir, `dateStrings: true` al leer
  (el frontend siempre recibe `"YYYY-MM-DD HH:MM:SS"` en UTC).
- Contraseñas con `crypto.scrypt` nativo — sin dependencias de compilación
  nativa.
- Sesión de cliente: cookie httpOnly firmada con HMAC, sin tabla de
  sesiones. Admin: HTTP Basic Auth de varios niveles (ver
  `backend/utils/auth.js`).
- Todas las páginas del frontend reutilizan `style.css` como base; los
  demás `.css` son extensiones, no reemplazos.
- **`.env` y `.env.example` (y cualquier variante `.env.*`) NUNCA van al
  repositorio** — regla global decidida por el usuario, 2026-10-19: ambos
  están en `.gitignore` sin excepciones; `.env.example` se quitó del índice
  y del árbol de `origin/main` (commit `4fc96b2`), aunque el archivo sigue
  en disco local y su contenido viejo permanece en el historial de 4 commits
  previos (sin secretos reales: solo `changeme_*`/`admin:admin`). Si algún
  día aparece trackeado de nuevo: `git rm --cached <archivo>` + commit,
  nunca `git rm` (eso lo borraría también del disco). Ver `PROJECT_STATE.md`
  punto 405.
- **`.env.example` tiene 7 secciones por dominio, con índice y tag de
  severidad al inicio** (punto 406, 2026-10-19, híbrido A+C elegido por el
  usuario entre 3 propuestas de IA): `01 Core` (REQUERIDO, arranque local
  mínimo) → `02 Seguridad y sesiones` → `03 Almacenamiento/MinIO` →
  `04 Red/CORS` → `05 App de control y multi-tenant` →
  `06 Alta disponibilidad MySQL/Swarm` (AVANZADO) → `07 Integraciones
  externas` (OPCIONAL). Una variable nueva se agrega a la sección de su
  dominio, nunca al final del archivo — y el índice de arriba se actualiza
  en el mismo cambio. Severidad = variable descomentada (activa hoy) es
  REQUERIDO; comentada es OPCIONAL (override de un default razonable) o
  AVANZADO (depende de una arquitectura aún sin efecto, ej. Swarm o
  multi-tenant por URL) — nunca marcar REQUERIDO algo que hoy vive
  comentado. Drift conocido sin corregir entre este archivo y
  `README.md` (contradicción de `ADMIN_USERS`/M-11, variables en una
  fuente que no están en la otra): ver punto 406, pendiente de decisión
  del usuario, no asumir cuál es la fuente de verdad.
- **Identidad de marca Clarvo = navy/cian, verificada contra el logo real
  (no contra una variable CSS)** — decisión del usuario, 2026-10-02, no
  negociable y sin excepción por superficie. Al proponer o tocar
  CUALQUIER color de marca/acento en mockups, Artifacts o código real de
  este proyecto: la fuente de verdad es `frontend/assets/logoDark.png` /
  `logoLight.png` (leer la imagen directo, o samplear píxeles con
  PIL/similar) — nunca asumir que una variable `--color-accent` existente
  ya es correcta SIN revisar si algo la sobreescribe. Verificado por
  muestreo de píxeles del logo: navy ≈ `#011339` (familia de
  `--color-accent:#03285B`/`--color-accent-dark:#0B1320`), cian
  ≈ `#00DBFC`/`#00E1FC` (familia de `#05DBF2`).
  **Estado real verificado 2026-10-02 (corrección de un error propio de
  esta misma sesión — ver abajo): el portal de cliente YA cumple.**
  `frontend/style.css` define `--color-accent:#0F6E5D` (verde) en
  `:root`, pero **`frontend/portal.css` (`.portal-body`) y
  `frontend/auth.css` (`.auth-body`/`.auth-shell`) ya redefinen esas
  variables a navy/cian institucional** — mismo patrón de scope que usa
  `admin.css` con `.admin-body`. `dashboard.html`/`tickets.html`/
  `csf.html` llevan `<body class="portal-body">`, `login.html`/
  `restablecer.html` llevan `<body class="auth-body">` — los 5 renderizan
  correctamente en marca HOY, no es deuda pendiente. El verde `:root` de
  `style.css` es vestigial: solo se renderiza sin override en
  `mantenimiento.html` (y en el prototipo no construido
  `mi-cuenta-propuesta-visual.html`, que de todas formas ya usa navy a
  propósito). **Error propio de esta sesión, ya corregido**: una primera
  pasada documentó "todo el portal de cliente está fuera de marca" sin
  haber revisado `portal.css`/`auth.css`, solo `style.css` — quedó
  grabado así brevemente en esta sección, en la memoria de usuario
  (`feedback_paleta_admin_control_navy.md`) y en `pendientes.html`; los
  tres ya están corregidos. **Lección que sí se queda**: antes de
  calificar algo como "fuera de marca", revisar si una hoja de estilo
  posterior (`portal.css`/`auth.css`/`admin.css`) sobreescribe el token
  con scope — un `grep` de `--color-accent` en `style.css` sin revisar
  los demás `.css` del mismo elemento es una verificación incompleta, no
  una verificación. Páginas/código **nuevos** del portal de cliente deben
  seguir exactamente el mismo patrón (`class="portal-body"` +
  `<link rel="stylesheet" href="/portal.css">`), nunca inventar un scope
  nuevo ni copiar literalmente las variables `:root` de `style.css`.
  Historial completo de ambas correcciones (la de 2026-10-01 sobre
  admin/control, y la de 2026-10-02 sobre el portal de cliente) en la
  memoria `feedback_paleta_admin_control_navy.md`.
- **Tipografía unificada**: toda la app usa **una sola familia
  tipográfica — Inter** (`--font-body`/`--font-display` en `style.css`,
  `--font-display` alias de `--font-body`; `mantenimiento.html` replica el
  mismo par). No se mezcla serif/sans ni se introducen otras familias en
  ningún CSS/HTML nuevo — aplica a `/control` y al lado del cliente
  (portal, login, csf, tickets, dashboard) por igual. El sistema de temas
  por tenant (`backend/utils/tenantTema.js`, `control/utils/tenantTema.js`)
  queda congelado en esta default; si se reactiva, debe respetar esta
  regla.
- **Hover unificado**: mismo lenguaje en todo el sitio y apps —
  `background: var(--color-accent-soft)` + `border-color: var(--color-accent)`
  + `transition 0.15s ease` (ver `admin.css` bloque "Hover unificado" y
  `portal.css` `.tile:hover`). Respeta `prefers-reduced-motion: reduce`.
- **Cero emojis en todo el diseño** (directiva persistente, sin
  excepción y sin que haga falta pedirla de nuevo): ningún emoji real en
  HTML/CSS/JS de producción, correos, ni en propuestas/mockups/Artifacts
  de diseño. Todo indicador visual (estatus, acción, alerta) se construye
  con los SVG inline ya existentes en el sitio (estilo feather-like de
  `admin.js`/`admin.html`/`portal.js`) o, si es solo un punto de color,
  con un `<span>` `border-radius:50%` + `background` — nunca un carácter
  Unicode tipo "●"/"✓" ni un emoji real (incluye el rayo de "Verificar
  conexión ahora" en SMTP: SVG feather-like, nunca ⚡). Al homologar con un
  mockup que sí trae emojis/íconos de librería externa (Font Awesome, etc.), replicar
  la FORMA visual con los SVG propios del sitio, respetando el set de
  íconos ya en uso salvo que el usuario pida explícitamente cambiarlos.
- Después de cualquier cambio: `node --check` en los `.js` tocados +
  suite Jest existente sin regresiones + actualizar `PROJECT_STATE.md`.
- Antes de dar por "no disponible" una skill/herramienta mencionada por el
  usuario: revisar el catálogo de skills activas, luego `D:\cc`, luego el
  repositorio oficial — nunca asumir su función.
- **`--color-positive`/`--color-positive-soft` NO son variables CSS reales
  de este proyecto** (punto 384, 2026-10-09): el "verde positivo" del
  sitio (`#1FAE6B`/soft `#E4F6ED`) se pinta con el hex directo en cada
  sitio que lo usa (ver `.resumen-fin-utilidad-valor.es-positiva`),
  nunca con una custom property reutilizable — a diferencia de
  `--color-error`/`--color-warn`, que sí están definidas en
  `style.css:root`. `var(--color-positive)` sin un `, #1FAE6B` de
  fallback resuelve a nada (color inválido = atributo ignorado = sin
  color = invisible), bug real reproducido en el velocímetro/bullet
  chart de "Venta mínima" (arco verde y franja "Cubierto" invisibles).
  Al escribir código nuevo que necesite el verde positivo: usar el hex
  directo, igual que el resto del archivo — nunca asumir que existe una
  variable solo porque las otras 2 (error/warn) sí.

## Arquitectura en migración: multi-tenant

El proyecto migró de single-tenant a multi-tenant (>1000 usuarios,
múltiples empresas cliente, cada una con BD MySQL dedicada y URLs
`/<slug>` y `/<slug>/admin`). Plan completo de 9 segmentos, decisiones de
arquitectura ya aprobadas y su justificación: **`PROJECT_STATE.md`, punto
88** (arranque + segmento 1) **y punto 89** (segmento 2). El plan de 9
segmentos está **completo** — cualquier trabajo nuevo sobre esta
arquitectura es evolución posterior, no un segmento pendiente. Estado por
segmento:

- **Segmento 1** — BD de control + script de aprovisionamiento
  (`backend/scripts/provisionar-tenant.js` + `backend/utils/tenant.js`):
  hecho.
- **Segmento 2** — `backend/db.js` refactorizado a registro de pools por
  tenant + proxy `AsyncLocalStorage` + `ensureSchema(db)` parametrizado:
  hecho. `pool.query(...)` en código existente sigue funcionando sin
  cambios.
- **Segmento 3** — `backend/utils/tenantContext.js` (middleware que
  resuelve `req.tenant` desde `X-Tenant-Slug`; sesión de cliente con
  clave HMAC derivada por tenant vía HKDF en `authUsuario.js`; realm de
  Basic Auth con slug en `auth.js`): hecho.
- **Segmento 4** — `frontend/nginx.conf` con `location` por regex para
  `/<slug>/admin`, `/<slug>/(dashboard|tickets|login|csf)` y
  `/<slug>/api/*`; frontend tenant-aware; assets locales a rutas
  absolutas: hecho.
- **Segmento 5** — `backend/utils/storage.js`, almacenamiento migrado a
  MinIO/S3: hecho, validado contra MinIO real en segmentos posteriores
  (ver PROJECT_STATE.md punto 92 y validaciones de los puntos 138+).
- **Segmento 6** — `backend/scripts/cutover-tenant-piloto.js` (runbook
  para convertir la BD de un solo tenant en el primer tenant real): hecho,
  pero **nunca ejecutado en producción real** — el usuario debe correrlo
  él mismo, idealmente contra una copia/backup primero (PROJECT_STATE.md
  punto 93).
- **Segmento 7** — `backend/utils/adminAuditoria.js`, rate limits
  tenant-aware, anti-enumeración de tenants, cabeceras de seguridad,
  `Cache-Control: no-store`: hecho.
- **Segmento 8** — `docker-stack.yml` (Swarm), MySQL primario/réplica por
  GTID, scripts `configure-replica.js`/`promote-replica.js`/
  `verify-replication.js`: hecho, failover **manual** y lecturas **solo
  en el primario** (decisión de alcance, PROJECT_STATE.md punto 95).
  **Nunca desplegado contra un clúster Swarm real** — validar antes de
  producción, incluido un failover simulado.
- **Segmento 9** (FINAL) — `/control`, app cross-tenant para
  suspender/reactivar/dar de baja tenants existentes, solo perfil
  `'super'`: hecho. No incluye crear tenants nuevos (sigue siendo el CLI
  `provisionar-tenant.js`, requiere root de MySQL).
- **Segmento 9b** — `/control` movido a su propio contenedor
  (`control/`), auth solo `ADMIN_USERS`, invalidación de caché entre
  contenedores vía `POST /internal/cache-tenant/invalidar`
  (`INTERNAL_CACHE_SECRET`): hecho y validado con clics reales en
  navegador (PROJECT_STATE.md puntos 99-100).
- **Segmento 9c** — alta de empresa nueva desde `/control`
  (`POST /api/control/tenants`, estado `provisioning` → el CLI completa
  el aprovisionamiento físico): hecho, validado E2E con Playwright real
  (PROJECT_STATE.md puntos 101-102).

Las tres superficies de la app: portal de cliente (sin prefijo o
`/<slug>/...`), panel admin por tenant (`/admin` o `/<slug>/admin`), y
app de control cross-tenant super-only (`/control`, segmento 9). Todo
trabajo nuevo sobre esta arquitectura sigue el mismo protocolo
`addv-web-app` de analizar-proponer-confirmar-implementar.

**Aún sin validar contra infraestructura real de producción**: Docker
Swarm multi-nodo real (segmento 8), `/control` repartido en dos
servidores físicos distintos (segmento 9b), y el cutover real del
segmento 6. **Todavía no hay ningún tenant de producción real dado de
alta con tráfico real** salvo lo que el propio usuario haya provisionado
fuera de estas sesiones — confirmar estado actual en `PROJECT_STATE.md`
antes de asumir esto.

## Limitaciones conocidas de entornos de generación sin Docker/MySQL real

Ver la sección "Limitaciones de ESTE entorno de generación" en
`PROJECT_STATE.md` — en general: sin acceso a un MySQL/Docker corriendo,
la validación se limita a `node --check`, pruebas unitarias con mocks, y
trazado manual de queries. Cualquier cambio de esquema/queries debe
confirmarse corriendo `backend/scripts/verificar-mysql.js` contra MySQL
real antes de producción.
