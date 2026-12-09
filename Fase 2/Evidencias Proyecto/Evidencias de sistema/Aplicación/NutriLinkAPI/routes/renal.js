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
01. POST guardar perfil renal
02. GET  obtener perfil renal
03. POST guardar laboratorio renal
04. GET  obtener laboratorio renal
05. POST guardar evaluación nutricional renal
06. GET  obtener evaluación nutricional renal
07. POST guardar control de peso en diálisis
08. GET  obtener control de peso en diálisis
09. POST guardar baño peritoneal
10. GET  obtener baños peritoneales
11. GET  glucosa absorbida en diálisis peritoneal
12. POST guardar cálculos renales
13. GET  obtener cálculos renales
14. GET  clasificar alimentos renales desde public.alimento
*/

const MODALIDADES = ['predialisis', 'hemodialisis', 'peritoneodialisis', 'trasplante'];
const ESQUEMAS_PROTEINA = ['normal', 'baja', 'muy_baja_cetoacidos'];
const TIPOS_PESO = ['real', 'seco', 'ideal', 'estimado_sin_edema'];
const CLASIF_NUTRICIONAL = ['bien_nutrido', 'malnutricion_leve', 'malnutricion_grave', 'obesidad', 'obesidad_desnutricion_proteica'];
const METODOS_COMPOSICION = ['antropometria', 'bia', 'dexa', 'no_realizado'];
const ADHERENCIA = ['normal', 'exceso', 'bajo'];
const TIPOS_BANO = ['dpca', 'dpcc'];

function responderErrorDb(res, error, contexto) {
    console.error(`Error en ${contexto}:`, error);
    const dbErrorMessage = error.message || 'Error desconocido.';
    if (
        error.code === '23514' ||
        error.code === '22P02' ||
        dbErrorMessage.includes('obligatorio') ||
        dbErrorMessage.includes('Primero hay que') ||
        dbErrorMessage.includes('No hay peso') ||
        dbErrorMessage.includes('debe estar entre')
    ) {
        return res.status(400).json({ status: 'error', mensaje: 'Datos de entrada inválidos.', detalle_db: dbErrorMessage });
    }
    if (error.code === '23503' || dbErrorMessage.includes('no encontrado')) {
        return res.status(404).json({ status: 'error', mensaje: 'Paciente u otro recurso no encontrado.', detalle_db: dbErrorMessage });
    }
    return res.status(500).json({
        status: 'error',
        mensaje: 'Error interno del servidor.',
        detalle_db: dbErrorMessage
    });
}

function responderNoEncontrado(res, mensaje) {
    return res.status(404).json({ status: 'not_found', mensaje });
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
    return String(value).trim();
}

function parseFecha(value) {
    if (value === undefined || value === null || String(value).trim() === '') return null;
    const fecha = String(value).trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return NaN;
    return fecha;
}

function parseEnum(value, permitidos) {
    const texto = parseOptionalString(value);
    if (texto === null) return null;
    const normalizado = texto.toLowerCase();
    if (!permitidos.includes(normalizado)) return NaN;
    return normalizado;
}

function parsePacienteId(value) {
    const id = parseOptionalInt(value);
    if (id === null || Number.isNaN(id) || id <= 0) return NaN;
    return id;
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

function responderJsonUnico(res, data, contexto) {
    if (data === null || data.error) {
        return res.status(500).json({ status: 'error', mensaje: data?.error || `No se pudo obtener ${contexto}.` });
    }
    if (data.mensaje) {
        return responderNoEncontrado(res, data.mensaje);
    }
    return res.status(200).json({ status: 'success', data });
}

function responderJsonLista(res, data) {
    if (data === null || data.error) {
        return res.status(500).json({ status: 'error', mensaje: data?.error || 'No se pudo obtener la respuesta.' });
    }
    return res.status(200).json({ status: 'success', data: Array.isArray(data) ? data : [] });
}

const verificarPacienteQuery = verificarIdPropio('paciente', [['query', 'pacienteId']], { rolesLibres: ['nutricionista'] });

// 01. POST perfil
router.post('/guardar_perfil_renal', verificarToken, async (req, res) => {
    setCorsPost(res);
    if (req.method === 'OPTIONS') return res.status(200).end();

    try {
        const pacienteId = parsePacienteId(req.body.pacienteId);
        const fecha = parseFecha(req.body.fecha);
        const estadioKdigo = parseOptionalInt(req.body.estadioKdigo);
        const modalidad = parseEnum(req.body.modalidadTratamiento, MODALIDADES);
        const fechaInicioDialisis = parseFecha(req.body.fechaInicioDialisis);
        const sesionesHdSemana = parseOptionalInt(req.body.sesionesHdSemana);
        const pesoSecoKg = parseOptionalFloat(req.body.pesoSecoKg);
        const diuresisResidualMlDia = parseOptionalInt(req.body.diuresisResidualMlDia);
        const etiologia = parseOptionalString(req.body.etiologia);
        const accesoVascular = parseOptionalString(req.body.accesoVascular);
        const notas = parseOptionalString(req.body.notas);

        if (Number.isNaN(pacienteId) || fecha === null || Number.isNaN(fecha) || estadioKdigo === null || Number.isNaN(estadioKdigo) || modalidad === null || Number.isNaN(modalidad)) {
            return res.status(400).json({ status: 'error', mensaje: 'Faltan pacienteId, fecha, estadioKdigo y modalidadTratamiento válidos.' });
        }
        if (estadioKdigo < 1 || estadioKdigo > 5) {
            return res.status(400).json({ status: 'error', mensaje: 'El estadio KDIGO va de 1 a 5.' });
        }
        if ([fechaInicioDialisis, sesionesHdSemana, pesoSecoKg, diuresisResidualMlDia].some(Number.isNaN)) {
            return res.status(400).json({ status: 'error', mensaje: 'Tipos de datos inválidos.' });
        }

        await pool.query(
            `SELECT public.fn_guardar_perfil_renal(
                $1::integer, $2::date, $3::smallint, $4::varchar, $5::date, $6::smallint,
                $7::numeric, $8::integer, $9::varchar, $10::varchar, $11::text
            )`,
            [pacienteId, fecha, estadioKdigo, modalidad, fechaInicioDialisis, sesionesHdSemana, pesoSecoKg, diuresisResidualMlDia, etiologia, accesoVascular, notas]
        );

        const guardado = await pool.query(
            'SELECT * FROM public.perfil_renal WHERE paciente_id_paciente = $1 AND fecha = $2::date',
            [pacienteId, fecha]
        );
        res.status(200).json({
            status: 'success',
            mensaje: 'Perfil renal guardado.',
            data: guardado.rows[0]
        });
    } catch (error) {
        responderErrorDb(res, error, 'POST /guardar_perfil_renal');
    }
});

// 02. GET perfil
router.get('/obtener_perfil_renal', verificarToken, verificarPacienteQuery, async (req, res) => {
    setCorsGet(res);
    try {
        const pacienteId = parsePacienteId(req.query.pacienteId);
        const fecha = parseFecha(req.query.fecha);
        if (Number.isNaN(pacienteId)) {
            return res.status(400).json({ status: 'error', mensaje: '"pacienteId" debe ser entero.' });
        }
        if (Number.isNaN(fecha)) {
            return res.status(400).json({ status: 'error', mensaje: '"fecha" debe tener formato YYYY-MM-DD.' });
        }
        const result = await pool.query(
            'SELECT public.fn_obtener_perfil_renal($1::integer, $2::date) AS perfil',
            [pacienteId, fecha]
        );
        responderJsonUnico(res, result.rows[0]?.perfil, 'el perfil renal');
    } catch (error) {
        responderErrorDb(res, error, 'GET /obtener_perfil_renal');
    }
});

// 03. POST laboratorio
router.post('/guardar_laboratorio_renal', verificarToken, async (req, res) => {
    setCorsPost(res);
    if (req.method === 'OPTIONS') return res.status(200).end();

    try {
        const pacienteId = parsePacienteId(req.body.pacienteId);
        const fecha = parseFecha(req.body.fecha);
        const creatininaMgDl = parseOptionalFloat(req.body.creatininaMgDl);
        const egfrMlMin = parseOptionalFloat(req.body.egfrMlMin);
        const ureaMgDl = parseOptionalFloat(req.body.ureaMgDl);
        const albuminaGDl = parseOptionalFloat(req.body.albuminaGDl);
        const sodioMeqL = parseOptionalFloat(req.body.sodioMeqL);
        const potasioMeqL = parseOptionalFloat(req.body.potasioMeqL);
        const fosforoMgDl = parseOptionalFloat(req.body.fosforoMgDl);
        const calcioMgDl = parseOptionalFloat(req.body.calcioMgDl);
        const pthPgMl = parseOptionalInt(req.body.pthPgMl);
        const bicarbonatoMeqL = parseOptionalFloat(req.body.bicarbonatoMeqL);
        const hemoglobinaGDl = parseOptionalFloat(req.body.hemoglobinaGDl);
        const proteinuriaMgDia = parseOptionalInt(req.body.proteinuriaMgDia);
        const microalbuminuriaMg = parseOptionalInt(req.body.microalbuminuriaMg);
        const hba1cPct = parseOptionalFloat(req.body.hba1cPct);
        const ldlMgDl = parseOptionalInt(req.body.ldlMgDl);

        if (Number.isNaN(pacienteId) || fecha === null || Number.isNaN(fecha)) {
            return res.status(400).json({ status: 'error', mensaje: 'Faltan pacienteId y fecha válidos.' });
        }
        if ([creatininaMgDl, egfrMlMin, ureaMgDl, albuminaGDl, sodioMeqL, potasioMeqL, fosforoMgDl, calcioMgDl, pthPgMl, bicarbonatoMeqL, hemoglobinaGDl, proteinuriaMgDia, microalbuminuriaMg, hba1cPct, ldlMgDl].some(Number.isNaN)) {
            return res.status(400).json({ status: 'error', mensaje: 'Tipos de datos inválidos.' });
        }

        await pool.query(
            `SELECT public.fn_guardar_laboratorio_renal(
                $1::integer, $2::date, $3::numeric, $4::numeric, $5::numeric, $6::numeric,
                $7::numeric, $8::numeric, $9::numeric, $10::numeric, $11::integer, $12::numeric,
                $13::numeric, $14::integer, $15::integer, $16::numeric, $17::integer
            )`,
            [pacienteId, fecha, creatininaMgDl, egfrMlMin, ureaMgDl, albuminaGDl, sodioMeqL, potasioMeqL, fosforoMgDl, calcioMgDl, pthPgMl, bicarbonatoMeqL, hemoglobinaGDl, proteinuriaMgDia, microalbuminuriaMg, hba1cPct, ldlMgDl]
        );

        const guardado = await pool.query(
            'SELECT * FROM public.laboratorio_renal WHERE paciente_id_paciente = $1 AND fecha = $2::date',
            [pacienteId, fecha]
        );
        res.status(200).json({
            status: 'success',
            mensaje: 'Laboratorio renal guardado.',
            data: guardado.rows[0]
        });
    } catch (error) {
        responderErrorDb(res, error, 'POST /guardar_laboratorio_renal');
    }
});

// 04. GET laboratorio
router.get('/obtener_laboratorio_renal', verificarToken, verificarPacienteQuery, async (req, res) => {
    setCorsGet(res);
    try {
        const pacienteId = parsePacienteId(req.query.pacienteId);
        if (Number.isNaN(pacienteId)) {
            return res.status(400).json({ status: 'error', mensaje: '"pacienteId" debe ser entero.' });
        }
        const result = await pool.query(
            'SELECT public.fn_obtener_laboratorio_renal($1::integer) AS laboratorio',
            [pacienteId]
        );
        responderJsonLista(res, result.rows[0]?.laboratorio);
    } catch (error) {
        responderErrorDb(res, error, 'GET /obtener_laboratorio_renal');
    }
});

// 05. POST evaluación
router.post('/guardar_evaluacion_nutricional_renal', verificarToken, async (req, res) => {
    setCorsPost(res);
    if (req.method === 'OPTIONS') return res.status(200).end();

    try {
        const pacienteId = parsePacienteId(req.body.pacienteId);
        const fecha = parseFecha(req.body.fecha);
        const pesoUsadoKg = parseOptionalFloat(req.body.pesoUsadoKg);
        const tipoPesoUsado = parseEnum(req.body.tipoPesoUsado, TIPOS_PESO);
        const misPuntaje = parseOptionalInt(req.body.misPuntaje);
        const clasifNutricional = parseEnum(req.body.clasifNutricional, CLASIF_NUTRICIONAL);
        const metodoComposicion = parseEnum(req.body.metodoComposicion, METODOS_COMPOSICION);
        const observaciones = parseOptionalString(req.body.observaciones);

        if (Number.isNaN(pacienteId) || fecha === null || Number.isNaN(fecha)) {
            return res.status(400).json({ status: 'error', mensaje: 'Faltan pacienteId y fecha válidos.' });
        }
        if ([pesoUsadoKg, tipoPesoUsado, misPuntaje, clasifNutricional, metodoComposicion].some(Number.isNaN)) {
            return res.status(400).json({ status: 'error', mensaje: 'Tipos de datos inválidos.' });
        }

        await pool.query(
            `SELECT public.fn_guardar_evaluacion_nutricional_renal(
                $1::integer, $2::date, $3::numeric, $4::varchar, $5::smallint, $6::varchar, $7::varchar, $8::text
            )`,
            [pacienteId, fecha, pesoUsadoKg, tipoPesoUsado, misPuntaje, clasifNutricional, metodoComposicion, observaciones]
        );

        const guardado = await pool.query(
            `SELECT e.paciente_id_paciente, e.fecha, e.peso_usado_kg, e.tipo_peso_usado,
                    e.mis_puntaje, e.clasif_nutricional, e.metodo_composicion, e.observaciones,
                    CASE
                        WHEN COALESCE(e.peso_usado_kg, a.peso_kg) IS NOT NULL AND a.talla_cm IS NOT NULL AND a.talla_cm > 0
                        THEN ROUND(COALESCE(e.peso_usado_kg, a.peso_kg) / power(a.talla_cm / 100.0, 2), 1)
                        ELSE NULL
                    END AS imc
             FROM public.evaluacion_nutricional_renal e
             LEFT JOIN LATERAL (
                 SELECT an.peso_kg, an.talla_cm
                 FROM public.antropometria an
                 WHERE an.paciente_id_paciente = e.paciente_id_paciente AND an.fecha <= e.fecha
                 ORDER BY an.fecha DESC
                 LIMIT 1
             ) a ON true
             WHERE e.paciente_id_paciente = $1 AND e.fecha = $2::date`,
            [pacienteId, fecha]
        );
        res.status(200).json({
            status: 'success',
            mensaje: 'Evaluación nutricional renal guardada.',
            data: guardado.rows[0]
        });
    } catch (error) {
        responderErrorDb(res, error, 'POST /guardar_evaluacion_nutricional_renal');
    }
});

// 06. GET evaluación
router.get('/obtener_evaluacion_nutricional_renal', verificarToken, verificarPacienteQuery, async (req, res) => {
    setCorsGet(res);
    try {
        const pacienteId = parsePacienteId(req.query.pacienteId);
        if (Number.isNaN(pacienteId)) {
            return res.status(400).json({ status: 'error', mensaje: '"pacienteId" debe ser entero.' });
        }
        const result = await pool.query(
            'SELECT public.fn_obtener_evaluacion_nutricional_renal($1::integer) AS evaluaciones',
            [pacienteId]
        );
        responderJsonLista(res, result.rows[0]?.evaluaciones);
    } catch (error) {
        responderErrorDb(res, error, 'GET /obtener_evaluacion_nutricional_renal');
    }
});

// 07. POST peso de diálisis
router.post('/guardar_control_peso_dialisis', verificarToken, async (req, res) => {
    setCorsPost(res);
    if (req.method === 'OPTIONS') return res.status(200).end();

    try {
        const pacienteId = parsePacienteId(req.body.pacienteId);
        const fecha = parseFecha(req.body.fecha);
        const pesoPreHdKg = parseOptionalFloat(req.body.pesoPreHdKg);
        const pesoPostHdKg = parseOptionalFloat(req.body.pesoPostHdKg);
        const pesoSecoKg = parseOptionalFloat(req.body.pesoSecoKg);
        const ultrafiltracionMl = parseOptionalInt(req.body.ultrafiltracionMl);
        const adherenciaLiquidos = parseEnum(req.body.adherenciaLiquidos, ADHERENCIA);
        const observaciones = parseOptionalString(req.body.observaciones);

        if (Number.isNaN(pacienteId) || fecha === null || Number.isNaN(fecha)) {
            return res.status(400).json({ status: 'error', mensaje: 'Faltan pacienteId y fecha válidos.' });
        }
        if ([pesoPreHdKg, pesoPostHdKg, pesoSecoKg, ultrafiltracionMl, adherenciaLiquidos].some(Number.isNaN)) {
            return res.status(400).json({ status: 'error', mensaje: 'Tipos de datos inválidos.' });
        }

        await pool.query(
            `SELECT public.fn_guardar_control_peso_dialisis(
                $1::integer, $2::date, $3::numeric, $4::numeric, $5::numeric, $6::integer, $7::varchar, $8::text
            )`,
            [pacienteId, fecha, pesoPreHdKg, pesoPostHdKg, pesoSecoKg, ultrafiltracionMl, adherenciaLiquidos, observaciones]
        );

        const guardado = await pool.query(
            'SELECT * FROM public.control_peso_dialisis WHERE paciente_id_paciente = $1 AND fecha = $2::date',
            [pacienteId, fecha]
        );
        res.status(200).json({
            status: 'success',
            mensaje: 'Control de peso en diálisis guardado.',
            data: guardado.rows[0]
        });
    } catch (error) {
        responderErrorDb(res, error, 'POST /guardar_control_peso_dialisis');
    }
});

// 08. GET peso de diálisis
router.get('/obtener_control_peso_dialisis', verificarToken, verificarPacienteQuery, async (req, res) => {
    setCorsGet(res);
    try {
        const pacienteId = parsePacienteId(req.query.pacienteId);
        if (Number.isNaN(pacienteId)) {
            return res.status(400).json({ status: 'error', mensaje: '"pacienteId" debe ser entero.' });
        }
        const result = await pool.query(
            'SELECT public.fn_obtener_control_peso_dialisis($1::integer) AS controles',
            [pacienteId]
        );
        responderJsonLista(res, result.rows[0]?.controles);
    } catch (error) {
        responderErrorDb(res, error, 'GET /obtener_control_peso_dialisis');
    }
});

// 09. POST baño peritoneal
router.post('/guardar_bano_peritoneal', verificarToken, async (req, res) => {
    setCorsPost(res);
    if (req.method === 'OPTIONS') return res.status(200).end();

    try {
        const pacienteId = parsePacienteId(req.body.pacienteId);
        const fecha = parseFecha(req.body.fecha);
        const orden = parseOptionalInt(req.body.orden);
        const volumenMl = parseOptionalInt(req.body.volumenMl);
        const dextrosaPct = parseOptionalFloat(req.body.dextrosaPct);
        const glucosaBanoG = parseOptionalFloat(req.body.glucosaBanoG);
        const tipoBanoIngresado = parseEnum(req.body.tipoBano, TIPOS_BANO);

        if (Number.isNaN(pacienteId) || fecha === null || Number.isNaN(fecha) || orden === null || Number.isNaN(orden) || volumenMl === null || Number.isNaN(volumenMl) || dextrosaPct === null || Number.isNaN(dextrosaPct)) {
            return res.status(400).json({ status: 'error', mensaje: 'Faltan pacienteId, fecha, orden, volumenMl y dextrosaPct válidos.' });
        }
        if (Number.isNaN(glucosaBanoG) || Number.isNaN(tipoBanoIngresado)) {
            return res.status(400).json({ status: 'error', mensaje: 'Tipos de datos inválidos.' });
        }
        const tipoBano = tipoBanoIngresado === null ? 'dpca' : tipoBanoIngresado;

        await pool.query(
            `SELECT public.fn_guardar_bano_peritoneal(
                $1::integer, $2::date, $3::smallint, $4::integer, $5::numeric, $6::numeric, $7::varchar
            )`,
            [pacienteId, fecha, orden, volumenMl, dextrosaPct, glucosaBanoG, tipoBano]
        );

        const guardado = await pool.query(
            'SELECT * FROM public.bano_peritoneal WHERE paciente_id_paciente = $1 AND fecha = $2::date AND orden = $3',
            [pacienteId, fecha, orden]
        );
        res.status(200).json({
            status: 'success',
            mensaje: 'Baño peritoneal guardado.',
            data: guardado.rows[0]
        });
    } catch (error) {
        responderErrorDb(res, error, 'POST /guardar_bano_peritoneal');
    }
});

// 10. GET baños. Sin fecha devuelve el historial.
router.get('/obtener_banos_peritoneales', verificarToken, verificarPacienteQuery, async (req, res) => {
    setCorsGet(res);
    try {
        const pacienteId = parsePacienteId(req.query.pacienteId);
        const fecha = parseFecha(req.query.fecha);
        if (Number.isNaN(pacienteId) || Number.isNaN(fecha)) {
            return res.status(400).json({ status: 'error', mensaje: 'pacienteId o fecha inválidos.' });
        }
        const result = await pool.query(
            'SELECT public.fn_obtener_banos_peritoneales($1::integer, $2::date) AS banos',
            [pacienteId, fecha]
        );
        responderJsonLista(res, result.rows[0]?.banos);
    } catch (error) {
        responderErrorDb(res, error, 'GET /obtener_banos_peritoneales');
    }
});

// 11. GET glucosa absorbida
router.get('/glucosa_absorbida_pd', verificarToken, verificarPacienteQuery, async (req, res) => {
    setCorsGet(res);
    try {
        const pacienteId = parsePacienteId(req.query.pacienteId);
        const fecha = parseFecha(req.query.fecha);
        const factorAbsorcion = parseOptionalFloat(req.query.factorAbsorcion);
        if (Number.isNaN(pacienteId) || fecha === null || Number.isNaN(fecha)) {
            return res.status(400).json({ status: 'error', mensaje: 'Faltan pacienteId y fecha válidos.' });
        }
        if (Number.isNaN(factorAbsorcion)) {
            return res.status(400).json({ status: 'error', mensaje: 'factorAbsorcion inválido.' });
        }
        const result = await pool.query(
            'SELECT public.fn_glucosa_absorbida_pd($1::integer, $2::date, $3::numeric) AS glucosa_absorbida_g',
            [pacienteId, fecha, factorAbsorcion]
        );
        res.status(200).json({
            status: 'success',
            data: { glucosaAbsorbidaG: result.rows[0]?.glucosa_absorbida_g }
        });
    } catch (error) {
        responderErrorDb(res, error, 'GET /glucosa_absorbida_pd');
    }
});

// 12. POST cálculos
router.post('/guardar_calculos_renal', verificarToken, async (req, res) => {
    setCorsPost(res);
    if (req.method === 'OPTIONS') return res.status(200).end();

    try {
        const pacienteId = parsePacienteId(req.body.pacienteId);
        const fecha = parseFecha(req.body.fecha);
        const kcalKg = parseOptionalFloat(req.body.kcalKg);
        const protGKg = parseOptionalFloat(req.body.protGKg);
        const esquemaProteina = parseEnum(req.body.esquemaProteina, ESQUEMAS_PROTEINA);
        const factorFosforo = parseOptionalFloat(req.body.factorFosforo);
        const factorAbsorcion = parseOptionalFloat(req.body.factorAbsorcion);
        const pctLipidos = parseOptionalFloat(req.body.pctLipidos);
        const sodioMg = parseOptionalInt(req.body.sodioMg);
        const potasioMg = parseOptionalInt(req.body.potasioMg);
        const liquidosMl = parseOptionalInt(req.body.liquidosMl);
        const pctAvb = parseOptionalInt(req.body.pctAvb);

        if (Number.isNaN(pacienteId) || fecha === null || Number.isNaN(fecha)) {
            return res.status(400).json({ status: 'error', mensaje: 'Faltan pacienteId y fecha válidos.' });
        }
        if ([kcalKg, protGKg, esquemaProteina, factorFosforo, factorAbsorcion, pctLipidos, sodioMg, potasioMg, liquidosMl, pctAvb].some(Number.isNaN)) {
            return res.status(400).json({ status: 'error', mensaje: 'Tipos de datos inválidos.' });
        }
        if (factorFosforo !== null && (factorFosforo < 12 || factorFosforo > 16)) {
            return res.status(400).json({ status: 'error', mensaje: 'El factor de fósforo debe estar entre 12 y 16 mg por gramo de proteína.' });
        }

        await pool.query(
            `SELECT public.fn_guardar_calculos_renal(
                $1::integer, $2::date, $3::numeric, $4::numeric, $5::varchar, $6::numeric,
                $7::numeric, $8::numeric, $9::integer, $10::integer, $11::integer, $12::smallint
            )`,
            [pacienteId, fecha, kcalKg, protGKg, esquemaProteina, factorFosforo, factorAbsorcion, pctLipidos, sodioMg, potasioMg, liquidosMl, pctAvb]
        );

        const guardado = await pool.query(
            `SELECT c.paciente_id_paciente, c.fecha, c.peso_referencia_kg, c.kcal_kg, c.prot_g_kg,
                    c.pct_avb, c.fosforo_mg_dia, c.liquidos_ml_dia, c.cho_g_dia, c.cho_absorbido_pd_g,
                    c.esquema_proteina, c.alertas,
                    r.requerimiento_calorico AS kcal_dia,
                    r.requerimiento_proteinas AS prot_g_dia,
                    r.requerimiento_lipidos AS lip_g_dia,
                    r.requerimiento_sodio AS sodio_mg_dia,
                    r.requerimiento_potasio AS potasio_mg_dia
             FROM public.calculos_renal c
             LEFT JOIN public.requerimiento r
               ON r.id_paciente = c.paciente_id_paciente AND r.fecha = c.fecha
             WHERE c.paciente_id_paciente = $1 AND c.fecha = $2::date`,
            [pacienteId, fecha]
        );
        res.status(200).json({
            status: 'success',
            mensaje: 'Prescripción renal guardada.',
            data: guardado.rows[0]
        });
    } catch (error) {
        responderErrorDb(res, error, 'POST /guardar_calculos_renal');
    }
});

// 13. GET cálculos
router.get('/obtener_calculos_renal', verificarToken, verificarPacienteQuery, async (req, res) => {
    setCorsGet(res);
    try {
        const pacienteId = parsePacienteId(req.query.pacienteId);
        if (Number.isNaN(pacienteId)) {
            return res.status(400).json({ status: 'error', mensaje: '"pacienteId" debe ser entero.' });
        }
        const result = await pool.query(
            'SELECT public.fn_obtener_calculos_renal($1::integer) AS calculos',
            [pacienteId]
        );
        responderJsonUnico(res, result.rows[0]?.calculos, 'la prescripción renal');
    } catch (error) {
        responderErrorDb(res, error, 'GET /obtener_calculos_renal');
    }
});

// 14. GET clasificación de minerales a partir de public.alimento
router.get('/obtener_alimentos_renales', verificarToken, async (req, res) => {
    setCorsGet(res);
    try {
        const idAlimento = parseOptionalInt(req.query.idAlimento);
        const altoSodio = parseOptionalBool(req.query.altoSodio);
        const altoPotasio = parseOptionalBool(req.query.altoPotasio);
        const altoFosforo = parseOptionalBool(req.query.altoFosforo);
        if (idAlimento !== null && (Number.isNaN(idAlimento) || idAlimento <= 0)) {
            return res.status(400).json({ status: 'error', mensaje: 'idAlimento inválido.' });
        }
        if ([altoSodio, altoPotasio, altoFosforo].some(Number.isNaN)) {
            return res.status(400).json({ status: 'error', mensaje: 'Filtros inválidos.' });
        }
        const result = await pool.query(
            `SELECT *
             FROM public.fn_clasificar_alimento_renal($1::integer)
             WHERE ($2::boolean IS NULL OR alto_sodio = $2)
               AND ($3::boolean IS NULL OR alto_potasio = $3)
               AND ($4::boolean IS NULL OR alto_fosforo = $4)`,
            [idAlimento, altoSodio, altoPotasio, altoFosforo]
        );
        if (idAlimento !== null && result.rows.length === 0) {
            return responderNoEncontrado(res, 'No se encontró el alimento.');
        }
        res.status(200).json({
            status: 'success',
            data: idAlimento !== null ? result.rows[0] : result.rows
        });
    } catch (error) {
        responderErrorDb(res, error, 'GET /obtener_alimentos_renales');
    }
});

app.use(router);
module.exports = router;
