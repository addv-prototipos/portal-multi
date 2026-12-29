// GET /api/admin/correos-registrados — fuente del buscador de "Cliente ya
// registrado" en Ventas/Pedidos (frontend/admin.js: cargarCorreosRegistrados
// + clientesOrdenFiltrados/clientesPedidoFiltrados). Punto en curso: ya NO
// solo clientes con cuenta de portal — también contactos capturados nada
// más al pagar, sin cuenta (ver backend/utils/contactosConocidos.js). Mismo
// patrón de mocking que crm.test.js (sin candado de crmHabilitado: esta
// ruta debe seguir funcionando aunque el tenant no tenga CRM activo).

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

const { pool } = require('../../db');
const { hashPassword } = require('../../utils/authUsuario');
const app = require('../../server');

function mockUsuarioAdministrativo(perfil, { usuario = 'admin1', password = 'ClaveAdmin1' } = {}) {
  pool.query.mockResolvedValueOnce([[{ rfc: usuario, password_hash: hashPassword(password), perfil }]]);
  return { usuario, password };
}

describe('GET /api/admin/correos-registrados', () => {
  afterEach(() => {
    jest.clearAllMocks();
    pool.query.mockReset();
  });

  test('sin credenciales responde 401', async () => {
    const res = await request(app).get('/api/admin/correos-registrados');
    expect(res.status).toBe(401);
  });

  test('perfil "fiscal" no tiene acceso (403)', async () => {
    const { usuario, password } = mockUsuarioAdministrativo('fiscal');
    const res = await request(app).get('/api/admin/correos-registrados').auth(usuario, password);
    expect(res.status).toBe(403);
  });

  test('mezcla cliente con portal (CSF validada) y contacto capturado sin cuenta', async () => {
    const { usuario, password } = mockUsuarioAdministrativo('administrador');
    pool.query.mockResolvedValueOnce([
      [
        {
          id: 'gomez@example.com', rfc_cuenta: 'GOMJ800101ABC', nombre: 'Gómez Mayorista',
          email: 'gomez@example.com', telefono: '3312345678', portal: 1,
          rfc: 'GOMJ800101ABC', regimen_fiscal: '612 - Personas Físicas con Actividades Empresariales',
          nombre_mostrar: 'Gómez Mayorista',
        },
        {
          id: 'n:mario reyes', rfc_cuenta: null, nombre: 'Mario Reyes',
          email: null, telefono: '5522109981', portal: 0,
          rfc: null, regimen_fiscal: null, nombre_mostrar: 'Mario Reyes',
        },
      ],
    ]);

    const res = await request(app).get('/api/admin/correos-registrados').auth(usuario, password);

    expect(res.status).toBe(200);
    expect(res.body.correos).toHaveLength(2);
    expect(res.body.correos[0]).toMatchObject({
      id: 'gomez@example.com', email: 'gomez@example.com', rfc: 'GOMJ800101ABC', portal: true, nombre: 'Gómez Mayorista',
    });
    expect(res.body.correos[1]).toMatchObject({
      id: 'n:mario reyes', email: null, rfc: null, telefono: '5522109981', portal: false, nombre: 'Mario Reyes',
    });
  });
});
