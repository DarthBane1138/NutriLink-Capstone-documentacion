const PACIENTE_ID = document.getElementById('id_paciente_hidden')?.value || null;
const API = 'https://nutrilinkapi-production.up.railway.app/api_nutrilink';
const SINTOMAS = ['reflujo', 'acidez', 'hinchazon', 'vomitos', 'nauseas', 'cefalea', 'mareos', 'tinnitus', 'calambres', 'ansiedad'];
const MOTIVOS_RECHAZO = { rechazo: 'Rechazo', intolerancia: 'Intolerancia', alergia: 'Alergia' };
const ETAPAS_CAMBIO = {
    'Precontemplación': 'La persona no tiene ninguna conciencia de la necesidad de un cambio',
    'Contemplación': 'La persona tiene interés por modificar su conducta pero no siente motivación o capacidad para realizarlo',
    'Preparación': 'La persona tiene conciencia plena de la necesidad del cambio, y está planificando las condiciones para ejecutarlo',
    'Acción': 'Es la fase de ejecución, donde existen riesgos de recaídas y la persona debe tener un plan de acción para afrontarlas',
    'Mantenimiento': 'Se considera iniciada a partir de los seis meses siguientes al cambio de conducta, considerando que éste ya comienza a formar parte de su estilo de vida'
};

const notasVariasEl = document.getElementById('notas_varias');
const cambioPsicologicoEl = document.getElementById('cambio_psicologico');
const medicamentosActualesEl = document.getElementById('medicamentos_actuales');
const actividadFisicaSelectEl = document.getElementById('actividadFisicaSelect');
const inputSemanasEl = document.getElementById('inputSemanas');
const trimestreCalculadoEl = document.getElementById('trimestreCalculado');
const energiaExtraEl = document.getElementById('energiaExtra');
const historialDateSelectorEl = document.getElementById('historialDateSelector');
const btnActualizarPerfilEl = document.getElementById('btnActualizarPerfilCompleto');

async function fetchAPI(url, options = {}) {
    const response = await fetchProtegido(url, options);
    if (!response.ok) {
        const errorData = await response.json().catch(() => ({ mensaje: `Error HTTP ${response.status}` }));
        throw new Error(errorData.mensaje || errorData.error || `Error HTTP ${response.status}`);
    }
    return response.json();
}

function valorCampo(id) {
    const campo = document.getElementById(id);
    if (!campo) return '';
    return campo.value.trim();
}

function asignarCampo(id, valor) {
    const campo = document.getElementById(id);
    if (!campo) return;
    campo.value = valor === undefined || valor === null ? '' : valor;
}

function marcar(id, activo) {
    const campo = document.getElementById(id);
    if (campo) campo.checked = Boolean(activo);
}

function numeroONull(valor) {
    if (valor === undefined || valor === null || String(valor).trim() === '') return null;
    const numero = Number(valor);
    return Number.isNaN(numero) ? null : numero;
}

function normalizarEtapa(texto) {
    return String(texto || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

function mostrarDescripcionEtapa() {
    const ayuda = document.getElementById('descripcionEtapaCambio');
    if (!cambioPsicologicoEl || !ayuda) return;
    const clave = Object.keys(ETAPAS_CAMBIO).find((nombre) => normalizarEtapa(nombre) === normalizarEtapa(cambioPsicologicoEl.value));
    ayuda.textContent = clave ? ETAPAS_CAMBIO[clave] : '';
    ayuda.hidden = !clave;
    // Etapa junto al título plegable, para verla sin abrir la sección
    const resumen = document.getElementById('resumenEtapaCambio');
    if (resumen) {
        resumen.textContent = cambioPsicologicoEl.value ? `· ${cambioPsicologicoEl.value}` : '';
        resumen.hidden = !cambioPsicologicoEl.value;
    }
}

function asignarEtapa(valor) {
    if (!cambioPsicologicoEl) return;
    [...cambioPsicologicoEl.options].forEach((opcion) => {
        if (opcion.dataset.libre === '1') opcion.remove();
    });
    const texto = String(valor || '').trim();
    const clave = Object.keys(ETAPAS_CAMBIO).find((nombre) => normalizarEtapa(nombre) === normalizarEtapa(texto));
    if (clave) {
        cambioPsicologicoEl.value = clave;
    } else if (texto) {
        const extra = document.createElement('option');
        extra.value = texto;
        extra.textContent = texto;
        extra.dataset.libre = '1';
        cambioPsicologicoEl.appendChild(extra);
        cambioPsicologicoEl.value = texto;
    } else {
        cambioPsicologicoEl.value = '';
    }
    mostrarDescripcionEtapa();
}

function embarazadaMarcada() {
    const bloque = document.getElementById('bloqueEmbarazo');
    const checkbox = document.getElementById('condicionEmbarazo');
    return Boolean(bloque && !bloque.hidden && checkbox && checkbox.checked);
}

function esRecienNacido() {
    const form = document.getElementById('perfilClinicoCompletoForm');
    return form?.dataset.recienNacido === '1';
}

function esLactante() {
    const form = document.getElementById('perfilClinicoCompletoForm');
    return form?.dataset.lactante === '1';
}

function aplicarPaneles() {
    const embarazada = embarazadaMarcada();
    document.getElementById('detalleEmbarazo').hidden = !embarazada;
    const materialEmbarazo = document.getElementById('materialEmbarazo');
    if (materialEmbarazo) materialEmbarazo.hidden = !embarazada;
    const bloqueRecienNacido = document.getElementById('bloqueRecienNacido');
    if (bloqueRecienNacido) bloqueRecienNacido.hidden = !esRecienNacido();
    const bloqueLactante = document.getElementById('bloqueLactante');
    const detalleLactante = document.getElementById('detalleLactante');
    const mostrarLactante = esLactante();
    if (bloqueLactante) bloqueLactante.hidden = !mostrarLactante;
    if (detalleLactante) detalleLactante.hidden = !mostrarLactante;
    calcularDatosEmbarazo();
}

function setFormEditable(isEditable) {
    document.querySelectorAll('#perfilClinicoCompletoForm input, #perfilClinicoCompletoForm select, #perfilClinicoCompletoForm textarea').forEach((campo) => {
        // El selector de registro está dentro del formulario y debe seguir activo para volver al actual
        if (campo === historialDateSelectorEl) return;
        if (campo.closest('#panelesRenal') || campo.closest('#fechaConsultaRenalBloque')) return;
        campo.disabled = !isEditable;
    });
    btnActualizarPerfilEl.style.display = isEditable ? 'inline-block' : 'none';
    const botonRechazo = document.getElementById('btnRegistrarRechazo');
    if (botonRechazo) botonRechazo.style.display = isEditable ? 'inline-block' : 'none';
    aplicarPaneles();
}

async function loadHistorialDates() {
    try {
        const result = await fetchAPI(`${API}/paciente/obtener_fechas_historial_clinico/${PACIENTE_ID}`);
        historialDateSelectorEl.querySelectorAll('option:not([value="current"])').forEach((opt) => opt.remove());
        if (result.status === 'success' && result.data && result.data.length > 0) {
            const sortedDates = result.data.sort((a, b) => new Date(b) - new Date(a));
            sortedDates.forEach((fechaStr) => {
                const option = document.createElement('option');
                option.value = fechaStr;
                const fechaObj = new Date(fechaStr + 'T00:00:00');
                option.textContent = `Historial del ${fechaObj.toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' })}`;
                historialDateSelectorEl.appendChild(option);
            });
            return sortedDates;
        }
        return [];
    } catch (error) {
        console.error('Error al cargar fechas del historial:', error);
        return [];
    }
}

function populateFormWithData(data, isEditableContext) {
    notasVariasEl.value = data.notas_varias || '';
    asignarEtapa(data.etapa_cambio_psicologico);
    medicamentosActualesEl.value = data.medicamentos_actuales || '';
    if (actividadFisicaSelectEl) actividadFisicaSelectEl.value = data.id_actividad_fisica || '';

    document.querySelectorAll('input[name="factor_patologico"]').forEach((radio) => { radio.checked = false; });
    if (data.id_factor_patologico) {
        const factorRadio = document.getElementById(`factor${data.id_factor_patologico}`);
        if (factorRadio) factorRadio.checked = true;
    } else if (isEditableContext) {
        const primerFactor = document.querySelector('input[name="factor_patologico"]');
        if (primerFactor) primerFactor.checked = true;
    }

    marcar('condicionEmbarazo', data.condicion_embarazo === 'S');
    inputSemanasEl.value = data.condicion_embarazo === 'S' && data.semana_gestacion !== null && data.semana_gestacion !== undefined ? data.semana_gestacion : '';

    ['cirugias', 'vacunas', 'diuresis', 'digestion', 'apetito', 'formula_lactea', 'preferencias'].forEach((campo) => {
        const id = campo === 'formula_lactea' ? 'formulaLactea' : campo;
        asignarCampo(id, data[campo]);
    });
    SINTOMAS.forEach((campo) => marcar(campo, data[campo]));
    marcar('usaMamadera', data.usa_mamadera);
    const tipoAlimentacion = document.getElementById('tipoAlimentacion');
    if (tipoAlimentacion) tipoAlimentacion.value = data.tipo_alimentacion || '';
    setFormEditable(isEditableContext);
}

function resetAndPrepareNewEntryForm() {
    document.getElementById('perfilClinicoCompletoForm').reset();
    const primerFactor = document.querySelector('input[name="factor_patologico"]');
    if (primerFactor) primerFactor.checked = true;
    marcar('condicionEmbarazo', false);
    asignarEtapa('');
    if (actividadFisicaSelectEl) actividadFisicaSelectEl.value = '';
    setFormEditable(true);
}

async function cargarDatosFijos() {
    try {
        const antecedentes = await fetchAPI(`${API}/paciente/antecedentes/${PACIENTE_ID}`);
        asignarCampo('ocupacion', antecedentes.ocupacion);
        asignarCampo('horario_laboral', antecedentes.horario_laboral);
        asignarCampo('conviviente', antecedentes.conviviente);
        asignarCampo('antecedentes_morbidos', antecedentes.antecedentes_morbidos);
        asignarCampo('antecedentes_familiares', antecedentes.antecedentes_familiares);
    } catch (error) {
        console.error('Error al cargar la anamnesis social:', error);
    }
    try {
        const perfil = await fetchAPI(`${API}/pediatria/obtener_perfil_pediatrico?pacienteId=${PACIENTE_ID}`);
        const datos = perfil.data || {};
        asignarCampo('edadGestacionalSem', datos.edad_gestacional_sem);
        asignarCampo('pesoNacimientoG', datos.peso_nacimiento_g);
        asignarCampo('tallaNacimientoCm', datos.talla_nacimiento_cm);
        asignarCampo('pcNacimientoCm', datos.pc_nacimiento_cm);
        asignarCampo('tallaPadreCm', datos.talla_padre_cm);
        asignarCampo('tallaMadreCm', datos.talla_madre_cm);
        asignarCampo('tipoParto', datos.tipo_parto);
    } catch (error) {
        if (!String(error.message || '').toLowerCase().includes('no se encontró')) {
            console.error('Error al cargar el perfil del recién nacido:', error);
        }
    }
    aplicarPaneles();
}

async function loadClinicalProfileData(fecha = null, allDates = []) {
    let url = null;
    let isEditableContext = false;

    if (fecha && fecha !== 'current') {
        url = `${API}/paciente/obtener_historial_clinico/${PACIENTE_ID}/${fecha}`;
    } else {
        isEditableContext = true;
        if (allDates.length > 0) {
            url = `${API}/paciente/obtener_historial_clinico/${PACIENTE_ID}/${allDates[0]}`;
        } else {
            resetAndPrepareNewEntryForm();
            await cargarDatosFijos();
            document.dispatchEvent(new CustomEvent('historial-listo'));
            return;
        }
    }

    try {
        const result = await fetchAPI(url);
        if (result.status === 'success' && result.data) {
            populateFormWithData(result.data, isEditableContext);
        } else if (isEditableContext) {
            resetAndPrepareNewEntryForm();
        }
    } catch (error) {
        console.error('Error al cargar el perfil:', error);
        Swal.fire('Error de conexión', error.message, 'error');
        if (isEditableContext) resetAndPrepareNewEntryForm();
    }
    await cargarDatosFijos();
    setFormEditable(historialDateSelectorEl.value === 'current');
    document.dispatchEvent(new CustomEvent('historial-listo'));
}

function calcularDatosEmbarazo() {
    const semanas = parseFloat(inputSemanasEl.value) || 0;
    if (embarazadaMarcada() && semanas > 0) {
        if (semanas <= 12) {
            trimestreCalculadoEl.textContent = '1er trimestre';
            energiaExtraEl.textContent = '0 kcal';
        } else if (semanas <= 28) {
            trimestreCalculadoEl.textContent = '2do trimestre';
            energiaExtraEl.textContent = '340 kcal';
        } else {
            trimestreCalculadoEl.textContent = '3er trimestre';
            energiaExtraEl.textContent = '452 kcal';
        }
    } else {
        trimestreCalculadoEl.textContent = 'N/A';
        energiaExtraEl.textContent = '0 kcal';
    }
}

document.getElementById('btnActualizarPerfilCompleto').addEventListener('click', function (e) {
    e.preventDefault();
    Swal.fire({
        title: '¿Guardar el historial?',
        text: 'Se guardarán la anamnesis, la alimentación y los factores de esta fecha.',
        icon: 'question',
        showCancelButton: true,
        confirmButtonText: 'Sí, guardar',
        cancelButtonText: 'Cancelar'
    }).then((result) => {
        if (result.isConfirmed) actualizarPerfilClinicoCompleto();
    });
});

async function descripcionActividadActual() {
    if (actividadFisicaSelectEl && actividadFisicaSelectEl.value) {
        return actividadFisicaSelectEl.options[actividadFisicaSelectEl.selectedIndex].textContent.trim();
    }
    try {
        const actividad = await fetchAPI(`${API}/paciente/obtener_actividad_fisica/${PACIENTE_ID}`);
        return actividad && actividad.descripcion ? String(actividad.descripcion).trim() : null;
    } catch (error) {
        return null;
    }
}

async function actualizarPerfilClinicoCompleto() {
    const descripcionNaf = await descripcionActividadActual();
    const factorSeleccionado = document.querySelector('input[name="factor_patologico"]:checked');
    const condicionEmbarazo = embarazadaMarcada() ? 'S' : 'N';
    const data = {
        id_paciente: parseInt(PACIENTE_ID, 10),
        descripcion_factor: factorSeleccionado ? factorSeleccionado.nextElementSibling.textContent.split(' (')[0].trim() : null,
        descripcion_naf: descripcionNaf,
        etapa_cambio_psicologico: valorCampo('cambio_psicologico') || null,
        medicamentos_actuales: valorCampo('medicamentos_actuales') || null,
        notas_varias: valorCampo('notas_varias') || null,
        condicion_embarazo: condicionEmbarazo,
        semana_gestacion: condicionEmbarazo === 'S' ? numeroONull(inputSemanasEl.value) : null,
        cirugias: valorCampo('cirugias'),
        vacunas: valorCampo('vacunas'),
        diuresis: valorCampo('diuresis'),
        digestion: valorCampo('digestion'),
        apetito: valorCampo('apetito'),
        lactante: esLactante(),
        tipo_alimentacion: document.getElementById('tipoAlimentacion').value || null,
        usa_mamadera: document.getElementById('usaMamadera').checked,
        formula_lactea: valorCampo('formulaLactea'),
        preferencias: valorCampo('preferencias')
    };
    SINTOMAS.forEach((campo) => { data[campo] = document.getElementById(campo).checked; });

    try {
        await fetchAPI(`${API}/paciente/actualizar_info_antecedentes`, {
            method: 'PATCH',
            body: JSON.stringify({
                id_paciente: parseInt(PACIENTE_ID, 10),
                ocupacion: valorCampo('ocupacion'),
                horario_laboral: valorCampo('horario_laboral'),
                conviviente: valorCampo('conviviente'),
                antecedentes_morbidos: valorCampo('antecedentes_morbidos'),
                antecedentes_familiares: valorCampo('antecedentes_familiares')
            })
        });
        const result = await fetchAPI(`${API}/paciente/actualizar_perfil_clinico`, {
            method: 'PATCH',
            body: JSON.stringify(data)
        });
        if (result.status !== 'success') throw new Error(result.mensaje || 'Error al actualizar el perfil');
        await fetchAPI(`${API}/pediatria/guardar_perfil_pediatrico`, {
            method: 'POST',
            body: JSON.stringify({
                pacienteId: parseInt(PACIENTE_ID, 10),
                edadGestacionalSem: numeroONull(valorCampo('edadGestacionalSem')),
                pesoNacimientoG: numeroONull(valorCampo('pesoNacimientoG')),
                tallaNacimientoCm: numeroONull(valorCampo('tallaNacimientoCm')),
                pcNacimientoCm: numeroONull(valorCampo('pcNacimientoCm')),
                tallaPadreCm: numeroONull(valorCampo('tallaPadreCm')),
                tallaMadreCm: numeroONull(valorCampo('tallaMadreCm')),
                recienNacido: esRecienNacido(),
                tipoParto: valorCampo('tipoParto')
            })
        });
        Swal.fire({ title: 'Historial actualizado', text: result.mensaje || 'Datos actualizados.', icon: 'success', timer: 2000, showConfirmButton: false })
            .then(async () => {
                const updatedDates = await loadHistorialDates();
                historialDateSelectorEl.value = 'current';
                await loadClinicalProfileData('current', updatedDates);
            });
    } catch (error) {
        Swal.fire('Error', error.message || 'No se pudo guardar el historial.', 'error');
    }
}

document.getElementById('btnRegistrarRechazo').addEventListener('click', function (e) {
    e.preventDefault();
    Swal.fire({
        title: '¿Confirmar registro?',
        text: 'Se guardará el alimento rechazado.',
        icon: 'question',
        showCancelButton: true,
        confirmButtonText: 'Sí, registrar',
        cancelButtonText: 'Cancelar'
    }).then((result) => {
        if (result.isConfirmed) guardarRechazoAlimentario();
    });
});

inputSemanasEl.addEventListener('input', calcularDatosEmbarazo);
document.getElementById('condicionEmbarazo').addEventListener('change', aplicarPaneles);

historialDateSelectorEl.addEventListener('change', async function () {
    const selectedDate = this.value;
    if (selectedDate === 'current') {
        const dates = await loadHistorialDates();
        loadClinicalProfileData('current', dates);
    } else {
        loadClinicalProfileData(selectedDate);
    }
});

function textoPlano(valor) {
    return String(valor ?? '').replace(/[&<>"']/g, (caracter) => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[caracter]));
}

async function cargarRechazos() {
    const lista = document.getElementById('listaRechazos');
    if (!lista) return;
    try {
        const result = await fetchAPI(`${API}/minuta/obtener_alimentos_rechazados?pacienteId=${PACIENTE_ID}`);
        const rechazos = result.data || [];
        if (rechazos.length === 0) {
            lista.innerHTML = '<li class="text-muted">No hay alimentos rechazados.</li>';
            return;
        }
        lista.innerHTML = rechazos.map((item) => {
            const motivo = MOTIVOS_RECHAZO[item.motivo_rechazo] || item.motivo_rechazo;
            return `<li><span>${textoPlano(item.nombre_alimento)}</span><span class="motivo-rechazo">${textoPlano(motivo)}</span></li>`;
        }).join('');
    } catch (error) {
        lista.innerHTML = '<li class="text-muted">No se pudieron cargar los alimentos rechazados.</li>';
    }
}

document.addEventListener('DOMContentLoaded', async () => {
    cambioPsicologicoEl?.addEventListener('change', mostrarDescripcionEtapa);
    const loadedDates = await loadHistorialDates();
    await Promise.all([
        loadClinicalProfileData('current', loadedDates),
        cargarRechazos()
    ]);
});

async function guardarRechazoAlimentario() {
    const alimentoSelect = document.getElementById('rechazo-alimenticio');
    const alimentoId = alimentoSelect.value;
    const motivoRechazo = document.getElementById('motivo_rechazo').value.trim();
    const csrfTokenRechazo = document.querySelector('#perfilClinicoCompletoForm [name=csrfmiddlewaretoken]').value;
    if (!alimentoId) {
        Swal.fire('Error', 'Debes seleccionar un alimento.', 'error');
        return;
    }
    try {
        const result = await fetchAPI(`${API}/minuta/guardar_alimento_rechazo`, {
            method: 'POST',
            headers: { 'X-CSRFToken': csrfTokenRechazo },
            body: JSON.stringify({
                pacienteId: PACIENTE_ID,
                alimentoId: alimentoId,
                motivoRechazo: motivoRechazo || 'rechazo'
            })
        });
        if (result.status === 'success') {
            Swal.fire({ title: 'Registrado', text: result.mensaje || 'El alimento rechazado se guardó.', icon: 'success', timer: 2000, showConfirmButton: false })
                .then(() => {
                    alimentoSelect.value = '';
                    document.getElementById('motivo_rechazo').value = 'rechazo';
                    cargarRechazos();
                });
        } else {
            Swal.fire('Error', result.mensaje || 'Error al guardar el alimento rechazado', 'error');
        }
    } catch (error) {
        Swal.fire('Error de conexión', error.message, 'error');
    }
}
