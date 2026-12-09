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
    WHERE c.nutricionista_id_nutricionista = p_id_nutricionista
      AND c.estado = 'Vinculado';
END;

$function$;
-- ddl-end --
ALTER FUNCTION public.fn_obtener_pacientes_por_nutricionista(integer) OWNER TO postgres;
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
BEGIN
	RETURN public.fn_calcular_kcal(p_id_paciente, p_fecha, 'mifflin', NULL);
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
    AND c.fecha_hora::date BETWEEN (clock_timestamp() AT TIME ZONE 'America/Santiago')::date AND (clock_timestamp() AT TIME ZONE 'America/Santiago')::date + INTERVAL '30 days'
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
    v_edad INTEGER;
    v_fecha_actual DATE := (clock_timestamp() AT TIME ZONE 'America/Santiago')::date; 
BEGIN
    -- Validación de parámetros obligatorios (los que no pueden ser NULL en la tabla Historial_Clinico)
    IF p_id_paciente IS NULL THEN
        RAISE EXCEPTION 'El ID del paciente (p_id_paciente) es obligatorio.';
    END IF;
    IF p_id_factor_patologico IS NULL THEN
        RAISE EXCEPTION 'El ID de factor patológico (p_id_factor_patologico) es obligatorio.';
    END IF;
    IF p_condicion_embarazo IS NULL THEN
        RAISE EXCEPTION 'La condición de embarazo (p_condicion_embarazo) es obligatoria.';
    END IF;

    -- La anamnesis nueva se copia desde paciente, que ya quedó actualizado.
    INSERT INTO public.historial_clinico (
        id_paciente,
        notas_varias,
        etapa_cambio_psicologico,
        medicamentos_actuales,
        id_actividad_fisica,
        id_factor_patologico,
        semana_gestacion,
        condicion_embarazo,
        cirugias,
        vacunas,
        diuresis,
        digestion,
        reflujo,
        acidez,
        hinchazon,
        vomitos,
        nauseas,
        cefalea,
        mareos,
        tinnitus,
        calambres,
        ansiedad,
        apetito,
        lactante,
        tipo_alimentacion,
        usa_mamadera,
        formula_lactea,
        preferencias,
        fecha
    )
    SELECT
        p_id_paciente,
        p_notas_varias,
        p_etapa_cambio_psicologico,
        p_medicamentos_actuales,
        p_id_actividad_fisica,
        p_id_factor_patologico,
        p_semana_gestacion,
        p_condicion_embarazo,
        pac.cirugias,
        pac.vacunas,
        pac.diuresis,
        pac.digestion,
        pac.reflujo,
        pac.acidez,
        pac.hinchazon,
        pac.vomitos,
        pac.nauseas,
        pac.cefalea,
        pac.mareos,
        pac.tinnitus,
        pac.calambres,
        pac.ansiedad,
        pac.apetito,
        pac.lactante,
        pac.tipo_alimentacion,
        pac.usa_mamadera,
        pac.formula_lactea,
        pac.preferencias,
        v_fecha_actual
    FROM public.paciente pac
    WHERE pac.id_paciente = p_id_paciente
    ON CONFLICT (id_paciente, fecha)
    DO UPDATE SET
        notas_varias             = EXCLUDED.notas_varias,
        etapa_cambio_psicologico = EXCLUDED.etapa_cambio_psicologico,
        medicamentos_actuales    = EXCLUDED.medicamentos_actuales,
        id_actividad_fisica      = EXCLUDED.id_actividad_fisica,
        id_factor_patologico     = EXCLUDED.id_factor_patologico,
        semana_gestacion         = EXCLUDED.semana_gestacion,
        condicion_embarazo       = EXCLUDED.condicion_embarazo,
        cirugias                 = EXCLUDED.cirugias,
        vacunas                  = EXCLUDED.vacunas,
        diuresis                 = EXCLUDED.diuresis,
        digestion                = EXCLUDED.digestion,
        reflujo                  = EXCLUDED.reflujo,
        acidez                   = EXCLUDED.acidez,
        hinchazon                = EXCLUDED.hinchazon,
        vomitos                  = EXCLUDED.vomitos,
        nauseas                  = EXCLUDED.nauseas,
        cefalea                  = EXCLUDED.cefalea,
        mareos                   = EXCLUDED.mareos,
        tinnitus                 = EXCLUDED.tinnitus,
        calambres                = EXCLUDED.calambres,
        ansiedad                 = EXCLUDED.ansiedad,
        apetito                  = EXCLUDED.apetito,
        lactante                 = EXCLUDED.lactante,
        tipo_alimentacion        = EXCLUDED.tipo_alimentacion,
        usa_mamadera             = EXCLUDED.usa_mamadera,
        formula_lactea           = EXCLUDED.formula_lactea,
        preferencias             = EXCLUDED.preferencias
   
    RETURNING id_historial_clinico INTO v_historial_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Paciente ID % no encontrado.', p_id_paciente;
    END IF;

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

-- object: public.fn_eliminar_nutricionista_por_id | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_eliminar_nutricionista_por_id(integer) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_eliminar_nutricionista_por_id (p_id_nutricionista integer)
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
    IF NOT EXISTS (
        SELECT 1 FROM nutricionista WHERE id_nutricionista = p_id_nutricionista
    ) THEN
        RAISE EXCEPTION 'No existe un nutricionista con el ID %', p_id_nutricionista;
    END IF;

    DELETE FROM cita
    WHERE nutricionista_id_nutricionista = p_id_nutricionista;

    DELETE FROM especialidad_nutricionista
    WHERE nutricionista_id_nutricionista = p_id_nutricionista;

    DELETE FROM nutricionista
    WHERE id_nutricionista = p_id_nutricionista;

    RETURN 'Nutricionista eliminado correctamente.';
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_eliminar_nutricionista_por_id(integer) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_eliminar_nutricionista | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_eliminar_nutricionista(integer) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_eliminar_nutricionista (p_id_nutricionista integer)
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
    IF NOT EXISTS (
        SELECT 1 FROM nutricionista WHERE id_nutricionista = p_id_nutricionista
    ) THEN
        RAISE EXCEPTION 'No existe un nutricionista con el ID %', p_id_nutricionista;
    END IF;

    DELETE FROM cita
    WHERE nutricionista_id_nutricionista = p_id_nutricionista;

    DELETE FROM especialidad_nutricionista
    WHERE nutricionista_id_nutricionista = p_id_nutricionista;

    DELETE FROM nutricionista
    WHERE id_nutricionista = p_id_nutricionista;

    RETURN 'Nutricionista eliminado correctamente.';
END;

$function$;
-- ddl-end --
ALTER FUNCTION public.fn_eliminar_nutricionista(integer) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_modificar_nutricionista | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_modificar_nutricionista(character varying,character varying,character varying,character varying,character varying,date,bytea,character varying) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_modificar_nutricionista (p_correo character varying, p_primer_nombre character varying DEFAULT NULL::character varying, p_segundo_nombre character varying DEFAULT NULL::character varying, p_apellido_paterno character varying DEFAULT NULL::character varying, p_apellido_materno character varying DEFAULT NULL::character varying, p_fecha_nacimiento date DEFAULT NULL::date, p_foto bytea DEFAULT NULL::bytea, p_telefono character varying DEFAULT NULL::character varying)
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
BEGIN
    -- Validar que el usuario existe
    SELECT EXISTS (SELECT 1 FROM nutricionista WHERE correo = p_correo)
    INTO existe_correo;

    IF NOT existe_correo THEN
        RAISE EXCEPTION 'Correo no registrado';
    END IF;

    -- Actualizar solo los campos proporcionados (los NULL conservan el valor actual)
    UPDATE nutricionista
    SET 
        primer_nombre     = COALESCE(p_primer_nombre, primer_nombre),
        segundo_nombre    = COALESCE(p_segundo_nombre, segundo_nombre),
        apellido_paterno  = COALESCE(p_apellido_paterno, apellido_paterno),
        apellido_materno  = COALESCE(p_apellido_materno, apellido_materno),
        fecha_nacimiento  = COALESCE(p_fecha_nacimiento, fecha_nacimiento),
        foto              = COALESCE(p_foto, foto),
        telefono          = COALESCE(p_telefono, telefono)
    WHERE correo = p_correo;
END;

$function$;
-- ddl-end --
ALTER FUNCTION public.fn_modificar_nutricionista(character varying,character varying,character varying,character varying,character varying,date,bytea,character varying) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_modificar_contrasena | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_modificar_contrasena(character varying,character varying) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_modificar_contrasena (p_correo character varying, p_contrasena_nueva character varying)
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
    -- Validar que el correo exista
    IF NOT EXISTS (SELECT 1 FROM nutricionista WHERE correo = p_correo) THEN
        RETURN 'ERROR: Correo no registrado';
    END IF;

    -- Actualizar la contraseña (la verificación de la actual se hace en la API)
    UPDATE nutricionista
    SET contrasena = p_contrasena_nueva
    WHERE correo = p_correo;

    RETURN 'Contraseña modificada exitosamente';
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_modificar_contrasena(character varying,character varying) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_modificar_contrasena_paciente | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_modificar_contrasena_paciente(integer,character varying) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_modificar_contrasena_paciente (p_id_paciente integer, p_contrasena_nueva character varying)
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
    -- Validar que el paciente exista
    IF NOT EXISTS (SELECT 1 FROM paciente WHERE id_paciente = p_id_paciente) THEN
        RAISE EXCEPTION 'Paciente no encontrado.';
    END IF;

    -- Actualizar la contraseña (la verificación de la actual se hace en la API)
    UPDATE paciente
    SET contrasena = p_contrasena_nueva
    WHERE id_paciente = p_id_paciente;

    RETURN 'Contraseña actualizada correctamente.';
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_modificar_contrasena_paciente(integer,character varying) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_eliminar_paciente_por_id | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_eliminar_paciente_por_id(integer) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_eliminar_paciente_por_id (p_id_paciente integer)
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
    -- Validar que el paciente exista
    IF NOT EXISTS (SELECT 1 FROM paciente WHERE id_paciente = p_id_paciente) THEN
        RAISE EXCEPTION 'Paciente no encontrado.';
    END IF;

    -- Eliminar al paciente (la verificación de credenciales se hace en la API)
    DELETE FROM paciente
    WHERE id_paciente = p_id_paciente;

    RETURN 'Paciente eliminado correctamente.';
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_eliminar_paciente_por_id(integer) OWNER TO postgres;
-- ddl-end --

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

-- object: public.fn_obtener_cho_t_comida_paciente | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_obtener_cho_t_comida_paciente(integer) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_obtener_cho_t_comida_paciente (p_id_paciente integer)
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
    v_cho numeric;
BEGIN
    IF p_id_paciente IS NULL THEN
        RAISE EXCEPTION 'El id de paciente es obligatorio.';
    END IF;

    SELECT ROUND(
        (dd.dieta_carbohidratos / NULLIF(COUNT(DISTINCT det.id_tiempo_comida), 0))::numeric,
        1
    )
    INTO v_cho
    FROM public.dieta_diaria dd
    JOIN public.detalle_dieta det
        ON dd.id_dieta_previa = det.dieta_diaria_id_dieta_previa
    WHERE dd.paciente_id_paciente = p_id_paciente
      AND dd.fecha = (
            SELECT MAX(dd2.fecha)
            FROM public.dieta_diaria dd2
            WHERE dd2.paciente_id_paciente = p_id_paciente
      )
    GROUP BY dd.dieta_carbohidratos;

    RETURN v_cho;
EXCEPTION
    WHEN OTHERS THEN
        RAISE EXCEPTION 'Error en fn_obtener_cho_t_comida_paciente para Paciente ID %: %', p_id_paciente, SQLERRM;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_obtener_cho_t_comida_paciente(integer) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_clasificar_hipoglicemia | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_clasificar_hipoglicemia(integer,integer,integer) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_clasificar_hipoglicemia (p_glicemia_ayuno integer, p_glicemia_2h integer, p_glicemia_casual integer)
	RETURNS character varying
	LANGUAGE plpgsql
	IMMUTABLE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$
DECLARE
    v_min integer;
BEGIN
    v_min := LEAST(
        COALESCE(p_glicemia_ayuno, 9999),
        COALESCE(p_glicemia_2h, 9999),
        COALESCE(p_glicemia_casual, 9999)
    );

    IF v_min = 9999 THEN
        RETURN NULL;
    END IF;
    IF v_min < 54 THEN
        RETURN 'severa';
    END IF;
    IF v_min BETWEEN 54 AND 69 THEN
        RETURN 'leve o moderada';
    END IF;

    RETURN 'normal';
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_clasificar_hipoglicemia(integer,integer,integer) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_sugerir_rescate_cho | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_sugerir_rescate_cho(integer) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_sugerir_rescate_cho (p_id_paciente integer)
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
    v_peso numeric;
BEGIN
    IF p_id_paciente IS NULL THEN
        RAISE EXCEPTION 'El id de paciente es obligatorio.';
    END IF;

    SELECT a.peso_kg
    INTO v_peso
    FROM public.antropometria a
    WHERE a.paciente_id_paciente = p_id_paciente
    ORDER BY a.fecha DESC
    LIMIT 1;

    IF v_peso IS NULL THEN
        RETURN 15.0;
    END IF;
    IF v_peso < 50 THEN
        RETURN 10.0;
    END IF;

    RETURN 15.0;
EXCEPTION
    WHEN OTHERS THEN
        RAISE EXCEPTION 'Error en fn_sugerir_rescate_cho para Paciente ID %: %', p_id_paciente, SQLERRM;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_sugerir_rescate_cho(integer) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_sugerir_diagnostico_diabetes | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_sugerir_diagnostico_diabetes(integer,integer,integer,numeric,boolean) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_sugerir_diagnostico_diabetes (p_glicemia_ayuno integer, p_glicemia_2h integer, p_glicemia_casual integer, p_hba1c numeric, p_sintomas_presentes boolean DEFAULT false)
	RETURNS character varying
	LANGUAGE plpgsql
	IMMUTABLE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$
BEGIN
    -- Criterio ADA 2010. El diagnóstico de DM por glicemia requiere confirmación (2x);
    -- aquí se entrega una sugerencia modificable por el nutricionista.
    IF (p_glicemia_ayuno IS NOT NULL AND p_glicemia_ayuno >= 126)
       OR (p_glicemia_2h IS NOT NULL AND p_glicemia_2h >= 200)
       OR (p_hba1c IS NOT NULL AND p_hba1c >= 6.5)
       OR (p_glicemia_casual IS NOT NULL AND p_glicemia_casual >= 200 AND COALESCE(p_sintomas_presentes, false))
    THEN
        RETURN 'Diabetes mellitus';
    END IF;

    IF p_hba1c IS NOT NULL AND p_hba1c BETWEEN 5.7 AND 6.4 THEN
        RETURN 'Alto riesgo de diabetes';
    END IF;

    IF p_glicemia_2h IS NOT NULL AND p_glicemia_2h BETWEEN 140 AND 199 THEN
        RETURN 'Intolerancia a la glucosa';
    END IF;

    IF p_glicemia_ayuno IS NOT NULL AND p_glicemia_ayuno BETWEEN 100 AND 125 THEN
        RETURN 'Glicemia alterada en ayuno';
    END IF;

    IF (p_glicemia_ayuno IS NOT NULL AND p_glicemia_ayuno < 100)
       AND (p_glicemia_2h IS NULL OR p_glicemia_2h < 140)
    THEN
        RETURN 'Glicemia normal';
    END IF;

    RETURN NULL;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_sugerir_diagnostico_diabetes(integer,integer,integer,numeric,boolean) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_calcular_metas_glicemia | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_calcular_metas_glicemia(integer) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_calcular_metas_glicemia (p_id_paciente integer)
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
    v_grupo character varying;
    v_diag character varying;
    v_fragilidad boolean;
    v_embarazo character(1);
    v_ayuno integer;
    v_post integer;
    v_bedtime integer;
    v_hba1c numeric(3,1);
    v_tir integer;
BEGIN
    IF p_id_paciente IS NULL THEN
        RAISE EXCEPTION 'El id de paciente es obligatorio.';
    END IF;

    v_grupo := public.fn_obtener_grupo_etario(p_id_paciente);

    SELECT p.condicion_embarazo
    INTO v_embarazo
    FROM public.paciente p
    WHERE p.id_paciente = p_id_paciente;

    SELECT dm.diag_diabetes, dm.fragilidad
    INTO v_diag, v_fragilidad
    FROM public.diagnosticos_medicos dm
    WHERE dm.paciente_id_paciente = p_id_paciente
    ORDER BY dm.fecha DESC
    LIMIT 1;

    IF v_grupo IN ('Escolar', 'Adolescente') THEN
        v_ayuno := 130;
        v_post := 180;
        v_bedtime := 180;
        v_hba1c := 7.5;
    ELSE
        v_ayuno := 130;
        v_post := 180;
        v_bedtime := 160;
        v_hba1c := 7.0;
    END IF;

    IF UPPER(COALESCE(v_embarazo, 'N')) = 'S' AND v_diag = 'DM1' THEN
        v_tir := 70;
    ELSIF UPPER(COALESCE(v_embarazo, 'N')) = 'S' AND (v_diag IN ('DM2', 'DM gestacional') OR v_diag IS NULL) THEN
        v_tir := 85;
    ELSIF COALESCE(v_fragilidad, false) AND v_diag IN ('DM1', 'DM2') THEN
        v_tir := 50;
    ELSIF v_diag IN ('DM1', 'DM2') THEN
        v_tir := 70;
    ELSE
        v_tir := 70;
    END IF;

    RETURN json_build_object(
        'grupo_etario', v_grupo,
        'glicemia_ayuno_meta', v_ayuno,
        'glicemia_ayuno_meta_t', v_tir,
        'glicemia_post_meta', v_post,
        'glicemia_bedtime_meta', v_bedtime,
        'hba1c_meta', v_hba1c
    );
EXCEPTION
    WHEN OTHERS THEN
        RAISE EXCEPTION 'Error en fn_calcular_metas_glicemia para Paciente ID %: %', p_id_paciente, SQLERRM;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_calcular_metas_glicemia(integer) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_calcular_bolo_wizard | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_calcular_bolo_wizard(integer,numeric,integer) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_calcular_bolo_wizard (p_id_paciente integer, p_cho_ingresados_g numeric, p_glicemia_actual integer)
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
    v_ratio numeric;
    v_fsi numeric;
    v_meta integer;
    v_n_unidades integer;
    v_bolo_cho numeric;
    v_correccion numeric;
    v_bolo_total numeric;
BEGIN
    IF p_id_paciente IS NULL OR p_cho_ingresados_g IS NULL OR p_glicemia_actual IS NULL THEN
        RAISE EXCEPTION 'Paciente, gramos de CHO y glicemia actual son obligatorios.';
    END IF;
    IF p_cho_ingresados_g < 0 THEN
        RAISE EXCEPTION 'Los gramos de CHO no pueden ser negativos.';
    END IF;

    SELECT
        COALESCE(cd.ratio_registro, cd.ratio_teorico),
        cd.sensibilidad,
        cd.glicemia_ayuno_meta,
        cd.n_unidades_dia
    INTO v_ratio, v_fsi, v_meta, v_n_unidades
    FROM public.calculos_diabetes cd
    WHERE cd.paciente_id_paciente = p_id_paciente
    ORDER BY cd.fecha DESC
    LIMIT 1;

    IF v_n_unidades IS NULL OR v_n_unidades <= 0 THEN
        RAISE EXCEPTION 'No hay n_unidades_dia vigente para Paciente ID %.', p_id_paciente;
    END IF;

    v_ratio := COALESCE(v_ratio, ROUND(500.0 / v_n_unidades, 1));
    v_fsi := COALESCE(v_fsi, ROUND(1800.0 / v_n_unidades, 1));
    v_meta := COALESCE(v_meta, 130);

    IF v_ratio <= 0 OR v_fsi <= 0 THEN
        RAISE EXCEPTION 'Ratio o sensibilidad inválidos para Paciente ID %.', p_id_paciente;
    END IF;

    v_bolo_cho := p_cho_ingresados_g / v_ratio;
    v_correccion := (p_glicemia_actual - v_meta) / v_fsi;
    v_bolo_total := GREATEST(0, v_bolo_cho + v_correccion);
    v_bolo_total := ROUND(v_bolo_total * 2, 0) / 2.0;

    RETURN json_build_object(
        'ratio', v_ratio,
        'sensibilidad', v_fsi,
        'glicemia_objetivo', v_meta,
        'bolo_cho', ROUND(v_bolo_cho, 2),
        'correccion', ROUND(v_correccion, 2),
        'bolo_prandial', v_bolo_total
    );
EXCEPTION
    WHEN OTHERS THEN
        RAISE EXCEPTION 'Error en fn_calcular_bolo_wizard para Paciente ID %: %', p_id_paciente, SQLERRM;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_calcular_bolo_wizard(integer,numeric,integer) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_obtener_calculos_diabetes | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_obtener_calculos_diabetes(integer) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_obtener_calculos_diabetes (p_id_paciente integer)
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
    v_json json;
BEGIN
    IF p_id_paciente IS NULL THEN
        RAISE EXCEPTION 'El id de paciente es obligatorio.';
    END IF;

    SELECT row_to_json(cd)
    INTO v_json
    FROM public.calculos_diabetes cd
    WHERE cd.paciente_id_paciente = p_id_paciente
    ORDER BY cd.fecha DESC
    LIMIT 1;

    IF v_json IS NULL THEN
        RETURN json_build_object('mensaje', 'No se encontraron cálculos de diabetes para este paciente.');
    END IF;

    RETURN v_json;
EXCEPTION
    WHEN OTHERS THEN
        RAISE EXCEPTION 'Error al obtener cálculos de diabetes para Paciente ID %: %', p_id_paciente, SQLERRM;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_obtener_calculos_diabetes(integer) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_obtener_registro_glicemia | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_obtener_registro_glicemia(integer) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_obtener_registro_glicemia (p_id_paciente integer)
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
    v_json json;
BEGIN
    IF p_id_paciente IS NULL THEN
        RAISE EXCEPTION 'El id de paciente es obligatorio.';
    END IF;

    SELECT json_agg(rg ORDER BY rg.fecha DESC)
    INTO v_json
    FROM public.registro_glicemia rg
    WHERE rg.paciente_id_paciente = p_id_paciente;

    IF v_json IS NULL THEN
        RETURN json_build_object('mensaje', 'No se encontraron registros de glicemia para este paciente.');
    END IF;

    RETURN v_json;
EXCEPTION
    WHEN OTHERS THEN
        RAISE EXCEPTION 'Error al obtener registro de glicemia para Paciente ID %: %', p_id_paciente, SQLERRM;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_obtener_registro_glicemia(integer) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_obtener_diagnosticos_medicos | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_obtener_diagnosticos_medicos(integer) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_obtener_diagnosticos_medicos (p_id_paciente integer)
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
    v_json json;
BEGIN
    IF p_id_paciente IS NULL THEN
        RAISE EXCEPTION 'El id de paciente es obligatorio.';
    END IF;

    SELECT row_to_json(dm)
    INTO v_json
    FROM public.diagnosticos_medicos dm
    WHERE dm.paciente_id_paciente = p_id_paciente
    ORDER BY dm.fecha DESC
    LIMIT 1;

    IF v_json IS NULL THEN
        RETURN json_build_object('mensaje', 'No se encontraron diagnósticos médicos para este paciente.');
    END IF;

    RETURN v_json;
EXCEPTION
    WHEN OTHERS THEN
        RAISE EXCEPTION 'Error al obtener diagnósticos médicos para Paciente ID %: %', p_id_paciente, SQLERRM;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_obtener_diagnosticos_medicos(integer) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_obtener_esquema_insulinoterapia | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_obtener_esquema_insulinoterapia(integer) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_obtener_esquema_insulinoterapia (p_id_paciente integer)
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
    v_json json;
    v_fecha date;
BEGIN
    IF p_id_paciente IS NULL THEN
        RAISE EXCEPTION 'El id de paciente es obligatorio.';
    END IF;

    SELECT MAX(ei.fecha)
    INTO v_fecha
    FROM public.esquema_insulinoterapia ei
    WHERE ei.paciente_id_paciente = p_id_paciente;

    SELECT json_agg(ei ORDER BY ei.horario_admin)
    INTO v_json
    FROM public.esquema_insulinoterapia ei
    WHERE ei.paciente_id_paciente = p_id_paciente
      AND ei.fecha = v_fecha;

    IF v_json IS NULL THEN
        RETURN json_build_object('mensaje', 'No se encontró esquema de insulinoterapia para este paciente.');
    END IF;

    RETURN v_json;
EXCEPTION
    WHEN OTHERS THEN
        RAISE EXCEPTION 'Error al obtener esquema de insulinoterapia para Paciente ID %: %', p_id_paciente, SQLERRM;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_obtener_esquema_insulinoterapia(integer) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_guardar_complicaciones_diabetes | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_guardar_complicaciones_diabetes(integer,boolean,boolean,boolean,boolean,boolean,boolean) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_guardar_complicaciones_diabetes (p_id_paciente integer, p_retinopatia_diabetica boolean DEFAULT false, p_neuropatia_periferica boolean DEFAULT false, p_neuropatia_autonomica boolean DEFAULT false, p_nefropatia_diabetica boolean DEFAULT false, p_enfermedad_vascular boolean DEFAULT false, p_hta_concomitante boolean DEFAULT false)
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
BEGIN
    IF p_id_paciente IS NULL THEN
        RAISE EXCEPTION 'El id de paciente es obligatorio.';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.paciente p WHERE p.id_paciente = p_id_paciente) THEN
        RAISE EXCEPTION 'Paciente ID % no encontrado.', p_id_paciente;
    END IF;

    INSERT INTO public.complicaciones_diabetes (
        paciente_id_paciente,
        retinopatia_diabetica,
        neuropatia_periferica,
        neuropatia_autonomica,
        nefropatia_diabetica,
        enfermedad_vascular,
        hta_concomitante
    ) VALUES (
        p_id_paciente,
        COALESCE(p_retinopatia_diabetica, false),
        COALESCE(p_neuropatia_periferica, false),
        COALESCE(p_neuropatia_autonomica, false),
        COALESCE(p_nefropatia_diabetica, false),
        COALESCE(p_enfermedad_vascular, false),
        COALESCE(p_hta_concomitante, false)
    )
    ON CONFLICT (paciente_id_paciente)
    DO UPDATE SET
        retinopatia_diabetica = EXCLUDED.retinopatia_diabetica,
        neuropatia_periferica = EXCLUDED.neuropatia_periferica,
        neuropatia_autonomica = EXCLUDED.neuropatia_autonomica,
        nefropatia_diabetica  = EXCLUDED.nefropatia_diabetica,
        enfermedad_vascular   = EXCLUDED.enfermedad_vascular,
        hta_concomitante      = EXCLUDED.hta_concomitante
    RETURNING id_complicaciones INTO v_id;

    RETURN v_id;
EXCEPTION
    WHEN foreign_key_violation THEN
        RAISE EXCEPTION 'Error de FK: Paciente con ID % no encontrado.', p_id_paciente;
    WHEN OTHERS THEN
        RAISE EXCEPTION 'Error inesperado en fn_guardar_complicaciones_diabetes para Paciente ID %: %',
                        p_id_paciente, SQLERRM;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_guardar_complicaciones_diabetes(integer,boolean,boolean,boolean,boolean,boolean,boolean) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_obtener_complicaciones_diabetes | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_obtener_complicaciones_diabetes(integer) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_obtener_complicaciones_diabetes (p_id_paciente integer)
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
    v_json json;
BEGIN
    IF p_id_paciente IS NULL THEN
        RAISE EXCEPTION 'El id de paciente es obligatorio.';
    END IF;

    SELECT row_to_json(cd)
    INTO v_json
    FROM public.complicaciones_diabetes cd
    WHERE cd.paciente_id_paciente = p_id_paciente;

    IF v_json IS NULL THEN
        RETURN json_build_object('mensaje', 'No se encontraron complicaciones de diabetes para este paciente.');
    END IF;

    RETURN v_json;
EXCEPTION
    WHEN OTHERS THEN
        RAISE EXCEPTION 'Error al obtener complicaciones de diabetes para Paciente ID %: %', p_id_paciente, SQLERRM;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_obtener_complicaciones_diabetes(integer) OWNER TO postgres;
-- ddl-end --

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

-- object: public.fn_eliminar_esquema_insulinoterapia | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_eliminar_esquema_insulinoterapia(integer,integer) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_eliminar_esquema_insulinoterapia (p_id_paciente integer, p_id_esquema integer)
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
BEGIN
    IF p_id_paciente IS NULL OR p_id_esquema IS NULL THEN
        RAISE EXCEPTION 'El id de paciente y el id de esquema son obligatorios.';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.paciente p WHERE p.id_paciente = p_id_paciente) THEN
        RAISE EXCEPTION 'Paciente ID % no encontrado.', p_id_paciente;
    END IF;

    DELETE FROM public.esquema_insulinoterapia ei
    WHERE ei.id_esquema_insulinoterapia = p_id_esquema
      AND ei.paciente_id_paciente = p_id_paciente
    RETURNING ei.id_esquema_insulinoterapia INTO v_id;

    IF v_id IS NULL THEN
        RAISE EXCEPTION 'No se encontró la dosis ID % para Paciente ID %.', p_id_esquema, p_id_paciente;
    END IF;

    RETURN v_id;
EXCEPTION
    WHEN OTHERS THEN
        RAISE EXCEPTION 'Error inesperado en fn_eliminar_esquema_insulinoterapia para Paciente ID %: %',
                        p_id_paciente, SQLERRM;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_eliminar_esquema_insulinoterapia(integer,integer) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_clasificar_intensidad_met | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_clasificar_intensidad_met(numeric) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_clasificar_intensidad_met (p_mets numeric)
	RETURNS character varying
	LANGUAGE plpgsql
	IMMUTABLE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$
BEGIN
    IF p_mets IS NULL THEN RETURN NULL; END IF;
    IF p_mets < 3 THEN RETURN 'leve'; END IF;
    IF p_mets < 6 THEN RETURN 'moderada'; END IF;
    RETURN 'vigorosa';
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_clasificar_intensidad_met(numeric) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_calcular_kcal_sesion | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_calcular_kcal_sesion(numeric,numeric,integer) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_calcular_kcal_sesion (p_mets numeric, p_peso_kg numeric, p_duracion_min integer)
	RETURNS numeric
	LANGUAGE plpgsql
	IMMUTABLE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$
BEGIN
    IF p_mets IS NULL OR p_peso_kg IS NULL OR p_duracion_min IS NULL THEN RETURN NULL; END IF;
    IF p_mets <= 0 OR p_peso_kg <= 0 OR p_duracion_min <= 0 THEN RETURN NULL; END IF;
    RETURN ROUND(p_mets * p_peso_kg * (p_duracion_min / 60.0), 1);
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_calcular_kcal_sesion(numeric,numeric,integer) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_estimar_1rm_epley | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_estimar_1rm_epley(numeric,integer) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_estimar_1rm_epley (p_peso_levantado numeric, p_reps_fallo integer)
	RETURNS numeric
	LANGUAGE plpgsql
	IMMUTABLE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$
BEGIN
    IF p_peso_levantado IS NULL OR p_reps_fallo IS NULL THEN RETURN NULL; END IF;
    IF p_peso_levantado <= 0 OR p_reps_fallo <= 0 THEN RETURN NULL; END IF;
    RETURN ROUND((p_peso_levantado * 0.0333 * p_reps_fallo) + p_peso_levantado, 1);
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_estimar_1rm_epley(numeric,integer) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_calcular_metas_perfil | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_calcular_metas_perfil(character varying) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_calcular_metas_perfil (p_objetivo character varying)
	RETURNS json
	LANGUAGE plpgsql
	IMMUTABLE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$
DECLARE
    v_obj character varying := lower(trim(COALESCE(p_objetivo, '')));
    v_minutos integer := 150;
    v_kcal integer := 1000;
BEGIN
    IF v_obj = 'prevencion_aumento_peso' THEN
        v_minutos := 200; v_kcal := 1600;
    ELSIF v_obj = 'baja_peso' THEN
        v_minutos := 200; v_kcal := NULL;
    ELSIF v_obj = 'mantencion' THEN
        v_minutos := 250; v_kcal := NULL;
    ELSIF v_obj = 'clinico' THEN
        v_minutos := 150; v_kcal := 1000;
    ELSIF v_obj = 'rendimiento' THEN
        v_minutos := 300; v_kcal := 2000;
    END IF;

    RETURN json_build_object(
        'minutosSemanaMeta', v_minutos,
        'kcalSemanaMeta', v_kcal,
        'pasosDiaMeta', 7000
    );
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_calcular_metas_perfil(character varying) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_inicializar_catalogo_mets | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_inicializar_catalogo_mets() CASCADE;
CREATE OR REPLACE FUNCTION public.fn_inicializar_catalogo_mets ()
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
    v_count integer := 0;
BEGIN
    INSERT INTO public.catalogo_mets (nombre_actividad, dominio, mets, intensidad) VALUES
        ('Caminata 3 km/h', 'cotidiano', 2.0, 'leve'),
        ('Caminata 5 km/h', 'aerobico', 3.5, 'moderada'),
        ('Caminata 6 km/h', 'aerobico', 5.0, 'moderada'),
        ('Carrera 8 km/h', 'aerobico', 8.0, 'vigorosa'),
        ('Ciclismo ligero', 'aerobico', 4.0, 'moderada'),
        ('Ciclismo moderado', 'aerobico', 6.0, 'vigorosa'),
        ('Natación moderada', 'aerobico', 5.8, 'moderada'),
        ('Pesas moderadas', 'fuerza', 3.0, 'moderada'),
        ('Pesas vigorosas', 'fuerza', 6.0, 'vigorosa'),
        ('Yoga / estiramientos', 'flexibilidad', 2.5, 'leve'),
        ('Ejercicios neuromotores', 'neuromotor', 3.0, 'moderada'),
        ('Ciclismo intradialisis', 'aerobico', 3.5, 'moderada')
    ON CONFLICT (nombre_actividad) DO NOTHING;

    GET DIAGNOSTICS v_count = ROW_COUNT;
    RETURN v_count;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_inicializar_catalogo_mets() OWNER TO postgres;
-- ddl-end --

-- object: public.fn_obtener_catalogo_mets | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_obtener_catalogo_mets(character varying) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_obtener_catalogo_mets (p_dominio character varying DEFAULT NULL::character varying)
	RETURNS json
	LANGUAGE plpgsql
	STABLE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$
DECLARE
    v_result json;
BEGIN
    SELECT COALESCE(json_agg(row_to_json(t) ORDER BY t.nombre_actividad), '[]'::json)
    INTO v_result
    FROM (
        SELECT cm.id_actividad_met, cm.nombre_actividad, cm.dominio, cm.mets, cm.intensidad
        FROM public.catalogo_mets cm
        WHERE p_dominio IS NULL OR cm.dominio = p_dominio
    ) t;

    RETURN json_build_object('status', 'ok', 'data', v_result);
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_obtener_catalogo_mets(character varying) OWNER TO postgres;
-- ddl-end --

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

-- object: public.fn_calcular_macros_deportiva | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_calcular_macros_deportiva(integer) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_calcular_macros_deportiva (p_id_paciente integer)
	RETURNS json
	LANGUAGE plpgsql
	STABLE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$
DECLARE
    v_prot numeric(3,2) := 1.4;
    v_cho numeric(3,2) := 4.0;
    v_perfil record;
    v_contra record;
    v_diag character varying;
BEGIN
    SELECT pd.objetivo, pd.nivel, pd.restriccion_dietetica
    INTO v_perfil
    FROM public.perfil_deportivo pd
    WHERE pd.paciente_id_paciente = p_id_paciente
    ORDER BY pd.fecha DESC
    LIMIT 1;

    SELECT ce.caquexia_grave, ce.restriccion_liquidos
    INTO v_contra
    FROM public.contraindicaciones_ejercicio ce
    WHERE ce.paciente_id_paciente = p_id_paciente;

    SELECT dm.diag_diabetes INTO v_diag
    FROM public.diagnosticos_medicos dm
    WHERE dm.paciente_id_paciente = p_id_paciente
    ORDER BY dm.fecha DESC
    LIMIT 1;

    IF COALESCE(v_contra.restriccion_liquidos, false) THEN
        v_prot := 0.7; v_cho := 4.0;
    ELSIF COALESCE(v_contra.caquexia_grave, false) THEN
        v_prot := 1.3; v_cho := 4.0;
    ELSIF COALESCE(v_perfil.objetivo, '') = 'baja_peso' THEN
        v_prot := 1.6; v_cho := 3.0;
    ELSIF COALESCE(v_perfil.nivel, '') IN ('competitivo', 'acondicionamiento')
          OR COALESCE(v_perfil.objetivo, '') = 'rendimiento' THEN
        v_prot := 1.8; v_cho := 6.0;
    END IF;

    IF COALESCE(v_perfil.restriccion_dietetica, '') IN ('low_carb', 'cetogenica') THEN
        v_cho := LEAST(v_cho, 2.0);
    END IF;

    IF v_diag IN ('DM2', 'Diabetes mellitus', 'DM1') THEN
        v_prot := GREATEST(v_prot, 1.2);
        IF v_cho > 5 THEN v_cho := 5.0; END IF;
    END IF;

    RETURN json_build_object('protGKg', v_prot, 'choGKg', v_cho);
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_calcular_macros_deportiva(integer) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_evaluar_semaforo_ejercicio | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_evaluar_semaforo_ejercicio(integer,integer,integer,integer,integer,numeric,integer,integer,numeric,boolean,boolean) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_evaluar_semaforo_ejercicio (p_id_paciente integer, p_pas integer DEFAULT NULL::integer, p_pad integer DEFAULT NULL::integer, p_glicemia integer DEFAULT NULL::integer, p_spo2 integer DEFAULT NULL::integer, p_hb numeric DEFAULT NULL::numeric, p_plaquetas integer DEFAULT NULL::integer, p_neutrofilos integer DEFAULT NULL::integer, p_temperatura numeric DEFAULT NULL::numeric, p_sintomas_agudos boolean DEFAULT false, p_usa_insulina boolean DEFAULT false)
	RETURNS json
	LANGUAGE plpgsql
	STABLE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$
DECLARE
    v_ce record;
    v_cd record;
    v_semaforo character varying := 'verde';
    v_motivos text[] := ARRAY[]::text[];
BEGIN
    SELECT * INTO v_ce
    FROM public.contraindicaciones_ejercicio ce
    WHERE ce.paciente_id_paciente = p_id_paciente;

    SELECT * INTO v_cd
    FROM public.complicaciones_diabetes cd
    WHERE cd.paciente_id_paciente = p_id_paciente;

    IF COALESCE(v_ce.angina_inestable, false) OR COALESCE(v_ce.ic_descompensada, false)
       OR COALESCE(v_ce.arritmia_descompensada, false) OR COALESCE(v_ce.estenosis_aortica_severa, false)
       OR COALESCE(v_ce.caquexia_grave, false) OR COALESCE(p_sintomas_agudos, false)
       OR (p_temperatura IS NOT NULL AND p_temperatura > 38) THEN
        v_semaforo := 'rojo';
        IF COALESCE(v_ce.angina_inestable, false) THEN v_motivos := array_append(v_motivos, 'Angina inestable'); END IF;
        IF COALESCE(v_ce.ic_descompensada, false) THEN v_motivos := array_append(v_motivos, 'IC descompensada'); END IF;
        IF COALESCE(v_ce.arritmia_descompensada, false) THEN v_motivos := array_append(v_motivos, 'Arritmia descompensada'); END IF;
        IF COALESCE(v_ce.estenosis_aortica_severa, false) THEN v_motivos := array_append(v_motivos, 'Estenosis aórtica severa'); END IF;
        IF COALESCE(v_ce.caquexia_grave, false) THEN v_motivos := array_append(v_motivos, 'Caquéxia grave'); END IF;
        IF COALESCE(p_sintomas_agudos, false) THEN v_motivos := array_append(v_motivos, 'Síntomas agudos'); END IF;
        IF p_temperatura IS NOT NULL AND p_temperatura > 38 THEN v_motivos := array_append(v_motivos, 'Fiebre > 38 °C'); END IF;
    END IF;

    IF v_semaforo <> 'rojo' THEN
        IF (p_pas IS NOT NULL AND p_pas >= 180) OR (p_pad IS NOT NULL AND p_pad >= 110)
           OR (COALESCE(v_cd.hta_concomitante, false) AND p_pas IS NOT NULL AND p_pas >= 160)
           OR (COALESCE(v_cd.hta_concomitante, false) AND p_pad IS NOT NULL AND p_pad >= 110) THEN
            v_semaforo := 'rojo';
            v_motivos := array_append(v_motivos, 'Presión arterial fuera de rango seguro');
        ELSIF COALESCE(v_ce.metastasis_osea, false) OR COALESCE(v_ce.dolor_oseo_actual, false)
              OR COALESCE(v_ce.neutropenia, false)
              OR (p_hb IS NOT NULL AND p_hb < 8)
              OR (p_plaquetas IS NOT NULL AND p_plaquetas < 50000)
              OR (p_neutrofilos IS NOT NULL AND p_neutrofilos < 500)
              OR COALESCE(v_ce.neuropatia_periferica, false) OR COALESCE(v_cd.neuropatia_periferica, false)
              OR COALESCE(v_cd.retinopatia_diabetica, false) OR COALESCE(v_cd.nefropatia_diabetica, false)
              OR COALESCE(v_cd.enfermedad_vascular, false) OR COALESCE(v_ce.estatina_mialgia, false)
              OR COALESCE(v_ce.restriccion_liquidos, false) OR COALESCE(v_ce.betabloqueador, false)
              OR (p_glicemia IS NOT NULL AND p_glicemia < 100 AND p_usa_insulina)
              OR (p_glicemia IS NOT NULL AND p_glicemia > 300)
              OR (p_spo2 IS NOT NULL AND p_spo2 < 90) THEN
            v_semaforo := 'amarillo';
            IF p_glicemia IS NOT NULL AND p_glicemia < 100 AND p_usa_insulina THEN
                v_motivos := array_append(v_motivos, 'Glicemia < 100: administrar 15 g CHO');
            END IF;
            IF p_glicemia IS NOT NULL AND p_glicemia > 300 THEN
                v_motivos := array_append(v_motivos, 'Glicemia > 300: evitar vigoroso e hidratar');
            END IF;
        END IF;
    END IF;

    RETURN json_build_object(
        'semaforo', v_semaforo,
        'motivoBloqueo', CASE WHEN array_length(v_motivos, 1) IS NULL THEN NULL ELSE array_to_string(v_motivos, '; ') END
    );
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_evaluar_semaforo_ejercicio(integer,integer,integer,integer,integer,numeric,integer,integer,numeric,boolean,boolean) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_sugerir_prescripcion_fitt | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_sugerir_prescripcion_fitt(integer,character varying) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_sugerir_prescripcion_fitt (p_id_paciente integer, p_patologia_guia character varying)
	RETURNS json
	LANGUAGE plpgsql
	STABLE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$
DECLARE
    v_pat character varying := lower(trim(COALESCE(p_patologia_guia, 'sano')));
    v_sem json;
    v_supervision boolean := false;
    v_indicaciones text;
BEGIN
    IF NOT EXISTS (SELECT 1 FROM public.paciente p WHERE p.id_paciente = p_id_paciente) THEN
        RAISE EXCEPTION 'Paciente ID % no encontrado.', p_id_paciente;
    END IF;

    v_sem := public.fn_evaluar_semaforo_ejercicio(p_id_paciente);

    IF v_pat = 'cancer' THEN
        v_supervision := true;
        v_indicaciones := 'Supervisado. Evitar impacto si metástasis ósea. Protección solar si melanoma.';
        RETURN json_build_object(
            'patologiaGuia', v_pat,
            'tipoAerobico', 'Caminata / ciclismo continuo',
            'freqAerobicoSem', 3,
            'intAerobico', '60-80% FCmax, Borg 11-15',
            'tiempoAerobicoMin', 45,
            'tipoFuerza', 'Máquinas / bandas',
            'freqFuerzaSem', 2,
            'intFuerza', '60-80% 1RM, Borg 12-15',
            'seriesReps', '2x8-15',
            'flexBalanceSem', 2,
            'supervision', v_supervision,
            'semaforo', v_sem->>'semaforo',
            'indicaciones', v_indicaciones
        );
    ELSIF v_pat IN ('cv_hta', 'cv') THEN
        RETURN json_build_object(
            'patologiaGuia', v_pat,
            'tipoAerobico', 'Caminata / ciclismo',
            'freqAerobicoSem', 4,
            'intAerobico', '40-85% VO2 o FCR',
            'tiempoAerobicoMin', 45,
            'tipoFuerza', 'Circuito moderado',
            'freqFuerzaSem', 2,
            'intFuerza', 'PSE moderado',
            'seriesReps', '2x10-12',
            'flexBalanceSem', 2,
            'supervision', false,
            'semaforo', v_sem->>'semaforo',
            'indicaciones', 'FC 10 lpm bajo umbral de isquemia. Calentamiento 10 min.'
        );
    ELSIF v_pat = 'obesidad' THEN
        RETURN json_build_object(
            'patologiaGuia', v_pat,
            'tipoAerobico', 'Caminata fraccionada',
            'freqAerobicoSem', 5,
            'intAerobico', 'Moderada, Borg 11-13',
            'tiempoAerobicoMin', 45,
            'tipoFuerza', 'Máquinas / peso corporal',
            'freqFuerzaSem', 3,
            'intFuerza', '60-70% 1RM progresivo',
            'seriesReps', '1-3x8-12',
            'flexBalanceSem', 2,
            'supervision', false,
            'semaforo', v_sem->>'semaforo',
            'indicaciones', 'Inicio paulatino. Calzado adecuado. Fraccionar sesiones.'
        );
    ELSIF v_pat = 'dm2' THEN
        RETURN json_build_object(
            'patologiaGuia', v_pat,
            'tipoAerobico', 'Caminata / ciclismo',
            'freqAerobicoSem', 5,
            'intAerobico', '150 min/sem moderado o 75 vigoroso',
            'tiempoAerobicoMin', 30,
            'tipoFuerza', 'Circuito de fuerza',
            'freqFuerzaSem', 3,
            'intFuerza', '15RM a 6-8RM',
            'seriesReps', '8-10 ejercicios',
            'flexBalanceSem', 2,
            'supervision', false,
            'semaforo', v_sem->>'semaforo',
            'indicaciones', 'Glicemia pre-ejercicio. 15 g CHO si < 100 mg/dL con insulina/secretagogo.'
        );
    ELSIF v_pat = 'erc' THEN
        v_supervision := true;
        RETURN json_build_object(
            'patologiaGuia', v_pat,
            'tipoAerobico', 'Ciclismo ligero / caminata',
            'freqAerobicoSem', 3,
            'intAerobico', 'Ligero-moderado, Borg preferido',
            'tiempoAerobicoMin', 30,
            'tipoFuerza', 'Bandas / peso corporal',
            'freqFuerzaSem', 2,
            'intFuerza', 'Submáximo',
            'seriesReps', '2x10-15',
            'flexBalanceSem', 2,
            'supervision', v_supervision,
            'semaforo', v_sem->>'semaforo',
            'indicaciones', 'Check PA/FC/Hb/glicemia/SpO2. Intradialisis 20-40 min si aplica.'
        );
    END IF;

    RETURN json_build_object(
        'patologiaGuia', 'sano',
        'tipoAerobico', 'Caminata / ciclismo',
        'freqAerobicoSem', 3,
        'intAerobico', 'Moderada, Borg 11-14',
        'tiempoAerobicoMin', 30,
        'tipoFuerza', 'Peso corporal / bandas',
        'freqFuerzaSem', 2,
        'intFuerza', 'Moderada',
        'seriesReps', '2x10-15',
        'flexBalanceSem', 2,
        'supervision', false,
        'semaforo', v_sem->>'semaforo',
        'indicaciones', 'Calentamiento 10 min y enfriamiento. Progresión gradual.'
    );
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_sugerir_prescripcion_fitt(integer,character varying) OWNER TO postgres;
-- ddl-end --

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

-- object: public.fn_obtener_perfil_deportivo | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_obtener_perfil_deportivo(integer) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_obtener_perfil_deportivo (p_id_paciente integer)
	RETURNS json
	LANGUAGE plpgsql
	STABLE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$
DECLARE
    v_row record;
BEGIN
    SELECT * INTO v_row
    FROM public.perfil_deportivo pd
    WHERE pd.paciente_id_paciente = p_id_paciente
    ORDER BY pd.fecha DESC
    LIMIT 1;

    IF NOT FOUND THEN
        RETURN json_build_object('mensaje', 'No se encontró perfil deportivo para este paciente.');
    END IF;

    RETURN row_to_json(v_row);
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_obtener_perfil_deportivo(integer) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_obtener_calculos_deportiva | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_obtener_calculos_deportiva(integer) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_obtener_calculos_deportiva (p_id_paciente integer)
	RETURNS json
	LANGUAGE plpgsql
	STABLE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$
DECLARE
    v_row record;
BEGIN
    SELECT * INTO v_row
    FROM public.calculos_deportiva cd
    WHERE cd.paciente_id_paciente = p_id_paciente
    ORDER BY cd.fecha DESC
    LIMIT 1;

    IF NOT FOUND THEN
        RETURN json_build_object('mensaje', 'No se encontraron cálculos deportivos para este paciente.');
    END IF;

    RETURN row_to_json(v_row);
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_obtener_calculos_deportiva(integer) OWNER TO postgres;
-- ddl-end --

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

-- object: public.fn_obtener_sesion_ejercicio | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_obtener_sesion_ejercicio(integer) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_obtener_sesion_ejercicio (p_id_paciente integer)
	RETURNS json
	LANGUAGE plpgsql
	STABLE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$
DECLARE
    v_result json;
BEGIN
    SELECT COALESCE(json_agg(row_to_json(t) ORDER BY t.fecha_hora DESC), '[]'::json)
    INTO v_result
    FROM (
        SELECT s.*, cm.nombre_actividad, cm.dominio, cm.intensidad AS intensidad_met
        FROM public.sesion_ejercicio s
        JOIN public.catalogo_mets cm ON cm.id_actividad_met = s.id_actividad_met
        WHERE s.paciente_id_paciente = p_id_paciente
    ) t;

    RETURN json_build_object('status', 'ok', 'data', v_result);
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_obtener_sesion_ejercicio(integer) OWNER TO postgres;
-- ddl-end --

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

-- object: public.fn_obtener_prescripcion_ejercicio | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_obtener_prescripcion_ejercicio(integer) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_obtener_prescripcion_ejercicio (p_id_paciente integer)
	RETURNS json
	LANGUAGE plpgsql
	STABLE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$
DECLARE
    v_row record;
BEGIN
    SELECT * INTO v_row
    FROM public.prescripcion_ejercicio pe
    WHERE pe.paciente_id_paciente = p_id_paciente
    ORDER BY pe.fecha DESC
    LIMIT 1;

    IF NOT FOUND THEN
        RETURN json_build_object('mensaje', 'No se encontró prescripción de ejercicio para este paciente.');
    END IF;

    RETURN row_to_json(v_row);
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_obtener_prescripcion_ejercicio(integer) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_obtener_evaluacion_capacidad_fisica | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_obtener_evaluacion_capacidad_fisica(integer) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_obtener_evaluacion_capacidad_fisica (p_id_paciente integer)
	RETURNS json
	LANGUAGE plpgsql
	STABLE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$
DECLARE
    v_result json;
BEGIN
    SELECT COALESCE(json_agg(row_to_json(t) ORDER BY t.fecha DESC), '[]'::json)
    INTO v_result
    FROM (
        SELECT * FROM public.evaluacion_capacidad_fisica e
        WHERE e.paciente_id_paciente = p_id_paciente
    ) t;

    RETURN json_build_object('status', 'ok', 'data', v_result);
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_obtener_evaluacion_capacidad_fisica(integer) OWNER TO postgres;
-- ddl-end --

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

-- object: public.fn_obtener_control_pre_ejercicio | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_obtener_control_pre_ejercicio(integer) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_obtener_control_pre_ejercicio (p_id_paciente integer)
	RETURNS json
	LANGUAGE plpgsql
	STABLE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$
DECLARE
    v_result json;
BEGIN
    SELECT COALESCE(json_agg(row_to_json(t) ORDER BY t.fecha_hora DESC), '[]'::json)
    INTO v_result
    FROM (
        SELECT * FROM public.control_pre_ejercicio c
        WHERE c.paciente_id_paciente = p_id_paciente
    ) t;

    RETURN json_build_object('status', 'ok', 'data', v_result);
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_obtener_control_pre_ejercicio(integer) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_guardar_contraindicaciones_ejercicio | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_guardar_contraindicaciones_ejercicio(integer,boolean,boolean,boolean,boolean,boolean,boolean,boolean,boolean,boolean,boolean,boolean,boolean,boolean,boolean,boolean,boolean) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_guardar_contraindicaciones_ejercicio (p_id_paciente integer, p_metastasis_osea boolean DEFAULT false, p_ostomia boolean DEFAULT false, p_neutropenia boolean DEFAULT false, p_caquexia_grave boolean DEFAULT false, p_neuropatia_periferica boolean DEFAULT false, p_angina_inestable boolean DEFAULT false, p_ic_descompensada boolean DEFAULT false, p_arritmia_descompensada boolean DEFAULT false, p_estenosis_aortica_severa boolean DEFAULT false, p_anticoagulacion boolean DEFAULT false, p_betabloqueador boolean DEFAULT false, p_diuretico boolean DEFAULT false, p_estatina_mialgia boolean DEFAULT false, p_restriccion_liquidos boolean DEFAULT false, p_dolor_oseo_actual boolean DEFAULT false, p_test_esfuerzo_indicado boolean DEFAULT false)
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
BEGIN
    IF p_id_paciente IS NULL THEN RAISE EXCEPTION 'Paciente es obligatorio.'; END IF;
    IF NOT EXISTS (SELECT 1 FROM public.paciente p WHERE p.id_paciente = p_id_paciente) THEN
        RAISE EXCEPTION 'Paciente ID % no encontrado.', p_id_paciente;
    END IF;

    INSERT INTO public.contraindicaciones_ejercicio (
        paciente_id_paciente, metastasis_osea, ostomia, neutropenia, caquexia_grave,
        neuropatia_periferica, angina_inestable, ic_descompensada, arritmia_descompensada,
        estenosis_aortica_severa, anticoagulacion, betabloqueador, diuretico,
        estatina_mialgia, restriccion_liquidos, dolor_oseo_actual, test_esfuerzo_indicado
    ) VALUES (
        p_id_paciente, COALESCE(p_metastasis_osea, false), COALESCE(p_ostomia, false),
        COALESCE(p_neutropenia, false), COALESCE(p_caquexia_grave, false),
        COALESCE(p_neuropatia_periferica, false), COALESCE(p_angina_inestable, false),
        COALESCE(p_ic_descompensada, false), COALESCE(p_arritmia_descompensada, false),
        COALESCE(p_estenosis_aortica_severa, false), COALESCE(p_anticoagulacion, false),
        COALESCE(p_betabloqueador, false), COALESCE(p_diuretico, false),
        COALESCE(p_estatina_mialgia, false), COALESCE(p_restriccion_liquidos, false),
        COALESCE(p_dolor_oseo_actual, false), COALESCE(p_test_esfuerzo_indicado, false)
    )
    ON CONFLICT (paciente_id_paciente) DO UPDATE SET
        metastasis_osea = EXCLUDED.metastasis_osea,
        ostomia = EXCLUDED.ostomia,
        neutropenia = EXCLUDED.neutropenia,
        caquexia_grave = EXCLUDED.caquexia_grave,
        neuropatia_periferica = EXCLUDED.neuropatia_periferica,
        angina_inestable = EXCLUDED.angina_inestable,
        ic_descompensada = EXCLUDED.ic_descompensada,
        arritmia_descompensada = EXCLUDED.arritmia_descompensada,
        estenosis_aortica_severa = EXCLUDED.estenosis_aortica_severa,
        anticoagulacion = EXCLUDED.anticoagulacion,
        betabloqueador = EXCLUDED.betabloqueador,
        diuretico = EXCLUDED.diuretico,
        estatina_mialgia = EXCLUDED.estatina_mialgia,
        restriccion_liquidos = EXCLUDED.restriccion_liquidos,
        dolor_oseo_actual = EXCLUDED.dolor_oseo_actual,
        test_esfuerzo_indicado = EXCLUDED.test_esfuerzo_indicado
    RETURNING id_contraindicaciones INTO v_id;

    RETURN v_id;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_guardar_contraindicaciones_ejercicio(integer,boolean,boolean,boolean,boolean,boolean,boolean,boolean,boolean,boolean,boolean,boolean,boolean,boolean,boolean,boolean,boolean) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_obtener_contraindicaciones_ejercicio | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_obtener_contraindicaciones_ejercicio(integer) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_obtener_contraindicaciones_ejercicio (p_id_paciente integer)
	RETURNS json
	LANGUAGE plpgsql
	STABLE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$
DECLARE
    v_row record;
BEGIN
    SELECT * INTO v_row
    FROM public.contraindicaciones_ejercicio ce
    WHERE ce.paciente_id_paciente = p_id_paciente;

    IF NOT FOUND THEN
        RETURN json_build_object('mensaje', 'No se encontraron contraindicaciones de ejercicio para este paciente.');
    END IF;

    RETURN row_to_json(v_row);
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_obtener_contraindicaciones_ejercicio(integer) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_guardar_encuesta | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_guardar_encuesta(integer,character varying,text[],smallint,text[],boolean,jsonb) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_guardar_encuesta (p_id_paciente integer, p_dieta character varying, p_otra_dieta text[], p_multivit smallint, p_suplemento text[], p_toma_b12 boolean, p_respuesta jsonb)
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
    v_id_sesion INTEGER;
BEGIN
    INSERT INTO sesion_encuesta
        (id_paciente, dieta, otra_dieta, multivitaminico_frecuencia, suplemento, toma_b12)
    VALUES
        (p_id_paciente, p_dieta, p_otra_dieta, p_multivit, p_suplemento, p_toma_b12)
    RETURNING id_sesion INTO v_id_sesion;

    INSERT INTO respuesta_encuesta (id_sesion, id_alimento, frecuencia)
    SELECT v_id_sesion,
           (r->>'id_alimento')::INTEGER,
           (r->>'frecuencia')::SMALLINT
    FROM jsonb_array_elements(p_respuesta) AS r;

    RETURN v_id_sesion;
END;

$function$;
-- ddl-end --
ALTER FUNCTION public.fn_guardar_encuesta(integer,character varying,text[],smallint,text[],boolean,jsonb) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_grupo_etario_pediatrico | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_grupo_etario_pediatrico(date,date,character) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_grupo_etario_pediatrico (p_fecha_nacimiento date, p_fecha date, p_sexo character)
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
    v_dias integer;
    v_meses numeric;
    v_sexo character(1);
BEGIN
    IF p_fecha_nacimiento IS NULL OR p_fecha IS NULL OR p_fecha < p_fecha_nacimiento THEN
        RETURN NULL;
    END IF;
    v_sexo := upper(p_sexo);
    v_dias := p_fecha - p_fecha_nacimiento;
    v_meses := public.fn_edad_meses_pediatria(p_fecha_nacimiento, p_fecha, NULL, false, false);
    IF v_dias <= 29 THEN
        RETURN 'recien_nacido';
    ELSIF v_meses < 12 THEN
        RETURN 'lactante_menor';
    ELSIF v_meses < 24 THEN
        RETURN 'lactante_mayor';
    ELSIF v_meses < 48 THEN
        RETURN 'preescolar_menor';
    ELSIF v_meses < 72 THEN
        RETURN 'preescolar_mayor';
    ELSIF v_meses >= 216 THEN
        RETURN 'adulto';
    ELSIF v_sexo = 'F' AND v_meses >= 96 THEN
        RETURN 'adolescente';
    ELSIF v_sexo = 'M' AND v_meses >= 120 THEN
        RETURN 'adolescente';
    ELSIF v_sexo IN ('M', 'F') AND v_meses >= 72 THEN
        RETURN 'escolar';
    END IF;
    RETURN NULL;
END;

$function$;
-- ddl-end --
ALTER FUNCTION public.fn_grupo_etario_pediatrico(date,date,character) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_talla_diana_cm | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_talla_diana_cm(character,numeric,numeric) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_talla_diana_cm (p_sexo character, p_talla_padre_cm numeric, p_talla_madre_cm numeric)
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
    v_media numeric;
    v_sexo character(1);
BEGIN
    IF p_talla_padre_cm IS NULL OR p_talla_madre_cm IS NULL THEN
        RETURN NULL;
    END IF;
    v_sexo := upper(p_sexo);
    v_media := (p_talla_padre_cm + p_talla_madre_cm) / 2;
    IF v_sexo = 'M' THEN
        RETURN ROUND(v_media + 6.5, 1);
    ELSIF v_sexo = 'F' THEN
        RETURN ROUND(v_media - 6.5, 1);
    END IF;
    RETURN NULL;
END;

$function$;
-- ddl-end --
ALTER FUNCTION public.fn_talla_diana_cm(character,numeric,numeric) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_holliday_ml | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_holliday_ml(numeric,integer) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_holliday_ml (p_peso_kg numeric, p_edad_dias integer)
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
    IF p_peso_kg IS NULL OR p_peso_kg <= 0 THEN
        RETURN NULL;
    END IF;
    IF p_edad_dias IS NOT NULL AND p_edad_dias <= 29 THEN
        RETURN ROUND(135 * p_peso_kg)::integer;
    ELSIF p_peso_kg < 10 THEN
        RETURN ROUND(100 * p_peso_kg)::integer;
    ELSIF p_peso_kg <= 20 THEN
        RETURN ROUND(1000 + 50 * (p_peso_kg - 10))::integer;
    ELSE
        RETURN ROUND(1500 + 20 * (p_peso_kg - 20))::integer;
    END IF;
END;

$function$;
-- ddl-end --
ALTER FUNCTION public.fn_holliday_ml(numeric,integer) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_z_desde_lms | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_z_desde_lms(numeric,numeric,numeric,numeric) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_z_desde_lms (p_valor numeric, p_l numeric, p_m numeric, p_s numeric)
	RETURNS numeric
	LANGUAGE plpgsql
	VOLATILE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$

BEGIN
    IF p_valor IS NULL OR p_m IS NULL OR p_s IS NULL OR p_l IS NULL OR p_m = 0 OR p_s = 0 OR p_valor <= 0 THEN
        RETURN NULL;
    END IF;
    IF p_l = 0 THEN
        RETURN ROUND((ln(p_valor / p_m) / p_s)::numeric, 2);
    END IF;
    RETURN ROUND((((power(p_valor / p_m, p_l) - 1) / (p_l * p_s)))::numeric, 2);
END;

$function$;
-- ddl-end --
ALTER FUNCTION public.fn_z_desde_lms(numeric,numeric,numeric,numeric) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_fao_polinomio_kcal | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_fao_polinomio_kcal(character,numeric) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_fao_polinomio_kcal (p_sexo character, p_peso_kg numeric)
	RETURNS numeric
	LANGUAGE plpgsql
	VOLATILE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$

BEGIN
    IF p_peso_kg IS NULL THEN
        RETURN NULL;
    END IF;
    IF upper(p_sexo) = 'M' THEN
        RETURN ROUND((310.2 + (63.3 * p_peso_kg) - (0.263 * p_peso_kg * p_peso_kg))::numeric, 1);
    ELSIF upper(p_sexo) = 'F' THEN
        RETURN ROUND((263.4 + (65.3 * p_peso_kg) - (0.454 * p_peso_kg * p_peso_kg))::numeric, 1);
    END IF;
    RETURN NULL;
END;

$function$;
-- ddl-end --
ALTER FUNCTION public.fn_fao_polinomio_kcal(character,numeric) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_schofield_kcal | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_schofield_kcal(character,numeric,numeric,numeric) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_schofield_kcal (p_sexo character, p_edad_meses numeric, p_peso_kg numeric, p_talla_cm numeric)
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
    v_anios numeric;
    v_sexo character(1);
    v_kcal numeric;
BEGIN
    IF p_peso_kg IS NULL OR p_edad_meses IS NULL THEN
        RETURN NULL;
    END IF;
    v_sexo := upper(p_sexo);
    v_anios := p_edad_meses / 12.0;
    IF p_talla_cm IS NULL THEN
        IF v_anios < 3 THEN
            v_kcal := CASE WHEN v_sexo = 'M' THEN 59.48 * p_peso_kg - 30.33 WHEN v_sexo = 'F' THEN 58.29 * p_peso_kg - 31.05 END;
        ELSIF v_anios < 10 THEN
            v_kcal := CASE WHEN v_sexo = 'M' THEN 22.7 * p_peso_kg + 505 WHEN v_sexo = 'F' THEN 20.3 * p_peso_kg + 486 END;
        ELSE
            v_kcal := CASE WHEN v_sexo = 'M' THEN 17.686 * p_peso_kg + 658.2 WHEN v_sexo = 'F' THEN 13.384 * p_peso_kg + 692.6 END;
        END IF;
    ELSE
        IF v_anios < 3 THEN
            v_kcal := CASE WHEN v_sexo = 'M' THEN 0.167 * p_peso_kg + 15.174 * p_talla_cm - 617.6 WHEN v_sexo = 'F' THEN 16.25 * p_peso_kg + 10.232 * p_talla_cm - 413.5 END;
        ELSIF v_anios < 10 THEN
            v_kcal := CASE WHEN v_sexo = 'M' THEN 19.6 * p_peso_kg + 1.303 * p_talla_cm + 414.9 WHEN v_sexo = 'F' THEN 16.97 * p_peso_kg + 1.618 * p_talla_cm + 371.2 END;
        ELSE
            v_kcal := CASE WHEN v_sexo = 'M' THEN 16.25 * p_peso_kg + 1.372 * p_talla_cm + 515.5 WHEN v_sexo = 'F' THEN 8.365 * p_peso_kg + 4.65 * p_talla_cm + 200 END;
        END IF;
    END IF;
    IF v_kcal IS NULL THEN
        RETURN NULL;
    END IF;
    RETURN ROUND(v_kcal, 1);
END;

$function$;
-- ddl-end --
ALTER FUNCTION public.fn_schofield_kcal(character,numeric,numeric,numeric) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_tmb_fao1985_kcal | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_tmb_fao1985_kcal(character,numeric,numeric) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_tmb_fao1985_kcal (p_sexo character, p_edad_meses numeric, p_peso_kg numeric)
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
    v_anios numeric;
    v_sexo character(1);
    v_kcal numeric;
BEGIN
    IF p_peso_kg IS NULL OR p_edad_meses IS NULL THEN
        RETURN NULL;
    END IF;
    v_sexo := upper(p_sexo);
    v_anios := p_edad_meses / 12.0;
    IF v_anios < 3 THEN
        v_kcal := CASE WHEN v_sexo = 'M' THEN 60.9 * p_peso_kg - 54 WHEN v_sexo = 'F' THEN 61 * p_peso_kg - 51 END;
    ELSIF v_anios < 10 THEN
        v_kcal := CASE WHEN v_sexo = 'M' THEN 22.7 * p_peso_kg + 495 WHEN v_sexo = 'F' THEN 22.5 * p_peso_kg + 499 END;
    ELSE
        v_kcal := CASE WHEN v_sexo = 'M' THEN 17.5 * p_peso_kg + 651 WHEN v_sexo = 'F' THEN 12.2 * p_peso_kg + 746 END;
    END IF;
    IF v_kcal IS NULL THEN
        RETURN NULL;
    END IF;
    RETURN ROUND(v_kcal, 1);
END;

$function$;
-- ddl-end --
ALTER FUNCTION public.fn_tmb_fao1985_kcal(character,numeric,numeric) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_kcal_kg_pediatria | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_kcal_kg_pediatria(character,numeric,character varying) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_kcal_kg_pediatria (p_sexo character, p_edad_meses numeric, p_actividad character varying)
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
    v_sexo character(1);
    v_act varchar(12);
    v_kcal numeric;
BEGIN
    v_sexo := upper(p_sexo);
    v_act := lower(COALESCE(p_actividad, 'moderada'));
    IF v_act = 'vigorosa' THEN
        v_act := 'intensa';
    END IF;
    IF p_edad_meses < 72 THEN
        v_act := 'moderada';
    END IF;
    IF v_sexo NOT IN ('M', 'F') OR p_edad_meses IS NULL OR v_act NOT IN ('leve', 'moderada', 'intensa') THEN
        RETURN NULL;
    END IF;
    SELECT c.kcal_kg INTO v_kcal
    FROM public.catalogo_kcal_edad c
    WHERE c.sexo = v_sexo
      AND c.actividad = v_act
      AND p_edad_meses >= c.edad_desde_meses
      AND p_edad_meses < c.edad_hasta_meses;
    IF FOUND THEN
        RETURN v_kcal;
    END IF;
    IF v_act = 'moderada' OR (p_edad_meses >= 72 AND p_edad_meses < 132) THEN
        RETURN NULL;
    END IF;
    SELECT c.kcal_kg * CASE WHEN v_act = 'leve' THEN 0.85 ELSE 1.15 END
    INTO v_kcal
    FROM public.catalogo_kcal_edad c
    WHERE c.sexo = v_sexo
      AND c.actividad = 'moderada'
      AND p_edad_meses >= c.edad_desde_meses
      AND p_edad_meses < c.edad_hasta_meses;
    RETURN ROUND(v_kcal, 1);
END;

$function$;
-- ddl-end --
ALTER FUNCTION public.fn_kcal_kg_pediatria(character,numeric,character varying) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_costo_crecimiento_kcal | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_costo_crecimiento_kcal(character,numeric,numeric) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_costo_crecimiento_kcal (p_sexo character, p_edad_meses numeric, p_ganancia_g_dia numeric)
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
    v_deposito integer;
BEGIN
    IF p_edad_meses IS NULL OR p_edad_meses >= 216 THEN
        RETURN 0;
    END IF;
    IF p_ganancia_g_dia IS NOT NULL THEN
        IF p_edad_meses < 3 THEN
            RETURN ROUND(p_ganancia_g_dia * 6, 1);
        END IF;
        RETURN ROUND(p_ganancia_g_dia * 2, 1);
    END IF;
    IF p_edad_meses < 12 THEN
        SELECT c.deposito_kcal INTO v_deposito
        FROM public.catalogo_kcal_edad c
        WHERE c.sexo = upper(p_sexo)
          AND c.actividad = 'moderada'
          AND p_edad_meses >= c.edad_desde_meses
          AND p_edad_meses < c.edad_hasta_meses;
        RETURN COALESCE(v_deposito, 0);
    END IF;
    RETURN 0;
END;

$function$;
-- ddl-end --
ALTER FUNCTION public.fn_costo_crecimiento_kcal(character,numeric,numeric) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_factor_actividad_pediatria | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_factor_actividad_pediatria(character,numeric,character varying) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_factor_actividad_pediatria (p_sexo character, p_edad_meses numeric, p_actividad character varying)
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
    v_mod numeric;
    v_act numeric;
BEGIN
    IF p_edad_meses IS NULL OR p_edad_meses < 12 OR lower(COALESCE(p_actividad, 'moderada')) = 'moderada' THEN
        RETURN 1;
    END IF;
    v_mod := public.fn_kcal_kg_pediatria(p_sexo, p_edad_meses, 'moderada');
    v_act := public.fn_kcal_kg_pediatria(p_sexo, p_edad_meses, p_actividad);
    IF v_mod IS NULL OR v_mod = 0 OR v_act IS NULL THEN
        IF lower(p_actividad) = 'leve' THEN
            RETURN 0.85;
        ELSIF lower(p_actividad) IN ('vigorosa', 'intensa') THEN
            RETURN 1.15;
        END IF;
        RETURN 1;
    END IF;
    RETURN ROUND(v_act / v_mod, 4);
END;

$function$;
-- ddl-end --
ALTER FUNCTION public.fn_factor_actividad_pediatria(character,numeric,character varying) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_clasificar_pc_pediatria | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_clasificar_pc_pediatria(numeric) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_clasificar_pc_pediatria (p_z numeric)
	RETURNS character varying
	LANGUAGE plpgsql
	VOLATILE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$

BEGIN
    IF p_z IS NULL THEN
        RETURN NULL;
    END IF;
    IF p_z <= -2 THEN RETURN 'bajo'; END IF;
    IF p_z >= 2 THEN RETURN 'alto'; END IF;
    RETURN 'adecuado';
END;

$function$;
-- ddl-end --
ALTER FUNCTION public.fn_clasificar_pc_pediatria(numeric) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_buscar_lms | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_buscar_lms(character varying,character varying,character,integer) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_buscar_lms (IN p_referente character varying, IN p_indicador character varying, IN p_sexo character, IN p_clave integer)
	RETURNS TABLE (l numeric, m numeric, s numeric)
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
    SELECT t.l, t.m, t.s
    FROM public.lms_oms t
    WHERE t.referente = p_referente
      AND t.indicador = p_indicador
      AND t.sexo = upper(p_sexo)
      AND t.edad_dias <= p_clave
    ORDER BY t.edad_dias DESC
    LIMIT 1;
END;

$function$;
-- ddl-end --
ALTER FUNCTION public.fn_buscar_lms(character varying,character varying,character,integer) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_micro_pediatria | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_micro_pediatria(character varying,character varying,character) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_micro_pediatria (p_nutriente character varying, p_tramo character varying, p_sexo character)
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
    v_valor numeric;
BEGIN
    SELECT m.valor INTO v_valor
    FROM public.catalogo_micro_pediatria m
    WHERE m.nutriente = p_nutriente
      AND m.tramo = p_tramo
      AND m.sexo IN (upper(p_sexo), 'A')
    ORDER BY CASE WHEN m.sexo = upper(p_sexo) THEN 0 ELSE 1 END
    LIMIT 1;
    RETURN v_valor;
END;

$function$;
-- ddl-end --
ALTER FUNCTION public.fn_micro_pediatria(character varying,character varying,character) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_tramo_micro_pediatria | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_tramo_micro_pediatria(numeric) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_tramo_micro_pediatria (p_edad_meses numeric)
	RETURNS character varying
	LANGUAGE plpgsql
	VOLATILE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$

BEGIN
    IF p_edad_meses IS NULL OR p_edad_meses < 0 THEN
        RETURN NULL;
    ELSIF p_edad_meses < 6 THEN
        RETURN '0_6m';
    ELSIF p_edad_meses < 12 THEN
        RETURN '7_12m';
    ELSIF p_edad_meses < 48 THEN
        RETURN '1_3a';
    ELSIF p_edad_meses < 108 THEN
        RETURN '4_8a';
    ELSIF p_edad_meses < 168 THEN
        RETURN '9_13a';
    ELSE
        RETURN '14_18a';
    END IF;
END;

$function$;
-- ddl-end --
ALTER FUNCTION public.fn_tramo_micro_pediatria(numeric) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_edad_biologica_pediatria | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_edad_biologica_pediatria(character,smallint,smallint,boolean,date,date) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_edad_biologica_pediatria (p_sexo character, p_estadio_mama smallint, p_estadio_genital smallint, p_menarquia boolean, p_fecha_menarquia date, p_fecha date)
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
    v_sexo character(1);
    v_meses integer;
    v_desde integer;
BEGIN
    v_sexo := upper(p_sexo);
    IF v_sexo = 'F' THEN
        IF COALESCE(p_menarquia, false) AND p_fecha_menarquia IS NOT NULL AND p_fecha IS NOT NULL AND p_fecha >= p_fecha_menarquia THEN
            v_desde := (EXTRACT(YEAR FROM age(p_fecha, p_fecha_menarquia)) * 12 + EXTRACT(MONTH FROM age(p_fecha, p_fecha_menarquia)))::integer;
            RETURN 152 + GREATEST(v_desde, 0);
        ELSIF p_estadio_mama = 5 OR (p_estadio_mama = 4 AND COALESCE(p_menarquia, false)) THEN
            RETURN 152;
        ELSIF p_estadio_mama = 4 THEN
            RETURN 144;
        ELSIF p_estadio_mama = 3 THEN
            RETURN 132;
        ELSIF p_estadio_mama = 2 THEN
            RETURN 126;
        END IF;
        RETURN NULL;
    ELSIF v_sexo = 'M' THEN
        v_meses := CASE p_estadio_genital WHEN 2 THEN 144 WHEN 3 THEN 150 WHEN 4 THEN 162 WHEN 5 THEN 174 ELSE NULL END;
        RETURN v_meses;
    END IF;
    RETURN NULL;
END;

$function$;
-- ddl-end --
ALTER FUNCTION public.fn_edad_biologica_pediatria(character,smallint,smallint,boolean,date,date) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_sugerir_suplemento_pediatrico | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_sugerir_suplemento_pediatrico(character varying,numeric,numeric,integer,numeric,boolean,integer,character,numeric) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_sugerir_suplemento_pediatrico (p_tipo_alimentacion character varying, p_edad_cronologica_meses numeric, p_edad_corregida_meses numeric, p_edad_dias integer, p_edad_gestacional_sem numeric, p_prematuro boolean, p_peso_nacimiento_g integer, p_condicion_embarazo character, p_semana_gestacion numeric)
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
    v_lineas text[] := ARRAY[]::text[];
    v_extremo boolean;
    v_corrige boolean;
    v_meses_ref numeric;
    v_fila record;
    v_codigos text[] := ARRAY[]::text[];
BEGIN
    v_extremo := COALESCE(p_prematuro, false) AND (COALESCE(p_edad_gestacional_sem, 99) < 32 OR COALESCE(p_peso_nacimiento_g, 99999) < 1500);
    v_corrige := COALESCE(p_prematuro, false) AND p_edad_corregida_meses IS NOT NULL
        AND COALESCE(p_edad_cronologica_meses, 0) < public.fn_meses_correccion_pediatria(p_edad_gestacional_sem);
    v_meses_ref := CASE WHEN v_corrige THEN p_edad_corregida_meses ELSE p_edad_cronologica_meses END;
    IF v_meses_ref IS NOT NULL AND v_meses_ref < 12 THEN
        v_codigos := array_append(v_codigos, 'vitd_primer_ano');
    END IF;
    IF COALESCE(p_prematuro, false) AND p_tipo_alimentacion IN ('formula', 'mixta') THEN
        v_codigos := array_append(v_codigos, CASE WHEN v_extremo THEN 'hierro_pm_extremo' ELSE 'hierro_pm_mod_tardio' END);
    ELSIF p_tipo_alimentacion = 'lme' AND v_meses_ref >= 4 AND v_meses_ref < 12 THEN
        v_codigos := array_append(v_codigos, 'hierro_lme');
    END IF;
    IF p_edad_dias IS NOT NULL AND p_edad_dias <= 29 THEN
        v_codigos := array_append(v_codigos, 'vitk_rn');
    END IF;
    IF upper(COALESCE(p_condicion_embarazo, 'N')) = 'S' THEN
        v_codigos := array_append(v_codigos, 'folico_embarazo');
        v_codigos := array_append(v_codigos, 'vitd_embarazo');
        IF p_semana_gestacion IS NOT NULL AND p_semana_gestacion >= 16 THEN
            v_codigos := array_append(v_codigos, 'hierro_embarazo');
        END IF;
        IF p_semana_gestacion IS NOT NULL AND p_semana_gestacion >= 13 THEN
            v_codigos := array_append(v_codigos, 'calcio_embarazo');
        END IF;
    END IF;
    FOR v_fila IN
        SELECT s.suplemento, s.dosis, s.ventana
        FROM public.catalogo_suplemento_etario s
        WHERE s.codigo = ANY (v_codigos)
        ORDER BY s.orden
    LOOP
        v_lineas := array_append(v_lineas, (v_fila.suplemento || ': ' || v_fila.dosis || '. ' || v_fila.ventana));
    END LOOP;
    IF upper(COALESCE(p_condicion_embarazo, 'N')) = 'S' AND p_semana_gestacion IS NOT NULL AND p_semana_gestacion >= 28 THEN
        v_lineas := array_append(v_lineas, 'Vacuna dTp acelular desde las 28 semanas.');
    END IF;
    RETURN NULLIF(array_to_string(v_lineas, E'\n'), '');
END;

$function$;
-- ddl-end --
ALTER FUNCTION public.fn_sugerir_suplemento_pediatrico(character varying,numeric,numeric,integer,numeric,boolean,integer,character,numeric) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_aplicar_antropometria_pediatria | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_aplicar_antropometria_pediatria(integer,date,numeric,character varying,character varying) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_aplicar_antropometria_pediatria (p_id_paciente integer, p_fecha date, p_perimetro_cefalico_cm numeric DEFAULT NULL::numeric, p_posicion_talla character varying DEFAULT NULL::character varying, p_referente character varying DEFAULT NULL::character varying)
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
    v_sexo character(1);
    v_nac date;
    v_eg numeric;
    v_prem boolean := false;
    v_padre numeric;
    v_madre numeric;
    v_peso numeric;
    v_talla numeric;
    v_pc numeric;
    v_cintura numeric;
    v_pos varchar(12);
    v_meses_cron numeric;
    v_meses_corr numeric;
    v_meses numeric;
    v_dias integer;
    v_dias07 integer;
    v_eb integer;
    v_usa_eb boolean := false;
    v_ref varchar(12);
    v_ref_curva varchar(12);
    v_ind_pt varchar(12);
    v_l numeric;
    v_m numeric;
    v_s numeric;
    v_z_pe numeric;
    v_z_te numeric;
    v_z_pt numeric;
    v_z_imc numeric;
    v_z_pc numeric;
    v_zc_pe numeric;
    v_zc_te numeric;
    v_zc_pt numeric;
    v_zc_imc numeric;
    v_zc_pc numeric;
    v_z_te_otra numeric;
    v_imc numeric;
    v_ict numeric;
    v_clasif_talla varchar(30);
    v_clasif_peso varchar(40);
    v_clasif_pe varchar(30);
    v_clasif_pt varchar(30);
    v_clasif_pc varchar(20);
    v_clasif_cintura varchar(30);
    v_clasif_ict varchar(30);
    v_dni varchar(40);
    v_p75 numeric;
    v_p90 numeric;
    v_diana numeric;
    v_canal varchar(12);
    v_prev6_talla numeric;
    v_prev6_peso numeric;
    v_prev12_talla numeric;
    v_prev record;
    v_meses_prev numeric;
    v_cambios text[] := ARRAY[]::text[];
    v_delta6 numeric;
    v_delta12 numeric;
    v_dpeso integer;
    v_pubertad boolean := false;
    v_alarmas text[] := ARRAY[]::text[];
    v_inc record;
    v_mes smallint;
    v_existe integer;
BEGIN
    IF p_id_paciente IS NULL OR p_fecha IS NULL THEN
        RAISE EXCEPTION 'Paciente y fecha son obligatorios.';
    END IF;
    SELECT p.sexo, p.fecha_nacimiento INTO v_sexo, v_nac
    FROM public.paciente p WHERE p.id_paciente = p_id_paciente;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Paciente ID % no encontrado.', p_id_paciente;
    END IF;
    v_sexo := upper(v_sexo);
    SELECT a.peso_kg, a.talla_cm, a.perimetro_cefalico_cm, a.posicion_talla, a.circunferencia_cintura_cm
    INTO v_peso, v_talla, v_pc, v_pos, v_cintura
    FROM public.antropometria a
    WHERE a.paciente_id_paciente = p_id_paciente AND a.fecha = p_fecha;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'No hay antropometría para el paciente % en %.', p_id_paciente, p_fecha;
    END IF;
    SELECT pf.edad_gestacional_sem, pf.prematuro, pf.talla_padre_cm, pf.talla_madre_cm
    INTO v_eg, v_prem, v_padre, v_madre
    FROM public.perfil_pediatrico pf
    WHERE pf.paciente_id_paciente = p_id_paciente;
    v_prem := COALESCE(v_prem, false);
    IF p_perimetro_cefalico_cm IS NOT NULL THEN
        v_pc := p_perimetro_cefalico_cm;
    END IF;
    v_meses_cron := public.fn_edad_meses_pediatria(v_nac, p_fecha, NULL, false, false);
    v_meses_corr := public.fn_edad_meses_pediatria(v_nac, p_fecha, v_eg, v_prem, true);
    v_meses := v_meses_corr;
    SELECT m.edad_biologica_meses INTO v_eb
    FROM public.maduracion_puberal m
    WHERE m.paciente_id_paciente = p_id_paciente AND m.fecha <= p_fecha
    ORDER BY m.fecha DESC
    LIMIT 1;
    SELECT (COALESCE(m.estadio_mama, 1) >= 2 OR COALESCE(m.estadio_genital, 1) >= 2 OR COALESCE(m.menarquia, false))
    INTO v_pubertad
    FROM public.maduracion_puberal m
    WHERE m.paciente_id_paciente = p_id_paciente AND m.fecha <= p_fecha
    ORDER BY m.fecha DESC
    LIMIT 1;
    v_pubertad := COALESCE(v_pubertad, false);
    IF v_eb IS NOT NULL AND v_meses_cron IS NOT NULL AND abs(v_meses_cron - v_eb) > 12 THEN
        v_usa_eb := true;
        v_meses := v_eb;
        v_z_te_otra := NULL;
    END IF;
    v_dias := ROUND(floor(COALESCE(v_meses, 0)) * 30.4375)::integer;
    v_dias07 := GREATEST(v_dias, 1857);
    IF p_posicion_talla IS NOT NULL THEN
        v_pos := p_posicion_talla;
    ELSIF v_pos IS NULL THEN
        v_pos := CASE WHEN COALESCE(v_meses, 0) < 24 THEN 'decubito' ELSE 'bipedo' END;
    END IF;
    UPDATE public.antropometria
    SET perimetro_cefalico_cm = v_pc, posicion_talla = v_pos
    WHERE paciente_id_paciente = p_id_paciente AND fecha = p_fecha;
    v_ref := p_referente;
    IF v_ref IS NULL THEN
        v_ref := CASE WHEN COALESCE(v_meses, 0) < 60 THEN 'oms_2006' ELSE 'oms_2007' END;
    END IF;
    v_ref_curva := CASE WHEN v_ref = 'cdc_nchs' THEN v_ref WHEN COALESCE(v_meses, 0) < 60 THEN 'oms_2006' ELSE 'oms_2007' END;
    IF v_peso IS NOT NULL AND v_meses IS NOT NULL AND v_meses < 121 THEN
        IF v_meses < 60 THEN
            SELECT f.l, f.m, f.s INTO v_l, v_m, v_s FROM public.fn_buscar_lms('oms_2006', 'pe', v_sexo, v_dias) f;
        ELSE
            SELECT f.l, f.m, f.s INTO v_l, v_m, v_s FROM public.fn_buscar_lms('oms_2007', 'pe', v_sexo, v_dias07) f;
        END IF;
        v_z_pe := public.fn_z_tabla_lms(v_peso, v_l, v_m, v_s);
        v_zc_pe := public.fn_z_corte_lms(v_peso, v_l, v_m, v_s);
    END IF;
    IF v_talla IS NOT NULL AND v_ref <> 'cdc_nchs' THEN
        IF v_ref_curva = 'oms_2006' THEN
            SELECT f.l, f.m, f.s INTO v_l, v_m, v_s FROM public.fn_buscar_lms('oms_2006', 'te', v_sexo, v_dias) f;
            v_z_te := public.fn_z_tabla_lms(v_talla, v_l, v_m, v_s);
        ELSE
            SELECT f.l, f.m, f.s INTO v_l, v_m, v_s FROM public.fn_buscar_lms('oms_2007', 'te', v_sexo, v_dias07) f;
            v_z_te := public.fn_z_desde_lms(v_talla, v_l, v_m, v_s);
        END IF;
        v_zc_te := public.fn_z_corte_lms(v_talla, v_l, v_m, v_s);
    END IF;
    IF v_usa_eb AND v_talla IS NOT NULL THEN
        SELECT f.l, f.m, f.s INTO v_l, v_m, v_s FROM public.fn_buscar_lms(CASE WHEN v_meses_cron < 60 THEN 'oms_2006' ELSE 'oms_2007' END, 'te', v_sexo, GREATEST(ROUND(floor(v_meses_cron) * 30.4375)::integer, CASE WHEN v_meses_cron < 60 THEN 0 ELSE 1857 END)) f;
        v_z_te_otra := public.fn_z_desde_lms(v_talla, v_l, v_m, v_s);
    END IF;
    IF v_peso IS NOT NULL AND v_talla IS NOT NULL AND v_meses IS NOT NULL AND v_meses < 72 THEN
        v_ind_pt := CASE WHEN v_meses < 24 THEN 'pl' ELSE 'pt' END;
        IF (v_ind_pt = 'pl' AND v_talla BETWEEN 45 AND 110) OR (v_ind_pt = 'pt' AND v_talla BETWEEN 65 AND 120) THEN
            SELECT f.l, f.m, f.s INTO v_l, v_m, v_s FROM public.fn_buscar_lms('oms_2006', v_ind_pt, v_sexo, (ROUND(v_talla * 2) * 5)::integer) f;
            v_z_pt := public.fn_z_tabla_lms(v_peso, v_l, v_m, v_s);
            v_zc_pt := public.fn_z_corte_lms(v_peso, v_l, v_m, v_s);
        END IF;
    END IF;
    IF v_peso IS NOT NULL AND v_talla IS NOT NULL AND v_talla > 0 THEN
        v_imc := ROUND((v_peso / power(v_talla / 100.0, 2))::numeric, 2);
    END IF;
    IF v_imc IS NOT NULL AND COALESCE(v_meses, 0) >= 60 AND v_ref <> 'cdc_nchs' THEN
        SELECT f.l, f.m, f.s INTO v_l, v_m, v_s FROM public.fn_buscar_lms('oms_2007', 'imc', v_sexo, v_dias07) f;
        v_z_imc := public.fn_z_desde_lms(v_imc, v_l, v_m, v_s);
        v_zc_imc := public.fn_z_corte_lms(v_imc, v_l, v_m, v_s);
    END IF;
    IF v_pc IS NOT NULL AND COALESCE(v_meses, 99) < 36 THEN
        SELECT f.l, f.m, f.s INTO v_l, v_m, v_s FROM public.fn_buscar_lms('oms_2006', 'pc', v_sexo, v_dias) f;
        v_z_pc := public.fn_z_tabla_lms(v_pc, v_l, v_m, v_s);
        v_zc_pc := public.fn_z_corte_lms(v_pc, v_l, v_m, v_s);
    END IF;
    v_clasif_talla := public.fn_clasificar_talla_pediatria(v_zc_te, v_meses);
    v_clasif_pe := public.fn_clasificar_peso_edad_pediatria(v_zc_pe, v_meses);
    v_clasif_pt := public.fn_clasificar_peso_talla_pediatria(v_zc_pt, v_meses);
    v_clasif_peso := CASE WHEN COALESCE(v_meses, 0) >= 72 THEN public.fn_clasificar_peso_pediatria(v_zc_imc) ELSE NULL END;
    v_clasif_pc := public.fn_clasificar_pc_pediatria(v_zc_pc);
    v_dni := public.fn_clasificar_dni_pediatria(v_meses, v_zc_pe, v_zc_pt, v_zc_te, v_zc_imc);
    IF v_cintura IS NOT NULL AND v_cintura > 0 AND v_meses_cron >= 60 AND v_sexo IN ('M', 'F') THEN
        SELECT c.p75, c.p90 INTO v_p75, v_p90
        FROM public.catalogo_cintura_pediatria c
        WHERE c.sexo = v_sexo AND c.edad_anios = LEAST(floor(v_meses_cron / 12), 18);
        IF v_p75 IS NOT NULL AND v_p90 IS NOT NULL THEN
            v_clasif_cintura := CASE WHEN v_cintura < v_p75 THEN 'normal' WHEN v_cintura < v_p90 THEN 'riesgo' ELSE 'obesidad_abdominal' END;
        END IF;
        IF v_talla IS NOT NULL AND v_talla > 0 THEN
            v_ict := ROUND(v_cintura / v_talla, 2);
            v_clasif_ict := CASE WHEN v_cintura / v_talla > 0.55 THEN 'riesgo_cardiometabolico' ELSE 'normal' END;
        END IF;
    END IF;
    v_diana := public.fn_talla_diana_cm(v_sexo, v_padre, v_madre);
    v_canal := public.fn_canal_talla_pediatria(v_z_te);
    SELECT a.talla_cm, a.peso_kg
    INTO v_prev6_talla, v_prev6_peso
    FROM public.antropometria a
    WHERE a.paciente_id_paciente = p_id_paciente
      AND a.fecha < p_fecha
      AND (p_fecha - a.fecha) BETWEEN 120 AND 240
    ORDER BY abs((p_fecha - a.fecha) - 183)
    LIMIT 1;
    SELECT a.talla_cm INTO v_prev12_talla
    FROM public.antropometria a
    WHERE a.paciente_id_paciente = p_id_paciente
      AND a.fecha < p_fecha
      AND (p_fecha - a.fecha) BETWEEN 300 AND 430
    ORDER BY abs((p_fecha - a.fecha) - 365)
    LIMIT 1;
    SELECT ca.antropometria_fecha AS fecha, ca.edad_meses_usada, ca.imc, ca.clasif_talla, ca.clasif_peso, ca.clasif_peso_edad
    INTO v_prev
    FROM public.calculo_antropometria ca
    WHERE ca.antropometria_id_paciente = p_id_paciente
      AND ca.antropometria_fecha < p_fecha
    ORDER BY ca.antropometria_fecha DESC
    LIMIT 1;
    IF v_prev6_talla IS NOT NULL AND v_talla IS NOT NULL THEN
        v_delta6 := ROUND(v_talla - v_prev6_talla, 1);
    END IF;
    IF v_prev6_peso IS NOT NULL AND v_peso IS NOT NULL THEN
        v_dpeso := ROUND((v_peso - v_prev6_peso) * 1000)::integer;
    END IF;
    IF v_prev12_talla IS NOT NULL AND v_talla IS NOT NULL THEN
        v_delta12 := ROUND(v_talla - v_prev12_talla, 1);
    END IF;
    IF v_ref = 'cdc_nchs' THEN
        v_alarmas := array_append(v_alarmas, 'Referente cdc_nchs: los cortes por percentil se leen en la ficha. Este calculador no trae coeficientes CDC.');
    ELSIF v_z_te IS NULL AND v_talla IS NOT NULL THEN
        v_alarmas := array_append(v_alarmas, 'Sin coeficientes LMS cargados: el z de talla queda pendiente.');
    END IF;
    IF COALESCE(v_meses, 0) >= 60 THEN
        IF v_prev.fecha IS NOT NULL AND COALESCE(v_prev.edad_meses_usada, 0) >= 60 THEN
            IF v_prev.clasif_talla IS NOT NULL AND v_clasif_talla IS NOT NULL AND v_prev.clasif_talla <> v_clasif_talla THEN
                v_cambios := array_append(v_cambios, 'talla/edad');
            END IF;
            IF v_prev.clasif_peso IS NOT NULL AND v_clasif_peso IS NOT NULL AND v_prev.clasif_peso <> v_clasif_peso THEN
                v_cambios := array_append(v_cambios, 'IMC/edad');
            END IF;
            IF v_prev.clasif_peso_edad IS NOT NULL AND v_clasif_pe IS NOT NULL AND v_prev.clasif_peso_edad <> v_clasif_pe THEN
                v_cambios := array_append(v_cambios, 'peso/edad');
            END IF;
            IF array_length(v_cambios, 1) > 0 THEN
                v_alarmas := array_append(v_alarmas, ('Cambio de clasificación de ' || array_to_string(v_cambios, ', ') || ' respecto del control del ' || to_char(v_prev.fecha, 'DD-MM-YYYY') || '.'));
            END IF;
        END IF;
        IF v_z_te IS NOT NULL AND v_z_te <= -1 AND v_z_te > -2 THEN
            v_alarmas := array_append(v_alarmas, 'T/E entre -1 y -2 DE.');
        END IF;
        IF v_diana IS NOT NULL THEN
            v_alarmas := array_append(v_alarmas, ('Contrastar la talla actual con la talla diana de ' || v_diana::text || ' cm. No hay un margen en cm publicado.'));
        END IF;
        IF v_delta6 IS NOT NULL AND v_delta6 < 2.5 THEN
            v_alarmas := array_append(v_alarmas, 'Incremento de talla menor a 2,5 cm en 6 meses.');
        END IF;
        IF v_delta12 IS NOT NULL AND v_delta12 < 5 THEN
            v_alarmas := array_append(v_alarmas, 'Incremento de talla menor a 5 cm en 12 meses.');
        END IF;
        IF NOT v_pubertad AND v_delta6 IS NOT NULL AND v_delta6 > 3.5 THEN
            v_alarmas := array_append(v_alarmas, 'Incremento de talla mayor a 3,5 cm en 6 meses en edad prepuberal.');
        END IF;
    END IF;
    IF v_prev.fecha IS NOT NULL AND v_imc IS NOT NULL AND v_prev.imc IS NOT NULL AND COALESCE(v_meses_cron, 0) > 60 THEN
        v_meses_prev := public.fn_edad_meses_pediatria(v_prev.fecha, p_fecha, NULL, false, false);
        IF v_meses_prev <= 6 AND abs(v_imc - v_prev.imc) >= 1.5 THEN
            v_alarmas := array_append(v_alarmas, ('El IMC cambia ' || replace(ROUND(v_imc - v_prev.imc, 1)::text, '.', ',') || ' puntos desde el control del ' || to_char(v_prev.fecha, 'DD-MM-YYYY') || ', en 6 meses o menos.'));
        END IF;
    END IF;
    IF (v_sexo = 'F' AND COALESCE(v_meses_cron, 0) >= 96) OR (v_sexo = 'M' AND COALESCE(v_meses_cron, 0) >= 120) THEN
        IF v_pubertad AND v_delta6 IS NOT NULL AND v_delta6 < 3 THEN
            v_alarmas := array_append(v_alarmas, 'Con pubertad iniciada, la estatura sube menos de 3 cm en 6 meses.');
        END IF;
        IF NOT v_pubertad AND v_delta6 IS NOT NULL AND v_delta6 < 2 THEN
            v_alarmas := array_append(v_alarmas, 'Sin inicio puberal, la estatura sube menos de 2 cm en 6 meses.');
        END IF;
    END IF;
    IF v_usa_eb THEN
        v_alarmas := array_append(v_alarmas, ('La edad biológica difiere más de 12 meses de la cronológica. El z guardado usa la edad biológica'
            || COALESCE('. z talla con edad cronológica: ' || v_z_te_otra::text, '') || '.'));
    END IF;
    IF COALESCE(v_meses, 99) < 12 AND v_sexo IN ('M', 'F') THEN
        v_mes := LEAST(12, GREATEST(1, floor(COALESCE(v_meses, 0))::smallint + 1));
        SELECT i.peso_g, i.talla_cm INTO v_inc
        FROM public.catalogo_incremento_oms i
        WHERE i.sexo = v_sexo AND i.mes = v_mes;
        IF FOUND THEN
            v_alarmas := array_append(v_alarmas, ('Referencia OMS del mes ' || v_mes::text || ': ' || v_inc.peso_g::text || ' g y ' || v_inc.talla_cm::text || ' cm. Es el incremento mensual, no un corte de alarma.'));
        END IF;
    END IF;
    SELECT id_calculos_antropometria INTO v_existe
    FROM public.calculo_antropometria
    WHERE antropometria_id_paciente = p_id_paciente AND antropometria_fecha = p_fecha;
    IF FOUND THEN
        UPDATE public.calculo_antropometria SET
            edad_meses_usada = ROUND(v_meses, 1),
            referente = v_ref,
            z_peso_edad = v_z_pe,
            z_talla_edad = v_z_te,
            z_peso_talla = v_z_pt,
            z_imc_edad = v_z_imc,
            z_pc_edad = v_z_pc,
            clasif_talla = v_clasif_talla,
            clasif_peso = v_clasif_peso,
            clasif_peso_edad = v_clasif_pe,
            clasif_peso_talla = v_clasif_pt,
            clasif_pc = v_clasif_pc,
            dni = v_dni,
            clasif_cintura = v_clasif_cintura,
            clasif_cintura_talla = v_clasif_ict,
            talla_diana_cm = v_diana,
            delta_talla_6m_cm = v_delta6,
            delta_talla_12m_cm = v_delta12,
            delta_peso_6m_g = v_dpeso,
            canal_talla = v_canal,
            alarma_estatural = NULLIF(array_to_string(v_alarmas, ' '), ''),
            imc = COALESCE(imc, v_imc),
            indice_cintura_talla = COALESCE(indice_cintura_talla, v_ict)
        WHERE antropometria_id_paciente = p_id_paciente AND antropometria_fecha = p_fecha;
    ELSE
        INSERT INTO public.calculo_antropometria (
            antropometria_fecha, antropometria_id_paciente, imc, indice_cintura_talla, edad_meses_usada, referente,
            z_peso_edad, z_talla_edad, z_peso_talla, z_imc_edad, z_pc_edad,
            clasif_talla, clasif_peso, clasif_peso_edad, clasif_peso_talla, clasif_pc, dni,
            clasif_cintura, clasif_cintura_talla, talla_diana_cm,
            delta_talla_6m_cm, delta_talla_12m_cm, delta_peso_6m_g, canal_talla, alarma_estatural
        ) VALUES (
            p_fecha, p_id_paciente, v_imc, v_ict, ROUND(v_meses, 1), v_ref,
            v_z_pe, v_z_te, v_z_pt, v_z_imc, v_z_pc,
            v_clasif_talla, v_clasif_peso, v_clasif_pe, v_clasif_pt, v_clasif_pc, v_dni,
            v_clasif_cintura, v_clasif_ict, v_diana,
            v_delta6, v_delta12, v_dpeso, v_canal,
            NULLIF(array_to_string(v_alarmas, ' '), '')
        );
    END IF;
END;

$function$;
-- ddl-end --
ALTER FUNCTION public.fn_aplicar_antropometria_pediatria(integer,date,numeric,character varying,character varying) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_guardar_prescripcion_formula | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_guardar_prescripcion_formula(integer,date,character varying,numeric,smallint,text,boolean) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_guardar_prescripcion_formula (p_id_paciente integer, p_fecha date, p_tipo_formula character varying, p_kcal_100ml numeric, p_tomas_dia smallint DEFAULT NULL::smallint, p_preparacion text DEFAULT NULL::text, p_indicacion_medica boolean DEFAULT false)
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
    v_kcal integer;
    v_vol integer;
    v_toma integer;
BEGIN
    IF p_id_paciente IS NULL OR p_fecha IS NULL OR p_tipo_formula IS NULL OR p_kcal_100ml IS NULL OR p_kcal_100ml <= 0 THEN
        RAISE EXCEPTION 'Paciente, fecha, tipo de fórmula y kcal/100 ml son obligatorios.';
    END IF;
    SELECT c.requerimiento_kcal INTO v_kcal
    FROM public.calculos_pediatria c
    WHERE c.paciente_id_paciente = p_id_paciente AND c.fecha = p_fecha;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Primero hay que guardar el requerimiento pediátrico de esa fecha.';
    END IF;
    v_vol := ROUND(v_kcal / p_kcal_100ml * 100)::integer;
    IF p_tomas_dia IS NOT NULL AND p_tomas_dia > 0 THEN
        v_toma := ROUND(v_vol::numeric / p_tomas_dia)::integer;
    END IF;
    INSERT INTO public.prescripcion_formula (
        paciente_id_paciente, fecha, tipo_formula, kcal_100ml, volumen_dia_ml, tomas_dia, volumen_toma_ml, preparacion, indicacion_medica
    ) VALUES (
        p_id_paciente, p_fecha, p_tipo_formula, p_kcal_100ml, v_vol, p_tomas_dia, v_toma, p_preparacion, COALESCE(p_indicacion_medica, false)
    )
    ON CONFLICT (paciente_id_paciente, fecha) DO UPDATE SET
        tipo_formula = EXCLUDED.tipo_formula,
        kcal_100ml = EXCLUDED.kcal_100ml,
        volumen_dia_ml = EXCLUDED.volumen_dia_ml,
        tomas_dia = EXCLUDED.tomas_dia,
        volumen_toma_ml = EXCLUDED.volumen_toma_ml,
        preparacion = EXCLUDED.preparacion,
        indicacion_medica = EXCLUDED.indicacion_medica;
    RETURN v_vol;
END;

$function$;
-- ddl-end --
ALTER FUNCTION public.fn_guardar_prescripcion_formula(integer,date,character varying,numeric,smallint,text,boolean) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_clasificar_madurador_pediatria | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_clasificar_madurador_pediatria(integer,numeric,smallint,boolean,date,date) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_clasificar_madurador_pediatria (p_id_paciente integer, p_edad_cronologica_meses numeric, p_grado_tanner smallint, p_menarquia boolean, p_fecha_menarquia date, p_fecha_nacimiento date)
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
    v_sexo character(1);
    v_eb integer;
    v_umbral integer;
    v_delta numeric;
    v_edad_menarquia numeric;
    v_hay_menarquia boolean;
BEGIN
    SELECT upper(p.sexo) INTO v_sexo
    FROM public.paciente p
    WHERE p.id_paciente = p_id_paciente;
    IF NOT FOUND OR v_sexo NOT IN ('M', 'F') THEN
        RETURN NULL;
    END IF;

    v_hay_menarquia := COALESCE(p_menarquia, false) OR p_fecha_menarquia IS NOT NULL;

    -- La menarquia solo clasifica a las mujeres.
    IF v_sexo = 'F' AND p_fecha_menarquia IS NOT NULL AND p_fecha_nacimiento IS NOT NULL AND p_fecha_menarquia >= p_fecha_nacimiento THEN
        v_edad_menarquia := public.fn_edad_meses_pediatria(p_fecha_nacimiento, p_fecha_menarquia, NULL, false, false) / 12.0;
        IF v_edad_menarquia < 10 THEN RETURN 'precoz'; END IF;
        IF v_edad_menarquia > 14 THEN RETURN 'retrasado'; END IF;
        IF v_edad_menarquia >= 13 THEN RETURN 'tardio'; END IF;
    END IF;

    IF p_grado_tanner IS NULL OR p_grado_tanner NOT BETWEEN 1 AND 5 OR p_edad_cronologica_meses IS NULL THEN
        RETURN NULL;
    END IF;

    -- Edades del resumen de práctica. Grado 1 es un límite superior, no una edad puntual.
    IF v_sexo = 'F' THEN
        v_umbral := 126;
        v_eb := CASE p_grado_tanner
            WHEN 2 THEN 126
            WHEN 3 THEN 132
            WHEN 4 THEN CASE WHEN v_hay_menarquia THEN 152 ELSE 144 END
            WHEN 5 THEN 152
            ELSE NULL
        END;
    ELSE
        v_umbral := 144;
        v_eb := CASE p_grado_tanner
            WHEN 2 THEN 144
            WHEN 3 THEN 150
            WHEN 4 THEN 162
            WHEN 5 THEN 174
            ELSE NULL
        END;
    END IF;

    IF p_grado_tanner = 1 THEN
        IF p_edad_cronologica_meses < v_umbral THEN
            RETURN 'normal';
        END IF;
        v_delta := v_umbral - p_edad_cronologica_meses;
    ELSE
        v_delta := v_eb - p_edad_cronologica_meses;
    END IF;

    IF abs(v_delta) <= 12 THEN RETURN 'normal'; END IF;
    IF v_delta > 24 THEN RETURN 'precoz'; END IF;
    IF v_delta > 12 THEN RETURN 'temprano'; END IF;
    IF v_delta < -24 THEN RETURN 'retrasado'; END IF;
    IF v_delta < -12 THEN RETURN 'tardio'; END IF;
    RETURN 'normal';
END;

$function$;
-- ddl-end --
ALTER FUNCTION public.fn_clasificar_madurador_pediatria(integer,numeric,smallint,boolean,date,date) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_guardar_maduracion_puberal | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_guardar_maduracion_puberal(integer,date,smallint,smallint,smallint,boolean,date,smallint) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_guardar_maduracion_puberal (p_id_paciente integer, p_fecha date, p_estadio_mama smallint, p_estadio_genital smallint, p_estadio_vello smallint, p_menarquia boolean, p_fecha_menarquia date, p_grado_tanner smallint)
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
    v_sexo character(1);
    v_nac date;
    v_eb integer;
    v_ec numeric;
    v_grado smallint;
    v_clasif varchar(20);
BEGIN
    IF p_id_paciente IS NULL OR p_fecha IS NULL THEN
        RAISE EXCEPTION 'Paciente y fecha son obligatorios.';
    END IF;
    SELECT p.sexo, p.fecha_nacimiento INTO v_sexo, v_nac
    FROM public.paciente p WHERE p.id_paciente = p_id_paciente;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Paciente ID % no encontrado.', p_id_paciente;
    END IF;
    IF upper(COALESCE(v_sexo, '')) = 'M' THEN
        p_estadio_mama := NULL;
        p_menarquia := NULL;
        p_fecha_menarquia := NULL;
    END IF;
    v_grado := p_grado_tanner;
    IF v_grado IS NULL THEN
        v_grado := CASE WHEN upper(COALESCE(v_sexo, '')) = 'M' THEN p_estadio_genital ELSE p_estadio_mama END;
    END IF;
    v_eb := public.fn_edad_biologica_pediatria(v_sexo, p_estadio_mama, p_estadio_genital, p_menarquia, p_fecha_menarquia, p_fecha);
    v_ec := public.fn_edad_meses_pediatria(v_nac, p_fecha, NULL, false, false);
    v_clasif := public.fn_clasificar_madurador_pediatria(p_id_paciente, v_ec, v_grado, p_menarquia, p_fecha_menarquia, v_nac);
    INSERT INTO public.maduracion_puberal (
        paciente_id_paciente, fecha, estadio_mama, estadio_genital, estadio_vello, grado_tanner,
        menarquia, fecha_menarquia, edad_biologica_meses, clasif_madurador
    ) VALUES (
        p_id_paciente, p_fecha, p_estadio_mama, p_estadio_genital, p_estadio_vello, v_grado,
        p_menarquia, p_fecha_menarquia, v_eb, v_clasif
    )
    ON CONFLICT (paciente_id_paciente, fecha) DO UPDATE SET
        estadio_mama = EXCLUDED.estadio_mama,
        estadio_genital = EXCLUDED.estadio_genital,
        estadio_vello = EXCLUDED.estadio_vello,
        grado_tanner = EXCLUDED.grado_tanner,
        menarquia = EXCLUDED.menarquia,
        fecha_menarquia = EXCLUDED.fecha_menarquia,
        edad_biologica_meses = EXCLUDED.edad_biologica_meses,
        clasif_madurador = EXCLUDED.clasif_madurador;
END;

$function$;
-- ddl-end --
ALTER FUNCTION public.fn_guardar_maduracion_puberal(integer,date,smallint,smallint,smallint,boolean,date,smallint) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_peso_ideal_hamwi | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_peso_ideal_hamwi(character,numeric) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_peso_ideal_hamwi (p_sexo character, p_talla_cm numeric)
	RETURNS numeric
	LANGUAGE plpgsql
	STABLE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$
DECLARE
	v_pulg numeric;
BEGIN
	IF p_talla_cm IS NULL OR p_talla_cm <= 0 OR upper(COALESCE(p_sexo, '')) NOT IN ('M', 'F') THEN
		RETURN NULL;
	END IF;
	v_pulg := p_talla_cm / 2.54;
	IF upper(p_sexo) = 'M' THEN
		RETURN ROUND(48 + 2.3 * (v_pulg - 60), 1);
	END IF;
	RETURN ROUND(45.5 + 2.3 * (v_pulg - 60), 1);
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_peso_ideal_hamwi(character,numeric) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_obtener_perfil_renal | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_obtener_perfil_renal(integer) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_obtener_perfil_renal (p_id_paciente integer)
	RETURNS json
	LANGUAGE plpgsql
	STABLE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$
DECLARE
	v_json json;
BEGIN
	SELECT row_to_json(pr) INTO v_json
	FROM public.perfil_renal pr
	WHERE pr.paciente_id_paciente = p_id_paciente
	ORDER BY pr.fecha DESC
	LIMIT 1;
	IF v_json IS NULL THEN
		RETURN json_build_object('mensaje', 'No se encontró perfil renal para este paciente.');
	END IF;
	RETURN v_json;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_obtener_perfil_renal(integer) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_guardar_laboratorio_renal | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_guardar_laboratorio_renal(integer,date,numeric,numeric,numeric,numeric,numeric,numeric,numeric,numeric,integer,numeric,numeric,integer,integer,numeric,integer) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_guardar_laboratorio_renal (p_id_paciente integer, p_fecha date, p_creatinina_mg_dl numeric DEFAULT NULL::numeric, p_egfr_ml_min numeric DEFAULT NULL::numeric, p_urea_mg_dl numeric DEFAULT NULL::numeric, p_albumina_g_dl numeric DEFAULT NULL::numeric, p_sodio_meq_l numeric DEFAULT NULL::numeric, p_potasio_meq_l numeric DEFAULT NULL::numeric, p_fosforo_mg_dl numeric DEFAULT NULL::numeric, p_calcio_mg_dl numeric DEFAULT NULL::numeric, p_pth_pg_ml integer DEFAULT NULL::integer, p_bicarbonato_meq_l numeric DEFAULT NULL::numeric, p_hemoglobina_g_dl numeric DEFAULT NULL::numeric, p_proteinuria_mg_dia integer DEFAULT NULL::integer, p_microalbuminuria_mg integer DEFAULT NULL::integer, p_hba1c_pct numeric DEFAULT NULL::numeric, p_ldl_mg_dl integer DEFAULT NULL::integer)
	RETURNS void
	LANGUAGE plpgsql
	VOLATILE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$
BEGIN
	IF p_id_paciente IS NULL OR p_fecha IS NULL THEN
		RAISE EXCEPTION 'Paciente y fecha son obligatorios.';
	END IF;
	IF NOT EXISTS (SELECT 1 FROM public.paciente p WHERE p.id_paciente = p_id_paciente) THEN
		RAISE EXCEPTION 'Paciente ID % no encontrado.', p_id_paciente;
	END IF;
	INSERT INTO public.laboratorio_renal (
		paciente_id_paciente, fecha, creatinina_mg_dl, egfr_ml_min, urea_mg_dl, albumina_g_dl,
		sodio_meq_l, potasio_meq_l, fosforo_mg_dl, calcio_mg_dl, pth_pg_ml, bicarbonato_meq_l,
		hemoglobina_g_dl, proteinuria_mg_dia, microalbuminuria_mg, hba1c_pct, ldl_mg_dl
	) VALUES (
		p_id_paciente, p_fecha, p_creatinina_mg_dl, p_egfr_ml_min, p_urea_mg_dl, p_albumina_g_dl,
		p_sodio_meq_l, p_potasio_meq_l, p_fosforo_mg_dl, p_calcio_mg_dl, p_pth_pg_ml, p_bicarbonato_meq_l,
		p_hemoglobina_g_dl, p_proteinuria_mg_dia, p_microalbuminuria_mg, p_hba1c_pct, p_ldl_mg_dl
	)
	ON CONFLICT (paciente_id_paciente, fecha) DO UPDATE SET
		creatinina_mg_dl = EXCLUDED.creatinina_mg_dl,
		egfr_ml_min = EXCLUDED.egfr_ml_min,
		urea_mg_dl = EXCLUDED.urea_mg_dl,
		albumina_g_dl = EXCLUDED.albumina_g_dl,
		sodio_meq_l = EXCLUDED.sodio_meq_l,
		potasio_meq_l = EXCLUDED.potasio_meq_l,
		fosforo_mg_dl = EXCLUDED.fosforo_mg_dl,
		calcio_mg_dl = EXCLUDED.calcio_mg_dl,
		pth_pg_ml = EXCLUDED.pth_pg_ml,
		bicarbonato_meq_l = EXCLUDED.bicarbonato_meq_l,
		hemoglobina_g_dl = EXCLUDED.hemoglobina_g_dl,
		proteinuria_mg_dia = EXCLUDED.proteinuria_mg_dia,
		microalbuminuria_mg = EXCLUDED.microalbuminuria_mg,
		hba1c_pct = EXCLUDED.hba1c_pct,
		ldl_mg_dl = EXCLUDED.ldl_mg_dl;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_guardar_laboratorio_renal(integer,date,numeric,numeric,numeric,numeric,numeric,numeric,numeric,numeric,integer,numeric,numeric,integer,integer,numeric,integer) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_obtener_laboratorio_renal | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_obtener_laboratorio_renal(integer) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_obtener_laboratorio_renal (p_id_paciente integer)
	RETURNS json
	LANGUAGE sql
	STABLE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$
	SELECT COALESCE(json_agg(row_to_json(l) ORDER BY l.fecha DESC), '[]'::json)
	FROM public.laboratorio_renal l
	WHERE l.paciente_id_paciente = p_id_paciente;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_obtener_laboratorio_renal(integer) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_obtener_evaluacion_nutricional_renal | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_obtener_evaluacion_nutricional_renal(integer) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_obtener_evaluacion_nutricional_renal (p_id_paciente integer)
	RETURNS json
	LANGUAGE sql
	STABLE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$
	SELECT COALESCE(json_agg(row_to_json(x) ORDER BY x.fecha DESC), '[]'::json)
	FROM (
		SELECT e.paciente_id_paciente, e.fecha, e.peso_usado_kg, e.tipo_peso_usado,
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
		WHERE e.paciente_id_paciente = p_id_paciente
	) x;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_obtener_evaluacion_nutricional_renal(integer) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_guardar_control_peso_dialisis | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_guardar_control_peso_dialisis(integer,date,numeric,numeric,numeric,integer,character varying,text) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_guardar_control_peso_dialisis (p_id_paciente integer, p_fecha date, p_peso_pre_hd_kg numeric DEFAULT NULL::numeric, p_peso_post_hd_kg numeric DEFAULT NULL::numeric, p_peso_seco_kg numeric DEFAULT NULL::numeric, p_ultrafiltracion_ml integer DEFAULT NULL::integer, p_adherencia_liquidos character varying DEFAULT NULL::character varying, p_observaciones text DEFAULT NULL::text)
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
	v_seco numeric;
	v_idwg numeric;
BEGIN
	IF p_id_paciente IS NULL OR p_fecha IS NULL THEN
		RAISE EXCEPTION 'Paciente y fecha son obligatorios.';
	END IF;
	v_seco := p_peso_seco_kg;
	IF v_seco IS NULL THEN
		SELECT pr.peso_seco_kg INTO v_seco
		FROM public.perfil_renal pr
		WHERE pr.paciente_id_paciente = p_id_paciente AND pr.fecha <= p_fecha
		ORDER BY pr.fecha DESC
		LIMIT 1;
	END IF;
	IF p_peso_pre_hd_kg IS NOT NULL AND v_seco IS NOT NULL THEN
		v_idwg := ROUND(p_peso_pre_hd_kg - v_seco, 2);
	END IF;
	INSERT INTO public.control_peso_dialisis (
		paciente_id_paciente, fecha, peso_pre_hd_kg, peso_post_hd_kg, peso_seco_kg,
		idwg_kg, ultrafiltracion_ml, adherencia_liquidos, observaciones
	) VALUES (
		p_id_paciente, p_fecha, p_peso_pre_hd_kg, p_peso_post_hd_kg, v_seco,
		v_idwg, p_ultrafiltracion_ml, p_adherencia_liquidos, p_observaciones
	)
	ON CONFLICT (paciente_id_paciente, fecha) DO UPDATE SET
		peso_pre_hd_kg = EXCLUDED.peso_pre_hd_kg,
		peso_post_hd_kg = EXCLUDED.peso_post_hd_kg,
		peso_seco_kg = EXCLUDED.peso_seco_kg,
		idwg_kg = EXCLUDED.idwg_kg,
		ultrafiltracion_ml = EXCLUDED.ultrafiltracion_ml,
		adherencia_liquidos = EXCLUDED.adherencia_liquidos,
		observaciones = EXCLUDED.observaciones;
	RETURN v_idwg;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_guardar_control_peso_dialisis(integer,date,numeric,numeric,numeric,integer,character varying,text) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_obtener_control_peso_dialisis | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_obtener_control_peso_dialisis(integer) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_obtener_control_peso_dialisis (p_id_paciente integer)
	RETURNS json
	LANGUAGE sql
	STABLE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$
	SELECT COALESCE(json_agg(row_to_json(c) ORDER BY c.fecha DESC), '[]'::json)
	FROM public.control_peso_dialisis c
	WHERE c.paciente_id_paciente = p_id_paciente;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_obtener_control_peso_dialisis(integer) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_guardar_bano_peritoneal | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_guardar_bano_peritoneal(integer,date,smallint,integer,numeric,numeric,character varying) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_guardar_bano_peritoneal (p_id_paciente integer, p_fecha date, p_orden smallint, p_volumen_ml integer, p_dextrosa_pct numeric, p_glucosa_bano_g numeric DEFAULT NULL::numeric, p_tipo_bano character varying DEFAULT 'dpca'::character varying)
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
	v_g numeric;
	v_g_litro numeric;
BEGIN
	IF p_id_paciente IS NULL OR p_fecha IS NULL OR p_orden IS NULL OR p_volumen_ml IS NULL OR p_dextrosa_pct IS NULL THEN
		RAISE EXCEPTION 'Paciente, fecha, orden, volumen y dextrosa son obligatorios.';
	END IF;
	v_g := p_glucosa_bano_g;
	IF v_g IS NULL THEN
		v_g_litro := CASE ROUND(p_dextrosa_pct, 2)
			WHEN 1.50 THEN 13.6
			WHEN 2.50 THEN 19.6
			WHEN 4.25 THEN 37
			ELSE ROUND(p_dextrosa_pct * 10 * 0.91, 1)
		END;
		v_g := ROUND(v_g_litro * p_volumen_ml / 1000.0, 1);
	END IF;
	INSERT INTO public.bano_peritoneal (
		paciente_id_paciente, fecha, orden, volumen_ml, dextrosa_pct, glucosa_bano_g, tipo_bano
	) VALUES (
		p_id_paciente, p_fecha, p_orden, p_volumen_ml, p_dextrosa_pct, v_g, lower(COALESCE(p_tipo_bano, 'dpca'))
	)
	ON CONFLICT (paciente_id_paciente, fecha, orden) DO UPDATE SET
		volumen_ml = EXCLUDED.volumen_ml,
		dextrosa_pct = EXCLUDED.dextrosa_pct,
		glucosa_bano_g = EXCLUDED.glucosa_bano_g,
		tipo_bano = EXCLUDED.tipo_bano;
	RETURN v_g;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_guardar_bano_peritoneal(integer,date,smallint,integer,numeric,numeric,character varying) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_obtener_banos_peritoneales | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_obtener_banos_peritoneales(integer,date) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_obtener_banos_peritoneales (p_id_paciente integer, p_fecha date DEFAULT NULL::date)
	RETURNS json
	LANGUAGE sql
	STABLE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$
	SELECT COALESCE(json_agg(row_to_json(b) ORDER BY b.fecha DESC, b.orden), '[]'::json)
	FROM public.bano_peritoneal b
	WHERE b.paciente_id_paciente = p_id_paciente
	  AND (p_fecha IS NULL OR b.fecha = p_fecha);
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_obtener_banos_peritoneales(integer,date) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_glucosa_absorbida_pd | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_glucosa_absorbida_pd(integer,date,numeric) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_glucosa_absorbida_pd (p_id_paciente integer, p_fecha date, p_factor_absorcion numeric)
	RETURNS numeric
	LANGUAGE sql
	STABLE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$
	SELECT ROUND(COALESCE(SUM(b.glucosa_bano_g), 0) * COALESCE(p_factor_absorcion, 0), 1)
	FROM public.bano_peritoneal b
	WHERE b.paciente_id_paciente = p_id_paciente
	  AND b.fecha = p_fecha;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_glucosa_absorbida_pd(integer,date,numeric) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_guardar_calculos_renal | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_guardar_calculos_renal(integer,date,numeric,numeric,character varying,numeric,numeric,numeric,integer,integer,integer,smallint) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_guardar_calculos_renal (p_id_paciente integer, p_fecha date, p_kcal_kg numeric DEFAULT NULL::numeric, p_prot_g_kg numeric DEFAULT NULL::numeric, p_esquema_proteina character varying DEFAULT NULL::character varying, p_factor_fosforo numeric DEFAULT 14, p_factor_absorcion numeric DEFAULT NULL::numeric, p_pct_lipidos numeric DEFAULT 30, p_sodio_mg integer DEFAULT NULL::integer, p_potasio_mg integer DEFAULT NULL::integer, p_liquidos_ml integer DEFAULT NULL::integer, p_pct_avb smallint DEFAULT 60)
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
	v_sexo character(1);
	v_talla numeric;
	v_peso_antro numeric;
	v_perfil public.perfil_renal%ROWTYPE;
	v_lab public.laboratorio_renal%ROWTYPE;
	v_esquema varchar(30);
	v_peso numeric;
	v_kcal_kg numeric;
	v_prot_kg numeric;
	v_kcal integer;
	v_prot numeric;
	v_lip numeric;
	v_cho numeric;
	v_cho_absorbido numeric := 0;
	v_factor_abs numeric;
	v_fosforo integer;
	v_sodio integer;
	v_potasio integer;
	v_liquidos integer;
	v_umbral numeric;
	v_alertas text := '';
	v_imc numeric;
	v_pct_lip numeric;
	v_avb smallint;
	v_fecha_req date;
	v_cho_total numeric;
	v_diag_diabetes character varying(30);
	v_tiene_dm boolean := false;
BEGIN
	IF p_id_paciente IS NULL OR p_fecha IS NULL THEN
		RAISE EXCEPTION 'Paciente y fecha son obligatorios.';
	END IF;
	IF p_factor_fosforo IS NOT NULL AND (p_factor_fosforo < 12 OR p_factor_fosforo > 16) THEN
		RAISE EXCEPTION 'El factor de fósforo debe estar entre 12 y 16 mg por gramo de proteína.';
	END IF;
	SELECT p.sexo INTO v_sexo FROM public.paciente p WHERE p.id_paciente = p_id_paciente;
	IF NOT FOUND THEN
		RAISE EXCEPTION 'Paciente ID % no encontrado.', p_id_paciente;
	END IF;
	SELECT a.peso_kg, a.talla_cm INTO v_peso_antro, v_talla
	FROM public.antropometria a
	WHERE a.paciente_id_paciente = p_id_paciente AND a.fecha <= p_fecha
	ORDER BY a.fecha DESC
	LIMIT 1;
	SELECT * INTO v_perfil
	FROM public.perfil_renal pr
	WHERE pr.paciente_id_paciente = p_id_paciente AND pr.fecha <= p_fecha
	ORDER BY pr.fecha DESC
	LIMIT 1;
	IF v_perfil.paciente_id_paciente IS NULL THEN
		RAISE EXCEPTION 'Primero hay que guardar el perfil renal.';
	END IF;
	SELECT dm.diag_diabetes INTO v_diag_diabetes
	FROM public.diagnosticos_medicos dm
	WHERE dm.paciente_id_paciente = p_id_paciente AND dm.fecha <= p_fecha
	ORDER BY dm.fecha DESC
	LIMIT 1;
	v_tiene_dm := v_diag_diabetes IN ('Diabetes Mellitus tipo 1', 'Diabetes Mellitus tipo 2', 'Diabetes gestacional');
	SELECT * INTO v_lab
	FROM public.laboratorio_renal l
	WHERE l.paciente_id_paciente = p_id_paciente AND l.fecha <= p_fecha
	ORDER BY l.fecha DESC
	LIMIT 1;

	v_esquema := lower(p_esquema_proteina);
	IF v_esquema IS NULL THEN
		IF v_perfil.modalidad_tratamiento = 'predialisis' AND (v_perfil.estadio_kdigo >= 4 OR COALESCE(v_lab.proteinuria_mg_dia, 0) > 1000) THEN
			v_esquema := 'baja';
		ELSE
			v_esquema := 'normal';
		END IF;
	END IF;

	IF v_perfil.modalidad_tratamiento = 'hemodialisis' AND v_perfil.peso_seco_kg IS NOT NULL THEN
		v_peso := v_perfil.peso_seco_kg;
	ELSE
		v_peso := public.fn_peso_ideal_hamwi(v_sexo, v_talla);
	END IF;
	IF v_peso IS NULL OR v_peso <= 0 THEN
		v_peso := v_peso_antro;
	END IF;
	IF v_peso IS NULL OR v_peso <= 0 THEN
		RAISE EXCEPTION 'No hay peso de referencia. Registre peso seco, talla o antropometría.';
	END IF;

	v_kcal_kg := p_kcal_kg;
	IF v_kcal_kg IS NULL THEN
		IF v_peso_antro IS NOT NULL AND v_talla IS NOT NULL AND v_talla > 0 THEN
			v_imc := v_peso_antro / power(v_talla / 100.0, 2);
			IF v_imc >= 30 THEN
				v_kcal_kg := 25;
			ELSIF v_imc < 18.5 THEN
				v_kcal_kg := 35;
			ELSE
				v_kcal_kg := 30;
			END IF;
		ELSE
			v_kcal_kg := 30;
		END IF;
	END IF;

	v_prot_kg := p_prot_g_kg;
	IF v_prot_kg IS NULL THEN
		v_prot_kg := CASE
			WHEN v_perfil.modalidad_tratamiento = 'hemodialisis' THEN 1.10
			WHEN v_perfil.modalidad_tratamiento = 'peritoneodialisis' THEN 1.20
			WHEN v_perfil.modalidad_tratamiento = 'trasplante' THEN 1.00
			WHEN v_esquema = 'muy_baja_cetoacidos' THEN 0.35
			WHEN v_esquema = 'baja' THEN 0.60
			ELSE 0.80
		END;
	END IF;

	v_pct_lip := COALESCE(p_pct_lipidos, 30);
	v_avb := COALESCE(p_pct_avb, 60);
	v_kcal := ROUND(v_kcal_kg * v_peso);
	v_prot := ROUND(v_prot_kg * v_peso, 1);
	v_lip := ROUND((v_kcal * (v_pct_lip / 100.0)) / 9.0, 1);
	v_cho := ROUND((v_kcal - (v_prot * 4) - (v_lip * 9)) / 4.0, 1);

	IF v_perfil.modalidad_tratamiento = 'peritoneodialisis' THEN
		v_factor_abs := p_factor_absorcion;
		IF v_factor_abs IS NULL THEN
			IF v_tiene_dm THEN
				v_factor_abs := 0.175;
			ELSE
				v_factor_abs := 0.70;
			END IF;
		END IF;
		v_cho_absorbido := COALESCE(public.fn_glucosa_absorbida_pd(p_id_paciente, p_fecha, v_factor_abs), 0);
		IF v_cho_absorbido = 0 THEN
			v_alertas := v_alertas || 'No hay baños peritoneales de esa fecha: no se descontó dextrosa. ';
		END IF;
		v_cho := ROUND(v_cho - v_cho_absorbido, 1);
	END IF;
	IF v_cho < 0 THEN
		v_alertas := v_alertas || 'Los carbohidratos de la dieta quedan negativos: revise los baños o el requerimiento. ';
		v_cho := 0;
	END IF;

	v_umbral := CASE
		WHEN v_perfil.estadio_kdigo >= 5 OR v_perfil.modalidad_tratamiento IN ('hemodialisis', 'peritoneodialisis') THEN 5.5
		ELSE 4.6
	END;
	IF v_lab.fosforo_mg_dl IS NOT NULL AND v_perfil.estadio_kdigo >= 3 AND v_lab.fosforo_mg_dl > v_umbral THEN
		v_fosforo := LEAST(1000, GREATEST(800, ROUND(v_prot * COALESCE(p_factor_fosforo, 14))))::integer;
		v_alertas := v_alertas || 'Fósforo sérico sobre el umbral: la dieta queda entre 800 y 1000 mg. ';
	ELSE
		v_fosforo := ROUND(v_prot * COALESCE(p_factor_fosforo, 14))::integer;
	END IF;

	v_sodio := COALESCE(p_sodio_mg, 2300);
	v_potasio := p_potasio_mg;
	IF v_potasio IS NULL THEN
		IF v_lab.potasio_meq_l IS NOT NULL AND v_lab.potasio_meq_l > 5.5 THEN
			v_potasio := 2500;
			v_alertas := v_alertas || 'Potasio sérico alto: se restringe el potasio de la dieta. ';
		ELSIF v_perfil.modalidad_tratamiento = 'peritoneodialisis' THEN
			v_potasio := 4000;
			v_alertas := v_alertas || 'En diálisis peritoneal vigilar hipokalemia. ';
		ELSE
			v_potasio := 3500;
		END IF;
	END IF;

	v_liquidos := p_liquidos_ml;
	IF v_liquidos IS NULL AND v_perfil.modalidad_tratamiento = 'hemodialisis' THEN
		v_liquidos := 1000 + COALESCE(v_perfil.diuresis_residual_ml_dia, 0);
	END IF;
	IF v_perfil.modalidad_tratamiento = 'peritoneodialisis' AND p_liquidos_ml IS NULL THEN
		v_alertas := v_alertas || 'En diálisis peritoneal no se restringe el agua, salvo hipertensión o edema. ';
	END IF;
	IF v_esquema = 'muy_baja_cetoacidos' THEN
		v_alertas := v_alertas || 'La dieta muy baja en proteínas requiere análogos de cetoácidos para completar 0,55 a 0,60 g/kg. ';
	END IF;
	IF v_avb < 60 THEN
		v_alertas := v_alertas || 'Al menos el 60 por ciento de la proteína debe ser de alto valor biológico. ';
	END IF;
	IF v_lab.albumina_g_dl IS NOT NULL AND v_lab.albumina_g_dl < 3.5 THEN
		v_alertas := v_alertas || 'Albúmina menor de 3,5 g/dL: riesgo de desnutrición. ';
	END IF;
	IF COALESCE(v_lab.proteinuria_mg_dia, 0) > 1000 THEN
		v_alertas := v_alertas || 'Proteinuria mayor de 1 g/día: meta de presión arterial menor de 125/75. ';
	END IF;
	IF v_lab.hba1c_pct IS NOT NULL AND v_lab.hba1c_pct >= 7 THEN
		v_alertas := v_alertas || 'HbA1c en o sobre 7 por ciento. ';
	END IF;
	IF v_lab.ldl_mg_dl IS NOT NULL AND v_lab.ldl_mg_dl >= 100 THEN
		v_alertas := v_alertas || 'LDL en o sobre 100 mg/dL. ';
	END IF;
	IF v_tiene_dm AND v_perfil.modalidad_tratamiento = 'hemodialisis' THEN
		v_alertas := v_alertas || 'Día de hemodiálisis: colación de unos 25 g de carbohidratos y revisar la insulina. ';
	END IF;

	INSERT INTO public.calculos_renal (
		paciente_id_paciente, fecha, peso_referencia_kg, kcal_kg, prot_g_kg,
		pct_avb, fosforo_mg_dia, liquidos_ml_dia, cho_g_dia,
		cho_absorbido_pd_g, esquema_proteina, alertas
	) VALUES (
		p_id_paciente, p_fecha, v_peso, v_kcal_kg, v_prot_kg,
		v_avb, v_fosforo, v_liquidos, v_cho,
		v_cho_absorbido, v_esquema, NULLIF(btrim(v_alertas), '')
	)
	ON CONFLICT (paciente_id_paciente, fecha) DO UPDATE SET
		peso_referencia_kg = EXCLUDED.peso_referencia_kg,
		kcal_kg = EXCLUDED.kcal_kg,
		prot_g_kg = EXCLUDED.prot_g_kg,
		pct_avb = EXCLUDED.pct_avb,
		fosforo_mg_dia = EXCLUDED.fosforo_mg_dia,
		liquidos_ml_dia = EXCLUDED.liquidos_ml_dia,
		cho_g_dia = EXCLUDED.cho_g_dia,
		cho_absorbido_pd_g = EXCLUDED.cho_absorbido_pd_g,
		esquema_proteina = EXCLUDED.esquema_proteina,
		alertas = EXCLUDED.alertas;

	v_fecha_req := p_fecha;
	v_cho_total := ROUND(v_cho + COALESCE(v_cho_absorbido, 0), 1);
	UPDATE public.requerimiento
	SET requerimiento_calorico = v_kcal,
		requerimiento_proteinas = v_prot,
		requerimiento_carbohidratos = v_cho_total,
		requerimiento_lipidos = v_lip,
		requerimiento_sodio = v_sodio,
		requerimiento_potasio = v_potasio
	WHERE id_paciente = p_id_paciente AND fecha = v_fecha_req;
	IF NOT FOUND THEN
		INSERT INTO public.requerimiento (
			id_paciente, requerimiento_calorico, requerimiento_proteinas, requerimiento_carbohidratos,
			requerimiento_lipidos, requerimiento_sodio, requerimiento_potasio, fecha
		) VALUES (
			p_id_paciente, v_kcal, v_prot, v_cho_total, v_lip, v_sodio, v_potasio, v_fecha_req
		);
	END IF;
	RETURN v_kcal;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_guardar_calculos_renal(integer,date,numeric,numeric,character varying,numeric,numeric,numeric,integer,integer,integer,smallint) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_obtener_calculos_renal | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_obtener_calculos_renal(integer) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_obtener_calculos_renal (p_id_paciente integer)
	RETURNS json
	LANGUAGE plpgsql
	STABLE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$
DECLARE
	v_json json;
BEGIN
	SELECT json_build_object(
		'paciente_id_paciente', c.paciente_id_paciente,
		'fecha', c.fecha,
		'peso_referencia_kg', c.peso_referencia_kg,
		'kcal_kg', c.kcal_kg,
		'prot_g_kg', c.prot_g_kg,
		'pct_avb', c.pct_avb,
		'fosforo_mg_dia', c.fosforo_mg_dia,
		'liquidos_ml_dia', c.liquidos_ml_dia,
		'cho_g_dia', c.cho_g_dia,
		'cho_absorbido_pd_g', c.cho_absorbido_pd_g,
		'esquema_proteina', c.esquema_proteina,
		'alertas', c.alertas,
		'kcal_dia', r.requerimiento_calorico,
		'prot_g_dia', r.requerimiento_proteinas,
		'lip_g_dia', r.requerimiento_lipidos,
		'sodio_mg_dia', r.requerimiento_sodio,
		'potasio_mg_dia', r.requerimiento_potasio
	) INTO v_json
	FROM public.calculos_renal c
	LEFT JOIN public.requerimiento r
		ON r.id_paciente = c.paciente_id_paciente AND r.fecha = c.fecha
	WHERE c.paciente_id_paciente = p_id_paciente
	ORDER BY c.fecha DESC
	LIMIT 1;
	IF v_json IS NULL THEN
		RETURN json_build_object('mensaje', 'No se encontró prescripción renal para este paciente.');
	END IF;
	RETURN v_json;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_obtener_calculos_renal(integer) OWNER TO postgres;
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
    IF v_perimetro_braquial_mm IS NULL OR v_perimetro_braquial_mm <= 0 THEN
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

-- object: public.obtener_alimento | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.obtener_alimento() CASCADE;
CREATE OR REPLACE FUNCTION public.obtener_alimento ()
	RETURNS TABLE (id_alimento integer, nombre_alimento character varying, medida character varying, masa numeric, numero_medida numeric, kcal numeric, proteinas_gr numeric, carbohidratos_gr numeric, lipidos_gr numeric, n3_gr numeric, vit_a_mcg numeric, vit_b12_mcg numeric, calcio_mg numeric, hierro_mg numeric, selenio_mcg numeric, zinc_mg numeric, potasio_mg numeric, sodio_mg numeric, fosforo_mg numeric, nombre_grupo_alimenticio character varying, origen text)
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
        a.fosforo_mg,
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

-- object: public.fn_obtener_alimento_nutri | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_obtener_alimento_nutri(integer) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_obtener_alimento_nutri (IN p_id_nutricionista integer)
	RETURNS TABLE (id_alimento integer, nombre_alimento character varying, medida character varying, masa numeric, numero_medida numeric, kcal numeric, proteinas_gr numeric, carbohidratos_gr numeric, lipidos_gr numeric, n3_gr numeric, vit_a_mcg numeric, vit_b12_mcg numeric, calcio_mg numeric, hierro_mg numeric, selenio_mcg numeric, zinc_mg numeric, potasio_mg numeric, sodio_mg numeric, fosforo_mg numeric, id_grupo_alimenticio integer, origen text)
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
        a.fosforo_mg,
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
-- DROP FUNCTION IF EXISTS public.fn_guardar_alimento(character varying,character varying,numeric,numeric,numeric,numeric,numeric,numeric,integer,integer,numeric,numeric,numeric,numeric,numeric,numeric,numeric,numeric,numeric,numeric,text) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_guardar_alimento (p_nombre_alimento character varying, p_medida character varying, p_masa numeric, p_numero_medida numeric, p_kcal numeric, p_proteinas_gr numeric, p_carbohidratos_gr numeric, p_lipidos_gr numeric, p_id_grupo_alimenticio integer, p_id_nutricionista integer DEFAULT NULL::integer, p_n3_gr numeric DEFAULT NULL::numeric, p_vit_a_mcg numeric DEFAULT NULL::numeric, p_vit_b12_mcg numeric DEFAULT NULL::numeric, p_calcio_mg numeric DEFAULT NULL::numeric, p_hierro_mg numeric DEFAULT NULL::numeric, p_selenio_mcg numeric DEFAULT NULL::numeric, p_zinc_mg numeric DEFAULT NULL::numeric, p_potasio_mg numeric DEFAULT NULL::numeric, p_sodio_mg numeric DEFAULT NULL::numeric, p_fosforo_mg numeric DEFAULT NULL::numeric, p_origen text DEFAULT NULL::text)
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
       (p_sodio_mg IS NOT NULL AND p_sodio_mg < 0) OR
       (p_fosforo_mg IS NOT NULL AND p_fosforo_mg < 0)
    THEN
        RAISE EXCEPTION 'Parámetros obligatorios faltantes o inválidos. Asegúrese de que nombre, medida, masa, numero_medida, kcal, proteinas, carbohidratos, lipidos, e id_grupo_alimenticio sean proporcionados y válidos. Los nutrientes opcionales no deben ser negativos si se especifican.';
    END IF;

    -- Normalizar el nombre para la comprobación de unicidad si es necesario,

    INSERT INTO public.Alimento (
        nombre_alimento, medida, masa, numero_medida,
        kcal, proteinas_gr, carbohidratos_gr, lipidos_gr,
        n3_gr, vit_a_mcg, vit_b12_mcg, calcio_mg, hierro_mg,
        selenio_mcg, zinc_mg, potasio_mg, sodio_mg, fosforo_mg,
        id_grupo_alimenticio, origen, id_nutricionista 
    ) VALUES (
        TRIM(p_nombre_alimento), TRIM(p_medida), p_masa, p_numero_medida,
        p_kcal, p_proteinas_gr, p_carbohidratos_gr, p_lipidos_gr,
        p_n3_gr, p_vit_a_mcg, p_vit_b12_mcg, p_calcio_mg, p_hierro_mg,
        p_selenio_mcg, p_zinc_mg, p_potasio_mg, p_sodio_mg, p_fosforo_mg,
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
        fosforo_mg           = EXCLUDED.fosforo_mg,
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
ALTER FUNCTION public.fn_guardar_alimento(character varying,character varying,numeric,numeric,numeric,numeric,numeric,numeric,integer,integer,numeric,numeric,numeric,numeric,numeric,numeric,numeric,numeric,numeric,numeric,text) OWNER TO postgres;
-- ddl-end --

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

-- object: public.fn_inicializar_catalogos_pediatria | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_inicializar_catalogos_pediatria() CASCADE;
CREATE OR REPLACE FUNCTION public.fn_inicializar_catalogos_pediatria ()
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
    v_total integer := 0;
    v_n integer := 0;
BEGIN
    IF NOT EXISTS (SELECT 1 FROM public.catalogo_kcal_edad) THEN
    INSERT INTO public.catalogo_kcal_edad (sexo, edad_desde_meses, edad_hasta_meses, peso_mediana_kg, kcal_kg, actividad, ganancia_g_dia, deposito_kcal) VALUES
        ('M', 0, 1, 4.5, 113, 'moderada', 35.2, 211),
        ('F', 0, 1, 4.2, 107, 'moderada', 28.3, 178),
        ('M', 1, 2, 5.6, 104, 'moderada', 30.4, 183),
        ('F', 1, 2, 5.1, 101, 'moderada', 25.5, 161),
        ('M', 2, 3, 6.4, 95, 'moderada', 23.2, 139),
        ('F', 2, 3, 5.8, 94, 'moderada', 21.2, 134),
        ('M', 3, 4, 7.0, 82, 'moderada', 19.1, 53),
        ('F', 3, 4, 6.4, 84, 'moderada', 18.4, 68),
        ('M', 4, 5, 7.5, 81, 'moderada', 16.1, 45),
        ('F', 4, 5, 6.9, 82, 'moderada', 15.5, 57),
        ('M', 5, 6, 7.9, 81, 'moderada', 12.8, 36),
        ('F', 5, 6, 7.3, 81, 'moderada', 12.8, 47),
        ('M', 6, 7, 8.3, 79, 'moderada', 11.0, 17),
        ('F', 6, 7, 7.6, 78, 'moderada', 11.0, 20),
        ('M', 7, 8, 8.6, 79, 'moderada', 10.4, 16),
        ('F', 7, 8, 7.9, 78, 'moderada', 9.2, 17),
        ('M', 8, 9, 8.9, 79, 'moderada', 9.0, 14),
        ('F', 8, 9, 8.2, 78, 'moderada', 8.4, 15),
        ('M', 9, 10, 9.2, 80, 'moderada', 7.9, 21),
        ('F', 9, 10, 8.5, 79, 'moderada', 7.7, 18),
        ('M', 10, 11, 9.4, 80, 'moderada', 7.7, 21),
        ('F', 10, 11, 8.7, 79, 'moderada', 6.6, 15),
        ('M', 11, 13, 9.6, 81, 'moderada', 8.2, 22),
        ('F', 11, 13, 8.9, 79, 'moderada', 6.3, 14),
        ('M', 13, 25, 11.6, 82, 'moderada', NULL, NULL),
        ('F', 13, 25, 10.9, 80, 'moderada', NULL, NULL),
        ('M', 25, 37, 13.5, 84, 'moderada', NULL, NULL),
        ('F', 25, 37, 13.1, 81, 'moderada', NULL, NULL),
        ('M', 37, 49, 15.4, 80, 'moderada', NULL, NULL),
        ('F', 37, 49, 14.9, 77, 'moderada', NULL, NULL),
        ('M', 49, 61, 17.4, 77, 'moderada', NULL, NULL),
        ('F', 49, 61, 17.1, 74, 'moderada', NULL, NULL),
        ('M', 61, 73, 19.7, 74, 'moderada', NULL, NULL),
        ('F', 61, 73, 19.2, 72, 'moderada', NULL, NULL),
        ('M', 73, 85, 22.0, 73, 'moderada', NULL, NULL),
        ('F', 73, 85, 21.6, 69, 'moderada', NULL, NULL),
        ('M', 85, 97, 24.5, 71, 'moderada', NULL, NULL),
        ('F', 85, 97, 24.3, 67, 'moderada', NULL, NULL),
        ('M', 97, 109, 27.3, 69, 'moderada', NULL, NULL),
        ('F', 97, 109, 27.5, 64, 'moderada', NULL, NULL),
        ('M', 109, 121, 30.4, 67, 'moderada', NULL, NULL),
        ('F', 109, 121, 31.1, 61, 'moderada', NULL, NULL),
        ('M', 121, 133, 34.3, 65, 'moderada', NULL, NULL),
        ('F', 121, 133, 35.2, 58, 'moderada', NULL, NULL),
        ('M', 133, 145, 38.2, 62, 'moderada', NULL, NULL),
        ('F', 133, 145, 39.6, 56, 'moderada', NULL, NULL),
        ('M', 145, 157, 43.3, 60, 'moderada', NULL, NULL),
        ('F', 145, 157, 43.9, 52, 'moderada', NULL, NULL),
        ('M', 157, 169, 48.5, 58, 'moderada', NULL, NULL),
        ('F', 157, 169, 47.8, 49, 'moderada', NULL, NULL),
        ('M', 169, 181, 53.9, 56, 'moderada', NULL, NULL),
        ('F', 169, 181, 50.8, 47, 'moderada', NULL, NULL),
        ('M', 181, 193, 58.5, 53, 'moderada', NULL, NULL),
        ('F', 181, 193, 53.1, 46, 'moderada', NULL, NULL),
        ('M', 193, 205, 62.9, 52, 'moderada', NULL, NULL),
        ('F', 193, 205, 54.6, 44, 'moderada', NULL, NULL),
        ('M', 205, 216, 66.0, 50, 'moderada', NULL, NULL),
        ('F', 205, 216, 55.7, 44, 'moderada', NULL, NULL),
        ('M', 73, 85, 22.0, 62, 'leve', NULL, NULL),
        ('M', 73, 85, 22.0, 84, 'intensa', NULL, NULL),
        ('F', 73, 85, 21.6, 59, 'leve', NULL, NULL),
        ('F', 73, 85, 21.6, 80, 'intensa', NULL, NULL),
        ('M', 85, 97, 24.5, 60, 'leve', NULL, NULL),
        ('M', 85, 97, 24.5, 81, 'intensa', NULL, NULL),
        ('F', 85, 97, 24.3, 57, 'leve', NULL, NULL),
        ('F', 85, 97, 24.3, 77, 'intensa', NULL, NULL),
        ('M', 97, 109, 27.3, 59, 'leve', NULL, NULL),
        ('M', 97, 109, 27.3, 79, 'intensa', NULL, NULL),
        ('F', 97, 109, 27.5, 54, 'leve', NULL, NULL),
        ('F', 97, 109, 27.5, 73, 'intensa', NULL, NULL),
        ('M', 109, 121, 30.4, 56, 'leve', NULL, NULL),
        ('M', 109, 121, 30.4, 76, 'intensa', NULL, NULL),
        ('F', 109, 121, 31.1, 52, 'leve', NULL, NULL),
        ('F', 109, 121, 31.1, 70, 'intensa', NULL, NULL),
        ('M', 121, 133, 34.3, 55, 'leve', NULL, NULL),
        ('M', 121, 133, 34.3, 74, 'intensa', NULL, NULL),
        ('F', 121, 133, 35.2, 49, 'leve', NULL, NULL),
        ('F', 121, 133, 35.2, 66, 'intensa', NULL, NULL);
    GET DIAGNOSTICS v_n = ROW_COUNT;
    v_total := v_total + v_n;
    PERFORM setval('public.catalogo_kcal_edad_id_kcal_edad_seq', GREATEST((SELECT MAX(id_kcal_edad) FROM public.catalogo_kcal_edad), 1));
    END IF;

    IF NOT EXISTS (SELECT 1 FROM public.catalogo_macro_pediatria) THEN
    INSERT INTO public.catalogo_macro_pediatria (codigo, descripcion, prot_porc, lip_porc, cho_porc, nota) VALUES
        ('puro_lm_0_6', '0-6 meses, lactancia exclusiva', 7, 45, 48, 'Lípidos: 40-50%. 50-55% en LME.'),
        ('puro_fl_0_6', '0-6 meses, fórmula exclusiva', 9, 45, 46, 'Lípidos: 40-45%.'),
        ('mixto_lm_0_6', '0-6 meses, mixto con predominio de leche materna', 9, 45, 46, 'Si predomina la fórmula, usar mixto_fl_0_6 (proteína 12%).'),
        ('mixto_fl_0_6', '0-6 meses, mixto con predominio de fórmula', 12, 45, 43, NULL),
        ('m6_a3', '6 meses a 3 años', 10.5, 35, 54.5, 'Proteína: 9-12%. Lípidos: 30-40%.'),
        ('preescolar', '3 a 6 años', 12, 30, 58, 'Lípidos: después de los 2 años baja a cerca del 30%.'),
        ('escolar', 'Escolar', 13.5, 30, 56.5, 'Proteína: 12-15%.'),
        ('adolescente', 'Adolescente', 13.5, 27.5, 59, 'Lípidos: 25-30. Saturados:poli:mono = 1:1:1.');
    GET DIAGNOSTICS v_n = ROW_COUNT;
    v_total := v_total + v_n;
    PERFORM setval('public.catalogo_macro_pediatria_id_macro_seq', GREATEST((SELECT MAX(id_macro) FROM public.catalogo_macro_pediatria), 1));
    END IF;

    IF NOT EXISTS (SELECT 1 FROM public.catalogo_micro_pediatria) THEN
    INSERT INTO public.catalogo_micro_pediatria (nutriente, tramo, sexo, valor, unidad) VALUES
        ('vita', '0_6m', 'A', 400, 'µg'),
        ('vita', '7_12m', 'A', 500, 'µg'),
        ('vita', '1_3a', 'A', 300, 'µg'),
        ('vita', '4_8a', 'A', 400, 'µg'),
        ('vita', '9_13a', 'A', 600, 'µg'),
        ('vita', '14_18a', 'M', 900, 'µg'),
        ('vita', '14_18a', 'F', 700, 'µg'),
        ('vitd', '0_6m', 'A', 10, 'µg'),
        ('vitd', '7_12m', 'A', 10, 'µg'),
        ('vitd', '1_3a', 'A', 15, 'µg'),
        ('vitd', '4_8a', 'A', 15, 'µg'),
        ('vitd', '9_13a', 'A', 15, 'µg'),
        ('vitd', '14_18a', 'A', 15, 'µg'),
        ('vite', '0_6m', 'A', 4, 'mg'),
        ('vite', '7_12m', 'A', 5, 'mg'),
        ('vite', '1_3a', 'A', 6, 'mg'),
        ('vite', '4_8a', 'A', 7, 'mg'),
        ('vite', '9_13a', 'A', 11, 'mg'),
        ('vite', '14_18a', 'A', 15, 'mg'),
        ('vitk', '0_6m', 'A', 2, 'µg'),
        ('vitk', '7_12m', 'A', 2.5, 'µg'),
        ('vitk', '1_3a', 'A', 30, 'µg'),
        ('vitk', '4_8a', 'A', 55, 'µg'),
        ('vitk', '9_13a', 'A', 60, 'µg'),
        ('vitk', '14_18a', 'A', 75, 'µg'),
        ('vitc', '0_6m', 'A', 40, 'mg'),
        ('vitc', '7_12m', 'A', 50, 'mg'),
        ('vitc', '1_3a', 'A', 15, 'mg'),
        ('vitc', '4_8a', 'A', 25, 'mg'),
        ('vitc', '9_13a', 'A', 45, 'mg'),
        ('vitc', '14_18a', 'M', 75, 'mg'),
        ('vitc', '14_18a', 'F', 65, 'mg'),
        ('b1', '0_6m', 'A', 0.2, 'mg'),
        ('b1', '7_12m', 'A', 0.3, 'mg'),
        ('b1', '1_3a', 'A', 0.5, 'mg'),
        ('b1', '4_8a', 'A', 0.6, 'mg'),
        ('b1', '9_13a', 'A', 0.9, 'mg'),
        ('b1', '14_18a', 'M', 1.2, 'mg'),
        ('b1', '14_18a', 'F', 1.0, 'mg'),
        ('b2', '0_6m', 'A', 0.3, 'mg'),
        ('b2', '7_12m', 'A', 0.4, 'mg'),
        ('b2', '1_3a', 'A', 0.5, 'mg'),
        ('b2', '4_8a', 'A', 0.6, 'mg'),
        ('b2', '9_13a', 'A', 0.9, 'mg'),
        ('b2', '14_18a', 'M', 1.3, 'mg'),
        ('b2', '14_18a', 'F', 1.0, 'mg'),
        ('niacina', '0_6m', 'A', 2, 'mg'),
        ('niacina', '7_12m', 'A', 4, 'mg'),
        ('niacina', '1_3a', 'A', 6, 'mg'),
        ('niacina', '4_8a', 'A', 8, 'mg'),
        ('niacina', '9_13a', 'A', 12, 'mg'),
        ('niacina', '14_18a', 'M', 16, 'mg'),
        ('niacina', '14_18a', 'F', 14, 'mg'),
        ('b6', '0_6m', 'A', 0.1, 'mg'),
        ('b6', '7_12m', 'A', 0.3, 'mg'),
        ('b6', '1_3a', 'A', 0.5, 'mg'),
        ('b6', '4_8a', 'A', 0.6, 'mg'),
        ('b6', '9_13a', 'A', 1.0, 'mg'),
        ('b6', '14_18a', 'M', 1.3, 'mg'),
        ('b6', '14_18a', 'F', 1.2, 'mg'),
        ('folato', '0_6m', 'A', 65, 'µg'),
        ('folato', '7_12m', 'A', 80, 'µg'),
        ('folato', '1_3a', 'A', 150, 'µg'),
        ('folato', '4_8a', 'A', 200, 'µg'),
        ('folato', '9_13a', 'A', 300, 'µg'),
        ('folato', '14_18a', 'A', 400, 'µg'),
        ('b12', '0_6m', 'A', 0.4, 'µg'),
        ('b12', '7_12m', 'A', 0.5, 'µg'),
        ('b12', '1_3a', 'A', 0.9, 'µg'),
        ('b12', '4_8a', 'A', 1.2, 'µg'),
        ('b12', '9_13a', 'A', 1.8, 'µg'),
        ('b12', '14_18a', 'A', 2.4, 'µg'),
        ('pantotenico', '0_6m', 'A', 1.7, 'mg'),
        ('pantotenico', '7_12m', 'A', 1.8, 'mg'),
        ('pantotenico', '1_3a', 'A', 2, 'mg'),
        ('pantotenico', '4_8a', 'A', 3, 'mg'),
        ('pantotenico', '9_13a', 'A', 4, 'mg'),
        ('pantotenico', '14_18a', 'A', 5, 'mg'),
        ('biotina', '0_6m', 'A', 5, 'µg'),
        ('biotina', '7_12m', 'A', 6, 'µg'),
        ('biotina', '1_3a', 'A', 8, 'µg'),
        ('biotina', '4_8a', 'A', 12, 'µg'),
        ('biotina', '9_13a', 'A', 20, 'µg'),
        ('biotina', '14_18a', 'A', 25, 'µg'),
        ('colina', '0_6m', 'A', 125, 'mg'),
        ('colina', '7_12m', 'A', 150, 'mg'),
        ('colina', '1_3a', 'A', 200, 'mg'),
        ('colina', '4_8a', 'A', 250, 'mg'),
        ('colina', '9_13a', 'A', 375, 'mg'),
        ('colina', '14_18a', 'M', 550, 'mg'),
        ('colina', '14_18a', 'F', 400, 'mg'),
        ('calcio', '0_6m', 'A', 200, 'mg'),
        ('calcio', '7_12m', 'A', 260, 'mg'),
        ('calcio', '1_3a', 'A', 700, 'mg'),
        ('calcio', '4_8a', 'A', 1000, 'mg'),
        ('calcio', '9_13a', 'A', 1300, 'mg'),
        ('calcio', '14_18a', 'A', 1300, 'mg'),
        ('fosforo', '0_6m', 'A', 100, 'mg'),
        ('fosforo', '7_12m', 'A', 275, 'mg'),
        ('fosforo', '1_3a', 'A', 460, 'mg'),
        ('fosforo', '4_8a', 'A', 500, 'mg'),
        ('fosforo', '9_13a', 'A', 1250, 'mg'),
        ('fosforo', '14_18a', 'A', 1250, 'mg'),
        ('cobre', '0_6m', 'A', 200, 'µg'),
        ('cobre', '7_12m', 'A', 220, 'µg'),
        ('cobre', '1_3a', 'A', 340, 'µg'),
        ('cobre', '4_8a', 'A', 440, 'µg'),
        ('cobre', '9_13a', 'A', 700, 'µg'),
        ('cobre', '14_18a', 'A', 890, 'µg'),
        ('fluor', '0_6m', 'A', 0.01, 'mg'),
        ('fluor', '7_12m', 'A', 0.5, 'mg'),
        ('fluor', '1_3a', 'A', 0.7, 'mg'),
        ('fluor', '4_8a', 'A', 1, 'mg'),
        ('fluor', '9_13a', 'A', 2, 'mg'),
        ('fluor', '14_18a', 'A', 3, 'mg'),
        ('yodo', '0_6m', 'A', 110, 'µg'),
        ('yodo', '7_12m', 'A', 130, 'µg'),
        ('yodo', '1_3a', 'A', 90, 'µg'),
        ('yodo', '4_8a', 'A', 90, 'µg'),
        ('yodo', '9_13a', 'A', 120, 'µg'),
        ('yodo', '14_18a', 'A', 150, 'µg'),
        ('hierro', '0_6m', 'A', 0.27, 'mg'),
        ('hierro', '7_12m', 'A', 11, 'mg'),
        ('hierro', '1_3a', 'A', 7, 'mg'),
        ('hierro', '4_8a', 'A', 10, 'mg'),
        ('hierro', '9_13a', 'A', 8, 'mg'),
        ('hierro', '14_18a', 'M', 11, 'mg'),
        ('hierro', '14_18a', 'F', 15, 'mg'),
        ('zinc', '0_6m', 'A', 2, 'mg'),
        ('zinc', '7_12m', 'A', 3, 'mg'),
        ('zinc', '1_3a', 'A', 3, 'mg'),
        ('zinc', '4_8a', 'A', 5, 'mg'),
        ('zinc', '9_13a', 'A', 8, 'mg'),
        ('zinc', '14_18a', 'M', 11, 'mg'),
        ('zinc', '14_18a', 'F', 9, 'mg'),
        ('potasio', '0_6m', 'A', 400, 'mg'),
        ('potasio', '7_12m', 'A', 700, 'mg'),
        ('potasio', '1_3a', 'A', 3000, 'mg'),
        ('potasio', '4_8a', 'A', 3800, 'mg'),
        ('potasio', '9_13a', 'A', 4500, 'mg'),
        ('potasio', '14_18a', 'A', 4700, 'mg'),
        ('sodio', '0_6m', 'A', 120, 'mg'),
        ('sodio', '7_12m', 'A', 370, 'mg'),
        ('sodio', '1_3a', 'A', 1000, 'mg'),
        ('sodio', '4_8a', 'A', 1200, 'mg'),
        ('sodio', '9_13a', 'A', 1500, 'mg'),
        ('sodio', '14_18a', 'A', 1500, 'mg'),
        ('cloro', '0_6m', 'A', 180, 'mg'),
        ('cloro', '7_12m', 'A', 570, 'mg'),
        ('cloro', '1_3a', 'A', 1500, 'mg'),
        ('cloro', '4_8a', 'A', 1900, 'mg'),
        ('cloro', '9_13a', 'A', 2300, 'mg'),
        ('cloro', '14_18a', 'A', 2300, 'mg'),
        ('magnesio', '0_6m', 'A', 30, 'mg'),
        ('magnesio', '7_12m', 'A', 75, 'mg'),
        ('magnesio', '1_3a', 'A', 80, 'mg'),
        ('magnesio', '4_8a', 'A', 130, 'mg'),
        ('magnesio', '9_13a', 'A', 240, 'mg'),
        ('magnesio', '14_18a', 'M', 410, 'mg'),
        ('magnesio', '14_18a', 'F', 360, 'mg'),
        ('selenio', '0_6m', 'A', 15, 'µg'),
        ('selenio', '7_12m', 'A', 20, 'µg'),
        ('selenio', '1_3a', 'A', 20, 'µg'),
        ('selenio', '4_8a', 'A', 30, 'µg'),
        ('selenio', '9_13a', 'A', 40, 'µg'),
        ('selenio', '14_18a', 'A', 55, 'µg'),
        ('cromo', '0_6m', 'A', 0.2, 'µg'),
        ('cromo', '7_12m', 'A', 5.5, 'µg'),
        ('cromo', '1_3a', 'A', 11, 'µg'),
        ('cromo', '4_8a', 'A', 15, 'µg'),
        ('cromo', '9_13a', 'M', 25, 'µg'),
        ('cromo', '9_13a', 'F', 21, 'µg'),
        ('cromo', '14_18a', 'M', 35, 'µg'),
        ('cromo', '14_18a', 'F', 24, 'µg'),
        ('manganeso', '0_6m', 'A', 0.003, 'mg'),
        ('manganeso', '7_12m', 'A', 0.6, 'mg'),
        ('manganeso', '1_3a', 'A', 1.2, 'mg'),
        ('manganeso', '4_8a', 'A', 1.5, 'mg'),
        ('manganeso', '9_13a', 'M', 1.9, 'mg'),
        ('manganeso', '9_13a', 'F', 1.6, 'mg'),
        ('manganeso', '14_18a', 'M', 2.2, 'mg'),
        ('manganeso', '14_18a', 'F', 1.6, 'mg'),
        ('molibdeno', '0_6m', 'A', 2, 'µg'),
        ('molibdeno', '7_12m', 'A', 3, 'µg'),
        ('molibdeno', '1_3a', 'A', 17, 'µg'),
        ('molibdeno', '4_8a', 'A', 22, 'µg'),
        ('molibdeno', '9_13a', 'A', 34, 'µg'),
        ('molibdeno', '14_18a', 'A', 43, 'µg'),
        ('linoleico', '0_6m', 'A', 4.4, 'g'),
        ('linoleico', '7_12m', 'A', 4.6, 'g'),
        ('linoleico', '1_3a', 'A', 7, 'g'),
        ('ala', '0_6m', 'A', 0.5, 'g'),
        ('ala', '7_12m', 'A', 0.5, 'g'),
        ('ala', '1_3a', 'A', 0.7, 'g'),
        ('hierro', 'embarazo', 'A', 27, 'mg'),
        ('vita', 'embarazo', 'A', 770, 'µg'),
        ('b12', 'embarazo', 'A', 2.6, 'µg'),
        ('zinc', 'embarazo', 'A', 11, 'mg'),
        ('selenio', 'embarazo', 'A', 60, 'µg'),
        ('omega3', 'embarazo', 'A', 3.4, 'g');
    GET DIAGNOSTICS v_n = ROW_COUNT;
    v_total := v_total + v_n;
    END IF;

    IF NOT EXISTS (SELECT 1 FROM public.catalogo_suplemento_etario) THEN
    INSERT INTO public.catalogo_suplemento_etario (codigo, orden, grupo, condicion, suplemento, dosis, ventana) VALUES
        ('vitd_primer_ano', 1, 'Primer año', 'Todos', 'Vitamina D (vitamina ACD)', '400 UI/día', 'Hasta el año de edad corregida si es prematuro; si no, hasta el año cronológico'),
        ('hierro_lme', 2, '4-12 meses', 'Lactancia materna exclusiva', 'Hierro, sulfato ferroso', '1 mg/kg/día o 7 mg/día', 'Desde los 4 meses hasta el año. No indicarlo en el lactante de término con fórmula fortificada'),
        ('hierro_pm_extremo', 3, 'Prematuro extremo', 'Fórmula predominante o exclusiva', 'Hierro, sulfato ferroso', '1 mg/kg/día. No dar zinc', 'Mientras la fórmula sea predominante o exclusiva. Extremo: menos de 32 semanas o peso al nacer menor de 1500 g'),
        ('hierro_pm_mod_tardio', 4, 'Prematuro moderado o tardío', 'Fórmula predominante o exclusiva', 'Hierro, sulfato ferroso', '2 mg/kg/día. No dar zinc', 'Mientras la fórmula sea predominante o exclusiva'),
        ('vitk_rn', 5, 'Recién nacido', 'Todos', 'Vitamina K', 'Profilaxis universal.', 'Al nacer'),
        ('folico_embarazo', 6, 'Preconcepción y embarazo', 'Embarazo', 'Ácido fólico', '0,4-0,8 mg/día', '3 meses antes de la concepción y hasta 12 semanas después'),
        ('hierro_embarazo', 7, 'Embarazo', 'Desde las 16 semanas', 'Hierro, sulfato ferroso', '30-60 mg/día. El requerimiento de la dieta sigue en 27 mg', 'Desde las 16 semanas'),
        ('calcio_embarazo', 8, 'Embarazo', 'Segundo trimestre', 'Calcio', 'Entrega en CESFAM junto con sulfato ferroso.', 'Segundo trimestre'),
        ('vitd_embarazo', 9, 'Embarazo', 'Gestación', 'Vitamina D', '400 UI (15 µg)/día', 'Gestación'),
        ('modulos', 10, 'Cualquier edad', 'Indicación clínica', 'Módulos', 'Nessucar (5 g, maltodextrina), MCT (8,55 kcal/ml), Proteinex (8,5 g aportan 5 g de proteína)', 'No son suplemento de rutina por edad');
    GET DIAGNOSTICS v_n = ROW_COUNT;
    v_total := v_total + v_n;
    PERFORM setval('public.catalogo_suplemento_etario_id_suplemento_seq', GREATEST((SELECT MAX(id_suplemento) FROM public.catalogo_suplemento_etario), 1));
    END IF;

    IF NOT EXISTS (SELECT 1 FROM public.catalogo_proteina_segura) THEN
    INSERT INTO public.catalogo_proteina_segura (edad_desde_meses, edad_hasta_meses, sexo, g_kg) VALUES
        (0, 12, 'A', 1.31),
        (12, 18, 'A', 1.14),
        (18, 24, 'A', 1.03),
        (24, 36, 'A', 0.97),
        (36, 48, 'A', 0.9),
        (48, 84, 'A', 0.87),
        (84, 132, 'A', 0.92),
        (132, 180, 'M', 0.9),
        (132, 180, 'F', 0.89),
        (180, 216, 'M', 0.87),
        (180, 216, 'F', 0.84);
    GET DIAGNOSTICS v_n = ROW_COUNT;
    v_total := v_total + v_n;
    PERFORM setval('public.catalogo_proteina_segura_id_proteina_seq', GREATEST((SELECT MAX(id_proteina) FROM public.catalogo_proteina_segura), 1));
    END IF;

    IF NOT EXISTS (SELECT 1 FROM public.catalogo_ganancia_gestacional) THEN
    INSERT INTO public.catalogo_ganancia_gestacional (en_inicial, kg_min, kg_max, g_semana_min, g_semana_max, multiple_kg_min, multiple_kg_max) VALUES
        ('bajo_peso', 12, 18, 420, 540, NULL, NULL),
        ('normal', 10, 13, 340, 430, 17, 25),
        ('sobrepeso', 7, 10, 230, 330, 14, 23),
        ('obesidad', 5, 7, 160, 230, 11, 19);
    GET DIAGNOSTICS v_n = ROW_COUNT;
    v_total := v_total + v_n;
    END IF;

    IF NOT EXISTS (SELECT 1 FROM public.catalogo_reconstitucion_formula) THEN
    INSERT INTO public.catalogo_reconstitucion_formula (producto, g_medida, agua_ml, g_200ml, medidas_200ml, dilucion_porc) VALUES
        ('NAN Prematuros', 5.37, 30, 35.8, 7, 18),
        ('Similac NeoSure', 9.8, 60, 32.6, 3, 16),
        ('SMA Gold Transición', 4.7, 30, 31.3, 7, 16),
        ('Enfamil Enfacare Premium', 9.8, 60, 32.7, 3, 16),
        ('S26 PDF Gold', 8.8, 50, 35.2, 4, 18),
        ('Nutrilon Prematuro', 5.6, 30, 37.3, 7, 19),
        ('NAN 1, NAN 1 Optipro, Nidal 1', 4.3, 30, 28.7, 7, 14),
        ('Similac 1', 8.8, 60, 29.3, 3, 15),
        ('Nutrilon Premium 1', 4.5, 30, 30.0, 7, 15),
        ('S26 Gold', 4.2, 30, 28.0, 7, 14),
        ('NAN 2', 4.6, 30, 30.7, 7, 15),
        ('Similac 2', 10.4, 60, 34.7, 3, 17),
        ('NAN 2 Optipro', 4.63, 30, 30.9, 7, 15),
        ('Nidal 2, Promil Gold 2', 4.7, 30, 31.3, 7, 16),
        ('Nutrilon Premium 2', 4.9, 30, 32.7, 7, 16),
        ('NAN 3', 4.6, 30, 30.7, 7, 15),
        ('Similac 3', 10.4, 60, 34.7, 3, 17),
        ('NAN 3 Optipro', 4.63, 30, 30.9, 7, 15),
        ('Nutrilon Premium 3', 5, 30, 33.3, 7, 17),
        ('Progress Gold 3', 8.8, 30, 58.7, 7, 29),
        ('NAN H.A.', 4.37, 30, 29.1, 7, 15),
        ('NAN Confort, NAN Soya, NAN Sin Lactosa, NAN A.R., NAN Althera', 4.4, 30, 29.3, 7, 15),
        ('Alfamino', 4.6, 30, 30.7, 7, 15),
        ('Nutrilon Peptijunior', 4.3, 30, 28.7, 7, 14),
        ('Neocate', 4.75, 30, 31.7, 7, 16),
        ('Nutrilon H.A., Nutrilon Comfort', 4.6, 30, 30.7, 7, 15),
        ('Nutrilon A.R.', 4.4, 30, 29.3, 7, 15),
        ('Nutrilon Sin Lactosa', 4.3, 30, 28.7, 7, 14);
    GET DIAGNOSTICS v_n = ROW_COUNT;
    v_total := v_total + v_n;
    PERFORM setval('public.catalogo_reconstitucion_formula_id_reconstitucion_seq', GREATEST((SELECT MAX(id_reconstitucion) FROM public.catalogo_reconstitucion_formula), 1));
    END IF;

    IF NOT EXISTS (SELECT 1 FROM public.catalogo_pnac) THEN
    INSERT INTO public.catalogo_pnac (subprograma, producto, formato, desde_edad, hasta_edad, beneficiario) VALUES
        ('Básico', 'LPF', '1 kg', '6 meses', '1 año 5 meses 29 días', 'Niño'),
        ('Básico', 'LPC', '1 kg', '1 año 6 meses', '5 años 11 meses 29 días', 'Niño'),
        ('Básico', 'LPM', '1/2 kg', 'Gestación en control', '5 meses 29 días', 'Gestante en control APS, FONASA libre elección o ISAPRE de FF.AA.'),
        ('Refuerzo', 'LPF', '1 kg', '6 meses', '1 año 5 meses 29 días', 'Desnutrición o riesgo de desnutrición'),
        ('Refuerzo', 'LPC', '1 kg', '1 año 6 meses', '5 años 11 meses 29 días', 'Desnutrición o riesgo de desnutrición'),
        ('Refuerzo', 'LPM', '1/2 kg', 'Gestación en control', '5 meses 29 días', 'Desnutrición o riesgo de desnutrición'),
        ('Refuerzo', 'Mi Sopita', '1 kg', '6 meses', '5 años 11 meses 29 días', 'Desnutrición o riesgo de desnutrición'),
        ('Prematuros', 'Fórmula de inicio', '400 y 900 g', 'Nacimiento < 1500 g y/o < 32 semanas', '12 meses de edad gestacional corregida', 'Prematuro'),
        ('Prematuros', 'Fórmula de continuación', '400 y 900 g', 'Nacimiento < 1500 g y/o < 32 semanas', '12 meses de edad gestacional corregida', 'Prematuro'),
        ('Prematuros', 'LPM', '1/2 kg', 'Gestante', '5 meses 29 días de edad gestacional corregida', 'Prematuro'),
        ('Enfermedades especiales', 'Sustitutos proteicos', '200, 400, 500 y 900 g', 'Nacimiento', '17 años 11 meses 29 días. También mujeres con PKU embarazadas o en etapa preconcepcional', 'Enfermedad especial');
    GET DIAGNOSTICS v_n = ROW_COUNT;
    v_total := v_total + v_n;
    PERFORM setval('public.catalogo_pnac_id_pnac_seq', GREATEST((SELECT MAX(id_pnac) FROM public.catalogo_pnac), 1));
    END IF;

    IF NOT EXISTS (SELECT 1 FROM public.catalogo_vacuna) THEN
    INSERT INTO public.catalogo_vacuna (orden, grupo, edad, vacuna, protege_contra) VALUES
        (1, 'recien_nacido', 'Recién nacido', 'BCG', 'Enfermedad invasora por M. tuberculosis'),
        (2, 'recien_nacido', 'Recién nacido', 'Hepatitis B', 'Hepatitis B'),
        (3, 'lactante', '2, 4 y 6 meses', 'Hexavalente', 'Hepatitis B, difteria, tétanos, tos convulsiva, Hib y poliomielitis'),
        (4, 'lactante', '2 y 4 meses', 'Neumocócica conjugada', 'Enfermedad invasora por S. pneumoniae'),
        (5, 'lactante', '6 meses', 'Neumocócica conjugada', 'S. pneumoniae. Esta dosis queda marcada solo para prematuros'),
        (6, 'lactante', '12 meses', 'Tres vírica', 'Sarampión, rubéola y parotiditis'),
        (7, 'lactante', '12 meses', 'Meningocócica conjugada', 'N. meningitidis'),
        (8, 'lactante', '12 meses', 'Neumocócica conjugada', 'S. pneumoniae'),
        (9, 'lactante', '18 meses', 'Hexavalente', 'Hepatitis B, difteria, tétanos, tos convulsiva, Hib y poliomielitis'),
        (10, 'lactante', '18 meses', 'Hepatitis A', 'Hepatitis A'),
        (11, 'lactante', '18 meses', 'Varicela', 'Varicela'),
        (12, 'lactante', '18 meses', 'Fiebre amarilla', 'Fiebre amarilla.'),
        (13, 'escolar', '1° básico', 'Tres vírica y dTp acelular', 'Sarampión, rubéola, parotiditis; difteria, tétanos, tos convulsiva'),
        (14, 'escolar', '4° básico', 'VPH, primera dosis', 'Virus papiloma humano'),
        (15, 'escolar', '5° básico', 'VPH, segunda dosis', 'Virus papiloma humano'),
        (16, 'escolar', '8° básico', 'dTp acelular', 'Difteria, tétanos, tos convulsiva'),
        (17, 'embarazo', 'Embarazo, desde las 28 semanas', 'dTp acelular', 'Difteria, tétanos, tos convulsiva');
    GET DIAGNOSTICS v_n = ROW_COUNT;
    v_total := v_total + v_n;
    PERFORM setval('public.catalogo_vacuna_id_vacuna_seq', GREATEST((SELECT MAX(id_vacuna) FROM public.catalogo_vacuna), 1));
    END IF;

    IF NOT EXISTS (SELECT 1 FROM public.catalogo_control_infantil) THEN
    INSERT INTO public.catalogo_control_infantil (orden, etapa, edad, profesional) VALUES
        (1, 'RN', 'Díada, antes de los 10 días', 'Matrona o médico'),
        (2, 'RN', '1 mes', 'Médico'),
        (3, 'Lactante menor', '2 meses', 'Enfermera o médico'),
        (4, 'Lactante menor', '3 meses', 'Médico'),
        (5, 'Lactante menor', '4 meses', 'Enfermera o médico'),
        (6, 'Lactante menor', '5 meses', 'Nutricionista'),
        (7, 'Lactante menor', '6 meses', 'Enfermera o médico, y odontólogo'),
        (8, 'Lactante menor', '8 meses', 'Enfermera o médico'),
        (9, 'Lactante mayor', '12 y 18 meses', 'Enfermera o médico'),
        (10, 'Preescolar', '2 años', 'Enfermera o médico, y odontólogo'),
        (11, 'Preescolar', '3 años', 'Enfermera o médico'),
        (12, 'Preescolar', '3 años 6 meses', 'Nutricionista'),
        (13, 'Preescolar', '4 años', 'Enfermera o médico, y odontólogo'),
        (14, 'Preescolar', '5 años', 'Enfermera o médico'),
        (15, 'Escolar', '6 años', 'Enfermera o médico, y odontólogo'),
        (16, 'Escolar', '7, 8 y 9 años', 'Enfermera o médico');
    GET DIAGNOSTICS v_n = ROW_COUNT;
    v_total := v_total + v_n;
    PERFORM setval('public.catalogo_control_infantil_id_control_seq', GREATEST((SELECT MAX(id_control) FROM public.catalogo_control_infantil), 1));
    END IF;

    IF NOT EXISTS (SELECT 1 FROM public.catalogo_incremento_oms) THEN
    INSERT INTO public.catalogo_incremento_oms (sexo, mes, peso_g, talla_cm) VALUES
        ('M', 1, 1200, 4.8), ('F', 1, 1000, 4.6),
        ('M', 2, 1100, 3.7), ('F', 2, 900, 3.4),
        ('M', 3, 800, 3.0), ('F', 3, 700, 2.7),
        ('M', 4, 600, 2.5), ('F', 4, 600, 2.3),
        ('M', 5, 500, 2.0), ('F', 5, 500, 1.9),
        ('M', 6, 400, 1.7), ('F', 6, 400, 1.7),
        ('M', 7, 400, 1.6), ('F', 7, 300, 1.6),
        ('M', 8, 300, 1.4), ('F', 8, 300, 1.4),
        ('M', 9, 300, 1.4), ('F', 9, 300, 1.4),
        ('M', 10, 300, 1.3), ('F', 10, 300, 1.4),
        ('M', 11, 200, 1.2), ('F', 11, 200, 1.3),
        ('M', 12, 200, 1.2), ('F', 12, 200, 1.2);
    GET DIAGNOSTICS v_n = ROW_COUNT;
    v_total := v_total + v_n;
    END IF;

    IF NOT EXISTS (SELECT 1 FROM public.catalogo_cintura_pediatria) THEN
    INSERT INTO public.catalogo_cintura_pediatria (sexo, edad_anios, p10, p25, p50, p75, p90) VALUES
        ('F', 5, 48.5, 50.1, 53, 56.7, 61.4), ('F', 6, 50.1, 51.8, 55, 59.1, 64.1),
        ('F', 7, 51.6, 53.5, 56.9, 61.5, 67.5), ('F', 8, 53.2, 55.2, 58.9, 63.9, 70.5),
        ('F', 9, 54.8, 56.9, 60.8, 66.3, 73.6), ('F', 10, 56.3, 58.6, 62.8, 68.7, 76.6),
        ('F', 11, 57.9, 60.3, 64.8, 71.1, 79.7), ('F', 12, 59.5, 62, 66.7, 73.5, 82.7),
        ('F', 13, 61, 63.7, 68.7, 75.9, 85.9), ('F', 14, 62.6, 65.4, 70.6, 78.3, 88.8),
        ('F', 15, 64.2, 67.1, 72.6, 80.7, 91.9), ('F', 16, 65.7, 68.8, 74.6, 83.1, 94.9),
        ('F', 17, 67.3, 70.5, 76.5, 85.5, 98), ('F', 18, 68.9, 72.2, 78.5, 87.9, 101),
        ('M', 5, 48.4, 50.6, 53.2, 56.4, 61), ('M', 6, 50.1, 52.4, 55.2, 59, 64.4),
        ('M', 7, 51.8, 54.3, 57.2, 61.5, 67.8), ('M', 8, 53.5, 56.1, 59.3, 64.1, 71.2),
        ('M', 9, 55.3, 58, 61.3, 66.6, 74.6), ('M', 10, 57, 59.8, 63.3, 69.2, 78),
        ('M', 11, 58.7, 61.7, 65.4, 71.7, 81.4), ('M', 12, 60.5, 63.5, 67.4, 74.3, 84.4),
        ('M', 13, 62.2, 65.4, 69.5, 76.8, 88.2), ('M', 14, 63.9, 67.2, 71.5, 79.4, 91.6),
        ('M', 15, 65.6, 69.1, 73.5, 81.9, 95), ('M', 16, 67.4, 70.9, 75.6, 84.5, 98.4),
        ('M', 17, 69.1, 72.8, 77.6, 87, 101.8), ('M', 18, 70.8, 74.6, 79.6, 89.6, 105.2);
    GET DIAGNOSTICS v_n = ROW_COUNT;
    v_total := v_total + v_n;
    END IF;

    IF NOT EXISTS (SELECT 1 FROM public.catalogo_rn_alarcon) THEN
    INSERT INTO public.catalogo_rn_alarcon (edad_gestacional_sem, peso_p3, peso_p10, peso_p25, peso_p50, peso_p75, peso_p90, talla_p10, talla_p50, talla_p90, pc_p10, pc_p50, pc_p90) VALUES
        (24, 601, 640.6, 691, 749.1, 835, 897.9, 29.8, 31.5, 35, 21.9, 23.2, 24.4),
        (25, 613.5, 666, 733.8, 808.7, 894.1, 963.3, 30.9, 32.8, 36.2, 22.8, 24.3, 25.7),
        (26, 660.9, 728.2, 812.4, 903.5, 992.6, 1070.6, 32.1, 34.2, 37.5, 23.6, 25.3, 26.9),
        (27, 739.4, 822.9, 922.6, 1029.2, 1125.9, 1214.6, 33.4, 35.6, 38.8, 24.5, 26.4, 28.1),
        (28, 845, 945.7, 1060, 1181.4, 1288.9, 1390.1, 34.8, 37, 40.2, 25.5, 27.4, 29.1),
        (29, 973.8, 1092.2, 1220.3, 1355.8, 1476.9, 1592, 36.2, 38.4, 41.5, 26.4, 28.3, 30.1),
        (30, 1122, 1258.2, 1399.1, 1548.2, 1685, 1815, 37.6, 39.9, 42.9, 27.3, 29.3, 31),
        (31, 1285.6, 1439.2, 1592, 1754.3, 1908.3, 2053.8, 39, 41.3, 44.2, 28.1, 30.2, 31.8),
        (32, 1460.8, 1630.8, 1794.8, 1969.7, 2141.9, 2303.4, 40.4, 42.7, 45.5, 29, 31, 32.6),
        (33, 1643.6, 1828.7, 2003, 2190.2, 2380.9, 2558.5, 41.7, 44, 46.8, 29.8, 31.8, 33.3),
        (34, 1830.2, 2028.6, 2212.3, 2411.4, 2620.5, 2813.9, 43, 45.3, 48, 30.5, 32.5, 33.9),
        (35, 2016.6, 2226, 2418.4, 2629.1, 2855.9, 3064.4, 44.2, 46.4, 49.1, 31.2, 33.1, 34.5),
        (36, 2198.9, 2416.7, 2617, 2839, 3082.1, 3304.7, 45.4, 47.5, 50.1, 31.9, 33.7, 35),
        (37, 2373.4, 2596.2, 2803.6, 3036.7, 3294.2, 3529.8, 46.3, 48.5, 51, 32.4, 34.2, 35.5),
        (38, 2536, 2760.2, 2973.9, 3218, 3487.5, 3734.4, 47.2, 49.3, 51.7, 32.9, 34.6, 35.9),
        (39, 2682.8, 2904.2, 3123.7, 3378.5, 3657, 3913.2, 47.9, 49.9, 52.4, 33.2, 34.9, 36.2),
        (40, 2810, 3024.1, 3248.4, 3514.1, 3797.9, 4061.2, 48.4, 50.4, 52.8, 33.4, 35.1, 36.5),
        (41, 2913.7, 3115.3, 3343.9, 3620.2, 3905.3, 4173, 48.7, 50.7, 53.1, 33.6, 35.2, 36.8),
        (42, 2989.9, 3173.5, 3405.7, 3692.8, 3974.3, 4243.5, 48.8, 50.8, 53.2, 33.5, 35.2, 37);
    GET DIAGNOSTICS v_n = ROW_COUNT;
    v_total := v_total + v_n;
    END IF;

    IF NOT EXISTS (SELECT 1 FROM public.lms_oms) THEN
    INSERT INTO public.lms_oms (referente, indicador, sexo, edad_dias, l, m, s) VALUES
        ('oms_2006', 'pe', 'F', 0, 0.3809, 3.2322, 0.14171), ('oms_2006', 'pe', 'F', 30, 0.1714, 4.1873, 0.13724), ('oms_2006', 'pe', 'F', 61, 0.0962, 5.1282, 0.13), ('oms_2006', 'pe', 'F', 91, 0.0402, 5.8458, 0.12619),
        ('oms_2006', 'pe', 'F', 122, -0.005, 6.4237, 0.12402), ('oms_2006', 'pe', 'F', 152, -0.043, 6.8985, 0.12274), ('oms_2006', 'pe', 'F', 183, -0.0756, 7.297, 0.12204), ('oms_2006', 'pe', 'F', 213, -0.1039, 7.6422, 0.12178),
        ('oms_2006', 'pe', 'F', 244, -0.1288, 7.9487, 0.12181), ('oms_2006', 'pe', 'F', 274, -0.1507, 8.2254, 0.12199), ('oms_2006', 'pe', 'F', 304, -0.17, 8.48, 0.12223), ('oms_2006', 'pe', 'F', 335, -0.1872, 8.7192, 0.12247),
        ('oms_2006', 'pe', 'F', 365, -0.2024, 8.9481, 0.12268), ('oms_2006', 'pe', 'F', 396, -0.2158, 9.1699, 0.12283), ('oms_2006', 'pe', 'F', 426, -0.2278, 9.387, 0.12294), ('oms_2006', 'pe', 'F', 457, -0.2384, 9.6008, 0.12299),
        ('oms_2006', 'pe', 'F', 487, -0.2478, 9.8124, 0.12303), ('oms_2006', 'pe', 'F', 517, -0.2562, 10.0226, 0.12306), ('oms_2006', 'pe', 'F', 548, -0.2637, 10.2315, 0.12309), ('oms_2006', 'pe', 'F', 578, -0.2703, 10.4393, 0.12315),
        ('oms_2006', 'pe', 'F', 609, -0.2762, 10.6464, 0.12323), ('oms_2006', 'pe', 'F', 639, -0.2815, 10.8534, 0.12335), ('oms_2006', 'pe', 'F', 670, -0.2862, 11.0608, 0.1235), ('oms_2006', 'pe', 'F', 700, -0.2903, 11.2688, 0.12369),
        ('oms_2006', 'pe', 'F', 730, -0.2941, 11.4775, 0.1239), ('oms_2006', 'pe', 'F', 761, -0.2975, 11.6864, 0.12414), ('oms_2006', 'pe', 'F', 791, -0.3005, 11.8947, 0.12441), ('oms_2006', 'pe', 'F', 822, -0.3032, 12.1015, 0.12472),
        ('oms_2006', 'pe', 'F', 852, -0.3057, 12.3059, 0.12506), ('oms_2006', 'pe', 'F', 883, -0.308, 12.5073, 0.12545), ('oms_2006', 'pe', 'F', 913, -0.3101, 12.7055, 0.12587), ('oms_2006', 'pe', 'F', 944, -0.312, 12.9006, 0.12633),
        ('oms_2006', 'pe', 'F', 974, -0.3138, 13.093, 0.12683), ('oms_2006', 'pe', 'F', 1004, -0.3155, 13.2837, 0.12737), ('oms_2006', 'pe', 'F', 1035, -0.3171, 13.4731, 0.12794), ('oms_2006', 'pe', 'F', 1065, -0.3186, 13.6618, 0.12855),
        ('oms_2006', 'pe', 'F', 1096, -0.3201, 13.8503, 0.12919), ('oms_2006', 'pe', 'F', 1126, -0.3216, 14.0385, 0.12988), ('oms_2006', 'pe', 'F', 1157, -0.323, 14.2265, 0.13059), ('oms_2006', 'pe', 'F', 1187, -0.3243, 14.414, 0.13135),
        ('oms_2006', 'pe', 'F', 1218, -0.3257, 14.601, 0.13213), ('oms_2006', 'pe', 'F', 1248, -0.327, 14.7873, 0.13293), ('oms_2006', 'pe', 'F', 1278, -0.3283, 14.9727, 0.13376), ('oms_2006', 'pe', 'F', 1309, -0.3296, 15.1573, 0.1346),
        ('oms_2006', 'pe', 'F', 1339, -0.3309, 15.341, 0.13545), ('oms_2006', 'pe', 'F', 1370, -0.3322, 15.524, 0.1363), ('oms_2006', 'pe', 'F', 1400, -0.3335, 15.7064, 0.13716), ('oms_2006', 'pe', 'F', 1431, -0.3348, 15.8882, 0.138),
        ('oms_2006', 'pe', 'F', 1461, -0.3361, 16.0697, 0.13884), ('oms_2006', 'pe', 'F', 1491, -0.3374, 16.2511, 0.13968), ('oms_2006', 'pe', 'F', 1522, -0.3387, 16.4322, 0.14051), ('oms_2006', 'pe', 'F', 1552, -0.34, 16.6133, 0.14132),
        ('oms_2006', 'pe', 'F', 1583, -0.3414, 16.7942, 0.14213), ('oms_2006', 'pe', 'F', 1613, -0.3427, 16.9748, 0.14293), ('oms_2006', 'pe', 'F', 1644, -0.344, 17.1551, 0.14371), ('oms_2006', 'pe', 'F', 1674, -0.3453, 17.3347, 0.14448),
        ('oms_2006', 'pe', 'F', 1704, -0.3466, 17.5136, 0.14525), ('oms_2006', 'pe', 'F', 1735, -0.3479, 17.6916, 0.146), ('oms_2006', 'pe', 'F', 1765, -0.3492, 17.8686, 0.14675), ('oms_2006', 'pe', 'F', 1796, -0.3505, 18.0445, 0.14748),
        ('oms_2006', 'pe', 'F', 1826, -0.3518, 18.2193, 0.14821), ('oms_2006', 'pe', 'M', 0, 0.3487, 3.3464, 0.14602), ('oms_2006', 'pe', 'M', 30, 0.2297, 4.4709, 0.13395), ('oms_2006', 'pe', 'M', 61, 0.197, 5.5675, 0.12385),
        ('oms_2006', 'pe', 'M', 91, 0.1738, 6.3762, 0.11727), ('oms_2006', 'pe', 'M', 122, 0.1553, 7.0023, 0.11316), ('oms_2006', 'pe', 'M', 152, 0.1395, 7.5105, 0.1108), ('oms_2006', 'pe', 'M', 183, 0.1257, 7.934, 0.10958),
        ('oms_2006', 'pe', 'M', 213, 0.1134, 8.297, 0.10902), ('oms_2006', 'pe', 'M', 244, 0.1021, 8.6151, 0.10882), ('oms_2006', 'pe', 'M', 274, 0.0917, 8.9014, 0.10881), ('oms_2006', 'pe', 'M', 304, 0.082, 9.1649, 0.10891),
        ('oms_2006', 'pe', 'M', 335, 0.073, 9.4122, 0.10906), ('oms_2006', 'pe', 'M', 365, 0.0644, 9.6479, 0.10925), ('oms_2006', 'pe', 'M', 396, 0.0563, 9.8749, 0.10949), ('oms_2006', 'pe', 'M', 426, 0.0487, 10.0953, 0.10976),
        ('oms_2006', 'pe', 'M', 457, 0.0413, 10.3108, 0.11007), ('oms_2006', 'pe', 'M', 487, 0.0343, 10.5228, 0.11041), ('oms_2006', 'pe', 'M', 517, 0.0275, 10.7319, 0.11079), ('oms_2006', 'pe', 'M', 548, 0.0211, 10.9385, 0.11119),
        ('oms_2006', 'pe', 'M', 578, 0.0148, 11.143, 0.11164), ('oms_2006', 'pe', 'M', 609, 0.0087, 11.3462, 0.11211), ('oms_2006', 'pe', 'M', 639, 0.0029, 11.5486, 0.11261), ('oms_2006', 'pe', 'M', 670, -0.0028, 11.7504, 0.11314),
        ('oms_2006', 'pe', 'M', 700, -0.0083, 11.9514, 0.11369), ('oms_2006', 'pe', 'M', 730, -0.0137, 12.1515, 0.11426), ('oms_2006', 'pe', 'M', 761, -0.0189, 12.3502, 0.11485), ('oms_2006', 'pe', 'M', 791, -0.024, 12.5466, 0.11544),
        ('oms_2006', 'pe', 'M', 822, -0.0289, 12.7401, 0.11604), ('oms_2006', 'pe', 'M', 852, -0.0337, 12.9303, 0.11664), ('oms_2006', 'pe', 'M', 883, -0.0385, 13.1169, 0.11723), ('oms_2006', 'pe', 'M', 913, -0.0431, 13.3, 0.11781),
        ('oms_2006', 'pe', 'M', 944, -0.0476, 13.4798, 0.11839), ('oms_2006', 'pe', 'M', 974, -0.052, 13.6567, 0.11896), ('oms_2006', 'pe', 'M', 1004, -0.0564, 13.8309, 0.11953), ('oms_2006', 'pe', 'M', 1035, -0.0606, 14.0031, 0.12008),
        ('oms_2006', 'pe', 'M', 1065, -0.0648, 14.1736, 0.12062), ('oms_2006', 'pe', 'M', 1096, -0.0689, 14.3429, 0.12116), ('oms_2006', 'pe', 'M', 1126, -0.0729, 14.5113, 0.12168), ('oms_2006', 'pe', 'M', 1157, -0.0769, 14.6791, 0.1222),
        ('oms_2006', 'pe', 'M', 1187, -0.0808, 14.8466, 0.12271), ('oms_2006', 'pe', 'M', 1218, -0.0846, 15.014, 0.12322), ('oms_2006', 'pe', 'M', 1248, -0.0883, 15.1813, 0.12373), ('oms_2006', 'pe', 'M', 1278, -0.092, 15.3486, 0.12425),
        ('oms_2006', 'pe', 'M', 1309, -0.0957, 15.5158, 0.12478), ('oms_2006', 'pe', 'M', 1339, -0.0993, 15.6828, 0.12531), ('oms_2006', 'pe', 'M', 1370, -0.1028, 15.8497, 0.12586), ('oms_2006', 'pe', 'M', 1400, -0.1063, 16.0163, 0.12643),
        ('oms_2006', 'pe', 'M', 1431, -0.1097, 16.1827, 0.127), ('oms_2006', 'pe', 'M', 1461, -0.1131, 16.3489, 0.12759), ('oms_2006', 'pe', 'M', 1491, -0.1165, 16.515, 0.12819), ('oms_2006', 'pe', 'M', 1522, -0.1198, 16.6811, 0.1288),
        ('oms_2006', 'pe', 'M', 1552, -0.123, 16.8471, 0.12943), ('oms_2006', 'pe', 'M', 1583, -0.1262, 17.0132, 0.13005), ('oms_2006', 'pe', 'M', 1613, -0.1294, 17.1792, 0.13069), ('oms_2006', 'pe', 'M', 1644, -0.1325, 17.3452, 0.13133),
        ('oms_2006', 'pe', 'M', 1674, -0.1356, 17.5111, 0.13197), ('oms_2006', 'pe', 'M', 1704, -0.1387, 17.6768, 0.13261), ('oms_2006', 'pe', 'M', 1735, -0.1417, 17.8422, 0.13325), ('oms_2006', 'pe', 'M', 1765, -0.1447, 18.0073, 0.13389),
        ('oms_2006', 'pe', 'M', 1796, -0.1477, 18.1722, 0.13453), ('oms_2006', 'pe', 'M', 1826, -0.1506, 18.3366, 0.13517), ('oms_2006', 'pl', 'F', 450, -0.3833, 2.4607, 0.09029), ('oms_2006', 'pl', 'F', 455, -0.3833, 2.5457, 0.09033),
        ('oms_2006', 'pl', 'F', 460, -0.3833, 2.6306, 0.09037), ('oms_2006', 'pl', 'F', 465, -0.3833, 2.7155, 0.0904), ('oms_2006', 'pl', 'F', 470, -0.3833, 2.8007, 0.09044), ('oms_2006', 'pl', 'F', 475, -0.3833, 2.8867, 0.09048),
        ('oms_2006', 'pl', 'F', 480, -0.3833, 2.9741, 0.09052), ('oms_2006', 'pl', 'F', 485, -0.3833, 3.0636, 0.09056), ('oms_2006', 'pl', 'F', 490, -0.3833, 3.156, 0.0906), ('oms_2006', 'pl', 'F', 495, -0.3833, 3.252, 0.09064),
        ('oms_2006', 'pl', 'F', 500, -0.3833, 3.3518, 0.09068), ('oms_2006', 'pl', 'F', 505, -0.3833, 3.4557, 0.09072), ('oms_2006', 'pl', 'F', 510, -0.3833, 3.5636, 0.09076), ('oms_2006', 'pl', 'F', 515, -0.3833, 3.6754, 0.0908),
        ('oms_2006', 'pl', 'F', 520, -0.3833, 3.7911, 0.09085), ('oms_2006', 'pl', 'F', 525, -0.3833, 3.9105, 0.09089), ('oms_2006', 'pl', 'F', 530, -0.3833, 4.0332, 0.09093), ('oms_2006', 'pl', 'F', 535, -0.3833, 4.1591, 0.09098),
        ('oms_2006', 'pl', 'F', 540, -0.3833, 4.2875, 0.09102), ('oms_2006', 'pl', 'F', 545, -0.3833, 4.4179, 0.09106), ('oms_2006', 'pl', 'F', 550, -0.3833, 4.5498, 0.0911), ('oms_2006', 'pl', 'F', 555, -0.3833, 4.6827, 0.09114),
        ('oms_2006', 'pl', 'F', 560, -0.3833, 4.8162, 0.09118), ('oms_2006', 'pl', 'F', 565, -0.3833, 4.95, 0.09121), ('oms_2006', 'pl', 'F', 570, -0.3833, 5.0837, 0.09125), ('oms_2006', 'pl', 'F', 575, -0.3833, 5.2173, 0.09128),
        ('oms_2006', 'pl', 'F', 580, -0.3833, 5.3507, 0.0913), ('oms_2006', 'pl', 'F', 585, -0.3833, 5.4834, 0.09132), ('oms_2006', 'pl', 'F', 590, -0.3833, 5.6151, 0.09134), ('oms_2006', 'pl', 'F', 595, -0.3833, 5.7454, 0.09135),
        ('oms_2006', 'pl', 'F', 600, -0.3833, 5.8742, 0.09136), ('oms_2006', 'pl', 'F', 605, -0.3833, 6.0014, 0.09137), ('oms_2006', 'pl', 'F', 610, -0.3833, 6.127, 0.09137), ('oms_2006', 'pl', 'F', 615, -0.3833, 6.2511, 0.09136),
        ('oms_2006', 'pl', 'F', 620, -0.3833, 6.3738, 0.09135), ('oms_2006', 'pl', 'F', 625, -0.3833, 6.4948, 0.09133), ('oms_2006', 'pl', 'F', 630, -0.3833, 6.6144, 0.09131), ('oms_2006', 'pl', 'F', 635, -0.3833, 6.7328, 0.09129),
        ('oms_2006', 'pl', 'F', 640, -0.3833, 6.8501, 0.09126), ('oms_2006', 'pl', 'F', 645, -0.3833, 6.9662, 0.09123), ('oms_2006', 'pl', 'F', 650, -0.3833, 7.0812, 0.09119), ('oms_2006', 'pl', 'F', 655, -0.3833, 7.195, 0.09115),
        ('oms_2006', 'pl', 'F', 660, -0.3833, 7.3076, 0.0911), ('oms_2006', 'pl', 'F', 665, -0.3833, 7.4189, 0.09106), ('oms_2006', 'pl', 'F', 670, -0.3833, 7.5288, 0.09101), ('oms_2006', 'pl', 'F', 675, -0.3833, 7.6375, 0.09096),
        ('oms_2006', 'pl', 'F', 680, -0.3833, 7.7448, 0.0909), ('oms_2006', 'pl', 'F', 685, -0.3833, 7.8509, 0.09085), ('oms_2006', 'pl', 'F', 690, -0.3833, 7.9559, 0.09079), ('oms_2006', 'pl', 'F', 695, -0.3833, 8.0599, 0.09074),
        ('oms_2006', 'pl', 'F', 700, -0.3833, 8.163, 0.09068), ('oms_2006', 'pl', 'F', 705, -0.3833, 8.2651, 0.09062), ('oms_2006', 'pl', 'F', 710, -0.3833, 8.3666, 0.09056), ('oms_2006', 'pl', 'F', 715, -0.3833, 8.4676, 0.0905),
        ('oms_2006', 'pl', 'F', 720, -0.3833, 8.5679, 0.09043), ('oms_2006', 'pl', 'F', 725, -0.3833, 8.6674, 0.09037), ('oms_2006', 'pl', 'F', 730, -0.3833, 8.7661, 0.09031), ('oms_2006', 'pl', 'F', 735, -0.3833, 8.8638, 0.09025),
        ('oms_2006', 'pl', 'F', 740, -0.3833, 8.9601, 0.09018), ('oms_2006', 'pl', 'F', 745, -0.3833, 9.0552, 0.09012), ('oms_2006', 'pl', 'F', 750, -0.3833, 9.149, 0.09005), ('oms_2006', 'pl', 'F', 755, -0.3833, 9.2418, 0.08999),
        ('oms_2006', 'pl', 'F', 760, -0.3833, 9.3337, 0.08992), ('oms_2006', 'pl', 'F', 765, -0.3833, 9.4252, 0.08985), ('oms_2006', 'pl', 'F', 770, -0.3833, 9.5166, 0.08979), ('oms_2006', 'pl', 'F', 775, -0.3833, 9.6086, 0.08972),
        ('oms_2006', 'pl', 'F', 780, -0.3833, 9.7015, 0.08965), ('oms_2006', 'pl', 'F', 785, -0.3833, 9.7957, 0.08959), ('oms_2006', 'pl', 'F', 790, -0.3833, 9.8915, 0.08952), ('oms_2006', 'pl', 'F', 795, -0.3833, 9.9892, 0.08946),
        ('oms_2006', 'pl', 'F', 800, -0.3833, 10.0891, 0.0894), ('oms_2006', 'pl', 'F', 805, -0.3833, 10.1916, 0.08934), ('oms_2006', 'pl', 'F', 810, -0.3833, 10.2965, 0.08928), ('oms_2006', 'pl', 'F', 815, -0.3833, 10.4041, 0.08923),
        ('oms_2006', 'pl', 'F', 820, -0.3833, 10.514, 0.08918), ('oms_2006', 'pl', 'F', 825, -0.3833, 10.6263, 0.08914), ('oms_2006', 'pl', 'F', 830, -0.3833, 10.741, 0.0891), ('oms_2006', 'pl', 'F', 835, -0.3833, 10.8578, 0.08906),
        ('oms_2006', 'pl', 'F', 840, -0.3833, 10.9767, 0.08903), ('oms_2006', 'pl', 'F', 845, -0.3833, 11.0974, 0.089), ('oms_2006', 'pl', 'F', 850, -0.3833, 11.2198, 0.08898), ('oms_2006', 'pl', 'F', 855, -0.3833, 11.3435, 0.08897),
        ('oms_2006', 'pl', 'F', 860, -0.3833, 11.4684, 0.08895), ('oms_2006', 'pl', 'F', 865, -0.3833, 11.594, 0.08895), ('oms_2006', 'pl', 'F', 870, -0.3833, 11.7201, 0.08895), ('oms_2006', 'pl', 'F', 875, -0.3833, 11.8461, 0.08895),
        ('oms_2006', 'pl', 'F', 880, -0.3833, 11.972, 0.08896), ('oms_2006', 'pl', 'F', 885, -0.3833, 12.0976, 0.08898), ('oms_2006', 'pl', 'F', 890, -0.3833, 12.2229, 0.089), ('oms_2006', 'pl', 'F', 895, -0.3833, 12.3477, 0.08903),
        ('oms_2006', 'pl', 'F', 900, -0.3833, 12.4723, 0.08906), ('oms_2006', 'pl', 'F', 905, -0.3833, 12.5965, 0.08909), ('oms_2006', 'pl', 'F', 910, -0.3833, 12.7205, 0.08913), ('oms_2006', 'pl', 'F', 915, -0.3833, 12.8443, 0.08918),
        ('oms_2006', 'pl', 'F', 920, -0.3833, 12.9681, 0.08923), ('oms_2006', 'pl', 'F', 925, -0.3833, 13.092, 0.08928), ('oms_2006', 'pl', 'F', 930, -0.3833, 13.2158, 0.08934), ('oms_2006', 'pl', 'F', 935, -0.3833, 13.3399, 0.08941),
        ('oms_2006', 'pl', 'F', 940, -0.3833, 13.4643, 0.08948), ('oms_2006', 'pl', 'F', 945, -0.3833, 13.5892, 0.08955), ('oms_2006', 'pl', 'F', 950, -0.3833, 13.7146, 0.08963), ('oms_2006', 'pl', 'F', 955, -0.3833, 13.8408, 0.08972),
        ('oms_2006', 'pl', 'F', 960, -0.3833, 13.9676, 0.08981), ('oms_2006', 'pl', 'F', 965, -0.3833, 14.0953, 0.0899), ('oms_2006', 'pl', 'F', 970, -0.3833, 14.2239, 0.09), ('oms_2006', 'pl', 'F', 975, -0.3833, 14.3537, 0.0901),
        ('oms_2006', 'pl', 'F', 980, -0.3833, 14.4848, 0.09021), ('oms_2006', 'pl', 'F', 985, -0.3833, 14.6174, 0.09033), ('oms_2006', 'pl', 'F', 990, -0.3833, 14.7519, 0.09044), ('oms_2006', 'pl', 'F', 995, -0.3833, 14.8882, 0.09057),
        ('oms_2006', 'pl', 'F', 1000, -0.3833, 15.0267, 0.09069), ('oms_2006', 'pl', 'F', 1005, -0.3833, 15.1676, 0.09083), ('oms_2006', 'pl', 'F', 1010, -0.3833, 15.3108, 0.09096), ('oms_2006', 'pl', 'F', 1015, -0.3833, 15.4564, 0.0911),
        ('oms_2006', 'pl', 'F', 1020, -0.3833, 15.6046, 0.09125), ('oms_2006', 'pl', 'F', 1025, -0.3833, 15.7553, 0.09139), ('oms_2006', 'pl', 'F', 1030, -0.3833, 15.9087, 0.09155), ('oms_2006', 'pl', 'F', 1035, -0.3833, 16.0645, 0.0917),
        ('oms_2006', 'pl', 'F', 1040, -0.3833, 16.2229, 0.09186), ('oms_2006', 'pl', 'F', 1045, -0.3833, 16.3837, 0.09203), ('oms_2006', 'pl', 'F', 1050, -0.3833, 16.547, 0.09219), ('oms_2006', 'pl', 'F', 1055, -0.3833, 16.7129, 0.09236),
        ('oms_2006', 'pl', 'F', 1060, -0.3833, 16.8814, 0.09254), ('oms_2006', 'pl', 'F', 1065, -0.3833, 17.0527, 0.09271), ('oms_2006', 'pl', 'F', 1070, -0.3833, 17.2269, 0.09289), ('oms_2006', 'pl', 'F', 1075, -0.3833, 17.4039, 0.09307),
        ('oms_2006', 'pl', 'F', 1080, -0.3833, 17.5839, 0.09326), ('oms_2006', 'pl', 'F', 1085, -0.3833, 17.7668, 0.09344), ('oms_2006', 'pl', 'F', 1090, -0.3833, 17.9526, 0.09363), ('oms_2006', 'pl', 'F', 1095, -0.3833, 18.1412, 0.09382),
        ('oms_2006', 'pl', 'F', 1100, -0.3833, 18.3324, 0.09401), ('oms_2006', 'pl', 'M', 450, -0.3521, 2.441, 0.09182), ('oms_2006', 'pl', 'M', 455, -0.3521, 2.5244, 0.09153), ('oms_2006', 'pl', 'M', 460, -0.3521, 2.6077, 0.09124),
        ('oms_2006', 'pl', 'M', 465, -0.3521, 2.6913, 0.09094), ('oms_2006', 'pl', 'M', 470, -0.3521, 2.7755, 0.09065), ('oms_2006', 'pl', 'M', 475, -0.3521, 2.8609, 0.09036), ('oms_2006', 'pl', 'M', 480, -0.3521, 2.948, 0.09007),
        ('oms_2006', 'pl', 'M', 485, -0.3521, 3.0377, 0.08977), ('oms_2006', 'pl', 'M', 490, -0.3521, 3.1308, 0.08948), ('oms_2006', 'pl', 'M', 495, -0.3521, 3.2276, 0.08919), ('oms_2006', 'pl', 'M', 500, -0.3521, 3.3278, 0.0889),
        ('oms_2006', 'pl', 'M', 505, -0.3521, 3.4311, 0.08861), ('oms_2006', 'pl', 'M', 510, -0.3521, 3.5376, 0.08831), ('oms_2006', 'pl', 'M', 515, -0.3521, 3.6477, 0.08801), ('oms_2006', 'pl', 'M', 520, -0.3521, 3.762, 0.08771),
        ('oms_2006', 'pl', 'M', 525, -0.3521, 3.8814, 0.08741), ('oms_2006', 'pl', 'M', 530, -0.3521, 4.006, 0.08711), ('oms_2006', 'pl', 'M', 535, -0.3521, 4.1354, 0.08681), ('oms_2006', 'pl', 'M', 540, -0.3521, 4.2693, 0.08651),
        ('oms_2006', 'pl', 'M', 545, -0.3521, 4.4066, 0.08621), ('oms_2006', 'pl', 'M', 550, -0.3521, 4.5467, 0.08592), ('oms_2006', 'pl', 'M', 555, -0.3521, 4.6892, 0.08563), ('oms_2006', 'pl', 'M', 560, -0.3521, 4.8338, 0.08535),
        ('oms_2006', 'pl', 'M', 565, -0.3521, 4.9796, 0.08507), ('oms_2006', 'pl', 'M', 570, -0.3521, 5.1259, 0.08481), ('oms_2006', 'pl', 'M', 575, -0.3521, 5.2721, 0.08455), ('oms_2006', 'pl', 'M', 580, -0.3521, 5.418, 0.0843),
        ('oms_2006', 'pl', 'M', 585, -0.3521, 5.5632, 0.08406), ('oms_2006', 'pl', 'M', 590, -0.3521, 5.7074, 0.08383), ('oms_2006', 'pl', 'M', 595, -0.3521, 5.8501, 0.08362), ('oms_2006', 'pl', 'M', 600, -0.3521, 5.9907, 0.08342),
        ('oms_2006', 'pl', 'M', 605, -0.3521, 6.1284, 0.08324), ('oms_2006', 'pl', 'M', 610, -0.3521, 6.2632, 0.08308), ('oms_2006', 'pl', 'M', 615, -0.3521, 6.3954, 0.08292), ('oms_2006', 'pl', 'M', 620, -0.3521, 6.5251, 0.08279),
        ('oms_2006', 'pl', 'M', 625, -0.3521, 6.6527, 0.08266), ('oms_2006', 'pl', 'M', 630, -0.3521, 6.7786, 0.08255), ('oms_2006', 'pl', 'M', 635, -0.3521, 6.9028, 0.08245), ('oms_2006', 'pl', 'M', 640, -0.3521, 7.0255, 0.08236),
        ('oms_2006', 'pl', 'M', 645, -0.3521, 7.1467, 0.08229), ('oms_2006', 'pl', 'M', 650, -0.3521, 7.2666, 0.08223), ('oms_2006', 'pl', 'M', 655, -0.3521, 7.3854, 0.08218), ('oms_2006', 'pl', 'M', 660, -0.3521, 7.5034, 0.08215),
        ('oms_2006', 'pl', 'M', 665, -0.3521, 7.6206, 0.08213), ('oms_2006', 'pl', 'M', 670, -0.3521, 7.737, 0.08212), ('oms_2006', 'pl', 'M', 675, -0.3521, 7.8526, 0.08212), ('oms_2006', 'pl', 'M', 680, -0.3521, 7.9674, 0.08214),
        ('oms_2006', 'pl', 'M', 685, -0.3521, 8.0816, 0.08216), ('oms_2006', 'pl', 'M', 690, -0.3521, 8.1955, 0.08219), ('oms_2006', 'pl', 'M', 695, -0.3521, 8.3092, 0.08224), ('oms_2006', 'pl', 'M', 700, -0.3521, 8.4227, 0.08229),
        ('oms_2006', 'pl', 'M', 705, -0.3521, 8.5358, 0.08235), ('oms_2006', 'pl', 'M', 710, -0.3521, 8.648, 0.08241), ('oms_2006', 'pl', 'M', 715, -0.3521, 8.7594, 0.08248), ('oms_2006', 'pl', 'M', 720, -0.3521, 8.8697, 0.08254),
        ('oms_2006', 'pl', 'M', 725, -0.3521, 8.9788, 0.08262), ('oms_2006', 'pl', 'M', 730, -0.3521, 9.0865, 0.08269), ('oms_2006', 'pl', 'M', 735, -0.3521, 9.1927, 0.08276), ('oms_2006', 'pl', 'M', 740, -0.3521, 9.2974, 0.08283),
        ('oms_2006', 'pl', 'M', 745, -0.3521, 9.401, 0.08289), ('oms_2006', 'pl', 'M', 750, -0.3521, 9.5032, 0.08295), ('oms_2006', 'pl', 'M', 755, -0.3521, 9.6041, 0.08301), ('oms_2006', 'pl', 'M', 760, -0.3521, 9.7033, 0.08307),
        ('oms_2006', 'pl', 'M', 765, -0.3521, 9.8007, 0.08311), ('oms_2006', 'pl', 'M', 770, -0.3521, 9.8963, 0.08314), ('oms_2006', 'pl', 'M', 775, -0.3521, 9.9902, 0.08317), ('oms_2006', 'pl', 'M', 780, -0.3521, 10.0827, 0.08318),
        ('oms_2006', 'pl', 'M', 785, -0.3521, 10.1741, 0.08318), ('oms_2006', 'pl', 'M', 790, -0.3521, 10.2649, 0.08316), ('oms_2006', 'pl', 'M', 795, -0.3521, 10.3558, 0.08313), ('oms_2006', 'pl', 'M', 800, -0.3521, 10.4475, 0.08308),
        ('oms_2006', 'pl', 'M', 805, -0.3521, 10.5405, 0.08301), ('oms_2006', 'pl', 'M', 810, -0.3521, 10.6352, 0.08293), ('oms_2006', 'pl', 'M', 815, -0.3521, 10.7322, 0.08284), ('oms_2006', 'pl', 'M', 820, -0.3521, 10.8321, 0.08273),
        ('oms_2006', 'pl', 'M', 825, -0.3521, 10.935, 0.0826), ('oms_2006', 'pl', 'M', 830, -0.3521, 11.0415, 0.08246), ('oms_2006', 'pl', 'M', 835, -0.3521, 11.1516, 0.08231), ('oms_2006', 'pl', 'M', 840, -0.3521, 11.2651, 0.08215),
        ('oms_2006', 'pl', 'M', 845, -0.3521, 11.3817, 0.08198), ('oms_2006', 'pl', 'M', 850, -0.3521, 11.5007, 0.08181), ('oms_2006', 'pl', 'M', 855, -0.3521, 11.6218, 0.08163), ('oms_2006', 'pl', 'M', 860, -0.3521, 11.7444, 0.08145),
        ('oms_2006', 'pl', 'M', 865, -0.3521, 11.8678, 0.08128), ('oms_2006', 'pl', 'M', 870, -0.3521, 11.9916, 0.08111), ('oms_2006', 'pl', 'M', 875, -0.3521, 12.1152, 0.08096), ('oms_2006', 'pl', 'M', 880, -0.3521, 12.2382, 0.08082),
        ('oms_2006', 'pl', 'M', 885, -0.3521, 12.3603, 0.08069), ('oms_2006', 'pl', 'M', 890, -0.3521, 12.4815, 0.08058), ('oms_2006', 'pl', 'M', 895, -0.3521, 12.6017, 0.08048), ('oms_2006', 'pl', 'M', 900, -0.3521, 12.7209, 0.08041),
        ('oms_2006', 'pl', 'M', 905, -0.3521, 12.8392, 0.08034), ('oms_2006', 'pl', 'M', 910, -0.3521, 12.9569, 0.0803), ('oms_2006', 'pl', 'M', 915, -0.3521, 13.0742, 0.08026), ('oms_2006', 'pl', 'M', 920, -0.3521, 13.191, 0.08025),
        ('oms_2006', 'pl', 'M', 925, -0.3521, 13.3075, 0.08025), ('oms_2006', 'pl', 'M', 930, -0.3521, 13.4239, 0.08026), ('oms_2006', 'pl', 'M', 935, -0.3521, 13.5404, 0.08029), ('oms_2006', 'pl', 'M', 940, -0.3521, 13.6572, 0.08034),
        ('oms_2006', 'pl', 'M', 945, -0.3521, 13.7746, 0.0804), ('oms_2006', 'pl', 'M', 950, -0.3521, 13.8928, 0.08047), ('oms_2006', 'pl', 'M', 955, -0.3521, 14.012, 0.08056), ('oms_2006', 'pl', 'M', 960, -0.3521, 14.1325, 0.08067),
        ('oms_2006', 'pl', 'M', 965, -0.3521, 14.2544, 0.08078), ('oms_2006', 'pl', 'M', 970, -0.3521, 14.3782, 0.08092), ('oms_2006', 'pl', 'M', 975, -0.3521, 14.5038, 0.08106), ('oms_2006', 'pl', 'M', 980, -0.3521, 14.6316, 0.08122),
        ('oms_2006', 'pl', 'M', 985, -0.3521, 14.7614, 0.08139), ('oms_2006', 'pl', 'M', 990, -0.3521, 14.8934, 0.08157), ('oms_2006', 'pl', 'M', 995, -0.3521, 15.0275, 0.08177), ('oms_2006', 'pl', 'M', 1000, -0.3521, 15.1637, 0.08198),
        ('oms_2006', 'pl', 'M', 1005, -0.3521, 15.3018, 0.0822), ('oms_2006', 'pl', 'M', 1010, -0.3521, 15.4419, 0.08243), ('oms_2006', 'pl', 'M', 1015, -0.3521, 15.5838, 0.08267), ('oms_2006', 'pl', 'M', 1020, -0.3521, 15.7276, 0.08292),
        ('oms_2006', 'pl', 'M', 1025, -0.3521, 15.8732, 0.08317), ('oms_2006', 'pl', 'M', 1030, -0.3521, 16.0206, 0.08343), ('oms_2006', 'pl', 'M', 1035, -0.3521, 16.1697, 0.0837), ('oms_2006', 'pl', 'M', 1040, -0.3521, 16.3204, 0.08397),
        ('oms_2006', 'pl', 'M', 1045, -0.3521, 16.4728, 0.08425), ('oms_2006', 'pl', 'M', 1050, -0.3521, 16.6268, 0.08453), ('oms_2006', 'pl', 'M', 1055, -0.3521, 16.7826, 0.08481), ('oms_2006', 'pl', 'M', 1060, -0.3521, 16.9401, 0.0851),
        ('oms_2006', 'pl', 'M', 1065, -0.3521, 17.0995, 0.08539), ('oms_2006', 'pl', 'M', 1070, -0.3521, 17.2607, 0.08568), ('oms_2006', 'pl', 'M', 1075, -0.3521, 17.4237, 0.08599), ('oms_2006', 'pl', 'M', 1080, -0.3521, 17.5885, 0.08629),
        ('oms_2006', 'pl', 'M', 1085, -0.3521, 17.7553, 0.0866), ('oms_2006', 'pl', 'M', 1090, -0.3521, 17.9242, 0.08691), ('oms_2006', 'pl', 'M', 1095, -0.3521, 18.0954, 0.08723), ('oms_2006', 'pl', 'M', 1100, -0.3521, 18.2689, 0.08755),
        ('oms_2006', 'pt', 'F', 650, -0.3833, 7.2402, 0.09113), ('oms_2006', 'pt', 'F', 655, -0.3833, 7.3523, 0.09109), ('oms_2006', 'pt', 'F', 660, -0.3833, 7.463, 0.09104), ('oms_2006', 'pt', 'F', 665, -0.3833, 7.5724, 0.09099),
        ('oms_2006', 'pt', 'F', 670, -0.3833, 7.6806, 0.09094), ('oms_2006', 'pt', 'F', 675, -0.3833, 7.7874, 0.09088), ('oms_2006', 'pt', 'F', 680, -0.3833, 7.893, 0.09083), ('oms_2006', 'pt', 'F', 685, -0.3833, 7.9976, 0.09077),
        ('oms_2006', 'pt', 'F', 690, -0.3833, 8.1012, 0.09071), ('oms_2006', 'pt', 'F', 695, -0.3833, 8.2039, 0.09065), ('oms_2006', 'pt', 'F', 700, -0.3833, 8.3058, 0.09059), ('oms_2006', 'pt', 'F', 705, -0.3833, 8.4071, 0.09053),
        ('oms_2006', 'pt', 'F', 710, -0.3833, 8.5078, 0.09047), ('oms_2006', 'pt', 'F', 715, -0.3833, 8.6078, 0.09041), ('oms_2006', 'pt', 'F', 720, -0.3833, 8.707, 0.09035), ('oms_2006', 'pt', 'F', 725, -0.3833, 8.8053, 0.09028),
        ('oms_2006', 'pt', 'F', 730, -0.3833, 8.9025, 0.09022), ('oms_2006', 'pt', 'F', 735, -0.3833, 8.9983, 0.09016), ('oms_2006', 'pt', 'F', 740, -0.3833, 9.0928, 0.09009), ('oms_2006', 'pt', 'F', 745, -0.3833, 9.1862, 0.09003),
        ('oms_2006', 'pt', 'F', 750, -0.3833, 9.2786, 0.08996), ('oms_2006', 'pt', 'F', 755, -0.3833, 9.3703, 0.08989), ('oms_2006', 'pt', 'F', 760, -0.3833, 9.4617, 0.08983), ('oms_2006', 'pt', 'F', 765, -0.3833, 9.5533, 0.08976),
        ('oms_2006', 'pt', 'F', 770, -0.3833, 9.6456, 0.08969), ('oms_2006', 'pt', 'F', 775, -0.3833, 9.739, 0.08963), ('oms_2006', 'pt', 'F', 780, -0.3833, 9.8338, 0.08956), ('oms_2006', 'pt', 'F', 785, -0.3833, 9.9303, 0.0895),
        ('oms_2006', 'pt', 'F', 790, -0.3833, 10.0289, 0.08943), ('oms_2006', 'pt', 'F', 795, -0.3833, 10.1298, 0.08937), ('oms_2006', 'pt', 'F', 800, -0.3833, 10.2332, 0.08932), ('oms_2006', 'pt', 'F', 805, -0.3833, 10.3393, 0.08926),
        ('oms_2006', 'pt', 'F', 810, -0.3833, 10.4477, 0.08921), ('oms_2006', 'pt', 'F', 815, -0.3833, 10.5586, 0.08916), ('oms_2006', 'pt', 'F', 820, -0.3833, 10.6719, 0.08912), ('oms_2006', 'pt', 'F', 825, -0.3833, 10.7874, 0.08908),
        ('oms_2006', 'pt', 'F', 830, -0.3833, 10.9051, 0.08905), ('oms_2006', 'pt', 'F', 835, -0.3833, 11.0248, 0.08902), ('oms_2006', 'pt', 'F', 840, -0.3833, 11.1462, 0.08899), ('oms_2006', 'pt', 'F', 845, -0.3833, 11.2691, 0.08897),
        ('oms_2006', 'pt', 'F', 850, -0.3833, 11.3934, 0.08896), ('oms_2006', 'pt', 'F', 855, -0.3833, 11.5186, 0.08895), ('oms_2006', 'pt', 'F', 860, -0.3833, 11.6444, 0.08895), ('oms_2006', 'pt', 'F', 865, -0.3833, 11.7705, 0.08895),
        ('oms_2006', 'pt', 'F', 870, -0.3833, 11.8965, 0.08896), ('oms_2006', 'pt', 'F', 875, -0.3833, 12.0223, 0.08897), ('oms_2006', 'pt', 'F', 880, -0.3833, 12.1478, 0.08899), ('oms_2006', 'pt', 'F', 885, -0.3833, 12.2729, 0.08901),
        ('oms_2006', 'pt', 'F', 890, -0.3833, 12.3976, 0.08904), ('oms_2006', 'pt', 'F', 895, -0.3833, 12.522, 0.08907), ('oms_2006', 'pt', 'F', 900, -0.3833, 12.6461, 0.08911), ('oms_2006', 'pt', 'F', 905, -0.3833, 12.77, 0.08915),
        ('oms_2006', 'pt', 'F', 910, -0.3833, 12.8939, 0.0892), ('oms_2006', 'pt', 'F', 915, -0.3833, 13.0177, 0.08925), ('oms_2006', 'pt', 'F', 920, -0.3833, 13.1415, 0.08931), ('oms_2006', 'pt', 'F', 925, -0.3833, 13.2654, 0.08937),
        ('oms_2006', 'pt', 'F', 930, -0.3833, 13.3896, 0.08944), ('oms_2006', 'pt', 'F', 935, -0.3833, 13.5142, 0.08951), ('oms_2006', 'pt', 'F', 940, -0.3833, 13.6393, 0.08959), ('oms_2006', 'pt', 'F', 945, -0.3833, 13.765, 0.08967),
        ('oms_2006', 'pt', 'F', 950, -0.3833, 13.8914, 0.08975), ('oms_2006', 'pt', 'F', 955, -0.3833, 14.0186, 0.08984), ('oms_2006', 'pt', 'F', 960, -0.3833, 14.1466, 0.08994), ('oms_2006', 'pt', 'F', 965, -0.3833, 14.2757, 0.09004),
        ('oms_2006', 'pt', 'F', 970, -0.3833, 14.4059, 0.09015), ('oms_2006', 'pt', 'F', 975, -0.3833, 14.5376, 0.09026), ('oms_2006', 'pt', 'F', 980, -0.3833, 14.671, 0.09037), ('oms_2006', 'pt', 'F', 985, -0.3833, 14.8062, 0.09049),
        ('oms_2006', 'pt', 'F', 990, -0.3833, 14.9434, 0.09062), ('oms_2006', 'pt', 'F', 995, -0.3833, 15.0828, 0.09075), ('oms_2006', 'pt', 'F', 1000, -0.3833, 15.2246, 0.09088), ('oms_2006', 'pt', 'F', 1005, -0.3833, 15.3687, 0.09102),
        ('oms_2006', 'pt', 'F', 1010, -0.3833, 15.5154, 0.09116), ('oms_2006', 'pt', 'F', 1015, -0.3833, 15.6646, 0.09131), ('oms_2006', 'pt', 'F', 1020, -0.3833, 15.8164, 0.09146), ('oms_2006', 'pt', 'F', 1025, -0.3833, 15.9707, 0.09161),
        ('oms_2006', 'pt', 'F', 1030, -0.3833, 16.1276, 0.09177), ('oms_2006', 'pt', 'F', 1035, -0.3833, 16.287, 0.09193), ('oms_2006', 'pt', 'F', 1040, -0.3833, 16.4488, 0.09209), ('oms_2006', 'pt', 'F', 1045, -0.3833, 16.6131, 0.09226),
        ('oms_2006', 'pt', 'F', 1050, -0.3833, 16.78, 0.09243), ('oms_2006', 'pt', 'F', 1055, -0.3833, 16.9496, 0.09261), ('oms_2006', 'pt', 'F', 1060, -0.3833, 17.122, 0.09278), ('oms_2006', 'pt', 'F', 1065, -0.3833, 17.2973, 0.09296),
        ('oms_2006', 'pt', 'F', 1070, -0.3833, 17.4755, 0.09315), ('oms_2006', 'pt', 'F', 1075, -0.3833, 17.6567, 0.09333), ('oms_2006', 'pt', 'F', 1080, -0.3833, 17.8407, 0.09352), ('oms_2006', 'pt', 'F', 1085, -0.3833, 18.0277, 0.09371),
        ('oms_2006', 'pt', 'F', 1090, -0.3833, 18.2174, 0.0939), ('oms_2006', 'pt', 'F', 1095, -0.3833, 18.4096, 0.09409), ('oms_2006', 'pt', 'F', 1100, -0.3833, 18.6043, 0.09428), ('oms_2006', 'pt', 'F', 1105, -0.3833, 18.8015, 0.09448),
        ('oms_2006', 'pt', 'F', 1110, -0.3833, 19.0009, 0.09467), ('oms_2006', 'pt', 'F', 1115, -0.3833, 19.2024, 0.09487), ('oms_2006', 'pt', 'F', 1120, -0.3833, 19.406, 0.09507), ('oms_2006', 'pt', 'F', 1125, -0.3833, 19.6116, 0.09527),
        ('oms_2006', 'pt', 'F', 1130, -0.3833, 19.819, 0.09546), ('oms_2006', 'pt', 'F', 1135, -0.3833, 20.028, 0.09566), ('oms_2006', 'pt', 'F', 1140, -0.3833, 20.2385, 0.09586), ('oms_2006', 'pt', 'F', 1145, -0.3833, 20.4502, 0.09606),
        ('oms_2006', 'pt', 'F', 1150, -0.3833, 20.6629, 0.09626), ('oms_2006', 'pt', 'F', 1155, -0.3833, 20.8766, 0.09646), ('oms_2006', 'pt', 'F', 1160, -0.3833, 21.0909, 0.09666), ('oms_2006', 'pt', 'F', 1165, -0.3833, 21.3059, 0.09686),
        ('oms_2006', 'pt', 'F', 1170, -0.3833, 21.5213, 0.09707), ('oms_2006', 'pt', 'F', 1175, -0.3833, 21.737, 0.09727), ('oms_2006', 'pt', 'F', 1180, -0.3833, 21.9529, 0.09747), ('oms_2006', 'pt', 'F', 1185, -0.3833, 22.169, 0.09767),
        ('oms_2006', 'pt', 'F', 1190, -0.3833, 22.3851, 0.09788), ('oms_2006', 'pt', 'F', 1195, -0.3833, 22.6012, 0.09808), ('oms_2006', 'pt', 'F', 1200, -0.3833, 22.8173, 0.09828), ('oms_2006', 'pt', 'M', 650, -0.3521, 7.4327, 0.08217),
        ('oms_2006', 'pt', 'M', 655, -0.3521, 7.5504, 0.08214), ('oms_2006', 'pt', 'M', 660, -0.3521, 7.6673, 0.08212), ('oms_2006', 'pt', 'M', 665, -0.3521, 7.7834, 0.08212), ('oms_2006', 'pt', 'M', 670, -0.3521, 7.8986, 0.08213),
        ('oms_2006', 'pt', 'M', 675, -0.3521, 8.0132, 0.08214), ('oms_2006', 'pt', 'M', 680, -0.3521, 8.1272, 0.08217), ('oms_2006', 'pt', 'M', 685, -0.3521, 8.241, 0.08221), ('oms_2006', 'pt', 'M', 690, -0.3521, 8.3547, 0.08226),
        ('oms_2006', 'pt', 'M', 695, -0.3521, 8.468, 0.08231), ('oms_2006', 'pt', 'M', 700, -0.3521, 8.5808, 0.08237), ('oms_2006', 'pt', 'M', 705, -0.3521, 8.6927, 0.08243), ('oms_2006', 'pt', 'M', 710, -0.3521, 8.8036, 0.0825),
        ('oms_2006', 'pt', 'M', 715, -0.3521, 8.9135, 0.08257), ('oms_2006', 'pt', 'M', 720, -0.3521, 9.0221, 0.08264), ('oms_2006', 'pt', 'M', 725, -0.3521, 9.1292, 0.08272), ('oms_2006', 'pt', 'M', 730, -0.3521, 9.2347, 0.08278),
        ('oms_2006', 'pt', 'M', 735, -0.3521, 9.339, 0.08285), ('oms_2006', 'pt', 'M', 740, -0.3521, 9.442, 0.08292), ('oms_2006', 'pt', 'M', 745, -0.3521, 9.5438, 0.08298), ('oms_2006', 'pt', 'M', 750, -0.3521, 9.644, 0.08303),
        ('oms_2006', 'pt', 'M', 755, -0.3521, 9.7425, 0.08308), ('oms_2006', 'pt', 'M', 760, -0.3521, 9.8392, 0.08312), ('oms_2006', 'pt', 'M', 765, -0.3521, 9.9341, 0.08315), ('oms_2006', 'pt', 'M', 770, -0.3521, 10.0274, 0.08317),
        ('oms_2006', 'pt', 'M', 775, -0.3521, 10.1194, 0.08318), ('oms_2006', 'pt', 'M', 780, -0.3521, 10.2105, 0.08317), ('oms_2006', 'pt', 'M', 785, -0.3521, 10.3012, 0.08315), ('oms_2006', 'pt', 'M', 790, -0.3521, 10.3923, 0.08311),
        ('oms_2006', 'pt', 'M', 795, -0.3521, 10.4845, 0.08305), ('oms_2006', 'pt', 'M', 800, -0.3521, 10.5781, 0.08298), ('oms_2006', 'pt', 'M', 805, -0.3521, 10.6737, 0.0829), ('oms_2006', 'pt', 'M', 810, -0.3521, 10.7718, 0.08279),
        ('oms_2006', 'pt', 'M', 815, -0.3521, 10.8728, 0.08268), ('oms_2006', 'pt', 'M', 820, -0.3521, 10.9772, 0.08255), ('oms_2006', 'pt', 'M', 825, -0.3521, 11.0851, 0.08241), ('oms_2006', 'pt', 'M', 830, -0.3521, 11.1966, 0.08225),
        ('oms_2006', 'pt', 'M', 835, -0.3521, 11.3114, 0.08209), ('oms_2006', 'pt', 'M', 840, -0.3521, 11.429, 0.08191), ('oms_2006', 'pt', 'M', 845, -0.3521, 11.549, 0.08174), ('oms_2006', 'pt', 'M', 850, -0.3521, 11.6707, 0.08156),
        ('oms_2006', 'pt', 'M', 855, -0.3521, 11.7937, 0.08138), ('oms_2006', 'pt', 'M', 860, -0.3521, 11.9173, 0.08121), ('oms_2006', 'pt', 'M', 865, -0.3521, 12.0411, 0.08105), ('oms_2006', 'pt', 'M', 870, -0.3521, 12.1645, 0.0809),
        ('oms_2006', 'pt', 'M', 875, -0.3521, 12.2871, 0.08076), ('oms_2006', 'pt', 'M', 880, -0.3521, 12.4089, 0.08064), ('oms_2006', 'pt', 'M', 885, -0.3521, 12.5298, 0.08054), ('oms_2006', 'pt', 'M', 890, -0.3521, 12.6495, 0.08045),
        ('oms_2006', 'pt', 'M', 895, -0.3521, 12.7683, 0.08038), ('oms_2006', 'pt', 'M', 900, -0.3521, 12.8864, 0.08032), ('oms_2006', 'pt', 'M', 905, -0.3521, 13.0038, 0.08028), ('oms_2006', 'pt', 'M', 910, -0.3521, 13.1209, 0.08025),
        ('oms_2006', 'pt', 'M', 915, -0.3521, 13.2376, 0.08024), ('oms_2006', 'pt', 'M', 920, -0.3521, 13.3541, 0.08025), ('oms_2006', 'pt', 'M', 925, -0.3521, 13.4705, 0.08027), ('oms_2006', 'pt', 'M', 930, -0.3521, 13.587, 0.08031),
        ('oms_2006', 'pt', 'M', 935, -0.3521, 13.7041, 0.08036), ('oms_2006', 'pt', 'M', 940, -0.3521, 13.8217, 0.08043), ('oms_2006', 'pt', 'M', 945, -0.3521, 13.9403, 0.08051), ('oms_2006', 'pt', 'M', 950, -0.3521, 14.06, 0.0806),
        ('oms_2006', 'pt', 'M', 955, -0.3521, 14.1811, 0.08071), ('oms_2006', 'pt', 'M', 960, -0.3521, 14.3037, 0.08083), ('oms_2006', 'pt', 'M', 965, -0.3521, 14.4282, 0.08097), ('oms_2006', 'pt', 'M', 970, -0.3521, 14.5547, 0.08112),
        ('oms_2006', 'pt', 'M', 975, -0.3521, 14.6832, 0.08129), ('oms_2006', 'pt', 'M', 980, -0.3521, 14.814, 0.08146), ('oms_2006', 'pt', 'M', 985, -0.3521, 14.9468, 0.08165), ('oms_2006', 'pt', 'M', 990, -0.3521, 15.0818, 0.08185),
        ('oms_2006', 'pt', 'M', 995, -0.3521, 15.2187, 0.08206), ('oms_2006', 'pt', 'M', 1000, -0.3521, 15.3576, 0.08229), ('oms_2006', 'pt', 'M', 1005, -0.3521, 15.4985, 0.08252), ('oms_2006', 'pt', 'M', 1010, -0.3521, 15.6412, 0.08277),
        ('oms_2006', 'pt', 'M', 1015, -0.3521, 15.7857, 0.08302), ('oms_2006', 'pt', 'M', 1020, -0.3521, 15.932, 0.08328), ('oms_2006', 'pt', 'M', 1025, -0.3521, 16.0801, 0.08354), ('oms_2006', 'pt', 'M', 1030, -0.3521, 16.2298, 0.08381),
        ('oms_2006', 'pt', 'M', 1035, -0.3521, 16.3812, 0.08408), ('oms_2006', 'pt', 'M', 1040, -0.3521, 16.5342, 0.08436), ('oms_2006', 'pt', 'M', 1045, -0.3521, 16.6889, 0.08464), ('oms_2006', 'pt', 'M', 1050, -0.3521, 16.8454, 0.08493),
        ('oms_2006', 'pt', 'M', 1055, -0.3521, 17.0036, 0.08521), ('oms_2006', 'pt', 'M', 1060, -0.3521, 17.1637, 0.08551), ('oms_2006', 'pt', 'M', 1065, -0.3521, 17.3256, 0.0858), ('oms_2006', 'pt', 'M', 1070, -0.3521, 17.4894, 0.08611),
        ('oms_2006', 'pt', 'M', 1075, -0.3521, 17.655, 0.08641), ('oms_2006', 'pt', 'M', 1080, -0.3521, 17.8226, 0.08673), ('oms_2006', 'pt', 'M', 1085, -0.3521, 17.9924, 0.08704), ('oms_2006', 'pt', 'M', 1090, -0.3521, 18.1645, 0.08736),
        ('oms_2006', 'pt', 'M', 1095, -0.3521, 18.339, 0.08768), ('oms_2006', 'pt', 'M', 1100, -0.3521, 18.5158, 0.088), ('oms_2006', 'pt', 'M', 1105, -0.3521, 18.6948, 0.08832), ('oms_2006', 'pt', 'M', 1110, -0.3521, 18.8759, 0.08864),
        ('oms_2006', 'pt', 'M', 1115, -0.3521, 19.059, 0.08896), ('oms_2006', 'pt', 'M', 1120, -0.3521, 19.2439, 0.08928), ('oms_2006', 'pt', 'M', 1125, -0.3521, 19.4304, 0.0896), ('oms_2006', 'pt', 'M', 1130, -0.3521, 19.6185, 0.08991),
        ('oms_2006', 'pt', 'M', 1135, -0.3521, 19.8081, 0.09022), ('oms_2006', 'pt', 'M', 1140, -0.3521, 19.999, 0.09054), ('oms_2006', 'pt', 'M', 1145, -0.3521, 20.1912, 0.09085), ('oms_2006', 'pt', 'M', 1150, -0.3521, 20.3846, 0.09116),
        ('oms_2006', 'pt', 'M', 1155, -0.3521, 20.5789, 0.09147), ('oms_2006', 'pt', 'M', 1160, -0.3521, 20.7741, 0.09177), ('oms_2006', 'pt', 'M', 1165, -0.3521, 20.97, 0.09208), ('oms_2006', 'pt', 'M', 1170, -0.3521, 21.1666, 0.09239),
        ('oms_2006', 'pt', 'M', 1175, -0.3521, 21.3636, 0.0927), ('oms_2006', 'pt', 'M', 1180, -0.3521, 21.5611, 0.093), ('oms_2006', 'pt', 'M', 1185, -0.3521, 21.7588, 0.09331), ('oms_2006', 'pt', 'M', 1190, -0.3521, 21.9568, 0.09362),
        ('oms_2006', 'pt', 'M', 1195, -0.3521, 22.1549, 0.09393), ('oms_2006', 'pt', 'M', 1200, -0.3521, 22.353, 0.09424), ('oms_2006', 'te', 'F', 0, 1, 49.1477, 0.0379), ('oms_2006', 'te', 'F', 30, 1, 53.6872, 0.0364),
        ('oms_2006', 'te', 'F', 61, 1, 57.0673, 0.03568), ('oms_2006', 'te', 'F', 91, 1, 59.8029, 0.0352), ('oms_2006', 'te', 'F', 122, 1, 62.0899, 0.03486), ('oms_2006', 'te', 'F', 152, 1, 64.0301, 0.03463),
        ('oms_2006', 'te', 'F', 183, 1, 65.7311, 0.03448), ('oms_2006', 'te', 'F', 213, 1, 67.2873, 0.03441), ('oms_2006', 'te', 'F', 244, 1, 68.7498, 0.0344), ('oms_2006', 'te', 'F', 274, 1, 70.1435, 0.03444),
        ('oms_2006', 'te', 'F', 304, 1, 71.4818, 0.03452), ('oms_2006', 'te', 'F', 335, 1, 72.771, 0.03464), ('oms_2006', 'te', 'F', 365, 1, 74.015, 0.03479), ('oms_2006', 'te', 'F', 396, 1, 75.2176, 0.03496),
        ('oms_2006', 'te', 'F', 426, 1, 76.3817, 0.03514), ('oms_2006', 'te', 'F', 457, 1, 77.5099, 0.03534), ('oms_2006', 'te', 'F', 487, 1, 78.6055, 0.03555), ('oms_2006', 'te', 'F', 517, 1, 79.671, 0.03576),
        ('oms_2006', 'te', 'F', 548, 1, 80.7079, 0.03598), ('oms_2006', 'te', 'F', 578, 1, 81.7182, 0.0362), ('oms_2006', 'te', 'F', 609, 1, 82.7036, 0.03643), ('oms_2006', 'te', 'F', 639, 1, 83.6654, 0.03666),
        ('oms_2006', 'te', 'F', 670, 1, 84.604, 0.03688), ('oms_2006', 'te', 'F', 700, 1, 85.5202, 0.03711), ('oms_2006', 'te', 'F', 730, 1, 85.7153, 0.03764), ('oms_2006', 'te', 'F', 761, 1, 86.5904, 0.03786),
        ('oms_2006', 'te', 'F', 791, 1, 87.4462, 0.03808), ('oms_2006', 'te', 'F', 822, 1, 88.283, 0.0383), ('oms_2006', 'te', 'F', 852, 1, 89.1004, 0.03851), ('oms_2006', 'te', 'F', 883, 1, 89.8991, 0.03872),
        ('oms_2006', 'te', 'F', 913, 1, 90.6797, 0.03893), ('oms_2006', 'te', 'F', 944, 1, 91.443, 0.03913), ('oms_2006', 'te', 'F', 974, 1, 92.1906, 0.03933), ('oms_2006', 'te', 'F', 1004, 1, 92.9239, 0.03952),
        ('oms_2006', 'te', 'F', 1035, 1, 93.6444, 0.03971), ('oms_2006', 'te', 'F', 1065, 1, 94.3533, 0.03989), ('oms_2006', 'te', 'F', 1096, 1, 95.0515, 0.04006), ('oms_2006', 'te', 'F', 1126, 1, 95.7399, 0.04024),
        ('oms_2006', 'te', 'F', 1157, 1, 96.4187, 0.04041), ('oms_2006', 'te', 'F', 1187, 1, 97.0885, 0.04057), ('oms_2006', 'te', 'F', 1218, 1, 97.7493, 0.04073), ('oms_2006', 'te', 'F', 1248, 1, 98.4015, 0.04089),
        ('oms_2006', 'te', 'F', 1278, 1, 99.0448, 0.04105), ('oms_2006', 'te', 'F', 1309, 1, 99.6795, 0.0412), ('oms_2006', 'te', 'F', 1339, 1, 100.3058, 0.04135), ('oms_2006', 'te', 'F', 1370, 1, 100.9238, 0.0415),
        ('oms_2006', 'te', 'F', 1400, 1, 101.5337, 0.04164), ('oms_2006', 'te', 'F', 1431, 1, 102.136, 0.04179), ('oms_2006', 'te', 'F', 1461, 1, 102.7312, 0.04193), ('oms_2006', 'te', 'F', 1491, 1, 103.3197, 0.04206),
        ('oms_2006', 'te', 'F', 1522, 1, 103.9021, 0.0422), ('oms_2006', 'te', 'F', 1552, 1, 104.4786, 0.04233), ('oms_2006', 'te', 'F', 1583, 1, 105.0494, 0.04246), ('oms_2006', 'te', 'F', 1613, 1, 105.6148, 0.04259),
        ('oms_2006', 'te', 'F', 1644, 1, 106.1748, 0.04272), ('oms_2006', 'te', 'F', 1674, 1, 106.7295, 0.04285), ('oms_2006', 'te', 'F', 1704, 1, 107.2788, 0.04298), ('oms_2006', 'te', 'F', 1735, 1, 107.8227, 0.0431),
        ('oms_2006', 'te', 'F', 1765, 1, 108.3613, 0.04322), ('oms_2006', 'te', 'F', 1796, 1, 108.8948, 0.04334), ('oms_2006', 'te', 'F', 1826, 1, 109.4233, 0.04347), ('oms_2006', 'te', 'M', 0, 1, 49.8842, 0.03795),
        ('oms_2006', 'te', 'M', 30, 1, 54.7244, 0.03557), ('oms_2006', 'te', 'M', 61, 1, 58.4249, 0.03424), ('oms_2006', 'te', 'M', 91, 1, 61.4292, 0.03328), ('oms_2006', 'te', 'M', 122, 1, 63.886, 0.03257),
        ('oms_2006', 'te', 'M', 152, 1, 65.9026, 0.03204), ('oms_2006', 'te', 'M', 183, 1, 67.6236, 0.03165), ('oms_2006', 'te', 'M', 213, 1, 69.1645, 0.03139), ('oms_2006', 'te', 'M', 244, 1, 70.5994, 0.03124),
        ('oms_2006', 'te', 'M', 274, 1, 71.9687, 0.03117), ('oms_2006', 'te', 'M', 304, 1, 73.2812, 0.03118), ('oms_2006', 'te', 'M', 335, 1, 74.5388, 0.03125), ('oms_2006', 'te', 'M', 365, 1, 75.7488, 0.03137),
        ('oms_2006', 'te', 'M', 396, 1, 76.9186, 0.03154), ('oms_2006', 'te', 'M', 426, 1, 78.0497, 0.03174), ('oms_2006', 'te', 'M', 457, 1, 79.1458, 0.03197), ('oms_2006', 'te', 'M', 487, 1, 80.2113, 0.03222),
        ('oms_2006', 'te', 'M', 517, 1, 81.2487, 0.0325), ('oms_2006', 'te', 'M', 548, 1, 82.2587, 0.03279), ('oms_2006', 'te', 'M', 578, 1, 83.2418, 0.0331), ('oms_2006', 'te', 'M', 609, 1, 84.1996, 0.03342),
        ('oms_2006', 'te', 'M', 639, 1, 85.1348, 0.03376), ('oms_2006', 'te', 'M', 670, 1, 86.0477, 0.0341), ('oms_2006', 'te', 'M', 700, 1, 86.941, 0.03445), ('oms_2006', 'te', 'M', 730, 1, 87.1161, 0.03507),
        ('oms_2006', 'te', 'M', 761, 1, 87.972, 0.03542), ('oms_2006', 'te', 'M', 791, 1, 88.8065, 0.03576), ('oms_2006', 'te', 'M', 822, 1, 89.6197, 0.0361), ('oms_2006', 'te', 'M', 852, 1, 90.412, 0.03642),
        ('oms_2006', 'te', 'M', 883, 1, 91.1828, 0.03674), ('oms_2006', 'te', 'M', 913, 1, 91.9327, 0.03704), ('oms_2006', 'te', 'M', 944, 1, 92.6631, 0.03733), ('oms_2006', 'te', 'M', 974, 1, 93.3753, 0.03761),
        ('oms_2006', 'te', 'M', 1004, 1, 94.0711, 0.03787), ('oms_2006', 'te', 'M', 1035, 1, 94.7532, 0.03812), ('oms_2006', 'te', 'M', 1065, 1, 95.4236, 0.03836), ('oms_2006', 'te', 'M', 1096, 1, 96.0835, 0.03858),
        ('oms_2006', 'te', 'M', 1126, 1, 96.7337, 0.03879), ('oms_2006', 'te', 'M', 1157, 1, 97.3749, 0.039), ('oms_2006', 'te', 'M', 1187, 1, 98.0073, 0.03919), ('oms_2006', 'te', 'M', 1218, 1, 98.631, 0.03937),
        ('oms_2006', 'te', 'M', 1248, 1, 99.2459, 0.03954), ('oms_2006', 'te', 'M', 1278, 1, 99.8515, 0.03971), ('oms_2006', 'te', 'M', 1309, 1, 100.4485, 0.03986), ('oms_2006', 'te', 'M', 1339, 1, 101.0374, 0.04002),
        ('oms_2006', 'te', 'M', 1370, 1, 101.6186, 0.04016), ('oms_2006', 'te', 'M', 1400, 1, 102.1933, 0.04031), ('oms_2006', 'te', 'M', 1431, 1, 102.7625, 0.04045), ('oms_2006', 'te', 'M', 1461, 1, 103.3273, 0.04059),
        ('oms_2006', 'te', 'M', 1491, 1, 103.8886, 0.04073), ('oms_2006', 'te', 'M', 1522, 1, 104.4473, 0.04086), ('oms_2006', 'te', 'M', 1552, 1, 105.0041, 0.041), ('oms_2006', 'te', 'M', 1583, 1, 105.5596, 0.04113),
        ('oms_2006', 'te', 'M', 1613, 1, 106.1138, 0.04126), ('oms_2006', 'te', 'M', 1644, 1, 106.6668, 0.04139), ('oms_2006', 'te', 'M', 1674, 1, 107.2188, 0.04152), ('oms_2006', 'te', 'M', 1704, 1, 107.7697, 0.04165),
        ('oms_2006', 'te', 'M', 1735, 1, 108.3198, 0.04177), ('oms_2006', 'te', 'M', 1765, 1, 108.8689, 0.0419), ('oms_2006', 'te', 'M', 1796, 1, 109.417, 0.04202), ('oms_2006', 'te', 'M', 1826, 1, 109.9638, 0.04214),
        ('oms_2007', 'imc', 'F', 1857, -0.8886, 15.2441, 0.09692), ('oms_2007', 'imc', 'F', 1887, -0.9068, 15.2434, 0.09738), ('oms_2007', 'imc', 'F', 1918, -0.9248, 15.2433, 0.09783), ('oms_2007', 'imc', 'F', 1948, -0.9427, 15.2438, 0.09829),
        ('oms_2007', 'imc', 'F', 1978, -0.9605, 15.2448, 0.09875), ('oms_2007', 'imc', 'F', 2009, -0.978, 15.2464, 0.0992), ('oms_2007', 'imc', 'F', 2039, -0.9954, 15.2487, 0.09966), ('oms_2007', 'imc', 'F', 2070, -1.0126, 15.2516, 0.10012),
        ('oms_2007', 'imc', 'F', 2100, -1.0296, 15.2551, 0.10058), ('oms_2007', 'imc', 'F', 2131, -1.0464, 15.2592, 0.10104), ('oms_2007', 'imc', 'F', 2161, -1.063, 15.2641, 0.10149), ('oms_2007', 'imc', 'F', 2192, -1.0794, 15.2697, 0.10195),
        ('oms_2007', 'imc', 'F', 2222, -1.0956, 15.276, 0.10241), ('oms_2007', 'imc', 'F', 2252, -1.1115, 15.2831, 0.10287), ('oms_2007', 'imc', 'F', 2283, -1.1272, 15.2911, 0.10333), ('oms_2007', 'imc', 'F', 2313, -1.1427, 15.2998, 0.10379),
        ('oms_2007', 'imc', 'F', 2344, -1.1579, 15.3095, 0.10425), ('oms_2007', 'imc', 'F', 2374, -1.1728, 15.32, 0.10471), ('oms_2007', 'imc', 'F', 2405, -1.1875, 15.3314, 0.10517), ('oms_2007', 'imc', 'F', 2435, -1.2019, 15.3439, 0.10562),
        ('oms_2007', 'imc', 'F', 2465, -1.216, 15.3572, 0.10608), ('oms_2007', 'imc', 'F', 2496, -1.2298, 15.3717, 0.10654), ('oms_2007', 'imc', 'F', 2526, -1.2433, 15.3871, 0.107), ('oms_2007', 'imc', 'F', 2557, -1.2565, 15.4036, 0.10746),
        ('oms_2007', 'imc', 'F', 2587, -1.2693, 15.4211, 0.10792), ('oms_2007', 'imc', 'F', 2618, -1.2819, 15.4397, 0.10837), ('oms_2007', 'imc', 'F', 2648, -1.2941, 15.4593, 0.10883), ('oms_2007', 'imc', 'F', 2678, -1.306, 15.4798, 0.10929),
        ('oms_2007', 'imc', 'F', 2709, -1.3175, 15.5014, 0.10974), ('oms_2007', 'imc', 'F', 2739, -1.3287, 15.524, 0.1102), ('oms_2007', 'imc', 'F', 2770, -1.3395, 15.5476, 0.11065), ('oms_2007', 'imc', 'F', 2800, -1.3499, 15.5723, 0.1111),
        ('oms_2007', 'imc', 'F', 2831, -1.36, 15.5979, 0.11156), ('oms_2007', 'imc', 'F', 2861, -1.3697, 15.6246, 0.11201), ('oms_2007', 'imc', 'F', 2892, -1.379, 15.6523, 0.11246), ('oms_2007', 'imc', 'F', 2922, -1.388, 15.681, 0.11291),
        ('oms_2007', 'imc', 'F', 2952, -1.3966, 15.7107, 0.11335), ('oms_2007', 'imc', 'F', 2983, -1.4047, 15.7415, 0.1138), ('oms_2007', 'imc', 'F', 3013, -1.4125, 15.7732, 0.11424), ('oms_2007', 'imc', 'F', 3044, -1.4199, 15.8058, 0.11469),
        ('oms_2007', 'imc', 'F', 3074, -1.427, 15.8394, 0.11513), ('oms_2007', 'imc', 'F', 3105, -1.4336, 15.8738, 0.11557), ('oms_2007', 'imc', 'F', 3135, -1.4398, 15.909, 0.11601), ('oms_2007', 'imc', 'F', 3166, -1.4456, 15.9451, 0.11644),
        ('oms_2007', 'imc', 'F', 3196, -1.4511, 15.9818, 0.11688), ('oms_2007', 'imc', 'F', 3226, -1.4561, 16.0194, 0.11731), ('oms_2007', 'imc', 'F', 3257, -1.4607, 16.0575, 0.11774), ('oms_2007', 'imc', 'F', 3287, -1.465, 16.0964, 0.11816),
        ('oms_2007', 'imc', 'F', 3318, -1.4688, 16.1358, 0.11859), ('oms_2007', 'imc', 'F', 3348, -1.4723, 16.1759, 0.11901), ('oms_2007', 'imc', 'F', 3379, -1.4753, 16.2166, 0.11943), ('oms_2007', 'imc', 'F', 3409, -1.478, 16.258, 0.11985),
        ('oms_2007', 'imc', 'F', 3439, -1.4803, 16.2999, 0.12026), ('oms_2007', 'imc', 'F', 3470, -1.4823, 16.3425, 0.12067), ('oms_2007', 'imc', 'F', 3500, -1.4838, 16.3858, 0.12108), ('oms_2007', 'imc', 'F', 3531, -1.485, 16.4298, 0.12148),
        ('oms_2007', 'imc', 'F', 3561, -1.4859, 16.4746, 0.12188), ('oms_2007', 'imc', 'F', 3592, -1.4864, 16.52, 0.12228), ('oms_2007', 'imc', 'F', 3622, -1.4866, 16.5663, 0.12268), ('oms_2007', 'imc', 'F', 3652, -1.4864, 16.6133, 0.12307),
        ('oms_2007', 'imc', 'F', 3683, -1.4859, 16.6612, 0.12346), ('oms_2007', 'imc', 'F', 3713, -1.4851, 16.71, 0.12384), ('oms_2007', 'imc', 'F', 3744, -1.4839, 16.7595, 0.12422), ('oms_2007', 'imc', 'F', 3774, -1.4825, 16.81, 0.1246),
        ('oms_2007', 'imc', 'F', 3805, -1.4807, 16.8614, 0.12497), ('oms_2007', 'imc', 'F', 3835, -1.4787, 16.9136, 0.12534), ('oms_2007', 'imc', 'F', 3866, -1.4763, 16.9667, 0.12571), ('oms_2007', 'imc', 'F', 3896, -1.4737, 17.0208, 0.12607),
        ('oms_2007', 'imc', 'F', 3926, -1.4708, 17.0757, 0.12643), ('oms_2007', 'imc', 'F', 3957, -1.4677, 17.1316, 0.12678), ('oms_2007', 'imc', 'F', 3987, -1.4642, 17.1883, 0.12713), ('oms_2007', 'imc', 'F', 4018, -1.4606, 17.2459, 0.12748),
        ('oms_2007', 'imc', 'F', 4048, -1.4567, 17.3044, 0.12782), ('oms_2007', 'imc', 'F', 4079, -1.4526, 17.3637, 0.12816), ('oms_2007', 'imc', 'F', 4109, -1.4482, 17.4238, 0.12849), ('oms_2007', 'imc', 'F', 4140, -1.4436, 17.4847, 0.12882),
        ('oms_2007', 'imc', 'F', 4170, -1.4389, 17.5464, 0.12914), ('oms_2007', 'imc', 'F', 4200, -1.4339, 17.6088, 0.12946), ('oms_2007', 'imc', 'F', 4231, -1.4288, 17.6719, 0.12978), ('oms_2007', 'imc', 'F', 4261, -1.4235, 17.7357, 0.13009),
        ('oms_2007', 'imc', 'F', 4292, -1.418, 17.8001, 0.1304), ('oms_2007', 'imc', 'F', 4322, -1.4123, 17.8651, 0.1307), ('oms_2007', 'imc', 'F', 4353, -1.4065, 17.9306, 0.13099), ('oms_2007', 'imc', 'F', 4383, -1.4006, 17.9966, 0.13129),
        ('oms_2007', 'imc', 'F', 4413, -1.3945, 18.063, 0.13158), ('oms_2007', 'imc', 'F', 4444, -1.3883, 18.1297, 0.13186), ('oms_2007', 'imc', 'F', 4474, -1.3819, 18.1967, 0.13214), ('oms_2007', 'imc', 'F', 4505, -1.3755, 18.2639, 0.13241),
        ('oms_2007', 'imc', 'F', 4535, -1.3689, 18.3312, 0.13268), ('oms_2007', 'imc', 'F', 4566, -1.3621, 18.3986, 0.13295), ('oms_2007', 'imc', 'F', 4596, -1.3553, 18.466, 0.13321), ('oms_2007', 'imc', 'F', 4626, -1.3483, 18.5333, 0.13347),
        ('oms_2007', 'imc', 'F', 4657, -1.3413, 18.6006, 0.13372), ('oms_2007', 'imc', 'F', 4687, -1.3341, 18.6677, 0.13397), ('oms_2007', 'imc', 'F', 4718, -1.3269, 18.7346, 0.13421), ('oms_2007', 'imc', 'F', 4748, -1.3195, 18.8012, 0.13445),
        ('oms_2007', 'imc', 'F', 4779, -1.3121, 18.8675, 0.13469), ('oms_2007', 'imc', 'F', 4809, -1.3046, 18.9335, 0.13492), ('oms_2007', 'imc', 'F', 4840, -1.297, 18.9991, 0.13514), ('oms_2007', 'imc', 'F', 4870, -1.2894, 19.0642, 0.13537),
        ('oms_2007', 'imc', 'F', 4900, -1.2816, 19.1289, 0.13559), ('oms_2007', 'imc', 'F', 4931, -1.2739, 19.1931, 0.1358), ('oms_2007', 'imc', 'F', 4961, -1.2661, 19.2567, 0.13601), ('oms_2007', 'imc', 'F', 4992, -1.2583, 19.3197, 0.13622),
        ('oms_2007', 'imc', 'F', 5022, -1.2504, 19.382, 0.13642), ('oms_2007', 'imc', 'F', 5053, -1.2425, 19.4437, 0.13662), ('oms_2007', 'imc', 'F', 5083, -1.2345, 19.5045, 0.13681), ('oms_2007', 'imc', 'F', 5114, -1.2266, 19.5647, 0.137),
        ('oms_2007', 'imc', 'F', 5144, -1.2186, 19.624, 0.13719), ('oms_2007', 'imc', 'F', 5174, -1.2107, 19.6824, 0.13738), ('oms_2007', 'imc', 'F', 5205, -1.2027, 19.74, 0.13756), ('oms_2007', 'imc', 'F', 5235, -1.1947, 19.7966, 0.13774),
        ('oms_2007', 'imc', 'F', 5266, -1.1867, 19.8523, 0.13791), ('oms_2007', 'imc', 'F', 5296, -1.1788, 19.907, 0.13808), ('oms_2007', 'imc', 'F', 5327, -1.1708, 19.9607, 0.13825), ('oms_2007', 'imc', 'F', 5357, -1.1629, 20.0133, 0.13841),
        ('oms_2007', 'imc', 'F', 5387, -1.1549, 20.0648, 0.13858), ('oms_2007', 'imc', 'F', 5418, -1.147, 20.1152, 0.13873), ('oms_2007', 'imc', 'F', 5448, -1.139, 20.1644, 0.13889), ('oms_2007', 'imc', 'F', 5479, -1.1311, 20.2125, 0.13904),
        ('oms_2007', 'imc', 'F', 5509, -1.1232, 20.2595, 0.1392), ('oms_2007', 'imc', 'F', 5540, -1.1153, 20.3053, 0.13934), ('oms_2007', 'imc', 'F', 5570, -1.1074, 20.3499, 0.13949), ('oms_2007', 'imc', 'F', 5600, -1.0996, 20.3934, 0.13963),
        ('oms_2007', 'imc', 'F', 5631, -1.0917, 20.4357, 0.13977), ('oms_2007', 'imc', 'F', 5661, -1.0838, 20.4769, 0.13991), ('oms_2007', 'imc', 'F', 5692, -1.076, 20.517, 0.14005), ('oms_2007', 'imc', 'F', 5722, -1.0681, 20.556, 0.14018),
        ('oms_2007', 'imc', 'F', 5753, -1.0603, 20.5938, 0.14031), ('oms_2007', 'imc', 'F', 5783, -1.0525, 20.6306, 0.14044), ('oms_2007', 'imc', 'F', 5814, -1.0447, 20.6663, 0.14057), ('oms_2007', 'imc', 'F', 5844, -1.0368, 20.7008, 0.1407),
        ('oms_2007', 'imc', 'F', 5874, -1.029, 20.7344, 0.14082), ('oms_2007', 'imc', 'F', 5905, -1.0212, 20.7668, 0.14094), ('oms_2007', 'imc', 'F', 5935, -1.0134, 20.7982, 0.14106), ('oms_2007', 'imc', 'F', 5966, -1.0055, 20.8286, 0.14118),
        ('oms_2007', 'imc', 'F', 5996, -0.9977, 20.858, 0.1413), ('oms_2007', 'imc', 'F', 6027, -0.9898, 20.8863, 0.14142), ('oms_2007', 'imc', 'F', 6057, -0.9819, 20.9137, 0.14153), ('oms_2007', 'imc', 'F', 6088, -0.974, 20.9401, 0.14164),
        ('oms_2007', 'imc', 'F', 6118, -0.9661, 20.9656, 0.14176), ('oms_2007', 'imc', 'F', 6148, -0.9582, 20.9901, 0.14187), ('oms_2007', 'imc', 'F', 6179, -0.9503, 21.0138, 0.14198), ('oms_2007', 'imc', 'F', 6209, -0.9423, 21.0367, 0.14208),
        ('oms_2007', 'imc', 'F', 6240, -0.9344, 21.0587, 0.14219), ('oms_2007', 'imc', 'F', 6270, -0.9264, 21.0801, 0.1423), ('oms_2007', 'imc', 'F', 6301, -0.9184, 21.1007, 0.1424), ('oms_2007', 'imc', 'F', 6331, -0.9104, 21.1206, 0.1425),
        ('oms_2007', 'imc', 'F', 6361, -0.9024, 21.1399, 0.14261), ('oms_2007', 'imc', 'F', 6392, -0.8944, 21.1586, 0.14271), ('oms_2007', 'imc', 'F', 6422, -0.8863, 21.1768, 0.14281), ('oms_2007', 'imc', 'F', 6453, -0.8783, 21.1944, 0.14291),
        ('oms_2007', 'imc', 'F', 6483, -0.8703, 21.2116, 0.14301), ('oms_2007', 'imc', 'F', 6514, -0.8623, 21.2282, 0.14311), ('oms_2007', 'imc', 'F', 6544, -0.8542, 21.2444, 0.1432), ('oms_2007', 'imc', 'F', 6574, -0.8462, 21.2603, 0.1433),
        ('oms_2007', 'imc', 'F', 6605, -0.8382, 21.2757, 0.1434), ('oms_2007', 'imc', 'F', 6635, -0.8301, 21.2908, 0.14349), ('oms_2007', 'imc', 'F', 6666, -0.8221, 21.3055, 0.14359), ('oms_2007', 'imc', 'F', 6696, -0.814, 21.32, 0.14368),
        ('oms_2007', 'imc', 'F', 6727, -0.806, 21.3341, 0.14377), ('oms_2007', 'imc', 'F', 6757, -0.798, 21.348, 0.14386), ('oms_2007', 'imc', 'F', 6788, -0.7899, 21.3617, 0.14396), ('oms_2007', 'imc', 'F', 6818, -0.7819, 21.3752, 0.14405),
        ('oms_2007', 'imc', 'F', 6848, -0.7738, 21.3884, 0.14414), ('oms_2007', 'imc', 'F', 6879, -0.7658, 21.4014, 0.14423), ('oms_2007', 'imc', 'F', 6909, -0.7577, 21.4143, 0.14432), ('oms_2007', 'imc', 'F', 6940, -0.7496, 21.4269, 0.14441),
        ('oms_2007', 'imc', 'M', 1857, -0.7387, 15.2641, 0.0839), ('oms_2007', 'imc', 'M', 1887, -0.7621, 15.2616, 0.08414), ('oms_2007', 'imc', 'M', 1918, -0.7856, 15.2604, 0.08439), ('oms_2007', 'imc', 'M', 1948, -0.8089, 15.2605, 0.08464),
        ('oms_2007', 'imc', 'M', 1978, -0.8322, 15.2619, 0.0849), ('oms_2007', 'imc', 'M', 2009, -0.8554, 15.2645, 0.08516), ('oms_2007', 'imc', 'M', 2039, -0.8785, 15.2684, 0.08543), ('oms_2007', 'imc', 'M', 2070, -0.9015, 15.2737, 0.0857),
        ('oms_2007', 'imc', 'M', 2100, -0.9243, 15.2801, 0.08597), ('oms_2007', 'imc', 'M', 2131, -0.9471, 15.2877, 0.08625), ('oms_2007', 'imc', 'M', 2161, -0.9697, 15.2965, 0.08653), ('oms_2007', 'imc', 'M', 2192, -0.9921, 15.3062, 0.08682),
        ('oms_2007', 'imc', 'M', 2222, -1.0144, 15.3169, 0.08711), ('oms_2007', 'imc', 'M', 2252, -1.0365, 15.3285, 0.08741), ('oms_2007', 'imc', 'M', 2283, -1.0584, 15.3408, 0.08771), ('oms_2007', 'imc', 'M', 2313, -1.0801, 15.354, 0.08802),
        ('oms_2007', 'imc', 'M', 2344, -1.1017, 15.3679, 0.08833), ('oms_2007', 'imc', 'M', 2374, -1.123, 15.3825, 0.08865), ('oms_2007', 'imc', 'M', 2405, -1.1441, 15.3978, 0.08898), ('oms_2007', 'imc', 'M', 2435, -1.1649, 15.4137, 0.08931),
        ('oms_2007', 'imc', 'M', 2465, -1.1856, 15.4302, 0.08964), ('oms_2007', 'imc', 'M', 2496, -1.206, 15.4473, 0.08998), ('oms_2007', 'imc', 'M', 2526, -1.2261, 15.465, 0.09033), ('oms_2007', 'imc', 'M', 2557, -1.246, 15.4832, 0.09068),
        ('oms_2007', 'imc', 'M', 2587, -1.2656, 15.5019, 0.09103), ('oms_2007', 'imc', 'M', 2618, -1.2849, 15.521, 0.09139), ('oms_2007', 'imc', 'M', 2648, -1.304, 15.5407, 0.09176), ('oms_2007', 'imc', 'M', 2678, -1.3228, 15.5608, 0.09213),
        ('oms_2007', 'imc', 'M', 2709, -1.3414, 15.5814, 0.09251), ('oms_2007', 'imc', 'M', 2739, -1.3596, 15.6023, 0.09289), ('oms_2007', 'imc', 'M', 2770, -1.3776, 15.6237, 0.09327), ('oms_2007', 'imc', 'M', 2800, -1.3953, 15.6455, 0.09366),
        ('oms_2007', 'imc', 'M', 2831, -1.4126, 15.6677, 0.09406), ('oms_2007', 'imc', 'M', 2861, -1.4297, 15.6903, 0.09445), ('oms_2007', 'imc', 'M', 2892, -1.4464, 15.7133, 0.09486), ('oms_2007', 'imc', 'M', 2922, -1.4629, 15.7368, 0.09526),
        ('oms_2007', 'imc', 'M', 2952, -1.479, 15.7606, 0.09567), ('oms_2007', 'imc', 'M', 2983, -1.4947, 15.7848, 0.09609), ('oms_2007', 'imc', 'M', 3013, -1.5101, 15.8094, 0.09651), ('oms_2007', 'imc', 'M', 3044, -1.5252, 15.8344, 0.09693),
        ('oms_2007', 'imc', 'M', 3074, -1.5399, 15.8597, 0.09735), ('oms_2007', 'imc', 'M', 3105, -1.5542, 15.8855, 0.09778), ('oms_2007', 'imc', 'M', 3135, -1.5681, 15.9116, 0.09821), ('oms_2007', 'imc', 'M', 3166, -1.5817, 15.9381, 0.09864),
        ('oms_2007', 'imc', 'M', 3196, -1.5948, 15.9651, 0.09907), ('oms_2007', 'imc', 'M', 3226, -1.6076, 15.9925, 0.09951), ('oms_2007', 'imc', 'M', 3257, -1.6199, 16.0205, 0.09994), ('oms_2007', 'imc', 'M', 3287, -1.6318, 16.049, 0.10038),
        ('oms_2007', 'imc', 'M', 3318, -1.6433, 16.0781, 0.10082), ('oms_2007', 'imc', 'M', 3348, -1.6544, 16.1078, 0.10126), ('oms_2007', 'imc', 'M', 3379, -1.6651, 16.1381, 0.1017), ('oms_2007', 'imc', 'M', 3409, -1.6753, 16.1692, 0.10214),
        ('oms_2007', 'imc', 'M', 3439, -1.6851, 16.2009, 0.10259), ('oms_2007', 'imc', 'M', 3470, -1.6944, 16.2333, 0.10303), ('oms_2007', 'imc', 'M', 3500, -1.7032, 16.2665, 0.10347), ('oms_2007', 'imc', 'M', 3531, -1.7116, 16.3004, 0.10391),
        ('oms_2007', 'imc', 'M', 3561, -1.7196, 16.3351, 0.10435), ('oms_2007', 'imc', 'M', 3592, -1.7266, 16.3704, 0.10478), ('oms_2007', 'imc', 'M', 3622, -1.7337, 16.4065, 0.10522), ('oms_2007', 'imc', 'M', 3652, -1.7407, 16.4433, 0.10566),
        ('oms_2007', 'imc', 'M', 3683, -1.7468, 16.4807, 0.10609), ('oms_2007', 'imc', 'M', 3713, -1.7525, 16.5189, 0.10652), ('oms_2007', 'imc', 'M', 3744, -1.7578, 16.5578, 0.10695), ('oms_2007', 'imc', 'M', 3774, -1.7626, 16.5974, 0.10738),
        ('oms_2007', 'imc', 'M', 3805, -1.767, 16.6376, 0.1078), ('oms_2007', 'imc', 'M', 3835, -1.771, 16.6786, 0.10823), ('oms_2007', 'imc', 'M', 3866, -1.7745, 16.7203, 0.10865), ('oms_2007', 'imc', 'M', 3896, -1.7777, 16.7628, 0.10906),
        ('oms_2007', 'imc', 'M', 3926, -1.7804, 16.8059, 0.10948), ('oms_2007', 'imc', 'M', 3957, -1.7828, 16.8497, 0.10989), ('oms_2007', 'imc', 'M', 3987, -1.7847, 16.8941, 0.1103), ('oms_2007', 'imc', 'M', 4018, -1.7862, 16.9392, 0.1107),
        ('oms_2007', 'imc', 'M', 4048, -1.7873, 16.985, 0.1111), ('oms_2007', 'imc', 'M', 4079, -1.7881, 17.0314, 0.1115), ('oms_2007', 'imc', 'M', 4109, -1.7884, 17.0784, 0.11189), ('oms_2007', 'imc', 'M', 4140, -1.7884, 17.1262, 0.11228),
        ('oms_2007', 'imc', 'M', 4170, -1.788, 17.1746, 0.11266), ('oms_2007', 'imc', 'M', 4200, -1.7873, 17.2236, 0.11304), ('oms_2007', 'imc', 'M', 4231, -1.7861, 17.2734, 0.11342), ('oms_2007', 'imc', 'M', 4261, -1.7846, 17.324, 0.11379),
        ('oms_2007', 'imc', 'M', 4292, -1.7828, 17.3752, 0.11415), ('oms_2007', 'imc', 'M', 4322, -1.7806, 17.4272, 0.11451), ('oms_2007', 'imc', 'M', 4353, -1.778, 17.4799, 0.11487), ('oms_2007', 'imc', 'M', 4383, -1.7751, 17.5334, 0.11522),
        ('oms_2007', 'imc', 'M', 4413, -1.7719, 17.5877, 0.11556), ('oms_2007', 'imc', 'M', 4444, -1.7684, 17.6427, 0.1159), ('oms_2007', 'imc', 'M', 4474, -1.7645, 17.6985, 0.11623), ('oms_2007', 'imc', 'M', 4505, -1.7604, 17.7551, 0.11656),
        ('oms_2007', 'imc', 'M', 4535, -1.7559, 17.8124, 0.11688), ('oms_2007', 'imc', 'M', 4566, -1.7511, 17.8704, 0.1172), ('oms_2007', 'imc', 'M', 4596, -1.7461, 17.9292, 0.11751), ('oms_2007', 'imc', 'M', 4626, -1.7408, 17.9887, 0.11781),
        ('oms_2007', 'imc', 'M', 4657, -1.7352, 18.0488, 0.11811), ('oms_2007', 'imc', 'M', 4687, -1.7293, 18.1096, 0.11841), ('oms_2007', 'imc', 'M', 4718, -1.7232, 18.171, 0.11869), ('oms_2007', 'imc', 'M', 4748, -1.7168, 18.233, 0.11898),
        ('oms_2007', 'imc', 'M', 4779, -1.7102, 18.2955, 0.11925), ('oms_2007', 'imc', 'M', 4809, -1.7033, 18.3586, 0.11952), ('oms_2007', 'imc', 'M', 4840, -1.6962, 18.4221, 0.11979), ('oms_2007', 'imc', 'M', 4870, -1.6888, 18.486, 0.12005),
        ('oms_2007', 'imc', 'M', 4900, -1.6811, 18.5502, 0.1203), ('oms_2007', 'imc', 'M', 4931, -1.6732, 18.6148, 0.12055), ('oms_2007', 'imc', 'M', 4961, -1.6651, 18.6795, 0.12079), ('oms_2007', 'imc', 'M', 4992, -1.6568, 18.7445, 0.12102),
        ('oms_2007', 'imc', 'M', 5022, -1.6482, 18.8095, 0.12125), ('oms_2007', 'imc', 'M', 5053, -1.6394, 18.8746, 0.12148), ('oms_2007', 'imc', 'M', 5083, -1.6304, 18.9398, 0.1217), ('oms_2007', 'imc', 'M', 5114, -1.6211, 19.005, 0.12191),
        ('oms_2007', 'imc', 'M', 5144, -1.6116, 19.0701, 0.12212), ('oms_2007', 'imc', 'M', 5174, -1.602, 19.1351, 0.12233), ('oms_2007', 'imc', 'M', 5205, -1.5921, 19.2, 0.12253), ('oms_2007', 'imc', 'M', 5235, -1.5821, 19.2648, 0.12272),
        ('oms_2007', 'imc', 'M', 5266, -1.5719, 19.3294, 0.12291), ('oms_2007', 'imc', 'M', 5296, -1.5615, 19.3937, 0.1231), ('oms_2007', 'imc', 'M', 5327, -1.551, 19.4578, 0.12328), ('oms_2007', 'imc', 'M', 5357, -1.5403, 19.5217, 0.12346),
        ('oms_2007', 'imc', 'M', 5387, -1.5294, 19.5853, 0.12363), ('oms_2007', 'imc', 'M', 5418, -1.5185, 19.6486, 0.1238), ('oms_2007', 'imc', 'M', 5448, -1.5074, 19.7117, 0.12396), ('oms_2007', 'imc', 'M', 5479, -1.4961, 19.7744, 0.12412),
        ('oms_2007', 'imc', 'M', 5509, -1.4848, 19.8367, 0.12428), ('oms_2007', 'imc', 'M', 5540, -1.4733, 19.8987, 0.12443), ('oms_2007', 'imc', 'M', 5570, -1.4617, 19.9603, 0.12458), ('oms_2007', 'imc', 'M', 5600, -1.45, 20.0215, 0.12473),
        ('oms_2007', 'imc', 'M', 5631, -1.4382, 20.0823, 0.12487), ('oms_2007', 'imc', 'M', 5661, -1.4263, 20.1427, 0.12501), ('oms_2007', 'imc', 'M', 5692, -1.4143, 20.2026, 0.12514), ('oms_2007', 'imc', 'M', 5722, -1.4022, 20.2621, 0.12528),
        ('oms_2007', 'imc', 'M', 5753, -1.39, 20.3211, 0.12541), ('oms_2007', 'imc', 'M', 5783, -1.3777, 20.3796, 0.12554), ('oms_2007', 'imc', 'M', 5814, -1.3653, 20.4376, 0.12567), ('oms_2007', 'imc', 'M', 5844, -1.3529, 20.4951, 0.12579),
        ('oms_2007', 'imc', 'M', 5874, -1.3403, 20.5521, 0.12591), ('oms_2007', 'imc', 'M', 5905, -1.3277, 20.6085, 0.12603), ('oms_2007', 'imc', 'M', 5935, -1.3149, 20.6644, 0.12615), ('oms_2007', 'imc', 'M', 5966, -1.3021, 20.7197, 0.12627),
        ('oms_2007', 'imc', 'M', 5996, -1.2892, 20.7745, 0.12638), ('oms_2007', 'imc', 'M', 6027, -1.2762, 20.8287, 0.1265), ('oms_2007', 'imc', 'M', 6057, -1.2631, 20.8824, 0.12661), ('oms_2007', 'imc', 'M', 6088, -1.2499, 20.9355, 0.12672),
        ('oms_2007', 'imc', 'M', 6118, -1.2366, 20.9881, 0.12683), ('oms_2007', 'imc', 'M', 6148, -1.2233, 21.04, 0.12694), ('oms_2007', 'imc', 'M', 6179, -1.2098, 21.0914, 0.12704), ('oms_2007', 'imc', 'M', 6209, -1.1962, 21.1423, 0.12715),
        ('oms_2007', 'imc', 'M', 6240, -1.1826, 21.1925, 0.12726), ('oms_2007', 'imc', 'M', 6270, -1.1688, 21.2423, 0.12736), ('oms_2007', 'imc', 'M', 6301, -1.155, 21.2914, 0.12746), ('oms_2007', 'imc', 'M', 6331, -1.141, 21.34, 0.12756),
        ('oms_2007', 'imc', 'M', 6361, -1.127, 21.388, 0.12767), ('oms_2007', 'imc', 'M', 6392, -1.1129, 21.4354, 0.12777), ('oms_2007', 'imc', 'M', 6422, -1.0986, 21.4822, 0.12787), ('oms_2007', 'imc', 'M', 6453, -1.0843, 21.5285, 0.12797),
        ('oms_2007', 'imc', 'M', 6483, -1.0699, 21.5742, 0.12807), ('oms_2007', 'imc', 'M', 6514, -1.0553, 21.6193, 0.12816), ('oms_2007', 'imc', 'M', 6544, -1.0407, 21.6638, 0.12826), ('oms_2007', 'imc', 'M', 6574, -1.026, 21.7077, 0.12836),
        ('oms_2007', 'imc', 'M', 6605, -1.0112, 21.751, 0.12845), ('oms_2007', 'imc', 'M', 6635, -0.9962, 21.7937, 0.12855), ('oms_2007', 'imc', 'M', 6666, -0.9812, 21.8358, 0.12864), ('oms_2007', 'imc', 'M', 6696, -0.9661, 21.8773, 0.12874),
        ('oms_2007', 'imc', 'M', 6727, -0.9509, 21.9182, 0.12883), ('oms_2007', 'imc', 'M', 6757, -0.9356, 21.9585, 0.12893), ('oms_2007', 'imc', 'M', 6788, -0.9202, 21.9982, 0.12902), ('oms_2007', 'imc', 'M', 6818, -0.9048, 22.0374, 0.12911),
        ('oms_2007', 'imc', 'M', 6848, -0.8892, 22.076, 0.1292), ('oms_2007', 'imc', 'M', 6879, -0.8735, 22.114, 0.1293), ('oms_2007', 'imc', 'M', 6909, -0.8578, 22.1514, 0.12939), ('oms_2007', 'imc', 'M', 6940, -0.8419, 22.1883, 0.12948),
        ('oms_2007', 'pe', 'F', 1857, -0.4681, 18.2579, 0.14295), ('oms_2007', 'pe', 'F', 1887, -0.4711, 18.4329, 0.1435), ('oms_2007', 'pe', 'F', 1918, -0.4742, 18.6073, 0.14404), ('oms_2007', 'pe', 'F', 1948, -0.4773, 18.7811, 0.14459),
        ('oms_2007', 'pe', 'F', 1978, -0.4803, 18.9545, 0.14514), ('oms_2007', 'pe', 'F', 2009, -0.4834, 19.1276, 0.14569), ('oms_2007', 'pe', 'F', 2039, -0.4864, 19.3004, 0.14624), ('oms_2007', 'pe', 'F', 2070, -0.4894, 19.473, 0.14679),
        ('oms_2007', 'pe', 'F', 2100, -0.4924, 19.6455, 0.14735), ('oms_2007', 'pe', 'F', 2131, -0.4954, 19.818, 0.1479), ('oms_2007', 'pe', 'F', 2161, -0.4984, 19.9908, 0.14845), ('oms_2007', 'pe', 'F', 2192, -0.5013, 20.1639, 0.149),
        ('oms_2007', 'pe', 'F', 2222, -0.5043, 20.3377, 0.14955), ('oms_2007', 'pe', 'F', 2252, -0.5072, 20.5124, 0.1501), ('oms_2007', 'pe', 'F', 2283, -0.51, 20.6885, 0.15065), ('oms_2007', 'pe', 'F', 2313, -0.5129, 20.8661, 0.1512),
        ('oms_2007', 'pe', 'F', 2344, -0.5157, 21.0457, 0.15175), ('oms_2007', 'pe', 'F', 2374, -0.5185, 21.2274, 0.1523), ('oms_2007', 'pe', 'F', 2405, -0.5213, 21.4113, 0.15284), ('oms_2007', 'pe', 'F', 2435, -0.524, 21.5979, 0.15339),
        ('oms_2007', 'pe', 'F', 2465, -0.5268, 21.7872, 0.15393), ('oms_2007', 'pe', 'F', 2496, -0.5294, 21.9795, 0.15448), ('oms_2007', 'pe', 'F', 2526, -0.5321, 22.1751, 0.15502), ('oms_2007', 'pe', 'F', 2557, -0.5347, 22.374, 0.15556),
        ('oms_2007', 'pe', 'F', 2587, -0.5372, 22.5762, 0.1561), ('oms_2007', 'pe', 'F', 2618, -0.5398, 22.7816, 0.15663), ('oms_2007', 'pe', 'F', 2648, -0.5423, 22.9904, 0.15717), ('oms_2007', 'pe', 'F', 2678, -0.5447, 23.2025, 0.1577),
        ('oms_2007', 'pe', 'F', 2709, -0.5471, 23.418, 0.15823), ('oms_2007', 'pe', 'F', 2739, -0.5495, 23.6369, 0.15876), ('oms_2007', 'pe', 'F', 2770, -0.5518, 23.8593, 0.15928), ('oms_2007', 'pe', 'F', 2800, -0.5541, 24.0853, 0.1598),
        ('oms_2007', 'pe', 'F', 2831, -0.5563, 24.3149, 0.16032), ('oms_2007', 'pe', 'F', 2861, -0.5585, 24.5482, 0.16084), ('oms_2007', 'pe', 'F', 2892, -0.5606, 24.7853, 0.16135), ('oms_2007', 'pe', 'F', 2922, -0.5627, 25.0262, 0.16186),
        ('oms_2007', 'pe', 'F', 2952, -0.5647, 25.271, 0.16237), ('oms_2007', 'pe', 'F', 2983, -0.5667, 25.5197, 0.16287), ('oms_2007', 'pe', 'F', 3013, -0.5686, 25.7721, 0.16337), ('oms_2007', 'pe', 'F', 3044, -0.5704, 26.0284, 0.16386),
        ('oms_2007', 'pe', 'F', 3074, -0.5722, 26.2883, 0.16435), ('oms_2007', 'pe', 'F', 3105, -0.574, 26.5519, 0.16483), ('oms_2007', 'pe', 'F', 3135, -0.5757, 26.819, 0.16532), ('oms_2007', 'pe', 'F', 3166, -0.5773, 27.0896, 0.16579),
        ('oms_2007', 'pe', 'F', 3196, -0.5789, 27.3635, 0.16626), ('oms_2007', 'pe', 'F', 3226, -0.5804, 27.6406, 0.16673), ('oms_2007', 'pe', 'F', 3257, -0.5819, 27.9208, 0.16719), ('oms_2007', 'pe', 'F', 3287, -0.5833, 28.204, 0.16764),
        ('oms_2007', 'pe', 'F', 3318, -0.5847, 28.4901, 0.16809), ('oms_2007', 'pe', 'F', 3348, -0.5859, 28.7791, 0.16854), ('oms_2007', 'pe', 'F', 3379, -0.5872, 29.0711, 0.16897), ('oms_2007', 'pe', 'F', 3409, -0.5883, 29.3663, 0.16941),
        ('oms_2007', 'pe', 'F', 3439, -0.5895, 29.6646, 0.16983), ('oms_2007', 'pe', 'F', 3470, -0.5905, 29.9663, 0.17025), ('oms_2007', 'pe', 'F', 3500, -0.5915, 30.2715, 0.17066), ('oms_2007', 'pe', 'F', 3531, -0.5925, 30.5805, 0.17107),
        ('oms_2007', 'pe', 'F', 3561, -0.5934, 30.8934, 0.17146), ('oms_2007', 'pe', 'F', 3592, -0.5942, 31.2105, 0.17186), ('oms_2007', 'pe', 'F', 3622, -0.595, 31.5319, 0.17224), ('oms_2007', 'pe', 'F', 3652, -0.5958, 31.8578, 0.17262),
        ('oms_2007', 'pe', 'M', 1857, -0.2026, 18.5057, 0.12988), ('oms_2007', 'pe', 'M', 1887, -0.213, 18.6802, 0.13028), ('oms_2007', 'pe', 'M', 1918, -0.2234, 18.8563, 0.13067), ('oms_2007', 'pe', 'M', 1948, -0.2338, 19.034, 0.13105),
        ('oms_2007', 'pe', 'M', 1978, -0.2443, 19.2132, 0.13142), ('oms_2007', 'pe', 'M', 2009, -0.2548, 19.394, 0.13178), ('oms_2007', 'pe', 'M', 2039, -0.2653, 19.5765, 0.13213), ('oms_2007', 'pe', 'M', 2070, -0.2758, 19.7607, 0.13246),
        ('oms_2007', 'pe', 'M', 2100, -0.2864, 19.9468, 0.13279), ('oms_2007', 'pe', 'M', 2131, -0.2969, 20.1344, 0.13311), ('oms_2007', 'pe', 'M', 2161, -0.3075, 20.3235, 0.13342), ('oms_2007', 'pe', 'M', 2192, -0.318, 20.5137, 0.13372),
        ('oms_2007', 'pe', 'M', 2222, -0.3285, 20.7052, 0.13402), ('oms_2007', 'pe', 'M', 2252, -0.339, 20.8979, 0.13432), ('oms_2007', 'pe', 'M', 2283, -0.3494, 21.0918, 0.13462), ('oms_2007', 'pe', 'M', 2313, -0.3598, 21.287, 0.13493),
        ('oms_2007', 'pe', 'M', 2344, -0.3701, 21.4833, 0.13523), ('oms_2007', 'pe', 'M', 2374, -0.3804, 21.681, 0.13554), ('oms_2007', 'pe', 'M', 2405, -0.3906, 21.8799, 0.13586), ('oms_2007', 'pe', 'M', 2435, -0.4007, 22.08, 0.13618),
        ('oms_2007', 'pe', 'M', 2465, -0.4107, 22.2813, 0.13652), ('oms_2007', 'pe', 'M', 2496, -0.4207, 22.4837, 0.13686), ('oms_2007', 'pe', 'M', 2526, -0.4305, 22.6872, 0.13722), ('oms_2007', 'pe', 'M', 2557, -0.4402, 22.8915, 0.13759),
        ('oms_2007', 'pe', 'M', 2587, -0.4499, 23.0968, 0.13797), ('oms_2007', 'pe', 'M', 2618, -0.4594, 23.3029, 0.13838), ('oms_2007', 'pe', 'M', 2648, -0.4688, 23.5101, 0.1388), ('oms_2007', 'pe', 'M', 2678, -0.4781, 23.7182, 0.13923),
        ('oms_2007', 'pe', 'M', 2709, -0.4873, 23.9272, 0.13969), ('oms_2007', 'pe', 'M', 2739, -0.4964, 24.1371, 0.14016), ('oms_2007', 'pe', 'M', 2770, -0.5053, 24.3479, 0.14065), ('oms_2007', 'pe', 'M', 2800, -0.5142, 24.5595, 0.14117),
        ('oms_2007', 'pe', 'M', 2831, -0.5229, 24.7722, 0.1417), ('oms_2007', 'pe', 'M', 2861, -0.5315, 24.9858, 0.14226), ('oms_2007', 'pe', 'M', 2892, -0.5399, 25.2005, 0.14284), ('oms_2007', 'pe', 'M', 2922, -0.5482, 25.4163, 0.14344),
        ('oms_2007', 'pe', 'M', 2952, -0.5564, 25.6332, 0.14407), ('oms_2007', 'pe', 'M', 2983, -0.5644, 25.8513, 0.14472), ('oms_2007', 'pe', 'M', 3013, -0.5722, 26.0706, 0.14539), ('oms_2007', 'pe', 'M', 3044, -0.5799, 26.2911, 0.14608),
        ('oms_2007', 'pe', 'M', 3074, -0.5873, 26.5128, 0.14679), ('oms_2007', 'pe', 'M', 3105, -0.5946, 26.7358, 0.14752), ('oms_2007', 'pe', 'M', 3135, -0.6017, 26.9602, 0.14828), ('oms_2007', 'pe', 'M', 3166, -0.6085, 27.1861, 0.14905),
        ('oms_2007', 'pe', 'M', 3196, -0.6152, 27.4137, 0.14984), ('oms_2007', 'pe', 'M', 3226, -0.6216, 27.6432, 0.15066), ('oms_2007', 'pe', 'M', 3257, -0.6278, 27.875, 0.15149), ('oms_2007', 'pe', 'M', 3287, -0.6337, 28.1092, 0.15233),
        ('oms_2007', 'pe', 'M', 3318, -0.6393, 28.3459, 0.15319), ('oms_2007', 'pe', 'M', 3348, -0.6446, 28.5854, 0.15406), ('oms_2007', 'pe', 'M', 3379, -0.6496, 28.8277, 0.15493), ('oms_2007', 'pe', 'M', 3409, -0.6543, 29.0731, 0.15581),
        ('oms_2007', 'pe', 'M', 3439, -0.6585, 29.3217, 0.1567), ('oms_2007', 'pe', 'M', 3470, -0.6624, 29.5736, 0.1576), ('oms_2007', 'pe', 'M', 3500, -0.6659, 29.8289, 0.1585), ('oms_2007', 'pe', 'M', 3531, -0.6689, 30.0877, 0.1594),
        ('oms_2007', 'pe', 'M', 3561, -0.6714, 30.3501, 0.16031), ('oms_2007', 'pe', 'M', 3592, -0.6735, 30.616, 0.16122), ('oms_2007', 'pe', 'M', 3622, -0.6752, 30.8854, 0.16213), ('oms_2007', 'pe', 'M', 3652, -0.6764, 31.1586, 0.16305),
        ('oms_2007', 'te', 'F', 1857, 1, 109.6016, 0.04355), ('oms_2007', 'te', 'F', 1887, 1, 110.1258, 0.04364), ('oms_2007', 'te', 'F', 1918, 1, 110.6451, 0.04373), ('oms_2007', 'te', 'F', 1948, 1, 111.1596, 0.04382),
        ('oms_2007', 'te', 'F', 1978, 1, 111.6696, 0.0439), ('oms_2007', 'te', 'F', 2009, 1, 112.1753, 0.04399), ('oms_2007', 'te', 'F', 2039, 1, 112.6767, 0.04407), ('oms_2007', 'te', 'F', 2070, 1, 113.174, 0.04415),
        ('oms_2007', 'te', 'F', 2100, 1, 113.6672, 0.04423), ('oms_2007', 'te', 'F', 2131, 1, 114.1565, 0.04431), ('oms_2007', 'te', 'F', 2161, 1, 114.6421, 0.04439), ('oms_2007', 'te', 'F', 2192, 1, 115.1244, 0.04447),
        ('oms_2007', 'te', 'F', 2222, 1, 115.6039, 0.04454), ('oms_2007', 'te', 'F', 2252, 1, 116.0812, 0.04461), ('oms_2007', 'te', 'F', 2283, 1, 116.5568, 0.04469), ('oms_2007', 'te', 'F', 2313, 1, 117.0311, 0.04475),
        ('oms_2007', 'te', 'F', 2344, 1, 117.5044, 0.04482), ('oms_2007', 'te', 'F', 2374, 1, 117.9769, 0.04489), ('oms_2007', 'te', 'F', 2405, 1, 118.4489, 0.04495), ('oms_2007', 'te', 'F', 2435, 1, 118.9208, 0.04502),
        ('oms_2007', 'te', 'F', 2465, 1, 119.3926, 0.04508), ('oms_2007', 'te', 'F', 2496, 1, 119.8648, 0.04514), ('oms_2007', 'te', 'F', 2526, 1, 120.3374, 0.0452), ('oms_2007', 'te', 'F', 2557, 1, 120.8105, 0.04525),
        ('oms_2007', 'te', 'F', 2587, 1, 121.2843, 0.04531), ('oms_2007', 'te', 'F', 2618, 1, 121.7587, 0.04536), ('oms_2007', 'te', 'F', 2648, 1, 122.2338, 0.04542), ('oms_2007', 'te', 'F', 2678, 1, 122.7098, 0.04547),
        ('oms_2007', 'te', 'F', 2709, 1, 123.1868, 0.04551), ('oms_2007', 'te', 'F', 2739, 1, 123.6646, 0.04556), ('oms_2007', 'te', 'F', 2770, 1, 124.1435, 0.04561), ('oms_2007', 'te', 'F', 2800, 1, 124.6234, 0.04565),
        ('oms_2007', 'te', 'F', 2831, 1, 125.1045, 0.04569), ('oms_2007', 'te', 'F', 2861, 1, 125.5869, 0.04573), ('oms_2007', 'te', 'F', 2892, 1, 126.0706, 0.04577), ('oms_2007', 'te', 'F', 2922, 1, 126.5558, 0.04581),
        ('oms_2007', 'te', 'F', 2952, 1, 127.0424, 0.04585), ('oms_2007', 'te', 'F', 2983, 1, 127.5304, 0.04588), ('oms_2007', 'te', 'F', 3013, 1, 128.0199, 0.04591), ('oms_2007', 'te', 'F', 3044, 1, 128.5109, 0.04594),
        ('oms_2007', 'te', 'F', 3074, 1, 129.0035, 0.04597), ('oms_2007', 'te', 'F', 3105, 1, 129.4975, 0.046), ('oms_2007', 'te', 'F', 3135, 1, 129.9932, 0.04602), ('oms_2007', 'te', 'F', 3166, 1, 130.4904, 0.04604),
        ('oms_2007', 'te', 'F', 3196, 1, 130.9891, 0.04607), ('oms_2007', 'te', 'F', 3226, 1, 131.4895, 0.04608), ('oms_2007', 'te', 'F', 3257, 1, 131.9912, 0.0461), ('oms_2007', 'te', 'F', 3287, 1, 132.4944, 0.04612),
        ('oms_2007', 'te', 'F', 3318, 1, 132.9989, 0.04613), ('oms_2007', 'te', 'F', 3348, 1, 133.5046, 0.04614), ('oms_2007', 'te', 'F', 3379, 1, 134.0118, 0.04615), ('oms_2007', 'te', 'F', 3409, 1, 134.5202, 0.04616),
        ('oms_2007', 'te', 'F', 3439, 1, 135.0299, 0.04616), ('oms_2007', 'te', 'F', 3470, 1, 135.541, 0.04617), ('oms_2007', 'te', 'F', 3500, 1, 136.0533, 0.04617), ('oms_2007', 'te', 'F', 3531, 1, 136.567, 0.04616),
        ('oms_2007', 'te', 'F', 3561, 1, 137.0821, 0.04616), ('oms_2007', 'te', 'F', 3592, 1, 137.5987, 0.04616), ('oms_2007', 'te', 'F', 3622, 1, 138.1167, 0.04615), ('oms_2007', 'te', 'F', 3652, 1, 138.6363, 0.04614),
        ('oms_2007', 'te', 'F', 3683, 1, 139.1575, 0.04612), ('oms_2007', 'te', 'F', 3713, 1, 139.6803, 0.04611), ('oms_2007', 'te', 'F', 3744, 1, 140.2049, 0.04609), ('oms_2007', 'te', 'F', 3774, 1, 140.7313, 0.04607),
        ('oms_2007', 'te', 'F', 3805, 1, 141.2594, 0.04605), ('oms_2007', 'te', 'F', 3835, 1, 141.7892, 0.04603), ('oms_2007', 'te', 'F', 3866, 1, 142.3206, 0.046), ('oms_2007', 'te', 'F', 3896, 1, 142.8534, 0.04597),
        ('oms_2007', 'te', 'F', 3926, 1, 143.3874, 0.04594), ('oms_2007', 'te', 'F', 3957, 1, 143.9222, 0.04591), ('oms_2007', 'te', 'F', 3987, 1, 144.4575, 0.04588), ('oms_2007', 'te', 'F', 4018, 1, 144.9929, 0.04584),
        ('oms_2007', 'te', 'F', 4048, 1, 145.528, 0.0458), ('oms_2007', 'te', 'F', 4079, 1, 146.0622, 0.04576), ('oms_2007', 'te', 'F', 4109, 1, 146.5951, 0.04571), ('oms_2007', 'te', 'F', 4140, 1, 147.1262, 0.04567),
        ('oms_2007', 'te', 'F', 4170, 1, 147.6548, 0.04562), ('oms_2007', 'te', 'F', 4200, 1, 148.1804, 0.04557), ('oms_2007', 'te', 'F', 4231, 1, 148.7023, 0.04552), ('oms_2007', 'te', 'F', 4261, 1, 149.2197, 0.04546),
        ('oms_2007', 'te', 'F', 4292, 1, 149.7322, 0.04541), ('oms_2007', 'te', 'F', 4322, 1, 150.239, 0.04535), ('oms_2007', 'te', 'F', 4353, 1, 150.7394, 0.04529), ('oms_2007', 'te', 'F', 4383, 1, 151.2327, 0.04523),
        ('oms_2007', 'te', 'F', 4413, 1, 151.7182, 0.04516), ('oms_2007', 'te', 'F', 4444, 1, 152.1951, 0.0451), ('oms_2007', 'te', 'F', 4474, 1, 152.6628, 0.04503), ('oms_2007', 'te', 'F', 4505, 1, 153.1206, 0.04497),
        ('oms_2007', 'te', 'F', 4535, 1, 153.5678, 0.0449), ('oms_2007', 'te', 'F', 4566, 1, 154.0041, 0.04483), ('oms_2007', 'te', 'F', 4596, 1, 154.429, 0.04476), ('oms_2007', 'te', 'F', 4626, 1, 154.8423, 0.04468),
        ('oms_2007', 'te', 'F', 4657, 1, 155.2437, 0.04461), ('oms_2007', 'te', 'F', 4687, 1, 155.633, 0.04454), ('oms_2007', 'te', 'F', 4718, 1, 156.0101, 0.04446), ('oms_2007', 'te', 'F', 4748, 1, 156.3748, 0.04439),
        ('oms_2007', 'te', 'F', 4779, 1, 156.7269, 0.04431), ('oms_2007', 'te', 'F', 4809, 1, 157.0666, 0.04423), ('oms_2007', 'te', 'F', 4840, 1, 157.3936, 0.04415), ('oms_2007', 'te', 'F', 4870, 1, 157.7082, 0.04408),
        ('oms_2007', 'te', 'F', 4900, 1, 158.0102, 0.044), ('oms_2007', 'te', 'F', 4931, 1, 158.2997, 0.04392), ('oms_2007', 'te', 'F', 4961, 1, 158.5771, 0.04384), ('oms_2007', 'te', 'F', 4992, 1, 158.8425, 0.04376),
        ('oms_2007', 'te', 'F', 5022, 1, 159.0961, 0.04369), ('oms_2007', 'te', 'F', 5053, 1, 159.3382, 0.04361), ('oms_2007', 'te', 'F', 5083, 1, 159.5691, 0.04353), ('oms_2007', 'te', 'F', 5114, 1, 159.789, 0.04345),
        ('oms_2007', 'te', 'F', 5144, 1, 159.9983, 0.04337), ('oms_2007', 'te', 'F', 5174, 1, 160.1971, 0.0433), ('oms_2007', 'te', 'F', 5205, 1, 160.3857, 0.04322), ('oms_2007', 'te', 'F', 5235, 1, 160.5643, 0.04314),
        ('oms_2007', 'te', 'F', 5266, 1, 160.7332, 0.04307), ('oms_2007', 'te', 'F', 5296, 1, 160.8927, 0.04299), ('oms_2007', 'te', 'F', 5327, 1, 161.043, 0.04292), ('oms_2007', 'te', 'F', 5357, 1, 161.1845, 0.04284),
        ('oms_2007', 'te', 'F', 5387, 1, 161.3176, 0.04277), ('oms_2007', 'te', 'F', 5418, 1, 161.4425, 0.0427), ('oms_2007', 'te', 'F', 5448, 1, 161.5596, 0.04263), ('oms_2007', 'te', 'F', 5479, 1, 161.6692, 0.04255),
        ('oms_2007', 'te', 'F', 5509, 1, 161.7717, 0.04248), ('oms_2007', 'te', 'F', 5540, 1, 161.8673, 0.04241), ('oms_2007', 'te', 'F', 5570, 1, 161.9564, 0.04235), ('oms_2007', 'te', 'F', 5600, 1, 162.0393, 0.04228),
        ('oms_2007', 'te', 'F', 5631, 1, 162.1164, 0.04221), ('oms_2007', 'te', 'F', 5661, 1, 162.188, 0.04214), ('oms_2007', 'te', 'F', 5692, 1, 162.2542, 0.04208), ('oms_2007', 'te', 'F', 5722, 1, 162.3154, 0.04201),
        ('oms_2007', 'te', 'F', 5753, 1, 162.3719, 0.04195), ('oms_2007', 'te', 'F', 5783, 1, 162.4239, 0.04189), ('oms_2007', 'te', 'F', 5814, 1, 162.4717, 0.04182), ('oms_2007', 'te', 'F', 5844, 1, 162.5156, 0.04176),
        ('oms_2007', 'te', 'F', 5874, 1, 162.556, 0.0417), ('oms_2007', 'te', 'F', 5905, 1, 162.5933, 0.04164), ('oms_2007', 'te', 'F', 5935, 1, 162.6276, 0.04158), ('oms_2007', 'te', 'F', 5966, 1, 162.6594, 0.04152),
        ('oms_2007', 'te', 'F', 5996, 1, 162.689, 0.04147), ('oms_2007', 'te', 'F', 6027, 1, 162.7165, 0.04141), ('oms_2007', 'te', 'F', 6057, 1, 162.7425, 0.04136), ('oms_2007', 'te', 'F', 6088, 1, 162.767, 0.0413),
        ('oms_2007', 'te', 'F', 6118, 1, 162.7904, 0.04125), ('oms_2007', 'te', 'F', 6148, 1, 162.8126, 0.04119), ('oms_2007', 'te', 'F', 6179, 1, 162.834, 0.04114), ('oms_2007', 'te', 'F', 6209, 1, 162.8545, 0.04109),
        ('oms_2007', 'te', 'F', 6240, 1, 162.8743, 0.04104), ('oms_2007', 'te', 'F', 6270, 1, 162.8935, 0.04099), ('oms_2007', 'te', 'F', 6301, 1, 162.912, 0.04094), ('oms_2007', 'te', 'F', 6331, 1, 162.93, 0.04089),
        ('oms_2007', 'te', 'F', 6361, 1, 162.9476, 0.04084), ('oms_2007', 'te', 'F', 6392, 1, 162.9649, 0.0408), ('oms_2007', 'te', 'F', 6422, 1, 162.9817, 0.04075), ('oms_2007', 'te', 'F', 6453, 1, 162.9983, 0.04071),
        ('oms_2007', 'te', 'F', 6483, 1, 163.0144, 0.04066), ('oms_2007', 'te', 'F', 6514, 1, 163.03, 0.04062), ('oms_2007', 'te', 'F', 6544, 1, 163.0451, 0.04058), ('oms_2007', 'te', 'F', 6574, 1, 163.0595, 0.04053),
        ('oms_2007', 'te', 'F', 6605, 1, 163.0733, 0.04049), ('oms_2007', 'te', 'F', 6635, 1, 163.0862, 0.04045), ('oms_2007', 'te', 'F', 6666, 1, 163.0982, 0.04041), ('oms_2007', 'te', 'F', 6696, 1, 163.1092, 0.04037),
        ('oms_2007', 'te', 'F', 6727, 1, 163.1192, 0.04034), ('oms_2007', 'te', 'F', 6757, 1, 163.1279, 0.0403), ('oms_2007', 'te', 'F', 6788, 1, 163.1355, 0.04026), ('oms_2007', 'te', 'F', 6818, 1, 163.1418, 0.04023),
        ('oms_2007', 'te', 'F', 6848, 1, 163.1469, 0.04019), ('oms_2007', 'te', 'F', 6879, 1, 163.1508, 0.04016), ('oms_2007', 'te', 'F', 6909, 1, 163.1534, 0.04012), ('oms_2007', 'te', 'F', 6940, 1, 163.1548, 0.04009),
        ('oms_2007', 'te', 'M', 1857, 1, 110.2647, 0.04164), ('oms_2007', 'te', 'M', 1887, 1, 110.8006, 0.04172), ('oms_2007', 'te', 'M', 1918, 1, 111.3338, 0.0418), ('oms_2007', 'te', 'M', 1948, 1, 111.8636, 0.04187),
        ('oms_2007', 'te', 'M', 1978, 1, 112.3895, 0.04195), ('oms_2007', 'te', 'M', 2009, 1, 112.911, 0.04203), ('oms_2007', 'te', 'M', 2039, 1, 113.428, 0.04211), ('oms_2007', 'te', 'M', 2070, 1, 113.941, 0.04218),
        ('oms_2007', 'te', 'M', 2100, 1, 114.45, 0.04226), ('oms_2007', 'te', 'M', 2131, 1, 114.9547, 0.04234), ('oms_2007', 'te', 'M', 2161, 1, 115.4549, 0.04241), ('oms_2007', 'te', 'M', 2192, 1, 115.9509, 0.04249),
        ('oms_2007', 'te', 'M', 2222, 1, 116.4432, 0.04257), ('oms_2007', 'te', 'M', 2252, 1, 116.9325, 0.04264), ('oms_2007', 'te', 'M', 2283, 1, 117.4196, 0.04272), ('oms_2007', 'te', 'M', 2313, 1, 117.9046, 0.0428),
        ('oms_2007', 'te', 'M', 2344, 1, 118.388, 0.04287), ('oms_2007', 'te', 'M', 2374, 1, 118.87, 0.04295), ('oms_2007', 'te', 'M', 2405, 1, 119.3508, 0.04303), ('oms_2007', 'te', 'M', 2435, 1, 119.8303, 0.04311),
        ('oms_2007', 'te', 'M', 2465, 1, 120.3085, 0.04318), ('oms_2007', 'te', 'M', 2496, 1, 120.7853, 0.04326), ('oms_2007', 'te', 'M', 2526, 1, 121.2604, 0.04334), ('oms_2007', 'te', 'M', 2557, 1, 121.7338, 0.04342),
        ('oms_2007', 'te', 'M', 2587, 1, 122.2053, 0.0435), ('oms_2007', 'te', 'M', 2618, 1, 122.675, 0.04358), ('oms_2007', 'te', 'M', 2648, 1, 123.1429, 0.04366), ('oms_2007', 'te', 'M', 2678, 1, 123.6092, 0.04374),
        ('oms_2007', 'te', 'M', 2709, 1, 124.0736, 0.04382), ('oms_2007', 'te', 'M', 2739, 1, 124.5361, 0.0439), ('oms_2007', 'te', 'M', 2770, 1, 124.9964, 0.04398), ('oms_2007', 'te', 'M', 2800, 1, 125.4545, 0.04406),
        ('oms_2007', 'te', 'M', 2831, 1, 125.9104, 0.04414), ('oms_2007', 'te', 'M', 2861, 1, 126.364, 0.04422), ('oms_2007', 'te', 'M', 2892, 1, 126.8156, 0.0443), ('oms_2007', 'te', 'M', 2922, 1, 127.2651, 0.04438),
        ('oms_2007', 'te', 'M', 2952, 1, 127.7129, 0.04446), ('oms_2007', 'te', 'M', 2983, 1, 128.159, 0.04454), ('oms_2007', 'te', 'M', 3013, 1, 128.6034, 0.04462), ('oms_2007', 'te', 'M', 3044, 1, 129.0466, 0.0447),
        ('oms_2007', 'te', 'M', 3074, 1, 129.4887, 0.04478), ('oms_2007', 'te', 'M', 3105, 1, 129.93, 0.04487), ('oms_2007', 'te', 'M', 3135, 1, 130.3705, 0.04495), ('oms_2007', 'te', 'M', 3166, 1, 130.8103, 0.04503),
        ('oms_2007', 'te', 'M', 3196, 1, 131.2495, 0.04511), ('oms_2007', 'te', 'M', 3226, 1, 131.6884, 0.04519), ('oms_2007', 'te', 'M', 3257, 1, 132.1269, 0.04527), ('oms_2007', 'te', 'M', 3287, 1, 132.5652, 0.04535),
        ('oms_2007', 'te', 'M', 3318, 1, 133.0031, 0.04543), ('oms_2007', 'te', 'M', 3348, 1, 133.4404, 0.04551), ('oms_2007', 'te', 'M', 3379, 1, 133.877, 0.04559), ('oms_2007', 'te', 'M', 3409, 1, 134.313, 0.04566),
        ('oms_2007', 'te', 'M', 3439, 1, 134.7483, 0.04574), ('oms_2007', 'te', 'M', 3470, 1, 135.1829, 0.04582), ('oms_2007', 'te', 'M', 3500, 1, 135.6168, 0.04589), ('oms_2007', 'te', 'M', 3531, 1, 136.0501, 0.04597),
        ('oms_2007', 'te', 'M', 3561, 1, 136.4829, 0.04604), ('oms_2007', 'te', 'M', 3592, 1, 136.9153, 0.04612), ('oms_2007', 'te', 'M', 3622, 1, 137.3474, 0.04619), ('oms_2007', 'te', 'M', 3652, 1, 137.7795, 0.04626),
        ('oms_2007', 'te', 'M', 3683, 1, 138.2119, 0.04633), ('oms_2007', 'te', 'M', 3713, 1, 138.6452, 0.0464), ('oms_2007', 'te', 'M', 3744, 1, 139.0797, 0.04647), ('oms_2007', 'te', 'M', 3774, 1, 139.5158, 0.04654),
        ('oms_2007', 'te', 'M', 3805, 1, 139.954, 0.04661), ('oms_2007', 'te', 'M', 3835, 1, 140.3948, 0.04667), ('oms_2007', 'te', 'M', 3866, 1, 140.8387, 0.04674), ('oms_2007', 'te', 'M', 3896, 1, 141.2859, 0.0468),
        ('oms_2007', 'te', 'M', 3926, 1, 141.7368, 0.04686), ('oms_2007', 'te', 'M', 3957, 1, 142.1916, 0.04692), ('oms_2007', 'te', 'M', 3987, 1, 142.6501, 0.04698), ('oms_2007', 'te', 'M', 4018, 1, 143.1126, 0.04703),
        ('oms_2007', 'te', 'M', 4048, 1, 143.5795, 0.04709), ('oms_2007', 'te', 'M', 4079, 1, 144.0511, 0.04714), ('oms_2007', 'te', 'M', 4109, 1, 144.5276, 0.04719), ('oms_2007', 'te', 'M', 4140, 1, 145.0093, 0.04723),
        ('oms_2007', 'te', 'M', 4170, 1, 145.4964, 0.04728), ('oms_2007', 'te', 'M', 4200, 1, 145.9891, 0.04732), ('oms_2007', 'te', 'M', 4231, 1, 146.4878, 0.04736), ('oms_2007', 'te', 'M', 4261, 1, 146.9927, 0.0474),
        ('oms_2007', 'te', 'M', 4292, 1, 147.5041, 0.04744), ('oms_2007', 'te', 'M', 4322, 1, 148.0224, 0.04747), ('oms_2007', 'te', 'M', 4353, 1, 148.5478, 0.0475), ('oms_2007', 'te', 'M', 4383, 1, 149.0807, 0.04753),
        ('oms_2007', 'te', 'M', 4413, 1, 149.6212, 0.04755), ('oms_2007', 'te', 'M', 4444, 1, 150.1694, 0.04758), ('oms_2007', 'te', 'M', 4474, 1, 150.7256, 0.04759), ('oms_2007', 'te', 'M', 4505, 1, 151.2899, 0.04761),
        ('oms_2007', 'te', 'M', 4535, 1, 151.8623, 0.04762), ('oms_2007', 'te', 'M', 4566, 1, 152.4425, 0.04763), ('oms_2007', 'te', 'M', 4596, 1, 153.0298, 0.04763), ('oms_2007', 'te', 'M', 4626, 1, 153.6234, 0.04764),
        ('oms_2007', 'te', 'M', 4657, 1, 154.2223, 0.04763), ('oms_2007', 'te', 'M', 4687, 1, 154.8258, 0.04763), ('oms_2007', 'te', 'M', 4718, 1, 155.4329, 0.04762), ('oms_2007', 'te', 'M', 4748, 1, 156.0426, 0.0476),
        ('oms_2007', 'te', 'M', 4779, 1, 156.6539, 0.04758), ('oms_2007', 'te', 'M', 4809, 1, 157.266, 0.04756), ('oms_2007', 'te', 'M', 4840, 1, 157.8775, 0.04754), ('oms_2007', 'te', 'M', 4870, 1, 158.4871, 0.04751),
        ('oms_2007', 'te', 'M', 4900, 1, 159.0937, 0.04747), ('oms_2007', 'te', 'M', 4931, 1, 159.6962, 0.04744), ('oms_2007', 'te', 'M', 4961, 1, 160.2939, 0.0474), ('oms_2007', 'te', 'M', 4992, 1, 160.8861, 0.04735),
        ('oms_2007', 'te', 'M', 5022, 1, 161.472, 0.0473), ('oms_2007', 'te', 'M', 5053, 1, 162.0505, 0.04725), ('oms_2007', 'te', 'M', 5083, 1, 162.6207, 0.0472), ('oms_2007', 'te', 'M', 5114, 1, 163.1816, 0.04714),
        ('oms_2007', 'te', 'M', 5144, 1, 163.7321, 0.04707), ('oms_2007', 'te', 'M', 5174, 1, 164.2717, 0.04701), ('oms_2007', 'te', 'M', 5205, 1, 164.7994, 0.04694), ('oms_2007', 'te', 'M', 5235, 1, 165.3145, 0.04687),
        ('oms_2007', 'te', 'M', 5266, 1, 165.8165, 0.04679), ('oms_2007', 'te', 'M', 5296, 1, 166.305, 0.04671), ('oms_2007', 'te', 'M', 5327, 1, 166.7799, 0.04663), ('oms_2007', 'te', 'M', 5357, 1, 167.2415, 0.04655),
        ('oms_2007', 'te', 'M', 5387, 1, 167.6899, 0.04646), ('oms_2007', 'te', 'M', 5418, 1, 168.1255, 0.04637), ('oms_2007', 'te', 'M', 5448, 1, 168.5482, 0.04628), ('oms_2007', 'te', 'M', 5479, 1, 168.958, 0.04619),
        ('oms_2007', 'te', 'M', 5509, 1, 169.3549, 0.04609), ('oms_2007', 'te', 'M', 5540, 1, 169.7389, 0.04599), ('oms_2007', 'te', 'M', 5570, 1, 170.1099, 0.04589), ('oms_2007', 'te', 'M', 5600, 1, 170.468, 0.04579),
        ('oms_2007', 'te', 'M', 5631, 1, 170.8136, 0.04569), ('oms_2007', 'te', 'M', 5661, 1, 171.1468, 0.04559), ('oms_2007', 'te', 'M', 5692, 1, 171.468, 0.04548), ('oms_2007', 'te', 'M', 5722, 1, 171.7773, 0.04538),
        ('oms_2007', 'te', 'M', 5753, 1, 172.0748, 0.04527), ('oms_2007', 'te', 'M', 5783, 1, 172.3606, 0.04516), ('oms_2007', 'te', 'M', 5814, 1, 172.6345, 0.04506), ('oms_2007', 'te', 'M', 5844, 1, 172.8967, 0.04495),
        ('oms_2007', 'te', 'M', 5874, 1, 173.147, 0.04484), ('oms_2007', 'te', 'M', 5905, 1, 173.3856, 0.04473), ('oms_2007', 'te', 'M', 5935, 1, 173.6126, 0.04462), ('oms_2007', 'te', 'M', 5966, 1, 173.828, 0.04451),
        ('oms_2007', 'te', 'M', 5996, 1, 174.0321, 0.0444), ('oms_2007', 'te', 'M', 6027, 1, 174.2251, 0.04429), ('oms_2007', 'te', 'M', 6057, 1, 174.4071, 0.04418), ('oms_2007', 'te', 'M', 6088, 1, 174.5784, 0.04407),
        ('oms_2007', 'te', 'M', 6118, 1, 174.7392, 0.04396), ('oms_2007', 'te', 'M', 6148, 1, 174.8896, 0.04385), ('oms_2007', 'te', 'M', 6179, 1, 175.0301, 0.04375), ('oms_2007', 'te', 'M', 6209, 1, 175.1609, 0.04364),
        ('oms_2007', 'te', 'M', 6240, 1, 175.2824, 0.04353), ('oms_2007', 'te', 'M', 6270, 1, 175.3951, 0.04343), ('oms_2007', 'te', 'M', 6301, 1, 175.4995, 0.04332), ('oms_2007', 'te', 'M', 6331, 1, 175.5959, 0.04322),
        ('oms_2007', 'te', 'M', 6361, 1, 175.685, 0.04311), ('oms_2007', 'te', 'M', 6392, 1, 175.7672, 0.04301), ('oms_2007', 'te', 'M', 6422, 1, 175.8432, 0.04291), ('oms_2007', 'te', 'M', 6453, 1, 175.9133, 0.04281),
        ('oms_2007', 'te', 'M', 6483, 1, 175.9781, 0.04271), ('oms_2007', 'te', 'M', 6514, 1, 176.038, 0.04261), ('oms_2007', 'te', 'M', 6544, 1, 176.0935, 0.04251), ('oms_2007', 'te', 'M', 6574, 1, 176.1449, 0.04241),
        ('oms_2007', 'te', 'M', 6605, 1, 176.1925, 0.04232), ('oms_2007', 'te', 'M', 6635, 1, 176.2368, 0.04222), ('oms_2007', 'te', 'M', 6666, 1, 176.2779, 0.04213), ('oms_2007', 'te', 'M', 6696, 1, 176.3162, 0.04204),
        ('oms_2007', 'te', 'M', 6727, 1, 176.3518, 0.04195), ('oms_2007', 'te', 'M', 6757, 1, 176.3851, 0.04185), ('oms_2007', 'te', 'M', 6788, 1, 176.4162, 0.04177), ('oms_2007', 'te', 'M', 6818, 1, 176.4453, 0.04168),
        ('oms_2007', 'te', 'M', 6848, 1, 176.4724, 0.04159), ('oms_2007', 'te', 'M', 6879, 1, 176.4976, 0.0415), ('oms_2007', 'te', 'M', 6909, 1, 176.5211, 0.04142), ('oms_2007', 'te', 'M', 6940, 1, 176.5432, 0.04134);
    GET DIAGNOSTICS v_n = ROW_COUNT;
    v_total := v_total + v_n;
    END IF;

    RETURN v_total;
END;

$function$;
-- ddl-end --
ALTER FUNCTION public.fn_inicializar_catalogos_pediatria() OWNER TO postgres;
-- ddl-end --

-- object: public.fn_clasificar_alimento_renal | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_clasificar_alimento_renal(integer) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_clasificar_alimento_renal (IN p_id_alimento integer DEFAULT NULL::integer)
	RETURNS TABLE (id_alimento integer, nombre_alimento character varying, medida character varying, masa numeric, sodio_mg numeric, potasio_mg numeric, fosforo_mg numeric, sodio_mg_porcion numeric, potasio_mg_porcion numeric, fosforo_mg_porcion numeric, alto_sodio boolean, alto_potasio boolean, alto_fosforo boolean)
	LANGUAGE sql
	STABLE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$
	SELECT
		a.id_alimento,
		a.nombre_alimento,
		a.medida,
		a.masa,
		a.sodio_mg,
		a.potasio_mg,
		a.fosforo_mg,
		ROUND(a.sodio_mg * a.masa / 100.0, 1),
		ROUND(a.potasio_mg * a.masa / 100.0, 1),
		ROUND(a.fosforo_mg * a.masa / 100.0, 1),
		CASE
			WHEN a.sodio_mg IS NULL THEN NULL
			WHEN lower(COALESCE(a.medida, '')) ~ '(ml|mililitro|cc|litro)'
			  OR lower(COALESCE(ga.descripcion, '')) ~ 'bebida'
				THEN a.sodio_mg >= 100
			ELSE a.sodio_mg >= 400
		END,
		CASE
			WHEN a.potasio_mg IS NULL OR a.masa IS NULL OR a.masa <= 0 THEN NULL
			ELSE (a.potasio_mg * a.masa / 100.0) > 200
		END,
		CASE
			WHEN a.fosforo_mg IS NULL OR a.masa IS NULL OR a.masa <= 0 THEN NULL
			ELSE (a.fosforo_mg * a.masa / 100.0) >= 200
		END
	FROM public.alimento a
	JOIN public.grupo_alimenticio ga ON ga.id_grupo_alimenticio = a.id_grupo_alimenticio
	WHERE p_id_alimento IS NULL OR a.id_alimento = p_id_alimento
	ORDER BY a.nombre_alimento;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_clasificar_alimento_renal(integer) OWNER TO postgres;
-- ddl-end --
COMMENT ON FUNCTION public.fn_clasificar_alimento_renal(integer) IS E'sodio_mg, potasio_mg y fosforo_mg están por 100 g. Alto en sodio: >= 400 mg/100 g en sólidos (Ley 20.606) o >= 100 mg/100 ml en líquidos. Alto en potasio: más de 200 mg en la porción (masa, NKF). Alto en fósforo: 200 mg o más en la porción (AKF). El fósforo inorgánico no se evalúa.';
-- ddl-end --

-- object: public.fn_meses_correccion_pediatria | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_meses_correccion_pediatria(numeric) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_meses_correccion_pediatria (p_edad_gestacional_sem numeric)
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
    IF p_edad_gestacional_sem IS NULL OR p_edad_gestacional_sem >= 37 THEN
        RETURN 0;
    ELSIF p_edad_gestacional_sem < 33 THEN
        RETURN 24;
    END IF;
    RETURN 12;
END;

$function$;
-- ddl-end --
ALTER FUNCTION public.fn_meses_correccion_pediatria(numeric) OWNER TO postgres;
-- ddl-end --
COMMENT ON FUNCTION public.fn_meses_correccion_pediatria(numeric) IS E'Meses de edad cronológica durante los que se usa la edad corregida: 24 con 32 semanas o menos, 12 con 33 a 36, ninguno desde 37.';
-- ddl-end --

-- object: public.fn_edad_meses_pediatria | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_edad_meses_pediatria(date,date,numeric,boolean,boolean) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_edad_meses_pediatria (p_fecha_nacimiento date, p_fecha date, p_edad_gestacional_sem numeric, p_prematuro boolean, p_corregir boolean DEFAULT true)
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
    v_fecha date;
    v_meses numeric;
BEGIN
    IF p_fecha_nacimiento IS NULL OR p_fecha IS NULL OR p_fecha < p_fecha_nacimiento THEN
        RETURN NULL;
    END IF;
    v_fecha := p_fecha;
    IF COALESCE(p_corregir, true)
       AND COALESCE(p_prematuro, false)
       AND p_edad_gestacional_sem IS NOT NULL THEN
        v_meses := public.fn_edad_meses_pediatria(p_fecha_nacimiento, p_fecha, NULL, false, false);
        IF v_meses IS NOT NULL AND v_meses < public.fn_meses_correccion_pediatria(p_edad_gestacional_sem) THEN
            v_fecha := p_fecha - ROUND((40 - p_edad_gestacional_sem) * 7)::integer;
            IF v_fecha < p_fecha_nacimiento THEN
                RETURN 0;
            END IF;
        END IF;
    END IF;
    RETURN ROUND((
        EXTRACT(YEAR FROM age(v_fecha, p_fecha_nacimiento)) * 12
        + EXTRACT(MONTH FROM age(v_fecha, p_fecha_nacimiento))
        + EXTRACT(DAY FROM age(v_fecha, p_fecha_nacimiento)) / 30.4375
    )::numeric, 4);
END;

$function$;
-- ddl-end --
ALTER FUNCTION public.fn_edad_meses_pediatria(date,date,numeric,boolean,boolean) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_valor_lms_de | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_valor_lms_de(numeric,numeric,numeric,numeric) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_valor_lms_de (p_l numeric, p_m numeric, p_s numeric, p_z numeric)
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
    v_base numeric;
BEGIN
    IF p_l IS NULL OR p_m IS NULL OR p_s IS NULL OR p_z IS NULL THEN
        RETURN NULL;
    END IF;
    IF p_l = 0 THEN
        RETURN ROUND((p_m * exp(p_s * p_z))::numeric, 1);
    END IF;
    v_base := 1 + p_l * p_s * p_z;
    IF v_base <= 0 THEN
        RETURN NULL;
    END IF;
    RETURN ROUND((p_m * power(v_base, 1 / p_l))::numeric, 1);
END;

$function$;
-- ddl-end --
ALTER FUNCTION public.fn_valor_lms_de(numeric,numeric,numeric,numeric) OWNER TO postgres;
-- ddl-end --
COMMENT ON FUNCTION public.fn_valor_lms_de(numeric,numeric,numeric,numeric) IS E'Valor de la tabla en p_z DE, redondeado a 1 decimal como en los patrones MINSAL 2018.';
-- ddl-end --

-- object: public.fn_z_tabla_lms | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_z_tabla_lms(numeric,numeric,numeric,numeric) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_z_tabla_lms (p_valor numeric, p_l numeric, p_m numeric, p_s numeric)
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
    v_med numeric;
    v_menos1 numeric;
    v_mas1 numeric;
BEGIN
    IF p_valor IS NULL THEN
        RETURN NULL;
    END IF;
    v_med := public.fn_valor_lms_de(p_l, p_m, p_s, 0);
    v_menos1 := public.fn_valor_lms_de(p_l, p_m, p_s, -1);
    v_mas1 := public.fn_valor_lms_de(p_l, p_m, p_s, 1);
    IF v_med IS NULL OR v_menos1 IS NULL OR v_mas1 IS NULL OR v_med = v_menos1 OR v_mas1 = v_med THEN
        RETURN NULL;
    END IF;
    IF p_valor < v_med THEN
        RETURN ROUND((p_valor - v_med) / (v_med - v_menos1), 2);
    END IF;
    RETURN ROUND((p_valor - v_med) / (v_mas1 - v_med), 2);
END;

$function$;
-- ddl-end --
ALTER FUNCTION public.fn_z_tabla_lms(numeric,numeric,numeric,numeric) OWNER TO postgres;
-- ddl-end --
COMMENT ON FUNCTION public.fn_z_tabla_lms(numeric,numeric,numeric,numeric) IS E'z mostrado bajo 5 años y en peso/edad de 5 a 10: bajo la mediana (x - M) / (M - (-1 DE)); sobre la mediana (x - M) / (+1 DE - M), con los valores de la tabla.';
-- ddl-end --

-- object: public.fn_z_corte_lms | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_z_corte_lms(numeric,numeric,numeric,numeric) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_z_corte_lms (p_valor numeric, p_l numeric, p_m numeric, p_s numeric)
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
    v_t numeric[];
    v_i integer;
BEGIN
    IF p_valor IS NULL THEN
        RETURN NULL;
    END IF;
    v_t := ARRAY[
        public.fn_valor_lms_de(p_l, p_m, p_s, -3), public.fn_valor_lms_de(p_l, p_m, p_s, -2),
        public.fn_valor_lms_de(p_l, p_m, p_s, -1), public.fn_valor_lms_de(p_l, p_m, p_s, 0),
        public.fn_valor_lms_de(p_l, p_m, p_s, 1), public.fn_valor_lms_de(p_l, p_m, p_s, 2),
        public.fn_valor_lms_de(p_l, p_m, p_s, 3)];
    IF array_position(v_t, NULL) IS NOT NULL THEN
        RETURN NULL;
    END IF;
    IF p_valor <= v_t[1] THEN
        IF v_t[2] > v_t[1] THEN
            RETURN -3 + (p_valor - v_t[1]) / (v_t[2] - v_t[1]);
        END IF;
        RETURN -3;
    END IF;
    FOR v_i IN 1..6 LOOP
        IF p_valor <= v_t[v_i + 1] THEN
            RETURN (v_i - 4) + (p_valor - v_t[v_i]) / (v_t[v_i + 1] - v_t[v_i]);
        END IF;
    END LOOP;
    IF v_t[7] > v_t[6] THEN
        RETURN 3 + (p_valor - v_t[7]) / (v_t[7] - v_t[6]);
    END IF;
    RETURN 3;
END;

$function$;
-- ddl-end --
ALTER FUNCTION public.fn_z_corte_lms(numeric,numeric,numeric,numeric) OWNER TO postgres;
-- ddl-end --
COMMENT ON FUNCTION public.fn_z_corte_lms(numeric,numeric,numeric,numeric) IS E'z de clasificación: interpola entre los valores de la tabla en -3..+3 DE. Vale exactamente k cuando la medida es igual al valor en k DE, así los cortes reproducen la comparación con la tabla publicada.';
-- ddl-end --

-- object: public.fn_butte_get_kcal | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_butte_get_kcal(character varying,numeric) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_butte_get_kcal (p_tipo character varying, p_peso_kg numeric)
	RETURNS numeric
	LANGUAGE plpgsql
	VOLATILE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$

BEGIN
    IF p_peso_kg IS NULL THEN
        RETURN NULL;
    END IF;
    IF lower(COALESCE(p_tipo, '')) = 'lme' THEN
        RETURN ROUND((92.8 * p_peso_kg - 152)::numeric, 1);
    END IF;
    RETURN ROUND((82.6 * p_peso_kg - 29.0)::numeric, 1);
END;

$function$;
-- ddl-end --
ALTER FUNCTION public.fn_butte_get_kcal(character varying,numeric) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_clasificar_peso_pediatria | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_clasificar_peso_pediatria(numeric) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_clasificar_peso_pediatria (p_z_imc numeric)
	RETURNS character varying
	LANGUAGE plpgsql
	VOLATILE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$

BEGIN
    IF p_z_imc IS NULL THEN RETURN NULL; END IF;
    IF p_z_imc <= -2 THEN RETURN 'desnutricion'; END IF;
    IF p_z_imc <= -1 THEN RETURN 'riesgo_desnutricion'; END IF;
    IF p_z_imc < 1 THEN RETURN 'eutrofia'; END IF;
    IF p_z_imc < 2 THEN RETURN 'sobrepeso'; END IF;
    IF p_z_imc < 3 THEN RETURN 'obesidad'; END IF;
    RETURN 'obesidad_severa';
END;

$function$;
-- ddl-end --
ALTER FUNCTION public.fn_clasificar_peso_pediatria(numeric) OWNER TO postgres;
-- ddl-end --
COMMENT ON FUNCTION public.fn_clasificar_peso_pediatria(numeric) IS E'IMC/edad desde 5 años. Recibe el z de fn_z_corte_lms.';
-- ddl-end --

-- object: public.fn_clasificar_peso_indicador_pediatria | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_clasificar_peso_indicador_pediatria(numeric) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_clasificar_peso_indicador_pediatria (p_z numeric)
	RETURNS character varying
	LANGUAGE plpgsql
	VOLATILE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$

BEGIN
    IF p_z IS NULL THEN RETURN NULL; END IF;
    IF p_z < -1 THEN RETURN 'bajo_peso'; END IF;
    IF p_z > 1 THEN RETURN 'sobrepeso_obesidad'; END IF;
    RETURN 'normal';
END;

$function$;
-- ddl-end --
ALTER FUNCTION public.fn_clasificar_peso_indicador_pediatria(numeric) OWNER TO postgres;
-- ddl-end --
COMMENT ON FUNCTION public.fn_clasificar_peso_indicador_pediatria(numeric) IS E'Peso/edad y peso/talla bajo 5 años, y peso/edad de 5 a 10 años. Recibe el z de fn_z_corte_lms.';
-- ddl-end --

-- object: public.fn_canal_talla_pediatria | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_canal_talla_pediatria(numeric) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_canal_talla_pediatria (p_z numeric)
	RETURNS character varying
	LANGUAGE plpgsql
	VOLATILE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$

BEGIN
    IF p_z IS NULL THEN
        RETURN NULL;
    END IF;
    IF p_z < -1.88 THEN RETURN '<p3'; END IF;
    IF p_z < -1.04 THEN RETURN 'p3_p15'; END IF;
    IF p_z < 0 THEN RETURN 'p15_p50'; END IF;
    IF p_z < 1.04 THEN RETURN 'p50_p85'; END IF;
    IF p_z < 1.88 THEN RETURN 'p85_p97'; END IF;
    RETURN '>p97';
END;

$function$;
-- ddl-end --
ALTER FUNCTION public.fn_canal_talla_pediatria(numeric) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_actualizar_estado_paciente | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_actualizar_estado_paciente(integer,character varying,character varying,character varying,character varying,text,character,numeric,text,text,text,text,boolean,boolean,boolean,boolean,boolean,boolean,boolean,boolean,boolean,boolean,text,boolean,character varying,boolean,text,text) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_actualizar_estado_paciente (p_id_paciente integer, p_descripcion_factor character varying, p_descripcion_naf character varying, p_etapa_cambio_psicologico character varying, p_medicamentos_actuales character varying, p_notas_varias text, p_condicion_embarazo character, p_semana_gestacion numeric, p_cirugias text DEFAULT NULL::text, p_vacunas text DEFAULT NULL::text, p_diuresis text DEFAULT NULL::text, p_digestion text DEFAULT NULL::text, p_reflujo boolean DEFAULT NULL::boolean, p_acidez boolean DEFAULT NULL::boolean, p_hinchazon boolean DEFAULT NULL::boolean, p_vomitos boolean DEFAULT NULL::boolean, p_nauseas boolean DEFAULT NULL::boolean, p_cefalea boolean DEFAULT NULL::boolean, p_mareos boolean DEFAULT NULL::boolean, p_tinnitus boolean DEFAULT NULL::boolean, p_calambres boolean DEFAULT NULL::boolean, p_ansiedad boolean DEFAULT NULL::boolean, p_apetito text DEFAULT NULL::text, p_lactante boolean DEFAULT NULL::boolean, p_tipo_alimentacion character varying DEFAULT NULL::character varying, p_usa_mamadera boolean DEFAULT NULL::boolean, p_formula_lactea text DEFAULT NULL::text, p_preferencias text DEFAULT NULL::text)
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
    v_edad INTEGER;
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

    -- 4. La actividad se edita en antropometría. Si no llega, se conserva la del paciente.
    IF p_descripcion_naf IS NULL OR btrim(p_descripcion_naf) = '' THEN
        SELECT pac.id_actividad_fisica INTO v_id_actividad_fisica
        FROM public.paciente pac
        WHERE pac.id_paciente = p_id_paciente;
    ELSE
        SELECT naf.id_actividad_fisica INTO v_id_actividad_fisica
        FROM nivel_actividad_fisica naf WHERE LOWER(naf.descripcion) = LOWER(p_descripcion_naf);
        IF NOT FOUND THEN
            RETURN json_build_object('status', 'error', 'mensaje', 'Descripción de nivel de actividad física no válida: "' || p_descripcion_naf || '".');
        END IF;
        UPDATE paciente SET id_actividad_fisica = v_id_actividad_fisica WHERE id_paciente = p_id_paciente;
    END IF;

    -- 5. Actualizar otros campos clínicos
    UPDATE paciente
    SET
        etapa_cambio_psicologico = p_etapa_cambio_psicologico,
        medicamentos_actuales = p_medicamentos_actuales,
        notas_varias = p_notas_varias,
        cirugias = COALESCE(p_cirugias, cirugias),
        vacunas = COALESCE(p_vacunas, vacunas),
        diuresis = COALESCE(p_diuresis, diuresis),
        digestion = COALESCE(p_digestion, digestion),
        reflujo = COALESCE(p_reflujo, reflujo),
        acidez = COALESCE(p_acidez, acidez),
        hinchazon = COALESCE(p_hinchazon, hinchazon),
        vomitos = COALESCE(p_vomitos, vomitos),
        nauseas = COALESCE(p_nauseas, nauseas),
        cefalea = COALESCE(p_cefalea, cefalea),
        mareos = COALESCE(p_mareos, mareos),
        tinnitus = COALESCE(p_tinnitus, tinnitus),
        calambres = COALESCE(p_calambres, calambres),
        ansiedad = COALESCE(p_ansiedad, ansiedad),
        apetito = COALESCE(p_apetito, apetito),
        lactante = COALESCE(p_lactante, lactante),
        tipo_alimentacion = COALESCE(p_tipo_alimentacion, tipo_alimentacion),
        usa_mamadera = COALESCE(p_usa_mamadera, usa_mamadera),
        formula_lactea = COALESCE(p_formula_lactea, formula_lactea),
        preferencias = COALESCE(p_preferencias, preferencias)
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
ALTER FUNCTION public.fn_actualizar_estado_paciente(integer,character varying,character varying,character varying,character varying,text,character,numeric,text,text,text,text,boolean,boolean,boolean,boolean,boolean,boolean,boolean,boolean,boolean,boolean,text,boolean,character varying,boolean,text,text) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_guardar_perfil_pediatrico | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_guardar_perfil_pediatrico(integer,numeric,boolean,integer,numeric,numeric,numeric,numeric,boolean,character varying) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_guardar_perfil_pediatrico (p_id_paciente integer, p_edad_gestacional_sem numeric, p_prematuro boolean, p_peso_nacimiento_g integer, p_talla_nacimiento_cm numeric, p_pc_nacimiento_cm numeric, p_talla_padre_cm numeric, p_talla_madre_cm numeric, p_recien_nacido boolean DEFAULT NULL::boolean, p_tipo_parto character varying DEFAULT NULL::character varying)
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
    v_prematuro boolean;
    v_rn record;
    v_clasif_eg varchar(12);
    v_peso_eg varchar(3);
    v_subtipo varchar(15);
    v_peso_nac varchar(20);
    v_talla_rn varchar(6);
    v_pc_rn varchar(6);
    v_ip numeric;
    v_rciu varchar(12);
BEGIN
    IF p_id_paciente IS NULL THEN
        RAISE EXCEPTION 'El paciente es obligatorio.';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.paciente p WHERE p.id_paciente = p_id_paciente) THEN
        RAISE EXCEPTION 'Paciente ID % no encontrado.', p_id_paciente;
    END IF;
    v_prematuro := COALESCE(p_prematuro, false);
    IF p_edad_gestacional_sem IS NOT NULL THEN
        v_prematuro := p_edad_gestacional_sem < 37;
        v_clasif_eg := CASE WHEN p_edad_gestacional_sem < 38 THEN 'pretermino' WHEN p_edad_gestacional_sem < 42 THEN 'termino' ELSE 'postermino' END;
        SELECT * INTO v_rn FROM public.catalogo_rn_alarcon r
        WHERE r.edad_gestacional_sem = floor(p_edad_gestacional_sem);
        IF FOUND THEN
            IF p_peso_nacimiento_g IS NOT NULL THEN
                v_peso_eg := CASE WHEN p_peso_nacimiento_g < v_rn.peso_p10 THEN 'peg' WHEN p_peso_nacimiento_g <= v_rn.peso_p90 THEN 'aeg' ELSE 'geg' END;
                IF v_peso_eg = 'peg' THEN
                    v_subtipo := CASE WHEN p_peso_nacimiento_g < v_rn.peso_p3 THEN 'severo' ELSE 'leve_moderado' END;
                END IF;
            END IF;
            IF p_talla_nacimiento_cm IS NOT NULL THEN
                v_talla_rn := CASE WHEN p_talla_nacimiento_cm < v_rn.talla_p10 THEN 'baja' WHEN p_talla_nacimiento_cm <= v_rn.talla_p90 THEN 'normal' ELSE 'alta' END;
            END IF;
            IF p_pc_nacimiento_cm IS NOT NULL THEN
                v_pc_rn := CASE WHEN p_pc_nacimiento_cm < v_rn.pc_p10 THEN 'bajo' WHEN p_pc_nacimiento_cm <= v_rn.pc_p90 THEN 'normal' ELSE 'alto' END;
            END IF;
        END IF;
    END IF;
    IF p_peso_nacimiento_g IS NOT NULL THEN
        v_peso_nac := CASE
            WHEN p_peso_nacimiento_g >= 4000 THEN 'macrosomico'
            WHEN p_peso_nacimiento_g >= 3000 THEN 'normal'
            WHEN p_peso_nacimiento_g >= 2500 THEN 'insuficiente'
            WHEN p_peso_nacimiento_g >= 1500 THEN 'bajo'
            WHEN p_peso_nacimiento_g >= 1000 THEN 'muy_bajo'
            ELSE 'extremo_bajo' END;
        IF p_talla_nacimiento_cm IS NOT NULL AND p_talla_nacimiento_cm > 0 THEN
            v_ip := ROUND(p_peso_nacimiento_g * 100.0 / power(p_talla_nacimiento_cm, 3), 2);
        END IF;
    END IF;
    IF v_peso_eg = 'peg' AND v_ip IS NOT NULL THEN
        v_rciu := CASE WHEN v_ip < 2.32 THEN 'asimetrico' ELSE 'simetrico' END;
    END IF;
    INSERT INTO public.perfil_pediatrico (
        paciente_id_paciente, edad_gestacional_sem, prematuro, peso_nacimiento_g,
        talla_nacimiento_cm, pc_nacimiento_cm, talla_padre_cm, talla_madre_cm,
        recien_nacido, tipo_parto,
        clasif_eg, clasif_peso_eg, subtipo_peg, clasif_peso_nacimiento,
        clasif_talla_rn, clasif_pc_rn, indice_ponderal, rciu
    ) VALUES (
        p_id_paciente, p_edad_gestacional_sem, v_prematuro, p_peso_nacimiento_g,
        p_talla_nacimiento_cm, p_pc_nacimiento_cm, p_talla_padre_cm, p_talla_madre_cm,
        COALESCE(p_recien_nacido, false), p_tipo_parto,
        v_clasif_eg, v_peso_eg, v_subtipo, v_peso_nac,
        v_talla_rn, v_pc_rn, v_ip, v_rciu
    )
    ON CONFLICT (paciente_id_paciente) DO UPDATE SET
        edad_gestacional_sem = EXCLUDED.edad_gestacional_sem,
        prematuro = EXCLUDED.prematuro,
        peso_nacimiento_g = EXCLUDED.peso_nacimiento_g,
        talla_nacimiento_cm = EXCLUDED.talla_nacimiento_cm,
        pc_nacimiento_cm = EXCLUDED.pc_nacimiento_cm,
        talla_padre_cm = EXCLUDED.talla_padre_cm,
        talla_madre_cm = EXCLUDED.talla_madre_cm,
        recien_nacido = COALESCE(p_recien_nacido, perfil_pediatrico.recien_nacido),
        tipo_parto = COALESCE(p_tipo_parto, perfil_pediatrico.tipo_parto),
        clasif_eg = EXCLUDED.clasif_eg,
        clasif_peso_eg = EXCLUDED.clasif_peso_eg,
        subtipo_peg = EXCLUDED.subtipo_peg,
        clasif_peso_nacimiento = EXCLUDED.clasif_peso_nacimiento,
        clasif_talla_rn = EXCLUDED.clasif_talla_rn,
        clasif_pc_rn = EXCLUDED.clasif_pc_rn,
        indice_ponderal = EXCLUDED.indice_ponderal,
        rciu = EXCLUDED.rciu;
END;

$function$;
-- ddl-end --
ALTER FUNCTION public.fn_guardar_perfil_pediatrico(integer,numeric,boolean,integer,numeric,numeric,numeric,numeric,boolean,character varying) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_calcular_kcal | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_calcular_kcal(integer,date,character varying,numeric[]) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_calcular_kcal (p_id_paciente integer, p_fecha date, p_formula character varying DEFAULT 'mifflin'::character varying, p_coeficientes numeric[] DEFAULT NULL::numeric[])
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
    v_valor_naf NUMERIC;
    v_valor_factor NUMERIC;
    v_sexo CHAR(1);
    v_fecha_nacimiento DATE;
    v_edad_anos INTEGER;
    v_id_actividad_fisica INTEGER;
    v_id_factor_patologico INTEGER;
    v_semana_gestacion NUMERIC(3,1);
    v_condicion_embarazo CHAR(1);
    v_peso_kg NUMERIC;
    v_talla_cm NUMERIC;
    v_req_base NUMERIC;
    v_kcal_extra_embarazo NUMERIC := 0;
    v_requerimiento_calorico NUMERIC;
    v_cond_embarazo_upper CHAR(1);
    v_formula TEXT;
    v_c1 NUMERIC;
    v_c2 NUMERIC;
    v_c3 NUMERIC;
    v_c4 NUMERIC;
    v_diag_id INTEGER;
    v_diag_texto TEXT;
    v_diag_norm TEXT;
    v_grupo TEXT;
    v_nivel TEXT;
    v_aplica_factores BOOLEAN := TRUE;
BEGIN
    IF p_id_paciente IS NULL THEN
        RETURN NULL;
    END IF;

    v_formula := lower(btrim(COALESCE(NULLIF(p_formula, ''), 'mifflin')));
    IF v_formula NOT IN ('mifflin', 'harris', 'carrasco', 'ges', 'fao') THEN
        RAISE EXCEPTION 'La fórmula indicada no está disponible.';
    END IF;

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

    IF v_condicion_embarazo IS NULL THEN
        v_cond_embarazo_upper := 'N';
    ELSE
        v_cond_embarazo_upper := UPPER(v_condicion_embarazo);
        IF v_cond_embarazo_upper NOT IN ('S', 'N') THEN
            RAISE EXCEPTION 'Valor inválido para v_condicion_embarazo: %', v_condicion_embarazo;
        END IF;
        IF v_cond_embarazo_upper = 'S' AND v_semana_gestacion IS NULL THEN
             RAISE EXCEPTION 'Se requiere v_semana_gestacion si v_condicion_embarazo es S.';
        END IF;
         IF v_cond_embarazo_upper = 'N' AND v_semana_gestacion IS NOT NULL THEN
             RAISE EXCEPTION 'No debe proporcionar v_semana_gestacion si v_condicion_embarazo es N.';
        END IF;
    END IF;

    v_edad_anos := EXTRACT(YEAR FROM AGE(p_fecha, v_fecha_nacimiento));
    IF v_edad_anos < 0 THEN RETURN NULL; END IF;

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

    BEGIN
        SELECT naf.valor_naf INTO v_valor_naf
        FROM public.nivel_actividad_fisica naf
        WHERE naf.id_actividad_fisica = v_id_actividad_fisica;
        IF NOT FOUND THEN RETURN NULL; END IF;
         v_valor_naf := COALESCE(v_valor_naf, 0.0);
    EXCEPTION
        WHEN OTHERS THEN RAISE EXCEPTION 'Error al obtener valor NAF para ID %: %', v_id_actividad_fisica, SQLERRM;
    END;

    BEGIN
        SELECT fp.valor_factor INTO v_valor_factor
        FROM public.factor_patologico fp WHERE fp.id_factor_patologico = v_id_factor_patologico;
        IF NOT FOUND THEN RETURN NULL; END IF;
         v_valor_factor := COALESCE(v_valor_factor, 0.0);
    EXCEPTION
         WHEN OTHERS THEN RAISE EXCEPTION 'Error al obtener valor Factor Patológico para ID %: %', v_id_factor_patologico, SQLERRM;
    END;

    IF v_formula IN ('carrasco', 'ges') AND (p_coeficientes IS NULL OR cardinality(p_coeficientes) = 0) THEN
        SELECT d.id_diagnostico, d.descripcion
        INTO v_diag_id, v_diag_texto
        FROM public.calculo_antropometria ca
        JOIN public.diagnostico_antropometria da ON da.id_calculos_antropometria = ca.id_calculos_antropometria
        JOIN public.diagnostico d ON d.id_diagnostico = da.diagnostico_id_diagnostico
        WHERE ca.antropometria_id_paciente = p_id_paciente
          AND ca.antropometria_fecha = p_fecha
          AND (d.id_diagnostico BETWEEN 11 AND 18 OR d.id_diagnostico IN (22, 23))
        ORDER BY d.id_diagnostico
        LIMIT 1;

        IF v_diag_id IS NULL THEN
            RAISE EXCEPTION 'No hay un diagnóstico de IMC de hoy para aplicar esta fórmula. Guarda primero los datos antropométricos.';
        END IF;

        v_diag_norm := lower(translate(COALESCE(v_diag_texto, ''), 'ÁÉÍÓÚÜáéíóúü', 'AEIOUUAEIOUU'));
        IF v_diag_id = 14 OR v_diag_norm IN ('normal', 'normopeso') THEN
            v_grupo := 'normal';
        ELSIF v_diag_id = 15 OR v_diag_norm LIKE '%sobrepeso%' THEN
            v_grupo := 'sobrepeso';
        ELSIF v_diag_id = 18 OR v_diag_norm LIKE '%obesidad%3%' OR v_diag_norm LIKE '%obesidad iii%' OR v_diag_norm LIKE '%morbida%' THEN
            v_grupo := 'obesidad_3';
        ELSIF v_diag_id IN (16, 17, 23) OR v_diag_norm LIKE '%obesidad%' THEN
            v_grupo := 'obesidad_12';
        ELSIF v_diag_id IN (11, 12, 13) OR v_diag_norm LIKE '%desnutricion%' THEN
            v_grupo := 'desnutricion';
        ELSE
            RAISE EXCEPTION 'No hay un diagnóstico de IMC de hoy para aplicar esta fórmula. Guarda primero los datos antropométricos.';
        END IF;
    END IF;

    IF v_formula = 'mifflin' THEN
        v_c1 := COALESCE(p_coeficientes[1], 10);
        v_c2 := COALESCE(p_coeficientes[2], 6.25);
        v_c3 := COALESCE(p_coeficientes[3], 5);
        IF UPPER(v_sexo) = 'M' THEN
            v_c4 := COALESCE(p_coeficientes[4], 5);
            v_req_base := (v_c1 * v_peso_kg) + (v_c2 * v_talla_cm) - (v_c3 * v_edad_anos) + v_c4;
        ELSE
            v_c4 := COALESCE(p_coeficientes[4], 161);
            v_req_base := (v_c1 * v_peso_kg) + (v_c2 * v_talla_cm) - (v_c3 * v_edad_anos) - v_c4;
        END IF;
    ELSIF v_formula = 'harris' THEN
        IF UPPER(v_sexo) = 'M' THEN
            v_c1 := COALESCE(p_coeficientes[1], 66.47);
            v_c2 := COALESCE(p_coeficientes[2], 13.75);
            v_c3 := COALESCE(p_coeficientes[3], 5);
            v_c4 := COALESCE(p_coeficientes[4], 6.76);
        ELSE
            v_c1 := COALESCE(p_coeficientes[1], 655.1);
            v_c2 := COALESCE(p_coeficientes[2], 9.6);
            v_c3 := COALESCE(p_coeficientes[3], 1.8);
            v_c4 := COALESCE(p_coeficientes[4], 4.7);
        END IF;
        v_req_base := v_c1 + (v_c2 * v_peso_kg) + (v_c3 * v_talla_cm) - (v_c4 * v_edad_anos);
    ELSIF v_formula = 'carrasco' THEN
        IF p_coeficientes IS NOT NULL AND cardinality(p_coeficientes) > 0 THEN
            v_c1 := p_coeficientes[1];
        ELSIF v_grupo = 'normal' THEN
            v_c1 := CASE WHEN UPPER(v_sexo) = 'M' THEN 23.6 ELSE 20.7 END;
        ELSIF v_grupo = 'sobrepeso' THEN
            v_c1 := CASE WHEN UPPER(v_sexo) = 'M' THEN 20 ELSE 19.7 END;
        ELSIF v_grupo = 'obesidad_12' THEN
            v_c1 := CASE WHEN UPPER(v_sexo) = 'M' THEN 19 ELSE 18.3 END;
        ELSIF v_grupo = 'obesidad_3' THEN
            v_c1 := CASE WHEN UPPER(v_sexo) = 'M' THEN 17 ELSE 16.2 END;
        ELSE
            RAISE EXCEPTION 'Carrasco no tiene coeficiente para este diagnóstico de IMC.';
        END IF;
        v_req_base := v_c1 * v_peso_kg;
    ELSIF v_formula = 'ges' THEN
        v_aplica_factores := FALSE;
        IF p_coeficientes IS NOT NULL AND cardinality(p_coeficientes) > 0 THEN
            v_c1 := p_coeficientes[1];
        ELSE
            IF v_id_actividad_fisica IN (3, 4) THEN
                v_nivel := 'ligera';
            ELSIF v_id_actividad_fisica = 5 THEN
                v_nivel := 'moderada';
            ELSIF v_id_actividad_fisica = 6 THEN
                v_nivel := 'intensa';
            ELSE
                RAISE EXCEPTION 'La Norma GES 2006 no tiene coeficiente para este nivel de actividad física.';
            END IF;
            IF v_grupo = 'normal' THEN
                v_c1 := CASE v_nivel WHEN 'ligera' THEN 30 WHEN 'moderada' THEN 35 ELSE 40 END;
            ELSIF v_grupo = 'sobrepeso' THEN
                v_c1 := CASE v_nivel WHEN 'ligera' THEN 28 WHEN 'moderada' THEN 32 ELSE 37 END;
            ELSIF v_grupo IN ('obesidad_12', 'obesidad_3') THEN
                v_c1 := CASE v_nivel WHEN 'ligera' THEN 20 WHEN 'moderada' THEN 30 ELSE 35 END;
            ELSIF v_grupo = 'desnutricion' THEN
                v_c1 := CASE v_nivel WHEN 'ligera' THEN 35 WHEN 'moderada' THEN 40 ELSE 45 END;
            ELSE
                RAISE EXCEPTION 'La Norma GES 2006 no tiene coeficiente para este diagnóstico de IMC.';
            END IF;
        END IF;
        v_req_base := v_c1 * v_peso_kg;
    ELSE
        IF v_edad_anos < 18 AND (p_coeficientes IS NULL OR cardinality(p_coeficientes) = 0) THEN
            RAISE EXCEPTION 'La fórmula FAO/OMS de este cálculo aplica desde los 18 años.';
        END IF;
        IF p_coeficientes IS NOT NULL AND cardinality(p_coeficientes) > 0 THEN
            v_c1 := COALESCE(p_coeficientes[1], 0);
            v_c2 := COALESCE(p_coeficientes[2], 0);
        ELSIF UPPER(v_sexo) = 'M' AND v_edad_anos <= 30 THEN
            v_c1 := 15.3; v_c2 := 679;
        ELSIF UPPER(v_sexo) = 'M' AND v_edad_anos <= 60 THEN
            v_c1 := 11.6; v_c2 := 879;
        ELSIF UPPER(v_sexo) = 'M' THEN
            v_c1 := 13.5; v_c2 := 487;
        ELSIF v_edad_anos <= 30 THEN
            v_c1 := 14.7; v_c2 := 496;
        ELSIF v_edad_anos <= 60 THEN
            v_c1 := 8.7; v_c2 := 829;
        ELSE
            v_c1 := 10.5; v_c2 := 596;
        END IF;
        v_req_base := (v_c1 * v_peso_kg) + v_c2;
    END IF;

    IF v_aplica_factores THEN
        v_requerimiento_calorico := v_req_base * (v_valor_naf + v_valor_factor);
    ELSE
        v_requerimiento_calorico := v_req_base;
    END IF;

    IF v_cond_embarazo_upper = 'S' THEN
        IF v_semana_gestacion >= 1 AND v_semana_gestacion <= 12 THEN v_kcal_extra_embarazo := 0;
        ELSIF v_semana_gestacion >= 13 AND v_semana_gestacion <= 28 THEN v_kcal_extra_embarazo := 340;
        ELSIF v_semana_gestacion >= 29 AND v_semana_gestacion <= 40 THEN v_kcal_extra_embarazo := 452;
        ELSE v_kcal_extra_embarazo := 0;
        END IF;
        v_requerimiento_calorico := v_requerimiento_calorico + v_kcal_extra_embarazo;
    END IF;

    RETURN ROUND(v_requerimiento_calorico, 0);

EXCEPTION
    WHEN OTHERS THEN
        RAISE EXCEPTION 'Error inesperado en calcular_kcal para Paciente ID %: %',
                        p_id_paciente, SQLERRM;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_calcular_kcal(integer,date,character varying,numeric[]) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_obtener_antropometria | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_obtener_antropometria(integer) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_obtener_antropometria (p_id_paciente integer)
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
	v_registros json;
BEGIN
	IF p_id_paciente IS NULL THEN
		RETURN json_build_object('error', 'ID Paciente es requerido.');
	END IF;

	IF NOT EXISTS (SELECT 1 FROM public.paciente WHERE id_paciente = p_id_paciente) THEN
		RETURN json_build_object('error', 'Paciente no encontrado.');
	END IF;

	SELECT COALESCE(
		json_agg(
			json_build_object(
				'paciente_id_paciente', a.paciente_id_paciente,
				'fecha', a.fecha,
				'peso_kg', a.peso_kg,
				'talla_cm', a.talla_cm,
				'circunferencia_cintura_cm', a.circunferencia_cintura_cm,
				'perimetro_braquial_mm', a.perimetro_braquial_mm,
				'pliegue_tricipital_mm', a.pliegue_tricipital_mm,
				'pliegue_bicipital_mm', a.pliegue_bicipital_mm,
				'pliegue_suprailiaco_mm', a.pliegue_suprailiaco_mm,
				'pliegue_subescapular_mm', a.pliegue_subescapular_mm,
				'perimetro_carpo_cm', a.perimetro_carpo_cm,
				'perimetro_cefalico_cm', a.perimetro_cefalico_cm,
				'posicion_talla', a.posicion_talla
			) ORDER BY a.fecha DESC
		),
		'[]'::json
	)
	INTO v_registros
	FROM public.antropometria a
	WHERE a.paciente_id_paciente = p_id_paciente;

	RETURN json_build_object(
		'id_paciente', p_id_paciente,
		'registros', v_registros
	);
EXCEPTION
	WHEN OTHERS THEN
		RETURN json_build_object('error', 'Error al obtener la antropometría.', 'detalle_sql', SQLERRM);
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_obtener_antropometria(integer) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_clasificar_talla_pediatria | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_clasificar_talla_pediatria(numeric,numeric) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_clasificar_talla_pediatria (p_z numeric, p_edad_meses numeric)
	RETURNS character varying
	LANGUAGE plpgsql
	VOLATILE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$

BEGIN
    IF p_z IS NULL OR p_edad_meses IS NULL THEN
        RETURN NULL;
    END IF;
    IF p_edad_meses < 72 THEN
        IF p_z < -3 THEN RETURN 'enanismo'; END IF;
        IF p_z < -2 THEN RETURN 'talla_baja'; END IF;
        IF p_z <= -1 THEN RETURN 'normal_baja'; END IF;
        IF p_z <= 2 THEN RETURN 'normal'; END IF;
        RETURN NULL;
    END IF;
    IF p_z <= -2 THEN RETURN 'talla_baja'; END IF;
    IF p_z >= 2 THEN RETURN 'talla_alta'; END IF;
    IF p_z <= -1 THEN RETURN 'normal_baja'; END IF;
    IF p_z >= 1 THEN RETURN 'talla_normal_alta'; END IF;
    RETURN 'normal';
END;

$function$;
-- ddl-end --
ALTER FUNCTION public.fn_clasificar_talla_pediatria(numeric,numeric) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_clasificar_peso_edad_pediatria | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_clasificar_peso_edad_pediatria(numeric,numeric) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_clasificar_peso_edad_pediatria (p_z numeric, p_edad_meses numeric)
	RETURNS character varying
	LANGUAGE plpgsql
	VOLATILE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$

BEGIN
    IF p_z IS NULL OR p_edad_meses IS NULL THEN
        RETURN NULL;
    END IF;
    IF p_edad_meses < 72 THEN
        IF p_edad_meses >= 12 THEN
            RETURN NULL;
        END IF;
        IF p_z <= -2 THEN RETURN 'desnutricion'; END IF;
        IF p_z <= -1 THEN RETURN 'riesgo_desnutricion'; END IF;
        IF p_z < 1 THEN RETURN 'eutrofia'; END IF;
        RETURN NULL;
    END IF;
    IF p_z < -1 THEN RETURN 'bajo_peso'; END IF;
    IF p_z > 1 THEN RETURN 'sobrepeso_obesidad'; END IF;
    RETURN 'normal';
END;

$function$;
-- ddl-end --
ALTER FUNCTION public.fn_clasificar_peso_edad_pediatria(numeric,numeric) OWNER TO postgres;
-- ddl-end --
COMMENT ON FUNCTION public.fn_clasificar_peso_edad_pediatria(numeric,numeric) IS E'Peso/edad visible. Bajo 1 año: desnutrición, riesgo o eutrofia. No rotula sobrepeso. De 1 a 6 años no se muestra. Desde los 6 conserva el corte anterior.';
-- ddl-end --

-- object: public.fn_clasificar_peso_talla_pediatria | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_clasificar_peso_talla_pediatria(numeric,numeric) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_clasificar_peso_talla_pediatria (p_z numeric, p_edad_meses numeric)
	RETURNS character varying
	LANGUAGE plpgsql
	VOLATILE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$

BEGIN
    IF p_z IS NULL OR p_edad_meses IS NULL OR p_edad_meses < 1 OR p_edad_meses >= 72 THEN
        RETURN NULL;
    END IF;
    IF p_z >= 2 THEN RETURN 'obesidad'; END IF;
    IF p_z >= 1 THEN RETURN 'sobrepeso'; END IF;
    IF p_edad_meses < 12 THEN
        RETURN NULL;
    END IF;
    IF p_z <= -2 THEN RETURN 'desnutricion'; END IF;
    IF p_z <= -1 THEN RETURN 'riesgo_desnutricion'; END IF;
    RETURN 'eutrofia';
END;

$function$;
-- ddl-end --
ALTER FUNCTION public.fn_clasificar_peso_talla_pediatria(numeric,numeric) OWNER TO postgres;
-- ddl-end --
COMMENT ON FUNCTION public.fn_clasificar_peso_talla_pediatria(numeric,numeric) IS E'Peso/talla visible. Desde 1 mes y hasta los 6 años rotula sobrepeso y obesidad. Desnutrición, riesgo y eutrofia solo desde el año. Antes del mes no se muestra.';
-- ddl-end --

-- object: public.fn_clasificar_dni_pediatria | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_clasificar_dni_pediatria(numeric,numeric,numeric,numeric,numeric) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_clasificar_dni_pediatria (p_edad_meses numeric, p_z_pe numeric, p_z_pt numeric, p_z_te numeric, p_z_imc numeric)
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
    v_pe_bajo boolean;
    v_pe_normal boolean;
    v_pt_bajo boolean;
    v_pt_normal boolean;
    v_pt_alto boolean;
    v_te_bajo boolean;
    v_te_normal boolean;
BEGIN
    IF p_edad_meses IS NULL THEN
        RETURN NULL;
    END IF;
    IF p_edad_meses >= 72 THEN
        RETURN public.fn_clasificar_peso_pediatria(p_z_imc);
    END IF;
    IF p_edad_meses < 12 THEN
        IF p_z_pe <= -2 THEN RETURN 'desnutricion'; END IF;
        IF p_z_pe <= -1 THEN RETURN 'riesgo_desnutricion'; END IF;
        IF p_edad_meses >= 1 AND p_z_pt >= 2 THEN RETURN 'obesidad'; END IF;
        IF p_edad_meses >= 1 AND p_z_pt >= 1 THEN RETURN 'sobrepeso'; END IF;
        IF p_z_pe < 1 THEN RETURN 'eutrofia'; END IF;
        RETURN NULL;
    END IF;

    v_pe_bajo := p_z_pe <= -2;
    v_pe_normal := p_z_pe > -2 AND p_z_pe < 1;
    v_pt_bajo := p_z_pt <= -2;
    v_pt_normal := p_z_pt > -2 AND p_z_pt < 1;
    v_pt_alto := p_z_pt >= 1;
    v_te_bajo := p_z_te <= -2;
    v_te_normal := p_z_te > -2 AND p_z_te <= 2;

    IF v_pt_alto THEN
        RETURN 'sobrepeso_obesidad';
    END IF;
    IF v_pt_bajo AND v_te_bajo AND v_pe_bajo THEN
        RETURN 'desnutricion_cronica_descompensada';
    END IF;
    IF v_pt_bajo AND v_te_normal AND (v_pe_bajo OR v_pe_normal) THEN
        RETURN 'desnutricion_aguda';
    END IF;
    IF v_pt_normal AND v_te_bajo AND (v_pe_bajo OR v_pe_normal) THEN
        RETURN 'desnutricion_cronica_compensada';
    END IF;
    IF v_pt_normal AND v_te_normal AND v_pe_normal THEN
        RETURN 'eutrofia';
    END IF;
    IF v_pt_bajo OR v_te_bajo THEN
        RETURN 'desnutricion';
    END IF;
    IF p_z_pt <= -1 THEN
        RETURN 'riesgo_desnutricion';
    END IF;
    IF p_z_pt < 1 THEN
        RETURN 'eutrofia';
    END IF;
    RETURN NULL;
END;

$function$;
-- ddl-end --
ALTER FUNCTION public.fn_clasificar_dni_pediatria(numeric,numeric,numeric,numeric,numeric) OWNER TO postgres;
-- ddl-end --
COMMENT ON FUNCTION public.fn_clasificar_dni_pediatria(numeric,numeric,numeric,numeric,numeric) IS E'DNI en menores de 6 años. Bajo 1 año: déficit por peso/edad y exceso por peso/talla desde el mes. Desde el año: patrones de desnutrición aguda, crónica compensada, crónica descompensada y sobrepeso u obesidad. Desde los 6 años: IMC/edad. Recibe los z de fn_z_corte_lms.';
-- ddl-end --

-- object: public.fn_guardar_calculos_pediatria | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_guardar_calculos_pediatria(integer,date,character varying,character varying,character varying,character varying,smallint,numeric,numeric,character varying,boolean,numeric) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_guardar_calculos_pediatria (p_id_paciente integer, p_fecha date, p_metodo_energia character varying DEFAULT 'kcal_kg'::character varying, p_tipo_peso character varying DEFAULT 'real'::character varying, p_tipo_alimentacion character varying DEFAULT NULL::character varying, p_actividad character varying DEFAULT 'moderada'::character varying, p_puntaje_af smallint DEFAULT NULL::smallint, p_ganancia_g_dia numeric DEFAULT NULL::numeric, p_ganancia_gestacional_kg numeric DEFAULT NULL::numeric, p_en_inicial character varying DEFAULT NULL::character varying, p_proteina_practica boolean DEFAULT false, p_kcal_kg numeric DEFAULT NULL::numeric)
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
    v_sexo character(1);
    v_nac date;
    v_cond character(1);
    v_semana numeric;
    v_factor_id integer;
    v_id_actividad integer;
    v_pat numeric := 0;
    v_peso_real numeric;
    v_talla numeric;
    v_eg numeric;
    v_prem boolean := false;
    v_peso_nac integer;
    v_meses numeric;
    v_meses_corr numeric;
    v_dias integer;
    v_grupo varchar(24);
    v_actividad varchar(12);
    v_metodo varchar(20);
    v_tipo_peso varchar(20);
    v_tipo_alim varchar(20);
    v_peso numeric;
    v_mediana numeric;
    v_ref_peso varchar(12);
    v_kcal_kg numeric;
    v_get numeric := 0;
    v_crec numeric := 0;
    v_extra integer := 0;
    v_req integer;
    v_factor numeric := 1;
    v_codigo varchar(30);
    v_prot_porc numeric;
    v_lip_porc numeric;
    v_cho_porc numeric;
    v_prot_gkg numeric;
    v_prot_menu numeric;
    v_prot_gkg_g numeric;
    v_prot_dia numeric;
    v_lip_g numeric;
    v_cho_g numeric;
    v_fibra numeric;
    v_agua integer;
    v_tramo varchar(12);
    v_hierro numeric;
    v_vita numeric;
    v_b12 numeric;
    v_calcio numeric;
    v_zinc numeric;
    v_selenio numeric;
    v_potasio numeric;
    v_sodio numeric;
    v_omega numeric;
    v_suplemento text;
    v_notas text[] := ARRAY[]::text[];
    v_gan record;
BEGIN
    IF p_id_paciente IS NULL OR p_fecha IS NULL THEN
        RAISE EXCEPTION 'Paciente y fecha son obligatorios.';
    END IF;
    SELECT p.sexo, p.fecha_nacimiento, p.condicion_embarazo, p.semana_gestacion, p.id_factor_patologico, p.id_actividad_fisica
    INTO v_sexo, v_nac, v_cond, v_semana, v_factor_id, v_id_actividad
    FROM public.paciente p WHERE p.id_paciente = p_id_paciente;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Paciente ID % no encontrado.', p_id_paciente;
    END IF;
    v_sexo := upper(v_sexo);
    v_cond := upper(COALESCE(v_cond, 'N'));
    IF v_sexo NOT IN ('M', 'F') THEN
        RAISE EXCEPTION 'Sexo inválido para el paciente %.', p_id_paciente;
    END IF;
    IF v_cond = 'S' AND v_semana IS NULL THEN
        RAISE EXCEPTION 'Se requiere la semana de gestación si la condición de embarazo es S.';
    END IF;
    v_meses := public.fn_edad_meses_pediatria(v_nac, p_fecha, NULL, false, false);
    IF v_meses IS NULL THEN
        RAISE EXCEPTION 'Fecha de nacimiento inválida para el paciente %.', p_id_paciente;
    END IF;
    IF v_meses >= 216 THEN
        RAISE EXCEPTION 'A los 18 años el requerimiento se calcula con Mifflin, en fn_calcular_kcal.';
    END IF;
    SELECT a.peso_kg, a.talla_cm INTO v_peso_real, v_talla
    FROM public.antropometria a
    WHERE a.paciente_id_paciente = p_id_paciente AND a.fecha = p_fecha;
    IF NOT FOUND OR v_peso_real IS NULL THEN
        RAISE EXCEPTION 'Se requiere el peso de la antropometría del %.', p_fecha;
    END IF;
    SELECT pf.edad_gestacional_sem, pf.prematuro, pf.peso_nacimiento_g
    INTO v_eg, v_prem, v_peso_nac
    FROM public.perfil_pediatrico pf WHERE pf.paciente_id_paciente = p_id_paciente;
    v_prem := COALESCE(v_prem, false);
    v_meses_corr := public.fn_edad_meses_pediatria(v_nac, p_fecha, v_eg, v_prem, true);
    v_dias := p_fecha - v_nac;
    v_grupo := public.fn_grupo_etario_pediatrico(v_nac, p_fecha, v_sexo);
    v_metodo := lower(COALESCE(p_metodo_energia, 'kcal_kg'));
    v_tipo_peso := lower(COALESCE(p_tipo_peso, 'real'));
    v_tipo_alim := NULLIF(lower(p_tipo_alimentacion), '');
    v_actividad := lower(COALESCE(p_actividad, 'moderada'));
    IF v_actividad = 'intensa' THEN
        v_actividad := 'vigorosa';
    END IF;
    v_peso := v_peso_real;
    IF v_tipo_peso = 'ideal_edad' THEN
        v_ref_peso := CASE WHEN v_meses < 60 THEN 'oms_2006' ELSE 'oms_2007' END;
        IF v_meses >= 121 THEN
            RAISE EXCEPTION 'El peso/edad llega hasta los 10 años. Desde ahí usar el peso ideal según talla o el real.';
        END IF;
        SELECT f.m INTO v_mediana FROM public.fn_buscar_lms(v_ref_peso, 'pe', v_sexo, GREATEST(ROUND(floor(v_meses) * 30.4375)::integer, CASE WHEN v_ref_peso = 'oms_2007' THEN 1857 ELSE 0 END)) f;
        IF v_mediana IS NULL THEN
            RAISE EXCEPTION 'No hay mediana LMS de peso/edad para usar el peso ideal.';
        END IF;
        v_peso := v_mediana;
    ELSIF v_tipo_peso = 'ideal_talla' THEN
        IF v_talla IS NULL THEN
            RAISE EXCEPTION 'Se requiere la talla para el peso ideal según talla.';
        END IF;
        IF (v_meses < 24 AND v_talla BETWEEN 45 AND 110) OR (v_meses >= 24 AND v_talla BETWEEN 65 AND 120) THEN
            SELECT f.m INTO v_mediana FROM public.fn_buscar_lms('oms_2006', CASE WHEN v_meses < 24 THEN 'pl' ELSE 'pt' END, v_sexo, (ROUND(v_talla * 2) * 5)::integer) f;
        END IF;
        IF v_mediana IS NULL THEN
            RAISE EXCEPTION 'No hay mediana LMS de peso/talla para usar el peso ideal.';
        END IF;
        v_peso := v_mediana;
    END IF;
    IF v_cond = 'S' THEN
        IF v_semana >= 1 AND v_semana <= 12 THEN v_extra := 0;
        ELSIF v_semana >= 13 AND v_semana <= 28 THEN v_extra := 340;
        ELSIF v_semana >= 29 AND v_semana <= 40 THEN v_extra := 452;
        ELSE v_extra := 0;
        END IF;
    END IF;
    IF v_metodo = 'kcal_kg' THEN
        IF p_kcal_kg IS NOT NULL AND p_kcal_kg > 0 THEN
            v_kcal_kg := p_kcal_kg;
        ELSE
            v_kcal_kg := public.fn_kcal_kg_pediatria(v_sexo, v_meses, v_actividad);
        END IF;
        IF v_kcal_kg IS NULL THEN
            RAISE EXCEPTION 'No hay kcal/kg para sexo % y edad % meses.', v_sexo, v_meses;
        END IF;
        v_get := v_kcal_kg * v_peso;
        v_crec := 0;
    ELSIF v_metodo = 'butte' THEN
        IF v_meses >= 12 THEN
            RAISE EXCEPTION 'Butte se usa en el menor de 1 año.';
        END IF;
        v_get := public.fn_butte_get_kcal(v_tipo_alim, v_peso);
        v_crec := public.fn_costo_crecimiento_kcal(v_sexo, v_meses, p_ganancia_g_dia);
    ELSIF v_metodo = 'fao_polinomio' THEN
        IF v_meses < 12 THEN
            RAISE EXCEPTION 'El polinomio FAO se usa desde el año de edad.';
        END IF;
        SELECT naf.valor_naf INTO v_factor
        FROM public.nivel_actividad_fisica naf
        WHERE naf.id_actividad_fisica = v_id_actividad;
        IF v_factor IS NULL THEN
            RAISE EXCEPTION 'Seleccione la actividad física. FAO y Schofield usan el factor de la tabla de niveles de actividad.';
        END IF;
        v_get := public.fn_fao_polinomio_kcal(v_sexo, v_peso) * v_factor;
        v_crec := public.fn_costo_crecimiento_kcal(v_sexo, v_meses, p_ganancia_g_dia);
    ELSIF v_metodo = 'schofield' THEN
        SELECT naf.valor_naf INTO v_factor
        FROM public.nivel_actividad_fisica naf
        WHERE naf.id_actividad_fisica = v_id_actividad;
        IF v_factor IS NULL THEN
            RAISE EXCEPTION 'Seleccione la actividad física. FAO y Schofield usan el factor de la tabla de niveles de actividad.';
        END IF;
        IF v_factor_id IS NOT NULL THEN
            SELECT fp.valor_factor INTO v_pat FROM public.factor_patologico fp WHERE fp.id_factor_patologico = v_factor_id;
            v_pat := COALESCE(v_pat, 0);
        END IF;
        v_get := public.fn_schofield_kcal(v_sexo, v_meses, v_peso, v_talla) * (v_factor + v_pat);
        v_crec := public.fn_costo_crecimiento_kcal(v_sexo, v_meses, p_ganancia_g_dia);
    ELSE
        RAISE EXCEPTION 'Método de energía inválido: %.', v_metodo;
    END IF;
    v_req := ROUND(COALESCE(v_get, 0) + COALESCE(v_crec, 0))::integer + v_extra;
    IF v_meses < 6 THEN
        v_codigo := CASE
            WHEN v_tipo_alim = 'formula' THEN 'puro_fl_0_6'
            WHEN v_tipo_alim = 'mixta' THEN 'mixto_lm_0_6'
            ELSE 'puro_lm_0_6' END;
        IF v_tipo_alim IS NULL THEN
            v_notas := array_append(v_notas, 'Sin tipo de alimentación: se prescribió el porcentaje de lactancia exclusiva.');
        ELSIF v_tipo_alim = 'mixta' THEN
            v_notas := array_append(v_notas, 'Mixto con predominio de leche materna (proteína 9%). Si predomina la fórmula, la proteína es 12%.');
        END IF;
    ELSIF v_meses < 36 THEN
        v_codigo := 'm6_a3';
    ELSIF v_meses < 72 THEN
        v_codigo := 'preescolar';
    ELSIF v_grupo = 'adolescente' THEN
        v_codigo := 'adolescente';
    ELSE
        v_codigo := 'escolar';
    END IF;
    SELECT prot_porc, lip_porc, cho_porc INTO v_prot_porc, v_lip_porc, v_cho_porc
    FROM public.catalogo_macro_pediatria WHERE codigo = v_codigo;
    SELECT p.g_kg INTO v_prot_gkg
    FROM public.catalogo_proteina_segura p
    WHERE p.edad_desde_meses <= v_meses AND v_meses < p.edad_hasta_meses AND p.sexo IN (v_sexo, 'A')
    ORDER BY CASE WHEN p.sexo = v_sexo THEN 0 ELSE 1 END
    LIMIT 1;
    IF v_prot_gkg IS NOT NULL AND v_tipo_alim IN ('mixta', 'familiar') THEN
        v_prot_gkg := ROUND(v_prot_gkg * CASE WHEN v_meses < 24 THEN 1.20 ELSE 1.30 END, 2);
    END IF;
    v_prot_menu := ROUND((v_req * v_prot_porc / 100.0 / 4.0)::numeric, 1);
    v_prot_gkg_g := ROUND((COALESCE(v_prot_gkg, 0) * v_peso)::numeric, 1);
    v_prot_dia := GREATEST(v_prot_menu, v_prot_gkg_g);
    v_lip_g := ROUND((v_req * v_lip_porc / 100.0 / 9.0)::numeric, 1);
    v_cho_g := ROUND((v_req * v_cho_porc / 100.0 / 4.0)::numeric, 1);
    v_fibra := ROUND(GREATEST(14.0 * v_req / 1000.0, v_meses / 12.0 + 5)::numeric, 1);
    v_agua := public.fn_holliday_ml(v_peso, v_dias);
    IF v_grupo = 'adolescente' THEN
        IF v_agua IS NOT NULL AND v_agua < 1500 THEN
            v_agua := 1500;
        END IF;
        v_notas := array_append(v_notas, 'Adolescente: 1,5 a 2 litros al día (6 a 8 vasos), además del cálculo de Holliday-Segar.');
        v_notas := array_append(v_notas, 'Distribución del régimen: desayuno 20-25%, almuerzo 30-35%, once 15-20%, cena 25%, colaciones 5% cada una.');
    END IF;
    v_notas := array_append(v_notas, 'AGS menor de 7% del VCT. Relación omega-6:omega-3 = 5:1. Ácido linoleico 2-4% del VCT. Colesterol de referencia: 100 mg por 100 kcal.');
    v_notas := array_append(v_notas, ('Peso usado: ' || v_tipo_peso || ', ' || v_peso::text || ' kg.'));
    IF v_cond = 'S' THEN
        v_notas := array_append(v_notas, 'No basta con aumentar un poco los alimentos que siempre consume.');
        IF p_en_inicial IS NOT NULL THEN
            SELECT g.kg_min, g.kg_max, g.g_semana_min, g.g_semana_max INTO v_gan
            FROM public.catalogo_ganancia_gestacional g WHERE g.en_inicial = p_en_inicial;
            IF FOUND THEN
                v_notas := array_append(v_notas, ('Ganancia recomendada para ' || p_en_inicial || ': ' || v_gan.kg_min::text || ' a ' || v_gan.kg_max::text || ' kg en la gestación.'));
            END IF;
        END IF;
    END IF;
    v_tramo := public.fn_tramo_micro_pediatria(v_meses);
    v_hierro := public.fn_micro_pediatria('hierro', v_tramo, v_sexo);
    v_vita := public.fn_micro_pediatria('vita', v_tramo, v_sexo);
    v_b12 := public.fn_micro_pediatria('b12', v_tramo, v_sexo);
    v_calcio := public.fn_micro_pediatria('calcio', v_tramo, v_sexo);
    v_zinc := public.fn_micro_pediatria('zinc', v_tramo, v_sexo);
    v_selenio := public.fn_micro_pediatria('selenio', v_tramo, v_sexo);
    v_potasio := public.fn_micro_pediatria('potasio', v_tramo, v_sexo);
    v_sodio := public.fn_micro_pediatria('sodio', v_tramo, v_sexo);
    v_omega := public.fn_micro_pediatria('omega3', v_tramo, v_sexo);
    IF v_cond = 'S' THEN
        v_hierro := COALESCE(public.fn_micro_pediatria('hierro', 'embarazo', v_sexo), v_hierro);
        v_vita := COALESCE(public.fn_micro_pediatria('vita', 'embarazo', v_sexo), v_vita);
        v_b12 := COALESCE(public.fn_micro_pediatria('b12', 'embarazo', v_sexo), v_b12);
        v_zinc := COALESCE(public.fn_micro_pediatria('zinc', 'embarazo', v_sexo), v_zinc);
        v_selenio := COALESCE(public.fn_micro_pediatria('selenio', 'embarazo', v_sexo), v_selenio);
        v_omega := COALESCE(public.fn_micro_pediatria('omega3', 'embarazo', v_sexo), v_omega);
    END IF;
    v_suplemento := public.fn_sugerir_suplemento_pediatrico(
        v_tipo_alim, v_meses, v_meses_corr, v_dias, v_eg, v_prem, v_peso_nac, v_cond, v_semana
    );
    INSERT INTO public.calculos_pediatria (
        paciente_id_paciente, fecha, grupo_etario, metodo_energia, tipo_peso, peso_usado_kg,
        tipo_alimentacion, actividad, puntaje_af, get_kcal, kcal_crecimiento, kcal_extra_embarazo,
        requerimiento_kcal, prot_g_kg, prot_porc_vct, prot_g_dia, lip_porc_vct, lip_g_dia,
        cho_porc_vct, cho_g_dia, fibra_g, agua_ml, ganancia_gestacional_kg, suplemento_sugerido, notas
    ) VALUES (
        p_id_paciente, p_fecha, v_grupo, v_metodo, v_tipo_peso, ROUND(v_peso, 2),
        v_tipo_alim, v_actividad, NULL, ROUND(v_get)::integer, ROUND(v_crec)::integer, v_extra,
        v_req, v_prot_gkg, v_prot_porc, v_prot_dia, v_lip_porc, v_lip_g,
        v_cho_porc, v_cho_g, v_fibra, v_agua, p_ganancia_gestacional_kg, v_suplemento,
        NULLIF(array_to_string(v_notas, ' '), '')
    )
    ON CONFLICT (paciente_id_paciente, fecha) DO UPDATE SET
        grupo_etario = EXCLUDED.grupo_etario,
        metodo_energia = EXCLUDED.metodo_energia,
        tipo_peso = EXCLUDED.tipo_peso,
        peso_usado_kg = EXCLUDED.peso_usado_kg,
        tipo_alimentacion = EXCLUDED.tipo_alimentacion,
        actividad = EXCLUDED.actividad,
        puntaje_af = EXCLUDED.puntaje_af,
        get_kcal = EXCLUDED.get_kcal,
        kcal_crecimiento = EXCLUDED.kcal_crecimiento,
        kcal_extra_embarazo = EXCLUDED.kcal_extra_embarazo,
        requerimiento_kcal = EXCLUDED.requerimiento_kcal,
        prot_g_kg = EXCLUDED.prot_g_kg,
        prot_porc_vct = EXCLUDED.prot_porc_vct,
        prot_g_dia = EXCLUDED.prot_g_dia,
        lip_porc_vct = EXCLUDED.lip_porc_vct,
        lip_g_dia = EXCLUDED.lip_g_dia,
        cho_porc_vct = EXCLUDED.cho_porc_vct,
        cho_g_dia = EXCLUDED.cho_g_dia,
        fibra_g = EXCLUDED.fibra_g,
        agua_ml = EXCLUDED.agua_ml,
        ganancia_gestacional_kg = EXCLUDED.ganancia_gestacional_kg,
        suplemento_sugerido = EXCLUDED.suplemento_sugerido,
        notas = EXCLUDED.notas;
    UPDATE public.requerimiento SET
        requerimiento_calorico = v_req,
        requerimiento_proteinas = v_prot_menu,
        requerimiento_carbohidratos = v_cho_g,
        requerimiento_lipidos = v_lip_g,
        requerimiento_n3 = v_omega,
        requerimiento_vita = v_vita,
        requerimiento_b12 = v_b12,
        requerimiento_calcio = v_calcio,
        requerimiento_hierro = v_hierro,
        requerimiento_selenio = v_selenio,
        requerimiento_zinc = v_zinc,
        requerimiento_potasio = v_potasio,
        requerimiento_sodio = v_sodio
    WHERE id_paciente = p_id_paciente AND fecha = p_fecha;
    IF NOT FOUND THEN
        INSERT INTO public.requerimiento (
            id_paciente, requerimiento_calorico, requerimiento_proteinas, requerimiento_carbohidratos,
            requerimiento_lipidos, requerimiento_n3, requerimiento_vita, requerimiento_b12,
            requerimiento_calcio, requerimiento_hierro, requerimiento_selenio, requerimiento_zinc,
            requerimiento_potasio, requerimiento_sodio, fecha
        ) VALUES (
            p_id_paciente, v_req, v_prot_menu, v_cho_g, v_lip_g, v_omega, v_vita, v_b12,
            v_calcio, v_hierro, v_selenio, v_zinc, v_potasio, v_sodio, p_fecha
        );
    END IF;
    RETURN v_req;
END;

$function$;
-- ddl-end --
ALTER FUNCTION public.fn_guardar_calculos_pediatria(integer,date,character varying,character varying,character varying,character varying,smallint,numeric,numeric,character varying,boolean,numeric) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_devolver_resumen_paciente | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_devolver_resumen_paciente(integer,text,character varying,text,character varying,character varying) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_devolver_resumen_paciente (IN p_id_paciente_resumen integer, IN p_texto text, IN p_codigo_falla character varying, IN p_mensaje_falla text, IN p_modelo character varying, IN p_version_prompt character varying)
	RETURNS TABLE (id_paciente_resumen integer, estado character varying)
	LANGUAGE plpgsql
	VOLATILE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$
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
-- ddl-end --
ALTER FUNCTION public.fn_devolver_resumen_paciente(integer,text,character varying,text,character varying,character varying) OWNER TO postgres;
-- ddl-end --
COMMENT ON FUNCTION public.fn_devolver_resumen_paciente(integer,text,character varying,text,character varying,character varying) IS E'Cierra un pedido en_curso: con texto queda listo (con modelo y versión del prompt); sin texto, fallido (con código y mensaje de la falla). 0 filas si el pedido no existe o no está en_curso. Los datos que no cumplen las reglas los rechazan los CHECK de paciente_resumen (SQLSTATE 23514).';
-- ddl-end --

-- object: public.fn_guardar_encuesta_egs | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_guardar_encuesta_egs(integer,character varying,jsonb) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_guardar_encuesta_egs (p_id_paciente integer, p_tipo character varying, p_respuestas jsonb)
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
    v_tipo text;
    v_id integer;
    v_puntaje smallint;
    v_resultado varchar(80);
    v_clave text;
    v_perdida numeric;
    v_actual numeric;
    v_anterior numeric;
    v_pct numeric;
    v_item smallint;
BEGIN
    IF p_id_paciente IS NULL OR NOT EXISTS (SELECT 1 FROM public.paciente WHERE id_paciente = p_id_paciente) THEN
        RAISE EXCEPTION 'Paciente no encontrado.';
    END IF;
    v_tipo := lower(btrim(COALESCE(p_tipo, '')));
    IF v_tipo NOT IN ('hospitalizado', 'hemodialisis', 'predialisis') THEN
        RAISE EXCEPTION 'Tipo de encuesta no válido.';
    END IF;
    IF p_respuestas IS NULL OR jsonb_typeof(p_respuestas) <> 'object' THEN
        RAISE EXCEPTION 'Las respuestas de la encuesta son obligatorias.';
    END IF;

    IF v_tipo IN ('hemodialisis', 'predialisis') THEN
        IF COALESCE(p_respuestas ->> 'perdida_6m_kg', '') !~ '^[0-9]+(\.[0-9]+)?$'
           OR COALESCE(p_respuestas ->> 'peso_habitual_kg', '') !~ '^[0-9]+(\.[0-9]+)?$'
           OR COALESCE(p_respuestas ->> 'peso_actual_kg', '') !~ '^[0-9]+(\.[0-9]+)?$' THEN
            RAISE EXCEPTION 'Indique la pérdida de 6 meses, el peso habitual y el peso actual.';
        END IF;
        v_perdida := (p_respuestas ->> 'perdida_6m_kg')::numeric;
        v_actual := (p_respuestas ->> 'peso_actual_kg')::numeric;
        v_anterior := v_actual + v_perdida;
        IF v_anterior <= 0 THEN
            RAISE EXCEPTION 'El peso anterior debe ser mayor que 0.';
        END IF;
        v_pct := round(v_perdida / v_anterior * 100, 1);
        IF v_tipo = 'hemodialisis' THEN
            v_item := CASE
                WHEN v_pct <= 0 THEN 1
                WHEN v_pct < 5 THEN 2
                WHEN v_pct < 10 THEN 3
                WHEN v_pct <= 15 THEN 4
                ELSE 5
            END;
            p_respuestas := p_respuestas || jsonb_build_object(
                'peso_anterior_kg', v_anterior,
                'porcentaje_perdida', v_pct,
                'perdida_peso', v_item
            );
        ELSE
            p_respuestas := p_respuestas || jsonb_build_object(
                'peso_anterior_kg', v_anterior,
                'porcentaje_perdida', v_pct,
                'cambio_porcentual', CASE
                    WHEN v_pct < 5 THEN 'menor_5'
                    WHEN v_pct <= 10 THEN '5_10'
                    ELSE 'mayor_10'
                END
            );
        END IF;
    END IF;

    IF v_tipo = 'hemodialisis' THEN
        v_puntaje := 0;
        FOREACH v_clave IN ARRAY ARRAY['perdida_peso', 'ingesta', 'sintomas_gi', 'funcional', 'comorbilidad', 'grasa', 'musculo', 'edema']
        LOOP
            IF p_respuestas ->> v_clave IS NULL OR (p_respuestas ->> v_clave) !~ '^[1-5]$' THEN
                RAISE EXCEPTION 'Cada ítem de hemodiálisis debe valer de 1 a 5.';
            END IF;
            v_puntaje := v_puntaje + (p_respuestas ->> v_clave)::smallint;
        END LOOP;
        v_resultado := CASE
            WHEN v_puntaje = 8 THEN 'Normal'
            WHEN v_puntaje BETWEEN 9 AND 23 THEN 'Desnutrición leve'
            WHEN v_puntaje BETWEEN 24 AND 31 THEN 'Desnutrición moderada'
            WHEN v_puntaje BETWEEN 32 AND 39 THEN 'Desnutrición grave'
            ELSE 'Desnutrición gravísima'
        END;
    ELSIF v_tipo = 'predialisis' THEN
        IF COALESCE(p_respuestas ->> 'ultimas_2_semanas', '') NOT IN ('aumento', 'sin_cambio', 'perdida') THEN
            RAISE EXCEPTION 'El cambio de las últimas 2 semanas no es válido.';
        END IF;
        IF COALESCE(p_respuestas ->> 'ingesta_cambio', '') NOT IN ('sin_cambio', 'cambio') THEN
            RAISE EXCEPTION 'El cambio de ingesta no es válido.';
        END IF;
        IF COALESCE(p_respuestas ->> 'deterioro', '') NOT IN ('ninguno', 'moderado', 'severo') THEN
            RAISE EXCEPTION 'El deterioro funcional no es válido.';
        END IF;
        IF COALESCE(p_respuestas ->> 'cambio_funcional', '') NOT IN ('mejora', 'sin_cambio', 'empeoramiento') THEN
            RAISE EXCEPTION 'El cambio funcional de las últimas 2 semanas no es válido.';
        END IF;
        IF COALESCE(p_respuestas ->> 'clase', '') NOT IN ('A', 'B', 'C') THEN
            RAISE EXCEPTION 'La clasificación global debe ser A, B o C.';
        END IF;
        FOREACH v_clave IN ARRAY ARRAY['grasa', 'musculo', 'edema', 'ascitis']
        LOOP
            IF p_respuestas ->> v_clave IS NULL OR (p_respuestas ->> v_clave) !~ '^[0-3]$' THEN
                RAISE EXCEPTION 'Cada signo físico de prediálisis debe valer de 0 a 3.';
            END IF;
        END LOOP;
        IF p_respuestas ->> 'ingesta_cambio' = 'cambio' THEN
            IF NULLIF(btrim(COALESCE(p_respuestas ->> 'ingesta_semanas', '')), '') IS NULL
               OR (p_respuestas ->> 'ingesta_semanas')::numeric < 0 THEN
                RAISE EXCEPTION 'Indique hace cuántas semanas cambió la ingesta.';
            END IF;
        END IF;
        v_resultado := CASE p_respuestas ->> 'clase'
            WHEN 'A' THEN 'Bien nutrido'
            WHEN 'B' THEN 'Malnutrición leve/moderada'
            ELSE 'Malnutrición grave'
        END;
        v_puntaje := NULL;
    ELSE
        IF COALESCE(p_respuestas ->> 'perdida_6m', '') NOT IN ('si', 'no', 'no_sabe') THEN
            RAISE EXCEPTION 'Indique si hubo pérdida de peso en 6 meses.';
        END IF;
        IF COALESCE(p_respuestas ->> 'ultimas_2_semanas', '') NOT IN ('continua', 'estable', 'subio', 'no_sabe') THEN
            RAISE EXCEPTION 'Indique el patrón de peso de las últimas 2 semanas.';
        END IF;
        IF COALESCE(p_respuestas ->> 'ingesta', '') NOT IN ('sin_alteraciones', 'hubo_alteraciones') THEN
            RAISE EXCEPTION 'Indique si cambió la ingesta.';
        END IF;
        IF COALESCE(p_respuestas ->> 'funcional', '') NOT IN ('sin_disfuncion', 'con_disfuncion') THEN
            RAISE EXCEPTION 'Indique la capacidad funcional.';
        END IF;
        IF COALESCE(p_respuestas ->> 'estres', '') NOT IN ('bajo', 'moderado', 'severo') THEN
            RAISE EXCEPTION 'Indique la demanda metabólica.';
        END IF;
        IF COALESCE(p_respuestas ->> 'clase', '') NOT IN ('bien_nutrido', 'moderado', 'grave') THEN
            RAISE EXCEPTION 'Indique la evaluación subjetiva.';
        END IF;
        IF COALESCE(p_respuestas ->> 'peso_habitual_kg', '') !~ '^[0-9]+(\.[0-9]+)?$' THEN
            RAISE EXCEPTION 'El peso habitual es obligatorio.';
        END IF;
        IF NULLIF(btrim(COALESCE(p_respuestas ->> 'diagnosticos', '')), '') IS NULL THEN
            RAISE EXCEPTION 'Indique el diagnóstico principal.';
        END IF;
        IF p_respuestas ->> 'ingesta' = 'hubo_alteraciones' THEN
            IF COALESCE(p_respuestas ->> 'ingesta_dias', '') !~ '^[0-9]+$'
               OR COALESCE(p_respuestas ->> 'ingesta_tipo', '') NOT IN ('solida_menor', 'liquida_completa', 'liquida_incompleta', 'ayuno') THEN
                RAISE EXCEPTION 'Indique hace cuántos días cambió la ingesta y a qué tipo de dieta.';
            END IF;
        END IF;
        IF p_respuestas ->> 'funcional' = 'con_disfuncion' THEN
            IF COALESCE(p_respuestas ->> 'funcional_dias', '') !~ '^[0-9]+$'
               OR COALESCE(p_respuestas ->> 'funcional_tipo', '') NOT IN ('trabajo_suboptimo', 'ambulatorio', 'postrado') THEN
                RAISE EXCEPTION 'Indique la duración y el tipo de disfunción.';
            END IF;
        END IF;
        IF lower(p_respuestas ->> 'sintomas_15d') = 'true' THEN
            FOREACH v_clave IN ARRAY ARRAY['vomitos', 'nauseas', 'diarrea', 'falta_apetito']
            LOOP
                IF lower(COALESCE(p_respuestas ->> v_clave, '')) NOT IN ('true', 'false') THEN
                    RAISE EXCEPTION 'Indique cada síntoma gastrointestinal.';
                END IF;
            END LOOP;
        END IF;
        FOREACH v_clave IN ARRAY ARRAY['grasa', 'musculo', 'edema_tobillos', 'edema_sacro', 'ascitis']
        LOOP
            IF COALESCE(p_respuestas ->> v_clave, '') NOT IN ('normal', 'leve', 'moderada', 'importante') THEN
                RAISE EXCEPTION 'Cada ítem del examen físico debe calificarse.';
            END IF;
        END LOOP;
        IF p_respuestas ->> 'sintomas_15d' IS NULL
           OR lower(p_respuestas ->> 'sintomas_15d') NOT IN ('true', 'false') THEN
            RAISE EXCEPTION 'Indique si hay síntomas gastrointestinales de más de 15 días.';
        END IF;
        v_resultado := CASE p_respuestas ->> 'clase'
            WHEN 'bien_nutrido' THEN 'Bien nutrido'
            WHEN 'moderado' THEN 'Moderadamente desnutrido o sospecha de desnutrición'
            ELSE 'Gravemente desnutrido'
        END;
        v_puntaje := NULL;
    END IF;

    INSERT INTO public.encuesta_global_subjetiva (id_paciente, tipo, respuestas, puntaje, resultado)
    VALUES (p_id_paciente, v_tipo, p_respuestas, v_puntaje, v_resultado)
    RETURNING id_encuesta INTO v_id;

    RETURN v_id;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_guardar_encuesta_egs(integer,character varying,jsonb) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_citas_ventana_resumen | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_citas_ventana_resumen() CASCADE;
CREATE OR REPLACE FUNCTION public.fn_citas_ventana_resumen ()
	RETURNS TABLE (id_paciente integer, id_nutricionista integer, fecha_hora_cita timestamp)
	LANGUAGE plpgsql
	VOLATILE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$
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
-- ddl-end --
ALTER FUNCTION public.fn_citas_ventana_resumen() OWNER TO postgres;
-- ddl-end --
COMMENT ON FUNCTION public.fn_citas_ventana_resumen() IS E'Las citas Reservada de todos los nutricionistas que están en la ventana del resumen automático: desde 1 h antes de su inicio hasta 1 h después, en hora de Chile. Las dos horas son las constantes del inicio. La usan fn_encolar_resumenes_citas y fn_pedir_resumen_paciente. No cambia nada: se puede correr para ver qué hay en la ventana.';
-- ddl-end --

-- object: public.fn_encolar_resumenes_citas | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_encolar_resumenes_citas() CASCADE;
CREATE OR REPLACE FUNCTION public.fn_encolar_resumenes_citas ()
	RETURNS TABLE (id_paciente_resumen integer, nuevo boolean)
	LANGUAGE plpgsql
	VOLATILE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$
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
-- ddl-end --
ALTER FUNCTION public.fn_encolar_resumenes_citas() OWNER TO postgres;
-- ddl-end --
COMMENT ON FUNCTION public.fn_encolar_resumenes_citas() IS E'Resumen automático: crea un pedido en_cola, a nombre del nutricionista de la cita, por cada cita de la ventana (fn_citas_ventana_resumen) que no tiene ningún pedido, en ningún estado. Si el par tiene un pedido en_cola sin cita, le asigna la cita en vez de crear otro; si tiene uno en_curso, o en_cola con otra cita, la cita espera a la próxima llamada. Devuelve una fila por pedido: nuevo = true si lo creó, false si le asignó la cita. 0 filas si no había nada que hacer. Es idempotente. La llama la API en cada toma (Paso 6).';
-- ddl-end --

-- object: public.fn_ficha_paciente | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_ficha_paciente(integer,integer,timestamp) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_ficha_paciente (p_id_paciente integer, p_id_nutricionista integer, p_fecha_hora_cita timestamp DEFAULT NULL::timestamp without time zone)
	RETURNS jsonb
	LANGUAGE plpgsql
	VOLATILE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$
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
-- ddl-end --
ALTER FUNCTION public.fn_ficha_paciente(integer,integer,timestamp) OWNER TO postgres;
-- ddl-end --
COMMENT ON FUNCTION public.fn_ficha_paciente(integer,integer,timestamp) IS E'Ficha del paciente para el resumen de la consulta, en JSON: una clave por sección (paciente, rechazos, cita_actual, ultima_cita y antropometria), solo las que tienen datos y sin campos vacíos. NULL si el paciente no existe. Las citas son solo las del nutricionista indicado. Con p_fecha_hora_cita (la cita del pedido), la cita actual es esa, si sigue siendo una atención, y la última es la atención anterior a ella; sin ella (NULL, el valor por defecto), la actual es la primera atención desde 1 h antes de ahora. No trae datos que identifiquen al paciente. Los textos van completos, nunca cortados; los topes del inicio limitan solo cuántas mediciones y rechazos entran, siempre enteros. La usa fn_tomar_resumen_paciente; también se puede correr sola, con dos argumentos, para leer lo que recibe el modelo.';
-- ddl-end --

-- object: public.fn_pedir_resumen_paciente | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_pedir_resumen_paciente(integer,integer) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_pedir_resumen_paciente (IN p_id_paciente integer, IN p_id_nutricionista integer)
	RETURNS TABLE (id_paciente_resumen integer, estado character varying, nuevo boolean)
	LANGUAGE plpgsql
	VOLATILE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$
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
-- ddl-end --
ALTER FUNCTION public.fn_pedir_resumen_paciente(integer,integer) OWNER TO postgres;
-- ddl-end --
COMMENT ON FUNCTION public.fn_pedir_resumen_paciente(integer,integer) IS E'Pide un resumen del paciente para el nutricionista. Si ya hay un pedido abierto (en_cola o en_curso), lo devuelve con nuevo = false, sin cambiarle la cita; si no, crea uno en_cola con nuevo = true, con la primera cita del par en la ventana (fn_citas_ventana_resumen), o sin cita si no hay ninguna. Antes cierra como fallido (tiempo_agotado) un pedido en_curso de ese par con más de 5 min. 0 filas si el paciente no existe. No revisa que el nutricionista atienda al paciente: eso lo hace la API.';
-- ddl-end --

-- object: public.fn_tomar_resumen_paciente | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_tomar_resumen_paciente() CASCADE;
CREATE OR REPLACE FUNCTION public.fn_tomar_resumen_paciente ()
	RETURNS TABLE (id_paciente_resumen integer, ficha jsonb)
	LANGUAGE plpgsql
	VOLATILE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$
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
-- ddl-end --
ALTER FUNCTION public.fn_tomar_resumen_paciente() OWNER TO postgres;
-- ddl-end --
COMMENT ON FUNCTION public.fn_tomar_resumen_paciente() IS E'Toma el pedido más antiguo en_cola (FOR UPDATE SKIP LOCKED), lo pasa a en_curso y devuelve su id con la ficha (fn_ficha_paciente, con la cita del pedido). 0 filas si la cola está vacía. Si armar la ficha falla, el pedido queda fallido (error_ficha) y devuelve 0 filas. No revisa los turnos de la GPU: eso lo hace la API antes de llamarla.';
-- ddl-end --

-- object: public.fn_ultimo_resumen_paciente | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_ultimo_resumen_paciente(integer,integer) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_ultimo_resumen_paciente (IN p_id_paciente integer, IN p_id_nutricionista integer)
	RETURNS TABLE (id_paciente_resumen integer, estado character varying, fecha_pedido timestamp, codigo_falla character varying, mensaje_falla text, texto text, modelo character varying, version_prompt character varying, fecha_texto timestamp, fecha_hora_cita_texto text)
	LANGUAGE plpgsql
	STABLE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$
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
-- ddl-end --
ALTER FUNCTION public.fn_ultimo_resumen_paciente(integer,integer) OWNER TO postgres;
-- ddl-end --
COMMENT ON FUNCTION public.fn_ultimo_resumen_paciente(integer,integer) IS E'Lo que muestra el modal: el estado, la fecha y la falla del último pedido del paciente y el nutricionista, y el texto, el modelo, la versión del prompt, la fecha (fecha_texto) y la cita (fecha_hora_cita_texto) del último listo, que puede ser de un pedido anterior. fecha_pedido y fecha_texto son instantes en UTC; fecha_hora_cita_texto es texto YYYY-MM-DDTHH:MI en hora civil de Chile, o NULL si ese resumen no tiene cita. 0 filas si nunca se pidió.';
-- ddl-end --

-- object: public.fn_guardar_calculos_deportiva | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_guardar_calculos_deportiva(integer,integer,boolean,boolean) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_guardar_calculos_deportiva (p_id_paciente integer, p_hidratacion_ml_dia integer DEFAULT NULL::integer, p_usa_insulina boolean DEFAULT false, p_guardar_peri boolean DEFAULT false)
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
    v_kcal_sem integer;
    v_kcal_dia integer;
    v_perfil record;
    v_cho_pre numeric(4,1);
    v_cho_post numeric(4,1);
BEGIN
    IF p_id_paciente IS NULL THEN
        RAISE EXCEPTION 'Paciente es obligatorio.';
    END IF;

    IF NOT EXISTS (SELECT 1 FROM public.paciente WHERE id_paciente = p_id_paciente) THEN
        RAISE EXCEPTION 'Paciente ID % no encontrado.', p_id_paciente;
    END IF;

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
    v_cho_pre := CASE WHEN p_usa_insulina THEN 15 ELSE NULL END;
    v_cho_post := CASE WHEN p_usa_insulina THEN 15 ELSE NULL END;

    INSERT INTO public.calculos_deportiva (
        paciente_id_paciente, fecha, kcal_ejercicio_semana, kcal_ejercicio_dia,
        cho_pre_g, cho_post_g, hidratacion_ml_dia
    ) VALUES (
        p_id_paciente, v_fecha, v_kcal_sem, v_kcal_dia,
        CASE WHEN p_guardar_peri THEN v_cho_pre ELSE NULL END,
        CASE WHEN p_guardar_peri THEN v_cho_post ELSE NULL END,
        CASE WHEN p_guardar_peri THEN p_hidratacion_ml_dia ELSE NULL END
    )
    ON CONFLICT (paciente_id_paciente, fecha) DO UPDATE SET
        kcal_ejercicio_semana = EXCLUDED.kcal_ejercicio_semana,
        kcal_ejercicio_dia = EXCLUDED.kcal_ejercicio_dia,
        cho_pre_g = CASE WHEN p_guardar_peri THEN EXCLUDED.cho_pre_g ELSE public.calculos_deportiva.cho_pre_g END,
        cho_post_g = CASE WHEN p_guardar_peri THEN EXCLUDED.cho_post_g ELSE public.calculos_deportiva.cho_post_g END,
        hidratacion_ml_dia = CASE WHEN p_guardar_peri THEN EXCLUDED.hidratacion_ml_dia ELSE public.calculos_deportiva.hidratacion_ml_dia END;

    RETURN v_fecha;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_guardar_calculos_deportiva(integer,integer,boolean,boolean) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_guardar_perfil_renal | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_guardar_perfil_renal(integer,date,smallint,character varying,date,smallint,numeric,integer,character varying,character varying,text) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_guardar_perfil_renal (p_id_paciente integer, p_fecha date, p_estadio_kdigo smallint, p_modalidad_tratamiento character varying, p_fecha_inicio_dialisis date DEFAULT NULL::date, p_sesiones_hd_semana smallint DEFAULT NULL::smallint, p_peso_seco_kg numeric DEFAULT NULL::numeric, p_diuresis_residual_ml_dia integer DEFAULT NULL::integer, p_etiologia character varying DEFAULT NULL::character varying, p_acceso_vascular character varying DEFAULT NULL::character varying, p_notas text DEFAULT NULL::text)
	RETURNS void
	LANGUAGE plpgsql
	VOLATILE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$
BEGIN
	IF p_id_paciente IS NULL OR p_fecha IS NULL OR p_estadio_kdigo IS NULL OR p_modalidad_tratamiento IS NULL THEN
		RAISE EXCEPTION 'Paciente, fecha, estadio y modalidad son obligatorios.';
	END IF;
	IF NOT EXISTS (SELECT 1 FROM public.paciente p WHERE p.id_paciente = p_id_paciente) THEN
		RAISE EXCEPTION 'Paciente ID % no encontrado.', p_id_paciente;
	END IF;
	INSERT INTO public.perfil_renal (
		paciente_id_paciente, fecha, estadio_kdigo, modalidad_tratamiento, fecha_inicio_dialisis,
		sesiones_hd_semana, peso_seco_kg, diuresis_residual_ml_dia, etiologia, acceso_vascular,
		notas
	) VALUES (
		p_id_paciente, p_fecha, p_estadio_kdigo, lower(p_modalidad_tratamiento), p_fecha_inicio_dialisis,
		p_sesiones_hd_semana, p_peso_seco_kg, p_diuresis_residual_ml_dia, p_etiologia, p_acceso_vascular,
		p_notas
	)
	ON CONFLICT (paciente_id_paciente, fecha) DO UPDATE SET
		estadio_kdigo = EXCLUDED.estadio_kdigo,
		modalidad_tratamiento = EXCLUDED.modalidad_tratamiento,
		fecha_inicio_dialisis = EXCLUDED.fecha_inicio_dialisis,
		sesiones_hd_semana = EXCLUDED.sesiones_hd_semana,
		peso_seco_kg = EXCLUDED.peso_seco_kg,
		diuresis_residual_ml_dia = EXCLUDED.diuresis_residual_ml_dia,
		etiologia = EXCLUDED.etiologia,
		acceso_vascular = EXCLUDED.acceso_vascular,
		notas = EXCLUDED.notas;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_guardar_perfil_renal(integer,date,smallint,character varying,date,smallint,numeric,integer,character varying,character varying,text) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_guardar_antropometria | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_guardar_antropometria(integer,date,numeric,numeric,numeric,numeric,numeric,numeric,numeric,numeric,numeric) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_guardar_antropometria (p_id_paciente integer, p_fecha date, p_peso_kg numeric, p_talla_cm numeric, p_circ_cintura_cm numeric, p_perim_braquial_mm numeric, p_pliegue_tricipital_mm numeric, p_pliegue_bicipital_mm numeric, p_pliegue_suprailiaco_mm numeric, p_pliegue_subescapular_mm numeric, p_perimetro_carpo_cm numeric DEFAULT NULL::numeric)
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
    -- Obligatorios: paciente, fecha, peso y talla. Cintura, perímetro y pliegues pueden ir vacíos.
    IF p_id_paciente IS NULL OR p_fecha IS NULL OR p_peso_kg IS NULL OR p_talla_cm IS NULL THEN
        RAISE EXCEPTION 'Paciente, fecha, peso y talla son obligatorios.';
    END IF;

    IF p_peso_kg <= 0 OR p_talla_cm <= 0
       OR (p_circ_cintura_cm IS NOT NULL AND p_circ_cintura_cm <= 0)
       OR (p_perim_braquial_mm IS NOT NULL AND p_perim_braquial_mm <= 0)
       OR (p_pliegue_tricipital_mm IS NOT NULL AND p_pliegue_tricipital_mm <= 0)
       OR (p_pliegue_bicipital_mm IS NOT NULL AND p_pliegue_bicipital_mm <= 0)
       OR (p_pliegue_suprailiaco_mm IS NOT NULL AND p_pliegue_suprailiaco_mm <= 0)
       OR (p_pliegue_subescapular_mm IS NOT NULL AND p_pliegue_subescapular_mm <= 0)
       OR (p_perimetro_carpo_cm IS NOT NULL AND p_perimetro_carpo_cm <= 0)
    THEN
         RAISE EXCEPTION 'Los valores numéricos de mediciones deben ser positivos.';
    END IF;


    -- Realizar UPSERT en la tabla Antropometria
    INSERT INTO public.Antropometria (
        Paciente_id_paciente, fecha, peso_kg, talla_cm, circunferencia_cintura_cm,
        perimetro_braquial_mm, pliegue_tricipital_mm, pliegue_bicipital_mm,
        pliegue_suprailiaco_mm, pliegue_subescapular_mm, perimetro_carpo_cm
    ) VALUES (
        p_id_paciente, p_fecha, p_peso_kg, p_talla_cm, p_circ_cintura_cm,
        p_perim_braquial_mm, p_pliegue_tricipital_mm, p_pliegue_bicipital_mm,
        p_pliegue_suprailiaco_mm, p_pliegue_subescapular_mm, p_perimetro_carpo_cm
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
        pliegue_subescapular_mm   = EXCLUDED.pliegue_subescapular_mm,
        perimetro_carpo_cm        = COALESCE(EXCLUDED.perimetro_carpo_cm, public.antropometria.perimetro_carpo_cm);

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
ALTER FUNCTION public.fn_guardar_antropometria(integer,date,numeric,numeric,numeric,numeric,numeric,numeric,numeric,numeric,numeric) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_guardar_calculo_antropometria | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_guardar_calculo_antropometria(integer,date,numeric,numeric,numeric,numeric,numeric,numeric,numeric,numeric,numeric) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_guardar_calculo_antropometria (p_id_paciente integer, p_fecha date, p_peso_kg numeric, p_talla_cm numeric, p_circ_cintura_cm numeric, p_perim_braquial_mm numeric, p_pliegue_tricipital_mm numeric, p_pliegue_bicipital_mm numeric, p_pliegue_suprailiaco_mm numeric, p_pliegue_subescapular_mm numeric, p_perimetro_carpo_cm numeric DEFAULT NULL::numeric)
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
                   p_pliegue_suprailiaco_mm, p_pliegue_subescapular_mm, p_perimetro_carpo_cm
               ) INTO v_guardar_antropo_result;

        -- Verificar si la función tuvo éxito (devuelve el id_paciente)
        IF v_guardar_antropo_result IS NULL OR v_guardar_antropo_result <> p_id_paciente THEN
             RAISE EXCEPTION 'Fallo al guardar/actualizar los datos base de antropometría para Paciente ID % y Fecha %.', p_id_paciente, p_fecha;
        END IF;
    EXCEPTION
        -- Capturar excepciones específicas de fn_guardar_antropometria si es necesario
        WHEN OTHERS THEN RAISE EXCEPTION 'Error ejecutando fn_guardar_antropometria: %', SQLERRM;
    END;

    -- 2. Calcular solo con las medidas que cada función necesita.
    --    IMC usa peso y talla, que son obligatorios.
    SELECT public.fn_calcular_imc(p_id_paciente, p_fecha) INTO v_imc_calculado;

    IF p_circ_cintura_cm IS NOT NULL AND p_circ_cintura_cm > 0 THEN
        SELECT public.fn_calcular_ict(p_id_paciente, p_fecha) INTO v_ict_calculado;
    END IF;

    IF p_perim_braquial_mm IS NOT NULL AND p_perim_braquial_mm > 0
       AND p_pliegue_tricipital_mm IS NOT NULL AND p_pliegue_tricipital_mm > 0 THEN
        SELECT public.fn_calcular_pmb(p_id_paciente, p_fecha) INTO v_pmb_calculado;
        SELECT public.fn_calcular_amb(p_id_paciente, p_fecha) INTO v_amb_calculado;
        SELECT public.fn_calcular_agb(p_id_paciente, p_fecha) INTO v_agb_calculado;
    END IF;

    IF p_pliegue_tricipital_mm IS NOT NULL AND p_pliegue_tricipital_mm > 0
       AND p_pliegue_bicipital_mm IS NOT NULL AND p_pliegue_bicipital_mm > 0
       AND p_pliegue_suprailiaco_mm IS NOT NULL AND p_pliegue_suprailiaco_mm > 0
       AND p_pliegue_subescapular_mm IS NOT NULL AND p_pliegue_subescapular_mm > 0 THEN
        SELECT public.fn_calcular_pg(p_id_paciente, p_fecha) INTO v_pg_calculado;
    END IF;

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
   
   -- 4. Diagnosticar solo los indicadores que se pudieron calcular.
    SELECT public.fn_diagnosticar_imc(p_id_paciente, p_fecha) INTO v_id_diag_imc;

    IF v_ict_calculado IS NOT NULL THEN
        SELECT public.fn_diagnosticar_ict(p_id_paciente, p_fecha) INTO v_id_diag_ict;
    END IF;
    IF v_amb_calculado IS NOT NULL THEN
        SELECT public.fn_diagnosticar_amb(p_id_paciente, p_fecha) INTO v_id_diag_amb;
    END IF;
    IF v_agb_calculado IS NOT NULL THEN
        SELECT public.fn_diagnosticar_agb(p_id_paciente, p_fecha) INTO v_id_diag_agb;
    END IF;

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
ALTER FUNCTION public.fn_guardar_calculo_antropometria(integer,date,numeric,numeric,numeric,numeric,numeric,numeric,numeric,numeric,numeric) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_guardar_antropometria_y_reqs | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_guardar_antropometria_y_reqs(integer,numeric,numeric,numeric,numeric,numeric,numeric,numeric,numeric,numeric,numeric,numeric,character varying,numeric[],character varying,character varying,character varying,boolean,integer,boolean,numeric) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_guardar_antropometria_y_reqs (p_id_paciente integer, p_peso_kg numeric, p_talla_cm numeric, p_circ_cintura_cm numeric, p_perim_braquial_mm numeric, p_pliegue_tricipital_mm numeric, p_pliegue_bicipital_mm numeric, p_pliegue_suprailiaco_mm numeric, p_pliegue_subescapular_mm numeric, p_porc_prot numeric, p_porc_cho numeric, p_porc_lip numeric, p_formula character varying DEFAULT 'mifflin'::character varying, p_coeficientes numeric[] DEFAULT NULL::numeric[], p_modo_prot character varying DEFAULT 'porcentaje'::character varying, p_modo_cho character varying DEFAULT 'porcentaje'::character varying, p_modo_lip character varying DEFAULT 'porcentaje'::character varying, p_sumar_ejercicio boolean DEFAULT false, p_hidratacion_ml_dia integer DEFAULT NULL::integer, p_usa_insulina boolean DEFAULT false, p_perimetro_carpo_cm numeric DEFAULT NULL::numeric)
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
    v_modo_prot TEXT;
    v_modo_cho TEXT;
    v_modo_lip TEXT;
    v_kcal_prot NUMERIC;
    v_kcal_cho NUMERIC;
    v_kcal_lip NUMERIC;
    v_ej_dia INTEGER;
    v_suma_kcal NUMERIC;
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
                   p_pliegue_suprailiaco_mm, p_pliegue_subescapular_mm, p_perimetro_carpo_cm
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

    -- 3. Modo de cada macro y energía del día
    v_modo_prot := lower(btrim(COALESCE(NULLIF(p_modo_prot, ''), 'porcentaje')));
    v_modo_cho := lower(btrim(COALESCE(NULLIF(p_modo_cho, ''), 'porcentaje')));
    v_modo_lip := lower(btrim(COALESCE(NULLIF(p_modo_lip, ''), 'porcentaje')));
    IF v_modo_prot NOT IN ('porcentaje', 'g_kg')
       OR v_modo_cho NOT IN ('porcentaje', 'g_kg')
       OR v_modo_lip NOT IN ('porcentaje', 'g_kg') THEN
        RAISE EXCEPTION 'El modo de cada macronutriente debe ser porcentaje o g/kg.';
    END IF;
    IF (v_modo_prot = 'porcentaje' AND (p_porc_prot < 0 OR p_porc_prot > 100))
       OR (v_modo_cho = 'porcentaje' AND (p_porc_cho < 0 OR p_porc_cho > 100))
       OR (v_modo_lip = 'porcentaje' AND (p_porc_lip < 0 OR p_porc_lip > 100)) THEN
        RAISE EXCEPTION 'Un porcentaje de macronutriente debe estar entre 0 y 100.';
    END IF;
    IF (v_modo_prot = 'g_kg' OR v_modo_cho = 'g_kg' OR v_modo_lip = 'g_kg')
       AND (p_peso_kg IS NULL OR p_peso_kg <= 0) THEN
        RAISE EXCEPTION 'Se requiere el peso del día para calcular gramos por kilo.';
    END IF;
    IF v_modo_prot = 'porcentaje' AND v_modo_cho = 'porcentaje' AND v_modo_lip = 'porcentaje'
       AND ((p_porc_prot + p_porc_cho + p_porc_lip) < 99.9 OR (p_porc_prot + p_porc_cho + p_porc_lip) > 100.1) THEN
        RAISE EXCEPTION 'La suma de los porcentajes de macronutrientes debe ser 100%%.';
    END IF;

    BEGIN
        v_total_kcal := public.fn_calcular_kcal(p_id_paciente, v_fecha, p_formula, p_coeficientes);
        IF v_total_kcal IS NULL OR v_total_kcal <= 0 THEN RAISE EXCEPTION 'No se pudieron calcular las Kcal base válidas para paciente ID % en fecha %.', p_id_paciente, v_fecha; END IF;
    EXCEPTION WHEN OTHERS THEN RAISE EXCEPTION 'Error al llamar a calcular_kcal para paciente ID % en fecha %: %', p_id_paciente, v_fecha, SQLERRM;
    END;

    IF COALESCE(p_sumar_ejercicio, false) THEN
        PERFORM public.fn_guardar_calculos_deportiva(
            p_id_paciente, p_hidratacion_ml_dia, COALESCE(p_usa_insulina, false), true
        );
        SELECT cd.kcal_ejercicio_dia INTO v_ej_dia
        FROM public.calculos_deportiva cd
        WHERE cd.paciente_id_paciente = p_id_paciente
          AND cd.fecha = v_fecha;
        v_total_kcal := v_total_kcal + COALESCE(v_ej_dia, 0);
    END IF;

    -- 4. Calcular Macros
    v_kcal_prot := CASE WHEN v_modo_prot = 'porcentaje'
        THEN v_total_kcal * (p_porc_prot / 100.0)
        ELSE p_porc_prot * p_peso_kg * 4 END;
    v_kcal_cho := CASE WHEN v_modo_cho = 'porcentaje'
        THEN v_total_kcal * (p_porc_cho / 100.0)
        ELSE p_porc_cho * p_peso_kg * 4 END;
    v_kcal_lip := CASE WHEN v_modo_lip = 'porcentaje'
        THEN v_total_kcal * (p_porc_lip / 100.0)
        ELSE p_porc_lip * p_peso_kg * 9 END;

    IF v_modo_prot = 'g_kg' OR v_modo_cho = 'g_kg' OR v_modo_lip = 'g_kg' THEN
        v_suma_kcal := v_kcal_prot + v_kcal_cho + v_kcal_lip;
        IF v_suma_kcal < v_total_kcal * 0.99 OR v_suma_kcal > v_total_kcal * 1.01 THEN
            RAISE EXCEPTION 'Las kcal de los macronutrientes (proteína %, carbohidratos %, lípidos %) no suman la energía del día (%).',
                ROUND(v_kcal_prot, 1), ROUND(v_kcal_cho, 1), ROUND(v_kcal_lip, 1), ROUND(v_total_kcal, 1);
        END IF;
    END IF;

    v_prot_g := ROUND(v_kcal_prot / 4.0, 1);
    v_cho_g  := ROUND(v_kcal_cho / 4.0, 1);
    v_lip_g  := ROUND(v_kcal_lip / 9.0, 1);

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
ALTER FUNCTION public.fn_guardar_antropometria_y_reqs(integer,numeric,numeric,numeric,numeric,numeric,numeric,numeric,numeric,numeric,numeric,numeric,character varying,numeric[],character varying,character varying,character varying,boolean,integer,boolean,numeric) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_guardar_evaluacion_nutricional_renal | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_guardar_evaluacion_nutricional_renal(integer,date,numeric,character varying,smallint,character varying,character varying,text) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_guardar_evaluacion_nutricional_renal (p_id_paciente integer, p_fecha date, p_peso_usado_kg numeric DEFAULT NULL::numeric, p_tipo_peso_usado character varying DEFAULT NULL::character varying, p_mis_puntaje smallint DEFAULT NULL::smallint, p_clasif_nutricional character varying DEFAULT NULL::character varying, p_metodo_composicion character varying DEFAULT NULL::character varying, p_observaciones text DEFAULT NULL::text)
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
	v_peso numeric;
	v_talla numeric;
	v_imc numeric;
BEGIN
	IF p_id_paciente IS NULL OR p_fecha IS NULL THEN
		RAISE EXCEPTION 'Paciente y fecha son obligatorios.';
	END IF;
	SELECT a.peso_kg, a.talla_cm INTO v_peso, v_talla
	FROM public.antropometria a
	WHERE a.paciente_id_paciente = p_id_paciente AND a.fecha <= p_fecha
	ORDER BY a.fecha DESC
	LIMIT 1;
	v_peso := COALESCE(p_peso_usado_kg, v_peso);
	IF v_peso IS NOT NULL AND v_talla IS NOT NULL AND v_talla > 0 THEN
		v_imc := ROUND(v_peso / power(v_talla / 100.0, 2), 1);
	END IF;
	INSERT INTO public.evaluacion_nutricional_renal (
		paciente_id_paciente, fecha, peso_usado_kg, tipo_peso_usado,
		mis_puntaje, clasif_nutricional, metodo_composicion, observaciones
	) VALUES (
		p_id_paciente, p_fecha, v_peso, p_tipo_peso_usado,
		p_mis_puntaje, p_clasif_nutricional, p_metodo_composicion, p_observaciones
	)
	ON CONFLICT (paciente_id_paciente, fecha) DO UPDATE SET
		peso_usado_kg = EXCLUDED.peso_usado_kg,
		tipo_peso_usado = EXCLUDED.tipo_peso_usado,
		mis_puntaje = EXCLUDED.mis_puntaje,
		clasif_nutricional = EXCLUDED.clasif_nutricional,
		metodo_composicion = EXCLUDED.metodo_composicion,
		observaciones = EXCLUDED.observaciones;
	RETURN v_imc;
END;
$function$;
-- ddl-end --
ALTER FUNCTION public.fn_guardar_evaluacion_nutricional_renal(integer,date,numeric,character varying,smallint,character varying,character varying,text) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_registrar_nutricionista | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_registrar_nutricionista(character varying,character,character varying,character varying,character varying,character varying,character varying,character varying,bytea) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_registrar_nutricionista (p_rut_nutricionista character varying, p_dv character, p_primer_nombre character varying, p_apellido_paterno character varying, p_correo character varying, p_contrasena character varying, p_nombre_archivo character varying, p_tipo_mime character varying, p_archivo bytea)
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
        id_nutricionista, rut_nutricionista, dv, primer_nombre,
        apellido_paterno, correo, contrasena
    )
    VALUES (
        v_id_nutricionista, p_rut_nutricionista, p_dv, p_primer_nombre,
        p_apellido_paterno, p_correo, p_contrasena
    );

    INSERT INTO public.nutricionista_documento (
        id_nutricionista, nombre_archivo, tipo_mime, archivo
    )
    VALUES (
        v_id_nutricionista, p_nombre_archivo, p_tipo_mime, p_archivo
    );

    RETURN v_id_nutricionista;
END;

$function$;
-- ddl-end --
ALTER FUNCTION public.fn_registrar_nutricionista(character varying,character,character varying,character varying,character varying,character varying,character varying,character varying,bytea) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_revisar_nutricionista | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_revisar_nutricionista(integer,character varying,character varying,text) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_revisar_nutricionista (p_id_nutricionista integer, p_estado character varying, p_revisado_por character varying, p_motivo text)
	RETURNS boolean
	LANGUAGE plpgsql
	VOLATILE 
	CALLED ON NULL INPUT
	SECURITY INVOKER
	PARALLEL UNSAFE
	COST 100
	AS 
$function$

DECLARE
    v_filas integer;
BEGIN
    -- solo se puede revisar una cuenta que siga pendiente
    UPDATE public.nutricionista
    SET estado_verificacion = p_estado
    WHERE id_nutricionista = p_id_nutricionista
      AND estado_verificacion = 'pendiente';

    GET DIAGNOSTICS v_filas = ROW_COUNT;
    IF v_filas = 0 THEN
        RETURN false;
    END IF;

    -- registra la revisión en el último documento subido
    UPDATE public.nutricionista_documento
    SET fecha_revision = now(),
        revisado_por   = p_revisado_por,
        motivo_rechazo = CASE WHEN p_estado = 'rechazado' THEN p_motivo ELSE NULL END
    WHERE id_documento = (
        SELECT id_documento
        FROM public.nutricionista_documento
        WHERE id_nutricionista = p_id_nutricionista
        ORDER BY fecha_subida DESC
        LIMIT 1
    );

    RETURN true;
END;

$function$;
-- ddl-end --
ALTER FUNCTION public.fn_revisar_nutricionista(integer,character varying,character varying,text) OWNER TO postgres;
-- ddl-end --

-- object: public.fn_desvincular_paciente | type: FUNCTION --
-- DROP FUNCTION IF EXISTS public.fn_desvincular_paciente(integer,integer) CASCADE;
CREATE OR REPLACE FUNCTION public.fn_desvincular_paciente (p_id_paciente integer, p_id_nutricionista integer)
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
    v_filas integer;
BEGIN
    UPDATE public.cita
    SET estado = 'Desvinculado'
    WHERE paciente_id_paciente = p_id_paciente
      AND nutricionista_id_nutricionista = p_id_nutricionista
      AND estado = 'Vinculado';

    GET DIAGNOSTICS v_filas = ROW_COUNT;
    IF v_filas = 0 THEN
        RAISE EXCEPTION 'Paciente no vinculado a este nutricionista.';
    END IF;

    RETURN 'Paciente desvinculado correctamente.';
END;

$function$;
-- ddl-end --
ALTER FUNCTION public.fn_desvincular_paciente(integer,integer) OWNER TO postgres;
-- ddl-end --

