-- =============================================================================
-- Migración 07: fechas y horas en hora de Chile  (2026-10-20)
-- Plan: ../Plan-zona-horaria-NutriLink.md (paso 1, base de datos)
--
-- Por qué: la base corre en UTC. CURRENT_DATE, CURRENT_TIMESTAMP y now() devuelven la fecha
-- y la hora UTC, que desde las 21:00 de Chile (20:00 en invierno) ya son las de mañana.
--
-- La regla del plan:
--   - fecha civil (date)          -> el día de Chile:  (clock_timestamp() AT TIME ZONE 'America/Santiago')::date
--   - hora civil (timestamp)      -> la hora de Chile: (clock_timestamp() AT TIME ZONE 'America/Santiago')
--   - instante (timestamp, audit) -> UTC, sin cambios
-- Es la misma expresión que ya usan fn_guardar_minuta, fn_guardar_detalle_dieta,
-- fn_guardar_historial_clinico, fn_guardar_antropometria_y_reqs y otras tres.
--
-- Qué hace:
--   1. Pasa a hora de Chile las horas ya guardadas en sesion_ejercicio, control_pre_ejercicio
--      y en las filas 'Vinculado' de cita. Todas se crearon con CURRENT_TIMESTAMP o now():
--      la web no manda la hora de las sesiones y ningún otro cliente llama a esas funciones.
--   2. Reemplaza 17 funciones. Cada una es la del export ddl/fase 2/function_create.sql
--      (commit 5b6ec49 del 18-10-2026) con solo sus expresiones de tiempo cambiadas: 24 líneas
--      en total. Sobre cada función va una línea con el hallazgo del plan (B1 a B6).
--   3. Cambia el valor por defecto de 15 columnas: 13 fechas civiles y las 2 horas de B2.
--
-- Qué NO hace:
--   - No toca los instantes: examen.*, examen_resumen.*, examen_version_markdown,
--     examen_configuracion, mensaje.creado_en, sesion_encuesta.fecha y subscripcion.*.
--     Están bien en UTC y la web los muestra en hora de Chile.
--   - No corrige la fecha de los registros de diabetes y deportiva guardados de noche:
--     esas tablas no guardan la hora del registro, así que no se pueden identificar.
--
-- Idempotente: el paso 1 solo corre si las funciones todavía no están cambiadas, así que
-- correrla de nuevo no vuelve a correr las horas. Va en una transacción: si algo falla, no
-- queda nada a medias.
--
-- Ejecutar completo, y después la prueba (prueba_migracion_07_zona_horaria.sql).
--   pgAdmin: pegar el archivo completo en la herramienta de consultas y ejecutar con F5. Los
--            avisos del paso 1 salen en la pestaña "Mensajes". Si apareciera un error, ejecutar
--            ROLLBACK: la transacción queda abierta y no se aplicó nada.
--   psql:    psql <url> -v ON_ERROR_STOP=1 -f migracion_07_zona_horaria_2026-10-20.sql
-- Reversión: reversion_migracion_07_zona_horaria.sql
-- =============================================================================

BEGIN;


-- -----------------------------------------------------------------------------
-- 1. Horas ya guardadas: de UTC a hora de Chile
--
-- Va antes de reemplazar las funciones, porque la condición de cada bloque mira si la
-- función todavía es la original.
-- -----------------------------------------------------------------------------

DO $conversion$
DECLARE
	n integer;
BEGIN
	-- Sesiones de ejercicio. La condición mira si fn_guardar_sesion_ejercicio ya está cambiada:
	-- en ese caso la migración ya corrió y las horas ya están en hora de Chile.
	IF position('America/Santiago' IN pg_get_functiondef('public.fn_guardar_sesion_ejercicio'::regproc)) = 0 THEN
		UPDATE public.sesion_ejercicio
		   SET fecha_hora = (fecha_hora AT TIME ZONE 'UTC') AT TIME ZONE 'America/Santiago';
		GET DIAGNOSTICS n = ROW_COUNT;
		RAISE NOTICE 'sesion_ejercicio: % fila(s) pasadas a hora de Chile', n;
	ELSE
		RAISE NOTICE 'sesion_ejercicio: ya estaba en hora de Chile, no se toca';
	END IF;

	-- Controles pre-ejercicio, con la misma regla.
	IF position('America/Santiago' IN pg_get_functiondef('public.fn_guardar_control_pre_ejercicio'::regproc)) = 0 THEN
		UPDATE public.control_pre_ejercicio
		   SET fecha_hora = (fecha_hora AT TIME ZONE 'UTC') AT TIME ZONE 'America/Santiago';
		GET DIAGNOSTICS n = ROW_COUNT;
		RAISE NOTICE 'control_pre_ejercicio: % fila(s) pasadas a hora de Chile', n;
	ELSE
		RAISE NOTICE 'control_pre_ejercicio: ya estaba en hora de Chile, no se toca';
	END IF;

	-- Vínculos. fecha_hora es parte de la PK de cita y examen_cita_fk no actualiza en cascada:
	-- se dejan fuera los vínculos que tengan un examen asociado, que la API no permite crear.
	IF position('America/Santiago' IN pg_get_functiondef('public.fn_registrar_paciente'::regproc)) = 0 THEN
		UPDATE public.cita c
		   SET fecha_hora = (c.fecha_hora AT TIME ZONE 'UTC') AT TIME ZONE 'America/Santiago'
		 WHERE c.estado = 'Vinculado'
		   AND NOT EXISTS (
		       SELECT 1 FROM public.examen e
		        WHERE e.id_paciente = c.paciente_id_paciente
		          AND e.id_nutricionista_cita = c.nutricionista_id_nutricionista
		          AND e.fecha_hora_cita = c.fecha_hora);
		GET DIAGNOSTICS n = ROW_COUNT;
		RAISE NOTICE 'cita (Vinculado): % fila(s) pasadas a hora de Chile', n;
	ELSE
		RAISE NOTICE 'cita (Vinculado): ya estaba en hora de Chile, no se toca';
	END IF;
END
$conversion$;


-- -----------------------------------------------------------------------------
-- 2. Funciones
-- -----------------------------------------------------------------------------

-- B1: fecha del registro en el día de Chile
-- object: public.fn_guardar_calculos_diabetes | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_guardar_calculos_diabetes(integer,integer,integer,numeric,integer) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_guardar_calculos_diabetes (p_id_paciente integer, p_n_unidades_dia integer, p_n_unidades_precomida integer DEFAULT NULL::integer, p_cho_t_comida_indic numeric DEFAULT NULL::numeric, p_glicemia_ayuno integer DEFAULT NULL::integer)
	RETURNS date
	LANGUAGE plpgsql
	VOLATILE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$
DECLARE
    v_fecha date;
    v_sensibilidad numeric(4,1);
    v_ratio_teorico numeric(4,1);
    v_ratio_registro numeric(4,1);
    v_cho_paciente numeric(4,1);
    v_correccion integer;
    v_n_indic integer;
    v_metas json;
    v_ratio_usado numeric;
BEGIN
    IF p_id_paciente IS NULL OR p_n_unidades_dia IS NULL THEN
        RAISE EXCEPTION 'Paciente y n_unidades_dia son obligatorios.';
    END IF;
    IF p_n_unidades_dia <= 0 THEN
        RAISE EXCEPTION 'n_unidades_dia debe ser mayor a 0.';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.paciente p WHERE p.id_paciente = p_id_paciente) THEN
        RAISE EXCEPTION 'Paciente ID % no encontrado.', p_id_paciente;
    END IF;

    v_fecha := (clock_timestamp() AT TIME ZONE 'America/Santiago')::date;
    v_sensibilidad := ROUND(1800.0 / p_n_unidades_dia, 1);
    v_ratio_teorico := ROUND(500.0 / p_n_unidades_dia, 1);
    v_cho_paciente := public.fn_obtener_cho_t_comida_paciente(p_id_paciente);

    IF v_cho_paciente IS NOT NULL AND p_n_unidades_precomida IS NOT NULL AND p_n_unidades_precomida > 0 THEN
        v_ratio_registro := ROUND(v_cho_paciente / p_n_unidades_precomida, 1);
    ELSE
        v_ratio_registro := NULL;
    END IF;

    v_metas := public.fn_calcular_metas_glicemia(p_id_paciente);

    IF p_glicemia_ayuno IS NOT NULL AND v_sensibilidad > 0 THEN
        v_correccion := GREATEST(
            0,
            ROUND((p_glicemia_ayuno - (v_metas->>'glicemia_ayuno_meta')::integer) / v_sensibilidad)
        );
    ELSE
        v_correccion := 0;
    END IF;

    v_ratio_usado := COALESCE(v_ratio_registro, v_ratio_teorico);
    IF p_cho_t_comida_indic IS NOT NULL AND v_ratio_usado > 0 THEN
        v_n_indic := v_correccion + ROUND(p_cho_t_comida_indic / v_ratio_usado);
    ELSE
        v_n_indic := NULL;
    END IF;

    INSERT INTO public.calculos_diabetes (
        paciente_id_paciente,
        fecha,
        correccion_glicemia_pre,
        sensibilidad,
        n_unidades_dia,
        n_unidades_dia_indic,
        ratio_teorico,
        ratio_registro,
        cho_t_comida_paciente,
        cho_t_comida_indic,
        n_unidades_precomida,
        glicemia_ayuno_meta,
        glicemia_ayuno_meta_t,
        glicemia_post_meta,
        glicemia_bedtime_meta,
        hba1c_meta
    ) VALUES (
        p_id_paciente,
        v_fecha,
        v_correccion,
        v_sensibilidad,
        p_n_unidades_dia,
        v_n_indic,
        v_ratio_teorico,
        v_ratio_registro,
        v_cho_paciente,
        p_cho_t_comida_indic,
        p_n_unidades_precomida,
        (v_metas->>'glicemia_ayuno_meta')::integer,
        (v_metas->>'glicemia_ayuno_meta_t')::integer,
        (v_metas->>'glicemia_post_meta')::integer,
        (v_metas->>'glicemia_bedtime_meta')::integer,
        (v_metas->>'hba1c_meta')::numeric
    )
    ON CONFLICT (paciente_id_paciente, fecha)
    DO UPDATE SET
        correccion_glicemia_pre = EXCLUDED.correccion_glicemia_pre,
        sensibilidad            = EXCLUDED.sensibilidad,
        n_unidades_dia          = EXCLUDED.n_unidades_dia,
        n_unidades_dia_indic    = EXCLUDED.n_unidades_dia_indic,
        ratio_teorico           = EXCLUDED.ratio_teorico,
        ratio_registro          = EXCLUDED.ratio_registro,
        cho_t_comida_paciente   = EXCLUDED.cho_t_comida_paciente,
        cho_t_comida_indic      = EXCLUDED.cho_t_comida_indic,
        n_unidades_precomida    = EXCLUDED.n_unidades_precomida,
        glicemia_ayuno_meta     = EXCLUDED.glicemia_ayuno_meta,
        glicemia_ayuno_meta_t   = EXCLUDED.glicemia_ayuno_meta_t,
        glicemia_post_meta      = EXCLUDED.glicemia_post_meta,
        glicemia_bedtime_meta   = EXCLUDED.glicemia_bedtime_meta,
        hba1c_meta              = EXCLUDED.hba1c_meta;

    RETURN v_fecha;
EXCEPTION
    WHEN foreign_key_violation THEN
        RAISE EXCEPTION 'Error de FK: Paciente con ID % no encontrado.', p_id_paciente;
    WHEN OTHERS THEN
        RAISE EXCEPTION 'Error inesperado en fn_guardar_calculos_diabetes para Paciente ID %: %',
                        p_id_paciente, SQLERRM;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_guardar_calculos_diabetes(integer,integer,integer,numeric,integer) OWNER TO postgres;
-- ddl-end --

-- B1: fecha del registro en el día de Chile
-- object: public.fn_guardar_registro_glicemia | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_guardar_registro_glicemia(integer,integer,integer,integer,numeric,character varying,boolean) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_guardar_registro_glicemia (p_id_paciente integer, p_glicemia_ayuno integer DEFAULT NULL::integer, p_glicemia_2h integer DEFAULT NULL::integer, p_glicemia_casual integer DEFAULT NULL::integer, p_hba1c numeric DEFAULT NULL::numeric, p_sintomas character varying DEFAULT NULL::character varying, p_sintomas_presentes boolean DEFAULT false)
	RETURNS date
	LANGUAGE plpgsql
	VOLATILE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$
DECLARE
    v_fecha date;
    v_nivel character varying(25);
    v_rescate numeric(4,1);
    v_min integer;
BEGIN
    IF p_id_paciente IS NULL THEN
        RAISE EXCEPTION 'El id de paciente es obligatorio.';
    END IF;
    IF p_glicemia_ayuno IS NULL AND p_glicemia_2h IS NULL AND p_glicemia_casual IS NULL AND p_hba1c IS NULL THEN
        RAISE EXCEPTION 'Debe ingresar al menos una medición de glicemia o HbA1c.';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.paciente p WHERE p.id_paciente = p_id_paciente) THEN
        RAISE EXCEPTION 'Paciente ID % no encontrado.', p_id_paciente;
    END IF;

    v_fecha := (clock_timestamp() AT TIME ZONE 'America/Santiago')::date;
    v_nivel := public.fn_clasificar_hipoglicemia(p_glicemia_ayuno, p_glicemia_2h, p_glicemia_casual);
    v_min := LEAST(
        COALESCE(p_glicemia_ayuno, 9999),
        COALESCE(p_glicemia_2h, 9999),
        COALESCE(p_glicemia_casual, 9999)
    );

    IF v_min < 70 THEN
        v_rescate := public.fn_sugerir_rescate_cho(p_id_paciente);
    ELSE
        v_rescate := NULL;
    END IF;

    INSERT INTO public.registro_glicemia (
        paciente_id_paciente,
        fecha,
        glicemia_ayuno,
        glicemia_2h,
        glicemia_casual,
        hba1c,
        nivel_hipoglicemia,
        sintomas,
        sintomas_presentes,
        tratar_rescate_cho_g
    ) VALUES (
        p_id_paciente,
        v_fecha,
        p_glicemia_ayuno,
        p_glicemia_2h,
        p_glicemia_casual,
        p_hba1c,
        v_nivel,
        p_sintomas,
        COALESCE(p_sintomas_presentes, false),
        v_rescate
    )
    ON CONFLICT (paciente_id_paciente, fecha)
    DO UPDATE SET
        glicemia_ayuno      = EXCLUDED.glicemia_ayuno,
        glicemia_2h         = EXCLUDED.glicemia_2h,
        glicemia_casual     = EXCLUDED.glicemia_casual,
        hba1c               = EXCLUDED.hba1c,
        nivel_hipoglicemia  = EXCLUDED.nivel_hipoglicemia,
        sintomas            = EXCLUDED.sintomas,
        sintomas_presentes  = EXCLUDED.sintomas_presentes,
        tratar_rescate_cho_g = EXCLUDED.tratar_rescate_cho_g;

    RETURN v_fecha;
EXCEPTION
    WHEN foreign_key_violation THEN
        RAISE EXCEPTION 'Error de FK: Paciente con ID % no encontrado.', p_id_paciente;
    WHEN OTHERS THEN
        RAISE EXCEPTION 'Error inesperado en fn_guardar_registro_glicemia para Paciente ID %: %',
                        p_id_paciente, SQLERRM;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_guardar_registro_glicemia(integer,integer,integer,integer,numeric,character varying,boolean) OWNER TO postgres;
-- ddl-end --

-- B1: fecha del registro en el día de Chile
-- object: public.fn_guardar_diagnosticos_medicos | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_guardar_diagnosticos_medicos(integer,character varying,boolean) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_guardar_diagnosticos_medicos (p_id_paciente integer, p_diag_diabetes character varying DEFAULT NULL::character varying, p_fragilidad boolean DEFAULT false)
	RETURNS date
	LANGUAGE plpgsql
	VOLATILE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$
DECLARE
    v_fecha date;
    v_diag character varying(30);
    v_glicemia_ayuno integer;
    v_glicemia_2h integer;
    v_glicemia_casual integer;
    v_hba1c numeric(4,1);
    v_sintomas boolean;
BEGIN
    IF p_id_paciente IS NULL THEN
        RAISE EXCEPTION 'El id de paciente es obligatorio.';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.paciente p WHERE p.id_paciente = p_id_paciente) THEN
        RAISE EXCEPTION 'Paciente ID % no encontrado.', p_id_paciente;
    END IF;

    v_fecha := (clock_timestamp() AT TIME ZONE 'America/Santiago')::date;
    v_diag := p_diag_diabetes;

    IF v_diag IS NULL THEN
        SELECT rg.glicemia_ayuno, rg.glicemia_2h, rg.glicemia_casual, rg.hba1c, rg.sintomas_presentes
        INTO v_glicemia_ayuno, v_glicemia_2h, v_glicemia_casual, v_hba1c, v_sintomas
        FROM public.registro_glicemia rg
        WHERE rg.paciente_id_paciente = p_id_paciente
        ORDER BY rg.fecha DESC
        LIMIT 1;

        v_diag := public.fn_sugerir_diagnostico_diabetes(
            v_glicemia_ayuno, v_glicemia_2h, v_glicemia_casual, v_hba1c, COALESCE(v_sintomas, false)
        );
    END IF;

    IF v_diag IS NULL THEN
        RAISE EXCEPTION 'No hay diagnóstico ingresado ni exámenes para sugerirlo en Paciente ID %.', p_id_paciente;
    END IF;

    INSERT INTO public.diagnosticos_medicos (
        paciente_id_paciente,
        fecha,
        diag_diabetes,
        fragilidad
    ) VALUES (
        p_id_paciente,
        v_fecha,
        v_diag,
        COALESCE(p_fragilidad, false)
    )
    ON CONFLICT (paciente_id_paciente, fecha)
    DO UPDATE SET
        diag_diabetes = EXCLUDED.diag_diabetes,
        fragilidad    = EXCLUDED.fragilidad;

    RETURN v_fecha;
EXCEPTION
    WHEN foreign_key_violation THEN
        RAISE EXCEPTION 'Error de FK: Paciente con ID % no encontrado.', p_id_paciente;
    WHEN OTHERS THEN
        RAISE EXCEPTION 'Error inesperado en fn_guardar_diagnosticos_medicos para Paciente ID %: %',
                        p_id_paciente, SQLERRM;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_guardar_diagnosticos_medicos(integer,character varying,boolean) OWNER TO postgres;
-- ddl-end --

-- B1: fecha del registro en el día de Chile
-- object: public.fn_guardar_esquema_insulinoterapia | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_guardar_esquema_insulinoterapia(integer,character varying,numeric,time,character varying,character varying,boolean,text) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_guardar_esquema_insulinoterapia (p_id_paciente integer, p_tipo_insulina character varying, p_dosis_unidades numeric, p_horario_admin time, p_momento_dia character varying, p_nombre_comercial character varying DEFAULT NULL::character varying, p_combinado_hgo boolean DEFAULT false, p_detalle_hgo text DEFAULT NULL::text)
	RETURNS integer
	LANGUAGE plpgsql
	VOLATILE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$
DECLARE
    v_id integer;
    v_fecha date;
BEGIN
    IF p_id_paciente IS NULL OR p_tipo_insulina IS NULL OR p_dosis_unidades IS NULL
       OR p_horario_admin IS NULL OR p_momento_dia IS NULL THEN
        RAISE EXCEPTION 'Paciente, tipo de insulina, dosis, horario y momento del día son obligatorios.';
    END IF;
    IF p_dosis_unidades <= 0 THEN
        RAISE EXCEPTION 'La dosis de insulina debe ser mayor a 0.';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.paciente p WHERE p.id_paciente = p_id_paciente) THEN
        RAISE EXCEPTION 'Paciente ID % no encontrado.', p_id_paciente;
    END IF;

    v_fecha := (clock_timestamp() AT TIME ZONE 'America/Santiago')::date;

    INSERT INTO public.esquema_insulinoterapia (
        paciente_id_paciente,
        fecha,
        tipo_insulina,
        nombre_comercial,
        dosis_unidades,
        horario_admin,
        momento_dia,
        combinado_hgo,
        detalle_hgo
    ) VALUES (
        p_id_paciente,
        v_fecha,
        p_tipo_insulina,
        p_nombre_comercial,
        p_dosis_unidades,
        p_horario_admin,
        p_momento_dia,
        COALESCE(p_combinado_hgo, false),
        p_detalle_hgo
    )
    ON CONFLICT (paciente_id_paciente, fecha, horario_admin)
    DO UPDATE SET
        tipo_insulina    = EXCLUDED.tipo_insulina,
        nombre_comercial = EXCLUDED.nombre_comercial,
        dosis_unidades   = EXCLUDED.dosis_unidades,
        momento_dia      = EXCLUDED.momento_dia,
        combinado_hgo    = EXCLUDED.combinado_hgo,
        detalle_hgo      = EXCLUDED.detalle_hgo
    RETURNING id_esquema_insulinoterapia INTO v_id;

    RETURN v_id;
EXCEPTION
    WHEN foreign_key_violation THEN
        RAISE EXCEPTION 'Error de FK: Paciente con ID % no encontrado.', p_id_paciente;
    WHEN unique_violation THEN
        RAISE EXCEPTION 'Ya existe una dosis para Paciente ID % en fecha % y horario %.',
                        p_id_paciente, v_fecha, p_horario_admin;
    WHEN OTHERS THEN
        RAISE EXCEPTION 'Error inesperado en fn_guardar_esquema_insulinoterapia para Paciente ID %: %',
                        p_id_paciente, SQLERRM;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_guardar_esquema_insulinoterapia(integer,character varying,numeric,time,character varying,character varying,boolean,text) OWNER TO postgres;
-- ddl-end --

-- B1: fecha del registro en el día de Chile
-- object: public.fn_guardar_perfil_deportivo | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_guardar_perfil_deportivo(integer,character varying,character varying,numeric,character varying,character varying,character varying,text) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_guardar_perfil_deportivo (p_id_paciente integer, p_objetivo character varying, p_nivel character varying, p_horas_semana numeric, p_tipo_deporte character varying DEFAULT NULL::character varying, p_fase_entrenamiento character varying DEFAULT NULL::character varying, p_restriccion_dietetica character varying DEFAULT NULL::character varying, p_notas text DEFAULT NULL::text)
	RETURNS date
	LANGUAGE plpgsql
	VOLATILE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$
DECLARE
    v_fecha date := (clock_timestamp() AT TIME ZONE 'America/Santiago')::date;
    v_metas json;
BEGIN
    IF p_id_paciente IS NULL OR p_objetivo IS NULL OR p_nivel IS NULL OR p_horas_semana IS NULL THEN
        RAISE EXCEPTION 'Paciente, objetivo, nivel y horas semanales son obligatorios.';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.paciente p WHERE p.id_paciente = p_id_paciente) THEN
        RAISE EXCEPTION 'Paciente ID % no encontrado.', p_id_paciente;
    END IF;

    v_metas := public.fn_calcular_metas_perfil(p_objetivo);

    INSERT INTO public.perfil_deportivo (
        paciente_id_paciente, fecha, tipo_deporte, objetivo, fase_entrenamiento,
        nivel, horas_semana, minutos_semana_meta, kcal_semana_meta, pasos_dia_meta,
        restriccion_dietetica, notas
    ) VALUES (
        p_id_paciente, v_fecha, p_tipo_deporte, p_objetivo, p_fase_entrenamiento,
        p_nivel, p_horas_semana,
        (v_metas->>'minutosSemanaMeta')::integer,
        (v_metas->>'kcalSemanaMeta')::integer,
        (v_metas->>'pasosDiaMeta')::integer,
        p_restriccion_dietetica, p_notas
    )
    ON CONFLICT (paciente_id_paciente, fecha) DO UPDATE SET
        tipo_deporte = EXCLUDED.tipo_deporte,
        objetivo = EXCLUDED.objetivo,
        fase_entrenamiento = EXCLUDED.fase_entrenamiento,
        nivel = EXCLUDED.nivel,
        horas_semana = EXCLUDED.horas_semana,
        minutos_semana_meta = EXCLUDED.minutos_semana_meta,
        kcal_semana_meta = EXCLUDED.kcal_semana_meta,
        pasos_dia_meta = EXCLUDED.pasos_dia_meta,
        restriccion_dietetica = EXCLUDED.restriccion_dietetica,
        notas = EXCLUDED.notas;

    RETURN v_fecha;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_guardar_perfil_deportivo(integer,character varying,character varying,numeric,character varying,character varying,character varying,text) OWNER TO postgres;
-- ddl-end --

-- B1: fecha del registro en el día de Chile
-- object: public.fn_guardar_calculos_deportiva | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_guardar_calculos_deportiva(integer,integer,boolean) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_guardar_calculos_deportiva (p_id_paciente integer, p_hidratacion_ml_dia integer DEFAULT NULL::integer, p_usa_insulina boolean DEFAULT false)
	RETURNS date
	LANGUAGE plpgsql
	VOLATILE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$
DECLARE
    v_fecha date := (clock_timestamp() AT TIME ZONE 'America/Santiago')::date;
    v_pac record;
    v_ant record;
    v_naf numeric;
    v_factor numeric;
    v_edad integer;
    v_ger integer;
    v_kcal_naf integer;
    v_kcal_sem integer;
    v_kcal_dia integer;
    v_get integer;
    v_macros json;
    v_prot_kg numeric(3,2);
    v_cho_kg numeric(3,2);
    v_peso numeric(5,2);
    v_perfil record;
    v_cho_pre numeric(4,1);
    v_cho_post numeric(4,1);
    v_lip_g numeric;
BEGIN
    IF p_id_paciente IS NULL THEN
        RAISE EXCEPTION 'Paciente es obligatorio.';
    END IF;

    SELECT p.sexo, p.fecha_nacimiento, p.id_actividad_fisica, p.id_factor_patologico
    INTO v_pac
    FROM public.paciente p
    WHERE p.id_paciente = p_id_paciente;
    IF NOT FOUND THEN RAISE EXCEPTION 'Paciente ID % no encontrado.', p_id_paciente; END IF;

    SELECT a.peso_kg, a.talla_cm, a.fecha
    INTO v_ant
    FROM public.antropometria a
    WHERE a.paciente_id_paciente = p_id_paciente
    ORDER BY a.fecha DESC
    LIMIT 1;
    IF NOT FOUND OR v_ant.peso_kg IS NULL OR v_ant.talla_cm IS NULL THEN
        RAISE EXCEPTION 'Se requiere antropometría reciente para calcular GET deportivo.';
    END IF;

    v_peso := v_ant.peso_kg;
    v_edad := EXTRACT(YEAR FROM AGE(v_fecha, v_pac.fecha_nacimiento))::integer;

    IF upper(v_pac.sexo) = 'M' THEN
        v_ger := ROUND((10 * v_peso) + (6.25 * v_ant.talla_cm) - (5 * v_edad) + 5)::integer;
    ELSE
        v_ger := ROUND((10 * v_peso) + (6.25 * v_ant.talla_cm) - (5 * v_edad) - 161)::integer;
    END IF;

    SELECT naf.valor_naf INTO v_naf FROM public.nivel_actividad_fisica naf WHERE naf.id_actividad_fisica = v_pac.id_actividad_fisica;
    SELECT fp.valor_factor INTO v_factor FROM public.factor_patologico fp WHERE fp.id_factor_patologico = v_pac.id_factor_patologico;
    v_kcal_naf := ROUND(v_ger * (COALESCE(v_naf, 0) + COALESCE(v_factor, 0)))::integer;

    v_kcal_sem := public.fn_calcular_kcal_ejercicio_semana(p_id_paciente);

    SELECT pd.kcal_semana_meta, pd.nivel INTO v_perfil
    FROM public.perfil_deportivo pd
    WHERE pd.paciente_id_paciente = p_id_paciente
    ORDER BY pd.fecha DESC LIMIT 1;

    IF (v_kcal_sem IS NULL OR v_kcal_sem = 0) AND v_perfil.kcal_semana_meta IS NOT NULL
       AND COALESCE(v_perfil.nivel, '') <> 'sedentario' THEN
        v_kcal_sem := v_perfil.kcal_semana_meta;
    END IF;

    v_kcal_dia := ROUND(COALESCE(v_kcal_sem, 0) / 7.0)::integer;
    v_get := v_kcal_naf + v_kcal_dia;

    v_macros := public.fn_calcular_macros_deportiva(p_id_paciente);
    v_prot_kg := (v_macros->>'protGKg')::numeric;
    v_cho_kg := (v_macros->>'choGKg')::numeric;

    v_cho_pre := CASE WHEN p_usa_insulina THEN 15 ELSE NULL END;
    v_cho_post := CASE WHEN p_usa_insulina THEN 15 ELSE NULL END;

    INSERT INTO public.calculos_deportiva (
        paciente_id_paciente, fecha, ger_mifflin, naf_estilo_vida, kcal_naf,
        kcal_ejercicio_semana, kcal_ejercicio_dia, get_deportiva,
        prot_g_kg, prot_g_dia, cho_g_kg, cho_g_dia, cho_pre_g, cho_post_g,
        hidratacion_ml_dia, peso_referencia_kg
    ) VALUES (
        p_id_paciente, v_fecha, v_ger, v_naf, v_kcal_naf,
        v_kcal_sem, v_kcal_dia, v_get,
        v_prot_kg, ROUND(v_prot_kg * v_peso, 1), v_cho_kg, ROUND(v_cho_kg * v_peso, 1),
        v_cho_pre, v_cho_post, p_hidratacion_ml_dia, v_peso
    )
    ON CONFLICT (paciente_id_paciente, fecha) DO UPDATE SET
        ger_mifflin = EXCLUDED.ger_mifflin,
        naf_estilo_vida = EXCLUDED.naf_estilo_vida,
        kcal_naf = EXCLUDED.kcal_naf,
        kcal_ejercicio_semana = EXCLUDED.kcal_ejercicio_semana,
        kcal_ejercicio_dia = EXCLUDED.kcal_ejercicio_dia,
        get_deportiva = EXCLUDED.get_deportiva,
        prot_g_kg = EXCLUDED.prot_g_kg,
        prot_g_dia = EXCLUDED.prot_g_dia,
        cho_g_kg = EXCLUDED.cho_g_kg,
        cho_g_dia = EXCLUDED.cho_g_dia,
        cho_pre_g = EXCLUDED.cho_pre_g,
        cho_post_g = EXCLUDED.cho_post_g,
        hidratacion_ml_dia = EXCLUDED.hidratacion_ml_dia,
        peso_referencia_kg = EXCLUDED.peso_referencia_kg;

    v_lip_g := ROUND((v_get - (ROUND(v_prot_kg * v_peso, 1) * 4) - (ROUND(v_cho_kg * v_peso, 1) * 4)) / 9.0, 1);

    INSERT INTO public.requerimiento (
        id_paciente, fecha, requerimiento_calorico, requerimiento_proteinas,
        requerimiento_carbohidratos, requerimiento_lipidos
    ) VALUES (
        p_id_paciente, v_fecha, v_get, ROUND(v_prot_kg * v_peso, 1),
        ROUND(v_cho_kg * v_peso, 1), GREATEST(v_lip_g, 0)
    )
    ON CONFLICT (id_paciente, fecha) DO UPDATE SET
        requerimiento_calorico = EXCLUDED.requerimiento_calorico,
        requerimiento_proteinas = EXCLUDED.requerimiento_proteinas,
        requerimiento_carbohidratos = EXCLUDED.requerimiento_carbohidratos,
        requerimiento_lipidos = EXCLUDED.requerimiento_lipidos;

    RETURN v_fecha;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_guardar_calculos_deportiva(integer,integer,boolean) OWNER TO postgres;
-- ddl-end --

-- B1: fecha del registro en el día de Chile
-- object: public.fn_guardar_prescripcion_ejercicio | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_guardar_prescripcion_ejercicio(integer,character varying,integer,character varying,integer,integer,character varying,character varying,character varying,character varying,integer,boolean,text) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_guardar_prescripcion_ejercicio (p_id_paciente integer, p_patologia_guia character varying, p_freq_aerobico_sem integer, p_int_aerobico character varying, p_tiempo_aerobico_min integer, p_freq_fuerza_sem integer, p_int_fuerza character varying, p_tipo_aerobico character varying DEFAULT NULL::character varying, p_tipo_fuerza character varying DEFAULT NULL::character varying, p_series_reps character varying DEFAULT NULL::character varying, p_flex_balance_sem integer DEFAULT NULL::integer, p_supervision boolean DEFAULT false, p_indicaciones text DEFAULT NULL::text)
	RETURNS date
	LANGUAGE plpgsql
	VOLATILE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$
DECLARE
    v_fecha date := (clock_timestamp() AT TIME ZONE 'America/Santiago')::date;
    v_sem json;
BEGIN
    IF p_id_paciente IS NULL OR p_patologia_guia IS NULL THEN
        RAISE EXCEPTION 'Paciente y patología guía son obligatorios.';
    END IF;

    v_sem := public.fn_evaluar_semaforo_ejercicio(p_id_paciente);

    INSERT INTO public.prescripcion_ejercicio (
        paciente_id_paciente, fecha, patologia_guia, tipo_aerobico, freq_aerobico_sem,
        int_aerobico, tiempo_aerobico_min, tipo_fuerza, freq_fuerza_sem, int_fuerza,
        series_reps, flex_balance_sem, supervision, semaforo, indicaciones
    ) VALUES (
        p_id_paciente, v_fecha, p_patologia_guia, p_tipo_aerobico, p_freq_aerobico_sem,
        p_int_aerobico, p_tiempo_aerobico_min, p_tipo_fuerza, p_freq_fuerza_sem, p_int_fuerza,
        p_series_reps, p_flex_balance_sem, COALESCE(p_supervision, false),
        v_sem->>'semaforo', p_indicaciones
    )
    ON CONFLICT (paciente_id_paciente, fecha) DO UPDATE SET
        patologia_guia = EXCLUDED.patologia_guia,
        tipo_aerobico = EXCLUDED.tipo_aerobico,
        freq_aerobico_sem = EXCLUDED.freq_aerobico_sem,
        int_aerobico = EXCLUDED.int_aerobico,
        tiempo_aerobico_min = EXCLUDED.tiempo_aerobico_min,
        tipo_fuerza = EXCLUDED.tipo_fuerza,
        freq_fuerza_sem = EXCLUDED.freq_fuerza_sem,
        int_fuerza = EXCLUDED.int_fuerza,
        series_reps = EXCLUDED.series_reps,
        flex_balance_sem = EXCLUDED.flex_balance_sem,
        supervision = EXCLUDED.supervision,
        semaforo = EXCLUDED.semaforo,
        indicaciones = EXCLUDED.indicaciones;

    RETURN v_fecha;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_guardar_prescripcion_ejercicio(integer,character varying,integer,character varying,integer,integer,character varying,character varying,character varying,character varying,integer,boolean,text) OWNER TO postgres;
-- ddl-end --

-- B1: fecha del registro en el día de Chile
-- object: public.fn_guardar_evaluacion_capacidad_fisica | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_guardar_evaluacion_capacidad_fisica(integer,character varying,numeric,integer,numeric,integer,integer,integer,integer,character varying,numeric,integer,numeric,integer,integer,integer,character varying,boolean) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_guardar_evaluacion_capacidad_fisica (p_id_paciente integer, p_tipo_test character varying, p_vo2_ml_kg_min numeric DEFAULT NULL::numeric, p_distancia_6mwt_m integer DEFAULT NULL::integer, p_tiempo_protocolo_min numeric DEFAULT NULL::numeric, p_fc_reposo integer DEFAULT NULL::integer, p_fc_max_medida integer DEFAULT NULL::integer, p_borg_final integer DEFAULT NULL::integer, p_spo2_min integer DEFAULT NULL::integer, p_rm_ejercicio character varying DEFAULT NULL::character varying, p_peso_levantado_kg numeric DEFAULT NULL::numeric, p_reps_fallo integer DEFAULT NULL::integer, p_prension_kg numeric DEFAULT NULL::numeric, p_sit_to_stand_30s integer DEFAULT NULL::integer, p_salto_largo_cm integer DEFAULT NULL::integer, p_pasos_dia integer DEFAULT NULL::integer, p_ipaq_categoria character varying DEFAULT NULL::character varying, p_valida boolean DEFAULT true)
	RETURNS date
	LANGUAGE plpgsql
	VOLATILE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$
DECLARE
    v_fecha date := (clock_timestamp() AT TIME ZONE 'America/Santiago')::date;
    v_mets numeric(4,1);
    v_rm numeric(6,1);
    v_sexo char(1);
    v_vo2 numeric(5,1);
BEGIN
    IF p_id_paciente IS NULL OR p_tipo_test IS NULL THEN
        RAISE EXCEPTION 'Paciente y tipo de test son obligatorios.';
    END IF;

    v_vo2 := p_vo2_ml_kg_min;
    IF v_vo2 IS NULL AND p_tiempo_protocolo_min IS NOT NULL THEN
        SELECT p.sexo INTO v_sexo FROM public.paciente p WHERE p.id_paciente = p_id_paciente;
        IF upper(v_sexo) = 'M' THEN
            v_vo2 := ROUND(1.444 * p_tiempo_protocolo_min + 14.99, 1);
        ELSE
            v_vo2 := ROUND(1.38 * p_tiempo_protocolo_min + 5.22, 1);
        END IF;
    END IF;

    v_mets := CASE WHEN v_vo2 IS NOT NULL THEN ROUND(v_vo2 / 3.5, 1) ELSE NULL END;
    v_rm := CASE WHEN p_peso_levantado_kg IS NOT NULL AND p_reps_fallo IS NOT NULL
        THEN public.fn_estimar_1rm_epley(p_peso_levantado_kg, p_reps_fallo) ELSE NULL END;

    INSERT INTO public.evaluacion_capacidad_fisica (
        paciente_id_paciente, fecha, tipo_test, vo2_ml_kg_min, mets_capacidad,
        distancia_6mwt_m, tiempo_protocolo_min, fc_reposo, fc_max_medida, borg_final,
        spo2_min, rm_ejercicio, rm_kg, peso_levantado_kg, reps_fallo, prension_kg,
        sit_to_stand_30s, salto_largo_cm, pasos_dia, ipaq_categoria, valida
    ) VALUES (
        p_id_paciente, v_fecha, p_tipo_test, v_vo2, v_mets,
        p_distancia_6mwt_m, p_tiempo_protocolo_min, p_fc_reposo, p_fc_max_medida, p_borg_final,
        p_spo2_min, p_rm_ejercicio, v_rm, p_peso_levantado_kg, p_reps_fallo, p_prension_kg,
        p_sit_to_stand_30s, p_salto_largo_cm, p_pasos_dia, p_ipaq_categoria, COALESCE(p_valida, true)
    )
    ON CONFLICT (paciente_id_paciente, fecha, tipo_test) DO UPDATE SET
        vo2_ml_kg_min = EXCLUDED.vo2_ml_kg_min,
        mets_capacidad = EXCLUDED.mets_capacidad,
        distancia_6mwt_m = EXCLUDED.distancia_6mwt_m,
        tiempo_protocolo_min = EXCLUDED.tiempo_protocolo_min,
        fc_reposo = EXCLUDED.fc_reposo,
        fc_max_medida = EXCLUDED.fc_max_medida,
        borg_final = EXCLUDED.borg_final,
        spo2_min = EXCLUDED.spo2_min,
        rm_ejercicio = EXCLUDED.rm_ejercicio,
        rm_kg = EXCLUDED.rm_kg,
        peso_levantado_kg = EXCLUDED.peso_levantado_kg,
        reps_fallo = EXCLUDED.reps_fallo,
        prension_kg = EXCLUDED.prension_kg,
        sit_to_stand_30s = EXCLUDED.sit_to_stand_30s,
        salto_largo_cm = EXCLUDED.salto_largo_cm,
        pasos_dia = EXCLUDED.pasos_dia,
        ipaq_categoria = EXCLUDED.ipaq_categoria,
        valida = EXCLUDED.valida;

    RETURN v_fecha;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_guardar_evaluacion_capacidad_fisica(integer,character varying,numeric,integer,numeric,integer,integer,integer,integer,character varying,numeric,integer,numeric,integer,integer,integer,character varying,boolean) OWNER TO postgres;
-- ddl-end --

-- B2: sin hora del cliente, la hora de Chile y no la UTC
-- object: public.fn_guardar_sesion_ejercicio | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_guardar_sesion_ejercicio(integer,integer,character varying,integer,timestamp,numeric,integer,integer,integer,integer,numeric,boolean,character varying,text) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_guardar_sesion_ejercicio (p_id_paciente integer, p_id_actividad_met integer, p_tipo character varying, p_duracion_min integer, p_fecha_hora timestamp DEFAULT NULL::timestamp without time zone, p_intensidad_pct numeric DEFAULT NULL::numeric, p_borg integer DEFAULT NULL::integer, p_fc_media integer DEFAULT NULL::integer, p_series integer DEFAULT NULL::integer, p_repeticiones integer DEFAULT NULL::integer, p_carga_kg numeric DEFAULT NULL::numeric, p_completada boolean DEFAULT true, p_lugar character varying DEFAULT NULL::character varying, p_notas text DEFAULT NULL::text)
	RETURNS timestamp
	LANGUAGE plpgsql
	VOLATILE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$
DECLARE
    v_fecha_hora timestamp := COALESCE(p_fecha_hora, (clock_timestamp() AT TIME ZONE 'America/Santiago'));
    v_mets numeric(4,1);
    v_peso numeric;
    v_kcal numeric(6,1);
BEGIN
    IF p_id_paciente IS NULL OR p_id_actividad_met IS NULL OR p_tipo IS NULL OR p_duracion_min IS NULL THEN
        RAISE EXCEPTION 'Paciente, actividad MET, tipo y duración son obligatorios.';
    END IF;
    IF p_duracion_min <= 0 THEN RAISE EXCEPTION 'La duración debe ser mayor a 0.'; END IF;

    SELECT cm.mets INTO v_mets FROM public.catalogo_mets cm WHERE cm.id_actividad_met = p_id_actividad_met;
    IF NOT FOUND THEN RAISE EXCEPTION 'Actividad MET ID % no encontrada.', p_id_actividad_met; END IF;

    SELECT a.peso_kg INTO v_peso
    FROM public.antropometria a
    WHERE a.paciente_id_paciente = p_id_paciente
    ORDER BY a.fecha DESC LIMIT 1;

    v_kcal := public.fn_calcular_kcal_sesion(v_mets, v_peso, p_duracion_min);

    INSERT INTO public.sesion_ejercicio (
        paciente_id_paciente, fecha_hora, id_actividad_met, tipo, duracion_min,
        intensidad_pct, borg, fc_media, mets_usado, kcal_sesion,
        series, repeticiones, carga_kg, completada, lugar, notas
    ) VALUES (
        p_id_paciente, v_fecha_hora, p_id_actividad_met, p_tipo, p_duracion_min,
        p_intensidad_pct, p_borg, p_fc_media, v_mets, v_kcal,
        p_series, p_repeticiones, p_carga_kg, COALESCE(p_completada, true), p_lugar, p_notas
    )
    ON CONFLICT (paciente_id_paciente, fecha_hora) DO UPDATE SET
        id_actividad_met = EXCLUDED.id_actividad_met,
        tipo = EXCLUDED.tipo,
        duracion_min = EXCLUDED.duracion_min,
        intensidad_pct = EXCLUDED.intensidad_pct,
        borg = EXCLUDED.borg,
        fc_media = EXCLUDED.fc_media,
        mets_usado = EXCLUDED.mets_usado,
        kcal_sesion = EXCLUDED.kcal_sesion,
        series = EXCLUDED.series,
        repeticiones = EXCLUDED.repeticiones,
        carga_kg = EXCLUDED.carga_kg,
        completada = EXCLUDED.completada,
        lugar = EXCLUDED.lugar,
        notas = EXCLUDED.notas;

    PERFORM public.fn_guardar_calculos_deportiva(p_id_paciente);

    RETURN v_fecha_hora;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_guardar_sesion_ejercicio(integer,integer,character varying,integer,timestamp,numeric,integer,integer,integer,integer,numeric,boolean,character varying,text) OWNER TO postgres;
-- ddl-end --

-- B2: sin hora del cliente, la hora de Chile y no la UTC
-- object: public.fn_guardar_control_pre_ejercicio | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_guardar_control_pre_ejercicio(integer,integer,integer,integer,integer,integer,numeric,integer,integer,numeric,boolean,boolean,timestamp) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_guardar_control_pre_ejercicio (p_id_paciente integer, p_pas integer DEFAULT NULL::integer, p_pad integer DEFAULT NULL::integer, p_fc_reposo integer DEFAULT NULL::integer, p_glicemia_mg_dl integer DEFAULT NULL::integer, p_spo2 integer DEFAULT NULL::integer, p_hb_g_dl numeric DEFAULT NULL::numeric, p_plaquetas integer DEFAULT NULL::integer, p_neutrofilos integer DEFAULT NULL::integer, p_temperatura_c numeric DEFAULT NULL::numeric, p_sintomas_agudos boolean DEFAULT false, p_usa_insulina boolean DEFAULT false, p_fecha_hora timestamp DEFAULT NULL::timestamp without time zone)
	RETURNS json
	LANGUAGE plpgsql
	VOLATILE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$
DECLARE
    v_fecha_hora timestamp := COALESCE(p_fecha_hora, (clock_timestamp() AT TIME ZONE 'America/Santiago'));
    v_sem json;
    v_cho numeric(4,1);
BEGIN
    IF p_id_paciente IS NULL THEN RAISE EXCEPTION 'Paciente es obligatorio.'; END IF;

    v_sem := public.fn_evaluar_semaforo_ejercicio(
        p_id_paciente, p_pas, p_pad, p_glicemia_mg_dl, p_spo2, p_hb_g_dl,
        p_plaquetas, p_neutrofilos, p_temperatura_c, p_sintomas_agudos, p_usa_insulina
    );

    v_cho := CASE
        WHEN p_glicemia_mg_dl IS NOT NULL AND p_glicemia_mg_dl < 100 AND p_usa_insulina THEN 15
        ELSE NULL
    END;

    INSERT INTO public.control_pre_ejercicio (
        paciente_id_paciente, fecha_hora, pas, pad, fc_reposo, glicemia_mg_dl, spo2,
        hb_g_dl, plaquetas, neutrofilos, temperatura_c, sintomas_agudos,
        cho_rescate_g, semaforo, motivo_bloqueo
    ) VALUES (
        p_id_paciente, v_fecha_hora, p_pas, p_pad, p_fc_reposo, p_glicemia_mg_dl, p_spo2,
        p_hb_g_dl, p_plaquetas, p_neutrofilos, p_temperatura_c, COALESCE(p_sintomas_agudos, false),
        v_cho, v_sem->>'semaforo', v_sem->>'motivoBloqueo'
    )
    ON CONFLICT (paciente_id_paciente, fecha_hora) DO UPDATE SET
        pas = EXCLUDED.pas,
        pad = EXCLUDED.pad,
        fc_reposo = EXCLUDED.fc_reposo,
        glicemia_mg_dl = EXCLUDED.glicemia_mg_dl,
        spo2 = EXCLUDED.spo2,
        hb_g_dl = EXCLUDED.hb_g_dl,
        plaquetas = EXCLUDED.plaquetas,
        neutrofilos = EXCLUDED.neutrofilos,
        temperatura_c = EXCLUDED.temperatura_c,
        sintomas_agudos = EXCLUDED.sintomas_agudos,
        cho_rescate_g = EXCLUDED.cho_rescate_g,
        semaforo = EXCLUDED.semaforo,
        motivo_bloqueo = EXCLUDED.motivo_bloqueo;

    RETURN json_build_object(
        'fechaHora', v_fecha_hora,
        'semaforo', v_sem->>'semaforo',
        'motivoBloqueo', v_sem->>'motivoBloqueo',
        'choRescateG', v_cho
    );
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_guardar_control_pre_ejercicio(integer,integer,integer,integer,integer,integer,numeric,integer,integer,numeric,boolean,boolean,timestamp) OWNER TO postgres;
-- ddl-end --

-- B3: la ventana de 30 días parte en el día de Chile
-- object: public.fn_obtener_citas_nutricionista | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_obtener_citas_nutricionista(integer) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_obtener_citas_nutricionista (IN p_id_nutricionista integer)
	RETURNS TABLE (fecha date, hora time, primer_nombre text, apellido_paterno text, correo text, estado text, id_paciente integer, nombre_centro text)
	LANGUAGE plpgsql
	VOLATILE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$
BEGIN
  -- Validar existencia del nutricionista
  IF NOT EXISTS (
    SELECT 1 FROM nutricionista WHERE id_nutricionista = p_id_nutricionista
  ) THEN
    RAISE EXCEPTION 'Nutricionista no encontrado.';
  END IF;

  RETURN QUERY
  SELECT
    c.fecha_hora::date AS fecha,
    c.fecha_hora::time AS hora,
    p.primer_nombre::text,
    p.apellido_paterno::text,
    p.correo::text,
    c.estado::text,
    c.paciente_id_paciente AS id_paciente,
    COALESCE(ca.nombre_centro, 'Centro de atención ya no existe')::text
  FROM cita c
  JOIN paciente p ON c.paciente_id_paciente = p.id_paciente
  LEFT JOIN centro_atencion ca ON ca.id_centro = c.id_centro
  WHERE c.nutricionista_id_nutricionista = p_id_nutricionista
    AND c.fecha_hora::date BETWEEN (clock_timestamp() AT TIME ZONE 'America/Santiago')::date AND (clock_timestamp() AT TIME ZONE 'America/Santiago')::date + INTERVAL '30 days'
  ORDER BY fecha, hora;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_obtener_citas_nutricionista(integer) OWNER TO postgres;
-- ddl-end --

-- B4: los últimos 7 días de Chile, como las horas de B2
-- object: public.fn_calcular_kcal_ejercicio_semana | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_calcular_kcal_ejercicio_semana(integer) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_calcular_kcal_ejercicio_semana (p_id_paciente integer)
	RETURNS integer
	LANGUAGE plpgsql
	STABLE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$
DECLARE
    v_total numeric;
    v_peso numeric;
BEGIN
    IF p_id_paciente IS NULL THEN RETURN NULL; END IF;

    SELECT a.peso_kg INTO v_peso
    FROM public.antropometria a
    WHERE a.paciente_id_paciente = p_id_paciente
    ORDER BY a.fecha DESC
    LIMIT 1;

    IF v_peso IS NULL OR v_peso <= 0 THEN RETURN 0; END IF;

    SELECT COALESCE(SUM(
        COALESCE(s.kcal_sesion, public.fn_calcular_kcal_sesion(COALESCE(s.mets_usado, cm.mets), v_peso, s.duracion_min))
    ), 0)
    INTO v_total
    FROM public.sesion_ejercicio s
    JOIN public.catalogo_mets cm ON cm.id_actividad_met = s.id_actividad_met
    WHERE s.paciente_id_paciente = p_id_paciente
      AND s.completada = true
      AND s.fecha_hora::date BETWEEN ((clock_timestamp() AT TIME ZONE 'America/Santiago')::date - INTERVAL '6 days') AND (clock_timestamp() AT TIME ZONE 'America/Santiago')::date;

    RETURN ROUND(v_total)::integer;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_calcular_kcal_ejercicio_semana(integer) OWNER TO postgres;
-- ddl-end --

-- B5: la edad con el día de Chile
-- object: public.fn_obtener_grupo_etario | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_obtener_grupo_etario(integer) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_obtener_grupo_etario (p_id_paciente integer)
	RETURNS character varying
	LANGUAGE plpgsql
	VOLATILE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$
DECLARE
    v_fecha_nacimiento DATE;
    v_grupo character varying;
BEGIN
    IF p_id_paciente IS NULL THEN
        RAISE EXCEPTION 'El id de paciente es obligatorio.';
    END IF;

    SELECT p.fecha_nacimiento
    INTO v_fecha_nacimiento
    FROM public.paciente p
    WHERE p.id_paciente = p_id_paciente;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Paciente ID % no encontrado.', p_id_paciente;
    END IF;
    IF v_fecha_nacimiento IS NULL THEN
        RAISE EXCEPTION 'Paciente ID % no tiene fecha de nacimiento.', p_id_paciente;
    END IF;

    v_grupo := CASE
        WHEN ((clock_timestamp() AT TIME ZONE 'America/Santiago')::date - v_fecha_nacimiento) <= 28 THEN 'Recién nacido'
        WHEN AGE((clock_timestamp() AT TIME ZONE 'America/Santiago')::date, v_fecha_nacimiento) < INTERVAL '2 years' THEN 'Lactante'
        WHEN AGE((clock_timestamp() AT TIME ZONE 'America/Santiago')::date, v_fecha_nacimiento) < INTERVAL '6 years' THEN 'Preescolar'
        WHEN AGE((clock_timestamp() AT TIME ZONE 'America/Santiago')::date, v_fecha_nacimiento) < INTERVAL '10 years' THEN 'Escolar'
        WHEN AGE((clock_timestamp() AT TIME ZONE 'America/Santiago')::date, v_fecha_nacimiento) < INTERVAL '20 years' THEN 'Adolescente'
        WHEN AGE((clock_timestamp() AT TIME ZONE 'America/Santiago')::date, v_fecha_nacimiento) < INTERVAL '60 years' THEN 'Adulto'
        ELSE 'Adulto Mayor'
    END;

    RETURN v_grupo;
EXCEPTION
    WHEN OTHERS THEN
        RAISE EXCEPTION 'Error en fn_obtener_grupo_etario para Paciente ID %: %', p_id_paciente, SQLERRM;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_obtener_grupo_etario(integer) OWNER TO postgres;
-- ddl-end --

-- B5: la edad con el día de Chile, como la fecha del registro
-- object: public.fn_guardar_requerimientos | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_guardar_requerimientos(integer,numeric,numeric,numeric) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_guardar_requerimientos (p_id_paciente integer, p_porc_prot numeric, p_porc_cho numeric, p_porc_lip numeric)
	RETURNS integer
	LANGUAGE plpgsql
	VOLATILE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$
DECLARE
    -- Variables calculadas
    v_total_kcal NUMERIC;
    v_prot_g NUMERIC; v_cho_g NUMERIC; v_lip_g NUMERIC;
    v_fibra_g NUMERIC := 30.0; v_potasio_mg NUMERIC := 4700; v_sodio_mg NUMERIC := 460;
    v_omega3_g NUMERIC; v_vita_mcg NUMERIC; v_b12_mcg NUMERIC;
    v_calcio_mg NUMERIC; v_hierro_mg NUMERIC; v_selenio_mcg NUMERIC; v_zinc_mg NUMERIC;

    -- ID y datos necesarios
    v_target_requerimiento_id INTEGER;
    v_fecha DATE;
    v_sexo CHAR(1);
    v_fecha_nacimiento DATE;
    v_edad_anos INTEGER;
    v_condicion_embarazo CHAR(1); 
    v_cond_embarazo_upper CHAR(1);
BEGIN
    -- Validación inicial 
    IF p_id_paciente IS NULL OR
       p_porc_prot IS NULL OR p_porc_cho IS NULL OR p_porc_lip IS NULL OR
       p_porc_prot < 0 OR p_porc_cho < 0 OR p_porc_lip < 0 THEN
        RAISE EXCEPTION 'Parámetros de entrada obligatorios inválidos o incompletos.';
    END IF;

    -- 1. Obtener datos del paciente
    BEGIN
        SELECT
            p.sexo, p.fecha_nacimiento,
            p.condicion_embarazo
        INTO
            v_sexo, v_fecha_nacimiento,
            v_condicion_embarazo
        FROM public.paciente p
        WHERE p.id_paciente = p_id_paciente;

        IF NOT FOUND THEN RAISE EXCEPTION 'Paciente ID % no encontrado.', p_id_paciente; END IF;
        IF v_sexo IS NULL OR v_fecha_nacimiento IS NULL OR v_condicion_embarazo IS NULL THEN
            RAISE EXCEPTION 'Paciente ID % con datos incompletos (sexo, fecha nac. o estado embarazo).', p_id_paciente;
        END IF;
        v_cond_embarazo_upper := UPPER(v_condicion_embarazo);
        IF UPPER(v_sexo) NOT IN ('M', 'F') THEN RAISE EXCEPTION 'Sexo inválido para Paciente ID %.', p_id_paciente; END IF;
        IF v_cond_embarazo_upper NOT IN ('S', 'N') THEN RAISE EXCEPTION 'Condición de embarazo inválida para Paciente ID %.', p_id_paciente; END IF;
        
    EXCEPTION WHEN OTHERS THEN RAISE EXCEPTION 'Error al obtener datos del paciente ID %: %', p_id_paciente, SQLERRM;
    END;

    -- 2. Obtener fecha de antropometría
    BEGIN
        SELECT
            a.fecha
        INTO
            v_fecha
        FROM public.antropometria a
        WHERE a.paciente_id_paciente = p_id_paciente;

        IF NOT FOUND THEN RAISE EXCEPTION 'Paciente ID % no encontrado.', p_id_paciente; END IF;
        IF v_fecha IS NULL THEN
            RAISE EXCEPTION 'Fecha de antropometría no encontrada para Paciente ID %.', p_id_paciente;
        END IF;        
    EXCEPTION WHEN OTHERS THEN RAISE EXCEPTION 'Error al obtener datos del paciente ID %: %', p_id_paciente, SQLERRM;
    END;

    -- 3. Calcular Edad
    v_edad_anos := EXTRACT(YEAR FROM AGE((clock_timestamp() AT TIME ZONE 'America/Santiago')::date, v_fecha_nacimiento));
    IF v_edad_anos < 0 THEN RAISE EXCEPTION 'Fecha de nacimiento inválida para Paciente ID %.', p_id_paciente; END IF;

    -- 4. Calcular Kcal Totales (llamando a la función con los datos de embarazo obtenidos)
    BEGIN
        v_total_kcal := public.fn_calcular_kcal(p_id_paciente);
        IF v_total_kcal IS NULL THEN RAISE EXCEPTION 'No se pudieron calcular las Kcal base para paciente ID %.', p_id_paciente; END IF;
    EXCEPTION WHEN OTHERS THEN RAISE EXCEPTION 'Error al llamar a calcular_kcal para paciente ID %: %', p_id_paciente, SQLERRM;
    END;

    -- 5. Calcular Macros 
    v_prot_g := ROUND((v_total_kcal * (p_porc_prot / 100.0)) / 4.0, 1);
    v_cho_g  := ROUND((v_total_kcal * (p_porc_cho / 100.0)) / 4.0, 1);
    v_lip_g  := ROUND((v_total_kcal * (p_porc_lip / 100.0)) / 9.0, 1);

    -- 6. Calcular Micros (usando v_cond_embarazo_upper obtenido de Paciente)
    IF v_cond_embarazo_upper = 'S' AND UPPER(v_sexo) = 'F' THEN v_omega3_g := 3.4;
    ELSIF v_cond_embarazo_upper = 'N' AND UPPER(v_sexo) = 'F' THEN v_omega3_g := 3.1;
    ELSIF UPPER(v_sexo) = 'M' THEN v_omega3_g := 3.6;
    ELSE v_omega3_g := NULL;
    END IF;

    -- Vitamina A
    IF v_cond_embarazo_upper = 'S' AND UPPER(v_sexo) = 'F' THEN v_vita_mcg := 770;
    ELSIF v_cond_embarazo_upper = 'N' AND UPPER(v_sexo) = 'F' THEN v_vita_mcg := 700;
    ELSIF UPPER(v_sexo) = 'M' THEN v_vita_mcg := 900;
    ELSE v_vita_mcg := NULL;
    END IF;

    -- Vitamina B12
    IF v_cond_embarazo_upper = 'S' THEN v_b12_mcg := 2.6;
    ELSE v_b12_mcg := 2.4;
    END IF;

    -- Calcio
    IF v_edad_anos >= 19 AND v_edad_anos <= 50 THEN v_calcio_mg := 700;
    ELSIF v_edad_anos >= 51 AND v_edad_anos <= 70 THEN 
        IF UPPER(v_sexo) = 'F' THEN v_calcio_mg := 1200;
        ELSE v_calcio_mg := 1000;
        END IF;
    ELSIF v_edad_anos >= 71 THEN 
        v_calcio_mg := 1200;
    ELSE v_calcio_mg := NULL;
    END IF;

    -- Hierro
    IF v_cond_embarazo_upper = 'S' AND UPPER(v_sexo) = 'F' THEN v_hierro_mg := 27;
    ELSIF v_edad_anos >= 19 THEN 
        IF v_edad_anos <= 50 AND UPPER(v_sexo) = 'F' THEN v_hierro_mg := 18;
        ELSE v_hierro_mg := 8;
        END IF;
    ELSE v_hierro_mg := NULL;
    END IF;

    -- Selenio
    IF v_cond_embarazo_upper = 'S' THEN v_selenio_mcg := 60;
    ELSE v_selenio_mcg := 55;
    END IF;

    -- Zinc
    IF v_cond_embarazo_upper = 'S' AND UPPER(v_sexo) = 'F' THEN v_zinc_mg := 11;
    ELSIF v_cond_embarazo_upper = 'N' AND UPPER(v_sexo) = 'F' THEN v_zinc_mg := 8;
    ELSIF UPPER(v_sexo) = 'M' THEN v_zinc_mg := 11;
    ELSE v_zinc_mg := NULL;
    END IF;
    -- << FIN Cálculo Requerimientos >> --

    -- << LÓGICA UPSERT >> --
    v_fecha := (clock_timestamp() AT TIME ZONE 'America/Santiago')::date;

    UPDATE public.Requerimiento
    SET
        fecha                  = v_fecha,
        requerimiento_calorico      = v_total_kcal,
        requerimiento_proteinas     = v_prot_g,
        requerimiento_carbohidratos = v_cho_g,
        requerimiento_lipidos       = v_lip_g,
        requerimiento_n3            = v_omega3_g,
        requerimiento_vita          = v_vita_mcg,
        requerimiento_b12           = v_b12_mcg,
        requerimiento_calcio        = v_calcio_mg,
        requerimiento_hierro        = v_hierro_mg,
        requerimiento_selenio       = v_selenio_mcg,
        requerimiento_zinc          = v_zinc_mg,
        requerimiento_potasio       = v_potasio_mg,
        requerimiento_sodio         = v_sodio_mg
    WHERE id_paciente = p_id_paciente -- Condición para encontrar la fila a actualizar
    RETURNING id_requerimientos INTO v_target_requerimiento_id;

    -- 7. Verificar si la actualización encontró y modificó una fila
    IF FOUND THEN
        -- Éxito en UPDATE: Devolver el ID existente (la secuencia no avanzó)
        RETURN v_target_requerimiento_id;
    END IF;

    -- 8. Si no se encontró para actualizar (FOUND es FALSE), realizar el INSERT
    BEGIN
        INSERT INTO public.Requerimiento (
            id_paciente, fecha,
            requerimiento_calorico, requerimiento_proteinas, requerimiento_carbohidratos,
            requerimiento_lipidos, requerimiento_n3, requerimiento_vita,
            requerimiento_b12, requerimiento_calcio, requerimiento_hierro,
            requerimiento_selenio, requerimiento_zinc, requerimiento_potasio,
            requerimiento_sodio
        ) VALUES (
            p_id_paciente, v_fecha,
            v_total_kcal, v_prot_g, v_cho_g, v_lip_g, v_omega3_g, v_vita_mcg,
            v_b12_mcg, v_calcio_mg, v_hierro_mg, v_selenio_mcg, v_zinc_mg,
            v_potasio_mg, v_sodio_mg
        )
        RETURNING id_requerimientos INTO v_target_requerimiento_id;

        -- Éxito en INSERT: Devolver el nuevo ID (la secuencia avanzó correctamente)
        RETURN v_target_requerimiento_id;

    EXCEPTION
        WHEN unique_violation THEN
             RAISE EXCEPTION 'Conflicto de unicidad al insertar requerimiento para paciente ID % después de fallo en UPDATE.', p_id_paciente;
        WHEN OTHERS THEN RAISE EXCEPTION 'Error durante INSERT en Requerimiento para paciente ID %: %', p_id_paciente, SQLERRM;
    END;

EXCEPTION
    WHEN foreign_key_violation THEN RAISE EXCEPTION 'Error de FK al guardar requerimientos para paciente ID %.', p_id_paciente;
    WHEN OTHERS THEN RAISE EXCEPTION 'Error inesperado en fn_guardar_requerimientos para paciente ID %: %', p_id_paciente, SQLERRM;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_guardar_requerimientos(integer,numeric,numeric,numeric) OWNER TO postgres;
-- ddl-end --

-- B6: el vínculo con la hora de Chile, como el resto de cita.fecha_hora
-- object: public.fn_registrar_paciente | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_registrar_paciente(character varying,character,character varying,character varying,date,character,character varying,integer,character varying,character varying,character varying,character varying) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_registrar_paciente (p_rut_paciente character varying, p_dv character, p_primer_nombre character varying, p_apellido_paterno character varying, p_fecha_nacimiento date, p_sexo character, p_correo character varying, p_id_nutricionista integer, p_contrasena_hash character varying, p_segundo_nombre character varying DEFAULT NULL::character varying, p_apellido_materno character varying DEFAULT NULL::character varying, p_telefono character varying DEFAULT NULL::character varying)
	RETURNS integer
	LANGUAGE plpgsql
	VOLATILE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$
DECLARE
    v_id_paciente integer;
BEGIN
    -- Insertar paciente con la contraseña provisional ya hasheada por la API
    INSERT INTO public.paciente (
        id_paciente, rut_paciente, dv, primer_nombre, segundo_nombre,
        apellido_paterno, apellido_materno, correo, contrasena,
        fecha_nacimiento, telefono, sexo
    )
    VALUES (
        nextval('public.paciente_id_paciente_seq'), p_rut_paciente, p_dv, p_primer_nombre, p_segundo_nombre,
        p_apellido_paterno, p_apellido_materno, p_correo, p_contrasena_hash,
        p_fecha_nacimiento, p_telefono, p_sexo
    )
    RETURNING id_paciente INTO v_id_paciente;

    -- Insertar cita automática
    INSERT INTO public.cita (fecha_hora, estado, paciente_id_paciente, nutricionista_id_nutricionista)
    VALUES ((clock_timestamp() AT TIME ZONE 'America/Santiago'), 'Vinculado', v_id_paciente, p_id_nutricionista);

    RETURN v_id_paciente;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_registrar_paciente(character varying,character,character varying,character varying,date,character,character varying,integer,character varying,character varying,character varying,character varying) OWNER TO postgres;
-- ddl-end --

-- B6: el vínculo con la hora de Chile, como el resto de cita.fecha_hora
-- object: public.fn_solicitar_cita | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_solicitar_cita(integer,integer,integer,character varying,text) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_solicitar_cita (p_id_paciente integer, p_id_disponibilidad integer, p_id_centro integer, p_motivo_consulta character varying DEFAULT NULL::character varying, p_notas text DEFAULT NULL::text)
	RETURNS text
	LANGUAGE plpgsql
	VOLATILE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$
DECLARE
  v_estado_disponibilidad VARCHAR(30);
  v_fecha DATE;
  v_hora TIME;
  v_id_nutricionista INTEGER;
  v_fecha_hora TIMESTAMP;
  v_ya_vinculado BOOLEAN;
  v_ya_reservado_en_dia BOOLEAN;
  v_vinculo_creado BOOLEAN := FALSE;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM paciente WHERE id_paciente = p_id_paciente
  ) THEN
    RETURN 'El paciente especificado no existe.';
  END IF;

  SELECT estado, fecha, hora, nutricionista_id_nutricionista
  INTO v_estado_disponibilidad, v_fecha, v_hora, v_id_nutricionista
  FROM disponibilidad
  WHERE id_disponibilidad = p_id_disponibilidad;

  IF NOT FOUND THEN
    RETURN 'La disponibilidad no existe.';
  END IF;

  IF v_estado_disponibilidad <> 'Disponible' THEN
    RETURN 'La disponibilidad no está disponible para reserva.';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM cita
    WHERE paciente_id_paciente = p_id_paciente
      AND nutricionista_id_nutricionista = v_id_nutricionista
      AND DATE(fecha_hora) = v_fecha
      AND estado IN ('Reservada', 'Solicitada')
  ) INTO v_ya_reservado_en_dia;

  IF v_ya_reservado_en_dia THEN
    RETURN 'Ya tienes una cita pendiente con este paciente en ese día.';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM cita
    WHERE paciente_id_paciente = p_id_paciente
      AND nutricionista_id_nutricionista = v_id_nutricionista
      AND estado = 'Vinculado'
  ) INTO v_ya_vinculado;

  IF NOT v_ya_vinculado THEN
    INSERT INTO cita (
      fecha_hora, estado, paciente_id_paciente,
      nutricionista_id_nutricionista, id_centro
    )
    VALUES (
      (clock_timestamp() AT TIME ZONE 'America/Santiago'), 'Vinculado', p_id_paciente,
      v_id_nutricionista, p_id_centro
    );
    v_vinculo_creado := TRUE;
  END IF;

  UPDATE disponibilidad
  SET estado = 'Reservada'
  WHERE id_disponibilidad = p_id_disponibilidad;

  v_fecha_hora := make_timestamp(
    EXTRACT(YEAR FROM v_fecha)::int,
    EXTRACT(MONTH FROM v_fecha)::int,
    EXTRACT(DAY FROM v_fecha)::int,
    EXTRACT(HOUR FROM v_hora)::int,
    EXTRACT(MINUTE FROM v_hora)::int,
    0
  );

  -- ✅ Reutilizar si existe cita cancelada
  UPDATE cita
  SET estado = 'Reservada',
      motivo_consulta = p_motivo_consulta,
      notas = p_notas,
      id_centro = p_id_centro
  WHERE paciente_id_paciente = p_id_paciente
    AND nutricionista_id_nutricionista = v_id_nutricionista
    AND fecha_hora = v_fecha_hora
    AND estado = 'Cancelada';

  IF NOT FOUND THEN
    INSERT INTO cita (
      fecha_hora, estado, motivo_consulta,
      paciente_id_paciente, nutricionista_id_nutricionista,
      notas, id_centro
    )
    VALUES (
      v_fecha_hora, 'Reservada', p_motivo_consulta,
      p_id_paciente, v_id_nutricionista,
      p_notas, p_id_centro
    );
  END IF;

  IF v_vinculo_creado THEN
    RETURN 'Cita reservada exitosamente. Se ha creado un nuevo vínculo con el nutricionista.';
  ELSE
    RETURN 'Cita reservada exitosamente.';
  END IF;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_solicitar_cita(integer,integer,integer,character varying,text) OWNER TO postgres;
-- ddl-end --

-- B6: el vínculo con la hora de Chile, como el resto de cita.fecha_hora
-- object: public.fn_paciente_solicitar_cita | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_paciente_solicitar_cita(integer,integer,integer,character varying) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_paciente_solicitar_cita (p_id_paciente integer, p_id_disponibilidad integer, p_id_centro integer, p_motivo_consulta character varying DEFAULT NULL::character varying)
	RETURNS text
	LANGUAGE plpgsql
	VOLATILE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$
DECLARE
  v_estado_disponibilidad VARCHAR(30);
  v_fecha DATE;
  v_hora TIME;
  v_id_nutricionista INTEGER;
  v_fecha_hora TIMESTAMP;
  v_ya_vinculado BOOLEAN;
  v_ya_reservado_en_dia BOOLEAN;
  v_vinculo_creado BOOLEAN := FALSE;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM paciente WHERE id_paciente = p_id_paciente
  ) THEN
    RETURN 'El paciente especificado no existe.';
  END IF;

  SELECT estado, fecha, hora, nutricionista_id_nutricionista
  INTO v_estado_disponibilidad, v_fecha, v_hora, v_id_nutricionista
  FROM disponibilidad
  WHERE id_disponibilidad = p_id_disponibilidad;

  IF NOT FOUND THEN
    RETURN 'La disponibilidad no existe.';
  END IF;

  IF v_estado_disponibilidad <> 'Disponible' THEN
    RETURN 'La disponibilidad no está disponible para reserva.';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM cita
    WHERE paciente_id_paciente = p_id_paciente
      AND nutricionista_id_nutricionista = v_id_nutricionista
      AND DATE(fecha_hora) = v_fecha
      AND estado IN ('Reservada', 'Solicitada')
  ) INTO v_ya_reservado_en_dia;

  IF v_ya_reservado_en_dia THEN
    RETURN 'Ya tienes una cita pendiente con este nutricionista en ese día.';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM cita
    WHERE paciente_id_paciente = p_id_paciente
      AND nutricionista_id_nutricionista = v_id_nutricionista
      AND estado = 'Vinculado'
  ) INTO v_ya_vinculado;

  IF NOT v_ya_vinculado THEN
    INSERT INTO cita (
      fecha_hora,
      estado,
      paciente_id_paciente,
      nutricionista_id_nutricionista
    )
    VALUES (
      (clock_timestamp() AT TIME ZONE 'America/Santiago'),
      'Vinculado',
      p_id_paciente,
      v_id_nutricionista
    );
    v_vinculo_creado := TRUE;
  END IF;

  UPDATE disponibilidad
  SET estado = 'Reservada'
  WHERE id_disponibilidad = p_id_disponibilidad;

  v_fecha_hora := make_timestamp(
    EXTRACT(YEAR FROM v_fecha)::int,
    EXTRACT(MONTH FROM v_fecha)::int,
    EXTRACT(DAY FROM v_fecha)::int,
    EXTRACT(HOUR FROM v_hora)::int,
    EXTRACT(MINUTE FROM v_hora)::int,
    0
  );

  UPDATE cita
  SET estado = 'Solicitada',
      motivo_consulta = p_motivo_consulta,
      id_centro = p_id_centro
  WHERE paciente_id_paciente = p_id_paciente
    AND nutricionista_id_nutricionista = v_id_nutricionista
    AND fecha_hora = v_fecha_hora
    AND estado = 'Cancelada';

  IF NOT FOUND THEN
    INSERT INTO cita (
      fecha_hora,
      estado,
      motivo_consulta,
      paciente_id_paciente,
      nutricionista_id_nutricionista,
      id_centro
    )
    VALUES (
      v_fecha_hora,
      'Solicitada',
      p_motivo_consulta,
      p_id_paciente,
      v_id_nutricionista,
      p_id_centro
    );
  END IF;

  IF v_vinculo_creado THEN
    RETURN 'Cita solicitada exitosamente. Se ha creado un nuevo vínculo con el nutricionista.';
  ELSE
    RETURN 'Cita solicitada exitosamente. Ya existía un vínculo con el nutricionista.';
  END IF;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_paciente_solicitar_cita(integer,integer,integer,character varying) OWNER TO postgres;
-- ddl-end --


-- -----------------------------------------------------------------------------
-- 3. Valores por defecto
--
-- Hoy no se usan: las funciones y las rutas siempre mandan la fecha. Quedan para que un
-- INSERT sin fecha tampoco quede en UTC.
-- -----------------------------------------------------------------------------

ALTER TABLE public.calculos_diabetes ALTER COLUMN fecha SET DEFAULT ((clock_timestamp() AT TIME ZONE 'America/Santiago'::text))::date;
ALTER TABLE public.registro_glicemia ALTER COLUMN fecha SET DEFAULT ((clock_timestamp() AT TIME ZONE 'America/Santiago'::text))::date;
ALTER TABLE public.perfil_deportivo ALTER COLUMN fecha SET DEFAULT ((clock_timestamp() AT TIME ZONE 'America/Santiago'::text))::date;
ALTER TABLE public.calculos_deportiva ALTER COLUMN fecha SET DEFAULT ((clock_timestamp() AT TIME ZONE 'America/Santiago'::text))::date;
ALTER TABLE public.maduracion_puberal ALTER COLUMN fecha SET DEFAULT ((clock_timestamp() AT TIME ZONE 'America/Santiago'::text))::date;
ALTER TABLE public.calculos_pediatria ALTER COLUMN fecha SET DEFAULT ((clock_timestamp() AT TIME ZONE 'America/Santiago'::text))::date;
ALTER TABLE public.prescripcion_formula ALTER COLUMN fecha SET DEFAULT ((clock_timestamp() AT TIME ZONE 'America/Santiago'::text))::date;
ALTER TABLE public.perfil_renal ALTER COLUMN fecha SET DEFAULT ((clock_timestamp() AT TIME ZONE 'America/Santiago'::text))::date;
ALTER TABLE public.laboratorio_renal ALTER COLUMN fecha SET DEFAULT ((clock_timestamp() AT TIME ZONE 'America/Santiago'::text))::date;
ALTER TABLE public.evaluacion_nutricional_renal ALTER COLUMN fecha SET DEFAULT ((clock_timestamp() AT TIME ZONE 'America/Santiago'::text))::date;
ALTER TABLE public.calculos_renal ALTER COLUMN fecha SET DEFAULT ((clock_timestamp() AT TIME ZONE 'America/Santiago'::text))::date;
ALTER TABLE public.control_peso_dialisis ALTER COLUMN fecha SET DEFAULT ((clock_timestamp() AT TIME ZONE 'America/Santiago'::text))::date;
ALTER TABLE public.bano_peritoneal ALTER COLUMN fecha SET DEFAULT ((clock_timestamp() AT TIME ZONE 'America/Santiago'::text))::date;
ALTER TABLE public.sesion_ejercicio ALTER COLUMN fecha_hora SET DEFAULT (clock_timestamp() AT TIME ZONE 'America/Santiago'::text);
ALTER TABLE public.control_pre_ejercicio ALTER COLUMN fecha_hora SET DEFAULT (clock_timestamp() AT TIME ZONE 'America/Santiago'::text);

COMMIT;


-- =============================================================================
-- Verificación rápida (la prueba completa es prueba_migracion_07_zona_horaria.sql)
--
-- Las 17 funciones usan America/Santiago y ninguna conserva CURRENT_DATE, CURRENT_TIMESTAMP
-- ni now(): las dos columnas deben decir 17 y 0.
-- SELECT count(*) FILTER (WHERE d LIKE '%America/Santiago%') AS con_santiago,
--        count(*) FILTER (WHERE d ~* 'current_date|current_timestamp|\mnow\(\)') AS con_utc
--   FROM (SELECT pg_get_functiondef(p.oid) AS d FROM pg_proc p
--          WHERE p.pronamespace = 'public'::regnamespace
--            AND p.proname IN ('fn_guardar_calculos_diabetes','fn_guardar_registro_glicemia',
--                'fn_guardar_diagnosticos_medicos','fn_guardar_esquema_insulinoterapia',
--                'fn_guardar_perfil_deportivo','fn_guardar_calculos_deportiva',
--                'fn_guardar_prescripcion_ejercicio','fn_guardar_evaluacion_capacidad_fisica',
--                'fn_guardar_sesion_ejercicio','fn_guardar_control_pre_ejercicio',
--                'fn_obtener_citas_nutricionista','fn_calcular_kcal_ejercicio_semana',
--                'fn_obtener_grupo_etario','fn_guardar_requerimientos','fn_registrar_paciente',
--                'fn_solicitar_cita','fn_paciente_solicitar_cita')) f;
-- =============================================================================
