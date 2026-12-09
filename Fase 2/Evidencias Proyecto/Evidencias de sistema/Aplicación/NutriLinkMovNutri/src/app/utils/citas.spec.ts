import { citasDelDia, colorEstado, horario } from './citas';

describe('citasDelDia', () => {
  it('deja solo las del día, sin las «Vinculado», ordenadas por hora', () => {
    const citas = [
      { fecha: '2026-11-02T00:00:00.000Z', hora: '15:00:00', estado: 'Reservada' },
      { fecha: '2026-11-02T00:00:00.000Z', hora: '09:30:00', estado: 'Completada' },
      { fecha: '2026-11-02T00:00:00.000Z', hora: '08:00:00', estado: 'Vinculado' },
      { fecha: '2026-11-03T00:00:00.000Z', hora: '10:00:00', estado: 'Reservada' }
    ];

    expect(citasDelDia(citas, new Date(2026, 10, 2, 22, 30)).map(cita => cita.hora)).toEqual(['09:30:00', '15:00:00']);
  });
});

describe('horario', () => {
  it('suma una hora, también al pasar la medianoche', () => {
    expect(horario('15:00:00')).toBe('15:00 – 16:00');
    expect(horario('23:30:00')).toBe('23:30 – 00:30');
  });
});

describe('colorEstado', () => {
  it('las dos cancelaciones van en rojo', () => {
    expect(colorEstado('Cancelada por Paciente')).toBe('danger');
    expect(colorEstado('Cancelada por Nutricionista')).toBe('danger');
  });
});
