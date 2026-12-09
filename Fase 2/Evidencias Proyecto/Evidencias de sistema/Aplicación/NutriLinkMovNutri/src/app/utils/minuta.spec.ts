import {
  BloqueMinuta, DetalleMinuta, DosisInsulina, FilaGrupo, GrupoAlimenticio, MinutaGenerada, PrescripcionEjercicio, anadirGrupo, bloquesDeMinuta,
  borraEnLaDeHoy, borradoDeBloque, borradosSinRepetir, dosisDeInsulina, enviosDeMinuta, filasAdecuacion, gruposLibres, horaEn24,
  minutasDelPaciente, ordenarBloques, textoDeLaMinuta, textoDelEjercicio, tiemposDeMinuta, validarMinuta
} from './minuta';
import { tiemposLibres } from './registro-24-horas';

type Tiempo = Pick<DetalleMinuta, 'id_tiempo_comida' | 'tiempo_comida_desc'>;
type Grupo = Pick<DetalleMinuta, 'id_grupo_alimenticio' | 'grupo_alimenticio_desc'>;

const DESAYUNO: Tiempo = { id_tiempo_comida: 1, tiempo_comida_desc: 'Desayuno' };
const COLACION: Tiempo = { id_tiempo_comida: 2, tiempo_comida_desc: 'Colación' };
const ALMUERZO: Tiempo = { id_tiempo_comida: 3, tiempo_comida_desc: 'Almuerzo' };
const CENA: Tiempo = { id_tiempo_comida: 5, tiempo_comida_desc: 'Cena' };
const CEREALES: Grupo = { id_grupo_alimenticio: 1, grupo_alimenticio_desc: 'Cereales' };
const FRUTAS: Grupo = { id_grupo_alimenticio: 2, grupo_alimenticio_desc: 'Frutas' };
const LACTEOS: Grupo = { id_grupo_alimenticio: 4, grupo_alimenticio_desc: 'Lácteos' };
const ACEITES: Grupo = { id_grupo_alimenticio: 6, grupo_alimenticio_desc: 'Aceites' };

// Las porciones de un grupo, como las entrega la API: la hora en 12 horas
function detalle(id: number, tiempo: Tiempo, hora: string, grupo: Grupo, porciones: number | string): DetalleMinuta {
  return { id_detalle_minuta: id, ...tiempo, hora_tiempo_comida: hora, ...grupo, numero_porciones_grupo: porciones };
}

// Una tarjeta que se edita, sin guardar
function bloque(idTiempo: number | null, hora: string, grupos: FilaGrupo[] = []): BloqueMinuta {
  return { idTiempo, hora, guardado: false, grupos };
}

function fila(idGrupo: number, nombre: string, porciones: number | null): FilaGrupo {
  return { idGrupo, nombre, porciones };
}

describe('minuta', () => {

  it('pasa la hora de la base a 24 horas, como la web', () => {
    expect(horaEn24('08:00 AM')).toBe('08:00');
    expect(horaEn24('01:30 PM')).toBe('13:30');
    expect(horaEn24('12:00 PM')).toBe('12:00');
    expect(horaEn24('12:30 AM')).toBe('00:30');
    expect(horaEn24('9:05 pm')).toBe('21:05');
    // Una hora ya en 24 horas queda igual
    expect(horaEn24('13:45')).toBe('13:45');
    expect(horaEn24('')).toBe('');
    expect(horaEn24(null)).toBe('');
    expect(horaEn24('25:00')).toBe('');
    expect(horaEn24('mediodía')).toBe('');
  });

  it('arma una tarjeta por tiempo de comida, ordenadas por hora, con los grupos por id y sus porciones', () => {
    // Como los entrega la API: por tiempo de comida y por id del detalle
    const tiempos = tiemposDeMinuta([
      detalle(10, DESAYUNO, '08:00 AM', LACTEOS, 1),
      detalle(11, DESAYUNO, '08:00 AM', CEREALES, '2.00'),
      detalle(20, ALMUERZO, '01:30 PM', CEREALES, 1.5),
      detalle(21, ALMUERZO, '01:30 PM', ACEITES, 0),
      detalle(30, CENA, '07:00 AM', FRUTAS, 1)
    ]);
    // La cena a las 07:00 va primera: el orden es por hora, no por tiempo de comida. La de la tarde va en 24 horas.
    expect(tiempos.map(tiempo => [tiempo.nombre, tiempo.hora])).toEqual([['Cena', '07:00'], ['Desayuno', '08:00'], ['Almuerzo', '13:30']]);
    expect(tiempos[1].grupos).toEqual([
      { idGrupo: 1, nombre: 'Cereales', porciones: '2 porciones' },
      { idGrupo: 4, nombre: 'Lácteos', porciones: '1 porción' }
    ]);
    // El 0 también quedó guardado
    expect(tiempos[2].grupos.map(grupo => grupo.porciones)).toEqual(['1,5 porciones', '0 porciones']);
  });

  it('con la misma hora ordena por tiempo de comida, usa la hora del primer detalle y deja al final las sin hora', () => {
    const tiempos = tiemposDeMinuta([
      detalle(1, DESAYUNO, '10:00 AM', CEREALES, 1),
      detalle(2, DESAYUNO, '11:00 AM', FRUTAS, 1),
      detalle(3, COLACION, '10:00 AM', CEREALES, 1),
      detalle(4, CENA, '', CEREALES, 1)
    ]);
    expect(tiempos.map(tiempo => [tiempo.nombre, tiempo.hora])).toEqual([['Desayuno', '10:00'], ['Colación', '10:00'], ['Cena', '']]);
    expect(tiemposDeMinuta([])).toEqual([]);
  });

  it('la adecuación va con los nombres de la web y dos decimales, con coma', () => {
    expect(filasAdecuacion({ porc_adecuacion_calorico: 95.5, porc_adec_proteinas: '102.25', porc_adec_carbohidratos: 88, porc_adec_lipidos: null }))
      .toEqual([
        { nombre: 'Calórico', valor: '95,50 %' },
        { nombre: 'Proteínas', valor: '102,25 %' },
        { nombre: 'Carbohidratos', valor: '88,00 %' },
        { nombre: 'Lípidos', valor: '—' }
      ]);
  });

  it('«Ver minuta» ofrece las anteriores, de la más reciente a la más antigua, con el texto de la web', () => {
    const fechas = [
      { id_minuta: 3, fecha_minuta: '2026-09-06' },
      { id_minuta: 9, fecha_minuta: '2026-10-25' },
      { id_minuta: 5, fecha_minuta: '2026-10-17' }
    ];
    const minutas = minutasDelPaciente(fechas);
    // La más reciente es la actual, y no se repite entre las anteriores
    expect(minutas.actual).toEqual({ id_minuta: 9, fecha_minuta: '2026-10-25' });
    expect(minutas.anteriores).toEqual([
      { id_minuta: 5, fecha_minuta: '2026-10-17', texto: 'Minuta del 17 de octubre de 2026' },
      { id_minuta: 3, fecha_minuta: '2026-09-06', texto: 'Minuta del 6 de septiembre de 2026' }
    ]);
    // La lista que llega no cambia de orden
    expect(fechas[0].id_minuta).toBe(3);
    // Con una sola minuta no hay nada que elegir, y sin minutas no hay actual
    expect(minutasDelPaciente([{ id_minuta: 4, fecha_minuta: '2026-10-25' }]))
      .toEqual({ actual: { id_minuta: 4, fecha_minuta: '2026-10-25' }, anteriores: [] });
    expect(minutasDelPaciente([])).toEqual({ actual: null, anteriores: [] });
  });

  it('arma las tarjetas que se editan con la hora en 24 horas, las porciones como número y los grupos por id', () => {
    const bloques = bloquesDeMinuta([
      detalle(10, DESAYUNO, '08:00 AM', LACTEOS, 1),
      detalle(11, DESAYUNO, '08:00 AM', CEREALES, '2.00'),
      detalle(20, ALMUERZO, '01:30 PM', CEREALES, '1.50'),
      detalle(30, CENA, '07:00 AM', FRUTAS, 0)
    ]);
    // El mismo orden que las tarjetas de solo lectura: por hora
    expect(bloques.map(tarjeta => [tarjeta.idTiempo, tarjeta.hora, tarjeta.guardado])).toEqual([[5, '07:00', true], [1, '08:00', true], [3, '13:30', true]]);
    expect(bloques[1].grupos).toEqual([fila(1, 'Cereales', 2), fila(4, 'Lácteos', 1)]);
    expect(bloques[2].grupos).toEqual([fila(1, 'Cereales', 1.5)]);
    // El 0 que guardó la web llega como 0: al guardar, la revisión lo pide mayor que 0
    expect(bloques[0].grupos).toEqual([fila(2, 'Frutas', 0)]);
    expect(bloquesDeMinuta([])).toEqual([]);
  });

  it('al cambiar una hora ordena las tarjetas como al cargar, con las nuevas sin hora ni tiempo al final', () => {
    const desayuno = bloque(1, '08:00');
    const almuerzo = bloque(3, '13:30');
    const nueva = bloque(null, '');
    almuerzo.hora = '07:00';
    expect(ordenarBloques([desayuno, almuerzo, nueva])).toEqual([almuerzo, desayuno, nueva]);
    // Con la misma hora, por tiempo de comida, y la que todavía no tiene tiempo después
    const colacion = bloque(2, '08:00');
    const sinTiempo = bloque(null, '08:00');
    expect(ordenarBloques([sinTiempo, colacion, desayuno])).toEqual([desayuno, colacion, sinTiempo]);
  });

  it('una tarjeta elige los tiempos que no usan las otras, y suma los grupos que le faltan con 1 porción, por id', () => {
    const tiempos = [
      { id_tiempo_comida: 1, descripcion: 'Desayuno' },
      { id_tiempo_comida: 2, descripcion: 'Colación' },
      { id_tiempo_comida: 3, descripcion: 'Almuerzo' }
    ];
    const desayuno = bloque(1, '08:00', [fila(4, 'Lácteos', 2)]);
    const nueva = bloque(null, '');
    expect(tiemposLibres(tiempos, [desayuno, nueva], nueva).map(tiempo => tiempo.descripcion)).toEqual(['Colación', 'Almuerzo']);
    // La lista de una tarjeta incluye su propio tiempo
    expect(tiemposLibres(tiempos, [desayuno, nueva], desayuno).map(tiempo => tiempo.descripcion)).toEqual(['Desayuno', 'Colación', 'Almuerzo']);

    const grupos: GrupoAlimenticio[] = [
      { id_grupo_alimenticio: 1, descripcion: 'Cereales' },
      { id_grupo_alimenticio: 2, descripcion: 'Frutas' },
      { id_grupo_alimenticio: 4, descripcion: 'Lácteos' }
    ];
    expect(gruposLibres(grupos, desayuno).map(grupo => grupo.descripcion)).toEqual(['Cereales', 'Frutas']);
    anadirGrupo(desayuno, grupos[0]);
    expect(desayuno.grupos).toEqual([fila(1, 'Cereales', 1), fila(4, 'Lácteos', 2)]);
    expect(gruposLibres(grupos, desayuno).map(grupo => grupo.descripcion)).toEqual(['Frutas']);
  });

  it('antes de guardar pide tiempo y hora en las tarjetas con grupos, y porciones mayores que 0 hasta 999,99', () => {
    const valida = bloque(1, '08:00', [fila(1, 'Cereales', 0.5), fila(4, 'Lácteos', 999.99)]);
    // Una tarjeta sin grupos no se revisa
    expect(validarMinuta([valida, bloque(null, '')])).toBeNull();
    expect(validarMinuta([bloque(1, '', [fila(1, 'Cereales', 1)])]))
      .toEqual({ titulo: 'Campos incompletos', mensaje: 'Elige el tiempo de comida y la hora de cada tarjeta con grupos.' });
    expect(validarMinuta([bloque(null, '08:00', [fila(1, 'Cereales', 1)])])?.mensaje)
      .toBe('Elige el tiempo de comida y la hora de cada tarjeta con grupos.');
    // El campo vacío llega como null
    for (const porciones of [0, -1, 1000, null]) {
      expect(validarMinuta([bloque(1, '08:00', [fila(1, 'Cereales', porciones)])])?.mensaje)
        .toBe('Las porciones de cada grupo deben ser mayores que 0 y no pasar de 999,99.');
    }
  });

  it('envía cada grupo con el tiempo y la hora «HH:MM» de su tarjeta, en el orden de la pantalla', () => {
    const desayuno = bloque(1, '08:00', [fila(1, 'Cereales', 2), fila(4, 'Lácteos', 1)]);
    const almuerzo = bloque(3, '13:30', [fila(1, 'Cereales', 1.5)]);
    const envios = enviosDeMinuta(110, [desayuno, almuerzo, bloque(null, '')]);
    expect(envios.map(envio => envio.cuerpo)).toEqual([
      { pacienteId: 110, numeroPorcionesGrupo: 2, grupoAlimenticioId: 1, tiempoComidaId: 1, horaTiempoComida: '08:00' },
      { pacienteId: 110, numeroPorcionesGrupo: 1, grupoAlimenticioId: 4, tiempoComidaId: 1, horaTiempoComida: '08:00' },
      { pacienteId: 110, numeroPorcionesGrupo: 1.5, grupoAlimenticioId: 1, tiempoComidaId: 3, horaTiempoComida: '13:30' }
    ]);
    // Cada envío lleva su tarjeta, que queda guardada al guardarse
    expect(envios[2].bloque).toBe(almuerzo);
    expect(enviosDeMinuta(110, [])).toEqual([]);
  });

  it('quitar un grupo y después la tarjeta guardada deja un solo borrado; una tarjeta sin guardar no deja ninguno', () => {
    const almuerzo: BloqueMinuta = { idTiempo: 3, hora: '13:30', guardado: true, grupos: [fila(2, 'Cereales', 1), fila(9, 'Carnes bajas en grasa', 2)] };
    const delGrupo = borradoDeBloque(almuerzo, 'Almuerzo');
    const deLaTarjeta = borradoDeBloque(almuerzo, 'Almuerzo');
    expect(delGrupo).toEqual({ idTiempo: 3, nombre: 'Almuerzo' });
    expect(borradosSinRepetir(delGrupo && deLaTarjeta ? [delGrupo, deLaTarjeta] : [])).toEqual([{ idTiempo: 3, nombre: 'Almuerzo' }]);
    expect(borradoDeBloque(bloque(3, '13:30', [fila(2, 'Cereales', 1)]), 'Almuerzo')).toBeNull();
    expect(borradosSinRepetir([])).toEqual([]);
  });

  it('un grupo quitado de una tarjeta guardada borra su tiempo, y los grupos que quedan se vuelven a enviar', () => {
    const desayuno: BloqueMinuta = { idTiempo: 1, hora: '08:00', guardado: true, grupos: [fila(1, 'Frutas', 1), fila(2, 'Cereales', 2)] };
    const borrado = borradoDeBloque(desayuno, 'Desayuno');
    desayuno.grupos = desayuno.grupos.filter(grupo => grupo.idGrupo !== 1);
    expect(borrado).toEqual({ idTiempo: 1, nombre: 'Desayuno' });
    expect(enviosDeMinuta(110, [desayuno]).map(envio => envio.cuerpo)).toEqual([
      { pacienteId: 110, numeroPorcionesGrupo: 2, grupoAlimenticioId: 2, tiempoComidaId: 1, horaTiempoComida: '08:00' }
    ]);
  });

  it('solo se borra cuando la minuta actual es la de hoy', () => {
    expect(borraEnLaDeHoy({ id_minuta: 9, fecha_minuta: '2026-11-15' }, '2026-11-15')).toBe(true);
    // Con la hora, como puede entregarla la API
    expect(borraEnLaDeHoy({ id_minuta: 9, fecha_minuta: '2026-11-15T00:00:00.000Z' }, '2026-11-15')).toBe(true);
    // De otro día, o si el día cambió con la página abierta
    expect(borraEnLaDeHoy({ id_minuta: 9, fecha_minuta: '2026-11-14' }, '2026-11-15')).toBe(false);
    expect(borraEnLaDeHoy(null, '2026-11-15')).toBe(false);
  });

  it('la minuta generada va con los tiempos por hora, aunque la base los entregue por id', () => {
    // Como la entrega la base: por id de tiempo de comida
    const minuta: MinutaGenerada = {
      id_paciente: 110,
      id_minuta: 7,
      tiempos_de_comida: [
        { tiempo_comida: 'Desayuno', hora_sugerida: '09:00', grupos: null },
        { tiempo_comida: 'Colación', hora_sugerida: '07:30', grupos: null },
        { tiempo_comida: 'Almuerzo', hora_sugerida: '13:00', grupos: null }
      ]
    };
    expect(textoDeLaMinuta(minuta).map(tiempo => [tiempo.nombre, tiempo.hora]))
      .toEqual([['Colación', '07:30'], ['Desayuno', '09:00'], ['Almuerzo', '13:00']]);
    expect(textoDeLaMinuta({ id_paciente: 110, id_minuta: 7, tiempos_de_comida: null })).toEqual([]);
  });

  it('cada grupo lleva sus opciones como las arma la base, una por línea, con la cantidad en fracción', () => {
    const minuta: MinutaGenerada = {
      id_paciente: 110,
      id_minuta: 7,
      tiempos_de_comida: [{
        tiempo_comida: 'Desayuno',
        hora_sugerida: '08:00',
        grupos: [
          {
            grupo_descripcion: 'Cereales',
            opciones: [
              { alimento: 'avena', cantidad: '1/2', medida: 'taza' },
              { alimento: 'pan integral', cantidad: '1 1/2', medida: 'rebanada' }
            ]
          },
          { grupo_descripcion: 'Lácteos bajos en grasas', opciones: [{ alimento: 'leche descremada', cantidad: '1', medida: 'taza' }] }
        ]
      }]
    };
    expect(textoDeLaMinuta(minuta)[0].grupos).toEqual([
      { nombre: 'Cereales', texto: '• 1/2 taza de avena\n• 1 1/2 rebanada de pan integral' },
      { nombre: 'Lácteos bajos en grasas', texto: '• 1 taza de leche descremada' }
    ]);
  });

  it('un tiempo sin grupos con alimentos queda sin grupos, y una opción sin medida no dice «null»', () => {
    const minuta: MinutaGenerada = {
      id_paciente: 110,
      id_minuta: 7,
      tiempos_de_comida: [
        { tiempo_comida: 'Once', hora_sugerida: '17:00', grupos: null },
        { tiempo_comida: 'Cena', hora_sugerida: '20:00', grupos: [{ grupo_descripcion: 'Frutas', opciones: [{ alimento: 'manzana', cantidad: '1', medida: null }] }] }
      ]
    };
    const tiempos = textoDeLaMinuta(minuta);
    expect(tiempos[0]).toEqual({ nombre: 'Once', hora: '17:00', grupos: [] });
    expect(tiempos[1].grupos[0].texto).toBe('• 1 de manzana');
  });

  it('cada dosis de insulina lleva la hora «HH:MM», el nombre del momento y las unidades con coma', () => {
    const dosis: DosisInsulina[] = [
      {
        tipo_insulina: 'NPH', nombre_comercial: 'Humulin N', dosis_unidades: 10, horario_admin: '07:30:00', momento_dia: 'pre_desayuno',
        combinado_hgo: true, detalle_hgo: 'Metformina 850 mg'
      },
      {
        tipo_insulina: 'Rápida', nombre_comercial: null, dosis_unidades: '4.5', horario_admin: '22:00:00', momento_dia: 'bedtime',
        combinado_hgo: true, detalle_hgo: null
      },
      // Un momento que no está en la lista va como llega
      { tipo_insulina: 'Glargina', nombre_comercial: '', dosis_unidades: null, horario_admin: null, momento_dia: 'media_tarde', combinado_hgo: null, detalle_hgo: null }
    ];
    expect(dosisDeInsulina(dosis)).toEqual([
      { hora: '07:30', momento: 'Pre desayuno', tipo: 'NPH', comercial: 'Humulin N', unidades: '10', hgo: 'Metformina 850 mg' },
      { hora: '22:00', momento: 'Bedtime', tipo: 'Rápida', comercial: '—', unidades: '4,5', hgo: 'Sí' },
      { hora: '—', momento: 'media_tarde', tipo: 'Glargina', comercial: '—', unidades: '—', hgo: 'No' }
    ]);
  });

  it('la prescripción de ejercicio va en las tres filas de la web, con «—» en lo que falta', () => {
    const prescripcion: PrescripcionEjercicio = {
      tipo_aerobico: 'Caminata', freq_aerobico_sem: 3, int_aerobico: 'Moderada', tiempo_aerobico_min: 30,
      tipo_fuerza: null, freq_fuerza_sem: 2, int_fuerza: 'Leve', series_reps: null,
      flex_balance_sem: null, supervision: false, semaforo: 'AMARILLO', indicaciones: '  '
    };
    expect(textoDelEjercicio(prescripcion)).toEqual({
      filas: [
        { componente: 'Aeróbico', tipo: 'Caminata', frecuencia: '3 días/sem', intensidad: 'Moderada', detalle: '30 min/sesión' },
        { componente: 'Fuerza', tipo: '—', frecuencia: '2 días/sem', intensidad: 'Leve', detalle: '—' },
        { componente: 'Flexibilidad / balance', tipo: '—', frecuencia: '—', intensidad: '—', detalle: '—' }
      ],
      supervision: 'No',
      semaforo: 'Amarillo',
      indicaciones: ''
    });
    expect(textoDelEjercicio({ ...prescripcion, supervision: true, semaforo: 'azul', indicaciones: 'Hidratarse' }))
      .toEqual(jasmine.objectContaining({ supervision: 'Sí', semaforo: 'azul', indicaciones: 'Hidratarse' }));
  });

});
