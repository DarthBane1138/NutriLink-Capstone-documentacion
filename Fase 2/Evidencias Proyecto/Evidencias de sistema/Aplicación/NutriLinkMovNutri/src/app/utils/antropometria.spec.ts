import {
  DiagnosticosAdulto, RegistroAntropometria,
  cuerpoCurvas, cuerpoMedidas, diagnosticosAdulto, diagnosticosPediatricos, medidasDesde, tarjetaRegistro, validarMedidas
} from './antropometria';

describe('antropometría', () => {
  const REGISTRO: RegistroAntropometria = {
    fecha: '2026-11-06', peso_kg: 65.5, talla_cm: 170, circunferencia_cintura_cm: null,
    perimetro_braquial_mm: 293, pliegue_tricipital_mm: 23, pliegue_bicipital_mm: null,
    pliegue_suprailiaco_mm: null, pliegue_subescapular_mm: null, perimetro_cefalico_cm: null, posicion_talla: null
  };

  it('el braquial se escribe en cm y se envía en mm, y una medida vacía va como null', () => {
    const formulario = medidasDesde(REGISTRO, null);
    expect(formulario.braquial_cm).toBe(29.3);

    const cuerpo = cuerpoMedidas(110, '2026-11-06', formulario);
    expect(cuerpo.perimBraquialMm).toBe(293);
    expect(cuerpo.circCinturaCm).toBeNull();
    expect(cuerpo.pesoKg).toBe(65.5);

    const curvas = cuerpoCurvas(111, '2026-11-06', { ...formulario, posicion_talla: '', referente: null });
    expect(curvas.posicionTalla).toBeNull();
    expect(curvas.referente).toBeNull();
  });

  it('pide peso y talla, medidas positivas y, bajo los 3 años, el perímetro cefálico', () => {
    const mensaje = 'Peso y talla son obligatorios y deben ser mayores que cero. Las demás medidas, si se completan, también.';
    const formulario = medidasDesde(REGISTRO, null);
    expect(validarMedidas(formulario, false, false)).toBe('');
    expect(validarMedidas({ ...formulario, talla_cm: null }, false, false)).toBe(mensaje);
    expect(validarMedidas({ ...formulario, tricipital_mm: 0 }, false, false)).toBe(mensaje);

    expect(validarMedidas(formulario, true, true)).toBe('En menores de 3 años, el perímetro cefálico es obligatorio.');
    expect(validarMedidas(formulario, true, false)).toBe('');
    expect(validarMedidas({ ...formulario, perimetro_cefalico_cm: 1340 }, true, true))
      .toBe('El perímetro cefálico debe ser menor de 1000 cm. Revisa el punto decimal.');
  });

  it('la tarjeta muestra solo las medidas que tiene, con coma decimal', () => {
    const tarjeta = tarjetaRegistro(REGISTRO, '06-11-2026');
    expect(tarjeta.medidas.map(item => item.etiqueta)).toEqual(['Peso', 'Talla', 'Perímetro braquial', 'Pliegue tricipital']);
    expect(tarjeta.medidas[0].valor).toBe('65,5 kg');
    expect(tarjeta.medidas[2].valor).toBe('29,3 cm');
  });

  it('los diagnósticos de adulto llevan valor, unidad y diagnóstico, y un indicador sin medidas queda en «—»', () => {
    const datos: DiagnosticosAdulto = {
      imc: { calculado: 22.86, diagnostico: 'Normal' }, indice_cintura_talla: null,
      perimetro_muscular_braquial: { calculado: '217.17' }, area_muscular_braquial: null,
      area_grasa_braquial: null, porc_grasa: null
    };
    const [imc, ict, pmb] = diagnosticosAdulto(datos);
    expect(imc).toEqual({ nombre: 'Índice masa corporal (IMC)', valor: '22,86', diagnostico: 'Normal' });
    expect(ict.valor).toBe('—');
    expect(pmb.valor).toBe('217,17 mm');
    expect(pmb.diagnostico).toBe('—');
  });

  it('los diagnósticos pediátricos usan los nombres de la web', () => {
    const grupos = diagnosticosPediatricos({
      posicion_talla: 'decubito', referente: 'oms_2006', z_peso_edad: '0.17', clasif_peso_edad: 'eutrofia',
      canal_talla: 'p50_p85', clasif_cintura: 'riesgo', clasif_cintura_talla: 'riesgo_cardiometabolico', indice_cintura_talla: '0.55'
    });
    const valor = (grupo: string, nombre: string) =>
      grupos.find(item => item.titulo === grupo)?.filas.find(fila => fila.nombre === nombre)?.valor;

    expect(valor('Indicadores', 'Posición')).toBe('Decúbito');
    expect(valor('Indicadores', 'Referente')).toBe('OMS 2006');
    expect(valor('Puntaje z', 'Peso/edad')).toBe('0,17');
    expect(valor('Puntaje z', 'PC/edad')).toBe('—');
    expect(valor('Clasificaciones', 'Peso/edad')).toBe('eutrófico');
    expect(valor('Clasificaciones', 'Cintura/edad')).toBe('riesgo de obesidad abdominal');
    expect(valor('Clasificaciones', 'Cintura/estatura')).toBe('riesgo cardiometabólico (0,55)');
    expect(valor('Crecimiento', 'Canal de talla')).toBe('p50 p85');
  });
});
