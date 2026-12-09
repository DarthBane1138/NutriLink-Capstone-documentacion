import { Component, Input, OnInit } from '@angular/core';
import { AlertController, ModalController } from '@ionic/angular';
import { lastValueFrom } from 'rxjs';
import { confirmarDescarte } from 'src/app/guards/cambios.guard';
import { MinutaService } from 'src/app/services/minuta.service';
import { SesionService } from 'src/app/services/sesion.service';
import { mensajeDeLaApi } from 'src/app/utils/errores';
import { fechaLarga } from 'src/app/utils/fechas';
import {
  DosisTexto, EjercicioTexto, FechaMinuta, GrupoTexto, TiempoTexto, dosisDeInsulina, textoDeLaMinuta, textoDelEjercicio
} from 'src/app/utils/minuta';

// La ventana «Minuta generada» de la web (minuta.js:170-204 y 398-542): el plan con las opciones de cada grupo, que se puede
// editar, y las indicaciones adicionales. Como en la web, lo editado no se guarda en la base: es para el PDF y el correo.
// La web abre todas las cajas a la vez; aquí las opciones se ven como texto y se edita un grupo a la vez, porque Pablo
// anota que la minuta se vuelve lenta en el teléfono.
@Component({
  selector: 'app-minuta-generada',
  templateUrl: './minuta-generada.component.html',
  styleUrls: ['./minuta-generada.component.scss'],
  standalone: false
})
export class MinutaGeneradaComponent implements OnInit {

  @Input() idPaciente: number = 0;
  @Input() nombre: string = '';
  // La minuta actual de la página: su fecha va en la ventana si es la que generó la base
  @Input() actual: FechaMinuta | null = null;
  // La ventana, que Ionic le pasa al componente
  @Input() modal?: HTMLIonModalElement;

  tiempos: TiempoTexto[] = [];
  fechaTexto: string = '';   // '15 de noviembre de 2026'
  indicaciones: string = '';
  // El grupo que se está editando: uno a la vez
  editando: GrupoTexto | null = null;
  cargando: boolean = false;
  cargada: boolean = false;
  mensajeError: string = '';

  // El esquema de insulina y la prescripción de ejercicio, que se cargan aparte: si fallan, la minuta se ve igual
  dosis: DosisTexto[] = [];
  ejercicio: EjercicioTexto | null = null;
  cargandoEspecialidades: boolean = false;
  errorEspecialidades: string = '';

  private cambios: boolean = false;

  constructor(
    private minuta: MinutaService,
    private sesion: SesionService,
    private modalController: ModalController,
    private alertController: AlertController
  ) { }

  ngOnInit() {
    // Pregunta antes de cerrar con cambios, también con el botón «Atrás» del teléfono. La web los descarta sin preguntar.
    if (this.modal) {
      this.modal.canDismiss = () => this.puedeCerrar();
    }
    this.cargar();
    this.cargarEspecialidades();
  }

  async cargar() {
    if (this.cargando) {
      return;
    }

    this.cargando = true;
    this.mensajeError = '';
    try {
      const generada = await lastValueFrom(this.minuta.generarMinuta(this.idPaciente));
      this.tiempos = textoDeLaMinuta(generada);
      // La web pone la fecha solo al exportar, y como la API no la envía, pone la de hoy
      const actual = this.actual;
      this.fechaTexto = actual && actual.id_minuta === generada.id_minuta ? fechaLarga(actual.fecha_minuta) : '';
      this.cargada = true;
    } catch (error) {
      this.mensajeError = mensajeDeLaApi(error, 'No se pudo generar la minuta. Intenta nuevamente.');
    } finally {
      this.cargando = false;
    }
  }

  // Como la web, se piden junto con la minuta. La web omite sin avisar la parte que no carga, y el paciente recibiría la minuta
  // sin su esquema: aquí la ventana lo dice, con «Reintentar». Sin esquema o sin prescripción, la parte no aparece.
  async cargarEspecialidades() {
    if (this.cargandoEspecialidades) {
      return;
    }

    this.cargandoEspecialidades = true;
    this.errorEspecialidades = '';
    const [insulina, ejercicio] = await Promise.allSettled([
      lastValueFrom(this.minuta.obtenerEsquemaInsulina(this.idPaciente)),
      lastValueFrom(this.minuta.obtenerPrescripcionEjercicio(this.idPaciente))
    ]);
    if (insulina.status === 'fulfilled') {
      this.dosis = dosisDeInsulina(insulina.value);
    }
    if (ejercicio.status === 'fulfilled') {
      this.ejercicio = ejercicio.value ? textoDelEjercicio(ejercicio.value) : null;
    }
    if (insulina.status === 'rejected' && ejercicio.status === 'rejected') {
      this.errorEspecialidades = 'No se pudieron cargar el esquema de insulina ni la prescripción de ejercicio.';
    } else if (insulina.status === 'rejected') {
      this.errorEspecialidades = 'No se pudo cargar el esquema de insulina.';
    } else if (ejercicio.status === 'rejected') {
      this.errorEspecialidades = 'No se pudo cargar la prescripción de ejercicio.';
    }
    this.cargandoEspecialidades = false;
  }

  // «Editar» muestra la caja del grupo, y «Listo» vuelve al texto. Abrir otro grupo cierra el anterior, con lo escrito.
  alternar(grupo: GrupoTexto) {
    this.editando = this.editando === grupo ? null : grupo;
  }

  marcarCambio() {
    this.cambios = true;
  }

  cerrar() {
    this.modalController.dismiss(null, 'cancel');
  }

  // Como cambiosGuard: sin sesión no pregunta, para que la app pueda volver al inicio de sesión
  private async puedeCerrar(): Promise<boolean> {
    if (!this.cambios || !this.sesion.haySesion()) {
      return true;
    }
    return confirmarDescarte(this.alertController);
  }

}
