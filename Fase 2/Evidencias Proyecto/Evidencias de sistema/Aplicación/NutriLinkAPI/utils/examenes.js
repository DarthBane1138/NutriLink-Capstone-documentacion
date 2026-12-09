const { tipoPermitido } = require('./tiposArchivo.js');

/*
Funciones puras del módulo de exámenes: no tocan la base ni el almacenamiento.
*/

const LARGO_NOMBRE_EXAMEN = 150;
const LARGO_NOMBRE_ORIGINAL = 255;

const LIMITE_LISTADO = 200;
const LISTADO_POR_DEFECTO = 50;

// Tamaño máximo de un examen. Un PDF de laboratorio pesa menos de 2 MB y una foto de
// celular, entre 2 y 5 MB.
const TAMANO_MAXIMO_MB = 5;
const TAMANO_MAXIMO_BYTES = TAMANO_MAXIMO_MB * 1024 * 1024;

const FORMATO_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FORMATO_FECHA = /^\d{4}-\d{2}-\d{2}$/;

// «Hoy» es el día de Chile, no el de UTC: desde las 21:00 (las 20:00 en invierno) el día UTC ya
// es mañana. 'en-CA' entrega el día como AAAA-MM-DD, igual que fecha_examen.
const FORMATO_DIA_CHILE = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Santiago' });

const esTextoUtil = (valor) => typeof valor === 'string' && valor.trim().length > 0;

const esEnteroPositivo = (valor) => Number.isInteger(Number(valor)) && Number(valor) > 0;

const esUuidValido = (valor) => typeof valor === 'string' && FORMATO_UUID.test(valor);

/*
La extensión sale siempre de la lista blanca, nunca del nombre que escribió el cliente: así
nada que venga de afuera puede salirse del prefijo del paciente.
*/
function construirClaveObjeto(idPaciente, uuid, extension) {
  return `examenes/${Number(idPaciente)}/${uuid}.${extension}`;
}

/*
Valida el cuerpo de la solicitud de subida. Devuelve { error } o { datos }.

El tipo y el tamaño se revisan contra lo que declara el cliente, para rechazar temprano y
con un mensaje claro. No es la validación definitiva: esa se hace al confirmar, sobre el
archivo ya subido. El tamaño declarado además queda firmado en la URL, así que el
almacenamiento no acepta un archivo de otro tamaño.
*/
function validarMetadatosSubida(cuerpo = {}) {
  const nombreOriginal = esTextoUtil(cuerpo.nombre_original) ? cuerpo.nombre_original.trim() : null;
  const nombreExamen = esTextoUtil(cuerpo.nombre_examen) ? cuerpo.nombre_examen.trim() : null;

  if (!nombreOriginal) return { error: 'Debe indicar el nombre del archivo.' };
  if (nombreOriginal.length > LARGO_NOMBRE_ORIGINAL) {
    return { error: `El nombre del archivo supera los ${LARGO_NOMBRE_ORIGINAL} caracteres.` };
  }

  if (!nombreExamen) return { error: 'Debe indicar el nombre del examen.' };
  if (nombreExamen.length > LARGO_NOMBRE_EXAMEN) {
    return { error: `El nombre del examen supera los ${LARGO_NOMBRE_EXAMEN} caracteres.` };
  }

  if (!esTextoUtil(cuerpo.tipo_mime)) return { error: 'Debe indicar el tipo de archivo.' };
  const tipo = tipoPermitido(cuerpo.tipo_mime);
  if (!tipo) {
    return { error: 'El tipo de archivo no está permitido. Se aceptan PDF, JPG, PNG y WEBP.' };
  }

  const tamanoBytes = Number(cuerpo.tamano_bytes);
  if (cuerpo.tamano_bytes === undefined || cuerpo.tamano_bytes === null || cuerpo.tamano_bytes === '') {
    return { error: 'Debe indicar el tamaño del archivo en bytes.' };
  }
  if (!Number.isInteger(tamanoBytes) || tamanoBytes <= 0) {
    return { error: 'El tamaño del archivo debe ser un número entero de bytes mayor que cero.' };
  }
  if (tamanoBytes > TAMANO_MAXIMO_BYTES) {
    return { error: `El archivo supera el tamaño máximo de ${TAMANO_MAXIMO_MB} MB.` };
  }

  let idTipoExamen = null;
  if (cuerpo.id_tipo_examen !== undefined && cuerpo.id_tipo_examen !== null) {
    if (!esEnteroPositivo(cuerpo.id_tipo_examen)) {
      return { error: 'El tipo de examen debe ser un número válido.' };
    }
    idTipoExamen = Number(cuerpo.id_tipo_examen);
  }

  let fechaExamen = null;
  if (cuerpo.fecha_examen !== undefined && cuerpo.fecha_examen !== null && cuerpo.fecha_examen !== '') {
    const texto = String(cuerpo.fecha_examen).trim();
    if (!FORMATO_FECHA.test(texto) || Number.isNaN(Date.parse(texto))) {
      return { error: 'La fecha del examen debe tener el formato AAAA-MM-DD.' };
    }
    const hoy = FORMATO_DIA_CHILE.format(new Date());
    if (texto > hoy) {
      return { error: 'La fecha del examen no puede ser futura.' };
    }
    fechaExamen = texto;
  }

  // Los dos datos de la cita van juntos o no van: lo exige ck_examen_cita_completa.
  const vieneNutricionista = cuerpo.id_nutricionista_cita !== undefined && cuerpo.id_nutricionista_cita !== null;
  const vieneFecha = esTextoUtil(cuerpo.fecha_hora_cita);

  let idNutricionistaCita = null;
  let fechaHoraCita = null;

  if (vieneNutricionista !== vieneFecha) {
    return { error: 'Para vincular una atención debe enviar el nutricionista y la fecha de la cita.' };
  }

  if (vieneNutricionista) {
    if (!esEnteroPositivo(cuerpo.id_nutricionista_cita)) {
      return { error: 'El nutricionista de la cita debe ser un número válido.' };
    }
    idNutricionistaCita = Number(cuerpo.id_nutricionista_cita);

    /*
    Se acepta tal como la entrega la agenda, que la serializa con Z
    ("2026-03-20T10:30:00.000Z"). PostgreSQL ignora la zona al convertir a timestamp sin
    zona, así que calza con la cita siempre que el proceso corra en UTC, como en Railway.
    Si la API corre en otra zona, pg desplaza la hora al leerla y la cita no se encuentra:
    ese desfase no se puede corregir acá.
    */
    fechaHoraCita = cuerpo.fecha_hora_cita.trim();
    if (Number.isNaN(Date.parse(fechaHoraCita.replace(' ', 'T')))) {
      return { error: 'La fecha de la cita no es válida.' };
    }
  }

  return {
    datos: {
      nombreOriginal,
      nombreExamen,
      // Forma canónica: "image/jpg" o "text/plain; charset=utf-8" se guardan normalizados.
      tipoMime: tipo.mime,
      extension: tipo.extension,
      tamanoBytes,
      idTipoExamen,
      fechaExamen,
      idNutricionistaCita,
      fechaHoraCita
    }
  };
}

// Acota el listado: sin tope, un cliente podría pedir la tabla entera.
function normalizarPaginacion(consulta = {}) {
  const limiteCrudo = Number(consulta.limite);
  const desplazamientoCrudo = Number(consulta.desplazamiento);

  const limite = Number.isInteger(limiteCrudo) && limiteCrudo > 0
    ? Math.min(limiteCrudo, LIMITE_LISTADO)
    : LISTADO_POR_DEFECTO;

  const desplazamiento = Number.isInteger(desplazamientoCrudo) && desplazamientoCrudo >= 0
    ? desplazamientoCrudo
    : 0;

  return { limite, desplazamiento };
}

module.exports = {
  esUuidValido,
  construirClaveObjeto,
  validarMetadatosSubida,
  normalizarPaginacion,
  LIMITE_LISTADO,
  TAMANO_MAXIMO_MB,
  TAMANO_MAXIMO_BYTES
};
