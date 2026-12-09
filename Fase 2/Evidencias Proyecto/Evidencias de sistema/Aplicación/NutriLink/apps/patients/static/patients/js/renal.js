(function () {
const API_RENAL = 'https://nutrilinkapi-production.up.railway.app/api_nutrilink/renal';
const API_NUTRI = 'https://nutrilinkapi-production.up.railway.app/api_nutrilink/nutricionista';
const PACIENTE_ID = document.getElementById('id_paciente')?.value
    || document.getElementById('id_paciente_hidden')?.value
    || document.querySelector('[data-paciente-id]')?.dataset.pacienteId
    || (typeof PACIENTE_ID_FROM_DJANGO !== 'undefined' ? PACIENTE_ID_FROM_DJANGO : null);

async function fetchAPI(url, contexto, options = {}) {
    const response = await fetchProtegido(url, options);
    const data = await response.json().catch(() => ({}));
    if (!response.ok || data.status === 'error') {
        const detalle = data.detalle_db ? ` ${data.detalle_db}` : '';
        throw new Error((data.mensaje || `Error al ${contexto}`) + detalle);
    }
    return { response, data };
}

function esAusente(error) {
    const texto = String(error.message || '').toLowerCase();
    return texto.includes('no se encontr') || texto.includes('no hay');
}

function valorONull(valor) {
    if (valor === undefined || valor === null || String(valor).trim() === '') return null;
    return valor;
}

function numeroONull(valor) {
    const texto = valorONull(valor);
    if (texto === null) return null;
    const numero = Number(texto);
    return Number.isNaN(numero) ? null : numero;
}

function textoOGuion(valor, sufijo = '') {
    if (valor === undefined || valor === null || valor === '') return '—';
    return `${valor}${sufijo}`;
}

function fechaInput(valor) {
    if (!valor) return '';
    return String(valor).slice(0, 10);
}

function fechaHoy() {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Santiago' }).format(new Date());
}

function formatearFecha(valor) {
    const texto = fechaInput(valor);
    if (!texto) return '—';
    const fecha = new Date(`${texto}T00:00:00`);
    if (Number.isNaN(fecha.getTime())) return texto;
    return fecha.toLocaleDateString('es-CL');
}

function escapar(valor) {
    return String(valor ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function fechaConsulta() {
    return document.getElementById('fechaConsultaRenal')?.value || '';
}

function mostrarError(error, fallback) {
    Swal.fire({ title: 'Error', text: error.message || fallback, icon: 'error' });
    console.error(error);
}

function mostrarExito(texto) {
    Swal.fire({ title: 'Listo', text: texto, icon: 'success', timer: 2000, showConfirmButton: false });
}

function filaVacia(columnas, texto) {
    return `<tr><td colspan="${columnas}" class="text-muted">${escapar(texto)}</td></tr>`;
}

function setValor(id, valor) {
    const campo = document.getElementById(id);
    if (!campo) return;
    campo.value = valor === undefined || valor === null ? '' : valor;
}

function setTexto(id, texto) {
    const nodo = document.getElementById(id);
    if (nodo) nodo.textContent = texto;
}

function postJson(url, contexto, body) {
    return fetchAPI(url, contexto, {
        method: 'POST',
        body: JSON.stringify(body)
    });
}

function filaDeFecha(lista, fecha) {
    if (!Array.isArray(lista)) return null;
    return lista.find((fila) => fechaInput(fila.fecha) === fecha) || null;
}

function filaMasReciente(lista) {
    if (!Array.isArray(lista) || lista.length === 0) return null;
    return lista.reduce((mejor, fila) => {
        if (!mejor || fechaInput(fila.fecha) > fechaInput(mejor.fecha)) return fila;
        return mejor;
    }, null);
}

let mostrarUltima = true;
const fechasVistas = [];

function recordarFecha(fila) {
    const fecha = fechaInput(fila && fila.fecha);
    if (fecha) fechasVistas.push(fecha);
}

function filaVisible(lista) {
    const filas = Array.isArray(lista) ? lista : [];
    if (mostrarUltima || !fechaConsulta()) return filaMasReciente(filas);
    return filaDeFecha(filas, fechaConsulta());
}

function coincideFecha(fila) {
    if (!fila || !fila.fecha) return false;
    if (mostrarUltima || !fechaConsulta()) return true;
    return fechaInput(fila.fecha) === fechaConsulta();
}

function aplicarModalidad(modalidad) {
    const valor = modalidad !== undefined
        ? modalidad
        : (document.getElementById('modalidadTratamiento')?.value || '');
    document.querySelectorAll('.renal-solo-hd').forEach((elemento) => {
        elemento.hidden = valor !== 'hemodialisis';
    });
    document.querySelectorAll('.renal-solo-pd').forEach((elemento) => {
        elemento.hidden = valor !== 'peritoneodialisis';
    });
}

function leerMarcas() {
    try {
        return JSON.parse(localStorage.getItem(`nl-marcas-especialidad-${PACIENTE_ID}`)) || {};
    } catch (error) {
        return {};
    }
}

async function tienePerfilRenal() {
    if (!PACIENTE_ID) return false;
    try {
        const { data } = await fetchAPI(`${API_RENAL}/obtener_perfil_renal?pacienteId=${PACIENTE_ID}`, 'obtener el perfil renal');
        return Boolean(data.data && data.data.fecha);
    } catch (error) {
        if (!esAusente(error)) console.error(error);
        return false;
    }
}

async function aplicarVisibilidadRenal({ inferir = false } = {}) {
    const casilla = document.getElementById('marcaEnfermedadRenal');
    let activo = Boolean(casilla?.checked) || leerMarcas().renal === true;
    if (!activo && inferir) {
        activo = await tienePerfilRenal();
        if (activo && casilla && !casilla.checked) {
            casilla.checked = true;
            casilla.dispatchEvent(new Event('change', { bubbles: true }));
            return;
        }
    }
    document.querySelectorAll('#panelesRenal, #fechaConsultaRenalBloque, #panelAlimentosRenal').forEach((nodo) => {
        nodo.hidden = !activo;
    });
}

function pintarPerfil(perfil = {}) {
    setValor('estadioKdigo', perfil.estadio_kdigo);
    setValor('modalidadTratamiento', perfil.modalidad_tratamiento || '');
    setValor('fechaInicioDialisis', fechaInput(perfil.fecha_inicio_dialisis));
    setValor('sesionesHdSemana', perfil.sesiones_hd_semana);
    setValor('pesoSecoKg', perfil.peso_seco_kg);
    setValor('diuresisResidualMlDia', perfil.diuresis_residual_ml_dia);
    setValor('etiologia', perfil.etiologia);
    setValor('accesoVascular', perfil.acceso_vascular);
    setValor('notasPerfil', perfil.notas);
    aplicarModalidad(perfil.modalidad_tratamiento || '');
}

function limpiarPerfil() {
    ['estadioKdigo', 'modalidadTratamiento', 'fechaInicioDialisis', 'sesionesHdSemana', 'pesoSecoKg', 'diuresisResidualMlDia', 'etiologia', 'accesoVascular', 'notasPerfil']
        .forEach((id) => setValor(id, ''));
    aplicarModalidad('');
}

function pintarLaboratorio(lab = {}) {
    setValor('creatininaMgDl', lab.creatinina_mg_dl);
    setValor('egfrMlMin', lab.egfr_ml_min);
    setValor('ureaMgDl', lab.urea_mg_dl);
    setValor('albuminaGDl', lab.albumina_g_dl);
    setValor('sodioMeqL', lab.sodio_meq_l);
    setValor('potasioMeqL', lab.potasio_meq_l);
    setValor('fosforoMgDl', lab.fosforo_mg_dl);
    setValor('calcioMgDl', lab.calcio_mg_dl);
    setValor('pthPgMl', lab.pth_pg_ml);
    setValor('bicarbonatoMeqL', lab.bicarbonato_meq_l);
    setValor('hemoglobinaGDl', lab.hemoglobina_g_dl);
    setValor('proteinuriaMgDia', lab.proteinuria_mg_dia);
    setValor('microalbuminuriaMg', lab.microalbuminuria_mg);
    setValor('hba1cPct', lab.hba1c_pct);
    setValor('ldlMgDl', lab.ldl_mg_dl);
}

function limpiarLaboratorio() {
    ['creatininaMgDl', 'egfrMlMin', 'ureaMgDl', 'albuminaGDl', 'sodioMeqL', 'potasioMeqL', 'fosforoMgDl', 'calcioMgDl', 'pthPgMl', 'bicarbonatoMeqL', 'hemoglobinaGDl', 'proteinuriaMgDia', 'microalbuminuriaMg', 'hba1cPct', 'ldlMgDl']
        .forEach((id) => setValor(id, ''));
}

function pintarEvaluacion(fila = {}) {
    setValor('pesoUsadoKg', fila.peso_usado_kg);
    setValor('tipoPesoUsado', fila.tipo_peso_usado || '');
    setValor('misPuntaje', fila.mis_puntaje);
    setValor('clasifNutricional', fila.clasif_nutricional || '');
    setValor('metodoComposicion', fila.metodo_composicion || '');
    setValor('observacionesEval', fila.observaciones);
    setTexto('metImcRenal', textoOGuion(fila.imc));
}

function limpiarEvaluacion() {
    ['pesoUsadoKg', 'tipoPesoUsado', 'misPuntaje', 'clasifNutricional', 'metodoComposicion', 'observacionesEval']
        .forEach((id) => setValor(id, ''));
    setTexto('metImcRenal', '—');
}

function pintarCalculos(calc = {}) {
    setValor('kcalKg', calc.kcal_kg);
    setValor('protGKg', calc.prot_g_kg);
    setValor('esquemaProteina', calc.esquema_proteina || '');
    setValor('pctAvb', calc.pct_avb);
    setValor('sodioMg', calc.sodio_mg_dia);
    setValor('potasioMg', calc.potasio_mg_dia);
    setValor('liquidosMl', calc.liquidos_ml_dia);
    setTexto('metPesoRefRenal', textoOGuion(calc.peso_referencia_kg, ' kg'));
    setTexto('metKcal', textoOGuion(calc.kcal_dia, ' kcal'));
    setTexto('metProtRenal', textoOGuion(calc.prot_g_dia, ' g'));
    setTexto('metLipRenal', textoOGuion(calc.lip_g_dia, ' g'));
    setTexto('metChoRenal', textoOGuion(calc.cho_g_dia, ' g'));
    setTexto('metDextrosa', textoOGuion(calc.cho_absorbido_pd_g, ' g'));
    setTexto('metFosforo', textoOGuion(calc.fosforo_mg_dia, ' mg'));
    const iones = [calc.sodio_mg_dia, calc.potasio_mg_dia, calc.liquidos_ml_dia]
        .map((valor) => (valor === undefined || valor === null || valor === '' ? '—' : valor))
        .join(' / ');
    setTexto('metIones', iones);
    setTexto('metAlertas', calc.alertas ? String(calc.alertas) : '—');
}

function limpiarCalculos() {
    ['kcalKg', 'protGKg', 'esquemaProteina', 'pctAvb', 'factorFosforo', 'pctLipidos', 'factorAbsorcion', 'sodioMg', 'potasioMg', 'liquidosMl']
        .forEach((id) => setValor(id, ''));
    ['metPesoRefRenal', 'metKcal', 'metProtRenal', 'metLipRenal', 'metChoRenal', 'metDextrosa', 'metFosforo', 'metIones', 'metAlertas']
        .forEach((id) => setTexto(id, '—'));
}

function pintarPeso(fila = {}) {
    setValor('pesoPreHdKg', fila.peso_pre_hd_kg);
    setValor('pesoPostHdKg', fila.peso_post_hd_kg);
    setValor('pesoSecoControlKg', fila.peso_seco_kg);
    setValor('ultrafiltracionMl', fila.ultrafiltracion_ml);
    setValor('adherenciaLiquidos', fila.adherencia_liquidos || '');
    setValor('observacionesPeso', fila.observaciones);
    setTexto('metIdwg', textoOGuion(fila.idwg_kg, ' kg'));
}

function limpiarPeso() {
    ['pesoPreHdKg', 'pesoPostHdKg', 'pesoSecoControlKg', 'ultrafiltracionMl', 'adherenciaLiquidos', 'observacionesPeso']
        .forEach((id) => setValor(id, ''));
    setTexto('metIdwg', '—');
}

function pintarTablaPeso(filas) {
    const cuerpo = document.getElementById('tablaPesoHd');
    if (!cuerpo) return;
    if (!Array.isArray(filas) || filas.length === 0) {
        cuerpo.innerHTML = filaVacia(5, 'Sin registros');
        return;
    }
    cuerpo.innerHTML = filas.map((fila) => `
        <tr>
            <td>${escapar(formatearFecha(fila.fecha))}</td>
            <td>${escapar(textoOGuion(fila.peso_pre_hd_kg))}</td>
            <td>${escapar(textoOGuion(fila.peso_post_hd_kg))}</td>
            <td>${escapar(textoOGuion(fila.peso_seco_kg))}</td>
            <td>${escapar(textoOGuion(fila.idwg_kg))}</td>
        </tr>
    `).join('');
}

function pintarTablaBanos(filas) {
    const cuerpo = document.getElementById('tablaBanos');
    if (!cuerpo) return;
    if (!Array.isArray(filas) || filas.length === 0) {
        cuerpo.innerHTML = filaVacia(5, 'Sin baños en esta fecha');
        return;
    }
    cuerpo.innerHTML = filas.map((fila) => `
        <tr>
            <td>${escapar(textoOGuion(fila.orden))}</td>
            <td>${escapar(textoOGuion(fila.volumen_ml, ' ml'))}</td>
            <td>${escapar(textoOGuion(fila.dextrosa_pct, ' %'))}</td>
            <td>${escapar(textoOGuion(fila.glucosa_bano_g, ' g'))}</td>
            <td>${escapar(textoOGuion(fila.tipo_bano))}</td>
        </tr>
    `).join('');
}

function altosDe(fila) {
    const marcas = [];
    if (fila.alto_sodio) marcas.push('sodio');
    if (fila.alto_potasio) marcas.push('potasio');
    if (fila.alto_fosforo) marcas.push('fósforo');
    return marcas.length ? marcas.join(', ') : '—';
}

async function cargarPerfil() {
    const fechaPedida = (!mostrarUltima && fechaConsulta()) ? fechaConsulta() : '';
    const consulta = fechaPedida ? `&fecha=${encodeURIComponent(fechaPedida)}` : '';
    try {
        const { data } = await fetchAPI(`${API_RENAL}/obtener_perfil_renal?pacienteId=${PACIENTE_ID}${consulta}`, 'obtener el perfil');
        const perfil = data.data || {};
        const sirve = fechaPedida
            ? fechaInput(perfil.fecha) === fechaPedida
            : coincideFecha(perfil);
        if (sirve) {
            pintarPerfil(perfil);
            recordarFecha(perfil);
        } else limpiarPerfil();
    } catch (error) {
        if (esAusente(error)) limpiarPerfil();
        else mostrarError(error, 'No se pudo cargar el perfil.');
    }
}

async function cargarLaboratorio() {
    if (!document.getElementById('creatininaMgDl')) return;
    try {
        const { data } = await fetchAPI(`${API_RENAL}/obtener_laboratorio_renal?pacienteId=${PACIENTE_ID}`, 'obtener el laboratorio');
        const fila = filaVisible(data.data);
        if (fila) {
            pintarLaboratorio(fila);
            recordarFecha(fila);
        } else limpiarLaboratorio();
    } catch (error) {
        if (!esAusente(error)) mostrarError(error, 'No se pudo cargar el laboratorio.');
    }
}

async function cargarEncuestaEgs() {
    const nodo = document.getElementById('resultadoEgs');
    if (!nodo) return;
    try {
        const { data } = await fetchAPI(
            `${API_NUTRI}/encuesta_egs/historial/${PACIENTE_ID}`,
            'consultar la encuesta global subjetiva'
        );
        const encuestas = Array.isArray(data.encuestas) ? data.encuestas : [];
        nodo.textContent = encuestas.length && encuestas[0].resultado
            ? encuestas[0].resultado
            : 'Aún no realizada';
    } catch (error) {
        nodo.textContent = 'Aún no realizada';
        if (!esAusente(error)) console.error(error);
    }
}

async function cargarEvaluacion() {
    if (!document.getElementById('pesoUsadoKg')) return;
    try {
        const { data } = await fetchAPI(`${API_RENAL}/obtener_evaluacion_nutricional_renal?pacienteId=${PACIENTE_ID}`, 'obtener la evaluación');
        const fila = filaVisible(data.data);
        if (fila) {
            pintarEvaluacion(fila);
            recordarFecha(fila);
        } else limpiarEvaluacion();
    } catch (error) {
        if (!esAusente(error)) mostrarError(error, 'No se pudo cargar la evaluación.');
    }
}

async function cargarCalculos() {
    if (!document.getElementById('kcalKg')) return;
    try {
        const { data } = await fetchAPI(`${API_RENAL}/obtener_calculos_renal?pacienteId=${PACIENTE_ID}`, 'obtener la prescripción');
        const calc = data.data || {};
        if (coincideFecha(calc)) {
            pintarCalculos(calc);
            recordarFecha(calc);
        } else limpiarCalculos();
    } catch (error) {
        if (esAusente(error)) limpiarCalculos();
        else mostrarError(error, 'No se pudo cargar la prescripción.');
    }
}

async function cargarPeso() {
    if (!document.getElementById('tablaPesoHd')) return;
    try {
        const { data } = await fetchAPI(`${API_RENAL}/obtener_control_peso_dialisis?pacienteId=${PACIENTE_ID}`, 'obtener el peso');
        const filas = Array.isArray(data.data) ? data.data : [];
        pintarTablaPeso(filas);
        const fila = filaVisible(filas);
        if (fila) {
            pintarPeso(fila);
            recordarFecha(fila);
        } else limpiarPeso();
    } catch (error) {
        if (!esAusente(error)) mostrarError(error, 'No se pudo cargar el peso de diálisis.');
    }
}

async function cargarBanos() {
    if (!document.getElementById('tablaBanos')) return;
    const fechaFija = !mostrarUltima && fechaConsulta() ? fechaConsulta() : '';
    const consulta = fechaFija ? `&fecha=${fechaFija}` : '';
    try {
        const { data } = await fetchAPI(
            `${API_RENAL}/obtener_banos_peritoneales?pacienteId=${PACIENTE_ID}${consulta}`,
            'obtener los baños'
        );
        let filas = Array.isArray(data.data) ? data.data : [];
        if (!fechaFija) {
            const ultima = filaMasReciente(filas);
            if (ultima) {
                const dia = fechaInput(ultima.fecha);
                filas = filas.filter((fila) => fechaInput(fila.fecha) === dia);
                recordarFecha(ultima);
            } else filas = [];
        }
        pintarTablaBanos(filas);
    } catch (error) {
        if (!esAusente(error)) mostrarError(error, 'No se pudieron cargar los baños.');
    }
}

async function cargarFecha() {
    if (!document.getElementById('fechaConsultaRenal')) return;
    if (!fechaConsulta()) mostrarUltima = true;
    fechasVistas.length = 0;
    if (document.getElementById('estadioKdigo') || document.querySelector('.renal-solo-hd, .renal-solo-pd')) {
        await cargarPerfil();
    }
    await Promise.all([
        cargarLaboratorio(),
        cargarEvaluacion(),
        cargarEncuestaEgs(),
        cargarCalculos(),
        cargarPeso(),
        cargarBanos()
    ]);
    if (mostrarUltima) {
        if (fechasVistas.length > 0) {
            setValor('fechaConsultaRenal', fechasVistas.reduce((a, b) => (a > b ? a : b)));
        } else if (!fechaConsulta()) {
            setValor('fechaConsultaRenal', fechaHoy());
        }
    }
}

async function guardarPerfil() {
    const { data } = await postJson(`${API_RENAL}/guardar_perfil_renal`, 'guardar el perfil', {
        pacienteId: PACIENTE_ID,
        fecha: fechaConsulta(),
        estadioKdigo: numeroONull(document.getElementById('estadioKdigo').value),
        modalidadTratamiento: valorONull(document.getElementById('modalidadTratamiento').value),
        fechaInicioDialisis: valorONull(document.getElementById('fechaInicioDialisis').value),
        sesionesHdSemana: numeroONull(document.getElementById('sesionesHdSemana').value),
        pesoSecoKg: numeroONull(document.getElementById('pesoSecoKg').value),
        diuresisResidualMlDia: numeroONull(document.getElementById('diuresisResidualMlDia').value),
        etiologia: valorONull(document.getElementById('etiologia').value),
        accesoVascular: valorONull(document.getElementById('accesoVascular').value),
        notas: valorONull(document.getElementById('notasPerfil').value)
    });
    pintarPerfil(data.data || {});
    mostrarExito(data.mensaje || 'Perfil renal guardado.');
}

async function guardarLaboratorio() {
    const { data } = await postJson(`${API_RENAL}/guardar_laboratorio_renal`, 'guardar el laboratorio', {
        pacienteId: PACIENTE_ID,
        fecha: fechaConsulta(),
        creatininaMgDl: numeroONull(document.getElementById('creatininaMgDl').value),
        egfrMlMin: numeroONull(document.getElementById('egfrMlMin').value),
        ureaMgDl: numeroONull(document.getElementById('ureaMgDl').value),
        albuminaGDl: numeroONull(document.getElementById('albuminaGDl').value),
        sodioMeqL: numeroONull(document.getElementById('sodioMeqL').value),
        potasioMeqL: numeroONull(document.getElementById('potasioMeqL').value),
        fosforoMgDl: numeroONull(document.getElementById('fosforoMgDl').value),
        calcioMgDl: numeroONull(document.getElementById('calcioMgDl').value),
        pthPgMl: numeroONull(document.getElementById('pthPgMl').value),
        bicarbonatoMeqL: numeroONull(document.getElementById('bicarbonatoMeqL').value),
        hemoglobinaGDl: numeroONull(document.getElementById('hemoglobinaGDl').value),
        proteinuriaMgDia: numeroONull(document.getElementById('proteinuriaMgDia').value),
        microalbuminuriaMg: numeroONull(document.getElementById('microalbuminuriaMg').value),
        hba1cPct: numeroONull(document.getElementById('hba1cPct').value),
        ldlMgDl: numeroONull(document.getElementById('ldlMgDl').value)
    });
    pintarLaboratorio(data.data || {});
    mostrarExito(data.mensaje || 'Laboratorio guardado.');
}

async function guardarEvaluacion() {
    const { data } = await postJson(`${API_RENAL}/guardar_evaluacion_nutricional_renal`, 'guardar la evaluación', {
        pacienteId: PACIENTE_ID,
        fecha: fechaConsulta(),
        pesoUsadoKg: numeroONull(document.getElementById('pesoUsadoKg').value),
        tipoPesoUsado: valorONull(document.getElementById('tipoPesoUsado').value),
        misPuntaje: numeroONull(document.getElementById('misPuntaje').value),
        clasifNutricional: valorONull(document.getElementById('clasifNutricional').value),
        metodoComposicion: valorONull(document.getElementById('metodoComposicion').value),
        observaciones: valorONull(document.getElementById('observacionesEval').value)
    });
    pintarEvaluacion(data.data || {});
    mostrarExito(data.mensaje || 'Evaluación guardada.');
}

async function guardarCalculos() {
    const { data } = await postJson(`${API_RENAL}/guardar_calculos_renal`, 'calcular la prescripción', {
        pacienteId: PACIENTE_ID,
        fecha: fechaConsulta(),
        kcalKg: numeroONull(document.getElementById('kcalKg').value),
        protGKg: numeroONull(document.getElementById('protGKg').value),
        esquemaProteina: valorONull(document.getElementById('esquemaProteina').value),
        factorFosforo: numeroONull(document.getElementById('factorFosforo').value),
        factorAbsorcion: numeroONull(document.getElementById('factorAbsorcion').value),
        pctLipidos: numeroONull(document.getElementById('pctLipidos').value),
        sodioMg: numeroONull(document.getElementById('sodioMg').value),
        potasioMg: numeroONull(document.getElementById('potasioMg').value),
        liquidosMl: numeroONull(document.getElementById('liquidosMl').value),
        pctAvb: numeroONull(document.getElementById('pctAvb').value)
    });
    pintarCalculos(data.data || {});
    mostrarExito(data.mensaje || 'Prescripción calculada.');
}

async function guardarPeso() {
    const { data } = await postJson(`${API_RENAL}/guardar_control_peso_dialisis`, 'guardar el peso', {
        pacienteId: PACIENTE_ID,
        fecha: fechaConsulta(),
        pesoPreHdKg: numeroONull(document.getElementById('pesoPreHdKg').value),
        pesoPostHdKg: numeroONull(document.getElementById('pesoPostHdKg').value),
        pesoSecoKg: numeroONull(document.getElementById('pesoSecoControlKg').value),
        ultrafiltracionMl: numeroONull(document.getElementById('ultrafiltracionMl').value),
        adherenciaLiquidos: valorONull(document.getElementById('adherenciaLiquidos').value),
        observaciones: valorONull(document.getElementById('observacionesPeso').value)
    });
    pintarPeso(data.data || {});
    await cargarPeso();
    mostrarExito(data.mensaje || 'Peso de diálisis guardado.');
}

async function guardarBano() {
    const { data } = await postJson(`${API_RENAL}/guardar_bano_peritoneal`, 'guardar el baño', {
        pacienteId: PACIENTE_ID,
        fecha: fechaConsulta(),
        orden: numeroONull(document.getElementById('ordenBano').value),
        volumenMl: numeroONull(document.getElementById('volumenMl').value),
        dextrosaPct: numeroONull(document.getElementById('dextrosaPct').value),
        tipoBano: valorONull(document.getElementById('tipoBano').value),
        glucosaBanoG: numeroONull(document.getElementById('glucosaBanoG').value)
    });
    await cargarBanos();
    mostrarExito(data.mensaje || 'Baño guardado.');
    return data;
}

async function buscarAlimentos() {
    const filtro = document.getElementById('filtroMineral')?.value || '';
    const params = new URLSearchParams();
    if (filtro === 'sodio') params.set('altoSodio', 'true');
    if (filtro === 'potasio') params.set('altoPotasio', 'true');
    if (filtro === 'fosforo') params.set('altoFosforo', 'true');
    const query = params.toString();
    const { data } = await fetchAPI(
        `${API_RENAL}/obtener_alimentos_renales${query ? `?${query}` : ''}`,
        'clasificar alimentos'
    );
    const filas = Array.isArray(data.data) ? data.data : [];
    const cuerpo = document.getElementById('tablaAlimentos');
    if (!cuerpo) return;
    if (filas.length === 0) {
        cuerpo.innerHTML = filaVacia(6, 'Ningún alimento coincide con el filtro');
        return;
    }
    const visibles = filas.slice(0, 200);
    const extra = filas.length > visibles.length
        ? filaVacia(6, `Se muestran ${visibles.length} de ${filas.length}`)
        : '';
    cuerpo.innerHTML = visibles.map((fila) => `
        <tr>
            <td>${escapar(fila.nombre_alimento)}</td>
            <td>${escapar(textoOGuion(fila.masa))}</td>
            <td>${escapar(textoOGuion(fila.sodio_mg))}</td>
            <td>${escapar(textoOGuion(fila.potasio_mg_porcion))}</td>
            <td>${escapar(textoOGuion(fila.fosforo_mg_porcion))}</td>
            <td>${escapar(altosDe(fila))}</td>
        </tr>
    `).join('') + extra;
}

function envolver(accion, fallback) {
    return async () => {
        if (document.getElementById('fechaConsultaRenal') && !fechaConsulta()) {
            Swal.fire({ title: 'Fecha', text: 'Elija la fecha de la consulta.', icon: 'warning' });
            return;
        }
        try {
            await accion();
        } catch (error) {
            mostrarError(error, fallback);
        }
    };
}

function al(id, evento, fn) {
    document.getElementById(id)?.addEventListener(evento, fn);
}

function iniciar() {
    if (!document.getElementById('panelesRenal') && !document.getElementById('fechaConsultaRenalBloque') && !document.getElementById('panelAlimentosRenal')) return;
    al('modalidadTratamiento', 'change', () => aplicarModalidad());
    al('btnCargarFechaRenal', 'click', () => {
        mostrarUltima = !fechaConsulta();
        cargarFecha().catch((error) => mostrarError(error, 'No se pudo cargar la fecha.'));
    });
    if (document.getElementById('estadioKdigo')) {
        al('btnGuardarPerfil', 'click', envolver(guardarPerfil, 'No se pudo guardar el perfil.'));
    }
    al('btnGuardarLaboratorio', 'click', envolver(guardarLaboratorio, 'No se pudo guardar el laboratorio.'));
    al('btnGuardarEvaluacionRenal', 'click', envolver(guardarEvaluacion, 'No se pudo guardar la evaluación.'));
    al('btnCalcularPrescripcionRenal', 'click', envolver(guardarCalculos, 'No se pudo calcular la prescripción.'));
    al('btnGuardarPesoHd', 'click', envolver(guardarPeso, 'No se pudo guardar el peso.'));
    al('btnGuardarBano', 'click', envolver(guardarBano, 'No se pudo guardar el baño.'));
    al('btnBuscarAlimentos', 'click', () => {
        buscarAlimentos().catch((error) => mostrarError(error, 'No se pudieron clasificar los alimentos.'));
    });
    al('marcaEnfermedadRenal', 'change', () => {
        aplicarVisibilidadRenal({ inferir: false });
    });
    document.addEventListener('historial-listo', () => {
        aplicarVisibilidadRenal({ inferir: true });
    });
    aplicarVisibilidadRenal({ inferir: true }).then(() => {
        if (!document.getElementById('fechaConsultaRenal')) return null;
        mostrarUltima = true;
        return cargarFecha();
    }).catch((error) => mostrarError(error, 'No se pudo cargar la ficha.'));
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', iniciar);
} else {
    iniciar();
}
})();
