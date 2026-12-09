const API = 'https://nutrilinkapi-production.up.railway.app/api_nutrilink';

function parseNumericOrNull(id) {
    const el = document.getElementById(id);
    if (!el) return null;
    const value = el.value;
    if (value === null || value.trim() === '') return null;
    const num = parseFloat(value);
    return isNaN(num) ? null : num;
}

function marcarInvalido(id, invalido) {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.toggle('is-invalid', invalido);
}

function fechaHoySantiago() {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Santiago' }).format(new Date());
}

function validarAntropometria() {
    const peso = parseNumericOrNull('id_peso');
    const talla = parseNumericOrNull('id_talla');
    const opcionales = ['id_cintura', 'id_braquial', 'perimetroCarpoCm', 'id_tricipital', 'id_subescapular', 'id_suprailiaco', 'id_bicipital'];
    let valido = true;

    marcarInvalido('id_peso', peso === null || peso <= 0);
    marcarInvalido('id_talla', talla === null || talla <= 0);
    if (peso === null || talla === null || peso <= 0 || talla <= 0) valido = false;

    opcionales.forEach((id) => {
        const valor = parseNumericOrNull(id);
        const invalido = valor !== null && valor <= 0;
        marcarInvalido(id, invalido);
        if (invalido) valido = false;
    });

    if (!valido) {
        Swal.fire('Datos incompletos', 'Peso y talla son obligatorios y deben ser mayores que cero. Las demás medidas, si se completan, también.', 'warning');
    }
    return valido;
}

const MACROS = [
    { modo: 'modoCarbohidratos', valor: 'id_porc_carbohidratos', unidad: 'unidadCarbohidratos' },
    { modo: 'modoProteinas', valor: 'id_porc_proteinas', unidad: 'unidadProteinas' },
    { modo: 'modoLipidos', valor: 'id_porc_lipidos', unidad: 'unidadLipidos' }
];

function modoMacro(id) {
    return document.getElementById(id)?.value || 'porcentaje';
}

function aplicarUnidadMacro(item) {
    const entrada = document.getElementById(item.valor);
    const unidad = document.getElementById(item.unidad);
    const porcentaje = modoMacro(item.modo) === 'porcentaje';
    if (unidad) unidad.textContent = porcentaje ? '%' : 'g/kg';
    if (!entrada) return;
    if (porcentaje) entrada.max = '100';
    else entrada.removeAttribute('max');
    entrada.placeholder = porcentaje ? 'Ej: 20' : 'Ej: 1.2';
}

function validarPorcentajes() {
    const filas = MACROS.map((item) => ({
        id: item.valor,
        modo: modoMacro(item.modo),
        valor: parseNumericOrNull(item.valor)
    }));
    const faltan = filas.some((fila) => fila.valor === null);
    const negativos = filas.some((fila) => fila.valor !== null && fila.valor < 0);
    const porcentajeAlto = filas.some((fila) => fila.modo === 'porcentaje' && fila.valor !== null && fila.valor > 100);
    const todosPorcentaje = filas.every((fila) => fila.modo === 'porcentaje');
    const suma = filas.reduce((total, fila) => total + (fila.valor || 0), 0);
    const sumaIncorrecta = todosPorcentaje && !faltan && (suma < 99.9 || suma > 100.1);

    filas.forEach((fila) => {
        const invalido = fila.valor === null || fila.valor < 0
            || (fila.modo === 'porcentaje' && fila.valor > 100)
            || sumaIncorrecta;
        marcarInvalido(fila.id, invalido);
    });

    if (faltan || negativos || porcentajeAlto) {
        Swal.fire('Datos incompletos', 'Completa los tres macronutrientes. Un porcentaje va de 0 a 100 y los g/kg no pueden ser negativos.', 'warning');
        return false;
    }
    if (sumaIncorrecta) {
        Swal.fire('Porcentajes incorrectos', `La suma de los porcentajes de macronutrientes debe ser 100%. Actualmente es: ${suma.toFixed(1)}%`, 'warning');
        return false;
    }
    return true;
}

async function verificarDatosPrevios(pacienteId) {
    const actividad = await fetchProtegido(`${API}/paciente/obtener_actividad_fisica/${pacienteId}`);
    if (!actividad.ok) {
        const errorData = await actividad.json().catch(() => ({}));
        Swal.fire('Atención', errorData.mensaje || 'Error al verificar la actividad física.', 'warning');
        return false;
    }
    const actividadData = await actividad.json();
    if (actividadData.id_actividad_fisica === null || actividadData.valor_naf === null) {
        Swal.fire('Falta información', 'Seleccione la actividad física en esta sección.', 'warning');
        return false;
    }

    const factor = await fetchProtegido(`${API}/paciente/obtener_factor_patologico/${pacienteId}`);
    if (!factor.ok) {
        const errorData = await factor.json().catch(() => ({}));
        Swal.fire('Atención', errorData.mensaje || 'Error al verificar el factor patológico.', 'warning');
        return false;
    }
    const factorData = await factor.json();
    if (factorData.descripcion === null || factorData.valor_factor === null) {
        Swal.fire('Falta información', 'Recuerda agregar el factor patológico en la sección de historial clínico.', 'warning');
        return false;
    }
    return true;
}

async function mostrarRespuesta(response, mensajeExito, recargar) {
    const data = await response.json().catch(() => ({}));
    if (response.ok && data.status === 'success') {
        await Swal.fire({
            title: 'Guardado',
            text: data.mensaje || mensajeExito,
            icon: 'success',
            timer: 2500,
            showConfirmButton: false
        });
        if (recargar) window.location.reload();
        return true;
    }
    Swal.fire('Error', data.mensaje || 'No se pudieron guardar los datos.', 'error');
    return false;
}

async function guardarAntropometria() {
    const form = document.getElementById('form-antropometrico');
    const pacienteId = form ? form.dataset.pacienteId : null;
    if (!pacienteId) {
        Swal.fire('Error', 'No se encontró el ID del paciente.', 'error');
        return;
    }
    if (!validarAntropometria()) return;

    let braquial = parseNumericOrNull('id_braquial');
    if (braquial !== null) braquial *= 10;

    Swal.fire({ title: 'Guardando datos...', allowOutsideClick: false, didOpen: () => Swal.showLoading() });
    try {
        const response = await fetchProtegido(`${API}/antropometria/guardar_calculo_antropometria`, {
            method: 'POST',
            body: JSON.stringify({
                pacienteId: pacienteId,
                fecha: fechaHoySantiago(),
                pesoKg: parseNumericOrNull('id_peso'),
                tallaCm: parseNumericOrNull('id_talla'),
                circCinturaCm: parseNumericOrNull('id_cintura'),
                perimBraquialMm: braquial,
                pliegueTricipitalMm: parseNumericOrNull('id_tricipital'),
                pliegueBicipitalMm: parseNumericOrNull('id_bicipital'),
                pliegueSuprailiacoMm: parseNumericOrNull('id_suprailiaco'),
                pliegueSubescapularMm: parseNumericOrNull('id_subescapular'),
                perimetroCarpoCm: parseNumericOrNull('perimetroCarpoCm')
            })
        });
        const data = await response.json().catch(() => ({}));
        if (!(response.ok && data.status === 'success')) {
            Swal.fire('Error', data.mensaje || 'No se pudieron guardar los datos.', 'error');
            return;
        }
        if (document.getElementById('panelAntropometria') && window.Pediatria) {
            try {
                await window.Pediatria.aplicarCurvas(pacienteId, fechaHoySantiago());
            } catch (error) {
                Swal.fire('Datos guardados', `La antropometría se guardó, pero no se calcularon las curvas. ${error.message}`, 'warning');
                return;
            }
        }
        await Swal.fire({
            title: 'Guardado',
            text: data.mensaje || 'Datos antropométricos guardados.',
            icon: 'success',
            timer: 2500,
            showConfirmButton: false
        });
        window.location.reload();
    } catch (error) {
        Swal.fire('Error de comunicación', error.message, 'error');
    }
}

const CARRASCO = {
    normal: { M: 23.6, F: 20.7 },
    sobrepeso: { M: 20, F: 19.7 },
    obesidad_12: { M: 19, F: 18.3 },
    obesidad_3: { M: 17, F: 16.2 }
};

const GES = {
    normal: { ligera: 30, moderada: 35, intensa: 40 },
    sobrepeso: { ligera: 28, moderada: 32, intensa: 37 },
    obesidad_12: { ligera: 20, moderada: 30, intensa: 35 },
    obesidad_3: { ligera: 20, moderada: 30, intensa: 35 },
    desnutricion: { ligera: 35, moderada: 40, intensa: 45 }
};

const AVISO_FACTORES = 'Al requerimiento base se le suman la actividad física, el factor patológico y, si corresponde, las calorías extra por embarazo.';
const AVISO_GES = 'Esta fórmula ya incluye la actividad física y no suma el factor patológico. Si corresponde, sí se suman las calorías extra por embarazo.';

let formulaLista = false;
let formulaVersion = 0;

function sexoPaciente() {
    const form = document.getElementById('form-macronutrientes');
    return form && form.dataset.sexo === 'Masculino' ? 'M' : 'F';
}

function edadEnFecha(nacimiento, fecha) {
    if (!nacimiento || !fecha) return null;
    const nace = new Date(`${nacimiento}T12:00:00`);
    const consulta = new Date(`${fecha}T12:00:00`);
    if (Number.isNaN(nace.getTime()) || Number.isNaN(consulta.getTime())) return null;
    let edad = consulta.getFullYear() - nace.getFullYear();
    const cumple = new Date(consulta.getFullYear(), nace.getMonth(), nace.getDate());
    if (consulta < cumple) edad -= 1;
    return edad;
}

function nivelActividad(id) {
    const valor = Number(id);
    if (valor === 3 || valor === 4) return 'ligera';
    if (valor === 5) return 'moderada';
    if (valor === 6) return 'intensa';
    return null;
}

function textoNivel(nivel) {
    if (nivel === 'ligera') return 'actividad ligera';
    if (nivel === 'moderada') return 'actividad moderada';
    if (nivel === 'intensa') return 'actividad intensa';
    return '';
}

function grupoImc(diagnostico) {
    if (!diagnostico) return null;
    const id = Number(diagnostico.id_diagnostico);
    const texto = (diagnostico.descripcion || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
    if (id === 14 || texto === 'normal' || texto === 'normopeso') return 'normal';
    if (id === 15 || texto.includes('sobrepeso')) return 'sobrepeso';
    if (id === 18 || /obesidad\s*(3|iii)/.test(texto) || texto.includes('morbida')) return 'obesidad_3';
    if ([16, 17, 23].includes(id) || texto.includes('obesidad')) return 'obesidad_12';
    if ([11, 12, 13].includes(id) || texto.includes('desnutricion')) return 'desnutricion';
    return null;
}

function detallePaciente(extra) {
    const form = document.getElementById('form-macronutrientes');
    const sexo = sexoPaciente() === 'M' ? 'Hombre' : 'Mujer';
    const edad = edadEnFecha(form ? form.dataset.nacimiento : '', fechaHoySantiago());
    const partes = [`${sexo}`, edad === null ? '' : `${edad} años`, extra || ''].filter(Boolean);
    return partes.join(' · ');
}

function pintarFormula(plantilla, coeficientes, detalle, aviso) {
    const contenedor = document.getElementById('formulaEditable');
    if (!contenedor) return;
    contenedor.replaceChildren();
    formulaLista = false;

    if (detalle) {
        const lineaDetalle = document.createElement('p');
        lineaDetalle.className = 'formula-detalle';
        lineaDetalle.textContent = detalle;
        contenedor.append(lineaDetalle);
    }
    if (!plantilla) {
        const avisoNodo = document.createElement('p');
        avisoNodo.className = 'formula-aviso';
        avisoNodo.textContent = aviso || 'No se puede mostrar la fórmula.';
        contenedor.append(avisoNodo);
        return;
    }

    const linea = document.createElement('div');
    linea.className = 'formula-linea';
    linea.style.display = 'flex';
    linea.style.flexFlow = 'row wrap';
    linea.style.alignItems = 'center';
    linea.style.gap = '6px';
    linea.style.padding = '12px 14px';
    linea.style.background = '#f8f9fa';
    linea.style.border = '1px solid #e4e7eb';
    linea.style.borderRadius = '8px';
    plantilla.split(/\{(\d+)\}/).forEach((parte, indice) => {
        if (indice % 2 === 0) {
            linea.append(document.createTextNode(parte));
            return;
        }
        const input = document.createElement('input');
        input.type = 'number';
        input.step = 'any';
        input.className = 'form-control form-control-sm coef-formula';
        input.value = coeficientes[Number(parte)];
        input.style.width = '92px';
        input.style.maxWidth = '92px';
        input.style.flex = '0 0 92px';
        input.style.textAlign = 'center';
        input.setAttribute('aria-label', 'Coeficiente de la fórmula');
        linea.append(input);
    });
    contenedor.append(linea);
    formulaLista = true;

    if (aviso) {
        const avisoNodo = document.createElement('p');
        avisoNodo.className = 'formula-aviso mt-2';
        avisoNodo.textContent = aviso;
        contenedor.append(avisoNodo);
    }
}

function fechasAntropometria() {
    const fechas = [fechaHoySantiago()];
    document.querySelectorAll('#tabla_body tr').forEach((fila) => {
        const celda = fila.querySelector('td');
        const fecha = celda ? celda.textContent.trim() : '';
        if (/^\d{4}-\d{2}-\d{2}$/.test(fecha) && !fechas.includes(fecha)) fechas.push(fecha);
    });
    return fechas;
}

function medidasDisponibles() {
    const pesoIngresado = parseNumericOrNull('id_peso');
    const tallaIngresada = parseNumericOrNull('id_talla');
    if (pesoIngresado > 0 && tallaIngresada > 0) return { peso: pesoIngresado, talla: tallaIngresada };
    const filas = document.querySelectorAll('#tabla_body tr');
    for (const fila of filas) {
        const celdas = fila.querySelectorAll('td');
        if (celdas.length < 3) continue;
        const peso = parseFloat(celdas[1].textContent.trim().replace(',', '.'));
        const talla = parseFloat(celdas[2].textContent.trim().replace(',', '.'));
        if (peso > 0 && talla > 0) return { peso, talla };
    }
    return { peso: null, talla: null };
}

function grupoDesdeImc(imc, edad) {
    if (!Number.isFinite(imc) || imc <= 0) return null;
    if (edad !== null && edad > 65) {
        if (imc <= 23) return 'desnutricion';
        if (imc < 28) return 'normal';
        if (imc < 32) return 'sobrepeso';
        return 'obesidad_12';
    }
    if (imc < 16) return 'desnutricion';
    if (imc < 17) return 'desnutricion';
    if (imc < 18.5) return 'desnutricion';
    if (imc < 25) return 'normal';
    if (imc < 30) return 'sobrepeso';
    if (imc < 40) return 'obesidad_12';
    return 'obesidad_3';
}

function etiquetaGrupo(grupo) {
    if (grupo === 'normal') return 'Normal';
    if (grupo === 'sobrepeso') return 'Sobrepeso';
    if (grupo === 'obesidad_12') return 'Obesidad';
    if (grupo === 'obesidad_3') return 'Obesidad 3';
    if (grupo === 'desnutricion') return 'Desnutrición';
    return '';
}

function diagnosticoEnLista(lista) {
    if (!Array.isArray(lista)) return null;
    const item = lista.find((diagnostico) => {
        const id = Number(diagnostico.id_diagnostico);
        return (id >= 11 && id <= 18) || id === 22 || id === 23;
    });
    if (!item || !grupoImc(item)) return null;
    return { descripcion: item.descripcion, grupo: grupoImc(item) };
}

async function diagnosticoImc(pacienteId) {
    for (const fecha of fechasAntropometria()) {
        try {
            const response = await fetchProtegido(`${API}/antropometria/obtener_diagnosticos_antropometricos?pacienteId=${pacienteId}&fecha=${fecha}`);
            const data = await response.json().catch(() => ({}));
            if (response.ok && data.status === 'success') {
                const encontrado = diagnosticoEnLista(data.data && data.data.diagnosticos);
                if (encontrado) return encontrado;
            }
        } catch (error) {
            /* La fecha siguiente, o el IMC calculado, siguen disponibles. */
        }
        try {
            const response = await fetch(`${API}/antropometria/obtener_calculos_y_diagnosticos_antropometria?pacienteId=${pacienteId}&fecha=${fecha}`);
            const data = await response.json().catch(() => ({}));
            const descripcion = data.data && data.data.imc ? data.data.imc.diagnostico : null;
            if (descripcion) {
                const item = { descripcion };
                const grupo = grupoImc(item);
                if (grupo) return { descripcion, grupo };
            }
        } catch (error) {
            /* Se intenta la fecha siguiente. */
        }
    }

    const form = document.getElementById('form-macronutrientes');
    const edad = edadEnFecha(form ? form.dataset.nacimiento : '', fechaHoySantiago());
    const { peso, talla } = medidasDisponibles();
    if (!(peso > 0) || !(talla > 0)) return null;
    const imc = peso / ((talla / 100) ** 2);
    const grupo = grupoDesdeImc(imc, edad);
    if (!grupo) return null;
    return { descripcion: etiquetaGrupo(grupo), grupo };
}

function coeficientesFao(sexo, edad) {
    if (edad === null || edad < 18) return null;
    if (sexo === 'M') {
        if (edad <= 30) return [15.3, 679];
        if (edad <= 60) return [11.6, 879];
        return [13.5, 487];
    }
    if (edad <= 30) return [14.7, 496];
    if (edad <= 60) return [8.7, 829];
    return [10.5, 596];
}

async function actualizarFormula() {
    const selector = document.getElementById('formulaKcal');
    const formAntro = document.getElementById('form-antropometrico');
    const form = document.getElementById('form-macronutrientes');
    if (!selector || !form) return;

    const version = ++formulaVersion;
    const formula = selector.value;
    const sexo = sexoPaciente();
    const edad = edadEnFecha(form.dataset.nacimiento, fechaHoySantiago());
    formulaLista = false;

    if (formula === 'mifflin') {
        const coeficientes = sexo === 'M' ? [10, 6.25, 5, 5] : [10, 6.25, 5, 161];
        const plantilla = sexo === 'M'
            ? '({0} × peso) + ({1} × talla) − ({2} × edad) + {3}'
            : '({0} × peso) + ({1} × talla) − ({2} × edad) − {3}';
        pintarFormula(plantilla, coeficientes, detallePaciente(), AVISO_FACTORES);
        return;
    }
    if (formula === 'harris') {
        const coeficientes = sexo === 'M' ? [66.47, 13.75, 5, 6.76] : [655.1, 9.6, 1.8, 4.7];
        pintarFormula('{0} + ({1} × peso) + ({2} × talla) − ({3} × edad)', coeficientes, detallePaciente(), AVISO_FACTORES);
        return;
    }
    if (formula === 'fao') {
        const coeficientes = coeficientesFao(sexo, edad);
        if (!coeficientes) {
            pintarFormula(null, [], detallePaciente(), 'La fórmula FAO/OMS de este cálculo aplica desde los 18 años.');
            return;
        }
        pintarFormula('({0} × peso) + {1}', coeficientes, detallePaciente(), AVISO_FACTORES);
        return;
    }

    const pacienteId = formAntro ? formAntro.dataset.pacienteId : null;
    const diagnostico = await diagnosticoImc(pacienteId);
    if (version !== formulaVersion) return;
    const grupo = diagnostico ? diagnostico.grupo : null;
    const nombreDiagnostico = diagnostico ? diagnostico.descripcion : '';

    if (formula === 'carrasco') {
        const coeficientesGrupo = grupo ? CARRASCO[grupo] : null;
        const coeficiente = coeficientesGrupo ? coeficientesGrupo[sexo] : '';
        const aviso = coeficiente === ''
            ? 'Carrasco no tiene coeficiente para este diagnóstico de IMC. Puedes escribir el valor.'
            : AVISO_FACTORES;
        pintarFormula('{0} × peso', [coeficiente], detallePaciente(nombreDiagnostico), aviso);
        return;
    }

    const selectActividad = document.getElementById('actividadFisicaSelect');
    let idActividad = selectActividad && selectActividad.value ? selectActividad.value : null;
    if (!idActividad) {
        try {
            const response = await fetchProtegido(`${API}/paciente/obtener_actividad_fisica/${pacienteId}`);
            if (response.ok) {
                const actividad = await response.json();
                idActividad = actividad && actividad.id_actividad_fisica;
            }
        } catch (error) {
            idActividad = null;
        }
    }
    const nivel = nivelActividad(idActividad);
    const coeficientesGrupo = grupo ? GES[grupo] : null;
    const coeficiente = nivel && coeficientesGrupo ? coeficientesGrupo[nivel] : '';
    const detalle = [nombreDiagnostico, textoNivel(nivel)].filter(Boolean).join(' · ');
    const aviso = coeficiente === ''
        ? 'La Norma GES 2006 necesita el diagnóstico de IMC y una actividad ligera, moderada o intensa. Puedes escribir el coeficiente.'
        : AVISO_GES;
    pintarFormula('{0} × peso', [coeficiente], detallePaciente(detalle), aviso);
}

function leerCoeficientes() {
    const inputs = document.querySelectorAll('#formulaEditable .coef-formula');
    if (!inputs.length) return null;
    const valores = [];
    for (const input of inputs) {
        const numero = parseFloat(input.value);
        if (!Number.isFinite(numero)) return null;
        valores.push(numero);
    }
    return valores;
}

async function guardarPorcentajes() {
    const form = document.getElementById('form-antropometrico');
    const pacienteId = form ? form.dataset.pacienteId : null;
    if (!pacienteId) {
        Swal.fire('Error', 'No se encontró el ID del paciente.', 'error');
        return;
    }
    if (!validarPorcentajes()) return;
    const coeficientes = leerCoeficientes();
    if (!formulaLista || !coeficientes) {
        Swal.fire('Fórmula incompleta', 'Elige una fórmula disponible y completa sus valores numéricos.', 'warning');
        return;
    }

    try {
        if (!await verificarDatosPrevios(pacienteId)) return;
    } catch (error) {
        Swal.fire('Error de conexión', `No se pudieron verificar los datos previos del paciente: ${error.message}.`, 'error');
        return;
    }

    Swal.fire({ title: 'Calculando requerimientos...', allowOutsideClick: false, didOpen: () => Swal.showLoading() });
    try {
        const response = await fetchProtegido(`${API}/requerimientos/guardar_requerimientos`, {
            method: 'POST',
            body: JSON.stringify({
                pacienteId: pacienteId,
                porcCarbohidratos: parseNumericOrNull('id_porc_carbohidratos'),
                porcProteinas: parseNumericOrNull('id_porc_proteinas'),
                porcLipidos: parseNumericOrNull('id_porc_lipidos'),
                modoCarbohidratos: modoMacro('modoCarbohidratos'),
                modoProteinas: modoMacro('modoProteinas'),
                modoLipidos: modoMacro('modoLipidos'),
                sumarEjercicio: Boolean(document.getElementById('activarNutricionDeportiva')?.checked),
                hidratacionMlDia: parseNumericOrNull('hidratacionMlDia'),
                usaInsulina: Boolean(document.getElementById('usaInsulina')?.checked),
                formula: document.getElementById('formulaKcal').value,
                coeficientes: coeficientes,
                perimetroCarpoCm: parseNumericOrNull('perimetroCarpoCm')
            })
        });
        const guardado = await mostrarRespuesta(response, 'Porcentajes guardados y requerimientos calculados.', false);
        if (guardado) await cargarRequerimientos();
    } catch (error) {
        Swal.fire('Error de comunicación', error.message, 'error');
    }
}

async function calcularRequerimientosGuardados() {
    const botonMacros = document.getElementById('btnGuardarMacros');
    if (!botonMacros || botonMacros.dataset.calculando === '1') return;
    botonMacros.dataset.calculando = '1';
    try {
        await guardarPorcentajes();
    } finally {
        delete botonMacros.dataset.calculando;
    }
}

const REQUERIMIENTOS = [
    ['Energía', 'requerimiento_calorico', 'kcal'],
    ['Proteínas', 'requerimiento_proteinas', 'g'],
    ['Carbohidratos', 'requerimiento_carbohidratos', 'g'],
    ['Lípidos', 'requerimiento_lipidos', 'g'],
    ['Omega 3', 'requerimiento_n3', 'g'],
    ['Vitamina A', 'requerimiento_vita', 'mcg'],
    ['Vitamina B12', 'requerimiento_b12', 'mcg'],
    ['Calcio', 'requerimiento_calcio', 'mg'],
    ['Hierro', 'requerimiento_hierro', 'mg'],
    ['Selenio', 'requerimiento_selenio', 'mcg'],
    ['Zinc', 'requerimiento_zinc', 'mg'],
    ['Potasio', 'requerimiento_potasio', 'mg'],
    ['Sodio', 'requerimiento_sodio', 'mg']
];

function energiaDeLosGramos(registro) {
    const proteinas = Number(registro.requerimiento_proteinas);
    const carbohidratos = Number(registro.requerimiento_carbohidratos);
    const lipidos = Number(registro.requerimiento_lipidos);
    const formula = Number(registro.requerimiento_calorico);
    if (![proteinas, carbohidratos, lipidos, formula].every(Number.isFinite) || formula <= 0) return formula;
    const suma = Math.round((proteinas * 4) + (carbohidratos * 4) + (lipidos * 9));
    const diferencia = Math.abs(suma - formula);
    if (diferencia >= 2 && diferencia <= formula * 0.01) return suma;
    return formula;
}

function mostrarPorcentajesEquivalentes(registro) {
    const energia = energiaDeLosGramos(registro);
    if (!Number.isFinite(energia) || energia <= 0) return;
    const pares = [
        ['modoCarbohidratos', registro.requerimiento_carbohidratos, 4],
        ['modoProteinas', registro.requerimiento_proteinas, 4],
        ['modoLipidos', registro.requerimiento_lipidos, 9]
    ];
    pares.forEach(([modoId, gramos, kcalPorGramo]) => {
        const item = MACROS.find((macro) => macro.modo === modoId);
        const modo = document.getElementById(modoId);
        const entrada = item ? document.getElementById(item.valor) : null;
        if (!item || !modo || !entrada || gramos === null || gramos === undefined || gramos === '') return;
        modo.value = 'porcentaje';
        aplicarUnidadMacro(item);
        const porcentaje = (Number(gramos) * kcalPorGramo / energia) * 100;
        entrada.value = Number.isFinite(porcentaje) ? porcentaje.toFixed(1) : '';
    });
}

function textoCantidad(valor, unidad) {
    if (valor === null || valor === undefined || valor === '') return '—';
    const numero = Number(valor);
    if (Number.isNaN(numero)) return '—';
    return `${numero.toLocaleString('es-CL', { maximumFractionDigits: 1 })} ${unidad}`;
}

function filaRequerimiento(nombre, cantidad) {
    const fila = document.createElement('tr');
    const celdaNombre = document.createElement('td');
    const celdaCantidad = document.createElement('td');
    celdaNombre.textContent = nombre;
    celdaCantidad.textContent = cantidad;
    fila.append(celdaNombre, celdaCantidad);
    return fila;
}

function mensajeTabla(texto, columnas = 2) {
    const fila = document.createElement('tr');
    const celda = document.createElement('td');
    celda.colSpan = columnas;
    celda.className = 'text-center text-muted';
    celda.textContent = texto;
    fila.append(celda);
    return fila;
}

const COLUMNAS_ANTROPOMETRIA = 12;

function textoMedida(valor) {
    if (valor === null || valor === undefined || valor === '') return '—';
    const numero = Number(valor);
    if (Number.isNaN(numero)) return '—';
    return numero.toLocaleString('es-CL', { maximumFractionDigits: 2 });
}

function textoPosicionTalla(valor) {
    if (valor === 'decubito') return 'Decúbito';
    if (valor === 'bipedo') return 'Bípedo';
    return valor || '—';
}

function textoFecha(valor) {
    if (!valor) return '—';
    return String(valor).split('T')[0];
}

function filaAntropometria(registro) {
    const fila = document.createElement('tr');
    [
        textoFecha(registro.fecha),
        textoMedida(registro.peso_kg),
        textoMedida(registro.talla_cm),
        textoMedida(registro.circunferencia_cintura_cm),
        textoMedida(registro.perimetro_braquial_mm),
        textoMedida(registro.perimetro_carpo_cm),
        textoMedida(registro.pliegue_tricipital_mm),
        textoMedida(registro.pliegue_bicipital_mm),
        textoMedida(registro.pliegue_suprailiaco_mm),
        textoMedida(registro.pliegue_subescapular_mm),
        textoMedida(registro.perimetro_cefalico_cm),
        textoPosicionTalla(registro.posicion_talla)
    ].forEach((texto) => {
        const celda = document.createElement('td');
        celda.textContent = texto;
        fila.append(celda);
    });
    return fila;
}

async function cargarAntropometria() {
    const form = document.getElementById('form-antropometrico');
    const pacienteId = form ? form.dataset.pacienteId : null;
    const tabla = document.getElementById('tablaAntropometria');
    if (!tabla || !pacienteId) return;

    tabla.replaceChildren(mensajeTabla('Cargando registros...', COLUMNAS_ANTROPOMETRIA));
    try {
        const response = await fetchProtegido(`${API}/antropometria/obtener_antropometria?pacienteId=${pacienteId}`);
        const data = await response.json().catch(() => ({}));
        const registros = data.data && Array.isArray(data.data.registros) ? data.data.registros : null;
        if (!response.ok || data.status !== 'success' || !registros) {
            tabla.replaceChildren(mensajeTabla('No se pudieron cargar los registros antropométricos.', COLUMNAS_ANTROPOMETRIA));
            return;
        }
        if (registros.length === 0) {
            tabla.replaceChildren(mensajeTabla('No hay registros antropométricos.', COLUMNAS_ANTROPOMETRIA));
            document.dispatchEvent(new CustomEvent('antropometria-lista', { detail: null }));
            return;
        }
        tabla.replaceChildren(...registros.map(filaAntropometria));
        const delDia = registros.find((registro) => String(registro.fecha).slice(0, 10) === fechaHoySantiago()) || null;
        document.dispatchEvent(new CustomEvent('antropometria-lista', { detail: delDia }));
    } catch (error) {
        tabla.replaceChildren(mensajeTabla('No se pudieron cargar los registros antropométricos.', COLUMNAS_ANTROPOMETRIA));
    }
}

async function cargarRequerimientos() {
    const form = document.getElementById('form-antropometrico');
    const pacienteId = form ? form.dataset.pacienteId : null;
    const tabla = document.getElementById('tablaRequerimientos');
    const fecha = document.getElementById('fechaRequerimientos');
    if (!tabla || !pacienteId) return;

    tabla.replaceChildren(mensajeTabla('Cargando requerimientos...'));
    if (fecha) fecha.textContent = '';

    try {
        const response = await fetchProtegido(`${API}/requerimientos/obtener_requerimientos?pacienteId=${pacienteId}&t=${Date.now()}`, { cache: 'no-store' });
        const data = await response.json().catch(() => ({}));
        if (response.status === 404 || data.status === 'not_found') {
            tabla.replaceChildren(mensajeTabla('No hay requerimientos guardados.'));
            return;
        }
        if (!response.ok || data.status !== 'success' || !data.data) {
            tabla.replaceChildren(mensajeTabla('No se pudieron cargar los requerimientos.'));
            return;
        }
        const registro = { ...data.data, requerimiento_calorico: energiaDeLosGramos(data.data) };
        if (fecha && registro.fecha) fecha.textContent = `Registro del ${registro.fecha}`;
        tabla.replaceChildren(...REQUERIMIENTOS.map(([nombre, campo, unidad]) => (
            filaRequerimiento(nombre, textoCantidad(registro[campo], unidad))
        )));
        mostrarPorcentajesEquivalentes(registro);
        document.dispatchEvent(new CustomEvent('requerimiento-listo', { detail: registro }));
    } catch (error) {
        tabla.replaceChildren(mensajeTabla('No se pudieron cargar los requerimientos.'));
    }
}

function actividadObligatoriaEnMetricas() {
    return document.getElementById('bloqueActividadFisica')?.dataset.actividadObligatoria !== '0';
}

async function guardarActividadSeleccionada() {
    const select = document.getElementById('actividadFisicaSelect');
    const form = document.getElementById('form-antropometrico');
    const pacienteId = form ? form.dataset.pacienteId : null;
    if (!select || !pacienteId) return;
    const opcion = select.options[select.selectedIndex];
    const descripcion = opcion && opcion.value ? opcion.textContent.trim() : null;
    if (!descripcion && actividadObligatoriaEnMetricas()) {
        select.value = select.dataset.valorGuardado || '';
        Swal.fire('Campo requerido', 'Seleccione un nivel de actividad física.', 'warning');
        return;
    }
    if ((descripcion || '') === (select.dataset.descripcionGuardada || '')) return;
    try {
        const response = await fetchProtegido(`${API}/paciente/actualizar_actividad_fisica`, {
            method: 'PATCH',
            body: JSON.stringify({
                id_paciente: parseInt(pacienteId, 10),
                descripcion_naf: descripcion
            })
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok || data.status === 'error') {
            select.value = select.dataset.valorGuardado || '';
            Swal.fire('Error', data.mensaje || 'No se pudo guardar la actividad física.', 'error');
            return;
        }
        select.dataset.valorGuardado = select.value;
        select.dataset.descripcionGuardada = descripcion || '';
    } catch (error) {
        select.value = select.dataset.valorGuardado || '';
        if (!String(error.message || '').includes('Sesión expirada')) {
            Swal.fire('Error de conexión', 'No se pudo guardar la actividad física.', 'error');
        }
    }
}

window.actividadFisicaLista = (async function cargarActividadPaciente() {
    const select = document.getElementById('actividadFisicaSelect');
    const form = document.getElementById('form-antropometrico');
    const pacienteId = form ? form.dataset.pacienteId : null;
    if (!select || !pacienteId) return;
    select.dataset.cargando = '1';
    let data = null;
    try {
        const response = await fetchProtegido(`${API}/paciente/obtener_actividad_fisica/${pacienteId}`);
        if (response.ok) data = await response.json();
    } catch (error) {
        data = null;
    }
    select.dataset.cargando = '0';
    if (select.dataset.tocado === '1') return;
    select.value = data && data.id_actividad_fisica ? data.id_actividad_fisica : '';
    select.dataset.valorGuardado = select.value;
    select.dataset.descripcionGuardada = data && data.descripcion ? String(data.descripcion).trim() : '';
})();

document.addEventListener('DOMContentLoaded', function () {
    document.getElementById('btnGuardarAntropometria').addEventListener('click', function (e) {
        e.preventDefault();
        Swal.fire({
            title: '¿Guardar las mediciones?',
            text: 'Se guardarán con la fecha de hoy y se calcularán los diagnósticos antropométricos.',
            icon: 'question',
            showCancelButton: true,
            confirmButtonText: 'Sí, guardar',
            cancelButtonText: 'Cancelar'
        }).then((result) => {
            if (result.isConfirmed) guardarAntropometria();
        });
    });

    document.getElementById('actividadFisicaSelect')?.addEventListener('change', () => {
        const select = document.getElementById('actividadFisicaSelect');
        if (select) select.dataset.tocado = '1';
        if (document.getElementById('formulaKcal')?.value === 'ges') actualizarFormula();
        guardarActividadSeleccionada();
    });
    cargarAntropometria();
    cargarRequerimientos();
    const selectorFormula = document.getElementById('formulaKcal');
    const botonMacros = document.getElementById('btnGuardarMacros');
    if (selectorFormula && botonMacros) {
        actualizarFormula();
        selectorFormula.addEventListener('change', actualizarFormula);
        ['id_peso', 'id_talla'].forEach((id) => {
            document.getElementById(id).addEventListener('input', () => {
                const formula = selectorFormula.value;
                if (formula === 'carrasco' || formula === 'ges') actualizarFormula();
            });
        });
        MACROS.forEach((item) => {
            document.getElementById(item.modo)?.addEventListener('change', () => aplicarUnidadMacro(item));
        });
        botonMacros.addEventListener('click', function (e) {
            e.preventDefault();
            if (botonMacros.dataset.calculando === '1') return;
            const conEjercicio = Boolean(document.getElementById('activarNutricionDeportiva')?.checked);
            Swal.fire({
                title: '¿Calcular los requerimientos?',
                text: conEjercicio
                    ? 'Se usará la fórmula elegida, el último peso y talla guardados y el ejercicio del día. También se guardan la hidratación y el CHO peri-ejercicio.'
                    : 'Se usará la fórmula elegida y el último peso y talla guardados del paciente.',
                icon: 'question',
                showCancelButton: true,
                confirmButtonText: 'Sí, calcular',
                cancelButtonText: 'Cancelar'
            }).then((result) => {
                if (!result.isConfirmed) return;
                calcularRequerimientosGuardados();
            });
        });
    }
});
