// Giro "Venta de materias primas" (Arquitectura A, punto en curso): capa
// HTTP de las 3 funcionalidades nuevas para llegar al 100% de
// compatibilidad — precios por volumen (CRUD simple ligado a un
// producto), líneas extra de Pedidos (CRUD simple ligado a un pedido) y
// cantidad mínima de pedido (validación en POST /pedidos). Lotes/FEFO
// (la pieza más grande, dentro de registrarMovimiento()) ya tiene su
// propia suite exhaustiva en test/unit/inventario.test.js — aquí solo se
// prueba la CAPA HTTP de ese endpoint de solo lectura (GET lotes).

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

jest.mock('../../utils/inventarioConfig', () => {
  const actual = jest.requireActual('../../utils/inventarioConfig');
  return { ...actual, inventarioActivo: jest.fn() };
});

const { pool, obtenerPoolControl } = require('../../db');
const { hashPassword } = require('../../utils/authUsuario');
const { inventarioActivo } = require('../../utils/inventarioConfig');
const app = require('../../server');

function mockUsuarioAdministrativo(perfil, { usuario = 'admin1', password = 'ClaveAdmin1' } = {}) {
  pool.query.mockResolvedValueOnce([[{ rfc: usuario, password_hash: hashPassword(password), perfil }]]);
  return { usuario, password };
}

function tenantFila(extra = {}) {
  return {
    id: 1,
    slug: 'materiaprima-test',
    nombre_empresa: 'Materia Prima Test',
    estado: 'activo',
    db_host: 'mysql',
    db_name: 'tenant_materiaprima_test',
    db_user: 'app',
    marca: null,
    marca_logo_url: null,
    tema_json: null,
    grupo_sucursal_id: null,
    contacto_email: null,
    marca_lookfeel_habilitado: 1,
    max_usuarios: null,
    modo_venta: 'materiaprima',
    inventarios_habilitado: 1,
    ventas_habilitado: 1,
    pedidos_habilitado: 1,
    ...extra,
  };
}

describe('Materias primas: precios por volumen + líneas extra de Pedidos + cantidad mínima', () => {
  beforeEach(() => {
    inventarioActivo.mockResolvedValue(true);
  });

  afterEach(() => {
    pool.query.mockReset();
    obtenerPoolControl.mockReset();
  });

  describe('GET /api/admin/inventarios/productos/:id/lotes', () => {
    test('sin credenciales responde 401', async () => {
      const res = await request(app).get('/api/admin/inventarios/productos/1/lotes');
      expect(res.status).toBe(401);
    });

    test('tenant con inventariosHabilitado=0: responde 404 (nunca 403, anti-enumeración)', async () => {
      obtenerPoolControl.mockReturnValue({ query: jest.fn().mockResolvedValue([[tenantFila({ inventarios_habilitado: 0 })]]) });
      const { usuario, password } = mockUsuarioAdministrativo('administrador');

      const res = await request(app)
        .get('/api/admin/inventarios/productos/1/lotes')
        .set('X-Tenant-Slug', 'materiaprima-test')
        .auth(usuario, password);

      expect(res.status).toBe(404);
    });

    test('id de producto inválido responde 400', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('administrador');
      const res = await request(app).get('/api/admin/inventarios/productos/abc/lotes').auth(usuario, password);
      expect(res.status).toBe(400);
    });

    test('perfil "ventas" sí puede consultar — devuelve solo lotes activos (archivado_giro_en IS NULL en el SQL), ordenados por caducidad', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('ventas');
      pool.query.mockResolvedValueOnce([
        [
          { id: 1, numero_lote: 'L-001', cantidad_disponible: '30.000', fecha_caducidad: '2027-01-15', proveedor_lote: 'Molinos SA' },
          { id: 2, numero_lote: 'L-002', cantidad_disponible: '70.000', fecha_caducidad: '2027-06-30', proveedor_lote: null },
        ],
      ]);

      const res = await request(app).get('/api/admin/inventarios/productos/9/lotes').auth(usuario, password);

      expect(res.status).toBe(200);
      expect(res.body.lotes).toHaveLength(2);
      expect(res.body.lotes[0].cantidad_disponible).toBe(30);
      const [sql, params] = pool.query.mock.calls[1];
      expect(sql).toMatch(/archivado_giro_en IS NULL/);
      expect(sql).toMatch(/ORDER BY \(fecha_caducidad IS NULL\) ASC, fecha_caducidad ASC/);
      expect(params).toEqual([9]);
    });
  });

  describe('Precios por volumen: GET/POST/DELETE', () => {
    test('GET perfil "fiscal" no tiene acceso (403)', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('fiscal');
      const res = await request(app).get('/api/admin/inventarios/productos/9/precios-volumen').auth(usuario, password);
      expect(res.status).toBe(403);
    });

    test('GET devuelve los escalones ordenados por cantidad mínima', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('ventas');
      pool.query.mockResolvedValueOnce([
        [
          { id: 1, cantidad_minima: '50.000', precio_unitario: '22.00' },
          { id: 2, cantidad_minima: '100.000', precio_unitario: '19.00' },
        ],
      ]);

      const res = await request(app).get('/api/admin/inventarios/productos/9/precios-volumen').auth(usuario, password);

      expect(res.status).toBe(200);
      expect(res.body.precios_volumen).toEqual([
        { id: 1, cantidad_minima: 50, precio_unitario: 22 },
        { id: 2, cantidad_minima: 100, precio_unitario: 19 },
      ]);
      const [sql] = pool.query.mock.calls[1];
      expect(sql).toMatch(/ORDER BY cantidad_minima ASC/);
    });

    test('POST perfil "ventas" no autorizado (solo administrador/inventario pueden dar de alta)', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('ventas');
      const res = await request(app)
        .post('/api/admin/inventarios/productos/9/precios-volumen')
        .auth(usuario, password)
        .send({ cantidad_minima: 50, precio_unitario: 22 });
      expect(res.status).toBe(403);
    });

    test('POST producto inexistente responde 404', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('inventario');
      pool.query.mockResolvedValueOnce([[]]); // SELECT productos -> no existe
      const res = await request(app)
        .post('/api/admin/inventarios/productos/999/precios-volumen')
        .auth(usuario, password)
        .send({ cantidad_minima: 50, precio_unitario: 22 });
      expect(res.status).toBe(404);
    });

    test('POST cantidad mínima cero o negativa responde 400', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('inventario');
      pool.query.mockResolvedValueOnce([[{ id: 9 }]]);
      const res = await request(app)
        .post('/api/admin/inventarios/productos/9/precios-volumen')
        .auth(usuario, password)
        .send({ cantidad_minima: 0, precio_unitario: 22 });
      expect(res.status).toBe(400);
    });

    test('POST precio unitario negativo responde 400', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('inventario');
      pool.query.mockResolvedValueOnce([[{ id: 9 }]]);
      const res = await request(app)
        .post('/api/admin/inventarios/productos/9/precios-volumen')
        .auth(usuario, password)
        .send({ cantidad_minima: 50, precio_unitario: -1 });
      expect(res.status).toBe(400);
    });

    test('POST válido: 201 + INSERT parametrizado', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('administrador');
      pool.query.mockResolvedValueOnce([[{ id: 9 }]]);
      pool.query.mockResolvedValueOnce([{ insertId: 42 }]);

      const res = await request(app)
        .post('/api/admin/inventarios/productos/9/precios-volumen')
        .auth(usuario, password)
        .send({ cantidad_minima: 50, precio_unitario: 22 });

      expect(res.status).toBe(201);
      expect(res.body.id).toBe(42);
      const [sql, params] = pool.query.mock.calls[2];
      expect(sql).toMatch(/INSERT INTO precios_volumen/);
      expect(params).toEqual([9, 50, 22, expect.any(Date)]);
    });

    test('DELETE no encuentra el escalón para ESE producto: 404, nunca adivina', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('inventario');
      pool.query.mockResolvedValueOnce([{ affectedRows: 0 }]);
      const res = await request(app).delete('/api/admin/inventarios/productos/9/precios-volumen/999').auth(usuario, password);
      expect(res.status).toBe(404);
      const [sql, params] = pool.query.mock.calls[1];
      expect(sql).toMatch(/DELETE FROM precios_volumen WHERE id = \? AND producto_id = \?/);
      expect(params).toEqual([999, 9]);
    });

    test('DELETE correcto: 200', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('inventario');
      pool.query.mockResolvedValueOnce([{ affectedRows: 1 }]);
      const res = await request(app).delete('/api/admin/inventarios/productos/9/precios-volumen/1').auth(usuario, password);
      expect(res.status).toBe(200);
      expect(res.body.ok).toBe(true);
    });
  });

  describe('Pedidos: líneas extra (pedido_productos) GET/POST/DELETE', () => {
    test('GET sin credenciales responde 401', async () => {
      const res = await request(app).get('/api/admin/pedidos/1/productos');
      expect(res.status).toBe(401);
    });

    test('GET devuelve las líneas con el nombre del producto cuando aplica', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('ventas');
      pool.query.mockResolvedValueOnce([
        [
          { id: 1, producto_id: null, descripcion: '10 L aceite de girasol', cantidad: '10.000', producto_nombre: null },
          { id: 2, producto_id: 9, descripcion: 'Harina', cantidad: '20.000', producto_nombre: 'Harina de trigo' },
        ],
      ]);

      const res = await request(app).get('/api/admin/pedidos/5/productos').auth(usuario, password);

      expect(res.status).toBe(200);
      expect(res.body.productos).toHaveLength(2);
      expect(res.body.productos[1].producto_nombre).toBe('Harina de trigo');
      const [sql, params] = pool.query.mock.calls[1];
      expect(sql).toMatch(/LEFT JOIN productos p ON p\.id = pp\.producto_id/);
      expect(params).toEqual([5]);
    });

    test('POST pedido no encontrado responde 404', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('ventas');
      pool.query.mockResolvedValueOnce([[]]); // SELECT estado -> no existe
      const res = await request(app)
        .post('/api/admin/pedidos/999/productos')
        .auth(usuario, password)
        .send({ descripcion: '10 L aceite', cantidad: 10 });
      expect(res.status).toBe(404);
    });

    test('POST pedido ya cerrado (entregado/cancelado) responde 409', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('ventas');
      pool.query.mockResolvedValueOnce([[{ estado: 'entregado' }]]);
      const res = await request(app)
        .post('/api/admin/pedidos/5/productos')
        .auth(usuario, password)
        .send({ descripcion: '10 L aceite', cantidad: 10 });
      expect(res.status).toBe(409);
    });

    test('POST sin descripción responde 400', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('ventas');
      pool.query.mockResolvedValueOnce([[{ estado: 'pedido' }]]);
      const res = await request(app)
        .post('/api/admin/pedidos/5/productos')
        .auth(usuario, password)
        .send({ cantidad: 10 });
      expect(res.status).toBe(400);
    });

    test('POST cantidad inválida responde 400', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('ventas');
      pool.query.mockResolvedValueOnce([[{ estado: 'pedido' }]]);
      const res = await request(app)
        .post('/api/admin/pedidos/5/productos')
        .auth(usuario, password)
        .send({ descripcion: '10 L aceite', cantidad: 0 });
      expect(res.status).toBe(400);
    });

    test('POST con producto_id inexistente responde 400', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('ventas');
      pool.query.mockResolvedValueOnce([[{ estado: 'pedido' }]]);
      pool.query.mockResolvedValueOnce([[]]); // obtenerProductoPorId -> no existe
      const res = await request(app)
        .post('/api/admin/pedidos/5/productos')
        .auth(usuario, password)
        .send({ descripcion: 'Harina', cantidad: 10, producto_id: 999 });
      expect(res.status).toBe(400);
    });

    test('POST válido sin producto (línea libre): 201 + INSERT con producto_id NULL', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('ventas');
      pool.query.mockResolvedValueOnce([[{ estado: 'pedido' }]]);
      pool.query.mockResolvedValueOnce([{ insertId: 7 }]);

      const res = await request(app)
        .post('/api/admin/pedidos/5/productos')
        .auth(usuario, password)
        .send({ descripcion: '10 L aceite de girasol', cantidad: 10 });

      expect(res.status).toBe(201);
      expect(res.body.id).toBe(7);
      const [sql, params] = pool.query.mock.calls[2];
      expect(sql).toMatch(/INSERT INTO pedido_productos/);
      expect(params).toEqual([5, null, '10 L aceite de girasol', 10, expect.any(Date)]);
    });

    test('DELETE no encuentra la línea para ESE pedido: 404', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('ventas');
      pool.query.mockResolvedValueOnce([{ affectedRows: 0 }]);
      const res = await request(app).delete('/api/admin/pedidos/5/productos/999').auth(usuario, password);
      expect(res.status).toBe(404);
      const [sql, params] = pool.query.mock.calls[1];
      expect(sql).toMatch(/DELETE FROM pedido_productos WHERE id = \? AND pedido_id = \?/);
      expect(params).toEqual([999, 5]);
    });

    test('DELETE correcto: 200', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('ventas');
      pool.query.mockResolvedValueOnce([{ affectedRows: 1 }]);
      const res = await request(app).delete('/api/admin/pedidos/5/productos/1').auth(usuario, password);
      expect(res.status).toBe(200);
    });
  });

  describe('Cantidad mínima de pedido: validación en POST /api/admin/pedidos', () => {
    test('producto con cantidad_minima_pedido y producto_cantidad por debajo del mínimo responde 400', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('ventas');
      pool.query.mockResolvedValueOnce([[{ id: 9, tipo: 'producto', cantidad_minima_pedido: '10.000' }]]); // obtenerProductoPorId

      const res = await request(app)
        .post('/api/admin/pedidos')
        .auth(usuario, password)
        .send({ concepto: '1 x Harina', cantidad: 250, producto_id: 9, producto_cantidad: 5 });

      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/cantidad mínima de pedido/);
    });

    test('producto con cantidad_minima_pedido y producto_cantidad igual o por encima del mínimo: pasa', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('ventas');
      pool.query.mockResolvedValueOnce([[{ id: 9, tipo: 'producto', cantidad_minima_pedido: '10.000' }]]);
      pool.query.mockResolvedValueOnce([{ insertId: 1 }]);
      pool.query.mockResolvedValueOnce([{ affectedRows: 1 }]);
      pool.query.mockResolvedValueOnce([{ insertId: 1 }]); // registrarHistorialPedido

      const res = await request(app)
        .post('/api/admin/pedidos')
        .auth(usuario, password)
        .send({ concepto: '1 x Harina', cantidad: 250, producto_id: 9, producto_cantidad: 10 });

      expect(res.status).toBe(201);
    });

    test('producto sin cantidad_minima_pedido (NULL, el default): nunca bloquea, comportamiento de siempre', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('ventas');
      pool.query.mockResolvedValueOnce([[{ id: 9, tipo: 'producto', cantidad_minima_pedido: null }]]);
      pool.query.mockResolvedValueOnce([{ insertId: 1 }]);
      pool.query.mockResolvedValueOnce([{ affectedRows: 1 }]);
      pool.query.mockResolvedValueOnce([{ insertId: 1 }]);

      const res = await request(app)
        .post('/api/admin/pedidos')
        .auth(usuario, password)
        .send({ concepto: '1 x Harina', cantidad: 250, producto_id: 9, producto_cantidad: 1 });

      expect(res.status).toBe(201);
    });
  });
});
