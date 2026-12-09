const express = require("express")
const app = express()
const router = express.Router()
const pool = require('../db/db')
const bodyParser = require('body-parser');

const { verificarToken, verificarIdPropio } = require('../middlewares/auth.js');

app.use(express.json())
app.use(bodyParser.json());

/*
Endpoints
01. POST para GUARDAR datos Antropometria, CALCULAR derivados y GUARDAR todo
02. GET para OBTENER todos los cálculos antropométricos en formato JSON
03. GET para OBTENER todos los diagnósticos antropométricos guardados en formato JSON
04. GET para OBTENER todos los cálculos y diagnósticos antropométricos guardados en formato JSON
05. GET para OBTENER el contenido de la tabla antropometria de un paciente
*/

// ESTE ENDPOINT NO ESTÁ SIENDO USADO POR NINGUNA APLICACIÓN
// 01. POST para GUARDAR datos Antropometria, CALCULAR derivados y GUARDAR todo
router.post('/guardar_calculo_antropometria', async (req, res) => { 
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS'); 
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

    try {
        // 1. Obtener todos los parámetros del body (los 10 de antropometría)
        const { 
            pacienteId, fecha, pesoKg, tallaCm, circCinturaCm, 
            perimBraquialMm, pliegueTricipitalMm, pliegueBicipitalMm, 
            pliegueSuprailiacoMm, pliegueSubescapularMm, perimetroCarpoCm
        } = req.body;

        // Obligatorios: paciente, fecha, peso y talla.
        if (pacienteId === undefined || fecha === undefined || pesoKg === undefined || tallaCm === undefined) {
            return res.status(400).json({ status: 'error', mensaje: 'Faltan paciente, fecha, peso o talla.' });
        }

        const parseOpcional = (value) => {
            if (value === undefined || value === null || String(value).trim() === '') return null;
            const num = parseFloat(value);
            return Number.isNaN(num) ? NaN : num;
        };
        
        // Validar tipos
        const pacienteIdNum = parseInt(pacienteId, 10);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) {
             return res.status(400).json({ status: 'error', mensaje: 'Formato de fecha inválido. Usar YYYY-MM-DD.' });
        }
        const pesoNum = parseFloat(pesoKg);
        const tallaNum = parseFloat(tallaCm);
        const cinturaNum = parseOpcional(circCinturaCm);
        const perimBNum = parseOpcional(perimBraquialMm);
        const pliegueTNum = parseOpcional(pliegueTricipitalMm);
        const pliegueBNum = parseOpcional(pliegueBicipitalMm);
        const pliegueSupraNum = parseOpcional(pliegueSuprailiacoMm);
        const pliegueSubNum = parseOpcional(pliegueSubescapularMm);
        const carpoNum = parseOpcional(perimetroCarpoCm);

        if (Number.isNaN(pacienteIdNum) || Number.isNaN(pesoNum) || Number.isNaN(tallaNum) ||
            [cinturaNum, perimBNum, pliegueTNum, pliegueBNum, pliegueSupraNum, pliegueSubNum, carpoNum].some(Number.isNaN)) {
             return res.status(400).json({ status: 'error', mensaje: 'Peso, talla y las medidas opcionales deben ser números válidos.' });
        }
       
        const guardarSql = `
            SELECT public.fn_guardar_calculo_antropometria(
                $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11
            ) AS id_calculo_guardado`; 
        const guardarParams = [
            pacienteIdNum, fecha, pesoNum, tallaNum, cinturaNum, 
            perimBNum, pliegueTNum, pliegueBNum, 
            pliegueSupraNum, pliegueSubNum, carpoNum
        ]; 
        const guardarResult = await pool.query(guardarSql, guardarParams);

        // 4. Procesar el resultado (ID de Calculo_Antropometria o 0/error)
        if (guardarResult.rows && guardarResult.rows.length > 0 ) {
            const idCalculoGuardado = guardarResult.rows[0].id_calculo_guardado;

            if (idCalculoGuardado > 0) {
                res.status(200).json({ 
                    status: 'success',
                    mensaje: 'Datos y cálculos antropométricos guardados/actualizados correctamente.',
                    idCalculoAntropometria: idCalculoGuardado 
                });
            } else if (idCalculoGuardado === 0) {
                 res.status(404).json({
                    status: 'not_found',
                    mensaje: 'No se encontró registro de antropometría fuente para guardar/actualizar.'
                });
            } else {
                 return res.status(500).json({ status: 'error', mensaje: 'La operación en base de datos no retornó un resultado esperado.' }); 
            }
        } else {
             return res.status(500).json({ status: 'error', mensaje: 'Error al obtener respuesta de la función de guardado.' }); 
        }

    } catch (error) {
        console.error("Error en POST /guardar_calculo_antropometria:", error); 
        const dbErrorMessage = error.message || 'Error desconocido.';
        // Capturar excepciones de la función PG
        if (dbErrorMessage.includes('inválid') || dbErrorMessage.includes('obligatorios') || dbErrorMessage.includes('positivos')) {
            res.status(400).json({status: 'error', mensaje: 'Datos de entrada inválidos.', detalle_db: dbErrorMessage});
        } else if (dbErrorMessage.includes('Paciente') || dbErrorMessage.includes('FK')) {
             res.status(404).json({status: 'error', mensaje: 'Error de referencia: Paciente u otro ID no encontrado.', detalle_db: dbErrorMessage});
        } else {
            res.status(500).json({ status: 'error', mensaje: 'Error interno del servidor.', detalle_db: dbErrorMessage });
        }
    }
});

// 02. GET para OBTENER todos los cálculos antropométricos en formato JSON
router.get(
    '/obtener_calculos_antropometricos',
    verificarToken,
    verificarIdPropio('paciente', [['query', 'pacienteId']], { rolesLibres: ['nutricionista'] }),
    async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET'); 
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

    try {
        const { pacienteId, fecha } = req.query;

        // Validación 
        if (!pacienteId || !fecha) {  
            return res.status(400).json({ status: 'error', mensaje: 'Faltan parámetros requeridos: "pacienteId" y "fecha".' });
        }
        const pacienteIdNum = parseInt(pacienteId, 10);

        // 1. Llamar a la función que devuelve el JSON
        const calculosSql = 'SELECT public.fn_obtener_calculos_antropometricos($1, $2) AS calculos'; 
        const calculosParams = [pacienteIdNum, fecha]; 
        const calculosResult = await pool.query(calculosSql, calculosParams);

        // 2. Procesar el resultado (JSON o NULL/error)
        if (!calculosResult.rows || calculosResult.rows.length === 0) {
             return res.status(500).json({ status: 'error', mensaje: 'Error al obtener respuesta de la función de cálculos antropométricos.' }); 
        }
        
        const calculosJson = calculosResult.rows[0].calculos; 

        // Si la función devolvió NULL o un JSON con una clave 'error'
        if (calculosJson === null || calculosJson.error) {
             const errorMessage = calculosJson?.error || 'No se pudieron obtener los cálculos (datos fuente podrían faltar o error interno).';
             // Determinar el código de estado apropiado
             const statusCode = errorMessage.includes('No se encontraron datos') ? 404 : 500; 
             return res.status(statusCode).json({ 
                 status: statusCode === 404 ? 'not_found' : 'error',
                 mensaje: errorMessage 
             });
         }

        // 3. Devolver el objeto JSON con los cálculos
        res.status(200).json({
            status: 'success',
            data: calculosJson // Devolver el objeto JSON directamente
        });

    } catch (error) {
        console.error("Error en GET /obtener_calculos_antropometricos:", error); 
        const dbErrorMessage = error.message || 'Error desconocido.';
        res.status(500).json({
            status: 'error',
            mensaje: 'Error interno del servidor al intentar obtener los cálculos antropométricos.', 
            detalle_db: dbErrorMessage 
        });
    }
});

// 03. GET para OBTENER todos los diagnósticos antropométricos guardados en formato JSON
router.get(
    '/obtener_diagnosticos_antropometricos',
    verificarToken,
    verificarIdPropio('paciente', [['query', 'pacienteId']], { rolesLibres: ['nutricionista'] }),
    async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET'); 
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

    try {
        const { pacienteId, fecha } = req.query;

        // Validación 
        if (!pacienteId || !fecha) {  
            return res.status(400).json({ status: 'error', mensaje: 'Faltan parámetros requeridos: "pacienteId" y "fecha".' });
        }
        const pacienteIdNum = parseInt(pacienteId, 10);

        // 1. Llamar a la función que devuelve el JSON de diagnósticos
        const diagnosticosSql = 'SELECT public.fn_obtener_diagnosticos_antropometricos($1, $2) AS diagnosticos_info'; 
        const diagnosticosParams = [pacienteIdNum, fecha]; 
        const diagnosticosResult = await pool.query(diagnosticosSql, diagnosticosParams);

        // 2. Procesar el resultado (JSON o NULL/error)
        if (!diagnosticosResult.rows || diagnosticosResult.rows.length === 0) {
             return res.status(500).json({ status: 'error', mensaje: 'Error al obtener respuesta de la función de diagnósticos antropométricos.' }); 
        }
        
        const diagnosticosInfoJson = diagnosticosResult.rows[0].diagnosticos_info; 

        // Si la función devolvió NULL o un JSON con una clave 'error'
        if (diagnosticosInfoJson === null || diagnosticosInfoJson.error) {
             const errorMessage = diagnosticosInfoJson?.error || 'No se pudieron obtener los diagnósticos guardados.';
             const statusCode = errorMessage.includes('No se encontraron cálculos') ? 404 : 500; 
             return res.status(statusCode).json({ 
                 status: statusCode === 404 ? 'not_found' : 'error',
                 mensaje: errorMessage 
             });
         }
        // Si la función devolvió un JSON con 'mensaje' (ej. no había cálculos)
        if (diagnosticosInfoJson.mensaje) {
             return res.status(404).json({ 
                 status: 'not_found',
                 mensaje: diagnosticosInfoJson.mensaje 
             });
        }

        // 3. Devolver el objeto JSON con los diagnósticos
        res.status(200).json({
            status: 'success',
            data: diagnosticosInfoJson // Devolver el objeto JSON directamente
        });

    } catch (error) {
        console.error("Error en GET /obtener_diagnosticos_antropometricos:", error); 
        const dbErrorMessage = error.message || 'Error desconocido.';
        res.status(500).json({
            status: 'error',
            mensaje: 'Error interno del servidor al intentar obtener los diagnósticos antropométricos.', 
            detalle_db: dbErrorMessage 
        });
    }
});

// 04. GET para OBTENER todos los cálculos y diagnósticos antropométricos guardados en formato JSON
router.get('/obtener_calculos_y_diagnosticos_antropometria', async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

    try {
        const { pacienteId, fecha } = req.query;

        // Validación de parámetros
        if (!pacienteId || !fecha) {
            return res.status(400).json({
                status: 'error',
                mensaje: 'Faltan parámetros requeridos: "pacienteId" y "fecha".'
            });
        }

        const pacienteIdNum = parseInt(pacienteId, 10);

        // 1. Llamar a la función PL/pgSQL que devuelve el JSON
        const calculosSql = 'SELECT public.fn_obtener_calculos_y_diagnosticos_antropometria($1, $2) AS calculos';
        const calculosParams = [pacienteIdNum, fecha];
        const calculosResult = await pool.query(calculosSql, calculosParams);

        // 2. Procesar el resultado (JSON o NULL/error)
        if (!calculosResult.rows || calculosResult.rows.length === 0) {
            return res.status(500).json({
                status: 'error',
                mensaje: 'Error al obtener respuesta de la función de cálculos antropométricos.'
            });
        }

        const calculosJson = calculosResult.rows[0].calculos;

        // Si la función devolvió NULL o un JSON con una clave 'error'
        if (calculosJson === null || calculosJson.error) {
            const errorMessage = calculosJson?.error || 'No se pudieron obtener los cálculos (datos fuente podrían faltar o error interno).';
            const statusCode = errorMessage.includes('No se encontraron cálculos') ? 404 : 500;

            return res.status(statusCode).json({
                status: statusCode === 404 ? 'not_found' : 'error',
                mensaje: errorMessage
            });
        }

        // 3. Devolver el objeto JSON con los cálculos y diagnósticos
        res.status(200).json({
            status: 'success',
            data: calculosJson
        });

    } catch (error) {
        console.error("Error en GET /obtener_calculos_y_diagnosticos_antropometria:", error);
        const dbErrorMessage = error.message || 'Error desconocido.';
        res.status(500).json({
            status: 'error',
            mensaje: 'Error interno del servidor al intentar obtener los cálculos antropométricos y diagnósticos.',
            detalle_db: dbErrorMessage
        });
    }
});

// 05. GET para OBTENER el contenido de la tabla antropometria
router.get(
    '/obtener_antropometria',
    verificarToken,
    verificarIdPropio('paciente', [['query', 'pacienteId']], { rolesLibres: ['nutricionista'] }),
    async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

    try {
        const { pacienteId } = req.query;
        if (!pacienteId) {
            return res.status(400).json({ status: 'error', mensaje: 'Falta parámetro requerido: "pacienteId".' });
        }
        const pacienteIdNum = parseInt(pacienteId, 10);
        if (isNaN(pacienteIdNum)) {
            return res.status(400).json({ status: 'error', mensaje: '"pacienteId" debe ser entero.' });
        }

        const resultado = await pool.query(
            'SELECT public.fn_obtener_antropometria($1) AS antropometria',
            [pacienteIdNum]
        );
        const antropometriaJson = resultado.rows?.[0]?.antropometria;

        if (antropometriaJson === null || antropometriaJson === undefined || antropometriaJson.error) {
            const errorMessage = antropometriaJson?.error || 'No se pudo obtener la antropometría.';
            const statusCode = errorMessage.includes('no encontrado') ? 404 : 500;
            return res.status(statusCode).json({
                status: statusCode === 404 ? 'not_found' : 'error',
                mensaje: errorMessage
            });
        }

        res.status(200).json({
            status: 'success',
            data: antropometriaJson
        });
    } catch (error) {
        console.error('Error en GET /obtener_antropometria:', error);
        res.status(500).json({
            status: 'error',
            mensaje: 'Error interno del servidor al intentar obtener la antropometría.',
            detalle_db: error.message || 'Error desconocido.'
        });
    }
});

app.use(router);
module.exports = router