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
01. POST inicializar catálogos de pediatría
02. GET  catálogo kcal/kg por edad
03. GET  catálogo de macros
04. GET  catálogo de micronutrientes
05. GET  catálogo de suplementos
06. GET  catálogo de proteína segura FAO
07. GET  catálogo de ganancia gestacional
08. GET  catálogo de reconstitución de fórmulas
09. GET  catálogo PNAC
10. GET  calendario de vacunas
11. GET  calendario de controles
12. GET  incrementos mensuales OMS del primer año
13. POST guardar perfil pediátrico
14. GET  obtener perfil pediátrico
15. POST guardar maduración puberal
16. GET  obtener maduración puberal
17. POST aplicar antropometría pediátrica
18. GET  obtener antropometría pediátrica
19. POST guardar cálculos de pediatría
20. GET  obtener cálculos de pediatría
21. POST guardar prescripción de fórmula
22. GET  obtener prescripción de fórmula
*/

function responderErrorDb(res, error, contexto) {
    console.error(`Error en ${contexto}:`, error);
    const dbErrorMessage = error.message || 'Error desconocido.';
    if (error.code === '23503' || dbErrorMessage.includes('Paciente ID') || dbErrorMessage.includes('no encontrado')) {
        return res.status(404).json({ status: 'error', mensaje: 'Paciente u otro recurso no encontrado.', detalle_db: dbErrorMessage });
    }
    if (
        error.code === '23514' ||
        error.code === '22P02' ||
        dbErrorMessage.includes('obligatorio') ||
        dbErrorMessage.includes('inválid') ||
        dbErrorMessage.includes('No hay') ||
        dbErrorMessage.includes('Se requiere') ||
        dbErrorMessage.includes('A los 18') ||
        dbErrorMessage.includes('Butte') ||
        dbErrorMessage.includes('polinomio') ||
        dbErrorMessage.includes('Método') ||
        dbErrorMessage.includes('Primero hay que')
    ) {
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

function conDefault(valor, defecto) {
    if (Number.isNaN(valor)) return NaN;
    return valor === null ? defecto : valor;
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

function responderNoEncontrado(res, mensaje) {
    return res.status(404).json({ status: 'not_found', mensaje });
}

const verificarPacienteQuery = verificarIdPropio('paciente', [['query', 'pacienteId']], { rolesLibres: ['nutricionista'] });

const METODOS_ENERGIA = ['kcal_kg', 'butte', 'fao_polinomio', 'schofield'];
const TIPOS_PESO = ['real', 'ideal_edad', 'ideal_talla'];
const TIPOS_ALIMENTACION = ['lme', 'formula', 'mixta', 'familiar'];
const ACTIVIDADES = ['leve', 'moderada', 'vigorosa', 'intensa'];
const EN_INICIAL = ['bajo_peso', 'normal', 'sobrepeso', 'obesidad'];
const POSICIONES_TALLA = ['decubito', 'bipedo'];
const REFERENTES = ['oms_2006', 'oms_2007', 'cdc_nchs'];
const TIPOS_FORMULA = ['inicio', 'continuacion', 'lpf', 'purita_cereal', 'especial'];

async function listarCatalogo(res, sql, params) {
    const result = await pool.query(sql, params);
    return res.status(200).json({ status: 'success', data: result.rows });
}

// 01. POST inicializar catálogos
router.post('/inicializar_catalogos_pediatria', verificarToken, async (req, res) => {
    setCorsPost(res);
    if (req.method === 'OPTIONS') return res.status(200).end();

    if (req.usuario?.rol !== 'nutricionista') {
        return res.status(403).json({ status: 'error', mensaje: 'No autorizado para recargar los catálogos.' });
    }

    try {
        const result = await pool.query('SELECT public.fn_inicializar_catalogos_pediatria() AS filas');
        const filas = result.rows[0].filas;
        res.status(200).json({
            status: 'success',
            mensaje: filas > 0
                ? 'Catálogos de pediatría cargados.'
                : 'Los catálogos ya tenían datos y no se modificaron.',
            filas
        });
    } catch (error) {
        responderErrorDb(res, error, 'POST /inicializar_catalogos_pediatria');
    }
});

// 02. GET kcal/kg
router.get('/obtener_catalogo_kcal_edad', verificarToken, async (req, res) => {
    setCorsGet(res);
    try {
        const sexo = parseEnum(req.query.sexo, ['m', 'f']);
        const actividad = parseEnum(req.query.actividad, ACTIVIDADES);
        if (Number.isNaN(sexo) || Number.isNaN(actividad)) {
            return res.status(400).json({ status: 'error', mensaje: 'Sexo o actividad inválidos.' });
        }
        const actividadCatalogo = actividad === 'vigorosa' ? 'intensa' : actividad;
        await listarCatalogo(
            res,
            `SELECT sexo, edad_desde_meses, edad_hasta_meses, peso_mediana_kg, kcal_kg, actividad, ganancia_g_dia, deposito_kcal
             FROM public.catalogo_kcal_edad
             WHERE ($1::character IS NULL OR sexo = upper($1::character))
               AND ($2::varchar IS NULL OR actividad = $2)
             ORDER BY sexo, edad_desde_meses, actividad`,
            [sexo, actividadCatalogo]
        );
    } catch (error) {
        responderErrorDb(res, error, 'GET /obtener_catalogo_kcal_edad');
    }
});

// 03. GET macros
router.get('/obtener_catalogo_macro_pediatria', verificarToken, async (req, res) => {
    setCorsGet(res);
    try {
        await listarCatalogo(
            res,
            `SELECT codigo, descripcion, prot_porc, lip_porc, cho_porc, nota
             FROM public.catalogo_macro_pediatria
             ORDER BY id_macro`,
            []
        );
    } catch (error) {
        responderErrorDb(res, error, 'GET /obtener_catalogo_macro_pediatria');
    }
});

// 04. GET micronutrientes
router.get('/obtener_catalogo_micro_pediatria', verificarToken, async (req, res) => {
    setCorsGet(res);
    try {
        const tramo = parseEnum(req.query.tramo, ['0_6m', '7_12m', '1_3a', '4_8a', '9_13a', '14_18a', 'embarazo']);
        const sexo = parseEnum(req.query.sexo, ['m', 'f', 'a']);
        if (Number.isNaN(tramo) || Number.isNaN(sexo)) {
            return res.status(400).json({ status: 'error', mensaje: 'Tramo o sexo inválidos.' });
        }
        await listarCatalogo(
            res,
            `SELECT nutriente, tramo, sexo, valor, unidad
             FROM public.catalogo_micro_pediatria
             WHERE ($1::varchar IS NULL OR tramo = $1)
               AND ($2::character IS NULL OR sexo = upper($2::character) OR sexo = 'A')
             ORDER BY nutriente, tramo, sexo`,
            [tramo, sexo]
        );
    } catch (error) {
        responderErrorDb(res, error, 'GET /obtener_catalogo_micro_pediatria');
    }
});

// 05. GET suplementos
router.get('/obtener_catalogo_suplemento_etario', verificarToken, async (req, res) => {
    setCorsGet(res);
    try {
        await listarCatalogo(
            res,
            `SELECT codigo, orden, grupo, condicion, suplemento, dosis, ventana
             FROM public.catalogo_suplemento_etario
             ORDER BY orden`,
            []
        );
    } catch (error) {
        responderErrorDb(res, error, 'GET /obtener_catalogo_suplemento_etario');
    }
});

// 06. GET proteína segura
router.get('/obtener_catalogo_proteina_segura', verificarToken, async (req, res) => {
    setCorsGet(res);
    try {
        await listarCatalogo(
            res,
            `SELECT edad_desde_meses, edad_hasta_meses, sexo, g_kg
             FROM public.catalogo_proteina_segura
             ORDER BY edad_desde_meses, sexo`,
            []
        );
    } catch (error) {
        responderErrorDb(res, error, 'GET /obtener_catalogo_proteina_segura');
    }
});

// 07. GET ganancia gestacional
router.get('/obtener_catalogo_ganancia_gestacional', verificarToken, async (req, res) => {
    setCorsGet(res);
    try {
        await listarCatalogo(
            res,
            `SELECT en_inicial, kg_min, kg_max, g_semana_min, g_semana_max, multiple_kg_min, multiple_kg_max
             FROM public.catalogo_ganancia_gestacional
             ORDER BY CASE en_inicial
                WHEN 'bajo_peso' THEN 1
                WHEN 'normal' THEN 2
                WHEN 'sobrepeso' THEN 3
                ELSE 4 END`,
            []
        );
    } catch (error) {
        responderErrorDb(res, error, 'GET /obtener_catalogo_ganancia_gestacional');
    }
});

// 08. GET reconstitución
router.get('/obtener_catalogo_reconstitucion', verificarToken, async (req, res) => {
    setCorsGet(res);
    try {
        await listarCatalogo(
            res,
            `SELECT producto, g_medida, agua_ml, g_200ml, medidas_200ml, dilucion_porc
             FROM public.catalogo_reconstitucion_formula
             ORDER BY id_reconstitucion`,
            []
        );
    } catch (error) {
        responderErrorDb(res, error, 'GET /obtener_catalogo_reconstitucion');
    }
});

// 09. GET PNAC
router.get('/obtener_catalogo_pnac', verificarToken, async (req, res) => {
    setCorsGet(res);
    try {
        await listarCatalogo(
            res,
            `SELECT subprograma, producto, formato, desde_edad, hasta_edad, beneficiario
             FROM public.catalogo_pnac
             ORDER BY id_pnac`,
            []
        );
    } catch (error) {
        responderErrorDb(res, error, 'GET /obtener_catalogo_pnac');
    }
});

// 10. GET vacunas
router.get('/obtener_catalogo_vacuna', verificarToken, async (req, res) => {
    setCorsGet(res);
    try {
        await listarCatalogo(
            res,
            `SELECT orden, grupo, edad, vacuna, protege_contra
             FROM public.catalogo_vacuna
             ORDER BY orden`,
            []
        );
    } catch (error) {
        responderErrorDb(res, error, 'GET /obtener_catalogo_vacuna');
    }
});

// 11. GET controles
router.get('/obtener_catalogo_control_infantil', verificarToken, async (req, res) => {
    setCorsGet(res);
    try {
        await listarCatalogo(
            res,
            `SELECT orden, etapa, edad, profesional
             FROM public.catalogo_control_infantil
             ORDER BY orden`,
            []
        );
    } catch (error) {
        responderErrorDb(res, error, 'GET /obtener_catalogo_control_infantil');
    }
});

// 12. GET incrementos OMS
router.get('/obtener_incrementos_oms', verificarToken, async (req, res) => {
    setCorsGet(res);
    try {
        const sexo = parseEnum(req.query.sexo, ['m', 'f']);
        if (Number.isNaN(sexo)) {
            return res.status(400).json({ status: 'error', mensaje: 'Sexo inválido.' });
        }
        await listarCatalogo(
            res,
            `SELECT sexo, mes, peso_g, talla_cm
             FROM public.catalogo_incremento_oms
             WHERE ($1::character IS NULL OR sexo = upper($1::character))
             ORDER BY sexo, mes`,
            [sexo]
        );
    } catch (error) {
        responderErrorDb(res, error, 'GET /obtener_incrementos_oms');
    }
});

// 13. POST perfil
router.post('/guardar_perfil_pediatrico', verificarToken, async (req, res) => {
    setCorsPost(res);
    if (req.method === 'OPTIONS') return res.status(200).end();

    try {
        const pacienteId = parsePacienteId(req.body.pacienteId);
        const edadGestacionalSem = parseOptionalFloat(req.body.edadGestacionalSem);
        const prematuro = parseOptionalBool(req.body.prematuro);
        const pesoNacimientoG = parseOptionalInt(req.body.pesoNacimientoG);
        const tallaNacimientoCm = parseOptionalFloat(req.body.tallaNacimientoCm);
        const pcNacimientoCm = parseOptionalFloat(req.body.pcNacimientoCm);
        const tallaPadreCm = parseOptionalFloat(req.body.tallaPadreCm);
        const tallaMadreCm = parseOptionalFloat(req.body.tallaMadreCm);
        const recienNacido = parseOptionalBool(req.body.recienNacido);
        const tipoParto = Object.prototype.hasOwnProperty.call(req.body, 'tipoParto') && req.body.tipoParto !== null && req.body.tipoParto !== undefined
            ? String(req.body.tipoParto).trim()
            : null;
        const prematuroCalculado = edadGestacionalSem !== null && edadGestacionalSem < 37;

        if (Number.isNaN(pacienteId)) {
            return res.status(400).json({ status: 'error', mensaje: 'Falta pacienteId válido.' });
        }
        if ([edadGestacionalSem, prematuro, pesoNacimientoG, tallaNacimientoCm, pcNacimientoCm, tallaPadreCm, tallaMadreCm, recienNacido].some(Number.isNaN)) {
            return res.status(400).json({ status: 'error', mensaje: 'Tipos de datos inválidos.' });
        }

        await pool.query(
            `SELECT public.fn_guardar_perfil_pediatrico(
                $1::integer, $2::numeric, $3::boolean, $4::integer,
                $5::numeric, $6::numeric, $7::numeric, $8::numeric,
                $9::boolean, $10::varchar
            )`,
            [pacienteId, edadGestacionalSem, prematuroCalculado, pesoNacimientoG, tallaNacimientoCm, pcNacimientoCm, tallaPadreCm, tallaMadreCm, recienNacido, tipoParto]
        );

        const guardado = await pool.query(
            'SELECT * FROM public.perfil_pediatrico WHERE paciente_id_paciente = $1',
            [pacienteId]
        );
        res.status(200).json({
            status: 'success',
            mensaje: 'Perfil pediátrico guardado.',
            data: guardado.rows[0]
        });
    } catch (error) {
        responderErrorDb(res, error, 'POST /guardar_perfil_pediatrico');
    }
});

// 14. GET perfil
router.get('/obtener_perfil_pediatrico', verificarToken, verificarPacienteQuery, async (req, res) => {
    setCorsGet(res);
    try {
        const pacienteId = parsePacienteId(req.query.pacienteId);
        if (Number.isNaN(pacienteId)) {
            return res.status(400).json({ status: 'error', mensaje: '"pacienteId" debe ser entero.' });
        }
        const result = await pool.query(
            'SELECT * FROM public.perfil_pediatrico WHERE paciente_id_paciente = $1',
            [pacienteId]
        );
        if (!result.rows.length) {
            return responderNoEncontrado(res, 'No se encontró perfil pediátrico para este paciente.');
        }
        res.status(200).json({ status: 'success', data: result.rows[0] });
    } catch (error) {
        responderErrorDb(res, error, 'GET /obtener_perfil_pediatrico');
    }
});

// 15. POST maduración
router.post('/guardar_maduracion_puberal', verificarToken, async (req, res) => {
    setCorsPost(res);
    if (req.method === 'OPTIONS') return res.status(200).end();

    try {
        const pacienteId = parsePacienteId(req.body.pacienteId);
        const fecha = parseFecha(req.body.fecha);
        const estadioMama = parseOptionalInt(req.body.estadioMama);
        const estadioGenital = parseOptionalInt(req.body.estadioGenital);
        const estadioVello = parseOptionalInt(req.body.estadioVello);
        const gradoTanner = parseOptionalInt(req.body.gradoTanner);
        const menarquia = parseOptionalBool(req.body.menarquia);
        const fechaMenarquia = parseFecha(req.body.fechaMenarquia);

        if (Number.isNaN(pacienteId) || fecha === null || Number.isNaN(fecha)) {
            return res.status(400).json({ status: 'error', mensaje: 'Faltan pacienteId y fecha válidos.' });
        }
        if ([estadioMama, estadioGenital, estadioVello, gradoTanner, menarquia, fechaMenarquia].some(Number.isNaN)) {
            return res.status(400).json({ status: 'error', mensaje: 'Tipos de datos inválidos.' });
        }
        if ([estadioMama, estadioGenital, estadioVello, gradoTanner].some((estadio) => estadio !== null && (estadio < 1 || estadio > 5))) {
            return res.status(400).json({ status: 'error', mensaje: 'El grado de Tanner y los estadios van de 1 a 5.' });
        }

        await pool.query(
            `SELECT public.fn_guardar_maduracion_puberal(
                $1::integer, $2::date, $3::smallint, $4::smallint, $5::smallint, $6::boolean, $7::date, $8::smallint
            )`,
            [pacienteId, fecha, estadioMama, estadioGenital, estadioVello, menarquia, fechaMenarquia, gradoTanner]
        );

        const guardado = await pool.query(
            'SELECT * FROM public.maduracion_puberal WHERE paciente_id_paciente = $1 AND fecha = $2::date',
            [pacienteId, fecha]
        );
        res.status(200).json({
            status: 'success',
            mensaje: 'Maduración puberal guardada.',
            data: guardado.rows[0]
        });
    } catch (error) {
        responderErrorDb(res, error, 'POST /guardar_maduracion_puberal');
    }
});

// 16. GET maduración. Sin fecha devuelve el historial.
router.get('/obtener_maduracion_puberal', verificarToken, verificarPacienteQuery, async (req, res) => {
    setCorsGet(res);
    try {
        const pacienteId = parsePacienteId(req.query.pacienteId);
        const fecha = parseFecha(req.query.fecha);
        if (Number.isNaN(pacienteId) || Number.isNaN(fecha)) {
            return res.status(400).json({ status: 'error', mensaje: 'pacienteId o fecha inválidos.' });
        }
        const result = await pool.query(
            `SELECT * FROM public.maduracion_puberal
             WHERE paciente_id_paciente = $1
               AND ($2::date IS NULL OR fecha = $2::date)
             ORDER BY fecha DESC`,
            [pacienteId, fecha]
        );
        if (fecha && !result.rows.length) {
            return responderNoEncontrado(res, 'No hay maduración puberal en esa fecha.');
        }
        res.status(200).json({
            status: 'success',
            data: fecha ? result.rows[0] : result.rows
        });
    } catch (error) {
        responderErrorDb(res, error, 'GET /obtener_maduracion_puberal');
    }
});

const SQL_ANTROPOMETRIA = `
    SELECT
        a.paciente_id_paciente, a.fecha, a.peso_kg, a.talla_cm, a.circunferencia_cintura_cm,
        a.perimetro_cefalico_cm, a.posicion_talla, ca.imc, ca.indice_cintura_talla, ca.edad_meses_usada, ca.referente,
        ca.z_peso_edad, ca.z_talla_edad, ca.z_peso_talla, ca.z_imc_edad, ca.z_pc_edad,
        ca.clasif_talla, ca.clasif_peso, ca.clasif_peso_edad, ca.clasif_peso_talla, ca.clasif_pc, ca.dni,
        ca.clasif_cintura, ca.clasif_cintura_talla,
        ca.talla_diana_cm, ca.delta_talla_6m_cm, ca.delta_talla_12m_cm, ca.delta_peso_6m_g,
        ca.canal_talla, ca.alarma_estatural
    FROM public.antropometria a
    LEFT JOIN public.calculo_antropometria ca
      ON ca.antropometria_id_paciente = a.paciente_id_paciente
     AND ca.antropometria_fecha = a.fecha
    WHERE a.paciente_id_paciente = $1
      AND ($2::date IS NULL OR a.fecha = $2::date)
    ORDER BY a.fecha DESC
    LIMIT 1`;

// 17. POST antropometría pediátrica. La fila base de antropometría de esa fecha ya tiene que existir.
router.post('/aplicar_antropometria_pediatria', verificarToken, async (req, res) => {
    setCorsPost(res);
    if (req.method === 'OPTIONS') return res.status(200).end();

    try {
        const pacienteId = parsePacienteId(req.body.pacienteId);
        const fecha = parseFecha(req.body.fecha);
        const perimetroCefalicoCm = parseOptionalFloat(req.body.perimetroCefalicoCm);
        const posicionTalla = parseEnum(req.body.posicionTalla, POSICIONES_TALLA);
        const referente = parseEnum(req.body.referente, REFERENTES);

        if (Number.isNaN(pacienteId) || fecha === null || Number.isNaN(fecha)) {
            return res.status(400).json({ status: 'error', mensaje: 'Faltan pacienteId y fecha válidos.' });
        }
        if ([perimetroCefalicoCm, posicionTalla, referente].some(Number.isNaN)) {
            return res.status(400).json({ status: 'error', mensaje: 'Perímetro, posición de talla o referente inválidos.' });
        }

        await pool.query(
            `SELECT public.fn_aplicar_antropometria_pediatria(
                $1::integer, $2::date, $3::numeric, $4::varchar, $5::varchar
            )`,
            [pacienteId, fecha, perimetroCefalicoCm, posicionTalla, referente]
        );

        const guardado = await pool.query(SQL_ANTROPOMETRIA, [pacienteId, fecha]);
        res.status(200).json({
            status: 'success',
            mensaje: 'Antropometría pediátrica calculada.',
            data: guardado.rows[0]
        });
    } catch (error) {
        responderErrorDb(res, error, 'POST /aplicar_antropometria_pediatria');
    }
});

// 18. GET antropometría pediátrica
router.get('/obtener_antropometria_pediatria', verificarToken, verificarPacienteQuery, async (req, res) => {
    setCorsGet(res);
    try {
        const pacienteId = parsePacienteId(req.query.pacienteId);
        const fecha = parseFecha(req.query.fecha);
        if (Number.isNaN(pacienteId) || Number.isNaN(fecha)) {
            return res.status(400).json({ status: 'error', mensaje: 'pacienteId o fecha inválidos.' });
        }
        const result = await pool.query(SQL_ANTROPOMETRIA, [pacienteId, fecha]);
        if (!result.rows.length) {
            return responderNoEncontrado(res, 'No hay antropometría pediátrica para este paciente.');
        }
        res.status(200).json({ status: 'success', data: result.rows[0] });
    } catch (error) {
        responderErrorDb(res, error, 'GET /obtener_antropometria_pediatria');
    }
});

// 19. POST cálculos. Default kcal/kg, peso real, actividad moderada.
router.post('/guardar_calculos_pediatria', verificarToken, async (req, res) => {
    setCorsPost(res);
    if (req.method === 'OPTIONS') return res.status(200).end();

    try {
        const pacienteId = parsePacienteId(req.body.pacienteId);
        const fecha = parseFecha(req.body.fecha);
        const metodoEnergia = conDefault(parseEnum(req.body.metodoEnergia, METODOS_ENERGIA), 'kcal_kg');
        const tipoPeso = conDefault(parseEnum(req.body.tipoPeso, TIPOS_PESO), 'real');
        const tipoAlimentacion = parseEnum(req.body.tipoAlimentacion, TIPOS_ALIMENTACION);
        const actividad = conDefault(parseEnum(req.body.actividad, ACTIVIDADES), 'moderada');
        const gananciaGDia = parseOptionalFloat(req.body.gananciaGDia);
        const gananciaGestacionalKg = parseOptionalFloat(req.body.gananciaGestacionalKg);
        const enInicial = parseEnum(req.body.enInicial, EN_INICIAL);
        const kcalKg = parseOptionalFloat(req.body.kcalKg);

        if (Number.isNaN(pacienteId) || fecha === null || Number.isNaN(fecha)) {
            return res.status(400).json({ status: 'error', mensaje: 'Faltan pacienteId y fecha válidos.' });
        }
        if ([metodoEnergia, tipoPeso, tipoAlimentacion, actividad, gananciaGDia, gananciaGestacionalKg, enInicial, kcalKg].some(Number.isNaN)) {
            return res.status(400).json({ status: 'error', mensaje: 'Método, peso, alimentación, actividad o estado nutricional inválidos.' });
        }

        const calculo = await pool.query(
            `SELECT public.fn_guardar_calculos_pediatria(
                $1::integer, $2::date, $3::varchar, $4::varchar, $5::varchar, $6::varchar,
                $7::smallint, $8::numeric, $9::numeric, $10::varchar, $11::boolean, $12::numeric
            ) AS requerimiento_kcal`,
            [
                pacienteId, fecha, metodoEnergia, tipoPeso, tipoAlimentacion, actividad,
                null, gananciaGDia, gananciaGestacionalKg, enInicial,
                false,
                kcalKg
            ]
        );

        const guardado = await pool.query(
            'SELECT * FROM public.calculos_pediatria WHERE paciente_id_paciente = $1 AND fecha = $2::date',
            [pacienteId, fecha]
        );
        res.status(200).json({
            status: 'success',
            mensaje: 'Requerimiento pediátrico guardado.',
            requerimientoKcal: calculo.rows[0].requerimiento_kcal,
            data: guardado.rows[0]
        });
    } catch (error) {
        responderErrorDb(res, error, 'POST /guardar_calculos_pediatria');
    }
});

// 20. GET cálculos. Sin fecha devuelve el más reciente.
router.get('/obtener_calculos_pediatria', verificarToken, verificarPacienteQuery, async (req, res) => {
    setCorsGet(res);
    try {
        const pacienteId = parsePacienteId(req.query.pacienteId);
        const fecha = parseFecha(req.query.fecha);
        if (Number.isNaN(pacienteId) || Number.isNaN(fecha)) {
            return res.status(400).json({ status: 'error', mensaje: 'pacienteId o fecha inválidos.' });
        }
        const result = await pool.query(
            `SELECT * FROM public.calculos_pediatria
             WHERE paciente_id_paciente = $1
               AND ($2::date IS NULL OR fecha = $2::date)
             ORDER BY fecha DESC
             LIMIT 1`,
            [pacienteId, fecha]
        );
        if (!result.rows.length) {
            return responderNoEncontrado(res, 'No hay cálculos de pediatría para este paciente.');
        }
        res.status(200).json({ status: 'success', data: result.rows[0] });
    } catch (error) {
        responderErrorDb(res, error, 'GET /obtener_calculos_pediatria');
    }
});

// 21. POST fórmula. El volumen sale del requerimiento de esa fecha.
router.post('/guardar_prescripcion_formula', verificarToken, async (req, res) => {
    setCorsPost(res);
    if (req.method === 'OPTIONS') return res.status(200).end();

    try {
        const pacienteId = parsePacienteId(req.body.pacienteId);
        const fecha = parseFecha(req.body.fecha);
        const tipoFormula = parseEnum(req.body.tipoFormula, TIPOS_FORMULA);
        const kcal100ml = parseOptionalFloat(req.body.kcal100ml);
        const tomasDia = parseOptionalInt(req.body.tomasDia);
        const preparacion = parseOptionalString(req.body.preparacion);
        const indicacionMedica = parseOptionalBool(req.body.indicacionMedica);

        if (Number.isNaN(pacienteId) || fecha === null || Number.isNaN(fecha) || tipoFormula === null || Number.isNaN(tipoFormula) || kcal100ml === null || Number.isNaN(kcal100ml)) {
            return res.status(400).json({ status: 'error', mensaje: 'Faltan pacienteId, fecha, tipoFormula y kcal100ml válidos.' });
        }
        if (Number.isNaN(tomasDia) || Number.isNaN(indicacionMedica) || kcal100ml <= 0) {
            return res.status(400).json({ status: 'error', mensaje: 'Tomas, indicación médica o kcal/100 ml inválidos.' });
        }

        const volumen = await pool.query(
            `SELECT public.fn_guardar_prescripcion_formula(
                $1::integer, $2::date, $3::varchar, $4::numeric, $5::smallint, $6::text, $7::boolean
            ) AS volumen_dia_ml`,
            [pacienteId, fecha, tipoFormula, kcal100ml, tomasDia, preparacion, indicacionMedica === null ? false : indicacionMedica]
        );

        const guardado = await pool.query(
            'SELECT * FROM public.prescripcion_formula WHERE paciente_id_paciente = $1 AND fecha = $2::date',
            [pacienteId, fecha]
        );
        res.status(200).json({
            status: 'success',
            mensaje: 'Prescripción de fórmula guardada.',
            volumenDiaMl: volumen.rows[0].volumen_dia_ml,
            data: guardado.rows[0]
        });
    } catch (error) {
        responderErrorDb(res, error, 'POST /guardar_prescripcion_formula');
    }
});

// 22. GET fórmula
router.get('/obtener_prescripcion_formula', verificarToken, verificarPacienteQuery, async (req, res) => {
    setCorsGet(res);
    try {
        const pacienteId = parsePacienteId(req.query.pacienteId);
        const fecha = parseFecha(req.query.fecha);
        if (Number.isNaN(pacienteId) || Number.isNaN(fecha)) {
            return res.status(400).json({ status: 'error', mensaje: 'pacienteId o fecha inválidos.' });
        }
        const result = await pool.query(
            `SELECT * FROM public.prescripcion_formula
             WHERE paciente_id_paciente = $1
               AND ($2::date IS NULL OR fecha = $2::date)
             ORDER BY fecha DESC
             LIMIT 1`,
            [pacienteId, fecha]
        );
        if (!result.rows.length) {
            return responderNoEncontrado(res, 'No hay prescripción de fórmula para este paciente.');
        }
        res.status(200).json({ status: 'success', data: result.rows[0] });
    } catch (error) {
        responderErrorDb(res, error, 'GET /obtener_prescripcion_formula');
    }
});

app.use(router);
module.exports = router;
