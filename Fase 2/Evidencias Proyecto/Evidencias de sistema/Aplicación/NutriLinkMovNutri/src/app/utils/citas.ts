import { fechaLocal } from './fechas';

type CitaConFecha = {
  fecha: string;
  hora: string;
  estado: string;
};

// Las citas de un día, ordenadas por hora. «Vinculado» no es una cita: registra que el paciente es del nutricionista.
export function citasDelDia<T extends CitaConFecha>(citas: T[], dia: Date): T[] {
  const buscada = fechaLocal(dia);
  return citas
    .filter(cita => cita.estado !== 'Vinculado' && cita.fecha.split('T')[0] === buscada)
    .sort((a, b) => a.hora.localeCompare(b.hora));
}

// '15:00:00' da '15:00 – 16:00'. Como en la web, la cita dura una hora.
export function horario(hora: string): string {
  const [horas, minutos] = hora.split(':').map(Number);
  return `${dosDigitos(horas)}:${dosDigitos(minutos)} – ${dosDigitos((horas + 1) % 24)}:${dosDigitos(minutos)}`;
}

// Color de Ionic para cada estado de la cita
export function colorEstado(estado: string): string {
  if (estado === 'Reservada') {
    return 'primary';
  }
  if (estado === 'Completada') {
    return 'success';
  }
  if (estado === 'Solicitada') {
    return 'warning';
  }
  return estado.startsWith('Cancelada') ? 'danger' : 'medium';
}

function dosDigitos(numero: number): string {
  return String(numero).padStart(2, '0');
}
