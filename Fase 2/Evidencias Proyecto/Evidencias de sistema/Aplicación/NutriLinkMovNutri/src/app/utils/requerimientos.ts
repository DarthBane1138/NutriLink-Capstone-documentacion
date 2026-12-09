import { numeroONull } from './historial';

// El requerimiento de adulto, como en la web (metricas.html:170-211 y :330-346; metricas.js:45-67, :168-235, :311-482 y :537-558).
// La app solo propone los coeficientes de la fórmula: la energía, los macronutrientes y los micronutrientes los calcula la base.

export type CodigoFormula = 'mifflin' | 'harris' | 'carrasco' | 'ges' | 'fao';

// Los grupos de IMC de las tablas de Carrasco y GES. 'obesidad_12' es la obesidad I o II.
export type GrupoImc = 'normal' | 'sobrepeso' | 'obesidad_12' | 'obesidad_3' | 'desnutricion';

export type NivelGes = 'ligera' | 'moderada' | 'intensa';

type Sexo = 'M' | 'F';

// El grupo de IMC de hoy, con el nombre que se muestra en la fórmula
export type DiagnosticoImc = {
  grupo: GrupoImc;
  descripcion: string;
};

// Un diagnóstico que guardó la base en una fecha, como lo entrega obtener_diagnosticos_antropometricos
export type DiagnosticoGuardado = {
  id_diagnostico: number | string;
  descripcion: string | null;
};

// El peso y la talla guardados hoy. El requerimiento de adulto los necesita: la API calcula con las medidas de hoy.
export type MedidasDeHoy = {
  peso: number;
  talla: number;
};

// Un trozo de la fórmula: un texto, o el campo del coeficiente con ese índice. En un texto, el índice es −1.
export type ParteFormula = {
  texto: string;
  indice: number;
};

export type FormulaPropuesta = {
  partes: ParteFormula[];           // vacío si la fórmula no se puede usar con este paciente
  coeficientes: (number | null)[];  // null: no hay valor por defecto y se escribe a mano
  detalle: string;                  // 'Mujer · 31 años · Normal'
  aviso: string;
};

export type FormularioPorcentajes = {
  carbohidratos: number | null;
  proteinas: number | null;
  lipidos: number | null;
};

export type CuerpoRequerimientos = {
  pacienteId: number;
  porcCarbohidratos: number;
  porcProteinas: number;
  porcLipidos: number;
  formula: CodigoFormula;
  coeficientes: number[];
};

// El último requerimiento guardado, como lo entrega fn_obtener_requerimientos: números y la fecha 'YYYY-MM-DD'
export type RequerimientoGuardado = {
  fecha: string;
  requerimiento_calorico: number | null;
  requerimiento_proteinas: number | null;
  requerimiento_carbohidratos: number | null;
  requerimiento_lipidos: number | null;
  requerimiento_n3: number | null;
  requerimiento_vita: number | null;
  requerimiento_b12: number | null;
  requerimiento_calcio: number | null;
  requerimiento_hierro: number | null;
  requerimiento_selenio: number | null;
  requerimiento_zinc: number | null;
  requerimiento_potasio: number | null;
  requerimiento_sodio: number | null;
};

export type FilaRequerimiento = {
  nombre: string;
  valor: string;
};

// Las opciones de la web, en su orden. Mifflin es la de por defecto.
export const FORMULAS: { valor: CodigoFormula; etiqueta: string }[] = [
  { valor: 'mifflin', etiqueta: 'Mifflin' },
  { valor: 'harris', etiqueta: 'Harris-Benedict' },
  { valor: 'carrasco', etiqueta: 'Carrasco' },
  { valor: 'ges', etiqueta: 'Norma GES 2006' },
  { valor: 'fao', etiqueta: 'FAO/OMS' }
];

// Los coeficientes de la web (metricas.js:168-181). Carrasco no tiene coeficiente para la desnutrición.
const CARRASCO: Partial<Record<GrupoImc, Record<Sexo, number>>> = {
  normal: { M: 23.6, F: 20.7 },
  sobrepeso: { M: 20, F: 19.7 },
  obesidad_12: { M: 19, F: 18.3 },
  obesidad_3: { M: 17, F: 16.2 }
};

const GES: Record<GrupoImc, Record<NivelGes, number>> = {
  normal: { ligera: 30, moderada: 35, intensa: 40 },
  sobrepeso: { ligera: 28, moderada: 32, intensa: 37 },
  obesidad_12: { ligera: 20, moderada: 30, intensa: 35 },
  obesidad_3: { ligera: 20, moderada: 30, intensa: 35 },
  desnutricion: { ligera: 35, moderada: 40, intensa: 45 }
};

// Los textos de la web
const AVISO_FACTORES = 'Al requerimiento base se le suman la actividad física, el factor patológico y, si corresponde, las calorías extra por embarazo.';
const AVISO_GES = 'Esta fórmula ya incluye la actividad física y no suma el factor patológico. Si corresponde, sí se suman las calorías extra por embarazo.';
const AVISO_FAO = 'La fórmula FAO/OMS de este cálculo aplica desde los 18 años.';
const AVISO_CARRASCO = 'Carrasco no tiene coeficiente para este diagnóstico de IMC. Puedes escribir el valor.';
const AVISO_GES_INCOMPLETA = 'La Norma GES 2006 necesita el diagnóstico de IMC y una actividad ligera, moderada o intensa. Puedes escribir el coeficiente.';

// La fórmula con sus coeficientes por defecto, como la web (metricas.js:410-482).
// Como en la web, todo lo que no es 'M' se trata como mujer.
export function formulaPropuesta(
  formula: CodigoFormula,
  sexo: string | null,
  edad: number | null,
  diagnostico: DiagnosticoImc | null,
  nivel: NivelGes | null
): FormulaPropuesta {
  const s: Sexo = sexo === 'M' ? 'M' : 'F';

  if (formula === 'mifflin') {
    return armar(
      s === 'M' ? '({0} × peso) + ({1} × talla) − ({2} × edad) + {3}' : '({0} × peso) + ({1} × talla) − ({2} × edad) − {3}',
      s === 'M' ? [10, 6.25, 5, 5] : [10, 6.25, 5, 161],
      detallePaciente(s, edad, ''),
      AVISO_FACTORES
    );
  }
  if (formula === 'harris') {
    return armar(
      '{0} + ({1} × peso) + ({2} × talla) − ({3} × edad)',
      s === 'M' ? [66.47, 13.75, 5, 6.76] : [655.1, 9.6, 1.8, 4.7],
      detallePaciente(s, edad, ''),
      AVISO_FACTORES
    );
  }
  if (formula === 'fao') {
    const coeficientes = coeficientesFao(s, edad);
    return coeficientes
      ? armar('({0} × peso) + {1}', coeficientes, detallePaciente(s, edad, ''), AVISO_FACTORES)
      : { partes: [], coeficientes: [], detalle: detallePaciente(s, edad, ''), aviso: AVISO_FAO };
  }
  if (formula === 'carrasco') {
    const coeficiente = diagnostico ? CARRASCO[diagnostico.grupo]?.[s] ?? null : null;
    return armar(
      '{0} × peso',
      [coeficiente],
      detallePaciente(s, edad, diagnostico?.descripcion ?? ''),
      coeficiente === null ? AVISO_CARRASCO : AVISO_FACTORES
    );
  }
  const coeficiente = diagnostico && nivel ? GES[diagnostico.grupo][nivel] : null;
  const extra = [diagnostico?.descripcion ?? '', textoNivel(nivel)].filter(Boolean).join(' · ');
  return armar('{0} × peso', [coeficiente], detallePaciente(s, edad, extra), coeficiente === null ? AVISO_GES_INCOMPLETA : AVISO_GES);
}

// El nivel de GES según el nivel de actividad (metricas.js:205-211): 3 y 4 son ligera, 5 moderada y 6 intensa
export function nivelGes(idNivel: number | null): NivelGes | null {
  if (idNivel === 3 || idNivel === 4) {
    return 'ligera';
  }
  if (idNivel === 5) {
    return 'moderada';
  }
  return idNivel === 6 ? 'intensa' : null;
}

// El grupo de un diagnóstico de IMC de la base, por su id y, si no, por su texto (metricas.js:220-233)
export function grupoImc(diagnostico: DiagnosticoGuardado): GrupoImc | null {
  const id = Number(diagnostico.id_diagnostico);
  const texto = (diagnostico.descripcion ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  if (id === 14 || texto === 'normal' || texto === 'normopeso') {
    return 'normal';
  }
  if (id === 15 || texto.includes('sobrepeso')) {
    return 'sobrepeso';
  }
  if (id === 18 || /obesidad\s*(3|iii)/.test(texto) || texto.includes('morbida')) {
    return 'obesidad_3';
  }
  if ([16, 17, 23].includes(id) || texto.includes('obesidad')) {
    return 'obesidad_12';
  }
  if ([11, 12, 13].includes(id) || texto.includes('desnutricion')) {
    return 'desnutricion';
  }
  return null;
}

// El grupo de IMC de hoy. Como la web (metricas.js:352-396): primero el diagnóstico de IMC que guardó la base
// (ids 11 a 18, 22 y 23) y, si no está o no tiene grupo, el IMC de las medidas de hoy con la tabla de la web.
export function diagnosticoImcDeHoy(lista: DiagnosticoGuardado[], medidas: MedidasDeHoy | null, edad: number | null): DiagnosticoImc | null {
  const guardado = lista.find(diagnostico => {
    const id = Number(diagnostico.id_diagnostico);
    return (id >= 11 && id <= 18) || id === 22 || id === 23;
  });
  const grupoGuardado = guardado ? grupoImc(guardado) : null;
  if (guardado && grupoGuardado) {
    return { grupo: grupoGuardado, descripcion: guardado.descripcion?.trim() || etiquetaGrupo(grupoGuardado) };
  }
  if (!medidas || !(medidas.peso > 0) || !(medidas.talla > 0)) {
    return null;
  }
  const grupo = grupoDesdeImc(medidas.peso / ((medidas.talla / 100) ** 2), edad);
  return grupo ? { grupo, descripcion: etiquetaGrupo(grupo) } : null;
}

// La tabla de la web para el IMC (metricas.js:326-341). Sobre los 65 años, la del adulto mayor.
export function grupoDesdeImc(imc: number, edad: number | null): GrupoImc | null {
  if (!Number.isFinite(imc) || imc <= 0) {
    return null;
  }
  if (edad !== null && edad > 65) {
    if (imc <= 23) {
      return 'desnutricion';
    }
    if (imc < 28) {
      return 'normal';
    }
    return imc < 32 ? 'sobrepeso' : 'obesidad_12';
  }
  if (imc < 18.5) {
    return 'desnutricion';
  }
  if (imc < 25) {
    return 'normal';
  }
  if (imc < 30) {
    return 'sobrepeso';
  }
  return imc < 40 ? 'obesidad_12' : 'obesidad_3';
}

// Los nombres de la web (metricas.js:343-350)
export function etiquetaGrupo(grupo: GrupoImc): string {
  const nombres: Record<GrupoImc, string> = {
    normal: 'Normal',
    sobrepeso: 'Sobrepeso',
    obesidad_12: 'Obesidad',
    obesidad_3: 'Obesidad 3',
    desnutricion: 'Desnutrición'
  };
  return nombres[grupo];
}

// Lo que revisa la web antes de calcular (metricas.js:45-67). Vacío si está todo bien.
export function validarPorcentajes(porcentajes: FormularioPorcentajes): { titulo: string; mensaje: string } | null {
  const valores = [porcentajes.carbohidratos, porcentajes.proteinas, porcentajes.lipidos].map(numeroONull);
  if (valores.some(valor => valor === null || valor < 0)) {
    return { titulo: 'Datos incompletos', mensaje: 'Completa los tres porcentajes con valores de 0 a 100.' };
  }
  const suma = valores.reduce<number>((total, valor) => total + (valor ?? 0), 0);
  if (suma < 99.9 || suma > 100.1) {
    const texto = suma.toLocaleString('es-CL', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    return {
      titulo: 'Porcentajes incorrectos',
      mensaje: `La suma de los porcentajes de macronutrientes debe ser 100%. Actualmente es: ${texto}%`
    };
  }
  return null;
}

// Los coeficientes escritos, si están todos. Si falta uno, null.
export function coeficientesCompletos(coeficientes: (number | null)[]): number[] | null {
  const numeros = coeficientes.map(numeroONull);
  return numeros.length > 0 && numeros.every(numero => numero !== null) ? numeros as number[] : null;
}

// Como la web (metricas.js:519-529): el peso y la talla no van, porque la API usa los de hoy
export function cuerpoRequerimientos(
  idPaciente: number,
  porcentajes: FormularioPorcentajes,
  formula: CodigoFormula,
  coeficientes: number[]
): CuerpoRequerimientos {
  return {
    pacienteId: idPaciente,
    porcCarbohidratos: numeroONull(porcentajes.carbohidratos) ?? 0,
    porcProteinas: numeroONull(porcentajes.proteinas) ?? 0,
    porcLipidos: numeroONull(porcentajes.lipidos) ?? 0,
    formula,
    coeficientes
  };
}

// La tabla de la web (metricas.js:537-558), con coma decimal y hasta un decimal. Sin valor, '—'.
export function filasRequerimientos(registro: RequerimientoGuardado): FilaRequerimiento[] {
  const nutrientes: [string, keyof Omit<RequerimientoGuardado, 'fecha'>, string][] = [
    ['Energía', 'requerimiento_calorico', 'kcal'],
    ['Proteínas', 'requerimiento_proteinas', 'g'],
    ['Carbohidratos', 'requerimiento_carbohidratos', 'g'],
    ['Lípidos', 'requerimiento_lipidos', 'g'],
    ['Omega 3', 'requerimiento_n3', 'g'],
    ['Vitamina A', 'requerimiento_vita', 'mcg'],
    ['Vitamina B12', 'requerimiento_b12', 'mcg'],
    ['Calcio', 'requerimiento_calcio', 'mg'],
    ['Hierro', 'requerimiento_hierro', 'mg'],
    ['Selenio', 'requerimiento_selenio', 'mcg'],
    ['Zinc', 'requerimiento_zinc', 'mg'],
    ['Potasio', 'requerimiento_potasio', 'mg'],
    ['Sodio', 'requerimiento_sodio', 'mg']
  ];
  return nutrientes.map(([nombre, campo, unidad]) => {
    const numero = numeroONull(registro[campo]);
    return { nombre, valor: numero === null ? '—' : `${numero.toLocaleString('es-CL', { maximumFractionDigits: 1 })} ${unidad}` };
  });
}

// La plantilla de la web, '({0} × peso) + {1}', en trozos de texto y campos
function armar(plantilla: string, coeficientes: (number | null)[], detalle: string, aviso: string): FormulaPropuesta {
  const partes = plantilla.split(/\{(\d+)\}/)
    .map((trozo, posicion): ParteFormula => posicion % 2 === 0 ? { texto: trozo.trim(), indice: -1 } : { texto: '', indice: Number(trozo) })
    .filter(parte => parte.indice >= 0 || parte.texto !== '');
  return { partes, coeficientes, detalle, aviso };
}

// Como la web (metricas.js:398-408): bajo los 18 años no hay coeficientes
function coeficientesFao(sexo: Sexo, edad: number | null): number[] | null {
  if (edad === null || edad < 18) {
    return null;
  }
  if (sexo === 'M') {
    return edad <= 30 ? [15.3, 679] : edad <= 60 ? [11.6, 879] : [13.5, 487];
  }
  return edad <= 30 ? [14.7, 496] : edad <= 60 ? [8.7, 829] : [10.5, 596];
}

// 'Mujer · 31 años · Normal', como la web (metricas.js:235-241)
function detallePaciente(sexo: Sexo, edad: number | null, extra: string): string {
  return [sexo === 'M' ? 'Hombre' : 'Mujer', edad === null ? '' : `${edad} años`, extra].filter(Boolean).join(' · ');
}

function textoNivel(nivel: NivelGes | null): string {
  return nivel ? `actividad ${nivel}` : '';
}
