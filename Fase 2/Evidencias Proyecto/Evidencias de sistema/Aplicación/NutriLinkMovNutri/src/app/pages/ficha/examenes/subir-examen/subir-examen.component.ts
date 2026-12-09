import { HttpErrorResponse } from '@angular/common/http';
import { Component, ElementRef, Input, OnInit, ViewChild } from '@angular/core';
import { AlertController, LoadingController, ModalController, Platform, ToastController } from '@ionic/angular';
import { lastValueFrom } from 'rxjs';
import { CapturaService, ErrorCaptura } from 'src/app/services/captura.service';
import { ExamenesService, TipoExamen } from 'src/app/services/examenes.service';
import { SesionService } from 'src/app/services/sesion.service';
import {
  CitaExamen, ErrorAlmacenamiento, LARGO_NOMBRE_EXAMEN, TAMANO_MAXIMO_BYTES, TIPOS_PERMITIDOS,
  armarSolicitudSubida, formatearTamano, mensajeDelExamen, subirAlAlmacenamiento, textoAtencion, tituloDelError, validarArchivo
} from 'src/app/utils/examenes';
import { fechaLocal } from 'src/app/utils/fechas';

type Etapa = 'solicitar' | 'subir' | 'confirmar';

// La ventana para subir un examen, con la subida en tres pasos de la web: pedir la URL a la API,
// subir el archivo directo al almacenamiento y confirmar. El archivo nunca pasa por la API.
// Al cerrarse devuelve { recargar: true } si quedó algo registrado, subido o pendiente.
@Component({
  selector: 'app-subir-examen',
  templateUrl: './subir-examen.component.html',
  styleUrls: ['./subir-examen.component.scss'],
  standalone: false
})
export class SubirExamenComponent implements OnInit {

  @Input() idPaciente: number = 0;
  // Solo si se entró desde una cita de hoy: el examen queda vinculado a esa atención, como en la web
  @Input() cita: CitaExamen | null = null;

  @ViewChild('selectorArchivo') selectorArchivo?: ElementRef<HTMLInputElement>;

  tipos: TipoExamen[] = [];
  nombre: string = '';
  idTipo: number | null = null;
  fecha: string = '';
  hoy: string = '';
  archivo: File | null = null;
  descripcionArchivo: string = '';
  errorArchivo: string = '';
  subiendo: boolean = false;
  puedeTomarFoto: boolean = false;
  puedeEscanear: boolean = false;
  capturando: boolean = false;

  readonly largoNombre = LARGO_NOMBRE_EXAMEN;
  readonly tiposAceptados = TIPOS_PERMITIDOS.join(',');

  private recargar: boolean = false;

  constructor(
    private examenes: ExamenesService,
    private captura: CapturaService,
    private sesion: SesionService,
    private modalController: ModalController,
    private alertController: AlertController,
    private loadingController: LoadingController,
    private toastController: ToastController,
    private platform: Platform
  ) { }

  // Como la web: la fecha parte en hoy, y no se puede elegir una futura
  ngOnInit() {
    this.hoy = fechaLocal(new Date());
    this.fecha = this.hoy;
    this.puedeTomarFoto = this.captura.puedeTomarFoto();
    this.puedeEscanear = this.captura.puedeEscanear();
    this.cargarTipos();
  }

  // '06-11-2026 22:00', o vacío si no hay cita
  get atencion(): string {
    return this.cita ? textoAtencion(this.cita.fechaHora) : '';
  }

  async tomarFoto() {
    await this.capturar(async () => {
      const foto = await this.captura.tomarFoto();
      if (foto) {
        this.ponerArchivo(foto);
      }
    });
  }

  async escanear() {
    await this.capturar(async () => {
      // La primera vez, Google descarga el escáner: se muestra el avance
      if (!(await this.captura.escanerListo())) {
        const carga = await this.loadingController.create({ message: 'Preparando el escáner (solo la primera vez)...' });
        await carga.present();
        try {
          await this.captura.instalarEscaner(texto => { carga.message = texto; });
        } finally {
          await carga.dismiss();
        }
      }

      const escaneo = await this.captura.escanearDocumento();
      if (escaneo) {
        this.ponerArchivo(escaneo.archivo, escaneo.paginas);
        if (escaneo.archivo.size > TAMANO_MAXIMO_BYTES) {
          this.errorArchivo += ' Escanea menos páginas.';
        }
      }
    });
  }

  elegirArchivo() {
    this.selectorArchivo?.nativeElement.click();
  }

  alElegirArchivo(evento: Event) {
    const entrada = evento.target as HTMLInputElement;
    const archivo = entrada.files?.[0] ?? null;
    // Se limpia para que elegir otra vez el mismo archivo vuelva a avisar
    entrada.value = '';
    if (archivo) {
      this.ponerArchivo(archivo);
    }
  }

  cerrar() {
    if (!this.subiendo) {
      this.modalController.dismiss({ recargar: this.recargar }, 'cancel');
    }
  }

  async subir() {
    if (this.subiendo || this.capturando) {
      return;
    }
    // Los textos de la web
    if (!this.nombre.trim()) {
      await this.mostrarAlerta('Falta información', 'Escribe el nombre del examen.');
      return;
    }
    if (this.fecha && this.fecha > fechaLocal(new Date())) {
      await this.mostrarAlerta('Fecha no válida', 'La fecha del examen no puede ser futura.');
      return;
    }
    // Se revisa aquí para no gastar una ida y vuelta con la API. Sin archivo elegido solo avisa:
    // errorArchivo es para un archivo elegido que no sirve, y deja el botón deshabilitado.
    const problema = validarArchivo(this.archivo);
    if (problema || !this.archivo) {
      await this.mostrarAlerta('Archivo no válido', problema || 'Selecciona el archivo del examen.');
      return;
    }

    const archivo = this.archivo;
    this.subiendo = true;
    // Atrás no cierra el aviso de carga: sin esto, saldría de la página y dejaría esta ventana encima de la ficha.
    // 101 gana al cierre de las ventanas de Ionic (100).
    const bloqueoAtras = this.platform.backButton.subscribeWithPriority(101, () => { });
    // Los textos de la web
    const carga = await this.loadingController.create({ message: 'Solicitando la subida...' });
    await carga.present();

    let etapa: Etapa = 'solicitar';
    let uuid: string | undefined;
    try {
      const solicitud = await lastValueFrom(this.examenes.solicitarSubida(
        this.idPaciente, armarSolicitudSubida(archivo, this.nombre, this.idTipo, this.fecha, this.cita)
      ));
      uuid = solicitud.examen?.uuid_examen;
      if (!uuid || !solicitud.subida?.url) {
        throw new Error('La API no devolvió los datos necesarios para subir el archivo.');
      }
      // Desde aquí ya hay un examen registrado, pendiente
      this.recargar = true;

      etapa = 'subir';
      carga.message = 'Subiendo el archivo...';
      await subirAlAlmacenamiento(solicitud.subida, archivo);

      etapa = 'confirmar';
      carga.message = 'Confirmando el examen...';
      await lastValueFrom(this.examenes.confirmarSubida(this.idPaciente, uuid));

      await carga.dismiss();
      await this.terminar();
    } catch (error) {
      await carga.dismiss();
      await this.manejarError(etapa, error, uuid);
    } finally {
      bloqueoAtras.unsubscribe();
      this.subiendo = false;
    }
  }

  // Cerrar la cámara o el escáner sin capturar no es un error: el servicio devuelve null.
  // Atrás no hace nada mientras tanto, por el aviso de la primera instalación del escáner.
  private async capturar(tarea: () => Promise<void>) {
    if (this.capturando || this.subiendo) {
      return;
    }
    this.capturando = true;
    const bloqueoAtras = this.platform.backButton.subscribeWithPriority(101, () => { });
    try {
      await tarea();
    } catch (error) {
      const mensaje = error instanceof ErrorCaptura ? error.message : 'No se pudo capturar el examen. Inténtalo de nuevo.';
      await this.mostrarAlerta('No se pudo capturar', mensaje);
    } finally {
      bloqueoAtras.unsubscribe();
      this.capturando = false;
    }
  }

  // El tipo es opcional: si el catálogo no carga, igual se puede subir sin clasificar
  private async cargarTipos() {
    try {
      this.tipos = await lastValueFrom(this.examenes.tipos());
    } catch {
      this.tipos = [];
    }
  }

  // El archivo elegido, fotografiado o escaneado queda listo para subir, si pasa la revisión
  private ponerArchivo(archivo: File, paginas?: number) {
    this.archivo = archivo;
    const textoPaginas = paginas ? `${paginas} ${paginas === 1 ? 'página' : 'páginas'}` : '';
    this.descripcionArchivo = [archivo.name, textoPaginas, formatearTamano(archivo.size)].filter(Boolean).join(' · ');
    this.errorArchivo = validarArchivo(archivo);
  }

  private quitarArchivo() {
    this.archivo = null;
    this.descripcionArchivo = '';
    this.errorArchivo = '';
  }

  private async manejarError(etapa: Etapa, error: unknown, uuid?: string) {
    // Si la sesión venció, la app ya volvió al inicio de sesión
    if (!this.sesion.haySesion()) {
      return;
    }

    // El PUT falló: el examen quedó registrado, pero puede que el archivo no haya llegado
    if (error instanceof ErrorAlmacenamiento && uuid) {
      await this.resolverSubidaFallida(error, uuid);
      return;
    }

    const status = error instanceof HttpErrorResponse ? error.status : -1;
    if (etapa === 'confirmar') {
      // 422: el contenido no es PDF, JPG, PNG ni WEBP. La API ya borró el archivo. El texto de la web.
      if (status === 422) {
        this.quitarArchivo();
        await this.mostrarAlerta('Archivo rechazado',
          `${mensajeDelExamen(error, 'El archivo no se aceptó.')} Vuelve a seleccionar el archivo y súbelo de nuevo.`);
        return;
      }
      // 409, 502 o sin respuesta: el archivo pudo llegar, pero no se confirmó. Queda pendiente en la lista.
      // Subir de nuevo duplicaría el examen: se cierra la ventana. El texto de la web.
      await this.cerrarConAviso('Subida sin confirmar',
        `${mensajeDelExamen(error, 'No se pudo confirmar el examen.')} El examen quedó pendiente en la lista y puedes reintentarlo desde ahí.`);
      return;
    }

    // Al pedir la subida no queda nada registrado: la ventana sigue abierta para reintentar
    await this.mostrarAlerta(tituloDelError(error), mensajeDelExamen(error, 'No se pudo subir el examen.'));
  }

  /**
   * Como NutriLinkMov: se confirma una vez, por si el archivo sí llegó y solo se perdió la respuesta.
   * Si la API responde 409, el archivo no está: se borra el registro, para que no quede un examen vacío.
   */
  private async resolverSubidaFallida(error: ErrorAlmacenamiento, uuid: string) {
    const motivo = error.status
      ? `El almacenamiento rechazó el archivo (código ${error.status}).`
      : 'No se pudo conectar con el almacenamiento.';
    const carga = await this.loadingController.create({ message: 'Revisando la subida...' });
    await carga.present();

    let resultado: 'confirmada' | 'eliminada' | 'pendiente' = 'pendiente';
    try {
      await lastValueFrom(this.examenes.confirmarSubida(this.idPaciente, uuid));
      resultado = 'confirmada';
    } catch (errorConfirmar) {
      if (errorConfirmar instanceof HttpErrorResponse && errorConfirmar.status === 409) {
        try {
          await lastValueFrom(this.examenes.eliminar(this.idPaciente, uuid));
          resultado = 'eliminada';
        } catch {
          resultado = 'pendiente';
        }
      }
    }
    await carga.dismiss();

    if (resultado === 'confirmada') {
      await this.terminar();
    } else if (resultado === 'eliminada') {
      // La ventana sigue abierta con los mismos datos, para reintentar
      await this.mostrarAlerta('No se pudo subir', `${motivo} Revisa tu conexión e inténtalo de nuevo.`);
    } else {
      await this.cerrarConAviso('No se pudo subir',
        `${motivo} El examen quedó como «Pendiente de confirmar»: usa «Reintentar» en la lista, o elimínalo y vuelve a subirlo.`);
    }
  }

  // El texto de la web
  private async terminar() {
    await this.modalController.dismiss({ recargar: true }, 'confirm');
    const toast = await this.toastController.create({
      header: '¡Listo!',
      message: 'El examen se subió correctamente.',
      duration: 3000,
      position: 'top'
    });
    await toast.present();
  }

  private async cerrarConAviso(titulo: string, mensaje: string) {
    await this.modalController.dismiss({ recargar: true }, 'confirm');
    await this.mostrarAlerta(titulo, mensaje);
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
