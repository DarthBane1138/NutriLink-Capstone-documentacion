// "Ver exámenes" abre la página con window.open y no con un enlace target="_blank": los enlaces
// abren la pestaña sin vínculo con esta, y entonces no recibe la copia de sessionStorage, donde
// está el token cuando no se marcó "recordar sesión". Sin token, la página de exámenes manda al login.
document.getElementById('btnVerExamenes')?.addEventListener('click', function () {
    window.open(this.dataset.url, '_blank');
});

// Modal "Ver datos personales paciente" de la cabecera de la ficha.
// La cabecera está en todas las pestañas, así que las credenciales
// se piden a Django recién al abrir el modal.
(function () {
    const modal = document.getElementById('modalDatosPaciente');
    if (!modal) return;

    const correo = document.getElementById('datosCredencialCorreo');
    const contrasena = document.getElementById('datosCredencialContrasena');
    const bloqueContrasena = document.getElementById('datosBloqueContrasena');
    const avisoCambiada = document.getElementById('datosContrasenaCambiada');
    const titulo = document.getElementById('datosCredencialesTitulo');
    const frase = document.getElementById('datosCredencialesFrase');
    const etiquetaCorreo = document.getElementById('datosEtiquetaCorreo');
    const error = document.getElementById('datosCredencialesError');
    const botonEnviar = document.getElementById('datosEnviarCredenciales');
    const tituloCredenciales = titulo.textContent;
    let pedido = 0;

    // Sin contraseña provisoria, el paciente ya puso la suya y solo queda el correo:
    // el título pasa a decir «Correo» y el aviso reemplaza al campo de la contraseña.
    // La etiqueta se oculta solo a la vista, para que el campo conserve su nombre accesible.
    function mostrarCambiada(cambiada) {
        titulo.textContent = cambiada ? 'Correo' : tituloCredenciales;
        frase.hidden = cambiada;
        etiquetaCorreo.classList.toggle('visually-hidden', cambiada);
        bloqueContrasena.hidden = cambiada;
        avisoCambiada.hidden = !cambiada;
    }

    function cargarCredenciales() {
        const actual = ++pedido;
        contrasena.value = 'Cargando…';
        mostrarCambiada(false);
        botonEnviar.disabled = true;
        error.hidden = true;

        fetch(modal.dataset.urlCredenciales, { headers: { 'X-Requested-With': 'XMLHttpRequest' } })
            .then((response) => response.json())
            .then((data) => {
                if (actual !== pedido) return;
                if (!data.success) throw new Error(data.message);
                if (data.correo) correo.value = data.correo;
                contrasena.value = data.contrasena || '';
                mostrarCambiada(!data.contrasena);
                botonEnviar.disabled = !data.contrasena;
            })
            .catch(() => {
                if (actual !== pedido) return;
                contrasena.value = '';
                error.textContent = 'No se pudieron obtener las credenciales.';
                error.hidden = false;
            });
    }

    modal.addEventListener('show.bs.modal', cargarCredenciales);

    botonEnviar.addEventListener('click', function () {
        Swal.fire({
            title: '¿Enviar credenciales?',
            text: 'Se enviarán las credenciales de acceso al paciente por correo electrónico.',
            icon: 'question',
            showCancelButton: true,
            confirmButtonText: 'Sí, enviar',
            cancelButtonText: 'Cancelar'
        }).then((result) => {
            if (!result.isConfirmed) return;
            const csrf = modal.querySelector('[name=csrfmiddlewaretoken]').value;
            fetch(modal.dataset.urlEnviar, {
                method: 'POST',
                headers: { 'X-Requested-With': 'XMLHttpRequest', 'X-CSRFToken': csrf }
            })
                .then((response) => response.json())
                .then((data) => {
                    Swal.fire({ title: data.success ? 'Correo enviado' : 'Error', text: data.message, icon: data.success ? 'success' : 'error', timer: 3000, showConfirmButton: false });
                })
                .catch(() => {
                    Swal.fire('Error', 'Ocurrió un problema al enviar las credenciales.', 'error');
                });
        });
    });
})();
