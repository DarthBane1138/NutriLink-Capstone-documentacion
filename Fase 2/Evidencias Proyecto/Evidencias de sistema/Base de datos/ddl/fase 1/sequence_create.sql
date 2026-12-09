-- object: public.alimento_id_alimento_seq | type: SEQUENCE --
-- DROP SEQUENCE IF EXISTS public.alimento_id_alimento_seq CASCADE;
CREATE SEQUENCE public.alimento_id_alimento_seq
	INCREMENT BY 1
	MINVALUE 1
	MAXVALUE 2147483647
	START WITH 1
	CACHE 1
	NO CYCLE
	OWNED BY NONE;

-- ddl-end --
ALTER SEQUENCE public.alimento_id_alimento_seq OWNER TO postgres;
-- ddl-end --

-- object: public.alimento_rechazo_id_alimento_rechazado_seq | type: SEQUENCE --
-- DROP SEQUENCE IF EXISTS public.alimento_rechazo_id_alimento_rechazado_seq CASCADE;
CREATE SEQUENCE public.alimento_rechazo_id_alimento_rechazado_seq
	INCREMENT BY 1
	MINVALUE 1
	MAXVALUE 2147483647
	START WITH 1
	CACHE 1
	NO CYCLE
	OWNED BY NONE;

-- ddl-end --
ALTER SEQUENCE public.alimento_rechazo_id_alimento_rechazado_seq OWNER TO postgres;
-- ddl-end --

-- object: public.calculo_adecuacion_dieta_id_adecuacion_dieta_seq | type: SEQUENCE --
-- DROP SEQUENCE IF EXISTS public.calculo_adecuacion_dieta_id_adecuacion_dieta_seq CASCADE;
CREATE SEQUENCE public.calculo_adecuacion_dieta_id_adecuacion_dieta_seq
	INCREMENT BY 1
	MINVALUE 1
	MAXVALUE 2147483647
	START WITH 1
	CACHE 1
	NO CYCLE
	OWNED BY NONE;

-- ddl-end --
ALTER SEQUENCE public.calculo_adecuacion_dieta_id_adecuacion_dieta_seq OWNER TO postgres;
-- ddl-end --

-- object: public.calculo_antropometria_id_calculos_antropometria_seq | type: SEQUENCE --
-- DROP SEQUENCE IF EXISTS public.calculo_antropometria_id_calculos_antropometria_seq CASCADE;
CREATE SEQUENCE public.calculo_antropometria_id_calculos_antropometria_seq
	INCREMENT BY 1
	MINVALUE 1
	MAXVALUE 2147483647
	START WITH 1
	CACHE 1
	NO CYCLE
	OWNED BY NONE;

-- ddl-end --
ALTER SEQUENCE public.calculo_antropometria_id_calculos_antropometria_seq OWNER TO postgres;
-- ddl-end --

-- object: public.detalle_minuta_id_detalle_minuta_seq | type: SEQUENCE --
-- DROP SEQUENCE IF EXISTS public.detalle_minuta_id_detalle_minuta_seq CASCADE;
CREATE SEQUENCE public.detalle_minuta_id_detalle_minuta_seq
	INCREMENT BY 1
	MINVALUE 1
	MAXVALUE 2147483647
	START WITH 1
	CACHE 1
	NO CYCLE
	OWNED BY NONE;

-- ddl-end --
ALTER SEQUENCE public.detalle_minuta_id_detalle_minuta_seq OWNER TO postgres;
-- ddl-end --

-- object: public.diagnostico_id_diagnostico_seq | type: SEQUENCE --
-- DROP SEQUENCE IF EXISTS public.diagnostico_id_diagnostico_seq CASCADE;
CREATE SEQUENCE public.diagnostico_id_diagnostico_seq
	INCREMENT BY 1
	MINVALUE 1
	MAXVALUE 2147483647
	START WITH 1
	CACHE 1
	NO CYCLE
	OWNED BY NONE;

-- ddl-end --
ALTER SEQUENCE public.diagnostico_id_diagnostico_seq OWNER TO postgres;
-- ddl-end --

-- object: public.diagnostico_antropometria_id_diagnostico_antropometria_seq | type: SEQUENCE --
-- DROP SEQUENCE IF EXISTS public.diagnostico_antropometria_id_diagnostico_antropometria_seq CASCADE;
CREATE SEQUENCE public.diagnostico_antropometria_id_diagnostico_antropometria_seq
	INCREMENT BY 1
	MINVALUE 1
	MAXVALUE 2147483647
	START WITH 1
	CACHE 1
	NO CYCLE
	OWNED BY NONE;

-- ddl-end --
ALTER SEQUENCE public.diagnostico_antropometria_id_diagnostico_antropometria_seq OWNER TO postgres;
-- ddl-end --

-- object: public.dieta_diaria_id_dieta_previa_seq | type: SEQUENCE --
-- DROP SEQUENCE IF EXISTS public.dieta_diaria_id_dieta_previa_seq CASCADE;
CREATE SEQUENCE public.dieta_diaria_id_dieta_previa_seq
	INCREMENT BY 1
	MINVALUE 1
	MAXVALUE 2147483647
	START WITH 1
	CACHE 1
	NO CYCLE
	OWNED BY NONE;

-- ddl-end --
ALTER SEQUENCE public.dieta_diaria_id_dieta_previa_seq OWNER TO postgres;
-- ddl-end --

-- object: public.disponibilidad_id_disponibilidad_seq | type: SEQUENCE --
-- DROP SEQUENCE IF EXISTS public.disponibilidad_id_disponibilidad_seq CASCADE;
CREATE SEQUENCE public.disponibilidad_id_disponibilidad_seq
	INCREMENT BY 1
	MINVALUE 1
	MAXVALUE 2147483647
	START WITH 1
	CACHE 1
	NO CYCLE
	OWNED BY NONE;

-- ddl-end --
ALTER SEQUENCE public.disponibilidad_id_disponibilidad_seq OWNER TO postgres;
-- ddl-end --

-- object: public.especialidad_id_especialidad_seq | type: SEQUENCE --
-- DROP SEQUENCE IF EXISTS public.especialidad_id_especialidad_seq CASCADE;
CREATE SEQUENCE public.especialidad_id_especialidad_seq
	INCREMENT BY 1
	MINVALUE 1
	MAXVALUE 2147483647
	START WITH 1
	CACHE 1
	NO CYCLE
	OWNED BY NONE;

-- ddl-end --
ALTER SEQUENCE public.especialidad_id_especialidad_seq OWNER TO postgres;
-- ddl-end --

-- object: public.especialidad_nutricionista_id_especialidad_nutricionista_seq | type: SEQUENCE --
-- DROP SEQUENCE IF EXISTS public.especialidad_nutricionista_id_especialidad_nutricionista_seq CASCADE;
CREATE SEQUENCE public.especialidad_nutricionista_id_especialidad_nutricionista_seq
	INCREMENT BY 1
	MINVALUE 1
	MAXVALUE 2147483647
	START WITH 1
	CACHE 1
	NO CYCLE
	OWNED BY NONE;

-- ddl-end --
ALTER SEQUENCE public.especialidad_nutricionista_id_especialidad_nutricionista_seq OWNER TO postgres;
-- ddl-end --

-- object: public.factor_patologico_id_factor_patologico_seq | type: SEQUENCE --
-- DROP SEQUENCE IF EXISTS public.factor_patologico_id_factor_patologico_seq CASCADE;
CREATE SEQUENCE public.factor_patologico_id_factor_patologico_seq
	INCREMENT BY 1
	MINVALUE 1
	MAXVALUE 2147483647
	START WITH 1
	CACHE 1
	NO CYCLE
	OWNED BY NONE;

-- ddl-end --
ALTER SEQUENCE public.factor_patologico_id_factor_patologico_seq OWNER TO postgres;
-- ddl-end --

-- object: public.grupo_alimenticio_id_grupo_alimenticio_seq | type: SEQUENCE --
-- DROP SEQUENCE IF EXISTS public.grupo_alimenticio_id_grupo_alimenticio_seq CASCADE;
CREATE SEQUENCE public.grupo_alimenticio_id_grupo_alimenticio_seq
	INCREMENT BY 1
	MINVALUE 1
	MAXVALUE 2147483647
	START WITH 1
	CACHE 1
	NO CYCLE
	OWNED BY NONE;

-- ddl-end --
ALTER SEQUENCE public.grupo_alimenticio_id_grupo_alimenticio_seq OWNER TO postgres;
-- ddl-end --

-- object: public.nivel_actividad_fisica_id_actividad_fisica_seq | type: SEQUENCE --
-- DROP SEQUENCE IF EXISTS public.nivel_actividad_fisica_id_actividad_fisica_seq CASCADE;
CREATE SEQUENCE public.nivel_actividad_fisica_id_actividad_fisica_seq
	INCREMENT BY 1
	MINVALUE 1
	MAXVALUE 2147483647
	START WITH 1
	CACHE 1
	NO CYCLE
	OWNED BY NONE;

-- ddl-end --
ALTER SEQUENCE public.nivel_actividad_fisica_id_actividad_fisica_seq OWNER TO postgres;
-- ddl-end --

-- object: public.nutricionista_id_nutricionista_seq | type: SEQUENCE --
-- DROP SEQUENCE IF EXISTS public.nutricionista_id_nutricionista_seq CASCADE;
CREATE SEQUENCE public.nutricionista_id_nutricionista_seq
	INCREMENT BY 1
	MINVALUE 1
	MAXVALUE 2147483647
	START WITH 1
	CACHE 1
	NO CYCLE
	OWNED BY NONE;

-- ddl-end --
ALTER SEQUENCE public.nutricionista_id_nutricionista_seq OWNER TO postgres;
-- ddl-end --

-- object: public.paciente_id_paciente_seq | type: SEQUENCE --
-- DROP SEQUENCE IF EXISTS public.paciente_id_paciente_seq CASCADE;
CREATE SEQUENCE public.paciente_id_paciente_seq
	INCREMENT BY 1
	MINVALUE 1
	MAXVALUE 2147483647
	START WITH 1
	CACHE 1
	NO CYCLE
	OWNED BY NONE;

-- ddl-end --
ALTER SEQUENCE public.paciente_id_paciente_seq OWNER TO postgres;
-- ddl-end --

-- object: public.calculo_adecuacion_minuta_id_adecuacion_minuta_seq | type: SEQUENCE --
-- DROP SEQUENCE IF EXISTS public.calculo_adecuacion_minuta_id_adecuacion_minuta_seq CASCADE;
CREATE SEQUENCE public.calculo_adecuacion_minuta_id_adecuacion_minuta_seq
	INCREMENT BY 1
	MINVALUE 1
	MAXVALUE 2147483647
	START WITH 1
	CACHE 1
	NO CYCLE
	OWNED BY NONE;

-- ddl-end --
ALTER SEQUENCE public.calculo_adecuacion_minuta_id_adecuacion_minuta_seq OWNER TO postgres;
-- ddl-end --

-- object: public.requerimiento_id_requerimientos_seq | type: SEQUENCE --
-- DROP SEQUENCE IF EXISTS public.requerimiento_id_requerimientos_seq CASCADE;
CREATE SEQUENCE public.requerimiento_id_requerimientos_seq
	INCREMENT BY 1
	MINVALUE 1
	MAXVALUE 2147483647
	START WITH 1
	CACHE 1
	NO CYCLE
	OWNED BY NONE;

-- ddl-end --
ALTER SEQUENCE public.requerimiento_id_requerimientos_seq OWNER TO postgres;
-- ddl-end --

-- object: public.minuta_id_minuta_seq | type: SEQUENCE --
-- DROP SEQUENCE IF EXISTS public.minuta_id_minuta_seq CASCADE;
CREATE SEQUENCE public.minuta_id_minuta_seq
	INCREMENT BY 1
	MINVALUE 1
	MAXVALUE 2147483647
	START WITH 1
	CACHE 1
	NO CYCLE
	OWNED BY NONE;

-- ddl-end --
ALTER SEQUENCE public.minuta_id_minuta_seq OWNER TO postgres;
-- ddl-end --

-- object: public.detalle_dieta_id_detalle_dieta_seq | type: SEQUENCE --
-- DROP SEQUENCE IF EXISTS public.detalle_dieta_id_detalle_dieta_seq CASCADE;
CREATE SEQUENCE public.detalle_dieta_id_detalle_dieta_seq
	INCREMENT BY 1
	MINVALUE 1
	MAXVALUE 2147483647
	START WITH 1
	CACHE 1
	NO CYCLE
	OWNED BY NONE;

-- ddl-end --
ALTER SEQUENCE public.detalle_dieta_id_detalle_dieta_seq OWNER TO postgres;
-- ddl-end --

-- object: public.tiempo_comida_id_tiempo_comida_seq | type: SEQUENCE --
-- DROP SEQUENCE IF EXISTS public.tiempo_comida_id_tiempo_comida_seq CASCADE;
CREATE SEQUENCE public.tiempo_comida_id_tiempo_comida_seq
	INCREMENT BY 1
	MINVALUE 1
	MAXVALUE 2147483647
	START WITH 1
	CACHE 1
	NO CYCLE
	OWNED BY NONE;

-- ddl-end --
ALTER SEQUENCE public.tiempo_comida_id_tiempo_comida_seq OWNER TO postgres;
-- ddl-end --

-- object: public.seq_id_centro | type: SEQUENCE --
-- DROP SEQUENCE IF EXISTS public.seq_id_centro CASCADE;
CREATE SEQUENCE public.seq_id_centro
	INCREMENT BY 1
	MINVALUE 1
	MAXVALUE 9223372036854775807
	START WITH 1
	CACHE 1
	NO CYCLE
	OWNED BY NONE;

-- ddl-end --
ALTER SEQUENCE public.seq_id_centro OWNER TO postgres;
-- ddl-end --

-- object: public.historial_clinico_id_historial_clinico_seq | type: SEQUENCE --
-- DROP SEQUENCE IF EXISTS public.historial_clinico_id_historial_clinico_seq CASCADE;
CREATE SEQUENCE public.historial_clinico_id_historial_clinico_seq
	INCREMENT BY 1
	MINVALUE 1
	MAXVALUE 2147483647
	START WITH 1
	CACHE 1
	NO CYCLE
	OWNED BY NONE;

-- ddl-end --
ALTER SEQUENCE public.historial_clinico_id_historial_clinico_seq OWNER TO postgres;
-- ddl-end --

