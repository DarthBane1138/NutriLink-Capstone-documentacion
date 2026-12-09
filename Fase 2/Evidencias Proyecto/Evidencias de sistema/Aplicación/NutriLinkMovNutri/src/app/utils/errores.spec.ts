import { HttpErrorResponse } from '@angular/common/http';
import { mensajeConMotivo, mensajeDeCuentaSinAprobar, mensajeDeLaApi } from './errores';

describe('mensajeDeLaApi', () => {
  it('con un 400 muestra el mensaje de la API, venga en mensaje, message o error', () => {
    expect(mensajeDeLaApi(new HttpErrorResponse({ status: 400, error: { mensaje: 'A' } }), 'Por defecto')).toBe('A');
    expect(mensajeDeLaApi(new HttpErrorResponse({ status: 400, error: { message: 'B' } }), 'Por defecto')).toBe('B');
    expect(mensajeDeLaApi(new HttpErrorResponse({ status: 400, error: { error: 'C' } }), 'Por defecto')).toBe('C');
  });

  it('con un error del servidor usa el mensaje por defecto', () => {
    expect(mensajeDeLaApi(new HttpErrorResponse({ status: 500, error: { mensaje: 'Detalle interno' } }), 'Por defecto'))
      .toBe('Por defecto');
  });

  it('sin conexión, avisa que no se pudo conectar', () => {
    expect(mensajeDeLaApi(new HttpErrorResponse({ status: 0 }), 'Por defecto'))
      .toBe('No se pudo conectar con el servidor. Intenta nuevamente.');
  });
});

describe('mensajeConMotivo', () => {
  it('suma el motivo de la base, también en un 500, como la web', () => {
    const sinActividad = new HttpErrorResponse({
      status: 500,
      error: { mensaje: 'Error interno del servidor.', detalle_db: 'Seleccione la actividad física.' }
    });
    expect(mensajeConMotivo(sinActividad, 'Por defecto')).toBe('Error interno del servidor. Seleccione la actividad física.');
    expect(mensajeConMotivo(new HttpErrorResponse({ status: 400, error: { mensaje: 'Faltan datos.' } }), 'Por defecto')).toBe('Faltan datos.');
  });

  it('sin motivo, un 500 usa el mensaje por defecto, y sin conexión lo dice', () => {
    expect(mensajeConMotivo(new HttpErrorResponse({ status: 500, error: { mensaje: 'Error interno' } }), 'Por defecto')).toBe('Por defecto');
    expect(mensajeConMotivo(new HttpErrorResponse({ status: 0 }), 'Por defecto'))
      .toBe('No se pudo conectar con el servidor. Intenta nuevamente.');
  });
});

describe('mensajeDeCuentaSinAprobar', () => {
  it('con un 403 muestra el mensaje de la API y, si viene, el motivo', () => {
    const pendiente = new HttpErrorResponse({ status: 403, error: { estado: 'pendiente', mensaje: 'En revisión.' } });
    const rechazada = new HttpErrorResponse({ status: 403, error: { estado: 'rechazado', mensaje: 'No se validó.', motivo: 'Ilegible' } });
    const sinMotivo = new HttpErrorResponse({ status: 403, error: { estado: 'rechazado', mensaje: 'No se validó.', motivo: null } });
    expect(mensajeDeCuentaSinAprobar(pendiente)).toBe('En revisión.');
    expect(mensajeDeCuentaSinAprobar(rechazada)).toBe('No se validó. Motivo: Ilegible');
    expect(mensajeDeCuentaSinAprobar(sinMotivo)).toBe('No se validó.');
  });

  it('con otro error queda vacío, y el inicio de sesión usa su propio mensaje', () => {
    expect(mensajeDeCuentaSinAprobar(new HttpErrorResponse({ status: 401, error: { mensaje: 'Contraseña incorrecta' } }))).toBe('');
    expect(mensajeDeCuentaSinAprobar(new HttpErrorResponse({ status: 403 }))).toBe('');
  });
});
