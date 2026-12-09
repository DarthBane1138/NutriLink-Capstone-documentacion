import {
  Antecedentes, CuerpoAntecedentes, CuerpoPerfilClinico, CuerpoPerfilPediatrico, FactorPatologico, PerfilPediatrico, RegistroHistorial
} from 'src/app/services/historial.service';
import { validarSemanas } from './embarazo';
import { normalizar } from './personas';

// Los 10 síntomas de la anamnesis médica, en el orden de la web
export const SINTOMAS = [
  { campo: 'reflujo', etiqueta: 'Reflujo' },
  { campo: 'acidez', etiqueta: 'Acidez' },
  { campo: 'hinchazon', etiqueta: 'Hinchazón' },
  { campo: 'vomitos', etiqueta: 'Vómitos' },
  { campo: 'nauseas', etiqueta: 'Náuseas' },
  { campo: 'cefalea', etiqueta: 'Cefalea' },
  { campo: 'mareos', etiqueta: 'Mareos' },
  { campo: 'tinnitus', etiqueta: 'Tinnitus' },
  { campo: 'calambres', etiqueta: 'Calambres' },
  { campo: 'ansiedad', etiqueta: 'Ansiedad' }
] as const;

export type Sintoma = typeof SINTOMAS[number]['campo'];

// Los textos de la web (historial-clinico.js:5-11)
export const ETAPAS_CAMBIO = [
  { etapa: 'Precontemplación', descripcion: 'La persona no tiene ninguna conciencia de la necesidad de un cambio' },
  { etapa: 'Contemplación', descripcion: 'La persona tiene interés por modificar su conducta pero no siente motivación o capacidad para realizarlo' },
  { etapa: 'Preparación', descripcion: 'La persona tiene conciencia plena de la necesidad del cambio, y está planificando las condiciones para ejecutarlo' },
  { etapa: 'Acción', descripcion: 'Es la fase de ejecución, donde existen riesgos de recaídas y la persona debe tener un plan de acción para afrontarlas' },
  { etapa: 'Mantenimiento', descripcion: 'Se considera iniciada a partir de los seis meses siguientes al cambio de conducta, considerando que éste ya comienza a formar parte de su estilo de vida' }
];

// «Sin especificar» es null
export const TIPOS_ALIMENTACION = [
  { valor: 'lme', etiqueta: 'Lactancia materna exclusiva' },
  { valor: 'formula', etiqueta: 'Fórmula' },
  { valor: 'mixta', etiqueta: 'Mixta' },
  { valor: 'familiar', etiqueta: 'Familiar' }
];

// Los motivos de la web (historial-clinico.js:4)
export const MOTIVOS_RECHAZO = [
  { valor: 'rechazo', etiqueta: 'Rechazo' },
  { valor: 'intolerancia', etiqueta: 'Intolerancia' },
  { valor: 'alergia', etiqueta: 'Alergia' }
];

// Un motivo que no es de la lista se muestra tal como está guardado
export function etiquetaMotivo(motivo: string): string {
  return MOTIVOS_RECHAZO.find(opcion => opcion.valor === motivo)?.etiqueta ?? motivo;
}

// Los largos de las columnas de la base (table_create.sql): con más, el guardado falla
export const LARGO_MAXIMO = {
  ocupacion: 200,
  horario_laboral: 100,
  conviviente: 100,
  antecedentes_morbidos: 200,
  antecedentes_familiares: 200,
  medicamentos_actuales: 200,
  tipo_parto: 40
};

export type FormularioHistorial = {
  ocupacion: string;
  horario_laboral: string;
  conviviente: string;
  antecedentes_morbidos: string;
  antecedentes_familiares: string;
  medicamentos_actuales: string;
  cirugias: string;
  vacunas: string;
  diuresis: string;
  digestion: string;
  sintomas: Record<Sintoma, boolean>;
  apetito: string;
  tipo_alimentacion: string | null;
  usa_mamadera: boolean;
  formula_lactea: string;
  preferencias: string;
  etapa_cambio_psicologico: string | null;
  notas_varias: string;
  id_factor_patologico: number | null;
  condicion_embarazo: 'S' | 'N';
  semana_gestacion: number | null;
};

// El perfil del recién nacido. Se guarda junto con el historial, pero en su propia tabla.
export type FormularioRecienNacido = {
  edad_gestacional_sem: number | null;
  peso_nacimiento_g: number | null;
  talla_nacimiento_cm: number | null;
  pc_nacimiento_cm: number | null;
  talla_padre_cm: number | null;
  talla_madre_cm: number | null;
  tipo_parto: string;
};

// Con el último registro y los antecedentes. Sin registro, vacío y sin factor elegido.
// Un factor que ya no está en la lista también queda sin elegir.
// Si el paciente no ve el recuadro del embarazo, va sin embarazo, como en la web.
export function formularioDesde(
  registro: RegistroHistorial | null,
  antecedentes: Antecedentes | null,
  factores: FactorPatologico[],
  muestraEmbarazo: boolean
): FormularioHistorial {
  const sintomas = Object.fromEntries(SINTOMAS.map(({ campo }) => [campo, registro?.[campo] === true])) as Record<Sintoma, boolean>;
  const idFactor = registro?.id_factor_patologico ?? null;
  const embarazada = muestraEmbarazo && registro?.condicion_embarazo === 'S';

  return {
    ocupacion: antecedentes?.ocupacion ?? '',
    horario_laboral: antecedentes?.horario_laboral ?? '',
    conviviente: antecedentes?.conviviente ?? '',
    antecedentes_morbidos: antecedentes?.antecedentes_morbidos ?? '',
    antecedentes_familiares: antecedentes?.antecedentes_familiares ?? '',
    medicamentos_actuales: registro?.medicamentos_actuales ?? '',
    cirugias: registro?.cirugias ?? '',
    vacunas: registro?.vacunas ?? '',
    diuresis: registro?.diuresis ?? '',
    digestion: registro?.digestion ?? '',
    sintomas,
    apetito: registro?.apetito ?? '',
    tipo_alimentacion: registro?.tipo_alimentacion || null,
    usa_mamadera: registro?.usa_mamadera === true,
    formula_lactea: registro?.formula_lactea ?? '',
    preferencias: registro?.preferencias ?? '',
    etapa_cambio_psicologico: etapaReconocida(registro?.etapa_cambio_psicologico),
    notas_varias: registro?.notas_varias ?? '',
    id_factor_patologico: factores.some(factor => factor.id_factor_patologico === idFactor) ? idFactor : null,
    condicion_embarazo: embarazada ? 'S' : 'N',
    semana_gestacion: embarazada ? numeroONull(registro?.semana_gestacion) : null
  };
}

// Sin perfil guardado, todo vacío
export function recienNacidoDesde(perfil: PerfilPediatrico | null): FormularioRecienNacido {
  return {
    edad_gestacional_sem: numeroONull(perfil?.edad_gestacional_sem),
    peso_nacimiento_g: numeroONull(perfil?.peso_nacimiento_g),
    talla_nacimiento_cm: numeroONull(perfil?.talla_nacimiento_cm),
    pc_nacimiento_cm: numeroONull(perfil?.pc_nacimiento_cm),
    talla_padre_cm: numeroONull(perfil?.talla_padre_cm),
    talla_madre_cm: numeroONull(perfil?.talla_madre_cm),
    tipo_parto: perfil?.tipo_parto ?? ''
  };
}

// Un número de la API o de un campo: '38.0', 38 o ''. Vacío o ilegible, null.
export function numeroONull(valor: unknown): number | null {
  if (valor === null || valor === undefined || String(valor).trim() === '') {
    return null;
  }
  const numero = Number(valor);
  return Number.isFinite(numero) ? numero : null;
}

// Como la web: la etapa guardada se compara sin tildes ni mayúsculas, y si no es de la lista, se conserva tal cual
export function etapaReconocida(etapa: string | null | undefined): string | null {
  if (!etapa?.trim()) {
    return null;
  }
  const buscada = normalizar(etapa);
  return ETAPAS_CAMBIO.find(opcion => normalizar(opcion.etapa) === buscada)?.etapa ?? etapa.trim();
}

// Las cinco etapas, y la guardada si no es una de ellas
export function opcionesEtapa(etapaActual: string | null): string[] {
  const etapas = ETAPAS_CAMBIO.map(opcion => opcion.etapa);
  return etapaActual && !etapas.includes(etapaActual) ? [...etapas, etapaActual] : etapas;
}

export function descripcionEtapa(etapa: string | null): string {
  return ETAPAS_CAMBIO.find(opcion => opcion.etapa === etapa)?.descripcion ?? '';
}

// Los cinco campos siempre: la API deja vacío el que no llega
export function cuerpoAntecedentes(idPaciente: number, formulario: FormularioHistorial): CuerpoAntecedentes {
  return {
    id_paciente: idPaciente,
    ocupacion: formulario.ocupacion.trim(),
    horario_laboral: formulario.horario_laboral.trim(),
    conviviente: formulario.conviviente.trim(),
    antecedentes_morbidos: formulario.antecedentes_morbidos.trim(),
    antecedentes_familiares: formulario.antecedentes_familiares.trim()
  };
}

// Como la web: etapa, medicamentos y notas vacíos van como null, y la API los borra.
// Los demás textos vacíos van como '': con null, la API conservaría el valor anterior.
export function cuerpoPerfilClinico(
  idPaciente: number,
  formulario: FormularioHistorial,
  descripcionFactor: string,
  esMenor2: boolean
): CuerpoPerfilClinico {
  return {
    id_paciente: idPaciente,
    descripcion_factor: descripcionFactor,
    // La actividad física se edita en antropometría: sin ella, la API conserva la del paciente
    descripcion_naf: null,
    etapa_cambio_psicologico: formulario.etapa_cambio_psicologico?.trim() || null,
    medicamentos_actuales: formulario.medicamentos_actuales.trim() || null,
    notas_varias: formulario.notas_varias.trim() || null,
    condicion_embarazo: formulario.condicion_embarazo,
    semana_gestacion: formulario.condicion_embarazo === 'S' ? numeroONull(formulario.semana_gestacion) : null,
    cirugias: formulario.cirugias.trim(),
    vacunas: formulario.vacunas.trim(),
    diuresis: formulario.diuresis.trim(),
    digestion: formulario.digestion.trim(),
    apetito: formulario.apetito.trim(),
    formula_lactea: formulario.formula_lactea.trim(),
    preferencias: formulario.preferencias.trim(),
    lactante: esMenor2,
    tipo_alimentacion: formulario.tipo_alimentacion || null,
    usa_mamadera: formulario.usa_mamadera,
    ...formulario.sintomas
  };
}

// Como la web: cada medida vacía va como null, y la base la borra. El tipo de parto vacío también se borra.
export function cuerpoPerfilPediatrico(idPaciente: number, recienNacido: FormularioRecienNacido): CuerpoPerfilPediatrico {
  return {
    pacienteId: idPaciente,
    edadGestacionalSem: numeroONull(recienNacido.edad_gestacional_sem),
    pesoNacimientoG: numeroONull(recienNacido.peso_nacimiento_g),
    tallaNacimientoCm: numeroONull(recienNacido.talla_nacimiento_cm),
    pcNacimientoCm: numeroONull(recienNacido.pc_nacimiento_cm),
    tallaPadreCm: numeroONull(recienNacido.talla_padre_cm),
    tallaMadreCm: numeroONull(recienNacido.talla_madre_cm),
    recienNacido: true,
    tipoParto: recienNacido.tipo_parto.trim()
  };
}

// Lo que la base rechazaría, antes de enviar nada: así no queda un guardado a medias.
// recienNacido es null si el paciente no es recién nacido. Devuelve el mensaje, o '' si está todo bien.
export function validarHistorial(formulario: FormularioHistorial, recienNacido: FormularioRecienNacido | null): string {
  if (formulario.id_factor_patologico === null) {
    return 'Selecciona un factor patológico.';
  }
  if (formulario.condicion_embarazo === 'S') {
    const semanas = validarSemanas(numeroONull(formulario.semana_gestacion));
    if (semanas) {
      return semanas;
    }
  }
  return recienNacido ? validarRecienNacido(recienNacido) : '';
}

// Los límites de la base: la edad gestacional, por ck_perfil_pediatrico_eg;
// las tallas y el perímetro, por sus columnas numeric(4,1), que no aceptan 1000 o más.
function validarRecienNacido(recienNacido: FormularioRecienNacido): string {
  const edadGestacional = numeroONull(recienNacido.edad_gestacional_sem);
  if (edadGestacional !== null && (edadGestacional < 22 || edadGestacional > 44)) {
    return 'La edad gestacional debe estar entre 22 y 44 semanas.';
  }
  const medidas = [
    recienNacido.talla_nacimiento_cm, recienNacido.pc_nacimiento_cm, recienNacido.talla_padre_cm, recienNacido.talla_madre_cm
  ].map(numeroONull);
  if (medidas.some(medida => medida !== null && medida >= 1000)) {
    return 'Las tallas y el perímetro cefálico deben ser menores de 1000 cm. Revisa el punto decimal.';
  }
  return '';
}
