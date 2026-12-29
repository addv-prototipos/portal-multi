jest.mock('../../db', () => ({
  pool: { query: jest.fn(), getConnection: jest.fn() },
}));

const { pool } = require('../../db');
const {
  TIPOS_ENTRADA,
  TIPOS_SALIDA,
  TIPOS_VALIDOS,
  UNIDADES_SEED,
  ALMACEN_DEFECTO_CODIGO,
  prefijoParaTipo,
  generarFolioMovimiento,
  registrarMovimiento,
} = require('../../utils/inventario');
const { validarValorConfig, CLAVES } = require('../../utils/inventarioConfig');

describe('utils/inventario — datos base', () => {
  test('4 tipos de entrada y 4 de salida (P4 cerrada 2026-08-24)', () => {
    expect(TIPOS_ENTRADA).toEqual(['compra', 'devolucion_cliente', 'inventario_inicial', 'ajuste_positivo']);
    expect(TIPOS_SALIDA).toEqual(['venta', 'consumo_interno', 'merma', 'ajuste_negativo']);
    expect(TIPOS_VALIDOS.length).toBe(8);
  });

  test('unidades sembradas cubren pieza, peso y volumen (D11) — al menos 16', () => {
    expect(UNIDADES_SEED.length).toBeGreaterThanOrEqual(16);
    const nombres = UNIDADES_SEED.map(([nombre]) => nombre);
    expect(nombres).toContain('Pieza');
    expect(nombres).toContain('Kilogramo');
    expect(nombres).toContain('Litro');
  });

  test('almacén único v1 usa el código ALM-1 (D2)', () => {
    expect(ALMACEN_DEFECTO_CODIGO).toBe('ALM-1');
  });
});

describe('prefijoParaTipo / generarFolioMovimiento', () => {
  test('entradas usan prefijo EN-', () => {
    TIPOS_ENTRADA.filter((t) => t !== 'ajuste_positivo').forEach((tipo) => {
      expect(prefijoParaTipo(tipo)).toBe('EN');
    });
  });

  test('salidas usan prefijo SA-', () => {
    TIPOS_SALIDA.filter((t) => t !== 'ajuste_negativo').forEach((tipo) => {
      expect(prefijoParaTipo(tipo)).toBe('SA');
    });
  });

  test('ajuste_positivo y ajuste_negativo comparten prefijo AJU- (§0.3 punto 8)', () => {
    expect(prefijoParaTipo('ajuste_positivo')).toBe('AJU');
    expect(prefijoParaTipo('ajuste_negativo')).toBe('AJU');
  });

  test('tipo desconocido no genera folio', () => {
    expect(prefijoParaTipo('transferencia')).toBeNull();
    expect(generarFolioMovimiento('transferencia', 1)).toBeNull();
  });

  test('folio usa el mismo padStart(6,"0") que OC-/TK-', () => {
    expect(generarFolioMovimiento('compra', 1)).toBe('EN-000001');
    expect(generarFolioMovimiento('venta', 42)).toBe('SA-000042');
    expect(generarFolioMovimiento('ajuste_negativo', 123456)).toBe('AJU-123456');
  });
});

describe('registrarMovimiento — validación de entrada (sin tocar la BD)', () => {
  test('rechaza un tipo no reconocido', async () => {
    const resultado = await registrarMovimiento({ productoId: 1, almacenId: 1, tipo: 'transferencia', cantidad: 1 });
    expect(resultado.error).toBe('INV_TIPO_INVALIDO');
    expect(pool.getConnection).not.toHaveBeenCalled();
  });

  test('rechaza cantidad cero o negativa', async () => {
    const cero = await registrarMovimiento({ productoId: 1, almacenId: 1, tipo: 'venta', cantidad: 0 });
    const negativa = await registrarMovimiento({ productoId: 1, almacenId: 1, tipo: 'venta', cantidad: -5 });
    expect(cero.error).toBe('INV_CANTIDAD_INVALIDA');
    expect(negativa.error).toBe('INV_CANTIDAD_INVALIDA');
  });

  test('rechaza cantidad no numérica', async () => {
    const resultado = await registrarMovimiento({ productoId: 1, almacenId: 1, tipo: 'venta', cantidad: 'diez' });
    expect(resultado.error).toBe('INV_CANTIDAD_INVALIDA');
  });

  test('rechaza costo unitario negativo', async () => {
    const resultado = await registrarMovimiento({ productoId: 1, almacenId: 1, tipo: 'compra', cantidad: 1, costoUnitario: -10 });
    expect(resultado.error).toBe('INV_CANTIDAD_INVALIDA');
  });

  test('rechaza productoId/almacenId no enteros', async () => {
    const resultado = await registrarMovimiento({ productoId: 'x', almacenId: 1, tipo: 'venta', cantidad: 1 });
    expect(resultado.error).toBe('INV_PRODUCTO_NO_ENCONTRADO');
  });

  // §57: validación de forma de costoOriginal/tipoCambio — no depende de
  // la moneda real del producto (eso se decide después, con la fila ya
  // bloqueada), así que corre sin tocar la BD igual que el resto de este
  // describe.
  test('rechaza costoOriginal negativo', async () => {
    const resultado = await registrarMovimiento({
      productoId: 1, almacenId: 1, tipo: 'compra', cantidad: 1, costoOriginal: -5, tipoCambio: 18,
    });
    expect(resultado.error).toBe('INV_CANTIDAD_INVALIDA');
    expect(pool.getConnection).not.toHaveBeenCalled();
  });

  test('rechaza tipo de cambio faltante o inválido cuando se manda costoOriginal', async () => {
    const sinTipoCambio = await registrarMovimiento({
      productoId: 1, almacenId: 1, tipo: 'compra', cantidad: 1, costoOriginal: 25,
    });
    const tipoCambioCero = await registrarMovimiento({
      productoId: 1, almacenId: 1, tipo: 'compra', cantidad: 1, costoOriginal: 25, tipoCambio: 0,
    });
    expect(sinTipoCambio.error).toBe('INV_TIPO_CAMBIO_INVALIDO');
    expect(tipoCambioCero.error).toBe('INV_TIPO_CAMBIO_INVALIDO');
    expect(pool.getConnection).not.toHaveBeenCalled();
  });
});

// Simula una conexión real (query/beginTransaction/commit/rollback/release)
// para verificar la SECUENCIA de la transacción del motor — el bloqueo de
// fila real (FOR UPDATE bajo concurrencia genuina) solo lo valida
// scripts/verificar-inventario.js contra MySQL real (ver inventarios.md
// §0.5, "un mock no puede probar locking real").
function crearConexionFalsa({
  productoExiste = true,
  tipoProducto = 'producto',
  disponibleActual = 10,
  costoPromedioActual = 0,
  monedaProducto = 'MXN',
  // Punto 175: por defecto la unidad simulada admite decimales — así
  // ningún test existente (que ya usa cantidades enteras o no le importa
  // el punto decimal) se ve afectado por agregar este parámetro.
  permiteDecimales = true,
  unidadNombre = 'Pieza',
  // Arquitectura A, modo "materiaprima" (punto en curso): por defecto
  // ningún test existente usa lotes — agregar este parámetro no afecta
  // ninguna prueba ya escrita.
  usaLotes = false,
  lotesExistentes = [],
} = {}) {
  const llamadas = [];
  const conexion = {
    beginTransaction: jest.fn(async () => {}),
    commit: jest.fn(async () => {}),
    rollback: jest.fn(async () => {}),
    release: jest.fn(),
    query: jest.fn(async (sql, params) => {
      llamadas.push({ sql, params });
      const s = sql.trim();
      if (s.startsWith('SET SESSION')) return [{}];
      if (s.startsWith('SELECT id, cantidad_disponible FROM lotes_inventario')) {
        return [lotesExistentes.filter((l) => l.cantidad_disponible > 0)];
      }
      if (s.startsWith('INSERT INTO lotes_inventario') || s.startsWith('UPDATE lotes_inventario')) {
        return [{}];
      }
      if (s.startsWith('SELECT p.id, p.tipo AS tipo_producto')) {
        return productoExiste
          ? [[{
              id: params[0],
              tipo_producto: tipoProducto,
              costo_promedio: costoPromedioActual,
              moneda: monedaProducto,
              unidad_nombre: unidadNombre,
              permite_decimales: permiteDecimales ? 1 : 0,
              usa_lotes: usaLotes ? 1 : 0,
            }]]
          : [[]];
      }
      if (s.startsWith('INSERT IGNORE INTO existencias')) return [{}];
      if (s.startsWith('SELECT disponible FROM existencias')) return [[{ disponible: disponibleActual }]];
      if (s.startsWith('UPDATE productos SET costo_promedio')) return [{}];
      if (s.startsWith('INSERT INTO movimientos_inventario')) return [{ insertId: 55 }];
      if (s.startsWith('UPDATE movimientos_inventario SET folio')) return [{}];
      if (s.startsWith('UPDATE existencias SET disponible')) return [{}];
      return [[]];
    }),
  };
  return { conexion, llamadas };
}

describe('registrarMovimiento — camino feliz (transacción simulada)', () => {
  beforeEach(() => {
    pool.query.mockReset();
    pool.getConnection.mockReset();
  });

  test('entrada exitosa: bloquea producto y existencia, inserta movimiento, actualiza folio y saldo, hace commit', async () => {
    const { conexion, llamadas } = crearConexionFalsa({ disponibleActual: 5, costoPromedioActual: 8 });
    pool.getConnection.mockResolvedValue(conexion);

    const resultado = await registrarMovimiento({
      productoId: 10,
      almacenId: 1,
      tipo: 'compra',
      cantidad: 5,
      costoUnitario: 10,
      usuario: 'admin',
    });

    expect(resultado.error).toBeUndefined();
    expect(resultado.folio).toBe('EN-000055');
    expect(resultado.existenciaAnterior).toBe(5);
    expect(resultado.existenciaPosterior).toBe(10);
    // Promedio ponderado: (8*5 + 10*5) / 10 = 9
    expect(resultado.costoPromedio).toBe(9);
    expect(conexion.commit).toHaveBeenCalledTimes(1);
    expect(conexion.rollback).not.toHaveBeenCalled();
    expect(conexion.release).toHaveBeenCalledTimes(1);

    const sqlEjecutados = llamadas.map((l) => l.sql.trim().split('\n')[0]);
    expect(sqlEjecutados.some((s) => s.startsWith('SELECT p.id, p.tipo AS tipo_producto'))).toBe(true);
    expect(sqlEjecutados.some((s) => s.includes('FOR UPDATE') || s.startsWith('SELECT disponible'))).toBe(true);
  });

  // §57: entrada de un producto en USD — costo original + tipo de cambio
  // se convierten a pesos y ESE es el valor que alimenta el costeo
  // promedio ponderado (D5); las 3 columnas nuevas de la fila quedan con
  // el detalle de la conversión.
  test('entrada de producto en USD convierte costoOriginal × tipoCambio a pesos', async () => {
    const { conexion, llamadas } = crearConexionFalsa({
      disponibleActual: 0, costoPromedioActual: 0, monedaProducto: 'USD',
    });
    pool.getConnection.mockResolvedValue(conexion);

    const resultado = await registrarMovimiento({
      productoId: 20, almacenId: 1, tipo: 'compra', cantidad: 10,
      costoOriginal: 25, tipoCambio: 18.5, usuario: 'admin',
    });

    expect(resultado.error).toBeUndefined();
    // 25 * 18.5 = 462.5, costo promedio con existencia previa en 0 = 462.5
    expect(resultado.costoPromedio).toBe(462.5);
    expect(resultado.monedaOriginal).toBe('USD');
    expect(resultado.tipoCambio).toBe(18.5);
    expect(resultado.costoOriginal).toBe(25);

    const insercion = llamadas.find((l) => l.sql.trim().startsWith('INSERT INTO movimientos_inventario'));
    expect(insercion.params).toEqual(expect.arrayContaining([462.5, 'USD', 18.5, 25]));
  });

  test('entrada de producto en MXN ignora costoOriginal/tipoCambio si llegaran por error — usa costoUnitario', async () => {
    const { conexion } = crearConexionFalsa({ disponibleActual: 0, costoPromedioActual: 0, monedaProducto: 'MXN' });
    pool.getConnection.mockResolvedValue(conexion);

    const resultado = await registrarMovimiento({
      productoId: 21, almacenId: 1, tipo: 'compra', cantidad: 1,
      costoUnitario: 100, costoOriginal: 25, tipoCambio: 18.5,
    });

    expect(resultado.error).toBeUndefined();
    expect(resultado.costoPromedio).toBe(100);
    expect(resultado.monedaOriginal).toBeNull();
  });

  test('salida que deja el producto en servicio se rechaza sin llegar a existencias', async () => {
    const { conexion } = crearConexionFalsa({ tipoProducto: 'servicio' });
    pool.getConnection.mockResolvedValue(conexion);

    const resultado = await registrarMovimiento({ productoId: 10, almacenId: 1, tipo: 'venta', cantidad: 1 });

    expect(resultado.error).toBe('INV_PRODUCTO_SERVICIO');
    expect(conexion.rollback).toHaveBeenCalledTimes(1);
    expect(conexion.commit).not.toHaveBeenCalled();
  });

  test('producto inexistente hace rollback y responde INV_PRODUCTO_NO_ENCONTRADO', async () => {
    const { conexion } = crearConexionFalsa({ productoExiste: false });
    pool.getConnection.mockResolvedValue(conexion);

    const resultado = await registrarMovimiento({ productoId: 999, almacenId: 1, tipo: 'venta', cantidad: 1 });

    expect(resultado.error).toBe('INV_PRODUCTO_NO_ENCONTRADO');
    expect(conexion.rollback).toHaveBeenCalledTimes(1);
  });

  // Punto 175: la cantidad respeta la unidad de medida del producto — de
  // conteo (pieza, caja, bulto, costal...) exige entero, de medida
  // continua (litro, gramo, kilo...) admite decimales. Cubre venta
  // (el caso pedido explícitamente) y una entrada, para confirmar que la
  // regla es del motor, no de un tipo de movimiento en particular.
  describe('cantidad entera vs. decimal según la unidad de medida (punto 175)', () => {
    test('unidad de conteo (Pieza) + cantidad con decimales: se rechaza sin llegar a existencias', async () => {
      const { conexion } = crearConexionFalsa({ permiteDecimales: false, unidadNombre: 'Pieza' });
      pool.getConnection.mockResolvedValue(conexion);

      const resultado = await registrarMovimiento({ productoId: 10, almacenId: 1, tipo: 'venta', cantidad: 1.5 });

      expect(resultado.error).toBe('INV_CANTIDAD_DEBE_SER_ENTERA');
      expect(resultado.mensaje).toMatch(/Pieza/);
      expect(conexion.rollback).toHaveBeenCalledTimes(1);
      expect(conexion.commit).not.toHaveBeenCalled();
    });

    test('unidad de conteo (Costal, ejemplo del usuario) + cantidad con decimales: se rechaza', async () => {
      const { conexion } = crearConexionFalsa({ permiteDecimales: false, unidadNombre: 'Costal' });
      pool.getConnection.mockResolvedValue(conexion);

      const resultado = await registrarMovimiento({ productoId: 10, almacenId: 1, tipo: 'venta', cantidad: 2.25 });

      expect(resultado.error).toBe('INV_CANTIDAD_DEBE_SER_ENTERA');
      expect(conexion.rollback).toHaveBeenCalledTimes(1);
    });

    test('unidad de conteo (Pieza) + cantidad entera: se acepta normal', async () => {
      const { conexion } = crearConexionFalsa({ permiteDecimales: false, unidadNombre: 'Pieza', disponibleActual: 10 });
      pool.getConnection.mockResolvedValue(conexion);

      const resultado = await registrarMovimiento({ productoId: 10, almacenId: 1, tipo: 'venta', cantidad: 3 });

      expect(resultado.error).toBeUndefined();
      expect(resultado.existenciaPosterior).toBe(7);
      expect(conexion.commit).toHaveBeenCalledTimes(1);
    });

    test('unidad de medida continua (Litro) + cantidad con decimales: se acepta (no aplica la regla)', async () => {
      const { conexion } = crearConexionFalsa({ permiteDecimales: true, unidadNombre: 'Litro', disponibleActual: 10 });
      pool.getConnection.mockResolvedValue(conexion);

      const resultado = await registrarMovimiento({ productoId: 10, almacenId: 1, tipo: 'venta', cantidad: 2.75 });

      expect(resultado.error).toBeUndefined();
      expect(resultado.existenciaPosterior).toBe(7.25);
      expect(conexion.commit).toHaveBeenCalledTimes(1);
    });

    test('unidad de medida continua (Kilogramo) + entrada con decimales: se acepta', async () => {
      const { conexion } = crearConexionFalsa({ permiteDecimales: true, unidadNombre: 'Kilogramo', disponibleActual: 0 });
      pool.getConnection.mockResolvedValue(conexion);

      const resultado = await registrarMovimiento({ productoId: 10, almacenId: 1, tipo: 'compra', cantidad: 12.5, costoUnitario: 10 });

      expect(resultado.error).toBeUndefined();
      expect(resultado.existenciaPosterior).toBe(12.5);
    });

    test('la regla se aplica igual en una entrada (compra) con unidad de conteo', async () => {
      const { conexion } = crearConexionFalsa({ permiteDecimales: false, unidadNombre: 'Caja' });
      pool.getConnection.mockResolvedValue(conexion);

      const resultado = await registrarMovimiento({ productoId: 10, almacenId: 1, tipo: 'compra', cantidad: 4.5, costoUnitario: 10 });

      expect(resultado.error).toBe('INV_CANTIDAD_DEBE_SER_ENTERA');
      expect(conexion.commit).not.toHaveBeenCalled();
    });
  });

  test('salida sin stock suficiente (permitir negativo apagado por defecto) se rechaza y hace rollback', async () => {
    const { conexion } = crearConexionFalsa({ disponibleActual: 2 });
    pool.getConnection.mockResolvedValue(conexion);
    // negativoPermitido() lee configuracion vía pool.query — sin filas => default '0'.
    pool.query.mockResolvedValue([[]]);

    const resultado = await registrarMovimiento({ productoId: 10, almacenId: 1, tipo: 'venta', cantidad: 5 });

    expect(resultado.error).toBe('INV_STOCK_INSUFICIENTE');
    expect(resultado.disponible).toBe(2);
    expect(conexion.rollback).toHaveBeenCalledTimes(1);
  });

  test('lock wait timeout real de MySQL se traduce a INV_CONCURRENCIA, nunca se propaga como excepción', async () => {
    const conexion = {
      beginTransaction: jest.fn(async () => {}),
      commit: jest.fn(async () => {}),
      rollback: jest.fn(async () => {}),
      release: jest.fn(),
      query: jest.fn(async (sql) => {
        if (sql.trim().startsWith('SET SESSION')) return [{}];
        const err = new Error('Lock wait timeout exceeded');
        err.code = 'ER_LOCK_WAIT_TIMEOUT';
        err.errno = 1205;
        throw err;
      }),
    };
    pool.getConnection.mockResolvedValue(conexion);

    const resultado = await registrarMovimiento({ productoId: 10, almacenId: 1, tipo: 'venta', cantidad: 1 });

    expect(resultado.error).toBe('INV_CONCURRENCIA');
    expect(conexion.release).toHaveBeenCalledTimes(1);
  });
});

// Arquitectura A, modo "materiaprima" (punto en curso): control de lotes
// con consumo FEFO — el motor es compartido (registrarMovimiento), así
// que estas pruebas viven junto al resto del motor, no en un archivo
// aparte.
describe('registrarMovimiento — lotes (materiaprima, FEFO)', () => {
  beforeEach(() => {
    pool.query.mockReset();
    pool.getConnection.mockReset();
  });

  test('entrada "compra" en un producto con usa_lotes=1 sin lote capturado: responde INV_LOTE_REQUERIDO, nunca llega a tocar existencias', async () => {
    const { conexion } = crearConexionFalsa({ disponibleActual: 0, usaLotes: true });
    pool.getConnection.mockResolvedValue(conexion);

    const resultado = await registrarMovimiento({
      productoId: 30, almacenId: 1, tipo: 'compra', cantidad: 10, usuario: 'admin',
    });

    expect(resultado.error).toBe('INV_LOTE_REQUERIDO');
    expect(conexion.rollback).toHaveBeenCalledTimes(1);
    expect(conexion.commit).not.toHaveBeenCalled();
  });

  test('entrada "inventario_inicial" también exige lote (mismo candado que "compra")', async () => {
    const { conexion } = crearConexionFalsa({ disponibleActual: 0, usaLotes: true });
    pool.getConnection.mockResolvedValue(conexion);

    const resultado = await registrarMovimiento({
      productoId: 30, almacenId: 1, tipo: 'inventario_inicial', cantidad: 10, usuario: 'admin',
    });

    expect(resultado.error).toBe('INV_LOTE_REQUERIDO');
  });

  test('entrada "ajuste_positivo" sin lote: NO se rechaza (los únicos 2 tipos que lo exigen son compra/inventario_inicial)', async () => {
    const { conexion } = crearConexionFalsa({ disponibleActual: 0, usaLotes: true });
    pool.getConnection.mockResolvedValue(conexion);

    const resultado = await registrarMovimiento({
      productoId: 30, almacenId: 1, tipo: 'ajuste_positivo', cantidad: 10, usuario: 'admin',
    });

    expect(resultado.error).toBeUndefined();
    expect(conexion.commit).toHaveBeenCalledTimes(1);
  });

  test('entrada "compra" sin número de lote vacío/espacios responde INV_LOTE_INVALIDO', async () => {
    const { conexion } = crearConexionFalsa({ disponibleActual: 0, usaLotes: true });
    pool.getConnection.mockResolvedValue(conexion);

    const resultado = await registrarMovimiento({
      productoId: 30, almacenId: 1, tipo: 'compra', cantidad: 10, usuario: 'admin',
      lote: { numeroLote: '   ' },
    });

    expect(resultado.error).toBe('INV_LOTE_INVALIDO');
  });

  test('entrada "compra" con fecha de caducidad en formato inválido responde INV_LOTE_INVALIDO', async () => {
    const { conexion } = crearConexionFalsa({ disponibleActual: 0, usaLotes: true });
    pool.getConnection.mockResolvedValue(conexion);

    const resultado = await registrarMovimiento({
      productoId: 30, almacenId: 1, tipo: 'compra', cantidad: 10, usuario: 'admin',
      lote: { numeroLote: 'L-001', fechaCaducidad: '10-01-2027' },
    });

    expect(resultado.error).toBe('INV_LOTE_INVALIDO');
  });

  test('entrada "compra" con lote válido: inserta/suma en lotes_inventario y hace commit', async () => {
    const { conexion, llamadas } = crearConexionFalsa({ disponibleActual: 0, usaLotes: true });
    pool.getConnection.mockResolvedValue(conexion);

    const resultado = await registrarMovimiento({
      productoId: 30, almacenId: 1, tipo: 'compra', cantidad: 10, usuario: 'admin',
      lote: { numeroLote: 'L-001', fechaCaducidad: '2027-03-15', proveedorLote: 'Proveedor X' },
    });

    expect(resultado.error).toBeUndefined();
    expect(conexion.commit).toHaveBeenCalledTimes(1);
    const insertLote = llamadas.find((l) => l.sql.trim().startsWith('INSERT INTO lotes_inventario'));
    expect(insertLote).toBeDefined();
    expect(insertLote.params).toEqual([30, 'L-001', 10, '2027-03-15', 'Proveedor X', expect.any(Date), expect.any(Date)]);
  });

  test('salida: consume FEFO — primero el lote que caduca antes, cruzando a un segundo lote si no alcanza', async () => {
    const lotesExistentes = [
      { id: 1, cantidad_disponible: 10 }, // simula ya venir ordenado por fecha_caducidad ASC (el SQL real ordena)
      { id: 2, cantidad_disponible: 20 },
    ];
    const { conexion, llamadas } = crearConexionFalsa({
      disponibleActual: 30, usaLotes: true, lotesExistentes,
    });
    pool.getConnection.mockResolvedValue(conexion);

    const resultado = await registrarMovimiento({
      productoId: 30, almacenId: 1, tipo: 'venta', cantidad: 12, usuario: 'admin',
    });

    expect(resultado.error).toBeUndefined();
    expect(conexion.commit).toHaveBeenCalledTimes(1);
    const updates = llamadas.filter((l) => l.sql.trim().startsWith('UPDATE lotes_inventario SET cantidad_disponible'));
    expect(updates).toHaveLength(2);
    expect(updates[0].params).toEqual([10, expect.any(Date), 1]); // agota el lote 1 completo (10)
    expect(updates[1].params).toEqual([2, expect.any(Date), 2]); // toma solo 2 del lote 2 (12 - 10)
    const sinLote = llamadas.find((l) => l.sql.trim().startsWith('INSERT INTO lotes_inventario'));
    expect(sinLote).toBeUndefined(); // alcanzó con los lotes reales, nunca crea "SIN-LOTE"
  });

  test('salida: los lotes reales no alcanzan y "permitir negativo" está activo — el faltante cae en un lote sintético "SIN-LOTE"', async () => {
    const lotesExistentes = [{ id: 1, cantidad_disponible: 5 }];
    const { conexion, llamadas } = crearConexionFalsa({
      disponibleActual: 5, usaLotes: true, lotesExistentes,
    });
    pool.getConnection.mockResolvedValue(conexion);
    // negativoPermitido() lee vía el `pool` plano (NO la conexión
    // transaccional) — mismo patrón ya usado en el test de "salida sin
    // stock suficiente" de arriba en este archivo.
    pool.query.mockResolvedValueOnce([[{ valor: '1' }]]);

    const resultado = await registrarMovimiento({
      productoId: 30, almacenId: 1, tipo: 'venta', cantidad: 8, usuario: 'admin',
    });

    expect(resultado.error).toBeUndefined();
    expect(resultado.existenciaPosterior).toBe(-3);
    const sinLote = llamadas.find((l) => l.sql.trim().startsWith('INSERT INTO lotes_inventario'));
    expect(sinLote).toBeDefined();
    expect(sinLote.params[0]).toBe(30);
    expect(sinLote.params[1]).toBe(-3); // -(8-5), lo que ningún lote real pudo cubrir
  });

  test('producto sin usa_lotes (default, cualquier giro): nunca toca lotes_inventario', async () => {
    const { conexion, llamadas } = crearConexionFalsa({ disponibleActual: 10 });
    pool.getConnection.mockResolvedValue(conexion);

    const resultado = await registrarMovimiento({
      productoId: 1, almacenId: 1, tipo: 'venta', cantidad: 3, usuario: 'admin',
    });

    expect(resultado.error).toBeUndefined();
    expect(llamadas.some((l) => l.sql.includes('lotes_inventario'))).toBe(false);
  });
});

describe('utils/inventarioConfig — validación', () => {
  test('inventario_activo solo acepta "0"/"1"', () => {
    expect(validarValorConfig('inventario_activo', '1')).toEqual({ valor: '1' });
    expect(validarValorConfig('inventario_activo', '0')).toEqual({ valor: '0' });
    expect(validarValorConfig('inventario_activo', 'si').error).toBeDefined();
  });

  test('inv_imagen_max_mb respeta el rango 1-20 (P3 cerrada: default 5)', () => {
    expect(CLAVES.inv_imagen_max_mb.default).toBe('5');
    expect(validarValorConfig('inv_imagen_max_mb', '5')).toEqual({ valor: '5' });
    expect(validarValorConfig('inv_imagen_max_mb', '0').error).toBeDefined();
    expect(validarValorConfig('inv_imagen_max_mb', '21').error).toBeDefined();
  });

  test('inv_imagen_cuota_mb default 500 (P3 cerrada)', () => {
    expect(CLAVES.inv_imagen_cuota_mb.default).toBe('500');
  });

  test('inv_imagen_max_por_producto default 20 (P3 cerrada)', () => {
    expect(CLAVES.inv_imagen_max_por_producto.default).toBe('20');
  });

  test('inv_permitir_negativo default "0", sin UI para cambiarla en v1 (D4)', () => {
    expect(CLAVES.inv_permitir_negativo.default).toBe('0');
  });

  test('clave no reconocida se rechaza', () => {
    expect(validarValorConfig('clave_inventada', '1').error).toBeDefined();
  });
});
