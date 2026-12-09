-- =============================================================================
-- Migración 09: el resumen del paciente, con su cita  (2026-10-25)
-- Paso 5 · BD de ../propuesta-resumen-paciente.md (iteración 2: automático, una hora
-- antes de la cita)
--
-- Qué hace:
--   1. paciente_resumen.fecha_hora_cita -> columna nueva: la cita del pedido, con su FK
--                                          hacia cita y su índice
--   2. fn_citas_ventana_resumen         -> nueva: las citas Reservada de la ventana, desde
--                                          1 h antes de su inicio hasta 1 h después
--   3. fn_encolar_resumenes_citas       -> nueva: un pedido por cada cita de la ventana
--                                          que todavía no tiene uno
--   4. fn_ficha_paciente                -> con la cita del pedido, la cita actual es esa
--   5. fn_pedir_resumen_paciente        -> el botón guarda la cita, si hay una en la ventana
--      fn_tomar_resumen_paciente        -> le pasa a la ficha la cita del pedido
--      fn_ultimo_resumen_paciente       -> entrega también la cita del resumen que se muestra
--
-- Qué NO hace:
--   - No cambia cita ni ninguna otra tabla existente: solo paciente_resumen.
--   - No llama a fn_encolar_resumenes_citas: lo hará la API en cada toma (Paso 6). Hasta
--     entonces, nada se encola solo.
--   - No cierra pedidos colgados al encolar: los sigue cerrando el botón del mismo par,
--     como en la 08.
--   - No toca fn_devolver_resumen_paciente.
--   - No cambia la entrada ni la salida de las funciones que llama la API, salvo una
--     columna más al final de fn_ultimo_resumen_paciente, que la API todavía no lee. La
--     API en producción (Paso 2) sigue igual hasta el Paso 6.
--
-- Convenciones: las de la migración 08.
--
-- Hora (../Plan-zona-horaria-NutriLink.md): fecha_hora_cita es hora civil de Chile, como
-- cita.fecha_hora, y no un instante en UTC como las otras fechas de paciente_resumen.
-- «Ahora» se calcula en hora de Chile.
--
-- Requiere la 08, y PostgreSQL 15 o más por ON DELETE SET NULL con lista de columnas
-- (Railway tiene la 16).
--
-- Se ejecuta completa en la herramienta de consultas de pgAdmin (F5) o con psql. Es
-- idempotente y va en una transacción: si algo falla, no queda nada a medias.
-- =============================================================================

BEGIN;


-- -----------------------------------------------------------------------------
-- 1. La cita del pedido: paciente_resumen.fecha_hora_cita
--
-- cita no tiene id: su clave es (paciente_id_paciente, nutricionista_id_nutricionista,
-- fecha_hora). El pedido ya tiene el paciente y el nutricionista, así que le basta la
-- fecha y hora de la cita, como a examen (fecha_hora_cita).
-- -----------------------------------------------------------------------------

ALTER TABLE public.paciente_resumen ADD COLUMN IF NOT EXISTS fecha_hora_cita timestamp;

COMMENT ON COLUMN public.paciente_resumen.fecha_hora_cita IS E'Fecha y hora de la cita del pedido, en hora civil de Chile como cita.fecha_hora: no es un instante en UTC, como las otras fechas de la tabla. Con id_paciente e id_nutricionista apunta a la cita (paciente_resumen_cita_fk). La ficha la usa como cita actual. NULL: el pedido no tiene cita (el botón fuera de la ventana de fn_citas_ventana_resumen, un pedido anterior a la migración 09 o una cita que se borró).';

-- 1.1 La FK hacia cita.
--     - ON DELETE SET NULL (fecha_hora_cita): si se borra la cita, el pedido queda en el
--       historial sin cita. Se nombra la columna porque, sin la lista, SET NULL dejaría en
--       NULL también id_paciente e id_nutricionista, que son NOT NULL, y el borrado
--       fallaría (es lo que haría examen_cita_fk). Importa porque fn_eliminar_nutricionista
--       y fn_eliminar_nutricionista_por_id borran todas las citas del nutricionista.
--     - ON UPDATE NO ACTION, como examen_cita_fk: ni las funciones de la base ni la API
--       cambian la clave de una cita (revisado el 25-10-2026), y así un resumen no puede
--       pasar a otro paciente ni a otro nutricionista.
--     - MATCH SIMPLE: un pedido sin cita no se revisa.
ALTER TABLE public.paciente_resumen DROP CONSTRAINT IF EXISTS paciente_resumen_cita_fk CASCADE;
ALTER TABLE public.paciente_resumen ADD CONSTRAINT paciente_resumen_cita_fk FOREIGN KEY (id_paciente, id_nutricionista, fecha_hora_cita)
REFERENCES public.cita (paciente_id_paciente, nutricionista_id_nutricionista, fecha_hora) MATCH SIMPLE
ON DELETE SET NULL (fecha_hora_cita) ON UPDATE NO ACTION;

-- 1.2 Los pedidos de cada cita: fn_encolar_resumenes_citas los busca para saber si una
--     cita ya tiene pedido, y la FK, para encontrarlos cuando se borra la cita.
CREATE INDEX IF NOT EXISTS idx_paciente_resumen_cita ON public.paciente_resumen
USING btree
(
	id_paciente,
	id_nutricionista,
	fecha_hora_cita
)
WITH (FILLFACTOR = 90)
WHERE fecha_hora_cita IS NOT NULL;


-- -----------------------------------------------------------------------------
-- 2. fn_citas_ventana_resumen: la ventana
--
-- Las citas Reservada de todos los nutricionistas que están en la ventana: desde 1 h
-- antes de su inicio hasta 1 h después. La usan el encolado (fn_encolar_resumenes_citas)
-- y el botón (fn_pedir_resumen_paciente), así que la ventana se ajusta solo aquí.
--
-- La hora después del inicio es el pedido tarde (decidido el 25-10-2026): una cita que ya
-- empezó se encola mientras no haya pasado 1 h. No se encolan todas las del día porque la
-- cita no tiene hora de término y puede quedar Reservada después de pasar.
-- -----------------------------------------------------------------------------

DROP FUNCTION IF EXISTS public.fn_citas_ventana_resumen();
CREATE FUNCTION public.fn_citas_ventana_resumen ()
	RETURNS TABLE (id_paciente integer, id_nutricionista integer, fecha_hora_cita timestamp)
	LANGUAGE plpgsql
	VOLATILE
AS $function$
DECLARE
	-- La ventana. Para los pedidos sin cita, la ficha usa la misma hora de margen
	-- (c_margen_cita_actual en fn_ficha_paciente).
	c_antes    CONSTANT interval := interval '1 hour';  -- se encola desde 1 h antes del inicio
	c_despues  CONSTANT interval := interval '1 hour';  -- y hasta 1 h después del inicio

	v_ahora    timestamp;  -- hora civil de Chile, como cita.fecha_hora
BEGIN
	v_ahora := clock_timestamp() AT TIME ZONE 'America/Santiago';

	-- Solo las Reservada: las que esperan su atención.
	RETURN QUERY
	SELECT c.paciente_id_paciente, c.nutricionista_id_nutricionista, c.fecha_hora
	  FROM public.cita c
	 WHERE c.estado = 'Reservada'
	   AND c.fecha_hora >  v_ahora - c_despues
	   AND c.fecha_hora <= v_ahora + c_antes;
END
$function$;
ALTER FUNCTION public.fn_citas_ventana_resumen() OWNER TO postgres;

COMMENT ON FUNCTION public.fn_citas_ventana_resumen() IS E'Las citas Reservada de todos los nutricionistas que están en la ventana del resumen automático: desde 1 h antes de su inicio hasta 1 h después, en hora de Chile. Las dos horas son las constantes del inicio. La usan fn_encolar_resumenes_citas y fn_pedir_resumen_paciente. No cambia nada: se puede correr para ver qué hay en la ventana.';


-- -----------------------------------------------------------------------------
-- 3. fn_encolar_resumenes_citas: el resumen automático
--
-- Crea un pedido por cada cita de la ventana (fn_citas_ventana_resumen) que todavía no
-- tiene uno, a nombre del nutricionista de la cita. La llama la API en cada toma, cada
-- unos 30 s (Paso 6), así que no hace falta un cron.
--
-- Una cita ya tiene pedido si hay alguno con su paciente, su nutricionista y su fecha y
-- hora, en cualquier estado: en cola, en curso, listo o fallido, y también uno del botón.
-- Así no se vuelve a pedir una cita cuyo resumen falló, que podría fallar otra vez cada
-- 30 s. Para otro resumen de esa cita, está el botón.
--
-- Hay un solo pedido abierto por par (idx_uniq_paciente_resumen_abierto):
--   - si el par tiene un pedido en cola sin cita (el botón, antes de la ventana), ese
--     pedido toma la cita: todavía no tiene ficha, así que se arma con ella, y no salen
--     dos resúmenes seguidos;
--   - si tiene uno en curso, o en cola con otra cita, la cita espera: sigue sin pedido, y
--     la próxima llamada la vuelve a intentar mientras siga en la ventana.
-- Si el par tiene dos citas en la ventana sin pedido, va primero la más temprana.
--
-- Es idempotente, y barata: si no hay nada que hacer, que es lo normal, no escribe nada.
-- No cierra pedidos colgados: lo sigue haciendo el botón del par (fn_pedir_resumen_paciente).
-- -----------------------------------------------------------------------------

DROP FUNCTION IF EXISTS public.fn_encolar_resumenes_citas();
CREATE FUNCTION public.fn_encolar_resumenes_citas ()
	RETURNS TABLE (id_paciente_resumen integer, nuevo boolean)
	LANGUAGE plpgsql
	VOLATILE
AS $function$
#variable_conflict use_column
BEGIN
	-- Un pedido en cola sin cita toma la primera cita sin pedido de su par. Como hay un solo
	-- pedido abierto por par, es uno por par a lo más.
	FOR id_paciente_resumen IN
		UPDATE public.paciente_resumen pr
		   SET fecha_hora_cita = w.fecha_hora_cita
		  FROM (SELECT DISTINCT ON (v.id_paciente, v.id_nutricionista)
		               v.id_paciente, v.id_nutricionista, v.fecha_hora_cita
		          FROM public.fn_citas_ventana_resumen() v
		         WHERE NOT EXISTS (SELECT 1
		                             FROM public.paciente_resumen x
		                            WHERE x.id_paciente = v.id_paciente
		                              AND x.id_nutricionista = v.id_nutricionista
		                              AND x.fecha_hora_cita = v.fecha_hora_cita)
		         ORDER BY v.id_paciente, v.id_nutricionista, v.fecha_hora_cita) w
		 WHERE pr.id_paciente = w.id_paciente
		   AND pr.id_nutricionista = w.id_nutricionista
		   AND pr.estado = 'en_cola'
		   AND pr.fecha_hora_cita IS NULL
		RETURNING pr.id_paciente_resumen
	LOOP
		nuevo := false;
		RETURN NEXT;
	END LOOP;

	-- Un pedido nuevo por la primera cita sin pedido de cada par sin pedido abierto. Los
	-- pares con un pedido abierto quedan fuera desde antes, para no gastar ids en choques.
	-- Si el botón crea un pedido al mismo tiempo, el índice único deja pasar uno solo, y
	-- este no inserta nada (ON CONFLICT DO NOTHING).
	FOR id_paciente_resumen IN
		INSERT INTO public.paciente_resumen AS pr (id_paciente, id_nutricionista, fecha_hora_cita)
		SELECT DISTINCT ON (v.id_paciente, v.id_nutricionista)
		       v.id_paciente, v.id_nutricionista, v.fecha_hora_cita
		  FROM public.fn_citas_ventana_resumen() v
		 WHERE NOT EXISTS (SELECT 1
		                     FROM public.paciente_resumen x
		                    WHERE x.id_paciente = v.id_paciente
		                      AND x.id_nutricionista = v.id_nutricionista
		                      AND x.fecha_hora_cita = v.fecha_hora_cita)
		   AND NOT EXISTS (SELECT 1
		                     FROM public.paciente_resumen x
		                    WHERE x.id_paciente = v.id_paciente
		                      AND x.id_nutricionista = v.id_nutricionista
		                      AND x.estado IN ('en_cola', 'en_curso'))
		 ORDER BY v.id_paciente, v.id_nutricionista, v.fecha_hora_cita
		ON CONFLICT DO NOTHING
		RETURNING pr.id_paciente_resumen
	LOOP
		nuevo := true;
		RETURN NEXT;
	END LOOP;
END
$function$;
ALTER FUNCTION public.fn_encolar_resumenes_citas() OWNER TO postgres;

COMMENT ON FUNCTION public.fn_encolar_resumenes_citas() IS E'Resumen automático: crea un pedido en_cola, a nombre del nutricionista de la cita, por cada cita de la ventana (fn_citas_ventana_resumen) que no tiene ningún pedido, en ningún estado. Si el par tiene un pedido en_cola sin cita, le asigna la cita en vez de crear otro; si tiene uno en_curso, o en_cola con otra cita, la cita espera a la próxima llamada. Devuelve una fila por pedido: nuevo = true si lo creó, false si le asignó la cita. 0 filas si no había nada que hacer. Es idempotente. La llama la API en cada toma (Paso 6).';


-- -----------------------------------------------------------------------------
-- 4. fn_ficha_paciente: la ficha que lee el modelo
--
-- La de la 08, con un argumento más: p_fecha_hora_cita, la cita del pedido.
--   - Con cita, la cita actual es esa, aunque el pedido se tome tarde, y la última es la
--     atención anterior a ella. Si la cita dejó de ser una atención (se canceló), la ficha
--     no trae cita actual.
--   - Sin cita (NULL, el valor por defecto), como en la 08: la actual es la primera
--     atención desde 1 h antes de ahora. Así, fn_ficha_paciente(48, 1) sigue sirviendo
--     para leer la ficha.
-- Se borra la versión de dos argumentos: con las dos, una llamada con dos argumentos
-- sería ambigua.
--
-- Lo demás no cambia: una clave por sección, solo las que tienen datos y sin campos
-- vacíos; nada que identifique al paciente; los textos completos, nunca cortados, y topes
-- solo de cantidad.
--
-- Si el pedido se toma después de la consulta, la ficha trae lo que se registró en ella.
-- Se acepta (decidido el 25-10-2026): evitarlo obligaría a filtrar por fecha cada sección.
--
-- PENDIENTE (de la 08): los textos libres (cita.notas y, en paciente, notas_varias,
-- cirugias, digestion, diuresis, apetito y preferencias) no tienen límite de largo en la
-- base ni en la Web. Con datos reales, decidir si se limitan en las dos.
-- -----------------------------------------------------------------------------

DROP FUNCTION IF EXISTS public.fn_ficha_paciente(integer, integer);
DROP FUNCTION IF EXISTS public.fn_ficha_paciente(integer, integer, timestamp);
CREATE FUNCTION public.fn_ficha_paciente (p_id_paciente integer, p_id_nutricionista integer, p_fecha_hora_cita timestamp DEFAULT NULL)
	RETURNS jsonb
	LANGUAGE plpgsql
	VOLATILE
AS $function$
DECLARE
	-- Topes: cuántos registros trae la ficha. Cada registro entra entero, y los textos van
	-- completos.
	c_max_antropometrias  CONSTANT integer  := 2;     -- mediciones, de la más reciente a la más antigua
	c_max_rechazos        CONSTANT integer  := 10;    -- alimentos rechazados, los más recientes

	-- Reglas de las citas.
	c_estados_atencion    CONSTANT text[]   := ARRAY['Reservada', 'Completada'];  -- las que cuentan como atención (la lista de la API)
	c_margen_cita_actual  CONSTANT interval := interval '1 hour';                 -- sin cita del pedido, la actual empieza desde 1 h antes de ahora (la misma hora que c_despues en fn_citas_ventana_resumen)

	v_ahora    timestamp;  -- hora civil de Chile, como cita.fecha_hora
	v_hoy      date;       -- fecha de Chile, para la edad
	v_corte    timestamp;  -- desde aquí, la cita actual; antes, la última
	v_paciente jsonb;
	v_ficha    jsonb;
BEGIN
	v_ahora := clock_timestamp() AT TIME ZONE 'America/Santiago';
	v_hoy   := v_ahora::date;
	-- Con la cita del pedido, el corte es esa cita, aunque el pedido se tome tarde. Sin
	-- cita, 1 h antes de ahora.
	v_corte := COALESCE(p_fecha_hora_cita, v_ahora - c_margen_cita_actual);

	-- paciente, obligatoria: sin paciente no hay ficha. Bajo los 2 años la edad va en
	-- meses. Un texto vacío cuenta como sin dato.
	SELECT jsonb_strip_nulls(jsonb_build_object(
	           'edad',                    CASE WHEN extract(year FROM e.edad) >= 2
	                                           THEN extract(year FROM e.edad)::integer END,
	           'edad_meses',              CASE WHEN extract(year FROM e.edad) < 2
	                                           THEN (extract(year FROM e.edad) * 12 + extract(month FROM e.edad))::integer END,
	           'sexo',                    p.sexo,
	           'embarazo',                CASE WHEN upper(p.condicion_embarazo) = 'S' THEN true END,
	           'semana_gestacion',        CASE WHEN upper(p.condicion_embarazo) = 'S' THEN p.semana_gestacion END,
	           'ocupacion',               NULLIF(btrim(p.ocupacion), ''),
	           'horario_laboral',         NULLIF(btrim(p.horario_laboral), ''),
	           'conviviente',             NULLIF(btrim(p.conviviente), ''),
	           'etapa_cambio',            NULLIF(btrim(p.etapa_cambio_psicologico), ''),
	           'actividad_fisica',        naf.descripcion,
	           'factor_patologico',       fp.descripcion,
	           'antecedentes_morbidos',   NULLIF(btrim(p.antecedentes_morbidos), ''),
	           'antecedentes_familiares', NULLIF(btrim(p.antecedentes_familiares), ''),
	           'medicamentos',            NULLIF(btrim(p.medicamentos_actuales), ''),
	           'cirugias',                NULLIF(btrim(p.cirugias), ''),
	           'digestion',               NULLIF(btrim(p.digestion), ''),
	           'diuresis',                NULLIF(btrim(p.diuresis), ''),
	           'apetito',                 NULLIF(btrim(p.apetito), ''),
	           'sintomas',                to_jsonb(NULLIF(array_remove(ARRAY[
	                                          CASE WHEN p.reflujo   THEN 'reflujo'   END,
	                                          CASE WHEN p.acidez    THEN 'acidez'    END,
	                                          CASE WHEN p.hinchazon THEN 'hinchazón' END,
	                                          CASE WHEN p.vomitos   THEN 'vómitos'   END,
	                                          CASE WHEN p.nauseas   THEN 'náuseas'   END,
	                                          CASE WHEN p.cefalea   THEN 'cefalea'   END,
	                                          CASE WHEN p.mareos    THEN 'mareos'    END,
	                                          CASE WHEN p.tinnitus  THEN 'tinnitus'  END,
	                                          CASE WHEN p.calambres THEN 'calambres' END,
	                                          CASE WHEN p.ansiedad  THEN 'ansiedad'  END], NULL), '{}')),
	           'preferencias',            NULLIF(btrim(p.preferencias), ''),
	           'notas',                   NULLIF(btrim(p.notas_varias), '')))
	  INTO v_paciente
	  FROM public.paciente p
	 CROSS JOIN LATERAL (SELECT age(v_hoy::timestamp, p.fecha_nacimiento::timestamp) AS edad) e
	  LEFT JOIN public.nivel_actividad_fisica naf ON naf.id_actividad_fisica = p.id_actividad_fisica
	  LEFT JOIN public.factor_patologico fp ON fp.id_factor_patologico = p.id_factor_patologico
	 WHERE p.id_paciente = p_id_paciente;

	IF v_paciente IS NULL THEN
		RETURN NULL;
	END IF;
	v_ficha := jsonb_build_object('paciente', v_paciente);

	-- rechazos: los más recientes, hasta el tope. La condición y la lista usan el mismo
	-- JOIN, porque alimento_rechazo.id_alimento no tiene FK hacia alimento.
	IF EXISTS (SELECT 1
	             FROM public.alimento_rechazo ar
	             JOIN public.alimento a ON a.id_alimento = ar.id_alimento
	            WHERE ar.paciente_id_paciente = p_id_paciente) THEN
		v_ficha := v_ficha || jsonb_build_object('rechazos', (
			SELECT jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
			           'alimento', r.nombre_alimento,
			           'motivo',   NULLIF(btrim(r.motivo_rechazo), '')))
			       ORDER BY r.id_alimento_rechazado DESC)
			  FROM (SELECT ar.id_alimento_rechazado, a.nombre_alimento, ar.motivo_rechazo
			          FROM public.alimento_rechazo ar
			          JOIN public.alimento a ON a.id_alimento = ar.id_alimento
			         WHERE ar.paciente_id_paciente = p_id_paciente
			         ORDER BY ar.id_alimento_rechazado DESC
			         LIMIT c_max_rechazos) r));
	END IF;

	-- cita_actual: con la cita del pedido, esa, mientras siga siendo una atención (si se
	-- canceló, no hay cita actual). Sin cita, la primera atención con este nutricionista
	-- desde 1 h antes de ahora: así, un resumen pedido durante la consulta no la toma como
	-- la última.
	IF EXISTS (SELECT 1
	             FROM public.cita c
	            WHERE c.paciente_id_paciente = p_id_paciente
	              AND c.nutricionista_id_nutricionista = p_id_nutricionista
	              AND c.estado = ANY (c_estados_atencion)
	              AND c.fecha_hora >= v_corte
	              AND (p_fecha_hora_cita IS NULL OR c.fecha_hora = p_fecha_hora_cita)) THEN
		v_ficha := v_ficha || jsonb_build_object('cita_actual', (
			SELECT jsonb_strip_nulls(jsonb_build_object(
			           'fecha_hora', to_char(c.fecha_hora, 'YYYY-MM-DD"T"HH24:MI'),
			           'motivo',     NULLIF(btrim(c.motivo_consulta), '')))
			  FROM public.cita c
			 WHERE c.paciente_id_paciente = p_id_paciente
			   AND c.nutricionista_id_nutricionista = p_id_nutricionista
			   AND c.estado = ANY (c_estados_atencion)
			   AND c.fecha_hora >= v_corte
			   AND (p_fecha_hora_cita IS NULL OR c.fecha_hora = p_fecha_hora_cita)
			 ORDER BY c.fecha_hora
			 LIMIT 1));
	END IF;

	-- ultima_cita: la atención más reciente con este nutricionista antes del corte, es
	-- decir, antes de la cita del pedido o, sin ella, antes de 1 h atrás.
	IF EXISTS (SELECT 1
	             FROM public.cita c
	            WHERE c.paciente_id_paciente = p_id_paciente
	              AND c.nutricionista_id_nutricionista = p_id_nutricionista
	              AND c.estado = ANY (c_estados_atencion)
	              AND c.fecha_hora < v_corte) THEN
		v_ficha := v_ficha || jsonb_build_object('ultima_cita', (
			SELECT jsonb_strip_nulls(jsonb_build_object(
			           'fecha_hora', to_char(c.fecha_hora, 'YYYY-MM-DD"T"HH24:MI'),
			           'estado',     c.estado,
			           'motivo',     NULLIF(btrim(c.motivo_consulta), ''),
			           'notas',      NULLIF(btrim(c.notas), '')))
			  FROM public.cita c
			 WHERE c.paciente_id_paciente = p_id_paciente
			   AND c.nutricionista_id_nutricionista = p_id_nutricionista
			   AND c.estado = ANY (c_estados_atencion)
			   AND c.fecha_hora < v_corte
			 ORDER BY c.fecha_hora DESC
			 LIMIT 1));
	END IF;

	-- antropometria: las últimas mediciones, hasta el tope. Lo medido va tal cual y lo
	-- calculado, redondeado. Hay un solo cálculo por medición (calculo_antropometria__idx);
	-- los diagnósticos pueden ser varios y van unidos.
	IF EXISTS (SELECT 1
	             FROM public.antropometria a
	            WHERE a.paciente_id_paciente = p_id_paciente) THEN
		v_ficha := v_ficha || jsonb_build_object('antropometria', (
			SELECT jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
			           'fecha',         to_char(m.fecha, 'YYYY-MM-DD'),
			           'peso_kg',       m.peso_kg,
			           'talla_cm',      m.talla_cm,
			           'cintura_cm',    m.circunferencia_cintura_cm,
			           'imc',           round(m.imc, 1),
			           'cintura_talla', round(m.indice_cintura_talla, 2),
			           'porc_grasa',    round(m.porc_grasa, 1),
			           'diagnostico',   m.diagnostico))
			       ORDER BY m.fecha DESC)
			  FROM (SELECT a.fecha, a.peso_kg, a.talla_cm, a.circunferencia_cintura_cm,
			               ca.imc, ca.indice_cintura_talla, ca.porc_grasa,
			               (SELECT string_agg(d.descripcion, ', ' ORDER BY da.id_diagnostico_antropometria)
			                  FROM public.diagnostico_antropometria da
			                  JOIN public.diagnostico d ON d.id_diagnostico = da.diagnostico_id_diagnostico
			                 WHERE da.id_calculos_antropometria = ca.id_calculos_antropometria
			                   AND da.antropometria_fecha = ca.antropometria_fecha) AS diagnostico
			          FROM public.antropometria a
			          LEFT JOIN public.calculo_antropometria ca
			                 ON ca.antropometria_id_paciente = a.paciente_id_paciente
			                AND ca.antropometria_fecha = a.fecha
			         WHERE a.paciente_id_paciente = p_id_paciente
			         ORDER BY a.fecha DESC
			         LIMIT c_max_antropometrias) m));
	END IF;

	RETURN v_ficha;
END
$function$;
ALTER FUNCTION public.fn_ficha_paciente(integer, integer, timestamp) OWNER TO postgres;

COMMENT ON FUNCTION public.fn_ficha_paciente(integer, integer, timestamp) IS E'Ficha del paciente para el resumen de la consulta, en JSON: una clave por sección (paciente, rechazos, cita_actual, ultima_cita y antropometria), solo las que tienen datos y sin campos vacíos. NULL si el paciente no existe. Las citas son solo las del nutricionista indicado. Con p_fecha_hora_cita (la cita del pedido), la cita actual es esa, si sigue siendo una atención, y la última es la atención anterior a ella; sin ella (NULL, el valor por defecto), la actual es la primera atención desde 1 h antes de ahora. No trae datos que identifiquen al paciente. Los textos van completos, nunca cortados; los topes del inicio limitan solo cuántas mediciones y rechazos entran, siempre enteros. La usa fn_tomar_resumen_paciente; también se puede correr sola, con dos argumentos, para leer lo que recibe el modelo.';


-- -----------------------------------------------------------------------------
-- 5. Las funciones de la cola que cambian
--
-- Las llama la API, con las mismas entradas y salidas de la 08, salvo la columna nueva al
-- final de fn_ultimo_resumen_paciente. #variable_conflict use_column: en las consultas,
-- un nombre como estado es la columna de la tabla, no la columna de salida de la función.
-- -----------------------------------------------------------------------------

-- 5.1 Pedir: lo llama la Web, por la API, cuando el nutricionista pulsa el botón. Lo nuevo
--     es la cita: si el par tiene una en la ventana, el pedido la guarda, y así
--     fn_encolar_resumenes_citas no repite el resumen de una cita que el nutricionista ya
--     pidió. Fuera de la ventana, el pedido va sin cita.
DROP FUNCTION IF EXISTS public.fn_pedir_resumen_paciente(integer, integer);
CREATE FUNCTION public.fn_pedir_resumen_paciente (p_id_paciente integer, p_id_nutricionista integer)
	RETURNS TABLE (id_paciente_resumen integer, estado character varying, nuevo boolean)
	LANGUAGE plpgsql
	VOLATILE
AS $function$
#variable_conflict use_column
DECLARE
	c_plazo_en_curso CONSTANT interval := interval '5 minutes';  -- después, un pedido en curso se da por colgado

	v_cita timestamp;  -- la cita del pedido; NULL si no hay una en la ventana
BEGIN
	IF NOT EXISTS (SELECT 1 FROM public.paciente p WHERE p.id_paciente = p_id_paciente) THEN
		RETURN;
	END IF;

	-- Un pedido en curso por más del plazo quedó colgado (el proceso local se cerró o no
	-- respondió): se cierra como fallido, para abrir otro.
	UPDATE public.paciente_resumen pr
	   SET estado = 'fallido',
	       codigo_falla = 'tiempo_agotado',
	       mensaje_falla = format('El proceso local no devolvió el resumen en %s min.',
	                              (extract(epoch FROM c_plazo_en_curso) / 60)::integer),
	       fecha_fin = CURRENT_TIMESTAMP
	 WHERE pr.id_paciente = p_id_paciente
	   AND pr.id_nutricionista = p_id_nutricionista
	   AND pr.estado = 'en_curso'
	   AND pr.fecha_inicio < CURRENT_TIMESTAMP - c_plazo_en_curso;

	-- La cita del pedido: la primera de este par en la ventana. Si no hay, el pedido va sin
	-- cita.
	SELECT v.fecha_hora_cita
	  INTO v_cita
	  FROM public.fn_citas_ventana_resumen() v
	 WHERE v.id_paciente = p_id_paciente
	   AND v.id_nutricionista = p_id_nutricionista
	 ORDER BY v.fecha_hora_cita
	 LIMIT 1;

	-- Si no hay un pedido abierto, se crea; si hay uno, se devuelve ese, sin cambiarle la
	-- cita. Con dos clics a la vez, idx_uniq_paciente_resumen_abierto deja pasar un solo
	-- INSERT y el otro no inserta nada. Si el pedido abierto se cerró entre las dos
	-- consultas, se vuelve a intentar.
	LOOP
		INSERT INTO public.paciente_resumen AS pr (id_paciente, id_nutricionista, fecha_hora_cita)
		VALUES (p_id_paciente, p_id_nutricionista, v_cita)
		ON CONFLICT DO NOTHING
		RETURNING pr.id_paciente_resumen, pr.estado
		     INTO id_paciente_resumen, estado;
		IF FOUND THEN
			nuevo := true;
			RETURN NEXT;
			RETURN;
		END IF;

		SELECT pr.id_paciente_resumen, pr.estado
		  INTO id_paciente_resumen, estado
		  FROM public.paciente_resumen pr
		 WHERE pr.id_paciente = p_id_paciente
		   AND pr.id_nutricionista = p_id_nutricionista
		   AND pr.estado IN ('en_cola', 'en_curso');
		IF FOUND THEN
			nuevo := false;
			RETURN NEXT;
			RETURN;
		END IF;
	END LOOP;
END
$function$;
ALTER FUNCTION public.fn_pedir_resumen_paciente(integer, integer) OWNER TO postgres;

COMMENT ON FUNCTION public.fn_pedir_resumen_paciente(integer, integer) IS E'Pide un resumen del paciente para el nutricionista. Si ya hay un pedido abierto (en_cola o en_curso), lo devuelve con nuevo = false, sin cambiarle la cita; si no, crea uno en_cola con nuevo = true, con la primera cita del par en la ventana (fn_citas_ventana_resumen), o sin cita si no hay ninguna. Antes cierra como fallido (tiempo_agotado) un pedido en_curso de ese par con más de 5 min. 0 filas si el paciente no existe. No revisa que el nutricionista atienda al paciente: eso lo hace la API.';

-- 5.2 Tomar: lo llama el proceso local, por la API, cuando la GPU está libre. Lo nuevo es
--     que le pasa a la ficha la cita del pedido.
DROP FUNCTION IF EXISTS public.fn_tomar_resumen_paciente();
CREATE FUNCTION public.fn_tomar_resumen_paciente ()
	RETURNS TABLE (id_paciente_resumen integer, ficha jsonb)
	LANGUAGE plpgsql
	VOLATILE
AS $function$
#variable_conflict use_column
DECLARE
	v_id            integer;
	v_paciente      integer;
	v_nutricionista integer;
	v_cita          timestamp;
	v_ficha         jsonb;
	v_error         text;
BEGIN
	-- El pedido más antiguo en cola. Con SKIP LOCKED, dos tomas a la vez no se llevan el
	-- mismo.
	SELECT pr.id_paciente_resumen, pr.id_paciente, pr.id_nutricionista, pr.fecha_hora_cita
	  INTO v_id, v_paciente, v_nutricionista, v_cita
	  FROM public.paciente_resumen pr
	 WHERE pr.estado = 'en_cola'
	 ORDER BY pr.fecha_pedido, pr.id_paciente_resumen
	 LIMIT 1
	 FOR UPDATE SKIP LOCKED;
	IF NOT FOUND THEN
		RETURN;
	END IF;

	-- La ficha se arma ahora, con los datos de este momento y la cita del pedido, y viaja
	-- en la respuesta.
	BEGIN
		v_ficha := public.fn_ficha_paciente(v_paciente, v_nutricionista, v_cita);
		IF v_ficha IS NULL THEN
			RAISE EXCEPTION 'el paciente no existe';
		END IF;
	EXCEPTION WHEN OTHERS THEN
		v_error := SQLERRM;
	END;

	-- Si la ficha falla, el pedido queda fallido. Si no, volvería a fallar en cada toma y
	-- trabaría la cola.
	IF v_error IS NOT NULL THEN
		UPDATE public.paciente_resumen pr
		   SET estado = 'fallido',
		       codigo_falla = 'error_ficha',
		       mensaje_falla = left('No se pudo armar la ficha: ' || v_error, 300),
		       fecha_inicio = CURRENT_TIMESTAMP,
		       fecha_fin = CURRENT_TIMESTAMP
		 WHERE pr.id_paciente_resumen = v_id;
		RETURN;
	END IF;

	UPDATE public.paciente_resumen pr
	   SET estado = 'en_curso',
	       fecha_inicio = CURRENT_TIMESTAMP
	 WHERE pr.id_paciente_resumen = v_id;

	id_paciente_resumen := v_id;
	ficha := v_ficha;
	RETURN NEXT;
END
$function$;
ALTER FUNCTION public.fn_tomar_resumen_paciente() OWNER TO postgres;

COMMENT ON FUNCTION public.fn_tomar_resumen_paciente() IS E'Toma el pedido más antiguo en_cola (FOR UPDATE SKIP LOCKED), lo pasa a en_curso y devuelve su id con la ficha (fn_ficha_paciente, con la cita del pedido). 0 filas si la cola está vacía. Si armar la ficha falla, el pedido queda fallido (error_ficha) y devuelve 0 filas. No revisa los turnos de la GPU: eso lo hace la API antes de llamarla.';

-- 5.3 El último: lo llama la Web, por la API, para el modal. Lo nuevo es
--     fecha_hora_cita_texto, al final: la cita del resumen que se muestra, para que la Web
--     diga para qué cita es (Paso 7). Va como texto, en hora civil y sin zona, como las
--     citas en la ficha: la API entrega con Z los timestamp de esta función, y una hora
--     civil quedaría corrida.
DROP FUNCTION IF EXISTS public.fn_ultimo_resumen_paciente(integer, integer);
CREATE FUNCTION public.fn_ultimo_resumen_paciente (p_id_paciente integer, p_id_nutricionista integer)
	RETURNS TABLE (
		id_paciente_resumen integer,
		estado character varying,
		fecha_pedido timestamp,
		codigo_falla character varying,
		mensaje_falla text,
		texto text,
		modelo character varying,
		version_prompt character varying,
		fecha_texto timestamp,
		fecha_hora_cita_texto text)
	LANGUAGE plpgsql
	STABLE
AS $function$
#variable_conflict use_column
BEGIN
	-- El estado es el del último pedido; el texto y su cita, los del último listo, que puede
	-- ser de un pedido anterior. Así, un pedido nuevo en curso o fallido no oculta el
	-- resumen anterior.
	RETURN QUERY
	SELECT u.id_paciente_resumen, u.estado, u.fecha_pedido, u.codigo_falla, u.mensaje_falla,
	       l.texto, l.modelo, l.version_prompt, l.fecha_fin,
	       to_char(l.fecha_hora_cita, 'YYYY-MM-DD"T"HH24:MI')
	  FROM (SELECT pr.id_paciente_resumen, pr.estado, pr.fecha_pedido, pr.codigo_falla, pr.mensaje_falla
	          FROM public.paciente_resumen pr
	         WHERE pr.id_paciente = p_id_paciente
	           AND pr.id_nutricionista = p_id_nutricionista
	         ORDER BY pr.id_paciente_resumen DESC
	         LIMIT 1) u
	  LEFT JOIN LATERAL (
	        SELECT pl.texto, pl.modelo, pl.version_prompt, pl.fecha_fin, pl.fecha_hora_cita
	          FROM public.paciente_resumen pl
	         WHERE pl.id_paciente = p_id_paciente
	           AND pl.id_nutricionista = p_id_nutricionista
	           AND pl.estado = 'listo'
	         ORDER BY pl.id_paciente_resumen DESC
	         LIMIT 1) l ON true;
END
$function$;
ALTER FUNCTION public.fn_ultimo_resumen_paciente(integer, integer) OWNER TO postgres;

COMMENT ON FUNCTION public.fn_ultimo_resumen_paciente(integer, integer) IS E'Lo que muestra el modal: el estado, la fecha y la falla del último pedido del paciente y el nutricionista, y el texto, el modelo, la versión del prompt, la fecha (fecha_texto) y la cita (fecha_hora_cita_texto) del último listo, que puede ser de un pedido anterior. fecha_pedido y fecha_texto son instantes en UTC; fecha_hora_cita_texto es texto YYYY-MM-DDTHH:MI en hora civil de Chile, o NULL si ese resumen no tiene cita. 0 filas si nunca se pidió.';


COMMIT;


-- =============================================================================
-- Verificación. Correr después del COMMIT, de a una consulta (en pgAdmin, se
-- selecciona y F5). No modifican nada.
-- =============================================================================

-- La columna nueva: fecha_hora_cita, timestamp without time zone, admite NULL (YES).
-- SELECT column_name, data_type, is_nullable
--   FROM information_schema.columns
--  WHERE table_schema = 'public' AND table_name = 'paciente_resumen' AND column_name = 'fecha_hora_cita';

-- La FK: debe terminar en ON DELETE SET NULL (fecha_hora_cita).
-- SELECT conname, pg_get_constraintdef(oid)
--   FROM pg_constraint
--  WHERE conrelid = 'public.paciente_resumen'::regclass AND conname = 'paciente_resumen_cita_fk';

-- El índice: idx_paciente_resumen_cita, con WHERE (fecha_hora_cita IS NOT NULL).
-- SELECT indexname, indexdef FROM pg_indexes
--  WHERE schemaname = 'public' AND tablename = 'paciente_resumen' AND indexname = 'idx_paciente_resumen_cita';

-- Funciones: 7, con su entrada y su salida. fn_ficha_paciente aparece una sola vez, con
-- p_fecha_hora_cita timestamp without time zone DEFAULT NULL.
-- SELECT p.proname, pg_get_function_arguments(p.oid) AS entrada, pg_get_function_result(p.oid) AS salida
--   FROM pg_proc p
--   JOIN pg_namespace n ON n.oid = p.pronamespace
--  WHERE n.nspname = 'public'
--    AND p.proname IN ('fn_ficha_paciente', 'fn_pedir_resumen_paciente', 'fn_tomar_resumen_paciente',
--                      'fn_devolver_resumen_paciente', 'fn_ultimo_resumen_paciente',
--                      'fn_citas_ventana_resumen', 'fn_encolar_resumenes_citas')
--  ORDER BY p.proname;

-- Cuántas citas hay: fn_citas_ventana_resumen las recorre todas en cada llamada.
-- SELECT count(*) FROM public.cita;

-- Qué hay en la ventana ahora. No cambia nada.
-- SELECT * FROM public.fn_citas_ventana_resumen();

-- La ficha del paciente de prueba, con dos argumentos, como antes.
-- SELECT jsonb_pretty(public.fn_ficha_paciente(48, 1));


-- =============================================================================
-- Reversión. Solo si hay que deshacer la migración completa.
--
-- Son dos pasos, uno después del otro y con el proceso local detenido: entre los dos,
-- pedir, tomar y el último fallan.
--
-- 1. Quitar lo de la 09. Los pedidos quedan, sin su cita.
-- BEGIN;
-- DROP FUNCTION IF EXISTS public.fn_encolar_resumenes_citas();
-- DROP FUNCTION IF EXISTS public.fn_citas_ventana_resumen();
-- DROP FUNCTION IF EXISTS public.fn_ficha_paciente(integer, integer, timestamp);
-- ALTER TABLE public.paciente_resumen DROP COLUMN IF EXISTS fecha_hora_cita;  -- se lleva la FK y el índice
-- COMMIT;
--
-- 2. Aplicar de nuevo la migración 08 completa: vuelve a crear fn_ficha_paciente con dos
--    argumentos y las cuatro funciones de la cola como en el Paso 1. No borra pedidos.
-- =============================================================================
