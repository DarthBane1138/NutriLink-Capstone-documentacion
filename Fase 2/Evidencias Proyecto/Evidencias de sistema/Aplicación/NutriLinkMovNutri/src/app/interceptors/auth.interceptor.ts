import { Injectable } from '@angular/core';
import { HttpErrorResponse, HttpEvent, HttpHandler, HttpInterceptor, HttpRequest, HttpResponse } from '@angular/common/http';
import { Observable, catchError, tap, throwError, timeout } from 'rxjs';
import { SesionService } from 'src/app/services/sesion.service';
import { VencimientoSesionService } from 'src/app/services/vencimiento-sesion.service';
import { errNL, logNL } from 'src/app/utils/log';
import { environment } from 'src/environments/environment';

// La barra final evita que otro dominio que empiece igual reciba el token
const BASE_API = `${environment.apiUrl}/`;

// El inicio de sesión no lleva token y su 401 significa credenciales incorrectas, no sesión vencida
const RUTA_LOGIN = '/api_nutrilink/nutricionista/login';

// Con señal débil, una petición podría quedar esperando mucho rato sin decir nada.
// Al cumplirse el plazo, la página recibe un TimeoutError.
const TIEMPO_ESPERA_MS = 30 * 1000;

@Injectable()
export class AuthInterceptor implements HttpInterceptor {

  constructor(
    private sesion: SesionService,
    private vencimiento: VencimientoSesionService
  ) { }

  intercept(req: HttpRequest<unknown>, next: HttpHandler): Observable<HttpEvent<unknown>> {
    // Solo se tocan las peticiones a nuestra API
    if (!req.url.startsWith(BASE_API)) {
      return next.handle(req);
    }

    const ruta = req.url.slice(environment.apiUrl.length);
    if (ruta === RUTA_LOGIN) {
      return next.handle(req).pipe(timeout(TIEMPO_ESPERA_MS));
    }

    // La sesión de la app puede vencer antes que el token: la petición ni siquiera sale
    if (!this.sesion.estaVigente()) {
      this.vencimiento.expirar();
      return throwError(() => new HttpErrorResponse({ status: 401, statusText: 'Sesión vencida', url: req.url }));
    }

    // HttpRequest es inmutable: para agregar el header hay que clonarla
    const peticion = req.clone({ setHeaders: { Authorization: `Bearer ${this.sesion.obtenerToken()}` } });

    // Nunca se registran los cuerpos: traen contraseñas y datos clínicos
    logNL('→', req.method, ruta);

    return next.handle(peticion).pipe(
      timeout(TIEMPO_ESPERA_MS),
      tap(evento => {
        if (evento instanceof HttpResponse) {
          logNL('←', evento.status, req.method, ruta);
        }
      }),
      catchError((error: unknown) => {
        const estado = error instanceof HttpErrorResponse ? error.status : 'sin respuesta';
        errNL('✖', estado, req.method, ruta);
        // Un 403 no cierra la sesión: significa sin permiso, por ejemplo un paciente no vinculado.
        // El error sigue su camino para que la página muestre el mensaje.
        if (estado === 401) {
          this.vencimiento.expirar();
        }
        return throwError(() => error);
      })
    );
  }

}
