import { Component, Input } from '@angular/core';
import { NavController } from '@ionic/angular';

type OpcionMenu = {
  ruta: string;
  titulo: string;
  icono: string;
};

/** El menú inferior de las pantallas principales. */
@Component({
  selector: 'app-nav-bar',
  templateUrl: './nav-bar.component.html',
  styleUrls: ['./nav-bar.component.scss'],
  standalone: false
})
export class NavBarComponent {

  // La opción de la pantalla que muestra el menú
  @Input() activa: string = '';

  opciones: OpcionMenu[] = [
    { ruta: 'citas-hoy', titulo: 'Citas de hoy', icono: 'today' },
    { ruta: 'pacientes', titulo: 'Pacientes', icono: 'people' },
    { ruta: 'perfil', titulo: 'Perfil', icono: 'person' }
  ];

  constructor(private navController: NavController) { }

  // navigateRoot: las opciones del menú no se apilan entre sí
  ir(ruta: string) {
    if (ruta !== this.activa) {
      this.navController.navigateRoot(`/${ruta}`, { animated: false });
    }
  }

}
