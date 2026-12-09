// Utilidades de fechas compartidas por las páginas.
// Las fechas de la API se tratan como hora local: se toma la parte 'YYYY-MM-DD' del texto
// sin convertir zonas horarias, igual que en el resto de la app.

const OPCIONES_FECHA_LARGA: Intl.DateTimeFormatOptions = {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric'
};

/** 'YYYY-MM-DD' o 'YYYY-MM-DDTHH:mm...' → "jueves, 22 de mayo de 2025" (con mayúscula inicial si se pide). */
export function fechaLarga(fecha: string, capitalizar = false): string {
  const [anio, mes, dia] = fecha.split('T')[0].split('-').map(Number);
  if (!anio || !mes || !dia) {
    return fecha; // Formato no reconocido: se devuelve tal cual
  }
  const texto = new Date(anio, mes - 1, dia).toLocaleDateString('es-CL', OPCIONES_FECHA_LARGA);
  return capitalizar ? texto.charAt(0).toUpperCase() + texto.slice(1) : texto;
}

/** 'YYYY-MM-DDTHH:mm...' → 'HH:mm' ('--:--' si no trae hora). */
export function horaDe(fechaHora: string): string {
  return fechaHora?.split('T')[1]?.substring(0, 5) || '--:--';
}

/** Fecha de hoy en hora local, como 'YYYY-MM-DD'. */
export function hoyISO(): string {
  const hoy = new Date();
  const mes = String(hoy.getMonth() + 1).padStart(2, '0');
  const dia = String(hoy.getDate()).padStart(2, '0');
  return `${hoy.getFullYear()}-${mes}-${dia}`;
}

/** 'YYYY-MM-DD...' → 'DD-MM-YYYY'. */
export function isoADiaMesAnio(fecha: string): string {
  const [anio, mes, dia] = fecha.slice(0, 10).split('-');
  return `${dia}-${mes}-${anio}`;
}
