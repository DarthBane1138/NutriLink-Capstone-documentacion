import {
  CalculoPediatrico, actividadParaCalculo, actividadPediatrica, cuerpoCalculos, cuerpoFormula, ecuacionPediatrica,
  factorEditable, factorOms2004, filasCalculo, formulaDesde, mesesEnFecha, pediatricoDesde, validarFormula, validarPediatrico, volumenTexto
} from './requerimiento-pediatrico';

describe('requerimiento de menor de 18', () => {
  // Un cálculo por kcal/kg con 70 kcal por kilo y 24 kg, como lo entrega la API
  const CALCULO: CalculoPediatrico = {
    fecha: '2026-11-15T00:00:00.000Z', grupo_etario: 'escolar', metodo_energia: 'kcal_kg', tipo_peso: 'real', peso_usado_kg: '24.00',
    tipo_alimentacion: 'familiar', actividad: 'moderada', get_kcal: 1680, kcal_crecimiento: 0, kcal_extra_embarazo: 0,
    requerimiento_kcal: 1680, prot_g_kg: null, prot_porc_vct: '12.5', prot_g_dia: '30.2', lip_porc_vct: '30.0', lip_g_dia: '56.0',
    cho_porc_vct: '57.5', cho_g_dia: '241.5', fibra_g: '12.0', agua_ml: 1580, suplemento_sugerido: null, notas: ' '
  };

  it('cuenta los meses con decimales, como la web', () => {
    expect(mesesEnFecha('2019-06-15', '2026-11-15')).toBe(89);
    expect(mesesEnFecha('2019-06-15', '2026-11-30')).toBeCloseTo(89.49, 2);
    expect(mesesEnFecha('2026-10-25', '2026-11-20')).toBeCloseTo(0.84, 2);
    expect(mesesEnFecha('2026-12-01', '2026-11-20')).toBeNull();
    expect(mesesEnFecha(null, '2026-11-20')).toBeNull();
  });

  it('traduce la actividad como la web y, en menores de 2 sin actividad, envía moderada', () => {
    expect([6, 5, 4, 1, null].map(actividadPediatrica)).toEqual(['vigorosa', 'moderada', 'leve', 'leve', null]);
    expect(actividadParaCalculo(null, true)).toBeNull();
    expect(actividadParaCalculo(null, false)).toBe('moderada');
    expect(actividadParaCalculo(6, false)).toBe('vigorosa');
  });

  it('propone el factor OMS 2004 de 13 a 131 meses; desde los 72, según la actividad', () => {
    expect(factorOms2004(30, 'M', null)).toBe(84);
    expect(factorOms2004(30, 'F', null)).toBe(81);
    // Una niña de 7 años (89 meses)
    expect(factorOms2004(89, 'F', 5)).toBe(67);
    expect(factorOms2004(89, 'F', 3)).toBe(57);
    expect(factorOms2004(89, 'F', 6)).toBe(77);
    expect(factorOms2004(89, 'F', null)).toBeNull();
    expect(factorOms2004(12, 'F', 5)).toBeNull();
    expect(factorOms2004(132, 'M', 5)).toBeNull();

    expect(factorEditable('kcal_kg', 13)).toBeTrue();
    expect(factorEditable('kcal_kg', 132)).toBeFalse();
    expect(factorEditable('butte', 50)).toBeFalse();
    expect(factorEditable('kcal_kg', null)).toBeFalse();
  });

  it('al entrar muestra el factor que se usó hoy y, sin cálculo, el de la tabla', () => {
    const conCalculo = pediatricoDesde(CALCULO, 89, 'F', 5);
    expect(conCalculo.kcal_kg).toBe(70);
    expect(conCalculo.alimentacion).toBe('familiar');
    expect(conCalculo.ganancia_g_dia).toBeNull();

    const sinCalculo = pediatricoDesde(null, 89, 'F', 5);
    expect(sinCalculo).toEqual({ metodo: 'kcal_kg', tipo_peso: 'real', alimentacion: null, ganancia_g_dia: null, estado_inicial: null, kcal_kg: 67 });
    // Fuera del tramo editable no hay factor
    expect(pediatricoDesde(null, 175, 'F', 5).kcal_kg).toBeNull();
  });

  it('muestra la fórmula de cada método con los textos de la web', () => {
    expect(ecuacionPediatrica('butte', 'F', 1, 'lme', null, null)).toBe('92.8 × peso − 152');
    expect(ecuacionPediatrica('butte', 'F', 1, 'formula', null, null)).toBe('82.6 × peso − 29');
    expect(ecuacionPediatrica('fao_polinomio', 'F', 175, null, '1.55', null)).toBe('(263.4 + (65.3 × peso) − (0.454 × peso²)) × 1.55');
    expect(ecuacionPediatrica('schofield', 'F', 175, null, null, null))
      .toBe('(8.365 × peso + 4.65 × talla + 200) × (factor de actividad + factor patológico)');
    expect(ecuacionPediatrica('schofield', 'M', 20, null, 1.4, null)).toBe('(0.167 × peso + 15.174 × talla − 617.6) × (1.4 + factor patológico)');
    expect(ecuacionPediatrica('kcal_kg', 'F', 175, null, null, CALCULO)).toBe('70.0 kcal/kg × peso');
    expect(ecuacionPediatrica('kcal_kg', 'F', 175, null, null, null)).toBe('kcal/kg × peso');
  });

  it('envía el factor solo en el tramo editable, y el estado inicial solo con embarazo', () => {
    const formulario = { ...pediatricoDesde(null, 89, 'F', 5), alimentacion: '', ganancia_g_dia: 30, estado_inicial: 'normal' };
    const cuerpo = cuerpoCalculos(120, '2026-11-15', formulario, 'moderada', 89, false);
    expect(cuerpo).toEqual({
      pacienteId: 120, fecha: '2026-11-15', metodoEnergia: 'kcal_kg', tipoPeso: 'real', tipoAlimentacion: null,
      actividad: 'moderada', gananciaGDia: 30, enInicial: null, kcalKg: 67
    });
    expect(cuerpoCalculos(120, '2026-11-15', formulario, 'moderada', 89, true).enInicial).toBe('normal');
    expect(cuerpoCalculos(120, '2026-11-15', { ...formulario, kcal_kg: 0 }, 'moderada', 89, false).kcalKg).toBeNull();
    expect(cuerpoCalculos(120, '2026-11-15', formulario, 'moderada', 175, false).kcalKg).toBeNull();
    expect(validarPediatrico({ ...formulario, ganancia_g_dia: -5 })).toBe('La ganancia debe ser mayor o igual a cero.');
  });

  it('los resultados van con coma, y la proteína se muestra aunque falten los g/kg', () => {
    const filas = filasCalculo(CALCULO);
    const valor = (nombre: string) => filas.find(fila => fila.nombre === nombre)?.valor;
    expect(valor('Grupo etario')).toBe('escolar');
    expect(valor('Peso usado')).toBe('24 kg');
    expect(valor('Proteína')).toBe('12,5% · 30,2 g/día');
    expect(valor('Lípidos')).toBe('30% · 56 g/día');
    expect(valor('Suplemento sugerido')).toBe('—');
    expect(valor('Notas')).toBe('—');

    expect(filasCalculo({ ...CALCULO, grupo_etario: 'recien_nacido' })[0].valor).toBe('recién nacido');
    expect(filasCalculo(null).every(fila => fila.valor === '—')).toBeTrue();
  });

  it('la fórmula pide el tipo y las kcal/100 ml, y las tomas enteras', () => {
    const vacia = formulaDesde(null);
    expect(validarFormula(vacia)).toBe('Faltan el tipo de fórmula o las kcal/100 ml.');
    expect(validarFormula({ ...vacia, tipo: 'inicio', kcal_100ml: 0 })).toBe('Faltan el tipo de fórmula o las kcal/100 ml.');
    expect(validarFormula({ ...vacia, tipo: 'inicio', kcal_100ml: 1000 })).toBe('Las kcal/100 ml deben ser menores de 1000. Revisa el punto decimal.');
    expect(validarFormula({ ...vacia, tipo: 'inicio', kcal_100ml: 67, tomas_dia: 2.5 }))
      .toBe('Las tomas al día deben ser un número entero mayor que cero.');
    expect(validarFormula({ ...vacia, tipo: 'inicio', kcal_100ml: 67, tomas_dia: 8 })).toBe('');

    const guardada = formulaDesde({
      fecha: '2026-11-15', tipo_formula: 'inicio', kcal_100ml: '67.0', volumen_dia_ml: 443, tomas_dia: 8,
      volumen_toma_ml: 55, preparacion: null, indicacion_medica: null
    });
    expect(guardada).toEqual({ tipo: 'inicio', kcal_100ml: 67, tomas_dia: 8, indicacion_medica: false, preparacion: '' });
    expect(cuerpoFormula(111, '2026-11-15', { ...guardada, preparacion: '  ' })).toEqual({
      pacienteId: 111, fecha: '2026-11-15', tipoFormula: 'inicio', kcal100ml: 67, tomasDia: 8, preparacion: null, indicacionMedica: false
    });
    expect(volumenTexto(443)).toBe('443 ml');
    expect(volumenTexto(null)).toBe('—');
  });
});
