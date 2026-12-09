function getAuthHeaders() {
  const token = localStorage.getItem('jwt_token') || sessionStorage.getItem('jwt_token');
  return {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${token}`
  };
}

function getSessionData() {
    let nutricionistaId = localStorage.getItem('id_nutricionista');
    let correo = localStorage.getItem('correo');
    let isRemembered = localStorage.getItem('remember_session') === 'true';

    if (!nutricionistaId) {
        nutricionistaId = sessionStorage.getItem('id_nutricionista');
        correo = sessionStorage.getItem('correo');
        isRemembered = false;
    }

    return {
        id_nutricionista: nutricionistaId,
        correo: correo,
        isRemembered: isRemembered,
        isLoggedIn: !!nutricionistaId
    };
}

function manejarSesionExpirada() {
  clearAllStorage();
  window.location.href = LOGIN_URL;
}

async function fetchProtegido(url, options = {}) {
  const esFormData = options.body instanceof FormData;
  const token = localStorage.getItem('jwt_token') || sessionStorage.getItem('jwt_token');

  const authHeaders = esFormData
    ? { 'Authorization': `Bearer ${token}` }
    : { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` };

  const response = await fetch(url, {
    ...options,
    headers: {
      ...authHeaders,
      ...(options.headers || {})
    }
  });

  if (response.status === 401) {
    manejarSesionExpirada();
    throw new Error('Sesión expirada o no autorizada');
  }

  return response;
}