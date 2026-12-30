// CRM (punto en curso): ficha de contacto de clientes + métricas de
// cartera. GET /api/admin/crm/contactos — mismo patrón de mocking que
// notificacionesCliente.test.js/gatingFacturacion.test.js: X-Tenant-Slug +
// obtenerPoolControl simulan la resolución multi-tenant para probar el
// candado requiereFeature('crmHabilitado'); pool.query mockeado para la
// query agregada (usuarios + pedidos + ordenes_compra por email).

const request = require('supertest');

jest.mock('../../db', () => ({
  pool: { query: jest.fn(), getConnection: jest.fn() },
  ensureSchema: jest.fn(),
  obtenerPoolControl: jest.fn(),
  obtenerPoolTenant: jest.fn(() => ({ query: jest.fn(), getConnection: jest.fn() })),
  ejecutarComoTenant: jest.fn((tenantPool, fn) => fn()),
  cerrarTodosLosPoolsTenant: jest.fn(),
}));

jest.mock('nodemailer', () => ({
  createTransport: jest.fn(() => ({ sendMail: jest.fn().mockResolvedValue({}) })),
}));

const { pool, obtenerPoolControl } = require('../../db');
const { hashPassword } = require('../../utils/authUsuario');
const { invalidarCacheTenant } = require('../../utils/tenantContext');
const app = require('../../server');

// Fecha relativa a "hoy" (no un string fijo) para que el umbral real de
// diasInactividad > 30 de calcularSegmentoContactoCrm() no se vuelva
// obsoleto con el paso del calendario (bug real detectado 2026-12-28:
// un fixture fijo en 2026-11-21 pasaba de 'recurrente' a 'en_riesgo' en
// cuanto "hoy" avanzó más de 30 días desde esa fecha).
function hace(dias) {
  const d = new Date(Date.now() - dias * 24 * 60 * 60 * 1000);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function tenantFila(extra = {}) {
  return {
    id: 1,
    slug: 'norte',
    nombre_empresa: 'Norte S.A.',
    estado: 'activo',
    db_host: 'mysql',
    db_name: 'tenant_norte',
    db_user: 'app',
    marca: null,
    marca_logo_url: null,
    tema_json: null,
    grupo_sucursal_id: null,
    contacto_email: null,
    marca_lookfeel_habilitado: 1,
    max_usuarios: null,
    crm_habilitado: 1,
    ...extra,
  };
}

function mockUsuarioAdministrativo(perfil, { usuario = 'admin1', password = 'ClaveAdmin1' } = {}) {
  pool.query.mockResolvedValueOnce([[{ rfc: usuario, password_hash: hashPassword(password), perfil }]]);
  return { usuario, password };
}

describe('CRM: GET /api/admin/crm/contactos', () => {
  let poolControl;

  beforeEach(() => {
    poolControl = { query: jest.fn() };
    obtenerPoolControl.mockReturnValue(poolControl);
  });

  afterEach(() => {
    jest.clearAllMocks();
    pool.query.mockReset();
    invalidarCacheTenant();
  });

  test('sin credenciales responde 401', async () => {
    const res = await request(app).get('/api/admin/crm/contactos');
    expect(res.status).toBe(401);
  });

  test('perfil "fiscal" no tiene acceso (403) — mismo gate que ordenes/pedidos', async () => {
    const { usuario, password } = mockUsuarioAdministrativo('fiscal');
    const res = await request(app).get('/api/admin/crm/contactos').auth(usuario, password);
    expect(res.status).toBe(403);
  });

  test('tenant con crm_habilitado=0: responde 404 (nunca 403, anti-enumeración)', async () => {
    poolControl.query.mockResolvedValueOnce([[tenantFila({ crm_habilitado: 0 })]]);
    const { usuario, password } = mockUsuarioAdministrativo('administrador');
    const res = await request(app)
      .get('/api/admin/crm/contactos')
      .set('X-Tenant-Slug', 'norte')
      .auth(usuario, password);
    expect(res.status).toBe(404);
  });

  test('perfil "ventas" con crm_habilitado=1: 200', async () => {
    poolControl.query.mockResolvedValueOnce([[tenantFila()]]);
    const { usuario, password } = mockUsuarioAdministrativo('ventas');
    pool.query.mockResolvedValueOnce([[]]);
    const res = await request(app)
      .get('/api/admin/crm/contactos')
      .set('X-Tenant-Slug', 'norte')
      .auth(usuario, password);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ contactos: [] });
  });

  test('mapea segmento/identificador/nombre correctamente para 3 casos reales', async () => {
    poolControl.query.mockResolvedValueOnce([[tenantFila()]]);
    const { usuario, password } = mockUsuarioAdministrativo('administrador');
    pool.query.mockResolvedValueOnce([
      [
        // Cliente recurrente, RFC real — identificador debe viajar.
        {
          id: 1, rfc: 'GOMJ800101ABC', nombre: 'Gómez Mayorista', email: 'gomez@example.com',
          telefono: '3312345678', creado_en: '2025-01-10 09:00:00', activo: 1,
          total_pedidos: 6, ultima_actividad_pedido: hace(5),
          total_ventas: 5, valor_total: '12500.00', ultima_venta: hace(4),
        },
        // Cliente nunca ha comprado nada — segmento 'nuevo', sin RFC real
        // (SINFISCAL-*) — identificador debe salir null, nombre cae a email.
        {
          id: 2, rfc: 'SINFISCAL-ABCDEF1234567890', nombre: null, email: 'nuevo@example.com',
          telefono: '3300000000', creado_en: '2026-11-01 09:00:00', activo: 1,
          total_pedidos: 0, ultima_actividad_pedido: null,
          total_ventas: 0, valor_total: '0.00', ultima_venta: null,
        },
        // Cuenta suspendida — segmento 'inactivo' pase lo que pase con sus operaciones.
        {
          id: 3, rfc: 'SINFISCAL-ZZZZZZ0000000000', nombre: 'Ex Cliente', email: 'ex@example.com',
          telefono: '3399999999', creado_en: '2024-01-01 09:00:00', activo: 0,
          total_pedidos: 3, ultima_actividad_pedido: '2024-02-01 09:00:00',
          total_ventas: 2, valor_total: '800.00', ultima_venta: '2024-02-02 09:00:00',
        },
      ],
    ]);

    const res = await request(app)
      .get('/api/admin/crm/contactos')
      .set('X-Tenant-Slug', 'norte')
      .auth(usuario, password);

    expect(res.status).toBe(200);
    expect(res.body.contactos).toHaveLength(3);

    const [recurrente, nuevo, inactivo] = res.body.contactos;
    expect(recurrente).toMatchObject({
      id: 1, identificador: 'GOMJ800101ABC', nombre: 'Gómez Mayorista',
      totalPedidos: 6, totalVentas: 5, valorTotal: 12500, segmento: 'recurrente',
    });
    expect(nuevo).toMatchObject({
      id: 2, identificador: null, nombre: 'nuevo@example.com',
      totalPedidos: 0, totalVentas: 0, valorTotal: 0, segmento: 'nuevo',
    });
    expect(inactivo).toMatchObject({
      id: 3, identificador: null, activo: false, segmento: 'inactivo',
    });
  });

  // Punto en curso: antes TODO contacto de este listado tenía cuenta de
  // portal (la fuente era solo `usuarios`) — ahora backend/utils/
  // contactosConocidos.js también trae contactos capturados nada más al
  // pagar, sin cuenta (`portal: 0`, `id` = su `contact_key`, nunca un id
  // numérico de `usuarios`). `portal` debe viajar tal cual al frontend —
  // es lo que habilita el botón "Invitar" del lado del CRM.
  test('contacto capturado sin cuenta de portal: portal=false, identificador null aunque no sea SINFISCAL', async () => {
    poolControl.query.mockResolvedValueOnce([[tenantFila()]]);
    const { usuario, password } = mockUsuarioAdministrativo('administrador');
    pool.query.mockResolvedValueOnce([
      [
        {
          id: 'n:mario reyes', rfc: null, nombre: 'Mario Reyes', email: null,
          telefono: null, creado_en: '2026-12-12 10:00:00', activo: 1, portal: 0,
          total_pedidos: 0, ultima_actividad_pedido: null,
          total_ventas: 1, valor_total: '450.00', ultima_venta: '2026-12-12 10:00:00',
        },
      ],
    ]);

    const res = await request(app)
      .get('/api/admin/crm/contactos')
      .set('X-Tenant-Slug', 'norte')
      .auth(usuario, password);

    expect(res.status).toBe(200);
    expect(res.body.contactos).toHaveLength(1);
    expect(res.body.contactos[0]).toMatchObject({
      id: 'n:mario reyes', portal: false, identificador: null, nombre: 'Mario Reyes', totalVentas: 1,
    });
  });
});

// Punto en curso (Opción D): alta directa de cliente desde CRM, sin
// venta/cotización ni portal. Nunca pide RFC — por eso ningún caso de
// abajo lo manda ni lo espera en la respuesta. Idempotente por correo:
// si ya es un cliente con portal, o ya está en clientes_directorio,
// regresa ESE contacto en vez de duplicar (los 2 casos de "ya existía"
// de abajo prueban justo eso).
describe('CRM: POST /api/admin/crm/contactos (alta directa, Opción D)', () => {
  let poolControl;

  beforeEach(() => {
    poolControl = { query: jest.fn() };
    obtenerPoolControl.mockReturnValue(poolControl);
  });

  afterEach(() => {
    jest.clearAllMocks();
    pool.query.mockReset();
    invalidarCacheTenant();
  });

  test('sin credenciales responde 401', async () => {
    const res = await request(app).post('/api/admin/crm/contactos').send({ nombre: 'X' });
    expect(res.status).toBe(401);
  });

  test('perfil "fiscal" no tiene acceso (403)', async () => {
    const { usuario, password } = mockUsuarioAdministrativo('fiscal');
    const res = await request(app).post('/api/admin/crm/contactos').auth(usuario, password).send({ nombre: 'X' });
    expect(res.status).toBe(403);
  });

  test('tenant con crm_habilitado=0: responde 404 (nunca 403)', async () => {
    poolControl.query.mockResolvedValueOnce([[tenantFila({ crm_habilitado: 0 })]]);
    const { usuario, password } = mockUsuarioAdministrativo('administrador');
    const res = await request(app)
      .post('/api/admin/crm/contactos')
      .set('X-Tenant-Slug', 'norte')
      .auth(usuario, password)
      .send({ nombre: 'X' });
    expect(res.status).toBe(404);
  });

  test('sin nombre: 400, campo específico', async () => {
    poolControl.query.mockResolvedValueOnce([[tenantFila()]]);
    const { usuario, password } = mockUsuarioAdministrativo('administrador');
    const res = await request(app)
      .post('/api/admin/crm/contactos')
      .set('X-Tenant-Slug', 'norte')
      .auth(usuario, password)
      .send({ nombre: '   ' });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/nombre/i);
  });

  test('correo con formato inválido: 400', async () => {
    poolControl.query.mockResolvedValueOnce([[tenantFila()]]);
    const { usuario, password } = mockUsuarioAdministrativo('administrador');
    const res = await request(app)
      .post('/api/admin/crm/contactos')
      .set('X-Tenant-Slug', 'norte')
      .auth(usuario, password)
      .send({ nombre: 'Laura Jiménez', email: 'no-es-correo' });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/correo/i);
  });

  test('alta nueva sin correo (solo nombre): 201, id sintético d:<id>, portal=false', async () => {
    poolControl.query.mockResolvedValueOnce([[tenantFila()]]);
    const { usuario, password } = mockUsuarioAdministrativo('administrador');
    pool.query.mockResolvedValueOnce([{ insertId: 42 }]); // INSERT clientes_directorio
    const res = await request(app)
      .post('/api/admin/crm/contactos')
      .set('X-Tenant-Slug', 'norte')
      .auth(usuario, password)
      .send({ nombre: 'Laura Jiménez' });
    expect(res.status).toBe(201);
    expect(res.body.yaExistia).toBe(false);
    expect(res.body.contacto).toMatchObject({
      id: 'd:42', nombre: 'Laura Jiménez', email: null, portal: false, identificador: null, segmento: 'nuevo',
    });
  });

  test('alta nueva con correo nunca antes visto: 201, id = correo en minúsculas', async () => {
    poolControl.query.mockResolvedValueOnce([[tenantFila()]]);
    const { usuario, password } = mockUsuarioAdministrativo('administrador');
    pool.query.mockResolvedValueOnce([[]]); // SELECT usuarios — nadie
    pool.query.mockResolvedValueOnce([[]]); // SELECT clientes_directorio — nadie
    pool.query.mockResolvedValueOnce([{ insertId: 7 }]); // INSERT
    const res = await request(app)
      .post('/api/admin/crm/contactos')
      .set('X-Tenant-Slug', 'norte')
      .auth(usuario, password)
      .send({ nombre: 'Mario Ruiz', email: 'Mario@Ejemplo.com', telefono: '3312345678' });
    expect(res.status).toBe(201);
    expect(res.body.contacto).toMatchObject({ id: 'mario@ejemplo.com', nombre: 'Mario Ruiz', portal: false });
  });

  test('correo ya es un cliente con portal: 200, regresa el existente, sin INSERT', async () => {
    poolControl.query.mockResolvedValueOnce([[tenantFila()]]);
    const { usuario, password } = mockUsuarioAdministrativo('administrador');
    pool.query.mockResolvedValueOnce([
      [{ id: 9, nombre: 'Ya Registrado', email: 'ya@ejemplo.com', telefono: '3300000000' }],
    ]); // SELECT usuarios — sí existe
    const res = await request(app)
      .post('/api/admin/crm/contactos')
      .set('X-Tenant-Slug', 'norte')
      .auth(usuario, password)
      .send({ nombre: 'Lo que sea', email: 'ya@ejemplo.com' });
    expect(res.status).toBe(200);
    expect(res.body.yaExistia).toBe(true);
    expect(res.body.contacto).toMatchObject({ id: 'ya@ejemplo.com', nombre: 'Ya Registrado', portal: true });
    expect(pool.query).toHaveBeenCalledTimes(2); // auth + SELECT usuarios, nunca llega al INSERT
  });

  test('correo ya existe en clientes_directorio: 200, regresa el existente, sin duplicar', async () => {
    poolControl.query.mockResolvedValueOnce([[tenantFila()]]);
    const { usuario, password } = mockUsuarioAdministrativo('administrador');
    pool.query.mockResolvedValueOnce([[]]); // SELECT usuarios — nadie
    pool.query.mockResolvedValueOnce([
      [{ id: 3, nombre: 'Ya en directorio', email: 'yaenel@ejemplo.com', telefono: null, creado_en: '2026-12-01 10:00:00' }],
    ]); // SELECT clientes_directorio — sí existe
    const res = await request(app)
      .post('/api/admin/crm/contactos')
      .set('X-Tenant-Slug', 'norte')
      .auth(usuario, password)
      .send({ nombre: 'Lo que sea', email: 'yaenel@ejemplo.com' });
    expect(res.status).toBe(200);
    expect(res.body.yaExistia).toBe(true);
    expect(res.body.contacto).toMatchObject({ id: 'yaenel@ejemplo.com', nombre: 'Ya en directorio', portal: false });
    expect(pool.query).toHaveBeenCalledTimes(3); // auth + SELECT usuarios + SELECT directorio, nunca llega al INSERT
  });

  test('la respuesta nunca incluye un campo RFC pedido ni expuesto', async () => {
    poolControl.query.mockResolvedValueOnce([[tenantFila()]]);
    const { usuario, password } = mockUsuarioAdministrativo('administrador');
    pool.query.mockResolvedValueOnce([{ insertId: 1 }]);
    const res = await request(app)
      .post('/api/admin/crm/contactos')
      .set('X-Tenant-Slug', 'norte')
      .auth(usuario, password)
      .send({ nombre: 'Sin Rfc' });
    expect(res.status).toBe(201);
    expect(res.body.contacto.identificador).toBeNull();
  });
});
