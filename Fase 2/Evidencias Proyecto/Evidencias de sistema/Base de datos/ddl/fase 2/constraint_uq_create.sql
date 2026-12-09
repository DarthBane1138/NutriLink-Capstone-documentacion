-- object: nutricionista_correo_key | type: CONSTRAINT --
-- ALTER TABLE public.nutricionista DROP CONSTRAINT IF EXISTS nutricionista_correo_key CASCADE;
ALTER TABLE public.nutricionista ADD CONSTRAINT nutricionista_correo_key UNIQUE (correo);
-- ddl-end --

-- object: paciente_correo_key | type: CONSTRAINT --
-- ALTER TABLE public.paciente DROP CONSTRAINT IF EXISTS paciente_correo_key CASCADE;
ALTER TABLE public.paciente ADD CONSTRAINT paciente_correo_key UNIQUE (correo);
-- ddl-end --

-- object: uq_detalle_dieta_unico | type: CONSTRAINT --
-- ALTER TABLE public.detalle_dieta DROP CONSTRAINT IF EXISTS uq_detalle_dieta_unico CASCADE;
ALTER TABLE public.detalle_dieta ADD CONSTRAINT uq_detalle_dieta_unico UNIQUE (dieta_diaria_id_dieta_previa,id_tiempo_comida,alimento_id_alimento);
-- ddl-end --

-- object: uq_minuta_paciente_fecha | type: CONSTRAINT --
-- ALTER TABLE public.minuta DROP CONSTRAINT IF EXISTS uq_minuta_paciente_fecha CASCADE;
ALTER TABLE public.minuta ADD CONSTRAINT uq_minuta_paciente_fecha UNIQUE (paciente_id_paciente,fecha);
-- ddl-end --

-- object: uq_detalle_minuta_unico | type: CONSTRAINT --
-- ALTER TABLE public.detalle_minuta DROP CONSTRAINT IF EXISTS uq_detalle_minuta_unico CASCADE;
ALTER TABLE public.detalle_minuta ADD CONSTRAINT uq_detalle_minuta_unico UNIQUE (id_minuta,paciente_id_paciente,id_tiempo_comida,id_grupo_alimenticio);
-- ddl-end --

-- object: uq_alimento_rechazo_paciente_alimento | type: CONSTRAINT --
-- ALTER TABLE public.alimento_rechazo DROP CONSTRAINT IF EXISTS uq_alimento_rechazo_paciente_alimento CASCADE;
ALTER TABLE public.alimento_rechazo ADD CONSTRAINT uq_alimento_rechazo_paciente_alimento UNIQUE (paciente_id_paciente,id_alimento);
-- ddl-end --

-- object: uq_requerimiento_paciente_fecha | type: CONSTRAINT --
-- ALTER TABLE public.requerimiento DROP CONSTRAINT IF EXISTS uq_requerimiento_paciente_fecha CASCADE;
ALTER TABLE public.requerimiento ADD CONSTRAINT uq_requerimiento_paciente_fecha UNIQUE (id_paciente,fecha);
-- ddl-end --

-- object: uq_dieta_diaria_paciente_fecha | type: CONSTRAINT --
-- ALTER TABLE public.dieta_diaria DROP CONSTRAINT IF EXISTS uq_dieta_diaria_paciente_fecha CASCADE;
ALTER TABLE public.dieta_diaria ADD CONSTRAINT uq_dieta_diaria_paciente_fecha UNIQUE (paciente_id_paciente,fecha);
-- ddl-end --

-- object: uq_historial_paciente_fecha | type: CONSTRAINT --
-- ALTER TABLE public.historial_clinico DROP CONSTRAINT IF EXISTS uq_historial_paciente_fecha CASCADE;
ALTER TABLE public.historial_clinico ADD CONSTRAINT uq_historial_paciente_fecha UNIQUE (id_paciente,fecha);
-- ddl-end --

-- object: subscripcion_merchant_order_id_key | type: CONSTRAINT --
-- ALTER TABLE public.subscripcion DROP CONSTRAINT IF EXISTS subscripcion_merchant_order_id_key CASCADE;
ALTER TABLE public.subscripcion ADD CONSTRAINT subscripcion_merchant_order_id_key UNIQUE (merchant_order_id);
-- ddl-end --

-- object: subscripcion_session_token_key | type: CONSTRAINT --
-- ALTER TABLE public.subscripcion DROP CONSTRAINT IF EXISTS subscripcion_session_token_key CASCADE;
ALTER TABLE public.subscripcion ADD CONSTRAINT subscripcion_session_token_key UNIQUE (session_token);
-- ddl-end --

-- object: uq_complicaciones_diabetes_paciente | type: CONSTRAINT --
-- ALTER TABLE public.complicaciones_diabetes DROP CONSTRAINT IF EXISTS uq_complicaciones_diabetes_paciente CASCADE;
ALTER TABLE public.complicaciones_diabetes ADD CONSTRAINT uq_complicaciones_diabetes_paciente UNIQUE (paciente_id_paciente);
-- ddl-end --

-- object: uq_esquema_insulinoterapia_dosis | type: CONSTRAINT --
-- ALTER TABLE public.esquema_insulinoterapia DROP CONSTRAINT IF EXISTS uq_esquema_insulinoterapia_dosis CASCADE;
ALTER TABLE public.esquema_insulinoterapia ADD CONSTRAINT uq_esquema_insulinoterapia_dosis UNIQUE (paciente_id_paciente,fecha,horario_admin);
-- ddl-end --

-- object: uq_examen_estado_archivo_codigo | type: CONSTRAINT --
-- ALTER TABLE public.examen_estado_archivo DROP CONSTRAINT IF EXISTS uq_examen_estado_archivo_codigo CASCADE;
ALTER TABLE public.examen_estado_archivo ADD CONSTRAINT uq_examen_estado_archivo_codigo UNIQUE (codigo);
-- ddl-end --

-- object: uq_examen_estado_ocr_codigo | type: CONSTRAINT --
-- ALTER TABLE public.examen_estado_ocr DROP CONSTRAINT IF EXISTS uq_examen_estado_ocr_codigo CASCADE;
ALTER TABLE public.examen_estado_ocr ADD CONSTRAINT uq_examen_estado_ocr_codigo UNIQUE (codigo);
-- ddl-end --

-- object: uq_examen_tipo_codigo | type: CONSTRAINT --
-- ALTER TABLE public.examen_tipo DROP CONSTRAINT IF EXISTS uq_examen_tipo_codigo CASCADE;
ALTER TABLE public.examen_tipo ADD CONSTRAINT uq_examen_tipo_codigo UNIQUE (codigo);
-- ddl-end --

-- object: uq_catalogo_mets_nombre | type: CONSTRAINT --
-- ALTER TABLE public.catalogo_mets DROP CONSTRAINT IF EXISTS uq_catalogo_mets_nombre CASCADE;
ALTER TABLE public.catalogo_mets ADD CONSTRAINT uq_catalogo_mets_nombre UNIQUE (nombre_actividad);
-- ddl-end --

-- object: uq_contraindicaciones_ejercicio_paciente | type: CONSTRAINT --
-- ALTER TABLE public.contraindicaciones_ejercicio DROP CONSTRAINT IF EXISTS uq_contraindicaciones_ejercicio_paciente CASCADE;
ALTER TABLE public.contraindicaciones_ejercicio ADD CONSTRAINT uq_contraindicaciones_ejercicio_paciente UNIQUE (paciente_id_paciente);
-- ddl-end --

-- object: alimento_encuesta_codigo_key | type: CONSTRAINT --
-- ALTER TABLE public.alimento_encuesta DROP CONSTRAINT IF EXISTS alimento_encuesta_codigo_key CASCADE;
ALTER TABLE public.alimento_encuesta ADD CONSTRAINT alimento_encuesta_codigo_key UNIQUE (codigo);
-- ddl-end --

-- object: respuesta_encuesta_id_sesion_id_alimento_key | type: CONSTRAINT --
-- ALTER TABLE public.respuesta_encuesta DROP CONSTRAINT IF EXISTS respuesta_encuesta_id_sesion_id_alimento_key CASCADE;
ALTER TABLE public.respuesta_encuesta ADD CONSTRAINT respuesta_encuesta_id_sesion_id_alimento_key UNIQUE (id_sesion,id_alimento);
-- ddl-end --

-- object: uq_examen_aviso_calidad_codigo | type: CONSTRAINT --
-- ALTER TABLE public.examen_aviso_calidad DROP CONSTRAINT IF EXISTS uq_examen_aviso_calidad_codigo CASCADE;
ALTER TABLE public.examen_aviso_calidad ADD CONSTRAINT uq_examen_aviso_calidad_codigo UNIQUE (codigo);
-- ddl-end --

-- object: uq_catalogo_kcal_edad_tramo | type: CONSTRAINT --
-- ALTER TABLE public.catalogo_kcal_edad DROP CONSTRAINT IF EXISTS uq_catalogo_kcal_edad_tramo CASCADE;
ALTER TABLE public.catalogo_kcal_edad ADD CONSTRAINT uq_catalogo_kcal_edad_tramo UNIQUE (sexo,edad_desde_meses,edad_hasta_meses,actividad);
-- ddl-end --

-- object: uq_catalogo_macro_pediatria_codigo | type: CONSTRAINT --
-- ALTER TABLE public.catalogo_macro_pediatria DROP CONSTRAINT IF EXISTS uq_catalogo_macro_pediatria_codigo CASCADE;
ALTER TABLE public.catalogo_macro_pediatria ADD CONSTRAINT uq_catalogo_macro_pediatria_codigo UNIQUE (codigo);
-- ddl-end --

-- object: uq_catalogo_suplemento_etario_codigo | type: CONSTRAINT --
-- ALTER TABLE public.catalogo_suplemento_etario DROP CONSTRAINT IF EXISTS uq_catalogo_suplemento_etario_codigo CASCADE;
ALTER TABLE public.catalogo_suplemento_etario ADD CONSTRAINT uq_catalogo_suplemento_etario_codigo UNIQUE (codigo);
-- ddl-end --

-- object: uq_catalogo_proteina_segura_tramo | type: CONSTRAINT --
-- ALTER TABLE public.catalogo_proteina_segura DROP CONSTRAINT IF EXISTS uq_catalogo_proteina_segura_tramo CASCADE;
ALTER TABLE public.catalogo_proteina_segura ADD CONSTRAINT uq_catalogo_proteina_segura_tramo UNIQUE (edad_desde_meses,edad_hasta_meses,sexo);
-- ddl-end --

-- object: uq_catalogo_reconstitucion_producto | type: CONSTRAINT --
-- ALTER TABLE public.catalogo_reconstitucion_formula DROP CONSTRAINT IF EXISTS uq_catalogo_reconstitucion_producto CASCADE;
ALTER TABLE public.catalogo_reconstitucion_formula ADD CONSTRAINT uq_catalogo_reconstitucion_producto UNIQUE (producto);
-- ddl-end --

-- object: uq_catalogo_pnac_subprograma_producto | type: CONSTRAINT --
-- ALTER TABLE public.catalogo_pnac DROP CONSTRAINT IF EXISTS uq_catalogo_pnac_subprograma_producto CASCADE;
ALTER TABLE public.catalogo_pnac ADD CONSTRAINT uq_catalogo_pnac_subprograma_producto UNIQUE (subprograma,producto);
-- ddl-end --

-- object: uq_examen_estado_resumen_codigo | type: CONSTRAINT --
-- ALTER TABLE public.examen_estado_resumen DROP CONSTRAINT IF EXISTS uq_examen_estado_resumen_codigo CASCADE;
ALTER TABLE public.examen_estado_resumen ADD CONSTRAINT uq_examen_estado_resumen_codigo UNIQUE (codigo);
-- ddl-end --

-- object: administrador_correo_key | type: CONSTRAINT --
-- ALTER TABLE public.administrador DROP CONSTRAINT IF EXISTS administrador_correo_key CASCADE;
ALTER TABLE public.administrador ADD CONSTRAINT administrador_correo_key UNIQUE (correo);
-- ddl-end --

