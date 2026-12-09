import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { AlertController, LoadingController, ModalController, Platform, RefresherCustomEvent, ToastController } from '@ionic/angular';
import { lastValueFrom } from 'rxjs';
import { ApiService } from 'src/app/services/api.service';
import { ExamenesService } from 'src/app/services/examenes.service';
import { SesionService } from 'src/app/services/sesion.service';
import {
  CitaExamen, EXAMENES_POR_PAGINA, Examen, FilaExamen, filaExamen, mensajeDelExamen, ordenarExamenes, tituloDelError
} from 'src/app/utils/examenes';
import { nombreCompleto } from 'src/app/utils/personas';
import { SubirExamenComponent } from './subir-examen/subir-examen.component';

// Los exámenes del paciente, como en la web: la lista, el visor, la subida y la eliminación.
// La lectura del examen y su resumen (M7 a M11) están en el backlog: la app no los muestra.
@Component({
  selector: 'app-examenes',
  templateUrl: './examenes.page.html',
  styleUrls: ['./examenes.page.scss'],
  standalone: false
})
export class ExamenesPage implements OnInit {

  idPaciente: number = 0;
  nombre: string = '';
  // Solo al entrar desde una cita de hoy: lo que se suba queda vinculado a esa atención. Desde la ficha, null.
  cita: CitaExamen | null = null;
  filas: FilaExamen[] = [];
  hayMas: boolean = false;
  cargando: boolean = false;
  cargado: boolean = false;
  cargandoMas: boolean = false;
  mensajeError: string = '';

  // El visor. Se queda con la fila hasta que termina de cerrarse, para que no se vacíe durante la animación.
  // La URL firmada de la imagen dura 5 minutos: se borra al cerrar.
  mostrarVisor: boolean = false;
  visor: FilaExamen | null = null;
  urlImagen: string = '';
  abriendo: boolean = false;
  errorVisor: string = '';

  private examenes: Examen[] = [];
  // Si se abre otro examen antes de que llegue la URL del anterior, la respuesta vieja se descarta
  private consultaVisor: number = 0;

  constructor(
    private route: ActivatedRoute,
    private api: ApiService,
    private examenesService: ExamenesService,
    private sesion: SesionService,
    private alertController: AlertController,
    private loadingController: LoadingController,
    private modalController: ModalController,
    private toastController: ToastController,
    private platform: Platform
  ) { }

  ngOnInit() {
    this.idPaciente = Number(this.route.snapshot.paramMap.get('id'));
    // Como la web: la cita llega en la dirección, y el nutricionista es el de la sesión
    const fechaHora = this.route.snapshot.queryParamMap.get('cita');
    if (fechaHora && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:00$/.test(fechaHora)) {
      this.cita = { idNutricionista: this.sesion.obtenerIdNutricionista(), fechaHora };
    }
    this.cargar();
  }

  // Desde cero: al entrar, al deslizar hacia abajo y con «Reintentar»
  async cargar() {
    if (this.cargando) {
      return;
    }

    this.cargando = true;
    this.mensajeError = '';
    try {
      const [paciente, examenes] = await Promise.all([
        lastValueFrom(this.api.obtenerPaciente(this.idPaciente)),
        lastValueFrom(this.examenesService.listar(this.idPaciente, 0))
      ]);
      this.nombre = nombreCompleto(paciente);
      this.mostrar(examenes, examenes.length);
      this.cargado = true;
    } catch (error) {
      // Un 403 trae el motivo de la API, por ejemplo «El paciente no está vinculado a este nutricionista.»
      this.mensajeError = mensajeDelExamen(error, 'No se pudieron cargar los exámenes. Intenta nuevamente.');
    } finally {
      this.cargando = false;
    }
  }

  async refrescar(evento: Event) {
    await this.cargar();
    (evento as RefresherCustomEvent).target.complete();
  }

  // Como la web: el siguiente lote empieza donde terminó el anterior
  async verMas() {
    if (this.cargandoMas) {
      return;
    }

    this.cargandoMas = true;
    try {
      const lote = await lastValueFrom(this.examenesService.listar(this.idPaciente, this.examenes.length));
      this.mostrar([...this.examenes, ...lote], lote.length);
    } catch (error) {
      if (this.sesion.haySesion()) {
        await this.mostrarAlerta('Error', mensajeDelExamen(error, 'No se pudieron cargar más exámenes.'));
      }
    } finally {
      this.cargandoMas = false;
    }
  }

  porUuid(_indice: number, fila: FilaExamen): string {
    return fila.examen.uuid_examen;
  }

  // Como la web: un examen sin archivo confirmado no se abre
  async abrirVisor(fila: FilaExamen) {
    if (fila.problema) {
      return;
    }
    const consulta = ++this.consultaVisor;
    this.visor = fila;
    this.urlImagen = '';
    this.errorVisor = '';
    this.mostrarVisor = true;

    // La imagen se ve dentro; el PDF se abre con su botón, para no pedir la URL sin usarla
    if (fila.esImagen) {
      this.abriendo = true;
      try {
        const descarga = await lastValueFrom(this.examenesService.solicitarDescarga(this.idPaciente, fila.examen.uuid_examen));
        if (consulta === this.consultaVisor) {
          this.urlImagen = descarga.url;
        }
      } catch (error) {
        if (consulta === this.consultaVisor) {
          this.errorVisor = mensajeDelExamen(error, 'No se pudo abrir el examen.');
        }
      } finally {
        if (consulta === this.consultaVisor) {
          this.abriendo = false;
        }
      }
    }
  }

  // El WebView de Android no muestra PDF: se abre en el navegador del teléfono, que también deja descargarlo.
  // La URL se pide al momento, porque dura 5 minutos.
  async abrirAparte() {
    const fila = this.visor;
    if (!fila || this.abriendo) {
      return;
    }

    this.abriendo = true;
    this.errorVisor = '';
    try {
      const descarga = await lastValueFrom(this.examenesService.solicitarDescarga(this.idPaciente, fila.examen.uuid_examen));
      if (this.visor === fila) {
        window.open(descarga.url, '_blank');
      }
    } catch (error) {
      if (this.visor === fila) {
        this.errorVisor = mensajeDelExamen(error, 'No se pudo abrir el examen.');
      }
    } finally {
      this.abriendo = false;
    }
  }

  cerrarVisor() {
    this.mostrarVisor = false;
  }

  // Al terminar de cerrarse, también con el botón atrás, se descarta la URL y se ignoran las respuestas pendientes
  alCerrarVisor() {
    this.consultaVisor++;
    this.mostrarVisor = false;
    this.visor = null;
    this.urlImagen = '';
    this.errorVisor = '';
    this.abriendo = false;
  }

  // Al cerrarse la ventana, la lista se recarga si quedó algo registrado: subido o pendiente
  async abrirSubida() {
    const modal = await this.modalController.create({
      component: SubirExamenComponent,
      componentProps: { idPaciente: this.idPaciente, cita: this.cita }
    });
    await modal.present();
    const { data } = await modal.onDidDismiss();
    if (data?.recargar) {
      await this.cargar();
    }
  }

  // Como la web: para una subida que no alcanzó a confirmarse, por ejemplo porque se cortó la conexión
  async reintentar(fila: FilaExamen, evento: Event) {
    evento.stopPropagation();
    try {
      await this.conCarga('Confirmando el examen...', () =>
        lastValueFrom(this.examenesService.confirmarSubida(this.idPaciente, fila.examen.uuid_examen)));
      await this.mostrarToast('El examen quedó disponible.');
    } catch (error) {
      if (this.sesion.haySesion()) {
        const status = error instanceof HttpErrorResponse ? error.status : 0;
        // Los textos de la web. 409: el archivo nunca llegó, así que reintentar no va a servir.
        if (status === 409) {
          await this.mostrarAlerta('El archivo no llegó',
            'El archivo no está en el almacenamiento, así que este registro no se puede recuperar. Elimínalo y vuelve a subir el examen.');
        } else if (status === 422) {
          await this.mostrarAlerta('Archivo rechazado',
            `${mensajeDelExamen(error, 'El archivo no se aceptó.')} Elimina este registro y sube el archivo de nuevo.`);
        } else {
          await this.mostrarAlerta(tituloDelError(error), mensajeDelExamen(error, 'No se pudo confirmar el examen.'));
        }
      }
    }
    await this.cargar();
  }

  // Solo quien lo subió puede eliminarlo: si lo subió otro nutricionista, la API responde 403 con su motivo
  async eliminar(fila: FilaExamen, evento?: Event) {
    evento?.stopPropagation();
    if (!(await this.confirmarEliminacion(fila))) {
      return;
    }
    try {
      await this.conCarga('Eliminando...', () =>
        lastValueFrom(this.examenesService.eliminar(this.idPaciente, fila.examen.uuid_examen)));
      if (this.visor?.examen.uuid_examen === fila.examen.uuid_examen) {
        this.cerrarVisor();
      }
      await this.mostrarToast('El examen se eliminó.');
    } catch (error) {
      if (this.sesion.haySesion()) {
        await this.mostrarAlerta(tituloDelError(error), mensajeDelExamen(error, 'No se pudo eliminar el examen.'));
      }
    }
    await this.cargar();
  }

  // Mientras dura la tarea, atrás no hace nada: el aviso de carga no lo atiende y la página se cerraría por debajo.
  // 101 gana al cierre de las ventanas de Ionic (100).
  private async conCarga<T>(mensaje: string, tarea: () => Promise<T>): Promise<T> {
    const bloqueoAtras = this.platform.backButton.subscribeWithPriority(101, () => { });
    const carga = await this.loadingController.create({ message: mensaje });
    await carga.present();
    try {
      return await tarea();
    } finally {
      await carga.dismiss();
      bloqueoAtras.unsubscribe();
    }
  }

  // Los textos de la web
  private async confirmarEliminacion(fila: FilaExamen): Promise<boolean> {
    const alerta = await this.alertController.create({
      header: '¿Eliminar el examen?',
      message: `Se eliminará "${fila.nombre}".`,
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        { text: 'Sí, eliminar', role: 'confirm' }
      ]
    });
    await alerta.present();
    const { role } = await alerta.onDidDismiss();
    return role === 'confirm';
  }

  // El título de la web
  private async mostrarToast(mensaje: string) {
    const toast = await this.toastController.create({
      header: '¡Listo!',
      message: mensaje,
      duration: 3000,
      position: 'top'
    });
    await toast.present();
  }

  private mostrar(examenes: Examen[], ultimoLote: number) {
    this.examenes = ordenarExamenes(examenes);
    this.filas = this.examenes.map(filaExamen);
    this.hayMas = ultimoLote === EXAMENES_POR_PAGINA;
  }

  private async mostrarAlerta(titulo: string, mensaje: string) {
    const alerta = await this.alertController.create({
      header: titulo,
      message: mensaje,
      buttons: ['Aceptar']
    });
    await alerta.present();
  }

}
