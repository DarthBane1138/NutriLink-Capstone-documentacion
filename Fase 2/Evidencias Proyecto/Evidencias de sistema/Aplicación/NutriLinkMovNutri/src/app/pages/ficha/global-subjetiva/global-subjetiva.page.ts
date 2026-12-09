import { Component, OnInit, ViewChild } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { AlertController, IonContent } from '@ionic/angular';
import { lastValueFrom } from 'rxjs';
import { ConCambios, confirmarDescarte } from 'src/app/guards/cambios.guard';
import { ApiService } from 'src/app/services/api.service';
import { GlobalSubjetivaService } from 'src/app/services/global-subjetiva.service';
import { SesionService } from 'src/app/services/sesion.service';
import { reglasPorEdad } from 'src/app/utils/edad';
import { mensajeDeError, mensajeDeLaApi } from 'src/app/utils/errores';
import {
  EncuestaEgs, OpcionEncuesta, OpcionTipo, RespuestasEgs, TIPOS_EGS, TipoEgs, fechaDeEncuesta, nombreDeTipo, opcionesDeEncuestas,
  respuestasParaGuardar, textoResultado
} from 'src/app/utils/global-subjetiva';
import { nombreCompleto } from 'src/app/utils/personas';

// El valor de «Nueva encuesta» en «Ver encuesta»; las demás opciones son el id de cada encuesta guardada
const NUEVA_ENCUESTA = 'nueva';

// La Encuesta Global Subjetiva de la web, en una página de la ficha: se elige el tipo y se llena su ficha.
// La base valida las respuestas y calcula el resultado al guardar. Después, la encuesta se ve en solo lectura, como en la web.
// Las anteriores se abren en solo lectura desde «Ver encuesta», como en Historial clínico y el Registro de 24 horas.
@Component({
  selector: 'app-global-subjetiva',
  templateUrl: './global-subjetiva.page.html',
  styleUrls: ['./global-subjetiva.page.scss'],
  standalone: false
})
export class GlobalSubjetivaPage implements OnInit, ConCambios {

  // Para volver arriba al cambiar de ficha
  @ViewChild(IonContent) private contenido?: IonContent;

  idPaciente: number = 0;
  nombre: string = '';
  edadTexto: string = '';
  cargando: boolean = false;
  cargado: boolean = false;
  mensajeError: string = '';
  // El texto de la «i» de la web, en una ventana
  infoAbierta: boolean = false;

  readonly tipos = TIPOS_EGS;
  // El tipo de la ficha que se ve; null mientras se elige
  tipo: TipoEgs | null = null;
  // Las respuestas de la encuesta nueva
  respuestas: RespuestasEgs = {};
  // La encuesta guardada que se ve en solo lectura; null en la nueva
  guardada: EncuestaEgs | null = null;
  fechaGuardada: string = '';
  resultadoGuardada: string = '';
  guardando: boolean = false;
  // Las encuestas del paciente, para «Ver encuesta», y la que se ve
  anteriores: OpcionEncuesta[] = [];
  seleccion: number | string = NUEVA_ENCUESTA;
  errorHistorial: string = '';
  readonly nuevaEncuestaValor = NUEVA_ENCUESTA;

  private encuestas: EncuestaEgs[] = [];
  // Si se guarda una encuesta antes de que llegue el historial, el historial que llega ya no vale: no la tiene
  private pedidoHistorial: number = 0;
  private cambios: boolean = false;

  constructor(
    private route: ActivatedRoute,
    private api: ApiService,
    private encuesta: GlobalSubjetivaService,
    private sesion: SesionService,
    private alertController: AlertController
  ) { }

  ngOnInit() {
    this.idPaciente = Number(this.route.snapshot.paramMap.get('id'));
    this.cargar();
  }

  get soloLectura(): boolean {
    return this.guardada !== null;
  }

  // La ficha muestra la encuesta guardada o la nueva
  get respuestasVistas(): RespuestasEgs {
    return this.guardada ? this.guardada.respuestas : this.respuestas;
  }

  get tituloTipo(): string {
    return this.tipo ? nombreDeTipo(this.tipo) : '';
  }

  hayCambios(): boolean {
    return this.cambios;
  }

  async cargar() {
    if (this.cargando) {
      return;
    }

    this.cargando = true;
    this.mensajeError = '';
    try {
      const paciente = await lastValueFrom(this.api.obtenerPaciente(this.idPaciente));
      this.nombre = nombreCompleto(paciente);
      this.edadTexto = reglasPorEdad(paciente.fechanac)?.edadTexto ?? '';
      this.cargado = true;
    } catch (error) {
      this.mensajeError = mensajeDeError(error, 'No se pudo cargar la encuesta. Intenta nuevamente.');
    } finally {
      this.cargando = false;
    }

    // Aparte, para que una encuesta nueva se pueda llenar aunque el historial no cargue
    if (this.cargado) {
      this.cargarHistorial();
    }
  }

  async cargarHistorial() {
    const pedido = ++this.pedidoHistorial;
    this.errorHistorial = '';
    try {
      const encuestas = await lastValueFrom(this.encuesta.obtenerHistorial(this.idPaciente));
      if (pedido === this.pedidoHistorial) {
        this.guardarHistorial(encuestas);
      }
    } catch (error) {
      if (pedido === this.pedidoHistorial) {
        // El texto de la web
        this.errorHistorial = mensajeDeError(error, 'No se pudo cargar el historial.');
      }
    }
  }

  // Como Historial clínico: una encuesta anterior se ve en solo lectura, y «Nueva encuesta» vuelve a los tres tipos.
  // La web descarta lo escrito sin avisar; aquí pregunta.
  async verEncuesta(valor: number | string) {
    const previa = this.seleccion;
    this.seleccion = valor;
    if (valor === previa) {
      return;
    }
    if (this.cambios && !(await confirmarDescarte(this.alertController))) {
      this.seleccion = previa;
      return;
    }

    const elegida = this.encuestas.find(encuesta => encuesta.id_encuesta === valor);
    if (elegida) {
      this.mostrarGuardada(elegida);
      this.respuestas = {};
      this.cambios = false;
      this.subir();
    } else {
      this.volverALosTipos();
    }
  }

  elegirTipo(opcion: OpcionTipo) {
    this.tipo = opcion.valor;
    this.respuestas = {};
    this.guardada = null;
    this.cambios = false;
    this.subir();
  }

  // Como la web, vuelve a los tres tipos. Aquí pregunta antes de perder lo escrito.
  async elegirOtroTipo() {
    if (this.cambios && !(await confirmarDescarte(this.alertController))) {
      return;
    }
    this.volverALosTipos();
  }

  // Desde una encuesta guardada: en la web, «Elegir otro tipo»
  nuevaEncuesta() {
    this.volverALosTipos();
  }

  marcarCambio() {
    this.cambios = true;
  }

  // La base valida y avisa de una cosa a la vez, como en la web. Si guarda, la encuesta queda en solo lectura.
  async guardar() {
    const tipo = this.tipo;
    if (this.guardando || !tipo || this.soloLectura) {
      return;
    }

    this.guardando = true;
    try {
      const guardada = await lastValueFrom(this.encuesta.guardar(this.idPaciente, tipo, respuestasParaGuardar(tipo, this.respuestas)));
      // La más reciente va primera, como la entrega la API, y «Ver encuesta» queda en ella
      this.pedidoHistorial++;
      this.guardarHistorial([guardada, ...this.encuestas.filter(encuesta => encuesta.id_encuesta !== guardada.id_encuesta)]);
      this.mostrarGuardada(guardada);
      this.seleccion = guardada.id_encuesta;
      this.respuestas = {};
      // Ya está en la base: salir no pierde nada
      this.cambios = false;
      this.subir();
    } catch (error) {
      // Si la sesión venció, la app ya volvió al inicio de sesión
      if (this.sesion.haySesion()) {
        await this.mostrarAlerta('No se pudo guardar', mensajeDeLaApi(error, 'No se pudo guardar.'));
      }
    } finally {
      this.guardando = false;
    }
  }

  private mostrarGuardada(encuesta: EncuestaEgs) {
    const tipo = TIPOS_EGS.find(opcion => opcion.valor === encuesta.tipo)?.valor ?? null;
    this.guardada = { ...encuesta, respuestas: encuesta.respuestas ?? {} };
    this.tipo = tipo;
    this.fechaGuardada = fechaDeEncuesta(encuesta);
    this.resultadoGuardada = textoResultado(encuesta);
  }

  private guardarHistorial(encuestas: EncuestaEgs[]) {
    this.encuestas = encuestas;
    this.anteriores = opcionesDeEncuestas(encuestas);
  }

  private volverALosTipos() {
    this.seleccion = NUEVA_ENCUESTA;
    this.tipo = null;
    this.respuestas = {};
    this.guardada = null;
    this.cambios = false;
    this.subir();
  }

  private subir() {
    this.contenido?.scrollToTop();
  }

  private async mostrarAlerta(titulo: string, mensaje: string) {
    const alerta = await this.alertController.create({
      header: titulo,
      message: mensaje,
      buttons: ['Aceptar']
    });
    await alerta.present();
    await alerta.onDidDismiss();
  }

}
