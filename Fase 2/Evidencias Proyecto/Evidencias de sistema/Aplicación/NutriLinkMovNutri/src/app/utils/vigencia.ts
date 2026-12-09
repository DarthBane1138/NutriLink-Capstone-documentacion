/**
 * Milisegundos que le quedan a una sesión. Si el reloj del teléfono quedó antes del inicio de la
 * sesión, no se puede saber cuánto pasó: se considera vencida.
 */
export function msRestantes(inicio: number, ahora: number, duracionMs: number): number {
  if (ahora < inicio) {
    return 0;
  }
  return Math.max(0, inicio + duracionMs - ahora);
}

export function estaVigente(inicio: number, ahora: number, duracionMs: number): boolean {
  return msRestantes(inicio, ahora, duracionMs) > 0;
}
