const API_URL = 'https://nutrilinkapi-production.up.railway.app/api_nutrilink';

function clearAllStorage() {
  // Limpiar sessionStorage
  sessionStorage.removeItem("id_nutricionista");
  sessionStorage.removeItem("correo");
  sessionStorage.removeItem("contrasena");
  sessionStorage.removeItem("jwt_token");
  sessionStorage.removeItem("rol");
  
  // Limpiar localStorage "recordar sesión"
  localStorage.removeItem('id_nutricionista');
  localStorage.removeItem('correo');
  localStorage.removeItem('remember_session');
  localStorage.removeItem('session_expiry');
  localStorage.removeItem('jwt_token');
  localStorage.removeItem('rol');
  
  console.log('Almacenamiento limpiado completamente');
}

// Logout Manual
document.getElementById("logout-link").addEventListener("click", function(e) {
  e.preventDefault();

  Swal.fire({
    title: '¿Estás seguro/a?',
    text: '¿Deseas cerrar sesión?',
    icon: 'warning',
    showCancelButton: true,
    confirmButtonText: 'Sí, cerrar sesión',
    cancelButtonText: 'Cancelar',
    reverseButtons: true
  }).then((result) => {
    if (result.isConfirmed) {
      Swal.fire({
        title: 'Cerrando sesión...',
        html: 'Espere un momento',
        allowOutsideClick: false,
        didOpen: () => {
          Swal.showLoading();
        }
      });

      // Limpiar TODO el almacenamiento y redirigir
      setTimeout(() => {
        clearAllStorage(); // Función que limpia todo
        window.location.href = LOGIN_URL;  // Variable definida en el template
      }, 3000);
    }
  });
});

// Eliminar Cuenta
document.getElementById("eliminar-cuenta").addEventListener("click", async function(e) {
  e.preventDefault();
  // Primera confirmacion
  const { isConfirmed: confirm1 } = await Swal.fire({
    title: '¿Eliminar cuenta permanentemente?',
    text: 'Esta acción no se puede deshacer y perderás todos tus datos',
    icon: 'warning',
    showCancelButton: true,
    confirmButtonText: 'Sí, eliminar',
    cancelButtonText: 'Cancelar',
    confirmButtonColor: '#dc3545',
    reverseButtons: true
  });

  if (!confirm1) return;

  // Segunda confirmacion con entrada de credenciales
  const { value: password, isConfirmed: confirm2 } = await Swal.fire({
    title: 'Confirmar eliminación',
    html:
      '<p>Por seguridad, ingresa tu contraseña:</p>' +
      '<input id="swal-password" class="swal2-input" placeholder="Contraseña" type="password">',
    focusConfirm: false,
    showCancelButton: true,
    confirmButtonText: 'Confirmar eliminación',
    cancelButtonText: 'Cancelar',
    confirmButtonColor: '#dc3545',
    preConfirm: () => {
      return document.getElementById('swal-password').value;
    },
    validationMessage: 'La contraseña es requerida'
  });

  if (!confirm2) return;

  try {
    // Mostrar carga mientras se procesa
    Swal.fire({
      title: 'Eliminando cuenta...',
      html: 'Esto puede tomar unos momentos',
      allowOutsideClick: false,
      didOpen: () => Swal.showLoading()
    });
    // Envio solicitud al endpoint
    const response = await fetchProtegido(`${API_URL}/nutricionista/eliminar`, {
      method: 'DELETE',
      headers: getAuthHeaders(),
      body: JSON.stringify({
        contrasena: password
      })
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || 'Error al eliminar la cuenta');
    }
    // limpiar sesion y redirigir a login
    Swal.fire({
      title: 'Cuenta eliminada',
      text: data.mensaje || 'Tu cuenta ha sido eliminada permanentemente',
      icon: 'success'
    }).then(() => {
      clearAllStorage(); // Limpiar todo almacenamiento
      window.location.href = LOGIN_URL;  // Variable definida en el template
    });

  } catch (error) {
    // Manejo de errores especificos
    let errorMessage = error.message;
    
    if (errorMessage.includes('Correo no registrado')){
      errorMessage = 'El correo ingresado no está registrado, intenta de nuevo';
    } else if (errorMessage.includes('Contraseña incorrecta')) {
      errorMessage = 'La contraseña ingresada es incorrecta, intenta de nuevo';
    }
    Swal.fire({
      title: 'Error',
      text: errorMessage,
      icon: 'error'
    });
  }
});

async function actualizarPlanSidebar() {
  const NOMBRES_PLAN = {
    gratuito: { nombre: 'Plan Gratuito', desc: 'Funcionalidad Limitada - 3 Pacientes' },
    starter: { nombre: 'Plan Starter', desc: 'Hasta 10 pacientes' },
    professional: { nombre: 'Plan Professional', desc: 'Hasta 35 pacientes' },
    ultimate: { nombre: 'Plan Ultimate', desc: 'Hasta 100 pacientes' },
  };

  try {
    const r = await fetchProtegido(`${API_URL}/subscripcion/plan-actual`);
    if (!r.ok) return;
    const { plan } = await r.json();
    const info = NOMBRES_PLAN[plan] || NOMBRES_PLAN.gratuito;

    document.getElementById('sidebar-plan-nombre').textContent = info.nombre;
    document.getElementById('popover-plan-nombre').textContent = info.nombre;
    document.getElementById('popover-plan-desc').textContent = info.desc;
  } catch (error) {
    console.error('No se pudo cargar el plan actual:', error);
  }
}

document.addEventListener('DOMContentLoaded', actualizarPlanSidebar);