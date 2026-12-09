import { Component } from '@angular/core';
import { Router } from '@angular/router';

@Component({
  selector: 'app-nav-bar',
  templateUrl: './nav-bar.component.html',
  styleUrls: ['./nav-bar.component.scss'],
  standalone: false
})
export class NavBarComponent {

  constructor(private router:Router) { }

  irHome() {
    this.router.navigate(['home'], { replaceUrl: true });
  }
  irEstadisticas() {
    const timestamp = new Date().getTime();
    this.router.navigate(['/estadisticas', { t: timestamp }]);
  }
  irPerfil() {
    this.router.navigate(['perfil'], { replaceUrl: true });
  }
  irChat() {
  this.router.navigate(['chat']);
  }
}
