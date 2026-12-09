import { Component, OnDestroy, OnInit } from '@angular/core';
import { NavController } from '@ionic/angular';
import { SesionService } from 'src/app/services/sesion.service';

// Lo que dura la bienvenida, como en NutriLinkMov. La animación del logo toma 2,7 segundos (bienvenida.page.scss).
const DURACION_MS = 3000;

// La pantalla de bienvenida al abrir la app, con la base de NutriLinkMov (pages/bienvenida).
// Allá el logo crece hasta su tamaño; aquí entra grande, desbordando un poco la pantalla, y se encoge hasta quedar centrado.
@Component({
  selector: 'app-bienvenida',
  templateUrl: './bienvenida.page.html',
  styleUrls: ['./bienvenida.page.scss'],
  standalone: false
})
export class BienvenidaPage implements OnInit, OnDestroy {

  private temporizador?: ReturnType<typeof setTimeout>;

  constructor(
    private sesion: SesionService,
    private navController: NavController
  ) { }

  // La sesión ya se cargó antes de la primera pantalla (provideAppInitializer): se sabe adónde ir.
  // navigateRoot borra la bienvenida del historial: atrás no vuelve a ella.
  ngOnInit() {
    this.temporizador = setTimeout(() => {
      this.navController.navigateRoot(this.sesion.estaVigente() ? '/citas-hoy' : '/login');
    }, DURACION_MS);
  }

  ngOnDestroy() {
    clearTimeout(this.temporizador);
  }

}
