const express = require("express")
const app = express()
const router = express.Router()
const pool = require('../db/db')
const bodyParser = require('body-parser');
const { verificarToken } = require('../middlewares/auth');

app.use(express.json())
app.use(bodyParser.json());

/*
Endpoints
01. POST para GUARDAR/ACTUALIZAR un detalle de la dieta diaria
02. GET para OBTENER el resumen nutricional completo
03. GET para OBTENER el resumen nutricional completo por id de dieta
04. GET para OBTENER los detalles de la dieta y las notas del paciente, opcionalmente por fecha
05. DELETE para BORRAR todos los detalles de un tiempo de comida específico para un paciente
06. DELETE para BORRAR un alimento específico de un tiempo de comida para un paciente
07. GET para OBTENER todas las fechas de registros de dieta de un paciente
*/

// 01. POST para GUARDAR/ACTUALIZAR un detalle de la dieta diaria
router.post('/guardar_detalle_dieta', verificarToken, async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*'); 
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

    // Manejar solicitud OPTIONS para preflight CORS
    if (req.method === 'OPTIONS') {
        return res.status(200).end();
    }

    try {
        // 1. Obtener parámetros del body
        const {
            pacienteId,
            horaTiempoComida, // ej: "14:30:00" o "14:30"
            tiempoComidaId,
            numeroPorciones,
            alimentoId,
            notas 
        } = req.body;

        // 2. Validación de parámetros obligatorios
        if (pacienteId === undefined || horaTiempoComida === undefined || tiempoComidaId === undefined ||
            numeroPorciones === undefined || alimentoId === undefined) {
            return res.status(400).json({ status: 'error', mensaje: 'Faltan parámetros requeridos (pacienteId, horaTiempoComida, tiempoComidaId, numeroPorciones, alimentoId).' });
        }

        // Validación de tipos y formato
        const pacienteIdNum = parseInt(pacienteId, 10);
        const tiempoComidaIdNum = parseInt(tiempoComidaId, 10);
        const alimentoIdNum = parseInt(alimentoId, 10);
        const numeroPorcionesNum = parseFloat(numeroPorciones);

        // Validar formato de hora (HH:MM o HH:MM:SS)
        if (!/^\d{1,2}:\d{2}(:\d{2})?$/.test(horaTiempoComida)) { 
            return res.status(400).json({ status: 'error', mensaje: 'Formato de hora inválido (H:MM, HH:MM o HH:MM:SS).' });
        }

        if (isNaN(pacienteIdNum) || isNaN(tiempoComidaIdNum) || isNaN(alimentoIdNum) || isNaN(numeroPorcionesNum)) {
            return res.status(400).json({ status: 'error', mensaje: 'IDs y número de porciones deben ser numéricos.' });
        }

        if (numeroPorcionesNum <= 0) {
            return res.status(400).json({ status: 'error', mensaje: 'El número de porciones debe ser mayor que cero.' });
        }

        // 3. Llamar a la función de guardado de PostgreSQL
        const guardarSql = `
            SELECT public.fn_guardar_detalle_dieta(
                $1::INTEGER, $2::TIME, $3::INTEGER, $4::NUMERIC, $5::INTEGER, $6::TEXT
            ) AS resultado_json`;
        const guardarParams = [
            pacienteIdNum,
            horaTiempoComida,
            tiempoComidaIdNum,
            numeroPorcionesNum,
            alimentoIdNum,
            notas 
        ];
        const guardarResult = await pool.query(guardarSql, guardarParams);

        // 4. Procesar el resultado (JSON o error)
        if (!guardarResult.rows || guardarResult.rows.length === 0 || !guardarResult.rows[0].resultado_json) {
             return res.status(500).json({ status: 'error', mensaje: 'Error al ejecutar la función de guardado de detalle dieta: no se obtuvo resultado.' });
        }

        const resultadoJson = guardarResult.rows[0].resultado_json;

         if (resultadoJson.status && resultadoJson.status !== 'success') {
             return res.status(400).json(resultadoJson);
         }

        // 5. Devolver el resultado JSON de la función
        res.status(200).json(resultadoJson);

    } catch (error) {
        console.error("Error en POST /guardar_detalle_dieta:", error);
        const dbErrorMessage = error.message || 'Error desconocido durante la operación.';
        res.status(500).json({
            status: 'error',
            mensaje: 'Error interno del servidor al procesar la solicitud.',
            detalle_db: dbErrorMessage,
            codigo_error_db: error.code
        });
    }
});

// 02. GET para OBTENER el resumen nutricional completo
router.get('/obtener_resumen_nutricional', verificarToken, async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

    if (req.method === 'OPTIONS') {
        return res.status(200).end();
    }

    const { pacienteId } = req.query;
    if (!pacienteId) {
        return res.status(400).json({ status: 'error', mensaje: 'Falta parámetro requerido: pacienteId.' });
    }
    const pacienteIdNum = parseInt(pacienteId, 10);
    if (isNaN(pacienteIdNum)) {
        return res.status(400).json({ status: 'error', mensaje: 'El parámetro pacienteId debe ser un número entero.' });
    }

    try {
        const ultimaDietaQuery = `
            SELECT id_dieta_previa 
            FROM public.Dieta_Diaria 
            WHERE Paciente_id_paciente = $1 
            ORDER BY fecha DESC, id_dieta_previa DESC 
            LIMIT 1;
        `;
        const ultimaDietaResult = await pool.query(ultimaDietaQuery, [pacienteIdNum]);

        if (ultimaDietaResult.rows.length === 0) {
            return res.status(404).json({ 
                status: 'not_found', 
                mensaje: `No se encontraron registros de dieta para el paciente ID ${pacienteIdNum}. No se puede generar resumen actual.` 
            });
        }
        const idDietaMasReciente = ultimaDietaResult.rows[0].id_dieta_previa;

        const resumenSql = 'SELECT public.fn_obtener_resumen_nutricional_por_id_dieta($1, $2) AS resumen_data;';
        const resumenParams = [pacienteIdNum, idDietaMasReciente];
        const resumenResult = await pool.query(resumenSql, resumenParams);
        
        if (!resumenResult.rows || resumenResult.rows.length === 0 || !resumenResult.rows[0].resumen_data) {
             return res.status(404).json({ status: 'not_found', mensaje: `No se pudo generar el resumen para la dieta más reciente (ID ${idDietaMasReciente}) del paciente ${pacienteIdNum}. La función de base de datos no devolvió datos.` }); 
        }
        
        const resumenJson = resumenResult.rows[0].resumen_data;

        if (resumenJson.error) {
             return res.status(500).json({ status: 'error', mensaje: resumenJson.error });
        }
        if (resumenJson.mensaje) { 
              return res.status(404).json({ status: 'not_found', mensaje: resumenJson.mensaje });
        }

        res.status(200).json({ 
            status: 'success', 
            data: resumenJson 
        });

    } catch (error) {
        console.error("Error en GET /obtener_resumen_nutricional (actual):", error);
        res.status(500).json({ 
            status: 'error', 
            mensaje: 'Error interno del servidor al obtener el resumen nutricional actual.', 
            detalle_db: error.message 
        });
    }
});

// 03. GET para OBTENER el resumen nutricional completo por id de dieta
router.get('/obtener_resumen_nutricional_por_id_dieta', verificarToken, async (req, res) => { 
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS'); 
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

    if (req.method === 'OPTIONS') {
        return res.status(200).end();
    }

    try {
        const { pacienteId, idDieta } = req.query; 

        if (!pacienteId || !idDieta) {  
            return res.status(400).json({ status: 'error', mensaje: 'Se requieren ambos parámetros: pacienteId e idDieta.' });
        }
        const pacienteIdNum = parseInt(pacienteId, 10);
        const dietaIdNum = parseInt(idDieta, 10); 
        
        if (isNaN(pacienteIdNum)) {
            return res.status(400).json({ status: 'error', mensaje: 'El ID del paciente debe ser un número entero.' });
        }
        if (isNaN(dietaIdNum)) {
            return res.status(400).json({ status: 'error', mensaje: 'El ID de la dieta debe ser un número entero.' });
        }
       
        const resumenSql = 'SELECT public.fn_obtener_resumen_nutricional_por_id_dieta($1, $2) AS resumen_data;'; 
        const resumenParams = [pacienteIdNum, dietaIdNum]; 
        const resumenResult = await pool.query(resumenSql, resumenParams);

        if (!resumenResult.rows || resumenResult.rows.length === 0 || !resumenResult.rows[0].resumen_data) {
             return res.status(404).json({ status: 'not_found', mensaje: `No se pudo generar el resumen para la dieta ID ${dietaIdNum} del paciente ${pacienteIdNum}. La función de base de datos no devolvió datos.` }); 
        }
        
        const resumenJson = resumenResult.rows[0].resumen_data; 

        if (resumenJson.error) {
             return res.status(500).json({ status: 'error', mensaje: resumenJson.error });
        }
        if (resumenJson.mensaje) { 
              return res.status(404).json({ status: 'not_found', mensaje: resumenJson.mensaje });
        }

        res.status(200).json({
            status: 'success',
            data: resumenJson 
        });

    } catch (error) {
        console.error("Error en GET /obtener_resumen_nutricional_por_id_dieta:", error); 
        const dbErrorMessage = error.message || 'Error desconocido.';
        res.status(500).json({
            status: 'error',
            mensaje: 'Error interno del servidor al intentar obtener el resumen nutricional.', 
            detalle_db: dbErrorMessage 
        });
    }
});

// 04. GET para OBTENER los detalles de la dieta y las notas del paciente, opcionalmente por fecha
router.get('/detalles_dieta', verificarToken, async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

    if (req.method === 'OPTIONS') {
        return res.status(200).end();
    }

    try {
        const { pacienteId, fecha } = req.query; 

        if (!pacienteId) {
            return res.status(400).json({ status: 'error', mensaje: 'Falta parámetro requerido: "pacienteId".' });
        }
        const pacienteIdNum = parseInt(pacienteId, 10);
        if (isNaN(pacienteIdNum)) {
            return res.status(400).json({ status: 'error', mensaje: '"pacienteId" debe ser un número entero.' });
        }

        let detallesQuery;
        let notasQuery;
        const queryParams = [pacienteIdNum]; 

        if (fecha) {
            // ---- LÓGICA PARA CUANDO SE ESPECIFICA UNA FECHA (REGISTRO HISTÓRICO) ----
            queryParams.push(fecha); 

            detallesQuery = `
                SELECT
                    dd.id_detalle_dieta,
                    dd.numero_porciones_dieta,
                    TO_CHAR(dd.hora_tiempo_comida, 'HH24:MI') AS hora_tiempo_comida,
                    dd.id_tiempo_comida,
                    dd.Dieta_Diaria_id_dieta_previa,
                    dd.Alimento_id_alimento
                FROM
                    public.Detalle_Dieta dd
                JOIN
                    public.Dieta_Diaria dia ON dd.Dieta_Diaria_id_dieta_previa = dia.id_dieta_previa
                WHERE
                    dia.Paciente_id_paciente = $1 AND dia.fecha = $2 
                ORDER BY
                    dd.id_tiempo_comida, dd.hora_tiempo_comida;
            `;
            notasQuery = `
                SELECT
                    id_dieta_previa,
                    notas
                FROM
                    public.Dieta_Diaria
                WHERE
                    Paciente_id_paciente = $1 AND fecha = $2; 
            `;

        } else {
            // ---- LÓGICA PARA CUANDO NO SE ESPECIFICA FECHA (OBTENER EL MÁS RECIENTE) ----
            const ultimaDietaIdQuery = `
                SELECT id_dieta_previa 
                FROM public.Dieta_Diaria 
                WHERE Paciente_id_paciente = $1 
                ORDER BY fecha DESC, id_dieta_previa DESC 
                LIMIT 1;
            `;
            // Usar [pacienteIdNum] directamente para esta subconsulta
            const ultimaDietaIdResult = await pool.query(ultimaDietaIdQuery, [pacienteIdNum]);

            if (ultimaDietaIdResult.rows.length > 0) {
                const ultimoIdDietaPrevia = ultimaDietaIdResult.rows[0].id_dieta_previa;
                
                // Reconstruir queryParams para las siguientes consultas
                queryParams.length = 0; // Limpiar el array
                queryParams.push(pacienteIdNum, ultimoIdDietaPrevia); 

                queryParams.length = 0;
                queryParams.push(ultimoIdDietaPrevia); 

                detallesQuery = `
                    SELECT
                        dd.id_detalle_dieta,
                        dd.numero_porciones_dieta,
                        TO_CHAR(dd.hora_tiempo_comida, 'HH24:MI') AS hora_tiempo_comida,
                        dd.id_tiempo_comida,
                        dd.Dieta_Diaria_id_dieta_previa,
                        dd.Alimento_id_alimento
                    FROM
                        public.Detalle_Dieta dd
                    WHERE
                        dd.Dieta_Diaria_id_dieta_previa = $1 -- $1 es ultimoIdDietaPrevia
                    ORDER BY
                        dd.id_tiempo_comida, dd.hora_tiempo_comida;
                `;
                notasQuery = `
                    SELECT
                        id_dieta_previa,
                        notas
                    FROM
                        public.Dieta_Diaria
                    WHERE
                        id_dieta_previa = $1; -- $1 es ultimoIdDietaPrevia
                `;
            } else {
                // No hay ninguna Dieta_Diaria para este paciente
                return res.status(200).json({
                    status: 'success', 
                    mensaje: `No se encontró ningún registro de dieta para el paciente ID ${pacienteIdNum}.`,
                    data: {
                        id_dieta_previa: null,
                        notas: null,
                        detalles: []
                    }
                });
            }
        }

        // Ejecutar ambas consultas
        // queryParams está correctamente configurado para cada caso:
        // - Si 'fecha': [pacienteIdNum, fecha] (2 params)
        // - Si no 'fecha': [ultimoIdDietaPrevia] (1 param)
        const [detallesResult, notasResult] = await Promise.all([
            pool.query(detallesQuery, queryParams),
            pool.query(notasQuery, queryParams) 
        ]);

        const detalles = detallesResult.rows;
        let notasDieta = null;
        let idDietaPreviaDevuelta = null; 

        if (notasResult.rows.length > 0) {
            notasDieta = notasResult.rows[0].notas;
            idDietaPreviaDevuelta = notasResult.rows[0].id_dieta_previa;
        }


        if (!idDietaPreviaDevuelta && detalles.length > 0) {
            idDietaPreviaDevuelta = detalles[0].dieta_diaria_id_dieta_previa;
        }


        if (notasResult.rows.length === 0 && detalles.length === 0) {
            const mensajeNotFound = fecha 
                ? `No se encontraron registros de dieta para el paciente ID ${pacienteIdNum} en la fecha ${fecha}.`
                : `No se encontró ningún registro de dieta para el paciente ID ${pacienteIdNum}.`;
            return res.status(200).json({
                status: 'success',
                mensaje: mensajeNotFound,
                data: {
                    id_dieta_previa: null,
                    notas: null,
                    detalles: []
                }
            });
        }

        res.status(200).json({
            status: 'success',
            mensaje: `Datos de dieta para el paciente ID ${pacienteIdNum} ${fecha ? 'en la fecha ' + fecha : '(más reciente)'} recuperados exitosamente.`,
            data: {
                id_dieta_previa: idDietaPreviaDevuelta, // Este es el ID de la Dieta_Diaria
                notas: notasDieta,
                detalles: detalles
            }
        });

    } catch (error) {
        console.error("Error en GET /detalles_dieta:", error);
        res.status(500).json({
            status: 'error',
            mensaje: 'Error interno del servidor al obtener los datos de la dieta.',
            detalle_db: error.message,
            codigo_error_db: error.code
        });
    }
});

// 05. DELETE para BORRAR todos los detalles de un tiempo de comida específico para un paciente
router.delete('/borrar_detalle_tiempo_comida', verificarToken, async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

    // Manejar solicitud OPTIONS para preflight CORS
    if (req.method === 'OPTIONS') {
        return res.status(200).end();
    }

    const client = await pool.connect(); // Obtener un cliente del pool para manejar transacciones

    try {
        const { pacienteId, tiempoComidaId } = req.query; // Obtener de query params

        // 1. Validación de parámetros
        if (!pacienteId || !tiempoComidaId) {
            return res.status(400).json({
                status: 'error',
                mensaje: 'Faltan parámetros requeridos: "pacienteId" y "tiempoComidaId".'
            });
        }

        const pacienteIdNum = parseInt(pacienteId, 10);
        const tiempoComidaIdNum = parseInt(tiempoComidaId, 10);

        if (isNaN(pacienteIdNum) || isNaN(tiempoComidaIdNum)) {
            return res.status(400).json({
                status: 'error',
                mensaje: '"pacienteId" y "tiempoComidaId" deben ser números enteros.'
            });
        }

        await client.query('BEGIN'); // Iniciar transacción

        // 2. Obtener id_dieta_previa de último registro de Dieta_Diaria
        const dietaDiariaQuery = `
            SELECT id_dieta_previa
            FROM public.Dieta_Diaria
            WHERE Paciente_id_paciente = $1
            ORDER BY fecha DESC, id_dieta_previa DESC 
            LIMIT 1;
        `;
        const dietaDiariaResult = await client.query(dietaDiariaQuery, [pacienteIdNum]);

        if (dietaDiariaResult.rows.length === 0) {
            await client.query('ROLLBACK'); // Revertir transacción si no se encuentra la dieta diaria
            return res.status(404).json({
                status: 'error',
                mensaje: `No se encontró una dieta diaria registrada para el paciente ID ${pacienteIdNum}. No hay detalles para eliminar.`
            });
        }
        const idDietaPrevia = dietaDiariaResult.rows[0].id_dieta_previa;

        // 3. Borrar los registros en Detalle_Dieta
        const deleteQuery = `
            DELETE FROM public.Detalle_Dieta
            WHERE Dieta_Diaria_id_dieta_previa = $1
              AND id_tiempo_comida = $2;
        `;
        const deleteResult = await client.query(deleteQuery, [idDietaPrevia, tiempoComidaIdNum]);
        const numFilasEliminadas = deleteResult.rowCount;

        // 4. Recalcular los totales de Dieta_Diaria (y adecuación)
        // La función fn_guardar_dieta_diaria se encarga de esto
        const recalculateQuery = `SELECT public.fn_guardar_dieta_diaria($1);`;
        await client.query(recalculateQuery, [pacienteIdNum]);

        await client.query('COMMIT'); // Confirmar transacción

        // 5. Enviar respuesta
        if (numFilasEliminadas > 0) {
            res.status(200).json({
                status: 'success',
                mensaje: `Se eliminaron ${numFilasEliminadas} detalle(s) de dieta para el tiempo de comida ID ${tiempoComidaIdNum} del paciente ID ${pacienteIdNum}. Los totales de la dieta han sido recalculados.`,
                pacienteId: pacienteIdNum,
                tiempoComidaId: tiempoComidaIdNum,
                filasEliminadas: numFilasEliminadas
            });
        } else {
            res.status(200).json({ 
                status: 'success', 
                mensaje: `No se encontraron detalles de dieta para eliminar que coincidieran con el tiempo de comida ID ${tiempoComidaIdNum} para el paciente ID ${pacienteIdNum}. Los totales de la dieta se recalcularon igualmente.`,
                pacienteId: pacienteIdNum,
                tiempoComidaId: tiempoComidaIdNum,
                filasEliminadas: 0
            });
        }

    } catch (error) {
        await client.query('ROLLBACK'); // Revertir transacción en caso de error
        console.error("Error en DELETE /borrar_detalle_tiempo_comida:", error);
        res.status(500).json({
            status: 'error',
            mensaje: 'Error interno del servidor al eliminar los detalles de la dieta.',
            detalle_db: error.message,
            codigo_error_db: error.code
        });
    } finally {
        client.release(); // Liberar el cliente de vuelta al pool
    }
});

// 06. DELETE para BORRAR un alimento específico de un tiempo de comida para un paciente
router.delete('/borrar_alimento_detalle_dieta', verificarToken, async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

    if (req.method === 'OPTIONS') {
        return res.status(200).end();
    }

    const client = await pool.connect(); // Usar un cliente para la transacción

    try {
        const { pacienteId, alimentoId, tiempoComidaId } = req.query; // Parámetros de query

        // 1. Validación de parámetros
        if (!pacienteId || !alimentoId || !tiempoComidaId) {
            return res.status(400).json({
                status: 'error',
                mensaje: 'Faltan parámetros requeridos: "pacienteId", "alimentoId" y "tiempoComidaId".'
            });
        }

        const pacienteIdNum = parseInt(pacienteId, 10);
        const alimentoIdNum = parseInt(alimentoId, 10);
        const tiempoComidaIdNum = parseInt(tiempoComidaId, 10);

        if (isNaN(pacienteIdNum) || isNaN(alimentoIdNum) || isNaN(tiempoComidaIdNum)) {
            return res.status(400).json({
                status: 'error',
                mensaje: '"pacienteId", "alimentoId" y "tiempoComidaId" deben ser números enteros.'
            });
        }

        await client.query('BEGIN'); // Iniciar transacción

        // 2. Obtener id_dieta_previa de Dieta_Diaria
        const dietaDiariaQuery = `
            SELECT id_dieta_previa
            FROM public.Dieta_Diaria
            WHERE Paciente_id_paciente = $1
            ORDER BY fecha DESC, id_dieta_previa DESC 
            LIMIT 1;
        `;
        const dietaDiariaResult = await client.query(dietaDiariaQuery, [pacienteIdNum]);

        if (dietaDiariaResult.rows.length === 0) {
            await client.query('ROLLBACK');
            return res.status(404).json({
                status: 'error',
                mensaje: `No se encontró una dieta diaria registrada para el paciente ID ${pacienteIdNum}. No se puede eliminar el alimento.`
            });
        }
        const idDietaPrevia = dietaDiariaResult.rows[0].id_dieta_previa;

        // 3. Borrar el registro específico en Detalle_Dieta
        const deleteQuery = `
            DELETE FROM public.Detalle_Dieta
            WHERE Dieta_Diaria_id_dieta_previa = $1
              AND Alimento_id_alimento = $2
              AND id_tiempo_comida = $3;
        `;
        const deleteResult = await client.query(deleteQuery, [idDietaPrevia, alimentoIdNum, tiempoComidaIdNum]);
        const numFilasEliminadas = deleteResult.rowCount;

        // 4. Recalcular los totales de Dieta_Diaria (y adecuación)
        const recalculateQuery = `SELECT public.fn_guardar_dieta_diaria($1);`;
        await client.query(recalculateQuery, [pacienteIdNum]);

        await client.query('COMMIT'); // Confirmar transacción

        // 5. Enviar respuesta
        if (numFilasEliminadas > 0) {
            res.status(200).json({
                status: 'success',
                mensaje: `Se eliminó el alimento ID ${alimentoIdNum} del tiempo de comida ID ${tiempoComidaIdNum} para el paciente ID ${pacienteIdNum}. Los totales de la dieta han sido recalculados.`,
                pacienteId: pacienteIdNum,
                alimentoId: alimentoIdNum,
                tiempoComidaId: tiempoComidaIdNum,
                filasEliminadas: numFilasEliminadas
            });
        } else {
            // Esto puede suceder si el alimento ya no estaba, o la combinación no existía.
            res.status(200).json({
                status: 'success',
                mensaje: `No se encontró el alimento ID ${alimentoIdNum} en el tiempo de comida ID ${tiempoComidaIdNum} para el paciente ID ${pacienteIdNum} para eliminar. Los totales de la dieta se recalcularon igualmente.`,
                pacienteId: pacienteIdNum,
                alimentoId: alimentoIdNum,
                tiempoComidaId: tiempoComidaIdNum,
                filasEliminadas: 0
            });
        }

    } catch (error) {
        await client.query('ROLLBACK');
        console.error("Error en DELETE /borrar_alimento_detalle_dieta:", error);
        res.status(500).json({
            status: 'error',
            mensaje: 'Error interno del servidor al eliminar el alimento del detalle de la dieta.',
            detalle_db: error.message,
            codigo_error_db: error.code
        });
    } finally {
        client.release(); // Liberar el cliente
    }
});

// 07. GET para OBTENER todas las fechas de registros de dieta de un paciente
router.get('/registros_dieta_por_fecha/', verificarToken, async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

    try {
        const { pacienteId } = req.query; 

        if (pacienteId === undefined) {
            return res.status(400).json({
                status: 'error',
                mensaje: 'Falta el parámetro requerido "pacienteId" en la query string.'
            });
        }
        const pacienteIdNum = parseInt(pacienteId, 10);
        if (isNaN(pacienteIdNum)) {
            return res.status(400).json({
                status: 'error',
                mensaje: 'El "pacienteId" debe ser un número válido.'
            });
        }

        // 3. Llamar a la función PostgreSQL
        const queryText = 'SELECT * FROM public.fn_obtener_fechas_dieta_paciente($1)';
        const queryParams = [pacienteIdNum];
        const result = await pool.query(queryText, queryParams);

        // 4. Procesar el resultado
        if (!result.rows || result.rows.length === 0) {
            return res.status(200).json({ 
                status: 'success', 
                mensaje: 'El paciente no tiene registros de dieta registrados.',
                data: [],
                total: 0
            });
        }

        // 5. Devolver los datos
        res.status(200).json({
            status: 'success',
            mensaje: 'Fechas de registros de dieta obtenidos correctamente.',
            data: result.rows,
            total: result.rows.length > 0 ? result.rows[0].total_dietas : 0
        });

    } catch (error) {
        console.error("Error en GET /registros_dieta_por_fecha", error);
        const errorMessage = error.message || 'Error desconocido al obtener fechas de registros de dieta.';
        
        if (error.message.includes('no encontrado')) {
            res.status(404).json({ 
                status: 'not_found', 
                mensaje: error.message 
            });
        } else {
            res.status(500).json({
                status: 'error',
                mensaje: 'Error interno del servidor al obtener fechas de registros de dieta.',
                detalle: errorMessage
            });
        }
    }
});

app.use(router);
module.exports = router; 