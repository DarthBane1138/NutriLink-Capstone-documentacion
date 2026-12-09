// La API entrega las fechas como '1990-05-12T00:00:00.000Z'. Se usa el texto y no Date:
// en Chile, convertir esa hora correría el día. Como la web, que hace split('T').
export function fechaATexto(fecha: string | null | undefined): string {
  const partes = fecha?.split('T')[0].split('-');
  return partes?.length === 3 ? `${partes[2]}-${partes[1]}-${partes[0]}` : '';
}

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

// '2026-10-03' da '3 de octubre de 2026', sin pasar por Date
export function fechaLarga(fecha: string): string {
  const [anio, mes, dia] = fecha.split('T')[0].split('-').map(Number);
  return MESES[mes - 1] ? `${dia} de ${MESES[mes - 1]} de ${anio}` : '';
}

// La fecha del teléfono como 'YYYY-MM-DD'. No con toISOString: es UTC, y desde las 21:00 en Chile ya sería mañana.
export function fechaLocal(dia: Date): string {
  const mes = String(dia.getMonth() + 1).padStart(2, '0');
  const numeroDia = String(dia.getDate()).padStart(2, '0');
  return `${dia.getFullYear()}-${mes}-${numeroDia}`;
}

// Una hora civil de Chile que la API entrega con «Z», como '2026-11-11T18:32:00.000Z', leída del texto: '11 de noviembre de 2026, 18:32'.
// Es para lo que la base guarda en hora de Chile, como la Global Subjetiva: con Date, en Chile se correría 3 horas. Si no es una fecha, '—'.
export function fechaYHoraCivil(texto: string | null | undefined): string {
  const partes = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})/.exec(texto ?? '');
  return partes ? `${fechaLarga(partes[1])}, ${partes[2]}` : '—';
}

// Un instante de la API, como '2026-11-09T00:30:00.000Z', en la fecha y la hora del teléfono: '8 de noviembre de 2026, 21:30'.
// Es para lo que la base guarda en UTC, como la fecha de la Tendencia de Consumo. Si no es una fecha, '—'.
export function fechaYHoraDelTelefono(instante: string | null | undefined): string {
  const dia = new Date(instante ?? '');
  if (Number.isNaN(dia.getTime())) {
    return '—';
  }
  const dos = (numero: number) => String(numero).padStart(2, '0');
  return `${fechaLarga(fechaLocal(dia))}, ${dos(dia.getHours())}:${dos(dia.getMinutes())}`;
}
