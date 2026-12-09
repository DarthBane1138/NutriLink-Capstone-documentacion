// La Encuesta Global Subjetiva de la web (encuesta-global-subjetiva.js), con sus textos.
// Lo que vale es lo que calcula la base al guardar (fn_guardar_encuesta_egs): la app repite el cálculo de la web solo para mostrarlo antes.

import { fechaYHoraCivil } from './fechas';
import { numeroONull } from './historial';

export type TipoEgs = 'hospitalizado' | 'hemodialisis' | 'predialisis';

export type OpcionTipo = {
  valor: TipoEgs;
  texto: string;
  descripcion: string;
};

// Los tipos de la web, en su orden (encuesta-global-subjetiva.js:7-11)
export const TIPOS_EGS: OpcionTipo[] = [
  { valor: 'hospitalizado', texto: 'Hospitalizado', descripcion: 'Anamnesis, examen físico y clase elegida. Sin suma.' },
  { valor: 'hemodialisis', texto: 'Hemodiálisis', descripcion: 'Ocho ítems de 1 a 5. El total es la suma.' },
  { valor: 'predialisis', texto: 'Prediálisis', descripcion: 'Historia clínica, signos de 0 a 3 y clase A, B o C.' }
];

// Las respuestas, con las claves de la web. La base las guarda como un JSON: la web escribe los números como texto,
// y la base agrega los que calcula. Por eso se leen con numeroONull y textoOpcion.
export type RespuestasEgs = Record<string, unknown>;

export type OpcionEgs = {
  valor: string;
  texto: string;
};

export type ItemEgs = {
  clave: string;
  titulo: string;
  opciones: OpcionEgs[];
};

// Un campo de las fichas de prediálisis y hospitalizado, en el orden de la web: un número, una opción, varias casillas o un texto.
// Los que no tienen opciones las llevan vacías.
export type TipoCampo = 'numero' | 'opciones' | 'casillas' | 'texto';

export type CampoEgs = {
  tipo: TipoCampo;
  clave: string;
  titulo: string;
  opciones: OpcionEgs[];
  // Los días: sin decimales, como en la web
  entero?: boolean;
};

// Una encuesta guardada, como la entrega la API. La fecha es la hora de Chile, aunque llegue con «Z».
export type EncuestaEgs = {
  id_encuesta: number;
  fecha: string;
  tipo: string;
  respuestas: RespuestasEgs;
  puntaje: number | null;
  resultado: string;
};

export type CalculoPerdida = {
  perdida: number;
  actual: number;
  anterior: number;
  porcentaje: number;
};

// Una línea de la fórmula de la web, con su resultado en negrita
export type LineaFormula = {
  texto: string;
  resultado: string;
};

export type TotalHemodialisis = {
  total: number;
  interpretacion: string;
};

// Los ocho ítems de hemodiálisis, de 1 a 5 (encuesta-global-subjetiva.js:13-22). La pérdida de peso es el primero y se calcula.
const ITEMS_HD: [string, string, string[]][] = [
  ['perdida_peso', 'Pérdida de peso (últimos 6 meses)', ['Ninguna', '< 5%', '5–10%', '10–15%', '> 15%']],
  ['ingesta', 'Cambio de la ingesta alimentaria', ['Ninguna', 'Dieta sólida insuficiente', 'Dieta líquida o moderada', 'Dieta líquida hipocalórica', 'Ayuno']],
  ['sintomas_gi', 'Síntomas gastrointestinales (más de 2 semanas)', ['Ninguna', 'Náusea', 'Vómitos o síntomas moderados', 'Diarrea', 'Anorexia grave']],
  ['funcional', 'Incapacidad funcional', ['Ninguna (o mejoría)', 'Dificultad para la deambulación', 'Dificultad con actividad normal', 'Actividad leve', 'Poca actividad o en cama / silla de ruedas']],
  ['comorbilidad', 'Comorbilidad', ['< 1 año y sin comorbilidad', '1 a 2 años o comorbilidad leve', '2 a 4 años, > 75 años o comorbilidad moderada', '> 4 años o comorbilidad grave', 'Comorbilidades graves y múltiples']],
  ['grasa', 'Pérdida de grasa subcutánea', ['Ninguna', 'Leve', 'Moderada', 'Grave', 'Gravísima']],
  ['musculo', 'Pérdida muscular', ['Ninguna', 'Leve', 'Moderada', 'Grave', 'Gravísima']],
  ['edema', 'Edema / ascitis', ['Ninguna', 'Leve', 'Moderada', 'Grave', 'Gravísima']]
];

// Como la web: cada opción con su número adelante, «3. 5–10%», y el número como valor
export const ITEMS_HEMODIALISIS: ItemEgs[] = ITEMS_HD.map(([clave, titulo, textos]) => ({
  clave,
  titulo,
  opciones: textos.map((texto, indice) => ({ valor: String(indice + 1), texto: `${indice + 1}. ${texto}` }))
}));

// Las opciones de la web, como [valor, texto]
function opciones(lista: [string, string][]): OpcionEgs[] {
  return lista.map(([valor, texto]) => ({ valor, texto }));
}

function numero(clave: string, titulo: string, entero: boolean = false): CampoEgs {
  return { tipo: 'numero', clave, titulo, opciones: [], entero };
}

function eleccion(clave: string, titulo: string, lista: OpcionEgs[]): CampoEgs {
  return { tipo: 'opciones', clave, titulo, opciones: lista };
}

function casillas(clave: string, titulo: string, lista: OpcionEgs[]): CampoEgs {
  return { tipo: 'casillas', clave, titulo, opciones: lista };
}

// Los tres pesos de hemodiálisis y prediálisis (encuesta-global-subjetiva.js:104-111)
export const PESOS: CampoEgs[] = [
  numero('perdida_6m_kg', 'Pérdida de peso de los últimos 6 meses (kg)'),
  numero('peso_habitual_kg', 'Peso habitual (kg)'),
  numero('peso_actual_kg', 'Peso actual (kg)')
];

// Prediálisis (encuesta-global-subjetiva.js:182-251). El cambio porcentual va entre los pesos y el resto: se calcula.
export const CAMBIO_PORCENTUAL: ItemEgs = {
  clave: 'cambio_porcentual',
  titulo: 'Cambio porcentual',
  opciones: opciones([['menor_5', '< 5%'], ['5_10', '5–10%'], ['mayor_10', '> 10%']])
};

export const HISTORIA_PREDIALISIS: CampoEgs[] = [
  eleccion('ultimas_2_semanas', 'Últimas 2 semanas', opciones([['aumento', 'Aumento'], ['sin_cambio', 'Sin cambio'], ['perdida', 'Pérdida']])),
  eleccion('ingesta_cambio', 'Ingesta', opciones([['sin_cambio', 'Sin cambio'], ['cambio', 'Cambio']])),
  numero('ingesta_semanas', 'Duración del cambio (semanas)'),
  casillas('ingesta_tipo', 'Tipo de cambio de ingesta', opciones([
    ['solida_suboptima', 'Dieta sólida subóptima'], ['liquida_completa', 'Dieta completa líquida'],
    ['liquidos_hipocaloricos', 'Líquidos hipocalóricos'], ['hambre', 'Hambre']
  ])),
  casillas('sintomas', 'Síntomas gastrointestinales', opciones([
    ['ninguno', 'Ninguno'], ['nauseas', 'Náuseas'], ['vomitos', 'Vómitos'], ['diarrea', 'Diarrea'], ['anorexia', 'Anorexia']
  ])),
  eleccion('deterioro', 'Deterioro funcional', opciones([['ninguno', 'Ninguno'], ['moderado', 'Moderado'], ['severo', 'Severo']])),
  eleccion('cambio_funcional', 'Cambio funcional en 2 semanas', opciones([
    ['mejora', 'Mejoría'], ['sin_cambio', 'Sin cambio'], ['empeoramiento', 'Empeoramiento']
  ]))
];

const SIGNOS = opciones([['0', '0 Normal'], ['1', '1 Leve'], ['2', '2 Moderada'], ['3', '3 Grave']]);

export const EXPLORACION_PREDIALISIS: CampoEgs[] = [
  eleccion('grasa', 'Pérdida de grasa subcutánea', SIGNOS),
  eleccion('musculo', 'Pérdida de masa muscular', SIGNOS),
  eleccion('edema', 'Edemas', SIGNOS),
  eleccion('ascitis', 'Ascitis', SIGNOS)
];

export const CLASE_PREDIALISIS: CampoEgs[] = [
  eleccion('clase', 'Clasificación global', opciones([
    ['A', 'A. Bien nutrido'], ['B', 'B. Malnutrición leve/moderada'], ['C', 'C. Malnutrición grave']
  ]))
];

// Hospitalizado (encuesta-global-subjetiva.js:253-342). Sí y No se guardan como 'true' y 'false', como en la web.
const SI_NO = opciones([['true', 'Sí'], ['false', 'No']]);

export const ANAMNESIS_HOSPITALIZADO: CampoEgs[] = [
  numero('peso_habitual_kg', 'Peso habitual (kg)'),
  eleccion('perdida_6m', 'Pérdida de peso en 6 meses', opciones([['si', 'Sí'], ['no', 'No'], ['no_sabe', 'No sabe']])),
  numero('cantidad_perdida_kg', 'Cantidad perdida (kg)'),
  numero('porcentaje_perdida', 'Porcentaje de pérdida'),
  eleccion('ultimas_2_semanas', 'Últimas dos semanas', opciones([
    ['continua', 'Continúa perdiendo'], ['estable', 'Estable'], ['subio', 'Subió de peso'], ['no_sabe', 'No sabe']
  ])),
  eleccion('ingesta', 'Ingesta respecto de la habitual', opciones([['sin_alteraciones', 'Sin alteraciones'], ['hubo_alteraciones', 'Hubo alteraciones']])),
  numero('ingesta_dias', 'Hace cuántos días cambió', true),
  eleccion('ingesta_tipo', 'Tipo de dieta', opciones([
    ['solida_menor', 'Sólida en cantidad menor'], ['liquida_completa', 'Líquida completa'],
    ['liquida_incompleta', 'Líquida incompleta'], ['ayuno', 'Ayuno']
  ])),
  eleccion('sintomas_15d', 'Síntomas gastrointestinales por más de 15 días', SI_NO),
  eleccion('vomitos', 'Vómitos', SI_NO),
  eleccion('nauseas', 'Náuseas', SI_NO),
  eleccion('diarrea', 'Diarrea', SI_NO),
  eleccion('falta_apetito', 'Falta de apetito', SI_NO),
  eleccion('funcional', 'Capacidad funcional', opciones([['sin_disfuncion', 'Sin disfunción'], ['con_disfuncion', 'Con disfunción']])),
  numero('funcional_dias', 'Hace cuántos días', true),
  eleccion('funcional_tipo', 'Tipo de disfunción', opciones([
    ['trabajo_suboptimo', 'Trabajo subóptimo'], ['ambulatorio', 'Tratamiento ambulatorio'], ['postrado', 'Postrado en cama']
  ])),
  { tipo: 'texto', clave: 'diagnosticos', titulo: 'Diagnóstico principal', opciones: [] },
  eleccion('estres', 'Demanda metabólica', opciones([['bajo', 'Estrés bajo'], ['moderado', 'Estrés moderado'], ['severo', 'Estrés severo']]))
];

const GRADOS = opciones([['normal', 'Normal'], ['leve', 'Pérdida leve'], ['moderada', 'Pérdida moderada'], ['importante', 'Pérdida importante']]);

export const EXAMEN_HOSPITALIZADO: CampoEgs[] = [
  eleccion('grasa', 'Pérdida de grasa subcutánea', GRADOS),
  eleccion('musculo', 'Pérdida muscular', GRADOS),
  eleccion('edema_tobillos', 'Edema de tobillos', GRADOS),
  eleccion('edema_sacro', 'Edema sacro', GRADOS),
  eleccion('ascitis', 'Ascitis', GRADOS)
];

export const CLASE_HOSPITALIZADO: CampoEgs[] = [
  eleccion('clase', 'Evaluación subjetiva', opciones([
    ['bien_nutrido', 'Bien nutrido'], ['moderado', 'Moderadamente desnutrido o sospecha'], ['grave', 'Gravemente desnutrido']
  ]))
];

// Lo que muestra la web bajo prediálisis y hospitalizado (encuesta-global-subjetiva.js:408-418): el texto de la clase
const CLASES: Record<string, string> = {
  A: 'Bien nutrido',
  B: 'Malnutrición leve/moderada',
  C: 'Malnutrición grave',
  bien_nutrido: 'Bien nutrido',
  moderado: 'Moderadamente desnutrido o sospecha de desnutrición',
  grave: 'Gravemente desnutrido'
};

// La clase elegida, como la muestra la web; null si todavía no se elige
export function claseElegida(respuestas: RespuestasEgs): string | null {
  const clase = textoOpcion(respuestas['clase']);
  return clase === null ? null : (CLASES[clase] ?? clase);
}

export function nombreDeTipo(tipo: string): string {
  return TIPOS_EGS.find(opcion => opcion.valor === tipo)?.texto ?? tipo;
}

// El valor de una opción como texto, para marcarla: la base guarda algunas como número (la pérdida de peso que calcula)
export function textoOpcion(valor: unknown): string | null {
  return valor === null || valor === undefined || valor === '' ? null : String(valor);
}

// Un peso de la web: vacío o negativo no cuenta (encuesta-global-subjetiva.js:64-68)
export function pesoDe(respuestas: RespuestasEgs, clave: string): number | null {
  const numero = numeroONull(respuestas[clave]);
  return numero !== null && numero >= 0 ? numero : null;
}

// La pérdida de los últimos 6 meses, como la web: el peso anterior es el actual más lo perdido,
// y el % es lo perdido sobre el peso anterior, con un decimal
export function calcularPerdida(respuestas: RespuestasEgs): CalculoPerdida | null {
  const perdida = pesoDe(respuestas, 'perdida_6m_kg');
  const actual = pesoDe(respuestas, 'peso_actual_kg');
  if (perdida === null || actual === null) {
    return null;
  }
  const anterior = actual + perdida;
  if (anterior <= 0) {
    return null;
  }
  return { perdida, actual, anterior, porcentaje: Math.round((perdida / anterior) * 1000) / 10 };
}

// El ítem de la pérdida de peso en hemodiálisis, de 1 a 5, como la web y la base
export function categoriaHd(porcentaje: number): number {
  if (porcentaje <= 0) {
    return 1;
  }
  if (porcentaje < 5) {
    return 2;
  }
  if (porcentaje < 10) {
    return 3;
  }
  return porcentaje <= 15 ? 4 : 5;
}

// El cambio porcentual de prediálisis, como la web y la base
export function categoriaPre(porcentaje: number): string {
  if (porcentaje < 5) {
    return 'menor_5';
  }
  return porcentaje <= 10 ? '5_10' : 'mayor_10';
}

// El total de hemodiálisis, de 8 a 40, como la web y la base
export function interpretacionHd(total: number): string {
  if (total === 8) {
    return 'Normal';
  }
  if (total <= 23) {
    return 'Desnutrición leve';
  }
  if (total <= 31) {
    return 'Desnutrición moderada';
  }
  return total <= 39 ? 'Desnutrición grave' : 'Desnutrición gravísima';
}

// La fórmula de la web (encuesta-global-subjetiva.js:113-126), con los números cuando ya se pueden calcular
export function formulaPerdida(calculo: CalculoPerdida | null): LineaFormula[] {
  const generales: LineaFormula[] = [
    { texto: 'Peso anterior = Peso actual + Pérdida de los últimos 6 meses', resultado: '' },
    { texto: '% de pérdida = Pérdida de los últimos 6 meses / Peso anterior × 100', resultado: '' }
  ];
  if (!calculo) {
    return [...generales, { texto: 'El porcentaje aparece al anotar la pérdida de 6 meses y el peso actual.', resultado: '' }];
  }
  const actual = formatoNumero(calculo.actual);
  const perdida = formatoNumero(calculo.perdida);
  const anterior = formatoNumero(calculo.anterior);
  return [
    ...generales,
    { texto: `Peso anterior = ${actual} + ${perdida} = `, resultado: `${anterior} kg` },
    { texto: `% de pérdida = ${perdida} / ${anterior} × 100 = `, resultado: `${formatoNumero(calculo.porcentaje)}%` }
  ];
}

// Como la web: el total aparece cuando el % y los otros siete ítems están completos
export function totalHemodialisis(respuestas: RespuestasEgs): TotalHemodialisis | null {
  const calculo = calcularPerdida(respuestas);
  const elegidos = ITEMS_HEMODIALISIS.slice(1).map(item => Number(respuestas[item.clave]));
  if (!calculo || elegidos.some(valor => !(valor >= 1 && valor <= 5))) {
    return null;
  }
  const total = elegidos.reduce((suma, valor) => suma + valor, 0) + categoriaHd(calculo.porcentaje);
  return { total, interpretacion: interpretacionHd(total) };
}

// Lo que envía la web (encuesta-global-subjetiva.js:370-379): las respuestas y, si ya se puede, el peso anterior,
// el % de pérdida y el ítem calculado. La base vuelve a calcularlos.
export function respuestasParaGuardar(tipo: TipoEgs, respuestas: RespuestasEgs): RespuestasEgs {
  const datos: RespuestasEgs = { ...respuestas };
  const calculo = calcularPerdida(respuestas);
  // En hospitalizado, el % de pérdida se escribe a mano, como en la web
  if (!calculo || tipo === 'hospitalizado') {
    return datos;
  }
  datos['peso_anterior_kg'] = calculo.anterior;
  datos['porcentaje_perdida'] = calculo.porcentaje;
  if (tipo === 'hemodialisis') {
    datos['perdida_peso'] = categoriaHd(calculo.porcentaje);
  } else {
    datos['cambio_porcentual'] = categoriaPre(calculo.porcentaje);
  }
  return datos;
}

// Una opción de «Ver encuesta»
export type OpcionEncuesta = {
  id: number;
  texto: string;
};

// «Ver encuesta», en el orden de la API: de la más reciente a la más antigua. La fecha y la hora de Chile van cortas,
// '11-11-2026 18:32 · Hemodiálisis', porque la lista de Ionic corta con «…» lo que no cabe.
export function opcionesDeEncuestas(encuestas: EncuestaEgs[]): OpcionEncuesta[] {
  return encuestas.map(encuesta => ({ id: encuesta.id_encuesta, texto: `${fechaCorta(encuesta.fecha)} · ${nombreDeTipo(encuesta.tipo)}` }));
}

// El aviso de una encuesta guardada: '11 de noviembre de 2026, 18:32'
export function fechaDeEncuesta(encuesta: Pick<EncuestaEgs, 'fecha'>): string {
  return fechaYHoraCivil(encuesta.fecha);
}

// El resultado como lo muestra la web: 'Desnutrición leve · 17 puntos', o solo la clase si no hay suma
export function textoResultado(encuesta: Pick<EncuestaEgs, 'resultado' | 'puntaje'>): string {
  const puntaje = numeroONull(encuesta.puntaje);
  return puntaje === null ? encuesta.resultado : `${encuesta.resultado} · ${puntaje} puntos`;
}

// La hora de Chile, leída del texto como en fechaYHoraCivil: '2026-11-11T18:32:00.000Z' da '11-11-2026 18:32'
function fechaCorta(texto: string): string {
  const partes = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}:\d{2})/.exec(texto ?? '');
  return partes ? `${partes[3]}-${partes[2]}-${partes[1]} ${partes[4]}` : '—';
}

function formatoNumero(numero: number): string {
  return numero.toLocaleString('es-CL', { maximumFractionDigits: 1 });
}
