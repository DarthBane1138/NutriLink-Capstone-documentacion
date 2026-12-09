import { fechaLarga } from './fechas';
import { numeroONull } from './historial';
import { porcentaje, porcionesTexto, porcionesValidas } from './registro-24-horas';

// Las Indicaciones de la web (patients/minuta.html y static/patients/js/minuta.js).
// La base guarda las porciones y calcula la adecuación; la app las muestra y, en la minuta actual, las edita.

type Numerico = number | string | null;

// Las porciones de un grupo en un tiempo de comida, como las entregan obtener_detalle_minuta y detalle_minuta_por_id_minuta,
// ordenadas por tiempo de comida y por id. La hora llega en 12 horas, como '01:30 PM' (fn_obtener_detalle_minuta).
export type DetalleMinuta = {
  id_detalle_minuta: number;
  numero_porciones_grupo: Numerico;
  hora_tiempo_comida: string | null;
  id_grupo_alimenticio: number;
  grupo_alimenticio_desc: string;
  id_tiempo_comida: number;
  tiempo_comida_desc: string;
};

// La adecuación de la minuta actual, como la guardó la base contra el último requerimiento (fn_obtener_adecuacion_minuta)
export type AdecuacionMinuta = {
  porc_adecuacion_calorico: Numerico;
  porc_adec_proteinas: Numerico;
  porc_adec_carbohidratos: Numerico;
  porc_adec_lipidos: Numerico;
};

// Una fila de «Resumen de adecuación»: 'Calórico' y '95,50 %'
export type FilaAdecuacion = {
  nombre: string;
  valor: string;
};

// Un grupo de una tarjeta: 'Cereales' y '2 porciones'
export type GrupoMinuta = {
  idGrupo: number;
  nombre: string;
  porciones: string;
};

// Una tarjeta: el tiempo de comida, su hora como 'HH:MM' (vacía si no se reconoce) y sus grupos
export type TiempoMinuta = {
  idTiempo: number;
  nombre: string;
  hora: string;
  grupos: GrupoMinuta[];
};

// Una minuta del paciente, como la entrega fn_obtener_fechas_minutas_paciente: su id y 'YYYY-MM-DD'
export type FechaMinuta = {
  id_minuta: number;
  fecha_minuta: string;
};

// Una minuta anterior en «Ver minuta»: 'Minuta del 17 de octubre de 2026'
export type OpcionMinuta = FechaMinuta & {
  texto: string;
};

// La minuta actual, null si el paciente no tiene, y las anteriores
export type MinutasDelPaciente = {
  actual: FechaMinuta | null;
  anteriores: OpcionMinuta[];
};

// Un grupo del catálogo, como lo entrega obtener_grupos_alimenticios_con_id: Cereales, Frutas…
export type GrupoAlimenticio = {
  id_grupo_alimenticio: number;
  descripcion: string;
};

// Un grupo en una tarjeta que se edita, con sus porciones como número: null si el campo quedó vacío
export type FilaGrupo = {
  idGrupo: number;
  nombre: string;
  porciones: number | null;
};

// Una tarjeta de la minuta actual, que se edita: el tiempo de comida (null hasta que se elige), la hora como 'HH:MM'
// (vacía si falta) y sus grupos. Una guardada no cambia de tiempo, como en el Registro de 24 horas.
export type BloqueMinuta = {
  idTiempo: number | null;
  hora: string;
  guardado: boolean;
  grupos: FilaGrupo[];
};

export type ProblemaMinuta = {
  titulo: string;
  mensaje: string;
};

// Lo que recibe guardar_detalle_minuta por cada grupo (minuta.js:1553-1559)
export type CuerpoDetalleMinuta = {
  pacienteId: number;
  numeroPorcionesGrupo: number;
  grupoAlimenticioId: number;
  tiempoComidaId: number;
  horaTiempoComida: string;
};

// Cada grupo que se envía, con su tarjeta: al guardarse, la tarjeta queda guardada
export type EnvioGrupo = {
  bloque: BloqueMinuta;
  fila: FilaGrupo;
  cuerpo: CuerpoDetalleMinuta;
};

// Un tiempo de comida al que se le quitó algo, un grupo o la tarjeta entera, cuando estaba guardado: se borra de la base
// al guardar. La API solo borra tiempos completos (eliminar_detalle_ultima_minuta), así que los grupos que quedan se vuelven
// a enviar. El nombre sirve para avisar si falla.
export type BorradoMinuta = {
  idTiempo: number;
  nombre: string;
};

// Una opción de un grupo en la minuta generada, como la arma fn_obtener_minuta: la cantidad de las porciones ya en fracción,
// como '1 1/2'
export type OpcionAlimento = {
  alimento: string;
  cantidad: string | null;
  medida: string | null;
};

// Un grupo con sus alimentos, menos los que el paciente rechaza. Un grupo sin alimentos para elegir no llega.
export type GrupoGenerado = {
  grupo_descripcion: string;
  opciones: OpcionAlimento[] | null;
};

// Un tiempo de comida, con la hora como 'HH:MM'. Si ninguno de sus grupos tiene alimentos, grupos llega null.
export type TiempoGenerado = {
  tiempo_comida: string;
  hora_sugerida: string | null;
  grupos: GrupoGenerado[] | null;
};

// La minuta generada: la última del paciente, que es la actual. No trae la fecha.
export type MinutaGenerada = {
  id_paciente: number;
  id_minuta: number;
  tiempos_de_comida: TiempoGenerado[] | null;
};

// Lo que muestra la ventana: cada grupo con sus opciones como texto, que se puede editar
export type GrupoTexto = {
  nombre: string;
  texto: string;
};

export type TiempoTexto = {
  nombre: string;
  hora: string;
  grupos: GrupoTexto[];
};

// Una dosis del esquema de insulina más reciente, como la entrega fn_obtener_esquema_insulinoterapia, ordenadas por hora.
// En la web se carga en Historial clínico (Diabetes). La hora llega como '07:30:00', y el momento como 'pre_desayuno'.
export type DosisInsulina = {
  tipo_insulina: string | null;
  nombre_comercial: string | null;
  dosis_unidades: number | string | null;
  horario_admin: string | null;
  momento_dia: string | null;
  combinado_hgo: boolean | null;
  detalle_hgo: string | null;
};

// La última prescripción de ejercicio (fn_obtener_prescripcion_ejercicio). En la web se carga en Antropometría y requerimientos (Deportiva).
export type PrescripcionEjercicio = {
  tipo_aerobico: string | null;
  freq_aerobico_sem: number | null;
  int_aerobico: string | null;
  tiempo_aerobico_min: number | null;
  tipo_fuerza: string | null;
  freq_fuerza_sem: number | null;
  int_fuerza: string | null;
  series_reps: string | null;
  flex_balance_sem: number | null;
  supervision: boolean | null;
  semaforo: string | null;
  indicaciones: string | null;
};

// Una dosis en la ventana: una fila de la tabla de la web, como tarjeta
export type DosisTexto = {
  hora: string;
  momento: string;
  tipo: string;
  comercial: string;
  unidades: string;
  hgo: string;
};

// Una fila de la tabla FITT de la web: el componente y sus cuatro columnas
export type FilaEjercicio = {
  componente: string;
  tipo: string;
  frecuencia: string;
  intensidad: string;
  detalle: string;
};

export type EjercicioTexto = {
  filas: FilaEjercicio[];
  supervision: string;
  semaforo: string;
  indicaciones: string;   // vacío si no hay
};

// Los nombres de los momentos y del semáforo, como la web (minuta.js:239-254)
const MOMENTOS: Record<string, string> = {
  pre_desayuno: 'Pre desayuno',
  pre_almuerzo: 'Pre almuerzo',
  pre_once: 'Pre once',
  pre_cena: 'Pre cena',
  bedtime: 'Bedtime'
};

const SEMAFOROS: Record<string, string> = {
  verde: 'Verde',
  amarillo: 'Amarillo',
  rojo: 'Rojo'
};

// Lo que ordena porHora: las tarjetas de solo lectura y las que se editan
type ConHora = {
  idTiempo: number | null;
  hora: string;
};

// Las filas de la tabla de la web (minuta.html:65-80), en su orden
const COMPONENTES: { nombre: string; clave: keyof AdecuacionMinuta }[] = [
  { nombre: 'Calórico', clave: 'porc_adecuacion_calorico' },
  { nombre: 'Proteínas', clave: 'porc_adec_proteinas' },
  { nombre: 'Carbohidratos', clave: 'porc_adec_carbohidratos' },
  { nombre: 'Lípidos', clave: 'porc_adec_lipidos' }
];

// Como convertTo24HourFormat de la web (minuta.js:1032-1049): '01:30 PM' da '13:30', '12:00 PM' da '12:00'
// y '12:30 AM' da '00:30'. Una hora ya en 24 horas queda igual. Si no es una hora, ''.
export function horaEn24(texto: string | null | undefined): string {
  const partes = /^(\d{1,2}):(\d{2})\s*(am|pm)?$/i.exec((texto ?? '').trim());
  if (!partes) {
    return '';
  }
  let horas = Number(partes[1]);
  const minutos = Number(partes[2]);
  const periodo = partes[3]?.toLowerCase();
  if (periodo === 'am' && horas === 12) {
    horas = 0;
  } else if (periodo === 'pm' && horas !== 12) {
    horas += 12;
  }
  if (horas > 23 || minutos > 59) {
    return '';
  }
  return `${String(horas).padStart(2, '0')}:${String(minutos).padStart(2, '0')}`;
}

// Una tarjeta por tiempo de comida, con la hora de su primer detalle, como la web (minuta.js:1247-1301).
// Las tarjetas van por hora; con la misma hora, por tiempo de comida, y las sin hora, al final.
// Los grupos van por su id, como las columnas de la web, con las porciones guardadas, también el 0.
export function tiemposDeMinuta(detalles: DetalleMinuta[]): TiempoMinuta[] {
  const porTiempo = new Map<number, TiempoMinuta>();
  for (const detalle of detalles) {
    let tiempo = porTiempo.get(detalle.id_tiempo_comida);
    if (!tiempo) {
      tiempo = {
        idTiempo: detalle.id_tiempo_comida,
        nombre: detalle.tiempo_comida_desc,
        hora: horaEn24(detalle.hora_tiempo_comida),
        grupos: []
      };
      porTiempo.set(detalle.id_tiempo_comida, tiempo);
    }
    tiempo.grupos.push({
      idGrupo: detalle.id_grupo_alimenticio,
      nombre: detalle.grupo_alimenticio_desc,
      porciones: porcionesTexto(numeroONull(detalle.numero_porciones_grupo))
    });
  }
  const tiempos = [...porTiempo.values()];
  for (const tiempo of tiempos) {
    tiempo.grupos.sort((a, b) => a.idGrupo - b.idGrupo);
  }
  return tiempos.sort(porHora);
}

// Las cuatro filas de la tabla de la web, con dos decimales, como la web (minuta.js:893-896): '95,50 %'
export function filasAdecuacion(adecuacion: AdecuacionMinuta): FilaAdecuacion[] {
  return COMPONENTES.map(componente => ({ nombre: componente.nombre, valor: porcentaje(adecuacion[componente.clave], 2) }));
}

// La actual es la más reciente, como la elige la base (fn_obtener_detalle_minuta: por fecha y, si empatan, por id).
// Las demás son las anteriores, de la más reciente a la más antigua, con el texto de la web (minuta.js:51-60).
// En la web la actual se repite entre las fechas; aquí va una sola vez, como «Minuta actual».
export function minutasDelPaciente(fechas: FechaMinuta[]): MinutasDelPaciente {
  const [actual, ...anteriores] = [...fechas].sort((a, b) => b.fecha_minuta.localeCompare(a.fecha_minuta) || b.id_minuta - a.id_minuta);
  return {
    actual: actual ?? null,
    anteriores: anteriores.map(fecha => ({ ...fecha, texto: `Minuta del ${fechaLarga(fecha.fecha_minuta)}` }))
  };
}

// Las tarjetas de la minuta actual, para editarlas. Como tiemposDeMinuta: la hora de su primer detalle, el mismo orden
// y los grupos por id, pero con las porciones como número.
export function bloquesDeMinuta(detalles: DetalleMinuta[]): BloqueMinuta[] {
  const porTiempo = new Map<number, BloqueMinuta>();
  for (const detalle of detalles) {
    let bloque = porTiempo.get(detalle.id_tiempo_comida);
    if (!bloque) {
      bloque = { idTiempo: detalle.id_tiempo_comida, hora: horaEn24(detalle.hora_tiempo_comida), guardado: true, grupos: [] };
      porTiempo.set(detalle.id_tiempo_comida, bloque);
    }
    bloque.grupos.push({
      idGrupo: detalle.id_grupo_alimenticio,
      nombre: detalle.grupo_alimenticio_desc,
      porciones: numeroONull(detalle.numero_porciones_grupo)
    });
  }
  const bloques = [...porTiempo.values()];
  for (const bloque of bloques) {
    bloque.grupos.sort((a, b) => a.idGrupo - b.idGrupo);
  }
  return bloques.sort(porHora);
}

// Al cambiar una hora, las tarjetas quedan en el orden de la carga: así no cambian de lugar al guardar
export function ordenarBloques(bloques: BloqueMinuta[]): BloqueMinuta[] {
  return [...bloques].sort(porHora);
}

// Los grupos que le faltan a una tarjeta, en el orden del catálogo
export function gruposLibres(grupos: GrupoAlimenticio[], bloque: BloqueMinuta): GrupoAlimenticio[] {
  const usados = new Set(bloque.grupos.map(fila => fila.idGrupo));
  return grupos.filter(grupo => !usados.has(grupo.id_grupo_alimenticio));
}

// Como un alimento en el Registro de 24 horas, un grupo nuevo parte con 1 porción. Queda en su lugar, por id.
export function anadirGrupo(bloque: BloqueMinuta, grupo: GrupoAlimenticio) {
  bloque.grupos.push({ idGrupo: grupo.id_grupo_alimenticio, nombre: grupo.descripcion, porciones: 1 });
  bloque.grupos.sort((a, b) => a.idGrupo - b.idGrupo);
}

// Lo que pide la web antes de guardar un bloque: el tiempo y la hora (minuta.js:1534-1545). Las tarjetas sin grupos
// se ignoran. Las porciones van de más de 0 a 999,99, como en el Registro de 24 horas: la web guarda también el 0.
export function validarMinuta(bloques: BloqueMinuta[]): ProblemaMinuta | null {
  const conGrupos = bloques.filter(bloque => bloque.grupos.length > 0);
  if (conGrupos.some(bloque => bloque.idTiempo === null || !bloque.hora)) {
    return { titulo: 'Campos incompletos', mensaje: 'Elige el tiempo de comida y la hora de cada tarjeta con grupos.' };
  }
  if (conGrupos.some(bloque => bloque.grupos.some(fila => !porcionesValidas(fila.porciones)))) {
    return { titulo: 'Campos incompletos', mensaje: 'Las porciones de cada grupo deben ser mayores que 0 y no pasar de 999,99.' };
  }
  return null;
}

// Un envío por grupo, con el tiempo y la hora de su tarjeta, como la web (minuta.js:1549-1559), en el orden de la pantalla
export function enviosDeMinuta(idPaciente: number, bloques: BloqueMinuta[]): EnvioGrupo[] {
  const envios: EnvioGrupo[] = [];
  for (const bloque of bloques) {
    const idTiempo = bloque.idTiempo;
    if (idTiempo === null || !bloque.hora) {
      continue;
    }
    for (const fila of bloque.grupos) {
      if (fila.porciones !== null) {
        envios.push({
          bloque,
          fila,
          cuerpo: {
            pacienteId: idPaciente, numeroPorcionesGrupo: fila.porciones, grupoAlimenticioId: fila.idGrupo,
            tiempoComidaId: idTiempo, horaTiempoComida: bloque.hora
          }
        });
      }
    }
  }
  return envios;
}

// Quitar un grupo o la tarjeta deja pendiente borrar su tiempo, si estaba guardada. Una sin guardar solo sale de la pantalla.
export function borradoDeBloque(bloque: BloqueMinuta, nombre: string): BorradoMinuta | null {
  return bloque.guardado && bloque.idTiempo !== null ? { idTiempo: bloque.idTiempo, nombre } : null;
}

// Cada tiempo se borra una vez, aunque se le haya quitado un grupo y después la tarjeta entera
export function borradosSinRepetir(borrados: BorradoMinuta[]): BorradoMinuta[] {
  return [...new Map(borrados.map(borrado => [borrado.idTiempo, borrado])).values()];
}

// La API borra en la última minuta, sea del día que sea, y guardar escribe en la de hoy. Por eso solo se borra si la actual
// es la de hoy. Si es de otro día, o si el día cambió con la página abierta, la de hoy se crea con lo que hay en la pantalla,
// y la anterior no cambia (decisión 2 de Patricio, 14-11-2026).
export function borraEnLaDeHoy(actual: FechaMinuta | null, hoy: string): boolean {
  return actual !== null && actual.fecha_minuta.split('T')[0] === hoy;
}

// La ventana «Minuta generada», como la arma la web (minuta.js:398-498): los tiempos por hora, porque la base los entrega
// por id, y en cada grupo sus opciones, una por línea: '• 1 1/2 taza de leche'. Los grupos van como los ordena la base,
// por nombre. Los tiempos sin hora van al final, y con la misma hora queda el orden de la base.
export function textoDeLaMinuta(minuta: MinutaGenerada): TiempoTexto[] {
  const tiempos = (minuta.tiempos_de_comida ?? []).map(tiempo => ({
    nombre: tiempo.tiempo_comida,
    hora: horaEn24(tiempo.hora_sugerida),
    grupos: (tiempo.grupos ?? []).map(grupo => ({
      nombre: grupo.grupo_descripcion,
      texto: (grupo.opciones ?? []).map(lineaDeOpcion).join('\n')
    }))
  }));
  return tiempos.sort((a, b) => Number(!a.hora) - Number(!b.hora) || a.hora.localeCompare(b.hora));
}

// La tabla «Esquema de Insulinoterapia» de la web (minuta.js:262-318), una tarjeta por dosis, en el orden de la base.
// Un momento que no está en la lista va como llega. Las unidades van con coma.
export function dosisDeInsulina(dosis: DosisInsulina[]): DosisTexto[] {
  return dosis.map(fila => {
    const momento = fila.momento_dia?.trim() ?? '';
    const unidades = numeroONull(fila.dosis_unidades);
    return {
      hora: fila.horario_admin ? fila.horario_admin.slice(0, 5) : '—',
      momento: MOMENTOS[momento] ?? texto(momento),
      tipo: texto(fila.tipo_insulina),
      comercial: texto(fila.nombre_comercial),
      unidades: unidades === null ? '—' : unidades.toLocaleString('es-CL', { maximumFractionDigits: 1 }),
      hgo: fila.combinado_hgo ? (fila.detalle_hgo?.trim() || 'Sí') : 'No'
    };
  });
}

// La tabla «Prescripción de Ejercicio (FITT)» de la web (minuta.js:320-396). Lo que falta va como «—»; la web escribe
// también la unidad, como «— días/sem».
export function textoDelEjercicio(prescripcion: PrescripcionEjercicio): EjercicioTexto {
  const semaforo = prescripcion.semaforo?.trim() ?? '';
  return {
    filas: [
      {
        componente: 'Aeróbico', tipo: texto(prescripcion.tipo_aerobico), frecuencia: conUnidad(prescripcion.freq_aerobico_sem, 'días/sem'),
        intensidad: texto(prescripcion.int_aerobico), detalle: conUnidad(prescripcion.tiempo_aerobico_min, 'min/sesión')
      },
      {
        componente: 'Fuerza', tipo: texto(prescripcion.tipo_fuerza), frecuencia: conUnidad(prescripcion.freq_fuerza_sem, 'días/sem'),
        intensidad: texto(prescripcion.int_fuerza), detalle: texto(prescripcion.series_reps)
      },
      {
        componente: 'Flexibilidad / balance', tipo: '—', frecuencia: conUnidad(prescripcion.flex_balance_sem, 'días/sem'),
        intensidad: '—', detalle: '—'
      }
    ],
    supervision: prescripcion.supervision ? 'Sí' : 'No',
    semaforo: SEMAFOROS[semaforo.toLowerCase()] ?? texto(semaforo),
    indicaciones: prescripcion.indicaciones?.trim() ?? ''
  };
}

// El texto, o «—» si falta
function texto(valor: string | null | undefined): string {
  const limpio = valor?.trim();
  return limpio ? limpio : '—';
}

// '3 días/sem', o «—» si falta el número
function conUnidad(valor: number | null | undefined, unidad: string): string {
  return valor === null || valor === undefined ? '—' : `${valor} ${unidad}`;
}

// La línea de la web. Sin medida, la web escribe «null»; aquí se omite.
function lineaDeOpcion(opcion: OpcionAlimento): string {
  const cantidad = [opcion.cantidad, opcion.medida].map(parte => parte?.trim()).filter(parte => !!parte).join(' ');
  return cantidad ? `• ${cantidad} de ${opcion.alimento}` : `• ${opcion.alimento}`;
}

// Las horas 'HH:MM' se comparan como texto. Con la misma hora, por tiempo de comida, y las tarjetas nuevas sin tiempo al final.
function porHora(a: ConHora, b: ConHora): number {
  if (a.hora && b.hora && a.hora !== b.hora) {
    return a.hora.localeCompare(b.hora);
  }
  return Number(!a.hora) - Number(!b.hora)
    || Number(a.idTiempo === null) - Number(b.idTiempo === null)
    || (a.idTiempo ?? 0) - (b.idTiempo ?? 0);
}
