import {
  coeficientesCompletos, cuerpoRequerimientos, diagnosticoImcDeHoy, filasRequerimientos, formulaPropuesta,
  grupoDesdeImc, grupoImc, nivelGes, validarPorcentajes
} from './requerimientos';

describe('requerimiento de adulto', () => {
  const NORMAL = { grupo: 'normal' as const, descripcion: 'Normal' };

  it('propone los coeficientes de la web para Mifflin, Harris-Benedict y FAO/OMS, según sexo y edad', () => {
    const mifflinMujer = formulaPropuesta('mifflin', 'F', 31, null, null);
    expect(mifflinMujer.coeficientes).toEqual([10, 6.25, 5, 161]);
    expect(mifflinMujer.detalle).toBe('Mujer · 31 años');
    // Cuatro campos, y el texto entre ellos sin espacios en los bordes
    expect(mifflinMujer.partes.filter(parte => parte.indice >= 0).map(parte => parte.indice)).toEqual([0, 1, 2, 3]);
    expect(mifflinMujer.partes[0]).toEqual({ texto: '(', indice: -1 });
    expect(mifflinMujer.partes[mifflinMujer.partes.length - 2]).toEqual({ texto: '× edad) −', indice: -1 });
    expect(formulaPropuesta('mifflin', 'M', 40, null, null).coeficientes).toEqual([10, 6.25, 5, 5]);

    expect(formulaPropuesta('harris', 'F', 31, null, null).coeficientes).toEqual([655.1, 9.6, 1.8, 4.7]);
    expect(formulaPropuesta('harris', 'M', 31, null, null).coeficientes).toEqual([66.47, 13.75, 5, 6.76]);

    expect(formulaPropuesta('fao', 'F', 30, null, null).coeficientes).toEqual([14.7, 496]);
    expect(formulaPropuesta('fao', 'F', 31, null, null).coeficientes).toEqual([8.7, 829]);
    expect(formulaPropuesta('fao', 'M', 61, null, null).coeficientes).toEqual([13.5, 487]);
    const faoMenor = formulaPropuesta('fao', 'M', 17, null, null);
    expect(faoMenor.partes).toEqual([]);
    expect(faoMenor.aviso).toBe('La fórmula FAO/OMS de este cálculo aplica desde los 18 años.');
  });

  it('Carrasco y GES usan el grupo de IMC y, GES, también el nivel de actividad', () => {
    const carrasco = formulaPropuesta('carrasco', 'F', 31, NORMAL, null);
    expect(carrasco.coeficientes).toEqual([20.7]);
    expect(carrasco.detalle).toBe('Mujer · 31 años · Normal');

    const sinGrupo = formulaPropuesta('carrasco', 'F', 31, null, null);
    expect(sinGrupo.coeficientes).toEqual([null]);
    expect(sinGrupo.aviso).toBe('Carrasco no tiene coeficiente para este diagnóstico de IMC. Puedes escribir el valor.');
    expect(formulaPropuesta('carrasco', 'M', 31, { grupo: 'desnutricion', descripcion: 'Desnutrición' }, null).coeficientes).toEqual([null]);

    const ges = formulaPropuesta('ges', 'F', 31, NORMAL, nivelGes(5));
    expect(ges.coeficientes).toEqual([35]);
    expect(ges.detalle).toBe('Mujer · 31 años · Normal · actividad moderada');
    expect(formulaPropuesta('ges', 'F', 31, NORMAL, nivelGes(2)).coeficientes).toEqual([null]);

    expect([3, 4, 5, 6, 1, null].map(nivelGes)).toEqual(['ligera', 'ligera', 'moderada', 'intensa', null, null]);
  });

  it('el grupo de IMC sale del diagnóstico guardado y, si no, del IMC de hoy, con la tabla del adulto mayor sobre 65 años', () => {
    expect([11, 14, 15, 16, 17, 18, 23].map(id => grupoImc({ id_diagnostico: id, descripcion: null })))
      .toEqual(['desnutricion', 'normal', 'sobrepeso', 'obesidad_12', 'obesidad_12', 'obesidad_3', 'obesidad_12']);
    expect(grupoImc({ id_diagnostico: 99, descripcion: 'Normopeso' })).toBe('normal');
    expect(grupoImc({ id_diagnostico: 99, descripcion: 'Obesidad III' })).toBe('obesidad_3');

    // El ICT (id 20) no es de IMC: se salta
    const guardado = diagnosticoImcDeHoy(
      [{ id_diagnostico: 20, descripcion: 'Sin riesgo' }, { id_diagnostico: 15, descripcion: 'Sobrepeso' }], { peso: 62, talla: 160 }, 31
    );
    expect(guardado).toEqual({ grupo: 'sobrepeso', descripcion: 'Sobrepeso' });
    // 62 kg y 160 cm dan un IMC de 24,22
    expect(diagnosticoImcDeHoy([], { peso: 62, talla: 160 }, 31)).toEqual({ grupo: 'normal', descripcion: 'Normal' });
    expect(diagnosticoImcDeHoy([], null, 31)).toBeNull();

    expect(grupoDesdeImc(40, 50)).toBe('obesidad_3');
    expect(grupoDesdeImc(23, 66)).toBe('desnutricion');
    expect(grupoDesdeImc(27.9, 66)).toBe('normal');
    expect(grupoDesdeImc(23, 65)).toBe('normal');
  });

  it('revisa los porcentajes como la web y envía los números', () => {
    expect(validarPorcentajes({ carbohidratos: 50, proteinas: 20, lipidos: null })?.mensaje)
      .toBe('Completa los tres porcentajes con valores de 0 a 100.');
    expect(validarPorcentajes({ carbohidratos: 50, proteinas: -5, lipidos: 55 })?.titulo).toBe('Datos incompletos');
    expect(validarPorcentajes({ carbohidratos: 50, proteinas: 20, lipidos: 20 })?.mensaje)
      .toBe('La suma de los porcentajes de macronutrientes debe ser 100%. Actualmente es: 90,0%');
    expect(validarPorcentajes({ carbohidratos: 33.3, proteinas: 33.3, lipidos: 33.4 })).toBeNull();

    expect(coeficientesCompletos([10, null])).toBeNull();
    expect(coeficientesCompletos([])).toBeNull();
    expect(coeficientesCompletos([10, 6.25])).toEqual([10, 6.25]);

    const cuerpo = cuerpoRequerimientos(110, { carbohidratos: 50, proteinas: 20, lipidos: 30 }, 'mifflin', [10, 6.25, 5, 161]);
    expect(cuerpo).toEqual({
      pacienteId: 110, porcCarbohidratos: 50, porcProteinas: 20, porcLipidos: 30, formula: 'mifflin', coeficientes: [10, 6.25, 5, 161]
    });
  });

  it('la tabla tiene los 13 nutrientes de la web, con coma y un decimal', () => {
    const filas = filasRequerimientos({
      fecha: '2026-11-08', requerimiento_calorico: 2116, requerimiento_proteinas: 105.8, requerimiento_carbohidratos: 264.5,
      requerimiento_lipidos: 70.53, requerimiento_n3: 1.1, requerimiento_vita: 700, requerimiento_b12: 2.4,
      requerimiento_calcio: null, requerimiento_hierro: 18, requerimiento_selenio: 55, requerimiento_zinc: 8,
      requerimiento_potasio: 4700, requerimiento_sodio: 460
    });
    expect(filas.length).toBe(13);
    expect(filas[0].nombre).toBe('Energía');
    // Según la versión del navegador, es-CL agrupa o no los miles cuando el número tiene 4 cifras
    expect(filas[0].valor).toMatch(/^2\.?116 kcal$/);
    expect(filas[3]).toEqual({ nombre: 'Lípidos', valor: '70,5 g' });
    expect(filas[7]).toEqual({ nombre: 'Calcio', valor: '—' });
  });
});
