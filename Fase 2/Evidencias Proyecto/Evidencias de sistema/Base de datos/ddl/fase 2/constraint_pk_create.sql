-- object: alimento_pkey | type: CONSTRAINT --
-- ALTER TABLE public.alimento DROP CONSTRAINT IF EXISTS alimento_pkey CASCADE;
ALTER TABLE public.alimento ADD CONSTRAINT alimento_pkey PRIMARY KEY (id_alimento);
-- ddl-end --

-- object: alimento_rechazo_pkey | type: CONSTRAINT --
-- ALTER TABLE public.alimento_rechazo DROP CONSTRAINT IF EXISTS alimento_rechazo_pkey CASCADE;
ALTER TABLE public.alimento_rechazo ADD CONSTRAINT alimento_rechazo_pkey PRIMARY KEY (id_alimento_rechazado);
-- ddl-end --

-- object: antropometria_pk | type: CONSTRAINT --
-- ALTER TABLE public.antropometria DROP CONSTRAINT IF EXISTS antropometria_pk CASCADE;
ALTER TABLE public.antropometria ADD CONSTRAINT antropometria_pk PRIMARY KEY (paciente_id_paciente,fecha);
-- ddl-end --

-- object: calculo_adecuacion_dieta_pkey | type: CONSTRAINT --
-- ALTER TABLE public.calculo_adecuacion_dieta DROP CONSTRAINT IF EXISTS calculo_adecuacion_dieta_pkey CASCADE;
ALTER TABLE public.calculo_adecuacion_dieta ADD CONSTRAINT calculo_adecuacion_dieta_pkey PRIMARY KEY (id_adecuacion_dieta);
-- ddl-end --

-- object: calculo_antropometria_pk | type: CONSTRAINT --
-- ALTER TABLE public.calculo_antropometria DROP CONSTRAINT IF EXISTS calculo_antropometria_pk CASCADE;
ALTER TABLE public.calculo_antropometria ADD CONSTRAINT calculo_antropometria_pk PRIMARY KEY (id_calculos_antropometria,antropometria_fecha);
-- ddl-end --

-- object: cita_pk | type: CONSTRAINT --
-- ALTER TABLE public.cita DROP CONSTRAINT IF EXISTS cita_pk CASCADE;
ALTER TABLE public.cita ADD CONSTRAINT cita_pk PRIMARY KEY (paciente_id_paciente,nutricionista_id_nutricionista,fecha_hora);
-- ddl-end --

-- object: detalle_minuta_pkey | type: CONSTRAINT --
-- ALTER TABLE public.detalle_minuta DROP CONSTRAINT IF EXISTS detalle_minuta_pkey CASCADE;
ALTER TABLE public.detalle_minuta ADD CONSTRAINT detalle_minuta_pkey PRIMARY KEY (id_detalle_minuta);
-- ddl-end --

-- object: diagnostico_pkey | type: CONSTRAINT --
-- ALTER TABLE public.diagnostico DROP CONSTRAINT IF EXISTS diagnostico_pkey CASCADE;
ALTER TABLE public.diagnostico ADD CONSTRAINT diagnostico_pkey PRIMARY KEY (id_diagnostico);
-- ddl-end --

-- object: diagnostico_antropometria_pkey | type: CONSTRAINT --
-- ALTER TABLE public.diagnostico_antropometria DROP CONSTRAINT IF EXISTS diagnostico_antropometria_pkey CASCADE;
ALTER TABLE public.diagnostico_antropometria ADD CONSTRAINT diagnostico_antropometria_pkey PRIMARY KEY (id_diagnostico_antropometria);
-- ddl-end --

-- object: dieta_diaria_pkey | type: CONSTRAINT --
-- ALTER TABLE public.dieta_diaria DROP CONSTRAINT IF EXISTS dieta_diaria_pkey CASCADE;
ALTER TABLE public.dieta_diaria ADD CONSTRAINT dieta_diaria_pkey PRIMARY KEY (id_dieta_previa);
-- ddl-end --

-- object: disponibilidad_pk | type: CONSTRAINT --
-- ALTER TABLE public.disponibilidad DROP CONSTRAINT IF EXISTS disponibilidad_pk CASCADE;
ALTER TABLE public.disponibilidad ADD CONSTRAINT disponibilidad_pk PRIMARY KEY (id_disponibilidad,nutricionista_id_nutricionista);
-- ddl-end --

-- object: especialidad_pkey | type: CONSTRAINT --
-- ALTER TABLE public.especialidad DROP CONSTRAINT IF EXISTS especialidad_pkey CASCADE;
ALTER TABLE public.especialidad ADD CONSTRAINT especialidad_pkey PRIMARY KEY (id_especialidad);
-- ddl-end --

-- object: especialidad_nutricionista_pkey | type: CONSTRAINT --
-- ALTER TABLE public.especialidad_nutricionista DROP CONSTRAINT IF EXISTS especialidad_nutricionista_pkey CASCADE;
ALTER TABLE public.especialidad_nutricionista ADD CONSTRAINT especialidad_nutricionista_pkey PRIMARY KEY (id_especialidad_nutricionista);
-- ddl-end --

-- object: factor_patologico_pkey | type: CONSTRAINT --
-- ALTER TABLE public.factor_patologico DROP CONSTRAINT IF EXISTS factor_patologico_pkey CASCADE;
ALTER TABLE public.factor_patologico ADD CONSTRAINT factor_patologico_pkey PRIMARY KEY (id_factor_patologico);
-- ddl-end --

-- object: grupo_alimenticio_pkey | type: CONSTRAINT --
-- ALTER TABLE public.grupo_alimenticio DROP CONSTRAINT IF EXISTS grupo_alimenticio_pkey CASCADE;
ALTER TABLE public.grupo_alimenticio ADD CONSTRAINT grupo_alimenticio_pkey PRIMARY KEY (id_grupo_alimenticio);
-- ddl-end --

-- object: nivel_actividad_fisica_pkey | type: CONSTRAINT --
-- ALTER TABLE public.nivel_actividad_fisica DROP CONSTRAINT IF EXISTS nivel_actividad_fisica_pkey CASCADE;
ALTER TABLE public.nivel_actividad_fisica ADD CONSTRAINT nivel_actividad_fisica_pkey PRIMARY KEY (id_actividad_fisica);
-- ddl-end --

-- object: nutricionista_pkey | type: CONSTRAINT --
-- ALTER TABLE public.nutricionista DROP CONSTRAINT IF EXISTS nutricionista_pkey CASCADE;
ALTER TABLE public.nutricionista ADD CONSTRAINT nutricionista_pkey PRIMARY KEY (id_nutricionista);
-- ddl-end --

-- object: paciente_pkey | type: CONSTRAINT --
-- ALTER TABLE public.paciente DROP CONSTRAINT IF EXISTS paciente_pkey CASCADE;
ALTER TABLE public.paciente ADD CONSTRAINT paciente_pkey PRIMARY KEY (id_paciente);
-- ddl-end --

-- object: calculo_adecuacion_minuta_pkey | type: CONSTRAINT --
-- ALTER TABLE public.calculo_adecuacion_minuta DROP CONSTRAINT IF EXISTS calculo_adecuacion_minuta_pkey CASCADE;
ALTER TABLE public.calculo_adecuacion_minuta ADD CONSTRAINT calculo_adecuacion_minuta_pkey PRIMARY KEY (id_adecuacion_minuta);
-- ddl-end --

-- object: requerimiento_pkey | type: CONSTRAINT --
-- ALTER TABLE public.requerimiento DROP CONSTRAINT IF EXISTS requerimiento_pkey CASCADE;
ALTER TABLE public.requerimiento ADD CONSTRAINT requerimiento_pkey PRIMARY KEY (id_requerimientos);
-- ddl-end --

-- object: minuta_pk | type: CONSTRAINT --
-- ALTER TABLE public.minuta DROP CONSTRAINT IF EXISTS minuta_pk CASCADE;
ALTER TABLE public.minuta ADD CONSTRAINT minuta_pk PRIMARY KEY (id_minuta,paciente_id_paciente);
-- ddl-end --

-- object: detalle_dieta_pkey | type: CONSTRAINT --
-- ALTER TABLE public.detalle_dieta DROP CONSTRAINT IF EXISTS detalle_dieta_pkey CASCADE;
ALTER TABLE public.detalle_dieta ADD CONSTRAINT detalle_dieta_pkey PRIMARY KEY (id_detalle_dieta);
-- ddl-end --

-- object: tiempo_comida_pkey | type: CONSTRAINT --
-- ALTER TABLE public.tiempo_comida DROP CONSTRAINT IF EXISTS tiempo_comida_pkey CASCADE;
ALTER TABLE public.tiempo_comida ADD CONSTRAINT tiempo_comida_pkey PRIMARY KEY (id_tiempo_comida);
-- ddl-end --

-- object: centro_atencion_pkey | type: CONSTRAINT --
-- ALTER TABLE public.centro_atencion DROP CONSTRAINT IF EXISTS centro_atencion_pkey CASCADE;
ALTER TABLE public.centro_atencion ADD CONSTRAINT centro_atencion_pkey PRIMARY KEY (id_centro);
-- ddl-end --

-- object: historial_clinico_pkey | type: CONSTRAINT --
-- ALTER TABLE public.historial_clinico DROP CONSTRAINT IF EXISTS historial_clinico_pkey CASCADE;
ALTER TABLE public.historial_clinico ADD CONSTRAINT historial_clinico_pkey PRIMARY KEY (id_historial_clinico);
-- ddl-end --

-- object: subscripcion_pkey | type: CONSTRAINT --
-- ALTER TABLE public.subscripcion DROP CONSTRAINT IF EXISTS subscripcion_pkey CASCADE;
ALTER TABLE public.subscripcion ADD CONSTRAINT subscripcion_pkey PRIMARY KEY (id);
-- ddl-end --

-- object: diagnosticos_medicos_pk | type: CONSTRAINT --
-- ALTER TABLE public.diagnosticos_medicos DROP CONSTRAINT IF EXISTS diagnosticos_medicos_pk CASCADE;
ALTER TABLE public.diagnosticos_medicos ADD CONSTRAINT diagnosticos_medicos_pk PRIMARY KEY (paciente_id_paciente,fecha);
-- ddl-end --

-- object: esquema_insulinoterapia_pkey | type: CONSTRAINT --
-- ALTER TABLE public.esquema_insulinoterapia DROP CONSTRAINT IF EXISTS esquema_insulinoterapia_pkey CASCADE;
ALTER TABLE public.esquema_insulinoterapia ADD CONSTRAINT esquema_insulinoterapia_pkey PRIMARY KEY (id_esquema_insulinoterapia);
-- ddl-end --

-- object: complicaciones_diabetes_pkey | type: CONSTRAINT --
-- ALTER TABLE public.complicaciones_diabetes DROP CONSTRAINT IF EXISTS complicaciones_diabetes_pkey CASCADE;
ALTER TABLE public.complicaciones_diabetes ADD CONSTRAINT complicaciones_diabetes_pkey PRIMARY KEY (id_complicaciones);
-- ddl-end --

-- object: calculos_diabetes_pk | type: CONSTRAINT --
-- ALTER TABLE public.calculos_diabetes DROP CONSTRAINT IF EXISTS calculos_diabetes_pk CASCADE;
ALTER TABLE public.calculos_diabetes ADD CONSTRAINT calculos_diabetes_pk PRIMARY KEY (paciente_id_paciente,fecha);
-- ddl-end --

-- object: registro_glicemia_pk | type: CONSTRAINT --
-- ALTER TABLE public.registro_glicemia DROP CONSTRAINT IF EXISTS registro_glicemia_pk CASCADE;
ALTER TABLE public.registro_glicemia ADD CONSTRAINT registro_glicemia_pk PRIMARY KEY (paciente_id_paciente,fecha);
-- ddl-end --

-- object: examen_estado_archivo_pkey | type: CONSTRAINT --
-- ALTER TABLE public.examen_estado_archivo DROP CONSTRAINT IF EXISTS examen_estado_archivo_pkey CASCADE;
ALTER TABLE public.examen_estado_archivo ADD CONSTRAINT examen_estado_archivo_pkey PRIMARY KEY (id_estado_archivo);
-- ddl-end --

-- object: examen_estado_ocr_pkey | type: CONSTRAINT --
-- ALTER TABLE public.examen_estado_ocr DROP CONSTRAINT IF EXISTS examen_estado_ocr_pkey CASCADE;
ALTER TABLE public.examen_estado_ocr ADD CONSTRAINT examen_estado_ocr_pkey PRIMARY KEY (id_estado_ocr);
-- ddl-end --

-- object: examen_tipo_pkey | type: CONSTRAINT --
-- ALTER TABLE public.examen_tipo DROP CONSTRAINT IF EXISTS examen_tipo_pkey CASCADE;
ALTER TABLE public.examen_tipo ADD CONSTRAINT examen_tipo_pkey PRIMARY KEY (id_tipo_examen);
-- ddl-end --

-- object: examen_pkey | type: CONSTRAINT --
-- ALTER TABLE public.examen DROP CONSTRAINT IF EXISTS examen_pkey CASCADE;
ALTER TABLE public.examen ADD CONSTRAINT examen_pkey PRIMARY KEY (id_examen);
-- ddl-end --

-- object: catalogo_mets_pkey | type: CONSTRAINT --
-- ALTER TABLE public.catalogo_mets DROP CONSTRAINT IF EXISTS catalogo_mets_pkey CASCADE;
ALTER TABLE public.catalogo_mets ADD CONSTRAINT catalogo_mets_pkey PRIMARY KEY (id_actividad_met);
-- ddl-end --

-- object: perfil_deportivo_pk | type: CONSTRAINT --
-- ALTER TABLE public.perfil_deportivo DROP CONSTRAINT IF EXISTS perfil_deportivo_pk CASCADE;
ALTER TABLE public.perfil_deportivo ADD CONSTRAINT perfil_deportivo_pk PRIMARY KEY (paciente_id_paciente,fecha);
-- ddl-end --

-- object: calculos_deportiva_pk | type: CONSTRAINT --
-- ALTER TABLE public.calculos_deportiva DROP CONSTRAINT IF EXISTS calculos_deportiva_pk CASCADE;
ALTER TABLE public.calculos_deportiva ADD CONSTRAINT calculos_deportiva_pk PRIMARY KEY (paciente_id_paciente,fecha);
-- ddl-end --

-- object: sesion_ejercicio_pk | type: CONSTRAINT --
-- ALTER TABLE public.sesion_ejercicio DROP CONSTRAINT IF EXISTS sesion_ejercicio_pk CASCADE;
ALTER TABLE public.sesion_ejercicio ADD CONSTRAINT sesion_ejercicio_pk PRIMARY KEY (paciente_id_paciente,fecha_hora);
-- ddl-end --

-- object: prescripcion_ejercicio_pk | type: CONSTRAINT --
-- ALTER TABLE public.prescripcion_ejercicio DROP CONSTRAINT IF EXISTS prescripcion_ejercicio_pk CASCADE;
ALTER TABLE public.prescripcion_ejercicio ADD CONSTRAINT prescripcion_ejercicio_pk PRIMARY KEY (paciente_id_paciente,fecha);
-- ddl-end --

-- object: control_pre_ejercicio_pk | type: CONSTRAINT --
-- ALTER TABLE public.control_pre_ejercicio DROP CONSTRAINT IF EXISTS control_pre_ejercicio_pk CASCADE;
ALTER TABLE public.control_pre_ejercicio ADD CONSTRAINT control_pre_ejercicio_pk PRIMARY KEY (paciente_id_paciente,fecha_hora);
-- ddl-end --

-- object: contraindicaciones_ejercicio_pkey | type: CONSTRAINT --
-- ALTER TABLE public.contraindicaciones_ejercicio DROP CONSTRAINT IF EXISTS contraindicaciones_ejercicio_pkey CASCADE;
ALTER TABLE public.contraindicaciones_ejercicio ADD CONSTRAINT contraindicaciones_ejercicio_pkey PRIMARY KEY (id_contraindicaciones);
-- ddl-end --

-- object: evaluacion_capacidad_fisica_pk | type: CONSTRAINT --
-- ALTER TABLE public.evaluacion_capacidad_fisica DROP CONSTRAINT IF EXISTS evaluacion_capacidad_fisica_pk CASCADE;
ALTER TABLE public.evaluacion_capacidad_fisica ADD CONSTRAINT evaluacion_capacidad_fisica_pk PRIMARY KEY (paciente_id_paciente,fecha,tipo_test);
-- ddl-end --

-- object: frecuencia_consumo_pkey | type: CONSTRAINT --
-- ALTER TABLE public.frecuencia_consumo DROP CONSTRAINT IF EXISTS frecuencia_consumo_pkey CASCADE;
ALTER TABLE public.frecuencia_consumo ADD CONSTRAINT frecuencia_consumo_pkey PRIMARY KEY (indice);
-- ddl-end --

-- object: alimento_encuesta_pkey | type: CONSTRAINT --
-- ALTER TABLE public.alimento_encuesta DROP CONSTRAINT IF EXISTS alimento_encuesta_pkey CASCADE;
ALTER TABLE public.alimento_encuesta ADD CONSTRAINT alimento_encuesta_pkey PRIMARY KEY (id_alimento);
-- ddl-end --

-- object: sesion_encuesta_pkey | type: CONSTRAINT --
-- ALTER TABLE public.sesion_encuesta DROP CONSTRAINT IF EXISTS sesion_encuesta_pkey CASCADE;
ALTER TABLE public.sesion_encuesta ADD CONSTRAINT sesion_encuesta_pkey PRIMARY KEY (id_sesion);
-- ddl-end --

-- object: respuesta_encuesta_pkey | type: CONSTRAINT --
-- ALTER TABLE public.respuesta_encuesta DROP CONSTRAINT IF EXISTS respuesta_encuesta_pkey CASCADE;
ALTER TABLE public.respuesta_encuesta ADD CONSTRAINT respuesta_encuesta_pkey PRIMARY KEY (id_respuesta);
-- ddl-end --

-- object: examen_aviso_calidad_pkey | type: CONSTRAINT --
-- ALTER TABLE public.examen_aviso_calidad DROP CONSTRAINT IF EXISTS examen_aviso_calidad_pkey CASCADE;
ALTER TABLE public.examen_aviso_calidad ADD CONSTRAINT examen_aviso_calidad_pkey PRIMARY KEY (id_aviso_calidad);
-- ddl-end --

-- object: examen_version_markdown_pkey | type: CONSTRAINT --
-- ALTER TABLE public.examen_version_markdown DROP CONSTRAINT IF EXISTS examen_version_markdown_pkey CASCADE;
ALTER TABLE public.examen_version_markdown ADD CONSTRAINT examen_version_markdown_pkey PRIMARY KEY (id_version_markdown);
-- ddl-end --

-- object: examen_configuracion_pkey | type: CONSTRAINT --
-- ALTER TABLE public.examen_configuracion DROP CONSTRAINT IF EXISTS examen_configuracion_pkey CASCADE;
ALTER TABLE public.examen_configuracion ADD CONSTRAINT examen_configuracion_pkey PRIMARY KEY (id_configuracion);
-- ddl-end --

-- object: perfil_pediatrico_pkey | type: CONSTRAINT --
-- ALTER TABLE public.perfil_pediatrico DROP CONSTRAINT IF EXISTS perfil_pediatrico_pkey CASCADE;
ALTER TABLE public.perfil_pediatrico ADD CONSTRAINT perfil_pediatrico_pkey PRIMARY KEY (paciente_id_paciente);
-- ddl-end --

-- object: lms_oms_pkey | type: CONSTRAINT --
-- ALTER TABLE public.lms_oms DROP CONSTRAINT IF EXISTS lms_oms_pkey CASCADE;
ALTER TABLE public.lms_oms ADD CONSTRAINT lms_oms_pkey PRIMARY KEY (referente,indicador,sexo,edad_dias);
-- ddl-end --

-- object: maduracion_puberal_pkey | type: CONSTRAINT --
-- ALTER TABLE public.maduracion_puberal DROP CONSTRAINT IF EXISTS maduracion_puberal_pkey CASCADE;
ALTER TABLE public.maduracion_puberal ADD CONSTRAINT maduracion_puberal_pkey PRIMARY KEY (paciente_id_paciente,fecha);
-- ddl-end --

-- object: catalogo_kcal_edad_pkey | type: CONSTRAINT --
-- ALTER TABLE public.catalogo_kcal_edad DROP CONSTRAINT IF EXISTS catalogo_kcal_edad_pkey CASCADE;
ALTER TABLE public.catalogo_kcal_edad ADD CONSTRAINT catalogo_kcal_edad_pkey PRIMARY KEY (id_kcal_edad);
-- ddl-end --

-- object: catalogo_macro_pediatria_pkey | type: CONSTRAINT --
-- ALTER TABLE public.catalogo_macro_pediatria DROP CONSTRAINT IF EXISTS catalogo_macro_pediatria_pkey CASCADE;
ALTER TABLE public.catalogo_macro_pediatria ADD CONSTRAINT catalogo_macro_pediatria_pkey PRIMARY KEY (id_macro);
-- ddl-end --

-- object: catalogo_micro_pediatria_pkey | type: CONSTRAINT --
-- ALTER TABLE public.catalogo_micro_pediatria DROP CONSTRAINT IF EXISTS catalogo_micro_pediatria_pkey CASCADE;
ALTER TABLE public.catalogo_micro_pediatria ADD CONSTRAINT catalogo_micro_pediatria_pkey PRIMARY KEY (nutriente,tramo,sexo);
-- ddl-end --

-- object: catalogo_suplemento_etario_pkey | type: CONSTRAINT --
-- ALTER TABLE public.catalogo_suplemento_etario DROP CONSTRAINT IF EXISTS catalogo_suplemento_etario_pkey CASCADE;
ALTER TABLE public.catalogo_suplemento_etario ADD CONSTRAINT catalogo_suplemento_etario_pkey PRIMARY KEY (id_suplemento);
-- ddl-end --

-- object: catalogo_proteina_segura_pkey | type: CONSTRAINT --
-- ALTER TABLE public.catalogo_proteina_segura DROP CONSTRAINT IF EXISTS catalogo_proteina_segura_pkey CASCADE;
ALTER TABLE public.catalogo_proteina_segura ADD CONSTRAINT catalogo_proteina_segura_pkey PRIMARY KEY (id_proteina);
-- ddl-end --

-- object: catalogo_ganancia_gestacional_pkey | type: CONSTRAINT --
-- ALTER TABLE public.catalogo_ganancia_gestacional DROP CONSTRAINT IF EXISTS catalogo_ganancia_gestacional_pkey CASCADE;
ALTER TABLE public.catalogo_ganancia_gestacional ADD CONSTRAINT catalogo_ganancia_gestacional_pkey PRIMARY KEY (en_inicial);
-- ddl-end --

-- object: calculos_pediatria_pkey | type: CONSTRAINT --
-- ALTER TABLE public.calculos_pediatria DROP CONSTRAINT IF EXISTS calculos_pediatria_pkey CASCADE;
ALTER TABLE public.calculos_pediatria ADD CONSTRAINT calculos_pediatria_pkey PRIMARY KEY (paciente_id_paciente,fecha);
-- ddl-end --

-- object: prescripcion_formula_pkey | type: CONSTRAINT --
-- ALTER TABLE public.prescripcion_formula DROP CONSTRAINT IF EXISTS prescripcion_formula_pkey CASCADE;
ALTER TABLE public.prescripcion_formula ADD CONSTRAINT prescripcion_formula_pkey PRIMARY KEY (paciente_id_paciente,fecha);
-- ddl-end --

-- object: catalogo_reconstitucion_formula_pkey | type: CONSTRAINT --
-- ALTER TABLE public.catalogo_reconstitucion_formula DROP CONSTRAINT IF EXISTS catalogo_reconstitucion_formula_pkey CASCADE;
ALTER TABLE public.catalogo_reconstitucion_formula ADD CONSTRAINT catalogo_reconstitucion_formula_pkey PRIMARY KEY (id_reconstitucion);
-- ddl-end --

-- object: catalogo_pnac_pkey | type: CONSTRAINT --
-- ALTER TABLE public.catalogo_pnac DROP CONSTRAINT IF EXISTS catalogo_pnac_pkey CASCADE;
ALTER TABLE public.catalogo_pnac ADD CONSTRAINT catalogo_pnac_pkey PRIMARY KEY (id_pnac);
-- ddl-end --

-- object: catalogo_vacuna_pkey | type: CONSTRAINT --
-- ALTER TABLE public.catalogo_vacuna DROP CONSTRAINT IF EXISTS catalogo_vacuna_pkey CASCADE;
ALTER TABLE public.catalogo_vacuna ADD CONSTRAINT catalogo_vacuna_pkey PRIMARY KEY (id_vacuna);
-- ddl-end --

-- object: catalogo_control_infantil_pkey | type: CONSTRAINT --
-- ALTER TABLE public.catalogo_control_infantil DROP CONSTRAINT IF EXISTS catalogo_control_infantil_pkey CASCADE;
ALTER TABLE public.catalogo_control_infantil ADD CONSTRAINT catalogo_control_infantil_pkey PRIMARY KEY (id_control);
-- ddl-end --

-- object: catalogo_incremento_oms_pkey | type: CONSTRAINT --
-- ALTER TABLE public.catalogo_incremento_oms DROP CONSTRAINT IF EXISTS catalogo_incremento_oms_pkey CASCADE;
ALTER TABLE public.catalogo_incremento_oms ADD CONSTRAINT catalogo_incremento_oms_pkey PRIMARY KEY (sexo,mes);
-- ddl-end --

-- object: mensaje_pkey | type: CONSTRAINT --
-- ALTER TABLE public.mensaje DROP CONSTRAINT IF EXISTS mensaje_pkey CASCADE;
ALTER TABLE public.mensaje ADD CONSTRAINT mensaje_pkey PRIMARY KEY (id);
-- ddl-end --

-- object: perfil_renal_pkey | type: CONSTRAINT --
-- ALTER TABLE public.perfil_renal DROP CONSTRAINT IF EXISTS perfil_renal_pkey CASCADE;
ALTER TABLE public.perfil_renal ADD CONSTRAINT perfil_renal_pkey PRIMARY KEY (paciente_id_paciente,fecha);
-- ddl-end --

-- object: laboratorio_renal_pkey | type: CONSTRAINT --
-- ALTER TABLE public.laboratorio_renal DROP CONSTRAINT IF EXISTS laboratorio_renal_pkey CASCADE;
ALTER TABLE public.laboratorio_renal ADD CONSTRAINT laboratorio_renal_pkey PRIMARY KEY (paciente_id_paciente,fecha);
-- ddl-end --

-- object: evaluacion_nutricional_renal_pkey | type: CONSTRAINT --
-- ALTER TABLE public.evaluacion_nutricional_renal DROP CONSTRAINT IF EXISTS evaluacion_nutricional_renal_pkey CASCADE;
ALTER TABLE public.evaluacion_nutricional_renal ADD CONSTRAINT evaluacion_nutricional_renal_pkey PRIMARY KEY (paciente_id_paciente,fecha);
-- ddl-end --

-- object: calculos_renal_pkey | type: CONSTRAINT --
-- ALTER TABLE public.calculos_renal DROP CONSTRAINT IF EXISTS calculos_renal_pkey CASCADE;
ALTER TABLE public.calculos_renal ADD CONSTRAINT calculos_renal_pkey PRIMARY KEY (paciente_id_paciente,fecha);
-- ddl-end --

-- object: control_peso_dialisis_pkey | type: CONSTRAINT --
-- ALTER TABLE public.control_peso_dialisis DROP CONSTRAINT IF EXISTS control_peso_dialisis_pkey CASCADE;
ALTER TABLE public.control_peso_dialisis ADD CONSTRAINT control_peso_dialisis_pkey PRIMARY KEY (paciente_id_paciente,fecha);
-- ddl-end --

-- object: bano_peritoneal_pkey | type: CONSTRAINT --
-- ALTER TABLE public.bano_peritoneal DROP CONSTRAINT IF EXISTS bano_peritoneal_pkey CASCADE;
ALTER TABLE public.bano_peritoneal ADD CONSTRAINT bano_peritoneal_pkey PRIMARY KEY (paciente_id_paciente,fecha,orden);
-- ddl-end --

-- object: examen_estado_resumen_pkey | type: CONSTRAINT --
-- ALTER TABLE public.examen_estado_resumen DROP CONSTRAINT IF EXISTS examen_estado_resumen_pkey CASCADE;
ALTER TABLE public.examen_estado_resumen ADD CONSTRAINT examen_estado_resumen_pkey PRIMARY KEY (id_estado_resumen);
-- ddl-end --

-- object: examen_resumen_pkey | type: CONSTRAINT --
-- ALTER TABLE public.examen_resumen DROP CONSTRAINT IF EXISTS examen_resumen_pkey CASCADE;
ALTER TABLE public.examen_resumen ADD CONSTRAINT examen_resumen_pkey PRIMARY KEY (id_resumen);
-- ddl-end --

-- object: catalogo_cintura_pediatria_pkey | type: CONSTRAINT --
-- ALTER TABLE public.catalogo_cintura_pediatria DROP CONSTRAINT IF EXISTS catalogo_cintura_pediatria_pkey CASCADE;
ALTER TABLE public.catalogo_cintura_pediatria ADD CONSTRAINT catalogo_cintura_pediatria_pkey PRIMARY KEY (sexo,edad_anios);
-- ddl-end --

-- object: catalogo_rn_alarcon_pkey | type: CONSTRAINT --
-- ALTER TABLE public.catalogo_rn_alarcon DROP CONSTRAINT IF EXISTS catalogo_rn_alarcon_pkey CASCADE;
ALTER TABLE public.catalogo_rn_alarcon ADD CONSTRAINT catalogo_rn_alarcon_pkey PRIMARY KEY (edad_gestacional_sem);
-- ddl-end --

-- object: paciente_resumen_pkey | type: CONSTRAINT --
-- ALTER TABLE public.paciente_resumen DROP CONSTRAINT IF EXISTS paciente_resumen_pkey CASCADE;
ALTER TABLE public.paciente_resumen ADD CONSTRAINT paciente_resumen_pkey PRIMARY KEY (id_paciente_resumen);
-- ddl-end --

-- object: encuesta_global_subjetiva_pkey | type: CONSTRAINT --
-- ALTER TABLE public.encuesta_global_subjetiva DROP CONSTRAINT IF EXISTS encuesta_global_subjetiva_pkey CASCADE;
ALTER TABLE public.encuesta_global_subjetiva ADD CONSTRAINT encuesta_global_subjetiva_pkey PRIMARY KEY (id_encuesta);
-- ddl-end --

-- object: nutricionista_documento_pkey | type: CONSTRAINT --
-- ALTER TABLE public.nutricionista_documento DROP CONSTRAINT IF EXISTS nutricionista_documento_pkey CASCADE;
ALTER TABLE public.nutricionista_documento ADD CONSTRAINT nutricionista_documento_pkey PRIMARY KEY (id_documento);
-- ddl-end --

-- object: administrador_pkey | type: CONSTRAINT --
-- ALTER TABLE public.administrador DROP CONSTRAINT IF EXISTS administrador_pkey CASCADE;
ALTER TABLE public.administrador ADD CONSTRAINT administrador_pkey PRIMARY KEY (id_administrador);
-- ddl-end --

