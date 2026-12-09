const express = require('express');
const app = express();
const router = express.Router();
const pool = require('../db/db');
const bodyParser = require('body-parser');

const { verificarToken, verificarIdPropio } = require('../middlewares/auth');

app.use(express.json());
app.use(bodyParser.json());

/*
Endpoints
01. GET  obtener catálogo MET
02. POST inicializar catálogo MET (seed)
03. POST guardar perfil deportivo
04. GET  obtener perfil deportivo
05. POST guardar cálculos deportiva (GET deportivo + requerimiento)
06. GET  obtener cálculos deportiva
07. POST guardar sesión de ejercicio
08. GET  obtener sesiones de ejercicio
09. POST guardar prescripción FITT
10. GET  obtener prescripción FITT
11. GET  sugerir prescripción FITT por patología
12. POST guardar evaluación de capacidad física
13. GET  obtener evaluaciones de capacidad física
14. POST guardar control pre-ejercicio
15. GET  obtener controles pre-ejercicio
16. POST guardar contraindicaciones de ejercicio
17. GET  obtener contraindicaciones de ejercicio
18. GET  evaluar semáforo de ejercicio
19. GET  calcular kcal ejercicio semana
20. GET  calcular metas de perfil por objetivo
21. POST calcular kcal sesión (utilidad)
22. POST estimar 1RM Epley (utilidad)
23. DELETE eliminar sesión de ejercicio
*/

function responderErrorDb(res, error, contexto) {
    console.error(`Error en ${contexto}:`, error);
    const dbErrorMessage = error.message || 'Error desconocido.';
    if (dbErrorMessage.includes('Paciente ID') || dbErrorMessage.includes('no encontrado') || dbErrorMessage.includes('FK')) {
        return res.status(404).json({ status: 'error', mensaje: 'Paciente u otro recurso no encontrado.', detalle_db: dbErrorMessage });
    }
    if (dbErrorMessage.includes('obligatorio') || dbErrorMessage.includes('inválid') || dbErrorMessage.includes('debe ser') || dbErrorMessage.includes('Debe ingresar') || dbErrorMessage.includes('requiere')) {
        return res.status(400).json({ status: 'error', mensaje: 'Datos de entrada inválidos.', detalle_db: dbErrorMessage });
    }
    return res.status(500).json({
        status: 'error',
        mensaje: 'Error interno del servidor.',
        detalle_db: dbErrorMessage
    });
}

function parseOptionalInt(value) {
    if (value === undefined || value === null || String(value).trim() === '') return null;
    const num = parseInt(value, 10);
    return Number.isNaN(num) ? NaN : num;
}

function parseOptionalFloat(value) {
    if (value === undefined || value === null || String(value).trim() === '') return null;
    const num = parseFloat(value);
    return Number.isNaN(num) ? NaN : num;
}

function parseOptionalBool(value) {
    if (value === undefined || value === null || String(value).trim() === '') return null;
    if (typeof value === 'boolean') return value;
    if (value === 'true' || value === true || value === 1 || value === '1') return true;
    if (value === 'false' || value === false || value === 0 || value === '0') return false;
    return NaN;
}

function parseOptionalString(value) {
    if (value === undefined || value === null || String(value).trim() === '') return null;
    return String(value);
}

function setCorsGet(res) {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
}

function setCorsPost(res) {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
}

function setCorsDelete(res) {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
}

function responderJsonUnico(res, data, contexto) {
    if (data === null || data.error) {
        return res.status(500).json({ status: 'error', mensaje: data?.error || `No se pudo obtener ${contexto}.` });
    }
    if (data.mensaje) {
        return res.status(404).json({ status: 'not_found', mensaje: data.mensaje });
    }
    return res.status(200).json({ status: 'success', data });
}

function responderJsonLista(res, data) {
    if (data === null || data.error) {
        return res.status(500).json({ status: 'error', mensaje: data?.error || 'No se pudo obtener la respuesta.' });
    }
    if (data.status === 'ok' && data.data !== undefined) {
        return res.status(200).json({ status: 'success', data: data.data });
    }
    return res.status(200).json({ status: 'success', data });
}

const verificarPacienteQuery = verificarIdPropio('paciente', [['query', 'pacienteId']], { rolesLibres: ['nutricionista'] });

// 01. GET catálogo MET
router.get('/obtener_catalogo_mets', verificarToken, async (req, res) => {
    setCorsGet(res);
    try {
        const dominio = parseOptionalString(req.query.dominio);
        const result = await pool.query(
            'SELECT public.fn_obtener_catalogo_mets($1) AS catalogo',
            [dominio]
        );
        if (!result.rows?.length) {
            return res.status(500).json({ status: 'error', mensaje: 'Error al obtener el catálogo MET.' });
        }
        responderJsonLista(res, result.rows[0].catalogo);
    } catch (error) {
        responderErrorDb(res, error, 'GET /obtener_catalogo_mets');
    }
});

// 02. POST guardar perfil deportivo
router.post('/guardar_perfil_deportivo', verificarToken, async (req, res) => {
    setCorsPost(res);
    if (req.method === 'OPTIONS') return res.status(200).end();

    try {
        const {
            pacienteId,
            objetivo,
            nivel,
            horasSemana,
            tipoDeporte,
            faseEntrenamiento,
            restriccionDietetica,
            notas
        } = req.body;

        if (pacienteId === undefined || !objetivo || !nivel || horasSemana === undefined) {
            return res.status(400).json({
                status: 'error',
                mensaje: 'Faltan parámetros requeridos: pacienteId, objetivo, nivel, horasSemana.'
            });
        }

        const pacienteIdNum = parseInt(pacienteId, 10);
        const horasSemanaNum = parseFloat(horasSemana);
        if (Number.isNaN(pacienteIdNum) || Number.isNaN(horasSemanaNum) || horasSemanaNum < 0) {
            return res.status(400).json({ status: 'error', mensaje: 'Tipos de datos inválidos.' });
        }

        const result = await pool.query(
            `SELECT public.fn_guardar_perfil_deportivo(
                $1::INTEGER, $2::VARCHAR, $3::VARCHAR, $4::NUMERIC,
                $5::VARCHAR, $6::VARCHAR, $7::VARCHAR, $8::TEXT
            ) AS fecha_guardada`,
            [
                pacienteIdNum,
                String(objetivo),
                String(nivel),
                horasSemanaNum,
                parseOptionalString(tipoDeporte),
                parseOptionalString(faseEntrenamiento),
                parseOptionalString(restriccionDietetica),
                parseOptionalString(notas)
            ]
        );

        res.status(200).json({
            status: 'success',
            mensaje: 'Perfil deportivo guardado/actualizado correctamente.',
            fecha: result.rows[0].fecha_guardada
        });
    } catch (error) {
        responderErrorDb(res, error, 'POST /guardar_perfil_deportivo');
    }
});

// 03. GET obtener perfil deportivo
router.get('/obtener_perfil_deportivo', verificarToken, verificarPacienteQuery, async (req, res) => {
    setCorsGet(res);
    try {
        const pacienteIdNum = parseInt(req.query.pacienteId, 10);
        if (Number.isNaN(pacienteIdNum)) {
            return res.status(400).json({ status: 'error', mensaje: '"pacienteId" debe ser entero.' });
        }

        const result = await pool.query(
            'SELECT public.fn_obtener_perfil_deportivo($1) AS perfil',
            [pacienteIdNum]
        );
        responderJsonUnico(res, result.rows[0].perfil, 'el perfil deportivo');
    } catch (error) {
        responderErrorDb(res, error, 'GET /obtener_perfil_deportivo');
    }
});

// 04. POST guardar cálculos deportiva
router.post('/guardar_calculos_deportiva', verificarToken, async (req, res) => {
    setCorsPost(res);
    if (req.method === 'OPTIONS') return res.status(200).end();

    try {
        const { pacienteId, hidratacionMlDia, usaInsulina } = req.body;
        if (pacienteId === undefined) {
            return res.status(400).json({ status: 'error', mensaje: 'Falta parámetro requerido: pacienteId.' });
        }

        const pacienteIdNum = parseInt(pacienteId, 10);
        const hidratacionNum = parseOptionalInt(hidratacionMlDia);
        const usaInsulinaBool = parseOptionalBool(usaInsulina);

        if (Number.isNaN(pacienteIdNum) || Number.isNaN(hidratacionNum) || Number.isNaN(usaInsulinaBool)) {
            return res.status(400).json({ status: 'error', mensaje: 'Tipos de datos inválidos.' });
        }

        const result = await pool.query(
            `SELECT public.fn_guardar_calculos_deportiva(
                $1::INTEGER, $2::INTEGER, $3::BOOLEAN, $4::BOOLEAN
            ) AS fecha_guardada`,
            [pacienteIdNum, hidratacionNum, usaInsulinaBool === null ? false : usaInsulinaBool, true]
        );

        res.status(200).json({
            status: 'success',
            mensaje: 'Cálculos deportivos guardados/actualizados correctamente.',
            fecha: result.rows[0].fecha_guardada
        });
    } catch (error) {
        responderErrorDb(res, error, 'POST /guardar_calculos_deportiva');
    }
});

// 05. GET obtener cálculos deportiva
router.get('/obtener_calculos_deportiva', verificarToken, verificarPacienteQuery, async (req, res) => {
    setCorsGet(res);
    try {
        const pacienteIdNum = parseInt(req.query.pacienteId, 10);
        const result = await pool.query(
            'SELECT public.fn_obtener_calculos_deportiva($1) AS calculos',
            [pacienteIdNum]
        );
        responderJsonUnico(res, result.rows[0].calculos, 'los cálculos deportivos');
    } catch (error) {
        responderErrorDb(res, error, 'GET /obtener_calculos_deportiva');
    }
});

// 06. POST guardar sesión de ejercicio
router.post('/guardar_sesion_ejercicio', verificarToken, async (req, res) => {
    setCorsPost(res);
    if (req.method === 'OPTIONS') return res.status(200).end();

    try {
        const {
            pacienteId,
            idActividadMet,
            tipo,
            duracionMin,
            fechaHora,
            intensidadPct,
            borg,
            fcMedia,
            series,
            repeticiones,
            cargaKg,
            completada,
            lugar,
            notas
        } = req.body;

        if (pacienteId === undefined || idActividadMet === undefined || !tipo || duracionMin === undefined) {
            return res.status(400).json({
                status: 'error',
                mensaje: 'Faltan parámetros requeridos: pacienteId, idActividadMet, tipo, duracionMin.'
            });
        }

        const pacienteIdNum = parseInt(pacienteId, 10);
        const idActividadMetNum = parseInt(idActividadMet, 10);
        const duracionMinNum = parseInt(duracionMin, 10);
        const intensidadPctNum = parseOptionalFloat(intensidadPct);
        const borgNum = parseOptionalInt(borg);
        const fcMediaNum = parseOptionalInt(fcMedia);
        const seriesNum = parseOptionalInt(series);
        const repeticionesNum = parseOptionalInt(repeticiones);
        const cargaKgNum = parseOptionalFloat(cargaKg);
        const completadaBool = parseOptionalBool(completada);

        if ([pacienteIdNum, idActividadMetNum, duracionMinNum, intensidadPctNum, borgNum, fcMediaNum, seriesNum, repeticionesNum, cargaKgNum, completadaBool].some(Number.isNaN)) {
            return res.status(400).json({ status: 'error', mensaje: 'Tipos de datos inválidos.' });
        }

        // La hora guardada es hora de Chile: se devuelve como texto sin Z.
        const result = await pool.query(
            `SELECT to_char(public.fn_guardar_sesion_ejercicio(
                $1::INTEGER, $2::INTEGER, $3::VARCHAR, $4::INTEGER, $5::TIMESTAMP,
                $6::NUMERIC, $7::INTEGER, $8::INTEGER, $9::INTEGER, $10::INTEGER,
                $11::NUMERIC, $12::BOOLEAN, $13::VARCHAR, $14::TEXT
            ), 'YYYY-MM-DD"T"HH24:MI:SS') AS fecha_hora_guardada`,
            [
                pacienteIdNum,
                idActividadMetNum,
                String(tipo),
                duracionMinNum,
                parseOptionalString(fechaHora),
                intensidadPctNum,
                borgNum,
                fcMediaNum,
                seriesNum,
                repeticionesNum,
                cargaKgNum,
                completadaBool === null ? true : completadaBool,
                parseOptionalString(lugar),
                parseOptionalString(notas)
            ]
        );

        res.status(200).json({
            status: 'success',
            mensaje: 'Sesión de ejercicio guardada correctamente.',
            fechaHora: result.rows[0].fecha_hora_guardada
        });
    } catch (error) {
        responderErrorDb(res, error, 'POST /guardar_sesion_ejercicio');
    }
});

// 07. GET obtener sesiones de ejercicio
router.get('/obtener_sesion_ejercicio', verificarToken, verificarPacienteQuery, async (req, res) => {
    setCorsGet(res);
    try {
        const pacienteIdNum = parseInt(req.query.pacienteId, 10);
        const result = await pool.query(
            'SELECT public.fn_obtener_sesion_ejercicio($1) AS sesiones',
            [pacienteIdNum]
        );
        responderJsonLista(res, result.rows[0].sesiones);
    } catch (error) {
        responderErrorDb(res, error, 'GET /obtener_sesion_ejercicio');
    }
});

// 23. DELETE eliminar una sesión de ejercicio
router.delete('/eliminar_sesion_ejercicio', verificarToken, async (req, res) => {
    setCorsDelete(res);
    if (req.method === 'OPTIONS') return res.status(200).end();

    try {
        const { pacienteId, fechaHora } = req.query;
        if (pacienteId === undefined || fechaHora === undefined || String(fechaHora).trim() === '') {
            return res.status(400).json({
                status: 'error',
                mensaje: 'Faltan parámetros requeridos: pacienteId, fechaHora.'
            });
        }

        const pacienteIdNum = parseInt(pacienteId, 10);
        if (Number.isNaN(pacienteIdNum)) {
            return res.status(400).json({ status: 'error', mensaje: 'pacienteId debe ser un entero.' });
        }

        const result = await pool.query(
            `SELECT to_char(public.fn_eliminar_sesion_ejercicio($1::INTEGER, $2::TIMESTAMP), 'YYYY-MM-DD"T"HH24:MI:SS') AS fecha_hora`,
            [pacienteIdNum, String(fechaHora)]
        );
        if (!result.rows || result.rows.length === 0 || result.rows[0].fecha_hora === null) {
            return res.status(500).json({ status: 'error', mensaje: 'Error al eliminar la sesión de ejercicio.' });
        }

        res.status(200).json({
            status: 'success',
            mensaje: 'Sesión de ejercicio eliminada correctamente.',
            fechaHora: result.rows[0].fecha_hora
        });
    } catch (error) {
        responderErrorDb(res, error, 'DELETE /eliminar_sesion_ejercicio');
    }
});

// 08. POST guardar prescripción FITT
router.post('/guardar_prescripcion_ejercicio', verificarToken, async (req, res) => {
    setCorsPost(res);
    if (req.method === 'OPTIONS') return res.status(200).end();

    try {
        const {
            pacienteId,
            patologiaGuia,
            freqAerobicoSem,
            intAerobico,
            tiempoAerobicoMin,
            freqFuerzaSem,
            intFuerza,
            tipoAerobico,
            tipoFuerza,
            seriesReps,
            flexBalanceSem,
            supervision,
            indicaciones
        } = req.body;

        if (pacienteId === undefined || !patologiaGuia || freqAerobicoSem === undefined
            || !intAerobico || tiempoAerobicoMin === undefined
            || freqFuerzaSem === undefined || !intFuerza) {
            return res.status(400).json({
                status: 'error',
                mensaje: 'Faltan parámetros requeridos de la prescripción FITT.'
            });
        }

        const pacienteIdNum = parseInt(pacienteId, 10);
        const freqAerobicoSemNum = parseInt(freqAerobicoSem, 10);
        const tiempoAerobicoMinNum = parseInt(tiempoAerobicoMin, 10);
        const freqFuerzaSemNum = parseInt(freqFuerzaSem, 10);
        const flexBalanceSemNum = parseOptionalInt(flexBalanceSem);
        const supervisionBool = parseOptionalBool(supervision);

        if ([pacienteIdNum, freqAerobicoSemNum, tiempoAerobicoMinNum, freqFuerzaSemNum, flexBalanceSemNum, supervisionBool].some(Number.isNaN)) {
            return res.status(400).json({ status: 'error', mensaje: 'Tipos de datos inválidos.' });
        }

        const result = await pool.query(
            `SELECT public.fn_guardar_prescripcion_ejercicio(
                $1::INTEGER, $2::VARCHAR, $3::INTEGER, $4::VARCHAR, $5::INTEGER,
                $6::INTEGER, $7::VARCHAR, $8::VARCHAR, $9::VARCHAR, $10::VARCHAR,
                $11::INTEGER, $12::BOOLEAN, $13::TEXT
            ) AS fecha_guardada`,
            [
                pacienteIdNum,
                String(patologiaGuia),
                freqAerobicoSemNum,
                String(intAerobico),
                tiempoAerobicoMinNum,
                freqFuerzaSemNum,
                String(intFuerza),
                parseOptionalString(tipoAerobico),
                parseOptionalString(tipoFuerza),
                parseOptionalString(seriesReps),
                flexBalanceSemNum,
                supervisionBool === null ? false : supervisionBool,
                parseOptionalString(indicaciones)
            ]
        );

        res.status(200).json({
            status: 'success',
            mensaje: 'Prescripción de ejercicio guardada/actualizada correctamente.',
            fecha: result.rows[0].fecha_guardada
        });
    } catch (error) {
        responderErrorDb(res, error, 'POST /guardar_prescripcion_ejercicio');
    }
});

// 9. GET obtener prescripción FITT
router.get('/obtener_prescripcion_ejercicio', verificarToken, verificarPacienteQuery, async (req, res) => {
    setCorsGet(res);
    try {
        const pacienteIdNum = parseInt(req.query.pacienteId, 10);
        const result = await pool.query(
            'SELECT public.fn_obtener_prescripcion_ejercicio($1) AS prescripcion',
            [pacienteIdNum]
        );
        responderJsonUnico(res, result.rows[0].prescripcion, 'la prescripción de ejercicio');
    } catch (error) {
        responderErrorDb(res, error, 'GET /obtener_prescripcion_ejercicio');
    }
});

// 10. GET sugerir prescripción FITT
router.get('/sugerir_prescripcion_fitt', verificarToken, verificarPacienteQuery, async (req, res) => {
    setCorsGet(res);
    try {
        const { pacienteId, patologiaGuia } = req.query;
        if (!patologiaGuia) {
            return res.status(400).json({ status: 'error', mensaje: 'Falta parámetro requerido: patologiaGuia.' });
        }

        const pacienteIdNum = parseInt(pacienteId, 10);
        const result = await pool.query(
            'SELECT public.fn_sugerir_prescripcion_fitt($1, $2) AS sugerencia',
            [pacienteIdNum, String(patologiaGuia)]
        );

        res.status(200).json({ status: 'success', data: result.rows[0].sugerencia });
    } catch (error) {
        responderErrorDb(res, error, 'GET /sugerir_prescripcion_fitt');
    }
});

// 11. POST guardar evaluación de capacidad física
router.post('/guardar_evaluacion_capacidad_fisica', verificarToken, async (req, res) => {
    setCorsPost(res);
    if (req.method === 'OPTIONS') return res.status(200).end();

    try {
        const {
            pacienteId,
            tipoTest,
            vo2MlKgMin,
            distancia6mwtM,
            tiempoProtocoloMin,
            fcReposo,
            fcMaxMedida,
            borgFinal,
            spo2Min,
            rmEjercicio,
            pesoLevantadoKg,
            repsFallo,
            prensionKg,
            sitToStand30s,
            saltoLargoCm,
            pasosDia,
            ipaqCategoria,
            valida
        } = req.body;

        if (pacienteId === undefined || !tipoTest) {
            return res.status(400).json({ status: 'error', mensaje: 'Faltan parámetros requeridos: pacienteId, tipoTest.' });
        }

        const pacienteIdNum = parseInt(pacienteId, 10);
        const nums = [
            parseOptionalFloat(vo2MlKgMin),
            parseOptionalInt(distancia6mwtM),
            parseOptionalFloat(tiempoProtocoloMin),
            parseOptionalInt(fcReposo),
            parseOptionalInt(fcMaxMedida),
            parseOptionalInt(borgFinal),
            parseOptionalInt(spo2Min),
            parseOptionalFloat(pesoLevantadoKg),
            parseOptionalInt(repsFallo),
            parseOptionalFloat(prensionKg),
            parseOptionalInt(sitToStand30s),
            parseOptionalInt(saltoLargoCm),
            parseOptionalInt(pasosDia)
        ];
        const validaBool = parseOptionalBool(valida);

        if (Number.isNaN(pacienteIdNum) || nums.some(Number.isNaN) || Number.isNaN(validaBool)) {
            return res.status(400).json({ status: 'error', mensaje: 'Tipos de datos inválidos.' });
        }

        const result = await pool.query(
            `SELECT public.fn_guardar_evaluacion_capacidad_fisica(
                $1::INTEGER, $2::VARCHAR, $3::NUMERIC, $4::INTEGER, $5::NUMERIC,
                $6::INTEGER, $7::INTEGER, $8::INTEGER, $9::INTEGER, $10::VARCHAR,
                $11::NUMERIC, $12::INTEGER, $13::NUMERIC, $14::INTEGER, $15::INTEGER,
                $16::INTEGER, $17::VARCHAR, $18::BOOLEAN
            ) AS fecha_guardada`,
            [
                pacienteIdNum,
                String(tipoTest),
                nums[0], nums[1], nums[2], nums[3], nums[4], nums[5], nums[6],
                parseOptionalString(rmEjercicio),
                nums[7], nums[8], nums[9], nums[10], nums[11], nums[12],
                parseOptionalString(ipaqCategoria),
                validaBool === null ? true : validaBool
            ]
        );

        res.status(200).json({
            status: 'success',
            mensaje: 'Evaluación de capacidad física guardada correctamente.',
            fecha: result.rows[0].fecha_guardada
        });
    } catch (error) {
        responderErrorDb(res, error, 'POST /guardar_evaluacion_capacidad_fisica');
    }
});

// 12. GET obtener evaluaciones de capacidad física
router.get('/obtener_evaluacion_capacidad_fisica', verificarToken, verificarPacienteQuery, async (req, res) => {
    setCorsGet(res);
    try {
        const pacienteIdNum = parseInt(req.query.pacienteId, 10);
        const result = await pool.query(
            'SELECT public.fn_obtener_evaluacion_capacidad_fisica($1) AS evaluaciones',
            [pacienteIdNum]
        );
        responderJsonLista(res, result.rows[0].evaluaciones);
    } catch (error) {
        responderErrorDb(res, error, 'GET /obtener_evaluacion_capacidad_fisica');
    }
});

// 13. POST guardar control pre-ejercicio
router.post('/guardar_control_pre_ejercicio', verificarToken, async (req, res) => {
    setCorsPost(res);
    if (req.method === 'OPTIONS') return res.status(200).end();

    try {
        const {
            pacienteId,
            pas,
            pad,
            fcReposo,
            glicemiaMgDl,
            spo2,
            hbGDl,
            plaquetas,
            neutrofilos,
            temperaturaC,
            sintomasAgudos,
            usaInsulina,
            fechaHora
        } = req.body;

        if (pacienteId === undefined) {
            return res.status(400).json({ status: 'error', mensaje: 'Falta parámetro requerido: pacienteId.' });
        }

        const pacienteIdNum = parseInt(pacienteId, 10);
        const nums = [
            parseOptionalInt(pas),
            parseOptionalInt(pad),
            parseOptionalInt(fcReposo),
            parseOptionalInt(glicemiaMgDl),
            parseOptionalInt(spo2),
            parseOptionalFloat(hbGDl),
            parseOptionalInt(plaquetas),
            parseOptionalInt(neutrofilos),
            parseOptionalFloat(temperaturaC)
        ];
        const sintomasAgudosBool = parseOptionalBool(sintomasAgudos);
        const usaInsulinaBool = parseOptionalBool(usaInsulina);

        if (Number.isNaN(pacienteIdNum) || nums.some(Number.isNaN)
            || Number.isNaN(sintomasAgudosBool) || Number.isNaN(usaInsulinaBool)) {
            return res.status(400).json({ status: 'error', mensaje: 'Tipos de datos inválidos.' });
        }

        const result = await pool.query(
            `SELECT public.fn_guardar_control_pre_ejercicio(
                $1::INTEGER, $2::INTEGER, $3::INTEGER, $4::INTEGER, $5::INTEGER,
                $6::INTEGER, $7::NUMERIC, $8::INTEGER, $9::INTEGER, $10::NUMERIC,
                $11::BOOLEAN, $12::BOOLEAN, $13::TIMESTAMP
            ) AS control`,
            [
                pacienteIdNum,
                nums[0], nums[1], nums[2], nums[3], nums[4], nums[5], nums[6], nums[7], nums[8],
                sintomasAgudosBool === null ? false : sintomasAgudosBool,
                usaInsulinaBool === null ? false : usaInsulinaBool,
                parseOptionalString(fechaHora)
            ]
        );

        res.status(200).json({
            status: 'success',
            mensaje: 'Control pre-ejercicio guardado correctamente.',
            data: result.rows[0].control
        });
    } catch (error) {
        responderErrorDb(res, error, 'POST /guardar_control_pre_ejercicio');
    }
});

// 14. GET obtener controles pre-ejercicio
router.get('/obtener_control_pre_ejercicio', verificarToken, verificarPacienteQuery, async (req, res) => {
    setCorsGet(res);
    try {
        const pacienteIdNum = parseInt(req.query.pacienteId, 10);
        const result = await pool.query(
            'SELECT public.fn_obtener_control_pre_ejercicio($1) AS controles',
            [pacienteIdNum]
        );
        responderJsonLista(res, result.rows[0].controles);
    } catch (error) {
        responderErrorDb(res, error, 'GET /obtener_control_pre_ejercicio');
    }
});

// 15. POST guardar contraindicaciones de ejercicio
router.post('/guardar_contraindicaciones_ejercicio', verificarToken, async (req, res) => {
    setCorsPost(res);
    if (req.method === 'OPTIONS') return res.status(200).end();

    try {
        const { pacienteId, ...flags } = req.body;
        if (pacienteId === undefined) {
            return res.status(400).json({ status: 'error', mensaje: 'Falta parámetro requerido: pacienteId.' });
        }

        const pacienteIdNum = parseInt(pacienteId, 10);
        if (Number.isNaN(pacienteIdNum)) {
            return res.status(400).json({ status: 'error', mensaje: 'pacienteId debe ser entero.' });
        }

        const boolFields = [
            'metastasisOsea', 'ostomia', 'neutropenia', 'caquexiaGrave', 'neuropatiaPeriferica',
            'anginaInestable', 'icDescompensada', 'arritmiaDescompensada', 'estenosisAorticaSevera',
            'anticoagulacion', 'betabloqueador', 'diuretico', 'estatinaMialgia',
            'restriccionLiquidos', 'dolorOseoActual', 'testEsfuerzoIndicado'
        ];
        const parsed = boolFields.map((field) => {
            const val = parseOptionalBool(flags[field]);
            if (Number.isNaN(val)) throw new Error(`Tipo inválido para ${field}`);
            return val === null ? false : val;
        });

        const result = await pool.query(
            `SELECT public.fn_guardar_contraindicaciones_ejercicio(
                $1::INTEGER,
                $2::BOOLEAN, $3::BOOLEAN, $4::BOOLEAN, $5::BOOLEAN, $6::BOOLEAN,
                $7::BOOLEAN, $8::BOOLEAN, $9::BOOLEAN, $10::BOOLEAN, $11::BOOLEAN,
                $12::BOOLEAN, $13::BOOLEAN, $14::BOOLEAN, $15::BOOLEAN, $16::BOOLEAN, $17::BOOLEAN
            ) AS id_contraindicaciones`,
            [pacienteIdNum, ...parsed]
        );

        res.status(200).json({
            status: 'success',
            mensaje: 'Contraindicaciones de ejercicio guardadas/actualizadas correctamente.',
            idContraindicaciones: result.rows[0].id_contraindicaciones
        });
    } catch (error) {
        if (error.message?.startsWith('Tipo inválido')) {
            return res.status(400).json({ status: 'error', mensaje: error.message });
        }
        responderErrorDb(res, error, 'POST /guardar_contraindicaciones_ejercicio');
    }
});

// 16. GET obtener contraindicaciones de ejercicio
router.get('/obtener_contraindicaciones_ejercicio', verificarToken, verificarPacienteQuery, async (req, res) => {
    setCorsGet(res);
    try {
        const pacienteIdNum = parseInt(req.query.pacienteId, 10);
        const result = await pool.query(
            'SELECT public.fn_obtener_contraindicaciones_ejercicio($1) AS contraindicaciones',
            [pacienteIdNum]
        );
        responderJsonUnico(res, result.rows[0].contraindicaciones, 'las contraindicaciones de ejercicio');
    } catch (error) {
        responderErrorDb(res, error, 'GET /obtener_contraindicaciones_ejercicio');
    }
});

// 17. GET evaluar semáforo de ejercicio
router.get('/evaluar_semaforo_ejercicio', verificarToken, verificarPacienteQuery, async (req, res) => {
    setCorsGet(res);
    try {
        const pacienteIdNum = parseInt(req.query.pacienteId, 10);
        const nums = [
            parseOptionalInt(req.query.pas),
            parseOptionalInt(req.query.pad),
            parseOptionalInt(req.query.glicemiaMgDl),
            parseOptionalInt(req.query.spo2),
            parseOptionalFloat(req.query.hbGDl),
            parseOptionalInt(req.query.plaquetas),
            parseOptionalInt(req.query.neutrofilos),
            parseOptionalFloat(req.query.temperaturaC)
        ];
        const sintomasAgudosBool = parseOptionalBool(req.query.sintomasAgudos);
        const usaInsulinaBool = parseOptionalBool(req.query.usaInsulina);

        if (nums.some(Number.isNaN) || Number.isNaN(sintomasAgudosBool) || Number.isNaN(usaInsulinaBool)) {
            return res.status(400).json({ status: 'error', mensaje: 'Tipos de datos inválidos en query.' });
        }

        const result = await pool.query(
            `SELECT public.fn_evaluar_semaforo_ejercicio(
                $1::INTEGER, $2::INTEGER, $3::INTEGER, $4::INTEGER, $5::INTEGER,
                $6::NUMERIC, $7::INTEGER, $8::INTEGER, $9::NUMERIC,
                $10::BOOLEAN, $11::BOOLEAN
            ) AS semaforo`,
            [
                pacienteIdNum,
                nums[0], nums[1], nums[2], nums[3], nums[4], nums[5], nums[6], nums[7],
                sintomasAgudosBool === null ? false : sintomasAgudosBool,
                usaInsulinaBool === null ? false : usaInsulinaBool
            ]
        );

        res.status(200).json({ status: 'success', data: result.rows[0].semaforo });
    } catch (error) {
        responderErrorDb(res, error, 'GET /evaluar_semaforo_ejercicio');
    }
});

// 18. GET calcular kcal ejercicio semana
router.get('/calcular_kcal_ejercicio_semana', verificarToken, verificarPacienteQuery, async (req, res) => {
    setCorsGet(res);
    try {
        const pacienteIdNum = parseInt(req.query.pacienteId, 10);
        const result = await pool.query(
            'SELECT public.fn_calcular_kcal_ejercicio_semana($1) AS kcal_ejercicio_semana',
            [pacienteIdNum]
        );
        res.status(200).json({
            status: 'success',
            data: { kcalEjercicioSemana: result.rows[0].kcal_ejercicio_semana }
        });
    } catch (error) {
        responderErrorDb(res, error, 'GET /calcular_kcal_ejercicio_semana');
    }
});

// 19. GET calcular metas de perfil por objetivo
router.get('/calcular_metas_perfil', verificarToken, async (req, res) => {
    setCorsGet(res);
    try {
        const { objetivo } = req.query;
        if (!objetivo) {
            return res.status(400).json({ status: 'error', mensaje: 'Falta parámetro requerido: objetivo.' });
        }
        const result = await pool.query(
            'SELECT public.fn_calcular_metas_perfil($1) AS metas',
            [String(objetivo)]
        );
        res.status(200).json({ status: 'success', data: result.rows[0].metas });
    } catch (error) {
        responderErrorDb(res, error, 'GET /calcular_metas_perfil');
    }
});

// 20. POST calcular kcal sesión
router.post('/calcular_kcal_sesion', verificarToken, async (req, res) => {
    setCorsPost(res);
    if (req.method === 'OPTIONS') return res.status(200).end();

    try {
        const { mets, pesoKg, duracionMin } = req.body;
        if (mets === undefined || pesoKg === undefined || duracionMin === undefined) {
            return res.status(400).json({ status: 'error', mensaje: 'Faltan parámetros: mets, pesoKg, duracionMin.' });
        }

        const metsNum = parseFloat(mets);
        const pesoNum = parseFloat(pesoKg);
        const duracionNum = parseInt(duracionMin, 10);
        if ([metsNum, pesoNum, duracionNum].some(Number.isNaN)) {
            return res.status(400).json({ status: 'error', mensaje: 'Tipos de datos inválidos.' });
        }

        const result = await pool.query(
            'SELECT public.fn_calcular_kcal_sesion($1::NUMERIC, $2::NUMERIC, $3::INTEGER) AS kcal_sesion',
            [metsNum, pesoNum, duracionNum]
        );

        res.status(200).json({
            status: 'success',
            data: { kcalSesion: result.rows[0].kcal_sesion }
        });
    } catch (error) {
        responderErrorDb(res, error, 'POST /calcular_kcal_sesion');
    }
});

// 21. POST estimar 1RM Epley
router.post('/estimar_1rm_epley', verificarToken, async (req, res) => {
    setCorsPost(res);
    if (req.method === 'OPTIONS') return res.status(200).end();

    try {
        const { pesoLevantadoKg, repsFallo } = req.body;
        if (pesoLevantadoKg === undefined || repsFallo === undefined) {
            return res.status(400).json({ status: 'error', mensaje: 'Faltan parámetros: pesoLevantadoKg, repsFallo.' });
        }

        const pesoNum = parseFloat(pesoLevantadoKg);
        const repsNum = parseInt(repsFallo, 10);
        if (Number.isNaN(pesoNum) || Number.isNaN(repsNum)) {
            return res.status(400).json({ status: 'error', mensaje: 'Tipos de datos inválidos.' });
        }

        const result = await pool.query(
            'SELECT public.fn_estimar_1rm_epley($1::NUMERIC, $2::INTEGER) AS rm_kg',
            [pesoNum, repsNum]
        );

        res.status(200).json({
            status: 'success',
            data: { rmKg: result.rows[0].rm_kg }
        });
    } catch (error) {
        responderErrorDb(res, error, 'POST /estimar_1rm_epley');
    }
});

app.use(router);
module.exports = router;
