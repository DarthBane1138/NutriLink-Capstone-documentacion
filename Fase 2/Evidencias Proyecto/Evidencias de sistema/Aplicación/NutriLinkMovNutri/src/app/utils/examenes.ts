import { HttpErrorResponse } from '@angular/common/http';
import { fechaATexto } from './fechas';
import { mensajeDeError } from './errores';

// Los exámenes del paciente, como en la web (examenes.js) y con la base de NutriLinkMov (utils/examenes.ts).
// Todo lo que viene de la API se muestra con {{ }}: el nombre del examen lo escribe quien lo sube.

/** Un examen como lo entrega GET /examen/listar (solo lo que usa la app). */
export type Examen = {
  uuid_examen: string;
  nombre_examen: string | null;
  nombre_original: string | null;
  tipo_mime: string;
  tamano_bytes: number | null;
  fecha_examen: string | null;   // date, llega como '2026-09-23T00:00:00.000Z'
  fecha_carga: string;           // instante en UTC
  tipo_examen: string | null;
  estado_archivo: string;
  cargado_por_nutricionista: string | null;
  cargado_por_el_paciente: boolean;
  fecha_hora_cita: string | null; // la atención en que se subió: 'AAAA-MM-DDTHH:MM:SS', hora civil de Chile
};

// La cita desde la que se suben exámenes: el nutricionista y su fecha y hora, sin zona, como la agenda.
// Es la procedencia del examen: en qué atención se cargó.
export type CitaExamen = {
  idNutricionista: number;
  fechaHora: string;   // 'AAAA-MM-DDTHH:MM:00'
};

// Como la web (dashboard.js:825-826): solo las citas reservadas o completadas son atenciones.
// La API rechaza las demás con 409.
export const ESTADOS_CITA_CON_EXAMENES = ['Reservada', 'Completada'];

/** Lo que la lista y el visor muestran de un examen, calculado una vez al cargar. */
export type FilaExamen = {
  examen: Examen;
  nombre: string;
  icono: string;
  detalle: string;     // 'Hemograma · PDF · 340 KB'
  origen: string;      // 'Subido por el paciente' o el nombre del nutricionista
  fecha: string;       // '06-11-2026'
  problema: string;    // 'Pendiente de confirmar', 'Error al subir' o ''
  esImagen: boolean;
  atencion: string;    // 'Atención del 06-11-2026 22:00', o '' si se subió sin cita
};

// Como la web: 50 por página, con «Ver más»
export const EXAMENES_POR_PAGINA = 50;

const ETIQUETAS_FORMATO: Record<string, string> = {
  'application/pdf': 'PDF',
  'image/jpeg': 'JPG',
  'image/png': 'PNG',
  'image/webp': 'WEBP'
};

// Los textos de la web. Cualquier otro estado se trata como archivo disponible.
const PROBLEMAS: Record<string, string> = {
  pendiente: 'Pendiente de confirmar',
  error: 'Error al subir'
};

export function filaExamen(examen: Examen): FilaExamen {
  const problema = PROBLEMAS[String(examen.estado_archivo || '').toLowerCase()] ?? '';
  const archivo = problema ? [] : [ETIQUETAS_FORMATO[examen.tipo_mime] ?? '—', formatearTamano(examen.tamano_bytes)];
  return {
    examen,
    nombre: examen.nombre_examen || examen.nombre_original || 'Sin nombre',
    icono: examen.tipo_mime === 'application/pdf' ? 'document-text-outline' : 'image-outline',
    detalle: [examen.tipo_examen, ...archivo].filter(Boolean).join(' · '),
    origen: examen.cargado_por_el_paciente ? 'Subido por el paciente' : (examen.cargado_por_nutricionista || 'Origen no registrado'),
    fecha: fechaDelExamen(examen),
    problema,
    esImagen: (examen.tipo_mime || '').startsWith('image/'),
    // La API lo entrega y la web no lo muestra: dice desde qué atención se subió
    atencion: examen.fecha_hora_cita ? `Atención del ${textoAtencion(examen.fecha_hora_cita)}` : ''
  };
}

// Como la web (dashboard.js:825): la fecha de la cita, '2026-11-06T00:00:00.000Z', con su hora, '22:00:00'
export function fechaHoraCita(fecha: string, hora: string): string {
  return `${(fecha || '').split('T')[0]}T${(hora || '').substring(0, 5)}:00`;
}

// '2026-11-06T22:00:00' da '06-11-2026 22:00'. Es hora civil: se lee el texto, sin Date. Ilegible, vacío.
export function textoAtencion(fechaHora: string | null | undefined): string {
  const partes = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/.exec(fechaHora ?? '');
  return partes ? `${partes[3]}-${partes[2]}-${partes[1]} ${partes[4]}:${partes[5]}` : '';
}

// Como la web: la fecha del examen y, si no tiene, la de carga.
// La del examen es un día civil: se lee el texto, sin Date, para que en Chile no se corra al día anterior.
// La de carga es un instante: se muestra en el día del teléfono.
export function fechaDelExamen(examen: Pick<Examen, 'fecha_examen' | 'fecha_carga'>): string {
  const civil = fechaATexto(examen.fecha_examen);
  if (civil) {
    return civil;
  }
  const carga = new Date(examen.fecha_carga);
  if (Number.isNaN(carga.getTime())) {
    return '—';
  }
  const dos = (numero: number) => String(numero).padStart(2, '0');
  return `${dos(carga.getDate())}-${dos(carga.getMonth() + 1)}-${carga.getFullYear()}`;
}

// Como la web: del más reciente al más antiguo, por la fecha del examen o, si no tiene, la de carga
export function ordenarExamenes(examenes: Examen[]): Examen[] {
  const clave = (examen: Examen) => String(examen.fecha_examen || examen.fecha_carga || '');
  return [...examenes].sort((a, b) => clave(b).localeCompare(clave(a)));
}

/** "340 KB" o "1,2 MB", como la web. Sin tamaño, '—'. */
export function formatearTamano(bytes: number | null): string {
  const numero = Number(bytes);
  if (!Number.isFinite(numero) || numero <= 0) {
    return '—';
  }
  if (numero < 1024) {
    return `${numero} B`;
  }
  if (numero < 1024 * 1024) {
    return `${Math.round(numero / 1024)} KB`;
  }
  return `${(numero / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
}

/* ------------------------------- SUBIDA ------------------------------- */

// Los que acepta la API (utils/examenes.js). Al confirmar, la API vuelve a revisar el contenido real.
export const TIPOS_PERMITIDOS = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
export const TAMANO_MAXIMO_MB = 5;
export const TAMANO_MAXIMO_BYTES = TAMANO_MAXIMO_MB * 1024 * 1024;
export const LARGO_NOMBRE_EXAMEN = 150;

// Algunos selectores de archivos de Android no informan el tipo: se deduce de la extensión
const TIPO_POR_EXTENSION: Record<string, string> = {
  pdf: 'application/pdf',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp'
};

const ES_HEIC = /^image\/hei[cf]$|\.hei[cf]$/i;

// El PUT al almacenamiento no pasa por el interceptor, que corta a los 30 segundos.
// Un archivo de 5 MB con señal débil tarda más: se espera hasta 3 minutos.
const TIEMPO_SUBIDA_MS = 3 * 60 * 1000;

/** Tipo MIME del archivo, con 'image/jpg' normalizado; '' si no se puede saber. */
export function tipoDelArchivo(nombre: string, tipoDeclarado: string): string {
  const tipo = (tipoDeclarado || '').toLowerCase();
  if (tipo) {
    return tipo === 'image/jpg' ? 'image/jpeg' : tipo;
  }
  const extension = (nombre.split('.').pop() || '').toLowerCase();
  return TIPO_POR_EXTENSION[extension] ?? '';
}

/** Los mensajes de la web, y el de HEIC de NutriLinkMov. Vacío si se puede subir. */
export function validarArchivo(archivo: { name: string; type: string; size: number } | null): string {
  if (!archivo) {
    return 'Selecciona el archivo del examen.';
  }
  if (ES_HEIC.test(archivo.type) || ES_HEIC.test(archivo.name)) {
    return 'Las fotos en formato HEIC no se aceptan. Tómala desde la app o guárdala como JPG.';
  }
  if (!TIPOS_PERMITIDOS.includes(tipoDelArchivo(archivo.name, archivo.type))) {
    return 'Solo se aceptan archivos PDF, JPG, PNG o WEBP.';
  }
  if (archivo.size <= 0) {
    return 'El archivo está vacío.';
  }
  if (archivo.size > TAMANO_MAXIMO_BYTES) {
    return `El archivo pesa ${formatearTamano(archivo.size)} y el máximo son ${TAMANO_MAXIMO_MB} MB.`;
  }
  return '';
}

/**
 * Cuerpo de POST /examen/solicitar_subida. El tipo y el tamaño son los del archivo: el tamaño queda
 * firmado en la URL, así que el almacenamiento rechaza otro archivo. La cita va completa o no va.
 */
export function armarSolicitudSubida(
  archivo: { name: string; type: string; size: number },
  nombreExamen: string,
  idTipoExamen: number | null,
  fechaExamen: string,
  cita: CitaExamen | null = null
): Record<string, string | number> {
  const cuerpo: Record<string, string | number> = {
    nombre_original: archivo.name,
    nombre_examen: nombreExamen.trim(),
    tipo_mime: tipoDelArchivo(archivo.name, archivo.type),
    tamano_bytes: archivo.size
  };
  if (idTipoExamen !== null) {
    cuerpo['id_tipo_examen'] = idTipoExamen;
  }
  if (fechaExamen) {
    cuerpo['fecha_examen'] = fechaExamen;
  }
  if (cita) {
    cuerpo['id_nutricionista_cita'] = cita.idNutricionista;
    cuerpo['fecha_hora_cita'] = cita.fechaHora;
  }
  return cuerpo;
}

/** Lo que entrega solicitar_subida en `subida`. La url es una credencial: no se registra ni se muestra. */
export type SubidaFirmada = {
  url: string;
  metodo: string;
  encabezados: Record<string, string>;
};

/** Falla del PUT al almacenamiento. Lleva solo el código HTTP (0 si no hubo respuesta), nunca la URL. */
export class ErrorAlmacenamiento extends Error {
  constructor(public readonly status: number) {
    super(status ? `El almacenamiento respondió ${status}.` : 'No hubo respuesta del almacenamiento.');
  }
}

/**
 * Sube el archivo directo al almacenamiento con la URL firmada. Va con fetch, como en la web y en
 * NutriLinkMov: sin token y solo con los encabezados firmados. El cuerpo es el archivo tal cual.
 */
export async function subirAlAlmacenamiento(subida: SubidaFirmada, archivo: Blob): Promise<void> {
  const control = new AbortController();
  const plazo = setTimeout(() => control.abort(), TIEMPO_SUBIDA_MS);
  let respuesta: Response;
  try {
    respuesta = await fetch(subida.url, {
      method: subida.metodo || 'PUT',
      headers: subida.encabezados,
      body: archivo,
      signal: control.signal
    });
  } catch {
    // Sin red, plazo vencido o CORS: el navegador no da más detalle
    throw new ErrorAlmacenamiento(0);
  } finally {
    clearTimeout(plazo);
  }
  if (!respuesta.ok) {
    throw new ErrorAlmacenamiento(respuesta.status);
  }
}

/* ------------------------------- CAPTURA ------------------------------- */

// Como NutriLinkMov: la foto en JPEG con calidad 85 y lado mayor de 2500 px (≈ 210 ppp en una hoja carta),
// suficiente para leerla y lejos del máximo de 5 MB
export const FOTO_CALIDAD = 85;
export const FOTO_LADO_MAXIMO = 2500;

// Páginas por escaneo: más páginas podrían pasar de 5 MB en un solo PDF
export const ESCANEO_PAGINAS_MAXIMAS = 10;

/** 'foto-20261106-1532.jpg': el nombre del archivo capturado en la app, con la hora del teléfono. */
export function nombreDeCaptura(prefijo: string, extension: string, fecha: Date): string {
  const dos = (numero: number) => String(numero).padStart(2, '0');
  const dia = `${fecha.getFullYear()}${dos(fecha.getMonth() + 1)}${dos(fecha.getDate())}`;
  return `${prefijo}-${dia}-${dos(fecha.getHours())}${dos(fecha.getMinutes())}.${extension}`;
}

// Los títulos de la web (examenes.js:117-129)
export function tituloDelError(error: unknown): string {
  const status = error instanceof HttpErrorResponse ? error.status : 0;
  if (status === 403) {
    return 'Sin acceso';
  }
  if (status === 404) {
    return 'No encontrado';
  }
  if (status === 502) {
    return 'Almacenamiento no disponible';
  }
  return 'Error';
}

// La API de exámenes explica cada rechazo en «mensaje», con cualquier código: 403, 404, 409, 422 o 502.
// Sin respuesta de la API, el mensaje de siempre. Nunca trae la URL firmada.
export function mensajeDelExamen(error: unknown, porDefecto: string): string {
  if (error instanceof HttpErrorResponse && error.status > 0) {
    const mensaje = (error.error ?? {})['mensaje'];
    if (typeof mensaje === 'string' && mensaje.trim()) {
      return mensaje;
    }
  }
  return mensajeDeError(error, porDefecto);
}
