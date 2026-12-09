import { esDeEmbarazo, filasDelMaterial } from './material-consulta';

describe('material de consulta', () => {
  const SUPLEMENTOS = [
    { grupo: 'Primer año', condicion: 'Todos', suplemento: 'Vitamina D', dosis: '400 UI/día', ventana: 'Hasta el año' },
    { grupo: 'Preconcepción y embarazo', condicion: 'Embarazo', suplemento: 'Ácido fólico', dosis: '0,4-0,8 mg/día', ventana: '3 meses antes' },
    { grupo: 'Embarazo', condicion: 'Gestación', suplemento: 'Vitamina D', dosis: '400 UI', ventana: 'Gestación' }
  ];

  it('el ácido fólico de la preconcepción va con el embarazo, y no en el pediátrico', () => {
    expect(esDeEmbarazo('Preconcepción y embarazo')).toBeTrue();
    expect(esDeEmbarazo('embarazo')).toBeTrue();
    expect(esDeEmbarazo('recien_nacido')).toBeFalse();

    expect(filasDelMaterial('embarazo', 'suplementos', SUPLEMENTOS).map(fila => fila.titulo)).toEqual(['Ácido fólico', 'Vitamina D']);
    expect(filasDelMaterial('pediatrico', 'suplementos', SUPLEMENTOS).map(fila => fila.titulo)).toEqual(['Vitamina D']);
  });

  it('muestra cada fila como un título con sus líneas, y un rango vacío como en la web', () => {
    const [bajoPeso] = filasDelMaterial('embarazo', 'ganancia', [{
      en_inicial: 'bajo_peso', kg_min: '12.0', kg_max: '18.0', g_semana_min: 420, g_semana_max: 540,
      multiple_kg_min: null, multiple_kg_max: null
    }]);
    expect(bajoPeso.titulo).toBe('Bajo peso');
    expect(bajoPeso.detalle).toEqual(['Ganancia: 12.0 – 18.0 kg', 'Por semana: 420 – 540 g', 'Embarazo múltiple: —']);
  });
});
