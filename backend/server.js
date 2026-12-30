require('dotenv').config();

const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const multer = require('multer');
const rateLimit = require('express-rate-limit');
const cookieParser = require('cookie-parser');
const bwipjs = require('bwip-js');

const { swaggerSpec } = require('./utils/swagger');
const swaggerUi = require('swagger-ui-express');
const { pool, ensureSchema, cerrarTodosLosPoolsTenant, ejecutarComoTenant, obtenerPoolControl, obtenerPoolTenant, cerrarPoolTenant, crearBaseDeDatosTenant, eliminarBaseDeDatosTenant } = require('./db');
const { ejecutarCierresMensualesParaTodos } = require('./utils/cierreMensual');
const { resolverTenantMiddleware, resolverTenantPorSlug, invalidarCacheTenant, portalClientesEfectivo } = require('./utils/tenantContext');
const { requiereFeature, requiereFacturacionActiva, facturacionActivaEnRequest } = require('./utils/requiereFeature');
const { validarSlug, nombreDbTenant } = require('./utils/tenant');
const storage = require('./utils/storage');
const {
  parsearTemaDesdeFila,
  temaAVariables,
  fuentesAUrlGoogle,
  normalizarTema,
} = require('./utils/tenantTema');
const {
  MARCA_DEFECTO,
  escapeHtmlCorreo,
  formatearParrafosCuerpo,
  logoTicketHtml,
  filaCorreoTabla,
  construirCorreoBase,
} = require('./utils/correoMarca');
const { requireAdminAuth, requireAdminArea, recargarAdminUsers, checkCredentials } = require('./utils/auth');
const { asegurarTablaAuditoria, registrarAccesoAdmin, listarAuditoria } = require('./utils/adminAuditoria');
const { ubicacionDesdeIp } = require('./utils/geoIp');
const {
  hashPassword,
  verifyPassword,
  validarPassword,
  generarTokenRecuperacion,
  hashTokenRecuperacion,
  requireUserAuth,
  establecerCookieSesion,
  limpiarCookieSesion,
} = require('./utils/authUsuario');
const {
  CAMPOS_CONFIGURABLES,
  getCamposObligatorios,
  setCamposObligatorios,
  getRetencionTicketsDias,
  setRetencionTicketsDias,
  ZONAS_HORARIAS_MEXICO,
  getConfiguracionGlobal,
  setConfiguracionGlobal,
  resetearPlantillaTicket,
  obtenerDiasMaximoAvisoExpiracion,
  formatearFechaHoraMexico,
  METODOS_PAGO_VENTA,
} = require('./utils/config');
const {
  extraerTextoPdf,
  pareceConstanciaFiscal,
  extraerCodigoPostal,
  extraerRFC,
  extraerRegimenesFiscales,
  determinarTipoPersona,
  extraerNombreRazonSocial,
} = require('./utils/pdfExtract');
const {
  ALLOWED_MIME_TYPES,
  ALLOWED_EXTENSIONS,
  ALLOWED_IMAGE_MIME_TYPES,
  ALLOWED_IMAGE_EXTENSIONS,
  ALLOWED_ZIP_MIME_TYPES,
  ALLOWED_ZIP_EXTENSIONS,
  ALLOWED_COMPROBANTE_MIME_TYPES,
  ALLOWED_COMPROBANTE_EXTENSIONS,
  ALLOWED_IMPORTACION_MIME_TYPES,
  ALLOWED_IMPORTACION_EXTENSIONS,
  esCSVValido,
  esXLSValido,
  detectRealMimeType,
  detectRealImageMimeType,
  esZipValido,
  zipContienePdfYXml,
  extraerTotalFacturaDeZip,
  sanitizeText,
  sanitizeTextoLibre,
  isValidEmail,
  dominioTieneMX,
  isValidRFC,
  isValidRFCRequerido,
  isValidTelefono,
  isValidTipoPersona,
} = require('./utils/validate');
const {
  getUsosCfdi,
  getInfoSincronizacion,
  sincronizarDesdeOrigen,
} = require('./utils/usoCfdi');
const {
  sembrarCatalogoEjemploSiVacio: sembrarCatalogoClaveProdServSiVacio,
  buscarClaveProdServ,
  getInfoCatalogoClaveProdServ,
  sincronizarDesdeOrigen: sincronizarClaveProdServDesdeOrigen,
} = require('./utils/claveProdServ');
const {
  getConfigSmtp,
  setConfigSmtp,
  configSmtpParaMostrar,
  enviarCorreo,
  aplicarPlantilla,
  DEFAULTS_SMTP,
  marcarSmtpVerificado,
  verificarConexionSmtp,
  limpiarConexionSmtp,
  setCorreoContador,
} = require('./utils/email');
const {
  ejecutarLimpiezaParaTodos,
  getInfoUltimaLimpieza,
  ordenAItemReporte,
  CLAVE_ULTIMA_LIMPIEZA_TICKETS,
  CLAVE_ULTIMA_LIMPIEZA_ORDENES,
} = require('./utils/ticketsCleanup');
const { generarYEnviarReporte, generarContenidoMD, guardarReporte, generarCSV, generarExcelBuffer } = require('./utils/reportes');
const { ejecutarPurgaGiroAutomatica } = require('./utils/cambioGiroArchivo');
const {
  ErrorArchivoGiroPendienteOtroGiro,
  ErrorFacturasPendientesBloquean,
  evaluarImpactoCambioGiro,
  ejecutarCambioGiroConImpacto,
} = require('./utils/cambioGiroOrquestador');
const { exportarCxcPendienteCSV } = require('./utils/cambioGiroArchivado');
const { listarTicketsPendientes } = require('./utils/cambioGiroFactura');
const {
  categoriaGastoExiste,
  listarCategoriasGastos,
  crearCategoriaGasto,
  renombrarCategoriaGasto,
  eliminarCategoriaGasto,
  reactivarCategoriaGasto,
  mapaTipoPorCategoria,
  actualizarTipoCategoriaGasto,
} = require('./utils/gastos');
const {
  TIPOS_ENTRADA,
  registrarMovimiento,
  conciliarInventario,
  listarCategoriasInventario,
  crearCategoriaInventario,
  renombrarCategoriaInventario,
  eliminarCategoriaInventario,
  reactivarCategoriaInventario,
  obtenerProductoPorId,
  skuEnUso,
  codigoBarrasEnUso,
  unidadExisteId,
  obtenerUnidadServicioId,
  obtenerNombreUnidadPorId,
  UNIDADES_SERVICIO_VALIDAS,
  productoTieneMovimientos,
  ALMACEN_DEFECTO_CODIGO,
} = require('./utils/inventario');
const { obtenerTipoCambioUSD } = require('./utils/tipoCambio');
const { limitesDia, limitesMes, medianocheLocal, fechaLocalZona, cadenaFecha } = require('./utils/limitesPeriodo');
const { obtenerImagenMaxMbCacheado, IMAGEN_MAX_MB_MAX, obtenerImportMaxFilasCacheado } = require('./utils/ajustesGlobales');
const {
  obtenerConfigInventario,
  obtenerValorConfig,
  inventarioActivo,
  soloServiciosActivo,
  setValorConfig,
  CLAVES: CLAVES_CONFIG_INVENTARIO,
} = require('./utils/inventarioConfig');
const {
  sugerirMapeoCompleto,
  parsearArchivoCSV,
  listarHojasXLSX,
  parsearArchivoXLSX,
  listarHojasXLS,
  parsearArchivoXLS,
  validarFilasImportacion,
  ejecutarFilasImportacion,
  listarPerfilesMapeo,
  crearPerfilMapeo,
  eliminarPerfilMapeo,
  buscarPerfilParaCabeceras,
  generarPlantillaCSV,
  generarPlantillaXLSX,
  generarCSVErrores,
  TAMANO_CHUNK,
} = require('./utils/inventarioImportacion');
const { obtenerDiccionarioInventario, CAMPOS_IMPORTABLES } = require('./utils/inventarioCampos');
const { protegerCeldaCSV } = require('./utils/csvSeguro');
const {
  ErrorImagenProducto,
  guardarImagenProducto,
  eliminarImagenProducto,
} = require('./utils/inventarioImagen');
const { ajustarUsoDisco } = require('./utils/discoUso');
const { sqlContactosConMetricas, sqlContactosParaBuscador } = require('./utils/contactosConocidos');

const PORT = process.env.PORT || 4000;
const MAX_FILE_SIZE_MB = Number(process.env.MAX_FILE_SIZE_MB || 5);
const MAX_FILE_SIZE_BYTES = MAX_FILE_SIZE_MB * 1024 * 1024;
// VESTIGIAL desde el segmento 5 del plan multi-tenant (ver
// PROJECT_STATE.md): ningún archivo se lee/escribe/borra de este
// directorio ya — todo el almacenamiento de constancias/tickets/facturas
// se movió a MinIO (ver backend/utils/storage.js). Se deja esta creación
// de carpetas sin tocar a propósito (es inofensiva, y quitarla implica
// tocar también el bind mount de docker-compose.yml y el
// chown/entrypoint que dependen de él) — limpieza de infraestructura
// pendiente, documentada como tal, no confundir con que el almacenamiento
// siga viviendo aquí.
const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(__dirname, '..', 'uploads');
const TICKETS_UPLOAD_DIR = path.join(UPLOAD_DIR, 'tickets');
const FACTURAS_UPLOAD_DIR = path.join(UPLOAD_DIR, 'facturas');
// Auditoría 2026-09-03 (hallazgo #9): el default anterior era '*', que
// combinado con `credentials: true` es una configuración que los
// navegadores ya rechazan por spec (no explotable hoy) pero es frágil —
// si alguna vez CORS_ORIGIN se define con un valor no estándar, deja de
// haber ningún respaldo. Sin CORS_ORIGIN, ahora el default es `false`
// (cors deshabilitado del todo), que es lo correcto para el despliegue
// normal: nginx sirve frontend y backend bajo el mismo origen, así que
// CORS no debería aplicar nunca salvo que se consuma la API desde un
// dominio externo a propósito.
const ALLOWED_ORIGIN = process.env.CORS_ORIGIN || false;

if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}
if (!fs.existsSync(TICKETS_UPLOAD_DIR)) {
  fs.mkdirSync(TICKETS_UPLOAD_DIR, { recursive: true });
}
if (!fs.existsSync(FACTURAS_UPLOAD_DIR)) {
  fs.mkdirSync(FACTURAS_UPLOAD_DIR, { recursive: true });
}

const app = express();

// El backend solo es alcanzable a través de nginx (no expone su puerto al
// host — ver docker-compose.yml), así que confiar en los encabezados
// X-Forwarded-* es seguro: nginx es la única fuente posible de peticiones.
// Esto hace que `req.protocol` refleje el protocolo real que usó el
// cliente (http/https) en vez de siempre "http" (que es lo que ve el
// backend en el salto interno nginx → backend). Se usa para construir la
// URL del portal en el correo de invitación (ver enviarInvitacionPortal),
// para que funcione igual en localhost, una IP de red local, o un dominio
// real con HTTPS, sin necesidad de configurar una URL fija a mano.
//
// El valor es un NÚMERO de saltos confiados (nunca `true`, que confía en
// TODA la cadena de proxies sin límite y le permite a cualquiera mandar su
// propio X-Forwarded-For falso y hacerse pasar por otra IP —
// express-rate-limit, ver adminApiLimiter/adminLoginLimiter/submitLimiter/
// authLimiter más abajo, todos limitan por IP, lo señala explícitamente
// como hueco real: con `true`, alguien evade el límite de fuerza bruta del
// login solo cambiando ese encabezado en cada intento). El número exacto
// depende de la topología real de cada despliegue, no es una constante
// universal — en docker-compose local el único salto es el nginx del
// propio stack (1), pero un VPS con un nginx del HOST por delante del
// stack (ver `unavailable/`) agrega un salto más (2): con el valor
// equivocado, tanto `req.protocol` como el `ip` que guarda la auditoría
// (`registrarAccesoAdmin`, ver más abajo) terminan resolviendo la IP de
// ese proxy intermedio en vez de la del navegador real. `TRUST_PROXY_HOPS`
// en `.env` fija el valor real por entorno; sin definir, cae al default
// seguro de este docker-compose (1 salto).
const TRUST_PROXY_HOPS = (() => {
  const crudo = process.env.TRUST_PROXY_HOPS;
  const n = crudo === undefined || crudo === '' ? 1 : Number(crudo);
  return Number.isInteger(n) && n >= 0 ? n : 1;
})();
app.set('trust proxy', TRUST_PROXY_HOPS);

app.use(helmet());
// `credentials: true` es necesario para que las cookies de sesión de
// usuario viajen en peticiones entre origenes distintos. En el despliegue
// normal (nginx sirviendo el frontend y reenviando /api al backend) el
// navegador ve todo como el mismo origen, así que esto no aplica; solo
// importa si consumes la API desde un dominio distinto — en ese caso,
// define CORS_ORIGIN con ese dominio exacto (no "*", que los navegadores
// rechazan combinado con credenciales).
app.use(cors({ origin: ALLOWED_ORIGIN, credentials: true }));
// Hallazgo M-05 (sonar_1.1.html, 2026-10-19): un límite global de 30 MB
// significaba que CUALQUIER request a /api/admin pagaba el parseo
// completo del body ANTES de que adminCredencialesLimiter (montado más
// abajo, :632) tuviera oportunidad de responder 429 — un anónimo podía
// forzar ese trabajo repetidas veces sin que el rate limit lo frenara a
// tiempo. Fix: el límite GLOBAL baja a 2 MB (de sobra para cualquier
// payload JSON normal de la app) y el límite amplio de 30 MB queda
// acotado SOLO a los 2 endpoints que de verdad reciben un logo/favicon en
// base64 (Punto 370: IMAGEN_MAX_MB_MAX = 20 MB de archivo, ~27.4 MB en
// base64) — mismo criterio que control/server.js ya aplicaba (límiter
// antes del parser amplio). body-parser no vuelve a leer el stream si
// `req._body` ya quedó poblado, así que declarar el parser de 30 MB
// ANTES del global (scoped por path) es seguro: para esas 2 rutas, el
// global de 2 MB simplemente no hace nada (next() inmediato). Las rutas
// que reciben archivos usan multer con sus propios límites, y cada ruta
// valida el tamaño real de lo que recibe.
const jsonLimiteAmplio = express.json({ limit: '30mb' });
app.use('/internal/marca-logo', jsonLimiteAmplio);
app.use('/internal/favicon', jsonLimiteAmplio);
// Asistente de soporte (ícono de audífonos, solo cuenta raíz) — hasta 3
// capturas de pantalla en base64, mismo motivo que marca-logo/favicon.
app.use('/api/admin/soporte/ticket', jsonLimiteAmplio);
app.use(express.json({ limit: '2mb' }));
app.use(cookieParser());
// Multi-tenant (segmento 3, ver PROJECT_STATE.md): resuelve `req.tenant` y
// el pool de MySQL activo a partir del encabezado `X-Tenant-Slug`. Montado
// antes que cualquier ruta para que TODO lo que sigue (rate limiters,
// requireUserAuth, requireAdminAuth, las rutas mismas) pueda usar
// `req.tenant`. No-op para cualquier petición sin ese encabezado — es
// decir, para todo el tráfico real hoy.
app.use(resolverTenantMiddleware);

// Multi-tenant (bug encontrado durante la verificación funcional del
// segmento 9c — ver PROJECT_STATE.md): el AsyncLocalStorage de
// `ejecutarComoTenant` NO se propaga de forma confiable al callback de
// multer/busboy. El stream del request lo crea el HTTP server FUERA del
// `almacenTenant.run(...)` del middleware, y los eventos de busboy se
// despachan en ese contexto, así que `almacenTenant.getStore()` puede
// devolver undefined dentro del callback (es una carrera: unas veces
// heredaba el store y otras no). Eso hacía que `pool.query(...)` dentro de
// los callbacks de multer cayera al pool por defecto y escribiera en la BD
// equivocada (registros/tickets de un tenant en `portal_facturacion`).
//
// Solución: el middleware deja el pool del tenant en `req.poolTenant`
// (ver tenantContext.js), y `subirConTenant` envuelve el callback de
// multer para re-entrar al contexto del tenant antes de ejecutar el
// handler — determinista, sin depender de la propagación del ALS.
function reanudarContextoTenant(req, fn) {
  if (req && req.poolTenant) return ejecutarComoTenant(req.poolTenant, fn);
  return fn();
}

function subirConTenant(multerUpload, campo, req, res, cb) {
  multerUpload.single(campo)(req, res, (err) => reanudarContextoTenant(req, () => cb(err)));
}

// Multi-tenant (segmento 7, ver PROJECT_STATE.md): la clave de cada
// limiter de abajo pasa de ser solo la IP a "tenant:IP" — sin esto, una
// IP compartida (NAT corporativo, proxy) que interactúa con DOS tenants
// distintos compartiría la MISMA cuota entre ambos, causando throttling
// cruzado entre clientes que ni se conocen entre sí. Sin tenant resuelto
// (todo el tráfico real hoy, hasta que nginx mande X-Tenant-Slug — ver
// segmento 4), la clave sigue siendo efectivamente "por IP" (el prefijo
// "sin-tenant:" es el mismo para todos), así que el comportamiento actual
// no cambia.
function claveTenantIp(req) {
  return `${req.tenant ? req.tenant.slug : 'sin-tenant'}:${req.ip}`;
}

// Limita solicitudes al endpoint de envio para mitigar abuso/DoS
const submitLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: claveTenantIp,
  message: { error: 'Demasiadas solicitudes. Intenta de nuevo mas tarde.' },
});

// Limita intentos de acceso al panel de administracion para mitigar fuerza bruta.
// Se usa SOLO en /api/admin/login — el único endpoint donde alguien
// SIN sesión válida todavía puede estar probando contraseñas.
const adminLoginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 50,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: claveTenantIp,
  message: { error: 'Demasiados intentos. Intenta de nuevo mas tarde.' },
});

// Multi-tenant (segmento 7): además del límite por tenant+IP de arriba,
// un límite AGREGADO por tenant (sin IP) para /api/auth/login y
// /api/admin/login — un ataque de fuerza bruta distribuido contra el
// admin de UN tenant desde muchas IPs distintas no queda acotado solo
// con el límite por IP individual. Techo mucho más alto que los límites
// por IP (no busca frenar uso legítimo, solo un volumen agregado
// anómalo). `skip` cuando no hay tenant resuelto: sin esto, TODO el
// tráfico real de hoy (que nunca trae tenant) compartiría un solo
// balde "sin-tenant" global — un límite nuevo que no existía antes de
// este segmento. Con el skip, este limiter es un no-op hasta que el
// segmento 4 esté en producción de verdad (nginx mandando el encabezado).
const tenantAggregateAuthLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => (req.tenant ? req.tenant.slug : 'sin-tenant'),
  skip: (req) => !req.tenant,
  message: { error: 'Demasiados intentos para este tenant. Intenta de nuevo mas tarde.' },
});

// Limita el resto de los endpoints del panel (los otros 45, todos
// protegidos por requireAdminAuth) — mucho más permisivo que el de
// login a propósito. Antes ESTE MISMO límite (50 cada 15 min) se
// compartía con el de login, y con eso el panel se quedaba sin cuota
// en cuestión de minutos con el uso normal: solo cargar el panel al
// iniciar sesión ya dispara varias peticiones en paralelo (config
// fiscal, campos obligatorios, catálogo de Uso de CFDI, notificación de
// tickets pendientes, la tabla de Constancias...), y cada vista nueva
// que se visita agrega varias más — con varias personas usando el
// panel a la vez (o incluso una sola persona navegando activamente
// entre vistas), 50 en 15 minutos se agota rápido. Esto es lo que
// causaba el "429 Too Many Requests" y la sensación de que "el sistema
// deja de responder" — no era un problema de memoria ni del contenedor
// en sí, por lo que aumentar la memoria del contenedor no lo arreglaba.
// Sigue habiendo un límite (no es ilimitado) para protegerse de un
// posible abuso, solo que uno que de verdad alcanza para uso legítimo.
// Hallazgo m-02 (sonar_1.1.html, 2026-10-19): 2000/15min por IP+tenant
// permite scraping/enumeración sostenida de un tenant completo. Bajado a
// 600 — sigue siendo generoso para el uso legítimo descrito arriba (40
// req/min sostenidos por 15 minutos completos, muy por encima de lo que
// un operador humano navegando entre vistas genera), pero deja de ser
// prácticamente ilimitado para un scraper. Si vuelve a aparecer el
// síntoma original ("429 Too Many Requests" con uso normal, ver el
// comentario de arriba), este es el primer valor a revisar — subir con
// cautela, no regresar a 2000 sin volver a medir el uso real primero.
const adminApiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 600,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: claveTenantIp,
  message: { error: 'Demasiadas solicitudes. Intenta de nuevo mas tarde.' },
});

// Mismo motivo que onboardingEstadoPagoLimiter de control/server.js
// (punto en curso, 2026-10-29, bug real en vivo): el polling de
// "¿ya terminó la importación grande?" (cada 2s, ver admin.js
// pollImportacionEjecucion) compartía adminApiLimiter — solo ese
// polling consume 450 de los 600 disponibles en 15 min, dejando apenas
// 150 para TODO lo demás que el admin haga al mismo tiempo (otra
// pestaña, otra acción) durante una importación larga. Un 429 ahí
// queda silencioso en el frontend (`if (!res.ok) return;`), la barra
// de progreso se congela sin avisar — mismo síntoma que el de
// onboarding. Límite propio y holgado, lectura barata de solo-estado.
const importPollingLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 1200,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: claveTenantIp,
  message: { error: 'Demasiadas solicitudes. Intenta de nuevo mas tarde.' },
});

// Segmento 7 (seguridad multi-tenant): adminLoginLimiter arriba solo cubre
// GET /api/admin/login, pero Basic Auth manda las credenciales en CADA
// petición — sin esto, alguien puede probar contraseñas directo contra
// cualquiera de los otros ~56 endpoints de /api/admin/*, que solo tienen
// adminApiLimiter (pensado para no estorbar uso legítimo, no para frenar
// fuerza bruta: 2000 intentos en 15 min). skipSuccessfulRequests evita que
// uso normal (200) consuma la cuota — solo credenciales incorrectas (401)
// la gastan.
const adminCredencialesLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 50,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: claveTenantIp,
  skipSuccessfulRequests: true,
  message: { error: 'Demasiados intentos fallidos. Intenta de nuevo mas tarde.' },
});

// Limita login/registro para mitigar fuerza bruta y registros automatizados
// (compartido entre registro/login/recuperar/restablecer, un solo cupo por
// IP). Subido de 20 a 30 al agregar la prueba de "cuenta suspendida" —
// test/integration/auth-usuario.test.js ya usaba las 20 completas entre
// sus ~24 peticiones a estas 4 rutas, sin margen para una prueba más;
// sigue siendo estricto para fuerza bruta real (2 intentos/min en promedio).
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: claveTenantIp,
  message: { error: 'Demasiados intentos. Intenta de nuevo mas tarde.' },
});

// Multer: se guarda en memoria para poder validar el contenido real
// del archivo (magic numbers) antes de escribirlo a disco.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_SIZE_BYTES, files: 1 },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!ALLOWED_MIME_TYPES.has(file.mimetype) || !ALLOWED_EXTENSIONS.has(ext)) {
      cb(new Error('TIPO_NO_PERMITIDO'));
      return;
    }
    cb(null, true);
  },
});

// Uploader separado para tickets: acepta imagenes (jpg/png/webp) en vez de
// PDF, ya que un ticket de compra es una foto, no un documento oficial.
// Punto 370: el límite real y configurable (ajustesGlobales) se valida a
// mano dentro de cada handler (producto/foto de ticket/logo de ticket) —
// este `fileSize` es solo un techo de seguridad genérico para no
// desperdiciar memoria/ancho de banda con un archivo absurdamente grande
// antes de siquiera llegar a esa validación.
const uploadImagen = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: IMAGEN_MAX_MB_MAX * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!ALLOWED_IMAGE_MIME_TYPES.has(file.mimetype) || !ALLOWED_IMAGE_EXTENSIONS.has(ext)) {
      cb(new Error('TIPO_NO_PERMITIDO'));
      return;
    }
    cb(null, true);
  },
});

// Uploader para que el admin suba la factura ya generada de un ticket. Va
// comprimida en un ZIP porque un CFDI real siempre se entrega como el par
// PDF + XML, y un <input type="file"> normal no permite adjuntar dos
// archivos a la vez — así que se piden juntos dentro de un solo ZIP. El
// filtro aquí es de extensión/MIME declarados (rápido, buena UX); la
// verificación real de contenido (firma binaria) pasa después, dentro del
// handler — ver esZipValido en utils/validate.js.
const uploadFactura = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_SIZE_BYTES, files: 1 },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!ALLOWED_ZIP_MIME_TYPES.has(file.mimetype) || !ALLOWED_ZIP_EXTENSIONS.has(ext)) {
      cb(new Error('TIPO_NO_PERMITIDO'));
      return;
    }
    cb(null, true);
  },
});

// Uploader del comprobante de un gasto (módulo "Gastos"): acepta PDF (la
// factura sola) o ZIP (el par PDF + XML de un CFDI, mismo criterio que el
// comprobante de tickets). El filtro aquí es de extensión/MIME declarados
// (rápido, buena UX); la verificación real de contenido (firma binaria)
// pasa después, dentro del handler — ver POST
// /api/admin/gastos/:id/comprobante.
const uploadComprobante = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_SIZE_BYTES, files: 1 },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!ALLOWED_COMPROBANTE_MIME_TYPES.has(file.mimetype) || !ALLOWED_COMPROBANTE_EXTENSIONS.has(ext)) {
      cb(new Error('TIPO_NO_PERMITIDO'));
      return;
    }
    cb(null, true);
  },
});

// Uploader del archivo de importación masiva de Inventarios (§34): CSV o
// XLSX. El límite de tamaño real es inv_import_max_mb (configurable por
// tenant, default 5) — se valida DENTRO del handler porque multer necesita
// un límite fijo en bytes antes de conocer la config del tenant; aquí se
// usa el máximo global del backend como techo duro, y el límite real más
// chico se aplica después de leer el archivo completo.
const uploadImportacion = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_SIZE_BYTES, files: 1 },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!ALLOWED_IMPORTACION_MIME_TYPES.has(file.mimetype) || !ALLOWED_IMPORTACION_EXTENSIONS.has(ext)) {
      cb(new Error('TIPO_NO_PERMITIDO'));
      return;
    }
    cb(null, true);
  },
});

function extensionForMime(mime) {
  return mime === 'application/pdf' ? '.pdf' : '';
}

// Envuelve un handler async para mandar cualquier error no controlado a una
// respuesta 500 en vez de dejarlo como una promesa rechazada sin atender
// (Express 4 no hace esto automaticamente para handlers async).
function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch((err) => {
      console.error('Error no controlado en la ruta:', err);
      if (!res.headersSent) {
        res.status(500).json({ error: 'Ocurrio un error interno. Intenta de nuevo.' });
      }
    });
  };
}

// Segmento 7 (seguridad multi-tenant): sin caché en respuestas de API.
// El diseño actual ya es seguro por construcción (el slug vive en la URL,
// /<slug>/api/..., así que un cache por URL nunca mezcla tenants) — esto
// es defensa en profundidad para el día que se agregue un CDN/proxy
// compartido delante de nginx.
// Swagger — UI y JSON (punto 137). No requiere auth para listar, probar sí pide credenciales según ruta.
// CSP para Swagger UI: sus <script> son src= externos servidos por el
// mismo origen (swagger-ui-bundle.js/standalone-preset.js/init.js), así
// que script-src 'self' ya los permite sin 'unsafe-inline'. El único
// new Function() del bundle es un fallback de globalThis para navegadores
// viejos (inalcanzable en la práctica) — no hace falta 'unsafe-eval'.
// style-src SÍ necesita 'unsafe-inline': el HTML de swagger-ui-express trae
// bloques <style> literales.
// Hallazgo M-17 (sonar.html): el spec/UI son públicos sin auth (el
// "probar" de cada ruta sigue pidiendo credenciales reales, pero LISTAR
// el spec completo ya es reconocimiento gratis de toda la superficie de
// la API). Hallazgo m-01 (sonar_1.1.html, Fase D, punto 410): DOCS_ENABLED
// era opt-out — decisión del usuario, 2026-10-21, invertir a opt-in: por
// defecto APAGADO, solo se enciende con DOCS_ENABLED=true explícito. El
// docker-compose de desarrollo local lo fija a "true" para no perder la
// conveniencia de dev; el de producción nunca lo define, así que queda
// cerrado salvo que alguien lo encienda a propósito. Mismo 404 "la ruta
// no existe" que ya usa requiereFeature() para el resto del sitio, nunca
// 403 (no delatar que el spec existe apagado).
function docsHabilitados() {
  return process.env.DOCS_ENABLED === 'true';
}
app.use('/api/docs', (req, res, next) => {
  if (!docsHabilitados()) return res.status(404).json({ error: 'Ruta no encontrada.' });
  res.setHeader('Content-Security-Policy', "default-src 'self' https: data: blob:; script-src 'self' https:; style-src 'self' https: 'unsafe-inline'; img-src 'self' data: https:; font-src 'self' https: data:");
  next();
});
app.use('/api/swagger', (req, res, next) => {
  if (!docsHabilitados()) return res.status(404).json({ error: 'Ruta no encontrada.' });
  res.setHeader('Content-Security-Policy', "default-src 'self' https: data: blob:; script-src 'self' https:; style-src 'self' https: 'unsafe-inline'; img-src 'self' data: https:; font-src 'self' https: data:");
  next();
});
app.get('/api/docs.json', (req, res) => {
  if (!docsHabilitados()) return res.status(404).json({ error: 'Ruta no encontrada.' });
  res.json(swaggerSpec);
});
app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec, { explorer: true }));
// Alias legacy /api/swagger → /api/docs
app.use('/api/swagger', swaggerUi.serve, swaggerUi.setup(swaggerSpec, { explorer: true }));

app.use('/api', (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

// Hallazgo M-03 (sonar.html, 2026-10-14): /api/admin se autentica con
// Basic Auth, que el navegador reenvía automáticamente a CUALQUIER
// request hacia este mismo origen/realm — incluida una disparada por un
// <form>/fetch de un sitio ajeno mientras la víctima tiene sesión admin
// cacheada (CSRF clásico; el portal de cliente NO tiene este problema,
// su cookie ya usa SameSite=lax). CORS (`ALLOWED_ORIGIN`, arriba) NO
// protege esto: solo evita que el navegador ATACANTE pueda LEER la
// respuesta — la mutación ya se ejecutó en el servidor antes de que esa
// restricción aplique. Esta validación rechaza la request misma.
// Un navegador real SIEMPRE manda `Origin` en POST/PUT/PATCH/DELETE
// (mismo origen o no, desde hace varias versiones del fetch spec) — se
// compara contra `req.get('host')` (el host real que atendió la
// request, igual criterio que `detectarUrlPortal`/`hostPermitido` de
// C-03). `Sec-Fetch-Site` (Chromium/Firefox recientes, no falsificable
// por JS) es una segunda señal cuando está presente. Un cliente sin
// navegador (server-to-server con api_usuario/api_clave) nunca manda
// `Origin`, así que pasa sin tocar — esta regla es específica del
// vector "navegador con credenciales cacheadas", no amplía ni restringe
// el acceso de integraciones legítimas. Si `ALLOWED_ORIGIN` está
// configurado (cross-origin intencional, hoy deshabilitado por
// default), ese origen también se acepta explícitamente.
function requireOrigenPropio(req, res, next) {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return next();
  const secFetchSite = req.get('sec-fetch-site');
  if (secFetchSite === 'cross-site') {
    return res.status(403).json({ error: 'Origen no permitido.' });
  }
  const origin = req.get('origin');
  if (origin) {
    let origenHost = null;
    try {
      origenHost = new URL(origin).host;
    } catch (err) {
      origenHost = null;
    }
    const mismoOrigen = origenHost && origenHost === req.get('host');
    const origenPermitidoPorCors = ALLOWED_ORIGIN && origin === ALLOWED_ORIGIN;
    if (!mismoOrigen && !origenPermitidoPorCors) {
      return res.status(403).json({ error: 'Origen no permitido.' });
    }
  }
  next();
}

// Punto 546/547 (24 dic 2026, bug real encontrado en prueba de carga):
// adminCredencialesLimiter existe para frenar fuerza bruta de
// CONTRASEÑA — Basic Auth manda credenciales en cada petición, así que
// cualquiera de los ~60 endpoints sirve para probarlas, de ahí que esté
// montado sin restringir ruta (a propósito, ver el comentario original
// de arriba). Un request con Bearer (token de sesión YA emitido tras un
// login válido, sin contraseña en el header) nunca es un intento de
// adivinar una contraseña — aplicarle el mismo candado de "intentos
// fallidos" daña tráfico de negocio legítimo bajo concurrencia real: el
// contador de `skipSuccessfulRequests` se incrementa al LLEGAR cada
// petición y solo se decrementa si termina en éxito, así que con muchas
// peticiones Bearer simultáneas (varios cajeros cobrando a la vez en un
// mismo tenant) el techo de 50 se ve superado antes de que las primeras
// alcancen a decrementarlo, y rechaza ventas 100% legítimas con
// "Demasiados intentos fallidos" (confirmado real: 0% de error a 60
// simultáneas, 32% a 100, 57% a 150, 72% a 300 — la latencia de las que
// sí pasan nunca sube de ~1.7s, no es un problema de capacidad). Fix:
// Bearer se salta este limiter por completo (ya demostró una credencial
// válida al emitirse el token, y se re-valida en cada petición contra
// ADMIN_USERS/la BD de todos modos — ver requireAdminAuth); Basic Auth
// sigue exactamente igual de protegido en los ~60 endpoints, sin ningún
// cambio de comportamiento.
function saltarCredencialesLimiterSiBearer(req, res, next) {
  const header = req.headers.authorization || '';
  if (header.startsWith('Bearer ')) return next();
  return adminCredencialesLimiter(req, res, next);
}

app.use('/api/admin', requireOrigenPropio);
app.use('/api/admin', saltarCredencialesLimiterSiBearer);

// Segmento 7 (seguridad multi-tenant): auditoría de uso de las rutas
// admin — quién (actor + mecanismo: admin_users/fallback_admin/perfil_bd),
// cuándo, sobre qué tenant, qué acción, con qué resultado. Solo mutaciones
// (POST/PUT/DELETE) más siempre /login — auditar cada GET de las ~45
// rutas de lectura generaría ruido sin valor de seguridad proporcional.
// `res.on('finish', ...)` se registra ANTES de que la ruta corra, pero se
// dispara DESPUÉS de que toda la cadena (incluyendo requireAdminAuth, que
// pone req.adminUser/req.adminMecanismo) haya terminado — así que para
// entonces esos campos ya están poblados si la autenticación llegó a
// resolverse. Fire-and-forget: un fallo al auditar nunca debe tumbar la
// respuesta real que ya se mandó.
app.use('/api/admin', (req, res, next) => {
  res.on('finish', () => {
    if (req.method === 'GET' && req.path !== '/login') return;
    if (!req.adminUser) return;
    registrarAccesoAdmin({
      actor: req.adminUser,
      mecanismo: req.adminMecanismo,
      perfil: req.adminPerfil,
      tenantSlug: req.tenant ? req.tenant.slug : null,
      metodo: req.method,
      ruta: req.path,
      estatus: res.statusCode,
      ip: req.ip,
    }).catch((err) => console.error('No se pudo auditar el acceso admin:', err.message));
  });
  next();
});

// Compara el secreto interno (X-Internal-Secret) mandado por el
// contenedor "control" contra INTERNAL_CACHE_SECRET en tiempo constante.
// Sin esto, `!==` sobre strings compara caracter a caracter y termina en
// cuanto encuentra la primera diferencia — una diferencia de tiempo
// medible en teoría (más pronunciada mientras más largo el secreto
// correcto) que un atacante en la misma red podría explotar para
// adivinar el secreto byte a byte, igual que ya se evita en
// requireAdminAuth (ver utils/auth.js:timingSafeEqualStrings). Nunca
// deja pasar si el secreto no está configurado o si las longitudes no
// coinciden (crypto.timingSafeEqual exige buffers del mismo tamaño).
function secretoInternoValido(req) {
  const secretoEsperado = process.env.INTERNAL_CACHE_SECRET;
  const recibido = req.get('X-Internal-Secret') || '';
  if (!secretoEsperado) return false;
  const bufEsperado = Buffer.from(secretoEsperado);
  const bufRecibido = Buffer.from(recibido);
  if (bufEsperado.length !== bufRecibido.length) {
    // Compara igual contra si mismo para mantener un tiempo constante,
    // evitando filtrar la longitud esperada mediante temporizacion.
    crypto.timingSafeEqual(bufEsperado, bufEsperado);
    return false;
  }
  return crypto.timingSafeEqual(bufEsperado, bufRecibido);
}

// Segmento 9b: endpoint interno para que el servicio "control" (contenedor
// propio, ver PROJECT_STATE.md) pueda invalidar la caché de resolución de
// tenant de ESTE proceso después de suspender/reactivar/dar de baja un
// tenant — antes (cuando /control vivía en este mismo proceso) bastaba
// llamar invalidarCacheTenant() directamente; ahora son dos contenedores
// distintos, así que esta llamada HTTP es el reemplazo. NO se expone por
// nginx (no hay ningún location que la proxee desde afuera) — solo
// alcanzable en la red interna de Docker, o por la URL que defina
// BACKEND_INTERNAL_URL en el contenedor "control" si éste corre en un
// servidor aparte. Protegido por un secreto compartido (mismo valor en
// ambos contenedores) en vez de dejarlo abierto a cualquiera que lo
// encuentre.
app.post('/internal/cache-tenant/invalidar', (req, res) => {
  if (!secretoInternoValido(req)) {
    return res.status(403).json({ error: 'No autorizado.' });
  }
  invalidarCacheTenant((req.body && req.body.slug) || null);
  res.json({ ok: true });
});

// Punto 247 — recarga en caliente de ADMIN_USERS sin reiniciar el contenedor.
// Control escribe ADMIN_USERS en el .env del host y avisa a este proceso
// para que recargue su Map en memoria (evita el reinicio y mantiene la
// propiedad de "si falla la UI, el .env sigue siendo la fuente de verdad"
// en disco). Protegido con el mismo X-Internal-Secret que los demás
// /internal/*.
app.post('/internal/reload-admin-users', (req, res) => {
  if (!secretoInternoValido(req)) {
    return res.status(403).json({ error: 'No autorizado.' });
  }
  const nuevoValor = typeof req.body?.adminUsers === 'string' ? req.body.adminUsers : null;
  if (nuevoValor !== null) {
    recargarAdminUsers(nuevoValor);
  } else {
    recargarAdminUsers();
  }
  res.json({ ok: true });
});

// ---------- Logo de marca del tenant (segmento "marca") ----------
// El logo de la marca de cada empresa vive en MinIO (mismo bucket
// compartido, key "marca/<slug>/logo") y se referencia en
// control_tenants.tenants.marca_logo_url como ruta RELATIVA
// ("/api/marca-logo/<slug>") — el backend la convierte a absoluta con
// detectarUrlPortal(req) al armar los correos. El GET público sirve el
// archivo con cache largo (es un logo: va en correos, no es sensible).
// Punto 370: el límite real ya no es esta variable de entorno — viene de
// ajustesGlobales.obtenerImagenMaxMbCacheado() (tabla `ajustes_globales`,
// configurable desde /control). Se conserva el fallback de código con el
// mismo valor histórico (2) para cuando `control_tenants` es inalcanzable.

// Sube el logo de marca de un tenant. Solo el contenedor "control" lo usa
// (el administrador de control carga el logo y este servicio lo persiste
// en MinIO) — misma protección por secreto compartido que
// /internal/cache-tenant/invalidar, y NO se expone por nginx. El logo
// llega como base64 en el body (el contenedor control no tiene SDK S3 ni
// multer; ya depende de este endpoint interno para la caché). La key no
// lleva extensión: el Content-Type se guarda como metadata del objeto y
// el GET público lo devuelve tal cual.
app.post('/internal/marca-logo/:slug', asyncHandler(async (req, res) => {
  if (!secretoInternoValido(req)) {
    return res.status(403).json({ error: 'No autorizado.' });
  }

  const slug = String(req.params.slug || '').toLowerCase();
  const errorSlug = validarSlug(slug);
  if (errorSlug) {
    return res.status(400).json({ error: 'Slug inválido.' });
  }

  const body = req.body || {};
  const base64 = typeof body.base64 === 'string' ? body.base64 : '';
  if (!base64) {
    return res.status(400).json({ error: 'Falta el contenido del logo (base64).' });
  }

  let buffer;
  try {
    buffer = Buffer.from(base64, 'base64');
  } catch (err) {
    return res.status(400).json({ error: 'El contenido del logo no es un base64 válido.' });
  }
  if (buffer.length === 0) {
    return res.status(400).json({ error: 'El logo está vacío.' });
  }
  const imagenMaxMb = await obtenerImagenMaxMbCacheado();
  if (buffer.length > imagenMaxMb * 1024 * 1024) {
    return res.status(413).json({ error: `El logo excede el tamaño máximo permitido de ${imagenMaxMb} MB.` });
  }

  // Se valida el contenido real (firma binaria), no solo el MIME que manda
  // el cliente — mismo criterio que las imágenes de tickets.
  const mimeReal = detectRealImageMimeType(buffer);
  if (!mimeReal) {
    return res.status(400).json({ error: 'El archivo no es una imagen válida (JPG, PNG o WEBP).' });
  }

  try {
    await storage.guardarArchivo('marca', slug, 'logo', buffer, mimeReal);
    res.json({ ok: true, url: `/api/marca-logo/${slug}` });
  } catch (err) {
    console.error(`Error guardando el logo de marca del tenant "${slug}":`, err);
    res.status(500).json({ error: 'No se pudo guardar el logo.' });
  }
}));

// Borra el logo de marca de un tenant de MinIO. Lo usa el contenedor
// "control" cuando el administrador quita el logo (misma protección por
// secreto que el POST de arriba). La fila de control la actualiza el
// propio control; aquí solo se elimina el archivo.
app.delete('/internal/marca-logo/:slug', (req, res) => {
  if (!secretoInternoValido(req)) {
    return res.status(403).json({ error: 'No autorizado.' });
  }

  const slug = String(req.params.slug || '').toLowerCase();
  const errorSlug = validarSlug(slug);
  if (errorSlug) {
    return res.status(400).json({ error: 'Slug inválido.' });
  }

  storage
    .eliminarArchivo('marca', slug, 'logo')
    .then(() => res.json({ ok: true }))
    .catch((err) => {
      console.error(`Error borrando el logo de marca del tenant "${slug}":`, err);
      res.status(500).json({ error: 'No se pudo borrar el logo.' });
    });
});

// ---------- "Solicitar factura" (punto 469+, gestión real en /control) ----------
// Primera llamada control->backend que mueve BYTES de archivo (no solo
// datos) — mismo mecanismo de siempre (secreto compartido), pero
// backend sigue siendo el ÚNICO que toca Garage: Control nunca tiene
// credenciales de storage propias, solo orquesta el ciclo de vida de la
// solicitud (ver control/utils/facturacionGestion.js) y reenvía bytes a
// través de estos 2 endpoints.
const FACTURA_ZIP_MAX_MB = 20;

app.post('/internal/facturacion/csf-descargar/:slug', asyncHandler(async (req, res) => {
  if (!secretoInternoValido(req)) return res.status(403).json({ error: 'No autorizado.' });
  const slug = String(req.params.slug || '').toLowerCase();
  if (validarSlug(slug)) return res.status(400).json({ error: 'Slug inválido.' });
  const existe = await storage.existeArchivo(slug, 'csf-fiscal', 'constancia.pdf');
  if (!existe) return res.status(404).json({ error: 'Este tenant todavía no ha subido su CSF.' });
  const { stream, contentType } = await storage.obtenerArchivo(slug, 'csf-fiscal', 'constancia.pdf');
  const partes = [];
  for await (const parte of stream) partes.push(parte);
  res.json({ ok: true, base64: Buffer.concat(partes).toString('base64'), contentType });
}));

app.post('/internal/facturacion/zip-subir/:slug', asyncHandler(async (req, res) => {
  if (!secretoInternoValido(req)) return res.status(403).json({ error: 'No autorizado.' });
  const slug = String(req.params.slug || '').toLowerCase();
  if (validarSlug(slug)) return res.status(400).json({ error: 'Slug inválido.' });
  const { invoiceId, zipBase64 } = req.body || {};
  if (!invoiceId || !/^[A-Za-z0-9_-]+$/.test(invoiceId)) return res.status(400).json({ error: 'invoiceId inválido.' });
  if (!zipBase64) return res.status(400).json({ error: 'Falta el contenido del ZIP (base64).' });
  let buffer;
  try {
    buffer = Buffer.from(zipBase64, 'base64');
  } catch (err) {
    return res.status(400).json({ error: 'El contenido del ZIP no es un base64 válido.' });
  }
  if (buffer.length === 0) return res.status(400).json({ error: 'El ZIP está vacío.' });
  if (buffer.length > FACTURA_ZIP_MAX_MB * 1024 * 1024) {
    return res.status(413).json({ error: `El ZIP excede el tamaño máximo permitido de ${FACTURA_ZIP_MAX_MB} MB.` });
  }
  await storage.guardarArchivo(slug, 'facturas-clarvo', `${invoiceId}.zip`, buffer, 'application/zip');
  res.json({ ok: true });
}));

// Borra el ZIP real de Garage — usado por la retención de 30 días y por
// el borrado manual de /control (ver control/utils/facturacionGestion.js:
// eliminarSolicitud/purgarSolicitudesListasVencidas). Idempotente: un ZIP
// que ya no existe (doble purga, reintento) no es error.
app.post('/internal/facturacion/zip-eliminar/:slug', asyncHandler(async (req, res) => {
  if (!secretoInternoValido(req)) return res.status(403).json({ error: 'No autorizado.' });
  const slug = String(req.params.slug || '').toLowerCase();
  if (validarSlug(slug)) return res.status(400).json({ error: 'Slug inválido.' });
  const { invoiceId } = req.body || {};
  if (!invoiceId || !/^[A-Za-z0-9_-]+$/.test(invoiceId)) return res.status(400).json({ error: 'invoiceId inválido.' });
  await storage.eliminarArchivo(slug, 'facturas-clarvo', `${invoiceId}.zip`);
  res.json({ ok: true });
}));

// ---------- Favicon del tenant (segmento "Look & Feel") ----------
// Mismo patrón que el logo de marca: la imagen vive en MinIO (key
// "marca/<slug>/favicon") y se referencia en el tema como ruta relativa
// ("/api/favicon/<slug>"). Solo el contenedor "control" sube/borra (por
// endpoint interno con secreto compartido); el GET público sirve el
// archivo con cache largo. Se aceptan los mismos formatos que el logo
// (JPG/PNG/WEBP), validados por firma binaria.

// Sube el favicon de un tenant.
app.post('/internal/favicon/:slug', asyncHandler(async (req, res) => {
  if (!secretoInternoValido(req)) {
    return res.status(403).json({ error: 'No autorizado.' });
  }

  const slug = String(req.params.slug || '').toLowerCase();
  const errorSlug = validarSlug(slug);
  if (errorSlug) {
    return res.status(400).json({ error: 'Slug inválido.' });
  }

  const body = req.body || {};
  const base64 = typeof body.base64 === 'string' ? body.base64 : '';
  if (!base64) {
    return res.status(400).json({ error: 'Falta el contenido del favicon (base64).' });
  }

  let buffer;
  try {
    buffer = Buffer.from(base64, 'base64');
  } catch (err) {
    return res.status(400).json({ error: 'El contenido del favicon no es un base64 válido.' });
  }
  if (buffer.length === 0) {
    return res.status(400).json({ error: 'El favicon está vacío.' });
  }
  const imagenMaxMb = await obtenerImagenMaxMbCacheado();
  if (buffer.length > imagenMaxMb * 1024 * 1024) {
    return res.status(413).json({ error: `El favicon excede el tamaño máximo permitido de ${imagenMaxMb} MB.` });
  }

  const mimeReal = detectRealImageMimeType(buffer);
  if (!mimeReal) {
    return res.status(400).json({ error: 'El archivo no es una imagen válida (JPG, PNG o WEBP).' });
  }

  try {
    await storage.guardarArchivo('marca', slug, 'favicon', buffer, mimeReal);
    res.json({ ok: true, url: `/api/favicon/${slug}` });
  } catch (err) {
    console.error(`Error guardando el favicon del tenant "${slug}":`, err);
    res.status(500).json({ error: 'No se pudo guardar el favicon.' });
  }
}));

// Borra el favicon de un tenant de MinIO.
app.delete('/internal/favicon/:slug', (req, res) => {
  if (!secretoInternoValido(req)) {
    return res.status(403).json({ error: 'No autorizado.' });
  }

  const slug = String(req.params.slug || '').toLowerCase();
  const errorSlug = validarSlug(slug);
  if (errorSlug) {
    return res.status(400).json({ error: 'Slug inválido.' });
  }

  storage
    .eliminarArchivo('marca', slug, 'favicon')
    .then(() => res.json({ ok: true }))
    .catch((err) => {
      console.error(`Error borrando el favicon del tenant "${slug}":`, err);
      res.status(500).json({ error: 'No se pudo borrar el favicon.' });
    });
});

// Renombra el slug de un tenant: migra TODOS sus archivos en MinIO (los
// del prefijo "<slug>/" — constancias, tickets, facturas — y el logo de
// marca "marca/<slug>/logo") al slug nuevo, verificando que la copia no
// perdió objetos antes de borrar los viejos. Lo usa el contenedor
// "control" cuando el operador cambia el slug desde /control (segmento
// "edición", ver PROJECT_STATE.md punto 104). Misma protección por
// secreto compartido que los demás /internal/*, y NO se expone por nginx.
//
// nginx NO necesita tocarse ni recargarse para el slug nuevo: sus rutas
// de tenant son dinámicas por regex (segmento 4), así que cualquier slug
// válido empieza a funcionar en cuanto el backend resuelve al tenant por
// el nuevo valor (control invalida la caché de resolución después).
app.post('/internal/renombrar-slug', async (req, res) => {
  if (!secretoInternoValido(req)) {
    return res.status(403).json({ error: 'No autorizado.' });
  }

  const body = req.body || {};
  const slugAnterior = String(body.slugAnterior || '').toLowerCase();
  const slugNuevo = String(body.slugNuevo || '').toLowerCase();
  const errorAnterior = validarSlug(slugAnterior);
  if (errorAnterior) {
    return res.status(400).json({ error: 'Slug anterior inválido.' });
  }
  const errorNuevo = validarSlug(slugNuevo);
  if (errorNuevo) {
    return res.status(400).json({ error: 'Slug nuevo inválido.' });
  }
  if (slugAnterior === slugNuevo) {
    return res.status(400).json({ error: 'Los slugs son el mismo.' });
  }

  try {
    // 1. Copiar el prefijo de archivos del tenant (verificado por conteo:
    //    si el destino no tiene tantos objetos como el origen, abortar sin
    //    borrar nada).
    const esperados = await storage.contarObjetosPrefijo(slugAnterior);
    const copiados = await storage.copiarPrefijo(slugAnterior, slugNuevo);
    if (esperados !== copiados) {
      return res.status(502).json({
        error: `La migración de archivos quedó incompleta (${copiados}/${esperados} objetos copiados). No se borró nada.`,
      });
    }

    // 2. Mover el logo de marca y el favicon si el tenant tiene alguno.
    let logoMovido = false;
    if (await storage.existeArchivo('marca', slugAnterior, 'logo')) {
      await storage.copiarArchivo('marca', slugAnterior, 'logo', 'marca', slugNuevo, 'logo');
      logoMovido = true;
    }
    let faviconMovido = false;
    if (await storage.existeArchivo('marca', slugAnterior, 'favicon')) {
      await storage.copiarArchivo('marca', slugAnterior, 'favicon', 'marca', slugNuevo, 'favicon');
      faviconMovido = true;
    }

    // 3. Solo hasta aquí se borra lo viejo.
    const borrados = await storage.eliminarPrefijo(slugAnterior);
    if (logoMovido) {
      await storage.eliminarArchivo('marca', slugAnterior, 'logo');
    }
    if (faviconMovido) {
      await storage.eliminarArchivo('marca', slugAnterior, 'favicon');
    }

    res.json({ ok: true, copiados, borrados, logoMovido, faviconMovido });
  } catch (err) {
    console.error(`Error migrando archivos del slug "${slugAnterior}" a "${slugNuevo}":`, err);
    res.status(502).json({ error: 'No se pudo migrar el almacenamiento del tenant al slug nuevo.' });
  }
});

// Completa el aprovisionamiento FÍSICO de un tenant que quedó en
// "provisioning" (intake capturado desde /control, segmento 9c) — crea su
// base de datos (`tenant_<slug>`) y le aplica el esquema completo. Usa las
// mismas credenciales DB_* de aplicación que este contenedor ya tiene
// montadas — NUNCA root (a diferencia de backend/scripts/
// provisionar-tenant.js, el CLI tradicional). Solo funciona porque el
// usuario de aplicación ya tiene un GRANT amplio tipo comodín sobre
// `tenant_%` (otorgado una sola vez, con root, la primera vez que se
// corrió ese CLI — ver asegurarControlYPrivilegios en
// backend/scripts/lib/controlDb.js) — si ese privilegio faltara, esto
// falla con un error de permisos real de MySQL, degradando al camino de
// siempre (correr el CLI a mano). Deliberadamente NO toca
// control_tenants.tenants.estado — eso lo hace /control (con su propia
// credencial control_app) justo después de que este endpoint responde
// 200, mismo reparto de responsabilidades que /internal/renombrar-slug.
app.post('/internal/activar-tenant/:slug', async (req, res) => {
  if (!secretoInternoValido(req)) {
    return res.status(403).json({ error: 'No autorizado.' });
  }

  const slug = String(req.params.slug || '').toLowerCase();
  const errorSlug = validarSlug(slug);
  if (errorSlug) {
    return res.status(400).json({ error: 'Slug inválido.' });
  }

  const dbName = nombreDbTenant(slug);
  try {
    await crearBaseDeDatosTenant(dbName);
    const poolTenant = obtenerPoolTenant({
      slug,
      host: process.env.DB_HOST || 'mysql',
      port: Number(process.env.DB_PORT || 3306),
      user: process.env.DB_USER || 'app',
      password: process.env.DB_PASSWORD || '',
      database: dbName,
    });
    await ensureSchema(poolTenant);
    // Punto en curso (bug real reportado): `ensureSchema()` solo crea la
    // tabla `catalogo_clave_prod_serv` VACÍA — sin esto, la búsqueda de
    // "Clave SAT" en Configuraciones fiscales no encontraba nada hasta que
    // un admin entraba a mano y le daba "Actualizar". Primero el catálogo
    // de 10 ejemplos (síncrono, rápido, sin red, mismo criterio que ya usa
    // sembrarCatalogoClaveProdServSiVacio() al arrancar el backend) para
    // que la búsqueda nunca esté vacía ni un segundo; luego, en segundo
    // plano (nunca bloquea la activación ni la hace fallar si el origen
    // externo no responde), el catálogo real completo (~52,500 claves,
    // CLAVE_PROD_SERV_SYNC_URL ya configurada) lo reemplaza solo.
    await ejecutarComoTenant(poolTenant, sembrarCatalogoClaveProdServSiVacio);
    ejecutarComoTenant(poolTenant, sincronizarClaveProdServDesdeOrigen).catch((err) => {
      console.error(
        `No se pudo sincronizar el catálogo real de Clave SAT para el tenant "${slug}" recién activado (se queda con el catálogo de ejemplo mientras tanto):`,
        err.message
      );
    });
    res.json({ ok: true, dbName });
  } catch (err) {
    console.error(`Error activando (aprovisionamiento físico de) el tenant "${slug}":`, err);
    res.status(502).json({
      error: 'No se pudo crear la base de datos del tenant. Revisa que el usuario de aplicación tenga privilegios sobre "tenant_%" (ver backend/scripts/provisionar-tenant.js) o complétalo con el CLI.',
    });
  }
});

// Onboarding público, Segmento B (13 oct 2026): crea el PRIMER usuario
// administrador de un tenant recién aprovisionado — llamado por control/
// justo después de /internal/activar-tenant/:slug, nunca antes (la tabla
// `usuarios` de ese tenant no existe hasta entonces). Mismo criterio de
// confianza que esa ruta: solo X-Internal-Secret, sin requireAdminAuth —
// no hay ningún admin todavía que autenticar, es justo lo que esta ruta
// crea. La contraseña llega YA hasheada (formato salt:hash scrypt,
// idéntico a hashPassword() de este archivo) — control/ nunca ve ni
// reenvía la contraseña en texto plano, la hashea ella misma al
// capturarla en el wizard. Idempotente: si el tenant ya tiene un
// administrador (reintento de control/ tras un timeout de red), no
// duplica la cuenta.
const FORMATO_HASH_SCRYPT = /^[0-9a-f]+:[0-9a-f]+$/;

app.post('/internal/crear-admin-inicial/:slug', async (req, res) => {
  if (!secretoInternoValido(req)) {
    return res.status(403).json({ error: 'No autorizado.' });
  }

  const slug = String(req.params.slug || '').toLowerCase();
  const errorSlug = validarSlug(slug);
  if (errorSlug) {
    return res.status(400).json({ error: 'Slug inválido.' });
  }

  const body = req.body || {};
  const email = sanitizeText(body.email, 200).toLowerCase();
  const passwordHash = typeof body.passwordHash === 'string' ? body.passwordHash : '';
  const nombreUsuario = sanitizeText(body.nombreUsuario, 50).toUpperCase();
  // Punto en curso (nombre real + evidencia de T&C): nunca se pedía el
  // nombre de la persona al crear la cuenta raíz — usuarios.nombre
  // quedaba NULL para siempre. El wizard de clarvo-Site ya lo exige
  // (3+ caracteres) antes de dejar continuar, PERO esto nunca se
  // rechaza con 400 aquí: un borrador OXXO/SPEI creado ANTES de este
  // despliegue (ficha vigente hasta 3 días) no tiene admin_nombre, y su
  // conversión real llega después, disparada por el webhook de Stripe
  // — rechazarla rompería un pago real ya cobrado. Si no llega nombre
  // válido, usuarios.nombre se queda NULL (igual que siempre) y el gate
  // de Términos y Condiciones lo pide después (cierre retroactivo, ver
  // ese mecanismo) — nunca bloquea el aprovisionamiento.
  const nombre = sanitizeTextoLibre(body.nombre, 200);
  const portalHabilitado = body.portalHabilitado !== false;

  if (!email || !isValidEmail(email)) {
    return res.status(400).json({ error: 'Correo de administrador inválido.' });
  }
  if (!FORMATO_HASH_SCRYPT.test(passwordHash)) {
    return res.status(400).json({ error: 'Formato de contraseña inválido.' });
  }
  if (!nombreUsuario || !/^[A-Z0-9._-]+$/.test(nombreUsuario)) {
    return res.status(400).json({ error: 'Nombre de usuario inválido.' });
  }

  const dbName = nombreDbTenant(slug);
  const poolTenant = obtenerPoolTenant({
    slug,
    host: process.env.DB_HOST || 'mysql',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'app',
    password: process.env.DB_PASSWORD || '',
    database: dbName,
  });

  try {
    const [existentes] = await poolTenant.query(
      "SELECT id FROM usuarios WHERE perfil = 'administrador' LIMIT 1"
    );
    if (existentes.length > 0) {
      return res.json({ ok: true, yaExistia: true });
    }

    const ahora = new Date();
    // Este INSERT solo corre cuando el tenant todavía no tiene NINGÚN
    // administrador (ver el check de "existentes" arriba) — por eso es
    // seguro marcar es_cuenta_raiz=1 incondicionalmente aquí: es siempre
    // la primera cuenta admin del tenant. Antes de esto, un tenant nuevo
    // se quedaba sin nadie viendo "Datos de pago" en Mi Cuenta hasta que
    // alguien lo marcara a mano desde /admin → Usuarios.
    await poolTenant.query(
      `INSERT INTO usuarios (rfc, telefono, email, password_hash, debe_cambiar_password, perfil, es_cuenta_raiz, nombre, creado_en, actualizado_en)
       VALUES (?, '', ?, ?, 0, 'administrador', 1, ?, ?, ?)`,
      [nombreUsuario, email, passwordHash, nombre || null, ahora, ahora]
    );

    const urlBase = (process.env.PUBLIC_APP_BASE_URL || 'https://clarvo.mx').replace(/\/$/, '');
    // El link de portal solo se incluye si el plan del tenant lo trae —
    // mostrar/enviar un acceso a una superficie que su plan no incluye
    // sería engañoso (punto Stripe: "cobrar primero", correo de
    // activación tras confirmar el pago).
    // Homologado al diseño del ticket de venta (auditoría de correos de
    // salida, punto en curso): antes salía en texto plano sin logo ni
    // marca — primera impresión real del cliente tras pagar. Sin tenant
    // todavía en sesión (es el PRIMER correo que recibe), se usa el logo
    // genérico de CLARVO — nunca Look & Feel propio, ese se resuelve
    // hasta que el tenant tenga sesión admin real.
    const enlacePanelBienvenida = `${urlBase}/${slug}/admin`;
    const enlacePortalBienvenida = portalHabilitado ? `${urlBase}/${slug}/login` : null;
    const correoBienvenida = construirCorreoBase({
      marca: MARCA_DEFECTO,
      eyebrow: 'Bienvenido',
      titulo: 'Tu cuenta de Clarvo ya está lista',
      filas: [{ etiqueta: 'Usuario', valor: escapeHtmlCorreo(nombreUsuario) }],
      parrafos: [
        'Tu cuenta de Clarvo ya está activa. Entra con la contraseña que elegiste al darte de alta.',
        ...(enlacePortalBienvenida ? [`Portal para tus clientes: ${enlacePortalBienvenida}`] : []),
      ],
      cta: { href: enlacePanelBienvenida, texto: 'Entrar al Panel de administración' },
    });
    enviarCorreo({
      destinatario: email,
      asunto: 'Tu cuenta de Clarvo ya está lista',
      cuerpo: correoBienvenida.texto,
      html: correoBienvenida.html,
      adjuntos: correoBienvenida.adjuntos,
    }).catch((err) => {
      // Fire-and-forget, mismo criterio que la invitación de
      // POST /api/admin/usuarios: la cuenta ya quedó creada aunque el
      // correo falle (SMTP del sitio base sin configurar, etc.).
      console.error(`No se pudo enviar el correo de bienvenida a ${email} (tenant ${slug}):`, err.message);
    });

    res.status(201).json({ ok: true });
  } catch (err) {
    console.error(`Error creando el administrador inicial del tenant "${slug}":`, err);
    res.status(502).json({ error: 'No se pudo crear el usuario administrador.' });
  }
});

// Punto 347 (gobierno de funcionalidades): suma los bytes reales en MinIO
// bajo el prefijo de un tenant — /control no tiene acceso directo a MinIO
// (las credenciales solo están montadas aquí), así que delega el cálculo
// y escribe el resultado en su propia fila de control_tenants con su
// propia credencial, mismo patrón que activar-tenant/eliminar-tenant de
// arriba. Nunca se llama en el camino de una request normal — solo desde
// el botón "Recalcular" de /control, bajo demanda del operador.
// Punto en curso (recordatorios de activación): correo genérico del
// SITIO BASE — control/ no tiene SMTP propio para esto, reusa la misma
// configuración/transportador que ya usa el resto de correos sin tenant
// (ver backend/utils/email.js). Sin tenant de por medio (el prospecto
// aún no tiene uno), así que no hay AsyncLocalStorage que resolver aquí.
// Punto en curso ("factura lista"/"cobro" al tenant, campana+correo con
// link real a Mi Cuenta → Facturación de Clarvo): además de la forma
// original (cuerpo/html crudos), acepta una forma ESTRUCTURADA
// (eyebrow/titulo/parrafos/cta) para que control/ (que nunca arma HTML
// de correo por sí mismo, ver notificarBackend.js) obtenga el mismo
// cascarón de marca CLARVO que ya usan los correos del tenant — vía
// construirCorreoBase(), SIN colorPrimario/colorAccent (caen a su
// default #03285B/#05DBF2, la marca de CLARVO, nunca la del tenant,
// correcto aquí porque este correo es Clarvo→administrador del tenant,
// no tenant→su cliente) y marca:'ADDV' para que logoTicketHtml() incruste
// el logo real de CLARVO en vez de una caja de texto. La forma original
// sigue intacta para el resto de llamadores (sin cambios de contrato).
app.post('/internal/enviar-correo-base', async (req, res) => {
  if (!secretoInternoValido(req)) {
    return res.status(403).json({ error: 'No autorizado.' });
  }
  const { destinatario, asunto, cuerpo, html, eyebrow, titulo, parrafos, cta } = req.body || {};
  if (!destinatario || !isValidEmail(destinatario) || !asunto) {
    return res.status(400).json({ error: 'destinatario y asunto son obligatorios.' });
  }
  if (!cuerpo && !titulo) {
    return res.status(400).json({ error: 'Falta "cuerpo" o, en su forma estructurada, "titulo".' });
  }
  try {
    if (titulo) {
      const correo = construirCorreoBase({
        marca: MARCA_DEFECTO,
        eyebrow,
        titulo,
        parrafos: Array.isArray(parrafos) ? parrafos : [],
        cta,
      });
      await enviarCorreo({ destinatario, asunto, cuerpo: correo.texto, html: correo.html, adjuntos: correo.adjuntos });
    } else {
      await enviarCorreo({ destinatario, asunto, cuerpo, ...(html ? { html } : {}) });
    }
    res.json({ ok: true });
  } catch (err) {
    console.error(`No se pudo enviar el correo base a ${destinatario}:`, err.message);
    res.status(502).json({ error: 'No se pudo enviar el correo.' });
  }
});

app.post('/internal/disco-uso/:slug', async (req, res) => {
  if (!secretoInternoValido(req)) {
    return res.status(403).json({ error: 'No autorizado.' });
  }

  const slug = String(req.params.slug || '').toLowerCase();
  const errorSlug = validarSlug(slug);
  if (errorSlug) {
    return res.status(400).json({ error: 'Slug inválido.' });
  }

  try {
    const bytes = await storage.calcularBytesPrefijo(slug);
    res.json({ ok: true, bytes });
  } catch (err) {
    console.error(`Error calculando el uso de disco del tenant "${slug}":`, err);
    res.status(502).json({ error: 'No se pudo calcular el uso de disco en el almacenamiento.' });
  }
});

// Punto 349-350-351 (regla 9, ver stitch/gobierno-funcionalidades/
// NOTAS.md): al bajar el máximo de usuarios de un plan ya asignado (o
// reasignar un tenant a un plan con límite menor), la BD del tenant es
// quien tiene los datos reales de usuarios/perfiles — /control no tiene
// credenciales para ninguna tenant_* (angosto a propósito), así que
// delega aquí, mismo patrón que activar-tenant/disco-uso de arriba.
//
// Nunca suspende administradores — solo fiscal/ventas/inventario, los
// más recién creados primero (decisión explícita del usuario: se
// conserva activa la base original de cuentas de la empresa). Si el
// exceso es mayor a los candidatos disponibles (ej. más administradores
// solos que el límite), se suspende lo que se puede y se deja así — el
// límite puede seguir excedido, pero NUNCA se suspende un administrador
// por este mecanismo, sin excepción.
//
// `maxUsuarios` null/ausente = sin límite, no-op explícito (nunca
// suspende nada "por si acaso"). Idempotente: si ya está dentro del
// límite, responde `suspendidos: []` sin tocar ninguna fila.
app.post('/internal/aplicar-limite-usuarios/:slug', async (req, res) => {
  if (!secretoInternoValido(req)) {
    return res.status(403).json({ error: 'No autorizado.' });
  }

  const slug = String(req.params.slug || '').toLowerCase();
  const errorSlug = validarSlug(slug);
  if (errorSlug) {
    return res.status(400).json({ error: 'Slug inválido.' });
  }

  const maxUsuarios = req.body ? req.body.maxUsuarios : undefined;
  if (maxUsuarios === null || maxUsuarios === undefined) {
    return res.json({ ok: true, suspendidos: [] });
  }
  if (!Number.isInteger(maxUsuarios) || maxUsuarios < 1) {
    return res.status(400).json({ error: 'maxUsuarios inválido.' });
  }

  const dbName = nombreDbTenant(slug);
  const poolTenant = obtenerPoolTenant({
    slug,
    host: process.env.DB_HOST || 'mysql',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'app',
    password: process.env.DB_PASSWORD || '',
    database: dbName,
  });

  // Mismos 4 perfiles que cuentan para la cuota al CREAR un usuario (ver
  // PERFILES_CUOTA en POST/PUT /api/admin/usuarios) — "cliente" nunca
  // cuenta, ni aquí ni allá.
  const PERFILES_CUOTA = ['administrador', 'fiscal', 'ventas', 'inventario'];
  const PERFILES_SUSPENDIBLES = ['fiscal', 'ventas', 'inventario'];

  try {
    const [[{ total }]] = await poolTenant.query(
      `SELECT COUNT(*) AS total FROM usuarios WHERE activo = 1 AND perfil IN (${PERFILES_CUOTA.map(() => '?').join(',')})`,
      PERFILES_CUOTA
    );
    const exceso = total - maxUsuarios;
    if (exceso <= 0) {
      return res.json({ ok: true, suspendidos: [] });
    }

    const [candidatos] = await poolTenant.query(
      `SELECT id, rfc FROM usuarios
       WHERE activo = 1 AND perfil IN (${PERFILES_SUSPENDIBLES.map(() => '?').join(',')})
       ORDER BY creado_en DESC
       LIMIT ?`,
      [...PERFILES_SUSPENDIBLES, exceso]
    );

    if (candidatos.length > 0) {
      const ids = candidatos.map((u) => u.id);
      await poolTenant.query(
        `UPDATE usuarios SET activo = 0, suspendido_motivo = 'limite_usuarios_plan', actualizado_en = ?
         WHERE id IN (${ids.map(() => '?').join(',')})`,
        [new Date(), ...ids]
      );
    }

    res.json({ ok: true, suspendidos: candidatos.map((u) => ({ id: u.id, rfc: u.rfc })) });
  } catch (err) {
    console.error(`Error aplicando el límite de usuarios del tenant "${slug}":`, err);
    res.status(502).json({ error: 'No se pudo aplicar el nuevo límite de usuarios.' });
  }
});

// Punto 349-350-351 (regla 8 extendida, Fase 7): solo LECTURA, para que
// /control pueda avisar de forma PREVENTIVA (antes de guardar, no
// después) si bajar el plan/max_usuarios de una empresa específica va a
// disparar la suspensión automática de la regla 9 — mismo conteo que
// /internal/aplicar-limite-usuarios pero sin tocar ninguna fila.
app.get('/internal/uso-usuarios/:slug', async (req, res) => {
  if (!secretoInternoValido(req)) {
    return res.status(403).json({ error: 'No autorizado.' });
  }

  const slug = String(req.params.slug || '').toLowerCase();
  const errorSlug = validarSlug(slug);
  if (errorSlug) {
    return res.status(400).json({ error: 'Slug inválido.' });
  }

  const dbName = nombreDbTenant(slug);
  const poolTenant = obtenerPoolTenant({
    slug,
    host: process.env.DB_HOST || 'mysql',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'app',
    password: process.env.DB_PASSWORD || '',
    database: dbName,
  });

  const PERFILES_CUOTA = ['administrador', 'fiscal', 'ventas', 'inventario'];

  try {
    const [[{ total }]] = await poolTenant.query(
      `SELECT COUNT(*) AS total FROM usuarios WHERE activo = 1 AND perfil IN (${PERFILES_CUOTA.map(() => '?').join(',')})`,
      PERFILES_CUOTA
    );
    res.json({ ok: true, total });
  } catch (err) {
    console.error(`Error calculando el uso de usuarios del tenant "${slug}":`, err);
    res.status(502).json({ error: 'No se pudo calcular el uso de usuarios.' });
  }
});

// Punto en curso (reasignar raíz/maestra desde /control): solo lectura,
// las cuentas perfil "administrador" de un tenant — control_app no tiene
// acceso a ninguna base `tenant_*` (mismo motivo que uso-usuarios de
// arriba), así que /control delega aquí. Alcance mínimo a propósito
// (decisión del usuario): solo administradores, nada de editar/
// suspender/eliminar desde Control — eso sigue siendo exclusivo de
// /admin → Usuarios.
app.get('/internal/usuarios-admin/:slug', async (req, res) => {
  if (!secretoInternoValido(req)) {
    return res.status(403).json({ error: 'No autorizado.' });
  }

  const slug = String(req.params.slug || '').toLowerCase();
  const errorSlug = validarSlug(slug);
  if (errorSlug) {
    return res.status(400).json({ error: 'Slug inválido.' });
  }

  const dbName = nombreDbTenant(slug);
  const poolTenant = obtenerPoolTenant({
    slug,
    host: process.env.DB_HOST || 'mysql',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'app',
    password: process.env.DB_PASSWORD || '',
    database: dbName,
  });

  try {
    const [usuarios] = await poolTenant.query(
      `SELECT id, rfc, email, es_cuenta_raiz, creado_en FROM usuarios
       WHERE perfil = 'administrador'
       ORDER BY creado_en ASC, id ASC`
    );
    res.json({ ok: true, usuarios });
  } catch (err) {
    console.error(`Error listando administradores del tenant "${slug}":`, err);
    res.status(502).json({ error: 'No se pudo consultar los administradores del tenant.' });
  }
});

// Reasigna la cuenta raíz/maestra de un tenant desde /control — misma
// regla exclusiva que PUT /api/admin/usuarios/:id/raiz (se desmarca
// cualquier otra antes de marcar la nueva), pero con el id validado
// contra la base de ESTE tenant, nunca confiando en que /control ya lo
// hizo (mismo criterio de "nunca confía en lo que ya revisó control" que
// el resto de este archivo).
app.put('/internal/usuarios-admin/:slug/:id/raiz', async (req, res) => {
  if (!secretoInternoValido(req)) {
    return res.status(403).json({ error: 'No autorizado.' });
  }

  const slug = String(req.params.slug || '').toLowerCase();
  const errorSlug = validarSlug(slug);
  if (errorSlug) {
    return res.status(400).json({ error: 'Slug inválido.' });
  }
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    return res.status(400).json({ error: 'Identificador inválido.' });
  }

  const dbName = nombreDbTenant(slug);
  const poolTenant = obtenerPoolTenant({
    slug,
    host: process.env.DB_HOST || 'mysql',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'app',
    password: process.env.DB_PASSWORD || '',
    database: dbName,
  });

  try {
    const [filas] = await poolTenant.query('SELECT id, perfil FROM usuarios WHERE id = ?', [id]);
    const usuario = filas[0];
    if (!usuario) {
      return res.status(404).json({ error: 'Usuario no encontrado.' });
    }
    if (usuario.perfil !== 'administrador') {
      return res.status(400).json({ error: 'Solo una cuenta con perfil administrador puede ser la cuenta raíz/maestra.' });
    }

    await poolTenant.query('UPDATE usuarios SET es_cuenta_raiz = 0 WHERE es_cuenta_raiz = 1');
    await poolTenant.query('UPDATE usuarios SET es_cuenta_raiz = 1, actualizado_en = ? WHERE id = ?', [new Date(), id]);

    res.json({ ok: true, mensaje: 'Cuenta raíz/maestra actualizada correctamente.' });
  } catch (err) {
    console.error(`Error reasignando la cuenta raíz/maestra del tenant "${slug}":`, err);
    res.status(502).json({ error: 'No se pudo reasignar la cuenta raíz/maestra.' });
  }
});

// Elimina FÍSICAMENTE un tenant (punto 345, "papelera" en /control) — DROP
// DATABASE + purga de MinIO (prefijo del tenant + logo/favicon de marca
// si los tiene) + borra sus filas en control_tenants (tenants/
// tenant_eventos/api_credenciales). `control_app` no tiene privilegio
// DELETE en absoluto (angosto a propósito, ver
// control/scripts/ensureSchema.js) — ni para lo físico ni para estas 3
// tablas — así que /control delega TODO el borrado aquí de una sola
// llamada, con las credenciales de aplicación que este contenedor ya
// tiene montadas (`DB_*` para la base física, `obtenerPoolControl()`
// para las filas — backend sí tiene ALL PRIVILEGES en `control_tenants`
// desde el segmento 1, ver el comentario en adminAuditoria.js).
// `admin_auditoria` NUNCA se toca — se conserva a propósito como rastro
// histórico, a petición explícita del usuario.
//
// Verificación atómica PROPIA de "sigue en baja" (no confía en que
// /control ya lo revisó momentos antes — mismo criterio que el resto de
// este archivo, guarda en el UPDATE/DELETE en vez de SELECT-luego-
// escribir) al final, justo antes del DELETE de `tenants`: si algo lo
// sacó de "baja" en el camino (control_app no puede, pero un operador
// con acceso directo a MySQL sí podría), se aborta ahí sin haber tocado
// las filas de control todavía — la base física y los archivos ya se
// habrían borrado en ese punto (son el paso más caro y el que de verdad
// no se puede deshacer), así que ese es el orden correcto: lo
// irreversible primero, la limpieza de registro al final.
app.post('/internal/eliminar-tenant/:slug', async (req, res) => {
  if (!secretoInternoValido(req)) {
    return res.status(403).json({ error: 'No autorizado.' });
  }

  const slug = String(req.params.slug || '').toLowerCase();
  const errorSlug = validarSlug(slug);
  if (errorSlug) {
    return res.status(400).json({ error: 'Slug inválido.' });
  }

  const poolControl = obtenerPoolControl();
  let tenant;
  try {
    const [filasTenant] = await poolControl.query('SELECT id, estado FROM tenants WHERE slug = ?', [slug]);
    tenant = filasTenant[0];
  } catch (err) {
    console.error(`Error consultando el tenant "${slug}" en control_tenants:`, err);
    return res.status(500).json({ error: 'No se pudo consultar el tenant.' });
  }
  if (!tenant) {
    return res.status(404).json({ error: `El tenant "${slug}" no existe.` });
  }
  // Punto en curso: "Provisionando" se suma a "Baja" como origen válido
  // para eliminar — una fila que nunca completó el alta no necesita pasar
  // por baja/papelera primero (nunca hubo relación comercial que cerrar).
  if (!['baja', 'provisioning'].includes(tenant.estado)) {
    return res.status(409).json({
      error: `El tenant "${slug}" está en estado "${tenant.estado}", no se puede eliminar desde ahí (solo aplica a "Baja" o "Provisionando").`,
    });
  }
  const estadoOrigenEliminacion = tenant.estado;

  cerrarPoolTenant(slug);
  const dbName = nombreDbTenant(slug);

  try {
    await eliminarBaseDeDatosTenant(dbName);
  } catch (err) {
    console.error(`Error eliminando la base de datos del tenant "${slug}":`, err);
    return res.status(502).json({ error: 'No se pudo borrar la base de datos del tenant.' });
  }

  try {
    await storage.eliminarPrefijo(slug);
    if (await storage.existeArchivo('marca', slug, 'logo')) {
      await storage.eliminarArchivo('marca', slug, 'logo');
    }
    if (await storage.existeArchivo('marca', slug, 'favicon')) {
      await storage.eliminarArchivo('marca', slug, 'favicon');
    }
  } catch (err) {
    console.error(`Error borrando archivos del tenant "${slug}" (la base de datos ya se borró):`, err);
    return res.status(502).json({
      error: `La base de datos ya se borró, pero no se pudieron borrar todos los archivos. Revisa MinIO manualmente para el prefijo "${slug}".`,
    });
  }

  // Bloque propio (nunca crashea el proceso completo): esta ruta NO pasa
  // por asyncHandler (mismo criterio que /internal/activar-tenant y
  // /internal/renombrar-slug, arriba) — un await sin try/catch aquí
  // sería una promesa rechazada sin atrapar, y eso tumba TODO el
  // backend (cero tenants, no solo esta petición), no solo la request
  // en curso. Bug real encontrado probando esto contra Docker real: al
  // fallar el primer DELETE (permiso denegado), el proceso completo se
  // cerró — corregido envolviendo este tramo.
  try {
    await poolControl.query('DELETE FROM tenant_eventos WHERE tenant_id = ?', [tenant.id]);
    await poolControl.query('DELETE FROM api_credenciales WHERE tenant_slug = ?', [slug]);
    const [resultado] = await poolControl.query('DELETE FROM tenants WHERE id = ? AND estado = ?', [tenant.id, estadoOrigenEliminacion]);
    if (resultado.affectedRows === 0) {
      // La base de datos y los archivos YA se borraron (irreversible) —
      // esto solo puede pasar si algo cambió el estado en el instante
      // exacto entre el SELECT de arriba y este DELETE. Se avisa distinto
      // a un error normal: la fila de control quedó huérfana a propósito
      // (apunta a una base que ya no existe) en vez de desaparecer sola,
      // para que quede rastro de que hay que revisarla a mano.
      console.error(`El tenant "${slug}" cambió de estado durante su eliminación física — la fila de control_tenants no se borró, requiere revisión manual.`);
      return res.status(409).json({
        error: 'La base de datos y los archivos ya se eliminaron, pero el registro no se pudo borrar porque el estado cambió durante el proceso. Revisa el tenant manualmente en control_tenants.',
      });
    }
  } catch (err) {
    console.error(`Error borrando las filas de control_tenants del tenant "${slug}" (la base de datos y los archivos ya se borraron):`, err);
    return res.status(502).json({
      error: `La base de datos y los archivos ya se eliminaron, pero no se pudo borrar el registro en control_tenants. Revisa manualmente el tenant "${slug}" ahí.`,
    });
  }

  res.json({ ok: true });
});

// Sirve el logo de marca de un tenant. Público a propósito: va incrustado
// en los correos que reciben los clientes, así que no puede requerir
// autenticación. Cache-Control largo porque el logo solo cambia cuando el
// administrador de control lo reemplaza (y, al hacerlo, la URL relativa
// guardada en la BD es la misma — el contenido nuevo se propaga con la
// misma caché de navegador, aceptable para un logo).
app.get('/api/marca-logo/:slug', async (req, res) => {
  const slug = String(req.params.slug || '').toLowerCase();
  const errorSlug = validarSlug(slug);
  if (errorSlug) {
    return res.status(404).json({ error: 'Logo no encontrado.' });
  }

  try {
    if (!(await storage.existeArchivo('marca', slug, 'logo'))) {
      return res.status(404).json({ error: 'Logo no encontrado.' });
    }
    const { stream, contentType } = await storage.obtenerArchivo('marca', slug, 'logo');
    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    stream.pipe(res);
  } catch (err) {
    console.error(`Error sirviendo el logo de marca del tenant "${slug}":`, err);
    res.status(500).json({ error: 'No se pudo leer el logo.' });
  }
});

// Favicon del tenant (segmento "Look & Feel"): sirve la imagen con cache
// largo (un favicon cambia rara vez; el navegador lo re-pide si cambia la
// URL del <link>). 404 si el tenant no subió uno.
app.get('/api/favicon/:slug', async (req, res) => {
  const slug = String(req.params.slug || '').toLowerCase();
  const errorSlug = validarSlug(slug);
  if (errorSlug) {
    return res.status(404).json({ error: 'Favicon no encontrado.' });
  }

  try {
    if (!(await storage.existeArchivo('marca', slug, 'favicon'))) {
      return res.status(404).json({ error: 'Favicon no encontrado.' });
    }
    const { stream, contentType } = await storage.obtenerArchivo('marca', slug, 'favicon');
    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    stream.pipe(res);
  } catch (err) {
    console.error(`Error sirviendo el favicon del tenant "${slug}":`, err);
    res.status(500).json({ error: 'No se pudo leer el favicon.' });
  }
});

// Tema / identidad visual del tenant (segmento "Look & Feel", ver
// PROJECT_STATE.md punto 105). Público a propósito: el frontend lo
// consume en el <head> de TODAS las páginas del portal (antes de
// cualquier login) para pintar las CSS variables del tenant sobre el
// diseño base ADDV. Cache corto (5 min): un cambio de marca debe
// propagarse pronto, a diferencia del logo (24h).
//
// Siempre responde 200 con el tema del tenant (o vacío si no tiene uno,
// lo que significa "usar el diseño base ADDV") — no distingue por
// código de estado entre "tenant sin tema" y "tenant inexistente",
// igual que el logo (404 solo para slug con formato inválido).
app.get('/api/tema/:slug', async (req, res) => {
  const slug = String(req.params.slug || '').toLowerCase();
  const errorSlug = validarSlug(slug);
  if (errorSlug) {
    return res.status(404).json({ error: 'Tema no encontrado.' });
  }

  try {
    const tenant = await resolverTenantPorSlug(slug);
    // Punto 244: con el switch apagado desde /control, este endpoint
    // público se comporta como si el tenant nunca hubiera configurado
    // marca/tema — mismo criterio que marcaDelTenant()/coloresCorreoTenant()
    // en el resto del archivo.
    const marcaLookfeelHabilitado = !tenant || tenant.marca_lookfeel_habilitado !== 0;
    const tenantParaTema = marcaLookfeelHabilitado ? tenant : { ...tenant, tema_json: null };
    const tema = parsearTemaDesdeFila(tenantParaTema);
    // Punto 374/375: "Portal de clientes desactivado" — theme.js (único
    // consumidor de este endpoint en las 6 páginas del portal de
    // cliente) necesita saber si el portal está apagado para sustituir
    // toda la página por el aviso, y el correo real al que el cliente
    // puede escribir en ese caso. Efectivo = plan (/control) AND
    // !pausado (el propio admin, Mi Cuenta) — mismo cálculo que
    // req.tenant.portalClientesHabilitado, ver tenantContext.js.
    const portalClientesHabilitado = portalClientesEfectivo(tenant);
    // Punto 375 (corregido): esta respuesta NUNCA se cachea, ni siquiera
    // con el portal activo. Un max-age>0 aquí deja una ventana real de
    // bug — admin pausa (no-store, bien) → reactiva (vuelve a cachearse
    // 300s) → pausa de nuevo DENTRO de esos 300s en la misma pestaña →
    // el navegador sirve el fetch viejo "activo" sin volver a pedirlo,
    // el aviso nunca aparece aunque el backend ya esté pausado
    // (reproducido con Playwright real, 2026-10-07). El tema/marca del
    // tenant cambia con tan poca frecuencia que cachear client-side no
    // compensa el riesgo; tenantContext ya cachea en servidor (45s).
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      slug,
      marca: (marcaLookfeelHabilitado && tenant && tenant.marca) || null,
      marcaLoGoUrl: (marcaLookfeelHabilitado && tenant && tenant.marca_logo_url) || null,
      tema,
      variables: temaAVariables(tema),
      fuentesGoogle: fuentesAUrlGoogle(tema),
      // Punto 170: la burbuja "Solicitar aclaraciones" del portal solo se
      // pinta si el tenant tiene correo de contacto configurado — cero
      // dato sensible expuesto (booleano nomás), mismo endpoint público
      // que ya consume theme.js en las 3 páginas del portal de cliente.
      tieneAclaraciones: Boolean(tenant && tenant.contacto_email),
      portalClientesHabilitado,
      // El correo real SOLO se expone cuando el portal está apagado (el
      // único caso en que theme.js lo necesita, para la página de aviso)
      // — con el portal activo se mantiene el criterio de arriba, "cero
      // dato sensible expuesto, booleano nomás".
      contactoEmailPortalApagado: portalClientesHabilitado ? null : ((tenant && tenant.contacto_email) || null),
    });
  } catch (err) {
    console.error(`Error sirviendo el tema del tenant "${slug}":`, err);
    res.status(500).json({ error: 'No se pudo leer el tema.' });
  }
});

// Punto 375: equivalente de GET /api/tema/:slug para el SITIO BASE (sin
// tenant) — las páginas del portal de cliente servidas en la raíz
// (/login, /dashboard, etc., sin prefijo de slug) no tienen ningún
// X-Tenant-Slug que resolver, así que theme.js no puede usar la ruta de
// arriba ahí. El sitio base no personaliza marca/tema (decisión
// confirmada con el usuario al construir el punto 373 — "solo tenant"),
// así que esos campos siempre van vacíos; lo único real aquí es el aviso
// de "portal de clientes desactivado" cuando el propio admin lo pausó
// desde Mi Cuenta (sin ceiling de plan: el sitio base no es un tenant
// gobernado por /control).
app.get('/api/tema-base', async (req, res) => {
  try {
    const config = await getConfiguracionGlobal();
    const portalClientesHabilitado = !config.portal_clientes_pausado;
    // Mismo criterio que GET /api/tema/:slug — no-store siempre (ver
    // comentario ahí sobre el bug real de caché en el ciclo
    // pausar→activar→pausar).
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      slug: null,
      marca: null,
      marcaLoGoUrl: null,
      tema: null,
      variables: {},
      fuentesGoogle: [],
      tieneAclaraciones: Boolean(config.contacto_email_cliente),
      portalClientesHabilitado,
      contactoEmailPortalApagado: portalClientesHabilitado ? null : (config.contacto_email_cliente || null),
    });
  } catch (err) {
    console.error('Error sirviendo el tema del sitio base:', err);
    res.status(500).json({ error: 'No se pudo leer el tema.' });
  }
});

// ---------- Rutas ----------

// Health check REAL (no solo "el proceso está corriendo"): además de
// responder, verifica que la base de datos sí esté alcanzable con un
// SELECT 1 rápido. Un health check que solo confirma "el proceso
// contestó" da falsos positivos — Docker (y cualquier orquestador) lo
// vería como "saludable" aunque el pool de conexiones a MySQL esté
// agotado, desconectado, o MySQL mismo esté caído/reiniciando — que es
// exactamente el tipo de situación que causa fallos intermitentes: el
// contenedor "se ve bien" pero las peticiones reales fallan. Con
// timeout corto (2s) para no dejar el health check colgado si la base
// de datos está lenta en vez de caída del todo.
app.get('/api/health', async (req, res) => {
  try {
    await Promise.race([
      pool.query('SELECT 1'),
      new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 2000)),
    ]);
    res.json({ status: 'ok', maxFileSizeMb: MAX_FILE_SIZE_MB });
  } catch (err) {
    res.status(503).json({ status: 'error', error: 'La base de datos no está disponible.' });
  }
});

// ---------- Autenticación de usuario (login por RFC + contraseña) ----------
// Sistema independiente de las credenciales de administrador: aquí un
// "usuario" es el contribuyente que quiere subir tickets para facturar.

// Registro: pide correo electrónico, teléfono, el RFC con el que va a
// facturar, y contraseña. El correo es el mismo campo `usuarios.email`
// que también captura el administrador al crear una cuenta desde el
// panel (ver POST /api/admin/usuarios) — misma columna, misma validación
// (isValidEmail) — así que ambos caminos para llegar a una cuenta de
// cliente dejan el dato en el mismo lugar, con la misma regla.
app.post(
  '/api/auth/registro',
  authLimiter,
  asyncHandler(async (req, res) => {
    const body = req.body || {};
    // Facturación apagada en este tenant: el RFC deja de pedirse (no
    // tiene para qué facturar) — se genera un identificador interno en
    // su lugar. Facturación prendida (o sitio base, sin tenant):
    // comportamiento idéntico a siempre, RFC obligatorio — SALVO que el
    // propio visitante elija explícitamente "no quiero facturar por
    // ahora" (wizard de 2 pasos, login.html), caso en el que también se
    // genera el identificador interno aunque el tenant sí tenga
    // Facturación activa. `quiereFacturar` default true (sin este campo
    // en el body, callers existentes conservan el comportamiento de
    // siempre — sin regresión).
    const facturacionActiva = await facturacionActivaEnRequest(req);
    const quiereFacturar = body.quiereFacturar !== false;
    const requiereRfcAlRegistrar = facturacionActiva && quiereFacturar;
    const rfcCapturado = sanitizeText(body.rfc, 13).toUpperCase();
    const email = sanitizeText(body.email, 200).toLowerCase();
    const telefono = sanitizeText(body.telefono, 20);
    const password = typeof body.password === 'string' ? body.password : '';

    if (requiereRfcAlRegistrar && !isValidRFCRequerido(rfcCapturado)) {
      return res.status(400).json({ error: 'Ingresa un RFC válido.' });
    }
    if (!email || !isValidEmail(email)) {
      return res.status(400).json({ error: 'Ingresa un correo electrónico válido.' });
    }
    if (!isValidTelefono(telefono)) {
      return res.status(400).json({ error: 'Ingresa un número de teléfono válido (10 dígitos).' });
    }
    const errorPassword = validarPassword(password);
    if (errorPassword) {
      return res.status(400).json({ error: errorPassword });
    }

    const rfc = requiereRfcAlRegistrar ? rfcCapturado : await generarIdentificadorSinFiscalUnico();

    if (requiereRfcAlRegistrar) {
      const [existentes] = await pool.query('SELECT id FROM usuarios WHERE rfc = ?', [rfc]);
      if (existentes.length > 0) {
        return res.status(409).json({ error: 'Ya existe una cuenta registrada con este RFC. Inicia sesión.' });
      }
    }

    const ahora = new Date();
    const passwordHash = hashPassword(password);
    await pool.query(
      `INSERT INTO usuarios (rfc, email, telefono, password_hash, creado_en, actualizado_en)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [rfc, email, telefono.replace(/[\s\-()]/g, ''), passwordHash, ahora, ahora]
    );

    establecerCookieSesion(res, rfc, req.tenant ? req.tenant.slug : null);
    res.status(201).json({ ok: true, rfc, mensaje: 'Cuenta creada correctamente.' });
  })
);

// 241 — Parseo de Constancia para precargar RFC/tipo persona en registro (reuso 100% de pdfExtract, sin INSERT)
// Pública, sin sesión, tenant-aware solo para respetar API_BASE. No crea registro ni usuario.
app.post('/api/auth/parse-csf', submitLimiter, (req, res) => {
  upload.single('archivo')(req, res, async (err) => {
    if (err) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(413).json({ error: `El archivo excede el tamaño máximo de ${MAX_FILE_SIZE_MB} MB.` });
      }
      if (err.message === 'TIPO_NO_PERMITIDO') {
        return res.status(400).json({ error: 'Solo se aceptan archivos en formato PDF.' });
      }
      return res.status(400).json({ error: 'No se pudo procesar el archivo.' });
    }
    if (!req.file || !req.file.buffer) {
      return res.status(400).json({ error: 'Selecciona un archivo PDF.' });
    }
    try {
      const texto = await extraerTextoPdf(req.file.buffer);
      if (!texto || !pareceConstanciaFiscal(texto)) {
        return res.status(400).json({ error: 'El archivo no parece ser una Constancia de Situación Fiscal válida.' });
      }
      const rfc = extraerRFC(texto);
      const regimenes = extraerRegimenesFiscales(texto);
      const nombre = extraerNombreRazonSocial(texto);
      const tipo_persona = determinarTipoPersona(regimenes, nombre, texto);
      return res.json({ rfc: rfc || null, tipo_persona: tipo_persona || null, nombre: nombre || null });
    } catch (e) {
      return res.status(400).json({ error: 'No se pudo leer el contenido del PDF.' });
    }
  });
});

// Hash de relleno para cuando el RFC no existe (Seguridad, ver auditoría
// OWASP): sin esto, `!usuario || !verifyPassword(...)` hace corto-circuito
// y NUNCA llama a verifyPassword (que corre scrypt, el paso costoso) si el
// RFC no existe — una diferencia de tiempo medible entre "RFC no
// registrado" y "RFC registrado, contraseña incorrecta" que permitiría
// enumerar RFCs válidos sin usar el mensaje de error (que ya es genérico
// a propósito) para nada. Mismo principio que ya aplica
// costoArtificialComparable() en utils/tenantContext.js para slugs de
// tenant inexistentes. Se genera una sola vez al arrancar (no en cada
// intento fallido) porque el valor nunca necesita cambiar — solo sirve de
// "algo con pinta de hash real" contra lo que comparar.
const HASH_RELLENO_LOGIN = hashPassword(crypto.randomBytes(32).toString('hex'));

// Punto en curso (gating Facturación): con Facturación apagada, el RFC
// deja de pedirse al crear una cuenta cliente (auto-registro o desde
// /admin). La columna `usuarios.rfc` sigue NOT NULL+UNIQUE — decouplar la
// sesión de un RFC real habría significado tocar el token de sesión y
// las 19+ consultas `WHERE rfc = ?` que ya existen (tickets, folios,
// Mi Cuenta, aclaraciones...), con alto riesgo de romper el resto del
// ecosistema y la suite de pruebas existente. En vez de eso: se genera
// un identificador interno con formato que NUNCA coincide con un RFC
// real (`isValidRFCRequerido()` lo rechaza por diseño), así que toda la
// arquitectura existente sigue funcionando sin tocarla — el valor solo
// se usa como llave interna, nunca se muestra a un humano como "tu RFC"
// (ver tieneRfcReal() + los puntos donde se usa, más abajo).
function generarIdentificadorSinFiscal() {
  return `SINFISCAL-${crypto.randomBytes(8).toString('hex').toUpperCase()}`;
}

// Distingue un RFC real capturado por el usuario de un identificador
// interno generado por generarIdentificadorSinFiscal() — se usa en toda
// pantalla que hoy muestra "RFC: {valor}" a un humano, para no enseñarle
// un identificador interno sin sentido para él.
function tieneRfcReal(rfc) {
  return isValidRFCRequerido(rfc);
}

// Candado de cuenta (no de módulo): a diferencia de requiereFeature()/
// requiereFacturacionActiva (404, "la ruta no existe para este tenant"),
// aquí la ruta sí existe y Facturación sí está activa — lo que falta es
// que ESTA cuenta tenga un RFC real (eligió "no quiero facturar por
// ahora" al registrarse). 403 con código, mismo criterio que el bloqueo
// por suscripción (TENANT_SUSPENDIDO) — el mensaje ayuda al cliente a
// resolverlo en vez de simular que la ruta no existe. Se monta DESPUÉS de
// requiereFacturacionActiva (que ya garantiza req.userRfc existe vía
// requireUserAuth) en las rutas de "pedir factura" — ver POST/GET
// /api/tickets y GET /api/tickets/:id/factura.
function requiereRfcReal(req, res, next) {
  if (!tieneRfcReal(req.userRfc)) {
    return res.status(403).json({
      error: 'Agrega tu RFC desde Mi cuenta para poder pedir factura.',
      codigo: 'RFC_REQUERIDO',
    });
  }
  next();
}

// Genera un identificador sin fiscal garantizado único contra `usuarios`
// — colisión prácticamente imposible (8 bytes de entropía) pero se
// reintenta igual, mismo criterio defensivo que folios/tokens en el
// resto del proyecto.
async function generarIdentificadorSinFiscalUnico() {
  for (let intento = 0; intento < 5; intento += 1) {
    const candidato = generarIdentificadorSinFiscal();
    const [existentes] = await pool.query('SELECT id FROM usuarios WHERE rfc = ?', [candidato]);
    if (existentes.length === 0) return candidato;
  }
  throw new Error('No se pudo generar un identificador único.');
}

// Inicio de sesión: el backend acepta cualquier valor que coincida con
// `usuarios.rfc` O `usuarios.email`, sin filtrar por perfil (la tabla no
// distingue el campo de "usuario" entre RFC y nombre de usuario, es la
// misma columna) — así que técnicamente sirve tanto para clientes (RFC o
// correo) como para cuentas administrador/fiscal (nombre de usuario,
// sigue siendo solo contra `rfc`, esas cuentas no necesariamente tienen
// correo). Login por correo (no solo RFC): el correo ya es obligatorio
// para CUALQUIER cliente desde su creación (ver POST /api/auth/registro
// y POST /api/admin/usuarios, sin excepción por tenant/plan), así que
// esto no requiere ningún cambio de esquema ni de las reglas de alta —
// todo cliente que existe ya tiene ambos datos. Sirve sobre todo cuando
// el tenant tiene Facturación apagada (el RFC deja de tener relevancia
// como dato a mostrar/usar día a día, aunque sigue guardado). Mismo
// patrón OR ya probado en POST /api/auth/recuperar (abajo): el valor
// recibido se compara en mayúsculas contra `rfc` y en minúsculas contra
// `email`, nunca mezclado. La sesión SIEMPRE se abre con `usuario.rfc`
// (la columna real de la fila encontrada, nunca el valor que la persona
// tecleó) — así que todo lo que ya asume un RFC en la sesión (folio de
// tickets, el campo "RFC" en "Solicitar aclaraciones", el label del
// header, los correos de confirmación) sigue viendo un RFC real y válido
// sin ningún cambio, se haya logueado por RFC o por correo.
app.post(
  '/api/auth/login',
  authLimiter,
  tenantAggregateAuthLimiter,
  // Único punto donde nace una sesión de cliente — requireUserAuth gatea
  // todo lo que ya tiene sesión, pero el login en sí ocurre antes de que
  // exista una, así que necesita su propio candado (ver requiereFeature.js).
  requiereFeature('portalClientesHabilitado'),
  asyncHandler(async (req, res) => {
    const body = req.body || {};
    const identificador = sanitizeText(body.rfc, 200);
    const password = typeof body.password === 'string' ? body.password : '';

    if (!identificador || !password) {
      return res.status(400).json({ error: 'Ingresa tu RFC o correo y tu contraseña.' });
    }

    // Login del PORTAL DE CLIENTES — perfil='cliente' siempre, nunca se
    // deja sin filtrar (punto 377): desde que un correo puede pertenecer a
    // la vez a una cuenta 'administrador' y a una cuenta 'cliente' (mismo
    // correo, roles distintos), un WHERE sin perfil podía traer las 2 filas
    // y quedarse con la que MySQL devolviera primero — si esa era la fila
    // admin, el cliente real recibía "RFC, correo o contraseña
    // incorrectos" aunque su contraseña fuera correcta, porque se
    // comparaba contra el hash equivocado.
    const [filas] = await pool.query("SELECT * FROM usuarios WHERE (rfc = ? OR email = ?) AND perfil = 'cliente'", [
      identificador.toUpperCase(),
      identificador.toLowerCase(),
    ]);
    const usuario = filas[0];

    // Mensaje generico (no revela si la cuenta existe o no) para no
    // facilitar enumeracion de cuentas registradas. verifyPassword()
    // SIEMPRE se llama (con el hash real o con el de relleno) para que
    // el tiempo de respuesta no delate por sí solo si la cuenta existe —
    // ver HASH_RELLENO_LOGIN arriba.
    const passwordValida = verifyPassword(password, usuario ? usuario.password_hash : HASH_RELLENO_LOGIN);
    if (!usuario || !passwordValida) {
      return res.status(401).json({ error: 'RFC, correo o contraseña incorrectos.' });
    }
    // Igual que en el login administrativo: solo se revela "suspendida"
    // DESPUÉS de validar la contraseña, nunca antes (no delata si el RFC
    // existe a quien no trae la contraseña correcta).
    if (usuario.activo === 0 || usuario.activo === false) {
      return res.status(403).json({ error: 'Tu cuenta está suspendida. Contacta a la empresa.', codigo: 'CUENTA_SUSPENDIDA' });
    }

    establecerCookieSesion(res, usuario.rfc, req.tenant ? req.tenant.slug : null);
    res.json({
      ok: true,
      rfc: usuario.rfc,
      telefono: usuario.telefono,
      debeCambiarPassword: Boolean(usuario.debe_cambiar_password),
    });
  })
);

app.post('/api/auth/logout', (req, res) => {
  limpiarCookieSesion(res, req.tenant ? req.tenant.slug : null);
  res.json({ ok: true });
});

// Confirma si la sesion sigue siendo valida (para que el frontend decida
// si mostrar el login o el tablero al cargar cualquier pagina protegida).
// Tambien indica si el usuario debe cambiar su contraseña (por ejemplo,
// porque un administrador le restableció una temporal) — se consulta en
// vivo en la base de datos, no se guarda en el token de sesión, para que
// un cambio hecho por el administrador aplique de inmediato aunque la
// sesión ya estuviera abierta.
app.get(
  '/api/auth/me',
  requireUserAuth,
  asyncHandler(async (req, res) => {
    const [filas] = await pool.query(
      'SELECT nombre, debe_cambiar_password, activo FROM usuarios WHERE rfc = ?',
      [req.userRfc]
    );
    const debeCambiarPassword = filas[0] ? Boolean(filas[0].debe_cambiar_password) : false;
    // Igual que debeCambiarPassword: se consulta en vivo (no se guarda en
    // el token de sesión) para que suspender a alguien corte su acceso
    // aunque ya tuviera una sesión abierta, sin esperar a que expire.
    const suspendido = filas[0] ? (filas[0].activo === 0 || filas[0].activo === false) : false;
    res.json({
      rfc: req.userRfc,
      // tieneRfc: false para un identificador interno (ver
      // generarIdentificadorSinFiscal) — el frontend nunca debe mostrar
      // ese valor como "tu RFC" (header, "Solicitar aclaraciones", etc.).
      tieneRfc: tieneRfcReal(req.userRfc),
      nombre: filas[0] ? filas[0].nombre || '' : '',
      // Punto 347/377 (gating Facturación en el portal de cliente): el
      // dashboard necesita saber si Facturación está activa para
      // ocultar "Subir constancia"/"Subir tickets"/"Mis solicitudes" —
      // incorpora tanto el plan de Control como la pausa manual del admin
      // (tenant) y la pausa del sitio base.
      facturacionHabilitada: await facturacionActivaEnRequest(req),
      debeCambiarPassword,
      suspendido,
    });
  })
);

// Cambio de contraseña del propio usuario (requiere sesión activa). Se usa
// tanto de forma voluntaria como cuando debe_cambiar_password obliga a
// hacerlo antes de continuar. No pide la contraseña anterior porque el
// usuario ya se autenticó con ella para tener esta sesión.
app.put(
  '/api/auth/password',
  requireUserAuth,
  authLimiter,
  asyncHandler(async (req, res) => {
    const body = req.body || {};
    const password = typeof body.password === 'string' ? body.password : '';
    const errorPassword = validarPassword(password);
    if (errorPassword) {
      return res.status(400).json({ error: errorPassword });
    }

    const passwordHash = hashPassword(password);
    await pool.query(
      'UPDATE usuarios SET password_hash = ?, debe_cambiar_password = 0, actualizado_en = ? WHERE rfc = ?',
      [passwordHash, new Date(), req.userRfc]
    );
    res.json({ ok: true, mensaje: 'Contraseña actualizada correctamente.' });
  })
);

// ---------- Mi Cuenta (portal de cliente) ----------
// Autoservicio del propio cliente logueado — mismo patrón ya usado en
// GET/PUT /api/admin/mi-cuenta y PUT /api/admin/mi-cuenta/password, pero
// sin el chequeo de "mecanismo" (toda fila de perfil 'cliente' en
// `usuarios` es editable, no hay cuenta de respaldo tipo ADMIN_USERS en
// este lado). nombre/telefono/email, NUNCA rfc/perfil/password aquí.
app.get(
  '/api/mi-cuenta',
  requireUserAuth,
  asyncHandler(async (req, res) => {
    const [filas] = await pool.query(
      'SELECT nombre, telefono, email FROM usuarios WHERE rfc = ? LIMIT 1',
      [req.userRfc]
    );
    const fila = filas[0];
    if (!fila) {
      return res.status(404).json({ error: 'No se encontró tu cuenta.' });
    }
    res.json({
      rfc: req.userRfc,
      // Mismo criterio que GET /api/auth/me: tieneRfc=false para un
      // identificador interno (SINFISCAL-*) — Mi Cuenta usa esto para
      // decidir si mostrar el RFC de solo lectura o el formulario de
      // "Agregar tu RFC" (ver PUT /api/mi-cuenta/rfc, abajo).
      // facturacionHabilitada decide si la tarjeta "Datos fiscales"
      // aparece siquiera (sin Facturación activa, no tiene caso).
      tieneRfc: tieneRfcReal(req.userRfc),
      facturacionHabilitada: await facturacionActivaEnRequest(req),
      nombre: fila.nombre || '',
      telefono: fila.telefono || '',
      email: fila.email || '',
    });
  })
);

app.put(
  '/api/mi-cuenta',
  requireUserAuth,
  asyncHandler(async (req, res) => {
    const body = req.body || {};
    const nombre = sanitizeText(body.nombre, 200);
    const telefono = sanitizeText(body.telefono, 20);
    if (!telefono || !isValidTelefono(telefono)) {
      return res.status(400).json({ error: 'El teléfono no es válido.' });
    }
    const email = sanitizeText(body.email, 200).toLowerCase();
    if (!email || !isValidEmail(email)) {
      return res.status(400).json({ error: 'El correo electrónico es obligatorio y debe ser válido.' });
    }

    // El correo ya se usa para asociar movimientos de crédito y, a
    // futuro, como identificador alterno de login (ver punto en curso) —
    // debe ser único por tenant igual que el RFC, pero SOLO dentro de
    // perfil 'cliente' (decisión del usuario, punto 377): un mismo correo
    // puede pertenecer a la vez a una cuenta 'administrador' y a una
    // cuenta 'cliente' (el dueño del negocio es también su propio
    // cliente) — eso no es un duplicado real, son roles distintos de la
    // misma persona para el negocio. Sin el filtro de perfil, guardar el
    // nombre de la cuenta cliente chocaba contra la cuenta admin que
    // comparte el mismo correo. 409, mismo criterio que slug duplicado en
    // /control.
    const [dup] = await pool.query(
      "SELECT rfc FROM usuarios WHERE email = ? AND rfc <> ? AND perfil = 'cliente' LIMIT 1",
      [email, req.userRfc]
    );
    if (dup[0]) {
      return res.status(409).json({ error: 'Ese correo ya está en uso por otra cuenta.' });
    }

    const [resultado] = await pool.query(
      'UPDATE usuarios SET nombre = ?, telefono = ?, email = ?, actualizado_en = ? WHERE rfc = ?',
      [nombre, telefono, email, new Date(), req.userRfc]
    );
    if (resultado.affectedRows === 0) {
      return res.status(404).json({ error: 'No se encontró tu cuenta.' });
    }
    res.json({ ok: true, mensaje: 'Tus datos se actualizaron correctamente.' });
  })
);

// Agregar RFC después (punto en curso — wizard de registro sin RFC): un
// cliente que eligió "no quiero facturar por ahora" al registrarse puede
// completar su RFC real en cualquier momento desde Mi Cuenta para
// empezar a pedir factura. Solo permite AGREGAR un RFC a una cuenta que
// todavía no lo tiene (identificador SINFISCAL-*) — nunca CAMBIAR un RFC
// real ya guardado (eso es una operación distinta, con más implicaciones
// de identidad/sesión, fuera de alcance de este punto). El RFC es
// también la llave de la cookie de sesión (ver authUsuario.js), así que
// cambiar la columna exige reemitir la cookie, no solo un UPDATE.
//
// Caveat conocido, documentado a propósito (no se resuelve aquí): tablas
// que guardan una COPIA del rfc en el momento de un evento pasado
// (notificaciones_cliente.rfc, reporte_items.rfc) no se actualizan
// retroactivamente — una notificación recibida mientras la cuenta era
// SINFISCAL-* queda con ese valor viejo para siempre. Aceptable porque,
// con requiereRfcReal ya gateando /api/tickets (ver arriba), una cuenta
// sin RFC real nunca pudo generar historial de tickets/facturas que
// dependa de este valor — el único efecto práctico es notificaciones
// históricas, no datos fiscales reales.
app.put(
  '/api/mi-cuenta/rfc',
  requireUserAuth,
  authLimiter,
  asyncHandler(async (req, res) => {
    const facturacionActiva = await facturacionActivaEnRequest(req);
    if (!facturacionActiva) {
      return res.status(400).json({ error: 'Facturación no está activa.' });
    }
    if (tieneRfcReal(req.userRfc)) {
      return res.status(409).json({ error: 'Tu cuenta ya tiene un RFC registrado.' });
    }
    const body = req.body || {};
    const rfc = sanitizeText(body.rfc, 13).toUpperCase();
    if (!isValidRFCRequerido(rfc)) {
      return res.status(400).json({ error: 'Ingresa un RFC válido.' });
    }
    const [existentes] = await pool.query('SELECT id FROM usuarios WHERE rfc = ?', [rfc]);
    if (existentes.length > 0) {
      return res.status(409).json({ error: 'Ya existe una cuenta registrada con este RFC.' });
    }
    const [resultado] = await pool.query(
      'UPDATE usuarios SET rfc = ?, actualizado_en = ? WHERE rfc = ?',
      [rfc, new Date(), req.userRfc]
    );
    if (resultado.affectedRows === 0) {
      return res.status(404).json({ error: 'No se encontró tu cuenta.' });
    }
    establecerCookieSesion(res, rfc, req.tenant ? req.tenant.slug : null);
    res.json({ ok: true, rfc, mensaje: 'Tu RFC se guardó correctamente.' });
  })
);

// A diferencia de PUT /api/auth/password (reseteo forzado/voluntario sin
// verificar nada porque la sesión ya es la prueba), este SÍ exige la
// contraseña actual — mismo criterio que PUT /api/admin/mi-cuenta/password.
app.put(
  '/api/mi-cuenta/password',
  requireUserAuth,
  authLimiter,
  asyncHandler(async (req, res) => {
    const body = req.body || {};
    const passwordActual = typeof body.password_actual === 'string' ? body.password_actual : '';
    const passwordNueva = typeof body.password_nueva === 'string' ? body.password_nueva : '';

    const [filas] = await pool.query('SELECT password_hash FROM usuarios WHERE rfc = ? LIMIT 1', [req.userRfc]);
    const fila = filas[0];
    if (!fila || !verifyPassword(passwordActual, fila.password_hash)) {
      return res.status(400).json({ error: 'La contraseña actual no es correcta.' });
    }

    const errorPassword = validarPassword(passwordNueva);
    if (errorPassword) {
      return res.status(400).json({ error: errorPassword });
    }

    const passwordHash = hashPassword(passwordNueva);
    await pool.query(
      'UPDATE usuarios SET password_hash = ?, debe_cambiar_password = 0, actualizado_en = ? WHERE rfc = ?',
      [passwordHash, new Date(), req.userRfc]
    );
    res.json({ ok: true, mensaje: 'Contraseña actualizada correctamente.' });
  })
);

// Segmento 3 de "Mi Cuenta" (Gestión de crédito del cliente, ver
// PROJECT_STATE.md): visibilidad de SU Cuentas por cobrar + historial real
// de abonos — sin límite de crédito nuevo, solo lo que ya existe en
// ordenes_compra/abonos (lado admin), vinculado por correo (usuarios.email
// == ordenes_compra.email, ya único por tenant desde PUT /api/mi-cuenta).
// requiereFeature ANTES de requireUserAuth (mismo criterio que el resto
// del candado de módulos, ver backend/utils/requiereFeature.js): sin
// Ventas o sin CxC activos en el plan del tenant, 404 — nunca expone que
// el módulo existe. Un cliente sin correo capturado simplemente no tiene
// nada que vincular todavía (respuesta en ceros, sin consultar).
app.get(
  '/api/mi-cuenta/credito',
  requiereFeature('ventasHabilitado'),
  requiereFeature('cxcHabilitado'),
  requireUserAuth,
  asyncHandler(async (req, res) => {
    const [filasUsuario] = await pool.query('SELECT email FROM usuarios WHERE rfc = ? LIMIT 1', [req.userRfc]);
    const email = filasUsuario[0] ? filasUsuario[0].email : null;

    if (!email) {
      return res.json({ resumen: { totalFacturado: 0, totalPagado: 0, saldoPendiente: 0 }, ventasPendientes: [], abonos: [] });
    }

    const [ventas] = await pool.query(
      `SELECT id, numero_compra, concepto, cantidad, iva_porcentaje, total, descuento_porcentaje, descuento_monto,
              monto_cobrado, estado_pago, fecha_compra, metodo_pago, folio_conciliacion
       FROM ordenes_compra WHERE email = ? AND eliminado_en IS NULL ORDER BY fecha_compra DESC`,
      [email]
    );

    const totalFacturado = ventas.reduce((acc, v) => acc + Number(v.total), 0);
    const totalPagado = ventas.reduce((acc, v) => acc + Number(v.monto_cobrado), 0);
    const saldoPendiente = Math.round((totalFacturado - totalPagado) * 100) / 100;

    // Campos extra (cantidad/iva/descuento/método/folio) alimentan el
    // "ticket digital" que el cliente puede abrir con "Ver detalle" —
    // mismo desglose que ya recibió por correo al registrarse la venta
    // (ver construirCorreoOrdenCompra), nunca reenviado, solo leído de la
    // misma fila guardada.
    const ventasPendientes = ventas
      .filter((v) => v.estado_pago !== 'pagada')
      .map((v) => ({
        id: v.id,
        numeroCompra: v.numero_compra,
        concepto: v.concepto,
        cantidad: Number(v.cantidad),
        ivaPorcentaje: Number(v.iva_porcentaje),
        descuentoPorcentaje: v.descuento_porcentaje != null ? Number(v.descuento_porcentaje) : null,
        descuentoMonto: v.descuento_monto != null ? Number(v.descuento_monto) : null,
        total: Number(v.total),
        saldo: Math.round((Number(v.total) - Number(v.monto_cobrado)) * 100) / 100,
        fechaCompra: v.fecha_compra,
        metodoPago: v.metodo_pago || null,
        folioConciliacion: v.folio_conciliacion || null,
      }));

    const [abonos] = await pool.query(
      `SELECT a.monto, a.notas, a.creado_en, o.numero_compra
       FROM abonos a JOIN ordenes_compra o ON o.id = a.orden_id
       WHERE o.email = ? AND o.eliminado_en IS NULL ORDER BY a.creado_en DESC LIMIT 50`,
      [email]
    );

    res.json({
      resumen: {
        totalFacturado: Math.round(totalFacturado * 100) / 100,
        totalPagado: Math.round(totalPagado * 100) / 100,
        saldoPendiente,
      },
      ventasPendientes,
      abonos: abonos.map((a) => ({
        monto: Number(a.monto),
        notas: a.notas || '',
        creadoEn: a.creado_en,
        numeroCompra: a.numero_compra,
      })),
    });
  })
);

// Campana de notificaciones del portal de cliente (punto en curso):
// une las "promoción" (broadcast, rfc NULL) y "pago registrado"
// (dirigida, rfc propio) en un solo listado — mismo criterio de unión
// que ya usa la campana de /admin (punto 337) para tickets+inventario.
// requiereFeature con arreglo = OR (ver backend/utils/requiereFeature.js):
// basta con que CxC O Promociones esté activo en el plan para que la
// ruta exista; si NINGUNO aplica, 404 (nunca 403, anti-enumeración).
app.get(
  '/api/notificaciones',
  requiereFeature(['cxcHabilitado', 'promocionesHabilitado']),
  requireUserAuth,
  asyncHandler(async (req, res) => {
    // Punto en curso (vigencia + archivar): una promoción archivada (a
    // mano o automático al pasar vigencia_hasta) deja de llegarle a los
    // clientes — "pago_registrado" nunca tiene estos 2 campos, pasa
    // siempre. `archivada_en IS NULL` cubre el archivado manual;
    // `vigencia_hasta IS NULL OR vigencia_hasta > NOW()` cubre el
    // vencimiento automático — ambos deben cumplirse.
    const [filas] = await pool.query(
      `SELECT id, rfc, tipo, titulo, mensaje, orden_id, creado_en
       FROM notificaciones_cliente
       WHERE (rfc = ? OR rfc IS NULL)
         AND (tipo <> 'promocion' OR (archivada_en IS NULL AND (vigencia_hasta IS NULL OR vigencia_hasta > NOW())))
       ORDER BY creado_en DESC LIMIT 50`,
      [req.userRfc]
    );
    res.json({
      notificaciones: filas.map((f) => ({
        id: f.id,
        tipo: f.tipo,
        titulo: f.titulo,
        mensaje: f.mensaje,
        ordenId: f.orden_id,
        creadoEn: f.creado_en,
      })),
    });
  })
);

// Mensaje SIEMPRE genérico, exista o no la cuenta — mismo principio
// anti-enumeración que ya usa /api/auth/login (ver HASH_RELLENO_LOGIN):
// revelar "esa cuenta no existe" le regala a un atacante una forma barata
// de enumerar RFCs/correos válidos.
const MENSAJE_RECUPERAR_GENERICO = 'Si el dato coincide con una cuenta, en unos minutos te llega un correo con instrucciones.';

// Solicita un enlace de recuperación de contraseña. Sirve tanto para
// clientes como para cuentas administrador/fiscal — es la MISMA tabla
// `usuarios`, la columna `rfc` ya se usa como "usuario" también para
// admin/fiscal (ver comentario en POST /api/auth/login). Fuera de
// alcance a propósito (no tienen forma de recuperación por este medio,
// documentado en PROJECT_STATE.md): la cuenta de respaldo "admin"
// (compartida, sin correo propio), ADMIN_USERS (variable de entorno),
// /control (mismo caso) y los usuarios de sucursal compartidos (sin
// columna de correo hoy).
app.post(
  '/api/auth/recuperar',
  authLimiter,
  tenantAggregateAuthLimiter,
  asyncHandler(async (req, res) => {
    const body = req.body || {};
    const identificador = sanitizeText(body.identificador, 200);
    if (!identificador) {
      return res.status(400).json({ error: 'Escribe tu correo o tu usuario.' });
    }

    // Punto 377 / hallazgo C-01 (sonar.html): acotado a perfil='cliente',
    // mismo criterio que login (auth-usuario.test.js) — un correo
    // compartido con una cuenta admin/fiscal (diseño permitido, ver
    // CLAUDE.md) nunca debe poder generar un token que resetee esa cuenta
    // admin. Esta ruta es exclusivamente para clientes (ver comentario
    // arriba del handler).
    const [filas] = await pool.query("SELECT * FROM usuarios WHERE (rfc = ? OR email = ?) AND perfil = 'cliente'", [
      identificador.toUpperCase(),
      identificador.toLowerCase(),
    ]);
    const usuario = filas[0];

    // Costo artificial: SIEMPRE hace el mismo trabajo "caro" exista o no
    // la cuenta, para que el tiempo de respuesta no delate por sí solo si
    // el dato coincide con algo — mismo criterio que HASH_RELLENO_LOGIN.
    hashPassword('costo-artificial-anti-enumeracion');

    if (usuario && usuario.email) {
      const token = generarTokenRecuperacion();
      const tokenHash = hashTokenRecuperacion(token);
      const expira = new Date(Date.now() + DURACION_TOKEN_RECUPERACION_MS);
      await pool.query('UPDATE usuarios SET reset_token_hash = ?, reset_token_expira = ? WHERE id = ?', [
        tokenHash,
        expira,
        usuario.id,
      ]);

      const urlPortal = detectarUrlPortal(req);
      // El fetch de configGlobal (para el logo por defecto) se hace DENTRO
      // del fire-and-forget, nunca bloqueando la respuesta — mismo criterio
      // que el resto de estos correos: si algo aquí falla, el usuario ya
      // recibió su token guardado, solo el correo no salió.
      (async () => {
        const configGlobalRecuperar = await getConfiguracionGlobal();
        await enviarCorreoRecuperacion({
          email: usuario.email,
          urlPortal,
          marca: marcaDelTenant(req),
          token,
          logoUrl: logoUrlDelTenant(req, urlPortal, configGlobalRecuperar),
          colores: coloresCorreoTenant(req),
        });
      })().catch((err) => {
        console.error('No se pudo enviar el correo de recuperación:', err.message);
      });
    }

    res.json({ ok: true, mensaje: MENSAJE_RECUPERAR_GENERICO });
  })
);

// Consume el token del enlace de recuperación y fija la nueva contraseña.
// Público a propósito (el token ES la prueba de identidad) — no requiere
// sesión activa. Un solo uso: el UPDATE limpia el token en la misma
// operación que actualiza la contraseña.
app.post(
  '/api/auth/restablecer',
  authLimiter,
  tenantAggregateAuthLimiter,
  asyncHandler(async (req, res) => {
    const body = req.body || {};
    const token = sanitizeText(body.token, 64);
    const password = typeof body.password === 'string' ? body.password : '';

    if (!token) {
      return res.status(400).json({ error: 'Enlace inválido.', codigo: 'TOKEN_INVALIDO' });
    }
    const errorPassword = validarPassword(password);
    if (errorPassword) {
      return res.status(400).json({ error: errorPassword });
    }

    const tokenHash = hashTokenRecuperacion(token);
    const [filas] = await pool.query(
      'SELECT id, perfil FROM usuarios WHERE reset_token_hash = ? AND reset_token_expira > ? LIMIT 1',
      [tokenHash, new Date()]
    );
    const usuario = filas[0];
    if (!usuario) {
      return res.status(400).json({
        error: 'Este enlace ya no es válido o ya expiró. Solicita uno nuevo.',
        codigo: 'TOKEN_INVALIDO',
      });
    }

    const passwordHash = hashPassword(password);
    await pool.query(
      `UPDATE usuarios
          SET password_hash = ?, debe_cambiar_password = 0,
              reset_token_hash = NULL, reset_token_expira = NULL, actualizado_en = ?
        WHERE id = ?`,
      [passwordHash, new Date(), usuario.id]
    );

    res.json({ ok: true, perfil: usuario.perfil });
  })
);

// ---------- Aclaraciones (punto 170) ----------
// Burbuja "Solicitar aclaraciones" del portal de cliente: sin persistencia
// en BD (decisión explícita del usuario) — el correo ES el único registro
// de la solicitud. Por eso, a diferencia del resto de los correos de esta
// app (fire-and-forget con un `.catch()`, porque ya hay una fila en BD de
// respaldo si el envío falla), aquí SÍ se espera el envío y se le informa
// al cliente si falló, para que pueda reintentar en vez de creer que su
// solicitud se mandó cuando en realidad se perdió en silencio.
// Homologación con tenants (que usan GET /<slug>/api/tema/<slug> para
// esto): el sitio base no tiene slug ni fila en control_tenants, así que
// necesita su propio endpoint público y minúsculo para que
// frontend/aclaraciones.js sepa si pintar la burbuja — mismo criterio de
// exponer solo un booleano, cero dato sensible. No aplica con tenant
// resuelto (ese camino ya usa /api/tema/:slug, este solo cubre el hueco
// del sitio base).
app.get(
  '/api/aclaraciones/disponible',
  asyncHandler(async (req, res) => {
    if (req.tenant) {
      return res.json({ tieneAclaraciones: false });
    }
    const config = await getConfiguracionGlobal();
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.json({ tieneAclaraciones: Boolean(config.contacto_email_cliente) });
  })
);

app.post(
  '/api/aclaraciones',
  requireUserAuth,
  submitLimiter,
  asyncHandler(async (req, res) => {
    // Con tenant, el destino sale de req.tenant (ya resuelto por el
    // middleware, sin consulta extra); sin tenant (sitio base), hace falta
    // leer la config local — se guarda en la misma variable que más abajo
    // ya necesita logoUrlDelTenant(), para no consultarla dos veces.
    let configGlobalAclaracion = null;
    let contactoDestino = null;
    if (req.tenant) {
      contactoDestino = req.tenant.contactoEmail || null;
    } else {
      configGlobalAclaracion = await getConfiguracionGlobal();
      contactoDestino = configGlobalAclaracion.contacto_email_cliente || null;
    }
    if (!contactoDestino) {
      return res.status(404).json({ error: 'Esta empresa no tiene un correo de contacto configurado todavía.' });
    }

    const body = req.body || {};
    const nombre = sanitizeText(body.nombre, 150);
    const telefono = sanitizeText(body.telefono, 30);
    const detalle = sanitizeTextoLibre(body.detalle, 2000);

    if (!nombre) return res.status(400).json({ error: 'Escribe tu nombre.' });
    if (!telefono) return res.status(400).json({ error: 'Escribe un teléfono de contacto.' });
    if (!detalle) return res.status(400).json({ error: 'Describe tu situación o duda.' });

    // "número = ID + RFC" (requerimiento textual): sin fila de BD que dé un
    // id autoincremental, se arma uno corto a partir del timestamp — único
    // en la práctica (a la resolución de milisegundos) y suficiente para
    // que el cliente lo cite si necesita dar seguimiento por correo.
    const numero = `${Date.now().toString(36).toUpperCase()}-${req.userRfc}`;
    const urlPortal = detectarUrlPortal(req);
    if (!configGlobalAclaracion) {
      configGlobalAclaracion = await getConfiguracionGlobal();
    }
    const colores = coloresCorreoTenant(req);

    const { html, texto, adjuntos } = construirCorreoBase({
      marca: marcaDelTenant(req),
      logoUrl: logoUrlDelTenant(req, urlPortal, configGlobalAclaracion),
      colorPrimario: colores.primario,
      colorAccent: colores.acento,
      eyebrow: 'Solicitud de aclaración',
      titulo: `Folio ${numero}`,
      filas: [
        { etiqueta: 'RFC', valor: escapeHtmlCorreo(req.userRfc) },
        { etiqueta: 'Nombre', valor: escapeHtmlCorreo(nombre) },
        { etiqueta: 'Teléfono', valor: escapeHtmlCorreo(telefono) },
      ],
      parrafos: detalle
        .split('\n')
        .map((linea) => linea.trim())
        .filter(Boolean)
        .map((linea) => escapeHtmlCorreo(linea)),
    });

    try {
      await enviarCorreo({
        destinatario: contactoDestino,
        asunto: `Solicitud de aclaración ${numero}`,
        cuerpo: texto,
        html,
        adjuntos,
      });
    } catch (err) {
      console.error('No se pudo enviar la solicitud de aclaración:', err.message);
      // 500, NO 502/503/504: nginx (frontend/nginx.conf.template) intercepta
      // esos tres códigos y los reemplaza por la página de mantenimiento
      // estática — un fallo real de este endpoint (SMTP mal configurado, no
      // una caída del backend) quedaría disfrazado de 'sitio caído'.
      return res.status(500).json({ error: 'No se pudo enviar tu solicitud. Intenta de nuevo en unos minutos.' });
    }

    res.json({ ok: true, numero });
  })
);

// ---------- Tickets (comprobantes de compra para facturar) ----------
// Requieren sesion de usuario. Un ticket siempre queda asociado al RFC de
// la sesion que lo sube — nunca se manda un RFC distinto en el cuerpo de
// la peticion, precisamente para que sea imposible generar una solicitud a
// nombre de otro RFC.

function generarFolio(id) {
  return `TK-${String(id).padStart(6, '0')}`;
}

// Placeholder de INSERT para columnas UNIQUE de folio (tickets.folio,
// ordenes_compra.numero_compra, folios_conciliacion.folio, pedidos.folio):
// el patrón real es INSERT con un placeholder -> UPDATE al folio real una
// vez conocido el id autoincremental. Un literal fijo ('TEMP') revienta
// con 'Duplicate entry' en cuanto 2 inserciones caen en la misma ventana
// de milisegundos entre el INSERT y el UPDATE (confirmado real, prueba de
// carga del 23 dic 2026 contra producción, 247 errores 500 reproducidos a
// 1000 clientes concurrentes) — nunca hace falta volumen artificial para
// que ocurra, basta con 2 cajeros cobrando al mismo tiempo. Cada llamada
// debe ser única, nunca el mismo valor para dos inserciones distintas.
// EXACTO 10 caracteres hex (crypto.randomBytes(5)) a propósito: la
// columna más angosta de las 4 que usan este placeholder es
// folios_conciliacion.folio VARCHAR(10) — un primer intento con prefijo
// "TEMP-" + timestamp reventó real en producción con "Data too long for
// column 'numero_compra'" en cuanto se desplegó (24 dic 2026), detectado
// de inmediato re-corriendo la misma prueba de carga. Nunca alargar este
// formato sin revisar el ancho de las 4 columnas primero.
function folioTemporalUnico() {
  return crypto.randomBytes(5).toString('hex');
}

// Identificador único de cada orden de compra ("No. Compra"), mismo
// patrón que el folio de tickets pero con su propio prefijo.
function generarNumeroCompra(id) {
  return `OC-${String(id).padStart(6, '0')}`;
}

// Punto 342: folio corto de conciliación de transferencias — mismo
// patrón que generarFolio/generarNumeroCompra (AUTO_INCREMENT + relleno
// con ceros), pero SIN guion y con el prefijo configurable de 2 letras
// (folio_conciliacion_prefijo), en vez de un prefijo fijo — ej. "CV0047".
function generarFolioConciliacion(prefijo, id) {
  return `${prefijo}${String(id).padStart(4, '0')}`;
}

// Quién registró una venta (punto 320) — para reportes/aclaraciones, NUNCA
// se muestra en la sección de Ventas. Prioridad explícita para cuentas
// administrador/fiscal/ventas (mecanismo "perfil_bd"): nombre real (Mi
// Cuenta) primero, correo si no lo capturó — JAMÁS su "rfc" (que para
// estos 3 perfiles es solo un nombre de usuario de login, no una
// identidad fiscal, ver server.js donde se crea el usuario). Para
// ADMIN_USERS/usuario compartido de sucursal/credencial API, ya es un
// identificador propio (no hay "rfc" que ocultar), se usa tal cual.
function resolverCreadoPorVenta(req) {
  if (req.adminMecanismo === 'perfil_bd') {
    const nombre = (req.adminNombre || '').trim();
    if (nombre) return nombre;
    return req.adminEmail || null;
  }
  return req.adminUser || null;
}

// Detecta la URL base del portal (protocolo + dominio) a partir de la
// propia petición entrante, en vez de depender de una variable de entorno
// fija — así los enlaces en los correos (invitación al crear un usuario,
// aviso de nuevo ticket al contador) funcionan igual en desarrollo local,
// por IP de red local, o en producción con dominio real y HTTPS. Requiere
// `app.set('trust proxy', 1)` (ver arriba) para que `req.protocol`
// refleje el protocolo real detrás de nginx. Devuelve cadena vacía si por
// alguna razón no se pudo detectar el host, para que el llamador pueda
// omitir el enlace en vez de mandar una URL rota.
// Multi-tenant: si la petición ya resolvió un tenant (req.tenant, puesto
// por resolverTenantMiddleware), la URL pública real de ese tenant es
// SIEMPRE .../<slug>, no la raíz — las rutas del frontend para un tenant
// viven ahí (nginx + resolverTenantMiddleware ya sirven /<slug>/login,
// /<slug>/admin, etc. de punta a punta, ver PROJECT_STATE.md segmento 4).
// Antes de este fix, todo enlace armado con esta función (invitación,
// notificación de ticket nuevo, correo de venta) llegaba SIN el slug en
// instalaciones con tenant — un bug real, no solo de recuperación de
// contraseña (corregido aquí una sola vez para los 5 llamadores).
// Hallazgo C-03 (sonar.html, 2026-10-13): sin validar, un Host falsificado
// (p. ej. "atacante.com") hace que detectarUrlPortal() arme un enlace de
// recuperación de contraseña (u otros correos) apuntando al dominio del
// atacante — el correo real sale a la víctima, pero el link roba el
// token. ALLOWED_HOSTS es opt-in a propósito: sin configurarlo, el
// comportamiento sigue siendo exactamente el de antes (confía en el Host
// de la petición) para no romper dev local/LAN sin configuración extra,
// tal como está documentado arriba; al definirlo (obligatorio antes de
// un despliegue real), cualquier Host que no esté en la lista se
// rechaza — mismo criterio de "cadena vacía = el llamador omite el
// enlace" que ya tenía la función.
function hostPermitido(host) {
  const lista = process.env.ALLOWED_HOSTS && process.env.ALLOWED_HOSTS.trim();
  if (!lista) return true; // sin configurar: comportamiento de siempre (dev-friendly)
  const permitidos = lista.split(',').map((h) => h.trim().toLowerCase()).filter(Boolean);
  return permitidos.includes(String(host).toLowerCase());
}

function detectarUrlPortal(req) {
  const host = req.get('host');
  if (!host || !hostPermitido(host)) return '';
  const base = `${req.protocol}://${host}`;
  const slug = req.tenant && req.tenant.slug;
  return slug ? `${base}/${slug}` : base;
}

// Mismo cálculo de ordenes_compra_habilitado, usado en los 3 sitios que
// lo leen (validación real al subir ticket, config pública de
// tickets.html, y la tarjeta "Configuraciones fiscales" de /admin) —
// nunca confiar solo en lo guardado: si el PLAN del tenant no incluye
// Ventas (req.tenant.ventasHabilitado === false), nunca puede existir una
// orden real que verificar, así que el efectivo siempre es false sin
// importar lo que quedó guardado en configuracion_global (bug real
// reportado: Clarvo Solicita, sin Ventas, dejaba el switch en su default
// `true` y bloqueaba TODA solicitud de factura con "No se encuentra
// registrada la venta para facturar"). Sin tenant (sitio base) no hay
// techo de plan que aplicar, se respeta el valor guardado tal cual.
function ordenesCompraEfectivo(req, configGlobal) {
  if (req.tenant && req.tenant.ventasHabilitado === false) return false;
  return Boolean(configGlobal.ordenes_compra_habilitado);
}

// Opciones válidas del dropdown "Tipo de pago" al subir un ticket. Se
// guardan como "slug" en la base de datos (ver CHECK chk_tickets_tipo_pago
// en backend/db.js); las etiquetas en español son solo para mensajes de
// error del backend — el frontend tiene su propia copia para mostrar el
// dropdown, ya que no hay un endpoint dedicado para esto (son fijas, a
// diferencia del catálogo de Uso de CFDI, que sí se sincroniza con el SAT).
const TIPOS_PAGO = {
  efectivo: 'Pago en efectivo',
  transferencia: 'Pago con transferencia',
  tarjeta_debito: 'Pago con tarjeta de débito',
  tarjeta_credito: 'Pago con tarjeta de crédito',
  otro: 'Otro',
};

// Límites de período por zona horaria: `limitesDia()` (punto 362, tarjetas
// de Inicio) y `limitesMes()` (resumen de KPIs de Gastos y resumen
// financiero) viven en utils/limitesPeriodo.js y devuelven DOS familias de
// valores — `instantes` (Date en UTC para columnas DATETIME) y `fechas`
// ("YYYY-MM-DD" locales para columnas DATE como gastos.fecha). Usar la
// equivocada corre la ventana 6 h y saca de "hoy" todo lo de after de 18:00.

// Etiqueta corta en español ("Ene", "Feb", …) para una llave "YYYY-MM" —
// usada por el resumen financiero para la serie mensual de la gráfica.
function etiquetaMes(llave) {
  const [anio, mes] = llave.split('-').map(Number);
  const fecha = new Date(Date.UTC(anio, mes - 1, 1));
  const corta = new Intl.DateTimeFormat('es-MX', { month: 'short', timeZone: 'UTC' }).format(fecha).replace('.', '');
  return corta.charAt(0).toUpperCase() + corta.slice(1);
}

app.post('/api/tickets', requireUserAuth, requiereFacturacionActiva, requiereRfcReal, submitLimiter, (req, res) => {
  subirConTenant(uploadImagen, 'imagen', req, res, async (err) => {
    if (err) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(413).json({
          error: `La imagen excede el tamaño máximo permitido de ${IMAGEN_MAX_MB_MAX} MB.`,
        });
      }
      if (err.message === 'TIPO_NO_PERMITIDO') {
        return res.status(400).json({ error: 'Solo se aceptan imágenes en formato JPG, PNG o WEBP.' });
      }
      console.error('Error al subir el ticket:', err);
      return res.status(400).json({ error: 'No se pudo procesar la imagen.' });
    }

    try {
      if (!req.file) {
        return res.status(400).json({ error: 'Debes adjuntar una foto o imagen del ticket.' });
      }

      // Punto 370: uploadImagen acepta hasta el techo de seguridad
      // genérico (IMAGEN_MAX_MB_MAX); el máximo REAL configurable desde
      // /control se valida aquí a mano, igual que marca-logo/favicon.
      const imagenMaxMbTicket = await obtenerImagenMaxMbCacheado();
      if (req.file.size > imagenMaxMbTicket * 1024 * 1024) {
        return res.status(413).json({
          error: `La imagen excede el tamaño máximo permitido de ${imagenMaxMbTicket} MB.`,
        });
      }

      // Punto 347: cuota de disco impuesta desde /control — mismo criterio
      // que la imagen de producto de Inventarios y la constancia de
      // /api/registro (usa SIEMPRE el caché, nunca mide en vivo; sin cuota
      // o sin caché todavía nunca bloquea).
      if (
        req.tenant &&
        req.tenant.discoCuotaMb != null &&
        req.tenant.discoBytesUsadosCache != null &&
        req.tenant.discoBytesUsadosCache >= req.tenant.discoCuotaMb * 1024 * 1024
      ) {
        return res.status(413).json({
          error: 'DISCO_CUOTA_EXCEDIDA',
          mensaje: 'Esta empresa ya alcanzó su cuota de espacio — contacta a soporte para ampliarla.',
        });
      }

      // Sin una constancia de situación fiscal activa para este RFC, no hay
      // correo al que avisarle al cliente cuando su factura esté lista (ver
      // notificarFacturaListaAlCliente más abajo, que depende de
      // registros.email). Por eso esto SÍ se rechaza del lado del
      // servidor, y no solo se advierte en la interfaz: el aviso emergente
      // de tickets.html es una ayuda para que el cliente lo sepa antes de
      // llenar el formulario, pero la regla real vive aquí.
      const [registroDelRfc] = await pool.query(
        'SELECT id FROM registros WHERE rfc = ? AND eliminado_en IS NULL LIMIT 1',
        [req.userRfc]
      );
      if (registroDelRfc.length === 0) {
        return res.status(400).json({
          error: 'Antes de subir un ticket, necesitamos tu constancia de situación fiscal. Súbela desde "Subir constancia de situación fiscal" en tu tablero.',
          codigo: 'SIN_CONSTANCIA',
        });
      }

      const body = req.body || {};

      // Todo este bloque (verificación de No. Compra + fecha + hora +
      // total, y el vínculo del ticket con su orden) solo aplica si
      // "Orden de compra" está habilitada globalmente — con el
      // interruptor apagado, un ticket se acepta sin estos cuatro
      // campos, igual que funcionaba la app antes de que existiera esta
      // funcionalidad. `ordenCompraId` se queda en null en ese caso (la
      // columna `tickets.orden_compra_id` ya es NULL-able desde que se
      // creó, así que no hace falta ningún cambio de esquema para esto).
      const configGlobalTicket = await getConfiguracionGlobal();
      let ordenCompraId = null;

      if (ordenesCompraEfectivo(req, configGlobalTicket)) {
        // Verificación contra la orden de compra: el cliente debe capturar
        // el No. Compra, fecha, hora y total exactamente como le llegaron
        // en el correo de confirmación cuando el administrador registró su
        // orden — así se confirma que en verdad hay una compra registrada
        // antes de aceptar el ticket para facturar. Los cuatro son
        // obligatorios (no configurables como uso_cfdi/tipo_pago/
        // comentarios, ya que esta validación es la razón de ser de este
        // flujo, no un campo opcional más).
        //
        // La fecha/hora se EXTRAEN del texto capturado (con una expresión
        // regular sin anclar al inicio/fin), en vez de exigir que la
        // cadena completa coincida exactamente — copiar y pegar desde un
        // correo (sobre todo uno HTML) puede traer espacios extra,
        // espacios de no separación (NBSP) invisibles, o — en correos
        // enviados antes de esta corrección — la fecha y la hora juntas en
        // un solo valor ("24/jul/2026 09:30:45"). Si el cliente pega ese
        // valor completo en el campo "Fecha", igual se reconoce el
        // fragmento de fecha válido dentro, en vez de rechazarlo solo por
        // traer texto de más.
        // La fecha y la hora se leen con `sanitizeTextoLibre` (sin
        // `validator.escape()`), NO con `sanitizeText` — este último
        // convierte "/" en la entidad HTML "&#x2F;" (pensado para texto
        // que se va a mostrar dentro de una página HTML propia, donde eso
        // sí hace falta), lo que corrompía por completo el formato de la
        // fecha ("24/jul/2026" → "24&#x2F;jul&#x2F;2026") ANTES de que la
        // expresión regular de abajo la evaluara — sin importar qué tan
        // bien escrita estuviera la fecha, nunca iba a coincidir. Es el
        // mismo criterio que ya usa el asunto/cuerpo de un correo (ver
        // sanitizeTextoLibre más arriba): la extracción por expresión
        // regular de más abajo ya limita el resultado final a un juego de
        // caracteres seguro (dígitos, letras y "/"), así que no hace falta
        // el escape de `sanitizeText` para este campo en particular.
        const numeroCompra = sanitizeText(body.numero_compra, 20).toUpperCase();
        const fechaCompraCruda = sanitizeTextoLibre(body.fecha_compra, 40);
        const horaCompraCruda = sanitizeTextoLibre(body.hora_compra, 40);
        const totalCompra = Number(body.total_compra);

        if (!numeroCompra) {
          return res.status(400).json({ error: 'El número de venta es obligatorio.' });
        }

        const matchFecha = fechaCompraCruda.match(/\d{2}\/[a-záéíóúñ]{3}\/\d{4}/i);
        if (!matchFecha) {
          return res.status(400).json({ error: 'La fecha de venta debe tener el formato dd/mmm/aaaa (ej. 24/jul/2026).' });
        }
        const fechaCompraTexto = matchFecha[0];

        const matchHora = horaCompraCruda.match(/([01]\d|2[0-3]):[0-5]\d:[0-5]\d/);
        if (!matchHora) {
          return res.status(400).json({ error: 'La hora de venta debe tener el formato HH:mm:ss (ej. 09:30:45).' });
        }
        const horaCompraTexto = matchHora[0];

        if (!Number.isFinite(totalCompra) || totalCompra <= 0) {
          return res.status(400).json({ error: 'El total de la venta debe ser un número mayor a cero.' });
        }

        // Un solo mensaje genérico para cualquier discrepancia (no se
        // encontró el número de compra, o sí se encontró pero la fecha/
        // hora/total no coinciden) — a propósito, para no revelar cuál
        // dato en particular está mal y facilitar que alguien adivine una
        // combinación válida por partes.
        const MENSAJE_COMPRA_NO_ENCONTRADA = 'No se encuentra registrada la venta para facturar.';

        const [ordenesCoincidentes] = await pool.query(
          'SELECT * FROM ordenes_compra WHERE numero_compra = ? AND eliminado_en IS NULL LIMIT 1',
          [numeroCompra]
        );
        if (ordenesCoincidentes.length === 0) {
          return res.status(400).json({ error: MENSAJE_COMPRA_NO_ENCONTRADA, codigo: 'COMPRA_NO_ENCONTRADA' });
        }
        const ordenCompra = ordenesCoincidentes[0];

        // La fecha/hora de la orden se guarda en UTC — se le da formato con
        // la MISMA zona horaria configurada actualmente (ver
        // formatearFechaHoraMexico), igual que se hizo al mostrarla en el
        // correo de confirmación, para comparar exactamente lo mismo que
        // el cliente vio ahí.
        const fechaOrdenFormateada = formatearFechaHoraMexico(
          new Date(`${String(ordenCompra.fecha_compra).replace(' ', 'T')}Z`),
          configGlobalTicket.zona_horaria
        );

        const coincideFecha = fechaOrdenFormateada.fecha.toLowerCase() === fechaCompraTexto.toLowerCase();
        const coincideHora = fechaOrdenFormateada.hora === horaCompraTexto;
        const coincideTotal = Math.abs(Number(ordenCompra.total) - totalCompra) < 0.005; // tolerancia de medio centavo por redondeo

        if (!coincideFecha || !coincideHora || !coincideTotal) {
          return res.status(400).json({ error: MENSAJE_COMPRA_NO_ENCONTRADA, codigo: 'COMPRA_NO_ENCONTRADA' });
        }

        // Cuentas por cobrar (§ regla de negocio, ver PROJECT_STATE.md): una
        // venta con saldo pendiente no se puede facturar todavía. estado_pago
        // solo avanza pendiente -> pagada (ver PUT /:id/cobro), nunca al
        // revés, así que no hace falta revalidar esto de nuevo más adelante
        // (ej. al subir la factura desde /admin) — si el ticket llegó a
        // crearse es porque en ese momento la venta ya estaba pagada, y no
        // hay forma de que deje de estarlo después.
        if (ordenCompra.estado_pago === 'pendiente') {
          return res.status(400).json({
            error: 'Esta venta tiene saldo pendiente por cobrar. No se puede facturar hasta liquidar el pago completo.',
            codigo: 'PAGO_PENDIENTE',
          });
        }

        // No se puede volver a facturar la misma orden de compra. Se
        // considera "ya facturada" leyendo `facturado_en` (hecho
        // histórico permanente en la propia orden, ver bug corregido
        // 2026-09-02) — antes se buscaba un ticket 'listo' en vivo, que
        // dejaba de encontrarse en cuanto la retención lo purgaba,
        // permitiendo re-facturar una orden que sí ya se había facturado.
        if (ordenCompra.facturado_en) {
          return res.status(400).json({
            error: 'Esa venta ya fue facturada.',
            codigo: 'COMPRA_YA_FACTURADA',
          });
        }

        ordenCompraId = ordenCompra.id;
      }

      const usoCfdi = sanitizeText(body.uso_cfdi, 10).toUpperCase();
      const tipoPago = sanitizeText(body.tipo_pago, 30).toLowerCase();
      const tipoPagoOtro = sanitizeText(body.tipo_pago_otro, 100);
      const comentarios = sanitizeText(body.comentarios, 1000);

      // Se reutiliza la misma configuracion de "campos obligatorios" que ya
      // usa el formulario de constancia, para que el Uso de CFDI se
      // comporte de forma consistente en toda la app (un solo lugar donde
      // el administrador decide si es obligatorio u opcional).
      const camposObligatoriosTicket = await getCamposObligatorios();
      const usosCfdiVigentesTicket = await getUsosCfdi();
      if (usoCfdi && !usosCfdiVigentesTicket.some((u) => u.clave === usoCfdi)) {
        return res.status(400).json({ error: 'El Uso de CFDI seleccionado no es válido.' });
      }
      if (camposObligatoriosTicket.uso_cfdi && !usoCfdi) {
        return res.status(400).json({ error: 'El Uso de CFDI es obligatorio.' });
      }
      // Tipo de pago: si se manda, debe ser una de las 5 opciones del
      // dropdown (mismas que valida el CHECK de la base de datos),
      // incluyendo "otro". Puede ser obligatorio u opcional, según la
      // misma configuración de "campos obligatorios" del panel (igual que
      // Uso de CFDI). Si se elige específicamente "otro", el campo de
      // especificación SÍ es obligatorio sin importar esa configuración —
      // "otro" sin ningún detalle no le sirve de nada al administrador.
      if (tipoPago && !Object.prototype.hasOwnProperty.call(TIPOS_PAGO, tipoPago)) {
        return res.status(400).json({ error: 'Selecciona un tipo de pago válido.' });
      }
      if (camposObligatoriosTicket.tipo_pago && !tipoPago) {
        return res.status(400).json({ error: 'El tipo de pago es obligatorio.' });
      }
      if (tipoPago === 'otro' && !tipoPagoOtro) {
        return res.status(400).json({ error: 'Especifica el tipo de pago.' });
      }
      if (camposObligatoriosTicket.comentarios && !comentarios) {
        return res.status(400).json({ error: 'Los comentarios son obligatorios.' });
      }

      req.file.originalname = Buffer.from(req.file.originalname, 'latin1').toString('utf8');

      const realMime = detectRealImageMimeType(req.file.buffer);
      if (!realMime || !ALLOWED_IMAGE_MIME_TYPES.has(realMime)) {
        return res.status(400).json({ error: 'El contenido del archivo no coincide con una imagen válida.' });
      }

      const extensiones = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' };
      const storedFilename = `${crypto.randomUUID()}${extensiones[realMime] || ''}`;
      await storage.guardarArchivo(storage.prefijoTenant(req), 'tickets', storedFilename, req.file.buffer, realMime);
      ajustarUsoDisco(req.tenant, req.file.buffer.length);

      const ahora = new Date();
      const [resultado] = await pool.query(
        `INSERT INTO tickets
          (folio, rfc, uso_cfdi, tipo_pago, tipo_pago_otro, comentarios, orden_compra_id, imagen_nombre_original, imagen_nombre_guardado, imagen_mime, imagen_tamano_bytes,
           estatus, creado_en, actualizado_en)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pendiente', ?, ?)`,
        [
          folioTemporalUnico(), // se reemplaza abajo una vez que conocemos el id autoincremental
          req.userRfc,
          usoCfdi || null,
          tipoPago || null,
          tipoPago === 'otro' ? tipoPagoOtro : null,
          comentarios || null,
          ordenCompraId,
          req.file.originalname.slice(0, 255),
          storedFilename,
          realMime,
          req.file.size,
          ahora,
          ahora,
        ]
      );

      const folio = generarFolio(resultado.insertId);
      await pool.query('UPDATE tickets SET folio = ? WHERE id = ?', [folio, resultado.insertId]);

      // Notifica al contador del RFC (si tiene correo configurado) de que
      // hay un ticket nuevo para facturar. No se espera (await) a que
      // termine ni se deja que una falla aquí afecte la respuesta al
      // usuario — el ticket ya se guardó correctamente sin importar si el
      // correo se pudo enviar o no. Si no hay correo de contador
      // configurado para este RFC, el administrador lo verá reflejado en
      // GET /api/admin/tickets/pendientes-sin-contador la próxima vez que
      // inicie sesión.
      const urlPortalTicket = detectarUrlPortal(req);
      (async () => {
        const configGlobalContador = await getConfiguracionGlobal();
        await notificarNuevoTicketAlContador(
          req.userRfc,
          folio,
          urlPortalTicket,
          marcaDelTenant(req),
          logoUrlDelTenant(req, urlPortalTicket, configGlobalContador),
          coloresCorreoTenant(req)
        );
      })().catch((err) => {
        console.error('No se pudo notificar el nuevo ticket al contador:', err.message);
      });

      res.status(201).json({
        ok: true,
        folio,
        mensaje: `Tu ticket se registró correctamente. Guarda tu folio ${folio} para darle seguimiento.`,
      });
    } catch (innerErr) {
      console.error('Error al guardar el ticket:', innerErr);
      res.status(500).json({ error: 'Ocurrió un error interno. Intenta de nuevo.' });
    }
  });
});

// Logo para el correo de confirmación de orden de compra, con diseño de
// "ticket". Parametrizado: si en el futuro se agrega una pantalla en el
// panel para subir/capturar un logo real (ver logo_url en
// getConfiguracionGlobal, backend/utils/config.js), esta función ya está
// lista para usarlo — por ahora, sin esa configuración todavía, genera un
// logo de texto simple (nada que dependa de alojar/servir una imagen).
// `marca` (segmento "marca" de control): si el tenant definió su marca,
// se usa en el `alt` de la imagen y en el logo de texto; si no, cae al
// nombre por defecto de la app.
// Punto 244 (mapeo con CLARVO_Planes.md): "marcaLookfeelHabilitado"
// (apagable desde /control) es el gate real de marca+Look & Feel — con
// el switch apagado, se cae a la identidad CLARVO por defecto aunque el
// tenant tenga marca/tema_json capturados en la fila.
function marcaLookfeelHabilitadoDelTenant(req) {
  return !req || !req.tenant || req.tenant.marcaLookfeelHabilitado !== false;
}

function marcaDelTenant(req) {
  if (!marcaLookfeelHabilitadoDelTenant(req)) return MARCA_DEFECTO;
  return (req && req.tenant && req.tenant.marca) || MARCA_DEFECTO;
}

// Color de marca para los correos homologados (ver construirCorreoBase):
// reutiliza el mismo Look & Feel que ya edita cada tenant desde /control
// (segmento 105, tema_json.colores.accentDark/accent, ya validado contra
// contraste WCAG AA para texto blanco sobre ellos) — cero UI nueva, cero
// columna nueva. Sin tema personalizado (o si el JSON guardado no trae
// esos dos colores), cae al navy/cyan de CLARVO, igual que ya hace el
// ticket de venta.
function coloresCorreoTenant(req) {
  let tema = null;
  try {
    if (marcaLookfeelHabilitadoDelTenant(req) && req && req.tenant && req.tenant.temaJson) {
      tema = parsearTemaDesdeFila({ tema_json: req.tenant.temaJson, slug: req.tenant.slug });
    }
  } catch (err) {
    tema = null; // tema_json corrupto: se degrada al color por defecto, nunca rompe el correo
  }
  const colores = (tema && tema.colores) || {};
  return {
    primario: colores.accentDark || '#03285B',
    acento: colores.accent || '#05DBF2',
  };
}

// Misma resolución de logo que ya usa la confirmación de venta (logo del
// tenant si configuró uno en "Marca"; si no, el logo global de la
// configuración fiscal) — extraída aquí para no repetirla en cada correo
// nuevo que se homologa al mismo diseño.
function logoUrlDelTenant(req, urlPortal, configGlobal) {
  const marcaLogoUrl = marcaLookfeelHabilitadoDelTenant(req) && req && req.tenant && req.tenant.marcaLogoUrl;
  if (marcaLogoUrl && urlPortal) return `${urlPortal}${marcaLogoUrl}`;
  return (configGlobal && configGlobal.logo_url) || null;
}

// Intenta leer una línea "N x Concepto ($X.XX c/u)" (el mismo formato
// exacto que arma frontend/admin.js:textoProductoOrden()) de vuelta a sus
// 3 valores — regex idéntica a la del frontend
// (parsearProductoDeLinea(), usada ahí para el modal de detalle y el
// ticket de impresión), duplicada aquí a propósito porque backend/ y
// frontend/ no comparten código. Si la línea no sigue ese formato
// (concepto capturado a mano), regresa null.
function parsearLineaProductoVenta(linea) {
  const match = linea.match(/^(\d+)\s*x\s*(.+?)\s*\(\$([\d,]+\.\d{2})\s*c\/u\)$/i);
  if (!match) return null;
  const [, cantidadTexto, nombre, precioTexto] = match;
  const cantidadItem = Number(cantidadTexto);
  const precioUnitario = Number(precioTexto.replace(/,/g, ''));
  return { cantidad: cantidadItem, nombre, precioUnitario, subtotal: Math.round(cantidadItem * precioUnitario * 100) / 100 };
}

// Separa el `concepto` del ticket en productos individuales cuando TODAS
// sus líneas siguen el formato de arriba — igual de estricto que
// `todosParsearon` del frontend: con una sola línea capturada a mano
// (concepto libre, sin ese formato), se cae al renglón de texto plano de
// siempre en vez de mostrar una lista a medias.
function parsearProductosVenta(concepto) {
  const lineas = String(concepto || '')
    .replace(/\r/g, '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  if (!lineas.length) return null;
  const productos = lineas.map(parsearLineaProductoVenta);
  return productos.every((p) => p !== null) ? productos : null;
}

// Renglón de producto del ticket de venta (punto 560, propuesta "02" del
// Artifact de 10 opciones — línea de partida con precio unitario, estilo
// Stripe): nombre en negritas arriba, "cantidad × precio unitario" en
// gris debajo, importe de esa línea alineado a la derecha — en vez del
// párrafo único que concatenaba todos los productos sin separación.
function filaProductoVentaHtml(p) {
  return `
    <tr>
      <td style="padding:7px 0;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
          <tr>
            <td style="font-family:'Inter',-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif; font-size:13.5px; font-weight:bold; color:#0B1320;">${escapeHtmlCorreo(p.nombre)}</td>
            <td style="font-family:'Inter',-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif; font-size:13.5px; font-weight:bold; color:#0B1320; text-align:right; white-space:nowrap;">$${p.subtotal.toFixed(2)}</td>
          </tr>
          <tr>
            <td colspan="2" style="font-family:'Inter',-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif; font-size:12px; color:#8A93A3; padding-top:1px;">${p.cantidad} &times; $${p.precioUnitario.toFixed(2)} c/u</td>
          </tr>
        </table>
      </td>
    </tr>`;
}

// Arma el correo de confirmación de una orden de compra, con diseño
// tipo "ticket" (recibo) — pensado para que el cliente lo identifique de
// un vistazo como comprobante, guarde el No. Compra, y sepa exactamente
// qué sigue: entrar al portal y subir su ticket para pedir la factura.
// Devuelve tanto la versión HTML (el ticket en sí) como una versión de
// texto plano equivalente (ver la nota en utils/email.js sobre por qué
// siempre se manda ambas).
function construirCorreoOrdenCompra({ numeroCompra, fechaFormateada, concepto, cantidad, ivaPorcentaje, total, descuentoPorcentaje, descuentoMonto, email, urlPortal, logoUrl, marca, cuerpoVenta, metodoPago, folioConciliacion }) {
  const enlaceLogin = urlPortal ? `${urlPortal}/login` : '';
  const logo = logoTicketHtml(logoUrl, marca);
  const filaTicket = filaCorreoTabla;
  // Punto 560: línea de partida por producto cuando el concepto trae
  // productos en el formato de siempre; si no, el mismo renglón
  // "Concepto" de texto plano de antes — nunca una lista a medias.
  const productosVenta = parsearProductosVenta(concepto);
  const filaConceptoHtml = productosVenta
    ? productosVenta.map(filaProductoVentaHtml).join('')
    : filaTicket('Concepto', escapeHtmlCorreo(concepto));
  const filaConceptoTexto = productosVenta
    ? productosVenta.map((p) => `${p.cantidad} x ${p.nombre} ($${p.precioUnitario.toFixed(2)} c/u): $${p.subtotal.toFixed(2)}`).join('\n') + '\n'
    : `Concepto: ${concepto}\n`;
  // Punto 227: "Cantidad" en este correo YA es el subtotal neto (con el
  // descuento aplicado, si hubo uno) — la fila de descuento es solo
  // informativa, no cambia el cálculo del Total que el cliente debe
  // capturar al pedir su factura.
  const filaDescuentoHtml = descuentoPorcentaje
    ? filaTicket(`Descuento (${descuentoPorcentaje}%)`, `-$${descuentoMonto.toFixed(2)} MXN`)
    : '';
  const filaDescuentoTexto = descuentoPorcentaje
    ? `Descuento (${descuentoPorcentaje}%): -$${descuentoMonto.toFixed(2)} MXN\n`
    : '';

  // Punto 342: bloque destacado del folio de conciliación — solo cuando
  // el método de pago fue "transferencia" y ya se generó un folio real
  // (ver POST /admin/folios-conciliacion). Mismo tono cian que ya usa el
  // resto del correo (degradado del encabezado), para que se note sin
  // competir con el TOTAL.
  const bloqueConceptoHtml = metodoPago === 'transferencia' && folioConciliacion
    ? `
      <tr>
        <td style="padding:0 28px 20px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#E6F1F8; border-radius:10px;">
            <tr>
              <td style="padding:14px 16px; text-align:center;">
                <p style="margin:0 0 3px; font-size:11.5px; color:#5B6472;">Concepto para tu transferencia</p>
                <p style="margin:0; font-size:19px; font-weight:bold; letter-spacing:0.04em; color:#0B1320; font-family:'Inter',-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">${escapeHtmlCorreo(folioConciliacion)}</p>
              </td>
            </tr>
          </table>
        </td>
      </tr>`
    : '';
  const bloqueConceptoTexto = metodoPago === 'transferencia' && folioConciliacion
    ? `Concepto para tu transferencia: ${folioConciliacion}\n\n`
    : '';

  const html = `
<!DOCTYPE html>
<html lang="es">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>
<body style="margin:0; padding:24px 12px; background:#F4F6FA; font-family:'Inter',-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px; margin:0 auto;">
    <tr>
      <td style="text-align:center; padding-bottom:18px;">
        ${logo.html}
      </td>
    </tr>
    <tr>
      <td>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#ffffff; border:1px dashed #C7CDD9; border-radius:12px; box-shadow:0 2px 14px rgba(11,19,32,0.10);">
          <tr>
            <td style="height:4px; line-height:4px; font-size:0; background:#03285B; background:linear-gradient(90deg,#03285B 0%,#2F6FED 55%,#05DBF2 100%); border-radius:11px 11px 0 0;">&nbsp;</td>
          </tr>
          <tr>
            <td style="padding:24px 28px 6px; text-align:center;">
              <p style="margin:0; font-size:12px; letter-spacing:0.12em; text-transform:uppercase; color:#5B6472;">Venta</p>
              <p style="margin:6px 0 0; font-size:22px; font-weight:bold; color:#0B1320; font-family:'Inter',-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">${escapeHtmlCorreo(numeroCompra)}</p>
            </td>
          </tr>
          <tr>
            <td style="padding:14px 28px 0;">
              <div style="border-top:1px dashed #DCE2EC;"></div>
            </td>
          </tr>
          <tr>
            <td style="padding:16px 28px 24px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                ${filaTicket('Fecha', escapeHtmlCorreo(fechaFormateada.fecha))}
                ${filaTicket('Hora', escapeHtmlCorreo(fechaFormateada.hora))}
              </table>
              <div style="border-top:1px dashed #DCE2EC; margin:10px 0;"></div>
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                ${filaConceptoHtml}
              </table>
              <div style="border-top:1px dashed #DCE2EC; margin:10px 0;"></div>
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                ${filaTicket('Cantidad', `$${cantidad.toFixed(2)} MXN`)}
                ${filaDescuentoHtml}
                ${filaTicket(`IVA (${ivaPorcentaje}%)`, `$${(total - cantidad).toFixed(2)} MXN`)}
              </table>
              <div style="border-top:1px dashed #DCE2EC; margin:10px 0;"></div>
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                ${filaTicket('TOTAL A FACTURAR', `$${total.toFixed(2)} MXN`, true)}
              </table>
              <div style="border-top:1px dashed #DCE2EC; margin:10px 0;"></div>
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                ${filaTicket('Correo', escapeHtmlCorreo(email))}
              </table>
            </td>
          </tr>
          ${bloqueConceptoHtml}
        </table>
      </td>
    </tr>
    <tr>
      <td style="padding:22px 10px 0;">
        ${formatearParrafosCuerpo(aplicarPlantilla(cuerpoVenta, { numero_venta: numeroCompra }))
          .map((p) => `<p style="margin:0 0 14px; font-size:14.5px; line-height:1.55; color:#2A3342;">${p}</p>`)
          .join('')}
        ${enlaceLogin ? `
        <table role="presentation" cellpadding="0" cellspacing="0" style="margin:22px auto;">
          <tr>
            <td style="border-radius:8px; background:#03285B;">
              <a href="${enlaceLogin}" style="display:inline-block; padding:12px 28px; font-size:14.5px; font-weight:bold; color:#ffffff; text-decoration:none; border-radius:8px;">Iniciar sesión y solicitar mi factura</a>
            </td>
          </tr>
        </table>` : ''}
        <p style="margin:18px 0 0; font-size:12.5px; line-height:1.5; color:#8A93A3; text-align:center;">Si no esperabas este correo, contacta a tu administrador. Portal Clarvo tu negocio en orden.</p>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const texto =
    `VENTA — ${numeroCompra}\n\n` +
    `Fecha: ${fechaFormateada.fecha}\n` +
    `Hora: ${fechaFormateada.hora}\n` +
    filaConceptoTexto +
    `Cantidad: $${cantidad.toFixed(2)} MXN\n` +
    filaDescuentoTexto +
    `IVA (${ivaPorcentaje}%): $${(total - cantidad).toFixed(2)} MXN\n` +
    `TOTAL A FACTURAR: $${total.toFixed(2)} MXN\n` +
    `Correo: ${email}\n\n` +
    bloqueConceptoTexto +
    `${String(aplicarPlantilla(cuerpoVenta, { numero_venta: numeroCompra }) ?? '')
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .join('\n\n')}\n\n` +
    (enlaceLogin ? `Inicia sesión aquí para solicitar tu factura: ${enlaceLogin}\n\n` : '') +
    `Si no esperabas este correo, contacta a tu administrador.`;

  return { html, texto, adjuntos: logo.adjunto ? [logo.adjunto] : [] };
}

// Envía el correo de confirmación al cliente cuando se registra una orden
// de compra. "Fire-and-forget", mismo criterio que el resto de los
// correos de esta app: si falla (SMTP sin configurar, etc.), la orden ya
// se guardó correctamente de todas formas.
async function enviarCorreoOrdenCompra(datos) {
  // Punto 335: mismo mecanismo de plantilla editable que el resto de
  // PLANTILLAS_CORREO (cuerpo_venta), aplicado a los 2 párrafos de este
  // correo — el diseño de recibo (tabla de datos, borde punteado) sigue
  // fijo, ver construirCorreoOrdenCompra.
  const configSmtpVenta = await getConfigSmtp();
  const cuerpoVenta = (configSmtpVenta && configSmtpVenta.cuerpo_venta) || DEFAULTS_SMTP.cuerpo_venta;
  const { html, texto, adjuntos } = construirCorreoOrdenCompra({ ...datos, cuerpoVenta });
  await enviarCorreo({
    destinatario: datos.email,
    asunto: `Confirmación de venta — ${datos.numeroCompra}`,
    cuerpo: texto,
    html,
    adjuntos,
  });
}

// Correo de invitación de un contacto de CRM sin cuenta de portal (punto
// en curso, propuesta "02" del Artifact de 5 opciones — beneficios del
// portal antes del botón). A diferencia de enviarInvitacionPortal() de
// abajo, este contacto NO tiene fila en `usuarios` todavía — nunca se le
// asigna contraseña desde el panel. El CTA manda al mismo formulario de
// autorregistro público que ya existe (`/login?panel=registro&email=...`,
// `POST /api/auth/registro`) — cero token nuevo, cero tabla nueva: el
// propio contacto crea su cuenta y contraseña, exactamente como pidió el
// usuario ("no me debe enviar a crear... se le manda correo directo").
function construirCorreoInvitacionCrmHtml({ nombre, logoUrl, marca, enlaceRegistro }) {
  const logo = logoTicketHtml(logoUrl, marca);
  const nombreSeguro = escapeHtmlCorreo(nombre || 'Hola');
  const beneficio = (texto) => `
    <tr>
      <td style="padding:5px 0; vertical-align:top; width:22px;">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#049FB8" style="display:block;"><path d="M20 6 9 17l-5-5" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
      </td>
      <td style="padding:5px 0 5px 9px; font-family:'Inter',-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif; font-size:12.5px; color:#2A3342;">${texto}</td>
    </tr>`;

  const html = `
<!DOCTYPE html>
<html lang="es">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>
<body style="margin:0; padding:24px 12px; background:#F4F6FA; font-family:'Inter',-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px; margin:0 auto;">
    <tr>
      <td style="text-align:center; padding-bottom:18px;">
        ${logo.html}
      </td>
    </tr>
    <tr>
      <td>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#ffffff; border:1px dashed #C7CDD9; border-radius:12px; box-shadow:0 2px 14px rgba(11,19,32,0.10);">
          <tr>
            <td style="height:4px; line-height:4px; font-size:0; background:#03285B; background:linear-gradient(90deg,#03285B 0%,#2F6FED 55%,#05DBF2 100%); border-radius:11px 11px 0 0;">&nbsp;</td>
          </tr>
          <tr>
            <td style="padding:24px 28px 6px; text-align:center;">
              <p style="margin:0; font-size:12px; letter-spacing:0.12em; text-transform:uppercase; color:#5B6472;">Invitación</p>
              <p style="margin:6px 0 0; font-size:20px; font-weight:bold; color:#0B1320;">Crea tu cuenta en el portal</p>
            </td>
          </tr>
          <tr>
            <td style="padding:16px 28px 4px;">
              <p style="margin:0 0 12px; font-size:13.5px; line-height:1.55; color:#2A3342;">${nombreSeguro}, ${escapeHtmlCorreo(marca)} te invita a crear tu cuenta en el portal. Con ella puedes:</p>
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                ${beneficio('Ver el historial completo de tus compras')}
                ${beneficio('Descargar tus facturas (CFDI) cuando las necesites')}
                ${beneficio('Dar seguimiento al estatus de tus pedidos')}
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:20px 10px 24px;">
              <table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 auto;">
                <tr>
                  <td style="border-radius:8px; background:#03285B;">
                    <a href="${enlaceRegistro}" style="display:inline-block; padding:12px 28px; font-size:14.5px; font-weight:bold; color:#ffffff; text-decoration:none; border-radius:8px;">Crear mi cuenta</a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </td>
    </tr>
    <tr>
      <td style="padding:18px 10px 0;">
        <p style="margin:0; font-size:12.5px; line-height:1.5; color:#8A93A3; text-align:center;">Si no esperabas este correo, puedes ignorarlo. Portal Clarvo tu negocio en orden.</p>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const texto =
    `CREA TU CUENTA EN EL PORTAL\n\n` +
    `${nombre || 'Hola'}, ${marca} te invita a crear tu cuenta en el portal. Con ella puedes:\n` +
    `- Ver el historial completo de tus compras\n` +
    `- Descargar tus facturas (CFDI) cuando las necesites\n` +
    `- Dar seguimiento al estatus de tus pedidos\n\n` +
    `Crea tu cuenta aquí: ${enlaceRegistro}\n\n` +
    `Si no esperabas este correo, puedes ignorarlo.`;

  return { html, texto, adjuntos: logo.adjunto ? [logo.adjunto] : [] };
}

// Envía la invitación al portal cuando el administrador crea una cuenta
// desde el panel (POST /api/admin/usuarios) — incluye el usuario (RFC o
// nombre de usuario) y la contraseña temporal, para que la persona pueda
// entrar de inmediato. Es "fire-and-forget": si el correo SMTP no está
// configurado o falla el envío, la cuenta ya se creó correctamente de
// todas formas (ver el llamador en POST /api/admin/usuarios).
const PERFIL_TEXTO = {
  cliente: 'Cliente',
  administrador: 'Administrador',
  fiscal: 'Fiscal',
};

async function enviarInvitacionPortal({ email, rfc, password, perfil, urlPortal, marca, logoUrl, colores }) {
  const perfilTexto = PERFIL_TEXTO[perfil] || perfil;
  const marcaCorreo = marca || MARCA_DEFECTO;
  // Punto 214: texto personalizable por el administrador (super), mismo
  // mecanismo que cuerpo_cliente — cae al default si no se configuró.
  const configSmtpCorreo = await getConfigSmtp();
  const cuerpoInvitacion = aplicarPlantilla(
    (configSmtpCorreo && configSmtpCorreo.cuerpo_invitacion) || DEFAULTS_SMTP.cuerpo_invitacion,
    { perfil: perfilTexto, usuario: rfc }
  );

  // El enlace depende del perfil, porque cada uno entra por un lugar
  // distinto: "cliente" usa el portal público (RFC + contraseña, cookie
  // de sesión, ruta /login); "administrador" y "fiscal" entran al panel
  // de administración (HTTP Basic Auth, ruta /admin) — mandarles un
  // enlace a /login sería incorrecto, ya que ese formulario no es por
  // donde ellos acceden. En ambos casos la URL base (protocolo + dominio)
  // se sigue detectando de la propia petición del administrador que creó
  // la cuenta (ver el llamador en POST /api/admin/usuarios), así que
  // funciona igual sin importar el contexto de despliegue (localhost, IP
  // de red local, o un dominio real con HTTPS en producción).
  const rutaSegunPerfil = perfil === 'cliente' ? '/login' : '/admin';
  const etiquetaAcceso = perfil === 'cliente' ? 'Portal' : 'Panel de administración';
  const enlacePortal = urlPortal ? `${urlPortal}${rutaSegunPerfil}` : '';

  // Homologado al diseño del ticket de venta (auditoría de correos de
  // salida): mismo cascarón, logo y color de marca del tenant. Si por
  // alguna razón no se pudo detectar el host de la petición, se omite el
  // botón en vez de mandar una URL rota — el usuario/contraseña siguen
  // siendo suficientes para entrar manualmente.
  const { html, texto, adjuntos } = construirCorreoBase({
    marca: marcaCorreo,
    logoUrl,
    colorPrimario: colores && colores.primario,
    colorAccent: colores && colores.acento,
    eyebrow: 'Bienvenido',
    titulo: 'Tu cuenta ya está lista',
    filas: [
      { etiqueta: 'Perfil', valor: escapeHtmlCorreo(perfilTexto) },
      { etiqueta: 'Usuario', valor: escapeHtmlCorreo(rfc) },
      { etiqueta: 'Contraseña temporal', valor: escapeHtmlCorreo(password), destacado: true },
    ],
    parrafos: formatearParrafosCuerpo(cuerpoInvitacion),
    cta: enlacePortal ? { href: enlacePortal, texto: `Entrar al ${etiquetaAcceso}` } : null,
    // Punto 211: la invitación al portal DEL CLIENTE mantiene el logo
    // viejo — es la misma marca que va a ver en cuanto entre a
    // login.html/dashboard.html, sin ese cambio de logo se sentiría
    // como una marca distinta a mitad del camino. administrador/fiscal
    // sí ven el logo nuevo (entran al panel /admin, que ya lo usa).
    usarLogoLegacy: perfil === 'cliente',
  });

  await enviarCorreo({
    destinatario: email,
    asunto: 'Te invitamos a Portal Clarvo tu negocio en orden',
    cuerpo: texto,
    html,
    adjuntos,
  });
}

// Duración del token del enlace de recuperación de contraseña — 30
// minutos, mismo criterio estándar que usan la mayoría de los flujos de
// "olvidé mi contraseña" (suficiente para revisar el correo sin dejar la
// ventana de ataque abierta mucho tiempo).
const DURACION_TOKEN_RECUPERACION_MS = 30 * 60 * 1000;

// Correo de "recupera tu acceso" — sirve TANTO a clientes como a cuentas
// administrador/fiscal (misma tabla `usuarios`, mismo token), el enlace
// de destino es siempre /restablecer?token=... (una sola página nueva que
// no distingue perfil todavía); el perfil solo decide a dónde mandar al
// usuario DESPUÉS de que ya puso su nueva contraseña (ver
// POST /api/auth/restablecer, que sí devuelve el perfil). Mismo patrón de
// URL con slug que enviarInvitacionPortal.
async function enviarCorreoRecuperacion({ email, urlPortal, marca, token, logoUrl, colores }) {
  const marcaCorreo = marca || MARCA_DEFECTO;
  // Hallazgo M-13 (sonar.html, 2026-10-14): fragmento (#token=), no query
  // string — el fragmento nunca se manda al servidor (ni a nginx ni al
  // backend), así que no puede quedar en access logs ni filtrarse por
  // Referer. Ver restablecer.js: también acepta ?token= como respaldo
  // transitorio para un correo ya enviado antes de este cambio.
  const enlaceRestablecer = urlPortal ? `${urlPortal}/restablecer#token=${token}` : '';
  // Sin host detectable no hay forma de armar un enlace usable — mejor no
  // mandar un correo roto que el usuario no pueda seguir.
  if (!enlaceRestablecer) return;

  // Punto 214: texto personalizable por el administrador (super).
  const configSmtpCorreo = await getConfigSmtp();
  const cuerpoRecuperacion = aplicarPlantilla(
    (configSmtpCorreo && configSmtpCorreo.cuerpo_recuperacion) || DEFAULTS_SMTP.cuerpo_recuperacion,
    {}
  );

  // Homologado al diseño del ticket de venta (auditoría de correos de
  // salida) — antes era HTML mínimo en Arial genérico, sin logo real ni
  // color de marca.
  const { html, texto, adjuntos } = construirCorreoBase({
    marca: marcaCorreo,
    logoUrl,
    colorPrimario: colores && colores.primario,
    colorAccent: colores && colores.acento,
    eyebrow: 'Seguridad',
    titulo: 'Recupera tu acceso',
    parrafos: formatearParrafosCuerpo(cuerpoRecuperacion),
    cta: { href: enlaceRestablecer, texto: 'Elegir nueva contraseña' },
    piePersonalizado: `Este enlace expira en 30 minutos y solo se puede usar una vez. Si el botón no funciona, copia y pega: ${enlaceRestablecer}`,
  });

  await enviarCorreo({
    destinatario: email,
    asunto: 'Recupera tu acceso — Portal Clarvo tu negocio en orden',
    cuerpo: texto,
    html,
    adjuntos,
  });
}

// Envía la notificación de "nuevo ticket para facturar" al correo del
// contador configurado globalmente por el administrador (dentro de la
// configuración SMTP, ver backend/utils/email.js). Si ese correo no está
// configurado, o si el correo SMTP no está configurado en general,
// simplemente no manda nada (no es un error: es un estado esperado,
// cubierto por la notificación al administrador en el panel).
// El "correo de quien va a facturar" (contador) ahora es un valor único y
// global que captura el administrador dentro de la configuración de
// correo SMTP — no un campo por cliente/RFC como en una versión anterior.
async function notificarNuevoTicketAlContador(rfc, folio, urlPortal, marca, logoUrl, colores) {
  const config = await getConfigSmtp();
  const correoContador = config && config.correo_contador;
  if (!correoContador) return;
  const marcaCorreo = marca || MARCA_DEFECTO;

  // Mismo mecanismo de auto-detección de URL que ya usa la invitación al
  // crear un usuario (ver enviarInvitacionPortal más abajo): la URL base
  // viene de la propia petición que subió el ticket, no de una variable
  // de entorno fija, así que el enlace funciona igual sin importar el
  // contexto de despliegue. El destinatario de este correo (quien va a
  // facturar) entra por el mismo lugar que un administrador/fiscal — HTTP
  // Basic Auth en /admin — así que el enlace apunta ahí.
  const enlacePanel = urlPortal ? `${urlPortal}/admin` : '';

  // Homologado al diseño del ticket de venta (auditoría de correos de
  // salida): lo ve el contador del tenant, un tercero externo — primera
  // impresión de marca frente a alguien fuera de la empresa.
  // Punto 214: texto personalizable por el administrador (super) — `config`
  // ya está en scope (se leyó arriba para `correo_contador`), no hace
  // falta una segunda consulta.
  const cuerpoAvisoContador = aplicarPlantilla(
    (config && config.cuerpo_aviso_contador) || DEFAULTS_SMTP.cuerpo_aviso_contador,
    { rfc, folio }
  );

  const { html, texto, adjuntos } = construirCorreoBase({
    marca: marcaCorreo,
    logoUrl,
    colorPrimario: colores && colores.primario,
    colorAccent: colores && colores.acento,
    eyebrow: 'Gestión de facturas',
    titulo: 'Nuevo ticket para facturar',
    filas: [
      { etiqueta: 'RFC', valor: escapeHtmlCorreo(rfc) },
      { etiqueta: 'Folio', valor: escapeHtmlCorreo(folio), destacado: true },
    ],
    parrafos: formatearParrafosCuerpo(cuerpoAvisoContador),
    cta: enlacePanel ? { href: enlacePanel, texto: 'Ir al panel' } : null,
  });

  await enviarCorreo({
    destinatario: correoContador,
    asunto: `Nuevo ticket para facturar — Folio ${folio}`,
    cuerpo: texto,
    html,
    adjuntos,
  });
}

// Lista los tickets del RFC de la sesion actual (nunca los de otro RFC).
app.get(
  '/api/tickets',
  requireUserAuth,
  requiereFacturacionActiva,
  requiereRfcReal,
  asyncHandler(async (req, res) => {
    const [tickets] = await pool.query(
      `SELECT id, folio, estatus, uso_cfdi, tipo_pago, comentarios, imagen_nombre_original, factura_nombre_original,
              creado_en, actualizado_en
       FROM tickets WHERE rfc = ? AND eliminado_en IS NULL ORDER BY creado_en DESC`,
      [req.userRfc]
    );
    res.json({ tickets });
  })
);

// Descarga la factura de un ticket propio, solo si ya esta en estatus "listo".
app.get(
  '/api/tickets/:id/factura',
  requireUserAuth,
  requiereFacturacionActiva,
  requiereRfcReal,
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ error: 'Identificador inválido.' });
    }

    const [filas] = await pool.query('SELECT * FROM tickets WHERE id = ? AND rfc = ?', [id, req.userRfc]);
    const ticket = filas[0];
    if (!ticket) {
      return res.status(404).json({ error: 'Ticket no encontrado.' });
    }
    if (ticket.estatus !== 'listo' || !ticket.factura_nombre_guardado) {
      return res.status(409).json({ error: 'La factura de este ticket todavía no está disponible.' });
    }

    const prefijo = storage.prefijoTenant(req);
    if (!(await storage.existeArchivo(prefijo, 'facturas', ticket.factura_nombre_guardado))) {
      return res.status(404).json({ error: 'El archivo de la factura ya no existe en el servidor.' });
    }

    res.setHeader('Content-Type', ticket.factura_mime || 'application/octet-stream');
    const originalName = ticket.factura_nombre_original || `factura-${ticket.folio}.zip`;
    const asciiFallback = originalName.replace(/[^\x20-\x7E]/g, '_').replace(/"/g, "'");
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${asciiFallback}"; filename*=UTF-8''${encodeURIComponent(originalName)}`
    );
    await storage.enviarArchivoARespuesta(prefijo, 'facturas', ticket.factura_nombre_guardado, res);
  })
);

// Publica (sin autenticacion): indica que campos del formulario son
// obligatorios actualmente, para que la pagina publica los marque en vivo.
// El correo y el archivo siempre son obligatorios y no se incluyen aqui
// porque no son configurables. También incluye si "Orden de compra" está
// habilitada — tickets.html usa esto para mostrar/ocultar por completo
// la sección "Verifica tu compra" y activar/desactivar su validación.
app.get(
  '/api/config/campos-obligatorios',
  asyncHandler(async (req, res) => {
    const campos = await getCamposObligatorios();
    const configGlobal = await getConfiguracionGlobal();
    res.json({ ...campos, ordenes_compra_habilitado: ordenesCompraEfectivo(req, configGlobal) });
  })
);

// Publica (sin autenticacion): catalogo de "Uso de CFDI" para llenar el
// dropdown del formulario. Se sincroniza con el SAT desde el panel de
// administracion; mientras tanto se sirve el catalogo guardado (o el
// catalogo incluido por defecto si nunca se ha sincronizado).
app.get(
  '/api/catalogos/uso-cfdi',
  asyncHandler(async (req, res) => {
    res.json({ usos: await getUsosCfdi() });
  })
);

// Publica (sin autenticacion): informa cada cuántos días se eliminan
// automáticamente los tickets, para que el tablero del cliente muestre el
// aviso correspondiente. `dias: null` significa que el borrado automático
// no está activado.
app.get(
  '/api/config/tickets-retencion',
  requiereFacturacionActiva,
  asyncHandler(async (req, res) => {
    const dias = await getRetencionTicketsDias();
    res.json({ dias });
  })
);

// Pública (sin autenticación, sin requiereFeature a propósito — este
// endpoint es precisamente lo que le dice al formulario de registro si
// Facturación está activa, así que no puede depender de esa misma
// bandera): informa al panel de registro de login.html si debe pedir
// RFC/CSF o solo correo+teléfono. Sin datos sensibles — un solo booleano
// que ya es público indirectamente (el usuario lo deduce intentando
// entrar a /tickets o /csf de todas formas).
app.get(
  '/api/config/registro',
  asyncHandler(async (req, res) => {
    res.json({ facturacionHabilitada: await facturacionActivaEnRequest(req) });
  })
);

// Busca un registro existente por RFC (llave de identificación principal,
// ya que es un identificador único del contribuyente) y, si no hay RFC o no
// coincide, cae de vuelta al correo (retrocompatibilidad con registros
// creados cuando el RFC era opcional o no se capturaba). Usado por el
// formulario público para mostrar la vista previa antes de reemplazar.
// IMPORTANTE: esta ruta debe declararse ANTES que "/api/registro/:email",
// o Express interpretaría "buscar" como el valor del parámetro :email.
// submitLimiter (Seguridad, ver auditoría OWASP) + PII acotada (auditoría
// 2026-09-03, hallazgo #3): esta ruta sigue siendo pública y sin sesión
// —es necesaria para que el formulario público muestre "ya existe una
// constancia con estos datos" ANTES de que exista una cuenta/sesión con la
// que proteger el endpoint— pero ya no devuelve TODO el registro. Antes
// exponía también `email`/`indicaciones`/`archivo_mime`, ninguno de los
// 3 usado por el frontend (`app.js:mostrarModalConDatosPrevios` solo lee
// nombre/tipo_persona/rfc/archivo_nombre_original/actualizado_en) — se
// recortó a exactamente esos 5 campos. `indicaciones` en particular es
// texto libre que podría contener notas internas, sin ninguna razón de
// negocio para exponerlo aquí. El límite de tasa (30 req/15min) sigue
// siendo la defensa principal contra raspado masivo — reducir a un
// booleano puro (como sí se hizo en la ruta legacy de abajo) rompería la
// vista previa de "esto es lo que se va a reemplazar" que el formulario
// necesita mostrarle al usuario ANTES de confirmar.
app.get(
  '/api/registro/buscar',
  submitLimiter,
  asyncHandler(async (req, res) => {
    const email = sanitizeText(req.query.email, 200).toLowerCase();
    const rfc = sanitizeText(req.query.rfc, 13).toUpperCase();

    if (!email && !rfc) {
      return res.status(400).json({ error: 'Se requiere correo o RFC para buscar.' });
    }
    if (email && !isValidEmail(email)) {
      return res.status(400).json({ error: 'Correo electronico invalido.' });
    }

    const columnas = `nombre, tipo_persona, rfc, archivo_nombre_original, actualizado_en`;
    let registro = null;

    if (rfc) {
      const [filas] = await pool.query(
        `SELECT ${columnas} FROM registros WHERE rfc = ? AND eliminado_en IS NULL`,
        [rfc]
      );
      registro = filas[0] || null;
    }
    if (!registro && email) {
      const [filas] = await pool.query(
        `SELECT ${columnas} FROM registros WHERE email = ? AND eliminado_en IS NULL`,
        [email]
      );
      registro = filas[0] || null;
    }

    if (!registro) {
      return res.json({ existe: false });
    }
    return res.json({ existe: true, registro });
  })
);

// Consulta si el RFC de la sesión actual (cookie de usuario) ya tiene una
// constancia activa asociada. A diferencia de GET /api/registro/buscar
// (pública, y devuelve los datos completos del registro), esta ruta
// requiere sesión y solo informa si existe o no — pensada para
// tickets.html, que necesita avisar antes de subir un ticket si el
// cliente todavía no ha subido su constancia (sin esa constancia, no hay
// correo al que avisarle cuando la factura esté lista).
// IMPORTANTE: esta ruta debe declararse ANTES que "/api/registro/:email"
// (justo abajo), o Express interpretaría "existe" como el valor del
// parámetro :email — exactamente el mismo motivo por el que
// "/api/registro/buscar" ya se declara antes que ":email" (ver el aviso
// original más arriba). Antes de esta corrección, esta ruta era código
// inalcanzable: cualquier petición a /api/registro/existe caía en
// /api/registro/:email con email="existe", fallaba isValidEmail() y
// siempre respondía 400 — el requireUserAuth de esta ruta nunca llegaba
// a ejecutarse.
app.get(
  '/api/registro/existe',
  requireUserAuth,
  asyncHandler(async (req, res) => {
    const [filas] = await pool.query(
      'SELECT id FROM registros WHERE rfc = ? AND eliminado_en IS NULL LIMIT 1',
      [req.userRfc]
    );
    res.json({ existe: filas.length > 0 });
  })
);

// Consulta si ya existe un registro/archivo para un correo dado.
// Se conserva por retrocompatibilidad; el formulario público ahora usa
// GET /api/registro/buscar (arriba), que también considera el RFC.
// Sin llamador real en el frontend actual (verificado, auditoría
// 2026-09-03 hallazgo #3) — a diferencia de /api/registro/buscar, esta sí
// se reduce a un booleano puro sin PII, porque nada depende de que
// devuelva el detalle.
app.get(
  '/api/registro/:email',
  submitLimiter,
  asyncHandler(async (req, res) => {
    const email = String(req.params.email || '').trim().toLowerCase();
    if (!isValidEmail(email)) {
      return res.status(400).json({ error: 'Correo electronico invalido.' });
    }
    const [filas] = await pool.query(
      'SELECT id FROM registros WHERE email = ? AND eliminado_en IS NULL LIMIT 1',
      [email]
    );
    return res.json({ existe: filas.length > 0 });
  })
);

app.post('/api/registro', requireUserAuth, submitLimiter, (req, res) => {
  subirConTenant(upload, 'archivo', req, res, async (err) => {
    if (err) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(413).json({
          error: `El archivo excede el tamano maximo permitido de ${MAX_FILE_SIZE_MB} MB.`,
        });
      }
      if (err.message === 'TIPO_NO_PERMITIDO') {
        return res.status(400).json({
          error: 'Solo se aceptan archivos en formato PDF (Constancia de Situación Fiscal emitida por el SAT).',
        });
      }
      console.error('Error de carga:', err);
      return res.status(400).json({ error: 'No se pudo procesar el archivo.' });
    }

    try {
      const body = req.body || {};
      const tipoPersona = sanitizeText(body.tipo_persona, 10);
      const rfcRaw = sanitizeText(body.rfc, 13).toUpperCase();
      const email = sanitizeText(body.email, 200).toLowerCase();
      const confirmarReemplazo = String(body.confirmar_reemplazo) === 'true';

      // Auditoría UX 2026-09-29 / petición explícita del usuario: esta
      // ruta YA NO es pública — requireUserAuth (arriba) exige sesión
      // válida antes de llegar aquí. req.userRfc es la referencia
      // autoritativa para la validación de más abajo (el RFC de la
      // constancia debe corresponder a la cuenta con sesión); rfcRaw
      // (capturado en el formulario) queda solo como dato informativo si
      // se sigue pidiendo, nunca como sustituto de la sesión.
      const rfcReferencia = req.userRfc;

      // Que campos son obligatorios se lee en vivo de la base de datos, asi
      // que un cambio hecho desde el panel de administracion aplica de
      // inmediato, sin reiniciar el servidor. El correo y el archivo no son
      // configurables: siempre son obligatorios. El nombre/razon social ya
      // no se captura en el formulario: se extrae del PDF mas abajo, asi
      // que tampoco es configurable como obligatorio/opcional. El Uso de
      // CFDI y las indicaciones de facturación tampoco se capturan aquí —
      // se quitaron de este formulario; Uso de CFDI sigue existiendo como
      // campo configurable, pero ahora solo aplica al subir un ticket (ver
      // POST /api/tickets), no a la constancia.
      const camposObligatorios = await getCamposObligatorios();

      // Validaciones de campos
      if (tipoPersona && !isValidTipoPersona(tipoPersona)) {
        return res.status(400).json({ error: 'Selecciona un tipo de persona valido.' });
      }
      if (camposObligatorios.tipo_persona && !tipoPersona) {
        return res.status(400).json({ error: 'Selecciona un tipo de persona.' });
      }
      if (!isValidEmail(email)) {
        return res.status(400).json({ error: 'Ingresa un correo electronico valido.' });
      }
      if (rfcRaw && !isValidRFC(rfcRaw)) {
        return res.status(400).json({ error: 'El RFC ingresado no tiene un formato valido.' });
      }
      if (camposObligatorios.rfc && !rfcRaw) {
        return res.status(400).json({ error: 'El RFC es obligatorio.' });
      }
      if (!req.file) {
        return res.status(400).json({ error: 'Debes adjuntar tu constancia de situacion fiscal.' });
      }

      // Punto 347: cuota de disco impuesta desde /control — mismo criterio
      // que la imagen de producto de Inventarios (usa SIEMPRE el caché,
      // nunca mide en vivo; sin cuota o sin caché todavía nunca bloquea).
      // Se revisa ANTES de extraer el texto del PDF (trabajo caro) para no
      // gastarlo en un archivo que de todas formas no se va a guardar.
      if (
        req.tenant &&
        req.tenant.discoCuotaMb != null &&
        req.tenant.discoBytesUsadosCache != null &&
        req.tenant.discoBytesUsadosCache >= req.tenant.discoCuotaMb * 1024 * 1024
      ) {
        return res.status(413).json({
          error: 'DISCO_CUOTA_EXCEDIDA',
          mensaje: 'Esta empresa ya alcanzó su cuota de espacio — contacta a soporte para ampliarla.',
        });
      }

      // multer/busboy decodifican el header "Content-Disposition" del archivo
      // (que incluye su nombre original) como latin1 en vez de UTF-8, por lo
      // que acentos y eñes llegan corruptos (ej. "COTIZACIÃN" en vez de
      // "COTIZACIÓN"). Se corrige reinterpretando esos mismos bytes como UTF-8.
      req.file.originalname = Buffer.from(req.file.originalname, 'latin1').toString('utf8');

      // Verifica que el contenido real del archivo coincida con un tipo permitido
      const realMime = detectRealMimeType(req.file.buffer);
      if (!realMime || !ALLOWED_MIME_TYPES.has(realMime)) {
        return res.status(400).json({
          error: 'El contenido del archivo no coincide con un PDF válido.',
        });
      }

      // Valida que el PDF sea realmente una Constancia de Situación Fiscal /
      // Cédula de Identificación Fiscal del SAT (busca frases que solo
      // aparecen en ese documento), y aprovecha para extraer el código
      // postal, el/los régimen(es) fiscal(es) y el nombre/razón social, para
      // que se vean desde el panel de administración sin abrir el archivo.
      const textoPdf = await extraerTextoPdf(req.file.buffer);
      if (textoPdf === null) {
        return res.status(400).json({
          error: 'El PDF no se pudo procesar. Verifica que sea un archivo PDF válido y no esté dañado.',
        });
      }
      if (!pareceConstanciaFiscal(textoPdf)) {
        return res.status(400).json({
          error:
            'El PDF no parece ser una Constancia de Situación Fiscal / Cédula de Identificación Fiscal del SAT. Verifica el archivo e intenta de nuevo.',
        });
      }
      const codigoPostal = extraerCodigoPostal(textoPdf);
      const regimenesFiscales = extraerRegimenesFiscales(textoPdf);
      const regimenFiscalTexto = regimenesFiscales.length ? regimenesFiscales.join('\n') : null;
      // El nombre/razón social ya no lo captura el usuario: se lee del PDF.
      // Si no se pudo determinar, se guarda vacío en vez de bloquear la
      // carga (igual que régimen fiscal y código postal, que también son
      // de mejor esfuerzo).
      const nombre = extraerNombreRazonSocial(textoPdf) || '';

      // El RFC de la constancia y el RFC de la cuenta/formulario deben
      // ser el mismo — la relación entre un contribuyente y su constancia
      // es 1 a 1, así que no debería poder subirse la constancia de una
      // persona distinta a la que está en sesión (o a la que se escribió
      // en el formulario, si no hay sesión). A diferencia del nombre,
      // régimen fiscal y código postal (que son de mejor esfuerzo y nunca
      // bloquean la carga), esta validación SÍ bloquea si hay una
      // discrepancia real — pero solo si se pudo determinar el RFC de la
      // constancia Y hay un RFC de referencia con el cual compararlo; si
      // cualquiera de los dos falta, no hay nada que comparar y la carga
      // continúa igual que antes.
      const rfcConstancia = extraerRFC(textoPdf);
      if (rfcConstancia && rfcReferencia && rfcConstancia !== rfcReferencia) {
        return res.status(400).json({
          error: `El RFC de la constancia (${rfcConstancia}) no coincide con el RFC de tu cuenta (${rfcReferencia}). Solo puedes subir tu propia constancia de situación fiscal.`,
        });
      }

      // Regla: un solo archivo activo por contribuyente. El RFC es el
      // identificador principal (es único por contribuyente), y se usa como
      // primer criterio de búsqueda. Si no se capturó RFC (sigue siendo un
      // campo opcional/configurable), se cae de vuelta al correo, igual que
      // en versiones anteriores, por retrocompatibilidad.
      let existente = null;
      if (rfcRaw) {
        const [filas] = await pool.query(
          'SELECT * FROM registros WHERE rfc = ? AND eliminado_en IS NULL',
          [rfcRaw]
        );
        existente = filas[0] || null;
      }
      if (!existente) {
        const [filas] = await pool.query(
          'SELECT * FROM registros WHERE email = ? AND eliminado_en IS NULL',
          [email]
        );
        existente = filas[0] || null;
      }

      // Si no hay un registro ACTIVO con el mismo RFC/correo, pero sí hay
      // uno en la papelera (borrado lógico) con ese mismo RFC o correo, se
      // "revive" en lugar de intentar insertar uno nuevo: como el correo es
      // único en la base de datos, un INSERT fallaría mientras ese correo
      // siga perteneciendo, aunque sea a un registro eliminado.
      let registroEnPapelera = null;
      if (!existente) {
        if (rfcRaw) {
          const [filas] = await pool.query(
            'SELECT * FROM registros WHERE rfc = ? AND eliminado_en IS NOT NULL',
            [rfcRaw]
          );
          registroEnPapelera = filas[0] || null;
        }
        if (!registroEnPapelera) {
          const [filas] = await pool.query(
            'SELECT * FROM registros WHERE email = ? AND eliminado_en IS NOT NULL',
            [email]
          );
          registroEnPapelera = filas[0] || null;
        }
      }

      const registroAActualizar = existente || registroEnPapelera;

      // Si el registro que se va a actualizar/revivir (encontrado por RFC o
      // por correo) tiene un correo distinto al que se está enviando, hay
      // que asegurarse de que ese nuevo correo no le pertenezca ya a un
      // TERCER registro activo distinto, porque el correo también es único
      // en la base de datos (se revisa para ambos casos: reemplazo directo
      // y reactivación desde la papelera).
      if (registroAActualizar && registroAActualizar.email !== email) {
        const [filas] = await pool.query(
          'SELECT id FROM registros WHERE email = ? AND id != ? AND eliminado_en IS NULL',
          [email, registroAActualizar.id]
        );
        if (filas[0]) {
          return res.status(409).json({
            error: 'CONFLICTO_RFC_CORREO',
            mensaje:
              'El RFC que ingresaste ya está asociado a otro correo electrónico, y el correo que capturaste pertenece a un registro distinto. Verifica tus datos.',
          });
        }
      }

      if (existente && !confirmarReemplazo) {
        return res.status(409).json({
          error: 'DUPLICADO',
          mensaje: rfcRaw
            ? 'Ya existe un archivo registrado con este RFC. Confirma para reemplazarlo.'
            : 'Ya existe un archivo registrado con este correo. Confirma para reemplazarlo.',
        });
      }

      // Genera un nombre de archivo aleatorio y seguro (evita path traversal / colisiones)
      const safeExt = extensionForMime(realMime);
      const storedFilename = `${crypto.randomUUID()}${safeExt}`;
      const prefijoRegistro = storage.prefijoTenant(req);
      await storage.guardarArchivo(prefijoRegistro, null, storedFilename, req.file.buffer, realMime);
      ajustarUsoDisco(req.tenant, req.file.buffer.length);

      const ahora = new Date();

      if (registroAActualizar) {
        // Elimina el archivo anterior antes de reemplazar el registro.
        // DeleteObject es idempotente (no falla si la key ya no existe),
        // así que no hace falta comprobar existencia primero.
        await storage.eliminarArchivo(prefijoRegistro, null, registroAActualizar.archivo_nombre_guardado);
        await pool.query(
          `UPDATE registros SET nombre = ?, tipo_persona = ?, rfc = ?, email = ?,
             archivo_nombre_original = ?, archivo_nombre_guardado = ?, archivo_mime = ?,
             archivo_tamano_bytes = ?, regimen_fiscal = ?, codigo_postal = ?,
             eliminado_en = NULL, actualizado_en = ?
           WHERE id = ?`,
          [
            nombre,
            tipoPersona,
            rfcRaw || null,
            email,
            req.file.originalname.slice(0, 255),
            storedFilename,
            realMime,
            req.file.size,
            regimenFiscalTexto,
            codigoPostal,
            ahora,
            registroAActualizar.id,
          ]
        );
      } else {
        await pool.query(
          `INSERT INTO registros
            (nombre, tipo_persona, rfc, email,
             archivo_nombre_original, archivo_nombre_guardado, archivo_mime, archivo_tamano_bytes,
             regimen_fiscal, codigo_postal, creado_en, actualizado_en)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            nombre,
            tipoPersona,
            rfcRaw || null,
            email,
            req.file.originalname.slice(0, 255),
            storedFilename,
            realMime,
            req.file.size,
            regimenFiscalTexto,
            codigoPostal,
            ahora,
            ahora,
          ]
        );
      }

      return res.status(200).json({
        mensaje: registroAActualizar
          ? 'Tu archivo y datos fueron actualizados correctamente.'
          : 'Tu archivo y datos fueron registrados correctamente.',
      });
    } catch (innerErr) {
      console.error('Error al guardar registro:', innerErr);
      return res.status(500).json({ error: 'Ocurrio un error interno. Intenta de nuevo.' });
    }
  });
});

// ---------- Rutas de administracion ----------
// Protegidas con HTTP Basic Auth. Usuario/contrasena se configuran con la
// variable de entorno ADMIN_USERS en docker-compose.yml (ver .env.example).

// Verifica credenciales; el frontend la usa para validar el login.
app.get('/api/admin/login', adminLoginLimiter, tenantAggregateAuthLimiter, requireAdminAuth, asyncHandler(async (req, res) => {
  res.json({
    ok: true,
    usuario: req.adminUser,
    perfil: req.adminPerfil,
    debeCambiarPassword: Boolean(req.adminDebeCambiarPassword),
    // Punto 370: máximo de imagen configurable desde /control, para los
    // hints "máx. X MB" de Inventarios/Configuraciones (ver admin.js) —
    // se expone aquí, no en una ruta aparte, por el mismo motivo que
    // `funciones` de abajo: esta ruta ya corre en cada carga de página.
    imagenMaxMb: await obtenerImagenMaxMbCacheado(),
    // Arquitectura A ("Registrar venta" por giro de negocio, punto en
    // curso): decide qué ensamble de campos arma el modal de venta en
    // admin.js. 'producto' (el modal de siempre) si no hay contexto
    // multi-tenant o el tenant nunca eligió un giro — mismo criterio que
    // `funciones` de abajo, esta ruta ya corre en cada carga de página.
    modoVenta: req.tenant ? req.tenant.modoVenta : 'producto',
    // Punto 349-350-351 (Fase 5, ver stitch/gobierno-funcionalidades/
    // NOTAS.md): el frontend de /admin necesita saber qué funciones trae
    // el plan del tenant para OCULTAR menú/tarjetas que de todas formas
    // el backend ya bloquea con requiereFeature() (404) — sin esto, el
    // admin ve un botón que simplemente no hace nada al hacer clic. Esta
    // ruta es el único punto que YA corre en cada carga de página (login
    // Y refresh de sesión), así que es el lugar natural para exponerlo —
    // null si no hay contexto multi-tenant (sitio base/sin X-Tenant-Slug),
    // nunca bloquea nada por sí mismo (eso lo sigue haciendo el backend).
    funciones: req.tenant
      ? {
          facturacionHabilitada: req.tenant.facturacionHabilitada,
          // Bug real reportado: perfilPlanVisible('fiscal') en admin.js
          // usaba facturacionHabilitada (EFECTIVO = plan AND !pausada) —
          // apagar el switch "Gestión de facturas" (autoservicio del
          // propio tenant, nada que ver con el plan) escondía el perfil
          // Fiscal del selector, dejando tickets ya en curso sin nadie
          // que los pudiera gestionar. facturacionHabilitadaPlan es SOLO
          // el ceiling del plan — nunca se mueve por ese switch.
          facturacionHabilitadaPlan: req.tenant.facturacionHabilitadaPlan,
          portalClientesHabilitado: req.tenant.portalClientesHabilitado,
          sucursalesHabilitado: req.tenant.sucursalesHabilitado,
          marcaLookfeelHabilitado: req.tenant.marcaLookfeelHabilitado,
          ventasHabilitado: req.tenant.ventasHabilitado,
          gastosHabilitado: req.tenant.gastosHabilitado,
          inventariosHabilitado: req.tenant.inventariosHabilitado,
          auditoriaHabilitado: req.tenant.auditoriaHabilitado,
          cxcHabilitado: req.tenant.cxcHabilitado,
          pedidosHabilitado: req.tenant.pedidosHabilitado,
          resumenFinancieroHabilitado: req.tenant.resumenFinancieroHabilitado,
          reportesPorReporteHabilitado: req.tenant.reportesPorReporteHabilitado,
          reportesCortesHabilitado: req.tenant.reportesCortesHabilitado,
          reportesEliminadosHabilitado: req.tenant.reportesEliminadosHabilitado,
          reportesEstadoInventarioHabilitado: req.tenant.reportesEstadoInventarioHabilitado,
          reportesEstadoTicketsHabilitado: req.tenant.reportesEstadoTicketsHabilitado,
          promocionesHabilitado: req.tenant.promocionesHabilitado,
          ticketImpresionHabilitado: req.tenant.ticketImpresionHabilitado,
          // Punto en curso (prueba gratis de 10 días): el frontend los usa
          // para el aviso NO bloqueante de "faltan N días" (día 7-9) —
          // separado de suscripcionBloqueo (que ya bloquea /admin con 402
          // cuando aplica, ver auth.js). null/null = sin suscripción
          // configurada, nunca dispara el aviso.
          suscripcionEstatus: req.tenant.suscripcionEstatus,
          suscripcionExpiraEn: req.tenant.suscripcionExpiraEn,
        }
      : null,
  });
}));

// Catálogo de colaboradores (Arquitectura A, modo "salon" — punto en
// curso): alta libre desde el campo "Atendido por" del modal de venta,
// mismo criterio que "Categorías" de Gastos (sin DELETE físico —
// desactivar en vez de borrar, ver colaboradores.activo en ensureSchema).
app.get(
  '/api/admin/colaboradores',
  adminApiLimiter,
  requireAdminAuth,
  requireAdminArea('administrador', 'ventas'),
  asyncHandler(async (req, res) => {
    const [filas] = await pool.query('SELECT id, nombre, especialidad, activo FROM colaboradores ORDER BY nombre ASC');
    res.json({ colaboradores: filas.map((c) => ({ ...c, activo: Boolean(c.activo) })) });
  })
);

app.post(
  '/api/admin/colaboradores',
  adminApiLimiter,
  requireAdminAuth,
  requireAdminArea('administrador', 'ventas'),
  asyncHandler(async (req, res) => {
    const nombre = sanitizeText(req.body && req.body.nombre, 150);
    if (!nombre) return res.status(400).json({ error: 'El nombre del colaborador es obligatorio.' });
    const especialidad = sanitizeText(req.body && req.body.especialidad, 150) || null;
    const ahora = new Date();
    ahora.setMilliseconds(0);
    const [resultado] = await pool.query(
      'INSERT INTO colaboradores (nombre, especialidad, activo, creado_en, actualizado_en) VALUES (?, ?, 1, ?, ?)',
      [nombre, especialidad, ahora, ahora]
    );
    res.status(201).json({ ok: true, colaborador: { id: resultado.insertId, nombre, especialidad, activo: true } });
  })
);

app.put(
  '/api/admin/colaboradores/:id',
  adminApiLimiter,
  requireAdminAuth,
  requireAdminArea('administrador', 'ventas'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Identificador inválido.' });
    const nombre = sanitizeText(req.body && req.body.nombre, 150);
    if (!nombre) return res.status(400).json({ error: 'El nombre del colaborador es obligatorio.' });
    const especialidad = sanitizeText(req.body && req.body.especialidad, 150) || null;
    const activo = req.body && req.body.activo === false ? 0 : 1;
    const ahora = new Date();
    ahora.setMilliseconds(0);
    const [resultado] = await pool.query(
      'UPDATE colaboradores SET nombre = ?, especialidad = ?, activo = ?, actualizado_en = ? WHERE id = ?',
      [nombre, especialidad, activo, ahora, id]
    );
    if (resultado.affectedRows === 0) return res.status(404).json({ error: 'Colaborador no encontrado.' });
    res.json({ ok: true, colaborador: { id, nombre, especialidad, activo: Boolean(activo) } });
  })
);

// Punto 362 (Inicio con datos reales, ver PROJECT_STATE.md): reemplaza el
// resumen de tickets que vivía aquí antes del punto 360/361 — ahora un
// resumen de "hoy" de cada módulo activo (Tickets/Ventas/Gastos/
// Inventario), cada uno con su propia tendencia contra el promedio de los
// 7 días anteriores (no "vs ayer": un solo día tiene demasiado ruido).
// No usa requiereFeature() a nivel de ruta (no hay UN solo módulo dueño de
// esta ruta) — cada sección se calcula o se omite por separado según el
// perfil + el flag del tenant, mismo criterio que ya usa el bloque
// "funciones" de arriba. No es una exposición de datos nueva: cada
// sección ya era visible para ese mismo perfil en su propia vista
// (Ventas/Gastos/Inventarios/Tickets) — esto solo la resume en un único
// viaje de red para la página de aterrizaje.
app.get(
  '/api/admin/inicio/resumen',
  adminApiLimiter,
  requireAdminAuth,
  asyncHandler(async (req, res) => {
    const perfil = req.adminPerfil;
    const esSuper = perfil === 'super';
    const configGlobalInicio = await getConfiguracionGlobal();
    // DOS familias de límites (ver utils/limitesPeriodo.js): `instantes`
    // para columnas DATETIME en UTC (tickets.creado_en,
    // ordenes_compra.fecha_compra, movimientos_inventario.creado_en) y
    // `fechas` ("YYYY-MM-DD" local) para gastos.fecha, que es DATE con el
    // calendario que eligió el administrador. Usar un `Date` de medianoche
    // UTC en gastos "funcionaba" por accidente y al revés: al arreglar los
    // instantes, los gastos dejaban de contar.
    const { instantes: hoyInstantes, fechas: hoyFechas } = limitesDia(configGlobalInicio.zona_horaria);
    const { inicioHoy, finHoy, inicio7d } = hoyInstantes;

    function tendencia(hoyValor, suma7dAnteriores) {
      const promedio7d = suma7dAnteriores / 7;
      if (promedio7d <= 0) {
        return hoyValor > 0 ? { texto: 'Nuevo hoy, sin historial de 7 días', direccion: 'pos' } : null;
      }
      const pct = Math.round(((hoyValor - promedio7d) / promedio7d) * 100);
      return {
        texto: `${pct > 0 ? '+' : ''}${pct}% vs prom. 7d`,
        direccion: pct > 0 ? 'pos' : pct < 0 ? 'neg' : null,
      };
    }

    const resultado = {};

    // ---------- Tickets (Facturación) ----------
    if ((esSuper || ['administrador', 'fiscal'].includes(perfil)) && (await facturacionActivaEnRequest(req))) {
      const [[hoyTickets]] = await pool.query(
        `SELECT COUNT(*) AS total FROM tickets WHERE eliminado_en IS NULL AND creado_en >= ? AND creado_en < ?`,
        [inicioHoy, finHoy]
      );
      const [[pendientesTickets]] = await pool.query(
        `SELECT COUNT(*) AS total FROM tickets WHERE eliminado_en IS NULL AND estatus IN ('pendiente', 'en_curso')`
      );
      const [[semana7dTickets]] = await pool.query(
        `SELECT COUNT(*) AS total FROM tickets WHERE eliminado_en IS NULL AND creado_en >= ? AND creado_en < ?`,
        [inicio7d, inicioHoy]
      );
      resultado.tickets = {
        hoy: Number(hoyTickets.total),
        pendientes: Number(pendientesTickets.total),
        tendencia: tendencia(Number(hoyTickets.total), Number(semana7dTickets.total)),
      };
    }

    // ---------- Ventas ----------
    if (
      (esSuper || ['administrador', 'ventas'].includes(perfil)) &&
      (!req.tenant || req.tenant.ventasHabilitado !== false)
    ) {
      const [[hoyVentas]] = await pool.query(
        `SELECT COUNT(*) AS total, COALESCE(SUM(total), 0) AS suma FROM ordenes_compra
         WHERE eliminado_en IS NULL AND fecha_compra >= ? AND fecha_compra < ?`,
        [inicioHoy, finHoy]
      );
      const [[semana7dVentas]] = await pool.query(
        `SELECT COALESCE(SUM(total), 0) AS suma FROM ordenes_compra
         WHERE eliminado_en IS NULL AND fecha_compra >= ? AND fecha_compra < ?`,
        [inicio7d, inicioHoy]
      );
      const [recientesVentas] = await pool.query(
        `SELECT numero_compra, email, total, fecha_compra FROM ordenes_compra
         WHERE eliminado_en IS NULL ORDER BY fecha_compra DESC LIMIT 3`
      );
      resultado.ventas = {
        hoy: { total: Number(hoyVentas.suma), count: Number(hoyVentas.total) },
        tendencia: tendencia(Number(hoyVentas.suma), Number(semana7dVentas.suma)),
        recientes: recientesVentas.map((v) => ({
          numeroCompra: v.numero_compra,
          email: v.email || null,
          total: Number(v.total),
          fechaCompra: v.fecha_compra,
        })),
      };
    }

    // ---------- Gastos ----------
    if (
      (esSuper || ['administrador', 'ventas'].includes(perfil)) &&
      (!req.tenant || req.tenant.gastosHabilitado !== false)
    ) {
      const [[hoyGastos]] = await pool.query(
        `SELECT COUNT(*) AS total, COALESCE(SUM(monto), 0) AS suma,
                SUM(CASE WHEN tiene_factura = 1 THEN 1 ELSE 0 END) AS con_factura
         FROM gastos WHERE eliminado_en IS NULL AND fecha >= ? AND fecha < ?`,
        [hoyFechas.hoy, hoyFechas.manana]
      );
      const [[semana7dGastos]] = await pool.query(
        `SELECT COALESCE(SUM(monto), 0) AS suma FROM gastos
         WHERE eliminado_en IS NULL AND fecha >= ? AND fecha < ?`,
        [hoyFechas.hace7d, hoyFechas.hoy]
      );
      const [recientesGastos] = await pool.query(
        `SELECT concepto, proveedor, monto, fecha FROM gastos
         WHERE eliminado_en IS NULL ORDER BY fecha DESC, creado_en DESC LIMIT 3`
      );
      resultado.gastos = {
        hoy: { total: Number(hoyGastos.suma), count: Number(hoyGastos.total), conFactura: Number(hoyGastos.con_factura || 0) },
        tendencia: tendencia(Number(hoyGastos.suma), Number(semana7dGastos.suma)),
        recientes: recientesGastos.map((g) => ({
          concepto: g.concepto,
          proveedor: g.proveedor || null,
          monto: Number(g.monto),
          fecha: g.fecha,
        })),
      };
    }

    // ---------- Inventario ----------
    // inventarioActivo() además del flag del plan — sin inventario activo
    // a nivel de negocio, no hay nada real que resumir (mismo criterio ya
    // usado en la campana de notificaciones, punto 356).
    const inventarioPlanPermite = !req.tenant || req.tenant.inventariosHabilitado !== false;
    if ((esSuper || ['administrador', 'inventario'].includes(perfil)) && inventarioPlanPermite && (await inventarioActivo({ planIncluyeInventarios: inventarioPlanPermite }))) {
      const [[hoyInventario]] = await pool.query(
        `SELECT
           SUM(CASE WHEN tipo IN ('compra','devolucion_cliente','inventario_inicial','ajuste_positivo') THEN 1 ELSE 0 END) AS entradas,
           SUM(CASE WHEN tipo IN ('venta','consumo_interno','merma','ajuste_negativo') THEN 1 ELSE 0 END) AS salidas,
           COUNT(*) AS total
         FROM movimientos_inventario WHERE creado_en >= ? AND creado_en < ?`,
        [inicioHoy, finHoy]
      );
      const [[semana7dInventario]] = await pool.query(
        `SELECT COUNT(*) AS total FROM movimientos_inventario WHERE creado_en >= ? AND creado_en < ?`,
        [inicio7d, inicioHoy]
      );
      const [recientesInventario] = await pool.query(
        `SELECT m.tipo, m.cantidad, m.existencia_posterior, m.creado_en, p.nombre AS producto_nombre, p.sku
         FROM movimientos_inventario m JOIN productos p ON p.id = m.producto_id
         ORDER BY m.creado_en DESC LIMIT 3`
      );
      resultado.inventario = {
        hoy: { total: Number(hoyInventario.total || 0), entradas: Number(hoyInventario.entradas || 0), salidas: Number(hoyInventario.salidas || 0) },
        tendencia: tendencia(Number(hoyInventario.total || 0), Number(semana7dInventario.total)),
        recientes: recientesInventario.map((m) => ({
          producto: m.producto_nombre,
          sku: m.sku,
          tipo: m.tipo,
          cantidad: Number(m.cantidad),
          existenciaPosterior: Number(m.existencia_posterior),
          creadoEn: m.creado_en,
        })),
      };
    }

    res.json(resultado);
  })
);

// Obtiene la configuracion actual de campos obligatorios (misma info que la
// ruta publica, pero protegida, para prellenar el formulario de admin).
app.get(
  '/api/admin/config/campos-obligatorios',
  adminApiLimiter,
  requireAdminAuth,
  requireAdminArea('administrador', 'fiscal'),
  asyncHandler(async (req, res) => {
    res.json(await getCamposObligatorios());
  })
);

// Actualiza que campos son obligatorios en el formulario publico.
// Se guarda en la base de datos y se lee en vivo en cada peticion, por lo
// que el cambio aplica de inmediato sin reiniciar el servidor.
app.put(
  '/api/admin/config/campos-obligatorios',
  adminApiLimiter,
  requireAdminAuth,
  requireAdminArea('fiscal'),
  asyncHandler(async (req, res) => {
    const body = req.body || {};
    const cambios = {};

    for (const campo of CAMPOS_CONFIGURABLES) {
      if (Object.prototype.hasOwnProperty.call(body, campo)) {
        if (typeof body[campo] !== 'boolean') {
          return res.status(400).json({ error: `El campo "${campo}" debe ser verdadero o falso.` });
        }
        cambios[campo] = body[campo];
      }
    }

    const actualizado = await setCamposObligatorios(cambios);
    res.json(actualizado);
  })
);

// Consulta el catálogo actual de Uso de CFDI y cuándo/de dónde se
// sincronizó por última vez (o si sigue siendo el catálogo por defecto).
app.get(
  '/api/admin/catalogos/uso-cfdi',
  adminApiLimiter,
  requiereFacturacionActiva,
  requireAdminAuth,
  requireAdminArea('administrador', 'fiscal'),
  asyncHandler(async (req, res) => {
    const info = await getInfoSincronizacion();
    res.json({ usos: await getUsosCfdi(), ...info });
  })
);

// Sincroniza el catálogo de Uso de CFDI desde el origen configurado
// (USO_CFDI_SYNC_URL, ver .env.example). No acepta una URL desde la
// petición a propósito, para no exponer un punto de fetch a URLs
// arbitrarias: el origen se configura únicamente por variable de entorno.
// Si la sincronización falla o el formato recibido es irreconocible, el
// catálogo actual NO se modifica.
app.post(
  '/api/admin/catalogos/uso-cfdi/actualizar',
  adminApiLimiter,
  requiereFacturacionActiva,
  requireAdminAuth,
  requireAdminArea('fiscal'),
  async (req, res) => {
  try {
    const catalogo = await sincronizarDesdeOrigen();
    const info = await getInfoSincronizacion();
    res.json({
      ok: true,
      mensaje: `Catálogo actualizado: ${catalogo.length} usos de CFDI.`,
      usos: catalogo,
      ...info,
    });
  } catch (err) {
    // Hallazgo M-16 (sonar.html): err.message aquí viene del cliente HTTP
    // contra el SAT (puede traer la URL de origen interpolada, detalle de
    // red) — nunca al cliente, solo al log del servidor.
    console.error('No se pudo sincronizar el catálogo de Uso de CFDI:', err.message);
    res.status(502).json({ error: 'No se pudo sincronizar el catálogo. Intenta de nuevo más tarde.' });
  }
});

// Búsqueda en el catálogo "Clave de Producto o Servicio" (c_ClaveProdServ)
// para el autocompletar del campo "Clave SAT" en Configuraciones fiscales.
// Mismos perfiles que pueden editar ese campo (PUT /api/admin/config/global)
// — administrador y fiscal, ver ese endpoint para el porqué. Catálogo de
// EJEMPLO hasta que se confirme una fuente oficial gratuita (ver
// utils/claveProdServ.js) — `esEjemplo` en la respuesta le avisa al
// frontend para mostrar el aviso correspondiente, nunca en silencio.
app.get(
  '/api/admin/catalogo-clave-sat/buscar',
  adminApiLimiter,
  requireAdminAuth,
  requireAdminArea('administrador', 'fiscal'),
  asyncHandler(async (req, res) => {
    const termino = sanitizeText(req.query.q, 200);
    const resultados = await buscarClaveProdServ(termino);
    res.json({ resultados });
  })
);

app.get(
  '/api/admin/catalogo-clave-sat/info',
  adminApiLimiter,
  requireAdminAuth,
  requireAdminArea('administrador', 'fiscal'),
  asyncHandler(async (req, res) => {
    res.json(await getInfoCatalogoClaveProdServ());
  })
);

// Sincroniza el catálogo desde CLAVE_PROD_SERV_SYNC_URL — NUNCA acepta una
// URL desde la petición, mismo criterio de seguridad que
// /catalogos/uso-cfdi/actualizar (evita exponer un punto de fetch a URLs
// arbitrarias). Sin esa variable configurada, responde 502 con un mensaje
// claro; el catálogo de ejemplo sigue funcionando mientras tanto.
app.post(
  '/api/admin/catalogo-clave-sat/actualizar',
  adminApiLimiter,
  requireAdminAuth,
  requireAdminArea('administrador', 'fiscal'),
  async (req, res) => {
    try {
      const catalogo = await sincronizarClaveProdServDesdeOrigen();
      const info = await getInfoCatalogoClaveProdServ();
      res.json({
        ok: true,
        mensaje: `Catálogo actualizado: ${catalogo.length} claves de producto/servicio.`,
        ...info,
      });
    } catch (err) {
      // Hallazgo M-16 (sonar.html): mismo criterio que Uso de CFDI arriba
      // — err.message puede traer la URL de origen o detalle de red.
      console.error('No se pudo sincronizar el catálogo de clave de producto/servicio:', err.message);
      res.status(502).json({ error: 'No se pudo sincronizar el catálogo. Intenta de nuevo más tarde.' });
    }
  }
);

// ---------- Configuración de correo SMTP ----------
// Pensado principalmente para Gmail (smtp.gmail.com), pero funciona con
// cualquier proveedor SMTP estándar. La contraseña guardada nunca se
// devuelve al frontend; solo se informa si ya hay una configurada.

app.get(
  '/api/admin/config/smtp',
  adminApiLimiter,
  requireAdminAuth,
  requireAdminArea(),
  asyncHandler(async (req, res) => {
    const config = await getConfigSmtp();
    res.json(await configSmtpParaMostrar(config));
  })
);

app.post(
  '/api/admin/config/smtp/revertir',
  adminApiLimiter,
  requireAdminAuth,
  requireAdminArea(),
  asyncHandler(async (req, res) => {
    const nuevo = await limpiarConexionSmtp();
    res.json(await configSmtpParaMostrar(nuevo));
  })
);

app.put(
  '/api/admin/config/smtp',
  adminApiLimiter,
  requireAdminAuth,
  requireAdminArea(),
  asyncHandler(async (req, res) => {
    const body = req.body || {};
    const host = sanitizeText(body.host, 255);
    const usuario = sanitizeText(body.usuario, 255);
    const nombreRemitente = sanitizeText(body.nombre_remitente, 200);
    const correoRemitente = sanitizeText(body.correo_remitente, 200);
    const correoContador = sanitizeText(body.correo_contador, 200).toLowerCase();
    // El cuerpo de estos correos va dentro de un correo real, no de
    // nuestras propias páginas — se usa sanitizeTextoLibre (sin escape de
    // HTML) para no corromper el texto que verá el destinatario. Punto 214:
    // mismo criterio que cuerpo_cliente, extendido a los otros 4 correos
    // que comparten el cascarón de marca.
    const cuerpoCliente = sanitizeTextoLibre(body.cuerpo_cliente, 5000);
    const cuerpoInvitacion = sanitizeTextoLibre(body.cuerpo_invitacion, 5000);
    const cuerpoRecuperacion = sanitizeTextoLibre(body.cuerpo_recuperacion, 5000);
    const cuerpoAvisoContador = sanitizeTextoLibre(body.cuerpo_aviso_contador, 5000);
    const cuerpoReporte = sanitizeTextoLibre(body.cuerpo_reporte, 5000);
    const cuerpoVenta = sanitizeTextoLibre(body.cuerpo_venta, 5000);
    const password = typeof body.password === 'string' ? body.password : '';
    const puerto = Number(body.puerto);
    const seguridad = body.seguridad;

    if (!host) {
      return res.status(400).json({ error: 'El host SMTP es obligatorio (ej. smtp.gmail.com).' });
    }
    if (!Number.isInteger(puerto) || puerto < 1 || puerto > 65535) {
      return res.status(400).json({ error: 'El puerto debe ser un número entre 1 y 65535.' });
    }
    if (seguridad !== 'starttls' && seguridad !== 'ssl') {
      return res.status(400).json({ error: 'Selecciona un tipo de seguridad válido (STARTTLS o SSL).' });
    }
    if (!usuario || !isValidEmail(usuario)) {
      return res.status(400).json({ error: 'El usuario SMTP debe ser un correo electrónico válido.' });
    }
    if (correoRemitente && !isValidEmail(correoRemitente)) {
      return res.status(400).json({ error: 'El correo del remitente no es válido.' });
    }
    if (correoContador && !isValidEmail(correoContador)) {
      return res.status(400).json({ error: 'El correo de quien va a facturar no es válido.' });
    }

    const nuevo = await setConfigSmtp({
      host,
      puerto,
      seguridad,
      usuario,
      password,
      nombre_remitente: nombreRemitente,
      correo_remitente: correoRemitente,
      correo_contador: correoContador,
      cuerpo_cliente: cuerpoCliente,
      cuerpo_invitacion: cuerpoInvitacion,
      cuerpo_recuperacion: cuerpoRecuperacion,
      cuerpo_aviso_contador: cuerpoAvisoContador,
      cuerpo_reporte: cuerpoReporte,
      cuerpo_venta: cuerpoVenta,
    });
    res.json(await configSmtpParaMostrar(nuevo));
  })
);

// "Correo de quien va a facturar" (destinatario de "nuevo ticket para
// facturar") es un destinatario fijo, no una credencial de CONEXIÓN —
// a diferencia del PUT de arriba, nunca exige host/usuario/puerto
// válidos, así que guarda sin importar si el tenant usa su propia
// conexión SMTP o el default de la plataforma.
app.put(
  '/api/admin/config/smtp/correo-contador',
  adminApiLimiter,
  requireAdminAuth,
  requireAdminArea(),
  asyncHandler(async (req, res) => {
    const correoContador = sanitizeText((req.body || {}).correo_contador, 200).toLowerCase();
    if (correoContador && !isValidEmail(correoContador)) {
      return res.status(400).json({ error: 'El correo de quien va a facturar no es válido.' });
    }
    await setCorreoContador(correoContador);
    res.json({ correo_contador: correoContador });
  })
);

// Punto 214: vista previa REAL de una plantilla — arma el HTML con la
// MISMA función que usa el envío real (construirCorreoBase), con datos de
// ejemplo en vez de los de un ticket/usuario real. El administrador nunca
// ve ni controla el logo/colores/estructura como código: solo manda el
// texto del párrafo, el servidor decide todo lo demás — el branding queda
// garantizado por construcción, no por convención de la UI.
const PLANTILLAS_CORREO_PREVIEW = {
  invitacion: () => ({
    eyebrow: 'Bienvenido',
    titulo: 'Tu cuenta ya está lista',
    filas: [
      { etiqueta: 'Perfil', valor: 'Administrador' },
      { etiqueta: 'Usuario', valor: 'EJEMPLO001' },
      { etiqueta: 'Contraseña temporal', valor: 'Ab3xY9zQ', destacado: true },
    ],
    cta: { href: '#', texto: 'Entrar al Panel de administración' },
    variables: { perfil: 'Administrador', usuario: 'EJEMPLO001' },
  }),
  recuperacion: () => ({
    eyebrow: 'Seguridad',
    titulo: 'Recupera tu acceso',
    filas: [],
    cta: { href: '#', texto: 'Elegir nueva contraseña' },
    variables: {},
  }),
  aviso_contador: () => ({
    eyebrow: 'Gestión de facturas',
    titulo: 'Nuevo ticket para facturar',
    filas: [
      { etiqueta: 'RFC', valor: 'XAXX010101000' },
      { etiqueta: 'Folio', valor: 'TK-000123', destacado: true },
    ],
    cta: { href: '#', texto: 'Ir al panel' },
    variables: { rfc: 'XAXX010101000', folio: 'TK-000123' },
  }),
  cliente: () => ({
    eyebrow: 'Gestión de facturas',
    titulo: 'Factura lista',
    filas: [],
    cta: { href: '#', texto: 'Entrar al Portal' },
    variables: { folio: 'TK-000123', rfc: 'XAXX010101000', marca: 'CLARVO by ADDV' },
  }),
  reporte: () => ({
    eyebrow: 'Reportes',
    titulo: 'Reporte de tickets y ventas',
    filas: [
      { etiqueta: 'Tickets', valor: '12' },
      { etiqueta: 'Ventas', valor: '8' },
      { etiqueta: 'Gastos', valor: '5' },
    ],
    cta: null,
    variables: { fecha: '05/sep/2026', hora: '18:30:00' },
  }),
};

app.post(
  '/api/admin/config/smtp/preview',
  adminApiLimiter,
  requireAdminAuth,
  requireAdminArea(),
  asyncHandler(async (req, res) => {
    const body = req.body || {};
    const tipo = sanitizeText(body.tipo, 30);
    const texto = sanitizeTextoLibre(body.texto, 5000);

    // Punto 335: "venta" no pasa por el cascarón genérico construirCorreoBase
    // (tiene su propio diseño de recibo, ver construirCorreoOrdenCompra) —
    // la vista previa llama a la función real con datos de ejemplo, para
    // que se vea EXACTAMENTE como el correo que de verdad recibe el
    // cliente, no la tarjeta genérica de los otros 5.
    if (tipo === 'venta') {
      const { html } = construirCorreoOrdenCompra({
        numeroCompra: 'OC-000123',
        fechaFormateada: { fecha: '05/sep/2026', hora: '18:30' },
        concepto: 'Colegiatura mensual',
        cantidad: 3400,
        ivaPorcentaje: 16,
        total: 3944,
        descuentoPorcentaje: null,
        descuentoMonto: null,
        email: 'ejemplo@correo.com',
        urlPortal: '#',
        logoUrl: null,
        marca: MARCA_DEFECTO,
        cuerpoVenta: texto,
      });
      return res.json({ html });
    }

    const generador = PLANTILLAS_CORREO_PREVIEW[tipo];
    if (!generador) {
      return res.status(400).json({ error: 'Tipo de plantilla no reconocido.' });
    }
    const { eyebrow, titulo, filas, cta, variables } = generador();
    const cuerpoConVariables = aplicarPlantilla(texto, variables);
    const { html } = construirCorreoBase({
      marca: MARCA_DEFECTO,
      eyebrow,
      titulo,
      filas,
      cta,
      parrafos: formatearParrafosCuerpo(cuerpoConVariables),
    });
    res.json({ html });
  })
);

// Envía un correo de prueba con el asunto y cuerpo que capture el
// administrador, usando la configuración SMTP ya guardada. Sirve para
// confirmar que las credenciales y el host/puerto son correctos antes de
// depender de esto en producción.
app.post(
  '/api/admin/config/smtp/prueba',
  adminApiLimiter,
  requireAdminAuth,
  requireAdminArea(),
  asyncHandler(async (req, res) => {
    const body = req.body || {};
    const destinatario = sanitizeText(body.destinatario, 200).toLowerCase();
    // El asunto nunca debe llevar saltos de línea (mitigación adicional
    // contra inyección de cabeceras SMTP), aunque nodemailer ya sanea esto.
    const asunto = sanitizeTextoLibre(body.asunto, 200).replace(/[\r\n]/g, ' ');
    const cuerpo = sanitizeTextoLibre(body.cuerpo, 5000);

    if (!isValidEmail(destinatario)) {
      return res.status(400).json({ error: 'Ingresa un correo destinatario válido.' });
    }
    if (!asunto) {
      return res.status(400).json({ error: 'El asunto es obligatorio.' });
    }
    if (!cuerpo) {
      return res.status(400).json({ error: 'El cuerpo del correo es obligatorio.' });
    }

    try {
      const { usandoDefault } = await enviarCorreo({ destinatario, asunto, cuerpo });
      // Un envío real exitoso es al menos tan buena señal como el handshake
      // de "Verificar conexión ahora" — se registra el mismo timestamp.
      // PERO solo si de verdad se usó la conexión PROPIA: si el envío salió
      // por el default de la plataforma (este tenant/sitio no tiene su
      // propio SMTP completo), marcar `ultima_verificacion_en` propio sería
      // mostrar "verificado" sobre una conexión que nunca se configuró
      // (bug real reportado por el usuario).
      const verificadoEn = usandoDefault ? null : await marcarSmtpVerificado();
      res.json({ ok: true, mensaje: `Correo de prueba enviado a ${destinatario}.`, verificadoEn, usandoDefault });
    } catch (err) {
      // 500, no 502 — un 502 aquí lo intercepta el error_page global de
      // nginx (proxy_intercept_errors, ver frontend/nginx.conf.template) y
      // lo disfraza de "sitio caído" (mismo bug ya corregido en
      // /api/aclaraciones, PROJECT_STATE.md punto 170). Esto es un fallo de
      // negocio (credenciales/host malos), no de infraestructura.
      // Hallazgo M-16 (sonar.html) revisado y NO aplicado aquí a propósito:
      // el admin que dispara este botón es el MISMO que configuró el SMTP
      // — genericizar el error rompería el autodiagnóstico ("Invalid
      // login", "ECONNREFUSED :587") que es el propósito explícito de este
      // endpoint. Sí se registra server-side para trazabilidad.
      console.error('Prueba de SMTP falló:', err.message);
      res.status(500).json({ error: err.message || 'No se pudo enviar el correo de prueba.' });
    }
  })
);

// Handshake de solo-verificación (sin enviar correo) contra la
// configuración YA GUARDADA — acción ligera para confirmar host/puerto/
// credenciales sin depender de tener un destinatario a la mano.
app.post(
  '/api/admin/config/smtp/verificar',
  adminApiLimiter,
  requireAdminAuth,
  requireAdminArea(),
  asyncHandler(async (req, res) => {
    try {
      const verificadoEn = await verificarConexionSmtp();
      res.json({ ok: true, verificadoEn });
    } catch (err) {
      // 500, no 502 — mismo motivo que /prueba arriba. Mismo criterio de
      // M-16 revisado y NO genericizado (ver comentario completo arriba):
      // autodiagnóstico del propio admin que configuró el SMTP.
      console.error('Verificación de SMTP falló:', err.message);
      res.status(500).json({ error: err.message || 'No se pudo verificar la conexión SMTP.' });
    }
  })
);


// función siempre tienen eliminado_en = NULL, así que aparecen igual que
// antes en la vista de activos.
app.get(
  '/api/admin/registros',
  adminApiLimiter,
  requiereFacturacionActiva,
  requireAdminAuth,
  requireAdminArea('administrador', 'fiscal'),
  asyncHandler(async (req, res) => {
    const verPapelera = req.query.papelera === 'true';
    const condicion = verPapelera ? 'eliminado_en IS NOT NULL' : 'eliminado_en IS NULL';

    const [registros] = await pool.query(
      `SELECT id, nombre, tipo_persona, rfc, email,
              archivo_nombre_original, archivo_mime, archivo_tamano_bytes,
              regimen_fiscal, codigo_postal, eliminado_en,
              creado_en, actualizado_en
       FROM registros
       WHERE ${condicion}
       ORDER BY actualizado_en DESC`
    );
    res.json({ total: registros.length, registros });
  })
);

// Borrado lógico: marca el registro como eliminado (lo manda a la
// papelera) sin tocar el archivo en disco ni la fila en la base de datos.
// Se puede restaurar después. No afecta registros ya eliminados.
app.delete(
  '/api/admin/registros/:id',
  adminApiLimiter,
  requiereFacturacionActiva,
  requireAdminAuth,
  requireAdminArea('fiscal'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ error: 'Identificador invalido.' });
    }

    const ahora = new Date();
    const [resultado] = await pool.query(
      'UPDATE registros SET eliminado_en = ? WHERE id = ? AND eliminado_en IS NULL',
      [ahora, id]
    );

    if (resultado.affectedRows === 0) {
      return res.status(404).json({ error: 'Registro no encontrado o ya estaba eliminado.' });
    }
    res.json({ ok: true, mensaje: 'Registro movido a la papelera.' });
  })
);

// Restaura un registro que estaba en la papelera (deshace el borrado lógico).
app.post(
  '/api/admin/registros/:id/restaurar',
  adminApiLimiter,
  requiereFacturacionActiva,
  requireAdminAuth,
  requireAdminArea('fiscal'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ error: 'Identificador invalido.' });
    }

    const [resultado] = await pool.query(
      'UPDATE registros SET eliminado_en = NULL WHERE id = ? AND eliminado_en IS NOT NULL',
      [id]
    );

    if (resultado.affectedRows === 0) {
      return res.status(404).json({ error: 'Registro no encontrado en la papelera.' });
    }
    res.json({ ok: true, mensaje: 'Registro restaurado.' });
  })
);

// Borrado físico: elimina el archivo del disco y la fila de la base de
// datos de forma permanente. No se puede deshacer. Se espera que el
// registro ya esté en la papelera (el frontend solo expone este botón ahí),
// pero el backend no lo exige para no bloquear una limpieza manual directa.
app.delete(
  '/api/admin/registros/:id/permanente',
  adminApiLimiter,
  requiereFacturacionActiva,
  requireAdminAuth,
  requireAdminArea('fiscal'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ error: 'Identificador invalido.' });
    }

    const [filas] = await pool.query('SELECT * FROM registros WHERE id = ?', [id]);
    const registro = filas[0];
    if (!registro) {
      return res.status(404).json({ error: 'Registro no encontrado.' });
    }

    try {
      await storage.eliminarArchivo(storage.prefijoTenant(req), null, registro.archivo_nombre_guardado);
    } catch (e) {
      console.error('No se pudo borrar el archivo en el almacenamiento:', e);
      // Continua de todas formas para no dejar un registro huerfano
      // imposible de borrar solo porque el archivo ya no esta accesible.
    }

    await pool.query('DELETE FROM registros WHERE id = ?', [id]);
    res.json({ ok: true, mensaje: 'Registro y archivo eliminados permanentemente.' });
  })
);

// Sirve el archivo original de un registro para visualizarlo o descargarlo.
app.get(
  '/api/admin/archivo/:id',
  adminApiLimiter,
  requiereFacturacionActiva,
  requireAdminAuth,
  requireAdminArea('administrador', 'fiscal'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ error: 'Identificador invalido.' });
    }

    const [filas] = await pool.query('SELECT * FROM registros WHERE id = ?', [id]);
    const registro = filas[0];
    if (!registro) {
      return res.status(404).json({ error: 'Registro no encontrado.' });
    }

    const prefijoArchivo = storage.prefijoTenant(req);
    if (!(await storage.existeArchivo(prefijoArchivo, null, registro.archivo_nombre_guardado))) {
      return res.status(404).json({ error: 'El archivo ya no existe en el servidor.' });
    }

    res.setHeader('Content-Type', registro.archivo_mime);
    const originalName = registro.archivo_nombre_original || 'archivo';
    const asciiFallback = originalName.replace(/[^\x20-\x7E]/g, '_').replace(/"/g, "'");
    res.setHeader(
      'Content-Disposition',
      `inline; filename="${asciiFallback}"; filename*=UTF-8''${encodeURIComponent(originalName)}`
    );
    await storage.enviarArchivoARespuesta(prefijoArchivo, null, registro.archivo_nombre_guardado, res);
  })
);

// §58: sucursales asociadas al tenant actual (mismo grupo de sucursales,
// ver backend/utils/auth.js) — alimenta el switcher del sidebar en
// admin.js. Cualquier perfil autenticado puede verlo (no solo
// administrador): un usuario de sucursal compartida puede tener perfil
// "fiscal". Sin tenant resuelto o sin grupo, responde lista vacía sin
// tocar la BD de control.
app.get(
  '/api/admin/sucursales-hermanas',
  adminApiLimiter,
  requireAdminAuth,
  asyncHandler(async (req, res) => {
    if (!req.tenant || !req.tenant.grupoSucursalId) {
      return res.json({ sucursales: [] });
    }
    const poolControl = obtenerPoolControl();
    const [filas] = await poolControl.query(
      `SELECT slug, nombre_empresa FROM tenants
        WHERE grupo_sucursal_id = ? AND estado = 'activo'
        ORDER BY nombre_empresa ASC`,
      [req.tenant.grupoSucursalId]
    );
    res.json({
      sucursales: filas.map((f) => ({
        slug: f.slug,
        nombre_empresa: f.nombre_empresa,
        actual: f.slug === req.tenant.slug,
      })),
    });
  })
);

// ---------- Administración de usuarios (clientes, administradores y fiscales) ----------

// Lista todas las cuentas de usuario, sin exponer el hash de la
// contraseña. Sirve tanto para ubicar a un cliente y restablecer su
// contraseña, como para administrar las cuentas de administradores/fiscales
// creadas desde este mismo panel. Filtro opcional ?perfil=cliente|administrador|fiscal|ventas.
app.get(
  '/api/admin/usuarios',
  adminApiLimiter,
  requireAdminAuth,
  requireAdminArea('administrador'),
  asyncHandler(async (req, res) => {
    const perfil = sanitizeText(req.query.perfil, 20);
    const perfilesValidos = ['cliente', 'administrador', 'fiscal', 'ventas', 'inventario'];

    let sql = `SELECT id, rfc, telefono, email, debe_cambiar_password, perfil, activo, suspendido_motivo, es_cuenta_raiz, creado_en, actualizado_en FROM usuarios`;
    const params = [];
    if (perfil && perfilesValidos.includes(perfil)) {
      sql += ' WHERE perfil = ?';
      params.push(perfil);
    }
    sql += ' ORDER BY creado_en DESC';

    const [usuarios] = await pool.query(sql, params);
    res.json({ total: usuarios.length, usuarios });
  })
);

// Crea una cuenta de usuario directamente desde el panel de administración
// (a diferencia del alta de "cliente" normal, que el propio usuario hace
// en login.html). Es la única forma de crear cuentas con perfil
// "administrador", "fiscal" o "ventas" — no hay registro público para esos
// perfiles, a propósito, para que solo un administrador ya autenticado
// pueda otorgar ese nivel de acceso. Para "cliente", el campo se valida
// como un RFC real; para los otros 3, se trata como un nombre de usuario
// flexible (no todos tienen o quieren usar su RFC real para esto).
app.post(
  '/api/admin/usuarios',
  adminApiLimiter,
  requireAdminAuth,
  requireAdminArea('administrador'),
  asyncHandler(async (req, res) => {
    const body = req.body || {};
    const perfil = sanitizeText(body.perfil, 20);
    const perfilesValidos = ['cliente', 'administrador', 'fiscal', 'ventas', 'inventario'];
    if (!perfilesValidos.includes(perfil)) {
      return res.status(400).json({ error: 'Selecciona un perfil válido (cliente, administrador, fiscal o ventas).' });
    }

    // Facturación apagada en este tenant: el RFC deja de pedirse para
    // perfil "cliente" (no tiene para qué facturar) — se genera un
    // identificador interno en su lugar. No aplica a administrador/
    // fiscal/ventas/inventario: para esos perfiles el campo es un
    // nombre de usuario, nunca un RFC real, sin relación con Facturación.
    const facturacionActiva = await facturacionActivaEnRequest(req);
    let rfc = sanitizeText(body.rfc, 50).toUpperCase();
    if (perfil === 'cliente') {
      if (facturacionActiva && !isValidRFCRequerido(rfc)) {
        return res.status(400).json({ error: 'Ingresa un RFC válido.' });
      }
      if (!facturacionActiva) {
        rfc = await generarIdentificadorSinFiscalUnico();
      }
    } else {
      // Punto 383 (corrección del usuario sobre el addendum del mismo
      // punto): "correo o RFC basta" aplica a perfil "cliente" (ya
      // existía, arriba) — para administrador/fiscal/ventas/inventario
      // correo Y nombre de usuario son AMBOS obligatorios, nunca
      // opcionales. Dejar el nombre de usuario opcional habría obligado
      // a loguear con un identificador interno opaco (SINFISCAL-...) si
      // el correo-login (abajo, auth.js) alguna vez fallara o el operador
      // lo olvidara — riesgo real de quedarse sin forma de entrar al
      // panel. El login SÍ acepta rfc O correo (auth.js) como
      // conveniencia adicional, pero la CAPTURA exige los dos.
      if (!rfc || rfc.length < 3) {
        return res.status(400).json({ error: 'El nombre de usuario debe tener al menos 3 caracteres.' });
      }
      if (!/^[A-Z0-9._-]+$/i.test(rfc)) {
        return res.status(400).json({ error: 'El nombre de usuario solo puede tener letras, números, puntos, guiones y guiones bajos.' });
      }
    }

    const telefono = sanitizeText(body.telefono, 20);
    if (telefono && !isValidTelefono(telefono)) {
      return res.status(400).json({ error: 'El teléfono no es válido.' });
    }
    if (perfil === 'cliente' && !telefono) {
      return res.status(400).json({ error: 'El teléfono es obligatorio para clientes.' });
    }

    // El correo es obligatorio para CUALQUIER perfil creado desde el panel
    // (no solo clientes) — es el único dato con el que se le puede avisar
    // a la persona que ya tiene una cuenta, así que sin él no habría forma
    // de invitarla al portal.
    const email = sanitizeText(body.email, 200).toLowerCase();
    if (!email || !isValidEmail(email)) {
      return res.status(400).json({ error: 'El correo electrónico es obligatorio y debe ser válido.' });
    }

    const password = typeof body.password === 'string' ? body.password : '';
    const errorPassword = validarPassword(password);
    if (errorPassword) {
      return res.status(400).json({ error: errorPassword });
    }
    const forzarCambio = body.forzar_cambio === true;

    const [existentes] = await pool.query('SELECT id FROM usuarios WHERE rfc = ?', [rfc]);
    if (existentes.length > 0) {
      return res.status(409).json({ error: 'Ya existe una cuenta con ese RFC o nombre de usuario.' });
    }

    // Punto 244 (mapeo con CLARVO_Planes.md): cuota de cuentas de panel
    // (administrador/fiscal/ventas/inventario) por tenant, configurada
    // desde /control. Nunca aplica a "cliente" (esas cuentas son la base
    // de clientes del negocio, no "asientos" del plan) ni al sitio base
    // (sin req.tenant, sin cuota — comportamiento de siempre).
    const PERFILES_CUOTA = ['administrador', 'fiscal', 'ventas', 'inventario'];
    if (req.tenant && req.tenant.maxUsuarios != null && PERFILES_CUOTA.includes(perfil)) {
      // Mismo filtro activo=1 que GET /api/admin/mi-cuenta y
      // /internal/aplicar-limite-usuarios — una cuenta archivada no debe
      // contar contra la cuota, o un tenant con historial nunca podría
      // dar de alta a alguien nuevo aunque tenga cupo real disponible.
      const [[{ total }]] = await pool.query(
        `SELECT COUNT(*) AS total FROM usuarios WHERE activo = 1 AND perfil IN (${PERFILES_CUOTA.map(() => '?').join(',')})`,
        PERFILES_CUOTA
      );
      if (total >= req.tenant.maxUsuarios) {
        return res.status(400).json({
          error: `Llegaste al máximo de ${req.tenant.maxUsuarios} usuarios de panel permitidos para esta empresa. Contacta a soporte para ampliar tu cuota.`,
          codigo: 'CUOTA_USUARIOS_EXCEDIDA',
        });
      }
    }

    const passwordHash = hashPassword(password);
    const ahora = new Date();
    const [resultado] = await pool.query(
      `INSERT INTO usuarios (rfc, telefono, email, password_hash, debe_cambiar_password, perfil, creado_en, actualizado_en)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [rfc, telefono || '', email, passwordHash, forzarCambio ? 1 : 0, perfil, ahora, ahora]
    );

    // La invitación es "fire-and-forget": si el correo no se pudo enviar
    // (SMTP sin configurar, credenciales incorrectas, etc.), la cuenta ya
    // se creó correctamente de todas formas — el administrador puede
    // darle las credenciales por otro medio. Nunca se bloquea la creación
    // de la cuenta por esto.
    // La URL del portal se detecta de la propia petición (protocolo +
    // host que el navegador del administrador usó para llegar aquí) en
    // vez de depender de una variable de entorno fija — así el enlace
    // funciona igual en localhost, una IP de red local, o un dominio real
    // con HTTPS, sin configurar nada aparte. Requiere `trust proxy`
    // habilitado arriba para que `req.protocol` refleje el protocolo real
    // detrás de nginx.
    const urlPortal = detectarUrlPortal(req);
    (async () => {
      const configGlobalInvitacion = await getConfiguracionGlobal();
      await enviarInvitacionPortal({
        email,
        rfc,
        password,
        perfil,
        urlPortal,
        marca: marcaDelTenant(req),
        logoUrl: logoUrlDelTenant(req, urlPortal, configGlobalInvitacion),
        colores: coloresCorreoTenant(req),
      });
    })().catch((err) => {
      console.error('No se pudo enviar la invitación al portal:', err.message);
    });

    res.status(201).json({ ok: true, id: resultado.insertId, rfc, perfil, mensaje: 'Cuenta creada correctamente.' });
  })
);

// Restablece la contraseña de un usuario. El administrador captura la
// nueva contraseña directamente (con las mismas reglas que el registro
// público), ya que no hay un flujo de correo de recuperación en esta app.
app.put(
  '/api/admin/usuarios/:id/password',
  adminApiLimiter,
  requireAdminAuth,
  requireAdminArea('administrador'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ error: 'Identificador inválido.' });
    }

    const body = req.body || {};
    const password = typeof body.password === 'string' ? body.password : '';
    const forzarCambio = body.forzar_cambio === true;

    // Punto 418: el step-up "contraseña actual del operador" que exigía
    // el Hallazgo M-09 (sonar.html, 2026-10-14) se retiró a propósito —
    // confundía a quien resetea la contraseña de OTRO usuario (se le
    // pedía SU propia contraseña, no la del usuario objetivo, y no hay
    // forma intuitiva de comunicar eso en un modal). Decisión explícita
    // del usuario (2026-10-23): el control compensatorio es la bitácora
    // de auditoría de `/api/admin` (ya registra quién/cuándo/sobre qué id
    // para esta ruta, sin cambios). `PUT /api/admin/mi-cuenta/password`
    // (cambiar TU PROPIA contraseña) nunca tuvo este problema — ahí el
    // operador sí conoce la contraseña que se le pide — y sigue exigiendo
    // la actual sin cambios.
    const errorPassword = validarPassword(password);
    if (errorPassword) {
      return res.status(400).json({ error: errorPassword });
    }

    const passwordHash = hashPassword(password);
    const [resultado] = await pool.query(
      'UPDATE usuarios SET password_hash = ?, debe_cambiar_password = ?, actualizado_en = ? WHERE id = ?',
      [passwordHash, forzarCambio ? 1 : 0, new Date(), id]
    );
    if (resultado.affectedRows === 0) {
      return res.status(404).json({ error: 'Usuario no encontrado.' });
    }
    res.json({ ok: true, mensaje: 'Contraseña actualizada correctamente.' });
  })
);

// Edita los datos de una cuenta existente (perfil, RFC/usuario, correo,
// teléfono) — reutiliza exactamente las mismas reglas de validación que
// POST /api/admin/usuarios. La contraseña NO se toca aquí: eso sigue
// siendo responsabilidad de PUT /api/admin/usuarios/:id/password (el
// botón "Restablecer contraseña" ya existente), para no mezclar dos
// flujos distintos en un mismo formulario.
app.put(
  '/api/admin/usuarios/:id',
  adminApiLimiter,
  requireAdminAuth,
  requireAdminArea('administrador'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ error: 'Identificador inválido.' });
    }

    const [filasActuales] = await pool.query('SELECT * FROM usuarios WHERE id = ?', [id]);
    const usuarioActual = filasActuales[0];
    if (!usuarioActual) {
      return res.status(404).json({ error: 'Usuario no encontrado.' });
    }

    const body = req.body || {};
    const perfil = sanitizeText(body.perfil, 20);
    const perfilesValidos = ['cliente', 'administrador', 'fiscal', 'ventas', 'inventario'];
    if (!perfilesValidos.includes(perfil)) {
      return res.status(400).json({ error: 'Selecciona un perfil válido (cliente, administrador, fiscal o ventas).' });
    }

    // Facturación apagada: el RFC de un cliente no se toca en la edición
    // — ni se exige uno nuevo ni se regenera el identificador interno que
    // ya tenga, se conserva tal cual estaba (si en algún momento tuvo un
    // RFC real capturado con Facturación activa, editarlo ahora con
    // Facturación apagada NO debe borrarlo).
    const facturacionActiva = await facturacionActivaEnRequest(req);
    let rfc = sanitizeText(body.rfc, 50).toUpperCase();
    if (perfil === 'cliente') {
      if (!facturacionActiva) {
        rfc = usuarioActual.rfc;
      } else if (!isValidRFCRequerido(rfc)) {
        return res.status(400).json({ error: 'Ingresa un RFC válido.' });
      }
    } else {
      if (!rfc || rfc.length < 3) {
        return res.status(400).json({ error: 'El nombre de usuario debe tener al menos 3 caracteres.' });
      }
      if (!/^[A-Z0-9._-]+$/i.test(rfc)) {
        return res.status(400).json({ error: 'El nombre de usuario solo puede tener letras, números, puntos, guiones y guiones bajos.' });
      }
    }

    const telefono = sanitizeText(body.telefono, 20);
    if (telefono && !isValidTelefono(telefono)) {
      return res.status(400).json({ error: 'El teléfono no es válido.' });
    }
    if (perfil === 'cliente' && !telefono) {
      return res.status(400).json({ error: 'El teléfono es obligatorio para clientes.' });
    }

    const email = sanitizeText(body.email, 200).toLowerCase();
    if (!email || !isValidEmail(email)) {
      return res.status(400).json({ error: 'El correo electrónico es obligatorio y debe ser válido.' });
    }

    // Evita que un administrador se quite a sí mismo el acceso al panel
    // por accidente, cambiando su propio perfil de administrador/fiscal/
    // ventas a cliente mientras tiene la sesión iniciada con esa misma
    // cuenta — mismo espíritu que ya protege a DELETE /api/admin/usuarios/:id
    // contra la auto-eliminación.
    if (
      usuarioActual.rfc === req.adminUser &&
      ['administrador', 'fiscal', 'ventas'].includes(usuarioActual.perfil) &&
      perfil === 'cliente'
    ) {
      return res.status(400).json({
        error: 'No puedes cambiar tu propio perfil a "cliente" mientras tienes la sesión iniciada — perderías acceso al panel.',
      });
    }

    // Punto 244: mismo cierre de cuota que POST /api/admin/usuarios —
    // sin esto, editar una cuenta "cliente" ya existente a
    // administrador/fiscal/ventas/inventario sería una forma de saltarse
    // el límite configurado en /control. Solo aplica cuando este PUT
    // agrega una cuenta NUEVA a la cuota (el perfil anterior no contaba,
    // el nuevo sí). Mismos 4 perfiles y mismo filtro activo=1 que
    // PERFILES_CUOTA de arriba — antes excluía 'inventario' y no
    // filtraba activo=1 (mismo bug ya corregido en GET /api/admin/mi-cuenta,
    // punto 450).
    const PERFILES_CUOTA_EDIT = ['administrador', 'fiscal', 'ventas', 'inventario'];
    if (
      req.tenant &&
      req.tenant.maxUsuarios != null &&
      PERFILES_CUOTA_EDIT.includes(perfil) &&
      !PERFILES_CUOTA_EDIT.includes(usuarioActual.perfil)
    ) {
      const [[{ total }]] = await pool.query(
        `SELECT COUNT(*) AS total FROM usuarios WHERE activo = 1 AND perfil IN (${PERFILES_CUOTA_EDIT.map(() => '?').join(',')})`,
        PERFILES_CUOTA_EDIT
      );
      if (total >= req.tenant.maxUsuarios) {
        return res.status(400).json({
          error: `Llegaste al máximo de ${req.tenant.maxUsuarios} usuarios de panel permitidos para esta empresa. Contacta a soporte para ampliar tu cuota.`,
          codigo: 'CUOTA_USUARIOS_EXCEDIDA',
        });
      }
    }

    // Unicidad del RFC/usuario, excluyendo la propia fila que se está editando.
    const [existentes] = await pool.query('SELECT id FROM usuarios WHERE rfc = ? AND id != ?', [rfc, id]);
    if (existentes.length > 0) {
      return res.status(409).json({ error: 'Ya existe otra cuenta con ese RFC o nombre de usuario.' });
    }

    const ahora = new Date();
    await pool.query(
      `UPDATE usuarios SET rfc = ?, email = ?, telefono = ?, perfil = ?, actualizado_en = ? WHERE id = ?`,
      [rfc, email, telefono || '', perfil, ahora, id]
    );

    res.json({ ok: true, id, rfc, perfil, mensaje: 'Usuario actualizado correctamente.' });
  })
);

// Suspende/reactiva una cuenta sin borrarla — aplica a los 4 perfiles
// (cliente, ventas, fiscal, administrador). Una cuenta suspendida sigue
// contando contra la cuota de usuarios de panel del tenant (no libera el
// "asiento", igual que un empleado suspendido no libera su licencia hasta
// darlo de baja de verdad) — decisión explícita, ver PROJECT_STATE.md.
app.put(
  '/api/admin/usuarios/:id/estado',
  adminApiLimiter,
  requireAdminAuth,
  requireAdminArea('administrador'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ error: 'Identificador inválido.' });
    }
    const activo = req.body && req.body.activo === true;
    if (req.body && typeof req.body.activo !== 'boolean') {
      return res.status(400).json({ error: 'Falta indicar el nuevo estado (activo).' });
    }

    const [filas] = await pool.query('SELECT rfc FROM usuarios WHERE id = ?', [id]);
    const usuario = filas[0];
    if (!usuario) {
      return res.status(404).json({ error: 'Usuario no encontrado.' });
    }

    // Mismo candado que ya existe para "no te puedes eliminar a ti mismo"
    // — nadie se corta su propio acceso por accidente desde la sesión con
    // la que está trabajando.
    if (!activo && usuario.rfc === req.adminUser) {
      return res.status(400).json({ error: 'No puedes suspender tu propia cuenta mientras tienes la sesión iniciada.' });
    }

    // Reactivar siempre limpia `suspendido_motivo` (punto 349-350-351,
    // regla 9) — si la cuenta había sido suspendida automáticamente por
    // el límite de usuarios del plan, un administrador reactivándola a
    // mano es una decisión nueva y explícita, no debe seguir leyéndose
    // como "suspendida por el sistema". Suspender a mano SIEMPRE deja
    // motivo en NULL (nunca pisa un motivo con un valor que no sea este
    // mecanismo automático).
    if (activo) {
      await pool.query('UPDATE usuarios SET activo = 1, suspendido_motivo = NULL, actualizado_en = ? WHERE id = ?', [new Date(), id]);
    } else {
      await pool.query('UPDATE usuarios SET activo = 0, actualizado_en = ? WHERE id = ?', [new Date(), id]);
    }
    res.json({
      ok: true,
      activo,
      mensaje: activo ? 'Usuario reactivado correctamente.' : 'Usuario suspendido correctamente.',
    });
  })
);

// Punto 418: marca una cuenta perfil "administrador" como la cuenta
// raíz/maestra — única por tenant (y por sitio base): es la que ve
// "Datos de pago" en Mi Cuenta (junto con el mecanismo admin_users, que
// ya tiene acceso total sin restricciones por diseño). Exclusiva: antes
// de marcar la nueva, se desmarca cualquier otra que ya lo fuera.
app.put(
  '/api/admin/usuarios/:id/raiz',
  adminApiLimiter,
  requireAdminAuth,
  requireAdminArea('administrador'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ error: 'Identificador inválido.' });
    }

    const [filas] = await pool.query('SELECT id, perfil FROM usuarios WHERE id = ?', [id]);
    const usuario = filas[0];
    if (!usuario) {
      return res.status(404).json({ error: 'Usuario no encontrado.' });
    }
    if (usuario.perfil !== 'administrador') {
      return res.status(400).json({ error: 'Solo una cuenta con perfil administrador puede ser la cuenta raíz/maestra.' });
    }

    await pool.query('UPDATE usuarios SET es_cuenta_raiz = 0 WHERE es_cuenta_raiz = 1');
    await pool.query('UPDATE usuarios SET es_cuenta_raiz = 1, actualizado_en = ? WHERE id = ?', [new Date(), id]);

    res.json({ ok: true, mensaje: 'Cuenta raíz/maestra actualizada correctamente.' });
  })
);

// Elimina una cuenta de usuario de forma permanente (no hay papelera para
// cuentas — a diferencia de constancias/tickets, no hay un archivo que
// preservar, y el administrador siempre puede volver a crear la cuenta si
// se equivocó). No afecta los registros/tickets que esa persona ya haya
// subido: esos se identifican por RFC, no por el id de esta tabla, así
// que quedan intactos aunque se borre la cuenta.
app.delete(
  '/api/admin/usuarios/:id',
  adminApiLimiter,
  requireAdminAuth,
  requireAdminArea('administrador'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ error: 'Identificador inválido.' });
    }

    const [filas] = await pool.query('SELECT rfc, es_cuenta_raiz FROM usuarios WHERE id = ?', [id]);
    const usuario = filas[0];
    if (!usuario) {
      return res.status(404).json({ error: 'Usuario no encontrado.' });
    }

    // Evita que un administrador se elimine a sí mismo por accidente
    // mientras tiene la sesión iniciada con esa misma cuenta (req.adminUser
    // es el RFC/usuario con el que se autenticó, ver requireAdminAuth en
    // backend/utils/auth.js).
    if (usuario.rfc === req.adminUser) {
      return res.status(400).json({ error: 'No puedes eliminar tu propia cuenta mientras tienes la sesión iniciada.' });
    }

    // La cuenta raíz/maestra nunca se elimina directamente — hay que
    // reasignarla a otro administrador primero (desde /admin → Usuarios o
    // desde /control), igual que el candado de "no te elimines a ti
    // mismo" de arriba: nunca dejar al tenant sin nadie viendo "Datos de
    // pago" en Mi Cuenta.
    if (usuario.es_cuenta_raiz) {
      return res.status(400).json({ error: 'No puedes eliminar la cuenta raíz/maestra — reasígnala a otro administrador primero.' });
    }

    await pool.query('DELETE FROM usuarios WHERE id = ?', [id]);
    res.json({ ok: true, mensaje: 'Usuario eliminado correctamente.' });
  })
);

// ---------- Mi Cuenta (autoservicio de la sesión actual) ----------
// A diferencia de "Usuarios" (administra CUALQUIER cuenta, solo perfil
// administrador), esto es lo que la propia sesión autenticada puede ver/
// editar de sí misma — disponible para cualquier perfil (administrador/
// fiscal/ventas/super). Solo expone datos 100% reales: no hay 2FA,
// bitácora de sesiones ni suscripción/Market implementados todavía (ver
// PROJECT_STATE.md puntos 272/274) — se omiten aquí a propósito, en vez
// de fabricarlos, hasta que esos pendientes se resuelvan aparte.
//
// Solo el mecanismo 'perfil_bd' (ver requireAdminAuth en utils/auth.js)
// tiene una fila real en `usuarios` que editar — ADMIN_USERS (env var,
// perfil 'super'), las credenciales API y el usuario de sucursal
// compartido (BD de control) no tienen fila aquí, así que sus datos
// personales no son editables desde esta ruta.
app.get(
  '/api/admin/mi-cuenta',
  adminApiLimiter,
  requireAdminAuth,
  asyncHandler(async (req, res) => {
    const editable = req.adminMecanismo === 'perfil_bd';
    let datos = null;
    // Punto 418: admin_users (el "super" real, sin fila en `usuarios`) ya
    // tiene acceso total sin restricciones por diseño — se trata como
    // cuenta raíz para efectos de "Datos de pago" sin necesitar una fila
    // que marcar. perfil_bd sí tiene fila: su es_cuenta_raiz real decide.
    let esCuentaRaiz = req.adminMecanismo === 'admin_users';
    if (editable) {
      const [filas] = await pool.query(
        'SELECT nombre, telefono, email, es_cuenta_raiz FROM usuarios WHERE rfc = ? LIMIT 1',
        [req.adminUser]
      );
      const fila = filas[0];
      datos = fila
        ? { nombre: fila.nombre || '', telefono: fila.telefono || '', email: fila.email || '' }
        : null;
      esCuentaRaiz = !!(fila && fila.es_cuenta_raiz);
    }

    const respuesta = {
      usuario: req.adminUser,
      perfil: req.adminPerfil,
      mecanismo: req.adminMecanismo,
      editable: editable && !!datos,
      datos,
      // Ícono de soporte del header: disponible para CUALQUIER perfil real
      // del tenant/sitio base (administrador, fiscal, ventas, inventario —
      // no solo la cuenta raíz, decisión explícita del usuario). Sigue sin
      // mostrarse a `admin_users` (staff de Clarvo, no tiene sentido que se
      // contacte a sí mismo) ni a credenciales API/usuario de sucursal
      // (`editable`/`datos` ya los excluye, son el mismo candado que ya
      // acota "Mi Cuenta" a mecanismo `perfil_bd`).
      soporteDisponible: editable && !!datos,
    };

    // Identidad de la empresa/tenant + conteo de operadores: solo
    // administrador/super (info de negocio, no de un operador cualquiera
    // — mismo criterio de alcance que "Perfiles y roles de acceso").
    if (req.adminPerfil === 'administrador' || req.adminPerfil === 'super') {
      const config = await getConfiguracionGlobal();
      const zona = ZONAS_HORARIAS_MEXICO.find((z) => z.id === config.zona_horaria);
      // Mismos 4 perfiles y mismo filtro activo=1 que PERFILES_CUOTA en
      // creación/edición de usuarios (líneas ~1256/4715/4901) — antes
      // excluía 'inventario' y no filtraba activo=1, por lo que este
      // conteo podía mostrar menos operadores que los que de verdad
      // cuentan contra la cuota (bug real: "Llevas 3 de 1" con 4 activos).
      const [[{ total_operadores: totalOperadores }]] = await pool.query(
        "SELECT COUNT(*) AS total_operadores FROM usuarios WHERE activo = 1 AND perfil IN ('administrador', 'fiscal', 'ventas', 'inventario')"
      );
      const urlPortalBase = detectarUrlPortal(req);
      respuesta.empresa = {
        razonSocial: config.razon_social_compania || '',
        rfc: config.rfc_compania || '',
        regimenFiscal: config.regimen_fiscal_compania || '',
        codigoPostal: config.codigo_postal_compania || '',
        claveSat: config.clave_sat || '',
        zonaHorariaId: config.zona_horaria,
        zonaHorariaEtiqueta: zona ? zona.etiqueta : config.zona_horaria,
        tenantSlug: req.tenant ? req.tenant.slug : null,
        nombreEmpresaTenant: req.tenant ? req.tenant.nombreEmpresa : null,
        // Bug real reportado en producción: urlPortal se mandaba pelado
        // (`https://clarvo.mx/<slug>`) — esa ruta no existe para nginx
        // (segmento 4, requiere nombre de página), daba 404 "no
        // encontrado". Con sufijo `/login` sí resuelve. urlAdmin (nuevo)
        // para que el tenant también tenga a la mano el link de SU panel.
        urlPortal: urlPortalBase ? `${urlPortalBase}/login` : '',
        urlAdmin: urlPortalBase ? `${urlPortalBase}/admin` : '',
        totalOperadores,
        maxUsuarios: req.tenant ? req.tenant.maxUsuarios : null,
        // Punto 375: switch real "Portal de clientes" (antes decorativo,
        // "pendiente 269") — portalClientesActivo es la pausa propia del
        // admin (lo que este switch prende/apaga); portalClientesPlanHabilitado
        // es el ceiling de /control (si está apagado ahí, el switch se
        // bloquea en la UI — "solo desde control se puede habilitar").
        // Sin tenant (sitio base) no hay ceiling de plan, siempre true.
        portalClientesActivo: req.tenant ? !req.tenant.portalClientesPausado : !config.portal_clientes_pausado,
        portalClientesPlanHabilitado: req.tenant ? req.tenant.portalClientesHabilitadoPlan : true,
      };

      // Tarjeta "Plan de suscripción" de Mi Cuenta: sin tenant (sitio base
      // ADDV) no hay fila en control_tenants.tenants que leer — siempre
      // "ilimitada", mismo criterio que portalClientesPlanHabilitado arriba.
      // Con tenant: plan/estatus/ciclo vienen de Control (nunca se guardan
      // en el tenant), y masterPendiente detecta si ya existe un usuario
      // 'administrador' — si no hay ninguno, se expone el correo del
      // comprador (contacto_email, ya obligatorio desde el alta de empresa
      // en /control) para prellenar el alta del usuario master; con un
      // master ya activo, el correo no se expone (mismo criterio que
      // contactoEmailPortalApagado — exponer un dato solo cuando hace falta).
      // Propuesta A5 (indicador de espacio en Mi Cuenta): sin tenant
      // (sitio base) no hay cuota que medir — se omite el bloque entero
      // (nunca "ilimitado" aquí: el sitio base ni siquiera usa Garage por
      // tenant). Con tenant: discoCuotaMb null = sin límite impuesto
      // desde /control, discoBytesUsadosCache null = nunca se ha
      // calculado todavía (ni por "Recalcular" en /control ni de forma
      // incremental — ver backend/utils/discoUso.js).
      if (req.tenant && req.tenant.discoCuotaMb != null) {
        const cuotaBytes = req.tenant.discoCuotaMb * 1024 * 1024;
        const usadosBytes = req.tenant.discoBytesUsadosCache;
        respuesta.empresa.almacenamiento = {
          cuotaMb: req.tenant.discoCuotaMb,
          usadosBytes,
          porcentaje: usadosBytes == null ? null : Math.min(100, Math.round((usadosBytes / cuotaBytes) * 100)),
          actualizadoEn: req.tenant.discoCacheActualizadoEn,
        };
      }

      if (!req.tenant) {
        respuesta.empresa.suscripcion = { ilimitada: true };
      } else {
        const [[{ totalMaster }]] = await pool.query(
          "SELECT COUNT(*) AS totalMaster FROM usuarios WHERE perfil = 'administrador'"
        );
        let planNombre = null;
        let estatus = null;
        let ciclo = null;
        let expiraEn = null;
        let correoComprador = null;
        let stripeCustomerId = null;
        let precioMensual = null;
        let precioAnual = null;
        let tieneSuscripcionReal = false;
        let cancelarAlCorte = false;
        try {
          const poolControl = obtenerPoolControl();
          const [[filaTenant]] = await poolControl.query(
            `SELECT t.plan_id, p.nombre AS plan_nombre, p.precio_mensual, p.precio_anual,
                    t.suscripcion_estatus, t.suscripcion_ciclo,
                    t.suscripcion_expira_en, t.contacto_email, t.stripe_customer_id,
                    t.stripe_subscription_id, t.suscripcion_cancelar_al_corte
             FROM tenants t LEFT JOIN planes p ON p.id = t.plan_id
             WHERE t.slug = ?`,
            [req.tenant.slug]
          );
          if (filaTenant) {
            planNombre = filaTenant.plan_nombre || null;
            estatus = filaTenant.suscripcion_estatus || null;
            ciclo = filaTenant.suscripcion_ciclo || null;
            expiraEn = filaTenant.suscripcion_expira_en || null;
            if (totalMaster === 0) correoComprador = filaTenant.contacto_email || null;
            stripeCustomerId = filaTenant.stripe_customer_id || null;
            precioMensual = filaTenant.precio_mensual != null ? Number(filaTenant.precio_mensual) : null;
            precioAnual = filaTenant.precio_anual != null ? Number(filaTenant.precio_anual) : null;
            tieneSuscripcionReal = !!filaTenant.stripe_subscription_id;
            cancelarAlCorte = !!filaTenant.suscripcion_cancelar_al_corte;
          }
        } catch (err) {
          console.error('No se pudo leer la suscripción del tenant desde Control:', err.message);
        }
        // Extras comprados (ver el bloque "Extras" de
        // control/utils/tenantUpscaleCompra.js) — lista propia, aparte de
        // disco/usuarios, para pintarlos en "Plan de suscripción". Falla
        // silencioso a lista vacía: no bloquea el resto de la tarjeta si
        // Control no responde.
        let extras = [];
        try {
          const { ok, data } = await llamarControlInterno('/internal/upscale/extras/activos', { slug: req.tenant.slug });
          if (ok && Array.isArray(data.extras)) extras = data.extras;
        } catch (err) {
          console.error('No se pudieron leer los extras activos desde Control:', err.message);
        }
        respuesta.empresa.suscripcion = {
          ilimitada: false,
          planNombre,
          estatus,
          ciclo,
          expiraEn,
          masterPendiente: totalMaster === 0,
          correoComprador,
          precioMensual,
          precioAnual,
          tieneSuscripcionReal,
          cancelarAlCorte,
          extras,
        };
        // Punto 418: "Datos de pago" en Mi Cuenta — SOLO la cuenta
        // raíz/maestra (antes: cualquier administrador/super, ver punto
        // 416 — estrechado a propósito tras decisión explícita del
        // usuario). admin_users conserva acceso total (esCuentaRaiz=true
        // arriba, mismo criterio que el resto de sus privilegios en
        // utils/auth.js). fiscal/ventas/inventario y un administrador
        // SIN la marca nunca reciben este bloque, ni siquiera vacío, para
        // que el frontend no pueda mostrarlo por accidente con un flag
        // mal leído — su sola AUSENCIA en la respuesta es el candado
        // real. Nunca se expone el número de tarjeta: solo el
        // identificador de cliente de Stripe (o null si no existe aún).
        if (esCuentaRaiz) {
          respuesta.empresa.datosPago = { stripeCustomerId };
          // Cancelar/pausar suscripción (A2+A1) y subir de plan (D1) son
          // acciones de la cuenta raíz, mismo candado exacto que "Datos
          // de pago" — su ausencia aquí es lo que oculta los botones en
          // el frontend; cada POST real se vuelve a validar server-side
          // de todas formas (ver exigirAdminRaizConTenant), esto solo
          // decide qué se pinta.
          respuesta.empresa.puedeGestionarSuscripcion = tieneSuscripcionReal;
        }
      }
    }

    res.json(respuesta);
  })
);

// Edita SOLO nombre/teléfono/correo de la propia cuenta (mecanismo
// 'perfil_bd'). Perfil, RFC/usuario y contraseña NO se tocan aquí —
// perfil/RFC siguen siendo privilegio de "administrador" vía
// PUT /api/admin/usuarios/:id, y la contraseña tiene su propio endpoint
// abajo (con verificación de la contraseña actual, a diferencia de
// PUT /api/admin/usuarios/:id/password que es un reseteo con privilegio).
app.put(
  '/api/admin/mi-cuenta',
  adminApiLimiter,
  requireAdminAuth,
  asyncHandler(async (req, res) => {
    if (req.adminMecanismo !== 'perfil_bd') {
      return res.status(403).json({ error: 'Esta cuenta no tiene datos de perfil editables desde aquí.' });
    }

    const body = req.body || {};
    const nombre = sanitizeText(body.nombre, 200);
    const telefono = sanitizeText(body.telefono, 20);
    if (telefono && !isValidTelefono(telefono)) {
      return res.status(400).json({ error: 'El teléfono no es válido.' });
    }
    const email = sanitizeText(body.email, 200).toLowerCase();
    if (!email || !isValidEmail(email)) {
      return res.status(400).json({ error: 'El correo electrónico es obligatorio y debe ser válido.' });
    }

    const [resultado] = await pool.query(
      'UPDATE usuarios SET nombre = ?, telefono = ?, email = ?, actualizado_en = ? WHERE rfc = ?',
      [nombre, telefono || '', email, new Date(), req.adminUser]
    );
    if (resultado.affectedRows === 0) {
      return res.status(404).json({ error: 'No se encontró tu cuenta.' });
    }
    res.json({ ok: true, mensaje: 'Tus datos se actualizaron correctamente.' });
  })
);

// Punto 375: pausa/reanuda el "Portal de clientes" desde Mi Cuenta —
// autoservicio del propio admin, independiente del ceiling de plan que
// sigue gobernando SOLO /control (ver tenantContext.portalClientesEfectivo).
// Mismo alcance de perfil que el resto de "Identidad de la empresa"
// (administrador/super, nunca fiscal/ventas — es una decisión de negocio,
// no de datos propios de la sesión).
app.put(
  '/api/admin/mi-cuenta/portal-clientes',
  adminApiLimiter,
  requireAdminAuth,
  asyncHandler(async (req, res) => {
    if (req.adminPerfil !== 'administrador' && req.adminPerfil !== 'super') {
      return res.status(403).json({ error: 'Tu perfil no tiene acceso a esta opción.' });
    }
    const activo = Boolean((req.body || {}).activo);

    if (req.tenant) {
      if (!activo && !req.tenant.portalClientesHabilitadoPlan) {
        // Ya está apagado por el plan — no tiene caso "pausarlo" de nuevo,
        // y re-ENCENDERLO desde aquí sin que el plan lo incluya no haría
        // nada (el efectivo seguiría en false) — mejor explicar por qué.
        return res.json({ ok: true, activo: false });
      }
      if (activo && !req.tenant.portalClientesHabilitadoPlan) {
        return res.status(400).json({ error: 'Tu plan no incluye el portal de clientes — contacta a soporte para activarlo.' });
      }
      await obtenerPoolControl().query(
        'UPDATE tenants SET portal_clientes_pausado = ? WHERE slug = ?',
        [activo ? 0 : 1, req.tenant.slug]
      );
      invalidarCacheTenant(req.tenant.slug);
    } else {
      await setConfiguracionGlobal({ portal_clientes_pausado: !activo });
    }

    res.json({ ok: true, activo });
  })
);

// Propuesta B5 (simulador de fecha): el admin del tenant NUNCA tiene
// credenciales de /control — estos 2 endpoints son un simple proxy hacia
// los internos de control (ver "Compra de upscale..." en control/server.js),
// protegidos por el mismo secreto compartido que ya usa
// invalidarCacheTenant/activarTenantFisico en sentido contrario. Sin
// tenant (sitio base) no hay nada que ampliar — 404 directo, mismo
// criterio que el resto de "solo aplica a tenants" del archivo.
async function llamarControlInterno(ruta, body) {
  const url = process.env.CONTROL_INTERNAL_URL || 'http://control:4001';
  const secreto = process.env.INTERNAL_CACHE_SECRET;
  const res = await fetch(`${url}${ruta}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Internal-Secret': secreto || '' },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

// Arquitectura A ("Registrar venta" por giro de negocio, punto en curso):
// mismos 7 valores que MODOS_VENTA_VALIDOS (control/utils/tenantIntake.js),
// duplicado a propósito — backend/ y control/ son builds de Docker
// separados, sin código compartido (mismo criterio que el resto del
// proyecto). Disparado desde el asistente de ayuda de /admin ("¿Puedo
// cambiar el tipo de vista de Registrar venta?").
const MODOS_VENTA_VALIDOS_ADMIN = ['producto', 'servicio', 'farmacia', 'abarrotes', 'eventos', 'salon', 'bebidas', 'refaccionaria', 'materiaprima'];

// Cambio de giro con archivado (Segmento e): el estado real de "hay un
// archivo pendiente de un swap anterior" vive en `control_tenants.tenants`
// (columnas del Segmento a) — se resuelve aquí mismo, nunca se agrega al
// SELECT de tenantContext.js a propósito (no es un flag de gobierno que
// toda request necesite, es estado operativo que solo estas 3 rutas
// consultan).
async function obtenerEstadoArchivoGiroControl(slug) {
  const [filas] = await obtenerPoolControl().query(
    'SELECT giro_anterior_archivado, giro_archivo_en, giro_aviso_purga_enviado_en FROM tenants WHERE slug = ? LIMIT 1',
    [slug]
  );
  return filas[0] || null;
}

// Solo lectura — el modal de confirmación (frontend) la consulta ANTES
// de que el admin decida, para mostrarle exactamente qué se pierde, qué
// se archiva, o si es una restauración.
app.get(
  '/api/admin/mi-cuenta/modo-venta/impacto',
  adminApiLimiter,
  requireAdminAuth,
  asyncHandler(async (req, res) => {
    if (!req.tenant) return res.status(404).json({ error: 'No disponible.' });
    if (req.adminPerfil !== 'administrador' && req.adminPerfil !== 'super') {
      return res.status(403).json({ error: 'Tu perfil no tiene acceso a esta opción.' });
    }
    const nuevoModoVenta = req.query.nuevoModoVenta;
    if (!MODOS_VENTA_VALIDOS_ADMIN.includes(nuevoModoVenta)) {
      return res.status(400).json({ error: 'Giro de negocio inválido.' });
    }
    const estadoControl = await obtenerEstadoArchivoGiroControl(req.tenant.slug);
    const evaluacion = await evaluarImpactoCambioGiro({
      poolTenant: pool,
      giroActual: req.tenant.modoVenta,
      nuevoModoVenta,
      estadoControl,
    });
    res.json(evaluacion);
  })
);

// Export descargable de Cuentas por cobrar pendientes — solo tiene
// sentido llamarlo justo antes de confirmar un cambio que SÍ archiva
// (ver especificación: un solo export, en ese momento, nunca una vista
// navegable después).
app.get(
  '/api/admin/mi-cuenta/modo-venta/cxc-pendiente.csv',
  adminApiLimiter,
  requireAdminAuth,
  asyncHandler(async (req, res) => {
    if (!req.tenant) return res.status(404).json({ error: 'No disponible.' });
    if (req.adminPerfil !== 'administrador' && req.adminPerfil !== 'super') {
      return res.status(403).json({ error: 'Tu perfil no tiene acceso a esta opción.' });
    }
    const csv = await exportarCxcPendienteCSV(pool);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="cuentas-por-cobrar-pendientes.csv"');
    res.send(csv);
  })
);

app.put(
  '/api/admin/mi-cuenta/modo-venta',
  adminApiLimiter,
  requireAdminAuth,
  asyncHandler(async (req, res) => {
    if (!req.tenant) return res.status(404).json({ error: 'No disponible.' });
    if (req.adminPerfil !== 'administrador' && req.adminPerfil !== 'super') {
      return res.status(403).json({ error: 'Tu perfil no tiene acceso a esta opción.' });
    }
    const modoVenta = (req.body || {}).modoVenta;
    const fraseFacturaPendiente = (req.body || {}).fraseFacturaPendiente;
    if (!MODOS_VENTA_VALIDOS_ADMIN.includes(modoVenta)) {
      return res.status(400).json({ error: 'Giro de negocio inválido.' });
    }

    const estadoControl = await obtenerEstadoArchivoGiroControl(req.tenant.slug);
    let resultadoOrquestacion;
    try {
      resultadoOrquestacion = await ejecutarCambioGiroConImpacto({
        poolTenant: pool,
        slug: req.tenant.slug,
        giroActual: req.tenant.modoVenta,
        nuevoModoVenta: modoVenta,
        fraseFacturaPendiente,
        estadoControl,
      });
    } catch (err) {
      if (err instanceof ErrorArchivoGiroPendienteOtroGiro) {
        return res.status(409).json({ error: err.message, codigo: err.codigo, giroAnterior: err.giroAnterior });
      }
      if (err instanceof ErrorFacturasPendientesBloquean) {
        const pendientes = await listarTicketsPendientes(pool);
        return res.status(409).json({
          error: err.message,
          codigo: err.codigo,
          ticketsPendientes: err.ticketsPendientes,
          tickets: pendientes,
        });
      }
      throw err;
    }

    const resultado = await llamarControlInterno('/internal/modo-venta/actualizar', { slug: req.tenant.slug, modoVenta });
    if (!resultado.ok) {
      return res.status(502).json({ error: 'No se pudo actualizar el giro de negocio. Intenta de nuevo.' });
    }
    invalidarCacheTenant(req.tenant.slug);
    res.json({ ok: true, modoVenta, resultadoCambioGiro: resultadoOrquestacion });
  })
);

// Mismo criterio exacto que GET /api/admin/mi-cuenta (punto 418): solo la
// cuenta raíz puede cancelar/pausar la suscripción real — es quien ve
// "Datos de pago", así que es quien decide si se sigue pagando o no.
// admin_users (super real, sin fila en `usuarios`) cuenta como raíz sin
// necesitar una fila que marcar; api_credencial/api_clave (acceso
// angosto de un tenant) NO, aunque reciban adminPerfil='super' también
// (se filtra por adminMecanismo, mismo candado que finalizarAutenticacionAdmin).
async function esAdminRaiz(req) {
  if (req.adminMecanismo === 'admin_users') return true;
  if (req.adminMecanismo !== 'perfil_bd') return false;
  const [filas] = await pool.query('SELECT es_cuenta_raiz FROM usuarios WHERE rfc = ? LIMIT 1', [req.adminUser]);
  return !!(filas[0] && filas[0].es_cuenta_raiz);
}

// Gate de Términos y Condiciones (punto en curso, Propuesta 1 — scroll
// obligatorio): a diferencia de esAdminRaiz() de arriba, aquí
// `admin_users` (staff de Clarvo con acceso de soporte a un tenant) NO
// cuenta como raíz — el documento lo acepta la cuenta raíz REAL del
// cliente, nunca el equipo de Clarvo en su nombre. Solo `perfil_bd` con
// `es_cuenta_raiz=1` pasa este candado.
async function esRaizClienteReal(req) {
  if (req.adminMecanismo !== 'perfil_bd') return false;
  const [filas] = await pool.query('SELECT es_cuenta_raiz FROM usuarios WHERE rfc = ? LIMIT 1', [req.adminUser]);
  return !!(filas[0] && filas[0].es_cuenta_raiz);
}

// Candado real del ticket de soporte: CUALQUIER perfil con fila propia en
// `usuarios` (administrador/fiscal/ventas/inventario — mecanismo
// 'perfil_bd'), ya no solo la cuenta raíz — decisión explícita del
// usuario, 2026-12-02. A propósito es un candado DISTINTO al de
// esRaizClienteReal (ese sigue siendo solo-raíz, lo sigue usando el gate
// de Términos y Condiciones más abajo, sin tocar). admin_users (staff de
// Clarvo) y las credenciales API/usuario de sucursal quedan fuera: no son
// una persona real con quien seguir la conversación de soporte.
function esOperadorRealTenant(req) {
  return req.adminMecanismo === 'perfil_bd';
}

// Soporte prioritario 24/7 es un upscale real del catálogo
// (`control_tenants.funcionalidades_upscale`, ver tenantUpscaleCompra.js)
// — si el tenant lo tiene activo, el ticket se marca para que Clarvo lo
// atienda primero. Sitio base (sin tenant) nunca tiene upscales que
// comprar, así que siempre es prioridad normal.
async function tenantTienePrioridadSoporte(req) {
  if (!req.tenant || !req.tenant.id) return false;
  try {
    const [filas] = await obtenerPoolControl().query(
      `SELECT tua.id
         FROM tenant_upscales_activos tua
         JOIN funcionalidades_upscale fu ON fu.id = tua.funcionalidad_id
        WHERE tua.tenant_id = ? AND tua.activo = 1 AND fu.nombre = 'Soporte prioritario 24/7'
        LIMIT 1`,
      [req.tenant.id]
    );
    return filas.length > 0;
  } catch (_) {
    // Sin esta columna/tabla disponible por lo que sea, nunca se sube de
    // prioridad por error — se degrada a normal, nunca truena el ticket.
    return false;
  }
}

// Asistente de soporte (ícono de audífonos en el header): abierto a
// cualquier operador real del tenant (ver esOperadorRealTenant) — nunca
// confiar solo en que el frontend mostró/ocultó el ícono. Sin fila de BD
// propia (mismo criterio que "Solicitar aclaraciones"): el folio se arma
// del timestamp, no hay tabla nueva que mantener.
app.post(
  '/api/admin/soporte/ticket',
  adminApiLimiter,
  requireAdminAuth,
  asyncHandler(async (req, res) => {
    if (!esOperadorRealTenant(req)) {
      return res.status(403).json({ error: 'Esta opción solo está disponible para cuentas del panel de administración.' });
    }

    const body = req.body || {};
    const nombre = sanitizeText(body.nombre, 150);
    const correo = sanitizeText(body.correo, 200).toLowerCase();
    const telefono = sanitizeText(body.telefono, 30);
    const descripcion = sanitizeTextoLibre(body.descripcion, 4000);

    if (!nombre) return res.status(400).json({ error: 'Falta el nombre de contacto.' });
    if (!correo || !isValidEmail(correo)) {
      return res.status(400).json({ error: 'El correo de contacto no es válido.' });
    }
    if (!telefono || !isValidTelefono(telefono)) {
      return res.status(400).json({ error: 'El teléfono de contacto no es válido.' });
    }
    if (!descripcion) {
      return res.status(400).json({ error: 'Describe tu duda o lo que pasó.' });
    }

    // Hasta 3 capturas, ~5 MB decodificados cada una (mismo criterio que
    // IMAGEN_MAX_MB_MAX del resto del sitio, pero independiente: esto
    // nunca compite con la cuota de disco del tenant, es un correo, no
    // Garage) — el límite real de body ya lo cubre jsonLimiteAmplio
    // (30mb) registrado arriba para esta misma ruta.
    const adjuntosEntrada = Array.isArray(body.adjuntos) ? body.adjuntos.slice(0, 3) : [];
    const adjuntosCorreo = [];
    for (const adj of adjuntosEntrada) {
      const base64 = typeof (adj && adj.contenidoBase64) === 'string' ? adj.contenidoBase64 : '';
      if (!base64 || base64.length > 7_000_000) {
        return res.status(400).json({ error: 'Una de las capturas es demasiado pesada (máximo ~5 MB cada una).' });
      }
      const tipo = sanitizeText(adj && adj.tipo, 60) || 'image/png';
      if (!tipo.startsWith('image/')) {
        return res.status(400).json({ error: 'Solo se aceptan imágenes como captura de pantalla.' });
      }
      const nombreArchivo = sanitizeText(adj && adj.nombre, 120) || 'captura.png';
      adjuntosCorreo.push({ filename: nombreArchivo, content: Buffer.from(base64, 'base64'), contentType: tipo });
    }

    const folio = `SOP-${Date.now().toString(36).toUpperCase()}`;
    const urlPortal = detectarUrlPortal(req);
    const configGlobalSoporte = await getConfiguracionGlobal();
    const colores = coloresCorreoTenant(req);
    const prioritario = await tenantTienePrioridadSoporte(req);
    const PERFIL_ETIQUETA = {
      administrador: 'Administrador',
      fiscal: 'Fiscal',
      ventas: 'Ventas',
      inventario: 'Inventario',
    };

    const { html, texto, adjuntos } = construirCorreoBase({
      marca: marcaDelTenant(req),
      logoUrl: logoUrlDelTenant(req, urlPortal, configGlobalSoporte),
      colorPrimario: colores.primario,
      colorAccent: colores.acento,
      eyebrow: prioritario ? 'Solicitud de soporte — PRIORITARIA' : 'Solicitud de soporte',
      titulo: `Folio ${folio}`,
      filas: [
        {
          etiqueta: 'Empresa',
          valor: escapeHtmlCorreo(req.tenant ? req.tenant.nombreEmpresa || req.tenant.slug : 'Sitio base'),
        },
        { etiqueta: 'Tenant (slug)', valor: escapeHtmlCorreo(req.tenant ? req.tenant.slug : 'sitio base') },
        { etiqueta: 'Prioridad', valor: prioritario ? 'Alta — soporte prioritario 24/7 contratado' : 'Normal' },
        { etiqueta: 'Usuario', valor: escapeHtmlCorreo(req.adminUser) },
        { etiqueta: 'Perfil', valor: escapeHtmlCorreo(PERFIL_ETIQUETA[req.adminPerfil] || req.adminPerfil || '') },
        { etiqueta: 'Nombre de contacto', valor: escapeHtmlCorreo(nombre) },
        { etiqueta: 'Correo de contacto', valor: escapeHtmlCorreo(correo) },
        { etiqueta: 'Teléfono de contacto', valor: escapeHtmlCorreo(telefono) },
      ],
      parrafos: descripcion
        .split('\n')
        .map((linea) => linea.trim())
        .filter(Boolean)
        .map((linea) => escapeHtmlCorreo(linea)),
    });

    try {
      await enviarCorreo({
        destinatario: 'admin.proyectos@addv.mx',
        asunto: `${prioritario ? '[PRIORITARIO] ' : ''}Soporte ${folio} — ${req.tenant ? req.tenant.slug : 'sitio base'}`,
        cuerpo: texto,
        html,
        adjuntos: [...adjuntos, ...adjuntosCorreo],
      });
    } catch (err) {
      console.error('No se pudo enviar la solicitud de soporte:', err.message);
      // 500, nunca 502/503/504 — ver nota idéntica en "Solicitar aclaraciones".
      return res.status(500).json({ error: 'No se pudo enviar tu solicitud. Intenta de nuevo en unos minutos.' });
    }

    res.json({ ok: true, folio, prioritario });
  })
);

app.get(
  '/api/admin/mi-cuenta/upscale/disponible',
  adminApiLimiter,
  requireAdminAuth,
  asyncHandler(async (req, res) => {
    if (req.adminPerfil !== 'administrador' && req.adminPerfil !== 'super') {
      return res.status(403).json({ error: 'Tu perfil no tiene acceso a esta opción.' });
    }
    if (!req.tenant) {
      return res.status(404).json({ error: 'El sitio base no tiene cuota de almacenamiento que ampliar.' });
    }
    const { ok, status, data } = await llamarControlInterno('/internal/upscale/simular', {
      slug: req.tenant.slug,
      tipo: req.query.tipo === 'usuarios' ? 'usuarios' : 'disco',
      cantidad: Number(req.query.cantidad) || 1,
    });
    if (!ok) return res.status(status).json({ error: data.error || 'No se pudo calcular la compra.', codigo: data.codigo });
    res.json(data);
  })
);

app.post(
  '/api/admin/mi-cuenta/upscale/comprar',
  adminApiLimiter,
  requireAdminAuth,
  asyncHandler(async (req, res) => {
    if (req.adminPerfil !== 'administrador' && req.adminPerfil !== 'super') {
      return res.status(403).json({ error: 'Tu perfil no tiene acceso a esta opción.' });
    }
    if (!req.tenant) {
      return res.status(404).json({ error: 'El sitio base no tiene cuota de almacenamiento que ampliar.' });
    }
    const tipo = (req.body || {}).tipo === 'usuarios' ? 'usuarios' : 'disco';
    const cantidad = Number((req.body || {}).cantidad) || 1;
    const urlPortal = detectarUrlPortal(req);
    const { ok, status, data } = await llamarControlInterno('/internal/upscale/confirmar', {
      slug: req.tenant.slug,
      tipo,
      cantidad,
      successUrl: `${urlPortal}/admin?vista=mi-cuenta&upscale=exito`,
      cancelUrl: `${urlPortal}/admin?vista=mi-cuenta&upscale=cancelado`,
    });
    if (!ok) return res.status(status).json({ error: data.error || 'No se pudo procesar la compra.', codigo: data.codigo });
    // Siempre se cobra ya (vía Subscription real o Checkout único) — el
    // caché del tenant se invalida en los 2 casos para que Mi Cuenta
    // refleje la cuota nueva de inmediato, nunca solo cuando no se cobró.
    invalidarCacheTenant(req.tenant.slug);
    res.json(data);
  })
);

// ---------- Extras: funcionalidades del catálogo sin recurso asociado
// (ver el bloque "Extras" en control/utils/tenantUpscaleCompra.js) —
// mismo proxy backend->control que disco/usuarios de arriba. ----------
app.get(
  '/api/admin/mi-cuenta/upscale/extras',
  adminApiLimiter,
  requireAdminAuth,
  asyncHandler(async (req, res) => {
    if (req.adminPerfil !== 'administrador' && req.adminPerfil !== 'super') {
      return res.status(403).json({ error: 'Tu perfil no tiene acceso a esta opción.' });
    }
    if (!req.tenant) {
      return res.status(404).json({ error: 'El sitio base no tiene extras que ampliar.' });
    }
    const { ok, status, data } = await llamarControlInterno('/internal/upscale/extras/disponibles', {
      slug: req.tenant.slug,
    });
    if (!ok) return res.status(status).json({ error: data.error || 'No se pudieron calcular los extras disponibles.', codigo: data.codigo });
    res.json(data);
  })
);

app.post(
  '/api/admin/mi-cuenta/upscale/extras/comprar',
  adminApiLimiter,
  requireAdminAuth,
  asyncHandler(async (req, res) => {
    if (req.adminPerfil !== 'administrador' && req.adminPerfil !== 'super') {
      return res.status(403).json({ error: 'Tu perfil no tiene acceso a esta opción.' });
    }
    if (!req.tenant) {
      return res.status(404).json({ error: 'El sitio base no tiene extras que ampliar.' });
    }
    const funcionalidadId = Number((req.body || {}).funcionalidadId);
    if (!funcionalidadId) return res.status(400).json({ error: 'funcionalidadId es obligatorio.' });
    const urlPortal = detectarUrlPortal(req);
    const { ok, status, data } = await llamarControlInterno('/internal/upscale/extras/comprar', {
      slug: req.tenant.slug,
      funcionalidadId,
      successUrl: `${urlPortal}/admin?vista=mi-cuenta&upscale=exito`,
      cancelUrl: `${urlPortal}/admin?vista=mi-cuenta&upscale=cancelado`,
    });
    if (!ok) return res.status(status).json({ error: data.error || 'No se pudo procesar la compra.', codigo: data.codigo });
    invalidarCacheTenant(req.tenant.slug);
    res.json(data);
  })
);

// ---------- Términos y Condiciones: gate post-onboarding, solo cuenta raíz (Propuesta 1) ----------
// Mismo proxy backend->control que el upscale de arriba. A diferencia de
// ese y de Cancelar suscripción, SÍ aplica al sitio base (sin tenant) —
// slug null, control lo guarda bajo el sentinel `__base__`. Si el
// visitante no es la cuenta raíz real (ver esRaizClienteReal), nunca hay
// nada que aceptar — el gate no le pide nada ni le expone el contenido.
app.get(
  '/api/admin/terminos/pendiente',
  adminApiLimiter,
  requireAdminAuth,
  asyncHandler(async (req, res) => {
    if (!(await esRaizClienteReal(req))) return res.json({ pendiente: false, version: null });
    const { ok, data } = await llamarControlInterno('/internal/terminos/estado', {
      slug: req.tenant ? req.tenant.slug : null,
      usuario: req.adminUser,
    });
    if (!ok) return res.json({ pendiente: false, version: null });
    if (!data.pendiente) return res.json(data);
    // Punto en curso (nombre real + evidencia de T&C): si la cuenta raíz
    // no tiene nombre capturado (onboarding viejo, o cuenta anterior a
    // esta mejora), el gate se lo pide ANTES de dejar aceptar — cierra el
    // hueco retroactivo sin ninguna campaña aparte. `nombreEmpresa` es
    // solo para el texto del checkbox ("...en nombre de <empresa>"),
    // nunca se guarda en ningún lado por esta vía.
    const [filasUsuario] = await pool.query('SELECT nombre FROM usuarios WHERE rfc = ? LIMIT 1', [req.adminUser]);
    const nombreActual = (filasUsuario[0] && filasUsuario[0].nombre) || null;
    res.json({
      ...data,
      nombreFaltante: !nombreActual,
      nombreActual,
      nombreEmpresa: req.tenant ? req.tenant.nombre_empresa : MARCA_DEFECTO,
    });
  })
);

app.post(
  '/api/admin/terminos/aceptar',
  adminApiLimiter,
  requireAdminAuth,
  asyncHandler(async (req, res) => {
    if (!(await esRaizClienteReal(req))) return res.status(403).json({ error: 'No aplica a tu cuenta.' });
    const slug = req.tenant ? req.tenant.slug : null;
    // La versión que se acepta se resuelve en el servidor, nunca se
    // confía en un versionId que mande el cliente — evita que alguien
    // marque como aceptada una versión distinta de la que de verdad está
    // vigente.
    const estado = await llamarControlInterno('/internal/terminos/estado', { slug, usuario: req.adminUser });
    if (!estado.ok || !estado.data.pendiente || !estado.data.version) {
      return res.status(409).json({ error: 'No hay una versión pendiente de aceptar.' });
    }

    // Evidencia real de quién acepta: si la cuenta no tiene nombre
    // capturado, lo exige aquí mismo (y lo deja guardado en su cuenta
    // para siempre, igual que si lo hubiera llenado en Mi Cuenta) —
    // nunca se registra una aceptación sin nombre real detrás.
    const [filasUsuario] = await pool.query('SELECT nombre, email FROM usuarios WHERE rfc = ? LIMIT 1', [req.adminUser]);
    const filaUsuario = filasUsuario[0] || {};
    let nombreCompleto = filaUsuario.nombre || null;
    if (!nombreCompleto) {
      const nombreNuevo = sanitizeTextoLibre(req.body && req.body.nombreCompleto, 200);
      if (nombreNuevo.length < 3) {
        return res.status(400).json({ error: 'Tu nombre completo es obligatorio para aceptar.', codigo: 'nombre_faltante' });
      }
      await pool.query('UPDATE usuarios SET nombre = ?, actualizado_en = ? WHERE rfc = ?', [nombreNuevo, new Date(), req.adminUser]);
      nombreCompleto = nombreNuevo;
    }

    const aceptar = await llamarControlInterno('/internal/terminos/aceptar', {
      slug,
      usuario: req.adminUser,
      versionId: estado.data.version.id,
      ip: req.ip,
      nombreCompleto,
      email: filaUsuario.email || null,
    });
    if (!aceptar.ok) return res.status(aceptar.status).json({ error: aceptar.data.error || 'No se pudo registrar tu aceptación.' });
    res.json({ ok: true });
  })
);

// ---------- Cancelación de suscripción con retención (A2+A1) + encuesta de salida (C1) ----------
// Mismo proxy backend->control que el upscale de arriba. Solo la cuenta
// raíz puede tocar esto (ver esAdminRaiz) — "Cancelar suscripción" no es
// una acción que cualquier operador con acceso a /admin deba poder
// disparar. Sin tenant (sitio base ADDV) no hay ninguna suscripción de
// Stripe que cancelar — 404 directo, mismo criterio que el resto de
// "solo aplica a tenants" de este archivo.
async function exigirAdminRaizConTenant(req, res) {
  if (!req.tenant) {
    res.status(404).json({ error: 'El sitio base no tiene una suscripción que cancelar.' });
    return false;
  }
  if (!(await esAdminRaiz(req))) {
    res.status(403).json({ error: 'Solo la cuenta raíz puede administrar la suscripción.' });
    return false;
  }
  return true;
}

// Checkout real de Stripe (reemplaza el stub "integración pendiente" del
// punto 416) — mismo endpoint sirve tanto el botón del muro de
// suscripción (bloqueado pero todavía 'activo') como "Actualizar método
// de pago" en Mi Cuenta. Misma cuenta raíz que puede cancelar/pausar.
app.post(
  '/api/admin/mi-cuenta/suscripcion/checkout',
  adminApiLimiter,
  requireAdminAuth,
  asyncHandler(async (req, res) => {
    if (!(await exigirAdminRaizConTenant(req, res))) return;
    const { ok, status, data } = await llamarControlInterno('/internal/reactivacion/checkout', {
      slug: req.tenant.slug,
    });
    if (!ok) return res.status(status).json({ error: data.error || 'No se pudo iniciar el cobro.', codigo: data.codigo });
    res.json(data);
  })
);

app.get(
  '/api/admin/mi-cuenta/suscripcion/estado-cancelacion',
  adminApiLimiter,
  requireAdminAuth,
  asyncHandler(async (req, res) => {
    if (!(await exigirAdminRaizConTenant(req, res))) return;
    const { ok, status, data } = await llamarControlInterno('/internal/suscripcion/estado-cancelacion', {
      slug: req.tenant.slug,
    });
    if (!ok) return res.status(status).json({ error: data.error || 'No se pudo consultar tu suscripción.', codigo: data.codigo });
    res.json(data);
  })
);

// "Facturación de Clarvo" en Mi Cuenta — historial real de cobros de la
// suscripción, leído de Stripe vía Control (nunca se duplica local).
// Misma cuenta raíz que ve "Datos de pago"/puede cancelar la suscripción.
app.get(
  '/api/admin/mi-cuenta/facturacion',
  adminApiLimiter,
  requireAdminAuth,
  asyncHandler(async (req, res) => {
    if (!(await exigirAdminRaizConTenant(req, res))) return;
    const { ok, status, data } = await llamarControlInterno('/internal/facturacion/historial', {
      slug: req.tenant.slug,
    });
    if (!ok) return res.status(status).json({ error: data.error || 'No se pudo cargar tu historial de cobros.' });
    res.json(data);
  })
);

// Campana de notificaciones — "cobros de tu suscripción" (defecto
// reportado: la campana nunca avisaba cuando Clarvo facturaba al
// tenant su propia suscripción). Mismo candado que "Facturación de
// Clarvo"/"Datos de pago" (solo la cuenta raíz ve montos/cobros reales)
// pero NUNCA un 403 — a diferencia de esas rutas, esta la sondea
// actualizarNotificaciones() cada 60s para CUALQUIER perfil logueado;
// sin tenant o sin ser raíz, responde 200 con items vacíos (silencioso,
// mismo criterio que "sin conexión, la campana no interrumpe el resto
// del panel"). Nunca cachea: el monto es el que Stripe reporta en vivo.
app.get(
  '/api/admin/notificaciones/cobros',
  adminApiLimiter,
  requireAdminAuth,
  asyncHandler(async (req, res) => {
    if (!req.tenant || !(await esAdminRaiz(req))) return res.json({ items: [] });
    const { ok, data } = await llamarControlInterno('/internal/facturacion/historial', {
      slug: req.tenant.slug,
    });
    if (!ok || !Array.isArray(data.facturas)) return res.json({ items: [] });
    const haceDosSemanas = Date.now() - 14 * 24 * 60 * 60 * 1000;
    const items = data.facturas
      .filter((f) => f.estado === 'pagado' && f.fechaCobro && new Date(f.fechaCobro).getTime() >= haceDosSemanas)
      .map((f) => ({ id: f.id, folio: f.folio, total: f.total, fechaCobro: f.fechaCobro }));
    res.json({ items });
  })
);

// Campana de notificaciones — "tu factura ya está lista" (defecto
// reportado: Control marcaba la solicitud "lista" sin avisar al tenant
// ni por campana ni por correo — el correo ya se dispara desde
// facturacionGestion.js:marcarLista, esto es la campana). Mismo criterio
// exacto que /cobros de arriba: cuenta raíz solamente, nunca 403 (200
// con items vacíos si no aplica), nunca cachea.
app.get(
  '/api/admin/notificaciones/facturas',
  adminApiLimiter,
  requireAdminAuth,
  asyncHandler(async (req, res) => {
    if (!req.tenant || !(await esAdminRaiz(req))) return res.json({ items: [] });
    const { ok, data } = await llamarControlInterno('/internal/facturacion/solicitudes-tenant', {
      slug: req.tenant.slug,
    });
    if (!ok || !Array.isArray(data.solicitudes)) return res.json({ items: [] });
    const haceDosSemanas = Date.now() - 14 * 24 * 60 * 60 * 1000;
    // actualizado_en llega como "YYYY-MM-DD HH:MM:SS" (dateStrings, UTC
    // real pero sin 'Z') — new Date() directo lo leería como hora LOCAL
    // del proceso, mismo gotcha ya documentado en CLAUDE.md para
    // ventanas "hoy/mes". Nunca sin la 'Z' explícita.
    const items = data.solicitudes
      .filter((s) => {
        if (s.estado !== 'lista' || !s.actualizado_en) return false;
        const fecha = new Date(String(s.actualizado_en).replace(' ', 'T') + 'Z');
        return fecha.getTime() >= haceDosSemanas;
      })
      .map((s) => ({ id: s.id, folio: s.folio, monto: Number(s.monto) }));
    res.json({ items });
  })
);

// "Solicitar factura" (punto 469, propuesta 3 de las 9 simuladas —
// Kanban en Control, implementada). Candado real en 2 capas: (1) datos
// fiscales completos — se vuelven a leer de config AQUÍ, nunca se
// confía en lo que mandó el frontend (mismo criterio que cualquier otro
// candado de negocio); (2) exigirAdminRaizConTenant, mismo que
// "Datos de pago" — solo la cuenta raíz puede pedir una factura real.
// `monto` NUNCA llega del frontend — Control lo recalcula siempre del
// NETO real que llega a la cuenta de Clarvo para ese invoiceId (bruto
// menos descuento de cupón, si hubo, menos la comisión real que Stripe
// retiene por procesar el cobro — ver
// facturacionClarvo.js:montoRealInvoiceTenant, punto 479).
app.post(
  '/api/admin/mi-cuenta/facturacion/solicitar',
  adminApiLimiter,
  requireAdminAuth,
  asyncHandler(async (req, res) => {
    if (!(await exigirAdminRaizConTenant(req, res))) return;
    const { invoiceId, periodoEtiqueta } = req.body || {};
    if (!invoiceId || !periodoEtiqueta) {
      return res.status(400).json({ error: 'Falta información del cobro a facturar.' });
    }
    const config = await getConfiguracionGlobal();
    const razonSocial = config.razon_social_compania || '';
    const rfc = config.rfc_compania || '';
    const regimenFiscal = config.regimen_fiscal_compania || '';
    const codigoPostal = config.codigo_postal_compania || '';
    if (!razonSocial || !rfc || !regimenFiscal || !codigoPostal) {
      return res.status(400).json({
        error: 'Completa tus datos fiscales (sube tu CSF) antes de solicitar una factura.',
        codigo: 'DATOS_FISCALES_INCOMPLETOS',
      });
    }
    const { ok, status, data } = await llamarControlInterno('/internal/facturacion/solicitudes', {
      slug: req.tenant.slug,
      invoiceId,
      periodoEtiqueta,
      razonSocial,
      rfc,
      regimenFiscal,
      codigoPostal,
    });
    if (!ok) return res.status(status).json({ error: data.error || 'No se pudo enviar tu solicitud de factura.', codigo: data.codigo });
    res.json(data);
  })
);

// Descarga del ZIP real que Control ya subió — backend es el único que
// toca Garage, Control nunca guarda bytes (ver /internal/facturacion/*
// arriba). 404 si todavía no existe, nunca un error genérico — el
// frontend usa esto para decidir si mostrar el botón de descarga.
app.get(
  '/api/admin/mi-cuenta/facturacion/zip',
  adminApiLimiter,
  requireAdminAuth,
  asyncHandler(async (req, res) => {
    if (!(await exigirAdminRaizConTenant(req, res))) return;
    const invoiceId = String(req.query.invoiceId || '');
    if (!invoiceId || !/^[A-Za-z0-9_-]+$/.test(invoiceId)) {
      return res.status(400).json({ error: 'invoiceId inválido.' });
    }
    const prefijo = storage.prefijoTenant(req);
    const existe = await storage.existeArchivo(prefijo, 'facturas-clarvo', `${invoiceId}.zip`);
    if (!existe) return res.status(404).json({ error: 'La factura todavía no está lista.' });
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="factura-${invoiceId}.zip"`);
    await storage.enviarArchivoARespuesta(prefijo, 'facturas-clarvo', `${invoiceId}.zip`, res);
  })
);

// A2: oferta de descuento — solo se puede llamar una vez por tenant
// (ver suscripcion_descuento_retencion_usado, control/ lo valida de
// nuevo server-side, nunca se confía en que el frontend ya lo revisó).
app.post(
  '/api/admin/mi-cuenta/suscripcion/descuento-retencion',
  adminApiLimiter,
  requireAdminAuth,
  asyncHandler(async (req, res) => {
    if (!(await exigirAdminRaizConTenant(req, res))) return;
    const { ok, status, data } = await llamarControlInterno('/internal/suscripcion/descuento-retencion', {
      slug: req.tenant.slug,
      actor: req.adminUser,
    });
    if (!ok) return res.status(status).json({ error: data.error || 'No se pudo aplicar el descuento.', codigo: data.codigo });
    res.json(data);
  })
);

// A1: pausar 30 días — siempre disponible, incluso si ya se usó el
// descuento (es la alternativa que SIEMPRE se puede ofrecer).
app.post(
  '/api/admin/mi-cuenta/suscripcion/pausar',
  adminApiLimiter,
  requireAdminAuth,
  asyncHandler(async (req, res) => {
    if (!(await exigirAdminRaizConTenant(req, res))) return;
    const { ok, status, data } = await llamarControlInterno('/internal/suscripcion/pausar', {
      slug: req.tenant.slug,
      actor: req.adminUser,
    });
    if (!ok) return res.status(status).json({ error: data.error || 'No se pudo pausar tu suscripción.', codigo: data.codigo });
    res.json(data);
  })
);

// C1: encuesta de salida — SIEMPRE se llama antes de
// .../suscripcion/cancelar (ver frontend/admin.js), nunca después.
app.post(
  '/api/admin/mi-cuenta/suscripcion/encuesta-salida',
  adminApiLimiter,
  requireAdminAuth,
  asyncHandler(async (req, res) => {
    if (!(await exigirAdminRaizConTenant(req, res))) return;
    const { motivo, comentario } = req.body || {};
    const { ok, status, data } = await llamarControlInterno('/internal/suscripcion/encuesta-salida', {
      slug: req.tenant.slug,
      motivo,
      comentario,
    });
    if (!ok) return res.status(status).json({ error: data.error || 'No se pudo guardar tu respuesta.', codigo: data.codigo });
    res.json(data);
  })
);

// Confirma la cancelación real (cancel_at_period_end en Stripe) — el
// tenant sigue con acceso completo hasta el corte; la suspensión real
// (bloquea admin Y portal) la dispara después el webhook de Stripe
// cuando el periodo de verdad termina (ver control/utils/webhooksSuscripcion.js).
app.post(
  '/api/admin/mi-cuenta/suscripcion/cancelar',
  adminApiLimiter,
  requireAdminAuth,
  asyncHandler(async (req, res) => {
    if (!(await exigirAdminRaizConTenant(req, res))) return;
    const { ok, status, data } = await llamarControlInterno('/internal/suscripcion/cancelar', {
      slug: req.tenant.slug,
      actor: req.adminUser,
    });
    if (!ok) return res.status(status).json({ error: data.error || 'No se pudo cancelar tu suscripción.', codigo: data.codigo });
    res.json(data);
  })
);

// "Cambié de opinión" — reversa de /cancelar: cancel_at_period_end en
// false, Stripe vuelve a cobrar en el siguiente corte por el plan que
// el tenant ya tiene asignado (nunca se toca precio/plan aquí).
app.post(
  '/api/admin/mi-cuenta/suscripcion/reactivar',
  adminApiLimiter,
  requireAdminAuth,
  asyncHandler(async (req, res) => {
    if (!(await exigirAdminRaizConTenant(req, res))) return;
    const { ok, status, data } = await llamarControlInterno('/internal/suscripcion/reactivar', {
      slug: req.tenant.slug,
      actor: req.adminUser,
    });
    if (!ok) return res.status(status).json({ error: data.error || 'No se pudo reactivar tu suscripción.', codigo: data.codigo });
    res.json(data);
  })
);

// D1: subir de plan desde la misma ventana de upscale — self-service,
// complementa (no reemplaza) el modal "Editar empresa" de /control.
app.get(
  '/api/admin/mi-cuenta/suscripcion/opciones-plan',
  adminApiLimiter,
  requireAdminAuth,
  asyncHandler(async (req, res) => {
    if (!(await exigirAdminRaizConTenant(req, res))) return;
    const { ok, status, data } = await llamarControlInterno('/internal/suscripcion/opciones-plan', {
      slug: req.tenant.slug,
    });
    if (!ok) return res.status(status).json({ error: data.error || 'No se pudieron calcular las opciones de plan.', codigo: data.codigo });
    res.json(data);
  })
);

app.post(
  '/api/admin/mi-cuenta/suscripcion/subir-plan',
  adminApiLimiter,
  requireAdminAuth,
  asyncHandler(async (req, res) => {
    if (!(await exigirAdminRaizConTenant(req, res))) return;
    const { planId } = req.body || {};
    const { ok, status, data } = await llamarControlInterno('/internal/suscripcion/subir-plan', {
      slug: req.tenant.slug,
      planId,
      actor: req.adminUser,
    });
    if (!ok) return res.status(status).json({ error: data.error || 'No se pudo subir de plan.', codigo: data.codigo });
    invalidarCacheTenant(req.tenant.slug);
    res.json(data);
  })
);

// Cambio de contraseña propio — a diferencia de
// PUT /api/admin/usuarios/:id/password (un administrador reseteando la
// de CUALQUIER cuenta sin conocerla), esto exige la contraseña actual
// correcta antes de aceptar la nueva, mismo criterio de autoservicio que
// el resto del sitio ya usa en flujos parecidos.
app.put(
  '/api/admin/mi-cuenta/password',
  adminApiLimiter,
  requireAdminAuth,
  asyncHandler(async (req, res) => {
    if (req.adminMecanismo !== 'perfil_bd') {
      return res.status(403).json({ error: 'Esta cuenta no cambia su contraseña desde aquí.' });
    }

    const body = req.body || {};
    const passwordActual = typeof body.password_actual === 'string' ? body.password_actual : '';
    const passwordNueva = typeof body.password_nueva === 'string' ? body.password_nueva : '';

    const [filas] = await pool.query('SELECT password_hash FROM usuarios WHERE rfc = ? LIMIT 1', [req.adminUser]);
    const fila = filas[0];
    if (!fila || !verifyPassword(passwordActual, fila.password_hash)) {
      return res.status(400).json({ error: 'La contraseña actual no es correcta.' });
    }

    const errorPassword = validarPassword(passwordNueva);
    if (errorPassword) {
      return res.status(400).json({ error: errorPassword });
    }

    const passwordHash = hashPassword(passwordNueva);
    await pool.query(
      'UPDATE usuarios SET password_hash = ?, debe_cambiar_password = 0, actualizado_en = ? WHERE rfc = ?',
      [passwordHash, new Date(), req.adminUser]
    );
    res.json({ ok: true, mensaje: 'Contraseña actualizada correctamente.' });
  })
);

// ---------- Configuración global (IVA y zona horaria) ----------
// Usados al registrar una orden de compra (ver más abajo): el IVA se
// aplica al monto capturado, y la zona horaria determina cómo se
// auto-genera y se muestra la fecha/hora de la compra.

app.get(
  '/api/admin/config/global',
  adminApiLimiter,
  requireAdminAuth,
  requireAdminArea('administrador', 'fiscal', 'ventas'),
  asyncHandler(async (req, res) => {
    const config = await getConfiguracionGlobal();
    // Mismo criterio que facturacion_activa/facturacion_plan_habilitado
    // más abajo: si el plan no incluye Ventas, el switch nunca puede estar
    // "encendido" de verdad, sin importar lo guardado — ver
    // ordenesCompraEfectivo().
    config.ordenes_compra_habilitado = ordenesCompraEfectivo(req, config);
    // Punto 186: "Correo de contacto de la empresa" es un campo aparte de
    // "correo_reportes" (ese es interno, este es el que ve /control y usa
    // la burbuja "Solicitar aclaraciones" del portal). Con tenant, vive en
    // control_tenants.tenants (se sobreescribe aquí, de solo lectura desde
    // esta ruta); sin tenant (sitio base), vive en la config local de esta
    // misma tabla — `config.contacto_email_cliente` ya trae ese valor tal
    // cual de `getConfiguracionGlobal()`, no hace falta tocarlo.
    // `tenant_activo` le dice al frontend cuál de los dos casos es este.
    config.tenant_activo = !!req.tenant;
    if (req.tenant) {
      config.contacto_email_cliente = req.tenant.contactoEmail || null;
    }
    // Punto 377: estado de Facturación para la tarjeta "Facturación" de
    // Configuraciones — mismo criterio de 2 campos que ya usa Mi Cuenta
    // para "Portal de clientes" (ver GET /api/admin/mi-cuenta):
    // facturacion_activa es el EFECTIVO (lo que de verdad decide si se
    // puede usar ahora mismo); facturacion_plan_habilitado es el techo
    // crudo de /control, solo para que el frontend sepa si debe dibujar
    // el interruptor (si el plan no lo incluye, la tarjeta ni aparece —
    // nunca un switch que no hace nada). Sin tenant (sitio base) no hay
    // techo, siempre true.
    config.facturacion_activa = req.tenant ? req.tenant.facturacionHabilitada : !config.facturacion_pausada;
    config.facturacion_plan_habilitado = req.tenant ? req.tenant.facturacionHabilitadaPlan : true;
    res.json(config);
  })
);

// Pausar/reactivar Facturación manualmente desde Configuraciones — mismo
// patrón exacto que PUT /api/admin/mi-cuenta/portal-clientes (punto 375):
// administrador/super solamente (fiscal/ventas ven el estado en el GET de
// arriba, pero no lo pueden tocar); con tenant, nunca se puede "prender"
// más allá de lo que el plan de /control ya incluye — intentarlo responde
// 400 explicando por qué, nunca un efectivo silenciosamente en false.
app.put(
  '/api/admin/config/facturacion',
  adminApiLimiter,
  requireAdminAuth,
  asyncHandler(async (req, res) => {
    if (req.adminPerfil !== 'administrador' && req.adminPerfil !== 'super') {
      return res.status(403).json({ error: 'Tu perfil no tiene acceso a esta opción.' });
    }
    const activo = Boolean((req.body || {}).activo);

    if (req.tenant) {
      if (!activo && !req.tenant.facturacionHabilitadaPlan) {
        // Ya está apagada por el plan — no tiene caso "pausarla" de nuevo,
        // y re-ENCENDERLA desde aquí sin que el plan la incluya no haría
        // nada (el efectivo seguiría en false) — mejor explicar por qué.
        return res.json({ ok: true, activo: false });
      }
      if (activo && !req.tenant.facturacionHabilitadaPlan) {
        return res.status(400).json({ error: 'Tu plan no incluye Gestión de facturas — contacta a soporte para activarla.' });
      }
      await obtenerPoolControl().query(
        'UPDATE tenants SET facturacion_pausada = ? WHERE slug = ?',
        [activo ? 0 : 1, req.tenant.slug]
      );
      invalidarCacheTenant(req.tenant.slug);
    } else {
      await setConfiguracionGlobal({ facturacion_pausada: !activo });
    }

    res.json({ ok: true, activo });
  })
);

app.put(
  '/api/admin/config/global',
  adminApiLimiter,
  requireAdminAuth,
  requireAdminArea('administrador', 'fiscal'),
  asyncHandler(async (req, res) => {
    const body = req.body || {};
    // Este endpoint guarda campos de VARIAS tarjetas/controles distintos,
    // con permisos distintos entre sí — "correo_reportes" pertenece a
    // "Configuración Reportes" (solo administrador), y
    // "ordenes_compra_habilitado" es el interruptor "Habilitar Orden de
    // compra" (movido a la vista "Usuarios", también exclusiva de
    // administrador) — ninguno de los dos lo puede tocar un perfil
    // fiscal, aunque sí tenga acceso al resto de los campos de esta
    // misma ruta (IVA, zona horaria, Clave SAT). Cada uno necesita
    // su propio chequeo aparte del área general ya aplicada arriba
    // (requireAdminArea solo cubre el caso común de los demás campos).
    if (body.correo_reportes !== undefined && req.adminPerfil !== 'super' && req.adminPerfil !== 'administrador') {
      return res.status(403).json({ error: 'Tu perfil no tiene acceso a configurar el correo de reportes.' });
    }
    if (body.ordenes_compra_habilitado !== undefined && req.adminPerfil !== 'super' && req.adminPerfil !== 'administrador') {
      return res.status(403).json({ error: 'Tu perfil no tiene acceso a habilitar o deshabilitar Ventas.' });
    }
    // "entrega_venta_default" vive en la misma tarjeta "Ventas" que
    // "Habilitar Ventas" (ambas exclusivas de administrador/super en el
    // frontend, ver RESTRICCIONES_PERFIL) — mismo candado aquí, para que
    // un perfil fiscal no pueda tocarlo pegándole directo a la API.
    if (body.entrega_venta_default !== undefined && req.adminPerfil !== 'super' && req.adminPerfil !== 'administrador') {
      return res.status(403).json({ error: 'Tu perfil no tiene acceso a configurar el método de entrega por defecto.' });
    }
    // "metodo_pago_venta_default"/"folio_conciliacion_prefijo" (punto 342)
    // — misma tarjeta "Ventas" que entrega_venta_default, mismo candado.
    if (body.metodo_pago_venta_default !== undefined && req.adminPerfil !== 'super' && req.adminPerfil !== 'administrador') {
      return res.status(403).json({ error: 'Tu perfil no tiene acceso a configurar el método de pago por defecto.' });
    }
    if (body.folio_conciliacion_prefijo !== undefined && req.adminPerfil !== 'super' && req.adminPerfil !== 'administrador') {
      return res.status(403).json({ error: 'Tu perfil no tiene acceso a configurar el prefijo del folio de conciliación.' });
    }
    // "auditoria_habilitada" (punto 244): mismo candado — solo
    // administrador/super deciden si el menú "Auditoría" se muestra.
    if (body.auditoria_habilitada !== undefined && req.adminPerfil !== 'super' && req.adminPerfil !== 'administrador') {
      return res.status(403).json({ error: 'Tu perfil no tiene acceso a habilitar o deshabilitar la Auditoría.' });
    }
    // "notif_tickets_permite_ocultar" — mismo candado: solo
    // administrador/super deciden si un super admin puede silenciar el
    // popup de tickets sin contador.
    if (body.notif_tickets_permite_ocultar !== undefined && req.adminPerfil !== 'super' && req.adminPerfil !== 'administrador') {
      return res.status(403).json({ error: 'Tu perfil no tiene acceso a configurar las notificaciones.' });
    }
    // "notif_reglas_expiracion_productos" (Punto 339) — misma tarjeta
    // "Notificaciones" que notif_tickets_permite_ocultar, mismo candado.
    if (
      body.notif_reglas_expiracion_productos !== undefined &&
      req.adminPerfil !== 'super' &&
      req.adminPerfil !== 'administrador'
    ) {
      return res.status(403).json({ error: 'Tu perfil no tiene acceso a configurar las notificaciones.' });
    }
    try {
      // rfc_compania / regimen_fiscal_compania / tipo_persona_compania
      // ya NO se mandan desde aquí — se quitó ese campo del formulario
      // general; ahora solo se escriben juntos desde
      // POST /api/admin/config/constancia-compania (más abajo), después
      // de leerlos de la constancia real subida.
      const actualizado = await setConfiguracionGlobal({
        iva_porcentaje: body.iva_porcentaje,
        zona_horaria: body.zona_horaria,
        ordenes_compra_habilitado: body.ordenes_compra_habilitado,
        entrega_venta_default: body.entrega_venta_default,
        metodo_pago_venta_default: body.metodo_pago_venta_default,
        folio_conciliacion_prefijo: body.folio_conciliacion_prefijo,
        auditoria_habilitada: body.auditoria_habilitada,
        notif_tickets_permite_ocultar: body.notif_tickets_permite_ocultar,
        notif_reglas_expiracion_productos: body.notif_reglas_expiracion_productos,
        clave_sat: body.clave_sat,
        correo_reportes: body.correo_reportes,
      });
      res.json(actualizado);
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  })
);

// ---------- Ticket de impresión: logo + plantilla (Punto 368, separado
// de "Marca propia" en el punto en curso, 2026-10-10) ----------
// Ruta DEDICADA (no agregada a /api/admin/config/global) a propósito —
// gobierno de funcionalidades: esta pantalla completa vive detrás de su
// propio flag `ticketImpresionHabilitado` (antes compartía bit con
// `marcaLookfeelHabilitado`, ahora es un módulo independiente que
// requiere Ventas — ver control/utils/planes.js, regla 13), y
// /config/global sirve campos de MUCHOS módulos sin ningún flag (IVA,
// zona horaria, etc.) — gatearla completa rompería esos campos para
// cualquier tenant sin este módulo. requiereFeature() SIEMPRE antes
// de requireAdminAuth (404, nunca 403, mismo criterio que el resto del
// archivo).
const TICKET_CONFIG_CAMPOS = [
  'logo_url',
  'ticket_ancho_papel',
  'ticket_mostrar_cliente',
  'ticket_mostrar_agradecimiento',
  'ticket_texto_agradecimiento',
  'ticket_texto_pie',
  'reporte_tipo_papel',
];
function extraerConfigTicket(config) {
  const resultado = {};
  TICKET_CONFIG_CAMPOS.forEach((campo) => { resultado[campo] = config[campo]; });
  return resultado;
}

app.get(
  '/api/admin/configuraciones/ticket',
  adminApiLimiter,
  requiereFeature('ticketImpresionHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador'),
  asyncHandler(async (req, res) => {
    const config = await getConfiguracionGlobal();
    res.json(extraerConfigTicket(config));
  })
);

app.put(
  '/api/admin/configuraciones/ticket',
  adminApiLimiter,
  requiereFeature('ticketImpresionHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador'),
  asyncHandler(async (req, res) => {
    const body = req.body || {};
    try {
      const actualizado = await setConfiguracionGlobal({
        ticket_ancho_papel: body.ticket_ancho_papel,
        ticket_mostrar_cliente: body.ticket_mostrar_cliente,
        ticket_mostrar_agradecimiento: body.ticket_mostrar_agradecimiento,
        ticket_texto_agradecimiento: body.ticket_texto_agradecimiento,
        ticket_texto_pie: body.ticket_texto_pie,
        reporte_tipo_papel: body.reporte_tipo_papel,
      });
      res.json(extraerConfigTicket(actualizado));
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  })
);

app.post(
  '/api/admin/configuraciones/ticket/restablecer',
  adminApiLimiter,
  requiereFeature('ticketImpresionHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador'),
  asyncHandler(async (req, res) => {
    const prefijo = storage.prefijoTenant(req);
    await storage.eliminarArchivo('ticket', prefijo, 'logo').catch(() => {});
    const actualizado = await resetearPlantillaTicket();
    res.json(extraerConfigTicket(actualizado));
  })
);

app.post('/api/admin/configuraciones/ticket-logo', adminApiLimiter, requiereFeature('ticketImpresionHabilitado'), requireAdminAuth, requireAdminArea('administrador'), (req, res) => {
  subirConTenant(uploadImagen, 'logo', req, res, async (err) => {
    if (err) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(413).json({ error: `El logo excede el tamaño máximo permitido de ${IMAGEN_MAX_MB_MAX} MB.` });
      }
      if (err.message === 'TIPO_NO_PERMITIDO') {
        return res.status(400).json({ error: 'Solo se aceptan imágenes en formato JPG, PNG o WEBP.' });
      }
      console.error('Error al subir el logo del ticket:', err);
      return res.status(400).json({ error: 'No se pudo procesar la imagen.' });
    }
    try {
      if (!req.file) return res.status(400).json({ error: 'Debes adjuntar una imagen.' });
      // Punto 370: máximo real y configurable desde /control (antes usaba
      // MAX_FILE_SIZE_MB por error de consistencia, ver punto 369).
      const imagenMaxMbTicketLogo = await obtenerImagenMaxMbCacheado();
      if (req.file.size > imagenMaxMbTicketLogo * 1024 * 1024) {
        return res.status(413).json({
          error: `El logo excede el tamaño máximo permitido de ${imagenMaxMbTicketLogo} MB.`,
        });
      }
      const mimeReal = detectRealImageMimeType(req.file.buffer);
      if (!mimeReal) {
        return res.status(400).json({ error: 'El archivo no es una imagen válida (JPG, PNG o WEBP).' });
      }
      const prefijo = storage.prefijoTenant(req);
      await storage.guardarArchivo('ticket', prefijo, 'logo', req.file.buffer, mimeReal);
      const actualizado = await setConfiguracionGlobal({ logo_url: `/api/ticket-logo/${prefijo}` });
      res.json(extraerConfigTicket(actualizado));
    } catch (errGeneral) {
      console.error('Error guardando el logo del ticket:', errGeneral);
      res.status(500).json({ error: 'No se pudo guardar el logo.' });
    }
  });
});

app.delete(
  '/api/admin/configuraciones/ticket-logo',
  adminApiLimiter,
  requiereFeature('ticketImpresionHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador'),
  asyncHandler(async (req, res) => {
    const prefijo = storage.prefijoTenant(req);
    await storage.eliminarArchivo('ticket', prefijo, 'logo');
    const actualizado = await setConfiguracionGlobal({ logo_url: null });
    res.json(extraerConfigTicket(actualizado));
  })
);

// Sirve el logo del ticket (Punto 368) — público a propósito, mismo
// criterio que /api/marca-logo/:slug (es un logo, no un dato sensible;
// lo consume tanto la vista previa en vivo de Configuraciones como el
// <img> del ticket impreso). NO usa validarSlug() de utils/tenant.js —
// ese validador exige minúsculas/números/guiones (rechaza "_default",
// el prefijo real del sitio base sin tenant, ver storage.PREFIJO_DEFECTO)
// y además rechaza slugs reservados que aquí no aplican (esto es una key
// de almacenamiento, no una ruta enrutable de tenant) — validación propia,
// más simple, que solo evita path traversal en la key de MinIO.
const SLUG_O_DEFAULT_REGEX = /^[a-z0-9_-]{1,50}$/;
app.get('/api/ticket-logo/:slug', async (req, res) => {
  const slug = String(req.params.slug || '').toLowerCase();
  if (!SLUG_O_DEFAULT_REGEX.test(slug)) {
    return res.status(404).json({ error: 'Logo no encontrado.' });
  }
  try {
    if (!(await storage.existeArchivo('ticket', slug, 'logo'))) {
      return res.status(404).json({ error: 'Logo no encontrado.' });
    }
    const { stream, contentType } = await storage.obtenerArchivo('ticket', slug, 'logo');
    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    stream.pipe(res);
  } catch (err) {
    console.error(`Error sirviendo el logo del ticket "${slug}":`, err);
    res.status(500).json({ error: 'No se pudo leer el logo.' });
  }
});

// Punto 186: "Correo de contacto de la empresa" — a propósito un endpoint
// aparte de PUT /api/admin/config/global (con tenant, esta escritura va a
// control_tenants.tenants, no a la config del tenant). Mismo campo que
// edita /control (segmento 170, tenantEdicion.js/normalizarDatosBase):
// obligatorio, formato de correo válido, nunca vacío. Solo
// administrador/super, igual que "correo_reportes".
// Homologación con el sitio base (sin tenant, sin fila en
// control_tenants): mismo endpoint, misma UI, pero guarda en la config
// local (`contacto_email_cliente`, ver utils/config.js) y es OPCIONAL —
// hoy ninguna otra empresa lo ve, así que exigirlo sería solo fricción
// sin beneficio; mientras esté vacío, la burbuja "Solicitar
// aclaraciones" del portal simplemente no aparece (igual que un tenant
// sin este dato).
app.put(
  '/api/admin/config/contacto-cliente',
  adminApiLimiter,
  requireAdminAuth,
  requireAdminArea('administrador', 'fiscal'),
  asyncHandler(async (req, res) => {
    if (req.adminPerfil !== 'super' && req.adminPerfil !== 'administrador') {
      return res.status(403).json({ error: 'Tu perfil no tiene acceso a configurar el correo de contacto.' });
    }
    const contactoEmail = typeof req.body.contacto_email === 'string'
      ? req.body.contacto_email.trim().toLowerCase()
      : '';

    if (req.tenant) {
      if (!contactoEmail) {
        return res.status(400).json({ error: 'El correo de contacto de la empresa es obligatorio.' });
      }
      if (!isValidEmail(contactoEmail)) {
        return res.status(400).json({ error: 'El correo de contacto no tiene un formato válido.' });
      }
      await obtenerPoolControl().query(
        'UPDATE tenants SET contacto_email = ? WHERE slug = ?',
        [contactoEmail, req.tenant.slug]
      );
      invalidarCacheTenant(req.tenant.slug);
      return res.json({ ok: true, contacto_email: contactoEmail });
    }

    if (contactoEmail && !isValidEmail(contactoEmail)) {
      return res.status(400).json({ error: 'El correo de contacto no tiene un formato válido.' });
    }
    await setConfiguracionGlobal({ contacto_email_cliente: contactoEmail });
    res.json({ ok: true, contacto_email: contactoEmail || null });
  })
);

// ---------- Marca e identidad visual: self-servicio desde /admin ----------
// El administrador del propio tenant edita lo mismo que hoy solo editaba
// un super desde /control (PUT /api/control/tenants/:slug/marca y /tema,
// ver control/server.js + control/utils/tenantMarca.js|tenantTema.js) —
// misma escritura directa a control_tenants.tenants, mismo namespace de
// MinIO ("marca/<slug>/logo" y "marca/<slug>/favicon", ver
// /internal/marca-logo|favicon/:slug arriba), para que un tenant editado
// desde cualquiera de las dos superficies caiga en el mismo dato.
// SOLO TENANT a propósito (confirmado con el usuario, 2026-10-06): el
// sitio base no tiene hoy ningún mecanismo público para aplicar un tema
// propio (GET /api/tema/:slug exige un tenant real) — construir eso sería
// una pieza aparte, no solo exponer este editor. requiereFeature() SIEMPRE
// antes de requireAdminAuth (404, nunca 403), mismo criterio que el resto
// del archivo; dentro del handler, !req.tenant también es 404 (ruta que no
// aplica al sitio base, no un caso de "no autorizado").
app.get(
  '/api/admin/marca-tema',
  adminApiLimiter,
  requiereFeature('marcaLookfeelHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador'),
  asyncHandler(async (req, res) => {
    if (!req.tenant) return res.status(404).end();
    res.json({
      marca: req.tenant.marca || null,
      marcaLogoUrl: req.tenant.marcaLogoUrl || null,
      tema: parsearTemaDesdeFila({ tema_json: req.tenant.temaJson }),
    });
  })
);

app.put(
  '/api/admin/marca',
  adminApiLimiter,
  requiereFeature('marcaLookfeelHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador'),
  asyncHandler(async (req, res) => {
    if (!req.tenant) return res.status(404).end();
    const body = req.body || {};
    const marca = typeof body.marca === 'string' ? body.marca.trim() : '';
    if (marca.length > 255) {
      return res.status(400).json({ error: 'La marca no puede superar los 255 caracteres.' });
    }
    await obtenerPoolControl().query('UPDATE tenants SET marca = ? WHERE slug = ?', [marca || null, req.tenant.slug]);
    invalidarCacheTenant(req.tenant.slug);
    res.json({ ok: true, marca: marca || null });
  })
);

app.post('/api/admin/marca-logo', adminApiLimiter, requiereFeature('marcaLookfeelHabilitado'), requireAdminAuth, requireAdminArea('administrador'), (req, res) => {
  if (!req.tenant) return res.status(404).end();
  subirConTenant(uploadImagen, 'logo', req, res, async (err) => {
    if (err) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(413).json({ error: `El logo excede el tamaño máximo permitido de ${IMAGEN_MAX_MB_MAX} MB.` });
      }
      if (err.message === 'TIPO_NO_PERMITIDO') {
        return res.status(400).json({ error: 'Solo se aceptan imágenes en formato JPG, PNG o WEBP.' });
      }
      console.error('Error al subir el logo de marca:', err);
      return res.status(400).json({ error: 'No se pudo procesar la imagen.' });
    }
    try {
      if (!req.file) return res.status(400).json({ error: 'Debes adjuntar una imagen.' });
      const imagenMaxMb = await obtenerImagenMaxMbCacheado();
      if (req.file.size > imagenMaxMb * 1024 * 1024) {
        return res.status(413).json({ error: `El logo excede el tamaño máximo permitido de ${imagenMaxMb} MB.` });
      }
      const mimeReal = detectRealImageMimeType(req.file.buffer);
      if (!mimeReal) {
        return res.status(400).json({ error: 'El archivo no es una imagen válida (JPG, PNG o WEBP).' });
      }
      await storage.guardarArchivo('marca', req.tenant.slug, 'logo', req.file.buffer, mimeReal);
      const marcaLogoUrl = `/api/marca-logo/${req.tenant.slug}`;
      await obtenerPoolControl().query('UPDATE tenants SET marca_logo_url = ? WHERE slug = ?', [marcaLogoUrl, req.tenant.slug]);
      invalidarCacheTenant(req.tenant.slug);
      res.json({ ok: true, marcaLogoUrl });
    } catch (errGeneral) {
      console.error('Error guardando el logo de marca:', errGeneral);
      res.status(500).json({ error: 'No se pudo guardar el logo.' });
    }
  });
});

app.delete(
  '/api/admin/marca-logo',
  adminApiLimiter,
  requiereFeature('marcaLookfeelHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador'),
  asyncHandler(async (req, res) => {
    if (!req.tenant) return res.status(404).end();
    await storage.eliminarArchivo('marca', req.tenant.slug, 'logo');
    await obtenerPoolControl().query('UPDATE tenants SET marca_logo_url = NULL WHERE slug = ?', [req.tenant.slug]);
    invalidarCacheTenant(req.tenant.slug);
    res.json({ ok: true });
  })
);

app.put(
  '/api/admin/tema',
  adminApiLimiter,
  requiereFeature('marcaLookfeelHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador'),
  asyncHandler(async (req, res) => {
    if (!req.tenant) return res.status(404).end();
    const body = req.body || {};
    let tema;
    try {
      tema = normalizarTema(body.tema || {});
    } catch (err) {
      return res.status(400).json({ error: err.message });
    }
    // Este endpoint solo guarda colores/radio; el favicon se sube/quita
    // por su propio endpoint — se conserva el que ya tenía el tenant.
    const temaActual = parsearTemaDesdeFila({ tema_json: req.tenant.temaJson });
    if (temaActual && temaActual.faviconUrl) {
      tema.faviconUrl = temaActual.faviconUrl;
    }
    const temaJson = Object.keys(tema).length > 0 ? JSON.stringify(tema) : null;
    await obtenerPoolControl().query('UPDATE tenants SET tema_json = ? WHERE slug = ?', [temaJson, req.tenant.slug]);
    invalidarCacheTenant(req.tenant.slug);
    res.json({ ok: true, tema });
  })
);

app.post(
  '/api/admin/tema/restablecer',
  adminApiLimiter,
  requiereFeature('marcaLookfeelHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador'),
  asyncHandler(async (req, res) => {
    if (!req.tenant) return res.status(404).end();
    const temaActual = parsearTemaDesdeFila({ tema_json: req.tenant.temaJson });
    if (temaActual && temaActual.faviconUrl) {
      await storage.eliminarArchivo('marca', req.tenant.slug, 'favicon').catch(() => {});
    }
    await obtenerPoolControl().query('UPDATE tenants SET tema_json = NULL WHERE slug = ?', [req.tenant.slug]);
    invalidarCacheTenant(req.tenant.slug);
    res.json({ ok: true });
  })
);

app.post('/api/admin/favicon', adminApiLimiter, requiereFeature('marcaLookfeelHabilitado'), requireAdminAuth, requireAdminArea('administrador'), (req, res) => {
  if (!req.tenant) return res.status(404).end();
  subirConTenant(uploadImagen, 'favicon', req, res, async (err) => {
    if (err) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(413).json({ error: `El favicon excede el tamaño máximo permitido de ${IMAGEN_MAX_MB_MAX} MB.` });
      }
      if (err.message === 'TIPO_NO_PERMITIDO') {
        return res.status(400).json({ error: 'Solo se aceptan imágenes en formato JPG, PNG o WEBP.' });
      }
      console.error('Error al subir el favicon:', err);
      return res.status(400).json({ error: 'No se pudo procesar la imagen.' });
    }
    try {
      if (!req.file) return res.status(400).json({ error: 'Debes adjuntar una imagen.' });
      const imagenMaxMb = await obtenerImagenMaxMbCacheado();
      if (req.file.size > imagenMaxMb * 1024 * 1024) {
        return res.status(413).json({ error: `El favicon excede el tamaño máximo permitido de ${imagenMaxMb} MB.` });
      }
      const mimeReal = detectRealImageMimeType(req.file.buffer);
      if (!mimeReal) {
        return res.status(400).json({ error: 'El archivo no es una imagen válida (JPG, PNG o WEBP).' });
      }
      await storage.guardarArchivo('marca', req.tenant.slug, 'favicon', req.file.buffer, mimeReal);
      const faviconUrl = `/api/favicon/${req.tenant.slug}`;
      const temaActual = parsearTemaDesdeFila({ tema_json: req.tenant.temaJson }) || {};
      temaActual.faviconUrl = faviconUrl;
      await obtenerPoolControl().query('UPDATE tenants SET tema_json = ? WHERE slug = ?', [JSON.stringify(temaActual), req.tenant.slug]);
      invalidarCacheTenant(req.tenant.slug);
      res.json({ ok: true, faviconUrl });
    } catch (errGeneral) {
      console.error('Error guardando el favicon:', errGeneral);
      res.status(500).json({ error: 'No se pudo guardar el favicon.' });
    }
  });
});

app.delete(
  '/api/admin/favicon',
  adminApiLimiter,
  requiereFeature('marcaLookfeelHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador'),
  asyncHandler(async (req, res) => {
    if (!req.tenant) return res.status(404).end();
    await storage.eliminarArchivo('marca', req.tenant.slug, 'favicon').catch(() => {});
    const temaActual = parsearTemaDesdeFila({ tema_json: req.tenant.temaJson }) || {};
    delete temaActual.faviconUrl;
    const temaJson = Object.keys(temaActual).length > 0 ? JSON.stringify(temaActual) : null;
    await obtenerPoolControl().query('UPDATE tenants SET tema_json = ? WHERE slug = ?', [temaJson, req.tenant.slug]);
    invalidarCacheTenant(req.tenant.slug);
    res.json({ ok: true });
  })
);

// Sube la constancia de situación fiscal de la propia COMPAÑÍA (no la de
// un cliente) — reutiliza exactamente la misma extracción de PDF que ya
// usa POST /api/registro para la constancia de un cliente (mismo
// validador de contenido real, misma detección de "¿esto es en verdad
// una constancia del SAT?", mismas funciones de extracción), pero en vez
// de guardar un registro de cliente, escribe RFC + régimen(es) fiscal(es)
// + tipo de persona (calculado a partir del régimen) directamente en la
// configuración global — son los datos que se muestran en la barra de
// sesión del panel junto a "Administración".
app.post(
  '/api/admin/config/constancia-compania',
  adminApiLimiter,
  requireAdminAuth,
  requireAdminArea('administrador', 'fiscal'),
  (req, res) => {
  subirConTenant(upload, 'archivo', req, res, async (err) => {
    if (err) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(413).json({
          error: `El archivo excede el tamaño máximo permitido de ${MAX_FILE_SIZE_MB} MB.`,
        });
      }
      if (err.message === 'TIPO_NO_PERMITIDO') {
        return res.status(400).json({
          error: 'Solo se aceptan archivos en formato PDF (Constancia de Situación Fiscal emitida por el SAT).',
        });
      }
      console.error('Error de carga (constancia de la compañía):', err);
      return res.status(400).json({ error: 'No se pudo procesar el archivo.' });
    }

    try {
      if (!req.file) {
        return res.status(400).json({ error: 'Debes adjuntar la constancia de situación fiscal.' });
      }

      const realMime = detectRealMimeType(req.file.buffer);
      if (!realMime || !ALLOWED_MIME_TYPES.has(realMime)) {
        return res.status(400).json({ error: 'El contenido del archivo no coincide con un PDF válido.' });
      }

      const textoPdf = await extraerTextoPdf(req.file.buffer);
      if (textoPdf === null) {
        return res.status(400).json({
          error: 'El PDF no se pudo procesar. Verifica que sea un archivo PDF válido y no esté dañado.',
        });
      }
      if (!pareceConstanciaFiscal(textoPdf)) {
        return res.status(400).json({
          error:
            'El PDF no parece ser una Constancia de Situación Fiscal / Cédula de Identificación Fiscal del SAT. Verifica el archivo e intenta de nuevo.',
        });
      }

      // A diferencia de la constancia de un cliente (donde el RFC es
      // "de mejor esfuerzo" porque ya se captura aparte en el
      // formulario), aquí el RFC ES el dato que se está buscando — sin
      // él, no hay nada que mostrar en la barra de sesión, así que si no
      // se pudo identificar, se rechaza con un error claro en vez de
      // guardar una configuración a medias.
      const rfc = extraerRFC(textoPdf);
      if (!rfc) {
        return res.status(400).json({
          error: 'No se pudo identificar el RFC en la constancia. Verifica que el PDF sea legible e intenta de nuevo.',
        });
      }

      const regimenesFiscales = extraerRegimenesFiscales(textoPdf);
      const regimenFiscalTexto = regimenesFiscales.length ? regimenesFiscales.join('\n') : '';

      // Para determinar Física/Moral se combinan TRES señales, en orden
      // de confiabilidad (ver determinarTipoPersona() en pdfExtract.js
      // para el detalle completo de cada una): primero los CAMPOS que el
      // propio documento del SAT trae ("Primer/Segundo Apellido" solo
      // existen en una constancia de Física; "Régimen Capital"/"Nombre
      // Comercial" solo en una de Moral — la señal más directa, ya que
      // lee la estructura real del formulario en vez de adivinar);
      // después el régimen fiscal (autoritativo con un código EXCLUSIVO
      // de moral, como 601/603); y por último la razón social como
      // desempate para regímenes que aplican a ambos tipos de
      // contribuyente (el caso más común siendo 626 RESICO).
      const razonSocial = extraerNombreRazonSocial(textoPdf) || '';
      const tipoPersona = determinarTipoPersona(regimenesFiscales, razonSocial, textoPdf);
      // Punto 469: código postal — lo único que "Solicitar factura"
      // necesita que esta ruta todavía no guardaba (el resto de este
      // flujo ya existía para la barra de sesión).
      const codigoPostal = extraerCodigoPostal(textoPdf) || '';

      const actualizado = await setConfiguracionGlobal({
        rfc_compania: rfc,
        razon_social_compania: razonSocial,
        regimen_fiscal_compania: regimenFiscalTexto,
        tipo_persona_compania: tipoPersona,
        codigo_postal_compania: codigoPostal,
      });
      // Se guarda el PDF en Garage (key fija por tenant, se sobreescribe
      // en cada subida — igual que el logo de marca) para que Control
      // pueda previsualizarlo al atender una solicitud de factura
      // (GET interno, nunca se expone al público).
      await storage.guardarArchivo(storage.prefijoTenant(req), 'csf-fiscal', 'constancia.pdf', req.file.buffer, 'application/pdf');
      res.json({
        ...actualizado,
        regimenes_encontrados: regimenesFiscales,
      });
    } catch (errInterno) {
      console.error('Error al procesar la constancia de la compañía:', errInterno);
      res.status(400).json({ error: errInterno.message || 'No se pudo procesar la constancia.' });
    }
  });
});

// Lista de zonas horarias válidas en México, para el selector del panel
// — son identificadores fijos (no texto libre), así que este catálogo
// vive en el backend y el frontend solo lo consume.
app.get(
  '/api/admin/config/zonas-horarias',
  adminApiLimiter,
  requireAdminAuth,
  requireAdminArea('administrador', 'fiscal', 'ventas'),
  asyncHandler(async (req, res) => {
    res.json({ zonas: ZONAS_HORARIAS_MEXICO });
  })
);

// ---------- Administración de tickets ----------

// Consulta y actualiza cada cuántos días se eliminan automáticamente los
// tickets (imagen + factura + fila). Desde punto 158 ya NO borra órdenes
// ni gastos — esos se archivan al cierre mensual. `dias: null` desactiva
// el borrado. `ultimaLimpiezaOrdenes` se conserva por compatibilidad
// (ya no se actualiza).
app.get(
  '/api/admin/config/tickets-retencion',
  adminApiLimiter,
  requiereFacturacionActiva,
  requireAdminAuth,
  requireAdminArea('administrador', 'fiscal'),
  asyncHandler(async (req, res) => {
    const dias = await getRetencionTicketsDias();
    const ultimaLimpieza = await getInfoUltimaLimpieza(CLAVE_ULTIMA_LIMPIEZA_TICKETS);
    const ultimaLimpiezaOrdenes = await getInfoUltimaLimpieza(CLAVE_ULTIMA_LIMPIEZA_ORDENES);
    res.json({ dias, ultimaLimpieza, ultimaLimpiezaOrdenes });
  })
);

app.put(
  '/api/admin/config/tickets-retencion',
  adminApiLimiter,
  requiereFacturacionActiva,
  requireAdminAuth,
  requireAdminArea('fiscal'),
  asyncHandler(async (req, res) => {
    const body = req.body || {};
    // dias=0 o dias=null desactivan el borrado automático a propósito.
    const diasCrudo = body.dias;
    const dias = diasCrudo === null || diasCrudo === '' || diasCrudo === 0 ? null : Number(diasCrudo);

    if (dias !== null && (!Number.isInteger(dias) || dias < 1 || dias > 3650)) {
      return res.status(400).json({ error: 'Los días deben ser un número entero entre 1 y 3650 (o 0 para desactivar).' });
    }

    const guardado = await setRetencionTicketsDias(dias);
    res.json({ dias: guardado });
  })
);

// ---------- Reportes ----------

// Botón "Enviar reporte" (envío manual, bajo demanda) — a diferencia del
// reporte automático (que captura justo lo que está a punto de borrarse
// por retención), este captura los tickets y órdenes de compra ACTIVOS
// creados en lo que va del mes calendario actual — un "reporte del mes"
// que se puede pedir en cualquier momento, sin esperar a que algo esté
// por vencerse.
app.post(
  '/api/admin/reportes/enviar',
  adminApiLimiter,
  requiereFeature('reportesPorReporteHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador'),
  asyncHandler(async (req, res) => {
    const ahora = new Date();
    const inicioDelMes = new Date(ahora.getFullYear(), ahora.getMonth(), 1, 0, 0, 0);

    const [ticketsDelMes] = await pool.query(
      'SELECT * FROM tickets WHERE eliminado_en IS NULL AND creado_en >= ? ORDER BY creado_en ASC',
      [inicioDelMes]
    );
    const [ordenesDelMes] = await pool.query(
      'SELECT * FROM ordenes_compra WHERE eliminado_en IS NULL AND creado_en >= ? ORDER BY creado_en ASC',
      [inicioDelMes]
    );

    const items = [
      ...ticketsDelMes.map((t) => ({
        tipo_registro: 'ticket',
        identificador: t.folio,
        rfc: t.rfc,
        estatus_o_concepto: t.estatus,
        monto: null,
        fecha_registro: t.creado_en,
        atendido_por: t.actualizado_por,
      })),
      ...ordenesDelMes.map((o) => ({
        tipo_registro: 'orden_compra',
        identificador: o.numero_compra,
        rfc: o.email,
        estatus_o_concepto: o.concepto,
        monto: o.total,
        fecha_registro: o.creado_en,
        atendido_por: o.creado_por,
      })),
    ];

    const coloresReporte = coloresCorreoTenant(req);
    const resultado = await generarYEnviarReporte({
      tipo: 'manual',
      items,
      rangoInicio: inicioDelMes,
      rangoFin: ahora,
      marca: marcaDelTenant(req),
      urlPortal: detectarUrlPortal(req),
      marcaLogoUrlTenant: req.tenant && req.tenant.marcaLogoUrl,
      colorPrimario: coloresReporte.primario,
      colorAccent: coloresReporte.acento,
    });

    // Importante: el reporte YA se generó y se guardó en este punto, sin
    // importar qué pase con el correo — así que "no hay correo
    // configurado" NO es un error HTTP (antes se devolvía como 400, lo
    // que hacía que el botón mostrara "no se envió nada" aunque el
    // reporte sí existiera y ya se pudiera consultar en "Leer MD"). Solo
    // se considera un error real cuando SÍ había un correo configurado
    // pero el envío en sí falló (ej. SMTP no configurado o rechazado).
    if (resultado.errorCorreo) {
      return res.status(502).json({
        error: `El reporte se generó y se guardó, pero no se pudo enviar por correo: ${resultado.errorCorreo}`,
        reporteId: resultado.reporteId,
        correoEnviado: false,
      });
    }

    res.json({
      reporteId: resultado.reporteId,
      correoEnviado: resultado.correoEnviado,
      correoDestino: resultado.correoDestino,
    });
  })
);

// "Corte del día" (Ventas, PROJECT_STATE.md punto 168): a diferencia de
// /reportes/enviar (fijo a "desde inicio de mes", mezcla tickets+ventas y
// siempre intenta correo), este es bajo demanda con rango de fechas libre,
// SOLO ventas, sin correo — pantalla + imprimir. Opción A de la propuesta:
// reporte de consulta repetible, no marca nada ni es exclusivo (dos cortes
// sobre fechas encimadas pueden repetir la misma venta a propósito).
// Incluye ventas archivadas por el cierre mensual (mismo criterio que
// /resumen-financiero: es un reporte histórico de lo vendido, no una lista
// de pendientes por gestionar).
app.post(
  '/api/admin/reportes/corte',
  adminApiLimiter,
  requiereFeature('ventasHabilitado'),
  requiereFeature('reportesCortesHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador', 'ventas'),
  asyncHandler(async (req, res) => {
    const desdeTexto = typeof req.body.desde === 'string' ? req.body.desde.trim() : '';
    const hastaTexto = typeof req.body.hasta === 'string' ? req.body.hasta.trim() : '';
    const patronFecha = /^(\d{4})-(\d{2})-(\d{2})$/;
    const desdeMatch = patronFecha.exec(desdeTexto);
    const hastaMatch = patronFecha.exec(hastaTexto);
    if (!desdeMatch || !hastaMatch) {
      return res.status(400).json({ error: 'Indica un rango de fechas válido (desde y hasta).' });
    }

    const inicio = new Date(Date.UTC(+desdeMatch[1], +desdeMatch[2] - 1, +desdeMatch[3]));
    // Límite superior EXCLUSIVO: el día siguiente a "hasta", para incluir
    // el día completo sin depender de la hora exacta guardada.
    const finExclusivo = new Date(Date.UTC(+hastaMatch[1], +hastaMatch[2] - 1, +hastaMatch[3] + 1));
    if (Number.isNaN(inicio.getTime()) || Number.isNaN(finExclusivo.getTime()) || inicio >= finExclusivo) {
      return res.status(400).json({ error: 'La fecha "desde" debe ser anterior o igual a "hasta".' });
    }

    const [ordenes] = await pool.query(
      `SELECT o.id, o.numero_compra, o.fecha_compra, o.concepto, o.cantidad, o.total, o.email,
              o.estado_pago, o.monto_cobrado, o.creado_por,
              (o.facturado_en IS NOT NULL) AS facturado
         FROM ordenes_compra o
        WHERE o.eliminado_en IS NULL AND o.fecha_compra >= ? AND o.fecha_compra < ?
        ORDER BY o.fecha_compra ASC`,
      [inicio, finExclusivo]
    );

    const configGlobal = await getConfiguracionGlobal();
    let subtotal = 0;
    let total = 0;
    let facturadoMonto = 0;
    let cobrado = 0;
    const ordenesFormateadas = ordenes.map((orden) => {
      const totalOrden = Number(orden.total);
      const facturadoOrden = Boolean(orden.facturado);
      subtotal += Number(orden.cantidad);
      total += totalOrden;
      if (facturadoOrden) facturadoMonto += totalOrden;
      cobrado += Number(orden.monto_cobrado || 0);
      return {
        id: orden.id,
        numero_compra: orden.numero_compra,
        email: orden.email,
        total: totalOrden,
        estado_pago: orden.estado_pago,
        facturado: facturadoOrden,
        fecha_compra_formateada: formatearFechaHoraMexico(
          new Date(`${orden.fecha_compra.replace(' ', 'T')}Z`),
          configGlobal.zona_horaria
        ),
      };
    });
    subtotal = Math.round(subtotal * 100) / 100;
    total = Math.round(total * 100) / 100;
    facturadoMonto = Math.round(facturadoMonto * 100) / 100;
    cobrado = Math.round(cobrado * 100) / 100;
    const resumen = {
      ventas: ordenes.length,
      subtotal,
      iva: Math.round((total - subtotal) * 100) / 100,
      total,
      facturado: facturadoMonto,
      sin_facturar: Math.round((total - facturadoMonto) * 100) / 100,
      cobrado,
      pendiente_cobro: Math.round((total - cobrado) * 100) / 100,
    };

    const items = ordenes.map((orden) => ({
      tipo_registro: 'orden_compra',
      identificador: orden.numero_compra,
      rfc: orden.email,
      estatus_o_concepto: orden.concepto,
      monto: Number(orden.total),
      fecha_registro: orden.fecha_compra,
      atendido_por: orden.creado_por,
    }));
    const fechaGeneracion = new Date();
    // "finExclusivo" es el límite REAL de la consulta (el día siguiente a
    // "hasta", para incluirlo completo) — pero guardar ESE valor como
    // rango_fin del reporte lo mostraría como si cubriera un día de más
    // (un corte de un solo día se vería "01 sep – 02 sep"). Se guarda 1
    // segundo antes (23:59:59 de "hasta") solo para que el rango se
    // muestre correctamente — la consulta de arriba ya corrió con el
    // límite exclusivo real, esto no la afecta.
    const finParaMostrar = new Date(finExclusivo.getTime() - 1000);
    const mdContenido = generarContenidoMD({
      tipo: 'corte',
      fechaGeneracion,
      rangoInicio: inicio,
      rangoFin: finParaMostrar,
      items,
      zonaHoraria: configGlobal.zona_horaria,
    });
    const reporteId = await guardarReporte({
      tipo: 'corte',
      fechaGeneracion,
      rangoInicio: inicio,
      rangoFin: finParaMostrar,
      items,
      mdContenido,
      correoEnviadoA: null,
      correoEnviado: false,
      totalMonto: resumen.total,
    });

    res.json({ reporteId, desde: desdeTexto, hasta: hastaTexto, resumen, ordenes: ordenesFormateadas });
  })
);

// Lista todos los reportes ya generados (solo metadatos, sin los items
// ni el Markdown completo) — para el selector de la vista "Lectura de
// reportes".
app.get(
  '/api/admin/reportes',
  adminApiLimiter,
  requiereFeature('reportesPorReporteHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador'),
  asyncHandler(async (req, res) => {
    const [reportes] = await pool.query(
      `SELECT id, tipo, fecha_generacion, rango_inicio, rango_fin, correo_enviado_a, correo_enviado,
              total_tickets, total_ordenes, total_gastos, total_monto, creado_en
       FROM reportes ORDER BY fecha_generacion DESC`
    );
    res.json({ reportes });
  })
);

// Contenido en Markdown de un reporte específico — para el botón "Leer MD".
app.get(
  '/api/admin/reportes/:id/md',
  adminApiLimiter,
  requiereFeature('reportesPorReporteHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const [filas] = await pool.query('SELECT id, fecha_generacion, md_contenido FROM reportes WHERE id = ?', [id]);
    if (filas.length === 0) {
      return res.status(404).json({ error: 'Reporte no encontrado.' });
    }
    res.json({ id: filas[0].id, fechaGeneracion: filas[0].fecha_generacion, mdContenido: filas[0].md_contenido });
  })
);

// ---------- Auditoría consultable (punto 244, mapeo con
// CLARVO_Planes.md — "Auditoría consultable", Crece/Domina) ----------
// La tabla `admin_auditoria` (segmento 7) ya registraba TODO acceso
// administrativo desde entonces — esta es la primera pantalla que deja
// consultarla. Alcance deliberado, nunca cross-tenant: solo lo que
// ocurrió en ESTE tenant (o en el sitio base, sin tenant) — un acceso
// "super" (ADMIN_USERS) contra este tenant SÍ aparece (tenant_slug
// coincide), pero nada de lo que pasó en otros tenants.
app.get(
  '/api/admin/auditoria',
  adminApiLimiter,
  requiereFeature('auditoriaHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador'),
  asyncHandler(async (req, res) => {
    // Aunque el perfil tenga acceso al área, el switch "Auditoría"
    // (punto 244, Configuraciones globales) puede estar apagado — se
    // revisa aquí también, no solo en el frontend, para que la API
    // directa respete el mismo apagado que el menú.
    const configGlobalAuditoria = await getConfiguracionGlobal();
    if (configGlobalAuditoria.auditoria_habilitada === false) {
      return res.status(403).json({ error: 'La Auditoría está desactivada en Configuraciones globales.' });
    }
    const actor = sanitizeText(req.query.actor, 100) || undefined;
    const desde = sanitizeText(req.query.desde, 20) || undefined;
    const hasta = sanitizeText(req.query.hasta, 20) || undefined;
    const limite = req.query.limite ? Number(req.query.limite) : 100;

    const filas = await listarAuditoria({
      actor,
      tenantSlug: req.tenant ? req.tenant.slug : undefined,
      sinTenant: !req.tenant,
      desde,
      hasta,
      limite,
    });

    res.json({
      total: filas.length,
      registros: filas.map((f) => ({
        id: f.id,
        ocurridoEn: f.ocurrido_en,
        actor: f.actor,
        mecanismo: f.mecanismo,
        perfil: f.perfil,
        metodo: f.metodo,
        ruta: f.ruta,
        estatus: f.resultado_estatus,
        ip: f.ip,
        ubicacion: ubicacionDesdeIp(f.ip),
      })),
    });
  })
);

// Quién generó el reporte (idea C de auditoría) — no hay una columna
// "generado_por" en `reportes` (no existía ese requisito cuando se
// diseñó la tabla), así que se infiere cruzando con `admin_auditoria`
// (control_tenants, segmento 7): el actor cuya mutación (POST
// /reportes/enviar o DELETE /ordenes-compra/:id) ocurrió más cerca en
// el tiempo de `fecha_generacion`, dentro de una ventana de 5 segundos
// (el reporte se guarda inmediatamente después de esa mutación, nunca
// con más retraso que eso). Un reporte "automático" (retención, cron
// sin sesión de ningún admin) nunca tiene actor por definición — ni
// siquiera se intenta el cruce. Mejor esfuerzo: si no hay match (ej.
// instalación previa al segmento 7, sin auditoría todavía), responde
// null sin bloquear ni inventar nada.
app.get(
  '/api/admin/reportes/:id/generado-por',
  adminApiLimiter,
  requiereFeature('reportesPorReporteHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const [filas] = await pool.query('SELECT tipo, fecha_generacion FROM reportes WHERE id = ?', [id]);
    if (filas.length === 0) {
      return res.status(404).json({ error: 'Reporte no encontrado.' });
    }
    if (filas[0].tipo === 'automatico') {
      return res.json({ actor: null, motivo: 'automatico' });
    }

    const tenantSlug = req.tenant ? req.tenant.slug : null;
    const poolControl = obtenerPoolControl();
    const fechaGeneracion = filas[0].fecha_generacion;
    const [coincidencias] = await poolControl.query(
      `SELECT actor, perfil, ocurrido_en
         FROM admin_auditoria
        WHERE resultado_estatus < 400
          AND ${tenantSlug ? 'tenant_slug = ?' : 'tenant_slug IS NULL'}
          AND (
            (metodo = 'POST' AND ruta = '/api/admin/reportes/enviar')
            OR (metodo = 'DELETE' AND ruta LIKE '/api/admin/ordenes-compra/%')
          )
          AND ocurrido_en BETWEEN DATE_SUB(?, INTERVAL 5 SECOND) AND DATE_ADD(?, INTERVAL 5 SECOND)
        ORDER BY ABS(TIMESTAMPDIFF(SECOND, ocurrido_en, ?)) ASC
        LIMIT 1`,
      tenantSlug
        ? [tenantSlug, fechaGeneracion, fechaGeneracion, fechaGeneracion]
        : [fechaGeneracion, fechaGeneracion, fechaGeneracion]
    );

    if (coincidencias.length === 0) {
      return res.json({ actor: null, motivo: 'sin_coincidencia' });
    }
    res.json({ actor: coincidencias[0].actor, perfil: coincidencias[0].perfil, motivo: 'coincidencia' });
  })
);

// Items estructurados de un reporte, con filtros opcionales — para la
// tabla filtrable de "Lectura de reportes". Todos los filtros se pueden
// combinar entre sí.
app.get(
  '/api/admin/reportes/:id/items',
  adminApiLimiter,
  requiereFeature('reportesPorReporteHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const { tipo_registro: tipoRegistro, estatus, rfc, fecha_desde: fechaDesde, fecha_hasta: fechaHasta, accion } = req.query;
    const estatusValidos = ['pendiente', 'en_curso', 'cancelado', 'listo'];

    let sql = 'SELECT * FROM reporte_items WHERE reporte_id = ?';
    const params = [id];
    if (tipoRegistro && ['ticket', 'orden_compra', 'gasto'].includes(tipoRegistro)) {
      sql += ' AND tipo_registro = ?';
      params.push(tipoRegistro);
    }
    // "estatus" filtra exactamente sobre la columna compartida
    // estatus_o_concepto — como esta columna guarda el estatus de un
    // ticket O el concepto de una orden, filtrar por un estatus válido
    // (ej. "listo") en la práctica solo empareja tickets, ya que el
    // concepto libre de una orden no coincidiría con ese valor exacto.
    if (estatus && estatusValidos.includes(estatus)) {
      sql += ' AND estatus_o_concepto = ?';
      params.push(estatus);
    }
    if (rfc) {
      sql += ' AND rfc LIKE ?';
      params.push(`%${sanitizeText(rfc, 100)}%`);
    }
    if (fechaDesde) {
      sql += ' AND fecha_registro >= ?';
      params.push(fechaDesde);
    }
    if (fechaHasta) {
      sql += ' AND fecha_registro <= ?';
      params.push(fechaHasta);
    }
    // "accion" separa los registros que de verdad se eliminaron
    // (retención automática o "Eliminar" venta) de los que solo son una
    // fotografía informativa de algo que sigue activo — usado para las
    // 2 tablas separadas ("Movimientos"/"Eliminados") de "Lectura de
    // reportes", y para que cada una exporte solo lo suyo.
    if (accion === 'eliminado') {
      sql += " AND accion = 'eliminado'";
    } else if (accion === 'activo') {
      sql += ' AND accion IS NULL';
    }
    sql += ' ORDER BY fecha_registro ASC';

    const [items] = await pool.query(sql, params);
    res.json({ total: items.length, items });
  })
);

// Exporta los items de un reporte (con los MISMOS filtros que ya soporta
// GET .../items, para exportar exactamente lo que se está viendo en
// pantalla) a CSV o a un .xlsx real.
app.get(
  '/api/admin/reportes/:id/exportar',
  adminApiLimiter,
  requiereFeature('reportesPorReporteHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const formato = req.query.formato === 'excel' ? 'excel' : 'csv';
    const { tipo_registro: tipoRegistro, estatus, rfc, fecha_desde: fechaDesde, fecha_hasta: fechaHasta, accion } = req.query;
    const estatusValidosExportar = ['pendiente', 'en_curso', 'cancelado', 'listo'];

    let sql = 'SELECT * FROM reporte_items WHERE reporte_id = ?';
    const params = [id];
    if (tipoRegistro && ['ticket', 'orden_compra', 'gasto'].includes(tipoRegistro)) {
      sql += ' AND tipo_registro = ?';
      params.push(tipoRegistro);
    }
    if (estatus && estatusValidosExportar.includes(estatus)) {
      sql += ' AND estatus_o_concepto = ?';
      params.push(estatus);
    }
    if (rfc) {
      sql += ' AND rfc LIKE ?';
      params.push(`%${sanitizeText(rfc, 100)}%`);
    }
    if (fechaDesde) {
      sql += ' AND fecha_registro >= ?';
      params.push(fechaDesde);
    }
    if (fechaHasta) {
      sql += ' AND fecha_registro <= ?';
      params.push(fechaHasta);
    }
    // Mismo criterio que GET .../items — exporta solo "Eliminados" o solo
    // "Movimientos" según qué tabla haya disparado la exportación.
    if (accion === 'eliminado') {
      sql += " AND accion = 'eliminado'";
    } else if (accion === 'activo') {
      sql += ' AND accion IS NULL';
    }
    sql += ' ORDER BY fecha_registro ASC';

    const [items] = await pool.query(sql, params);
    const configGlobalExport = await getConfiguracionGlobal();

    if (formato === 'excel') {
      const buffer = await generarExcelBuffer(items, configGlobalExport.zona_horaria);
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename="reporte-${id}.xlsx"`);
      res.send(buffer);
    } else {
      const csv = generarCSV(items, configGlobalExport.zona_horaria);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="reporte-${id}.csv"`);
      res.send(csv);
    }
  })
);

// KPIs de auditoría para la vista "Lectura de reportes": totales
// históricos de registros eliminados vs. solo capturados como fotografía
// activa, y una serie mensual de eliminados (últimos 6 meses CON
// actividad, mismo criterio de "no inventar meses vacíos" que
// resumen-financiero) — para la tarjeta de tendencia. Cruza TODOS los
// reportes, no uno seleccionado, a propósito: es la vista panorámica de
// auditoría, independiente de cuál reporte se esté leyendo en ese momento.
app.get(
  '/api/admin/reportes/estadisticas',
  adminApiLimiter,
  requiereFeature('reportesEliminadosHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador'),
  asyncHandler(async (req, res) => {
    const [[totales]] = await pool.query(
      `SELECT
         SUM(CASE WHEN accion = 'eliminado' THEN 1 ELSE 0 END) AS total_eliminados,
         SUM(CASE WHEN accion IS NULL THEN 1 ELSE 0 END) AS total_activos
       FROM reporte_items`
    );
    const [filasSerie] = await pool.query(
      `SELECT DATE_FORMAT(creado_en, '%Y-%m') AS mes, COUNT(*) AS total
         FROM reporte_items
        WHERE accion = 'eliminado' AND creado_en >= DATE_SUB(NOW(), INTERVAL 6 MONTH)
        GROUP BY DATE_FORMAT(creado_en, '%Y-%m')
        ORDER BY mes ASC`
    );

    res.json({
      total_eliminados: Number(totales.total_eliminados) || 0,
      total_activos: Number(totales.total_activos) || 0,
      eliminados_por_mes: filasSerie.map((f) => ({ mes: etiquetaMes(f.mes), total: Number(f.total) })),
    });
  })
);

// Arma el WHERE compartido por el ledger cruzado de eliminados
// (GET /reportes/eliminados y su exportación) — mismos filtros que ya
// soporta GET /reportes/:id/items, sin el reporte_id (cruza TODOS).
function filtrosLedgerEliminados(req) {
  const { tipo_registro: tipoRegistro, estatus, rfc, fecha_desde: fechaDesde, fecha_hasta: fechaHasta } = req.query;
  const estatusValidos = ['pendiente', 'en_curso', 'cancelado', 'listo'];
  let sql = "WHERE ri.accion = 'eliminado'";
  const params = [];
  if (tipoRegistro && ['ticket', 'orden_compra', 'gasto'].includes(tipoRegistro)) {
    sql += ' AND ri.tipo_registro = ?';
    params.push(tipoRegistro);
  }
  if (estatus && estatusValidos.includes(estatus)) {
    sql += ' AND ri.estatus_o_concepto = ?';
    params.push(estatus);
  }
  if (rfc) {
    sql += ' AND ri.rfc LIKE ?';
    params.push(`%${sanitizeText(rfc, 100)}%`);
  }
  if (fechaDesde) {
    sql += ' AND ri.fecha_registro >= ?';
    params.push(fechaDesde);
  }
  if (fechaHasta) {
    sql += ' AND ri.fecha_registro <= ?';
    params.push(fechaHasta);
  }
  return { sql, params };
}

// Ledger cruzado: TODOS los registros eliminados de TODOS los reportes en
// un solo lugar filtrable — a diferencia de GET /reportes/:id/items (que
// solo ve un reporte a la vez), esta es la vista panorámica de auditoría
// completa. Trae también de qué reporte viene cada uno ("Reporte de
// origen"), vía JOIN — información que no aporta nada dentro de un solo
// reporte (ya lo sabes, es el que abriste) pero es central aquí.
app.get(
  '/api/admin/reportes/eliminados',
  adminApiLimiter,
  requiereFeature('reportesEliminadosHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador'),
  asyncHandler(async (req, res) => {
    const { sql: where, params } = filtrosLedgerEliminados(req);
    const [items] = await pool.query(
      `SELECT ri.*, r.fecha_generacion AS reporte_fecha_generacion, r.tipo AS reporte_tipo
         FROM reporte_items ri
         JOIN reportes r ON r.id = ri.reporte_id
         ${where}
        ORDER BY ri.fecha_registro DESC`,
      params
    );
    res.json({ total: items.length, items });
  })
);

// Exportación del ledger cruzado — mismos filtros que GET .../eliminados,
// agrega la columna "Reporte de origen" (generarCSV/generarExcelBuffer
// la incluyen solo cuando se les pide explícitamente, para no alterar la
// exportación de un solo reporte, que no la necesita). Ruta con guión
// (no anidada bajo /reportes/:algo/exportar) a propósito, para no
// competir con la forma de GET /reportes/:id/exportar.
app.get(
  '/api/admin/reportes/eliminados-exportar',
  adminApiLimiter,
  requiereFeature('reportesEliminadosHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador'),
  asyncHandler(async (req, res) => {
    const formato = req.query.formato === 'excel' ? 'excel' : 'csv';
    const { sql: where, params } = filtrosLedgerEliminados(req);
    const [items] = await pool.query(
      `SELECT ri.*, r.fecha_generacion AS reporte_fecha_generacion, r.tipo AS reporte_tipo
         FROM reporte_items ri
         JOIN reportes r ON r.id = ri.reporte_id
         ${where}
        ORDER BY ri.fecha_registro DESC`,
      params
    );
    const configGlobalExport = await getConfiguracionGlobal();

    if (formato === 'excel') {
      const buffer = await generarExcelBuffer(items, configGlobalExport.zona_horaria, { incluirOrigen: true });
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', 'attachment; filename="eliminados-historico.xlsx"');
      res.send(buffer);
    } else {
      const csv = generarCSV(items, configGlobalExport.zona_horaria, { incluirOrigen: true });
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="eliminados-historico.csv"');
      res.send(csv);
    }
  })
);

// Historial de un identificador (folio de ticket o No. de venta) a
// través de TODOS los reportes donde apareció (idea D de auditoría) —
// útil para ver, por ejemplo, que un mismo ticket salió "activo" en un
// reporte de hace 2 semanas y "eliminado" en el de ayer.
app.get(
  '/api/admin/reportes/timeline/:tipoRegistro/:identificador',
  adminApiLimiter,
  requiereFeature('reportesEliminadosHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador'),
  asyncHandler(async (req, res) => {
    const { tipoRegistro, identificador } = req.params;
    if (!['ticket', 'orden_compra', 'gasto'].includes(tipoRegistro)) {
      return res.status(400).json({ error: 'Tipo de registro inválido.' });
    }
    const [entradas] = await pool.query(
      `SELECT ri.*, r.fecha_generacion AS reporte_fecha_generacion, r.tipo AS reporte_tipo
         FROM reporte_items ri
         JOIN reportes r ON r.id = ri.reporte_id
        WHERE ri.tipo_registro = ? AND ri.identificador = ?
        ORDER BY r.fecha_generacion ASC`,
      [tipoRegistro, identificador]
    );
    res.json({ tipoRegistro, identificador, entradas });
  })
);

// Elimina un reporte por completo — sus items en "reporte_items" se
// borran automáticamente por el ON DELETE CASCADE ya definido en la
// base de datos (ver db.js), así que basta con borrar la fila de
// "reportes". Es un borrado permanente (no hay papelera para reportes,
// a diferencia de constancias/tickets) — el Markdown ya se pudo haber
// descargado o enviado por correo antes de llegar aquí.
app.delete(
  '/api/admin/reportes/:id',
  adminApiLimiter,
  requiereFeature('reportesPorReporteHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const [resultado] = await pool.query('DELETE FROM reportes WHERE id = ?', [id]);
    if (resultado.affectedRows === 0) {
      return res.status(404).json({ error: 'Reporte no encontrado.' });
    }
    res.json({ eliminado: true });
  })
);

// Tickets en estatus "pendiente" que no pudieron notificarse
// automáticamente porque el administrador todavía no configuró el "correo
// de quien va a facturar" (dentro de la configuración SMTP). Como ese
// correo ahora es un solo valor global (no uno por RFC), la condición es
// simple: si está configurado, se asume que todos los tickets pendientes
// ya se notificaron (o se notificarán) ahí, y esta lista sale vacía. Se
// consulta en vivo (no es un aviso "ya visto/no visto"): en cuanto el
// administrador configura el correo, la lista se vacía sola la próxima
// vez que se consulte.
app.get(
  '/api/admin/tickets/pendientes-sin-contador',
  adminApiLimiter,
  requiereFacturacionActiva,
  requireAdminAuth,
  requireAdminArea('administrador', 'fiscal'),
  asyncHandler(async (req, res) => {
    const config = await getConfigSmtp();
    const correoContadorConfigurado = Boolean(config && config.correo_contador);
    // Se manda junto con la lista (en vez de que el frontend lo lea por
    // separado de GET /config/global) para que no haya una carrera entre
    // ambas peticiones al iniciar sesión — el checkbox "No volver a
    // mostrar" (solo super) necesita saber esto en el mismo instante en
    // que decide si pintar el popup.
    const configGlobal = await getConfiguracionGlobal();
    const permiteOcultar = configGlobal.notif_tickets_permite_ocultar !== false;

    if (correoContadorConfigurado) {
      return res.json({ total: 0, tickets: [], permiteOcultar });
    }

    const [tickets] = await pool.query(
      `SELECT id, folio, rfc, creado_en FROM tickets
       WHERE estatus = 'pendiente' AND eliminado_en IS NULL
       ORDER BY creado_en DESC`
    );
    res.json({ total: tickets.length, tickets, permiteOcultar });
  })
);

// Lista todos los tickets de todos los usuarios, opcionalmente filtrados
// por estatus (?estatus=pendiente|en_curso|cancelado|listo), por quién
// hizo el último cambio (?actualizado_por=usuario) y por papelera
// (?papelera=true muestra los eliminados lógicamente; por defecto solo
// los activos). Los tres filtros se pueden combinar entre sí.
app.get(
  '/api/admin/tickets',
  adminApiLimiter,
  requiereFacturacionActiva,
  requireAdminAuth,
  requireAdminArea('fiscal', 'administrador'),
  asyncHandler(async (req, res) => {
    const estatus = sanitizeText(req.query.estatus, 20);
    const estatusValidos = ['pendiente', 'en_curso', 'cancelado', 'listo'];
    const actualizadoPor = sanitizeText(req.query.actualizado_por, 100);
    const verPapelera = req.query.papelera === 'true';

    let sql = `SELECT t.id, t.folio, t.rfc, t.uso_cfdi, t.tipo_pago, t.tipo_pago_otro, t.comentarios,
                      t.imagen_nombre_original, t.estatus, t.factura_nombre_original, t.notas_admin,
                      t.monto_factura, t.monto_factura_origen,
                      t.actualizado_por, t.eliminado_en, t.creado_en, t.actualizado_en,
                      oc.numero_compra AS orden_numero_compra,
                      oc.fecha_compra AS orden_fecha_compra,
                      oc.total AS orden_total
               FROM tickets t
               LEFT JOIN ordenes_compra oc ON t.orden_compra_id = oc.id AND oc.eliminado_en IS NULL
               WHERE ${verPapelera ? 't.eliminado_en IS NOT NULL' : 't.eliminado_en IS NULL'}`;
    const params = [];
    if (estatus && estatusValidos.includes(estatus)) {
      sql += ' AND t.estatus = ?';
      params.push(estatus);
    }
    if (actualizadoPor) {
      sql += ' AND t.actualizado_por = ?';
      params.push(actualizadoPor);
    }
    sql += ' ORDER BY t.creado_en DESC';

    const [ticketsCrudos] = await pool.query(sql, params);

    // Se le da formato a la fecha/hora de la orden vinculada (si tiene
    // una) con la MISMA zona horaria configurada actualmente — mismo
    // criterio que ya usa el listado de "Órdenes de compra" y el correo
    // de confirmación — para que el administrador vea EXACTAMENTE la
    // misma fecha/hora que el cliente capturó al subir el ticket, y
    // pueda compararla contra la foto del ticket.
    const configGlobalTickets = await getConfiguracionGlobal();
    const tickets = ticketsCrudos.map((t) => {
      const { orden_fecha_compra: ordenFechaCompra, ...resto } = t;
      if (!ordenFechaCompra) {
        return { ...resto, orden_fecha_compra_formateada: null };
      }
      return {
        ...resto,
        orden_fecha_compra_formateada: formatearFechaHoraMexico(
          new Date(`${String(ordenFechaCompra).replace(' ', 'T')}Z`),
          configGlobalTickets.zona_horaria
        ),
      };
    });

    res.json({ total: tickets.length, tickets });
  })
);

// Reportes → "Estado de tickets" (punto 360): el resumen de tickets que
// antes vivía en "Inicio" (KPIs/dona/recientes) — ruta DEDICADA en vez de
// reutilizar GET /api/admin/tickets directamente, a propósito: esa otra
// ruta también sirve la vista "Tickets" y solo exige facturacionHabilitada
// — si se le agregara también requiereFeature('reportesEstadoTicketsHabilitado')
// ahí, apagar esta pestaña de Reportes rompería la vista Tickets completa
// (mismo acoplamiento que ya tiene, sin querer, /api/admin/reportes/corte
// con el botón "Corte del día" de Ventas). Mismo criterio de datos que
// Tickets (todos los activos, sin filtro), el cliente calcula el resumen.
app.get(
  '/api/admin/reportes/estado-tickets',
  adminApiLimiter,
  requiereFacturacionActiva,
  requiereFeature('reportesEstadoTicketsHabilitado'),
  requireAdminAuth,
  requireAdminArea('fiscal', 'administrador'),
  asyncHandler(async (req, res) => {
    const [ticketsCrudos] = await pool.query(
      `SELECT t.id, t.folio, t.rfc, t.estatus, t.creado_en
         FROM tickets t
        WHERE t.eliminado_en IS NULL
        ORDER BY t.creado_en DESC`
    );
    res.json({ total: ticketsCrudos.length, tickets: ticketsCrudos });
  })
);

// Lista los usuarios distintos que han quedado registrados en
// "actualizado_por" (tickets activos, sin importar su estatus) — para
// llenar el filtro "Usuario" del panel con opciones que de verdad
// existen, en vez de mostrar cuentas que nunca han tocado un ticket, o
// dejar fuera a alguien que sí lo hizo pero cuya cuenta ya se borró
// después.
app.get(
  '/api/admin/tickets/usuarios-actualizado-por',
  adminApiLimiter,
  requiereFacturacionActiva,
  requireAdminAuth,
  requireAdminArea('administrador', 'fiscal'),
  asyncHandler(async (req, res) => {
    const [filas] = await pool.query(
      `SELECT DISTINCT actualizado_por FROM tickets
       WHERE actualizado_por IS NOT NULL AND eliminado_en IS NULL
       ORDER BY actualizado_por ASC`
    );
    res.json({ usuarios: filas.map((f) => f.actualizado_por) });
  })
);

// Cambia el estatus de un ticket (y opcionalmente agrega notas internas).
// Para marcarlo "listo" normalmente se usa el endpoint de subir factura
// (abajo), que ya lo marca como listo automáticamente; este endpoint sirve
// para mover a "en_curso" o "cancelado", o para agregar/editar notas.
app.put(
  '/api/admin/tickets/:id/estatus',
  adminApiLimiter,
  requiereFacturacionActiva,
  requireAdminAuth,
  requireAdminArea('fiscal'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ error: 'Identificador inválido.' });
    }

    const body = req.body || {};
    const estatus = sanitizeText(body.estatus, 20);
    const estatusValidos = ['pendiente', 'en_curso', 'cancelado', 'listo'];
    if (!estatusValidos.includes(estatus)) {
      return res.status(400).json({ error: 'Estatus inválido.' });
    }
    if (estatus === 'listo') {
      return res.status(400).json({
        error: 'Para marcar un ticket como "listo", sube la factura correspondiente (eso lo marca automáticamente).',
      });
    }

    const notasAdmin = sanitizeText(body.notas_admin, 1000);

    // Se guarda SIEMPRE el usuario de la sesión que hizo el cambio
    // (req.adminUser ya lo pone requireAdminAuth, sin importar por cuál
    // de los tres mecanismos de autenticación haya entrado — ADMIN_USERS,
    // la cuenta de respaldo "admin", o una cuenta administrador/fiscal
    // creada desde el panel) — así se sabe quién tiene asignado cada
    // ticket, sin depender de que el propio administrador lo anote a mano
    // en las notas.
    const [resultado] = await pool.query(
      'UPDATE tickets SET estatus = ?, notas_admin = ?, actualizado_por = ?, actualizado_en = ? WHERE id = ?',
      [estatus, notasAdmin || null, req.adminUser, new Date(), id]
    );
    if (resultado.affectedRows === 0) {
      return res.status(404).json({ error: 'Ticket no encontrado.' });
    }
    res.json({ ok: true, mensaje: 'Estatus actualizado.' });
  })
);

// Borrado lógico: manda el ticket a la papelera (no toca los archivos en
// disco ni la fila en la base de datos). Se puede restaurar después. No
// afecta tickets que ya estaban eliminados.
app.delete(
  '/api/admin/tickets/:id',
  adminApiLimiter,
  requiereFacturacionActiva,
  requireAdminAuth,
  requireAdminArea('fiscal'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ error: 'Identificador inválido.' });
    }

    const [resultado] = await pool.query(
      'UPDATE tickets SET eliminado_en = ? WHERE id = ? AND eliminado_en IS NULL',
      [new Date(), id]
    );
    if (resultado.affectedRows === 0) {
      return res.status(404).json({ error: 'Ticket no encontrado o ya estaba eliminado.' });
    }
    res.json({ ok: true, mensaje: 'Ticket movido a la papelera.' });
  })
);

// Restaura un ticket que estaba en la papelera (deshace el borrado lógico).
app.post(
  '/api/admin/tickets/:id/restaurar',
  adminApiLimiter,
  requiereFacturacionActiva,
  requireAdminAuth,
  requireAdminArea('fiscal'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ error: 'Identificador inválido.' });
    }

    const [resultado] = await pool.query(
      'UPDATE tickets SET eliminado_en = NULL WHERE id = ? AND eliminado_en IS NOT NULL',
      [id]
    );
    if (resultado.affectedRows === 0) {
      return res.status(404).json({ error: 'Ticket no encontrado en la papelera.' });
    }
    res.json({ ok: true, mensaje: 'Ticket restaurado.' });
  })
);

// Borrado físico: elimina la imagen del ticket y la factura (si existe)
// del disco, y la fila de la base de datos, de forma permanente. No se
// puede deshacer. Se espera que el ticket ya esté en la papelera (el
// frontend solo expone este botón ahí), pero el backend no lo exige para
// no bloquear una limpieza manual directa.
app.delete(
  '/api/admin/tickets/:id/permanente',
  adminApiLimiter,
  requiereFacturacionActiva,
  requireAdminAuth,
  requireAdminArea('fiscal'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ error: 'Identificador inválido.' });
    }

    const [filas] = await pool.query('SELECT * FROM tickets WHERE id = ?', [id]);
    const ticket = filas[0];
    if (!ticket) {
      return res.status(404).json({ error: 'Ticket no encontrado.' });
    }

    const prefijoTicket = storage.prefijoTenant(req);
    try {
      await storage.eliminarArchivo(prefijoTicket, 'tickets', ticket.imagen_nombre_guardado);
    } catch (e) {
      console.error('No se pudo borrar la imagen del ticket en el almacenamiento:', e);
      // Continua de todas formas para no dejar un ticket huerfano
      // imposible de borrar solo porque el archivo ya no esta accesible.
    }
    if (ticket.factura_nombre_guardado) {
      try {
        await storage.eliminarArchivo(prefijoTicket, 'facturas', ticket.factura_nombre_guardado);
      } catch (e) {
        console.error('No se pudo borrar la factura del ticket en el almacenamiento:', e);
      }
    }

    await pool.query('DELETE FROM tickets WHERE id = ?', [id]);
    res.json({ ok: true, mensaje: 'Ticket y sus archivos eliminados permanentemente.' });
  })
);

// Sube el archivo de la factura ya generada para un ticket, y lo marca
// como "listo" automáticamente.
app.post(
  '/api/admin/tickets/:id/factura',
  adminApiLimiter,
  requiereFacturacionActiva,
  requireAdminAuth,
  requireAdminArea('fiscal'),
  (req, res) => {
  subirConTenant(uploadFactura, 'factura', req, res, async (err) => {
    if (err) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(413).json({
          error: `El archivo excede el tamaño máximo permitido de ${MAX_FILE_SIZE_MB} MB.`,
        });
      }
      if (err.message === 'TIPO_NO_PERMITIDO') {
        return res.status(400).json({
          error: 'Solo se acepta un archivo ZIP (con el PDF y el XML de la factura dentro, comprimidos juntos).',
        });
      }
      console.error('Error al subir la factura:', err);
      return res.status(400).json({ error: 'No se pudo procesar el archivo.' });
    }

    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id)) {
        return res.status(400).json({ error: 'Identificador inválido.' });
      }
      if (!req.file) {
        return res.status(400).json({ error: 'Debes adjuntar el archivo ZIP de la factura.' });
      }

      // Verifica el contenido real del archivo (firma binaria), no solo la
      // extensión/MIME que haya declarado el navegador — mismo patrón que
      // ya se usa para la constancia (PDF) y los tickets (imagen). Un
      // archivo renombrado a ".zip" pero que en realidad es otra cosa se
      // rechaza aquí, aunque haya pasado el filtro inicial del multer.
      if (!esZipValido(req.file.buffer)) {
        return res.status(400).json({
          error: 'El contenido del archivo no coincide con un ZIP válido.',
        });
      }

      // Un CFDI real siempre trae el PDF y el XML de la factura juntos —
      // se confirma que el ZIP realmente contenga al menos un archivo de
      // cada uno adentro (leyendo su directorio central, sin descomprimir
      // nada), no solo que el contenedor en sí sea un ZIP válido.
      const contenidoZip = zipContienePdfYXml(req.file.buffer);
      if (!contenidoZip.valido) {
        let detalle;
        if (!contenidoZip.tienePdf && !contenidoZip.tieneXml) {
          detalle = 'no se encontró ningún PDF ni XML dentro del ZIP.';
        } else if (!contenidoZip.tienePdf) {
          detalle = 'no se encontró ningún archivo PDF dentro del ZIP.';
        } else {
          detalle = 'no se encontró ningún archivo XML dentro del ZIP.';
        }
        return res.status(400).json({
          error: `El ZIP debe contener tanto el PDF como el XML de la factura — ${detalle}`,
        });
      }

      const [filas] = await pool.query('SELECT * FROM tickets WHERE id = ?', [id]);
      const ticket = filas[0];
      if (!ticket) {
        return res.status(404).json({ error: 'Ticket no encontrado.' });
      }

      req.file.originalname = Buffer.from(req.file.originalname, 'latin1').toString('utf8');

      // Monto de la factura: negocios "solo facturas" (Ventas apagado, sin
      // inventario/servicios) no tienen ninguna venta contra la cual
      // verificar el ticket — no hay otro lugar que registre cuánto costó.
      // Se intenta leer el Total real del CFDI (XML dentro del ZIP, ver
      // extraerTotalFacturaDeZip); si no se pudo leer, se exige captura
      // manual — el monto NUNCA queda vacío. Un valor leído del XML nunca
      // se deja pisar por uno manual (es un CFDI ya timbrado, no es
      // "corregible" a mano).
      const totalExtraido = extraerTotalFacturaDeZip(req.file.buffer);
      let montoFactura;
      let montoFacturaOrigen;
      if (totalExtraido !== null) {
        montoFactura = totalExtraido;
        montoFacturaOrigen = 'xml';
      } else {
        const montoManual = Number(req.body.montoFacturaManual);
        if (!req.body.montoFacturaManual || !Number.isFinite(montoManual) || montoManual <= 0) {
          return res.status(400).json({
            error: 'No se pudo leer el monto de la factura desde el XML. Captúralo manualmente para continuar.',
            codigo: 'FACTURA_MONTO_REQUERIDO',
          });
        }
        montoFactura = Math.round(montoManual * 100) / 100;
        montoFacturaOrigen = 'manual';
      }

      const prefijoFactura = storage.prefijoTenant(req);

      // Borra la factura anterior si se esta reemplazando. DeleteObject es
      // idempotente, no hace falta comprobar existencia primero.
      if (ticket.factura_nombre_guardado) {
        await storage.eliminarArchivo(prefijoFactura, 'facturas', ticket.factura_nombre_guardado);
      }

      // Extensión y MIME fijos (".zip" / "application/zip") ya que el
      // contenido se verificó arriba con esZipValido — no se confía en la
      // extensión del nombre de archivo original ni en el mimetype que
      // haya declarado el navegador para decidir cómo se guarda.
      const storedFilename = `${crypto.randomUUID()}.zip`;
      await storage.guardarArchivo(prefijoFactura, 'facturas', storedFilename, req.file.buffer, 'application/zip');

      await pool.query(
        `UPDATE tickets SET estatus = 'listo', factura_nombre_original = ?,
           factura_nombre_guardado = ?, factura_mime = ?, monto_factura = ?,
           monto_factura_origen = ?, actualizado_por = ?, actualizado_en = ?
         WHERE id = ?`,
        [req.file.originalname.slice(0, 255), storedFilename, 'application/zip', montoFactura,
          montoFacturaOrigen, req.adminUser, new Date(), id]
      );

      // Bug real corregido (2026-09-02): "facturado" se leía en vivo del
      // ticket — en cuanto la retención lo borra, la venta perdía su
      // factura para siempre. `facturado_en` es el hecho histórico
      // PERMANENTE, se fija aquí UNA SOLA VEZ (COALESCE no lo pisa si ya
      // tenía fecha de una factura anterior reemplazada).
      if (ticket.orden_compra_id) {
        await pool.query(
          'UPDATE ordenes_compra SET facturado_en = COALESCE(facturado_en, ?) WHERE id = ?',
          [new Date(), ticket.orden_compra_id]
        );
      }

      // Notifica al cliente (correo de "recibir facturas" asociado al RFC
      // del ticket, ver registros.email) que su factura ya está lista.
      // Igual que con la notificación al contador: no se espera (await)
      // ni se deja que una falla aquí afecte la respuesta al
      // administrador — la factura ya se guardó correctamente.
      const urlPortalFactura = detectarUrlPortal(req);
      (async () => {
        const configGlobalFactura = await getConfiguracionGlobal();
        await notificarFacturaListaAlCliente(
          ticket.rfc,
          ticket.folio,
          marcaDelTenant(req),
          urlPortalFactura,
          logoUrlDelTenant(req, urlPortalFactura, configGlobalFactura),
          coloresCorreoTenant(req)
        );
      })().catch((err) => {
        console.error('No se pudo notificar la factura lista al cliente:', err.message);
      });

      res.json({
        ok: true,
        mensaje: 'Factura cargada. El ticket se marcó como "listo".',
        monto_factura: montoFactura,
        monto_factura_origen: montoFacturaOrigen,
      });
    } catch (innerErr) {
      console.error('Error al guardar la factura:', innerErr);
      res.status(500).json({ error: 'Ocurrió un error interno. Intenta de nuevo.' });
    }
  });
});

// Envía la notificación de "factura lista" al correo del cliente asociado
// al RFC del ticket (registros.email — el mismo correo que ya se usa para
// "recibir facturas" en el formulario de constancia). Si no hay un
// registro activo con ese RFC (el cliente aún no ha subido su constancia),
// simplemente no manda nada.
// Asunto fijo (no configurable) del correo de "factura lista" al cliente —
// a diferencia del cuerpo, que sí se puede personalizar desde el panel.
const ASUNTO_FACTURA_LISTA = 'Factura lista — Folio {folio}';

async function notificarFacturaListaAlCliente(rfc, folio, marca, urlPortal, logoUrl, colores) {
  const [filas] = await pool.query(
    'SELECT email FROM registros WHERE rfc = ? AND eliminado_en IS NULL LIMIT 1',
    [rfc]
  );
  const correoCliente = filas[0] && filas[0].email;
  if (!correoCliente) return;

  // El cuerpo es configurable desde el panel de administración (tarjeta de
  // correo SMTP), con variables {folio} y {rfc} que se sustituyen aquí por
  // su valor real. Si el administrador nunca lo personalizó, se usa el
  // valor por defecto de esa misma configuración (ver DEFAULTS_SMTP en
  // backend/utils/email.js). El asunto siempre es el mensaje fijo de
  // arriba — no es configurable.
  const config = await getConfigSmtp();
  const marcaCorreo = marca || MARCA_DEFECTO;
  const variables = { folio, rfc, marca: marcaCorreo };
  const asunto = aplicarPlantilla(ASUNTO_FACTURA_LISTA, variables);
  const cuerpoPersonalizado = aplicarPlantilla((config && config.cuerpo_cliente) || DEFAULTS_SMTP.cuerpo_cliente, variables);

  // Homologado al diseño del ticket de venta (auditoría de correos de
  // salida): el marco (logo, franja, botón) se comparte con los demás
  // correos, pero el texto del admin (`cuerpo_cliente`) se envuelve TAL
  // CUAL — cada línea que capturó se muestra como su propio párrafo,
  // nunca se reescribe. El botón hacia el portal es nuevo (antes este
  // correo no tenía ningún enlace).
  const enlacePortal = urlPortal ? `${urlPortal}/login` : '';
  const { html, texto, adjuntos } = construirCorreoBase({
    marca: marcaCorreo,
    logoUrl,
    colorPrimario: colores && colores.primario,
    colorAccent: colores && colores.acento,
    eyebrow: 'Gestión de facturas',
    titulo: 'Factura lista',
    parrafos: formatearParrafosCuerpo(cuerpoPersonalizado),
    cta: enlacePortal ? { href: enlacePortal, texto: 'Entrar al Portal' } : null,
  });

  await enviarCorreo({
    destinatario: correoCliente,
    asunto,
    cuerpo: texto,
    html,
    adjuntos,
  });
}

// Ve la imagen original de un ticket (protegido, para revisarlo antes de facturar).
app.get(
  '/api/admin/tickets/:id/imagen',
  adminApiLimiter,
  requiereFacturacionActiva,
  requireAdminAuth,
  requireAdminArea('administrador', 'fiscal'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ error: 'Identificador inválido.' });
    }

    const [filas] = await pool.query('SELECT * FROM tickets WHERE id = ?', [id]);
    const ticket = filas[0];
    if (!ticket) {
      return res.status(404).json({ error: 'Ticket no encontrado.' });
    }

    const prefijoImagen = storage.prefijoTenant(req);
    if (!(await storage.existeArchivo(prefijoImagen, 'tickets', ticket.imagen_nombre_guardado))) {
      return res.status(404).json({ error: 'La imagen ya no existe en el servidor.' });
    }

    res.setHeader('Content-Type', ticket.imagen_mime);
    res.setHeader('Content-Disposition', 'inline');
    await storage.enviarArchivoARespuesta(prefijoImagen, 'tickets', ticket.imagen_nombre_guardado, res);
  })
);

// Descarga/muestra la foto de la cédula profesional capturada al vender
// un medicamento con receta — Arquitectura A, modo "farmacia". Mismo
// patrón que la imagen de ticket de arriba; solo administrador/fiscal
// consultan ventas, así que se reusa el mismo gate.
app.get(
  '/api/admin/ordenes-compra/:id/cedula-foto',
  requireAdminAuth,
  requireAdminArea('administrador', 'fiscal'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ error: 'Identificador inválido.' });
    }

    const [filas] = await pool.query('SELECT cedula_profesional_foto_key, cedula_profesional_foto_mime FROM ordenes_compra WHERE id = ?', [id]);
    const orden = filas[0];
    if (!orden || !orden.cedula_profesional_foto_key) {
      return res.status(404).json({ error: 'Esta venta no tiene foto de cédula profesional.' });
    }

    const prefijoCedula = storage.prefijoTenant(req);
    if (!(await storage.existeArchivo(prefijoCedula, 'cedulas-profesionales', orden.cedula_profesional_foto_key))) {
      return res.status(404).json({ error: 'La foto ya no existe en el servidor.' });
    }

    res.setHeader('Content-Type', orden.cedula_profesional_foto_mime || 'application/octet-stream');
    res.setHeader('Content-Disposition', 'inline');
    await storage.enviarArchivoARespuesta(prefijoCedula, 'cedulas-profesionales', orden.cedula_profesional_foto_key, res);
  })
);

// Descarga la factura (el ZIP con PDF+XML) ya subida a un ticket — para
// que el administrador pueda verificarla, o simplemente volver a
// descargarla, sin depender de tenerla todavía en su propia computadora.
app.get(
  '/api/admin/tickets/:id/factura',
  adminApiLimiter,
  requiereFacturacionActiva,
  requireAdminAuth,
  requireAdminArea('administrador', 'fiscal'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ error: 'Identificador inválido.' });
    }

    const [filas] = await pool.query('SELECT * FROM tickets WHERE id = ?', [id]);
    const ticket = filas[0];
    if (!ticket) {
      return res.status(404).json({ error: 'Ticket no encontrado.' });
    }
    if (!ticket.factura_nombre_guardado) {
      return res.status(409).json({ error: 'Este ticket todavía no tiene una factura subida.' });
    }

    const prefijoFacturaGet = storage.prefijoTenant(req);
    if (!(await storage.existeArchivo(prefijoFacturaGet, 'facturas', ticket.factura_nombre_guardado))) {
      return res.status(404).json({ error: 'El archivo de la factura ya no existe en el servidor.' });
    }

    res.setHeader('Content-Type', ticket.factura_mime || 'application/octet-stream');
    const originalName = ticket.factura_nombre_original || `factura-${ticket.folio}.zip`;
    const asciiFallback = originalName.replace(/[^\x20-\x7E]/g, '_').replace(/"/g, "'");
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${asciiFallback}"; filename*=UTF-8''${encodeURIComponent(originalName)}`
    );
    await storage.enviarArchivoARespuesta(prefijoFacturaGet, 'facturas', ticket.factura_nombre_guardado, res);
  })
);

// ---------- Órdenes de compra ----------

// Lista cualquier cliente con cuenta en el portal (perfil 'cliente' en
// `usuarios`), para el desplegable de "correo electrónico" del formulario
// de orden de compra — decisión del usuario, punto 377: antes solo listaba
// correos con constancia de situación fiscal ya subida (tabla `registros`),
// lo que dejaba el desplegable vacío para cualquier cliente que ya tuviera
// cuenta pero no hubiera subido su CSF todavía. El RFC/nombre de solo
// lectura que ve el admin siguen viniendo de `registros` cuando existe
// (dato validado contra la CSF real); si el cliente aún no la sube, se cae
// al nombre que el propio cliente capturó en "Mi cuenta" y el RFC queda en
// blanco — eso no bloquea registrar la venta, solo informa de menos.
// `telefono` (punto en curso): reusado tal cual por el buscador de
// cliente de "Nuevo pedido" (nombre/correo/teléfono, caída a texto
// manual si no hay match) — mismo criterio de "una sola fuente real de
// clientes" que ya aplicaba a Ventas, nunca un segundo endpoint.
app.get(
  '/api/admin/correos-registrados',
  adminApiLimiter,
  requireAdminAuth,
  requireAdminArea('administrador', 'ventas'),
  asyncHandler(async (req, res) => {
    // Punto en curso: antes solo clientes con cuenta de portal (`usuarios`)
    // — ahora también entran los capturados nada más al pagar, sin cuenta
    // (ver contactosConocidos.js). Un contacto capturado nunca trae
    // `rfc`/`regimen_fiscal` (nadie subió su CSF) y su `id` ya no es un
    // correo sino el `contact_key` del util — el buscador del frontend
    // filtra client-side sobre este arreglo completo, igual que antes.
    const [filas] = await pool.query(sqlContactosParaBuscador());
    const contactos = filas.map((f) => ({
      id: f.id,
      email: f.email,
      telefono: f.telefono,
      rfc: f.rfc,
      regimen_fiscal: f.regimen_fiscal,
      nombre: f.nombre_mostrar,
      portal: Boolean(f.portal),
    }));
    res.json({ correos: contactos });
  })
);

// Punto 342: genera y persiste un folio de conciliación de transferencia
// EN CUANTO el cajero hace clic en "Transferencia" en el modal "Registrar
// venta" — antes de que la venta exista. Se guarda siempre (incluso si la
// venta nunca se termina de registrar), porque sirve para conciliar
// contra el estado de cuenta bancario, no solo contra ventas completadas.
// Mismo patrón que generarFolio/generarNumeroCompra: INSERT con 'TEMP',
// se lee insertId, se arma el folio real, UPDATE.
app.post(
  '/api/admin/folios-conciliacion',
  adminApiLimiter,
  requiereFeature('ventasHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador', 'ventas'),
  asyncHandler(async (req, res) => {
    const config = await getConfiguracionGlobal();
    const ahora = new Date();
    const creadoPor = resolverCreadoPorVenta(req);
    const [resultado] = await pool.query(
      'INSERT INTO folios_conciliacion (folio, orden_compra_id, creado_por, creado_en) VALUES (?, ?, ?, ?)',
      [folioTemporalUnico(), null, creadoPor, ahora]
    );
    const folio = generarFolioConciliacion(config.folio_conciliacion_prefijo, resultado.insertId);
    await pool.query('UPDATE folios_conciliacion SET folio = ? WHERE id = ?', [folio, resultado.insertId]);
    res.status(201).json({ folio });
  })
);

// Crea una orden de compra. La fecha se auto-genera (no la manda el
// cliente) usando la zona horaria configurada en "Configuraciones
// globales"; el IVA también se toma de esa configuración — se guarda una
// "foto" del porcentaje vigente en ese momento, para que un cambio futuro
// del IVA global no altere el total de órdenes ya creadas.
app.post(
  '/api/admin/ordenes-compra',
  adminApiLimiter,
  requiereFeature('ventasHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador', 'ventas'),
  asyncHandler(async (req, res) => {
    const body = req.body || {};

    const concepto = sanitizeText(body.concepto, 255);
    if (!concepto) {
      return res.status(400).json({ error: 'El concepto de venta o servicio es obligatorio.' });
    }

    const cantidad = Number(body.cantidad);
    if (!Number.isFinite(cantidad) || cantidad <= 0) {
      return res.status(400).json({ error: 'La cantidad debe ser un número mayor a cero.' });
    }

    // Punto 227: descuento opcional por porcentaje, sobre el subtotal
    // ANTES del IVA. `descuentoPorcentaje`/`descuentoMonto` se guardan
    // tal cual solo para reconstruir la línea "Descuento" en
    // ticket/correo/detalle; el subtotal ya neto (`cantidadNeta`) es el
    // que alimenta `total` — mismo invariante `total = cantidad*(1+iva%)`
    // de siempre, así que Resumen financiero/Cuentas por
    // cobrar/facturación no necesitan tocarse.
    let descuentoPorcentaje = null;
    let descuentoMonto = null;
    let cantidadNeta = cantidad;
    if (body.descuento_porcentaje !== undefined && body.descuento_porcentaje !== null && body.descuento_porcentaje !== '') {
      const pct = Number(body.descuento_porcentaje);
      // Estrictamente menor a 100: un descuento del 100% dejaría el
      // subtotal neto en $0, violando el CHECK real de MySQL
      // `chk_ordenes_compra_cantidad (cantidad > 0)` que ya protege
      // cualquier venta (con o sin descuento) — encontrado validando
      // contra MySQL real, ningún mock lo hubiera detectado.
      if (!Number.isFinite(pct) || pct <= 0 || pct >= 100) {
        return res.status(400).json({ error: 'El descuento debe ser un porcentaje mayor a 0 y menor a 100.' });
      }
      descuentoPorcentaje = pct;
      descuentoMonto = Math.round(cantidad * (pct / 100) * 100) / 100;
      cantidadNeta = Math.round((cantidad - descuentoMonto) * 100) / 100;
    }

    // D8 (Inventarios, §22): producto opcional — SOLO se procesa si el
    // módulo está activo para este tenant; si está inactivo, cualquier
    // producto_id/productos_inventario que lleguen en el body se ignoran
    // por completo y la venta se registra manual como siempre (nunca un
    // error 403 aquí, esta ruta no está gateada por requireInventarioActivo
    // a propósito — Ventas debe seguir funcionando sin Inventarios).
    //
    // Segmento A ("Ventas con inventario activo v2"): admite el campo
    // NUEVO `productos_inventario` (array, varias líneas) además del
    // campo legacy `producto_id`/`producto_cantidad` (una sola línea). Si
    // llega el array, manda sobre los campos legacy — se mantienen intactos
    // sin tocar para no romper datos/integraciones existentes de una sola
    // línea (ver `ordenes_compra.producto_id`/`producto_cantidad`, ya no
    // se vuelven a escribir cuando se usa el array).
    let productoId = null;
    let productoCantidad = null;
    let productoSeleccionado = null;
    let lineasInventario = []; // [{ productoId, cantidad, producto }]
    const sePidioArrayInventario =
      Array.isArray(body.productos_inventario) && body.productos_inventario.length > 0;
    // Esta ruta no lleva requiereFeature('inventariosHabilitado') (Ventas
    // debe funcionar sin Inventarios) — a diferencia del resto de rutas de
    // inventario, aquí sí hace falta calcular el flag del plan a mano antes
    // de preguntar el default de inventarioActivo().
    const planIncluyeInventarios = !req.tenant || req.tenant.inventariosHabilitado !== false;

    if (sePidioArrayInventario) {
      const inventarioEstaActivo = await inventarioActivo({ planIncluyeInventarios });
      if (inventarioEstaActivo) {
        if (body.productos_inventario.length > 50) {
          return res.status(400).json({ error: 'Demasiadas líneas de inventario en una sola venta.' });
        }
        const idsVistos = new Set();
        for (const linea of body.productos_inventario) {
          const idCandidato = Number(linea && linea.producto_id);
          if (!Number.isInteger(idCandidato)) {
            return res.status(400).json({ error: 'Uno de los productos de inventario es inválido.' });
          }
          if (idsVistos.has(idCandidato)) {
            return res.status(400).json({ error: 'El mismo producto aparece en más de una línea; súmalas en una sola.' });
          }
          idsVistos.add(idCandidato);
          const unidades = Number(linea && linea.cantidad);
          if (!Number.isFinite(unidades) || unidades <= 0) {
            return res.status(400).json({ error: 'Indica cuántas unidades se vendieron de cada producto de inventario.' });
          }
          // eslint-disable-next-line no-await-in-loop
          const producto = await obtenerProductoPorId(idCandidato);
          if (!producto) {
            return res.status(400).json({ error: 'INV_PRODUCTO_NO_ENCONTRADO', mensaje: 'Uno de los productos seleccionados ya no existe.' });
          }
          lineasInventario.push({ productoId: producto.id, cantidad: unidades, producto });
        }
      }
      // Si el módulo está inactivo, se ignora igual que el path legacy de
      // abajo: la venta se registra manual, `lineasInventario` se queda vacío.
    } else if (body.producto_id !== undefined && body.producto_id !== null && body.producto_id !== '') {
      // El chequeo de body.producto_id va PRIMERO, antes de tocar la BD:
      // la inmensa mayoría de ventas no llevan producto (D8 es opt-in por
      // tenant), así que inventarioActivo() —una consulta más— solo se
      // paga cuando de verdad hace falta decidir algo.
      const inventarioEstaActivo = await inventarioActivo({ planIncluyeInventarios });
      if (inventarioEstaActivo) {
        const idCandidato = Number(body.producto_id);
        if (!Number.isInteger(idCandidato)) {
          return res.status(400).json({ error: 'Producto inválido.' });
        }
        productoSeleccionado = await obtenerProductoPorId(idCandidato);
        if (!productoSeleccionado) {
          return res.status(400).json({ error: 'INV_PRODUCTO_NO_ENCONTRADO', mensaje: 'El producto seleccionado no existe.' });
        }
        const unidades = Number(body.producto_cantidad);
        if (!Number.isFinite(unidades) || unidades <= 0) {
          return res.status(400).json({ error: 'Indica cuántas unidades de este producto se vendieron.' });
        }
        productoId = productoSeleccionado.id;
        productoCantidad = unidades;
      }
    }

    // Arquitectura A, modo "farmacia" (punto en curso): si ALGÚN producto
    // de esta venta tiene requiere_receta=1, exigir la cédula profesional
    // del médico que prescribió — UNA vez por venta (no por línea), texto
    // o foto, cualquiera de los dos basta. Solo aplica a modo_venta
    // 'farmacia'; el resto de giros ignora estos 2 campos aunque lleguen
    // en el body.
    let cedulaProfesionalTexto = null;
    let cedulaProfesionalFotoBuffer = null;
    let cedulaProfesionalFotoMime = null;
    if (req.tenant && req.tenant.modoVenta === 'farmacia') {
      const algunoRequiereReceta =
        lineasInventario.some((l) => l.producto && Number(l.producto.requiere_receta) === 1) ||
        (productoSeleccionado && Number(productoSeleccionado.requiere_receta) === 1);
      if (algunoRequiereReceta) {
        const textoCandidato = typeof body.cedula_profesional_texto === 'string' ? body.cedula_profesional_texto.trim() : '';
        const fotoBase64 = typeof body.cedula_profesional_foto_base64 === 'string' ? body.cedula_profesional_foto_base64 : '';
        if (!textoCandidato && !fotoBase64) {
          return res.status(400).json({
            error: 'CEDULA_PROFESIONAL_REQUERIDA',
            mensaje: 'Esta venta incluye un medicamento con receta — captura la cédula profesional (texto o foto) antes de registrar la venta.',
          });
        }
        if (textoCandidato) {
          if (textoCandidato.length > 50) {
            return res.status(400).json({ error: 'La cédula profesional no puede exceder 50 caracteres.' });
          }
          cedulaProfesionalTexto = textoCandidato;
        }
        if (fotoBase64) {
          let buffer;
          try {
            buffer = Buffer.from(fotoBase64, 'base64');
          } catch (err) {
            return res.status(400).json({ error: 'La foto de la cédula profesional no es un base64 válido.' });
          }
          if (buffer.length === 0) {
            return res.status(400).json({ error: 'La foto de la cédula profesional está vacía.' });
          }
          const imagenMaxMbCedula = await obtenerImagenMaxMbCacheado();
          if (buffer.length > imagenMaxMbCedula * 1024 * 1024) {
            return res.status(413).json({ error: `La foto de la cédula profesional excede el tamaño máximo permitido de ${imagenMaxMbCedula} MB.` });
          }
          const mimeRealCedula = detectRealImageMimeType(buffer);
          if (!mimeRealCedula) {
            return res.status(400).json({ error: 'El archivo no es una imagen válida (JPG, PNG o WEBP).' });
          }
          cedulaProfesionalFotoBuffer = buffer;
          cedulaProfesionalFotoMime = mimeRealCedula;
        }
      }
    }

    // Punto 342: "Método de pago" — 'efectivo' si no se manda (compras
    // registradas antes de este punto o clientes que no la exigen),
    // validado contra la misma lista que usa Configuraciones (única
    // fuente de verdad, METODOS_PAGO_VENTA). Solo con "transferencia" se
    // exige un folio de conciliación YA generado (ver
    // POST /admin/folios-conciliacion) — nunca se genera uno aquí mismo,
    // para que el cajero pueda dárselo al cliente ANTES de terminar de
    // registrar la venta.
    let metodoPago = String(body.metodo_pago || 'efectivo').toLowerCase();
    if (!METODOS_PAGO_VENTA.includes(metodoPago)) {
      return res.status(400).json({ error: 'Selecciona un método de pago válido.' });
    }
    let folioConciliacionFila = null;
    if (metodoPago === 'transferencia') {
      const folioCapturado = sanitizeText(body.folio_conciliacion, 10).toUpperCase();
      if (!folioCapturado) {
        return res.status(400).json({ error: 'Falta el folio de conciliación — vuelve a elegir "Transferencia" para generarlo.' });
      }
      const [foliosCoincidentes] = await pool.query(
        'SELECT id, folio, orden_compra_id FROM folios_conciliacion WHERE folio = ? LIMIT 1',
        [folioCapturado]
      );
      folioConciliacionFila = foliosCoincidentes[0] || null;
      if (!folioConciliacionFila) {
        return res.status(400).json({ error: 'El folio de conciliación no es válido. Vuelve a elegir "Transferencia" para generar uno nuevo.' });
      }
      if (folioConciliacionFila.orden_compra_id !== null) {
        return res.status(409).json({ error: 'Ese folio de conciliación ya está usado por otra venta.' });
      }
    }

    // Cuentas por cobrar (punto 138): por defecto pagada, opción pendiente con vencimiento/notas
    let estadoPago = String(body.estado_pago || 'pagada').toLowerCase();
    if (!['pagada', 'pendiente'].includes(estadoPago)) estadoPago = 'pagada';
    let fechaVencimiento = null;
    let notasCobro = sanitizeTextoLibre(body.notas_cobro, 500) || null;
    if (estadoPago === 'pendiente') {
      const rawVto = sanitizeText(body.fecha_vencimiento, 10);
      if (rawVto) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(rawVto)) {
          return res.status(400).json({ error: 'La fecha de vencimiento debe ser YYYY-MM-DD.' });
        }
        const d = new Date(rawVto + 'T00:00:00Z');
        if (Number.isNaN(d.getTime())) return res.status(400).json({ error: 'Fecha de vencimiento inválida.' });
        const hoyUtc = new Date(new Date().toISOString().slice(0, 10) + 'T00:00:00Z');
        if (d < hoyUtc) {
          return res.status(400).json({ error: 'La fecha de vencimiento no puede ser anterior a hoy.' });
        }
        fechaVencimiento = rawVto;
      }
    } else {
      // Pagada: ignorar vencimiento/notas de cobro pendiente
      fechaVencimiento = null;
      notasCobro = null;
    }

    // El correo ahora es opcional — modalidad "Imprimir ticket" (ver
    // PROJECT_STATE.md): la venta se registra sin correo, sin correo de
    // confirmación, y se le asigna uno después desde "Reenviar correo" si
    // hace falta. Si SÍ se manda un correo, se valida igual que siempre.
    const emailCapturado = sanitizeText(body.email, 200).toLowerCase();
    let email = null;
    if (emailCapturado) {
      if (!isValidEmail(emailCapturado)) {
        return res.status(400).json({ error: 'Captura un correo electrónico válido.' });
      }
      email = emailCapturado;

      // "Cliente nuevo" (sin cuenta todavía, ver frontend): se salta
      // cualquier exigencia — la orden solo necesita un correo válido (ver
      // ordenes_compra en db.js, no guarda RFC/nombre, así que no hay
      // ningún otro dato que depender de una cuenta existente). "Cliente ya
      // registrado" ahora exige que el correo pertenezca a un CONTACTO
      // CONOCIDO — cuenta real del portal (perfil 'cliente' en `usuarios`),
      // un contacto capturado antes sin cuenta (`ordenes_compra`/`pedidos`)
      // O un alta directa desde CRM (`clientes_directorio`, punto 557) —
      // ver contactosConocidos.js, las 3 son exactamente las 3 fuentes que
      // el buscador del frontend ya ofrece. Bug real en producción (punto
      // 558): esta lista se quedó en 2 fuentes cuando el punto 557 agregó
      // la 3ra — un cliente dado de alta directo en CRM (sin portal, sin
      // venta/pedido previo) se podía BUSCAR Y SELECCIONAR en el buscador
      // pero la venta se rechazaba igual con "correo no corresponde a
      // ningún cliente conocido". El buscador del frontend ya solo ofrece
      // estos 3 tipos, nunca un correo tecleado a mano; esto revalida del
      // lado del servidor por si acaso (nunca se confía solo en lo que
      // mande el navegador). Ya NO exige constancia de situación fiscal
      // subida (decisión del usuario, punto 377).
      if (!body.es_cliente_nuevo) {
        const [coincidencias] = await pool.query(
          `SELECT 1 AS encontrado FROM usuarios WHERE email = ? AND perfil = 'cliente'
           UNION ALL
           SELECT 1 FROM ordenes_compra WHERE email = ? AND eliminado_en IS NULL
           UNION ALL
           SELECT 1 FROM pedidos WHERE email = ? AND eliminado_en IS NULL
           UNION ALL
           SELECT 1 FROM clientes_directorio WHERE LOWER(email) = LOWER(?) AND eliminado_en IS NULL
           LIMIT 1`,
          [email, email, email, email]
        );
        if (coincidencias.length === 0) {
          return res.status(400).json({
            error: 'Ese correo no corresponde a ningún cliente conocido — si es nuevo, usa "Cliente nuevo".',
          });
        }
      }
    }

    // Punto 507: "Nombre del cliente" capturado a mano — siempre opcional
    // en este segmento (no se exige ni siquiera cuando no hay correo;
    // endurecer esa regla es una decisión aparte, ver PROJECT_STATE.md).
    // Independiente de es_cliente_nuevo/metodo de entrega: es solo una
    // etiqueta libre para identificar la venta en Ventas/CxC/búsqueda.
    const nombreClienteManual = sanitizeText(body.nombre_cliente_manual, 200) || null;

    // Arquitectura A, modo "salon" (punto en curso): colaborador que
    // atendió, opcional — sin FK (mismo criterio sin-REFERENCES que el
    // resto de este esquema), pero sí se valida que exista de verdad en
    // esta misma BD de tenant antes de guardarlo.
    let colaboradorId = null;
    if (body.colaborador_id !== undefined && body.colaborador_id !== null && body.colaborador_id !== '') {
      const idCandidatoColaborador = Number(body.colaborador_id);
      if (!Number.isInteger(idCandidatoColaborador)) {
        return res.status(400).json({ error: 'Colaborador inválido.' });
      }
      const [colaboradorFilas] = await pool.query('SELECT id FROM colaboradores WHERE id = ? LIMIT 1', [idCandidatoColaborador]);
      if (!colaboradorFilas[0]) {
        return res.status(400).json({ error: 'El colaborador seleccionado ya no existe.' });
      }
      colaboradorId = idCandidatoColaborador;
    }

    const configGlobal = await getConfiguracionGlobal();
    const ivaPorcentaje = configGlobal.iva_porcentaje;
    // Redondeo a 2 decimales (centavos), como cualquier monto en pesos.
    const total = Math.round(cantidadNeta * (1 + ivaPorcentaje / 100) * 100) / 100;

    // `ahora` se normaliza a segundo exacto (sin milisegundos) para que la
    // BD (MySQL redondea DATETIME sin fracción), la respuesta a este
    // endpoint y el correo de confirmación muestren EXACTAMENTE el mismo
    // segundo. Sin esto, con milisegundos >= 500 MySQL redondea hacia
    // arriba y `Intl.DateTimeFormat` (que trunca) devuelve un segundo
    // distinto — la validación del ticket (comparación hora exacta)
    // fallaba con COMPRA_NO_ENCONTRADA aunque los datos fueran correctos.
    const ahora = new Date();
    ahora.setMilliseconds(0);

    // Arquitectura A, modo "eventos" (punto en curso): anticipo opcional
    // al registrar — reusa el MISMO mecanismo de "Registrar cobro" de
    // Cuentas por cobrar (monto_cobrado parcial), nunca una columna
    // nueva. Solo tiene efecto con estado_pago='pendiente' — con
    // 'pagada' el anticipo no aplica (ya se cobró todo).
    let anticipoInicial = 0;
    if (estadoPago === 'pendiente' && body.anticipo !== undefined && body.anticipo !== null && body.anticipo !== '') {
      const anticipoCandidato = Number(body.anticipo);
      if (!Number.isFinite(anticipoCandidato) || anticipoCandidato <= 0 || anticipoCandidato >= total) {
        return res.status(400).json({ error: 'El anticipo debe ser mayor a 0 y menor al total de la venta.' });
      }
      anticipoInicial = Math.round(anticipoCandidato * 100) / 100;
    }

    const montoCobradoInicial = estadoPago === 'pagada' ? total : anticipoInicial;
    const fechaCobroInicial = estadoPago === 'pagada' || anticipoInicial > 0 ? ahora : null;
    // Punto 322: quién registró la venta — solo para reportes/
    // aclaraciones, nunca expuesto por GET /ordenes-compra (esa consulta
    // usa columnas explícitas, sin "creado_por" en la lista).
    const creadoPor = resolverCreadoPorVenta(req);
    const [resultado] = await pool.query(
      `INSERT INTO ordenes_compra
        (numero_compra, fecha_compra, concepto, cantidad, iva_porcentaje, total, descuento_porcentaje, descuento_monto, email, estado_pago, fecha_vencimiento, monto_cobrado, fecha_cobro, notas_cobro, producto_id, producto_cantidad, metodo_pago, folio_conciliacion, nombre_cliente_manual, creado_por, creado_en, actualizado_en, colaborador_id, cedula_profesional_texto)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [folioTemporalUnico(), ahora, concepto, cantidadNeta, ivaPorcentaje, total, descuentoPorcentaje, descuentoMonto, email, estadoPago, fechaVencimiento, montoCobradoInicial, fechaCobroInicial, notasCobro, productoId, productoCantidad, metodoPago, folioConciliacionFila ? folioConciliacionFila.folio : null, nombreClienteManual, creadoPor, ahora, ahora, colaboradorId, cedulaProfesionalTexto]
    );

    const numeroCompra = generarNumeroCompra(resultado.insertId);
    await pool.query('UPDATE ordenes_compra SET numero_compra = ? WHERE id = ?', [numeroCompra, resultado.insertId]);
    // Cédula profesional (foto): la key necesita el id real de la venta,
    // mismo patrón de 2 pasos que numero_compra arriba — se sube DESPUÉS
    // del INSERT, nunca antes.
    if (cedulaProfesionalFotoBuffer) {
      const nombreArchivoCedula = String(resultado.insertId);
      await storage.guardarArchivo(storage.prefijoTenant(req), 'cedulas-profesionales', nombreArchivoCedula, cedulaProfesionalFotoBuffer, cedulaProfesionalFotoMime);
      await pool.query('UPDATE ordenes_compra SET cedula_profesional_foto_key = ?, cedula_profesional_foto_mime = ? WHERE id = ?', [nombreArchivoCedula, cedulaProfesionalFotoMime, resultado.insertId]);
    }
    // Vincula el folio de conciliación (ya generado al hacer clic en
    // "Transferencia", ver POST /admin/folios-conciliacion) a esta venta —
    // solo AHORA se sabe el id real de la venta.
    if (folioConciliacionFila) {
      await pool.query('UPDATE folios_conciliacion SET orden_compra_id = ? WHERE id = ?', [resultado.insertId, folioConciliacionFila.id]);
    }

    // D8: producto tipo "producto" (no "servicio", D11) genera su salida
    // automática — validando stock DENTRO de registrarMovimiento (D4).
    // La venta ya se insertó arriba (necesitábamos su id para el No.
    // Venta, que sirve de documento_origen del movimiento) — si el stock
    // no alcanza, se compensa borrando esa fila de verdad: nadie llegó a
    // verla, no hay nada que conservar en papelera (mismo criterio que
    // "Eliminar" en Ventas ya es borrado físico, no lógico).
    if (lineasInventario.length > 0) {
      // Segmento A: varias líneas de inventario. registrarMovimiento()
      // abre su propia transacción por línea (no hay una transacción
      // compartida entre productos distintos), así que "todo o nada" se
      // logra revirtiendo con un compensatorio (`devolucion_cliente`,
      // mismo patrón que "eliminar venta" más abajo) las líneas que sí
      // alcanzaron a descontarse antes de encontrar la que falló.
      const almacenIdVenta = await obtenerAlmacenDefectoId();
      const lineasAplicadas = [];
      let errorLinea = null;
      for (const linea of lineasInventario) {
        if (linea.producto.tipo !== 'producto') continue; // servicios no generan movimiento (D11)
        // eslint-disable-next-line no-await-in-loop
        const resultadoMovimiento = await registrarMovimiento({
          productoId: linea.productoId,
          almacenId: almacenIdVenta,
          tipo: 'venta',
          cantidad: linea.cantidad,
          documentoOrigen: numeroCompra,
          usuario: req.adminUser,
        });
        if (resultadoMovimiento.error) {
          // Punto 261: el modal de "Existencia insuficiente" del frontend
          // necesita el nombre del producto y la cantidad solicitada para
          // mostrar la comparación — registrarMovimiento() no los conoce
          // (solo recibe productoId/cantidad), pero aquí sí están a mano.
          if (resultadoMovimiento.error === 'INV_STOCK_INSUFICIENTE') {
            resultadoMovimiento.producto_nombre = linea.producto.nombre;
            resultadoMovimiento.solicitado = linea.cantidad;
          }
          errorLinea = resultadoMovimiento;
          break;
        }
        lineasAplicadas.push(linea);
      }

      if (errorLinea) {
        for (const aplicada of lineasAplicadas) {
          // eslint-disable-next-line no-await-in-loop
          const reingreso = await registrarMovimiento({
            productoId: aplicada.productoId,
            almacenId: almacenIdVenta,
            tipo: 'devolucion_cliente',
            cantidad: aplicada.cantidad,
            documentoOrigen: numeroCompra,
            motivo: 'Venta rechazada por falta de stock en otra línea — reingreso automático',
            usuario: req.adminUser,
          });
          if (reingreso.error) {
            console.error(
              `No se pudo revertir producto_id=${aplicada.productoId} tras rechazar la venta ${numeroCompra}:`,
              reingreso
            );
          }
        }
        await pool.query('DELETE FROM ordenes_compra WHERE id = ?', [resultado.insertId]);
        const mapaEstatusInv = {
          INV_STOCK_INSUFICIENTE: 409,
          INV_CONCURRENCIA: 409,
          INV_PRODUCTO_NO_ENCONTRADO: 400,
          INV_PRODUCTO_SERVICIO: 400,
          INV_CANTIDAD_DEBE_SER_ENTERA: 400,
        };
        return res.status(mapaEstatusInv[errorLinea.error] || 400).json(errorLinea);
      }

      for (const linea of lineasInventario) {
        // eslint-disable-next-line no-await-in-loop
        await pool.query(
          'INSERT INTO orden_productos (orden_id, producto_id, cantidad, creado_en) VALUES (?, ?, ?, ?)',
          [resultado.insertId, linea.productoId, linea.cantidad, ahora]
        );
      }
    } else if (productoId && productoSeleccionado.tipo === 'producto') {
      const almacenIdVenta = await obtenerAlmacenDefectoId();
      const idempotencyKeyVenta = req.get('Idempotency-Key') || null;
      const resultadoMovimiento = await registrarMovimiento({
        productoId,
        almacenId: almacenIdVenta,
        tipo: 'venta',
        cantidad: productoCantidad,
        documentoOrigen: numeroCompra,
        usuario: req.adminUser,
        idempotencyKey: idempotencyKeyVenta,
      });
      if (resultadoMovimiento.error) {
        if (resultadoMovimiento.error === 'INV_STOCK_INSUFICIENTE') {
          resultadoMovimiento.producto_nombre = productoSeleccionado.nombre;
          resultadoMovimiento.solicitado = productoCantidad;
        }
        await pool.query('DELETE FROM ordenes_compra WHERE id = ?', [resultado.insertId]);
        const mapaEstatusInv = {
          INV_STOCK_INSUFICIENTE: 409,
          INV_CONCURRENCIA: 409,
          INV_PRODUCTO_NO_ENCONTRADO: 400,
          INV_PRODUCTO_SERVICIO: 400,
          INV_CANTIDAD_DEBE_SER_ENTERA: 400,
        };
        return res.status(mapaEstatusInv[resultadoMovimiento.error] || 400).json(resultadoMovimiento);
      }
    }

    const fechaFormateada = formatearFechaHoraMexico(ahora, configGlobal.zona_horaria);

    // Correo de confirmación al cliente, con el diseño de "ticket" y el
    // enlace de acceso al portal — "fire-and-forget": si falla, la orden
    // ya se guardó correctamente de todas formas. Se salta por completo si
    // la venta se registró sin correo (modalidad "Imprimir ticket") — no
    // hay a quién mandarlo; se puede asignar uno después desde "Reenviar
    // correo".
    if (email) {
      const urlPortalOrden = detectarUrlPortal(req);
      const marcaTenant = marcaDelTenant(req);
      const marcaLogoUrl = req.tenant && req.tenant.marcaLogoUrl;
      enviarCorreoOrdenCompra({
        numeroCompra,
        fechaFormateada,
        concepto,
        cantidad: cantidadNeta,
        ivaPorcentaje,
        total,
        descuentoPorcentaje,
        descuentoMonto,
        email,
        urlPortal: urlPortalOrden,
        // El logo de la MARCA del tenant (si lo definió en control, ver el
        // segmento "marca") tiene prioridad sobre el logo global del panel;
        // si no hay ninguno, logoTicketHtml genera un logo de texto con la
        // marca. La ruta guardada en control es relativa
        // ("/api/marca-logo/<slug>"), así que aquí se convierte a absoluta
        // con la URL detectada de la petición, para que el correo la pueda
        // mostrar.
        logoUrl: marcaLogoUrl ? `${urlPortalOrden}${marcaLogoUrl}` : configGlobal.logo_url,
        marca: marcaTenant,
        metodoPago,
        folioConciliacion: folioConciliacionFila ? folioConciliacionFila.folio : null,
      }).catch((err) => {
        console.error('No se pudo enviar el correo de confirmación de la orden de compra:', err.message);
      });
    }

    // Campana del portal de cliente: nuevo cargo/adeudo registrado — mismo
    // criterio y misma tabla que "Pago registrado" (PUT .../cobro, ver
    // arriba) para que el cliente se entere de la venta sin esperar el
    // correo (o aunque se haya registrado en modalidad "Imprimir ticket",
    // sin correo). Omitido en silencio si el correo no corresponde a
    // ninguna cuenta cliente (venta de mostrador, o "cliente nuevo" sin
    // cuenta todavía) o si la venta se registró sin correo — no hay a
    // quién notificar.
    if (email) {
      const [filasClienteVenta] = await pool.query(
        "SELECT rfc FROM usuarios WHERE email = ? AND perfil = 'cliente' LIMIT 1",
        [email]
      );
      if (filasClienteVenta.length > 0) {
        await pool.query(
          'INSERT INTO notificaciones_cliente (rfc, tipo, titulo, mensaje, orden_id, creado_por, creado_en) VALUES (?, ?, ?, ?, ?, ?, ?)',
          [
            filasClienteVenta[0].rfc,
            'venta_registrada',
            'Nuevo cargo registrado',
            `Se registró un nuevo cargo de $${total.toFixed(2)} sobre la venta ${numeroCompra} (${concepto}).`,
            resultado.insertId,
            req.adminUser || null,
            ahora,
          ]
        );
      }
    }

    res.status(201).json({
      ok: true,
      id: resultado.insertId,
      numero_compra: numeroCompra,
      fecha_compra: fechaFormateada,
      concepto,
      cantidad: cantidadNeta,
      iva_porcentaje: ivaPorcentaje,
      total,
      descuento_porcentaje: descuentoPorcentaje,
      descuento_monto: descuentoMonto,
      email,
      estado_pago: estadoPago,
      fecha_vencimiento: fechaVencimiento,
      monto_cobrado: montoCobradoInicial,
      fecha_cobro: fechaCobroInicial,
      notas_cobro: notasCobro,
      producto_id: productoId,
      producto_cantidad: productoCantidad,
      metodo_pago: metodoPago,
      folio_conciliacion: folioConciliacionFila ? folioConciliacionFila.folio : null,
      nombre_cliente_manual: nombreClienteManual,
      productos_inventario: lineasInventario.map((l) => ({
        producto_id: l.productoId,
        cantidad: l.cantidad,
        sku: l.producto.sku,
        nombre: l.producto.nombre,
      })),
      mensaje: 'Venta registrada correctamente.',
    });
  })
);

// Lista las órdenes de compra — punto en curso (histórico siempre
// visible): el cierre mensual automático archiva (`archivado_en`/
// `periodo_archivado`) solo para efectos de reportería/snapshot — YA NO
// se usa para esconder nada aquí. Por defecto esta ruta trae TODO
// (archivado o no, de cualquier mes), paginado de verdad
// (`pagina`/`por_pagina`, mismo contrato que `GET /api/admin/gastos`) en
// vez del arreglo completo de siempre sin límite. `?periodo=YYYY-MM`
// sigue existiendo como filtro OPCIONAL de conveniencia (ver un mes en
// particular), nunca como el único modo de ver algo archivado.
//
// `resumenCxc`: Cuentas por cobrar necesita totales (cartera, vencidas,
// antigüedad, cobrado del mes) que NO pueden salir de una sola página —
// antes se calculaban en el navegador sobre el arreglo completo ya
// descargado; ahora que la lista se pagina, se calculan aquí con SQL
// (igual que el `resumen` de Gastos) y se mandan aparte, sin que el
// tamaño de la cartera pendiente dependa de cuántas filas quepan en una
// página. "Vencida"/"antigüedad" se resuelven con la fecha de HOY en la
// zona horaria del tenant (nunca la del servidor/navegador — mismo
// criterio ya documentado en limitesPeriodo.js), a diferencia del
// cálculo anterior en el navegador, que sin querer usaba la fecha local
// de quien tuviera abierto el panel.
app.get(
  '/api/admin/ordenes-compra',
  adminApiLimiter,
  requiereFeature('ventasHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador', 'ventas'),
  asyncHandler(async (req, res) => {
    const pagina = Math.max(1, Number(req.query.pagina) || 1);
    const porPagina = Math.min(100, Math.max(5, Number(req.query.por_pagina) || 25));

    const configGlobal = await getConfiguracionGlobal();
    const { anio, mes, dia } = fechaLocalZona(configGlobal.zona_horaria);
    const hoyStr = cadenaFecha(anio, mes, dia);

    const condiciones = ['o.eliminado_en IS NULL'];
    const params = [];

    const periodo = typeof req.query.periodo === 'string' ? req.query.periodo.trim() : '';
    if (/^\d{4}-\d{2}$/.test(periodo)) {
      condiciones.push('o.periodo_archivado = ?');
      params.push(periodo);
    }

    const busqueda = typeof req.query.busqueda === 'string' ? req.query.busqueda.trim() : '';
    if (busqueda) {
      const patron = `%${busqueda}%`;
      condiciones.push('(o.numero_compra LIKE ? OR o.email LIKE ? OR o.concepto LIKE ? OR o.notas_cobro LIKE ? OR r.nombre LIKE ? OR r.rfc LIKE ? OR o.nombre_cliente_manual LIKE ?)');
      params.push(patron, patron, patron, patron, patron, patron, patron);
    }

    if (req.query.fecha_desde && /^\d{4}-\d{2}-\d{2}$/.test(req.query.fecha_desde)) {
      const [y, m, d] = req.query.fecha_desde.split('-').map(Number);
      condiciones.push('o.fecha_compra >= ?');
      params.push(medianocheLocal(y, m, d, configGlobal.zona_horaria));
    }
    if (req.query.fecha_hasta && /^\d{4}-\d{2}-\d{2}$/.test(req.query.fecha_hasta)) {
      const [y, m, d] = req.query.fecha_hasta.split('-').map(Number);
      condiciones.push('o.fecha_compra < ?'); // exclusivo: hasta el final de ese día local
      params.push(medianocheLocal(y, m, d + 1, configGlobal.zona_horaria));
    }
    const totalMin = req.query.total_min !== undefined ? Number(req.query.total_min) : null;
    if (Number.isFinite(totalMin)) {
      condiciones.push('o.total >= ?');
      params.push(totalMin);
    }
    const totalMax = req.query.total_max !== undefined ? Number(req.query.total_max) : null;
    if (Number.isFinite(totalMax)) {
      condiciones.push('o.total <= ?');
      params.push(totalMax);
    }
    const estadoPago = typeof req.query.estado_pago === 'string' ? req.query.estado_pago : '';
    if (estadoPago === 'pagada') {
      condiciones.push("o.estado_pago = 'pagada'");
    } else if (estadoPago === 'pendiente') {
      condiciones.push("o.estado_pago = 'pendiente'");
    } else if (estadoPago === 'vencida') {
      condiciones.push("o.estado_pago = 'pendiente' AND o.fecha_vencimiento IS NOT NULL AND o.fecha_vencimiento < ?");
      params.push(hoyStr);
    }
    const vencimiento = typeof req.query.vencimiento === 'string' ? req.query.vencimiento : '';
    if (vencimiento === 'vencidas') {
      condiciones.push('o.fecha_vencimiento IS NOT NULL AND o.fecha_vencimiento < ?');
      params.push(hoyStr);
    } else if (vencimiento === 'por_vencer') {
      condiciones.push('o.fecha_vencimiento IS NOT NULL AND o.fecha_vencimiento >= ?');
      params.push(hoyStr);
    } else if (vencimiento === 'sin_fecha') {
      condiciones.push('o.fecha_vencimiento IS NULL');
    }
    const facturacion = typeof req.query.facturacion === 'string' ? req.query.facturacion : '';
    if (facturacion === 'facturada') {
      condiciones.push('o.facturado_en IS NOT NULL');
    } else if (facturacion === 'sin_facturar') {
      condiciones.push('o.facturado_en IS NULL');
    }

    const where = condiciones.join(' AND ');
    const joins = 'FROM ordenes_compra o LEFT JOIN registros r ON r.email = o.email AND r.eliminado_en IS NULL';

    const [contador] = await pool.query(`SELECT COUNT(*) AS total ${joins} WHERE ${where}`, params);
    const total = Number(contador[0].total);

    const [ordenes] = await pool.query(
      `SELECT o.id, o.numero_compra, o.fecha_compra, o.concepto, o.cantidad, o.iva_porcentaje, o.total, o.descuento_porcentaje, o.descuento_monto, o.email, o.estado_pago, o.fecha_vencimiento, o.monto_cobrado, o.fecha_cobro, o.notas_cobro, o.creado_en,
        o.metodo_pago, o.folio_conciliacion, o.nombre_cliente_manual,
        o.producto_id, o.producto_cantidad, p.sku AS producto_sku, p.nombre AS producto_nombre,
        o.archivado_en, o.periodo_archivado,
        o.cedula_profesional_texto, (o.cedula_profesional_foto_key IS NOT NULL) AS cedula_profesional_tiene_foto,
        (o.facturado_en IS NOT NULL) AS facturado,
        COALESCE(r.nombre, o.nombre_cliente_manual) AS cliente_nombre, r.rfc AS cliente_rfc
       ${joins}
       LEFT JOIN productos p ON p.id = o.producto_id
       WHERE ${where}
       ORDER BY o.creado_en DESC
       LIMIT ? OFFSET ?`,
      [...params, porPagina, (pagina - 1) * porPagina]
    );

    // Segmento A: líneas de inventario (0, 1 o varias) por venta, en una
    // segunda consulta aparte — mismo criterio que el resto del proyecto
    // (SQL crudo simple, sin mezclar JSON_ARRAYAGG con el resto de la
    // fila principal).
    const idsOrdenes = ordenes.map((o) => o.id);
    const lineasPorOrden = new Map();
    if (idsOrdenes.length > 0) {
      const [lineas] = await pool.query(
        `SELECT op.orden_id, op.producto_id, op.cantidad, p.sku AS producto_sku, p.nombre AS producto_nombre
           FROM orden_productos op
           LEFT JOIN productos p ON p.id = op.producto_id
          WHERE op.orden_id IN (?)
          ORDER BY op.id ASC`,
        [idsOrdenes]
      );
      for (const l of lineas) {
        if (!lineasPorOrden.has(l.orden_id)) lineasPorOrden.set(l.orden_id, []);
        lineasPorOrden.get(l.orden_id).push({
          producto_id: l.producto_id,
          cantidad: Number(l.cantidad),
          sku: l.producto_sku,
          nombre: l.producto_nombre,
        });
      }
    }

    const ordenesFormateadas = ordenes.map((orden) => {
      // Punto 322: "creado_por" (quién registró la venta) NUNCA debe
      // llegar aquí — el SELECT de arriba ya lo excluye, pero se quita
      // explícitamente también aquí (defensa en profundidad: si algún
      // día ese SELECT cambia a "*" por accidente, este spread no lo
      // filtraría solo).
      const { creado_por, ...ordenSinCreadoPor } = orden;
      return {
        ...ordenSinCreadoPor,
        facturado: Boolean(orden.facturado),
        productos_inventario: lineasPorOrden.get(orden.id) || [],
        fecha_compra_formateada: formatearFechaHoraMexico(
          new Date(`${orden.fecha_compra.replace(' ', 'T')}Z`),
          configGlobal.zona_horaria
        ),
      };
    });

    // resumenCxc: totales de cartera (pendientes/vencidas/antigüedad/
    // cobrado del mes) via SQL, independientes de la página actual — ver
    // comentario de cabecera. `mesActual` usa la familia `instantes` de
    // limitesMes (fecha_cobro es DATETIME, no DATE).
    const { instantes: mesActual } = limitesMes(configGlobal.zona_horaria);
    const [[resumenFila]] = await pool.query(
      `SELECT
         COUNT(CASE WHEN estado_pago='pendiente' THEN 1 END) AS pendientes_count,
         COALESCE(SUM(CASE WHEN estado_pago='pendiente' THEN total - monto_cobrado END),0) AS por_cobrar,
         COUNT(CASE WHEN estado_pago='pendiente' AND fecha_vencimiento IS NOT NULL AND fecha_vencimiento < ? THEN 1 END) AS vencidas_count,
         COALESCE(SUM(CASE WHEN estado_pago='pendiente' AND fecha_vencimiento IS NOT NULL AND fecha_vencimiento < ? THEN total - monto_cobrado END),0) AS vencidas_monto,
         COUNT(CASE WHEN estado_pago='pendiente' AND fecha_vencimiento IS NOT NULL AND fecha_vencimiento >= ? THEN 1 END) AS sin_vencer_count,
         COALESCE(SUM(CASE WHEN estado_pago='pendiente' AND fecha_vencimiento IS NOT NULL AND fecha_vencimiento >= ? THEN total - monto_cobrado END),0) AS sin_vencer_monto,
         COUNT(CASE WHEN estado_pago='pendiente' AND fecha_vencimiento IS NULL THEN 1 END) AS sin_fecha_count,
         COALESCE(SUM(CASE WHEN estado_pago='pendiente' AND fecha_vencimiento IS NULL THEN total - monto_cobrado END),0) AS sin_fecha_monto,
         COUNT(CASE WHEN estado_pago='pendiente' AND fecha_vencimiento IS NOT NULL AND fecha_vencimiento < ? AND DATEDIFF(?, fecha_vencimiento) <= 30 THEN 1 END) AS vencido30_count,
         COALESCE(SUM(CASE WHEN estado_pago='pendiente' AND fecha_vencimiento IS NOT NULL AND fecha_vencimiento < ? AND DATEDIFF(?, fecha_vencimiento) <= 30 THEN total - monto_cobrado END),0) AS vencido30_monto,
         COUNT(CASE WHEN estado_pago='pendiente' AND fecha_vencimiento IS NOT NULL AND fecha_vencimiento < ? AND DATEDIFF(?, fecha_vencimiento) > 30 THEN 1 END) AS vencidomas30_count,
         COALESCE(SUM(CASE WHEN estado_pago='pendiente' AND fecha_vencimiento IS NOT NULL AND fecha_vencimiento < ? AND DATEDIFF(?, fecha_vencimiento) > 30 THEN total - monto_cobrado END),0) AS vencidomas30_monto,
         AVG(CASE WHEN estado_pago='pendiente' AND fecha_vencimiento IS NOT NULL AND fecha_vencimiento < ? THEN DATEDIFF(?, fecha_vencimiento) END) AS mora_promedio,
         COUNT(CASE WHEN estado_pago<>'pendiente' THEN 1 END) AS cobradas_count,
         COALESCE(SUM(CASE WHEN estado_pago<>'pendiente' AND fecha_cobro >= ? AND fecha_cobro < ? THEN COALESCE(monto_cobrado, total) END),0) AS cobrado_mes
       FROM ordenes_compra WHERE eliminado_en IS NULL`,
      [
        hoyStr, hoyStr, // vencidas
        hoyStr, hoyStr, // sin_vencer
        hoyStr, hoyStr, hoyStr, hoyStr, // vencido30
        hoyStr, hoyStr, hoyStr, hoyStr, // vencidomas30
        hoyStr, hoyStr, // mora_promedio
        mesActual.inicio, mesActual.fin, // cobrado_mes
      ]
    );
    const pendientesCount = Number(resumenFila.pendientes_count);
    const porCobrar = Number(resumenFila.por_cobrar);
    const resumenCxc = {
      pendientesCount,
      cobradasCount: Number(resumenFila.cobradas_count),
      porCobrar,
      vencidasCount: Number(resumenFila.vencidas_count),
      vencidasMonto: Number(resumenFila.vencidas_monto),
      sinVencerCount: Number(resumenFila.sin_vencer_count),
      sinVencerMonto: Number(resumenFila.sin_vencer_monto),
      sinFechaCount: Number(resumenFila.sin_fecha_count),
      sinFechaMonto: Number(resumenFila.sin_fecha_monto),
      vencido30Count: Number(resumenFila.vencido30_count),
      vencido30Monto: Number(resumenFila.vencido30_monto),
      vencidoMas30Count: Number(resumenFila.vencidomas30_count),
      vencidoMas30Monto: Number(resumenFila.vencidomas30_monto),
      moraPromedio: resumenFila.mora_promedio === null ? null : Math.round(Number(resumenFila.mora_promedio)),
      saldoPromedio: pendientesCount > 0 ? Math.round((porCobrar / pendientesCount) * 100) / 100 : 0,
      cobradoMes: Number(resumenFila.cobrado_mes),
    };

    res.json({ total, pagina, por_pagina: porPagina, ordenes: ordenesFormateadas, resumenCxc });
  })
);

// Cuentas por cobrar (punto 138): registrar cobro (abono parcial o total) sobre una venta pendiente
app.put(
  '/api/admin/ordenes-compra/:id/cobro',
  adminApiLimiter,
  requiereFeature('ventasHabilitado'),
  requiereFeature('cxcHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador', 'ventas'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Identificador inválido.' });
    const body = req.body || {};
    const monto = Number(body.monto);
    if (!Number.isFinite(monto) || monto <= 0) return res.status(400).json({ error: 'El monto a cobrar debe ser mayor a cero.' });
    const notas = body.notas_cobro != null ? sanitizeTextoLibre(body.notas_cobro, 500) : null;

    const [filas] = await pool.query('SELECT id, numero_compra, email, total, monto_cobrado, estado_pago FROM ordenes_compra WHERE id = ? AND eliminado_en IS NULL LIMIT 1', [id]);
    if (filas.length === 0) return res.status(404).json({ error: 'Venta no encontrada.' });
    const orden = filas[0];
    const saldo = Math.round((Number(orden.total) - Number(orden.monto_cobrado)) * 100) / 100;
    if (saldo <= 0) return res.status(400).json({ error: 'Esta venta ya está pagada.' });
    if (monto - saldo > 0.01) return res.status(400).json({ error: `El monto excede el saldo pendiente ($${saldo.toFixed(2)}).` });

    const nuevoCobrado = Math.round((Number(orden.monto_cobrado) + monto) * 100) / 100;
    const nuevoSaldo = Math.round((Number(orden.total) - nuevoCobrado) * 100) / 100;
    const pagada = nuevoSaldo <= 0.01;
    const ahora = new Date();
    ahora.setMilliseconds(0);

    await pool.query(
      `UPDATE ordenes_compra SET monto_cobrado = ?, estado_pago = ?, fecha_cobro = ?, notas_cobro = COALESCE(?, notas_cobro), actualizado_en = ? WHERE id = ?`,
      [nuevoCobrado, pagada ? 'pagada' : 'pendiente', pagada ? ahora : null, notas, ahora, id]
    );

    // Segmento 3 de "Mi Cuenta" (Gestión de crédito del cliente, ver
    // PROJECT_STATE.md): bitácora real del abono individual, aparte del
    // acumulado de arriba — sin esto el cliente no tendría forma de ver
    // "qué pagó y cuándo" en su historial.
    await pool.query('INSERT INTO abonos (orden_id, monto, notas, creado_por, creado_en) VALUES (?, ?, ?, ?, ?)', [
      id,
      monto,
      notas,
      req.adminUser || null,
      ahora,
    ]);

    // Campana del portal de cliente (punto en curso): avisa que SU pago
    // quedó registrado — vinculado por correo (mismo criterio que GET
    // /api/mi-cuenta/credito, usuarios.email == ordenes_compra.email).
    // Una venta con correo que no corresponde a ninguna cuenta cliente
    // (venta de mostrador sin cuenta, o email que no coincide) no tiene
    // a quién notificar — se omite en silencio, nunca truena el cobro
    // por esto (el cobro ya se registró, es lo que importa).
    if (orden.email) {
      const [filasCliente] = await pool.query(
        "SELECT rfc FROM usuarios WHERE email = ? AND perfil = 'cliente' LIMIT 1",
        [orden.email]
      );
      if (filasCliente.length > 0) {
        await pool.query(
          'INSERT INTO notificaciones_cliente (rfc, tipo, titulo, mensaje, orden_id, creado_por, creado_en) VALUES (?, ?, ?, ?, ?, ?, ?)',
          [
            filasCliente[0].rfc,
            'pago_registrado',
            'Pago registrado',
            `Tu pago de $${monto.toFixed(2)} sobre la venta ${orden.numero_compra} ya quedó registrado.`,
            id,
            req.adminUser || null,
            ahora,
          ]
        );
      }
    }

    const [actualizada] = await pool.query('SELECT id, numero_compra, total, monto_cobrado, estado_pago, fecha_cobro FROM ordenes_compra WHERE id = ? LIMIT 1', [id]);
    res.json({ ok: true, orden: actualizada[0], saldo: nuevoSaldo });
  })
);

// Devolución/garantía (Arquitectura A, modo "refaccionaria", punto en
// curso): ligada a la VENTA original (nunca un ajuste de inventario
// suelto) — guardada aparte en `devoluciones` para reporte/auditoría
// real. A propósito NO toca `monto_cobrado`/`estado_pago` de la venta
// original: el reembolso real (efectivo, tarjeta, nota de crédito) varía
// demasiado para forzar un único criterio contable aquí — `monto_reembolso`
// queda guardado solo para reporte, el ajuste de caja/CxC lo hace el
// admin por su cuenta con los mecanismos que ya existen. Si hay producto
// de inventario ligado, SÍ repone el stock de verdad vía
// registrarMovimiento('devolucion_cliente') — atómico, a prueba de
// concurrencia, mismo motor que cualquier otra entrada de inventario.
app.post(
  '/api/admin/ordenes-compra/:id/devolucion',
  adminApiLimiter,
  requiereFeature('ventasHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador', 'ventas'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Identificador inválido.' });

    const [filas] = await pool.query(
      'SELECT id, numero_compra FROM ordenes_compra WHERE id = ? AND eliminado_en IS NULL LIMIT 1',
      [id]
    );
    if (filas.length === 0) return res.status(404).json({ error: 'Venta no encontrada.' });

    const body = req.body || {};
    const cantidad = Number(body.cantidad);
    if (!Number.isFinite(cantidad) || cantidad <= 0) {
      return res.status(400).json({ error: 'La cantidad debe ser un número mayor a cero.' });
    }
    const motivo = sanitizeText(body.motivo, 255);
    if (!motivo) return res.status(400).json({ error: 'El motivo de la devolución es obligatorio.' });
    const resolucionesValidas = new Set(['reembolso', 'cambio', 'reparacion']);
    const resolucion = resolucionesValidas.has(body.resolucion) ? body.resolucion : 'reembolso';
    let montoReembolso = null;
    if (resolucion === 'reembolso' && body.monto_reembolso !== undefined && body.monto_reembolso !== null && body.monto_reembolso !== '') {
      montoReembolso = Number(body.monto_reembolso);
      if (!Number.isFinite(montoReembolso) || montoReembolso < 0) {
        return res.status(400).json({ error: 'El monto de reembolso no es válido.' });
      }
    }

    let productoId = null;
    if (body.producto_id !== undefined && body.producto_id !== null && body.producto_id !== '') {
      productoId = Number(body.producto_id);
      if (!Number.isInteger(productoId) || productoId <= 0) {
        return res.status(400).json({ error: 'Producto inválido.' });
      }
      const [[productoExiste]] = await pool.query(
        'SELECT id FROM productos WHERE id = ? AND tipo = ? AND eliminado_en IS NULL',
        [productoId, 'producto']
      );
      if (!productoExiste) return res.status(400).json({ error: 'Ese producto no existe o es un servicio (no aplica reponer stock).' });

      const almacenId = await obtenerAlmacenDefectoId();
      const resultadoMov = await registrarMovimiento({
        productoId,
        almacenId,
        tipo: 'devolucion_cliente',
        cantidad,
        motivo: `Devolución de la venta ${filas[0].numero_compra}: ${motivo}`,
        usuario: req.adminUser || null,
        documentoOrigen: filas[0].numero_compra,
      });
      if (resultadoMov.error) {
        return res.status(400).json({ error: resultadoMov.mensaje || 'No se pudo reponer el inventario.' });
      }
    }

    const ahora = new Date();
    ahora.setMilliseconds(0);
    const [resultado] = await pool.query(
      `INSERT INTO devoluciones
        (numero_devolucion, orden_compra_id, producto_id, cantidad, motivo, resolucion, monto_reembolso, creado_por, creado_en)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [folioTemporalUnico(), id, productoId, cantidad, motivo, resolucion, montoReembolso, req.adminUser || null, ahora]
    );
    const numeroDevolucion = generarFolioDevolucion(resultado.insertId);
    await pool.query('UPDATE devoluciones SET numero_devolucion = ? WHERE id = ?', [numeroDevolucion, resultado.insertId]);

    res.status(201).json({
      ok: true,
      id: resultado.insertId,
      numero_devolucion: numeroDevolucion,
      mensaje: 'Devolución registrada correctamente.',
    });
  })
);

// Historial de devoluciones de UNA venta — para mostrarlo en su detalle.
app.get(
  '/api/admin/ordenes-compra/:id/devolucion',
  adminApiLimiter,
  requiereFeature('ventasHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador', 'ventas'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Identificador inválido.' });
    const [filas] = await pool.query(
      `SELECT d.id, d.numero_devolucion, d.producto_id, p.nombre AS producto_nombre, d.cantidad, d.motivo,
              d.resolucion, d.monto_reembolso, d.creado_por, d.creado_en
         FROM devoluciones d
         LEFT JOIN productos p ON p.id = d.producto_id
        WHERE d.orden_compra_id = ?
        ORDER BY d.creado_en DESC`,
      [id]
    );
    res.json({ devoluciones: filas });
  })
);

// Promociones (punto en curso): el admin escribe y envía un mensaje a
// TODOS los clientes del tenant — broadcast únicamente, sin segmentar
// por cliente (decisión explícita del usuario). Solo administrador/super
// (mismo alcance que el resto de decisiones de negocio — pausar
// Facturación/Portal de clientes, etc.), nunca ventas/fiscal. Gateado
// por su propio flag de plan (nunca el genérico de Ventas/CxC — enviar
// promociones es una capacidad nueva, no un efecto de otro módulo ya
// existente).
// Vigencia (punto en curso): el admin elige "hasta" un DÍA de calendario
// (input date, "YYYY-MM-DD"), nunca una hora — se guarda como el
// instante EXCLUSIVO de la medianoche local del día SIGUIENTE (en la
// zona horaria del tenant), mismo criterio que limitesPeriodo.js: así
// "vigente hasta el 31 de octubre" cubre el 31 completo en hora de
// México, no se corta ~6h antes por comparar contra medianoche UTC.
// `null`/ausente = sin vigencia. Rechaza una fecha que ya pasó (el día
// de hoy en la zona del tenant sigue siendo válido — "hasta hoy" no es
// un error, solo vence esta misma noche).
async function parsearVigenciaHasta(valor, zonaHoraria) {
  if (valor == null || valor === '') return { ok: true, valor: null };
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(valor).trim());
  if (!match) return { ok: false, error: 'La fecha de vigencia no es válida.' };
  const anio = Number(match[1]);
  const mes = Number(match[2]);
  const dia = Number(match[3]);
  const finExclusivo = medianocheLocal(anio, mes, dia + 1, zonaHoraria);
  if (finExclusivo <= new Date()) {
    return { ok: false, error: 'La fecha de vigencia no puede ser anterior a hoy.' };
  }
  return { ok: true, valor: finExclusivo };
}

// Estado efectivo (punto en curso): nunca se guarda como columna aparte
// — se calcula al leer, mismo criterio que facturacionEfectiva()/
// portalClientesEfectivo() en tenantContext.js. `archivada_en` (manual)
// gana sobre `vigencia_hasta` (automático): una promo archivada a mano
// antes de vencer no debe leerse como "activa" solo porque su vigencia
// todavía no llega.
function calcularEstadoPromocion(fila, ahora) {
  if (fila.archivada_en) return 'archivada';
  if (fila.vigencia_hasta && new Date(fila.vigencia_hasta) < ahora) return 'vencida';
  return 'activa';
}

app.post(
  '/api/admin/promociones',
  adminApiLimiter,
  requiereFeature('promocionesHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador'),
  asyncHandler(async (req, res) => {
    const body = req.body || {};
    const titulo = sanitizeText(body.titulo, 200);
    // Hallazgo M-01 (sonar.html): sanitizeTextoLibre() (pensado para
    // asunto/cuerpo de correo, nunca quita etiquetas) se usaba aquí por
    // error — este mensaje se pinta en HTML (campana de notificaciones
    // del portal), no en un correo. sanitizeText() sí quita etiquetas,
    // defensa en profundidad junto con escapeHtml() en portal.js.
    const mensaje = sanitizeText(body.mensaje, 500);
    if (!titulo) return res.status(400).json({ error: 'Captura un título para la promoción.' });
    if (!mensaje) return res.status(400).json({ error: 'Captura el mensaje de la promoción.' });

    const configGlobalPromo = await getConfiguracionGlobal();
    const vigencia = await parsearVigenciaHasta(body.vigenciaHasta, configGlobalPromo.zona_horaria);
    if (!vigencia.ok) return res.status(400).json({ error: vigencia.error });

    const ahora = new Date();
    const [resultado] = await pool.query(
      'INSERT INTO notificaciones_cliente (rfc, tipo, titulo, mensaje, orden_id, vigencia_hasta, creado_por, creado_en) VALUES (NULL, ?, ?, ?, NULL, ?, ?, ?)',
      ['promocion', titulo, mensaje, vigencia.valor, req.adminUser || null, ahora]
    );
    res.status(201).json({ ok: true, id: resultado.insertId, titulo, mensaje, creadoEn: ahora });
  })
);

// Historial de promociones ya enviadas — mismo alcance de perfil que
// enviarla. Incluye archivadas/vencidas (el admin necesita verlas para
// poder eliminarlas o relanzarlas).
app.get(
  '/api/admin/promociones',
  adminApiLimiter,
  requiereFeature('promocionesHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador'),
  asyncHandler(async (req, res) => {
    const [filas] = await pool.query(
      "SELECT id, titulo, mensaje, vigencia_hasta, archivada_en, creado_en FROM notificaciones_cliente WHERE tipo = 'promocion' ORDER BY creado_en DESC LIMIT 100"
    );
    const ahora = new Date();
    res.json({
      promociones: filas.map((f) => ({
        id: f.id,
        titulo: f.titulo,
        mensaje: f.mensaje,
        vigenciaHasta: f.vigencia_hasta,
        creadoEn: f.creado_en,
        estado: calcularEstadoPromocion(f, ahora),
      })),
    });
  })
);

// Archivar a mano (antes de que venza, o una sin vigencia) — mismo
// alcance de perfil que enviar/listar.
app.put(
  '/api/admin/promociones/:id/archivar',
  adminApiLimiter,
  requiereFeature('promocionesHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Identificador inválido.' });
    const [resultado] = await pool.query(
      "UPDATE notificaciones_cliente SET archivada_en = ? WHERE id = ? AND tipo = 'promocion' AND archivada_en IS NULL",
      [new Date(), id]
    );
    if (resultado.affectedRows === 0) return res.status(404).json({ error: 'Promoción no encontrada o ya estaba archivada.' });
    res.json({ ok: true });
  })
);

// Relanzar (punto en curso): reactiva una promoción archivada/vencida —
// misma fila (no duplica), vigencia nueva opcional, `creado_en` se
// actualiza a ahora para que vuelva a ordenarse arriba del historial y
// el cliente la vea como "reciente" (aunque un cliente que ya la había
// marcado leída antes no vuelve a sonar — limitación conocida de v1, el
// diff del sondeo del cliente es por id, no por reactivación).
app.put(
  '/api/admin/promociones/:id/relanzar',
  adminApiLimiter,
  requiereFeature('promocionesHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Identificador inválido.' });
    const [filas] = await pool.query("SELECT id FROM notificaciones_cliente WHERE id = ? AND tipo = 'promocion'", [id]);
    if (filas.length === 0) return res.status(404).json({ error: 'Promoción no encontrada.' });

    const configGlobalPromo = await getConfiguracionGlobal();
    const vigencia = await parsearVigenciaHasta((req.body || {}).vigenciaHasta, configGlobalPromo.zona_horaria);
    if (!vigencia.ok) return res.status(400).json({ error: vigencia.error });

    const ahora = new Date();
    await pool.query(
      'UPDATE notificaciones_cliente SET archivada_en = NULL, vigencia_hasta = ?, creado_en = ? WHERE id = ?',
      [vigencia.valor, ahora, id]
    );
    res.json({ ok: true });
  })
);

// Eliminar (punto en curso): borrado físico, a diferencia de archivar —
// terminal, con confirmación obligatoria del lado del admin (mismo
// patrón de modal que el resto del sitio).
app.delete(
  '/api/admin/promociones/:id',
  adminApiLimiter,
  requiereFeature('promocionesHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Identificador inválido.' });
    const [resultado] = await pool.query("DELETE FROM notificaciones_cliente WHERE id = ? AND tipo = 'promocion'", [id]);
    if (resultado.affectedRows === 0) return res.status(404).json({ error: 'Promoción no encontrada.' });
    res.json({ ok: true });
  })
);

// Recordatorio de pago por correo (Cuentas por cobrar, homologación con
// stitch/) — a diferencia de "Copiar recordatorio" (solo arma un texto
// para pegar a mano en WhatsApp), esto envía un correo real al cliente,
// con el mismo cascarón de marca que el resto de correos de salida
// (construirCorreoBase). Solo tiene sentido sobre una venta pendiente con
// correo — 400 explícito en los otros casos, nunca 404 genérico.
app.post(
  '/api/admin/ordenes-compra/:id/recordatorio',
  adminApiLimiter,
  requiereFeature('ventasHabilitado'),
  requiereFeature('cxcHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador', 'ventas'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Identificador inválido.' });
    const [filas] = await pool.query(
      'SELECT id, numero_compra, email, total, monto_cobrado, estado_pago, fecha_vencimiento FROM ordenes_compra WHERE id = ? AND eliminado_en IS NULL LIMIT 1',
      [id]
    );
    if (filas.length === 0) return res.status(404).json({ error: 'Venta no encontrada.' });
    const orden = filas[0];
    if (orden.estado_pago !== 'pendiente') return res.status(400).json({ error: 'Esta venta ya está pagada.' });
    if (!orden.email) return res.status(400).json({ error: 'Esta venta no tiene correo registrado.' });

    const saldo = Math.round((Number(orden.total) - Number(orden.monto_cobrado || 0)) * 100) / 100;
    const urlPortal = detectarUrlPortal(req);
    const configGlobal = await getConfiguracionGlobal();
    const colores = coloresCorreoTenant(req);

    const { html, texto, adjuntos } = construirCorreoBase({
      marca: marcaDelTenant(req),
      logoUrl: logoUrlDelTenant(req, urlPortal, configGlobal),
      colorPrimario: colores.primario,
      colorAccent: colores.acento,
      eyebrow: 'Recordatorio de pago',
      titulo: `Venta ${orden.numero_compra}`,
      filas: [
        { etiqueta: 'Total de la venta', valor: `$${Number(orden.total).toFixed(2)} MXN` },
        { etiqueta: 'Saldo pendiente', valor: `$${saldo.toFixed(2)} MXN`, destacado: true },
        ...(orden.fecha_vencimiento ? [{ etiqueta: 'Vencimiento', valor: escapeHtmlCorreo(orden.fecha_vencimiento) }] : []),
      ],
      parrafos: ['Este es un recordatorio de que tienes un saldo pendiente por esta compra. Si ya realizaste el pago, ignora este mensaje.'],
      cta: urlPortal ? { href: `${urlPortal}/login`, texto: 'Entrar al Portal' } : null,
    });

    try {
      await enviarCorreo({
        destinatario: orden.email,
        asunto: `Recordatorio de pago — Venta ${orden.numero_compra}`,
        cuerpo: texto,
        html,
        adjuntos,
      });
    } catch (err) {
      return res.status(502).json({ error: 'No se pudo enviar el recordatorio. Intenta de nuevo más tarde.' });
    }

    res.json({ ok: true });
  })
);

// Resumen financiero (Ventas, Facturado, Gastos) para la vista "Resumen
// financiero" del perfil administrador (ver PROJECT_STATE.md). Los KPIs
// del mes en curso (con tendencia vs el mes anterior) se calculan aparte
// de la gráfica: la gráfica cubre una ventana de ~6 meses hacia atrás
// (mes en curso + los 5 anteriores que tengan datos) — GROUP BY omite por
// sí solo cualquier mes sin ventas ni gastos, así que los meses previos a
// que el negocio empezara a usar el sistema nunca aparecen en cero. Todo
// agregado en
// SQL, nunca se manda una fila suelta de ordenes_compra ni de gastos al
// frontend. "Facturado" usa el mismo criterio que el ícono de la tabla de
// Ventas: existe un ticket vinculado en estatus 'listo'. "IVA Neto" no se
// puede calcular con el esquema actual (gastos no guarda desglose de IVA,
// solo el booleano iva_incluido) — el "balance" de aquí es Facturado -
// Gastos, sin pretender ser una cifra fiscal.
//
// La tarjeta "Utilidad neta del mes (ventas totales vs gastos)" (punto
// 118 de PROJECT_STATE.md) también vive aquí: subtotal_ventas suma
// o.cantidad de TODAS las ventas del mes (facturadas o no, sin join a
// tickets), iva_ventas = ventas - subtotal_ventas (dato real: total ya
// incluye el IVA por fila), y utilidad_neta = subtotal_ventas - gastos.
// Es "IVA cobrado en ventas", NO un IVA neto fiscal (los gastos no
// desglosan su propio IVA).
app.get(
  '/api/admin/resumen-financiero',
  adminApiLimiter,
  requiereFeature('resumenFinancieroHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador'),
  asyncHandler(async (req, res) => {
    const configGlobal = await getConfiguracionGlobal();
    // DOS familias de límites (ver utils/limitesPeriodo.js): `instantes`
    // para ordenes_compra.fecha_compra (DATETIME en UTC — antes se usaba
    // aquí la medianoche UTC del mes, con lo que una venta del último día
    // a partir de las 18:00 hora local se contaba en el mes siguiente) y
    // `fechas` para gastos.fecha (DATE con el calendario local).
    const { instantes, fechas } = limitesMes(configGlobal.zona_horaria);
    const { inicio, fin, inicioAnterior, finAnterior } = instantes;
    // Ventana de la gráfica: primer día del mes hace 5 meses (6 meses de
    // historia contando el mes en curso). Los KPIs de arriba siguen
    // acotados al mes actual/anterior — solo la gráfica mira hacia atrás.
    const [serieAnio, serieMes] = [Number(fechas.inicio.slice(0, 4)), Number(fechas.inicio.slice(5, 7))];
    const inicioSerieInstante = medianocheLocal(serieAnio, serieMes - 5, 1, configGlobal.zona_horaria);
    const inicioSerieFecha = cadenaFecha(serieAnio, serieMes - 5, 1);

    const [[kpiVentas]] = await pool.query(
      `SELECT
         COALESCE(SUM(CASE WHEN o.fecha_compra >= ? AND o.fecha_compra < ? THEN o.total END), 0) AS ventas,
         COALESCE(SUM(CASE WHEN o.fecha_compra >= ? AND o.fecha_compra < ? THEN o.cantidad END), 0) AS subtotal,
         COALESCE(SUM(CASE WHEN o.fecha_compra >= ? AND o.fecha_compra < ? AND o.facturado_en IS NOT NULL THEN o.total END), 0) AS facturado,
         COALESCE(SUM(CASE WHEN o.fecha_compra >= ? AND o.fecha_compra < ? AND o.facturado_en IS NOT NULL THEN o.total END), 0) AS facturado_anterior,
         COALESCE(SUM(CASE WHEN o.fecha_compra >= ? AND o.fecha_compra < ? THEN 1 END), 0) AS ops_totales,
         COALESCE(SUM(CASE WHEN o.fecha_compra >= ? AND o.fecha_compra < ? AND o.facturado_en IS NOT NULL THEN 1 END), 0) AS ops_facturadas
       FROM ordenes_compra o
       WHERE o.eliminado_en IS NULL AND o.fecha_compra >= ?`,
      [inicio, fin, inicio, fin, inicio, fin, inicioAnterior, finAnterior, inicio, fin, inicio, fin, inicioAnterior]
    );
    const [[kpiGastos]] = await pool.query(
      `SELECT
         COALESCE(SUM(CASE WHEN fecha >= ? AND fecha < ? THEN monto END), 0) AS gastos,
         COALESCE(SUM(CASE WHEN fecha >= ? AND fecha < ? THEN monto END), 0) AS gastos_anterior
       FROM gastos
       WHERE eliminado_en IS NULL AND fecha >= ?`,
      [fechas.inicio, fechas.fin, fechas.inicioAnterior, fechas.finAnterior, fechas.inicioAnterior]
    );

    const ventas = Number(kpiVentas.ventas);
    const facturado = Number(kpiVentas.facturado);
    const facturadoAnterior = Number(kpiVentas.facturado_anterior);
    const subtotalVentas = Number(kpiVentas.subtotal);
    const opsTotales = Number(kpiVentas.ops_totales);
    const opsFacturadas = Number(kpiVentas.ops_facturadas);
    const gastos = Number(kpiGastos.gastos);
    const gastosAnterior = Number(kpiGastos.gastos_anterior);

    // Tarjeta "Utilidad neta del mes (ventas totales vs gastos)" (punto
    // 118): compara el neto SIN IVA de todas las ventas contra los gastos.
    // Se redondea a 2 decimales para evitar polvo de punto flotante en la
    // resta (mismo criterio que la proyección de abajo).
    const ivaVentas = Math.round((ventas - subtotalVentas) * 100) / 100;
    const utilidadNeta = Math.round((subtotalVentas - gastos) * 100) / 100;
    // Venta mínima (punto 383): días del mes en curso, para la venta
    // mínima DIARIA de la tarjeta "Utilidad neta" — diff puro de dos
    // fechas de calendario local ('YYYY-MM-DD'), no la hora "ahora", así
    // que Date.UTC aquí es seguro (no es el gotcha de limitesPeriodo.js).
    const diasMes = Math.round(
      (new Date(`${fechas.fin}T00:00:00Z`) - new Date(`${fechas.inicio}T00:00:00Z`)) / 86400000
    );

    // Sin datos del mes anterior para comparar, no se inventa una
    // tendencia (mismo criterio que aplicarTendencia() en admin.js para
    // los KPIs de tickets de la vista "Inicio").
    const calcularTendencia = (actual, anterior) => {
      if (anterior === 0) return actual > 0 ? null : 0;
      return Math.round(((actual - anterior) / anterior) * 100);
    };

    // Gráfica: ventana de ~6 meses hacia atrás (inicioSerie) — GROUP BY
    // solo devuelve meses que sí tuvieron al menos una fila, así que un
    // mes vacío simplemente no aparece (sin necesidad de filtrarlo aparte).
    const [filasVentasSerie] = await pool.query(
      `SELECT DATE_FORMAT(o.fecha_compra, '%Y-%m') AS mes,
         SUM(o.total) AS ventas,
         SUM(o.cantidad) AS subtotal,
         SUM(CASE WHEN o.facturado_en IS NOT NULL THEN o.total ELSE 0 END) AS facturado
       FROM ordenes_compra o
       WHERE o.eliminado_en IS NULL AND o.fecha_compra >= ?
       GROUP BY DATE_FORMAT(o.fecha_compra, '%Y-%m')`,
      [inicioSerieInstante]
    );
    const [filasGastosSerie] = await pool.query(
      `SELECT DATE_FORMAT(fecha, '%Y-%m') AS mes, SUM(monto) AS gastos
       FROM gastos
       WHERE eliminado_en IS NULL AND fecha >= ?
       GROUP BY DATE_FORMAT(fecha, '%Y-%m')`,
      [inicioSerieFecha]
    );

    const mapaVentasSerie = new Map(filasVentasSerie.map((f) => [f.mes, f]));
    const mapaGastosSerie = new Map(filasGastosSerie.map((f) => [f.mes, Number(f.gastos)]));
    const llavesMeses = [...new Set([...mapaVentasSerie.keys(), ...mapaGastosSerie.keys()])].sort();
    // utilidad_neta por mes usa la MISMA fórmula que la tarjeta "Utilidad
    // neta del mes" (punto 118): subtotal de ventas (todas, sin IVA) menos
    // gastos — así el último punto de "Utilidad neta mensual" siempre
    // coincide con el KPI grande de arriba, sin una segunda definición de
    // "utilidad" en la misma pantalla (antes esta gráfica era "Balance
    // acumulado" = suma corrida de Facturado-Gastos, ver PROJECT_STATE.md).
    const serie = llavesMeses.map((llave) => {
      const v = mapaVentasSerie.get(llave);
      const subtotal = v ? Number(v.subtotal) : 0;
      const gastosMes = mapaGastosSerie.get(llave) || 0;
      return {
        mes: etiquetaMes(llave),
        ventas: v ? Number(v.ventas) : 0,
        subtotal,
        facturado: v ? Number(v.facturado) : 0,
        gastos: gastosMes,
        utilidad_neta: Math.round((subtotal - gastosMes) * 100) / 100,
      };
    });

    // Distribución de gastos por categoría del mes en curso (para la
    // dona de "Distribución de gastos" del segmento BI). Se manda el slug
    // crudo, no la etiqueta en español — el frontend ya tiene su propio
    // mapa de etiquetas (etiquetaCategoriaGasto en admin.js), mismo
    // criterio que la lista de gastos.
    const [filasGastosCategoria] = await pool.query(
      `SELECT categoria, SUM(monto) AS monto, COUNT(*) AS cantidad,
              SUM(CASE WHEN tiene_factura = 1 THEN 1 ELSE 0 END) AS con_comprobante
         FROM gastos
        WHERE eliminado_en IS NULL AND fecha >= ? AND fecha < ?
        GROUP BY categoria
        ORDER BY monto DESC`,
      [fechas.inicio, fechas.fin]
    );
    // Mes anterior por categoría, para la Variación MoM real del modal
    // ampliado (homologado con stitch/..._ux_redesign, columna "Variación
    // MoM" de la tabla — antes era un % fijo inventado en el mockup).
    const [filasGastosCategoriaAnterior] = await pool.query(
      `SELECT categoria, SUM(monto) AS monto
         FROM gastos
        WHERE eliminado_en IS NULL AND fecha >= ? AND fecha < ?
        GROUP BY categoria`,
      [fechas.inicioAnterior, fechas.finAnterior]
    );
    const mapaGastosCategoriaAnterior = new Map(filasGastosCategoriaAnterior.map((f) => [f.categoria, Number(f.monto)]));
    const mapaTipoCategoria = await mapaTipoPorCategoria();

    // Gastos sin comprobante fiscal del mes — mismo campo real
    // `tiene_factura` que ya usa la vista Gastos (filtro "Comprobante"),
    // reutilizado aquí para la caja de sugerencia honesta del modal
    // ampliado (equivalente a "ventas sin facturar" pero del lado de
    // Gastos).
    const [[kpiGastosSinComprobante]] = await pool.query(
      `SELECT COALESCE(SUM(CASE WHEN tiene_factura = 0 THEN monto END), 0) AS monto,
              COALESCE(SUM(CASE WHEN tiene_factura = 0 THEN 1 END), 0) AS cantidad
         FROM gastos
        WHERE eliminado_en IS NULL AND fecha >= ? AND fecha < ?`,
      [fechas.inicio, fechas.fin]
    );

    // Top 5 proveedores de gasto del mes en curso — dato accionable real
    // (columna `proveedor`, texto libre capturado en el alta del gasto);
    // se excluyen los gastos sin proveedor capturado. `categoria_top` es
    // la categoría más frecuente de ESE proveedor en el mes (un proveedor
    // real puede tener gastos en más de una categoría — se muestra la
    // dominante, no todas, mismo criterio que "Mayor egreso").
    const [filasTopProveedores] = await pool.query(
      `SELECT proveedor, SUM(monto) AS monto,
         (SELECT g2.categoria FROM gastos g2
           WHERE g2.eliminado_en IS NULL AND g2.fecha >= ? AND g2.fecha < ?
             AND g2.proveedor = g.proveedor
           GROUP BY g2.categoria ORDER BY COUNT(*) DESC, SUM(g2.monto) DESC LIMIT 1) AS categoria_top
         FROM gastos g
        WHERE eliminado_en IS NULL AND fecha >= ? AND fecha < ?
          AND proveedor IS NOT NULL AND proveedor <> ''
        GROUP BY proveedor
        ORDER BY monto DESC
        LIMIT 5`,
      [fechas.inicio, fechas.fin, fechas.inicio, fechas.fin]
    );

    // Proyección de ventas de los próximos 2 meses: estimación estadística
    // simple (promedio del cambio mes a mes de los últimos 3 meses
    // CERRADOS, extendido hacia adelante), NO un pronóstico financiero —
    // se etiqueta como tal en el frontend. Sin al menos 3 meses cerrados
    // para calcular una tendencia, no se inventa nada (mismo criterio que
    // calcularTendencia() de arriba con el mes anterior).
    //
    // Bug real corregido (2026-09-02, reportado por el usuario tras un
    // cierre mensual): el mes EN CURSO (parcial — recién empieza) se
    // trataba como un mes cerrado más al calcular la tendencia. Los
    // primeros días de cualquier mes, eso compara "2 días de ventas" con
    // meses completos anteriores y hunde la proyección a $0 de forma
    // artificial — el bug se nota más justo después de un cierre porque
    // es cuando el mes en curso está más incompleto. La gráfica de barras
    // (serie_mensual) SIGUE mostrando el mes en curso con su dato real
    // parcial — eso es correcto, solo la tendencia lo excluye.
    let proyeccionVentas = null;
    // "YYYY-MM" del mes en curso — sale del calendario local (fechas.inicio),
    // no de getUTCMonth() sobre un instante: cerca del cambio de horario la
    // medianoche local del día 1 puede caer en el mes UTC anterior.
    const mesActualLlave = fechas.inicio.slice(0, 7);
    const mesesCerrados = llavesMeses.filter((llave) => llave !== mesActualLlave);
    if (mesesCerrados.length >= 3) {
      const ultimasLlaves = mesesCerrados.slice(-3);
      const ultimosValores = ultimasLlaves.map((llave) => Number(mapaVentasSerie.get(llave)?.ventas || 0));
      const promedioDelta = ((ultimosValores[1] - ultimosValores[0]) + (ultimosValores[2] - ultimosValores[1])) / 2;
      const ultimoValor = ultimosValores[2];
      // Ancla de las ETIQUETAS: el último mes con CUALQUIER dato (mismo
      // criterio de siempre, `llavesMeses`, no `mesesCerrados`) — puede
      // ser el mes en curso (caso normal: hay actividad hoy) o uno
      // anterior (caso raro: cero actividad todavía este mes). Solo el
      // NÚMERO sale de la tendencia de meses cerrados; el desfase entre
      // el ancla de etiqueta y el último mes cerrado usado en la
      // tendencia se compensa abajo (normalmente 1 salto más).
      const ultimaLlave = llavesMeses[llavesMeses.length - 1];
      const [anioAncla, mesAncla] = ultimaLlave.split('-').map(Number);
      const [anioUltimoCerrado, mesUltimoCerrado] = ultimasLlaves[2].split('-').map(Number);
      proyeccionVentas = [1, 2].map((n) => {
        const fechaProyectada = new Date(Date.UTC(anioAncla, mesAncla - 1 + n, 1));
        const llaveProyectada = `${fechaProyectada.getUTCFullYear()}-${String(fechaProyectada.getUTCMonth() + 1).padStart(2, '0')}`;
        const mesesDesdeUltimoCerrado =
          (fechaProyectada.getUTCFullYear() * 12 + fechaProyectada.getUTCMonth()) -
          (anioUltimoCerrado * 12 + (mesUltimoCerrado - 1));
        return {
          mes: etiquetaMes(llaveProyectada),
          ventas: Math.max(0, Math.round((ultimoValor + promedioDelta * mesesDesdeUltimoCerrado) * 100) / 100),
        };
      });
    }

    // "Gastos Variables/Flexibles" (KPI del modal ampliado): suma de las
    // categorías con tipo='variable' (categorias_gastos.tipo, editable
    // desde el panel "✏️ Categorías") — categorías sin fila en el mapa
    // (no debería pasar, pero por seguridad) cuentan como variable, mismo
    // default que la columna en MySQL.
    let gastosVariables = 0;
    for (const f of filasGastosCategoria) {
      if ((mapaTipoCategoria.get(f.categoria) || 'variable') === 'variable') {
        gastosVariables += Number(f.monto);
      }
    }

    res.json({
      mes_actual: {
        ventas,
        facturado,
        ventas_sin_facturar: ventas - facturado,
        gastos,
        balance: facturado - gastos,
        subtotal_ventas: subtotalVentas,
        iva_ventas: ivaVentas,
        utilidad_neta: utilidadNeta,
        dias_mes: diasMes,
        ops_totales: opsTotales,
        ops_facturadas: opsFacturadas,
        ops_sin_facturar: opsTotales - opsFacturadas,
        gastos_variables: Math.round(gastosVariables * 100) / 100,
        gastos_sin_comprobante: Number(kpiGastosSinComprobante.monto),
        gastos_sin_comprobante_cantidad: Number(kpiGastosSinComprobante.cantidad),
      },
      tendencia: {
        facturado: calcularTendencia(facturado, facturadoAnterior),
        gastos: calcularTendencia(gastos, gastosAnterior),
      },
      serie_mensual: serie,
      gastos_por_categoria: filasGastosCategoria.map((f) => {
        const montoAnterior = mapaGastosCategoriaAnterior.get(f.categoria) || 0;
        return {
          categoria: f.categoria,
          monto: Number(f.monto),
          cantidad: Number(f.cantidad),
          con_comprobante: Number(f.con_comprobante),
          tipo: mapaTipoCategoria.get(f.categoria) || 'variable',
          variacion_mom: montoAnterior > 0 ? Math.round(((Number(f.monto) - montoAnterior) / montoAnterior) * 1000) / 10 : null,
        };
      }),
      top_proveedores: filasTopProveedores.map((f) => ({ proveedor: f.proveedor, monto: Number(f.monto), categoria: f.categoria_top || null })),
      proyeccion_ventas: proyeccionVentas,
    });
  })
);

// ---------- Modo dashboard: preferencias de layout por usuario ----------
//
// Cada usuario administrador puede reorganizar y redimensionar las
// tarjetas de una vista ("Modo dashboard" en el frontend) y su layout se
// guarda en preferencias_dashboard, por usuario y por vista, para
// restaurarse en su próximo ingreso. El layout se valida SIEMPRE contra
// una whitelist cerrada de elementos conocidos por vista: nunca se confía
// en IDs ni coordenadas arbitrarias del cliente (máximo un elemento por
// id, span entero acotado). Sin FK a usuarios a propósito: las cuentas
// "super" que entran por ADMIN_USERS o la cuenta de respaldo "admin" no
// existen en la tabla usuarios y también deben poder guardar layout.
// La auditoría de estos PUT/DELETE ya queda cubierta por el middleware
// global de accesos administrativos (solo omite GET).
const VISTAS_DASHBOARD = {
  'resumen-financiero': {
    elementos: [
      'kpi-facturado',
      'kpi-gastos',
      'kpi-balance',
      'kpi-sin-facturar',
      'utilidad',
      'ventas-facturado-gastos',
      'gastos-categoria',
      'facturacion',
      'balance-acumulado',
      'proyeccion',
      'proveedores',
      'cobranza',
      // Punto 508, Segmento 4: 6 tarjetas nuevas, gateadas por
      // pedidosHabilitado del lado del cliente (ver DASHBOARD_TARJETAS en
      // admin.js) — esta whitelist solo valida FORMA de un layout
      // guardado, nunca decide visibilidad por plan.
      'pedidos-pipeline',
      'pedidos-ingreso-proyectado',
      'pedidos-tasa-conversion',
      'pedidos-ciclo-promedio',
      'pedidos-valor-perdido',
      'pedidos-saldo-cxc',
    ],
    spanMin: 3,
    spanMax: 12,
    // Alto libre en píxeles (resize vertical, pedido por el usuario junto
    // al resize de ancho ya existente) — rango generoso para que una
    // tarjeta chica (KPI) y una con tabla larga (modal aparte, esto es
    // solo la vista embebida) quepan ambas; sin `height` en el item se
    // queda en alto automático (comportamiento de siempre).
    heightMin: 160,
    heightMax: 900,
  },
};

// Normaliza/valida un layout del cliente contra la whitelist de la vista.
// Devuelve el arreglo limpio [{id, span, height?}] o null si algo no
// cuadra — un layout parcialmente válido se rechaza completo para que el
// frontend nunca guarde a medias. `height` es opcional (ausente = alto
// automático); si viene, debe ser un entero dentro del rango de la vista.
function validarLayoutDashboard(configVista, layout) {
  if (!Array.isArray(layout) || layout.length === 0 || layout.length > configVista.elementos.length) {
    return null;
  }
  const vistos = new Set();
  const limpio = [];
  for (const item of layout) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return null;
    if (!configVista.elementos.includes(item.id) || vistos.has(item.id)) return null;
    if (!Number.isInteger(item.span) || item.span < configVista.spanMin || item.span > configVista.spanMax) {
      return null;
    }
    if (item.height !== undefined && item.height !== null) {
      if (!Number.isInteger(item.height) || item.height < configVista.heightMin || item.height > configVista.heightMax) {
        return null;
      }
    }
    vistos.add(item.id);
    const limpioItem = { id: item.id, span: item.span };
    if (item.height !== undefined && item.height !== null) limpioItem.height = item.height;
    limpio.push(limpioItem);
  }
  return limpio;
}

app.get(
  '/api/admin/preferencias-dashboard/:vista',
  adminApiLimiter,
  requireAdminAuth,
  requireAdminArea('administrador'),
  asyncHandler(async (req, res) => {
    const configVista = VISTAS_DASHBOARD[req.params.vista];
    if (!configVista) {
      return res.status(404).json({ error: 'Vista no encontrada.' });
    }
    const [filas] = await pool.query(
      'SELECT layout_json FROM preferencias_dashboard WHERE usuario = ? AND vista = ?',
      [req.adminUser, req.params.vista]
    );
    if (filas.length === 0) {
      return res.json({ layout: null });
    }
    let layout = filas[0].layout_json;
    if (typeof layout === 'string') {
      try {
        layout = JSON.parse(layout);
      } catch (err) {
        layout = null;
      }
    }
    if (!Array.isArray(layout)) {
      return res.json({ layout: null });
    }
    // Defensa en profundidad: aunque la fila venga de nuestra propia BD,
    // solo se devuelven elementos de la whitelist vigente — si una vista
    // cambió sus tarjetas, un layout viejo no debe romper al frontend.
    res.json({ layout: validarLayoutDashboard(configVista, layout) });
  })
);

app.put(
  '/api/admin/preferencias-dashboard/:vista',
  adminApiLimiter,
  requireAdminAuth,
  requireAdminArea('administrador'),
  asyncHandler(async (req, res) => {
    const configVista = VISTAS_DASHBOARD[req.params.vista];
    if (!configVista) {
      return res.status(404).json({ error: 'Vista no encontrada.' });
    }
    const layout = validarLayoutDashboard(configVista, req.body ? req.body.layout : undefined);
    if (!layout) {
      return res.status(400).json({ error: 'Layout inválido.' });
    }
    await pool.query(
      `INSERT INTO preferencias_dashboard (usuario, vista, layout_json, actualizado_en)
       VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE layout_json = VALUES(layout_json), actualizado_en = VALUES(actualizado_en)`,
      [req.adminUser, req.params.vista, JSON.stringify(layout), new Date()]
    );
    res.json({ ok: true, layout });
  })
);

app.delete(
  '/api/admin/preferencias-dashboard/:vista',
  adminApiLimiter,
  requireAdminAuth,
  requireAdminArea('administrador'),
  asyncHandler(async (req, res) => {
    const configVista = VISTAS_DASHBOARD[req.params.vista];
    if (!configVista) {
      return res.status(404).json({ error: 'Vista no encontrada.' });
    }
    await pool.query('DELETE FROM preferencias_dashboard WHERE usuario = ? AND vista = ?', [
      req.adminUser,
      req.params.vista,
    ]);
    res.json({ ok: true });
  })
);

// Reenvía el correo de confirmación (el "ticket") de una orden de compra
// ya registrada, al mismo correo asociado. A diferencia del envío
// original (fire-and-forget al crear la orden, ver POST
// /api/admin/ordenes-compra), aquí SÍ se espera el resultado y se
// reporta de vuelta al admin — reenviar el correo es la razón de ser de
// esta acción, así que un fallo silencioso no tendría sentido aquí.
app.post(
  '/api/admin/ordenes-compra/:id/reenviar-correo',
  adminApiLimiter,
  requiereFeature('ventasHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador', 'ventas'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ error: 'Identificador inválido.' });
    }

    const [filas] = await pool.query('SELECT * FROM ordenes_compra WHERE id = ? AND eliminado_en IS NULL', [id]);
    const orden = filas[0];
    if (!orden) {
      return res.status(404).json({ error: 'Venta no encontrada.' });
    }

    // Ventas registradas sin correo (modalidad "Imprimir ticket") no
    // tienen a quién reenviar — aquí es donde se les asigna uno por
    // primera vez. El correo mandado en el body SOLO se usa/guarda si la
    // venta todavía no tiene uno; si ya tiene, se ignora y se reenvía al
    // que ya estaba (mismo comportamiento de siempre).
    let email = orden.email;
    let tieneConstancia = null;
    if (!email) {
      const emailCapturado = sanitizeText(req.body && req.body.email, 200).toLowerCase();
      if (!emailCapturado || !isValidEmail(emailCapturado)) {
        return res.status(400).json({ error: 'Captura un correo electrónico válido para esta venta.' });
      }
      email = emailCapturado;
      const [registrosCoincidentes] = await pool.query(
        'SELECT id FROM registros WHERE email = ? AND eliminado_en IS NULL LIMIT 1',
        [email]
      );
      tieneConstancia = registrosCoincidentes.length > 0;
      const ahoraAsignacion = new Date();
      ahoraAsignacion.setMilliseconds(0);
      await pool.query('UPDATE ordenes_compra SET email = ?, actualizado_en = ? WHERE id = ?', [
        email,
        ahoraAsignacion,
        id,
      ]);
    }

    const configGlobal = await getConfiguracionGlobal();
    const fechaFormateada = formatearFechaHoraMexico(
      new Date(`${String(orden.fecha_compra).replace(' ', 'T')}Z`),
      configGlobal.zona_horaria
    );

    try {
      const marcaTenantReenvio = marcaDelTenant(req);
      const marcaLogoUrlReenvio = req.tenant && req.tenant.marcaLogoUrl;
      const urlPortalReenvio = detectarUrlPortal(req);
      await enviarCorreoOrdenCompra({
        numeroCompra: orden.numero_compra,
        fechaFormateada,
        concepto: orden.concepto,
        cantidad: Number(orden.cantidad),
        ivaPorcentaje: Number(orden.iva_porcentaje),
        total: Number(orden.total),
        email,
        urlPortal: urlPortalReenvio,
        logoUrl: marcaLogoUrlReenvio ? `${urlPortalReenvio}${marcaLogoUrlReenvio}` : configGlobal.logo_url,
        marca: marcaTenantReenvio,
      });
    } catch (err) {
      // M-16 (sonar_1.1.html, 2026-10-19): el mensaje crudo de SMTP puede
      // traer host/banner/detalle de autenticación del cliente de correo
      // — nunca al cliente, mismo criterio ya aplicado al resto de la
      // Fase 2.
      console.error('No se pudo reenviar el correo:', err.message);
      return res.status(502).json({ error: 'No se pudo reenviar el correo.' });
    }

    res.json({
      ok: true,
      mensaje: `Correo reenviado a ${email}.`,
      email,
      tiene_constancia: tieneConstancia,
    });
  })
);

// Elimina una orden de compra (borrado físico, sin papelera — mismo
// criterio que ya usa la limpieza automática por retención, ver
// utils/ticketsCleanup.js: el reporte generado aquí abajo ES el respaldo
// permanente, no una fila que se pueda restaurar). Antes de borrar,
// genera y (si hay un correo de reportes configurado en "Configuraciones
// globales") envía un reporte con la información de esta orden — mismo
// mecanismo y mismo correo destino que ya usa el borrado automático, solo
// que aquí es un reporte de un solo item y tipo "manual". Si el reporte
// falla al generarse/guardarse, la orden NO se borra (a diferencia de la
// limpieza automática por lotes, aquí es una sola orden a propósito
// elegida por el administrador — perder su respaldo sin avisar sería
// peor que dejarla sin borrar).
app.delete(
  '/api/admin/ordenes-compra/:id',
  adminApiLimiter,
  requiereFeature('ventasHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador', 'ventas'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ error: 'Identificador inválido.' });
    }

    const [filas] = await pool.query('SELECT * FROM ordenes_compra WHERE id = ? AND eliminado_en IS NULL', [id]);
    const orden = filas[0];
    if (!orden) {
      return res.status(404).json({ error: 'Venta no encontrada.' });
    }

    let resultadoReporte;
    try {
      const item = ordenAItemReporte(orden);
      const coloresReporte = coloresCorreoTenant(req);
      resultadoReporte = await generarYEnviarReporte({
        tipo: 'manual',
        items: [item],
        rangoInicio: orden.creado_en,
        rangoFin: orden.creado_en,
        marca: marcaDelTenant(req),
        urlPortal: detectarUrlPortal(req),
        marcaLogoUrlTenant: req.tenant && req.tenant.marcaLogoUrl,
        colorPrimario: coloresReporte.primario,
        colorAccent: coloresReporte.acento,
      });
    } catch (err) {
      // M-16 (sonar_1.1.html, 2026-10-19): mismo criterio que arriba —
      // nunca el detalle crudo de la excepción al cliente.
      console.error('No se pudo generar el reporte antes de eliminar:', err.message);
      return res.status(502).json({ error: 'No se pudo generar el reporte antes de eliminar.' });
    }

    // D8: si la venta tenía un producto y ese producto sigue existiendo
    // (no está en la papelera de Inventarios), reingresa las unidades
    // antes de borrar — la venta ya no existe, pero el movimiento de
    // salida original nunca se borra (§14), así que esto es un
    // compensatorio nuevo (`devolucion_cliente`), no una corrección del
    // movimiento viejo. Si el producto ya no existe, no hay a dónde
    // reingresar — se omite en silencio y la venta se borra igual (el
    // dato ya es histórico y el producto fue un borrado consciente
    // aparte, no algo que esta ruta deba bloquear).
    if (orden.producto_id && orden.producto_cantidad) {
      const productoDeLaVenta = await obtenerProductoPorId(orden.producto_id);
      if (productoDeLaVenta && productoDeLaVenta.tipo === 'producto') {
        const almacenIdReingreso = await obtenerAlmacenDefectoId();
        const resultadoReingreso = await registrarMovimiento({
          productoId: orden.producto_id,
          almacenId: almacenIdReingreso,
          tipo: 'devolucion_cliente',
          cantidad: Number(orden.producto_cantidad),
          documentoOrigen: orden.numero_compra,
          motivo: 'Venta eliminada — reingreso automático',
          usuario: req.adminUser,
        });
        if (resultadoReingreso.error) {
          console.error(
            `No se pudo reingresar producto_id=${orden.producto_id} al eliminar la venta ${orden.numero_compra}:`,
            resultadoReingreso
          );
          return res.status(409).json({
            error: resultadoReingreso.error,
            mensaje: 'No se pudo reingresar el producto al inventario; la venta no se eliminó.',
          });
        }
      }
    }

    // Segmento A: mismo reingreso, pero por cada línea de orden_productos
    // (0, 1 o varias) en vez de una sola columna. Si alguna línea no se
    // puede reingresar, la venta no se elimina — igual que el caso de
    // arriba, para no perder trazabilidad de stock a medias.
    const [lineasDeLaVenta] = await pool.query(
      'SELECT producto_id, cantidad FROM orden_productos WHERE orden_id = ?',
      [id]
    );
    if (lineasDeLaVenta.length > 0) {
      const almacenIdReingreso = await obtenerAlmacenDefectoId();
      for (const linea of lineasDeLaVenta) {
        // eslint-disable-next-line no-await-in-loop
        const productoDeLaLinea = await obtenerProductoPorId(linea.producto_id);
        if (!productoDeLaLinea || productoDeLaLinea.tipo !== 'producto') continue;
        // eslint-disable-next-line no-await-in-loop
        const resultadoReingreso = await registrarMovimiento({
          productoId: linea.producto_id,
          almacenId: almacenIdReingreso,
          tipo: 'devolucion_cliente',
          cantidad: Number(linea.cantidad),
          documentoOrigen: orden.numero_compra,
          motivo: 'Venta eliminada — reingreso automático',
          usuario: req.adminUser,
        });
        if (resultadoReingreso.error) {
          console.error(
            `No se pudo reingresar producto_id=${linea.producto_id} al eliminar la venta ${orden.numero_compra}:`,
            resultadoReingreso
          );
          return res.status(409).json({
            error: resultadoReingreso.error,
            mensaje: 'No se pudo reingresar el producto al inventario; la venta no se eliminó.',
          });
        }
      }
    }

    await pool.query('DELETE FROM orden_productos WHERE orden_id = ?', [id]);
    await pool.query('DELETE FROM ordenes_compra WHERE id = ?', [id]);

    res.json({
      ok: true,
      mensaje: resultadoReporte.correoEnviado
        ? `Venta ${orden.numero_compra} eliminada. Reporte enviado a ${resultadoReporte.correoDestino}.`
        : `Venta ${orden.numero_compra} eliminada. El reporte se guardó, pero no hay un correo de reportes configurado — nada se envió.`,
      correoEnviado: resultadoReporte.correoEnviado,
      correoDestino: resultadoReporte.correoDestino,
    });
  })
);

// ---------- Pedidos (kanban de pre-ventas/cotizaciones — Punto 508) ----------
// Un pedido NUNCA es ingreso ni por cobrar: vive en su propia tabla,
// nunca toca ordenes_compra/CxC/Resumen financiero/Auditoría mientras no
// llegue a 'entregado'. Ahí se vuelve una venta real a través del mismo
// POST /api/admin/ordenes-compra de siempre (el frontend lo llama
// directo, sin pasar por aquí, para reutilizar 100% de esa lógica ya
// probada) — PUT /api/admin/pedidos/:id/convertir solo vincula los 2
// registros DESPUÉS de que esa venta ya existe, mismo patrón que
// folios_conciliacion.orden_compra_id (se rellena después, nunca antes).
// Gate: Pedidos depende de Ventas (igual que CxC) — AND por composición
// normal de 2 requiereFeature(), siempre antes de requireAdminAuth.

const ESTADOS_PEDIDO_LATERALES = ['pedido', 'progreso', 'confirmar'];

function generarNumeroPedido(id) {
  return `PED-${String(id).padStart(6, '0')}`;
}

function generarFolioDevolucion(id) {
  return `DEV-${String(id).padStart(6, '0')}`;
}

// Punto 508, Segmento 3: registra CADA cambio de etapa — es lo único que
// permite calcular después un promedio REAL de tiempo por etapa/ciclo
// completo (ver GET /api/admin/pedidos/reportes/resumen), en vez de solo
// una foto de la etapa actual.
async function registrarHistorialPedido(pedidoId, estadoAnterior, estadoNuevo, fecha) {
  await pool.query(
    'INSERT INTO pedido_historial (pedido_id, estado_anterior, estado_nuevo, creado_en) VALUES (?, ?, ?, ?)',
    [pedidoId, estadoAnterior, estadoNuevo, fecha]
  );
}

// A diferencia de ordenes_compra (donde creado_por NUNCA se expone, punto
// 320/322 — ahí es solo para reportes/aclaraciones), aquí SÍ se expone
// como "vendedor": el kanban de Pedidos necesita mostrar carga de trabajo
// por persona a propósito (uno de los reportes aprobados).
function filaPedidoPublica(p) {
  return {
    id: p.id,
    numero_pedido: p.numero_pedido,
    tipo: p.tipo,
    concepto: p.concepto,
    cantidad: p.cantidad,
    descuento_porcentaje: p.descuento_porcentaje,
    email: p.email,
    nombre_cliente_manual: p.nombre_cliente_manual,
    producto_id: p.producto_id,
    producto_cantidad: p.producto_cantidad,
    producto_sku: p.producto_sku,
    producto_nombre: p.producto_nombre,
    proveedor_pedido: p.proveedor_pedido,
    fecha_estimada_llegada: p.fecha_estimada_llegada,
    estado: p.estado,
    estado_actualizado_en: p.estado_actualizado_en,
    motivo_cancelacion: p.motivo_cancelacion,
    convertido_a_orden_id: p.convertido_a_orden_id,
    convertido_en: p.convertido_en,
    vendedor: p.creado_por,
    creado_en: p.creado_en,
  };
}

// Validación compartida por POST (crear) y PUT (editar) — mismo criterio
// que las validaciones de ordenes_compra, pero sin exigir correo/nombre
// (mismo criterio diferido del punto 507: no se endurece aquí una regla
// que tampoco se endureció en Ventas). Sin inventario: un pedido no
// aparta stock (decisión de alcance, punto 508) — producto_id es solo
// descriptivo, para precargar la venta real al convertir.
async function validarDatosPedido(body) {
  // Punto 508, rediseño "panel dividido": clasificación explícita, nunca
  // obligatoria del lado del cliente (clientes viejos que no la manden
  // siguen cayendo en 'cotizacion', mismo default que la columna en BD —
  // coincide con la filosofía original del módulo, "se trata como
  // cotización").
  let tipo = 'cotizacion';
  if (body.tipo !== undefined && body.tipo !== null && body.tipo !== '') {
    if (body.tipo !== 'cotizacion' && body.tipo !== 'pedido') {
      return { error: 'Tipo de registro inválido.' };
    }
    tipo = body.tipo;
  }
  // Multi-producto (punto en curso, pedido explícito del usuario: "que
  // se puedan agregar más de 1 [producto], para que sea lo más fiel a
  // registrar ventas, que haga la suma"). Con `productos` (arreglo) en
  // el body, el concepto/monto de texto libre de siempre se CALCULA
  // solo a partir de las líneas — mismo formato exacto que ya arma
  // Registrar venta (`frontend/admin.js:textoProductoOrden()`:
  // "N x Concepto ($X.XX c/u)" por línea) para que el mismo parser que
  // ya existe (`parsearProductoDeLinea()`) pueda reconstruir la lista en
  // cualquier pantalla que lo necesite, sin inventar un formato nuevo.
  // Sin `productos[]` en el body, el camino de un solo concepto/monto de
  // texto libre sigue intacto (retrocompatible con pedidos ya creados en
  // cualquiera de los 9 giros antes de este punto).
  let concepto;
  let cantidad;
  let productos = null;
  if (Array.isArray(body.productos) && body.productos.length > 0) {
    if (body.productos.length > 50) {
      return { error: 'Un pedido admite máximo 50 productos.' };
    }
    productos = [];
    let sumaTotal = 0;
    for (const linea of body.productos) {
      const descripcionLinea = sanitizeText(linea && linea.descripcion, 255);
      if (!descripcionLinea) {
        return { error: 'Cada producto necesita una descripción.' };
      }
      const cantidadLinea = Number(linea && linea.cantidad);
      if (!Number.isFinite(cantidadLinea) || cantidadLinea <= 0) {
        return { error: `La cantidad de "${descripcionLinea}" debe ser un número mayor a cero.` };
      }
      const precioLinea = Number(linea && linea.precio_unitario);
      if (!Number.isFinite(precioLinea) || precioLinea < 0) {
        return { error: `El precio unitario de "${descripcionLinea}" no es válido.` };
      }
      let productoIdLinea = null;
      if (linea && linea.producto_id !== undefined && linea.producto_id !== null && linea.producto_id !== '') {
        const idCandidato = Number(linea.producto_id);
        if (!Number.isInteger(idCandidato)) {
          return { error: `Producto inválido en la línea "${descripcionLinea}".` };
        }
        const producto = await obtenerProductoPorId(idCandidato);
        if (!producto) {
          return { error: `El producto "${descripcionLinea}" ya no existe.` };
        }
        // Mismo candado que ya usa el inventario real (Punto 175) —
        // aplica igual sin importar el giro: un producto de conteo
        // (pieza/caja/bulto) nunca admite decimales, uno de medida
        // continua (litro/kilo/metro, típico en materiaprima/
        // refaccionaria) sí.
        if (!producto.permite_decimales && !Number.isInteger(cantidadLinea)) {
          return { error: `"${descripcionLinea}" se vende por pieza — la cantidad debe ser un número entero.` };
        }
        if (producto.cantidad_minima_pedido !== null && producto.cantidad_minima_pedido !== undefined) {
          const minimo = Number(producto.cantidad_minima_pedido);
          if (cantidadLinea < minimo) {
            return { error: `La cantidad mínima de pedido para "${descripcionLinea}" es ${minimo}.` };
          }
        }
        productoIdLinea = producto.id;
      }
      const subtotalLinea = Math.round(cantidadLinea * precioLinea * 100) / 100;
      sumaTotal = Math.round((sumaTotal + subtotalLinea) * 100) / 100;
      productos.push({ productoId: productoIdLinea, descripcion: descripcionLinea, cantidad: cantidadLinea, precioUnitario: precioLinea });
    }
    if (sumaTotal <= 0) {
      return { error: 'El total del pedido debe ser mayor a cero.' };
    }
    concepto = productos.map((p) => `${p.cantidad} x ${p.descripcion} ($${p.precioUnitario.toFixed(2)} c/u)`).join('\n');
    cantidad = sumaTotal;
  } else {
    concepto = sanitizeText(body.concepto, 255);
    if (!concepto) {
      return { error: 'El concepto del pedido es obligatorio.' };
    }
    cantidad = Number(body.cantidad);
    if (!Number.isFinite(cantidad) || cantidad <= 0) {
      return { error: 'El monto estimado debe ser un número mayor a cero.' };
    }
  }
  let descuentoPorcentaje = null;
  if (body.descuento_porcentaje !== undefined && body.descuento_porcentaje !== null && body.descuento_porcentaje !== '') {
    const pct = Number(body.descuento_porcentaje);
    if (!Number.isFinite(pct) || pct <= 0 || pct >= 100) {
      return { error: 'El descuento debe ser un porcentaje mayor a 0 y menor a 100.' };
    }
    descuentoPorcentaje = pct;
  }
  const emailCapturado = sanitizeText(body.email, 200).toLowerCase();
  let email = null;
  if (emailCapturado) {
    if (!isValidEmail(emailCapturado)) {
      return { error: 'Captura un correo electrónico válido.' };
    }
    email = emailCapturado;
  }
  const nombreClienteManual = sanitizeText(body.nombre_cliente_manual, 200) || null;
  // Cantidad (punto 508, rediseño "panel dividido"): antes solo existía
  // ligada a un producto del catálogo ("Cantidad estimada", escondida
  // hasta elegir uno) — ahora es un campo general, siempre presente,
  // para el alta manual también (menos clics, pedido explícito del
  // usuario). Default 1 si no se manda; sigue viviendo en la misma
  // columna `producto_cantidad`, ya no exclusiva de cuando hay producto.
  // Con `productos[]` (nuevo, multi-producto) estos 2 campos singulares
  // quedan en sus defaults y sin validar — el detalle real por línea ya
  // vive en `pedido_productos` (ver POST/PUT de abajo), nunca se mezclan
  // los 2 mecanismos en el mismo pedido.
  let productoCantidad = 1;
  let productoId = null;
  if (!productos) {
    if (body.producto_cantidad !== undefined && body.producto_cantidad !== null && body.producto_cantidad !== '') {
      const unidades = Number(body.producto_cantidad);
      if (!Number.isFinite(unidades) || unidades <= 0) {
        return { error: 'La cantidad debe ser un número mayor a cero.' };
      }
      productoCantidad = unidades;
    }
    if (body.producto_id !== undefined && body.producto_id !== null && body.producto_id !== '') {
      const idCandidato = Number(body.producto_id);
      if (!Number.isInteger(idCandidato)) {
        return { error: 'Producto inválido.' };
      }
      const producto = await obtenerProductoPorId(idCandidato);
      if (!producto) {
        return { error: 'El producto seleccionado ya no existe.' };
      }
      productoId = producto.id;
      // Arquitectura A, modo "materiaprima" (punto en curso): "pedido
      // mínimo" — alcance acotado a Pedidos (no a Ventas, ver análisis de
      // compatibilidad), decisión explícita para no tocar la validación ya
      // probada de ordenes_compra/orden_productos.
      if (producto.cantidad_minima_pedido !== null && producto.cantidad_minima_pedido !== undefined) {
        const minimo = Number(producto.cantidad_minima_pedido);
        if (productoCantidad < minimo) {
          return { error: `La cantidad mínima de pedido para este producto es ${minimo}.` };
        }
      }
    }
  }
  // Arquitectura A, modo "refaccionaria" (punto en curso): "pedido
  // especial a proveedor" — eje DISTINTO de `tipo` (ver la nota en
  // backend/db.js, migración de estas 2 columnas). Ambos opcionales, para
  // cualquier giro, no solo refaccionaria.
  const proveedorPedido = sanitizeText(body.proveedor_pedido, 200) || null;
  let fechaEstimadaLlegada = null;
  if (body.fecha_estimada_llegada) {
    const texto = String(body.fecha_estimada_llegada).trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(texto)) {
      return { error: 'Fecha estimada de llegada inválida.' };
    }
    fechaEstimadaLlegada = texto;
  }

  return { tipo, concepto, cantidad, descuentoPorcentaje, email, nombreClienteManual, productoId, productoCantidad, proveedorPedido, fechaEstimadaLlegada, productos };
}

// Reemplaza por completo las líneas de producto de un pedido (DELETE +
// INSERT, nunca un diff) — mismo criterio "lista satélite reconstruida
// completa" que el resto del proyecto usa para listas de líneas
// múltiples al editar (ej. `orden_productos` en el PUT de Ventas).
// `productos` ya viene validado por `validarDatosPedido()` — nunca se
// llama con datos crudos del body.
async function reemplazarProductosPedido(pedidoId, productos) {
  await pool.query('DELETE FROM pedido_productos WHERE pedido_id = ?', [pedidoId]);
  if (!productos || productos.length === 0) return;
  const ahora = new Date();
  ahora.setMilliseconds(0);
  for (const p of productos) {
    await pool.query(
      `INSERT INTO pedido_productos (pedido_id, producto_id, descripcion, cantidad, precio_unitario, creado_en)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [pedidoId, p.productoId, p.descripcion, p.cantidad, p.precioUnitario, ahora]
    );
  }
}

// Crea un pedido — siempre nace en la columna "Pedido".
app.post(
  '/api/admin/pedidos',
  adminApiLimiter,
  requiereFeature('ventasHabilitado'),
  requiereFeature('inventariosHabilitado'),
  requiereFeature('pedidosHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador', 'ventas'),
  asyncHandler(async (req, res) => {
    const datos = await validarDatosPedido(req.body || {});
    if (datos.error) return res.status(400).json({ error: datos.error });

    const ahora = new Date();
    ahora.setMilliseconds(0);
    const creadoPor = resolverCreadoPorVenta(req);
    const [resultado] = await pool.query(
      `INSERT INTO pedidos
        (numero_pedido, tipo, concepto, cantidad, descuento_porcentaje, email, nombre_cliente_manual, producto_id, producto_cantidad, proveedor_pedido, fecha_estimada_llegada, estado, estado_actualizado_en, creado_por, creado_en, actualizado_en)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pedido', ?, ?, ?, ?)`,
      [folioTemporalUnico(), datos.tipo, datos.concepto, datos.cantidad, datos.descuentoPorcentaje, datos.email, datos.nombreClienteManual, datos.productoId, datos.productoCantidad, datos.proveedorPedido, datos.fechaEstimadaLlegada, ahora, creadoPor, ahora, ahora]
    );
    const numeroPedido = generarNumeroPedido(resultado.insertId);
    await pool.query('UPDATE pedidos SET numero_pedido = ? WHERE id = ?', [numeroPedido, resultado.insertId]);
    await registrarHistorialPedido(resultado.insertId, null, 'pedido', ahora);
    if (datos.productos) await reemplazarProductosPedido(resultado.insertId, datos.productos);

    res.status(201).json({
      id: resultado.insertId,
      numero_pedido: numeroPedido,
      tipo: datos.tipo,
      concepto: datos.concepto,
      cantidad: datos.cantidad,
      descuento_porcentaje: datos.descuentoPorcentaje,
      email: datos.email,
      nombre_cliente_manual: datos.nombreClienteManual,
      producto_id: datos.productoId,
      producto_cantidad: datos.productoCantidad,
      proveedor_pedido: datos.proveedorPedido,
      fecha_estimada_llegada: datos.fechaEstimadaLlegada,
      estado: 'pedido',
      vendedor: creadoPor,
      mensaje: 'Pedido registrado correctamente.',
    });
  })
);

// Lista los pedidos para el tablero — sin paginación (el tablero muestra
// todas las columnas a la vez), con un tope de seguridad (500) igual de
// espíritu que CXC_BASE_TOPE del lado del cliente.
app.get(
  '/api/admin/pedidos',
  adminApiLimiter,
  requiereFeature('ventasHabilitado'),
  requiereFeature('inventariosHabilitado'),
  requiereFeature('pedidosHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador', 'ventas'),
  asyncHandler(async (req, res) => {
    // Mismo patrón que Gastos (`?papelera=true`): activos por defecto,
    // papelera solo si se pide explícito — nunca las 2 vistas mezcladas.
    const verPapelera = req.query.papelera === 'true';
    const condiciones = [verPapelera ? 'pe.eliminado_en IS NOT NULL' : 'pe.eliminado_en IS NULL'];
    const params = [];
    const busqueda = typeof req.query.busqueda === 'string' ? req.query.busqueda.trim() : '';
    if (busqueda) {
      const patron = `%${busqueda}%`;
      condiciones.push('(pe.numero_pedido LIKE ? OR pe.concepto LIKE ? OR pe.email LIKE ? OR pe.nombre_cliente_manual LIKE ?)');
      params.push(patron, patron, patron, patron);
    }
    const estado = typeof req.query.estado === 'string' ? req.query.estado : '';
    if (['pedido', 'progreso', 'confirmar', 'entregado', 'cancelado'].includes(estado)) {
      condiciones.push('pe.estado = ?');
      params.push(estado);
    }
    const where = condiciones.join(' AND ');
    const [pedidos] = await pool.query(
      `SELECT pe.id, pe.numero_pedido, pe.tipo, pe.concepto, pe.cantidad, pe.descuento_porcentaje, pe.email, pe.nombre_cliente_manual,
              pe.producto_id, pe.producto_cantidad, p.sku AS producto_sku, p.nombre AS producto_nombre,
              pe.proveedor_pedido, pe.fecha_estimada_llegada,
              pe.estado, pe.estado_actualizado_en, pe.motivo_cancelacion,
              pe.convertido_a_orden_id, pe.convertido_en, pe.creado_por, pe.creado_en
         FROM pedidos pe
         LEFT JOIN productos p ON p.id = pe.producto_id
        WHERE ${where}
        ORDER BY pe.creado_en DESC
        LIMIT 500`,
      params
    );
    res.json({ pedidos: pedidos.map(filaPedidoPublica) });
  })
);

// Reporte automático de error de carga (propuesta C del punto 527/528,
// mockup en el artifact de 4 propuestas) — cualquier vista con el banner
// de "no se pudo cargar" (ver fetchConReintentoSilencioso()/
// Esqueleto.aplicarErrorTabla() en el frontend) puede mandar este reporte
// con un clic. Sin tabla propia ni panel de seguimiento (fuera de alcance
// a propósito) — el folio es solo una referencia estable para buscar en
// el correo de soporte, no un ticket con estado consultable todavía.
// soporte@addv.mx: mismo canal TEMPORAL que ya usa el frontend
// (CORREO_SOPORTE_TEMPORAL en admin.js) — cuando exista el definitivo,
// cambiar las 2 constantes a la vez.
const CORREO_SOPORTE_TEMPORAL = 'soporte@addv.mx';
const MODULOS_REPORTE_ERROR_VALIDOS = [
  'pedidos', 'crm', 'ventas', 'gastos', 'inventarios', 'tickets', 'usuarios', 'auditoria', 'cxc',
];
app.post(
  '/api/admin/reportar-error',
  adminApiLimiter,
  requireAdminAuth,
  asyncHandler(async (req, res) => {
    const modulo = typeof req.body.modulo === 'string' ? req.body.modulo.trim() : '';
    const codigo = typeof req.body.codigo === 'string' ? req.body.codigo.trim().slice(0, 120) : '';
    const mensaje = typeof req.body.mensaje === 'string' ? req.body.mensaje.trim().slice(0, 300) : '';
    const contacto = typeof req.body.contacto === 'string' ? req.body.contacto.trim().slice(0, 180) : '';
    if (!MODULOS_REPORTE_ERROR_VALIDOS.includes(modulo)) {
      return res.status(400).json({ error: 'No reconocemos ese módulo.' });
    }
    if (!contacto) {
      return res.status(400).json({ error: 'Falta un correo o teléfono de contacto.' });
    }
    const folio = `RPT-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${crypto
      .randomBytes(3)
      .toString('hex')
      .toUpperCase()}`;
    const tenantSlug = req.tenant ? req.tenant.slug : 'sitio-base';
    const { html, texto } = construirCorreoBase({
      eyebrow: 'Reporte automático',
      titulo: `Falla al cargar "${modulo}"`,
      filas: [
        { etiqueta: 'Folio', valor: escapeHtmlCorreo(folio), destacado: true },
        { etiqueta: 'Empresa', valor: escapeHtmlCorreo(tenantSlug) },
        { etiqueta: 'Módulo', valor: escapeHtmlCorreo(modulo) },
        { etiqueta: 'Código', valor: escapeHtmlCorreo(codigo || 'desconocido') },
        { etiqueta: 'Contacto para responder', valor: escapeHtmlCorreo(contacto) },
        { etiqueta: 'Hora', valor: escapeHtmlCorreo(new Date().toLocaleString('es-MX', { timeZone: 'America/Mexico_City' })) },
      ],
      parrafos: [
        escapeHtmlCorreo(mensaje ? `Mensaje técnico: ${mensaje}` : 'Sin mensaje técnico adicional.'),
      ],
    });
    try {
      await enviarCorreo({
        destinatario: CORREO_SOPORTE_TEMPORAL,
        asunto: `[${folio}] Error en ${modulo} — ${tenantSlug}`,
        cuerpo: texto,
        html,
      });
    } catch (err) {
      // Best-effort: el admin ya ve su folio de cualquier forma — un SMTP
      // no configurado en ESTE entorno nunca debe convertirse en un 500
      // para quien solo está reportando un problema (ver el mismo
      // criterio en el correo de bienvenida de usuarios, más arriba).
      console.error('No se pudo enviar el reporte de error automático:', err);
    }
    res.json({ ok: true, folio });
  })
);

// CRM (punto en curso): ficha de contacto del cliente + métricas de
// cartera. Fuente real de "quién es el cliente" es `usuarios` (perfil
// 'cliente') — Pedidos/Ventas NO tienen FK a usuarios (se capturan con un
// `email` suelto, a veces ni siquiera de un cliente registrado), así que
// el cruce es por correo (LOWER, nunca exacto-sensible a mayúsculas,
// mismo criterio que la unicidad de usuarios.email del punto 377).
// `segmento` es un cálculo de servidor de primera pasada (nunca una
// columna guardada): activo=0 → 'inactivo'; cero pedidos/ventas → 'nuevo';
// más de 30 días sin actividad → 'en_riesgo'; 10+ operaciones → 'recurrente';
// cualquier otro caso con actividad → 'activo'. Umbrales documentados aquí
// a propósito — son el primer corte razonable, no una regla de negocio ya
// validada con el usuario; ajustarlos no requiere tocar el esquema.
function calcularSegmentoContactoCrm({ activo, totalPedidos, totalVentas, diasInactividad }) {
  if (!activo) return 'inactivo';
  const totalOperaciones = totalPedidos + totalVentas;
  if (totalOperaciones === 0) return 'nuevo';
  if (diasInactividad != null && diasInactividad > 30) return 'en_riesgo';
  if (totalOperaciones >= 10) return 'recurrente';
  return 'activo';
}

// Nunca exponer un identificador SINFISCAL-* como si fuera el RFC real
// (ver CLAUDE.md, "RFC solo si Facturación está activa") — `identificador`
// sale `null` para esos casos, el frontend cae a mostrar solo nombre/correo.
function filaCrmContactoPublica(row) {
  const totalPedidos = Number(row.total_pedidos || 0);
  const totalVentas = Number(row.total_ventas || 0);
  const valorTotal = Number(row.valor_total || 0);
  const fechasActividad = [row.ultima_actividad_pedido, row.ultima_venta].filter(Boolean).sort();
  const ultimaActividad = fechasActividad.length ? fechasActividad[fechasActividad.length - 1] : null;
  const diasInactividad = ultimaActividad
    ? Math.floor((Date.now() - new Date(ultimaActividad).getTime()) / 86400000)
    : null;
  const activo = row.activo === 1 || row.activo === true;
  return {
    id: row.id,
    identificador: isValidRFCRequerido(row.rfc) ? row.rfc : null,
    nombre: row.nombre || row.email || 'Cliente sin nombre registrado',
    email: row.email,
    telefono: row.telefono,
    // Punto en curso: antes TODO contacto de este listado tenía cuenta de
    // portal (la fuente era solo `usuarios`) — ahora también entran los
    // capturados nada más al pagar, sin cuenta (ver contactosConocidos.js).
    // `portal=false` es quien habilita el botón "Invitar" del lado del
    // frontend.
    portal: Boolean(row.portal),
    creadoEn: row.creado_en,
    activo,
    totalPedidos,
    totalVentas,
    valorTotal,
    ultimaActividad,
    diasInactividad,
    segmento: calcularSegmentoContactoCrm({ activo, totalPedidos, totalVentas, diasInactividad }),
  };
}

// Lista de contactos de CRM — sin paginación real todavía, mismo criterio
// de tope de seguridad que GET /api/admin/pedidos (LIMIT, nunca el
// dataset completo sin límite). Alta directa (POST, abajo) agregada en el
// punto en curso — edición sigue siendo "Usuarios"/el flujo normal de
// Ventas, este módulo no tiene UPDATE/DELETE propio todavía.
app.get(
  '/api/admin/crm/contactos',
  adminApiLimiter,
  requiereFeature('crmHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador', 'ventas'),
  asyncHandler(async (req, res) => {
    const [filas] = await pool.query(sqlContactosConMetricas());
    res.json({ contactos: filas.map(filaCrmContactoPublica) });
  })
);

// Alta directa de un cliente desde CRM (punto en curso, Opción D) — sin
// venta/cotización ni portal. Nunca pide RFC: ese campo solo aplica
// cuando el cliente YA tiene (o pide) una cuenta de portal con
// Facturación activa, dos pasos completamente aparte de este alta
// (ver "RFC solo si Facturación está activa", CLAUDE.md). Idempotente
// por correo: si el correo ya es un cliente con portal o ya existe en
// clientes_directorio, regresa ESE contacto en vez de duplicar.
app.post(
  '/api/admin/crm/contactos',
  adminApiLimiter,
  requiereFeature('crmHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador', 'ventas'),
  asyncHandler(async (req, res) => {
    const body = req.body || {};
    const nombre = sanitizeText(body.nombre, 200);
    if (!nombre) {
      res.status(400).json({ error: 'El nombre es obligatorio.' });
      return;
    }
    const emailCrudo = sanitizeText(body.email, 200);
    const email = emailCrudo || null;
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'El correo no tiene un formato válido.' });
      return;
    }
    // Punto en curso (pedido explícito del usuario, "validar que
    // existan"): solo confirma que el DOMINIO tenga registros MX, nunca
    // que la cuenta específica exista — ver dominioTieneMX() en
    // utils/validate.js para el porqué (Gmail/Outlook/Yahoo ocultan esa
    // información a propósito). Gratis, sin librería ni servicio externo.
    if (email && !(await dominioTieneMX(email))) {
      res.status(400).json({ error: 'El dominio de ese correo no existe o no puede recibir correo electrónico.' });
      return;
    }
    const telefono = sanitizeText(body.telefono, 20) || null;

    if (email) {
      const [[usuarioExistente]] = await pool.query(
        `SELECT id, nombre, email, telefono FROM usuarios WHERE perfil = 'cliente' AND email IS NOT NULL AND LOWER(email) = LOWER(?) LIMIT 1`,
        [email]
      );
      if (usuarioExistente) {
        res.status(200).json({
          contacto: filaCrmContactoPublica({
            // Mismo contact_key que ya usa sqlContactosConMetricas() para
            // un usuario de portal con correo: LOWER(email), nunca 'u:<id>'
            // (eso solo aplica a un usuario SIN correo, caso que aquí no
            // puede darse porque ya se buscó por email).
            id: usuarioExistente.email.toLowerCase(),
            rfc: null,
            nombre: usuarioExistente.nombre,
            email: usuarioExistente.email,
            telefono: usuarioExistente.telefono,
            creado_en: new Date(),
            activo: 1,
            portal: 1,
            total_pedidos: 0,
            total_ventas: 0,
            valor_total: 0,
            ultima_actividad_pedido: null,
            ultima_venta: null,
          }),
          yaExistia: true,
          mensaje: 'Ese correo ya es un cliente con cuenta de portal — se seleccionó el contacto existente.',
        });
        return;
      }
      const [[directorioExistente]] = await pool.query(
        `SELECT id, nombre, email, telefono, creado_en FROM clientes_directorio WHERE eliminado_en IS NULL AND email IS NOT NULL AND LOWER(email) = LOWER(?) LIMIT 1`,
        [email]
      );
      if (directorioExistente) {
        res.status(200).json({
          contacto: filaCrmContactoPublica({
            // Mismo criterio de contact_key que el 3er branch del UNION:
            // con correo, siempre LOWER(email) — nunca 'd:<id>'.
            id: directorioExistente.email.toLowerCase(),
            rfc: null,
            nombre: directorioExistente.nombre,
            email: directorioExistente.email,
            telefono: directorioExistente.telefono,
            creado_en: directorioExistente.creado_en,
            activo: 1,
            portal: 0,
            total_pedidos: 0,
            total_ventas: 0,
            valor_total: 0,
            ultima_actividad_pedido: null,
            ultima_venta: null,
          }),
          yaExistia: true,
          mensaje: 'Ese correo ya estaba guardado en Clientes (CRM) — se seleccionó el contacto existente.',
        });
        return;
      }
    }

    const ahora = new Date();
    const [resultado] = await pool.query(
      `INSERT INTO clientes_directorio (nombre, email, telefono, creado_en) VALUES (?, ?, ?, ?)`,
      [nombre, email, telefono, ahora]
    );
    res.status(201).json({
      contacto: filaCrmContactoPublica({
        // Mismo contact_key que el 3er branch del UNION: LOWER(email) si
        // hay correo, 'd:<id>' real solo cuando no lo hay.
        id: email ? email.toLowerCase() : `d:${resultado.insertId}`,
        rfc: null,
        nombre,
        email,
        telefono,
        creado_en: ahora,
        activo: 1,
        portal: 0,
        total_pedidos: 0,
        total_ventas: 0,
        valor_total: 0,
        ultima_actividad_pedido: null,
        ultima_venta: null,
      }),
      yaExistia: false,
      mensaje: 'Cliente guardado.',
    });
  })
);

// Invita por correo a un contacto de CRM sin cuenta de portal (botón
// "Invitar" — reemplaza el flujo anterior que abría "Crear usuario" y
// obligaba al admin a capturar una contraseña). Nunca crea la cuenta
// aquí: solo manda el correo con el enlace al autorregistro público
// (ver construirCorreoInvitacionCrmHtml). Se puede reenviar cuantas
// veces haga falta — no hay estado de "ya invitado" que persista (sin
// tabla/columna nueva, a propósito, alcance mínimo de este punto).
app.post(
  '/api/admin/crm/contactos/invitar',
  adminApiLimiter,
  requiereFeature('crmHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador', 'ventas'),
  asyncHandler(async (req, res) => {
    const body = req.body || {};
    const email = sanitizeText(body.email, 200).toLowerCase();
    const nombre = sanitizeText(body.nombre, 200);
    if (!email || !isValidEmail(email)) {
      return res.status(400).json({ error: 'Este contacto no tiene un correo válido registrado.' });
    }

    // Nunca invitar a quien ya tiene cuenta de portal — el botón ya se
    // oculta en ese caso del lado del frontend, pero el backend no confía
    // en eso (mismo criterio que el resto de candados de este archivo).
    const [[usuarioExistente]] = await pool.query(
      `SELECT id FROM usuarios WHERE perfil = 'cliente' AND email IS NOT NULL AND LOWER(email) = LOWER(?) LIMIT 1`,
      [email]
    );
    if (usuarioExistente) {
      return res.status(409).json({ error: 'Este contacto ya tiene una cuenta de portal.' });
    }

    const urlPortal = detectarUrlPortal(req);
    const configGlobal = await getConfiguracionGlobal();
    const marca = marcaDelTenant(req);
    const logoUrl = logoUrlDelTenant(req, urlPortal, configGlobal);
    const enlaceRegistro = `${urlPortal}/login?panel=registro&email=${encodeURIComponent(email)}`;
    const { html, texto, adjuntos } = construirCorreoInvitacionCrmHtml({ nombre, logoUrl, marca, enlaceRegistro });

    try {
      await enviarCorreo({
        destinatario: email,
        asunto: `${marca} te invita a crear tu cuenta en el portal`,
        cuerpo: texto,
        html,
        adjuntos,
      });
    } catch (err) {
      console.error('No se pudo enviar la invitación de CRM:', err.message);
      return res.status(502).json({ error: 'No se pudo enviar el correo de invitación.' });
    }

    res.json({ ok: true, mensaje: `Invitación enviada a ${email}.`, email });
  })
);

// Líneas EXTRA de un pedido/cotización (Arquitectura A, modo
// "materiaprima"): cierra el hueco real de "hoy Pedidos solo guarda 1
// producto por fila" — ADITIVO (ver comentario de la tabla en
// backend/db.js), nunca reemplaza concepto/producto_id/producto_cantidad
// que ya existen. Mismos perfiles/candados que el resto de Pedidos.
app.get(
  '/api/admin/pedidos/:id/productos',
  adminApiLimiter,
  requiereFeature('ventasHabilitado'),
  requiereFeature('inventariosHabilitado'),
  requiereFeature('pedidosHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador', 'ventas'),
  asyncHandler(async (req, res) => {
    const pedidoId = Number(req.params.id);
    if (!Number.isInteger(pedidoId)) return res.status(400).json({ error: 'Identificador inválido.' });
    const [filas] = await pool.query(
      `SELECT pp.id, pp.producto_id, pp.descripcion, pp.cantidad, pp.precio_unitario, p.nombre AS producto_nombre
         FROM pedido_productos pp
         LEFT JOIN productos p ON p.id = pp.producto_id
        WHERE pp.pedido_id = ?
        ORDER BY pp.id ASC`,
      [pedidoId]
    );
    res.json({
      productos: filas.map((f) => ({
        id: f.id,
        producto_id: f.producto_id,
        producto_nombre: f.producto_nombre,
        descripcion: f.descripcion,
        cantidad: Number(f.cantidad),
        precio_unitario: f.precio_unitario === null ? null : Number(f.precio_unitario),
        subtotal: f.precio_unitario === null ? null : Math.round(Number(f.cantidad) * Number(f.precio_unitario) * 100) / 100,
      })),
    });
  })
);

app.post(
  '/api/admin/pedidos/:id/productos',
  adminApiLimiter,
  requiereFeature('ventasHabilitado'),
  requiereFeature('inventariosHabilitado'),
  requiereFeature('pedidosHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador', 'ventas'),
  asyncHandler(async (req, res) => {
    const pedidoId = Number(req.params.id);
    if (!Number.isInteger(pedidoId)) return res.status(400).json({ error: 'Identificador inválido.' });
    const [filas] = await pool.query('SELECT estado FROM pedidos WHERE id = ? AND eliminado_en IS NULL', [pedidoId]);
    const pedido = filas[0];
    if (!pedido) return res.status(404).json({ error: 'Pedido no encontrado.' });
    if (pedido.estado === 'entregado' || pedido.estado === 'cancelado') {
      return res.status(409).json({ error: 'Este pedido ya se cerró y no se le pueden agregar líneas.' });
    }

    const body = req.body || {};
    const descripcion = sanitizeText(body.descripcion, 255);
    if (!descripcion) {
      return res.status(400).json({ error: 'La descripción de la línea es obligatoria.' });
    }
    const cantidad = Number(body.cantidad);
    if (!Number.isFinite(cantidad) || cantidad <= 0) {
      return res.status(400).json({ error: 'La cantidad debe ser un número mayor a cero.' });
    }
    let productoId = null;
    if (body.producto_id !== undefined && body.producto_id !== null && body.producto_id !== '') {
      const idCandidato = Number(body.producto_id);
      if (!Number.isInteger(idCandidato)) {
        return res.status(400).json({ error: 'Producto inválido.' });
      }
      const producto = await obtenerProductoPorId(idCandidato);
      if (!producto) return res.status(400).json({ error: 'El producto seleccionado ya no existe.' });
      productoId = producto.id;
    }

    const [resultado] = await pool.query(
      `INSERT INTO pedido_productos (pedido_id, producto_id, descripcion, cantidad, creado_en)
       VALUES (?, ?, ?, ?, ?)`,
      [pedidoId, productoId, descripcion, cantidad, new Date()]
    );
    res.status(201).json({ ok: true, id: resultado.insertId });
  })
);

app.delete(
  '/api/admin/pedidos/:id/productos/:lineaId',
  adminApiLimiter,
  requiereFeature('ventasHabilitado'),
  requiereFeature('inventariosHabilitado'),
  requiereFeature('pedidosHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador', 'ventas'),
  asyncHandler(async (req, res) => {
    const pedidoId = Number(req.params.id);
    const lineaId = Number(req.params.lineaId);
    if (!Number.isInteger(pedidoId) || !Number.isInteger(lineaId)) {
      return res.status(400).json({ error: 'Parámetros inválidos.' });
    }
    const [resultado] = await pool.query(
      'DELETE FROM pedido_productos WHERE id = ? AND pedido_id = ?',
      [lineaId, pedidoId]
    );
    if (resultado.affectedRows === 0) {
      return res.status(404).json({ error: 'Esa línea no existe para este pedido.' });
    }
    res.json({ ok: true });
  })
);

// Edita un pedido todavía abierto (no entregado/cancelado) — una
// cotización puede ajustarse antes de concretarse; una vez cerrado, el
// registro queda fijo (igual criterio que ordenes_compra, que tampoco
// tiene edición general).
app.put(
  '/api/admin/pedidos/:id',
  adminApiLimiter,
  requiereFeature('ventasHabilitado'),
  requiereFeature('inventariosHabilitado'),
  requiereFeature('pedidosHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador', 'ventas'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Identificador inválido.' });

    const [filas] = await pool.query('SELECT estado FROM pedidos WHERE id = ? AND eliminado_en IS NULL', [id]);
    const pedido = filas[0];
    if (!pedido) return res.status(404).json({ error: 'Pedido no encontrado.' });
    if (pedido.estado === 'entregado' || pedido.estado === 'cancelado') {
      return res.status(409).json({ error: 'Este pedido ya se cerró y no se puede editar.' });
    }

    const datos = await validarDatosPedido(req.body || {});
    if (datos.error) return res.status(400).json({ error: datos.error });

    const ahora = new Date();
    ahora.setMilliseconds(0);
    await pool.query(
      `UPDATE pedidos
          SET concepto = ?, cantidad = ?, descuento_porcentaje = ?, email = ?, nombre_cliente_manual = ?,
              producto_id = ?, producto_cantidad = ?, proveedor_pedido = ?, fecha_estimada_llegada = ?, actualizado_en = ?, tipo = ?
        WHERE id = ?`,
      [datos.concepto, datos.cantidad, datos.descuentoPorcentaje, datos.email, datos.nombreClienteManual, datos.productoId, datos.productoCantidad, datos.proveedorPedido, datos.fechaEstimadaLlegada, ahora, datos.tipo, id]
    );
    // Reemplazo completo de líneas SOLO cuando el body manda `productos`
    // — editar un pedido viejo (concepto de texto libre, sin `productos`)
    // nunca borra líneas que de por sí no existían.
    if (datos.productos) await reemplazarProductosPedido(id, datos.productos);
    res.json({ ok: true });
  })
);

// Mueve un pedido entre las 3 columnas laterales (Pedido/En progreso/Por
// confirmar) — nunca a "entregado" (eso exige datos de venta real, ver
// /convertir) ni a "cancelado" (eso exige motivo, ver /cancelar).
app.put(
  '/api/admin/pedidos/:id/mover',
  adminApiLimiter,
  requiereFeature('ventasHabilitado'),
  requiereFeature('inventariosHabilitado'),
  requiereFeature('pedidosHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador', 'ventas'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Identificador inválido.' });
    const estado = String((req.body || {}).estado || '');
    if (!ESTADOS_PEDIDO_LATERALES.includes(estado)) {
      return res.status(400).json({ error: 'Etapa inválida.' });
    }

    const [filas] = await pool.query('SELECT estado FROM pedidos WHERE id = ? AND eliminado_en IS NULL', [id]);
    const pedido = filas[0];
    if (!pedido) return res.status(404).json({ error: 'Pedido no encontrado.' });
    if (pedido.estado === 'entregado' || pedido.estado === 'cancelado') {
      return res.status(409).json({ error: 'Este pedido ya se cerró y no se puede mover.' });
    }

    const ahora = new Date();
    ahora.setMilliseconds(0);
    await pool.query(
      'UPDATE pedidos SET estado = ?, estado_actualizado_en = ?, actualizado_en = ? WHERE id = ?',
      [estado, ahora, ahora, id]
    );
    await registrarHistorialPedido(id, pedido.estado, estado, ahora);
    res.json({ ok: true, estado });
  })
);

// Cancela un pedido — terminal (nunca vuelve a moverse de columna).
// Punto en curso (pedido explícito del usuario — Opción D/papelera):
// "nunca se borra" dejó de ser cierto a partir de aquí — ahora SÍ se
// puede eliminar (ver DELETE .../:id más abajo), con el mismo criterio
// ya usado en Ventas/Gastos: una vez en la papelera, sale de "Motivos
// de cancelación" y del resto de reportes/resumen (todos filtran
// `eliminado_en IS NULL`) — comportamiento consistente con el resto del
// sitio, no un descuido nuevo.
app.put(
  '/api/admin/pedidos/:id/cancelar',
  adminApiLimiter,
  requiereFeature('ventasHabilitado'),
  requiereFeature('inventariosHabilitado'),
  requiereFeature('pedidosHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador', 'ventas'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Identificador inválido.' });

    const [filas] = await pool.query('SELECT estado FROM pedidos WHERE id = ? AND eliminado_en IS NULL', [id]);
    const pedido = filas[0];
    if (!pedido) return res.status(404).json({ error: 'Pedido no encontrado.' });
    if (pedido.estado === 'entregado' || pedido.estado === 'cancelado') {
      return res.status(409).json({ error: 'Este pedido ya se cerró.' });
    }

    const motivo = sanitizeText((req.body || {}).motivo_cancelacion, 255) || null;
    const ahora = new Date();
    ahora.setMilliseconds(0);
    await pool.query(
      'UPDATE pedidos SET estado = "cancelado", estado_actualizado_en = ?, motivo_cancelacion = ?, actualizado_en = ? WHERE id = ?',
      [ahora, motivo, ahora, id]
    );
    await registrarHistorialPedido(id, pedido.estado, 'cancelado', ahora);
    res.json({ ok: true, estado: 'cancelado' });
  })
);

// Borrado lógico: manda el pedido a la papelera. Mismo patrón que
// Gastos (`DELETE /api/admin/gastos/:id`) — nunca toca
// `pedido_productos` ni el historial, solo `eliminado_en`. Solo se
// puede eliminar un pedido ya CERRADO (entregado/cancelado) — el botón
// de la tarjeta (ícono de bote de basura) solo aparece ahí a propósito;
// el backend nunca confía en eso y lo valida de nuevo, igual que el
// resto de candados de este archivo.
app.delete(
  '/api/admin/pedidos/:id',
  adminApiLimiter,
  requiereFeature('ventasHabilitado'),
  requiereFeature('inventariosHabilitado'),
  requiereFeature('pedidosHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador', 'ventas'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Identificador inválido.' });

    const [filas] = await pool.query('SELECT estado FROM pedidos WHERE id = ? AND eliminado_en IS NULL', [id]);
    const pedido = filas[0];
    if (!pedido) return res.status(404).json({ error: 'Pedido no encontrado.' });
    if (pedido.estado !== 'entregado' && pedido.estado !== 'cancelado') {
      return res.status(409).json({ error: 'Solo se puede eliminar un pedido ya entregado o cancelado.' });
    }

    const ahora = new Date();
    ahora.setMilliseconds(0);
    await pool.query('UPDATE pedidos SET eliminado_en = ?, actualizado_en = ? WHERE id = ?', [ahora, ahora, id]);
    res.json({ ok: true, mensaje: 'Pedido movido a la papelera.' });
  })
);

// Restaura un pedido que estaba en la papelera (deshace el borrado
// lógico) — regresa a la columna que ya tenía (entregado/cancelado),
// nunca reabre el pedido a una etapa anterior.
app.post(
  '/api/admin/pedidos/:id/restaurar',
  adminApiLimiter,
  requiereFeature('ventasHabilitado'),
  requiereFeature('inventariosHabilitado'),
  requiereFeature('pedidosHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador', 'ventas'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Identificador inválido.' });

    const [filas] = await pool.query('SELECT id FROM pedidos WHERE id = ? AND eliminado_en IS NOT NULL', [id]);
    if (!filas[0]) return res.status(404).json({ error: 'Pedido no encontrado en la papelera.' });

    const ahora = new Date();
    ahora.setMilliseconds(0);
    await pool.query('UPDATE pedidos SET eliminado_en = NULL, actualizado_en = ? WHERE id = ?', [ahora, id]);
    res.json({ ok: true, mensaje: 'Pedido restaurado.' });
  })
);

// Vincula un pedido con la venta real ya creada (el frontend llama
// primero a POST /api/admin/ordenes-compra con los datos de "Pago y
// entrega", y solo si esa venta se registró bien llama aquí). Terminal:
// de aquí el pedido nunca se vuelve a mover.
app.put(
  '/api/admin/pedidos/:id/convertir',
  adminApiLimiter,
  requiereFeature('ventasHabilitado'),
  requiereFeature('inventariosHabilitado'),
  requiereFeature('pedidosHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador', 'ventas'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Identificador inválido.' });
    const ordenId = Number((req.body || {}).orden_id);
    if (!Number.isInteger(ordenId)) {
      return res.status(400).json({ error: 'Falta el identificador de la venta ya registrada.' });
    }

    const [filasPedido] = await pool.query('SELECT estado FROM pedidos WHERE id = ? AND eliminado_en IS NULL', [id]);
    const pedido = filasPedido[0];
    if (!pedido) return res.status(404).json({ error: 'Pedido no encontrado.' });
    if (pedido.estado === 'entregado' || pedido.estado === 'cancelado') {
      return res.status(409).json({ error: 'Este pedido ya se cerró.' });
    }

    const [filasOrden] = await pool.query('SELECT id FROM ordenes_compra WHERE id = ? AND eliminado_en IS NULL', [ordenId]);
    if (!filasOrden[0]) {
      return res.status(400).json({ error: 'La venta indicada no existe.' });
    }

    const ahora = new Date();
    ahora.setMilliseconds(0);
    await pool.query(
      `UPDATE pedidos
          SET estado = 'entregado', estado_actualizado_en = ?, convertido_a_orden_id = ?, convertido_en = ?, actualizado_en = ?
        WHERE id = ?`,
      [ahora, ordenId, ahora, ahora, id]
    );
    await registrarHistorialPedido(id, pedido.estado, 'entregado', ahora);
    res.json({ ok: true, estado: 'entregado', convertido_a_orden_id: ordenId });
  })
);

// Reportes de Pedidos (Punto 508, Segmento 3) — un solo flag basta
// (`pedidosHabilitado`): a diferencia de las sub-pestañas de "Reportes"
// que reusan datos de otros módulos (Ventas/Gastos/Inventarios), esta
// ruta es la ÚNICA consumidora de `pedidos`/`pedido_historial`, así que
// no hay riesgo de "compartir ruta entre 2 superficies con flags
// distintos" (CLAUDE.md). Todo honesto con los datos reales: sin pedidos
// convertidos, los promedios salen `null` (nunca 0 disfrazado de dato).
app.get(
  '/api/admin/pedidos/reportes/resumen',
  adminApiLimiter,
  requiereFeature('ventasHabilitado'),
  requiereFeature('inventariosHabilitado'),
  requiereFeature('pedidosHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador', 'ventas'),
  asyncHandler(async (req, res) => {
    const [porEtapa] = await pool.query(
      `SELECT estado, COUNT(*) AS n, COALESCE(SUM(cantidad), 0) AS total
         FROM pedidos WHERE eliminado_en IS NULL GROUP BY estado`
    );
    const mapaEtapa = {};
    porEtapa.forEach((f) => { mapaEtapa[f.estado] = { n: Number(f.n), total: Number(f.total) }; });
    const nDe = (e) => (mapaEtapa[e] ? mapaEtapa[e].n : 0);
    const totalDe = (e) => (mapaEtapa[e] ? mapaEtapa[e].total : 0);

    const [slaFilas] = await pool.query(
      `SELECT
          SUM(CASE WHEN TIMESTAMPDIFF(DAY, estado_actualizado_en, NOW()) > 4 THEN 1 ELSE 0 END) AS atascados,
          SUM(CASE WHEN TIMESTAMPDIFF(DAY, estado_actualizado_en, NOW()) BETWEEN 2 AND 4 THEN 1 ELSE 0 END) AS en_riesgo,
          SUM(CASE WHEN TIMESTAMPDIFF(DAY, estado_actualizado_en, NOW()) < 2 THEN 1 ELSE 0 END) AS al_dia
        FROM pedidos
        WHERE eliminado_en IS NULL AND estado IN ('pedido','progreso','confirmar')`
    );

    const [cargaVendedor] = await pool.query(
      `SELECT COALESCE(creado_por, 'Sin asignar') AS vendedor, COUNT(*) AS n
         FROM pedidos
        WHERE eliminado_en IS NULL AND estado IN ('pedido','progreso','confirmar')
        GROUP BY vendedor ORDER BY n DESC LIMIT 20`
    );

    const [motivosCancelacion] = await pool.query(
      `SELECT COALESCE(motivo_cancelacion, 'Sin motivo capturado') AS motivo, COUNT(*) AS n
         FROM pedidos WHERE eliminado_en IS NULL AND estado = 'cancelado'
        GROUP BY motivo ORDER BY n DESC LIMIT 10`
    );

    const [cancelacionPorVendedor] = await pool.query(
      `SELECT COALESCE(creado_por, 'Sin asignar') AS vendedor,
              SUM(CASE WHEN estado = 'cancelado' THEN 1 ELSE 0 END) AS cancelados,
              COUNT(*) AS total
         FROM pedidos
        WHERE eliminado_en IS NULL AND estado IN ('entregado', 'cancelado')
        GROUP BY vendedor`
    );

    const [clientesCancelaciones] = await pool.query(
      `SELECT COALESCE(nombre_cliente_manual, email, 'Sin datos de cliente') AS cliente, COUNT(*) AS n
         FROM pedidos WHERE eliminado_en IS NULL AND estado = 'cancelado'
        GROUP BY cliente ORDER BY n DESC LIMIT 10`
    );

    const [ticketFilas] = await pool.query(
      `SELECT AVG(pe.cantidad) AS cotizado_promedio, AVG(o.cantidad) AS vendido_promedio
         FROM pedidos pe
         JOIN ordenes_compra o ON o.id = pe.convertido_a_orden_id AND o.eliminado_en IS NULL
        WHERE pe.eliminado_en IS NULL AND pe.estado = 'entregado'`
    );

    const [saldoFilas] = await pool.query(
      `SELECT
          COALESCE(SUM(CASE WHEN o.estado_pago = 'pendiente' THEN (o.total - o.monto_cobrado) ELSE 0 END), 0) AS con_saldo,
          COALESCE(SUM(CASE WHEN o.estado_pago = 'pagada' THEN o.total ELSE 0 END), 0) AS pagado_completo
         FROM pedidos pe
         JOIN ordenes_compra o ON o.id = pe.convertido_a_orden_id AND o.eliminado_en IS NULL
        WHERE pe.eliminado_en IS NULL AND pe.estado = 'entregado'`
    );

    const [cicloFilas] = await pool.query(
      `SELECT AVG(TIMESTAMPDIFF(HOUR, creacion.creado_en, entrega.creado_en)) AS horas_promedio
         FROM (SELECT pedido_id, MIN(creado_en) AS creado_en FROM pedido_historial WHERE estado_anterior IS NULL GROUP BY pedido_id) creacion
         JOIN (SELECT pedido_id, creado_en FROM pedido_historial WHERE estado_nuevo = 'entregado') entrega
           ON entrega.pedido_id = creacion.pedido_id`
    );

    const [tiempoPorEtapa] = await pool.query(
      `SELECT etapa, AVG(horas) AS horas_promedio, COUNT(*) AS n FROM (
          SELECT estado_nuevo AS etapa,
                 TIMESTAMPDIFF(HOUR, creado_en, LEAD(creado_en) OVER (PARTITION BY pedido_id ORDER BY creado_en)) AS horas
            FROM pedido_historial
       ) t
        WHERE horas IS NOT NULL
        GROUP BY etapa`
    );

    const totalCreados = porEtapa.reduce((s, f) => s + Number(f.n), 0);
    const entregados = nDe('entregado');
    const cancelados = nDe('cancelado');
    const baseConversion = entregados + cancelados;
    const tasaConversion = baseConversion > 0 ? Math.round((entregados / baseConversion) * 1000) / 10 : null;
    const pipeline = totalDe('pedido') + totalDe('progreso') + totalDe('confirmar');

    res.json({
      porEtapa: ['pedido', 'progreso', 'confirmar', 'entregado', 'cancelado'].map((e) => ({
        estado: e, n: nDe(e), total: totalDe(e),
      })),
      operativo: {
        sla: {
          atascados: Number(slaFilas[0].atascados) || 0,
          enRiesgo: Number(slaFilas[0].en_riesgo) || 0,
          alDia: Number(slaFilas[0].al_dia) || 0,
        },
        cargaPorVendedor: cargaVendedor.map((f) => ({ vendedor: f.vendedor, n: Number(f.n) })),
        motivosCancelacion: motivosCancelacion.map((f) => ({ motivo: f.motivo, n: Number(f.n) })),
        tiempoPorEtapa: tiempoPorEtapa.map((f) => ({ etapa: f.etapa, horasPromedio: Math.round(Number(f.horas_promedio) * 10) / 10, n: Number(f.n) })),
      },
      estadistico: {
        embudo: { creados: totalCreados, entregados, cancelados, abiertos: totalCreados - entregados - cancelados },
        tasaConversion,
        cicloPromedioHoras: cicloFilas[0].horas_promedio !== null ? Math.round(Number(cicloFilas[0].horas_promedio) * 10) / 10 : null,
        ticketCotizadoPromedio: ticketFilas[0].cotizado_promedio !== null ? Math.round(Number(ticketFilas[0].cotizado_promedio) * 100) / 100 : null,
        ticketVendidoPromedio: ticketFilas[0].vendido_promedio !== null ? Math.round(Number(ticketFilas[0].vendido_promedio) * 100) / 100 : null,
        cancelacionPorVendedor: cancelacionPorVendedor.map((f) => ({
          vendedor: f.vendedor,
          cancelados: Number(f.cancelados),
          total: Number(f.total),
          tasa: Number(f.total) > 0 ? Math.round((Number(f.cancelados) / Number(f.total)) * 1000) / 10 : null,
        })),
      },
      financiero: {
        pipeline,
        // Estimación, nunca ingreso real — depende de tasaConversion
        // histórica; null si todavía no hay suficiente historial
        // (ningún pedido convertido ni cancelado).
        ingresoProyectado: tasaConversion !== null ? Math.round(pipeline * (tasaConversion / 100) * 100) / 100 : null,
        entregadosConSaldo: Number(saldoFilas[0].con_saldo) || 0,
        entregadosPagadoCompleto: Number(saldoFilas[0].pagado_completo) || 0,
        valorPerdidoCancelacion: totalDe('cancelado'),
      },
      cliente: {
        masCancelaciones: clientesCancelaciones.map((f) => ({ cliente: f.cliente, n: Number(f.n) })),
      },
    });
  })
);

// ---------- Gastos de la operación (módulo "Gastos") ----------
// Control administrativo/financiero de los gastos, con o sin factura
// (ver PROJECT_STATE.md). Solo lo ve el perfil "administrador" (el
// perfil "fiscal" atiende constancias/tickets; los gastos son control
// del dueño de la operación). Papelera con borrado lógico
// (`eliminado_en`), mismo patrón que tickets y constancias.

// Normaliza un booleano enviado en el cuerpo de la petición: el
// formulario manda true/false, pero se aceptan también 1/0 y sus
// equivalentes en texto por si algún cliente HTTP distinto los manda.
function booleanoDe(body, campo) {
  const valor = body[campo];
  return valor === true || valor === 1 || valor === '1';
}

// Lista los gastos con filtros combinables y, además, el resumen de
// KPIs del mes en curso (solo en la vista de activos — en la papelera
// no aplica). Los filtros son opcionales y se van agregando al WHERE
// solo si vienen; `busqueda` hace un LIKE sin acentos sobre concepto y
// proveedor. `fecha_desde`/`fecha_hasta` son "YYYY-MM-DD".
app.get(
  '/api/admin/gastos',
  adminApiLimiter,
  requiereFeature('gastosHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador', 'ventas'),
  asyncHandler(async (req, res) => {
    const verPapelera = req.query.papelera === 'true';
    const pagina = Math.max(1, Number(req.query.pagina) || 1);
    const porPagina = Math.min(100, Math.max(5, Number(req.query.por_pagina) || 25));

    const condiciones = ['1=1'];
    const params = [];
    if (req.query.fecha_desde && /^\d{4}-\d{2}-\d{2}$/.test(req.query.fecha_desde)) {
      condiciones.push('fecha >= ?');
      params.push(req.query.fecha_desde);
    }
    if (req.query.fecha_hasta && /^\d{4}-\d{2}-\d{2}$/.test(req.query.fecha_hasta)) {
      condiciones.push('fecha <= ?');
      params.push(req.query.fecha_hasta);
    }
    // Filtro de lectura: basta con la forma del slug (letras/números/
    // guion bajo), no hace falta confirmar que exista en la tabla —
    // filtrar por una categoría que ya no existe simplemente da 0 filas,
    // sin riesgo, y evita una consulta extra en cada listado.
    if (req.query.categoria && /^[a-z0-9_]{1,50}$/.test(req.query.categoria)) {
      condiciones.push('categoria = ?');
      params.push(req.query.categoria);
    }
    if (req.query.tiene_factura === '1' || req.query.tiene_factura === '0') {
      condiciones.push('tiene_factura = ?');
      params.push(req.query.tiene_factura);
    }
    if (req.query.recurrente === '1' || req.query.recurrente === '0') {
      condiciones.push('recurrente = ?');
      params.push(req.query.recurrente);
    }
    const busqueda = typeof req.query.busqueda === 'string' ? req.query.busqueda.trim() : '';
    if (busqueda) {
      const patron = `%${busqueda}%`;
      condiciones.push('(concepto LIKE ? OR proveedor LIKE ?)');
      params.push(patron, patron);
    }
    condiciones.push(verPapelera ? 'eliminado_en IS NOT NULL' : 'eliminado_en IS NULL');
    // Punto en curso (histórico siempre visible): "archivado_en"/
    // "periodo_archivado" ya NO se usan para esconder nada por defecto —
    // el cierre mensual los sigue marcando igual, solo que ahora es
    // puramente informativo/reportería. `?periodo=YYYY-MM` se queda como
    // filtro OPCIONAL de conveniencia (ver un mes en particular), nunca
    // como el único modo de ver algo archivado.
    const periodoGasto = typeof req.query.periodo === 'string' ? req.query.periodo.trim() : '';
    if (!verPapelera && /^\d{4}-\d{2}$/.test(periodoGasto)) {
      condiciones.push('periodo_archivado = ?');
      params.push(periodoGasto);
    }
    const where = condiciones.join(' AND ');

    const [contador] = await pool.query(`SELECT COUNT(*) AS total FROM gastos WHERE ${where}`, params);
    const total = Number(contador[0].total);

    const [filas] = await pool.query(
      `SELECT * FROM gastos WHERE ${where} ORDER BY fecha DESC, id DESC LIMIT ? OFFSET ?`,
      [...params, porPagina, (pagina - 1) * porPagina]
    );

    let resumen = null;
    if (!verPapelera) {
      const configGlobal = await getConfiguracionGlobal();
      // gastos.fecha es DATE con el calendario local -> familia `fechas`
      // (los `instantes` de aquí serían 06:00Z y dejarían fuera el día 1
      // completo de cada mes). Ver utils/limitesPeriodo.js.
      const { fechas } = limitesMes(configGlobal.zona_horaria);
      const [filasResumen] = await pool.query(
        `SELECT
           COALESCE(SUM(CASE WHEN fecha >= ? AND fecha < ? THEN monto END), 0) AS mes_actual,
           COALESCE(SUM(CASE WHEN fecha >= ? AND fecha < ? AND tiene_factura = 1 THEN monto END), 0) AS con_factura,
           COALESCE(SUM(CASE WHEN fecha >= ? AND fecha < ? AND tiene_factura = 0 THEN monto END), 0) AS sin_factura,
           COALESCE(SUM(CASE WHEN fecha >= ? AND fecha < ? THEN monto END), 0) AS mes_anterior,
           COUNT(CASE WHEN fecha >= ? AND fecha < ? THEN 1 END) AS cantidad
         FROM gastos WHERE eliminado_en IS NULL`,
        [
          fechas.inicio,
          fechas.fin,
          fechas.inicio,
          fechas.fin,
          fechas.inicio,
          fechas.fin,
          fechas.inicioAnterior,
          fechas.finAnterior,
          fechas.inicio,
          fechas.fin,
        ]
      );
      const r = filasResumen[0];
      resumen = {
        mes_actual: Number(r.mes_actual),
        con_factura: Number(r.con_factura),
        sin_factura: Number(r.sin_factura),
        mes_anterior: Number(r.mes_anterior),
        cantidad: Number(r.cantidad),
      };
    }

    res.json({
      total,
      pagina,
      por_pagina: porPagina,
      gastos: filas.map((g) => ({
        ...g,
        monto: Number(g.monto),
        iva_incluido: Boolean(g.iva_incluido),
        tiene_factura: Boolean(g.tiene_factura),
        recurrente: Boolean(g.recurrente),
      })),
      resumen,
    });
  })
);

// Valida los campos comunes de crear/actualizar un gasto y devuelve el
// objeto ya normalizado listo para el INSERT/UPDATE, o `null` tras
// responder con el error correspondiente.
async function validarCuerpoGasto(req, res) {
  const body = req.body || {};

  const fecha = String(body.fecha || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) {
    res.status(400).json({ error: 'Selecciona la fecha del gasto.' });
    return null;
  }
  if (Number.isNaN(new Date(`${fecha}T00:00:00Z`).getTime())) {
    res.status(400).json({ error: 'La fecha del gasto no es válida.' });
    return null;
  }

  const concepto = sanitizeText(body.concepto, 200);
  if (!concepto) {
    res.status(400).json({ error: 'El concepto del gasto es obligatorio.' });
    return null;
  }

  const proveedor = sanitizeText(body.proveedor, 150) || null;
  const categoria = String(body.categoria || '');
  if (!(await categoriaGastoExiste(categoria))) {
    res.status(400).json({ error: 'Selecciona una categoría válida.' });
    return null;
  }

  const monto = Number(body.monto);
  if (!Number.isFinite(monto) || monto <= 0) {
    res.status(400).json({ error: 'El monto debe ser un número mayor a cero.' });
    return null;
  }
  const montoRedondeado = Math.round(monto * 100) / 100;

  const notas = sanitizeText(body.notas, 2000) || null;

  return {
    fecha,
    concepto,
    proveedor,
    categoria,
    monto: montoRedondeado,
    iva_incluido: booleanoDe(body, 'iva_incluido') ? 1 : 0,
    tiene_factura: booleanoDe(body, 'tiene_factura') ? 1 : 0,
    recurrente: booleanoDe(body, 'recurrente') ? 1 : 0,
    notas,
  };
}

// Registra un gasto. La fecha la manda el administrador (la del gasto,
// no la de captura — la captura siempre se guarda aparte en creado_en).
app.post(
  '/api/admin/gastos',
  adminApiLimiter,
  requiereFeature('gastosHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador', 'ventas'),
  asyncHandler(async (req, res) => {
    const datos = await validarCuerpoGasto(req, res);
    if (!datos) return;

    const ahora = new Date();
    ahora.setMilliseconds(0);
    const [resultado] = await pool.query(
      `INSERT INTO gastos
        (fecha, concepto, proveedor, categoria, monto, iva_incluido, tiene_factura, recurrente, notas, creado_por, creado_en, actualizado_en)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        datos.fecha,
        datos.concepto,
        datos.proveedor,
        datos.categoria,
        datos.monto,
        datos.iva_incluido,
        datos.tiene_factura,
        datos.recurrente,
        datos.notas,
        req.adminUser,
        ahora,
        ahora,
      ]
    );

    res.status(201).json({
      ok: true,
      id: resultado.insertId,
      mensaje: 'Gasto registrado correctamente.',
    });
  })
);

// Actualiza un gasto (solo desde la vista de activos). Si se cambia
// "tiene_factura" a falso y el gasto tenía un comprobante adjunto, el
// archivo se elimina del almacenamiento y los campos del comprobante se
// limpian — un gasto "sin factura" no debe conservar un comprobante.
app.put(
  '/api/admin/gastos/:id',
  adminApiLimiter,
  requiereFeature('gastosHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador', 'ventas'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ error: 'Identificador inválido.' });
    }

    const [filas] = await pool.query('SELECT * FROM gastos WHERE id = ? AND eliminado_en IS NULL', [id]);
    const gasto = filas[0];
    if (!gasto) {
      return res.status(404).json({ error: 'Gasto no encontrado.' });
    }

    const datos = await validarCuerpoGasto(req, res);
    if (!datos) return;

    let comprobanteNombreOriginal = gasto.comprobante_nombre_original;
    let comprobanteNombreGuardado = gasto.comprobante_nombre_guardado;
    let comprobanteMime = gasto.comprobante_mime;
    if (!datos.tiene_factura && gasto.comprobante_nombre_guardado) {
      try {
        await storage.eliminarArchivo(storage.prefijoTenant(req), 'comprobantes', gasto.comprobante_nombre_guardado);
      } catch (e) {
        console.error('No se pudo borrar el comprobante del gasto en el almacenamiento:', e);
      }
      comprobanteNombreOriginal = null;
      comprobanteNombreGuardado = null;
      comprobanteMime = null;
    }

    const ahora = new Date();
    ahora.setMilliseconds(0);
    await pool.query(
      `UPDATE gastos SET fecha = ?, concepto = ?, proveedor = ?, categoria = ?, monto = ?,
         iva_incluido = ?, tiene_factura = ?, recurrente = ?, notas = ?,
         comprobante_nombre_original = ?, comprobante_nombre_guardado = ?, comprobante_mime = ?,
         actualizado_en = ?
       WHERE id = ?`,
      [
        datos.fecha,
        datos.concepto,
        datos.proveedor,
        datos.categoria,
        datos.monto,
        datos.iva_incluido,
        datos.tiene_factura,
        datos.recurrente,
        datos.notas,
        comprobanteNombreOriginal,
        comprobanteNombreGuardado,
        comprobanteMime,
        ahora,
        id,
      ]
    );

    res.json({ ok: true, mensaje: 'Gasto actualizado correctamente.' });
  })
);

// Borrado lógico: manda el gasto a la papelera. No toca el comprobante
// en el almacenamiento ni la fila — se puede restaurar después.
app.delete(
  '/api/admin/gastos/:id',
  adminApiLimiter,
  requiereFeature('gastosHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador', 'ventas'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ error: 'Identificador inválido.' });
    }

    const [filas] = await pool.query('SELECT * FROM gastos WHERE id = ? AND eliminado_en IS NULL', [id]);
    if (!filas[0]) {
      return res.status(404).json({ error: 'Gasto no encontrado.' });
    }

    const ahora = new Date();
    ahora.setMilliseconds(0);
    await pool.query('UPDATE gastos SET eliminado_en = ?, actualizado_en = ? WHERE id = ?', [ahora, ahora, id]);
    res.json({ ok: true, mensaje: 'Gasto movido a la papelera.' });
  })
);

// Restaura un gasto que estaba en la papelera (deshace el borrado lógico).
app.post(
  '/api/admin/gastos/:id/restaurar',
  adminApiLimiter,
  requiereFeature('gastosHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador', 'ventas'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ error: 'Identificador inválido.' });
    }

    const [filas] = await pool.query('SELECT * FROM gastos WHERE id = ? AND eliminado_en IS NOT NULL', [id]);
    if (!filas[0]) {
      return res.status(404).json({ error: 'Gasto no encontrado en la papelera.' });
    }

    const ahora = new Date();
    ahora.setMilliseconds(0);
    await pool.query('UPDATE gastos SET eliminado_en = NULL, actualizado_en = ? WHERE id = ?', [ahora, id]);
    res.json({ ok: true, mensaje: 'Gasto restaurado.' });
  })
);

// Borrado físico: elimina la fila y su comprobante (si lo tiene) del
// almacenamiento, de forma permanente. No se puede deshacer. Se espera
// que el gasto ya esté en la papelera (el frontend solo expone este
// botón ahí).
app.delete(
  '/api/admin/gastos/:id/permanente',
  adminApiLimiter,
  requiereFeature('gastosHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador', 'ventas'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ error: 'Identificador inválido.' });
    }

    const [filas] = await pool.query('SELECT * FROM gastos WHERE id = ? AND eliminado_en IS NOT NULL', [id]);
    const gasto = filas[0];
    if (!gasto) {
      return res.status(404).json({ error: 'Gasto no encontrado en la papelera.' });
    }

    if (gasto.comprobante_nombre_guardado) {
      try {
        await storage.eliminarArchivo(storage.prefijoTenant(req), 'comprobantes', gasto.comprobante_nombre_guardado);
      } catch (e) {
        console.error('No se pudo borrar el comprobante del gasto en el almacenamiento:', e);
      }
    }

    await pool.query('DELETE FROM gastos WHERE id = ?', [id]);
    res.json({ ok: true, mensaje: 'Gasto y su comprobante eliminados permanentemente.' });
  })
);

// Sube (o reemplaza) el comprobante de un gasto — PDF (la factura sola)
// o ZIP (el par PDF + XML de un CFDI). Solo aplica a gastos marcados con
// "tiene_factura"; el filtro de extensión/MIME lo hace multer, y aquí se
// verifica la firma binaria real antes de guardar (mismo patrón que la
// constancia y los tickets).
app.post(
  '/api/admin/gastos/:id/comprobante',
  adminApiLimiter,
  requiereFeature('gastosHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador', 'ventas'),
  (req, res) => {
    subirConTenant(uploadComprobante, 'comprobante', req, res, async (err) => {
      if (err) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          return res.status(413).json({
            error: `El archivo excede el tamaño máximo permitido de ${MAX_FILE_SIZE_MB} MB.`,
          });
        }
        if (err.message === 'TIPO_NO_PERMITIDO') {
          return res.status(400).json({
            error: 'Solo se acepta un PDF (la factura) o un ZIP (con el PDF y el XML de la factura dentro).',
          });
        }
        console.error('Error al subir el comprobante del gasto:', err);
        return res.status(400).json({ error: 'No se pudo procesar el archivo.' });
      }

      try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id)) {
          return res.status(400).json({ error: 'Identificador inválido.' });
        }
        if (!req.file) {
          return res.status(400).json({ error: 'Debes adjuntar el comprobante.' });
        }

        const [filas] = await pool.query('SELECT * FROM gastos WHERE id = ? AND eliminado_en IS NULL', [id]);
        const gasto = filas[0];
        if (!gasto) {
          return res.status(404).json({ error: 'Gasto no encontrado.' });
        }
        if (!gasto.tiene_factura) {
          return res.status(400).json({ error: 'Un gasto marcado sin factura no puede tener comprobante.' });
        }

        // Verificación real del contenido por firma binaria: PDF (%PDF) o
        // ZIP (PK). Un archivo renombrado a ".pdf"/".zip" pero que es otra
        // cosa se rechaza aquí, aunque haya pasado el filtro inicial.
        const mimePdf = detectRealMimeType(req.file.buffer);
        let extension;
        let mime;
        if (mimePdf) {
          extension = '.pdf';
          mime = 'application/pdf';
        } else if (esZipValido(req.file.buffer)) {
          extension = '.zip';
          mime = 'application/zip';
        } else {
          return res.status(400).json({ error: 'El contenido del archivo no es un PDF ni un ZIP válido.' });
        }

        req.file.originalname = Buffer.from(req.file.originalname, 'latin1').toString('utf8');

        const prefijoComprobante = storage.prefijoTenant(req);

        // Borra el comprobante anterior si se está reemplazando. DeleteObject
        // es idempotente, no hace falta comprobar existencia primero.
        if (gasto.comprobante_nombre_guardado) {
          await storage.eliminarArchivo(prefijoComprobante, 'comprobantes', gasto.comprobante_nombre_guardado);
        }

        const storedFilename = `${crypto.randomUUID()}${extension}`;
        await storage.guardarArchivo(prefijoComprobante, 'comprobantes', storedFilename, req.file.buffer, mime);

        const ahora = new Date();
        ahora.setMilliseconds(0);
        await pool.query(
          `UPDATE gastos SET comprobante_nombre_original = ?, comprobante_nombre_guardado = ?,
             comprobante_mime = ?, actualizado_en = ? WHERE id = ?`,
          [req.file.originalname.slice(0, 255), storedFilename, mime, ahora, id]
        );

        res.json({ ok: true, mensaje: 'Comprobante cargado correctamente.' });
      } catch (innerErr) {
        console.error('Error al guardar el comprobante del gasto:', innerErr);
        res.status(500).json({ error: 'Ocurrió un error interno. Intenta de nuevo.' });
      }
    });
  }
);

// Quita el comprobante de un gasto (borra el archivo y limpia los campos).
app.delete(
  '/api/admin/gastos/:id/comprobante',
  adminApiLimiter,
  requiereFeature('gastosHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador', 'ventas'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ error: 'Identificador inválido.' });
    }

    const [filas] = await pool.query('SELECT * FROM gastos WHERE id = ? AND eliminado_en IS NULL', [id]);
    const gasto = filas[0];
    if (!gasto) {
      return res.status(404).json({ error: 'Gasto no encontrado.' });
    }
    if (!gasto.comprobante_nombre_guardado) {
      return res.status(409).json({ error: 'Este gasto no tiene un comprobante cargado.' });
    }

    await storage.eliminarArchivo(storage.prefijoTenant(req), 'comprobantes', gasto.comprobante_nombre_guardado);

    const ahora = new Date();
    ahora.setMilliseconds(0);
    await pool.query(
      `UPDATE gastos SET comprobante_nombre_original = NULL, comprobante_nombre_guardado = NULL,
         comprobante_mime = NULL, actualizado_en = ? WHERE id = ?`,
      [ahora, id]
    );

    res.json({ ok: true, mensaje: 'Comprobante eliminado.' });
  })
);

// Descarga el comprobante de un gasto (para verificarlo o volver a
// descargarlo sin depender de tenerlo en la computadora de quien lo subió).
app.get(
  '/api/admin/gastos/:id/comprobante',
  adminApiLimiter,
  requiereFeature('gastosHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador', 'ventas'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ error: 'Identificador inválido.' });
    }

    const [filas] = await pool.query('SELECT * FROM gastos WHERE id = ?', [id]);
    const gasto = filas[0];
    if (!gasto) {
      return res.status(404).json({ error: 'Gasto no encontrado.' });
    }
    if (!gasto.comprobante_nombre_guardado) {
      return res.status(409).json({ error: 'Este gasto no tiene un comprobante cargado.' });
    }

    const prefijoComprobanteGet = storage.prefijoTenant(req);
    if (!(await storage.existeArchivo(prefijoComprobanteGet, 'comprobantes', gasto.comprobante_nombre_guardado))) {
      return res.status(404).json({ error: 'El comprobante ya no existe en el servidor.' });
    }

    res.setHeader('Content-Type', gasto.comprobante_mime || 'application/octet-stream');
    const originalName = gasto.comprobante_nombre_original || `comprobante-${gasto.id}.pdf`;
    const asciiFallback = originalName.replace(/[^\x20-\x7E]/g, '_').replace(/"/g, "'");
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${asciiFallback}"; filename*=UTF-8''${encodeURIComponent(originalName)}`
    );
    await storage.enviarArchivoARespuesta(prefijoComprobanteGet, 'comprobantes', gasto.comprobante_nombre_guardado, res);
  })
);

// Categorías de gastos, EDITABLES desde el popup de "Registrar gasto"
// (ver PROJECT_STATE.md, segmento "Categorías editables") — antes era
// una lista cerrada en código; ahora vive en la tabla categorias_gastos
// (ver ensureSchema en db.js). Mismo perfil que el resto de Gastos.
app.get(
  '/api/admin/gastos/categorias',
  adminApiLimiter,
  requiereFeature('gastosHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador', 'ventas'),
  asyncHandler(async (req, res) => {
    const categorias = await listarCategoriasGastos();
    res.json({ categorias });
  })
);

app.post(
  '/api/admin/gastos/categorias',
  adminApiLimiter,
  requiereFeature('gastosHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador', 'ventas'),
  asyncHandler(async (req, res) => {
    const resultado = await crearCategoriaGasto(req.body && req.body.etiqueta);
    if (resultado.error) {
      return res.status(400).json({ error: resultado.error });
    }
    res.status(201).json({ ok: true, categoria: resultado, mensaje: 'Categoría creada.' });
  })
);

// Renombra una categoría — el slug interno NUNCA cambia, así que los
// gastos que ya la usan simplemente ven la nueva etiqueta.
app.put(
  '/api/admin/gastos/categorias/:id',
  adminApiLimiter,
  requiereFeature('gastosHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador', 'ventas'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ error: 'Identificador inválido.' });
    }
    const resultado = await renombrarCategoriaGasto(id, req.body && req.body.etiqueta);
    if (resultado.error) {
      return res.status(resultado.status || 400).json({ error: resultado.error });
    }
    res.json({ ok: true, categoria: resultado, mensaje: 'Categoría actualizada.' });
  })
);

// Con gastos asociados, solo se desactiva (deja de ofrecerse para altas
// nuevas); sin gastos, se borra de verdad. Nunca aplica a la protegida
// ("otro" — respaldo de toda la gráfica de categorías).
app.delete(
  '/api/admin/gastos/categorias/:id',
  adminApiLimiter,
  requiereFeature('gastosHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador', 'ventas'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ error: 'Identificador inválido.' });
    }
    const resultado = await eliminarCategoriaGasto(id);
    if (resultado.error) {
      return res.status(resultado.status || 400).json({ error: resultado.error });
    }
    res.json({
      ok: true,
      mensaje: resultado.desactivada
        ? 'Categoría desactivada (tiene gastos asociados, ya no se ofrece para nuevas altas).'
        : 'Categoría eliminada.',
    });
  })
);

// Contraparte de la desactivación de arriba — vuelve a ofrecer la
// categoría en el <select> de alta sin tocar el slug ni los gastos
// que ya la usan (mismo criterio de papelera+restaurar del resto de la app).
app.post(
  '/api/admin/gastos/categorias/:id/reactivar',
  adminApiLimiter,
  requiereFeature('gastosHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador', 'ventas'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ error: 'Identificador inválido.' });
    }
    const resultado = await reactivarCategoriaGasto(id);
    if (resultado.error) {
      return res.status(resultado.status || 400).json({ error: resultado.error });
    }
    res.json({ ok: true, mensaje: 'Categoría reactivada.' });
  })
);

// Clasificación fijo/variable (ver PROJECT_STATE.md, KPI "Gastos
// Variables/Flexibles" del modal ampliado de "Distribución de gastos por
// categoría") — no afecta el CHECK de negocio de `gastos`, es solo
// metadata de la categoría para agrupar en Resumen financiero.
app.put(
  '/api/admin/gastos/categorias/:id/tipo',
  adminApiLimiter,
  requiereFeature('gastosHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador', 'ventas'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ error: 'Identificador inválido.' });
    }
    const resultado = await actualizarTipoCategoriaGasto(id, req.body && req.body.tipo);
    if (resultado.error) {
      return res.status(resultado.status || 400).json({ error: resultado.error });
    }
    res.json({ ok: true, categoria: resultado, mensaje: 'Tipo actualizado.' });
  })
);

// ---------------------------------------------------------------------
// Inventarios — segmento 2: CRUD backend + kardex (ver inventarios.md).
// Motor de existencias/concurrencia ya vive en utils/inventario.js
// (segmento 1); este bloque solo valida entrada HTTP y arma respuestas,
// mismo patrón que Gastos arriba. Auditoría de POST/PUT/DELETE es
// automática (middleware global de /api/admin más arriba, segmento 7).
// ---------------------------------------------------------------------

// Punto 158 — Periodos archivados (Ventas+Gastos) para poblar el
// selector de "Mes actual / periodo" en el frontend. Devuelve los
// YYYY-MM distintos que ya tienen al menos una fila archivada.
app.get(
  '/api/admin/periodos-archivados',
  adminApiLimiter,
  requiereFeature(['ventasHabilitado', 'gastosHabilitado']),
  requireAdminAuth,
  requireAdminArea('administrador', 'ventas'),
  asyncHandler(async (req, res) => {
    const [vRows] = await pool.query(
      "SELECT DISTINCT periodo_archivado AS periodo FROM ordenes_compra WHERE periodo_archivado IS NOT NULL ORDER BY periodo DESC"
    );
    const [gRows] = await pool.query(
      "SELECT DISTINCT periodo_archivado AS periodo FROM gastos WHERE periodo_archivado IS NOT NULL ORDER BY periodo DESC"
    );
    const set = new Set([...vRows.map((r) => r.periodo), ...gRows.map((r) => r.periodo)]);
    const periodos = [...set].sort().reverse();
    res.json({ periodos, ventas: vRows.map((r) => r.periodo), gastos: gRows.map((r) => r.periodo) });
  })
);

// D8/§0.6: con el switch apagado, el módulo completo responde
// INV_MODULO_INACTIVO — NUNCA se aplica a /configuracion (si no, nadie
// podría prender el switch desde ahí mismo).
async function requireInventarioActivo(req, res, next) {
  try {
    if (await inventarioActivo()) return next();
    return res.status(403).json({ error: 'INV_MODULO_INACTIVO', mensaje: 'El módulo de Inventarios no está activo para esta empresa.' });
  } catch (err) {
    next(err);
  }
}

async function obtenerAlmacenDefectoId() {
  const [filas] = await pool.query('SELECT id FROM almacenes WHERE codigo = ? LIMIT 1', [ALMACEN_DEFECTO_CODIGO]);
  return filas.length > 0 ? filas[0].id : null;
}

// ---------- Importador masivo CSV/XLSX (§34, segmento 5) ----------

function streamABuffer(stream) {
  return new Promise((resolve, reject) => {
    const trozos = [];
    stream.on('data', (trozo) => trozos.push(trozo));
    stream.on('end', () => resolve(Buffer.concat(trozos)));
    stream.on('error', reject);
  });
}

function carpetaImportacion(id) {
  return `inventarios/imports/${id}`;
}

function nombreArchivoImportacion(formato) {
  if (formato === 'xlsx') return 'original.xlsx';
  if (formato === 'xls') return 'original.xls';
  return 'original.csv';
}

const CAMPOS_IMPORTABLES_NOMBRES = new Set(CAMPOS_IMPORTABLES.map((c) => c.campo));

// Resolución de valores de catálogo (punto 397, propuesta 1 "agrupar por
// valor"): { [campo]: { [valorOriginal en minúsculas]: valorNuevo } },
// nunca se confía tal cual en lo que mande el cliente — campo debe ser uno
// real de CAMPOS_IMPORTABLES (filtra cualquier clave ajena, incluida
// "__proto__" como posible "campo") y cada valor se sanea con sanitizeText.
function sanitizarValorOverrides(crudo) {
  if (!crudo || typeof crudo !== 'object') return {};
  const limpio = {};
  for (const campo of Object.keys(crudo)) {
    if (!CAMPOS_IMPORTABLES_NOMBRES.has(campo)) continue;
    const valores = crudo[campo];
    if (!valores || typeof valores !== 'object') continue;
    const valoresLimpios = {};
    for (const claveValor of Object.keys(valores)) {
      if (claveValor === '__proto__' || claveValor === 'constructor' || claveValor === 'prototype') continue;
      const nuevo = valores[claveValor];
      if (typeof nuevo !== 'string' || !nuevo.trim()) continue;
      const claveLimpia = sanitizeText(String(claveValor), 200).toLowerCase();
      if (!claveLimpia) continue;
      valoresLimpios[claveLimpia] = sanitizeText(nuevo, 200);
    }
    if (Object.keys(valoresLimpios).length > 0) limpio[campo] = valoresLimpios;
  }
  return limpio;
}

// Resolución de precio/proveedor pegados al texto (punto 398): el usuario
// decide, por campo, a qué campo del sistema mandar cada pieza detectada o
// si descartarla — nunca se asume un destino por default. Igual que
// sanitizarValorOverrides, el campo debe ser uno real y los destinos vienen
// de una lista cerrada (nunca texto libre del cliente).
const DESTINOS_PROVEEDOR_VALIDOS = new Set(['proveedor_principal', 'notas', 'descartar']);
const DESTINOS_PRECIO_VALIDOS = new Set(['costo', 'notas', 'descartar']);
function sanitizarLimpiezaMezcla(crudo) {
  if (!crudo || typeof crudo !== 'object') return {};
  const limpio = {};
  for (const campo of Object.keys(crudo)) {
    if (!CAMPOS_IMPORTABLES_NOMBRES.has(campo)) continue;
    const decision = crudo[campo];
    if (!decision || typeof decision !== 'object') continue;
    const decisionLimpia = {};
    if (typeof decision.proveedor === 'string' && DESTINOS_PROVEEDOR_VALIDOS.has(decision.proveedor)) decisionLimpia.proveedor = decision.proveedor;
    if (typeof decision.precio === 'string' && DESTINOS_PRECIO_VALIDOS.has(decision.precio)) decisionLimpia.precio = decision.precio;
    if (Object.keys(decisionLimpia).length > 0) limpio[campo] = decisionLimpia;
  }
  return limpio;
}

// Una importación "ejecutando" cuyo progreso no se actualiza en
// IMPORT_EJECUCION_TIMEOUT_MS significa que el proceso que la corría murió
// (reinicio/crash del backend, p. ej. a mitad de un catálogo grande) sin
// que la fila se entere — se queda en 'ejecutando' PARA SIEMPRE: bloquea
// cualquier importación nueva (candado "una a la vez") y deja la barra de
// progreso del admin congelada en el navegador sin ninguna explicación
// (el síntoma que describe el usuario como "ya no carga"). Se detecta en
// los 2 únicos puntos donde el código lee ese estado — nunca se asume que
// "ejecutando" sigue vivo sin revisar cuánto hace que se actualizó.
const IMPORT_EJECUCION_TIMEOUT_MS = 10 * 60 * 1000;

function importacionEjecucionAbandonada(fila) {
  if (!fila || fila.estado !== 'ejecutando') return false;
  const actualizadoEn = new Date(fila.actualizado_en).getTime();
  return Number.isFinite(actualizadoEn) && Date.now() - actualizadoEn > IMPORT_EJECUCION_TIMEOUT_MS;
}

async function liberarImportacionAbandonadaSiAplica(fila) {
  if (!importacionEjecucionAbandonada(fila)) return fila;
  await pool.query(
    "UPDATE imp_importaciones SET estado = 'error', actualizado_en = ? WHERE id = ? AND estado = 'ejecutando'",
    [new Date(), fila.id]
  );
  return { ...fila, estado: 'error' };
}

async function obtenerImportacionOResponder(id, res) {
  const importacionId = Number(id);
  if (!Number.isInteger(importacionId)) {
    res.status(400).json({ error: 'Identificador inválido.' });
    return null;
  }
  const [filas] = await pool.query('SELECT * FROM imp_importaciones WHERE id = ? LIMIT 1', [importacionId]);
  if (filas.length === 0) {
    res.status(404).json({ error: 'Importación no encontrada.' });
    return null;
  }
  return liberarImportacionAbandonadaSiAplica(filas[0]);
}

function serializarImportacion(fila) {
  return {
    id: fila.id,
    formato: fila.formato,
    nombre_original: fila.nombre_original,
    hoja: fila.hoja,
    fila_encabezados: fila.fila_encabezados,
    encoding_usado: fila.encoding_usado,
    cabeceras: fila.cabeceras_json ? (typeof fila.cabeceras_json === 'string' ? JSON.parse(fila.cabeceras_json) : fila.cabeceras_json) : [],
    mapeo: fila.mapeo_json ? (typeof fila.mapeo_json === 'string' ? JSON.parse(fila.mapeo_json) : fila.mapeo_json) : null,
    modo_errores: fila.modo_errores,
    sobrescribir_vacios: Boolean(fila.sobrescribir_vacios),
    conservar_extra: Boolean(fila.conservar_extra),
    estado: fila.estado,
    total_filas: fila.total_filas,
    filas_ok: fila.filas_ok,
    filas_error: fila.filas_error,
    progreso: fila.progreso,
    productos_creados: fila.productos_creados,
    productos_actualizados: fila.productos_actualizados,
    creado_en: fila.creado_en,
    actualizado_en: fila.actualizado_en,
  };
}

// Relee el archivo original desde MinIO y lo vuelve a parsear con los MISMOS
// parámetros guardados (hoja, fila de encabezados) — el archivo archivado en
// §34.9 existe justo para esto ("auditoría y reprocesamiento"): ni el mapeo
// confirmado ni las filas validadas se duplican en MySQL, se reconstruyen
// bajo demanda cada vez que hacen falta (PUT /mapeo y POST /ejecutar).
async function releerArchivoImportacion(req, importacion) {
  const prefijo = storage.prefijoTenant(req);
  const { stream } = await storage.obtenerArchivo(prefijo, carpetaImportacion(importacion.id), nombreArchivoImportacion(importacion.formato));
  const buffer = await streamABuffer(stream);
  if (importacion.formato === 'xlsx') {
    return parsearArchivoXLSX(buffer, importacion.hoja);
  }
  if (importacion.formato === 'xls') {
    return parsearArchivoXLS(buffer, importacion.hoja);
  }
  return parsearArchivoCSV(buffer);
}

// ---------- Configuración (D8/D10, §0.6) — SIN requireInventarioActivo ----------

app.get(
  '/api/admin/inventarios/configuracion',
  adminApiLimiter,
  requiereFeature('inventariosHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador', 'inventario'),
  asyncHandler(async (req, res) => {
    res.json({ configuracion: await obtenerConfigInventario() });
  })
);

app.put(
  '/api/admin/inventarios/configuracion/:clave',
  adminApiLimiter,
  requiereFeature('inventariosHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador', 'inventario'),
  asyncHandler(async (req, res) => {
    const { clave } = req.params;
    if (!CLAVES_CONFIG_INVENTARIO[clave]) {
      return res.status(400).json({ error: `Clave de configuración no reconocida: ${clave}.` });
    }
    const valor = req.body && typeof req.body.valor !== 'undefined' ? String(req.body.valor) : '';

    // "Solamente servicios": no se puede encender con productos físicos
    // ya activos en el catálogo — se sentiría como que el inventario
    // "desapareció" aunque los datos sigan intactos. Dar de baja/archivar
    // esos productos primero (mismo criterio ya aprobado en la propuesta).
    if (clave === 'inv_solo_servicios' && valor === '1') {
      if (!(await inventarioActivo())) {
        return res.status(400).json({
          error: 'INV_MODULO_INACTIVO',
          mensaje: 'Activa primero "Inventario activo" antes de encender "Solamente servicios".',
        });
      }
      const [[fila]] = await pool.query(
        "SELECT COUNT(*) AS total FROM productos WHERE eliminado_en IS NULL AND estado = 'activo' AND tipo = 'producto'"
      );
      if (Number(fila.total) > 0) {
        return res.status(400).json({
          error: 'INV_HAY_PRODUCTOS_ACTIVOS',
          mensaje: `No puedes activar "Solamente servicios" con ${fila.total} producto${Number(fila.total) === 1 ? '' : 's'} activo${Number(fila.total) === 1 ? '' : 's'} en el catálogo. Da de baja o archiva esos productos primero.`,
        });
      }
    }

    const resultado = await setValorConfig(clave, valor);
    if (resultado.error) {
      return res.status(400).json({ error: resultado.error });
    }
    res.json({ ok: true, ...resultado });
  })
);

// ---------- Diccionario de datos (§56, página de ayuda) — SIN
// requireInventarioActivo: sirve para entender el módulo ANTES de
// activarlo. No depende del tenant (mismo diccionario para todos), así
// que el cliente puede cachearlo sin invalidación especial. ----------

app.get(
  '/api/admin/inventarios/diccionario',
  adminApiLimiter,
  requiereFeature('inventariosHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador', 'inventario'),
  asyncHandler(async (req, res) => {
    res.json({ diccionario: obtenerDiccionarioInventario() });
  })
);

// ---------- Categorías ----------

app.get(
  '/api/admin/inventarios/categorias',
  adminApiLimiter,
  requiereFeature('inventariosHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador', 'inventario'),
  requireInventarioActivo,
  asyncHandler(async (req, res) => {
    res.json({ categorias: await listarCategoriasInventario() });
  })
);

app.post(
  '/api/admin/inventarios/categorias',
  adminApiLimiter,
  requiereFeature('inventariosHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador', 'inventario'),
  requireInventarioActivo,
  asyncHandler(async (req, res) => {
    const resultado = await crearCategoriaInventario(req.body && req.body.nombre);
    if (resultado.error) {
      return res.status(resultado.status || 400).json({ error: resultado.error });
    }
    res.status(201).json({ ok: true, categoria: resultado, mensaje: 'Categoría creada.' });
  })
);

app.put(
  '/api/admin/inventarios/categorias/:id',
  adminApiLimiter,
  requiereFeature('inventariosHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador', 'inventario'),
  requireInventarioActivo,
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Identificador inválido.' });
    const resultado = await renombrarCategoriaInventario(id, req.body && req.body.nombre);
    if (resultado.error) {
      return res.status(resultado.status || 400).json({ error: resultado.error });
    }
    res.json({ ok: true, categoria: resultado, mensaje: 'Categoría actualizada.' });
  })
);

app.delete(
  '/api/admin/inventarios/categorias/:id',
  adminApiLimiter,
  requiereFeature('inventariosHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador', 'inventario'),
  requireInventarioActivo,
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Identificador inválido.' });
    const resultado = await eliminarCategoriaInventario(id);
    if (resultado.error) {
      return res.status(resultado.status || 400).json({ error: resultado.error });
    }
    res.json({
      ok: true,
      mensaje: resultado.desactivada
        ? 'Categoría desactivada (tiene productos asociados, ya no se ofrece para nuevas altas).'
        : 'Categoría eliminada.',
    });
  })
);

app.post(
  '/api/admin/inventarios/categorias/:id/reactivar',
  adminApiLimiter,
  requiereFeature('inventariosHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador', 'inventario'),
  requireInventarioActivo,
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Identificador inválido.' });
    const resultado = await reactivarCategoriaInventario(id);
    if (resultado.error) {
      return res.status(resultado.status || 400).json({ error: resultado.error });
    }
    res.json({ ok: true, mensaje: 'Categoría reactivada.' });
  })
);

// ---------- Unidades de medida (§9) ----------

app.get(
  '/api/admin/inventarios/unidades',
  adminApiLimiter,
  requiereFeature('inventariosHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador', 'inventario'),
  requireInventarioActivo,
  asyncHandler(async (req, res) => {
    const [filas] = await pool.query('SELECT id, nombre, abreviatura, permite_decimales FROM unidades_medida ORDER BY nombre ASC');
    res.json({
      unidades: filas.map((u) => ({ id: u.id, nombre: u.nombre, abreviatura: u.abreviatura, permite_decimales: Boolean(u.permite_decimales) })),
    });
  })
);

app.post(
  '/api/admin/inventarios/unidades',
  adminApiLimiter,
  requiereFeature('inventariosHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador', 'inventario'),
  requireInventarioActivo,
  asyncHandler(async (req, res) => {
    const nombre = sanitizeText(req.body && req.body.nombre, 50);
    const abreviatura = sanitizeText(req.body && req.body.abreviatura, 10);
    if (!nombre || !abreviatura) {
      return res.status(400).json({ error: 'Nombre y abreviatura son obligatorios.' });
    }
    const [existente] = await pool.query('SELECT id FROM unidades_medida WHERE nombre = ? LIMIT 1', [nombre]);
    if (existente.length > 0) {
      return res.status(400).json({ error: 'Ya existe una unidad con ese nombre.' });
    }
    const [resultado] = await pool.query(
      'INSERT INTO unidades_medida (nombre, abreviatura, creado_en) VALUES (?, ?, ?)',
      [nombre, abreviatura, new Date()]
    );
    res.status(201).json({ ok: true, id: resultado.insertId, nombre, abreviatura });
  })
);

// ---------- Productos ----------

// Punto 213/339: ventana del indicador "Por vencer" — cuenta juntos
// productos YA vencidos y los que vencen dentro de esta cantidad de días.
// Antes era una constante fija (30); ahora es el mayor valor entre las
// reglas escalonadas configurables en Configuraciones → Notificaciones
// (obtenerDiasMaximoAvisoExpiracion(), backend/utils/config.js) — mismo
// criterio compartido entre el filtro de la lista (ventana emergente) y
// el conteo del dashboard, para que nunca puedan desincronizarse entre sí
// (mismo criterio que utilidad_neta en /resumen-financiero).

function formatearProducto(p, existenciaDisponible, prefijoRuta) {
  prefijoRuta = prefijoRuta || '';
  return {
    id: p.id,
    sku: p.sku,
    codigo_barras: p.codigo_barras,
    nombre: p.nombre,
    categoria_id: p.categoria_id,
    unidad_id: p.unidad_id,
    tipo: p.tipo,
    moneda: p.moneda || 'MXN',
    costo: p.costo === null ? null : Number(p.costo),
    costo_promedio: Number(p.costo_promedio),
    ultimo_costo: p.ultimo_costo === null ? null : Number(p.ultimo_costo),
    precio: p.precio === null ? null : Number(p.precio),
    stock_minimo: p.stock_minimo === null ? null : Number(p.stock_minimo),
    stock_maximo: p.stock_maximo === null ? null : Number(p.stock_maximo),
    punto_reorden: p.punto_reorden === null ? null : Number(p.punto_reorden),
    estado: p.estado,
    proveedor_principal: p.proveedor_principal,
    marca: p.marca,
    fecha_expiracion: p.fecha_expiracion || null,
    requiere_receta: Boolean(p.requiere_receta),
    vendido_por_peso: Boolean(p.vendido_por_peso),
    usa_lotes: Boolean(p.usa_lotes),
    cantidad_minima_pedido: p.cantidad_minima_pedido === null || p.cantidad_minima_pedido === undefined ? null : Number(p.cantidad_minima_pedido),
    notas: p.notas,
    // Datos migrados por el importador masivo (§34.4) que todavía no tienen
    // campo formal — nunca participa en lógica de negocio, solo consulta.
    extra: p.extra ? (typeof p.extra === 'string' ? JSON.parse(p.extra) : p.extra) : null,
    creado_en: p.creado_en,
    actualizado_en: p.actualizado_en,
    disponible: existenciaDisponible === undefined || existenciaDisponible === null ? null : Number(existenciaDisponible),
    // Punto 159 (Segmento B): solo la URL, nunca la key de MinIO —
    // mismo criterio que marca_logo_url. null si el producto no tiene
    // imagen todavía (evita una petición al backend que solo daría 404).
    // "?t=" es cache-busting: reemplazar la imagen sobreescribe la MISMA
    // key en MinIO (nombre de archivo fijo, no uuid), así que sin esto
    // el navegador seguiría mostrando la versión vieja hasta agotar
    // Cache-Control.
    imagen_url: p.imagen_key ? `${prefijoRuta}/api/admin/inventarios/productos/${p.id}/imagen?t=${new Date(p.imagen_actualizada_en).getTime()}` : null,
    imagen_thumb_url: p.imagen_thumb_key ? `${prefijoRuta}/api/admin/inventarios/productos/${p.id}/imagen?v=thumb&t=${new Date(p.imagen_actualizada_en).getTime()}` : null,
  };
}

// Valida el cuerpo de crear/editar un producto y devuelve el objeto ya
// normalizado, o `null` tras responder con el error correspondiente —
// mismo patrón que validarCuerpoGasto() de arriba.
async function validarCuerpoProducto(req, res, idExcluir = null) {
  const body = req.body || {};

  const nombre = sanitizeText(body.nombre, 200);
  if (!nombre) {
    res.status(400).json({ error: 'El nombre del producto es obligatorio.' });
    return null;
  }

  const sku = sanitizeText(body.sku, 60);
  if (!sku) {
    res.status(400).json({ error: 'El SKU es obligatorio.' });
    return null;
  }
  if (await skuEnUso(sku, idExcluir)) {
    res.status(400).json({ error: 'INV_SKU_DUPLICADO', mensaje: 'Ya existe un producto con ese SKU.' });
    return null;
  }

  const tipo = body.tipo === 'servicio' ? 'servicio' : 'producto';
  const moneda = body.moneda === 'USD' ? 'USD' : 'MXN';

  // "Solamente servicios": bloquea la ALTA de un producto físico nuevo
  // por completo (sin importar el estado que traiga). La edición de uno
  // que ya existiera de antes del switch (inactivo/archivado) sigue
  // permitida para corregir datos — el segundo guard, más abajo una vez
  // calculado `estado`, cierra el hueco real de REACTIVARLO mientras el
  // switch sigue encendido (editar y mandar estado:'activo' se saltaba
  // este primer guard por completo, idExcluir !== null).
  const soloServicios = await soloServiciosActivo();
  if (tipo === 'producto' && idExcluir === null && soloServicios) {
    res.status(400).json({
      error: 'INV_SOLO_SERVICIOS_ACTIVO',
      mensaje: 'Con "Solamente servicios" activo solo puedes dar de alta servicios.',
    });
    return null;
  }

  // Punto 179: un servicio no tiene código de barras (nunca se escanea) —
  // se ignora lo que mande el body sin siquiera validar duplicidad.
  const codigoBarras = tipo === 'servicio' ? null : sanitizeText(body.codigo_barras, 60) || null;
  if (codigoBarras && (await codigoBarrasEnUso(codigoBarras, idExcluir))) {
    res.status(400).json({ error: 'Ya existe un producto con ese código de barras.' });
    return null;
  }

  // Punto 179 + [Servicio en paquete]: un servicio solo admite un
  // subconjunto pequeño de unidades — "Hora" (cobro por tiempo, horas
  // enteras) o "Paquete" (precio fijo por todo el servicio, sin importar
  // el tiempo) — NUNCA el catálogo completo (Litro/Kilogramo no aplican
  // a un servicio). Se valida del lado del servidor lo que mande el
  // body, no solo lo que el modal del frontend ya restrinja visualmente.
  // Sin `unidad_id` en el body (compatibilidad con integraciones viejas
  // de antes de esta unidad nueva), cae al default histórico: "Hora".
  let unidadId;
  if (tipo === 'servicio') {
    const unidadSolicitadaId = Number(body.unidad_id);
    if (Number.isInteger(unidadSolicitadaId)) {
      const nombreUnidadSolicitada = await obtenerNombreUnidadPorId(unidadSolicitadaId);
      if (!nombreUnidadSolicitada || !UNIDADES_SERVICIO_VALIDAS.includes(nombreUnidadSolicitada)) {
        res.status(400).json({
          error: 'INV_UNIDAD_SERVICIO_INVALIDA',
          mensaje: `Un servicio solo admite la unidad ${UNIDADES_SERVICIO_VALIDAS.map((n) => `"${n}"`).join(' o ')}.`,
        });
        return null;
      }
      unidadId = unidadSolicitadaId;
    } else {
      unidadId = await obtenerUnidadServicioId();
      if (!unidadId) {
        res.status(400).json({ error: 'INV_UNIDAD_SERVICIO_NO_CONFIGURADA', mensaje: 'La unidad "Hora" no está configurada en el catálogo.' });
        return null;
      }
    }
  } else {
    unidadId = Number(body.unidad_id);
    if (!Number.isInteger(unidadId) || !(await unidadExisteId(unidadId))) {
      res.status(400).json({ error: 'INV_UNIDAD_INVALIDA', mensaje: 'Selecciona una unidad de medida válida.' });
      return null;
    }
  }

  let categoriaId = null;
  if (body.categoria_id !== undefined && body.categoria_id !== null && body.categoria_id !== '') {
    categoriaId = Number(body.categoria_id);
    if (!Number.isInteger(categoriaId)) {
      res.status(400).json({ error: 'Categoría inválida.' });
      return null;
    }
  }

  // Bug real en producción (punto 552/555): un precio capturado como
  // "4,000" (coma de miles, convención normal en MXN) llegaba aquí crudo
  // y Number("4,000") es NaN — el frontend ya limpia la coma antes de
  // mandarlo, pero esta función también la tolera por si acaso (defensa
  // en profundidad, mismo criterio que el resto de esta validación).
  function numeroOpcional(valor) {
    if (valor === undefined || valor === null || valor === '') return null;
    const limpio = typeof valor === 'string' ? valor.replace(/,/g, '') : valor;
    const n = Number(limpio);
    return Number.isFinite(n) ? n : NaN;
  }

  const costo = numeroOpcional(body.costo);
  const precio = numeroOpcional(body.precio);
  let stockMinimo = numeroOpcional(body.stock_minimo);
  let stockMaximo = numeroOpcional(body.stock_maximo);
  let puntoReorden = numeroOpcional(body.punto_reorden);
  // Antes se validaban los 5 juntos con un solo mensaje genérico
  // ("Alguno de los campos numéricos no es válido") que nunca decía
  // cuál — el frontend no tenía forma de ponerle foco al campo real.
  // Cada campo tiene ahora su propio código, consumido por
  // setFieldError() en admin.js para enfocar exactamente ese campo.
  const CAMPOS_NUMERICOS_PRODUCTO = [
    { valor: costo, codigo: 'INV_COSTO_INVALIDO', mensaje: 'El costo debe ser un número mayor o igual a cero.', negativoInvalido: true },
    { valor: precio, codigo: 'INV_PRECIO_INVALIDO', mensaje: 'El precio debe ser un número mayor o igual a cero.', negativoInvalido: true },
    { valor: stockMinimo, codigo: 'INV_STOCK_MINIMO_INVALIDO', mensaje: 'El stock mínimo debe ser un número.', negativoInvalido: false },
    { valor: stockMaximo, codigo: 'INV_STOCK_MAXIMO_INVALIDO', mensaje: 'El stock máximo debe ser un número.', negativoInvalido: false },
    { valor: puntoReorden, codigo: 'INV_PUNTO_REORDEN_INVALIDO', mensaje: 'El punto de reorden debe ser un número.', negativoInvalido: false },
  ];
  for (const campo of CAMPOS_NUMERICOS_PRODUCTO) {
    const invalido = Number.isNaN(campo.valor) || (campo.negativoInvalido && campo.valor !== null && campo.valor < 0);
    if (invalido) {
      res.status(400).json({ error: campo.codigo, mensaje: campo.mensaje });
      return null;
    }
  }

  const estado = ['activo', 'inactivo', 'archivado'].includes(body.estado) ? body.estado : 'activo';

  // Cierra el hueco del guard de arriba: reactivar (editar → estado
  // 'activo') un producto físico archivado/inactivo mientras "Solamente
  // servicios" sigue encendido reintroduce exactamente el estado que el
  // switch de configuración impide encender en primer lugar. Editar OTROS
  // campos de ese mismo producto sin tocar su estado (o dejándolo
  // inactivo/archivado) sigue permitido.
  if (tipo === 'producto' && estado === 'activo' && idExcluir !== null && soloServicios) {
    res.status(400).json({
      error: 'INV_SOLO_SERVICIOS_ACTIVO',
      mensaje: 'Con "Solamente servicios" activo no puedes reactivar un producto — solo los servicios pueden estar activos.',
    });
    return null;
  }

  const proveedorPrincipal = sanitizeText(body.proveedor_principal, 200) || null;
  const marca = sanitizeText(body.marca, 100) || null;
  const notas = sanitizeTextoLibre(body.notas, 2000) || null;

  // Punto 213: fecha de expiración opcional, POR PRODUCTO — nunca aplica
  // a servicios (mismo criterio que stock mínimo/máximo/punto de
  // reorden, forzado más abajo junto con esos 3). Sin restricción de
  // "no en el pasado": se puede capturar stock ya vencido a propósito.
  let fechaExpiracion = null;
  const fechaExpiracionTexto = sanitizeText(body.fecha_expiracion, 10);
  if (fechaExpiracionTexto) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fechaExpiracionTexto) || Number.isNaN(new Date(`${fechaExpiracionTexto}T00:00:00Z`).getTime())) {
      res.status(400).json({ error: 'La fecha de expiración debe ser YYYY-MM-DD.' });
      return null;
    }
    fechaExpiracion = fechaExpiracionTexto;
  }

  // Punto 179: un servicio no tiene mínimos/máximos/punto de reorden de
  // existencia (nunca genera movimientos, D11) — se ignora cualquier
  // valor que mande el body y queda NA en la base de datos.
  if (tipo === 'servicio') {
    stockMinimo = null;
    stockMaximo = null;
    puntoReorden = null;
    fechaExpiracion = null;
  }

  // Arquitectura A ("Registrar venta" por giro de negocio, punto en
  // curso): 2 flags simples, solo aplican a producto físico (nunca a
  // servicio, mismo criterio que fecha_expiracion de arriba) — se usan
  // únicamente cuando el tenant está en modo 'farmacia'/'abarrotes', pero
  // viven en el catálogo para cualquier tenant.
  const requiereReceta = tipo === 'producto' && (body.requiere_receta === true || body.requiere_receta === 'true');
  const vendidoPorPeso = tipo === 'producto' && (body.vendido_por_peso === true || body.vendido_por_peso === 'true');
  // Arquitectura A, modo "materiaprima" (punto en curso): mismo criterio
  // que requiereReceta/vendidoPorPeso arriba — solo aplica a producto
  // físico, vive en el catálogo para cualquier tenant/giro.
  const usaLotes = tipo === 'producto' && (body.usa_lotes === true || body.usa_lotes === 'true');
  let cantidadMinimaPedido = null;
  if (tipo === 'producto' && body.cantidad_minima_pedido !== undefined && body.cantidad_minima_pedido !== null && body.cantidad_minima_pedido !== '') {
    const minimo = numeroOpcional(body.cantidad_minima_pedido);
    if (!Number.isFinite(minimo) || minimo <= 0) {
      res.status(400).json({ error: 'La cantidad mínima de pedido debe ser un número mayor a cero.' });
      return null;
    }
    cantidadMinimaPedido = minimo;
  }

  return {
    nombre,
    sku,
    codigoBarras,
    categoriaId,
    unidadId,
    tipo,
    moneda,
    costo,
    precio,
    stockMinimo,
    stockMaximo,
    puntoReorden,
    estado,
    proveedorPrincipal,
    marca,
    fechaExpiracion,
    notas,
    requiereReceta,
    vendidoPorPeso,
    usaLotes,
    cantidadMinimaPedido,
  };
}

app.get(
  '/api/admin/inventarios/productos',
  adminApiLimiter,
  requiereFeature('inventariosHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador', 'inventario'),
  requireInventarioActivo,
  asyncHandler(async (req, res) => {
    const verPapelera = req.query.papelera === 'true';
    const pagina = Math.max(1, Number(req.query.pagina) || 1);
    const porPagina = Math.min(200, Math.max(5, Number(req.query.por_pagina) || 50));

    const condiciones = ['1=1'];
    const params = [];
    if (req.query.categoria_id && Number.isInteger(Number(req.query.categoria_id))) {
      condiciones.push('p.categoria_id = ?');
      params.push(Number(req.query.categoria_id));
    }
    if (['activo', 'inactivo', 'archivado'].includes(req.query.estado)) {
      condiciones.push('p.estado = ?');
      params.push(req.query.estado);
    }
    if (['producto', 'servicio'].includes(req.query.tipo)) {
      condiciones.push('p.tipo = ?');
      params.push(req.query.tipo);
    }
    const busqueda = typeof req.query.busqueda === 'string' ? req.query.busqueda.trim() : '';
    if (busqueda) {
      const patron = `%${busqueda}%`;
      condiciones.push('(p.nombre LIKE ? OR p.sku LIKE ? OR p.codigo_barras LIKE ? OR p.proveedor_principal LIKE ? OR p.marca LIKE ?)');
      params.push(patron, patron, patron, patron, patron);
    }
    // Punto 213: alimenta la ventana emergente del indicador "Por vencer"
    // del dashboard — mismo umbral (UMBRAL_POR_VENCER_DIAS) y mismas
    // restricciones (solo producto físico, activo) que ese conteo, para
    // que la lista siempre coincida exactamente con el número mostrado.
    if (req.query.vencimiento === 'por_vencer') {
      condiciones.push(
        "p.tipo = 'producto' AND p.estado = 'activo' AND p.fecha_expiracion IS NOT NULL AND p.fecha_expiracion <= DATE_ADD(CURDATE(), INTERVAL ? DAY)"
      );
      params.push(await obtenerDiasMaximoAvisoExpiracion());
    }
    // Punto: chips rápidos de la tabla — mismas 3 condiciones exactas que
    // ya usa GET /dashboard para sus tarjetas "Bajo mínimo"/"Sin
    // existencia", para que el chip y el KPI nunca puedan desincronizarse.
    if (req.query.stock === 'bajo_minimo') {
      condiciones.push("p.tipo = 'producto' AND p.stock_minimo IS NOT NULL AND COALESCE(e.disponible, 0) < p.stock_minimo");
    } else if (req.query.stock === 'sin_existencia') {
      condiciones.push("p.tipo = 'producto' AND COALESCE(e.disponible, 0) = 0");
    } else if (req.query.stock === 'optimo') {
      condiciones.push(
        "p.tipo = 'producto' AND COALESCE(e.disponible, 0) > 0 AND (p.stock_minimo IS NULL OR COALESCE(e.disponible, 0) >= p.stock_minimo)"
      );
    }
    condiciones.push(verPapelera ? 'p.eliminado_en IS NOT NULL' : 'p.eliminado_en IS NULL');
    const where = condiciones.join(' AND ');
    // Los filtros de stock leen e.disponible, así que el JOIN a
    // existencias tiene que existir también en el COUNT, no solo en la
    // consulta paginada.
    const fromConExistencias = `FROM productos p
         LEFT JOIN existencias e ON e.producto_id = p.id AND e.almacen_id = (SELECT id FROM almacenes WHERE codigo = ? LIMIT 1)`;

    const [contador] = await pool.query(`SELECT COUNT(*) AS total ${fromConExistencias} WHERE ${where}`, [
      ALMACEN_DEFECTO_CODIGO,
      ...params,
    ]);
    const total = Number(contador[0].total);

    // "Por vencer": lo más urgente primero (el que vence antes, arriba)
    // en vez del orden alfabético de siempre.
    const orden = req.query.vencimiento === 'por_vencer' ? 'p.fecha_expiracion ASC' : 'p.nombre ASC';
    const [filas] = await pool.query(
      `SELECT p.*, e.disponible AS disponible
         ${fromConExistencias}
        WHERE ${where}
        ORDER BY ${orden}
        LIMIT ? OFFSET ?`,
      [ALMACEN_DEFECTO_CODIGO, ...params, porPagina, (pagina - 1) * porPagina]
    );

    res.json({
      total,
      pagina,
      por_pagina: porPagina,
      productos: filas.map((p) => formatearProducto(p, p.disponible, req.tenant ? `/${req.tenant.slug}` : '')),
    });
  })
);

app.post(
  '/api/admin/inventarios/productos',
  adminApiLimiter,
  requiereFeature('inventariosHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador', 'inventario'),
  requireInventarioActivo,
  asyncHandler(async (req, res) => {
    const datos = await validarCuerpoProducto(req, res);
    if (!datos) return;

    const ahora = new Date();
    ahora.setMilliseconds(0);
    const [resultado] = await pool.query(
      `INSERT INTO productos
        (sku, codigo_barras, nombre, categoria_id, unidad_id, tipo, moneda, costo, precio,
         stock_minimo, stock_maximo, punto_reorden, estado, proveedor_principal, fecha_expiracion, notas,
         creado_en, actualizado_en, requiere_receta, vendido_por_peso, marca, usa_lotes, cantidad_minima_pedido)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        datos.sku, datos.codigoBarras, datos.nombre, datos.categoriaId, datos.unidadId, datos.tipo, datos.moneda,
        datos.costo, datos.precio, datos.stockMinimo, datos.stockMaximo, datos.puntoReorden,
        datos.estado, datos.proveedorPrincipal, datos.fechaExpiracion, datos.notas, ahora, ahora,
        datos.requiereReceta, datos.vendidoPorPeso, datos.marca, datos.usaLotes, datos.cantidadMinimaPedido,
      ]
    );

    res.status(201).json({ ok: true, id: resultado.insertId, mensaje: 'Producto creado correctamente.' });
  })
);

// D8/§22: autocompletado de producto en Ventas (nombre/SKU al escribir) +
// lectura por código de barras (escáner HID, coincidencia exacta). Debe
// registrarse ANTES de GET /productos/:id — si no, Express interpretaría
// "buscar" como si fuera un :id.
app.get(
  '/api/admin/inventarios/productos/buscar',
  adminApiLimiter,
  requiereFeature('inventariosHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador', 'ventas', 'inventario'),
  requireInventarioActivo,
  asyncHandler(async (req, res) => {
    const termino = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (!termino || termino.length > 100) {
      return res.json({ productos: [] });
    }
    const almacenId = await obtenerAlmacenDefectoId();
    const patron = `%${termino}%`;
    const prefijoRuta = req.tenant ? `/${req.tenant.slug}` : '';
    // Arquitectura A, modo "refaccionaria" (punto en curso): además de
    // nombre/sku/código de barras, el buscador de Ventas también debe
    // encontrar una pieza por vehículo ("Sentra", "Nissan 2016") — JOIN a
    // compatibilidad_vehiculo (solo filas activas, nunca archivadas por un
    // cambio de giro previo) con DISTINCT para no duplicar un producto que
    // tenga varias filas de compatibilidad que matcheen el mismo término.
    const [filas] = await pool.query(
      `SELECT DISTINCT p.id, p.sku, p.nombre, p.codigo_barras, p.precio, p.tipo, p.marca, p.imagen_thumb_key, p.imagen_actualizada_en, e.disponible,
              um.nombre AS unidad_nombre, um.abreviatura AS unidad_abreviatura, um.permite_decimales,
              p.requiere_receta, p.vendido_por_peso, p.fecha_expiracion
         FROM productos p
         LEFT JOIN existencias e ON e.producto_id = p.id AND e.almacen_id = ?
         JOIN unidades_medida um ON um.id = p.unidad_id
         LEFT JOIN compatibilidad_vehiculo cv ON cv.producto_id = p.id AND cv.archivado_giro_en IS NULL
        WHERE p.eliminado_en IS NULL AND p.estado = 'activo'
          AND (p.nombre LIKE ? OR p.sku LIKE ? OR p.codigo_barras = ? OR p.marca LIKE ?
               OR cv.marca_vehiculo LIKE ? OR cv.modelo LIKE ?)
        ORDER BY p.nombre ASC
        LIMIT 15`,
      [almacenId, patron, patron, termino, patron, patron, patron]
    );
    res.json({
      productos: filas.map((p) => ({
        id: p.id,
        sku: p.sku,
        nombre: p.nombre,
        codigo_barras: p.codigo_barras,
        precio: p.precio === null ? null : Number(p.precio),
        tipo: p.tipo,
        marca: p.marca,
        disponible: p.disponible === null ? 0 : Number(p.disponible),
        // Punto 175: la unidad de medida del producto decide si la
        // cantidad en Ventas admite decimales o exige entero.
        unidad_nombre: p.unidad_nombre,
        unidad_abreviatura: p.unidad_abreviatura,
        permite_decimales: Boolean(p.permite_decimales),
        // Arquitectura A ("Registrar venta" por giro, punto en curso):
        // solo se leen cuando el tenant está en modo 'farmacia'/'abarrotes'
        // (ver admin.js) — siempre viajan, el costo de incluirlos es nulo.
        requiere_receta: Boolean(p.requiere_receta),
        vendido_por_peso: Boolean(p.vendido_por_peso),
        fecha_expiracion: p.fecha_expiracion || null,
        imagen_thumb_url: p.imagen_thumb_key
          ? `${prefijoRuta}/api/admin/inventarios/productos/${p.id}/imagen?v=thumb&t=${new Date(p.imagen_actualizada_en).getTime()}`
          : null,
      })),
    });
  })
);

// Compatibilidad vehicular (Arquitectura A, modo "refaccionaria"): CRUD
// simple de filas ligadas a un producto. Gateado por los mismos perfiles
// que el resto de Inventarios — no hay un flag de plan nuevo, es parte
// del mismo módulo inventariosHabilitado ya existente.
app.get(
  '/api/admin/inventarios/productos/:id/compatibilidad',
  adminApiLimiter,
  requiereFeature('inventariosHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador', 'ventas', 'inventario'),
  requireInventarioActivo,
  asyncHandler(async (req, res) => {
    const productoId = Number(req.params.id);
    if (!Number.isInteger(productoId) || productoId <= 0) {
      return res.status(400).json({ error: 'Producto inválido.' });
    }
    const [filas] = await pool.query(
      `SELECT id, marca_vehiculo, modelo, anio_desde, anio_hasta, notas
         FROM compatibilidad_vehiculo
        WHERE producto_id = ? AND archivado_giro_en IS NULL
        ORDER BY marca_vehiculo ASC, modelo ASC`,
      [productoId]
    );
    res.json({ compatibilidad: filas });
  })
);

app.post(
  '/api/admin/inventarios/productos/:id/compatibilidad',
  adminApiLimiter,
  requiereFeature('inventariosHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador', 'inventario'),
  requireInventarioActivo,
  asyncHandler(async (req, res) => {
    const productoId = Number(req.params.id);
    if (!Number.isInteger(productoId) || productoId <= 0) {
      return res.status(400).json({ error: 'Producto inválido.' });
    }
    const [[existe]] = await pool.query(
      'SELECT id FROM productos WHERE id = ? AND eliminado_en IS NULL',
      [productoId]
    );
    if (!existe) return res.status(404).json({ error: 'Producto no encontrado.' });

    const body = req.body || {};
    const marcaVehiculo = sanitizeText(body.marca_vehiculo, 80);
    const modelo = sanitizeText(body.modelo, 80);
    if (!marcaVehiculo || !modelo) {
      return res.status(400).json({ error: 'Marca y modelo del vehículo son obligatorios.' });
    }
    const anioDesde = body.anio_desde === '' || body.anio_desde === undefined || body.anio_desde === null
      ? null : Number(body.anio_desde);
    const anioHasta = body.anio_hasta === '' || body.anio_hasta === undefined || body.anio_hasta === null
      ? null : Number(body.anio_hasta);
    if ((anioDesde !== null && !Number.isInteger(anioDesde)) || (anioHasta !== null && !Number.isInteger(anioHasta))) {
      return res.status(400).json({ error: 'Año inválido.' });
    }
    if (anioDesde !== null && anioHasta !== null && anioDesde > anioHasta) {
      return res.status(400).json({ error: 'El año "desde" no puede ser mayor al año "hasta".' });
    }
    const notas = sanitizeText(body.notas, 255) || null;

    const [resultado] = await pool.query(
      `INSERT INTO compatibilidad_vehiculo (producto_id, marca_vehiculo, modelo, anio_desde, anio_hasta, notas, creado_en)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [productoId, marcaVehiculo, modelo, anioDesde, anioHasta, notas, new Date()]
    );
    res.status(201).json({ ok: true, id: resultado.insertId });
  })
);

app.delete(
  '/api/admin/inventarios/productos/:id/compatibilidad/:compatibilidadId',
  adminApiLimiter,
  requiereFeature('inventariosHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador', 'inventario'),
  requireInventarioActivo,
  asyncHandler(async (req, res) => {
    const productoId = Number(req.params.id);
    const compatibilidadId = Number(req.params.compatibilidadId);
    if (!Number.isInteger(productoId) || !Number.isInteger(compatibilidadId)) {
      return res.status(400).json({ error: 'Parámetros inválidos.' });
    }
    // WHERE con ambos ids (no solo el id de la fila) — un admin nunca
    // debe poder borrar una fila de compatibilidad de un producto que no
    // es el que tiene abierto en el modal solo adivinando el id.
    const [resultado] = await pool.query(
      'DELETE FROM compatibilidad_vehiculo WHERE id = ? AND producto_id = ?',
      [compatibilidadId, productoId]
    );
    if (resultado.affectedRows === 0) {
      return res.status(404).json({ error: 'Esa compatibilidad no existe para este producto.' });
    }
    res.json({ ok: true });
  })
);

// Lotes (Arquitectura A, modo "materiaprima"): SOLO lectura — nunca se
// crean/editan a mano desde aquí, `registrarMovimiento()` los mantiene
// como efecto de cada entrada 'compra'/'inventario_inicial' real (ver
// utils/inventario.js, consumo FEFO en salida). Mismos perfiles que
// compatibilidad_vehiculo (ventas puede consultar, solo
// administrador/inventario edita — aquí no hay edición, así que no
// aplica esa segunda capa).
app.get(
  '/api/admin/inventarios/productos/:id/lotes',
  adminApiLimiter,
  requiereFeature('inventariosHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador', 'ventas', 'inventario'),
  requireInventarioActivo,
  asyncHandler(async (req, res) => {
    const productoId = Number(req.params.id);
    if (!Number.isInteger(productoId) || productoId <= 0) {
      return res.status(400).json({ error: 'Producto inválido.' });
    }
    const [filas] = await pool.query(
      `SELECT id, numero_lote, cantidad_disponible, fecha_caducidad, proveedor_lote
         FROM lotes_inventario
        WHERE producto_id = ? AND archivado_giro_en IS NULL
        ORDER BY (fecha_caducidad IS NULL) ASC, fecha_caducidad ASC, id ASC`,
      [productoId]
    );
    res.json({
      lotes: filas.map((l) => ({
        id: l.id,
        numero_lote: l.numero_lote,
        cantidad_disponible: Number(l.cantidad_disponible),
        fecha_caducidad: l.fecha_caducidad,
        proveedor_lote: l.proveedor_lote,
      })),
    });
  })
);

// Precios por volumen (Arquitectura A, modo "materiaprima"): catálogo de
// escalones (a partir de cuánta cantidad, qué precio) — solo DATO, nunca
// se aplica automático en Ventas/Pedidos todavía (mismo alcance acotado
// que descuento_porcentaje ya existente en Pedidos). Mismos perfiles que
// compatibilidad_vehiculo.
app.get(
  '/api/admin/inventarios/productos/:id/precios-volumen',
  adminApiLimiter,
  requiereFeature('inventariosHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador', 'ventas', 'inventario'),
  requireInventarioActivo,
  asyncHandler(async (req, res) => {
    const productoId = Number(req.params.id);
    if (!Number.isInteger(productoId) || productoId <= 0) {
      return res.status(400).json({ error: 'Producto inválido.' });
    }
    const [filas] = await pool.query(
      `SELECT id, cantidad_minima, precio_unitario
         FROM precios_volumen
        WHERE producto_id = ? AND archivado_giro_en IS NULL
        ORDER BY cantidad_minima ASC`,
      [productoId]
    );
    res.json({
      precios_volumen: filas.map((f) => ({
        id: f.id,
        cantidad_minima: Number(f.cantidad_minima),
        precio_unitario: Number(f.precio_unitario),
      })),
    });
  })
);

app.post(
  '/api/admin/inventarios/productos/:id/precios-volumen',
  adminApiLimiter,
  requiereFeature('inventariosHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador', 'inventario'),
  requireInventarioActivo,
  asyncHandler(async (req, res) => {
    const productoId = Number(req.params.id);
    if (!Number.isInteger(productoId) || productoId <= 0) {
      return res.status(400).json({ error: 'Producto inválido.' });
    }
    const [[existe]] = await pool.query(
      'SELECT id FROM productos WHERE id = ? AND eliminado_en IS NULL',
      [productoId]
    );
    if (!existe) return res.status(404).json({ error: 'Producto no encontrado.' });

    const body = req.body || {};
    const cantidadMinima = Number(body.cantidad_minima);
    if (!Number.isFinite(cantidadMinima) || cantidadMinima <= 0) {
      return res.status(400).json({ error: 'La cantidad mínima debe ser un número mayor a cero.' });
    }
    const precioUnitario = Number(body.precio_unitario);
    if (!Number.isFinite(precioUnitario) || precioUnitario < 0) {
      return res.status(400).json({ error: 'El precio unitario debe ser un número mayor o igual a cero.' });
    }

    const [resultado] = await pool.query(
      `INSERT INTO precios_volumen (producto_id, cantidad_minima, precio_unitario, creado_en)
       VALUES (?, ?, ?, ?)`,
      [productoId, cantidadMinima, precioUnitario, new Date()]
    );
    res.status(201).json({ ok: true, id: resultado.insertId });
  })
);

app.delete(
  '/api/admin/inventarios/productos/:id/precios-volumen/:precioId',
  adminApiLimiter,
  requiereFeature('inventariosHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador', 'inventario'),
  requireInventarioActivo,
  asyncHandler(async (req, res) => {
    const productoId = Number(req.params.id);
    const precioId = Number(req.params.precioId);
    if (!Number.isInteger(productoId) || !Number.isInteger(precioId)) {
      return res.status(400).json({ error: 'Parámetros inválidos.' });
    }
    const [resultado] = await pool.query(
      'DELETE FROM precios_volumen WHERE id = ? AND producto_id = ?',
      [precioId, productoId]
    );
    if (resultado.affectedRows === 0) {
      return res.status(404).json({ error: 'Ese precio por volumen no existe para este producto.' });
    }
    res.json({ ok: true });
  })
);

// Catálogo vacío al abrir "Registrar venta": con Inventarios activo el
// buscador de producto es la ÚNICA forma de agregar una línea (el bloque
// manual desaparece por completo, ver aplicarVisibilidadInventarioEnVentas
// en admin.js) — si el catálogo tiene 0 productos/servicios, el admin se
// queda sin ninguna forma de completar la venta. Mismo filtro que
// /productos/buscar (activo + no eliminado) para que nunca puedan
// desincronizarse: "vacío" aquí siempre significa "esa búsqueda tampoco
// encontraría nada".
app.get(
  '/api/admin/inventarios/catalogo/vacio',
  adminApiLimiter,
  requiereFeature('inventariosHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador', 'ventas', 'inventario'),
  requireInventarioActivo,
  asyncHandler(async (req, res) => {
    const [[fila]] = await pool.query(
      "SELECT EXISTS(SELECT 1 FROM productos WHERE eliminado_en IS NULL AND estado = 'activo') AS existe"
    );
    res.json({ vacio: !fila.existe });
  })
);

app.get(
  '/api/admin/inventarios/productos/:id',
  adminApiLimiter,
  requiereFeature('inventariosHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador', 'inventario'),
  requireInventarioActivo,
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Identificador inválido.' });
    const producto = await obtenerProductoPorId(id);
    if (!producto) return res.status(404).json({ error: 'INV_PRODUCTO_NO_ENCONTRADO', mensaje: 'Producto no encontrado.' });
    const almacenId = await obtenerAlmacenDefectoId();
    const [[existencia]] = await pool.query('SELECT disponible FROM existencias WHERE producto_id = ? AND almacen_id = ?', [
      id,
      almacenId,
    ]);
    res.json({ producto: formatearProducto(producto, existencia ? existencia.disponible : 0, req.tenant ? `/${req.tenant.slug}` : '') });
  })
);

app.put(
  '/api/admin/inventarios/productos/:id',
  adminApiLimiter,
  requiereFeature('inventariosHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador', 'inventario'),
  requireInventarioActivo,
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Identificador inválido.' });
    const existente = await obtenerProductoPorId(id);
    if (!existente) return res.status(404).json({ error: 'INV_PRODUCTO_NO_ENCONTRADO', mensaje: 'Producto no encontrado.' });

    const datos = await validarCuerpoProducto(req, res, id);
    if (!datos) return;

    // costo_promedio / ultimo_costo NUNCA se editan desde este endpoint
    // (D5) — solo registrarMovimiento() los mantiene, al procesar una
    // entrada real.
    const ahora = new Date();
    ahora.setMilliseconds(0);
    await pool.query(
      `UPDATE productos SET sku = ?, codigo_barras = ?, nombre = ?, categoria_id = ?, unidad_id = ?, tipo = ?, moneda = ?,
         costo = ?, precio = ?, stock_minimo = ?, stock_maximo = ?, punto_reorden = ?, estado = ?,
         proveedor_principal = ?, fecha_expiracion = ?, notas = ?, actualizado_en = ?,
         requiere_receta = ?, vendido_por_peso = ?, marca = ?, usa_lotes = ?, cantidad_minima_pedido = ?
       WHERE id = ?`,
      [
        datos.sku, datos.codigoBarras, datos.nombre, datos.categoriaId, datos.unidadId, datos.tipo, datos.moneda,
        datos.costo, datos.precio, datos.stockMinimo, datos.stockMaximo, datos.puntoReorden,
        datos.estado, datos.proveedorPrincipal, datos.fechaExpiracion, datos.notas, ahora,
        datos.requiereReceta, datos.vendidoPorPeso, datos.marca, datos.usaLotes, datos.cantidadMinimaPedido, id,
      ]
    );

    res.json({ ok: true, mensaje: 'Producto actualizado correctamente.' });
  })
);

// Borrado lógico: manda el producto a la papelera. No toca existencias
// ni movimientos — se puede restaurar después (§38).
app.delete(
  '/api/admin/inventarios/productos/:id',
  adminApiLimiter,
  requiereFeature('inventariosHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador', 'inventario'),
  requireInventarioActivo,
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Identificador inválido.' });
    const existente = await obtenerProductoPorId(id);
    if (!existente) return res.status(404).json({ error: 'INV_PRODUCTO_NO_ENCONTRADO', mensaje: 'Producto no encontrado.' });

    const ahora = new Date();
    ahora.setMilliseconds(0);
    await pool.query('UPDATE productos SET eliminado_en = ?, actualizado_en = ? WHERE id = ?', [ahora, ahora, id]);
    res.json({ ok: true, mensaje: 'Producto movido a la papelera.' });
  })
);

// Imagen principal de producto (punto 159, Segmento B). Solo después de
// que el producto ya existe — mismo criterio que el comprobante de
// Gastos: crear es JSON, el archivo es una petición aparte una vez que
// hay un :id al que asociarlo.
app.post('/api/admin/inventarios/productos/:id/imagen', adminApiLimiter, requiereFeature('inventariosHabilitado'), requireAdminAuth, requireAdminArea('administrador', 'inventario'), requireInventarioActivo, (req, res) => {
  subirConTenant(uploadImagen, 'imagen', req, res, async (err) => {
    if (err) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(413).json({ error: `La imagen excede el tamaño máximo permitido de ${IMAGEN_MAX_MB_MAX} MB.` });
      }
      if (err.message === 'TIPO_NO_PERMITIDO') {
        return res.status(400).json({ error: 'Solo se aceptan imágenes en formato JPG, PNG o WEBP.' });
      }
      console.error('Error al subir la imagen de producto:', err);
      return res.status(400).json({ error: 'No se pudo procesar la imagen.' });
    }
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id)) return res.status(400).json({ error: 'Identificador inválido.' });
      if (!req.file) return res.status(400).json({ error: 'Debes adjuntar una imagen.' });

      // Punto 370: máximo real y configurable desde /control.
      const imagenMaxMbProducto = await obtenerImagenMaxMbCacheado();
      if (req.file.size > imagenMaxMbProducto * 1024 * 1024) {
        return res.status(413).json({
          error: `La imagen excede el tamaño máximo permitido de ${imagenMaxMbProducto} MB.`,
        });
      }

      const producto = await obtenerProductoPorId(id);
      if (!producto) return res.status(404).json({ error: 'INV_PRODUCTO_NO_ENCONTRADO', mensaje: 'Producto no encontrado.' });

      // Punto 347: cuota de disco impuesta desde /control — usa SIEMPRE el
      // caché (disco_bytes_usados_cache, se actualiza con "Recalcular" en
      // /control), nunca se mide en vivo aquí. Sin cuota (null) o sin
      // caché todavía (null, nunca se recalculó) nunca bloquea — solo
      // rechaza cuando SÍ hay ambos números y el caché ya la superó.
      if (
        req.tenant &&
        req.tenant.discoCuotaMb != null &&
        req.tenant.discoBytesUsadosCache != null &&
        req.tenant.discoBytesUsadosCache >= req.tenant.discoCuotaMb * 1024 * 1024
      ) {
        return res.status(413).json({
          error: 'DISCO_CUOTA_EXCEDIDA',
          mensaje: 'Esta empresa ya alcanzó su cuota de espacio para imágenes — contacta a soporte para ampliarla.',
        });
      }

      const prefijo = storage.prefijoTenant(req);
      let resultado;
      try {
        resultado = await guardarImagenProducto(prefijo, id, req.file.buffer);
      } catch (errImagen) {
        if (errImagen instanceof ErrorImagenProducto) {
          return res.status(400).json({ error: errImagen.codigo, mensaje: errImagen.message });
        }
        throw errImagen;
      }

      const ahora = new Date();
      ahora.setMilliseconds(0);
      await pool.query(
        'UPDATE productos SET imagen_key = ?, imagen_thumb_key = ?, imagen_actualizada_en = ?, actualizado_en = ? WHERE id = ?',
        [resultado.imagenKey, resultado.thumbKey, ahora, ahora, id]
      );
      ajustarUsoDisco(req.tenant, resultado.pesoBytes);

      const prefijoRuta = req.tenant ? `/${req.tenant.slug}` : '';
      res.json({
        ok: true,
        imagen_url: `${prefijoRuta}/api/admin/inventarios/productos/${id}/imagen`,
        imagen_thumb_url: `${prefijoRuta}/api/admin/inventarios/productos/${id}/imagen?v=thumb`,
      });
    } catch (errGeneral) {
      console.error('Error guardando la imagen de producto:', errGeneral);
      res.status(500).json({ error: 'No se pudo guardar la imagen.' });
    }
  });
});

app.get(
  '/api/admin/inventarios/productos/:id/imagen',
  adminApiLimiter,
  requiereFeature('inventariosHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador', 'inventario'),
  requireInventarioActivo,
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Identificador inválido.' });
    const producto = await obtenerProductoPorId(id);
    if (!producto) return res.status(404).json({ error: 'INV_PRODUCTO_NO_ENCONTRADO', mensaje: 'Producto no encontrado.' });

    const esThumb = req.query.v === 'thumb';
    const key = esThumb ? producto.imagen_thumb_key : producto.imagen_key;
    if (!key) return res.status(404).json({ error: 'Este producto no tiene imagen.' });

    const prefijo = storage.prefijoTenant(req);
    const carpeta = `productos/${id}`;
    const nombreArchivo = esThumb ? 'thumb_principal.webp' : 'principal.webp';
    try {
      res.setHeader('Content-Type', 'image/webp');
      res.setHeader('Cache-Control', 'private, max-age=86400');
      await storage.enviarArchivoARespuesta(prefijo, carpeta, nombreArchivo, res);
    } catch (err) {
      console.error(`Error sirviendo la imagen del producto ${id}:`, err);
      res.status(500).json({ error: 'No se pudo leer la imagen.' });
    }
  })
);

app.delete(
  '/api/admin/inventarios/productos/:id/imagen',
  adminApiLimiter,
  requiereFeature('inventariosHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador', 'inventario'),
  requireInventarioActivo,
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Identificador inválido.' });
    const producto = await obtenerProductoPorId(id);
    if (!producto) return res.status(404).json({ error: 'INV_PRODUCTO_NO_ENCONTRADO', mensaje: 'Producto no encontrado.' });

    const prefijo = storage.prefijoTenant(req);
    await eliminarImagenProducto(prefijo, id);

    const ahora = new Date();
    ahora.setMilliseconds(0);
    await pool.query(
      'UPDATE productos SET imagen_key = NULL, imagen_thumb_key = NULL, imagen_actualizada_en = NULL, actualizado_en = ? WHERE id = ?',
      [ahora, id]
    );
    res.json({ ok: true, mensaje: 'Imagen eliminada.' });
  })
);

app.post(
  '/api/admin/inventarios/productos/:id/restaurar',
  adminApiLimiter,
  requiereFeature('inventariosHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador', 'inventario'),
  requireInventarioActivo,
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Identificador inválido.' });
    const [filas] = await pool.query('SELECT id FROM productos WHERE id = ? AND eliminado_en IS NOT NULL', [id]);
    if (!filas[0]) return res.status(404).json({ error: 'Producto no encontrado en la papelera.' });

    const ahora = new Date();
    ahora.setMilliseconds(0);
    await pool.query('UPDATE productos SET eliminado_en = NULL, actualizado_en = ? WHERE id = ?', [ahora, id]);
    res.json({ ok: true, mensaje: 'Producto restaurado.' });
  })
);

// Código de barras imprimible (punto 167) — Code128, el único formato del
// set que ya lee scanner.js (punto 159) capaz de codificar TEXTO libre, no
// solo dígitos: `codigo_barras` es VARCHAR(60) sin formato forzado (puede
// traer letras/guiones si el cliente lo capturó así), y a falta de uno se
// usa el `sku` (también único y obligatorio, siempre hay algo que
// codificar). Generado en el servidor con bwip-js (MIT, sin dependencias,
// sin `canvas`/compilación nativa) para no vendorizar en el frontend una
// librería con lógica de checksum/character-set no trivial de auditar a
// mano.
app.get(
  '/api/admin/inventarios/productos/:id/codigo-barras.svg',
  adminApiLimiter,
  requiereFeature('inventariosHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador', 'inventario'),
  requireInventarioActivo,
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Identificador inválido.' });
    const producto = await obtenerProductoPorId(id);
    if (!producto) return res.status(404).json({ error: 'INV_PRODUCTO_NO_ENCONTRADO', mensaje: 'Producto no encontrado.' });

    const valor = ((producto.codigo_barras || producto.sku || '').trim());
    if (!valor) {
      return res.status(400).json({ error: 'Este producto no tiene código de barras ni SKU para generar la etiqueta.' });
    }
    try {
      const svg = bwipjs.toSVG({ bcid: 'code128', text: valor, scale: 3, height: 12, includetext: false });
      res.set('Content-Type', 'image/svg+xml');
      res.set('Cache-Control', 'no-store');
      res.send(svg);
    } catch (err) {
      console.error('No se pudo generar el código de barras:', err.message);
      res.status(500).json({ error: 'No se pudo generar el código de barras para este producto.' });
    }
  })
);

// §38: solo se permite el borrado físico si el producto NUNCA tuvo
// movimientos — con historial, se queda en papelera para siempre.
app.delete(
  '/api/admin/inventarios/productos/:id/permanente',
  adminApiLimiter,
  requiereFeature('inventariosHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador', 'inventario'),
  requireInventarioActivo,
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Identificador inválido.' });
    const [filas] = await pool.query('SELECT id FROM productos WHERE id = ? AND eliminado_en IS NOT NULL', [id]);
    if (!filas[0]) return res.status(404).json({ error: 'Producto no encontrado en la papelera.' });

    if (await productoTieneMovimientos(id)) {
      return res.status(400).json({
        error: 'INV_PRODUCTO_CON_HISTORIAL',
        mensaje: 'Este producto tiene movimientos registrados y no puede eliminarse de forma permanente (§38).',
      });
    }

    await pool.query('DELETE FROM existencias WHERE producto_id = ?', [id]);
    await pool.query('DELETE FROM productos WHERE id = ?', [id]);
    res.json({ ok: true, mensaje: 'Producto eliminado permanentemente.' });
  })
);

// §57: tipo de cambio USD/MXN del día, para precargar (editable) el campo
// de conversión al registrar un producto o una entrada en USD. Nunca
// falla con 5xx por el proveedor externo caído — degrada a
// `fuente: 'manual_requerido'`/`'banxico_caducado'` y el frontend pide
// captura manual.
app.get(
  '/api/admin/tipo-cambio/usd',
  adminApiLimiter,
  requiereFeature('inventariosHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador'),
  requireInventarioActivo,
  asyncHandler(async (req, res) => {
    const resultado = await obtenerTipoCambioUSD();
    res.json(resultado);
  })
);

// ---------- Movimientos: entradas / salidas ----------

async function manejarMovimiento(req, res, tiposPermitidos) {
  const body = req.body || {};
  const productoId = Number(body.producto_id);
  const tipo = String(body.tipo || '');
  if (!tiposPermitidos.includes(tipo)) {
    return res.status(400).json({ error: 'INV_TIPO_INVALIDO', mensaje: `Tipo de movimiento no permitido en esta ruta: ${tipo}.` });
  }
  const almacenId = await obtenerAlmacenDefectoId();
  const idempotencyKey = req.get('Idempotency-Key') || null;

  const resultado = await registrarMovimiento({
    productoId,
    almacenId,
    tipo,
    cantidad: body.cantidad,
    costoUnitario: body.costo_unitario,
    // §57: entrada de un producto en USD — costo en la moneda original +
    // tipo de cambio aplicado, ambos opcionales (solo aplican si el
    // producto está marcado en USD y esto es una entrada con costo).
    costoOriginal: body.costo_original,
    tipoCambio: body.tipo_cambio,
    motivo: body.motivo,
    notas: body.notas,
    ubicacionNota: body.ubicacion_nota,
    usuario: req.adminUser,
    idempotencyKey,
    // Arquitectura A, modo "materiaprima" (punto en curso): lote/remesa de
    // la entrada — opcional en el body, registrarMovimiento() decide si
    // de verdad lo exige según `producto.usa_lotes`.
    lote: body.lote && typeof body.lote === 'object'
      ? { numeroLote: body.lote.numero_lote, fechaCaducidad: body.lote.fecha_caducidad, proveedorLote: body.lote.proveedor_lote }
      : null,
  });

  if (resultado.error) {
    const mapaEstatus = {
      INV_TIPO_INVALIDO: 400,
      INV_CANTIDAD_INVALIDA: 400,
      INV_PRODUCTO_NO_ENCONTRADO: 404,
      INV_PRODUCTO_SERVICIO: 400,
      INV_ALMACEN_NO_ENCONTRADO: 404,
      INV_STOCK_INSUFICIENTE: 409,
      INV_CONCURRENCIA: 409,
      INV_TIPO_CAMBIO_INVALIDO: 400,
      INV_CANTIDAD_DEBE_SER_ENTERA: 400,
      INV_LOTE_REQUERIDO: 400,
      INV_LOTE_INVALIDO: 400,
    };
    return res.status(mapaEstatus[resultado.error] || 400).json(resultado);
  }

  res.status(201).json({ ok: true, ...resultado });
}

// Entradas manuales: compra, devolución de cliente, inventario inicial,
// ajuste positivo (P4 cerrada). §0.3:5.
app.post(
  '/api/admin/inventarios/entradas',
  adminApiLimiter,
  requiereFeature('inventariosHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador', 'inventario'),
  requireInventarioActivo,
  asyncHandler(async (req, res) => {
    await manejarMovimiento(req, res, TIPOS_ENTRADA);
  })
);

// Salidas manuales: consumo interno, merma, ajuste negativo. "venta" NO
// se acepta aquí — esa salida la genera el flujo de Ventas con
// inventario activo (D8, segmento 4), nunca a mano, para no romper la
// trazabilidad con la orden de compra origen.
app.post(
  '/api/admin/inventarios/salidas',
  adminApiLimiter,
  requiereFeature('inventariosHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador', 'inventario'),
  requireInventarioActivo,
  asyncHandler(async (req, res) => {
    await manejarMovimiento(req, res, ['consumo_interno', 'merma', 'ajuste_negativo']);
  })
);

// ---------- Kardex y existencias ----------

app.get(
  '/api/admin/inventarios/kardex',
  adminApiLimiter,
  requiereFeature('inventariosHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador', 'inventario'),
  requireInventarioActivo,
  asyncHandler(async (req, res) => {
    const productoId = Number(req.query.producto_id);
    if (!Number.isInteger(productoId)) {
      return res.status(400).json({ error: 'Indica producto_id.' });
    }
    const pagina = Math.max(1, Number(req.query.pagina) || 1);
    const porPagina = Math.min(200, Math.max(10, Number(req.query.por_pagina) || 50));

    const condiciones = ['producto_id = ?'];
    const params = [productoId];
    if (typeof req.query.tipo === 'string' && req.query.tipo) {
      condiciones.push('tipo = ?');
      params.push(req.query.tipo);
    }
    const where = condiciones.join(' AND ');

    const [contador] = await pool.query(`SELECT COUNT(*) AS total FROM movimientos_inventario WHERE ${where}`, params);
    const [filas] = await pool.query(
      `SELECT * FROM movimientos_inventario WHERE ${where} ORDER BY id DESC LIMIT ? OFFSET ?`,
      [...params, porPagina, (pagina - 1) * porPagina]
    );

    res.json({
      total: Number(contador[0].total),
      pagina,
      por_pagina: porPagina,
      movimientos: filas.map((m) => ({
        ...m,
        cantidad: Number(m.cantidad),
        costo_unitario: m.costo_unitario === null ? null : Number(m.costo_unitario),
        existencia_anterior: Number(m.existencia_anterior),
        existencia_posterior: Number(m.existencia_posterior),
        tipo_cambio: m.tipo_cambio === null ? null : Number(m.tipo_cambio),
        costo_original: m.costo_original === null ? null : Number(m.costo_original),
      })),
    });
  })
);

// Punto: "Exportar Kardex" del toolbar — a diferencia del Kardex de
// arriba (un producto a la vez), este junta TODOS los movimientos
// reales de TODO el catálogo activo (no eliminado) en un solo CSV. El
// backend arma el CSV directo (puede ser una lista larga) en vez de
// mandar JSON y construirlo en el navegador.
app.get(
  '/api/admin/inventarios/kardex-exportar',
  adminApiLimiter,
  requiereFeature('inventariosHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador', 'inventario'),
  requireInventarioActivo,
  asyncHandler(async (req, res) => {
    const [filas] = await pool.query(
      `SELECT m.folio, m.tipo, m.cantidad, m.costo_unitario, m.existencia_anterior, m.existencia_posterior,
              m.motivo, m.documento_origen, m.usuario, m.creado_en, p.sku, p.nombre
         FROM movimientos_inventario m
         JOIN productos p ON p.id = m.producto_id
        WHERE p.eliminado_en IS NULL
        ORDER BY m.creado_en DESC, m.id DESC`
    );
    // M-10 (sonar.html): motivo/documento_origen/usuario/folio son texto
    // libre — protegerCeldaCSV() antepone "'" si empieza con = + - @ tab/CR
    // ANTES de envolver en comillas, o el apóstrofo quedaría dentro de la
    // comilla y Excel igual lo evaluaría como fórmula.
    const csvCelda = (v) => `"${protegerCeldaCSV(v ?? '').replace(/"/g, '""')}"`;
    const encabezado = ['Fecha', 'SKU', 'Producto', 'Tipo', 'Folio', 'Cantidad', 'Costo unitario', 'Existencia antes', 'Existencia después', 'Motivo', 'Documento origen', 'Usuario'];
    const lineas = filas.map((m) =>
      [
        m.creado_en, m.sku, m.nombre, m.tipo, m.folio || '',
        Number(m.cantidad), m.costo_unitario === null ? '' : Number(m.costo_unitario),
        Number(m.existencia_anterior), Number(m.existencia_posterior),
        m.motivo || '', m.documento_origen || '', m.usuario || '',
      ]
        .map(csvCelda)
        .join(',')
    );
    const csv = [encabezado.map(csvCelda).join(','), ...lineas].join('\r\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="kardex-inventarios.csv"');
    res.send(`﻿${csv}`);
  })
);

app.get(
  '/api/admin/inventarios/existencias',
  adminApiLimiter,
  requiereFeature('inventariosHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador', 'inventario'),
  requireInventarioActivo,
  asyncHandler(async (req, res) => {
    const [filas] = await pool.query(
      `SELECT e.producto_id, e.almacen_id, e.disponible, p.sku, p.nombre, a.codigo AS almacen_codigo
         FROM existencias e
         JOIN productos p ON p.id = e.producto_id AND p.eliminado_en IS NULL
         JOIN almacenes a ON a.id = e.almacen_id
        WHERE e.eliminado_en IS NULL
        ORDER BY p.nombre ASC`
    );
    res.json({ existencias: filas.map((f) => ({ ...f, disponible: Number(f.disponible) })) });
  })
);

app.get(
  '/api/admin/inventarios/verificar-integridad',
  adminApiLimiter,
  requiereFeature('inventariosHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador', 'inventario'),
  requireInventarioActivo,
  asyncHandler(async (req, res) => {
    const divergencias = await conciliarInventario();
    res.json({ ok: divergencias.length === 0, divergencias });
  })
);

// ---------- Dashboard (§4/§0.3:10 — solo KPIs respaldados por datos v1) ----------

app.get(
  '/api/admin/inventarios/dashboard',
  adminApiLimiter,
  requiereFeature('inventariosHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador', 'inventario'),
  requireInventarioActivo,
  asyncHandler(async (req, res) => {
    const [[valorInventario]] = await pool.query(`
      SELECT COALESCE(SUM(e.disponible * p.costo_promedio), 0) AS valor
        FROM existencias e
        JOIN productos p ON p.id = e.producto_id
       WHERE p.eliminado_en IS NULL AND p.tipo = 'producto'
    `);
    // Punto 179: "Productos activos" es un medidor de INVENTARIO — un
    // servicio nunca genera existencias/movimientos (D11), así que no
    // debe contarse aquí (bug real: antes de esta línea sí se contaba,
    // esta consulta era la única de las 7 sin el filtro `tipo='producto'`
    // que ya tenían las otras 6, vía JOIN a existencias/movimientos que
    // un servicio nunca puebla). "Servicios activos" es su propio
    // contador, independiente, abajo.
    const [[productosActivos]] = await pool.query(
      "SELECT COUNT(*) AS total FROM productos WHERE eliminado_en IS NULL AND estado = 'activo' AND tipo = 'producto'"
    );
    const [[serviciosActivos]] = await pool.query(
      "SELECT COUNT(*) AS total FROM productos WHERE eliminado_en IS NULL AND estado = 'activo' AND tipo = 'servicio'"
    );
    // Punto 182 ("Solamente servicios"): mismo cálculo que el bloque
    // `servicios.kpis.servicios_sin_ventas_90d` de
    // GET /inventarios/reportes/estado — un servicio sin ninguna línea en
    // `orden_productos` en los últimos 90 días. Se duplica aquí (consulta
    // barata, un solo COUNT) en vez de llamar a ese otro endpoint interno,
    // para que el dashboard de "Inicio" no dependa de él.
    const [[serviciosSinVentas]] = await pool.query(`
      SELECT COUNT(*) AS total FROM productos p
       WHERE p.eliminado_en IS NULL AND p.estado = 'activo' AND p.tipo = 'servicio'
         AND NOT EXISTS (
           SELECT 1 FROM orden_productos op
            WHERE op.producto_id = p.id AND op.creado_en >= DATE_SUB(NOW(), INTERVAL 90 DAY)
         )
    `);
    const [[unidadesDisponibles]] = await pool.query(`
      SELECT COALESCE(SUM(e.disponible), 0) AS total
        FROM existencias e
        JOIN productos p ON p.id = e.producto_id
       WHERE p.eliminado_en IS NULL AND p.tipo = 'producto'
    `);
    const [[bajoMinimo]] = await pool.query(`
      SELECT COUNT(*) AS total
        FROM productos p
        JOIN existencias e ON e.producto_id = p.id
       WHERE p.eliminado_en IS NULL AND p.tipo = 'producto' AND p.stock_minimo IS NOT NULL
         AND e.disponible < p.stock_minimo
    `);
    const [[sinExistencia]] = await pool.query(`
      SELECT COUNT(*) AS total
        FROM productos p
        JOIN existencias e ON e.producto_id = p.id
       WHERE p.eliminado_en IS NULL AND p.tipo = 'producto' AND e.disponible = 0
    `);
    const [[sinMovimiento]] = await pool.query(`
      SELECT COUNT(*) AS total
        FROM productos p
       WHERE p.eliminado_en IS NULL AND p.tipo = 'producto'
         AND NOT EXISTS (SELECT 1 FROM movimientos_inventario m WHERE m.producto_id = p.id)
    `);
    const [[mermasPeriodo]] = await pool.query(`
      SELECT COALESCE(SUM(m.cantidad * COALESCE(m.costo_unitario, p.costo_promedio)), 0) AS valor,
             COUNT(*) AS cantidad
        FROM movimientos_inventario m
        JOIN productos p ON p.id = m.producto_id
       WHERE m.tipo = 'merma' AND m.creado_en >= DATE_FORMAT(NOW(), '%Y-%m-01')
    `);
    // Punto 213/339: cuenta juntos vencidos + por vencer dentro de la
    // mayor regla escalonada configurada — mismas condiciones exactas que
    // el filtro `?vencimiento=por_vencer` de GET /productos, para que el
    // número de esta tarjeta y la lista de su ventana emergente siempre
    // coincidan.
    const [[porVencer]] = await pool.query(
      `SELECT COUNT(*) AS total
         FROM productos p
        WHERE p.eliminado_en IS NULL AND p.tipo = 'producto' AND p.estado = 'activo'
          AND p.fecha_expiracion IS NOT NULL AND p.fecha_expiracion <= DATE_ADD(CURDATE(), INTERVAL ? DAY)`,
      [await obtenerDiasMaximoAvisoExpiracion()]
    );

    const unidadesDisponiblesNum = Number(unidadesDisponibles.total);
    const valorTotalInventarioNum = Number(valorInventario.valor);
    // Punto 278: mismo cálculo que "Estado del inventario"
    // (kpis.costo_promedio_ponderado) — pie de la tarjeta "Valor del
    // inventario", sin duplicar la fórmula del lado del frontend.
    const costoPromedioPonderado = unidadesDisponiblesNum > 0
      ? Math.round((valorTotalInventarioNum / unidadesDisponiblesNum) * 100) / 100
      : 0;

    res.json({
      valor_total_inventario: valorTotalInventarioNum,
      costo_promedio_ponderado: costoPromedioPonderado,
      productos_activos: Number(productosActivos.total),
      servicios_activos: Number(serviciosActivos.total),
      servicios_sin_ventas_90d: Number(serviciosSinVentas.total),
      unidades_disponibles: unidadesDisponiblesNum,
      productos_bajo_minimo: Number(bajoMinimo.total),
      productos_sin_existencia: Number(sinExistencia.total),
      productos_sin_movimiento: Number(sinMovimiento.total),
      productos_por_vencer: Number(porVencer.total),
      mermas_periodo_valor: Number(mermasPeriodo.valor),
      mermas_periodo_cantidad: Number(mermasPeriodo.cantidad),
    });
  })
);

// ---------- Reportes de estado ("Estado del inventario", 3ra pestaña de
// Reportes en admin.html) — 4 gráficas + 3 KPIs, todo de solo lectura.
// Ventana fija de 90 días desde NOW(). Vive bajo /inventarios/* (no
// /reportes/*) porque lee exclusivamente tablas del dominio de
// Inventarios y necesita el mismo gate requireInventarioActivo que
// /dashboard arriba, aunque el frontend la muestre dentro de la vista
// "Reportes" — la URL sigue el dominio de datos, no la superficie de UI.
app.get(
  '/api/admin/inventarios/reportes/estado',
  adminApiLimiter,
  requiereFeature('inventariosHabilitado'),
  requiereFeature('reportesEstadoInventarioHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador', 'inventario'),
  requireInventarioActivo,
  asyncHandler(async (req, res) => {
    const almacenId = await obtenerAlmacenDefectoId();

    const [[valorInventario]] = await pool.query(
      `SELECT COALESCE(SUM(e.disponible * p.costo_promedio), 0) AS valor
         FROM existencias e
         JOIN productos p ON p.id = e.producto_id
        WHERE e.almacen_id = ?
          AND p.eliminado_en IS NULL AND p.estado = 'activo' AND p.tipo = 'producto'`,
      [almacenId]
    );

    // Punto 271: filas completas (no solo el conteo) para poder sumar el
    // monto inmovilizado real y señalar el producto con más $ atorado en
    // el banner de alerta — mismo criterio "sin movimiento" de siempre.
    const [filasSinMovimiento90d] = await pool.query(
      `SELECT p.id, p.nombre, p.costo_promedio, COALESCE(e.disponible, 0) AS existencia_actual
         FROM productos p
         LEFT JOIN existencias e ON e.producto_id = p.id AND e.almacen_id = ?
        WHERE p.eliminado_en IS NULL AND p.estado = 'activo' AND p.tipo = 'producto'
          AND NOT EXISTS (
            SELECT 1 FROM movimientos_inventario m
             WHERE m.producto_id = p.id AND m.almacen_id = ?
               AND m.creado_en >= DATE_SUB(NOW(), INTERVAL 90 DAY)
          )`,
      [almacenId, almacenId]
    );
    const sinMovimientoConMonto = filasSinMovimiento90d.map((f) => ({
      id: f.id,
      nombre: f.nombre,
      monto: Math.round(Number(f.existencia_actual) * Number(f.costo_promedio || 0) * 100) / 100,
    }));
    const montoInmovilizado = Math.round(sinMovimientoConMonto.reduce((acc, f) => acc + f.monto, 0) * 100) / 100;
    const productoMasInmovilizado = sinMovimientoConMonto.reduce(
      (mejor, f) => (!mejor || f.monto > mejor.monto ? f : mejor),
      null
    );

    // Query base compartida por el KPI de rotación y las 4 gráficas — una
    // sola fuente de verdad, para que nunca puedan desincronizarse entre
    // sí (mismo criterio que /resumen-financiero con utilidad_neta).
    const [filasProductos] = await pool.query(
      `SELECT p.id, p.nombre, p.sku, p.costo_promedio, c.nombre AS categoria_nombre,
              COALESCE(e.disponible, 0) AS existencia_actual,
              COALESCE(SUM(CASE WHEN m.tipo = 'venta'
                                 AND m.creado_en >= DATE_SUB(NOW(), INTERVAL 90 DAY)
                            THEN m.cantidad ELSE 0 END), 0) AS unidades_vendidas_90d
         FROM productos p
         LEFT JOIN existencias e ON e.producto_id = p.id AND e.almacen_id = ?
         LEFT JOIN movimientos_inventario m ON m.producto_id = p.id AND m.almacen_id = ?
         LEFT JOIN categorias_inventario c ON c.id = p.categoria_id
        WHERE p.eliminado_en IS NULL AND p.estado = 'activo' AND p.tipo = 'producto'
        GROUP BY p.id, p.nombre, p.sku, p.costo_promedio, c.nombre, e.disponible`,
      [almacenId, almacenId]
    );

    const [filasCategoria] = await pool.query(
      `SELECT c.id AS categoria_id, c.nombre AS categoria_nombre,
              COALESCE(SUM(e.disponible * p.costo_promedio), 0) AS valor
         FROM categorias_inventario c
         JOIN productos p ON p.categoria_id = c.id
           AND p.eliminado_en IS NULL AND p.estado = 'activo' AND p.tipo = 'producto'
         JOIN existencias e ON e.producto_id = p.id AND e.almacen_id = ?
        GROUP BY c.id, c.nombre
       HAVING valor > 0
        ORDER BY c.id ASC`,
      [almacenId]
    );

    const productosConNumeros = filasProductos.map((f) => ({
      id: f.id,
      nombre: f.nombre,
      sku: f.sku,
      categoria_nombre: f.categoria_nombre || null,
      costo_promedio: Number(f.costo_promedio || 0),
      existencia_actual: Number(f.existencia_actual),
      unidades_vendidas_90d: Number(f.unidades_vendidas_90d),
      valor: Math.round(Number(f.existencia_actual) * Number(f.costo_promedio || 0) * 100) / 100,
    }));

    const totalUnidades90d = productosConNumeros.reduce((acc, f) => acc + f.unidades_vendidas_90d, 0);
    const totalExistencia = productosConNumeros.reduce((acc, f) => acc + f.existencia_actual, 0);
    // Ratio de sumas (promedio PONDERADO), no promedio aritmético de
    // rotaciones individuales — un producto con existencia≈0 no puede
    // disparar un outlier absurdo que arrastre el promedio del catálogo.
    const rotacionPromedioCatalogo = totalUnidades90d / Math.max(totalExistencia, 1);

    const ordenadoPorVentas = [...productosConNumeros].sort((a, b) => b.unidades_vendidas_90d - a.unidades_vendidas_90d);
    const topVentas = ordenadoPorVentas.slice(0, 5);
    const bottomVentas = [...ordenadoPorVentas].reverse().slice(0, 5);

    const conRotacion = productosConNumeros.map((f) => ({
      ...f,
      // Aproximación honesta: unidades vendidas en 90 días ÷ existencia
      // actual — NO es rotación de inventario contable real (que usaría
      // existencia PROMEDIO del periodo, dato que este esquema no
      // guarda). Documentado también en el frontend junto a la gráfica.
      rotacion: f.unidades_vendidas_90d / Math.max(f.existencia_actual, 1),
    }));
    const rotacionTop8 = [...conRotacion].sort((a, b) => b.rotacion - a.rotacion).slice(0, 8);

    // Punto 271: clasificación por producto (no solo el conteo) — la
    // misma regla de siempre, reusada por la tabla "Matriz de riesgo" y
    // el export CSV, para que nunca puedan desincronizarse entre sí.
    const productosClasificados = productosConNumeros.map((f) => {
      if (f.unidades_vendidas_90d === 0) {
        return { ...f, dias_cobertura: null, clasificacion: 'sobrestock' };
      }
      const diasCobertura = f.existencia_actual / (f.unidades_vendidas_90d / 90);
      let clasificacion;
      if (diasCobertura < 7) clasificacion = 'riesgo';
      else if (diasCobertura <= 60) clasificacion = 'saludable';
      else clasificacion = 'sobrestock';
      return { ...f, dias_cobertura: Math.round(diasCobertura * 10) / 10, clasificacion };
    });
    let riesgo = 0;
    let saludable = 0;
    let sobrestock = 0;
    productosClasificados.forEach((f) => {
      if (f.clasificacion === 'riesgo') riesgo += 1;
      else if (f.clasificacion === 'saludable') saludable += 1;
      else sobrestock += 1;
    });
    const totalProductos = productosConNumeros.length;
    const pct = (n) => (totalProductos > 0 ? Math.round((n / totalProductos) * 1000) / 10 : 0);

    // "Solamente servicios" (propuesta aprobada, ver PROJECT_STATE.md
    // punto 182): un servicio nunca genera movimientos_inventario (D11),
    // así que "más/menos vendido" sale de orden_productos (líneas de
    // Ventas) en vez de movimientos — única fuente real disponible.
    // cantidad es un dato exacto; el ingreso es una APROXIMACIÓN con el
    // precio ACTUAL del servicio (orden_productos no guarda el precio de
    // esa venta en particular), documentado también en el frontend.
    const [filasServicios] = await pool.query(
      `SELECT p.id, p.nombre, p.precio,
              COALESCE(SUM(op.cantidad), 0) AS cantidad_vendida_90d
         FROM productos p
         LEFT JOIN orden_productos op ON op.producto_id = p.id
           AND op.creado_en >= DATE_SUB(NOW(), INTERVAL 90 DAY)
        WHERE p.eliminado_en IS NULL AND p.estado = 'activo' AND p.tipo = 'servicio'
        GROUP BY p.id, p.nombre, p.precio`
    );
    const serviciosConNumeros = filasServicios.map((f) => ({
      id: f.id,
      nombre: f.nombre,
      cantidad_vendida_90d: Number(f.cantidad_vendida_90d),
      ingreso_estimado_90d: Math.round(Number(f.cantidad_vendida_90d) * Number(f.precio || 0) * 100) / 100,
    }));
    const serviciosOrdenados = [...serviciosConNumeros].sort((a, b) => b.cantidad_vendida_90d - a.cantidad_vendida_90d);
    const serviciosSinVentas90d = serviciosConNumeros.filter((f) => f.cantidad_vendida_90d === 0).length;

    res.json({
      kpis: {
        valor_total_existencia: Math.round(Number(valorInventario.valor) * 100) / 100,
        rotacion_promedio_catalogo: Math.round(rotacionPromedioCatalogo * 100) / 100,
        productos_sin_movimiento_90d: filasSinMovimiento90d.length,
        unidades_totales: totalExistencia,
        costo_promedio_ponderado:
          totalExistencia > 0 ? Math.round((Number(valorInventario.valor) / totalExistencia) * 100) / 100 : 0,
        monto_inmovilizado: montoInmovilizado,
        // Honesto en vez del "Health Score" de marketing del mockup: % de
        // SKUs con alguna venta real en 90 días (saludable+riesgo) — es
        // el inverso exacto de cobertura.sobrestock.porcentaje.
        salud_catalogo_pct: totalProductos > 0 ? Math.round(((saludable + riesgo) / totalProductos) * 1000) / 10 : 0,
      },
      alerta_inmovilizado:
        productoMasInmovilizado && productoMasInmovilizado.monto > 0
          ? { producto_id: productoMasInmovilizado.id, nombre: productoMasInmovilizado.nombre, monto: productoMasInmovilizado.monto }
          : null,
      top_ventas_90d: topVentas.map((f) => ({ producto_id: f.id, nombre: f.nombre, unidades_vendidas_90d: f.unidades_vendidas_90d })),
      bottom_ventas_90d: bottomVentas.map((f) => ({ producto_id: f.id, nombre: f.nombre, unidades_vendidas_90d: f.unidades_vendidas_90d })),
      rotacion: rotacionTop8.map((f) => ({
        producto_id: f.id,
        nombre: f.nombre,
        rotacion: Math.round(f.rotacion * 100) / 100,
        unidades_vendidas_90d: f.unidades_vendidas_90d,
        existencia_actual: f.existencia_actual,
      })),
      valor_por_categoria: filasCategoria.map((c) => ({
        categoria_id: c.categoria_id,
        categoria_nombre: c.categoria_nombre,
        valor: Math.round(Number(c.valor) * 100) / 100,
      })),
      cobertura: {
        riesgo: { productos: riesgo, porcentaje: pct(riesgo) },
        saludable: { productos: saludable, porcentaje: pct(saludable) },
        sobrestock: { productos: sobrestock, porcentaje: pct(sobrestock) },
        total_productos: totalProductos,
      },
      // Punto 271: catálogo completo valorizado — alimenta la tabla
      // "Matriz de riesgo" (primeras N filas) Y el export CSV de esta
      // pestaña, ambos leyendo del mismo arreglo para no desincronizarse.
      valuacion_detalle: [...productosClasificados]
        .sort((a, b) => b.valor - a.valor)
        .map((f) => ({
          producto_id: f.id,
          nombre: f.nombre,
          sku: f.sku,
          categoria_nombre: f.categoria_nombre,
          existencia_actual: f.existencia_actual,
          costo_promedio: f.costo_promedio,
          valor: f.valor,
          unidades_vendidas_90d: f.unidades_vendidas_90d,
          dias_cobertura: f.dias_cobertura,
          clasificacion: f.clasificacion,
        })),
      servicios: {
        kpis: {
          total_servicios: serviciosConNumeros.length,
          servicios_sin_ventas_90d: serviciosSinVentas90d,
        },
        top_ventas_90d: serviciosOrdenados.slice(0, 5).map((f) => ({
          servicio_id: f.id, nombre: f.nombre, cantidad_vendida_90d: f.cantidad_vendida_90d, ingreso_estimado_90d: f.ingreso_estimado_90d,
        })),
        bottom_ventas_90d: [...serviciosOrdenados].reverse().slice(0, 5).map((f) => ({
          servicio_id: f.id, nombre: f.nombre, cantidad_vendida_90d: f.cantidad_vendida_90d, ingreso_estimado_90d: f.ingreso_estimado_90d,
        })),
      },
    });
  })
);

// ---------- Importador masivo — plantilla y perfiles de mapeo (§34.3.2/34.3.4) ----------

app.get(
  '/api/admin/inventarios/importaciones/plantilla.csv',
  adminApiLimiter,
  requiereFeature('inventariosHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador', 'inventario'),
  requireInventarioActivo,
  asyncHandler(async (req, res) => {
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="plantilla-inventarios.csv"');
    res.send(generarPlantillaCSV());
  })
);

app.get(
  '/api/admin/inventarios/importaciones/plantilla.xlsx',
  adminApiLimiter,
  requiereFeature('inventariosHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador', 'inventario'),
  requireInventarioActivo,
  asyncHandler(async (req, res) => {
    const buffer = await generarPlantillaXLSX();
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="plantilla-inventarios.xlsx"');
    res.send(Buffer.from(buffer));
  })
);

app.get(
  '/api/admin/inventarios/perfiles-mapeo',
  adminApiLimiter,
  requiereFeature('inventariosHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador', 'inventario'),
  requireInventarioActivo,
  asyncHandler(async (req, res) => {
    res.json({ perfiles: await listarPerfilesMapeo() });
  })
);

app.delete(
  '/api/admin/inventarios/perfiles-mapeo/:id',
  adminApiLimiter,
  requiereFeature('inventariosHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador', 'inventario'),
  requireInventarioActivo,
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Identificador inválido.' });
    const eliminado = await eliminarPerfilMapeo(id);
    if (!eliminado) return res.status(404).json({ error: 'Perfil no encontrado.' });
    res.json({ ok: true, mensaje: 'Perfil de mapeo eliminado.' });
  })
);

// ---------- Importador masivo — subir, mapear, validar, ejecutar (§34) ----------

// Sube el archivo, lo parsea y sugiere el mapeo (34.3.1: perfil guardado →
// preset → exacto → sinónimo → difuso). No importa nada todavía — el
// resultado es solo la vista previa del paso 3 del wizard.
app.post(
  '/api/admin/inventarios/importaciones',
  adminApiLimiter,
  requiereFeature('inventariosHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador', 'inventario'),
  requireInventarioActivo,
  asyncHandler(async (req, res, next) => {
    // "Solamente servicios": la carga masiva es exclusivamente para
    // productos (ya rechazaba filas tipo=servicio, punto 179) — con el
    // switch encendido no hay NADA que importar, así que se cierra el
    // flujo completo desde el primer paso, antes de subir el archivo.
    if (await soloServiciosActivo()) {
      return res.status(400).json({
        error: 'INV_SOLO_SERVICIOS_ACTIVO',
        mensaje: 'La carga masiva es solo para productos — con "Solamente servicios" activo no hay nada que importar.',
      });
    }
    next();
  }),
  (req, res) => {
    subirConTenant(uploadImportacion, 'archivo', req, res, async (err) => {
      try {
        if (err) {
          if (err.code === 'LIMIT_FILE_SIZE') {
            return res.status(413).json({ error: `El archivo excede el tamaño máximo permitido de ${MAX_FILE_SIZE_MB} MB.` });
          }
          if (err.message === 'TIPO_NO_PERMITIDO') {
            return res.status(400).json({ error: 'Solo se acepta un archivo CSV o XLSX.' });
          }
          console.error('Error al subir el archivo de importación:', err);
          return res.status(400).json({ error: 'No se pudo procesar el archivo.' });
        }
        if (!req.file) return res.status(400).json({ error: 'Debes adjuntar un archivo.' });

        // Solo una importación EJECUTÁNDOSE a la vez por tenant (§34.9) — el
        // riesgo real de concurrencia está en la fase de escritura masiva,
        // no en subir/previsualizar un archivo nuevo mientras otro sigue en
        // borrador sin ejecutar. Si la fila "ejecutando" quedó abandonada
        // (el proceso que la corría murió a mitad de camino) se libera sola
        // aquí — sin esto, un crash del servidor deja el candado cerrado
        // para siempre y nadie puede volver a importar nunca.
        const [enCurso] = await pool.query("SELECT id, actualizado_en FROM imp_importaciones WHERE estado = 'ejecutando' LIMIT 1");
        if (enCurso.length > 0) {
          const fila = { ...enCurso[0], estado: 'ejecutando' };
          const actualizada = await liberarImportacionAbandonadaSiAplica(fila);
          if (actualizada.estado === 'ejecutando') {
            return res.status(409).json({ error: 'INV_IMPORTACION_EN_CURSO', mensaje: 'Ya hay una importación en proceso. Espera a que termine (puede tomar varios minutos con archivos grandes) antes de iniciar otra.' });
          }
        }

        const maxMb = Number(await obtenerValorConfig('inv_import_max_mb'));
        if (req.file.buffer.length > maxMb * 1024 * 1024) {
          return res.status(413).json({ error: `El archivo excede el límite configurado de ${maxMb} MB.` });
        }

        const ext = path.extname(req.file.originalname || '').toLowerCase();
        let formato;
        if (ext === '.xlsx') {
          if (!esZipValido(req.file.buffer)) {
            return res.status(400).json({ error: 'El contenido del archivo no es un XLSX válido.' });
          }
          formato = 'xlsx';
        } else if (ext === '.xls') {
          if (!esXLSValido(req.file.buffer)) {
            return res.status(400).json({ error: 'El contenido del archivo no es un XLS válido.' });
          }
          formato = 'xls';
        } else if (ext === '.csv') {
          if (!esCSVValido(req.file.buffer)) {
            return res.status(400).json({ error: 'El contenido del archivo no es un CSV de texto válido.' });
          }
          formato = 'csv';
        } else {
          return res.status(400).json({ error: 'Solo se acepta un archivo CSV, XLSX o XLS.' });
        }

        let hojas = null;
        let hojaElegida = req.body && req.body.hoja ? String(req.body.hoja) : null;
        let parseado;
        if (formato === 'xlsx') {
          hojas = await listarHojasXLSX(req.file.buffer);
          if (!hojaElegida || !hojas.includes(hojaElegida)) hojaElegida = hojas[0] || null;
          parseado = await parsearArchivoXLSX(req.file.buffer, hojaElegida);
        } else if (formato === 'xls') {
          hojas = listarHojasXLS(req.file.buffer);
          if (!hojaElegida || !hojas.includes(hojaElegida)) hojaElegida = hojas[0] || null;
          parseado = parsearArchivoXLS(req.file.buffer, hojaElegida);
        } else {
          parseado = parsearArchivoCSV(req.file.buffer);
        }

        if (!parseado.cabeceras || parseado.cabeceras.length === 0) {
          return res.status(400).json({ error: 'El archivo no tiene cabeceras reconocibles.' });
        }

        const maxFilas = await obtenerImportMaxFilasCacheado();
        if (parseado.filas.length > maxFilas) {
          return res.status(413).json({ error: `El archivo trae ${parseado.filas.length} filas, más del límite configurado de ${maxFilas}.` });
        }

        const cabecerasLimpias = parseado.cabeceras.map((c) => sanitizeText(String(c || ''), 150));
        const presetSistema = req.body && req.body.preset_sistema ? String(req.body.preset_sistema) : 'otro';
        const perfilEncontrado = await buscarPerfilParaCabeceras(cabecerasLimpias);
        const { mapeo, columnasSinMapear } = sugerirMapeoCompleto(cabecerasLimpias, {
          presetSistema,
          perfilMapeo: perfilEncontrado ? perfilEncontrado.mapeoAplicable : null,
        });

        const ahora = new Date();
        const [insercion] = await pool.query(
          `INSERT INTO imp_importaciones
            (formato, nombre_original, hoja, fila_encabezados, encoding_usado, delimitador, cabeceras_json,
             estado, total_filas, usuario, ip, creado_en, actualizado_en)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
          [
            formato, sanitizeText(req.file.originalname || 'archivo', 255), hojaElegida, parseado.filaEncabezados,
            parseado.encoding || null, parseado.delimitador || null, JSON.stringify(cabecerasLimpias),
            'validando', parseado.filas.length, req.adminUser || null, req.ip || null, ahora, ahora,
          ]
        );
        const importacionId = insercion.insertId;

        const storageKey = await storage.guardarArchivo(
          storage.prefijoTenant(req),
          carpetaImportacion(importacionId),
          nombreArchivoImportacion(formato),
          req.file.buffer,
          formato === 'xlsx'
            ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
            : formato === 'xls'
              ? 'application/vnd.ms-excel'
              : 'text/csv'
        );
        await pool.query('UPDATE imp_importaciones SET storage_key = ? WHERE id = ?', [storageKey, importacionId]);

        res.status(201).json({
          ok: true,
          importacionId,
          formato,
          hojas,
          hojaSeleccionada: hojaElegida,
          cabeceras: cabecerasLimpias,
          vistaPrevia: parseado.filas.slice(0, 5),
          totalFilas: parseado.filas.length,
          presetSistema,
          perfilAplicado: perfilEncontrado ? { perfilId: perfilEncontrado.perfilId, nombre: perfilEncontrado.nombre, coincidenciaCompleta: perfilEncontrado.coincidenciaCompleta } : null,
          mapeoSugerido: mapeo,
          columnasSinMapear,
        });
      } catch (errInterno) {
        console.error('Error al procesar la importación:', errInterno);
        res.status(500).json({ error: 'No se pudo procesar el archivo de importación.' });
      }
    });
  }
);

app.get(
  '/api/admin/inventarios/importaciones/:id',
  importPollingLimiter,
  requiereFeature('inventariosHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador', 'inventario'),
  requireInventarioActivo,
  asyncHandler(async (req, res) => {
    const importacion = await obtenerImportacionOResponder(req.params.id, res);
    if (!importacion) return;
    res.json(serializarImportacion(importacion));
  })
);

// Paso 3→4 del wizard: recibe el mapeo final confirmado por el usuario y
// corre la validación completa (§34.5) ANTES de importar nada. Puede
// llamarse varias veces mientras la importación siga en 'validando'/
// 'validado'/'error_validacion' (el usuario ajusta el mapeo y revalida).
app.put(
  '/api/admin/inventarios/importaciones/:id/mapeo',
  adminApiLimiter,
  requiereFeature('inventariosHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador', 'inventario'),
  requireInventarioActivo,
  asyncHandler(async (req, res) => {
    const importacion = await obtenerImportacionOResponder(req.params.id, res);
    if (!importacion) return;
    if (importacion.estado === 'ejecutando' || importacion.estado === 'completada') {
      return res.status(409).json({ error: 'Esta importación ya se ejecutó y no admite remapeo.' });
    }

    const body = req.body || {};
    const mapeoFinal = body.mapeo && typeof body.mapeo === 'object' ? body.mapeo : {};
    if (mapeoFinal.sku === undefined || mapeoFinal.sku === null || mapeoFinal.nombre === undefined || mapeoFinal.nombre === null) {
      return res.status(400).json({ error: 'Debes mapear al menos las columnas "sku" y "nombre".' });
    }
    const modo = body.modo === 'estricto' ? 'estricto' : 'tolerante';
    const sobrescribirVacios = Boolean(body.sobrescribirVacios);
    const conservarExtra = body.conservarExtra !== false;
    const valorOverrides = sanitizarValorOverrides(body.valorOverrides);
    const limpiezaMezcla = sanitizarLimpiezaMezcla(body.limpiezaMezcla);

    const cabecerasOriginales = importacion.cabeceras_json
      ? (typeof importacion.cabeceras_json === 'string' ? JSON.parse(importacion.cabeceras_json) : importacion.cabeceras_json)
      : [];
    const { filas: filasCrudas } = await releerArchivoImportacion(req, importacion);

    const resultado = await validarFilasImportacion(cabecerasOriginales, filasCrudas, { mapeoFinal, modo, conservarExtra, valorOverrides, limpiezaMezcla });

    await pool.query('DELETE FROM imp_importacion_errores WHERE importacion_id = ?', [importacion.id]);
    if (resultado.errores.length > 0) {
      const ahora = new Date();
      await pool.query(
        'INSERT INTO imp_importacion_errores (importacion_id, fila, columna, valor, motivo, creado_en) VALUES ?',
        [resultado.errores.slice(0, 5000).map((e) => [importacion.id, e.fila, e.columna || null, e.valor === undefined ? null : String(e.valor).slice(0, 500), e.motivo, ahora])]
      );
    }

    const nuevoEstado = resultado.abortado ? 'error_validacion' : 'validado';
    await pool.query(
      `UPDATE imp_importaciones SET mapeo_json = ?, valor_overrides_json = ?, limpieza_mezcla_json = ?, modo_errores = ?, sobrescribir_vacios = ?, conservar_extra = ?,
         estado = ?, filas_ok = ?, filas_error = ?, actualizado_en = ? WHERE id = ?`,
      [
        JSON.stringify(mapeoFinal),
        Object.keys(valorOverrides).length > 0 ? JSON.stringify(valorOverrides) : null,
        Object.keys(limpiezaMezcla).length > 0 ? JSON.stringify(limpiezaMezcla) : null,
        modo, sobrescribirVacios ? 1 : 0, conservarExtra ? 1 : 0, nuevoEstado, resultado.filasOk, resultado.filasError, new Date(), importacion.id,
      ]
    );

    if (body.guardarPerfil) {
      const perfil = await crearPerfilMapeo({
        nombre: body.nombrePerfil || importacion.nombre_original,
        cabecerasOriginales,
        mapeoFinal,
        creadoPor: req.adminUser,
      });
      res.locals.perfilGuardado = perfil;
    }

    // Confirmación explícita antes de ejecutar (§34.2: "Se importarán X
    // productos nuevos y se actualizarán Y existentes") — estimado contra
    // el catálogo actual; puede desactualizarse si otra sesión da de alta
    // el mismo SKU entre este cálculo y el ejecutar real, sin consecuencia
    // real porque el upsert de ejecutarFilasImportacion() decide de nuevo
    // en ese momento, esto es solo texto informativo para el usuario.
    let productosNuevosEstimado = resultado.filasValidas.length;
    let productosActualizarEstimado = 0;
    if (resultado.filasValidas.length > 0) {
      const skus = resultado.filasValidas.map((f) => f.sku);
      const [existentes] = await pool.query('SELECT COUNT(*) AS total FROM productos WHERE sku IN (?)', [skus]);
      productosActualizarEstimado = existentes[0].total;
      productosNuevosEstimado = resultado.filasValidas.length - productosActualizarEstimado;
    }

    res.json({
      ok: !resultado.abortado,
      estado: nuevoEstado,
      totalFilas: resultado.totalFilas,
      filasOk: resultado.filasOk,
      filasError: resultado.filasError,
      abortado: resultado.abortado,
      motivoAborto: resultado.motivoAborto,
      erroresPreview: resultado.errores.slice(0, 50),
      erroresAgrupados: resultado.erroresAgrupados,
      hallazgosCalidad: resultado.hallazgosCalidad,
      perfilGuardado: res.locals.perfilGuardado || null,
      productosNuevosEstimado,
      productosActualizarEstimado,
    });
  })
);

app.get(
  '/api/admin/inventarios/importaciones/:id/errores.csv',
  adminApiLimiter,
  requiereFeature('inventariosHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador', 'inventario'),
  requireInventarioActivo,
  asyncHandler(async (req, res) => {
    const importacion = await obtenerImportacionOResponder(req.params.id, res);
    if (!importacion) return;
    const [errores] = await pool.query(
      'SELECT fila, columna, valor, motivo FROM imp_importacion_errores WHERE importacion_id = ? ORDER BY fila ASC',
      [importacion.id]
    );
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="errores-importacion-${importacion.id}.csv"`);
    res.send(generarCSVErrores(errores));
  })
);

// Paso 5 del wizard: importa de verdad. ≤500 filas corre síncrono dentro de
// esta petición (§34.8); más de eso responde 202 de inmediato y sigue en
// segundo plano — el cliente hace polling de GET /importaciones/:id cada
// 2s. Reintentar sobre una importación 'completada' es no-op (§34.9).
app.post(
  '/api/admin/inventarios/importaciones/:id/ejecutar',
  adminApiLimiter,
  requiereFeature('inventariosHabilitado'),
  requireAdminAuth,
  requireAdminArea('administrador', 'inventario'),
  requireInventarioActivo,
  asyncHandler(async (req, res) => {
    const importacion = await obtenerImportacionOResponder(req.params.id, res);
    if (!importacion) return;

    if (importacion.estado === 'completada') {
      return res.json({
        ok: true,
        estado: 'completada',
        mensaje: 'Esta importación ya se ejecutó — no se vuelve a correr (idempotencia).',
        productos_creados: importacion.productos_creados,
        productos_actualizados: importacion.productos_actualizados,
      });
    }
    if (importacion.estado === 'ejecutando') {
      return res.status(202).json({ ok: true, estado: 'ejecutando', progreso: importacion.progreso });
    }
    if (importacion.estado !== 'validado') {
      return res.status(400).json({ error: 'Debes completar el mapeo y la validación (sin abortar) antes de ejecutar.' });
    }

    const idempotencyKey = req.get('Idempotency-Key') || null;
    const mapeoFinal = typeof importacion.mapeo_json === 'string' ? JSON.parse(importacion.mapeo_json) : importacion.mapeo_json;
    const cabecerasOriginales = typeof importacion.cabeceras_json === 'string' ? JSON.parse(importacion.cabeceras_json) : importacion.cabeceras_json;
    // valor_overrides_json: resolución de valores de catálogo decidida en
    // el paso de Validación (punto 397) — sin esto, re-validar aquí desde
    // cero repetiría el mismo rechazo que el usuario ya corrigió.
    const valorOverrides = importacion.valor_overrides_json
      ? (typeof importacion.valor_overrides_json === 'string' ? JSON.parse(importacion.valor_overrides_json) : importacion.valor_overrides_json)
      : {};
    // limpieza_mezcla_json: misma razón que valor_overrides_json arriba —
    // la decisión de mover/descartar precio-proveedor pegados (punto 398)
    // debe seguir aplicando en el "Ejecutar" real, no solo en la vista
    // previa de Validación.
    const limpiezaMezcla = importacion.limpieza_mezcla_json
      ? (typeof importacion.limpieza_mezcla_json === 'string' ? JSON.parse(importacion.limpieza_mezcla_json) : importacion.limpieza_mezcla_json)
      : {};
    const { filas: filasCrudas } = await releerArchivoImportacion(req, importacion);
    const resultadoValidacion = await validarFilasImportacion(cabecerasOriginales, filasCrudas, {
      mapeoFinal,
      modo: importacion.modo_errores,
      conservarExtra: Boolean(importacion.conservar_extra),
      valorOverrides,
      limpiezaMezcla,
    });

    const almacenId = await obtenerAlmacenDefectoId();
    const opcionesEjecucion = { almacenId, usuario: req.adminUser, sobrescribirVacios: Boolean(importacion.sobrescribir_vacios) };

    if (resultadoValidacion.filasValidas.length <= TAMANO_CHUNK) {
      await pool.query("UPDATE imp_importaciones SET estado = 'ejecutando', idempotency_key = ?, actualizado_en = ? WHERE id = ?", [idempotencyKey, new Date(), importacion.id]);
      const resultadoEjecucion = await ejecutarFilasImportacion(importacion.id, resultadoValidacion.filasValidas, opcionesEjecucion);
      if (resultadoEjecucion.erroresEjecucion.length > 0) {
        const ahora = new Date();
        await pool.query(
          'INSERT INTO imp_importacion_errores (importacion_id, fila, columna, valor, motivo, creado_en) VALUES ?',
          [resultadoEjecucion.erroresEjecucion.map((e) => [importacion.id, e.fila, e.columna, e.valor, e.motivo, ahora])]
        );
      }
      await pool.query(
        "UPDATE imp_importaciones SET estado = 'completada', progreso = 100, productos_creados = ?, productos_actualizados = ?, actualizado_en = ? WHERE id = ?",
        [resultadoEjecucion.creados, resultadoEjecucion.actualizados, new Date(), importacion.id]
      );
      return res.json({
        ok: true,
        estado: 'completada',
        productos_creados: resultadoEjecucion.creados,
        productos_actualizados: resultadoEjecucion.actualizados,
        existencias_iniciales_ignoradas: resultadoEjecucion.ignorados,
        errores_ejecucion: resultadoEjecucion.erroresEjecucion.length,
      });
    }

    // > 500 filas: job en segundo plano (§34.8) — se responde de inmediato y
    // se procesa fuera del ciclo request/response, re-entrando al contexto
    // del tenant a mano (mismo motivo que subirConTenant: el ALS no se
    // propaga de forma confiable fuera del callback original de la request).
    await pool.query("UPDATE imp_importaciones SET estado = 'ejecutando', idempotency_key = ?, progreso = 0, actualizado_en = ? WHERE id = ?", [idempotencyKey, new Date(), importacion.id]);
    res.status(202).json({ ok: true, estado: 'ejecutando', totalFilas: resultadoValidacion.filasValidas.length });

    const idImportacion = importacion.id;
    const filasParaProcesar = resultadoValidacion.filasValidas;
    reanudarContextoTenant(req, async () => {
      try {
        const resultadoEjecucion = await ejecutarFilasImportacion(idImportacion, filasParaProcesar, opcionesEjecucion);
        if (resultadoEjecucion.erroresEjecucion.length > 0) {
          const ahora = new Date();
          await pool.query(
            'INSERT INTO imp_importacion_errores (importacion_id, fila, columna, valor, motivo, creado_en) VALUES ?',
            [resultadoEjecucion.erroresEjecucion.map((e) => [idImportacion, e.fila, e.columna, e.valor, e.motivo, ahora])]
          );
        }
        await pool.query(
          "UPDATE imp_importaciones SET estado = 'completada', progreso = 100, productos_creados = ?, productos_actualizados = ?, actualizado_en = ? WHERE id = ?",
          [resultadoEjecucion.creados, resultadoEjecucion.actualizados, new Date(), idImportacion]
        );
      } catch (errFondo) {
        console.error(`Error ejecutando importación #${idImportacion} en segundo plano:`, errFondo);
        await pool.query("UPDATE imp_importaciones SET estado = 'error', actualizado_en = ? WHERE id = ?", [new Date(), idImportacion]).catch(() => {});
      }
    }).catch((errFondo) => {
      console.error(`Error inesperado al reanudar el contexto de tenant para la importación #${idImportacion}:`, errFondo);
    });
  })
);

// Manejo de rutas no encontradas
app.use((req, res) => {
  res.status(404).json({ error: 'Ruta no encontrada.' });
});

// El esquema de la base de datos se garantiza (crea tablas si no existen,
// espera a que MySQL este listo) ANTES de aceptar trafico, para no atender
// peticiones contra tablas que todavia no existen.
// Corre la limpieza de tickets vencidos (borrado automático según la
// retención configurada por el administrador de CADA base — base ADDV y
// todos los tenants activos, auditoría 2026-09-03 hallazgo #8: antes solo
// corría contra el pool por defecto, los tickets de tenants reales nunca
// se purgaban). No hace nada donde no haya retención configurada. Antes de
// borrar nada en cada base, ya se generó y (si hay correo configurado)
// envió un reporte combinado con todo lo que está a punto de eliminarse —
// ver utils/ticketsCleanup.js. Los errores por base no detienen a las
// demás ni tumban el proceso — es una tarea de mantenimiento, no crítica
// para servir tráfico.
async function ejecutarLimpiezaAutomatica() {
  try {
    const resultados = await ejecutarLimpiezaParaTodos();
    resultados.forEach((r) => {
      const etiqueta = r.slug || 'base';
      if (r.error) {
        console.error(`Error en la limpieza automática (tickets) — ${etiqueta}:`, r.error);
        return;
      }
      if (r.retencionActiva && r.eliminadosTickets > 0) {
        console.log(
          `Limpieza automática (${etiqueta}): ${r.eliminadosTickets} ticket(s) vencidos eliminados.` +
            (r.reporteId ? ` Reporte #${r.reporteId} generado${r.correoEnviado ? ' y enviado por correo' : ''}.` : '')
        );
        if (r.errorCorreo) {
          console.error(`El reporte #${r.reporteId} (${etiqueta}) se generó, pero no se pudo enviar por correo:`, r.errorCorreo);
        }
      }
    });
  } catch (err) {
    console.error('Error en la limpieza automática (tickets):', err);
  }
}

// Punto 158 — Cierre mensual archivado (Ventas + Gastos, día 1 en la zona
// horaria de cada DB — ver `configuracion_global.zona_horaria`).
async function ejecutarCierreMensualAutomatico() {
  const ahora = new Date();
  // Pre-filtro amplio en UTC: solo ahorra consultas a N tenants el resto
  // del mes. Las zonas horarias válidas (`ZONAS_HORARIAS_MEXICO`, ver
  // utils/config.js) van de UTC-6 a UTC-8, así que el día 1 local cae
  // siempre dentro de UTC 1 o UTC 2 — nunca se restringe más que eso.
  // La decisión real y precisa de "es día 1 en SU zona" la toma cada DB
  // por separado dentro de `ejecutarCierreMensualParaDB()`.
  const diaUtc = ahora.getUTCDate();
  if (diaUtc !== 1 && diaUtc !== 2) return;
  try {
    const resultados = await ejecutarCierresMensualesParaTodos();
    const archivadas = resultados.filter((r) => (r.archivadasVentas || 0) > 0 || (r.archivadosGastos || 0) > 0);
    if (archivadas.length > 0) {
      console.log(`[cierreMensual] Cierre ${archivadas[0].periodo}: ${JSON.stringify(archivadas.map((r) => ({ slug: r.slug || 'base', periodo: r.periodo, ventas: r.archivadasVentas, gastos: r.archivadosGastos })))}`);
    }
  } catch (err) {
    console.error('[cierreMensual] Error en cierre mensual automático:', err);
  }
}

async function iniciar() {
  await ensureSchema();
  await storage.asegurarBucket();
  await asegurarTablaAuditoria();
  await sembrarCatalogoClaveProdServSiVacio();

  const server = app.listen(PORT, () => {
    console.log(`Backend escuchando en el puerto ${PORT}`);
    console.log(`Tamano maximo de archivo: ${MAX_FILE_SIZE_MB} MB`);
  });

  // La limpieza automática (que puede incluir GENERAR Y ENVIAR un correo
  // con el reporte, ver ejecutarLimpiezaConReporte) se dispara DESPUÉS de
  // que el servidor ya está escuchando, no antes — a propósito. Antes
  // corría entre ensureSchema() y app.listen(), lo que significaba que
  // CADA arranque o reinicio del backend (no solo el primero: cualquier
  // reinicio por un despliegue, o porque el límite de memoria del
  // contenedor lo tumbó) se quedaba sin aceptar tráfico durante todo ese
  // tiempo — y un correo SMTP lento o que no responde puede tardar
  // minutos en agotar su propio tiempo de espera (ver el ajuste de
  // timeouts explícitos en utils/email.js), alargando esa ventana de
  // "servicio no disponible" mucho más de lo necesario. Con esto en
  // segundo plano, el servidor ya está aceptando conexiones normales
  // mientras la limpieza corre — y si de verdad falla o se cuelga, ya no
  // se lleva de encuentro el arranque completo del backend.
  ejecutarLimpiezaAutomatica();
  // Cierre mensual: se chequea cada hora pero solo actúa día 1 02:00 zona.
  ejecutarCierreMensualAutomatico();
  // Cambio de giro con archivado (Arquitectura A, punto en curso): aviso
  // 3 días antes + purga real al año — mismo criterio de "chequear cada
  // hora, actuar solo cuando el umbral real se cumple" que los 2 jobs de
  // arriba. Ver backend/utils/cambioGiroArchivo.js.
  ejecutarPurgaGiroAutomatica();
  // Se repite cada hora; con la retención medida en días, no hace falta
  // una frecuencia mayor, y así se evita sobrecargar la base de datos.
  const intervaloLimpieza = setInterval(ejecutarLimpiezaAutomatica, 60 * 60 * 1000);
  const intervaloCierreMensual = setInterval(ejecutarCierreMensualAutomatico, 60 * 60 * 1000);
  const intervaloPurgaGiro = setInterval(ejecutarPurgaGiroAutomatica, 60 * 60 * 1000);

  // ---------- Apagado ordenado (graceful shutdown) ----------
  // Sin esto, cuando Docker manda SIGTERM para detener o reiniciar el
  // contenedor (un despliegue, `docker-compose restart`, un límite de
  // memoria que lo tumba, etc.), Node no deja de aceptar conexiones ni
  // espera a que terminen las peticiones en curso — las corta de golpe.
  // Eso es exactamente el tipo de cosa que se percibe como
  // "intermitencia": alguien subiendo un archivo justo en ese momento
  // recibe un error random, sin relación aparente con nada que hizo mal.
  // Con esto: se deja de aceptar peticiones NUEVAS de inmediato, se
  // espera (con un límite de tiempo) a que las que ya estaban en curso
  // terminen normalmente, se cierra el pool de MySQL de forma limpia, y
  // solo entonces termina el proceso.
  let cerrando = false;
  async function apagarOrdenadamente(señal) {
    if (cerrando) return; // evita procesar la señal dos veces si llega repetida
    cerrando = true;
    console.log(`\nSeñal ${señal} recibida — cerrando ordenadamente...`);

    clearInterval(intervaloLimpieza);
    clearInterval(intervaloCierreMensual);
    clearInterval(intervaloPurgaGiro);

    const cierreForzado = setTimeout(() => {
      console.error('El cierre ordenado tardó demasiado — forzando salida.');
      process.exit(1);
    }, 10000);
    cierreForzado.unref(); // no debe ser lo único que mantenga vivo el proceso

    server.close(async (err) => {
      if (err) {
        console.error('Error al cerrar el servidor HTTP:', err);
      } else {
        console.log('Servidor HTTP cerrado — ya no acepta peticiones nuevas.');
      }
      try {
        await pool.end();
        console.log('Conexiones a MySQL cerradas correctamente.');
      } catch (errPool) {
        console.error('Error al cerrar el pool de MySQL:', errPool);
      }
      try {
        await cerrarTodosLosPoolsTenant();
        console.log('Pools de tenant (si había alguno activo) cerrados correctamente.');
      } catch (errPoolsTenant) {
        console.error('Error al cerrar los pools de tenant:', errPoolsTenant);
      }
      clearTimeout(cierreForzado);
      process.exit(0);
    });
  }

  process.on('SIGTERM', () => apagarOrdenadamente('SIGTERM'));
  process.on('SIGINT', () => apagarOrdenadamente('SIGINT'));
}

// Todo lo que sigue (conectar a MySQL real, escuchar en el puerto,
// registrar handlers de proceso que terminan el proceso) solo debe correr
// cuando este archivo se ejecuta directamente (`node server.js`, tal como
// hace el Dockerfile) — NO cuando otro módulo hace `require('./server')`
// para tomar `app` (ver module.exports al final), como hacen las pruebas
// de integración (ver backend/test/integration/) con Supertest: ahí no hay
// MySQL real disponible, no debe abrirse un puerto real, y un error dentro
// de un test nunca debe terminar el proceso de Jest.
if (require.main === module) {
  // ---------- Red de seguridad global ----------
  // Ningún error debería llegar hasta aquí (las rutas usan asyncHandler, y
  // los envíos "fire-and-forget" ya tienen su propio .catch()) — esto es
  // una red de seguridad para lo verdaderamente inesperado, no la primera
  // línea de manejo de errores. Sin estos manejadores, un error de este
  // tipo tumba el proceso de golpe con un mensaje ambiguo en la consola
  // (o, para una promesa rechazada sin atrapar, Node.js 15+ lo hace
  // crashear por default) — con esto, al menos queda un log claro de qué
  // pasó antes de cerrar. Se opta por cerrar (no seguir corriendo con un
  // estado posiblemente corrupto) y dejar que la política de reinicio de
  // Docker (`restart: unless-stopped`) levante una instancia nueva y
  // limpia — más seguro que intentar seguir sirviendo tráfico después de
  // un error de este tipo.
  process.on('uncaughtException', (err) => {
    console.error('Excepción no controlada — cerrando el proceso:', err);
    process.exit(1);
  });

  process.on('unhandledRejection', (razon) => {
    console.error('Promesa rechazada sin atrapar — cerrando el proceso:', razon);
    process.exit(1);
  });

  iniciar().catch((err) => {
    console.error('No se pudo iniciar el servidor:', err);
    process.exit(1);
  });
}

// Expuesto SOLO para pruebas unitarias directas (hallazgo C-03,
// sonar.html) — hostPermitido() no depende de req/pool, así que probarla
// por HTTP implicaría el flujo fire-and-forget de envío de correo
// (nodemailer), frágil para un assert. Agregar una propiedad al mismo
// `app` que ya se exporta no cambia nada del export existente
// (`request(app)` sigue funcionando idéntico).
app.hostPermitido = hostPermitido;
// Mismo motivo que app.hostPermitido arriba — probar el guard CSRF
// (M-03) por HTTP vía supertest no puede fijar un Origin que coincida
// con el host real (puerto efímero asignado por supertest en cada
// corrida); exponerla permite un test unitario directo y determinista.
app.requireOrigenPropio = requireOrigenPropio;

module.exports = app;
