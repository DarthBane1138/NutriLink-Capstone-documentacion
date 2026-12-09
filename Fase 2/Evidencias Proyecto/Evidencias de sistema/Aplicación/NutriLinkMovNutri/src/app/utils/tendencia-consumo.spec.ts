import {
  AlimentoEncuesta, arcoDelPuntaje, avanceEncuesta, colorDeCategoria, cuerpoEncuesta, faltantesDelGrupo, filasHistorial, gruposEnOrden,
  nombreDeGrupo, opcionesDeFrecuencia, puntajeTexto, respuestasQueAplican, textoFaltantes
} from './tendencia-consumo';

// Un alimento como lo entrega la API
function alimento(id: number, codigo: string, grupo: string): AlimentoEncuesta {
  return { id_alimento: id, codigo, nombre: codigo, grupo, porcion_referencia: '1 porción' };
}

describe('tendencia de consumo', () => {
  const ALIMENTOS = [
    alimento(1, 'frutas', 'frutas_verduras'),
    alimento(2, 'verduras_hoja', 'frutas_verduras'),
    alimento(5, 'legumbres', 'legumbres_proteina_vegetal'),
    alimento(9, 'carnes_rojas', 'carnes_huevos'),
    alimento(3, 'otras_verduras', 'frutas_verduras')
  ];

  it('los grupos van en el orden de sus alimentos, con el nombre de la web o, si no lo tiene, su código', () => {
    expect(gruposEnOrden(ALIMENTOS)).toEqual(['frutas_verduras', 'legumbres_proteina_vegetal', 'carnes_huevos']);
    expect(nombreDeGrupo('frutas_verduras')).toBe('Frutas, verduras y hortalizas');
    expect(nombreDeGrupo('ultraprocesados_grasas')).toBe('Ultraprocesados, bebidas azucaradas y grasas');
    expect(nombreDeGrupo('grupo_nuevo')).toBe('grupo_nuevo');
  });

  it('cada frecuencia lleva el texto corto de la web, y la etiqueta de la base si su índice no está', () => {
    const opciones = opcionesDeFrecuencia([
      { indice: 0, etiqueta: 'Nunca o menos de 1 vez al mes' },
      { indice: 5, etiqueta: '1 vez al día' },
      { indice: 9, etiqueta: 'Más de 6 veces al día' }
    ]);
    expect(opciones.map(opcion => opcion.texto)).toEqual(['Nunca o <1/mes', '1/día', 'Más de 6 veces al día']);
    expect(opciones[1].etiqueta).toBe('1 vez al día');
  });

  it('cuenta lo que falta del grupo, y al cambiar de dieta descarta las respuestas que ya no aplican', () => {
    const frutasYVerduras = ALIMENTOS.filter(uno => uno.grupo === 'frutas_verduras');
    expect(faltantesDelGrupo(frutasYVerduras, { 1: 5 })).toBe(2);
    expect(faltantesDelGrupo(frutasYVerduras, { 1: 5, 2: 0, 3: 8 })).toBe(0);
    expect(textoFaltantes(2)).toBe('Faltan 2 alimentos por responder.');
    expect(textoFaltantes(1)).toBe('Falta 1 alimento por responder.');
    expect(textoFaltantes(0)).toBe('');

    // Una dieta vegana no trae carnes: la respuesta de la carne roja se descarta
    const vegana = ALIMENTOS.filter(uno => uno.grupo !== 'carnes_huevos');
    expect(respuestasQueAplican({ 1: 5, 9: 3, 5: 0 }, vegana)).toEqual({ 1: 5, 5: 0 });
  });

  it('la barra avanza como en la web, con un mínimo de 8 %', () => {
    // Seis grupos: el total son 8 pasos
    expect(avanceEncuesta('dieta', 0, 6)).toBe(8);
    expect(avanceEncuesta('cargando', 0, 6)).toBe(8);
    expect(avanceEncuesta('grupo', 0, 6)).toBe(13);
    expect(avanceEncuesta('grupo', 5, 6)).toBe(75);
    expect(avanceEncuesta('suplementos', 0, 6)).toBe(88);
    expect(avanceEncuesta('resultado', 0, 6)).toBe(100);
    // Sin grupos, el total son 3 pasos
    expect(avanceEncuesta('suplementos', 0, 0)).toBe(33);
  });

  it('envía lo que envía la web: las listas en su orden y solo los alimentos respondidos', () => {
    const cuerpo = cuerpoEncuesta(110, 'omnivoro', ['sin_lactosa', 'mediterranea'], 3, ['omega3', 'b12'], ALIMENTOS, { 3: 8, 1: 5, 5: 0 });
    expect(cuerpo).toEqual({
      id_paciente: 110,
      dieta: 'omnivoro',
      otra_dieta: ['mediterranea', 'sin_lactosa'],
      multivitaminico_frecuencia: 3,
      suplemento: ['b12', 'omega3'],
      respuesta: [
        { id_alimento: 1, frecuencia: 5 },
        { id_alimento: 5, frecuencia: 0 },
        { id_alimento: 3, frecuencia: 8 }
      ]
    });
    // El multivitamínico «No» vale 0, y también se envía
    expect(cuerpoEncuesta(110, 'vegano', [], 0, [], [], {}).multivitaminico_frecuencia).toBe(0);
  });

  it('la categoría lleva el color de la web, y el puntaje, su coma y su parte del círculo', () => {
    expect(colorDeCategoria('Excelente')).toBe('success');
    expect(colorDeCategoria('Buena')).toBe('success');
    expect(colorDeCategoria('Necesita Mejoras')).toBe('warning');
    expect(colorDeCategoria('Deficiente')).toBe('danger');
    expect(colorDeCategoria(null)).toBe('danger');

    expect(puntajeTexto(55)).toBe('55');
    expect(puntajeTexto(72.5)).toBe('72,5');

    const arco = arcoDelPuntaje(55);
    expect(arco.circunferencia).toBeCloseTo(339.29, 2);
    expect(arco.desplazamiento).toBeCloseTo(152.68, 2);
    // Fuera de 0 a 100, el círculo queda vacío o lleno
    expect(arcoDelPuntaje(-5).desplazamiento).toBeCloseTo(arco.circunferencia, 5);
    expect(arcoDelPuntaje(120).desplazamiento).toBe(0);
  });

  it('el historial muestra los nombres en vez de los códigos, y «Sin calcular» si no hay puntaje', () => {
    // La fecha, un instante en UTC como lo entrega la API: aquí, las 21:30 del teléfono
    const instante = new Date(2026, 10, 8, 21, 30).toISOString();
    const filas = filasHistorial([
      {
        id_sesion: 7, fecha: instante, dieta: 'omnivoro', otra_dieta: ['sin_gluten', 'dieta_nueva'], suplemento: ['omega3'],
        puntaje_total: '55.00', categoria: 'Necesita Mejoras'
      },
      { id_sesion: 6, fecha: instante, dieta: 'vegano', otra_dieta: [], suplemento: null, puntaje_total: null, categoria: null }
    ]);
    expect(filas[0]).toEqual({
      id: 7, fecha: '8 de noviembre de 2026, 21:30', dieta: 'Omnívoro', puntaje: '55', categoria: 'Necesita Mejoras', color: 'warning',
      otras: 'Sin gluten, dieta_nueva', suplementos: 'Omega-3'
    });
    expect(filas[1]).toEqual({
      id: 6, fecha: '8 de noviembre de 2026, 21:30', dieta: 'Vegano', puntaje: '—', categoria: 'Sin calcular', color: 'medium',
      otras: 'Ninguna', suplementos: 'Ninguno'
    });
  });
});
