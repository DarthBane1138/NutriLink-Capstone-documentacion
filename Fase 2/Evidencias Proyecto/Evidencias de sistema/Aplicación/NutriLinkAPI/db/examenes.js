const pool = require('./db.js');

/*
Todo el SQL del módulo de exámenes vive acá.

Es la excepción a la convención del proyecto: el resto de los módulos llama a funciones
fn_* de PostgreSQL, pero el módulo de exámenes no tiene ninguna. Se decidió mantener el
SQL en Node porque la secuencia real mezcla base de datos y almacenamiento (validar,
insertar, firmar contra R2, confirmar), y esa parte no puede vivir en plpgsql. Tenerlo
todo en un archivo deja la decisión reversible: si algún día se lleva a la base, se
reescribe este archivo y el router no se entera.

Los estados se buscan por su columna 'codigo', nunca por id: es lo que dice el comentario
de la migración y evita que una renumeración rompa la API.

La cola del lector de exámenes está al final, en su propia sección, y después la del resumen.
*/

// Estados del archivo (examen_estado_archivo).
const ESTADO = {
  PENDIENTE: 'pendiente',
  CONFIRMADO: 'confirmado',
  ERROR: 'error'
};

// Estados del procesamiento (examen_estado_ocr). Repiten 'pendiente' y 'error' del archivo,
// pero son otro catálogo: un examen puede tener el archivo confirmado y el procesamiento en error.
const ESTADO_OCR = {
  PENDIENTE: 'pendiente',
  PROCESANDO: 'procesando',
  ERROR: 'error',
  LISTO: 'listo',
  PROVISORIO: 'provisorio',
  CALIDAD_BAJA: 'calidad_baja',
  NO_PROCESABLE: 'no_procesable'
};

// pg entrega bigint como string para no perder precisión; acá siempre cabe en un Number.
const aNumero = (valor) => (valor === null || valor === undefined ? null : Number(valor));

function normalizarExamen(fila) {
  if (!fila) return null;
  return { ...fila, tamano_bytes: aNumero(fila.tamano_bytes) };
}

// Catálogo para poblar el formulario. Los 'otro' quedan al final, no en medio del listado.
async function listarTiposExamen() {
  const { rows } = await pool.query(
    `SELECT id_tipo_examen, codigo, descripcion
       FROM examen_tipo
      ORDER BY id_tipo_examen;`
  );
  return rows;
}

async function existeTipoExamen(idTipoExamen) {
  const { rowCount } = await pool.query(
    `SELECT 1 FROM examen_tipo WHERE id_tipo_examen = $1;`,
    [idTipoExamen]
  );
  return rowCount > 0;
}

/*
Devuelve el estado de la cita, o null si esa cita no existe para ese paciente.

Se consulta antes de insertar para no depender de que explote la clave foránea compuesta:
un 23503 no distingue entre "la cita no existe" y "la fecha llegó desfasada por zona
horaria". El cast explícito a timestamp evita justamente ese desfase.
*/
async function obtenerEstadoCita({ idPaciente, idNutricionistaCita, fechaHoraCita }) {
  const { rows } = await pool.query(
    `SELECT estado
       FROM cita
      WHERE paciente_id_paciente = $1
        AND nutricionista_id_nutricionista = $2
        AND fecha_hora = $3::timestamp;`,
    [idPaciente, idNutricionistaCita, fechaHoraCita]
  );
  return rows[0]?.estado ?? null;
}

/*
Inserta la fila en estado pendiente. Los estados y las fechas quedan en sus valores por
defecto (pendiente, pendiente, CURRENT_TIMESTAMP).

El uuid se pasa explícito en vez de dejarlo al DEFAULT de la tabla porque la clave del
objeto se construye con ese mismo valor antes del insert.
*/
async function crearExamenPendiente(datos) {
  const { rows } = await pool.query(
    `INSERT INTO examen (
        id_paciente, uuid_examen, clave_objeto, bucket,
        nombre_original, nombre_examen, id_tipo_examen, tipo_mime, fecha_examen,
        id_nutricionista_cita, fecha_hora_cita,
        id_nutricionista_carga, id_paciente_carga
     ) VALUES (
        $1, $2::uuid, $3, $4,
        $5, $6, $7, $8, $9::date,
        $10, $11::timestamp,
        $12, $13
     )
     RETURNING id_examen, uuid_examen, clave_objeto, id_estado_archivo, fecha_carga;`,
    [
      datos.idPaciente,
      datos.uuid,
      datos.claveObjeto,
      datos.bucket,
      datos.nombreOriginal,
      datos.nombreExamen,
      datos.idTipoExamen,
      datos.tipoMime,
      datos.fechaExamen,
      datos.idNutricionistaCita,
      datos.fechaHoraCita,
      datos.idNutricionistaCarga,
      datos.idPacienteCarga
    ]
  );
  return rows[0];
}

/*
Busca por (uuid, paciente): un uuid válido de otro paciente no devuelve nada, así que
el endpoint responde 404 sin confirmar que ese examen existe.

Trae también el estado del procesamiento, que usan las reglas de la cola y la consulta del
Markdown. Los endpoints arman su respuesta campo por campo, así que ninguno lo expone sin
querer.
*/
async function obtenerExamenPorUuid({ idPaciente, uuid }) {
  const { rows } = await pool.query(
    `SELECT e.id_examen, e.uuid_examen, e.clave_objeto, e.bucket,
            e.nombre_original, e.nombre_examen, e.tipo_mime, e.tamano_bytes,
            e.hash_sha256, e.id_estado_archivo, ea.codigo AS estado_archivo,
            e.id_nutricionista_carga, e.id_paciente_carga,
            e.fecha_carga, e.fecha_actualizacion,
            eo.codigo AS estado_ocr, eo.descripcion AS descripcion_estado_ocr,
            e.fecha_encolado, e.intentos_procesamiento, e.ultimo_error,
            e.fecha_inicio_procesamiento, e.fecha_fin_procesamiento,
            e.requiere_gpu, e.fecha_solicitud_gpu
       FROM examen e
       JOIN examen_estado_archivo ea ON ea.id_estado_archivo = e.id_estado_archivo
       JOIN examen_estado_ocr eo ON eo.id_estado_ocr = e.id_estado_ocr
      WHERE e.uuid_examen = $1::uuid
        AND e.id_paciente = $2
        AND e.eliminado = false;`,
    [uuid, idPaciente]
  );
  return normalizarExamen(rows[0]);
}

/*
Versión vigente del Markdown, con su aviso de calidad: la de mayor número. Devuelve null si
el examen todavía no tiene ninguna.

pg entrega calidad como texto porque es numeric; se convierte acá, igual que tamano_bytes.
*/
async function obtenerVersionVigente({ idExamen }) {
  const { rows } = await pool.query(
    `SELECT v.numero_version, v.contenido_markdown, v.tipo_documento, v.ruta, v.calidad, v.motor,
            v.fecha_creacion, a.codigo AS aviso, a.descripcion AS texto_aviso
       FROM examen_version_markdown v
       JOIN examen_aviso_calidad a ON a.id_aviso_calidad = v.id_aviso_calidad
      WHERE v.id_examen = $1
      ORDER BY v.numero_version DESC
      LIMIT 1;`,
    [idExamen]
  );
  if (!rows[0]) return null;
  return { ...rows[0], calidad: aNumero(rows[0].calidad) };
}

/*
Pasa el examen a confirmado con los datos reales del objeto.

El AND sobre el estado pendiente hace la transición atómica: si dos confirmaciones llegan
a la vez, la segunda actualiza cero filas y el endpoint la resuelve como repetida en vez
de pisar los datos.

El tipo se sobrescribe con el que se detectó por el contenido del archivo: el declarado al
pedir la URL no viaja firmado, así que no es confiable.
*/
async function confirmarExamen({ idExamen, tamanoBytes, hashSha256, tipoMime }) {
  const { rows } = await pool.query(
    `UPDATE examen
        SET id_estado_archivo = (SELECT id_estado_archivo FROM examen_estado_archivo WHERE codigo = $5),
            tamano_bytes = $2,
            hash_sha256 = $3,
            tipo_mime = COALESCE($4, tipo_mime),
            fecha_actualizacion = CURRENT_TIMESTAMP
      WHERE id_examen = $1
        AND id_estado_archivo = (SELECT id_estado_archivo FROM examen_estado_archivo WHERE codigo = $6)
      RETURNING id_examen, uuid_examen, tipo_mime, tamano_bytes, hash_sha256, fecha_actualizacion;`,
    [idExamen, tamanoBytes, hashSha256, tipoMime, ESTADO.CONFIRMADO, ESTADO.PENDIENTE]
  );
  return normalizarExamen(rows[0]);
}

// Se usa cuando el objeto subido es inservible (vacío) o cuando falla la firma después
// de insertar. Deja la fila fuera del circuito sin borrarla, para poder auditarla.
async function marcarExamenEnError({ idExamen }) {
  const { rows } = await pool.query(
    `UPDATE examen
        SET id_estado_archivo = (SELECT id_estado_archivo FROM examen_estado_archivo WHERE codigo = $2),
            fecha_actualizacion = CURRENT_TIMESTAMP
      WHERE id_examen = $1
      RETURNING id_examen, uuid_examen;`,
    [idExamen, ESTADO.ERROR]
  );
  return rows[0] ?? null;
}

/*
Listado del paciente. Devuelve los códigos de los catálogos, no sus ids, y nunca la clave
del objeto: es detalle interno y no le sirve a ningún cliente sin credenciales.

El orden calza con idx_examen_paciente_fecha. El nombre del profesional se resuelve acá
con COALESCE para no repetir la etiqueta en los tres clientes.

en_cola se calcula acá con la misma regla de estaEnCola(), para no exponer fecha_encolado:
distingue "en cola" de "sin procesar", que comparten el estado pendiente. requiere_gpu es la marca
"requiere GPU", para que la lista distinga un examen listo con la relectura pedida. ultimo_error
("codigo: mensaje") es el motivo del estado, el mismo de /markdown, para que una lista lo muestre sin
consultar cada examen (Paso 13: la app del paciente).

fecha_hora_cita es la hora de la cita, en hora de Chile: va como texto sin Z, para que el cliente no
la convierta como si fuera UTC. fecha_carga y fecha_actualizacion son instantes y van con Z.
*/
async function listarExamenesPaciente({ idPaciente, limite, desplazamiento }) {
  const { rows } = await pool.query(
    `SELECT e.uuid_examen, e.nombre_examen, e.nombre_original, e.tipo_mime,
            e.tamano_bytes, e.fecha_examen, e.fecha_carga, e.fecha_actualizacion,
            t.codigo AS codigo_tipo_examen, t.descripcion AS tipo_examen,
            ea.codigo AS estado_archivo, eo.codigo AS estado_ocr,
            eo.descripcion AS descripcion_estado_ocr,
            (eo.codigo = $4 AND e.fecha_encolado IS NOT NULL) AS en_cola,
            e.requiere_gpu, e.ultimo_error,
            e.id_nutricionista_cita,
            to_char(e.fecha_hora_cita, 'YYYY-MM-DD"T"HH24:MI:SS') AS fecha_hora_cita,
            CASE WHEN e.id_nutricionista_carga IS NULL THEN NULL
                 ELSE COALESCE(n.primer_nombre || ' ' || n.apellido_paterno,
                               'Profesional dado de baja')
            END AS cargado_por_nutricionista,
            e.id_paciente_carga IS NOT NULL AS cargado_por_el_paciente
       FROM examen e
       JOIN examen_estado_archivo ea ON ea.id_estado_archivo = e.id_estado_archivo
       JOIN examen_estado_ocr eo ON eo.id_estado_ocr = e.id_estado_ocr
       LEFT JOIN examen_tipo t ON t.id_tipo_examen = e.id_tipo_examen
       LEFT JOIN nutricionista n ON n.id_nutricionista = e.id_nutricionista_carga
      WHERE e.id_paciente = $1
        AND e.eliminado = false
      ORDER BY e.fecha_examen DESC NULLS LAST, e.fecha_carga DESC
      LIMIT $2 OFFSET $3;`,
    [idPaciente, limite, desplazamiento, ESTADO_OCR.PENDIENTE]
  );
  return rows.map(normalizarExamen);
}

/*
Borrado lógico. El archivo sigue en el almacenamiento: acá solo se marca la fila.

La marca y la fecha se escriben juntas porque ck_examen_eliminado_coherente exige que
vayan de la mano. El AND sobre eliminado hace que repetir la llamada no cambie la fecha.
*/
async function eliminarExamen({ idExamen }) {
  const { rows } = await pool.query(
    `UPDATE examen
        SET eliminado = true,
            fecha_eliminacion = CURRENT_TIMESTAMP,
            fecha_actualizacion = CURRENT_TIMESTAMP
      WHERE id_examen = $1
        AND eliminado = false
      RETURNING uuid_examen, fecha_eliminacion;`,
    [idExamen]
  );
  return rows[0] ?? null;
}

/*
Cola del lector de exámenes.

La cola es el propio examen: está en cola cuando su procesamiento está pendiente y tiene
fecha_encolado. El resto de la API cambia el estado de procesamiento solo con las funciones
de esta sección; si algún día la carga pide una cola dedicada, se reemplaza esta sección y
nada más. La cola de la GPU, la del worker del PC, va más abajo, después de tomarSiguiente().

El SQL sale de las consultas de referencia de la BD (lector_examenes_bd.md, en Nutrilink_BD),
probadas en Railway. Las fechas se fijan con CURRENT_TIMESTAMP, como en el resto del esquema,
y cada UPDATE fija fecha_actualizacion porque la tabla no tiene triggers.
*/

// Intentos por ronda. La ronda empieza al encolar; al agotarlos, el examen queda en error y
// solo vuelve a la cola si alguien pide procesarlo de nuevo.
const MAX_INTENTOS = 3;

/*
Reglas de la cola. Reciben una fila con estado_archivo, estado_ocr y fecha_encolado.

Un examen pendiente sin fecha de encolado es uno que nadie ha pedido procesar: en el modo a
pedido, subirlo no lo encola. Procesar se permite con el archivo confirmado, en error o en
pendiente fuera de la cola; encolar() exige lo mismo en su WHERE.
*/
function estaEnCola(examen) {
  return examen.estado_ocr === ESTADO_OCR.PENDIENTE && examen.fecha_encolado !== null;
}

function puedeEncolar(examen) {
  if (examen.estado_archivo !== ESTADO.CONFIRMADO) return false;
  if (examen.estado_ocr === ESTADO_OCR.ERROR) return true;
  return examen.estado_ocr === ESTADO_OCR.PENDIENTE && examen.fecha_encolado === null;
}

// Avisos de una versión que releyó la GPU (examen_aviso_calidad), con buen resultado o con calidad
// baja. Una versión así no se vuelve a pedir (ver puedePedirGpu).
const AVISO_GPU_CALIDAD_BAJA = 'gpu_calidad_baja';
const AVISOS_DE_LA_GPU = ['gpu', AVISO_GPU_CALIDAD_BAJA];

// Estados desde los que se puede pedir la GPU: los que ya tienen una lectura que repetir.
const ESTADOS_PEDIR_GPU = [ESTADO_OCR.LISTO, ESTADO_OCR.CALIDAD_BAJA];

/*
Pedir la GPU (nota del Paso 1, sección 6): se permite con el archivo confirmado y sin la marca
puesta, en listo o calidad_baja, salvo que la versión vigente ya sea de la GPU. El worker relee con
el mismo modelo, los mismos umbrales y sin muestreo, así que repetirlo daría el mismo resultado y
solo agregaría otra versión (nota del Paso 10). Un calidad_baja cuya vigente sigue siendo la de la
CPU, de un provisorio cuya relectura falló del todo, sí se puede pedir otra vez: la GPU nunca lo
leyó. provisorio ya viene marcado; pendiente, procesando y error todavía no tienen una lectura que
repetir, y no_procesable no tiene versión. pedirGpu() exige lo mismo en su WHERE.

Recibe la fila del examen (con requiere_gpu) y su versión vigente, o null si no tiene.
*/
function puedePedirGpu(examen, version) {
  if (examen.estado_archivo !== ESTADO.CONFIRMADO || examen.requiere_gpu) return false;
  if (!ESTADOS_PEDIR_GPU.includes(examen.estado_ocr)) return false;
  return version !== null && !AVISOS_DE_LA_GPU.includes(version.aviso);
}

/*
Pone el examen en la cola y abre una ronda nueva: intentos en 0 y sin el error anterior.

Las condiciones van en el WHERE para que la transición sea atómica: si el examen cambió de
estado después de que el router lo leyó, no se actualiza nada y devuelve null. A diferencia
del SQL de referencia, no reencola un examen que ya está en cola: un doble clic no le
reinicia la ronda ni le quita su lugar.
*/
async function encolar({ idExamen }) {
  const { rows } = await pool.query(
    `UPDATE examen
        SET id_estado_ocr = (SELECT id_estado_ocr FROM examen_estado_ocr WHERE codigo = $2),
            fecha_encolado = CURRENT_TIMESTAMP,
            intentos_procesamiento = 0,
            ultimo_error = NULL,
            fecha_actualizacion = CURRENT_TIMESTAMP
      WHERE id_examen = $1
        AND eliminado = false
        AND id_estado_archivo = (SELECT id_estado_archivo FROM examen_estado_archivo WHERE codigo = $3)
        AND (id_estado_ocr = (SELECT id_estado_ocr FROM examen_estado_ocr WHERE codigo = $4)
             OR (id_estado_ocr = (SELECT id_estado_ocr FROM examen_estado_ocr WHERE codigo = $2)
                 AND fecha_encolado IS NULL))
      RETURNING id_examen, fecha_encolado;`,
    [idExamen, ESTADO_OCR.PENDIENTE, ESTADO.CONFIRMADO, ESTADO_OCR.ERROR]
  );
  return rows[0] ?? null;
}

/*
Pone la marca "requiere GPU" a pedido del nutricionista. El estado no cambia: el examen sigue
mostrando su versión vigente hasta que el worker de la GPU deje una nueva. Abre la ronda de la GPU
como encolar() abre la de la CPU: intentos en 0 y sin el error anterior, que puede ser el de una
relectura que falló. La fecha ordena esa cola.

Como encolar(), lleva la regla de puedePedirGpu() en el WHERE para que la transición sea
atómica: si el examen cambió o ya tenía la marca, no actualiza nada y devuelve null. Así un
doble clic no le cambia la fecha ni su lugar en la cola de la GPU. Sin versión, el aviso vigente
es NULL, la comparación también, y no se actualiza nada, como en puedePedirGpu().
*/
async function pedirGpu({ idExamen }) {
  const { rows } = await pool.query(
    `UPDATE examen
        SET requiere_gpu = true,
            fecha_solicitud_gpu = CURRENT_TIMESTAMP,
            intentos_procesamiento = 0,
            ultimo_error = NULL,
            fecha_actualizacion = CURRENT_TIMESTAMP
      WHERE id_examen = $1
        AND eliminado = false
        AND requiere_gpu = false
        AND id_estado_archivo = (SELECT id_estado_archivo FROM examen_estado_archivo WHERE codigo = $2)
        AND id_estado_ocr IN (SELECT id_estado_ocr FROM examen_estado_ocr WHERE codigo = ANY($3::text[]))
        AND (SELECT a.codigo
               FROM examen_version_markdown v
               JOIN examen_aviso_calidad a ON a.id_aviso_calidad = v.id_aviso_calidad
              WHERE v.id_examen = examen.id_examen
              ORDER BY v.numero_version DESC
              LIMIT 1) <> ALL($4::text[])
      RETURNING id_examen, requiere_gpu, fecha_solicitud_gpu;`,
    [idExamen, ESTADO.CONFIRMADO, ESTADOS_PEDIR_GPU, AVISOS_DE_LA_GPU]
  );
  return rows[0] ?? null;
}

/*
Modo automático: la opción global de examen_configuracion, una sola fila con id 1. Encendido,
cada subida confirmada entra sola a la cola; apagado, un examen se procesa solo a pedido. Lo
enciende y apaga Patricio con un UPDATE en la base: la API solo lo lee.

Si la fila faltara, cuenta como apagado: un problema en la base deja el modo a pedido.
*/
async function obtenerModoAutomatico() {
  const { rows } = await pool.query(
    `SELECT modo_automatico, fecha_actualizacion
       FROM examen_configuracion
      WHERE id_configuracion = 1;`
  );
  return {
    activo: rows[0]?.modo_automatico === true,
    fecha_actualizacion: rows[0]?.fecha_actualizacion ?? null
  };
}

/*
Toma el examen más antiguo de la cola, lo pasa a procesando y le suma un intento.

Es atómica: FOR UPDATE SKIP LOCKED hace que dos tomas simultáneas nunca se lleven el mismo
examen, aunque vengan de instancias distintas de la API (la local y la de Railway comparten
la base). Devuelve null si la cola está vacía.
*/
async function tomarSiguiente() {
  const { rows } = await pool.query(
    `UPDATE examen
        SET id_estado_ocr = (SELECT id_estado_ocr FROM examen_estado_ocr WHERE codigo = $1),
            intentos_procesamiento = intentos_procesamiento + 1,
            fecha_inicio_procesamiento = CURRENT_TIMESTAMP,
            fecha_fin_procesamiento = NULL,
            fecha_actualizacion = CURRENT_TIMESTAMP
      WHERE id_examen = (SELECT id_examen
                           FROM examen
                          WHERE id_estado_ocr = (SELECT id_estado_ocr FROM examen_estado_ocr WHERE codigo = $2)
                            AND fecha_encolado IS NOT NULL
                            AND eliminado = false
                          ORDER BY fecha_encolado
                          LIMIT 1
                          FOR UPDATE SKIP LOCKED)
      RETURNING id_examen, uuid_examen, clave_objeto, tipo_mime, intentos_procesamiento;`,
    [ESTADO_OCR.PROCESANDO, ESTADO_OCR.PENDIENTE]
  );
  return rows[0] ?? null;
}

/*
Cola de la GPU: los exámenes con la marca "requiere GPU" que ya tienen una lectura, en listo,
provisorio o calidad_baja. La toma el worker del PC por los endpoints de routes/workerGpu.js.

Nunca se cruza con la cola de la CPU, que solo toma pendientes: la de la GPU solo toma estados
finales con versión, y una toma de la GPU que se cierra sin versión nueva vuelve a uno de esos
estados, nunca a pendiente (ver estadoTrasGpuSinVersion).

Mientras el worker trabaja, el examen está en procesando y conserva la marca. Una toma de la CPU
nunca la tiene, porque ningún pendiente lleva la marca: es lo que distingue una toma de la otra al
cerrarla y al liberar las colgadas.
*/
const ESTADOS_COLA_GPU = [ESTADO_OCR.LISTO, ESTADO_OCR.PROVISORIO, ESTADO_OCR.CALIDAD_BAJA];

// Avisos de la versión vigente que deciden a qué estado vuelve un examen de la GPU: este, el del
// provisorio de la CPU, y AVISO_GPU_CALIDAD_BAJA, definido arriba junto a puedePedirGpu().
const AVISO_CALIDAD_BAJA_PENDIENTE = 'calidad_baja_pendiente';

// Cómo se cierra una toma de la GPU que no deja versión nueva.
const CIERRE_GPU = {
  REINTENTO: 'reintento',
  DEFINITIVO: 'definitivo',
  NO_PROCESABLE: 'no_procesable'
};

/*
Si la toma que el worker devuelve sigue vigente: el examen está en procesando, con la marca, y con
el intento con que lo tomó. Recibe la fila de obtenerExamenParaWorker().
*/
function tomaGpuVigente(examen, intento) {
  return examen.estado_ocr === ESTADO_OCR.PROCESANDO &&
    examen.requiere_gpu === true &&
    examen.intentos_procesamiento === intento;
}

/*
Toma el examen marcado más antiguo, por fecha_solicitud_gpu, lo pasa a procesando y le suma un
intento. Es atómica, como tomarSiguiente(). La versión vigente no se toca: la Web la sigue
mostrando mientras el worker trabaja. Devuelve null si la cola está vacía.

Los estados se filtran con una subconsulta y no con un JOIN, para que FOR UPDATE bloquee solo la
fila del examen y no la del catálogo.
*/
async function tomarSiguienteGpu() {
  const { rows } = await pool.query(
    `UPDATE examen
        SET id_estado_ocr = (SELECT id_estado_ocr FROM examen_estado_ocr WHERE codigo = $1),
            intentos_procesamiento = intentos_procesamiento + 1,
            fecha_inicio_procesamiento = CURRENT_TIMESTAMP,
            fecha_fin_procesamiento = NULL,
            fecha_actualizacion = CURRENT_TIMESTAMP
      WHERE id_examen = (SELECT id_examen
                           FROM examen
                          WHERE requiere_gpu = true
                            AND eliminado = false
                            AND id_estado_archivo = (SELECT id_estado_archivo FROM examen_estado_archivo WHERE codigo = $2)
                            AND id_estado_ocr IN (SELECT id_estado_ocr FROM examen_estado_ocr WHERE codigo = ANY($3::text[]))
                          ORDER BY fecha_solicitud_gpu
                          LIMIT 1
                          FOR UPDATE SKIP LOCKED)
      RETURNING id_examen, uuid_examen, nombre_examen, clave_objeto, tipo_mime, tamano_bytes,
                intentos_procesamiento;`,
    [ESTADO_OCR.PROCESANDO, ESTADO.CONFIRMADO, ESTADOS_COLA_GPU]
  );
  return normalizarExamen(rows[0]);
}

// Cuántos exámenes esperan a la GPU y cuántos está releyendo el worker. Sin ids: es para el log.
async function contarColaGpu() {
  const { rows } = await pool.query(
    `SELECT count(*) FILTER (WHERE eo.codigo = ANY($1::text[])) AS en_espera,
            count(*) FILTER (WHERE eo.codigo = $2) AS procesando
       FROM examen e
       JOIN examen_estado_ocr eo ON eo.id_estado_ocr = e.id_estado_ocr
      WHERE e.requiere_gpu = true
        AND e.eliminado = false
        AND e.id_estado_archivo = (SELECT id_estado_archivo FROM examen_estado_archivo WHERE codigo = $3);`,
    [ESTADOS_COLA_GPU, ESTADO_OCR.PROCESANDO, ESTADO.CONFIRMADO]
  );
  return { en_espera: aNumero(rows[0].en_espera), procesando: aNumero(rows[0].procesando) };
}

/*
Busca un examen por su uuid para el worker, que no conoce al paciente. Trae solo lo que hace falta
para saber si la toma que devuelve sigue vigente y cómo quedó después de cerrarla; ultimo_error
dice si el resultado no se pudo guardar. Devuelve null si no existe o está eliminado.
*/
async function obtenerExamenParaWorker({ uuid }) {
  const { rows } = await pool.query(
    `SELECT e.id_examen, e.uuid_examen, eo.codigo AS estado_ocr, e.requiere_gpu, e.intentos_procesamiento,
            e.ultimo_error
       FROM examen e
       JOIN examen_estado_ocr eo ON eo.id_estado_ocr = e.id_estado_ocr
      WHERE e.uuid_examen = $1::uuid
        AND e.eliminado = false;`,
    [uuid]
  );
  return rows[0] ?? null;
}

/*
Cierres de una toma: completar() con un resultado y fallar() con un error. Los dos reciben la toma,
{ idExamen, intento, gpu }, y devuelven el estado en que quedó el examen, o null si la toma ya no
estaba vigente.

Solo cierran la toma vigente: el examen sigue en procesando, con el intento con que se tomó y con
la marca solo si la toma es de la GPU. Si se liberó mientras se procesaba, no cambian nada: un
resultado atrasado no pisa al de una toma nueva ni deja una versión de un examen que ya volvió a su
cola.
*/
function exigirIntento(intento) {
  if (!Number.isInteger(intento)) {
    throw new TypeError('Cerrar una toma necesita el intento con que se tomó.');
  }
}

// Resultados con versión que puede dejar cada cola. calidad_baja solo sale de la GPU.
const RESULTADOS_CON_VERSION = {
  cpu: [ESTADO_OCR.LISTO, ESTADO_OCR.PROVISORIO],
  gpu: [ESTADO_OCR.LISTO, ESTADO_OCR.CALIDAD_BAJA]
};

/*
Guarda el resultado de una toma y la cierra.

datos: la toma y el resultado ya validado contra el contrato del Procesador, que es el mismo del
worker: { resultado, tipoDocumento, ruta, calidad, avisoCalidad, motor, markdown, motivo }.

- Con versión, en una transacción: inserta la versión nueva del Markdown, deja el estado final y
  encola su resumen, que solo entra si el examen quedó resumible (ver encolarResumen). La vigente
  es la de mayor número, así que el número es el máximo + 1.
  - CPU, listo o provisorio. provisorio, además, pone la marca "requiere GPU" en el mismo UPDATE,
    porque la base no acepta un provisorio sin marca, y deja los intentos en 0 para la ronda de la
    GPU. Si ya tenía la marca, conserva su fecha y con ella su lugar en esa cola.
  - GPU, listo o calidad_baja: quita la marca y su fecha, que van juntas.
- no_procesable: no hay versión. El motivo queda en ultimo_error como "codigo: mensaje".
*/
async function completar(datos) {
  exigirIntento(datos.intento);

  if (datos.resultado === ESTADO_OCR.NO_PROCESABLE) {
    return cerrarNoProcesable(datos);
  }

  const cola = datos.gpu ? 'gpu' : 'cpu';
  if (!RESULTADOS_CON_VERSION[cola].includes(datos.resultado)) {
    throw new TypeError(`completar no admite el resultado "${datos.resultado}" en una toma de la ${cola.toUpperCase()}.`);
  }

  try {
    return await guardarVersion(datos);
  } catch (error) {
    // Otra versión del mismo examen entró entre el cálculo del número y el INSERT: se
    // reintenta una vez, con el número nuevo.
    if (error?.code === '23505') {
      return guardarVersion(datos);
    }
    throw error;
  }
}

async function guardarVersion({ idExamen, intento, gpu, resultado, tipoDocumento, ruta, calidad, avisoCalidad, motor, markdown }) {
  const cliente = await pool.connect();

  try {
    await cliente.query('BEGIN');

    await cliente.query(
      `INSERT INTO examen_version_markdown
              (id_examen, numero_version, contenido_markdown, tipo_documento, ruta, calidad,
               id_aviso_calidad, motor)
       SELECT $1, COALESCE(MAX(numero_version), 0) + 1, $2, $3, $4, $5,
              (SELECT id_aviso_calidad FROM examen_aviso_calidad WHERE codigo = $6), $7
         FROM examen_version_markdown
        WHERE id_examen = $1;`,
      [idExamen, markdown, tipoDocumento, ruta, calidad, avisoCalidad, motor]
    );

    // $3: provisorio de la CPU, que pone la marca. $5: toma de la GPU, que la quita.
    const { rowCount } = await cliente.query(
      `UPDATE examen
          SET id_estado_ocr = (SELECT id_estado_ocr FROM examen_estado_ocr WHERE codigo = $2),
              requiere_gpu = CASE WHEN $3 THEN true WHEN $5 THEN false ELSE requiere_gpu END,
              fecha_solicitud_gpu = CASE WHEN $3 THEN COALESCE(fecha_solicitud_gpu, CURRENT_TIMESTAMP)
                                         WHEN $5 THEN NULL
                                         ELSE fecha_solicitud_gpu END,
              intentos_procesamiento = CASE WHEN $3 THEN 0 ELSE intentos_procesamiento END,
              ultimo_error = NULL,
              fecha_fin_procesamiento = CURRENT_TIMESTAMP,
              fecha_actualizacion = CURRENT_TIMESTAMP
        WHERE id_examen = $1
          AND id_estado_ocr = (SELECT id_estado_ocr FROM examen_estado_ocr WHERE codigo = $4)
          AND intentos_procesamiento = $6
          AND requiere_gpu = $5;`,
      [idExamen, resultado, resultado === ESTADO_OCR.PROVISORIO, ESTADO_OCR.PROCESANDO, Boolean(gpu), intento]
    );

    // La toma ya no está vigente: se descarta también la versión recién insertada.
    if (rowCount === 0) {
      await cliente.query('ROLLBACK');
      return null;
    }

    await encolarResumenEnTransaccion(cliente, idExamen);

    await cliente.query('COMMIT');
    return resultado;
  } catch (error) {
    await cliente.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    cliente.release();
  }
}

async function cerrarNoProcesable({ idExamen, intento, gpu, motivo }) {
  const ultimoError = `${motivo.codigo}: ${motivo.mensaje}`;

  if (gpu) {
    const aviso = await obtenerAvisoVigente(idExamen);
    return cerrarTomaGpuSinVersion({
      idExamen,
      intento,
      estado: estadoTrasGpuSinVersion(aviso, CIERRE_GPU.NO_PROCESABLE),
      conMarca: false,
      ultimoError
    });
  }

  const { rows } = await pool.query(
    `UPDATE examen
        SET id_estado_ocr = (SELECT id_estado_ocr FROM examen_estado_ocr WHERE codigo = $3),
            ultimo_error = $2,
            fecha_fin_procesamiento = CURRENT_TIMESTAMP,
            fecha_actualizacion = CURRENT_TIMESTAMP
      WHERE id_examen = $1
        AND id_estado_ocr = (SELECT id_estado_ocr FROM examen_estado_ocr WHERE codigo = $4)
        AND intentos_procesamiento = $5
        AND requiere_gpu = false
      RETURNING (SELECT codigo FROM examen_estado_ocr eo WHERE eo.id_estado_ocr = examen.id_estado_ocr) AS estado_ocr;`,
    [idExamen, ultimoError, ESTADO_OCR.NO_PROCESABLE, ESTADO_OCR.PROCESANDO, intento]
  );
  return rows[0]?.estado_ocr ?? null;
}

/*
Cierra un intento fallido. El error queda en ultimo_error como "codigo: mensaje" también cuando se
va a reintentar, para que la Web pueda mostrar por qué.

- CPU: si el error es reintentable y quedan intentos, el examen vuelve a pendiente y conserva su
  lugar en la cola, porque fecha_encolado no cambia; si no, queda en error y sale de la cola hasta
  que alguien pida procesarlo de nuevo.
- GPU: vuelve al estado de su versión vigente, nunca a pendiente ni a error, que lo meterían en la
  cola de la CPU. Si es reintentable y quedan intentos, conserva la marca y su lugar en la cola de
  la GPU; si no, se quita la marca (ver estadoTrasGpuSinVersion).
*/
async function fallar({ idExamen, intento, gpu, codigo, mensaje, reintentable }) {
  exigirIntento(intento);
  const ultimoError = `${codigo}: ${mensaje}`;

  if (gpu) {
    const sigue = Boolean(reintentable) && intento < MAX_INTENTOS;
    const aviso = await obtenerAvisoVigente(idExamen);
    return cerrarTomaGpuSinVersion({
      idExamen,
      intento,
      estado: estadoTrasGpuSinVersion(aviso, sigue ? CIERRE_GPU.REINTENTO : CIERRE_GPU.DEFINITIVO),
      conMarca: sigue && aviso !== null,
      ultimoError
    });
  }

  const { rows } = await pool.query(
    `UPDATE examen
        SET id_estado_ocr = CASE WHEN $3 AND intentos_procesamiento < $4
                                 THEN (SELECT id_estado_ocr FROM examen_estado_ocr WHERE codigo = $5)
                                 ELSE (SELECT id_estado_ocr FROM examen_estado_ocr WHERE codigo = $6)
                            END,
            ultimo_error = $2,
            fecha_fin_procesamiento = CURRENT_TIMESTAMP,
            fecha_actualizacion = CURRENT_TIMESTAMP
      WHERE id_examen = $1
        AND id_estado_ocr = (SELECT id_estado_ocr FROM examen_estado_ocr WHERE codigo = $7)
        AND intentos_procesamiento = $8
        AND requiere_gpu = false
      RETURNING (SELECT codigo FROM examen_estado_ocr eo WHERE eo.id_estado_ocr = examen.id_estado_ocr) AS estado_ocr;`,
    [
      idExamen,
      ultimoError,
      Boolean(reintentable),
      MAX_INTENTOS,
      ESTADO_OCR.PENDIENTE,
      ESTADO_OCR.ERROR,
      ESTADO_OCR.PROCESANDO,
      intento
    ]
  );
  return rows[0]?.estado_ocr ?? null;
}

/*
Estado al que vuelve un examen de la GPU que se cierra sin versión nueva, según el aviso de su
versión vigente. Nunca es pendiente, que lo dejaría en la cola de la CPU.

  Aviso vigente                    reintento     definitivo    no_procesable
  texto_pdf, ocr, gpu              listo         listo         listo
  calidad_baja_pendiente (CPU)     provisorio    calidad_baja  no_procesable
  gpu_calidad_baja                 calidad_baja  calidad_baja  calidad_baja
  sin versión (no debería pasar)   error         error         no_procesable

- reintento: falló, pero quedan intentos. Conserva la marca, y con ella su lugar en la cola.
- definitivo: se agotaron los intentos o el error no se reintenta, y se quita la marca. La base no
  acepta un provisorio sin marca, así que pasa a calidad_baja: la GPU tampoco logró una lectura
  confiable, y desde ahí el nutricionista puede pedirla otra vez.
- no_procesable: el worker dice que el archivo no es un examen o no se puede leer. Se le cree solo
  si la lectura de la CPU también era pobre (provisorio): una lectura buena se conserva. También
  se quita la marca.
*/
function estadoTrasGpuSinVersion(aviso, cierre) {
  if (aviso === null) {
    return cierre === CIERRE_GPU.NO_PROCESABLE ? ESTADO_OCR.NO_PROCESABLE : ESTADO_OCR.ERROR;
  }
  if (aviso === AVISO_CALIDAD_BAJA_PENDIENTE) {
    if (cierre === CIERRE_GPU.REINTENTO) return ESTADO_OCR.PROVISORIO;
    if (cierre === CIERRE_GPU.NO_PROCESABLE) return ESTADO_OCR.NO_PROCESABLE;
    return ESTADO_OCR.CALIDAD_BAJA;
  }
  if (aviso === AVISO_GPU_CALIDAD_BAJA) return ESTADO_OCR.CALIDAD_BAJA;
  return ESTADO_OCR.LISTO;
}

// El aviso de la versión vigente, o null si el examen no tiene versión.
async function obtenerAvisoVigente(idExamen) {
  const { rows } = await pool.query(
    `SELECT a.codigo AS aviso
       FROM examen_version_markdown v
       JOIN examen_aviso_calidad a ON a.id_aviso_calidad = v.id_aviso_calidad
      WHERE v.id_examen = $1
      ORDER BY v.numero_version DESC
      LIMIT 1;`,
    [idExamen]
  );
  return rows[0]?.aviso ?? null;
}

/*
Cierra una toma de la GPU sin versión nueva: deja el estado que decidió estadoTrasGpuSinVersion(),
conserva o quita la marca y guarda el error o el motivo. Sin la marca, su fecha va a NULL, porque
la base exige que vayan juntas; con ella, la fecha no cambia.

Al quitar la marca, el examen puede quedar resumible con su versión de siempre, así que se encola
su resumen. Va después del UPDATE y fuera de una transacción: si falla, la toma de la GPU ya quedó
cerrada, que es lo que importa al lector, y el error queda en el log.
*/
async function cerrarTomaGpuSinVersion({ idExamen, intento, estado, conMarca, ultimoError }) {
  const { rows } = await pool.query(
    `UPDATE examen
        SET id_estado_ocr = (SELECT id_estado_ocr FROM examen_estado_ocr WHERE codigo = $2),
            requiere_gpu = $3,
            fecha_solicitud_gpu = CASE WHEN $3 THEN fecha_solicitud_gpu ELSE NULL END,
            ultimo_error = $4,
            fecha_fin_procesamiento = CURRENT_TIMESTAMP,
            fecha_actualizacion = CURRENT_TIMESTAMP
      WHERE id_examen = $1
        AND id_estado_ocr = (SELECT id_estado_ocr FROM examen_estado_ocr WHERE codigo = $5)
        AND intentos_procesamiento = $6
        AND requiere_gpu = true
      RETURNING (SELECT codigo FROM examen_estado_ocr eo WHERE eo.id_estado_ocr = examen.id_estado_ocr) AS estado_ocr;`,
    [idExamen, estado, conMarca, ultimoError, ESTADO_OCR.PROCESANDO, intento]
  );
  const estadoFinal = rows[0]?.estado_ocr ?? null;

  if (estadoFinal && !conMarca) {
    try {
      await encolarResumen({ idExamen });
    } catch (error) {
      registrarErrorEncolarResumen(idExamen, error);
    }
  }
  return estadoFinal;
}

/*
Libera las tomas colgadas de la CPU: exámenes que llevan en procesando más que el plazo. Pasa
cuando la API se reinicia a mitad de un procesamiento, por ejemplo en un despliegue, y nadie cierra
la toma.

Cuenta como un fallo reintentable: si quedan intentos, el examen vuelve a la cola; si no, queda en
error. Devuelve los exámenes liberados, con el estado en que quedó cada uno.

Solo toma las de la CPU, sin la marca: las de la GPU tienen su propio plazo, porque el worker es
más lento y puede estar apagado, y vuelven a su estado y no a pendiente (listarTomasColgadasGpu).
*/
async function liberarTomasColgadas({ plazoMinutos }) {
  const { rows } = await pool.query(
    `UPDATE examen
        SET id_estado_ocr = CASE WHEN intentos_procesamiento < $2 AND fecha_encolado IS NOT NULL
                                 THEN (SELECT id_estado_ocr FROM examen_estado_ocr WHERE codigo = $3)
                                 ELSE (SELECT id_estado_ocr FROM examen_estado_ocr WHERE codigo = $4)
                            END,
            ultimo_error = 'tiempo_agotado: Tiempo de procesamiento agotado.',
            fecha_fin_procesamiento = CURRENT_TIMESTAMP,
            fecha_actualizacion = CURRENT_TIMESTAMP
      WHERE id_estado_ocr = (SELECT id_estado_ocr FROM examen_estado_ocr WHERE codigo = $5)
        AND requiere_gpu = false
        AND fecha_inicio_procesamiento < CURRENT_TIMESTAMP - make_interval(mins => $1)
      RETURNING id_examen,
                (SELECT codigo FROM examen_estado_ocr eo WHERE eo.id_estado_ocr = examen.id_estado_ocr) AS estado_ocr;`,
    [plazoMinutos, MAX_INTENTOS, ESTADO_OCR.PENDIENTE, ESTADO_OCR.ERROR, ESTADO_OCR.PROCESANDO]
  );
  return rows;
}

/*
Tomas de la GPU que llevan en procesando más que su plazo: el worker se apagó o se cayó a mitad de
una relectura. No las cierra: el despachador cierra cada una con fallar(), como un error
reintentable, para que vuelvan a su estado por el mismo camino que cualquier otra falla.
*/
async function listarTomasColgadasGpu({ plazoMinutos }) {
  const { rows } = await pool.query(
    `SELECT id_examen, intentos_procesamiento
       FROM examen
      WHERE id_estado_ocr = (SELECT id_estado_ocr FROM examen_estado_ocr WHERE codigo = $2)
        AND requiere_gpu = true
        AND fecha_inicio_procesamiento < CURRENT_TIMESTAMP - make_interval(mins => $1);`,
    [plazoMinutos, ESTADO_OCR.PROCESANDO]
  );
  return rows;
}

/*
Cola del resumen (Paso 12): un LLM en el PC resume la versión vigente del Markdown para el
nutricionista. Lo pide el mismo worker de la GPU, por los endpoints de routes/workerGpu.js.

Cada versión del Markdown tiene a lo más un resumen (examen_resumen), y el vigente es el de la
versión vigente; una versión nueva deja el anterior como historial. La fila nace al encolar, cuando
el examen queda listo o calidad_baja sin la marca "requiere GPU": al guardar una versión
(guardarVersion) y al cerrar una toma de la GPU sin versión nueva (cerrarTomaGpuSinVersion).
Mientras el examen tiene la marca, el resumen espera: la toma lo salta, porque la relectura dejaría
una versión nueva.

El SQL sale de las consultas de referencia de la BD (resumen_examenes_bd.md, en Nutrilink_BD),
probadas en Railway. Solo cambia que los códigos van como parámetros, como en el resto del archivo.
La tabla no tiene fecha_actualizacion: las fechas de la cola registran cada cambio. El plazo y el
máximo de intentos los fija el despachador.
*/

// Estados del resumen (examen_estado_resumen).
const ESTADO_RESUMEN = {
  EN_COLA: 'en_cola',
  EN_CURSO: 'en_curso',
  LISTO: 'listo',
  FALLIDO: 'fallido'
};

// Estados del examen cuyo Markdown se resume: confiable, o que ya no va a mejorar.
const ESTADOS_RESUMIBLES = [ESTADO_OCR.LISTO, ESTADO_OCR.CALIDAD_BAJA];

/*
Encola el resumen de la versión vigente, si el examen está listo o calidad_baja, sin la marca y sin
eliminar. En cualquier otro caso no hace nada, y si la versión ya tenía resumen tampoco: no duplica
ni le cambia la fecha. Por eso se llama sin revisar antes. Devuelve la fila encolada, o null.

ejecutor es el pool, o el cliente de una transacción abierta.
*/
async function encolarResumen({ idExamen }, ejecutor = pool) {
  const { rows } = await ejecutor.query(
    `INSERT INTO examen_resumen (id_version_markdown, id_estado_resumen)
     SELECT v.id_version_markdown,
            (SELECT id_estado_resumen FROM examen_estado_resumen WHERE codigo = $2)
       FROM examen e
       JOIN examen_version_markdown v ON v.id_examen = e.id_examen
      WHERE e.id_examen = $1
        AND e.eliminado = false
        AND e.requiere_gpu = false
        AND e.id_estado_ocr IN (SELECT id_estado_ocr FROM examen_estado_ocr WHERE codigo = ANY($3::text[]))
        AND v.numero_version = (SELECT MAX(numero_version) FROM examen_version_markdown WHERE id_examen = e.id_examen)
     ON CONFLICT (id_version_markdown) DO NOTHING
     RETURNING id_resumen, id_version_markdown;`,
    [idExamen, ESTADO_RESUMEN.EN_COLA, ESTADOS_RESUMIBLES]
  );
  return rows[0] ?? null;
}

/*
Encola el resumen dentro de la transacción de guardarVersion(), después del UPDATE del examen, con
un SAVEPOINT: si el INSERT falla, se deshace solo ese INSERT y la versión del Markdown se guarda
igual. El resumen nunca hace fallar al lector; uno que no alcanzó a encolarse lo repara la consulta
«Encolar los exámenes que ya existen» de resumen_examenes_bd.md.
*/
async function encolarResumenEnTransaccion(cliente, idExamen) {
  await cliente.query('SAVEPOINT encolar_resumen');
  try {
    await encolarResumen({ idExamen }, cliente);
    await cliente.query('RELEASE SAVEPOINT encolar_resumen');
  } catch (error) {
    await cliente.query('ROLLBACK TO SAVEPOINT encolar_resumen');
    registrarErrorEncolarResumen(idExamen, error);
  }
}

// De los errores de PostgreSQL se registran el código y el mensaje, nunca el detail.
function registrarErrorEncolarResumen(idExamen, error) {
  console.error(`Resumen: examen ${idExamen}, no se pudo encolar el resumen:`, error?.code || '', error?.message || error);
}

/*
Toma el resumen en cola más antiguo, lo pasa a en_curso y le suma un intento. Es atómica, como
tomarSiguiente(): FOR UPDATE OF r bloquea solo la fila del resumen, y SKIP LOCKED hace que dos
tomas simultáneas nunca se lleven el mismo. Devuelve null si la cola está vacía.

Solo toma el resumen de la versión vigente, de un examen listo o calidad_baja, sin la marca y sin
eliminar: un resumen en cola espera mientras hay una relectura pendiente, y uno de una versión
reemplazada no se toma nunca y queda como historial. Entrega el Markdown que se resume, su versión
y su aviso; id_examen y nombre_examen son solo para el log.
*/
async function tomarSiguienteResumen() {
  const { rows } = await pool.query(
    `WITH tomado AS (
       UPDATE examen_resumen
          SET id_estado_resumen = (SELECT id_estado_resumen FROM examen_estado_resumen WHERE codigo = $1),
              intentos = intentos + 1,
              fecha_inicio = CURRENT_TIMESTAMP,
              fecha_fin = NULL
        WHERE id_resumen = (SELECT r.id_resumen
                              FROM examen_resumen r
                              JOIN examen_version_markdown v ON v.id_version_markdown = r.id_version_markdown
                              JOIN examen e ON e.id_examen = v.id_examen
                             WHERE r.id_estado_resumen = (SELECT id_estado_resumen FROM examen_estado_resumen WHERE codigo = $2)
                               AND e.eliminado = false
                               AND e.requiere_gpu = false
                               AND e.id_estado_ocr IN (SELECT id_estado_ocr FROM examen_estado_ocr WHERE codigo = ANY($3::text[]))
                               AND NOT EXISTS (SELECT 1 FROM examen_version_markdown nv
                                                WHERE nv.id_examen = v.id_examen AND nv.numero_version > v.numero_version)
                             ORDER BY r.fecha_encolado, r.id_resumen
                             LIMIT 1
                             FOR UPDATE OF r SKIP LOCKED)
       RETURNING id_resumen, id_version_markdown, intentos
     )
     SELECT t.id_resumen, t.id_version_markdown, t.intentos,
            e.id_examen, e.uuid_examen, e.nombre_examen, v.numero_version, v.contenido_markdown, a.codigo AS aviso
       FROM tomado t
       JOIN examen_version_markdown v ON v.id_version_markdown = t.id_version_markdown
       JOIN examen e ON e.id_examen = v.id_examen
       JOIN examen_aviso_calidad a ON a.id_aviso_calidad = v.id_aviso_calidad;`,
    [ESTADO_RESUMEN.EN_CURSO, ESTADO_RESUMEN.EN_COLA, ESTADOS_RESUMIBLES]
  );
  return rows[0] ?? null;
}

// Cuántos resúmenes puede entregar la toma y cuántos está generando el worker. Sin ids: es para el log.
async function contarColaResumen() {
  const { rows } = await pool.query(
    `SELECT count(*) FILTER (WHERE er.codigo = $1
                               AND e.requiere_gpu = false
                               AND eo.codigo = ANY($3::text[])
                               AND NOT EXISTS (SELECT 1 FROM examen_version_markdown nv
                                                WHERE nv.id_examen = v.id_examen AND nv.numero_version > v.numero_version)) AS en_espera,
            count(*) FILTER (WHERE er.codigo = $2) AS en_curso
       FROM examen_resumen r
       JOIN examen_estado_resumen er ON er.id_estado_resumen = r.id_estado_resumen
       JOIN examen_version_markdown v ON v.id_version_markdown = r.id_version_markdown
       JOIN examen e ON e.id_examen = v.id_examen
       JOIN examen_estado_ocr eo ON eo.id_estado_ocr = e.id_estado_ocr
      WHERE e.eliminado = false;`,
    [ESTADO_RESUMEN.EN_COLA, ESTADO_RESUMEN.EN_CURSO, ESTADOS_RESUMIBLES]
  );
  return { en_espera: aNumero(rows[0].en_espera), en_curso: aNumero(rows[0].en_curso) };
}

/*
Busca un resumen para el worker que lo devuelve: lo que hace falta para saber si su toma sigue
vigente y cómo quedó después de cerrarla; codigo_falla dice si el resumen no se pudo guardar.
Devuelve null si no existe o si su examen está eliminado, como obtenerExamenParaWorker().
*/
async function obtenerResumenParaWorker({ idResumen }) {
  const { rows } = await pool.query(
    `SELECT r.id_resumen, er.codigo AS estado, r.intentos, r.codigo_falla, v.id_examen, v.numero_version
       FROM examen_resumen r
       JOIN examen_estado_resumen er ON er.id_estado_resumen = r.id_estado_resumen
       JOIN examen_version_markdown v ON v.id_version_markdown = r.id_version_markdown
       JOIN examen e ON e.id_examen = v.id_examen
      WHERE r.id_resumen = $1
        AND e.eliminado = false;`,
    [idResumen]
  );
  return rows[0] ?? null;
}

// Si la toma que el worker devuelve sigue vigente: en curso, con el intento con que se tomó.
function tomaResumenVigente(resumen, intento) {
  return resumen.estado === ESTADO_RESUMEN.EN_CURSO && resumen.intentos === intento;
}

/*
Cierres de una toma del resumen: los dos exigen en_curso y el mismo intento, así que un resumen
atrasado de una toma ya liberada no se guarda; devuelven el estado en que quedó, o null si la toma
ya no estaba vigente. No miran si la versión sigue siendo la vigente: si llegó una versión nueva
mientras el worker resumía, el resumen se guarda en la suya, como historial (nota del Paso 12.2).
*/
async function cerrarResumenListo({ idResumen, intento, texto, modelo, versionPrompt }) {
  exigirIntento(intento);

  const { rowCount } = await pool.query(
    `UPDATE examen_resumen
        SET id_estado_resumen = (SELECT id_estado_resumen FROM examen_estado_resumen WHERE codigo = $6),
            texto = $3, modelo = $4, version_prompt = $5,
            codigo_falla = NULL, mensaje_falla = NULL,
            fecha_fin = CURRENT_TIMESTAMP
      WHERE id_resumen = $1
        AND id_estado_resumen = (SELECT id_estado_resumen FROM examen_estado_resumen WHERE codigo = $7)
        AND intentos = $2
      RETURNING id_resumen;`,
    [idResumen, intento, texto, modelo, versionPrompt, ESTADO_RESUMEN.LISTO, ESTADO_RESUMEN.EN_CURSO]
  );
  return rowCount > 0 ? ESTADO_RESUMEN.LISTO : null;
}

/*
Si la falla es reintentable y quedan intentos, el resumen vuelve a en_cola: conserva fecha_encolado,
y con ella su lugar, y la falla del último intento. Si no, queda fallido, y de ahí vuelve a la cola
solo a mano. El modelo y la versión del prompt pueden ir en null.
*/
async function cerrarResumenConFalla({ idResumen, intento, codigo, mensaje, reintentable, maxIntentos, modelo = null, versionPrompt = null }) {
  exigirIntento(intento);
  exigirMaxIntentos(maxIntentos);

  const { rows } = await pool.query(
    `UPDATE examen_resumen
        SET id_estado_resumen = CASE WHEN $5 AND intentos < $6
                                     THEN (SELECT id_estado_resumen FROM examen_estado_resumen WHERE codigo = $9)
                                     ELSE (SELECT id_estado_resumen FROM examen_estado_resumen WHERE codigo = $10)
                                END,
            codigo_falla = $3, mensaje_falla = $4,
            modelo = $7, version_prompt = $8,
            fecha_fin = CURRENT_TIMESTAMP
      WHERE id_resumen = $1
        AND id_estado_resumen = (SELECT id_estado_resumen FROM examen_estado_resumen WHERE codigo = $11)
        AND intentos = $2
      RETURNING (SELECT codigo FROM examen_estado_resumen er WHERE er.id_estado_resumen = examen_resumen.id_estado_resumen) AS estado;`,
    [
      idResumen,
      intento,
      codigo,
      mensaje,
      Boolean(reintentable),
      maxIntentos,
      modelo,
      versionPrompt,
      ESTADO_RESUMEN.EN_COLA,
      ESTADO_RESUMEN.FALLIDO,
      ESTADO_RESUMEN.EN_CURSO
    ]
  );
  return rows[0]?.estado ?? null;
}

// Sin el máximo, intentos < NULL daría NULL y la falla quedaría como definitiva sin avisar.
function exigirMaxIntentos(maxIntentos) {
  if (!Number.isInteger(maxIntentos) || maxIntentos < 1) {
    throw new TypeError('Cerrar una toma del resumen con falla necesita el máximo de intentos.');
  }
}

/*
Libera las tomas del resumen que llevan en curso más que el plazo: el worker se apagó o se cayó a
mitad de un resumen. Es un solo UPDATE, como el de la CPU, porque un resumen colgado siempre vuelve
a la cola o falla, sin depender de otra tabla: tiempo_agotado es reintentable. Devuelve los
resúmenes liberados, con el examen, el intento y el estado en que quedó cada uno, para el log.
*/
async function liberarTomasColgadasResumen({ plazoMinutos, maxIntentos, mensaje }) {
  exigirMaxIntentos(maxIntentos);

  const { rows } = await pool.query(
    `UPDATE examen_resumen
        SET id_estado_resumen = CASE WHEN intentos < $2
                                     THEN (SELECT id_estado_resumen FROM examen_estado_resumen WHERE codigo = $4)
                                     ELSE (SELECT id_estado_resumen FROM examen_estado_resumen WHERE codigo = $5)
                                END,
            codigo_falla = 'tiempo_agotado', mensaje_falla = $3,
            fecha_fin = CURRENT_TIMESTAMP
      WHERE id_estado_resumen = (SELECT id_estado_resumen FROM examen_estado_resumen WHERE codigo = $6)
        AND fecha_inicio < CURRENT_TIMESTAMP - make_interval(mins => $1)
      RETURNING id_resumen, intentos,
                (SELECT v.id_examen FROM examen_version_markdown v
                  WHERE v.id_version_markdown = examen_resumen.id_version_markdown) AS id_examen,
                (SELECT codigo FROM examen_estado_resumen er WHERE er.id_estado_resumen = examen_resumen.id_estado_resumen) AS estado;`,
    [plazoMinutos, maxIntentos, mensaje, ESTADO_RESUMEN.EN_COLA, ESTADO_RESUMEN.FALLIDO, ESTADO_RESUMEN.EN_CURSO]
  );
  return rows;
}

/*
El resumen de la versión vigente, para la Web: la versión con su aviso y, si la versión tiene
resumen, su estado, el texto, el modelo, las fechas y la falla. Tiene el mismo orden y el mismo
LIMIT que obtenerVersionVigente(). Devuelve null si el examen no tiene versión; estado_resumen viene
en null si la versión vigente no tiene resumen.
*/
async function obtenerResumenVigente({ idExamen }) {
  const { rows } = await pool.query(
    `SELECT v.numero_version, a.codigo AS aviso, a.descripcion AS texto_aviso,
            er.codigo AS estado_resumen, er.descripcion AS texto_estado_resumen,
            r.texto, r.modelo, r.version_prompt, r.intentos,
            r.fecha_encolado, r.fecha_inicio, r.fecha_fin, r.codigo_falla, r.mensaje_falla
       FROM examen_version_markdown v
       JOIN examen_aviso_calidad a ON a.id_aviso_calidad = v.id_aviso_calidad
       LEFT JOIN examen_resumen r ON r.id_version_markdown = v.id_version_markdown
       LEFT JOIN examen_estado_resumen er ON er.id_estado_resumen = r.id_estado_resumen
      WHERE v.id_examen = $1
      ORDER BY v.numero_version DESC
      LIMIT 1;`,
    [idExamen]
  );
  return rows[0] ?? null;
}

// Situaciones del resumen que no son un estado de examen_resumen (ver situacionResumen).
const SITUACION_RESUMEN = {
  NO_APLICA: 'no_aplica',
  ESPERA_RELECTURA: 'espera_relectura',
  SIN_RESUMEN: 'sin_resumen'
};

/*
Qué ve el nutricionista del resumen (nota del Paso 12.2, sección 3), para que la Web no repita las
reglas. Recibe la fila del examen (con estado_ocr y requiere_gpu) y la de obtenerResumenVigente(),
o null.

  Examen                                              Situación
  sin versión, pendiente, error, no_procesable,
    o una toma de la CPU                              no_aplica
  provisorio, o con la marca (también durante una
    toma de la GPU)                                   espera_relectura
  listo o calidad_baja sin la marca, sin resumen      sin_resumen (anterior al Paso 12)
  listo o calidad_baja sin la marca, con resumen      su estado: en_cola, en_curso, listo o fallido

La marca va primero: con ella puesta, el resumen espera aunque esté en cola.
*/
function situacionResumen(examen, vigente) {
  if (!vigente) return SITUACION_RESUMEN.NO_APLICA;
  if (examen.estado_ocr === ESTADO_OCR.PROVISORIO || examen.requiere_gpu) return SITUACION_RESUMEN.ESPERA_RELECTURA;
  if (!ESTADOS_RESUMIBLES.includes(examen.estado_ocr)) return SITUACION_RESUMEN.NO_APLICA;
  return vigente.estado_resumen ?? SITUACION_RESUMEN.SIN_RESUMEN;
}

module.exports = {
  ESTADO,
  ESTADO_OCR,
  listarTiposExamen,
  existeTipoExamen,
  obtenerEstadoCita,
  crearExamenPendiente,
  obtenerExamenPorUuid,
  obtenerVersionVigente,
  confirmarExamen,
  marcarExamenEnError,
  listarExamenesPaciente,
  eliminarExamen,
  // Cola del lector de exámenes
  MAX_INTENTOS,
  estaEnCola,
  puedeEncolar,
  puedePedirGpu,
  encolar,
  pedirGpu,
  obtenerModoAutomatico,
  tomarSiguiente,
  completar,
  fallar,
  liberarTomasColgadas,
  // Cola de la GPU
  tomaGpuVigente,
  tomarSiguienteGpu,
  contarColaGpu,
  obtenerExamenParaWorker,
  listarTomasColgadasGpu,
  // Cola del resumen
  ESTADO_RESUMEN,
  encolarResumen,
  tomarSiguienteResumen,
  contarColaResumen,
  obtenerResumenParaWorker,
  tomaResumenVigente,
  cerrarResumenListo,
  cerrarResumenConFalla,
  liberarTomasColgadasResumen,
  obtenerResumenVigente,
  situacionResumen
};
