(function () {
  const API_BASE = 'https://nutrilinkapi-production.up.railway.app/api_nutrilink';

  const pacienteId = Number(document.body.dataset.pacienteId);
  const card = document.getElementById('ecCard');
  const barra = document.getElementById('ecProgressFill');

  // ---------- Textos de la encuesta ----------
  const DIETAS = [
    { v: 'omnivoro', t: 'Omnívoro', d: 'Carnes, pescado, lácteos, huevos y vegetales' },
    { v: 'vegetariano', t: 'Vegetariano', d: 'Vegetales, lácteos y/o huevos, sin carne ni pescado' },
    { v: 'vegano', t: 'Vegano', d: 'Exclusivamente alimentos de origen vegetal' },
  ];
  const OTRAS_DIETAS = [
    { v: 'mediterranea', t: 'Mediterránea' },
    { v: 'bajo_carbohidratos', t: 'Baja en carbohidratos / Paleo / Keto' },
    { v: 'sin_gluten', t: 'Sin gluten' },
    { v: 'sin_lactosa', t: 'Sin lactosa' },
    { v: 'bajo_sodio', t: 'Baja en sodio' },
    { v: 'ayuno_intermitente', t: 'Ayuno intermitente' },
  ];
  const MULTIVIT = [
    { v: 0, t: 'No' },
    { v: 1, t: 'Sí, 1-2 días/semana' },
    { v: 2, t: 'Sí, 3-5 días/semana' },
    { v: 3, t: 'Sí, todos los días' },
  ];
  const SUPLEMENTOS = [
    { v: 'b12', t: 'Vitamina B12' },
    { v: 'vitamina_d_calcio', t: 'Vitamina D / Calcio' },
    { v: 'hierro', t: 'Hierro' },
    { v: 'omega3', t: 'Omega-3' },
    { v: 'magnesio_zinc', t: 'Magnesio / Zinc' },
    { v: 'probioticos', t: 'Probióticos' },
    { v: 'proteina_polvo', t: 'Proteína en polvo' },
  ];
  const GRUPOS = {
    frutas_verduras: 'Frutas, verduras y hortalizas',
    legumbres_proteina_vegetal: 'Legumbres y proteína vegetal',
    lacteos: 'Lácteos y sustitutos vegetales',
    carnes_huevos: 'Carnes y huevos',
    cereales: 'Cereales, granos y tubérculos',
    ultraprocesados_grasas: 'Ultraprocesados, bebidas azucaradas y grasas',
  };

  const FREQ_CORTAS = ['Nunca o <1/mes', '1-3/mes', '1/sem', '2-4/sem', '5-6/sem', '1/día', '2-3/día', '4-5/día', '6+/día'];

  // ---------- Estado ----------
  const state = {
    paso: 'dieta',
    dieta: null,
    otrasDietas: [],
    multivit: null,
    suplementos: [],
    alimentos: [],
    frecuencias: [],
    dietaCargada: null,
    grupos: [],
    grupoIdx: 0,
    respuestas: {},         // { id_alimento: frecuencia 0-8 }
    error: '',
  };

  // ---------- Utilidades ----------
  function esc(s) {
    return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function mensajeError(e) {
    return e.message === 'Failed to fetch'
      ? 'No se pudo conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.'
      : e.message;
  }
  function errorHtml() {
    return state.error ? `<div class="ec-error">${esc(state.error)}</div>` : '';
  }
  function irA(fn) { fn(); state.error = ''; window.scrollTo(0, 0); render(); }

  function setProgreso() {
    const total = 2 + Math.max(state.grupos.length, 1);
    let n = 0;
    if (state.paso === 'grupos') n = 1 + state.grupoIdx;
    else if (state.paso === 'suplementos') n = 1 + state.grupos.length;
    const pct = state.paso === 'listo' ? 100 : Math.max(8, Math.round((n / total) * 100));
    barra.style.width = pct + '%';
  }

  function render() {
    setProgreso();
    if (state.paso === 'dieta') vistaDieta();
    else if (state.paso === 'cargando') card.innerHTML = '<p class="ec-loading">Cargando preguntas...</p>';
    else if (state.paso === 'grupos') vistaGrupos();
    else if (state.paso === 'suplementos') vistaSuplementos();
    else vistaListo();
  }

  // ---------- Paso 1: tipo de alimentación ----------
  function vistaDieta() {
    card.innerHTML = `
      <h1>¿Cuál es el tipo de alimentación principal del Paciente?</h1>
      <p class="ec-sub">Ajustamos las siguientes preguntas según la respuesta, para no mostrar alimentos que no se consumen.</p>
      <div class="ec-diet-grid">
        ${DIETAS.map(o => `
          <button class="ec-diet-opt ${state.dieta === o.v ? 'selected' : ''}" data-v="${o.v}">
            <span class="ec-dot"></span>
            <span><strong>${o.t}</strong><span class="desc">${o.d}</span></span>
          </button>`).join('')}
      </div>
      <p class="ec-section-title">Otras dietas o patrones (opcional)</p>
      <div class="ec-chip-row">
        ${OTRAS_DIETAS.map(o => `<button class="ec-chip ${state.otrasDietas.includes(o.v) ? 'selected' : ''}" data-v="${o.v}">${o.t}</button>`).join('')}
      </div>
      ${errorHtml()}
      <div class="ec-nav"><span></span><button class="ec-btn" id="ecNext" ${state.dieta ? '' : 'disabled'}>Continuar</button></div>
    `;
    card.querySelectorAll('.ec-diet-opt').forEach(el => el.onclick = () => { state.dieta = el.dataset.v; state.error = ''; render(); });
    card.querySelectorAll('.ec-chip').forEach(el => el.onclick = () => {
      const v = el.dataset.v;
      state.otrasDietas = state.otrasDietas.includes(v) ? state.otrasDietas.filter(x => x !== v) : [...state.otrasDietas, v];
      render();
    });
    document.getElementById('ecNext').onclick = continuarDesdeDieta;
  }

  async function continuarDesdeDieta() {
    state.error = '';
    // Si ya se cargaron las preguntas de esta dieta, no se vuelven a pedir
    if (state.dietaCargada === state.dieta) { irA(() => { state.paso = 'grupos'; state.grupoIdx = 0; }); return; }

    state.paso = 'cargando';
    render();
    try {
      const res = await fetchProtegido(`${API_BASE}/nutricionista/encuesta/alimentos?dieta=${encodeURIComponent(state.dieta)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.mensaje || 'No se pudieron cargar las preguntas.');

      state.alimentos = data.alimentos;
      state.frecuencias = data.frecuencias;
      state.dietaCargada = state.dieta;
      state.grupos = [...new Set(state.alimentos.map(a => a.grupo))];
      // Si cambió la dieta, se descartan respuestas de alimentos que ya no aplican
      const ids = new Set(state.alimentos.map(a => a.id_alimento));
      Object.keys(state.respuestas).forEach(id => { if (!ids.has(Number(id))) delete state.respuestas[id]; });
      state.grupoIdx = 0;
      state.paso = 'grupos';
    } catch (e) {
      state.paso = 'dieta';
      state.error = mensajeError(e);
    }
    window.scrollTo(0, 0);
    render();
  }

  // ---------- Paso 2: frecuencia por grupo de alimentos ----------
  function vistaGrupos() {
    const grupo = state.grupos[state.grupoIdx];
    const items = state.alimentos.filter(a => a.grupo === grupo);
    const completo = items.every(a => state.respuestas[a.id_alimento] !== undefined);

    card.innerHTML = `
      <h1>${esc(GRUPOS[grupo] || grupo)}</h1>
      <p class="ec-sub">En los últimos 3 meses, ¿con qué frecuencia consume cada alimento? Considerar la porción de referencia.</p>
      ${items.map(a => `
        <div class="ec-qgroup">
          <p class="ec-qtitle">${esc(a.nombre)}</p>
          <p class="ec-porcion">Porción de referencia: ${esc(a.porcion_referencia)}</p>
          <div class="ec-freq-row" data-id="${a.id_alimento}">
            ${state.frecuencias.map(f => `
              <button class="ec-freq-btn ${state.respuestas[a.id_alimento] === f.indice ? 'selected' : ''}"
                      data-v="${f.indice}" title="${esc(f.etiqueta)}">${esc(FREQ_CORTAS[f.indice] ?? f.etiqueta)}</button>`).join('')}
          </div>
        </div>`).join('')}
      <div class="ec-nav">
        <button class="ec-btn ec-btn-ghost" id="ecBack">Atrás</button>
        <button class="ec-btn" id="ecNext" ${completo ? '' : 'disabled'}>Continuar</button>
      </div>
    `;
    card.querySelectorAll('.ec-freq-row').forEach(row => {
      row.querySelectorAll('.ec-freq-btn').forEach(btn => btn.onclick = () => {
        state.respuestas[row.dataset.id] = Number(btn.dataset.v);
        render();
      });
    });
    document.getElementById('ecBack').onclick = () => irA(() => {
      if (state.grupoIdx === 0) state.paso = 'dieta'; else state.grupoIdx--;
    });
    document.getElementById('ecNext').onclick = () => irA(() => {
      if (state.grupoIdx === state.grupos.length - 1) state.paso = 'suplementos'; else state.grupoIdx++;
    });
  }

  // ---------- Paso 3: suplementación ----------
  function vistaSuplementos() {
    const b12Importante = state.dieta === 'vegano' || state.dieta === 'vegetariano';
    card.innerHTML = `
      <h1>Suplementación y vitaminas</h1>
      <p class="ec-sub">${b12Importante ? 'En este tipo de alimentación, la vitamina B12 es especialmente importante.' : 'Últimas preguntas sobre suplementos.'}</p>
      <p class="ec-section-title" style="margin-top:0">¿Toma multivitamínicos de forma regular?</p>
      <div class="ec-chip-row" id="ecMultivit">
        ${MULTIVIT.map(o => `<button class="ec-chip ${state.multivit === o.v ? 'selected' : ''}" data-v="${o.v}">${o.t}</button>`).join('')}
      </div>
      <p class="ec-section-title">Suplementos individuales que toma de forma regular</p>
      <div class="ec-chip-row" id="ecSuplementos">
        ${SUPLEMENTOS.map(o => `<button class="ec-chip ${state.suplementos.includes(o.v) ? 'selected' : ''}" data-v="${o.v}">${o.t}</button>`).join('')}
      </div>
      ${errorHtml()}
      <div class="ec-nav">
        <button class="ec-btn ec-btn-ghost" id="ecBack">Atrás</button>
        <button class="ec-btn" id="ecGuardar" ${state.multivit === null ? 'disabled' : ''}>Guardar encuesta</button>
      </div>
    `;
    card.querySelectorAll('#ecMultivit .ec-chip').forEach(el => el.onclick = () => { state.multivit = Number(el.dataset.v); render(); });
    card.querySelectorAll('#ecSuplementos .ec-chip').forEach(el => el.onclick = () => {
      const v = el.dataset.v;
      state.suplementos = state.suplementos.includes(v) ? state.suplementos.filter(x => x !== v) : [...state.suplementos, v];
      render();
    });
    document.getElementById('ecBack').onclick = () => irA(() => { state.paso = 'grupos'; state.grupoIdx = state.grupos.length - 1; });
    document.getElementById('ecGuardar').onclick = guardar;
  }

  async function guardar() {
    const btn = document.getElementById('ecGuardar');
    btn.disabled = true;
    btn.textContent = 'Guardando...';
    state.error = '';

    const payload = {
      id_paciente: pacienteId,
      dieta: state.dieta,
      otra_dieta: state.otrasDietas,
      multivitaminico_frecuencia: state.multivit,
      suplemento: state.suplementos,
      respuesta: Object.entries(state.respuestas).map(([id, frecuencia]) => ({ id_alimento: Number(id), frecuencia })),
    };

    try {
      const res = await fetchProtegido(`${API_BASE}/nutricionista/encuesta/guardar`, { method: 'POST', body: JSON.stringify(payload) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.mensaje || 'No se pudo guardar la encuesta.');
      state.resultado = { puntaje: data.puntaje, categoria: data.categoria, alertas: data.alertas || [] };
      state.paso = 'listo';
      cargarHistorial();
    } catch (e) {
      state.error = mensajeError(e);
    }
    window.scrollTo(0, 0);
    render();
  }

  // ---------- Paso 4: resultado ----------
  function colorCategoria(cat) {
    if (cat === 'Excelente' || cat === 'Buena') return 'var(--ec-success)';
    if (cat === 'Necesita Mejoras') return 'var(--ec-gold)';
    return 'var(--ec-danger)';
  }
  function vistaListo() {
    const volver = document.querySelector('.ec-back')?.getAttribute('onclick') ? 'javascript:history.back()' : '/pacientes/';
    const { puntaje, categoria, alertas } = state.resultado;
    const color = colorCategoria(categoria);
    const circumference = 2 * Math.PI * 54;
    const offset = circumference * (1 - Math.max(0, Math.min(100, puntaje)) / 100);
    card.innerHTML = `
      <div class="ec-result-wrap">
        <p class="ec-sub" style="margin:0 0 18px;">Índice de Calidad de Alimentación (ICA)</p>
        <svg class="ec-gauge" width="140" height="140" viewBox="0 0 140 140">
          <circle cx="70" cy="70" r="54" fill="none" stroke="var(--ec-track)" stroke-width="12"/>
          <circle cx="70" cy="70" r="54" fill="none" stroke="${color}" stroke-width="12"
            stroke-linecap="round" stroke-dasharray="${circumference}" stroke-dashoffset="${offset}"
            transform="rotate(-90 70 70)"/>
        </svg>
        <p class="ec-score-num">${puntaje}</p>
        <p class="ec-score-cat" style="color:${color}">${esc(categoria)}</p>
        ${alertas.map(a => `<div class="ec-alert">${esc(a)}</div>`).join('')}
        <div class="ec-nav" style="justify-content:center; margin-top:24px;">
          <a class="ec-btn" href="${esc(volver)}">Volver a ficha clínica</a>
        </div>
      </div>
    `;
  }
 
  // ---------- Panel de historial ----------
  const histCont = document.getElementById('ecHistorialList');
 
  async function cargarHistorial() {
    try {
      const res = await fetchProtegido(`${API_BASE}/nutricionista/encuesta/historial/${pacienteId}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.mensaje || 'No se pudo cargar el historial.');
      renderHistorial(data.sesiones);
    } catch (e) {
      histCont.innerHTML = `<p class="ec-hist-empty">No se pudo cargar el historial.</p>`;
    }
  }
 
  function renderHistorial(sesiones) {
    if (!sesiones || sesiones.length === 0) {
      histCont.innerHTML = '<p class="ec-hist-empty">Todavía no hay encuestas registradas para este paciente.</p>';
      return;
    }
    histCont.innerHTML = sesiones.map(s => {
      const fecha = new Date(s.fecha).toLocaleDateString('es-CL', { day: '2-digit', month: '2-digit', year: 'numeric' });
      const tienePuntaje = s.puntaje_total !== null && s.puntaje_total !== undefined;
      const puntaje = tienePuntaje ? Number(s.puntaje_total) : null;
      const categoria = s.categoria || 'Sin calcular';
      const color = tienePuntaje ? colorCategoria(categoria) : 'var(--ec-border)';
      const otras = (s.otra_dieta || []).length ? s.otra_dieta.join(', ') : 'Ninguna';
      const suple = (s.suplemento || []).length ? s.suplemento.join(', ') : 'Ninguno';
      return `
        <details class="ec-hist-item">
          <summary>
            <span class="ec-hist-dot" style="background:${color}"></span>
            <span class="ec-hist-main">
              <p class="ec-hist-fecha">${fecha}</p>
              <p class="ec-hist-sub">${esc(s.dieta)}</p>
            </span>
            <span class="ec-hist-score">${puntaje !== null ? puntaje : '—'}</span>
            <span class="ec-hist-chevron">▶</span>
          </summary>
          <div class="ec-hist-detail">
            <p><strong>Categoría:</strong> ${esc(categoria)}</p>
            <p><strong>Otras dietas:</strong> ${esc(otras)}</p>
            <p><strong>Suplementos:</strong> ${esc(suple)}</p>
          </div>
        </details>`;
    }).join('');
  }

  // ---------- Modal de información ----------
  const infoBtn = document.getElementById('ecInfoBtn');
  const infoOverlay = document.getElementById('ecInfoOverlay');
  const infoClose = document.getElementById('ecInfoClose');
  function abrirInfo() { infoOverlay.classList.add('open'); }
  function cerrarInfo() { infoOverlay.classList.remove('open'); }
  infoBtn.onclick = abrirInfo;
  infoClose.onclick = cerrarInfo;
  infoOverlay.onclick = (e) => { if (e.target === infoOverlay) cerrarInfo(); };
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') cerrarInfo(); });
 
  render();
  cargarHistorial();
})();