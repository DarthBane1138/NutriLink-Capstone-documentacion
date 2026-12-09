import { decimal } from './antropometria';
import { numeroONull } from './historial';

// El requerimiento de menor de 18 y la prescripción de fórmula, como en la web
// (metricas.html:212-329 y pediatria.js:367-478 y :646-797). Todo lo calcula la base; la app arma lo que se envía
// y muestra la fórmula como texto.

export type MetodoEnergia = 'kcal_kg' | 'butte' | 'fao_polinomio' | 'schofield';

// Los valores que acepta la base para la actividad del menor de 18
export type ActividadPediatrica = 'leve' | 'moderada' | 'vigorosa';

// Las opciones de la web, en su orden
export const METODOS_ENERGIA: { valor: MetodoEnergia; etiqueta: string }[] = [
  { valor: 'kcal_kg', etiqueta: 'kcal/kg' },
  { valor: 'butte', etiqueta: 'Butte (menor de 1 año)' },
  { valor: 'fao_polinomio', etiqueta: 'FAO polinomio' },
  { valor: 'schofield', etiqueta: 'Schofield' }
];

export const TIPOS_PESO = [
  { valor: 'real', etiqueta: 'Peso real' },
  { valor: 'ideal_edad', etiqueta: 'Ideal para la edad' },
  { valor: 'ideal_talla', etiqueta: 'Ideal para la talla' }
];

// Sin especificar va como null
export const ALIMENTACIONES = [
  { valor: 'lme', etiqueta: 'Lactancia materna exclusiva' },
  { valor: 'formula', etiqueta: 'Fórmula' },
  { valor: 'mixta', etiqueta: 'Mixta' },
  { valor: 'familiar', etiqueta: 'Familiar' }
];

export const ESTADOS_INICIALES = [
  { valor: 'bajo_peso', etiqueta: 'Bajo peso' },
  { valor: 'normal', etiqueta: 'Normal' },
  { valor: 'sobrepeso', etiqueta: 'Sobrepeso' },
  { valor: 'obesidad', etiqueta: 'Obesidad' }
];

export const TIPOS_FORMULA = [
  { valor: 'inicio', etiqueta: 'Inicio' },
  { valor: 'continuacion', etiqueta: 'Continuación' },
  { valor: 'lpf', etiqueta: 'LPF' },
  { valor: 'purita_cereal', etiqueta: 'Purita cereal' },
  { valor: 'especial', etiqueta: 'Especial' }
];

// Una fila de calculos_pediatria, como la entrega la API. Las columnas numeric llegan como texto, por ejemplo '18.50'.
// No guarda la ganancia ni el estado nutricional inicial: al volver, esos campos quedan vacíos, como en la web.
export type CalculoPediatrico = {
  fecha: string;
  grupo_etario: string | null;
  metodo_energia: string | null;
  tipo_peso: string | null;
  peso_usado_kg: number | string | null;
  tipo_alimentacion: string | null;
  actividad: string | null;
  get_kcal: number | null;
  kcal_crecimiento: number | null;
  kcal_extra_embarazo: number | null;
  requerimiento_kcal: number | null;
  prot_g_kg: number | string | null;
  prot_porc_vct: number | string | null;
  prot_g_dia: number | string | null;
  lip_porc_vct: number | string | null;
  lip_g_dia: number | string | null;
  cho_porc_vct: number | string | null;
  cho_g_dia: number | string | null;
  fibra_g: number | string | null;
  agua_ml: number | null;
  suplemento_sugerido: string | null;
  notas: string | null;
};

export type FormularioPediatrico = {
  metodo: MetodoEnergia;
  tipo_peso: string;
  alimentacion: string | null;
  ganancia_g_dia: number | null;
  estado_inicial: string | null;
  kcal_kg: number | null;   // el factor de kcal/kg, editable de 13 a 131 meses
};

export type CuerpoCalculosPediatria = {
  pacienteId: number;
  fecha: string;
  metodoEnergia: MetodoEnergia;
  tipoPeso: string;
  tipoAlimentacion: string | null;
  actividad: ActividadPediatrica;
  gananciaGDia: number | null;
  enInicial: string | null;
  kcalKg: number | null;
};

// Una fila de prescripcion_formula, como la entrega la API. kcal_100ml es numeric: llega como texto.
export type PrescripcionFormula = {
  fecha: string;
  tipo_formula: string | null;
  kcal_100ml: number | string | null;
  volumen_dia_ml: number | null;
  tomas_dia: number | null;
  volumen_toma_ml: number | null;
  preparacion: string | null;
  indicacion_medica: boolean | null;
};

export type FormularioFormula = {
  tipo: string | null;
  kcal_100ml: number | null;
  tomas_dia: number | null;
  indicacion_medica: boolean;
  preparacion: string;
};

export type CuerpoFormula = {
  pacienteId: number;
  fecha: string;
  tipoFormula: string;
  kcal100ml: number;
  tomasDia: number | null;
  preparacion: string | null;
  indicacionMedica: boolean;
};

export type FilaResultado = {
  nombre: string;
  valor: string;
};

// El factor OMS 2004 de la web (pediatria.js:646-657), en kcal por kilo. Bajo los 72 meses no cambia con la actividad.
type Columna = { M: number; F: number };
const TRAMOS_OMS_2004: { desde: number; hasta: number; factor?: Columna; leve?: Columna; moderada?: Columna; intensa?: Columna }[] = [
  { desde: 13, hasta: 25, factor: { M: 82, F: 80 } },
  { desde: 25, hasta: 37, factor: { M: 84, F: 81 } },
  { desde: 37, hasta: 49, factor: { M: 80, F: 77 } },
  { desde: 49, hasta: 61, factor: { M: 77, F: 74 } },
  { desde: 61, hasta: 72, factor: { M: 74, F: 72 } },
  { desde: 72, hasta: 84, leve: { M: 62, F: 59 }, moderada: { M: 73, F: 69 }, intensa: { M: 84, F: 80 } },
  { desde: 84, hasta: 96, leve: { M: 60, F: 57 }, moderada: { M: 71, F: 67 }, intensa: { M: 81, F: 77 } },
  { desde: 96, hasta: 108, leve: { M: 59, F: 54 }, moderada: { M: 69, F: 64 }, intensa: { M: 79, F: 73 } },
  { desde: 108, hasta: 120, leve: { M: 56, F: 52 }, moderada: { M: 67, F: 61 }, intensa: { M: 76, F: 70 } },
  { desde: 120, hasta: 132, leve: { M: 55, F: 49 }, moderada: { M: 65, F: 58 }, intensa: { M: 74, F: 66 } }
];

// Con los nombres con tilde. Un código que no está aquí se muestra sin guiones bajos.
const GRUPOS_ETARIOS: Record<string, string> = {
  recien_nacido: 'recién nacido',
  lactante_menor: 'lactante menor',
  lactante_mayor: 'lactante mayor',
  preescolar_menor: 'preescolar menor',
  preescolar_mayor: 'preescolar mayor'
};

// La edad en meses, con decimales, hasta esa fecha, como la web (pediatria.js:659-672):
// los meses de calendario más los días que sobran ÷ 30,4375. Antes de nacer o sin fecha, null.
export function mesesEnFecha(nacimiento: string | null | undefined, fecha: string): number | null {
  const nace = leerFecha(nacimiento);
  const dia = leerFecha(fecha);
  if (!nace || !dia || fecha.slice(0, 10) < (nacimiento ?? '').slice(0, 10)) {
    return null;
  }
  const meses = (dia.anio - nace.anio) * 12 + (dia.mes - nace.mes);
  return Math.max(0, meses + (dia.dia - nace.dia) / 30.4375);
}

// Como la web (pediatria.js:674-684): el nivel 6 es vigorosa, el 5 moderada y del 1 al 4 leve
export function actividadPediatrica(idNivel: number | null): ActividadPediatrica | null {
  if (idNivel === 6) {
    return 'vigorosa';
  }
  if (idNivel === 5) {
    return 'moderada';
  }
  return idNivel !== null && idNivel >= 1 && idNivel <= 4 ? 'leve' : null;
}

// La que se envía (pediatria.js:686-692). Sin nivel: si es obligatorio, null y no se calcula; en menores de 2, moderada.
export function actividadParaCalculo(idNivel: number | null, obligatoria: boolean): ActividadPediatrica | null {
  return actividadPediatrica(idNivel) ?? (obligatoria ? null : 'moderada');
}

// El factor de kcal/kg se puede editar de 13 a 131 meses, como en la web (pediatria.js:786-797)
export function factorEditable(metodo: MetodoEnergia, meses: number | null): boolean {
  return metodo === 'kcal_kg' && meses !== null && meses >= 13 && meses < 132;
}

// El factor OMS 2004 de la web (pediatria.js:694-703). Desde los 72 meses, sin actividad no hay factor.
export function factorOms2004(meses: number | null, sexo: string | null, idNivel: number | null): number | null {
  const tramo = meses === null ? undefined : TRAMOS_OMS_2004.find(item => meses >= item.desde && meses < item.hasta);
  if (!tramo) {
    return null;
  }
  // Como en la web, todo lo que no es 'M' se trata como mujer
  const s = sexo === 'M' ? 'M' : 'F';
  if (tramo.factor) {
    return tramo.factor[s];
  }
  const actividad = actividadPediatrica(idNivel);
  if (!actividad) {
    return null;
  }
  const columna = actividad === 'leve' ? tramo.leve : actividad === 'vigorosa' ? tramo.intensa : tramo.moderada;
  return columna ? columna[s] : null;
}

// El formulario al entrar. Con un cálculo de hoy, sus opciones. Si fue por kcal/kg en el tramo editable,
// el factor que se usó (GET ÷ peso usado): la web vuelve siempre al de la tabla.
export function pediatricoDesde(calculo: CalculoPediatrico | null, meses: number | null, sexo: string | null, idNivel: number | null): FormularioPediatrico {
  const metodo = METODOS_ENERGIA.some(opcion => opcion.valor === calculo?.metodo_energia)
    ? calculo?.metodo_energia as MetodoEnergia
    : 'kcal_kg';
  const gasto = numeroONull(calculo?.get_kcal);
  const peso = numeroONull(calculo?.peso_usado_kg);
  const usado = calculo?.metodo_energia === 'kcal_kg' && gasto !== null && peso !== null && peso > 0
    ? Math.round((gasto / peso) * 10) / 10
    : null;
  return {
    metodo,
    tipo_peso: calculo?.tipo_peso || 'real',
    alimentacion: calculo?.tipo_alimentacion || null,
    ganancia_g_dia: null,
    estado_inicial: null,
    kcal_kg: factorEditable(metodo, meses) ? usado ?? factorOms2004(meses, sexo, idNivel) : null
  };
}

// La fórmula como texto, como en la web (pediatria.js:745-784). Solo para leer: la base calcula con lo guardado.
export function ecuacionPediatrica(
  metodo: MetodoEnergia,
  sexo: string | null,
  meses: number | null,
  alimentacion: string | null,
  valorNaf: number | string | null,
  calculo: CalculoPediatrico | null
): string {
  const mujer = sexo !== 'M';
  const naf = numeroONull(valorNaf);
  const textoNaf = naf === null ? 'factor de actividad' : String(naf);

  if (metodo === 'kcal_kg') {
    const gasto = numeroONull(calculo?.get_kcal);
    const peso = numeroONull(calculo?.peso_usado_kg);
    return gasto !== null && peso !== null && peso > 0 ? `${(gasto / peso).toFixed(1)} kcal/kg × peso` : 'kcal/kg × peso';
  }
  if (metodo === 'butte') {
    return alimentacion === 'lme' ? '92.8 × peso − 152' : '82.6 × peso − 29';
  }
  if (metodo === 'fao_polinomio') {
    const base = mujer ? '(263.4 + (65.3 × peso) − (0.454 × peso²))' : '(310.2 + (63.3 × peso) − (0.263 × peso²))';
    return `${base} × ${textoNaf}`;
  }
  const anios = meses === null ? null : meses / 12;
  let base: string;
  if (anios !== null && anios < 3) {
    base = mujer ? '16.25 × peso + 10.232 × talla − 413.5' : '0.167 × peso + 15.174 × talla − 617.6';
  } else if (anios !== null && anios < 10) {
    base = mujer ? '16.97 × peso + 1.618 × talla + 371.2' : '19.6 × peso + 1.303 × talla + 414.9';
  } else {
    base = mujer ? '8.365 × peso + 4.65 × talla + 200' : '16.25 × peso + 1.372 × talla + 515.5';
  }
  return `(${base}) × (${textoNaf} + factor patológico)`;
}

// Lo que la base rechazaría sin decir bien por qué. Vacío si está todo bien.
export function validarPediatrico(formulario: FormularioPediatrico): string {
  const ganancia = numeroONull(formulario.ganancia_g_dia);
  return ganancia !== null && ganancia < 0 ? 'La ganancia debe ser mayor o igual a cero.' : '';
}

// Como la web (pediatria.js:416-428). El factor solo va en el tramo editable y si es mayor que cero;
// si no, la base usa el de su tabla. El estado nutricional inicial solo va si hay embarazo.
export function cuerpoCalculos(
  idPaciente: number,
  fecha: string,
  formulario: FormularioPediatrico,
  actividad: ActividadPediatrica,
  meses: number | null,
  embarazada: boolean
): CuerpoCalculosPediatria {
  const factor = numeroONull(formulario.kcal_kg);
  return {
    pacienteId: idPaciente,
    fecha,
    metodoEnergia: formulario.metodo,
    tipoPeso: formulario.tipo_peso,
    tipoAlimentacion: formulario.alimentacion || null,
    actividad,
    gananciaGDia: numeroONull(formulario.ganancia_g_dia),
    enInicial: embarazada ? formulario.estado_inicial || null : null,
    kcalKg: factorEditable(formulario.metodo, meses) && factor !== null && factor > 0 ? factor : null
  };
}

// Los resultados de la web (pediatria.js:374-392), con coma decimal. Sin cálculo, todo en '—'.
// La proteína, los lípidos y los hidratos muestran lo que haya: la web deja la proteína en '—' si faltan los g/kg.
export function filasCalculo(calculo: CalculoPediatrico | null): FilaResultado[] {
  const conUnidad = (valor: unknown, unidad: string) => {
    const texto = decimal(valor);
    return texto === '—' ? texto : `${texto} ${unidad}`;
  };
  const partes = (...trozos: string[]) => trozos.filter(trozo => trozo !== '—').join(' · ') || '—';
  const grupo = calculo?.grupo_etario;
  return [
    { nombre: 'Grupo etario', valor: grupo ? GRUPOS_ETARIOS[grupo] ?? grupo.replace(/_/g, ' ') : '—' },
    { nombre: 'Peso usado', valor: conUnidad(calculo?.peso_usado_kg, 'kg') },
    { nombre: 'GET', valor: conUnidad(calculo?.get_kcal, 'kcal') },
    { nombre: 'Crecimiento', valor: conUnidad(calculo?.kcal_crecimiento, 'kcal') },
    { nombre: 'Extra embarazo', valor: conUnidad(calculo?.kcal_extra_embarazo, 'kcal') },
    { nombre: 'Requerimiento', valor: conUnidad(calculo?.requerimiento_kcal, 'kcal') },
    {
      nombre: 'Proteína',
      valor: partes(conUnidad(calculo?.prot_g_kg, 'g/kg'), porcentaje(calculo?.prot_porc_vct), conUnidad(calculo?.prot_g_dia, 'g/día'))
    },
    { nombre: 'Lípidos', valor: partes(porcentaje(calculo?.lip_porc_vct), conUnidad(calculo?.lip_g_dia, 'g/día')) },
    { nombre: 'Hidratos de carbono', valor: partes(porcentaje(calculo?.cho_porc_vct), conUnidad(calculo?.cho_g_dia, 'g/día')) },
    { nombre: 'Fibra', valor: conUnidad(calculo?.fibra_g, 'g') },
    { nombre: 'Agua', valor: conUnidad(calculo?.agua_ml, 'ml') },
    { nombre: 'Suplemento sugerido', valor: calculo?.suplemento_sugerido?.trim() || '—' },
    { nombre: 'Notas', valor: calculo?.notas?.trim() || '—' }
  ];
}

// La fórmula guardada hoy, para seguir editándola; si no hay, vacía
export function formulaDesde(prescripcion: PrescripcionFormula | null): FormularioFormula {
  return {
    tipo: prescripcion?.tipo_formula || null,
    kcal_100ml: numeroONull(prescripcion?.kcal_100ml),
    tomas_dia: numeroONull(prescripcion?.tomas_dia),
    indicacion_medica: prescripcion?.indicacion_medica === true,
    preparacion: prescripcion?.preparacion ?? ''
  };
}

// El mensaje de la web (pediatria.js:456-462), sin la fecha, que es siempre hoy. Vacío si está todo bien.
export function validarFormula(formulario: FormularioFormula): string {
  const kcal = numeroONull(formulario.kcal_100ml);
  if (!formulario.tipo || kcal === null || kcal <= 0) {
    return 'Faltan el tipo de fórmula o las kcal/100 ml.';
  }
  // La columna es numeric(4,1)
  if (kcal >= 1000) {
    return 'Las kcal/100 ml deben ser menores de 1000. Revisa el punto decimal.';
  }
  // La API corta los decimales sin avisar: 2,5 tomas quedarían en 2
  const tomas = numeroONull(formulario.tomas_dia);
  if (tomas !== null && (!Number.isInteger(tomas) || tomas < 1)) {
    return 'Las tomas al día deben ser un número entero mayor que cero.';
  }
  return '';
}

export function cuerpoFormula(idPaciente: number, fecha: string, formulario: FormularioFormula): CuerpoFormula {
  return {
    pacienteId: idPaciente,
    fecha,
    tipoFormula: formulario.tipo ?? '',
    kcal100ml: numeroONull(formulario.kcal_100ml) ?? 0,
    tomasDia: numeroONull(formulario.tomas_dia),
    preparacion: formulario.preparacion.trim() || null,
    indicacionMedica: formulario.indicacion_medica
  };
}

// '443 ml'; sin valor, '—'
export function volumenTexto(valor: unknown): string {
  const texto = decimal(valor);
  return texto === '—' ? texto : `${texto} ml`;
}

function porcentaje(valor: unknown): string {
  const texto = decimal(valor);
  return texto === '—' ? texto : `${texto}%`;
}

function leerFecha(texto: string | null | undefined): { anio: number; mes: number; dia: number } | null {
  const partes = /^(\d{4})-(\d{2})-(\d{2})/.exec(texto ?? '');
  return partes ? { anio: Number(partes[1]), mes: Number(partes[2]), dia: Number(partes[3]) } : null;
}
