(() => {
const API_PEDIATRIA = 'https://nutrilinkapi-production.up.railway.app/api_nutrilink/pediatria';
const API_ANTROPOMETRIA = 'https://nutrilinkapi-production.up.railway.app/api_nutrilink/antropometria';
const PACIENTE_ID = document.getElementById('id_paciente')?.value
    || document.getElementById('id_paciente_hidden')?.value
    || document.getElementById('form-antropometrico')?.dataset.pacienteId
    || null;
const SEXO_PACIENTE = (
    document.querySelector('.pediatria-content')?.dataset.sexo
    || document.getElementById('form-macronutrientes')?.dataset.sexo
    || ''
).toLowerCase();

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

const ETIQUETAS = {
    eutrofia: 'eutrófico',
    desnutricion: 'desnutrición',
    riesgo_desnutricion: 'riesgo de desnutrición',
    desnutricion_aguda: 'desnutrición aguda',
    desnutricion_cronica_compensada: 'desnutrición crónica compensada',
    desnutricion_cronica_descompensada: 'desnutrición crónica descompensada',
    obesidad: 'obesidad',
    sobrepeso: 'sobrepeso',
    obesidad_severa: 'obesidad severa',
    bajo_peso: 'bajo peso',
    sobrepeso_obesidad: 'sobrepeso u obesidad',
    enanismo: 'enanismo',
    talla_baja: 'talla baja',
    normal_baja: 'normal baja',
    talla_normal_alta: 'talla normal alta',
    talla_alta: 'talla alta',
    obesidad_abdominal: 'obesidad abdominal',
    riesgo_cardiometabolico: 'riesgo cardiometabólico'
};

const ETIQUETAS_RN = {
    pretermino: 'pretérmino',
    termino: 'de término',
    postermino: 'postérmino',
    peg: 'pequeño para la edad gestacional',
    aeg: 'adecuado para la edad gestacional',
    geg: 'grande para la edad gestacional',
    severo: 'severo',
    leve_moderado: 'leve a moderado',
    macrosomico: 'macrosómico',
    insuficiente: 'peso insuficiente',
    bajo: 'bajo peso de nacimiento',
    muy_bajo: 'muy bajo peso de nacimiento',
    extremo_bajo: 'extremadamente bajo peso',
    asimetrico: 'asimétrico',
    simetrico: 'simétrico'
};

function etiqueta(valor, tabla = ETIQUETAS) {
    if (valor === undefined || valor === null || valor === '') return '—';
    return tabla[valor] || String(valor).replaceAll('_', ' ');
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
    return document.getElementById('fechaConsulta')?.value || '';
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

async function postJson(url, contexto, body) {
    return fetchAPI(url, contexto, {
        method: 'POST',
        body: JSON.stringify(body)
    });
}

function pintarPerfil(perfil = {}) {
    pintarRecienNacido(perfil);
}

function pintarRecienNacido(perfil = {}) {
    const eg = numeroONull(perfil.edad_gestacional_sem);
    const fueraDeCurva = eg !== null && (eg < 24 || eg >= 43);
    const clasifRn = (dato, clasif, tabla = ETIQUETAS_RN) => {
        if (clasif) return etiqueta(clasif, tabla);
        return fueraDeCurva && numeroONull(dato) !== null ? 'sin curva para esa edad gestacional' : '—';
    };
    document.getElementById('metClasifEg').textContent = etiqueta(perfil.clasif_eg, ETIQUETAS_RN);
    document.getElementById('metPesoNacimiento').textContent = etiqueta(perfil.clasif_peso_nacimiento, ETIQUETAS_RN);
    let pesoEg = clasifRn(perfil.peso_nacimiento_g, perfil.clasif_peso_eg);
    if (perfil.subtipo_peg) pesoEg += `, ${etiqueta(perfil.subtipo_peg, ETIQUETAS_RN)}`;
    document.getElementById('metPesoEg').textContent = pesoEg;
    document.getElementById('metTallaRn').textContent = clasifRn(perfil.talla_nacimiento_cm, perfil.clasif_talla_rn, {});
    document.getElementById('metPcRn').textContent = clasifRn(perfil.pc_nacimiento_cm, perfil.clasif_pc_rn, {});
    document.getElementById('metIndicePonderal').textContent = textoOGuion(perfil.indice_ponderal);
    document.getElementById('metRciu').textContent = etiqueta(perfil.rciu, ETIQUETAS_RN);
}

async function cargarPerfil() {
    try {
        const { data } = await fetchAPI(`${API_PEDIATRIA}/obtener_perfil_pediatrico?pacienteId=${PACIENTE_ID}`, 'obtener perfil');
        pintarPerfil(data.data || {});
    } catch (error) {
        if (!esAusente(error)) console.error(error);
    }
}

const GRADO_MUJER = {
    1: 'Grado 1 · prepuberal, menos de 10 años 6 meses',
    2: 'Grado 2 · botón mamario, 10 años 6 meses',
    3: 'Grado 3 · un solo contorno, 11 años',
    4: 'Grado 4 · doble contorno, 12 años si no hay menarquia',
    5: 'Grado 5 · mama adulta, 12 años 8 meses'
};

const GRADO_HOMBRE = {
    1: 'Grado 1 · infantil, menos de 12 años',
    2: 'Grado 2 · testículos 4 a 8 cc, 12 años',
    3: 'Grado 3 · crece el pene, 12 años 6 meses',
    4: 'Grado 4 · glande y 15 a 20 cc, 13 años 6 meses',
    5: 'Grado 5 · adulto, 14 años 6 meses'
};

function textoGrado(grado) {
    const numero = Number(grado);
    if (!numero) return '—';
    const tabla = esMujer() ? GRADO_MUJER : GRADO_HOMBRE;
    return tabla[numero] || `Grado ${numero}`;
}

function textoGradoCorto(grado) {
    const numero = Number(grado);
    return numero ? `Grado ${numero}` : '—';
}

function gradoSeleccionado() {
    const campo = esMujer() ? 'estadioMama' : 'estadioGenital';
    return numeroONull(document.getElementById(campo).value);
}

function pintarMaduracion(fila = {}) {
    setValor('estadioMama', fila.estadio_mama);
    setValor('estadioGenital', fila.estadio_genital);
    setValor('estadioVello', fila.estadio_vello);
    document.getElementById('menarquia').checked = Boolean(fila.menarquia);
    setValor('fechaMenarquia', fechaInput(fila.fecha_menarquia));
    const meses = fila.edad_biologica_meses;
    document.getElementById('metEdadBiologica').textContent = meses === undefined || meses === null
        ? '—'
        : `${Math.floor(meses / 12)} años ${meses % 12} meses`;
    document.getElementById('metMadurador').textContent = etiqueta(fila.clasif_madurador);
    const grado = fila.grado_tanner ?? (esMujer() ? fila.estadio_mama : fila.estadio_genital);
    document.getElementById('metGrado').textContent = textoGrado(grado);
}

function renderTablaMaduracion(filas) {
    const tbody = document.getElementById('tablaMaduracion');
    const registros = Array.isArray(filas) ? filas : [];
    if (registros.length === 0) {
        tbody.innerHTML = filaVacia(7, 'Sin registros');
        return;
    }
    tbody.innerHTML = registros.map((fila) => `
        <tr>
            <td>${escapar(formatearFecha(fila.fecha))}</td>
            <td class="pediatria-solo-mujer">${escapar(textoOGuion(fila.estadio_mama))}</td>
            <td>${escapar(textoOGuion(fila.estadio_genital))}</td>
            <td>${escapar(textoOGuion(fila.estadio_vello))}</td>
            <td class="pediatria-solo-mujer">${fila.menarquia ? 'Sí' : 'No'}</td>
            <td>${escapar(textoGradoCorto(fila.grado_tanner ?? (esMujer() ? fila.estadio_mama : fila.estadio_genital)))}</td>
            <td>${escapar(etiqueta(fila.clasif_madurador))}</td>
        </tr>
    `).join('');
    aplicarSexoMaduracion();
}

async function cargarMaduracion() {
    try {
        const { data } = await fetchAPI(`${API_PEDIATRIA}/obtener_maduracion_puberal?pacienteId=${PACIENTE_ID}`, 'obtener maduración');
        const filas = Array.isArray(data.data) ? data.data : [];
        renderTablaMaduracion(filas);
        const deLaFecha = filas.find((fila) => fechaInput(fila.fecha) === fechaConsulta());
        if (deLaFecha) pintarMaduracion(deLaFecha);
    } catch (error) {
        renderTablaMaduracion([]);
        if (!esAusente(error)) console.error(error);
    }
}

async function guardarMaduracion() {
    if (!fechaConsulta()) {
        mostrarError(new Error('Elija la fecha de la consulta.'), 'Falta la fecha.');
        return;
    }
    try {
        const { data } = await postJson(`${API_PEDIATRIA}/guardar_maduracion_puberal`, 'guardar maduración', {
            pacienteId: Number(PACIENTE_ID),
            fecha: fechaConsulta(),
            estadioMama: esMujer() ? numeroONull(document.getElementById('estadioMama').value) : null,
            estadioGenital: numeroONull(document.getElementById('estadioGenital').value),
            estadioVello: numeroONull(document.getElementById('estadioVello').value),
            gradoTanner: gradoSeleccionado(),
            menarquia: esMujer() ? document.getElementById('menarquia').checked : null,
            fechaMenarquia: esMujer() ? valorONull(document.getElementById('fechaMenarquia').value) : null
        });
        pintarMaduracion(data.data || {});
        await cargarMaduracion();
        mostrarExito(data.mensaje || 'Maduración puberal guardada.');
    } catch (error) {
        mostrarError(error, 'No se pudo guardar la maduración.');
    }
}

function pintarAntropometria(fila = {}, llenarEntradas = false) {
    if (llenarEntradas) {
        const fechaCampo = document.getElementById('fechaConsulta');
        if (fechaCampo && fila.fecha) fechaCampo.value = fechaInput(fila.fecha);
        setValor('pesoKg', fila.peso_kg);
        setValor('tallaCm', fila.talla_cm);
        setValor('perimetroCefalicoCm', fila.perimetro_cefalico_cm);
        setValor('cinturaCm', fila.circunferencia_cintura_cm);
        setValor('posicionTalla', fila.posicion_talla);
        setValor('referente', fila.referente);
    }
    document.getElementById('metImc').textContent = textoOGuion(fila.imc);
    document.getElementById('metEdadUsada').textContent = textoOGuion(fila.edad_meses_usada, ' meses');
    document.getElementById('metReferente').textContent = etiqueta(fila.referente);
    document.getElementById('metPosicion').textContent = etiqueta(fila.posicion_talla);
    document.getElementById('metZpe').textContent = textoOGuion(fila.z_peso_edad);
    document.getElementById('metZte').textContent = textoOGuion(fila.z_talla_edad);
    document.getElementById('metZpt').textContent = textoOGuion(fila.z_peso_talla);
    document.getElementById('metZimc').textContent = textoOGuion(fila.z_imc_edad);
    document.getElementById('metZpc').textContent = textoOGuion(fila.z_pc_edad);
    document.getElementById('metClasifTalla').textContent = etiqueta(fila.clasif_talla);
    document.getElementById('metClasifPesoEdad').textContent = etiqueta(fila.clasif_peso_edad);
    document.getElementById('metClasifPesoTalla').textContent = etiqueta(fila.clasif_peso_talla);
    document.getElementById('metClasifPeso').textContent = etiqueta(fila.clasif_peso);
    document.getElementById('metClasifPc').textContent = etiqueta(fila.clasif_pc);
    document.getElementById('metClasifCintura').textContent = fila.clasif_cintura === 'riesgo'
        ? 'riesgo de obesidad abdominal'
        : etiqueta(fila.clasif_cintura);
    const ict = fila.indice_cintura_talla;
    document.getElementById('metClasifCinturaTalla').textContent = fila.clasif_cintura_talla
        ? `${etiqueta(fila.clasif_cintura_talla)}${ict ? ` (${ict})` : ''}`
        : '—';
    document.getElementById('metDni').textContent = etiqueta(fila.dni);
    document.getElementById('metCanal').textContent = etiqueta(fila.canal_talla);
    document.getElementById('metDiana').textContent = textoOGuion(fila.talla_diana_cm, ' cm');
    document.getElementById('metDelta6').textContent = textoOGuion(fila.delta_talla_6m_cm, ' cm');
    document.getElementById('metDelta12').textContent = textoOGuion(fila.delta_talla_12m_cm, ' cm');
    document.getElementById('metDeltaPeso').textContent = textoOGuion(fila.delta_peso_6m_g, ' g');
    document.getElementById('metAlarma').textContent = textoOGuion(fila.alarma_estatural);
}

async function cargarAntropometria(fecha) {
    const query = fecha ? `&fecha=${fecha}` : '';
    try {
        const { data } = await fetchAPI(`${API_PEDIATRIA}/obtener_antropometria_pediatria?pacienteId=${PACIENTE_ID}${query}`, 'obtener antropometría');
        pintarAntropometria(data.data || {}, !fecha);
    } catch (error) {
        if (!esAusente(error)) console.error(error);
    }
}

async function guardarAntropometria() {
    const peso = numeroONull(document.getElementById('pesoKg').value);
    const talla = numeroONull(document.getElementById('tallaCm').value);
    if (!fechaConsulta() || peso === null || talla === null || peso <= 0 || talla <= 0) {
        mostrarError(new Error('La fecha, el peso y la talla son obligatorios y deben ser mayores que cero.'), 'Faltan datos.');
        return;
    }
    try {
        await postJson(`${API_ANTROPOMETRIA}/guardar_calculo_antropometria`, 'guardar peso y talla', {
            pacienteId: Number(PACIENTE_ID),
            fecha: fechaConsulta(),
            pesoKg: peso,
            tallaCm: talla,
            circCinturaCm: numeroONull(document.getElementById('cinturaCm').value),
            perimBraquialMm: null,
            pliegueTricipitalMm: null,
            pliegueBicipitalMm: null,
            pliegueSuprailiacoMm: null,
            pliegueSubescapularMm: null
        });
        const { data } = await postJson(`${API_PEDIATRIA}/aplicar_antropometria_pediatria`, 'calcular curvas', {
            pacienteId: Number(PACIENTE_ID),
            fecha: fechaConsulta(),
            perimetroCefalicoCm: numeroONull(document.getElementById('perimetroCefalicoCm').value),
            posicionTalla: valorONull(document.getElementById('posicionTalla').value),
            referente: valorONull(document.getElementById('referente').value)
        });
        pintarAntropometria(data.data || {}, false);
        mostrarExito(data.mensaje || 'Antropometría pediátrica calculada.');
    } catch (error) {
        mostrarError(error, 'No se pudo calcular la antropometría.');
    }
}

function pintarCalculos(fila = {}, llenarEntradas = false) {
    if (llenarEntradas) {
        setValor('metodoEnergia', fila.metodo_energia || 'kcal_kg');
        setValor('tipoPeso', fila.tipo_peso || 'real');
        setValor('tipoAlimentacion', fila.tipo_alimentacion);
        setValor('gananciaGDia', fila.ganancia_g_dia);
    }
    document.getElementById('metGrupo').textContent = etiqueta(fila.grupo_etario);
    document.getElementById('metPesoUsado').textContent = textoOGuion(fila.peso_usado_kg, ' kg');
    document.getElementById('metGet').textContent = textoOGuion(fila.get_kcal, ' kcal');
    document.getElementById('metCrecimiento').textContent = textoOGuion(fila.kcal_crecimiento, ' kcal');
    document.getElementById('metExtraEmb').textContent = textoOGuion(fila.kcal_extra_embarazo, ' kcal');
    document.getElementById('metReq').textContent = textoOGuion(fila.requerimiento_kcal, ' kcal');
    document.getElementById('metProt').textContent = fila.prot_g_kg
        ? `${fila.prot_g_kg} g/kg · ${textoOGuion(fila.prot_porc_vct, '%')} · ${textoOGuion(fila.prot_g_dia, ' g/día')}`
        : '—';
    document.getElementById('metLip').textContent = fila.lip_porc_vct
        ? `${fila.lip_porc_vct}% · ${textoOGuion(fila.lip_g_dia, ' g/día')}`
        : '—';
    document.getElementById('metCho').textContent = fila.cho_porc_vct
        ? `${fila.cho_porc_vct}% · ${textoOGuion(fila.cho_g_dia, ' g/día')}`
        : '—';
    document.getElementById('metFibra').textContent = textoOGuion(fila.fibra_g, ' g');
    document.getElementById('metAgua').textContent = textoOGuion(fila.agua_ml, ' ml');
    document.getElementById('metSuplemento').textContent = textoOGuion(fila.suplemento_sugerido);
    document.getElementById('metNotas').textContent = textoOGuion(fila.notas);
    mostrarEcuacion(fila);
}

async function cargarCalculos(fecha) {
    const query = fecha ? `&fecha=${fecha}` : '';
    try {
        const { data } = await fetchAPI(`${API_PEDIATRIA}/obtener_calculos_pediatria?pacienteId=${PACIENTE_ID}${query}`, 'obtener cálculos');
        pintarCalculos(data.data || {}, true);
    } catch (error) {
        if (!esAusente(error)) console.error(error);
    }
}

async function guardarCalculos() {
    if (!fechaConsulta()) {
        mostrarError(new Error('Elija la fecha de la consulta.'), 'Falta la fecha.');
        return;
    }
    if (!actividadParaCalculo()) {
        mostrarError(new Error('Seleccione un nivel de actividad física.'), 'Falta la actividad.');
        return;
    }
    try {
        const { data } = await postJson(`${API_PEDIATRIA}/guardar_calculos_pediatria`, 'guardar requerimiento', {
            pacienteId: Number(PACIENTE_ID),
            fecha: fechaConsulta(),
            metodoEnergia: document.getElementById('metodoEnergia').value,
            tipoPeso: document.getElementById('tipoPeso').value,
            tipoAlimentacion: valorONull(document.getElementById('tipoAlimentacion').value),
            actividad: actividadParaCalculo(),
            gananciaGDia: numeroONull(document.getElementById('gananciaGDia').value),
            enInicial: document.getElementById('bloqueEnInicial')?.hidden
                ? null
                : valorONull(document.getElementById('enInicial').value),
            kcalKg: kcalKgEditable()
        });
        pintarCalculos(data.data || {}, false);
        mostrarExito(data.mensaje || 'Requerimiento pediátrico guardado.');
    } catch (error) {
        mostrarError(error, 'No se pudo calcular el requerimiento.');
    }
}

function pintarFormula(fila = {}) {
    setValor('tipoFormula', fila.tipo_formula);
    setValor('kcal100ml', fila.kcal_100ml);
    setValor('tomasDia', fila.tomas_dia);
    setValor('preparacion', fila.preparacion);
    document.getElementById('indicacionMedica').checked = Boolean(fila.indicacion_medica);
    document.getElementById('metVolumenDia').textContent = textoOGuion(fila.volumen_dia_ml, ' ml');
    document.getElementById('metVolumenToma').textContent = textoOGuion(fila.volumen_toma_ml, ' ml');
}

async function cargarFormula(fecha) {
    const query = fecha ? `&fecha=${fecha}` : '';
    try {
        const { data } = await fetchAPI(`${API_PEDIATRIA}/obtener_prescripcion_formula?pacienteId=${PACIENTE_ID}${query}`, 'obtener fórmula');
        pintarFormula(data.data || {});
    } catch (error) {
        if (!esAusente(error)) console.error(error);
    }
}

async function guardarFormula() {
    const tipo = valorONull(document.getElementById('tipoFormula').value);
    const kcal = numeroONull(document.getElementById('kcal100ml').value);
    if (!fechaConsulta() || !tipo || kcal === null || kcal <= 0) {
        mostrarError(new Error('Faltan la fecha, el tipo de fórmula o las kcal/100 ml.'), 'Faltan datos.');
        return;
    }
    try {
        const { data } = await postJson(`${API_PEDIATRIA}/guardar_prescripcion_formula`, 'guardar fórmula', {
            pacienteId: Number(PACIENTE_ID),
            fecha: fechaConsulta(),
            tipoFormula: tipo,
            kcal100ml: kcal,
            tomasDia: numeroONull(document.getElementById('tomasDia').value),
            preparacion: valorONull(document.getElementById('preparacion').value),
            indicacionMedica: document.getElementById('indicacionMedica').checked
        });
        pintarFormula(data.data || {});
        mostrarExito(`${data.mensaje || 'Prescripción guardada.'} Volumen: ${textoOGuion(data.volumenDiaMl, ' ml')}`);
    } catch (error) {
        mostrarError(error, 'No se pudo guardar la fórmula.');
    }
}

async function pedirCatalogo(url, contexto) {
    try {
        const { data } = await fetchAPI(url, contexto);
        return { filas: Array.isArray(data.data) ? data.data : [], error: null };
    } catch (error) {
        console.error(error);
        return { filas: [], error };
    }
}

function pintarTabla(tbodyId, columnas, filas, renderFila, error) {
    const tbody = document.getElementById(tbodyId);
    if (!tbody) return;
    if (error) {
        tbody.innerHTML = filaVacia(columnas, 'No se pudo cargar esta tabla.');
        return;
    }
    tbody.innerHTML = filas.length
        ? filas.map(renderFila).join('')
        : filaVacia(columnas, 'Sin datos en este catálogo.');
}

function esGrupoEmbarazo(valor) {
    return String(valor || '')
        .trim()
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '') === 'embarazo';
}

function esMujer() {
    return SEXO_PACIENTE.startsWith('f');
}

function aplicarSexoMaduracion() {
    const mujer = esMujer();
    document.querySelectorAll('.pediatria-solo-mujer').forEach((elemento) => {
        elemento.hidden = !mujer;
    });
}

function sexoIncremento() {
    if (SEXO_PACIENTE.startsWith('m')) return 'm';
    if (SEXO_PACIENTE.startsWith('f')) return 'f';
    return null;
}

async function cargarCatalogos(yaIntentoCarga = false) {
    const sexo = sexoIncremento();
    const catalogos = [
        {
            url: `${API_PEDIATRIA}/obtener_catalogo_vacuna`,
            contexto: 'obtener vacunas',
            tbodyId: 'tablaVacunas',
            tbodyEmbarazoId: 'tablaVacunasEmbarazo',
            columnas: 4,
            separarEmbarazo: true,
            renderFila: (fila) => `<tr><td>${escapar(fila.grupo)}</td><td>${escapar(fila.edad)}</td><td>${escapar(fila.vacuna)}</td><td>${escapar(fila.protege_contra)}</td></tr>`
        },
        {
            url: `${API_PEDIATRIA}/obtener_catalogo_control_infantil`,
            contexto: 'obtener controles',
            tbodyId: 'tablaControles',
            columnas: 3,
            renderFila: (fila) => `<tr><td>${escapar(fila.etapa)}</td><td>${escapar(fila.edad)}</td><td>${escapar(fila.profesional)}</td></tr>`
        },
        {
            url: `${API_PEDIATRIA}/obtener_catalogo_suplemento_etario`,
            contexto: 'obtener suplementos',
            tbodyId: 'tablaSuplementos',
            tbodyEmbarazoId: 'tablaSuplementosEmbarazo',
            columnas: 5,
            separarEmbarazo: true,
            renderFila: (fila) => `<tr><td>${escapar(fila.grupo)}</td><td>${escapar(fila.condicion)}</td><td>${escapar(fila.suplemento)}</td><td>${escapar(fila.dosis)}</td><td>${escapar(fila.ventana)}</td></tr>`
        },
        {
            url: `${API_PEDIATRIA}/obtener_catalogo_pnac`,
            contexto: 'obtener PNAC',
            tbodyId: 'tablaPnac',
            tbodyCopiaId: 'tablaPnacEmbarazo',
            columnas: 6,
            renderFila: (fila) => `<tr><td>${escapar(fila.subprograma)}</td><td>${escapar(fila.producto)}</td><td>${escapar(fila.formato)}</td><td>${escapar(fila.desde_edad)}</td><td>${escapar(fila.hasta_edad)}</td><td>${escapar(fila.beneficiario)}</td></tr>`
        },
        {
            url: `${API_PEDIATRIA}/obtener_catalogo_reconstitucion`,
            contexto: 'obtener reconstitución',
            tbodyId: 'tablaReconstitucion',
            columnas: 6,
            renderFila: (fila) => `<tr><td>${escapar(fila.producto)}</td><td>${escapar(fila.g_medida)}</td><td>${escapar(fila.agua_ml)}</td><td>${escapar(fila.g_200ml)}</td><td>${escapar(fila.medidas_200ml)}</td><td>${escapar(fila.dilucion_porc)}</td></tr>`
        },
        {
            url: `${API_PEDIATRIA}/obtener_catalogo_ganancia_gestacional`,
            contexto: 'obtener ganancia gestacional',
            tbodyId: 'tablaGananciaEmbarazo',
            columnas: 4,
            renderFila: (fila) => `<tr><td>${escapar(etiqueta(fila.en_inicial))}</td><td>${escapar(textoOGuion(fila.kg_min))} – ${escapar(textoOGuion(fila.kg_max))}</td><td>${escapar(textoOGuion(fila.g_semana_min))} – ${escapar(textoOGuion(fila.g_semana_max))}</td><td>${escapar(textoOGuion(fila.multiple_kg_min))} – ${escapar(textoOGuion(fila.multiple_kg_max))}</td></tr>`
        },
        {
            url: `${API_PEDIATRIA}/obtener_incrementos_oms`,
            contexto: 'obtener incrementos OMS',
            tbodyId: 'tablaIncrementos',
            columnas: 4,
            filtrarSexo: true,
            renderFila: (fila) => `<tr><td>${escapar(fila.sexo)}</td><td>${escapar(fila.mes)}</td><td>${escapar(fila.peso_g)}</td><td>${escapar(fila.talla_cm)}</td></tr>`
        }
    ];

    const resultados = await Promise.all(catalogos.map((catalogo) => pedirCatalogo(catalogo.url, catalogo.contexto)));
    const algunaVacia = resultados.some((resultado) => !resultado.error && resultado.filas.length === 0);

    if (algunaVacia && !yaIntentoCarga) {
        try {
            await postJson(`${API_PEDIATRIA}/inicializar_catalogos_pediatria`, 'cargar catálogos', {});
            return cargarCatalogos(true);
        } catch (error) {
            console.error(error);
        }
    }

    catalogos.forEach((catalogo, indice) => {
        let filas = resultados[indice].filas;
        if (catalogo.filtrarSexo && sexo) {
            filas = filas.filter((fila) => String(fila.sexo || '').toLowerCase() === sexo);
        }
        if (catalogo.separarEmbarazo) {
            const deEmbarazo = filas.filter((fila) => esGrupoEmbarazo(fila.grupo));
            const resto = filas.filter((fila) => !esGrupoEmbarazo(fila.grupo));
            pintarTabla(catalogo.tbodyId, catalogo.columnas, resto, catalogo.renderFila, resultados[indice].error);
            pintarTabla(catalogo.tbodyEmbarazoId, catalogo.columnas, deEmbarazo, catalogo.renderFila, resultados[indice].error);
            return;
        }
        pintarTabla(catalogo.tbodyId, catalogo.columnas, filas, catalogo.renderFila, resultados[indice].error);
        if (catalogo.tbodyCopiaId) {
            pintarTabla(catalogo.tbodyCopiaId, catalogo.columnas, filas, catalogo.renderFila, resultados[indice].error);
        }
    });
}

async function cargarFecha() {
    const fecha = fechaConsulta();
    if (!fecha) return;
    await Promise.all([
        cargarAntropometria(fecha),
        cargarMaduracion(),
        cargarCalculos(fecha),
        cargarFormula(fecha)
    ]);
}

async function cargarSeccion() {
    if (!PACIENTE_ID) {
        Swal.fire({ title: 'Error', text: 'No se encontró el identificador del paciente.', icon: 'error' });
        return;
    }
    document.getElementById('fechaConsulta').value = fechaHoy();
    aplicarSexoMaduracion();
    await cargarPerfil();
    await cargarAntropometria();
    await Promise.all([
        cargarMaduracion(),
        cargarCalculos(fechaConsulta()),
        cargarFormula(fechaConsulta()),
        cargarCatalogos()
    ]);
}

const TRAMOS_OMS_2004 = [
    { desde: 13, hasta: 25, factor: { M: 82, F: 80 } },
    { desde: 25, hasta: 37, factor: { M: 84, F: 81 } },
    { desde: 37, hasta: 49, factor: { M: 80, F: 77 } },
    { desde: 49, hasta: 61, factor: { M: 77, F: 74 } },
    { desde: 61, hasta: 72, factor: { M: 74, F: 72 } },
    { desde: 72, hasta: 84, leve: { M: 62, F: 59 }, moderada: { M: 73, F: 69 }, intensa: { M: 84, F: 80 } },
    { desde: 84, hasta: 96, leve: { M: 60, F: 57 }, moderada: { M: 71, F: 67 }, intensa: { M: 81, F: 77 } },
    { desde: 96, hasta: 108, leve: { M: 59, F: 54 }, moderada: { M: 69, F: 64 }, intensa: { M: 79, F: 73 } },
    { desde: 108, hasta: 120, leve: { M: 56, F: 52 }, moderada: { M: 67, F: 61 }, intensa: { M: 76, F: 70 } },
    { desde: 120, hasta: 132, leve: { M: 55, F: 49 }, moderada: { M: 65, F: 58 }, intensa: { M: 74, F: 66 } }
];

function mesesPaciente() {
    const nacimiento = (
        document.querySelector('.pediatria-content')?.dataset.nacimiento
        || document.getElementById('form-macronutrientes')?.dataset.nacimiento
        || ''
    ).slice(0, 10);
    const fecha = fechaConsulta() || fechaHoy();
    if (!nacimiento || !fecha) return null;
    const nace = new Date(`${nacimiento}T12:00:00`);
    const dia = new Date(`${fecha}T12:00:00`);
    if (Number.isNaN(nace.getTime()) || Number.isNaN(dia.getTime()) || dia < nace) return null;
    const meses = (dia.getFullYear() - nace.getFullYear()) * 12 + (dia.getMonth() - nace.getMonth());
    return Math.max(0, meses + (dia.getDate() - nace.getDate()) / 30.4375);
}

function actividadPediatrica() {
    const catalogo = document.getElementById('actividadFisicaSelect');
    if (catalogo) {
        const id = Number(catalogo.value);
        if (id === 6) return 'vigorosa';
        if (id === 5) return 'moderada';
        if (id >= 1 && id <= 4) return 'leve';
        return '';
    }
    return document.getElementById('actividad')?.value || 'moderada';
}

function actividadParaCalculo() {
    const actividad = actividadPediatrica();
    if (actividad) return actividad;
    const obligatoria = document.getElementById('bloqueActividadFisica')?.dataset.actividadObligatoria !== '0';
    if (obligatoria) return '';
    return 'moderada';
}

function factorOms2004(meses) {
    const tramo = TRAMOS_OMS_2004.find((item) => meses >= item.desde && meses < item.hasta);
    if (!tramo) return null;
    const sexo = esMujer() ? 'F' : 'M';
    if (tramo.factor) return tramo.factor[sexo];
    const cruda = actividadPediatrica();
    if (!cruda) return null;
    const actividad = cruda === 'leve' ? 'leve' : (cruda === 'vigorosa' ? 'intensa' : 'moderada');
    return tramo[actividad][sexo];
}

function pintarFactorEditable(destino, factor, menorDeSeis) {
    destino.replaceChildren();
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
    const input = document.createElement('input');
    input.type = 'number';
    input.step = 'any';
    input.min = '0';
    input.id = 'coefKcalKg';
    input.className = 'form-control form-control-sm';
    input.value = factor ?? '';
    input.style.width = '92px';
    input.style.maxWidth = '92px';
    input.style.flex = '0 0 92px';
    input.style.textAlign = 'center';
    input.setAttribute('aria-label', 'Factor de kcal por kilo');
    linea.append(input, document.createTextNode(' × peso'));
    const aviso = document.createElement('p');
    aviso.className = 'pediatria-hint mt-2 mb-0';
    aviso.textContent = menorDeSeis
        ? 'OMS 2004. En menores de 6 años el factor ya incluye la actividad y no cambia con el nivel. El requerimiento es este factor por el peso.'
        : 'OMS 2004. Desde los 6 años el factor depende de la actividad y ya la incluye. El requerimiento es este factor por el peso.';
    destino.append(linea, aviso);
}

function kcalKgEditable() {
    const input = document.getElementById('coefKcalKg');
    if (!input || input.value === '') return null;
    const valor = Number(input.value);
    return Number.isFinite(valor) && valor > 0 ? valor : null;
}

function textoFactorActividad() {
    const opcion = document.getElementById('actividadFisicaSelect')?.selectedOptions?.[0];
    const valor = opcion ? Number(opcion.dataset.valor) : NaN;
    return Number.isFinite(valor) ? String(valor) : 'factor de actividad';
}

function ecuacionPediatrica(fila = {}) {
    const metodo = document.getElementById('metodoEnergia')?.value || fila.metodo_energia || 'kcal_kg';
    const mujer = esMujer();
    const meses = mesesPaciente();
    const anios = meses === null ? null : meses / 12;
    if (metodo === 'kcal_kg') {
        const gasto = Number(fila.get_kcal);
        const peso = Number(fila.peso_usado_kg);
        if (Number.isFinite(gasto) && Number.isFinite(peso) && peso > 0) {
            return `${(gasto / peso).toFixed(1)} kcal/kg × peso`;
        }
        return 'kcal/kg × peso';
    }
    if (metodo === 'butte') {
        return document.getElementById('tipoAlimentacion')?.value === 'lme'
            ? '92.8 × peso − 152'
            : '82.6 × peso − 29';
    }
    if (metodo === 'fao_polinomio') {
        const base = mujer
            ? '(263.4 + (65.3 × peso) − (0.454 × peso²))'
            : '(310.2 + (63.3 × peso) − (0.263 × peso²))';
        return `${base} × ${textoFactorActividad()}`;
    }
    let base;
    if (anios !== null && anios < 3) {
        base = mujer ? '16.25 × peso + 10.232 × talla − 413.5' : '0.167 × peso + 15.174 × talla − 617.6';
    } else if (anios !== null && anios < 10) {
        base = mujer ? '16.97 × peso + 1.618 × talla + 371.2' : '19.6 × peso + 1.303 × talla + 414.9';
    } else {
        base = mujer ? '8.365 × peso + 4.65 × talla + 200' : '16.25 × peso + 1.372 × talla + 515.5';
    }
    return `(${base}) × (${textoFactorActividad()} + factor patológico)`;
}

function mostrarEcuacion(fila = {}) {
    const destino = document.getElementById('formulaPediatrica');
    if (!destino) return;
    const metodo = document.getElementById('metodoEnergia')?.value || fila.metodo_energia || 'kcal_kg';
    const meses = mesesPaciente();
    if (metodo === 'kcal_kg' && meses !== null && meses >= 13 && meses < 132) {
        pintarFactorEditable(destino, factorOms2004(meses), meses < 72);
        return;
    }
    destino.replaceChildren();
    destino.textContent = `Fórmula: ${ecuacionPediatrica(fila)}`;
}

async function aplicarCurvas(pacienteId, fecha) {
    const { data } = await postJson(`${API_PEDIATRIA}/aplicar_antropometria_pediatria`, 'calcular curvas', {
        pacienteId: Number(pacienteId),
        fecha,
        perimetroCefalicoCm: numeroONull(document.getElementById('perimetroCefalicoCm')?.value),
        posicionTalla: valorONull(document.getElementById('posicionTalla')?.value),
        referente: valorONull(document.getElementById('referente')?.value)
    });
    if (document.getElementById('panelAntropometria')) pintarAntropometria(data.data || {}, false);
    return data;
}

async function iniciarHistorial() {
    if (document.getElementById('panelRecienNacido')) await cargarPerfil();
    if (document.getElementById('formMaduracion')) {
        const fecha = document.getElementById('fechaConsulta');
        if (fecha && !fecha.value) fecha.value = fechaHoy();
        aplicarSexoMaduracion();
        document.getElementById('btnGuardarMaduracion')?.addEventListener('click', guardarMaduracion);
        document.getElementById('estadioMama')?.addEventListener('change', () => {
            document.getElementById('metGrado').textContent = textoGrado(gradoSeleccionado());
        });
        document.getElementById('estadioGenital')?.addEventListener('change', () => {
            document.getElementById('metGrado').textContent = textoGrado(gradoSeleccionado());
        });
        await cargarMaduracion();
    }
    if (document.getElementById('tablaVacunas') || document.getElementById('tablaVacunasEmbarazo')) await cargarCatalogos();
}

async function aplicarEstadoNutricionalInicial() {
    const bloque = document.getElementById('bloqueEnInicial');
    if (!bloque) return;
    bloque.hidden = true;
    if (!PACIENTE_ID) return;
    try {
        const { data: fechas } = await fetchAPI(
            `https://nutrilinkapi-production.up.railway.app/api_nutrilink/paciente/obtener_fechas_historial_clinico/${PACIENTE_ID}`,
            'obtener fechas del historial'
        );
        const lista = Array.isArray(fechas.data) ? [...fechas.data].sort().reverse() : [];
        if (!lista.length) return;
        const { data: historial } = await fetchAPI(
            `https://nutrilinkapi-production.up.railway.app/api_nutrilink/paciente/obtener_historial_clinico/${PACIENTE_ID}/${lista[0]}`,
            'obtener historial clínico'
        );
        bloque.hidden = historial.data?.condicion_embarazo !== 'S';
    } catch (error) {
        if (!esAusente(error)) console.error(error);
    }
}

async function iniciarMetricas() {
    try {
        if (document.getElementById('panelRecienNacido')) await cargarPerfil();
        if (document.getElementById('panelAntropometria')) {
            const fecha = document.getElementById('panelAntropometria').dataset.fecha || fechaHoy();
            await cargarAntropometria(fecha);
        }
        const fecha = document.getElementById('fechaConsulta');
        if (fecha && !fecha.value) fecha.value = fechaHoy();
        if (document.getElementById('formCalculos')) {
            document.getElementById('metodoEnergia')?.addEventListener('change', () => mostrarEcuacion());
            document.getElementById('tipoAlimentacion')?.addEventListener('change', () => mostrarEcuacion());
            document.getElementById('actividad')?.addEventListener('change', () => mostrarEcuacion());
            document.getElementById('actividadFisicaSelect')?.addEventListener('change', () => mostrarEcuacion());
            document.getElementById('fechaConsulta')?.addEventListener('change', () => mostrarEcuacion());
            if (window.actividadFisicaLista) await window.actividadFisicaLista;
            mostrarEcuacion();
            document.getElementById('btnGuardarCalculos')?.addEventListener('click', guardarCalculos);
            await aplicarEstadoNutricionalInicial();
            await cargarCalculos(fechaConsulta());
        }
        if (document.getElementById('formFormula')) {
            document.getElementById('btnGuardarFormula')?.addEventListener('click', guardarFormula);
            await cargarFormula(fechaConsulta());
        }
    } finally {
        document.body.dataset.pediatriaLista = '1';
    }
}

document.addEventListener('DOMContentLoaded', () => {
    if (document.getElementById('btnCargarFecha')) {
        cargarSeccion();
        document.getElementById('btnCargarFecha').addEventListener('click', cargarFecha);
        document.getElementById('btnGuardarMaduracion').addEventListener('click', guardarMaduracion);
        document.getElementById('estadioMama').addEventListener('change', () => {
            document.getElementById('metGrado').textContent = textoGrado(gradoSeleccionado());
        });
        document.getElementById('estadioGenital').addEventListener('change', () => {
            document.getElementById('metGrado').textContent = textoGrado(gradoSeleccionado());
        });
        document.getElementById('btnGuardarAntropometria').addEventListener('click', guardarAntropometria);
        document.getElementById('btnGuardarCalculos').addEventListener('click', guardarCalculos);
        document.getElementById('btnGuardarFormula').addEventListener('click', guardarFormula);
        return;
    }
    if (document.getElementById('perfilClinicoCompletoForm')) iniciarHistorial();
    if (document.getElementById('form-antropometrico')) iniciarMetricas();
});

window.Pediatria = { aplicarCurvas };
})();
