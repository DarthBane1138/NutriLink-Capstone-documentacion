import { Component, OnInit } from '@angular/core';
import { ApiService } from 'src/app/services/api.service';
import { SesionService } from 'src/app/services/sesion.service';
import { lastValueFrom } from 'rxjs';
import { AlertController, ToastController } from '@ionic/angular';
import { fechaLarga, horaDe, hoyISO } from 'src/app/utils/fechas';

@Component({
  selector: 'app-agenda',
  templateUrl: './agenda.page.html',
  styleUrls: ['./agenda.page.scss'],
  standalone: false
})
export class AgendaPage implements OnInit {
  id_paciente: number = 0;
  citasProximas: any[] = [];
  citasPasadas: any[] = [];

  constructor(
    private api: ApiService,
    private sesion: SesionService,
    private alertController: AlertController,
    private toastController: ToastController
  ) { }

  ngOnInit() {
    this.id_paciente = this.sesion.obtenerIdPaciente();
    this.obtenerCitas();
  }

  async obtenerCitas() {
    try {
      const respuesta = await lastValueFrom(this.api.obtenerCitasPaciente(this.id_paciente));
      const todas = (respuesta.citas || []);

      this.citasProximas = [];
      this.citasPasadas = [];

      const hoy = hoyISO(); // YYYY-MM-DD en hora local

      for (const cita of todas) {
        const fechaISO = cita.fecha_hora.split('T')[0];

        if (fechaISO >= hoy) {
          this.citasProximas.push(cita);
        } else {
          this.citasPasadas.push(cita);
        }
      }

    } catch (error) {
      console.error('PLF Error al obtener citas:', error);
      this.citasProximas = [];
      this.citasPasadas = [];
    }
  }

  obtenerFecha(fechaHora: string): string {
    return fechaLarga(fechaHora);
  }

  obtenerHora(fechaHora: string): string {
    return horaDe(fechaHora);
  }

  getEstadoClase(estado: string, esHistorial: boolean = false): string {
    const base = esHistorial ? 'cita historial ' : 'cita ';

    switch (estado) {
      case 'Reservada':
        return base + 'reservada';
      case 'Solicitada':
        return base + 'solicitada';
      case 'Cancelada':
        return base + 'cancelada';
      case 'Cancelada por Nutricionista':
      case 'Cancelada por Paciente':
        return base + 'cancelada-burdeo';
      case 'Completada':
        return base + 'completada';
      default:
        return base + 'otro';
    }
  }

  async confirmarCancelacion(cita: any) {
    const alert = await this.alertController.create({
      header: 'Confirmar cancelación',
      message: '¿Está seguro que desea cancelar su cita?',
      buttons: [
        {
          text: 'No',
          role: 'cancel'
        },
        {
          text: 'Sí',
          handler: async () => {
            try {
              const res = await lastValueFrom(this.api.cancelarCitaPaciente(
                this.id_paciente,
                cita.id_nutricionista,
                cita.fecha_hora
              ));

              await this.presentToast(res.mensaje || 'Cita cancelada');
              this.obtenerCitas(); // Recarga citas

            } catch (error) {
              console.error('Error al cancelar cita:', error);
              let mensaje = 'Error al cancelar cita';
              if (error && typeof error === 'object' && 'error' in error && (error as any).error?.mensaje) {
                mensaje = (error as any).error.mensaje;
              }
              this.presentToast(mensaje);
            }
          }
        }
      ]
    });

    await alert.present();
  }

  async presentToast(message: string) {
    const toast = await this.toastController.create({
      message,
      duration: 2500,
      color: 'dark'
    });
    toast.present();
  }
}
