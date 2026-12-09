(function () {
const API_DIABETES = 'https://nutrilinkapi-production.up.railway.app/api_nutrilink/diabetes';
const API_RENAL = 'https://nutrilinkapi-production.up.railway.app/api_nutrilink/renal';
const PACIENTE_ID = document.getElementById('id_paciente')?.value || document.getElementById('id_paciente_hidden')?.value || null;

let hayCalculosVigentes = false;
let hayEsquema = false;

async function fetchAPI(url, contexto, options = {}) {
    const response = await fetchProtegido(url, options);
    const data = await response.json().catch(() => ({}));
    if (!response.ok || data.status === 'error') {
        throw new Error(data.mensaje || data.detalle_db || `Error al ${contexto}`);
    }
    return { response, data };
}

function valorONull(valor) {
    if (valor === undefined || valor === null || String(valor).trim() === '') return null;
    return valor;
}

function textoOGuion(valor, sufijo = '') {
    if (valor === undefined || valor === null || valor === '') return '—';
    return `${valor}${sufijo}`;
}

function formatearFechaHora(valor) {
    if (!valor) return '—';
    const soloFecha = typeof valor === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(valor);
    const fecha = soloFecha ? new Date(`${valor}T00:00:00`) : new Date(valor);
    if (Number.isNaN(fecha.getTime())) return String(valor);
    return soloFecha
        ? fecha.toLocaleDateString('es-CL')
        : fecha.toLocaleString('es-CL', { dateStyle: 'short', timeStyle: 'short' });
}

function actualizarCampoSintomas() {
    const presentes = document.getElementById('sintomasPresentes').checked;
    const campo = document.getElementById('sintomas');
    campo.disabled = !presentes;
    if (!presentes) {
        campo.value = '';
    }
}

function actualizarCampoDetalleHgo() {
    const combinado = document.getElementById('combinadoHgo').checked;
    const campo = document.getElementById('detalleHgo');
    campo.disabled = !combinado;
    if (!combinado) {
        campo.value = '';
    }
    actualizarAvisoEsquema();
}

function etiquetaMomento(valor) {
    const mapa = {
        pre_desayuno: 'Pre desayuno',
        pre_almuerzo: 'Pre almuerzo',
        pre_once: 'Pre once',
        pre_cena: 'Pre cena',
        bedtime: 'Bedtime'
    };
    return mapa[valor] || valor || '—';
}

async function confirmar(titulo, texto) {
    const result = await Swal.fire({
        title: titulo,
        text: texto,
        icon: 'question',
        showCancelButton: true,
        confirmButtonText: 'Sí, continuar',
        cancelButtonText: 'Cancelar'
    });
    return result.isConfirmed;
}

function mostrarError(error, fallback) {
    Swal.fire({
        title: 'Error',
        text: error.message || fallback,
        icon: 'error'
    });
    console.error(error);
}

function mostrarExito(texto) {
    Swal.fire({
        title: '¡Actualizado!',
        text: texto,
        icon: 'success',
        timer: 2000,
        showConfirmButton: false
    });
}

function actualizarAvisoEsquema() {
    const aviso = document.getElementById('avisoEsquema');
    const tipo = document.getElementById('tipoInsulina').value;
    const detalleHgo = (document.getElementById('detalleHgo').value || '').toLowerCase();
    const mensajes = [];

    if (tipo === 'NPH') {
        mensajes.push('NPH tiene pico a las 6–12 h: programar colación nocturna para evitar hipoglicemia hacia las 04:00.');
    }
    if (detalleHgo.includes('sglt')) {
        mensajes.push('iSGLT2: evitar dietas muy bajas en carbohidratos por riesgo de cetoacidosis.');
    }

    if (mensajes.length === 0) {
        aviso.hidden = true;
        aviso.textContent = '';
        aviso.classList.remove('warning');
        return;
    }

    aviso.hidden = false;
    aviso.classList.add('warning');
    aviso.textContent = mensajes.join(' ');
}

async function cargarDiagnostico() {
    try {
        const { data } = await fetchAPI(`${API_DIABETES}/obtener_diagnosticos_medicos?pacienteId=${PACIENTE_ID}`, 'obtener diagnóstico');
        const diag = data.data || {};
        if (diag.diag_diabetes) {
            document.getElementById('diagDiabetes').value = diag.diag_diabetes;
        }
        document.getElementById('fragilidad').checked = Boolean(diag.fragilidad);
    } catch (error) {
        if (!String(error.message).toLowerCase().includes('no se encontr')) {
            console.error('Error al cargar diagnóstico:', error);
        }
    }
}

async function cargarComplicaciones() {
    try {
        const { data } = await fetchAPI(`${API_DIABETES}/obtener_complicaciones_diabetes?pacienteId=${PACIENTE_ID}`, 'obtener complicaciones');
        const comp = data.data || {};
        document.getElementById('retinopatiaDiabetica').checked = Boolean(comp.retinopatia_diabetica);
        document.getElementById('neuropatiaPeriferica').checked = Boolean(comp.neuropatia_periferica);
        document.getElementById('neuropatiaAutonomica').checked = Boolean(comp.neuropatia_autonomica);
        document.getElementById('nefropatiaDiabetica').checked = Boolean(comp.nefropatia_diabetica);
        document.getElementById('enfermedadVascular').checked = Boolean(comp.enfermedad_vascular);
        document.getElementById('htaConcomitante').checked = Boolean(comp.hta_concomitante);
    } catch (error) {
        if (!String(error.message).toLowerCase().includes('no se encontr')) {
            console.error('Error al cargar complicaciones:', error);
        }
    }
}

function renderTablaGlicemias(registros) {
    const tbody = document.getElementById('tablaGlicemias');
    const filas = Array.isArray(registros) ? registros : [];
    if (filas.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7" class="text-muted">Sin lecturas registradas</td></tr>';
        return;
    }

    tbody.innerHTML = filas.map((fila) => {
        const nivel = fila.nivel_hipoglicemia || '—';
        let claseNivel = '';
        if (nivel === 'severa') claseNivel = 'nivel-severa';
        if (nivel === 'leve o moderada') claseNivel = 'nivel-leve';
        const fechaFila = fila.fecha || fila.fecha_hora;
        return `
            <tr>
                <td>${formatearFechaHora(fechaFila)}</td>
                <td>${textoOGuion(fila.glicemia_ayuno)}</td>
                <td>${textoOGuion(fila.glicemia_2h)}</td>
                <td>${textoOGuion(fila.glicemia_casual)}</td>
                <td>${textoOGuion(fila.hba1c)}</td>
                <td class="${claseNivel}">${nivel}</td>
                <td>${textoOGuion(fila.tratar_rescate_cho_g, ' g')}</td>
            </tr>
        `;
    }).join('');
}

async function cargarGlicemias() {
    try {
        const { data } = await fetchAPI(`${API_DIABETES}/obtener_registro_glicemia?pacienteId=${PACIENTE_ID}`, 'obtener glicemias');
        renderTablaGlicemias(data.data || []);
    } catch (error) {
        renderTablaGlicemias([]);
        if (!String(error.message).toLowerCase().includes('no se encontr')) {
            console.error('Error al cargar glicemias:', error);
        }
    }
}

function pintarCalculos(calc = {}, metas = {}, choDieta = null) {
    document.getElementById('nUnidadesDia').value = calc.n_unidades_dia ?? '';
    document.getElementById('nUnidadesPrecomida').value = calc.n_unidades_precomida ?? '';
    document.getElementById('choTComidaIndic').value = calc.cho_t_comida_indic ?? '';
    document.getElementById('metGrupoEtario').textContent = textoOGuion(metas.grupo_etario);
    document.getElementById('metChoDieta').textContent = textoOGuion(choDieta ?? calc.cho_t_comida_paciente, ' g');
    document.getElementById('metRatioTeorico').textContent = textoOGuion(calc.ratio_teorico);
    document.getElementById('metRatioRegistro').textContent = textoOGuion(calc.ratio_registro);
    document.getElementById('metSensibilidad').textContent = textoOGuion(calc.sensibilidad);
    document.getElementById('metCorreccion').textContent = textoOGuion(calc.correccion_glicemia_pre, ' U');
    document.getElementById('metUnidadesIndic').textContent = textoOGuion(calc.n_unidades_dia_indic, ' U');
    document.getElementById('metAyunoTir').textContent = calc.glicemia_ayuno_meta
        ? `${calc.glicemia_ayuno_meta} / ${textoOGuion(calc.glicemia_ayuno_meta_t, '%')}`
        : (metas.glicemia_ayuno_meta ? `${metas.glicemia_ayuno_meta} / ${textoOGuion(metas.glicemia_ayuno_meta_t, '%')}` : '—');
    document.getElementById('metPostBed').textContent = calc.glicemia_post_meta
        ? `${calc.glicemia_post_meta} / ${textoOGuion(calc.glicemia_bedtime_meta)}`
        : (metas.glicemia_post_meta ? `${metas.glicemia_post_meta} / ${textoOGuion(metas.glicemia_bedtime_meta)}` : '—');
    document.getElementById('metHba1c').textContent = textoOGuion(calc.hba1c_meta ?? metas.hba1c_meta, '%');

    hayCalculosVigentes = Boolean(calc.n_unidades_dia);
    document.getElementById('btnCalcularBolo').disabled = !hayCalculosVigentes;
}

async function cargarCalculos() {
    const [calcRes, metasRes, choRes] = await Promise.allSettled([
        fetchAPI(`${API_DIABETES}/obtener_calculos_diabetes?pacienteId=${PACIENTE_ID}`, 'obtener cálculos'),
        fetchAPI(`${API_DIABETES}/calcular_metas_glicemia?pacienteId=${PACIENTE_ID}`, 'calcular metas'),
        fetchAPI(`${API_DIABETES}/obtener_cho_t_comida_paciente?pacienteId=${PACIENTE_ID}`, 'obtener CHO dieta')
    ]);

    const calc = calcRes.status === 'fulfilled' ? (calcRes.value.data.data || {}) : {};
    const metas = metasRes.status === 'fulfilled' ? (metasRes.value.data.data || {}) : {};
    const choDieta = choRes.status === 'fulfilled' ? choRes.value.data.data?.choTComidaPaciente : null;
    pintarCalculos(calc, metas, choDieta);
}

function renderTablaEsquema(dosis) {
    const tbody = document.getElementById('tablaEsquema');
    const filas = Array.isArray(dosis) ? dosis : [];
    if (filas.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7" class="text-muted">Sin esquema registrado</td></tr>';
        return;
    }

    tbody.innerHTML = filas.map((fila) => `
        <tr>
            <td>${fila.horario_admin || '—'}</td>
            <td>${etiquetaMomento(fila.momento_dia)}</td>
            <td>${fila.tipo_insulina || '—'}</td>
            <td>${fila.nombre_comercial || '—'}</td>
            <td>${textoOGuion(fila.dosis_unidades)}</td>
            <td>${fila.combinado_hgo ? (fila.detalle_hgo || 'Sí') : 'No'}</td>
            <td>
                <button type="button"
                    class="button-eliminar-fila button-eliminar-alimento"
                    title="Eliminar alimento"
                    data-id-esquema="${fila.id_esquema_insulinoterapia}">
                    <i class="fas fa-trash-alt"></i>
                </button>
            </td>
        </tr>
    `).join('');
}

async function cargarEsquema() {
    try {
        const { data } = await fetchAPI(`${API_DIABETES}/obtener_esquema_insulinoterapia?pacienteId=${PACIENTE_ID}`, 'obtener esquema');
        const filas = Array.isArray(data.data) ? data.data : [];
        hayEsquema = filas.length > 0;
        renderTablaEsquema(filas);
    } catch (error) {
        hayEsquema = false;
        renderTablaEsquema([]);
        if (!String(error.message).toLowerCase().includes('no se encontr')) {
            console.error('Error al cargar esquema:', error);
        }
    }
}

function numeroONull(valor) {
    if (valor === undefined || valor === null || String(valor).trim() === '') return null;
    const numero = Number(valor);
    return Number.isFinite(numero) ? numero : null;
}

// Mismos cortes que fn_sugerir_diagnostico_diabetes. Se calcula en la página
// para que la sugerencia aparezca junto a la glicemia aunque la API no responda.
function sugerirDiagnosticoAda({ ayuno, glicemia2h, casual, hba1c, sintomas }) {
    if ((ayuno !== null && ayuno >= 126)
        || (glicemia2h !== null && glicemia2h >= 200)
        || (hba1c !== null && hba1c >= 6.5)
        || (casual !== null && casual >= 200 && sintomas)) {
        return 'Diabetes mellitus';
    }
    if (hba1c !== null && hba1c >= 5.7 && hba1c <= 6.4) return 'Alto riesgo de diabetes';
    if (glicemia2h !== null && glicemia2h >= 140 && glicemia2h <= 199) return 'Intolerancia a la glucosa';
    if (ayuno !== null && ayuno >= 100 && ayuno <= 125) return 'Glicemia alterada en ayuno';
    if (ayuno !== null && ayuno < 100 && (glicemia2h === null || glicemia2h < 140)) return 'Glicemia normal';
    return null;
}

function mostrarSugerencia(caja, texto) {
    if (!caja) return;
    caja.hidden = !texto;
    caja.textContent = texto || '';
}

function actualizarSugerenciaDiagnostico() {
    const ayuno = numeroONull(document.getElementById('glicemiaAyuno').value);
    const glicemia2h = numeroONull(document.getElementById('glicemia2h').value);
    const casual = numeroONull(document.getElementById('glicemiaCasual').value);
    const hba1c = numeroONull(document.getElementById('hba1c').value);
    const cajas = [
        document.getElementById('sugerenciaGlicemia'),
        document.getElementById('sugerenciaDiagnostico')
    ];

    if (ayuno === null && glicemia2h === null && casual === null && hba1c === null) {
        cajas.forEach((caja) => mostrarSugerencia(caja, ''));
        return;
    }

    const sugerido = sugerirDiagnosticoAda({
        ayuno,
        glicemia2h,
        casual,
        hba1c,
        sintomas: document.getElementById('sintomasPresentes').checked
    });
    const texto = sugerido
        ? `Sugerencia ADA 2010: ${sugerido}. Puede copiarla al diagnóstico o dejarla como referencia.`
        : '';
    cajas.forEach((caja) => mostrarSugerencia(caja, texto));

    const diagnostico = document.getElementById('diagDiabetes');
    if (sugerido && diagnostico && !diagnostico.value
        && Array.from(diagnostico.options).some((opcion) => opcion.value === sugerido)) {
        diagnostico.value = sugerido;
    }
}

async function actualizarAlertaHipo() {
    const valores = [
        Number(document.getElementById('glicemiaAyuno').value),
        Number(document.getElementById('glicemia2h').value),
        Number(document.getElementById('glicemiaCasual').value)
    ].filter((n) => !Number.isNaN(n) && n > 0);
    const alerta = document.getElementById('alertaHipoglicemia');

    if (valores.length === 0 || Math.min(...valores) >= 70) {
        alerta.hidden = true;
        alerta.textContent = '';
        return;
    }

    let rescate = 15;
    try {
        const { data } = await fetchAPI(`${API_DIABETES}/sugerir_rescate_cho?pacienteId=${PACIENTE_ID}`, 'sugerir rescate');
        rescate = data.data?.tratarRescateChoG ?? 15;
    } catch (error) {
        console.error('Error al sugerir rescate:', error);
    }

    alerta.hidden = false;
    alerta.innerHTML = `Hipoglicemia (&lt; 70 mg/dL). Administrar <strong>${rescate} g</strong> de CHO de rápida absorción (o azúcar 0,3 g/kg). Recontrolar HGT a los 10–15 min; meta &gt; 100 mg/dL.`;
}

async function guardarDiagnostico() {
    if (!await confirmar('Actualizar diagnóstico', '¿Deseas guardar el diagnóstico de diabetes de este paciente?')) return;
    try {
        await fetchAPI(`${API_DIABETES}/guardar_diagnosticos_medicos`, 'guardar diagnóstico', {
            method: 'POST',
            body: JSON.stringify({
                pacienteId: Number(PACIENTE_ID),
                diagDiabetes: valorONull(document.getElementById('diagDiabetes').value),
                fragilidad: document.getElementById('fragilidad').checked
            })
        });
        mostrarExito('El diagnóstico se actualizó correctamente');
        await cargarCalculos();
    } catch (error) {
        mostrarError(error, 'No se pudo guardar el diagnóstico');
    }
}

async function guardarComplicaciones() {
    if (!await confirmar('Actualizar complicaciones', '¿Deseas guardar las complicaciones de diabetes?')) return;
    try {
        await fetchAPI(`${API_DIABETES}/guardar_complicaciones_diabetes`, 'guardar complicaciones', {
            method: 'POST',
            body: JSON.stringify({
                pacienteId: Number(PACIENTE_ID),
                retinopatiaDiabetica: document.getElementById('retinopatiaDiabetica').checked,
                neuropatiaPeriferica: document.getElementById('neuropatiaPeriferica').checked,
                neuropatiaAutonomica: document.getElementById('neuropatiaAutonomica').checked,
                nefropatiaDiabetica: document.getElementById('nefropatiaDiabetica').checked,
                enfermedadVascular: document.getElementById('enfermedadVascular').checked,
                htaConcomitante: document.getElementById('htaConcomitante').checked
            })
        });
        mostrarExito('Las complicaciones se actualizaron correctamente');
    } catch (error) {
        mostrarError(error, 'No se pudieron guardar las complicaciones');
    }
}

function limpiarFormularioGlicemia() {
    ['glicemiaAyuno', 'glicemia2h', 'glicemiaCasual', 'hba1c', 'sintomas'].forEach((id) => {
        const campo = document.getElementById(id);
        if (campo) campo.value = '';
    });
    const sintomas = document.getElementById('sintomasPresentes');
    if (sintomas) sintomas.checked = false;
}

async function guardarGlicemia() {
    const glicemiaAyuno = valorONull(document.getElementById('glicemiaAyuno').value);
    const glicemia2h = valorONull(document.getElementById('glicemia2h').value);
    const glicemiaCasual = valorONull(document.getElementById('glicemiaCasual').value);
    const hba1c = valorONull(document.getElementById('hba1c').value);

    if (!glicemiaAyuno && !glicemia2h && !glicemiaCasual && !hba1c) {
        Swal.fire({ title: 'Datos incompletos', text: 'Ingresa al menos una glicemia o HbA1c.', icon: 'warning' });
        return;
    }

    if (!await confirmar('Registrar glicemia', '¿Deseas guardar esta lectura?')) return;
    try {
        await fetchAPI(`${API_DIABETES}/guardar_registro_glicemia`, 'guardar glicemia', {
            method: 'POST',
            body: JSON.stringify({
                pacienteId: Number(PACIENTE_ID),
                glicemiaAyuno,
                glicemia2h,
                glicemiaCasual,
                hba1c,
                sintomas: document.getElementById('sintomasPresentes').checked
                    ? valorONull(document.getElementById('sintomas').value)
                    : null,
                sintomasPresentes: document.getElementById('sintomasPresentes').checked
            })
        });
        mostrarExito('La lectura de glicemia se registró correctamente');
        limpiarFormularioGlicemia();
        document.getElementById('alertaHipoglicemia').hidden = true;
        actualizarCampoSintomas();
        await Promise.all([cargarGlicemias(), actualizarSugerenciaDiagnostico()]);
    } catch (error) {
        mostrarError(error, 'No se pudo guardar la lectura');
    }
}

async function guardarCalculos() {
    const nUnidadesDia = valorONull(document.getElementById('nUnidadesDia').value);
    if (!nUnidadesDia) {
        Swal.fire({ title: 'Datos incompletos', text: 'Las unidades de insulina al día son obligatorias.', icon: 'warning' });
        return;
    }

    if (!await confirmar('Actualizar cálculos', '¿Deseas recalcular ratios, sensibilidad y metas?')) return;
    try {
        await fetchAPI(`${API_DIABETES}/guardar_calculos_diabetes`, 'guardar cálculos', {
            method: 'POST',
            body: JSON.stringify({
                pacienteId: Number(PACIENTE_ID),
                nUnidadesDia: Number(nUnidadesDia),
                nUnidadesPrecomida: valorONull(document.getElementById('nUnidadesPrecomida').value),
                choTComidaIndic: valorONull(document.getElementById('choTComidaIndic').value),
                glicemiaAyuno: valorONull(document.getElementById('glicemiaAyunoCalculo').value)
            })
        });
        mostrarExito('Los cálculos de diabetes se actualizaron correctamente');
        await cargarCalculos();
    } catch (error) {
        mostrarError(error, 'No se pudieron guardar los cálculos');
    }
}

async function calcularBolo() {
    if (!hayCalculosVigentes) {
        Swal.fire({
            title: 'Faltan cálculos',
            text: 'Guarda primero las unidades de insulina al día en la card de cálculos.',
            icon: 'warning'
        });
        return;
    }

    const choIngresadosG = valorONull(document.getElementById('choIngresadosG').value);
    const glicemiaActual = valorONull(document.getElementById('glicemiaActual').value);
    if (!choIngresadosG || !glicemiaActual) {
        Swal.fire({ title: 'Datos incompletos', text: 'Ingresa CHO a comer y glicemia actual.', icon: 'warning' });
        return;
    }

    try {
        const { data } = await fetchAPI(`${API_DIABETES}/calcular_bolo_wizard`, 'calcular bolo', {
            method: 'POST',
            body: JSON.stringify({
                pacienteId: Number(PACIENTE_ID),
                choIngresadosG: Number(choIngresadosG),
                glicemiaActual: Number(glicemiaActual)
            })
        });
        const bolo = data.data || {};
        const box = document.getElementById('resultadoBolo');
        box.hidden = false;
        box.innerHTML = `
            <div>Bolo prandial sugerido</div>
            <strong>${textoOGuion(bolo.bolo_prandial, ' U')}</strong>
            <div class="hint-text mt-2">
                CHO ${textoOGuion(bolo.bolo_cho, ' U')} + corrección ${textoOGuion(bolo.correccion, ' U')}
                · ratio ${textoOGuion(bolo.ratio)} · FSI ${textoOGuion(bolo.sensibilidad)}
                · meta ${textoOGuion(bolo.glicemia_objetivo)} mg/dL
            </div>
        `;
    } catch (error) {
        mostrarError(error, 'No se pudo calcular el bolo');
    }
}

async function eliminarDosisEsquema(idEsquema) {
    if (!idEsquema) {
        Swal.fire({ title: 'Error', text: 'No se encontró el identificador de la dosis.', icon: 'error' });
        return;
    }

    const result = await Swal.fire({
        title: '¿Eliminar esta dosis?',
        text: 'Se quitará esta fila del esquema de insulinoterapia.',
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#d33',
        cancelButtonColor: '#3085d6',
        confirmButtonText: 'Sí, eliminar',
        cancelButtonText: 'Cancelar'
    });
    if (!result.isConfirmed) return;

    try {
        await fetchAPI(
            `${API_DIABETES}/eliminar_esquema_insulinoterapia?pacienteId=${PACIENTE_ID}&idEsquema=${idEsquema}`,
            'eliminar dosis',
            { method: 'DELETE' }
        );
        mostrarExito('La dosis se eliminó del esquema');
        await cargarEsquema();
    } catch (error) {
        mostrarError(error, 'No se pudo eliminar la dosis');
    }
}

async function guardarEsquema() {
    const tipoInsulina = valorONull(document.getElementById('tipoInsulina').value);
    const dosisUnidades = valorONull(document.getElementById('dosisUnidades').value);
    const horarioAdmin = valorONull(document.getElementById('horarioAdmin').value);
    const momentoDia = valorONull(document.getElementById('momentoDia').value);

    if (!tipoInsulina || !dosisUnidades || !horarioAdmin || !momentoDia) {
        Swal.fire({ title: 'Datos incompletos', text: 'Tipo, dosis, horario y momento son obligatorios.', icon: 'warning' });
        return;
    }

    const reemplaza = Array.from(document.querySelectorAll('#tablaEsquema tr')).some((fila) => {
        const hora = (fila.cells?.[0]?.textContent || '').trim().slice(0, 5);
        return hora === horarioAdmin.slice(0, 5);
    });
    const titulo = reemplaza ? 'Reemplazar dosis' : 'Agregar dosis';
    const texto = reemplaza
        ? `Ya hay una dosis a las ${horarioAdmin.slice(0, 5)}. Se reemplaza solo esa hora y las demás se mantienen.`
        : '¿Deseas agregar esta dosis al esquema vigente?';
    if (!await confirmar(titulo, texto)) return;
    try {
        await fetchAPI(`${API_DIABETES}/guardar_esquema_insulinoterapia`, 'guardar esquema', {
            method: 'POST',
            body: JSON.stringify({
                pacienteId: Number(PACIENTE_ID),
                tipoInsulina,
                dosisUnidades: Number(dosisUnidades),
                horarioAdmin,
                momentoDia,
                nombreComercial: valorONull(document.getElementById('nombreComercial').value),
                combinadoHgo: document.getElementById('combinadoHgo').checked,
                detalleHgo: document.getElementById('combinadoHgo').checked
                    ? valorONull(document.getElementById('detalleHgo').value)
                    : null
            })
        });
        mostrarExito(reemplaza ? 'La dosis de esa hora quedó reemplazada' : 'La dosis se agregó al esquema');
        document.getElementById('dosisUnidades').value = '';
        document.getElementById('horarioAdmin').value = '';
        document.getElementById('nombreComercial').value = '';
        await cargarEsquema();
    } catch (error) {
        mostrarError(error, 'No se pudo guardar el esquema');
    }
}

function claveMarcas() {
    return `nl-marcas-especialidad-${PACIENTE_ID}`;
}

function leerMarcas() {
    try {
        return JSON.parse(localStorage.getItem(claveMarcas())) || {};
    } catch (error) {
        return {};
    }
}

function guardarMarcas() {
    const diabetes = document.getElementById('marcaDiabetes');
    if (!diabetes || !PACIENTE_ID) return;
    localStorage.setItem(claveMarcas(), JSON.stringify({
        diabetes: diabetes.checked,
        renal: document.getElementById('marcaEnfermedadRenal').checked,
        insulina: document.getElementById('insulinoDependiente').checked
    }));
}

function abrirAnamnesisSiDiabetes() {
    if (!document.getElementById('marcaDiabetes')?.checked) return;
    const seccion = document.getElementById('seccionAnamnesisMedica');
    const boton = document.querySelector('[data-bs-target="#seccionAnamnesisMedica"]');
    if (seccion) seccion.classList.add('show');
    if (boton) {
        boton.classList.remove('collapsed');
        boton.setAttribute('aria-expanded', 'true');
    }
}

function aplicarVisibilidadDiabetes() {
    const diabetes = document.getElementById('marcaDiabetes');
    const paneles = document.getElementById('panelesDiabetes');
    if (!diabetes || !paneles) return;
    paneles.hidden = !diabetes.checked;
    const insulina = document.getElementById('insulinoDependiente');
    const panelesInsulina = document.getElementById('panelesInsulina');
    if (insulina && panelesInsulina) panelesInsulina.hidden = !diabetes.checked || !insulina.checked;
    guardarMarcas();
    abrirAnamnesisSiDiabetes();
}

function restaurarMarcas() {
    const diabetes = document.getElementById('marcaDiabetes');
    if (!diabetes) return;
    const marcas = leerMarcas();
    if (marcas.diabetes) diabetes.checked = true;
    if (marcas.renal) document.getElementById('marcaEnfermedadRenal').checked = true;
    if (marcas.insulina) document.getElementById('insulinoDependiente').checked = true;
}

async function marcarRenalSiExiste() {
    const casilla = document.getElementById('marcaEnfermedadRenal');
    if (!casilla) return;
    try {
        const { data } = await fetchAPI(`${API_RENAL}/obtener_perfil_renal?pacienteId=${PACIENTE_ID}`, 'obtener el perfil renal');
        if (data.data && data.data.fecha) casilla.checked = true;
    } catch (error) {
        if (!String(error.message).toLowerCase().includes('no se encontr')) console.error(error);
    }
}

async function cargarSeccionDiabetes() {
    if (!document.getElementById('diagDiabetes')) return;
    if (!PACIENTE_ID) {
        Swal.fire({ title: 'Error', text: 'No se encontró el identificador del paciente.', icon: 'error' });
        return;
    }

    restaurarMarcas();
    await Promise.all([
        cargarDiagnostico(),
        cargarComplicaciones(),
        cargarGlicemias(),
        cargarCalculos(),
        cargarEsquema(),
        marcarRenalSiExiste()
    ]);
    const marca = document.getElementById('marcaDiabetes');
    if (marca && document.getElementById('diagDiabetes').value) marca.checked = true;
    const insulina = document.getElementById('insulinoDependiente');
    if (insulina && (hayCalculosVigentes || hayEsquema)) insulina.checked = true;
    aplicarVisibilidadDiabetes();
}

document.addEventListener('DOMContentLoaded', () => {
    if (!document.getElementById('diagDiabetes')) return;
    actualizarCampoSintomas();
    actualizarCampoDetalleHgo();
    ['marcaDiabetes', 'marcaEnfermedadRenal', 'insulinoDependiente'].forEach((id) => {
        document.getElementById(id)?.addEventListener('change', aplicarVisibilidadDiabetes);
    });
    document.addEventListener('historial-listo', () => {
        cargarSeccionDiabetes();
    });
    cargarSeccionDiabetes();

    document.getElementById('sintomasPresentes').addEventListener('change', actualizarCampoSintomas);
    document.getElementById('combinadoHgo').addEventListener('change', actualizarCampoDetalleHgo);
    document.getElementById('btnGuardarDiagnostico').addEventListener('click', guardarDiagnostico);
    document.getElementById('btnGuardarComplicaciones').addEventListener('click', guardarComplicaciones);
    document.getElementById('btnGuardarGlicemia').addEventListener('click', guardarGlicemia);
    document.getElementById('btnGuardarCalculos').addEventListener('click', guardarCalculos);
    document.getElementById('btnCalcularBolo').addEventListener('click', calcularBolo);
    document.getElementById('btnGuardarEsquema').addEventListener('click', guardarEsquema);
    document.getElementById('tablaEsquema').addEventListener('click', (event) => {
        const btn = event.target.closest('.button-eliminar-alimento');
        if (!btn) return;
        eliminarDosisEsquema(btn.dataset.idEsquema);
    });

    ['glicemiaAyuno', 'glicemia2h', 'glicemiaCasual', 'hba1c', 'sintomasPresentes'].forEach((id) => {
        document.getElementById(id).addEventListener('change', () => {
            actualizarSugerenciaDiagnostico();
            actualizarAlertaHipo();
        });
    });

    document.getElementById('tipoInsulina').addEventListener('change', actualizarAvisoEsquema);
    document.getElementById('detalleHgo').addEventListener('input', actualizarAvisoEsquema);
});

document.addEventListener('historial-listo', () => {
    cargarSeccionDiabetes();
});
})();
