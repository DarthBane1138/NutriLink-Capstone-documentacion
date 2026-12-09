-- Migración 01: contraseñas de paciente con bcrypt
--
-- Contexto: bcrypt no permite comparar contraseñas dentro de la base, porque dos hashes
-- del mismo texto son distintos. La comparación pasa a hacerse en la API (igual que ya
-- ocurre con el nutricionista en /nutricionista/eliminar) y estas funciones solo escriben.
--
-- Ejecutar completo. Los pasos 1 a 4 se pueden repetir sin problema.

-- 1. La columna debe admitir un hash bcrypt (60 caracteres).
--    La tabla nutricionista ya usa 255; así quedan consistentes.
ALTER TABLE public.paciente ALTER COLUMN contrasena TYPE character varying(255);

-- 2. Cambiar la contraseña del paciente: recibe el hash ya calculado y solo actualiza.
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
ALTER FUNCTION public.fn_modificar_contrasena_paciente(integer,character varying) OWNER TO postgres;

-- 3. Eliminar paciente por id, igual que fn_eliminar_nutricionista.
--    Todas las relaciones hacia paciente son ON DELETE CASCADE (constraint_fk_create.sql),
--    así que basta con borrar la fila: las citas y demás registros se van solos.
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
ALTER FUNCTION public.fn_eliminar_paciente_por_id(integer) OWNER TO postgres;

-- 4. Corrección para el nutricionista: la API llama a fn_modificar_contrasena con 2
--    parámetros (correo y hash nuevo), pero la versión existente exige 3 y compara la
--    contraseña actual en texto plano, por lo que hoy responde error.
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
ALTER FUNCTION public.fn_modificar_contrasena(character varying,character varying) OWNER TO postgres;

-- 5. Solo cuando la API nueva esté desplegada y probada, eliminar las versiones antiguas
--    que comparan contraseñas en texto plano y ya no se usan:
--
-- DROP FUNCTION IF EXISTS public.fn_modificar_contrasena_paciente(integer,character varying,character varying);
-- DROP FUNCTION IF EXISTS public.fn_eliminar_paciente(character varying,character varying);
-- DROP FUNCTION IF EXISTS public.fn_modificar_contrasena(character varying,character varying,character varying);
