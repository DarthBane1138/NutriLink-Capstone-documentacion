/*
Tipos de archivo que acepta el módulo de exámenes, y cómo se reconocen por su contenido.

Solo se aceptan PDF e imágenes: es lo que llega de verdad para un examen, el PDF del
laboratorio o la foto del papel. Documentos de Office y texto plano quedaron fuera a
propósito: no se pueden verificar con la misma certeza y el visor tendría que abrirlos.

La extensión y el tipo que declara el cliente se pueden falsificar; los primeros bytes del
archivo, no. Por eso la decisión final sobre qué se subió se toma acá, mirando el contenido
real, después de que el archivo llegó al almacenamiento.

Función pura: no toca la base ni el almacenamiento.
*/

// Lista blanca. La extensión es la que se usa en la clave del objeto.
const TIPOS_PERMITIDOS = [
  { mime: 'application/pdf', extension: 'pdf', alias: [] },
  { mime: 'image/jpeg', extension: 'jpg', alias: ['image/jpg'] },
  { mime: 'image/png', extension: 'png', alias: [] },
  { mime: 'image/webp', extension: 'webp', alias: [] }
];

const porMime = (mime) => TIPOS_PERMITIDOS.find((t) => t.mime === mime);

/*
Devuelve el tipo permitido que corresponde a lo que declaró el cliente, o null.
Ignora parámetros como "; charset=utf-8" y acepta los alias, pero siempre devuelve la
forma canónica.
*/
function tipoPermitido(mimeDeclarado) {
  const mime = String(mimeDeclarado || '').split(';')[0].trim().toLowerCase();
  return TIPOS_PERMITIDOS.find((t) => t.mime === mime || t.alias.includes(mime)) || null;
}

const FIRMA_PDF = Buffer.from('%PDF-', 'latin1');
const FIRMA_JPG = Buffer.from([0xff, 0xd8, 0xff]);
const FIRMA_PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
// Un WEBP es un contenedor RIFF: "RIFF", cuatro bytes de largo, y después "WEBP".
const FIRMA_RIFF = Buffer.from('RIFF', 'latin1');
const MARCA_WEBP = Buffer.from('WEBP', 'latin1');

// Los lectores de PDF toleran basura antes del encabezado, dentro del primer kilobyte.
const MARGEN_ENCABEZADO_PDF = 1024;

const empiezaCon = (datos, firma) =>
  datos.length >= firma.length && datos.subarray(0, firma.length).equals(firma);

const esWebp = (datos) =>
  datos.length >= 12 && empiezaCon(datos, FIRMA_RIFF) && datos.subarray(8, 12).equals(MARCA_WEBP);

/*
Identifica el tipo real de un archivo a partir de sus primeros bytes.

Devuelve { tipo } con la entrada de la lista blanca, o { tipo: null, motivo } si no es un
tipo permitido.
*/
function detectarTipo(cabecera) {
  const datos = Buffer.isBuffer(cabecera) ? cabecera : Buffer.alloc(0);

  if (empiezaCon(datos, FIRMA_PDF)) return { tipo: porMime('application/pdf') };
  if (empiezaCon(datos, FIRMA_JPG)) return { tipo: porMime('image/jpeg') };
  if (empiezaCon(datos, FIRMA_PNG)) return { tipo: porMime('image/png') };
  if (esWebp(datos)) return { tipo: porMime('image/webp') };

  // La tolerancia del PDF va al final, para que una imagen que menciona %PDF- en sus
  // metadatos no se clasifique como PDF.
  if (datos.subarray(0, MARGEN_ENCABEZADO_PDF).includes(FIRMA_PDF)) {
    return { tipo: porMime('application/pdf') };
  }

  return {
    tipo: null,
    motivo: 'El contenido del archivo no corresponde a ninguno de los tipos permitidos: PDF, JPG, PNG o WEBP.'
  };
}

module.exports = { TIPOS_PERMITIDOS, tipoPermitido, detectarTipo };
