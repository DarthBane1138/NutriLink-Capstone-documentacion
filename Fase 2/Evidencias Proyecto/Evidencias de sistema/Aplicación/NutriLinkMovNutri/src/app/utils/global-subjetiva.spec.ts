import {
  ANAMNESIS_HOSPITALIZADO, CLASE_HOSPITALIZADO, EXAMEN_HOSPITALIZADO, HISTORIA_PREDIALISIS, ITEMS_HEMODIALISIS, calcularPerdida, categoriaHd,
  categoriaPre, claseElegida, fechaDeEncuesta, formulaPerdida, interpretacionHd, nombreDeTipo, opcionesDeEncuestas, respuestasParaGuardar,
  textoOpcion, textoResultado, totalHemodialisis
} from './global-subjetiva';

describe('encuesta global subjetiva', () => {
  // La prueba del teléfono: 5 kg perdidos y 70 de peso actual, y la opción 2 en los otros siete ítems
  const HEMODIALISIS = {
    perdida_6m_kg: 5, peso_habitual_kg: 75, peso_actual_kg: 70,
    ingesta: '2', sintomas_gi: '2', funcional: '2', comorbilidad: '2', grasa: '2', musculo: '2', edema: '2'
  };

  it('los ítems de hemodiálisis son los ocho de la web, con su número adelante', () => {
    expect(ITEMS_HEMODIALISIS.map(item => item.clave)).toEqual([
      'perdida_peso', 'ingesta', 'sintomas_gi', 'funcional', 'comorbilidad', 'grasa', 'musculo', 'edema'
    ]);
    expect(ITEMS_HEMODIALISIS[0].opciones[2]).toEqual({ valor: '3', texto: '3. 5–10%' });
    expect(nombreDeTipo('hemodialisis')).toBe('Hemodiálisis');
    expect(nombreDeTipo('otro')).toBe('otro');
  });

  it('la pérdida de peso se calcula como en la web, también con los números como texto', () => {
    expect(calcularPerdida(HEMODIALISIS)).toEqual({ perdida: 5, actual: 70, anterior: 75, porcentaje: 6.7 });
    // Guardada desde la web
    expect(calcularPerdida({ perdida_6m_kg: '2', peso_actual_kg: '70' })?.porcentaje).toBe(2.8);
    expect(calcularPerdida({ perdida_6m_kg: 5 })).toBeNull();
    expect(calcularPerdida({ perdida_6m_kg: -1, peso_actual_kg: 70 })).toBeNull();
    expect(calcularPerdida({ perdida_6m_kg: 0, peso_actual_kg: 0 })).toBeNull();
  });

  it('el ítem de la pérdida y la interpretación del total tienen los cortes de la web y la base', () => {
    expect([0, 4.9, 5, 9.9, 10, 15, 15.1].map(categoriaHd)).toEqual([1, 2, 3, 3, 4, 4, 5]);
    expect([8, 9, 23, 24, 31, 32, 39, 40].map(interpretacionHd)).toEqual([
      'Normal', 'Desnutrición leve', 'Desnutrición leve', 'Desnutrición moderada', 'Desnutrición moderada',
      'Desnutrición grave', 'Desnutrición grave', 'Desnutrición gravísima'
    ]);
  });

  it('la fórmula muestra los números cuando se pueden calcular', () => {
    const lineas = formulaPerdida(calcularPerdida(HEMODIALISIS));
    expect(lineas.slice(2)).toEqual([
      { texto: 'Peso anterior = 70 + 5 = ', resultado: '75 kg' },
      { texto: '% de pérdida = 5 / 75 × 100 = ', resultado: '6,7%' }
    ]);
    expect(formulaPerdida(null)[2].texto).toBe('El porcentaje aparece al anotar la pérdida de 6 meses y el peso actual.');
  });

  it('el total aparece solo con la pérdida y los otros siete ítems completos', () => {
    expect(totalHemodialisis(HEMODIALISIS)).toEqual({ total: 17, interpretacion: 'Desnutrición leve' });
    expect(totalHemodialisis({ ...HEMODIALISIS, edema: undefined })).toBeNull();
    expect(totalHemodialisis({ ...HEMODIALISIS, peso_actual_kg: null })).toBeNull();
  });

  it('envía lo que envía la web: las respuestas, el peso anterior, el % y el ítem calculado', () => {
    expect(respuestasParaGuardar('hemodialisis', HEMODIALISIS)).toEqual({
      ...HEMODIALISIS, peso_anterior_kg: 75, porcentaje_perdida: 6.7, perdida_peso: 3
    });
    // Sin los pesos, la base dice qué falta
    expect(respuestasParaGuardar('hemodialisis', { ingesta: '1' })).toEqual({ ingesta: '1' });
  });

  it('prediálisis marca el cambio porcentual con los cortes de la web y la base, y lo envía', () => {
    expect([0, 4.9, 5, 10, 10.1].map(categoriaPre)).toEqual(['menor_5', 'menor_5', '5_10', '5_10', 'mayor_10']);
    // La prueba del teléfono: 2 kg perdidos y 70 de peso actual dan 2,8 %
    const predialisis = { perdida_6m_kg: 2, peso_habitual_kg: 72, peso_actual_kg: 70, clase: 'B' };
    expect(respuestasParaGuardar('predialisis', predialisis)).toEqual({
      ...predialisis, peso_anterior_kg: 72, porcentaje_perdida: 2.8, cambio_porcentual: 'menor_5'
    });
  });

  it('hospitalizado envía el % escrito a mano, sin calcular nada', () => {
    const hospitalizado = { perdida_6m_kg: 2, peso_actual_kg: 70, porcentaje_perdida: 4, clase: 'bien_nutrido' };
    expect(respuestasParaGuardar('hospitalizado', hospitalizado)).toEqual(hospitalizado);
  });

  it('los campos de prediálisis y hospitalizado tienen las claves que valida la base, y la clase su texto de la web', () => {
    expect(HISTORIA_PREDIALISIS.map(campo => campo.clave)).toEqual([
      'ultimas_2_semanas', 'ingesta_cambio', 'ingesta_semanas', 'ingesta_tipo', 'sintomas', 'deterioro', 'cambio_funcional'
    ]);
    expect(ANAMNESIS_HOSPITALIZADO.filter(campo => campo.tipo === 'numero' && campo.entero).map(campo => campo.clave))
      .toEqual(['ingesta_dias', 'funcional_dias']);
    expect(EXAMEN_HOSPITALIZADO.map(campo => campo.clave)).toEqual(['grasa', 'musculo', 'edema_tobillos', 'edema_sacro', 'ascitis']);
    expect(CLASE_HOSPITALIZADO[0].opciones.map(opcion => opcion.valor)).toEqual(['bien_nutrido', 'moderado', 'grave']);

    expect(claseElegida({ clase: 'B' })).toBe('Malnutrición leve/moderada');
    expect(claseElegida({ clase: 'moderado' })).toBe('Moderadamente desnutrido o sospecha de desnutrición');
    expect(claseElegida({})).toBeNull();
  });

  it('«Ver encuesta» va en el orden de la API, con la fecha y la hora de Chile cortas y el tipo', () => {
    const opciones = opcionesDeEncuestas([
      { id_encuesta: 9, fecha: '2026-11-12T01:30:00.000Z', tipo: 'hospitalizado', respuestas: {}, puntaje: null, resultado: 'Bien nutrido' },
      { id_encuesta: 7, fecha: '2026-11-11T18:32:00.000Z', tipo: 'hemodialisis', respuestas: {}, puntaje: 17, resultado: 'Desnutrición leve' }
    ]);
    expect(opciones).toEqual([
      { id: 9, texto: '12-11-2026 01:30 · Hospitalizado' },
      { id: 7, texto: '11-11-2026 18:32 · Hemodiálisis' }
    ]);
  });

  it('una encuesta guardada muestra su hora de Chile, su resultado y sus opciones marcadas', () => {
    expect(fechaDeEncuesta({ fecha: '2026-11-11T18:32:00.000Z' })).toBe('11 de noviembre de 2026, 18:32');
    expect(textoResultado({ resultado: 'Desnutrición leve', puntaje: 17 })).toBe('Desnutrición leve · 17 puntos');
    expect(textoResultado({ resultado: 'Bien nutrido', puntaje: null })).toBe('Bien nutrido');
    // La base guarda como número la pérdida de peso que calcula
    expect(textoOpcion(3)).toBe('3');
    expect(textoOpcion('2')).toBe('2');
    expect(textoOpcion(undefined)).toBeNull();
    expect(textoOpcion('')).toBeNull();
  });
});
