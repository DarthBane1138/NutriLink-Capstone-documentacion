import { datosEmbarazo, muestraEmbarazo, validarSemanas } from './embarazo';

describe('embarazo', () => {
  it('calcula el trimestre y la energía extra en los límites de la web', () => {
    expect(datosEmbarazo(null)).toEqual({ trimestre: 'N/A', energiaExtra: 0 });
    expect(datosEmbarazo(12)).toEqual({ trimestre: '1er trimestre', energiaExtra: 0 });
    expect(datosEmbarazo(12.5)).toEqual({ trimestre: '2do trimestre', energiaExtra: 340 });
    expect(datosEmbarazo(28)).toEqual({ trimestre: '2do trimestre', energiaExtra: 340 });
    expect(datosEmbarazo(28.5)).toEqual({ trimestre: '3er trimestre', energiaExtra: 452 });
  });

  it('acepta las semanas que acepta la base: más de 0 y hasta 42', () => {
    const mensaje = 'Para pacientes embarazadas, las semanas de gestación deben estar entre 1 y 42.';
    expect(validarSemanas(null)).toBe(mensaje);
    expect(validarSemanas(0)).toBe(mensaje);
    expect(validarSemanas(42.5)).toBe(mensaje);
    expect(validarSemanas(42)).toBe('');
  });

  it('se muestra solo en mujeres desde 10 años', () => {
    expect(muestraEmbarazo('F', 10)).toBeTrue();
    expect(muestraEmbarazo('F', 9)).toBeFalse();
    expect(muestraEmbarazo('M', 30)).toBeFalse();
  });
});
