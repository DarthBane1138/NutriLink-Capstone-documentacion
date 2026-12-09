/*
Lector de exámenes (pasos 4 y 8): visor del Markdown con su aviso de calidad, estado del
procesamiento, botones "Procesar" y "Solicitar GPU", marca de la relectura pedida e indicador
del modo automático.
Se carga después de examenes.js y comparte sus globales, así que aquí no se redeclara ningún
nombre de ese archivo: un nombre repetido entre los dos scripts impide cargar la página.
*/

/**
 * Etiquetas que puede generar el Markdown del lector. Todo lo demás se descarta, incluidos
 * a e img: un correo o una URL del PDF quedan como texto, no como enlace.
 */
const LECTOR_ETIQUETAS_PERMITIDAS = [
    'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'br', 'hr', 'strong', 'em', 'del',
    'table', 'thead', 'tbody', 'tr', 'th', 'td', 'ul', 'ol', 'li', 'blockquote', 'code', 'pre'
];

/*
Mientras el examen está en cola o procesando, el estado se consulta cada 3 s. La consulta se
detiene si en 5 minutos no cambió el estado de ningún examen que la página consultó. La cola es
una sola para todos los pacientes y se procesa de a un examen (hasta ~95 s cada uno con Docling,
según la nota del Paso 6), así que un examen puede esperar detrás de otros; mientras alguno
cambie, la cola avanza. Si nada cambia en 5 minutos, la cola se detuvo, por ejemplo porque
ninguna API la está procesando.
*/
const LECTOR_INTERVALO_MS = 3000;
const LECTOR_TOPE_MS = 5 * 60 * 1000;

/** Pestaña del visor que se muestra al abrir un examen: se recuerda la última elegida. */
let lectorPestanaActiva = 'original';

/** Código del aviso de la versión que muestra el visor, para la confirmación de "Solicitar GPU". */
let lectorAvisoVigente = null;

/** Seguimientos en curso, uno por examen: uuid → { temporizador, inicio }. */
const lectorSeguimientos = new Map();

/** Último estado visto de cada examen (uuid → "codigo|en_cola|intentos") y cuándo cambió alguno. */
const lectorFirmas = new Map();
let lectorUltimoCambio = 0;

/** Número de la consulta más reciente de cada examen, para no pintar respuestas atrasadas. */
const lectorUltimaConsulta = new Map();
let lectorConsultas = 0;

/*
LightOnOCR-2 terminaba cada página con su token de fin, <|im_end|>, y Docling lo dejaba como texto
(«Página 1 de 1&lt;\|im\_end\|>»). El worker lo quita desde el Paso 12.4, pero las versiones vlm_gpu
anteriores lo traen. Se quita al mostrarlas, escapado o no; la versión guardada no cambia.
*/
const LECTOR_FIN_DE_MODELO = /(?:<|&lt;)\\?\|im\\?_end\\?\|(?:>|&gt;)/g;

function quitarFinDeModeloLector(texto) {
    return String(texto ?? '').replace(LECTOR_FIN_DE_MODELO, '');
}

/**
 * Convierte el Markdown de un examen en HTML seguro. El algoritmo A no escapa "<", así que
 * el texto del PDF puede traer HTML, y se neutraliza en tres capas:
 * 1. Todo "<" que no abre un <br> pasa a &lt;: marked lo trata como texto y se ve tal como
 *    venía en el PDF. Solo <br>, que une las líneas de una celda, sigue siendo HTML.
 * 2. marked arma el HTML, con tablas GFM y saltos duros.
 * 3. DOMPurify deja solo las etiquetas del Markdown y ningún atributo salvo start, que
 *    conserva la numeración de una lista que no parte en 1.
 * Devuelve null si alguna librería no cargó: en ese caso el Markdown se muestra como texto
 * plano, nunca como HTML.
 */
function renderizarMarkdown(texto) {
    if (typeof marked === 'undefined' || typeof DOMPurify === 'undefined') return null;

    const fuente = quitarFinDeModeloLector(texto).replace(/<(?!br\s*\/?>)/gi, '&lt;');
    const html = marked.parse(fuente, { gfm: true, breaks: false });
    return DOMPurify.sanitize(html, {
        ALLOWED_TAGS: LECTOR_ETIQUETAS_PERMITIDAS,
        ALLOWED_ATTR: ['start'],
        ALLOW_DATA_ATTR: false,
        ALLOW_ARIA_ATTR: false
    });
}

/* ------------------------------- ESTADO ------------------------------- */

/**
 * Clase del chip según el código del estado, nunca según su descripción. Pendiente, no
 * procesable y cualquier código nuevo usan el gris de base.
 */
function claseEstadoLector(procesamiento) {
    const codigo = procesamiento.estado?.codigo;
    if (codigo === 'pendiente') return procesamiento.en_cola ? 'en-cola' : 'pendiente';
    const clases = {
        procesando: 'procesando',
        listo: 'listo',
        error: 'error',
        no_procesable: 'no-procesable',
        provisorio: 'provisorio',
        calidad_baja: 'calidad-baja'
    };
    return clases[codigo] || 'neutro';
}

/*
Provisorio y calidad baja llevan un ícono de advertencia en el chip y en la lista, además de su
color: así no se confunden con "Pendiente de confirmar", que es del estado de la subida.
*/
const LECTOR_CLASES_CON_ADVERTENCIA = ['provisorio', 'calidad-baja'];
const LECTOR_HTML_ADVERTENCIA = '<i class="bi bi-exclamation-triangle-fill" aria-hidden="true"></i>';

/** Pone el texto con textContent y, si la clase lo pide, el ícono de advertencia delante. */
function ponerTextoEstadoLector(elemento, clase, texto) {
    elemento.textContent = texto;
    if (LECTOR_CLASES_CON_ADVERTENCIA.includes(clase)) {
        elemento.insertAdjacentHTML('afterbegin', LECTOR_HTML_ADVERTENCIA);
    }
}

/** "En cola" y "Pendiente de procesar" comparten el estado pendiente: los separa en_cola. */
function textoEstadoLector(procesamiento) {
    if (procesamiento.estado?.codigo === 'pendiente' && procesamiento.en_cola) return 'En cola';
    return procesamiento.estado?.descripcion || 'Estado desconocido';
}

/*
Errores técnicos de ultimo_error. Los genera la API o el Procesador y su mensaje sirve para
diagnosticar, así que al nutricionista se le muestra un texto propio, y el original queda en el
tooltip del detalle. Van en minúscula porque completan una frase.
*/
const LECTOR_ERRORES_TECNICOS = {
    no_disponible: 'el servicio de lectura no estaba disponible',
    sin_conexion: 'no se pudo conectar con el servicio de lectura',
    tiempo_agotado: 'el servicio de lectura tardó demasiado en responder',
    descarga_fallida: 'el servicio de lectura no pudo descargar el archivo',
    firma_fallida: 'no se pudo preparar la descarga del archivo',
    guardado_fallido: 'no se pudo guardar el resultado',
    error_interno: 'el servicio de lectura tuvo un error interno',
    respuesta_invalida: 'el servicio de lectura respondió algo inesperado',
    no_autorizado: 'hay un problema de configuración del servicio de lectura; si se repite, avisa al administrador',
    entrada_invalida: 'hay un problema de configuración del servicio de lectura; si se repite, avisa al administrador'
};

/*
Motivos de no_procesable. El mensaje del Procesador ya está escrito para el nutricionista y dice
qué pasó; la indicación dice qué hacer. Son las sugerencias de la nota del Paso 7, sección 6.
*/
const LECTOR_INDICACIONES_NO_PROCESABLE = {
    no_parece_examen: 'Revisa que subiste el examen correcto.',
    sin_texto: 'Sube una foto nítida, de frente y con buena luz, o el PDF original.',
    imagen_danada: 'Vuelve a subir la imagen; si se repite, toma la foto de nuevo.',
    pdf_protegido: 'Sube una copia sin contraseña.',
    pdf_danado: 'Descarga o exporta el PDF de nuevo y súbelo.',
    pdf_sin_contenido: 'Revisa que subiste el archivo correcto.',
    demasiadas_paginas: 'Sube solo las páginas del examen.'
};

/** ultimo_error llega como "codigo: mensaje". Si no tiene esa forma, todo es el mensaje. */
function partirUltimoError(ultimoError) {
    if (!ultimoError) return { codigo: '', mensaje: '' };
    const partes = String(ultimoError).match(/^([a-z_]+):\s*([\s\S]+)$/);
    return partes
        ? { codigo: partes[1], mensaje: partes[2] }
        : { codigo: '', mensaje: String(ultimoError) };
}

/** Un código que la Web no conoce se muestra con su mensaje, como llega. */
function detalleEstadoLector(procesamiento) {
    const codigo = procesamiento.estado?.codigo;
    const { codigo: motivo, mensaje } = partirUltimoError(procesamiento.ultimo_error);
    const tecnico = LECTOR_ERRORES_TECNICOS[motivo];

    if (codigo === 'error') {
        if (!tecnico) return mensaje;
        const reintentar = procesamiento.acciones?.procesar === true
            ? ' Puedes intentarlo de nuevo con «Procesar».'
            : '';
        return `No se pudo convertir: ${tecnico}.${reintentar}`;
    }
    if (codigo === 'no_procesable') {
        const indicacion = LECTOR_INDICACIONES_NO_PROCESABLE[motivo];
        return indicacion ? `${mensaje} ${indicacion}` : mensaje;
    }
    // En cola con intentos: espera un reintento, y ultimo_error dice por qué.
    if (codigo === 'pendiente' && procesamiento.en_cola && procesamiento.intentos > 0 && mensaje) {
        return `Esperando un reintento: ${tecnico ? `${tecnico}.` : mensaje}`;
    }
    return '';
}

/** En cola o procesando: mientras dure, el estado se sigue consultando. */
function procesamientoEnCurso(procesamiento) {
    return procesamiento.en_cola === true || procesamiento.estado?.codigo === 'procesando';
}

/**
 * Todo lo que viene de la API entra como texto, nunca como HTML. El tooltip del detalle lleva el
 * ultimo_error original, para diagnosticar.
 */
function pintarChipLector(clase, texto, detalle = '', tooltip = '') {
    const chip = document.getElementById('lectorChip');
    chip.className = `lector-chip lector-${clase}`;
    ponerTextoEstadoLector(chip, clase, texto);
    const elementoDetalle = document.getElementById('lectorDetalle');
    elementoDetalle.textContent = detalle;
    elementoDetalle.title = tooltip;
}

/* ------------------------------ MARKDOWN ------------------------------ */

function mensajeSinVersion(procesamiento) {
    const codigo = procesamiento.estado?.codigo;
    if (codigo === 'pendiente' && procesamiento.en_cola) return 'El examen está en cola para convertirse a Markdown.';
    if (codigo === 'pendiente') return 'Este examen todavía no se ha convertido a Markdown.';
    if (codigo === 'procesando') return 'El examen se está convirtiendo a Markdown.';
    if (codigo === 'error') return 'No se pudo convertir el examen a Markdown.';
    if (codigo === 'no_procesable') return 'Este archivo no se puede convertir a Markdown.';
    return 'Este examen no tiene Markdown.';
}

function pintarVacioMarkdown(texto, { cargando = false } = {}) {
    const vacio = document.createElement('div');
    vacio.className = cargando
        ? 'examenes-visor-vacio lector-vacio lector-cargando'
        : 'examenes-visor-vacio lector-vacio';

    const icono = document.createElement(cargando ? 'div' : 'i');
    icono.className = cargando ? 'spinner-border text-secondary' : 'bi bi-markdown';

    const parrafo = document.createElement('p');
    parrafo.textContent = texto;

    vacio.append(icono, parrafo);
    document.getElementById('lectorMarkdown').replaceChildren(vacio);
}

/**
 * Una tabla GFM siempre lleva encabezado. Cuando la primera fila del PDF trae datos, el
 * algoritmo A lo deja vacío ("|  |  |"), y esa fila vacía se oculta.
 */
function ocultarEncabezadosVacios(contenedor) {
    contenedor.querySelectorAll('thead').forEach((encabezado) => {
        encabezado.hidden = encabezado.textContent.trim() === '';
    });
}

/*
Aviso de calidad de la versión vigente. El estilo y la indicación salen del código del aviso, nunca
de su descripción: la descripción viene de la API y va de título, y la indicación es de la Web y
dice qué revisar en el original.
*/
const LECTOR_AVISOS = {
    texto_pdf: { clase: 'texto-pdf', icono: 'bi-file-earmark-check', indicacion: '' },
    ocr: {
        clase: 'ocr',
        icono: 'bi-info-circle',
        indicacion: 'Se leyó con OCR y puede traer errores, como una coma decimal leída como punto. '
            + 'Compara con el original los valores que vayas a usar.'
    },
    calidad_baja_pendiente: {
        clase: 'calidad-baja-pendiente',
        icono: 'bi-exclamation-triangle',
        indicacion: 'La lectura no alcanzó la calidad mínima: puede tener datos faltantes o mal leídos. '
            + 'Usa el original como referencia hasta que llegue la relectura con GPU.'
    },
    gpu: { clase: 'gpu', icono: 'bi-check2-circle', indicacion: '' },
    gpu_calidad_baja: {
        clase: 'gpu-calidad-baja',
        icono: 'bi-exclamation-octagon',
        indicacion: 'Ni la relectura con GPU logró una lectura confiable. Usa el original como referencia.'
    }
};
const LECTOR_AVISO_DESCONOCIDO = { clase: 'neutro', icono: 'bi-info-circle', indicacion: '' };

/*
La negrita depende de la ruta, no del aviso: Docling no la entrega, y texto_pdf también puede llegar
por Docling cuando solo usó la capa de texto del PDF. LightOnOCR-2 (vlm_gpu) conserva solo el 21 % de
las marcas, y pierde la mayoría de las de los valores fuera de rango (nota del Paso 10).
*/
const LECTOR_RUTAS_SIN_NEGRITA = ['docling_cpu', 'vlm_gpu'];
const LECTOR_NOTA_SIN_NEGRITA = 'No conserva la negrita: si el laboratorio marca los valores fuera de '
    + 'rango solo con negrita, revísalos en el original.';

function pintarParrafoAvisoLector(id, texto) {
    const parrafo = document.getElementById(id);
    parrafo.textContent = texto;
    parrafo.hidden = !texto;
}

function pintarAvisoLector(version) {
    const aviso = document.getElementById('lectorAviso');
    const titulo = version.aviso?.descripcion || '';
    if (!titulo) {
        aviso.hidden = true;
        return;
    }

    const estilo = LECTOR_AVISOS[version.aviso.codigo] || LECTOR_AVISO_DESCONOCIDO;
    aviso.className = `lector-aviso lector-aviso-${estilo.clase}`;
    document.getElementById('lectorAvisoIcono').className = `bi ${estilo.icono} lector-aviso-icono`;
    document.getElementById('lectorAvisoTitulo').textContent = titulo;
    pintarParrafoAvisoLector('lectorAvisoIndicacion', estilo.indicacion);
    pintarParrafoAvisoLector('lectorAvisoNegrita',
        LECTOR_RUTAS_SIN_NEGRITA.includes(version.ruta) ? LECTOR_NOTA_SIN_NEGRITA : '');
    aviso.hidden = false;
}

/**
 * Si hay versión vigente se muestra, sea cual sea el estado: desde el Paso 8 un examen
 * puede tener una versión y, a la vez, una relectura en curso.
 */
function pintarMarkdownLector(datos) {
    const contenedor = document.getElementById('lectorMarkdown');
    const version = datos.version_vigente;
    lectorAvisoVigente = version?.aviso?.codigo ?? null;

    if (!version) {
        document.getElementById('lectorAviso').hidden = true;
        pintarVacioMarkdown(mensajeSinVersion(datos.procesamiento));
        return;
    }

    pintarAvisoLector(version);

    const html = renderizarMarkdown(version.markdown);
    if (html === null) {
        const nota = document.createElement('p');
        nota.className = 'lector-nota';
        nota.textContent = 'No se pudo cargar el visor de Markdown: se muestra el texto sin formato.';
        const texto = document.createElement('pre');
        texto.className = 'lector-texto-plano';
        texto.textContent = quitarFinDeModeloLector(version.markdown);
        contenedor.replaceChildren(nota, texto);
        return;
    }

    contenedor.innerHTML = html;
    ocultarEncabezadosVacios(contenedor);
    contenedor.scrollTop = 0;
}

/* -------------------------------- VISOR -------------------------------- */

function mostrarPestanaLector(pestana) {
    lectorPestanaActiva = pestana;
    const esMarkdown = pestana === 'markdown';

    document.getElementById('panelOriginal').hidden = esMarkdown;
    document.getElementById('panelMarkdown').hidden = !esMarkdown;
    document.querySelectorAll('#lectorPestanas [data-pestana]').forEach((boton) => {
        const activa = boton.dataset.pestana === pestana;
        boton.classList.toggle('active', activa);
        boton.setAttribute('aria-selected', String(activa));
    });
}

function pintarLector(datos) {
    const procesamiento = datos.procesamiento;
    const detalle = detalleEstadoLector(procesamiento);
    pintarChipLector(
        claseEstadoLector(procesamiento),
        textoEstadoLector(procesamiento),
        detalle,
        detalle ? procesamiento.ultimo_error || '' : ''
    );
    document.getElementById('lectorSpinner').hidden = !procesamientoEnCurso(procesamiento);
    document.getElementById('lectorPausa').hidden = true;
    // La API decide si el examen se puede procesar o releer con GPU: aquí no se repiten las reglas.
    document.getElementById('btnProcesar').hidden = procesamiento.acciones?.procesar !== true;
    document.getElementById('btnPedirGpu').hidden = procesamiento.acciones?.pedir_gpu !== true;
    pintarMarcaGpuLector(procesamiento);
    pintarMarkdownLector(datos);
}

/** Mientras no hay una respuesta vigente de /markdown, no se ofrece ninguna acción ni la marca. */
function ocultarAccionesLector() {
    document.getElementById('btnProcesar').hidden = true;
    document.getElementById('btnPedirGpu').hidden = true;
    document.getElementById('lectorGpu').hidden = true;
}

/** La consulta automática se detuvo sin llegar a un estado final: se ofrece reanudarla. */
function mostrarPausaLector(texto) {
    document.getElementById('lectorSpinner').hidden = true;
    document.getElementById('lectorPausaTexto').textContent = texto;
    document.getElementById('lectorPausa').hidden = false;
}

/**
 * Sin ventana emergente: el original pudo abrirse bien, y si falló ya mostró la suya. Si el
 * panel seguía esperando la primera respuesta, el indicador de carga se cambia por el error;
 * si ya mostraba algo, se conserva.
 */
function mostrarErrorConsultaLector(error) {
    console.error(error);
    pintarChipLector('error', 'No se pudo consultar el Markdown',
        error.status ? error.message : 'No hubo respuesta de la API.');
    ocultarAccionesLector();
    mostrarPausaLector('');
    if (document.querySelector('#lectorMarkdown .lector-cargando')) {
        pintarVacioMarkdown('No se pudo consultar el Markdown de este examen.');
    }
}

/**
 * Consulta /markdown. La respuesta se usa solo si no salió después otra consulta del mismo
 * examen, que es la que manda: actualiza su distintivo en la lista y, si el examen sigue
 * abierto en el visor, también la barra y el Markdown.
 */
async function consultarLector(uuid) {
    const numero = ++lectorConsultas;
    lectorUltimaConsulta.set(uuid, numero);

    const { data } = await fetchAPI(
        `${API_EXAMEN}/markdown/${PACIENTE_ID}/${uuid}`,
        'consultar el Markdown del examen'
    );
    if (lectorUltimaConsulta.get(uuid) === numero) {
        anotarCambioLector(uuid, data.procesamiento);
        registrarEstadoLector(uuid, data.procesamiento);
        if (uuid === uuidEnVisor) pintarLector(data);
    }
    return data;
}

/**
 * Consulta el estado y, si el examen sigue en cola o procesando, lo sigue cada 3 s. Se usa al
 * abrir un examen, con el botón "Actualizar" y después de pedir el procesamiento o la GPU.
 */
async function refrescarLector(uuid) {
    try {
        const datos = await consultarLector(uuid);
        if (procesamientoEnCurso(datos.procesamiento)) seguirLector(uuid);
        else detenerSeguimientoLector(uuid);
    } catch (error) {
        detenerSeguimientoLector(uuid);
        if (uuid === uuidEnVisor) mostrarErrorConsultaLector(error);
    }
}

/** Se llama desde abrirVisor al elegir un examen. */
async function abrirLector(uuid) {
    document.getElementById('lectorEstado').hidden = false;
    document.getElementById('lectorPestanas').hidden = false;
    mostrarPestanaLector(lectorPestanaActiva);

    pintarChipLector('neutro', 'Consultando el Markdown...');
    document.getElementById('lectorSpinner').hidden = true;
    document.getElementById('lectorPausa').hidden = true;
    ocultarAccionesLector();
    document.getElementById('lectorAviso').hidden = true;
    lectorAvisoVigente = null;
    pintarVacioMarkdown('Consultando el Markdown...', { cargando: true });

    await refrescarLector(uuid);
}

/**
 * Se llama desde limpiarVisor. La pestaña elegida se conserva para el próximo examen, y los
 * seguimientos siguen en segundo plano.
 */
function cerrarLector() {
    document.getElementById('lectorEstado').hidden = true;
    document.getElementById('lectorPestanas').hidden = true;
    document.getElementById('panelOriginal').hidden = false;
    document.getElementById('panelMarkdown').hidden = true;
}

/* ----------------------------- SEGUIMIENTO ----------------------------- */

/**
 * Consulta cada 3 s, con setTimeout encadenado para que las consultas no se solapen. Hay un
 * seguimiento por examen, así que sigue aunque se abra otro.
 */
function seguirLector(uuid) {
    if (lectorSeguimientos.has(uuid)) return;
    const seguimiento = { temporizador: null, inicio: Date.now() };
    lectorSeguimientos.set(uuid, seguimiento);
    programarConsultaLector(uuid, seguimiento);
}

function programarConsultaLector(uuid, seguimiento) {
    seguimiento.temporizador = setTimeout(async () => {
        try {
            const datos = await consultarLector(uuid);
            // Otro camino lo detuvo o lo reemplazó mientras se consultaba.
            if (lectorSeguimientos.get(uuid) !== seguimiento) return;

            if (!procesamientoEnCurso(datos.procesamiento)) {
                detenerSeguimientoLector(uuid);
            } else if (Date.now() - Math.max(seguimiento.inicio, lectorUltimoCambio) >= LECTOR_TOPE_MS) {
                detenerSeguimientoLector(uuid);
                if (uuid === uuidEnVisor) mostrarPausaLector('La consulta automática se detuvo: nada cambió en 5 minutos.');
            } else {
                programarConsultaLector(uuid, seguimiento);
            }
        } catch (error) {
            if (lectorSeguimientos.get(uuid) !== seguimiento) return;
            detenerSeguimientoLector(uuid);
            if (uuid === uuidEnVisor) mostrarErrorConsultaLector(error);
        }
    }, LECTOR_INTERVALO_MS);
}

function detenerSeguimientoLector(uuid) {
    const seguimiento = lectorSeguimientos.get(uuid);
    if (seguimiento) clearTimeout(seguimiento.temporizador);
    lectorSeguimientos.delete(uuid);
}

/**
 * Si el estado de un examen ya consultado cambió, la cola avanzó, y el tope de todos los
 * seguimientos vuelve a contar desde ahora. La primera consulta de un examen no cuenta como cambio.
 */
function anotarCambioLector(uuid, procesamiento) {
    const firma = `${procesamiento.estado?.codigo}|${procesamiento.en_cola === true}|${procesamiento.intentos}`;
    const anterior = lectorFirmas.get(uuid);
    if (anterior !== undefined && anterior !== firma) lectorUltimoCambio = Date.now();
    lectorFirmas.set(uuid, firma);
}

/* -------------------------------- LISTA -------------------------------- */

/*
El distintivo de cada examen sale de estado_ocr y en_cola, que trae /listar desde el Paso 7.
Los textos son propios: más cortos que la descripción del catálogo y, en la lista, dicen
"Markdown". descripcion_estado_ocr se usa solo si llega un código que la Web no conoce.
*/
const LECTOR_TEXTOS_LISTA = {
    pendiente: 'No procesado',
    procesando: 'Procesando',
    listo: 'Markdown listo',
    error: 'Error al procesar',
    no_procesable: 'No procesable',
    provisorio: 'Provisorio',
    calidad_baja: 'Calidad baja'
};

/** Texto y clase del distintivo, o null si no corresponde mostrar nada. */
function distintivoLector(examen) {
    const codigo = examen.estado_ocr;
    const enCola = codigo === 'pendiente' && examen.en_cola === true;
    const texto = enCola ? 'En cola' : (LECTOR_TEXTOS_LISTA[codigo] || examen.descripcion_estado_ocr);
    if (!texto) return null;
    return { texto, clase: claseEstadoLector({ estado: { codigo }, en_cola: enCola }) };
}

/**
 * Se llama desde renderLista, solo para exámenes con el archivo confirmado. Deja siempre el
 * elemento, aunque esté oculto, para poder actualizarlo después sin rehacer la lista.
 */
function htmlDistintivoLector(examen) {
    const distintivo = distintivoLector(examen);
    if (!distintivo) return '<div class="examenes-badge lector-badge" data-lector-badge hidden></div>';
    const icono = LECTOR_CLASES_CON_ADVERTENCIA.includes(distintivo.clase) ? LECTOR_HTML_ADVERTENCIA : '';
    return `<div class="examenes-badge lector-badge lector-${distintivo.clase}" data-lector-badge>${icono}${escaparHtml(distintivo.texto)}</div>`;
}

/** Redibuja solo el distintivo del examen, para no perder un clic a medio hacer en la lista. */
function actualizarDistintivoLector(uuid) {
    const examen = examenesCargados.find((e) => e.uuid_examen === uuid);
    const elemento = document.querySelector(`.examenes-item[data-uuid="${CSS.escape(uuid)}"] [data-lector-badge]`);
    if (!examen || !elemento) return;

    const distintivo = distintivoLector(examen);
    elemento.className = distintivo
        ? `examenes-badge lector-badge lector-${distintivo.clase}`
        : 'examenes-badge lector-badge';
    ponerTextoEstadoLector(elemento, distintivo?.clase, distintivo ? distintivo.texto : '');
    elemento.hidden = !distintivo;
}

/**
 * Cada respuesta de /markdown deja al día el examen en memoria, con los mismos campos que trae
 * /listar, y redibuja solo su distintivo. Al recargar la lista, manda lo que trae /listar. Se avisa
 * al resumen si el examen terminó de convertirse (estaba en cola o procesando y ya no) o si apareció
 * la marca "requiere GPU", que pone "Solicitar GPU" o el control de calidad.
 */
function registrarEstadoLector(uuid, procesamiento) {
    const examen = examenesCargados.find((e) => e.uuid_examen === uuid);
    const seConvertia = examen?.en_cola === true || examen?.estado_ocr === 'procesando';
    const pidioGpu = examen !== undefined && examen.requiere_gpu !== true && procesamiento.requiere_gpu === true;
    if (examen && procesamiento.estado?.codigo) {
        examen.estado_ocr = procesamiento.estado.codigo;
        examen.descripcion_estado_ocr = procesamiento.estado.descripcion;
        examen.en_cola = procesamiento.en_cola === true;
        examen.requiere_gpu = procesamiento.requiere_gpu === true;
    }
    actualizarDistintivoLector(uuid);
    if ((seConvertia && !procesamientoEnCurso(procesamiento)) || pidioGpu) anotarLecturaResumen(uuid);
}

/**
 * Se llama desde cargarExamenes: sigue los exámenes que llegan en cola o procesando, aunque nadie
 * los abra. Con el modo automático, una subida entra sola a la cola, sin que nadie apriete "Procesar".
 */
function seguirExamenesEnCursoLector(examenes) {
    examenes
        .filter((examen) => examen.en_cola === true || examen.estado_ocr === 'procesando')
        .forEach((examen) => seguirLector(examen.uuid_examen));
}

/* ------------------------------ PROCESAR ------------------------------ */

/**
 * Pide convertir el examen abierto. La API lo pone en la cola y responde 202 sin esperar al
 * Procesador; desde ahí el estado se consulta hasta que termine. Si responde 409 (el examen
 * cambió de estado) u otro error, se muestra su mensaje y se vuelve a consultar el estado.
 */
async function procesarExamenLector() {
    const uuid = uuidEnVisor;
    if (!uuid) return;

    const boton = document.getElementById('btnProcesar');
    boton.disabled = true;
    try {
        await fetchAPI(
            `${API_EXAMEN}/procesar/${PACIENTE_ID}/${uuid}`,
            'pedir el procesamiento del examen',
            { method: 'POST' }
        );
    } catch (error) {
        manejarErrorApi(error, 'No se pudo pedir el procesamiento del examen');
    }
    await refrescarLector(uuid);
    boton.disabled = false;
}

/* --------------------------------- GPU --------------------------------- */

/**
 * fecha_solicitud_gpu es un instante (ISO con Z), no una fecha civil, así que sí corresponde
 * construir un Date y mostrarlo en la hora del navegador. Si no es válida, la marca va sin fecha.
 */
function formatearSolicitudGpu(valor) {
    if (!valor) return '';
    const fecha = new Date(valor);
    if (Number.isNaN(fecha.getTime())) return '';
    return fecha.toLocaleString('es-CL', {
        day: '2-digit', month: '2-digit', year: 'numeric',
        hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
    });
}

/**
 * La marca "requiere GPU" es independiente del estado: un examen listo puede tener su versión y,
 * a la vez, la relectura pedida. Un provisorio la trae siempre, puesta por el control de calidad.
 */
function pintarMarcaGpuLector(procesamiento) {
    const marca = document.getElementById('lectorGpu');
    marca.hidden = procesamiento.requiere_gpu !== true;
    if (marca.hidden) return;

    const fecha = formatearSolicitudGpu(procesamiento.fecha_solicitud_gpu);
    document.getElementById('lectorGpuTexto').textContent = fecha
        ? `Relectura con GPU pendiente · desde el ${fecha}`
        : 'Relectura con GPU pendiente';
}

/**
 * Pide releer con la GPU el examen abierto. La API solo lo marca y responde 202, sin esperar: el
 * worker lo toma en los pasos 9 y 10, así que aquí no se sigue el estado. Pedirlo dos veces no es
 * un error: responde 202 con "ya estaba marcado". La marca no se quita desde la Web, por eso se
 * pide confirmación. Al final se vuelve a consultar, para mostrar la marca y ocultar el botón.
 * Sobre una lectura que ya viene de la GPU con calidad baja, otra relectura usa el mismo modelo y los
 * mismos umbrales sin muestreo (nota del Paso 10): la confirmación lo advierte.
 */
async function solicitarGpuLector() {
    const uuid = uuidEnVisor;
    if (!uuid) return;

    const advertencia = lectorAvisoVigente === 'gpu_calidad_baja'
        ? 'Este examen ya se releyó con GPU y no alcanzó la calidad mínima: una nueva relectura usa el mismo '
            + 'modelo y lo más probable es que dé el mismo resultado, con una versión más. '
        : '';
    const confirmado = await confirmar(
        '¿Solicitar la relectura con GPU?',
        `${advertencia}El examen conserva su Markdown actual hasta que llegue la relectura, que se hace en el `
            + 'equipo con GPU cuando está encendido. La solicitud no se puede anular desde aquí.',
        'Sí, solicitar'
    );
    if (!confirmado) return;

    const boton = document.getElementById('btnPedirGpu');
    boton.disabled = true;
    try {
        const { data } = await fetchAPI(
            `${API_EXAMEN}/pedir_gpu/${PACIENTE_ID}/${uuid}`,
            'solicitar la relectura con GPU',
            { method: 'POST' }
        );
        mostrarExito(data.mensaje || 'Se solicitó la relectura con GPU.');
    } catch (error) {
        manejarErrorApi(error, 'No se pudo solicitar la relectura con GPU');
    }
    await refrescarLector(uuid);
    boton.disabled = false;
}

/* -------------------------- MODO AUTOMÁTICO -------------------------- */

/**
 * Con el modo automático, cada subida confirmada entra sola a la cola. Solo se informa: el modo se
 * cambia en la base, no desde la Web, y se consulta una vez al cargar la página. Si la consulta
 * falla, el indicador no aparece: no es una acción del nutricionista, así que no hay ventana.
 */
async function cargarModoAutomaticoLector() {
    try {
        const { data } = await fetchAPI(`${API_EXAMEN}/modo_automatico`, 'consultar el modo automático');
        const activo = data.modo_automatico?.activo === true;
        document.getElementById('lectorModo').className = activo ? 'lector-modo lector-modo-activo' : 'lector-modo';
        document.getElementById('lectorModoIcono').className = activo ? 'bi bi-lightning-charge-fill' : 'bi bi-hand-index';
        document.getElementById('lectorModoTexto').textContent = activo
            ? 'Procesamiento automático: cada examen subido se convierte a Markdown solo.'
            : 'Procesamiento a pedido: convierte cada examen con «Procesar».';
        document.getElementById('lectorModo').hidden = false;
    } catch (error) {
        console.error('No se pudo consultar el modo automático:', error);
    }
}

document.addEventListener('DOMContentLoaded', () => {
    // Sin sesión o sin paciente, examenes.js redirige o avisa: no se llama a la API.
    if (haySesionActiva() && PACIENTE_ID) cargarModoAutomaticoLector();

    document.getElementById('lectorPestanas').addEventListener('click', (evento) => {
        const boton = evento.target.closest('[data-pestana]');
        if (boton) mostrarPestanaLector(boton.dataset.pestana);
    });

    document.getElementById('btnProcesar').addEventListener('click', procesarExamenLector);
    document.getElementById('btnPedirGpu').addEventListener('click', solicitarGpuLector);

    document.getElementById('btnLectorVerOriginal').addEventListener('click', () => mostrarPestanaLector('original'));

    document.getElementById('btnLectorActualizar').addEventListener('click', () => {
        if (!uuidEnVisor) return;
        document.getElementById('lectorPausa').hidden = true;
        document.getElementById('lectorSpinner').hidden = false;
        refrescarLector(uuidEnVisor);
    });
});
