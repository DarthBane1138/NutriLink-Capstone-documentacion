import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { SesionService } from 'src/app/services/sesion.service';

@Component({
  selector: 'app-bienvenida',
  templateUrl: './bienvenida.page.html',
  styleUrls: ['./bienvenida.page.scss'],
  standalone: false
})
export class BienvenidaPage implements OnInit {

  constructor(private router: Router, private sesion: SesionService) { }

  ngOnInit() {
    setTimeout (() => {
      // Solo entra directo a home si hay token (la sesión ya se cargó al iniciar la app)
      if (this.sesion.haySesion()) {
        this.router.navigate(['home'], { replaceUrl: true });
      } else {
        this.router.navigate(['login'], { replaceUrl: true });
      }
    }, 3000);
  }
}
