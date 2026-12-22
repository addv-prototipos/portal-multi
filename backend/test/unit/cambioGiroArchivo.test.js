// Pruebas de backend/utils/cambioGiroArchivo.js — solo la lógica pura de
// decisión (calcularAccionGiro), sin BD real. Cambio de giro con
// archivado (Arquitectura A), Segmento (a): ventana de 1 año + aviso 3
// días antes.

const { calcularAccionGiro, DIAS_VENTANA_RESTAURACION, DIAS_ANTES_DE_AVISAR } = require('../../utils/cambioGiroArchivo');

function haceDias(dias, desde = new Date('2027-01-01T00:00:00Z')) {
  return new Date(desde.getTime() - dias * 24 * 60 * 60 * 1000);
}

describe('utils/cambioGiroArchivo.js', () => {
  describe('calcularAccionGiro', () => {
    const ahora = new Date('2027-01-01T00:00:00Z');

    test('sin giro_archivo_en: no hay nada que archivar, "ninguna"', () => {
      expect(calcularAccionGiro({ giroArchivoEn: null, avisoPurgaEnviadoEn: null }, ahora)).toBe('ninguna');
    });

    test('recién archivado (hace 1 día): "ninguna"', () => {
      const accion = calcularAccionGiro({ giroArchivoEn: haceDias(1, ahora), avisoPurgaEnviadoEn: null }, ahora);
      expect(accion).toBe('ninguna');
    });

    test(`justo antes del umbral de aviso (${DIAS_VENTANA_RESTAURACION - DIAS_ANTES_DE_AVISAR - 1} días): "ninguna"`, () => {
      const dias = DIAS_VENTANA_RESTAURACION - DIAS_ANTES_DE_AVISAR - 1;
      const accion = calcularAccionGiro({ giroArchivoEn: haceDias(dias, ahora), avisoPurgaEnviadoEn: null }, ahora);
      expect(accion).toBe('ninguna');
    });

    test(`en el umbral de aviso (${DIAS_VENTANA_RESTAURACION - DIAS_ANTES_DE_AVISAR} días) sin aviso previo: "avisar"`, () => {
      const dias = DIAS_VENTANA_RESTAURACION - DIAS_ANTES_DE_AVISAR;
      const accion = calcularAccionGiro({ giroArchivoEn: haceDias(dias, ahora), avisoPurgaEnviadoEn: null }, ahora);
      expect(accion).toBe('avisar');
    });

    test('en el umbral de aviso pero YA se envió antes: "ninguna" (no reenvía)', () => {
      const dias = DIAS_VENTANA_RESTAURACION - DIAS_ANTES_DE_AVISAR;
      const accion = calcularAccionGiro(
        { giroArchivoEn: haceDias(dias, ahora), avisoPurgaEnviadoEn: haceDias(0, ahora) },
        ahora
      );
      expect(accion).toBe('ninguna');
    });

    test(`justo antes del año (${DIAS_VENTANA_RESTAURACION - 1} días), con aviso ya enviado: sigue "ninguna"`, () => {
      const dias = DIAS_VENTANA_RESTAURACION - 1;
      const accion = calcularAccionGiro(
        { giroArchivoEn: haceDias(dias, ahora), avisoPurgaEnviadoEn: haceDias(5, ahora) },
        ahora
      );
      expect(accion).toBe('ninguna');
    });

    test(`al cumplirse el año exacto (${DIAS_VENTANA_RESTAURACION} días): "purgar"`, () => {
      const accion = calcularAccionGiro(
        { giroArchivoEn: haceDias(DIAS_VENTANA_RESTAURACION, ahora), avisoPurgaEnviadoEn: haceDias(3, ahora) },
        ahora
      );
      expect(accion).toBe('purgar');
    });

    test('mucho después del año (sin aviso previo, caso borde): "purgar", nunca "avisar"', () => {
      const accion = calcularAccionGiro(
        { giroArchivoEn: haceDias(DIAS_VENTANA_RESTAURACION + 30, ahora), avisoPurgaEnviadoEn: null },
        ahora
      );
      expect(accion).toBe('purgar');
    });
  });
});
