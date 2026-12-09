import { Injectable } from '@angular/core';

// La preferencia se guarda en el teléfono. No es un dato clínico: solo dice si la app se ve clara u oscura.
const CLAVE = 'nl-modo-oscuro';

// La clase que activa los colores oscuros de theme/variables.scss
const CLASE = 'modo-oscuro';

/** El modo claro u oscuro de la app, que elige el nutricionista en Perfil. Por defecto, claro. */
@Injectable({
  providedIn: 'root'
})
export class TemaService {

  private oscuro: boolean = false;

  // Al arrancar la app, antes de la primera pantalla
  iniciar() {
    this.aplicar(this.leer());
  }

  get modoOscuro(): boolean {
    return this.oscuro;
  }

  cambiar(oscuro: boolean) {
    this.aplicar(oscuro);
    try {
      localStorage.setItem(CLAVE, oscuro ? '1' : '0');
    } catch {
      // Sin almacenamiento, el modo vale hasta que se cierre la app
    }
  }

  private aplicar(oscuro: boolean) {
    this.oscuro = oscuro;
    document.documentElement.classList.toggle(CLASE, oscuro);
  }

  private leer(): boolean {
    try {
      return localStorage.getItem(CLAVE) === '1';
    } catch {
      return false;
    }
  }

}
