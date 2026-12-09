import { Component } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { AlertController, LoadingController, RefresherCustomEvent, ToastController } from '@ionic/angular';
import { lastValueFrom } from 'rxjs';
import { ApiService } from 'src/app/services/api.service';
import { CapturaService, ErrorCaptura } from 'src/app/services/captura.service';
import { SesionService } from 'src/app/services/sesion.service';
import { hoyISO, isoADiaMesAnio } from 'src/app/utils/fechas';
import {
  ErrorAlmacenamiento,
  Examen,
  EstadoExamen,
  ProcesamientoExamen,
  TAMANO_MAXIMO_BYTES,
  armarSolicitudSubida,
  detalleLectura,
  esImagen,
  estadoExamen,
  etiquetaFormato,
  examenConProcesamiento,
  formatearTamano,
  iconoFormato,
  indicacionSubida,
  mensajeDeError,
  subirAlAlmacenamiento,
  validarArchivo
} from 'src/app/utils/examenes';

/** Lo que la lista y el detalle muestran de cada examen, calculado una vez al cargar. */
type FilaExamen = {
  examen: Examen;
  estado: EstadoExamen;
  icono: string;
  detalle: string;
  fechaExamen: string;
  subidoPor: string;
  archivo: string;
  fechaCarga: string;
};

type TipoExamen = { id_tipo_examen: number; descripcion: string };

@Component({
  selector: 'app-examenes',
  templateUrl: './examenes.page.html',
  styleUrls: ['./examenes.page.scss'],
  standalone: false
})
export class ExamenesPage {

  id_paciente: number = 0;
  filas: FilaExamen[] = [];
  cargando: boolean = false;
  mensaje: string = '';

  // Formulario de subida
  mostrarSubida: boolean = false;
  subiendo: boolean = false;
  tipos: TipoExamen[] = [];
  nombreExamen: string = '';
  idTipoExamen: number | null = null;
  fechaExamen: string = '';
  hoy: string = hoyISO();
  archivo: File | null = null;
  descripcionArchivo: string = '';
  errorArchivo: string = '';
  puedeTomarFoto: boolean = false;
  puedeEscanear: boolean = false;
  capturando: boolean = false;

  // Detalle de un examen. Se queda con la fila hasta que el modal termina de cerrarse
  mostrarDetalle: boolean = false;
  filaDetalle: FilaExamen | null = null;
  lineasDetalle: string[] = [];
  cargandoDetalle: boolean = false;
  errorDetalle: string = '';
  abriendoArchivo: boolean = false;
  // URL firmada de la imagen en el visor: dura 5 minutos y se borra al cerrar el detalle
  urlImagen: string = '';
  // Número de la consulta más reciente: una respuesta atrasada de otro examen no se pinta
  private consultaDetalle: number = 0;

  constructor(
    private api: ApiService,
    private captura: CapturaService,
    private sesion: SesionService,
    private alertController: AlertController,
    private loadingController: LoadingController,
    private toastController: ToastController
  ) { }

  // Al volver a la página se recarga: el estado de la lectura cambia cuando el nutricionista lo procesa
  ionViewWillEnter() {
    this.id_paciente = this.sesion.obtenerIdPaciente();
    this.puedeTomarFoto = this.captura.puedeTomarFoto();
    this.puedeEscanear = this.captura.puedeEscanear();
    this.cargarExamenes();
  }

  async cargarExamenes() {
    this.cargando = true;
    this.mensaje = '';

    try {
      const respuesta = await lastValueFrom(this.api.listarExamenes(this.id_paciente));
      const examenes: Examen[] = respuesta.examenes || [];
      this.filas = examenes.map(examen => this.armarFila(examen));
    } catch (error) {
      this.registrarError('listar los exámenes', error);
      this.mensaje = 'No se pudieron cargar tus exámenes. Desliza hacia abajo para reintentar.';
    } finally {
      this.cargando = false;
    }
  }

  async refrescar(evento: Event) {
    await this.cargarExamenes();
    (evento as RefresherCustomEvent).target.complete();
  }

  porUuid(_indice: number, fila: FilaExamen): string {
    return fila.examen.uuid_examen;
  }

  private armarFila(examen: Examen): FilaExamen {
    const fechaExamen = examen.fecha_examen ? isoADiaMesAnio(examen.fecha_examen) : 'Sin fecha';
    const partes = [examen.tipo_examen, fechaExamen].filter(Boolean);

    // fecha_carga es un instante (ISO con Z): se muestra en la fecha local del teléfono
    const carga = new Date(examen.fecha_carga);

    return {
      examen,
      estado: estadoExamen(examen),
      icono: iconoFormato(examen.tipo_mime),
      detalle: partes.join(' · '),
      fechaExamen,
      subidoPor: examen.cargado_por_el_paciente ? 'Tú' : (examen.cargado_por_nutricionista || 'Tu nutricionista'),
      archivo: [examen.nombre_original, etiquetaFormato(examen.tipo_mime), formatearTamano(examen.tamano_bytes)]
        .filter(Boolean).join(' · '),
      fechaCarga: Number.isNaN(carga.getTime()) ? '' : carga.toLocaleDateString('es-CL')
    };
  }

  /* ------------------------------- SUBIDA ------------------------------- */

  abrirSubida() {
    this.nombreExamen = '';
    this.idTipoExamen = null;
    // Como en la Web, la fecha parte en hoy: el paciente la cambia si el examen es más antiguo
    this.hoy = hoyISO();
    this.fechaExamen = this.hoy;
    this.quitarArchivo();
    this.mostrarSubida = true;

    if (this.tipos.length === 0) {
      this.cargarTipos();
    }
  }

  cerrarSubida() {
    this.mostrarSubida = false;
  }

  // El tipo es opcional: si el catálogo no carga, igual se puede subir sin clasificar
  private async cargarTipos() {
    try {
      const respuesta = await lastValueFrom(this.api.obtenerTiposExamen());
      this.tipos = respuesta.tipos || [];
    } catch (error) {
      this.registrarError('cargar los tipos de examen', error);
    }
  }

  elegirArchivo(evento: Event) {
    const entrada = evento.target as HTMLInputElement;
    const archivo = entrada.files?.[0] ?? null;
    // Se limpia para que elegir otra vez el mismo archivo vuelva a disparar el evento
    entrada.value = '';
    if (archivo) {
      this.ponerArchivo(archivo);
    }
  }

  async tomarFoto() {
    await this.capturar(async () => {
      const foto = await this.captura.tomarFoto();
      if (foto) {
        this.ponerArchivo(foto);
      }
    });
  }

  async escanearDocumento() {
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
      }
    });
  }

  // Cerrar la cámara o el escáner sin capturar no es un error: el servicio devuelve null
  private async capturar(tarea: () => Promise<void>) {
    if (this.capturando || this.subiendo) {
      return;
    }
    this.capturando = true;
    try {
      await tarea();
    } catch (error) {
      const mensaje = error instanceof ErrorCaptura ? error.message : 'No se pudo capturar el examen. Inténtalo de nuevo.';
      await this.mostrarAlerta('No se pudo capturar', mensaje);
    } finally {
      this.capturando = false;
    }
  }

  /** El archivo elegido, fotografiado o escaneado queda listo para subir, si pasa la validación. */
  private ponerArchivo(archivo: File, paginas?: number) {
    this.archivo = archivo;
    const textoPaginas = paginas ? `${paginas} ${paginas === 1 ? 'página' : 'páginas'}` : '';
    this.descripcionArchivo = [archivo.name, textoPaginas, formatearTamano(archivo.size)].filter(Boolean).join(' · ');
    this.errorArchivo = validarArchivo(archivo) ?? '';
    if (paginas && archivo.size > TAMANO_MAXIMO_BYTES) {
      this.errorArchivo += ' Escanea menos páginas.';
    }
  }

  private quitarArchivo() {
    this.archivo = null;
    this.descripcionArchivo = '';
    this.errorArchivo = '';
  }

  /**
   * La subida en tres pasos: pedir la URL a la API, subir el archivo directo al almacenamiento y
   * confirmar. El archivo nunca pasa por la API.
   */
  async subirExamen() {
    if (this.subiendo) {
      return;
    }
    if (!this.nombreExamen.trim()) {
      await this.mostrarAlerta('Falta información', 'Escribe el nombre del examen.');
      return;
    }
    if (this.fechaExamen && this.fechaExamen > hoyISO()) {
      await this.mostrarAlerta('Fecha no válida', 'La fecha del examen no puede ser futura.');
      return;
    }
    // Se valida acá para no gastar una ida y vuelta con la API
    const errorArchivo = validarArchivo(this.archivo);
    if (errorArchivo || !this.archivo) {
      this.errorArchivo = errorArchivo ?? '';
      await this.mostrarAlerta('Archivo no válido', errorArchivo ?? 'Selecciona el archivo del examen.');
      return;
    }

    const archivo = this.archivo;
    const cuerpo = armarSolicitudSubida(archivo, this.nombreExamen, this.idTipoExamen, this.fechaExamen);

    this.subiendo = true;
    const carga = await this.loadingController.create({ message: 'Solicitando la subida...' });
    await carga.present();

    let etapa: 'solicitar' | 'subir' | 'confirmar' = 'solicitar';
    let uuid: string | undefined;
    try {
      const respuesta = await lastValueFrom(this.api.solicitarSubidaExamen(this.id_paciente, cuerpo));
      uuid = respuesta?.examen?.uuid_examen;
      if (!uuid || !respuesta?.subida?.url) {
        throw new Error('La API no devolvió los datos para subir el archivo.');
      }

      etapa = 'subir';
      carga.message = 'Subiendo el archivo...';
      await subirAlAlmacenamiento(respuesta.subida, archivo);

      etapa = 'confirmar';
      carga.message = 'Confirmando el examen...';
      await lastValueFrom(this.api.confirmarSubidaExamen(this.id_paciente, uuid));

      await carga.dismiss();
      this.cerrarSubida();
      await this.mostrarToast('El examen se subió correctamente.');
    } catch (error) {
      await carga.dismiss();
      await this.manejarErrorSubida(etapa, error, uuid);
    } finally {
      this.subiendo = false;
    }

    await this.cargarExamenes();
  }

  private async manejarErrorSubida(etapa: 'solicitar' | 'subir' | 'confirmar', error: unknown, uuid?: string) {
    this.registrarError(`subir el examen (${etapa})`, error);
    if (this.esSesionVencida(error)) {
      return;
    }

    // El PUT falló: la API ya registró el examen, pero puede que el archivo no haya llegado
    if (error instanceof ErrorAlmacenamiento && uuid) {
      const motivo = error.status
        ? `El almacenamiento rechazó el archivo (código ${error.status}).`
        : 'No se pudo conectar con el almacenamiento.';

      const carga = await this.loadingController.create({ message: 'Revisando la subida...' });
      await carga.present();
      const resultado = await this.resolverSubidaFallida(uuid);
      await carga.dismiss();

      if (resultado === 'confirmada') {
        this.cerrarSubida();
        await this.mostrarToast('El examen se subió correctamente.');
      } else if (resultado === 'eliminada') {
        // El modal queda abierto con los mismos datos, para reintentar con «Subir»
        await this.mostrarAlerta('No se pudo subir', `${motivo} Revisa tu conexión e inténtalo de nuevo.`);
      } else {
        this.cerrarSubida();
        await this.mostrarAlerta('No se pudo subir',
          `${motivo} El examen quedó como «Subida sin confirmar»: elimínalo de la lista y vuelve a subirlo.`);
      }
      return;
    }

    const estado = (error as HttpErrorResponse)?.status;

    if (etapa === 'confirmar') {
      // 422: el contenido no es PDF, JPG, PNG ni WEBP. La API ya borró el archivo
      if (estado === 422) {
        this.cerrarSubida();
        await this.mostrarAlerta('Archivo rechazado',
          `${mensajeDeError(error, 'El archivo no se aceptó.')} Elimínalo de la lista y elige otro archivo.`);
        return;
      }
      // 409 o 502: el archivo subió, pero la API no pudo comprobarlo. Queda pendiente
      if (estado === 409 || estado === 502) {
        this.cerrarSubida();
        await this.mostrarAlerta('Subida sin confirmar',
          `${mensajeDeError(error, 'No se pudo confirmar el examen.')} Puedes reintentar la confirmación desde la lista.`);
        return;
      }
    }

    await this.mostrarAlerta('No se pudo subir el examen', this.textoDeError(error));
  }

  /**
   * Después de un PUT fallido se confirma una vez, por si el archivo sí llegó y solo se perdió la
   * respuesta. Si la API responde 409, el archivo no está: se elimina el registro para que no quede
   * un examen sin archivo en la lista del paciente ni en la Web. El borrado es lógico.
   */
  private async resolverSubidaFallida(uuid: string): Promise<'confirmada' | 'eliminada' | 'pendiente'> {
    try {
      await lastValueFrom(this.api.confirmarSubidaExamen(this.id_paciente, uuid));
      return 'confirmada';
    } catch (error) {
      if ((error as HttpErrorResponse)?.status !== 409) {
        this.registrarError('confirmar después de la subida fallida', error);
        return 'pendiente';
      }
    }

    try {
      await lastValueFrom(this.api.eliminarExamen(this.id_paciente, uuid));
      return 'eliminada';
    } catch (error) {
      this.registrarError('eliminar la subida fallida', error);
      return 'pendiente';
    }
  }

  /* --------------------------- ACCIONES DE LA LISTA --------------------------- */

  /** Para un examen que quedó pendiente, por ejemplo si se cortó la conexión antes de confirmar. */
  async reintentarConfirmacion(fila: FilaExamen) {
    const carga = await this.loadingController.create({ message: 'Confirmando el examen...' });
    await carga.present();

    try {
      await lastValueFrom(this.api.confirmarSubidaExamen(this.id_paciente, fila.examen.uuid_examen));
      await carga.dismiss();
      await this.mostrarToast('El examen quedó confirmado.');
    } catch (error) {
      await carga.dismiss();
      this.registrarError('reintentar la confirmación', error);
      const estado = (error as HttpErrorResponse)?.status;

      if (this.esSesionVencida(error)) {
        // El interceptor ya llevó al login
      } else if (estado === 409) {
        // El archivo nunca llegó al almacenamiento: reintentar no va a servir
        await this.mostrarAlerta('El archivo no llegó',
          'El archivo no está en el almacenamiento, así que esta subida no se puede recuperar. Elimínala y vuelve a subir el examen.');
      } else if (estado === 422) {
        await this.mostrarAlerta('Archivo rechazado',
          `${mensajeDeError(error, 'El archivo no se aceptó.')} Elimínalo de la lista y elige otro archivo.`);
      } else {
        await this.mostrarAlerta('No se pudo confirmar el examen', this.textoDeError(error));
      }
    }

    await this.cargarExamenes();
  }

  /**
   * Solo se ofrece en los exámenes que subió el paciente: la API responde 403 en los demás, y el
   * interceptor tomaría ese 403 como sesión vencida.
   */
  async confirmarEliminacion(fila: FilaExamen) {
    const alerta = await this.alertController.create({
      header: '¿Eliminar el examen?',
      // Ionic muestra el mensaje como texto, no como HTML
      message: `«${fila.examen.nombre_examen}» dejará de verse en la app y en la página de tu nutricionista.`,
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        { text: 'Eliminar', role: 'confirm' }
      ]
    });
    await alerta.present();
    const { role } = await alerta.onDidDismiss();
    if (role !== 'confirm') {
      return;
    }

    try {
      await lastValueFrom(this.api.eliminarExamen(this.id_paciente, fila.examen.uuid_examen));
      await this.mostrarToast('Examen eliminado.');
    } catch (error) {
      this.registrarError('eliminar el examen', error);
      if (!this.esSesionVencida(error)) {
        await this.mostrarAlerta('No se pudo eliminar el examen', this.textoDeError(error));
      }
    }

    await this.cargarExamenes();
  }

  /* ------------------------------- DETALLE ------------------------------- */

  /**
   * Muestra el estado del examen con su motivo. Para eso consulta /markdown, que trae también el
   * Markdown: la app no lo muestra ni lo guarda (decisión del Paso 11).
   */
  async abrirDetalle(fila: FilaExamen) {
    const consulta = ++this.consultaDetalle;
    this.filaDetalle = fila;
    this.urlImagen = '';
    this.errorDetalle = '';
    this.mostrarDetalle = true;

    // Sin el archivo confirmado no hay lectura que consultar
    if (fila.examen.estado_archivo !== 'confirmado') {
      this.lineasDetalle = [indicacionSubida(fila.examen)];
      this.cargandoDetalle = false;
      return;
    }

    this.lineasDetalle = [];
    this.cargandoDetalle = true;
    try {
      const respuesta = await lastValueFrom(this.api.obtenerEstadoLecturaExamen(this.id_paciente, fila.examen.uuid_examen));
      if (consulta !== this.consultaDetalle) {
        return;
      }
      const procesamiento: ProcesamientoExamen = respuesta?.procesamiento ?? {};
      this.lineasDetalle = detalleLectura(procesamiento);

      // La lista se pone al día con el estado más reciente de este examen
      const actualizada = this.armarFila(examenConProcesamiento(fila.examen, procesamiento));
      this.filas = this.filas.map(otra => otra.examen.uuid_examen === actualizada.examen.uuid_examen ? actualizada : otra);
      this.filaDetalle = actualizada;
    } catch (error) {
      if (consulta !== this.consultaDetalle) {
        return;
      }
      this.registrarError('consultar el estado de la lectura', error);
      this.errorDetalle = this.esSesionVencida(error) ? '' : 'No se pudo consultar el estado de la lectura.';
    } finally {
      if (consulta === this.consultaDetalle) {
        this.cargandoDetalle = false;
      }
    }
  }

  cerrarDetalle() {
    this.mostrarDetalle = false;
  }

  // Al terminar de cerrarse se descarta la URL firmada y se ignoran las respuestas pendientes
  alCerrarDetalle() {
    this.mostrarDetalle = false;
    this.consultaDetalle++;
    this.filaDetalle = null;
    this.urlImagen = '';
    this.lineasDetalle = [];
    this.cargandoDetalle = false;
  }

  /**
   * Pide la URL de descarga al momento, porque dura 5 minutos. Una imagen se ve dentro del
   * detalle; un PDF se abre fuera de la app, porque el WebView de Android no muestra PDF.
   */
  async verArchivo() {
    const examen = this.filaDetalle?.examen;
    if (!examen || this.abriendoArchivo) {
      return;
    }

    this.abriendoArchivo = true;
    try {
      const respuesta = await lastValueFrom(this.api.solicitarDescargaExamen(this.id_paciente, examen.uuid_examen));
      const descarga = respuesta?.descarga;
      if (!descarga?.url) {
        throw new Error('La API no devolvió el enlace del archivo.');
      }
      // Si mientras tanto se cerró el detalle, el enlace ya no sirve
      if (this.filaDetalle?.examen.uuid_examen !== examen.uuid_examen) {
        return;
      }
      if (esImagen(descarga.tipo_mime || examen.tipo_mime)) {
        this.urlImagen = descarga.url;
      } else {
        window.open(descarga.url, '_blank');
      }
    } catch (error) {
      this.registrarError('abrir el archivo', error);
      if (!this.esSesionVencida(error)) {
        await this.mostrarAlerta('No se pudo abrir el archivo', this.textoDeError(error));
      }
    } finally {
      this.abriendoArchivo = false;
    }
  }

  /* ------------------------------- AVISOS ------------------------------- */

  // 401 y 403 los maneja el interceptor: cierra la sesión y lleva al login
  private esSesionVencida(error: unknown): boolean {
    const estado = (error as HttpErrorResponse)?.status;
    return error instanceof HttpErrorResponse && (estado === 401 || estado === 403);
  }

  private textoDeError(error: unknown): string {
    if (error instanceof HttpErrorResponse && error.status === 0) {
      return 'No se pudo conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.';
    }
    return mensajeDeError(error, 'Ocurrió un error inesperado. Inténtalo de nuevo.');
  }

  // Solo el código y el mensaje de la API: nunca la URL firmada ni datos clínicos
  private registrarError(contexto: string, error: unknown) {
    const estado = error instanceof HttpErrorResponse || error instanceof ErrorAlmacenamiento ? error.status : '';
    console.error(`PLF Error al ${contexto}:`, estado, mensajeDeError(error, error instanceof Error ? error.message : ''));
  }

  private async mostrarAlerta(header: string, message: string) {
    const alerta = await this.alertController.create({ header, message, buttons: ['OK'] });
    await alerta.present();
    await alerta.onDidDismiss();
  }

  private async mostrarToast(message: string) {
    const toast = await this.toastController.create({ message, duration: 2500, position: 'bottom' });
    await toast.present();
  }

}
