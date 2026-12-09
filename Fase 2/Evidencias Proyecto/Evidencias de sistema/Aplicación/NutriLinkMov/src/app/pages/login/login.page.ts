import { Component, HostListener } from '@angular/core';
import { Router } from '@angular/router';
import { lastValueFrom } from 'rxjs';
import { ApiService } from 'src/app/services/api.service';
import { SesionService } from 'src/app/services/sesion.service';

@Component({
  selector: 'app-login',
  templateUrl: './login.page.html',
  styleUrls: ['./login.page.scss'],
  standalone: false
})
export class LoginPage {

  mdl_correo: string = '';
  mdl_contrasena: string = '';
  // Con el teclado abierto no cabe todo: la parte de arriba se achica para que el botón quede a la vista
  tecladoAbierto: boolean = false;
  v_visible = false;
  v_mensaje = '';
  isToastOpen = false;
  spinnervisible: boolean = false;
  duration: number = 3000;


  constructor(private router:Router, private api: ApiService, private sesion: SesionService) { }

  // El plugin del teclado avisa antes de abrirlo y de cerrarlo, así el cambio acompaña al teclado
  @HostListener('window:keyboardWillShow')
  alAbrirTeclado() {
    this.tecladoAbierto = true;
  }

  @HostListener('window:keyboardWillHide')
  alCerrarTeclado() {
    this.tecladoAbierto = false;
  }

  async login() {
    try {
      this.v_visible = false;
      const json: any = await lastValueFrom(this.api.loginUsuario(this.mdl_correo, this.mdl_contrasena));
      if (json.status === "ok") {
        // Sin token, la API todavía no tiene JWT desplegado: no se guarda la sesión
        if (!json.token) {
          console.error('PLF: La respuesta del login no trae token');
          this.v_visible = true;
          this.v_mensaje = "El servidor no entregó token";
          return;
        }
        await this.sesion.guardarSesion({
          token: json.token,
          id_paciente: json.id_paciente,
          correo: this.mdl_correo
        });
        this.spinnervisible = true;
        this.v_mensaje = "Iniciando Sesión, espere un momento";
        this.isToastOpen = true;
        setTimeout(() => {
          this.spinnervisible = false;
          this.isToastOpen = false;
          this.router.navigate(['home'], { replaceUrl: true });
        }, 3000);
      }
    } catch (error: any) {  // <-- Capturamos error
      console.error("PLF: Error al consumir API", error);
      // Aquí manejamos el error que envió tu API
      this.v_visible = true;
      if (error?.error?.mensaje) {
        this.v_mensaje = error.error.mensaje;  // Mensaje que enviaste desde el backend
      } else {
        this.v_mensaje = "Error inesperado. Intente nuevamente.";
      }
    }
  }

  // Función para abrir Toast
  setOpen(isOpen: boolean) {
    this.isToastOpen = isOpen
  }

}
