/*
Resumen del paciente para la consulta (Paso 4 · Web): lo escribe un modelo de IA en el equipo con GPU a
partir de la ficha del paciente, y la API entrega el último en /resumen_paciente. Se muestra en el modal
de patients/resumen-paciente-modal.html.

Para abrirlo desde otra página, se incluye la parcial con {% include 'patients/resumen-paciente-modal.html' %},
que carga este archivo, y se abre de una de dos formas:
- un botón con data-bs-toggle="modal", data-bs-target="#modalResumenPaciente", data-id-paciente y
  data-nombre, como el de basePerfil.html;
- desde JS, con abrirResumenPaciente(idPaciente, nombre); el nombre es opcional.

Todo va dentro de esta función: las páginas del perfil declaran sus propios fetchAPI y PACIENTE_ID como
globales, y uno nuevo chocaría con ellos. Solo sale abrirResumenPaciente.
El texto lo escribió un modelo: entra siempre con textContent, nunca como HTML, y no se escribe en la
consola. Lo mismo vale para el mensaje de una falla.
*/
(function () {
    const modal = document.getElementById('modalResumenPaciente');
    if (!modal) return;

    const API_RESUMEN_PACIENTE = 'https://nutrilinkapi-production.up.railway.app/api_nutrilink/resumen_paciente';

    const nombre = document.getElementById('resumenPacienteNombre');
    const cuerpo = document.getElementById('resumenPacienteCuerpo');
    const estado = document.getElementById('resumenPacienteEstado');
    const spinner = document.getElementById('resumenPacienteSpinner');
    const estadoTexto = document.getElementById('resumenPacienteEstadoTexto');
    const falla = document.getElementById('resumenPacienteFalla');
    const fecha = document.getElementById('resumenPacienteFecha');
    const texto = document.getElementById('resumenPacienteTexto');
    const aviso = document.getElementById('resumenPacienteAviso');
    const pausa = document.getElementById('resumenPacientePausa');
    const pausaTexto = document.getElementById('resumenPacientePausaTexto');
    const botonActualizar = document.getElementById('btnResumenPacienteActualizar');
    const botonGenerar = document.getElementById('btnResumenPacienteGenerar');

    /*
    Mientras el pedido está en cola o en curso, con el modal abierto, se consulta cada 5 s, como el
    resumen de exámenes. Se detiene si en 5 minutos no cambió: con el equipo con GPU apagado, o con el
    proceso del resumen cerrado, el pedido queda en cola sin fin. Al cerrar el modal también se detiene.
    */
    const INTERVALO_MS = 5000;
    const TOPE_MS = 5 * 60 * 1000;
    const ESTADOS_PENDIENTES = ['en_cola', 'en_curso'];

    /** Paciente del modal, o null si está cerrado. */
    let idPaciente = null;

    /** Paciente que pidió abrirResumenPaciente, para el show.bs.modal que sigue. */
    let pedidoAbrir = null;

    /** Número de la consulta o el pedido más reciente: solo se pinta su respuesta, y solo si es del paciente del modal. */
    let consultas = 0;

    /** Firma de la última respuesta pintada y cuándo cambió por última vez. */
    let ultimaFirma = null;
    let ultimoCambio = 0;

    /** Seguimiento del pedido pendiente: { temporizador, inicio }, o null. Hay uno solo a la vez. */
    let seguimiento = null;

    /** El de examenes.js: un error de la API lleva su código HTTP en status; sin respuesta, no lo lleva. */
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

    /* ------------------------------- TEXTOS ------------------------------- */

    const ESTADO_EN_COLA = 'En cola: el resumen se genera en el equipo con GPU cuando está libre.';
    const ESTADO_EN_CURSO = 'Generando el resumen...';
    const SE_MUESTRA_ANTERIOR = 'Mientras, se muestra el anterior.';

    /*
    Fallas del resumen, por código (nota del Paso 3). Al nutricionista se le muestra un texto propio, y
    el mensaje original va debajo, como detalle. validacion, demasiado_largo y respuesta_invalida vuelven
    a fallar igual con la misma ficha, porque el modelo corre con temperatura 0 y semilla fija; los
    demás son pasajeros. Las frases van en minúscula porque completan una frase.
    */
    const INDICACION_REPITE = 'Con los mismos datos de la ficha es probable que vuelva a fallar.';
    const INDICACION_REINTENTAR = 'Puedes intentarlo de nuevo en unos minutos.';
    const INDICACION_ADMINISTRADOR = 'Si vuelve a ocurrir, avisa al administrador.';
    const FALLAS = {
        validacion: { frase: 'el resumen generado no pasó la revisión automática', indicacion: INDICACION_REPITE },
        demasiado_largo: { frase: 'la ficha del paciente es demasiado larga para resumirla', indicacion: INDICACION_REPITE },
        respuesta_invalida: { frase: 'la plataforma no aceptó el resumen generado', indicacion: INDICACION_REPITE },
        modelo_no_disponible: {
            frase: 'el modelo de IA no estaba disponible en el equipo con GPU',
            indicacion: INDICACION_REINTENTAR
        },
        tiempo_agotado: { frase: 'el equipo con GPU tardó demasiado en generarlo', indicacion: INDICACION_REINTENTAR },
        error_interno: { frase: 'el equipo con GPU tuvo un error interno', indicacion: INDICACION_REINTENTAR },
        error_ficha: {
            frase: 'no se pudieron reunir los datos de la ficha del paciente',
            indicacion: INDICACION_ADMINISTRADOR
        }
    };

    /*
    Las fechas de la API son instantes en UTC (ISO con Z). Se muestran en hora de Chile aunque el
    navegador esté en otra zona, como la fecha de hoy de metricas.js.
    */
    const FORMATO_FECHA_CHILE = new Intl.DateTimeFormat('es-CL', {
        timeZone: 'America/Santiago',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23'
    });

    /** "24-10-2026 a las 15:30", o null si el valor no es una fecha. */
    function formatearFechaChile(valor) {
        if (!valor) return null;
        const instante = new Date(valor);
        if (Number.isNaN(instante.getTime())) return null;
        const partes = {};
        FORMATO_FECHA_CHILE.formatToParts(instante).forEach(({ type, value }) => { partes[type] = value; });
        return `${partes.day}-${partes.month}-${partes.year} a las ${partes.hour}:${partes.minute}`;
    }

    function tieneTexto(resumen) {
        return typeof resumen?.texto === 'string' && resumen.texto.trim() !== '';
    }

    /** La línea de un fallido y su detalle. Con un código nuevo, el mensaje va tal como llega y sin detalle. */
    function textoFallido(falloResumen, conAnterior) {
        const anterior = conAnterior ? ' Se muestra el resumen anterior.' : '';
        const conocida = FALLAS[falloResumen?.codigo];
        if (!conocida) {
            const mensaje = String(falloResumen?.mensaje || 'no se conoce el motivo.');
            return { estado: `No se pudo generar el resumen: ${mensaje}${anterior}`, detalle: '' };
        }
        return {
            estado: `No se pudo generar el resumen: ${conocida.frase}. ${conocida.indicacion}${anterior}`,
            detalle: falloResumen.mensaje ? `Detalle: ${falloResumen.mensaje}` : ''
        };
    }

    /**
     * Qué mostrar según el estado del último pedido. El texto es el del último resumen listo, que puede
     * ser de un pedido anterior: un pedido nuevo en cola, en curso o fallido no oculta el anterior.
     * Devuelve la clase y el texto de la línea de estado, el detalle de la falla, si va el spinner y si
     * se puede pedir otro resumen.
     */
    function contenidoResumen(resumen) {
        if (!resumen) {
            return { estado: 'Este paciente todavía no tiene resumen.', puedePedir: true };
        }
        const conAnterior = (frase) => (tieneTexto(resumen) ? `${frase} ${SE_MUESTRA_ANTERIOR}` : frase);

        switch (resumen.estado) {
            case 'en_cola':
                return { estado: conAnterior(ESTADO_EN_COLA), cargando: true, puedePedir: false };
            case 'en_curso':
                return { estado: conAnterior(ESTADO_EN_CURSO), cargando: true, puedePedir: false };
            case 'listo':
                return { estado: '', puedePedir: true };
            case 'fallido':
                return { clase: 'fallido', ...textoFallido(resumen.falla, tieneTexto(resumen)), puedePedir: true };
            default:
                // Un estado nuevo: se muestra tal como llega.
                return { estado: String(resumen.estado || ''), puedePedir: true };
        }
    }

    /**
     * Un error de la API, en palabras del nutricionista. Con 401, fetchProtegido ya borró la sesión y
     * lleva al login. Sin código, no hubo respuesta.
     */
    function textoErrorAPI(error) {
        if (error?.status === 403) return 'No tienes acceso al resumen de este paciente.';
        if (error?.status === 404) return 'El paciente no existe.';
        if (error?.status === 400) return 'El identificador del paciente no es válido.';
        if (error?.status >= 500) return 'La plataforma tuvo un problema. Intenta de nuevo en un momento.';
        if (!error?.status) return 'No hubo respuesta de la plataforma. Revisa la conexión a internet.';
        return `La plataforma respondió con el código ${error.status}.`;
    }

    /* ------------------------------- PINTAR ------------------------------- */

    function pintarEstado({ clase = '', estado: frase = '', detalle = '', cargando = false, puedePedir = false }) {
        estado.className = clase ? `resumen-paciente-estado resumen-paciente-${clase}` : 'resumen-paciente-estado';
        estadoTexto.textContent = frase;
        falla.textContent = detalle;
        falla.hidden = !detalle;
        spinner.hidden = !cargando;
        estado.hidden = !frase;
        botonGenerar.disabled = !puedePedir;
    }

    /**
     * El texto del modelo, en líneas separadas por \n. Una línea que empieza con "- " es un punto, y los
     * puntos seguidos van en una misma lista; cualquier otra línea es un título, en negrita. La Web no
     * tiene lista de títulos: cambian en el prompt.toml del proceso. El aviso de IA va siempre con el
     * texto. Sin texto, el estado queda solo en el modal, y va centrado. Devuelve si hubo texto.
     */
    function pintarTexto(contenido) {
        const nodos = [];
        let lista = null;
        String(contenido || '').split(/\r?\n/).forEach((cruda) => {
            const linea = cruda.trim();
            if (!linea) return;
            if (linea.startsWith('- ')) {
                if (!lista) {
                    lista = document.createElement('ul');
                    nodos.push(lista);
                }
                const punto = document.createElement('li');
                punto.textContent = linea.slice(2);
                lista.append(punto);
                return;
            }
            lista = null;
            const titulo = document.createElement('p');
            titulo.className = 'resumen-paciente-seccion';
            const negrita = document.createElement('strong');
            negrita.textContent = linea;
            titulo.append(negrita);
            nodos.push(titulo);
        });

        const hayTexto = nodos.length > 0;
        texto.replaceChildren(...nodos);
        texto.hidden = !hayTexto;
        aviso.hidden = !hayTexto;
        cuerpo.classList.toggle('resumen-paciente-solo-estado', !hayTexto);
        return hayTexto;
    }

    /** La fecha del texto que se muestra, y en su tooltip el modelo y la versión del prompt. */
    function pintarFecha(resumen, hayTexto) {
        const cuando = hayTexto ? formatearFechaChile(resumen?.fecha_texto) : null;
        fecha.textContent = cuando ? `Generado el ${cuando}` : '';
        fecha.title = cuando
            ? [resumen.modelo && `Modelo: ${resumen.modelo}`, resumen.version_prompt && `prompt: ${resumen.version_prompt}`]
                .filter(Boolean).join(' · ')
            : '';
        fecha.hidden = !cuando;
    }

    function pintarResumen(resumen) {
        pintarEstado(contenidoResumen(resumen));
        pintarFecha(resumen, pintarTexto(resumen?.texto));
        pausa.hidden = true;
    }

    /** La consulta se detuvo: se ofrece reanudarla con "Actualizar". */
    function mostrarPausa(frase) {
        pausaTexto.textContent = frase;
        pausa.hidden = false;
    }

    /**
     * Un error de la API, sin ventana emergente ni consola. Lo que ya estaba a la vista se conserva. Tras
     * un pedido fallido se puede volver a pedir; tras una consulta fallida, primero se consulta.
     */
    function mostrarErrorAPI(frase, error, { puedePedir = false } = {}) {
        detenerSeguimiento();
        pintarEstado({ clase: 'fallido', estado: `${frase} ${textoErrorAPI(error)}`, puedePedir });
        mostrarPausa('');
    }

    /* ------------------------------ CONSULTA ------------------------------ */

    /**
     * Consulta el último resumen del paciente. La respuesta se pinta solo si no salió después otra
     * consulta o un pedido, y si el modal sigue abierto con ese paciente; después se decide si seguirla.
     */
    async function consultar() {
        const numero = ++consultas;
        const id = idPaciente;
        try {
            const { data } = await fetchAPI(
                `${API_RESUMEN_PACIENTE}/${encodeURIComponent(id)}`,
                'consultar el resumen del paciente'
            );
            if (numero !== consultas || id !== idPaciente) return;
            pintarResumen(data.resumen);
            anotarCambio(data.resumen);
            decidirSeguimiento(data.resumen);
        } catch (error) {
            if (numero !== consultas || id !== idPaciente) return;
            mostrarErrorAPI('No se pudo consultar el resumen.', error);
        }
    }

    /**
     * "Generar resumen": pide uno y lo consulta de inmediato. Si ya había uno en cola o en curso, la API
     * devuelve ese. Mientras va el pedido, el botón queda desactivado y una consulta en camino se descarta.
     */
    async function generar() {
        const id = idPaciente;
        if (id === null) return;
        const numero = ++consultas;
        detenerSeguimiento();
        pausa.hidden = true;
        pintarEstado({ estado: 'Pidiendo el resumen...', cargando: true });
        try {
            await fetchAPI(
                `${API_RESUMEN_PACIENTE}/${encodeURIComponent(id)}`,
                'pedir el resumen del paciente',
                { method: 'POST' }
            );
        } catch (error) {
            if (numero !== consultas || id !== idPaciente) return;
            mostrarErrorAPI('No se pudo pedir el resumen.', error, { puedePedir: true });
            return;
        }
        if (numero !== consultas || id !== idPaciente) return;
        consultar();
    }

    /* ----------------------------- SEGUIMIENTO ----------------------------- */

    /** Lo que cambia cuando el proceso avanza: el pedido y su estado. */
    function firmaResumen(resumen) {
        return `${resumen?.id_paciente_resumen}|${resumen?.estado}`;
    }

    /** Guarda la respuesta y, si cambió respecto de la anterior, cuándo cambió. */
    function anotarCambio(resumen) {
        const firma = firmaResumen(resumen);
        if (ultimaFirma !== null && firma !== ultimaFirma) ultimoCambio = Date.now();
        ultimaFirma = firma;
    }

    /**
     * En cola o en curso, se vuelve a consultar en 5 s, con setTimeout encadenado para que las consultas
     * no se solapen. Si en 5 minutos no cambió, se detiene, y se ofrecen "Actualizar" y otro pedido: un
     * pedido que lleva más de 5 minutos en curso, la base lo cierra al pedir otro.
     */
    function decidirSeguimiento(resumen) {
        if (!ESTADOS_PENDIENTES.includes(resumen?.estado)) {
            detenerSeguimiento();
            return;
        }
        if (!seguimiento) seguimiento = { temporizador: null, inicio: Date.now() };
        const actual = seguimiento;

        if (Date.now() - Math.max(actual.inicio, ultimoCambio) >= TOPE_MS) {
            detenerSeguimiento();
            spinner.hidden = true;
            botonGenerar.disabled = false;
            mostrarPausa('La consulta automática se detuvo: nada cambió en 5 minutos. El equipo con GPU puede estar apagado.');
            return;
        }

        if (actual.temporizador !== null) return;
        actual.temporizador = setTimeout(() => {
            actual.temporizador = null;
            if (seguimiento === actual && idPaciente !== null) consultar();
        }, INTERVALO_MS);
    }

    function detenerSeguimiento() {
        if (seguimiento) clearTimeout(seguimiento.temporizador);
        seguimiento = null;
    }

    /* ------------------------------- MODAL ------------------------------- */

    /** Deja el modal vacío, detiene el seguimiento y descarta una respuesta en camino. */
    function limpiarModal() {
        detenerSeguimiento();
        consultas++;
        ultimaFirma = null;
        ultimoCambio = 0;
        nombre.textContent = '';
        pintarEstado({});
        pintarFecha(null, pintarTexto(''));
        pausa.hidden = true;
    }

    function prepararModal(id, nombrePaciente) {
        limpiarModal();
        idPaciente = String(id);
        nombre.textContent = nombrePaciente ? `: ${nombrePaciente}` : '';
        pintarEstado({ estado: 'Consultando el resumen...', cargando: true });
    }

    // Lo abre un botón con data-bs-toggle (relatedTarget) o abrirResumenPaciente (pedidoAbrir).
    modal.addEventListener('show.bs.modal', (evento) => {
        const boton = evento.relatedTarget;
        const origen = boton?.dataset.idPaciente
            ? { id: boton.dataset.idPaciente, nombre: boton.dataset.nombre }
            : pedidoAbrir;
        pedidoAbrir = null;
        if (!origen) {
            evento.preventDefault();
            return;
        }
        prepararModal(origen.id, origen.nombre);
        consultar();
    });

    modal.addEventListener('hidden.bs.modal', () => {
        idPaciente = null;
        limpiarModal();
    });

    botonGenerar.addEventListener('click', generar);

    // Reanuda una consulta fallida o detenida por el tope, que vuelve a contar desde ahora.
    botonActualizar.addEventListener('click', () => {
        if (idPaciente === null) return;
        detenerSeguimiento();
        pausa.hidden = true;
        pintarEstado({ estado: 'Consultando el resumen...', cargando: true });
        consultar();
    });

    /** Abre el modal con el último resumen del paciente. Con el modal ya abierto, cambia de paciente. */
    window.abrirResumenPaciente = function (id, nombrePaciente) {
        if (idPaciente !== null) {
            prepararModal(id, nombrePaciente);
            consultar();
            return;
        }
        pedidoAbrir = { id, nombre: nombrePaciente };
        bootstrap.Modal.getOrCreateInstance(modal).show();
    };
})();
