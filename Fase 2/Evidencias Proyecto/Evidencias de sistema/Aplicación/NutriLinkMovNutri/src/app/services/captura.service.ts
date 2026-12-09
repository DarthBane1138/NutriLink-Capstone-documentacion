import { Injectable } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { Camera, CameraResultType, CameraSource, Photo } from '@capacitor/camera';
import { Filesystem } from '@capacitor/filesystem';
import { DocumentScanner, GoogleDocumentScannerModuleInstallState, ScanResult } from '@capacitor-mlkit/document-scanner';
import { ESCANEO_PAGINAS_MAXIMAS, FOTO_CALIDAD, FOTO_LADO_MAXIMO, nombreDeCaptura } from 'src/app/utils/examenes';
import { errNL } from 'src/app/utils/log';

/** Falla al capturar un examen, con el mensaje para el nutricionista. */
export class ErrorCaptura extends Error { }

// Mensajes con que los plugins rechazan cuando se cierra la cámara o el escáner sin capturar
const CAMARA_CANCELADA = /User cancelled/i;
const ESCANER_CANCELADO = /Result code: 0$/;

// Google descarga el escáner la primera vez que se usa (decenas de MB): se espera hasta 5 minutos
const PLAZO_INSTALACION_ESCANER_MS = 5 * 60 * 1000;

const { COMPLETED, FAILED, CANCELED } = GoogleDocumentScannerModuleInstallState;

const mensajeDe = (error: unknown): string =>
  error instanceof Error ? error.message : String((error as { message?: string })?.message ?? error ?? '');

/**
 * Cámara y escáner de documentos para subir un examen, con la base de NutriLinkMov (captura.service.ts).
 * Devuelven el archivo listo para la subida, o null si se cerró la cámara o el escáner sin capturar.
 * Ningún archivo queda en el teléfono: no se guardan datos clínicos en él.
 */
@Injectable({
  providedIn: 'root'
})
export class CapturaService {

  // Los plugins solo funcionan en la app instalada: en ionic serve queda «Elegir archivo»
  puedeTomarFoto(): boolean {
    return Capacitor.isNativePlatform();
  }

  // El escáner de ML Kit existe solo en Android, con los servicios de Google Play
  puedeEscanear(): boolean {
    return Capacitor.getPlatform() === 'android';
  }

  /**
   * Foto de la cámara como JPEG, con la orientación corregida y el tamaño acotado.
   * Se pide en base64 y no como archivo: así el plugin borra la foto que tomó y no escribe copias.
   * Como archivo, deja la original en Pictures y otra en la caché (CameraPlugin.java, returnResult).
   * Si se cancela, el plugin deja un archivo vacío, sin datos.
   */
  async tomarFoto(): Promise<File | null> {
    let foto: Photo;
    try {
      foto = await Camera.getPhoto({
        source: CameraSource.Camera,
        resultType: CameraResultType.Base64,
        quality: FOTO_CALIDAD,
        width: FOTO_LADO_MAXIMO,
        height: FOTO_LADO_MAXIMO,
        correctOrientation: true,
        saveToGallery: false
      });
    } catch (error) {
      if (CAMARA_CANCELADA.test(mensajeDe(error))) {
        return null;
      }
      errNL('Error al abrir la cámara:', mensajeDe(error));
      throw new ErrorCaptura('No se pudo abrir la cámara. Inténtalo de nuevo o elige la foto con «Elegir archivo».');
    }

    if (!foto.base64String) {
      throw new ErrorCaptura('La cámara no entregó la foto. Inténtalo de nuevo.');
    }
    return new File([this.bytesDeBase64(foto.base64String)], nombreDeCaptura('foto', 'jpg', new Date()), { type: 'image/jpeg' });
  }

  /** true si el escáner de Google ya está descargado en el teléfono. */
  async escanerListo(): Promise<boolean> {
    try {
      const { available } = await DocumentScanner.isGoogleDocumentScannerModuleAvailable();
      return available;
    } catch (error) {
      errNL('Error al revisar el escáner:', mensajeDe(error));
      throw new ErrorCaptura('Este teléfono no puede usar el escáner: necesita los servicios de Google Play. Usa «Tomar foto».');
    }
  }

  /**
   * Descarga el escáner de Google. El plugin solo inicia la instalación: el término llega por el
   * evento de avance, así que se espera el estado COMPLETED.
   */
  async instalarEscaner(alAvanzar: (texto: string) => void): Promise<void> {
    let terminar!: () => void;
    let fallar!: (error: Error) => void;
    const terminada = new Promise<void>((resolver, rechazar) => {
      terminar = resolver;
      fallar = rechazar;
    });
    // Si falla antes de esperarla, no queda como promesa rechazada sin manejar
    terminada.catch(() => undefined);

    const escucha = await DocumentScanner.addListener('googleDocumentScannerModuleInstallProgress', evento => {
      if (evento.progress !== undefined) {
        alAvanzar(`Preparando el escáner: ${evento.progress} %`);
      }
      if (evento.state === COMPLETED) {
        terminar();
      } else if (evento.state === FAILED || evento.state === CANCELED) {
        fallar(new Error(`La instalación terminó con el estado ${evento.state}.`));
      }
    });
    const plazo = setTimeout(() => fallar(new Error('La instalación no terminó a tiempo.')), PLAZO_INSTALACION_ESCANER_MS);

    try {
      await DocumentScanner.installGoogleDocumentScannerModule();
      await terminada;
    } catch (error) {
      // Si otra llamada lo instaló mientras tanto, ya se puede escanear
      if (/already installed/i.test(mensajeDe(error))) {
        return;
      }
      errNL('Error al instalar el escáner:', mensajeDe(error));
      throw new ErrorCaptura('No se pudo preparar el escáner. Revisa tu conexión e inténtalo de nuevo, o usa «Tomar foto».');
    } finally {
      clearTimeout(plazo);
      await escucha.remove();
    }
  }

  /**
   * Abre el escáner de Google, que recorta la hoja y corrige la perspectiva. Todas las páginas
   * quedan en un solo PDF, así que se suben como un solo examen.
   * El PDF queda en la caché de la app: se lee y se borra de inmediato, se suba o no.
   */
  async escanearDocumento(): Promise<{ archivo: File; paginas: number } | null> {
    let resultado: ScanResult;
    try {
      resultado = await DocumentScanner.scanDocument({
        resultFormats: 'PDF',
        scannerMode: 'FULL',
        galleryImportAllowed: false,
        pageLimit: ESCANEO_PAGINAS_MAXIMAS
      });
    } catch (error) {
      if (ESCANER_CANCELADO.test(mensajeDe(error))) {
        return null;
      }
      errNL('Error al escanear:', mensajeDe(error));
      throw new ErrorCaptura('No se pudo abrir el escáner. Inténtalo de nuevo; si se repite, usa «Tomar foto».');
    }

    const uri = resultado.pdf?.uri;
    if (!uri) {
      throw new ErrorCaptura('El escáner no entregó el documento. Inténtalo de nuevo.');
    }
    try {
      const contenido = await this.leerArchivoLocal(Capacitor.convertFileSrc(uri));
      return {
        archivo: new File([contenido], nombreDeCaptura('escaneo', 'pdf', new Date()), { type: 'application/pdf' }),
        paginas: resultado.pdf?.pageCount ?? 0
      };
    } finally {
      await this.borrar(uri);
    }
  }

  // El WebView lee el archivo del plugin por la ruta local de Capacitor
  private async leerArchivoLocal(ruta: string): Promise<Blob> {
    try {
      const respuesta = await fetch(ruta);
      if (!respuesta.ok) {
        throw new Error(`Respuesta ${respuesta.status}`);
      }
      return await respuesta.blob();
    } catch (error) {
      errNL('Error al leer el archivo capturado:', mensajeDe(error));
      throw new ErrorCaptura('No se pudo leer el archivo capturado. Inténtalo de nuevo.');
    }
  }

  // Si el borrado falla, el examen se sube igual: queda anotado en el log, que solo se ve con el teléfono conectado
  private async borrar(uri: string) {
    try {
      await Filesystem.deleteFile({ path: uri });
    } catch (error) {
      errNL('No se pudo borrar el escaneo de la caché:', mensajeDe(error));
    }
  }

  private bytesDeBase64(base64: string): Uint8Array {
    const binario = atob(base64);
    const bytes = new Uint8Array(binario.length);
    for (let i = 0; i < binario.length; i++) {
      bytes[i] = binario.charCodeAt(i);
    }
    return bytes;
  }

}
