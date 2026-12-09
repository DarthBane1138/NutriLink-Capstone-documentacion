import { Component, Input, OnInit } from '@angular/core';
import { AlertController, ModalController, Platform, ToastController } from '@ionic/angular';
import { lastValueFrom } from 'rxjs';
import { Alimento, AlimentoRechazado, HistorialService } from 'src/app/services/historial.service';
import { SesionService } from 'src/app/services/sesion.service';
import { mensajeDeError, mensajeDeLaApi } from 'src/app/utils/errores';
import { MOTIVOS_RECHAZO, etiquetaMotivo } from 'src/app/utils/historial';
import { normalizar } from 'src/app/utils/personas';

// El nombre sin tildes ni mayúsculas, calculado una vez: la lista puede tener miles de alimentos
type AlimentoBuscable = Alimento & { clave: string };

const MAXIMO_RESULTADOS = 50;

// El modal para registrar un alimento rechazado. La web usa un select con todos los alimentos; aquí, un buscador.
@Component({
  selector: 'app-registrar-rechazo',
  templateUrl: './registrar-rechazo.component.html',
  styleUrls: ['./registrar-rechazo.component.scss'],
  standalone: false
})
export class RegistrarRechazoComponent implements OnInit {

  @Input() idPaciente: number = 0;
  // Para avisar si el alimento elegido ya está en la lista
  @Input() rechazos: AlimentoRechazado[] = [];

  resultados: AlimentoBuscable[] = [];
  coincidencias: number = 0;
  busqueda: string = '';
  elegido: AlimentoBuscable | null = null;
  motivo: string = 'rechazo';
  cargando: boolean = false;
  guardando: boolean = false;
  mensajeError: string = '';

  readonly motivos = MOTIVOS_RECHAZO;
  readonly maximo = MAXIMO_RESULTADOS;

  private alimentos: AlimentoBuscable[] = [];

  constructor(
    private historial: HistorialService,
    private sesion: SesionService,
    private modalController: ModalController,
    private alertController: AlertController,
    private toastController: ToastController,
    private platform: Platform
  ) { }

  ngOnInit() {
    this.cargarAlimentos();
  }

  // Si el alimento elegido ya está rechazado, su motivo actual: al registrar, la API lo reemplaza por el elegido
  get motivoActual(): string {
    const elegido = this.elegido;
    const rechazo = elegido ? this.rechazos.find(item => normalizar(item.nombre_alimento) === elegido.clave) : undefined;
    return rechazo ? etiquetaMotivo(rechazo.motivo_rechazo) : '';
  }

  async cargarAlimentos() {
    this.cargando = true;
    this.mensajeError = '';
    try {
      const alimentos = await lastValueFrom(this.historial.obtenerAlimentos(this.sesion.obtenerIdNutricionista()));
      this.alimentos = alimentos
        .map(alimento => ({ ...alimento, clave: normalizar(alimento.nombre_alimento) }))
        .sort((a, b) => a.nombre_alimento.localeCompare(b.nombre_alimento, 'es'));
      this.filtrar();
    } catch (error) {
      this.mensajeError = mensajeDeError(error, 'No se pudieron cargar los alimentos. Intenta nuevamente.');
    } finally {
      this.cargando = false;
    }
  }

  buscar(evento: Event) {
    this.busqueda = (evento.target as HTMLIonSearchbarElement).value ?? '';
    this.filtrar();
  }

  elegir(alimento: AlimentoBuscable) {
    this.elegido = alimento;
  }

  porId(_indice: number, alimento: AlimentoBuscable): number {
    return alimento.id_alimento;
  }

  cerrar() {
    this.modalController.dismiss(null, 'cancel');
  }

  async registrar() {
    if (!this.elegido || this.guardando) {
      return;
    }
    if (!(await this.confirmar())) {
      return;
    }

    this.guardando = true;
    // Mientras guarda, atrás no hace nada, como la X: si cerrara el modal, el guardado seguiría,
    // pero la lista no se actualizaría y saldría un error. 101 gana al cierre de los modales de Ionic (100).
    const bloqueoAtras = this.platform.backButton.subscribeWithPriority(101, () => { });
    try {
      const respuesta = await lastValueFrom(this.historial.guardarRechazo({
        pacienteId: this.idPaciente,
        alimentoId: this.elegido.id_alimento,
        motivoRechazo: this.motivo
      }));
      await this.mostrarToast('Registrado', respuesta.mensaje ?? 'El alimento rechazado se guardó.');
      await this.modalController.dismiss({ guardado: true }, 'confirm');
    } catch (error) {
      // Si la sesión venció, la app ya volvió al inicio de sesión
      if (this.sesion.haySesion()) {
        await this.mostrarAlerta('Error', mensajeDeLaApi(error, 'Error al guardar el alimento rechazado'));
      }
    } finally {
      bloqueoAtras.unsubscribe();
      this.guardando = false;
    }
  }

  // Cada palabra buscada, en cualquier parte del nombre. Sin búsqueda no muestra nada: serían miles de filas.
  private filtrar() {
    const palabras = normalizar(this.busqueda).split(/\s+/).filter(palabra => !!palabra);
    const coincidentes = palabras.length === 0
      ? []
      : this.alimentos.filter(alimento => palabras.every(palabra => alimento.clave.includes(palabra)));
    this.coincidencias = coincidentes.length;
    this.resultados = coincidentes.slice(0, MAXIMO_RESULTADOS);
  }

  // Los textos de la web
  private async confirmar(): Promise<boolean> {
    const alerta = await this.alertController.create({
      header: '¿Confirmar registro?',
      message: 'Se guardará el alimento rechazado.',
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        { text: 'Sí, registrar', role: 'confirm' }
      ]
    });
    await alerta.present();
    const { role } = await alerta.onDidDismiss();
    return role === 'confirm';
  }

  private async mostrarAlerta(titulo: string, mensaje: string) {
    const alerta = await this.alertController.create({
      header: titulo,
      message: mensaje,
      buttons: ['Aceptar']
    });
    await alerta.present();
  }

  private async mostrarToast(titulo: string, mensaje: string) {
    const toast = await this.toastController.create({
      header: titulo,
      message: mensaje,
      duration: 3000,
      position: 'top'
    });
    await toast.present();
  }

}
