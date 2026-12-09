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

-- object: public.subscripcion_id_seq | type: SEQUENCE --
-- DROP SEQUENCE IF EXISTS public.subscripcion_id_seq CASCADE;
CREATE SEQUENCE public.subscripcion_id_seq
	INCREMENT BY 1
	MINVALUE 1
	MAXVALUE 2147483647
	START WITH 1
	CACHE 1
	NO CYCLE
	OWNED BY NONE;

-- ddl-end --
ALTER SEQUENCE public.subscripcion_id_seq OWNER TO postgres;
-- ddl-end --

-- object: public.complicaciones_diabetes_id_complicaciones_seq | type: SEQUENCE --
-- DROP SEQUENCE IF EXISTS public.complicaciones_diabetes_id_complicaciones_seq CASCADE;
CREATE SEQUENCE public.complicaciones_diabetes_id_complicaciones_seq
	INCREMENT BY 1
	MINVALUE 1
	MAXVALUE 2147483647
	START WITH 1
	CACHE 1
	NO CYCLE
	OWNED BY NONE;

-- ddl-end --
ALTER SEQUENCE public.complicaciones_diabetes_id_complicaciones_seq OWNER TO postgres;
-- ddl-end --

-- object: public.esquema_insulinoterapia_id_esquema_insulinoterapia_seq | type: SEQUENCE --
-- DROP SEQUENCE IF EXISTS public.esquema_insulinoterapia_id_esquema_insulinoterapia_seq CASCADE;
CREATE SEQUENCE public.esquema_insulinoterapia_id_esquema_insulinoterapia_seq
	INCREMENT BY 1
	MINVALUE 1
	MAXVALUE 2147483647
	START WITH 1
	CACHE 1
	NO CYCLE
	OWNED BY NONE;

-- ddl-end --
ALTER SEQUENCE public.esquema_insulinoterapia_id_esquema_insulinoterapia_seq OWNER TO postgres;
-- ddl-end --

-- object: public.examen_estado_archivo_id_estado_archivo_seq | type: SEQUENCE --
-- DROP SEQUENCE IF EXISTS public.examen_estado_archivo_id_estado_archivo_seq CASCADE;
CREATE SEQUENCE public.examen_estado_archivo_id_estado_archivo_seq
	INCREMENT BY 1
	MINVALUE 1
	MAXVALUE 2147483647
	START WITH 1
	CACHE 1
	NO CYCLE
	OWNED BY NONE;

-- ddl-end --
ALTER SEQUENCE public.examen_estado_archivo_id_estado_archivo_seq OWNER TO postgres;
-- ddl-end --

-- object: public.examen_estado_ocr_id_estado_ocr_seq | type: SEQUENCE --
-- DROP SEQUENCE IF EXISTS public.examen_estado_ocr_id_estado_ocr_seq CASCADE;
CREATE SEQUENCE public.examen_estado_ocr_id_estado_ocr_seq
	INCREMENT BY 1
	MINVALUE 1
	MAXVALUE 2147483647
	START WITH 1
	CACHE 1
	NO CYCLE
	OWNED BY NONE;

-- ddl-end --
ALTER SEQUENCE public.examen_estado_ocr_id_estado_ocr_seq OWNER TO postgres;
-- ddl-end --

-- object: public.examen_tipo_id_tipo_examen_seq | type: SEQUENCE --
-- DROP SEQUENCE IF EXISTS public.examen_tipo_id_tipo_examen_seq CASCADE;
CREATE SEQUENCE public.examen_tipo_id_tipo_examen_seq
	INCREMENT BY 1
	MINVALUE 1
	MAXVALUE 2147483647
	START WITH 1
	CACHE 1
	NO CYCLE
	OWNED BY NONE;

-- ddl-end --
ALTER SEQUENCE public.examen_tipo_id_tipo_examen_seq OWNER TO postgres;
-- ddl-end --

-- object: public.examen_id_examen_seq | type: SEQUENCE --
-- DROP SEQUENCE IF EXISTS public.examen_id_examen_seq CASCADE;
CREATE SEQUENCE public.examen_id_examen_seq
	INCREMENT BY 1
	MINVALUE 1
	MAXVALUE 2147483647
	START WITH 1
	CACHE 1
	NO CYCLE
	OWNED BY NONE;

-- ddl-end --
ALTER SEQUENCE public.examen_id_examen_seq OWNER TO postgres;
-- ddl-end --

-- object: public.catalogo_mets_id_actividad_met_seq | type: SEQUENCE --
-- DROP SEQUENCE IF EXISTS public.catalogo_mets_id_actividad_met_seq CASCADE;
CREATE SEQUENCE public.catalogo_mets_id_actividad_met_seq
	INCREMENT BY 1
	MINVALUE 1
	MAXVALUE 2147483647
	START WITH 1
	CACHE 1
	NO CYCLE
	OWNED BY NONE;

-- ddl-end --
ALTER SEQUENCE public.catalogo_mets_id_actividad_met_seq OWNER TO postgres;
-- ddl-end --

-- object: public.contraindicaciones_ejercicio_id_contraindicaciones_seq | type: SEQUENCE --
-- DROP SEQUENCE IF EXISTS public.contraindicaciones_ejercicio_id_contraindicaciones_seq CASCADE;
CREATE SEQUENCE public.contraindicaciones_ejercicio_id_contraindicaciones_seq
	INCREMENT BY 1
	MINVALUE 1
	MAXVALUE 2147483647
	START WITH 1
	CACHE 1
	NO CYCLE
	OWNED BY NONE;

-- ddl-end --
ALTER SEQUENCE public.contraindicaciones_ejercicio_id_contraindicaciones_seq OWNER TO postgres;
-- ddl-end --

-- object: public.alimento_encuesta_id_alimento_seq | type: SEQUENCE --
-- DROP SEQUENCE IF EXISTS public.alimento_encuesta_id_alimento_seq CASCADE;
CREATE SEQUENCE public.alimento_encuesta_id_alimento_seq
	INCREMENT BY 1
	MINVALUE 1
	MAXVALUE 2147483647
	START WITH 1
	CACHE 1
	NO CYCLE
	OWNED BY NONE;

-- ddl-end --
ALTER SEQUENCE public.alimento_encuesta_id_alimento_seq OWNER TO postgres;
-- ddl-end --

-- object: public.sesion_encuesta_id_sesion_seq | type: SEQUENCE --
-- DROP SEQUENCE IF EXISTS public.sesion_encuesta_id_sesion_seq CASCADE;
CREATE SEQUENCE public.sesion_encuesta_id_sesion_seq
	INCREMENT BY 1
	MINVALUE 1
	MAXVALUE 2147483647
	START WITH 1
	CACHE 1
	NO CYCLE
	OWNED BY NONE;

-- ddl-end --
ALTER SEQUENCE public.sesion_encuesta_id_sesion_seq OWNER TO postgres;
-- ddl-end --

-- object: public.respuesta_encuesta_id_respuesta_seq | type: SEQUENCE --
-- DROP SEQUENCE IF EXISTS public.respuesta_encuesta_id_respuesta_seq CASCADE;
CREATE SEQUENCE public.respuesta_encuesta_id_respuesta_seq
	INCREMENT BY 1
	MINVALUE 1
	MAXVALUE 2147483647
	START WITH 1
	CACHE 1
	NO CYCLE
	OWNED BY NONE;

-- ddl-end --
ALTER SEQUENCE public.respuesta_encuesta_id_respuesta_seq OWNER TO postgres;
-- ddl-end --

-- object: public.examen_aviso_calidad_id_aviso_calidad_seq | type: SEQUENCE --
-- DROP SEQUENCE IF EXISTS public.examen_aviso_calidad_id_aviso_calidad_seq CASCADE;
CREATE SEQUENCE public.examen_aviso_calidad_id_aviso_calidad_seq
	INCREMENT BY 1
	MINVALUE 1
	MAXVALUE 2147483647
	START WITH 1
	CACHE 1
	NO CYCLE
	OWNED BY NONE;

-- ddl-end --
ALTER SEQUENCE public.examen_aviso_calidad_id_aviso_calidad_seq OWNER TO postgres;
-- ddl-end --

-- object: public.examen_version_markdown_id_version_markdown_seq | type: SEQUENCE --
-- DROP SEQUENCE IF EXISTS public.examen_version_markdown_id_version_markdown_seq CASCADE;
CREATE SEQUENCE public.examen_version_markdown_id_version_markdown_seq
	INCREMENT BY 1
	MINVALUE 1
	MAXVALUE 2147483647
	START WITH 1
	CACHE 1
	NO CYCLE
	OWNED BY NONE;

-- ddl-end --
ALTER SEQUENCE public.examen_version_markdown_id_version_markdown_seq OWNER TO postgres;
-- ddl-end --

-- object: public.catalogo_kcal_edad_id_kcal_edad_seq | type: SEQUENCE --
-- DROP SEQUENCE IF EXISTS public.catalogo_kcal_edad_id_kcal_edad_seq CASCADE;
CREATE SEQUENCE public.catalogo_kcal_edad_id_kcal_edad_seq
	INCREMENT BY 1
	MINVALUE 1
	MAXVALUE 2147483647
	START WITH 1
	CACHE 1
	NO CYCLE
	OWNED BY NONE;

-- ddl-end --
ALTER SEQUENCE public.catalogo_kcal_edad_id_kcal_edad_seq OWNER TO postgres;
-- ddl-end --

-- object: public.catalogo_macro_pediatria_id_macro_seq | type: SEQUENCE --
-- DROP SEQUENCE IF EXISTS public.catalogo_macro_pediatria_id_macro_seq CASCADE;
CREATE SEQUENCE public.catalogo_macro_pediatria_id_macro_seq
	INCREMENT BY 1
	MINVALUE 1
	MAXVALUE 2147483647
	START WITH 1
	CACHE 1
	NO CYCLE
	OWNED BY NONE;

-- ddl-end --
ALTER SEQUENCE public.catalogo_macro_pediatria_id_macro_seq OWNER TO postgres;
-- ddl-end --

-- object: public.catalogo_suplemento_etario_id_suplemento_seq | type: SEQUENCE --
-- DROP SEQUENCE IF EXISTS public.catalogo_suplemento_etario_id_suplemento_seq CASCADE;
CREATE SEQUENCE public.catalogo_suplemento_etario_id_suplemento_seq
	INCREMENT BY 1
	MINVALUE 1
	MAXVALUE 2147483647
	START WITH 1
	CACHE 1
	NO CYCLE
	OWNED BY NONE;

-- ddl-end --
ALTER SEQUENCE public.catalogo_suplemento_etario_id_suplemento_seq OWNER TO postgres;
-- ddl-end --

-- object: public.catalogo_proteina_segura_id_proteina_seq | type: SEQUENCE --
-- DROP SEQUENCE IF EXISTS public.catalogo_proteina_segura_id_proteina_seq CASCADE;
CREATE SEQUENCE public.catalogo_proteina_segura_id_proteina_seq
	INCREMENT BY 1
	MINVALUE 1
	MAXVALUE 2147483647
	START WITH 1
	CACHE 1
	NO CYCLE
	OWNED BY NONE;

-- ddl-end --
ALTER SEQUENCE public.catalogo_proteina_segura_id_proteina_seq OWNER TO postgres;
-- ddl-end --

-- object: public.catalogo_reconstitucion_formula_id_reconstitucion_seq | type: SEQUENCE --
-- DROP SEQUENCE IF EXISTS public.catalogo_reconstitucion_formula_id_reconstitucion_seq CASCADE;
CREATE SEQUENCE public.catalogo_reconstitucion_formula_id_reconstitucion_seq
	INCREMENT BY 1
	MINVALUE 1
	MAXVALUE 2147483647
	START WITH 1
	CACHE 1
	NO CYCLE
	OWNED BY NONE;

-- ddl-end --
ALTER SEQUENCE public.catalogo_reconstitucion_formula_id_reconstitucion_seq OWNER TO postgres;
-- ddl-end --

-- object: public.catalogo_pnac_id_pnac_seq | type: SEQUENCE --
-- DROP SEQUENCE IF EXISTS public.catalogo_pnac_id_pnac_seq CASCADE;
CREATE SEQUENCE public.catalogo_pnac_id_pnac_seq
	INCREMENT BY 1
	MINVALUE 1
	MAXVALUE 2147483647
	START WITH 1
	CACHE 1
	NO CYCLE
	OWNED BY NONE;

-- ddl-end --
ALTER SEQUENCE public.catalogo_pnac_id_pnac_seq OWNER TO postgres;
-- ddl-end --

-- object: public.catalogo_vacuna_id_vacuna_seq | type: SEQUENCE --
-- DROP SEQUENCE IF EXISTS public.catalogo_vacuna_id_vacuna_seq CASCADE;
CREATE SEQUENCE public.catalogo_vacuna_id_vacuna_seq
	INCREMENT BY 1
	MINVALUE 1
	MAXVALUE 2147483647
	START WITH 1
	CACHE 1
	NO CYCLE
	OWNED BY NONE;

-- ddl-end --
ALTER SEQUENCE public.catalogo_vacuna_id_vacuna_seq OWNER TO postgres;
-- ddl-end --

-- object: public.catalogo_control_infantil_id_control_seq | type: SEQUENCE --
-- DROP SEQUENCE IF EXISTS public.catalogo_control_infantil_id_control_seq CASCADE;
CREATE SEQUENCE public.catalogo_control_infantil_id_control_seq
	INCREMENT BY 1
	MINVALUE 1
	MAXVALUE 2147483647
	START WITH 1
	CACHE 1
	NO CYCLE
	OWNED BY NONE;

-- ddl-end --
ALTER SEQUENCE public.catalogo_control_infantil_id_control_seq OWNER TO postgres;
-- ddl-end --

-- object: public.mensaje_id_seq | type: SEQUENCE --
-- DROP SEQUENCE IF EXISTS public.mensaje_id_seq CASCADE;
CREATE SEQUENCE public.mensaje_id_seq
	INCREMENT BY 1
	MINVALUE 1
	MAXVALUE 2147483647
	START WITH 1
	CACHE 1
	NO CYCLE
	OWNED BY NONE;

-- ddl-end --
ALTER SEQUENCE public.mensaje_id_seq OWNER TO postgres;
-- ddl-end --

-- object: public.examen_estado_resumen_id_estado_resumen_seq | type: SEQUENCE --
-- DROP SEQUENCE IF EXISTS public.examen_estado_resumen_id_estado_resumen_seq CASCADE;
CREATE SEQUENCE public.examen_estado_resumen_id_estado_resumen_seq
	INCREMENT BY 1
	MINVALUE 1
	MAXVALUE 2147483647
	START WITH 1
	CACHE 1
	NO CYCLE
	OWNED BY NONE;

-- ddl-end --
ALTER SEQUENCE public.examen_estado_resumen_id_estado_resumen_seq OWNER TO postgres;
-- ddl-end --

-- object: public.examen_resumen_id_resumen_seq | type: SEQUENCE --
-- DROP SEQUENCE IF EXISTS public.examen_resumen_id_resumen_seq CASCADE;
CREATE SEQUENCE public.examen_resumen_id_resumen_seq
	INCREMENT BY 1
	MINVALUE 1
	MAXVALUE 2147483647
	START WITH 1
	CACHE 1
	NO CYCLE
	OWNED BY NONE;

-- ddl-end --
ALTER SEQUENCE public.examen_resumen_id_resumen_seq OWNER TO postgres;
-- ddl-end --

-- object: public.paciente_resumen_id_paciente_resumen_seq | type: SEQUENCE --
-- DROP SEQUENCE IF EXISTS public.paciente_resumen_id_paciente_resumen_seq CASCADE;
CREATE SEQUENCE public.paciente_resumen_id_paciente_resumen_seq
	INCREMENT BY 1
	MINVALUE 1
	MAXVALUE 2147483647
	START WITH 1
	CACHE 1
	NO CYCLE
	OWNED BY NONE;

-- ddl-end --
ALTER SEQUENCE public.paciente_resumen_id_paciente_resumen_seq OWNER TO postgres;
-- ddl-end --

-- object: public.encuesta_global_subjetiva_id_encuesta_seq | type: SEQUENCE --
-- DROP SEQUENCE IF EXISTS public.encuesta_global_subjetiva_id_encuesta_seq CASCADE;
CREATE SEQUENCE public.encuesta_global_subjetiva_id_encuesta_seq
	INCREMENT BY 1
	MINVALUE 1
	MAXVALUE 2147483647
	START WITH 1
	CACHE 1
	NO CYCLE
	OWNED BY NONE;

-- ddl-end --
ALTER SEQUENCE public.encuesta_global_subjetiva_id_encuesta_seq OWNER TO postgres;
-- ddl-end --

-- object: public.nutricionista_documento_id_documento_seq | type: SEQUENCE --
-- DROP SEQUENCE IF EXISTS public.nutricionista_documento_id_documento_seq CASCADE;
CREATE SEQUENCE public.nutricionista_documento_id_documento_seq
	INCREMENT BY 1
	MINVALUE 1
	MAXVALUE 2147483647
	START WITH 1
	CACHE 1
	NO CYCLE
	OWNED BY NONE;

-- ddl-end --
ALTER SEQUENCE public.nutricionista_documento_id_documento_seq OWNER TO postgres;
-- ddl-end --

-- object: public.administrador_id_administrador_seq | type: SEQUENCE --
-- DROP SEQUENCE IF EXISTS public.administrador_id_administrador_seq CASCADE;
CREATE SEQUENCE public.administrador_id_administrador_seq
	INCREMENT BY 1
	MINVALUE 1
	MAXVALUE 2147483647
	START WITH 1
	CACHE 1
	NO CYCLE
	OWNED BY NONE;

-- ddl-end --
ALTER SEQUENCE public.administrador_id_administrador_seq OWNER TO postgres;
-- ddl-end --

