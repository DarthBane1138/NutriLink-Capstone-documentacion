import { Component, Input } from '@angular/core';
import { AlertController } from '@ionic/angular';
import { lastValueFrom } from 'rxjs';
import { ApiService } from 'src/app/services/api.service';
import { fechaLarga } from 'src/app/utils/fechas';

/**
 * Modal para agendar una cita con un nutricionista (usado en Home y Nutricionistas).
 * Uso: <app-agendar-cita-modal #agendar [idPaciente]="id_paciente"> y (click)="agendar.abrir(nutricionista)".
 */
@Component({
  selector: 'app-agendar-cita-modal',
  templateUrl: './agendar-cita-modal.component.html',
  styleUrls: ['./agendar-cita-modal.component.scss'],
  standalone: false
})
export class AgendarCitaModalComponent {

  @Input() idPaciente: number = 0;

  mostrarModal = false;
  mostrarModalFormulario = false;
  nutricionistaSeleccionado: any = null;
  disponibilidades: any[] = [];
  fechasAgrupadas: any[] = [];
  citasDelPaciente: any[] = [];
  bloqueSeleccionado: any = null;
  mdl_motivo: string = '';
  centrosDisponibles: any[] = [];
  centroSeleccionadoId: number | null = null;

  constructor(private api: ApiService, private alertController: AlertController) { }

  async abrir(nutricionista: any) {
    this.nutricionistaSeleccionado = nutricionista;

    // Inicializar para evitar residuos anteriores
    this.citasDelPaciente = [];
    this.disponibilidades = [];
    this.fechasAgrupadas = [];

    // Primero las citas del paciente; si fallan, se continúa sin ellas
    try {
      const citasPaciente = await lastValueFrom(this.api.obtenerCitasPaciente(this.idPaciente));
      this.citasDelPaciente = (citasPaciente.citas || []).filter((cita: any) => ['Reservada', 'Solicitada'].includes(cita.estado));
    } catch (err) {
      console.error('PLF Error al obtener citas del paciente:', err);
    }

    // Luego la disponibilidad del nutricionista (solo desde hoy)
    try {
      const response = await lastValueFrom(this.api.obtenerDisponibilidadNutricionista(nutricionista.id_nutricionista));
      if (response.status === 'ok' && response.disponibilidades) {
        const hoy = new Date();
        hoy.setHours(0, 0, 0, 0);

        this.disponibilidades = response.disponibilidades.filter((d: any) => {
          const fechaDisp = new Date(d.fecha);
          fechaDisp.setHours(0, 0, 0, 0);
          return fechaDisp >= hoy;
        });

        this.obtenerCentrosDeDisponibilidad();
        this.agruparPorFecha();
      }
    } catch (err) {
      console.error('PLF Error al obtener disponibilidad:', err);
    }

    // El modal se muestra aunque falle alguna de las cargas
    this.mostrarModal = true;
  }

  agruparPorFecha() {
    const agrupado: { [fecha: string]: any[] } = {};

    // Filtrar primero por centro seleccionado
    const disponiblesFiltrados = this.disponibilidades.filter(d => d.id_centro === this.centroSeleccionadoId);

    for (const disp of disponiblesFiltrados) {
      const fechaISO = new Date(disp.fecha).toISOString().split('T')[0];
      if (!agrupado[fechaISO]) agrupado[fechaISO] = [];
      agrupado[fechaISO].push(disp);
    }

    this.fechasAgrupadas = Object.entries(agrupado).map(([fecha, bloques]) => {
      const bloquesCasteados = bloques as any[];

      const pacienteTieneCitaEseDia = this.citasDelPaciente.some((cita: any) => {
        const fechaCita = cita.fecha_hora?.split('T')[0];
        return fechaCita === fecha && (cita.estado === 'Reservada' || cita.estado === 'Solicitada');
      });

      const bloquesProcesados = bloquesCasteados.map(b => {
        const bloqueFecha = b.fecha.split('T')[0];
        const bloqueHora = b.hora;

        const citaPaciente = this.citasDelPaciente.find((cita: any) => {
          const fechaCita = cita.fecha_hora?.split('T')[0];
          const horaCita = cita.fecha_hora?.split('T')[1]?.substring(0, 5); // 'HH:mm'
          return fechaCita === bloqueFecha && horaCita === bloqueHora.substring(0, 5);
        });

        return {
          ...b,
          habilitada: b.estado === 'Disponible' && !pacienteTieneCitaEseDia,
          esTuReserva: citaPaciente !== undefined &&
            (citaPaciente.estado === 'Reservada' || citaPaciente.estado === 'Solicitada'),
          estado: citaPaciente?.estado || b.estado
        };
      });

      return {
        fecha,
        bloques: bloquesProcesados
      };
    });
  }

  cerrarModal() {
    this.mostrarModal = false;
    this.nutricionistaSeleccionado = null;
    this.disponibilidades = [];
    this.fechasAgrupadas = [];
    this.centrosDisponibles = [];
    this.centroSeleccionadoId = null;
  }

  mostrarFormularioCita(bloque: any) {
    this.bloqueSeleccionado = bloque;
    this.mdl_motivo = '';
    this.mostrarModalFormulario = true;
  }

  cancelarFormulario() {
    this.mostrarModalFormulario = false;
    this.bloqueSeleccionado = null;
  }

  async confirmarAgendarCita() {
    const id_paciente = this.idPaciente;

    if (!id_paciente || !this.bloqueSeleccionado || !this.bloqueSeleccionado.id_centro) {
      console.error('Datos incompletos');
      return;
    }

    this.api.solicitarCita(
      id_paciente,
      this.bloqueSeleccionado.id_disponibilidad,
      this.bloqueSeleccionado.id_centro,
      this.mdl_motivo
    ).subscribe({
      next: async (response) => {
        if (response.status === 'ok') {
          this.disponibilidades = this.disponibilidades.filter(
            (d: any) => d.id_disponibilidad !== this.bloqueSeleccionado.id_disponibilidad
          );
          this.agruparPorFecha();

          // Preparar mensaje plano para la alerta
          const fechaFormateada = fechaLarga(this.bloqueSeleccionado.fecha ?? '');

          const hora = this.bloqueSeleccionado.hora ?? '--:--';
          const centroNombre = this.centrosDisponibles.find(
            c => c.id === this.bloqueSeleccionado.id_centro
          )?.nombre ?? 'Centro no identificado';

          const mensaje =
            `📅 Fecha: ${fechaFormateada}\n` +
            `⏰ Hora: ${hora}\n` +
            `🏥 Centro: ${centroNombre}`;

          try {
            const alerta = await this.alertController.create({
              header: 'Cita solicitada',
              message: mensaje,
              buttons: ['OK']
            });

            await alerta.present();
            await alerta.onDidDismiss(); // Esperar antes de cerrar el modal
          } catch (error) {
            console.error('❌ Error al mostrar la alerta:', error);
          }

          this.cerrarModal();
        } else {
          console.error(response.mensaje);
        }

        this.cancelarFormulario();
      },
      error: (err) => {
        console.error(err);
        this.cancelarFormulario();
      }
    });
  }

  private obtenerCentrosDeDisponibilidad(): void {
    const centrosMap = new Map<number, string>();
    for (const disp of this.disponibilidades) {
      if (disp.id_centro && disp.nombre_centro) {
        centrosMap.set(disp.id_centro, disp.nombre_centro);
      }
    }

    this.centrosDisponibles = Array.from(centrosMap.entries()).map(([id, nombre]) => ({
      id,
      nombre
    }));

    // Si solo hay un centro, seleccionarlo automáticamente
    if (this.centrosDisponibles.length === 1) {
      this.centroSeleccionadoId = this.centrosDisponibles[0].id;
    }
  }

}
