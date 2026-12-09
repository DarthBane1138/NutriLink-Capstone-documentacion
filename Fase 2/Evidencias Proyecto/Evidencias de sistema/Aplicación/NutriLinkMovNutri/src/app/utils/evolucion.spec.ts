import { RegistroAntropometria } from './antropometria';
import { fechasConPliegues, imcDe, seriesEvolucion } from './evolucion';

describe('evolución', () => {
  const registro = (fecha: string, peso: number, talla: number, pliegues: (number | null)[]): RegistroAntropometria => ({
    fecha, peso_kg: peso, talla_cm: talla, circunferencia_cintura_cm: null, perimetro_braquial_mm: null,
    pliegue_tricipital_mm: pliegues[0], pliegue_subescapular_mm: pliegues[1], pliegue_suprailiaco_mm: pliegues[2],
    pliegue_bicipital_mm: pliegues[3], perimetro_cefalico_cm: null, posicion_talla: null
  });

  // Como los entrega la API: de la más reciente a la más antigua
  const REGISTROS = [
    registro('2026-11-08', 62, 160, [23, 20, 18, 10]),
    registro('2026-11-07', 63, 160, [23, 20, null, 10]),
    registro('2025-12-31T00:00:00.000Z', 64.5, 161, [null, null, null, null])
  ];

  it('ordena de la más antigua a la más reciente y calcula el IMC con dos decimales', () => {
    const serie = seriesEvolucion(REGISTROS);
    expect(serie.fechas).toEqual(['2025-12-31', '2026-11-07', '2026-11-08']);
    expect(serie.etiquetas).toEqual(['31-12-25', '07-11-26', '08-11-26']);
    expect(serie.peso).toEqual([64.5, 63, 62]);
    // 62 kg y 160 cm dan 24,21875
    expect(serie.imc[2]).toBe(24.22);
    expect(seriesEvolucion([]).fechas).toEqual([]);
  });

  it('el % de grasa solo se pide en las fechas con los cuatro pliegues', () => {
    expect(fechasConPliegues(REGISTROS)).toEqual(['2026-11-08']);
  });

  it('sin peso o talla válidos no hay IMC', () => {
    expect(imcDe(62, 0)).toBeNull();
    expect(imcDe(null, 160)).toBeNull();
    expect(imcDe('62.0', '160.0')).toBe(24.22);
  });
});
