import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { SesionService } from 'src/app/services/sesion.service';

// Las pantallas de la app exigen una sesión vigente
export const conSesionGuard: CanActivateFn = () => {
  return inject(SesionService).estaVigente() || inject(Router).createUrlTree(['/login']);
};

// Con la sesión vigente, el inicio de sesión lleva directo a la app
export const sinSesionGuard: CanActivateFn = () => {
  return !inject(SesionService).estaVigente() || inject(Router).createUrlTree(['/citas-hoy']);
};
