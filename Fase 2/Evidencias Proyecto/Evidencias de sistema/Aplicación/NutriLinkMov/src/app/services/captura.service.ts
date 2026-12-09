import { Injectable } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { Camera, CameraResultType, CameraSource, Photo } from '@capacitor/camera';
import {
  DocumentScanner,
  GoogleDocumentScannerModuleInstallState,
  ScanResult
} from '@capacitor-mlkit/document-scanner';
import {
  ESCANEO_PAGINAS_MAXIMAS,
  FOTO_CALIDAD,
  FOTO_LADO_MAXIMO,
  nombreDeCaptura
} from 'src/app/utils/examenes';

/** Falla al capturar un examen, con el mensaje para el paciente. */
export class ErrorCaptura extends Error { }

// Mensajes con que los plugins rechazan cuando el paciente cierra la cámara o el escáner
const CAMARA_CANCELADA = /User cancelled/i;
const ESCANER_CANCELADO = /Result code: 0$/;

// Google descarga el escáner la primera vez que se usa (decenas de MB): se espera hasta 5 minutos
const PLAZO_INSTALACION_ESCANER_MS = 5 * 60 * 1000;

const { COMPLETED, FAILED, CANCELED } = GoogleDocumentScannerModuleInstallState;

const mensajeDe = (error: unknown): string =>
  error instanceof Error ? error.message : String((error as { message?: string })?.message ?? error ?? '');

/**
 * Cámara y escáner de documentos para subir un examen desde la app.
 * Devuelven el archivo listo para la subida en tres pasos de la página de exámenes, o null si
 * el paciente cerró la cámara o el escáner sin capturar nada.
 */
@Injectable({
  providedIn: 'root'
})
export class CapturaService {

  // Los plugins solo funcionan en la app instalada: en ionic serve se usa «Elegir archivo»
  puedeTomarFoto(): boolean {
    return Capacitor.isNativePlatform();
  }

  // El escáner de ML Kit existe solo en Android, con los servicios de Google Play
  puedeEscanear(): boolean {
    return Capacitor.getPlatform() === 'android';
  }

  /** Foto de la cámara como JPEG, ya con la orientación corregida y el tamaño acotado. */
  async tomarFoto(): Promise<File | null> {
    let foto: Photo;
    try {
      foto = await Camera.getPhoto({
        source: CameraSource.Camera,
        resultType: CameraResultType.Uri,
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
      console.error('PLF Error al abrir la cámara:', mensajeDe(error));
      throw new ErrorCaptura('No se pudo abrir la cámara. Inténtalo de nuevo o elige la foto con «Elegir archivo».');
    }

    if (!foto.webPath) {
      throw new ErrorCaptura('La cámara no entregó la foto. Inténtalo de nuevo.');
    }
    const contenido = await this.leerArchivoLocal(foto.webPath);
    return new File([contenido], nombreDeCaptura('foto', 'jpg', new Date()), { type: 'image/jpeg' });
  }

  /** true si el escáner de Google ya está descargado en el teléfono. */
  async escanerListo(): Promise<boolean> {
    try {
      const { available } = await DocumentScanner.isGoogleDocumentScannerModuleAvailable();
      return available;
    } catch (error) {
      console.error('PLF Error al revisar el escáner:', mensajeDe(error));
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
      console.error('PLF Error al instalar el escáner:', mensajeDe(error));
      throw new ErrorCaptura('No se pudo preparar el escáner. Revisa tu conexión e inténtalo de nuevo, o usa «Tomar foto».');
    } finally {
      clearTimeout(plazo);
      await escucha.remove();
    }
  }

  /**
   * Abre el escáner de Google, que recorta la hoja y corrige la perspectiva. Todas las páginas
   * quedan en un solo PDF, así que se suben como un solo examen.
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
      console.error('PLF Error al escanear:', mensajeDe(error));
      throw new ErrorCaptura('No se pudo abrir el escáner. Inténtalo de nuevo; si se repite, usa «Tomar foto».');
    }

    if (!resultado.pdf?.uri) {
      throw new ErrorCaptura('El escáner no entregó el documento. Inténtalo de nuevo.');
    }
    const contenido = await this.leerArchivoLocal(Capacitor.convertFileSrc(resultado.pdf.uri));
    return {
      archivo: new File([contenido], nombreDeCaptura('escaneo', 'pdf', new Date()), { type: 'application/pdf' }),
      paginas: resultado.pdf.pageCount
    };
  }

  // Los plugins dejan el archivo en el teléfono; el WebView lo lee por la ruta local de Capacitor
  private async leerArchivoLocal(ruta: string): Promise<Blob> {
    try {
      const respuesta = await fetch(ruta);
      if (!respuesta.ok) {
        throw new Error(`Respuesta ${respuesta.status}`);
      }
      return await respuesta.blob();
    } catch (error) {
      console.error('PLF Error al leer el archivo capturado:', mensajeDe(error));
      throw new ErrorCaptura('No se pudo leer el archivo capturado. Inténtalo de nuevo.');
    }
  }

}
