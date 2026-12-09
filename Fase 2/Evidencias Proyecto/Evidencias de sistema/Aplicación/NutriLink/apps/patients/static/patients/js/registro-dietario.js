document.addEventListener('DOMContentLoaded', async () => {
    const pacienteId = document.getElementById('paciente-id').value;
    const csrfToken = document.querySelector('input[name="csrfmiddlewaretoken"]').value;
    const tablaResumenAdecuacionBodyEl = document.getElementById('tabla-resumen-adecuacion').querySelector('tbody');
    const tiemposComidaContainer = document.getElementById('tiempos-comida-container');
    const btnAnadirTiempoComida = document.getElementById('btn-anadir-tiempo-comida');
    const btnGuardarRegistroCompleto = document.getElementById('btn-guardar-registro-completo');
    const notasGeneralesTextarea = document.getElementById('notas-generales-registro');
    const adecuacionStatusDiv = document.getElementById('adecuacion-status');
    const registroDateSelectorEl = document.getElementById('registro-date-selector');
    let graficoAdecuacionContainerEl = document.querySelector('.grafico-adecuacion-container');
    let ALL_GRUPOS_ALIMENTICIOS_DATA = []; // Para el modal de nuevo alimento
    const ID_NUTRICIONISTA_REGISTRO = sessionStorage.getItem('id_nutricionista'); 

    let currentTargetFoodRowForNewAlimento = null; // Para saber qué fila actualizar

    const nuevoAlimentoFormElRegistro = document.getElementById('nuevoAlimentoFormRegistro');
    if (nuevoAlimentoFormElRegistro) {
        nuevoAlimentoFormElRegistro.addEventListener('submit', async function(e) {
            e.preventDefault();
            await guardarNuevoAlimentoDesdeModal(this);
        });
    }

    let ALL_TIEMPOS_COMIDA_DATA = [];
    let ALL_ALIMENTOS_DATA = [];
    const datosAlimentoPorFilaDOM = new Map();
    let mealTimeBlockCounter = 0;
    let isViewingHistoricalRegistro = false;

    async function fetchAPI(url, entityName, options = {}) {
        try {
            const response = await fetchProtegido(url, options);
            let data = null;
            try {
                data = response.status !== 204 ? await response.json() : null;
            } catch (e) {
                // el body no era JSON válido, seguimos con data = null
            }
            if (!response.ok) {
                // Caso especial: 404 "de negocio" con status not_found -> no es una falla real
                if (response.status === 404 && data && data.status === 'not_found') {
                    return data; // dejamos que el código que llama lo maneje normalmente
                }
                const errorDetail = data?.mensaje || data?.detail || response.statusText || `Error HTTP ${response.status}`;
                throw new Error(errorDetail);
            }
            return data;
        } catch (error) {
            console.error(`Excepción en fetchAPI para ${entityName} (${url}):`, error);
            throw error;
        }
    }
    
    function populateSelect(selectElement, opciones, valorKey, textoKey, placeholderTexto = "Seleccionar...", currentValue = null, disabled = false) {
        const valorSeleccionadoAntes = currentValue !== null ? currentValue : selectElement.value;
        selectElement.innerHTML = `<option value="" ${!valorSeleccionadoAntes ? 'selected' : ''} disabled>${placeholderTexto}</option>`;
        
        if (!opciones || opciones.length === 0) {
             selectElement.innerHTML += `<option value="" disabled>No hay opciones</option>`;
             return;
        }
        opciones.forEach(opcion => {
            const optionEl = document.createElement('option');
            optionEl.value = opcion[valorKey];
            optionEl.textContent = opcion[textoKey];
            if (opcion.fecha_dieta) {
                optionEl.dataset.fechaDieta = opcion.fecha_dieta;
            }
            selectElement.appendChild(optionEl);
        });
        
        if (valorSeleccionadoAntes && selectElement.querySelector(`option[value="${valorSeleccionadoAntes}"]`)) {
            selectElement.value = valorSeleccionadoAntes;
        } else if (selectElement.options.length > 1 && !selectElement.value) {
             // selectElement.selectedIndex = 0; // No seleccionar por defecto si no hay valor previo
        }
        selectElement.disabled = disabled;
    }

    async function cargarDatosBase() { 
        try {
            [ALL_TIEMPOS_COMIDA_DATA, ALL_ALIMENTOS_DATA] = await Promise.all([
                fetchAPI('https://nutrilinkapi-production.up.railway.app/api_nutrilink/minuta/obtener_tiempos_comida_con_id', 'tiempos de comida'),
                fetchAPI('https://nutrilinkapi-production.up.railway.app/api_nutrilink/alimento/alimentos', 'alimentos')
            ]);
            if (ALL_ALIMENTOS_DATA) {
                ALL_ALIMENTOS_DATA.sort((a, b) => a.nombre_alimento.localeCompare(b.nombre_alimento));
            }
        } catch (error) {
            if (btnAnadirTiempoComida) btnAnadirTiempoComida.disabled = true;
            if (btnGuardarRegistroCompleto) btnGuardarRegistroCompleto.disabled = true;
            Swal.fire('Error Crítico', `No se pudieron cargar los datos base (alimentos/tiempos): ${error.message}. La página no funcionará correctamente.`, 'error');
        }
    }
    
    function actualizarValoresNutricionalesFilaAlimento(filaAlimento, alimentoData, porciones) { 
        const numPorciones = parseFloat(porciones) || 0;
        const inputs = {
            medidaEquiv: filaAlimento.querySelector('.input-medida-equiv'),
            gramos: filaAlimento.querySelector('.input-gramos'),
            kcal: filaAlimento.querySelector('.input-kcal'),
            proteinas: filaAlimento.querySelector('.input-proteinas'),
            carbohidratos: filaAlimento.querySelector('.input-carbohidratos'),
            lipidos: filaAlimento.querySelector('.input-lipidos'),
            n3: filaAlimento.querySelector('.input-n3'),
            vitA: filaAlimento.querySelector('.input-vit_a'),
            vitB12: filaAlimento.querySelector('.input-vit_b12'),
            calcio: filaAlimento.querySelector('.input-calcio'),
            hierro: filaAlimento.querySelector('.input-hierro'),
            selenio: filaAlimento.querySelector('.input-selenio'),
            zinc: filaAlimento.querySelector('.input-zinc'),
            potasio: filaAlimento.querySelector('.input-potasio'),
            sodio: filaAlimento.querySelector('.input-sodio'),
        };

        if (alimentoData && inputs.medidaEquiv) { 
            inputs.medidaEquiv.value = `${parseFloat(alimentoData.numero_medida).toFixed(2)} ${alimentoData.medida}`;
            const camposBase = {
                gramos: alimentoData.masa, kcal: alimentoData.kcal, proteinas: alimentoData.proteinas_gr,
                carbohidratos: alimentoData.carbohidratos_gr, lipidos: alimentoData.lipidos_gr, n3: alimentoData.n3_gr,
                vitA: alimentoData.vit_a_mcg, vitB12: alimentoData.vit_b12_mcg, calcio: alimentoData.calcio_mg,
                hierro: alimentoData.hierro_mg, selenio: alimentoData.selenio_mcg, zinc: alimentoData.zinc_mg,
                potasio: alimentoData.potasio_mg, sodio: alimentoData.sodio_mg,
            };
            for (const key in camposBase) {
                if (inputs[key]) {
                    const valorBase = parseFloat(camposBase[key]) || 0;
                    inputs[key].value = (valorBase * numPorciones).toFixed(2);
                    inputs[key].readOnly = true;
                }
            }
            if(inputs.gramos) inputs.gramos.readOnly = true;
            if(inputs.kcal) inputs.kcal.readOnly = true;

        } else {
            if(inputs.medidaEquiv) inputs.medidaEquiv.value = '';
            Object.values(inputs).forEach(input => {
                if (input && input !== inputs.medidaEquiv) input.value = '';
            });
            if(inputs.gramos) inputs.gramos.readOnly = false;
            if(inputs.kcal) inputs.kcal.readOnly = false;
            Object.entries(inputs).forEach(([key, input]) => {
                if (input && key !== 'medidaEquiv' && key !== 'gramos' && key !== 'kcal') {
                    input.readOnly = true;
                }
            });
        }
    }

    function createMealTimeBlock(tiempoComidaIdPreselect = null, horaPreselect = "", alimentosPreselect = []) {
        const blockId = `mtb-${mealTimeBlockCounter++}`;
        const blockDiv = document.createElement('div');
        blockDiv.classList.add('tiempo-comida-block');
        blockDiv.dataset.blockId = blockId;
        blockDiv.dataset.tiempoId = tiempoComidaIdPreselect || '';
        blockDiv.dataset.hora = horaPreselect || '';

        const headerDiv = document.createElement('div');
        headerDiv.classList.add('tiempo-comida-header');
        headerDiv.style.display = 'flex';  
        headerDiv.style.alignItems = 'center';  
        headerDiv.style.gap = '30px';  

        // Crear contenedor para el select de tiempo
        const tiempoContainer = document.createElement('div');
        tiempoContainer.style.display = 'flex';
        tiempoContainer.style.alignItems = 'center';
        
        const tiempoLabel = document.createElement('span');
        tiempoLabel.textContent = 'Tiempo de comida:';
        tiempoContainer.appendChild(tiempoLabel);

        const selectTiempoComida = document.createElement('select');
        selectTiempoComida.classList.add('select-tabla', 'select-tiempo-comida-block');
        selectTiempoComida.name = `tiempo_comida_block_${blockId}`;
        tiempoContainer.appendChild(selectTiempoComida);

        // Crear contenedor para el input de hora
        const horaContainer = document.createElement('div');
        horaContainer.style.display = 'flex';
        horaContainer.style.alignItems = 'center';
        
        const horaLabel = document.createElement('span');
        horaLabel.textContent = 'Hora:';
        horaContainer.appendChild(horaLabel);

        const inputHora = document.createElement('input');
        inputHora.type = 'time';
        inputHora.classList.add('input-tabla', 'input-hora-block');
        inputHora.name = `hora_block_${blockId}`;
        inputHora.value = horaPreselect;
        horaContainer.appendChild(inputHora);

        // Añadir ambos contenedores al header
        headerDiv.appendChild(tiempoContainer);
        headerDiv.appendChild(horaContainer);

        inputHora.addEventListener('change', () => {
            if (isViewingHistoricalRegistro) return;
            blockDiv.dataset.hora = inputHora.value;
            reorderMealTimeBlocksByTime();
        });

        selectTiempoComida.addEventListener('change', () => {
            if (isViewingHistoricalRegistro) return;
            blockDiv.dataset.tiempoId = selectTiempoComida.value;
            updateAllMealTimeSelects();
        });

        blockDiv.appendChild(headerDiv);

        const tablaScrollContainer = document.createElement('div');
        tablaScrollContainer.style.overflowX = 'auto';

        const tablaAlimentos = document.createElement('table');
        tablaAlimentos.classList.add('alimentos-tabla-block', 'registro-tabla');
        tablaAlimentos.innerHTML = `
            <thead>
                <tr>
                    <th>Alimento</th><th>Acciones</th><th>Medida Equiv.</th><th>Porciones</th><th>Gr</th><th>Kcal</th>
                    <th>Prot.</th><th>Carbs</th><th>Lip.</th><th>N-3</th><th>Vit.A</th><th>Vit.B12</th>
                    <th>Ca</th><th>Fe</th><th>Se</th><th>Zn</th><th>K</th><th>Na</th>
                </tr>
            </thead>
            <tbody></tbody>
        `;
        tablaScrollContainer.appendChild(tablaAlimentos);
        blockDiv.appendChild(tablaScrollContainer);
        const tbodyAlimentos = tablaAlimentos.querySelector('tbody');

        if (alimentosPreselect && alimentosPreselect.length > 0) {
            alimentosPreselect.forEach(alimento => {
                addFoodRowToMealTimeBlock(tbodyAlimentos, blockId, alimento.alimento_id_alimento, parseFloat(alimento.numero_porciones_dieta));
            });
        } else {
            addFoodRowToMealTimeBlock(tbodyAlimentos, blockId);
        }

        const accionesBloqueDiv = document.createElement('div');
        accionesBloqueDiv.classList.add('acciones-bloque');

        const btnAnadirAlimento = document.createElement('button');
        btnAnadirAlimento.type = 'button';
        btnAnadirAlimento.classList.add('button-secondary');
        btnAnadirAlimento.textContent = 'Añadir Alimento';
        btnAnadirAlimento.addEventListener('click', () => {
            if (isViewingHistoricalRegistro) return;
            addFoodRowToMealTimeBlock(tbodyAlimentos, blockId)
        });

        const btnEliminarBloque = document.createElement('button');
        btnEliminarBloque.type = 'button';
        btnEliminarBloque.classList.add('button-eliminar-fila');
        btnEliminarBloque.textContent = 'Eliminar';
        btnEliminarBloque.addEventListener('click', () => {
            if (isViewingHistoricalRegistro) return;
            handleDeleteMealTimeBlock(blockDiv)
        });
        
        accionesBloqueDiv.appendChild(btnAnadirAlimento);
        accionesBloqueDiv.appendChild(btnEliminarBloque);
        blockDiv.appendChild(accionesBloqueDiv);

        tiemposComidaContainer.appendChild(blockDiv);
        populateSelect(selectTiempoComida, ALL_TIEMPOS_COMIDA_DATA, 'id_tiempo_comida', 'descripcion', 'Seleccionar Tiempo...', tiempoComidaIdPreselect, isViewingHistoricalRegistro);
        
        // Aplicar estado editable después de crear el bloque
        toggleEditableStateRegistro(!isViewingHistoricalRegistro);

        return blockDiv;
    }

    const TOPE_ALIMENTOS_PANEL = 40;
    const ALTO_DESEADO_PANEL = 320;
    const ANCHO_MIN_PANEL = 320;

    function posicionarPanelAlimento(panel, boton) {
        const rect = boton.getBoundingClientRect();
        const margen = 8;
        const ancho = Math.min(Math.max(rect.width, ANCHO_MIN_PANEL), window.innerWidth - margen * 2);
        let left = rect.left;
        if (left + ancho > window.innerWidth - margen) {
            left = Math.max(margen, window.innerWidth - margen - ancho);
        }
        const espacioAbajo = window.innerHeight - rect.bottom - margen;
        const espacioArriba = rect.top - margen;
        panel.style.width = `${ancho}px`;
        panel.style.left = `${left}px`;
        panel.style.maxHeight = `${Math.max(140, Math.min(ALTO_DESEADO_PANEL, Math.max(espacioAbajo, espacioArriba)))}px`;
        const altoNatural = panel.offsetHeight;
        const abrirArriba = espacioAbajo < altoNatural + 4 && espacioArriba > espacioAbajo;
        const tope = Math.max(140, Math.min(ALTO_DESEADO_PANEL, abrirArriba ? espacioArriba : espacioAbajo));
        panel.style.maxHeight = `${tope}px`;
        const alto = panel.offsetHeight;
        panel.style.top = abrirArriba ? `${Math.max(margen, rect.top - alto - 4)}px` : `${rect.bottom + 4}px`;
    }

    function cerrarPanelAlimento(panel) {
        if (!panel) return;
        panel.classList.remove('visible');
        const contenedor = panel._contenedor;
        if (contenedor && panel.parentElement !== contenedor) contenedor.appendChild(panel);
    }

    function abrirPanelAlimento(panel) {
        document.querySelectorAll('.alimento-dropdown-panel.visible').forEach((otro) => {
            if (otro !== panel) cerrarPanelAlimento(otro);
        });
        document.body.appendChild(panel);
        panel.classList.add('visible');
        posicionarPanelAlimento(panel, panel._boton);
    }

    function reubicarPanelesAlimento() {
        document.querySelectorAll('.alimento-dropdown-panel.visible').forEach((panel) => {
            const boton = panel._boton;
            if (!boton || !document.body.contains(boton)) {
                panel.remove();
                return;
            }
            const rect = boton.getBoundingClientRect();
            const fuera = rect.bottom < 0 || rect.top > window.innerHeight || rect.right < 0 || rect.left > window.innerWidth;
            if (fuera) {
                cerrarPanelAlimento(panel);
                return;
            }
            posicionarPanelAlimento(panel, boton);
        });
    }

    function cerrarPanelesDentro(nodo) {
        if (!nodo) return;
        document.querySelectorAll('.alimento-dropdown-panel').forEach((panel) => {
            if (panel._boton && nodo.contains(panel._boton)) cerrarPanelAlimento(panel);
        });
    }

    window.addEventListener('scroll', reubicarPanelesAlimento, true);
    window.addEventListener('resize', reubicarPanelesAlimento);

    function addFoodRowToMealTimeBlock(tbodyAlimentos, blockId, alimentoIdPreselect = null, porcionesPreselect = 1) {
        const foodRowId = `food-${blockId}-${tbodyAlimentos.rows.length}`;
        const nuevaFilaAlimento = tbodyAlimentos.insertRow();
        nuevaFilaAlimento.dataset.foodRowId = foodRowId;

        const cellAlimento = nuevaFilaAlimento.insertCell();
        cellAlimento.classList.add('cell-alimento-dropdown-container');

        const dropdownContainer = document.createElement('div');
        dropdownContainer.classList.add('alimento-searchable-dropdown');

        const dropdownButton = document.createElement('button');
        dropdownButton.type = 'button';
        dropdownButton.classList.add('alimento-dropdown-button');
        dropdownButton.textContent = 'Seleccione alimento...';

        const dropdownPanel = document.createElement('div');
        dropdownPanel.classList.add('alimento-dropdown-panel');

        const inputFiltroPanel = document.createElement('input');
        inputFiltroPanel.type = 'text';
        inputFiltroPanel.classList.add('input-tabla', 'input-filtro-alimento-panel');
        inputFiltroPanel.placeholder = 'Buscar...';
        inputFiltroPanel.autocomplete = 'off';

        const optionsList = document.createElement('ul');
        optionsList.classList.add('alimento-options-list');

        dropdownPanel.appendChild(inputFiltroPanel);
        dropdownPanel.appendChild(optionsList);

        const hiddenSelect = document.createElement('select');
        hiddenSelect.name = `alimento_${foodRowId}`;
        hiddenSelect.style.display = 'none';
        hiddenSelect.classList.add('select-alimento-hidden');

        dropdownPanel._boton = dropdownButton;
        dropdownPanel._contenedor = dropdownContainer;
        dropdownContainer.appendChild(dropdownButton);
        dropdownContainer.appendChild(dropdownPanel);
        dropdownContainer.appendChild(hiddenSelect);
        cellAlimento.appendChild(dropdownContainer);

        let indiceActivo = -1;

        function alimentosFiltrados() {
            const filtro = inputFiltroPanel.value.toLowerCase().trim();
            if (!filtro) return ALL_ALIMENTOS_DATA;
            return ALL_ALIMENTOS_DATA.filter((alimento) => alimento.nombre_alimento.toLowerCase().includes(filtro));
        }

        function marcarActivo(indice) {
            const items = [...optionsList.querySelectorAll('.alimento-option-item')];
            items.forEach((item) => item.classList.remove('activo'));
            if (!items.length) {
                indiceActivo = -1;
                return;
            }
            indiceActivo = Math.max(0, Math.min(indice, items.length - 1));
            items[indiceActivo].classList.add('activo');
            items[indiceActivo].scrollIntoView({ block: 'nearest' });
        }

        function elegirAlimento(alimento) {
            hiddenSelect.value = alimento.id_alimento;
            dropdownButton.textContent = alimento.nombre_alimento;
            inputFiltroPanel.value = alimento.nombre_alimento;
            cerrarPanelAlimento(dropdownPanel);
            hiddenSelect.dispatchEvent(new Event('change', { bubbles: true }));
        }

        function populateOptionsList(alimentosToShow, selectedValue) {
            optionsList.innerHTML = '';
            if (alimentosToShow.length === 0) {
                indiceActivo = -1;
                const noResultsLi = document.createElement('li');
                noResultsLi.classList.add('no-results');
                noResultsLi.textContent = 'No se encontraron alimentos.';
                optionsList.appendChild(noResultsLi);
                return;
            }
            const visibles = alimentosToShow.slice(0, TOPE_ALIMENTOS_PANEL);
            let indiceSeleccionado = 0;
            visibles.forEach((alimento, indice) => {
                const li = document.createElement('li');
                li.classList.add('alimento-option-item');
                li.textContent = alimento.nombre_alimento;
                li.dataset.value = alimento.id_alimento;
                if (alimento.id_alimento.toString() === selectedValue) {
                    li.classList.add('selected-item');
                    indiceSeleccionado = indice;
                }
                li.addEventListener('mouseenter', () => marcarActivo(indice));
                li.addEventListener('click', () => {
                    if (isViewingHistoricalRegistro) return;
                    elegirAlimento(alimento);
                });
                optionsList.appendChild(li);
            });
            if (alimentosToShow.length > TOPE_ALIMENTOS_PANEL) {
                const aviso = document.createElement('li');
                aviso.classList.add('no-results');
                aviso.textContent = 'Siga escribiendo para acotar la lista.';
                optionsList.appendChild(aviso);
            }
            marcarActivo(indiceSeleccionado);
        }

        inputFiltroPanel.addEventListener('input', () => {
            if (isViewingHistoricalRegistro) return;
            populateOptionsList(alimentosFiltrados(), hiddenSelect.value);
            if (dropdownPanel.classList.contains('visible')) posicionarPanelAlimento(dropdownPanel, dropdownButton);
        });

        inputFiltroPanel.addEventListener('keydown', (e) => {
            const items = [...optionsList.querySelectorAll('.alimento-option-item')];
            if (e.key === 'ArrowDown') {
                e.preventDefault();
                marcarActivo(indiceActivo + 1);
            } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                marcarActivo(Math.max(0, indiceActivo - 1));
            } else if (e.key === 'Enter') {
                e.preventDefault();
                const li = items[indiceActivo] || items[0];
                if (!li) return;
                const alimento = ALL_ALIMENTOS_DATA.find((item) => item.id_alimento.toString() === li.dataset.value);
                if (alimento) elegirAlimento(alimento);
            } else if (e.key === 'Escape') {
                e.preventDefault();
                cerrarPanelAlimento(dropdownPanel);
                dropdownButton.focus();
            }
        });

        dropdownButton.addEventListener('click', (e) => {
            if (isViewingHistoricalRegistro) return;
            e.stopPropagation();
            if (dropdownPanel.classList.contains('visible')) {
                cerrarPanelAlimento(dropdownPanel);
                return;
            }
            abrirPanelAlimento(dropdownPanel);
            inputFiltroPanel.focus();
            populateOptionsList(alimentosFiltrados(), hiddenSelect.value);
            posicionarPanelAlimento(dropdownPanel, dropdownButton);
        });

        const cellAcciones = nuevaFilaAlimento.insertCell();
        cellAcciones.style.display = 'flex'; // Para alinear botones
        cellAcciones.style.gap = '5px';
        const btnEliminarAlimentoRow = document.createElement('button');
        btnEliminarAlimentoRow.type = 'button';
        btnEliminarAlimentoRow.classList.add('button-eliminar-fila', 'button-eliminar-alimento');
        btnEliminarAlimentoRow.innerHTML = '<i class="fas fa-trash-alt"></i>'; // Icono
        btnEliminarAlimentoRow.title = "Eliminar alimento";
        const btnNuevoAlimentoRow = document.createElement('button');
      btnNuevoAlimentoRow.type = 'button';
      btnNuevoAlimentoRow.classList.add('button-accion-fila', 'button-nuevo-alimento'); 
      btnNuevoAlimentoRow.innerHTML = '<i class="fas fa-plus"></i>'; // Icono
      btnNuevoAlimentoRow.title = "Crear nuevo alimento";
      btnNuevoAlimentoRow.dataset.bsToggle = "modal"; // Atributo para Bootstrap
      btnNuevoAlimentoRow.dataset.bsTarget = "#agregarAlimentoModal"; // Target del modal

      btnNuevoAlimentoRow.addEventListener('click', () => {
          if (isViewingHistoricalRegistro) return;
          currentTargetFoodRowForNewAlimento = nuevaFilaAlimento; // Guardar referencia a la fila
          document.getElementById('nuevoAlimentoFormRegistro').reset(); // Limpiar form del modal
          // Asegurar que los grupos estén cargados en el modal
          if (ALL_GRUPOS_ALIMENTICIOS_DATA.length === 0) {
              cargarGruposAlimenticiosParaModal(); // Cargar si aún no se han cargado
          }
      });

      cellAcciones.appendChild(btnEliminarAlimentoRow);
      cellAcciones.appendChild(btnNuevoAlimentoRow); 

        const otherCellsHTML = `
            <td><input type="text" class="input-tabla input-medida-equiv" name="medida_equiv_${foodRowId}" readonly></td>
            <td><input type="number" class="input-tabla input-numero input-porciones" name="porciones_${foodRowId}" min="0" step="0.1" value="${porcionesPreselect}"></td>
            <td><input type="number" class="input-tabla input-numero input-gramos" name="gramos_${foodRowId}" readonly></td>
            <td><input type="number" class="input-tabla input-numero input-kcal" name="kcal_${foodRowId}" readonly></td>
            <td><input type="number" class="input-tabla input-numero input-proteinas" name="proteinas_${foodRowId}" readonly></td>
            <td><input type="number" class="input-tabla input-numero input-carbohidratos" name="carbohidratos_${foodRowId}" readonly></td>
            <td><input type="number" class="input-tabla input-numero input-lipidos" name="lipidos_${foodRowId}" readonly></td>
            <td><input type="number" class="input-tabla input-numero input-n3" name="n3_${foodRowId}" readonly></td>
            <td><input type="number" class="input-tabla input-numero input-vit_a" name="vit_a_${foodRowId}" readonly></td>
            <td><input type="number" class="input-tabla input-numero input-vit_b12" name="vit_b12_${foodRowId}" readonly></td>
            <td><input type="number" class="input-tabla input-numero input-calcio" name="calcio_${foodRowId}" readonly></td>
            <td><input type="number" class="input-tabla input-numero input-hierro" name="hierro_${foodRowId}" readonly></td>
            <td><input type="number" class="input-tabla input-numero input-selenio" name="selenio_${foodRowId}" readonly></td>
            <td><input type="number" class="input-tabla input-numero input-zinc" name="zinc_${foodRowId}" readonly></td>
            <td><input type="number" class="input-tabla input-numero input-potasio" name="potasio_${foodRowId}" readonly></td>
            <td><input type="number" class="input-tabla input-numero input-sodio" name="sodio_${foodRowId}" readonly></td>
        `;
        const tempDiv = document.createElement('div');
        tempDiv.innerHTML = `<table><tr>${otherCellsHTML}</tr></table>`;
        Array.from(tempDiv.querySelector('tr').cells).forEach(cell => {
            nuevaFilaAlimento.appendChild(cell);
        });

        populateSelect(hiddenSelect, ALL_ALIMENTOS_DATA, 'id_alimento', 'nombre_alimento', 'Seleccione alimento...', alimentoIdPreselect, isViewingHistoricalRegistro);

        if (alimentoIdPreselect) {
            const alimentoData = ALL_ALIMENTOS_DATA.find(a => a.id_alimento.toString() === alimentoIdPreselect.toString());
            if (alimentoData) {
                dropdownButton.textContent = alimentoData.nombre_alimento;
                inputFiltroPanel.value = alimentoData.nombre_alimento;
                hiddenSelect.value = alimentoIdPreselect;
                datosAlimentoPorFilaDOM.set(nuevaFilaAlimento, alimentoData);
                actualizarValoresNutricionalesFilaAlimento(nuevaFilaAlimento, alimentoData, porcionesPreselect);
            } else {
                actualizarValoresNutricionalesFilaAlimento(nuevaFilaAlimento, null, porcionesPreselect);
            }
        } else {
            actualizarValoresNutricionalesFilaAlimento(nuevaFilaAlimento, null, porcionesPreselect);
        }
        
        // Aplicar estado editable después de crear la fila
        toggleEditableStateRegistro(!isViewingHistoricalRegistro);
    }

    document.addEventListener('click', (e) => {
        document.querySelectorAll('.alimento-dropdown-panel.visible').forEach((panel) => {
            const boton = panel._boton;
            if (panel.contains(e.target) || (boton && boton.contains(e.target))) return;
            cerrarPanelAlimento(panel);
        });
    });

        async function guardarNuevoAlimentoDesdeModal(formElement) {
        const submitButton = formElement.querySelector('button[type="submit"]');
        const originalButtonText = submitButton.innerHTML;
        submitButton.disabled = true;
        submitButton.innerHTML = '<i class="fas fa-spinner fa-spin me-2"></i>Guardando...';

        const formData = new FormData(formElement);
        const csrfTokenModal = formElement.querySelector('[name=csrfmiddlewaretoken]').value;

        const parseFloatOrNull = (value) => (value === null || String(value).trim() === '') ? null : parseFloat(value);
        const parseIntOrNull = (value) => (value === null || String(value).trim() === '') ? null : parseInt(value, 10);

        const data = {
            nombre_alimento: formData.get('nombre_alimento'),
            origen: formData.get('origen') || 'Personalizado',
            id_grupo_alimenticio: parseIntOrNull(formData.get('id_grupo_alimenticio')),
            medida: formData.get('medida'),
            numero_medida: parseFloatOrNull(formData.get('numero_medida')),
            masa: parseFloatOrNull(formData.get('cantidad_porcion')),
            kcal: parseFloatOrNull(formData.get('kcal')),
            proteinas_gr: parseFloatOrNull(formData.get('proteinas_gr')),
            carbohidratos_gr: parseFloatOrNull(formData.get('carbohidratos_gr')),
            lipidos_gr: parseFloatOrNull(formData.get('lipidos_gr')),
            n3_gr: parseFloatOrNull(formData.get('omega_gr')),
            vit_a_mcg: parseFloatOrNull(formData.get('vitamina_a_mcg')),
            vit_b12_mcg: parseFloatOrNull(formData.get('vitamina_b12_mcg')),
            calcio_mg: parseFloatOrNull(formData.get('calcio_mg')),
            hierro_mg: parseFloatOrNull(formData.get('hierro_mg')),
            selenio_mcg: parseFloatOrNull(formData.get('selenio_mcg')),
            zinc_mg: parseFloatOrNull(formData.get('zinc_mg')),
            potasio_mg: parseFloatOrNull(formData.get('potasio_mg')),
            sodio_mg: parseFloatOrNull(formData.get('sodio_mg')),
            id_nutricionista: ID_NUTRICIONISTA_REGISTRO
        };

        if (!data.nombre_alimento || !data.id_grupo_alimenticio || !data.medida || data.numero_medida === null || data.masa === null || data.kcal === null || data.proteinas_gr === null || data.lipidos_gr === null || data.carbohidratos_gr === null) {
            Swal.fire('Campos Incompletos', 'Por favor, complete todos los campos obligatorios (*) del nuevo alimento.', 'warning');
            submitButton.disabled = false;
            submitButton.innerHTML = originalButtonText;
            return;
        }

        let rawResponse; // Para inspeccionar la respuesta cruda si es necesario

        try {
            
            rawResponse = await fetchProtegido('https://nutrilinkapi-production.up.railway.app/api_nutrilink/alimento/guardar_alimento', {
                method: 'POST',
                headers: {
                    'X-CSRFToken': csrfTokenModal 
                },
                body: JSON.stringify(data)
            });

            const result = await rawResponse.json(); // Intentar parsear JSON siempre

            if (rawResponse.ok) { // Éxito HTTP (200-299) - El alimento DEBERÍA estar guardado
                Swal.fire({
                    icon: 'success',
                    title: '¡Alimento Guardado!',
                    text: result.mensaje || 'El alimento ha sido procesado. La página se recargará.',
                    timer: 2000, 
                    showConfirmButton: false
                }).then(() => {
                    const modalElement = formElement.closest('.modal');
                    if (modalElement) {
                        const modalInstance = bootstrap.Modal.getInstance(modalElement);
                        if (modalInstance) modalInstance.hide();
                        
                        modalElement.addEventListener('hidden.bs.modal', function onModalHidden() {
                            window.location.reload();
                            modalElement.removeEventListener('hidden.bs.modal', onModalHidden);
                        }, { once: true });
                    } else {
                        window.location.reload();
                    }
                });
            } else {
                // Error HTTP (4xx, 5xx)
                let errorMessage = `Error ${rawResponse.status}: `;
                errorMessage += result.mensaje || result.detail || 'Error al guardar el alimento.';
                Swal.fire('Error', errorMessage, 'error');
                submitButton.disabled = false;
                submitButton.innerHTML = originalButtonText;
            }
        } catch (error) { // Errores de red, o si rawResponse.json() falla
            console.error('Error al crear alimento desde modal:', error);
            let errorMsg = 'No se pudo conectar con el servidor o procesar la respuesta.';
            if (error.message) {
                errorMsg = `Error: ${error.message}`;
            }
            Swal.fire('Error de Conexión', errorMsg, 'error');
            submitButton.disabled = false;
            submitButton.innerHTML = originalButtonText;
        }
    }

    function getSelectedMealTimeIdsDOM() {
        const selected = [];
        tiemposComidaContainer.querySelectorAll('.select-tiempo-comida-block').forEach(select => {
            if (select.value && select.value !== "") selected.push(parseInt(select.value));
        });
        return selected;
    }

    function updateAllMealTimeSelects() {
        const allBlockSelects = tiemposComidaContainer.querySelectorAll('.select-tiempo-comida-block');
        const overallSelectedIds = getSelectedMealTimeIdsDOM();

        allBlockSelects.forEach(currentSelect => {
            const blockDiv = currentSelect.closest('.tiempo-comida-block');
            const currentValueForThisSelect = blockDiv.dataset.tiempoId ? parseInt(blockDiv.dataset.tiempoId) : null;

            const availableForThisSelect = ALL_TIEMPOS_COMIDA_DATA.filter(time => {
                return time.id_tiempo_comida === currentValueForThisSelect ||
                       !overallSelectedIds.some(id => id === time.id_tiempo_comida && id !== currentValueForThisSelect);
            });

            const currentlySelectedValueInDOM = currentSelect.value;
            populateSelect(currentSelect, availableForThisSelect, 'id_tiempo_comida', 'descripcion', 'Seleccionar Tiempo...', currentValueForThisSelect, isViewingHistoricalRegistro);

            if (currentValueForThisSelect && currentSelect.value != currentValueForThisSelect) {
                 if (availableForThisSelect.some(opt => opt.id_tiempo_comida == currentValueForThisSelect)) {
                    currentSelect.value = currentValueForThisSelect;
                 } else if (currentlySelectedValueInDOM && availableForThisSelect.some(opt => opt.id_tiempo_comida.toString() === currentlySelectedValueInDOM)) {
                    currentSelect.value = currentlySelectedValueInDOM;
                    blockDiv.dataset.tiempoId = currentlySelectedValueInDOM;
                 } else {
                    blockDiv.dataset.tiempoId = "";
                    if (currentSelect.options.length > 0) currentSelect.selectedIndex = 0; 
                 }
            } else if (!currentValueForThisSelect && currentSelect.value !== "") {
                blockDiv.dataset.tiempoId = currentSelect.value;
            }
        });
        updateAddMealButtonState();
    }

    function updateAddMealButtonState() {
        if (!btnAnadirTiempoComida || !ALL_TIEMPOS_COMIDA_DATA) return;
        
        if (isViewingHistoricalRegistro) {
            btnAnadirTiempoComida.style.display = 'none';
            
            return;
        }

        const numBloquesActuales = tiemposComidaContainer.querySelectorAll('.tiempo-comida-block').length;
        const numTotalTiemposComida = ALL_TIEMPOS_COMIDA_DATA.length;

        if (ALL_TIEMPOS_COMIDA_DATA.length > 0 && numBloquesActuales < numTotalTiemposComida) {
            btnAnadirTiempoComida.style.display = 'inline-block';
            btnAnadirTiempoComida.disabled = false;
        } else {
            btnAnadirTiempoComida.style.display = 'none';
            
        }
    }

    async function handleDeleteMealTimeBlock(blockDiv) {
        if (isViewingHistoricalRegistro) {
            Swal.fire('Acción no permitida', 'No se pueden eliminar tiempos de comida de un registro histórico.', 'warning');
            return;
        }
        const tiempoComidaId = blockDiv.dataset.tiempoId;
        const nombreTiempoComida = ALL_TIEMPOS_COMIDA_DATA.find(tc => tc.id_tiempo_comida.toString() === tiempoComidaId)?.descripcion || `ID ${tiempoComidaId}`;

        if (!tiempoComidaId) {
            cerrarPanelesDentro(blockDiv);
            blockDiv.remove();
            updateAllMealTimeSelects();
            reorderMealTimeBlocksByTime();
            Swal.fire('Eliminado localmente', 'El tiempo de comida (aún no guardado) se ha quitado de la vista.', 'info');
            return;
        }

        const result = await Swal.fire({
            title: `¿Eliminar "${nombreTiempoComida}"?`,
            text: "Se eliminarán todos los alimentos registrados para este tiempo de comida en la base de datos. Esta acción no se puede deshacer.",
            icon: 'warning',
            showCancelButton: true,
            confirmButtonColor: '#d33',
            cancelButtonColor: '#3085d6',
            confirmButtonText: 'Sí, eliminarlo',
            cancelButtonText: 'Cancelar'
        });

        if (result.isConfirmed) {
            Swal.fire({
                title: 'Eliminando...',
                text: `Eliminando todos los registros para ${nombreTiempoComida}.`,
                allowOutsideClick: false,
                didOpen: () => { Swal.showLoading(); }
            });

            try {
                const url = `https://nutrilinkapi-production.up.railway.app/api_nutrilink/dieta/borrar_detalle_tiempo_comida?pacienteId=${pacienteId}&tiempoComidaId=${tiempoComidaId}`;
                const response = await fetchAPI(url, `registros de ${nombreTiempoComida}`, {
                    method: 'DELETE',
                    headers: { 'X-CSRFToken': csrfToken }
                });

                if (response && response.status === 'success') {
                    Swal.fire('¡Eliminado!', `${nombreTiempoComida} y sus alimentos han sido eliminados.`, 'success');
                    blockDiv.querySelectorAll('tr[data-food-row-id]').forEach(foodRow => datosAlimentoPorFilaDOM.delete(foodRow));
                    cerrarPanelesDentro(blockDiv);
                    blockDiv.remove();
                    updateAllMealTimeSelects();
                    reorderMealTimeBlocksByTime();
                    await cargarYMostrarResumenNutricionalYDetalles(registroDateSelectorEl.value === "current" ? null : registroDateSelectorEl.value, 
                                                                  registroDateSelectorEl.value === "current" ? null : registroDateSelectorEl.options[registroDateSelectorEl.selectedIndex].dataset.fechaDieta);
                } else {
                    throw new Error(response.mensaje || `No se pudo eliminar ${nombreTiempoComida}.`);
                }
            } catch (error) {
                Swal.fire('Error', `Error al eliminar ${nombreTiempoComida}: ${error.message}`, 'error');
            }
        }
    }

    async function handleDeleteFoodRow(foodRowElement) {
        if (isViewingHistoricalRegistro) {
            Swal.fire('Acción no permitida', 'No se pueden eliminar alimentos de un registro histórico.', 'warning');
            return;
        }
        const hiddenAlimentoSelect = foodRowElement.querySelector('.select-alimento-hidden');
        const alimentoId = hiddenAlimentoSelect ? hiddenAlimentoSelect.value : null;
        const alimentoData = alimentoId ? ALL_ALIMENTOS_DATA.find(a => a.id_alimento.toString() === alimentoId) : null;
        const nombreAlimento = alimentoData ? alimentoData.nombre_alimento : 'este alimento';

        const mealTimeBlock = foodRowElement.closest('.tiempo-comida-block');
        const tiempoComidaId = mealTimeBlock ? mealTimeBlock.dataset.tiempoId : null;

        if (!alimentoId || !tiempoComidaId) { // Alimento no guardado o bloque no guardado
            const tbody = foodRowElement.closest('tbody');
            if (tbody && tbody.rows.length > 1) {
                datosAlimentoPorFilaDOM.delete(foodRowElement);
                cerrarPanelesDentro(foodRowElement);
                foodRowElement.remove();
            } else {
                cerrarPanelesDentro(foodRowElement);
                const dropdownContainer = foodRowElement.querySelector('.alimento-searchable-dropdown');
                if (dropdownContainer) {
                    dropdownContainer.querySelector('.alimento-dropdown-button').textContent = 'Seleccione alimento...';
                    dropdownContainer.querySelector('.input-filtro-alimento-panel').value = "";
                    const hiddenSelect = dropdownContainer.querySelector('.select-alimento-hidden');
                    if(hiddenSelect) hiddenSelect.value = "";
                }
                foodRowElement.querySelector('.input-porciones').value = "1";
                actualizarValoresNutricionalesFilaAlimento(foodRowElement, null, 1);
                datosAlimentoPorFilaDOM.delete(foodRowElement);
            }
            return;
        }

        const result = await Swal.fire({
            title: `¿Eliminar "${nombreAlimento}"?`,
            text: `Se eliminará ${nombreAlimento} de este tiempo de comida en la base de datos.`,
            icon: 'warning',
            showCancelButton: true,
            confirmButtonColor: '#d33',
            cancelButtonColor: '#3085d6',
            confirmButtonText: 'Sí, eliminar',
            cancelButtonText: 'Cancelar'
        });

        if (result.isConfirmed) {
             Swal.fire({
                title: 'Eliminando...',
                text: `Eliminando ${nombreAlimento}.`,
                allowOutsideClick: false,
                didOpen: () => { Swal.showLoading(); }
            });

            try {
                const url = `https://nutrilinkapi-production.up.railway.app/api_nutrilink/dieta/borrar_alimento_detalle_dieta?pacienteId=${pacienteId}&alimentoId=${alimentoId}&tiempoComidaId=${tiempoComidaId}`;
                const response = await fetchAPI(url, `alimento ${nombreAlimento}`, {
                    method: 'DELETE',
                    headers: { 'X-CSRFToken': csrfToken }
                });

                if (response && response.status === 'success') {
                    Swal.fire('¡Eliminado!', `${nombreAlimento} ha sido eliminado.`, 'success');
                    const tbody = foodRowElement.closest('tbody');
                    if (tbody && tbody.rows.length > 1) {
                        datosAlimentoPorFilaDOM.delete(foodRowElement);
                        cerrarPanelesDentro(foodRowElement);
                        foodRowElement.remove();
                    } else {
                        cerrarPanelesDentro(foodRowElement);
                        const dropdownContainer = foodRowElement.querySelector('.alimento-searchable-dropdown');
                        if (dropdownContainer) {
                            dropdownContainer.querySelector('.alimento-dropdown-button').textContent = 'Seleccione alimento...';
                            dropdownContainer.querySelector('.input-filtro-alimento-panel').value = "";
                            const hiddenSelect = dropdownContainer.querySelector('.select-alimento-hidden');
                            if(hiddenSelect) hiddenSelect.value = "";
                        }
                        foodRowElement.querySelector('.input-porciones').value = "1";
                        actualizarValoresNutricionalesFilaAlimento(foodRowElement, null, 1);
                        datosAlimentoPorFilaDOM.delete(foodRowElement);
                    }
                    await cargarYMostrarResumenNutricionalYDetalles(registroDateSelectorEl.value === "current" ? null : registroDateSelectorEl.value, 
                                                                  registroDateSelectorEl.value === "current" ? null : registroDateSelectorEl.options[registroDateSelectorEl.selectedIndex].dataset.fechaDieta);
                } else {
                    throw new Error(response.mensaje || `No se pudo eliminar ${nombreAlimento}.`);
                }
            } catch (error) {
                 Swal.fire('Error', `Error al eliminar ${nombreAlimento}: ${error.message}`, 'error');
            }
        }
    }

    function reorderMealTimeBlocksByTime() {
        const blocks = Array.from(tiemposComidaContainer.querySelectorAll('.tiempo-comida-block'));
        if (blocks.length <= 1) return;

        blocks.sort((a, b) => {
            const timeA = a.dataset.hora;
            const timeB = b.dataset.hora;
            if (!timeA && !timeB) return 0;
            if (!timeA) return 1; // Los sin hora al final
            if (!timeB) return -1;
            return timeA.localeCompare(timeB);
        });

        blocks.forEach(block => tiemposComidaContainer.appendChild(block));
    }

    tiemposComidaContainer.addEventListener('change', (event) => {
        if (isViewingHistoricalRegistro) return;
        const target = event.target;
        const foodRow = target.closest('tr[data-food-row-id]');
        const blockDiv = target.closest('.tiempo-comida-block');

        if (target.classList.contains('select-tiempo-comida-block') && blockDiv) {
            blockDiv.dataset.tiempoId = target.value;
            updateAllMealTimeSelects();
        } else if (target.classList.contains('input-hora-block') && blockDiv) {
            blockDiv.dataset.hora = target.value;
            reorderMealTimeBlocksByTime();
        } else if (target.classList.contains('select-alimento-hidden') && foodRow) {
            const alimentoId = target.value;
            const porcionesInput = foodRow.querySelector('.input-porciones');

            if (alimentoId && ALL_ALIMENTOS_DATA) {
                const alimentoSeleccionado = ALL_ALIMENTOS_DATA.find(a => a.id_alimento.toString() === alimentoId);
                datosAlimentoPorFilaDOM.set(foodRow, alimentoSeleccionado);
                if (!porcionesInput.value) porcionesInput.value = "1";
                actualizarValoresNutricionalesFilaAlimento(foodRow, alimentoSeleccionado, porcionesInput.value || "1");
            } else {
                datosAlimentoPorFilaDOM.delete(foodRow);
                actualizarValoresNutricionalesFilaAlimento(foodRow, null, 0);
                const dropdownButton = foodRow.querySelector('.alimento-dropdown-button');
                if(dropdownButton) dropdownButton.textContent = 'Seleccione alimento...';
            }
        }
    });

    tiemposComidaContainer.addEventListener('input', (event) => {
        if (isViewingHistoricalRegistro) return;
        const target = event.target;
        const foodRow = target.closest('tr[data-food-row-id]');
        if (target.classList.contains('input-porciones') && foodRow) {
            const alimentoData = datosAlimentoPorFilaDOM.get(foodRow);
            const porciones = parseFloat(target.value);
            if (alimentoData) {
                actualizarValoresNutricionalesFilaAlimento(foodRow, alimentoData, isNaN(porciones) ? 0 : porciones);
            }
        }
    });

    tiemposComidaContainer.addEventListener('click', (event) => {

        const clickedDeleteButton = event.target.closest('.button-eliminar-alimento');
        const clickedNewAlimentoButton = event.target.closest('.button-nuevo-alimento');

        if (clickedDeleteButton) {
            const foodRow = clickedDeleteButton.closest('tr[data-food-row-id]');
            if (foodRow) {
                handleDeleteFoodRow(foodRow);
            }
            return; 
        }
        
        if (clickedNewAlimentoButton) {
            if (isViewingHistoricalRegistro) {
                 Swal.fire('Acción no permitida', 'No se pueden crear nuevos alimentos en un registro histórico.', 'warning');
                 return; // Salir
            }
            // Guardar referencia a la fila desde donde se hizo clic para el nuevo alimento
            currentTargetFoodRowForNewAlimento = clickedNewAlimentoButton.closest('tr[data-food-row-id]');
            
            const nuevoAlimentoForm = document.getElementById('nuevoAlimentoFormRegistro');
            if (nuevoAlimentoForm) nuevoAlimentoForm.reset(); // Limpiar form del modal

            // Asegurar que los grupos estén cargados en el modal
            if (ALL_GRUPOS_ALIMENTICIOS_DATA.length === 0) {
                cargarGruposAlimenticiosParaModal(); // Cargar si aún no se han cargado
            }
            
            // Mostrar el modal de Bootstrap
            const agregarAlimentoModalEl = document.getElementById('agregarAlimentoModal');
            if (agregarAlimentoModalEl) {
                // Obtener la instancia del modal si ya existe, o crear una nueva.
                let modalInstance = bootstrap.Modal.getInstance(agregarAlimentoModalEl);
                if (!modalInstance) {
                    modalInstance = new bootstrap.Modal(agregarAlimentoModalEl);
                }
                modalInstance.show();
            }
            return;
        }

    });

    if (btnAnadirTiempoComida) {
        btnAnadirTiempoComida.addEventListener('click', () => {
            if (isViewingHistoricalRegistro) return; // Doble check
            createMealTimeBlock(); 
            reorderMealTimeBlocksByTime();
        });
    }

    if (btnGuardarRegistroCompleto) {
        btnGuardarRegistroCompleto.addEventListener('click', async () => {
            if (isViewingHistoricalRegistro) {
                Swal.fire('Acción no permitida', 'No se puede guardar un registro histórico. Seleccione "Registro Actual" para editar.', 'warning');
                return;
            }
            const notasAGuardar = notasGeneralesTextarea.value;
            const detallesAGuardar = [];
            let esValidoGeneral = true;

            tiemposComidaContainer.querySelectorAll('.tiempo-comida-block').forEach(blockDiv => {
                const tiempoComidaSelect = blockDiv.querySelector('.select-tiempo-comida-block');
                const horaInput = blockDiv.querySelector('.input-hora-block');
                const tiempoComidaId = tiempoComidaSelect.value;
                const horaTiempoComida = horaInput.value;

                let tieneAlimentosValidosEsteBloque = false;
                blockDiv.querySelectorAll('tbody tr[data-food-row-id]').forEach(foodRow => {
                    const hiddenAlimentoSelect = foodRow.querySelector('.select-alimento-hidden');
                    const porcionesInput = foodRow.querySelector('.input-porciones');
                    const alimentoId = hiddenAlimentoSelect.value;
                    const porciones = parseFloat(porcionesInput.value);
                    if (alimentoId && !isNaN(porciones) && porciones > 0) {
                        tieneAlimentosValidosEsteBloque = true;
                    }
                });

                if (!tiempoComidaId || !horaTiempoComida) {
                    if (tieneAlimentosValidosEsteBloque || // Si tiene alimentos válidos pero falta tiempo/hora
                        (blockDiv.querySelectorAll('tbody tr[data-food-row-id]').length > 0 && 
                         blockDiv.querySelector('tbody tr[data-food-row-id] .select-alimento-hidden').value)) { // Si hay alguna fila con alimento seleccionado, aunque las porciones sean 0
                         esValidoGeneral = false;
                         tiempoComidaSelect.style.borderColor = !tiempoComidaId ? 'red' : '';
                         horaInput.style.borderColor = !horaTiempoComida ? 'red' : '';
                         return; // Sale del forEach de bloques
                    } else { // Bloque sin alimentos y sin tiempo/hora, se ignora
                        tiempoComidaSelect.style.borderColor = '';
                        horaInput.style.borderColor = '';
                    }
                } else {
                    tiempoComidaSelect.style.borderColor = '';
                    horaInput.style.borderColor = '';
                }


                blockDiv.querySelectorAll('tbody tr[data-food-row-id]').forEach(foodRow => {
                    const hiddenAlimentoSelect = foodRow.querySelector('.select-alimento-hidden');
                    const dropdownButton = foodRow.querySelector('.alimento-dropdown-button');
                    const porcionesInput = foodRow.querySelector('.input-porciones');
                    const alimentoId = hiddenAlimentoSelect.value;
                    const porciones = parseFloat(porcionesInput.value);

                    if (alimentoId && !isNaN(porciones) && porciones > 0) {
                        if(dropdownButton) dropdownButton.style.borderColor = '';
                        porcionesInput.style.borderColor = '';
                        detallesAGuardar.push({
                            pacienteId: parseInt(pacienteId),
                            horaTiempoComida: horaTiempoComida,
                            tiempoComidaId: parseInt(tiempoComidaId),
                            numeroPorciones: porciones,
                            alimentoId: parseInt(alimentoId),
                            notas: notasAGuardar // Se envía en cada detalle
                        });
                    } else if (alimentoId && (isNaN(porciones) || porciones <= 0)) { // Alimento seleccionado pero porciones inválidas
                        esValidoGeneral = false;
                        if(dropdownButton) dropdownButton.style.borderColor = '';
                        porcionesInput.style.borderColor = 'red';
                    } else if (!alimentoId && porcionesInput.value && porcionesInput.value !== "1" && parseFloat(porcionesInput.value) > 0) { // Porciones ingresadas pero sin alimento
                        esValidoGeneral = false;
                        if(dropdownButton) dropdownButton.style.borderColor = 'red';
                        porcionesInput.style.borderColor = '';
                    } else {
                        // Fila vacía o con alimento y porciones 0/NaN (ya manejado arriba) o sin alimento y porciones default
                        if(dropdownButton) dropdownButton.style.borderColor = '';
                        porcionesInput.style.borderColor = '';
                    }
                });
            });

            if (!esValidoGeneral) {
                Swal.fire('Campos incompletos', 'Por favor, complete todos los campos obligatorios (Tiempo, Hora, Alimento, Porciones > 0) en cada registro con alimentos. Los bloques vacíos se ignorarán.', 'warning');
                return;
            }

            if (detallesAGuardar.length === 0 && !notasAGuardar.trim()) {
                 Swal.fire('Sin datos', 'No hay registros de comida válidos ni notas para guardar.', 'info');
                 return;
            }


            Swal.fire({
                title: 'Guardando Registro',
                text: 'Por favor, espere...',
                allowOutsideClick: false,
                didOpen: () => { Swal.showLoading(); }
            });

            let promesasGuardado = [];
            if (detallesAGuardar.length > 0) {
                // Si hay detalles de alimentos, la nota general se envía con cada uno.
                promesasGuardado = detallesAGuardar.map(detalle =>
                    fetchAPI('https://nutrilinkapi-production.up.railway.app/api_nutrilink/dieta/guardar_detalle_dieta', 'detalle de dieta', {
                        method: 'POST',
                        headers: {'X-CSRFToken': csrfToken },
                        body: JSON.stringify(detalle)
                    }).catch(error => ({ error: true, message: error.message, detalle }))
                );
            } else if (notasAGuardar.trim()) { 
                // Aquí se envía un payload especial solo con notas.
                const payloadSoloNotas = {
                    pacienteId: parseInt(pacienteId),
                    notas: notasAGuardar,
                };
                promesasGuardado.push(
                     fetchAPI('https://nutrilinkapi-production.up.railway.app/api_nutrilink/dieta/guardar_detalle_dieta', 'notas de dieta', {
                        method: 'POST',
                        headers: {'X-CSRFToken': csrfToken },
                        body: JSON.stringify(payloadSoloNotas)
                    }).catch(error => ({ error: true, message: error.message, detalle: { notas: notasAGuardar } }))
                );
            }


            try {
                const resultados = await Promise.all(promesasGuardado);
                const errores = resultados.filter(r => r.error);

                if (errores.length > 0) {
                    const mensajesError = errores.map(e => {
                        const tipo = e.detalle.alimentoId ? `Alimento ID ${e.detalle.alimentoId}` : (e.detalle.notas ? "Notas generales" : "Registro");
                        return `${tipo}: ${e.message}`;
                    }).join('<br>');
                    Swal.fire('Error al Guardar', `Algunos datos no se pudieron guardar:<br>${mensajesError}`, 'error');
                } else {
                    await Swal.fire('¡Guardado!', 'El registro dietario ha sido guardado exitosamente.', 'success');
                    Swal.fire({
                        title: 'Actualizando resumen...',
                        text: 'Por favor, espera.',
                        allowOutsideClick: false,
                        didOpen: () => {
                            Swal.showLoading();
                        }
                    });
                    // Después de guardar, recargar los datos del registro actual
                    try {
                        await cargarYMostrarResumenNutricionalYDetalles(null, null); 
                        await loadRegistroDates(); 
                        registroDateSelectorEl.value = "current"; 
                        Swal.close(); // Cerrar el loader de "Actualizando resumen"
                    } catch (errorCarga) {
                        console.error("Error al recargar datos después de guardar:", errorCarga);
                        Swal.fire('Error', 'Los datos se guardaron, pero hubo un problema al actualizar la vista.', 'error');
                    }
                }
            } catch (errorGeneral) {
                Swal.fire('Error Crítico', `Ocurrió un error inesperado al procesar los guardados: ${errorGeneral.message}`, 'error');
            }
        });
    }
    
    async function loadRegistroDates() {
    if (!registroDateSelectorEl) {
        console.warn("El elemento registroDateSelectorEl no fue encontrado. No se pueden cargar fechas.");
        return;
    }
    registroDateSelectorEl.innerHTML = '<option value="" selected disabled>Cargando fechas...</option>';
    try {
        const response = await fetchAPI(`https://nutrilinkapi-production.up.railway.app/api_nutrilink/dieta/registros_dieta_por_fecha?pacienteId=${pacienteId}`, 'fechas de registros');
        if (response.status === 'success' && response.data) {
            registroDateSelectorEl.innerHTML = '<option value="current" selected>Registro Actual (Editable)</option>';
            // Ordenar por fecha descendente usando solo el string
            const sortedDates = response.data.sort((a, b) => b.fecha_dieta.localeCompare(a.fecha_dieta));
            sortedDates.forEach(registro => {
                const option = document.createElement('option');
                option.value = registro.id_dieta;
                option.dataset.fechaDieta = registro.fecha_dieta;
                // Formatear manualmente la fecha a DD de mes de YYYY
                const [year, month, day] = registro.fecha_dieta.split('-');
                const meses = [
                    'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
                    'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'
                ];
                option.textContent = `Registro del ${parseInt(day)} de ${meses[parseInt(month) - 1]} de ${year}`;
                registroDateSelectorEl.appendChild(option);
            });
            if (response.data.length === 0) {
                registroDateSelectorEl.innerHTML += '<option value="" disabled>No hay registros anteriores</option>';
            }
        } else {
            registroDateSelectorEl.innerHTML = '<option value="current" selected>Registro Actual (Editable)</option>';
            registroDateSelectorEl.innerHTML += '<option value="" disabled>No hay registros anteriores o error</option>';
            console.warn('No se encontraron fechas de registros o hubo un error al cargar fechas:', response.mensaje);
        }
        } catch (error) {
            console.error("Error en loadRegistroDates:", error);
            if (registroDateSelectorEl) {
                registroDateSelectorEl.innerHTML = '<option value="current" selected>Registro Actual (Editable)</option>';
                registroDateSelectorEl.innerHTML += '<option value="" disabled>Error al cargar fechas</option>';
            }
        }
    }

        async function cargarYMostrarResumenNutricionalYDetalles(idDietaParaCargar = null, fechaDietaParaCargar = null) {
        if (!pacienteId) {
            if (adecuacionStatusDiv) {
                adecuacionStatusDiv.textContent = "ID de paciente no disponible.";
                adecuacionStatusDiv.className = 'info';
            }
            return;
        }
        graficoAdecuacionContainerEl = document.querySelector('.grafico-adecuacion-container');

        // --- VERIFICACIÓN DE DATOS DE HISTORIAL CLÍNICO (NAF, Factor Patológico) ---
        try {
            const urlActividadFisica = `https://nutrilinkapi-production.up.railway.app/api_nutrilink/paciente/obtener_actividad_fisica/${pacienteId}`;
            const actividadFisicaResponse = await fetchAPI(urlActividadFisica, 'factor de actividad física');
            if (!actividadFisicaResponse || actividadFisicaResponse.id_actividad_fisica === null || actividadFisicaResponse.valor_naf === null) {
                let mensaje = "El factor de actividad física no ha sido asignado o no se pudo obtener.";
                if (actividadFisicaResponse && actividadFisicaResponse.mensaje) mensaje = actividadFisicaResponse.mensaje;
                else if (actividadFisicaResponse && actividadFisicaResponse.id_actividad_fisica === null) mensaje = "El factor de actividad física no ha sido asignado.";
                throw { type: 'falta_actividad', message: `Falta el factor de actividad física. ${mensaje}` };
            }
            const urlFactorPatologico = `https://nutrilinkapi-production.up.railway.app/api_nutrilink/paciente/obtener_factor_patologico/${pacienteId}`;
            const factorPatologicoResponse = await fetchAPI(urlFactorPatologico, 'factor patológico');
            if (!factorPatologicoResponse || factorPatologicoResponse.descripcion === null || factorPatologicoResponse.valor_factor === null) {
                let mensaje = "El factor patológico no ha sido asignado o no se pudo obtener.";
                if (factorPatologicoResponse && factorPatologicoResponse.mensaje) mensaje = factorPatologicoResponse.mensaje;
                else if (factorPatologicoResponse && factorPatologicoResponse.descripcion === null) mensaje = "El factor patológico no ha sido asignado.";
                throw { type: 'falta_dato_historial', message: `Falta el factor patológico. ${mensaje}` };
            }
        } catch (error) {
            console.error("Error durante la verificación de datos del historial clínico:", error);
            let redirectUrlBase = "";
            let urlModule = "";
            if (error.type === 'falta_actividad' || error.type === 'falta_dato_historial') {
                const faltaActividad = error.type === 'falta_actividad';
                redirectUrlBase = faltaActividad
                    ? "{% url 'patients:metricas' id_paciente=0 %}"
                    : "{% url 'patients:historial-clinico' id_paciente=0 %}";
                urlModule = faltaActividad ? "metricas" : "historial-clinico";
                const titulo = faltaActividad ? 'Falta la actividad física' : 'Faltan Datos del Historial';
                const texto = faltaActividad
                    ? `${error.message} Selecciónela en Antropometría y requerimientos.`
                    : `${error.message} No es posible continuar. Por favor, completa el historial clínico.`;
                const boton = faltaActividad ? 'Ir a Antropometría' : 'Ir a Historial Clínico';
                Swal.fire({ title: titulo, text: texto, icon: 'warning', confirmButtonText: boton, allowOutsideClick: false, allowEscapeKey: false })
                .then((result) => { if (result.isConfirmed) { const pId = document.getElementById('paciente-id').value; if (!pId) { Swal.fire("Error Interno", "No se pudo obtener ID del paciente.", "error"); return; } let url = redirectUrlBase.replace('0', pId); if (redirectUrlBase.startsWith("{%") || url.includes("/0/")) { url = `/patients/${pId}/${urlModule}/`; } window.location.href = url; }});
            } else {
                Swal.fire('Error Crítico', `No se pudieron verificar los datos del historial clínico: ${error.message}.`, 'error');
            }
            if(adecuacionStatusDiv) { adecuacionStatusDiv.textContent = `Error: ${error.message || "Problema al verificar historial."}`; adecuacionStatusDiv.className = 'error'; }
            toggleEditableStateRegistro(false); if (btnAnadirTiempoComida) btnAnadirTiempoComida.disabled = true; if (btnGuardarRegistroCompleto) btnGuardarRegistroCompleto.disabled = true; return;
        }

        // --- VERIFICACIÓN DE REQUERIMIENTOS NUTRICIONALES ---
        try {
            const urlRequerimientos = `https://nutrilinkapi-production.up.railway.app/api_nutrilink/requerimientos/obtener_requerimientos?pacienteId=${pacienteId}`;
            const requerimientosResponse = await fetchAPI(urlRequerimientos, 'requerimientos del paciente');
            if (!requerimientosResponse || requerimientosResponse.status !== "success" || !requerimientosResponse.data || requerimientosResponse.data.id_requerimientos === null) {
                throw new Error(requerimientosResponse?.mensaje || "No se encontraron requerimientos válidos.");
            }
        } catch (error) {
            console.error("Error durante la verificación de requerimientos:", error.message);
            const mensajeErrorApiNoRequerimientos = "No se encontraron requerimientos guardados";
             if (error.message && error.message.toLowerCase().includes(mensajeErrorApiNoRequerimientos.toLowerCase())) {
                Swal.fire({ title: 'Faltan Requerimientos Nutricionales', text: 'No es posible realizar el registro de dieta sin antes guardar los requerimientos. Vuelve a la sección "Antropometría y Requerimientos".', icon: 'warning', confirmButtonText: 'Ir a Antropometría', allowOutsideClick: false, allowEscapeKey: false })
                .then((result) => { if (result.isConfirmed) { const pId = document.getElementById('paciente-id').value; if (!pId) { Swal.fire("Error Interno", "No se pudo obtener ID del paciente.", "error"); return; } let urlMetricas = "{% url 'patients:metricas' id_paciente=0 %}".replace('0', pId); if ("{% url 'patients:metricas' id_paciente=0 %}".startsWith("{%") || urlMetricas.includes("/0/")) { urlMetricas = `/patients/${pId}/metricas/`; } window.location.href = urlMetricas; }});
                if(adecuacionStatusDiv) {adecuacionStatusDiv.textContent = "Atención: No hay requerimientos nutricionales guardados."; adecuacionStatusDiv.className = 'warning';}
            } else { Swal.fire('Error Crítico', `No se pudieron verificar los requerimientos: ${error.message}.`, 'error'); if(adecuacionStatusDiv) {adecuacionStatusDiv.textContent = `Error al verificar requerimientos: ${error.message}`; adecuacionStatusDiv.className = 'error';} }
            toggleEditableStateRegistro(false); if (btnAnadirTiempoComida) btnAnadirTiempoComida.disabled = true; if (btnGuardarRegistroCompleto) btnGuardarRegistroCompleto.disabled = true; return;
        }

        // --- CONFIGURACIÓN INICIAL Y LIMPIEZA DE UI ---
        const esRegistroHistorico = !!idDietaParaCargar;
        isViewingHistoricalRegistro = esRegistroHistorico;

        const tituloFecha = esRegistroHistorico && fechaDietaParaCargar 
            ? `del ${new Date(`${String(fechaDietaParaCargar).slice(0, 10)}T00:00:00`).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' })}` // Medianoche local: con Z se veía el día anterior en Chile
            : 'actual';
        if (adecuacionStatusDiv) {
            adecuacionStatusDiv.textContent = `Cargando datos del registro ${tituloFecha}...`;
            adecuacionStatusDiv.className = 'loading';
        }
        
        if (tiemposComidaContainer) tiemposComidaContainer.innerHTML = '';
        mealTimeBlockCounter = 0;
        datosAlimentoPorFilaDOM.clear();
        if (esRegistroHistorico) { 
            if (notasGeneralesTextarea) notasGeneralesTextarea.value = '';
        }

        if (tablaResumenAdecuacionBodyEl) {
            tablaResumenAdecuacionBodyEl.querySelectorAll('td[data-consumido], td[data-requerimiento], td[data-adecuacion]').forEach(td => td.textContent = '-');
        }
        
        if (graficoAdecuacionContainerEl) {
            graficoAdecuacionContainerEl.innerHTML = '<p>Cargando gráfico...</p>';
        } else { // Recrear si no existe
            const adecuacionSection = document.getElementById('adecuacion-registro-section');
            if (adecuacionSection) {
                graficoAdecuacionContainerEl = document.createElement('div');
                graficoAdecuacionContainerEl.classList.add('grafico-adecuacion-container');
                graficoAdecuacionContainerEl.innerHTML = '<p>Cargando gráfico...</p>';
                const statusDivSibling = adecuacionSection.querySelector('#adecuacion-status');
                if (statusDivSibling) adecuacionSection.insertBefore(graficoAdecuacionContainerEl, statusDivSibling);
                else {
                    const h3Adecuacion = adecuacionSection.querySelector('h3');
                    if (h3Adecuacion && h3Adecuacion.nextSibling) adecuacionSection.insertBefore(graficoAdecuacionContainerEl, h3Adecuacion.nextSibling);
                    else if (h3Adecuacion) adecuacionSection.appendChild(graficoAdecuacionContainerEl);
                }
            }
        }

        // --- LÓGICA PRINCIPAL DE CARGA DE DATOS ---
        try {
            let urlResumen, urlDetalles;
            let idDietaParamQuery = '';

            if (esRegistroHistorico) {
                urlResumen = `https://nutrilinkapi-production.up.railway.app/api_nutrilink/dieta/obtener_resumen_nutricional_por_id_dieta?pacienteId=${pacienteId}&idDieta=${idDietaParaCargar}`;
                const fechaParaDetalles = fechaDietaParaCargar;
                if (!fechaParaDetalles) throw new Error("Fecha no disponible para cargar detalles del registro histórico.");
                urlDetalles = `https://nutrilinkapi-production.up.railway.app/api_nutrilink/dieta/detalles_dieta?pacienteId=${pacienteId}&fecha=${fechaParaDetalles}`;
                idDietaParamQuery = `&id_dieta=${idDietaParaCargar}`;
            } else {
                urlResumen = `https://nutrilinkapi-production.up.railway.app/api_nutrilink/dieta/obtener_resumen_nutricional?pacienteId=${pacienteId}`;
                urlDetalles = `https://nutrilinkapi-production.up.railway.app/api_nutrilink/dieta/detalles_dieta?pacienteId=${pacienteId}`;
            }
            
            // 1. Cargar gráfico HTML
            const urlGraficoHtml = `/patients/${pacienteId}/grafico_adecuacion_dieta/?${idDietaParamQuery.startsWith('&') ? idDietaParamQuery.substring(1) : idDietaParamQuery}`;
            try {
                const responseHtmlGrafico = await fetchProtegido(urlGraficoHtml, { headers: { 'X-Requested-With': 'XMLHttpRequest', 'Accept': 'text/html' } });
                if (!responseHtmlGrafico.ok) throw new Error(`Error HTTP ${responseHtmlGrafico.status} al cargar gráfico.`);
                const htmlGrafico = await responseHtmlGrafico.text();
                if (graficoAdecuacionContainerEl) {
                    graficoAdecuacionContainerEl.innerHTML = htmlGrafico;
                    const scripts = graficoAdecuacionContainerEl.querySelectorAll('script');
                    scripts.forEach(oldScript => {
                        const newScript = document.createElement('script');
                        Array.from(oldScript.attributes).forEach(attr => newScript.setAttribute(attr.name, attr.value));
                        newScript.textContent = oldScript.textContent;
                        oldScript.parentNode.replaceChild(newScript, oldScript);
                    });
                }
            } catch (errGrafico) {
                console.error("Error al cargar HTML del gráfico de adecuación:", errGrafico);
                if (graficoAdecuacionContainerEl) {
                    const retryButtonId = idDietaParaCargar ? `'${idDietaParaCargar}'` : 'null';
                    const retryButtonFecha = fechaDietaParaCargar ? `'${fechaDietaParaCargar}'` : 'null';
                    graficoAdecuacionContainerEl.innerHTML = `<div class="plotly-graph-error"><p>Error al cargar gráfico.</p><button onclick="cargarYMostrarResumenNutricionalYDetalles(${retryButtonId}, ${retryButtonFecha})">Reintentar</button></div>`;
                }
            }

            // 2. Cargar Resumen (para tabla de adecuación y notas)
            const resumenResponse = await fetchAPI(urlResumen, `resumen nutricional ${tituloFecha}`);
            if (resumenResponse.status === "success" && resumenResponse.data) {
                const resumenData = resumenResponse.data;
                if (tablaResumenAdecuacionBodyEl) {
                    const nutrientMap = {
                        'dieta_calorias': { req: 'requerimiento_calorico', ade: 'porc_adecuacion_calorico', decimals: 0 },
                        'dieta_proteinas': { req: 'requerimiento_proteinas', ade: 'porc_adec_proteinas', decimals: 1 },
                        'dieta_carbohidratos': { req: 'requerimiento_carbohidratos', ade: 'porc_adec_carbohidratos', decimals: 1 },
                        'dieta_lipidos': { req: 'requerimiento_lipidos', ade: 'porc_adec_lipidos', decimals: 1 },
                        'dieta_n3': { req: 'requerimiento_n3', ade: 'porc_adec_n3', decimals: 2 },
                        'dieta_vita': { req: 'requerimiento_vita', ade: 'porc_adec_vita', decimals: 1 },
                        'dieta_b12': { req: 'requerimiento_b12', ade: 'porc_adec_b12', decimals: 1 },
                        'dieta_calcio': { req: 'requerimiento_calcio', ade: 'porc_adec_calcio', decimals: 1 },
                        'dieta_hierro': { req: 'requerimiento_hierro', ade: 'porc_adec_hierro', decimals: 1 },
                        'dieta_selenio': { req: 'requerimiento_selenio', ade: 'porc_adec_selenio', decimals: 1 },
                        'dieta_zinc': { req: 'requerimiento_zinc', ade: 'porc_adec_zinc', decimals: 1 },
                        'dieta_potasio': { req: 'requerimiento_potasio', ade: 'porc_adec_potasio', decimals: 0 },
                        'dieta_sodio': { req: 'requerimiento_sodio', ade: 'porc_adec_sodio', decimals: 0 }
                    };
                    for (const [consumidoKey, mapInfo] of Object.entries(nutrientMap)) {
                        const cellConsumido = tablaResumenAdecuacionBodyEl.querySelector(`td[data-consumido="${consumidoKey}"]`);
                        const cellRequerimiento = tablaResumenAdecuacionBodyEl.querySelector(`td[data-requerimiento="${mapInfo.req}"]`);
                        const cellAdecuacion = tablaResumenAdecuacionBodyEl.querySelector(`td[data-adecuacion="${mapInfo.ade}"]`);
                        if (resumenData.totales_consumidos && typeof resumenData.totales_consumidos[consumidoKey] !== 'undefined' && cellConsumido) {
                            const valor = parseFloat(resumenData.totales_consumidos[consumidoKey]);
                            cellConsumido.textContent = isNaN(valor) ? '-' : valor.toFixed(mapInfo.decimals);
                        } else if (cellConsumido) cellConsumido.textContent = '-';
                        if (resumenData.requerimientos && typeof resumenData.requerimientos[mapInfo.req] !== 'undefined' && cellRequerimiento) {
                            const valor = parseFloat(resumenData.requerimientos[mapInfo.req]);
                            cellRequerimiento.textContent = isNaN(valor) ? '-' : valor.toFixed(mapInfo.decimals);
                        } else if (cellRequerimiento) cellRequerimiento.textContent = '-';
                        if (resumenData.adecuacion && typeof resumenData.adecuacion[mapInfo.ade] !== 'undefined' && cellAdecuacion) {
                            const valor = parseFloat(resumenData.adecuacion[mapInfo.ade]);
                            cellAdecuacion.textContent = isNaN(valor) ? '- %' : `${valor.toFixed(1)} %`;
                        } else if (cellAdecuacion) cellAdecuacion.textContent = '- %';
                    }
                }
                if (resumenData.totales_consumidos && resumenData.totales_consumidos.notas && !esRegistroHistorico) {
                    notasGeneralesTextarea.value = resumenData.totales_consumidos.notas;
                } else if (esRegistroHistorico && resumenData.notas_generales_dieta) {
                     notasGeneralesTextarea.value = resumenData.notas_generales_dieta;
                }
                if (adecuacionStatusDiv) {
                    adecuacionStatusDiv.textContent = !esRegistroHistorico ? 'Datos del registro actual cargados.' : `Resumen y adecuación del registro ${tituloFecha} cargados.`;
                    adecuacionStatusDiv.className = 'success';
                }
            } else if (resumenResponse.status === "not_found" && !esRegistroHistorico) {
                if (tablaResumenAdecuacionBodyEl) tablaResumenAdecuacionBodyEl.querySelectorAll('td[data-consumido], td[data-requerimiento], td[data-adecuacion]').forEach(td => td.textContent = '-');
                if (notasGeneralesTextarea) notasGeneralesTextarea.value = '';
                if (adecuacionStatusDiv) {
                    adecuacionStatusDiv.textContent = 'Listo para ingresar un nuevo registro.';
                    adecuacionStatusDiv.className = 'info';
                }
                if (graficoAdecuacionContainerEl && !graficoAdecuacionContainerEl.querySelector('div')) {
                    graficoAdecuacionContainerEl.innerHTML = '<p>Guarde un nuevo registro para ver el gráfico de adecuación.</p>';
               }
            } else if (resumenResponse.status === "not_found" && esRegistroHistorico) {
                if (tablaResumenAdecuacionBodyEl) tablaResumenAdecuacionBodyEl.querySelectorAll('td[data-consumido], td[data-requerimiento], td[data-adecuacion]').forEach(td => td.textContent = '-');
                if (adecuacionStatusDiv) {
                    adecuacionStatusDiv.textContent = `No se encontraron datos de resumen para ${tituloFecha}. ${resumenResponse.mensaje || ''}`;
                    adecuacionStatusDiv.className = 'info';
                }
            } else {
                if (tablaResumenAdecuacionBodyEl) tablaResumenAdecuacionBodyEl.querySelectorAll('td[data-consumido], td[data-requerimiento], td[data-adecuacion]').forEach(td => td.textContent = '-');
                if (adecuacionStatusDiv) {
                   adecuacionStatusDiv.textContent = `Error al cargar datos de resumen para ${tituloFecha}: ${resumenResponse.mensaje || 'Respuesta inesperada.'}`;
                   adecuacionStatusDiv.className = 'error';
                }
            }

            // 3. Cargar Detalles de la Dieta (Alimentos)
            const detallesResponse = await fetchAPI(urlDetalles, `detalles de dieta ${tituloFecha}`);
            let detallesDeDietaArray = [];

            if (detallesResponse.status === "success") {
                if (detallesResponse.data && Array.isArray(detallesResponse.data.detalles)) { // Estructura anidada como Postman
                    detallesDeDietaArray = detallesResponse.data.detalles;
                    if (detallesResponse.data.notas && !notasGeneralesTextarea.value) {
                        notasGeneralesTextarea.value = detallesResponse.data.notas;
                    }
                } else if (detallesResponse.data && Array.isArray(detallesResponse.data)) { // Estructura de array directo 
                     detallesDeDietaArray = detallesResponse.data;
                     console.warn("Detalles recibidos como array directo. La API debería ser consistente.");
                } else if (detallesResponse.data && !detallesResponse.data.detalles && !Array.isArray(detallesResponse.data)) {
                    // Si data existe pero no tiene 'detalles' y no es un array en sí mismo, es probable que no haya detalles.
                    console.log("No se encontraron detalles de alimentos en la respuesta (data no es array ni tiene 'detalles').");
                     if (tiemposComidaContainer && esRegistroHistorico) {
                        tiemposComidaContainer.innerHTML = `<p>No se encontraron alimentos registrados para ${tituloFecha}.</p>`;
                    }
                } else {
                    console.warn("Formato inesperado para detalles de dieta:", detallesResponse.data);
                     if (tiemposComidaContainer && esRegistroHistorico) {
                        tiemposComidaContainer.innerHTML = `<p>Formato de datos de alimentos inesperado para ${tituloFecha}.</p>`;
                    }
                }
            } else if (detallesResponse.status === "not_found") {
                 if (tiemposComidaContainer) {
                     tiemposComidaContainer.innerHTML = `<p>No se encontraron detalles de alimentos para el registro ${tituloFecha}.</p>`;
                 }
            } else {
                 console.error(`Error al cargar detalles de dieta ${tituloFecha}: ${detallesResponse.mensaje || 'Respuesta inesperada.'}`);
                 if (tiemposComidaContainer) tiemposComidaContainer.innerHTML = '';
                 throw new Error(detallesResponse.mensaje || `No se pudieron cargar los detalles de alimentos para ${tituloFecha}.`);
            }

            if (detallesDeDietaArray.length > 0) {
                let detallesFiltradosParaVista = [];

                if (!esRegistroHistorico) {
                    const idsDietaPrevia = [...new Set(detallesDeDietaArray.map(d => d.dieta_diaria_id_dieta_previa))].filter(id => id != null);
                    if (idsDietaPrevia.length > 0) {
                        const idDietaPreviaMasReciente = Math.max(...idsDietaPrevia);
                        detallesFiltradosParaVista = detallesDeDietaArray.filter(d => d.dieta_diaria_id_dieta_previa === idDietaPreviaMasReciente);
                    } else {
                        detallesFiltradosParaVista = detallesDeDietaArray; 
                    }
                } else {
                    detallesFiltradosParaVista = detallesDeDietaArray.filter(d => d.dieta_diaria_id_dieta_previa == idDietaParaCargar);
                    if (detallesFiltradosParaVista.length === 0 && detallesDeDietaArray.length > 0) {
                        const idsDietaPreviaUnicos = [...new Set(detallesDeDietaArray.map(d => d.dieta_diaria_id_dieta_previa))].filter(id => id != null);
                        if (idsDietaPreviaUnicos.length > 0) {
                           const primerIdDietaPrevia = Math.max(...idsDietaPreviaUnicos); 
                           detallesFiltradosParaVista = detallesDeDietaArray.filter(d => d.dieta_diaria_id_dieta_previa === primerIdDietaPrevia);
                        }
                    }
                }

                if (detallesFiltradosParaVista.length > 0) {
                    const detallesAgrupados = detallesFiltradosParaVista.reduce((acc, detalle) => {
                        const key = `${detalle.id_tiempo_comida}-${detalle.hora_tiempo_comida}`;
                        if (!acc[key]) {
                            acc[key] = { id_tiempo_comida: detalle.id_tiempo_comida, hora_tiempo_comida: detalle.hora_tiempo_comida, alimentos: [] };
                        }
                        acc[key].alimentos.push({ alimento_id_alimento: detalle.alimento_id_alimento, numero_porciones_dieta: detalle.numero_porciones_dieta });
                        return acc;
                    }, {});
                    Object.values(detallesAgrupados).forEach(grupo => { 
                        createMealTimeBlock(grupo.id_tiempo_comida, grupo.hora_tiempo_comida, grupo.alimentos); 
                    });
                } else if (esRegistroHistorico) {
                    tiemposComidaContainer.innerHTML = `<p>No se encontraron alimentos para el registro seleccionado.</p>`;
                }
            }
            // FIN Lógica de detalles

            if (tiemposComidaContainer && tiemposComidaContainer.children.length === 0 && ALL_TIEMPOS_COMIDA_DATA && ALL_TIEMPOS_COMIDA_DATA.length > 0 && !isViewingHistoricalRegistro) {
                createMealTimeBlock();
            }

        } catch (error) {
            console.error(`Error general al cargar datos del registro ${tituloFecha}:`, error);
            if (adecuacionStatusDiv) {
                adecuacionStatusDiv.textContent = `Error al cargar datos del registro ${tituloFecha}: ${error.message}`;
                adecuacionStatusDiv.className = 'error';
            }
            if (graficoAdecuacionContainerEl) graficoAdecuacionContainerEl.innerHTML = `<p style="color:red;">Error al cargar datos: ${error.message}</p>`;
            if (tablaResumenAdecuacionBodyEl) {
                tablaResumenAdecuacionBodyEl.querySelectorAll('td[data-consumido], td[data-requerimiento], td[data-adecuacion]').forEach(td => td.textContent = '-');
            }
            if (tiemposComidaContainer && tiemposComidaContainer.children.length === 0 && ALL_TIEMPOS_COMIDA_DATA && ALL_TIEMPOS_COMIDA_DATA.length > 0 && !isViewingHistoricalRegistro) {
                createMealTimeBlock();
            }
        } finally {
            toggleEditableStateRegistro(!isViewingHistoricalRegistro);
            setTimeout(() => {
                if (adecuacionStatusDiv && (adecuacionStatusDiv.className === 'success' || 
                                           (adecuacionStatusDiv.className === 'info' && 
                                            (adecuacionStatusDiv.textContent === 'Listo para ingresar un nuevo registro.' || adecuacionStatusDiv.textContent.startsWith('No se encontraron datos de resumen'))
                                           ))) {
                    // No limpiar estos mensajes informativos o de éxito inmediatamente
                } else if (adecuacionStatusDiv && adecuacionStatusDiv.className === 'loading') {
                    
                }
            }, 7000);
        }
    }

    function toggleEditableStateRegistro(isEditable) {
        document.querySelectorAll('.alimento-dropdown-panel.visible').forEach(cerrarPanelAlimento);
        isViewingHistoricalRegistro = !isEditable; // Actualizar el estado global

        // Botones principales de la página
        if (btnAnadirTiempoComida) {
            btnAnadirTiempoComida.style.display = isEditable ? 'inline-block' : 'none';
        }
        if (btnGuardarRegistroCompleto) {
            btnGuardarRegistroCompleto.style.display = isEditable ? 'inline-block' : 'none';
            btnGuardarRegistroCompleto.disabled = !isEditable;
        }
        if (notasGeneralesTextarea) {
            notasGeneralesTextarea.readOnly = !isEditable;
        }

        // Elementos dentro de cada bloque de tiempo de comida
        tiemposComidaContainer.querySelectorAll('.tiempo-comida-block').forEach(block => {
            const selectTiempo = block.querySelector('.select-tiempo-comida-block');
            const inputHora = block.querySelector('.input-hora-block');
            
            if (selectTiempo) selectTiempo.disabled = !isEditable;
            if (inputHora) inputHora.readOnly = !isEditable;

            const btnAddAlimento = block.querySelector('.acciones-bloque .button-secondary');
            const btnDeleteTiempo = block.querySelector('.acciones-bloque .button-eliminar-fila');
            
            if (btnAddAlimento) {
                btnAddAlimento.style.display = isEditable ? 'inline-block' : 'none';
                btnAddAlimento.disabled = !isEditable;
            }
            if (btnDeleteTiempo) {
                btnDeleteTiempo.style.display = isEditable ? 'inline-block' : 'none';
                btnDeleteTiempo.disabled = !isEditable;
            }

            block.querySelectorAll('tbody tr[data-food-row-id]').forEach(foodRow => {
                const alimentoDropdownButton = foodRow.querySelector('.alimento-dropdown-button');
                const inputFiltroAlimento = foodRow.querySelector('.input-filtro-alimento-panel');
                const hiddenAlimentoSelect = foodRow.querySelector('.select-alimento-hidden');
                const inputPorciones = foodRow.querySelector('.input-porciones');
                const btnDeleteAlimento = foodRow.querySelector('.button-eliminar-alimento');

                if (alimentoDropdownButton) alimentoDropdownButton.disabled = !isEditable;
                if (inputFiltroAlimento) inputFiltroAlimento.readOnly = !isEditable;
                if (hiddenAlimentoSelect) hiddenAlimentoSelect.disabled = !isEditable;
                if (inputPorciones) inputPorciones.readOnly = !isEditable;
                
                if (btnDeleteAlimento) {
                     btnDeleteAlimento.style.display = isEditable ? 'inline-block' : 'none';
                     btnDeleteAlimento.disabled = !isEditable;
                }
            });
        });
        updateAllMealTimeSelects(); // Actualiza los selects de tiempo y el botón general de añadir tiempo
        reorderMealTimeBlocksByTime(); // Reordena si es necesario
    }

    async function cargarGruposAlimenticiosParaModal() {
      try {
          const response = await fetchAPI('https://nutrilinkapi-production.up.railway.app/api_nutrilink/alimento/obtener_grupos_alimenticios_con_id', 'grupos alimenticios para modal');
          if (response && Array.isArray(response)) { 
              ALL_GRUPOS_ALIMENTICIOS_DATA = response;
              const nuevoGrupoSelect = document.querySelector('#nuevoAlimentoFormRegistro select[name="id_grupo_alimenticio"]');
              if (nuevoGrupoSelect) {
                  nuevoGrupoSelect.innerHTML = '<option value="">Seleccionar grupo</option>';
                  ALL_GRUPOS_ALIMENTICIOS_DATA
                      .sort((a, b) => a.descripcion.localeCompare(b.descripcion))
                      .forEach(grupo => {
                          const option = document.createElement('option');
                          option.value = grupo.id_grupo_alimenticio;
                          option.textContent = grupo.descripcion;
                          nuevoGrupoSelect.appendChild(option);
                      });
                    }
                } else {
                    console.error('Respuesta inesperada al cargar grupos para modal:', response);
                    ALL_GRUPOS_ALIMENTICIOS_DATA = [];
                }
            } catch (error) {
                console.error('Error cargando grupos alimenticios para modal:', error);
                Swal.fire('Error', 'No se pudieron cargar los grupos alimenticios para el nuevo alimento.', 'error');
            }
        }

    async function initializePage() {
        if (adecuacionStatusDiv) {
            adecuacionStatusDiv.textContent = "Cargando datos base...";
            adecuacionStatusDiv.className = 'loading';
        }
        try {
            await cargarDatosBase();
            await cargarGruposAlimenticiosParaModal(); 
            await loadRegistroDates();
            // Por defecto, se carga el registro actual (editable)
            await cargarYMostrarResumenNutricionalYDetalles(null, null); 
        } catch (error) {
            console.error("Error crítico durante la inicialización:", error);
            if (adecuacionStatusDiv) {
                adecuacionStatusDiv.textContent = `Error al inicializar la página: ${error.message}. Verifique la consola.`;
                adecuacionStatusDiv.className = 'error';
            }
        }
    }

    if (registroDateSelectorEl) {
        registroDateSelectorEl.addEventListener('change', async (event) => {
            const selectedValue = event.target.value;
            const selectedOption = event.target.options[event.target.selectedIndex];
            const fechaDieta = selectedOption ? selectedOption.dataset.fechaDieta : null;

            if (graficoAdecuacionContainerEl) graficoAdecuacionContainerEl.innerHTML = '<p>Cargando nuevo registro...</p>';
            if (tiemposComidaContainer) tiemposComidaContainer.innerHTML = ''; // Limpiar bloques


            if (selectedValue === "current") {
                await cargarYMostrarResumenNutricionalYDetalles(null, null);
            } else if (selectedValue && fechaDieta) {
                await cargarYMostrarResumenNutricionalYDetalles(selectedValue, fechaDieta);
            }
        });
    }

    initializePage();
});