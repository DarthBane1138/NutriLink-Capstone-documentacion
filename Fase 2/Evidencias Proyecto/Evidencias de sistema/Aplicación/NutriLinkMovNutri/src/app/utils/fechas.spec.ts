import { fechaATexto, fechaLarga, fechaLocal, fechaYHoraCivil, fechaYHoraDelTelefono } from './fechas';

describe('fechaLarga', () => {
  it('escribe el mes con su nombre, sin cero adelante en el día', () => {
    expect(fechaLarga('2026-10-03')).toBe('3 de octubre de 2026');
  });
});

describe('fechaLocal', () => {
  it('a las 22:30 sigue siendo el mismo día, aunque en UTC ya sea mañana', () => {
    expect(fechaLocal(new Date(2026, 10, 2, 22, 30))).toBe('2026-11-02');
  });
});

describe('fechaYHoraDelTelefono', () => {
  it('un instante de la API se muestra en la fecha y la hora del teléfono', () => {
    // El instante de las 21:30 del teléfono, escrito en UTC como lo entrega la API: la prueba vale en cualquier zona horaria
    const instante = new Date(2026, 10, 8, 21, 30).toISOString();
    expect(fechaYHoraDelTelefono(instante)).toBe('8 de noviembre de 2026, 21:30');
    expect(fechaYHoraDelTelefono(new Date(2026, 0, 5, 7, 4).toISOString())).toBe('5 de enero de 2026, 07:04');
  });

  it('sin fecha, o con un texto que no es fecha, muestra una raya', () => {
    expect(fechaYHoraDelTelefono(null)).toBe('—');
    expect(fechaYHoraDelTelefono('no es fecha')).toBe('—');
  });
});

describe('fechaYHoraCivil', () => {
  it('una hora de Chile que llega con «Z» se lee del texto, sin correrla', () => {
    expect(fechaYHoraCivil('2026-11-11T18:32:00.000Z')).toBe('11 de noviembre de 2026, 18:32');
    // De madrugada sigue siendo el mismo día: con Date, en Chile pasaría al anterior
    expect(fechaYHoraCivil('2026-11-12T01:30:00.000Z')).toBe('12 de noviembre de 2026, 01:30');
  });

  it('sin fecha, o con un texto que no es fecha, muestra una raya', () => {
    expect(fechaYHoraCivil(null)).toBe('—');
    expect(fechaYHoraCivil('2026-11-11')).toBe('—');
  });
});

describe('fechaATexto', () => {
  it('una fecha de la API conserva su día', () => {
    expect(fechaATexto('1990-05-12T00:00:00.000Z')).toBe('12-05-1990');
  });

  it('también acepta una fecha sin hora', () => {
    expect(fechaATexto('1990-05-12')).toBe('12-05-1990');
  });

  it('sin fecha devuelve un texto vacío', () => {
    expect(fechaATexto(null)).toBe('');
    expect(fechaATexto(undefined)).toBe('');
  });
});
