-- object: public.sp_insertar_paciente_con_nutricionista | type: PROCEDURE --
-- DROP PROCEDURE IF EXISTS public.sp_insertar_paciente_con_nutricionista(character varying,character,character varying,character varying,date,character,character varying,integer,character varying,character varying,character varying) CASCADE;
CREATE OR REPLACE PROCEDURE public.sp_insertar_paciente_con_nutricionista (p_rut_paciente character varying, p_dv character, p_primer_nombre character varying, p_apellido_paterno character varying, p_fecha_nacimiento date, p_sexo character, p_correo character varying, p_id_nutricionista integer, p_segundo_nombre character varying DEFAULT NULL::character varying, p_apellido_materno character varying DEFAULT NULL::character varying, p_telefono character varying DEFAULT NULL::character varying)
	LANGUAGE plpgsql
	SECURITY INVOKER
	AS 
$function$
DECLARE
    v_id_paciente integer;
BEGIN
    -- Insertar paciente
    INSERT INTO public.paciente (
        id_paciente,
        rut_paciente,
        dv,
        primer_nombre,
        segundo_nombre,
        apellido_paterno,
        apellido_materno,
        correo,
        contrasena,
        fecha_nacimiento,
        telefono,
        sexo
    )
    VALUES (
        nextval('public.paciente_id_paciente_seq'),
        p_rut_paciente,
        p_dv,
        p_primer_nombre,
        p_segundo_nombre,
        p_apellido_paterno,
        p_apellido_materno,
        p_correo,
        p_rut_paciente, -- contraseña igual al RUT
        p_fecha_nacimiento,
        p_telefono,
        p_sexo
    )
    RETURNING id_paciente INTO v_id_paciente;

    -- Insertar cita automática
    INSERT INTO public.cita (
        fecha_hora,
        estado,
        paciente_id_paciente,
        nutricionista_id_nutricionista
    )
    VALUES (
        NOW(),
        'Vinculado',
        v_id_paciente,
        p_id_nutricionista
    );
END;
$function$;
-- ddl-end --
ALTER PROCEDURE public.sp_insertar_paciente_con_nutricionista(character varying,character,character varying,character varying,date,character,character varying,integer,character varying,character varying,character varying) OWNER TO postgres;
-- ddl-end --

