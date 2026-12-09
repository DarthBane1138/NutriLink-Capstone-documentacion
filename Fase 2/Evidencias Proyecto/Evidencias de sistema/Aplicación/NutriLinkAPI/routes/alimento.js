const express = require("express")
const app = express()
const router = express.Router()
const pool = require('../db/db')

const bodyParser = require('body-parser');
const { verificarToken } = require("../middlewares/auth");

app.use(express.json())
app.use(bodyParser.json());

/*
Endpoints
01. GET obtención de grupos alimenticios
02. GET obtención alimentos
03. GET obtención alimentos con macronutrientes
04. GET obtención de tiempos de comida
05. GET obtención de grupos alimenticios con ID
06. POST para GUARDAR/ACTUALIZAR un alimento
07. DELETE para ELIMINAR un alimento por su ID
08. PUT para ACTUALIZAR un alimento por su ID
9. GET para OBTENER alimentos para un nutricionista específico (y alimentos por defecto de la USDA)
*/

// ESTE ENDPOINT NO ESTÁ SIENDO USADO POR NINGUNA APLICACIÓN
// 01. GET obtención de grupos alimenticios
router.get('/grupos_alimenticios', async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, PUT, PATCH, DELETE');
    try {
        const result = await pool.query(`
          SELECT * FROM obtener_grupo_alimenticio()`);
          res.json(result.rows);
      } catch (err) {
        console.error('Error al consultar grupos alimenticios:', err);
        res.status(500).json({ error: 'Error al consultar grupos alimenticios' });
      }
});

// 02. GET obtención alimentos
// Catálogo de consulta: la web lo pide desde el servidor al armar el combobox, sin token de sesión.
router.get('/alimentos', async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, PUT, PATCH, DELETE');
    try {
        const result = await pool.query(`
          SELECT * FROM obtener_alimento()`);
          res.json(result.rows);
      } catch (err) {
        console.error('Error al consultar alimentos:', err);
        res.status(500).json({ error: 'Error al consultar alimentos' });
      }
});

// ESTE ENDPOINT NO ESTÁ SIENDO USADO POR NINGUNA APLICACIÓN
// 03. GET obtención alimentos con macronutrientes
router.get('/alimentos_macro', async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, PUT, PATCH, DELETE');

  try {
    const result = await pool.query(`SELECT * FROM obtener_alimento()`);
    
    // Filtrar solo hasta lipidos_gr
    const macroAlimentos = result.rows.map(alimento => ({
      id_alimento: alimento.id_alimento,
      nombre_alimento: alimento.nombre_alimento,
      medida: alimento.medida,
      masa: alimento.masa,
      numero_medida: alimento.numero_medida,
      kcal: alimento.kcal,
      proteinas_gr: alimento.proteinas_gr,
      carbohidratos_gr: alimento.carbohidratos_gr,
      lipidos_gr: alimento.lipidos_gr
    }));

    res.json(macroAlimentos);
  } catch (err) {
    console.error('Error al consultar alimentos:', err);
    res.status(500).json({ error: 'Error al consultar alimentos' });
  }
});

// 04. GET obtención de tiempos de comida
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

// 05. GET obtención de grupos alimenticios con ID
router.get('/obtener_grupos_alimenticios_con_id', verificarToken, async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, PUT, PATCH, DELETE');
  try {
    const result = await pool.query(`
        SELECT id_grupo_alimenticio,descripcion FROM public.grupo_alimenticio`);
    res.json(result.rows);
  } catch (err) {
    console.error('Error al consultar grupos alimenticios:', err);
    res.status(500).json({ error: 'Error al consultar grupos alimenticios' });
  }
});

// 06. POST para GUARDAR/ACTUALIZAR un alimento
router.post('/guardar_alimento', verificarToken, async (req, res) => {
    // Cabeceras CORS
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

    if (req.method === 'OPTIONS') {
        return res.status(200).end();
    }

    try {
        const {
            nombre_alimento,
            medida,
            masa,
            numero_medida,
            kcal,
            proteinas_gr,
            carbohidratos_gr,
            lipidos_gr,
            id_grupo_alimenticio,
            id_nutricionista,
            n3_gr,
            vit_a_mcg,
            vit_b12_mcg,
            calcio_mg,
            hierro_mg,
            selenio_mcg,
            zinc_mg,
            potasio_mg,
            sodio_mg,
            fosforo_mg,
            origen
        } = req.body;

        // 1. Validación básica de parámetros requeridos (la función PGSQL hace validación más profunda)
        if (!nombre_alimento || !medida || masa === undefined || numero_medida === undefined || kcal === undefined ||
            proteinas_gr === undefined || carbohidratos_gr === undefined || lipidos_gr === undefined ||
            id_grupo_alimenticio === undefined) {
            return res.status(400).json({ status: 'error', mensaje: 'Faltan parámetros obligatorios básicos.' });
        }

        // Convertir a tipos numéricos y manejar id_nutricionista opcional
        const masaNum = parseFloat(masa);
        const numeroMedidaNum = parseFloat(numero_medida);
        const kcalNum = parseFloat(kcal);
        const proteinasNum = parseFloat(proteinas_gr);
        const carbohidratosNum = parseFloat(carbohidratos_gr);
        const lipidosNum = parseFloat(lipidos_gr);
        const idGrupoAlimenticioNum = parseInt(id_grupo_alimenticio, 10);

        // id_nutricionista es opcional. Si se proporciona, debe ser un número. Si no, se pasa como NULL.
        let idNutricionistaNum = null;
        if (id_nutricionista !== undefined && id_nutricionista !== null) {
            idNutricionistaNum = parseInt(id_nutricionista, 10);
            if (isNaN(idNutricionistaNum)) {
                return res.status(400).json({ status: 'error', mensaje: 'Si se proporciona id_nutricionista, debe ser un número válido.' });
            }
        }

        // Validar que los números son válidos después de la conversión (la función PGSQL hace más)
        if (isNaN(masaNum) || isNaN(numeroMedidaNum) || isNaN(kcalNum) || isNaN(proteinasNum) ||
            isNaN(carbohidratosNum) || isNaN(lipidosNum) || isNaN(idGrupoAlimenticioNum)) {
            return res.status(400).json({ status: 'error', mensaje: 'Algunos campos numéricos tienen valores inválidos.' });
        }

        // 2. Llamar a la función de PostgreSQL
        const sql = `
            SELECT public.fn_guardar_alimento(
                $1, $2, $3, $4, $5, $6, $7, $8, $9, $10,
                $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21
            ) AS resultado_json;
        `;

        const params = [
            nombre_alimento,            // $1
            medida,                     // $2
            masaNum,                    // $3
            numeroMedidaNum,            // $4
            kcalNum,                    // $5
            proteinasNum,               // $6
            carbohidratosNum,           // $7
            lipidosNum,                 // $8
            idGrupoAlimenticioNum,      // $9
            idNutricionistaNum,         // $10 (puede ser null)
            n3_gr !== undefined ? parseFloat(n3_gr) : null,            // $11
            vit_a_mcg !== undefined ? parseFloat(vit_a_mcg) : null,    // $12
            vit_b12_mcg !== undefined ? parseFloat(vit_b12_mcg) : null,  // $13
            calcio_mg !== undefined ? parseFloat(calcio_mg) : null,    // $14
            hierro_mg !== undefined ? parseFloat(hierro_mg) : null,    // $15
            selenio_mcg !== undefined ? parseFloat(selenio_mcg) : null, // $16
            zinc_mg !== undefined ? parseFloat(zinc_mg) : null,      // $17
            potasio_mg !== undefined ? parseFloat(potasio_mg) : null,  // $18
            sodio_mg !== undefined ? parseFloat(sodio_mg) : null,      // $19
            fosforo_mg !== undefined ? parseFloat(fosforo_mg) : null,  // $20
            origen                      // $21
        ];


        const result = await pool.query(sql, params);

        // 3. Procesar el resultado
        if (!result.rows || result.rows.length === 0 || !result.rows[0].resultado_json) {
            return res.status(500).json({ status: 'error', mensaje: 'Error al ejecutar la función de guardado de alimento: no se obtuvo resultado.' });
        }

        const resultadoJson = result.rows[0].resultado_json;

        if (resultadoJson.status && resultadoJson.status !== 'success') {
            return res.status(400).json(resultadoJson);
        }

        res.status(200).json(resultadoJson);

    } catch (error) {
        console.error("Error en POST /alimentos:", error);
        const dbErrorMessage = error.message || 'Error desconocido al guardar el alimento.';
        let statusCode = 500;
        if (error.code) {
            switch (error.code) {
                case '23503': // foreign_key_violation
                    statusCode = 404; // O 400
                    break;
                case '23505': // unique_violation
                    statusCode = 409; // Conflict
                    break;
                case '22004': // not_null_violation (si el error es por esto)
                    statusCode = 400; // Bad Request
                    break;
                // Añadir más códigos de error de PG según sea necesario
            }
        }
        res.status(statusCode).json({
            status: 'error',
            mensaje: dbErrorMessage, // El mensaje de RAISE EXCEPTION será más descriptivo
            detalle_db: process.env.NODE_ENV !== 'production' ? error.stack : undefined, // Stack trace en dev
            codigo_error_db: error.code
        });
    }
});

// 07. DELETE para ELIMINAR un alimento por su ID
router.delete('/eliminar_alimento/:idAlimento', verificarToken, async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*'); 
    res.setHeader('Access-Control-Allow-Methods', 'DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

    // Manejar solicitud OPTIONS para preflight CORS
    if (req.method === 'OPTIONS') {
        return res.status(200).end();
    }

    const { idAlimento } = req.params;
    const alimentoIdNum = parseInt(idAlimento, 10);

    // 1. Validación del ID
    if (isNaN(alimentoIdNum)) {
        return res.status(400).json({ status: 'error', mensaje: 'El ID del alimento proporcionado no es un número válido.' });
    }

    try {
        // 2. Construir y ejecutar la consulta DELETE
        const deleteSql = 'DELETE FROM public.Alimento WHERE id_alimento = $1';
        const deleteParams = [alimentoIdNum];

        const result = await pool.query(deleteSql, deleteParams);

        // 3. Verificar si se eliminó alguna fila
        if (result.rowCount === 0) {
            // No se encontró el alimento con ese ID
            return res.status(404).json({
                status: 'error',
                mensaje: `No se encontró ningún alimento con el ID ${alimentoIdNum}. No se eliminó nada.`
            });
        }

        // 4. Devolver respuesta de éxito
        res.status(200).json({
            status: 'success',
            mensaje: `Alimento con ID ${alimentoIdNum} eliminado correctamente.`,
            filas_afectadas: result.rowCount
        });

    } catch (error) {
        console.error(`Error en DELETE /eliminar_alimento/${alimentoIdNum}:`, error);

        // 5. Manejo de errores específicos (como violación de FK)
        // El código '23503' es específico de PostgreSQL para foreign_key_violation
        if (error.code === '23503') {
            return res.status(409).json({ // 409 Conflict es un buen código HTTP para esto
                status: 'error',
                mensaje: `No se puede eliminar el alimento con ID ${alimentoIdNum} porque está siendo referenciado en otra tabla (ej. Detalles de Dieta).`,
                detalle_db: error.detail || error.message, // error.detail a veces tiene más info en PG
                codigo_error_db: error.code
            });
        }

        // Error genérico del servidor
        res.status(500).json({
            status: 'error',
            mensaje: 'Error interno del servidor al intentar eliminar el alimento.',
            detalle_db: error.message,
            codigo_error_db: error.code
        });
    }
});

// 08. PUT para ACTUALIZAR un alimento por su ID
router.put('/actualizar_alimento/:id_alimento', verificarToken, async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'PUT, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

    if (req.method === 'OPTIONS') {
        return res.status(200).end();
    }

    try {
        const { id_alimento } = req.params;
        const idAlimentoNum = parseInt(id_alimento, 10);

        if (isNaN(idAlimentoNum)) {
            return res.status(400).json({ status: 'error', mensaje: 'El ID del alimento debe ser un número.' });
        }

        const fieldsToUpdate = req.body;

        if (Object.keys(fieldsToUpdate).length === 0) {
            return res.status(400).json({ status: 'error', mensaje: 'No se proporcionaron campos para actualizar.' });
        }

        // Lista de campos permitidos para actualizar (incluye id_nutricionista)
        const allowedFields = [
            'nombre_alimento', 'medida', 'masa', 'numero_medida', 'kcal',
            'proteinas_gr', 'carbohidratos_gr', 'lipidos_gr', 'n3_gr',
            'vit_a_mcg', 'vit_b12_mcg', 'calcio_mg', 'hierro_mg',
            'selenio_mcg', 'zinc_mg', 'potasio_mg', 'sodio_mg',
            'id_grupo_alimenticio', 'origen', 'id_nutricionista'
        ];

        const setClauses = [];
        const queryParams = [];
        let paramIndex = 1;

        for (const key in fieldsToUpdate) {
            if (fieldsToUpdate.hasOwnProperty(key) && allowedFields.includes(key)) {
                let value = fieldsToUpdate[key];

                // Validaciones y conversión de tipos
                if (key === 'nombre_alimento' || key === 'medida' || key === 'origen') {
                    if (value !== null && (typeof value !== 'string' || (value.trim() === '' && (key === 'nombre_alimento' || key === 'medida')))) {
                        return res.status(400).json({ status: 'error', mensaje: `El campo '${key}' debe ser una cadena de texto no vacía o nulo (si es permitido).` });
                    }
                    setClauses.push(`${key} = $${paramIndex}`);
                    queryParams.push(value === null && key === 'origen' ? null : value); 
                    paramIndex++;
                } else if (key === 'id_grupo_alimenticio' || key === 'id_nutricionista') {
                    if (value === null && key === 'id_nutricionista') { 
                        setClauses.push(`${key} = $${paramIndex}`);
                        queryParams.push(null);
                    } else {
                        const intValue = parseInt(value, 10);
                        if (isNaN(intValue)) {
                            return res.status(400).json({ status: 'error', mensaje: `El valor para '${key}' debe ser un entero o nulo (solo para id_nutricionista).` });
                        }
                        setClauses.push(`${key} = $${paramIndex}`);
                        queryParams.push(intValue);
                    }
                    paramIndex++;
                } else {
                    const numValue = parseFloat(value);
                    if (value !== null && isNaN(numValue)) {
                        return res.status(400).json({ status: 'error', mensaje: `El valor para '${key}' debe ser numérico o nulo.` });
                    }
                     
                    if (['masa', 'kcal', 'proteinas_gr', 'carbohidratos_gr', 'lipidos_gr'].includes(key) && value === null) {
                         return res.status(400).json({ status: 'error', mensaje: `El campo '${key}' no puede ser nulo.` });
                    }
                    setClauses.push(`${key} = $${paramIndex}`);
                    queryParams.push(value === null ? null : numValue);
                    paramIndex++;
                }
            } else if (fieldsToUpdate.hasOwnProperty(key) && !allowedFields.includes(key)) {
                console.warn(`Campo desconocido o no permitido en la solicitud de actualización: ${key}`);
                
            }
        }

        if (setClauses.length === 0) {
            return res.status(400).json({ status: 'error', mensaje: 'No se proporcionaron campos válidos para actualizar.' });
        }

        queryParams.push(idAlimentoNum); 

        const updateSql = `
            UPDATE public.Alimento
            SET ${setClauses.join(', ')}
            WHERE id_alimento = $${paramIndex}
            RETURNING *;`;

        const updateResult = await pool.query(updateSql, queryParams);

        if (updateResult.rowCount === 0) {
            return res.status(404).json({ status: 'error', mensaje: `Alimento con ID ${idAlimentoNum} no encontrado.` });
        }

        res.status(200).json({
            status: 'success',
            mensaje: `Alimento con ID ${idAlimentoNum} actualizado correctamente.`,
            alimento: updateResult.rows[0]
        });

    } catch (error) {
        console.error(`Error en PUT /actualizar_alimento/${req.params.id_alimento}:`, error);
        let dbErrorMessage = error.message || 'Error desconocido.';
        let statusCode = 500;

        if (error.code) {
            switch (error.code) {
                case '23502': // not_null_violation
                    statusCode = 400;
                    dbErrorMessage = `Error de restricción NOT NULL: La columna '${error.column}' no puede ser nula. (Detalle: ${error.detail || error.message})`;
                    break;
                case '23503': // foreign_key_violation
                    statusCode = 400; // O 404 si la FK es sobre algo que "no existe"
                    dbErrorMessage = `Error de clave foránea: ${error.constraint ? `Constraint "${error.constraint}"` : ''}. Verifique que los IDs referenciados (ej. id_grupo_alimenticio, id_nutricionista) existan. (Detalle: ${error.detail || error.message})`;
                    break;
                case '23505': // unique_violation
                    statusCode = 409; // Conflict
                    dbErrorMessage = `Error de unicidad: La combinación de campos actualizada ya existe para otro alimento. (Constraint: ${error.constraint || 'desconocida'}) (Detalle: ${error.detail || error.message})`;
                    break;
                case '22P02': // invalid_text_representation
                    statusCode = 400;
                    dbErrorMessage = `Error de formato de datos: Se esperaba un tipo de dato diferente para una columna. (Detalle: ${error.detail || error.message})`;
                    break;
                // Puedes añadir más códigos específicos aquí
            }
        }

        res.status(statusCode).json({
            status: 'error',
            mensaje: 'Error interno del servidor al actualizar el alimento.',
            detalle_db: dbErrorMessage,
            codigo_error_db: error.code
        });
    }
});

// 09. GET para OBTENER alimentos para un nutricionista específico (y alimentos por defecto de la USDA)
router.get('/alimentos/nutricionista/:nutricionistaId', verificarToken, async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*'); 
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

    // Manejar solicitud OPTIONS para preflight CORS
    if (req.method === 'OPTIONS') {
        return res.status(200).end();
    }

    try {
        const { nutricionistaId } = req.params;

        // 1. Validación del parámetro
        if (!nutricionistaId) {
            return res.status(400).json({ status: 'error', mensaje: 'El ID del nutricionista es requerido en la URL.' });
        }

        const idNutriNum = parseInt(nutricionistaId, 10);
        if (isNaN(idNutriNum)) {
            return res.status(400).json({ status: 'error', mensaje: 'El ID del nutricionista debe ser un número válido.' });
        }

        // 2. Llamar a la función de PostgreSQL
        // La función fn_obtener_alimento_nutri devuelve un conjunto de filas (TABLE)
        // por lo que la llamamos como si fuera una tabla en un SELECT.
        const sql = 'SELECT * FROM public.fn_obtener_alimento_nutri($1::INTEGER)';
        const params = [idNutriNum];

        const result = await pool.query(sql, params);

        // 3. Devolver los resultados
        // result.rows contendrá un array de objetos, cada objeto representando un alimento.
        // Si no se encuentran alimentos, result.rows será un array vacío, lo cual es un resultado válido.
        res.status(200).json({
            status: 'success',
            mensaje: `Alimentos recuperados para el nutricionista ID ${idNutriNum}.`,
            data: result.rows 
        });

    } catch (error) {
        console.error(`Error en GET /alimentos/nutricionista/${req.params.nutricionistaId}:`, error);
        // El mensaje de error de la base de datos (de RAISE EXCEPTION) estará en error.message
        const dbErrorMessage = error.message || 'Error desconocido al obtener alimentos.';
        res.status(500).json({
            status: 'error',
            mensaje: 'Error interno del servidor al obtener los alimentos.',
            detalle_db: dbErrorMessage,
            codigo_error_db: error.code
        });
    }
});


app.use(router);
module.exports = router