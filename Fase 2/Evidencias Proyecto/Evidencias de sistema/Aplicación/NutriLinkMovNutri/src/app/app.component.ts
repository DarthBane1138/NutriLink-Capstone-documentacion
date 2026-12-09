import { Component, ViewChild } from '@angular/core';
import { Router } from '@angular/router';
import { App } from '@capacitor/app';
import { IonRouterOutlet, NavController, Platform } from '@ionic/angular';
import { TemaService } from './services/tema.service';
import { VencimientoSesionService } from './services/vencimiento-sesion.service';

@Component({
  selector: 'app-root',
  templateUrl: 'app.component.html',
  standalone: false
})
export class AppComponent {

  @ViewChild(IonRouterOutlet, { static: true }) private outlet!: IonRouterOutlet;

  constructor(
    vencimiento: VencimientoSesionService,
    tema: TemaService,
    platform: Platform,
    private router: Router,
    private navController: NavController
  ) {
    // Antes de la primera pantalla, para que no se vea un instante en el modo equivocado
    tema.iniciar();
    vencimiento.iniciar();
    // Volver a la pantalla anterior lo hace Ionic, con prioridad 0. Esto corre después de Ionic.
    platform.backButton.subscribeWithPriority(-1, () => this.alPresionarAtras());
  }

  // Sin pantalla anterior: de una opción del menú se vuelve a Citas de hoy, y de ahí se sale de la app.
  // Se minimiza, no se cierra: la sesión sigue y, al volver, la revisa VencimientoSesionService.
  // En la bienvenida también se minimiza: navegar desde ahí se cruzaría con el paso que ella misma da.
  private alPresionarAtras() {
    if (this.outlet.canGoBack()) {
      return;
    }

    if (['/citas-hoy', '/login', '/bienvenida'].includes(this.router.url)) {
      App.minimizeApp();
    } else {
      this.navController.navigateRoot('/citas-hoy', { animated: false });
    }
  }

}
