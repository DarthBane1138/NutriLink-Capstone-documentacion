import { coincideConBusqueda, iniciales, nombreCompleto, rutConPuntos } from './personas';

describe('nombreCompleto', () => {
  it('omite las partes que no existen', () => {
    expect(nombreCompleto({ primer_nombre: 'Ana', segundo_nombre: null, apellido_paterno: 'Pérez ', apellido_materno: '' }))
      .toBe('Ana Pérez');
  });
});

describe('iniciales', () => {
  it('toma el primer nombre y el apellido paterno, en mayúsculas', () => {
    expect(iniciales({ primer_nombre: 'ángela', segundo_nombre: 'María', apellido_paterno: 'Pérez', apellido_materno: 'Soto' }))
      .toBe('ÁP');
  });
});

describe('rutConPuntos', () => {
  it('separa los miles con puntos y agrega el dígito verificador', () => {
    expect(rutConPuntos('12345678', '9')).toBe('12.345.678-9');
    expect(rutConPuntos('1234567', 'K')).toBe('1.234.567-K');
  });
});

describe('coincideConBusqueda', () => {
  const NOMBRE = 'José Antonio Pérez Muñoz';
  const RUT = '12.345.678-K';

  it('sin búsqueda coinciden todos', () => {
    expect(coincideConBusqueda(NOMBRE, RUT, '  ')).toBeTrue();
  });

  it('no distingue mayúsculas ni tildes', () => {
    expect(coincideConBusqueda(NOMBRE, RUT, 'JOSE')).toBeTrue();
    expect(coincideConBusqueda(NOMBRE, RUT, 'munoz')).toBeTrue();
  });

  it('busca cada palabra en cualquier parte del nombre', () => {
    expect(coincideConBusqueda(NOMBRE, RUT, 'perez jose')).toBeTrue();
    expect(coincideConBusqueda(NOMBRE, RUT, 'jose maria')).toBeFalse();
  });

  it('encuentra el RUT con o sin puntos y guion, completo o en parte', () => {
    expect(coincideConBusqueda(NOMBRE, RUT, '12.345.678-k')).toBeTrue();
    expect(coincideConBusqueda(NOMBRE, RUT, '12345678K')).toBeTrue();
    expect(coincideConBusqueda(NOMBRE, RUT, '345.6')).toBeTrue();
    expect(coincideConBusqueda(NOMBRE, RUT, '999')).toBeFalse();
  });

  it('una palabra que empieza con K no se busca como RUT', () => {
    expect(coincideConBusqueda(NOMBRE, RUT, 'kevin')).toBeFalse();
  });
});
