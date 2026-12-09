const API_ADMIN = 'https://nutrilinkapi-production.up.railway.app/api_nutrilink/admin';

document.addEventListener('DOMContentLoaded', () => {
    const token = sessionStorage.getItem('admin_token');
    if (!token) {
        window.location.replace(LOGIN_URL);
        return;
    }
    const tabla = document.getElementById('tabla-pendientes');
    const contador = document.getElementById('contador');
    const alerta = document.getElementById('alerta');
    const modalDocEl = document.getElementById('modal-documento');
    const modalDoc = new bootstrap.Modal(modalDocEl);
    const docTitulo = document.getElementById('doc-titulo');
    const docCargando = document.getElementById('doc-cargando');
    const docError = document.getElementById('doc-error');
    const docPdf = document.getElementById('doc-pdf');
    const docImg = document.getElementById('doc-img');
    let urlDocumento = null;
    const modalRev = new bootstrap.Modal(document.getElementById('modal-revision'));
    const revTitulo = document.getElementById('rev-titulo');
    const revTexto = document.getElementById('rev-texto');
    const grupoMotivo = document.getElementById('grupo-motivo');
    const revMotivo = document.getElementById('rev-motivo');
    const revError = document.getElementById('rev-error');
    const revConfirmar = document.getElementById('rev-confirmar');
    let revisionActual = null;

    document.getElementById('admin-nombre').textContent = sessionStorage.getItem('admin_nombre') || '';

    // ---------- Sesión ----------
    function cerrarSesion() {
        sessionStorage.removeItem('admin_token');
        sessionStorage.removeItem('admin_nombre');
        window.location.replace(LOGIN_URL);
    }

    // Todas las peticiones llevan el token; si la API lo rechaza, se cierra la sesión
    async function apiFetch(ruta, opciones = {}) {
        const response = await fetch(`${API_ADMIN}${ruta}`, {
            ...opciones,
            headers: { ...(opciones.headers || {}), 'Authorization': `Bearer ${token}` }
        });
        if (response.status === 401 || response.status === 403) {
            cerrarSesion();
            throw new Error('sesion');
        }
        return response;
    }

    function mostrarAlerta(tipo, texto) {
        alerta.className = `alert alert-${tipo}`;
        alerta.textContent = texto;
    }

    // ---------- Tabla ----------
    // Los datos vienen de lo que escribió cada usuario al registrarse
    function celda(texto) {
        const td = document.createElement('td');
        td.textContent = texto;
        return td;
    }

    function filaMensaje(texto) {
        const tr = document.createElement('tr');
        const td = document.createElement('td');
        td.colSpan = 5;
        td.className = 'text-center text-nl-secondary py-4';
        td.textContent = texto;
        tr.append(td);
        return tr;
    }

    function boton(texto, clases, accion, cuenta, nombre) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `${clases} ms-1`;
        b.textContent = texto;
        b.dataset.accion = accion;
        b.dataset.id = cuenta.id_nutricionista;
        b.dataset.nombre = nombre;
        return b;
    }

    function crearFila(c) {
        const nombre = `${c.primer_nombre} ${c.apellido_paterno}`;
        const tr = document.createElement('tr');
        const acciones = document.createElement('td');
        acciones.className = 'text-end text-nowrap';
        acciones.append(
            boton('Ver documento', 'btn btn-nl-info btn-sm', 'ver', c, nombre),
            boton('Aprobar', 'btn btn-nl btn-sm', 'aprobado', c, nombre),
            boton('Rechazar', 'btn btn-nl-danger btn-sm', 'rechazado', c, nombre)
        );
        tr.append(
            celda(nombre),
            celda(`${c.rut_nutricionista}-${c.dv}`),
            celda(c.correo),
            celda(new Date(c.fecha_subida).toLocaleString('es-CL')),
            acciones
        );
        return tr;
    }

    function pintarTabla(lista) {
        contador.textContent = lista.length === 1 ? '1 cuenta por revisar' : `${lista.length} cuentas por revisar`;
        if (lista.length === 0) {
            tabla.replaceChildren(filaMensaje('No hay cuentas pendientes de revisión.'));
            return;
        }
        tabla.replaceChildren(...lista.map(crearFila));
    }

    async function cargarPendientes() {
        tabla.replaceChildren(filaMensaje('Cargando...'));
        try {
            const response = await apiFetch('/pendientes');
            const data = await response.json();
            if (!response.ok) throw new Error(data.mensaje || 'Error');
            pintarTabla(data.pendientes);
        } catch (err) {
            if (err.message === 'sesion') return;
            tabla.replaceChildren(filaMensaje('No se pudo cargar la lista.'));
            mostrarAlerta('danger', 'No se pudo cargar la lista de cuentas pendientes.');
        }
    }

    // ---------- Ver documento ----------
    // El documento se pide con el token y se muestra desde una URL temporal del navegador
    async function verDocumento(id, nombre) {
        docTitulo.textContent = `Documento de ${nombre}`;
        docCargando.classList.remove('d-none');
        docError.classList.add('d-none');
        docPdf.classList.add('d-none');
        docImg.classList.add('d-none');
        modalDoc.show();

        try {
            const response = await apiFetch(`/documento/${id}`);
            if (!response.ok) throw new Error('documento');
            const blob = await response.blob();
            urlDocumento = URL.createObjectURL(blob);

            if (blob.type === 'application/pdf') {
                docPdf.src = urlDocumento;
                docPdf.classList.remove('d-none');
            } else {
                docImg.src = urlDocumento;
                docImg.classList.remove('d-none');
            }
        } catch (err) {
            if (err.message === 'sesion') return;
            docError.classList.remove('d-none');
        } finally {
            docCargando.classList.add('d-none');
        }
    }

    // Al cerrar el modal se libera el archivo temporal
    modalDocEl.addEventListener('hidden.bs.modal', () => {
        docPdf.removeAttribute('src');
        docImg.removeAttribute('src');
        if (urlDocumento) {
            URL.revokeObjectURL(urlDocumento);
            urlDocumento = null;
        }
    });

    // ---------- Aprobar / rechazar ----------
    function abrirRevision(id, decision, nombre) {
        revisionActual = { id, decision };
        const aprobar = decision === 'aprobado';

        revTitulo.textContent = aprobar ? 'Aprobar cuenta' : 'Rechazar cuenta';
        revTexto.textContent = aprobar
            ? `Vas a aprobar la cuenta de ${nombre}. Podrá iniciar sesión de inmediato.`
            : `Vas a rechazar la cuenta de ${nombre}. El motivo lo verá cuando intente iniciar sesión.`;
        grupoMotivo.classList.toggle('d-none', aprobar);
        revConfirmar.className = aprobar ? 'btn btn-nl' : 'btn btn-nl-danger';
        revMotivo.value = '';
        revError.classList.add('d-none');
        revConfirmar.disabled = false;
        modalRev.show();
    }

    revConfirmar.addEventListener('click', async () => {
        if (!revisionActual) return;
        const { id, decision } = revisionActual;
        const motivo = revMotivo.value.trim();

        if (decision === 'rechazado' && !motivo) {
            revError.textContent = 'Debes indicar el motivo del rechazo.';
            revError.classList.remove('d-none');
            return;
        }

        revConfirmar.disabled = true;
        try {
            const response = await apiFetch(`/nutricionista/${id}/revision`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ decision, motivo })
            });
            const data = await response.json();

            if (response.ok || response.status === 409) {
                modalRev.hide();
                mostrarAlerta(response.ok ? 'success' : 'warning', data.mensaje);
                cargarPendientes();
            } else {
                revError.textContent = data.mensaje || 'No se pudo registrar la revisión.';
                revError.classList.remove('d-none');
                revConfirmar.disabled = false;
            }
        } catch (err) {
            if (err.message === 'sesion') return;
            revError.textContent = 'No se pudo conectar con el servidor.';
            revError.classList.remove('d-none');
            revConfirmar.disabled = false;
        }
    });

    // Un solo listener para todos los botones de la tabla
    tabla.addEventListener('click', (e) => {
        const b = e.target.closest('button[data-accion]');
        if (!b) return;
        const { accion, id, nombre } = b.dataset;
        if (accion === 'ver') {
            verDocumento(id, nombre);
        } else {
            abrirRevision(id, accion, nombre);
        }
    });

    document.getElementById('btn-actualizar').addEventListener('click', cargarPendientes);
    document.getElementById('btn-salir').addEventListener('click', cerrarSesion);

    cargarPendientes();
});