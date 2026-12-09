import { reglasPorEdad } from './edad';

describe('reglasPorEdad', () => {
  // 2 de noviembre de 2026, en la hora del teléfono
  const HOY = new Date(2026, 10, 2);

  const reglas = (fechaNacimiento: string) => reglasPorEdad(fechaNacimiento, HOY)!;

  it('el primer mes se cuenta en días', () => {
    expect(reglas('2026-11-02').edadTexto).toBe('0 días');
    expect(reglas('2026-11-01').edadTexto).toBe('1 día');
    expect(reglas('2026-10-03').edadTexto).toBe('30 días');
  });

  it('el primer año se cuenta en meses, y después en años', () => {
    expect(reglas('2026-10-02').edadTexto).toBe('1 mes');
    expect(reglas('2025-12-01').edadTexto).toBe('11 meses');
    expect(reglas('2025-11-02').edadTexto).toBe('1 año');
    expect(reglas('1981-05-12').edadTexto).toBe('45 años');
  });

  it('es recién nacido hasta los 29 días de vida', () => {
    expect(reglas('2026-10-04').esRecienNacido).toBeTrue();
    expect(reglas('2026-10-03').esRecienNacido).toBeFalse();
  });

  it('es menor de 2 hasta el día antes de cumplirlos', () => {
    expect(reglas('2024-11-03').esMenor2).toBeTrue();
    expect(reglas('2024-11-02').esMenor2).toBeFalse();
  });

  it('es menor de 3 hasta el día antes de cumplirlos', () => {
    expect(reglas('2023-11-03').esMenor3).toBeTrue();
    expect(reglas('2023-11-02').esMenor3).toBeFalse();
  });

  it('es menor de 18 hasta el día antes de cumplirlos', () => {
    expect(reglas('2008-11-03').esMenor18).toBeTrue();
    expect(reglas('2008-11-02').esMenor18).toBeFalse();
  });

  it('muestra la maduración puberal desde los 8 hasta los 19 años', () => {
    expect(reglas('2018-11-03').muestraMaduracion).toBeFalse();
    expect(reglas('2018-11-02').muestraMaduracion).toBeTrue();
    expect(reglas('2006-11-03').muestraMaduracion).toBeTrue();
    expect(reglas('2006-11-02').muestraMaduracion).toBeFalse();
  });

  it('una fecha futura da 0 días y no es recién nacido, como en la web', () => {
    const futura = reglas('2026-12-01');
    expect(futura.edadTexto).toBe('0 días');
    expect(futura.esRecienNacido).toBeFalse();
  });

  it('sin fecha de nacimiento no hay reglas', () => {
    expect(reglasPorEdad(null, HOY)).toBeNull();
    expect(reglasPorEdad('', HOY)).toBeNull();
  });
});
