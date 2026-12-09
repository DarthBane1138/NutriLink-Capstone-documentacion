(function () {
const API_DEPORTIVA = 'https://nutrilinkapi-production.up.railway.app/api_nutrilink/deportiva';
const PACIENTE_ID = document.getElementById('id_paciente')?.value
    || document.querySelector('[data-paciente-id]')?.dataset.pacienteId
    || null;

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

function boolCheckbox(id) {
    return document.getElementById(id).checked;
}

function setCheckbox(id, valor) {
    document.getElementById(id).checked = Boolean(valor);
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
    Swal.fire({ title: 'Error', text: error.message || fallback, icon: 'error' });
    console.error(error);
}

function mostrarExito(texto) {
    Swal.fire({ title: '¡Actualizado!', text: texto, icon: 'success', timer: 2000, showConfirmButton: false });
}

async function recalcularRequerimiento() {
    if (typeof calcularRequerimientosGuardados !== 'function') return;
    if (!document.getElementById('btnGuardarMacros')) return;
    await calcularRequerimientosGuardados();
}

function pintarSemaforo(elementoId, semaforo) {
    const badge = document.getElementById(elementoId);
    if (!badge) return;
    const valor = (semaforo || '—').toLowerCase();
    badge.textContent = valor === '—' ? '—' : valor;
    badge.className = `semaforo-badge semaforo-${valor === 'verde' || valor === 'amarillo' || valor === 'rojo' ? valor : 'verde'}`;
    if (valor === '—') badge.className = 'semaforo-badge';
}

function pintarMetasPerfil(perfil = {}) {
    document.getElementById('metMinSem').textContent = textoOGuion(perfil.minutos_semana_meta);
    document.getElementById('metKcalSem').textContent = textoOGuion(perfil.kcal_semana_meta);
    document.getElementById('metPasosDia').textContent = textoOGuion(perfil.pasos_dia_meta);
}

function textoNodo(id, texto) {
    const nodo = document.getElementById(id);
    if (nodo) nodo.textContent = texto;
}

function gramosConKilo(gramos, peso) {
    if (gramos === null || gramos === undefined || gramos === '' || !peso) return textoOGuion(gramos, ' g');
    const porKilo = Number(gramos) / Number(peso);
    if (!Number.isFinite(porKilo)) return textoOGuion(gramos, ' g');
    return `${textoOGuion(gramos, ' g')} · ${porKilo.toFixed(2)} g/kg`;
}

let antropometriaDelDia = null;
let requerimientoVigente = null;

function pintarResumenRequerimiento() {
    const peso = antropometriaDelDia?.peso_kg;
    const talla = antropometriaDelDia?.talla_cm;
    const imc = peso && talla ? Number(peso) / ((Number(talla) / 100) ** 2) : null;
    const naf = document.querySelector('#actividadFisicaSelect option:checked')?.dataset.valor;
    textoNodo('metNaf', naf ? textoOGuion(naf) : '—');
    textoNodo('metPesoRef', textoOGuion(peso, ' kg'));
    textoNodo('metImc', imc ? `${imc.toFixed(1)} kg/m²` : '—');
    textoNodo('metEnergia', textoOGuion(requerimientoVigente?.requerimiento_calorico, ' kcal'));
    textoNodo('metProt', gramosConKilo(requerimientoVigente?.requerimiento_proteinas, peso));
    textoNodo('metCho', gramosConKilo(requerimientoVigente?.requerimiento_carbohidratos, peso));
    textoNodo('metLip', gramosConKilo(requerimientoVigente?.requerimiento_lipidos, peso));
}

function pintarCalculos(calc = {}) {
    textoNodo('metKcalEjSem', textoOGuion(calc.kcal_ejercicio_semana, ' kcal'));
    textoNodo('metKcalEjDia', textoOGuion(calc.kcal_ejercicio_dia, ' kcal'));
    textoNodo('metChoPeri', `${textoOGuion(calc.cho_pre_g, ' g pre')} / ${textoOGuion(calc.cho_post_g, ' g post')}`);
    const hidratacion = document.getElementById('hidratacionMlDia');
    if (hidratacion && calc.hidratacion_ml_dia) hidratacion.value = calc.hidratacion_ml_dia;
    const insulina = document.getElementById('usaInsulina');
    if (insulina) insulina.checked = Number(calc.cho_pre_g) === 15;
    pintarResumenRequerimiento();
}

async function actualizarMetasPerfilPreview() {
    const objetivo = document.getElementById('objetivo').value;
    if (!objetivo) return;
    try {
        const { data } = await fetchAPI(`${API_DEPORTIVA}/calcular_metas_perfil?objetivo=${encodeURIComponent(objetivo)}`, 'calcular metas perfil');
        document.getElementById('metMinSem').textContent = textoOGuion(data.data?.minutosSemanaMeta);
        document.getElementById('metKcalSem').textContent = textoOGuion(data.data?.kcalSemanaMeta);
        document.getElementById('metPasosDia').textContent = textoOGuion(data.data?.pasosDiaMeta);
    } catch (error) {
        console.error('No se pudieron calcular metas de perfil:', error);
    }
}

async function cargarCatalogoMets() {
    const select = document.getElementById('idActividadMet');
    if (!select) return;
    try {
        const { data } = await fetchAPI(`${API_DEPORTIVA}/obtener_catalogo_mets`, 'obtener catálogo MET');
        const items = Array.isArray(data.data) ? data.data : [];
        if (items.length === 0) {
            select.innerHTML = '<option value="">Sin actividades — ejecute inicializar catálogo</option>';
            return;
        }
        select.innerHTML = '<option value="">Seleccione actividad</option>' + items.map((item) =>
            `<option value="${item.id_actividad_met}">${item.nombre_actividad} (${item.mets} MET)</option>`
        ).join('');
    } catch (error) {
        select.innerHTML = '<option value="">Error al cargar catálogo</option>';
        console.error(error);
    }
}

async function cargarPerfil() {
    try {
        const { data } = await fetchAPI(`${API_DEPORTIVA}/obtener_perfil_deportivo?pacienteId=${PACIENTE_ID}`, 'obtener perfil');
        const p = data.data;
        document.getElementById('tipoDeporte').value = p.tipo_deporte || '';
        document.getElementById('objetivo').value = p.objetivo || '';
        document.getElementById('nivel').value = p.nivel || '';
        document.getElementById('faseEntrenamiento').value = p.fase_entrenamiento || '';
        document.getElementById('horasSemana').value = p.horas_semana ?? '';
        document.getElementById('restriccionDietetica').value = p.restriccion_dietetica || '';
        document.getElementById('notasPerfil').value = p.notas || '';
        pintarMetasPerfil(p);
    } catch (error) {
        if (!String(error.message).toLowerCase().includes('no se encontr')) {
            console.error('Error al cargar perfil:', error);
        }
    }
}

async function cargarContraindicaciones() {
    try {
        const { data } = await fetchAPI(`${API_DEPORTIVA}/obtener_contraindicaciones_ejercicio?pacienteId=${PACIENTE_ID}`, 'obtener contraindicaciones');
        const c = data.data;
        setCheckbox('metastasisOsea', c.metastasis_osea);
        setCheckbox('ostomia', c.ostomia);
        setCheckbox('neutropenia', c.neutropenia);
        setCheckbox('caquexiaGrave', c.caquexia_grave);
        setCheckbox('neuropatiaPerifericaDeportiva', c.neuropatia_periferica);
        setCheckbox('anginaInestable', c.angina_inestable);
        setCheckbox('icDescompensada', c.ic_descompensada);
        setCheckbox('arritmiaDescompensada', c.arritmia_descompensada);
        setCheckbox('estenosisAorticaSevera', c.estenosis_aortica_severa);
        setCheckbox('anticoagulacion', c.anticoagulacion);
        setCheckbox('betabloqueador', c.betabloqueador);
        setCheckbox('diuretico', c.diuretico);
        setCheckbox('estatinaMialgia', c.estatina_mialgia);
        setCheckbox('restriccionLiquidos', c.restriccion_liquidos);
        setCheckbox('dolorOseoActual', c.dolor_oseo_actual);
        setCheckbox('testEsfuerzoIndicado', c.test_esfuerzo_indicado);
    } catch (error) {
        if (!String(error.message).toLowerCase().includes('no se encontr')) {
            console.error('Error al cargar contraindicaciones:', error);
        }
    }
}

async function cargarCalculos() {
    try {
        const { data } = await fetchAPI(`${API_DEPORTIVA}/obtener_calculos_deportiva?pacienteId=${PACIENTE_ID}`, 'obtener cálculos');
        pintarCalculos(data.data || {});
    } catch (error) {
        if (!String(error.message).toLowerCase().includes('no se encontr')) {
            console.error('Error al cargar cálculos:', error);
        }
    }
}

function escaparAtributo(valor) {
    return String(valor)
        .replace(/&/g, '&amp;')
        .replace(/"/g, '&quot;')
        .replace(/</g, '&lt;');
}

function renderTablaSesiones(registros) {
    const tbody = document.getElementById('tablaSesiones');
    const filas = Array.isArray(registros) ? registros : [];
    if (filas.length === 0) {
        tbody.innerHTML = '<tr><td colspan="8" class="text-muted">Sin sesiones registradas</td></tr>';
        return;
    }
    tbody.innerHTML = filas.map((fila) => `
        <tr>
            <td>${formatearFechaHora(fila.fecha_hora)}</td>
            <td>${textoOGuion(fila.nombre_actividad)}</td>
            <td>${textoOGuion(fila.tipo)}</td>
            <td>${textoOGuion(fila.duracion_min)}</td>
            <td>${textoOGuion(fila.mets_usado)}</td>
            <td>${textoOGuion(fila.kcal_sesion)}</td>
            <td>${textoOGuion(fila.borg)}</td>
            <td>
                <button type="button"
                    class="button-eliminar-fila button-eliminar-alimento"
                    title="Eliminar sesión"
                    data-fecha-hora="${escaparAtributo(fila.fecha_hora)}">
                    <i class="fas fa-trash-alt"></i>
                </button>
            </td>
        </tr>
    `).join('');
}

async function cargarSesiones() {
    try {
        const { data } = await fetchAPI(`${API_DEPORTIVA}/obtener_sesion_ejercicio?pacienteId=${PACIENTE_ID}`, 'obtener sesiones');
        renderTablaSesiones(data.data || []);
    } catch (error) {
        renderTablaSesiones([]);
        console.error('Error al cargar sesiones:', error);
    }
}

function pintarPrescripcion(p = {}) {
    document.getElementById('patologiaGuia').value = p.patologia_guia || '';
    document.getElementById('tipoAerobico').value = p.tipo_aerobico || '';
    document.getElementById('freqAerobicoSem').value = p.freq_aerobico_sem ?? '';
    document.getElementById('intAerobico').value = p.int_aerobico || '';
    document.getElementById('tiempoAerobicoMin').value = p.tiempo_aerobico_min ?? '';
    document.getElementById('tipoFuerza').value = p.tipo_fuerza || '';
    document.getElementById('freqFuerzaSem').value = p.freq_fuerza_sem ?? '';
    document.getElementById('intFuerza').value = p.int_fuerza || '';
    document.getElementById('seriesReps').value = p.series_reps || '';
    document.getElementById('flexBalanceSem').value = p.flex_balance_sem ?? '';
    document.getElementById('supervision').checked = Boolean(p.supervision);
    document.getElementById('indicacionesFitt').value = p.indicaciones || '';
    pintarSemaforo('badgeSemaforoPrescripcion', p.semaforo);
}

async function cargarPrescripcion() {
    try {
        const { data } = await fetchAPI(`${API_DEPORTIVA}/obtener_prescripcion_ejercicio?pacienteId=${PACIENTE_ID}`, 'obtener prescripción');
        pintarPrescripcion(data.data || {});
    } catch (error) {
        if (!String(error.message).toLowerCase().includes('no se encontr')) {
            console.error('Error al cargar prescripción:', error);
        }
    }
}

function renderTablaEvaluaciones(registros) {
    const tbody = document.getElementById('tablaEvaluaciones');
    const filas = Array.isArray(registros) ? registros : [];
    if (filas.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7" class="text-muted">Sin evaluaciones registradas</td></tr>';
        return;
    }
    tbody.innerHTML = filas.map((fila) => `
        <tr>
            <td>${formatearFechaHora(fila.fecha)}</td>
            <td>${textoOGuion(fila.tipo_test)}</td>
            <td>${textoOGuion(fila.vo2_ml_kg_min)}</td>
            <td>${textoOGuion(fila.mets_capacidad)}</td>
            <td>${textoOGuion(fila.rm_kg)}</td>
            <td>${textoOGuion(fila.distancia_6mwt_m)}</td>
            <td>${fila.valida === false ? 'No' : 'Sí'}</td>
        </tr>
    `).join('');
}

async function cargarEvaluaciones() {
    try {
        const { data } = await fetchAPI(`${API_DEPORTIVA}/obtener_evaluacion_capacidad_fisica?pacienteId=${PACIENTE_ID}`, 'obtener evaluaciones');
        renderTablaEvaluaciones(data.data || []);
    } catch (error) {
        renderTablaEvaluaciones([]);
        console.error('Error al cargar evaluaciones:', error);
    }
}

async function guardarPerfil() {
    const objetivo = document.getElementById('objetivo').value;
    const nivel = document.getElementById('nivel').value;
    const horasSemana = valorONull(document.getElementById('horasSemana').value);
    if (!objetivo || !nivel || !horasSemana) {
        Swal.fire({ title: 'Datos incompletos', text: 'Objetivo, nivel y horas semanales son obligatorios.', icon: 'warning' });
        return;
    }
    if (!await confirmar('Actualizar perfil', '¿Deseas guardar el perfil deportivo?')) return;
    try {
        await fetchAPI(`${API_DEPORTIVA}/guardar_perfil_deportivo`, 'guardar perfil', {
            method: 'POST',
            body: JSON.stringify({
                pacienteId: Number(PACIENTE_ID),
                objetivo,
                nivel,
                horasSemana: Number(horasSemana),
                tipoDeporte: valorONull(document.getElementById('tipoDeporte').value),
                faseEntrenamiento: valorONull(document.getElementById('faseEntrenamiento').value),
                restriccionDietetica: valorONull(document.getElementById('restriccionDietetica').value),
                notas: valorONull(document.getElementById('notasPerfil').value)
            })
        });
        mostrarExito('El perfil deportivo se guardó correctamente');
        await cargarPerfil();
        await recalcularRequerimiento();
    } catch (error) {
        mostrarError(error, 'No se pudo guardar el perfil');
    }
}

async function guardarContraindicaciones() {
    if (!await confirmar('Actualizar contraindicaciones', '¿Deseas guardar las contraindicaciones?')) return;
    try {
        await fetchAPI(`${API_DEPORTIVA}/guardar_contraindicaciones_ejercicio`, 'guardar contraindicaciones', {
            method: 'POST',
            body: JSON.stringify({
                pacienteId: Number(PACIENTE_ID),
                metastasisOsea: boolCheckbox('metastasisOsea'),
                ostomia: boolCheckbox('ostomia'),
                neutropenia: boolCheckbox('neutropenia'),
                caquexiaGrave: boolCheckbox('caquexiaGrave'),
                neuropatiaPeriferica: boolCheckbox('neuropatiaPerifericaDeportiva'),
                anginaInestable: boolCheckbox('anginaInestable'),
                icDescompensada: boolCheckbox('icDescompensada'),
                arritmiaDescompensada: boolCheckbox('arritmiaDescompensada'),
                estenosisAorticaSevera: boolCheckbox('estenosisAorticaSevera'),
                anticoagulacion: boolCheckbox('anticoagulacion'),
                betabloqueador: boolCheckbox('betabloqueador'),
                diuretico: boolCheckbox('diuretico'),
                estatinaMialgia: boolCheckbox('estatinaMialgia'),
                restriccionLiquidos: boolCheckbox('restriccionLiquidos'),
                dolorOseoActual: boolCheckbox('dolorOseoActual'),
                testEsfuerzoIndicado: boolCheckbox('testEsfuerzoIndicado')
            })
        });
        mostrarExito('Las contraindicaciones se guardaron correctamente');
    } catch (error) {
        mostrarError(error, 'No se pudieron guardar las contraindicaciones');
    }
}

async function guardarSesion() {
    const idActividadMet = document.getElementById('idActividadMet').value;
    const tipo = document.getElementById('tipoSesion').value;
    const duracionMin = document.getElementById('duracionMin').value;
    if (!idActividadMet || !tipo || !duracionMin) {
        Swal.fire({ title: 'Datos incompletos', text: 'Actividad, tipo y duración son obligatorios.', icon: 'warning' });
        return;
    }
    if (!await confirmar('Registrar sesión', '¿Deseas registrar esta sesión de ejercicio?')) return;
    try {
        await fetchAPI(`${API_DEPORTIVA}/guardar_sesion_ejercicio`, 'guardar sesión', {
            method: 'POST',
            body: JSON.stringify({
                pacienteId: Number(PACIENTE_ID),
                idActividadMet: Number(idActividadMet),
                tipo,
                duracionMin: Number(duracionMin),
                borg: parseInt(document.getElementById('borg').value, 10) || null,
                lugar: valorONull(document.getElementById('lugar').value),
                completada: boolCheckbox('completada')
            })
        });
        mostrarExito('La sesión se registró correctamente');
        document.getElementById('duracionMin').value = '';
        document.getElementById('borg').value = '';
        await Promise.all([cargarSesiones(), cargarCalculos()]);
        await recalcularRequerimiento();
    } catch (error) {
        mostrarError(error, 'No se pudo registrar la sesión');
    }
}

async function eliminarSesion(fechaHora) {
    if (!fechaHora) {
        Swal.fire({ title: 'Error', text: 'No se encontró la fecha de la sesión.', icon: 'error' });
        return;
    }

    const result = await Swal.fire({
        title: '¿Eliminar esta sesión?',
        text: 'Se quitará esta fila de las sesiones de ejercicio.',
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
            `${API_DEPORTIVA}/eliminar_sesion_ejercicio?pacienteId=${PACIENTE_ID}&fechaHora=${encodeURIComponent(fechaHora)}`,
            'eliminar sesión',
            { method: 'DELETE' }
        );
        mostrarExito('La sesión se eliminó');
        await Promise.all([cargarSesiones(), cargarCalculos()]);
        await recalcularRequerimiento();
    } catch (error) {
        mostrarError(error, 'No se pudo eliminar la sesión');
    }
}

async function sugerirFitt() {
    const patologiaGuia = document.getElementById('patologiaGuia').value;
    if (!patologiaGuia) {
        Swal.fire({ title: 'Datos incompletos', text: 'Selecciona una patología guía.', icon: 'warning' });
        return;
    }
    try {
        const { data } = await fetchAPI(
            `${API_DEPORTIVA}/sugerir_prescripcion_fitt?pacienteId=${PACIENTE_ID}&patologiaGuia=${encodeURIComponent(patologiaGuia)}`,
            'sugerir FITT'
        );
        const s = data.data || {};
        document.getElementById('tipoAerobico').value = s.tipoAerobico || '';
        document.getElementById('freqAerobicoSem').value = s.freqAerobicoSem ?? '';
        document.getElementById('intAerobico').value = s.intAerobico || '';
        document.getElementById('tiempoAerobicoMin').value = s.tiempoAerobicoMin ?? '';
        document.getElementById('tipoFuerza').value = s.tipoFuerza || '';
        document.getElementById('freqFuerzaSem').value = s.freqFuerzaSem ?? '';
        document.getElementById('intFuerza').value = s.intFuerza || '';
        document.getElementById('seriesReps').value = s.seriesReps || '';
        document.getElementById('flexBalanceSem').value = s.flexBalanceSem ?? '';
        document.getElementById('supervision').checked = Boolean(s.supervision);
        document.getElementById('indicacionesFitt').value = s.indicaciones || '';
        pintarSemaforo('badgeSemaforoPrescripcion', s.semaforo);
    } catch (error) {
        mostrarError(error, 'No se pudo obtener la sugerencia FITT');
    }
}

async function guardarPrescripcion() {
    const patologiaGuia = document.getElementById('patologiaGuia').value;
    const freqAerobicoSem = document.getElementById('freqAerobicoSem').value;
    const intAerobico = document.getElementById('intAerobico').value;
    const tiempoAerobicoMin = document.getElementById('tiempoAerobicoMin').value;
    const freqFuerzaSem = document.getElementById('freqFuerzaSem').value;
    const intFuerza = document.getElementById('intFuerza').value;
    if (!patologiaGuia || !freqAerobicoSem || !intAerobico || !tiempoAerobicoMin || !freqFuerzaSem || !intFuerza) {
        Swal.fire({ title: 'Datos incompletos', text: 'Completa los campos FITT obligatorios.', icon: 'warning' });
        return;
    }
    if (!await confirmar('Actualizar FITT', '¿Deseas guardar la prescripción de ejercicio?')) return;
    try {
        await fetchAPI(`${API_DEPORTIVA}/guardar_prescripcion_ejercicio`, 'guardar prescripción', {
            method: 'POST',
            body: JSON.stringify({
                pacienteId: Number(PACIENTE_ID),
                patologiaGuia,
                freqAerobicoSem: Number(freqAerobicoSem),
                intAerobico,
                tiempoAerobicoMin: Number(tiempoAerobicoMin),
                freqFuerzaSem: Number(freqFuerzaSem),
                intFuerza,
                tipoAerobico: valorONull(document.getElementById('tipoAerobico').value),
                tipoFuerza: valorONull(document.getElementById('tipoFuerza').value),
                seriesReps: valorONull(document.getElementById('seriesReps').value),
                flexBalanceSem: parseInt(document.getElementById('flexBalanceSem').value, 10) || null,
                supervision: boolCheckbox('supervision'),
                indicaciones: valorONull(document.getElementById('indicacionesFitt').value)
            })
        });
        mostrarExito('La prescripción FITT se guardó correctamente');
        await cargarPrescripcion();
    } catch (error) {
        mostrarError(error, 'No se pudo guardar la prescripción');
    }
}

async function guardarControlPre() {
    if (!await confirmar('Registrar check', '¿Deseas registrar el control pre-ejercicio?')) return;
    try {
        const { data } = await fetchAPI(`${API_DEPORTIVA}/guardar_control_pre_ejercicio`, 'guardar control pre', {
            method: 'POST',
            body: JSON.stringify({
                pacienteId: Number(PACIENTE_ID),
                pas: parseInt(document.getElementById('pas').value, 10) || null,
                pad: parseInt(document.getElementById('pad').value, 10) || null,
                fcReposo: parseInt(document.getElementById('fcReposo').value, 10) || null,
                glicemiaMgDl: parseInt(document.getElementById('glicemiaMgDl').value, 10) || null,
                spo2: parseInt(document.getElementById('spo2').value, 10) || null,
                hbGDl: parseFloat(document.getElementById('hbGDl').value) || null,
                temperaturaC: parseFloat(document.getElementById('temperaturaC').value) || null,
                sintomasAgudos: boolCheckbox('sintomasAgudos'),
                usaInsulina: boolCheckbox('usaInsulina')
            })
        });
        const resultado = data.data || {};
        document.getElementById('resultadoControlPre').hidden = false;
        pintarSemaforo('badgeSemaforoControl', resultado.semaforo);
        const motivo = document.getElementById('motivoControlPre');
        if (resultado.motivoBloqueo) {
            motivo.hidden = false;
            motivo.textContent = resultado.motivoBloqueo;
            motivo.classList.toggle('warning', resultado.semaforo !== 'verde');
        } else {
            motivo.hidden = true;
            motivo.textContent = '';
        }
        if (resultado.semaforo === 'rojo') {
            Swal.fire({ title: 'Sesión bloqueada', text: resultado.motivoBloqueo || 'Semáforo rojo.', icon: 'error' });
        } else {
            mostrarExito('Control pre-ejercicio registrado');
        }
    } catch (error) {
        mostrarError(error, 'No se pudo registrar el control');
    }
}

async function guardarEvaluacion() {
    const tipoTest = document.getElementById('tipoTest').value;
    if (!tipoTest) {
        Swal.fire({ title: 'Datos incompletos', text: 'El tipo de test es obligatorio.', icon: 'warning' });
        return;
    }
    if (!await confirmar('Registrar test', '¿Deseas guardar esta evaluación?')) return;
    try {
        await fetchAPI(`${API_DEPORTIVA}/guardar_evaluacion_capacidad_fisica`, 'guardar evaluación', {
            method: 'POST',
            body: JSON.stringify({
                pacienteId: Number(PACIENTE_ID),
                tipoTest,
                vo2MlKgMin: parseFloat(document.getElementById('vo2MlKgMin').value) || null,
                distancia6mwtM: parseInt(document.getElementById('distancia6mwtM').value, 10) || null,
                tiempoProtocoloMin: parseFloat(document.getElementById('tiempoProtocoloMin').value) || null,
                pesoLevantadoKg: parseFloat(document.getElementById('pesoLevantadoKg').value) || null,
                repsFallo: parseInt(document.getElementById('repsFallo').value, 10) || null,
                prensionKg: parseFloat(document.getElementById('prensionKg').value) || null
            })
        });
        mostrarExito('La evaluación se registró correctamente');
        document.getElementById('formEvaluacion').reset();
        await cargarEvaluaciones();
    } catch (error) {
        mostrarError(error, 'No se pudo registrar la evaluación');
    }
}

function aplicarVisibilidadDeportiva() {
    const caja = document.getElementById('activarNutricionDeportiva');
    const paneles = document.getElementById('panelesDeportiva');
    const calculos = document.getElementById('panelesGetDeportivo');
    if (!caja || !paneles) return;
    paneles.hidden = !caja.checked;
    if (calculos) calculos.hidden = !caja.checked;
    if (PACIENTE_ID) localStorage.setItem(`nl-deportiva-${PACIENTE_ID}`, caja.checked ? '1' : '0');
}

async function cargarSeccionDeportiva() {
    if (!PACIENTE_ID) return;
    const caja = document.getElementById('activarNutricionDeportiva');
    const preferencia = localStorage.getItem(`nl-deportiva-${PACIENTE_ID}`);
    if (caja && preferencia === '1') caja.checked = true;
    if (caja && preferencia === '0') caja.checked = false;
    const tareas = [];
    if (document.getElementById('idActividadMet')) tareas.push(cargarCatalogoMets());
    if (document.getElementById('objetivo')) tareas.push(cargarPerfil());
    if (document.getElementById('metastasisOsea')) tareas.push(cargarContraindicaciones());
    if (document.getElementById('metKcalEjSem')) tareas.push(cargarCalculos());
    if (document.getElementById('tablaSesiones')) tareas.push(cargarSesiones());
    if (document.getElementById('patologiaGuia')) tareas.push(cargarPrescripcion());
    if (document.getElementById('tablaEvaluaciones')) tareas.push(cargarEvaluaciones());
    await Promise.all(tareas);
    if (caja && preferencia !== '0' && document.getElementById('objetivo')?.value) caja.checked = true;
    aplicarVisibilidadDeportiva();
}

function al(id, evento, fn) {
    document.getElementById(id)?.addEventListener(evento, fn);
}

document.addEventListener('DOMContentLoaded', () => {
    if (!document.getElementById('formCalculos') && !document.getElementById('activarNutricionDeportiva')) return;
    cargarSeccionDeportiva();
    al('activarNutricionDeportiva', 'change', () => {
        aplicarVisibilidadDeportiva();
        pintarResumenRequerimiento();
    });
    document.getElementById('actividadFisicaSelect')?.addEventListener('change', pintarResumenRequerimiento);
    document.addEventListener('antropometria-lista', (evento) => {
        antropometriaDelDia = evento.detail;
        pintarResumenRequerimiento();
    });
    document.addEventListener('requerimiento-listo', (evento) => {
        requerimientoVigente = evento.detail;
        pintarResumenRequerimiento();
    });
    al('btnGuardarPerfilDeportivo', 'click', guardarPerfil);
    al('btnGuardarContraindicaciones', 'click', guardarContraindicaciones);
    al('btnGuardarSesion', 'click', guardarSesion);
    document.getElementById('tablaSesiones')?.addEventListener('click', (event) => {
        const btn = event.target.closest('.button-eliminar-alimento');
        if (!btn) return;
        eliminarSesion(btn.dataset.fechaHora);
    });
    al('btnSugerirFitt', 'click', sugerirFitt);
    al('btnGuardarPrescripcion', 'click', guardarPrescripcion);
    al('btnGuardarControlPre', 'click', guardarControlPre);
    al('btnGuardarEvaluacion', 'click', guardarEvaluacion);
    al('objetivo', 'change', actualizarMetasPerfilPreview);
});
})();
