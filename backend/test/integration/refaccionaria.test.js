// Giro "Refaccionaria" (Arquitectura A, punto en curso): capa HTTP de las
// 3 funcionalidades nuevas para llegar al 100% de compatibilidad —
// compatibilidad vehicular (CRUD simple ligado a un producto) y
// devolución/garantía (ligada a una venta, repone stock vía
// registrarMovimiento). El motor de inventario ya tiene su propia suite
// exhaustiva (test/unit/inventario.test.js) — aquí solo se prueba
// validación de entrada, status codes, gating por perfil/feature-flag y
// aislamiento por producto/venta, con el motor mockeado.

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

jest.mock('../../utils/inventario', () => {
  const actual = jest.requireActual('../../utils/inventario');
  return { ...actual, registrarMovimiento: jest.fn() };
});

jest.mock('../../utils/inventarioConfig', () => {
  const actual = jest.requireActual('../../utils/inventarioConfig');
  return { ...actual, inventarioActivo: jest.fn() };
});

const { pool, obtenerPoolControl } = require('../../db');
const { hashPassword } = require('../../utils/authUsuario');
const { registrarMovimiento } = require('../../utils/inventario');
const { inventarioActivo } = require('../../utils/inventarioConfig');
const app = require('../../server');

function mockUsuarioAdministrativo(perfil, { usuario = 'admin1', password = 'ClaveAdmin1' } = {}) {
  pool.query.mockResolvedValueOnce([[{ rfc: usuario, password_hash: hashPassword(password), perfil }]]);
  return { usuario, password };
}

function tenantFila(extra = {}) {
  return {
    id: 1,
    slug: 'refacciones-test',
    nombre_empresa: 'Refacciones Test',
    estado: 'activo',
    db_host: 'mysql',
    db_name: 'tenant_refacciones_test',
    db_user: 'app',
    marca: null,
    marca_logo_url: null,
    tema_json: null,
    grupo_sucursal_id: null,
    contacto_email: null,
    marca_lookfeel_habilitado: 1,
    max_usuarios: null,
    modo_venta: 'refaccionaria',
    inventarios_habilitado: 1,
    ventas_habilitado: 1,
    ...extra,
  };
}

// Mismo criterio que inventarios.test.js: "SELECT valor FROM configuracion"
// sirve tanto a inventario_activo como a inv_solo_servicios (mismo
// prefijo) — hay que distinguir por el parámetro para que
// "solo_servicios" no quede encendido por accidente al reusar
// mockPoolPorPatron.
function mockPoolConfigPorClave(mapaAdicional) {
  pool.query.mockImplementation(async (sql, params) => {
    const s = String(sql).trim();
    if (s.startsWith('SELECT valor FROM configuracion')) {
      if (params && params[0] === 'inv_solo_servicios') return [[]]; // default '0'
      return [[{ valor: '1' }]]; // inventario_activo
    }
    for (const [patron, valor] of mapaAdicional) {
      if (s.startsWith(patron)) return typeof valor === 'function' ? valor() : valor;
    }
    return [[]];
  });
}

describe('Refaccionaria: compatibilidad vehicular + devolución/garantía', () => {
  beforeEach(() => {
    inventarioActivo.mockResolvedValue(true);
  });

  afterEach(() => {
    pool.query.mockReset();
    registrarMovimiento.mockReset();
    obtenerPoolControl.mockReset();
  });

  describe('GET /api/admin/inventarios/productos/:id/compatibilidad', () => {
    test('sin credenciales responde 401', async () => {
      const res = await request(app).get('/api/admin/inventarios/productos/1/compatibilidad');
      expect(res.status).toBe(401);
    });

    test('tenant con inventariosHabilitado=0: responde 404 (nunca 403, anti-enumeración)', async () => {
      obtenerPoolControl.mockReturnValue({ query: jest.fn().mockResolvedValue([[tenantFila({ inventarios_habilitado: 0 })]]) });
      const { usuario, password } = mockUsuarioAdministrativo('administrador');

      const res = await request(app)
        .get('/api/admin/inventarios/productos/1/compatibilidad')
        .set('X-Tenant-Slug', 'refacciones-test')
        .auth(usuario, password);

      expect(res.status).toBe(404);
    });

    test('perfil "fiscal" no tiene acceso (403) — no está en la lista de perfiles permitidos', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('fiscal');

      const res = await request(app)
        .get('/api/admin/inventarios/productos/1/compatibilidad')
        .auth(usuario, password);

      expect(res.status).toBe(403);
    });

    test('id de producto inválido responde 400', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('administrador');

      const res = await request(app)
        .get('/api/admin/inventarios/productos/abc/compatibilidad')
        .auth(usuario, password);

      expect(res.status).toBe(400);
    });

    test('perfil "ventas" sí puede consultar — devuelve solo filas activas (archivado_giro_en IS NULL en el SQL)', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('ventas');
      pool.query.mockResolvedValueOnce([
        [{ id: 1, marca_vehiculo: 'Nissan', modelo: 'Sentra', anio_desde: 2015, anio_hasta: 2020, notas: null }],
      ]);

      const res = await request(app)
        .get('/api/admin/inventarios/productos/7/compatibilidad')
        .auth(usuario, password);

      expect(res.status).toBe(200);
      expect(res.body.compatibilidad).toHaveLength(1);
      expect(res.body.compatibilidad[0].marca_vehiculo).toBe('Nissan');
      const [sql, params] = pool.query.mock.calls[1];
      expect(sql).toMatch(/archivado_giro_en IS NULL/);
      expect(params).toEqual([7]);
    });
  });

  describe('POST /api/admin/inventarios/productos/:id/compatibilidad', () => {
    test('perfil "ventas" no autorizado (solo administrador/inventario pueden dar de alta)', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('ventas');

      const res = await request(app)
        .post('/api/admin/inventarios/productos/7/compatibilidad')
        .auth(usuario, password)
        .send({ marca_vehiculo: 'Nissan', modelo: 'Sentra' });

      expect(res.status).toBe(403);
    });

    test('producto inexistente (o eliminado) responde 404', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('inventario');
      pool.query.mockResolvedValueOnce([[]]); // SELECT productos -> no existe

      const res = await request(app)
        .post('/api/admin/inventarios/productos/999/compatibilidad')
        .auth(usuario, password)
        .send({ marca_vehiculo: 'Nissan', modelo: 'Sentra' });

      expect(res.status).toBe(404);
    });

    test('sin marca o modelo responde 400', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('inventario');
      pool.query.mockResolvedValueOnce([[{ id: 7 }]]); // SELECT productos -> existe

      const res = await request(app)
        .post('/api/admin/inventarios/productos/7/compatibilidad')
        .auth(usuario, password)
        .send({ marca_vehiculo: 'Nissan' });

      expect(res.status).toBe(400);
    });

    test('año "desde" mayor al año "hasta" responde 400', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('inventario');
      pool.query.mockResolvedValueOnce([[{ id: 7 }]]);

      const res = await request(app)
        .post('/api/admin/inventarios/productos/7/compatibilidad')
        .auth(usuario, password)
        .send({ marca_vehiculo: 'Nissan', modelo: 'Sentra', anio_desde: 2020, anio_hasta: 2015 });

      expect(res.status).toBe(400);
    });

    test('año no numérico responde 400', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('inventario');
      pool.query.mockResolvedValueOnce([[{ id: 7 }]]);

      const res = await request(app)
        .post('/api/admin/inventarios/productos/7/compatibilidad')
        .auth(usuario, password)
        .send({ marca_vehiculo: 'Nissan', modelo: 'Sentra', anio_desde: 'no-es-un-año' });

      expect(res.status).toBe(400);
    });

    test('alta correcta: 201 + INSERT parametrizado con los valores reales', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('administrador');
      pool.query.mockResolvedValueOnce([[{ id: 7 }]]); // SELECT productos
      pool.query.mockResolvedValueOnce([{ insertId: 55 }]); // INSERT

      const res = await request(app)
        .post('/api/admin/inventarios/productos/7/compatibilidad')
        .auth(usuario, password)
        .send({ marca_vehiculo: 'Nissan', modelo: 'Sentra', anio_desde: 2015, anio_hasta: 2020, notas: 'Solo versión Advance' });

      expect(res.status).toBe(201);
      expect(res.body.id).toBe(55);
      const [sql, params] = pool.query.mock.calls[2];
      expect(sql).toMatch(/INSERT INTO compatibilidad_vehiculo/);
      expect(params.slice(0, 5)).toEqual([7, 'Nissan', 'Sentra', 2015, 2020]);
    });
  });

  describe('DELETE /api/admin/inventarios/productos/:id/compatibilidad/:compatibilidadId', () => {
    test('no encuentra la fila para ESE producto (id cruzado): responde 404, nunca adivina', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('inventario');
      pool.query.mockResolvedValueOnce([{ affectedRows: 0 }]);

      const res = await request(app)
        .delete('/api/admin/inventarios/productos/7/compatibilidad/999')
        .auth(usuario, password);

      expect(res.status).toBe(404);
      const [sql, params] = pool.query.mock.calls[1];
      expect(sql).toMatch(/DELETE FROM compatibilidad_vehiculo WHERE id = \? AND producto_id = \?/);
      expect(params).toEqual([999, 7]);
    });

    test('borrado correcto: 200', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('inventario');
      pool.query.mockResolvedValueOnce([{ affectedRows: 1 }]);

      const res = await request(app)
        .delete('/api/admin/inventarios/productos/7/compatibilidad/10')
        .auth(usuario, password);

      expect(res.status).toBe(200);
      expect(res.body.ok).toBe(true);
    });
  });

  describe('POST /api/admin/ordenes-compra/:id/devolucion', () => {
    test('sin credenciales responde 401', async () => {
      const res = await request(app).post('/api/admin/ordenes-compra/1/devolucion').send({});
      expect(res.status).toBe(401);
    });

    test('venta no encontrada responde 404', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('ventas');
      pool.query.mockResolvedValueOnce([[]]); // SELECT ordenes_compra -> no existe

      const res = await request(app)
        .post('/api/admin/ordenes-compra/999/devolucion')
        .auth(usuario, password)
        .send({ cantidad: 1, motivo: 'Pieza defectuosa' });

      expect(res.status).toBe(404);
    });

    test('cantidad inválida (0 o negativa) responde 400', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('ventas');
      pool.query.mockResolvedValueOnce([[{ id: 1, numero_compra: 'V-001' }]]);

      const res = await request(app)
        .post('/api/admin/ordenes-compra/1/devolucion')
        .auth(usuario, password)
        .send({ cantidad: 0, motivo: 'Pieza defectuosa' });

      expect(res.status).toBe(400);
    });

    test('sin motivo responde 400', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('ventas');
      pool.query.mockResolvedValueOnce([[{ id: 1, numero_compra: 'V-001' }]]);

      const res = await request(app)
        .post('/api/admin/ordenes-compra/1/devolucion')
        .auth(usuario, password)
        .send({ cantidad: 1 });

      expect(res.status).toBe(400);
    });

    test('producto_id de un servicio (tipo != producto): 400, no aplica reponer stock', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('ventas');
      pool.query.mockResolvedValueOnce([[{ id: 1, numero_compra: 'V-001' }]]); // ordenes_compra
      pool.query.mockResolvedValueOnce([[]]); // SELECT productos WHERE tipo='producto' -> no matchea (es servicio)

      const res = await request(app)
        .post('/api/admin/ordenes-compra/1/devolucion')
        .auth(usuario, password)
        .send({ cantidad: 1, motivo: 'No aplica', producto_id: 42 });

      expect(res.status).toBe(400);
      expect(registrarMovimiento).not.toHaveBeenCalled();
    });

    test('registrarMovimiento rechaza (ej. stock insuficiente en negativo): 400, nunca inserta la devolución', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('ventas');
      pool.query.mockResolvedValueOnce([[{ id: 1, numero_compra: 'V-001' }]]);
      pool.query.mockResolvedValueOnce([[{ id: 42 }]]); // producto existe
      pool.query.mockResolvedValueOnce([[{ id: 3, codigo: 'PRINCIPAL' }]]); // obtenerAlmacenDefectoId
      registrarMovimiento.mockResolvedValueOnce({ error: true, mensaje: 'No se pudo reponer el inventario.' });

      const res = await request(app)
        .post('/api/admin/ordenes-compra/1/devolucion')
        .auth(usuario, password)
        .send({ cantidad: 2, motivo: 'Pieza defectuosa', producto_id: 42 });

      expect(res.status).toBe(400);
      const inserts = pool.query.mock.calls.filter(([sql]) => /INSERT INTO devoluciones/.test(sql));
      expect(inserts).toHaveLength(0);
    });

    test('devolución correcta CON producto: repone stock vía registrarMovimiento(tipo devolucion_cliente) y guarda folio', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('ventas');
      pool.query.mockResolvedValueOnce([[{ id: 1, numero_compra: 'V-001' }]]); // ordenes_compra
      pool.query.mockResolvedValueOnce([[{ id: 42 }]]); // producto existe
      pool.query.mockResolvedValueOnce([[{ id: 3, codigo: 'PRINCIPAL' }]]); // obtenerAlmacenDefectoId
      registrarMovimiento.mockResolvedValueOnce({ error: false });
      pool.query.mockResolvedValueOnce([{ insertId: 77 }]); // INSERT devoluciones
      pool.query.mockResolvedValueOnce([{ affectedRows: 1 }]); // UPDATE numero_devolucion

      const res = await request(app)
        .post('/api/admin/ordenes-compra/1/devolucion')
        .auth(usuario, password)
        .send({ cantidad: 2, motivo: 'Pieza defectuosa', resolucion: 'reembolso', monto_reembolso: 150.5, producto_id: 42 });

      expect(res.status).toBe(201);
      expect(res.body.ok).toBe(true);
      expect(res.body.numero_devolucion).toMatch(/^DEV-\d{6}$/);
      expect(registrarMovimiento).toHaveBeenCalledWith(
        expect.objectContaining({ productoId: 42, tipo: 'devolucion_cliente', cantidad: 2 })
      );
      const insertCall = pool.query.mock.calls.find(([sql]) => /INSERT INTO devoluciones/.test(sql));
      expect(insertCall[1]).toEqual(
        expect.arrayContaining([1, 42, 2, 'Pieza defectuosa', 'reembolso', 150.5])
      );
      const updateCall = pool.query.mock.calls.find(([sql]) => /UPDATE devoluciones SET numero_devolucion/.test(sql));
      expect(updateCall[1][1]).toBe(77);
    });

    test('devolución correcta SIN producto (solo registro para reporte): no llama registrarMovimiento, producto_id guardado NULL', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('administrador');
      pool.query.mockResolvedValueOnce([[{ id: 1, numero_compra: 'V-001' }]]);
      pool.query.mockResolvedValueOnce([{ insertId: 78 }]); // INSERT devoluciones
      pool.query.mockResolvedValueOnce([{ affectedRows: 1 }]); // UPDATE numero_devolucion

      const res = await request(app)
        .post('/api/admin/ordenes-compra/1/devolucion')
        .auth(usuario, password)
        .send({ cantidad: 1, motivo: 'Cliente ya no lo quiere', resolucion: 'cambio' });

      expect(res.status).toBe(201);
      expect(registrarMovimiento).not.toHaveBeenCalled();
      const insertCall = pool.query.mock.calls.find(([sql]) => /INSERT INTO devoluciones/.test(sql));
      expect(insertCall[1][2]).toBeNull(); // producto_id
    });

    test('resolución desconocida cae a "reembolso" por default', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('administrador');
      pool.query.mockResolvedValueOnce([[{ id: 1, numero_compra: 'V-001' }]]);
      pool.query.mockResolvedValueOnce([{ insertId: 79 }]);
      pool.query.mockResolvedValueOnce([{ affectedRows: 1 }]);

      const res = await request(app)
        .post('/api/admin/ordenes-compra/1/devolucion')
        .auth(usuario, password)
        .send({ cantidad: 1, motivo: 'Motivo cualquiera', resolucion: 'algo-inventado' });

      expect(res.status).toBe(201);
      const insertCall = pool.query.mock.calls.find(([sql]) => /INSERT INTO devoluciones/.test(sql));
      expect(insertCall[1][5]).toBe('reembolso');
    });
  });

  describe('Campo "marca" en alta/edición de producto (posición correcta en INSERT/UPDATE)', () => {
    test('POST /productos guarda marca en el lugar correcto del INSERT (protege contra params desalineados)', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('administrador');
      mockPoolConfigPorClave([
        ['SELECT id FROM productos WHERE sku', [[]]],
        ['SELECT id FROM unidades_medida WHERE id', [[{ id: 1 }]]],
        ['INSERT INTO productos', [{ insertId: 90 }]],
      ]);

      const res = await request(app)
        .post('/api/admin/inventarios/productos')
        .auth(usuario, password)
        .send({ nombre: 'Balatas delanteras', sku: 'BAL-001', unidad_id: 1, marca: 'Brembo' });

      expect(res.status).toBe(201);
      const insertCall = pool.query.mock.calls.find(([sql]) => /INSERT INTO productos/.test(sql));
      const [sql, params] = insertCall;
      // El nombre de columna "marca" debe estar en la MISMA posición del
      // SELECT que su valor en el array de params — si alguna sesión
      // futura vuelve a insertar una columna EN MEDIO de esta lista sin
      // mover "marca" al final, este assert lo atrapa de inmediato.
      const columnas = sql.match(/\(([^)]+)\)\s*\n?\s*VALUES/)[1].split(',').map((c) => c.trim());
      expect(params[columnas.indexOf('marca')]).toBe('Brembo');
    });

    test('PUT /productos/:id guarda marca en el lugar correcto del UPDATE', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('administrador');
      mockPoolConfigPorClave([
        ['SELECT * FROM productos WHERE id', [[{ id: 5, sku: 'BAL-001', tipo: 'producto', estado: 'activo' }]]],
        ['SELECT id FROM productos WHERE sku', [[]]],
        ['SELECT id FROM unidades_medida WHERE id', [[{ id: 1 }]]],
        ['UPDATE productos SET', [{ affectedRows: 1 }]],
      ]);

      const res = await request(app)
        .put('/api/admin/inventarios/productos/5')
        .auth(usuario, password)
        .send({ nombre: 'Balatas delanteras', sku: 'BAL-001', unidad_id: 1, marca: 'Bosch' });

      expect(res.status).toBe(200);
      const updateCall = pool.query.mock.calls.find(([sql]) => /UPDATE productos SET sku/.test(sql));
      const [sql, params] = updateCall;
      const columnas = Array.from(sql.matchAll(/(\w+)\s*=\s*\?/g)).map((m) => m[1]);
      expect(params[columnas.indexOf('marca')]).toBe('Bosch');
    });
  });

  describe('GET /api/admin/inventarios/productos/buscar (extendido para refaccionaria)', () => {
    test('busca también por marca y por vehículo compatible (JOIN compatibilidad_vehiculo), y regresa marca en la respuesta', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('ventas');
      pool.query.mockResolvedValueOnce([[{ id: 3, codigo: 'PRINCIPAL' }]]); // obtenerAlmacenDefectoId
      pool.query.mockResolvedValueOnce([
        [{ id: 1, sku: 'BAL-001', nombre: 'Balatas delanteras', codigo_barras: '7501234567890',
           precio: '350.00', tipo: 'producto', marca: 'Brembo', imagen_thumb_key: null, imagen_actualizada_en: null,
           disponible: 10, unidad_nombre: 'Pieza', unidad_abreviatura: 'pza', permite_decimales: 0,
           requiere_receta: 0, vendido_por_peso: 0, fecha_expiracion: null }],
      ]);

      const res = await request(app)
        .get('/api/admin/inventarios/productos/buscar')
        .query({ q: 'Sentra' })
        .auth(usuario, password);

      expect(res.status).toBe(200);
      expect(res.body.productos).toHaveLength(1);
      expect(res.body.productos[0].marca).toBe('Brembo');
      const [sql, params] = pool.query.mock.calls[2];
      expect(sql).toMatch(/LEFT JOIN compatibilidad_vehiculo cv ON cv\.producto_id = p\.id AND cv\.archivado_giro_en IS NULL/);
      expect(sql).toMatch(/p\.marca LIKE \?/);
      expect(sql).toMatch(/cv\.marca_vehiculo LIKE \?/);
      expect(sql).toMatch(/cv\.modelo LIKE \?/);
      expect(sql).toMatch(/SELECT DISTINCT/);
      expect(params).toEqual([3, '%Sentra%', '%Sentra%', 'Sentra', '%Sentra%', '%Sentra%', '%Sentra%']);
    });

    test('tenant con inventariosHabilitado=0: responde 404', async () => {
      obtenerPoolControl.mockReturnValue({ query: jest.fn().mockResolvedValue([[tenantFila({ inventarios_habilitado: 0 })]]) });
      const { usuario, password } = mockUsuarioAdministrativo('ventas');

      const res = await request(app)
        .get('/api/admin/inventarios/productos/buscar')
        .query({ q: 'Sentra' })
        .set('X-Tenant-Slug', 'refacciones-test')
        .auth(usuario, password);

      expect(res.status).toBe(404);
    });
  });

  describe('GET /api/admin/ordenes-compra/:id/devolucion', () => {
    test('sin credenciales responde 401', async () => {
      const res = await request(app).get('/api/admin/ordenes-compra/1/devolucion');
      expect(res.status).toBe(401);
    });

    test('devuelve el historial de la venta, más reciente primero', async () => {
      const { usuario, password } = mockUsuarioAdministrativo('ventas');
      pool.query.mockResolvedValueOnce([
        [{ id: 2, numero_devolucion: 'DEV-000002', producto_id: 42, producto_nombre: 'Balatas', cantidad: 1, motivo: 'Defectuosa', resolucion: 'reembolso', monto_reembolso: '150.00', creado_por: 'admin1', creado_en: '2026-12-02 10:00:00' }],
      ]);

      const res = await request(app)
        .get('/api/admin/ordenes-compra/1/devolucion')
        .auth(usuario, password);

      expect(res.status).toBe(200);
      expect(res.body.devoluciones).toHaveLength(1);
      expect(res.body.devoluciones[0].numero_devolucion).toBe('DEV-000002');
      const [sql, params] = pool.query.mock.calls[1];
      expect(sql).toMatch(/ORDER BY d\.creado_en DESC/);
      expect(params).toEqual([1]);
    });
  });
});
