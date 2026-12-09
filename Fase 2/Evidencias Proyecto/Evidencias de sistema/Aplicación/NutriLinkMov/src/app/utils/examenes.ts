// Exámenes del paciente (lector de exámenes, Paso 11): tipos permitidos, validación del archivo
// y textos de estado. Funciones puras: no llaman a la API.
// Todo lo que viene de la API se muestra con interpolación de Angular, que lo escapa: nunca con
// [innerHTML], porque el nombre del examen lo escribe quien lo sube.

import { HttpErrorResponse } from '@angular/common/http';

/** Examen tal como lo entrega GET /examen/listar (solo los campos que usa la app). */
export interface Examen {
  uuid_examen: string;
  nombre_examen: string;
  nombre_original: string;
  tipo_mime: string;
  tamano_bytes: number | null;
  fecha_examen: string | null;
  fecha_carga: string;
  tipo_examen: string | null;
  estado_archivo: string;
  estado_ocr: string;
  descripcion_estado_ocr: string | null;
  en_cola: boolean;
  requiere_gpu: boolean;
  cargado_por_nutricionista: string | null;
  cargado_por_el_paciente: boolean;
}

// Los mismos que acepta la API (utils/tiposArchivo.js). La API vuelve a revisar los bytes al confirmar.
export const TIPOS_PERMITIDOS = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
export const TAMANO_MAXIMO_MB = 5;
export const TAMANO_MAXIMO_BYTES = TAMANO_MAXIMO_MB * 1024 * 1024;

// Algunos selectores de archivos de Android no informan el tipo: se deduce de la extensión
const TIPO_POR_EXTENSION: Record<string, string> = {
  pdf: 'application/pdf',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp'
};

const ES_HEIC = /^image\/hei[cf]$|\.hei[cf]$/i;

/** Tipo MIME del archivo, con 'image/jpg' normalizado; '' si no se puede saber. */
export function tipoDelArchivo(nombre: string, tipoDeclarado: string): string {
  const tipo = (tipoDeclarado || '').toLowerCase();
  if (tipo) {
    return tipo === 'image/jpg' ? 'image/jpeg' : tipo;
  }
  const extension = (nombre.split('.').pop() || '').toLowerCase();
  return TIPO_POR_EXTENSION[extension] ?? '';
}

/** "340 KB" o "1,2 MB". */
export function formatearTamano(bytes: number | null): string {
  if (!bytes || bytes <= 0) {
    return '';
  }
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toLocaleString('es-CL', { maximumFractionDigits: 1 })} MB`;
}

/**
 * Revisa el archivo antes de pedir la URL de subida, para no gastar una ida y vuelta con la API.
 * Devuelve el mensaje para el paciente, o null si se puede subir.
 */
export function validarArchivo(archivo: { name: string; type: string; size: number } | null): string | null {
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
  return null;
}

/**
 * Cuerpo de POST /examen/solicitar_subida. El tipo y el tamaño son los del archivo que se va a
 * subir: el tamaño queda firmado en la URL, así que el almacenamiento rechaza otro archivo.
 * La app del paciente no vincula citas: no envía id_nutricionista_cita ni fecha_hora_cita.
 */
export function armarSolicitudSubida(
  archivo: { name: string; type: string; size: number },
  nombreExamen: string,
  idTipoExamen: number | null,
  fechaExamen: string
): object {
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
  return cuerpo;
}

/** Lo que entrega solicitar_subida en `subida`. La url es una credencial: no se registra ni se muestra. */
export interface SubidaFirmada {
  url: string;
  metodo: string;
  expira_en_segundos: number;
  encabezados: Record<string, string>;
}

/** Falla del PUT al almacenamiento. Lleva solo el código HTTP (0 si no hubo respuesta), nunca la URL. */
export class ErrorAlmacenamiento extends Error {
  constructor(public readonly status: number) {
    super(status ? `El almacenamiento respondió ${status}.` : 'No hubo respuesta del almacenamiento.');
  }
}

/**
 * Sube el archivo directo al almacenamiento con la URL firmada.
 * Va con fetch y no con HttpClient, igual que en la Web: no lleva Authorization y usa solo los
 * encabezados con que la API firmó la URL. El cuerpo es el archivo tal cual, sin FormData,
 * porque el tamaño también va firmado.
 */
export async function subirAlAlmacenamiento(subida: SubidaFirmada, archivo: Blob): Promise<void> {
  let respuesta: Response;
  try {
    respuesta = await fetch(subida.url, {
      method: subida.metodo || 'PUT',
      headers: subida.encabezados,
      body: archivo
    });
  } catch {
    // Sin red, o el almacenamiento rechazó el origen por CORS: el navegador no da más detalle
    throw new ErrorAlmacenamiento(0);
  }
  if (!respuesta.ok) {
    throw new ErrorAlmacenamiento(respuesta.status);
  }
}

/** Texto y estilo del estado de un examen en la lista. La clase da el color en la página. */
export interface EstadoExamen {
  texto: string;
  clase: string;
  advertencia: boolean;
}

const estado = (texto: string, clase: string, advertencia = false): EstadoExamen => ({ texto, clase, advertencia });

/*
Estado de la lectura, por código y nunca por descripción. Los textos son para el paciente:
la descripción del catálogo está escrita para el nutricionista.
*/
const ESTADOS_LECTURA: Record<string, EstadoExamen> = {
  procesando: estado('Leyendo', 'estado-azul'),
  listo: estado('Leído', 'estado-verde'),
  provisorio: estado('Leído con calidad baja · se volverá a leer', 'estado-naranjo', true),
  calidad_baja: estado('Leído con calidad baja', 'estado-naranjo', true),
  error: estado('No se pudo leer', 'estado-rojo'),
  no_procesable: estado('No se pudo leer el archivo', 'estado-gris')
};

/**
 * Primero el estado de la subida: mientras el archivo no esté confirmado, no hay lectura.
 * Después, el de la lectura, con la relectura pedida (requiere_gpu) cuando corresponde.
 */
export function estadoExamen(examen: Examen): EstadoExamen {
  if (examen.estado_archivo === 'pendiente') {
    return estado('Subida sin confirmar', 'estado-amarillo');
  }
  if (examen.estado_archivo === 'error') {
    return estado('Archivo rechazado', 'estado-rojo');
  }
  if (examen.estado_archivo !== 'confirmado') {
    return estado('Estado desconocido', 'estado-gris');
  }

  const codigo = examen.estado_ocr;

  if (codigo === 'pendiente') {
    return examen.en_cola
      ? estado('En cola de lectura', 'estado-azul')
      : estado('Recibido, pendiente de lectura', 'estado-gris');
  }

  // Una toma del worker de la GPU es un procesando con la marca puesta
  if (codigo === 'procesando' && examen.requiere_gpu) {
    return estado('Releyendo', 'estado-azul');
  }

  const base = ESTADOS_LECTURA[codigo] ?? estado(examen.descripcion_estado_ocr || 'Estado desconocido', 'estado-gris');

  // El provisorio siempre lleva la marca y su texto ya dice que se volverá a leer
  if (examen.requiere_gpu && codigo !== 'provisorio') {
    return { ...base, texto: `${base.texto} · relectura pendiente` };
  }
  return base;
}

/** Ícono del formato del archivo. */
export function iconoFormato(tipoMime: string): string {
  return tipoMime === 'application/pdf' ? 'document-text-outline' : 'image-outline';
}

const ETIQUETAS_FORMATO: Record<string, string> = {
  'application/pdf': 'PDF',
  'image/jpeg': 'JPG',
  'image/png': 'PNG',
  'image/webp': 'WEBP'
};

export function etiquetaFormato(tipoMime: string): string {
  return ETIQUETAS_FORMATO[tipoMime] ?? 'Archivo';
}

export function esImagen(tipoMime: string): boolean {
  return (tipoMime || '').startsWith('image/');
}

/* ------------------------------- CAPTURA ------------------------------- */

// Foto de la cámara: JPEG con calidad 85 y lado mayor de 2500 px (≈ 210 ppp en una hoja carta),
// suficiente para el OCR y lejos del máximo de 5 MB.
export const FOTO_CALIDAD = 85;
export const FOTO_LADO_MAXIMO = 2500;

// Páginas por escaneo. El lector acepta hasta 30, pero el PDF no puede pasar de 5 MB.
export const ESCANEO_PAGINAS_MAXIMAS = 10;

/** 'foto-20261011-1532.jpg': nombre del archivo capturado en la app. */
export function nombreDeCaptura(prefijo: string, extension: string, fecha: Date): string {
  const dos = (numero: number) => String(numero).padStart(2, '0');
  const dia = `${fecha.getFullYear()}${dos(fecha.getMonth() + 1)}${dos(fecha.getDate())}`;
  return `${prefijo}-${dia}-${dos(fecha.getHours())}${dos(fecha.getMinutes())}.${extension}`;
}

/* ------------------------------- DETALLE ------------------------------- */

/** Lo que usa la app de `procesamiento` en GET /examen/markdown. */
export interface ProcesamientoExamen {
  estado?: { codigo?: string; descripcion?: string };
  en_cola?: boolean;
  intentos?: number;
  ultimo_error?: string | null;
  requiere_gpu?: boolean;
}

/** ultimo_error llega como "codigo: mensaje". Si no tiene esa forma, todo es el mensaje. */
export function partirUltimoError(ultimoError: string | null | undefined): { codigo: string; mensaje: string } {
  if (!ultimoError) {
    return { codigo: '', mensaje: '' };
  }
  const partes = String(ultimoError).match(/^([a-z_]+):\s*([\s\S]+)$/);
  return partes ? { codigo: partes[1], mensaje: partes[2] } : { codigo: '', mensaje: String(ultimoError) };
}

/*
Qué hacer según el motivo de no_procesable. El mensaje del Procesador dice qué pasó; esto dice qué
hacer. Son las mismas sugerencias de la Web (nota del Paso 8, sección 4).
*/
const INDICACIONES_NO_PROCESABLE: Record<string, string> = {
  no_parece_examen: 'Revisa que subiste el examen correcto.',
  sin_texto: 'Sube una foto nítida, de frente y con buena luz, o el PDF original.',
  imagen_danada: 'Vuelve a subir la imagen; si se repite, toma la foto de nuevo.',
  pdf_protegido: 'Sube una copia sin contraseña.',
  pdf_danado: 'Descarga o exporta el PDF de nuevo y súbelo.',
  pdf_sin_contenido: 'Revisa que subiste el archivo correcto.',
  demasiadas_paginas: 'Sube solo las páginas del examen.'
};

/**
 * Explicación de la lectura para el paciente, por código del estado. Los errores técnicos no se
 * detallan: el paciente no puede hacer nada con ellos y quien reintenta es el nutricionista.
 */
export function detalleLectura(procesamiento: ProcesamientoExamen): string[] {
  const codigo = procesamiento.estado?.codigo;
  const lineas: string[] = [];

  switch (codigo) {
    case 'pendiente':
      if (!procesamiento.en_cola) {
        lineas.push('Tu nutricionista ya puede verlo. La lectura se hace cuando la pide desde su página.');
      } else if ((procesamiento.intentos ?? 0) > 0) {
        lineas.push('Hubo un problema al leerlo y se volverá a intentar en unos segundos.');
      } else {
        lineas.push('Está en la fila para leerse.');
      }
      break;
    case 'procesando':
      lineas.push(procesamiento.requiere_gpu ? 'Se está volviendo a leer con más precisión.' : 'Se está leyendo.');
      break;
    case 'listo':
      lineas.push('Tu nutricionista ya puede ver la lectura.');
      break;
    case 'provisorio':
    case 'calidad_baja':
      lineas.push('La lectura salió con calidad baja. Tu nutricionista revisará el original.');
      break;
    case 'error':
      lineas.push('No se pudo leer por un problema del servicio de lectura. Tu nutricionista puede intentarlo de nuevo.');
      break;
    case 'no_procesable': {
      const { codigo: motivo, mensaje } = partirUltimoError(procesamiento.ultimo_error);
      const indicacion = INDICACIONES_NO_PROCESABLE[motivo] ?? '';
      lineas.push([mensaje || 'No se pudo leer el archivo.', indicacion].filter(Boolean).join(' '));
      break;
    }
  }

  if (procesamiento.requiere_gpu && codigo !== 'procesando') {
    lineas.push('Se volverá a leer con más precisión.');
  }
  return lineas;
}

/** Qué hacer con un examen cuya subida no terminó. Solo quien lo subió puede eliminarlo. */
export function indicacionSubida(examen: Examen): string {
  if (examen.estado_archivo === 'pendiente') {
    return examen.cargado_por_el_paciente
      ? 'La subida no se terminó de confirmar. Usa «Reintentar confirmación»; si no resulta, elimina el examen y súbelo de nuevo.'
      : 'Tu nutricionista no terminó de subir este archivo.';
  }
  if (examen.estado_archivo === 'error') {
    return examen.cargado_por_el_paciente
      ? 'La subida no se completó o el archivo no se aceptó. Elimina el examen y vuelve a subirlo.'
      : 'Este archivo no se aceptó al subirlo.';
  }
  return '';
}

/** El examen de la lista con el estado más reciente que trajo /markdown. */
export function examenConProcesamiento(examen: Examen, procesamiento: ProcesamientoExamen): Examen {
  return {
    ...examen,
    estado_ocr: procesamiento.estado?.codigo ?? examen.estado_ocr,
    descripcion_estado_ocr: procesamiento.estado?.descripcion ?? examen.descripcion_estado_ocr,
    en_cola: procesamiento.en_cola ?? examen.en_cola,
    requiere_gpu: procesamiento.requiere_gpu ?? examen.requiere_gpu
  };
}

/**
 * Mensaje de la API ({ status, mensaje }) o uno genérico. Sirve para mostrarlo y para el log:
 * nunca trae URL firmadas ni datos clínicos.
 */
export function mensajeDeError(error: unknown, generico: string): string {
  const cuerpo = (error as HttpErrorResponse)?.error;
  return typeof cuerpo?.mensaje === 'string' && cuerpo.mensaje ? cuerpo.mensaje : generico;
}
