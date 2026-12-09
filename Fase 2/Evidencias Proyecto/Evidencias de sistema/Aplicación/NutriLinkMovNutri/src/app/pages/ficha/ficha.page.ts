import { Component, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { NavController } from '@ionic/angular';
import { lastValueFrom } from 'rxjs';
import { ApiService, PacienteFicha } from 'src/app/services/api.service';
import { ReglasPorEdad, reglasPorEdad } from 'src/app/utils/edad';
import { mensajeDeError } from 'src/app/utils/errores';
import { iniciales, nombreCompleto, rutConPuntos } from 'src/app/utils/personas';

type DatoFicha = {
  titulo: string;
  valor: string;
  icono: string;
};

type SeccionFicha = {
  titulo: string;
  icono: string;
  ruta: string;
  disponible: boolean;
};

// Los textos de la web cuando falta el dato (basePerfil.html:139-143)
const SIN_TELEFONO = 'No especificado';
const SIN_DATO = 'No registrado';

// Cabecera y datos personales, y el acceso a cada sección de la ficha
@Component({
  selector: 'app-ficha',
  templateUrl: './ficha.page.html',
  styleUrls: ['./ficha.page.scss'],
  standalone: false
})
export class FichaPage implements OnInit {

  nombre: string = '';
  inicialesAvatar: string = '';
  datos: DatoFicha[] = [];
  reglas: ReglasPorEdad | null = null;
  cargando: boolean = false;
  mensajeError: string = '';

  secciones: SeccionFicha[] = [
    { titulo: 'Historial clínico', icono: 'document-text-outline', ruta: 'historial-clinico', disponible: true },
    { titulo: 'Antropometría', icono: 'body-outline', ruta: 'antropometria', disponible: true },
    { titulo: 'Requerimientos', icono: 'calculator-outline', ruta: 'requerimientos', disponible: true },
    { titulo: 'Registro de 24 horas', icono: 'restaurant-outline', ruta: 'registro-24-horas', disponible: true },
    { titulo: 'Tendencia de consumo', icono: 'nutrition-outline', ruta: 'tendencia-consumo', disponible: true },
    { titulo: 'Global Subjetiva', icono: 'clipboard-outline', ruta: 'global-subjetiva', disponible: true },
    { titulo: 'Indicaciones', icono: 'list-outline', ruta: 'indicaciones', disponible: true },
    { titulo: 'Exámenes', icono: 'folder-open-outline', ruta: 'examenes', disponible: true }
  ];

  private idPaciente: number = 0;

  constructor(
    private route: ActivatedRoute,
    private api: ApiService,
    private navController: NavController
  ) { }

  ngOnInit() {
    this.idPaciente = Number(this.route.snapshot.paramMap.get('id'));
    this.cargarPaciente();
  }

  async cargarPaciente() {
    if (this.cargando) {
      return;
    }

    this.cargando = true;
    this.mensajeError = '';
    try {
      const paciente = await lastValueFrom(this.api.obtenerPaciente(this.idPaciente));
      this.nombre = nombreCompleto(paciente);
      this.inicialesAvatar = iniciales(paciente);
      this.reglas = reglasPorEdad(paciente.fechanac);
      this.datos = this.armarDatos(paciente);
    } catch (error) {
      this.mensajeError = mensajeDeError(error, 'No se pudo cargar la ficha. Intenta nuevamente.');
    } finally {
      this.cargando = false;
    }
  }

  // La sección se apila sobre la ficha: atrás vuelve a ella
  abrirSeccion(seccion: SeccionFicha) {
    if (seccion.disponible) {
      this.navController.navigateForward(['/ficha', this.idPaciente, seccion.ruta]);
    }
  }

  private armarDatos(paciente: PacienteFicha): DatoFicha[] {
    return [
      { titulo: 'RUT', valor: rutConPuntos(paciente.rut_paciente, paciente.dv), icono: 'id-card-outline' },
      { titulo: 'Edad', valor: this.reglas?.edadTexto ?? SIN_DATO, icono: 'hourglass-outline' },
      { titulo: 'Género', valor: this.textoGenero(paciente.sexo), icono: 'male-female-outline' },
      { titulo: 'Teléfono', valor: paciente.telefono || SIN_TELEFONO, icono: 'call-outline' },
      { titulo: 'Correo', valor: paciente.correo || SIN_DATO, icono: 'mail-outline' }
    ];
  }

  // La web muestra «Femenino» para todo lo que no es M; aquí, sin dato, se dice
  private textoGenero(sexo: string | null): string {
    if (sexo === 'M') {
      return 'Masculino';
    }
    return sexo === 'F' ? 'Femenino' : SIN_DATO;
  }

}
