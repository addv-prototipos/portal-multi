# AGENTS.md — Portal de Facturación ADDV (Clarvo)

Contexto operativo persistente para cualquier sesión de Codex que trabaje
en este repo. Este archivo es el **master prompt** para Codex — reglas,
protocolo, stack, convenciones y estado arquitectónico de alto nivel. NO
es el historial de features: para eso existen `PROJECT_STATE.md` (fuente
de verdad punto por punto, ~325+ entradas), `cmem.md` (respaldo manual
estilo claude-mem de las sesiones de Claude) y Claude Mem (observaciones
automáticas cross-sesión, solo lectura desde Codex). Para instrucciones de
instalación/operación, ver `README.md`.

**Si necesitas el detalle de una feature/bug pasado**: busca primero en
`PROJECT_STATE.md` por número de punto o palabra clave. Este archivo solo
debe crecer con reglas **nuevas y persistentes** (convenciones, gotchas,
decisiones de arquitectura), nunca con narrativa de "qué se hizo hoy" —
esa va a `PROJECT_STATE.md`.

## Protocolo de trabajo

Este proyecto opera bajo el protocolo `addv-web-app` (skill de Codex):
sitio corporativo/reputacional, flujo obligatorio **Analizar → Proponer →
Confirmar → Implementar** — no asumir requisitos ambiguos, no implementar
sin aprobación explícita del segmento, piso no negociable de UX/accesibilidad/
rendimiento/seguridad/Docker/pruebas unitarias/calidad de código. Mantener
siempre actualizados `PROJECT_STATE.md`, este archivo y `README.md`.

## opencode: agentes, memoria y espejo del protocolo

Decisión del usuario, 2026-11-06 — el repo también se trabaja con opencode,
bajo el MISMO protocolo y la misma fuente de verdad (código real +
`PROJECT_STATE.md` + `cmem.md`). Configuración versionable: `opencode.jsonc`
(`instructions: ["opencode.md"]`, `default_agent: "addv-orchestrator"`),
`opencode.md` (memoria operativa espejo de este archivo) y
`.opencode/agent/*.md` (`addv-orchestrator` primary; `claude-memory`,
`vultr-operator`, `skills-sync`, `project-auditor`, `docs-keeper` como
subagentes). Reglas: Claude Mem es solo lectura y NO sustituye `cmem.md`;
los secretos siguen viviendo en `.env`/`VULTR/prodDoc.html`; después de
cambiar `opencode.jsonc` o los agentes hay que REINICIAR opencode (no
recarga en caliente); si una regla persistente cambia, actualizar
`AGENTS.md` y `opencode.md` en el mismo cambio.

## Gobernanza de funcionalidades: todo módulo se mapea en Control (no negociable)

Decisión del usuario, 2026-10-01 — esta regla no se omite por ningún
motivo, en ninguna sesión futura (Claude o Codex).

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
   advertencia/checkbox-inhabilitado) se documenta y valida con el mismo
   criterio que el catálogo ya diseñado en
   `stitch/gobierno-funcionalidades/NOTAS.md`.

**Módulos nuevos ya mapeados con este patrón (23 nov 2026, local, sin
desplegar)**: Pedidos (`pedidos_habilitado`, dependiente de Ventas) y
"Clientes (CRM)" (`crm_habilitado`, sin dependencia, activo por default
salvo plan Solicita). Detalle completo en `CLAUDE.md`.

**Alcance: retroactivo y obligatorio, no solo hacia adelante.** Cubre
TAMBIÉN los módulos ya existentes, no solo los nuevos — ver histórico en
`PROJECT_STATE.md` punto 348.

**Estado real al 2026-10-02 (punto 352, CERRADO)**: Ventas, Gastos,
Inventarios, Auditoría, Proveedores, Reportes (4 sub-pestañas), Cuentas
por cobrar y Resumen financiero **ya están mapeados** con los 5
elementos obligatorios de arriba — el commit `31059c7` lo implementó de
hecho aunque su mensaje decía lo contrario, desincronizando esta
documentación del código real por un día. Verificar siempre el código
(`grep -c "requiereFeature("`, columnas de `ensureSchema.js`) antes de
asumir que algo "sigue pendiente" solo porque lo dice un commit message o
este archivo — exactamente el error que originó el punto 352. Validado
con Playwright real contra Docker/MySQL reales (`admin-plan-gating.spec.ts`
+ `control-planes-wizard.spec.ts`, 5/5). Catálogo de 12 reglas de
dependencia completo en `.trash/stitch/gobierno-funcionalidades/NOTAS.md`
(punto 414, 2026-10-23: reubicado desde la raíz — diseño ya implementado
y estable, confirmado por el usuario, sigue íntegro ahí para consulta).

**Mismo error, variante nueva (punto 369, 2026-10-04)**: "Marca propia /
Look & Feel" (switch real del wizard de `/control`) se dio por
no-implementado porque se grepeó `marca_propia` — el nombre real es
`marcaLookfeelHabilitado` (columna `marca_lookfeel_habilitado`, punto
244, ya gatea `marca_logo_url`/`tema_json`, 1177 tests detrás). Al
buscar si un flag "ya existe", grepear el NOMBRE REAL en código, nunca
solo la frase en español de la UI.

## Reglas persistentes de coordinación

- **Piso de pruebas aritméticas/contables por giro** (decisión explícita
  del usuario, 30 dic 2026): cualquier cambio que toque una suma de
  línea, subtotal, total, corte de caja, balance, promedio, proyección,
  IVA, descuento o utilidad debe traer pruebas de regresión y
  consistencia contra **los 9 giros de negocio soportados**
  (`MODOS_VENTA_VALIDOS_ADMIN`: `producto`, `servicio`, `farmacia`,
  `abarrotes`, `eventos`, `salon`, `bebidas`, `refaccionaria`,
  `materiaprima`), no solo el giro donde se originó el requerimiento —
  precedente: el bug de coma de miles se corrigió 3 veces (puntos
  552/555/556) por no grepear los 9 giros desde el principio. Ver
  CLAUDE.md para el detalle completo.
- **Playwright para pruebas funcionales y propuestas visuales** (decisión
  del usuario, 2026-10-02): toda prueba funcional se ejecuta con
  Playwright (E2E real contra Docker+MySQL reales), y toda propuesta
  visual antes/después se muestra al usuario mediante capturas de
  Playwright — nunca solo descripción en texto ni mockups estáticos.
- Después de cualquier cambio relevante de código, arquitectura,
  operación, pruebas, decisiones de producto o estado del proyecto:
  actualizar siempre `PROJECT_STATE.md`, `CLAUDE.md`, `pendientes.html` y
  este archivo antes de cerrar el trabajo. Si la sesión tiene acceso de
  escritura a Claude Mem, registrar también ahí la decisión/estado para
  que futuras sesiones de Claude y Codex se coordinen sin depender del
  historial del chat; si solo hay acceso de lectura, dejar constancia
  explícita en estos archivos.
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
  (`frontend/admin.js`, duplicado en `frontend/control.js`) inyecta el
  archivo soltado en el `input` real vía `const dt = new DataTransfer();
  dt.items.add(archivo); input.files = dt.files;` — asignar `.files` por
  JS NUNCA dispara `'change'`, así que el código de submit que YA leía
  `input.files[0]` sigue funcionando sin tocarlo. Cualquier `.focus()`
  que antes apuntaba al input ahora debe apuntar al `.dropzone`
  (`tabindex="0"`) — un input `hidden` nunca recibe foco.
- **Validar que un correo "exista" gratis, sin librería/servicio
  externo: solo hay un nivel honesto (punto 562, 29 dic 2026)** —
  confirmar el REGISTRO MX del dominio (`dns.promises.resolveMx`, nativo
  de Node, cero dependencia). Nunca confirma que la CUENTA exista
  (Gmail/Outlook/Yahoo responden "OK" a cualquier buzón a propósito).
  `dominioTieneMX()` (`backend/utils/validate.js`) falla ABIERTO ante
  cualquier error que no sea `ENOTFOUND`/`ENODATA` — mockear `dns` en
  los tests o la suite hace consultas DNS reales.
- **`control_tenants.tenants.es_demo` (punto 530, "Cuenta de
  demostración" de `/control`) NO es un flag de gobierno de
  funcionalidades** — es puramente administrativo/de reporting, nunca
  gatea nada dentro de la propia app del tenant. Solo filtra 2 archivos
  de `control/utils/` (`financieroResumen.js` y `reporteCupones.js`, con
  `WHERE/AND es_demo = 0` o `LEFT JOIN`). Un agregado cross-tenant nuevo
  sobre dinero/crecimiento real replica el mismo filtro — nunca se
  propaga a `backend/` ni a `requiereFeature()`.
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
  bloquea la automatización de navegador por completo y no lo captura un
  handler de diálogos JS** (punto 487, 2026-11-07): al probar cualquier
  flujo que llame `window.print()` con automatización, el diálogo de
  impresión del navegador congela el renderer (timeout de evaluación,
  dialog handlers de `alert`/`confirm`/`prompt` no lo ven porque no es ese
  tipo de diálogo). Única salida confirmada: cerrar la pestaña y abrir una
  nueva (pierde sesión, hay que loguear de nuevo). Patrón correcto para
  validar HTML/CSS de impresión sin bloquear la sesión: parchar
  `window.print = function(){ ... }` a no-op ANTES de cualquier clic real
  — así el clic dispara el flujo completo (incluida la construcción del
  HTML/CSS inyectado) sin abrir el diálogo nativo, y se puede inspeccionar
  el DOM después con tranquilidad.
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
  nuevo que el endpoint empiece a importar y usar de verdad — en este
  caso también hubo que mockear `utils/claveProdServ` completo, para que
  ese test siga aislado de la lógica real del catálogo.
- **Bind-montar un archivo que no existe todavía en el host crea un
  DIRECTORIO vacío en su lugar — monta siempre el directorio contenedor,
  nunca el archivo suelto** (punto 479, 2026-11-06): al exponerle a
  Kerberos el log de limpieza de Docker (solo lectura, mismo criterio que
  el socket de Docker), montar el `.jsonl` directo revienta en silencio
  si no existe todavía en el host en el primer deploy — Docker crea un
  directorio fantasma con ese nombre y el archivo real que se escriba
  después queda tapado, sin ningún error visible. Montar siempre el
  DIRECTORIO completo (`/var/log/clarvo-limpieza:/var/log/clarvo-limpieza:ro`),
  nunca el archivo individual — un directorio bind-montado sí se crea
  bien solo si no existe. Mismo criterio aplica a cualquier archivo que
  un proceso vaya a escribir DESPUÉS de que el contenedor lector ya esté
  corriendo. **Kerberos sigue de solo lectura** — nunca ejecuta la
  limpieza él mismo, solo lee el log que escribe `VULTR/limpieza-docker.sh`.
- **Un `<select>`/`<input>` propio metido DENTRO de `<div class="field">`
  hereda las reglas globales de ese contenedor por especificidad, no por
  intención** (punto 475, 2026-11-05, espejo de la nota en CLAUDE.md):
  `.field select`/`.field input` (`style.css`, width:100%, chevron SVG de
  18px, padding 11px) es 1 clase + 1 elemento (especificidad 0-1-1) —
  cualquier clase propia de 1 sola clase (ej. `.gastos-categoria-tipo`,
  pensada para un select pequeño tipo badge) pierde ese empate aunque
  esté definida DESPUÉS en el archivo, porque el orden en CSS solo
  desempata especificidad IGUAL. Bug real: el select Fijo/Variable de
  cada fila del panel "Categorías" (Gastos) vivía anidado dentro del
  mismo `<div class="field">` que el select "Categoría" de arriba — se
  estiraba a ancho completo, empujando el nombre de la categoría a 0px
  de ancho (invisible). Fix: subir especificidad calificando con la
  clase padre real (`.gastos-categoria-fila .gastos-categoria-tipo`, 2
  clases) y repetir EXPLÍCITAMENTE cada propiedad que la regla global
  toca (`appearance`, `background-image`, `width`, `padding`) — no basta
  con ganar en las propiedades que la clase propia ya declaraba. Antes
  de dar por "ya tiene su propio estilo" cualquier `<select>`/`<input>`
  dentro de un `.field`, verificar el nesting real en el HTML.
- **Rebuild que no se refleja**: `docker compose build <servicio>` a
  veces no recoge cambios de archivo — usar `--no-cache` seguido de
  `up -d --force-recreate <servicio>` cuando un cambio no aparece al
  probar.
- **`docker compose restart <servicio>` nunca re-lee `env_file`/`.env`**
  (punto 403, hallazgo M-11, 2026-10-16): solo reinicia el proceso
  dentro del contenedor YA existente — un cambio en una variable que
  viene de `env_file:` (o de la interpolación `${VAR}` del `.env` host)
  necesita `up -d --force-recreate <servicio>` (o un rebuild real) para
  tomar efecto. Confirmado real al probar la persistencia de
  `admin-users.env`: `restart` seguía viendo el valor viejo, `--force-recreate`
  sí vio el nuevo.
- **La automatización de navegador NO puede abrir `file://`** (punto en
  curso, 2026-10-16, confirmado con la extensión de Claude in Chrome —
  revisar si aplica igual a la herramienta de navegador que use Codex):
  afecta sobre todo a `pendientes.html` (vive en el repo, nunca servido
  por nginx, se abre siempre como archivo local) — su `localStorage` de
  checks no es legible por automatización de navegador; si se necesita
  leerlo, pedirle al usuario el botón "Copiar estado" y que pegue el
  resultado, nunca intentar navegar ahí directo.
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
- **Caché de navegador**: tras un rebuild de frontend, forzar
  `Ctrl+Shift+R` — el navegador sirve HTML/CSS viejo desde disco.
- **Modales anidados**: un modal de confirmación/escáner abierto DESDE
  otro modal ya abierto puede quedar invisible si comparten
  `z-index` — dar más z-index al hijo (patrón ya resuelto en
  `#confirm-modal-overlay`/`#scanner-modal-overlay`, ambos en 70).
- **Pruebas de responsive**: replicar el `@media` real y su breakpoint
  exacto en el arnés de prueba — angostar solo `body{max-width}` no
  cambia `window.innerWidth` y no dispara el `@media` real.
- **`setFieldError(id)`** ya antepone `"error-"` internamente — nunca
  volver a prefijarlo en el call site (bug repetido varias veces).
- **Fechas "hoy/mes" por zona horaria** (punto 371, 2026-10-05): nunca
  construir la ventana local con `Date.UTC(...)` ni usar
  `toISOString().slice(0,10)`/`CURDATE()` como si fueran la fecha del
  tenant — con México en UTC−6 la ventana "hoy" se corre 6 h y **toda
  venta registrada a partir de las 18:00 desaparece de la tarjeta "Ventas
  hoy"**. Fuente de verdad: `backend/utils/limitesPeriodo.js`, con dos
  familias — `instantes.*` (Date UTC de medianoche local) para columnas
  `DATETIME` en UTC (`fecha_compra`, `creado_en`) y `fechas.*`
  (`'YYYY-MM-DD'`) para columnas `DATE` (`gastos.fecha`); elegir la
  equivocada desplaza el día o el inicio del mes. Detalle y 5 sitios
  hermanos aún sin corregir (que requieren aprobación): `PROJECT_STATE.md`
  punto 371.
- **Máximo de imagen = un solo valor global, en BD, no en env** (punto
  370, 2026-10-06): tabla `ajustes_globales` (clave/valor, en
  `control_tenants`, clave `imagen_max_mb`, default 2, rango 1-20) es la
  única fuente de verdad para producto/foto de ticket/logo de
  ticket/logo de marca/favicon. `control/utils/ajustesGlobales.js`
  lee/escribe; `backend/utils/ajustesGlobales.js` solo LEE, vía
  `obtenerPoolControl()` con caché de 45s — nunca HTTP a `control` para
  esto. `MAX_FILE_SIZE_MB` sigue viva sin tocar para subidas NO imagen
  (CSF PDF, comprobante de Gastos, factura ZIP, CSV/XLSX). **Gotcha ya
  corregido, no repetir**: el límite de `express.json()` (backend Y
  control, ambos `30mb`) debe escalar junto con `IMAGEN_MAX_MB_MAX` (hoy
  20 en `backend/utils/ajustesGlobales.js`) — un archivo de 20 MB en
  base64 pesa ~27.4 MB de texto, y sin este margen el body se rechaza
  antes de llegar a la validación de tamaño real.
- **Contraste WCAG en JS: nunca quitar el `#` al hex antes de medir
  luminancia** (punto 373, 2026-10-06): `luminancia(hex)` lee los canales
  con `hex.slice(1,3)/(3,5)/(5,7)` — asume el `#` en posición 0 (mismo
  patrón en `backend/utils/tenantTema.js`, `control/utils/tenantTema.js`
  y el nuevo `frontend/marcaTemaEditor.js`). Un `contraste(a,b)` que hace
  `a.replace('#','')` ANTES de llamar a `luminancia()` corre los índices
  un lugar y calcula un contraste distinto al real — bug real encontrado
  en `marcaTemaEditor.js`: el aviso "en vivo" marcaba inválido un par que
  sí pasaba AA. El backend nunca tuvo el bug; solo la validación
  duplicada del cliente divergió en silencio. Verificar con un par
  conocido (`#0F6E5D` vs `#ffffff` ≈ 5.8:1) o un E2E real, nunca asumir
  que copiar la fórmula de otro archivo ya la deja correcta.
- **`theme.js` es el chokepoint del frontend para comportamiento por
  tenant** (punto 374, 2026-10-06): un override de página completa (ej.
  "portal desactivado") se agrega ahí, no repetido en cada script —
  mismo principio que `requireUserAuth` en el backend. Al tocarlo:
  nunca aplicar un override de portal de cliente a `/admin` aunque
  `theme.js` también corra ahí (`RUTAS_PORTAL_CLIENTE` vs
  `RUTAS_PAGINA_MULTITENANT`, listas separadas a propósito); y verificar
  que la lista de rutas cubra TODAS las páginas que de verdad cargan el
  script — `mi-cuenta.html` ya lo cargaba pero faltaba en la lista,
  nunca pintaba tema ahí (gap preexistente, cerrado al necesitarlo
  directo). Exponer un dato antes oculto (ej. correo real de contacto)
  solo cuando el caso de uso lo necesita de verdad — condicionar la
  exposición al estado relevante, no aflojar el campo para todos.
- **Detección de "página de portal de cliente" por path: la raíz pelada
  `/` cuenta como 0 segmentos** (punto 375, 2026-10-07):
  `paginaEsPortalCliente()` en `theme.js` partía el pathname y solo
  reconocía rutas con nombre (`/login`, etc.) — nginx sirve `login.html`
  tanto en `/login` como en la raíz `/` (catch-all), pero `/` no tiene
  ningún segmento nombrado. Cualquier chequeo nuevo por path debe cubrir
  explícitamente el caso de 0 segmentos.
- **Flag de tenant vs. flag de sitio base: dos tablas distintas, nunca
  intercambiables** (punto 375): un flag de tenant vive en
  `control_tenants.tenants` (columna propia); un flag de sitio base vive
  en `configuracion_global` dentro de `configuracion`
  (`backend/utils/config.js`) — **nunca** en
  `control_tenants.ajustes_globales` (esa tabla es solo el máximo de
  imagen del punto 370). Verificar la tabla correcta antes de dar un
  estado por "limpio".
- **nginx intercepta 502/503/504 globalmente** (`error_page 502 503 504`
  → `mantenimiento.html`) — cualquier error real de la API debe responder
  **500**, nunca 502/503/504, o se disfraza de "sitio caído".
- **CSP y `blob:`/`data:`**: `default-src 'self'` NO cubre esos schemes
  para `img-src`/`frame-src` — declararlos explícitos
  (`img-src 'self' data: blob:`, `frame-src 'self' blob:`) si se usan
  imágenes/iframes con blob URLs.
- **Whitelist de extensiones estáticas en nginx**: `frontend/nginx.conf.template`
  (y su espejo `hostinger/frontend/nginx.conf.template`) tiene un `location`
  con regex explícito de extensiones cacheables
  (`\.(?:svg|png|jpg|jpeg|webp|woff2?)$`) — cualquier extensión nueva de
  asset que NO esté en esa lista cae al catch-all anti-enumeración de
  tenants (`return 404;`, el primer segmento del path se confunde con un
  slug) y sirve 404 plano aunque el archivo exista en el contenedor.
  Antes de dar un asset por "mal servido", revisar esta lista además de
  nginx.conf/Dockerfile/caché de navegador.
- **`ensureSchema()` corre en cada restart/deploy** — cualquier backfill o
  valor forzado debe ser CONDICIONAL (solo si el dato está en un estado
  viejo conocido), nunca incondicional, o revierte en silencio datos
  legítimos ya guardados en producción. **Esto SOLO aplica al pool base**
  — las bases `tenant_*` de tenants YA aprovisionados nunca se vuelven a
  migrar solas: `ensureSchema(poolTenant)` solo se invoca una vez, desde
  `/internal/activar-tenant/:slug`, al momento del aprovisionamiento.
  Cualquier tabla/columna nueva agregada a `ensureSchema()` no aparece en
  la base de un tenant ya existente hasta reinvocar ese endpoint con
  `X-Internal-Secret` (idempotente) — en producción real con tenants
  activos, esto es un paso de deploy obligatorio que un `docker compose
  up` normal no cubre. **Incidente real (punto 526, 27 nov 2026)**: el
  tenant `mas-computo` se quedó sin `pedidos`/`pedido_historial` del
  punto 508 — Pedidos y CRM reventaron en producción con
  `ER_NO_SUCH_TABLE` pese a que el flag `pedidos_habilitado` seguía en
  `1`. Script de prevención ya listo: `VULTR/sincronizar-esquema-tenants.sh`
  (reinvoca el endpoint para todos los tenants `activo`) — correrlo es
  paso obligatorio de deploy documentado en `VULTR/README-VULTR.md`
  después de cualquier cambio a `ensureSchema()`.
- **Candado de feature-flag por tenant**: `backend/utils/requiereFeature.js`
  (punto 347) — responde **404, nunca 403**, un tenant sin el módulo se
  comporta como si la ruta no existiera (mismo criterio que la
  anti-enumeración de tenants). `server.js` NO tiene routers modulares por
  feature (son rutas sueltas en un solo archivo) — el candado se inserta
  ruta por ruta, nunca con un `app.use(prefijo, ...)` único. **Siempre
  ANTES de `requireAdminAuth`/`requireUserAuth`** en la cadena de
  middlewares, nunca después — si no, el 404 solo se ve con credenciales
  válidas, revelando que el módulo existe a quien no las tiene.
  **Backend-only no es suficiente**: el frontend también debe ocultar la
  entrada (tile/botón/campo) que llevaría ahí. Antes de dar un módulo por
  "ya gateado", revisar las 3 capas: ruta bloqueada (`requiereFeature`),
  menú/tile oculto, y cualquier formulario de alta que capture datos
  específicos de ese módulo.
  **Nunca compartir una ruta entre dos superficies con flags de gobierno
  distintos**: cada pestaña de Reportes tiene su propio flag que apaga
  esa pestaña sin tocar el módulo del que depende — si la ruta que la
  alimenta también sirve a OTRA vista (ej. un botón dentro de
  Ventas/Gastos), apagar la pestaña de Reportes rompe esa otra vista de
  encima. Caso real detectado (no corregido, fuera de alcance, punto
  361): `POST /api/admin/reportes/corte` sirve a la vez el botón "Corte
  del día" de Ventas y "Reporte por rango" de Reportes → Cortes, con
  AMBOS flags en la misma ruta. El patrón correcto (ya usado para
  "Estado de tickets", que a propósito NO reutiliza
  `GET /api/admin/tickets`) es una ruta dedicada por pestaña cuando hay
  riesgo de compartirla con otra vista.
- **Playwright: overlay/popup asíncrono que aparece en cualquier
  momento** (punto 362) — un check puntual tipo
  `if (await locator.isVisible().catch(() => false)) await locator.click()`
  solo cubre el instante en que se ejecuta; si el overlay llega por un
  fetch que resuelve después (ej. "Tickets nuevos por facturar"), puede
  aparecer entre ese check y el siguiente clic y quedar bloqueando el
  resto del test sin que nada lo vuelva a cerrar. Usar
  `page.addLocatorHandler(locator, handler)` para overlays con esta
  condición de carrera — Playwright lo descarta solo, automáticamente,
  justo antes de cualquier acción que quedaría bloqueada, sin importar
  cuándo aparezca.
- **Playwright en este entorno: chromium NO instalado + transiciones a
  medio camino** (punto 400, 2026-10-14): los binarios de chromium no
  existen aquí — usar `--channel msedge` (Edge del sistema) en el CLI, o
  `chromium.launch({ channel: 'msedge' })` en scripts con
  `playwright-core` instalado en un temporal FUERA del repo (nunca en el
  `node_modules` del proyecto). Y al capturar pantallas justo después de
  un clic, esperar ~400 ms: cualquier `transition` de 150 ms dispara el
  screenshot a medio camino y un estado a medio pintar se confunde con
  un bug de estilos (falso positivo de `aria-pressed`/colores).
- **Desincronización MySQL/`.env`**: MySQL solo aplica las credenciales
  de `.env` en la PRIMERA inicialización del volumen — editar `.env`
  después desincroniza contra el password real ya grabado. Runbook en
  memoria `project_mysql_credential_desync_prod.md`; preflight ya
  integrado en `hostinger/actualizar.sh`.
- **`db_host` mal grabado**: correr un script de aprovisionamiento con
  `DB_HOST=127.0.0.1` desde el host graba ese valor en
  `control_tenants.tenants.db_host` — el backend (dentro de Docker)
  necesita `mysql`, no `127.0.0.1` (bug recurrente, corregir con
  `UPDATE` + restart de `backend`).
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
- **Tooltip único**: todo el sitio usa un solo componente
  (`[data-tooltip]`/`.campo-ayuda`, `inicializarTooltips()`) — sin build
  step, se duplica manualmente por archivo (`admin.js`/`control.js`/
  `login.js`). Portar ahí, nunca reinventar un popover nuevo.
- **Cero emojis** en producción, correos y también en
  propuestas/mockups/Artifacts de diseño — sustituir por los SVG
  feather-like ya usados en el sitio o un `<span>` circular de color.
- **`backend/` y `control/` son builds de Docker separados** — nunca
  copiar código entre ellos en producción; código pequeño compartido se
  duplica a propósito (mismo patrón que el frontend sin bundler).
- **`hostinger/` y `VULTR/` NO son parte del producto, son herramientas de
  despliegue — SIEMPRE ignorarlas en análisis de calidad** (decisión del
  usuario, 2026-10-22 punto 412 y reafirmada 2026-10-29 punto 448 de
  PROJECT_STATE.md): ambas son carpetas **temporales de despliegue**,
  reescribibles y regenerables por completo. `hostinger/` es el paquete
  para `yt.addv.com.mx` (VPS de pruebas en Hostinger); `VULTR/` es la
  documentación/operación del despliegue productivo real en Vultr
  (`clarvo.mx`, punto 442 — ambos archivos suelen estar gitignored).
  Consecuencias en CUALQUIER auditoría, métrica o informe estilo
  SonarQube:
  1. **Nunca contar sus archivos/líneas** en las métricas del producto.
  2. **Un desfase contra su fuente nunca es un hallazgo del producto**
     (ni code smell, ni deuda, ni condición de Quality Gate) — es un
     paso del proceso de deploy.
  3. Si se mencionan, es solo como "artefacto de deploy verificado/no
     verificado", nunca dentro del alcance del código analizado.
  El alcance del producto es SIEMPRE: `backend/`, `control/`,
  `frontend/` y `docker/`. Sincronizar `hostinger/`/`VULTR/` por
  CONTENIDO tras cualquier sesión relevante, nunca `git add`.
- **Credenciales angostas cross-tenant** (`control_app`): sin
  `REFERENCES`/`DELETE` en tablas de otros tenants — usar soft-delete en
  vez de FK/DELETE físico en cualquier tabla cross-tenant.
- **Inputs numéricos**: asignar `.value =` a un `<input type="number">`
  sanea silenciosamente valores intermedios inválidos (efecto que NO
  ocurre con tecleo real) — validar con tecleo real, nunca con
  asignación directa.
- Antes de dar por "no disponible" una skill/herramienta mencionada por
  el usuario: revisar el catálogo de skills activas, luego `D:\cc`,
  luego el repositorio oficial — nunca asumir su función.
- **Unicidad de `usuarios.email`: acotada a `perfil='cliente'`, nunca
  global** (punto 377): dos cuentas cliente nunca comparten correo, pero
  un admin (`administrador`/`fiscal`/`ventas`/`inventario`) sí puede
  compartir correo con un cliente — admin nunca usa correo para login
  (usa `rfc` como usuario). Toda query sobre `usuarios` por `email` debe
  llevar `AND perfil = 'cliente'` cuando es del lado cliente (candado de
  `PUT /api/mi-cuenta`, login `POST /api/auth/login`, desplegable de
  Ventas, check de "cliente ya registrado" en ordenes-compra) — omitirlo
  en login es grave: puede traer la fila ADMIN en vez de la CLIENTE
  (orden de MySQL no garantizado) y el cliente recibe "contraseña
  incorrecta" con su contraseña correcta (bug real, corregido en el punto
  377). Pendiente a propósito: `POST /api/auth/recuperar` sigue sin este
  filtro.
- **Tarjeta nueva en Configuraciones (`/admin`): 3 registros obligatorios
  en `frontend/admin.js`** (punto 378): el nav
  `.config-modal-nav-item[data-tarjeta="..."]` solo funciona si la
  tarjeta está en `CONFIG_SECCIONES` (si falta, el clic no hace nada —
  tarjeta oculta para siempre aunque el HTML esté perfecto),
  `GRUPOS_CONFIG_NAV` (oculta el título del grupo si ninguna hija es
  visible) y `tarjetasConfigPermitidas` por perfil en
  `RESTRICCIONES_PERFIL`. Además: una tarjeta que ES ELLA MISMA el
  interruptor de un flag nunca debe tener entrada en
  `PLAN_GATE_TARJETA_CONFIG` con ese mismo flag — se escondería a sí
  misma al apagarse, sin forma de volver a encenderla desde la UI (mismo
  motivo por el que "Portal de clientes" vive en Mi Cuenta en vez de
  dentro de `global-config-card`, punto 375).
- **Vista nueva del sidebar de `/admin`: mismo patrón de 3 registros,
  sistema HERMANO del de tarjetas de Configuraciones** (punto 379):
  `mapaNavPorVista()`, `GRUPOS_SIDEBAR_NAV`, `vistasPermitidas` por
  perfil en `RESTRICCIONES_PERFIL` — más las 2 líneas en
  `cambiarVistaPrincipal()` y el `if (vista === 'X') cargarX();`. No es
  el mismo checklist que una tarjeta de Configuraciones — son dos
  sistemas paralelos.
- **`.algo[hidden]{display:none}` explícito es obligatorio en cualquier
  clase nueva con `display` distinto de `none`** (punto 379): el
  atributo `hidden` se cancela si una regla de autor le da `display` a
  esa clase con la misma especificidad (mismo principio que
  `.admin-notif-dot`/`.admin-notif-empty` en `admin.css`).
- **Carpeta `calidad/` (punto 414, 2026-10-23)**: informes tipo SonarQube
  (`eval.html`, `sonar*.html`) viven ahí, no en la raíz — moverlos con
  `git mv` no rompe nada, se citan solo como texto en comentarios. Un
  informe nuevo de esta familia se crea directo dentro de `calidad/`.
- **`uploads/` (raíz) era bind mount vestigial, movido a `.trash/`**
  (punto 414): desde MinIO (segmento 5), los `multer(...)` usan
  `memoryStorage` — nada leía/escribía esa carpeta. `docker-compose.yml`
  sigue con el bind mount sin tocar (fuera de alcance, Docker recrea la
  carpeta vacía si falta). `webp/` (módulo de compresión aislado, punto
  400, nunca integrado) y un `test-results/` suelto en la raíz también se
  movieron a `.trash/` en el mismo punto.
- **El servicio S3 de `docker-compose.yml` ya NO es MinIO — es Garage**
  (punto 415): las 3 vías gratuitas de MinIO (quay.io, bitnami, binario
  directo) cerraron el mismo día. `backend/utils/storage.js` no cambió
  (mismas variables `MINIO_*` + `MINIO_REGION=garage` nueva). El bucket/
  access key los crea `garage-init` (`docker/garage-init/`, solo REST
  contra el puerto admin 3903) antes de que `backend` arranque. Solo
  `docker-compose.yml` (desarrollo local) — `hostinger/` sin tocar.
- **Bug de orden en `control/server.js:iniciar()`, invisible hasta un
  wipe 100% de Docker**: `asegurarColumnasCicloVidaTenant()` corría antes
  que `asegurarTablasSucursales()`, pero depende de una columna
  (`grupo_sucursal_id`) que crea esta última. Ya corregido (orden
  invertido). Verificar siempre el orden real en `iniciar()` al agregar
  una función nueva a `ensureSchema.js` que dependa de columnas de otra.
- **`mysql-control` no publica puerto al host** — para correr
  `provisionar-tenant.js` desde el host tras un wipe completo, usar un
  `docker-compose.override.yml` temporal con `127.0.0.1:3307:3306` solo
  en `mysql-control`, y borrarlo al terminar.
- **Bloqueo por suscripción (punto 417): `adminPerfil === 'super'` ≠ "el
  super admin real"** — `api_credencial`/`api_clave` también reciben ese
  perfil pero SÍ deben bloquearse. Filtrar por `adminMecanismo ===
  'admin_users'` (mismo mecanismo que `/control`), nunca por
  `adminPerfil`. `suscripcion_estatus = NULL` nunca bloquea (regla
  no-retroactiva) — ver `backend/utils/auth.js:finalizarAutenticacionAdmin`.
- **Columna nueva en medio de un `UPDATE ... SET` rompe tests que
  indexan parámetros por posición** — agregar columnas siempre al final
  de la lista, nunca intercaladas (ver `tenantSuscripcion.js`).
- **Cambio de suscripción vía `/control` necesita invalidar la caché
  del backend** (punto 417 addendum): `actualizarSuscripcionTenant()`
  debe llamar `notificarInvalidacionCache(slug)` (mismo patrón que
  `tenantMarca.js`/`tenantTema.js`/`tenantEdicion.js`), o un cambio de
  estatus tarda hasta `CACHE_TTL_MS` (45s) en reflejarse en `/admin`.
- **`PUT /api/admin/usuarios/:id/password` ya no pide la contraseña del
  operador** (punto 418 — reemplaza M-09): confundía resetear la
  contraseña de OTRO usuario pidiendo la PROPIA. Compensación: bitácora
  de auditoría de `/api/admin`. `PUT /api/admin/mi-cuenta/password`
  (autoservicio) no cambió, sigue pidiendo la actual.
- **"Cuenta raíz/maestra" (`usuarios.es_cuenta_raiz`, punto 418)**:
  única por tenant/sitio base, solo perfil `administrador`, exclusiva.
  Es quien ve "Datos de pago" en Mi Cuenta junto con `admin_users`
  (acceso total ya documentado). Backfill de la columna es CONDICIONAL
  (solo al crearse, nunca en cada restart).

- **Vista sin sidebar** (`#vista-metodo-pago`, punto 418): no toda vista
  necesita `mapaNavPorVista`/`GRUPOS_SIDEBAR_NAV` — si solo se entra
  desde un botón, basta `els.vistaX.hidden = vista !== 'x'` dentro de
  `cambiarVistaPrincipal()` + el botón llamando esa función directo.
- **Nunca inventar un monto en pantallas de pago, ni en mock** (punto
  418): precio real de `control_tenants.planes.precio_mensual/anual`,
  expuesto en `empresa.suscripcion.precioMensual/precioAnual` — null si
  no hay precio capturado, nunca relleno.
- **Un bloqueo de plan/negocio no se pinta como error de campo** (punto
  424, 2026-10-25): un `codigo` propio en un 400 (ej.
  `CUOTA_USUARIOS_EXCEDIDA`) que señala un límite de plan se redibuja
  como banner independiente (`.field-error.aviso-cuota` en `admin.css`,
  `--color-warn`, nunca `--color-error`) con CTA real, no texto plano en
  el mismo `.field-error` que un typo de RFC. Patrón:
  `mostrarAvisoCuotaUsuarios()` en `frontend/admin.js`.

- **Stripe: los planes NUNCA viven como Product/Price en el catálogo de
  Stripe** (punto 425): cada Checkout Session
  (`control/utils/stripePagos.js`) arma el precio al vuelo con
  `price_data`/`product_data` inline usando el precio real de
  `control_tenants.planes` — Stripe nunca es la fuente de verdad del
  precio. Excepción real: los cupones sí son objetos reales de Stripe
  (`stripe.coupons`/`stripe.promotionCodes`), por eso el reporte de
  cupones cruza contra la API, no solo la BD.
- **`payment_method_types` ya no se acepta en Checkout Sessions** —
  Stripe gobierna métodos de pago 100% desde su Dashboard; el parámetro
  revienta con `StripeInvalidRequestError`.
  `stripe.promotionCodes.create()` tampoco acepta `coupon: id` plano,
  forma real: `promotion: { type: 'coupon', coupon: id }` (verificar
  contra el `.d.ts` instalado si la librería se actualiza, no asumir).
- **Sin `stripe listen`, el webhook nunca llega en local** (punto 430):
  Stripe no alcanza `localhost` desde sus servidores. Correr
  `stripe listen --forward-to localhost:8088/api/control/webhooks/stripe`
  antes de pagar, o reenviar el evento real firmado a mano
  (`stripe.webhooks.generateTestHeaderString`) al puerto interno 4001 de
  `control` si el pago ya se hizo sin listener.
- **CFDI real se emite a mano por el portal del SAT, por el NETO real que
  llega a la cuenta de Clarvo — ya no por lo que el cliente pagó ni por
  precio de catálogo** (punto 480, 2026-11-06, reemplaza el criterio del
  punto 477 — ese ya usaba el invoice real pero el BRUTO, sin restar la
  comisión que Stripe retiene por procesar el cobro). Decisión explícita
  del usuario: lo que Stripe retiene no llega a Clarvo, no se factura.
  `montoRealInvoiceTenant(slug, invoiceId, db)`
  (`control/utils/facturacionClarvo.js`) regresa
  `bruto − descuento(cupón) − comisiónStripe` — la comisión real sale de
  `charge.balance_transaction.fee`/`.net` (`obtenerComisionStripe()`,
  solo resoluble si la invoice ya está pagada). Sin comisión resoluble
  se cae al bruto en vez de bloquear el CFDI. "Ver recibo" ahora muestra
  2 cifras a propósito: "Total cobrado (tu banco)" (bruto) y
  "Total facturado (tu CFDI)" (neto) — nunca una sola, o el recibo
  contradice el estado de cuenta real del cliente.
- **Stripe rechaza expand anidado de más de 4 niveles** (punto 480,
  confirmado real): para llegar del Invoice a su comisión hacen falta 2
  llamadas encadenadas — `invoices.retrieve(id, {expand:
  ['payments.data.payment.payment_intent']})` (4 niveles) y luego
  `paymentIntents.retrieve(piId, {expand:
  ['latest_charge.balance_transaction']})` (2 niveles) — nunca una sola
  con todo el camino (`payments.data.payment.payment_intent.latest_charge.balance_transaction`
  revienta con "cannot expand more than 4 levels").
- **Cupones de este catálogo: `duration` siempre `'once'`** (punto 477):
  `crearCodigoDescuento()` rechaza cualquier otra duración — un
  descuento "solo al primer cobro" se resuelve solo (Stripe no repite el
  cupón en la invoice siguiente de la misma Subscription), sin lógica
  extra en la app. El selector de duración se quitó del formulario de
  `/control`.
- **`127.0.0.1` y `localhost` son orígenes DISTINTOS para CORS/CSP**
  (punto 430): estandarizar `ONBOARDING_CORS_ORIGIN`/
  `PUBLIC_APP_BASE_URL` (`portalFac/.env`) y `clarvo-Site/.env` a la
  MISMA forma — mezclarlos rompe el onboarding con "No se pudo
  conectar" sin error de CORS visible.
- **El wizard de onboarding: "Pagar" debe ser el ÚLTIMO paso** (punto
  430): el webhook llega en 1-3s — con pasos de captura DESPUÉS de
  pagar, `convertirBorrador()` falla por falta de datos y el evento de
  Stripe queda marcado procesado sin reintento posible. Orden correcto:
  Plan → Empresa → Config → Credenciales → Pago (último) → Completado.
- **El resume-from-URL de éxito debe usar `estadoPago()`, nunca
  `obtenerBorrador()`** (punto 430): `obtenerBorrador()` exige
  `estado='activo'`, da 404 en cuanto el webhook ya convirtió el
  borrador (carrera real) — el visitante que pagó ve el sitio normal
  sin mensaje. `estadoPago()` nunca exige ese estado, a propósito.
- **Un Promotion Code nunca desaparece de `.list()` al eliminar su
  Coupon** (punto 427): `stripe.coupons.del()` lo invalida para siempre
  pero sigue listado con `coupon.deleted===true` y campos en null —
  `listarCodigosDescuento()` filtra eso, cualquier código nuevo debe
  mantener el filtro.
- **"Editar" un cupón = archivar el viejo y crear uno nuevo** (punto
  427): ni `Coupons.update()` ni `PromotionCodes.update()` permiten
  tocar valor/código/vigencia (solo metadata/active/restrictions).
  `reemplazarCodigoDescuento()` archiva PRIMERO (Stripe exige código
  único solo entre activos) y si crear el nuevo falla, reintenta
  reactivar el viejo.
- **`<a class="btn ...">` no se ve como botón solo con las clases**
  (punto 426): `.btn`/`.btn-secondary` en `style.css` nunca reseteaban
  `text-decoration`/`display` para `<a>` — fix global
  `a.btn{text-decoration:none;display:inline-flex;...}` agregado ahí,
  cubre las 3 apps.
- **Accesos → "Garage (S3)", no "MinIO"** (punto 426): rótulos en
  `frontend/control.html`/`control/utils/accesoMinio.js` corregidos tras
  el reemplazo del punto 415 — IDs del DOM y claves de
  `ajustes_globales` (`minio_*`) se conservan sin tocar a propósito,
  cambio solo de texto visible.
- **Un "Eliminar" en `control/` casi nunca es un `DELETE` físico real**
  (punto 432): `control_app` no tiene privilegio `DELETE` ni
  `REFERENCES` (hardening a propósito del segmento 9b,
  `ensureSchema.js:268-272`) — grepear ese comentario antes de agregar
  un botón "Eliminar" nuevo en cualquier tabla de `control_tenants`. Sin
  ampliar privilegios de MySQL (cambio de seguridad, pide confirmación
  explícita), la vía es un segundo soft-delete propio
  (`eliminado_en DATETIME NULL`, invisible para siempre en toda vista).
  Patrón real en `planes.js:eliminarPlan()`: debe estar ya archivado +
  `total_tenants === 0`, bloqueando con 409 `codigo:'tiene_empresas'`
  (no 400 genérico).
- **Cobro recurrente REAL de Stripe (punto 440, reemplaza el cobro único
  de siempre)**: `crearCheckoutSession` ahora usa `mode:'subscription'`
  con `price_data.recurring.interval`. Cancelar (A2 descuento 1 vez +
  A1 pausar siempre disponible + encuesta de salida obligatoria antes de
  confirmar) y subir de plan (D1) son self-service desde Mi Cuenta
  (admin raíz). 2 gotchas de Stripe nuevos:
  (1) `subscriptionItems.create()`/`subscriptions.create()` NO aceptan
  `product_data` inline (a diferencia de un Checkout Session) — exigen
  `product` ya existente, crear uno lazy y cachear su id.
  (2) nunca cobrar antes de correr la validación local que podría
  rechazar el cambio (bug real: D1 cobraba la proración ANTES del tope
  de disco de `tenantEdicion.js`). Bug preexistente sin corregir fuera
  de D1: `actualizarDatosTenant` pisa `disco_cuota_mb`/`max_usuarios` al
  valor BASE del plan nuevo al reasignar plan, descartando cualquier
  upscale ya comprado — D1 lo re-suma después, `/control` → "Editar
  empresa" todavía no.
- **Addendum 440: "Subir plan" quitado del reporte de cancelaciones** —
  no tocaba `cancel_at_period_end`, cobraba una mejora que de todas
  formas se cancela (el usuario lo detectó, no yo). Reemplazado por
  "Enviar propuesta de retención" (correo manual vía `enviarCorreoBase`,
  solo si `suscripcion_descuento_retencion_usado=0`). Antes de poner un
  botón de upsell en una fila de "ya se fue", confirmar que SÍ revierte
  la salida — si no, no pertenece ahí.
- **CRÍTICO — `invoice.subscription` ya no existe (punto 440, addendum
  2)**: se movió a `invoice.parent.subscription_details.subscription`
  en la versión de API del SDK instalado. El webhook
  `invoice.payment_succeeded` leía el campo viejo, resolvía `undefined`,
  no actualizaba nada y respondía 200 IGUAL — sin error. En producción:
  Stripe cobra bien, `suscripcion_expira_en` se congela para siempre, en
  silencio total. Fix en `resolverSubscriptionIdDeInvoice()`
  (`webhooksSuscripcion.js`), lee el campo nuevo con fallback al viejo.
  Solo se encontró probando una renovación real completa (Test Clock +
  webhook real) — pedido explícito del usuario, nunca lo hubiera
  atrapado `node --check` ni un mock. Antes de leer cualquier campo
  "de nivel superior" de un Invoice en código nuevo, verificar contra
  un objeto real primero.
- **Indicador de disco en Mi Cuenta + compra de upscale + Capacidad de
  disco en `/control`** (punto 433, 2026-10-27): medidor de
  almacenamiento en Mi Cuenta con aviso al 80%/95% (uso ahora
  INCREMENTAL en cada subida — `backend/utils/discoUso.js` — no solo el
  "Recalcular" manual de /control). Compra de upscale original: regla de
  20 días contra `suscripcion_expira_en` decidía Stripe Checkout
  inmediato o cargo `pendiente_corte` — **superado por el punto 440**:
  ahora siempre se cobra ya, vía Subscription Item real, sin la rama
  pendiente. Reutiliza el catálogo `funcionalidades_upscale`
  ya existente en /control (se le agregó `disco_mb`) — nunca construir
  un catálogo paralelo para "vender algo encima del plan". Tope máximo
  de disco POR TENANT (`ajustes_globales.disco_tope_tenant_mb`,
  indistinto del plan): un solo candado en
  `tenantEdicion.js:resolverPlanYFunciones()` (cubre asignar plan Y
  editar a mano) + `tenantUpscaleCompra.js` — rechaza con error claro,
  nunca recorta en silencio. Primera llamada interna backend→control
  (antes solo control→backend) vía `/internal/upscale/*`, mismo
  `INTERNAL_CACHE_SECRET`.
- **Capacidad total de disco: el HOST real, nunca Garage ni captura
  manual** (punto 433, addendum 2): Garage mide el filesystem de SU
  PROPIA VM (WSL2 en Docker Desktop) — en desarrollo Windows eso puede
  reportar cientos de GB "libres" que no existen en el disco real
  (confirmado: Garage decía ~945 GB, el host tenía 45). Fuente correcta:
  `control/utils/hostDiscoCapacidad.js`, `fs.statfsSync()` contra un
  bind mount de solo lectura de una carpeta VACÍA
  (`HOST_DISK_PROBE_PATH`, default `C:/ProgramData/clarvo-disk-probe` →
  `/hostdisk` en `docker-compose.yml`) — Garage queda solo como
  fallback. `control_app` no tiene `DELETE` en NINGUNA tabla (ni
  `ajustes_globales`, propia de `control_tenants`) — "sin valor" en una
  tabla clave/valor se guarda como `''`, nunca `DELETE FROM`
  (`ajustesGlobales.js:getValorTexto/setValorTexto`).
- **`showToast()` antes de cerrar el modal lo oculta sin que nadie lo
  vea** (punto 434): el toast nace DENTRO de `.modal-overlay:not([hidden])
  .modal` si hay uno abierto (punto 423) — `showToast(...);
  cerrarXModal();` lo inserta como hijo del modal que la línea siguiente
  oculta. 8 sitios reales con este bug (Planes/Super Admins en
  `control.js`; Tickets/Usuarios/Producto en `admin.js`). Orden correcto:
  cerrar primero, notificar después — y si el mensaje depende de una
  variable que el cierre resetea (`planEditandoId`, `usuarioActual`),
  capturarla en una constante antes de cerrar.
- **Delegación por `classList.contains` exacto se rompe si el elemento
  gana hijos** (punto 438): al rediseñar `.campo-ayuda` (ícono SVG +
  texto "Ayuda" dentro del botón, antes solo el carácter "?"), 3
  listeners en `admin.js` que hacían `e.target.classList.contains(
  'campo-ayuda')` dejaron de matchear — un clic en el SVG/texto hace que
  `e.target` sea ese hijo, no el botón. Siempre `.closest('.campo-ayuda')`
  en cualquier delegación sobre un elemento que pueda ganar hijos
  después. `theme.js` es el único script cargado en las 6 páginas con
  `.campo-ayuda` sin excepción — el halo de descubribilidad (localStorage
  global, 3 eventos: pointerdown/click/focusin) se agrupó ahí en vez de
  duplicarlo 5 veces.
- **Ocultar la sección completa de un grupo de pestañas por plan no es lo
  mismo que filtrar cada pestaña por su propio flag** (punto 444,
  2026-10-29): bug real reportado por el usuario — `reportesPlanVisible()`
  en `admin.js` solo ocultaba el bloque "Reportes" entero (las 5 flags en
  0); un plan con solo 1 de 5 activo (Solicita) mostraba igual las 5
  pestañas aunque el backend ya las rechazara con 404. Fix:
  `PESTANAS_REPORTES` ganó propiedad `flag` por entrada +
  `pestanaReportesVisible(clave)` (perfil Y plan) +
  `primeraPestanaReportesVisible()` como default de entrada en vez de
  `'por-reporte'` hardcodeado. Validado real con 3 tenants (1/5, 5/5,
  3/5 flags). Cualquier módulo futuro con sub-pestañas de flags
  independientes replica este patrón — nunca basta con ocultar el
  contenedor.

- **Un switch "autoservicio por tenant" nunca debe defaultear apagado si
  el plan ya lo paga** (punto 446, 2026-10-29, pedido explícito del
  usuario): `inventario_activo` (`backend/utils/inventarioConfig.js`)
  defaulteaba `'0'` fijo — un tenant con plan que SÍ incluye Inventarios
  seguía sin poder usarlo hasta que un admin lo prendía a mano.
  `obtenerValorConfig()`/`inventarioActivo()`/`obtenerConfigInventario()`
  ganaron `{ planIncluyeInventarios = true }`: sin fila guardada, el
  default es `'1'` si el plan lo incluye (o sitio base, siempre true),
  `'0'` si no. Una fila YA guardada (switch tocado, en cualquier
  sentido) siempre gana — cero backfill necesario. Validado real:
  tenant plan Domina sin fila guardada, `GET .../inventarios/configuracion`
  ya devuelve `inventario_activo:"1"` de entrada.
- **Asignar perfil `ventas`/`inventario`/`fiscal` sin plan que lo
  incluya — resuelto ocultando la opción en el alta, no parchando el
  tour** (punto 444/446/447, 2026-10-29, decisión explícita del
  usuario): `perfilPlanVisible(perfil)` +
  `aplicarPerfilesDisponiblesPorPlan()` ocultan (`option.hidden`) las
  opciones de perfil sin módulo en el plan, en los 2 selects de alta/
  edición de usuario — un usuario YA creado con ese perfil conserva su
  valor al editar, solo deja de poder re-elegirse. Si se agrega un
  perfil nuevo con módulo de plan asociado, replicar este patrón.
- **Recorrido guiado: sidebar expandido + nunca compite con el aviso
  fiscal** (punto 447, 2026-10-29): `expandirTodosLosGruposSidebarParaTour()`
  fuerza todos los grupos abiertos al iniciar el tour (sin tocar
  overrides de localStorage). `mostrarAvisoFiscalSiFalta()` difiere su
  overlay (`avisoFiscalPendienteTrasTour`) si el tour está abierto —
  aparece justo al cerrarlo (Saltar o terminar), nunca compitiendo con
  su propio blur encima del globo del tour.

- **Antes de "implementar" una feature que suena a algo ya construido
  en otra sesión, grepear el código real primero** (punto 449,
  2026-10-29): se pidio cancelacion de suscripcion con persuasion -
  backend y frontend completos ya existian desde el punto 440 (Claude),
  solo faltaba mover el trigger a Configuraciones + agregar 2 pantallas
  de friccion final. Mismo principio del punto 352, aplicado a una
  feature completa, no solo un flag - revisar antes de reimplementar.
- **Doble friccion de confirmacion (escribir palabra + codigo
  generado): 100% client-side, nunca se valida en backend** (punto 449):
  `#cancelacion-paso-confirmar` (escribir "cancelar") +
  `#cancelacion-paso-codigo` (codigo de 6 caracteres sin 0/O/1/I/L,
  regenerado cada vez) solo habilitan el boton siguiente por comparacion
  exacta en el navegador - el candado real es `exigirAdminRaizConTenant()`
  del servidor, sin cambios. Mismo criterio que "escribe el nombre del
  repo para borrarlo" de GitHub.

- **Punto 450 (29-30 oct 2026, CERRADO)**: recuperado tras cierre abrupto
  del IDE a mitad de sesion; paso `node --check` + Jest, y el 30 oct se
  cerro la verificacion funcional con clics reales (Playwright + msedge)
  que un reinicio de PC habia cortado a medio FLOW 4 - reactivar
  suscripcion confirmado real (toast + Stripe test mode + UI revertida).
  Detalle completo en PROJECT_STATE.md punto 450.
  - Conteo de `totalOperadores` (`GET /api/admin/mi-cuenta`) no filtraba
    `activo=1` ni incluia `'inventario'` - desalineado de `PERFILES_CUOTA`
    (puntos 418/444). Bug real: tenant con `maxUsuarios=1` mostraba 4
    operadores activos sin bloqueo. Fix:
    `WHERE activo = 1 AND perfil IN ('administrador','fiscal','ventas','inventario')`.
    Cualquier conteo nuevo "cuenta contra tu cuota" debe copiar este mismo
    filtro, nunca redefinirlo a mano. **Mismo bug, 2 sitios mas que SI
    bloquean (no solo muestran), encontrados y corregidos en la sesion
    de recuperacion**: `POST /api/admin/usuarios` (`PERFILES_CUOTA`) sin
    `activo=1` en su `COUNT(*)`; `PUT /api/admin/usuarios/:id`
    (`PERFILES_CUOTA_EDIT`) sin `activo=1` NI `'inventario'` en el array
    - editar a ese perfil se saltaba la cuota completa. Ya alineados,
    tests nuevos en `backend/test/integration/cuotaUsuarios.test.js`.
  - Catalogo de upscale (`control/utils/upscale.js:normalizarDatos`) ahora
    conecta un recurso por funcionalidad (disco_mb/usuarios_otorgados,
    columnas que ya existian desde el punto 440) - solo uno a la vez,
    fijar el elegido limpia el otro a null.
  - Columna "Plan" de `/control` (`frontend/control.js:celdaPlanHtml`)
    reemplaza "Contacto", muestra plan + chips de upscale ya comprado -
    requiere que `listarTenants()` traiga `disco_upscale_mb`/
    `usuarios_upscale` en el SELECT.
  - `reactivarSuscripcion()` (`control/utils/cancelacionSuscripcion.js`)
    reversa exacta de cancelar (puntos 440/449):
    `cancel_at_period_end:false` sobre la MISMA Subscription, nunca crea
    una nueva.
  - Aviso "te quedan N dias" (suscripcion por cancelar, overlay
    `#suscripcion-por-vencer-overlay`) es un tercer caso del mismo
    bug-shape del punto 447 (2 overlays de bienvenida compiten) - se
    difiere si el tour esta abierto, aparece justo al cerrarlo.
- **Punto 459 (Termino y Condiciones, gate post-onboarding solo cuenta
  raiz) - tests de `control/` con `jest.resetModules()` + require en frio
  de `server.js`**: ese patron ya era lento en baseline (~2.5s) - agrandar
  `control/server.js` empujo 2 tests (`docsEnabled.test.js`/
  `usuariosAdminControl.test.js`) sobre el timeout default de Jest
  (5000ms). No es un hang real - confirmado quitando los cambios y
  volviendo a correr. Fix minimo: timeout explicito (`}, 10000);`) solo en
  esos 2 tests, nunca subir el timeout global del proyecto por esto.
- **Punto 465 (incidente real de produccion, 2026-11-03) - un tenant pago
  de verdad en Vultr y se quedo atorado 3h45min porque NUNCA hubo un
  webhook de Stripe registrado en ese servidor** - confirmado consultando
  `stripe.webhookEndpoints.list()` directo (lista vacia) y el log de
  nginx del host (0 hits historicos en `/api/control/webhooks/stripe`).
  Fix: `control/utils/stripeWebhookHealth.js`, self-healing real -
  verifica/crea/reactiva el webhook (7 eventos) al arrancar `control` y
  cada hora. **Los webhooks de Stripe son por MODO** (prueba vs. live,
  registros completamente separados) - el self-healing se auto-registra
  en el modo activo, pero correr el smoke-test real (abajo) sigue siendo
  obligatorio al cambiar de modo, nunca asumir que ya funciona solo.
  - Un contenedor de Swarm NO puede escribir el `.env` del host
    (`STRIPE_WEBHOOK_SECRET` llega via `environment:` interpolado en el
    deploy) - el secreto nuevo se guarda en `ajustes_globales`
    (`stripe_webhook_secret_actual`) y el endpoint del webhook intenta la
    firma con `process.env` primero, cae a ese valor de BD si falla. Un
    `.env` desactualizado en el host ya no puede bloquear un pago real.
  - **3 huecos de privilegios de MySQL encontrados en el mismo servidor**,
    todos la misma causa: este VPS se armo con `docker stack deploy`
    directo, nunca corrio `provisionar-tenant.js`
    (`asegurarControlYPrivilegios()`), asi que ningun GRANT "de una sola
    vez, a mano" se aplico: (1) `app` sin GRANT sobre `tenant_%` -
    ningun alta real podia completarse aunque el webhook ya funcionara;
    (2) `app_tenant_drop` tenia su password YA en `.env`
    (`DB_DROP_USER`/`DB_DROP_PASSWORD`) pero el USUARIO nunca existia en
    MySQL - eliminar un tenant fallaba siempre con "No se pudo borrar la
    base de datos". Tener la variable de entorno configurada NO es
    evidencia de que el usuario fue creado - confirmar con `SHOW GRANTS`
    los 3 usuarios (`app`, `control_app`, `app_tenant_drop`) en cualquier
    servidor nuevo antes de asumir que el aprovisionamiento/borrado de
    tenants va a funcionar.
  - `onboardingPublicLimiter` (40 req/15min por IP, ventana FIJA) se
    agota real a la 5a-6a alta seguida (~7 llamadas por alta). Un pacing
    fijo (180s) sigue fallando porque la ventana resetea entera, no
    gradual - la forma correcta es leer `RateLimit-Remaining`/
    `RateLimit-Reset` reales antes de cada alta (ver
    `VULTR/smoke-test-onboarding.js:esperarCuotaSuficiente()`), nunca una
    duracion adivinada.
  - Smoke-test obligatorio tras cualquier deploy que toque
    backend/control/frontend, y SIEMPRE al pasar Stripe de prueba a live:
    `VULTR/smoke-test-onboarding.js --borrar` (alta real desde clarvo.mx,
    Checkout real, confirma activacion sola, borra). Mapa de logs del
    stack: `VULTR/MAPA-LOGS.md`.
- **Punto 489 (2026-11-10) - switch prueba/produccion de Stripe en
  /control + aviso de mantenimiento en el onboarding de clarvo.mx** -
  `control/utils/stripeModo.js` (flag en `ajustes_globales`, clave
  `stripe_modo_cobro`) decide cual par de llaves usa el onboarding:
  `STRIPE_SECRET_KEY`/`STRIPE_PUBLISHABLE_KEY` (prueba, sin tocar) o
  `STRIPE_SECRET_KEY_LIVE`/`STRIPE_PUBLISHABLE_KEY_LIVE` (produccion,
  nuevas, opcionales - sin ambas, el switch rechaza activar produccion).
  `obtenerStripe()` paso de sincrono a async en `stripePagos.js`/
  `stripeConfig.js` (18 call sites en todo `control/` ganaron `await`).
  `stripeWebhookHealth.js:secretosCandidatos()` ahora prueba el secreto
  de AMBOS modos (`stripe_webhook_secret_actual_prueba`/`_produccion`),
  no uno solo - Stripe puede mandar un evento de cualquiera de los 2
  modos sin importar cual este activo en el switch.
  `GET/PUT /api/control/ajustes/stripe-modo` (admin) + `GET
  /api/public/onboarding/modo-cobro` (publico, solo `{modo}`). UI en
  `/control` -> "Upscale y Stripe" -> "Configurar Stripe": card "Modo de
  cobro" con el switch, friccion de escribir "ACTIVAR" solo al pasar a
  produccion (volver a prueba es directo, nunca cobra real).
  `clarvo-Site/src/components/onboarding/OnboardingModal.tsx`: si el
  modo es prueba, muestra un aviso humanizado (2 tarjetas,
  "Entendido"->`/masterclass`, "Continuar"->wizard real) en vez de abrir
  el wizard; fail-open si la consulta de modo falla (nunca bloquea una
  venta real por una falla de red). `docker-compose.yml`/
  `VULTR/docker-stack.yml` necesitan las 2 vars `_LIVE` en el bloque
  `environment:` del servicio `control` - tenerlas solo en `.env` no
  basta. Probado real contra Docker/MySQL reales (ciclo completo de
  modo con llave live de prueba, self-healing del webhook disparado
  real contra Stripe, clics reales en `/control` y en clarvo.mx local).
  Pendiente: el usuario aun no tiene las llaves live reales de Stripe;
  deploy a produccion no hecho en esta sesion, requiere autorizacion
  explicita aparte.
  - `control_tenants.tenants` NO tiene columna generica `actualizado_en`
    (solo timestamps especificos: `plan_actualizado_en`,
    `disco_cache_actualizado_en`, etc.) — un `UPDATE tenants SET ...
    actualizado_en = ?` nuevo truena con `ER_BAD_FIELD_ERROR`, bug real
    que solo una prueba funcional real atrapo (nunca `node --check` ni
    Jest mockeado). Verificar con `SHOW COLUMNS ... LIKE '%actualiz%'`
    antes de inventar el nombre de una columna de timestamp.
  - 2 sesiones compartiendo el mismo working tree: un commit de una
    puede arrastrar cambios sin terminar de la otra sin que ninguna lo
    note (pasó real, punto 466) — si aparece codigo "ya commiteado" que
    no se reconoce haber probado, no asumir que ya paso su propio ciclo
    de prueba.
  - Un KPI que necesita serie historica pero solo tiene el dato de HOY
    (punto 467, "Financiero" de /control): snapshot-por-UPSERT hacia
    adelante (tabla con PK = periodo 'YYYY-MM', se actualiza SOLO
    mientras ese periodo sea el mes en curso, se congela solo al cambiar
    de mes), nunca fabricar el pasado. Un calculo que necesita varios
    puntos (ej. regresion lineal) se apaga solo con un mensaje mientras
    no haya suficiente historial, en vez de mostrar un ajuste sobre
    basura. Si el dato SI se puede reconstruir sin inventar nada (una
    fecha o estado ya guardado, como tenants.creado_en/baja_en),
    reconstruir el historico completo de una vez en vez de esperar a que
    se acumule un snapshot — ver crecimientoTenantsHistorico() en el
    mismo punto.
  - Tarjeta ANIDADA dentro de otra .admin-config-card (punto 481):
    seleccionarSeccionConfig() comparaba el id propio de cada tarjeta
    contra la seccion elegida — una tarjeta anidada (ej.
    #retencion-config-card dentro de #facturacion-toggle-card) nunca
    coincide con ningun idTarjeta posible, asi que quedaba display:none
    para siempre ("Borrado automatico de tickets" nunca se borro del
    codigo, solo quedo invisible al anidarse). Fix: buscar un ancestro
    .admin-config-card con closest() y heredar su estado activo antes de
    comparar el id propio. Cualquier tarjeta nueva anidada necesita el
    mismo chequeo.
  - Mismo riesgo, version CSS puro (punto 481 addendum): la regla que
    vuelve inerte el acordeón propio de cada tarjeta de nivel superior
    del modal (.config-modal-main-body .admin-config-toggle {
    pointer-events:none; ... }) usaba selector descendiente, asi que
    tambien apagaba el boton de retencion-config-card (anidada), que SI
    necesita seguir siendo acordeon funcional — se veia como texto
    plano sin chevron. Fix: cambiar a > directo entre
    .config-modal-main-body y .admin-config-card en los 4 selectores.
    Cualquier regla que apague el comportamiento propio de tarjetas de
    nivel superior debe usar > directo, nunca descendiente, si hay una
    tarjeta anidada que deba conservar su propio comportamiento.
  - Flag de validacion client-side calculado una sola vez al login nunca
    se refresca solo (punto 481): datosFiscalesCompletos
    (frontend/admin.js) solo se recalculaba en la carga inicial — guardar
    Configuraciones fiscales o subir la constancia SI actualiza el dato
    real (ambos devuelven el config completo fusionado), pero nunca
    volvian a llamar verificarDatosFiscalesFaltantes(), asi que el aviso
    "Falta configurar los datos fiscales" seguia apareciendo con datos ya
    completos. Fix: llamar esa funcion tambien en los 2 handlers de
    guardado, con la respuesta real del servidor. Cualquier flag asi debe
    refrescarse en todo call site que reciba datos frescos que puedan
    cambiarlo.
- **Cloudflare Turnstile reemplazado por Google reCAPTCHA v2 Checkbox**
  (punto 494, 2026-11-12): `control/utils/turnstile.js` →
  `control/utils/recaptcha.js`, var `TURNSTILE_SECRET_KEY` →
  `RECAPTCHA_SECRET_KEY`, frontend `clarvo-Site`
  `TurnstileWidget.tsx` → `RecaptchaWidget.tsx`. Si se encuentra código o
  docs que mencionen Turnstile fuera de un comentario histórico, es
  rastro de antes de este punto.
- **NUNCA subir un `.env` de `VULTR/` a producción sin diffearlo primero
  contra el que YA está corriendo en el servidor** (punto 496, incidente
  real, 2026-11-12): un `scp` de la copia local (que puede divergir si
  una sesión anterior agregó algo DIRECTO en el servidor sin
  sincronizarlo de vuelta) borró en silencio `STRIPE_SECRET_KEY_LIVE`/
  `STRIPE_PUBLISHABLE_KEY_LIVE`, rompiendo cobros reales en producción
  hasta que el usuario lo notó. Patrón obligatorio:
  `ssh ... "cat /opt/clarvo/.env" > /tmp/servidor.env.tmp` →
  `diff <(sort /tmp/servidor.env.tmp) <(sort VULTR/.env)` → borrar el
  temporal → solo entonces subir. Si el servidor tiene una variable que
  el local no, copiarla al local ANTES de subir.
- **Correr un script de `backend/scripts/` contra producción (Swarm): una
  red overlay no es "attachable" por `docker run`** (punto 495,
  2026-11-12) — usar un servicio Swarm efímero (`docker service create
  --network clarvo_fiscal-net --restart-condition=none --mount
  type=bind,src=/opt/clarvo/backend/scripts,dst=/usr/src/app/scripts,readonly
  clrv-backend:latest node scripts/<script>.js --confirmar`), leer con
  `docker service logs <nombre>`, limpiar con `docker service rm
  <nombre>` SIEMPRE al terminar. La variable del password de MySQL en
  `/opt/clarvo/.env` es `MYSQL_PASSWORD`, nunca `DB_PASSWORD` (ese es el
  nombre que espera el código, mapeado en `docker-stack.yml`).
- **El catálogo real de planes (`control_tenants.planes`) puede diverger
  del default que siembra `ensureSchema.js`** (punto 495) — ese `INSERT`
  solo corre si la tabla está vacía; un operador pudo editarlo después
  desde `/control` → Planes. Antes de asumir qué incluye un plan real,
  `SELECT * FROM control_tenants.planes WHERE id=<n>` en producción —
  nunca el default del seed como fuente de verdad.
- **Stampear el modo de Stripe desde `session.livemode`, nunca desde el
  toggle de plataforma** (punto 497, 2026-11-13): `onboarding_borradores.
  stripe_livemode` se llena en `stripePagos.js:manejarPagoConfirmado` con
  el campo real del evento de Stripe — `stripeModo.modoActivo()` describe
  el toggle AHORA, no el modo en que ESE pago se procesó. Cualquier KPI
  futuro que agregue montos de esa tabla debe filtrar `stripe_livemode =
  1`, igual que `reporteCupones.js` — una fila de prueba nunca debe sumar
  a una métrica real. Backfill de filas viejas:
  `control/scripts/backfill-stripe-livemode-cupones.js` (dry-run por
  default, clasifica contra Stripe real con ambas llaves).
- **T&C en `/control`: Markdown seguro, nunca HTML** (punto 499,
  2026-11-13) — `terminos_versiones.formato` (`'markdown'` default,
  `'html_legacy'` solo en filas de ANTES de esta columna, nunca se
  reescribe el historial ya aceptado). `renderizarMarkdownSeguro()`
  (duplicada en `control.js`/`admin.js`) arma el DOM con
  `createElement`/`textContent`, nunca `innerHTML` del texto del usuario
  — cerró el único sumidero real de XSS del feature
  (`admin.js:terminosGateScroll.innerHTML = contenido`, ya corregido).
  `publicarVersion()` hardcodea `formato='markdown'`, ignora cualquier
  valor que llegue en el request.
- **Agregar un valor nuevo a un `ENUM` existente necesita `ALTER TABLE
  ... MODIFY COLUMN` aparte — `CREATE TABLE IF NOT EXISTS` no basta**
  (punto 502, 2026-11-13, bug real solo visible con prueba funcional):
  `notificaciones_cliente.tipo` ganó un 3er valor
  (`venta_registrada`, "nuevo cargo") — agregarlo solo al literal del
  `CREATE TABLE` en `backend/db.js` no tocó ninguna BD ya existente, y el
  primer `INSERT` con ese valor reventó con `WARN_DATA_TRUNCATED` DESPUÉS
  de que la venta ya se había guardado (el cliente vio "no se pudo
  registrar la venta" con la venta real ya en la BD). Fix: leer
  `INFORMATION_SCHEMA.COLUMNS.COLUMN_TYPE`, y si el valor nuevo no
  aparece en ese string, correr `ALTER TABLE ... MODIFY COLUMN tipo
  ENUM(...) NOT NULL` (idempotente, nunca quita valores). Ver detalle
  completo en `CLAUDE.md`.
- **`{` + backtick-template-literal como único hijo de un `<script
  define:vars>` en Astro es código inerte, nunca se ejecuta** (punto 505,
  2026-11-19, `clarvo-Site/src/components/Analytics.astro`) — el código
  va DIRECTO como hijo del `<script define:vars>`, nunca envuelto en `{`
  + backtick, o Astro evalúa esa expresión como string y la descarta.
  Bug real nunca detectado hasta activar GTM real en producción. GA4/GTM
  (`GTM-MWPWGKQ5`) ya está en producción. Detalle completo en `CLAUDE.md`.

- **Pedidos (kanban de pre-ventas) — Segmento 0, gobernanza base en
  /control** (puntos 508-513, 20-23 nov 2026, trabajo local sin
  desplegar): módulo nuevo `pedidos_habilitado`, dependiente de
  `ventasHabilitado` — cualquier superficie nueva que lo exponga debe
  repetir el AND completo (`ventasHabilitado && pedidosHabilitado`), no
  solo su propio flag (mismo bug-shape ya documentado para Pedidos vs.
  Reportes/Resumen financiero, ver más abajo). Ícono del sidebar pasó de
  kanban a carrito de compras (`shopping-cart`, punto 515 — comunica
  mejor "pedido" a usuarios sin vocabulario técnico).
- **`locator.dragTo()` de Playwright NUNCA dispara drag-and-drop HTML5
  real** (punto 513, 23 nov 2026): el kanban de Pedidos usa
  `draggable="true"` nativo (`dragstart`/`dragover`/`drop`) — `dragTo()`
  solo simula mouse down/move/up, no mueve la tarjeta sin ningún error
  claro. Fix: disparar los 4 eventos a mano vía `page.evaluate()` con un
  `DataTransfer` real. Replicar en cualquier drag-and-drop futuro.
- **Un widget `position:absolute` reusado (dropdown de sugerencias,
  tarjeta de seleccionado) en un contenedor NUEVO pierde su
  `position:relative` si no se copia también la clase que lo da, y
  perder la estructura interna completa (no solo la clase CSS) produce
  texto envuelto/botones encimados** (punto 510-511, 23 nov 2026,
  buscador de inventario y tarjeta de producto en "Nuevo pedido",
  copiados de Ventas sin el wrapper/anidamiento real) — medir
  `getBoundingClientRect()` del elemento real antes de asumir "no carga
  nada" cuando puede estar lleno pero mal posicionado. Ver detalle
  completo en `CLAUDE.md`.
- **`.field-error` dentro de CUALQUIER `.modal` nunca se pintaba rojo —
  bug sitewide** (punto 508, 23 nov 2026): `.modal p { color:
  var(--color-ink-soft) }` (0,1,1) le gana a `.field-error` (0,1,0) sin
  importar el orden en el archivo. Fix global:
  `.modal p.field-error { color: var(--color-error) }` en `style.css`,
  cubre las 3 apps. Verificar `getComputedStyle` real, no el nombre de
  la clase, ante cualquier color que "debería" aplicar.
- **Fila de N campos con labels de longitud variable: acortar texto solo
  mueve el bug al siguiente label largo** (punto 512, 23 nov 2026) —
  usar `min-height` en el label desde el día uno (reserva el mismo alto
  sin importar cuántas líneas use cada uno), nunca ir ajustando copy
  cada vez que cambia el layout.
- **CRM (ficha de contacto + métricas de cartera) — Fase 1 solo lectura**
  (puntos 514-515, 23 nov 2026, trabajo local sin desplegar): nuevo flag
  `crm_habilitado`, sin dependencia de otro módulo. Cruza `usuarios`
  (`perfil='cliente'`) con `pedidos`/`ordenes_compra` por `LOWER(email)`
  — `segmento` (inactivo/nuevo/en_riesgo/recurrente/activo) es heurística
  de primera pasada, no regla de negocio validada. UI: "Clientes (CRM)"
  en el sidebar (nunca "CRM" a secas — claridad de copy, punto 515).
  **Decisión de gobierno 515: CRM activo por default en TODOS los planes
  salvo CLARVO Solicita** — ver gotcha de backfill de 2 capas en
  `CLAUDE.md` (catálogo `planes` + espejo `tenants`, nunca solo uno).
- **Un flag de tenant nuevo son 4 sitios, no 3 — el SELECT explícito de
  `tenantContext.js` es el que nadie recuerda** (punto 514): agregar la
  columna a `COLUMNAS_NUEVAS` + exponerla en `req.tenant` NO basta si no
  está también en la lista explícita del `SELECT` de
  `resolverTenantPorSlug()` — `tenant.<flag>` llega `undefined` para
  siempre, 404 aunque la BD diga 1. Jest con mocks nunca lo atrapa, solo
  probar contra Docker real. Detalle completo + la QUINTA pieza (listener
  de clic del botón de sidebar) en `CLAUDE.md`.
- **IVA (16%) real en la facturación de Clarvo a sus tenants** (punto
  516, 23 nov 2026, trabajo local): faltaba por completo en los 7 cobros
  reales de la suscripción (onboarding, reactivación, upscale, cambio de
  plan) — cobraban el NETO de `planes.precio_mensual/anual` sin ningún
  impuesto. Fix: Stripe Tax Rate real (`stripePagos.js:obtenerTaxRateIva`,
  16%, lazy, cacheado en `ajustes_globales` con 2 claves por modo —
  mismo criterio que `stripe_webhook_secret_actual_prueba/_produccion`
  del punto 489), nunca un monto recalculado a mano. Gotcha aparte:
  `invoice.subtotal - invoice.total` para inferir un descuento se rompe
  con IVA de por medio (`total` puede terminar MAYOR que `subtotal`) —
  comparar contra `invoice.total_excluding_tax` en su lugar. Detalle
  completo en `CLAUDE.md`.
- **Un Tax Rate nuevo solo afecta Subscription Items CREADOS/ACTUALIZADOS
  después del cambio — las suscripciones YA activas siguen renovando SIN
  el impuesto para siempre** (punto 516, addendum, hallazgo real con un
  recibo viejo del usuario): `stripe.subscriptionItems.update(id,
  {tax_rates:[...]})` sin `price_data` no cobra nada de inmediato
  (confirmado real), solo corrige la SIGUIENTE factura. Backfill
  obligatorio (una vez, idempotente):
  `control/scripts/backfill-tax-rate-suscripciones.js --confirmar`. Regla
  general: todo cambio de facturación que no sea solo "código nuevo"
  necesita preguntarse si también debe aplicar retroactivo a lo ya
  activo — si sí, hace falta un backfill real, nunca basta con el fix.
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
  producción — nunca detectado por `node --check` ni Jest. Segunda
  pasada (punto 556, a petición explícita del usuario "revisaste para
  todos los giros?"): grep sistemático de `Number(els.X.value)` en todo
  `admin.js` encontró un tercer sitio, "Cantidad" del modal "Nuevo
  pedido" (Pedidos, `type="text"`). Antes de dar por cerrado este tipo
  de bug, grepear el patrón completo, no solo los sitios del reporte
  puntual, y verificar al menos un caso real en navegador.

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
  conexión ahora" en SMTP: SVG feather-like, nunca ⚡). Al homologar con
  un mockup que sí trae emojis/íconos de librería externa (Font Awesome,
  etc.), replicar la FORMA visual con los SVG propios del sitio,
  respetando el set de íconos ya en uso salvo que el usuario pida
  explícitamente cambiarlos.
- Después de cualquier cambio: `node --check` en los `.js` tocados +
  suite Jest existente sin regresiones + actualizar `PROJECT_STATE.md`.
- Antes de dar por "no disponible" una skill/herramienta mencionada por el
  usuario: revisar el catálogo de skills activas, luego `D:\cc`, luego el
  repositorio oficial — nunca asumir su función.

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
Swarm MULTI-nodo real (segmento 8 — el single-nodo SÍ ya se validó real,
ver abajo), `/control` repartido en dos servidores físicos distintos
(segmento 9b), y el cutover real del segmento 6.

**Actualización 2026-10-29 (punto 442)**: ya existe un despliegue
productivo real — Clarvo en Vultr (`clarvo-prod-01`, `clarvo.mx`),
Docker Swarm en modo de 1 solo nodo, HTTPS real con Let's Encrypt. Es
el primer tenant de producción real del proyecto con tráfico real
posible, distinto de `yt.addv.com.mx` (que sigue siendo el VPS de
pruebas en Hostinger). Detalle operativo completo en `VULTR/prodDoc.html`
y `VULTR/README-VULTR.md` (ambos gitignored, nunca en el repo) —
confirmar ahí el estado real antes de asumir nada sobre este
despliegue específico.

## Limitaciones conocidas de entornos de generación sin Docker/MySQL real

Ver la sección "Limitaciones de ESTE entorno de generación" en
`PROJECT_STATE.md` — en general: sin acceso a un MySQL/Docker corriendo,
la validación se limita a `node --check`, pruebas unitarias con mocks, y
trazado manual de queries. Cualquier cambio de esquema/queries debe
confirmarse corriendo `backend/scripts/verificar-mysql.js` contra MySQL
real antes de producción.
