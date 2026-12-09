import { cuerpoMaduracion, maduracionDesde, textoEdadBiologica, textoGrado, validarMaduracion } from './maduracion';

describe('maduración puberal', () => {
  it('usa los textos de la web según el sexo, y la edad biológica en años y meses', () => {
    expect(textoGrado(2, true)).toBe('Grado 2 · botón mamario, 10 años 6 meses');
    expect(textoGrado(2, false)).toBe('Grado 2 · testículos 4 a 8 cc, 12 años');
    expect(textoGrado(null, true)).toBe('');
    expect(textoEdadBiologica(135)).toBe('11 años 3 meses');
    expect(textoEdadBiologica(13)).toBe('1 año 1 mes');
  });

  it('en mujeres envía mama y menarquia, y no el genital; en hombres, al revés', () => {
    const formulario = { grado: 3, vello: 2, menarquia: true, fecha_menarquia: '2026-08-01' };
    const mujer = cuerpoMaduracion(112, '2026-11-05', formulario, true);
    expect(mujer.estadioMama).toBe(3);
    expect(mujer.estadioGenital).toBeNull();
    expect(mujer.gradoTanner).toBe(3);
    expect(mujer.fechaMenarquia).toBe('2026-08-01');

    const hombre = cuerpoMaduracion(112, '2026-11-05', formulario, false);
    expect(hombre.estadioMama).toBeNull();
    expect(hombre.estadioGenital).toBe(3);
    expect(hombre.menarquia).toBeNull();
    expect(hombre.fechaMenarquia).toBeNull();
  });

  it('lee el registro de hoy y pide el grado y una menarquia que no sea futura', () => {
    const formulario = maduracionDesde({
      fecha: '2026-11-05T00:00:00.000Z', estadio_mama: 4, estadio_genital: null, estadio_vello: 3,
      menarquia: true, fecha_menarquia: '2026-08-01T00:00:00.000Z', grado_tanner: 4,
      edad_biologica_meses: 144, clasif_madurador: 'normal'
    }, true);
    expect(formulario.grado).toBe(4);
    expect(formulario.fecha_menarquia).toBe('2026-08-01');

    expect(validarMaduracion(maduracionDesde(null, true), '2026-11-05')).toBe('Elige el grado de Tanner.');
    expect(validarMaduracion({ ...formulario, fecha_menarquia: '2026-12-01' }, '2026-11-05'))
      .toBe('La fecha de menarquia no puede ser posterior a hoy.');
    expect(validarMaduracion(formulario, '2026-11-05')).toBe('');
  });
});
