import { Component, OnInit, ViewChild } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { AlertController, IonContent, NavController } from '@ionic/angular';
import { lastValueFrom } from 'rxjs';
import { ConCambios } from 'src/app/guards/cambios.guard';
import { ApiService } from 'src/app/services/api.service';
import { SesionService } from 'src/app/services/sesion.service';
import { TendenciaConsumoService } from 'src/app/services/tendencia-consumo.service';
import { reglasPorEdad } from 'src/app/utils/edad';
import { mensajeDeError, mensajeDeLaApi } from 'src/app/utils/errores';
import { nombreCompleto } from 'src/app/utils/personas';
import {
  AlimentoEncuesta, DIETAS, Dieta, FilaHistorial, MULTIVITAMINICO, OTRAS_DIETAS, OpcionFrecuencia, PasoEncuesta, Respuestas,
  ResultadoEncuesta, SUPLEMENTOS, avanceEncuesta, cuerpoEncuesta, faltantesDelGrupo, filasHistorial, gruposEnOrden, nombreDeGrupo,
  opcionesDeFrecuencia, respuestasQueAplican, textoFaltantes
} from 'src/app/utils/tendencia-consumo';

// La Encuesta de Tendencia de Consumo de la web, en una página de la ficha y paso a paso, como allá:
// el tipo de alimentación, un paso por grupo de alimentos y la suplementación. El puntaje lo calcula la API al guardar.
@Component({
  selector: 'app-tendencia-consumo',
  templateUrl: './tendencia-consumo.page.html',
  styleUrls: ['./tendencia-consumo.page.scss'],
  standalone: false
})
export class TendenciaConsumoPage implements OnInit, ConCambios {

  // Para volver arriba en cada paso, como la web
  @ViewChild(IonContent) private contenido?: IonContent;

  idPaciente: number = 0;
  nombre: string = '';
  edadTexto: string = '';
  cargando: boolean = false;
  cargado: boolean = false;
  mensajeError: string = '';
  // El texto de la «i» de la web, en una ventana
  infoAbierta: boolean = false;

  // Las opciones de la web
  readonly dietas = DIETAS;
  readonly otrasDietas = OTRAS_DIETAS;
  readonly multivitaminicos = MULTIVITAMINICO;
  readonly suplementos = SUPLEMENTOS;

  paso: PasoEncuesta = 'dieta';
  dieta: Dieta | null = null;
  otras: string[] = [];
  multivitaminico: number | null = null;
  suplementosElegidos: string[] = [];
  // La escala de la base, los grupos de la dieta cargada y los alimentos del grupo que se responde
  frecuencias: OpcionFrecuencia[] = [];
  grupos: string[] = [];
  indiceGrupo: number = 0;
  alimentosDelGrupo: AlimentoEncuesta[] = [];
  respuestas: Respuestas = {};
  guardando: boolean = false;
  // Lo que respondió la API al guardar
  resultado: ResultadoEncuesta | null = null;
  // «Historial de encuestas», al final de la página
  historial: FilaHistorial[] = [];
  historialListo: boolean = false;
  cargandoHistorial: boolean = false;
  errorHistorial: string = '';

  private alimentos: AlimentoEncuesta[] = [];
  // Si se pide el historial otra vez antes de que llegue el anterior, vale solo la última respuesta
  private pedidoHistorial: number = 0;
  // Como la web: si se vuelve al primer paso y la dieta es la misma, las preguntas no se piden otra vez
  private dietaCargada: Dieta | null = null;
  private cambios: boolean = false;

  constructor(
    private route: ActivatedRoute,
    private api: ApiService,
    private encuesta: TendenciaConsumoService,
    private sesion: SesionService,
    private navController: NavController,
    private alertController: AlertController
  ) { }

  ngOnInit() {
    this.idPaciente = Number(this.route.snapshot.paramMap.get('id'));
    this.cargar();
  }

  // El % de la barra
  get avance(): number {
    return avanceEncuesta(this.paso, this.indiceGrupo, this.grupos.length);
  }

  get tituloGrupo(): string {
    const grupo = this.grupos[this.indiceGrupo];
    return grupo ? nombreDeGrupo(grupo) : '';
  }

  // Como la web, «Continuar» espera a que todo el grupo tenga respuesta. Aquí, además, dice cuántos faltan.
  get faltan(): number {
    return faltantesDelGrupo(this.alimentosDelGrupo, this.respuestas);
  }

  get textoFaltan(): string {
    return textoFaltantes(this.faltan);
  }

  // El texto de la web en el último paso
  get b12Importante(): boolean {
    return this.dieta === 'vegano' || this.dieta === 'vegetariano';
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

    // Aparte, para que la encuesta se pueda responder aunque el historial no cargue
    if (this.cargado) {
      this.cargarHistorial();
    }
  }

  async cargarHistorial() {
    const pedido = ++this.pedidoHistorial;
    this.cargandoHistorial = true;
    this.errorHistorial = '';
    try {
      const sesiones = await lastValueFrom(this.encuesta.obtenerHistorial(this.idPaciente));
      if (pedido === this.pedidoHistorial) {
        this.historial = filasHistorial(sesiones);
        this.historialListo = true;
      }
    } catch (error) {
      if (pedido === this.pedidoHistorial) {
        // El texto de la web
        this.errorHistorial = mensajeDeError(error, 'No se pudo cargar el historial.');
      }
    } finally {
      if (pedido === this.pedidoHistorial) {
        this.cargandoHistorial = false;
      }
    }
  }

  elegirDieta(dieta: Dieta) {
    this.dieta = dieta;
    this.cambios = true;
  }

  alternarOtraDieta(valor: string, marcada: boolean) {
    this.otras = alternar(this.otras, valor, marcada);
    this.cambios = true;
  }

  // Trae las preguntas de la dieta. Como la web, si la dieta cambió, se descartan las respuestas que ya no aplican.
  async continuarDesdeDieta() {
    const dieta = this.dieta;
    if (!dieta || this.paso !== 'dieta') {
      return;
    }
    if (this.dietaCargada === dieta) {
      this.irAGrupo(0);
      return;
    }

    this.paso = 'cargando';
    try {
      const preguntas = await lastValueFrom(this.encuesta.obtenerPreguntas(dieta));
      this.alimentos = preguntas.alimentos;
      this.frecuencias = opcionesDeFrecuencia(preguntas.frecuencias);
      this.grupos = gruposEnOrden(preguntas.alimentos);
      this.dietaCargada = dieta;
      this.respuestas = respuestasQueAplican(this.respuestas, preguntas.alimentos);
      this.irAGrupo(0);
    } catch (error) {
      this.paso = 'dieta';
      // Si la sesión venció, la app ya volvió al inicio de sesión
      if (this.sesion.haySesion()) {
        await this.mostrarAlerta('Error', mensajeDeLaApi(error, 'No se pudieron cargar las preguntas.'));
      }
    }
  }

  // El índice de la frecuencia elegida para el alimento
  responder(alimento: AlimentoEncuesta, indice: number) {
    this.respuestas[alimento.id_alimento] = indice;
    this.cambios = true;
  }

  // Como la web: «Atrás» conserva lo respondido
  atrasDesdeGrupo() {
    if (this.indiceGrupo > 0) {
      this.irAGrupo(this.indiceGrupo - 1);
      return;
    }
    this.paso = 'dieta';
    this.subir();
  }

  continuarDesdeGrupo() {
    if (this.faltan > 0) {
      return;
    }
    if (this.indiceGrupo < this.grupos.length - 1) {
      this.irAGrupo(this.indiceGrupo + 1);
      return;
    }
    this.paso = 'suplementos';
    this.subir();
  }

  atrasDesdeSuplementos() {
    if (this.grupos.length > 0) {
      this.irAGrupo(this.grupos.length - 1);
      return;
    }
    this.paso = 'dieta';
    this.subir();
  }

  elegirMultivitaminico(valor: number) {
    this.multivitaminico = valor;
    this.cambios = true;
  }

  alternarSuplemento(valor: string, marcado: boolean) {
    this.suplementosElegidos = alternar(this.suplementosElegidos, valor, marcado);
    this.cambios = true;
  }

  // Como la web, el multivitamínico es obligatorio. La API guarda y responde el puntaje, la categoría y las alertas.
  async guardar() {
    const dieta = this.dieta;
    const multivitaminico = this.multivitaminico;
    if (this.guardando || !dieta || multivitaminico === null) {
      return;
    }

    this.guardando = true;
    try {
      const cuerpo = cuerpoEncuesta(this.idPaciente, dieta, this.otras, multivitaminico, this.suplementosElegidos, this.alimentos, this.respuestas);
      this.resultado = await lastValueFrom(this.encuesta.guardar(cuerpo));
      this.paso = 'resultado';
      // Ya está en la base: salir no pierde nada
      this.cambios = false;
      this.subir();
      // Como la web: la encuesta nueva aparece en el historial
      this.cargarHistorial();
    } catch (error) {
      if (this.sesion.haySesion()) {
        await this.mostrarAlerta('Error', mensajeDeLaApi(error, 'No se pudo guardar la encuesta.'));
      }
    } finally {
      this.guardando = false;
    }
  }

  // El botón de la web, «Volver a ficha clínica»
  volverAFicha() {
    this.navController.navigateBack(['/ficha', this.idPaciente]);
  }

  private irAGrupo(indice: number) {
    // Sin alimentos para esa dieta, se pasa a la suplementación
    if (this.grupos.length === 0) {
      this.paso = 'suplementos';
    } else {
      const grupo = this.grupos[indice];
      this.indiceGrupo = indice;
      this.alimentosDelGrupo = this.alimentos.filter(alimento => alimento.grupo === grupo);
      this.paso = 'grupo';
    }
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

// La lista con el valor marcado o sin él, sin repetirlo
function alternar(lista: string[], valor: string, marcado: boolean): string[] {
  const sin = lista.filter(otro => otro !== valor);
  return marcado ? [...sin, valor] : sin;
}
