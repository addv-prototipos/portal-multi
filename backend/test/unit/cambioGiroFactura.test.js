// Pruebas de backend/utils/cambioGiroFactura.js — Segmento (c) del cambio
// de giro con archivado: caso bloqueante de solicitudes de factura
// pendientes (tabla `tickets`, por tenant, nunca `control_tenants`).

jest.mock('../../utils/storage', () => ({
  eliminarArchivo: jest.fn().mockResolvedValue(undefined),
}));

const storage = require('../../utils/storage');
const {
  FRASE_CONFIRMACION_FORZAR,
  ErrorFraseConfirmacionInvalida,
  fraseConfirmacionValida,
  contarTicketsPendientes,
  listarTicketsPendientes,
  forzarEliminarTicketsPendientes,
} = require('../../utils/cambioGiroFactura');

function mockPoolTenant(resultadosPorQuery) {
  let indice = 0;
  return { query: jest.fn(() => Promise.resolve(resultadosPorQuery[indice++] || [[]])) };
}

describe('utils/cambioGiroFactura.js', () => {
  afterEach(() => jest.clearAllMocks());

  describe('fraseConfirmacionValida', () => {
    test('frase exacta: válida', () => {
      expect(fraseConfirmacionValida(FRASE_CONFIRMACION_FORZAR)).toBe(true);
    });
    test('mayúsculas/espacios de más: sigue siendo válida (trim + case-insensitive)', () => {
      expect(fraseConfirmacionValida('  Estoy De Acuerdo En Borrarlo  ')).toBe(true);
    });
    test('frase distinta, vacía o ausente: inválida', () => {
      expect(fraseConfirmacionValida('estoy de acuerdo')).toBe(false);
      expect(fraseConfirmacionValida('')).toBe(false);
      expect(fraseConfirmacionValida(undefined)).toBe(false);
      expect(fraseConfirmacionValida(null)).toBe(false);
    });
  });

  describe('contarTicketsPendientes / listarTicketsPendientes', () => {
    test('cuenta y lista solo lo no resuelto (estatus <> listo, no eliminado)', async () => {
      const poolTenant = mockPoolTenant([[[{ n: 2 }]], [[{ id: 1, folio: 'F-1' }, { id: 2, folio: 'F-2' }]]]);
      expect(await contarTicketsPendientes(poolTenant)).toBe(2);
      const lista = await listarTicketsPendientes(poolTenant);
      expect(lista).toHaveLength(2);
      const sql = poolTenant.query.mock.calls[1][0];
      expect(sql).toMatch(/estatus <> 'listo'/);
      expect(sql).toMatch(/eliminado_en IS NULL/);
    });
  });

  describe('forzarEliminarTicketsPendientes', () => {
    test('sin la frase correcta: rechaza y NO toca la BD ni Garage', async () => {
      const poolTenant = mockPoolTenant([]);
      await expect(forzarEliminarTicketsPendientes({ poolTenant, slug: 't1' }, 'cualquier cosa')).rejects.toThrow(
        ErrorFraseConfirmacionInvalida
      );
      expect(poolTenant.query).not.toHaveBeenCalled();
      expect(storage.eliminarArchivo).not.toHaveBeenCalled();
    });

    test('con la frase correcta: borra imagen+factura de Garage y la fila de cada ticket pendiente, resiliente por fila', async () => {
      const poolTenant = mockPoolTenant([
        [[{ id: 1, folio: 'F-1' }, { id: 2, folio: 'F-2' }]], // listarTicketsPendientes
        [[{ imagen_nombre_guardado: 'img1.jpg', factura_nombre_guardado: 'fac1.zip' }]], // SELECT ticket 1
        [{}], // DELETE ticket 1
        [[{ imagen_nombre_guardado: 'img2.jpg', factura_nombre_guardado: null }]], // SELECT ticket 2
        [{}], // DELETE ticket 2
      ]);

      const resultado = await forzarEliminarTicketsPendientes(
        { poolTenant, slug: 't1' },
        FRASE_CONFIRMACION_FORZAR
      );

      expect(resultado).toEqual({ eliminados: 2, total: 2 });
      expect(storage.eliminarArchivo).toHaveBeenCalledWith('t1', 'tickets', 'img1.jpg');
      expect(storage.eliminarArchivo).toHaveBeenCalledWith('t1', 'facturas', 'fac1.zip');
      expect(storage.eliminarArchivo).toHaveBeenCalledWith('t1', 'tickets', 'img2.jpg');
      // ticket 2 sin factura_nombre_guardado: nunca llama eliminarArchivo para 'facturas' con ese valor
      expect(storage.eliminarArchivo).toHaveBeenCalledTimes(3);
    });

    test('un ticket individual que falla al borrar no detiene el resto del lote', async () => {
      storage.eliminarArchivo.mockRejectedValueOnce(new Error('ya no existe en Garage')).mockResolvedValue(undefined);
      const poolTenant = mockPoolTenant([
        [[{ id: 1, folio: 'F-1' }, { id: 2, folio: 'F-2' }]],
        [[{ imagen_nombre_guardado: 'img1.jpg', factura_nombre_guardado: null }]],
        [[{ imagen_nombre_guardado: 'img2.jpg', factura_nombre_guardado: null }]],
        [{}], // DELETE ticket 2 (el único que llega a borrarse de BD)
      ]);

      const resultado = await forzarEliminarTicketsPendientes(
        { poolTenant, slug: 't1' },
        FRASE_CONFIRMACION_FORZAR
      );

      expect(resultado).toEqual({ eliminados: 1, total: 2 });
    });
  });
});
