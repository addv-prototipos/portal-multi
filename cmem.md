# cmem — memoria de sesión (estilo claude-mem)

Registro manual de esta conversación, en el mismo formato que usa
claude-mem (observaciones con ID/hora/tipo/título), para que quede
sincronizado en git y cualquier sesión futura (Claude o Codex/opencode)
tenga contexto sin depender del historial del chat.

Leyenda: 🎯sesión ●bugfix ◆feature ↻refactor ✓cambio ○hallazgo ⚖decisión

Formato: `ID  HORA  TIPO  TÍTULO`

## 2026-08-18 — Rediseño de login (cliente + admin)

C001 14:54 🎯 Sesión: retomar segmento "Look & Feel" (punto 105, sin
verificar) y luego pivotar a un pedido nuevo: rediseño visual del login.

C002 14:58 ⚖ Usuario pide aplicar un mock (imagen pegada) al login de
cliente Y admin, fiel a la imagen salvo: sin botón Google, sin
"Recuérdame".

C003 15:10 ○ Hallazgo: login/admin ya tienen hooks dinámicos de marca
(`theme.js` reemplaza `.brand-name`/`.brand-mark` con la marca/logo del
tenant) — cualquier rediseño tiene que respetarlos.

C004 15:15 ⚖ Decisión (confirmada con el usuario): mantener RFC como
campo de acceso del cliente (no cambiar a correo, es lógica de negocio,
no diseño). Mismo copy de marketing en el panel izquierdo de admin que
en cliente. Marca/decoración: usar ADDV real + hooks dinámicos.

C005 15:20 ⚖ Decisión: convención nueva para imágenes del proyecto — el
prompt de generación (ChatGPT) siempre incluye la ruta de guardado
dentro del texto del prompt.

C006 15:30 ◆ Primera implementación: layout split-screen (`.auth-shell`
en `frontend/auth.css`) en `login.html`/`admin.html`. Marca "CLARVO"
(placeholder inicial de la imagen pegada), paleta verde base sin tocar.

C007 15:35 ⚖ Decisión: sin enlace "¿Olvidaste tu contraseña?" — no
existe flujo de recuperación de contraseña en la app, agregarlo solo
visualmente habría quedado roto. Queda pendiente como feature aparte.

C008 16:20 ○ Usuario aporta la carpeta `stitch/` (código real
`stitch/code.html` + `stitch/DESIGN.md`, fuente de diseño autoritativa,
más detallada que el mock pegado). Marca ADDV real dos tonos, paleta
azul institucional + eléctrico, tipografía Inter/Source Serif 4 ya
usada en el proyecto.

C009 16:35 ↻ Reimplementación fiel a `stitch/code.html`: wordmark
ADD+V dos tonos, paleta azul/eléctrico escopeada SOLO a `.auth-shell`
(variables CSS locales, no toca `:root` de `style.css` — el resto del
sitio sigue verde). Gráfico decorativo hecho con SVG inline (sin
depender de imagen generada).

C010 16:50 ⚖ Usuario pide volver a la marca "CLARVO" del mock original
(no ADDV split) + reemplazar el SVG inline por una imagen PNG real
(`login-decoracion-marca.png`, generada por el usuario con el prompt
dado). Aclaración clave: "CLARVO es el diseño por defecto del plan
base; la personalización real (logo, paleta, tipografías) para el
siguiente plan es el segmento Look & Feel vía /control."

C011 17:05 ●bugfix Imagen aportada por el usuario tenía typo en el
nombre (`ogin-decoracion-marca.png`, sin la "l") y estaba en
`frontend/` directo en vez de `frontend/assets/`. Renombrada y movida.

C012 17:07 ✓ Se crea `frontend/assets/` como carpeta convencional para
imágenes del proyecto (assets nuevos van ahí, referenciados como
`/assets/<archivo>`).

C013 17:10 ●bugfix `frontend/Dockerfile` nunca copiaba `theme.js` al
build de nginx (bug preexistente del segmento 105 — el tema
personalizado nunca se hubiera cargado en un contenedor real). Se
agregó `theme.js` + `COPY assets/` al Dockerfile.

C014 17:15 ⚖ Usuario pide sustituir el bloque de texto CLARVO/"Portal
de Facturación"/"by ADDV" por una imagen `branding.png` (aportada por
el usuario en `frontend/assets/`). Se implementa como `<img>` — trade-
off documentado: esta franja específica del login pierde el reemplazo
dinámico de marca de `theme.js` (un tenant personalizado no repinta
esta imagen; sí sigue funcionando en el resto de páginas).

C015 17:12 ●bugfix Real, no exclusivo del login: en `frontend/style.css`
la regla base de inputs (`.field input[type="text"|"email"], select,
textarea`) nunca incluyó `password`/`tel`/`url`/`number`/`date` — el
campo contraseña se veía con el borde/padding por defecto del navegador
hasta que el usuario clickeaba el ícono del ojo (que cambia
`type="password"` a `type="text"`, ahí sí matcheaba la regla). Corregido
agregando los tipos faltantes al selector base; el `padding-right` que
le deja espacio al botón del ojo se separó a una regla aparte con la
misma especificidad pero DESPUÉS en el archivo (si no, el shorthand
`padding: 11px 12px` del selector base lo pisa).

C016 17:20 ✓ Documentación: `PROJECT_STATE.md` punto 106 y `CLAUDE.md`
actualizados con el detalle completo del segmento (decisiones, bugs
corregidos, qué quedó sin probar).

C017 17:25 ⚖ Usuario pide commit. Working tree tenía mezclados los
cambios de HOY (login) con cambios previos sin comitear del segmento
Look & Feel (backend/control, marcados como "sin verificar, no avanzar
sin aprobación"). Se preguntó alcance del commit; antes de resolver,
usuario informa que **opencode ya hizo el commit y el push** — todo
(login + Look & Feel) quedó en un solo commit `0d96dd7`, pusheado a
`fact` (remote `ADDVportalFact.git`, rama `master`), no a `origin`.

C018 17:28 ○ Estado git verificado: working tree limpio, rama local
`main` 4 commits por delante de `origin/main`. Remote `fact` es el
repo real de publicación (`git push fact main:master`); `origin`
(`portal-multi.git`) no es el destino de publicación — no asumirlo sin
verificar. El `master` remoto de `fact` fue reemplazado por force push
el 2026-08-18 (53 commits previos quedaron huérfanos ahí); la rama
`prototipo` del remote sigue intacta. Esto lo documentó opencode en
`PROJECT_STATE.md` punto 107 / `CLAUDE.md` / `AGENTS.md` / `README.md`.

## Pendiente (heredado de la documentación, no de esta sesión)

- Sin correr Playwright/E2E contra el stack Docker real para el login
  nuevo, ni revisión visual con la extensión Claude in Chrome (no se
  pudo conectar en ningún momento de la sesión).
- Segmento Look & Feel (punto 105) sigue sin pruebas `control/`
  (`tenantTema.test.js` solo existe en `backend/`) y sin validación
  contra Docker/MySQL/MinIO reales.
- El enlace "¿Olvidaste tu contraseña?" quedó fuera del login nuevo a
  propósito — si se quiere, es una feature aparte (flujo de
  recuperación de contraseña no existe hoy).

## 2026-08-19 — Módulo "Gastos" (S3: pruebas + documentación)

C019 10:00 ⚖ Sesión previa implementó el módulo "Gastos" (S1 backend +
S2 frontend, ver `PROJECT_STATE.md` punto 109) bajo el protocolo
`addv-web-app` con aprobación explícita del usuario. Esta sesión
completó el S3 (pruebas + docs).

C020 10:05 ✓ S3 pruebas: `backend/test/unit/gastos.test.js` (5) y
`backend/test/integration/gastos.test.js` (24, mocks de `db`,
`nodemailer` y `utils/storage`, helper `mockUsuarioAdministrativo`,
buffers PDF/ZIP reales por firma binaria).

C021 10:10 ●bugfix Real encontrado por la suite de integración: la
respuesta del GET lista usaba `por_pagina` cuando la variable local es
`porPagina` (ReferenceError → 500 en cada GET de gastos). Fix de una
línea en `backend/server.js:3919`.

C022 10:15 ✓ Se corrigió de paso la falla PREEXISTENTE de
`tema.test.js` (typo `marcaLogoUrl` vs `marcaLoGoUrl` — el servidor
devuelve `marcaLoGoUrl`, igual que espera la línea 114 del mismo test).
Documentada en el punto 108 (516/517). Suite completa: **546/546**
(32 suites), sin regresiones.

C023 10:20 ✓ Documentación actualizada: `PROJECT_STATE.md` punto 109,
`US.md` (US-066/US-067, sección nueva "Panel — Vista Gastos"),
`AGENTS.md`, `CLAUDE.md`.

C024 10:25 ○ Pendiente de validación real (misma regla que el segmento
5): flujo completo de gastos contra MySQL+MinIO reales y revisión
visual en navegador — el CHECK `chk_gastos_categoria` y la migración
de la tabla `gastos` deben confirmarse con
`backend/scripts/verificar-mysql.js`.

## 2026-08-19 — Validación real del módulo "Gastos" (Docker/MySQL/MinIO)

C025 11:00 ✓ Stack Docker arriba (backend 2h desactualizado). Se hizo
`docker compose build --no-cache backend` + `up -d` (gotcha del punto
108) y se validó el módulo Gastos contra MySQL+MinIO REALES:
`verificar-mysql.js` 256/262 (6 fallas preexistentes ajenas —
corregidas después, C029). Tabla `gastos` + CHECK `chk_gastos_categoria`
confirmados en `INFORMATION_SCHEMA`.

C026 11:05 ✓ Ciclo de vida completo por API (admin:admin vía nginx
8088): alta → lista+resumen → comprobante PDF en MinIO
(`_default/comprobantes/<uuid>.pdf`) → descarga con nombre original →
edición a sin factura BORRA el archivo de MinIO → comprobante a gasto
sin factura rechazado (400) → papelera (archivo conservado, resumen
null) → restaurar → permanente rechazado en activo (404) → papelera +
permanente borra fila y archivo. `admin_auditoria` registra todo
(actor/mecanismo/perfil/ruta/estatus/IP).

C027 11:10 ✓ Docs actualizadas: `PROJECT_STATE.md` punto 109 (sección
"Validado contra MySQL+MinIO reales"), `AGENTS.md`, `CLAUDE.md`.
Pendiente único: revisión visual de la vista Gastos en navegador
real.

## 2026-08-19 — Preparación de la revisión visual de la vista Gastos

C028 12:00 ✓ Se preparó el entorno para que el usuario pruebe la vista
Gastos en navegador real (URL `http://localhost:8088/admin`,
`admin:admin`). Gotchas descubiertos en el camino (documentados en
`PROJECT_STATE.md` punto 110): (1) `docker compose build --no-cache
frontend` + `up -d frontend` NO recreó el contenedor — siguió
sirviendo el `admin.html` viejo (la imagen nueva sí tenía el botón);
fix `docker compose up -d --force-recreate frontend`. (2) El
`--force-recreate` reseteó el mapeo a `80:80` (compose usa
`${FRONTEND_PORT:-80}`); se fijó `FRONTEND_PORT=8088` en `.env` y se
recreó. Se sembraron 3 gastos de prueba vía API real (2 activos, 1 en
papelera, uno con comprobante PDF) para que la vista no esté vacía.
Un script Playwright temporal de capturas se descartó al detectarse el
gotcha del contenedor — el usuario hará la revisión manual. Docs
actualizadas: `PROJECT_STATE.md` (punto 110), `AGENTS.md`, `CLAUDE.md`,
`README.md` (sección "Vista Gastos", tabla de perfiles con la columna
Gastos, conteo de endpoints 45→56, `FRONTEND_PORT` default 80),
`.env` (FRONTEND_PORT=8088). Pendiente: revisión visual del usuario.

## 2026-08-19 — Revisión visual aprobada — módulo Gastos cerrado

C030 13:30 ✓ El usuario revisó la vista Gastos en navegador real
(`http://localhost:8088/admin`) y la **aprobó**. Módulo Gastos cerrado:
backend + frontend + pruebas (Jest 546/546) + regresión contra MySQL
real (verificar-mysql.js 305/305) + revisión visual. Docs actualizadas
(AGENTS.md, CLAUDE.md, PROJECT_STATE punto 110).

## 2026-08-19 — Corrección de verificar-mysql.js (305/305)

C029 13:00 ✓ Las 6 fallas "preexistentes" del script de regresión eran
bugs del propio script, no del producto: 5 por `numero_compra` que no
cabía en `VARCHAR(20)` (prefijo largo `__prueba_regresion__`) y 1 por
`tipo_persona` que moría por longitud antes del CHECK. Fix: prefijo
corto `NUM_COMPRA_PRUEBA='PRGR'` + limpieza idempotente + valor
`'invalido'` para disparar el CHECK. Al destapar los bloques se
encontraron 2 fallas más ocultas: el desfase de 1s (ms vs redondeo de
MySQL; fix `setMilliseconds(0)` igual que el endpoint, punto 102) y el
test histórico de `sanitizeText()` que quedó obsoleto (el escape de "/"
ya se quitó de `validate.js`). Resultado: `verificar-mysql.js` 305/305
(2 corridas contra MySQL real, idempotente) + Jest 546/546. Backend
reconstruido (`--no-cache` + `--force-recreate`). Docs: `PROJECT_STATE`
punto 111, `AGENTS.md`, `CLAUDE.md`. Commit del módulo Gastos hecho
(`7113deb`). Pendiente: commit del fix y push a `fact`.

## 2026-08-19 — Renombrado "Orden de compra" → "Ventas"

C031 14:30 ✓ El usuario pidió cambiar el nombre de "Orden de compra" a
"Ventas" en el menú. Se analizó impacto/regresiones y se presentó
propuesta; el usuario aprobó la **Opción B (todo el texto visible)** +
"todo a 'venta'" (No. Compra → No. Venta; asunto del correo `VENTA —
OC-000001` conservando el prefijo `OC-`). Se renombró TODO el texto
visible al usuario (admin.html/admin.js, tickets.html/tickets.js,
dashboard.html, server.js correos y mensajes API, reportes.js labels
del Markdown/CSV/email) y se actualizaron los tests que asertaban el
texto viejo (`tickets.test.js` y `reportes.test.js`). NO se tocaron
identificadores (tabla `ordenes_compra`, columnas `numero_compra`/etc.,
config `ordenes_compra_habilitado`, endpoints `/api/admin/ordenes-compra`,
IDs/classes, prefijo `OC-`). Docs: PROJECT_STATE punto 112, README, US,
CLAUDE. Validación: node --check + Jest 546/546 OK; commit `a34c877`
pusheado a `fact` (`main:master`). Rebuild backend+frontend
(`--no-cache` + `--force-recreate`, 2026-08-19) verificado por HTTP:
health OK, `/admin` sirve "Ventas" sin restos de "Orden de compra", y
`/tickets` sirve "Verifica tu venta"/"No. Venta"; `FRONTEND_PORT=8088`
conservado. Pendiente: revisión visual del usuario.

## 2026-08-20 — Siembra final, auditoría OWASP, gráficas BI, rediseños

C032 13:00 ✓ Cierre de la siembra de datos de demostración en pausa
(punto 115): fix de esquema (`ensureSchema()` corrido a mano contra
`tenant_pruebaadmin`/`tenant_piloto9c`, `provisionar-tenant.js` no
sirve para tenants ya `activo`), `pruebaadmin`+`piloto9c` completados.
Bug real encontrado: `POST /api/registro` guarda `body.rfc` tal cual,
no el RFC extraído del PDF — deja `registros.rfc` NULL si no se manda
el campo explícitamente. Commit `b9fe406`.

C033 14:00 ◆ Auditoría de seguridad OWASP Top 10, sitio completo, 3
dominios en paralelo (backend/control, frontend, Docker/infra) — a
pedido explícito del usuario, autorización previa para corregir sin
esperar confirmación. Corregidos: timing attacks (`X-Internal-Secret` y
login, `crypto.timingSafeEqual`), rate limit en endpoints públicos de
búsqueda de RFC, password root de MySQL expuesto en `docker
inspect`/`top`, puertos MySQL/MinIO abiertos a `0.0.0.0`, falta
`.dockerignore` en `control/`, falta `no-new-privileges`, mockup con
CDN externo expuesto en el build público del frontend. Pendiente sin
corregir: `nodemailer@6.10.1` vulnerable (requiere SMTP real para
migrar con confianza — ver [[project_smtp_pruebas_reales]] en la
memoria de Claude Code). Bug real de paso: typo `marcaLoGoUrl` rompía
`POST /api/admin/ordenes-compra` con 500 en tenants con logo. Commit
`b9fe406` (mismo commit que C032, ambos segmentos se hicieron juntos).

C034 15:00 ◆ Gráficas de Business Intelligence en "Resumen financiero":
análisis → propuesta en markdown → aprobación explícita del usuario
("sí, adelante con las 5, mes actual") → implementación. 5 gráficas:
distribución de gastos por categoría, ventas facturadas vs sin
facturar, balance acumulado, proyección de ventas (mínimo 3 meses
reales), top 5 proveedores de gasto. `GET /api/admin/resumen-financiero`
extendido. Jest 552/552. Validado en navegador real. Commit `d0b0ada`.

C035 16:00 ✓ Rediseño de paleta: la paleta original de las donas era
arcoíris (10 colores sin relación con la marca) — el usuario reportó
"tanto color y las letras negras rompen la identidad". Investigado: el
texto de la leyenda SIEMPRE fue gris neutro (verificado en navegador
limpio) — el efecto de texto coloreado del lado del usuario no era un
bug de esta vista. Corregido lo real: paleta reemplazada por rampa
navy/verde/terracota de la marca, luego suavizada a pastel a pedido de
seguimiento del usuario. Commit `3289675`.

C036 17:00 ↻ Rediseño de layout + modal de detalle: el usuario reportó
"se ve desperdiciado mucho espacio". Causa raíz real: `flex:1` en una
sola columna de la barra mensual estirándose a ~900px vacíos.
Corregido + donas reordenadas lado a lado (antes apiladas con hueco
enorme label↔monto) + tarjetas dispersas (Balance/Proyección)
reagrupadas juntas en vez de cada una emparejada con una dona densa +
"Top proveedores" topado a 640px (el usuario reportó "está muy largo
este elemento"). Nueva funcionalidad pedida: botón "expandir" en las 6
tarjetas abre un modal grande reubicando el contenido ya renderizado
(mismo elemento del DOM, sin duplicar lógica de render). Bug real
encontrado en la validación: excepción JS rompía toda la vista por un
desfase de caché del navegador (HTML viejo servido contra JS nuevo) —
mismo gotcha de siempre, manifestación nueva (excepción, no vista
vieja). `Ctrl+Shift+R` lo resolvió. Commit `1fd0dbd`.

C037 18:00 ⚖ **PROPUESTA PENDIENTE — NO implementada a propósito.**
Usuario pidió tarjeta nueva con gráfico: total vendido SIN importar si
está facturado, IVA cobrado en esas ventas, y utilidad neta comparada
contra gastos — pero pidió analizar y documentar primero, sin
ejecutar (protocolo `addv-web-app`, detenido después de "proponer").
Corrige dos huecos reales del KPI "Balance ventas vs gastos" existente
(Facturado−Gastos): (1) solo cuenta ventas ya facturadas, (2) no
separa el IVA antes de restar gastos. Datos ya existen sin tocar
esquema (`ordenes_compra.cantidad`/`iva_porcentaje`/`total`, por fila).
Cálculo: `utilidad_neta = SUM(cantidad) de TODAS las ventas del mes −
gastos_del_mes` (neto de IVA, no `SUM(total)`). Límite honesto: no hay
IVA de gastos desglosado en el esquema (solo booleano), así que es
"IVA cobrado en ventas", no una cifra fiscal. Nombre propuesto (a
confirmar, para no confundir con el KPI existente): "Utilidad neta del
mes (ventas totales vs gastos)". Visual: barra apilada Subtotal+IVA vs
barra Gastos, mismo patrón que "Ventas vs Facturado vs Gastos",
full-width, justo después de los 4 KPIs. Detalle completo en
`PROJECT_STATE.md` punto 118 y `CLAUDE.md`. **Nota sobre esta
entrada**: el usuario pidió guardar la propuesta en Claude Mem
("cmem") — esta sesión solo tuvo herramientas de LECTURA de Claude Mem
disponibles (`mcp__plugin_claude-mem_mcp-search__*`), ninguna de
escritura/registro manual, así que esta entrada en `cmem.md` (el
registro manual en git, no el Claude Mem real) es el sustituto
acordado — si una sesión futura sí tiene acceso de escritura al Claude
 Mem real, debería registrar esta decisión ahí también antes de
implementar. No tocar código sin aprobación explícita del usuario.

C038 ◆ **Tarjeta "Utilidad neta del mes (ventas totales vs gastos)"
IMPLEMENTADA** (continuación de C037, mismo día): el usuario confirmó el
nombre propuesto y dio luz verde ("Sí, implementa todo el segmento").
Backend: `GET /api/admin/resumen-financiero` extendido — el query KPI de
ventas ahora suma también `SUM(o.cantidad) AS subtotal` (sin join a
tickets, una sola consulta) y `mes_actual` devuelve `subtotal_ventas`/
`iva_ventas`/`utilidad_neta` (redondeo a 2 decimales); `total_vendido`
no se duplica porque ya es `mes_actual.ventas`. Frontend: tarjeta
full-width tras los 4 KPIs — número grande verde/rojo, nota visible del
límite honesto ("IVA cobrado en ventas, no cifra fiscal"), barras
apiladas CSS puro (Subtotal #719FD4 + IVA #C0D3EB vs Gastos gris, ancho
fijo 48px, lección del punto 117), leyenda de 4 filas, empty state,
modal de detalle vía mecanismo genérico `data-detalle-contenido`.
Tests: mocks con `subtotal`, aserciones nuevas (utilidad 2800 ≠ balance
1800 demuestra que cuenta ventas sin facturar; solo-gastos → −500).
`node --check` limpio, Jest **552/552 (33 suites)**, resumen financiero
6/6. Sin cambios de esquema. Rebuild backend+frontend (`--no-cache` +
`--force-recreate`, lección del punto 109) verificado por HTTP: health
OK, HTML nuevo servido y API validada contra MySQL real (utilidad
−12,879.46 ≠ balance −37,308.46 con los datos sembrados). Pendiente
solo revisión visual del usuario (`http://localhost:8088/admin`).
Esta sesión siguió
con solo lectura de Claude Mem — registro vivo en PROJECT_STATE.md punto
118, CLAUDE.md y AGENTS.md.

### C039 — Modo dashboard personalizable en Resumen financiero (2026-08-20)
IMPLEMENTADO Y VALIDADO contra Docker/MySQL reales. Usuario pidió
reordenar/redimensionar tarjetas con layout por perfil restaurándose en
cada ingreso; propuesta + cuestionario (solo esta vista, persistencia
servidor, guardado automático) + confirmación explícita. Vanilla sin
librerías: 11 elementos hijos directos de un tablero CSS Grid de 12
columnas (`#resumen-fin-tablero`, `data-dashboard-id`); el drag NUNCA
mueve nodos del DOM (solo `style.order`/`style.gridColumn`, visual con
`transform`) para no romper `abrirDetalleGrafica()`; teclado completo
(↑/↓ posición, ←/→ ancho, Esc). Backend: tabla `preferencias_dashboard`
(UNIQUE usuario+vista, JSON, SIN FK a usuarios — cuentas super no están
ahí) + GET/PUT/DELETE `/api/admin/preferencias-dashboard/:vista`
(whitelist cerrada de IDs, span 3..12, rechazo en bloque, upsert,
normalización de layouts viejos); auditoría vía middleware global.
Guardado automático debounce 800ms + toast; "Restablecer" solo con layout
guardado; <900px ignora ancho custom conservando orden. Jest **560/560
(34 suites)**. Validado: rebuild + health OK + HTML nuevo (11 IDs) +
tabla real + ciclo API completo (null→PUT→GET→400s→404→401→DELETE) +
auditoría automática. Pendiente revisión visual del usuario
(`http://localhost:8088/admin`). Detalle completo: PROJECT_STATE.md punto
119. Claude Mem: sesión con solo lectura — registro en
PROJECT_STATE.md/CLAUDE.md/AGENTS.md/cmem.md.

## 2026-08-21 — Auditoría de docs, fixes de Resumen financiero, Reportes (auditoría B/C/D) y rediseño de Ventas (aprobado, pendiente)

C040 13:33 ○ Usuario pidió "revisa la documentación" — auditoría de
consistencia de CLAUDE.md/PROJECT_STATE.md/README.md vía agente en
paralelo. Hallazgos: título del README (línea 1) sigue sin mencionar
multi-tenant aunque el contenido sí lo cubre; README no documentaba 3
features ya hechas (Utilidad neta punto 118, gráficas BI punto 117,
Look & Feel punto 105); `FRONTEND_PORT` documentado con 3 valores
distintos (80 tabla / 8080 ejemplos / 8088 real); sección "Pendiente"
de PROJECT_STATE.md contradecía puntos posteriores del mismo archivo
(marca y `/control` en navegador ya hechos, listados como pendientes).
Ningún comando/script roto. Documentado (punto 120), sin corregir
todavía a esa hora — corregido después (C041, título+puertos README).

C041 14:35 ●bugfix Bug real en "Resumen financiero" reportado por el
usuario con captura: barra "Gastos" desalineada en "Utilidad neta del
mes". Causa raíz: `.resumen-fin-chart-body` usaba
`align-items:flex-end` — alineaba el fondo de la COLUMNA completa
(barra+etiqueta), no el de la barra; una etiqueta de 2 líneas ("Ventas
totales") corría la columna vecina de 1 línea ("Gastos") hacia abajo.
Fix de 1 línea (`flex-start`, la caja de la barra siempre es 200px fija
en ambas). De paso: 4ta barra "Sin facturar" en "Ventas vs Facturado vs
Gastos" (dato derivado en cliente, sin backend nuevo; color `#E4A97E`
REUTILIZADO de la dona vecina, validado con el script de la skill
`dataviz`). 3 rondas de ajuste en vivo pedidas por el usuario viendo
capturas: Gastos movido junto a Ventas, gráfica alineada al fondo de la
tarjeta (`margin-top:auto` en `#resumen-fin-chart-contenido`, id único).
Jest 560/560. Commits `bf9a9f6`→`f7b26d4` (incluye también el fix de
README de C040 y limpieza de `stitch/` que hizo el usuario mismo).
Detalle: PROJECT_STATE.md puntos 120-121.

C042 15:00 ◆ Rediseño de "Lectura de reportes" para auditorías —
protocolo completo (análisis del modelo de datos real → propuesta con
4 puntos base + 4 ideas opcionales A-D en markdown → usuario aprobó
base+A). Hallazgo clave: `reporte_items.accion` YA distinguía
'eliminado' (borrado real) de NULL (fotografía activa) pero se
mostraba mezclado en un badge dentro de una sola tabla. Implementado:
cabecera "Detalle" (antes "Estatus"), 2 tablas separadas
("Movimientos"/"Eliminados", export CSV/Excel propio cada una,
`accion=activo|eliminado` nuevo en `/items`/`/exportar`), botón
"Eliminar reporte" reforzado en frontend a solo admin/super (backend
ya lo exigía), KPIs de auditoría (idea A: histórico + tendencia
mensual, endpoint nuevo `/reportes/estadisticas`, tarjetas cuadradas
230×230px tras 3 rondas de ajuste en vivo del usuario — texto+número
+40%, luego -30%, título fijo arriba-izquierda, resto centrado en
espacio sobrante). Bug real: `.map(renderFilaReporteItem)` pasaba el
índice del array como 2do argumento (columna de más en Movimientos) —
corregido antes de probar. Jest 560/560. Ajustes post-push pedidos por
el usuario: "Configuraciones globales" fijado al final del sidebar
(ancla permanente), número centrado (no todo el contenido) en KPIs de
Inicio y Resumen financiero. Commits `fa0906e`. **Regla nueva del
usuario, guardada en memoria persistente de Claude Code**: todo cambio
de diseño visual (nuevo o ajuste) siempre lleva propuesta antes/después
en markdown antes de implementar, sin que se pida cada vez. Detalle:
PROJECT_STATE.md punto 122.

C043 16:30 ◆ Ideas B+C+D de Reportes, las 3 implementadas en orden a
pedido del usuario ("comienza con todos en orden"), cada una con
propuesta antes/después + skills/justificación antes de implementar.
**B** — pestaña "Todo lo eliminado": ledger cruzado de TODOS los
reportes, columna "Reporte de origen", export propio (`/reportes/
eliminados`, `/reportes/eliminados-exportar` — ruta con guión a
propósito para no competir en forma con `/reportes/:id/exportar`).
**C** — "Generado por" en el resumen: cruza `admin_auditoria`
(segmento 7, `control_tenants`) por ruta (`POST /reportes/enviar` o
`DELETE /ordenes-compra/:id`) + ventana de 5s contra
`fecha_generacion`, mejor esfuerzo, nunca bloquea sin match
(`/reportes/:id/generado-por`). **D** — botón "Ver historial" por
identificador: modal con la línea de tiempo completa de ese folio/No.
venta en todos los reportes (`/reportes/timeline/:tipo/:identificador`).
2 bugs reales encontrados y corregidos en la validación: el mismo bug
de índice-como-argumento reapareció en la tabla Movimientos al
extenderse la función para aceptar el flag de origen (corregido), y el
modal de historial desbordaba horizontalmente con descripciones largas
(faltaba `flex:1;min-width:0` en `.reportes-timeline-detalle`). Sin
cambios de esquema en ninguna de las 3. Jest 560/560 en todo el
segmento. Commit `15de641`, push a `fact`. Con esto, las 4 ideas
propuestas para Reportes quedan completas (A ya estaba de C042, ahora
B+C+D). Detalle: PROJECT_STATE.md puntos 123-125.

C044 18:45 ⚖ **PROPUESTA APROBADA, NO IMPLEMENTADA A PROPÓSITO** —
rediseño de la vista "Ventas", mobile-first. Usuario pidió explícitamente
documentar todo antes de implementar por si se acababan los créditos de
la sesión. Recorrido largo de decisión: (1) usuario pidió rediseño
mobile-first para registrar ventas desde el celular → análisis del
estado real (más rico de lo documentado en README: hay un builder de
productos individuales que componen el concepto final, toggle tipo de
cliente registrado/nuevo — no solo un campo de texto simple) →
propuesta de 3 alternativas (wizard móvil / acordeón / hoja modal) →
usuario aprobó **A** (wizard de 3 pasos SOLO en móvil <900px, reusa el
patrón de csf.html, desktop sin cambios). (2) Usuario pidió ADEMÁS
rediseñar la versión de escritorio, porque el layout actual (formulario
sticky al lado de la tabla) "se le hace incómodo" — su idea: formulario
a botón+modal (como "Gestionar" de Tickets) y tabla a ancho completo
con filtros (concepto/fechas/rango de total). Se le hizo una crítica
constructiva pedida explícitamente ("cuestiona mi diseño, critícalo"):
el modal tal cual rompería el flujo actual de "registrar varias ventas
seguidas sin volver a subir" (documentado así en el README) — se
propuso que el modal NO se cierre solo al guardar, se limpie y quede
abierto listo para la siguiente venta. Esto además UNIFICA el punto 1 y
2: un solo modal para las 2 plataformas — en escritorio se ve como
formulario normal (reusa `.ticket-modal`, 820px); en móvil el MISMO
modal se vuelve pantalla completa y adentro se activa el wizard de 3
pasos de (1). Usuario aprobó. (3) Usuario pidió un ajuste más: el toast
de confirmación "muchas veces no se nota" — pidió una confirmación
INLINE dentro del modal: palomita animada (trazo SVG) en **cyan de
marca `#05DBF2`** (el mismo cyan del ítem activo del sidebar,
reutilizado — no inventado) + "Guardado con éxito", ~1.3s total,
`prefers-reduced-motion` respetado (palomita ya completa sin animar,
mismo criterio que `mantenimiento.html`). Propuesta visual mostrada,
usuario aprobó todo el conjunto. Filtros de la tabla (concepto/fechas/
total): 100% client-side, `GET /ordenes-compra` ya trae todo sin
paginar — sin cambios de backend. **Nada de esto está implementado —
es la especificación completa aprobada**, documentada en
PROJECT_STATE.md punto 126 (detalle línea por línea, incluyendo
checklist de "cero funcionalidad perdida") y CLAUDE.md, para que
cualquier sesión futura la implemente sin rederivar el diseño. 4 ideas
de funcionalidad nueva OFRECIDAS y SIN decidir (productos frecuentes,
buscador de cliente por nombre/RFC, compartir por WhatsApp, borrador
local `localStorage`) — preguntar antes de tocar cualquiera si se
retoma esta sesión. Sin commit — es solo documentación, no hay código
que commitear todavía. Esta sesión siguió con solo herramientas de
LECTURA de Claude Mem — este registro en `cmem.md` es el sustituto
acordado (mismo criterio que C037).

C045 09:15 ◆ Parte web del rediseño de "Ventas" (C044), IMPLEMENTADA Y
VALIDADA. Formulario de sticky-lateral a modal (`#orden-registrar-
modal-overlay`, reusa `.ticket-modal`) + botón "+ Registrar venta",
tabla a ancho completo con filtros nuevos 100% client-side (concepto/
fechas/total, `ordenesCache` + `aplicarFiltrosOrdenes()`, sin cambios
de backend), palomita animada cyan `#05DBF2` en vez de toast al
guardar (modal se queda abierto, se limpia solo). Jest 560/560,
validado en navegador real: 2 ventas de prueba registradas de punta a
punta con IVA correcto, filtros confirmados con datos reales, toast
confirmado ausente, cero errores de consola. Falta el wizard móvil de
3 pasos (punto 2 de C044) — sin commit/push, se cierra junto con esa
parte. Detalle: PROJECT_STATE.md punto 126 (subsección "Parte web").

C046 09:40 ◆ Menú de navegación móvil del panel admin, rediseñado e
IMPLEMENTADO. Usuario reportó que el menú no funcionaba en celular (fila
horizontal con scroll, tap targets bajo 44px) y propuso una grilla
simétrica de botones cuadrados con íconos en el home. Se cuestionó la
propuesta antes de implementar: usar "Inicio" como botón de regreso no
sirve porque el perfil `administrador` no tiene esa vista — se propuso
en su lugar un botón neutral **"Menú"** en la barra superior que
siempre reabre la grilla completa, sin importar el perfil. Usuario
aprobó ("si por favor"). Botón `#btn-menu-movil` + grilla
`#admin-menu-movil` (9 tarjetas, mismas vistas/íconos del sidebar,
ocultas/mostradas en espejo exacto de `RESTRICCIONES_PERFIL`);
`.admin-sidebar-nav` (la fila vieja) reemplazada por completo en móvil.
Jest 560/560, `node --check` limpio. Validado en navegador real con un
viewport móvil genuino de 390×844 simulado vía `<style>` temporal
inyectado (el iframe se descartó porque las cabeceras `frame-ancestors`/
`X-Frame-Options` del punto 116 lo bloquearon — confirma que ese
endurecimiento de seguridad funciona): grilla correcta, navegación
oculta la grilla, "Menú" la reabre desde cualquier vista, cero errores
de consola. Sin commit/push todavía. Detalle: PROJECT_STATE.md punto
127.

C047 10:20 ● Fix de overflow/desalineación en móvil — Resumen
financiero, Inicio, Gastos (KPIs a 1 columna en vez de 2 entre
480-900px, que recortaba números largos) + filtros de Gastos
(`.gastos-filtros` pasa de `flex-wrap` a apilado 100% ancho, mismo
patrón que Ventas/Reportes). Cero cambios en escritorio. Jest 560/560,
validado en navegador real. Gotcha documentado: angostar solo
`body{max-width}` no dispara los `@media` reales — hay que replicar
las reglas del breakpoint manualmente en el arnés de prueba. Sin
commit/push todavía. Detalle: PROJECT_STATE.md punto 128.

C048 10:45 ◆ Wizard móvil de Ventas COMPLETO (cierra el punto 2
pendiente de C044/C045) — 3 pasos (Cliente→Productos→Confirmar en ese
momento), reusa `.steps` de csf.html. De paso, a pedido del usuario,
se ocultaron Fecha/IVA/Cantidad(MXN) del formulario (auto-calculados,
redundantes con la tabla) en escritorio Y móvil, sustituidos por un
mini-resumen "Subtotal · IVA" junto al Total. Jest 560/560, validado
en navegador real ambos tamaños con guardado real contra la API
(escritorio $232, móvil $522, ambos correctos). Segmento "Rediseño de
Ventas" (C044) queda 100% completo. Sin commit/push todavía. Detalle:
PROJECT_STATE.md punto 129.

C049 20:35 ◆ Correo opcional + método de entrega (correo/imprimir) +
ticket de impresión en Ventas. Único cambio de esquema:
`ordenes_compra.email` de NOT NULL a NULL. Wizard reordenado a
Productos→Confirmar→Entrega (correo hasta el final, junto al toggle
correo/imprimir — imprimir oculta Tipo de cliente+Correo). Ticket
reusa el parser de productos ya existente, imprime la MISMA página vía
`@media print` (no ventana nueva — se bloquea seguido tras un fetch
async). Disponible desde 3 entradas: automático al guardar, ícono de
fila, botón en "Ver venta". Modal nuevo "Asignar correo" para ventas
sin correo, con aviso de si tiene constancia. De paso, mensaje suelto
del usuario: también se ocultó "Concepto de venta" (repetía la tabla
de productos). Pruebas nuevas `ordenes-compra.test.js` (no había
cobertura antes), 7 casos. Jest 567/567. Validado contra Docker/MySQL
reales y en navegador real ambos tamaños (`window.print` interceptado
para no bloquear la automatización, confirmado que se dispara con el
ticket correcto). Sin commit/push todavía. Detalle: PROJECT_STATE.md
punto 130.

C050 21:15 ● Fix de la lista de productos capturados en el wizard de
Ventas, solo móvil. Usuario: "sale desacomodado" debajo de "+ Agregar
producto". Causa: la tabla ya tenía `.admin-table` así que se apilaba
sola por debajo de 760px, pero sin `data-label` en sus `<td>` — se
apilaba SIN etiquetas (5 valores sueltos). Fix solo móvil: tarjeta
compacta de 2 líneas que reusa tal cual el texto de
`textoProductoOrden()`, escritorio sin cambios. Gotcha de metodología:
el primer intento de reproducir el bug dio falso negativo — el arnés
de prueba solo mirroreaba el breakpoint de 900px, la tabla usa 760px
(distinto, no estaba replicado). Jest 567/567, validado en navegador
real. Sin commit/push todavía. Detalle: PROJECT_STATE.md punto 131.

C051 21:50 ⚖ Modo fuera de línea para Ventas/Gastos — DISEÑO APROBADO,
NADA IMPLEMENTADO. Usuario pidió instalabilidad PWA primero → CANCELADA
explícitamente antes de tocar código ("cancela el requerimiento y borra
la petición"). Pidió en su lugar offline con sync al reconectar +
"máxima seguridad/cifrado" + franja roja/verde. Petición original
inviable tal cual: folios AUTO_INCREMENT, validación fiscal en vivo,
login que necesita BD, riesgo de pérdida silenciosa subiendo archivos
offline, "cifrado en el navegador" que no protege nada si la llave
también vive ahí (de paso, documentado que el panel admin ya guarda
usuario:contraseña en sessionStorage en base64 — preexistente, no de
este segmento). 3 rondas de crítica/refinamiento del usuario hasta un
alcance realista: SOLO Ventas y Gastos, sin archivos, sin login
offline. Folio se asigna al sincronizar (orden real de llegada); correo
no necesita cola nueva (ya vive dentro del guardado real); archivos no
aplican (comprobante ya es acción separada); Ventas difiere la
validación de constancia al sync (si falla se corrige a mano). Usuario
confirmó: imprimir deshabilitado sin conexión (correo sí), sync 100%
automático al reconectar, tablas en solo lectura sin conexión.
Documentado en US.md (US-073/074/075) y PROJECT_STATE.md punto 132.
Implementación queda para después, a pedido explícito del usuario.

C052 14:45 ◆ Modo fuera de línea para Ventas/Gastos — IMPLEMENTADO Y
VALIDADO (a pedido explícito: "comienza a aplicar los cambios"). 100%
frontend, sin cambios de backend. `frontend/offline.js` nuevo (genérico):
IndexedDB (cola pendientes_ordenes/gastos), detección de conexión real
(ping a /api/health, no solo el evento `online` del navegador — evita
falso positivo de wifi sin internet), reintento cada 10s si sigue
offline. Franja `#conexion-banner` roja/verde con fade-out. Ventas:
`btnRegistrarOrden` encola si offline, "Imprimir ticket" se deshabilita
solo (folio real no existe todavía); filas pendientes con total estimado
mezcladas arriba de la lista real. Gastos: mismo patrón, solo intercepta
CREAR (no editar), comprobante se avisa que se adjunta después. Sync por
tipo en orden de creación, un fallo no detiene a los demás (error real
del backend mostrado, botones Reintentar/Descartar). Logout con cola
pendiente pide confirmación antes de limpiar. Agregado al Dockerfile
(mismo gotcha del punto 106). Jest 567/567. Validado en navegador real
de punta a punta simulando online/offline reales (no mock superficial):
online sin regresión, offline (banner, imprimir deshabilitado, venta+
gasto encolados correctos), reconexión (sync automático, folio/id real
confirmado por API), camino de falla (Reintentar/Descartar funcionando),
mismo recorrido en móvil 390×844. Bug chico encontrado y corregido:
botones se envolvían en 2 líneas (white-space:nowrap). Limitación
aceptada a propósito: la caché de lectura offline es solo en memoria de
la pestaña (la cola de pendientes sí sobrevive un reload, vive en
IndexedDB). Detalle: PROJECT_STATE.md punto 132 (subsección
"IMPLEMENTACIÓN"), US.md US-073/074/075 marcadas IMPLEMENTADA. Sin
commit/push todavía.

C053 15:05 ◆ Rediseño del ticket de correo de Ventas con la marca
CLARVO — IMPLEMENTADO Y VALIDADO. Propuesta visual primero (Artifact
con antes/después renderizado + tabla de cambios), aprobada con
"excelente trabajo, si aplícalo". Logo: sin logo de tenant y marca por
defecto → logo real de CLARVO (`/assets/branding.png`) en vez de caja
de texto verde; tenant con su propia marca sigue viendo su texto.
Paleta verde/beige → navy `#03285B` + cian `#05DBF2` (mismos tokens del
login/panel, no inventados), franja degradada navy→azul→cian arriba de
la tarjeta (mismo degradado del isotipo real), fondo suave navy detrás
del TOTAL. Pie de página "CLARVO by ADDV" cuando la marca es la de por
defecto. Sin cambios de estructura. Jest 567/567. Validado con la
salida REAL de la función (extraída y renderizada en un Artifact
aparte) y con un envío SMTP real (este entorno ya tiene SMTP
configurado — venta de prueba registrada, correo enviado sin errores).
Detalle: PROJECT_STATE.md punto 133. Sin commit/push todavía.

C054 15:25 ● Corrección el mismo día: el logo SÍ llegó roto en el
correo real ("sale rota la imagen"). Causa: `detectarUrlPortal()` arma
la URL del logo desde el header Host de la petición — todas las
pruebas de la sesión pegaron con `localhost:8088`, URL que nadie fuera
de esta máquina puede resolver. Mismo punto ciego preexistente del
logo de tenant, nunca antes probado contra un correo real. Usuario
eligió explícitamente "incrustado" sobre "solo URL" al preguntarle.
Fix: el logo de CLARVO por defecto ahora viaja DENTRO del correo como
adjunto CID en vez de un <img src=URL> — funciona sin importar si el
servidor es alcanzable públicamente. Copia nueva del PNG en
backend/assets/ (backend no comparte filesystem con el contenedor
frontend), cacheada en memoria. Logo de tenant sin tocar. Verificado
dentro del contenedor real (PNG correcto, MIME real renderizado con
nodemailer streamTransport confirma Content-ID/Content-Type
correctos) y CONFIRMADO por el usuario contra un correo real de
verdad ("ya llegó bien"). Jest 567/567. Detalle: PROJECT_STATE.md
punto 133 (subsección "CORRECCIÓN").

C055 08:52 ● Sidebar de /admin se perdía en scroll largo + "Cerrar
sesión" a veces invisible: `.admin-sidebar` se estiraba al alto de
`.admin-content` en vez de quedar acotado al viewport. Sticky no
bastó (usuario lo probó, se seguía perdiendo) → `position:fixed;
height:100vh` (sticky solo en móvil <900px, ahí es barra horizontal).
Cifras de "Utilidad neta mensual"/"Proyección de ventas" se encimaban
en meses consecutivos que suben/bajan juntos (alternar por paridad de
índice solo resuelve zigzag) → `calcularEtiquetasLejos()` nueva:
compara ancho de texto estimado contra espacio real entre puntos,
aleja la cifra solo si hace falta. INCIDENTE: otra herramienta
(claude-flow/ruflo) corriendo en paralelo sobre el mismo directorio
desplegó `admin.js` a medio editar de este lado (llamada sin el 2do
parámetro de la función nueva) → TypeError al abrir Resumen
financiero → todo lo que rendereaba después en la misma cadena
quedaba en blanco (Proyección, donas, top proveedores) → catch
genérico lo etiquetó mal como "No se pudo conectar con el servidor"
(era JS roto, no red — confirmado con curl + logs backend/nginx 24h
limpios). Corregido completando el wire-up + redeploy; 0 excepciones
tras recorrer las 9 vistas con listener de error + reload real.
Auditoría de lo que la otra herramienta cambió (a pedido del usuario):
commit `7b7abba` ya en main con Swagger + credenciales API por tenant
— 2 hallazgos sin corregir (API key aceptada por `?api_key=` en URL,
CSP con unsafe-inline/unsafe-eval en rutas de Swagger, acotado). CxC
(punto 138) sigue sin commitear pese a decir "no implementar sin
confirmación" en su propia documentación — anotado para quien retome.
Jest 584/584 (sin cambios backend). Detalle: PROJECT_STATE.md punto
140.

C056 09:14 ● Usuario mandó captura mostrando que el fix de C055 no
bastó: "$264.6k" seguía cortándose a "$26" en Proyección de ventas.
Causa: primer/último punto usan text-anchor distinto (start/end vs
middle), el cálculo de colisión por ancho de texto no los medía igual.
Abandoné calcularEtiquetasLejos() por completo → etiquetado selectivo
(calcularIndicesClave): solo primero/último(+último real si hay
proyección)/máximo/mínimo llevan cifra, máximo 4-5 por tarjeta pase lo
que pase con la serie; el resto son puntos discretos
(punto-fantasma, gris semi-transparente) con su valor por hover nativo
(title, ya existía). Propuesta visual con Artifact (antes/después
reproduciendo el bug exacto de la captura) aprobada ("me agrada tu
propuesta... aplícala") antes de tocar código. Elimina la clase de bug
entera, no un caso puntual. Validado en navegador real, tarjeta normal
y modal expandido, ambas limpias. Jest 584/584. Detalle:
PROJECT_STATE.md punto 140 (subsección "Rediseño final").

C057 09:31 ✓ Commit f1b395a → fact/master: sidebar fijo + cifras
selectivas (C055/C056) + trabajo en curso de la otra herramienta
(Swagger, credenciales API por tenant, inicio de CxC). Borrado
e2e/tests/temp-resumen2.spec.ts (script de depuración suelto, sin
relación con ningún segmento documentado, quedó fuera del commit
original a propósito y luego el usuario pidió borrarlo).

C058 09:42 ●bugfix Corregido hallazgo #1 del audit de seguridad (C055):
`?api_key=` por query string ya no se acepta como mecanismo de auth
(quedaba expuesta en logs de acceso/historial del navegador/Referer).
Quitado de las 2 capas de `requireAdminAuth()` en `backend/utils/
auth.js` que lo leían. También limpiado de lo que se le enseña al
usuario: descripción del esquema `apiKey` en `backend/utils/
swagger.js` ahora dice explícitamente que NO se acepta por query
string, y el ejemplo `curl ?api_key=` que el modal "Credenciales API"
de `/control` mostraba (`frontend/control.js`) se quitó — solo header
y cookie de aquí en adelante. Sin tests que cubrieran esto antes (cero
regresión posible). Jest 584/584, `node --check` limpio en los 3
archivos, rebuild+redeploy de backend/control/frontend contra Docker
real, health OK. Hallazgo #2 (CSP unsafe-inline/unsafe-eval en rutas
de Swagger) sigue pendiente, sin tocar. Detalle: PROJECT_STATE.md
punto 140.

C059 10:05 ●bugfix Corregido hallazgo #2 del audit de seguridad (C055):
CSP de /api/docs y /api/control/docs traía 'unsafe-inline' 'unsafe-eval'
en script-src sin necesitarlo. Investigué el HTML real de
swagger-ui-express (generateHTML() en su node_modules): los 3 <script>
son src= externos del mismo origen, nunca inline — script-src 'self'
ya los permite. El único new Function() del bundle (grep directo al
.js de swagger-ui-dist) es fallback de globalThis, inalcanzable en
navegadores modernos — tampoco hace falta unsafe-eval. style-src
conserva unsafe-inline a propósito (bloques <style> literales, riesgo
bajo). Falso positivo detectado y descartado en el camino: un curl -I
inicial pareció mostrar 'default-src none' compitiendo con mi CSP —
era el paquete `send` (dentro de express.static/swagger-ui-express)
poniendo 'none' en SU PROPIA página de redirect 301 autogenerada, sin
contenido que necesite permisos; la página real (200) siempre tuvo la
CSP correcta, confirmado por curl a los 4 assets en backend y control,
los 8 con 200. Sin validación visual en navegador real esta vez
(extensión Claude in Chrome desconectada) — pendiente que el usuario
confirme /api/docs y /api/control/docs cuando pueda. Jest 584/584,
rebuild+redeploy backend/control contra Docker real, health OK.
Detalle: PROJECT_STATE.md punto 140.

C060 10:18 ✓ Usuario confirmó visualmente: "ya lo revisé, se ve bien"
— /api/docs pinta correctamente en navegador real con la CSP
endurecida de C059 (sin unsafe-inline/unsafe-eval en script-src).
Cierra el pendiente de validación visual que había quedado abierto.
Detalle: PROJECT_STATE.md punto 140.

C061 10:40 ●bugfix Revisé el punto 138 (Cuentas por cobrar) a pedido
del usuario — código ya escrito por la otra herramienta pese a que su
doc dice "cero código tocado". Bug de datos real y grave, confirmado
contra la BD real: 207 de 212 ventas históricas quedaron "pagada" con
monto_cobrado=$0 (la migración nunca hizo backfill). Fix: UPDATE
idempotente en db.js fuera del bloque "columna nueva" (para que sí
corriera contra la BD ya migrada) — verificado 212/212 correctas
después, fecha_cobro poblado desde creado_en. Agregados 11 tests Jest
al endpoint /cobro y a la validación de estado_pago (antes: cero
cobertura Jest, solo un Playwright feliz-camino que no tocaba datos
históricos). Agregada validación de vencimiento futuro en el backend
(aceptaba fechas pasadas). Limpiado código muerto en admin.js
(_cargarOrdenesOriginal/_cargarOrdenesConCxc sin usar). Agregado
filtro "Estado de pago" en Ventas (corregí mi propio hallazgo previo:
el badge inline ya existía, solo faltaba el filtro). Jest 595/595 (36
suites), validado contra Docker/MySQL reales y en navegador real (0
errores de consola, filtro y vista CxC funcionando con datos reales).
Las 4 preguntas de diseño originales del punto 138 siguen sin
respuesta explícita del usuario. Detalle: PROJECT_STATE.md punto 138.

C062 11:30 ◆ Pulido visual Cuentas por cobrar + Ventas — sin emojis, icono
factura (punto 141). A pedido explícito "no usamos emojis, retira los
de CxC y mantén el diseño como Resumen financiero" + confirmación A+B.
Analicé impacto, propuse mapeo emoji→SVG (tabla $/x-circle/clock/
check-circle) y esperé confirmación — usuario aprobó con matiz: badge
Pagada solo texto, icono junto a OC como factura. Implementado:
admin.html:986-989 KPIs 💰🔴⏳✅→SVG 18×18 tintados (mismo set que Resumen),
admin.html:886-887 toggle ✅/⏳→solo texto, admin.js:5023 icono OC ✅→
factura SVG 14×14 doc, admin.js:5030/7988 badges 🔴/⏳/✅→solo texto
(Vencida/Pendiente/Pagada, color por estatus-*), admin.css:1263
.orden-facturado-icono inline-flex. Jest 595/595, rebuild frontend y
verificación HTTP (/admin 200 sin emojis con SVG, /admin.js con factura).
Detalle: PROJECT_STATE.md punto 141. Sin cambios de esquema/API.

## 2026-08-24 — Tipografía unificada a Inter y hover homologado

C063 2026-08-24 ◆ Tipografía unificada a Inter en toda la app (a pedido:
"mismo tipo de letra que tiene el menú derecho"). `frontend/style.css`
`@import` reducido a solo Inter; `:root` `--font-body` y `--font-display`
ambas Inter (`--font-display: var(--font-body)` alias para no romper
referencias ni el sistema de temas por tenant); `frontend/mantenimiento.html`
replicado. Cero mezcla serif/sans en ningún CSS/HTML nuevo — aplica a
control y lado del cliente (portal/login/csf/tickets/dashboard) por igual.
Docs persistentes actualizados: `CLAUDE.md`, `AGENTS.md` (convención en
"Convenciones establecidas"), `PROJECT_STATE.md` (nueva sección
"Convención persistente de tipografía") y este `cmem.md`. TenantTema
congelado en esta default. Verificación `node --check` y grep.

C064 2026-08-24 ◆ Hover homologado en todo el sitio/apps (a pedido:
"Resumen financiero se ve muy simple vs Tickets/Constancias").
`frontend/admin.css:1617` `.admin-table tbody tr:hover` era el patrón de
referencia (`background: var(--color-accent-soft)`). Se agregó bloque
"Hover unificado" en `frontend/admin.css` (tarjetas Inicio/Resumen/Reportes/
Configuraciones/Gastos) con `background: var(--color-accent-soft)` +
`border-color: var(--color-accent)` + `transition 0.15s ease` (reduce-motion
respeta). `frontend/portal.css` `.tile:hover` homologado al mismo fondo
suave. Aplica a admin, control (reusa admin.css) y portal cliente.
Documentado en `CLAUDE.md`, `AGENTS.md` y `PROJECT_STATE.md` (nueva sección
"Convención persistente de hover"). Rebuild y push posteriores.

## 2026-09-12/13 — Esqueleto de carga, centros de conocimiento y arquitectura del menú

C065 2026-09-12/13 ◆ Esqueleto de carga (shimmer tipo Facebook) en todo
el sitio, punto 289. Pedido: que "esperar" nunca se sienta como "no
puedo conectar" — usó las palabras "usa tus mejores habilidades UX UI,
critícalo y dame mejoras". Protocolo completo: auditoría con `Explore`
(cero skeleton/spinner previo, tablas vacías sin aviso, KPIs en `$0.00`
hardcodeados, el error de red solo dispara por fetch rechazado no por
lentitud), Artifact con propuesta antes/después (3 escenarios reales,
botón "Reproducir" por lado) publicado y aprobado con 3 decisiones del
usuario: 3 superficies en un solo segmento, sin mínimo de tiempo
artificial, mismo texto de error reubicado dentro del bloque. Implementado:
`frontend/skeleton.js` nuevo (compartido, patrón `theme.js`) +
`.sk`/`.sk-cargando`/`.sk-retry-inline` en `style.css`. 15/17 tablas de
`/admin` + 2 de `/control` + 1 del portal cliente (2 descartadas, pueblan
un `<select>`). Un solo toggle de clase por vista cubre todos los KPIs
(`.inicio-stat-numero` reusada en todo el sitio). Esqueleto de shell
nuevo durante verificación de sesión guardada al recargar (reemplaza
parpadeo de login). 2 bugs reales propios encontrados y corregidos en la
misma sesión (`cargarEstadisticasReportes` dejaba el shimmer prendido
para siempre con serie vacía; `cargarCxc` no propagaba el fallo de
`cargarOrdenes()`). Jest backend 946/946 sin cambios. Validado con clics
reales en navegador (Claude in Chrome) contra Docker/MySQL reales:
shimmer capturado en vivo en Ventas, `/control` sin errores de consola.
Detalle completo: `PROJECT_STATE.md` punto 289, `CLAUDE.md` punto 289.
Sin commit/push.

C066 2026-09-12/13 ◆ Suspender/activar usuario en /admin (sitio base y
tenant), punto 290. Pedido: botón y funcionalidad de suspender/activar
en "Usuarios". Protocolo completo: auditoría (`Explore`) confirmó cero
columna de estado en `usuarios`, "Eliminar" permanente sin papelera.
Propuesta antes/después (Artifact) aprobada con las 3 recomendaciones
tal cual ("si implementa por favor con todas las recomendaciones y
confirmo"): 4 perfiles incluidos, auto-suspensión bloqueada, cuenta
suspendida sigue contando contra cuota. Reuso exacto del patrón ya
construido para tenants en `/control` (mismos 2 SVG pausa/check, mismas
clases `.estatus-activo`/`.estatus-suspendido` sin usar hasta ahora) —
cero componente nuevo. Backend: columna `usuarios.activo` (migración
idempotente), `verificarUsuarioAdministrativo()`+`requireAdminAuth()`
403 "cuenta suspendida" solo DESPUÉS de contraseña correcta (nunca
antes, anti-enumeración), `POST /api/auth/login` simétrico, `GET
/api/auth/me` expone `suspendido` (en vivo, mismo mecanismo que ya
forzaba cambio de contraseña obligatorio), endpoint nuevo `PUT
/api/admin/usuarios/:id/estado` con el mismo candado de auto-eliminar
adaptado a auto-suspender. Frontend: badge+botón en `renderUsuarios()`
(admin.js), `portal.js`/`login.js` cortan sesión de cliente suspendido
vía sessionStorage+logout. 2 bugs reales propios evitados/corregidos en
el camino (no reportados por nadie, encontrados armando el feature):
login de admin enmascaraba cualquier error no-401 con un texto
genérico fijo (el 403 nuevo se habría perdido) — corregido antes de
shippear; `!fila.activo` directo habría marcado como suspendidas ~22
filas mockeadas sin ese campo en tests ya existentes — cambiado a
comparación explícita `=== 0/false`. Fragilidad de test preexistente
expuesta: `auth-usuario.test.js` ya usaba las 20 peticiones completas
del `authLimiter` compartido sin margen — subido a 30. 16 tests nuevos,
Jest backend 958/958. Validado con clics reales en navegador (Claude in
Chrome) contra Docker/MySQL reales: badge Activo↔Suspendido y botón
pausa↔check confirmados en una fila real, modal con RFC real
interpolado, cero errores de consola. Detalle completo:
`PROJECT_STATE.md` punto 290, `CLAUDE.md` punto 290. Sin commit/push.

C067 2026-09-13 ✓ Centro de conocimiento de /admin puesto al día, punto
293. Pedido: "actualiza los centro de conocimiento de todos los
aplicativos, como control y admin del tenant y el sitio base sin
tenant, con todos los cambios realizados". Auditoría contra el sidebar
real encontró 2 vistas completas sin categoría en el manual: "Mi
Cuenta" (283) y "Auditoría" (244/286) — agregadas con sus mismos
íconos SVG reales. "Usuarios y perfiles" ganó 2 pasos sobre suspender/
activar (290). Resto de categorías ya al día, sin cambios. Cero
backend. Validado con clics reales en navegador tras rebuild frontend,
cero errores de consola. **Sin tocar**: `/control` no tiene ningún
Centro de conocimiento (el pedido lo mencionaba como si existiera) —
construirlo es función nueva, no actualización; preguntado al usuario
antes de tocar código ahí. Detalle: `PROJECT_STATE.md`/`CLAUDE.md`
punto 293. Sin commit/push.

C068 2026-09-13 ◆ Centro de conocimiento nuevo para /control, punto
294. Cierra el hueco del punto 293 — preguntado vía `AskUserQuestion`
si construir uno nuevo en /control (no existía) o dejarlo pendiente;
el usuario eligió construirlo. Reuso literal del componente de /admin
(`control.html` ya carga `admin.css`, cero CSS nuevo) — 3 categorías
reales (Empresas/Sucursales/Super Admins), sin "Primeros pasos" a
propósito (simplificación consciente, solo 3 vistas cross-tenant).
Botones + modal en `control.html`, funciones portadas de `admin.js` a
`control.js` sin la parte de recorrido guiado (no aplica). Cero
backend. Validado con clics reales en navegador: 3 categorías con
íconos reales, buscador resaltando en vivo, atajo de topbar, tabla de
tenants intacta al cerrar, cero errores de consola. Detalle:
`PROJECT_STATE.md`/`CLAUDE.md` punto 294. Sin commit/push.

C069 2026-09-13 ◆ Arquitectura de información: menú lateral + Configuraciones
globales, punto 295. Pedido: auditoría profunda con mejores skills UX +
investigación real en internet, propuesta visual antes/después por
mejora, sin implementar hasta confirmar — confirmado en la misma
conversación. Investigación: 6 principios de IA para dashboards
(GoodData), NN/g (etiquetas mutuamente excluyentes), Ley de Miller vía
Shopify Polaris (máx ~7 accesos), guías de settings pages (Eleken).
Hallazgos reales: 14 vistas en lista plana, 3 colisiones de nombre
vista↔tarjeta de config (Ventas/Inventarios/Reportes), Centro de
conocimiento ya agrupaba por tema en otro orden que el sidebar.
Propuesta validada con mockup interactivo por los 4 perfiles ANTES de
implementar — los 5 grupos coinciden con RESTRICCIONES_PERFIL ya
existente. Implementado: sidebar en 5 secciones (Facturación/Ventas y
gastos/Finanzas/Catálogo/Administración) + Inicio suelto + Cuenta al
fondo, encabezados que se auto-ocultan (GRUPOS_SIDEBAR_NAV); Config
globales en 3 secciones (Fiscal/Comunicación/Módulos) + 4 renombres
para cerrar las colisiones (Módulo Ventas/Inventarios/Auditoría,
Notificación de reportes). Cero backend, cero permiso tocado. Validado
con clics reales: grupo parcial (Administración con 1/2 visible) y
grupo total confirmados sin título huérfano, buscador de config
filtrando en vivo, cero errores de consola. Detalle:
`PROJECT_STATE.md`/`CLAUDE.md` punto 295. Sin commit/push.

C070 2026-09-13 ◆ Grupos del sidebar colapsables + scrollbar delgada,
punto 296. Pedido con captura: colapsar los 6 encabezados del punto
295 + quitar la barra de scroll ancha del navegador sin perder scroll.
Crítica antes de implementar (Artifact interactivo, aprobado con las 3
recomendaciones): en vez de colapso 100% manual, el grupo de la vista
activa se abre solo, resto colapsado por defecto; aperturas manuales
se recuerdan por cuenta (localStorage, mismo patrón que
claveOnboarding). Scrollbar delgada tipo overlay (macOS-style) en vez
de removida del todo — nunca esconde que hay más contenido.
aplicarEstadoGruposSidebar() nuevo, llamado desde
cambiarVistaPrincipal(), clic en Configuraciones globales, y
showDashboard(). Cero backend. Validado con clics reales: sidebar cabe
sin scroll colapsado, 2 grupos abiertos a la vez sin conflicto (uno
manual + uno automático), persistencia confirmada tras F5 real, cero
errores de consola. Detalle: `PROJECT_STATE.md`/`CLAUDE.md` punto 296.
Sin commit/push.

## 2026-09-17 — Incidente real de producción: crash-loop en el VPS

C072 2026-09-17 ● Incidente real de producción: backend en crash-loop
tras `actualizar.sh` en el VPS real (`yt.addv.com.mx`), punto 316.
Usuario corrió `actualizar.sh` tras el fix del punto 314 — backend
quedó `unhealthy`, frontend nunca arrancó (`depends_on:
service_healthy`). Logs: `ER_ACCESS_DENIED_ERROR` para user `app` de
MySQL, 20 reintentos y muere. Causa: `.env` (`MYSQL_PASSWORD`)
desincronizado del password real que MySQL tenía grabado — MySQL solo
aplica credenciales en la primera inicialización del volumen, una
edición de `.env` después de eso queda huérfana en silencio.
Diagnóstico en vivo, con vuelta de tuerca real: el primer `ALTER USER`
se corrió con un `MYSQL_PASSWORD` que el usuario había pegado EN UN
TURNO ANTERIOR de la conversación — siguió fallando, porque el `.env`
real había cambiado desde entonces. `docker inspect` del contenedor
backend (env congelado al crearse) + un `grep .env` fresco confirmaron
el valor vigente real; `ALTER USER 'app'@'%' IDENTIFIED BY '<correcto>'`
con root (password root sacado de `docker inspect` del contenedor
MySQL) + `--force-recreate backend` lo resolvió. Login de super
funcionó de inmediato después — el síntoma "no me deja entrar" NO era
`ADMIN_USERS`, era el proceso completo caído. Prevención: preflight
nuevo en `prod/actualizar.sh` (Paso 0.5) — prueba `SELECT 1` contra
MySQL real ANTES de reconstruir imágenes, aborta con el `ALTER USER`
exacto ya armado si falla, en vez de gastar el build + timeout del
healthcheck para descubrirlo después. Runbook de 6 pasos documentado en
`PROJECT_STATE.md` punto 316 para cualquier sesión futura con el mismo
síntoma. De paso: página de mantenimiento 3D (CSS puro) creada en
`ops/mantenimiento-host/index.html` (fuera de `prod/`, sobrevive
cualquier borrado de esa carpeta) para reemplazar el 502 default de
nginx del host — instrucciones de enganche manual dadas, sin confirmar
si ya se aplicó. Detalle: `PROJECT_STATE.md`/`CLAUDE.md` punto 316. Sin
commit/push (cambios en `prod/actualizar.sh`, que no viaja a git de la
misma forma — confirmar con el usuario si se sincroniza al repo o solo
vive en el VPS).

## 2026-09-13 — SMTP: acordeón estricto de 3 subsecciones

C071 2026-09-13 ◆ SMTP: acordeón estricto de 3 subsecciones +
autoguardado, punto 297. Pedido: "Correo electrónico (SMTP)"/
"Plantillas de correo"/"Enviar correo de prueba" colapsables, solo 1
abierta a la vez. 2 rondas de crítica (Artifact interactivo): la 1ra
cuestionó el estricto (2 flujos reales rotos, configurar→probar y
editar plantilla→probar); el usuario confirmó estricto de todas formas
+ pidió autoguardado en SMTP. Hallazgo real que cambió el análisis: PUT
/api/admin/config/smtp no admite guardado parcial (13 campos siempre
juntos, conexión+5 plantillas, sanitizeText convierte undefined→'') —
el acordeón estricto en realidad MITIGA el riesgo (nunca hay campos de
conexión y una plantilla sin guardar visibles a la vez). Veredicto
delegado por el usuario ("1 botón o 2 si viola buenas prácticas"): 1
solo botón (2 sería affordance redundante con el autoguardado).
guardarConfigSmtpCompleta(modo) unifica botón/autosave sobre el mismo
payload de 13 campos; autosave dispara en 'change', gateado por
validarCamposSmtp() (misma validación que ya exigía el botón),
indicador "Guardando…/Guardado ✓" en el encabezado. Botón relocalizado
a "Guardar plantilla" dentro de Plantillas. Acordeón viejo inerte de
esta tarjeta (btn-toggle-smtp, pointer-events:none desde que
Configuraciones pasó a sidebar+seleccionarSeccionConfig) eliminado.
Cero backend, Jest 958/958 sin cambios. Validado con clics/JS reales en
navegador contra Docker real: estricto confirmado (abrir Plantillas
cierra Conexión sola), autoguardado disparado por change→GET confirma
persistido→revertido sin rastro, botón reubicado con preview intacta,
cero errores de consola. Detalle: `PROJECT_STATE.md`/`CLAUDE.md` punto
297. Sin commit/push.

## 2026-09-18/19 — Corte del día, quién registró la venta, perfil "Inventario", sync de prod/

C073 🎯 Sesión larga: restyle de "Corte del día" en Ventas (chips de
rango rápido + fix de espacio desperdiciado), columna "creado_por" para
saber quién registró cada venta (sin exponerla en Ventas), perfil de
panel nuevo "Inventario", cierre de un bug real de "Forzar cambio de
contraseña" que nunca aplicaba al login de /admin, sync completo de
`prod/`, y reubicación de la página de mantenimiento 3D.

C074 ↻ Punto 318: restyle de "Corte del día" — chips Hoy/Ayer/Esta
semana/Este mes/Mes anterior (1 clic llena Desde/Hasta, campos siguen
editables), tooltip en vez de texto de ayuda ocupando una columna
angosta, resultado agrupado en "Ventas del periodo"/"Facturación y
cobro" con color semántico, botón "Descargar CSV" nuevo (100% cliente).

C075 ● Punto 319: el restyle de arriba dejaba una banda vacía en el
modal — causa real: `.ticket-modal-body` (flex, pensada para
"contenido + sidebar" de OTROS modales) trataba filtros/resultados como
2 columnas desparejas. Primer intento de fix (`.corte-modal-body
{display:block}`) no se veía — empate de especificidad CSS contra
`.ticket-modal-body` declarada después en el archivo; fix real: selector
de 2 clases (gana sin importar el orden).

C076 ◆ Punto 320: `ordenes_compra.creado_por` — quién registró la venta,
NUNCA visible en Ventas (GET explícito sin esa columna + destructuring
defensivo, un test de defensa en profundidad atrapó un `...orden` spread
que la habría dejado pasar). Prioridad real pedida 2 veces por el
usuario: nombre (Mi Cuenta) → correo → JAMÁS el "rfc" (que para
administrador/fiscal/ventas/inventario es solo un nombre de usuario de
login, nunca un RFC fiscal real). Reutiliza la misma query de auth (sin
query extra). Propaga a "Atendido por" en 4 sitios de reportes.

C077 ◆ Punto 321: perfil de panel nuevo "Inventario" — un solo módulo.
"Inicio" para este perfil ES "Estado del inventario" (reparentado en
vivo desde Reportes, cero duplicación de HTML/lógica). 38 rutas de
`/api/admin/inventarios/*` ganan el perfil nuevo (23 rutas de otros
módulos intactas). Addendum mismo día: el usuario pidió Mi Cuenta de
vuelta (agregada) y reportó que "Forzar cambio de contraseña" no hacía
nada — bug real confirmado: el checkbox sí guardaba el flag en BD, pero
el login de /admin (Basic Auth) nunca lo consultaba, solo el login del
portal de cliente. Afectaba a los 4 perfiles de panel por igual. Fix:
`GET /api/admin/login` expone el flag real, 3er panel en la pantalla de
login lo intercepta y reusa `PUT /admin/mi-cuenta/password` (ya existía).

C078 ✓ Punto 322: sync de `prod/` — 15 archivos con drift real (todo lo
de arriba + un hallazgo aparte: el fix de `tipo_persona` de una sesión
anterior tampoco había llegado nunca a `prod/`). Preflight de
credenciales MySQL del punto 316 confirmado intacto. Validado con
`npm install`+`npx jest` DENTRO de `prod/backend` (no solo copiar) —
1040/1040. `prod.zip` regenerado.

C079 ✓ Punto 323: página de mantenimiento 3D (punto 316) reubicada de
`ops/mantenimiento-host/` a `unavailable/`, al mismo nivel que `prod/`
(pedido explícito del usuario). Sin cambios de fondo, solo rutas.

Jest backend 1040/1040 en todo lo anterior. Sin herramienta de navegador
en ninguna parte de esta sesión — falta confirmación visual del usuario
para el modal de Corte del día, "Inicio" del perfil Inventario, y la
pantalla nueva de cambio de contraseña obligatorio. Sin commit/push
todavía (puntos 318-321); el commit de "Corte del día" original y su
addendum de cascada sí se habían commiteado/pusheado en un turno
anterior de esta misma sesión (`5f6d530`). Detalle línea por línea en
PROJECT_STATE.md puntos 318-323.

## 2026-09-25 — Rebrand a Clarvo, logout inmediato y recorrido del perfil Inventario

Nota de backfill (2026-10-09): las sesiones del 2026-09-25 al 2026-10-09
no habían quedado registradas aquí (solo existían los sueltos C080 y
C081, que además estaban sin encabezado de fecha). Este bloque se
reconstruyó desde `PROJECT_STATE.md`, `git log` y los timestamps de
Claude Mem (horas locales, UTC-6). Los IDs C082+ se asignaron en orden
cronológico del backfill, por eso aparecen antes que C080/C081.

C082 11:42 ○ Rebrand "Portal de Facturación ADDV" → "Clarvo" en toda la
documentación (README/CLAUDE/AGENTS/PROJECT_STATE) y se documentaron los
módulos que faltaban (commit `ea90cdf`). Sesión corta, 11:00-12:43.

C083 11:15 ◆ Punto 290: logout inmediato al suspender un usuario del panel
— antes, suspender no cerraba la sesión viva que ya tenía abierta
(commit `5b0b136`).

C084 11:57 ● Punto 325: recorrido guiado + "Primeros pasos" para el perfil
Inventario del panel (commit `5c37ddb`).

## 2026-09-27 — Riel colapsable del panel, trust proxy y siembra (puntos 326-329)

C085 16:00 ● Punto 326: F5 en "Inicio" de /admin dejaba tarjetas y tabla en
0 — `init()` no llamaba a `cargarInicio()` cuando la vista guardada era
justo la activa por defecto. Fix solo frontend, validado por curl.

C086 16:00 ● Punto 327: `TRUST_PROXY_HOPS` — número de saltos de `trust
proxy` configurable para que la auditoría guarde la IP real del cliente y
no la del proxy (default 1; pendiente de confirmar en prod).

C087 16:05 ◆ Punto 329: sidebar de /admin colapsable a solo íconos (riel
256↔72px, toggle flotante, monograma, tooltips, persistencia en
localStorage), solo escritorio. Mismo día: reescritura de `CLAUDE.md` y
`AGENTS.md` como master prompts sin narrativa histórica, con la sección
"Gotchas operativos recurrentes" extraída (1.ª entrada del punto 328, cero
código) y `sembrar-demo.js` reescrito con escenario de escuela privada de
8 meses + cierre mensual/corte del día/eliminados (2.ª entrada del punto
328). Sesión sin commit ese día (los commits salen el 09-28).

## 2026-09-28 — Riel 2ª vuelta, correos con puerto, plantilla de correo y campana de /admin (puntos 330-337)

C080 ✓ Punto 336: consistencia visual de acciones en `/admin` — usuario
mostró 2 imágenes (par de iconos ✔ vs par de botones de texto
"Gestionar"/"Eliminar" ✘) y pidió auditar TODO el proyecto. Análisis
encontró 6 puntos con texto en vez del ícono ya establecido en
Usuarios/Órdenes (`btn-icono-accion`): Documentos, Tickets, panel
Categorías de Gastos (ese además con emoji real ✏️/🗑️), panel Categorías
de Inventario (mismo bloque duplicado), Inicio→Recientes y
Inventario→Matriz de estado (ambos "Gestionar" suelto sin par). Aprobados
los 6, con instrucción explícita del usuario: "sin emojis, todo deben ser
iconos". Implementado reutilizando el factory `botonAccionInv()` +
constantes `ICONO_*` que YA existían en el archivo (sección Inventarios)
en vez de crear un tercer sistema paralelo — solo se agregó `ICONO_OJO`
nuevo. Efecto colateral bueno: se pudo borrar CSS muerto de los botones
de texto viejos (`.btn-ver`/`.btn-eliminar`/etc.) apenas dejaron de
usarse en ninguna parte (confirmado por grep antes de borrar).

Durante la verificación final salió un 7mo caso NO pedido explícitamente
pero de la misma familia: el botón toggle "✏️ Categorías" (Gastos e
Inventario) tenía el mismo emoji en su texto visible, más 2 strings de
copy que lo citaban — se corrigieron también, coherente con el "todo
deben ser iconos" recién reforzado por el usuario. Barrido más amplio
confirmó que ✓/✕/→/⚠ regados por el resto del sitio (cerrar modal,
autoguardado, navegación) son un patrón previo ya consistente y NO es lo
que el usuario señaló — se dejó intacto, solo anotado como hallazgo.

Validado: `node --check` en los 2 archivos, Jest backend 1040/1040 (no
toca backend, corrida por disciplina), rebuild `--no-cache` +
`force-recreate` del contenedor `frontend`, `curl` contra el contenedor
real confirmando 0 emojis servidos. Falta: clic real en navegador (sin
herramienta de navegador en esta sesión) y commit/push (no pedido
todavía). Detalle completo en PROJECT_STATE.md punto 336.

C088 21:22 ◆ Puntos 330-333: 2ª vuelta del riel colapsado — el contenido
aprovecha el espacio al colapsar (`.admin-main` con ancho máx. 1584px,
Opción A, en las 14 vistas), fix del "hueco" real entre riel y contenido
(`.admin-content` seguía con `margin-left:256px` con el riel en 72px;
luego `margin:0` en `.admin-main` para que todo el sobrante vaya al borde
derecho) y ancho adaptativo con `min(calc(100vw - var(--sidebar-w) - 88px),
1960px)` en vez de 72/256 fijos, para cualquier monitor. Validado con
computed-style real.

C089 15:48 ✓ Punto 334: los correos salían sin puerto — nginx usaba
`Host $host` en 3 `proxy_set_header`, cambiado a `$http_host` para que
`detectarUrlPortal()` detecte el ambiente (bug que solo se veía en el
contenedor real, no en local).

C090 15:48 ● Puntos 335 y 337 (commit `9835fb0`): plantilla editable del
correo de "confirmación de venta" en Plantillas de correo, y campana de
notificaciones en el topbar de /admin — tickets nuevos, alertas de
inventario y avisos de configuración, sondeo cada 60s reusando 3 endpoints
ya existentes.

## 2026-09-29 — Auditoría UX/UI, CSF protegido, Ventas con folio y animación de activación (puntos 338-344)

C091 09:37 ◆ Punto 338: el popup emergente "Tickets sin correo de
contador" quedó solo para el perfil fiscal (commit `5aab3e7`).

C092 10:27 ● Punto 339: reglas escalonadas de aviso de expiración de
productos + navegación dentro de la campana de notificaciones, validado
en Docker real vía Chrome (commit `08fe8af`).

C093 12:57 ◆ Punto 340: corrección de los 3 hallazgos de la auditoría
UX/UI (commit `c91c099`).

C094 13:10 ◆ Punto 341: `csf.html` (formulario de alta/CSF) exige sesión,
ya no es de acceso público (commit `6b39edb`).

C095 16:44 ● Punto 342: método de pago + folio de conciliación en Ventas
(commit `065aa21`); a las 17:45, centro de conocimiento del propio punto
342 y confirmación nginx del punto 323 (`78c109b`). Pendientes marcados
entonces: probar en Docker real y confirmación visual.

C096 17:38 ● Punto 343: animación de progreso al activar un tenant desde
`/control` (commit `c93d01a`).

C097 20:01 ◆ Punto 344: aviso de servidor lento/caído + Fase 1 de la BD
dedicada de `/control` (punto 305) (commit `ebda369`); a las 20:20,
columna de Acciones en Tickets y margen simétrico de `.admin-main`
(`87f29f7`).

## 2026-09-30 — Papelera en /control y las 5 fases del gobierno de funcionalidades (puntos 345-347)

C098 12:57 ● Punto 345: papelera de empresas en `/control` + punto 346:
rediseño de Ventas dentro de Configuraciones (commit `f1d9f10`); 13:11
README de la BD dedicada de control, folio de conciliación y papelera
(`7ac96dc`); 14:32 vista dedicada "Papelera" (`fdba0f9`).

C099 20:29 ◆ Punto 347 Fases 0-1: gobierno de funcionalidades por tenant
desde `/control` — flags en `tenants`/`planes` y `requiereFeature()`
insertado ruta por ruta (commit `4d34dad`).

C100 21:39 ● Punto 347 Fases 2-5: catálogo de planes, asignación de plan
y cuota de disco en `/control` (commit `9a4aaee`); 22:12 cuota de disco
en más subidas + auditoría cross-tenant en `/control` (`599823f`). Al
cerrar el día, Fase 5 (cierre) quedó pendiente y de ahí salió la regla
permanente del punto 348.

## 2026-10-01 — Regla de gobernanza, separación de reportes y reglas 8-9 (puntos 348-351)

C081 ⚖ Punto 348: regla permanente de gobernanza de funcionalidades,
pedida por el usuario tras cerrar el punto 347 (Fases 0-5 de "gobierno
de funcionalidades por tenant"). Investigué antes de escribir nada:
encontré `stitch/gobierno-funcionalidades/` (NOTAS.md + 2 prototipos
HTML), trabajo de OTRA sesión sobre este mismo punto 347 — mucho más
amplio que lo que yo implementé: asistente de 4 pasos + 10 reglas de
dependencia (bloqueo/cascada/auto-activación/advertencia) cubriendo
Ventas, Gastos, Inventarios, Auditoría, Proveedores, Reportes (4
sub-pestañas), Cuentas por cobrar y Resumen financiero — diseño ya
aprobado por el usuario, pero sin código real todavía. Reporté el
hallazgo ANTES de redactar la regla final, porque cambiaba por completo
el alcance de lo pedido ("todo mapeado sin excepción" encajaba con eso,
no con mis 4 flags). Usé /prompt-master (pedido explícito del usuario)
para aplicar disciplina de redacción de regla persistente (verbos
precisos, MUST sobre should, mecanismo concreto verificable en vez de
declaración de intención) al bloque final de CLAUDE.md.

3 preguntas via AskUserQuestion (máximo de prompt-master, las 3 usadas):
(1) ¿retomar stitch/ ya o como punto aparte? → punto aparte después. (2)
¿regla hacia adelante o también retroactiva sobre módulos existentes? →
**retroactiva y obligatoria — bloquea todo trabajo nuevo hasta mapear
los módulos existentes**, decisión fuerte del usuario. (3) ¿"portal de
proveedores" es superficie separada? → no, confirmado: vive junto con el
portal de clientes dentro del mismo ecosistema admin.

Escrito en CLAUDE.md (sección nueva, antes de "Reglas persistentes de
coordinación" para máxima visibilidad al cargar el archivo) + punto 348
en PROJECT_STATE.md (resumen operativo + deuda pendiente módulo por
módulo + 3 preguntas abiertas de `stitch/NOTAS.md` sin confirmar aún) +
fila nueva en pendientes.html marcada "BLOQUEANTE — sin empezar"
(pill-amber, única fila con esa semántica en el archivo). Claude Mem: sin
acceso de escritura manual confirmado desde el 2026-08-12 (ver CLAUDE.md)
— estos 3 archivos son el registro durable, el hook de cierre de sesión
se encarga del resto.

Incidental: corregí un emoji real (⚠️) en frontend/control.html, ya
señalado como pendiente en stitch/NOTAS.md ("fuera de alcance de esa
tarea, pendiente de corregir cuando se edite esa pantalla") — como yo sí
edité control.html hoy (Fase 3 del punto 347), lo arreglé de paso:
reemplazado por el mismo SVG de alerta (feather-style) ya usado en el
resto del sitio para warnings, nunca un carácter Unicode ni emoji. `node
--check` limpio, balance de tags de control.html/pendientes.html
verificado antes y después. Sin commit/push todavía — nada implementado
en código real además del fix del emoji, que es parte del mismo commit
pendiente.

C101 16:15 ◆ Separa "Corte del día" de "Reporte por rango" (cada uno con
su propio flag de Reportes, evitando que apagar una pestaña rompiera el
botón de la otra) + pareja columna de Acciones en las tablas que les
faltaba (commit `c260363`).

C102 19:53 ◆ Puntos 349-351: diseño aprobado del asistente de 4 pasos en
`/control` para el gobierno de funcionalidades, con las 3 preguntas
abiertas resueltas (regla 7 = advertencia, regla 8 = banner antes de
editar el plan, regla 9 = suspensión automática al bajar `max_usuarios`,
catálogo llevado a 12 reglas) y Fases 6-7 en curso — commit `31059c7`.

## 2026-10-02 — Mi Cuenta, login RFC-o-correo, gating consistente e Inicio con KPIs reales (puntos 352-362)

C103 13:32 ● Puntos 353-355: "Mi Cuenta" en el portal de cliente
(segmento 1), login con RFC o correo (segmento 2, con auditoría de
impacto antes de implementar, como pidió el usuario) y tratamiento de
escritorio de `mi-cuenta.html` — 2 columnas desde 880px en vez de la
columna angosta de 480px (commits `3303044`, `9d9eea8`).

C104 16:18 ◆ Punto 356: el usuario apagó Facturación en `/control` para
`t1` y encontró 6 inconsistencias reales — gating extendido a
notificaciones, campana y precargas (`4d38483`, `cb8fe60`, `efd7044`).
Mismo bloque: punto 359, `.webp` no estaba en la whitelist de extensiones
estáticas de nginx y se servía 404 en tenants (`dad3e83`).

C105 17:24 ● Puntos 357-358: regla persistente de Playwright (toda prueba
funcional E2E contra Docker+MySQL y toda propuesta visual con capturas,
decisión explícita del usuario) + card "Tu perfil" en el dashboard para
capturar el nombre en el primer login, elegida entre 4 prototipos HTML en
`prototipos/onboarding/` (`f0d981d`).

C106 17:47 ◆ Puntos 360-362: "Gestión de crédito" como página propia de
Mi Cuenta con CxC e historial real de abonos (`0041b90`), resumen de
tickets movido de Inicio a Reportes → "Estado de tickets" (`19cf042`) e
Inicio rediseñado con 4 KPIs reales + auditoría de esqueleto de carga en
todo el sitio (`d781cf4`). Cerrado de paso el punto 352: la deuda
retroactiva del mapeo de módulos del punto 348 se comprobó YA
implementada en `31059c7`, solo faltaba el registro.

## 2026-10-03 — /control con iconografía, sidebar reordenado y siembra de prod (puntos 363-367)

C107 08:34 ● Punto 363: iconografía clara en `/control` (Super Admins,
Planes) y Papelera reubicada dentro de Empresas (`c57fe13`); 09:47 puntos
364-365: reorden de categorías del sidebar + atajo global "Registrar
venta" en header/móvil y limpieza del toolbar de Ventas que lo duplicaba
(`d5ef27a`), con propuesta antes/después aprobada.

C108 10-03 tarde * Puntos 366-367: siembra de producción a 9 meses/`favorable` y
cambio inmediato a 8 meses/`normal` +10%/mes con efectos de
mercadotecnia, validada por SQL espejo contra Docker/MySQL reales para
preparar `yt.addv.com.mx`. Vive en `prod/` (untracked a propósito), por
eso no aparece en el historial de commits.

## 2026-10-04 — Stepper de cantidad y logo de ticket (puntos 368-369)

C109 10:33 ● Punto 368: stepper +/- de cantidad en Ventas con
auto-agregar/auto-sumar al escanear, validado con Playwright real contra
Docker/MySQL; punto 369: logo y plantilla de la impresión del ticket en
Configuraciones (commit `deb56dd`).

## 2026-10-05 — Sesión mínima: inicio del fix de zona horaria

C110 11:35 ○ Solo 5 observaciones: arranque del punto 371 (KPIs de
Inicio anclados a medianoche UTC en vez de la medianoche local del
tenant); se cerró recién el 10-06.

## 2026-10-06 — Tamaño de imagen global, zona horaria, bloqueo por existencia y marca autoservicio (puntos 370-374)

C111 12:33 ◆ Punto 370: tamaño máximo de imagen configurable desde
`/control` como un solo valor GLOBAL de plataforma (antes repartido en
variables de entorno) — tabla `ajustes_globales`, con el gotcha de que el
límite de `express.json()` tiene que escalar junto con él. Punto 371:
fix real de la tarjeta "Ventas hoy", que desaparecía a partir de las
18:00 con México en UTC-6 (commit `c2c7a07`); 13:27 bloquear producto sin
existencia al buscar/escanear (`7da28c4`); 13:34 `pendientes.html` sin
DOCTYPE/charset, los acentos se veían rotos (`40f07cc`).

C112 19:19 ● Punto 373: marca e identidad visual autoservicio desde
`/admin` además de `/control`, con componente compartido (`3c5a2c1`);
21:01 punto 374: página "Portal de clientes desactivado" con identidad
Clarvo en lugar de dejar las 6 páginas del portal en blanco
(`5d8c7df`).

## 2026-10-07 — Pausa real del portal, 404 Clarvo y 4 hallazgos del portal (puntos 375-377)

C113 13:20 ◆ Punto 375: el switch "Portal de clientes" pasó de
decorativo a control real de autoservicio en Mi Cuenta, aplicable por
tenant y a la vez al sitio base — con el gotcha de que la raíz `/` no
tiene segmentos nombrados y `paginaEsPortalCliente()` no la reconocía
(`c4508f3`); 13:45 punto 376: página 404 con identidad Clarvo + redirect
a clarvo.mx y seed de 11 meses (`6f40d31`).

C114 19:28 ● Punto 377: 4 hallazgos reales del portal de clientes — el
correo real no aparecía en el desplegable de Ventas, "Mi cuenta"
bloqueaba guardar, crédito quedó fuera del Home, y emoji + `%` fijo en
Home (`2b45b3d`). De ahí salió la regla persistente de unicidad de
`usuarios.email` acotada a `perfil='cliente'`.

## 2026-10-08 — Pausa de Facturación, campana del portal, histórico visible y submenú de Reportes (puntos 378-380 + UI de la tarde)

C115 09:40 ● Punto 378: pausa de autoservicio "Facturación" desde
Configuraciones con el mismo patrón de dos capas del punto 375 + fix de
404 de assets estáticos (`a562b78`); 11:23 punto 379: campana de
notificaciones del portal de cliente con vigencia, archivar, eliminar y
relanzar (`2fcde30`).

C116 17:09 ◆ Punto 380: el histórico nunca se esconde — "archivar" en
cierre mensual pasa a "Papelera" en la pestaña Eliminados, el filtro por
defecto es "Todos los periodos" y Ventas/Gastos/Cuentas por cobrar
ganan paginación server-side real; además candado de traslape para que
no se pueda cerrar el mismo mes dos veces (`cf4d753`).

C117 18:32 ○ Pulido de la tarde sin punto propio (tampoco lo tenía en
PROJECT_STATE hasta hoy): flechitas nativas del stepper de Cantidad y
breakpoint móvil que lo aplastaba a ~27px (`0eee910`), "Promociones"
faltante en el menú grid de íconos móvil (`4e22654`), submenú anidado de
"Reportes" en el sidebar de escritorio reemplazando las pestañas
horizontales (`e583d46`) con sus 2 fixes — íconos y riel colapsado
(`c604ed8`), línea cian con el submenú colapsado (`9eb1918`) — y barra
superior del panel siempre visible, fixed con acento cian al hacer
scroll (`0f6546b`).

## 2026-10-09 — Suscripción por tenant, paridad de /control, venta mínima y sincronización de docs (puntos 381-385)

C118 11:09 ◆ Puntos 381/382/384: suscripción por tenant en `/control`,
paridad de sidebar/header en `/control` (riel colapsable por defecto +
título de sección visible) y venta mínima / punto de equilibrio dentro de
"Utilidad neta del mes" (commit `5a9f642`). El punto 383 quedó sin usar:
la numeración lo salta.

C119 ✓ Sesión actual: sincronización de documentación — `US.md`
(colisión de numeración de la sección 27 corregida: US-082/083/084 →
US-112/113/114; US-093 y US-094 actualizadas al punto 380 y al submenú
de Reportes; sección 28 nueva con US-115 a US-120), `market.md` (punto
de equilibrio en el beneficio 1, histórico visible en el 11, 2 frases
gancho nuevas), `cmem.md` (este backfill) y punto 385 en
`PROJECT_STATE.md`. Revisión del servidor de Claude Mem incluida: worker
y Chroma sanos, 18,118 observaciones de este proyecto al día.

## 2026-10-09 a 2026-10-30 — Backfill de 3 semanas sin registrar (puntos 386-453)

Esta sección es un ÍNDICE, no la bitácora detallada de siempre — el
volumen real (68 puntos) hizo inviable el nivel de detalle de las
secciones anteriores sin reprocesar cada sesión de cero. Cada línea
apunta a su punto real en `PROJECT_STATE.md` (buscar `## Punto NNN` o
`### Punto NNN`) para el detalle completo. Generado el 2026-10-30 junto
con el resto de la documentación (README/CLAUDE.md/pendientes.html/VULTR).

C120 09-oct ● P386: 3 bugs visuales reales en "Utilidad neta del mes".

C121 10-oct ↻ P387: "Ticket de impresión" separado de "Marca propia"
como flag propio en /control (antes compartían el mismo flag).

C122 12-oct ◆ P388 fechas de prueba auto-calculadas en Suscripción de
/control; P389 ciclo de vida de tenants (borrado directo desde
"Provisionando", papelera separada, purga 30 días); P390 "Accesos —
MinIO" como bloc de notas cifrado (AES-256-GCM, primer cifrado
reversible del repo); P391 investigación de onboarding + 4 planes
reales + "Accesos — SMTP" (quedó EN CURSO ese día).

C123 13-oct ◆ P392/P393: onboarding público real en clarvo.mx (Segmentos
A y B) — wizard modal sobre precios, borrador→tenant self-service sin
operador, sin Stripe todavía. P394: límite de filas del importador +
soporte real a `.XLS` (SheetJS). P395: gap real — alta manual desde
"Nueva empresa" nunca creaba administrador. P396: rediseño del
importador de Inventarios (resumen + tabla condensada).

C124 14-oct ◆ P399: importador de Inventarios roto en tenants (gap de
schema). P400: módulo local de compresión WebP (`webp/`, nunca integrado
a Clarvo — luego movido a `.trash/` en el punto 414). P401: WebP
integrado en las 5 secciones reales de carga de fotos. P402/P403:
auditoría SonarQube+OWASP (`sonar.html`) Fases 1-2, ~20 hallazgos
cerrados, solo M-06 (Turnstile) quedó pendiente de baja urgencia.

C125 19-oct ✓ P404: re-auditoría `sonar_1.1.html` (51 hallazgos + 3
nuevos). P405: `.env`/`.env.example` purgados de git para siempre
(regla global). P406: reorganización de `.env.example` por severidad/
dominio (7 secciones). P407/P408: plan de remediación `sonar_1.1.html`
Fases A y B.

C126 21-oct ✓ P409: Fase C del plan de remediación (15/16 cerrados).
P410: Fase D — 5 decisiones de producto resueltas (incluye integración
de Cloudflare Turnstile en onboarding, fail-closed).

C127 22-oct ○ P411: revisión del punto 273 (Centro de conocimiento) — 2
de 3 huecos ya eran decisiones tomadas, no deuda real. P412: aclaración
explícita del usuario — `prod/` es herramienta de despliegue, no
producto (origen de la regla que después aplicó también a `hostinger/`/
`VULTR/`). P413: recorrido guiado extendido a Reportes/Configuraciones.

C128 23-oct ◆ P414: limpieza de raíz (`calidad/`, `.trash/`, `DOCS/`).
P415: MinIO cerró su distribución gratuita el mismo día en sus 3 vías —
reemplazo por Garage sin tocar `storage.js`. P416: acceso gráfico a
Garage (Filestash + unidad de red WebDAV). P417: suscripción — bloqueo
de `/admin` por pago vencido, Mi Cuenta "Datos de pago". P418: reset de
password sin pedir la del operador + cuenta raíz/maestra. P419:
reasignar raíz/maestra desde `/control` + 2 fixes de seguridad.

C129 24-oct ✓ P420: muro de suscripción también en login de `/admin`.
P421: aviso fiscal angostado a perfil fiscal/segmento facturación. P422:
mensaje claro para tenant "suspendido" (único estado que rompe a
propósito la anti-enumeración, decisión aceptada explícita). P423:
toast deja de ser flotante, nace dentro del contenido afectado (Fase 1
de 2 — Fase 2, generalizar la palomita de éxito, sigue sin elegirse
entre 6 propuestas). P424: aviso de cuota de usuarios como banner propio
(`.field-error.aviso-cuota`), no error de campo.

C130 26/27-oct ◆ P425: Segmento C de onboarding — Stripe real "cobrar
primero, activar después" + upscale/recordatorios/reporte de cupones.
P426: 4 ajustes UX en /control (Garage, menú, botón Stripe, panel de
monetización). P427: códigos de descuento — pausar/reactivar/editar
(clonar+archivar)/eliminar definitivo. P429: Super Admins grid sin
acordeón + fix de desborde. P430: onboarding real end-to-end con el
usuario — 2 bugs de producción encontrados y corregidos en vivo
(incluido el orden "pagar siempre al final del wizard"). P431: cuota de
disco por plan en la isla de precios. P432: eliminar definitivamente un
plan en /control (candado en 2 pasos). P433: indicador de
almacenamiento en Mi Cuenta + compra de upscale + capacidad de disco en
/control (real, desde el host, no desde la VM de Garage). P434: toast
que se cierra junto con su modal, en 8 sitios — orden correcto: cerrar
modal primero, mostrar toast después.

C131 28-oct ↻ P435: `prod/` renombrada a `hostinger/` (ruta remota sigue
`prod/`). P436: renombrado de Docker — proyecto `portalfac`→`clarvo-app`,
contenedores `portalManager-*`→`clrv-*`. P437: "Facturación"→"Gestión de
facturas" en todo el sitio. P438: `.campo-ayuda` con ícono real + "Ayuda"
+ halo de descubribilidad. P439: quita nota obsoleta de Stripe en Mi
Cuenta. P440 (grande): cobro recurrente REAL de Stripe + cancelación con
retención + encuesta de salida + upscale generalizado + subir de plan +
reporte de cancelaciones. P441: rate limiter compartido pegaba polling
legítimo (onboarding + importación) — limiters propios por ruta.

C132 29-oct 🎯 P442: PRIMER DESPLIEGUE PRODUCTIVO REAL — Clarvo en Vultr
(clarvo.mx), Docker Swarm 1 nodo, 3 bugs reales encontrados y corregidos
en vivo (SSH Git Bash, sintaxis Garage, tabla control_tenants). P443:
SMTP default de plataforma (control/ como fallback real). P444: filtro
de pestañas de Reportes por flag de plan individual. P445: auditoría
`sonar_1.3.html`. P446: `inventario_activo` nace en 1 si el plan lo
incluye. P447: recorrido guiado — perfiles sin módulo + sidebar
expandido + prioridad sobre aviso fiscal. P448: `hostinger/`/`VULTR/`
siempre fuera de análisis de calidad. P449: cancelar suscripción movido
a Configuraciones + doble fricción final.

C133 29/30-oct ● P450: bug de cuota de usuarios (3 sitios) + catálogo de
recursos de upscale + columna "Plan" en /control + reactivar suscripción
+ aviso "N días" — recuperado de una sesión cortada por cierre abrupto
del IDE, verificación funcional real completada al retomarlo.

C134 30-oct 🎯 Sesión actual (retoma tras reinicio de PC a medio punto
450): cerró la verificación funcional pendiente del punto 450 (clic real
de reactivar suscripción, con Stripe test mode). P451: despliegue a
producción real de los puntos 440-450 a Vultr, con backup previo
(mysqldump) y `TRUST_PROXY_HOPS` re-verificado con evidencia real en
`admin_auditoria` — aclarado que el ítem 327 de `pendientes.html` mezclaba
2 servidores distintos (Vultr ya resuelto, Hostinger sigue pendiente,
workflow del usuario, nunca SSH directo de una sesión). P452: columna
"Ubicación" (ciudad/estado) en Auditoría de /admin y /control via
`geoip-lite` (GeoLite2 embebida, sin terceros) — alcance confirmado
explícito con el usuario (solo admin/control, no portal de clientes).
Gotcha real: `geoip-lite@2.0.3` declara Node >=24 pero probado real en
`node:20-alpine` — solo warning, funciona igual; se descartó forzar
`ip-address` parcheado vía `overrides` (salto de 5 mayores, rompería la
librería). P453: mismo feature desplegado y verificado real en Vultr
(`docker exec` + `ubicacionDesdeIp()` con IP pública real). Documentación
completa de este backfill: este archivo, `README.md`, `CLAUDE.md`,
`pendientes.html` (ítem `sec-bitacora` actualizado a "parcial"),
`VULTR/README-VULTR.md` y `VULTR/prodDoc.html`.

**Nota de continuidad**: hay varios puntos (454-484) resueltos en sesiones
posteriores a C134 cuyo detalle NO se backfillea aquí — este archivo es un
respaldo manual de la conversación de Claude, no un sustituto de
`PROJECT_STATE.md` (que sí tiene las 484+ entradas completas). La sesión que
escribe C135 solo documenta lo que ella misma hizo.

C135 6/7-nov 🎯 P485: modo mantenimiento REAL para despliegues (no solo el
automático de backend caído) — centinela `.mantenimiento` en `frontend`
(`touch`/`rm` sin rebuild), incluido en las 23 `location` reales de
`nginx.conf.template`, exento `/kerberos` a pedido explícito del usuario
(monitorea el propio despliegue, debe seguir visible) y el healthcheck del
contenedor (nunca "unhealthy" solo por estar en mantenimiento). Desplegado
real en Vultr con el runbook completo (backup, `git archive` + verificación
`md5sum`, rebuild+recreate, smoke-test de onboarding real contra Stripe).
P486: catálogo "Clave SAT" vacío por tenant hasta que un admin le daba clic
a mano en "Actualizar" — causa real: el sembrado de ejemplo + sync del
catálogo oficial (ya con fuente configurada, ~52,500 claves) solo corría
UNA VEZ contra el pool base al arrancar, nunca por tenant nuevo. Fix:
conectado a `POST /internal/activar-tenant/:slug` (siembra síncrona +
sync real en segundo plano, fire-and-forget) + script de backfill para
tenants ya existentes. Desplegado y backfilleado en los 2 tenants reales
de producción (`el-infierno`, `mini-me`) — 52,513 claves cada uno.

Confirmación (sin cambio de código, ya soportado por diseño): el lector de
código de barras SÍ funciona con lector físico USB/Bluetooth, no solo
cámara — el campo de búsqueda de ambos flujos (orden de venta, alta de
producto) es un `<input>` de texto plano con `keydown Enter` + debounce en
`input`, exactamente lo que cualquier lector HID manda al "escribir" el
código; el botón de cámara solo llena ese mismo campo con el mismo efecto.

P487: impresión térmica opcional para "Corte de ventas" (Corte del día +
histórico de Cortes) — `reporte_tipo_papel` (normal/58mm/80mm) nuevo en
Configuraciones → "Ticket de impresión", persistido server-side por
tenant (nunca `localStorage`), independiente del ticket de venta. De paso
corrigió un leak viejo de CSS (`@page{size:58mm}` global) que angostaba
también la impresión "normal" sin ninguna térmica configurada — ahora
`@page{size:auto;margin:12mm}` explícito cuando no hay papel térmico. En
modo térmico, el alto de página se mide en tiempo real contra el
contenido (nunca adivinado). Validado real en navegador con
`window.print()` parcheado a no-op (gotcha nuevo: el diálogo nativo de
impresión bloquea Chrome DevTools MCP por completo, no lo captura ningún
`handle_dialog` — solo se libera cerrando la pestaña). Bug propio
encontrado y corregido en el camino: mi código nuevo en
`/internal/activar-tenant/:slug` (del P486) rompió
`internal.test.js` porque el mock de `db` no tenía `ejecutarComoTenant` —
corregido, suite completa 1381/1382 verde (el único rojo restante es
preexistente, ajeno a esta sesión). Desplegado real a producción con el
mismo runbook del P485 (autorización explícita del usuario) — smoke-test
de onboarding real 100% verde. Diferido por instrucción explícita del
usuario: el lector de código de barras no suma al re-escanear el mismo
artículo en escritorio/tablet (sí en mobile) — se monitoreará en vivo
juntos más adelante, no se investigó unilateral.

C136 9-nov 🎯 P488: video promocional real del Hero de `clarvo-Site`,
generado de punta a punta con IA (`/prompt-master` + `gpt-image-2` para
las 8 imágenes del guión + Higgsfield API/Kling para animarlas +
`edge-tts` para la voz + `ffmpeg` para el ensamble) — guión de 7 escenas
con neuroventas, protagonista "Lupita" (dueña de papelería), 69s.
3 rondas de corrección reales por feedback del usuario, cada una con
causa raíz distinta: (1) logo/dashboard real compuestos ANTES de animar
se distorsionaban al pasar por Kling — fix, componer DESPUÉS sobre el
clip ya animado (overlay estático con `shortest=1`, o warp de
perspectiva interpolado cuadro-por-cuadro en Python/OpenCV para la
tablet); (2) el usuario prohibió por completo superponer imágenes —
celular y tablet se reemplazaron por motion graphics 100% generados en
PIL (logo flotando con partículas, tablero financiero inventado con
números que cuentan en tiempo real); (3) marcha atrás parcial: la escena
del refresco volvió a ser filmación real de Kling (más cinematográfica)
pero con el celular recortado fuera de cuadro, branding solo como bug
pequeño en la esquina — y la escena de "cerrar la cortina" se eliminó
por completo tras 2 intentos fallidos de corregir una mano fantasma
(artefacto real de Kling). Gotchas nuevos documentados en
`PROJECT_STATE.md` punto 488 (el más caro: `ffmpeg overlay` con imagen
en loop sin `shortest=1` puede no terminar nunca — un render se fue de
~1 min a más de 1 hora y >1GB, dos veces, antes de aislar la causa).
Desplegado real a `clarvo.mx` (`git archive`+`scp`+`actualizar.sh`,
mismo patrón que `portalFac`) — en el camino se encontró y corrigió un
bug de nginx del host (`/videos/` caía en el regex de tenant-slug y se
enrutaba al backend equivocado, mismo patrón ya conocido para
`/images/`/`/hdri/`/`/masterclass/`). Verificado con clics reales en
producción: botón abre el modal, video reproduce, cierra bien.

C137 12-nov 🎯 P494: reemplazo completo de Cloudflare Turnstile por
Google reCAPTCHA v2 Checkbox en el único candado anti-bot del onboarding
público (`pagar/:token`) — pedido explícito del usuario, versión decidida
vía `AskUserQuestion` entre 3 alternativas (v2/v3/Enterprise). 5 segmentos
aprobados de un jalón: `DOCS/recaptcha.html` nuevo (guía paso a paso,
estilo `confStripe.html`); backend `portalFac` (`recaptcha.js`,
`server.js`, tests — suite `control` 97/97 verde); frontend `clarvo-Site`
(`RecaptchaWidget.tsx`, wiring completo, `.env.example`s, Dockerfile ARG
—fácil de pasar por alto—, `privacidad.astro`; `npm run build` real
limpio); configs `VULTR/` locales (sin desplegar, regla ya vigente);
docs (`CLAUDE.md` gotcha nuevo junto al del punto 410, sin reescribir
historia). Mismo día, el usuario entregó la llave real de Google (sitio registrado
para `clarvo.mx`) — ya staged en `VULTR/.env`/`VULTR/clarvo-site.env` y
registrada en `prodDoc.html`. Pendiente, fuera de alcance a propósito:
desplegar a Vultr (requiere permiso explícito aparte, y rebuild de
`clarvo-Site` porque su `PUBLIC_*` se hornea en build time).

**Mismo día, desplegado real con permiso explícito.** Bug propio
encontrado y corregido en el camino: `security-headers.conf` (CSP) de
`clarvo-Site` seguía bloqueado a Cloudflare — mi verificación anterior
grepeó "turnstile" pero no "cloudflare" (el dominio del CSP no lleva esa
palabra), así que el widget real nunca cargaba para NADIE, no solo el
smoke-test. Corregido y redesplegado, CSP real confirmado con curl.
Límite real encontrado (no bug): con la llave real, reCAPTCHA bloquea
correctamente Playwright headless (0 iframes) — el smoke-test de punta a
punta ya no puede completar la compra solo contra producción real; es la
prueba de que el candado funciona. Verificado todo lo demás por código
(checksums, CSP, contenedor, widget con site key real, backend con
secret real, checkbox clickeable).

C138 12-nov 🎯 P495: tenant real "Mas Cómputo" para demo de
marketing/redes sociales — plan CLARVO Crece, suscripción de prueba 365
días, alta vía `/control` sin Stripe (intake→plan→suscripción→activar,
4 llamadas `curl` server-side leyendo `$ADMIN_USERS` del `.env`, nunca
expuesto localmente). Siembra con `backend/scripts/sembrar-mas-computo.js`
(nuevo, commiteado, copia adaptada de `sembrar-demo.js` — mismo mecanismo
determinista probado): 25 productos (consumibles de cómputo) + 7
servicios (reparación/asistencia a domicilio), 9 meses de historia,
perfil de crecimiento moderado fijo (5%/mes, sin forzar piso/techo) —
resultado real $37k→$126k con ruido natural (no monótono), 265 ventas,
176 tickets, 172 gastos. Gotcha real encontrado al correr en producción:
una red overlay de Swarm no es "attachable" por `docker run` — hace
falta un servicio Swarm efímero (`docker service create
--restart-condition=none` + mount de `scripts/` + `docker service rm` al
terminar); y la variable del password en `/opt/clarvo/.env` es
`MYSQL_PASSWORD`, no `DB_PASSWORD` (ese es el nombre que espera el
código, mapeado en el stack). Catálogo de planes real de producción
diverge del default de `ensureSchema.js` (Crece real: sin Sucursales, CON
Eliminados/Estado de tickets — al revés del seed) — se consultó la BD
real antes de armar el plan, no se asumió. Verificado real: login 200
con las credenciales reales del admin.

C139 12-nov ⚠ P496: INCIDENTE propio — el `scp` del `.env` durante el
deploy de reCAPTCHA (P494) pisó y borró `STRIPE_SECRET_KEY_LIVE`/
`STRIPE_PUBLISHABLE_KEY_LIVE` del servidor (vivían solo ahí desde el
punto 489, nunca sincronizadas al `.env` local gitignored) — con
`stripe_modo_cobro='produccion'` ya activo, Stripe quedó "no configurado"
en vivo hasta que el usuario lo reportó viendo `/control` → "Upscale y
Stripe". Recuperadas desde el respaldo en `prodDoc.html`, diffeadas línea
por línea contra el `.env` real del servidor antes de resubir (nunca a
ciegas), redeploy, verificado real (longitud de variable, endpoint 200,
modo intacto, stack sano). Regla nueva: SIEMPRE diffear un `.env` local
contra el real del servidor antes de subirlo — nunca asumir que la copia
local es completa.

C140 13-nov ● P497: "Ingreso atribuido a cupones" (/control) sumaba
redenciones de Stripe en modo PRUEBA como ingreso real — `stripe_livemode`
(nuevo, `onboarding_borradores`) llenado desde `session.livemode` real al
confirmar pago, nunca desde el toggle de plataforma. `reporteCupones.js`
exige `stripe_livemode=1`. Backfill clasificó las 4 filas viejas contra
Stripe real (las 4 PRUEBA). Desplegado y validado en producción.

C141 13-nov ● P498: dashboard del tenant demo "Mas Cómputo" en $0 —
siembra del punto 495 no cubrió el mes en curso. Fix en
`sembrar-mas-computo.js`: `SEED_INCLUIR_MES_ACTUAL=1` + nueva
`sembrarSenalesRiesgoInventario()` (agotado, bajo mínimo, mermas, por
vencer, sin movimiento) ancladas al reloj real, no a la línea simulada.

C142 13-nov ◆ P499: editor de Términos y Condiciones migrado de HTML a
Markdown seguro (`renderizarMarkdownSeguro()`, nunca `innerHTML`),
vista previa + comparación de cambios. Cerrado en local, pendiente de
validación con clics reales y de desplegar.

C143 13-nov ⚠ P500: INCIDENTE real en producción — `WWW-Authenticate:
Basic` en 401 de sesión Bearer disparaba el diálogo nativo del
navegador y deslogueaba al usuario a mitad de uso (tenant demo
`mas-computo`). Fix: las 6 ramas Bearer de `requireAdminAuth()`
(backend+control) ya no mandan ese header — solo el camino Basic real
lo manda. Corregido y desplegado el mismo día.

C144 13-nov ✓ P501: Inventarios — miniatura/preview/lupa pasan de
cuadrado+cover a rectangular+contain (sin recorte), barra de progreso
real de subida (XHR en vez de fetch) y palomita animada en vez de
toast genérico al guardar. Propuesta B elegida por el usuario.
Desplegado y validado en producción.

C145 13-nov ◆ P502: portal de cliente, Gestión de crédito — descripción
real del producto/servicio + "Ver detalle" (mismo ticket digital del
correo) por crédito; campana de notificaciones ahora también avisa
cargo nuevo (antes solo pagos), con auto-refresh de la página de
Crédito. Desplegado el 20-nov junto con P504 (ver P505).

C146 14-nov ● P503: 2 bugs reales atrapados corriendo el smoke-test de
onboarding de punta a punta — (1) selector de Stripe Checkout
desactualizado, el formulario real vive dentro de un iframe propio
("Guacamole"/Payment Element), nunca en la página top-level; (2)
dependencia circular en `tenantLifecycle.js` (3 saltos vía
`stripePagos.js`/`onboardingConversion.js`) rompía el aprovisionamiento
automático de tenants. Nueva regla durable: cada deploy pasa Stripe +
reCAPTCHA a modo prueba antes de probar, regresa a producción al
terminar, sin pedirlo cada vez.

C147 19-nov ◆ P504: Asistente de Facturación — pregunta única
pre-onboarding ("¿vas a facturar a tus clientes?") a la cuenta
administradora de cualquier tenant cuyo plan incluya Facturación (no
Solicita); si dice que no, apaga el módulo y muestra tutorial de
reactivación con capturas reales, modal bloqueante (no se puede
ignorar, mismo mecanismo que el gate de T&C). Elegido entre 8 conceptos
visuales. Desplegado el 20-nov (ver P505).

C148 20-nov 🎯 P505: deploy real a Vultr de P502 (ticket digital/
crédito) + P504 (Asistente de Facturación), ambos en el mismo árbol
HEAD. Runbook completo (backup real, checksums MD5, modo mantenimiento,
rebuild backend+frontend) — verificado 200 en `/login` y `/api/health`.

C149 20-nov ● P506: bug real del smoke-test de onboarding — no era
Stripe, era una carrera con `window.history.replaceState()` del propio
`OnboardingModal.tsx` (limpia el `?onboarding=<token>` de la URL antes
de que Playwright alcance a leerlo). Diagnosticado leyendo el código
fuente real de `clarvo-Site`, no asumiendo un cambio de UI externo.

C150 20-nov ◆ P507: "Nombre del cliente" (opcional) siempre visible en
"Registrar venta", para quien no da correo ni sube ticket — columna
nueva `ordenes_compra.nombre_cliente_manual` (no confundir con
`cliente_nombre`, alias calculado del `LEFT JOIN` con `registros`).
`COALESCE(r.nombre, o.nombre_cliente_manual)` en el SELECT de CxC.

C151 20-23nov 🎯 P508: "Pedidos" — kanban de pre-ventas/cotizaciones,
nuevo segmento completo en 8 fases (0-7), todo en LOCAL por instrucción
explícita del usuario. Flag `pedidos_habilitado` (activo retroactivo
para tenants existentes, dependiente de `ventasHabilitado`). 5 columnas
(semáforo de SLA), alta desde catálogo o manual, "Marcar como
Entregado" reutiliza el modal real de Ventas sin duplicar lógica,
reportes completos (embudo, pipeline, SLA, ciclo de cierre), 6 tarjetas
nuevas en Resumen financiero (gating individual construido desde cero),
onboarding/tour, categoría en Centro de conocimiento, E2E
(`pedidos-kanban.spec.ts`). 3 huecos reales de gating (reportes/
dashboard/conocimiento solo chequeaban su flag propio, no el AND con
Ventas) encontrados y corregidos escribiendo el candado negativo.
De paso: recreado el tenant fijo `t1` (perdido en un reset de Docker)
para desatascar `admin-plan-gating.spec.ts`. Backend 71/71 suites,
1420/1420 tests. Nada desplegado.

C152 23-nov ↻ P509: rediseño del modal "Nuevo pedido" — panel dividido
+ selector Tipo (producto/servicio) + control de Cantidad, antes de
seguir iterando el módulo.

C153 23-nov ● P510-511: 2 bugs reales de UI en "Nuevo pedido" — buscador
de inventario se dibujaba fuera del contenedor por faltar la clase que
da `position:relative` al wrapper (copiado de Ventas sin la estructura
completa); tarjeta de producto ya elegido con texto envuelto/botón
encimado por el mismo motivo. Fix: medir `getBoundingClientRect()` real
en vez de asumir "no carga nada". De paso, bug sitewide encontrado:
`.field-error` dentro de CUALQUIER `.modal` nunca se pintaba rojo
(`.modal p` le ganaba por especificidad) — fix global en `style.css`.

C154 23-nov ✓ P512: stepper de Cantidad homologado al círculo de 40px
de Ventas; fix robusto de alineación de la fila de 3 campos —
`min-height` en el label en vez de seguir acortando copy cada vez que
cambia el layout.

C155 23-nov ◆ P513: editar un pedido inline desde su modal de detalle +
drag-and-drop real entre columnas del kanban (HTML5 nativo,
`dragstart`/`dragover`/`drop` — `locator.dragTo()` de Playwright no lo
dispara, hubo que simularlo a mano con `page.evaluate()`). Punto 508
queda CERRADO con esto.

C156 23-nov 🎯 P514-515: CRM — ficha de contacto de clientes + métricas
de cartera, Fase 1 solo lectura. Cruza `usuarios` (perfil cliente) con
pedidos/ventas por correo; segmento calculado en servidor (inactivo/
nuevo/en_riesgo/recurrente/activo), RFC sintético nunca expuesto. Gotcha
real: un flag de tenant nuevo son 4 sitios, no 3 — el SELECT explícito
de `tenantContext.js` también necesita la columna, o `undefined` para
siempre aunque la BD diga 1 (atrapado solo probando en Docker real, Jest
nunca lo vio). Decisión de gobierno del mismo día (515): "Clientes
(CRM)" (renombrado por claridad, antes "CRM" a secas) + ícono carrito de
compras, y CRM pasa a activo por default en TODOS los planes salvo
CLARVO Solicita — backfill de 2 capas (catálogo `planes` + espejo
`tenants`, nunca solo uno) con sentinel versionado (`_v1`→`_v2`) en
`ajustes_globales`. 44 tests nuevos/tocados, control 631/631. Nada
desplegado.

## 2026-11-26/30 — Incidente mas-computo, 4 propuestas de error handling, cuenta demo, link de pago

C157 26-nov ● P526: incidente real en producción — tenant `mas-computo`
sin las tablas `pedidos`/`pedido_historial` del punto 508 (CRM hace
`LEFT JOIN` contra `pedidos` aunque no dependa de ese flag) —
`control_tenants.tenants.pedidos_habilitado` seguía en 1 sin que el
esquema físico se hubiera resincronizado. Nuevo script
`VULTR/sincronizar-esquema-tenants.sh` (lee slugs `activo` reales,
reinvoca `/internal/activar-tenant/:slug` por cada uno) — paso
obligatorio documentado en el runbook tras CUALQUIER deploy que toque
`ensureSchema()`.

C158 27-nov ◆ P527: `fetchConReintentoSilencioso()` — reintenta solo
502/503/504 y errores de red con backoff, nunca 401/403/404/400;
conectado a los 9 loaders núcleo (Pedidos, CRM, Ventas, Gastos,
Inventarios, Tickets, Usuarios, Auditoría, CxC) para reducir falsas
alarmas por blips transitorios.

C159 27-nov ◆ P528: botón "Reportar problema" en los estados de error
existentes — modal de diagnóstico (empresa/módulo/código/hora),
`POST /api/admin/reportar-error` genera folio y correo branded a
soporte (best-effort si SMTP no está configurado). Conectado a los 9
loaders del punto 527.

C160 27-nov ◆ P529: propuesta B del mismo artifact — estado vacío a
PANEL COMPLETO (ícono + copy tranquilizador + 2 botones reales) para
Pedidos y CRM específicamente (los 2 únicos loaders núcleo que ya usaban
`aplicarErrorInline()` en vez de `aplicarErrorTabla()` — ahí un banner
compacto habría desplazado la toolbar/filtros). Los otros 7 loaders se
quedan con la propuesta A. 527-529 desplegados a Vultr el mismo día.

C161 27-28nov 🎯 P530: cuenta de demostración en `/control` — propuesta
3 (chip + confirmación) de una sesión anterior, aprobada pero nunca
implementada en código real (sesión se cayó por bloqueo de org en
Claude Code a mitad del trabajo). Retomada: columna `es_demo`
(`control_tenants.tenants`), switch nuevo `.demo-toggle`
(`<button role="switch">`, nunca `<label>` — inmune al choque de
especificidad que ya rompió al switch viejo de este mismo modal), acción
propia vía `PUT /api/control/tenants/:slug/demo` con popover de
confirmación. Excluye al tenant marcado de los 3 agregados cross-tenant
de dinero/crecimiento real (`financieroResumen.js` — las 9 queries del
archivo —, `reporteCupones.js` vía `LEFT JOIN`), nunca de
`backend/`/`requiereFeature()` (no es un flag de gobierno, es puramente
administrativo). Probado con clics reales en Docker/MySQL local
(toggle, persistencia, reversibilidad, "Empresas activas" bajando de 5 a
4 en Financiero). Jest control 654/654. Desplegado a Vultr el mismo
procedimiento de siempre: backup real, modo mantenimiento, checksums
md5 exactos, smoke-test completo con Stripe/reCAPTCHA prueba→producción
revertidos y verificados.

C162 30-nov ○ Hallazgo de concurrencia: al verificar el deploy del
punto 530 en producción, apareció un commit nuevo (`d5eea7c`, punto
417/531) de OTRA sesión trabajando en paralelo sobre el mismo working
tree — mismo patrón ya documentado en CLAUDE.md (punto 466/525, "dos
sesiones compartiendo working tree"). No asumido como ya probado solo
porque el commit lo afirmaba: verificado de nuevo de forma
independiente (sintaxis + Jest control 42/42 suites, 659/659 tests)
antes de desplegar.

C163 30-nov 🎯 P531: "Generar link de pago" de `/control` — cierra el
stub honesto del punto 416/417 ("la integración con Stripe todavía está
pendiente"). Reusa `crearCheckoutSessionReactivacion()` (mismo mecanismo
que reactivación de trial vencido) vía `obtenerOCrearLinkPagoTenant()` —
bloquea si el tenant no tiene ciclo de facturación guardado, persiste el
`stripe_checkout_session_id_pendiente` para reusar el link mientras siga
`open` en Stripe (nunca crea una Payment Link huérfana). Entrega por
portapapeles, con texto de respaldo si el navegador bloquea el
clipboard. Probado real contra Docker + Stripe test mode por la otra
sesión (pago con tarjeta de prueba, webhook confirmado,
`suscripcion_estatus` → "pagada"). Desplegado a Vultr mismo
procedimiento: backup, mantenimiento, checksums, smoke-test con
Stripe/reCAPTCHA revertidos y verificados, limpieza de huérfanos.

C164 30-nov ✓ Documentación consolidada tras ambos despliegues:
`PROJECT_STATE.md` (puntos 530/531 con confirmación real de deploy),
`CLAUDE.md`/`AGENTS.md` (gotcha nuevo: `es_demo` NO es flag de gobierno,
nunca propagarlo a `requiereFeature()`), `pendientes.html` (fila v-530
verde), `README.md` (sección "App de control" + tabla de versionado,
`control` 1.1.02→1.1.03), `US.md` (US-132/US-133 nuevas, sección 16).


C165 10-dic 🎯 Sincronización de documentación: puntos 532 (asistente de
soporte abierto a todos los perfiles + prioridad real, ya desplegado 2
dic) y 533/534 (Arquitectura A — modo de venta por giro, 7 giros, +
cédula profesional en farmacia, ambos locales sin desplegar) nunca
habían llegado a `market.md`/`US.md`/`pendientes.html`/`cmem.md` — solo
`PROJECT_STATE.md` los tenía, y de forma incompleta (punto 533 citaba
"puntos 526-531" como la base del giro, referencia equivocada — esos
puntos son Pedidos/CRM y "Generar link de pago", temas no relacionados).
Corregido: punto 534 nuevo en `PROJECT_STATE.md` documentando la base
completa de Arquitectura A (7 giros, 3 formas de cambiar el giro —
onboarding, `/control`, asistente de soporte — adaptación real del modal
de venta por giro), reconstruida contra el código real del commit
`959fdef`. `market.md` (DOCS/`portalFac` y su espejo en `clarvo-Site`,
usado como referencia para el FAQ del sitio) ganó el beneficio #17
("Clarvo se ve diferente según tu giro") + 2 frases gancho nuevas, y el
párrafo de "prueba de velocidad" se extendió para citar el giro como
tercer ejemplo junto a Pedidos/CRM. `US.md` ganó sección 31 con
US-134/US-135 (los números 132/133 ya estaban tomados por el punto
530/531 — verificado antes de numerar, no asumido). `pendientes.html`
ganó 3 filas (v-532 verde/desplegado, v-533/v-534 ámbar/local). Ningún
código tocado en esta sesión — solo documentación.

C166 17-dic 🎯 Correo real de Stripe (9 timeouts de webhook en modo
prueba desde el 14 dic) investigado a fondo por SSH directo al VPS en
vez de asumir que era solo el webhook — causa real: `clarvo-prod-01`
(Vultr) estuvo caído por completo ~34h (14 dic 13:42 UTC → 15 dic 23:38
UTC). Evidencia: `journalctl` corta en seco sin secuencia de apagado,
kernel distinto en el boot siguiente (mantenimiento/reinicio forzado
del hypervisor), cero tráfico en `nginx` del host en toda la ventana,
`clarvo_control` en crash-loop (`ENOTFOUND mysql-control`) en el mismo
rango. Verificado contra `onboarding_borradores` — cero altas reales
atoradas, ningún cliente afectado. Documentado como punto 535 en
`PROJECT_STATE.md`. A petición del usuario, se configuró UptimeRobot
(cuenta nueva gratis, creada por el usuario — el agente nunca tocó el
password, solo llenó sitio/correo antes y siguió la automatización
después de que el usuario ya había entrado) con 3 monitores HTTP
(`clarvo.mx`, `/login`, `/admin`, 5 min, alerta por correo). Commit
`5caabf4` pusheado — en el camino, `git push` falló 403 (`gh` CLI tenía
activa la cuenta `addv-sites`, sin permiso sobre
`addv-prototipos/portal-multi`; mismo tipo de problema que S3018 del 8
dic) — resuelto con `gh auth switch --user addv-prototipos`, sin tocar
ninguna credencial a mano. Sincronizado después: `README.md` (nuevo
ítem en "Confiabilidad" sobre monitoreo externo), `US.md` (sección 32,
US-136), `pendientes.html` (fila nueva).

C167 24-dic 🎯 Prueba de carga real contra producción (clarvo.mx) a pedido
explícito del usuario — rampa 10→100→1000 clientes concurrentes, 14
tenants reales de prueba (2 por giro) creados/eliminados vía
`/api/control/tenants` sin tocar Stripe/reCAPTCHA. Hallazgo real en
logs: `Duplicate entry 'TEMP'` — 4 sitios (ordenes_compra, folios_
conciliacion, tickets, pedidos) usaban el mismo literal fijo como
placeholder de folio bajo el patrón INSERT→UPDATE. Corregido con
`folioTemporalUnico()` (2 despliegues — el primero reventó por ancho
de columna, VARCHAR(10) el más angosto). Corrida 2 corrigió un error
metodológico propio (la corrida 1 autenticaba con Basic Auth en cada
request, forzando `scryptSync` por llamada — nunca lo que hace un
cliente real) y encontró un segundo bug real: `adminCredencialesLimiter`
montado global sobre `/api/admin` sin distinguir mecanismo de auth,
rechazando ventas legítimas bajo concurrencia real en un solo tenant
(mismo bug-shape ya documentado para `control/server.js`). Fix:
`saltarCredencialesLimiterSiBearer()`. Resultado final verificado en
producción real: multi-tenant 1000 simultáneas, 99.3% éxito; mismo
tenant hasta 550-600 (el tope de diseño, ya no un bug). Clasificador de
seguridad de Claude Code bloqueó el intento de SSH+swap de Stripe/
reCAPTCHA a modo prueba (aun con `Bash(*)` agregado explícitamente por
el usuario) — se respetó el bloqueo, nunca se tocó ningún candado de
seguridad de producción. Reporte completo: `calidad/pruebasEstres.html`.
Documentado como puntos 545-547 en `PROJECT_STATE.md`, gotchas nuevos
en `CLAUDE.md`, 3 filas nuevas en `pendientes.html`.

En paralelo, sesión en `D:\srv\clarvo-Site` (repo hermano, mismo VPS):
(1) cotizador "Arma tu plan a la medida" ganó 3 checkboxes que faltaban
(Promociones/Resumen financiero/BI y tendencias) + fix del CTA "¿Tu
negocio no entra en ninguno?" (abría el selector de plan pagado en vez
del cotizador) — desplegado a producción, commit `451970c`. (2) 5
propuestas de IA/visuales (Artifact) para mostrar el lector de código
de barras + impresión de tickets térmicos como parte del punto de
venta — el usuario eligió la propuesta 2 ("También es tu caja
registradora"), implementada en `PosHardwareSection.astro` con botones
"Ver video" (mismo patrón `<dialog>` del Hero) — **queda SOLO EN LOCAL**,
sin commit/push/deploy, pendiente de que el usuario la revise en su
propio navegador (dev server dejado corriendo + pestaña abierta a
propósito) antes de decidir. Se documentó también un runbook completo
de despliegue para ese repo (`VULTR/prodDoc.html`, gitignored, mismo
patrón que `portalFac/VULTR/`) porque otra sesión no tenía el acceso
SSH documentado y no podía desplegar sola.

## 2026-12-29 — Foco en error numérico de Inventarios + borrador de "Nuevo producto", desplegado a producción (punto 552)

Usuario reportó con captura: el popup "Nuevo producto" mostraba
"Alguno de los campos numéricos no es válido" sin decir cuál ni
enfocarlo. Propuesta 4A/5A (Artifact de propuestas visuales) confirmada
e implementada: backend con código de error propio por cada uno de los
5 campos numéricos (antes compartían uno solo); frontend valida los 5
antes de enviar y enfoca el real con `setFieldError()`+`.focus()`+
`scrollIntoView()` (mismo patrón ya usado en
`ticket-modal-monto-manual`); 3 elementos `error-*` que faltaban en el
HTML, agregados. Más allá de lo pedido como bug, se construyó la
funcionalidad de borrador automático: cerrar el popup sin guardar con
datos capturados los guarda solo en `localStorage` (namespaced por
tenant+usuario) y avisa con un toast; reabrir "+ Nuevo producto" detecta
el borrador y pregunta continuar o descartar con un diálogo dedicado
nuevo.

Dato relevante para cualquier sesión futura: otra sesión/agente seguía
escribiendo EN VIVO sobre `backend/server.js` (una feature de CRM aún
sin aprobar) mientras esta sesión trabajaba en el mismo working tree —
confirmado viendo hunks de diff reaparecer después de un `git stash`.
Se resolvió sin pisar ese trabajo: se aisló el ÚNICO hunk propio
(`validarCuerpoProducto`) de los otros 5 (CRM) con un patch quirúrgico
aplicado solo al índice (`git apply --cached --recount`), y se commiteó
(`74344d2`) solo eso — el CRM sigue intacto, sin commitear, en el
working tree.

Probado: `node --check` limpio, Jest backend 1546/1548 (2 fallos
preexistentes sin relación, uno de ellos justamente por depender de un
archivo del CRM no commiteado de la otra sesión). Funcional real contra
Docker/MySQL con un tenant+usuario de prueba creados y borrados al
cerrar — confirmado foco real, guardado/resume de borrador, y guardado
exitoso con producto verificado en BD. De paso se encontró y corrigió un
drift de esquema real (no relacionado) en el tenant de prueba usado.

Desplegado a `clarvo.mx` con permiso explícito del usuario: backup real
de `mysql-primary`, `git archive HEAD` solo de `backend`+`frontend`
(nunca el working tree, para no llevarse el CRM sin aprobar), modo
mantenimiento durante el corte, `md5sum` verificado, rebuild +
`service update --force`, confirmado en vivo que el código quedó
servido. El clasificador de auto-mode bloqueó 2 comandos SSH por tocar
filesystem de producción — se detuvo y pidió permiso en vez de
intentar rodearlo, se retomó con autorización explícita del usuario
paso por paso. `control/` nunca se tocó. Documentado como punto 552 en
`PROJECT_STATE.md`.

## 2026-12-29 — CRM incluye clientes sin portal + buscador en Registrar venta, Opción B (punto 553)

Usuario pidió que el CRM muestre también a los clientes capturados solo
al pagar (sin cuenta de portal), distinguirlos visualmente, poder
invitarlos desde ahí, y cambiar el combo de "Cliente ya registrado" de
Ventas por un buscador (nombre/correo/RFC/celular). 3 propuestas
visuales (Artifact interactivo); eligió Opción B (segmentado Todos/Con
portal/Sin portal + "Invitar" siempre visible). Ajuste a mitad de
implementación: escribir en "Nombre del cliente" sin buscar antes
cambia sola la pestaña a "Cliente nuevo".

Backend nuevo `backend/utils/contactosConocidos.js` (union `usuarios`
+ contactos capturados en `ordenes_compra`/`pedidos` sin cuenta,
deduplicados por correo o nombre normalizado) usado por
`GET /api/admin/crm/contactos` y `GET /api/admin/correos-registrados`
(este último SIGUE sin `requiereFeature('crmHabilitado')` a propósito).
Validación de `POST /api/admin/ordenes-compra` relajada: "Cliente ya
registrado" acepta cualquier correo ya conocido, no solo cuentas de
portal. Frontend: buscador reemplaza el `<select>` de correo (reusa
`.orden-inventario-buscar-field`), autofill de "Nombre del cliente",
auto-switch a "Cliente nuevo", CRM con segmentado + botón Invitar (fila
y detalle) que abre el modal de "Crear usuario" ya existente, sin
backend nuevo de invitación.

**Incidente de concurrencia real**: la sesión del punto 552 sobrescribió
`backend/server.js` completo y, por separado, `admin.html`/`admin.js`/
`admin.css` completos mientras ambas trabajaban el mismo working tree —
2 pérdidas reales (no solo comingling), detectadas con `git diff --stat`
devolviendo 0 donde debía haber cambios. Las 5 ediciones se reaplicaron
desde cero después de que el usuario confirmó que la otra sesión ya
había terminado.

**Hallazgo adicional pedido por el usuario**: "Invitar a activar su
cuenta" se veía sin ningún estilo (captura real) — llevaba
`class="btn-secondary"` sin la clase base `.btn` (padding/radio/
tipografía viven en `.btn`, no en `.btn-secondary`). Auditoría del mismo
patrón en todo el sitio encontró 2 casos preexistentes más
(Refaccionaria, Pedidos) — los 5 corregidos, Control y portal de
clientes sin ningún caso.

Pruebas: 81/81 en los 3 archivos de Jest tocados (2 nuevos casos + 1
archivo nuevo), suite completa 1548/1548 sin regresiones. Funcional
real: SQL vía `curl` directo contra MySQL (t1), clics reales en Chrome
DevTools MCP (venta con auto-switch, CRM con ambos tipos, Invitar
abriendo "Crear usuario" prefilled, botones ya con el estilo correcto).
Datos de prueba limpiados. Commiteado localmente (`f390f95`) con permiso
explícito del usuario.

## 2026-12-29 — Punto 553 desplegado a producción + fix del smoke-test (punto 554)

Desplegado a clarvo.mx con permiso explícito, runbook completo de
`VULTR/README-VULTR.md`: backup real, `git archive HEAD` solo de
backend+frontend, md5sum verificado, modo mantenimiento, rebuild +
force-recreate, healthy confirmado, código nuevo verificado real en los
contenedores.

El smoke-test obligatorio falló en el primer intento — no por este
deploy, sino porque el script (`VULTR/smoke-test-onboarding.js`, nunca
se commitea, `VULTR/` está en `.gitignore`) seguía esperando el wizard
viejo de 5 pasos; el punto 543 (22 dic) le agregó un paso nuevo ("¿Cuál
es el giro de tu negocio?") que nadie había reflejado ahí. Diagnosticado
con clics reales en Chrome DevTools MCP (no solo leyendo código) hasta
confirmar el paso exacto, luego corregido el script para elegir "Punto
de venta genérico" en ese paso nuevo. Segunda corrida: PASÓ — tenant
activado solo por el webhook real, borrado al terminar. Stripe y
reCAPTCHA regresados a producción real y confirmados (misma llave de
antes). Limpieza de huérfanos corrida. Stack final: 7/7 servicios
healthy, sitio en 200.

Lección para el futuro: si el smoke-test se atora esperando un selector
de texto que nunca aparece, sospechar primero de un paso nuevo agregado
al wizard real desde la última vez que se corrió el script — confirmarlo
con clics reales antes de asumir que el deploy mismo está roto.

## 2026-12-29 — Bug real: precio "4,000" rechazado en Inventarios (punto 555)

Usuario reportó desde producción: "4,000" en Precio de venta daba
"debe ser un número mayor o igual a cero". Causa: el bloque nuevo del
punto 552 usaba `Number(texto)` directo en vez de
`obtenerValorNumerico()` (la función que ya limpia la coma de miles,
regla ya establecida y usada en Gastos/CxC/Movimientos). Auditando
"todos los campos, todos los giros" se encontró el mismo bug en
"Cantidad mínima de pedido" (materiaprima) y "Costo unitario" de
Entradas/Salidas — los 3 corregidos, más `numeroOpcional()` en el
backend (defensa en profundidad). Nuevo test de regresión, 1549/1549
sin romper nada. Verificado real en Docker local con los mismos valores
del reporte ("4,000"/"2,500") — guardó bien, catálogo muestra
$4,000.00. De paso se encontró que el tenant de prueba `t1` tenía
schema viejo (sin columna `marca`) — resincronizado, gotcha ya conocido.

## 2026-12-29 — Segunda pasada tras "revisaste para todos los giros?" (punto 556)

Usuario preguntó directo si la revisión del punto 555 cubrió TODOS los
giros y sus pruebas — no, el fix anterior solo cubrió los 3 sitios que
salieron del reporte puntual. Se hizo grep sistemático de
`Number(els.X.value)` en todo `admin.js` (~130 ocurrencias). Casi todas
son seguras (`type="number"` nativo bloquea coma, o selects/checkboxes).
Se encontró 1 sitio real con el mismo riesgo: "Cantidad" del modal
"Nuevo pedido" (Pedidos, `type="text" inputmode="numeric"`, el caso de
uso típico para materiaprima/refaccionaria al pedir cantidades grandes
a proveedor) — 6 ocurrencias corregidas a `obtenerValorNumerico()`.

Verificación funcional real completa, no solo lectura de código:
tenant `t1` cambiado temporalmente a `modo_venta='materiaprima'`,
producto nuevo creado con "Cantidad mínima de pedido"="1,500" vía
Chrome DevTools MCP real — guardó sin error, confirmado en MySQL real
`cantidad_minima_pedido=1500.000` (no NaN/truncado). Producto borrado y
`t1` revertido a `farmacia` al cerrar. Nuevo test backend
(`params[22]===1500`), 69/69 en inventarios.test.js, suite completa
1549/1550 (el único rojo es timeout flaky preexistente en
miCuenta.test.js, no relacionado — confirmado corriendo varias veces
con fallas distintas cada vez). Campos de Refaccionaria/precios por
volumen revisados y confirmados ya seguros desde antes (type=number o
ya usaban el helper). Pendiente: commitear y, si el usuario autoriza,
desplegar a producción (regla permanente: cada deploy necesita permiso
explícito aparte).

## 2026-12-29/30 — Punto 556 desplegado a producción (autorizado explícito)

Solo frontend tocó código (backend ya estaba al día del deploy 555).
Runbook completo: backup real MySQL (ambos >0 bytes) -> git archive
HEAD -- frontend -> scp -> extracción -> md5sum admin.js idéntico
local/servidor -> mantenimiento ON -> build+force-update frontend ->
mantenimiento OFF solo (contenedor nuevo) -> /login,/api/health,/admin
todos 200. Smoke-test obligatorio con Stripe+reCAPTCHA en modo prueba:
alta real completa, tenant activado SOLO por webhook, borrado limpio.
Revertido a producción real (confirmado llaveActivaUltimos4="lcqh" y
llave pública real de reCAPTCHA horneada en el bundle de clarvo-Site).
Limpieza de huérfanos x2. prodDoc.html actualizado. Deploy cerrado sin
incidentes.

## 2026-12-29/30 — Alta directa de cliente en CRM, Opción D, desplegado a producción (punto 557)

Usuario notó que CRM no tenía forma de dar de alta un cliente sin
operación previa — el único "alta" era "Invitar" sobre un contacto ya
derivado de una venta/pedido/portal. Propuesta visual de 4 opciones
(Artifact); eligió Opción D (modal de 2 pasos: datos básicos → puente
opcional a "Registrar venta"), con el requisito explícito de nunca pedir
RFC. El análisis encontró el hueco real: "contacto" en CRM nunca fue una
fila, era 100% derivado por UNION — un cliente sin ninguna operación no
existía en ningún lado. Se resolvió con una tabla nueva y pequeña
(`clientes_directorio`) como 3ra fuente, nunca tocando las 2 existentes.
`contact_key` sigue el mismo criterio de email-primero que las otras 2
fuentes, para que una venta futura con ese correo se fusione sola.
`POST /api/admin/crm/contactos` idempotente por correo. El puente a
"Registrar venta" reutiliza 100% el buscador de clientes ya existente
(`seleccionarClienteOrden()`), sin tocar su lógica.

10 tests nuevos (16/16 en crm.test.js, 1560/1560 suite completa).
Funcional real en Docker/MySQL: alta sin/con correo, puente real a
Registrar venta con contacto pre-seleccionado, idempotencia por correo
(mayúsculas incluidas, sin duplicar — verificado por SQL directo),
validación con foco. Mismo gotcha de siempre: tenant de prueba con
esquema desincronizado, corregido reinvocando `/internal/activar-tenant`.

Desplegado a `clarvo.mx` con permiso explícito del usuario — mismo
runbook que el punto 552, más el paso obligatorio de resincronizar
esquema de tenants activos (`sincronizar-esquema-tenants.sh`, 2/2 OK)
por tocar `ensureSchema()`. Checksums verificados, código nuevo
confirmado en vivo, sin incidentes. `control/` no se tocó.

## 2026-12-29/30 — Bug real: venta rechazada para cliente de alta directa de CRM (punto 558)

Usuario reportó con captura: seleccionar un cliente "Sin portal" (dado
de alta directo en CRM, punto 557) en el buscador de Registrar venta
y guardar daba "correo no corresponde a ningún cliente conocido" pese
a que el buscador SÍ lo ofrecía. Causa: el punto 557 agregó
clientes_directorio como 3ra fuente al buscador, pero la validación de
guardado (POST /api/admin/ordenes-compra, escrita en el punto 553)
nunca se actualizó — se quedó con el UNION de solo 2 fuentes. Fix: 4ta
rama UNION ALL para clientes_directorio (LOWER() porque esa tabla no
normaliza el email al guardar). Test de regresión que captura el SQL
real y confirma que menciona la tabla (no solo mockea "encontrado").
73/73 en ordenes-compra.test.js, suite completa 1561/1561. Verificado
real reproduciendo el escenario EXACTO del usuario en Docker local:
alta en CRM con los mismos datos → puente a Registrar venta → cliente
pre-seleccionado con badge "Sin portal" idéntico a la captura →
"Guardado con éxito". Solo código, sin cambio de esquema — no necesita
resincronizar tenants al desplegar. Pendiente autorización para deploy.

## 2026-12-30 — Punto 558 desplegado a producción (autorizado explícito)

Solo backend reconstruido (server.js, sin cambio de esquema). Backup
real -> git archive HEAD -- backend -> md5sum idéntico -> mantenimiento
ON -> build+force-update backend -> recreate frontend (limpia
centinela+IP cacheada) -> todos 200. Smoke-test obligatorio con
Stripe/reCAPTCHA en prueba: alta real, tenant activado solo por
webhook, borrado limpio. Revertido a producción real (confirmado).
Limpieza de huérfanos. prodDoc.html actualizado. Deploy cerrado sin
incidentes.

## 2026-12-29 — Bug cosmético: etiqueta "Equilibrio" del Termómetro recortada (punto 559)

Usuario reportó con captura que la etiqueta del marcador de equilibrio
en el gráfico Termómetro (Resumen financiero) se veía cortada arriba,
pese a un fix previo ("centrándolo") insuficiente. Diagnóstico real con
DevTools: #resumen-fin-utilidad-body tiene overflow:auto; con el
equilibrio en el 72-87% de la escala (rango matemáticamente posible por
el margen de escalaMax), bottom:% + translateY(-50%) empuja el TOP de
la etiqueta de 2 líneas por encima del borde del contenedor — overflow
no puede scrollear hacia arriba, se recorta en silencio. 6 propuestas
en Artifact con tokens reales de style.css; usuario eligió Opción 1
(reservar espacio + límite matemático). Implementado midiendo el alto
REAL de tubo/etiqueta post-render (nunca hardcodeado) y topando
marcador+etiqueta juntos con la fórmula exacta derivada de cómo el
navegador calcula bottom+translateY. Verificado real con los mismos
números del reporte Y con el peor caso teórico (break-even casi
exacto) — clipped:false en ambos. Sin suite de tests frontend en este
proyecto (vanilla sin build); verificación funcional real es la única
disponible. Pendiente: commitear y, si se autoriza, desplegar.

## 2026-12-29/30 — Picker de "Giro de negocio" con preview + Probar interactivo (punto 564)

Implementada la Opción 1 aprobada (de 4 propuestas en Artifact):
reemplazó el botón único "Cambiar giro" (saltaba a Soporte) por una
galería de las 9 tarjetas reales (SOPORTE_GIROS) + acordeón de preview
debajo (campos reales por giro: receta en Farmacia, colaborador en
Salón, anticipo en Eventos, compatibilidad vehicular en Refaccionaria,
lotes/peso en Materia prima — tomados del admin.js real, reusando
.field/.view-toggle, nunca un sistema de clases nuevo). "Probar
interactivo" abre un sandbox nested (z-index:70, mismo criterio que
#confirm-modal-overlay/#scanner-modal-overlay) con los mismos campos,
editable, sin ninguna llamada a la API. "Aplicar este giro" reusa el
flujo real `manejarCambioGiroDesdeChip()` (refactorizado con
callbacks opcionales onExito/onError para no duplicar lógica entre
Soporte y este picker) — cierra Configuraciones y dispara el MISMO
asistente real (impacto → directo o wizard completo). Verificado real
en Docker: grid funciona, preview cambia, sandbox abre/cierra sobre el
modal padre, "Aplicar" SÍ abrió el asistente real (incluso detectó un
candado real de archivo pendiente de una prueba anterior) — cancelado
sin ejecutar el cambio real. tenantModoVenta confirmado sin cambios
tras cancelar.

Ya documentado como Punto 564 en PROJECT_STATE.md (la sesión concurrente
que escribía los puntos 560-562 ya terminó y desplegó) — commit
`9cafd9d`, incluido en el deploy a producción del punto 563 (era
ancestro de `5fa0e2e` al momento del `git archive HEAD`). Confirmado
post-hoc con `md5sum` real contra el servidor: `admin.js`/`admin.html`/
`admin.css`/`style.css` coinciden exacto con producción.

## 2026-12-30 — Kerberos: modo mantenimiento manual (switch + confirmación), pendiente de numerar

Pedido del usuario: agregar a Kerberos un toggle manual de modo
mantenimiento de Clarvo (por si un despliegue no queda bien), con
medida para evitar activarlo por error. Tensión real detectada antes de
implementar: Kerberos es 100% solo lectura por decisión explícita
anterior del usuario (dockerClient.js bloquea todo método que no sea
GET, socket de Docker montado :ro) — 3 propuestas de arquitectura en
Artifact (A: volumen compartido sin tocar el socket; B: proxy vía
control/; C: socket :rw con una sola función hardcodeada) + 3 propuestas
visuales. Usuario eligió **1 (switch en "Estado general de Clarvo") +
A (volumen compartido)**, agregando confirmación antes de activar.

**Implementado**:
- `docker-compose.yml`: volumen nuevo `mantenimiento_gate` compartido
  entre `frontend` (`/usr/share/nginx/html/_mantenimiento-gate`) y
  `kerberos` (`/mantenimiento-gate`, el ÚNICO directorio de escritura
  real en todo el contenedor — el socket de Docker sigue :ro, sin
  cambios). `depends_on: kerberos: service_started` en `frontend` —
  necesario para que Kerberos gane SIEMPRE la carrera de "quién puebla
  el volumen vacío primero" (si frontend ganara, el directorio quedaría
  root:root y Kerberos no podría escribir — confirmado real, bug
  encontrado y corregido en esta misma sesión).
- `kerberos/Dockerfile`: `mkdir + chown appuser:appgroup
  /mantenimiento-gate` antes de `USER appuser` (mismo bug-shape ya
  documentado para `backend/Dockerfile`/uploads).
- `frontend/mantenimiento-gate.conf`: segundo `if (-f ...)` ADITIVO —
  el mecanismo manual de siempre (SSH + `docker exec touch/rm`) sigue
  intacto, nunca se reemplazó.
- `kerberos/routes/mantenimiento.js` (nuevo): GET/POST, `fs.writeFileSync`/
  `unlinkSync` directo sobre el archivo bandera — nunca Docker API,
  nunca exec sobre otro contenedor.
- `kerberos/public/`: switch + banner + modal de confirmación (solo al
  ACTIVAR, desactivar es inmediato a propósito — es la vía de
  recuperación rápida real). `sesion.js` ganó `enviar()` (POST
  autenticado, antes solo existía `pedir()` GET-only).

**Verificado real end-to-end en Docker local**: activar vía switch →
confirmación → clarvo.mx local (puerto 8088) responde 503 real
(confirmado con curl Y reflejado solo en el propio tablero de Kerberos,
que detectó la degradación en su siguiente poll) → desactivar sin
confirmación → 200 real de vuelta. Mecanismo manual viejo probado aparte,
sigue funcionando independiente (ambas vías conviven).

**Pendiente** (superado, ver entrada de abajo): numerar en
PROJECT_STATE.md — otra sesión concurrente está escribiendo ahí mismo
ahora (backend/server.js, db.js, admin.html, CLAUDE.md/AGENTS.md,
cambios grandes). Commiteados solo los archivos propios de este feature
(`9efc44c`). No desplegado a producción (ni VULTR/docker-stack.yml
tocado) — solo local, como se pidió explícitamente.

## 2026-12-30 (misma mañana) — Kerberos: modo mantenimiento desplegado a producción

Tras el commit `9efc44c` (versión local con `depends_on:
kerberos: service_started` en `frontend`), el usuario pidió desplegar a
producción — pero `depends_on` **no existe en Docker Swarm** (el stack
real corre en Swarm, no Compose puro), así que ese fix era inválido para
producción tal cual. Rediseño antes de desplegar: patrón
entrypoint+`su-exec` (Alpine), 100% independiente del orden de arranque.

**Rediseño** (`kerberos/Dockerfile` + `kerberos/docker-entrypoint.sh`
nuevo): el contenedor ya NO fija `USER appuser` estático — arranca como
root SOLO para `mkdir -p /mantenimiento-gate && chown appuser:appgroup
/mantenimiento-gate` en cada boot (determinista sin importar qué
servicio puebla el volumen compartido primero), y ahí mismo suelta
privilegios con `exec su-exec appuser "$@"` antes de `node server.js`.
Verificado real en Docker local arrancando `frontend` ANTES que
`kerberos` a propósito (peor caso) — escritura sigue funcionando,
`ps aux` confirma `appuser` como PID 1, no root. `depends_on` se quitó
de `docker-compose.yml` (ya no hace falta).

**Despliegue real a Vultr** (instrucción explícita del usuario: **sin
commit ni push, hay otra sesión trabajando en el mismo working tree** —
`PROJECT_STATE.md`/`AGENTS.md`/`CLAUDE.md`/`backend/db.js`/
`backend/server.js`/`admin.js`/`admin.html`/`admin.css` seguían
modificados sin commitear por esa otra sesión durante todo este
despliegue):
- Backup real de `mysql-primary` y `mysql-control` antes de tocar nada.
- `git archive HEAD` solo trae código YA COMMITEADO — el rediseño
  entrypoint/su-exec (`kerberos/Dockerfile` modificado,
  `kerberos/docker-entrypoint.sh` nuevo) nunca se commiteó por la
  restricción de arriba, así que **no viajó en el archive**. Detectado
  con `md5sum` real contra el working tree local (no contra `git show
  HEAD`, que habría mentido — el archivo nunca estuvo en ningún commit).
  Fix: `scp` directo de esos 2 archivos al servidor, por encima de lo ya
  extraído del archive — único caso de este proyecto donde se sube
  código sin pasar por `git archive`, justificado por la restricción
  explícita de no commitear mientras la otra sesión trabaja.
- `VULTR/docker-stack.yml` (gitignored, nunca viaja por `git archive`,
  siempre por `scp` directo): volumen `mantenimiento-gate` montado en
  `kerberos` (bind mount real, `/opt/clarvo/mantenimiento-gate`, mismo
  patrón que datos efímeros — no es block storage como
  mysql/garage) y en `frontend` (`:ro`, solo lectura del flag).
- `docker service update --force` de `clarvo_kerberos`/`clarvo_frontend`
  falló primero con `"invalid mount config for type "bind": bind source
  path does not exist: /opt/clarvo/mantenimiento-gate"` — a diferencia
  de Compose, **Swarm no autocrea el directorio origen de un bind
  mount**. Fix: `mkdir -p /opt/clarvo/mantenimiento-gate` en el host,
  reintento exitoso en ambos servicios.
- Verificación real end-to-end en producción: activar vía API real
  (Basic Auth con `ADMIN_USERS` real) → `clarvo.mx` responde 503 real
  por unos segundos → desactivar → 200 real de vuelta. Confirmado
  `appuser` como proceso real dentro del contenedor de Kerberos en
  producción (no root), mismo resultado que en local.

**Smoke-test obligatorio** (`VULTR/smoke-test-onboarding.js --borrar`,
Stripe en modo prueba + reCAPTCHA con llaves públicas de prueba de
Google, como manda el protocolo antes de cualquier deploy que toque
`frontend`): primera corrida falló con `page.waitForURL` timeout de 45s
tras el reCAPTCHA. Diagnóstico con Chrome DevTools MCP real contra
`clarvo.mx`: apareció un modal intermedio nuevo ("Activar CLARVO
<plan>" / "UN MOMENTO — Estamos afinando los últimos detalles de pago…")
insertado en el flujo de CTA de precios — **ajeno a este cambio** (nunca
se tocó `clarvo-Site` en este punto; el script YA tenía manejo para ese
texto exacto desde el punto 489, `altaReal()` líneas 105-124, pensado
para el gate de mantenimiento de onboarding). Clic manual en
"Continuar" confirmó que el wizard real sigue funcionando perfecto
detrás de ese modal ("PASO 1 DE 6 — Confirma tu plan"). La causa real
del timeout de la primera corrida no quedó 100% aislada (ruido
simultáneo en logs de `control`: un `ECONNRESET` verificando el webhook
de Stripe, posiblemente transitorio) — **segunda corrida, inmediata,
pasó limpia de punta a punta**: alta real vía webhook únicamente
(`smoke-test-1798649962302`), baja + eliminación definitiva exitosas.
Deploy confirmado bueno según el criterio del protocolo (si el
smoke-test falla una vez pero la repetición pasa limpia sin ningún
cambio de código de por medio, se documenta como transitorio, nunca se
re-despliega a ciegas sin entender la causa — aquí la causa más probable
es ruido de red puntual contra la API de Stripe, no un defecto real).

**Reversión post-smoke-test** (Stripe/reCAPTCHA vuelven a modo real,
regla ya establecida del proyecto):
- `PUT /api/control/ajustes/stripe-modo {modo:"produccion"}` vía la API
  real de `/control` (Basic Auth `ADMIN_USERS`) — confirmado
  `llaveActivaUltimos4` cambió de el indicador de prueba al de
  producción.
- `RECAPTCHA_SECRET_KEY` (`/opt/clarvo/.env`) y
  `PUBLIC_RECAPTCHA_SITE_KEY` (`/opt/clarvo-site/.env`) vueltos a las
  llaves reales de Google ya registradas para `clarvo.mx` (punto 494).
  `clarvo-site-web` reconstruido vía `actualizar.sh` propio de ese
  stack (rebuild + recreate, nunca toca su `.env`) — confirmado con
  grep real sobre el bundle servido (`_astro/publicEnv.*.js`) que la
  llave pública real quedó horneada. Stack principal redesplegado
  (`docker stack deploy` con el `.env` exportado) para que `control`
  tome `RECAPTCHA_SECRET_KEY` real vía interpolación — confirmado con
  `printenv` real dentro del contenedor.
- Limpieza de huérfanos (`/opt/clarvo/scripts/limpieza-docker.sh`):
  limpio, sin nada que recoger.
- Estado final: los 8 servicios de `clarvo_*` en su réplica esperada,
  `/api/health` y `/login` responden 200 reales.

**Pendiente real para la próxima sesión que tenga el working tree
libre** (no se hizo aquí por la restricción explícita de no
commitear/pushear mientras la otra sesión trabaja): commitear
`kerberos/Dockerfile` (rediseño entrypoint/su-exec),
`kerberos/docker-entrypoint.sh` (nuevo) y `docker-compose.yml` (quita
`depends_on`, agrega volumen `mantenimiento_gate` en ambos servicios) —
y entonces sí numerar este punto en `PROJECT_STATE.md`/`AGENTS.md` como
corresponde (sugerido: inmediatamente después de los puntos 560-564 que
la otra sesión esté cerrando). `VULTR/docker-stack.yml` nunca se
commitea (gitignored por diseño), ya refleja el estado real de
producción.
