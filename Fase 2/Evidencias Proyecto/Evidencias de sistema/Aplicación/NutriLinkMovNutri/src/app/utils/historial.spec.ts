import { FactorPatologico, RegistroHistorial } from 'src/app/services/historial.service';
import { cuerpoPerfilClinico, cuerpoPerfilPediatrico, formularioDesde, recienNacidoDesde, validarHistorial } from './historial';

describe('historial clínico', () => {
  const FACTORES: FactorPatologico[] = [
    { id_factor_patologico: 1, descripcion: 'Sin factor', valor_factor: '1.0' },
    { id_factor_patologico: 2, descripcion: 'Cirugía menor', valor_factor: '1.2' }
  ];

  const registro = (cambios: Partial<RegistroHistorial>): RegistroHistorial => ({
    fecha: '2026-10-03', notas_varias: null, etapa_cambio_psicologico: null, medicamentos_actuales: null,
    id_factor_patologico: 2, condicion_embarazo: 'N', semana_gestacion: null,
    cirugias: null, vacunas: null, diuresis: null, digestion: null, apetito: null, formula_lactea: null,
    preferencias: null, tipo_alimentacion: null, usa_mamadera: false,
    reflujo: false, acidez: false, hinchazon: false, vomitos: false, nauseas: false,
    cefalea: false, mareos: false, tinnitus: false, calambres: false, ansiedad: false,
    ...cambios
  });

  it('sin registro, el formulario parte vacío, sin factor y sin embarazo', () => {
    const formulario = formularioDesde(null, null, FACTORES, true);
    expect(formulario.ocupacion).toBe('');
    expect(formulario.id_factor_patologico).toBeNull();
    expect(formulario.condicion_embarazo).toBe('N');
  });

  it('reconoce la etapa sin tildes, deja sin elegir un factor que ya no existe y lee las semanas como número', () => {
    const formulario = formularioDesde(
      registro({ etapa_cambio_psicologico: 'accion', id_factor_patologico: 99, condicion_embarazo: 'S', semana_gestacion: '24.5' }),
      null,
      FACTORES,
      true
    );
    expect(formulario.etapa_cambio_psicologico).toBe('Acción');
    expect(formulario.id_factor_patologico).toBeNull();
    expect(formulario.semana_gestacion).toBe(24.5);
  });

  it('etapa, medicamentos y notas vacíos van como null; los demás textos, como texto vacío', () => {
    const formulario = formularioDesde(registro({ cirugias: 'Apendicectomía' }), null, FACTORES, false);
    formulario.cirugias = '  ';
    const cuerpo = cuerpoPerfilClinico(48, formulario, 'Cirugía menor', true);

    expect(cuerpo.etapa_cambio_psicologico).toBeNull();
    expect(cuerpo.medicamentos_actuales).toBeNull();
    expect(cuerpo.notas_varias).toBeNull();
    expect(cuerpo.cirugias).toBe('');
    expect(cuerpo.descripcion_naf).toBeNull();
    expect(cuerpo.lactante).toBeTrue();
    expect(cuerpo.tipo_alimentacion).toBeNull();
  });

  it('sin embarazo no envía semanas, y sin el recuadro del embarazo va sin embarazo', () => {
    const formulario = formularioDesde(registro({}), null, FACTORES, true);
    formulario.semana_gestacion = 20;
    expect(cuerpoPerfilClinico(48, formulario, 'Cirugía menor', false).semana_gestacion).toBeNull();

    const sinRecuadro = formularioDesde(registro({ condicion_embarazo: 'S', semana_gestacion: 20 }), null, FACTORES, false);
    expect(sinRecuadro.condicion_embarazo).toBe('N');
  });

  it('no deja guardar sin factor, con semanas fuera de rango ni con una edad gestacional fuera de rango', () => {
    expect(validarHistorial(formularioDesde(null, null, FACTORES, true), null)).toBe('Selecciona un factor patológico.');

    const embarazada = formularioDesde(registro({ condicion_embarazo: 'S', semana_gestacion: 45 }), null, FACTORES, true);
    expect(validarHistorial(embarazada, null))
      .toBe('Para pacientes embarazadas, las semanas de gestación deben estar entre 1 y 42.');

    const recienNacido = recienNacidoDesde(null);
    recienNacido.edad_gestacional_sem = 20;
    expect(validarHistorial(formularioDesde(registro({}), null, FACTORES, false), recienNacido))
      .toBe('La edad gestacional debe estar entre 22 y 44 semanas.');
    expect(validarHistorial(formularioDesde(registro({}), null, FACTORES, false), recienNacidoDesde(null))).toBe('');
  });

  it('el perfil del recién nacido lee los números de la API y envía vacío lo que se borró', () => {
    const recienNacido = recienNacidoDesde({
      edad_gestacional_sem: '38.0', peso_nacimiento_g: 3250, talla_nacimiento_cm: '49.5',
      pc_nacimiento_cm: '34.0', talla_padre_cm: null, talla_madre_cm: '160.0', tipo_parto: 'Cesárea'
    });
    recienNacido.talla_madre_cm = null;
    const cuerpo = cuerpoPerfilPediatrico(48, recienNacido);

    expect(cuerpo.edadGestacionalSem).toBe(38);
    expect(cuerpo.tallaNacimientoCm).toBe(49.5);
    expect(cuerpo.tallaMadreCm).toBeNull();
    expect(cuerpo.recienNacido).toBeTrue();
    expect(cuerpo.tipoParto).toBe('Cesárea');
  });
});
