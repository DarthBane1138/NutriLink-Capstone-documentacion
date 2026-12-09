// Aviso de registro anterior en Historial clínico. Con una fecha anterior en el selector
// "Ver registro", historial-clinico.js deja el formulario en solo lectura; este aviso lo dice
// sobre las secciones y permite volver al registro actual sin abrir el selector.
(function () {
    const selector = document.getElementById('historialDateSelector');
    const aviso = document.getElementById('avisoHistorialAnterior');
    const fecha = document.getElementById('avisoHistorialFecha');
    const volver = document.getElementById('btnVolverRegistroActual');
    if (!selector || !aviso || !fecha || !volver) return;

    function actualizarAviso() {
        const anterior = selector.value !== 'current';
        aviso.hidden = !anterior;
        if (!anterior) return;
        // La opción dice "Historial del 3 de octubre de 2026"; en el aviso va con minúscula
        const texto = selector.selectedOptions[0]?.textContent || '';
        fecha.textContent = texto.charAt(0).toLowerCase() + texto.slice(1);
    }

    selector.addEventListener('change', actualizarAviso);
    volver.addEventListener('click', () => {
        selector.value = 'current';
        selector.dispatchEvent(new Event('change'));
    });
    actualizarAviso();
})();
