import { HttpErrorResponse } from '@angular/common/http';
import { TimeoutError } from 'rxjs';

// El mensaje de una petición que no obtuvo respuesta de la API. Cualquier otro error usa porDefecto.
export function mensajeDeError(error: unknown, porDefecto: string): string {
  if (error instanceof TimeoutError) {
    return 'Tiempo de espera agotado. Intenta nuevamente.';
  }
  if (error instanceof HttpErrorResponse && error.status === 0) {
    return 'No se pudo conectar con el servidor. Intenta nuevamente.';
  }
  return porDefecto;
}

// El mensaje con que la API rechaza los datos, con un 400 o un 404. Según el endpoint viene en mensaje, message o error.
export function mensajeDeLaApi(error: unknown, porDefecto: string): string {
  if (error instanceof HttpErrorResponse && (error.status === 400 || error.status === 404)) {
    const texto = textoDelCuerpo(error, ['mensaje', 'message', 'error']);
    if (texto) {
      return texto;
    }
  }
  return mensajeDeError(error, porDefecto);
}

// La pediatría de la API pone el motivo de la base en detalle_db, también en algunos 500
// (por ejemplo, Schofield sin actividad). Como la web (pediatria.js:14-22), se muestran el mensaje y el motivo.
export function mensajeConMotivo(error: unknown, porDefecto: string): string {
  if (error instanceof HttpErrorResponse && error.status >= 400) {
    const mensaje = textoDelCuerpo(error, ['mensaje', 'message', 'error']);
    const motivo = textoDelCuerpo(error, ['detalle_db']);
    if (motivo) {
      return `${mensaje || porDefecto} ${motivo}`;
    }
    if (error.status === 400 || error.status === 404) {
      return mensaje || porDefecto;
    }
  }
  return mensajeDeError(error, porDefecto);
}

// El inicio de sesión de una cuenta cuyo título no está aprobado: un 403 con el mensaje y,
// si se rechazó el documento, el motivo. Vacío si el error es otro.
export function mensajeDeCuentaSinAprobar(error: unknown): string {
  if (!(error instanceof HttpErrorResponse) || error.status !== 403) {
    return '';
  }
  const mensaje = textoDelCuerpo(error, ['mensaje']);
  const motivo = textoDelCuerpo(error, ['motivo']);
  return mensaje && motivo ? `${mensaje} Motivo: ${motivo}` : mensaje;
}

// El primer texto no vacío del cuerpo de la respuesta, en el orden de las claves
function textoDelCuerpo(error: HttpErrorResponse, claves: string[]): string {
  const cuerpo = (error.error ?? {}) as Record<string, unknown>;
  const texto = claves.map(clave => cuerpo[clave]).find(valor => typeof valor === 'string' && valor.trim() !== '');
  return typeof texto === 'string' ? texto : '';
}
