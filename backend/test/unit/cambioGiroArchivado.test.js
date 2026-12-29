// Pruebas de backend/utils/cambioGiroArchivado.js — Segmento (d) del
// cambio de giro con archivado: marcar/restaurar archivado_giro_en en
// productos/ordenes_compra/movimientos_inventario + export de CxC
// pendiente. BD mockeada, sin red (ver e2e/ para verificación funcional
// real).

jest.mock('../../db', () => ({ obtenerPoolControl: jest.fn() }));

const { obtenerPoolControl } = require('../../db');
const {
  ErrorArchivoGiroYaPendiente,
  TABLAS_ARCHIVABLES,
  marcarArchivadoGiro,
  restaurarArchivadoGiro,
  marcarEstadoArchivoGiroEnControl,
  limpiarEstadoArchivoGiroEnControl,
  contarCxcPendiente,
  exportarCxcPendienteCSV,
} = require('../../utils/cambioGiroArchivado');

function mockPoolTenant(resultadosPorQuery) {
  let indice = 0;
  return { query: jest.fn(() => Promise.resolve(resultadosPorQuery[indice++] || [[]])) };
}

const ahora = new Date('2027-01-01T00:00:00Z');

describe('utils/cambioGiroArchivado.js', () => {
  afterEach(() => jest.clearAllMocks());

  describe('marcarArchivadoGiro', () => {
    test('nada archivado todavía: marca TODAS las tablas archivables y regresa los conteos reales', async () => {
      // Conteos derivados de TABLAS_ARCHIVABLES (nunca copiados a mano, ver
      // punto 407) para que agregar una tabla nueva al array no rompa este
      // test en silencio.
      const conteosEsperados = {};
      const resultadosUpdate = TABLAS_ARCHIVABLES.map((tabla, i) => {
        const n = (i + 1) * 5;
        conteosEsperados[tabla] = n;
        return [{ affectedRows: n }];
      });
      const poolTenant = mockPoolTenant([
        [[{ n: 0 }]], // check "ya pendiente"
        ...resultadosUpdate,
      ]);

      const conteos = await marcarArchivadoGiro(poolTenant, ahora);

      expect(conteos).toEqual(conteosEsperados);
      const llamadas = poolTenant.query.mock.calls.map((c) => c[0]);
      for (const tabla of TABLAS_ARCHIVABLES) {
        expect(llamadas.some((q) => q.includes(`UPDATE ${tabla} SET archivado_giro_en = ?`))).toBe(true);
      }
    });

    test('ya hay un archivo de giro pendiente (sin restaurar/purgar): rechaza y no marca nada', async () => {
      const poolTenant = mockPoolTenant([[[{ n: 7 }]]]);

      await expect(marcarArchivadoGiro(poolTenant, ahora)).rejects.toThrow(ErrorArchivoGiroYaPendiente);
      expect(poolTenant.query).toHaveBeenCalledTimes(1);
    });
  });

  describe('restaurarArchivadoGiro', () => {
    test('restaura TODAS las tablas archivables y regresa cuántas filas volvieron a quedar activas', async () => {
      const conteosEsperados = {};
      const resultadosUpdate = TABLAS_ARCHIVABLES.map((tabla, i) => {
        const n = (i + 1) * 5;
        conteosEsperados[tabla] = n;
        return [{ affectedRows: n }];
      });
      const poolTenant = mockPoolTenant(resultadosUpdate);

      const conteos = await restaurarArchivadoGiro(poolTenant);

      expect(conteos).toEqual(conteosEsperados);
      const llamadas = poolTenant.query.mock.calls.map((c) => c[0]);
      for (const tabla of TABLAS_ARCHIVABLES) {
        expect(llamadas.some((q) => q.includes(`UPDATE ${tabla} SET archivado_giro_en = NULL`))).toBe(true);
      }
    });
  });

  describe('marcarEstadoArchivoGiroEnControl / limpiarEstadoArchivoGiroEnControl', () => {
    test('marcar: escribe giro_anterior_archivado + giro_archivo_en, limpia el aviso de purga previo', async () => {
      const poolControl = { query: jest.fn().mockResolvedValue([{}]) };
      obtenerPoolControl.mockReturnValue(poolControl);

      await marcarEstadoArchivoGiroEnControl('panaderia-prueba', 'farmacia', ahora);

      expect(poolControl.query).toHaveBeenCalledWith(expect.stringContaining('giro_anterior_archivado = ?'), [
        'farmacia',
        ahora,
        'panaderia-prueba',
      ]);
    });

    test('limpiar: pone las 3 columnas en NULL para ese slug', async () => {
      const poolControl = { query: jest.fn().mockResolvedValue([{}]) };
      obtenerPoolControl.mockReturnValue(poolControl);

      await limpiarEstadoArchivoGiroEnControl('panaderia-prueba');

      expect(poolControl.query).toHaveBeenCalledWith(expect.stringContaining('giro_anterior_archivado = NULL'), [
        'panaderia-prueba',
      ]);
    });
  });

  describe('contarCxcPendiente', () => {
    test('cuenta solo pendientes sin archivar', async () => {
      const poolTenant = mockPoolTenant([[[{ n: 3 }]]]);
      expect(await contarCxcPendiente(poolTenant)).toBe(3);
      const sql = poolTenant.query.mock.calls[0][0];
      expect(sql).toMatch(/estado_pago = 'pendiente'/);
      expect(sql).toMatch(/archivado_giro_en IS NULL/);
    });
  });

  describe('exportarCxcPendienteCSV', () => {
    test('genera CSV con BOM, solo pendientes sin archivar, saldo calculado', async () => {
      const poolTenant = mockPoolTenant([
        [
          [
            {
              numero_compra: 'V-001',
              concepto: 'Corte y color',
              nombre_cliente_manual: 'Juana Pérez',
              email: null,
              total: '500.00',
              monto_cobrado: '200.00',
              fecha_vencimiento: '2027-02-01',
              creado_en: '2027-01-01 10:00:00',
            },
          ],
        ],
      ]);

      const csv = await exportarCxcPendienteCSV(poolTenant);

      expect(csv.charCodeAt(0)).toBe(0xfeff);
      expect(csv).toContain('Folio,Concepto,Cliente,Correo,Total,Cobrado,Saldo,Vence,Registrada');
      expect(csv).toContain('V-001,Corte y color,Juana Pérez,,500,200,300,2027-02-01');
      const sql = poolTenant.query.mock.calls[0][0];
      expect(sql).toMatch(/estado_pago = 'pendiente'/);
      expect(sql).toMatch(/archivado_giro_en IS NULL/);
    });

    test('un cliente escribe texto con coma en el nombre: se envuelve en comillas, nunca rompe el CSV', async () => {
      const poolTenant = mockPoolTenant([
        [
          [
            {
              numero_compra: 'V-002',
              concepto: 'Servicio',
              nombre_cliente_manual: 'Pérez, Juan',
              email: 'a@b.com',
              total: '100.00',
              monto_cobrado: '0.00',
              fecha_vencimiento: null,
              creado_en: '2027-01-01 10:00:00',
            },
          ],
        ],
      ]);

      const csv = await exportarCxcPendienteCSV(poolTenant);

      expect(csv).toContain('"Pérez, Juan"');
    });
  });
});
