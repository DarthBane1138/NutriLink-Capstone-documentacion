import {
  AlimentoRegistro, BloqueComida, Borrado, barrasAdecuacion, bloquesDesdeDetalles, borradoDeAlimento, borradoDeTiempo, borradosEnOrden,
  botonesRequisitos, cantidadesDeFila, enviosDeGuardado, filasResumen, limiteEje, nombreDeFila, ordenarPorHora, porcionDe, porcionesTexto,
  registrosAnteriores, requisitosFaltantes, tiemposLibres, validarRegistro
} from './registro-24-horas';

// Un alimento como lo entrega la API: los números, como texto
function alimento(id: number, nombre: string, kcal: string): AlimentoRegistro {
  return {
    id_alimento: id, nombre_alimento: nombre, medida: 'taza', numero_medida: '1.00', masa: '240.00', kcal,
    proteinas_gr: '8.00', carbohidratos_gr: '12.00', lipidos_gr: '8.00', n3_gr: '0.04', vit_a_mcg: null, vit_b12_mcg: '1.10',
    calcio_mg: '300.00', hierro_mg: '0.10', selenio_mcg: '8.00', zinc_mg: '1.00', potasio_mg: '350.00', sodio_mg: '100.00'
  };
}

describe('registro de 24 horas', () => {
  const CON_ACTIVIDAD = { id_actividad_fisica: 5, valor_naf: '1.50' };
  const SIN_ACTIVIDAD = { id_actividad_fisica: null, valor_naf: null };
  const FACTOR_NORMAL = { descripcion: 'Normal', valor_factor: '0.00' };

  it('el resumen tiene los 13 nutrientes de la web, con sus decimales y coma', () => {
    const filas = filasResumen({
      id_dieta_previa: 1, fecha_dieta: '2026-11-08', notas_generales_dieta: null,
      totales_consumidos: { dieta_calorias: 1850.4, dieta_proteinas: 60.24, dieta_n3: 1.5 },
      requerimientos: { requerimiento_calorico: 2296, requerimiento_proteinas: '114.8', requerimiento_n3: 3.4 },
      adecuacion: { porc_adecuacion_calorico: 80.59, porc_adec_proteinas: 52.47, porc_adec_n3: 44.12 }
    });
    expect(filas.map(fila => fila.nombre)).toEqual([
      'Energía', 'Proteínas', 'Carbohidratos', 'Lípidos', 'Omega 3', 'Vitamina A', 'Vitamina B12',
      'Calcio', 'Hierro', 'Selenio', 'Zinc', 'Potasio', 'Sodio'
    ]);
    // Según la versión del navegador, es-CL agrupa o no los miles cuando el número tiene 4 cifras
    expect(filas[0].consumido).toMatch(/^1\.?850$/);
    expect(filas[0].requerimiento).toMatch(/^2\.?296$/);
    expect(filas[0].adecuacion).toBe('80,6 %');
    expect(filas[1]).toEqual({ nombre: 'Proteínas', unidad: 'g', consumido: '60,2', requerimiento: '114,8', adecuacion: '52,5 %' });
    // El omega 3 lleva dos decimales
    expect(filas[4]).toEqual({ nombre: 'Omega 3', unidad: 'g', consumido: '1,50', requerimiento: '3,40', adecuacion: '44,1 %' });
    expect(filas[2]).toEqual({ nombre: 'Carbohidratos', unidad: 'g', consumido: '—', requerimiento: '—', adecuacion: '—' });

    const vacio = filasResumen({
      id_dieta_previa: 1, fecha_dieta: '2026-11-08', notas_generales_dieta: null, totales_consumidos: null, requerimientos: null, adecuacion: null
    });
    expect(vacio.every(fila => fila.consumido === '—' && fila.requerimiento === '—' && fila.adecuacion === '—')).toBeTrue();
  });

  it('el gráfico va de menor a mayor %, con las zonas de la web, y sin los nutrientes sin %', () => {
    const barras = barrasAdecuacion({ porc_adecuacion_calorico: 112.4, porc_adec_proteinas: 90, porc_adec_lipidos: 89.99, porc_adec_n3: null, porc_adec_sodio: '110' });
    // 90 y 110 cuentan como adecuados, como en la web
    expect(barras).toEqual([
      { nombre: 'Lípidos', valor: 89.99, zona: 'baja' },
      { nombre: 'Proteínas', valor: 90, zona: 'adecuada' },
      { nombre: 'Sodio', valor: 110, zona: 'adecuada' },
      { nombre: 'Energía', valor: 112.4, zona: 'alta' }
    ]);
    expect(barrasAdecuacion(null)).toEqual([]);
    // El eje llega al menos a 120 %, o a un 15 % más que la barra más larga
    expect(limiteEje(barras)).toBeCloseTo(129.26, 2);
    expect(limiteEje([{ nombre: 'Energía', valor: 21.6, zona: 'baja' }])).toBe(120);
  });

  it('arma una tarjeta por tiempo de comida, ordenadas por hora, y reconoce los alimentos que no están en la lista', () => {
    const leche = alimento(10, 'Leche entera', '150.00');
    const arroz = alimento(20, 'Arroz', '200.00');
    const bloques = bloquesDesdeDetalles([
      { id_detalle_dieta: 3, numero_porciones_dieta: '1.50', hora_tiempo_comida: '13:00', id_tiempo_comida: 3, dieta_diaria_id_dieta_previa: 7, alimento_id_alimento: 20 },
      { id_detalle_dieta: 1, numero_porciones_dieta: '1.00', hora_tiempo_comida: '08:00', id_tiempo_comida: 1, dieta_diaria_id_dieta_previa: 7, alimento_id_alimento: 10 },
      { id_detalle_dieta: 2, numero_porciones_dieta: '2.00', hora_tiempo_comida: '08:00', id_tiempo_comida: 1, dieta_diaria_id_dieta_previa: 7, alimento_id_alimento: 99 }
    ], [leche, arroz]);
    expect(bloques.map(bloque => [bloque.idTiempo, bloque.hora, bloque.guardado])).toEqual([[1, '08:00', true], [3, '13:00', true]]);
    // El 99 lo creó otro nutricionista: se conoce solo su id
    expect(bloques[0].filas).toEqual([
      { idAlimento: 10, alimento: leche, porciones: 1, guardada: true },
      { idAlimento: 99, alimento: null, porciones: 2, guardada: true }
    ]);
    expect(bloques[1].filas[0].porciones).toBe(1.5);

    // Las tarjetas sin hora van al final, y un tiempo usado no se ofrece en las otras
    const nueva: BloqueComida = { idTiempo: null, hora: '', guardado: false, filas: [] };
    const temprana: BloqueComida = { idTiempo: 2, hora: '06:30', guardado: false, filas: [] };
    expect(ordenarPorHora([nueva, ...bloques, temprana]).map(bloque => bloque.hora)).toEqual(['06:30', '08:00', '13:00', '']);
    const tiempos = [1, 2, 3, 4].map(id => ({ id_tiempo_comida: id, descripcion: `Tiempo ${id}` }));
    expect(tiemposLibres(tiempos, [...bloques, nueva], nueva).map(tiempo => tiempo.id_tiempo_comida)).toEqual([2, 4]);
    expect(tiemposLibres(tiempos, [...bloques, nueva], bloques[0]).map(tiempo => tiempo.id_tiempo_comida)).toEqual([1, 2, 4]);
  });

  it('cada alimento suma sus porciones, y su porción se lee como en la web', () => {
    const leche = alimento(10, 'Leche entera', '150.00');
    expect(porcionDe(leche)).toBe('1 porción = 1,00 taza, 240 g');
    expect(porcionDe({ ...leche, medida: null, masa: '33.5' })).toBe('1 porción = 33,5 g');

    const cantidades = cantidadesDeFila(leche, 1.5);
    expect(cantidades.gramos).toBe('360');
    expect(cantidades.nutrientes.length).toBe(13);
    expect(cantidades.nutrientes.slice(0, 4).map(nutriente => nutriente.valor)).toEqual(['225', '12,0', '18,0', '12,0']);
    expect(cantidades.nutrientes[4]).toEqual({ nombre: 'Omega 3', unidad: 'g', valor: '0,06' });
    // Sin dato, como la web: 0
    expect(cantidades.nutrientes[5].valor).toBe('0,0');
    // Sin porciones válidas, todo da 0
    expect(cantidadesDeFila(leche, null).nutrientes[0].valor).toBe('0');

    // En un registro anterior, las porciones se leen como texto
    expect([1, 1.5, 2, null].map(porciones => porcionesTexto(porciones))).toEqual(['1 porción', '1,5 porciones', '2 porciones', '—']);
  });

  it('«Ver registro» ofrece los registros de otros días, del más reciente al más antiguo, con el texto de la web', () => {
    const opciones = registrosAnteriores([
      { id_dieta: 5, fecha_dieta: '2025-06-03' },
      { id_dieta: 9, fecha_dieta: '2026-11-08' },
      { id_dieta: 7, fecha_dieta: '2026-10-30' }
    ], '2026-11-08');
    // El de hoy no va: es «Registro de hoy (editable)»
    expect(opciones).toEqual([
      { id_dieta: 7, fecha_dieta: '2026-10-30', texto: 'Registro del 30 de octubre de 2026' },
      { id_dieta: 5, fecha_dieta: '2025-06-03', texto: 'Registro del 3 de junio de 2025' }
    ]);
    expect(registrosAnteriores([], '2026-11-08')).toEqual([]);
  });

  it('antes de guardar pide lo de la web, y envía cada alimento con las notas', () => {
    const leche = alimento(10, 'Leche entera', '150.00');
    const fila = (porciones: number | null) => ({ idAlimento: 10, alimento: leche, porciones, guardada: false });
    const desayuno: BloqueComida = { idTiempo: 1, hora: '08:00', guardado: false, filas: [fila(1)] };
    const vacia: BloqueComida = { idTiempo: null, hora: '', guardado: false, filas: [] };

    // La tarjeta vacía se ignora
    expect(validarRegistro([desayuno, vacia])).toBeNull();
    expect(validarRegistro([{ ...desayuno, hora: '' }])?.mensaje).toBe('Elige el tiempo de comida y la hora de cada tarjeta con alimentos.');
    for (const porciones of [0, null, 1000]) {
      expect(validarRegistro([{ ...desayuno, filas: [fila(porciones)] }])?.mensaje)
        .toBe('Las porciones de cada alimento deben ser mayores que 0 y no pasar de 999,99.');
    }

    const envios = enviosDeGuardado(48, [desayuno, vacia], '  Agua: 1 litro ');
    expect(envios.length).toBe(1);
    expect(envios[0].fila).toBe(desayuno.filas[0]);
    expect(envios[0].cuerpo).toEqual({ pacienteId: 48, horaTiempoComida: '08:00', tiempoComidaId: 1, numeroPorciones: 1, alimentoId: 10, notas: 'Agua: 1 litro' });
    // Sin notas, va null
    expect(enviosDeGuardado(48, [desayuno], '   ')[0].cuerpo.notas).toBeNull();
  });

  it('lo quitado que estaba guardado se borra al guardar: primero los tiempos y después los alimentos de los demás', () => {
    const leche = { idAlimento: 10, alimento: alimento(10, 'Leche entera', '150.00'), porciones: 1, guardada: true };
    const otro = { idAlimento: 99, alimento: null, porciones: 2, guardada: true };
    const nueva = { idAlimento: 20, alimento: alimento(20, 'Arroz', '200.00'), porciones: 1, guardada: false };
    const desayuno: BloqueComida = { idTiempo: 1, hora: '08:00', guardado: true, filas: [leche, otro, nueva] };
    const sinGuardar: BloqueComida = { idTiempo: 4, hora: '20:00', guardado: false, filas: [] };

    expect(borradoDeAlimento(desayuno, leche)).toEqual({ tipo: 'alimento', idTiempo: 1, idAlimento: 10, nombre: 'Leche entera' });
    // El que lo creó otro nutricionista se nombra por su id
    expect(nombreDeFila(otro)).toBe('el alimento 99');
    // Lo que no se ha guardado solo sale de la pantalla
    expect(borradoDeAlimento(desayuno, nueva)).toBeNull();
    expect(borradoDeTiempo(desayuno, 'Desayuno')).toEqual({ tipo: 'tiempo', idTiempo: 1, nombre: 'Desayuno' });
    expect(borradoDeTiempo(sinGuardar, 'Cena')).toBeNull();

    // Borrar el Desayuno ya se lleva su leche, y lo repetido va una vez
    const arrozAlmuerzo: Borrado = { tipo: 'alimento', idTiempo: 3, idAlimento: 20, nombre: 'Arroz' };
    const lecheDesayuno: Borrado = { tipo: 'alimento', idTiempo: 1, idAlimento: 10, nombre: 'Leche entera' };
    const tiempoDesayuno: Borrado = { tipo: 'tiempo', idTiempo: 1, nombre: 'Desayuno' };
    expect(borradosEnOrden([lecheDesayuno, arrozAlmuerzo, tiempoDesayuno, { ...arrozAlmuerzo }, { ...tiempoDesayuno }]))
      .toEqual([tiempoDesayuno, arrozAlmuerzo]);
    expect(borradosEnOrden([])).toEqual([]);
  });

  it('pide lo mismo que la web, con la actividad física desde los 2 años', () => {
    expect(requisitosFaltantes(CON_ACTIVIDAD, FACTOR_NORMAL, true, false)).toEqual([]);
    // El factor «Normal» vale 0: cuenta como elegido
    expect(requisitosFaltantes(CON_ACTIVIDAD, { descripcion: 'Normal', valor_factor: 0 }, true, false)).toEqual([]);
    // Bajo los 2 años, la actividad no se pide
    expect(requisitosFaltantes(SIN_ACTIVIDAD, FACTOR_NORMAL, true, true)).toEqual([]);

    const faltaTodo = requisitosFaltantes(SIN_ACTIVIDAD, { descripcion: null, valor_factor: null }, false, false);
    expect(faltaTodo.map(faltante => faltante.texto)).toEqual([
      'La actividad física, que se elige en Requerimientos.',
      'El factor patológico, que se elige en Historial clínico.',
      'Un requerimiento guardado, que se calcula en Requerimientos.'
    ]);
    // Un botón por página, en el orden de lo que falta
    expect(botonesRequisitos(faltaTodo)).toEqual([
      { destino: 'requerimientos', texto: 'Ir a Requerimientos' },
      { destino: 'historial-clinico', texto: 'Ir a Historial clínico' }
    ]);
  });
});
