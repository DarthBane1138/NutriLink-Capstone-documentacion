// La Encuesta de Tendencia de Consumo de la web (tendencia-consumo.js), con sus textos.
// El puntaje, el Índice de Calidad de Alimentación (ICA), lo calcula la API al guardar (utils/scoringEncuesta.js): la app lo muestra.

import { fechaYHoraDelTelefono } from './fechas';
import { numeroONull } from './historial';

export type Dieta = 'omnivoro' | 'vegetariano' | 'vegano';

export type Opcion<T> = {
  valor: T;
  texto: string;
};

export type OpcionDieta = Opcion<Dieta> & {
  descripcion: string;
};

// Las opciones de la web (tendencia-consumo.js:9-36), en su orden
export const DIETAS: OpcionDieta[] = [
  { valor: 'omnivoro', texto: 'Omnívoro', descripcion: 'Carnes, pescado, lácteos, huevos y vegetales' },
  { valor: 'vegetariano', texto: 'Vegetariano', descripcion: 'Vegetales, lácteos y/o huevos, sin carne ni pescado' },
  { valor: 'vegano', texto: 'Vegano', descripcion: 'Exclusivamente alimentos de origen vegetal' }
];

export const OTRAS_DIETAS: Opcion<string>[] = [
  { valor: 'mediterranea', texto: 'Mediterránea' },
  { valor: 'bajo_carbohidratos', texto: 'Baja en carbohidratos / Paleo / Keto' },
  { valor: 'sin_gluten', texto: 'Sin gluten' },
  { valor: 'sin_lactosa', texto: 'Sin lactosa' },
  { valor: 'bajo_sodio', texto: 'Baja en sodio' },
  { valor: 'ayuno_intermitente', texto: 'Ayuno intermitente' }
];

export const MULTIVITAMINICO: Opcion<number>[] = [
  { valor: 0, texto: 'No' },
  { valor: 1, texto: 'Sí, 1-2 días/semana' },
  { valor: 2, texto: 'Sí, 3-5 días/semana' },
  { valor: 3, texto: 'Sí, todos los días' }
];

export const SUPLEMENTOS: Opcion<string>[] = [
  { valor: 'b12', texto: 'Vitamina B12' },
  { valor: 'vitamina_d_calcio', texto: 'Vitamina D / Calcio' },
  { valor: 'hierro', texto: 'Hierro' },
  { valor: 'omega3', texto: 'Omega-3' },
  { valor: 'magnesio_zinc', texto: 'Magnesio / Zinc' },
  { valor: 'probioticos', texto: 'Probióticos' },
  { valor: 'proteina_polvo', texto: 'Proteína en polvo' }
];

// Los nombres de los grupos (tendencia-consumo.js:37-44). Como en la web, un grupo que no está aquí se muestra con su código.
const GRUPOS: Record<string, string> = {
  frutas_verduras: 'Frutas, verduras y hortalizas',
  legumbres_proteina_vegetal: 'Legumbres y proteína vegetal',
  lacteos: 'Lácteos y sustitutos vegetales',
  carnes_huevos: 'Carnes y huevos',
  cereales: 'Cereales, granos y tubérculos',
  ultraprocesados_grasas: 'Ultraprocesados, bebidas azucaradas y grasas'
};

// El texto corto de cada botón, por su índice (tendencia-consumo.js:46). La etiqueta completa viene de la base.
const FRECUENCIAS_CORTAS = ['Nunca o <1/mes', '1-3/mes', '1/sem', '2-4/sem', '5-6/sem', '1/día', '2-3/día', '4-5/día', '6+/día'];

// Un alimento de la encuesta, como lo entrega la API: ya viene en el orden de la base
export type AlimentoEncuesta = {
  id_alimento: number;
  codigo: string;
  nombre: string;
  grupo: string;
  porcion_referencia: string;
};

// Una frecuencia de la base: 0 es «Nunca o menos de 1 vez al mes», y 8, «6 o más veces al día»
export type FrecuenciaConsumo = {
  indice: number;
  etiqueta: string;
};

// La frecuencia con el texto de su botón
export type OpcionFrecuencia = FrecuenciaConsumo & {
  texto: string;
};

// Lo respondido: el índice de la frecuencia elegida, por el id del alimento
export type Respuestas = Record<number, number>;

export type PasoEncuesta = 'dieta' | 'cargando' | 'grupo' | 'suplementos' | 'resultado';

// Lo que envía la web (tendencia-consumo.js:227-234)
export type CuerpoEncuesta = {
  id_paciente: number;
  dieta: Dieta;
  otra_dieta: string[];
  multivitaminico_frecuencia: number;
  suplemento: string[];
  respuesta: { id_alimento: number; frecuencia: number }[];
};

// Lo que responde la API al guardar. Las alertas no se guardan: solo llegan aquí.
export type ResultadoEncuesta = {
  puntaje: number;
  categoria: string;
  alertas: string[];
};

// Los colores de Ionic que usa la categoría
export type ColorCategoria = 'success' | 'warning' | 'danger';

// Una encuesta anterior, como la entrega la API: solo su resumen, sin las respuestas ni las alertas.
// La fecha es un instante en UTC; el puntaje, un numeric de la base, llega como texto ('55.00') o null.
export type SesionEncuesta = {
  id_sesion: number;
  fecha: string;
  dieta: string;
  otra_dieta: string[] | null;
  suplemento: string[] | null;
  puntaje_total: string | number | null;
  categoria: string | null;
};

// Una fila de «Historial de encuestas», lista para mostrar
export type FilaHistorial = {
  id: number;
  fecha: string;          // '8 de noviembre de 2026, 21:30', en la hora del teléfono
  dieta: string;          // 'Omnívoro'
  puntaje: string;        // '55', o '—' si no se calculó
  categoria: string;      // 'Necesita Mejoras', o 'Sin calcular'
  color: ColorCategoria | 'medium';
  otras: string;          // 'Sin gluten, Sin lactosa', o 'Ninguna'
  suplementos: string;    // 'Vitamina B12, Omega-3', o 'Ninguno'
};

// El arco del círculo del resultado, como en la web: un radio de 54 en un dibujo de 140 × 140
export type ArcoPuntaje = {
  circunferencia: number;
  desplazamiento: number;
};

const RADIO_ARCO = 54;

// Como la web: los grupos en el orden en que aparecen sus alimentos, sin repetirse
export function gruposEnOrden(alimentos: AlimentoEncuesta[]): string[] {
  return [...new Set(alimentos.map(alimento => alimento.grupo))];
}

export function nombreDeGrupo(grupo: string): string {
  return GRUPOS[grupo] ?? grupo;
}

// Como la web: el texto corto del índice y, si no lo tiene, la etiqueta de la base
export function opcionesDeFrecuencia(frecuencias: FrecuenciaConsumo[]): OpcionFrecuencia[] {
  return frecuencias.map(frecuencia => ({ ...frecuencia, texto: FRECUENCIAS_CORTAS[frecuencia.indice] ?? frecuencia.etiqueta }));
}

// Los alimentos de la lista que todavía no tienen frecuencia
export function faltantesDelGrupo(alimentos: AlimentoEncuesta[], respuestas: Respuestas): number {
  return alimentos.filter(alimento => respuestas[alimento.id_alimento] === undefined).length;
}

// Lo que dice la app mientras «Continuar» no se puede tocar. Vacío si no falta nada.
export function textoFaltantes(faltan: number): string {
  if (faltan <= 0) {
    return '';
  }
  return faltan === 1 ? 'Falta 1 alimento por responder.' : `Faltan ${faltan} alimentos por responder.`;
}

// Como la web: al cambiar de dieta, se descartan las respuestas de los alimentos que ya no aplican
export function respuestasQueAplican(respuestas: Respuestas, alimentos: AlimentoEncuesta[]): Respuestas {
  const vigentes = new Set(alimentos.map(alimento => alimento.id_alimento));
  return Object.fromEntries(Object.entries(respuestas).filter(([id]) => vigentes.has(Number(id))));
}

// La barra de la web (tendencia-consumo.js:78-85): los pasos hechos sobre el total, con un mínimo de 8 %.
// El total es el tipo de alimentación, un paso por grupo y la suplementación.
export function avanceEncuesta(paso: PasoEncuesta, indiceGrupo: number, totalGrupos: number): number {
  if (paso === 'resultado') {
    return 100;
  }
  const total = 2 + Math.max(totalGrupos, 1);
  let hechos = 0;
  if (paso === 'grupo') {
    hechos = 1 + indiceGrupo;
  } else if (paso === 'suplementos') {
    hechos = 1 + totalGrupos;
  }
  return Math.max(8, Math.round((hechos / total) * 100));
}

// Lo que envía la web. Las otras dietas y los suplementos van en el orden de sus listas, y las respuestas, en el de la encuesta.
export function cuerpoEncuesta(
  idPaciente: number, dieta: Dieta, otras: string[], multivitaminico: number, suplementos: string[],
  alimentos: AlimentoEncuesta[], respuestas: Respuestas
): CuerpoEncuesta {
  return {
    id_paciente: idPaciente,
    dieta,
    otra_dieta: OTRAS_DIETAS.map(opcion => opcion.valor).filter(valor => otras.includes(valor)),
    multivitaminico_frecuencia: multivitaminico,
    suplemento: SUPLEMENTOS.map(opcion => opcion.valor).filter(valor => suplementos.includes(valor)),
    respuesta: alimentos
      .filter(alimento => respuestas[alimento.id_alimento] !== undefined)
      .map(alimento => ({ id_alimento: alimento.id_alimento, frecuencia: respuestas[alimento.id_alimento] }))
  };
}

// Los colores de la web (tendencia-consumo.js:251-255): Excelente y Buena en verde, Necesita Mejoras en amarillo y lo demás en rojo
export function colorDeCategoria(categoria: string | null | undefined): ColorCategoria {
  if (categoria === 'Excelente' || categoria === 'Buena') {
    return 'success';
  }
  return categoria === 'Necesita Mejoras' ? 'warning' : 'danger';
}

// La API redondea a dos decimales; con coma, como en el resto de la app
export function puntajeTexto(puntaje: number): string {
  return puntaje.toLocaleString('es-CL', { maximumFractionDigits: 2 });
}

// El historial de la web (tendencia-consumo.js:295-326), en el orden de la API: de la más reciente a la más antigua.
// Sin puntaje, «Sin calcular» y un punto gris, como allá. La web muestra los códigos ('sin_gluten'); aquí, sus nombres.
export function filasHistorial(sesiones: SesionEncuesta[]): FilaHistorial[] {
  return sesiones.map(sesion => {
    const puntaje = numeroONull(sesion.puntaje_total);
    const categoria = sesion.categoria || 'Sin calcular';
    const otras = (sesion.otra_dieta ?? []).map(valor => textoDe(OTRAS_DIETAS, valor));
    const suplementos = (sesion.suplemento ?? []).map(valor => textoDe(SUPLEMENTOS, valor));
    return {
      id: sesion.id_sesion,
      fecha: fechaYHoraDelTelefono(sesion.fecha),
      dieta: textoDe(DIETAS, sesion.dieta),
      puntaje: puntaje === null ? '—' : puntajeTexto(puntaje),
      categoria,
      color: puntaje === null ? 'medium' : colorDeCategoria(categoria),
      otras: otras.length > 0 ? otras.join(', ') : 'Ninguna',
      suplementos: suplementos.length > 0 ? suplementos.join(', ') : 'Ninguno'
    };
  });
}

// La parte del círculo que se pinta: el puntaje sobre 100, entre 0 y 100
export function arcoDelPuntaje(puntaje: number): ArcoPuntaje {
  const circunferencia = 2 * Math.PI * RADIO_ARCO;
  const fraccion = Math.max(0, Math.min(100, puntaje)) / 100;
  return { circunferencia, desplazamiento: circunferencia * (1 - fraccion) };
}

// El nombre de un código de la lista; si no está, el código tal cual
function textoDe(opciones: Opcion<string>[], valor: string): string {
  return opciones.find(opcion => opcion.valor === valor)?.texto ?? valor;
}
