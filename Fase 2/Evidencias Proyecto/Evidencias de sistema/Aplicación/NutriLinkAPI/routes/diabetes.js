const express = require("express")
const app = express()
const router = express.Router()
const pool = require('../db/db')
const bodyParser = require('body-parser');

const { verificarToken, verificarIdPropio } = require('../middlewares/auth');

app.use(express.json())
app.use(bodyParser.json());

/*
Endpoints
01. POST para GUARDAR/ACTUALIZAR cálculos de diabetes (Bolus Wizard)
02. GET para OBTENER los últimos cálculos de diabetes de un paciente
03. POST para GUARDAR un registro de glicemia
04. GET para OBTENER los registros de glicemia de un paciente
05. POST para GUARDAR/ACTUALIZAR diagnóstico médico de diabetes
06. GET para OBTENER el último diagnóstico médico de diabetes
07. POST para GUARDAR/ACTUALIZAR una dosis del esquema de insulinoterapia
08. GET para OBTENER el esquema de insulinoterapia vigente
09. POST para GUARDAR/ACTUALIZAR complicaciones de diabetes
10. GET para OBTENER complicaciones de diabetes
11. POST para CALCULAR bolo prandial (Bolus Wizard)
12. GET para CALCULAR metas de glicemia según edad, diagnóstico y embarazo
13. GET para OBTENER grupo etario
14. GET para OBTENER CHO por tiempo de comida desde la última dieta
15. POST para SUGERIR diagnóstico ADA 2010 a partir de exámenes
16. GET para SUGERIR gramos de CHO de rescate por peso
17. DELETE para ELIMINAR una dosis del esquema de insulinoterapia
*/

function responderErrorDb(res, error, contexto) {
    console.error(`Error en ${contexto}:`, error);
    const dbErrorMessage = error.message || 'Error desconocido.';
    if (dbErrorMessage.includes('Paciente ID') || dbErrorMessage.includes('no encontrado') || dbErrorMessage.includes('FK')) {
        return res.status(404).json({ status: 'error', mensaje: 'Paciente u otro recurso no encontrado.', detalle_db: dbErrorMessage });
    }
    if (dbErrorMessage.includes('obligatorio') || dbErrorMessage.includes('inválid') || dbErrorMessage.includes('debe ser') || dbErrorMessage.includes('Debe ingresar')) {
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

// 01. POST para GUARDAR/ACTUALIZAR cálculos de diabetes (Bolus Wizard)
router.post('/guardar_calculos_diabetes', verificarToken, async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

    if (req.method === 'OPTIONS') {
        return res.status(200).end();
    }

    try {
        const {
            pacienteId,
            nUnidadesDia,
            nUnidadesPrecomida,
            choTComidaIndic,
            glicemiaAyuno
        } = req.body;

        if (pacienteId === undefined || nUnidadesDia === undefined) {
            return res.status(400).json({ status: 'error', mensaje: 'Faltan parámetros requeridos: pacienteId, nUnidadesDia.' });
        }

        const pacienteIdNum = parseInt(pacienteId, 10);
        const nUnidadesDiaNum = parseInt(nUnidadesDia, 10);
        const nUnidadesPrecomidaNum = parseOptionalInt(nUnidadesPrecomida);
        const choTComidaIndicNum = parseOptionalFloat(choTComidaIndic);
        const glicemiaAyunoNum = parseOptionalInt(glicemiaAyuno);

        if (Number.isNaN(pacienteIdNum) || Number.isNaN(nUnidadesDiaNum)
            || Number.isNaN(nUnidadesPrecomidaNum) || Number.isNaN(choTComidaIndicNum)
            || Number.isNaN(glicemiaAyunoNum)) {
            return res.status(400).json({ status: 'error', mensaje: 'Tipos de datos inválidos.' });
        }
        if (nUnidadesDiaNum <= 0) {
            return res.status(400).json({ status: 'error', mensaje: 'nUnidadesDia debe ser mayor a 0.' });
        }

        const sql = `
            SELECT public.fn_guardar_calculos_diabetes(
                $1::INTEGER, $2::INTEGER, $3::INTEGER, $4::NUMERIC, $5::INTEGER
            ) AS fecha_guardada`;
        const params = [
            pacienteIdNum,
            nUnidadesDiaNum,
            nUnidadesPrecomidaNum,
            choTComidaIndicNum,
            glicemiaAyunoNum
        ];
        const result = await pool.query(sql, params);

        if (!result.rows || result.rows.length === 0 || result.rows[0].fecha_guardada === null) {
            return res.status(500).json({ status: 'error', mensaje: 'Error al ejecutar la función de guardado en la base de datos.' });
        }

        res.status(200).json({
            status: 'success',
            mensaje: 'Cálculos de diabetes guardados/actualizados correctamente.',
            fecha: result.rows[0].fecha_guardada
        });
    } catch (error) {
        responderErrorDb(res, error, 'POST /guardar_calculos_diabetes');
    }
});

// 02. GET para OBTENER los últimos cálculos de diabetes de un paciente
router.get(
    '/obtener_calculos_diabetes',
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
        if (Number.isNaN(pacienteIdNum)) {
            return res.status(400).json({ status: 'error', mensaje: '"pacienteId" debe ser entero.' });
        }

        const result = await pool.query(
            'SELECT public.fn_obtener_calculos_diabetes($1) AS calculos',
            [pacienteIdNum]
        );
        if (!result.rows || result.rows.length === 0) {
            return res.status(500).json({ status: 'error', mensaje: 'Error al obtener respuesta de la función de cálculos de diabetes.' });
        }

        const data = result.rows[0].calculos;
        if (data === null || data.error) {
            return res.status(500).json({ status: 'error', mensaje: data?.error || 'No se pudieron obtener los cálculos de diabetes.' });
        }
        if (data.mensaje) {
            return res.status(404).json({ status: 'not_found', mensaje: data.mensaje });
        }

        res.status(200).json({ status: 'success', data });
    } catch (error) {
        responderErrorDb(res, error, 'GET /obtener_calculos_diabetes');
    }
});

// 03. POST para GUARDAR un registro de glicemia
router.post('/guardar_registro_glicemia', verificarToken, async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

    if (req.method === 'OPTIONS') {
        return res.status(200).end();
    }

    try {
        const {
            pacienteId,
            glicemiaAyuno,
            glicemia2h,
            glicemiaCasual,
            hba1c,
            sintomas,
            sintomasPresentes
        } = req.body;

        if (pacienteId === undefined) {
            return res.status(400).json({ status: 'error', mensaje: 'Falta parámetro requerido: pacienteId.' });
        }

        const pacienteIdNum = parseInt(pacienteId, 10);
        const glicemiaAyunoNum = parseOptionalInt(glicemiaAyuno);
        const glicemia2hNum = parseOptionalInt(glicemia2h);
        const glicemiaCasualNum = parseOptionalInt(glicemiaCasual);
        const hba1cNum = parseOptionalFloat(hba1c);
        const sintomasPresentesBool = parseOptionalBool(sintomasPresentes);

        if (Number.isNaN(pacienteIdNum) || Number.isNaN(glicemiaAyunoNum) || Number.isNaN(glicemia2hNum)
            || Number.isNaN(glicemiaCasualNum) || Number.isNaN(hba1cNum)
            || Number.isNaN(sintomasPresentesBool)) {
            return res.status(400).json({ status: 'error', mensaje: 'Tipos de datos inválidos.' });
        }
        if (glicemiaAyunoNum === null && glicemia2hNum === null && glicemiaCasualNum === null && hba1cNum === null) {
            return res.status(400).json({ status: 'error', mensaje: 'Debe ingresar al menos una medición de glicemia o HbA1c.' });
        }

        const sql = `
            SELECT public.fn_guardar_registro_glicemia(
                $1::INTEGER, $2::INTEGER, $3::INTEGER, $4::INTEGER, $5::NUMERIC, $6::VARCHAR, $7::BOOLEAN
            ) AS fecha_guardada`;
        const params = [
            pacienteIdNum,
            glicemiaAyunoNum,
            glicemia2hNum,
            glicemiaCasualNum,
            hba1cNum,
            sintomas === undefined || sintomas === null || String(sintomas).trim() === '' ? null : String(sintomas),
            sintomasPresentesBool
        ];
        const result = await pool.query(sql, params);

        if (!result.rows || result.rows.length === 0 || result.rows[0].fecha_guardada === null) {
            return res.status(500).json({ status: 'error', mensaje: 'Error al ejecutar la función de guardado en la base de datos.' });
        }

        res.status(200).json({
            status: 'success',
            mensaje: 'Registro de glicemia guardado correctamente.',
            fecha: result.rows[0].fecha_guardada
        });
    } catch (error) {
        responderErrorDb(res, error, 'POST /guardar_registro_glicemia');
    }
});

// 04. GET para OBTENER los registros de glicemia de un paciente
router.get(
    '/obtener_registro_glicemia',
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
        if (Number.isNaN(pacienteIdNum)) {
            return res.status(400).json({ status: 'error', mensaje: '"pacienteId" debe ser entero.' });
        }

        const result = await pool.query(
            'SELECT public.fn_obtener_registro_glicemia($1) AS registros',
            [pacienteIdNum]
        );
        if (!result.rows || result.rows.length === 0) {
            return res.status(500).json({ status: 'error', mensaje: 'Error al obtener respuesta de la función de registro de glicemia.' });
        }

        const data = result.rows[0].registros;
        if (data === null || data.error) {
            return res.status(500).json({ status: 'error', mensaje: data?.error || 'No se pudieron obtener los registros de glicemia.' });
        }
        if (data.mensaje) {
            return res.status(404).json({ status: 'not_found', mensaje: data.mensaje });
        }

        res.status(200).json({ status: 'success', data });
    } catch (error) {
        responderErrorDb(res, error, 'GET /obtener_registro_glicemia');
    }
});

// 05. POST para GUARDAR/ACTUALIZAR diagnóstico médico de diabetes
router.post('/guardar_diagnosticos_medicos', verificarToken, async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

    if (req.method === 'OPTIONS') {
        return res.status(200).end();
    }

    try {
        const { pacienteId, diagDiabetes, fragilidad } = req.body;
        if (pacienteId === undefined) {
            return res.status(400).json({ status: 'error', mensaje: 'Falta parámetro requerido: pacienteId.' });
        }

        const pacienteIdNum = parseInt(pacienteId, 10);
        const fragilidadBool = parseOptionalBool(fragilidad);
        const diagVal = (diagDiabetes === undefined || diagDiabetes === null || String(diagDiabetes).trim() === '')
            ? null
            : String(diagDiabetes);

        if (Number.isNaN(pacienteIdNum) || Number.isNaN(fragilidadBool)) {
            return res.status(400).json({ status: 'error', mensaje: 'Tipos de datos inválidos.' });
        }

        const sql = `
            SELECT public.fn_guardar_diagnosticos_medicos(
                $1::INTEGER, $2::VARCHAR, $3::BOOLEAN
            ) AS fecha_guardada`;
        const result = await pool.query(sql, [
            pacienteIdNum,
            diagVal,
            fragilidadBool === null ? false : fragilidadBool
        ]);

        if (!result.rows || result.rows.length === 0 || result.rows[0].fecha_guardada === null) {
            return res.status(500).json({ status: 'error', mensaje: 'Error al ejecutar la función de guardado en la base de datos.' });
        }

        res.status(200).json({
            status: 'success',
            mensaje: 'Diagnóstico médico guardado/actualizado correctamente.',
            fecha: result.rows[0].fecha_guardada
        });
    } catch (error) {
        responderErrorDb(res, error, 'POST /guardar_diagnosticos_medicos');
    }
});

// 06. GET para OBTENER el último diagnóstico médico de diabetes
router.get(
    '/obtener_diagnosticos_medicos',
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
        if (Number.isNaN(pacienteIdNum)) {
            return res.status(400).json({ status: 'error', mensaje: '"pacienteId" debe ser entero.' });
        }

        const result = await pool.query(
            'SELECT public.fn_obtener_diagnosticos_medicos($1) AS diagnostico',
            [pacienteIdNum]
        );
        if (!result.rows || result.rows.length === 0) {
            return res.status(500).json({ status: 'error', mensaje: 'Error al obtener respuesta de la función de diagnósticos médicos.' });
        }

        const data = result.rows[0].diagnostico;
        if (data === null || data.error) {
            return res.status(500).json({ status: 'error', mensaje: data?.error || 'No se pudieron obtener los diagnósticos médicos.' });
        }
        if (data.mensaje) {
            return res.status(404).json({ status: 'not_found', mensaje: data.mensaje });
        }

        res.status(200).json({ status: 'success', data });
    } catch (error) {
        responderErrorDb(res, error, 'GET /obtener_diagnosticos_medicos');
    }
});

// 07. POST para GUARDAR/ACTUALIZAR una dosis del esquema de insulinoterapia
router.post('/guardar_esquema_insulinoterapia', verificarToken, async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

    if (req.method === 'OPTIONS') {
        return res.status(200).end();
    }

    try {
        const {
            pacienteId,
            tipoInsulina,
            dosisUnidades,
            horarioAdmin,
            momentoDia,
            nombreComercial,
            combinadoHgo,
            detalleHgo
        } = req.body;

        if (pacienteId === undefined || tipoInsulina === undefined || dosisUnidades === undefined
            || horarioAdmin === undefined || momentoDia === undefined) {
            return res.status(400).json({
                status: 'error',
                mensaje: 'Faltan parámetros requeridos: pacienteId, tipoInsulina, dosisUnidades, horarioAdmin, momentoDia.'
            });
        }

        const pacienteIdNum = parseInt(pacienteId, 10);
        const dosisNum = parseFloat(dosisUnidades);
        const combinadoHgoBool = parseOptionalBool(combinadoHgo);

        if (!/^\d{1,2}:\d{2}(:\d{2})?$/.test(horarioAdmin)) {
            return res.status(400).json({ status: 'error', mensaje: 'Formato de horarioAdmin inválido (H:MM, HH:MM o HH:MM:SS).' });
        }
        if (Number.isNaN(pacienteIdNum) || Number.isNaN(dosisNum) || Number.isNaN(combinadoHgoBool)) {
            return res.status(400).json({ status: 'error', mensaje: 'Tipos de datos inválidos.' });
        }
        if (dosisNum <= 0) {
            return res.status(400).json({ status: 'error', mensaje: 'dosisUnidades debe ser mayor a 0.' });
        }

        const sql = `
            SELECT public.fn_guardar_esquema_insulinoterapia(
                $1::INTEGER, $2::VARCHAR, $3::NUMERIC, $4::TIME, $5::VARCHAR, $6::VARCHAR, $7::BOOLEAN, $8::TEXT
            ) AS id_esquema`;
        const params = [
            pacienteIdNum,
            String(tipoInsulina),
            dosisNum,
            horarioAdmin,
            String(momentoDia),
            (nombreComercial === undefined || nombreComercial === null || String(nombreComercial).trim() === '')
                ? null
                : String(nombreComercial),
            combinadoHgoBool === null ? false : combinadoHgoBool,
            (detalleHgo === undefined || detalleHgo === null || String(detalleHgo).trim() === '')
                ? null
                : String(detalleHgo)
        ];
        const result = await pool.query(sql, params);

        if (!result.rows || result.rows.length === 0 || result.rows[0].id_esquema === null) {
            return res.status(500).json({ status: 'error', mensaje: 'Error al ejecutar la función de guardado en la base de datos.' });
        }

        res.status(200).json({
            status: 'success',
            mensaje: 'Esquema de insulinoterapia guardado/actualizado correctamente.',
            idEsquema: result.rows[0].id_esquema
        });
    } catch (error) {
        responderErrorDb(res, error, 'POST /guardar_esquema_insulinoterapia');
    }
});

// 08. GET para OBTENER el esquema de insulinoterapia vigente
router.get(
    '/obtener_esquema_insulinoterapia',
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
        if (Number.isNaN(pacienteIdNum)) {
            return res.status(400).json({ status: 'error', mensaje: '"pacienteId" debe ser entero.' });
        }

        const result = await pool.query(
            'SELECT public.fn_obtener_esquema_insulinoterapia($1) AS esquema',
            [pacienteIdNum]
        );
        if (!result.rows || result.rows.length === 0) {
            return res.status(500).json({ status: 'error', mensaje: 'Error al obtener respuesta de la función de esquema de insulinoterapia.' });
        }

        const data = result.rows[0].esquema;
        if (data === null || data.error) {
            return res.status(500).json({ status: 'error', mensaje: data?.error || 'No se pudo obtener el esquema de insulinoterapia.' });
        }
        if (data.mensaje) {
            return res.status(404).json({ status: 'not_found', mensaje: data.mensaje });
        }

        res.status(200).json({ status: 'success', data });
    } catch (error) {
        responderErrorDb(res, error, 'GET /obtener_esquema_insulinoterapia');
    }
});

// 17. DELETE para ELIMINAR una dosis del esquema de insulinoterapia
router.delete('/eliminar_esquema_insulinoterapia', verificarToken, async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

    if (req.method === 'OPTIONS') {
        return res.status(200).end();
    }

    try {
        const { pacienteId, idEsquema } = req.query;
        if (pacienteId === undefined || idEsquema === undefined) {
            return res.status(400).json({
                status: 'error',
                mensaje: 'Faltan parámetros requeridos: pacienteId, idEsquema.'
            });
        }

        const pacienteIdNum = parseInt(pacienteId, 10);
        const idEsquemaNum = parseInt(idEsquema, 10);
        if (Number.isNaN(pacienteIdNum) || Number.isNaN(idEsquemaNum)) {
            return res.status(400).json({ status: 'error', mensaje: 'pacienteId e idEsquema deben ser enteros.' });
        }

        const result = await pool.query(
            'SELECT public.fn_eliminar_esquema_insulinoterapia($1::INTEGER, $2::INTEGER) AS id_esquema',
            [pacienteIdNum, idEsquemaNum]
        );
        if (!result.rows || result.rows.length === 0 || result.rows[0].id_esquema === null) {
            return res.status(500).json({ status: 'error', mensaje: 'Error al eliminar la dosis del esquema.' });
        }

        res.status(200).json({
            status: 'success',
            mensaje: 'Dosis del esquema de insulinoterapia eliminada correctamente.',
            idEsquema: result.rows[0].id_esquema
        });
    } catch (error) {
        responderErrorDb(res, error, 'DELETE /eliminar_esquema_insulinoterapia');
    }
});

// 09. POST para GUARDAR/ACTUALIZAR complicaciones de diabetes
router.post('/guardar_complicaciones_diabetes', verificarToken, async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

    if (req.method === 'OPTIONS') {
        return res.status(200).end();
    }

    try {
        const {
            pacienteId,
            retinopatiaDiabetica,
            neuropatiaPeriferica,
            neuropatiaAutonomica,
            nefropatiaDiabetica,
            enfermedadVascular,
            htaConcomitante
        } = req.body;

        if (pacienteId === undefined) {
            return res.status(400).json({ status: 'error', mensaje: 'Falta parámetro requerido: pacienteId.' });
        }

        const pacienteIdNum = parseInt(pacienteId, 10);
        const retinopatia = parseOptionalBool(retinopatiaDiabetica);
        const neuropatiaPerif = parseOptionalBool(neuropatiaPeriferica);
        const neuropatiaAuto = parseOptionalBool(neuropatiaAutonomica);
        const nefropatia = parseOptionalBool(nefropatiaDiabetica);
        const vascular = parseOptionalBool(enfermedadVascular);
        const hta = parseOptionalBool(htaConcomitante);

        if (Number.isNaN(pacienteIdNum) || Number.isNaN(retinopatia) || Number.isNaN(neuropatiaPerif)
            || Number.isNaN(neuropatiaAuto) || Number.isNaN(nefropatia) || Number.isNaN(vascular) || Number.isNaN(hta)) {
            return res.status(400).json({ status: 'error', mensaje: 'Los flags de complicaciones deben ser booleanos.' });
        }

        const sql = `
            SELECT public.fn_guardar_complicaciones_diabetes(
                $1::INTEGER, $2::BOOLEAN, $3::BOOLEAN, $4::BOOLEAN, $5::BOOLEAN, $6::BOOLEAN, $7::BOOLEAN
            ) AS id_complicaciones`;
        const result = await pool.query(sql, [
            pacienteIdNum,
            retinopatia === null ? false : retinopatia,
            neuropatiaPerif === null ? false : neuropatiaPerif,
            neuropatiaAuto === null ? false : neuropatiaAuto,
            nefropatia === null ? false : nefropatia,
            vascular === null ? false : vascular,
            hta === null ? false : hta
        ]);

        if (!result.rows || result.rows.length === 0 || result.rows[0].id_complicaciones === null) {
            return res.status(500).json({ status: 'error', mensaje: 'Error al ejecutar la función de guardado en la base de datos.' });
        }

        res.status(200).json({
            status: 'success',
            mensaje: 'Complicaciones de diabetes guardadas/actualizadas correctamente.',
            idComplicaciones: result.rows[0].id_complicaciones
        });
    } catch (error) {
        responderErrorDb(res, error, 'POST /guardar_complicaciones_diabetes');
    }
});

// 10. GET para OBTENER complicaciones de diabetes
router.get(
    '/obtener_complicaciones_diabetes',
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
        if (Number.isNaN(pacienteIdNum)) {
            return res.status(400).json({ status: 'error', mensaje: '"pacienteId" debe ser entero.' });
        }

        const result = await pool.query(
            'SELECT public.fn_obtener_complicaciones_diabetes($1) AS complicaciones',
            [pacienteIdNum]
        );
        if (!result.rows || result.rows.length === 0) {
            return res.status(500).json({ status: 'error', mensaje: 'Error al obtener respuesta de la función de complicaciones de diabetes.' });
        }

        const data = result.rows[0].complicaciones;
        if (data === null || data.error) {
            return res.status(500).json({ status: 'error', mensaje: data?.error || 'No se pudieron obtener las complicaciones de diabetes.' });
        }
        if (data.mensaje) {
            return res.status(404).json({ status: 'not_found', mensaje: data.mensaje });
        }

        res.status(200).json({ status: 'success', data });
    } catch (error) {
        responderErrorDb(res, error, 'GET /obtener_complicaciones_diabetes');
    }
});

// 11. POST para CALCULAR bolo prandial (Bolus Wizard)
router.post('/calcular_bolo_wizard', verificarToken, async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

    if (req.method === 'OPTIONS') {
        return res.status(200).end();
    }

    try {
        const { pacienteId, choIngresadosG, glicemiaActual } = req.body;
        if (pacienteId === undefined || choIngresadosG === undefined || glicemiaActual === undefined) {
            return res.status(400).json({
                status: 'error',
                mensaje: 'Faltan parámetros requeridos: pacienteId, choIngresadosG, glicemiaActual.'
            });
        }

        const pacienteIdNum = parseInt(pacienteId, 10);
        const choNum = parseFloat(choIngresadosG);
        const glicemiaNum = parseInt(glicemiaActual, 10);

        if (Number.isNaN(pacienteIdNum) || Number.isNaN(choNum) || Number.isNaN(glicemiaNum)) {
            return res.status(400).json({ status: 'error', mensaje: 'pacienteId y glicemiaActual deben ser enteros; choIngresadosG debe ser numérico.' });
        }
        if (choNum < 0) {
            return res.status(400).json({ status: 'error', mensaje: 'choIngresadosG no puede ser negativo.' });
        }

        const result = await pool.query(
            'SELECT public.fn_calcular_bolo_wizard($1::INTEGER, $2::NUMERIC, $3::INTEGER) AS bolo',
            [pacienteIdNum, choNum, glicemiaNum]
        );
        if (!result.rows || result.rows.length === 0 || result.rows[0].bolo === null) {
            return res.status(500).json({ status: 'error', mensaje: 'Error al calcular el bolo de insulina.' });
        }

        res.status(200).json({
            status: 'success',
            data: result.rows[0].bolo
        });
    } catch (error) {
        responderErrorDb(res, error, 'POST /calcular_bolo_wizard');
    }
});

// 12. GET para CALCULAR metas de glicemia
router.get(
    '/calcular_metas_glicemia',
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
        if (Number.isNaN(pacienteIdNum)) {
            return res.status(400).json({ status: 'error', mensaje: '"pacienteId" debe ser entero.' });
        }

        const result = await pool.query(
            'SELECT public.fn_calcular_metas_glicemia($1) AS metas',
            [pacienteIdNum]
        );
        if (!result.rows || result.rows.length === 0 || result.rows[0].metas === null) {
            return res.status(500).json({ status: 'error', mensaje: 'Error al calcular las metas de glicemia.' });
        }

        res.status(200).json({ status: 'success', data: result.rows[0].metas });
    } catch (error) {
        responderErrorDb(res, error, 'GET /calcular_metas_glicemia');
    }
});

// 15. POST para SUGERIR diagnóstico ADA 2010 a partir de exámenes
router.post('/sugerir_diagnostico_diabetes', verificarToken, async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

    if (req.method === 'OPTIONS') {
        return res.status(200).end();
    }

    try {
        const glicemiaAyuno = parseOptionalInt(req.body.glicemiaAyuno);
        const glicemia2h = parseOptionalInt(req.body.glicemia2h);
        const glicemiaCasual = parseOptionalInt(req.body.glicemiaCasual);
        const hba1c = parseOptionalFloat(req.body.hba1c);
        const sintomasPresentes = parseOptionalBool(req.body.sintomasPresentes);

        if ([glicemiaAyuno, glicemia2h, glicemiaCasual, hba1c, sintomasPresentes].some(Number.isNaN)) {
            return res.status(400).json({ status: 'error', mensaje: 'Tipos de datos inválidos.' });
        }

        const result = await pool.query(
            `SELECT public.fn_sugerir_diagnostico_diabetes(
                $1::integer, $2::integer, $3::integer, $4::numeric, $5::boolean
            ) AS diagnostico_sugerido`,
            [glicemiaAyuno, glicemia2h, glicemiaCasual, hba1c, sintomasPresentes === true]
        );

        res.status(200).json({
            status: 'success',
            data: { diagnosticoSugerido: result.rows[0]?.diagnostico_sugerido || null }
        });
    } catch (error) {
        responderErrorDb(res, error, 'POST /sugerir_diagnostico_diabetes');
    }
});

// 13. GET para SUGERIR gramos de CHO de rescate por peso
router.get(
    '/sugerir_rescate_cho',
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
        if (Number.isNaN(pacienteIdNum)) {
            return res.status(400).json({ status: 'error', mensaje: '"pacienteId" debe ser entero.' });
        }

        const result = await pool.query(
            'SELECT public.fn_sugerir_rescate_cho($1) AS cho_rescate_g',
            [pacienteIdNum]
        );
        if (!result.rows || result.rows.length === 0 || result.rows[0].cho_rescate_g === null) {
            return res.status(500).json({ status: 'error', mensaje: 'Error al sugerir el rescate de CHO.' });
        }

        res.status(200).json({
            status: 'success',
            data: { tratarRescateChoG: result.rows[0].cho_rescate_g }
        });
    } catch (error) {
        responderErrorDb(res, error, 'GET /sugerir_rescate_cho');
    }
});

app.use(router);
module.exports = router;
