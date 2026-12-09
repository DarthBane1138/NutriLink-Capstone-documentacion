const API_LOGIN_ADMIN = 'https://nutrilinkapi-production.up.railway.app/api_nutrilink/admin/login';
const PANEL_URL = '/panel/revision/';

const form = document.getElementById('admin-login-form');
const alerta = document.getElementById('alerta');
const btn = document.getElementById('btn-ingresar');
function mostrarError(msg) {
    alerta.textContent = msg;
    alerta.classList.remove('d-none');
}

form.addEventListener('submit', async (e) => {
    e.preventDefault();
    alerta.classList.add('d-none');
    btn.disabled = true;
    btn.textContent = 'Ingresando...';
     try {
        const response = await fetch(API_LOGIN_ADMIN, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
        correo: document.getElementById('correo').value.trim(),
        contrasena: document.getElementById('contrasena').value
        })
    });
const data = await response.json();

if (response.ok) {
    sessionStorage.setItem('admin_token', data.token);
    sessionStorage.setItem('admin_nombre', data.nombre);
    window.location.href = PANEL_URL;
    } else {
        mostrarError(data.mensaje || 'No se pudo iniciar sesión.');
        }
    } catch (error) {
        mostrarError('No se pudo conectar con el servidor. Intenta nuevamente.');
    } finally {
        btn.disabled = false;
        btn.textContent = 'Ingresar';
        }
});