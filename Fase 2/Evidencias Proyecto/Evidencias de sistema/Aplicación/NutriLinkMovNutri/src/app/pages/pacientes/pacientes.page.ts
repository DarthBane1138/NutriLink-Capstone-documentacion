import { Component } from '@angular/core';
import { NavController } from '@ionic/angular';
import { lastValueFrom } from 'rxjs';
import { ApiService } from 'src/app/services/api.service';
import { SesionService } from 'src/app/services/sesion.service';
import { mensajeDeError } from 'src/app/utils/errores';
import { coincideConBusqueda, nombreCompleto, rutConPuntos } from 'src/app/utils/personas';

type FilaPaciente = {
  id: number;
  nombre: string;
  rut: string;
  correo: string;
};

// La lista y el acceso a la ficha. Registrar, editar y eliminar pacientes están en el backlog.
@Component({
  selector: 'app-pacientes',
  templateUrl: './pacientes.page.html',
  styleUrls: ['./pacientes.page.scss'],
  standalone: false
})
export class PacientesPage {

  pacientes: FilaPaciente[] = [];
  filtrados: FilaPaciente[] = [];
  busqueda: string = '';
  cargando: boolean = false;
  cargado: boolean = false;
  mensajeError: string = '';

  constructor(
    private api: ApiService,
    private sesion: SesionService,
    private navController: NavController
  ) { }

  ionViewWillEnter() {
    this.cargarPacientes();
  }

  async cargarPacientes() {
    if (this.cargando) {
      return;
    }

    this.cargando = true;
    this.mensajeError = '';
    try {
      const pacientes = await lastValueFrom(this.api.obtenerPacientes(this.sesion.obtenerIdNutricionista()));
      // La API no los ordena: aquí van por nombre
      this.pacientes = pacientes
        .map(paciente => ({
          id: paciente.id_paciente,
          nombre: nombreCompleto(paciente),
          rut: rutConPuntos(paciente.rut_paciente, paciente.dv),
          correo: paciente.correo ?? ''
        }))
        .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
      this.cargado = true;
      this.filtrar();
    } catch (error) {
      this.mensajeError = mensajeDeError(error, 'No se pudieron cargar los pacientes. Intenta nuevamente.');
    } finally {
      this.cargando = false;
    }
  }

  buscar(evento: Event) {
    this.busqueda = (evento.target as HTMLIonSearchbarElement).value ?? '';
    this.filtrar();
  }

  // navigateForward: la ficha se apila sobre la lista, y atrás vuelve a ella con la búsqueda intacta
  abrirFicha(paciente: FilaPaciente) {
    this.navController.navigateForward(['/ficha', paciente.id]);
  }

  porId(_indice: number, paciente: FilaPaciente): number {
    return paciente.id;
  }

  private filtrar() {
    this.filtrados = this.pacientes.filter(paciente => coincideConBusqueda(paciente.nombre, paciente.rut, this.busqueda));
  }

}
