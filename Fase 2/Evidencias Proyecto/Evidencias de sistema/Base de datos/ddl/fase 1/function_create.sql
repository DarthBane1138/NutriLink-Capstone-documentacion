-- object: public.obtener_grupo_alimenticio | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.obtener_grupo_alimenticio() CASCADE;
CREATE OR REPLACE FUNCTION public.obtener_grupo_alimenticio ()
	RETURNS TABLE (descripcion character varying, aporte_calorico numeric, aporte_proteina numeric, aporte_lipidos numeric, aporte_carbohidratos numeric)
	LANGUAGE plpgsql
	VOLATILE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$
BEGIN
    RETURN QUERY
    SELECT 
        ga.descripcion,
        ga.aporte_calorico,
        ga.aporte_proteina,
        ga.aporte_lipidos,
        ga.aporte_carbohidratos
    FROM grupo_alimenticio ga;
EXCEPTION
    WHEN OTHERS THEN
        RAISE EXCEPTION 'Error al obtener datos del grupo_alimenticio: %', SQLERRM;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.obtener_grupo_alimenticio() OWNER TO postgres;
-- ddl-end --

-- object: public.fn_obtener_nutricionista | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_obtener_nutricionista(character varying,character varying) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_obtener_nutricionista (IN p_correo character varying, IN p_contrasena character varying)
	RETURNS TABLE (id_nutricionista integer, rut_nutricionista character varying, dv character, primer_nombre character varying, segundo_nombre character varying, apellido_paterno character varying, apellido_materno character varying, fecha_nacimiento date, correo character varying, contrasena character varying, foto bytea, telefono character varying)
	LANGUAGE plpgsql
	VOLATILE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$
BEGIN
    -- Verificar si el correo existe
    IF NOT EXISTS (
        SELECT 1 FROM nutricionista n WHERE n.correo = p_correo
    ) THEN
        RAISE EXCEPTION 'Correo no registrado';
    END IF;

    -- Verificar si la contraseña coincide para ese correo
    IF NOT EXISTS (
        SELECT 1 FROM nutricionista n WHERE n.correo = p_correo AND n.contrasena = p_contrasena
    ) THEN
        RAISE EXCEPTION 'Contraseña incorrecta';
    END IF;

    -- Si ambas condiciones se cumplen, retornar los datos
    RETURN QUERY
    SELECT 
        n.id_nutricionista,
        n.rut_nutricionista,
        n.dv,
        n.primer_nombre,
        n.segundo_nombre,
        n.apellido_paterno,
        n.apellido_materno,
        n.fecha_nacimiento,
        n.correo,
        n.contrasena,
        n.foto,
        n.telefono
    FROM nutricionista n
    WHERE n.correo = p_correo
      AND n.contrasena = p_contrasena;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_obtener_nutricionista(character varying,character varying) OWNER TO postgres;
-- ddl-end --

-- object: public.modificar_nutricionista | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.modificar_nutricionista(character varying,character varying,character varying,character varying,character varying,character varying,date,bytea,character varying) CASCADE;
CREATE OR REPLACE FUNCTION public.modificar_nutricionista (p_correo character varying, p_contrasena character varying, p_primer_nombre character varying DEFAULT NULL::character varying, p_segundo_nombre character varying DEFAULT NULL::character varying, p_apellido_paterno character varying DEFAULT NULL::character varying, p_apellido_materno character varying DEFAULT NULL::character varying, p_fecha_nacimiento date DEFAULT NULL::date, p_foto bytea DEFAULT NULL::bytea, p_telefono character varying DEFAULT NULL::character varying)
	RETURNS void
	LANGUAGE plpgsql
	VOLATILE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$
DECLARE
    existe_correo BOOLEAN;
    coincide_credencial BOOLEAN;
    sql TEXT := 'UPDATE nutricionista SET ';
    updates TEXT := '';
BEGIN
    -- Validaciones
    SELECT EXISTS (SELECT 1 FROM nutricionista WHERE correo = p_correo)
    INTO existe_correo;

    IF NOT existe_correo THEN
        RAISE EXCEPTION 'Correo no registrado';
    END IF;

    SELECT EXISTS (
        SELECT 1 FROM nutricionista 
        WHERE correo = p_correo AND contrasena = p_contrasena
    )
    INTO coincide_credencial;

    IF NOT coincide_credencial THEN
        RAISE EXCEPTION 'Contraseña incorrecta';
    END IF;

    -- Construcción dinámica del SET
    IF p_primer_nombre IS NOT NULL THEN
        updates := updates || 'primer_nombre = ' || quote_literal(p_primer_nombre) || ', ';
    END IF;

    IF p_segundo_nombre IS NOT NULL THEN
        updates := updates || 'segundo_nombre = ' || quote_literal(p_segundo_nombre) || ', ';
    END IF;

    IF p_apellido_paterno IS NOT NULL THEN
        updates := updates || 'apellido_paterno = ' || quote_literal(p_apellido_paterno) || ', ';
    END IF;

    IF p_apellido_materno IS NOT NULL THEN
        updates := updates || 'apellido_materno = ' || quote_literal(p_apellido_materno) || ', ';
    END IF;

    IF p_fecha_nacimiento IS NOT NULL THEN
        updates := updates || 'fecha_nacimiento = ' || quote_literal(p_fecha_nacimiento) || ', ';
    END IF;

    IF p_foto IS NOT NULL THEN
        updates := updates || 'foto = ' || quote_literal(encode(p_foto, 'escape')) || '::bytea, ';
    END IF;

    IF p_telefono IS NOT NULL THEN
        updates := updates || 'telefono = ' || quote_literal(p_telefono) || ', ';
    END IF;

    -- Si no hay campos para actualizar
    IF updates = '' THEN
        RAISE EXCEPTION 'No se proporcionaron campos para actualizar.';
    END IF;

    -- Quitar última coma y espacio
    updates := left(updates, length(updates) - 2);

    -- Finalizar SQL
    sql := sql || updates || ' WHERE correo = ' || quote_literal(p_correo) ||
           ' AND contrasena = ' || quote_literal(p_contrasena);

    -- Ejecutar
    EXECUTE sql;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.modificar_nutricionista(character varying,character varying,character varying,character varying,character varying,character varying,date,bytea,character varying) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_eliminar_nutricionista_id | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_eliminar_nutricionista_id(integer) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_eliminar_nutricionista_id (p_id_nutricionista integer)
	RETURNS text
	LANGUAGE plpgsql
	VOLATILE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$
BEGIN
    -- Validar si existe el nutricionista
    IF NOT EXISTS (
        SELECT 1 FROM nutricionista WHERE id_nutricionista = p_id_nutricionista
    ) THEN
        RAISE EXCEPTION 'No existe un nutricionista con el ID %', p_id_nutricionista;
    END IF;

    -- Eliminar al nutricionista
    DELETE FROM nutricionista
    WHERE id_nutricionista = p_id_nutricionista;

    RETURN 'Nutricionista eliminado correctamente por ID.';
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_eliminar_nutricionista_id(integer) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_eliminar_nutricionista | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_eliminar_nutricionista(character varying,character varying) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_eliminar_nutricionista (p_correo character varying, p_contrasena character varying)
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
    v_id_nutricionista INTEGER;
BEGIN
    -- Verificar correo y contraseña al mismo tiempo y obtener el ID
    SELECT id_nutricionista INTO v_id_nutricionista
    FROM nutricionista
    WHERE correo = p_correo AND contrasena = p_contrasena;

    IF NOT FOUND THEN
        -- Verificar si el correo existe para mensaje más preciso
        IF EXISTS (SELECT 1 FROM nutricionista WHERE correo = p_correo) THEN
            RAISE EXCEPTION 'Contraseña incorrecta.';
        ELSE
            RAISE EXCEPTION 'Correo no registrado.';
        END IF;
    END IF;

    -- Eliminar las citas asociadas al nutricionista
    DELETE FROM cita
    WHERE nutricionista_id_nutricionista = v_id_nutricionista;

	-- Eliminar las especialidades asociadas al nutricionista
    DELETE FROM especialidad_nutricionista
    WHERE nutricionista_id_nutricionista = v_id_nutricionista;

	-- Cuando se implemente el calendario vamos a tener que incorporar la eliminación acá

    -- Eliminar al nutricionista
    DELETE FROM nutricionista
    WHERE id_nutricionista = v_id_nutricionista;

    RETURN 'Nutricionista eliminado correctamente.';
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_eliminar_nutricionista(character varying,character varying) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_obtener_nutricionista_id | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_obtener_nutricionista_id(integer) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_obtener_nutricionista_id (IN p_id_nutricionista integer)
	RETURNS TABLE (id_nutricionista integer, rut_nutricionista character varying, dv character, primer_nombre character varying, segundo_nombre character varying, apellido_paterno character varying, apellido_materno character varying, fecha_nacimiento date, correo character varying, contrasena character varying, foto bytea, telefono character varying)
	LANGUAGE plpgsql
	VOLATILE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$
BEGIN
    -- Verificar si el ID existe
    IF NOT EXISTS (
        SELECT 1 FROM nutricionista n WHERE n.id_nutricionista = p_id_nutricionista
    ) THEN
        RAISE EXCEPTION 'ID de nutricionista no registrado';
    END IF;

    -- Retornar los datos del nutricionista
    RETURN QUERY
    SELECT 
        n.id_nutricionista,
        n.rut_nutricionista,
        n.dv,
        n.primer_nombre,
        n.segundo_nombre,
        n.apellido_paterno,
        n.apellido_materno,
        n.fecha_nacimiento,
        n.correo,
        n.contrasena,
        n.foto,
        n.telefono
    FROM nutricionista n
    WHERE n.id_nutricionista = p_id_nutricionista;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_obtener_nutricionista_id(integer) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_obtener_nutricionistas | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_obtener_nutricionistas() CASCADE;
CREATE OR REPLACE FUNCTION public.fn_obtener_nutricionistas ()
	RETURNS TABLE (id_nutricionista integer, rut_nutricionista character varying, dv character, primer_nombre character varying, segundo_nombre character varying, apellido_paterno character varying, apellido_materno character varying, fecha_nacimiento date, correo character varying, contrasena character varying, foto bytea, telefono character varying)
	LANGUAGE plpgsql
	VOLATILE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$
BEGIN
    RETURN QUERY
    SELECT 
        n.id_nutricionista,
        n.rut_nutricionista,
        n.dv,
        n.primer_nombre,
        n.segundo_nombre,
        n.apellido_paterno,
        n.apellido_materno,
        n.fecha_nacimiento,
        n.correo,
        n.contrasena,
        n.foto,
        n.telefono
    FROM nutricionista n;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_obtener_nutricionistas() OWNER TO postgres;
-- ddl-end --

-- object: public.fn_modificar_contrasena | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_modificar_contrasena(character varying,character varying,character varying) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_modificar_contrasena (p_correo character varying, p_contrasena_actual character varying, p_contrasena_nueva character varying)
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
    correo_existe BOOLEAN;
    credenciales_validas BOOLEAN;
BEGIN
    -- Verificar si el correo existe
    SELECT EXISTS (
        SELECT 1 FROM nutricionista WHERE correo = p_correo
    ) INTO correo_existe;

    IF NOT correo_existe THEN
        RETURN 'ERROR: Correo no registrado';
    END IF;

    -- Verificar si la contraseña actual es correcta
    SELECT EXISTS (
        SELECT 1 FROM nutricionista 
        WHERE correo = p_correo AND contrasena = p_contrasena_actual
    ) INTO credenciales_validas;

    IF NOT credenciales_validas THEN
        RETURN 'ERROR: Contraseña actual incorrecta';
    END IF;

    -- Actualizar contraseña
    UPDATE nutricionista
    SET contrasena = p_contrasena_nueva
    WHERE correo = p_correo;

    RETURN 'Contraseña modificada exitosamente';
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_modificar_contrasena(character varying,character varying,character varying) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_obtener_todos_pacientes | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_obtener_todos_pacientes() CASCADE;
CREATE OR REPLACE FUNCTION public.fn_obtener_todos_pacientes ()
	RETURNS TABLE (id_paciente integer, rut_paciente character varying, dv character, primer_nombre character varying, segundo_nombre character varying, apellido_paterno character varying, apellido_materno character varying, correo character varying, contrasena character varying, fecha_nacimiento date, telefono character varying, sexo character, notas_varias text, ocupacion character varying, horario_laboral character varying, conviviente character varying, etapa_cambio_psicologico character varying, antecedentes_morbidos character varying, antecedentes_familiares character varying, semana_gestacion numeric, condicion_embarazo character, medicamentos_actuales character varying, id_actividad_fisica integer, id_factor_patologico integer)
	LANGUAGE plpgsql
	VOLATILE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$
BEGIN
    RETURN QUERY
    SELECT 
        paciente.id_paciente,
        paciente.rut_paciente,
        paciente.dv,
        paciente.primer_nombre,
        paciente.segundo_nombre,
        paciente.apellido_paterno,
        paciente.apellido_materno,
        paciente.correo,
        paciente.contrasena,
        paciente.fecha_nacimiento,
        paciente.telefono,
        paciente.sexo,
        paciente.notas_varias,
        paciente.ocupacion,
        paciente.horario_laboral,
        paciente.conviviente,
        paciente.etapa_cambio_psicologico,
        paciente.antecedentes_morbidos,
        paciente.antecedentes_familiares,
        paciente.semana_gestacion,
        paciente.condicion_embarazo,
        paciente.medicamentos_actuales,
        paciente.id_actividad_fisica,
        paciente.id_factor_patologico
    FROM paciente;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_obtener_todos_pacientes() OWNER TO postgres;
-- ddl-end --

-- object: public.fn_calcular_ict | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_calcular_ict(integer,date) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_calcular_ict (p_paciente_id integer, p_fecha date)
	RETURNS numeric
	LANGUAGE plpgsql
	VOLATILE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$
DECLARE
    v_circunferencia_cintura_cm NUMERIC; 
    v_talla_cm NUMERIC;
   	v_ict NUMERIC;
BEGIN
    -- 1. Obtener circunferencia de cintura y talla para el paciente y fecha especificados
    SELECT 
        a.circunferencia_cintura_cm,
        a.talla_cm
    INTO 
        v_circunferencia_cintura_cm, 
        v_talla_cm
    FROM public.antropometria a 
    WHERE a.paciente_id_paciente = p_paciente_id 
      AND a.fecha = p_fecha;

    -- 2. Verificar si se encontró el registro
    IF NOT FOUND THEN
        RETURN NULL; 
        RAISE EXCEPTION 'No se encontró registro de antropometría para paciente ID: % y fecha: %', p_paciente_id, p_fecha;
    END IF;

    -- 3. Validar que los datos necesarios no sean NULL ni menores a cero
    IF v_circunferencia_cintura_cm IS NULL OR v_talla_cm IS NULL OR v_circunferencia_cintura_cm <= 0 OR v_talla_cm <= 0 THEN
        RETURN NULL;
    END IF;
    
    -- 4. Calcular el ICT: circunferencia de cintura en cm / talla en cm
    v_ict := v_circunferencia_cintura_cm / v_talla_cm;

    -- 5. Redondear el resultado a 2 decimales
    v_ict := ROUND(v_ict, 2);

    -- 6. Devolver el ICT calculado
    RETURN v_ict;

EXCEPTION
    WHEN division_by_zero THEN
        RAISE EXCEPTION 'Error al calcular ICT para paciente ID % y fecha %: División por cero (Talla inválida).', p_paciente_id, p_fecha;
    WHEN OTHERS THEN
        RAISE EXCEPTION 'Error inesperado al calcular ICT para paciente ID % y fecha %: %', p_paciente_id, p_fecha, SQLERRM;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_calcular_ict(integer,date) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_calcular_imc | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_calcular_imc(integer,date) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_calcular_imc (p_paciente_id integer, p_fecha date)
	RETURNS numeric
	LANGUAGE plpgsql
	VOLATILE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$
DECLARE
    v_peso_kg NUMERIC; 
    v_talla_cm NUMERIC;
    v_talla_m NUMERIC;
    v_imc NUMERIC;
BEGIN
    -- 1. Obtener peso y talla para el paciente y fecha especificados
    -- Asumiendo que PostgreSQL ha convertido los nombres a minúsculas 
    -- si no se usaron comillas dobles al crear la tabla.
    SELECT 
        a.peso_kg,
        a.talla_cm
    INTO 
        v_peso_kg, 
        v_talla_cm
    FROM public.antropometria a 
    WHERE a.paciente_id_paciente = p_paciente_id 
      AND a.fecha = p_fecha;

    -- 2. Verificar si se encontró el registro
    IF NOT FOUND THEN
        RETURN NULL; 
        RAISE EXCEPTION 'No se encontró registro de antropometría para paciente ID: % y fecha: %', p_paciente_id, p_fecha;
    END IF;

    -- 3. Validar que los datos necesarios no sean NULL y que la talla sea mayor a cero
    IF v_peso_kg IS NULL OR v_talla_cm IS NULL OR v_talla_cm <= 0 THEN
        RETURN NULL;
    END IF;
    
    -- 4. Convertir talla de cm a metros
    v_talla_m := v_talla_cm / 100.0; 

    -- 5. Calcular el IMC: peso / (talla_en_metros * talla_en_metros)
    v_imc := v_peso_kg / POWER(v_talla_m, 2);

    -- 6. Redondear el resultado a 2 decimales
    v_imc := ROUND(v_imc, 2);

    -- 7. Devolver el IMC calculado
    RETURN v_imc;

EXCEPTION
    WHEN division_by_zero THEN
        RAISE EXCEPTION 'Error al calcular IMC para paciente ID % y fecha %: División por cero (Talla inválida).', p_paciente_id, p_fecha;
    WHEN OTHERS THEN
        RAISE EXCEPTION 'Error inesperado al calcular IMC para paciente ID % y fecha %: %', p_paciente_id, p_fecha, SQLERRM;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_calcular_imc(integer,date) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_calcular_pmb | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_calcular_pmb(integer,date) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_calcular_pmb (p_paciente_id integer, p_fecha date)
	RETURNS numeric
	LANGUAGE plpgsql
	VOLATILE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$
DECLARE
    v_perimetro_braquial_mm NUMERIC; 
    v_pliegue_tricipital_mm NUMERIC;
   	v_pmb NUMERIC;
BEGIN
    -- 1. Obtener circunferencia de cintura y talla para el paciente y fecha especificados
    SELECT 
        a.perimetro_braquial_mm,
        a.pliegue_tricipital_mm
    INTO 
        v_perimetro_braquial_mm, 
        v_pliegue_tricipital_mm
    FROM public.antropometria a 
    WHERE a.paciente_id_paciente = p_paciente_id 
      AND a.fecha = p_fecha;

    -- 2. Verificar si se encontró el registro
    IF NOT FOUND THEN
        RETURN NULL; 
        RAISE EXCEPTION 'No se encontró registro de antropometría para paciente ID: % y fecha: %', p_paciente_id, p_fecha;
    END IF;

    -- 3. Validar que los datos necesarios no sean NULL ni menores a cero
    IF v_perimetro_braquial_mm IS NULL OR v_pliegue_tricipital_mm IS NULL OR v_perimetro_braquial_mm <= 0 OR v_pliegue_tricipital_mm <= 0 THEN
        RETURN NULL;
    END IF;
    
    -- 4. Calcular el PMB: circunferencia de cintura en cm / talla en cm
    v_pmb := v_perimetro_braquial_mm - (v_pliegue_tricipital_mm * pi());

    -- 5. Redondear el resultado a 2 decimales
    v_pmb := ROUND(v_pmb, 2);

    -- 6. Devolver el PMB calculado
    RETURN v_pmb;

EXCEPTION
    WHEN OTHERS THEN
        RAISE EXCEPTION 'Error inesperado al calcular pmb para paciente ID % y fecha %: %', p_paciente_id, p_fecha, SQLERRM;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_calcular_pmb(integer,date) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_calcular_amb | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_calcular_amb(integer,date) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_calcular_amb (p_paciente_id integer, p_fecha date)
	RETURNS numeric
	LANGUAGE plpgsql
	VOLATILE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$
DECLARE
    v_pmb_calculado NUMERIC; 
    v_amb NUMERIC;
    v_sexo CHAR(1);
    v_resta NUMERIC; 
BEGIN
    -- 1. Calcular primero el PMB llamando a la función existente
    SELECT public.fn_calcular_pmb(p_paciente_id, p_fecha) 
    INTO v_pmb_calculado;

    -- 2. Verificar si el cálculo de PMB devolvió un valor (datos de antropometría encontrados y válidos)
    IF v_pmb_calculado IS NULL THEN
        -- RAISE NOTICE 'PMB no pudo ser calculado para paciente ID % y fecha %.', p_paciente_id, p_fecha; 
        RETURN NULL; 
    END IF;
   
    -- 3. Obtener el sexo del paciente
    BEGIN
        SELECT p.sexo 
        INTO v_sexo
        FROM public.paciente p 
        WHERE p.id_paciente = p_paciente_id;

        -- Verificar si se encontró el paciente
        IF NOT FOUND THEN
            -- RAISE NOTICE 'Paciente con ID % no encontrado en la tabla paciente.', p_paciente_id; 
            RETURN NULL; 
        END IF;
    EXCEPTION
        WHEN OTHERS THEN
            -- Manejar error si la tabla o columna no existen, etc.
            RAISE EXCEPTION 'Error al obtener sexo para paciente ID %: %', p_paciente_id, SQLERRM;
    END;

    -- 4. Determinar el valor de 'v_resta' según el sexo
    IF UPPER(v_sexo) = 'M' THEN 
        v_resta := 10.0; 
    ELSIF UPPER(v_sexo) = 'F' THEN
        v_resta := 6.5;
    ELSE 
        -- RAISE NOTICE 'Sexo inválido o desconocido (%) para paciente ID %.', v_sexo, p_paciente_id; -- Opcional
        RETURN NULL; 
    END IF;

    -- 5. Calcular el AMB usando la fórmula y el valor de 'v_resta' determinado
    v_amb := (POWER(v_pmb_calculado, 2) / (4 * pi())) - v_resta;

    -- 6. Redondear el resultado final a 2 decimales
    v_amb := ROUND(v_amb, 2);

    -- 7. Devolver el AMB calculado
    RETURN v_amb;

EXCEPTION
    WHEN OTHERS THEN
        -- Captura cualquier otro error inesperado
        RAISE EXCEPTION 'Error inesperado al calcular AMB para paciente ID % y fecha %: %', p_paciente_id, p_fecha, SQLERRM;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_calcular_amb(integer,date) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_calcular_agb | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_calcular_agb(integer,date) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_calcular_agb (p_paciente_id integer, p_fecha date)
	RETURNS numeric
	LANGUAGE plpgsql
	VOLATILE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$
DECLARE
    v_perimetro_braquial_mm NUMERIC; 
    v_amb_calculado NUMERIC; 
    v_agb NUMERIC;
BEGIN
    -- 1. Obtener primero el PB
    SELECT 
        a.perimetro_braquial_mm
    INTO 
        v_perimetro_braquial_mm
    FROM public.antropometria a 
    WHERE a.paciente_id_paciente = p_paciente_id 
      AND a.fecha = p_fecha;

    -- 2. Verificar si se encontró el registro
    IF NOT FOUND THEN
        RETURN NULL; 
        RAISE EXCEPTION 'No se encontró registro de antropometría para paciente ID: % y fecha: %', p_paciente_id, p_fecha;
    END IF;

    -- 3. Validar que los datos necesarios no sean NULL ni menores a cero
    IF v_perimetro_braquial_mm IS NULL OR v_perimetro_braquial_mm <= 0 OR THEN
        RETURN NULL;
    END IF;

    -- 4. Calcular el AMB llamando a la función
    SELECT public.fn_calcular_amb(p_paciente_id, p_fecha) 
    INTO v_amb_calculado;

    -- 5. Verificar si el cálculo de AMB o PMB devolvió un valor (datos de antropometría encontrados y válidos)
    IF v_amb_calculado IS NULL THEN
        -- RAISE NOTICE 'AMB no pudo ser calculado para paciente ID % y fecha %.', p_paciente_id, p_fecha; 
        RETURN NULL; 
    END IF;

    -- 6. Calcular el AGB usando la fórmula
    v_agb := (POWER(v_perimetro_braquial_mm,2)/(4*pi())) - v_amb_calculado;

    -- 6. Redondear el resultado final a 2 decimales
    v_agb := ROUND(v_agb, 2);

    -- 7. Devolver el AGB calculado
    RETURN v_agb;

EXCEPTION
    WHEN OTHERS THEN
        -- Captura cualquier otro error inesperado
        RAISE EXCEPTION 'Error inesperado al calcular AGB para paciente ID % y fecha %: %', p_paciente_id, p_fecha, SQLERRM;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_calcular_agb(integer,date) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_calcular_pg | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_calcular_pg(integer,date) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_calcular_pg (p_paciente_id integer, p_fecha date)
	RETURNS numeric
	LANGUAGE plpgsql
	VOLATILE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$
DECLARE
    v_pliegue_tricipital_mm NUMERIC; 
    v_pliegue_bicipital_mm NUMERIC;
    v_pliegue_suprailiaco_mm NUMERIC; 
    v_pliegue_subescapular_mm NUMERIC; 
    v_suma_pliegues NUMERIC; 
    v_sexo CHAR(1);
    v_densidad NUMERIC; 
    v_pg NUMERIC;
BEGIN
    -- 1. Obtener valores de mediciones de pliegues
    SELECT 
        a.pliegue_tricipital_mm,
        a.pliegue_bicipital_mm,
        a.pliegue_suprailiaco_mm,
        a.pliegue_subescapular_mm
    INTO 
        v_pliegue_tricipital_mm, 
        v_pliegue_bicipital_mm,
        v_pliegue_suprailiaco_mm, 
        v_pliegue_subescapular_mm
    FROM public.antropometria a 
    WHERE a.paciente_id_paciente = p_paciente_id 
      AND a.fecha = p_fecha;

    -- 2. Verificar si se encontró el registro de antropometría
    IF NOT FOUND THEN
        -- RAISE NOTICE 'No se encontró registro de antropometría para paciente ID: % y fecha: %', p_paciente_id, p_fecha; -- Opcional
        RETURN NULL; 
    END IF;

    -- 3. Validar que los datos necesarios no sean NULL ni menores o iguales a cero
    IF v_pliegue_tricipital_mm IS NULL OR v_pliegue_bicipital_mm IS NULL OR v_pliegue_suprailiaco_mm IS NULL OR v_pliegue_subescapular_mm IS NULL 
       OR v_pliegue_tricipital_mm <= 0 OR v_pliegue_bicipital_mm <= 0 OR v_pliegue_suprailiaco_mm <= 0 OR v_pliegue_subescapular_mm <= 0 THEN
        -- RAISE NOTICE 'Datos de pliegues inválidos o faltantes para paciente ID: % y fecha: %', p_paciente_id, p_fecha; -- Opcional
        RETURN NULL;
    END IF;

    -- 4. Calcular la suma de los pliegues
    v_suma_pliegues := v_pliegue_tricipital_mm + v_pliegue_bicipital_mm + v_pliegue_suprailiaco_mm + v_pliegue_subescapular_mm;

    -- 5. Obtener el sexo del paciente
    BEGIN
        SELECT p.sexo 
        INTO v_sexo
        FROM public.paciente p 
        WHERE p.id_paciente = p_paciente_id;

        -- Verificar si se encontró el paciente
        IF NOT FOUND THEN
            -- RAISE NOTICE 'Paciente con ID % no encontrado en la tabla paciente.', p_paciente_id;
            RETURN NULL; 
        END IF;
    EXCEPTION
        WHEN OTHERS THEN
            RAISE EXCEPTION 'Error al obtener sexo para paciente ID %: %', p_paciente_id, SQLERRM;
    END;

    -- 6. Calcular Densidad Corporal (Durnin & Womersley) según el sexo
    IF UPPER(v_sexo) = 'M' THEN 
        -- Fórmula Hombres: Densidad = 1.1620 - 0.0632 * log10(suma de 4 pliegues) 
        v_densidad := 1.1620 - (0.0632 * log10(v_suma_pliegues)); 
    ELSIF UPPER(v_sexo) = 'F' THEN
        -- Fórmula Mujeres: Densidad = 1.1581 - 0.0720 * log10(suma de 4 pliegues)
        v_densidad := 1.1581 - (0.0720 * log10(v_suma_pliegues)); 
    ELSE 
        -- RAISE NOTICE 'Sexo inválido o desconocido (%) para paciente ID %.', v_sexo, p_paciente_id;
        RETURN NULL; 
    END IF;

    -- 7. Calcular Porcentaje de Grasa Corporal (PG)
    --    PG = ((4.95 / Densidad) - 4.5) * 100
    --    Verificar que la densidad no sea cero o nula para evitar división por cero
    IF v_densidad IS NULL OR v_densidad = 0 THEN
         -- RAISE NOTICE 'Densidad calculada inválida (%) para paciente ID % y fecha %.', v_densidad, p_paciente_id, p_fecha; -- Opcional
         RETURN NULL;
    END IF;

    v_pg := ((4.95 / v_densidad) - 4.5) * 100;

    -- 8. Redondear el resultado final a 2 decimales
    v_pg := ROUND(v_pg, 2);
    
    -- 9. Opcional: Añadir límites razonables (e.g., PG no puede ser negativo)
    IF v_pg < 0 THEN
      v_pg := 0; 
    END IF;

    -- 10. Devolver el Porcentaje de Grasa calculado
    RETURN v_pg;

EXCEPTION
    WHEN invalid_argument_for_logarithm THEN
         RAISE EXCEPTION 'Error al calcular PG para paciente ID % y fecha %: Suma de pliegues inválida para logaritmo (%).', p_paciente_id, p_fecha, v_suma_pliegues;
    WHEN division_by_zero THEN
         RAISE EXCEPTION 'Error al calcular PG para paciente ID % y fecha %: División por cero (Densidad calculada fue cero).', p_paciente_id, p_fecha;
    WHEN OTHERS THEN
        -- Captura cualquier otro error inesperado
        RAISE EXCEPTION 'Error inesperado al calcular porcentaje de grasa para paciente ID % y fecha %: %', p_paciente_id, p_fecha, SQLERRM;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_calcular_pg(integer,date) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_obtener_paciente_y_citas | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_obtener_paciente_y_citas(integer) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_obtener_paciente_y_citas (p_id_paciente integer)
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
    resultado JSON;
BEGIN
    -- Verificar existencia del paciente
    IF NOT EXISTS (
        SELECT 1 FROM paciente WHERE id_paciente = p_id_paciente
    ) THEN
        RAISE EXCEPTION 'ID de paciente no registrado';
    END IF;

    -- Retornar JSON con todos los campos de paciente y todas sus citas
    SELECT json_build_object(
        -- Datos del paciente
        'id_paciente', p.id_paciente,
        'rut_paciente', p.rut_paciente,
        'dv', p.dv,
        'primer_nombre', p.primer_nombre,
        'segundo_nombre', p.segundo_nombre,
        'apellido_paterno', p.apellido_paterno,
        'apellido_materno', p.apellido_materno,
        'correo', p.correo,
        'contrasena', p.contrasena,
        'fecha_nacimiento', p.fecha_nacimiento,
        'telefono', p.telefono,
        'sexo', p.sexo,
        'notas_varias', p.notas_varias,
        'ocupacion', p.ocupacion,
        'horario_laboral', p.horario_laboral,
        'conviviente', p.conviviente,
        'etapa_cambio_psicologico', p.etapa_cambio_psicologico,
        'antecedentes_morbidos', p.antecedentes_morbidos,
        'antecedentes_familiares', p.antecedentes_familiares,
        'semana_gestacion', p.semana_gestacion,
        'condicion_embarazo', p.condicion_embarazo,
        'medicamentos_actuales', p.medicamentos_actuales,
        'id_actividad_fisica', p.id_actividad_fisica,
        'id_factor_patologico', p.id_factor_patologico,

        -- Citas asociadas
        'citas', COALESCE((
            SELECT json_agg(
                json_build_object(
                    'fecha_hora', c.fecha_hora,
                    'estado', c.estado,
                    'motivo_consulta', c.motivo_consulta,
                    'notas', c.notas,
                    'paciente_id_paciente', c.paciente_id_paciente,
                    'nutricionista_id_nutricionista', c.nutricionista_id_nutricionista
                )
                ORDER BY c.fecha_hora DESC
            )
            FROM cita c
            WHERE c.paciente_id_paciente = p.id_paciente
        ), '[]'::json)
    )
    INTO resultado
    FROM paciente p
    WHERE p.id_paciente = p_id_paciente;

    RETURN resultado;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_obtener_paciente_y_citas(integer) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_registrar_nutricionista | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_registrar_nutricionista(character varying,character,character varying,character varying,character varying,character varying) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_registrar_nutricionista (p_rut_nutricionista character varying, p_dv character, p_primer_nombre character varying, p_apellido_paterno character varying, p_correo character varying, p_contrasena character varying)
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
    v_id_nutricionista INTEGER;
BEGIN
    v_id_nutricionista := nextval('public.nutricionista_id_nutricionista_seq');

    INSERT INTO public.nutricionista (
        id_nutricionista,
        rut_nutricionista,
        dv,
        primer_nombre,
        apellido_paterno,
        correo,
        contrasena
    )
    VALUES (
        v_id_nutricionista,
        p_rut_nutricionista,
        p_dv,
        p_primer_nombre,
        p_apellido_paterno,
        p_correo,
        p_contrasena
    );

    RETURN v_id_nutricionista;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_registrar_nutricionista(character varying,character,character varying,character varying,character varying,character varying) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_login_nutricionista | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_login_nutricionista(character varying,character varying) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_login_nutricionista (p_correo character varying, p_contrasena character varying)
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
    v_id_nutricionista INTEGER;
    v_contrasena_db character varying;
BEGIN
    -- Validar que la contraseña no venga vacía o nula
    IF p_contrasena IS NULL OR LENGTH(TRIM(p_contrasena)) = 0 THEN
        RAISE EXCEPTION 'Contraseña incorrecta';
    END IF;

    -- Buscar nutricionista por correo
    SELECT id_nutricionista, contrasena
    INTO v_id_nutricionista, v_contrasena_db
    FROM nutricionista
    WHERE correo = p_correo;

    -- Validar existencia del correo
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Correo no registrado';
    END IF;

    -- Validar coincidencia de contraseña
    IF v_contrasena_db IS DISTINCT FROM p_contrasena THEN
        RAISE EXCEPTION 'Contraseña incorrecta';
    END IF;

    RETURN v_id_nutricionista;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_login_nutricionista(character varying,character varying) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_guardar_antropometria | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_guardar_antropometria(integer,date,numeric,numeric,numeric,numeric,numeric,numeric,numeric,numeric) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_guardar_antropometria (p_id_paciente integer, p_fecha date, p_peso_kg numeric, p_talla_cm numeric, p_circ_cintura_cm numeric, p_perim_braquial_mm numeric, p_pliegue_tricipital_mm numeric, p_pliegue_bicipital_mm numeric, p_pliegue_suprailiaco_mm numeric, p_pliegue_subescapular_mm numeric)
	RETURNS integer
	LANGUAGE plpgsql
	VOLATILE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$
BEGIN
    -- Validación inicial de parámetros obligatorios
    IF p_id_paciente IS NULL OR p_fecha IS NULL OR p_peso_kg IS NULL OR
       p_talla_cm IS NULL OR p_circ_cintura_cm IS NULL OR p_perim_braquial_mm IS NULL OR
       p_pliegue_tricipital_mm IS NULL OR p_pliegue_bicipital_mm IS NULL OR
       p_pliegue_suprailiaco_mm IS NULL OR p_pliegue_subescapular_mm IS NULL
    THEN
        RAISE EXCEPTION 'Todos los parámetros de entrada son obligatorios.';
    END IF;

    -- Validación de valores positivos
    IF p_peso_kg <= 0 OR p_talla_cm <= 0 OR p_circ_cintura_cm <= 0 OR
       p_perim_braquial_mm <= 0 OR p_pliegue_tricipital_mm <= 0 OR
       p_pliegue_bicipital_mm <= 0 OR p_pliegue_suprailiaco_mm <= 0 OR
       p_pliegue_subescapular_mm <= 0
    THEN
         RAISE EXCEPTION 'Los valores numéricos de mediciones deben ser positivos.';
    END IF;

    -- Realizar UPSERT en la tabla Antropometria
    INSERT INTO public.Antropometria (
        Paciente_id_paciente, fecha, peso_kg, talla_cm, circunferencia_cintura_cm,
        perimetro_braquial_mm, pliegue_tricipital_mm, pliegue_bicipital_mm,
        pliegue_suprailiaco_mm, pliegue_subescapular_mm
    ) VALUES (
        p_id_paciente, p_fecha, p_peso_kg, p_talla_cm, p_circ_cintura_cm,
        p_perim_braquial_mm, p_pliegue_tricipital_mm, p_pliegue_bicipital_mm,
        p_pliegue_suprailiaco_mm, p_pliegue_subescapular_mm
    )
    ON CONFLICT (Paciente_id_paciente, fecha) -- Usar la PK compuesta
    DO UPDATE SET
        peso_kg                   = EXCLUDED.peso_kg,
        talla_cm                  = EXCLUDED.talla_cm,
        circunferencia_cintura_cm = EXCLUDED.circunferencia_cintura_cm,
        perimetro_braquial_mm     = EXCLUDED.perimetro_braquial_mm,
        pliegue_tricipital_mm     = EXCLUDED.pliegue_tricipital_mm,
        pliegue_bicipital_mm      = EXCLUDED.pliegue_bicipital_mm,
        pliegue_suprailiaco_mm    = EXCLUDED.pliegue_suprailiaco_mm,
        pliegue_subescapular_mm   = EXCLUDED.pliegue_subescapular_mm;

    -- Si la operación llega hasta aquí sin errores, fue exitosa
    RETURN p_id_paciente;

EXCEPTION
    WHEN foreign_key_violation THEN
        -- Ocurrirá si p_id_paciente no existe en la tabla Paciente
         RAISE EXCEPTION 'Error de FK: Paciente con ID % no encontrado.', p_id_paciente;
    WHEN unique_violation THEN
         -- Esto no debería ocurrir con ON CONFLICT, pero por si acaso
         RAISE EXCEPTION 'Error de Unicidad inesperado al guardar antropometría.';
    WHEN check_violation THEN
         -- Si añadieras CHECKs a las columnas
         RAISE EXCEPTION 'Error de Validación: Uno de los valores viola una restricción CHECK.';
    WHEN numeric_value_out_of_range THEN
         RAISE EXCEPTION 'Error de Rango Numérico: Uno de los valores es demasiado grande para su tipo NUMERIC(5, 2).';
    WHEN OTHERS THEN
        RAISE EXCEPTION 'Error inesperado en fn_guardar_antropometria para Paciente ID % y Fecha %: %',
                        p_id_paciente, p_fecha, SQLERRM;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_guardar_antropometria(integer,date,numeric,numeric,numeric,numeric,numeric,numeric,numeric,numeric) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_modificar_paciente | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_modificar_paciente(integer,character varying,character varying,character varying,character varying,character,date,character varying) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_modificar_paciente (p_id_paciente integer, p_primer_nombre character varying DEFAULT NULL::character varying, p_segundo_nombre character varying DEFAULT NULL::character varying, p_apellido_paterno character varying DEFAULT NULL::character varying, p_apellido_materno character varying DEFAULT NULL::character varying, p_sexo character DEFAULT NULL::character(1), p_fecha_nacimiento date DEFAULT NULL::date, p_telefono character varying DEFAULT NULL::character varying)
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
    existe_paciente BOOLEAN;
    sql TEXT := 'UPDATE paciente SET ';
    updates TEXT := '';
    campos_modificados TEXT := ''; -- Para registrar qué campos cambiaron
BEGIN
    -- Validación: que exista el paciente
    SELECT EXISTS (SELECT 1 FROM paciente WHERE id_paciente = p_id_paciente)
    INTO existe_paciente;

    IF NOT existe_paciente THEN
        RAISE EXCEPTION 'Paciente no registrado';
    END IF;

    -- Construcción dinámica del SET y registro de campos modificados
    IF p_primer_nombre IS NOT NULL THEN
        updates := updates || 'primer_nombre = ' || quote_literal(p_primer_nombre) || ', ';
        campos_modificados := campos_modificados || 'primer_nombre, ';
    END IF;

    IF p_segundo_nombre IS NOT NULL THEN
        updates := updates || 'segundo_nombre = ' || quote_literal(p_segundo_nombre) || ', ';
        campos_modificados := campos_modificados || 'segundo_nombre, ';
    END IF;

    IF p_apellido_paterno IS NOT NULL THEN
        updates := updates || 'apellido_paterno = ' || quote_literal(p_apellido_paterno) || ', ';
        campos_modificados := campos_modificados || 'apellido_paterno, ';
    END IF;

    IF p_apellido_materno IS NOT NULL THEN
        updates := updates || 'apellido_materno = ' || quote_literal(p_apellido_materno) || ', ';
        campos_modificados := campos_modificados || 'apellido_materno, ';
    END IF;

    IF p_sexo IS NOT NULL THEN
        updates := updates || 'sexo = ' || quote_literal(p_sexo) || ', ';
        campos_modificados := campos_modificados || 'sexo, ';
    END IF;

    IF p_fecha_nacimiento IS NOT NULL THEN
        updates := updates || 'fecha_nacimiento = ' || quote_literal(p_fecha_nacimiento) || ', ';
        campos_modificados := campos_modificados || 'fecha_nacimiento, ';
    END IF;

    IF p_telefono IS NOT NULL THEN
        updates := updates || 'telefono = ' || quote_literal(p_telefono) || ', ';
        campos_modificados := campos_modificados || 'telefono, ';
    END IF;

    -- Si no hay campos para actualizar
    IF updates = '' THEN
        RAISE EXCEPTION 'No se proporcionaron campos para actualizar.';
    END IF;

    -- Quitar última coma y espacio de updates y campos_modificados
    updates := left(updates, length(updates) - 2);
    campos_modificados := left(campos_modificados, length(campos_modificados) - 2);

    -- Finalizar SQL
    sql := sql || updates || ' WHERE id_paciente = ' || p_id_paciente;

    -- Ejecutar
    EXECUTE sql;

    -- Retornar los campos modificados
    RETURN campos_modificados;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_modificar_paciente(integer,character varying,character varying,character varying,character varying,character,date,character varying) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_obtener_especialidades_nutricionista | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_obtener_especialidades_nutricionista(integer) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_obtener_especialidades_nutricionista (IN p_id_nutricionista integer)
	RETURNS TABLE (id_especialidad integer, descripcion character varying)
	LANGUAGE plpgsql
	VOLATILE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$
BEGIN
    RETURN QUERY
    SELECT 
        e.id_especialidad,
        e.descripcion
    FROM 
        nutricionista n
        JOIN especialidad_nutricionista en ON n.id_nutricionista = en.nutricionista_id_nutricionista
        JOIN especialidad e ON en.especialidad_id_especialidad = e.id_especialidad
    WHERE 
        n.id_nutricionista = p_id_nutricionista;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_obtener_especialidades_nutricionista(integer) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_obtener_nutricionista_mas_especialidades | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_obtener_nutricionista_mas_especialidades(integer) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_obtener_nutricionista_mas_especialidades (IN p_id_nutricionista integer)
	RETURNS TABLE (id_nutricionista integer, rut_nutricionista character varying, dv character, primer_nombre character varying, segundo_nombre character varying, apellido_paterno character varying, apellido_materno character varying, fecha_nacimiento date, correo character varying, contrasena character varying, foto bytea, telefono character varying, especialidades json)
	LANGUAGE plpgsql
	VOLATILE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$
BEGIN
    -- Verificar existencia del nutricionista
    IF NOT EXISTS (
        SELECT 1 FROM nutricionista n WHERE n.id_nutricionista = p_id_nutricionista
    ) THEN
        RAISE EXCEPTION 'ID de nutricionista no registrado';
    END IF;

    -- Retornar los datos y especialidades
    RETURN QUERY
    SELECT
        n.id_nutricionista,
        n.rut_nutricionista,
        n.dv,
        n.primer_nombre,
        n.segundo_nombre,
        n.apellido_paterno,
        n.apellido_materno,
        n.fecha_nacimiento,
        n.correo,
        n.contrasena,
        n.foto,
        n.telefono,
        COALESCE(
            (
                SELECT CASE 
                    WHEN COUNT(*) = 0 THEN 
                        json_build_object('mensaje', 'Nutricionista sin especialidades')
                    ELSE
                        json_agg(json_build_object(
                            'id_especialidad', e.id_especialidad,
                            'descripcion', e.descripcion
                        ))
                END
                FROM especialidad_nutricionista en
                JOIN especialidad e ON en.especialidad_id_especialidad = e.id_especialidad
                WHERE en.nutricionista_id_nutricionista = n.id_nutricionista
            ),
            json_build_object('mensaje', 'Nutricionista sin especialidades')
        ) AS especialidades
    FROM nutricionista n
    WHERE n.id_nutricionista = p_id_nutricionista;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_obtener_nutricionista_mas_especialidades(integer) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_diagnosticar_amb | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_diagnosticar_amb(integer,date) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_diagnosticar_amb (p_paciente_id integer, p_fecha date)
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
    v_sexo CHAR(1);
    v_fecha_nacimiento DATE;
    v_edad_calculada NUMERIC; 
    v_amb_calculado NUMERIC;
    v_id_diagnostico_resultado INTEGER; 
    v_diagnostico_descripcion TEXT;     
BEGIN
    -- Validación de entradas básicas
    IF p_paciente_id IS NULL OR p_fecha IS NULL THEN
        RETURN NULL; 
    END IF;

    -- 1. Obtener Sexo y Fecha de Nacimiento del Paciente
    BEGIN
        SELECT 
            p.sexo, 
            p.fecha_nacimiento 
        INTO 
            v_sexo, 
            v_fecha_nacimiento
        FROM public.paciente p 
        WHERE p.id_paciente = p_paciente_id;

        IF NOT FOUND THEN RETURN NULL; END IF; 
        IF v_sexo IS NULL OR v_fecha_nacimiento IS NULL THEN RETURN NULL; END IF;
        IF UPPER(v_sexo) NOT IN ('M', 'F') THEN RETURN NULL; END IF; 
        
    EXCEPTION
        WHEN OTHERS THEN RAISE EXCEPTION 'Error al obtener datos del paciente ID %: %', p_paciente_id, SQLERRM;
    END;

    -- 2. Calcular la Edad en la fecha de la medición (con decimales)
    v_edad_calculada := EXTRACT(YEAR FROM AGE(p_fecha, v_fecha_nacimiento)) + 
                       (EXTRACT(MONTH FROM AGE(p_fecha, v_fecha_nacimiento))/12.0) +
                       (EXTRACT(DAY FROM AGE(p_fecha, v_fecha_nacimiento))/365.25); 
    v_edad_calculada := ROUND(v_edad_calculada, 1);

    -- 3. Obtener AMB calculado de la tabla Calculo_Antropometria
    BEGIN
        SELECT ca.area_muscular_braquial
        INTO v_amb_calculado
        FROM public.Calculo_Antropometria ca 
        WHERE ca.Antropometria_id_paciente = p_paciente_id
          AND ca.Antropometria_fecha = p_fecha;

        -- Si no se encontró el registro o el valor es NULL
        IF NOT FOUND OR v_amb_calculado IS NULL THEN
            RETURN NULL; 
        END IF;
    EXCEPTION
        WHEN OTHERS THEN RAISE EXCEPTION 'Error al obtener AMB pre-calculado para Paciente ID %, Fecha %: %', p_paciente_id, p_fecha, SQLERRM;
    END;

    -- 3. Determinar el ID del diagnóstico según el grupo de edad y el AMB
    CASE UPPER(v_sexo) 
        WHEN 'M' THEN -- **** HOMBRES ****
            CASE 
                 WHEN v_edad_calculada >= 18 AND v_edad_calculada <= 18.9 THEN
                    -- IDs: 1, 2, 3, 4, 5
                    CASE
                        WHEN v_amb_calculado < 4200 THEN v_id_diagnostico_resultado := 1; -- Baja masa muscular
                        WHEN v_amb_calculado >= 4200 AND v_amb_calculado <= 4750 THEN v_id_diagnostico_resultado := 2; -- Bajo promedio
                        WHEN v_amb_calculado > 4750 AND v_amb_calculado <= 7220 THEN v_id_diagnostico_resultado := 3; -- Promedio
                        WHEN v_amb_calculado > 7220 AND v_amb_calculado <= 8150 THEN v_id_diagnostico_resultado := 4; -- Sobre promedio
                        WHEN v_amb_calculado > 8150 THEN v_id_diagnostico_resultado := 5; -- Alta
                        ELSE v_id_diagnostico_resultado := NULL;
                    END CASE;

                WHEN v_edad_calculada >= 19 AND v_edad_calculada <= 19.9 THEN
                    -- IDs: 1, 2, 3, 4, 5
                    CASE
                        WHEN v_amb_calculado < 4260 THEN v_id_diagnostico_resultado := 1;
                        WHEN v_amb_calculado >= 4260 AND v_amb_calculado <= 4820 THEN v_id_diagnostico_resultado := 2;
                        WHEN v_amb_calculado > 4820 AND v_amb_calculado <= 7310 THEN v_id_diagnostico_resultado := 3;
                        WHEN v_amb_calculado > 7310 AND v_amb_calculado <= 8250 THEN v_id_diagnostico_resultado := 4;
                        WHEN v_amb_calculado > 8250 THEN v_id_diagnostico_resultado := 5;
                        ELSE v_id_diagnostico_resultado := NULL; 
                    END CASE;

                WHEN v_edad_calculada >= 20 AND v_edad_calculada <= 29.9 THEN
                    -- IDs: 1, 2, 3, 4, 5
                    CASE
                        WHEN v_amb_calculado < 4520 THEN v_id_diagnostico_resultado := 1;
                        WHEN v_amb_calculado >= 4520 AND v_amb_calculado <= 5140 THEN v_id_diagnostico_resultado := 2;
                        WHEN v_amb_calculado > 5140 AND v_amb_calculado <= 7910 THEN v_id_diagnostico_resultado := 3;
                        WHEN v_amb_calculado > 7910 AND v_amb_calculado <= 8960 THEN v_id_diagnostico_resultado := 4;
                        WHEN v_amb_calculado > 8960 THEN v_id_diagnostico_resultado := 5;
                        ELSE v_id_diagnostico_resultado := NULL; 
                    END CASE;

                WHEN v_edad_calculada >= 30 AND v_edad_calculada <= 39.9 THEN
                     -- IDs: 1, 2, 3, 4, 5
                     CASE
                        WHEN v_amb_calculado < 4870 THEN v_id_diagnostico_resultado := 1;
                        WHEN v_amb_calculado >= 4870 AND v_amb_calculado <= 5520 THEN v_id_diagnostico_resultado := 2;
                        WHEN v_amb_calculado > 5520 AND v_amb_calculado <= 8400 THEN v_id_diagnostico_resultado := 3;
                        WHEN v_amb_calculado > 8400 AND v_amb_calculado <= 9500 THEN v_id_diagnostico_resultado := 4;
                        WHEN v_amb_calculado > 9500 THEN v_id_diagnostico_resultado := 5;
                        ELSE v_id_diagnostico_resultado := NULL; 
                    END CASE;

                WHEN v_edad_calculada >= 40 AND v_edad_calculada <= 49.9 THEN
                    -- IDs: 1, 2, 3, 4, 5
                    CASE
                        WHEN v_amb_calculado < 4980 THEN v_id_diagnostico_resultado := 1;
                        WHEN v_amb_calculado >= 4980 AND v_amb_calculado <= 5620 THEN v_id_diagnostico_resultado := 2;
                        WHEN v_amb_calculado > 5620 AND v_amb_calculado <= 8480 THEN v_id_diagnostico_resultado := 3;
                        WHEN v_amb_calculado > 8480 AND v_amb_calculado <= 9560 THEN v_id_diagnostico_resultado := 4;
                        WHEN v_amb_calculado > 9560 THEN v_id_diagnostico_resultado := 5;
                        ELSE v_id_diagnostico_resultado := NULL; 
                    END CASE;

                WHEN v_edad_calculada >= 50 AND v_edad_calculada <= 59.9 THEN
                    -- IDs: 1, 2, 3, 4, 5
                    CASE
                        WHEN v_amb_calculado < 4970 THEN v_id_diagnostico_resultado := 1;
                        WHEN v_amb_calculado >= 4970 AND v_amb_calculado <= 5580 THEN v_id_diagnostico_resultado := 2;
                        WHEN v_amb_calculado > 5580 AND v_amb_calculado <= 8230 THEN v_id_diagnostico_resultado := 3;
                        WHEN v_amb_calculado > 8230 AND v_amb_calculado <= 9210 THEN v_id_diagnostico_resultado := 4;
                        WHEN v_amb_calculado > 9210 THEN v_id_diagnostico_resultado := 5;
                        ELSE v_id_diagnostico_resultado := NULL; 
                    END CASE;

                WHEN v_edad_calculada >= 60 AND v_edad_calculada <= 69.9 THEN
                    -- IDs: 1, 2, 3, 4, 5
                    CASE
                        WHEN v_amb_calculado < 4680 THEN v_id_diagnostico_resultado := 1;
                        WHEN v_amb_calculado >= 4680 AND v_amb_calculado <= 5270 THEN v_id_diagnostico_resultado := 2;
                        WHEN v_amb_calculado > 5270 AND v_amb_calculado <= 7860 THEN v_id_diagnostico_resultado := 3;
                        WHEN v_amb_calculado > 7860 AND v_amb_calculado <= 8830 THEN v_id_diagnostico_resultado := 4;
                        WHEN v_amb_calculado > 8830 THEN v_id_diagnostico_resultado := 5;
                        ELSE v_id_diagnostico_resultado := NULL; 
                    END CASE;

                WHEN v_edad_calculada >= 70 AND v_edad_calculada <= 79.9 THEN
                    -- IDs: 1, 2, 3, 4, 5
                    CASE
                        WHEN v_amb_calculado < 4350 THEN v_id_diagnostico_resultado := 1;
                        WHEN v_amb_calculado >= 4350 AND v_amb_calculado <= 4880 THEN v_id_diagnostico_resultado := 2;
                        WHEN v_amb_calculado > 4880 AND v_amb_calculado <= 7180 THEN v_id_diagnostico_resultado := 3;
                        WHEN v_amb_calculado > 7180 AND v_amb_calculado <= 8040 THEN v_id_diagnostico_resultado := 4;
                        WHEN v_amb_calculado > 8040 THEN v_id_diagnostico_resultado := 5;
                        ELSE v_id_diagnostico_resultado := NULL; 
                    END CASE;

                WHEN v_edad_calculada >= 80 AND v_edad_calculada <= 90.9 THEN
                    -- IDs: 1, 2, 3, 4, 5
                    CASE
                        WHEN v_amb_calculado < 3810 THEN v_id_diagnostico_resultado := 1;
                        WHEN v_amb_calculado >= 3810 AND v_amb_calculado <= 4290 THEN v_id_diagnostico_resultado := 2;
                        WHEN v_amb_calculado > 4290 AND v_amb_calculado <= 6390 THEN v_id_diagnostico_resultado := 3;
                        WHEN v_amb_calculado > 6390 AND v_amb_calculado <= 7170 THEN v_id_diagnostico_resultado := 4;
                        WHEN v_amb_calculado > 7170 THEN v_id_diagnostico_resultado := 5;
                        ELSE v_id_diagnostico_resultado := NULL; 
                    END CASE;
                ELSE 
                    v_id_diagnostico_resultado := NULL; -- Edad fuera de rango
            END CASE; 

        WHEN 'F' THEN -- **** MUJERES ****
            CASE 
                WHEN v_edad_calculada >= 18 AND v_edad_calculada <= 18.9 THEN
                    -- IDs: 1, 2, 3, 4, 5
                    CASE
                        WHEN v_amb_calculado < 2490 THEN v_id_diagnostico_resultado := 1;
                        WHEN v_amb_calculado >= 2490 AND v_amb_calculado <= 2860 THEN v_id_diagnostico_resultado := 2;
                        WHEN v_amb_calculado > 2860 AND v_amb_calculado <= 4600 THEN v_id_diagnostico_resultado := 3;
                        WHEN v_amb_calculado > 4600 AND v_amb_calculado <= 5290 THEN v_id_diagnostico_resultado := 4;
                        WHEN v_amb_calculado > 5290 THEN v_id_diagnostico_resultado := 5;
                        ELSE v_id_diagnostico_resultado := NULL; 
                    END CASE;

                WHEN v_edad_calculada >= 19 AND v_edad_calculada <= 19.9 THEN
                    -- IDs: 1, 2, 3, 4, 5
                    CASE
                        WHEN v_amb_calculado < 2530 THEN v_id_diagnostico_resultado := 1;
                        WHEN v_amb_calculado >= 2530 AND v_amb_calculado <= 2910 THEN v_id_diagnostico_resultado := 2;
                        WHEN v_amb_calculado > 2910 AND v_amb_calculado <= 4670 THEN v_id_diagnostico_resultado := 3;
                        WHEN v_amb_calculado > 4670 AND v_amb_calculado <= 5360 THEN v_id_diagnostico_resultado := 4;
                        WHEN v_amb_calculado > 5360 THEN v_id_diagnostico_resultado := 5;
                        ELSE v_id_diagnostico_resultado := NULL; 
                    END CASE;

                WHEN v_edad_calculada >= 20 AND v_edad_calculada <= 29.9 THEN
                    -- IDs: 1, 2, 3, 4, 5
                    CASE
                        WHEN v_amb_calculado < 2640 THEN v_id_diagnostico_resultado := 1;
                        WHEN v_amb_calculado >= 2640 AND v_amb_calculado <= 3030 THEN v_id_diagnostico_resultado := 2;
                        WHEN v_amb_calculado > 3030 AND v_amb_calculado <= 4860 THEN v_id_diagnostico_resultado := 3;
                        WHEN v_amb_calculado > 4860 AND v_amb_calculado <= 5570 THEN v_id_diagnostico_resultado := 4;
                        WHEN v_amb_calculado > 5570 THEN v_id_diagnostico_resultado := 5;
                        ELSE v_id_diagnostico_resultado := NULL; 
                    END CASE;

                WHEN v_edad_calculada >= 30 AND v_edad_calculada <= 39.9 THEN
                    -- IDs: 1, 2, 3, 4, 5
                    CASE
                        WHEN v_amb_calculado < 2740 THEN v_id_diagnostico_resultado := 1;
                        WHEN v_amb_calculado >= 2740 AND v_amb_calculado <= 3190 THEN v_id_diagnostico_resultado := 2;
                        WHEN v_amb_calculado > 3190 AND v_amb_calculado <= 5340 THEN v_id_diagnostico_resultado := 3;
                        WHEN v_amb_calculado > 5340 AND v_amb_calculado <= 6200 THEN v_id_diagnostico_resultado := 4;
                        WHEN v_amb_calculado > 6200 THEN v_id_diagnostico_resultado := 5;
                        ELSE v_id_diagnostico_resultado := NULL; 
                    END CASE;

                WHEN v_edad_calculada >= 40 AND v_edad_calculada <= 49.9 THEN
                     -- IDs: 1, 2, 3, 4, 5
                    CASE
                        WHEN v_amb_calculado < 2900 THEN v_id_diagnostico_resultado := 1;
                        WHEN v_amb_calculado >= 2900 AND v_amb_calculado <= 3390 THEN v_id_diagnostico_resultado := 2;
                        WHEN v_amb_calculado > 3390 AND v_amb_calculado <= 5720 THEN v_id_diagnostico_resultado := 3;
                        WHEN v_amb_calculado > 5720 AND v_amb_calculado <= 6670 THEN v_id_diagnostico_resultado := 4;
                        WHEN v_amb_calculado > 6670 THEN v_id_diagnostico_resultado := 5;
                        ELSE v_id_diagnostico_resultado := NULL; 
                    END CASE;

                WHEN v_edad_calculada >= 50 AND v_edad_calculada <= 59.9 THEN
                    -- IDs: 1, 2, 3, 4, 5
                    CASE
                        WHEN v_amb_calculado < 2880 THEN v_id_diagnostico_resultado := 1;
                        WHEN v_amb_calculado >= 2880 AND v_amb_calculado <= 3370 THEN v_id_diagnostico_resultado := 2;
                        WHEN v_amb_calculado > 3370 AND v_amb_calculado <= 5740 THEN v_id_diagnostico_resultado := 3;
                        WHEN v_amb_calculado > 5740 AND v_amb_calculado <= 6710 THEN v_id_diagnostico_resultado := 4;
                        WHEN v_amb_calculado > 6710 THEN v_id_diagnostico_resultado := 5;
                        ELSE v_id_diagnostico_resultado := NULL; 
                    END CASE;

                WHEN v_edad_calculada >= 60 AND v_edad_calculada <= 69.9 THEN
                    -- IDs: 1, 2, 3, 4, 5
                    CASE
                        WHEN v_amb_calculado < 2810 THEN v_id_diagnostico_resultado := 1;
                        WHEN v_amb_calculado >= 2810 AND v_amb_calculado <= 3290 THEN v_id_diagnostico_resultado := 2;
                        WHEN v_amb_calculado > 3290 AND v_amb_calculado <= 5620 THEN v_id_diagnostico_resultado := 3;
                        WHEN v_amb_calculado > 5620 AND v_amb_calculado <= 6570 THEN v_id_diagnostico_resultado := 4;
                        WHEN v_amb_calculado > 6570 THEN v_id_diagnostico_resultado := 5;
                        ELSE v_id_diagnostico_resultado := NULL; 
                    END CASE;

                WHEN v_edad_calculada >= 70 AND v_edad_calculada <= 79.9 THEN
                    -- IDs: 1, 2, 3, 4, 5
                    CASE
                        WHEN v_amb_calculado < 2750 THEN v_id_diagnostico_resultado := 1;
                        WHEN v_amb_calculado >= 2750 AND v_amb_calculado <= 3220 THEN v_id_diagnostico_resultado := 2;
                        WHEN v_amb_calculado > 3220 AND v_amb_calculado <= 5490 THEN v_id_diagnostico_resultado := 3;
                        WHEN v_amb_calculado > 5490 AND v_amb_calculado <= 6420 THEN v_id_diagnostico_resultado := 4;
                        WHEN v_amb_calculado > 6420 THEN v_id_diagnostico_resultado := 5;
                        ELSE v_id_diagnostico_resultado := NULL; 
                    END CASE;

                WHEN v_edad_calculada >= 80 AND v_edad_calculada <= 90.9 THEN
                    -- IDs: 1, 2, 3, 4, 5
                    CASE
                        WHEN v_amb_calculado < 2620 THEN v_id_diagnostico_resultado := 1;
                        WHEN v_amb_calculado >= 2620 AND v_amb_calculado <= 3070 THEN v_id_diagnostico_resultado := 2;
                        WHEN v_amb_calculado > 3070 AND v_amb_calculado <= 5220 THEN v_id_diagnostico_resultado := 3;
                        WHEN v_amb_calculado > 5220 AND v_amb_calculado <= 6100 THEN v_id_diagnostico_resultado := 4;
                        WHEN v_amb_calculado > 6100 THEN v_id_diagnostico_resultado := 5;
                        ELSE v_id_diagnostico_resultado := NULL; 
                    END CASE;
                ELSE 
                     v_id_diagnostico_resultado := NULL; -- Edad fuera de rango
            END CASE; 

        ELSE
              v_id_diagnostico_resultado := NULL; -- Sexo inválido (ya filtrado antes, pero por si acaso)

    END CASE; -- Fin CASE Sexo
    
    RETURN v_id_diagnostico_resultado; 

EXCEPTION
    WHEN OTHERS THEN
        RAISE EXCEPTION 'Error general en diagnosticar_amb para Paciente ID %, Fecha %, AMB %: %',
                        p_paciente_id, p_fecha, v_amb_calculado, SQLERRM;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_diagnosticar_amb(integer,date) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_diagnosticar_agb | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_diagnosticar_agb(integer,date) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_diagnosticar_agb (p_paciente_id integer, p_fecha date)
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
    v_sexo CHAR(1);
    v_fecha_nacimiento DATE;
    v_edad_calculada NUMERIC; 
    v_agb_calculado NUMERIC;
    v_id_diagnostico_resultado INTEGER; 
    v_diagnostico_descripcion TEXT;     
BEGIN
    -- Validación de entradas básicas
    IF p_paciente_id IS NULL OR p_fecha IS NULL THEN
        RETURN NULL; 
    END IF;

    -- 1. Obtener Sexo y Fecha de Nacimiento del Paciente
    BEGIN
        SELECT 
            p.sexo, 
            p.fecha_nacimiento 
        INTO 
            v_sexo, 
            v_fecha_nacimiento
        FROM public.paciente p 
        WHERE p.id_paciente = p_paciente_id;

        IF NOT FOUND THEN RETURN NULL; END IF; 
        IF v_sexo IS NULL OR v_fecha_nacimiento IS NULL THEN RETURN NULL; END IF;
        IF UPPER(v_sexo) NOT IN ('M', 'F') THEN RETURN NULL; END IF; 
        
    EXCEPTION
        WHEN OTHERS THEN RAISE EXCEPTION 'Error al obtener datos del paciente ID %: %', p_paciente_id, SQLERRM;
    END;

    -- 2. Calcular la Edad en la fecha de la medición (con decimales)
    v_edad_calculada := EXTRACT(YEAR FROM AGE(p_fecha, v_fecha_nacimiento)) + 
                       (EXTRACT(MONTH FROM AGE(p_fecha, v_fecha_nacimiento))/12.0) +
                       (EXTRACT(DAY FROM AGE(p_fecha, v_fecha_nacimiento))/365.25); 
    v_edad_calculada := ROUND(v_edad_calculada, 1);

    -- 3. Obtener AGB calculado de la tabla Calculo_Antropometria
    BEGIN
        SELECT ca.area_grasa_braquial
        INTO v_agb_calculado
        FROM public.Calculo_Antropometria ca 
        WHERE ca.Antropometria_id_paciente = p_paciente_id
          AND ca.Antropometria_fecha = p_fecha;

        -- Si no se encontró el registro o el valor es NULL
        IF NOT FOUND OR v_agb_calculado IS NULL THEN
            RETURN NULL; 
        END IF;
    EXCEPTION
        WHEN OTHERS THEN RAISE EXCEPTION 'Error al obtener AGB pre-calculado para Paciente ID %, Fecha %: %', p_paciente_id, p_fecha, SQLERRM;
    END;

    -- 3. Determinar el ID del diagnóstico según el grupo de edad y el AGB
    CASE UPPER(v_sexo) 
        WHEN 'M' THEN -- **** HOMBRES ****
            CASE 
                 WHEN v_edad_calculada >= 18 AND v_edad_calculada <= 18.9 THEN
                    -- IDs: 6, 7, 8, 9, 10
                    CASE
                        WHEN v_agb_calculado < 440 THEN v_id_diagnostico_resultado := 6; 
                        WHEN v_agb_calculado >= 440 AND v_agb_calculado <= 660 THEN v_id_diagnostico_resultado := 7; 
                        WHEN v_agb_calculado > 660 AND v_agb_calculado <= 2360 THEN v_id_diagnostico_resultado := 8; 
                        WHEN v_agb_calculado > 2360 AND v_agb_calculado <= 3370 THEN v_id_diagnostico_resultado := 9; 
                        WHEN v_agb_calculado > 3370 THEN v_id_diagnostico_resultado := 10; 
                        ELSE v_id_diagnostico_resultado := NULL;
                    END CASE;

                WHEN v_edad_calculada >= 19 AND v_edad_calculada <= 19.9 THEN
                    -- IDs: 6, 7, 8, 9, 10
                    CASE
                        WHEN v_agb_calculado < 490 THEN v_id_diagnostico_resultado := 6;
                        WHEN v_agb_calculado >= 490 AND v_agb_calculado <= 710 THEN v_id_diagnostico_resultado := 7;
                        WHEN v_agb_calculado > 710 AND v_agb_calculado <= 2430 THEN v_id_diagnostico_resultado := 8;
                        WHEN v_agb_calculado > 2430 AND v_agb_calculado <= 3410 THEN v_id_diagnostico_resultado := 9;
                        WHEN v_agb_calculado > 3410 THEN v_id_diagnostico_resultado := 10;
                        ELSE v_id_diagnostico_resultado := NULL; 
                    END CASE;

                WHEN v_edad_calculada >= 20 AND v_edad_calculada <= 29.9 THEN
                    -- IDs: 6, 7, 8, 9, 10
                    CASE
                        WHEN v_agb_calculado < 610 THEN v_id_diagnostico_resultado := 6;
                        WHEN v_agb_calculado >= 610 AND v_agb_calculado <= 870 THEN v_id_diagnostico_resultado := 7;
                        WHEN v_agb_calculado > 870 AND v_agb_calculado <= 2620 THEN v_id_diagnostico_resultado := 8;
                        WHEN v_agb_calculado > 2620 AND v_agb_calculado <= 3560 THEN v_id_diagnostico_resultado := 9;
                        WHEN v_agb_calculado > 3560 THEN v_id_diagnostico_resultado := 10;
                        ELSE v_id_diagnostico_resultado := NULL; 
                    END CASE;

                WHEN v_edad_calculada >= 30 AND v_edad_calculada <= 39.9 THEN
                     -- IDs: 6, 7, 8, 9, 10
                     CASE
                        WHEN v_agb_calculado < 740 THEN v_id_diagnostico_resultado := 6;
                        WHEN v_agb_calculado >= 740 AND v_agb_calculado <= 1020 THEN v_id_diagnostico_resultado := 7;
                        WHEN v_agb_calculado > 1020 AND v_agb_calculado <= 2890 THEN v_id_diagnostico_resultado := 8;
                        WHEN v_agb_calculado > 2890 AND v_agb_calculado <= 3850 THEN v_id_diagnostico_resultado := 9;
                        WHEN v_agb_calculado > 3850 THEN v_id_diagnostico_resultado := 10;
                        ELSE v_id_diagnostico_resultado := NULL; 
                    END CASE;

                WHEN v_edad_calculada >= 40 AND v_edad_calculada <= 49.9 THEN
                    -- IDs: 6, 7, 8, 9, 10
                    CASE
                        WHEN v_agb_calculado < 770 THEN v_id_diagnostico_resultado := 6;
                        WHEN v_agb_calculado >= 770 AND v_agb_calculado <= 1050 THEN v_id_diagnostico_resultado := 7;
                        WHEN v_agb_calculado > 1050 AND v_agb_calculado <= 2910 THEN v_id_diagnostico_resultado := 8;
                        WHEN v_agb_calculado > 2910 AND v_agb_calculado <= 3860 THEN v_id_diagnostico_resultado := 9;
                        WHEN v_agb_calculado > 3860 THEN v_id_diagnostico_resultado := 10;
                        ELSE v_id_diagnostico_resultado := NULL; 
                    END CASE;

                WHEN v_edad_calculada >= 50 AND v_edad_calculada <= 59.9 THEN
                    -- IDs: 6, 7, 8, 9, 10
                    CASE
                        WHEN v_agb_calculado < 800 THEN v_id_diagnostico_resultado := 6;
                        WHEN v_agb_calculado >= 800 AND v_agb_calculado <= 1080 THEN v_id_diagnostico_resultado := 7;
                        WHEN v_agb_calculado > 1080 AND v_agb_calculado <= 2900 THEN v_id_diagnostico_resultado := 8;
                        WHEN v_agb_calculado > 2900 AND v_agb_calculado <= 3810 THEN v_id_diagnostico_resultado := 9;
                        WHEN v_agb_calculado > 3810 THEN v_id_diagnostico_resultado := 10;
                        ELSE v_id_diagnostico_resultado := NULL; 
                    END CASE;

                WHEN v_edad_calculada >= 60 AND v_edad_calculada <= 69.9 THEN
                    -- IDs: 6, 7, 8, 9, 10
                    CASE
                        WHEN v_agb_calculado < 830 THEN v_id_diagnostico_resultado := 6;
                        WHEN v_agb_calculado >= 830 AND v_agb_calculado <= 1110 THEN v_id_diagnostico_resultado := 7;
                        WHEN v_agb_calculado > 1110 AND v_agb_calculado <= 2840 THEN v_id_diagnostico_resultado := 8;
                        WHEN v_agb_calculado > 2840 AND v_agb_calculado <= 3690 THEN v_id_diagnostico_resultado := 9;
                        WHEN v_agb_calculado > 3690 THEN v_id_diagnostico_resultado := 10;
                        ELSE v_id_diagnostico_resultado := NULL; 
                    END CASE;

                WHEN v_edad_calculada >= 70 AND v_edad_calculada <= 79.9 THEN
                    -- IDs: 6, 7, 8, 9, 10
                    CASE
                        WHEN v_agb_calculado < 750 THEN v_id_diagnostico_resultado := 6;
                        WHEN v_agb_calculado >= 750 AND v_agb_calculado <= 1020 THEN v_id_diagnostico_resultado := 7;
                        WHEN v_agb_calculado > 1020 AND v_agb_calculado <= 2720 THEN v_id_diagnostico_resultado := 8;
                        WHEN v_agb_calculado > 2720 AND v_agb_calculado <= 3580 THEN v_id_diagnostico_resultado := 9;
                        WHEN v_agb_calculado > 3580 THEN v_id_diagnostico_resultado := 10;
                        ELSE v_id_diagnostico_resultado := NULL; 
                    END CASE;

                WHEN v_edad_calculada >= 80 AND v_edad_calculada <= 90.9 THEN
                    -- IDs: 6, 7, 8, 9, 10
                    CASE
                        WHEN v_agb_calculado < 700 THEN v_id_diagnostico_resultado := 6;
                        WHEN v_agb_calculado >= 700 AND v_agb_calculado <= 930 THEN v_id_diagnostico_resultado := 7;
                        WHEN v_agb_calculado > 930 AND v_agb_calculado <= 2370 THEN v_id_diagnostico_resultado := 8;
                        WHEN v_agb_calculado > 2370 AND v_agb_calculado <= 3070 THEN v_id_diagnostico_resultado := 9;
                        WHEN v_agb_calculado > 3070 THEN v_id_diagnostico_resultado := 10;
                        ELSE v_id_diagnostico_resultado := NULL; 
                    END CASE;
                ELSE 
                    v_id_diagnostico_resultado := NULL; -- Edad fuera de rango
            END CASE; 

        WHEN 'F' THEN -- **** MUJERES ****
             -- CASE anidado por Rango de Edad (usando v_edad_calculada)
            CASE 
                WHEN v_edad_calculada >= 18 AND v_edad_calculada <= 18.9 THEN
                    -- IDs: 6, 7, 8, 9, 10
                    CASE
                        WHEN v_agb_calculado < 610 THEN v_id_diagnostico_resultado := 6; 
                        WHEN v_agb_calculado >= 610 AND v_agb_calculado <= 1210 THEN v_id_diagnostico_resultado := 7; 
                        WHEN v_agb_calculado > 1210 AND v_agb_calculado <= 3370 THEN v_id_diagnostico_resultado := 8; 
                        WHEN v_agb_calculado > 3370 AND v_agb_calculado <= 4020 THEN v_id_diagnostico_resultado := 9; 
                        WHEN v_agb_calculado > 4020 THEN v_id_diagnostico_resultado := 10; 
                        ELSE v_id_diagnostico_resultado := NULL;
                    END CASE;

                WHEN v_edad_calculada >= 19 AND v_edad_calculada <= 19.9 THEN
                    -- IDs: 6, 7, 8, 9, 10
                    CASE
                        WHEN v_agb_calculado < 650 THEN v_id_diagnostico_resultado := 6;
                        WHEN v_agb_calculado >= 650 AND v_agb_calculado <= 1270 THEN v_id_diagnostico_resultado := 7;
                        WHEN v_agb_calculado > 1270 AND v_agb_calculado <= 3460 THEN v_id_diagnostico_resultado := 8;
                        WHEN v_agb_calculado > 3460 AND v_agb_calculado <= 4130 THEN v_id_diagnostico_resultado := 9;
                        WHEN v_agb_calculado > 4130 THEN v_id_diagnostico_resultado := 10;
                        ELSE v_id_diagnostico_resultado := NULL; 
                    END CASE;

                WHEN v_edad_calculada >= 20 AND v_edad_calculada <= 29.9 THEN
                    -- IDs: 6, 7, 8, 9, 10
                    CASE
                        WHEN v_agb_calculado < 770 THEN v_id_diagnostico_resultado := 6;
                        WHEN v_agb_calculado >= 770 AND v_agb_calculado <= 1460 THEN v_id_diagnostico_resultado := 7;
                        WHEN v_agb_calculado > 1460 AND v_agb_calculado <= 3880 THEN v_id_diagnostico_resultado := 8;
                        WHEN v_agb_calculado > 3880 AND v_agb_calculado <= 4600 THEN v_id_diagnostico_resultado := 9;
                        WHEN v_agb_calculado > 4600 THEN v_id_diagnostico_resultado := 10;
                        ELSE v_id_diagnostico_resultado := NULL; 
                    END CASE;

                WHEN v_edad_calculada >= 30 AND v_edad_calculada <= 39.9 THEN
                    -- IDs: 6, 7, 8, 9, 10
                    CASE
                        WHEN v_agb_calculado < 1010 THEN v_id_diagnostico_resultado := 6;
                        WHEN v_agb_calculado >= 1010 AND v_agb_calculado <= 1830 THEN v_id_diagnostico_resultado := 7;
                        WHEN v_agb_calculado > 1830 AND v_agb_calculado <= 4710 THEN v_id_diagnostico_resultado := 8;
                        WHEN v_agb_calculado > 4710 AND v_agb_calculado <= 5560 THEN v_id_diagnostico_resultado := 9;
                        WHEN v_agb_calculado > 5560 THEN v_id_diagnostico_resultado := 10;
                        ELSE v_id_diagnostico_resultado := NULL; 
                    END CASE;

                WHEN v_edad_calculada >= 40 AND v_edad_calculada <= 49.9 THEN
                     -- IDs: 6, 7, 8, 9, 10
                    CASE
                        WHEN v_agb_calculado < 1620 THEN v_id_diagnostico_resultado := 6;
                        WHEN v_agb_calculado >= 1620 AND v_agb_calculado <= 2410 THEN v_id_diagnostico_resultado := 7;
                        WHEN v_agb_calculado > 2410 AND v_agb_calculado <= 5140 THEN v_id_diagnostico_resultado := 8;
                        WHEN v_agb_calculado > 5140 AND v_agb_calculado <= 5940 THEN v_id_diagnostico_resultado := 9;
                        WHEN v_agb_calculado > 5940 THEN v_id_diagnostico_resultado := 10;
                        ELSE v_id_diagnostico_resultado := NULL; 
                    END CASE;

                WHEN v_edad_calculada >= 50 AND v_edad_calculada <= 59.9 THEN
                    -- IDs: 6, 7, 8, 9, 10
                    CASE
                        WHEN v_agb_calculado < 1630 THEN v_id_diagnostico_resultado := 6;
                        WHEN v_agb_calculado >= 1630 AND v_agb_calculado <= 2440 THEN v_id_diagnostico_resultado := 7;
                        WHEN v_agb_calculado > 2440 AND v_agb_calculado <= 5200 THEN v_id_diagnostico_resultado := 8;
                        WHEN v_agb_calculado > 5200 AND v_agb_calculado <= 6010 THEN v_id_diagnostico_resultado := 9;
                        WHEN v_agb_calculado > 6010 THEN v_id_diagnostico_resultado := 10;
                        ELSE v_id_diagnostico_resultado := NULL; 
                    END CASE;

                WHEN v_edad_calculada >= 60 AND v_edad_calculada <= 69.9 THEN
                    -- IDs: 6, 7, 8, 9, 10
                    CASE
                        WHEN v_agb_calculado < 1390 THEN v_id_diagnostico_resultado := 6;
                        WHEN v_agb_calculado >= 1390 AND v_agb_calculado <= 2230 THEN v_id_diagnostico_resultado := 7;
                        WHEN v_agb_calculado > 2230 AND v_agb_calculado <= 5030 THEN v_id_diagnostico_resultado := 8;
                        WHEN v_agb_calculado > 5030 AND v_agb_calculado <= 5850 THEN v_id_diagnostico_resultado := 9;
                        WHEN v_agb_calculado > 5850 THEN v_id_diagnostico_resultado := 10;
                        ELSE v_id_diagnostico_resultado := NULL; 
                    END CASE;

                WHEN v_edad_calculada >= 70 AND v_edad_calculada <= 79.9 THEN
                    -- IDs: 6, 7, 8, 9, 10
                    CASE
                        WHEN v_agb_calculado < 1070 THEN v_id_diagnostico_resultado := 6;
                        WHEN v_agb_calculado >= 1070 AND v_agb_calculado <= 1770 THEN v_id_diagnostico_resultado := 7;
                        WHEN v_agb_calculado > 1770 AND v_agb_calculado <= 4180 THEN v_id_diagnostico_resultado := 8;
                        WHEN v_agb_calculado > 4180 AND v_agb_calculado <= 4890 THEN v_id_diagnostico_resultado := 9;
                        WHEN v_agb_calculado > 4890 THEN v_id_diagnostico_resultado := 10;
                        ELSE v_id_diagnostico_resultado := NULL; 
                    END CASE;

                WHEN v_edad_calculada >= 80 AND v_edad_calculada <= 90.9 THEN
                    -- IDs: 6, 7, 8, 9, 10
                    CASE
                        WHEN v_agb_calculado < 840 THEN v_id_diagnostico_resultado := 6;
                        WHEN v_agb_calculado >= 840 AND v_agb_calculado <= 1370 THEN v_id_diagnostico_resultado := 7;
                        WHEN v_agb_calculado > 1370 AND v_agb_calculado <= 3200 THEN v_id_diagnostico_resultado := 8;
                        WHEN v_agb_calculado > 3200 AND v_agb_calculado <= 3750 THEN v_id_diagnostico_resultado := 9;
                        WHEN v_agb_calculado > 3750 THEN v_id_diagnostico_resultado := 10;
                        ELSE v_id_diagnostico_resultado := NULL; 
                    END CASE;
                ELSE 
                    v_id_diagnostico_resultado := NULL; -- Edad fuera de rango
            END CASE; 

        ELSE
             v_id_diagnostico_resultado := NULL; -- Sexo inválido

    END CASE; -- Fin CASE Sexo
    
    RETURN v_id_diagnostico_resultado; 

EXCEPTION
    WHEN OTHERS THEN
        RAISE EXCEPTION 'Error general en diagnosticar_agb para Paciente ID %, Fecha %, AGB %: %',
                        p_paciente_id, p_fecha, v_agb_calculado, SQLERRM;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_diagnosticar_agb(integer,date) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_diagnosticar_imc | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_diagnosticar_imc(integer,date) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_diagnosticar_imc (p_paciente_id integer, p_fecha date)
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
    v_fecha_nacimiento DATE;
    v_imc_calculado NUMERIC;
    v_edad_anos INTEGER; 
    v_id_diagnostico_resultado INTEGER; 
    v_diagnostico_descripcion TEXT;     -- Variable para la descripción final
BEGIN
    -- Validación de entradas básicas
    IF p_paciente_id IS NULL OR p_fecha IS NULL THEN
        RETURN 'Parámetros de entrada inválidos'; 
    END IF;

    -- 1. Obtener Fecha de Nacimiento del Paciente
    BEGIN
        SELECT p.fecha_nacimiento 
        INTO v_fecha_nacimiento
        FROM public.paciente p 
        WHERE p.id_paciente = p_paciente_id;

        IF NOT FOUND THEN RETURN NULL; END IF;
        IF v_fecha_nacimiento IS NULL THEN RETURN NULL; END IF;
        
    EXCEPTION
        WHEN OTHERS THEN RAISE EXCEPTION 'Error al obtener fecha nacimiento paciente ID %: %', p_paciente_id, SQLERRM;
    END;

    -- 2. Obtener IMC calculado de la tabla Calculo_Antropometria
    BEGIN
        SELECT ca.imc
        INTO v_imc_calculado
        FROM public.Calculo_Antropometria ca 
        WHERE ca.Antropometria_id_paciente = p_paciente_id
          AND ca.Antropometria_fecha = p_fecha;

        -- Si no se encontró el registro o el valor es NULL
        IF NOT FOUND OR v_imc_calculado IS NULL THEN
            RETURN NULL; 
        END IF;
    EXCEPTION
        WHEN OTHERS THEN RAISE EXCEPTION 'Error al obtener IMC pre-calculado para Paciente ID %, Fecha %: %', p_paciente_id, p_fecha, SQLERRM;
    END;

    -- 3. Calcular la Edad en años enteros en la fecha de la medición
    v_edad_anos := EXTRACT(YEAR FROM AGE(p_fecha, v_fecha_nacimiento));

    -- 4. Determinar el ID de diagnóstico según el grupo de edad y el IMC
    IF v_edad_anos >= 18 AND v_edad_anos <= 65 THEN
        -- Lógica para Adultos 18-65 años (IDs 11-18)
        CASE
            WHEN v_imc_calculado < 16 THEN v_id_diagnostico_resultado := 11; 
            WHEN v_imc_calculado >= 16 AND v_imc_calculado < 17 THEN v_id_diagnostico_resultado := 12; 
            WHEN v_imc_calculado >= 17 AND v_imc_calculado < 18.5 THEN v_id_diagnostico_resultado := 13; 
            WHEN v_imc_calculado >= 18.5 AND v_imc_calculado < 25 THEN v_id_diagnostico_resultado := 14; 
            WHEN v_imc_calculado >= 25 AND v_imc_calculado < 30 THEN v_id_diagnostico_resultado := 15; 
            WHEN v_imc_calculado >= 30 AND v_imc_calculado < 35 THEN v_id_diagnostico_resultado := 16; 
            WHEN v_imc_calculado >= 35 AND v_imc_calculado < 40 THEN v_id_diagnostico_resultado := 17; 
            WHEN v_imc_calculado >= 40 THEN v_id_diagnostico_resultado := 18; 
            ELSE v_id_diagnostico_resultado := NULL; 
        END CASE;
        
    ELSIF v_edad_anos > 65 THEN
        -- Lógica para Adultos > 65 años (IDs 13-16, usando el mapeo previo)
        CASE
            WHEN v_imc_calculado <= 23 THEN v_id_diagnostico_resultado := 13; -- Desnutrición (mapeado a leve)
            WHEN v_imc_calculado > 23 AND v_imc_calculado < 28 THEN v_id_diagnostico_resultado := 14; -- Normal
            WHEN v_imc_calculado >= 28 AND v_imc_calculado < 32 THEN v_id_diagnostico_resultado := 15; -- Sobrepeso
            WHEN v_imc_calculado >= 32 THEN v_id_diagnostico_resultado := 16; -- Obesidad (mapeado a Obesidad 1)
            ELSE v_id_diagnostico_resultado := NULL; 
        END CASE;
        
    ELSE 
        -- Para edades menores a 18
         v_id_diagnostico_resultado := NULL; -- No aplica clasificación con estos IDs
    END IF;

    RETURN v_id_diagnostico_resultado;

EXCEPTION
    WHEN OTHERS THEN
        RAISE EXCEPTION 'Error general en diagnosticar_imc para Paciente ID %, Fecha %: %',
                        p_paciente_id, p_fecha, SQLERRM; 
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_diagnosticar_imc(integer,date) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_diagnosticar_ict | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_diagnosticar_ict(integer,date) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_diagnosticar_ict (p_paciente_id integer, p_fecha date)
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
    v_ict_calculado NUMERIC;
    v_id_diagnostico_resultado INTEGER; 
   	v_diagnostico VARCHAR(50);
BEGIN
    -- Obtener ICT calculado de la tabla Calculo_Antropometria
    SELECT indice_cintura_talla
    INTO v_ict_calculado
    FROM Calculo_Antropometria
    WHERE p_paciente_id = Antropometria_id_paciente
    AND p_fecha = Antropometria_fecha;

    -- Validación: Verificar si el ICT de entrada es NULL
    IF v_ict_calculado IS NULL THEN
        RETURN NULL; -- No se puede diagnosticar si no hay valor
    END IF;

    -- Aplicar el algoritmo de clasificación usando CASE y asignando IDs
    CASE
        WHEN v_ict_calculado <= 0.5 THEN 
            v_id_diagnostico_resultado := 19; -- Distribución de grasa no central
        WHEN v_ict_calculado > 0.5 AND v_ict_calculado <= 0.6 THEN 
            v_id_diagnostico_resultado := 20; -- Distribución de grasa central
        WHEN v_ict_calculado > 0.6 THEN 
            v_id_diagnostico_resultado := 21; -- Obesidad central
        ELSE 
             v_id_diagnostico_resultado := NULL; -- Valor no clasificable
    END CASE;
 
    RETURN v_id_diagnostico_resultado; 

EXCEPTION
    WHEN OTHERS THEN
        -- Manejo básico de errores inesperados
        RAISE EXCEPTION 'Error inesperado en diagnosticar_ict ID para ICT %: %',
                        v_ict_calculado, SQLERRM;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_diagnosticar_ict(integer,date) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_obtener_calculos_antropometricos | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_obtener_calculos_antropometricos(integer,date) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_obtener_calculos_antropometricos (p_id_paciente integer, p_fecha date)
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
    -- Variables para almacenar los resultados de los cálculos
    v_imc NUMERIC;
    v_ict NUMERIC;
    v_pmb NUMERIC;
    v_amb NUMERIC;
    v_agb NUMERIC;
    v_pg NUMERIC;
    v_anthropometry_exists BOOLEAN := FALSE;
BEGIN
    -- Validación de entradas
    IF p_id_paciente IS NULL OR p_fecha IS NULL THEN
        -- Devolver un JSON indicando el error en lugar de lanzar excepción
        RETURN json_build_object('error', 'ID Paciente y Fecha son requeridos.');
    END IF;

    -- 1. Verificar si existen datos fuente en Antropometria
    SELECT EXISTS (
        SELECT 1
        FROM public.antropometria a
        WHERE a.Paciente_id_paciente = p_id_paciente AND a.fecha = p_fecha
    ) INTO v_anthropometry_exists;

    IF NOT v_anthropometry_exists THEN
         -- Devolver JSON indicando que no hay datos para calcular
        RETURN json_build_object('error', 'No se encontraron datos de antropometría base para este paciente y fecha.');
    END IF;

    -- 2. Llamar a las funciones de cálculo individuales
    BEGIN
        v_imc := public.fn_calcular_imc(p_id_paciente, p_fecha);
        v_ict := public.fn_calcular_ict(p_id_paciente, p_fecha);
        v_pmb := public.fn_calcular_pmb(p_id_paciente, p_fecha);
        v_amb := public.fn_calcular_amb(p_id_paciente, p_fecha);
        v_agb := public.fn_calcular_agb(p_id_paciente, p_fecha);
        v_pg  := public.fn_calcular_pg(p_id_paciente, p_fecha);
    EXCEPTION
        WHEN OTHERS THEN
             -- Capturar error si ALGUNA función de cálculo falla inesperadamente
             RAISE WARNING 'Error al calcular uno o más valores antropométricos para Paciente ID % y Fecha %: %',
                          p_id_paciente, p_fecha, SQLERRM;
             -- Devolver un JSON de error general
             RETURN json_build_object('error', 'Error durante el cálculo de indicadores antropométricos.', 'detalle_sql', SQLERRM);
    END;

    -- 3. Construir el objeto JSON de resultados
    --    Los valores serán NULL si la función de cálculo respectiva devolvió NULL.
    RETURN json_build_object(
        'id_paciente', p_id_paciente,
        'fecha', p_fecha,
        'imc', v_imc,
        'indice_cintura_talla', v_ict,         
        'perimetro_muscular_braquial', v_pmb,
        'area_muscular_braquial', v_amb,
        'area_grasa_braquial', v_agb,
        'porc_grasa', v_pg
    );

END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_obtener_calculos_antropometricos(integer,date) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_obtener_diagnosticos_antropometricos | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_obtener_diagnosticos_antropometricos(integer,date) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_obtener_diagnosticos_antropometricos (p_id_paciente integer, p_fecha date)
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
    v_target_calculo_id INTEGER; -- ID del registro en Calculo_Antropometria
    v_diagnosticos_json JSON;
BEGIN
    -- Validación de entradas
    IF p_id_paciente IS NULL OR p_fecha IS NULL THEN
        RETURN json_build_object('error', 'ID Paciente y Fecha son requeridos.');
    END IF;

    -- 1. Encontrar el id_calculos_antropometria asociado a paciente y fecha
    BEGIN
        SELECT ca.id_calculos_antropometria
        INTO v_target_calculo_id
        FROM public.calculo_antropometria ca
        WHERE ca.Antropometria_id_paciente = p_id_paciente
          AND ca.Antropometria_fecha = p_fecha;

        IF NOT FOUND THEN
            RETURN json_build_object('mensaje', 'No se encontraron cálculos antropométricos guardados para este paciente y fecha.');
        END IF;
    EXCEPTION
        WHEN OTHERS THEN
            RAISE WARNING 'Error al buscar id_calculos_antropometria para Paciente ID % y Fecha %: %',
                         p_id_paciente, p_fecha, SQLERRM;
            RETURN json_build_object('error', 'Error al buscar el cálculo antropométrico asociado.');
    END;

    -- 2. Obtener todos los diagnósticos asociados a ese cálculo y formatear como JSON
    --    Usamos json_agg para agrupar todas las filas encontradas en un array JSON.
    SELECT COALESCE(
               json_agg(
                   json_build_object(
                       'id_diagnostico', d.id_diagnostico,
                       'descripcion', d.descripcion
                   ) ORDER BY d.id_diagnostico -- Ordenar opcionalmente
               ),
               '[]'::json -- Devolver un array vacío si no se encuentran diagnósticos
           )
    INTO v_diagnosticos_json
    FROM public.diagnostico_antropometria da
    JOIN public.Diagnostico d ON da.Diagnostico_id_diagnostico = d.id_diagnostico
    WHERE da.id_calculos_antropometria = v_target_calculo_id;

    -- 3. Construir el objeto JSON final de resultados
    RETURN json_build_object(
        'id_paciente', p_id_paciente,
        'fecha', p_fecha,
        'id_calculo_antropometria', v_target_calculo_id, -- Informar qué cálculo se usó
        'diagnosticos', v_diagnosticos_json -- El array de diagnósticos
    );

END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_obtener_diagnosticos_antropometricos(integer,date) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_modificar_contrasena_paciente | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_modificar_contrasena_paciente(integer,character varying,character varying) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_modificar_contrasena_paciente (p_id_paciente integer, p_contrasena_actual character varying, p_contrasena_nueva character varying)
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
    v_contrasena_actual_bd VARCHAR;
BEGIN
    -- Obtener la contraseña actual almacenada en la BD
    SELECT contrasena
    INTO v_contrasena_actual_bd
    FROM paciente
    WHERE id_paciente = p_id_paciente;

    -- Validar que el paciente exista
    IF v_contrasena_actual_bd IS NULL THEN
        RAISE EXCEPTION 'Paciente no encontrado.';
    END IF;

    -- Validar que la contraseña actual coincida
    IF v_contrasena_actual_bd <> p_contrasena_actual THEN
        RAISE EXCEPTION 'La contraseña actual no es correcta.';
    END IF;

    -- Actualizar la contraseña
    UPDATE paciente
    SET contrasena = p_contrasena_nueva
    WHERE id_paciente = p_id_paciente;

    RETURN 'Contraseña actualizada correctamente.';
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_modificar_contrasena_paciente(integer,character varying,character varying) OWNER TO postgres;
-- ddl-end --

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
    v_edad_anos := EXTRACT(YEAR FROM AGE(now()::date, v_fecha_nacimiento));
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

-- object: public.fn_obtener_requerimientos | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_obtener_requerimientos(integer) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_obtener_requerimientos (p_id_paciente integer)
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
    v_requerimientos_json JSON;
BEGIN
    -- Validación de entradas
    IF p_id_paciente IS NULL THEN
        RETURN json_build_object('error', 'ID Paciente es requerido.');
    END IF;

    -- 1. Buscar el ÚLTIMO registro de Requerimiento para el paciente
    --    y convertir la fila directamente a JSON.
    SELECT row_to_json(req_rows)
    INTO v_requerimientos_json
    FROM (
        SELECT
            r.id_requerimientos,
            r.id_paciente,
            r.fecha,
            r.requerimiento_calorico,
            r.requerimiento_proteinas,
            r.requerimiento_carbohidratos,
            r.requerimiento_lipidos,
            r.requerimiento_n3,
            r.requerimiento_vita,
            r.requerimiento_b12,
            r.requerimiento_calcio,
            r.requerimiento_hierro,
            r.requerimiento_selenio,
            r.requerimiento_zinc,
            r.requerimiento_potasio,
            r.requerimiento_sodio
        FROM public.Requerimiento r
        WHERE r.id_paciente = p_id_paciente -- Buscar solo por paciente
        ORDER BY r.fecha DESC -- Ordenar por fecha para obtener el último
        LIMIT 1
    ) as req_rows; -- Se necesita un alias para la subconsulta

    -- 2. Verificar si se encontró un registro
    IF v_requerimientos_json IS NULL THEN
        RETURN json_build_object('mensaje', 'No se encontraron requerimientos guardados para este paciente.');
    END IF;

    -- 3. Devolver el objeto JSON encontrado
    RETURN v_requerimientos_json;

EXCEPTION
    WHEN OTHERS THEN
        RAISE WARNING 'Error al obtener requerimientos para Paciente ID %: %',
                     p_id_paciente, SQLERRM;
        RETURN json_build_object('error', 'Error inesperado al obtener los requerimientos.');
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_obtener_requerimientos(integer) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_vinculo_paciente_nutri | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_vinculo_paciente_nutri(integer) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_vinculo_paciente_nutri (IN p_id_paciente integer)
	RETURNS TABLE (id_nutricionista integer, primer_nombre character varying, apellido_materno character varying, correo character varying)
	LANGUAGE plpgsql
	VOLATILE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM cita
        WHERE paciente_id_paciente = p_id_paciente
          AND estado = 'Vinculado'
    ) THEN
        RAISE EXCEPTION 'El paciente con ID % no tiene citas con estado "Vinculado"', p_id_paciente;
    END IF;

    RETURN QUERY
    SELECT 
		n.id_nutricionista,
        n.primer_nombre,
        n.apellido_paterno,
        n.correo
    FROM 
        cita c
    JOIN 
        nutricionista n ON c.nutricionista_id_nutricionista = n.id_nutricionista
    WHERE 
        c.paciente_id_paciente = p_id_paciente
        AND c.estado = 'Vinculado';
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_vinculo_paciente_nutri(integer) OWNER TO postgres;
-- ddl-end --

-- object: public.insertar_especialidad_nutricionista | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.insertar_especialidad_nutricionista(character varying,integer) CASCADE;
CREATE OR REPLACE FUNCTION public.insertar_especialidad_nutricionista (p_nombre_especialidad character varying, p_id_nutricionista integer)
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
    v_id_especialidad INTEGER;
    v_existente INTEGER;
    v_nutricionista_existe INTEGER;
BEGIN
    -- Verificar que el nutricionista exista
    SELECT 1 INTO v_nutricionista_existe
    FROM nutricionista
    WHERE id_nutricionista = p_id_nutricionista;

    IF NOT FOUND THEN
        RETURN 'Nutricionista no encontrado.';
    END IF;

    -- Buscar el ID de la especialidad por nombre (insensible a mayúsculas/minúsculas)
    SELECT id_especialidad
    INTO v_id_especialidad
    FROM especialidad
    WHERE LOWER(descripcion) = LOWER(p_nombre_especialidad);

    IF NOT FOUND THEN
        RETURN 'Especialidad no encontrada.';
    END IF;

    -- Verificar si ya existe la relación
    SELECT 1 INTO v_existente
    FROM especialidad_nutricionista
    WHERE nutricionista_id_nutricionista = p_id_nutricionista
      AND especialidad_id_especialidad = v_id_especialidad;

    IF FOUND THEN
        RETURN 'Especialidad ya existente.';
    END IF;

    -- Insertar si no existe
    INSERT INTO especialidad_nutricionista (nutricionista_id_nutricionista, especialidad_id_especialidad)
    VALUES (p_id_nutricionista, v_id_especialidad);

    RETURN 'Especialidad insertada correctamente.';
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.insertar_especialidad_nutricionista(character varying,integer) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_obtener_pacientes_por_nutricionista | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_obtener_pacientes_por_nutricionista(integer) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_obtener_pacientes_por_nutricionista (IN p_id_nutricionista integer)
	RETURNS TABLE (id_nutricionista integer, id_paciente integer, primer_nombre character varying, segundo_nombre character varying, apellido_paterno character varying, apellido_materno character varying, rut_paciente character varying, dv character, fecha_nacimiento date, sexo character, telefono character varying, correo character varying)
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
        SELECT 1 FROM public.nutricionista n WHERE n.id_nutricionista = p_id_nutricionista
    ) THEN
        RAISE EXCEPTION 'nutricionista no registrado';
    END IF;

    -- Retornar pacientes vinculados
    RETURN QUERY
    SELECT DISTINCT
        c.nutricionista_id_nutricionista AS id_nutricionista,
		p.id_paciente,
        p.primer_nombre,
        p.segundo_nombre,
        p.apellido_paterno,
        p.apellido_materno,
        p.rut_paciente,
        p.dv,
        p.fecha_nacimiento,
        p.sexo,
        p.telefono,
        p.correo
    FROM paciente p
    JOIN cita c ON p.id_paciente = c.paciente_id_paciente
    WHERE c.nutricionista_id_nutricionista = p_id_nutricionista;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_obtener_pacientes_por_nutricionista(integer) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_guardar_calculo_antropometria | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_guardar_calculo_antropometria(integer,date,numeric,numeric,numeric,numeric,numeric,numeric,numeric,numeric) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_guardar_calculo_antropometria (p_id_paciente integer, p_fecha date, p_peso_kg numeric, p_talla_cm numeric, p_circ_cintura_cm numeric, p_perim_braquial_mm numeric, p_pliegue_tricipital_mm numeric, p_pliegue_bicipital_mm numeric, p_pliegue_suprailiaco_mm numeric, p_pliegue_subescapular_mm numeric)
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
    -- Variables para valores calculados
    v_imc_calculado NUMERIC; v_ict_calculado NUMERIC; v_pmb_calculado NUMERIC;
    v_amb_calculado NUMERIC; v_agb_calculado NUMERIC; v_pg_calculado NUMERIC;

    -- Variables para IDs de diagnóstico (INTEGER)
    v_id_diag_imc INTEGER; v_id_diag_ict INTEGER;
    v_id_diag_amb INTEGER; v_id_diag_agb INTEGER;

    v_target_calculo_id INTEGER; -- ID de calculo_antropometria (nuevo o actualizado)
    v_guardar_antropo_result INTEGER; -- Para verificar resultado de la primera función
    v_diag_guardado BOOLEAN;      -- Para verificar resultado de la función de diagnóstico

BEGIN
    -- 1. Llamar a fn_guardar_antropometria para asegurar/actualizar datos base
    --    Esta función ya valida los parámetros numéricos y la existencia del paciente.
    BEGIN
        SELECT public.fn_guardar_antropometria(
                   p_id_paciente, p_fecha, p_peso_kg, p_talla_cm, p_circ_cintura_cm,
                   p_perim_braquial_mm, p_pliegue_tricipital_mm, p_pliegue_bicipital_mm,
                   p_pliegue_suprailiaco_mm, p_pliegue_subescapular_mm
               ) INTO v_guardar_antropo_result;

        -- Verificar si la función tuvo éxito (devuelve el id_paciente)
        IF v_guardar_antropo_result IS NULL OR v_guardar_antropo_result <> p_id_paciente THEN
             RAISE EXCEPTION 'Fallo al guardar/actualizar los datos base de antropometría para Paciente ID % y Fecha %.', p_id_paciente, p_fecha;
        END IF;
    EXCEPTION
        -- Capturar excepciones específicas de fn_guardar_antropometria si es necesario
        WHEN OTHERS THEN RAISE EXCEPTION 'Error ejecutando fn_guardar_antropometria: %', SQLERRM;
    END;

    -- 2. Calcular Valores Antropométricos Derivados
    SELECT public.fn_calcular_imc(p_id_paciente, p_fecha) INTO v_imc_calculado;
    SELECT public.fn_calcular_ict(p_id_paciente, p_fecha) INTO v_ict_calculado;
    SELECT public.fn_calcular_pmb(p_id_paciente, p_fecha) INTO v_pmb_calculado;
    SELECT public.fn_calcular_amb(p_id_paciente, p_fecha) INTO v_amb_calculado;
    SELECT public.fn_calcular_agb(p_id_paciente, p_fecha) INTO v_agb_calculado;
    SELECT public.fn_calcular_pg(p_id_paciente, p_fecha) INTO v_pg_calculado;

    -- 3. UPSERT en Calculo_Antropometria (lógica UPDATE/INSERT explícita)
    UPDATE public.calculo_antropometria
    SET
        imc = v_imc_calculado, indice_cintura_talla = v_ict_calculado,
        area_grasa_braquial = v_agb_calculado, area_muscular_braquial = v_amb_calculado,
        perimetro_muscular_braquial = v_pmb_calculado, porc_grasa = v_pg_calculado
    WHERE Antropometria_id_paciente = p_id_paciente AND Antropometria_fecha = p_fecha
    RETURNING id_calculos_antropometria INTO v_target_calculo_id;

    IF NOT FOUND THEN -- Si el UPDATE no encontró fila, hacer INSERT
        BEGIN
            INSERT INTO public.calculo_antropometria (
                Antropometria_fecha, Antropometria_id_paciente, imc, indice_cintura_talla,
                area_grasa_braquial, area_muscular_braquial, perimetro_muscular_braquial, porc_grasa
            ) VALUES (
                p_fecha, p_id_paciente, v_imc_calculado, v_ict_calculado, v_agb_calculado,
                v_amb_calculado, v_pmb_calculado, v_pg_calculado
            )
            RETURNING id_calculos_antropometria INTO v_target_calculo_id;
        EXCEPTION
            WHEN unique_violation THEN RAISE EXCEPTION 'Conflicto de unicidad al insertar calculo_antropometria...';
            WHEN OTHERS THEN RAISE EXCEPTION 'Error durante INSERT en calculo_antropometria...';
        END;
    END IF;
   
   -- 4. Obtener IDs de Diagnóstico
    SELECT public.fn_diagnosticar_imc(p_id_paciente, p_fecha) INTO v_id_diag_imc;
    SELECT public.fn_diagnosticar_ict(p_id_paciente, p_fecha) INTO v_id_diag_ict;
    SELECT public.fn_diagnosticar_amb(p_id_paciente, p_fecha) INTO v_id_diag_amb;
    SELECT public.fn_diagnosticar_agb(p_id_paciente, p_fecha) INTO v_id_diag_agb;

    -- 5. LLAMAR a la función para guardar los diagnósticos
    IF v_target_calculo_id IS NOT NULL THEN
        SELECT public.fn_guardar_diag_antropometria(
                   v_target_calculo_id, p_fecha,
                   v_id_diag_imc, v_id_diag_ict, v_id_diag_amb, v_id_diag_agb
               ) INTO v_diag_guardado;
         IF NOT v_diag_guardado THEN
             RAISE WARNING 'La función fn_guardar_diag_antropometria no retornó éxito.';
         END IF;
    ELSE
         RAISE WARNING 'No se pudo obtener ID de calculo_antropometria, no se guardaron diagnósticos.';
    END IF;

    -- 6. Devolver el ID del registro Calculo_Antropometria afectado
    RETURN v_target_calculo_id;

EXCEPTION
    WHEN foreign_key_violation THEN
         RAISE EXCEPTION 'Error de FK al guardar cálculo antropometría o diagnóstico para Paciente ID % y Fecha %.', p_id_paciente, p_fecha;
    WHEN unique_violation THEN
         RAISE EXCEPTION 'Error de Unicidad inesperado al guardar cálculo antropometría.';
    WHEN OTHERS THEN
        -- Capturar otros errores, incluyendo los de las funciones llamadas si usan RAISE EXCEPTION
        RAISE EXCEPTION 'Error inesperado en fn_guardar_calculo_antropometria para Paciente ID % y Fecha %: %',
                        p_id_paciente, p_fecha, SQLERRM;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_guardar_calculo_antropometria(integer,date,numeric,numeric,numeric,numeric,numeric,numeric,numeric,numeric) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_guardar_diag_antropometria | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_guardar_diag_antropometria(integer,date,integer,integer,integer,integer) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_guardar_diag_antropometria (p_target_calculo_id integer, p_fecha date, p_id_diag_imc integer, p_id_diag_ict integer, p_id_diag_amb integer, p_id_diag_agb integer)
	RETURNS boolean
	LANGUAGE plpgsql
	VOLATILE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$
BEGIN
    -- Validación básica: Necesitamos el ID del cálculo al que asociar
    IF p_target_calculo_id IS NULL THEN
        RAISE WARNING 'fn_guardar_diag_antropometria: ID de cálculo objetivo es NULL. No se insertarán diagnósticos.';
        RETURN FALSE;
    END IF;
    IF p_fecha IS NULL THEN
         RAISE WARNING 'fn_guardar_diag_antropometria: Fecha es NULL. No se insertarán diagnósticos.';
        RETURN FALSE;
    END IF;

    RAISE NOTICE '[fn_guardar_diag_antropometria] Intentando guardar para Calculo ID: %, Fecha: %', p_target_calculo_id, p_fecha;
    RAISE NOTICE '[fn_guardar_diag_antropometria] IDs Diag -> IMC: %, ICT: %, AMB: %, AGB: %', p_id_diag_imc, p_id_diag_ict, p_id_diag_amb, p_id_diag_agb;

    -- Intentar insertar cada diagnóstico si su ID no es NULL
    IF p_id_diag_imc IS NOT NULL THEN
        RAISE NOTICE '[fn_guardar_diag_antropometria] Insertando IMC ID: %', p_id_diag_imc;
        INSERT INTO public.diagnostico_antropometria (id_calculos_antropometria, Diagnostico_id_diagnostico, Antropometria_fecha)
        VALUES (p_target_calculo_id, p_id_diag_imc, p_fecha)
        ON CONFLICT (id_calculos_antropometria, Diagnostico_id_diagnostico) DO NOTHING;
    END IF;

    IF p_id_diag_ict IS NOT NULL THEN
         RAISE NOTICE '[fn_guardar_diag_antropometria] Insertando ICT ID: %', p_id_diag_ict;
        INSERT INTO public.diagnostico_antropometria (id_calculos_antropometria, Diagnostico_id_diagnostico, Antropometria_fecha)
        VALUES (p_target_calculo_id, p_id_diag_ict, p_fecha)
        ON CONFLICT (id_calculos_antropometria, Diagnostico_id_diagnostico) DO NOTHING;
    END IF;

    IF p_id_diag_amb IS NOT NULL THEN
         RAISE NOTICE '[fn_guardar_diag_antropometria] Insertando AMB ID: %', p_id_diag_amb;
        INSERT INTO public.diagnostico_antropometria (id_calculos_antropometria, Diagnostico_id_diagnostico, Antropometria_fecha)
        VALUES (p_target_calculo_id, p_id_diag_amb, p_fecha)
        ON CONFLICT (id_calculos_antropometria, Diagnostico_id_diagnostico) DO NOTHING;
    END IF;

    IF p_id_diag_agb IS NOT NULL THEN
        RAISE NOTICE '[fn_guardar_diag_antropometria] Insertando AGB ID: %', p_id_diag_agb;
        INSERT INTO public.diagnostico_antropometria (id_calculos_antropometria, Diagnostico_id_diagnostico, Antropometria_fecha)
        VALUES (p_target_calculo_id, p_id_diag_agb, p_fecha)
        ON CONFLICT (id_calculos_antropometria, Diagnostico_id_diagnostico) DO NOTHING;
    END IF;

    -- Si llega aquí, la operación de intentar guardar fue exitosa (aunque no garantice inserción por DO NOTHING)
    RETURN TRUE;

EXCEPTION
    -- Capturar errores específicos de esta función (ej. FK a Diagnostico o Calculo_Antropometria)
    WHEN foreign_key_violation THEN
         RAISE EXCEPTION '[fn_guardar_diag_antropometria] Error de FK: No existe cálculo ID % o diagnóstico ID (%, %, %, %).',
                         p_target_calculo_id, p_id_diag_imc, p_id_diag_ict, p_id_diag_amb, p_id_diag_agb;
    WHEN unique_violation THEN
         -- No debería ocurrir con DO NOTHING, pero por si acaso
         RAISE EXCEPTION '[fn_guardar_diag_antropometria] Error de Unicidad inesperado.';
    WHEN OTHERS THEN
        RAISE EXCEPTION '[fn_guardar_diag_antropometria] Error inesperado: %', SQLERRM;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_guardar_diag_antropometria(integer,date,integer,integer,integer,integer) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_actualizar_informacion_antecedentes_paciente | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_actualizar_informacion_antecedentes_paciente(integer,character varying,character varying,character varying,character varying,character varying) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_actualizar_informacion_antecedentes_paciente (p_id_paciente integer, p_ocupacion character varying, p_horario_laboral character varying, p_conviviente character varying, p_antecedentes_morbidos character varying, p_antecedentes_familiares character varying)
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
    v_exists BOOLEAN;
BEGIN
    -- Verificar existencia del paciente
    SELECT EXISTS (
        SELECT 1 FROM paciente WHERE id_paciente = p_id_paciente
    ) INTO v_exists;

    IF NOT v_exists THEN
        RETURN json_build_object(
            'status', 'error',
            'message', 'Paciente no encontrado con el ID proporcionado.'
        );
    END IF;

    -- Validar longitud de los campos
    IF length(p_ocupacion) > 200 THEN
        RETURN json_build_object('status', 'error', 'message', 'El campo "ocupacion" excede los 200 caracteres.');
    ELSIF length(p_horario_laboral) > 100 THEN
        RETURN json_build_object('status', 'error', 'message', 'El campo "horario_laboral" excede los 100 caracteres.');
    ELSIF length(p_conviviente) > 100 THEN
        RETURN json_build_object('status', 'error', 'message', 'El campo "conviviente" excede los 100 caracteres.');
    ELSIF length(p_antecedentes_morbidos) > 200 THEN
        RETURN json_build_object('status', 'error', 'message', 'El campo "antecedentes_morbidos" excede los 200 caracteres.');
    ELSIF length(p_antecedentes_familiares) > 200 THEN
        RETURN json_build_object('status', 'error', 'message', 'El campo "antecedentes_familiares" excede los 200 caracteres.');
    END IF;

    -- Actualizar datos del paciente
    UPDATE paciente
    SET 
        ocupacion = p_ocupacion,
        horario_laboral = p_horario_laboral,
        conviviente = p_conviviente,
        antecedentes_morbidos = p_antecedentes_morbidos,
        antecedentes_familiares = p_antecedentes_familiares
    WHERE id_paciente = p_id_paciente;

    RETURN json_build_object(
        'status', 'success',
        'message', 'Datos del paciente actualizados correctamente.'
    );
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_actualizar_informacion_antecedentes_paciente(integer,character varying,character varying,character varying,character varying,character varying) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_sincronizar_especialidades | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_sincronizar_especialidades(integer,text[]) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_sincronizar_especialidades (p_id_nutricionista integer, p_especialidades text[])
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
    v_id_especialidad INTEGER;
    v_actuales INTEGER[] := '{}';
    v_nuevas INTEGER[] := '{}';
    v_insertadas TEXT[] := '{}';
    v_borradas TEXT[] := '{}';
    e RECORD;
BEGIN
    -- Validar que el ID sea válido (mayor que 0)
    IF p_id_nutricionista IS NULL OR p_id_nutricionista <= 0 THEN
        RETURN json_build_object(
            'status', 'error',
            'mensaje', 'ID de nutricionista inválido.'
        );
    END IF;

    -- Validar existencia del nutricionista
    IF NOT EXISTS (
        SELECT 1 FROM nutricionista WHERE id_nutricionista = p_id_nutricionista
    ) THEN
        RETURN json_build_object(
            'status', 'error',
            'mensaje', 'Nutricionista no encontrado con ID ' || p_id_nutricionista
        );
    END IF;

    -- Obtener especialidades actuales del nutricionista
    SELECT array_agg(especialidad_id_especialidad)
    INTO v_actuales
    FROM especialidad_nutricionista
    WHERE nutricionista_id_nutricionista = p_id_nutricionista;

    IF v_actuales IS NULL THEN
        v_actuales := '{}';
    END IF;

    -- Traducir nombres de especialidades a IDs
    IF array_length(p_especialidades, 1) > 0 THEN
        SELECT array_agg(id_especialidad)
        INTO v_nuevas
        FROM especialidad
        WHERE LOWER(descripcion) = ANY (
            SELECT LOWER(unnest(p_especialidades))
        );

        IF v_nuevas IS NULL THEN
            v_nuevas := '{}';
        END IF;
    END IF;

    -- Eliminar especialidades no incluidas en p_especialidades
    FOR e IN (
        SELECT id_especialidad, descripcion
        FROM especialidad
        WHERE id_especialidad = ANY(v_actuales)
          AND id_especialidad NOT IN (SELECT unnest(v_nuevas))
    ) LOOP
        DELETE FROM especialidad_nutricionista
        WHERE nutricionista_id_nutricionista = p_id_nutricionista
          AND especialidad_id_especialidad = e.id_especialidad;

        v_borradas := array_append(v_borradas, e.descripcion);
    END LOOP;

    -- Insertar nuevas especialidades
    FOR e IN (
        SELECT id_especialidad, descripcion
        FROM especialidad
        WHERE id_especialidad = ANY(v_nuevas)
          AND id_especialidad NOT IN (SELECT unnest(v_actuales))
    ) LOOP
        INSERT INTO especialidad_nutricionista (
            nutricionista_id_nutricionista,
            especialidad_id_especialidad
        )
        VALUES (p_id_nutricionista, e.id_especialidad);

        v_insertadas := array_append(v_insertadas, e.descripcion);
    END LOOP;

    RETURN json_build_object(
        'status', 'success',
        'insertadas', v_insertadas,
        'eliminadas', v_borradas,
        'mensaje', 'Sincronización completada correctamente.'
    );
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_sincronizar_especialidades(integer,text[]) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_asignar_factor_patologico | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_asignar_factor_patologico(integer,text) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_asignar_factor_patologico (p_id_paciente integer, p_descripcion_factor text)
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
    v_id_factor INTEGER;
BEGIN
    -- Validar existencia del paciente
    IF NOT EXISTS (
        SELECT 1 FROM paciente WHERE id_paciente = p_id_paciente
    ) THEN
        RETURN json_build_object(
            'status', 'error',
            'mensaje', 'Paciente no encontrado con ID ' || p_id_paciente
        );
    END IF;

    -- Si la descripción es NULL, se elimina el factor patológico
    IF p_descripcion_factor IS NULL THEN
        UPDATE paciente
        SET id_factor_patologico = NULL
        WHERE id_paciente = p_id_paciente;

        RETURN json_build_object(
            'status', 'success',
            'mensaje', 'Factor patológico eliminado del paciente.'
        );
    END IF;

    -- Buscar ID del factor patológico según la descripción (case insensitive)
    SELECT id_factor_patologico
    INTO v_id_factor
    FROM factor_patologico
    WHERE LOWER(descripcion) = LOWER(p_descripcion_factor);

    IF NOT FOUND THEN
        RETURN json_build_object(
            'status', 'error',
            'mensaje', 'Descripción de factor patológico no válida: "' || p_descripcion_factor || '".'
        );
    END IF;

    -- Asignar o actualizar el factor en la tabla paciente
    UPDATE paciente
    SET id_factor_patologico = v_id_factor
    WHERE id_paciente = p_id_paciente;

    RETURN json_build_object(
        'status', 'success',
        'mensaje', 'Factor patológico asignado correctamente al paciente.'
    );
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_asignar_factor_patologico(integer,text) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_asignar_actividad_fisica | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_asignar_actividad_fisica(integer,text) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_asignar_actividad_fisica (p_id_paciente integer, p_descripcion_naf text)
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
    v_id_naf INTEGER;
BEGIN
    -- Validar existencia del paciente
    IF NOT EXISTS (
        SELECT 1 FROM paciente WHERE id_paciente = p_id_paciente
    ) THEN
        RETURN json_build_object(
            'status', 'error',
            'mensaje', 'Paciente no encontrado con ID ' || p_id_paciente
        );
    END IF;

    -- Si la descripción es NULL, se elimina el nivel de actividad física
    IF p_descripcion_naf IS NULL THEN
        UPDATE paciente
        SET id_actividad_fisica = NULL
        WHERE id_paciente = p_id_paciente;

        RETURN json_build_object(
            'status', 'success',
            'mensaje', 'Nivel de actividad física eliminado del paciente.'
        );
    END IF;

    -- Buscar ID del nivel de actividad física según la descripción (case insensitive)
    SELECT id_actividad_fisica
    INTO v_id_naf
    FROM nivel_actividad_fisica
    WHERE LOWER(descripcion) = LOWER(p_descripcion_naf);

    IF NOT FOUND THEN
        RETURN json_build_object(
            'status', 'error',
            'mensaje', 'Descripción de nivel de actividad física no válida: "' || p_descripcion_naf || '".'
        );
    END IF;

    -- Asignar o actualizar en la tabla paciente
    UPDATE paciente
    SET id_actividad_fisica = v_id_naf
    WHERE id_paciente = p_id_paciente;

    RETURN json_build_object(
        'status', 'success',
        'mensaje', 'Nivel de actividad física asignado correctamente al paciente.'
    );
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_asignar_actividad_fisica(integer,text) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_guardar_minuta | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_guardar_minuta(integer) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_guardar_minuta (p_id_paciente integer)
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
    v_target_minuta_id INTEGER;
    v_fecha_actual DATE := (clock_timestamp() AT TIME ZONE 'America/Santiago')::date;
BEGIN
    -- Validación inicial
    IF p_id_paciente IS NULL THEN
        RAISE EXCEPTION 'ID Paciente es obligatorio.';
    END IF;

    -- 1. Primero intentar obtener el ID de la minuta existente
    SELECT id_minuta INTO v_target_minuta_id
    FROM public.Minuta
    WHERE Paciente_id_paciente = p_id_paciente
      AND fecha = v_fecha_actual;

    -- 2. Si ya existe, retornar el ID existente (sin incrementar la secuencia)
    IF FOUND THEN
        RETURN v_target_minuta_id;
    END IF;

    -- 3. Si no existe, realizar INSERT
    BEGIN
        INSERT INTO public.Minuta (
            Paciente_id_paciente,
            fecha
        ) VALUES (
            p_id_paciente,
            v_fecha_actual
        )
        RETURNING id_minuta INTO v_target_minuta_id;

        -- Devolver el ID de la Minuta recién creada
        RETURN v_target_minuta_id;
    EXCEPTION
        WHEN unique_violation THEN
            -- En caso de condición de carrera, intentar obtener el ID nuevamente
            SELECT id_minuta INTO v_target_minuta_id
            FROM public.Minuta
            WHERE Paciente_id_paciente = p_id_paciente
              AND fecha = v_fecha_actual;
            
            IF FOUND THEN
                RETURN v_target_minuta_id;
            ELSE
                RAISE EXCEPTION 'Error de unicidad inesperado al guardar minuta.';
            END IF;
    END;

EXCEPTION
    WHEN foreign_key_violation THEN
         RAISE EXCEPTION 'Error de FK: Paciente con ID % no encontrado.', p_id_paciente;
    WHEN check_violation THEN
         RAISE EXCEPTION 'Error de Validación: Uno de los valores viola una restricción CHECK.';
    WHEN OTHERS THEN
        RAISE EXCEPTION 'Error inesperado en fn_guardar_minuta para Paciente ID % y Fecha %: %',
                        p_id_paciente, v_fecha_actual, SQLERRM;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_guardar_minuta(integer) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_guardar_detalle_minuta | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_guardar_detalle_minuta(integer,numeric,integer,integer,time) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_guardar_detalle_minuta (p_id_paciente integer, p_numero_porciones_grupo numeric, p_id_grupo_alimenticio integer, p_id_tiempo_comida integer, p_hora_tiempo_comida time)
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
    v_target_minuta_id INTEGER;    -- ID de la Minuta del día actual
    v_target_detalle_id INTEGER; -- ID del Detalle_Minuta afectado (nuevo o existente)
    v_fecha_actual DATE := (clock_timestamp() AT TIME ZONE 'America/Santiago')::date;
BEGIN
    -- Validación inicial
    IF p_id_paciente IS NULL OR p_numero_porciones_grupo IS NULL OR
       p_id_grupo_alimenticio IS NULL OR p_id_tiempo_comida IS NULL OR p_numero_porciones_grupo < 0 OR
       p_hora_tiempo_comida IS NULL
    THEN
        RAISE EXCEPTION 'Parámetros de entrada inválidos o incompletos.';
    END IF;

    -- 1. Obtener/Asegurar el ID de la Minuta del día actual
    BEGIN
        SELECT public.fn_guardar_minuta(p_id_paciente)
        INTO v_target_minuta_id;

        IF v_target_minuta_id IS NULL THEN
             RAISE EXCEPTION 'No se pudo obtener/guardar la Minuta para Paciente ID % para la fecha actual.', p_id_paciente;
        END IF;
    EXCEPTION
        WHEN OTHERS THEN RAISE EXCEPTION 'Error al llamar a fn_guardar_minuta: %', SQLERRM;
    END;

    -- 2. Intentar ACTUALIZAR Detalle_Minuta primero
    --    La clave es (id_minuta, Paciente_id_paciente, id_tiempo_comida, id_grupo_alimenticio)
    UPDATE public.Detalle_Minuta
    SET
        numero_porciones_grupo = p_numero_porciones_grupo,
        hora_tiempo_comida     = p_hora_tiempo_comida
    WHERE id_minuta            = v_target_minuta_id
      AND Paciente_id_paciente = p_id_paciente
      AND id_tiempo_comida     = p_id_tiempo_comida
      AND id_grupo_alimenticio = p_id_grupo_alimenticio
    RETURNING id_detalle_minuta INTO v_target_detalle_id; -- Capturar ID si se actualizó

    -- 3. Verificar si se actualizó
    IF FOUND THEN
        -- Éxito en UPDATE: Devolver el ID existente (la secuencia no avanzó)
        RETURN v_target_detalle_id;
    END IF;

    -- 4. Si no se encontró para actualizar, realizar INSERT
    BEGIN
        INSERT INTO public.Detalle_Minuta (
            numero_porciones_grupo,
            id_grupo_alimenticio,
            id_tiempo_comida,
            hora_tiempo_comida,
            id_minuta,
            Paciente_id_paciente
        ) VALUES (
            p_numero_porciones_grupo,
            p_id_grupo_alimenticio,
            p_id_tiempo_comida,
            p_hora_tiempo_comida,
            v_target_minuta_id,
            p_id_paciente
        )
        RETURNING id_detalle_minuta INTO v_target_detalle_id; -- Capturar el nuevo ID

        -- Éxito en INSERT: Devolver el nuevo ID (la secuencia avanzó)
        RETURN v_target_detalle_id;

    EXCEPTION
        WHEN unique_violation THEN
             -- Podría ocurrir en condición de carrera si se usa el índice UNIQUE
             RAISE EXCEPTION 'Conflicto de unicidad al insertar detalle minuta después de fallo en UPDATE.';
        WHEN OTHERS THEN RAISE EXCEPTION 'Error durante INSERT en Detalle_Minuta: %', SQLERRM;
    END;

EXCEPTION
    WHEN foreign_key_violation THEN
         RAISE EXCEPTION 'Error de FK al guardar detalle minuta: Paciente, Minuta, Grupo o Tiempo Comida no encontrado.';
    WHEN OTHERS THEN
        RAISE EXCEPTION 'Error inesperado en fn_guardar_detalle_minuta: %', SQLERRM;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_guardar_detalle_minuta(integer,numeric,integer,integer,time) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_guardar_adecuacion_minuta | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_guardar_adecuacion_minuta(integer) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_guardar_adecuacion_minuta (p_id_paciente integer)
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
    -- Variables de Minuta y Requerimiento
    v_target_minuta_id INTEGER;
    v_target_requerimiento_id INTEGER;
    v_req_kcal NUMERIC;
    v_req_prot_g NUMERIC;
    v_req_cho_g NUMERIC;
    v_req_lip_g NUMERIC;

    -- Variables para acumular aportes de la Minuta
    v_minuta_kcal NUMERIC := 0;
    v_minuta_prot NUMERIC := 0;
    v_minuta_cho NUMERIC := 0;
    v_minuta_lip NUMERIC := 0;

    -- Variables para porcentajes de adecuación
    v_porc_adec_calorico NUMERIC;
    v_porc_adec_proteinas NUMERIC;
    v_porc_adec_carbohidratos NUMERIC;
    v_porc_adec_lipidos NUMERIC;

    -- ID de resultado
    v_target_adecuacion_id INTEGER;
BEGIN
    -- Validación inicial
    IF p_id_paciente IS NULL THEN
        RAISE EXCEPTION 'ID Paciente es obligatorio.';
    END IF;

    -- 1. Obtener el ID de la ÚLTIMA minuta para el paciente
    BEGIN
        SELECT m.id_minuta INTO v_target_minuta_id
        FROM public.Minuta m
        WHERE m.Paciente_id_paciente = p_id_paciente
        ORDER BY m.fecha DESC, m.id_minuta DESC -- Ordenar por fecha y luego ID por si hay varias el mismo día
        LIMIT 1;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'No se encontró minuta para Paciente ID %.', p_id_paciente;
        END IF;
    EXCEPTION
        WHEN OTHERS THEN RAISE EXCEPTION 'Error al buscar última minuta para Paciente ID %: %', p_id_paciente, SQLERRM;
    END;

    -- 2. Calcular los aportes totales de la minuta encontrada
    WITH AportesPorDetalle AS (
        SELECT
            COALESCE(ga.aporte_calorico, 0) * dm.numero_porciones_grupo AS kcal_aporte,
            COALESCE(ga.aporte_proteina, 0) * dm.numero_porciones_grupo AS prot_aporte,
            COALESCE(ga.aporte_carbohidratos, 0) * dm.numero_porciones_grupo AS cho_aporte,
            COALESCE(ga.aporte_lipidos, 0) * dm.numero_porciones_grupo AS lip_aporte
        FROM public.Detalle_Minuta dm
        JOIN public.Grupo_Alimenticio ga ON dm.id_grupo_alimenticio = ga.id_grupo_alimenticio
        WHERE dm.id_minuta = v_target_minuta_id AND dm.Paciente_id_paciente = p_id_paciente
    )
    SELECT
        COALESCE(SUM(kcal_aporte), 0),
        COALESCE(SUM(prot_aporte), 0),
        COALESCE(SUM(cho_aporte), 0),
        COALESCE(SUM(lip_aporte), 0)
    INTO
        v_minuta_kcal, v_minuta_prot, v_minuta_cho, v_minuta_lip
    FROM AportesPorDetalle;

    -- 3. Obtener el ÚLTIMO registro de Requerimiento para el paciente
    BEGIN
        SELECT
            r.id_requerimientos, r.requerimiento_calorico, r.requerimiento_proteinas,
            r.requerimiento_carbohidratos, r.requerimiento_lipidos
        INTO
            v_target_requerimiento_id, v_req_kcal, v_req_prot_g,
            v_req_cho_g, v_req_lip_g
        FROM public.Requerimiento r
        WHERE r.id_paciente = p_id_paciente
        ORDER BY r.fecha DESC
        LIMIT 1;

        IF NOT FOUND THEN RAISE EXCEPTION 'No se encontraron requerimientos para Paciente ID %.', p_id_paciente; END IF;

        -- Validar requerimientos base
        IF v_req_kcal IS NULL OR v_req_kcal = 0 OR v_req_prot_g IS NULL OR v_req_prot_g = 0 OR
           v_req_cho_g IS NULL OR v_req_cho_g = 0 OR v_req_lip_g IS NULL OR v_req_lip_g = 0 THEN
             RAISE WARNING 'Requerimientos base son NULL o CERO para Paciente ID %.', p_id_paciente;
             -- Asignar NULL a los porcentajes si falta un requerimiento base
             v_porc_adec_calorico := NULL; v_porc_adec_proteinas := NULL;
             v_porc_adec_carbohidratos := NULL; v_porc_adec_lipidos := NULL;
        ELSE
            -- 4. Calcular Porcentajes de Adecuación
            v_porc_adec_calorico := ROUND((v_minuta_kcal / v_req_kcal) * 100, 2);
            v_porc_adec_proteinas := ROUND((v_minuta_prot / v_req_prot_g) * 100, 2);
            v_porc_adec_carbohidratos := ROUND((v_minuta_cho / v_req_cho_g) * 100, 2);
            v_porc_adec_lipidos := ROUND((v_minuta_lip / v_req_lip_g) * 100, 2);
        END IF;

    EXCEPTION WHEN OTHERS THEN RAISE EXCEPTION 'Error al obtener requerimientos para Paciente ID %: %', p_id_paciente, SQLERRM;
    END;

    -- 5. Realizar UPSERT en Calculo_Adecuacion_Minuta usando id_requerimientos como clave
    
    INSERT INTO public.Calculo_Adecuacion_Minuta (
        id_requerimientos, -- Clave de conflicto y FK
        porc_adecuacion_calorico, porc_adec_proteinas, porc_adec_carbohidratos, porc_adec_lipidos
    ) VALUES (
        v_target_requerimiento_id, -- Usar el ID del requerimiento encontrado
        v_porc_adec_calorico, v_porc_adec_proteinas, v_porc_adec_carbohidratos, v_porc_adec_lipidos
    )
    ON CONFLICT (id_requerimientos) DO UPDATE SET
        porc_adecuacion_calorico = EXCLUDED.porc_adecuacion_calorico,
        porc_adec_proteinas      = EXCLUDED.porc_adec_proteinas,
        porc_adec_carbohidratos  = EXCLUDED.porc_adec_carbohidratos,
        porc_adec_lipidos        = EXCLUDED.porc_adec_lipidos
    RETURNING id_adecuacion_minuta INTO v_target_adecuacion_id;

    -- 6. Devolver el ID del registro Calculo_Adecuacion_Minuta afectado
    RETURN v_target_adecuacion_id;

EXCEPTION
    WHEN division_by_zero THEN RAISE EXCEPTION 'Error en adecuación minuta: División por cero (Requerimiento = 0?).';
    WHEN foreign_key_violation THEN RAISE EXCEPTION 'Error de FK al guardar adecuación minuta (id_requerimientos % no existe?).', v_target_requerimiento_id;
    WHEN unique_violation THEN RAISE EXCEPTION 'Error de Unicidad al guardar adecuación minuta.';
    WHEN OTHERS THEN RAISE EXCEPTION 'Error inesperado en fn_guardar_adecuacion_minuta para Paciente ID %: %', p_id_paciente, SQLERRM;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_guardar_adecuacion_minuta(integer) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_cancelar_disponibilidad | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_cancelar_disponibilidad(integer) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_cancelar_disponibilidad (p_id_disponibilidad integer)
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
  v_estado TEXT;
  v_fecha DATE;
  v_hora TIME;
  v_id_nutricionista INTEGER;
BEGIN
  -- Verificar existencia de la disponibilidad
  SELECT estado, fecha, hora, nutricionista_id_nutricionista
  INTO v_estado, v_fecha, v_hora, v_id_nutricionista
  FROM disponibilidad
  WHERE id_disponibilidad = p_id_disponibilidad;

  IF NOT FOUND THEN
    RETURN 'Disponibilidad no encontrada.';
  END IF;

  -- Si está disponible, simplemente se elimina
  IF v_estado = 'Disponible' THEN
    DELETE FROM disponibilidad WHERE id_disponibilidad = p_id_disponibilidad;
    RETURN 'Disponibilidad eliminada correctamente.';
  END IF;

  -- Si está reservada, se cancela y se actualiza la cita
  IF v_estado = 'Reservada' THEN
    UPDATE disponibilidad
    SET estado = 'Cancelada'
    WHERE id_disponibilidad = p_id_disponibilidad;

    UPDATE cita
    SET estado = 'Cancelada por Nutricionista'
    WHERE nutricionista_id_nutricionista = v_id_nutricionista
      AND fecha_hora = make_timestamp(
        EXTRACT(YEAR FROM v_fecha)::int,
        EXTRACT(MONTH FROM v_fecha)::int,
        EXTRACT(DAY FROM v_fecha)::int,
        EXTRACT(HOUR FROM v_hora)::int,
        EXTRACT(MINUTE FROM v_hora)::int,
        0
      )
      AND estado = 'Reservada';

    RETURN 'Disponibilidad cancelada. La cita ha sido cancelada y se debe notificar al paciente.';
  END IF;

  -- Si ya está cancelada, no se hace nada
  RETURN 'La disponibilidad ya se encuentra cancelada.';
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_cancelar_disponibilidad(integer) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_obtener_disponibilidades_visibles | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_obtener_disponibilidades_visibles(integer,integer) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_obtener_disponibilidades_visibles (IN p_id_nutricionista integer, IN p_id_paciente integer)
	RETURNS TABLE (id_disponibilidad integer, fecha date, hora time, estado_visible character varying)
	LANGUAGE plpgsql
	VOLATILE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$
BEGIN
  RETURN QUERY
  SELECT 
    d.id_disponibilidad,
    d.fecha,
    d.hora,
    CASE 
      WHEN d.estado = 'Disponible' THEN 'Disponible'
      WHEN d.estado = 'Reservada' AND c.paciente_id_paciente = p_id_paciente THEN 'Reservada por ti'
      ELSE 'No disponible'
    END::VARCHAR(30) AS estado_visible
  FROM disponibilidad d
  LEFT JOIN cita c
    ON c.nutricionista_id_nutricionista = d.nutricionista_id_nutricionista
   AND c.fecha_hora = make_timestamp(
        EXTRACT(YEAR FROM d.fecha)::int,
        EXTRACT(MONTH FROM d.fecha)::int,
        EXTRACT(DAY FROM d.fecha)::int,
        EXTRACT(HOUR FROM d.hora)::int,
        EXTRACT(MINUTE FROM d.hora)::int,
        0
   )
   AND c.estado = 'Reservada'
  WHERE d.nutricionista_id_nutricionista = p_id_nutricionista
    AND d.estado IN ('Disponible', 'Reservada', 'Cancelada')
  ORDER BY d.fecha ASC, d.hora ASC;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_obtener_disponibilidades_visibles(integer,integer) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_obtener_minuta | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_obtener_minuta(integer) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_obtener_minuta (p_id_paciente integer)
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
    v_target_minuta_id INTEGER;
    v_rechazados INTEGER[];
    v_minuta_agrupada_json JSON;
BEGIN
    IF p_id_paciente IS NULL THEN RETURN json_build_object('error', 'ID Paciente es obligatorio.'); END IF;

    SELECT m.id_minuta INTO v_target_minuta_id
    FROM public.Minuta m WHERE m.Paciente_id_paciente = p_id_paciente
    ORDER BY m.fecha DESC, m.id_minuta DESC LIMIT 1;
    IF NOT FOUND THEN RETURN json_build_object('mensaje', 'No se encontró minuta registrada.'); END IF;

    SELECT COALESCE(array_agg(ar.id_alimento), ARRAY[]::integer[])
    INTO v_rechazados
    FROM public.Alimento_Rechazo ar WHERE ar.Paciente_id_paciente = p_id_paciente;

    WITH
    DetallesConGrupo AS (
       SELECT dm.id_tiempo_comida, dm.hora_tiempo_comida, dm.id_grupo_alimenticio,
              ga.descripcion AS grupo_descripcion, dm.numero_porciones_grupo
       FROM public.Detalle_Minuta dm
       JOIN public.Grupo_Alimenticio ga ON dm.id_grupo_alimenticio = ga.id_grupo_alimenticio
       WHERE dm.id_minuta = v_target_minuta_id AND dm.Paciente_id_paciente = p_id_paciente
    ),
    OpcionesAlimento AS (
        SELECT
            det.id_tiempo_comida, det.hora_tiempo_comida, det.id_grupo_alimenticio,
            det.grupo_descripcion, a.nombre_alimento, a.medida, a.numero_medida,
            det.numero_porciones_grupo
        FROM DetallesConGrupo det
        JOIN public.Alimento a ON det.id_grupo_alimenticio = a.id_grupo_alimenticio
        WHERE a.id_alimento <> ALL(v_rechazados)
    ),
    GruposPorTiempo AS (
         SELECT
            oa.id_tiempo_comida,
            oa.grupo_descripcion,
            json_agg(
                json_build_object(
                    'alimento', oa.nombre_alimento,
                    -- *** LLAMADA A LA FUNCIÓN EXTERNA ***
                    'cantidad', public.fn_decimal_a_fraccion(oa.numero_porciones_grupo * COALESCE(oa.numero_medida, 1)),
                    'medida', oa.medida
                ) ORDER BY oa.nombre_alimento
            ) AS opciones
         FROM OpcionesAlimento oa
         GROUP BY oa.id_tiempo_comida, oa.grupo_descripcion, oa.id_grupo_alimenticio
    ),
    TiemposUnicos AS (
        SELECT DISTINCT ON (dcg.id_tiempo_comida)
               dcg.id_tiempo_comida,
               TO_CHAR(dcg.hora_tiempo_comida, 'HH24:MI') AS hora_formateada
        FROM DetallesConGrupo dcg
        ORDER BY dcg.id_tiempo_comida, dcg.hora_tiempo_comida
    )
    SELECT COALESCE(
        json_agg(
            json_build_object(
                 'tiempo_comida', tc.descripcion,
                 'hora_sugerida', tu.hora_formateada,
                 'grupos', (SELECT json_agg(gpt ORDER BY gpt.grupo_descripcion)
                           FROM GruposPorTiempo gpt
                           WHERE gpt.id_tiempo_comida = tu.id_tiempo_comida)
            ) ORDER BY tc.id_tiempo_comida
        ),
        '[]'::json
    )
    INTO v_minuta_agrupada_json
    FROM TiemposUnicos tu
    JOIN public.Tiempo_Comida tc ON tu.id_tiempo_comida = tc.id_tiempo_comida;

    RETURN json_build_object(
        'id_paciente', p_id_paciente,
        'id_minuta', v_target_minuta_id,
        'tiempos_de_comida', v_minuta_agrupada_json
    );

EXCEPTION
    WHEN OTHERS THEN
        RAISE WARNING 'Error inesperado en fn_obtener_minuta_con_opciones_json para Paciente ID %: %', p_id_paciente, SQLERRM;
        RETURN json_build_object('error', 'Error inesperado al generar la minuta con opciones.');
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_obtener_minuta(integer) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_decimal_a_fraccion | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_decimal_a_fraccion(numeric) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_decimal_a_fraccion (p_cantidad numeric)
	RETURNS text
	LANGUAGE plpgsql
	IMMUTABLE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$
BEGIN
    IF p_cantidad IS NULL THEN RETURN NULL; END IF;
    IF p_cantidad = 0.5 THEN RETURN '1/2';
   	ELSIF p_cantidad = 0.2 THEN RETURN '1/5';
    ELSIF p_cantidad = 0.25 THEN RETURN '1/4';
    ELSIF p_cantidad = 0.75 THEN RETURN '3/4';
    ELSIF ABS(p_cantidad - 0.33) < 0.01 OR ABS(p_cantidad - 0.333) < 0.001 THEN RETURN '1/3';
    ELSIF ABS(p_cantidad - 0.66) < 0.01 OR ABS(p_cantidad - 0.666) < 0.001 THEN RETURN '2/3';
   	ELSIF p_cantidad = 1.5 THEN RETURN '1 1/2';
   	ELSIF p_cantidad = 2.5 THEN RETURN '2 1/2';
   	ELSIF ABS(p_cantidad - 1.33) < 0.01 OR ABS(p_cantidad - 1.333) < 0.001 THEN RETURN '1 1/3';
   	ELSIF ABS(p_cantidad - 2.33) < 0.01 OR ABS(p_cantidad - 2.333) < 0.001 THEN RETURN '2 1/3';
    ELSIF p_cantidad = TRUNC(p_cantidad) THEN RETURN TRUNC(p_cantidad)::TEXT;
    ELSE RETURN ROUND(p_cantidad, 2)::TEXT;
    END IF;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_decimal_a_fraccion(numeric) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_actualizar_estado_cita | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_actualizar_estado_cita(integer,integer,timestamp,character varying) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_actualizar_estado_cita (p_id_paciente integer, p_id_nutricionista integer, p_fecha_hora timestamp, p_nuevo_estado character varying)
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
  v_estado_actual VARCHAR(30);
  v_fecha DATE;
  v_hora TIME;
  v_estado_aplicado VARCHAR(30);  -- !!! Nuevo: para almacenar el estado real a aplicar
BEGIN
  -- Verificar que la cita exista
  SELECT 
    estado, 
    fecha_hora::date, 
    fecha_hora::time
  INTO 
    v_estado_actual, 
    v_fecha, 
    v_hora
  FROM cita
  WHERE paciente_id_paciente = p_id_paciente
    AND nutricionista_id_nutricionista = p_id_nutricionista
    AND fecha_hora = p_fecha_hora;

  IF NOT FOUND THEN
    RETURN 'La cita especificada no existe.';
  END IF;

  -- Verificar que el estado actual sea "Reservada"
  IF v_estado_actual <> 'Reservada' THEN
    RETURN 'Solo se pueden actualizar citas que estén en estado "Reservada".';
  END IF;

  -- Validar nuevo estado
  IF p_nuevo_estado NOT IN ('Cancelada', 'Completada') THEN
    RETURN 'El nuevo estado debe ser "Cancelada" o "Completada".';
  END IF;

  -- Determinar el estado real a aplicar
  IF p_nuevo_estado = 'Cancelada' THEN
    v_estado_aplicado := 'Cancelada por Nutricionista';
  ELSE
    v_estado_aplicado := p_nuevo_estado;
  END IF;

  -- Actualizar el estado de la cita
  UPDATE cita
  SET estado = v_estado_aplicado
  WHERE paciente_id_paciente = p_id_paciente
    AND nutricionista_id_nutricionista = p_id_nutricionista
    AND fecha_hora = p_fecha_hora;

  -- Si se cancela, actualizar disponibilidad asociada a "Disponible"
  IF v_estado_aplicado = 'Cancelada por Nutricionista' THEN
    UPDATE disponibilidad
    SET estado = 'Disponible'
    WHERE nutricionista_id_nutricionista = p_id_nutricionista
      AND fecha = v_fecha
      AND hora = v_hora;
  END IF;

  RETURN FORMAT('Cita actualizada correctamente a "%s".', v_estado_aplicado);
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_actualizar_estado_cita(integer,integer,timestamp,character varying) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_obtener_historial_citas_nutricionista | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_obtener_historial_citas_nutricionista(integer) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_obtener_historial_citas_nutricionista (IN p_id_nutricionista integer)
	RETURNS TABLE (fecha_hora timestamp, estado character varying, paciente_nombre text, motivo_consulta character varying, hecho_relevante text)
	LANGUAGE plpgsql
	VOLATILE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$
BEGIN
  RETURN QUERY
  SELECT 
    c.fecha_hora,
    c.estado,
    CONCAT(p.primer_nombre, ' ', p.apellido_materno) AS paciente_nombre,
    c.motivo_consulta,
    c.hecho_relevante
  FROM cita c
  JOIN paciente p ON p.id_paciente = c.paciente_id_paciente
  WHERE c.nutricionista_id_nutricionista = p_id_nutricionista
    AND c.estado <> 'Vinculado'
  ORDER BY c.fecha_hora , estado DESC;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_obtener_historial_citas_nutricionista(integer) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_obtener_historial_citas_nutricionista_paciente | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_obtener_historial_citas_nutricionista_paciente(integer,integer) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_obtener_historial_citas_nutricionista_paciente (IN p_id_nutricionista integer, IN p_id_paciente integer)
	RETURNS TABLE (fecha_hora timestamp, estado character varying, paciente_nombre text, motivo_consulta character varying, hecho_relevante text, nutricionista_nombre text, nutricionista_correo character varying)
	LANGUAGE plpgsql
	VOLATILE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$
BEGIN
  RETURN QUERY
  SELECT 
    c.fecha_hora,
    c.estado,
    CONCAT(p.primer_nombre, ' ', p.apellido_materno) AS paciente_nombre,
    c.motivo_consulta,
    c.hecho_relevante,
    CONCAT(n.primer_nombre, ' ', n.apellido_materno) AS nutricionista_nombre,
    n.correo
  FROM cita c
  JOIN paciente p ON p.id_paciente = c.paciente_id_paciente
  JOIN nutricionista n ON n.id_nutricionista = c.nutricionista_id_nutricionista
  WHERE c.nutricionista_id_nutricionista = p_id_nutricionista
    AND c.paciente_id_paciente = p_id_paciente
    AND c.estado <> 'Vinculado'
  ORDER BY c.fecha_hora DESC;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_obtener_historial_citas_nutricionista_paciente(integer,integer) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_cancelar_cita_paciente | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_cancelar_cita_paciente(integer,integer,timestamp) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_cancelar_cita_paciente (p_id_paciente integer, p_id_nutricionista integer, p_fecha_hora timestamp)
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
  v_estado_actual VARCHAR(30);
  v_fecha DATE := p_fecha_hora::date;
  v_hora TIME := p_fecha_hora::time;
  v_cita_encontrada BOOLEAN;
BEGIN
  -- Verificar existencia del paciente
  IF NOT EXISTS (
    SELECT 1 FROM paciente WHERE id_paciente = p_id_paciente
  ) THEN
    RETURN 'El paciente especificado no existe.';
  END IF;

  -- Verificar existencia del nutricionista
  IF NOT EXISTS (
    SELECT 1 FROM nutricionista WHERE id_nutricionista = p_id_nutricionista
  ) THEN
    RETURN 'El nutricionista especificado no existe.';
  END IF;

  -- Verificar existencia de la cita exacta
  SELECT estado INTO v_estado_actual
  FROM cita
  WHERE paciente_id_paciente = p_id_paciente
    AND nutricionista_id_nutricionista = p_id_nutricionista
    AND fecha_hora = p_fecha_hora;

  IF NOT FOUND THEN
    -- Buscar si hay alguna cita que coincida por fecha solamente
    SELECT EXISTS (
      SELECT 1 FROM cita
      WHERE paciente_id_paciente = p_id_paciente
        AND nutricionista_id_nutricionista = p_id_nutricionista
        AND DATE(fecha_hora) = v_fecha
    ) INTO v_cita_encontrada;

    IF v_cita_encontrada THEN
      RETURN 'No existe una cita que coincida exactamente con la hora especificada.';
    END IF;

    RETURN 'No existe cita con esa fecha para el paciente y nutricionista.';
  END IF;

  -- Solo se puede cancelar si está en estado "Reservada"
  IF v_estado_actual <> 'Reservada' THEN
    RETURN 'Solo se pueden cancelar citas que estén en estado "Reservada".';
  END IF;

  -- Cancelar la cita
  UPDATE cita
  SET estado = 'Cancelada por Paciente'
  WHERE paciente_id_paciente = p_id_paciente
    AND nutricionista_id_nutricionista = p_id_nutricionista
    AND fecha_hora = p_fecha_hora;

  -- Liberar la disponibilidad asociada
  UPDATE disponibilidad
  SET estado = 'Disponible'
  WHERE nutricionista_id_nutricionista = p_id_nutricionista
    AND fecha = v_fecha
    AND hora = v_hora;

  RETURN 'Cita cancelada correctamente por el paciente.';
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_cancelar_cita_paciente(integer,integer,timestamp) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_obtener_notificaciones_cancelacion | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_obtener_notificaciones_cancelacion(integer,character varying) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_obtener_notificaciones_cancelacion (IN p_id_usuario integer, IN p_rol character varying)
	RETURNS TABLE (id_paciente integer, id_nutricionista integer, fecha_hora timestamp, estado character varying, motivo_consulta character varying, hecho_relevante text, contraparte_nombre text)
	LANGUAGE plpgsql
	VOLATILE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$
BEGIN
  IF p_rol = 'paciente' THEN
    -- Verificar existencia del paciente
    IF NOT EXISTS (
      SELECT 1 FROM paciente WHERE paciente.id_paciente = p_id_usuario
    ) THEN
      RAISE EXCEPTION 'Paciente no encontrado.';
    END IF;

    RETURN QUERY
    SELECT 
      c.paciente_id_paciente,
      c.nutricionista_id_nutricionista,
      c.fecha_hora,
      c.estado,
      c.motivo_consulta,
      c.hecho_relevante,
      CONCAT(n.primer_nombre, ' ', n.apellido_paterno) AS contraparte_nombre
    FROM cita c
    JOIN nutricionista n ON n.id_nutricionista = c.nutricionista_id_nutricionista
    WHERE c.paciente_id_paciente = p_id_usuario
      AND c.estado = 'Cancelada por Nutricionista'
    ORDER BY c.fecha_hora DESC;

  ELSIF p_rol = 'nutricionista' THEN
    -- Verificar existencia del nutricionista
    IF NOT EXISTS (
      SELECT 1 FROM nutricionista WHERE nutricionista.id_nutricionista = p_id_usuario
    ) THEN
      RAISE EXCEPTION 'Nutricionista no encontrado.';
    END IF;

    RETURN QUERY
    SELECT 
      c.paciente_id_paciente,
      c.nutricionista_id_nutricionista,
      c.fecha_hora,
      c.estado,
      c.motivo_consulta,
      c.hecho_relevante,
      CONCAT(p.primer_nombre, ' ', p.apellido_paterno) AS contraparte_nombre
    FROM cita c
    JOIN paciente p ON p.id_paciente = c.paciente_id_paciente
    WHERE c.nutricionista_id_nutricionista = p_id_usuario
      AND c.estado = 'Cancelada por Paciente'
    ORDER BY c.fecha_hora DESC;

  ELSE
    RAISE EXCEPTION 'Rol inválido. Debe ser "paciente" o "nutricionista".';
  END IF;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_obtener_notificaciones_cancelacion(integer,character varying) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_obtener_adecuacion_minuta | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_obtener_adecuacion_minuta(integer) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_obtener_adecuacion_minuta (p_id_paciente integer)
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
    v_latest_requerimiento_id INTEGER;
    v_adecuacion_minuta_json JSON;
BEGIN
    -- Validación de entradas
    IF p_id_paciente IS NULL THEN
        RETURN json_build_object('error', 'ID Paciente es requerido.');
    END IF;

    -- 1. Encontrar el ID del ÚLTIMO registro de Requerimiento para el paciente
    BEGIN
        SELECT r.id_requerimientos
        INTO v_latest_requerimiento_id
        FROM public.Requerimiento r
        WHERE r.id_paciente = p_id_paciente
        ORDER BY r.fecha DESC -- Asegurar que obtenemos el más reciente
        LIMIT 1;

        IF NOT FOUND THEN
            RETURN json_build_object('mensaje', 'No se encontraron requerimientos previos para este paciente.');
        END IF;
    EXCEPTION
        WHEN OTHERS THEN
             RAISE WARNING 'Error al buscar último requerimiento para Paciente ID %: %', p_id_paciente, SQLERRM;
             RETURN json_build_object('error', 'Error al buscar requerimientos asociados.');
    END;

    -- 2. Buscar el registro de Adecuación_Minuta asociado a ese último requerimiento
    --    y convertir la fila directamente a JSON.
    SELECT row_to_json(adecuacion_rows)
    INTO v_adecuacion_minuta_json
    FROM (
        SELECT
            cam.id_adecuacion_minuta,
            cam.porc_adecuacion_calorico,
            cam.porc_adec_proteinas,
            cam.porc_adec_carbohidratos,
            cam.porc_adec_lipidos,
            cam.id_requerimientos -- Incluir como referencia
        FROM public.Calculo_Adecuacion_Minuta cam
        WHERE cam.id_requerimientos = v_latest_requerimiento_id
    ) as adecuacion_rows; -- Alias necesario

    -- 3. Verificar si se encontró un registro de adecuación de minuta
    IF v_adecuacion_minuta_json IS NULL THEN
        RETURN json_build_object('mensaje', 'No se encontró cálculo de adecuación de minuta guardado para los últimos requerimientos de este paciente.');
    END IF;

    -- 4. Devolver el objeto JSON encontrado
    RETURN v_adecuacion_minuta_json;

EXCEPTION
    WHEN OTHERS THEN
        RAISE WARNING 'Error al obtener adecuación de minuta para Paciente ID %: %',
                     p_id_paciente, SQLERRM;
        RETURN json_build_object('error', 'Error inesperado al obtener la adecuación de minuta.');
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_obtener_adecuacion_minuta(integer) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_obtener_calculos_y_diagnosticos_antropometria | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_obtener_calculos_y_diagnosticos_antropometria(integer,date) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_obtener_calculos_y_diagnosticos_antropometria (p_id_paciente integer, p_fecha date)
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
    -- Variables para valores calculados
    v_imc NUMERIC; v_ict NUMERIC; v_pmb NUMERIC;
    v_amb NUMERIC; v_agb NUMERIC; v_pg NUMERIC;

    -- Variables para diagnósticos (TEXTO)
    v_diag_imc TEXT; v_diag_ict TEXT;
    v_diag_amb TEXT; v_diag_agb TEXT;

    v_calculo_antropometria_id INTEGER;
BEGIN
    -- Validación de entradas
    IF p_id_paciente IS NULL OR p_fecha IS NULL THEN
        RETURN json_build_object('error', 'ID Paciente y Fecha son requeridos.');
    END IF;

    -- 1. Encontrar el id_calculos_antropometria asociado a paciente y fecha
    BEGIN
        SELECT ca.id_calculos_antropometria
        INTO v_calculo_antropometria_id
        FROM public.calculo_antropometria ca
        WHERE ca.Antropometria_id_paciente = p_id_paciente
        AND ca.Antropometria_fecha = p_fecha;

        IF NOT FOUND THEN
            RETURN json_build_object('mensaje', 'No se encontraron cálculos antropométricos guardados para este paciente y fecha.');
        END IF;
    EXCEPTION
        WHEN OTHERS THEN
            RAISE WARNING 'Error al buscar id_calculos_antropometria para Paciente ID % y Fecha %: %',
                         p_id_paciente, p_fecha, SQLERRM;
            RETURN json_build_object('error', 'Error al buscar el cálculo antropométrico asociado.');
    END;

    -- 2. Obtener todos los valores antropométricos
    BEGIN
        SELECT imc, indice_cintura_talla, area_grasa_braquial, area_muscular_braquial, perimetro_muscular_braquial, porc_grasa
        INTO  v_imc, v_ict, v_agb, v_amb, v_pmb, v_pg
        FROM public.calculo_antropometria
        WHERE antropometria_id_paciente = p_id_paciente
        AND antropometria_fecha = p_fecha;
    EXCEPTION
        WHEN OTHERS THEN
             RAISE WARNING 'Error al obtener valores antropométricos para Paciente ID % y Fecha %: %', p_id_paciente, p_fecha, SQLERRM;
             RETURN json_build_object('error', 'Error durante la obtención de indicadores.', 'detalle_sql', SQLERRM);
    END;

    -- 3. Obtener diagnósticos y asignarlos a las variables correspondientes
    BEGIN
        SELECT 
            MAX(CASE WHEN d.id_diagnostico BETWEEN 1 AND 5 THEN d.descripcion END),
            MAX(CASE WHEN d.id_diagnostico BETWEEN 6 AND 10 THEN d.descripcion END),
            MAX(CASE WHEN d.id_diagnostico BETWEEN 11 AND 18 OR d.id_diagnostico BETWEEN 22 AND 23 THEN d.descripcion END),
            MAX(CASE WHEN d.id_diagnostico BETWEEN 19 AND 21 THEN d.descripcion END)
        INTO v_diag_amb, v_diag_agb, v_diag_imc, v_diag_ict
        FROM public.diagnostico_antropometria da
        JOIN public.diagnostico d ON da.Diagnostico_id_diagnostico = d.id_diagnostico
        WHERE da.id_calculos_antropometria = v_calculo_antropometria_id;
    EXCEPTION
        WHEN OTHERS THEN
            RAISE WARNING 'Error al obtener diagnósticos textuales para Paciente ID % y Fecha %: %', p_id_paciente, p_fecha, SQLERRM;
    END;

    -- 4. Construir el objeto JSON de resultados con la estructura deseada
    RETURN json_build_object(
        'id_paciente', p_id_paciente,
        'fecha', p_fecha,
        'id_calculo_antropometria', v_calculo_antropometria_id,

        'imc', CASE
                   WHEN v_imc IS NOT NULL THEN
                       json_build_object('calculado', ROUND(v_imc, 2), 'diagnostico', v_diag_imc)
                   ELSE NULL
               END,
        'indice_cintura_talla', CASE
                                   WHEN v_ict IS NOT NULL THEN
                                       json_build_object('calculado', ROUND(v_ict, 3), 'diagnostico', v_diag_ict)
                                   ELSE NULL
                               END,
        'perimetro_muscular_braquial', CASE
                                         WHEN v_pmb IS NOT NULL THEN
                                             json_build_object('calculado', ROUND(v_pmb, 2)) 
                                         ELSE NULL
                                     END,
        'area_muscular_braquial', CASE
                                     WHEN v_amb IS NOT NULL THEN
                                         json_build_object('calculado', ROUND(v_amb, 2), 'diagnostico', v_diag_amb)
                                     ELSE NULL
                                 END,
        'area_grasa_braquial', CASE
                                  WHEN v_agb IS NOT NULL THEN
                                      json_build_object('calculado', ROUND(v_agb, 2), 'diagnostico', v_diag_agb)
                                  ELSE NULL
                              END,
        'porc_grasa', CASE
                         WHEN v_pg IS NOT NULL THEN
                             json_build_object('calculado', ROUND(v_pg, 2))
                         ELSE NULL
                     END
    );
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_obtener_calculos_y_diagnosticos_antropometria(integer,date) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_guardar_alimento_rechazo | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_guardar_alimento_rechazo(integer,integer,character varying) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_guardar_alimento_rechazo (p_id_paciente integer, p_id_alimento integer, p_motivo_rechazo character varying)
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
    v_target_rechazo_id INTEGER;
BEGIN
    -- Validación inicial
    IF p_id_paciente IS NULL OR p_id_alimento IS NULL OR 
       p_motivo_rechazo IS NULL OR TRIM(p_motivo_rechazo) = '' THEN
        RAISE EXCEPTION 'ID Paciente, ID Alimento y Motivo de Rechazo son obligatorios.';
    END IF;

    -- Realizar UPSERT en la tabla Alimento_Rechazo
    INSERT INTO public.Alimento_Rechazo (
        Paciente_id_paciente,
        id_alimento,
        motivo_rechazo
    ) VALUES (
        p_id_paciente,
        p_id_alimento,
        p_motivo_rechazo
    )
    ON CONFLICT (Paciente_id_paciente, id_alimento) -- Usar la clave única definida
    DO UPDATE SET
        motivo_rechazo = EXCLUDED.motivo_rechazo -- Actualizar el motivo si ya existía
    RETURNING id_alimento_rechazado INTO v_target_rechazo_id; -- Obtener el ID afectado

    -- Devolver el ID del registro Alimento_Rechazo afectado
    RETURN v_target_rechazo_id;

EXCEPTION
    WHEN foreign_key_violation THEN
         -- Ocurrirá si p_id_paciente o p_id_alimento no existen en sus tablas referenciadas
         RAISE EXCEPTION 'Error de FK: Paciente con ID % o Alimento con ID % no encontrado.', p_id_paciente, p_id_alimento;
    WHEN unique_violation THEN
         
         RAISE EXCEPTION 'Error de Unicidad inesperado al guardar alimento rechazado.';
    WHEN check_violation THEN
         RAISE EXCEPTION 'Error de Validación: Uno de los valores viola una restricción CHECK.';
    WHEN OTHERS THEN
        RAISE EXCEPTION 'Error inesperado en fn_guardar_alimento_rechazo para Paciente ID % y Alimento ID %: %',
                        p_id_paciente, p_id_alimento, SQLERRM;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_guardar_alimento_rechazo(integer,integer,character varying) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_confirmar_notificacion_cancelacion | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_confirmar_notificacion_cancelacion(integer,integer,timestamp,character varying) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_confirmar_notificacion_cancelacion (p_id_paciente integer, p_id_nutricionista integer, p_fecha_hora timestamp, p_rol character varying)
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
  v_estado_actual VARCHAR(30);
  v_fecha DATE := p_fecha_hora::date;
  v_hora TIME := p_fecha_hora::time;
  v_existe_fecha BOOLEAN;
BEGIN
  -- Validar existencia del paciente
  IF NOT EXISTS (
    SELECT 1 FROM paciente WHERE id_paciente = p_id_paciente
  ) THEN
    RETURN 'El paciente especificado no existe.';
  END IF;

  -- Validar existencia del nutricionista
  IF NOT EXISTS (
    SELECT 1 FROM nutricionista WHERE id_nutricionista = p_id_nutricionista
  ) THEN
    RETURN 'El nutricionista especificado no existe.';
  END IF;

  -- Validar que exista una cita exacta
  SELECT estado INTO v_estado_actual
  FROM cita
  WHERE paciente_id_paciente = p_id_paciente
    AND nutricionista_id_nutricionista = p_id_nutricionista
    AND fecha_hora = p_fecha_hora;

  IF NOT FOUND THEN
    -- Verificamos si existe cita ese día pero no en esa hora
    SELECT EXISTS (
      SELECT 1 FROM cita
      WHERE paciente_id_paciente = p_id_paciente
        AND nutricionista_id_nutricionista = p_id_nutricionista
        AND DATE(fecha_hora) = v_fecha
    ) INTO v_existe_fecha;

    IF v_existe_fecha THEN
      RETURN 'No existe una cita que coincida exactamente con la hora especificada.';
    ELSE
      RETURN 'No existe cita con esa fecha para el paciente y nutricionista.';
    END IF;
  END IF;

  -- Validar si ya está cancelada
  IF v_estado_actual = 'Cancelada' THEN
    RETURN 'La notificación ya fue confirmada anteriormente.';
  END IF;

  -- Validar el rol y estado correspondiente
  IF p_rol = 'paciente' AND v_estado_actual = 'Cancelada por Nutricionista' THEN
    UPDATE cita
    SET estado = 'Cancelada'
    WHERE paciente_id_paciente = p_id_paciente
      AND nutricionista_id_nutricionista = p_id_nutricionista
      AND fecha_hora = p_fecha_hora;

    RETURN 'Notificación confirmada por el paciente. Estado actualizado a "Cancelada".';

  ELSIF p_rol = 'nutricionista' AND v_estado_actual = 'Cancelada por Paciente' THEN
    UPDATE cita
    SET estado = 'Cancelada'
    WHERE paciente_id_paciente = p_id_paciente
      AND nutricionista_id_nutricionista = p_id_nutricionista
      AND fecha_hora = p_fecha_hora;

    RETURN 'Notificación confirmada por el nutricionista. Estado actualizado a "Cancelada".';

  ELSIF p_rol NOT IN ('paciente', 'nutricionista') THEN
    RETURN 'Rol inválido. Debe ser "paciente" o "nutricionista".';

  ELSE
    RETURN 'El estado actual de la cita no requiere confirmación por este rol.';
  END IF;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_confirmar_notificacion_cancelacion(integer,integer,timestamp,character varying) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_actualizar_condicion_embarazo | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_actualizar_condicion_embarazo(integer,character,numeric) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_actualizar_condicion_embarazo (p_id_paciente integer, p_condicion_embarazo character, p_semana_gestacion numeric)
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
    v_sexo CHAR(1);
BEGIN
    -- Verificar existencia del paciente y obtener su sexo
    SELECT sexo INTO v_sexo
    FROM paciente
    WHERE id_paciente = p_id_paciente;

    IF NOT FOUND THEN
        RETURN json_build_object(
            'status', 'error',
            'mensaje', 'Paciente no encontrado con ID ' || p_id_paciente
        );
    END IF;

    -- ❌ No se puede ingresar semanas si la condición es NULL
    IF p_condicion_embarazo IS NULL AND p_semana_gestacion IS NOT NULL THEN
        RETURN json_build_object(
            'status', 'error',
            'mensaje', 'No se puede registrar semanas de gestación sin especificar la condición de embarazo.'
        );
    END IF;

    -- Validar condición de embarazo
    IF p_condicion_embarazo IS NOT NULL AND p_condicion_embarazo NOT IN ('S', 'N') THEN
        RETURN json_build_object(
            'status', 'error',
            'mensaje', 'Valor inválido para condición de embarazo. Debe ser "S" o "N".'
        );
    END IF;

    -- Validar si el paciente puede estar embarazado (solo F)
    IF p_condicion_embarazo = 'S' AND v_sexo <> 'F' THEN
        RETURN json_build_object(
            'status', 'error',
            'mensaje', 'El paciente no puede estar embarazado si no es de sexo femenino.'
        );
    END IF;

    -- Validación cuando condición = 'S'
    IF p_condicion_embarazo = 'S' THEN
        IF p_semana_gestacion IS NULL OR p_semana_gestacion <= 0 OR p_semana_gestacion > 42 THEN
            RETURN json_build_object(
                'status', 'error',
                'mensaje', 'Para pacientes embarazadas, las semanas de gestación deben estar entre 1 y 42.'
            );
        END IF;
    END IF;

    -- Validación cuando condición = 'N'
    IF p_condicion_embarazo = 'N' THEN
        IF p_semana_gestacion IS NOT NULL AND p_semana_gestacion <> 0 THEN
            RETURN json_build_object(
                'status', 'error',
                'mensaje', 'Para pacientes no embarazadas, la semana de gestación debe ser NULL o 0.'
            );
        END IF;
    END IF;

    -- Actualizar valores
    UPDATE paciente
    SET condicion_embarazo = p_condicion_embarazo,
        semana_gestacion = p_semana_gestacion
    WHERE id_paciente = p_id_paciente;

    RETURN json_build_object(
        'status', 'success',
        'mensaje', 'Condición de embarazo y semanas de gestación actualizadas correctamente.'
    );
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_actualizar_condicion_embarazo(integer,character,numeric) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_obtener_detalle_minuta | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_obtener_detalle_minuta(integer) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_obtener_detalle_minuta (p_id_paciente integer)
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
    v_target_minuta_id INTEGER;
    v_detalles_json JSON;
BEGIN
    -- Validación
    IF p_id_paciente IS NULL THEN
        RETURN json_build_object('error', 'ID Paciente es obligatorio.');
    END IF;

    -- 1. Obtener el ID de la ÚLTIMA minuta para el paciente
    BEGIN
        SELECT m.id_minuta INTO v_target_minuta_id
        FROM public.Minuta m
        WHERE m.Paciente_id_paciente = p_id_paciente
        ORDER BY m.fecha DESC, m.id_minuta DESC -- Obtener la más reciente
        LIMIT 1;

        IF NOT FOUND THEN
            RETURN json_build_object('mensaje', 'No se encontró minuta registrada para este paciente.');
        END IF;
    EXCEPTION
        WHEN OTHERS THEN
            RAISE WARNING 'Error al buscar última minuta para Paciente ID %: %', p_id_paciente, SQLERRM;
            RETURN json_build_object('error', 'Error al buscar la minuta asociada.');
    END;

    -- 2. Obtener los detalles de esa minuta específica y formatear como JSON
    SELECT COALESCE(
               json_agg(
                   json_build_object(
                       'id_detalle_minuta', dm.id_detalle_minuta, 
                       'numero_porciones_grupo', dm.numero_porciones_grupo,
                       'hora_tiempo_comida',TO_CHAR(dm.hora_tiempo_comida, 'HH12:MI AM'), 
                       'id_grupo_alimenticio', dm.id_grupo_alimenticio,
                       'grupo_alimenticio_desc', ga.descripcion, 
                       'id_tiempo_comida', dm.id_tiempo_comida,
                       'tiempo_comida_desc', tc.descripcion 
                   ) ORDER BY dm.id_tiempo_comida, dm.id_detalle_minuta 
               ),
               '[]'::json -- Devolver un array vacío si no se encuentran detalles para esa minuta
           )
    INTO v_detalles_json
    FROM public.Detalle_Minuta dm
    JOIN public.Grupo_Alimenticio ga ON dm.id_grupo_alimenticio = ga.id_grupo_alimenticio 
    JOIN public.Tiempo_Comida tc ON dm.id_tiempo_comida = tc.id_tiempo_comida      
    WHERE dm.id_minuta = v_target_minuta_id AND dm.Paciente_id_paciente = p_id_paciente;

    -- 3. Construir el objeto JSON final de resultados
    RETURN json_build_object(
        'id_paciente', p_id_paciente,
        'id_minuta', v_target_minuta_id, -- Informar qué minuta se usó
        'detalles_minuta', v_detalles_json -- El array de detalles
    );

END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_obtener_detalle_minuta(integer) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_obtener_fechas_minutas_paciente | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_obtener_fechas_minutas_paciente(integer) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_obtener_fechas_minutas_paciente (IN p_id_paciente integer)
	RETURNS TABLE (id_minuta integer, fecha_minuta text)
	LANGUAGE plpgsql
	VOLATILE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$
BEGIN
    -- Validación inicial
    IF p_id_paciente IS NULL THEN
        RAISE EXCEPTION 'ID Paciente es obligatorio.';
    END IF;

    -- Verificar si el paciente existe
    IF NOT EXISTS (SELECT 1 FROM Paciente WHERE id_paciente = p_id_paciente) THEN
        RAISE EXCEPTION 'Paciente con ID % no encontrado.', p_id_paciente;
    END IF;

    -- Retornar todas las minutas del paciente con el conteo total
    RETURN QUERY
    SELECT 
        m.id_minuta,
        TO_CHAR(m.fecha, 'YYYY-MM-DD') AS fecha_minuta
    FROM 
        Minuta m
    WHERE 
        m.Paciente_id_paciente = p_id_paciente
    ORDER BY 
        m.fecha DESC; -- Ordenar de más reciente a más antigua

EXCEPTION
    WHEN OTHERS THEN
        RAISE EXCEPTION 'Error al obtener fechas de minutas para paciente ID %: %', p_id_paciente, SQLERRM;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_obtener_fechas_minutas_paciente(integer) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_obtener_detalle_minuta_por_id | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_obtener_detalle_minuta_por_id(integer,integer) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_obtener_detalle_minuta_por_id (p_id_paciente integer, p_id_minuta integer)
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
    v_minuta_valida BOOLEAN;
    v_detalles_json JSON;
BEGIN
    -- Validación
    IF p_id_paciente IS NULL OR p_id_minuta IS NULL THEN
        RETURN json_build_object('error', 'ID Paciente e ID Minuta son obligatorios.');
    END IF;

    -- 1. Verificar que la minuta pertenece al paciente
    BEGIN
        SELECT EXISTS (
            SELECT 1 
            FROM public.Minuta m
            WHERE m.id_minuta = p_id_minuta 
              AND m.Paciente_id_paciente = p_id_paciente
        ) INTO v_minuta_valida;

        IF NOT v_minuta_valida THEN
            RETURN json_build_object(
                'error', 'La minuta especificada no existe o no pertenece al paciente.'
            );
        END IF;
    EXCEPTION
        WHEN OTHERS THEN
            RAISE WARNING 'Error al validar minuta ID % para Paciente ID %: %', 
                          p_id_minuta, p_id_paciente, SQLERRM;
            RETURN json_build_object('error', 'Error al validar la minuta asociada.');
    END;

    -- 2. Obtener los detalles de la minuta específica y formatear como JSON
    SELECT COALESCE(
               json_agg(
                   json_build_object(
                       'id_detalle_minuta', dm.id_detalle_minuta, 
                       'numero_porciones_grupo', dm.numero_porciones_grupo,
                       'hora_tiempo_comida', TO_CHAR(dm.hora_tiempo_comida, 'HH12:MI AM'), 
                       'id_grupo_alimenticio', dm.id_grupo_alimenticio,
                       'grupo_alimenticio_desc', ga.descripcion, 
                       'id_tiempo_comida', dm.id_tiempo_comida,
                       'tiempo_comida_desc', tc.descripcion,
                       'kcal', (dm.numero_porciones_grupo * ga.aporte_calorico),
                       'proteinas', (dm.numero_porciones_grupo * ga.aporte_proteina),
                       'carbohidratos', (dm.numero_porciones_grupo * ga.aporte_carbohidratos),
                       'lipidos', (dm.numero_porciones_grupo * ga.aporte_lipidos)
                   ) ORDER BY dm.id_tiempo_comida, dm.id_detalle_minuta 
               ),
               '[]'::json -- Devolver un array vacío si no se encuentran detalles
           )
    INTO v_detalles_json
    FROM public.Detalle_Minuta dm
    JOIN public.Grupo_Alimenticio ga ON dm.id_grupo_alimenticio = ga.id_grupo_alimenticio 
    JOIN public.Tiempo_Comida tc ON dm.id_tiempo_comida = tc.id_tiempo_comida      
    WHERE dm.id_minuta = p_id_minuta 
      AND dm.Paciente_id_paciente = p_id_paciente;

    -- 3. Construir el objeto JSON final de resultados
    RETURN json_build_object(
        'id_paciente', p_id_paciente,
        'id_minuta', p_id_minuta,
        'detalles_minuta', v_detalles_json,
        'total_detalles', json_array_length(v_detalles_json)
    );
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_obtener_detalle_minuta_por_id(integer,integer) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_cancelar_cita_nutricionista | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_cancelar_cita_nutricionista(integer,integer,timestamp) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_cancelar_cita_nutricionista (p_id_paciente integer, p_id_nutricionista integer, p_fecha_hora timestamp)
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
  v_estado_actual VARCHAR(30);
  v_fecha DATE := p_fecha_hora::date;
  v_hora TIME := p_fecha_hora::time;
  v_cita_encontrada BOOLEAN;
BEGIN
  -- Verificar existencia del paciente
  IF NOT EXISTS (
    SELECT 1 FROM paciente WHERE id_paciente = p_id_paciente
  ) THEN
    RETURN 'El paciente especificado no existe.';
  END IF;

  -- Verificar existencia del nutricionista
  IF NOT EXISTS (
    SELECT 1 FROM nutricionista WHERE id_nutricionista = p_id_nutricionista
  ) THEN
    RETURN 'El nutricionista especificado no existe.';
  END IF;

  -- Verificar existencia de la cita exacta
  SELECT estado INTO v_estado_actual
  FROM cita
  WHERE paciente_id_paciente = p_id_paciente
    AND nutricionista_id_nutricionista = p_id_nutricionista
    AND fecha_hora = p_fecha_hora;

  IF NOT FOUND THEN
    -- Buscar si hay alguna cita que coincida por fecha solamente
    SELECT EXISTS (
      SELECT 1 FROM cita
      WHERE paciente_id_paciente = p_id_paciente
        AND nutricionista_id_nutricionista = p_id_nutricionista
        AND DATE(fecha_hora) = v_fecha
    ) INTO v_cita_encontrada;

    IF v_cita_encontrada THEN
      RETURN 'No existe una cita que coincida exactamente con la hora especificada.';
    END IF;

    RETURN 'No existe cita con esa fecha para el paciente y nutricionista.';
  END IF;

  -- Solo se puede cancelar si está en estado "Reservada"
  IF v_estado_actual <> 'Reservada' THEN
    RETURN 'Solo se pueden cancelar citas que estén en estado "Reservada".';
  END IF;

  -- Cancelar la cita
  UPDATE cita
  SET estado = 'Cancelada por Nutricionista'
  WHERE paciente_id_paciente = p_id_paciente
    AND nutricionista_id_nutricionista = p_id_nutricionista
    AND fecha_hora = p_fecha_hora;

  -- Liberar la disponibilidad asociada
  UPDATE disponibilidad
  SET estado = 'Disponible'
  WHERE nutricionista_id_nutricionista = p_id_nutricionista
    AND fecha = v_fecha
    AND hora = v_hora;

  RETURN 'Cita cancelada correctamente por el nutricionista.';
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_cancelar_cita_nutricionista(integer,integer,timestamp) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_guardar_detalle_dieta | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_guardar_detalle_dieta(integer,time,integer,numeric,integer,text) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_guardar_detalle_dieta (p_id_paciente integer, p_hora_tiempo_comida time, p_id_tiempo_comida integer, p_numero_porciones_dieta numeric, p_id_alimento integer, p_notas text DEFAULT NULL::text)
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
    v_dieta_id INTEGER;         -- ID de Dieta_Diaria (nueva o existente para HOY)
    v_detalle_dieta_id INTEGER; -- ID de Detalle_Dieta (nuevo o existente)
    v_fecha_actual DATE := (clock_timestamp() AT TIME ZONE 'America/Santiago')::date;
	
BEGIN
    -- Validación inicial
    IF p_id_paciente IS NULL OR p_hora_tiempo_comida IS NULL OR p_id_tiempo_comida IS NULL OR
       p_numero_porciones_dieta IS NULL OR p_id_alimento IS NULL OR p_numero_porciones_dieta <= 0
    THEN
        RAISE EXCEPTION 'Parámetros de entrada inválidos o incompletos para el detalle de dieta.';
    END IF;

    -- 1. Asegurar que exista un registro en Dieta_Diaria para el paciente Y LA FECHA ACTUAL, y obtener su ID.
    --    Si no existe para hoy, se inserta. Si existe, no hace nada aquí, solo queremos el ID.
    INSERT INTO public.Dieta_Diaria (
        Paciente_id_paciente,
        fecha 
        -- Los campos nutricionales y notas se llenarán/actualizarán después por fn_guardar_dieta_diaria
    ) VALUES (
        p_id_paciente,
        v_fecha_actual
    )
    ON CONFLICT (Paciente_id_paciente, fecha) 
    DO NOTHING -- Si ya existe para hoy, no hacemos nada con este INSERT
    RETURNING id_dieta_previa INTO v_dieta_id;

    -- Si el RETURNING no devolvió un ID (porque se ejecutó DO NOTHING), necesitamos obtenerlo
    -- Esto significa que la Dieta_Diaria para el paciente y la fecha actual ya existía.
    IF v_dieta_id IS NULL THEN
        SELECT dd.id_dieta_previa
        INTO v_dieta_id
        FROM public.Dieta_Diaria dd
        WHERE dd.Paciente_id_paciente = p_id_paciente
          AND dd.fecha = v_fecha_actual; 

        -- Si AÚN no se encuentra (muy improbable después de un DO NOTHING en un conflicto existente), hay un problema.
        IF NOT FOUND THEN
            RAISE EXCEPTION 'No se pudo encontrar o crear el registro Dieta_Diaria para Paciente ID % y Fecha %.', p_id_paciente, v_fecha_actual;
        END IF;
    END IF;

    -- 2. Realizar UPSERT en Detalle_Dieta
    INSERT INTO public.Detalle_Dieta (
        numero_porciones_dieta, hora_tiempo_comida, id_tiempo_comida,
        Dieta_Diaria_id_dieta_previa, Alimento_id_alimento
    ) VALUES (
        p_numero_porciones_dieta, p_hora_tiempo_comida, p_id_tiempo_comida,
        v_dieta_id, -- Este es el ID de la Dieta_Diaria para la fecha actual
        p_id_alimento
    )
    ON CONFLICT (Dieta_Diaria_id_dieta_previa, id_tiempo_comida, Alimento_id_alimento) 
    DO UPDATE SET
        numero_porciones_dieta = EXCLUDED.numero_porciones_dieta,
        hora_tiempo_comida     = EXCLUDED.hora_tiempo_comida
    RETURNING id_detalle_dieta INTO v_detalle_dieta_id;

    -- 3. Llamar a la función para recalcular y guardar los totales de la Dieta_Diaria
    --    (que ahora opera sobre la dieta del paciente para la fecha actual) y la adecuación.
    BEGIN
        PERFORM public.fn_guardar_dieta_diaria(p_id_paciente, p_notas, v_fecha_actual);
        RAISE NOTICE 'Totales de dieta y adecuación recalculados para Paciente ID % y Fecha %.', p_id_paciente, v_fecha_actual;
    EXCEPTION
        WHEN OTHERS THEN
            RAISE WARNING 'Error al recalcular totales de dieta/adecuación para Paciente ID % y Fecha %: %', p_id_paciente, v_fecha_actual, SQLERRM;
            
    END;

    -- 4. Devolver IDs y mensaje en formato JSON
    RETURN json_build_object(
                'status', 'success',
                'mensaje', 'Detalle de dieta guardado/actualizado. Totales de dieta y adecuación recalculados para la fecha actual.',
                'id_dieta_previa', v_dieta_id,       -- ID de la Dieta_Diaria de hoy
                'id_detalle_dieta', v_detalle_dieta_id -- ID del detalle guardado/actualizado
           );

EXCEPTION
    WHEN foreign_key_violation THEN
         RAISE EXCEPTION 'Error de FK al guardar detalle dieta (Paciente, Alimento, Tiempo Comida o Dieta_Diaria para hoy no encontrado). Detalle: %', SQLERRM;
    WHEN unique_violation THEN
         -- Esto capturaría una unique_violation en Detalle_Dieta si ON CONFLICT no la manejó por alguna razón,
         -- o alguna otra unique constraint inesperada.
         RAISE EXCEPTION 'Error de Unicidad inesperado al guardar detalle dieta. Detalle: %', SQLERRM;
    WHEN OTHERS THEN
        RAISE EXCEPTION 'Error inesperado en fn_guardar_detalle_dieta: %', SQLERRM;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_guardar_detalle_dieta(integer,time,integer,numeric,integer,text) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_completar_cita | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_completar_cita(integer,integer,timestamp) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_completar_cita (p_id_paciente integer, p_id_nutricionista integer, p_fecha_hora timestamp)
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
  v_estado_actual VARCHAR(30);
  v_fecha DATE := p_fecha_hora::date;
  v_hora TIME := p_fecha_hora::time;
  v_cita_encontrada BOOLEAN;
BEGIN
  -- Validar existencia de paciente
  IF NOT EXISTS (
    SELECT 1 FROM paciente WHERE id_paciente = p_id_paciente
  ) THEN
    RETURN 'El paciente especificado no existe.';
  END IF;

  -- Validar existencia de nutricionista
  IF NOT EXISTS (
    SELECT 1 FROM nutricionista WHERE id_nutricionista = p_id_nutricionista
  ) THEN
    RETURN 'El nutricionista especificado no existe.';
  END IF;

  -- Verificar existencia de la cita exacta
  SELECT estado INTO v_estado_actual
  FROM cita
  WHERE paciente_id_paciente = p_id_paciente
    AND nutricionista_id_nutricionista = p_id_nutricionista
    AND fecha_hora = p_fecha_hora;

  IF NOT FOUND THEN
    -- ¿Existe cita ese día pero con hora distinta?
    SELECT EXISTS (
      SELECT 1 FROM cita
      WHERE paciente_id_paciente = p_id_paciente
        AND nutricionista_id_nutricionista = p_id_nutricionista
        AND DATE(fecha_hora) = v_fecha
    ) INTO v_cita_encontrada;

    IF v_cita_encontrada THEN
      RETURN 'No existe una cita que coincida exactamente con la hora especificada.';
    END IF;

    RETURN 'No existe cita con esa fecha para el paciente y nutricionista.';
  END IF;

  -- Solo se puede completar si está en estado "Reservada"
  IF v_estado_actual <> 'Reservada' THEN
    RETURN 'Solo se pueden marcar como completadas las citas en estado "Reservada".';
  END IF;

  -- Marcar como completada
  UPDATE cita
  SET estado = 'Completada'
  WHERE paciente_id_paciente = p_id_paciente
    AND nutricionista_id_nutricionista = p_id_nutricionista
    AND fecha_hora = p_fecha_hora;

  RETURN 'Cita marcada como completada correctamente.';
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_completar_cita(integer,integer,timestamp) OWNER TO postgres;
-- ddl-end --

-- object: public.obtener_alimento | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.obtener_alimento() CASCADE;
CREATE OR REPLACE FUNCTION public.obtener_alimento ()
	RETURNS TABLE (id_alimento integer, nombre_alimento character varying, medida character varying, masa numeric, numero_medida numeric, kcal numeric, proteinas_gr numeric, carbohidratos_gr numeric, lipidos_gr numeric, n3_gr numeric, vit_a_mcg numeric, vit_b12_mcg numeric, calcio_mg numeric, hierro_mg numeric, selenio_mcg numeric, zinc_mg numeric, potasio_mg numeric, sodio_mg numeric, nombre_grupo_alimenticio character varying, origen text)
	LANGUAGE plpgsql
	VOLATILE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$
BEGIN
    RETURN QUERY
    SELECT 
        a.id_alimento,
        a.nombre_alimento,
        a.medida,
        a.masa,
        a.numero_medida,
        a.kcal,
        a.proteinas_gr,
        a.carbohidratos_gr,
        a.lipidos_gr,
        a.n3_gr,
        a.vit_a_mcg,
        a.vit_b12_mcg,
        a.calcio_mg,
        a.hierro_mg,
        a.selenio_mcg,
        a.zinc_mg,
        a.potasio_mg,
        a.sodio_mg,
        ga.descripcion,
        a.origen
    FROM alimento a JOIN grupo_alimenticio ga ON (a.id_grupo_alimenticio = ga.id_grupo_alimenticio);
EXCEPTION
    WHEN OTHERS THEN
        RAISE EXCEPTION 'Error al obtener datos de la tabla alimento: %', SQLERRM;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.obtener_alimento() OWNER TO postgres;
-- ddl-end --

-- object: public.fn_confirmar_solicitud_cita | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_confirmar_solicitud_cita(integer,integer,timestamp) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_confirmar_solicitud_cita (p_id_paciente integer, p_id_nutricionista integer, p_fecha_hora timestamp)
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
  v_estado_actual VARCHAR(30);
  v_fecha DATE := p_fecha_hora::date;
  v_hora TIME := p_fecha_hora::time;
  v_existe_fecha BOOLEAN;
BEGIN
  -- Validar existencia del paciente
  IF NOT EXISTS (
    SELECT 1 FROM paciente WHERE id_paciente = p_id_paciente
  ) THEN
    RETURN 'El paciente especificado no existe.';
  END IF;

  -- Validar existencia del nutricionista
  IF NOT EXISTS (
    SELECT 1 FROM nutricionista WHERE id_nutricionista = p_id_nutricionista
  ) THEN
    RETURN 'El nutricionista especificado no existe.';
  END IF;

  -- Verificar si existe una cita exactamente en esa fecha y hora
  SELECT estado INTO v_estado_actual
  FROM cita
  WHERE paciente_id_paciente = p_id_paciente
    AND nutricionista_id_nutricionista = p_id_nutricionista
    AND fecha_hora = p_fecha_hora;

  IF NOT FOUND THEN
    SELECT EXISTS (
      SELECT 1
      FROM cita
      WHERE paciente_id_paciente = p_id_paciente
        AND nutricionista_id_nutricionista = p_id_nutricionista
        AND DATE(fecha_hora) = v_fecha
    ) INTO v_existe_fecha;

    IF v_existe_fecha THEN
      RETURN 'No existe una cita que coincida exactamente con la hora especificada.';
    ELSE
      RETURN 'No existe cita con esa fecha para el paciente y nutricionista.';
    END IF;
  END IF;

  -- Validar estado actual
  IF v_estado_actual <> 'Solicitada' THEN
    RETURN 'La cita no se encuentra en estado "Solicitada".';
  END IF;

  -- Confirmar cita
  UPDATE cita
  SET estado = 'Reservada'
  WHERE paciente_id_paciente = p_id_paciente
    AND nutricionista_id_nutricionista = p_id_nutricionista
    AND fecha_hora = p_fecha_hora;

  RETURN 'Cita confirmada exitosamente. Estado actualizado a "Reservada".';
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_confirmar_solicitud_cita(integer,integer,timestamp) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_obtener_alimento_nutri | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_obtener_alimento_nutri(integer) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_obtener_alimento_nutri (IN p_id_nutricionista integer)
	RETURNS TABLE (id_alimento integer, nombre_alimento character varying, medida character varying, masa numeric, numero_medida numeric, kcal numeric, proteinas_gr numeric, carbohidratos_gr numeric, lipidos_gr numeric, n3_gr numeric, vit_a_mcg numeric, vit_b12_mcg numeric, calcio_mg numeric, hierro_mg numeric, selenio_mcg numeric, zinc_mg numeric, potasio_mg numeric, sodio_mg numeric, id_grupo_alimenticio integer, origen text)
	LANGUAGE plpgsql
	VOLATILE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$
BEGIN
    RETURN QUERY
    SELECT
        a.id_alimento,           
        a.nombre_alimento,      
        a.medida,               
        a.masa,                 
        a.numero_medida,        
        a.kcal,                 
        a.proteinas_gr,         
        a.carbohidratos_gr,     
        a.lipidos_gr,           
        a.n3_gr,                
        a.vit_a_mcg,            
        a.vit_b12_mcg,          
        a.calcio_mg,            
        a.hierro_mg,            
        a.selenio_mcg,          
        a.zinc_mg,              
        a.potasio_mg,           
        a.sodio_mg,             
        a.id_grupo_alimenticio, 
        a.origen                
    FROM
        public.alimento AS a  
    WHERE
        a.id_nutricionista = p_id_nutricionista OR a.id_nutricionista IS NULL;
EXCEPTION
    WHEN OTHERS THEN
        RAISE NOTICE 'Error en fn_obtener_alimento_nutri. SQLSTATE: %, SQLERRM: %', SQLSTATE, SQLERRM;
        RAISE EXCEPTION 'Error al obtener datos de la tabla alimento para el nutricionista ID %: %', p_id_nutricionista, SQLERRM;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_obtener_alimento_nutri(integer) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_guardar_alimento | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_guardar_alimento(character varying,character varying,numeric,numeric,numeric,numeric,numeric,numeric,integer,integer,numeric,numeric,numeric,numeric,numeric,numeric,numeric,numeric,numeric,text) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_guardar_alimento (p_nombre_alimento character varying, p_medida character varying, p_masa numeric, p_numero_medida numeric, p_kcal numeric, p_proteinas_gr numeric, p_carbohidratos_gr numeric, p_lipidos_gr numeric, p_id_grupo_alimenticio integer, p_id_nutricionista integer DEFAULT NULL::integer, p_n3_gr numeric DEFAULT NULL::numeric, p_vit_a_mcg numeric DEFAULT NULL::numeric, p_vit_b12_mcg numeric DEFAULT NULL::numeric, p_calcio_mg numeric DEFAULT NULL::numeric, p_hierro_mg numeric DEFAULT NULL::numeric, p_selenio_mcg numeric DEFAULT NULL::numeric, p_zinc_mg numeric DEFAULT NULL::numeric, p_potasio_mg numeric DEFAULT NULL::numeric, p_sodio_mg numeric DEFAULT NULL::numeric, p_origen text DEFAULT NULL::text)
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
    v_alimento_id INTEGER;
    v_normalized_nombre_alimento VARCHAR(60);
    v_mensaje TEXT;
    v_accion TEXT;
BEGIN
    -- Validación de parámetros obligatorios
    IF p_nombre_alimento IS NULL OR TRIM(p_nombre_alimento) = '' OR
       p_medida IS NULL OR TRIM(p_medida) = '' OR
       p_masa IS NULL OR p_masa <= 0 OR
       p_numero_medida IS NULL OR p_numero_medida < 0 OR
       p_kcal IS NULL OR p_kcal < 0 OR
       p_proteinas_gr IS NULL OR p_proteinas_gr < 0 OR
       p_carbohidratos_gr IS NULL OR p_carbohidratos_gr < 0 OR
       p_lipidos_gr IS NULL OR p_lipidos_gr < 0 OR
       p_id_grupo_alimenticio IS NULL OR
       (p_n3_gr IS NOT NULL AND p_n3_gr < 0) OR
       (p_vit_a_mcg IS NOT NULL AND p_vit_a_mcg < 0) OR
       (p_vit_b12_mcg IS NOT NULL AND p_vit_b12_mcg < 0) OR
       (p_calcio_mg IS NOT NULL AND p_calcio_mg < 0) OR
       (p_hierro_mg IS NOT NULL AND p_hierro_mg < 0) OR
       (p_selenio_mcg IS NOT NULL AND p_selenio_mcg < 0) OR
       (p_zinc_mg IS NOT NULL AND p_zinc_mg < 0) OR
       (p_potasio_mg IS NOT NULL AND p_potasio_mg < 0) OR
       (p_sodio_mg IS NOT NULL AND p_sodio_mg < 0)
    THEN
        RAISE EXCEPTION 'Parámetros obligatorios faltantes o inválidos. Asegúrese de que nombre, medida, masa, numero_medida, kcal, proteinas, carbohidratos, lipidos, e id_grupo_alimenticio sean proporcionados y válidos. Los nutrientes opcionales no deben ser negativos si se especifican.';
    END IF;

    -- Normalizar el nombre para la comprobación de unicidad si es necesario,

    INSERT INTO public.Alimento (
        nombre_alimento, medida, masa, numero_medida,
        kcal, proteinas_gr, carbohidratos_gr, lipidos_gr,
        n3_gr, vit_a_mcg, vit_b12_mcg, calcio_mg, hierro_mg,
        selenio_mcg, zinc_mg, potasio_mg, sodio_mg,
        id_grupo_alimenticio, origen, id_nutricionista 
    ) VALUES (
        TRIM(p_nombre_alimento), TRIM(p_medida), p_masa, p_numero_medida,
        p_kcal, p_proteinas_gr, p_carbohidratos_gr, p_lipidos_gr,
        p_n3_gr, p_vit_a_mcg, p_vit_b12_mcg, p_calcio_mg, p_hierro_mg,
        p_selenio_mcg, p_zinc_mg, p_potasio_mg, p_sodio_mg,
        p_id_grupo_alimenticio, p_origen, p_id_nutricionista 
    )
  
    ON CONFLICT (
	    LOWER(TRIM(nombre_alimento)),
	    id_grupo_alimenticio,
	    COALESCE(id_nutricionista, 0)
	    )
    DO UPDATE SET
        medida               = EXCLUDED.medida,
        masa                 = EXCLUDED.masa,
        numero_medida        = EXCLUDED.numero_medida,
        kcal                 = EXCLUDED.kcal,
        proteinas_gr         = EXCLUDED.proteinas_gr,
        carbohidratos_gr     = EXCLUDED.carbohidratos_gr,
        lipidos_gr           = EXCLUDED.lipidos_gr,
        n3_gr                = EXCLUDED.n3_gr,
        vit_a_mcg            = EXCLUDED.vit_a_mcg,
        vit_b12_mcg          = EXCLUDED.vit_b12_mcg,
        calcio_mg            = EXCLUDED.calcio_mg,
        hierro_mg            = EXCLUDED.hierro_mg,
        selenio_mcg          = EXCLUDED.selenio_mcg,
        zinc_mg              = EXCLUDED.zinc_mg,
        potasio_mg           = EXCLUDED.potasio_mg,
        sodio_mg             = EXCLUDED.sodio_mg,
        origen               = EXCLUDED.origen
    RETURNING id_alimento INTO v_alimento_id;

    v_accion := 'guardado/actualizado'; 
    v_mensaje := 'Alimento "' || TRIM(p_nombre_alimento) || '" ' || v_accion || ' exitosamente.';

    RETURN json_build_object(
        'status', 'success',
        'mensaje', v_mensaje,
        'id_alimento', v_alimento_id,
        'accion', v_accion 
    );

EXCEPTION
    WHEN foreign_key_violation THEN
        -- Determinar qué FK falló puede ser más complejo. Asumimos grupo_alimenticio o nutricionista.
        IF SQLERRM LIKE '%alimento_grupo_alimenticio_fk%' THEN 
            RAISE EXCEPTION 'Error de FK: El grupo de alimento con ID % no existe.', p_id_grupo_alimenticio USING ERRCODE = '23503';
        END IF;
    WHEN unique_violation THEN
        RAISE EXCEPTION 'Error de Unicidad: Ya existe un alimento con el mismo nombre, grupo y nutricionista. Detalle: %', SQLERRM USING ERRCODE = '23505';
    WHEN not_null_violation THEN
        RAISE EXCEPTION 'Error: Un campo obligatorio es NULL. Detalle: %', SQLERRM USING ERRCODE = '22004';
    WHEN OTHERS THEN
        RAISE EXCEPTION 'Error inesperado en fn_guardar_alimento: % - %', SQLSTATE, SQLERRM;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_guardar_alimento(character varying,character varying,numeric,numeric,numeric,numeric,numeric,numeric,integer,integer,numeric,numeric,numeric,numeric,numeric,numeric,numeric,numeric,numeric,text) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_calcular_kcal | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_calcular_kcal(integer,date) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_calcular_kcal (p_id_paciente integer, p_fecha date)
	RETURNS numeric
	LANGUAGE plpgsql
	VOLATILE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$
DECLARE
    -- Variables de factores
    v_valor_naf NUMERIC;
    v_valor_factor NUMERIC;

    -- Variables de paciente
    v_sexo CHAR(1);
    v_fecha_nacimiento DATE;
    v_edad_anos INTEGER;
    v_id_actividad_fisica INTEGER;
    v_id_factor_patologico INTEGER;
    v_semana_gestacion NUMERIC(3,1);
    v_condicion_embarazo CHAR(1);

    -- Variables de antropometria (última medición)
    v_peso_kg NUMERIC;
    v_talla_cm NUMERIC;

    -- Variables de cálculo
    v_req_base NUMERIC;
    v_trimestre INTEGER;
    v_kcal_extra_embarazo NUMERIC := 0;
    v_requerimiento_calorico NUMERIC;
    v_cond_embarazo_upper CHAR(1); -- Para almacenar valor en mayúscula

BEGIN
    -- Validación inicial 
    IF p_id_paciente IS NULL THEN
        RETURN NULL;
    END IF;

    -- 1. Obtener datos de paciente 
    BEGIN
        SELECT p.sexo, p.fecha_nacimiento, p.id_actividad_fisica, p.id_factor_patologico, p.semana_gestacion, p.condicion_embarazo
        INTO v_sexo, v_fecha_nacimiento, v_id_actividad_fisica, v_id_factor_patologico, v_semana_gestacion, v_condicion_embarazo
        FROM public.paciente p WHERE p.id_paciente = p_id_paciente;
        IF NOT FOUND THEN RETURN NULL; END IF;
        IF v_sexo IS NULL OR v_fecha_nacimiento IS NULL OR v_id_actividad_fisica IS NULL OR v_id_factor_patologico IS NULL THEN RETURN NULL; END IF;
        IF UPPER(v_sexo) NOT IN ('M', 'F') THEN RETURN NULL; END IF;
    EXCEPTION
        WHEN OTHERS THEN RAISE EXCEPTION 'Error al obtener datos del paciente ID %: %', p_id_paciente, SQLERRM;
    END;
   
   -- Validar y normalizar condición embarazo
    IF v_condicion_embarazo IS NULL THEN
        v_cond_embarazo_upper := 'N'; -- Asumir 'N' si es NULL
    ELSE
        v_cond_embarazo_upper := UPPER(v_condicion_embarazo);
        IF v_cond_embarazo_upper NOT IN ('S', 'N') THEN
            RAISE EXCEPTION 'Valor inválido para v_condicion_embarazo: %', v_condicion_embarazo;
        END IF;
        -- Validar semanas si está embarazada
        IF v_cond_embarazo_upper = 'S' AND v_semana_gestacion IS NULL THEN
             RAISE EXCEPTION 'Se requiere v_semana_gestacion si v_condicion_embarazo es S.';
        END IF;
         IF v_cond_embarazo_upper = 'N' AND v_semana_gestacion IS NOT NULL THEN
             RAISE EXCEPTION 'No debe proporcionar v_semana_gestacion si v_condicion_embarazo es N.';
        END IF;
    END IF;

    -- 2. Calcular Edad en años (usando la fecha ingresada)
    v_edad_anos := EXTRACT(YEAR FROM AGE(p_fecha, v_fecha_nacimiento));
    IF v_edad_anos < 0 THEN RETURN NULL; END IF;

    -- 3. Obtener Peso y Talla de Antropometria
    BEGIN
        SELECT a.peso_kg, a.talla_cm
        INTO v_peso_kg, v_talla_cm
        FROM public.antropometria a 
        WHERE a.paciente_id_paciente = p_id_paciente
        AND a.fecha = p_fecha;
        IF NOT FOUND THEN RETURN NULL; END IF;
        IF v_peso_kg IS NULL OR v_talla_cm IS NULL OR v_peso_kg <= 0 OR v_talla_cm <= 0 THEN RETURN NULL; END IF;
    EXCEPTION
         WHEN OTHERS THEN RAISE EXCEPTION 'Error al obtener datos de antropometría para paciente ID %: %', p_id_paciente, SQLERRM;
    END;

    -- 4. Obtener VALOR de Actividad Física (NAF)
    BEGIN
        SELECT naf.valor_naf INTO v_valor_naf
        FROM public.nivel_actividad_fisica naf 
        WHERE naf.id_actividad_fisica = v_id_actividad_fisica;
        IF NOT FOUND THEN RETURN NULL; END IF;
         v_valor_naf := COALESCE(v_valor_naf, 0.0); 
    EXCEPTION
        WHEN OTHERS THEN RAISE EXCEPTION 'Error al obtener valor NAF para ID %: %', v_id_actividad_fisica, SQLERRM;
    END;

    -- 5. Obtener VALOR de Factor Patológico
    BEGIN
        SELECT fp.valor_factor INTO v_valor_factor
        FROM public.factor_patologico fp WHERE fp.id_factor_patologico = v_id_factor_patologico;
        IF NOT FOUND THEN RETURN NULL; END IF;
         v_valor_factor := COALESCE(v_valor_factor, 0.0);
    EXCEPTION
         WHEN OTHERS THEN RAISE EXCEPTION 'Error al obtener valor Factor Patológico para ID %: %', v_id_factor_patologico, SQLERRM;
    END;

    -- 6. Calcular Requerimiento Base
    IF UPPER(v_sexo) = 'M' THEN
        v_req_base := (10 * v_peso_kg) + (6.25 * v_talla_cm) - (5 * v_edad_anos) + 5;
    ELSIF UPPER(v_sexo) = 'F' THEN
        v_req_base := (10 * v_peso_kg) + (6.25 * v_talla_cm) - (5 * v_edad_anos) - 161;
    ELSE
         RETURN NULL;
    END IF;

    -- 7. Calcular Kcal Final (Base * Suma de Factores)
    v_requerimiento_calorico := v_req_base * (v_valor_naf + v_valor_factor);

    -- 8. Calcular Trimestre y Añadir Kcal Extra por Embarazo (usando parámetros de entrada)
    IF v_cond_embarazo_upper = 'S' THEN 
        IF v_semana_gestacion >= 1 AND v_semana_gestacion <= 12 THEN v_kcal_extra_embarazo := 0;
        ELSIF v_semana_gestacion >= 13 AND v_semana_gestacion <= 28 THEN v_kcal_extra_embarazo := 340;
        ELSIF v_semana_gestacion >= 29 AND v_semana_gestacion <= 40 THEN v_kcal_extra_embarazo := 452;
        ELSE v_kcal_extra_embarazo := 0; -- Semanas fuera de rango típico
        END IF;
        v_requerimiento_calorico := v_requerimiento_calorico + v_kcal_extra_embarazo;
    END IF;

    -- 9. Redondear y Devolver
    v_requerimiento_calorico := ROUND(v_requerimiento_calorico, 0);
    RETURN v_requerimiento_calorico;

EXCEPTION
    WHEN OTHERS THEN
        RAISE EXCEPTION 'Error inesperado en calcular_kcal para Paciente ID %: %',
                        p_id_paciente, SQLERRM;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_calcular_kcal(integer,date) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_obtener_fechas_dieta_paciente | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_obtener_fechas_dieta_paciente(integer) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_obtener_fechas_dieta_paciente (IN p_id_paciente integer)
	RETURNS TABLE (id_dieta integer, fecha_dieta text)
	LANGUAGE plpgsql
	VOLATILE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$
BEGIN
    -- Validación inicial
    IF p_id_paciente IS NULL THEN
        RAISE EXCEPTION 'ID Paciente es obligatorio.';
    END IF;

    -- Verificar si el paciente existe
    IF NOT EXISTS (SELECT 1 FROM Paciente WHERE id_paciente = p_id_paciente) THEN
        RAISE EXCEPTION 'Paciente con ID % no encontrado.', p_id_paciente;
    END IF;

    -- Retornar todos los registros de dieta del paciente con el conteo total
    RETURN QUERY
    SELECT 
        d.id_dieta_previa,
        TO_CHAR(d.fecha, 'YYYY-MM-DD') AS fecha_dieta
    FROM 
        dieta_diaria d
    WHERE 
        d.paciente_id_paciente = p_id_paciente
    ORDER BY 
        d.fecha DESC; -- Ordenar de más reciente a más antigua

EXCEPTION
    WHEN OTHERS THEN
        RAISE EXCEPTION 'Error al obtener fechas de minutas para paciente ID %: %', p_id_paciente, SQLERRM;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_obtener_fechas_dieta_paciente(integer) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_eliminar_paciente | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_eliminar_paciente(character varying,character varying) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_eliminar_paciente (p_correo character varying, p_contrasena character varying)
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
    v_id_paciente INTEGER;
BEGIN
    -- Verificar correo y contraseña al mismo tiempo y obtener el ID del paciente
    SELECT id_paciente INTO v_id_paciente
    FROM paciente
    WHERE correo = p_correo AND contrasena = p_contrasena;

    IF NOT FOUND THEN
        -- Verificar si el correo existe para mensaje más preciso
        IF EXISTS (SELECT 1 FROM paciente WHERE correo = p_correo) THEN
            RAISE EXCEPTION 'Contraseña incorrecta.';
        ELSE
            RAISE EXCEPTION 'Correo no registrado.';
        END IF;
    END IF;

    -- Eliminar las citas asociadas al paciente
    DELETE FROM cita
    WHERE paciente_id_paciente = v_id_paciente;

    -- Cuando se implementen otras relaciones (minutas, registros, etc.) agregar aquí

    -- Eliminar al paciente
    DELETE FROM paciente
    WHERE id_paciente = v_id_paciente;

    RETURN 'Paciente eliminado correctamente.';
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_eliminar_paciente(character varying,character varying) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_agregar_centro_atencion | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_agregar_centro_atencion(character varying,character varying,integer) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_agregar_centro_atencion (p_nombre_centro character varying, p_direccion character varying, p_id_nutricionista integer)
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
    v_id_centro INTEGER;
BEGIN
    -- Verificar existencia del nutricionista
    IF NOT EXISTS (
        SELECT 1 FROM nutricionista WHERE id_nutricionista = p_id_nutricionista
    ) THEN
        RAISE EXCEPTION 'Error: El nutricionista con ID % no existe.', p_id_nutricionista;
    END IF;

    -- Verificar que nombre_centro no esté vacío y no exceda los 100 caracteres
    IF p_nombre_centro IS NULL OR LENGTH(TRIM(p_nombre_centro)) = 0 THEN
        RAISE EXCEPTION 'Error: El nombre del centro no puede estar vacío.';
    ELSIF LENGTH(p_nombre_centro) > 100 THEN
        RAISE EXCEPTION 'Error: El nombre del centro excede los 100 caracteres permitidos.';
    END IF;

    -- Verificar que direccion no esté vacía y no exceda los 200 caracteres
    IF p_direccion IS NULL OR LENGTH(TRIM(p_direccion)) = 0 THEN
        RAISE EXCEPTION 'Error: La dirección no puede estar vacía.';
    ELSIF LENGTH(p_direccion) > 200 THEN
        RAISE EXCEPTION 'Error: La dirección excede los 200 caracteres permitidos.';
    END IF;

    -- Insertar el centro
    INSERT INTO centro_atencion (nombre_centro, direccion, id_nutricionista)
    VALUES (p_nombre_centro, p_direccion, p_id_nutricionista)
    RETURNING id_centro INTO v_id_centro;

    RETURN v_id_centro;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_agregar_centro_atencion(character varying,character varying,integer) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_eliminar_centro_atencion | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_eliminar_centro_atencion(integer) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_eliminar_centro_atencion (p_id_centro integer)
	RETURNS text
	LANGUAGE plpgsql
	VOLATILE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$
BEGIN
    -- Verificar que el centro exista
    IF NOT EXISTS (
        SELECT 1 FROM centro_atencion WHERE id_centro = p_id_centro
    ) THEN
        RAISE EXCEPTION 'El centro de atención con ID % no existe.', p_id_centro;
    END IF;

    -- 1. Actualizar citas reservadas asociadas al centro
    UPDATE cita
    SET estado = 'Cancelada por Nutricionista'
    WHERE id_centro = p_id_centro
      AND estado = 'Reservada';

    -- 2. Eliminar disponibilidades asociadas al centro
    DELETE FROM disponibilidad
    WHERE id_centro = p_id_centro;

    -- 3. Eliminar el centro de atención
    DELETE FROM centro_atencion
    WHERE id_centro = p_id_centro;

    RETURN 'Centro de atención eliminado correctamente. Las citas reservadas fueron canceladas y disponibilidades eliminadas.';
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_eliminar_centro_atencion(integer) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_modificar_centro_atencion | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_modificar_centro_atencion(integer,character varying,character varying) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_modificar_centro_atencion (p_id_centro integer, p_nombre_centro character varying, p_direccion character varying)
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
    v_nombre_actual VARCHAR;
    v_direccion_actual VARCHAR;
BEGIN
    -- Verificar que el centro exista
    SELECT nombre_centro, direccion
    INTO v_nombre_actual, v_direccion_actual
    FROM centro_atencion
    WHERE id_centro = p_id_centro;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'El centro de atención con ID % no existe.', p_id_centro;
    END IF;

    -- Asignar valores solo si se entregaron válidos
    IF p_nombre_centro IS NOT NULL AND LENGTH(TRIM(p_nombre_centro)) > 0 THEN
        v_nombre_actual := p_nombre_centro;
    END IF;

    IF p_direccion IS NOT NULL AND LENGTH(TRIM(p_direccion)) > 0 THEN
        v_direccion_actual := p_direccion;
    END IF;

    -- Actualizar con los nuevos valores calculados
    UPDATE centro_atencion
    SET nombre_centro = v_nombre_actual,
        direccion = v_direccion_actual
    WHERE id_centro = p_id_centro;

    RETURN 'Centro de atención modificado correctamente';
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_modificar_centro_atencion(integer,character varying,character varying) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_sincronizar_disponibilidad | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_sincronizar_disponibilidad(integer,date,text[],integer) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_sincronizar_disponibilidad (p_nutricionista_id integer, p_fecha date, p_horas text[], p_id_centro integer)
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
    v_hora TIME;
    v_insertadas INTEGER := 0;
    v_eliminadas INTEGER := 0;
    v_horas_time TIME[] := ARRAY(SELECT unnest(p_horas)::TIME);
BEGIN
    -- Cancelar citas asociadas
    UPDATE cita c
    SET estado = 'Cancelada por Nutricionista'
    FROM disponibilidad d
    WHERE d.nutricionista_id_nutricionista = p_nutricionista_id
      AND d.fecha = p_fecha
      AND d.id_centro = p_id_centro
      AND c.nutricionista_id_nutricionista = d.nutricionista_id_nutricionista
      AND c.fecha_hora = (d.fecha + d.hora)
      AND d.estado = 'Reservada'
      AND d.hora NOT IN (SELECT unnest(v_horas_time));

    -- Eliminar disponibilidades que ya no aplican
    DELETE FROM disponibilidad
    WHERE nutricionista_id_nutricionista = p_nutricionista_id
      AND fecha = p_fecha
      AND id_centro = p_id_centro
      AND estado IN ('Disponible', 'Reservada')
      AND hora NOT IN (SELECT unnest(v_horas_time));

    GET DIAGNOSTICS v_eliminadas = ROW_COUNT;

    -- Insertar nuevas
    FOREACH v_hora IN ARRAY v_horas_time LOOP
        IF NOT EXISTS (
            SELECT 1 FROM disponibilidad
            WHERE nutricionista_id_nutricionista = p_nutricionista_id
              AND fecha = p_fecha
              AND hora = v_hora
              AND id_centro = p_id_centro
              AND estado != 'Cancelada'
        ) THEN
            INSERT INTO disponibilidad (nutricionista_id_nutricionista, fecha, hora, estado, id_centro)
            VALUES (p_nutricionista_id, p_fecha, v_hora, 'Disponible', p_id_centro);

            v_insertadas := v_insertadas + 1;
        END IF;
    END LOOP;

    RETURN FORMAT('Disponibilidad sincronizada: %s nuevas insertadas, %s eliminadas o modificadas.', v_insertadas, v_eliminadas);
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_sincronizar_disponibilidad(integer,date,text[],integer) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_obtener_horas_disponibles_por_fecha | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_obtener_horas_disponibles_por_fecha(integer,date,integer) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_obtener_horas_disponibles_por_fecha (IN p_id_nutricionista integer, IN p_fecha date, IN p_id_centro integer)
	RETURNS TABLE (hora time, estado character varying)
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
  SELECT d.hora, d.estado
  FROM disponibilidad d
  WHERE d.nutricionista_id_nutricionista = p_id_nutricionista
    AND d.fecha = p_fecha
    AND d.id_centro = p_id_centro
    AND d.estado IN ('Disponible', 'Reservada')
  ORDER BY d.hora;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_obtener_horas_disponibles_por_fecha(integer,date,integer) OWNER TO postgres;
-- ddl-end --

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
    AND c.fecha_hora::date BETWEEN CURRENT_DATE AND CURRENT_DATE + INTERVAL '30 days'
  ORDER BY fecha, hora;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_obtener_citas_nutricionista(integer) OWNER TO postgres;
-- ddl-end --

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
      now(), 'Vinculado', p_id_paciente,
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

-- object: public.fn_guardar_historial_clinico | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_guardar_historial_clinico(integer,text,character varying,character varying,integer,integer,numeric,character) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_guardar_historial_clinico (p_id_paciente integer, p_notas_varias text, p_etapa_cambio_psicologico character varying, p_medicamentos_actuales character varying, p_id_actividad_fisica integer, p_id_factor_patologico integer, p_semana_gestacion numeric, p_condicion_embarazo character)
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
    v_historial_id INTEGER;
    v_fecha_actual DATE := (clock_timestamp() AT TIME ZONE 'America/Santiago')::date; 
BEGIN
    -- Validación de parámetros obligatorios (los que no pueden ser NULL en la tabla Historial_Clinico)
    IF p_id_paciente IS NULL THEN
        RAISE EXCEPTION 'El ID del paciente (p_id_paciente) es obligatorio.';
    END IF;
    IF p_id_actividad_fisica IS NULL THEN
        RAISE EXCEPTION 'El ID de actividad física (p_id_actividad_fisica) es obligatorio.';
    END IF;
    IF p_id_factor_patologico IS NULL THEN
        RAISE EXCEPTION 'El ID de factor patológico (p_id_factor_patologico) es obligatorio.';
    END IF;
    IF p_condicion_embarazo IS NULL THEN
        RAISE EXCEPTION 'La condición de embarazo (p_condicion_embarazo) es obligatoria.';
    END IF;

    -- Lógica de UPSERT (INSERT o UPDATE) usando v_fecha_actual
    INSERT INTO public.Historial_Clinico (
        id_paciente,
        notas_varias,
        etapa_cambio_psicologico,
        medicamentos_actuales,
        id_actividad_fisica,
        id_factor_patologico,
        semana_gestacion,
        condicion_embarazo,
        fecha 
    ) VALUES (
        p_id_paciente,
        p_notas_varias,
        p_etapa_cambio_psicologico,
        p_medicamentos_actuales,
        p_id_actividad_fisica,
        p_id_factor_patologico,
        p_semana_gestacion,
        p_condicion_embarazo,
        v_fecha_actual
    )
    ON CONFLICT (id_paciente, fecha) 
    DO UPDATE SET
        notas_varias             = EXCLUDED.notas_varias,
        etapa_cambio_psicologico = EXCLUDED.etapa_cambio_psicologico,
        medicamentos_actuales    = EXCLUDED.medicamentos_actuales,
        id_actividad_fisica      = EXCLUDED.id_actividad_fisica,
        id_factor_patologico     = EXCLUDED.id_factor_patologico,
        semana_gestacion         = EXCLUDED.semana_gestacion,
        condicion_embarazo       = EXCLUDED.condicion_embarazo
   
    RETURNING id_historial_clinico INTO v_historial_id;

    RETURN v_historial_id;

EXCEPTION
    WHEN foreign_key_violation THEN
        RAISE EXCEPTION 'Error de FK al guardar historial: Paciente, Act. Física o Factor Pat. no existe. Detalle: %', SQLERRM;
    WHEN unique_violation THEN
        RAISE EXCEPTION 'Error de Unicidad inesperado al guardar historial (no manejado por ON CONFLICT). Detalle: %', SQLERRM;
    WHEN not_null_violation THEN
        RAISE EXCEPTION 'Error de valor no nulo al guardar historial: Uno de los campos requeridos es nulo. Detalle: %', SQLERRM;
    WHEN OTHERS THEN
        RAISE EXCEPTION 'Error inesperado en fn_guardar_historial_clinico: %', SQLERRM;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_guardar_historial_clinico(integer,text,character varying,character varying,integer,integer,numeric,character) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_actualizar_estado_paciente | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_actualizar_estado_paciente(integer,character varying,character varying,character varying,character varying,text,character,numeric) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_actualizar_estado_paciente (p_id_paciente integer, p_descripcion_factor character varying, p_descripcion_naf character varying, p_etapa_cambio_psicologico character varying, p_medicamentos_actuales character varying, p_notas_varias text, p_condicion_embarazo character, p_semana_gestacion numeric)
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
    v_id_factor_patologico INTEGER;
    v_id_actividad_fisica INTEGER;
    v_resultado_embarazo JSON;
    v_id_historial_clinico INTEGER;
BEGIN
    -- 1. Validar existencia del paciente
    IF NOT EXISTS (SELECT 1 FROM paciente WHERE id_paciente = p_id_paciente) THEN
        RETURN json_build_object('status', 'error', 'mensaje', 'Paciente no encontrado con ID ' || p_id_paciente);
    END IF;

    -- 2. Llamar a fn_actualizar_condicion_embarazo
    SELECT public.fn_actualizar_condicion_embarazo(p_id_paciente, p_condicion_embarazo, p_semana_gestacion)
    INTO v_resultado_embarazo;

    IF v_resultado_embarazo->>'status' = 'error' THEN
        RETURN v_resultado_embarazo;
    END IF;

    -- 3. Procesar y actualizar factor patológico
    IF p_descripcion_factor IS NULL THEN
        RETURN json_build_object('status', 'error', 'mensaje', 'La descripción del factor patológico es obligatoria.');
    END IF;
    SELECT fp.id_factor_patologico INTO v_id_factor_patologico
    FROM factor_patologico fp WHERE LOWER(fp.descripcion) = LOWER(p_descripcion_factor);
    IF NOT FOUND THEN
        RETURN json_build_object('status', 'error', 'mensaje', 'Descripción de factor patológico no válida: "' || p_descripcion_factor || '".');
    END IF;
    UPDATE paciente SET id_factor_patologico = v_id_factor_patologico WHERE id_paciente = p_id_paciente;

    -- 4. Procesar y actualizar nivel de actividad física
    IF p_descripcion_naf IS NULL THEN
        RETURN json_build_object('status', 'error', 'mensaje', 'La descripción del nivel de actividad física es obligatoria.');
    END IF;
    SELECT naf.id_actividad_fisica INTO v_id_actividad_fisica
    FROM nivel_actividad_fisica naf WHERE LOWER(naf.descripcion) = LOWER(p_descripcion_naf);
    IF NOT FOUND THEN
        RETURN json_build_object('status', 'error', 'mensaje', 'Descripción de nivel de actividad física no válida: "' || p_descripcion_naf || '".');
    END IF;
    UPDATE paciente SET id_actividad_fisica = v_id_actividad_fisica WHERE id_paciente = p_id_paciente;

    -- 5. Actualizar otros campos clínicos
    UPDATE paciente
    SET
        etapa_cambio_psicologico = p_etapa_cambio_psicologico,
        medicamentos_actuales = p_medicamentos_actuales,
        notas_varias = p_notas_varias
    WHERE id_paciente = p_id_paciente;

    -- 6. Llamar a fn_guardar_historial_clinico (sin el parámetro de fecha)
    SELECT public.fn_guardar_historial_clinico(
        p_id_paciente              := p_id_paciente,
        p_notas_varias             := p_notas_varias,
        p_etapa_cambio_psicologico := p_etapa_cambio_psicologico,
        p_medicamentos_actuales    := p_medicamentos_actuales,
        p_id_actividad_fisica      := v_id_actividad_fisica,
        p_id_factor_patologico     := v_id_factor_patologico,
        p_semana_gestacion         := p_semana_gestacion,
        p_condicion_embarazo       := p_condicion_embarazo
    ) INTO v_id_historial_clinico;

    RETURN json_build_object(
        'status', 'success',
        'mensaje', 'Datos del paciente actualizados e historial clínico (con fecha actual) guardado correctamente.',
        'id_historial_clinico', v_id_historial_clinico
    );

EXCEPTION
    WHEN foreign_key_violation THEN
        RETURN json_build_object('status', 'error', 'mensaje', 'Error de FK al actualizar/guardar. Detalle: ' || SQLERRM);
    WHEN unique_violation THEN
        RETURN json_build_object('status', 'error', 'mensaje', 'Error de Unicidad al actualizar/guardar. Detalle: ' || SQLERRM);
    WHEN not_null_violation THEN
        RETURN json_build_object('status', 'error', 'mensaje', 'Error: un campo requerido es nulo. Detalle: ' || SQLERRM);
    WHEN OTHERS THEN
        RETURN json_build_object('status', 'error', 'mensaje', 'Error inesperado: ' || SQLERRM, 'sqlstate', SQLSTATE);
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_actualizar_estado_paciente(integer,character varying,character varying,character varying,character varying,text,character,numeric) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_obtener_disponibilidad_nutricionista | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_obtener_disponibilidad_nutricionista(integer) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_obtener_disponibilidad_nutricionista (IN p_nutricionista_id integer)
	RETURNS TABLE (id_disponibilidad integer, fecha date, hora time, estado character varying, id_centro integer, nombre_centro character varying)
	LANGUAGE plpgsql
	VOLATILE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$
BEGIN
  RETURN QUERY
  SELECT 
    d.id_disponibilidad,
    d.fecha,
    d.hora,
    d.estado,
    d.id_centro,
	ca.nombre_centro
  FROM disponibilidad d JOIN centro_atencion ca ON (d.id_centro = ca.id_centro)
  WHERE d.nutricionista_id_nutricionista = p_nutricionista_id
  ORDER BY d.fecha ASC, d.hora ASC;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_obtener_disponibilidad_nutricionista(integer) OWNER TO postgres;
-- ddl-end --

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
      now(),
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

-- object: public.fn_obtener_citas_paciente | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_obtener_citas_paciente(integer) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_obtener_citas_paciente (IN p_id_paciente integer)
	RETURNS TABLE (fecha_hora timestamp, estado character varying, nutricionista_nombre text, motivo_consulta character varying, hecho_relevante text, id_nutricionista integer, nombre_centro character varying)
	LANGUAGE plpgsql
	VOLATILE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$
BEGIN
  RETURN QUERY
  SELECT 
    c.fecha_hora,
    c.estado,
    CONCAT(n.primer_nombre, ' ', n.apellido_paterno) AS nutricionista_nombre,
    c.motivo_consulta,
    c.notas,
    c.nutricionista_id_nutricionista,
    ca.nombre_centro
  FROM cita c
  JOIN nutricionista n ON n.id_nutricionista = c.nutricionista_id_nutricionista
  JOIN centro_atencion ca ON c.id_centro = ca.id_centro
  WHERE c.paciente_id_paciente = p_id_paciente
    AND c.estado <> 'Vinculado'
  ORDER BY c.fecha_hora;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_obtener_citas_paciente(integer) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_guardar_antropometria_y_reqs | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_guardar_antropometria_y_reqs(integer,numeric,numeric,numeric,numeric,numeric,numeric,numeric,numeric,numeric,numeric,numeric) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_guardar_antropometria_y_reqs (p_id_paciente integer, p_peso_kg numeric, p_talla_cm numeric, p_circ_cintura_cm numeric, p_perim_braquial_mm numeric, p_pliegue_tricipital_mm numeric, p_pliegue_bicipital_mm numeric, p_pliegue_suprailiaco_mm numeric, p_pliegue_subescapular_mm numeric, p_porc_prot numeric, p_porc_cho numeric, p_porc_lip numeric)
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
    -- Variables para fn_guardar_calculo_antropometria
    v_calculo_antropo_id INTEGER;

    -- Variables calculadas para requerimientos
    v_total_kcal NUMERIC;
    v_prot_g NUMERIC; v_cho_g NUMERIC; v_lip_g NUMERIC;
    v_fibra_g NUMERIC := 30.0; v_potasio_mg NUMERIC := 4700; v_sodio_mg NUMERIC := 460;
    v_omega3_g NUMERIC; v_vita_mcg NUMERIC; v_b12_mcg NUMERIC;
    v_calcio_mg NUMERIC; v_hierro_mg NUMERIC; v_selenio_mcg NUMERIC; v_zinc_mg NUMERIC;

    -- ID y datos necesarios para requerimientos
    v_target_requerimiento_id INTEGER;
    v_fecha DATE := (clock_timestamp() AT TIME ZONE 'America/Santiago')::date;
    v_sexo CHAR(1);
    v_fecha_nacimiento DATE;
    v_edad_anos INTEGER;
    v_condicion_embarazo CHAR(1);
    v_cond_embarazo_upper CHAR(1);
BEGIN
    -- Validación inicial de parámetros de esta función
    IF p_id_paciente IS NULL OR v_fecha IS NULL OR -- v_fecha ahora es obligatoria aquí
       p_porc_prot IS NULL OR p_porc_cho IS NULL OR p_porc_lip IS NULL OR
       p_porc_prot < 0 OR p_porc_cho < 0 OR p_porc_lip < 0 THEN
        RAISE EXCEPTION 'Parámetros de entrada obligatorios para requerimientos inválidos o incompletos (id_paciente, fecha, porcentajes macros).';
    END IF;

    -- 0. LLAMAR A fn_guardar_calculo_antropometria
    BEGIN
        SELECT public.fn_guardar_calculo_antropometria(
                   p_id_paciente, v_fecha, p_peso_kg, p_talla_cm, p_circ_cintura_cm,
                   p_perim_braquial_mm, p_pliegue_tricipital_mm, p_pliegue_bicipital_mm,
                   p_pliegue_suprailiaco_mm, p_pliegue_subescapular_mm
               ) INTO v_calculo_antropo_id;

        IF v_calculo_antropo_id IS NULL THEN
             RAISE EXCEPTION 'Fallo al guardar/actualizar los datos y cálculos de antropometría para Paciente ID % y Fecha %. No se pueden calcular requerimientos.', p_id_paciente, v_fecha;
        END IF;
        RAISE NOTICE 'Datos y cálculos antropométricos guardados/actualizados. ID Calculo: %', v_calculo_antropo_id;
    EXCEPTION
        WHEN OTHERS THEN
            RAISE EXCEPTION 'Error ejecutando fn_guardar_calculo_antropometria, no se pueden calcular requerimientos: %', SQLERRM;
    END;

    -- 1. Obtener datos del paciente (sexo, fecha_nacimiento, condicion_embarazo)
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
        IF v_sexo IS NULL OR v_fecha_nacimiento IS NULL THEN 
            RAISE EXCEPTION 'Paciente ID % con datos incompletos (sexo, fecha nac.).', p_id_paciente;
        END IF;

        -- Manejar condicion_embarazo si es NULL, asumirlo como 'N' para los cálculos
        v_cond_embarazo_upper := UPPER(COALESCE(v_condicion_embarazo, 'N'));

        IF UPPER(v_sexo) NOT IN ('M', 'F') THEN RAISE EXCEPTION 'Sexo inválido para Paciente ID %.', p_id_paciente; END IF;
        IF v_cond_embarazo_upper NOT IN ('S', 'N') THEN RAISE EXCEPTION 'Condición de embarazo inválida para Paciente ID %.', p_id_paciente; END IF;

    EXCEPTION WHEN OTHERS THEN RAISE EXCEPTION 'Error al obtener datos del paciente ID %: %', p_id_paciente, SQLERRM;
    END;

    -- 2. Calcular Edad usando v_fecha (fecha de la consulta/antropometría) y fecha_nacimiento
    v_edad_anos := EXTRACT(YEAR FROM AGE(v_fecha, v_fecha_nacimiento));
    IF v_edad_anos < 0 THEN RAISE EXCEPTION 'Fecha de nacimiento (%s) posterior a fecha de consulta (%s) para Paciente ID %.', v_fecha_nacimiento, v_fecha, p_id_paciente; END IF;

    -- 3. Calcular Kcal Totales
    BEGIN
        v_total_kcal := public.fn_calcular_kcal(p_id_paciente, v_fecha); 
        IF v_total_kcal IS NULL OR v_total_kcal <= 0 THEN RAISE EXCEPTION 'No se pudieron calcular las Kcal base válidas para paciente ID % en fecha %.', p_id_paciente, v_fecha; END IF;
    EXCEPTION WHEN OTHERS THEN RAISE EXCEPTION 'Error al llamar a calcular_kcal para paciente ID % en fecha %: %', p_id_paciente, v_fecha, SQLERRM;
    END;

    -- 4. Calcular Macros
    v_prot_g := ROUND((v_total_kcal * (p_porc_prot / 100.0)) / 4.0, 1);
    v_cho_g  := ROUND((v_total_kcal * (p_porc_cho / 100.0)) / 4.0, 1);
    v_lip_g  := ROUND((v_total_kcal * (p_porc_lip / 100.0)) / 9.0, 1);

    -- 5. Calcular Micros (usando v_cond_embarazo_upper, v_edad_anos, v_sexo)
    IF v_cond_embarazo_upper = 'S' AND UPPER(v_sexo) = 'F' THEN v_omega3_g := 3.4;
    ELSIF v_cond_embarazo_upper = 'N' AND UPPER(v_sexo) = 'F' THEN v_omega3_g := 3.1;
    ELSIF UPPER(v_sexo) = 'M' THEN v_omega3_g := 3.6;
    ELSE v_omega3_g := NULL;
    END IF;

    IF v_cond_embarazo_upper = 'S' AND UPPER(v_sexo) = 'F' THEN v_vita_mcg := 770;
    ELSIF v_cond_embarazo_upper = 'N' AND UPPER(v_sexo) = 'F' THEN v_vita_mcg := 700;
    ELSIF UPPER(v_sexo) = 'M' THEN v_vita_mcg := 900;
    ELSE v_vita_mcg := NULL;
    END IF;

    IF v_cond_embarazo_upper = 'S' THEN v_b12_mcg := 2.6;
    ELSE v_b12_mcg := 2.4;
    END IF;

    IF v_edad_anos >= 19 AND v_edad_anos <= 50 THEN v_calcio_mg := 700;
    ELSIF v_edad_anos >= 51 AND v_edad_anos <= 70 THEN
        IF UPPER(v_sexo) = 'F' THEN v_calcio_mg := 1200;
        ELSE v_calcio_mg := 1000;
        END IF;
    ELSIF v_edad_anos >= 71 THEN
        v_calcio_mg := 1200;
    ELSE v_calcio_mg := NULL; 
    END IF;

    IF v_cond_embarazo_upper = 'S' AND UPPER(v_sexo) = 'F' THEN v_hierro_mg := 27;
    ELSIF v_edad_anos >= 19 THEN
        IF v_edad_anos <= 50 AND UPPER(v_sexo) = 'F' THEN v_hierro_mg := 18;
        ELSE v_hierro_mg := 8;
        END IF;
    ELSE v_hierro_mg := NULL; 
    END IF;

    IF v_cond_embarazo_upper = 'S' THEN v_selenio_mcg := 60;
    ELSE v_selenio_mcg := 55;
    END IF;

    IF v_cond_embarazo_upper = 'S' AND UPPER(v_sexo) = 'F' THEN v_zinc_mg := 11;
    ELSIF v_cond_embarazo_upper = 'N' AND UPPER(v_sexo) = 'F' THEN v_zinc_mg := 8;
    ELSIF UPPER(v_sexo) = 'M' THEN v_zinc_mg := 11;
    ELSE v_zinc_mg := NULL;
    END IF;

    -- 6. UPSERT en Requerimiento usando v_fecha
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
    ON CONFLICT (id_paciente, fecha) DO UPDATE SET 
        requerimiento_calorico      = EXCLUDED.requerimiento_calorico,
        requerimiento_proteinas     = EXCLUDED.requerimiento_proteinas,
        requerimiento_carbohidratos = EXCLUDED.requerimiento_carbohidratos,
        requerimiento_lipidos       = EXCLUDED.requerimiento_lipidos,
        requerimiento_n3            = EXCLUDED.requerimiento_n3,
        requerimiento_vita          = EXCLUDED.requerimiento_vita,
        requerimiento_b12           = EXCLUDED.requerimiento_b12,
        requerimiento_calcio        = EXCLUDED.requerimiento_calcio,
        requerimiento_hierro        = EXCLUDED.requerimiento_hierro,
        requerimiento_selenio       = EXCLUDED.requerimiento_selenio,
        requerimiento_zinc          = EXCLUDED.requerimiento_zinc,
        requerimiento_potasio       = EXCLUDED.requerimiento_potasio,
        requerimiento_sodio         = EXCLUDED.requerimiento_sodio
    RETURNING id_requerimientos INTO v_target_requerimiento_id;

    IF v_target_requerimiento_id IS NULL THEN
        RAISE EXCEPTION 'No se pudo insertar o actualizar el requerimiento para Paciente ID % y Fecha %.', p_id_paciente, v_fecha;
    END IF;

    RETURN v_target_requerimiento_id;

EXCEPTION
    WHEN foreign_key_violation THEN RAISE EXCEPTION 'Error de FK al guardar requerimientos para paciente ID % en fecha %: %', p_id_paciente, v_fecha, SQLERRM;
    WHEN OTHERS THEN RAISE EXCEPTION 'Error inesperado en fn_guardar_requerimientos para paciente ID % en fecha %: %', p_id_paciente, v_fecha, SQLERRM;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_guardar_antropometria_y_reqs(integer,numeric,numeric,numeric,numeric,numeric,numeric,numeric,numeric,numeric,numeric,numeric) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_obtener_resumen_nutricional_por_id_dieta | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_obtener_resumen_nutricional_por_id_dieta(integer,integer) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_obtener_resumen_nutricional_por_id_dieta (p_id_paciente integer, p_id_dieta_param integer)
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
    v_resumen_json JSON;
    v_dieta_especifica public.Dieta_Diaria%ROWTYPE;       -- Para almacenar la fila de Dieta_Diaria
    v_requerimientos_record public.Requerimiento%ROWTYPE; -- Para almacenar la fila de Requerimiento
    v_adecuacion_record public.Calculo_Adecuacion_Dieta%ROWTYPE; -- Para almacenar la fila de Calculo_Adecuacion_Dieta
    v_fecha_dieta_especifica DATE;
BEGIN
    -- Validación inicial
    IF p_id_paciente IS NULL OR p_id_dieta_param IS NULL THEN
        RETURN json_build_object('error', 'ID Paciente e ID Dieta son obligatorios.');
    END IF;

    -- 1. Obtener la Dieta_Diaria específica y su fecha
    SELECT dd.* INTO v_dieta_especifica
    FROM public.Dieta_Diaria dd
    WHERE dd.id_dieta_previa = p_id_dieta_param AND dd.Paciente_id_paciente = p_id_paciente;

    IF NOT FOUND THEN
        RETURN json_build_object('mensaje', 'No se encontró Dieta_Diaria con ID ' || p_id_dieta_param || ' para el paciente ID ' || p_id_paciente);
    END IF;
    v_fecha_dieta_especifica := v_dieta_especifica.fecha; 

    -- 2. Obtener los Requerimientos correspondientes a la fecha de la dieta específica
    SELECT req.* INTO v_requerimientos_record
    FROM public.Requerimiento req
    WHERE req.id_paciente = p_id_paciente AND req.fecha = v_fecha_dieta_especifica
    ORDER BY req.id_requerimientos DESC
    LIMIT 1;

    IF NOT FOUND THEN
        RAISE NOTICE 'No se encontraron requerimientos para Paciente ID % en fecha específica %. Buscando los más recientes.', p_id_paciente, v_fecha_dieta_especifica;
        SELECT req.* INTO v_requerimientos_record
        FROM public.Requerimiento req
        WHERE req.id_paciente = p_id_paciente
        ORDER BY req.fecha DESC, req.id_requerimientos DESC
        LIMIT 1;
        
        IF NOT FOUND THEN
            RETURN json_build_object('mensaje', 'No se encontraron requerimientos nutricionales para el paciente ID ' || p_id_paciente || '. No se puede calcular adecuación.');
        END IF;
    END IF;

    -- 3. Obtener la Adecuación usando el id_dieta encontrado
    SELECT cad.* INTO v_adecuacion_record
    FROM public.Calculo_Adecuacion_Dieta cad
    WHERE cad.id_dieta = v_dieta_especifica.id_dieta_previa;

    IF NOT FOUND THEN
        RAISE WARNING 'No se encontró registro de adecuación para id_dieta %. Adecuación será NULL.', p_id_dieta_param;
    END IF;
    
    v_resumen_json := json_build_object(
        'id_dieta_previa', v_dieta_especifica.id_dieta_previa,
        'fecha_dieta', v_dieta_especifica.fecha, 
        'notas_generales_dieta', v_dieta_especifica.notas,
        'paciente_id', p_id_paciente,
        'totales_consumidos', jsonb_build_object( 
            'dieta_calorias', v_dieta_especifica.dieta_calorias,
            'dieta_proteinas', v_dieta_especifica.dieta_proteinas,
            'dieta_carbohidratos', v_dieta_especifica.dieta_carbohidratos,
            'dieta_lipidos', v_dieta_especifica.dieta_lipidos,
            'dieta_n3', v_dieta_especifica.dieta_n3,
            'dieta_vita', v_dieta_especifica.dieta_vita,
            'dieta_b12', v_dieta_especifica.dieta_b12,
            'dieta_calcio', v_dieta_especifica.dieta_calcio,
            'dieta_hierro', v_dieta_especifica.dieta_hierro,
            'dieta_selenio', v_dieta_especifica.dieta_selenio,
            'dieta_zinc', v_dieta_especifica.dieta_zinc,
            'dieta_potasio', v_dieta_especifica.dieta_potasio,
            'dieta_sodio', v_dieta_especifica.dieta_sodio,
            'notas', v_dieta_especifica.notas 
        ),
        'requerimientos', row_to_json(v_requerimientos_record), 
        'adecuacion', row_to_json(v_adecuacion_record)
    );

    RETURN v_resumen_json;

EXCEPTION
    WHEN OTHERS THEN
        RAISE WARNING 'Error en fn_obtener_resumen_nutricional_por_id_dieta para Paciente ID % Dieta ID %: %', p_id_paciente, p_id_dieta_param, SQLERRM;
        RETURN json_build_object('error', 'Error interno al calcular el resumen nutricional: ' || SQLERRM);
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_obtener_resumen_nutricional_por_id_dieta(integer,integer) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_guardar_dieta_diaria | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_guardar_dieta_diaria(integer,text,date) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_guardar_dieta_diaria (p_id_paciente integer, p_notas text DEFAULT NULL::text, p_fecha date DEFAULT ((clock_timestamp() AT TIME ZONE 'America/Santiago'::text))::date)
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
    -- Variables para acumular los totales calculados
    v_total_kcal NUMERIC := 0;
    v_total_prot NUMERIC := 0; v_total_cho NUMERIC := 0; v_total_lip NUMERIC := 0;
    v_total_n3 NUMERIC := 0; v_total_vita NUMERIC := 0; v_total_b12 NUMERIC := 0;
    v_total_calcio NUMERIC := 0; v_total_hierro NUMERIC := 0; v_total_selenio NUMERIC := 0;
    v_total_zinc NUMERIC := 0; v_total_potasio NUMERIC := 0; v_total_sodio NUMERIC := 0;

    -- Variable para el ID de la dieta y fecha
    v_target_dieta_id INTEGER;
   
   -- Variable para el ID del resultado de la función de adecuación
    v_adecuacion_id INTEGER; 
BEGIN
    -- Validación inicial
    IF p_id_paciente IS NULL THEN
        RAISE EXCEPTION 'ID Paciente es obligatorio.';
    END IF;

    RAISE NOTICE 'fn_guardar_dieta_diaria: Calculando totales para Paciente ID % y Fecha %', p_id_paciente, p_fecha;

    -- 1. Calcular los totales sumando los nutrientes de los detalles de la dieta para la fecha actual
    WITH DetallesNutricionales AS (
        SELECT
            COALESCE(a.kcal, 0) * dd.numero_porciones_dieta AS kcal_detalle,
            COALESCE(a.proteinas_gr, 0) * dd.numero_porciones_dieta AS prot_detalle,
            COALESCE(a.carbohidratos_gr, 0) * dd.numero_porciones_dieta AS cho_detalle,
            COALESCE(a.lipidos_gr, 0) * dd.numero_porciones_dieta AS lip_detalle,
            COALESCE(a.n3_gr, 0) * dd.numero_porciones_dieta AS n3_detalle,
            COALESCE(a.vit_a_mcg, 0) * dd.numero_porciones_dieta AS vita_detalle,
            COALESCE(a.vit_b12_mcg, 0) * dd.numero_porciones_dieta AS b12_detalle,
            COALESCE(a.calcio_mg, 0) * dd.numero_porciones_dieta AS calcio_detalle,
            COALESCE(a.hierro_mg, 0) * dd.numero_porciones_dieta AS hierro_detalle,
            COALESCE(a.selenio_mcg, 0) * dd.numero_porciones_dieta AS selenio_detalle,
            COALESCE(a.zinc_mg, 0) * dd.numero_porciones_dieta AS zinc_detalle,
            COALESCE(a.potasio_mg, 0) * dd.numero_porciones_dieta AS potasio_detalle, 
            COALESCE(a.sodio_mg, 0) * dd.numero_porciones_dieta AS sodio_detalle     
        FROM public.Detalle_Dieta dd
        JOIN public.Alimento a ON dd.Alimento_id_alimento = a.id_alimento
        JOIN public.Dieta_Diaria dia ON dd.Dieta_Diaria_id_dieta_previa = dia.id_dieta_previa 
        WHERE dia.Paciente_id_paciente = p_id_paciente
          AND dia.fecha = p_fecha 
    )
    SELECT
        COALESCE(SUM(kcal_detalle), 0), COALESCE(SUM(prot_detalle), 0), COALESCE(SUM(cho_detalle), 0), COALESCE(SUM(lip_detalle), 0),
        COALESCE(SUM(n3_detalle), 0), COALESCE(SUM(vita_detalle), 0), COALESCE(SUM(b12_detalle), 0), COALESCE(SUM(calcio_detalle), 0),
        COALESCE(SUM(hierro_detalle), 0), COALESCE(SUM(selenio_detalle), 0), COALESCE(SUM(zinc_detalle), 0),
        COALESCE(SUM(potasio_detalle), 0), COALESCE(SUM(sodio_detalle), 0)
    INTO
        v_total_kcal, v_total_prot, v_total_cho, v_total_lip,
        v_total_n3, v_total_vita, v_total_b12, v_total_calcio,
        v_total_hierro, v_total_selenio, v_total_zinc,
        v_total_potasio, v_total_sodio
    FROM DetallesNutricionales;

    RAISE NOTICE 'fn_guardar_dieta_diaria: Totales calculados para Paciente ID % Fecha %: Kcal=%', p_id_paciente, p_fecha, v_total_kcal;

    -- 2. Realizar UPSERT en la tabla Dieta_Diaria usando (Paciente_id_paciente, fecha) como clave de conflicto
    --    Esto actualizará la dieta del día actual con los nuevos totales y notas, o la creará si no existe.
    INSERT INTO public.Dieta_Diaria (
        Paciente_id_paciente, fecha,
        dieta_calorias, dieta_proteinas, dieta_carbohidratos, dieta_lipidos,
        dieta_n3, dieta_vita, dieta_b12, dieta_calcio, dieta_hierro,
        dieta_selenio, dieta_zinc, dieta_potasio, dieta_sodio, notas 
    ) VALUES (
        p_id_paciente, p_fecha,
        v_total_kcal, v_total_prot, v_total_cho, v_total_lip,
        v_total_n3, v_total_vita, v_total_b12, v_total_calcio,
        v_total_hierro, v_total_selenio, v_total_zinc,
        v_total_potasio, v_total_sodio, 
        p_notas
    )
    ON CONFLICT (Paciente_id_paciente, fecha) DO UPDATE SET -- Requiere UNIQUE constraint/index en (Paciente_id_paciente, fecha)
        dieta_calorias       = EXCLUDED.dieta_calorias,
        dieta_proteinas      = EXCLUDED.dieta_proteinas,
        dieta_carbohidratos  = EXCLUDED.dieta_carbohidratos,
        dieta_lipidos        = EXCLUDED.dieta_lipidos,
        dieta_n3             = EXCLUDED.dieta_n3,
        dieta_vita           = EXCLUDED.dieta_vita,
        dieta_b12            = EXCLUDED.dieta_b12,
        dieta_calcio         = EXCLUDED.dieta_calcio,
        dieta_hierro         = EXCLUDED.dieta_hierro,
        dieta_selenio        = EXCLUDED.dieta_selenio,
        dieta_zinc           = EXCLUDED.dieta_zinc,
        dieta_potasio        = EXCLUDED.dieta_potasio,
        dieta_sodio          = EXCLUDED.dieta_sodio,
        notas                = EXCLUDED.notas
    RETURNING id_dieta_previa INTO v_target_dieta_id;

    RAISE NOTICE 'fn_guardar_dieta_diaria: Dieta_Diaria guardada/actualizada para Paciente ID % Fecha %. ID Dieta: %', p_id_paciente, p_fecha, v_target_dieta_id;

    -- 3. Llamar a la función para calcular y guardar la adecuación
    --    fn_guardar_adecuacion_dieta internamente determinará la dieta y requerimientos correctos.
    BEGIN
        PERFORM public.fn_guardar_adecuacion_dieta(p_id_paciente, v_target_dieta_id);
        RAISE NOTICE 'fn_guardar_dieta_diaria: Adecuación calculada/guardada para Paciente ID % (invocando fn_guardar_adecuacion_dieta).', p_id_paciente;
    EXCEPTION
        WHEN OTHERS THEN
            RAISE WARNING 'fn_guardar_dieta_diaria: Error al calcular/guardar adecuación para Paciente ID %: %', p_id_paciente, SQLERRM;
            
    END;

    -- 4. Devolver el ID del registro Dieta_Diaria afectado
    RETURN v_target_dieta_id;

EXCEPTION
    WHEN foreign_key_violation THEN RAISE EXCEPTION 'Error de FK al guardar dieta diaria para Paciente ID %. Detalle: %', p_id_paciente, SQLERRM;
    WHEN unique_violation THEN RAISE EXCEPTION 'Error de Unicidad inesperado (no manejado por ON CONFLICT) al guardar dieta diaria. Detalle: %', SQLERRM;
    WHEN OTHERS THEN RAISE EXCEPTION 'Error inesperado en fn_guardar_dieta_diaria para Paciente ID % y Fecha %: %', p_id_paciente, p_fecha, SQLERRM;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_guardar_dieta_diaria(integer,text,date) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_guardar_adecuacion_dieta | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_guardar_adecuacion_dieta(integer,integer) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_guardar_adecuacion_dieta (p_id_paciente integer, p_id_dieta integer)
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
    -- Variables para la Dieta_Diaria específica
    v_fecha_dieta DATE;
    v_ingesta_kcal NUMERIC; v_ingesta_prot_g NUMERIC; v_ingesta_cho_g NUMERIC; v_ingesta_lip_g NUMERIC;
    v_ingesta_n3 NUMERIC; v_ingesta_vita NUMERIC; v_ingesta_b12 NUMERIC;
    v_ingesta_calcio NUMERIC; v_ingesta_hierro NUMERIC; v_ingesta_selenio NUMERIC; v_ingesta_zinc NUMERIC;
    v_ingesta_potasio NUMERIC; v_ingesta_sodio NUMERIC;

    -- Variables de Requerimientos (último para paciente/nutri en o antes de v_fecha_dieta)
    v_req_id INTEGER;
    v_req_kcal NUMERIC; v_req_prot_g NUMERIC; v_req_cho_g NUMERIC; v_req_lip_g NUMERIC;
    v_req_n3_g NUMERIC; v_req_vita_mcg NUMERIC; v_req_b12_mcg NUMERIC;
    v_req_calcio_mg NUMERIC; v_req_hierro_mg NUMERIC; v_req_selenio_mcg NUMERIC; v_req_zinc_mg NUMERIC;
    v_req_potasio_g NUMERIC; 
    v_req_sodio_g NUMERIC;  

    -- Variables de porcentajes de adecuación
    v_porc_adec_calorico NUMERIC; v_porc_adec_proteinas NUMERIC; v_porc_adec_carbohidratos NUMERIC; v_porc_adec_lipidos NUMERIC;
    v_porc_adec_n3 NUMERIC; v_porc_adec_vita NUMERIC; v_porc_adec_b12 NUMERIC; v_porc_adec_calcio NUMERIC;
    v_porc_adec_hierro NUMERIC; v_porc_adec_selenio NUMERIC; v_porc_adec_zinc NUMERIC; v_porc_adec_potasio NUMERIC; v_porc_adec_sodio NUMERIC;

    -- ID de resultado
    v_target_adecuacion_id INTEGER;

BEGIN
    -- Validación inicial
    IF p_id_paciente IS NULL THEN
        RAISE EXCEPTION 'ID Paciente es obligatorio para calcular adecuación.';
    END IF;

    -- 1. Obtener la Dieta_Diaria para el paciente.
    --    Esta es la dieta cuyos totales acaban de ser calculados por fn_guardar_dieta_diaria.
    BEGIN
        SELECT
            dd.fecha,
            dd.dieta_calorias, dd.dieta_proteinas, dd.dieta_carbohidratos, dd.dieta_lipidos,
            dd.dieta_n3, dd.dieta_vita, dd.dieta_b12, dd.dieta_calcio, dd.dieta_hierro,
            dd.dieta_selenio, dd.dieta_zinc, dd.dieta_potasio, dd.dieta_sodio
        INTO
            v_fecha_dieta,
            v_ingesta_kcal, v_ingesta_prot_g, v_ingesta_cho_g, v_ingesta_lip_g,
            v_ingesta_n3, v_ingesta_vita, v_ingesta_b12, v_ingesta_calcio, v_ingesta_hierro,
            v_ingesta_selenio, v_ingesta_zinc, v_ingesta_potasio, v_ingesta_sodio
        FROM public.Dieta_Diaria dd
        WHERE dd.Paciente_id_paciente = p_id_paciente
		AND dd.id_dieta_previa = p_id_dieta;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'No se encontró registro de Dieta_Diaria para Paciente ID % para calcular adecuación.', p_id_paciente;
        END IF;
        
        IF v_ingesta_kcal IS NULL OR v_ingesta_prot_g IS NULL OR v_ingesta_cho_g IS NULL OR v_ingesta_lip_g IS NULL THEN
            RAISE NOTICE 'Algunos datos de ingesta de macros son NULL en la última dieta (ID: %) para Paciente ID %. Adecuación podría ser incompleta.', p_id_dieta, p_id_paciente;
        END IF;
    EXCEPTION
        WHEN OTHERS THEN RAISE EXCEPTION 'Error al obtener última Dieta_Diaria para Paciente ID %: %', p_id_paciente, SQLERRM;
    END;

    -- 2. Obtener el ÚLTIMO registro de Requerimiento para el paciente CON FECHA ANTERIOR O IGUAL A LA FECHA DE LA DIETA.
    BEGIN
        SELECT
            r.id_requerimientos, r.requerimiento_calorico, r.requerimiento_proteinas, r.requerimiento_carbohidratos,
            r.requerimiento_lipidos, r.requerimiento_n3, r.requerimiento_vita,
            r.requerimiento_b12, r.requerimiento_calcio, r.requerimiento_hierro,
            r.requerimiento_selenio, r.requerimiento_zinc, r.requerimiento_potasio,
            r.requerimiento_sodio
        INTO
            v_req_id, v_req_kcal, v_req_prot_g, v_req_cho_g,
            v_req_lip_g, v_req_n3_g, v_req_vita_mcg,
            v_req_b12_mcg, v_req_calcio_mg, v_req_hierro_mg,
            v_req_selenio_mcg, v_req_zinc_mg, v_req_potasio_g,
            v_req_sodio_g
        FROM public.Requerimiento r
        WHERE r.id_paciente = p_id_paciente AND r.fecha <= v_fecha_dieta -- Clave: requerimiento vigente en la fecha de la dieta
        ORDER BY r.fecha DESC, r.id_requerimientos DESC -- Por si hay múltiples requerimientos en la misma fecha, tomar el más reciente por ID
        LIMIT 1;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'No se encontraron requerimientos vigentes para Paciente ID % en o antes de la fecha % (fecha de la dieta).', p_id_paciente, v_fecha_dieta;
        END IF;
        -- Es importante que los requerimientos base no sean NULL o cero para los cálculos principales.
        IF v_req_kcal IS NULL OR v_req_kcal = 0 OR v_req_prot_g IS NULL OR v_req_prot_g = 0 OR
           v_req_cho_g IS NULL OR v_req_cho_g = 0 OR v_req_lip_g IS NULL OR v_req_lip_g = 0 THEN
             RAISE WARNING 'Requerimientos base (kcal, prot, cho, lip) son NULL o CERO para Paciente ID % (Req. ID: %). Adecuación podría ser incorrecta o causar error de división por cero.', p_id_paciente, v_req_id;
        END IF;
    EXCEPTION
        WHEN OTHERS THEN RAISE EXCEPTION 'Error al obtener requerimientos vigentes para Paciente ID %: %', p_id_paciente, SQLERRM;
    END;

    -- 3. Calcular Porcentajes de Adecuación
    --    COALESCE para ingestas NULL, división por cero se maneja con CASE.
    --    Si un requerimiento es NULL o cero, el porcentaje de adecuación será NULL para ese nutriente.
    v_porc_adec_calorico      := CASE WHEN v_req_kcal IS NOT NULL AND v_req_kcal <> 0 THEN ROUND((COALESCE(v_ingesta_kcal, 0) / v_req_kcal) * 100, 2) ELSE NULL END;
    v_porc_adec_proteinas     := CASE WHEN v_req_prot_g IS NOT NULL AND v_req_prot_g <> 0 THEN ROUND((COALESCE(v_ingesta_prot_g, 0) / v_req_prot_g) * 100, 2) ELSE NULL END;
    v_porc_adec_carbohidratos := CASE WHEN v_req_cho_g IS NOT NULL AND v_req_cho_g <> 0 THEN ROUND((COALESCE(v_ingesta_cho_g, 0) / v_req_cho_g) * 100, 2) ELSE NULL END;
    v_porc_adec_lipidos       := CASE WHEN v_req_lip_g IS NOT NULL AND v_req_lip_g <> 0 THEN ROUND((COALESCE(v_ingesta_lip_g, 0) / v_req_lip_g) * 100, 2) ELSE NULL END;
    
    v_porc_adec_n3            := CASE WHEN v_req_n3_g IS NOT NULL AND v_req_n3_g <> 0 THEN ROUND((COALESCE(v_ingesta_n3, 0) / v_req_n3_g) * 100, 2) ELSE NULL END;
    v_porc_adec_vita          := CASE WHEN v_req_vita_mcg IS NOT NULL AND v_req_vita_mcg <> 0 THEN ROUND((COALESCE(v_ingesta_vita, 0) / v_req_vita_mcg) * 100, 2) ELSE NULL END;
    v_porc_adec_b12           := CASE WHEN v_req_b12_mcg IS NOT NULL AND v_req_b12_mcg <> 0 THEN ROUND((COALESCE(v_ingesta_b12, 0) / v_req_b12_mcg) * 100, 2) ELSE NULL END;
    v_porc_adec_calcio        := CASE WHEN v_req_calcio_mg IS NOT NULL AND v_req_calcio_mg <> 0 THEN ROUND((COALESCE(v_ingesta_calcio, 0) / v_req_calcio_mg) * 100, 2) ELSE NULL END;
    v_porc_adec_hierro        := CASE WHEN v_req_hierro_mg IS NOT NULL AND v_req_hierro_mg <> 0 THEN ROUND((COALESCE(v_ingesta_hierro, 0) / v_req_hierro_mg) * 100, 2) ELSE NULL END;
    v_porc_adec_selenio       := CASE WHEN v_req_selenio_mcg IS NOT NULL AND v_req_selenio_mcg <> 0 THEN ROUND((COALESCE(v_ingesta_selenio, 0) / v_req_selenio_mcg) * 100, 2) ELSE NULL END;
    v_porc_adec_zinc          := CASE WHEN v_req_zinc_mg IS NOT NULL AND v_req_zinc_mg <> 0 THEN ROUND((COALESCE(v_ingesta_zinc, 0) / v_req_zinc_mg) * 100, 2) ELSE NULL END;
    

    -- Convertir ingesta (mg) a gramos (dividir por 1000) para comparar.
    v_porc_adec_potasio       := CASE WHEN v_req_potasio_g IS NOT NULL AND v_req_potasio_g <> 0 THEN ROUND(((COALESCE(v_ingesta_potasio, 0) / 1000) / v_req_potasio_g) * 100, 2) ELSE NULL END;
    v_porc_adec_sodio         := CASE WHEN v_req_sodio_g IS NOT NULL AND v_req_sodio_g <> 0 THEN ROUND(((COALESCE(v_ingesta_sodio, 0) / 1000) / v_req_sodio_g) * 100, 2) ELSE NULL END;

    -- 4. Realizar UPSERT en Calculo_Adecuacion_Dieta

    INSERT INTO public.Calculo_Adecuacion_Dieta (
        id_dieta, -- FK y columna de conflicto
        porc_adecuacion_calorico, porc_adec_proteinas, porc_adec_carbohidratos, porc_adec_lipidos,
        porc_adec_n3, porc_adec_vita, porc_adec_b12, porc_adec_calcio, porc_adec_hierro,
        porc_adec_selenio, porc_adec_zinc, porc_adec_potasio, porc_adec_sodio
    ) VALUES (
        p_id_dieta, 
        v_porc_adec_calorico, v_porc_adec_proteinas, v_porc_adec_carbohidratos, v_porc_adec_lipidos,
        v_porc_adec_n3, v_porc_adec_vita, v_porc_adec_b12, v_porc_adec_calcio, v_porc_adec_hierro,
        v_porc_adec_selenio, v_porc_adec_zinc, v_porc_adec_potasio, v_porc_adec_sodio
    )
    ON CONFLICT (id_dieta) DO UPDATE SET
        porc_adecuacion_calorico = EXCLUDED.porc_adecuacion_calorico,
        porc_adec_proteinas      = EXCLUDED.porc_adec_proteinas,
        porc_adec_carbohidratos  = EXCLUDED.porc_adec_carbohidratos,
        porc_adec_lipidos        = EXCLUDED.porc_adec_lipidos,
        porc_adec_n3             = EXCLUDED.porc_adec_n3,
        porc_adec_vita           = EXCLUDED.porc_adec_vita,
        porc_adec_b12            = EXCLUDED.porc_adec_b12,
        porc_adec_calcio         = EXCLUDED.porc_adec_calcio,
        porc_adec_hierro         = EXCLUDED.porc_adec_hierro,
        porc_adec_selenio        = EXCLUDED.porc_adec_selenio,
        porc_adec_zinc           = EXCLUDED.porc_adec_zinc,
        porc_adec_potasio        = EXCLUDED.porc_adec_potasio,
        porc_adec_sodio          = EXCLUDED.porc_adec_sodio

    RETURNING id_adecuacion_dieta INTO v_target_adecuacion_id;

    RAISE NOTICE 'Adecuación guardada/actualizada para id_dieta % -> id_adecuacion_dieta %', v_req_id, v_target_adecuacion_id;
    RETURN v_target_adecuacion_id;

EXCEPTION
    WHEN division_by_zero THEN
        RAISE EXCEPTION 'Error en fn_guardar_adecuacion_dieta para Paciente ID %: División por cero. Verificar que los valores de requerimientos base no sean cero. Req ID: %', p_id_paciente, COALESCE(v_req_id, -1);
    WHEN foreign_key_violation THEN
        RAISE EXCEPTION 'Error de FK al guardar adecuación para Paciente ID %. Probablemente el id_dieta % no existe o hay un problema de integridad. Detalle: %', p_id_paciente, COALESCE(v_req_id, -1), SQLERRM;
    WHEN OTHERS THEN
        RAISE EXCEPTION 'Error inesperado en fn_guardar_adecuacion_dieta para Paciente ID % (Req. ID %): %', p_id_paciente, COALESCE(v_req_id, -1), SQLERRM;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_guardar_adecuacion_dieta(integer,integer) OWNER TO postgres;
-- ddl-end --

