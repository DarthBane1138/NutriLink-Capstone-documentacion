import { numeroONull } from './historial';

// La antropometría, como en la web (metricas.html, metricas.js:22-43 y :113-178, pediatria.js:337-372)

// Un registro de la tabla antropometria, como lo entrega fn_obtener_antropometria. La fecha llega como 'YYYY-MM-DD'.
export type RegistroAntropometria = {
  fecha: string;
  peso_kg: number | null;
  talla_cm: number | null;
  circunferencia_cintura_cm: number | null;
  perimetro_braquial_mm: number | null;
  pliegue_tricipital_mm: number | null;
  pliegue_bicipital_mm: number | null;
  pliegue_suprailiaco_mm: number | null;
  pliegue_subescapular_mm: number | null;
  perimetro_cefalico_cm: number | null;
  posicion_talla: string | null;
};

// El perímetro braquial se escribe en cm, como en la web, y se guarda en mm
export type FormularioMedidas = {
  peso_kg: number | null;
  talla_cm: number | null;
  cintura_cm: number | null;
  braquial_cm: number | null;
  tricipital_mm: number | null;
  subescapular_mm: number | null;
  suprailiaco_mm: number | null;
  bicipital_mm: number | null;
  perimetro_cefalico_cm: number | null;
  posicion_talla: string | null;   // null: según la edad
  referente: string | null;        // null: según la edad
};

export type CuerpoMedidas = {
  pacienteId: number;
  fecha: string;
  pesoKg: number | null;
  tallaCm: number | null;
  circCinturaCm: number | null;
  perimBraquialMm: number | null;
  pliegueTricipitalMm: number | null;
  pliegueBicipitalMm: number | null;
  pliegueSuprailiacoMm: number | null;
  pliegueSubescapularMm: number | null;
};

export type CuerpoCurvas = {
  pacienteId: number;
  fecha: string;
  perimetroCefalicoCm: number | null;
  posicionTalla: string | null;
  referente: string | null;
};

// Una tarjeta de «Registros»: la fecha y las medidas que tiene
export type TarjetaRegistro = {
  fecha: string;
  medidas: { etiqueta: string; valor: string }[];
};

// Los valores de los checks de la base. Vacío es «Según la edad»: la base decide.
export const POSICIONES_TALLA = [
  { valor: 'decubito', etiqueta: 'Decúbito' },
  { valor: 'bipedo', etiqueta: 'Bípedo' }
];

export const REFERENTES = [
  { valor: 'oms_2006', etiqueta: 'OMS 2006' },
  { valor: 'oms_2007', etiqueta: 'OMS 2007' },
  { valor: 'cdc_nchs', etiqueta: 'CDC / NCHS' }
];

// El texto de la web
const MENSAJE_MEDIDAS = 'Peso y talla son obligatorios y deben ser mayores que cero. Las demás medidas, si se completan, también.';

// Las medidas de hoy, si ya se guardaron, para seguir editándolas; si no, vacío.
// El referente no está en la tabla antropometria: llega aparte, de la antropometría pediátrica.
export function medidasDesde(registro: RegistroAntropometria | null, referente: string | null): FormularioMedidas {
  const braquialMm = numeroONull(registro?.perimetro_braquial_mm);
  return {
    peso_kg: numeroONull(registro?.peso_kg),
    talla_cm: numeroONull(registro?.talla_cm),
    cintura_cm: numeroONull(registro?.circunferencia_cintura_cm),
    braquial_cm: braquialMm === null ? null : redondear(braquialMm / 10),
    tricipital_mm: numeroONull(registro?.pliegue_tricipital_mm),
    subescapular_mm: numeroONull(registro?.pliegue_subescapular_mm),
    suprailiaco_mm: numeroONull(registro?.pliegue_suprailiaco_mm),
    bicipital_mm: numeroONull(registro?.pliegue_bicipital_mm),
    perimetro_cefalico_cm: numeroONull(registro?.perimetro_cefalico_cm),
    posicion_talla: registro?.posicion_talla || null,
    referente: referente || null
  };
}

// Como la web: cada medida vacía va como null, y la base la borra del registro de hoy
export function cuerpoMedidas(idPaciente: number, fecha: string, formulario: FormularioMedidas): CuerpoMedidas {
  const braquial = numeroONull(formulario.braquial_cm);
  return {
    pacienteId: idPaciente,
    fecha,
    pesoKg: numeroONull(formulario.peso_kg),
    tallaCm: numeroONull(formulario.talla_cm),
    circCinturaCm: numeroONull(formulario.cintura_cm),
    perimBraquialMm: braquial === null ? null : redondear(braquial * 10),
    pliegueTricipitalMm: numeroONull(formulario.tricipital_mm),
    pliegueBicipitalMm: numeroONull(formulario.bicipital_mm),
    pliegueSuprailiacoMm: numeroONull(formulario.suprailiaco_mm),
    pliegueSubescapularMm: numeroONull(formulario.subescapular_mm)
  };
}

// Solo en menores de 18. Un perímetro cefálico vacío conserva el que había; posición y referente vacíos los decide la base.
export function cuerpoCurvas(idPaciente: number, fecha: string, formulario: FormularioMedidas): CuerpoCurvas {
  return {
    pacienteId: idPaciente,
    fecha,
    perimetroCefalicoCm: numeroONull(formulario.perimetro_cefalico_cm),
    posicionTalla: formulario.posicion_talla || null,
    referente: formulario.referente || null
  };
}

// Lo que la base rechazaría, antes de enviar nada. Vacío si está todo bien.
export function validarMedidas(formulario: FormularioMedidas, esMenor18: boolean, esMenor3: boolean): string {
  const peso = numeroONull(formulario.peso_kg);
  const talla = numeroONull(formulario.talla_cm);
  const opcionales = [
    formulario.cintura_cm, formulario.braquial_cm, formulario.tricipital_mm,
    formulario.subescapular_mm, formulario.suprailiaco_mm, formulario.bicipital_mm,
    ...(esMenor18 ? [formulario.perimetro_cefalico_cm] : [])
  ].map(numeroONull);

  if (peso === null || talla === null || peso <= 0 || talla <= 0 || opcionales.some(valor => valor !== null && valor <= 0)) {
    return MENSAJE_MEDIDAS;
  }
  if (!esMenor18) {
    return '';
  }
  // Lo pide el comentario de la columna en la base; la web no lo exige
  const perimetro = numeroONull(formulario.perimetro_cefalico_cm);
  if (esMenor3 && perimetro === null) {
    return 'En menores de 3 años, el perímetro cefálico es obligatorio.';
  }
  // La columna es numeric(4,1)
  if (perimetro !== null && perimetro >= 1000) {
    return 'El perímetro cefálico debe ser menor de 1000 cm. Revisa el punto decimal.';
  }
  return '';
}

// Solo las medidas que tiene, con su unidad. El braquial va en cm, como se escribe: las tablas de la web lo muestran en mm.
export function tarjetaRegistro(registro: RegistroAntropometria, fechaTexto: string): TarjetaRegistro {
  const braquialMm = numeroONull(registro.perimetro_braquial_mm);
  const posicion = POSICIONES_TALLA.find(opcion => opcion.valor === registro.posicion_talla)?.etiqueta ?? registro.posicion_talla;
  const medidas = [
    { etiqueta: 'Peso', valor: medida(registro.peso_kg, 'kg') },
    { etiqueta: 'Talla', valor: medida(registro.talla_cm, 'cm') },
    { etiqueta: 'Cintura', valor: medida(registro.circunferencia_cintura_cm, 'cm') },
    { etiqueta: 'Perímetro braquial', valor: medida(braquialMm === null ? null : braquialMm / 10, 'cm') },
    { etiqueta: 'Pliegue tricipital', valor: medida(registro.pliegue_tricipital_mm, 'mm') },
    { etiqueta: 'Pliegue subescapular', valor: medida(registro.pliegue_subescapular_mm, 'mm') },
    { etiqueta: 'Pliegue suprailíaco', valor: medida(registro.pliegue_suprailiaco_mm, 'mm') },
    { etiqueta: 'Pliegue bicipital', valor: medida(registro.pliegue_bicipital_mm, 'mm') },
    { etiqueta: 'Perímetro cefálico', valor: medida(registro.perimetro_cefalico_cm, 'cm') },
    { etiqueta: 'Posición de la talla', valor: posicion ?? '' }
  ];
  return { fecha: fechaTexto, medidas: medidas.filter(item => item.valor !== '') };
}

// Un indicador de adulto: el valor que calculó la base y, si tiene, su diagnóstico
type IndicadorAdulto = {
  calculado: number | string | null;
  diagnostico?: string | null;
} | null;

// Lo que entrega fn_obtener_calculos_y_diagnosticos_antropometria. Un indicador sin sus medidas llega como null.
export type DiagnosticosAdulto = {
  imc: IndicadorAdulto;
  indice_cintura_talla: IndicadorAdulto;
  perimetro_muscular_braquial: IndicadorAdulto;
  area_muscular_braquial: IndicadorAdulto;
  area_grasa_braquial: IndicadorAdulto;
  porc_grasa: IndicadorAdulto;
};

// Una fila de la lista de diagnósticos
export type FilaDiagnostico = {
  nombre: string;
  valor: string;
  diagnostico?: string;
};

export type GrupoDiagnostico = {
  titulo: string;
  filas: FilaDiagnostico[];
};

// Los nombres de la web (pediatria.js:45-65). Un código que no está aquí se muestra sin guiones bajos, como en la web.
const CLASIFICACIONES: Record<string, string> = {
  eutrofia: 'eutrófico',
  desnutricion: 'desnutrición',
  riesgo_desnutricion: 'riesgo de desnutrición',
  desnutricion_aguda: 'desnutrición aguda',
  desnutricion_cronica_compensada: 'desnutrición crónica compensada',
  desnutricion_cronica_descompensada: 'desnutrición crónica descompensada',
  obesidad: 'obesidad',
  sobrepeso: 'sobrepeso',
  obesidad_severa: 'obesidad severa',
  bajo_peso: 'bajo peso',
  sobrepeso_obesidad: 'sobrepeso u obesidad',
  enanismo: 'enanismo',
  talla_baja: 'talla baja',
  normal_baja: 'normal baja',
  talla_normal_alta: 'talla normal alta',
  talla_alta: 'talla alta',
  obesidad_abdominal: 'obesidad abdominal',
  riesgo_cardiometabolico: 'riesgo cardiometabólico'
};

export function etiquetaClasificacion(valor: unknown): string {
  if (valor === null || valor === undefined || valor === '') {
    return '—';
  }
  return CLASIFICACIONES[String(valor)] ?? String(valor).replace(/_/g, ' ');
}

// Los seis indicadores de la web, con dos decimales. El PMB es un perímetro (PB − π × PCT): la web lo rotula mm², pero va en mm.
export function diagnosticosAdulto(datos: DiagnosticosAdulto): FilaDiagnostico[] {
  const fila = (nombre: string, indicador: IndicadorAdulto, unidad: string): FilaDiagnostico => {
    const valor = decimal(indicador?.calculado, 2);
    return {
      nombre,
      valor: valor === '—' ? valor : `${valor}${unidad}`,
      diagnostico: indicador?.diagnostico?.trim() || '—'
    };
  };
  return [
    fila('Índice masa corporal (IMC)', datos.imc, ''),
    fila('Índice cintura-talla (ICT)', datos.indice_cintura_talla, ''),
    fila('Perímetro muscular braquial (PMB)', datos.perimetro_muscular_braquial, ' mm'),
    fila('Área muscular braquial (AMB)', datos.area_muscular_braquial, ' mm²'),
    fila('Área grasa braquial (AGB)', datos.area_grasa_braquial, ' mm²'),
    fila('Grasa corporal (%)', datos.porc_grasa, '%')
  ];
}

// Los indicadores del panel de la web (pediatria.js:282-321), en cuatro grupos
export function diagnosticosPediatricos(datos: Record<string, unknown>): GrupoDiagnostico[] {
  const conUnidad = (valor: unknown, unidad: string) => {
    const texto = decimal(valor);
    return texto === '—' ? texto : `${texto} ${unidad}`;
  };
  const posicion = POSICIONES_TALLA.find(opcion => opcion.valor === datos['posicion_talla'])?.etiqueta;
  const referente = REFERENTES.find(opcion => opcion.valor === datos['referente'])?.etiqueta;
  const ict = decimal(datos['indice_cintura_talla'], 2);
  const cinturaTalla = etiquetaClasificacion(datos['clasif_cintura_talla']);

  return [
    {
      titulo: 'Indicadores',
      filas: [
        { nombre: 'IMC', valor: decimal(datos['imc'], 2) },
        { nombre: 'Edad usada', valor: conUnidad(datos['edad_meses_usada'], 'meses') },
        { nombre: 'Referente', valor: referente ?? etiquetaClasificacion(datos['referente']) },
        { nombre: 'Posición', valor: posicion ?? etiquetaClasificacion(datos['posicion_talla']) }
      ]
    },
    {
      titulo: 'Puntaje z',
      filas: [
        { nombre: 'Peso/edad', valor: decimal(datos['z_peso_edad'], 2) },
        { nombre: 'Talla/edad', valor: decimal(datos['z_talla_edad'], 2) },
        { nombre: 'Peso/talla', valor: decimal(datos['z_peso_talla'], 2) },
        { nombre: 'IMC/edad', valor: decimal(datos['z_imc_edad'], 2) },
        { nombre: 'PC/edad', valor: decimal(datos['z_pc_edad'], 2) }
      ]
    },
    {
      titulo: 'Clasificaciones',
      filas: [
        { nombre: 'Talla/edad', valor: etiquetaClasificacion(datos['clasif_talla']) },
        { nombre: 'Peso/edad', valor: etiquetaClasificacion(datos['clasif_peso_edad']) },
        { nombre: 'Peso/talla', valor: etiquetaClasificacion(datos['clasif_peso_talla']) },
        { nombre: 'IMC/edad', valor: etiquetaClasificacion(datos['clasif_peso']) },
        { nombre: 'PC', valor: etiquetaClasificacion(datos['clasif_pc']) },
        // Los textos de la web
        {
          nombre: 'Cintura/edad',
          valor: datos['clasif_cintura'] === 'riesgo' ? 'riesgo de obesidad abdominal' : etiquetaClasificacion(datos['clasif_cintura'])
        },
        { nombre: 'Cintura/estatura', valor: cinturaTalla !== '—' && ict !== '—' ? `${cinturaTalla} (${ict})` : cinturaTalla },
        { nombre: 'DNI', valor: etiquetaClasificacion(datos['dni']) }
      ]
    },
    {
      titulo: 'Crecimiento',
      filas: [
        { nombre: 'Canal de talla', valor: etiquetaClasificacion(datos['canal_talla']) },
        { nombre: 'Talla diana', valor: conUnidad(datos['talla_diana_cm'], 'cm') },
        { nombre: 'Cambio de talla en 6 meses', valor: conUnidad(datos['delta_talla_6m_cm'], 'cm') },
        { nombre: 'Cambio de talla en 12 meses', valor: conUnidad(datos['delta_talla_12m_cm'], 'cm') },
        { nombre: 'Cambio de peso en 6 meses', valor: conUnidad(datos['delta_peso_6m_g'], 'g') },
        { nombre: 'Alarma estatural', valor: etiquetaTexto(datos['alarma_estatural']) }
      ]
    }
  ];
}

// Con coma decimal. Con «decimales», siempre esa cantidad; sin él, hasta dos. Sin valor, '—'.
// También lo usa el requerimiento de menor de 18.
export function decimal(valor: unknown, decimales?: number): string {
  const numero = numeroONull(valor);
  if (numero === null) {
    return '—';
  }
  return numero.toLocaleString('es-CL', {
    minimumFractionDigits: decimales ?? 0,
    maximumFractionDigits: decimales ?? 2
  });
}

function etiquetaTexto(valor: unknown): string {
  return valor === null || valor === undefined || String(valor).trim() === '' ? '—' : String(valor);
}

// Como la web: con coma decimal y hasta dos decimales. Sin valor, vacío.
function medida(valor: unknown, unidad: string): string {
  const numero = numeroONull(valor);
  return numero === null ? '' : `${numero.toLocaleString('es-CL', { maximumFractionDigits: 2 })} ${unidad}`;
}

// 29.3 × 10 da 293.00000000000006: se corrige a dos decimales
function redondear(valor: number): number {
  return Math.round(valor * 100) / 100;
}
