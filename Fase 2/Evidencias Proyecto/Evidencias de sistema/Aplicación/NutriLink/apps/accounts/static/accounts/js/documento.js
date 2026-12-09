document.addEventListener('DOMContentLoaded', () => {
    const input = document.getElementById('documento');
    const zona = document.getElementById('upload-zone');
    const chip = document.getElementById('file-chip');
    const nombre = document.getElementById('file-name');
    const peso = document.getElementById('file-size');
    const quitar = document.getElementById('file-remove');
    const error = document.getElementById('error-documento');

    const MAX_BYTES = 5 * 1024 * 1024;
    const EXT_OK = /\.(pdf|jpe?g|png)$/i;

    function mostrarError(msg) {
        error.textContent = msg;
        error.style.display = 'block';
        zona.classList.add('upload-zone--error');
    }

    function limpiarError() {
        error.style.display = 'none';
        zona.classList.remove('upload-zone--error');
    }

    function procesarArchivo(archivo) {
        limpiarError();
        if (!archivo) return;

        if (!EXT_OK.test(archivo.name)) {
            input.value = '';
            mostrarError('Formato no permitido. Sube un PDF, JPG o PNG.');
            return;
        }
        if (archivo.size > MAX_BYTES) {
            input.value = '';
            mostrarError('El archivo supera los 5 MB.');
            return;
        }

        nombre.textContent = archivo.name;
        peso.textContent = archivo.size < 1048576
            ? Math.round(archivo.size / 1024) + ' KB'
            : (archivo.size / 1048576).toFixed(1) + ' MB';
        zona.style.display = 'none';
        chip.style.display = 'flex';
    }

    input.addEventListener('change', () => procesarArchivo(input.files[0]));

    ['dragenter', 'dragover'].forEach(ev =>
        zona.addEventListener(ev, e => {
            e.preventDefault();
            zona.classList.add('upload-zone--over');
        })
    );

    ['dragleave', 'drop'].forEach(ev =>
        zona.addEventListener(ev, e => {
            e.preventDefault();
            zona.classList.remove('upload-zone--over');
        })
    );

    zona.addEventListener('drop', e => {
        if (e.dataTransfer.files.length) {
            input.files = e.dataTransfer.files;
            procesarArchivo(input.files[0]);
        }
    });

    quitar.addEventListener('click', () => {
        input.value = '';
        chip.style.display = 'none';
        zona.style.display = 'block';
        limpiarError();
    });
});