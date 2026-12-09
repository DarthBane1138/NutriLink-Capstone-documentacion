import { inject } from '@angular/core';
import { CanDeactivateFn } from '@angular/router';
import { AlertController } from '@ionic/angular';
import { SesionService } from 'src/app/services/sesion.service';

// Una pantalla con un formulario que se puede perder
export interface ConCambios {
  hayCambios(): boolean;
}

// Antes de salir de una pantalla con cambios sin guardar, pregunta.
// Sin sesión no pregunta: al vencer, la app tiene que poder volver al inicio de sesión.
export const cambiosGuard: CanDeactivateFn<ConCambios> = (pantalla) => {
  const sesion = inject(SesionService);
  const alertController = inject(AlertController);
  if (!pantalla.hayCambios() || !sesion.haySesion()) {
    return true;
  }
  return confirmarDescarte(alertController);
};

// También la usa la pantalla al cambiar de registro
export async function confirmarDescarte(alertController: AlertController): Promise<boolean> {
  const alerta = await alertController.create({
    header: 'Cambios sin guardar',
    message: 'Si sales ahora, se pierde lo que escribiste.',
    buttons: [
      { text: 'Seguir editando', role: 'cancel' },
      { text: 'Salir sin guardar', role: 'confirm' }
    ]
  });
  await alerta.present();
  const { role } = await alerta.onDidDismiss();
  return role === 'confirm';
}
