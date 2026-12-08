const request = require('supertest');
const zlib = require('zlib');

jest.mock('../../db', () => ({
  pool: { query: jest.fn(), getConnection: jest.fn() },
  ensureSchema: jest.fn(),
}));

jest.mock('nodemailer', () => ({
  createTransport: jest.fn(() => ({ sendMail: jest.fn().mockResolvedValue({}), verify: jest.fn().mockResolvedValue(true) })),
}));

// La subida de factura de un ticket usa MinIO (mismo criterio que
// gastos.test.js/csf-publico.test.js) — sin mockear, estas llamadas
// intentarían una conexión real.
jest.mock('../../utils/storage', () => ({
  PREFIJO_DEFECTO: '_default',
  prefijoTenant: jest.fn(() => '_default'),
  guardarArchivo: jest.fn().mockResolvedValue(undefined),
  existeArchivo: jest.fn().mockResolvedValue(true),
  eliminarArchivo: jest.fn().mockResolvedValue(undefined),
  enviarArchivoARespuesta: jest.fn((prefijo, carpeta, nombreArchivo, res) => {
    res.end(Buffer.from('contenido-simulado'));
    return Promise.resolve();
  }),
}));

const { pool } = require('../../db');
const { hashPassword } = require('../../utils/authUsuario');
const storage = require('../../utils/storage');
const app = require('../../server');

// Construye un ZIP real (encabezado local + datos + directorio central +
// EOCD con offsets correctos) — mismo helper que
// test/unit/validate.test.js, duplicado aquí porque son contextos de
// prueba distintos (unit vs. integración con supertest).
function construirZipConArchivos(archivos) {
  const partesLocales = [];
  const entradasCentral = [];
  let offset = 0;

  archivos.forEach(({ nombre, contenido, comprimir }) => {
    const nombreBuf = Buffer.from(nombre, 'utf8');
    const datos = comprimir ? zlib.deflateRawSync(contenido) : contenido;
    const metodo = comprimir ? 8 : 0;

    const localHeader = Buffer.alloc(30);
    localHeader.write('PK\x03\x04', 0, 'binary');
    localHeader.writeUInt16LE(metodo, 8);
    localHeader.writeUInt32LE(datos.length, 18);
    localHeader.writeUInt32LE(contenido.length, 22);
    localHeader.writeUInt16LE(nombreBuf.length, 26);

    const localOffset = offset;
    const entradaLocal = Buffer.concat([localHeader, nombreBuf, datos]);
    partesLocales.push(entradaLocal);
    offset += entradaLocal.length;

    const centralHeader = Buffer.alloc(46);
    centralHeader.write('PK\x01\x02', 0, 'binary');
    centralHeader.writeUInt16LE(metodo, 10);
    centralHeader.writeUInt32LE(datos.length, 20);
    centralHeader.writeUInt16LE(nombreBuf.length, 28);
    centralHeader.writeUInt32LE(localOffset, 42);
    entradasCentral.push(Buffer.concat([centralHeader, nombreBuf]));
  });

  const datosLocales = Buffer.concat(partesLocales);
  const central = Buffer.concat(entradasCentral);

  const eocd = Buffer.alloc(22);
  eocd.write('PK\x05\x06', 0, 'binary');
  eocd.writeUInt16LE(archivos.length, 10);
  eocd.writeUInt32LE(datosLocales.length, 16);

  return Buffer.concat([datosLocales, central, eocd]);
}

const PDF_FACTURA_BUFFER = Buffer.from('%PDF-1.4 contenido simulado de factura');

function zipFacturaConTotal(total) {
  const xml = Buffer.from(
    `<cfdi:Comprobante Version="4.0" SubTotal="0.00" Total="${total}"></cfdi:Comprobante>`,
    'utf8'
  );
  return construirZipConArchivos([
    { nombre: 'factura.pdf', contenido: PDF_FACTURA_BUFFER, comprimir: false },
    { nombre: 'factura.xml', contenido: xml, comprimir: true },
  ]);
}

function zipFacturaSinTotal() {
  const xml = Buffer.from('<cfdi:Comprobante Version="4.0"></cfdi:Comprobante>', 'utf8');
  return construirZipConArchivos([
    { nombre: 'factura.pdf', contenido: PDF_FACTURA_BUFFER, comprimir: false },
    { nombre: 'factura.xml', contenido: xml, comprimir: true },
  ]);
}

// requireAdminAuth prueba, en orden, ADMIN_USERS -> cuenta de respaldo
// "admin" en MySQL -> usuarios con perfil administrador/fiscal en MySQL.
// Para probar un perfil específico (fiscal/administrador) se usa un
// nombre de usuario distinto de "admin" para saltar directo a la 3ra
// capa (una sola consulta a pool.query), con un hash real verificable.
function mockUsuarioAdministrativo(perfil, { usuario = 'fiscal1', password = 'ClaveFiscal1' } = {}) {
  pool.query.mockResolvedValueOnce([[{ rfc: usuario, password_hash: hashPassword(password), perfil }]]);
  return { usuario, password };
}

describe('Admin', () => {
  afterEach(() => {
    // Ver la nota en csf-publico.test.js: mockReset() (no clearAllMocks())
    // porque pool.query se encola por test y varias rutas de administración
    // tienen ramas que retornan antes de consumir todo lo encolado.
    pool.query.mockReset();
    storage.eliminarArchivo.mockClear();
    storage.guardarArchivo.mockClear();
  });

  describe('GET /api/admin/login (verificación de credenciales)', () => {
    test('sin credenciales responde 401', async () => {
      const res = await request(app).get('/api/admin/login');
      expect(res.status).toBe(401);
    });

    test('credenciales admin:admin (ADMIN_USERS por defecto) autentican con perfil super', async () => {
      const res = await request(app).get('/api/admin/login').auth('admin', 'admin');
      expect(res.status).toBe(200);
      // funciones: null — sin X-Tenant-Slug no hay contexto multi-tenant
      // (ver test "con contexto de tenant" más abajo y
      // multitenant.test.js para el caso con tenant real).
      // imagenMaxMb: 2 — default de ajustesGlobales.js cuando
      // control_tenants es inalcanzable (obtenerPoolControl sin mockear
      // en este archivo, cae al fallback a propósito).
      expect(res.body).toEqual({
        ok: true,
        usuario: 'admin',
        perfil: 'super',
        debeCambiarPassword: false,
        funciones: null,
        imagenMaxMb: 2,
        modoVenta: 'producto',
      });
    });

    // Punto 321 addendum: bug real — "Forzar cambio de contraseña" al
    // crear la cuenta nunca se aplicaba al login de /admin, solo al
    // portal de cliente. GET /api/admin/login ahora expone el flag real.
    test('perfil_bd con debe_cambiar_password=1: el flag viaja en la respuesta', async () => {
      pool.query.mockResolvedValueOnce([
        [{ rfc: 'nuevo1', password_hash: hashPassword('ClaveTemp1'), perfil: 'inventario', activo: 1, debe_cambiar_password: 1 }],
      ]);
      const res = await request(app).get('/api/admin/login').auth('nuevo1', 'ClaveTemp1');
      expect(res.status).toBe(200);
      expect(res.body.debeCambiarPassword).toBe(true);
    });

    test('perfil_bd con debe_cambiar_password=0: el flag es false', async () => {
      pool.query.mockResolvedValueOnce([
        [{ rfc: 'viejo1', password_hash: hashPassword('ClaveVieja1'), perfil: 'administrador', activo: 1, debe_cambiar_password: 0 }],
      ]);
      const res = await request(app).get('/api/admin/login').auth('viejo1', 'ClaveVieja1');
      expect(res.status).toBe(200);
      expect(res.body.debeCambiarPassword).toBe(false);
    });

    test('credenciales incorrectas responden 401', async () => {
      pool.query.mockResolvedValueOnce([[]]); // cuenta de respaldo: sin fila
      pool.query.mockResolvedValueOnce([[]]); // usuarios administrativos: sin fila
      const res = await request(app).get('/api/admin/login').auth('admin', 'incorrecta');
      expect(res.status).toBe(401);
    });
  });

  describe('GET /api/admin/tickets (Inicio del perfil administrador, 2026-09-04)', () => {
    test('perfil "fiscal" tiene acceso (200)', async () => {
      pool.query.mockResolvedValueOnce([[]]); // getConfiguracionGlobal (requiereFacturacionActiva, sin tenant, corre antes del auth)
      const { usuario, password } = mockUsuarioAdministrativo('fiscal');
      pool.query.mockResolvedValueOnce([[]]); // SELECT tickets
      pool.query.mockResolvedValueOnce([[]]); // getConfiguracionGlobal (formato de fecha de la orden)
      const res = await request(app).get('/api/admin/tickets').auth(usuario, password);
      expect(res.status).toBe(200);
    });

    test('perfil "administrador" ahora también tiene acceso — Inicio le muestra el resumen de tickets', async () => {
      pool.query.mockResolvedValueOnce([[]]); // getConfiguracionGlobal (requiereFacturacionActiva, sin tenant, corre antes del auth)
      const { usuario, password } = mockUsuarioAdministrativo('administrador', { usuario: 'admin1' });
      pool.query.mockResolvedValueOnce([[]]); // SELECT tickets
      pool.query.mockResolvedValueOnce([[]]); // getConfiguracionGlobal (formato de fecha de la orden)
      const res = await request(app).get('/api/admin/tickets').auth(usuario, password);
      expect(res.status).toBe(200);
    });

    test('perfil "ventas" sigue sin acceso (403) — Inicio/Tickets no son parte de su alcance', async () => {
      pool.query.mockResolvedValueOnce([[]]); // getConfiguracionGlobal (requiereFacturacionActiva, sin tenant, corre antes del auth)
      const { usuario, password } = mockUsuarioAdministrativo('ventas', { usuario: 'ventas1' });
      const res = await request(app).get('/api/admin/tickets').auth(usuario, password);
      expect(res.status).toBe(403);
    });
  });

  describe('GET /api/admin/catalogo-clave-sat/buscar (autocompletar de Clave SAT, 2026-09-04)', () => {
    test('sin credenciales responde 401', async () => {
      const res = await request(app).get('/api/admin/catalogo-clave-sat/buscar?q=diseno');
      expect(res.status).toBe(401);
    });

    test('perfil "ventas" no tiene acceso (403) — no edita Configuraciones fiscales', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('ventas', { usuario: 'ventas1' });
      const res = await request(app).get('/api/admin/catalogo-clave-sat/buscar?q=diseno').auth(usuario, password);
      expect(res.status).toBe(403);
    });

    test('perfil "fiscal" busca y recibe resultados', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('fiscal');
      pool.query.mockResolvedValueOnce([[{ clave: '81112501', descripcion: 'Servicios de diseño gráfico' }]]);
      const res = await request(app).get('/api/admin/catalogo-clave-sat/buscar?q=diseno').auth(usuario, password);
      expect(res.status).toBe(200);
      expect(res.body.resultados).toEqual([{ clave: '81112501', descripcion: 'Servicios de diseño gráfico' }]);
    });

    test('perfil "administrador" también puede buscar', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('administrador', { usuario: 'admin1' });
      pool.query.mockResolvedValueOnce([[]]);
      const res = await request(app).get('/api/admin/catalogo-clave-sat/buscar?q=xyz').auth(usuario, password);
      expect(res.status).toBe(200);
      expect(res.body.resultados).toEqual([]);
    });
  });

  describe('GET /api/admin/catalogo-clave-sat/info', () => {
    test('perfil "fiscal" ve que el catálogo sigue siendo el de ejemplo', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('fiscal');
      pool.query.mockResolvedValueOnce([[]]); // SELECT configuracion
      pool.query.mockResolvedValueOnce([[{ total: 10 }]]); // COUNT
      const res = await request(app).get('/api/admin/catalogo-clave-sat/info').auth(usuario, password);
      expect(res.status).toBe(200);
      expect(res.body.esEjemplo).toBe(true);
      expect(res.body.total).toBe(10);
    });
  });

  describe('GET /api/admin/config/smtp (requireAdminArea() sin perfiles = solo "super")', () => {
    test('perfil "fiscal" NO tiene acceso (403), aunque esté autenticado', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('fiscal');
      const res = await request(app).get('/api/admin/config/smtp').auth(usuario, password);
      expect(res.status).toBe(403);
    });

    test('perfil "super" (admin:admin) sí tiene acceso', async () => {
      pool.query.mockResolvedValueOnce([[]]); // getConfigSmtp -> sin configurar
      const res = await request(app).get('/api/admin/config/smtp').auth('admin', 'admin');
      expect(res.status).toBe(200);
      expect(res.body.configurado).toBe(false);
    });
  });

  describe('GET/PUT /api/admin/config/global', () => {
    test('perfil "fiscal" puede leer la configuración global', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('fiscal');
      pool.query.mockResolvedValueOnce([[]]); // getConfiguracionGlobal -> defaults
      const res = await request(app).get('/api/admin/config/global').auth(usuario, password);
      expect(res.status).toBe(200);
      expect(res.body.iva_porcentaje).toBe(16);
    });

    test('perfil "ventas" puede LEER la configuración global (punto 190, IVA/zona horaria para Registrar venta)', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('ventas', { usuario: 'ventas1' });
      pool.query.mockResolvedValueOnce([[]]); // getConfiguracionGlobal -> defaults
      const res = await request(app).get('/api/admin/config/global').auth(usuario, password);
      expect(res.status).toBe(200);
    });

    test('perfil "ventas" NO puede ESCRIBIR la configuración global (403, punto 190)', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('ventas', { usuario: 'ventas1' });
      const res = await request(app)
        .put('/api/admin/config/global')
        .auth(usuario, password)
        .send({ iva_porcentaje: 8 });
      expect(res.status).toBe(403);
    });

    test('perfil "fiscal" puede cambiar el IVA pero NO correo_reportes (403)', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('fiscal');
      const res = await request(app)
        .put('/api/admin/config/global')
        .auth(usuario, password)
        .send({ correo_reportes: 'reportes@x.com' });

      expect(res.status).toBe(403);
      expect(res.body.error).toMatch(/correo de reportes/);
    });

    test('perfil "fiscal" puede cambiar el IVA pero NO entrega_venta_default (403, mismo candado que ordenes_compra_habilitado)', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('fiscal');
      const res = await request(app)
        .put('/api/admin/config/global')
        .auth(usuario, password)
        .send({ entrega_venta_default: 'correo' });

      expect(res.status).toBe(403);
      expect(res.body.error).toMatch(/método de entrega por defecto/);
    });

    test('perfil "administrador" sí puede cambiar entrega_venta_default', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('administrador', { usuario: 'admin1' });
      pool.query.mockResolvedValueOnce([[]]); // setConfiguracionGlobal: getConfiguracionGlobal interno
      pool.query.mockResolvedValueOnce([{}]); // INSERT/UPDATE

      const res = await request(app)
        .put('/api/admin/config/global')
        .auth(usuario, password)
        .send({ entrega_venta_default: 'imprimir' });

      expect(res.status).toBe(200);
      expect(res.body.entrega_venta_default).toBe('imprimir');
    });

    test('entrega_venta_default con valor inválido responde 400', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('administrador', { usuario: 'admin1' });
      pool.query.mockResolvedValueOnce([[]]); // getConfiguracionGlobal interno

      const res = await request(app)
        .put('/api/admin/config/global')
        .auth(usuario, password)
        .send({ entrega_venta_default: 'whatsapp' });

      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/método de entrega por defecto válido/i);
    });

    test('perfil "fiscal" NO puede cambiar auditoria_habilitada (403, punto 244)', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('fiscal');
      const res = await request(app)
        .put('/api/admin/config/global')
        .auth(usuario, password)
        .send({ auditoria_habilitada: false });

      expect(res.status).toBe(403);
      expect(res.body.error).toMatch(/Auditoría/);
    });

    test('perfil "administrador" sí puede cambiar auditoria_habilitada', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('administrador', { usuario: 'admin1' });
      pool.query.mockResolvedValueOnce([[]]); // setConfiguracionGlobal: getConfiguracionGlobal interno
      pool.query.mockResolvedValueOnce([{}]); // INSERT/UPDATE

      const res = await request(app)
        .put('/api/admin/config/global')
        .auth(usuario, password)
        .send({ auditoria_habilitada: false });

      expect(res.status).toBe(200);
      expect(res.body.auditoria_habilitada).toBe(false);
    });

    test('perfil "fiscal" NO puede cambiar notif_tickets_permite_ocultar (403)', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('fiscal');
      const res = await request(app)
        .put('/api/admin/config/global')
        .auth(usuario, password)
        .send({ notif_tickets_permite_ocultar: false });

      expect(res.status).toBe(403);
      expect(res.body.error).toMatch(/notificaciones/i);
    });

    test('perfil "administrador" sí puede cambiar notif_tickets_permite_ocultar', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('administrador', { usuario: 'admin1' });
      pool.query.mockResolvedValueOnce([[]]); // setConfiguracionGlobal: getConfiguracionGlobal interno
      pool.query.mockResolvedValueOnce([{}]); // INSERT/UPDATE

      const res = await request(app)
        .put('/api/admin/config/global')
        .auth(usuario, password)
        .send({ notif_tickets_permite_ocultar: false });

      expect(res.status).toBe(200);
      expect(res.body.notif_tickets_permite_ocultar).toBe(false);
    });

    test('perfil "administrador" sí puede cambiar correo_reportes', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('administrador', { usuario: 'admin1' });
      pool.query.mockResolvedValueOnce([[]]); // setConfiguracionGlobal: getConfiguracionGlobal interno
      pool.query.mockResolvedValueOnce([{}]); // INSERT/UPDATE

      const res = await request(app)
        .put('/api/admin/config/global')
        .auth(usuario, password)
        .send({ correo_reportes: 'reportes@x.com' });

      expect(res.status).toBe(200);
      expect(res.body.correo_reportes).toBe('reportes@x.com');
    });

    test('valor inválido responde 400 con el mensaje de config.js', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('administrador', { usuario: 'admin1' });
      pool.query.mockResolvedValueOnce([[]]); // getConfiguracionGlobal interno

      const res = await request(app)
        .put('/api/admin/config/global')
        .auth(usuario, password)
        .send({ iva_porcentaje: 500 });

      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/entre 0 y 100/);
    });
  });

  describe('GET /api/admin/tickets/pendientes-sin-contador', () => {
    test('correo_contador configurado: total 0, permiteOcultar por default (true)', async () => {
      pool.query.mockResolvedValueOnce([[]]); // getConfiguracionGlobal (requiereFacturacionActiva, sin tenant, corre antes del auth)
      const { usuario, password } = mockUsuarioAdministrativo('super');
      pool.query.mockResolvedValueOnce([[{ valor: JSON.stringify({ correo_contador: 'contador@x.com' }) }]]); // getConfigSmtp
      pool.query.mockResolvedValueOnce([[]]); // getConfiguracionGlobal

      const res = await request(app)
        .get('/api/admin/tickets/pendientes-sin-contador')
        .auth(usuario, password);

      expect(res.status).toBe(200);
      expect(res.body).toEqual({ total: 0, tickets: [], permiteOcultar: true });
    });

    test('sin correo_contador + interruptor maestro apagado: lista tickets con permiteOcultar false', async () => {
      pool.query.mockResolvedValueOnce([[]]); // getConfiguracionGlobal (requiereFacturacionActiva, sin tenant, corre antes del auth)
      const { usuario, password } = mockUsuarioAdministrativo('fiscal');
      pool.query.mockResolvedValueOnce([[]]); // getConfigSmtp: sin nada guardado
      pool.query.mockResolvedValueOnce([[{ valor: JSON.stringify({ notif_tickets_permite_ocultar: false }) }]]); // getConfiguracionGlobal
      pool.query.mockResolvedValueOnce([[{ id: 1, folio: 'OC-000001', rfc: 'XAXX010101000', creado_en: '2026-09-01 10:00:00' }]]); // SELECT tickets

      const res = await request(app)
        .get('/api/admin/tickets/pendientes-sin-contador')
        .auth(usuario, password);

      expect(res.status).toBe(200);
      expect(res.body.total).toBe(1);
      expect(res.body.permiteOcultar).toBe(false);
    });

    test('perfil "ventas" no tiene acceso (403, sin área fiscal)', async () => {
      pool.query.mockResolvedValueOnce([[]]); // getConfiguracionGlobal (requiereFacturacionActiva, sin tenant, corre antes del auth)
      const { usuario, password } = mockUsuarioAdministrativo('ventas');
      const res = await request(app)
        .get('/api/admin/tickets/pendientes-sin-contador')
        .auth(usuario, password);

      expect(res.status).toBe(403);
    });
  });

  describe('PUT /api/admin/config/contacto-cliente (punto 186)', () => {
    test('perfil "fiscal" no tiene acceso (403), misma regla que correo_reportes', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('fiscal');
      const res = await request(app)
        .put('/api/admin/config/contacto-cliente')
        .auth(usuario, password)
        .send({ contacto_email: 'contacto@empresa.com' });

      expect(res.status).toBe(403);
    });

    test('sin contexto de tenant (sitio base): correo válido guarda 200 (opcional, no obligatorio)', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('administrador', { usuario: 'admin1' });
      pool.query.mockResolvedValueOnce([[]]); // setConfiguracionGlobal: getConfiguracionGlobal interno
      pool.query.mockResolvedValueOnce([{}]); // INSERT/UPDATE

      const res = await request(app)
        .put('/api/admin/config/contacto-cliente')
        .auth(usuario, password)
        .send({ contacto_email: 'contacto@empresa.com' });

      expect(res.status).toBe(200);
      expect(res.body.contacto_email).toBe('contacto@empresa.com');
    });

    test('sin contexto de tenant (sitio base): vacío también guarda 200 (opcional)', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('administrador', { usuario: 'admin1' });
      pool.query.mockResolvedValueOnce([[]]); // setConfiguracionGlobal: getConfiguracionGlobal interno
      pool.query.mockResolvedValueOnce([{}]); // INSERT/UPDATE

      const res = await request(app)
        .put('/api/admin/config/contacto-cliente')
        .auth(usuario, password)
        .send({ contacto_email: '' });

      expect(res.status).toBe(200);
      expect(res.body.contacto_email).toBeNull();
    });

    test('sin contexto de tenant (sitio base): formato inválido responde 400', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('administrador', { usuario: 'admin1' });

      const res = await request(app)
        .put('/api/admin/config/contacto-cliente')
        .auth(usuario, password)
        .send({ contacto_email: 'no-es-un-correo' });

      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/formato/);
    });
  });

  // Hallazgo M-03 (sonar.html, 2026-10-14): CSRF sobre Basic Auth — un
  // navegador reenvía las credenciales cacheadas a CUALQUIER request
  // hacia este origen, incluida una disparada por un sitio ajeno.
  // requireOrigenPropio() (app.use('/api/admin', ...), antes de
  // cualquier ruta) rechaza una mutación cuyo `Origin` no coincide con
  // el host real que recibió la request — sin tocar GET (nunca debería
  // tener efectos secundarios) ni a un cliente server-to-server que
  // nunca manda `Origin`.
  describe('CSRF — requireOrigenPropio (M-03)', () => {
    test('POST/PUT/DELETE con Origin de un sitio ajeno responde 403, sin llegar a la ruta', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('administrador', { usuario: 'admin1' });
      const res = await request(app)
        .put('/api/admin/usuarios/2/estado')
        .auth(usuario, password)
        .set('Origin', 'https://atacante.com')
        .send({ activo: false });

      expect(res.status).toBe(403);
      // requireOrigenPropio corre ANTES de requireAdminAuth (registrado
      // vía app.use('/api/admin', ...) antes que cualquier ruta) — cero
      // queries, ni siquiera la de autenticación.
      expect(pool.query).toHaveBeenCalledTimes(0);
    });

    // El caso "mismo origen pasa" se prueba a nivel unitario en
    // test/unit/requireOrigenPropio.test.js — supertest usa un puerto
    // efímero distinto en cada corrida, así que fijar aquí un Origin
    // que coincida con `req.get('host')` real no es determinista.

    test('sin cabecera Origin (cliente no-navegador): pasa sin tocar', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('administrador', { usuario: 'admin1' });
      pool.query.mockResolvedValueOnce([[{ rfc: 'OTRO000000XXX' }]]);
      pool.query.mockResolvedValueOnce([{}]); // UPDATE

      const res = await request(app)
        .put('/api/admin/usuarios/2/estado')
        .auth(usuario, password)
        .send({ activo: false });

      expect(res.status).toBe(200);
    });

    test('Sec-Fetch-Site: cross-site responde 403 aunque no venga Origin', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('administrador', { usuario: 'admin1' });
      const res = await request(app)
        .put('/api/admin/usuarios/2/estado')
        .auth(usuario, password)
        .set('Sec-Fetch-Site', 'cross-site')
        .send({ activo: false });

      expect(res.status).toBe(403);
      expect(pool.query).toHaveBeenCalledTimes(0);
    });

    test('GET nunca se bloquea por Origin ajeno (solo mutaciones)', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('administrador');
      const res = await request(app)
        .get('/api/admin/usuarios')
        .auth(usuario, password)
        .set('Origin', 'https://atacante.com');

      expect(res.status).not.toBe(403);
    });
  });

  describe('/api/admin/usuarios', () => {
    test('GET requiere perfil administrador (fiscal responde 403)', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('fiscal');
      const res = await request(app).get('/api/admin/usuarios').auth(usuario, password);
      expect(res.status).toBe(403);
    });

    test('GET requiere perfil administrador (ventas responde 403, punto 190)', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('ventas', { usuario: 'ventas1' });
      const res = await request(app).get('/api/admin/usuarios').auth(usuario, password);
      expect(res.status).toBe(403);
    });

    test('GET con perfil administrador lista los usuarios', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('administrador', { usuario: 'admin1' });
      pool.query.mockResolvedValueOnce([[{ id: 1, rfc: 'GOMJ800101ABC', perfil: 'cliente' }]]);

      const res = await request(app).get('/api/admin/usuarios').auth(usuario, password);

      expect(res.status).toBe(200);
      expect(res.body.total).toBe(1);
    });

    // Punto 349-350-351 (regla 9): el admin del tenant necesita ver POR
    // QUÉ una cuenta ya no puede entrar — distinguir "la suspendió el
    // sistema por el límite del plan" de "la suspendió un administrador".
    test('GET incluye suspendido_motivo en el SELECT', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('administrador', { usuario: 'admin1' });
      pool.query.mockResolvedValueOnce([[]]);

      await request(app).get('/api/admin/usuarios').auth(usuario, password);

      expect(pool.query.mock.calls[1][0]).toMatch(/suspendido_motivo/);
    });

    test('POST crea un cliente válido', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('administrador', { usuario: 'admin1' });
      pool.query.mockResolvedValueOnce([[]]); // getConfiguracionGlobal (facturacionActivaEnRequest, sin tenant)
      pool.query.mockResolvedValueOnce([[]]); // sin rfc existente
      pool.query.mockResolvedValueOnce([{ insertId: 9 }]); // INSERT

      const res = await request(app)
        .post('/api/admin/usuarios')
        .auth(usuario, password)
        .send({
          perfil: 'cliente',
          rfc: 'GOMJ800101ABC',
          telefono: '5512345678',
          email: 'nuevo@x.com',
          password: 'Abcdefg1',
        });

      expect(res.status).toBe(201);
      expect(res.body.ok).toBe(true);
    });

    test('POST rechaza perfil inválido antes de tocar la base de datos', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('administrador', { usuario: 'admin1' });

      const res = await request(app)
        .post('/api/admin/usuarios')
        .auth(usuario, password)
        .send({ perfil: 'superadmin' });

      expect(res.status).toBe(400);
      expect(pool.query).toHaveBeenCalledTimes(1); // solo la autenticación, nada de la ruta en sí
    });

    test('DELETE impide que un administrador se elimine a sí mismo', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('administrador', { usuario: 'admin1' });
      pool.query.mockResolvedValueOnce([[{ rfc: 'admin1' }]]); // SELECT rfc: coincide con quien hace la petición

      const res = await request(app).delete('/api/admin/usuarios/1').auth(usuario, password);

      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/no puedes eliminar tu propia cuenta/i);
    });

    test('DELETE elimina correctamente a otro usuario', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('administrador', { usuario: 'admin1' });
      pool.query.mockResolvedValueOnce([[{ rfc: 'OTRO000000XXX' }]]);
      pool.query.mockResolvedValueOnce([{}]); // DELETE

      const res = await request(app).delete('/api/admin/usuarios/2').auth(usuario, password);

      expect(res.status).toBe(200);
      expect(res.body.ok).toBe(true);
    });

    // Punto en curso: la cuenta raíz/maestra nunca se elimina
    // directamente, sin importar quién la borre — hay que reasignarla
    // primero (PUT .../raiz o desde /control).
    test('DELETE bloquea a la cuenta raíz/maestra, aunque no sea la propia sesión', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('administrador', { usuario: 'admin1' });
      pool.query.mockResolvedValueOnce([[{ rfc: 'OTRO000000XXX', es_cuenta_raiz: 1 }]]);

      const res = await request(app).delete('/api/admin/usuarios/2').auth(usuario, password);

      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/no puedes eliminar la cuenta raíz\/maestra/i);
      // Auth (1) + SELECT rfc,es_cuenta_raiz (1) — nunca llega al DELETE.
      expect(pool.query).toHaveBeenCalledTimes(2);
    });

    test('PUT .../estado requiere perfil administrador (ventas responde 403)', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('ventas', { usuario: 'ventas1' });
      const res = await request(app).put('/api/admin/usuarios/2/estado').auth(usuario, password).send({ activo: false });
      expect(res.status).toBe(403);
    });

    test('PUT .../estado responde 400 si falta "activo" en el body', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('administrador', { usuario: 'admin1' });
      const res = await request(app).put('/api/admin/usuarios/2/estado').auth(usuario, password).send({});
      expect(res.status).toBe(400);
    });

    test('PUT .../estado responde 404 si el usuario no existe', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('administrador', { usuario: 'admin1' });
      pool.query.mockResolvedValueOnce([[]]); // SELECT rfc: sin fila
      const res = await request(app).put('/api/admin/usuarios/999/estado').auth(usuario, password).send({ activo: false });
      expect(res.status).toBe(404);
    });

    test('PUT .../estado impide que un administrador se suspenda a sí mismo', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('administrador', { usuario: 'admin1' });
      pool.query.mockResolvedValueOnce([[{ rfc: 'admin1' }]]); // SELECT rfc: coincide con quien hace la petición
      const res = await request(app).put('/api/admin/usuarios/1/estado').auth(usuario, password).send({ activo: false });
      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/no puedes suspender tu propia cuenta/i);
    });

    test('PUT .../estado sí permite reactivar la propia cuenta (solo se bloquea suspenderse)', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('administrador', { usuario: 'admin1' });
      pool.query.mockResolvedValueOnce([[{ rfc: 'admin1' }]]);
      pool.query.mockResolvedValueOnce([{}]); // UPDATE
      const res = await request(app).put('/api/admin/usuarios/1/estado').auth(usuario, password).send({ activo: true });
      expect(res.status).toBe(200);
      expect(res.body.activo).toBe(true);
    });

    test('PUT .../estado suspende correctamente a otro usuario', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('administrador', { usuario: 'admin1' });
      pool.query.mockResolvedValueOnce([[{ rfc: 'OTRO000000XXX' }]]);
      pool.query.mockResolvedValueOnce([{}]); // UPDATE
      const res = await request(app).put('/api/admin/usuarios/2/estado').auth(usuario, password).send({ activo: false });
      expect(res.status).toBe(200);
      expect(res.body.activo).toBe(false);
      expect(res.body.mensaje).toMatch(/suspendido/i);
    });

    test('PUT .../estado reactiva correctamente a otro usuario', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('administrador', { usuario: 'admin1' });
      pool.query.mockResolvedValueOnce([[{ rfc: 'OTRO000000XXX' }]]);
      pool.query.mockResolvedValueOnce([{}]); // UPDATE
      const res = await request(app).put('/api/admin/usuarios/2/estado').auth(usuario, password).send({ activo: true });
      expect(res.status).toBe(200);
      expect(res.body.activo).toBe(true);
      expect(res.body.mensaje).toMatch(/reactivado/i);
    });

    // Punto 349-350-351 (regla 9): reactivar a mano SIEMPRE limpia
    // suspendido_motivo — aunque la hubiera suspendido el mecanismo
    // automático del límite de usuarios, reactivarla a mano es una
    // decisión nueva, no debe seguir leyéndose como "suspendida por el
    // sistema".
    test('PUT .../estado activo=true limpia suspendido_motivo en el UPDATE', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('administrador', { usuario: 'admin1' });
      pool.query.mockResolvedValueOnce([[{ rfc: 'OTRO000000XXX' }]]);
      pool.query.mockResolvedValueOnce([{}]); // UPDATE
      await request(app).put('/api/admin/usuarios/2/estado').auth(usuario, password).send({ activo: true });
      expect(pool.query.mock.calls[2][0]).toMatch(/suspendido_motivo\s*=\s*NULL/);
    });

    // Suspender a mano NUNCA debe tocar suspendido_motivo — ese campo es
    // exclusivo del mecanismo automático (POST
    // /internal/aplicar-limite-usuarios), nunca de esta ruta.
    test('PUT .../estado activo=false NO toca suspendido_motivo en el UPDATE', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('administrador', { usuario: 'admin1' });
      pool.query.mockResolvedValueOnce([[{ rfc: 'OTRO000000XXX' }]]);
      pool.query.mockResolvedValueOnce([{}]); // UPDATE
      await request(app).put('/api/admin/usuarios/2/estado').auth(usuario, password).send({ activo: false });
      expect(pool.query.mock.calls[2][0]).not.toMatch(/suspendido_motivo/);
    });
  });

  // Punto 418 (2026-10-23): el step-up "contraseña actual del operador"
  // del Hallazgo M-09 (sonar.html, 2026-10-14) se retiró a propósito —
  // confundía a quien resetea la contraseña de OTRO usuario (se le pedía
  // SU PROPIA contraseña, no la del usuario objetivo). Decisión explícita
  // del usuario: la bitácora de auditoría de /api/admin es el control
  // compensatorio. PUT /api/admin/mi-cuenta/password (cambiar TU PROPIA
  // contraseña) no se tocó — sigue exigiendo la actual, ver su propio
  // describe más abajo.
  describe('PUT /api/admin/usuarios/:id/password (punto 418 — sin step-up del operador)', () => {
    test('perfil_bd: resetea sin pedir password_actual, va directo al UPDATE', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('administrador', { usuario: 'admin1' });
      pool.query.mockResolvedValueOnce([{ affectedRows: 1 }]); // UPDATE

      const res = await request(app)
        .put('/api/admin/usuarios/2/password')
        .auth(usuario, password)
        .send({ password: 'ClaveNueva9' });

      expect(res.status).toBe(200);
      expect(res.body.ok).toBe(true);
      // 1 SELECT de autenticación (verificarUsuarioAdministrativo) + el
      // UPDATE — sin ningún SELECT extra de verificación del operador.
      expect(pool.query).toHaveBeenCalledTimes(2);
      expect(pool.query.mock.calls[1][0]).toMatch(/UPDATE usuarios SET password_hash/);
    });

    test('mecanismo "super" (ADMIN_USERS): resetea sin pedir password_actual tampoco', async () => {
      pool.query.mockResolvedValueOnce([{ affectedRows: 1 }]); // UPDATE
      const res = await request(app)
        .put('/api/admin/usuarios/2/password')
        .auth('admin', 'admin') // fallback dev-only ya cubierto por ADMIN_USERS en el stack de pruebas
        .send({ password: 'ClaveNueva9' });

      expect(res.status).toBe(200);
      expect(pool.query).toHaveBeenCalledTimes(1);
      expect(pool.query.mock.calls[0][0]).toMatch(/UPDATE usuarios SET password_hash/);
    });

    test('contraseña nueva débil responde 400, sin llegar al UPDATE', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('administrador', { usuario: 'admin1' });
      const res = await request(app)
        .put('/api/admin/usuarios/2/password')
        .auth(usuario, password)
        .send({ password: 'corta' });

      expect(res.status).toBe(400);
      // Solo el SELECT de autenticación corrió — nunca llega al UPDATE.
      expect(pool.query).toHaveBeenCalledTimes(1);
    });
  });

  // Punto 418: cuenta raíz/maestra — única por tenant/sitio base, ve
  // "Datos de pago" en Mi Cuenta. Solo una cuenta perfil administrador
  // puede ser marcada; marcar una nueva desmarca cualquier otra.
  describe('PUT /api/admin/usuarios/:id/raiz (punto 418)', () => {
    test('fiscal responde 403 (requiere perfil administrador, igual que el resto de mutaciones de Usuarios)', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('fiscal');
      const res = await request(app).put('/api/admin/usuarios/2/raiz').auth(usuario, password);
      expect(res.status).toBe(403);
    });

    test('id inválido responde 400 sin consultar la fila objetivo', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('administrador', { usuario: 'admin1' });
      const res = await request(app).put('/api/admin/usuarios/abc/raiz').auth(usuario, password);
      expect(res.status).toBe(400);
      // Solo el SELECT de autenticación corrió.
      expect(pool.query).toHaveBeenCalledTimes(1);
    });

    test('usuario inexistente responde 404', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('administrador', { usuario: 'admin1' });
      pool.query.mockResolvedValueOnce([[]]); // SELECT id, perfil
      const res = await request(app).put('/api/admin/usuarios/99/raiz').auth(usuario, password);
      expect(res.status).toBe(404);
    });

    test('perfil distinto de administrador responde 400, sin desmarcar/marcar nada', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('administrador', { usuario: 'admin1' });
      pool.query.mockResolvedValueOnce([[{ id: 2, perfil: 'ventas' }]]); // SELECT id, perfil
      const res = await request(app).put('/api/admin/usuarios/2/raiz').auth(usuario, password);
      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/perfil administrador/i);
      // Auth (1) + SELECT id,perfil (1) — nunca llega a ningún UPDATE.
      expect(pool.query).toHaveBeenCalledTimes(2);
    });

    test('marca la cuenta raíz: primero desmarca la anterior (exclusividad), luego marca la nueva', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('administrador', { usuario: 'admin1' });
      pool.query.mockResolvedValueOnce([[{ id: 2, perfil: 'administrador' }]]); // SELECT id, perfil
      pool.query.mockResolvedValueOnce([{}]); // UPDATE ... SET es_cuenta_raiz = 0
      pool.query.mockResolvedValueOnce([{}]); // UPDATE ... SET es_cuenta_raiz = 1 WHERE id = ?

      const res = await request(app).put('/api/admin/usuarios/2/raiz').auth(usuario, password);

      expect(res.status).toBe(200);
      expect(res.body.ok).toBe(true);
      // calls[0] = auth, calls[1] = SELECT id,perfil, calls[2]/[3] = los 2 UPDATE.
      expect(pool.query.mock.calls[2][0]).toMatch(/SET es_cuenta_raiz = 0/);
      expect(pool.query.mock.calls[3][0]).toMatch(/SET es_cuenta_raiz = 1/);
      expect(pool.query.mock.calls[3][1]).toEqual([expect.any(Date), 2]);
    });
  });

  describe('/api/admin/reportes', () => {
    test('GET requiere perfil administrador (fiscal responde 403)', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('fiscal');
      const res = await request(app).get('/api/admin/reportes').auth(usuario, password);
      expect(res.status).toBe(403);
    });

    test('GET lista los reportes ya generados', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('administrador', { usuario: 'admin1' });
      pool.query.mockResolvedValueOnce([[{ id: 1, tipo: 'manual' }]]);

      const res = await request(app).get('/api/admin/reportes').auth(usuario, password);

      expect(res.status).toBe(200);
      expect(res.body.reportes).toHaveLength(1);
    });

    test('POST /enviar genera el reporte y responde ok aunque no haya correo configurado', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('administrador', { usuario: 'admin1' });
      pool.query.mockResolvedValueOnce([[]]); // tickets del mes
      pool.query.mockResolvedValueOnce([[]]); // ordenes del mes
      pool.query.mockResolvedValueOnce([[]]); // generarYEnviarReporte -> getConfiguracionGlobal (sin correo_reportes)
      pool.query.mockResolvedValueOnce([{ insertId: 5 }]); // guardarReporte: INSERT reportes

      const res = await request(app).post('/api/admin/reportes/enviar').auth(usuario, password);

      expect(res.status).toBe(200);
      expect(res.body.reporteId).toBe(5);
      expect(res.body.correoEnviado).toBe(false);
    });

    test('DELETE responde 404 si el reporte no existe', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('administrador', { usuario: 'admin1' });
      pool.query.mockResolvedValueOnce([{ affectedRows: 0 }]);

      const res = await request(app).delete('/api/admin/reportes/999').auth(usuario, password);

      expect(res.status).toBe(404);
    });

    test('DELETE elimina correctamente un reporte existente', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('administrador', { usuario: 'admin1' });
      pool.query.mockResolvedValueOnce([{ affectedRows: 1 }]);

      const res = await request(app).delete('/api/admin/reportes/1').auth(usuario, password);

      expect(res.status).toBe(200);
      expect(res.body.eliminado).toBe(true);
    });

    test('GET /:id/items?tipo_registro=gasto SÍ filtra (punto 158: whitelist incluye gasto)', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('administrador', { usuario: 'admin1' });
      pool.query.mockResolvedValueOnce([[{ id: 1, tipo_registro: 'gasto' }]]);

      const res = await request(app)
        .get('/api/admin/reportes/3/items?tipo_registro=gasto')
        .auth(usuario, password);

      expect(res.status).toBe(200);
      const llamadaItems = pool.query.mock.calls.find(([sql]) => sql.includes('FROM reporte_items'));
      expect(llamadaItems[0]).toMatch(/AND tipo_registro = \?/);
      expect(llamadaItems[1]).toContain('gasto');
    });

    test('GET /timeline/gasto/:identificador acepta "gasto" (punto 158)', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('administrador', { usuario: 'admin1' });
      pool.query.mockResolvedValueOnce([[]]);

      const res = await request(app)
        .get('/api/admin/reportes/timeline/gasto/G-000007')
        .auth(usuario, password);

      expect(res.status).toBe(200);
    });
  });

  describe('/api/admin/config/smtp/prueba', () => {
    test('requiere destinatario válido antes de intentar enviar', async () => {
      const res = await request(app)
        .post('/api/admin/config/smtp/prueba')
        .auth('admin', 'admin')
        .send({ destinatario: 'no-es-correo', asunto: 'a', cuerpo: 'b' });

      expect(res.status).toBe(400);
    });

    test('responde 500 si el envío falla (SMTP no configurado) — nunca 502, ver nginx error_page', async () => {
      pool.query.mockResolvedValueOnce([[]]); // getConfigSmtp -> null (sin configurar)

      const res = await request(app)
        .post('/api/admin/config/smtp/prueba')
        .auth('admin', 'admin')
        .send({ destinatario: 'cliente@x.com', asunto: 'Prueba', cuerpo: 'Cuerpo de prueba' });

      expect(res.status).toBe(500);
      expect(res.body.error).toMatch(/no está configurado/);
    });

    test('éxito: registra ultima_verificacion_en de paso (punto "confGlo")', async () => {
      const configGuardada = { host: 'smtp.gmail.com', usuario: 'a@a.com', password: 'clave' };
      pool.query.mockResolvedValueOnce([[{ valor: JSON.stringify(configGuardada) }]]); // enviarCorreo -> getConfigSmtp
      pool.query.mockResolvedValueOnce([[{ valor: JSON.stringify(configGuardada) }]]); // marcarSmtpVerificado -> getConfigSmtp
      pool.query.mockResolvedValueOnce([{}]); // marcarSmtpVerificado -> INSERT/UPDATE

      const res = await request(app)
        .post('/api/admin/config/smtp/prueba')
        .auth('admin', 'admin')
        .send({ destinatario: 'cliente@x.com', asunto: 'Prueba', cuerpo: 'Cuerpo de prueba' });

      expect(res.status).toBe(200);
      expect(res.body.verificadoEn).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    });
  });

  describe('/api/admin/config/smtp/verificar (punto "confGlo")', () => {
    test('responde 500 si no hay configuración SMTP completa — nunca 502, ver nginx error_page', async () => {
      pool.query.mockResolvedValueOnce([[]]); // getConfigSmtp -> null

      const res = await request(app)
        .post('/api/admin/config/smtp/verificar')
        .auth('admin', 'admin')
        .send({});

      expect(res.status).toBe(500);
      expect(res.body.error).toMatch(/no está configurado/);
    });

    test('perfil "fiscal" NO tiene acceso (403), mismo gate que el resto de config/smtp', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('fiscal');
      const res = await request(app)
        .post('/api/admin/config/smtp/verificar')
        .auth(usuario, password)
        .send({});
      expect(res.status).toBe(403);
    });

    test('éxito: verify() sin enviar correo, responde 200 con el timestamp', async () => {
      const configGuardada = { host: 'smtp.gmail.com', usuario: 'a@a.com', password: 'clave' };
      pool.query.mockResolvedValueOnce([[{ valor: JSON.stringify(configGuardada) }]]); // verificarConexionSmtp -> getConfigSmtp
      pool.query.mockResolvedValueOnce([[{ valor: JSON.stringify(configGuardada) }]]); // marcarSmtpVerificado -> getConfigSmtp
      pool.query.mockResolvedValueOnce([{}]); // marcarSmtpVerificado -> INSERT/UPDATE

      const res = await request(app)
        .post('/api/admin/config/smtp/verificar')
        .auth('admin', 'admin')
        .send({});

      expect(res.status).toBe(200);
      expect(res.body.ok).toBe(true);
      expect(res.body.verificadoEn).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    });
  });

  describe('POST /api/admin/config/smtp/preview (punto 214)', () => {
    test('perfil "fiscal" NO tiene acceso (403), mismo gate que el resto de config/smtp', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('fiscal');
      const res = await request(app)
        .post('/api/admin/config/smtp/preview')
        .auth(usuario, password)
        .send({ tipo: 'invitacion', texto: 'Hola' });
      expect(res.status).toBe(403);
    });

    test('tipo no reconocido responde 400', async () => {
      const res = await request(app)
        .post('/api/admin/config/smtp/preview')
        .auth('admin', 'admin')
        .send({ tipo: 'no-existe', texto: 'Hola' });
      expect(res.status).toBe(400);
    });

    test('tipo "invitacion" arma el HTML real con el texto capturado', async () => {
      const res = await request(app)
        .post('/api/admin/config/smtp/preview')
        .auth('admin', 'admin')
        .send({ tipo: 'invitacion', texto: 'Texto de prueba de la plantilla' });
      expect(res.status).toBe(200);
      expect(res.body.html).toContain('Texto de prueba de la plantilla');
      expect(res.body.html).toContain('Tu cuenta ya está lista');
    });

    test('sustituye variables de ejemplo en el texto (aviso al contador: {rfc}/{folio})', async () => {
      const res = await request(app)
        .post('/api/admin/config/smtp/preview')
        .auth('admin', 'admin')
        .send({ tipo: 'aviso_contador', texto: 'RFC: {rfc}, folio: {folio}' });
      expect(res.status).toBe(200);
      expect(res.body.html).toContain('RFC: XAXX010101000, folio: TK-000123');
    });

    test('escapa HTML del texto capturado (sin permitir inyectar markup)', async () => {
      const res = await request(app)
        .post('/api/admin/config/smtp/preview')
        .auth('admin', 'admin')
        .send({ tipo: 'reporte', texto: '<script>alert(1)</script>' });
      expect(res.status).toBe(200);
      expect(res.body.html).not.toContain('<script>');
      expect(res.body.html).toContain('&lt;script&gt;');
    });
  });

  describe('POST /api/admin/tickets/:id/factura (monto de la factura, negocios sin venta que verificar)', () => {
    test('con Total leíble en el XML, factura con monto_factura_origen "xml"', async () => {
      pool.query.mockResolvedValueOnce([[]]); // getConfiguracionGlobal (requiereFacturacionActiva, sin tenant, corre antes del auth)
      const { usuario, password } = mockUsuarioAdministrativo('fiscal');
      pool.query.mockResolvedValueOnce([
        [{ id: 5, rfc: 'AAA010101AAA', folio: 'TK-000005', factura_nombre_guardado: null, orden_compra_id: null }],
      ]); // SELECT ticket
      pool.query.mockResolvedValueOnce([{ affectedRows: 1 }]); // UPDATE tickets

      const res = await request(app)
        .post('/api/admin/tickets/5/factura')
        .auth(usuario, password)
        .attach('factura', zipFacturaConTotal('16240.00'), 'factura.zip');

      expect(res.status).toBe(200);
      expect(res.body.monto_factura).toBe(16240);
      expect(res.body.monto_factura_origen).toBe('xml');

      const paramsUpdate = pool.query.mock.calls[3][1];
      expect(paramsUpdate).toContain(16240);
      expect(paramsUpdate).toContain('xml');
    });

    test('sin Total en el XML y sin monto manual, responde 400 FACTURA_MONTO_REQUERIDO', async () => {
      pool.query.mockResolvedValueOnce([[]]); // getConfiguracionGlobal (requiereFacturacionActiva, sin tenant, corre antes del auth)
      const { usuario, password } = mockUsuarioAdministrativo('fiscal');
      pool.query.mockResolvedValueOnce([
        [{ id: 6, rfc: 'AAA010101AAA', folio: 'TK-000006', factura_nombre_guardado: null, orden_compra_id: null }],
      ]); // SELECT ticket

      const res = await request(app)
        .post('/api/admin/tickets/6/factura')
        .auth(usuario, password)
        .attach('factura', zipFacturaSinTotal(), 'factura.zip');

      expect(res.status).toBe(400);
      expect(res.body.codigo).toBe('FACTURA_MONTO_REQUERIDO');
    });

    test('sin Total en el XML, con monto manual válido, factura con monto_factura_origen "manual"', async () => {
      pool.query.mockResolvedValueOnce([[]]); // getConfiguracionGlobal (requiereFacturacionActiva, sin tenant, corre antes del auth)
      const { usuario, password } = mockUsuarioAdministrativo('fiscal');
      pool.query.mockResolvedValueOnce([
        [{ id: 7, rfc: 'AAA010101AAA', folio: 'TK-000007', factura_nombre_guardado: null, orden_compra_id: null }],
      ]); // SELECT ticket
      pool.query.mockResolvedValueOnce([{ affectedRows: 1 }]); // UPDATE tickets

      const res = await request(app)
        .post('/api/admin/tickets/7/factura')
        .auth(usuario, password)
        .field('montoFacturaManual', '5000.75')
        .attach('factura', zipFacturaSinTotal(), 'factura.zip');

      expect(res.status).toBe(200);
      expect(res.body.monto_factura).toBe(5000.75);
      expect(res.body.monto_factura_origen).toBe('manual');

      const paramsUpdate = pool.query.mock.calls[3][1];
      expect(paramsUpdate).toContain(5000.75);
      expect(paramsUpdate).toContain('manual');
    });

    test('monto manual en cero o negativo, sin Total en el XML, responde 400 FACTURA_MONTO_REQUERIDO', async () => {
      pool.query.mockResolvedValueOnce([[]]); // getConfiguracionGlobal (requiereFacturacionActiva, sin tenant, corre antes del auth)
      const { usuario, password } = mockUsuarioAdministrativo('fiscal');
      pool.query.mockResolvedValueOnce([
        [{ id: 8, rfc: 'AAA010101AAA', folio: 'TK-000008', factura_nombre_guardado: null, orden_compra_id: null }],
      ]); // SELECT ticket

      const res = await request(app)
        .post('/api/admin/tickets/8/factura')
        .auth(usuario, password)
        .field('montoFacturaManual', '0')
        .attach('factura', zipFacturaSinTotal(), 'factura.zip');

      expect(res.status).toBe(400);
      expect(res.body.codigo).toBe('FACTURA_MONTO_REQUERIDO');
    });

    test('un monto manual capturado se IGNORA si el XML sí trae un Total real (no es "corregible")', async () => {
      pool.query.mockResolvedValueOnce([[]]); // getConfiguracionGlobal (requiereFacturacionActiva, sin tenant, corre antes del auth)
      const { usuario, password } = mockUsuarioAdministrativo('fiscal');
      pool.query.mockResolvedValueOnce([
        [{ id: 9, rfc: 'AAA010101AAA', folio: 'TK-000009', factura_nombre_guardado: null, orden_compra_id: null }],
      ]); // SELECT ticket
      pool.query.mockResolvedValueOnce([{ affectedRows: 1 }]); // UPDATE tickets

      const res = await request(app)
        .post('/api/admin/tickets/9/factura')
        .auth(usuario, password)
        .field('montoFacturaManual', '1.00')
        .attach('factura', zipFacturaConTotal('16240.00'), 'factura.zip');

      expect(res.status).toBe(200);
      expect(res.body.monto_factura).toBe(16240);
      expect(res.body.monto_factura_origen).toBe('xml');
    });
  });
});
