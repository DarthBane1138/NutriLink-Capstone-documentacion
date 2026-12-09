// Logs de depuración, con el prefijo [NL] para filtrarlos en Logcat.
// Se encienden con environment.debugHttp y nunca en el build de producción.
// Nunca registrar contraseñas, tokens ni datos clínicos.

import { environment } from 'src/environments/environment';

const DEBUG_HTTP = !environment.production && environment.debugHttp;

const PREFIJO = '[NL]';

export function logNL(...datos: unknown[]): void {
  if (DEBUG_HTTP) {
    console.log(PREFIJO, ...datos);
  }
}

// Sale por console.error: en Logcat aparece en nivel E
export function errNL(...datos: unknown[]): void {
  if (DEBUG_HTTP) {
    console.error(PREFIJO, ...datos);
  }
}
