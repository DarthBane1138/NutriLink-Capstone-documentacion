import { RegistroAntropometria } from './antropometria';
import { numeroONull } from './historial';

// Los gráficos de evolución, como en la web (views.py:137-217): el IMC, el peso y el % de grasa por fecha.
// El peso es lo medido. El IMC lo calcula la app con el peso y la talla, igual que la web y la base.
// El % de grasa es el que guardó la base: la web lo busca en la tabla de medidas, donde no está, y nunca lo muestra.

export type SerieEvolucion = {
  fechas: string[];         // 'YYYY-MM-DD', de la más antigua a la más reciente
  etiquetas: string[];      // '08-11-26', para el eje
  peso: (number | null)[];
  imc: (number | null)[];
};

// Un punto por fecha, de la más antigua a la más reciente. La API las entrega al revés.
export function seriesEvolucion(registros: RegistroAntropometria[]): SerieEvolucion {
  const ordenados = [...registros].sort((a, b) => fechaDe(a).localeCompare(fechaDe(b)));
  return {
    fechas: ordenados.map(fechaDe),
    etiquetas: ordenados.map(registro => etiquetaCorta(fechaDe(registro))),
    peso: ordenados.map(registro => numeroONull(registro.peso_kg)),
    imc: ordenados.map(registro => imcDe(registro.peso_kg, registro.talla_cm))
  };
}

// Las fechas con los cuatro pliegues: solo en ellas la base calcula el % de grasa (Durnin-Womersley y Siri)
export function fechasConPliegues(registros: RegistroAntropometria[]): string[] {
  return registros
    .filter(registro => [
      registro.pliegue_tricipital_mm, registro.pliegue_bicipital_mm, registro.pliegue_suprailiaco_mm, registro.pliegue_subescapular_mm
    ].every(pliegue => (numeroONull(pliegue) ?? 0) > 0))
    .map(fechaDe);
}

// Peso ÷ (talla en metros)², con dos decimales, como fn_calcular_imc de la base
export function imcDe(peso: unknown, talla: unknown): number | null {
  const kilos = numeroONull(peso);
  const centimetros = numeroONull(talla);
  if (kilos === null || centimetros === null || kilos <= 0 || centimetros <= 0) {
    return null;
  }
  return Math.round((kilos / ((centimetros / 100) ** 2)) * 100) / 100;
}

function fechaDe(registro: RegistroAntropometria): string {
  return registro.fecha.split('T')[0];
}

// '2026-11-08' da '08-11-26': cabe en el eje de un teléfono
function etiquetaCorta(fecha: string): string {
  const [anio, mes, dia] = fecha.split('-');
  return anio && mes && dia ? `${dia}-${mes}-${anio.slice(2)}` : fecha;
}
