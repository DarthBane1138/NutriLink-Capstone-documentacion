/*
Resumen del examen (Paso 12.5): lo genera un modelo de IA en el equipo con GPU a partir de la versión
vigente del Markdown, y la API lo entrega en /examen/resumen con su situación. Se muestra en un
modal, que abre el botón con el logo de NutrIA de cada examen de la lista. El modal no depende del
visor: leer un resumen no abre el examen, y "Ver original" lo abre.
Se carga después de examenes.js y examenes-lector.js y usa sus globales, así que aquí no se redeclara
ningún nombre de esos archivos.
El texto lo escribió un modelo a partir de un documento: entra siempre con textContent, nunca como
HTML, y no se escribe en la consola. Lo mismo vale para el mensaje de una falla.
*/

/*
Fallas del resumen, por código. El mensaje original sirve para diagnosticar y el de validacion nombra
valores del examen, así que al nutricionista se le muestra un texto propio, y el original queda en el
tooltip. Van en minúscula porque completan una frase.
*/
const RESUMEN_FALLAS = {
    validacion: 'el resumen generado no pasó la revisión automática de sus valores',
    demasiado_largo: 'el examen es demasiado largo para resumirlo (el máximo es de unas 5 páginas)',
    modelo_no_disponible: 'el modelo de IA no estaba disponible en el equipo con GPU',
    tiempo_agotado: 'el equipo con GPU tardó demasiado en generarlo',
    error_interno: 'el equipo con GPU tuvo un error interno',
    respuesta_invalida: 'el equipo con GPU entregó un resumen que la plataforma no aceptó',
    guardado_fallido: 'no se pudo guardar el resumen generado'
};

/*
Qué hacer después de un fallido. validacion y demasiado_largo vuelven a fallar igual (nota del Paso
12.3); los demás son pasajeros, y un administrador puede volver a encolarlos.
*/
const RESUMEN_FALLAS_SIN_REINTENTO = ['validacion', 'demasiado_largo'];
const RESUMEN_INDICACION_REVISAR = 'Revisa los valores en la lectura y en el original.';
const RESUMEN_INDICACION_ADMINISTRADOR = 'Si lo necesitas, pide al administrador que lo vuelva a generar.';

/** El aviso va siempre junto al texto. Con una lectura de calidad baja, lo dice también. */
const RESUMEN_AVISO_IA = 'Resumen generado automáticamente por un modelo de IA a partir de la lectura del '
    + 'examen. Puede contener errores: confirma los valores en el original.';
const RESUMEN_AVISO_CALIDAD_BAJA = 'La lectura de este examen es de calidad baja: el resumen puede omitir '
    + 'valores o traerlos mal leídos.';
const RESUMEN_AVISOS_CALIDAD_BAJA = ['calidad_baja_pendiente', 'gpu_calidad_baja'];

/*
Con el modal abierto, mientras el resumen está en cola, en curso o esperando la relectura con GPU, se
consulta cada 5 s: el worker revisa la cola cada 30 s cuando está libre y un resumen tarda de 1 a
10 s, y cada consulta pesa ~1 kB. Se detiene si en 5 minutos no cambió: primero van las relecturas
(1 a 3 min cada una), y con el equipo con GPU apagado la espera no tiene fin. Al cerrar el modal
también se detiene.
*/
const RESUMEN_INTERVALO_MS = 5000;
const RESUMEN_TOPE_MS = 5 * 60 * 1000;

/** Situaciones en que el resumen todavía puede cambiar solo: mientras dure, se sigue consultando. */
const RESUMEN_SITUACIONES_PENDIENTES = ['en_cola', 'en_curso', 'espera_relectura'];

/** Examen cuyo resumen muestra el modal, o null si está cerrado. */
let resumenUuid = null;

/** Número de la consulta más reciente: solo se pinta esa, y solo si es del examen del modal. */
let resumenConsultas = 0;

/** Firma de la última respuesta pintada en el modal y cuándo cambió por última vez. */
let resumenFirma = null;
let resumenUltimoCambio = 0;

/** Seguimiento del examen del modal: { temporizador, inicio }, o null. Hay uno solo a la vez. */
let resumenSeguimiento = null;

/** El modal de Bootstrap, que se crea al cargar la página. */
let modalResumen = null;

/* ------------------------------- TEXTOS ------------------------------- */

/** El texto propio de la Web, con su punto, o el mensaje tal como llega si el código es nuevo. */
function fraseFallaResumen(falla) {
    const texto = RESUMEN_FALLAS[falla?.codigo];
    if (texto) return `${texto}.`;
    return String(falla?.mensaje || 'no se conoce el motivo.');
}

/**
 * Qué mostrar según la situación que calcula la API: la Web no repite sus reglas y decide por los
 * códigos, nunca por las descripciones. Devuelve la clase y el texto de la línea de estado, el
 * tooltip con la falla original y, si corresponde, el texto del resumen y si la lectura es de
 * calidad baja.
 */
function contenidoResumen(resumen) {
    const falla = resumen?.falla?.codigo ? resumen.falla : null;
    const tooltip = falla ? `${falla.codigo}: ${falla.mensaje ?? ''}` : '';
    const texto = typeof resumen?.texto === 'string' ? resumen.texto : '';
    const calidadBaja = RESUMEN_AVISOS_CALIDAD_BAJA.includes(resumen?.aviso?.codigo);

    switch (resumen?.situacion) {
        case 'no_aplica':
            return { clase: 'neutro', estado: 'El resumen se generará cuando el examen se digitalice.' };
        case 'espera_relectura':
            // Mientras espera, el Markdown vigente sigue siendo el mismo, así que su resumen también vale.
            if (resumen.estado?.codigo === 'listo' && texto) {
                return {
                    clase: 'relectura',
                    estado: 'Se pidió la relectura con GPU: al terminar se genera un resumen nuevo. '
                        + 'Este es el resumen de la lectura actual.',
                    texto,
                    calidadBaja
                };
            }
            return { clase: 'relectura', estado: 'El resumen se genera después de la relectura con GPU.' };
        case 'sin_resumen':
            return {
                clase: 'neutro',
                estado: 'Este examen no tiene resumen: se leyó antes de que se generaran resúmenes automáticos.'
            };
        case 'en_cola':
            // Con una falla, un intento falló y la API lo va a reintentar.
            if (falla) {
                return {
                    clase: 'pendiente',
                    estado: `Resumen pendiente. Esperando un reintento: ${fraseFallaResumen(falla)}`,
                    tooltip
                };
            }
            return {
                clase: 'pendiente',
                estado: 'Resumen pendiente: se genera en el equipo con GPU cuando está encendido.'
            };
        case 'en_curso':
            // Una falla aquí es la del intento anterior: no hace falta mostrarla.
            return { clase: 'pendiente', estado: 'Generando el resumen...' };
        case 'listo':
            if (texto) return { clase: 'listo', estado: '', texto, calidadBaja };
            break;
        case 'fallido': {
            const indicacion = RESUMEN_FALLAS_SIN_REINTENTO.includes(falla?.codigo)
                ? RESUMEN_INDICACION_REVISAR
                : RESUMEN_INDICACION_ADMINISTRADOR;
            return {
                clase: 'fallido',
                estado: `No se pudo generar el resumen: ${fraseFallaResumen(falla)} ${indicacion}`,
                tooltip
            };
        }
        default:
            break;
    }
    // Una situación nueva: se muestra la descripción del estado, si viene.
    return { clase: 'neutro', estado: resumen?.estado?.descripcion || '' };
}

/* ------------------------------- PINTAR ------------------------------- */

function pintarEstadoResumen(clase, texto, { cargando = false, tooltip = '' } = {}) {
    const estado = document.getElementById('resumenEstado');
    estado.className = `resumen-estado resumen-${clase}`;
    estado.title = tooltip;
    estado.hidden = !texto;
    document.getElementById('resumenEstadoTexto').textContent = texto;
    document.getElementById('resumenSpinner').hidden = !cargando;
}

/**
 * El texto del modelo, con textContent, y el aviso de IA, que nunca va sin el texto. Sin texto, el
 * estado queda solo en el modal, y va centrado.
 */
function pintarTextoResumen(texto, calidadBaja = false) {
    const parrafo = document.getElementById('resumenTexto');
    parrafo.textContent = texto;
    parrafo.hidden = !texto;
    document.getElementById('resumenCuerpo').classList.toggle('resumen-solo-estado', !texto);

    const aviso = document.getElementById('resumenAviso');
    aviso.className = calidadBaja ? 'resumen-aviso resumen-aviso-calidad-baja' : 'resumen-aviso';
    document.getElementById('resumenAvisoIcono').className = calidadBaja
        ? 'bi bi-exclamation-triangle'
        : 'bi bi-info-circle';
    document.getElementById('resumenAvisoTexto').textContent = RESUMEN_AVISO_IA;
    const calidad = document.getElementById('resumenAvisoCalidad');
    calidad.textContent = calidadBaja ? RESUMEN_AVISO_CALIDAD_BAJA : '';
    calidad.hidden = !calidadBaja;
    aviso.hidden = !texto;
}

function pintarResumen(resumen) {
    const contenido = contenidoResumen(resumen);
    pintarEstadoResumen(contenido.clase, contenido.estado, { tooltip: contenido.tooltip || '' });
    pintarTextoResumen(contenido.texto || '', contenido.calidadBaja === true);
    document.getElementById('resumenPausa').hidden = true;
}

/** La consulta se detuvo: se ofrece reanudarla. */
function mostrarPausaResumen(texto) {
    document.getElementById('resumenPausaTexto').textContent = texto;
    document.getElementById('resumenPausa').hidden = false;
}

/**
 * Sin ventana emergente, como el error de /markdown: el resto de la página sigue funcionando. A la
 * consola va solo el error de la consulta, que trae el mensaje de error de la API.
 */
function mostrarErrorResumen(error) {
    console.error(error);
    pintarEstadoResumen('fallido', 'No se pudo consultar el resumen.');
    pintarTextoResumen('');
    mostrarPausaResumen(error.status ? error.message : 'No hubo respuesta de la API.');
}

/* ------------------------------ CONSULTA ------------------------------ */

/**
 * Consulta /examen/resumen. La respuesta se pinta solo si no salió después otra consulta y si el
 * modal sigue abierto con ese examen; después se decide si seguirla.
 */
async function consultarResumen(uuid) {
    const numero = ++resumenConsultas;
    const numeroLista = ++resumenListaNumero;
    try {
        const { data } = await fetchAPI(
            `${API_EXAMEN}/resumen/${PACIENTE_ID}/${uuid}`,
            'consultar el resumen del examen'
        );
        // El botón de la lista se actualiza aunque el modal ya se haya cerrado.
        guardarResumenLista(uuid, data.resumen, numeroLista);
        if (numero !== resumenConsultas || uuid !== resumenUuid) return;
        pintarResumen(data.resumen);
        anotarCambioResumen(data.resumen);
        decidirSeguimientoResumen(data.resumen);
    } catch (error) {
        if (numero !== resumenConsultas || uuid !== resumenUuid) return;
        detenerSeguimientoResumen();
        mostrarErrorResumen(error);
    }
}

/* ----------------------------- SEGUIMIENTO ----------------------------- */

/** Lo que cambia cuando el worker avanza: la situación, los intentos, la falla y la versión. */
function firmaResumen(resumen) {
    return `${resumen?.situacion}|${resumen?.intentos}|${resumen?.falla?.codigo ?? ''}|${resumen?.numero_version}`;
}

/** Guarda la respuesta y, si cambió respecto de la anterior del mismo examen, cuándo cambió. */
function anotarCambioResumen(resumen) {
    const firma = firmaResumen(resumen);
    if (resumenFirma !== null && firma !== resumenFirma) resumenUltimoCambio = Date.now();
    resumenFirma = firma;
}

/**
 * En cola, en curso o esperando la relectura, se vuelve a consultar en 5 s, con setTimeout encadenado
 * para que las consultas no se solapen. Si en 5 minutos no cambió, se detiene y se ofrece "Actualizar".
 * La relectura se sigue aquí porque el modal no depende del visor, que es el que sigue /markdown.
 */
function decidirSeguimientoResumen(resumen) {
    if (!RESUMEN_SITUACIONES_PENDIENTES.includes(resumen?.situacion)) {
        detenerSeguimientoResumen();
        return;
    }
    if (!resumenSeguimiento) resumenSeguimiento = { temporizador: null, inicio: Date.now() };
    const seguimiento = resumenSeguimiento;

    if (Date.now() - Math.max(seguimiento.inicio, resumenUltimoCambio) >= RESUMEN_TOPE_MS) {
        detenerSeguimientoResumen();
        mostrarPausaResumen('La consulta automática se detuvo: nada cambió en 5 minutos.');
        return;
    }

    document.getElementById('resumenSpinner').hidden = false;
    if (seguimiento.temporizador !== null) return;
    seguimiento.temporizador = setTimeout(() => {
        seguimiento.temporizador = null;
        if (resumenSeguimiento === seguimiento && resumenUuid) consultarResumen(resumenUuid);
    }, RESUMEN_INTERVALO_MS);
}

function detenerSeguimientoResumen() {
    if (resumenSeguimiento) clearTimeout(resumenSeguimiento.temporizador);
    resumenSeguimiento = null;
}

/* ------------------------------- MODAL ------------------------------- */

/** Olvida lo que se sabía del examen anterior y detiene su seguimiento. */
function reiniciarResumen(uuid) {
    detenerSeguimientoResumen();
    resumenUuid = uuid;
    resumenConsultas++;
    resumenFirma = null;
    resumenUltimoCambio = 0;
}

/**
 * Se llama desde el botón de la lista. Pinta de inmediato lo que trajo la lista, si ya llegó, y lo
 * refresca con una consulta nueva.
 */
function abrirResumen(uuid) {
    reiniciarResumen(uuid);
    const examen = examenesCargados.find((e) => e.uuid_examen === uuid);
    document.getElementById('resumenNombre').textContent =
        examen?.nombre_examen || examen?.nombre_original || 'Examen';
    const conocido = resumenesLista.get(uuid);
    if (conocido) {
        pintarResumen(conocido);
    } else {
        pintarEstadoResumen('neutro', 'Consultando el resumen...', { cargando: true });
        pintarTextoResumen('');
        document.getElementById('resumenPausa').hidden = true;
    }
    modalResumen.show();
    consultarResumen(uuid);
}

/** Al cerrar el modal: el contenido se limpia, el seguimiento se detiene y una respuesta en curso se descarta. */
function cerrarResumen() {
    reiniciarResumen(null);
    document.getElementById('resumenNombre').textContent = '';
    pintarEstadoResumen('neutro', '');
    pintarTextoResumen('');
    document.getElementById('resumenPausa').hidden = true;
}

/** "Ver original", con el modal ya cerrado: abre el examen en el visor, si no estaba, y lleva la vista a él. */
function verOriginalResumen(uuid) {
    if (uuid !== uuidEnVisor) abrirVisor(uuid);
    document.querySelector('.examenes-visor-card').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/* ------------------------------- LISTA ------------------------------- */

/*
Botón del logo de NutrIA de cada examen de la lista: abre el modal con su resumen. Con resumen dice
"Ver resumen"; sin resumen queda solo el logo, en gris, con el motivo en el tooltip, y también abre el
modal, que explica el motivo y sigue un resumen pendiente.
/listar no trae el resumen, así que al cargar la lista se consulta /examen/resumen por cada examen que
puede tenerlo, de a 4 a la vez. Sin lectura en Markdown no hay resumen, y no se consulta. Un resumen
pendiente lo sigue la lista (SEGUIMIENTO DE LA LISTA), y su modal mientras está abierto.
*/
const RESUMEN_LISTA_EN_PARALELO = 4;

/** Estados del Markdown con los que el examen puede tener resumen. Con la marca "requiere GPU", también. */
const RESUMEN_ESTADOS_CON_MARKDOWN = ['listo', 'calidad_baja', 'provisorio'];

/** Último resumen conocido de cada examen de la lista, por uuid, o null si la consulta falló. */
const resumenesLista = new Map();

/*
Cada consulta, de la lista o del modal, lleva un número: de cada examen se guarda solo la
respuesta de la consulta más reciente, para que una lenta no pise a una más nueva.
*/
let resumenListaNumero = 0;
const resumenListaNumeroGuardado = new Map();

function puedeTenerResumen(examen) {
    return RESUMEN_ESTADOS_CON_MARKDOWN.includes(examen.estado_ocr) || examen.requiere_gpu === true;
}

/**
 * Si hay resumen y, si no, el motivo. Hay resumen cuando el modal mostraría un texto: también
 * mientras espera la relectura con GPU, porque el de la lectura actual sigue valiendo.
 */
function estadoBotonResumen(examen) {
    const uuid = examen.uuid_examen;
    if (resumenesLista.has(uuid)) {
        const resumen = resumenesLista.get(uuid);
        if (resumen === null) return { disponible: false, motivo: 'No se pudo consultar el resumen.' };
        const contenido = contenidoResumen(resumen);
        return { disponible: Boolean(contenido.texto), motivo: contenido.estado };
    }
    if (!puedeTenerResumen(examen)) {
        return { disponible: false, motivo: contenidoResumen({ situacion: 'no_aplica' }).estado };
    }
    return { disponible: false, motivo: 'Consultando el resumen...' };
}

/**
 * Se llama desde renderLista. El botón nace en gris y lo completa pintarBotonResumen, porque el
 * motivo puede traer el mensaje de una falla, y ese mensaje va solo por el DOM, nunca como HTML.
 */
function htmlBotonResumen() {
    return `
        <button type="button" class="btn-accion btn-ver-resumen sin-resumen" data-accion="ver-resumen"
            data-resumen-boton aria-label="Ver el estado del resumen">
            <span class="btn-ver-resumen-logo" aria-hidden="true"></span>
            <span class="btn-ver-resumen-texto" hidden>Ver resumen</span>
        </button>`;
}

function pintarBotonResumen(boton, examen) {
    const { disponible, motivo } = estadoBotonResumen(examen);
    boton.classList.toggle('sin-resumen', !disponible);
    boton.title = disponible ? '' : motivo;
    boton.setAttribute('aria-label', disponible ? 'Ver resumen' : 'Ver el estado del resumen');
    boton.querySelector('.btn-ver-resumen-texto').hidden = !disponible;
}

/** Redibuja solo el botón del examen, como el distintivo del lector. */
function actualizarBotonResumen(uuid) {
    const examen = examenesCargados.find((e) => e.uuid_examen === uuid);
    const boton = document.querySelector(`.examenes-item[data-uuid="${CSS.escape(uuid)}"] [data-resumen-boton]`);
    if (examen && boton) pintarBotonResumen(boton, examen);
}

/**
 * Guarda la respuesta si es de la consulta más reciente del examen, redibuja su botón y decide si
 * seguirlo. Pasan por aquí las respuestas de la lista y las del modal.
 */
function guardarResumenLista(uuid, resumen, numero) {
    if (numero < (resumenListaNumeroGuardado.get(uuid) ?? 0)) return;
    resumenListaNumeroGuardado.set(uuid, numero);
    resumenesLista.set(uuid, resumen);
    actualizarBotonResumen(uuid);
    if (resumen) {
        anotarCambioResumenLista(uuid, resumen);
        anotarAvisoResumen(uuid, resumen);
    }
    decidirSeguimientoResumenLista(uuid);
}

/**
 * Si falla al cargar la lista, sin consola: el motivo queda en el tooltip, y el modal vuelve a
 * consultar al abrirse. Si falla siguiendo un resumen pendiente, el error de la consulta va a la
 * consola y se conserva lo último que se sabía: el seguimiento sigue hasta el tope, salvo con 400, 403
 * o 404, que no se arreglan solos.
 */
async function consultarResumenLista(uuid, { siguiendo = false } = {}) {
    const numero = ++resumenListaNumero;
    try {
        const { data } = await fetchAPI(
            `${API_EXAMEN}/resumen/${PACIENTE_ID}/${uuid}`,
            'consultar el resumen del examen'
        );
        guardarResumenLista(uuid, data.resumen, numero);
    } catch (error) {
        if (!siguiendo) {
            guardarResumenLista(uuid, null, numero);
            return;
        }
        console.error(error);
        if (RESUMEN_LISTA_ERRORES_FINALES.includes(error.status)) detenerSeguimientoResumenLista(uuid);
    }
}

/**
 * Se llama desde cargarExamenes, justo después de renderLista: completa los botones de toda la lista y
 * consulta los del lote. De un examen sin lectura en Markdown se olvida lo que se sabía.
 */
async function consultarResumenesLista(examenes) {
    const cola = [];
    examenes.forEach((examen) => {
        if (!estadoProblematico(examen) && puedeTenerResumen(examen)) {
            cola.push(examen.uuid_examen);
        } else {
            resumenesLista.delete(examen.uuid_examen);
        }
    });

    document.querySelectorAll('.examenes-item [data-resumen-boton]').forEach((boton) => {
        const uuid = boton.closest('.examenes-item').dataset.uuid;
        const examen = examenesCargados.find((e) => e.uuid_examen === uuid);
        if (examen) pintarBotonResumen(boton, examen);
    });

    const atender = async () => {
        while (cola.length > 0) await consultarResumenLista(cola.shift());
    };
    await Promise.all(Array.from({ length: RESUMEN_LISTA_EN_PARALELO }, atender));
}

/* ------------------------ SEGUIMIENTO DE LA LISTA ------------------------ */

/*
Con el modo automático, un examen se convierte y se resume sin que nadie abra su modal, así que la
lista sigue cada resumen pendiente:
- en cola o en curso, cada 8 s: el worker revisa sus colas cada 30 s cuando está libre, y un resumen
  tarda de 3 a 10 s;
- esperando la relectura con GPU, cada 30 s: una relectura tarda ~1 min por página, y su toma tiene un
  plazo de 25 min.
Se detiene si nada cambió en 5 minutos (30 en la relectura), contados desde el último cambio de
cualquier examen que sigue la lista, porque el worker los atiende de a uno; con el equipo con GPU
apagado la espera no tiene fin. Una consulta nueva del examen, desde su modal o al recargar la lista, lo
vuelve a seguir. Mientras su modal está abierto, lo consulta el modal y la lista no.
*/
const RESUMEN_LISTA_INTERVALO_MS = 8000;
const RESUMEN_LISTA_TOPE_MS = 5 * 60 * 1000;
const RESUMEN_LISTA_INTERVALO_RELECTURA_MS = 30000;
const RESUMEN_LISTA_TOPE_RELECTURA_MS = 30 * 60 * 1000;
const RESUMEN_LISTA_ERRORES_FINALES = [400, 403, 404];

/** Seguimientos de la lista, uno por examen: uuid → { temporizador, inicio }. */
const resumenListaSeguimientos = new Map();

/** Firma de la última respuesta guardada de cada examen, y cuándo cambió la de alguno. */
const resumenListaFirmas = new Map();
let resumenListaUltimoCambio = 0;

/** Si cambió la respuesta de un examen ya consultado, el worker avanzó: el tope vuelve a contar desde ahora. */
function anotarCambioResumenLista(uuid, resumen) {
    const firma = firmaResumen(resumen);
    const anterior = resumenListaFirmas.get(uuid);
    if (anterior !== undefined && anterior !== firma) resumenListaUltimoCambio = Date.now();
    resumenListaFirmas.set(uuid, firma);
}

/** Sigue el resumen del examen mientras está pendiente. Hay un seguimiento por examen. */
function decidirSeguimientoResumenLista(uuid) {
    if (!RESUMEN_SITUACIONES_PENDIENTES.includes(resumenesLista.get(uuid)?.situacion)) {
        detenerSeguimientoResumenLista(uuid);
        return;
    }
    if (resumenListaSeguimientos.has(uuid)) return;
    const seguimiento = { temporizador: null, inicio: Date.now() };
    resumenListaSeguimientos.set(uuid, seguimiento);
    programarConsultaResumenLista(uuid, seguimiento);
}

/** setTimeout encadenado: la consulta siguiente se programa cuando termina la anterior. */
function programarConsultaResumenLista(uuid, seguimiento) {
    const intervalo = resumenesLista.get(uuid)?.situacion === 'espera_relectura'
        ? RESUMEN_LISTA_INTERVALO_RELECTURA_MS
        : RESUMEN_LISTA_INTERVALO_MS;
    seguimiento.temporizador = setTimeout(async () => {
        if (uuid !== resumenUuid) await consultarResumenLista(uuid, { siguiendo: true });
        // La respuesta lo detuvo: el resumen ya no está pendiente, o el error no se arregla solo.
        if (resumenListaSeguimientos.get(uuid) !== seguimiento) return;

        const tope = resumenesLista.get(uuid)?.situacion === 'espera_relectura'
            ? RESUMEN_LISTA_TOPE_RELECTURA_MS
            : RESUMEN_LISTA_TOPE_MS;
        if (Date.now() - Math.max(seguimiento.inicio, resumenListaUltimoCambio) >= tope) {
            detenerSeguimientoResumenLista(uuid);
        } else {
            programarConsultaResumenLista(uuid, seguimiento);
        }
    }, intervalo);
}

function detenerSeguimientoResumenLista(uuid) {
    const seguimiento = resumenListaSeguimientos.get(uuid);
    if (seguimiento) clearTimeout(seguimiento.temporizador);
    resumenListaSeguimientos.delete(uuid);
}

/**
 * Gancho del lector (registrarEstadoLector): con la página abierta, el examen terminó de convertirse o
 * se le pidió la relectura con GPU. Si puede tener resumen, se consulta de inmediato, y desde ahí lo
 * sigue la lista: así ve el resumen nuevo de la relectura. Con su modal abierto lo consulta el modal, y
 * si ya lo estaba siguiendo, no se consulta dos veces.
 */
function anotarLecturaResumen(uuid) {
    const examen = examenesCargados.find((e) => e.uuid_examen === uuid);
    if (!examen || !puedeTenerResumen(examen)) return;
    resumenesVistosPendientes.add(uuid);
    if (uuid !== resumenUuid) consultarResumenLista(uuid);
    else if (!resumenSeguimiento) consultarResumen(uuid);
}

/* -------------------------------- AVISO -------------------------------- */

/*
Cuando un resumen queda listo con la página abierta, un aviso abajo al centro lo dice y ofrece abrir su
modal. Sale solo por un cambio visto en esta página: el resumen se vio pendiente, o el examen terminó de
convertirse o se le pidió la relectura con GPU. Un resumen que ya estaba listo al cargar no lo muestra. Se cierra con su botón, al abrir
el resumen o solo a los 30 s; Bootstrap detiene la cuenta mientras el puntero está encima. El nombre
del examen lo escribe quien lo sube: entra con textContent.
*/
const RESUMEN_AVISO_LISTO_MS = 30000;

/** Exámenes cuyo resumen se vio pendiente en esta página, o cuya lectura cambió en ella (anotarLecturaResumen). */
const resumenesVistosPendientes = new Set();

function anotarAvisoResumen(uuid, resumen) {
    if (RESUMEN_SITUACIONES_PENDIENTES.includes(resumen.situacion)) {
        resumenesVistosPendientes.add(uuid);
        return;
    }
    const visto = resumenesVistosPendientes.delete(uuid);
    if (visto && resumen.situacion === 'listo') mostrarAvisoResumen(uuid);
}

/** Uno por examen: si ya había uno, se reemplaza. */
function mostrarAvisoResumen(uuid) {
    const examen = examenesCargados.find((e) => e.uuid_examen === uuid);
    const nombre = examen?.nombre_examen || examen?.nombre_original || 'Examen';
    const contenedor = document.getElementById('resumenAvisos');
    contenedor.querySelector(`[data-uuid="${CSS.escape(uuid)}"]`)?.remove();

    const aviso = document.createElement('div');
    aviso.className = 'toast resumen-listo';
    aviso.dataset.uuid = uuid;
    aviso.setAttribute('role', 'status');
    aviso.setAttribute('aria-live', 'polite');
    aviso.setAttribute('aria-atomic', 'true');

    const cuerpo = document.createElement('div');
    cuerpo.className = 'toast-body resumen-listo-cuerpo';
    const logo = document.createElement('span');
    logo.className = 'btn-ver-resumen-logo';
    logo.setAttribute('aria-hidden', 'true');
    const texto = document.createElement('span');
    texto.className = 'resumen-listo-texto';
    texto.textContent = `El resumen de «${nombre}» está listo.`;
    const ver = document.createElement('button');
    ver.type = 'button';
    ver.className = 'lector-actualizar resumen-listo-ver';
    ver.textContent = 'Ver resumen';
    const cerrar = document.createElement('button');
    cerrar.type = 'button';
    cerrar.className = 'btn-close';
    cerrar.setAttribute('aria-label', 'Cerrar');
    cerrar.dataset.bsDismiss = 'toast';
    cuerpo.append(logo, texto, ver, cerrar);
    aviso.append(cuerpo);
    contenedor.append(aviso);

    const toast = new bootstrap.Toast(aviso, { delay: RESUMEN_AVISO_LISTO_MS });
    aviso.addEventListener('hidden.bs.toast', () => aviso.remove());
    ver.addEventListener('click', () => {
        toast.hide();
        abrirResumen(uuid);
    });
    toast.show();
}

document.addEventListener('DOMContentLoaded', () => {
    const elementoModal = document.getElementById('modalResumen');
    modalResumen = new bootstrap.Modal(elementoModal);
    elementoModal.addEventListener('hidden.bs.modal', cerrarResumen);

    // La delegación de examenes.js ignora este botón: tiene data-accion y no es suyo.
    document.getElementById('listaExamenes').addEventListener('click', (evento) => {
        const boton = evento.target.closest('[data-accion="ver-resumen"]');
        if (!boton) return;
        abrirResumen(boton.closest('.examenes-item').dataset.uuid);
    });

    // Mientras el modal se cierra, la página no se puede desplazar: el visor se abre al terminar.
    document.getElementById('btnResumenOriginal').addEventListener('click', () => {
        const uuid = resumenUuid;
        if (!uuid) return;
        elementoModal.addEventListener('hidden.bs.modal', () => verOriginalResumen(uuid), { once: true });
        modalResumen.hide();
    });

    // Reanuda una consulta fallida o detenida por el tope, que vuelve a contar desde ahora.
    document.getElementById('btnResumenActualizar').addEventListener('click', () => {
        if (!resumenUuid) return;
        detenerSeguimientoResumen();
        document.getElementById('resumenPausa').hidden = true;
        pintarEstadoResumen('neutro', 'Consultando el resumen...', { cargando: true });
        consultarResumen(resumenUuid);
    });
});
