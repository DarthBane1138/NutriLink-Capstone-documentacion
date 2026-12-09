const express = require("express")
const app = express()
const router = express.Router()
const pool = require('../db/db')

const bodyParser = require('body-parser');

const { verificarToken } = require('../middlewares/auth');

app.use(express.json())
app.use(bodyParser.json());

/*Endpoints
01. POST para GUARDAR/ACTUALIZAR los requerimientos de UN paciente
02. GET para OBTENER los últimos requerimientos guardados para un paciente
03. GET para obtener factores patológicos y sus valores
04. POST para GUARDAR/ACTUALIZAR los datos antropométricos y requerimientos de UN paciente
*/

// 01. POST para GUARDAR los porcentajes y calcular requerimientos con la antropometría disponible
router.post('/guardar_requerimientos', verificarToken, async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

    try {
        const { pacienteId, porcProteinas, porcCarbohidratos, porcLipidos, formula, coeficientes,
            modoProteinas, modoCarbohidratos, modoLipidos, sumarEjercicio, hidratacionMlDia, usaInsulina,
            perimetroCarpoCm } = req.body;
        const formulasDisponibles = ['mifflin', 'harris', 'carrasco', 'ges', 'fao'];
        const modosDisponibles = ['porcentaje', 'g_kg'];
        const formulaElegida = (formula || 'mifflin').toString().trim().toLowerCase();
        const modo = (valor) => (valor || 'porcentaje').toString().trim().toLowerCase();
        const modoProt = modo(modoProteinas);
        const modoCho = modo(modoCarbohidratos);
        const modoLip = modo(modoLipidos);

        if (pacienteId === undefined || porcProteinas === undefined || porcCarbohidratos === undefined || porcLipidos === undefined) {
            return res.status(400).json({ status: 'error', mensaje: 'Faltan parámetros requeridos: pacienteId, porcProteinas, porcCarbohidratos, porcLipidos.' });
        }

        const pacienteIdNum = parseInt(pacienteId, 10);
        const protPNum = parseFloat(porcProteinas);
        const choPNum = parseFloat(porcCarbohidratos);
        const lipPNum = parseFloat(porcLipidos);

        if (isNaN(pacienteIdNum) || isNaN(protPNum) || isNaN(choPNum) || isNaN(lipPNum)) {
            return res.status(400).json({ status: 'error', mensaje: 'ID debe ser entero, porcentajes deben ser numéricos.' });
        }
        if (![modoProt, modoCho, modoLip].every((item) => modosDisponibles.includes(item))) {
            return res.status(400).json({ status: 'error', mensaje: 'El modo de cada macronutriente debe ser porcentaje o g/kg.' });
        }
        if (protPNum < 0 || choPNum < 0 || lipPNum < 0) {
            return res.status(400).json({ status: 'error', mensaje: 'Los valores de los macronutrientes no pueden ser negativos.' });
        }
        if ((modoProt === 'porcentaje' && protPNum > 100) || (modoCho === 'porcentaje' && choPNum > 100) || (modoLip === 'porcentaje' && lipPNum > 100)) {
            return res.status(400).json({ status: 'error', mensaje: 'Un porcentaje de macronutriente debe estar entre 0 y 100.' });
        }
        if (modoProt === 'porcentaje' && modoCho === 'porcentaje' && modoLip === 'porcentaje'
            && ((protPNum + choPNum + lipPNum) > 101 || (protPNum + choPNum + lipPNum) < 99)) {
            return res.status(400).json({ status: 'error', mensaje: 'La suma de los porcentajes debe ser 100%.' });
        }
        const sumar = sumarEjercicio === true || sumarEjercicio === 'true';
        const hidratacionNum = hidratacionMlDia === undefined || hidratacionMlDia === null || hidratacionMlDia === ''
            ? null
            : parseInt(hidratacionMlDia, 10);
        const insulina = usaInsulina === true || usaInsulina === 'true';
        if (hidratacionNum !== null && Number.isNaN(hidratacionNum)) {
            return res.status(400).json({ status: 'error', mensaje: 'La hidratación debe ser un número entero.' });
        }
        if (!formulasDisponibles.includes(formulaElegida)) {
            return res.status(400).json({ status: 'error', mensaje: 'La fórmula indicada no está disponible.' });
        }
        let coeficientesNumericos = null;
        if (coeficientes !== undefined && coeficientes !== null) {
            if (!Array.isArray(coeficientes) || coeficientes.length === 0 || coeficientes.length > 6) {
                return res.status(400).json({ status: 'error', mensaje: 'Los coeficientes de la fórmula no son válidos.' });
            }
            coeficientesNumericos = coeficientes.map((valor) => Number(valor));
            if (coeficientesNumericos.some((valor) => !Number.isFinite(valor))) {
                return res.status(400).json({ status: 'error', mensaje: 'Los coeficientes de la fórmula deben ser numéricos.' });
            }
        }

        const antropometria = await pool.query(`
            SELECT peso_kg, talla_cm, circunferencia_cintura_cm, perimetro_braquial_mm,
                   pliegue_tricipital_mm, pliegue_bicipital_mm, pliegue_suprailiaco_mm, pliegue_subescapular_mm,
                   perimetro_carpo_cm
            FROM public.antropometria
            WHERE paciente_id_paciente = $1
              AND peso_kg IS NOT NULL AND peso_kg > 0
              AND talla_cm IS NOT NULL AND talla_cm > 0
            ORDER BY (fecha = (clock_timestamp() AT TIME ZONE 'America/Santiago')::date) DESC,
                     fecha DESC
            LIMIT 1
        `, [pacienteIdNum]);

        if (antropometria.rowCount === 0) {
            return res.status(400).json({
                status: 'error',
                mensaje: 'No hay datos antropométricos del paciente. Guarda primero el peso y la talla.'
            });
        }

        const medidasPrevias = antropometria.rows[0];
        const pesoUtil = Number(medidasPrevias.peso_kg);
        const tallaUtil = Number(medidasPrevias.talla_cm);
        if (!Number.isFinite(pesoUtil) || pesoUtil <= 0 || !Number.isFinite(tallaUtil) || tallaUtil <= 0) {
            return res.status(400).json({
                status: 'error',
                mensaje: 'No hay datos antropométricos del paciente. Guarda primero el peso y la talla.'
            });
        }

        const medidas = medidasPrevias;
        const numeroGuardado = (valor) => (valor === null || valor === undefined ? null : Number(valor));
        let carpoCm = numeroGuardado(medidas.perimetro_carpo_cm);
        if (perimetroCarpoCm !== undefined && perimetroCarpoCm !== null && perimetroCarpoCm !== '') {
            const carpoPedido = Number(perimetroCarpoCm);
            if (!Number.isFinite(carpoPedido)) {
                return res.status(400).json({ status: 'error', mensaje: 'El carpo debe ser un número.' });
            }
            carpoCm = carpoPedido;
        }
        const guardarResult = await pool.query(`
            SELECT public.fn_guardar_antropometria_y_reqs(
                p_id_paciente => $1,
                p_peso_kg => $2,
                p_talla_cm => $3,
                p_circ_cintura_cm => $4,
                p_perim_braquial_mm => $5,
                p_pliegue_tricipital_mm => $6,
                p_pliegue_bicipital_mm => $7,
                p_pliegue_suprailiaco_mm => $8,
                p_pliegue_subescapular_mm => $9,
                p_porc_prot => $10,
                p_porc_cho => $11,
                p_porc_lip => $12,
                p_formula => $13,
                p_coeficientes => $14::numeric[],
                p_modo_prot => $15,
                p_modo_cho => $16,
                p_modo_lip => $17,
                p_sumar_ejercicio => $18,
                p_hidratacion_ml_dia => $19,
                p_usa_insulina => $20,
                p_perimetro_carpo_cm => $21
            ) AS id_requerimiento_guardado
        `, [
            pacienteIdNum,
            numeroGuardado(medidas.peso_kg),
            numeroGuardado(medidas.talla_cm),
            numeroGuardado(medidas.circunferencia_cintura_cm),
            numeroGuardado(medidas.perimetro_braquial_mm),
            numeroGuardado(medidas.pliegue_tricipital_mm),
            numeroGuardado(medidas.pliegue_bicipital_mm),
            numeroGuardado(medidas.pliegue_suprailiaco_mm),
            numeroGuardado(medidas.pliegue_subescapular_mm),
            protPNum,
            choPNum,
            lipPNum,
            formulaElegida,
            coeficientesNumericos,
            modoProt,
            modoCho,
            modoLip,
            sumar,
            hidratacionNum,
            insulina,
            carpoCm
        ]);

        const idReqGuardado = guardarResult.rows?.[0]?.id_requerimiento_guardado;
        if (idReqGuardado === null || idReqGuardado === undefined) {
            return res.status(500).json({ status: 'error', mensaje: 'Error al ejecutar la función de guardado en la base de datos.' });
        }

        res.status(200).json({
            status: 'success',
            mensaje: 'Porcentajes guardados y requerimientos calculados.',
            idRequerimiento: idReqGuardado
        });
    } catch (error) {
        console.error('Error en POST /guardar_requerimientos:', error);
        const dbErrorMessage = error.message || 'Error desconocido.';
        const frases = [
            'La fórmula indicada no está disponible.',
            'No hay un diagnóstico de IMC de hoy para aplicar esta fórmula. Guarda primero los datos antropométricos.',
            'Carrasco no tiene coeficiente para este diagnóstico de IMC.',
            'La Norma GES 2006 no tiene coeficiente para este nivel de actividad física.',
            'La Norma GES 2006 no tiene coeficiente para este diagnóstico de IMC.',
            'La fórmula FAO/OMS de este cálculo aplica desde los 18 años.',
            'El modo de cada macronutriente debe ser porcentaje o g/kg.',
            'Un porcentaje de macronutriente debe estar entre 0 y 100.',
            'Se requiere el peso del día para calcular gramos por kilo.',
            'La suma de los porcentajes de macronutrientes debe ser 100%.',
            'Las kcal de los macronutrientes'
        ];
        const frase = frases.find((item) => dbErrorMessage.includes(item));
        if (frase) {
            const mensaje = frase.startsWith('Las kcal')
                ? dbErrorMessage.slice(dbErrorMessage.indexOf(frase)).trim()
                : frase;
            return res.status(400).json({ status: 'error', mensaje });
        }
        if (dbErrorMessage.includes('Paciente ID') || dbErrorMessage.includes('calcular_kcal') || dbErrorMessage.includes('Kcal')) {
            res.status(400).json({ status: 'error', mensaje: 'No se pudieron calcular los requerimientos. Revisa la actividad física y el factor patológico del historial clínico.', detalle_db: dbErrorMessage });
        } else if (dbErrorMessage.includes('inválid') || dbErrorMessage.includes('incompletos')) {
            res.status(400).json({ status: 'error', mensaje: 'Datos de entrada inválidos.', detalle_db: dbErrorMessage });
        } else {
            res.status(500).json({
                status: 'error',
                mensaje: 'Error interno del servidor al intentar guardar los requerimientos.',
                detalle_db: dbErrorMessage
            });
        }
    }
});

// 02. GET para OBTENER los últimos requerimientos guardados para un paciente
router.get('/obtener_requerimientos', verificarToken, async (req, res) => { 
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET'); 
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

    try {
        const { pacienteId } = req.query; 

        // Validación 
        if (!pacienteId) {  
            return res.status(400).json({ status: 'error', mensaje: 'Falta parámetro requerido: "pacienteId".' });
        }
        const pacienteIdNum = parseInt(pacienteId, 10);
        if (isNaN(pacienteIdNum)) { 
             return res.status(400).json({ status: 'error', mensaje: '"pacienteId" debe ser entero.' });
        }
       
        // 1. Llamar a la función que devuelve el JSON de requerimientos 
        const requerimientosSql = 'SELECT public.fn_obtener_requerimientos($1) AS requerimientos'; 
        const requerimientosParams = [pacienteIdNum]; 
        const requerimientosResult = await pool.query(requerimientosSql, requerimientosParams);

        // 2. Procesar el resultado (JSON o NULL/error)
        if (!requerimientosResult.rows || requerimientosResult.rows.length === 0) {
             return res.status(500).json({ status: 'error', mensaje: 'Error al obtener respuesta de la función de requerimientos.' }); 
        }
        
        const requerimientosJson = requerimientosResult.rows[0].requerimientos; 

        // Si la función devolvió NULL o un JSON con 'error' o 'mensaje'
        if (requerimientosJson === null || requerimientosJson.error) {
             const errorMessage = requerimientosJson?.error || 'No se pudieron obtener los requerimientos guardados.';
             return res.status(500).json({ status: 'error', mensaje: errorMessage });
         }
         if (requerimientosJson.mensaje) { // Caso "No encontrado"
              return res.status(404).json({ status: 'not_found', mensaje: requerimientosJson.mensaje });
         }

        // 3. Devolver el objeto JSON con los requerimientos
        res.status(200).json({
            status: 'success',
            data: requerimientosJson // Devolver el objeto JSON directamente
        });

    } catch (error) {
        console.error("Error en GET /obtener_requerimientos:", error); 
        const dbErrorMessage = error.message || 'Error desconocido.';
        res.status(500).json({
            status: 'error',
            mensaje: 'Error interno del servidor al intentar obtener los requerimientos.', 
            detalle_db: dbErrorMessage 
        });
    }
});

// 03. GET para obtener factores patológicos y sus valores
router.get('/obtener_factor_patologico', async (req, res) => { 
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET'); 
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

    try {
        // 1. Ejecutar consulta SELECT directamente
        const obtenerSql = 'SELECT id_factor_patologico,descripcion,valor_factor FROM public.factor_patologico;'
        const obtenerResult = await pool.query(obtenerSql);

        // 4. Procesar el resultado de la consulta SELECT
        if (obtenerResult.rows && obtenerResult.rows.length > 0) {
            // Se encontró el registro
            res.status(200).json({ 
                status: 'success',
                data: obtenerResult.rows 
            });
        } else {
            // No se encontró registro para ese pacienteId
            return res.status(404).json({ 
                status: 'not_found', 
                mensaje: 'No se encontraron factores patológicos.' 
            }); 
        }
        
    } catch (error) {
        console.error("Error en GET /obtener_factor_patologico:", error);
        const dbErrorMessage = error.message || 'Error desconocido.';
        res.status(500).json({
            status: 'error',
            mensaje: 'Error interno del servidor al intentar obtener factores patológicos.', 
            detalle_db: dbErrorMessage 
        });
    }
});

// 04. POST para GUARDAR/ACTUALIZAR los datos antropométricos y requerimientos de UN paciente
router.post('/guardar_antropometria_y_requerimientos', verificarToken, async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

    if (req.method === 'OPTIONS') {
        return res.status(200).end();
    }

    try {
        const {
            pacienteId,
            pesoKg,
            tallaCm,
            circCinturaCm,
            perimBraquialMm,
            pliegueTricipitalMm,
            pliegueBicipitalMm,
            pliegueSuprailiacoMm,
            pliegueSubescapularMm,
            perimetroCarpoCm,
            porcentajeProteinas,
            porcentajeCarbohidratos,
            porcentajeLipidos
        } = req.body;

        // 1. Validación de parámetros requeridos básicos
        const camposRequeridos = {
            pacienteId, pesoKg, tallaCm,
            porcentajeProteinas, porcentajeCarbohidratos, porcentajeLipidos
        };

        for (const campo in camposRequeridos) {
            const camposOpcionalesNumericos = [ 
                'perimBraquialMm', 'pliegueTricipitalMm', 'pliegueBicipitalMm',
                'pliegueSuprailiacoMm', 'pliegueSubescapularMm', 'circCinturaCm'
            ];
            if (camposRequeridos[campo] === undefined || camposRequeridos[campo] === null ||
                (camposRequeridos[campo] === '' && !camposOpcionalesNumericos.includes(campo))) {
                return res.status(400).json({ status: 'error', mensaje: `Falta el parámetro requerido o está vacío: ${campo}.` });
            }
        }

        // 2. Conversión y validación de tipos de datos numéricos
        const pacienteIdNum = parseInt(pacienteId, 10);
        const pesoKgNum = parseFloat(pesoKg);
        const tallaCmNum = parseFloat(tallaCm);
        const porcProtNum = parseFloat(porcentajeProteinas);
        const porcChoNum = parseFloat(porcentajeCarbohidratos);
        const porcLipNum = parseFloat(porcentajeLipidos);

        const parseOptionalNumeric = (value) => {
            if (value === undefined || value === null || String(value).trim() === '') return null;
            const num = parseFloat(value);
            if (isNaN(num) && String(value).trim() !== '') {
                throw new Error(`Valor numérico opcional inválido: "${value}"`);
            }
            return isNaN(num) ? null : num;
        };

        let circCinturaCmNum, perimBraquialMmNum, pliegueTricipitalMmNum,
            pliegueBicipitalMmNum, pliegueSuprailiacoMmNum, pliegueSubescapularMmNum,
            perimetroCarpoCmNum;

        try {
            circCinturaCmNum = parseOptionalNumeric(circCinturaCm);
            perimBraquialMmNum = parseOptionalNumeric(perimBraquialMm);
            pliegueTricipitalMmNum = parseOptionalNumeric(pliegueTricipitalMm);
            pliegueBicipitalMmNum = parseOptionalNumeric(pliegueBicipitalMm);
            pliegueSuprailiacoMmNum = parseOptionalNumeric(pliegueSuprailiacoMm);
            pliegueSubescapularMmNum = parseOptionalNumeric(pliegueSubescapularMm);
            perimetroCarpoCmNum = parseOptionalNumeric(perimetroCarpoCm);
        } catch (e) {
            return res.status(400).json({ status: 'error', mensaje: e.message });
        }

        if (isNaN(pacienteIdNum) || isNaN(pesoKgNum) || isNaN(tallaCmNum) ||
            isNaN(porcProtNum) || isNaN(porcChoNum) || isNaN(porcLipNum)) {
            return res.status(400).json({ status: 'error', mensaje: 'IDs, medidas principales (peso, talla) y porcentajes de macros deben ser numéricos válidos.' });
        }

        // Validaciones de rangos
        if (pesoKgNum <= 0 || tallaCmNum <= 0) {
            return res.status(400).json({ status: 'error', mensaje: 'Peso y talla deben ser mayores que cero.' });
        }
        if (porcProtNum < 0 || porcChoNum < 0 || porcLipNum < 0) {
            return res.status(400).json({ status: 'error', mensaje: 'Los porcentajes de macronutrientes no pueden ser negativos.' });
        }
        const sumaPorcentajes = porcProtNum + porcChoNum + porcLipNum;
        if (sumaPorcentajes < 99.0 || sumaPorcentajes > 101.0) {
            return res.status(400).json({ status: 'error', mensaje: `La suma de porcentajes de macronutrientes (${sumaPorcentajes.toFixed(2)}%) debe ser aproximadamente 100%.` });
        }

        // 3. Llamar a la función de PostgreSQL
        const sql = `
            SELECT public.fn_guardar_antropometria_y_reqs(
                $1::INTEGER,  -- p_id_paciente
                $2::NUMERIC,  -- p_peso_kg
                $3::NUMERIC,  -- p_talla_cm
                $4::NUMERIC,  -- p_circ_cintura_cm
                $5::NUMERIC,  -- p_perim_braquial_mm
                $6::NUMERIC,  -- p_pliegue_tricipital_mm
                $7::NUMERIC,  -- p_pliegue_bicipital_mm
                $8::NUMERIC,  -- p_pliegue_suprailiaco_mm
                $9::NUMERIC,  -- p_pliegue_subescapular_mm
                $10::NUMERIC, -- p_porc_prot
                $11::NUMERIC, -- p_porc_cho
                $12::NUMERIC, -- p_porc_lip
                p_perimetro_carpo_cm => $13::NUMERIC
            ) AS id_requerimiento_resultado;
        `;
        const params = [
            pacienteIdNum,
            pesoKgNum,
            tallaCmNum,
            circCinturaCmNum,
            perimBraquialMmNum,
            pliegueTricipitalMmNum,
            pliegueBicipitalMmNum,
            pliegueSuprailiacoMmNum,
            pliegueSubescapularMmNum,
            porcProtNum,
            porcChoNum,
            porcLipNum,
            perimetroCarpoCmNum
        ];

        const result = await pool.query(sql, params);

        // 4. Procesar el resultado
        if (result.rows && result.rows.length > 0 && result.rows[0].id_requerimiento_resultado !== null) {
            res.status(200).json({
                status: 'success',
                mensaje: 'Datos antropométricos y requerimientos guardados/actualizados exitosamente (con fecha actual).',
                id_requerimiento: result.rows[0].id_requerimiento_resultado
            });
        } else {
            res.status(500).json({
                status: 'error',
                mensaje: 'La operación en base de datos no devolvió un ID de requerimiento esperado o falló sin lanzar una excepción SQL explícita.'
            });
        }

    } catch (error) {
        console.error("Error en POST /guardar_antropometria_y_requerimientos:", error);
        const dbErrorMessage = error.message || 'Error desconocido durante la operación.';
        res.status(error.code && error.code.startsWith('P0001') ? 400 : 500).json({ 
            status: 'error',
            mensaje: dbErrorMessage,
            detalle_db: dbErrorMessage,
            codigo_error_db: error.code
        });
    }
});

app.use(router);
module.exports = router; 