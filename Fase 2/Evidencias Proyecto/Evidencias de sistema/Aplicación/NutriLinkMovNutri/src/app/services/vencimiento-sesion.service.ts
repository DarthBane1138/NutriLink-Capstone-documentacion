import { Injectable, NgZone } from '@angular/core';
import { App } from '@capacitor/app';
import { ModalController, NavController, ToastController } from '@ionic/angular';
import { SESION_AVISO_MINUTOS } from 'src/app/config/sesion.config';
import { SesionService } from 'src/app/services/sesion.service';
import { logNL } from 'src/app/utils/log';

const AVISO_MS = SESION_AVISO_MINUTOS * 60 * 1000;

/** Avisa antes de que venza la sesión y, al terminar, vuelve al inicio de sesión. */
@Injectable({
  providedIn: 'root'
})
export class VencimientoSesionService {

  private temporizadorAviso?: ReturnType<typeof setTimeout>;
  private temporizadorVencimiento?: ReturnType<typeof setTimeout>;
  private avisoMostrado: boolean = false;

  constructor(
    private sesion: SesionService,
    private navController: NavController,
    private modalController: ModalController,
    private toastController: ToastController,
    private zone: NgZone
  ) { }

  // Se ejecuta una vez, al arrancar la app
  iniciar() {
    this.programar();
    // Android puede atrasar los temporizadores en segundo plano: al volver a la app se revisa de nuevo.
    // El aviso del plugin llega fuera de Angular, y la navegación tiene que correr dentro.
    App.addListener('appStateChange', ({ isActive }) => {
      if (isActive) {
        this.zone.run(() => this.programar());
      }
    });
  }

  // Programa el aviso y el vencimiento según lo que le queda a la sesión. Si ya venció, la termina.
  programar() {
    this.cancelarTemporizadores();
    if (!this.sesion.haySesion()) {
      return;
    }

    const restante = this.sesion.msRestantes();
    if (restante <= 0) {
      this.expirar();
      return;
    }

    if (restante > AVISO_MS) {
      this.temporizadorAviso = setTimeout(() => this.avisar(), restante - AVISO_MS);
    } else if (!this.avisoMostrado) {
      this.avisar();
    }
    this.temporizadorVencimiento = setTimeout(() => this.expirar(), restante);
  }

  // Si fallan varias peticiones a la vez, solo la primera encuentra sesión:
  // cerrarSesion() la borra de memoria de inmediato y las demás salen en el if
  async expirar() {
    if (!this.sesion.haySesion()) {
      return;
    }
    logNL('Sesión vencida: vuelve al inicio de sesión');
    await this.salir();
    await this.mostrarToast('Tu sesión expiró');
  }

  async cerrarSesion() {
    await this.salir();
  }

  // navigateRoot vacía el historial de pantallas: lo que mostraban no queda en memoria.
  // Un modal abierto no depende de la pantalla y quedaría encima del inicio de sesión: se cierra antes.
  private async salir() {
    this.cancelarTemporizadores();
    this.avisoMostrado = false;
    await this.sesion.cerrarSesion();
    const modal = await this.modalController.getTop();
    await modal?.dismiss(null, 'sesion');
    await this.navController.navigateRoot('/login');
  }

  private avisar() {
    this.avisoMostrado = true;
    const minutos = Math.ceil(this.sesion.msRestantes() / 60000);
    const cuanto = minutos === 1 ? '1 minuto' : `${minutos} minutos`;
    this.mostrarToast(`Tu sesión vence en ${cuanto}. Guarda lo que estés escribiendo.`);
  }

  private cancelarTemporizadores() {
    clearTimeout(this.temporizadorAviso);
    clearTimeout(this.temporizadorVencimiento);
  }

  private async mostrarToast(mensaje: string) {
    const toast = await this.toastController.create({
      message: mensaje,
      duration: 5000,
      position: 'bottom'
    });
    await toast.present();
  }

}
