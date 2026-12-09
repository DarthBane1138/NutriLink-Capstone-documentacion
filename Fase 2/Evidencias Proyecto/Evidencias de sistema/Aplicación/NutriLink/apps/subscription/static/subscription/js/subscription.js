const API_URL = 'https://nutrilinkapi-production.up.railway.app/api_nutrilink';

const botones = document.querySelectorAll('.btn-buy');

botones.forEach((boton) => {
  boton.addEventListener('click', () => iniciarPago(boton));
});

function restaurarBotones() {
  botones.forEach((b) => {
    b.disabled = false;
    b.textContent = 'Comprar Ahora';
  });
}

async function iniciarPago(boton) {
  const plan = boton.dataset.plan;

  botones.forEach((b) => (b.disabled = true));   // los tres, no solo el pulsado
  boton.textContent = 'Procesando...';

  try {
    const respuesta = await fetchProtegido(`${API_URL}/subscripcion/sesion`, {
      method: 'POST',
      body: JSON.stringify({ plan }),
    });
    if (!respuesta.ok) throw new Error('No se pudo iniciar el pago');

    const { payment_url } = await respuesta.json();
    abrirWidget(payment_url);
    // Sin restaurar: el widget reemplaza la página y termina en una redirección
  } catch (error) {
    console.error(error);
    restaurarBotones();
    alert('No pudimos iniciar el pago. Intenta nuevamente.');
  }
}

function abrirWidget(paymentUrl) {
  let script = document.getElementById('ETPAY_URLID');

  // Si el script ya está cargado, solo actualizamos la URL (el script la lee al ejecutarse)
  if (script) {
    script.setAttribute('etpay_url', paymentUrl);
    lanzarWidget();
    return;
  }

  script = document.createElement('script');
  script.src = 'https://product.etpay.com/cl/widget/etpay_funnel.js';
  script.id = 'ETPAY_URLID';
  script.setAttribute('etpay_url', paymentUrl);
  script.onload = lanzarWidget;
  script.onerror = () => {
    restaurarBotones();
    alert('No pudimos cargar el widget de pago. Intenta nuevamente.');
  };
  document.body.appendChild(script);
}

function lanzarWidget() {
  if (typeof insertarIframeEtpay === 'function') {
    insertarIframeEtpay();
  } else {
    console.error('El script de ETpay no definió insertarIframeEtpay');
    restaurarBotones();
  }
}