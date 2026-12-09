import { Component, HostListener } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { NavController } from '@ionic/angular';
import { lastValueFrom } from 'rxjs';
import { ApiService } from 'src/app/services/api.service';
import { SesionService } from 'src/app/services/sesion.service';
import { VencimientoSesionService } from 'src/app/services/vencimiento-sesion.service';
import { mensajeDeCuentaSinAprobar, mensajeDeError } from 'src/app/utils/errores';
import { errNL } from 'src/app/utils/log';

const FORMATO_CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

@Component({
  selector: 'app-login',
  templateUrl: './login.page.html',
  styleUrls: ['./login.page.scss'],
  standalone: false
})
export class LoginPage {

  correo: string = '';
  contrasena: string = '';
  mensajeError: string = '';
  cargando: boolean = false;
  // Con el teclado abierto no cabe todo: la parte de arriba se achica para que el botón quede a la vista
  tecladoAbierto: boolean = false;

  constructor(
    private api: ApiService,
    private sesion: SesionService,
    private vencimiento: VencimientoSesionService,
    private navController: NavController
  ) { }

  // El plugin del teclado avisa antes de abrirlo y de cerrarlo, así el cambio acompaña al teclado
  @HostListener('window:keyboardWillShow')
  alAbrirTeclado() {
    this.tecladoAbierto = true;
  }

  @HostListener('window:keyboardWillHide')
  alCerrarTeclado() {
    this.tecladoAbierto = false;
  }

  async iniciarSesion() {
    if (this.cargando) {
      return;
    }

    const correo = this.correo.trim();
    this.mensajeError = this.validar(correo);
    if (this.mensajeError) {
      return;
    }

    this.cargando = true;
    try {
      const respuesta = await lastValueFrom(this.api.iniciarSesion(correo, this.contrasena));
      if (!respuesta.token || !respuesta.id_nutricionista) {
        throw new Error('La respuesta del inicio de sesión no trae el token o el id.');
      }

      await this.sesion.guardarSesion(respuesta.token, respuesta.id_nutricionista);
      this.vencimiento.programar();
      this.contrasena = '';
      await this.navController.navigateRoot('/citas-hoy');
    } catch (error) {
      this.mensajeError = this.textoDeError(error);
    } finally {
      this.cargando = false;
    }
  }

  // Los mismos mensajes de la web
  private validar(correo: string): string {
    if (!correo || !this.contrasena) {
      return 'Por favor, rellene todos los campos obligatorios.';
    }
    return FORMATO_CORREO.test(correo) ? '' : 'Correo electrónico inválido';
  }

  private textoDeError(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      errNL('Inicio de sesión rechazado:', error.status);
      if (error.status === 401) {
        return 'Correo o contraseña incorrectos';
      }
      // La contraseña es correcta, pero el título no está aprobado: reintentar no sirve
      const cuentaSinAprobar = mensajeDeCuentaSinAprobar(error);
      if (cuentaSinAprobar) {
        return cuentaSinAprobar;
      }
    } else {
      errNL('Error al iniciar sesión:', error instanceof Error ? error.message : error);
    }
    return mensajeDeError(error, 'No se pudo iniciar sesión. Intenta nuevamente.');
  }

}
