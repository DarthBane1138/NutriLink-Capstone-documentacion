import { Component } from '@angular/core';
import { NavController } from '@ionic/angular';
import { lastValueFrom } from 'rxjs';
import { ApiService } from 'src/app/services/api.service';
import { SesionService } from 'src/app/services/sesion.service';
import { citasDelDia, colorEstado, horario } from 'src/app/utils/citas';
import { mensajeDeError } from 'src/app/utils/errores';
import { ESTADOS_CITA_CON_EXAMENES, fechaHoraCita } from 'src/app/utils/examenes';
import { iniciales, nombreCompleto } from 'src/app/utils/personas';

type TarjetaCita = {
  idPaciente: number;
  nombre: string;
  iniciales: string;
  horario: string;
  centro: string;
  estado: string;
  colorEstado: string;
  fechaHora: string;          // 'AAAA-MM-DDTHH:MM:00', para vincular los exámenes a esta atención
  puedeVerExamenes: boolean;
};

// Las citas del día, como en el inicio de la web, con su «Ver exámenes».
@Component({
  selector: 'app-citas-hoy',
  templateUrl: './citas-hoy.page.html',
  styleUrls: ['./citas-hoy.page.scss'],
  standalone: false
})
export class CitasHoyPage {

  citas: TarjetaCita[] = [];
  hoy: Date = new Date();
  cargando: boolean = false;
  cargado: boolean = false;
  mensajeError: string = '';

  constructor(
    private api: ApiService,
    private sesion: SesionService,
    private navController: NavController
  ) { }

  ionViewWillEnter() {
    this.cargarCitas();
  }

  async cargarCitas() {
    if (this.cargando) {
      return;
    }

    this.cargando = true;
    this.mensajeError = '';
    try {
      const citas = await lastValueFrom(this.api.obtenerCitas(this.sesion.obtenerIdNutricionista()));
      // Se toma la fecha en cada carga: si la pantalla quedó abierta desde ayer, se actualiza
      this.hoy = new Date();
      this.citas = citasDelDia(citas, this.hoy).map(cita => {
        const nombres = { primer_nombre: cita.primer_nombre ?? '', segundo_nombre: null, apellido_paterno: cita.apellido_paterno ?? '', apellido_materno: null };
        return {
          idPaciente: cita.id_paciente,
          nombre: nombreCompleto(nombres),
          iniciales: iniciales(nombres),
          horario: horario(cita.hora),
          centro: cita.nombre_centro,
          estado: cita.estado,
          colorEstado: colorEstado(cita.estado),
          fechaHora: fechaHoraCita(cita.fecha, cita.hora),
          puedeVerExamenes: ESTADOS_CITA_CON_EXAMENES.includes(cita.estado)
        };
      });
      this.cargado = true;
    } catch (error) {
      this.mensajeError = mensajeDeError(error, 'No se pudieron cargar las citas. Intenta nuevamente.');
    } finally {
      this.cargando = false;
    }
  }

  // Deslizar hacia abajo
  async actualizar(evento: Event) {
    await this.cargarCitas();
    await (evento.target as HTMLIonRefresherElement).complete();
  }

  // Reemplaza «Iniciar consulta» de la web: abre la ficha en cualquier estado de la cita
  abrirFicha(cita: TarjetaCita) {
    this.navController.navigateForward(['/ficha', cita.idPaciente]);
  }

  // Como la web: abre los exámenes con la cita, para que lo que se suba quede vinculado a esta atención.
  // El botón está dentro de la tarjeta: sin detener el toque, también abriría la ficha.
  verExamenes(cita: TarjetaCita, evento: Event) {
    evento.stopPropagation();
    this.navController.navigateForward(['/ficha', cita.idPaciente, 'examenes'], { queryParams: { cita: cita.fechaHora } });
  }

}
