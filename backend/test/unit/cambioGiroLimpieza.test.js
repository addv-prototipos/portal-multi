// Pruebas de backend/utils/cambioGiroLimpieza.js — Segmento (b) del
// cambio de giro con archivado: borrado definitivo (pedidos, promociones
// activas, notificaciones del cliente, fotos de Garage + disco). BD y
// storage mockeados a mano, sin red ni BD real (ver e2e/ para la
// verificación funcional real).

jest.mock('../../utils/storage', () => ({
  calcularBytesPrefijo: jest.fn(),
  eliminarPrefijo: jest.fn(),
}));
jest.mock('../../utils/discoUso', () => ({
  ajustarUsoDisco: jest.fn(),
}));

const storage = require('../../utils/storage');
const { ajustarUsoDisco } = require('../../utils/discoUso');
const {
  promocionEstaActiva,
  contarImpactoBorradoDefinitivo,
  ejecutarBorradoDefinitivoGiro,
} = require('../../utils/cambioGiroLimpieza');

const ahora = new Date('2027-01-01T00:00:00Z');

function mockPoolTenant(resultadosPorQuery) {
  let indice = 0;
  return {
    query: jest.fn(() => Promise.resolve(resultadosPorQuery[indice++] || [[]])),
  };
}

describe('utils/cambioGiroLimpieza.js', () => {
  afterEach(() => jest.clearAllMocks());

  describe('promocionEstaActiva', () => {
    test('archivada_en presente: nunca activa, aunque la vigencia siga vigente', () => {
      expect(
        promocionEstaActiva({ archivada_en: new Date('2026-01-01'), vigencia_hasta: new Date('2028-01-01') }, ahora)
      ).toBe(false);
    });
    test('vigencia_hasta en el pasado, sin archivar a mano: vencida, no activa', () => {
      expect(promocionEstaActiva({ archivada_en: null, vigencia_hasta: new Date('2026-01-01') }, ahora)).toBe(false);
    });
    test('sin archivar y sin vigencia (o vigencia futura): activa', () => {
      expect(promocionEstaActiva({ archivada_en: null, vigencia_hasta: null }, ahora)).toBe(true);
      expect(promocionEstaActiva({ archivada_en: null, vigencia_hasta: new Date('2028-01-01') }, ahora)).toBe(true);
    });
  });

  describe('contarImpactoBorradoDefinitivo', () => {
    test('cuenta pedidos, solo promociones activas, notificaciones transaccionales y productos con imagen', async () => {
      const poolTenant = mockPoolTenant([
        [[{ n: 3 }]], // pedidos
        [
          [
            { archivada_en: null, vigencia_hasta: null }, // activa
            { archivada_en: new Date('2026-01-01'), vigencia_hasta: null }, // archivada, no cuenta
            { archivada_en: null, vigencia_hasta: new Date('2026-01-01') }, // vencida, no cuenta
          ],
        ],
        [[{ n: 7 }]], // notificaciones
        [[{ n: 2 }]], // productosConImagen
      ]);

      const impacto = await contarImpactoBorradoDefinitivo(poolTenant, ahora);

      expect(impacto).toEqual({ pedidos: 3, promocionesActivas: 1, notificaciones: 7, productosConImagen: 2 });
    });
  });

  describe('ejecutarBorradoDefinitivoGiro', () => {
    test('borra pedidos/historial, solo promociones activas, reemplaza notificaciones por el aviso genérico, y libera fotos+disco', async () => {
      storage.calcularBytesPrefijo.mockResolvedValue(5_000_000);
      storage.eliminarPrefijo.mockResolvedValue({ borrados: 4 });

      const poolTenant = mockPoolTenant([
        [[{ n: 3 }]], // contarImpacto: pedidos
        [[{ archivada_en: null, vigencia_hasta: null, id: 10 }]], // contarImpacto: promos
        [[{ n: 7 }]], // contarImpacto: notificaciones
        [[{ n: 2 }]], // contarImpacto: productosConImagen
        [{}], // DELETE pedido_historial
        [{}], // DELETE pedidos
        [[{ id: 10, archivada_en: null, vigencia_hasta: null }]], // SELECT promos para borrar
        [{}], // DELETE notificaciones_cliente (promociones activas)
        [{}], // DELETE notificaciones_cliente (pago/venta)
        [{}], // INSERT aviso_general
        [{}], // UPDATE productos (limpia imagen_key/thumb/actualizada_en)
      ]);

      const resultado = await ejecutarBorradoDefinitivoGiro({ poolTenant, slug: 'panaderia-prueba' }, ahora);

      expect(resultado).toEqual({
        pedidos: 3,
        promocionesActivas: 1,
        notificaciones: 7,
        productosConImagen: 2,
        bytesLiberados: 5_000_000,
      });

      const llamadas = poolTenant.query.mock.calls.map((c) => c[0]);
      expect(llamadas).toEqual(
        expect.arrayContaining([
          'DELETE FROM pedido_historial',
          'DELETE FROM pedidos',
          expect.stringContaining("DELETE FROM notificaciones_cliente WHERE id IN"),
          "DELETE FROM notificaciones_cliente WHERE tipo IN ('pago_registrado','venta_registrada')",
          expect.stringContaining("INSERT INTO notificaciones_cliente"),
          expect.stringContaining('UPDATE productos SET imagen_key'),
        ])
      );
      expect(storage.calcularBytesPrefijo).toHaveBeenCalledWith('panaderia-prueba/productos');
      expect(storage.eliminarPrefijo).toHaveBeenCalledWith('panaderia-prueba/productos');
      expect(ajustarUsoDisco).toHaveBeenCalledWith({ slug: 'panaderia-prueba' }, -5_000_000);
    });

    test('sin promociones activas (todas archivadas/vencidas): no ejecuta el DELETE por id, nunca manda un array vacío', async () => {
      storage.calcularBytesPrefijo.mockResolvedValue(0);
      storage.eliminarPrefijo.mockResolvedValue({ borrados: 0 });

      const poolTenant = mockPoolTenant([
        [[{ n: 0 }]],
        [[{ archivada_en: new Date('2026-01-01'), vigencia_hasta: null, id: 99 }]],
        [[{ n: 0 }]],
        [[{ n: 0 }]],
        [{}], // DELETE pedido_historial
        [{}], // DELETE pedidos
        [[{ id: 99, archivada_en: new Date('2026-01-01'), vigencia_hasta: null }]], // SELECT promos
        [{}], // DELETE notificaciones (pago/venta)
        [{}], // INSERT aviso_general
        [{}], // UPDATE productos
      ]);

      await ejecutarBorradoDefinitivoGiro({ poolTenant, slug: 'sin-promos' }, ahora);

      const llamadas = poolTenant.query.mock.calls.map((c) => c[0]);
      expect(llamadas.some((q) => q.includes('WHERE id IN'))).toBe(false);
      expect(ajustarUsoDisco).not.toHaveBeenCalled();
    });
  });
});
