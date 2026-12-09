import { estaVigente, msRestantes } from './vigencia';

describe('vigencia de la sesión', () => {
  const INICIO = 1_000_000;
  const DURACION = 120 * 60 * 1000;

  it('recién iniciada le queda toda la duración', () => {
    expect(msRestantes(INICIO, INICIO, DURACION)).toBe(DURACION);
    expect(estaVigente(INICIO, INICIO, DURACION)).toBeTrue();
  });

  it('un milisegundo antes de cumplir la duración sigue vigente', () => {
    expect(msRestantes(INICIO, INICIO + DURACION - 1, DURACION)).toBe(1);
    expect(estaVigente(INICIO, INICIO + DURACION - 1, DURACION)).toBeTrue();
  });

  it('al cumplir la duración ya no está vigente', () => {
    expect(msRestantes(INICIO, INICIO + DURACION, DURACION)).toBe(0);
    expect(estaVigente(INICIO, INICIO + DURACION, DURACION)).toBeFalse();
  });

  it('después de vencer le quedan 0 ms, no un número negativo', () => {
    expect(msRestantes(INICIO, INICIO + DURACION + 5000, DURACION)).toBe(0);
  });

  it('si el reloj del teléfono quedó antes del inicio, se considera vencida', () => {
    expect(msRestantes(INICIO, INICIO - 1, DURACION)).toBe(0);
    expect(estaVigente(INICIO, INICIO - 1, DURACION)).toBeFalse();
  });
});
