// Logs temporales de depuración, con el prefijo [NL] para filtrarlos en Logcat.
// Se encienden con environment.debugHttp y nunca en el build de producción.
// Nunca registrar contraseñas, el token completo ni datos clínicos.

import { HttpErrorResponse } from '@angular/common/http';
import { environment } from 'src/environments/environment';

const DEBUG_HTTP = !environment.production && environment.debugHttp;

const PREFIJO = '[NL]';
const LARGO_MAXIMO_CUERPO = 200;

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

/**
 * Primeros caracteres del token, para confirmar que viaja sin exponerlo.
 * En todo JWT HS256 empiezan igual ('eyJhbGciOi'): muestran que hay token, no cuál es.
 */
export function tokenCorto(token: string | null): string {
  return token ? `token ${token.slice(0, 10)}…` : 'SIN TOKEN';
}

/** Cuerpo del error de la API ({ status, mensaje } o { error }) en una línea corta. */
export function cuerpoError(error: HttpErrorResponse): string {
  if (error.status === 0) {
    return 'sin respuesta (red, CORS o servidor caído)';
  }
  const cuerpo = error.error;
  let texto: string;
  if (cuerpo instanceof Blob) {
    texto = '[blob]';
  } else if (typeof cuerpo === 'string') {
    texto = cuerpo;
  } else {
    texto = JSON.stringify(cuerpo) ?? String(cuerpo);
  }
  return texto.length > LARGO_MAXIMO_CUERPO ? texto.slice(0, LARGO_MAXIMO_CUERPO) + '…' : texto;
}
