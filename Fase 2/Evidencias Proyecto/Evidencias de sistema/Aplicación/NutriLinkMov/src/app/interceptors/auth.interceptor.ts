import { Injectable } from '@angular/core';
import { HttpErrorResponse, HttpEvent, HttpHandler, HttpInterceptor, HttpRequest, HttpResponse } from '@angular/common/http';
import { Router } from '@angular/router';
import { ToastController } from '@ionic/angular';
import { Observable, catchError, tap, throwError } from 'rxjs';
import { environment } from 'src/environments/environment';
import { SesionService } from 'src/app/services/sesion.service';
import { cuerpoError, errNL, logNL, tokenCorto } from 'src/app/utils/log';

// El login no lleva token y su 401 significa credenciales incorrectas, no sesión vencida
const RUTA_LOGIN = '/api_nutrilink/paciente/login';

// Estos endpoints responden 401 cuando la contraseña ingresada es incorrecta.
// En ellos solo un 403 (token inválido o vencido) cuenta como sesión vencida.
const VERIFICAN_CONTRASENA = [
  '/api_nutrilink/paciente/modificar_contrasena',
  '/api_nutrilink/paciente/eliminar_paciente'
];

@Injectable()
export class AuthInterceptor implements HttpInterceptor {

  constructor(
    private sesion: SesionService,
    private router: Router,
    private toastController: ToastController
  ) { }

  intercept(req: HttpRequest<unknown>, next: HttpHandler): Observable<HttpEvent<unknown>> {
    // Solo se tocan las peticiones a nuestra API
    if (!req.url.startsWith(environment.apiUrl)) {
      return next.handle(req);
    }

    // El login nunca lleva token ni expira la sesión; solo pasa por los logs
    const esLogin = req.url.includes(RUTA_LOGIN);
    const ruta = req.urlWithParams.slice(environment.apiUrl.length);

    // HttpRequest es inmutable: para agregar el header hay que clonarla
    const token = esLogin ? null : this.sesion.obtenerToken();
    const peticion = token
      ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } })
      : req;

    // Nunca se registra el cuerpo de la petición: en el login va la contraseña
    logNL('→', req.method, ruta, '|', esLogin ? 'login, sin token' : tokenCorto(token));

    return next.handle(peticion).pipe(
      tap(evento => {
        // Solo el código: el cuerpo de las respuestas correctas trae datos clínicos
        if (evento instanceof HttpResponse) {
          logNL('←', evento.status, req.method, ruta);
        }
      }),
      catchError((error: HttpErrorResponse) => {
        errNL('✖', error.status, req.method, ruta, '|', cuerpoError(error));
        if (!esLogin) {
          if (this.esSesionVencida(req.url, error.status)) {
            this.expirarSesion(error.status, req.method, ruta);
          } else if (error.status === 401) {
            logNL('401 en', ruta, ': contraseña incorrecta, NO expira la sesión');
          }
        }
        // El error sigue su camino para que la página que hizo la petición lo maneje
        return throwError(() => error);
      })
    );
  }

  private esSesionVencida(url: string, status: number): boolean {
    if (VERIFICAN_CONTRASENA.some(ruta => url.includes(ruta))) {
      return status === 403;
    }
    return status === 401 || status === 403;
  }

  // Si fallan varias peticiones a la vez, solo la primera encuentra sesión:
  // cerrarSesion() la borra de memoria de inmediato y las demás salen en el if
  // status, metodo y ruta solo se usan en los logs
  private async expirarSesion(status: number, metodo: string, ruta: string) {
    if (!this.sesion.haySesion()) {
      logNL('(', status, 'en', ruta, ': la sesión ya se había cerrado, no se redirige otra vez)');
      return;
    }
    errNL('SESIÓN VENCIDA por', status, 'en', metodo, ruta, '→ redirige a login');
    await this.sesion.cerrarSesion();
    this.router.navigate(['login'], { replaceUrl: true });

    const toast = await this.toastController.create({
      message: 'Tu sesión expiró',
      duration: 3000,
      position: 'bottom'
    });
    await toast.present();
  }

}
