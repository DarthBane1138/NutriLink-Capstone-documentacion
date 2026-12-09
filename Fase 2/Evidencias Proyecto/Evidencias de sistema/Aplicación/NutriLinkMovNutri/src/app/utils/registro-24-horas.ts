import { fechaLarga } from './fechas';
import { numeroONull } from './historial';

// El Registro de 24 horas de la web (patients/registro-dietario.html y static/patients/js/registro-dietario.js).
// La base calcula los totales y la adecuación al guardar; la app los muestra.

// Una fecha con registro, como la entrega fn_obtener_fechas_dieta_paciente: el id del registro y 'YYYY-MM-DD'
export type FechaRegistro = {
  id_dieta: number;
  fecha_dieta: string;
};

// Una fecha anterior en «Ver registro»: 'Registro del 30 de octubre de 2026'
export type OpcionRegistro = FechaRegistro & {
  texto: string;
};

// Como la web, del más reciente al más antiguo y con el texto de la web. El de hoy no va: es la primera opción, la editable.
export function registrosAnteriores(fechas: FechaRegistro[], hoy: string): OpcionRegistro[] {
  return fechas
    .filter(fecha => fecha.fecha_dieta !== hoy)
    .sort((a, b) => b.fecha_dieta.localeCompare(a.fecha_dieta))
    .map(fecha => ({ ...fecha, texto: `Registro del ${fechaLarga(fecha.fecha_dieta)}` }));
}

// La base arma el resumen en JSON, así que los valores llegan como números. numeroONull acepta también texto.
type Valores = Record<string, number | string | null | undefined>;

// El resumen de un registro, como lo arma fn_obtener_resumen_nutricional_por_id_dieta
export type ResumenRegistro = {
  id_dieta_previa: number;
  fecha_dieta: string;
  notas_generales_dieta: string | null;
  totales_consumidos: Valores | null;
  requerimientos: Valores | null;
  adecuacion: Valores | null;
};

export type FilaResumen = {
  nombre: string;
  unidad: string;
  consumido: string;
  requerimiento: string;
  adecuacion: string;
};

// Las columnas numeric llegan como texto, por ejemplo '150.00'
type Numerico = number | string | null;

// Un alimento de la lista, con sus nutrientes por porción, como lo entrega fn_obtener_alimento_nutri
export type AlimentoRegistro = {
  id_alimento: number;
  nombre_alimento: string;
  medida: string | null;
  numero_medida: Numerico;
  masa: Numerico;
  kcal: Numerico;
  proteinas_gr: Numerico;
  carbohidratos_gr: Numerico;
  lipidos_gr: Numerico;
  n3_gr: Numerico;
  vit_a_mcg: Numerico;
  vit_b12_mcg: Numerico;
  calcio_mg: Numerico;
  hierro_mg: Numerico;
  selenio_mcg: Numerico;
  zinc_mg: Numerico;
  potasio_mg: Numerico;
  sodio_mg: Numerico;
};

// Las 13 columnas de nutrientes del alimento
type ColumnaNutriente = Exclude<keyof AlimentoRegistro, 'id_alimento' | 'nombre_alimento' | 'medida' | 'numero_medida' | 'masa'>;

type Nutriente = {
  nombre: string;
  unidad: string;
  consumido: string;      // la columna de dieta_diaria
  requerimiento: string;  // la de requerimiento
  adecuacion: string;     // la de calculo_adecuacion_dieta
  alimento: ColumnaNutriente;
  decimales: number;
};

// Los 13 nutrientes de la tabla de la web, en su orden y con sus decimales (registro-dietario.js:1354-1368)
export const NUTRIENTES: Nutriente[] = [
  { nombre: 'Energía', unidad: 'kcal', consumido: 'dieta_calorias', requerimiento: 'requerimiento_calorico', adecuacion: 'porc_adecuacion_calorico', alimento: 'kcal', decimales: 0 },
  { nombre: 'Proteínas', unidad: 'g', consumido: 'dieta_proteinas', requerimiento: 'requerimiento_proteinas', adecuacion: 'porc_adec_proteinas', alimento: 'proteinas_gr', decimales: 1 },
  { nombre: 'Carbohidratos', unidad: 'g', consumido: 'dieta_carbohidratos', requerimiento: 'requerimiento_carbohidratos', adecuacion: 'porc_adec_carbohidratos', alimento: 'carbohidratos_gr', decimales: 1 },
  { nombre: 'Lípidos', unidad: 'g', consumido: 'dieta_lipidos', requerimiento: 'requerimiento_lipidos', adecuacion: 'porc_adec_lipidos', alimento: 'lipidos_gr', decimales: 1 },
  { nombre: 'Omega 3', unidad: 'g', consumido: 'dieta_n3', requerimiento: 'requerimiento_n3', adecuacion: 'porc_adec_n3', alimento: 'n3_gr', decimales: 2 },
  { nombre: 'Vitamina A', unidad: 'µg RE', consumido: 'dieta_vita', requerimiento: 'requerimiento_vita', adecuacion: 'porc_adec_vita', alimento: 'vit_a_mcg', decimales: 1 },
  { nombre: 'Vitamina B12', unidad: 'µg', consumido: 'dieta_b12', requerimiento: 'requerimiento_b12', adecuacion: 'porc_adec_b12', alimento: 'vit_b12_mcg', decimales: 1 },
  { nombre: 'Calcio', unidad: 'mg', consumido: 'dieta_calcio', requerimiento: 'requerimiento_calcio', adecuacion: 'porc_adec_calcio', alimento: 'calcio_mg', decimales: 1 },
  { nombre: 'Hierro', unidad: 'mg', consumido: 'dieta_hierro', requerimiento: 'requerimiento_hierro', adecuacion: 'porc_adec_hierro', alimento: 'hierro_mg', decimales: 1 },
  { nombre: 'Selenio', unidad: 'µg', consumido: 'dieta_selenio', requerimiento: 'requerimiento_selenio', adecuacion: 'porc_adec_selenio', alimento: 'selenio_mcg', decimales: 1 },
  { nombre: 'Zinc', unidad: 'mg', consumido: 'dieta_zinc', requerimiento: 'requerimiento_zinc', adecuacion: 'porc_adec_zinc', alimento: 'zinc_mg', decimales: 1 },
  { nombre: 'Potasio', unidad: 'mg', consumido: 'dieta_potasio', requerimiento: 'requerimiento_potasio', adecuacion: 'porc_adec_potasio', alimento: 'potasio_mg', decimales: 0 },
  { nombre: 'Sodio', unidad: 'mg', consumido: 'dieta_sodio', requerimiento: 'requerimiento_sodio', adecuacion: 'porc_adec_sodio', alimento: 'sodio_mg', decimales: 0 }
];

// La tabla «Resumen y adecuación», con coma decimal. El % lleva un decimal, como en la web. Sin valor, '—'.
export function filasResumen(resumen: ResumenRegistro): FilaResumen[] {
  return NUTRIENTES.map(nutriente => ({
    nombre: nutriente.nombre,
    unidad: nutriente.unidad,
    consumido: cifra(resumen.totales_consumidos?.[nutriente.consumido], nutriente.decimales),
    requerimiento: cifra(resumen.requerimientos?.[nutriente.requerimiento], nutriente.decimales),
    adecuacion: porcentaje(resumen.adecuacion?.[nutriente.adecuacion])
  }));
}

// Bajo 90 %, de 90 a 110 % y sobre 110 %, como los colores del gráfico de la web
export type ZonaAdecuacion = 'baja' | 'adecuada' | 'alta';

export type BarraAdecuacion = {
  nombre: string;
  valor: number;
  zona: ZonaAdecuacion;
};

// El gráfico de la web (patients/views.py:628-708): de menor a mayor %, y sin los nutrientes que no tienen %
export function barrasAdecuacion(adecuacion: ResumenRegistro['adecuacion']): BarraAdecuacion[] {
  const barras: BarraAdecuacion[] = [];
  for (const nutriente of NUTRIENTES) {
    const valor = numeroONull(adecuacion?.[nutriente.adecuacion]);
    if (valor !== null) {
      barras.push({ nombre: nutriente.nombre, valor, zona: zonaAdecuacion(valor) });
    }
  }
  return barras.sort((a, b) => a.valor - b.valor);
}

// Como la web: el eje llega al menos a 120 %, o a un 15 % más que la barra más larga
export function limiteEje(barras: BarraAdecuacion[]): number {
  return Math.max(120, ...barras.map(barra => barra.valor * 1.15));
}

// '21,6 %': con coma y un decimal, como el % de la tabla. La minuta usa dos, como la web. Sin valor, '—'.
export function porcentaje(valor: unknown, decimales: number = 1): string {
  const texto = cifra(valor, decimales);
  return texto === '—' ? texto : `${texto} %`;
}

// Un tiempo de comida del catálogo: Desayuno, Almuerzo…
export type TiempoComida = {
  id_tiempo_comida: number;
  descripcion: string;
};

// Un alimento guardado en el registro, como lo entrega detalles_dieta. La hora llega como 'HH:MM'.
export type DetalleGuardado = {
  id_detalle_dieta: number;
  numero_porciones_dieta: Numerico;
  hora_tiempo_comida: string | null;
  id_tiempo_comida: number;
  dieta_diaria_id_dieta_previa: number;
  alimento_id_alimento: number;
};

// Un alimento en pantalla. Si no está en la lista del nutricionista (lo creó otro), solo se sabe su id.
export type FilaAlimento = {
  idAlimento: number;
  alimento: AlimentoRegistro | null;
  porciones: number | null;
  guardada: boolean;
};

// Un tiempo de comida en pantalla, con la hora como 'HH:MM', vacía si falta. Uno guardado no cambia de tiempo:
// en la web se puede, pero lo anterior queda en la base y vuelve a aparecer al cargar.
export type BloqueComida = {
  idTiempo: number | null;
  hora: string;
  guardado: boolean;
  filas: FilaAlimento[];
};

export type CantidadNutriente = {
  nombre: string;
  unidad: string;
  valor: string;
};

// Lo que suman las porciones de un alimento: los gramos y los 13 nutrientes, en el orden de la tabla
export type CantidadesFila = {
  gramos: string;
  nutrientes: CantidadNutriente[];
};

export type ProblemaRegistro = {
  titulo: string;
  mensaje: string;
};

// Lo que recibe guardar_detalle_dieta por cada alimento
export type CuerpoDetalle = {
  pacienteId: number;
  horaTiempoComida: string;
  tiempoComidaId: number;
  numeroPorciones: number;
  alimentoId: number;
  notas: string | null;
};

// Cada alimento que se envía, con su tarjeta y su fila: al guardarse, quedan marcadas como guardadas
export type EnvioAlimento = {
  bloque: BloqueComida;
  fila: FilaAlimento;
  cuerpo: CuerpoDetalle;
};

// Lo que se quitó de la pantalla y sigue en la base: se borra al guardar. El nombre sirve para avisar si falla.
export type Borrado =
  | { tipo: 'tiempo'; idTiempo: number; nombre: string }
  | { tipo: 'alimento'; idTiempo: number; idAlimento: number; nombre: string };

// Una tarjeta por tiempo de comida, con la hora de su primer alimento, ordenadas por hora. La web separa por tiempo
// y hora, pero al guardar les pone la misma hora a todos los alimentos de un tiempo.
export function bloquesDesdeDetalles(detalles: DetalleGuardado[], alimentos: AlimentoRegistro[]): BloqueComida[] {
  const porId = new Map(alimentos.map(alimento => [alimento.id_alimento, alimento]));
  const porTiempo = new Map<number, BloqueComida>();
  for (const detalle of detalles) {
    let bloque = porTiempo.get(detalle.id_tiempo_comida);
    if (!bloque) {
      bloque = { idTiempo: detalle.id_tiempo_comida, hora: (detalle.hora_tiempo_comida ?? '').slice(0, 5), guardado: true, filas: [] };
      porTiempo.set(detalle.id_tiempo_comida, bloque);
    }
    bloque.filas.push({
      idAlimento: detalle.alimento_id_alimento,
      alimento: porId.get(detalle.alimento_id_alimento) ?? null,
      porciones: numeroONull(detalle.numero_porciones_dieta),
      guardada: true
    });
  }
  return ordenarPorHora([...porTiempo.values()]);
}

// Como la web: por la hora, y las tarjetas sin hora al final
export function ordenarPorHora(bloques: BloqueComida[]): BloqueComida[] {
  return [...bloques].sort((a, b) => {
    if (a.hora && b.hora) {
      return a.hora.localeCompare(b.hora);
    }
    return Number(!a.hora) - Number(!b.hora);
  });
}

// Como la web: una tarjeta puede elegir los tiempos que no usan las otras. Sirve también para las tarjetas de la minuta.
export function tiemposLibres<T extends { idTiempo: number | null }>(tiempos: TiempoComida[], bloques: T[], bloque: T): TiempoComida[] {
  const usados = new Set(bloques.filter(otro => otro !== bloque).map(otro => otro.idTiempo));
  return tiempos.filter(tiempo => !usados.has(tiempo.id_tiempo_comida));
}

// La columna «Medida Equiv.» de la web, con los gramos de la porción: '1 porción = 1,00 taza, 240 g'
export function porcionDe(alimento: AlimentoRegistro): string {
  const partes: string[] = [];
  const numero = numeroONull(alimento.numero_medida);
  const medida = alimento.medida?.trim();
  if (numero !== null && medida) {
    partes.push(`${cifra(numero, 2)} ${medida}`);
  }
  const masa = numeroONull(alimento.masa);
  if (masa !== null) {
    partes.push(`${cantidad(masa, 1)} g`);
  }
  return partes.length > 0 ? `1 porción = ${partes.join(', ')}` : '';
}

// En un registro anterior, las porciones como texto: '1 porción', '1,5 porciones'
export function porcionesTexto(porciones: number | null): string {
  if (porciones === null) {
    return '—';
  }
  return `${cantidad(porciones, 2)} ${porciones === 1 ? 'porción' : 'porciones'}`;
}

// Como la fila de la web (registro-dietario.js:97-149): el valor de una porción por las porciones.
// Sin porciones válidas, todo da 0, como en la web.
export function cantidadesDeFila(alimento: AlimentoRegistro, porciones: number | null): CantidadesFila {
  const veces = porciones !== null && Number.isFinite(porciones) && porciones > 0 ? porciones : 0;
  const total = (valor: Numerico) => (numeroONull(valor) ?? 0) * veces;
  return {
    gramos: cantidad(total(alimento.masa), 1),
    nutrientes: NUTRIENTES.map(nutriente => ({
      nombre: nutriente.nombre,
      unidad: nutriente.unidad,
      valor: cifra(total(alimento[nutriente.alimento]), nutriente.decimales)
    }))
  };
}

// Lo que pide la web antes de guardar (registro-dietario.js:1005-1077). Las tarjetas sin alimentos se ignoran.
// Las porciones llegan a 999,99: la base las guarda con cinco cifras y dos decimales.
export function validarRegistro(bloques: BloqueComida[]): ProblemaRegistro | null {
  const conAlimentos = bloques.filter(bloque => bloque.filas.length > 0);
  if (conAlimentos.some(bloque => bloque.idTiempo === null || !bloque.hora)) {
    return { titulo: 'Campos incompletos', mensaje: 'Elige el tiempo de comida y la hora de cada tarjeta con alimentos.' };
  }
  if (conAlimentos.some(bloque => bloque.filas.some(fila => !porcionesValidas(fila.porciones)))) {
    return { titulo: 'Campos incompletos', mensaje: 'Las porciones de cada alimento deben ser mayores que 0 y no pasar de 999,99.' };
  }
  return null;
}

// Un envío por alimento, con las notas en cada uno, como la web: la base se queda con las del último
export function enviosDeGuardado(idPaciente: number, bloques: BloqueComida[], notas: string): EnvioAlimento[] {
  const texto = notas.trim() || null;
  const envios: EnvioAlimento[] = [];
  for (const bloque of bloques) {
    const idTiempo = bloque.idTiempo;
    if (idTiempo === null || !bloque.hora) {
      continue;
    }
    for (const fila of bloque.filas) {
      if (fila.porciones !== null) {
        envios.push({
          bloque,
          fila,
          cuerpo: {
            pacienteId: idPaciente, horaTiempoComida: bloque.hora, tiempoComidaId: idTiempo,
            numeroPorciones: fila.porciones, alimentoId: fila.idAlimento, notas: texto
          }
        });
      }
    }
  }
  return envios;
}

// El nombre de un alimento en pantalla. Si no está en la lista del nutricionista, solo se sabe su id.
export function nombreDeFila(fila: FilaAlimento): string {
  return fila.alimento?.nombre_alimento ?? `el alimento ${fila.idAlimento}`;
}

// Quitar un alimento guardado deja pendiente borrarlo de la base. Uno sin guardar solo sale de la pantalla.
export function borradoDeAlimento(bloque: BloqueComida, fila: FilaAlimento): Borrado | null {
  if (!fila.guardada || bloque.idTiempo === null) {
    return null;
  }
  return { tipo: 'alimento', idTiempo: bloque.idTiempo, idAlimento: fila.idAlimento, nombre: nombreDeFila(fila) };
}

// Quitar un tiempo guardado deja pendiente borrarlo de la base, con todos sus alimentos
export function borradoDeTiempo(bloque: BloqueComida, nombre: string): Borrado | null {
  if (!bloque.guardado || bloque.idTiempo === null) {
    return null;
  }
  return { tipo: 'tiempo', idTiempo: bloque.idTiempo, nombre };
}

// Al guardar se borra primero cada tiempo quitado, que se lleva sus alimentos, y después los alimentos quitados
// de los demás tiempos. Lo que se quitó dos veces se borra una. Recién después se envían los alimentos que quedan:
// así, un alimento que se quitó y se volvió a añadir queda con lo nuevo.
export function borradosEnOrden(borrados: Borrado[]): Borrado[] {
  const tiempos = new Map<number, Borrado>();
  const alimentos = new Map<string, Borrado>();
  for (const borrado of borrados) {
    if (borrado.tipo === 'tiempo') {
      tiempos.set(borrado.idTiempo, borrado);
    } else {
      alimentos.set(`${borrado.idTiempo}-${borrado.idAlimento}`, borrado);
    }
  }
  const sueltos = [...alimentos.values()].filter(borrado => !tiempos.has(borrado.idTiempo));
  return [...tiempos.values(), ...sueltos];
}

export type DestinoRequisito = 'requerimientos' | 'historial-clinico';

export type RequisitoFaltante = {
  texto: string;
  destino: DestinoRequisito;
};

export type BotonRequisito = {
  destino: DestinoRequisito;
  texto: string;
};

// Lo que se revisa de la actividad y del factor del paciente. Sin dato, la API los entrega en null.
type Actividad = { id_actividad_fisica: number | null; valor_naf: number | string | null };
type Factor = { descripcion: string | null; valor_factor: number | string | null };

const BOTONES: Record<DestinoRequisito, string> = {
  'requerimientos': 'Ir a Requerimientos',
  'historial-clinico': 'Ir a Historial clínico'
};

// Como la web (registro-dietario.js:1207-1265): la actividad física, el factor patológico y un requerimiento guardado.
// La actividad se pide desde los 2 años, como en Requerimientos: la web la pide a toda edad, y el registro no la usa.
export function requisitosFaltantes(actividad: Actividad, factor: Factor, hayRequerimiento: boolean, esMenor2: boolean): RequisitoFaltante[] {
  const faltantes: RequisitoFaltante[] = [];
  if (!esMenor2 && (vacio(actividad.id_actividad_fisica) || vacio(actividad.valor_naf))) {
    faltantes.push({ texto: 'La actividad física, que se elige en Requerimientos.', destino: 'requerimientos' });
  }
  // El factor «Normal» vale 0: cuenta como elegido
  if (vacio(factor.descripcion) || vacio(factor.valor_factor)) {
    faltantes.push({ texto: 'El factor patológico, que se elige en Historial clínico.', destino: 'historial-clinico' });
  }
  if (!hayRequerimiento) {
    faltantes.push({ texto: 'Un requerimiento guardado, que se calcula en Requerimientos.', destino: 'requerimientos' });
  }
  return faltantes;
}

// Un botón por página, en el orden de lo que falta
export function botonesRequisitos(faltantes: RequisitoFaltante[]): BotonRequisito[] {
  const destinos = [...new Set(faltantes.map(faltante => faltante.destino))];
  return destinos.map(destino => ({ destino, texto: BOTONES[destino] }));
}

const FORMATOS = new Map<string, Intl.NumberFormat>();

// Un formato por cantidad de decimales, que se crea una vez: las tarjetas muestran cientos de valores
function formato(minimo: number, maximo: number): Intl.NumberFormat {
  const clave = `${minimo}-${maximo}`;
  let encontrado = FORMATOS.get(clave);
  if (!encontrado) {
    encontrado = new Intl.NumberFormat('es-CL', { minimumFractionDigits: minimo, maximumFractionDigits: maximo });
    FORMATOS.set(clave, encontrado);
  }
  return encontrado;
}

// Con coma decimal y los decimales fijos. Sin valor, '—'.
function cifra(valor: unknown, decimales: number): string {
  const numero = numeroONull(valor);
  return numero === null ? '—' : formato(decimales, decimales).format(numero);
}

// Con hasta esos decimales, sin ceros de más: '240', '16,5'
function cantidad(valor: number, maximo: number): string {
  return formato(0, maximo).format(valor);
}

// Más de 0 y hasta 999,99. Sirve también para las porciones de la minuta, que la base guarda igual.
export function porcionesValidas(porciones: number | null): boolean {
  return porciones !== null && Number.isFinite(porciones) && porciones > 0 && porciones <= 999.99;
}

// Como la web, el límite cuenta como adecuado: 90 y 110 son verdes
function zonaAdecuacion(valor: number): ZonaAdecuacion {
  if (valor < 90) {
    return 'baja';
  }
  return valor > 110 ? 'alta' : 'adecuada';
}

function vacio(valor: unknown): boolean {
  return valor === null || valor === undefined || String(valor).trim() === '';
}
