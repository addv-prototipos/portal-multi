// Pruebas de backend/utils/cambioGiroOrquestador.js — Segmento (e):
// orquesta (b)/(c)/(d) según la especificación cerrada. Mockea los 3
// módulos hijos (ya probados por separado en sus propios archivos) para
// probar solo la DECISIÓN de este orquestador.

jest.mock('../../utils/cambioGiroLimpieza', () => ({
  contarImpactoBorradoDefinitivo: jest.fn(),
  ejecutarBorradoDefinitivoGiro: jest.fn(),
}));
jest.mock('../../utils/cambioGiroFactura', () => ({
  contarTicketsPendientes: jest.fn(),
  fraseConfirmacionValida: jest.fn(),
  forzarEliminarTicketsPendientes: jest.fn(),
}));
jest.mock('../../utils/cambioGiroArchivado', () => ({
  marcarArchivadoGiro: jest.fn(),
  restaurarArchivadoGiro: jest.fn(),
  marcarEstadoArchivoGiroEnControl: jest.fn(),
  limpiarEstadoArchivoGiroEnControl: jest.fn(),
  contarCxcPendiente: jest.fn(),
}));
jest.mock('../../utils/cambioGiroArchivo', () => ({ DIAS_VENTANA_RESTAURACION: 365 }));

const limpieza = require('../../utils/cambioGiroLimpieza');
const factura = require('../../utils/cambioGiroFactura');
const archivado = require('../../utils/cambioGiroArchivado');
const {
  ErrorArchivoGiroPendienteOtroGiro,
  ErrorFacturasPendientesBloquean,
  tenantTieneDatosReales,
  dentroDeVentanaRestauracion,
  evaluarImpactoCambioGiro,
  ejecutarCambioGiroConImpacto,
} = require('../../utils/cambioGiroOrquestador');

const ahora = new Date('2027-01-01T00:00:00Z');

function mockPoolTenant(resultadosPorQuery) {
  let indice = 0;
  return { query: jest.fn(() => Promise.resolve(resultadosPorQuery[indice++] || [[]])) };
}

function haceDias(dias) {
  return new Date(ahora.getTime() - dias * 24 * 60 * 60 * 1000);
}

describe('utils/cambioGiroOrquestador.js', () => {
  afterEach(() => jest.clearAllMocks());

  describe('tenantTieneDatosReales', () => {
    test('true si cualquiera de las 3 tablas tiene filas activas', async () => {
      const poolTenant = mockPoolTenant([[[{ productos: 0, ordenes: 0, movimientos: 1 }]]]);
      expect(await tenantTieneDatosReales(poolTenant)).toBe(true);
    });
    test('false si las 3 están en cero', async () => {
      const poolTenant = mockPoolTenant([[[{ productos: 0, ordenes: 0, movimientos: 0 }]]]);
      expect(await tenantTieneDatosReales(poolTenant)).toBe(false);
    });
  });

  describe('dentroDeVentanaRestauracion', () => {
    test('sin fecha: false', () => expect(dentroDeVentanaRestauracion(null, ahora)).toBe(false));
    test('dentro del año: true', () => expect(dentroDeVentanaRestauracion(haceDias(300), ahora)).toBe(true));
    test('cumplido el año o más: false', () => expect(dentroDeVentanaRestauracion(haceDias(365), ahora)).toBe(false));
  });

  describe('evaluarImpactoCambioGiro', () => {
    test('mismo giro (sin cambio real): disparaCambio=false, sin tocar la BD', async () => {
      const poolTenant = mockPoolTenant([]);
      const r = await evaluarImpactoCambioGiro(
        { poolTenant, giroActual: 'farmacia', nuevoModoVenta: 'farmacia' },
        ahora
      );
      expect(r).toEqual({ disparaCambio: false });
      expect(poolTenant.query).not.toHaveBeenCalled();
    });

    test('giro distinto pero sin datos reales: disparaCambio=false', async () => {
      const poolTenant = mockPoolTenant([[[{ productos: 0, ordenes: 0, movimientos: 0 }]]]);
      const r = await evaluarImpactoCambioGiro(
        { poolTenant, giroActual: 'producto', nuevoModoVenta: 'farmacia' },
        ahora
      );
      expect(r).toEqual({ disparaCambio: false });
    });

    test('con datos, sin archivo pendiente: trae impacto completo (b) + tickets (c)', async () => {
      const poolTenant = mockPoolTenant([[[{ productos: 1, ordenes: 0, movimientos: 0 }]]]);
      limpieza.contarImpactoBorradoDefinitivo.mockResolvedValue({ pedidos: 2, promocionesActivas: 1, notificaciones: 3, productosConImagen: 1 });
      factura.contarTicketsPendientes.mockResolvedValue(4);
      archivado.contarCxcPendiente.mockResolvedValue(2);

      const r = await evaluarImpactoCambioGiro(
        { poolTenant, giroActual: 'farmacia', nuevoModoVenta: 'salon', estadoControl: null },
        ahora
      );

      expect(r).toEqual({
        disparaCambio: true,
        esRestauracion: false,
        bloqueadoPorArchivoPendiente: false,
        impactoBorrado: { pedidos: 2, promocionesActivas: 1, notificaciones: 3, productosConImagen: 1 },
        ticketsPendientes: 4,
        cxcPendiente: 2,
      });
    });

    test('con archivo pendiente Y se elige EXACTO el giro archivado dentro de la ventana: es restauración', async () => {
      const poolTenant = mockPoolTenant([[[{ productos: 1, ordenes: 0, movimientos: 0 }]]]);
      const estadoControl = { giro_anterior_archivado: 'farmacia', giro_archivo_en: haceDias(10) };

      const r = await evaluarImpactoCambioGiro(
        { poolTenant, giroActual: 'salon', nuevoModoVenta: 'farmacia', estadoControl },
        ahora
      );

      expect(r).toEqual({ disparaCambio: true, esRestauracion: true, giroAnterior: 'farmacia', archivadoEn: estadoControl.giro_archivo_en });
    });

    test('con archivo pendiente pero se elige un giro DISTINTO al archivado: bloqueado', async () => {
      const poolTenant = mockPoolTenant([[[{ productos: 1, ordenes: 0, movimientos: 0 }]]]);
      const estadoControl = { giro_anterior_archivado: 'farmacia', giro_archivo_en: haceDias(10) };

      const r = await evaluarImpactoCambioGiro(
        { poolTenant, giroActual: 'salon', nuevoModoVenta: 'eventos', estadoControl },
        ahora
      );

      expect(r).toEqual({ disparaCambio: true, bloqueadoPorArchivoPendiente: true, giroAnterior: 'farmacia', archivadoEn: estadoControl.giro_archivo_en });
    });

    test('BUG REAL encontrado en prueba funcional: archivo pendiente con CERO datos activos (justo después de archivar) sigue bloqueando — nunca cae a "sin datos reales"', async () => {
      // tenantTieneDatosReales() JAMÁS debe llamarse aquí — si lo hace, el
      // mock vacío (mockPoolTenant([])) revienta y el test falla, dejando
      // claro que se volvió a romper el orden del check.
      const poolTenant = mockPoolTenant([]);
      const estadoControl = { giro_anterior_archivado: 'farmacia', giro_archivo_en: haceDias(10) };

      const r = await evaluarImpactoCambioGiro(
        { poolTenant, giroActual: 'salon', nuevoModoVenta: 'eventos', estadoControl },
        ahora
      );

      expect(r).toEqual({ disparaCambio: true, bloqueadoPorArchivoPendiente: true, giroAnterior: 'farmacia', archivadoEn: estadoControl.giro_archivo_en });
      expect(poolTenant.query).not.toHaveBeenCalled();
    });

    test('archivo pendiente pero FUERA de la ventana de 1 año: ya no cuenta como restauración (bloqueado igual, no se adivina)', async () => {
      const poolTenant = mockPoolTenant([[[{ productos: 1, ordenes: 0, movimientos: 0 }]]]);
      const estadoControl = { giro_anterior_archivado: 'farmacia', giro_archivo_en: haceDias(400) };

      const r = await evaluarImpactoCambioGiro(
        { poolTenant, giroActual: 'salon', nuevoModoVenta: 'farmacia', estadoControl },
        ahora
      );

      expect(r.bloqueadoPorArchivoPendiente).toBe(true);
    });
  });

  describe('ejecutarCambioGiroConImpacto', () => {
    test('sin disparador: no llama ninguna función destructiva', async () => {
      const poolTenant = mockPoolTenant([]);
      const r = await ejecutarCambioGiroConImpacto(
        { poolTenant, slug: 't1', giroActual: 'farmacia', nuevoModoVenta: 'farmacia' },
        ahora
      );
      expect(r).toEqual({ tipo: 'sin_impacto' });
      expect(limpieza.ejecutarBorradoDefinitivoGiro).not.toHaveBeenCalled();
      expect(archivado.marcarArchivadoGiro).not.toHaveBeenCalled();
    });

    test('archivo pendiente de OTRO giro: lanza ErrorArchivoGiroPendienteOtroGiro, nunca ejecuta nada', async () => {
      const poolTenant = mockPoolTenant([[[{ productos: 1, ordenes: 0, movimientos: 0 }]]]);
      const estadoControl = { giro_anterior_archivado: 'farmacia', giro_archivo_en: haceDias(10) };

      await expect(
        ejecutarCambioGiroConImpacto(
          { poolTenant, slug: 't1', giroActual: 'salon', nuevoModoVenta: 'eventos', estadoControl },
          ahora
        )
      ).rejects.toThrow(ErrorArchivoGiroPendienteOtroGiro);
      expect(limpieza.ejecutarBorradoDefinitivoGiro).not.toHaveBeenCalled();
    });

    test('restauración: llama restaurarArchivadoGiro + limpiarEstadoArchivoGiroEnControl, nunca el borrado definitivo', async () => {
      const poolTenant = mockPoolTenant([[[{ productos: 1, ordenes: 0, movimientos: 0 }]]]);
      const estadoControl = { giro_anterior_archivado: 'farmacia', giro_archivo_en: haceDias(10) };
      archivado.restaurarArchivadoGiro.mockResolvedValue({ productos: 3, ordenes_compra: 5, movimientos_inventario: 1 });

      const r = await ejecutarCambioGiroConImpacto(
        { poolTenant, slug: 't1', giroActual: 'salon', nuevoModoVenta: 'farmacia', estadoControl },
        ahora
      );

      expect(r.tipo).toBe('restaurado');
      expect(archivado.restaurarArchivadoGiro).toHaveBeenCalledWith(poolTenant);
      expect(archivado.limpiarEstadoArchivoGiroEnControl).toHaveBeenCalledWith('t1');
      expect(limpieza.ejecutarBorradoDefinitivoGiro).not.toHaveBeenCalled();
      expect(archivado.marcarArchivadoGiro).not.toHaveBeenCalled();
    });

    test('swap normal con tickets pendientes y SIN frase: lanza ErrorFacturasPendientesBloquean, no borra ni archiva nada', async () => {
      const poolTenant = mockPoolTenant([[[{ productos: 1, ordenes: 0, movimientos: 0 }]]]);
      limpieza.contarImpactoBorradoDefinitivo.mockResolvedValue({});
      factura.contarTicketsPendientes.mockResolvedValue(2);
      factura.fraseConfirmacionValida.mockReturnValue(false);

      await expect(
        ejecutarCambioGiroConImpacto(
          { poolTenant, slug: 't1', giroActual: 'farmacia', nuevoModoVenta: 'salon', fraseFacturaPendiente: null },
          ahora
        )
      ).rejects.toThrow(ErrorFacturasPendientesBloquean);
      expect(factura.forzarEliminarTicketsPendientes).not.toHaveBeenCalled();
      expect(limpieza.ejecutarBorradoDefinitivoGiro).not.toHaveBeenCalled();
    });

    test('swap normal con tickets pendientes y CON frase correcta: fuerza el borrado de tickets y continúa con (b)+(d)', async () => {
      const poolTenant = mockPoolTenant([[[{ productos: 1, ordenes: 0, movimientos: 0 }]]]);
      limpieza.contarImpactoBorradoDefinitivo.mockResolvedValue({});
      factura.contarTicketsPendientes.mockResolvedValue(2);
      factura.fraseConfirmacionValida.mockReturnValue(true);
      limpieza.ejecutarBorradoDefinitivoGiro.mockResolvedValue({ pedidos: 1 });
      archivado.marcarArchivadoGiro.mockResolvedValue({ productos: 1 });

      const r = await ejecutarCambioGiroConImpacto(
        { poolTenant, slug: 't1', giroActual: 'farmacia', nuevoModoVenta: 'salon', fraseFacturaPendiente: 'estoy de acuerdo en borrarlo' },
        ahora
      );

      expect(r.tipo).toBe('archivado');
      expect(factura.forzarEliminarTicketsPendientes).toHaveBeenCalledWith({ poolTenant, slug: 't1' }, 'estoy de acuerdo en borrarlo');
      expect(limpieza.ejecutarBorradoDefinitivoGiro).toHaveBeenCalledWith({ poolTenant, slug: 't1' }, ahora);
      expect(archivado.marcarArchivadoGiro).toHaveBeenCalledWith(poolTenant, ahora);
      expect(archivado.marcarEstadoArchivoGiroEnControl).toHaveBeenCalledWith('t1', 'farmacia', ahora);
    });

    test('swap normal SIN tickets pendientes: nunca llama forzarEliminarTicketsPendientes, pero sí borra (b) y archiva (d)', async () => {
      const poolTenant = mockPoolTenant([[[{ productos: 1, ordenes: 0, movimientos: 0 }]]]);
      limpieza.contarImpactoBorradoDefinitivo.mockResolvedValue({});
      factura.contarTicketsPendientes.mockResolvedValue(0);
      limpieza.ejecutarBorradoDefinitivoGiro.mockResolvedValue({});
      archivado.marcarArchivadoGiro.mockResolvedValue({});

      const r = await ejecutarCambioGiroConImpacto(
        { poolTenant, slug: 't1', giroActual: 'farmacia', nuevoModoVenta: 'salon' },
        ahora
      );

      expect(r.tipo).toBe('archivado');
      expect(factura.forzarEliminarTicketsPendientes).not.toHaveBeenCalled();
    });
  });
});
