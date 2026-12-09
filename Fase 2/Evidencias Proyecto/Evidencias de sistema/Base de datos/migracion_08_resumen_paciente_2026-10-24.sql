-- =============================================================================
-- Migración 08: resumen del paciente para la consulta  (2026-10-24)
-- Paso 1 · BD de ../propuesta-resumen-paciente.md (iteración 1, el MVP)
--
-- Qué hace:
--   1. paciente_resumen              -> tabla nueva: los pedidos de resumen, uno por
--                                       fila, que quedan como historial
--   2. fn_ficha_paciente             -> la ficha del paciente en JSON, que lee el modelo
--   3. fn_pedir_resumen_paciente     -> la cola: pedir, tomar, devolver y leer el último
--      fn_tomar_resumen_paciente
--      fn_devolver_resumen_paciente
--      fn_ultimo_resumen_paciente
--
-- Qué NO hace:
--   - No cambia ninguna tabla existente.
--   - No guarda los datos del paciente: la ficha se arma en la toma y viaja en la
--     respuesta de la API.
--   - No revisa los turnos de la GPU (no entregar trabajo si hay relecturas o resúmenes
--     de exámenes pendientes). Eso lo hace la API, en el Paso 2.
--   - No reintenta: un pedido que falla queda fallido, y para otro resumen se pide de
--     nuevo.
--
-- Convenciones: las de las migraciones 02, 04 y 05 (español, snake_case, PK id_<x> con
-- secuencia independiente, timestamp sin zona horaria, índices con FILLFACTOR = 90, sin
-- triggers). A diferencia de la 05, la cola va en funciones fn_*, la convención de la API
-- para módulos nuevos, y el estado va en un CHECK (ver la sección 1).
--
-- Hora (../Plan-zona-horaria-NutriLink.md): los instantes (pedido, inicio y fin) van en
-- UTC, con CURRENT_TIMESTAMP. «Ahora» y la edad se calculan en hora de Chile.
--
-- Se ejecuta completa en la herramienta de consultas de pgAdmin (F5) o con psql. Es
-- idempotente y va en una transacción: si algo falla, no queda nada a medias.
-- =============================================================================

BEGIN;


-- -----------------------------------------------------------------------------
-- 1. Tabla paciente_resumen
--
-- Un pedido por fila: quién lo pidió, de qué paciente, en qué estado está y su
-- resultado. Nunca los datos del paciente. Los pedidos cerrados quedan como historial.
--
-- El estado va en un CHECK y no en un catálogo como examen_estado_resumen: las
-- funciones de la cola están en la base y usan los códigos tal cual, los cuatro estados
-- son fijos (no hay reintentos) y el texto que ve el nutricionista lo pone la Web. Los
-- códigos son los mismos del resumen de exámenes.
-- -----------------------------------------------------------------------------

CREATE SEQUENCE IF NOT EXISTS public.paciente_resumen_id_paciente_resumen_seq
	INCREMENT BY 1
	MINVALUE 1
	MAXVALUE 2147483647
	START WITH 1
	CACHE 1
	NO CYCLE
	OWNED BY NONE;
ALTER SEQUENCE public.paciente_resumen_id_paciente_resumen_seq OWNER TO postgres;

CREATE TABLE IF NOT EXISTS public.paciente_resumen (
	id_paciente_resumen integer NOT NULL DEFAULT nextval('public.paciente_resumen_id_paciente_resumen_seq'::regclass),
	id_paciente integer NOT NULL,
	id_nutricionista integer NOT NULL,
	estado character varying(20) NOT NULL DEFAULT 'en_cola',
	texto text,
	modelo character varying(50),
	version_prompt character varying(20),
	codigo_falla character varying(40),
	mensaje_falla text,
	fecha_pedido timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
	fecha_inicio timestamp,
	fecha_fin timestamp
);
ALTER TABLE public.paciente_resumen OWNER TO postgres;

COMMENT ON TABLE public.paciente_resumen IS E'Pedidos del resumen del paciente para la consulta, generado por un LLM local en el PC. Un pedido por fila; los cerrados quedan como historial. Guarda solo el pedido y su resultado: la ficha se arma en la toma (fn_ficha_paciente) y no se guarda. Solo lo ve quien lo pidió.\n- en_cola: espera al proceso local.\n- en_curso: el proceso local lo está generando.\n- listo: tiene texto. Final.\n- fallido: no se pudo generar; el motivo va en codigo_falla y mensaje_falla. Final.';
COMMENT ON COLUMN public.paciente_resumen.id_paciente IS E'Paciente del resumen.';
COMMENT ON COLUMN public.paciente_resumen.id_nutricionista IS E'Nutricionista que pidió el resumen. La ficha trae solo sus citas. Hay un solo pedido abierto (en_cola o en_curso) por paciente y nutricionista (idx_uniq_paciente_resumen_abierto).';
COMMENT ON COLUMN public.paciente_resumen.estado IS E'en_cola, en_curso, listo o fallido. Los mismos códigos de examen_estado_resumen.';
COMMENT ON COLUMN public.paciente_resumen.texto IS E'Texto plano del resumen, tal como lo devolvió el proceso local después de validarlo. Solo en listo. Hasta 1500 caracteres (char_length); el mínimo (40) lo revisan el proceso local y la API. La Web lo muestra como texto, nunca como HTML.';
COMMENT ON COLUMN public.paciente_resumen.modelo IS E'Modelo del LLM que generó el resumen, por ejemplo qwen3:8b. Obligatorio en listo.';
COMMENT ON COLUMN public.paciente_resumen.version_prompt IS E'Versión del prompt (prompt.toml del proceso local). Obligatoria en listo.';
COMMENT ON COLUMN public.paciente_resumen.codigo_falla IS E'Código de la falla: el del proceso local, o tiempo_agotado y error_ficha, que escribe la base. Minúsculas, números y guion bajo. Solo y siempre en fallido.';
COMMENT ON COLUMN public.paciente_resumen.mensaje_falla IS E'Mensaje de la falla, de 1 a 300 caracteres. Va junto con el código. No trae datos que identifiquen al paciente.';
COMMENT ON COLUMN public.paciente_resumen.fecha_pedido IS E'Cuándo se pidió (instante en UTC). Ordena la cola.';
COMMENT ON COLUMN public.paciente_resumen.fecha_inicio IS E'Cuándo se tomó (instante en UTC). Sirve para detectar un pedido colgado: en_curso por más de 5 min.';
COMMENT ON COLUMN public.paciente_resumen.fecha_fin IS E'Cuándo se cerró, como listo o como fallido (instante en UTC).';

ALTER TABLE public.paciente_resumen DROP CONSTRAINT IF EXISTS paciente_resumen_pkey CASCADE;
ALTER TABLE public.paciente_resumen ADD CONSTRAINT paciente_resumen_pkey PRIMARY KEY (id_paciente_resumen);

-- 1.1 Los pedidos se van con su paciente y con su nutricionista, como las citas.
ALTER TABLE public.paciente_resumen DROP CONSTRAINT IF EXISTS paciente_resumen_paciente_fk CASCADE;
ALTER TABLE public.paciente_resumen ADD CONSTRAINT paciente_resumen_paciente_fk FOREIGN KEY (id_paciente)
REFERENCES public.paciente (id_paciente) MATCH SIMPLE
ON DELETE CASCADE ON UPDATE NO ACTION;

ALTER TABLE public.paciente_resumen DROP CONSTRAINT IF EXISTS paciente_resumen_nutricionista_fk CASCADE;
ALTER TABLE public.paciente_resumen ADD CONSTRAINT paciente_resumen_nutricionista_fk FOREIGN KEY (id_nutricionista)
REFERENCES public.nutricionista (id_nutricionista) MATCH SIMPLE
ON DELETE CASCADE ON UPDATE NO ACTION;

-- 1.2 Los cuatro estados.
ALTER TABLE public.paciente_resumen DROP CONSTRAINT IF EXISTS ck_paciente_resumen_estado CASCADE;
ALTER TABLE public.paciente_resumen ADD CONSTRAINT ck_paciente_resumen_estado
CHECK (estado IN ('en_cola', 'en_curso', 'listo', 'fallido'));

-- 1.3 Las fechas siguen al estado. En cola no tiene inicio ni fin. En curso tiene inicio,
--     sin el que no se podría detectar un pedido colgado, y todavía no tiene fin. Listo y
--     fallido tienen las dos.
ALTER TABLE public.paciente_resumen DROP CONSTRAINT IF EXISTS ck_paciente_resumen_fechas_por_estado CASCADE;
ALTER TABLE public.paciente_resumen ADD CONSTRAINT ck_paciente_resumen_fechas_por_estado
CHECK ((estado = 'en_cola' AND fecha_inicio IS NULL AND fecha_fin IS NULL)
	OR (estado = 'en_curso' AND fecha_inicio IS NOT NULL AND fecha_fin IS NULL)
	OR (estado IN ('listo', 'fallido') AND fecha_inicio IS NOT NULL AND fecha_fin IS NOT NULL));

-- 1.4 El fin, si está, no es anterior al inicio.
ALTER TABLE public.paciente_resumen DROP CONSTRAINT IF EXISTS ck_paciente_resumen_fechas_orden CASCADE;
ALTER TABLE public.paciente_resumen ADD CONSTRAINT ck_paciente_resumen_fechas_orden
CHECK (fecha_inicio IS NULL OR fecha_fin IS NULL OR fecha_fin >= fecha_inicio);

-- 1.5 Un pedido listo tiene texto, y solo uno listo lo tiene: un resumen que no pasó la
--     validación no se guarda.
ALTER TABLE public.paciente_resumen DROP CONSTRAINT IF EXISTS ck_paciente_resumen_texto_solo_listo CASCADE;
ALTER TABLE public.paciente_resumen ADD CONSTRAINT ck_paciente_resumen_texto_solo_listo
CHECK ((estado = 'listo' AND texto IS NOT NULL)
	OR (estado <> 'listo' AND texto IS NULL));

-- 1.6 El texto tiene al menos un carácter visible y no pasa de 1500 (char_length), el
--     largo que muestra la Web. El mínimo de 40 lo revisan el proceso local y la API, para
--     que cambiarlo no pida una migración.
ALTER TABLE public.paciente_resumen DROP CONSTRAINT IF EXISTS ck_paciente_resumen_texto_largo CASCADE;
ALTER TABLE public.paciente_resumen ADD CONSTRAINT ck_paciente_resumen_texto_largo
CHECK (texto IS NULL OR (texto ~ '[^[:space:]]' AND char_length(texto) <= 1500));

-- 1.7 Un pedido listo dice con qué modelo y con qué prompt se hizo.
ALTER TABLE public.paciente_resumen DROP CONSTRAINT IF EXISTS ck_paciente_resumen_listo_con_modelo CASCADE;
ALTER TABLE public.paciente_resumen ADD CONSTRAINT ck_paciente_resumen_listo_con_modelo
CHECK (estado <> 'listo' OR (modelo IS NOT NULL AND version_prompt IS NOT NULL));

-- 1.8 Un pedido fallido tiene su código de falla, y solo uno fallido lo tiene. Como no
--     hay reintentos, un pedido en cola nunca arrastra una falla anterior.
ALTER TABLE public.paciente_resumen DROP CONSTRAINT IF EXISTS ck_paciente_resumen_falla_solo_fallido CASCADE;
ALTER TABLE public.paciente_resumen ADD CONSTRAINT ck_paciente_resumen_falla_solo_fallido
CHECK ((estado = 'fallido' AND codigo_falla IS NOT NULL)
	OR (estado <> 'fallido' AND codigo_falla IS NULL));

-- 1.9 El código y el mensaje de la falla van juntos.
ALTER TABLE public.paciente_resumen DROP CONSTRAINT IF EXISTS ck_paciente_resumen_falla_completa CASCADE;
ALTER TABLE public.paciente_resumen ADD CONSTRAINT ck_paciente_resumen_falla_completa
CHECK (num_nonnulls(codigo_falla, mensaje_falla) IN (0, 2));

-- 1.10 El código tiene el formato del contrato de errores del worker: minúsculas,
--      números y guion bajo, empieza con letra y tiene hasta 40 caracteres (el largo lo
--      pone el tipo). No se enumeran los códigos, para que uno nuevo no pida una
--      migración.
ALTER TABLE public.paciente_resumen DROP CONSTRAINT IF EXISTS ck_paciente_resumen_codigo_falla_formato CASCADE;
ALTER TABLE public.paciente_resumen ADD CONSTRAINT ck_paciente_resumen_codigo_falla_formato
CHECK (codigo_falla IS NULL OR codigo_falla ~ '^[a-z][a-z0-9_]*$');

-- 1.11 El mensaje, de 1 a 300 caracteres y con al menos uno visible.
ALTER TABLE public.paciente_resumen DROP CONSTRAINT IF EXISTS ck_paciente_resumen_mensaje_falla_largo CASCADE;
ALTER TABLE public.paciente_resumen ADD CONSTRAINT ck_paciente_resumen_mensaje_falla_largo
CHECK (mensaje_falla IS NULL OR (mensaje_falla ~ '[^[:space:]]' AND char_length(mensaje_falla) <= 300));

-- 1.12 Un solo pedido abierto (en cola o en curso) por paciente y nutricionista. Con un
--      segundo clic, fn_pedir_resumen_paciente devuelve el pedido abierto en vez de
--      crear otro.
CREATE UNIQUE INDEX IF NOT EXISTS idx_uniq_paciente_resumen_abierto ON public.paciente_resumen
USING btree
(
	id_paciente,
	id_nutricionista
)
WITH (FILLFACTOR = 90)
WHERE estado IN ('en_cola', 'en_curso');

-- 1.13 Cola: por estado y del pedido más antiguo al más nuevo.
CREATE INDEX IF NOT EXISTS idx_paciente_resumen_cola ON public.paciente_resumen
USING btree
(
	estado,
	fecha_pedido
)
WITH (FILLFACTOR = 90);

-- 1.14 Historial de cada paciente y nutricionista: lo lee el modal cada 5 s mientras
--      espera. Sirve además de apoyo a la FK hacia paciente.
CREATE INDEX IF NOT EXISTS idx_paciente_resumen_historial ON public.paciente_resumen
USING btree
(
	id_paciente,
	id_nutricionista,
	id_paciente_resumen
)
WITH (FILLFACTOR = 90);


-- -----------------------------------------------------------------------------
-- 2. fn_ficha_paciente: la ficha que lee el modelo
--
-- Devuelve un JSON con una clave por sección, o NULL si el paciente no existe. Cada
-- sección entra solo si el paciente tiene datos en ella, y dentro de cada una no van
-- los campos vacíos: un campo sin dato no gasta tokens. No trae datos que identifiquen
-- al paciente (nombre, RUT, correo, teléfono, contraseña ni fecha de nacimiento: va la
-- edad).
--
-- Los textos van completos, nunca cortados: un texto incompleto haría que el modelo
-- resuma con datos a medias sin saberlo. Los topes del inicio limitan solo cuántos
-- registros entran (mediciones y rechazos), siempre enteros. Cada ajuste es un
-- CREATE OR REPLACE de esta función.
--
-- PENDIENTE (decidido el 24-10-2026, revisar después):
--   - Los textos libres (cita.notas y, en paciente, notas_varias, cirugias, digestion,
--     diuresis, apetito y preferencias) son text, sin límite de largo en la base ni en
--     la Web. Con datos reales, decidir si se limitan en las dos.
--   - Paso 3 (proceso local): antes de llamar a Ollama, revisar que las instrucciones y
--     la ficha quepan en el contexto del modelo. Si no caben, devolver la falla
--     ficha_demasiado_larga, con lo medido y el límite en el mensaje, y anotarla en su
--     registro. Nunca dejar que Ollama recorte la entrada.
-- -----------------------------------------------------------------------------

DROP FUNCTION IF EXISTS public.fn_ficha_paciente(integer, integer);
CREATE FUNCTION public.fn_ficha_paciente (p_id_paciente integer, p_id_nutricionista integer)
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
	c_margen_cita_actual  CONSTANT interval := interval '1 hour';                 -- la cita actual empieza desde 1 h antes de ahora

	v_ahora    timestamp;  -- hora civil de Chile, como cita.fecha_hora
	v_hoy      date;       -- fecha de Chile, para la edad
	v_corte    timestamp;  -- desde aquí, la cita actual; antes, la última
	v_paciente jsonb;
	v_ficha    jsonb;
BEGIN
	v_ahora := clock_timestamp() AT TIME ZONE 'America/Santiago';
	v_hoy   := v_ahora::date;
	v_corte := v_ahora - c_margen_cita_actual;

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

	-- cita_actual: la primera atención con este nutricionista desde 1 h antes de ahora.
	-- Así, un resumen pedido durante la consulta no la toma como la última.
	IF EXISTS (SELECT 1
	             FROM public.cita c
	            WHERE c.paciente_id_paciente = p_id_paciente
	              AND c.nutricionista_id_nutricionista = p_id_nutricionista
	              AND c.estado = ANY (c_estados_atencion)
	              AND c.fecha_hora >= v_corte) THEN
		v_ficha := v_ficha || jsonb_build_object('cita_actual', (
			SELECT jsonb_strip_nulls(jsonb_build_object(
			           'fecha_hora', to_char(c.fecha_hora, 'YYYY-MM-DD"T"HH24:MI'),
			           'motivo',     NULLIF(btrim(c.motivo_consulta), '')))
			  FROM public.cita c
			 WHERE c.paciente_id_paciente = p_id_paciente
			   AND c.nutricionista_id_nutricionista = p_id_nutricionista
			   AND c.estado = ANY (c_estados_atencion)
			   AND c.fecha_hora >= v_corte
			 ORDER BY c.fecha_hora
			 LIMIT 1));
	END IF;

	-- ultima_cita: la atención más reciente con este nutricionista antes de la actual.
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
ALTER FUNCTION public.fn_ficha_paciente(integer, integer) OWNER TO postgres;

COMMENT ON FUNCTION public.fn_ficha_paciente(integer, integer) IS E'Ficha del paciente para el resumen de la consulta, en JSON: una clave por sección (paciente, rechazos, cita_actual, ultima_cita y antropometria), solo las que tienen datos y sin campos vacíos. NULL si el paciente no existe. Las citas son solo las del nutricionista indicado. No trae datos que identifiquen al paciente. Los textos van completos, nunca cortados; los topes del inicio limitan solo cuántas mediciones y rechazos entran, siempre enteros. La usa fn_tomar_resumen_paciente; también se puede correr sola para leer lo que recibe el modelo.';


-- -----------------------------------------------------------------------------
-- 3. Funciones de la cola
--
-- Las llama la API. Devuelven filas (RETURNS TABLE): sin trabajo o sin resultado, 0
-- filas. #variable_conflict use_column: en las consultas, un nombre como estado es la
-- columna de la tabla, no la columna de salida de la función.
-- -----------------------------------------------------------------------------

-- 3.1 Pedir: lo llama la Web, por la API, cuando el nutricionista pulsa el botón.
DROP FUNCTION IF EXISTS public.fn_pedir_resumen_paciente(integer, integer);
CREATE FUNCTION public.fn_pedir_resumen_paciente (p_id_paciente integer, p_id_nutricionista integer)
	RETURNS TABLE (id_paciente_resumen integer, estado character varying, nuevo boolean)
	LANGUAGE plpgsql
	VOLATILE
AS $function$
#variable_conflict use_column
DECLARE
	c_plazo_en_curso CONSTANT interval := interval '5 minutes';  -- después, un pedido en curso se da por colgado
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

	-- Si no hay un pedido abierto, se crea; si hay uno, se devuelve ese. Con dos clics a la
	-- vez, idx_uniq_paciente_resumen_abierto deja pasar un solo INSERT y el otro no inserta
	-- nada. Si el pedido abierto se cerró entre las dos consultas, se vuelve a intentar.
	LOOP
		INSERT INTO public.paciente_resumen AS pr (id_paciente, id_nutricionista)
		VALUES (p_id_paciente, p_id_nutricionista)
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

COMMENT ON FUNCTION public.fn_pedir_resumen_paciente(integer, integer) IS E'Pide un resumen del paciente para el nutricionista. Si ya hay un pedido abierto (en_cola o en_curso), lo devuelve con nuevo = false; si no, crea uno en_cola con nuevo = true. Antes cierra como fallido (tiempo_agotado) un pedido en_curso de ese par con más de 5 min. 0 filas si el paciente no existe. No revisa que el nutricionista atienda al paciente: eso lo hace la API.';

-- 3.2 Tomar: lo llama el proceso local, por la API, cuando la GPU está libre.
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
	v_ficha         jsonb;
	v_error         text;
BEGIN
	-- El pedido más antiguo en cola. Con SKIP LOCKED, dos tomas a la vez no se llevan el
	-- mismo.
	SELECT pr.id_paciente_resumen, pr.id_paciente, pr.id_nutricionista
	  INTO v_id, v_paciente, v_nutricionista
	  FROM public.paciente_resumen pr
	 WHERE pr.estado = 'en_cola'
	 ORDER BY pr.fecha_pedido, pr.id_paciente_resumen
	 LIMIT 1
	 FOR UPDATE SKIP LOCKED;
	IF NOT FOUND THEN
		RETURN;
	END IF;

	-- La ficha se arma ahora, con los datos de este momento, y viaja en la respuesta.
	BEGIN
		v_ficha := public.fn_ficha_paciente(v_paciente, v_nutricionista);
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

COMMENT ON FUNCTION public.fn_tomar_resumen_paciente() IS E'Toma el pedido más antiguo en_cola (FOR UPDATE SKIP LOCKED), lo pasa a en_curso y devuelve su id con la ficha (fn_ficha_paciente). 0 filas si la cola está vacía. Si armar la ficha falla, el pedido queda fallido (error_ficha) y devuelve 0 filas. No revisa los turnos de la GPU: eso lo hace la API antes de llamarla.';

-- 3.3 Devolver: lo llama el proceso local, por la API, con el resumen o con la falla.
DROP FUNCTION IF EXISTS public.fn_devolver_resumen_paciente(integer, text, character varying, text, character varying, character varying);
CREATE FUNCTION public.fn_devolver_resumen_paciente (
		p_id_paciente_resumen integer,
		p_texto text,
		p_codigo_falla character varying,
		p_mensaje_falla text,
		p_modelo character varying,
		p_version_prompt character varying)
	RETURNS TABLE (id_paciente_resumen integer, estado character varying)
	LANGUAGE plpgsql
	VOLATILE
AS $function$
#variable_conflict use_column
BEGIN
	-- Con texto queda listo; sin texto, fallido. Solo se cierra un pedido en curso: una
	-- devolución tardía, de un pedido ya cerrado como tiempo_agotado, no cambia nada. Lo
	-- que no cumple las reglas (texto de más de 1500, listo sin modelo, falla sin mensaje,
	-- texto y falla a la vez) lo rechazan los CHECK de la tabla.
	UPDATE public.paciente_resumen pr
	   SET estado = CASE WHEN p_texto IS NOT NULL THEN 'listo' ELSE 'fallido' END,
	       texto = p_texto,
	       codigo_falla = p_codigo_falla,
	       mensaje_falla = p_mensaje_falla,
	       modelo = p_modelo,
	       version_prompt = p_version_prompt,
	       fecha_fin = CURRENT_TIMESTAMP
	 WHERE pr.id_paciente_resumen = p_id_paciente_resumen
	   AND pr.estado = 'en_curso'
	RETURNING pr.id_paciente_resumen, pr.estado
	     INTO id_paciente_resumen, estado;
	IF FOUND THEN
		RETURN NEXT;
	END IF;
END
$function$;
ALTER FUNCTION public.fn_devolver_resumen_paciente(integer, text, character varying, text, character varying, character varying) OWNER TO postgres;

COMMENT ON FUNCTION public.fn_devolver_resumen_paciente(integer, text, character varying, text, character varying, character varying) IS E'Cierra un pedido en_curso: con texto queda listo (con modelo y versión del prompt); sin texto, fallido (con código y mensaje de la falla). 0 filas si el pedido no existe o no está en_curso. Los datos que no cumplen las reglas los rechazan los CHECK de paciente_resumen (SQLSTATE 23514).';

-- 3.4 El último: lo llama la Web, por la API, para el modal.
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
		fecha_texto timestamp)
	LANGUAGE plpgsql
	STABLE
AS $function$
#variable_conflict use_column
BEGIN
	-- El estado es el del último pedido; el texto, el del último listo, que puede ser de un
	-- pedido anterior. Así, un pedido nuevo en curso o fallido no oculta el resumen anterior.
	RETURN QUERY
	SELECT u.id_paciente_resumen, u.estado, u.fecha_pedido, u.codigo_falla, u.mensaje_falla,
	       l.texto, l.modelo, l.version_prompt, l.fecha_fin
	  FROM (SELECT pr.id_paciente_resumen, pr.estado, pr.fecha_pedido, pr.codigo_falla, pr.mensaje_falla
	          FROM public.paciente_resumen pr
	         WHERE pr.id_paciente = p_id_paciente
	           AND pr.id_nutricionista = p_id_nutricionista
	         ORDER BY pr.id_paciente_resumen DESC
	         LIMIT 1) u
	  LEFT JOIN LATERAL (
	        SELECT pl.texto, pl.modelo, pl.version_prompt, pl.fecha_fin
	          FROM public.paciente_resumen pl
	         WHERE pl.id_paciente = p_id_paciente
	           AND pl.id_nutricionista = p_id_nutricionista
	           AND pl.estado = 'listo'
	         ORDER BY pl.id_paciente_resumen DESC
	         LIMIT 1) l ON true;
END
$function$;
ALTER FUNCTION public.fn_ultimo_resumen_paciente(integer, integer) OWNER TO postgres;

COMMENT ON FUNCTION public.fn_ultimo_resumen_paciente(integer, integer) IS E'Lo que muestra el modal: el estado, la fecha y la falla del último pedido del paciente y el nutricionista, y el texto, el modelo, la versión del prompt y la fecha (fecha_texto) del último listo, que puede ser de un pedido anterior. Las fechas son instantes en UTC. 0 filas si nunca se pidió.';


COMMIT;


-- =============================================================================
-- Verificación. Correr después del COMMIT, de a una consulta (en pgAdmin, se
-- selecciona y F5). No modifican nada.
-- =============================================================================

-- Columnas de paciente_resumen: deben salir las 12
-- SELECT column_name, data_type, is_nullable, column_default
--   FROM information_schema.columns
--  WHERE table_schema = 'public' AND table_name = 'paciente_resumen'
--  ORDER BY ordinal_position;

-- Restricciones: 13 en total. La PK, 2 FK y 10 CHECK.
-- SELECT conname, contype, pg_get_constraintdef(oid)
--   FROM pg_constraint
--  WHERE conrelid = 'public.paciente_resumen'::regclass
--    AND contype IN ('p', 'f', 'c', 'u')
--  ORDER BY contype, conname;

-- Índices: 4. paciente_resumen_pkey, idx_uniq_paciente_resumen_abierto,
-- idx_paciente_resumen_cola e idx_paciente_resumen_historial.
-- SELECT indexname, indexdef FROM pg_indexes
--  WHERE schemaname = 'public' AND tablename = 'paciente_resumen'
--  ORDER BY indexname;

-- Funciones: 5, con su entrada y su salida.
-- SELECT p.proname, pg_get_function_arguments(p.oid) AS entrada, pg_get_function_result(p.oid) AS salida
--   FROM pg_proc p
--   JOIN pg_namespace n ON n.oid = p.pronamespace
--  WHERE n.nspname = 'public'
--    AND p.proname IN ('fn_ficha_paciente', 'fn_pedir_resumen_paciente', 'fn_tomar_resumen_paciente',
--                      'fn_devolver_resumen_paciente', 'fn_ultimo_resumen_paciente')
--  ORDER BY p.proname;

-- Todavía no hay pedidos.
-- SELECT count(*) FROM public.paciente_resumen;  -- debería decir 0

-- La ficha del paciente de prueba. <id> es el nutricionista de su cita:
-- SELECT nutricionista_id_nutricionista, fecha_hora, estado
--   FROM public.cita
--  WHERE paciente_id_paciente = 48
--  ORDER BY fecha_hora DESC;
-- SELECT jsonb_pretty(public.fn_ficha_paciente(48, <id>));


-- =============================================================================
-- Reversión. Solo si hay que deshacer la migración completa.
-- Borra todos los pedidos de resumen. No toca ninguna otra tabla.
--
-- BEGIN;
-- DROP FUNCTION IF EXISTS public.fn_ultimo_resumen_paciente(integer, integer);
-- DROP FUNCTION IF EXISTS public.fn_devolver_resumen_paciente(integer, text, character varying, text, character varying, character varying);
-- DROP FUNCTION IF EXISTS public.fn_tomar_resumen_paciente();
-- DROP FUNCTION IF EXISTS public.fn_pedir_resumen_paciente(integer, integer);
-- DROP FUNCTION IF EXISTS public.fn_ficha_paciente(integer, integer);
-- DROP TABLE IF EXISTS public.paciente_resumen CASCADE;
-- DROP SEQUENCE IF EXISTS public.paciente_resumen_id_paciente_resumen_seq CASCADE;
-- COMMIT;
-- =============================================================================
