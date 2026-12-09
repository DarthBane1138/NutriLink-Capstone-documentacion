import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { lastValueFrom } from 'rxjs';
import { ApiService } from 'src/app/services/api.service';
import { SesionService } from 'src/app/services/sesion.service';
import { AlertController } from '@ionic/angular';
import { DomSanitizer, SafeUrl } from '@angular/platform-browser';
import { fechaLarga, horaDe } from 'src/app/utils/fechas';

@Component({
  selector: 'app-home',
  templateUrl: 'home.page.html',
  styleUrls: ['home.page.scss'],
  standalone: false,
})
export class HomePage implements OnInit {

  id_paciente: number = 0;

  datosUsuarios: any = {};
  datosNutris: any[] = [];

  confirmButtons = [
    {
      text: 'No',
      role: 'cancel',
    },
    {
      text: 'Sí',
      role: 'confirm',
      handler: () => {
        this.cerrarSesion();
      }
    }
  ]

  constructor(
    private router: Router,
    private api: ApiService,
    private sesion: SesionService,
    private alertController: AlertController,
    private sanitizer: DomSanitizer
  ) { }

  async ngOnInit() {
    this.id_paciente = this.sesion.obtenerIdPaciente();

    await this.infoUsuario();
    await this.verificarCancelacionesPendientes();
  }

  async infoUsuario() {
    this.datosUsuarios = {};

    try {
      this.datosUsuarios = await lastValueFrom(this.api.obtenerPaciente(this.id_paciente));

    } catch (error) {
      console.error('PLF Error al obtener la información del usuario:', error);
    }
    await this.infoNutris();
  }

  obtenerEmojiGenero(): string {
    if (this.datosUsuarios.sexo === 'M') {
      return '👨‍💻'; // Hombre
    } else if (this.datosUsuarios.sexo === 'F') {
      return '👩‍💻'; // Mujer
    } else {
      return '👤'; // Otro / No definido
    }
  }

  async infoNutris() {
    this.datosNutris = [];

    try {
      const datos = await lastValueFrom(this.api.obtenerNutrisId(this.datosUsuarios.id_paciente));
      const respuesta: any[] = datos;

      for (const nutri of respuesta) {
        const id_nutricionista = nutri.id_nutricionista;

        // Inicializamos la foto como null
        let fotoUrl: SafeUrl | null = null;

        try {
          const blob = await lastValueFrom(this.api.obtenerFotoNutricionista(id_nutricionista));

          if (blob && blob.size > 0) {
            const objectURL = URL.createObjectURL(blob);
            fotoUrl = this.sanitizer.bypassSecurityTrustUrl(objectURL);
          } else {
            console.warn(`PLF: Blob vacío o inválido para nutricionista ID ${id_nutricionista}`);
          }
        } catch (err) {
          console.warn('⚠️ PLF: No se pudo cargar la imagen del nutricionista con ID:', id_nutricionista, err);
        }

        const nutricionista: any = {
          id_nutricionista: id_nutricionista,
          primer_nombre: nutri.primer_nombre,
          apellido_p: nutri.apellido_materno,
          correo: nutri.correo,
          especialidades: [],
          fotoUrl: fotoUrl
        };

        nutricionista.especialidades = await lastValueFrom(this.api.obtenerEspecialidadesNutricionista(id_nutricionista));

        this.datosNutris.push(nutricionista);
      }
    } catch (error) {
      console.error('PLF Error al obtener nutricionistas:', error);
    }
  }

  async cerrarSesion() {
    await this.sesion.cerrarSesion();
    this.router.navigate(['login'], { replaceUrl: true });
  }

  irDatosAntropometricos() {
    this.router.navigate(['datos-antropometricos'], { replaceUrl: true });
  }
  irPlanNutricional() {
    this.router.navigate(['plan-nutricional'], { replaceUrl: true });
  }
  irAgendarCita() {
    this.router.navigate(['agenda'], { replaceUrl: true });
  }
  irNutricionistas() {
    this.router.navigate(['nutricionistas'], { replaceUrl: true })
  }
  irExamenes() {
    this.router.navigate(['examenes'], { replaceUrl: true });
  }

  async verificarCancelacionesPendientes() {
    try {
      const respuesta = await lastValueFrom(this.api.obtenerCitasPaciente(this.id_paciente));
      const citas = respuesta.citas || [];

      for (const cita of citas) {
        if (cita.estado === 'Cancelada por Nutricionista') {
          const fecha = fechaLarga(cita.fecha_hora);
          const hora = horaDe(cita.fecha_hora);
          const nombreNutricionista = cita.nutricionista_nombre || 'el nutricionista';

          // Mostrar alerta y capturar respuesta
          const alerta = await this.alertController.create({
            header: 'Cita cancelada',
            message: `${nombreNutricionista} ha cancelado su cita el ${fecha} a las ${hora}.`,
            buttons: [
              {
                text: 'Ver más tarde',
                role: 'cancel',
              },
              {
                text: 'Confirmar',
                role: 'confirm'
              }
            ]
          });

          await alerta.present();
          const result = await alerta.onDidDismiss();

          if (result.role === 'confirm') {
            try {
              await lastValueFrom(this.api.confirmarNotificacionCancelacion(
                this.id_paciente,
                cita.id_nutricionista,
                cita.fecha_hora,
                'paciente'
              ));

              const confirmacion = await this.alertController.create({
                header: 'Notificación confirmada',
                message: 'El estado de la cita ha sido actualizado.',
                buttons: ['OK']
              });

              await confirmacion.present();
              await confirmacion.onDidDismiss(); // ✅ Espera a que se cierre esta también
            } catch (error) {
              console.error('Error al confirmar cancelación:', error);
            }
          }
        }
      }
    } catch (error) {
      console.error('Error al verificar cancelaciones pendientes:', error);
    }
  }

}

