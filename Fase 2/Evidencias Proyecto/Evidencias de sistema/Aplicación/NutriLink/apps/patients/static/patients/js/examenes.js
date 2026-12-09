const API_EXAMEN = 'https://nutrilinkapi-production.up.railway.app/api_nutrilink/examen';
const PACIENTE_ID = document.getElementById('id_paciente')?.value || null;

const LIMITE_PAGINA = 50;
const TIPOS_PERMITIDOS = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
const TAMANO_MAXIMO = 5 * 1024 * 1024;

let examenesCargados = [];
let desplazamiento = 0;
let modalSubida = null;
let citaAsociada = null;
let examenSeleccionado = null;
// Examen pedido en el visor. examenSeleccionado se fija recién cuando carga el original, y el
// visor y el lector necesitan saber antes cuál se eligió, para descartar respuestas viejas.
let uuidEnVisor = null;

async function fetchAPI(url, contexto, options = {}) {
    const response = await fetchProtegido(url, options);
    const data = await response.json().catch(() => ({}));
    if (!response.ok || data.status === 'error') {
        const error = new Error(data.mensaje || data.detalle_db || `Error al ${contexto}`);
        error.status = response.status;
        throw error;
    }
    return { response, data };
}

/**
 * fecha_examen es una columna date, pero la API la entrega serializada como
 * medianoche UTC ("2026-09-23T00:00:00.000Z"). Construir un Date con eso muestra
 * el día anterior en Chile, así que no se construye: se leen los componentes de
 * la cadena tal como vienen. Devuelve null si el valor no trae una fecha.
 */
function formatearFechaCivil(valor) {
    if (!valor) return null;
    const partes = String(valor).match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!partes) return null;
    const [, anio, mes, dia] = partes;
    return `${dia}-${mes}-${anio}`;
}

/** fecha_carga sí es un instante, así que se muestra en la zona del navegador. */
function formatearInstante(valor) {
    if (!valor) return '—';
    const fecha = new Date(valor);
    return Number.isNaN(fecha.getTime()) ? String(valor) : fecha.toLocaleDateString('es-CL');
}

/** La fecha que representa al examen: la del examen y, si no hay, la de carga. */
function formatearFechaExamen(examen) {
    return formatearFechaCivil(examen.fecha_examen) || formatearInstante(examen.fecha_carga);
}

function formatearTamano(bytes) {
    const n = Number(bytes);
    if (!Number.isFinite(n) || n <= 0) return '—';
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
    return `${(n / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
}

function iconoTipo(tipoMime) {
    return tipoMime === 'application/pdf' ? 'bi-file-earmark-pdf' : 'bi-file-earmark-image';
}

function etiquetaFormato(tipoMime) {
    const mapa = {
        'application/pdf': 'PDF',
        'image/jpeg': 'JPG',
        'image/png': 'PNG',
        'image/webp': 'WEBP'
    };
    return mapa[tipoMime] || '—';
}

/**
 * La API ya resuelve quién cargó el examen: si se borró al profesional devuelve
 * "Profesional dado de baja", así que acá no hay nada que resolver.
 */
function textoOrigen(examen) {
    if (examen.cargado_por_el_paciente) return 'Subido por el paciente';
    return examen.cargado_por_nutricionista || 'Origen no registrado';
}

/**
 * Se marcan solo los estados problemáticos conocidos: cualquier otro valor del
 * catálogo se trata como archivo disponible.
 */
function estadoProblematico(examen) {
    const estado = String(examen.estado_archivo || '').toLowerCase();
    if (estado === 'pendiente') return 'pendiente';
    if (estado === 'error') return 'error';
    return null;
}

/**
 * La fecha de hoy en hora local. No sirve toISOString(), que entrega la fecha UTC
 * y de noche en Chile ya marca el día siguiente.
 */
function fechaDeHoy() {
    const hoy = new Date();
    const mes = String(hoy.getMonth() + 1).padStart(2, '0');
    const dia = String(hoy.getDate()).padStart(2, '0');
    return `${hoy.getFullYear()}-${mes}-${dia}`;
}

function mostrarExito(texto) {
    Swal.fire({
        title: '¡Listo!',
        text: texto,
        icon: 'success',
        timer: 2000,
        showConfirmButton: false
    });
}

function manejarErrorApi(error, fallback) {
    let titulo = 'Error';
    if (error.status === 403) titulo = 'Sin acceso';
    else if (error.status === 404) titulo = 'No encontrado';
    else if (error.status === 502) titulo = 'Almacenamiento no disponible';

    Swal.fire({
        title: titulo,
        text: error.message || fallback,
        icon: 'error'
    });
    console.error(error);
}

function fechaDeOrden(examen) {
    return String(examen.fecha_examen || examen.fecha_carga || '');
}

/**
 * La lista se arma con innerHTML, así que todo texto que viene de la API se escapa
 * antes de insertarlo. El nombre del examen lo escribe quien lo sube, que puede ser
 * el paciente, y un nombre con HTML se ejecutaría en el navegador del nutricionista.
 */
function escaparHtml(valor) {
    const reemplazos = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
    return String(valor ?? '').replace(/[&<>"']/g, (caracter) => reemplazos[caracter]);
}

function renderLista(examenes) {
    const contenedor = document.getElementById('listaExamenes');
    const filas = Array.isArray(examenes) ? examenes : [];

    if (filas.length === 0) {
        contenedor.innerHTML = '<li class="examenes-vacio">Este paciente no tiene exámenes registrados.</li>';
        return;
    }

    contenedor.innerHTML = filas.map((examen) => {
        const problema = estadoProblematico(examen);
        const badge = problema
            ? `<div class="examenes-badge ${problema}">${problema === 'pendiente' ? 'Pendiente de confirmar' : 'Error al subir'}</div>`
            : '';
        const detalle = problema
            ? ''
            : escaparHtml(`${etiquetaFormato(examen.tipo_mime)} · ${formatearTamano(examen.tamano_bytes)}`);
        const tipo = examen.tipo_examen ? `${escaparHtml(examen.tipo_examen)}${detalle ? ' · ' : ''}` : '';
        const nombre = escaparHtml(examen.nombre_examen || examen.nombre_original || 'Sin nombre');
        // Estado de la conversión a Markdown: solo tiene sentido si el archivo está confirmado.
        const lector = problema ? '' : htmlDistintivoLector(examen);

        return `
            <li class="examenes-item ${problema ? 'sin-archivo' : ''} ${examen.uuid_examen === examenSeleccionado?.uuid_examen ? 'activo' : ''}" data-uuid="${escaparHtml(examen.uuid_examen)}">
                <i class="bi ${iconoTipo(examen.tipo_mime)} examenes-icono"></i>
                <div class="examenes-datos">
                    <div class="examenes-nombre">${nombre}</div>
                    <div class="examenes-meta">${tipo}${detalle}</div>
                    <div class="examenes-meta">${escaparHtml(textoOrigen(examen))}</div>
                    ${badge}
                    ${lector}
                    <div class="examenes-acciones">
                        ${problema ? `
                            <button type="button" class="btn-accion" data-accion="reintentar">
                                <i class="bi bi-arrow-clockwise"></i> Reintentar
                            </button>` : ''}
                        <button type="button" class="btn-accion btn-eliminar" data-accion="eliminar"
                            ${examen.cargado_por_el_paciente
                                ? 'disabled title="Subido por el paciente: solo él puede eliminarlo"'
                                : ''}>
                            <i class="bi bi-trash"></i> Eliminar
                        </button>
                    </div>
                </div>
                <div class="examenes-lado">
                    <div class="examenes-fecha">${escaparHtml(formatearFechaExamen(examen))}</div>
                    ${problema ? '' : htmlBotonResumen()}
                </div>
            </li>
        `;
    }).join('');
}

async function cargarExamenes({ reiniciar = false } = {}) {
    if (reiniciar) {
        examenesCargados = [];
        desplazamiento = 0;
    }

    const btnVerMas = document.getElementById('btnVerMas');

    try {
        const { data } = await fetchAPI(
            `${API_EXAMEN}/listar/${PACIENTE_ID}?limite=${LIMITE_PAGINA}&desplazamiento=${desplazamiento}`,
            'cargar los exámenes'
        );

        const lote = Array.isArray(data.examenes) ? data.examenes : [];
        examenesCargados = examenesCargados.concat(lote);
        desplazamiento += lote.length;

        examenesCargados.sort((a, b) => fechaDeOrden(b).localeCompare(fechaDeOrden(a)));

        renderLista(examenesCargados);
        seguirExamenesEnCursoLector(lote);
        consultarResumenesLista(lote);
        btnVerMas.hidden = lote.length < LIMITE_PAGINA;
    } catch (error) {
        manejarErrorApi(error, 'No se pudieron cargar los exámenes');
        btnVerMas.hidden = true;
        if (examenesCargados.length === 0) {
            document.getElementById('listaExamenes').innerHTML =
                '<li class="examenes-vacio">No se pudieron cargar los exámenes.</li>';
        }
    }
}

function haySesionActiva() {
    return Boolean(localStorage.getItem('jwt_token') || sessionStorage.getItem('jwt_token'));
}

/* ------------------------ BORRADO Y REINTENTO ------------------------ */

async function confirmar(titulo, texto, textoConfirmar = 'Sí, continuar') {
    const resultado = await Swal.fire({
        title: titulo,
        text: texto,
        icon: 'warning',
        showCancelButton: true,
        confirmButtonText: textoConfirmar,
        cancelButtonText: 'Cancelar'
    });
    return resultado.isConfirmed;
}

/**
 * Solo puede borrar quien subió el examen: si lo cargó el paciente, la API
 * responde 403. El botón ya viene deshabilitado en ese caso, pero igual se
 * maneja el código por si la regla del servidor es más estricta.
 */
async function eliminarExamen(uuid) {
    const examen = examenesCargados.find((e) => e.uuid_examen === uuid);
    if (!examen) return;

    const nombre = examen.nombre_examen || examen.nombre_original || 'este examen';
    const confirmado = await confirmar(
        '¿Eliminar el examen?',
        `Se eliminará "${nombre}".`,
        'Sí, eliminar'
    );
    if (!confirmado) return;

    Swal.fire({
        title: 'Eliminando...',
        allowOutsideClick: false,
        didOpen: () => Swal.showLoading()
    });

    try {
        await fetchAPI(
            `${API_EXAMEN}/eliminar/${PACIENTE_ID}/${uuid}`,
            'eliminar el examen',
            { method: 'DELETE' }
        );

        Swal.close();
        if (examenSeleccionado?.uuid_examen === uuid) limpiarVisor();
        mostrarExito('El examen se eliminó.');
    } catch (error) {
        Swal.close();
        manejarErrorApi(error, 'No se pudo eliminar el examen');
    }

    await cargarExamenes({ reiniciar: true });
}

/**
 * Reintenta la confirmación de un examen que quedó pendiente, por ejemplo si se
 * cortó la conexión después de subir el archivo pero antes de confirmarlo.
 */
async function reintentarConfirmacion(uuid) {
    Swal.fire({
        title: 'Confirmando el examen...',
        allowOutsideClick: false,
        didOpen: () => Swal.showLoading()
    });

    try {
        await fetchAPI(
            `${API_EXAMEN}/confirmar_subida/${PACIENTE_ID}/${uuid}`,
            'confirmar el examen',
            { method: 'POST' }
        );
        Swal.close();
        mostrarExito('El examen quedó disponible.');
    } catch (error) {
        Swal.close();

        // 409: el archivo nunca llegó al almacenamiento, así que reintentar no
        // va a servir nunca. Hay que borrar el registro y subirlo de nuevo.
        if (error.status === 409) {
            await Swal.fire({
                title: 'El archivo no llegó',
                text: 'El archivo no está en el almacenamiento, así que este registro no se puede recuperar. Elimínalo y vuelve a subir el examen.',
                icon: 'warning'
            });
        } else if (error.status === 422) {
            await Swal.fire({
                title: 'Archivo rechazado',
                text: `${error.message} Elimina este registro y sube el archivo de nuevo.`,
                icon: 'error'
            });
        } else {
            manejarErrorApi(error, 'No se pudo confirmar el examen');
        }
    }

    await cargarExamenes({ reiniciar: true });
}

/* -------------------------------- VISOR -------------------------------- */

function marcarItemActivo(uuid) {
    document.querySelectorAll('.examenes-item').forEach((item) => {
        item.classList.toggle('activo', item.dataset.uuid === uuid);
    });
}

function limpiarVisor() {
    document.getElementById('visorContenido').innerHTML = `
        <div class="examenes-visor-vacio">
            <i class="bi bi-file-earmark-medical"></i>
            <p>Ningún examen seleccionado</p>
        </div>`;
    document.getElementById('visorTitulo').textContent = 'Visor';
    document.getElementById('visorSubtexto').textContent = 'Selecciona un examen de la lista para verlo aquí';
    document.getElementById('visorAcciones').hidden = true;
    examenSeleccionado = null;
    uuidEnVisor = null;
    marcarItemActivo(null);
    cerrarLector();
}

/**
 * Pide una URL firmada nueva cada vez. Duran 5 minutos, así que no sirve guardar
 * la de la vez anterior ni pedirlas al construir la lista.
 */
async function pedirUrlDescarga(uuid, contexto) {
    const { data } = await fetchAPI(
        `${API_EXAMEN}/solicitar_descarga/${PACIENTE_ID}/${uuid}`,
        contexto
    );
    if (!data.descarga?.url) {
        throw new Error('La API no devolvió el enlace del archivo.');
    }
    return data.descarga;
}

async function abrirVisor(uuid) {
    const examen = examenesCargados.find((e) => e.uuid_examen === uuid);
    if (!examen || estadoProblematico(examen)) return;

    uuidEnVisor = uuid;
    marcarItemActivo(uuid);
    abrirLector(uuid);

    const contenedor = document.getElementById('visorContenido');
    contenedor.innerHTML = `
        <div class="examenes-visor-vacio">
            <div class="spinner-border text-secondary" role="status"></div>
            <p>Abriendo el examen...</p>
        </div>`;
    document.getElementById('visorAcciones').hidden = true;

    try {
        const descarga = await pedirUrlDescarga(uuid, 'abrir el examen');
        // Si mientras tanto se eligió otro examen, esta respuesta ya no sirve: el original y
        // el Markdown tienen que ser del mismo examen.
        if (uuidEnVisor !== uuid) return;
        const tipo = descarga.tipo_mime || examen.tipo_mime;

        // Reemplazar el contenido descarta el src anterior, para no dejar
        // enlaces firmados colgando en el DOM.
        contenedor.innerHTML = '';

        if (tipo === 'application/pdf') {
            const iframe = document.createElement('iframe');
            iframe.src = descarga.url;
            iframe.title = examen.nombre_examen || 'Examen';
            contenedor.appendChild(iframe);
        } else {
            const imagen = document.createElement('img');
            imagen.src = descarga.url;
            imagen.alt = examen.nombre_examen || 'Examen';
            contenedor.appendChild(imagen);
        }

        document.getElementById('visorTitulo').textContent = examen.nombre_examen || 'Examen';
        document.getElementById('visorSubtexto').textContent =
            `${etiquetaFormato(tipo)} · ${formatearTamano(examen.tamano_bytes)} · ${formatearFechaExamen(examen)}`;
        document.getElementById('visorAcciones').hidden = false;

        examenSeleccionado = examen;
    } catch (error) {
        if (uuidEnVisor !== uuid) return;
        manejarErrorApi(error, 'No se pudo abrir el examen');
        limpiarVisor();
    }
}

async function abrirEnPestanaNueva() {
    if (!examenSeleccionado) return;
    try {
        const descarga = await pedirUrlDescarga(examenSeleccionado.uuid_examen, 'abrir el examen');
        window.open(descarga.url, '_blank');
    } catch (error) {
        manejarErrorApi(error, 'No se pudo abrir el examen');
    }
}

async function descargarExamen() {
    if (!examenSeleccionado) return;

    Swal.fire({
        title: 'Preparando la descarga...',
        allowOutsideClick: false,
        didOpen: () => Swal.showLoading()
    });

    try {
        const descarga = await pedirUrlDescarga(examenSeleccionado.uuid_examen, 'descargar el examen');

        // El archivo se trae como blob porque el atributo download se ignora en
        // enlaces de otro origen: el navegador navegaría en vez de descargar.
        const respuesta = await fetch(descarga.url);
        if (!respuesta.ok) {
            throw new Error(`El almacenamiento respondió ${respuesta.status}.`);
        }

        const blob = await respuesta.blob();
        const enlace = document.createElement('a');
        enlace.href = URL.createObjectURL(blob);
        enlace.download = descarga.nombre_original || examenSeleccionado.nombre_original || 'examen';
        document.body.appendChild(enlace);
        enlace.click();
        document.body.removeChild(enlace);
        setTimeout(() => URL.revokeObjectURL(enlace.href), 1000);

        Swal.close();
    } catch (error) {
        Swal.close();
        manejarErrorApi(error, 'No se pudo descargar el examen');
    }
}

/* ------------------------------- SUBIDA ------------------------------- */

/**
 * La atención solo llega cuando se entra desde la agenda o el dashboard. Es
 * procedencia: en qué atención se cargó el archivo, no de quién es el examen.
 */
function leerCitaDeUrl() {
    const params = new URLSearchParams(window.location.search);
    const idNutricionista = params.get('cita_nutricionista');
    const fechaHora = params.get('cita_fecha_hora');

    if (!idNutricionista || !fechaHora) return null;

    return {
        id_nutricionista_cita: Number(idNutricionista),
        fecha_hora_cita: fechaHora
    };
}

async function cargarTiposExamen() {
    try {
        const { data } = await fetchAPI(`${API_EXAMEN}/tipos`, 'cargar los tipos de examen');
        const select = document.getElementById('tipoExamen');

        (data.tipos || []).forEach((tipo) => {
            const option = document.createElement('option');
            option.value = tipo.id_tipo_examen;
            option.textContent = tipo.descripcion;
            select.appendChild(option);
        });
    } catch (error) {
        // El tipo es opcional: si no carga, igual se puede subir sin clasificar.
        console.error('No se pudieron cargar los tipos de examen:', error);
    }
}

function validarArchivo(file) {
    if (!file) return 'Selecciona el archivo del examen.';
    if (!TIPOS_PERMITIDOS.includes(file.type)) {
        return 'Solo se aceptan archivos PDF, JPG, PNG o WEBP.';
    }
    if (file.size === 0) return 'El archivo está vacío.';
    if (file.size > TAMANO_MAXIMO) {
        return `El archivo pesa ${formatearTamano(file.size)} y el máximo son 5 MB.`;
    }
    return null;
}

function abrirModalSubida() {
    document.getElementById('formSubida').reset();
    document.getElementById('tipoExamen').value = '';

    const campoFecha = document.getElementById('fechaExamen');
    campoFecha.value = fechaDeHoy();
    campoFecha.max = fechaDeHoy();

    const aviso = document.getElementById('avisoCita');
    if (citaAsociada) {
        const fechaCita = new Date(citaAsociada.fecha_hora_cita);
        const cuando = Number.isNaN(fechaCita.getTime())
            ? citaAsociada.fecha_hora_cita
            : fechaCita.toLocaleString('es-CL', { dateStyle: 'short', timeStyle: 'short' });
        aviso.textContent = `Se vinculará a la atención del ${cuando}`;
        aviso.hidden = false;
    } else {
        aviso.hidden = true;
    }

    modalSubida.show();
}

async function subirExamen() {
    const nombre = document.getElementById('nombreExamen').value.trim();
    const file = document.getElementById('archivoExamen').files[0];
    const idTipo = document.getElementById('tipoExamen').value;
    const fecha = document.getElementById('fechaExamen').value;

    if (!nombre) {
        Swal.fire({ title: 'Falta información', text: 'Escribe el nombre del examen.', icon: 'warning' });
        return;
    }

    // Se valida acá para no gastar una ida y vuelta con la API.
    const errorArchivo = validarArchivo(file);
    if (errorArchivo) {
        Swal.fire({ title: 'Archivo no válido', text: errorArchivo, icon: 'warning' });
        return;
    }

    const cuerpo = {
        nombre_original: file.name,
        nombre_examen: nombre,
        tipo_mime: file.type,
        tamano_bytes: file.size
    };
    if (idTipo) cuerpo.id_tipo_examen = Number(idTipo);
    if (fecha) cuerpo.fecha_examen = fecha;
    if (citaAsociada) Object.assign(cuerpo, citaAsociada);

    Swal.fire({
        title: 'Solicitando la subida...',
        allowOutsideClick: false,
        didOpen: () => Swal.showLoading()
    });

    try {
        const { data } = await fetchAPI(
            `${API_EXAMEN}/solicitar_subida/${PACIENTE_ID}`,
            'solicitar la subida',
            { method: 'POST', body: JSON.stringify(cuerpo) }
        );

        const uuid = data.examen?.uuid_examen;
        if (!uuid || !data.subida?.url) {
            throw new Error('La API no devolvió los datos necesarios para subir el archivo.');
        }

        Swal.update({ title: 'Subiendo el archivo...' });
        Swal.showLoading();

        // Este PUT va directo al almacenamiento y NO puede usar fetchProtegido:
        // ese helper agrega Authorization y Content-Type: application/json, y el
        // Content-Type va firmado dentro de la URL. El cuerpo es el File tal cual,
        // sin FormData y sin transformarlo: el tamaño también va firmado.
        const respuestaAlmacenamiento = await fetch(data.subida.url, {
            method: data.subida.metodo || 'PUT',
            headers: data.subida.encabezados,
            body: file
        });

        if (!respuestaAlmacenamiento.ok) {
            const error = new Error(`El almacenamiento rechazó el archivo (${respuestaAlmacenamiento.status}).`);
            error.status = 502;
            throw error;
        }

        Swal.update({ title: 'Confirmando el examen...' });
        Swal.showLoading();

        await fetchAPI(
            `${API_EXAMEN}/confirmar_subida/${PACIENTE_ID}/${uuid}`,
            'confirmar la subida',
            { method: 'POST' }
        );

        Swal.close();
        modalSubida.hide();
        mostrarExito('El examen se subió correctamente.');
        await cargarExamenes({ reiniciar: true });
    } catch (error) {
        Swal.close();
        await manejarErrorSubida(error);
    }
}

async function manejarErrorSubida(error) {
    // 422: el contenido real no corresponde al tipo declarado. La API ya borró el
    // archivo del almacenamiento, así que hay que empezar de nuevo.
    if (error.status === 422) {
        document.getElementById('archivoExamen').value = '';
        await Swal.fire({
            title: 'Archivo rechazado',
            text: `${error.message} Vuelve a seleccionar el archivo y súbelo de nuevo.`,
            icon: 'error'
        });
        await cargarExamenes({ reiniciar: true });
        return;
    }

    // 409: el archivo todavía no aparece en el almacenamiento. El examen queda
    // pendiente y se puede reintentar la confirmación desde la lista.
    if (error.status === 409) {
        await Swal.fire({
            title: 'Subida sin confirmar',
            text: `${error.message} El examen quedó pendiente en la lista y puedes reintentarlo desde ahí.`,
            icon: 'warning'
        });
        await cargarExamenes({ reiniciar: true });
        return;
    }

    manejarErrorApi(error, 'No se pudo subir el examen');
    await cargarExamenes({ reiniciar: true });
}

document.addEventListener('DOMContentLoaded', () => {
    // Esta página se abre en una pestaña nueva, así que conviene confirmar que el
    // token viajó antes de intentar cualquier llamada.
    if (!haySesionActiva()) {
        document.getElementById('listaExamenes').innerHTML =
            '<li class="examenes-vacio">Sesión no válida. Redirigiendo al inicio de sesión...</li>';
        setTimeout(() => { window.location.href = LOGIN_URL; }, 2000);
        return;
    }

    if (!PACIENTE_ID) {
        document.getElementById('listaExamenes').innerHTML =
            '<li class="examenes-vacio">No se pudo identificar al paciente.</li>';
        return;
    }

    modalSubida = new bootstrap.Modal(document.getElementById('modalSubida'));
    citaAsociada = leerCitaDeUrl();

    document.getElementById('btnVerMas').addEventListener('click', () => cargarExamenes());
    document.getElementById('btnAbrirSubida').addEventListener('click', abrirModalSubida);
    document.getElementById('btnConfirmarSubida').addEventListener('click', subirExamen);
    document.getElementById('btnAbrirAparte').addEventListener('click', abrirEnPestanaNueva);
    document.getElementById('btnDescargar').addEventListener('click', descargarExamen);

    // Delegación: la lista se vuelve a dibujar en cada carga.
    document.getElementById('listaExamenes').addEventListener('click', (evento) => {
        const item = evento.target.closest('.examenes-item');
        if (!item) return;

        // Los botones de la fila tienen prioridad sobre abrir el visor.
        const boton = evento.target.closest('[data-accion]');
        if (boton) {
            if (boton.disabled) return;
            if (boton.dataset.accion === 'eliminar') eliminarExamen(item.dataset.uuid);
            if (boton.dataset.accion === 'reintentar') reintentarConfirmacion(item.dataset.uuid);
            return;
        }

        if (item.classList.contains('sin-archivo')) return;
        abrirVisor(item.dataset.uuid);
    });

    cargarTiposExamen();
    cargarExamenes({ reiniciar: true });
});
