const express = require("express")
const app = express()
const router = express.Router()
const pool = require('../db/db')

const bodyParser = require('body-parser');

const {verificarToken, verificarIdPropio} = require('../middlewares/auth.js');

app.use(express.json())
app.use(bodyParser.json());

/*
Endpoints
01. POST para CALCULAR y GUARDAR/ACTUALIZAR la adecuación de la última minuta
02. POST para GUARDAR/ACTUALIZAR un Detalle de Minuta (usa fecha actual)
03. GET para OBTENER la Minuta con Opciones en formato JSON
04. GET para OBTENER los últimos porcentajes de adecuación de minuta guardados
05. POST para GUARDAR/ACTUALIZAR un Alimento Rechazado
06. GET para OBTENER los alimentos rechazados de un paciente
07. GET para OBTENER los Detalles de la ÚLTIMA Minuta de un paciente
08. DELETE para ELIMINAR Detalles de la ÚLTIMA Minuta para un paciente y tiempo de comida
09. GET para OBTENER todas las fechas de minutas de un paciente
10. GET para OBTENER detalle de minuta específica por ID
11. GET para OBTENER la cantidad total de minutas asociadas a un nutricionista
12. GET para OBTENER la cantidad de minutas por mes para un nutricionista
*/

// 01. POST para CALCULAR y GUARDAR/ACTUALIZAR la adecuación de la última minuta
router.post('/guardar_adecuacion_minuta', verificarToken, async (req, res) => { 
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS'); 
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

    try {
        // 1. Obtener pacienteId del body
        const { pacienteId } = req.body; 

        // 2. Validación
        if (pacienteId === undefined) {  
            return res.status(400).json({ status: 'error', mensaje: 'Falta parámetro requerido: "pacienteId".' });
        }
        const pacienteIdNum = parseInt(pacienteId, 10);
        if (isNaN(pacienteIdNum)) { 
             return res.status(400).json({ status: 'error', mensaje: '"pacienteId" debe ser entero.' });
        }
       
        // 3. Llamar a la función de cálculo y guardado
        const calcularSql = 'SELECT public.fn_guardar_adecuacion_minuta($1) AS id_adecuacion_guardada'; 
        const calcularParams = [pacienteIdNum]; 
        const calcularResult = await pool.query(calcularSql, calcularParams);

        // 4. Procesar el resultado (ID de Calculo_Adecuacion_Minuta)
        if (!calcularResult.rows || calcularResult.rows.length === 0 || calcularResult.rows[0].id_adecuacion_guardada === null) {
             return res.status(500).json({ status: 'error', mensaje: 'Error al ejecutar la función de adecuación de minuta.' }); 
        }
        
        const idAdecuacionGuardada = calcularResult.rows[0].id_adecuacion_guardada; 

        // 5. Devolver el ID del registro afectado
        res.status(200).json({ 
            status: 'success',
            mensaje: 'Cálculo de adecuación de minuta guardado/actualizado correctamente.',
            idAdecuacionMinuta: idAdecuacionGuardada 
        });

    } catch (error) {
        console.error("Error en POST /guardar_adecuacion_minuta:", error); 
        const dbErrorMessage = error.message || 'Error desconocido.';
        // Capturar excepciones específicas
         if (dbErrorMessage.includes('No se encontró')) {
             res.status(404).json({ status: 'not_found', mensaje: 'No se encontraron datos necesarios (minuta o requerimientos).', detalle_db: dbErrorMessage });
         } else {
             res.status(500).json({
                status: 'error',
                mensaje: 'Error interno del servidor al intentar calcular/guardar la adecuación de minuta.', 
                detalle_db: dbErrorMessage 
            });
        }
    }
});

// 02. POST para GUARDAR/ACTUALIZAR un Detalle de Minuta (usa fecha actual)
router.post('/guardar_detalle_minuta', verificarToken, async (req, res) => { 
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS'); 
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

    try {
        // 1. Obtener parámetros del body (SIN fecha, CON hora)
        const { 
            pacienteId, 
            numeroPorcionesGrupo, 
            grupoAlimenticioId, 
            tiempoComidaId,
            horaTiempoComida // Necesario para el detalle
        } = req.body;

        // 2. Validación de parámetros
        if (pacienteId === undefined || 
            grupoAlimenticioId === undefined || tiempoComidaId === undefined ||
            horaTiempoComida === undefined) { // Validar hora
            return res.status(400).json({ status: 'error', mensaje: 'Faltan parámetros requeridos.' });
        }
        
        // Validar tipos
        const pacienteIdNum = parseInt(pacienteId, 10);
        const grupoIdNum = parseInt(grupoAlimenticioId, 10);
        const tiempoIdNum = parseInt(tiempoComidaId, 10);
        const porcionesNum = parseFloat(numeroPorcionesGrupo);
        // Validar formato de hora (HH:MM o HH:MM:SS)
        if (!/^\d{1,2}:\d{2}(:\d{2})?$/.test(horaTiempoComida)) { 
            return res.status(400).json({ status: 'error', mensaje: 'Formato de hora inválido (H:MM, HH:MM o HH:MM:SS).' });
        }
        
        if (isNaN(pacienteIdNum) || isNaN(grupoIdNum) || isNaN(tiempoIdNum) || isNaN(porcionesNum) || porcionesNum < 0) {
             return res.status(400).json({ status: 'error', mensaje: 'IDs deben ser enteros, porciones numéricas positivas.' });
        }
       
        // 3. Llamar a la función de guardado (ahora 5 parámetros de nuevo)
        const guardarSql = `
            SELECT public.fn_guardar_detalle_minuta(
                $1, $2, $3, $4, $5 
            ) AS id_detalle_guardado`; 
        const guardarParams = [
            pacienteIdNum, porcionesNum, grupoIdNum, tiempoIdNum, horaTiempoComida // Pasar los 5 parámetros
        ]; 
        const guardarResult = await pool.query(guardarSql, guardarParams);

        // 4. Procesar el resultado (ID de Detalle_Minuta)
        if (!guardarResult.rows || guardarResult.rows.length === 0 || guardarResult.rows[0].id_detalle_guardado === null) {
             return res.status(500).json({ status: 'error', mensaje: 'Error al ejecutar la función de guardado de detalle minuta.' }); 
        }
        
        const idDetalleGuardado = guardarResult.rows[0].id_detalle_guardado; 

        // 5. Devolver el ID del registro Detalle_Minuta afectado
        res.status(200).json({ 
            status: 'success',
            mensaje: 'Detalle de minuta guardado/actualizado correctamente para la fecha actual.',
            idDetalleMinuta: idDetalleGuardado 
        });

    } catch (error) {
        console.error("Error en POST /guardar_detalle_minuta:", error); 
        const dbErrorMessage = error.message || 'Error desconocido.';
        res.status(500).json({ status: 'error', mensaje: 'Error interno...', detalle_db: dbErrorMessage });
    }
});

// 03. GET para OBTENER la Minuta con Opciones en formato JSON
// El paciente solo puede consultar su propia minuta; el nutricionista, la de cualquiera
router.get('/obtener_minuta', verificarToken, verificarIdPropio('paciente', [['query', 'pacienteId']], { rolesLibres: ['nutricionista'] }), async (req, res) => { // Nueva ruta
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
       
        // 1. Llamar a la función que devuelve el JSON de la minuta con opciones
        const minutaSql = 'SELECT public.fn_obtener_minuta($1) AS minuta_data'; 
        const minutaParams = [pacienteIdNum]; 
        const minutaResult = await pool.query(minutaSql, minutaParams);

        // 2. Procesar el resultado (JSON o NULL/error)
        if (!minutaResult.rows || minutaResult.rows.length === 0) {
             return res.status(500).json({ status: 'error', mensaje: 'Error al obtener respuesta de la función de minuta.' }); 
        }
        
        const minutaJson = minutaResult.rows[0].minuta_data; 

        // Si la función devolvió NULL o un JSON con 'error' o 'mensaje'
        if (minutaJson === null || minutaJson.error) {
             const errorMessage = minutaJson?.error || 'No se pudo obtener la minuta.';
             const statusCode = (minutaJson?.mensaje && minutaJson.mensaje.includes('No se encontró minuta')) ? 404 : 500; 
             return res.status(statusCode).json({ status: 'error', mensaje: errorMessage });
         }
         if (minutaJson.mensaje) { // Caso "No encontrado" específico
              return res.status(404).json({ status: 'not_found', mensaje: minutaJson.mensaje });
         }

        // 3. Devolver el objeto JSON con la minuta
        res.status(200).json({
            status: 'success',
            data: minutaJson // Devolver el objeto JSON directamente
        });

    } catch (error) {
        console.error("Error en GET /obtener_minuta:", error); 
        const dbErrorMessage = error.message || 'Error desconocido.';
        res.status(500).json({
            status: 'error',
            mensaje: 'Error interno del servidor al intentar obtener la minuta.', 
            detalle_db: dbErrorMessage 
        });
    }
});

// 04. GET para OBTENER los últimos porcentajes de adecuación de minuta guardados
router.get('/obtener_adecuacion_minuta', verificarToken, async (req, res) => { 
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
       
        // 1. Llamar a la función que devuelve el JSON de adecuación de minuta
        const adecuacionSql = 'SELECT public.fn_obtener_adecuacion_minuta($1) AS adecuacion_minuta'; 
        const adecuacionParams = [pacienteIdNum]; 
        const adecuacionResult = await pool.query(adecuacionSql, adecuacionParams);

        // 2. Procesar el resultado (JSON o NULL/error)
        if (!adecuacionResult.rows || adecuacionResult.rows.length === 0) {
             return res.status(500).json({ status: 'error', mensaje: 'Error al obtener respuesta de la función de adecuación de minuta.' }); 
        }
        
        const adecuacionJson = adecuacionResult.rows[0].adecuacion_minuta; 

        // Si la función devolvió NULL o un JSON con 'error' o 'mensaje'
        if (adecuacionJson === null || adecuacionJson.error) {
             const errorMessage = adecuacionJson?.error || 'No se pudo obtener la adecuación de minuta guardada.';
             const statusCode = (adecuacionJson?.mensaje && adecuacionJson.mensaje.includes('No se encontraron')) ? 404 : 500;
             return res.status(statusCode).json({ status: statusCode === 404 ? 'not_found' : 'error', mensaje: errorMessage });
         }
         if (adecuacionJson.mensaje) { // Caso "No encontrado" específico
              return res.status(404).json({ status: 'not_found', mensaje: adecuacionJson.mensaje });
         }

        // 3. Devolver el objeto JSON con la adecuación de minuta
        res.status(200).json({
            status: 'success',
            data: adecuacionJson // Devolver el objeto JSON directamente
        });

    } catch (error) {
        console.error("Error en GET /obtener_adecuacion_minuta:", error); 
        const dbErrorMessage = error.message || 'Error desconocido.';
        res.status(500).json({
            status: 'error',
            mensaje: 'Error interno del servidor al intentar obtener la adecuación de minuta.', 
            detalle_db: dbErrorMessage 
        });
    }
});

// 05. POST para GUARDAR/ACTUALIZAR un Alimento Rechazado
router.post('/guardar_alimento_rechazo', verificarToken, async (req, res) => { 
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS'); 
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

    try {
        // 1. Obtener parámetros del body
        const { pacienteId, alimentoId, motivoRechazo } = req.body; 

        // 2. Validación de parámetros
        if (pacienteId === undefined || alimentoId === undefined || 
            motivoRechazo === undefined || typeof motivoRechazo !== 'string' || motivoRechazo.trim() === '') {  
            return res.status(400).json({ status: 'error', mensaje: 'Faltan parámetros requeridos o son inválidos: pacienteId (entero), alimentoId (entero), motivoRechazo (texto no vacío).' });
        }
        
        const pacienteIdNum = parseInt(pacienteId, 10);
        const alimentoIdNum = parseInt(alimentoId, 10);

        if (isNaN(pacienteIdNum) || isNaN(alimentoIdNum)) {
             return res.status(400).json({ status: 'error', mensaje: 'pacienteId y alimentoId deben ser enteros.' });
        }
       
        // 3. Llamar a la función de guardado
        const guardarSql = `
            SELECT public.fn_guardar_alimento_rechazo(
                $1, $2, $3
            ) AS id_rechazo_guardado`; 
        const guardarParams = [pacienteIdNum, alimentoIdNum, motivoRechazo.trim()]; 
        const guardarResult = await pool.query(guardarSql, guardarParams);

        // 4. Procesar el resultado (ID de Alimento_Rechazo)
        if (!guardarResult.rows || guardarResult.rows.length === 0 || guardarResult.rows[0].id_rechazo_guardado === null) {
             return res.status(500).json({ status: 'error', mensaje: 'Error al ejecutar la función de guardado de alimento rechazado.' }); 
        }
        
        const idRechazoGuardado = guardarResult.rows[0].id_rechazo_guardado; 

        // 5. Devolver el ID del registro afectado
        res.status(200).json({ // 200 OK para UPSERT exitoso
            status: 'success',
            mensaje: 'Alimento rechazado guardado/actualizado correctamente.',
            idAlimentoRechazado: idRechazoGuardado 
        });

    } catch (error) {
        console.error("Error en POST /guardar_alimento_rechazo:", error); 
        const dbErrorMessage = error.message || 'Error desconocido.';
        // Capturar excepciones específicas
         if (dbErrorMessage.includes('Paciente con ID') || dbErrorMessage.includes('Alimento con ID')) {
             res.status(404).json({status: 'not_found', mensaje: 'Paciente o Alimento no encontrado.', detalle_db: dbErrorMessage});
         } else if (dbErrorMessage.includes('obligatorios') || dbErrorMessage.includes('inválid')) {
              res.status(400).json({status: 'bad_request', mensaje: 'Datos de entrada inválidos.', detalle_db: dbErrorMessage});
         } else {
             res.status(500).json({
                status: 'error',
                mensaje: 'Error interno del servidor al intentar guardar el alimento rechazado.', 
                detalle_db: dbErrorMessage 
            });
        }
    }
});

// 06. GET para OBTENER los alimentos rechazados de un paciente
router.get('/obtener_alimentos_rechazados', verificarToken, async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

    try {
        const pacienteIdNum = parseInt(req.query.pacienteId, 10);
        if (!Number.isInteger(pacienteIdNum)) {
            return res.status(400).json({
                status: 'error',
                mensaje: 'Falta o es inválido el parámetro "pacienteId".'
            });
        }

        const consulta = await pool.query(`
            SELECT a.nombre_alimento, ar.motivo_rechazo
            FROM public.alimento_rechazo ar
            JOIN public.alimento a ON a.id_alimento = ar.id_alimento
            WHERE ar.paciente_id_paciente = $1
            ORDER BY a.nombre_alimento
        `, [pacienteIdNum]);

        res.status(200).json({
            status: 'success',
            data: consulta.rows
        });
    } catch (error) {
        console.error('Error en GET /obtener_alimentos_rechazados:', error);
        res.status(500).json({
            status: 'error',
            mensaje: 'Error interno al obtener los alimentos rechazados.',
            detalle_db: error.message
        });
    }
});

router.get('/obtener_tiempos_comida_con_id', verificarToken, async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, PUT, PATCH, DELETE');
    try {
        const result = await pool.query(`
          SELECT id_tiempo_comida,descripcion FROM public.tiempo_comida`);
          res.json(result.rows);
      } catch (err) {
        console.error('Error al consultar tiempos de comida:', err);
        res.status(500).json({ error: 'Error al consultar tiempos de comida' });
      }
});

// 07. GET para OBTENER los Detalles de la ÚLTIMA Minuta de un paciente
router.get('/obtener_detalle_minuta', verificarToken, async (req, res) => { 
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET');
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
  
        // 1. Llamar a la función que devuelve el JSON de los detalles
        const consultaSql = 'SELECT public.fn_obtener_detalle_minuta($1) AS detalles_info'; 
        const consultaParams = [pacienteIdNum]; 
        const consultaResult = await pool.query(consultaSql, consultaParams);

        // 2. Procesar el resultado (JSON o NULL/error)
        if (!consultaResult.rows || consultaResult.rows.length === 0) {
             return res.status(500).json({ status: 'error', mensaje: 'Error al obtener respuesta de la función de detalle de minuta.' }); 
        }
        
        const detallesInfoJson = consultaResult.rows[0].detalles_info; 

        // Si la función devolvió NULL o un JSON con 'error' o 'mensaje'
        if (detallesInfoJson === null || detallesInfoJson.error) {
             const errorMessage = detallesInfoJson?.error || 'No se pudieron obtener los detalles de la minuta.';
             const statusCode = (detallesInfoJson?.mensaje && detallesInfoJson.mensaje.includes('No se encontró minuta')) ? 404 : 500; 
             return res.status(statusCode).json({ 
                 status: statusCode === 404 ? 'not_found' : 'error',
                 mensaje: errorMessage 
             });
         }
         if (detallesInfoJson.mensaje) { // Caso "No encontrado" específico
              return res.status(404).json({ status: 'not_found', mensaje: detallesInfoJson.mensaje });
         }

        // 3. Devolver el objeto JSON con los detalles
        res.status(200).json({
            status: 'success',
            data: detallesInfoJson // Devolver el objeto JSON directamente
        });
  
    } catch (error) {
      console.error('Error al obtener detalle de minuta del paciente:', error);
      return res.status(500).json({
        status: 'error',
        mensaje: 'Error interno al obtener los detalles de la minuta.',
        detalle_db: error.message 
      });
    }
});

// 08. DELETE para ELIMINAR Detalles de la ÚLTIMA Minuta para un paciente y tiempo de comida
router.delete('/eliminar_detalle_ultima_minuta', verificarToken, async (req, res) => { 
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'DELETE, OPTIONS'); 
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

    try {
        // 1. Obtener parámetros de la query string
        const { pacienteId, tiempoComidaId } = req.query; 

        // 2. Validación de parámetros
        if (pacienteId === undefined || tiempoComidaId === undefined) {  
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
                 mensaje: 'pacienteId y tiempoComidaId deben ser enteros.' 
                });
        }
       
        // 3. Paso Adicional: Obtener el id_minuta de la ÚLTIMA minuta del paciente
        const ultimaMinutaSql = `
            SELECT id_minuta 
            FROM public.Minuta 
            WHERE Paciente_id_paciente = $1 
            ORDER BY fecha DESC, id_minuta DESC 
            LIMIT 1;
        `;
        const ultimaMinutaResult = await pool.query(ultimaMinutaSql, [pacienteIdNum]);

        if (ultimaMinutaResult.rows.length === 0) {
            return res.status(404).json({
                status: 'not_found',
                mensaje: `No se encontró ninguna minuta para el paciente con ID ${pacienteIdNum}. No se pueden eliminar detalles.`
            });
        }
        const idUltimaMinuta = ultimaMinutaResult.rows[0].id_minuta;

        // 4. Ejecutar la sentencia DELETE usando el id_minuta obtenido
        const deleteSql = `
            DELETE FROM public.Detalle_Minuta
            WHERE Paciente_id_paciente = $1 
              AND id_tiempo_comida = $2 
              AND id_minuta = $3      
            RETURNING *;`; 
            
        const deleteParams = [pacienteIdNum, tiempoComidaIdNum, idUltimaMinuta]; 
        const deleteResult = await pool.query(deleteSql, deleteParams);

        // 5. Procesar el resultado
        if (deleteResult.rowCount > 0) {
            res.status(200).json({ 
                status: 'success',
                mensaje: `${deleteResult.rowCount} detalle(s) de la última minuta (ID: ${idUltimaMinuta}) eliminados correctamente para el paciente ID ${pacienteIdNum} y tiempo de comida ID ${tiempoComidaIdNum}.`
            });
        } else {
            res.status(404).json({ 
                status: 'not_found',
                mensaje: `No se encontraron detalles de minuta para eliminar en la última minuta (ID: ${idUltimaMinuta}) para el paciente ID ${pacienteIdNum} y tiempo de comida ID ${tiempoComidaIdNum}.`
            });
        }
        
    } catch (error) {
        console.error("Error en DELETE /eliminar_detalle_ultima_minuta:", error); 
        const dbErrorMessage = error.message || 'Error desconocido.';
        res.status(500).json({
            status: 'error',
            mensaje: 'Error interno del servidor al intentar eliminar los detalles de minuta.', 
            detalle_db: dbErrorMessage 
        });
    }
});

// 09. GET para OBTENER todas las fechas de minutas de un paciente
// El paciente solo puede consultar sus propias minutas; el nutricionista, las de cualquiera
router.get('/minutas_por_fecha/', verificarToken, verificarIdPropio('paciente', [['query', 'pacienteId']], { rolesLibres: ['nutricionista'] }), async (req, res) => {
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
        const queryText = 'SELECT * FROM public.fn_obtener_fechas_minutas_paciente($1)';
        const queryParams = [pacienteIdNum];
        const result = await pool.query(queryText, queryParams);

        // 4. Procesar el resultado
        if (!result.rows || result.rows.length === 0) {
            return res.status(200).json({ 
                status: 'success', 
                mensaje: 'El paciente no tiene minutas registradas.',
                data: [],
                total: 0
            });
        }

        // 5. Devolver los datos
        res.status(200).json({
            status: 'success',
            mensaje: 'Fechas de minutas obtenidas correctamente.',
            data: result.rows,
            total: result.rows.length > 0 ? result.rows[0].total_minutas : 0
        });

    } catch (error) {
        console.error("Error en GET /minutas_por_fecha", error);
        const errorMessage = error.message || 'Error desconocido al obtener fechas de minutas.';
        
        if (error.message.includes('no encontrado')) {
            res.status(404).json({ 
                status: 'not_found', 
                mensaje: error.message 
            });
        } else {
            res.status(500).json({
                status: 'error',
                mensaje: 'Error interno del servidor al obtener fechas de minutas.',
                detalle: errorMessage
            });
        }
    }
});

// 10. GET para OBTENER detalle de minuta específica por ID
router.get('/detalle_minuta_por_id_minuta', verificarToken, async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

    try {
        // 1. Obtener parámetros de la ruta
        const { pacienteId, idMinuta } = req.query;

        // 2. Validación
        if (!pacienteId || !idMinuta) {
            return res.status(400).json({ 
                status: 'error', 
                mensaje: 'Se requieren ambos parámetros: pacienteId e idMinuta.' 
            });
        }

        const pacienteIdNum = parseInt(pacienteId, 10);
        const minutaIdNum = parseInt(idMinuta, 10);
        
        if (isNaN(pacienteIdNum)) {
            return res.status(400).json({ 
                status: 'error', 
                mensaje: 'El ID del paciente debe ser un número entero.' 
            });
        }

        if (isNaN(minutaIdNum)) {
            return res.status(400).json({ 
                status: 'error', 
                mensaje: 'El ID de la minuta debe ser un número entero.' 
            });
        }

        // 3. Llamar a la función PostgreSQL
        const queryText = 'SELECT * FROM public.fn_obtener_detalle_minuta_por_id($1, $2)';
        const queryParams = [pacienteIdNum, minutaIdNum];
        const result = await pool.query(queryText, queryParams);

        // 4. Procesar el resultado
        const jsonResult = result.rows[0].fn_obtener_detalle_minuta_por_id;
        
        if (jsonResult.error) {
            return res.status(404).json({ 
                status: 'error', 
                mensaje: jsonResult.error 
            });
        }

        // 5. Devolver los datos
        res.status(200).json({
            status: 'success',
            mensaje: 'Detalles de minuta obtenidos correctamente.',
            data: jsonResult
        });

    } catch (error) {
        console.error("Error en GET /detalle_minuta_por_id_minuta", error);
        const errorMessage = error.message || 'Error desconocido al obtener detalles de minuta.';
        
        res.status(500).json({
            status: 'error',
            mensaje: 'Error interno del servidor al obtener detalles de minuta.',
            detalle: errorMessage
        });
    }
});

// 11. GET para OBTENER la cantidad total de minutas asociadas a un nutricionista
router.get('/obtener_cantidad_minutas_nutricionista/:id_nutricionista', verificarToken, async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  const { id_nutricionista } = req.params;

  // 1. Validación del parámetro id_nutricionista
  if (!id_nutricionista || isNaN(parseInt(id_nutricionista))) {
    return res.status(400).json({
      status: 'error',
      mensaje: 'El parámetro "id_nutricionista" es obligatorio en la URL y debe ser un número.',
    });
  }
  const nutricionistaIdNum = parseInt(id_nutricionista);

  if (nutricionistaIdNum !== req.usuario.id_nutricionista) {
    return res.status(403).json({ status: 'error', mensaje: 'No autorizado.' });
  }

  try {
    // 2. Verificar si el nutricionista existe (opcional, pero buena práctica)
    const nutricionistaCheck = await pool.query('SELECT 1 FROM Nutricionista WHERE id_nutricionista = $1', [nutricionistaIdNum]);
    if (nutricionistaCheck.rowCount === 0) {
      return res.status(404).json({
        status: 'error',
        mensaje: `Nutricionista con ID ${nutricionistaIdNum} no encontrado.`,
      });
    }

    // 3. Ejecutar la consulta para contar las minutas
    const queryText = `
      SELECT
          COUNT(m.id_minuta) AS total_minutas_nutricionista
      FROM
          Minuta m
      WHERE
          EXISTS (
              SELECT 1
              FROM Cita c
              WHERE c.Paciente_id_paciente = m.Paciente_id_paciente
                AND c.Nutricionista_id_nutricionista = $1 -- Parámetro para el ID del nutricionista
          );
    `;
    const result = await pool.query(queryText, [nutricionistaIdNum]);

    // 4. Procesar el resultado
    const conteo = parseInt(result.rows[0].total_minutas_nutricionista, 10);

    res.status(200).json({
      status: 'success',
      mensaje: `Cantidad de minutas obtenida para el nutricionista ID ${nutricionistaIdNum}.`,
      data: {
        id_nutricionista: nutricionistaIdNum,
        cantidad_minutas: conteo,
      },
    });

  } catch (error) {
    console.error('Error al obtener la cantidad de minutas del nutricionista:', error);
    res.status(500).json({
      status: 'error',
      mensaje: 'Error interno del servidor al obtener la cantidad de minutas.',
      detalle_db: error.message,
      codigo_error_db: error.code
    });
  }
});

// 12. GET para OBTENER la cantidad de minutas por mes para un nutricionista
router.get('/cant_minutas_por_mes_nutricionista/:id_nutricionista', verificarToken, async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  const { id_nutricionista } = req.params;

  // 1. Validación del parámetro id_nutricionista
  if (!id_nutricionista || isNaN(parseInt(id_nutricionista))) {
    return res.status(400).json({
      status: 'error',
      mensaje: 'El parámetro "id_nutricionista" es obligatorio en la URL y debe ser un número.',
    });
  }
  const nutricionistaIdNum = parseInt(id_nutricionista);

  if (nutricionistaIdNum !== req.usuario.id_nutricionista) {
    return res.status(403).json({ status: 'error', mensaje: 'No autorizado.' });
  }

  try {
    // 2. Verificar si el nutricionista existe (opcional, pero buena práctica)
    const nutricionistaCheck = await pool.query('SELECT 1 FROM Nutricionista WHERE id_nutricionista = $1', [nutricionistaIdNum]);
    if (nutricionistaCheck.rowCount === 0) {
      return res.status(404).json({
        status: 'error',
        mensaje: `Nutricionista con ID ${nutricionistaIdNum} no encontrado.`,
      });
    }

    // 3. Ejecutar la consulta para contar las minutas agrupadas por mes y año
    const queryText = `
      SELECT
          TO_CHAR(m.fecha, 'MM-YYYY') AS mes_anio,
          COUNT(m.id_minuta) AS cantidad_minutas
      FROM
          Minuta m
      WHERE
          EXISTS (
              SELECT 1
              FROM Cita c
              WHERE c.Paciente_id_paciente = m.Paciente_id_paciente
                AND c.Nutricionista_id_nutricionista = $1 
          )
      GROUP BY
          TO_CHAR(m.fecha, 'MM-YYYY') 
      ORDER BY
          mes_anio DESC;
    `;
    const result = await pool.query(queryText, [nutricionistaIdNum]);

    // 4. Procesar el resultado
    const minutasPorMes = result.rows.map(row => ({
      mes_anio: row.mes_anio,
      cantidad_minutas: parseInt(row.cantidad_minutas, 10),
    }));

    if (minutasPorMes.length === 0) {
        return res.status(200).json({
            status: 'success',
            mensaje: `No se encontraron minutas para el nutricionista ID ${nutricionistaIdNum}.`,
            data: [],
          });
    }

    res.status(200).json({
      status: 'success',
      mensaje: `Cantidad de minutas por mes obtenida para el nutricionista ID ${nutricionistaIdNum}.`,
      data: minutasPorMes,
    });

  } catch (error) {
    console.error('Error al obtener la cantidad de minutas por mes del nutricionista:', error);
    res.status(500).json({
      status: 'error',
      mensaje: 'Error interno del servidor al obtener la cantidad de minutas por mes.',
      detalle_db: error.message,
      codigo_error_db: error.code
    });
  }
});

app.use(router);
module.exports = router; 