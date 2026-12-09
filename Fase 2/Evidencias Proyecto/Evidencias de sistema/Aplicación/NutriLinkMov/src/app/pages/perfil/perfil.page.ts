import { Component, OnInit } from '@angular/core';
import { lastValueFrom } from 'rxjs';
import { ApiService } from 'src/app/services/api.service';
import { SesionService } from 'src/app/services/sesion.service';
import { Router } from '@angular/router';
import { AlertController, ModalController } from '@ionic/angular';

@Component({
  selector: 'app-perfil',
  templateUrl: './perfil.page.html',
  styleUrls: ['./perfil.page.scss'],
  standalone: false
})
export class PerfilPage implements OnInit {

  id_paciente: number = 0;
  datosUsuarios: any = {};
  edadPaciente: number = 0;
  sexoSeleccionado: string = '';
  mdl_primer_nombre: string = '';
  mdl_segundo_nombre: string = '';
  mdl_apellido_paterno: string = '';
  mdl_apellido_materno: string = '';
  mdl_telefono: string = '';
  mdl_contrasena_antigua = '';
  mdl_contrasena_nueva = '';
  mdl_contrasena_nueva_conf = '';
  mdl_eliminar_correo: string = '';
  mdl_eliminar_contrasena: string = '';
  mdl_eliminar_contrasena_conf: string = '';

  constructor(
    private sesion: SesionService,
    private api: ApiService,
    private modal: ModalController,
    private alertController: AlertController,
    private router: Router
  ) { }

  async ngOnInit() {
    this.id_paciente = this.sesion.obtenerIdPaciente();
    await this.infoUsuario();
  }

  async infoUsuario() {
    this.datosUsuarios = {};

    try {
      this.datosUsuarios = await lastValueFrom(this.api.obtenerPaciente(this.id_paciente));

      this.edadPaciente = this.calcularEdad();
    } catch (error) {
      console.error('PLF Error al obtener la información del usuario:', error);
    }
  }

  calcularEdad(): number {
    const hoy = new Date();
    const nacimiento = new Date(this.datosUsuarios.fecha_nacimiento); // ← lee directamente
    let edad = hoy.getFullYear() - nacimiento.getFullYear();
    const mes = hoy.getMonth() - nacimiento.getMonth();

    if (mes < 0 || (mes === 0 && hoy.getDate() < nacimiento.getDate())) {
      edad--;
    }
    return edad;
  }

  cancel() {
    this.modal.dismiss(null, 'cancel');
  }

  async confirmNombre() {
    try {
      await lastValueFrom(
        this.api.modificarNombrePaciente(
          this.datosUsuarios.id_paciente,
          this.mdl_primer_nombre || this.datosUsuarios.primer_nombre,
          this.mdl_segundo_nombre || this.datosUsuarios.segundo_nombre,
          this.mdl_apellido_paterno || this.datosUsuarios.apellido_paterno,
          this.mdl_apellido_materno || this.datosUsuarios.apellido_materno
        )
      );

      // Actualizamos datos locales (opcional)
      this.datosUsuarios.primer_nombre = this.mdl_primer_nombre || this.datosUsuarios.primer_nombre;
      this.datosUsuarios.segundo_nombre = this.mdl_segundo_nombre || this.datosUsuarios.segundo_nombre;
      this.datosUsuarios.apellido_paterno = this.mdl_apellido_paterno || this.datosUsuarios.apellido_paterno;
      this.datosUsuarios.apellido_materno = this.mdl_apellido_materno || this.datosUsuarios.apellido_materno;

      this.modal.dismiss('confirm');
    } catch (error) {
      console.error('Error al modificar nombre:', error);
    }
  }

  async confirmSexo() {
    try {
      let sexoFormatoBD = '';

      // Convertimos la selección ("Masculino" / "Femenino") a lo que la base de datos espera ("M" o "F")
      if (this.sexoSeleccionado === 'Masculino') {
        sexoFormatoBD = 'M';
      } else if (this.sexoSeleccionado === 'Femenino') {
        sexoFormatoBD = 'F';
      } else {
        console.error('Sexo no válido seleccionado');
        return;
      }

      await lastValueFrom(
        this.api.modificarSexoPaciente(
          this.datosUsuarios.id_paciente,
          sexoFormatoBD
        )
      );

      // Actualizamos datos locales
      this.datosUsuarios.sexo = sexoFormatoBD;

      this.modal.dismiss('confirm');
    } catch (error) {
      console.error('Error al modificar sexo:', error);
    }
  }

  async confirmTelefono() {
    try {
      await lastValueFrom(
        this.api.modificarTelefonoPaciente(
          this.datosUsuarios.id_paciente,
          this.mdl_telefono || this.datosUsuarios.telefono
        )
      );

      // Actualiza el dato local
      this.datosUsuarios.telefono = this.mdl_telefono || this.datosUsuarios.telefono;

      this.modal.dismiss('confirm');
    } catch (error) {
      console.error('Error al modificar teléfono:', error);
    }
  }

  async confirmContrasena() {
    // Validaciones básicas
    if (!this.mdl_contrasena_antigua) {
      return this.mostrarAlerta('Debe ingresar su contraseña actual.');
    }

    if (!this.mdl_contrasena_nueva) {
      return this.mostrarAlerta('Debe ingresar una nueva contraseña.');
    }

    if (this.mdl_contrasena_nueva !== this.mdl_contrasena_nueva_conf) {
      return this.mostrarAlerta('La confirmación de contraseña no coincide.');
    }

    try {
      const respuesta: any = await lastValueFrom(
        this.api.cambiarContrasenaPaciente(
          this.datosUsuarios.id_paciente,
          this.mdl_contrasena_antigua,
          this.mdl_contrasena_nueva
        )
      );

      if (respuesta.status === 'ok') {
        this.mostrarAlerta('Contraseña actualizada con éxito.', true);
        this.modal.dismiss('confirm');
      } else {
        this.mostrarAlerta(respuesta.mensaje || 'No se pudo actualizar la contraseña.');
      }
    } catch (error: any) {
      console.error('Error al cambiar contraseña:', error);

      // Intentamos leer el mensaje del error si existe
      let errorMensaje = 'Hubo un error inesperado.';

      if (error?.error?.mensaje) {
        errorMensaje = error.error.mensaje;
      }

      this.mostrarAlerta(errorMensaje);
    }
  }

  preSeleccionarSexo() {
    if (this.datosUsuarios.sexo === 'M') {
      this.sexoSeleccionado = 'Masculino';
    } else if (this.datosUsuarios.sexo === 'F') {
      this.sexoSeleccionado = 'Femenino';
    } else {
      this.sexoSeleccionado = '';
    }
  }

  async mostrarAlerta(mensaje: string, exito: boolean = false) {
    const alerta = await this.alertController.create({
      header: exito ? 'Éxito' : 'Advertencia',
      message: mensaje,
      buttons: ['OK']
    });
    await alerta.present();
  }

  async confirmEliminarCuenta() {
    // Validación
    if (!this.mdl_eliminar_correo || !this.mdl_eliminar_contrasena || !this.mdl_eliminar_contrasena_conf) {
      return this.mostrarAlerta('Todos los campos son obligatorios.');
    }

    if (this.mdl_eliminar_contrasena !== this.mdl_eliminar_contrasena_conf) {
      return this.mostrarAlerta('Las contraseñas no coinciden.');
    }

    try {
      const respuesta: any = await lastValueFrom(
        this.api.eliminarCuentaPaciente(this.mdl_eliminar_correo, this.mdl_eliminar_contrasena)
      );

      if (respuesta.status === 'ok') {
        // Mostrar aviso antes de cerrar sesión
        await this.mostrarAlerta('Cuenta eliminada con éxito. Cerrando sesión en 5 segundos...');

        // Esperar 5 segundos
        await new Promise(resolve => setTimeout(resolve, 5000));

        await this.sesion.cerrarSesion();
        this.router.navigate(['login'], { replaceUrl: true });
      } else {
        this.mostrarAlerta(respuesta.error || 'No se pudo eliminar la cuenta.');
      }
    } catch (error: any) {
      console.error('Error al eliminar cuenta:', error);
      const mensaje = error?.error?.error || 'Error inesperado al intentar eliminar la cuenta.';
      this.mostrarAlerta(mensaje);
    }
  }

}
