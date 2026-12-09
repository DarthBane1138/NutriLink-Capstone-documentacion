const crypto = require('node:crypto');
const {
  PutObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  DeleteObjectCommand
} = require('@aws-sdk/client-s3');
const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');

const cliente = require('./r2.js');
const {
  R2_BUCKET,
  R2_EXPIRACION_SUBIDA_MIN,
  R2_EXPIRACION_DESCARGA_MIN
} = require('../config.js');

/*
Este módulo habla S3 estándar: no sabe que el proveedor es R2. Esa decisión vive
solo en storage/r2.js, de donde recibe el cliente ya configurado.

Las URLs firmadas son credenciales: quien las tiene, accede al archivo. Por eso
duran minutos y nunca se escriben en un log. registrarErrorAlmacenamiento existe
justamente para no caer en la tentación de imprimir el error completo, que las
incluye.
*/

// Cuántos bytes del inicio se conservan para reconocer el tipo del archivo. Con PDF e
// imágenes basta y sobra: la firma más larga son 12 bytes y el PDF se tolera hasta el
// primer kilobyte.
const BYTES_CABECERA = 4096;

const TIPOS_QUE_SE_MUESTRAN = ['application/pdf'];

const minutosASegundos = (minutos) => Math.round(minutos * 60);

// Imprime solo lo justo para diagnosticar. Nunca el error completo: arrastra la URL firmada.
function registrarErrorAlmacenamiento(contexto, error) {
  console.error(
    `Error de almacenamiento (${contexto}):`,
    error?.name || 'desconocido',
    error?.$metadata?.httpStatusCode || ''
  );
}

/*
Devuelve la URL para que el cliente suba el archivo con PUT.

El tamaño SÍ queda firmado: la URL solo sirve para subir un archivo de exactamente esa
cantidad de bytes, y el almacenamiento rechaza cualquier otro. Así un archivo que supera
el límite nunca llega al bucket. El cliente no tiene que enviar el tamaño a mano: el
navegador pone Content-Length solo, con el tamaño real del archivo.

El tipo declarado, en cambio, NO queda firmado. El presigner excluye content-type de la
firma a propósito, así que el cliente puede subir con cualquier tipo y la URL sigue
siendo válida. Sirve para que se guarde el tipo correcto, no como restricción: lo que
realmente se subió se verifica al confirmar, por su contenido.
*/
async function firmarSubida({ clave, tipoMime, tamanoBytes }) {
  // Un tamaño inválido acá es un error de programación: el router ya lo validó.
  if (!Number.isInteger(tamanoBytes) || tamanoBytes <= 0) {
    throw new TypeError('firmarSubida necesita el tamaño del archivo en bytes.');
  }

  const comando = new PutObjectCommand({
    Bucket: R2_BUCKET,
    Key: clave,
    ContentType: tipoMime,
    ContentLength: tamanoBytes
  });

  const expiraEnSegundos = minutosASegundos(R2_EXPIRACION_SUBIDA_MIN);
  const url = await getSignedUrl(cliente, comando, { expiresIn: expiraEnSegundos });

  return { url, expiraEnSegundos, encabezados: { 'Content-Type': tipoMime } };
}

// Quita lo que rompería el encabezado Content-Disposition o permitiría inyectar otro.
function sanearNombreDescarga(nombre) {
  const limpio = String(nombre || '')
    .replace(/[\r\n"\\]/g, '')
    .trim();

  return limpio.slice(0, 200) || 'examen';
}

/*
Devuelve la URL para descargar el archivo.

Se fuerza el tipo con el que se sirve la respuesta y se obliga a descargar todo lo que
no sea PDF o imagen: así un archivo con contenido HTML no se ejecuta en el dominio del
almacenamiento.
*/
async function firmarDescarga({ clave, tipoMime, nombreOriginal }) {
  const seMuestra =
    TIPOS_QUE_SE_MUESTRAN.includes(tipoMime) || String(tipoMime || '').startsWith('image/');
  const disposicion = seMuestra ? 'inline' : 'attachment';

  const comando = new GetObjectCommand({
    Bucket: R2_BUCKET,
    Key: clave,
    ResponseContentType: tipoMime,
    ResponseContentDisposition: `${disposicion}; filename="${sanearNombreDescarga(nombreOriginal)}"`
  });

  const expiraEnSegundos = minutosASegundos(R2_EXPIRACION_DESCARGA_MIN);
  const url = await getSignedUrl(cliente, comando, { expiresIn: expiraEnSegundos });

  return { url, expiraEnSegundos };
}

/*
Lee los datos del objeto sin descargarlo. Es la fuente de verdad sobre lo que el
cliente subió de verdad, a diferencia de lo que declaró al pedir la URL.

Si el objeto no existe devuelve { existe: false } en vez de lanzar: que el cliente
todavía no haya subido es un caso esperable, no un error del servidor.
*/
async function obtenerMetadatosObjeto({ clave }) {
  try {
    const respuesta = await cliente.send(
      new HeadObjectCommand({ Bucket: R2_BUCKET, Key: clave })
    );

    return {
      existe: true,
      tamanoBytes: Number(respuesta.ContentLength),
      tipoMime: respuesta.ContentType || null,
      etag: respuesta.ETag || null,
      fechaModificacion: respuesta.LastModified || null
    };
  } catch (error) {
    if (error?.name === 'NotFound' || error?.$metadata?.httpStatusCode === 404) {
      return { existe: false };
    }

    registrarErrorAlmacenamiento('obtenerMetadatosObjeto', error);
    throw error;
  }
}

/*
Lee el objeto completo una sola vez, por partes y sin cargarlo entero en memoria, y
devuelve dos cosas: su SHA-256 y sus primeros bytes, que es de donde se reconoce el tipo
real del archivo.

Se llama solo después de comprobar el tamaño contra el límite, así que la lectura siempre
está acotada.
*/
async function leerHashYCabecera({ clave }) {
  try {
    const respuesta = await cliente.send(
      new GetObjectCommand({ Bucket: R2_BUCKET, Key: clave })
    );

    const hash = crypto.createHash('sha256');
    const partesCabecera = [];
    let bytesCabecera = 0;

    for await (const parte of respuesta.Body) {
      hash.update(parte);

      // Las partes llegan del tamaño que decida la red: se juntan hasta completar la cabecera.
      if (bytesCabecera < BYTES_CABECERA) {
        const falta = BYTES_CABECERA - bytesCabecera;
        const trozo = Buffer.from(parte.subarray(0, falta));
        partesCabecera.push(trozo);
        bytesCabecera += trozo.length;
      }
    }

    return { hash: hash.digest('hex'), cabecera: Buffer.concat(partesCabecera) };
  } catch (error) {
    registrarErrorAlmacenamiento('leerHashYCabecera', error);
    throw error;
  }
}

/*
Borra un objeto del almacenamiento. Se usa con los archivos rechazados al confirmar, para
que no queden en el bucket algo que no pasó la validación.
*/
async function eliminarObjeto({ clave }) {
  try {
    await cliente.send(new DeleteObjectCommand({ Bucket: R2_BUCKET, Key: clave }));
  } catch (error) {
    registrarErrorAlmacenamiento('eliminarObjeto', error);
    throw error;
  }
}

module.exports = {
  // Nombre del bucket, para guardarlo en la fila del examen sin que el router lea la configuración del proveedor.
  BUCKET: R2_BUCKET,
  firmarSubida,
  firmarDescarga,
  obtenerMetadatosObjeto,
  leerHashYCabecera,
  eliminarObjeto,
  registrarErrorAlmacenamiento
};
