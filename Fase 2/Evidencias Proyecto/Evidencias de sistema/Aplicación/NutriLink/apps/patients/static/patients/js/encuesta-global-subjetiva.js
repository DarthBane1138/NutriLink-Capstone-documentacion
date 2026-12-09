(function () {
  const API_BASE = 'https://nutrilinkapi-production.up.railway.app/api_nutrilink';
  const pacienteId = Number(document.body.dataset.pacienteId);
  const card = document.getElementById('ecCard');
  const histCont = document.getElementById('ecHistorialList');

  const TIPOS = [
    { v: 'hospitalizado', t: 'Hospitalizado', d: 'Anamnesis, examen físico y clase elegida. Sin suma.' },
    { v: 'hemodialisis', t: 'Hemodiálisis', d: 'Ocho ítems de 1 a 5. El total es la suma.' },
    { v: 'predialisis', t: 'Prediálisis', d: 'Historia clínica, signos de 0 a 3 y clase A, B o C.' },
  ];

  const HD = [
    ['perdida_peso', 'Pérdida de peso (últimos 6 meses)', ['Ninguna', '< 5%', '5–10%', '10–15%', '> 15%']],
    ['ingesta', 'Cambio de la ingesta alimentaria', ['Ninguna', 'Dieta sólida insuficiente', 'Dieta líquida o moderada', 'Dieta líquida hipocalórica', 'Ayuno']],
    ['sintomas_gi', 'Síntomas gastrointestinales (más de 2 semanas)', ['Ninguna', 'Náusea', 'Vómitos o síntomas moderados', 'Diarrea', 'Anorexia grave']],
    ['funcional', 'Incapacidad funcional', ['Ninguna (o mejoría)', 'Dificultad para la deambulación', 'Dificultad con actividad normal', 'Actividad leve', 'Poca actividad o en cama / silla de ruedas']],
    ['comorbilidad', 'Comorbilidad', ['< 1 año y sin comorbilidad', '1 a 2 años o comorbilidad leve', '2 a 4 años, > 75 años o comorbilidad moderada', '> 4 años o comorbilidad grave', 'Comorbilidades graves y múltiples']],
    ['grasa', 'Pérdida de grasa subcutánea', ['Ninguna', 'Leve', 'Moderada', 'Grave', 'Gravísima']],
    ['musculo', 'Pérdida muscular', ['Ninguna', 'Leve', 'Moderada', 'Grave', 'Gravísima']],
    ['edema', 'Edema / ascitis', ['Ninguna', 'Leve', 'Moderada', 'Grave', 'Gravísima']],
  ];

  const state = { tipo: '', lectura: null, historial: [] };

  function esc(v) {
    return String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function etiquetaTipo(tipo) {
    return TIPOS.find((t) => t.v === tipo)?.t || tipo;
  }

  function interpretacionHd(total) {
    if (total === 8) return 'Normal';
    if (total <= 23) return 'Desnutrición leve';
    if (total <= 31) return 'Desnutrición moderada';
    if (total <= 39) return 'Desnutrición grave';
    return 'Desnutrición gravísima';
  }

  function radios(nombre, opciones, valor, disabled) {
    return `<div class="egs-choice">${opciones.map((op) => `
      <label>
        <input type="radio" name="${esc(nombre)}" value="${esc(op.v)}" ${String(valor) === String(op.v) ? 'checked' : ''} ${disabled ? 'disabled' : ''}>
        ${esc(op.t)}
      </label>`).join('')}</div>`;
  }

  function checks(nombre, opciones, valor, disabled) {
    const elegidos = Array.isArray(valor) ? valor.map(String) : [];
    return `<div class="egs-choice">${opciones.map((op) => `
      <label>
        <input type="checkbox" name="${esc(nombre)}" value="${esc(op.v)}" ${elegidos.includes(String(op.v)) ? 'checked' : ''} ${disabled ? 'disabled' : ''}>
        ${esc(op.t)}
      </label>`).join('')}</div>`;
  }

  function numero(nombre, valor, disabled) {
    const v = valor === null || valor === undefined ? '' : valor;
    return `<input type="number" min="0" step="0.1" name="${esc(nombre)}" value="${esc(v)}" ${disabled ? 'disabled' : ''}>`;
  }

  function numeroCampo(valor) {
    if (valor === null || valor === undefined || String(valor).trim() === '') return null;
    const n = Number(valor);
    return Number.isFinite(n) && n >= 0 ? n : null;
  }

  function formatoNumero(n) {
    return Number(n).toLocaleString('es-CL', { maximumFractionDigits: 1 });
  }

  function calcularPerdida(data) {
    const perdida = numeroCampo(data.perdida_6m_kg);
    const actual = numeroCampo(data.peso_actual_kg);
    if (perdida === null || actual === null) return null;
    const anterior = actual + perdida;
    if (anterior <= 0) return null;
    const porcentaje = Math.round((perdida / anterior) * 1000) / 10;
    return { perdida, actual, anterior, porcentaje };
  }

  function categoriaHd(porcentaje) {
    if (porcentaje <= 0) return 1;
    if (porcentaje < 5) return 2;
    if (porcentaje < 10) return 3;
    if (porcentaje <= 15) return 4;
    return 5;
  }

  function categoriaPre(porcentaje) {
    if (porcentaje < 5) return 'menor_5';
    if (porcentaje <= 10) return '5_10';
    return 'mayor_10';
  }

  function marcarRadios(nombre, valor) {
    document.querySelectorAll(`input[name="${nombre}"]`).forEach((el) => {
      el.checked = valor !== null && String(el.value) === String(valor);
    });
  }

  function bloquePesos(r, disabled) {
    const kilos = [
      ['perdida_6m_kg', 'Pérdida de peso de los últimos 6 meses (kg)'],
      ['peso_habitual_kg', 'Peso habitual (kg)'],
      ['peso_actual_kg', 'Peso actual (kg)'],
    ];
    return `<div class="egs-grid">${kilos.map(([n, t]) => `<div class="egs-field"><label>${esc(t)}</label>${numero(n, r[n], disabled)}</div>`).join('')}</div>`;
  }

  function formulaPerdida(calc) {
    const simbolo = '<p>Peso anterior = Peso actual + Pérdida de los últimos 6 meses</p><p>% de pérdida = Pérdida de los últimos 6 meses / Peso anterior × 100</p>';
    if (!calc) {
      return `${simbolo}<p>El porcentaje aparece al anotar la pérdida de 6 meses y el peso actual.</p>`;
    }
    const actual = formatoNumero(calc.actual);
    const perdida = formatoNumero(calc.perdida);
    const anterior = formatoNumero(calc.anterior);
    const pct = formatoNumero(calc.porcentaje);
    return `
      ${simbolo}
      <p>Peso anterior = ${actual} + ${perdida} = <strong>${anterior} kg</strong></p>
      <p>% de pérdida = ${perdida} / ${anterior} × 100 = <strong>${pct}%</strong></p>`;
  }

  function vistaTipo() {
    card.innerHTML = `
      <h1>¿Qué encuesta se va a aplicar?</h1>
      <p class="ec-sub">La ficha cambia según el tipo. Hospitalizado, hemodiálisis y prediálisis no se calculan de la misma forma.</p>
      <div class="ec-diet-grid">
        ${TIPOS.map((t) => `
          <button type="button" class="ec-diet-opt" data-tipo="${t.v}">
            <span class="ec-dot"></span>
            <span><strong>${esc(t.t)}</strong><span class="desc">${esc(t.d)}</span></span>
          </button>`).join('')}
      </div>`;
  }

  function valores(form) {
    const data = {};
    const campos = new FormData(form);
    form.querySelectorAll('input, textarea, select').forEach((el) => {
      if (!el.name) return;
      if (el.type === 'checkbox') {
        if (!data[el.name]) data[el.name] = [];
        return;
      }
      if (el.type === 'radio') return;
      data[el.name] = el.value;
    });
    for (const [k, v] of campos.entries()) {
      const el = form.querySelector(`[name="${CSS.escape(k)}"]`);
      if (el && el.type === 'checkbox') data[k].push(v);
      else if (el && el.type === 'radio') data[k] = v;
    }
    return data;
  }

  function fichaHemodialisis(r, disabled) {
    const [nombrePerdida, tituloPerdida, catsPerdida] = HD[0];
    const resto = HD.slice(1);
    return `
      <div class="egs-block">
        <h2>Pesos</h2>
        ${bloquePesos(r, disabled)}
      </div>
      <div class="egs-field">
        <span class="egs-legend">${esc(tituloPerdida)}</span>
        ${radios(nombrePerdida, catsPerdida.map((c, i) => ({ v: i + 1, t: `${i + 1}. ${c}` })), r[nombrePerdida], true)}
        <div class="egs-formula" id="egsPerdidaCalc"></div>
      </div>
      ${resto.map(([n, t, cats]) => `
        <div class="egs-field">
          <span class="egs-legend">${esc(t)}</span>
          ${radios(n, cats.map((c, i) => ({ v: i + 1, t: `${i + 1}. ${c}` })), r[n], disabled)}
        </div>`).join('')}
      <div class="egs-preview" id="egsPreview"><p class="ec-sub" style="margin:0;">El total aparece cuando el porcentaje y los otros 7 ítems están completos.</p></div>`;
  }

  function fichaPredialisis(r, disabled) {
    return `
      <div class="egs-block">
        <h2>Historia clínica</h2>
        ${bloquePesos(r, disabled)}
        <div class="egs-field"><span class="egs-legend">Cambio porcentual</span>
          ${radios('cambio_porcentual', [
            { v: 'menor_5', t: '< 5%' }, { v: '5_10', t: '5–10%' }, { v: 'mayor_10', t: '> 10%' },
          ], r.cambio_porcentual, true)}
          <div class="egs-formula" id="egsPerdidaCalc"></div>
        </div>
        <div class="egs-field"><span class="egs-legend">Últimas 2 semanas</span>
          ${radios('ultimas_2_semanas', [
            { v: 'aumento', t: 'Aumento' }, { v: 'sin_cambio', t: 'Sin cambio' }, { v: 'perdida', t: 'Pérdida' },
          ], r.ultimas_2_semanas, disabled)}
        </div>
        <div class="egs-field"><span class="egs-legend">Ingesta</span>
          ${radios('ingesta_cambio', [
            { v: 'sin_cambio', t: 'Sin cambio' }, { v: 'cambio', t: 'Cambio' },
          ], r.ingesta_cambio, disabled)}
        </div>
        <div class="egs-field"><label>Duración del cambio (semanas)</label>${numero('ingesta_semanas', r.ingesta_semanas, disabled)}</div>
        <div class="egs-field"><span class="egs-legend">Tipo de cambio de ingesta</span>
          ${checks('ingesta_tipo', [
            { v: 'solida_suboptima', t: 'Dieta sólida subóptima' },
            { v: 'liquida_completa', t: 'Dieta completa líquida' },
            { v: 'liquidos_hipocaloricos', t: 'Líquidos hipocalóricos' },
            { v: 'hambre', t: 'Hambre' },
          ], r.ingesta_tipo, disabled)}
        </div>
        <div class="egs-field"><span class="egs-legend">Síntomas gastrointestinales</span>
          ${checks('sintomas', [
            { v: 'ninguno', t: 'Ninguno' }, { v: 'nauseas', t: 'Náuseas' }, { v: 'vomitos', t: 'Vómitos' },
            { v: 'diarrea', t: 'Diarrea' }, { v: 'anorexia', t: 'Anorexia' },
          ], r.sintomas, disabled)}
        </div>
        <div class="egs-field"><span class="egs-legend">Deterioro funcional</span>
          ${radios('deterioro', [
            { v: 'ninguno', t: 'Ninguno' }, { v: 'moderado', t: 'Moderado' }, { v: 'severo', t: 'Severo' },
          ], r.deterioro, disabled)}
        </div>
        <div class="egs-field"><span class="egs-legend">Cambio funcional en 2 semanas</span>
          ${radios('cambio_funcional', [
            { v: 'mejora', t: 'Mejoría' }, { v: 'sin_cambio', t: 'Sin cambio' }, { v: 'empeoramiento', t: 'Empeoramiento' },
          ], r.cambio_funcional, disabled)}
        </div>
      </div>
      <div class="egs-block">
        <h2>Exploración física</h2>
        ${[
          ['grasa', 'Pérdida de grasa subcutánea'],
          ['musculo', 'Pérdida de masa muscular'],
          ['edema', 'Edemas'],
          ['ascitis', 'Ascitis'],
        ].map(([n, t]) => `
          <div class="egs-field"><span class="egs-legend">${esc(t)}</span>
            ${radios(n, [
              { v: 0, t: '0 Normal' }, { v: 1, t: '1 Leve' }, { v: 2, t: '2 Moderada' }, { v: 3, t: '3 Grave' },
            ], r[n], disabled)}
          </div>`).join('')}
      </div>
      <div class="egs-field"><span class="egs-legend">Clasificación global</span>
        ${radios('clase', [
          { v: 'A', t: 'A. Bien nutrido' },
          { v: 'B', t: 'B. Malnutrición leve/moderada' },
          { v: 'C', t: 'C. Malnutrición grave' },
        ], r.clase, disabled)}
      </div>
      <div class="egs-preview" id="egsPreview"></div>`;
  }

  function fichaHospitalizado(r, disabled) {
    const fisico = [
      ['grasa', 'Pérdida de grasa subcutánea'],
      ['musculo', 'Pérdida muscular'],
      ['edema_tobillos', 'Edema de tobillos'],
      ['edema_sacro', 'Edema sacro'],
      ['ascitis', 'Ascitis'],
    ];
    const grados = [
      { v: 'normal', t: 'Normal' }, { v: 'leve', t: 'Pérdida leve' },
      { v: 'moderada', t: 'Pérdida moderada' }, { v: 'importante', t: 'Pérdida importante' },
    ];
    return `
      <div class="egs-block">
        <h2>Anamnesis</h2>
        <div class="egs-field"><label>Peso habitual (kg)</label>${numero('peso_habitual_kg', r.peso_habitual_kg, disabled)}</div>
        <div class="egs-field"><span class="egs-legend">Pérdida de peso en 6 meses</span>
          ${radios('perdida_6m', [
            { v: 'si', t: 'Sí' }, { v: 'no', t: 'No' }, { v: 'no_sabe', t: 'No sabe' },
          ], r.perdida_6m, disabled)}
        </div>
        <div class="egs-grid">
          <div class="egs-field"><label>Cantidad perdida (kg)</label>${numero('cantidad_perdida_kg', r.cantidad_perdida_kg, disabled)}</div>
          <div class="egs-field"><label>Porcentaje de pérdida</label>${numero('porcentaje_perdida', r.porcentaje_perdida, disabled)}</div>
        </div>
        <div class="egs-field"><span class="egs-legend">Últimas dos semanas</span>
          ${radios('ultimas_2_semanas', [
            { v: 'continua', t: 'Continúa perdiendo' }, { v: 'estable', t: 'Estable' },
            { v: 'subio', t: 'Subió de peso' }, { v: 'no_sabe', t: 'No sabe' },
          ], r.ultimas_2_semanas, disabled)}
        </div>
        <div class="egs-field"><span class="egs-legend">Ingesta respecto de la habitual</span>
          ${radios('ingesta', [
            { v: 'sin_alteraciones', t: 'Sin alteraciones' }, { v: 'hubo_alteraciones', t: 'Hubo alteraciones' },
          ], r.ingesta, disabled)}
        </div>
        <div class="egs-field"><label>Hace cuántos días cambió</label><input type="number" min="0" step="1" name="ingesta_dias" value="${esc(r.ingesta_dias ?? '')}" ${disabled ? 'disabled' : ''}></div>
        <div class="egs-field"><span class="egs-legend">Tipo de dieta</span>
          ${radios('ingesta_tipo', [
            { v: 'solida_menor', t: 'Sólida en cantidad menor' },
            { v: 'liquida_completa', t: 'Líquida completa' },
            { v: 'liquida_incompleta', t: 'Líquida incompleta' },
            { v: 'ayuno', t: 'Ayuno' },
          ], r.ingesta_tipo, disabled)}
        </div>
        <div class="egs-field"><span class="egs-legend">Síntomas gastrointestinales por más de 15 días</span>
          ${radios('sintomas_15d', [{ v: 'true', t: 'Sí' }, { v: 'false', t: 'No' }], r.sintomas_15d, disabled)}
        </div>
        ${[
          ['vomitos', 'Vómitos'], ['nauseas', 'Náuseas'], ['diarrea', 'Diarrea'], ['falta_apetito', 'Falta de apetito'],
        ].map(([n, t]) => `
          <div class="egs-field"><span class="egs-legend">${esc(t)}</span>
            ${radios(n, [{ v: 'true', t: 'Sí' }, { v: 'false', t: 'No' }], r[n], disabled)}
          </div>`).join('')}
        <div class="egs-field"><span class="egs-legend">Capacidad funcional</span>
          ${radios('funcional', [
            { v: 'sin_disfuncion', t: 'Sin disfunción' }, { v: 'con_disfuncion', t: 'Con disfunción' },
          ], r.funcional, disabled)}
        </div>
        <div class="egs-field"><label>Hace cuántos días</label><input type="number" min="0" step="1" name="funcional_dias" value="${esc(r.funcional_dias ?? '')}" ${disabled ? 'disabled' : ''}></div>
        <div class="egs-field"><span class="egs-legend">Tipo de disfunción</span>
          ${radios('funcional_tipo', [
            { v: 'trabajo_suboptimo', t: 'Trabajo subóptimo' },
            { v: 'ambulatorio', t: 'Tratamiento ambulatorio' },
            { v: 'postrado', t: 'Postrado en cama' },
          ], r.funcional_tipo, disabled)}
        </div>
        <div class="egs-field"><label>Diagnóstico principal</label>
          <textarea name="diagnosticos" ${disabled ? 'disabled' : ''}>${esc(r.diagnosticos || '')}</textarea>
        </div>
        <div class="egs-field"><span class="egs-legend">Demanda metabólica</span>
          ${radios('estres', [
            { v: 'bajo', t: 'Estrés bajo' }, { v: 'moderado', t: 'Estrés moderado' }, { v: 'severo', t: 'Estrés severo' },
          ], r.estres, disabled)}
        </div>
      </div>
      <div class="egs-block">
        <h2>Examen físico</h2>
        ${fisico.map(([n, t]) => `
          <div class="egs-field"><span class="egs-legend">${esc(t)}</span>${radios(n, grados, r[n], disabled)}</div>`).join('')}
      </div>
      <div class="egs-field"><span class="egs-legend">Evaluación subjetiva</span>
        ${radios('clase', [
          { v: 'bien_nutrido', t: 'Bien nutrido' },
          { v: 'moderado', t: 'Moderadamente desnutrido o sospecha' },
          { v: 'grave', t: 'Gravemente desnutrido' },
        ], r.clase, disabled)}
      </div>
      <div class="egs-preview" id="egsPreview"></div>`;
  }

  function cuerpoFicha() {
    const lectura = state.lectura;
    const disabled = Boolean(lectura);
    const r = lectura ? lectura.respuestas || {} : {};
    const titulo = etiquetaTipo(state.tipo);
    let cuerpo = '';
    if (state.tipo === 'hemodialisis') cuerpo = fichaHemodialisis(r, disabled);
    else if (state.tipo === 'predialisis') cuerpo = fichaPredialisis(r, disabled);
    else cuerpo = fichaHospitalizado(r, disabled);
    const aviso = lectura
      ? `<p class="egs-readonly">Ficha del ${new Date(lectura.fecha).toLocaleString('es-CL')} · ${esc(lectura.resultado)}${lectura.puntaje != null ? ` · ${lectura.puntaje} puntos` : ''}</p>`
      : '';
    card.innerHTML = `
      <h1>${esc(titulo)}</h1>
      ${aviso}
      <form id="egsForm">
        ${cuerpo}
        <div class="ec-nav">
          <button type="button" class="ec-btn ec-btn-ghost" id="egsCambiar">Elegir otro tipo</button>
          ${disabled ? '' : '<button type="submit" class="ec-btn" id="egsGuardar">Guardar encuesta</button>'}
        </div>
        <div id="egsError"></div>
      </form>`;
    actualizarVista();
  }

  function respuestasParaGuardar(form) {
    const data = valores(form);
    const calc = calcularPerdida(data);
    if (!calc || (state.tipo !== 'hemodialisis' && state.tipo !== 'predialisis')) return data;
    data.peso_anterior_kg = calc.anterior;
    data.porcentaje_perdida = calc.porcentaje;
    if (state.tipo === 'hemodialisis') data.perdida_peso = categoriaHd(calc.porcentaje);
    if (state.tipo === 'predialisis') data.cambio_porcentual = categoriaPre(calc.porcentaje);
    return data;
  }

  function actualizarVista() {
    const preview = document.getElementById('egsPreview');
    const form = document.getElementById('egsForm');
    const caja = document.getElementById('egsPerdidaCalc');
    if (!form) return;
    const data = valores(form);
    const calc = (state.tipo === 'hemodialisis' || state.tipo === 'predialisis') ? calcularPerdida(data) : null;
    if (caja) caja.innerHTML = formulaPerdida(calc);
    if (!state.lectura || calc) {
      if (state.tipo === 'hemodialisis') marcarRadios('perdida_peso', calc ? categoriaHd(calc.porcentaje) : null);
      if (state.tipo === 'predialisis') marcarRadios('cambio_porcentual', calc ? categoriaPre(calc.porcentaje) : null);
    }
    if (!preview) return;
    if (state.lectura) {
      preview.innerHTML = `<span>Resultado</span><strong>${esc(state.lectura.resultado)}</strong>`;
      return;
    }
    if (state.tipo === 'hemodialisis') {
      const manual = HD.slice(1).map(([n]) => Number(data[n]));
      if (!calc || manual.some((n) => !(n >= 1 && n <= 5))) {
        preview.innerHTML = '<p class="ec-sub" style="margin:0;">El total aparece cuando el porcentaje y los otros 7 ítems están completos.</p>';
        return;
      }
      const total = manual.reduce((a, b) => a + b, 0) + categoriaHd(calc.porcentaje);
      preview.innerHTML = `<span>Total</span><strong>${total}</strong><p class="ec-score-cat" style="margin:4px 0 0;">${esc(interpretacionHd(total))}</p>`;
      return;
    }
    const clases = {
      A: 'Bien nutrido',
      B: 'Malnutrición leve/moderada',
      C: 'Malnutrición grave',
      bien_nutrido: 'Bien nutrido',
      moderado: 'Moderadamente desnutrido o sospecha de desnutrición',
      grave: 'Gravemente desnutrido',
    };
    preview.innerHTML = data.clase
      ? `<span>Clase elegida</span><strong style="font-size:22px;">${esc(clases[data.clase])}</strong>`
      : '<p class="ec-sub" style="margin:0;">La clase aparece cuando se elige.</p>';
  }

  function render() {
    if (!state.tipo) vistaTipo();
    else cuerpoFicha();
  }

  card.addEventListener('click', (e) => {
    const tipo = e.target.closest('[data-tipo]');
    if (tipo) {
      state.tipo = tipo.dataset.tipo;
      state.lectura = null;
      render();
    }
    if (e.target.id === 'egsCambiar') {
      state.tipo = '';
      state.lectura = null;
      render();
    }
  });

  card.addEventListener('change', () => actualizarVista());
  card.addEventListener('input', () => actualizarVista());

  card.addEventListener('submit', async (e) => {
    const form = e.target;
    if (form.id !== 'egsForm' || state.lectura) return;
    e.preventDefault();
    const error = document.getElementById('egsError');
    const boton = document.getElementById('egsGuardar');
    error.innerHTML = '';
    boton.disabled = true;
    try {
      const res = await fetchProtegido(`${API_BASE}/nutricionista/encuesta_egs/guardar`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id_paciente: pacienteId,
          tipo: state.tipo,
          respuestas: respuestasParaGuardar(form),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.mensaje || 'No se pudo guardar.');
      state.lectura = data.encuesta;
      render();
      cargarHistorial();
    } catch (err) {
      error.innerHTML = `<div class="ec-error">${esc(err.message)}</div>`;
      boton.disabled = false;
    }
  });

  function renderHistorial(encuestas) {
    if (!encuestas.length) {
      histCont.innerHTML = '<p class="ec-hist-empty">Todavía no hay encuestas registradas para este paciente.</p>';
      return;
    }
    histCont.innerHTML = encuestas.map((s, i) => {
      const fecha = new Date(s.fecha).toLocaleDateString('es-CL', { day: '2-digit', month: '2-digit', year: 'numeric' });
      return `
        <button type="button" class="ec-hist-item egs-hist-btn" data-hist="${i}">
          <span class="ec-hist-dot" style="background:var(--ec-primary)"></span>
          <span class="ec-hist-main">
            <p class="ec-hist-fecha">${fecha}</p>
            <p class="ec-hist-sub">${esc(etiquetaTipo(s.tipo))}</p>
          </span>
          <span class="ec-hist-score">${s.puntaje != null ? esc(s.puntaje) : '—'}</span>
        </button>
        <p class="ec-hist-sub" style="margin:-4px 0 12px 16px;">${esc(s.resultado)}</p>`;
    }).join('');
  }

  histCont.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-hist]');
    if (!btn) return;
    const item = state.historial[Number(btn.dataset.hist)];
    if (!item) return;
    state.tipo = item.tipo;
    state.lectura = item;
    render();
  });

  async function cargarHistorial() {
    try {
      const res = await fetchProtegido(`${API_BASE}/nutricionista/encuesta_egs/historial/${pacienteId}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.mensaje || 'No se pudo cargar el historial.');
      state.historial = data.encuestas || [];
      renderHistorial(state.historial);
    } catch (e) {
      histCont.innerHTML = '<p class="ec-hist-empty">No se pudo cargar el historial.</p>';
    }
  }

  const infoOverlay = document.getElementById('ecInfoOverlay');
  document.getElementById('ecInfoBtn').onclick = () => infoOverlay.classList.add('open');
  document.getElementById('ecInfoClose').onclick = () => infoOverlay.classList.remove('open');
  infoOverlay.onclick = (e) => { if (e.target === infoOverlay) infoOverlay.classList.remove('open'); };
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') infoOverlay.classList.remove('open'); });

  render();
  cargarHistorial();
})();
