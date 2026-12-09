-- object: alimento_grupo_alimenticio_fk | type: CONSTRAINT --
-- ALTER TABLE public.alimento DROP CONSTRAINT IF EXISTS alimento_grupo_alimenticio_fk CASCADE;
ALTER TABLE public.alimento ADD CONSTRAINT alimento_grupo_alimenticio_fk FOREIGN KEY (id_grupo_alimenticio)
REFERENCES public.grupo_alimenticio (id_grupo_alimenticio) MATCH SIMPLE
ON DELETE NO ACTION ON UPDATE NO ACTION;
-- ddl-end --

-- object: diagnostico_fk | type: CONSTRAINT --
-- ALTER TABLE public.diagnostico_antropometria DROP CONSTRAINT IF EXISTS diagnostico_fk CASCADE;
ALTER TABLE public.diagnostico_antropometria ADD CONSTRAINT diagnostico_fk FOREIGN KEY (diagnostico_id_diagnostico)
REFERENCES public.diagnostico (id_diagnostico) MATCH SIMPLE
ON DELETE NO ACTION ON UPDATE NO ACTION;
-- ddl-end --

-- object: factor_patologico_fk | type: CONSTRAINT --
-- ALTER TABLE public.paciente DROP CONSTRAINT IF EXISTS factor_patologico_fk CASCADE;
ALTER TABLE public.paciente ADD CONSTRAINT factor_patologico_fk FOREIGN KEY (id_factor_patologico)
REFERENCES public.factor_patologico (id_factor_patologico) MATCH SIMPLE
ON DELETE NO ACTION ON UPDATE NO ACTION;
-- ddl-end --

-- object: grupo_alimenticio_fk | type: CONSTRAINT --
-- ALTER TABLE public.detalle_minuta DROP CONSTRAINT IF EXISTS grupo_alimenticio_fk CASCADE;
ALTER TABLE public.detalle_minuta ADD CONSTRAINT grupo_alimenticio_fk FOREIGN KEY (id_grupo_alimenticio)
REFERENCES public.grupo_alimenticio (id_grupo_alimenticio) MATCH SIMPLE
ON DELETE NO ACTION ON UPDATE NO ACTION;
-- ddl-end --

-- object: nivel_actividad_fisica_fk | type: CONSTRAINT --
-- ALTER TABLE public.paciente DROP CONSTRAINT IF EXISTS nivel_actividad_fisica_fk CASCADE;
ALTER TABLE public.paciente ADD CONSTRAINT nivel_actividad_fisica_fk FOREIGN KEY (id_actividad_fisica)
REFERENCES public.nivel_actividad_fisica (id_actividad_fisica) MATCH SIMPLE
ON DELETE NO ACTION ON UPDATE NO ACTION;
-- ddl-end --

-- object: alimento_rechazo_paciente_fk | type: CONSTRAINT --
-- ALTER TABLE public.alimento_rechazo DROP CONSTRAINT IF EXISTS alimento_rechazo_paciente_fk CASCADE;
ALTER TABLE public.alimento_rechazo ADD CONSTRAINT alimento_rechazo_paciente_fk FOREIGN KEY (paciente_id_paciente)
REFERENCES public.paciente (id_paciente) MATCH SIMPLE
ON DELETE CASCADE ON UPDATE NO ACTION;
-- ddl-end --

-- object: antropometria_fk | type: CONSTRAINT --
-- ALTER TABLE public.calculo_antropometria DROP CONSTRAINT IF EXISTS antropometria_fk CASCADE;
ALTER TABLE public.calculo_antropometria ADD CONSTRAINT antropometria_fk FOREIGN KEY (antropometria_id_paciente,antropometria_fecha)
REFERENCES public.antropometria (paciente_id_paciente,fecha) MATCH SIMPLE
ON DELETE CASCADE ON UPDATE NO ACTION;
-- ddl-end --

-- object: fk_paciente_antropometria | type: CONSTRAINT --
-- ALTER TABLE public.antropometria DROP CONSTRAINT IF EXISTS fk_paciente_antropometria CASCADE;
ALTER TABLE public.antropometria ADD CONSTRAINT fk_paciente_antropometria FOREIGN KEY (paciente_id_paciente)
REFERENCES public.paciente (id_paciente) MATCH SIMPLE
ON DELETE CASCADE ON UPDATE NO ACTION;
-- ddl-end --

-- object: calculo_antropometria_fk | type: CONSTRAINT --
-- ALTER TABLE public.diagnostico_antropometria DROP CONSTRAINT IF EXISTS calculo_antropometria_fk CASCADE;
ALTER TABLE public.diagnostico_antropometria ADD CONSTRAINT calculo_antropometria_fk FOREIGN KEY (id_calculos_antropometria,antropometria_fecha)
REFERENCES public.calculo_antropometria (id_calculos_antropometria,antropometria_fecha) MATCH SIMPLE
ON DELETE CASCADE ON UPDATE NO ACTION;
-- ddl-end --

-- object: cita_nutricionista_fk | type: CONSTRAINT --
-- ALTER TABLE public.cita DROP CONSTRAINT IF EXISTS cita_nutricionista_fk CASCADE;
ALTER TABLE public.cita ADD CONSTRAINT cita_nutricionista_fk FOREIGN KEY (nutricionista_id_nutricionista)
REFERENCES public.nutricionista (id_nutricionista) MATCH SIMPLE
ON DELETE CASCADE ON UPDATE NO ACTION;
-- ddl-end --

-- object: fk_paciente | type: CONSTRAINT --
-- ALTER TABLE public.cita DROP CONSTRAINT IF EXISTS fk_paciente CASCADE;
ALTER TABLE public.cita ADD CONSTRAINT fk_paciente FOREIGN KEY (paciente_id_paciente)
REFERENCES public.paciente (id_paciente) MATCH SIMPLE
ON DELETE CASCADE ON UPDATE NO ACTION;
-- ddl-end --

-- object: dieta_diaria_paciente_fk | type: CONSTRAINT --
-- ALTER TABLE public.dieta_diaria DROP CONSTRAINT IF EXISTS dieta_diaria_paciente_fk CASCADE;
ALTER TABLE public.dieta_diaria ADD CONSTRAINT dieta_diaria_paciente_fk FOREIGN KEY (paciente_id_paciente)
REFERENCES public.paciente (id_paciente) MATCH SIMPLE
ON DELETE CASCADE ON UPDATE NO ACTION;
-- ddl-end --

-- object: especialidad_fk | type: CONSTRAINT --
-- ALTER TABLE public.especialidad_nutricionista DROP CONSTRAINT IF EXISTS especialidad_fk CASCADE;
ALTER TABLE public.especialidad_nutricionista ADD CONSTRAINT especialidad_fk FOREIGN KEY (especialidad_id_especialidad)
REFERENCES public.especialidad (id_especialidad) MATCH SIMPLE
ON DELETE CASCADE ON UPDATE NO ACTION;
-- ddl-end --

-- object: minuta_fk | type: CONSTRAINT --
-- ALTER TABLE public.detalle_minuta DROP CONSTRAINT IF EXISTS minuta_fk CASCADE;
ALTER TABLE public.detalle_minuta ADD CONSTRAINT minuta_fk FOREIGN KEY (id_minuta,paciente_id_paciente)
REFERENCES public.minuta (id_minuta,paciente_id_paciente) MATCH SIMPLE
ON DELETE CASCADE ON UPDATE NO ACTION;
-- ddl-end --

-- object: minuta_paciente_fk | type: CONSTRAINT --
-- ALTER TABLE public.minuta DROP CONSTRAINT IF EXISTS minuta_paciente_fk CASCADE;
ALTER TABLE public.minuta ADD CONSTRAINT minuta_paciente_fk FOREIGN KEY (paciente_id_paciente)
REFERENCES public.paciente (id_paciente) MATCH SIMPLE
ON DELETE CASCADE ON UPDATE NO ACTION;
-- ddl-end --

-- object: nutricionista_fk | type: CONSTRAINT --
-- ALTER TABLE public.disponibilidad DROP CONSTRAINT IF EXISTS nutricionista_fk CASCADE;
ALTER TABLE public.disponibilidad ADD CONSTRAINT nutricionista_fk FOREIGN KEY (nutricionista_id_nutricionista)
REFERENCES public.nutricionista (id_nutricionista) MATCH SIMPLE
ON DELETE CASCADE ON UPDATE NO ACTION;
-- ddl-end --

-- object: nutricionista_fkv1 | type: CONSTRAINT --
-- ALTER TABLE public.especialidad_nutricionista DROP CONSTRAINT IF EXISTS nutricionista_fkv1 CASCADE;
ALTER TABLE public.especialidad_nutricionista ADD CONSTRAINT nutricionista_fkv1 FOREIGN KEY (nutricionista_id_nutricionista)
REFERENCES public.nutricionista (id_nutricionista) MATCH SIMPLE
ON DELETE CASCADE ON UPDATE NO ACTION;
-- ddl-end --

-- object: paciente_fk | type: CONSTRAINT --
-- ALTER TABLE public.requerimiento DROP CONSTRAINT IF EXISTS paciente_fk CASCADE;
ALTER TABLE public.requerimiento ADD CONSTRAINT paciente_fk FOREIGN KEY (id_paciente)
REFERENCES public.paciente (id_paciente) MATCH SIMPLE
ON DELETE CASCADE ON UPDATE NO ACTION;
-- ddl-end --

-- object: requerimiento_fkv1 | type: CONSTRAINT --
-- ALTER TABLE public.calculo_adecuacion_minuta DROP CONSTRAINT IF EXISTS requerimiento_fkv1 CASCADE;
ALTER TABLE public.calculo_adecuacion_minuta ADD CONSTRAINT requerimiento_fkv1 FOREIGN KEY (id_requerimientos)
REFERENCES public.requerimiento (id_requerimientos) MATCH SIMPLE
ON DELETE CASCADE ON UPDATE NO ACTION;
-- ddl-end --

-- object: detalle_dieta_alimento_fk | type: CONSTRAINT --
-- ALTER TABLE public.detalle_dieta DROP CONSTRAINT IF EXISTS detalle_dieta_alimento_fk CASCADE;
ALTER TABLE public.detalle_dieta ADD CONSTRAINT detalle_dieta_alimento_fk FOREIGN KEY (alimento_id_alimento)
REFERENCES public.alimento (id_alimento) MATCH SIMPLE
ON DELETE CASCADE ON UPDATE NO ACTION;
-- ddl-end --

-- object: detalle_dieta_dieta_diaria_fk | type: CONSTRAINT --
-- ALTER TABLE public.detalle_dieta DROP CONSTRAINT IF EXISTS detalle_dieta_dieta_diaria_fk CASCADE;
ALTER TABLE public.detalle_dieta ADD CONSTRAINT detalle_dieta_dieta_diaria_fk FOREIGN KEY (dieta_diaria_id_dieta_previa)
REFERENCES public.dieta_diaria (id_dieta_previa) MATCH SIMPLE
ON DELETE CASCADE ON UPDATE NO ACTION;
-- ddl-end --

-- object: tiempo_comida_fk | type: CONSTRAINT --
-- ALTER TABLE public.detalle_dieta DROP CONSTRAINT IF EXISTS tiempo_comida_fk CASCADE;
ALTER TABLE public.detalle_dieta ADD CONSTRAINT tiempo_comida_fk FOREIGN KEY (id_tiempo_comida)
REFERENCES public.tiempo_comida (id_tiempo_comida) MATCH SIMPLE
ON DELETE NO ACTION ON UPDATE NO ACTION;
-- ddl-end --

-- object: tiempo_comida_fk | type: CONSTRAINT --
-- ALTER TABLE public.detalle_minuta DROP CONSTRAINT IF EXISTS tiempo_comida_fk CASCADE;
ALTER TABLE public.detalle_minuta ADD CONSTRAINT tiempo_comida_fk FOREIGN KEY (id_tiempo_comida)
REFERENCES public.tiempo_comida (id_tiempo_comida) MATCH SIMPLE
ON DELETE NO ACTION ON UPDATE NO ACTION;
-- ddl-end --

-- object: fk_nutricionista | type: CONSTRAINT --
-- ALTER TABLE public.centro_atencion DROP CONSTRAINT IF EXISTS fk_nutricionista CASCADE;
ALTER TABLE public.centro_atencion ADD CONSTRAINT fk_nutricionista FOREIGN KEY (id_nutricionista)
REFERENCES public.nutricionista (id_nutricionista) MATCH SIMPLE
ON DELETE CASCADE ON UPDATE NO ACTION;
-- ddl-end --

-- object: historial_clinico_paciente_fk | type: CONSTRAINT --
-- ALTER TABLE public.historial_clinico DROP CONSTRAINT IF EXISTS historial_clinico_paciente_fk CASCADE;
ALTER TABLE public.historial_clinico ADD CONSTRAINT historial_clinico_paciente_fk FOREIGN KEY (id_paciente)
REFERENCES public.paciente (id_paciente) MATCH SIMPLE
ON DELETE CASCADE ON UPDATE NO ACTION;
-- ddl-end --

-- object: dieta_fk | type: CONSTRAINT --
-- ALTER TABLE public.calculo_adecuacion_dieta DROP CONSTRAINT IF EXISTS dieta_fk CASCADE;
ALTER TABLE public.calculo_adecuacion_dieta ADD CONSTRAINT dieta_fk FOREIGN KEY (id_dieta)
REFERENCES public.dieta_diaria (id_dieta_previa) MATCH SIMPLE
ON DELETE CASCADE ON UPDATE NO ACTION;
-- ddl-end --

-- object: subscripcion_id_nutricionista_fkey | type: CONSTRAINT --
-- ALTER TABLE public.subscripcion DROP CONSTRAINT IF EXISTS subscripcion_id_nutricionista_fkey CASCADE;
ALTER TABLE public.subscripcion ADD CONSTRAINT subscripcion_id_nutricionista_fkey FOREIGN KEY (id_nutricionista)
REFERENCES public.nutricionista (id_nutricionista) MATCH SIMPLE
ON DELETE NO ACTION ON UPDATE NO ACTION;
-- ddl-end --

-- object: calculos_diabetes_paciente_fk | type: CONSTRAINT --
-- ALTER TABLE public.calculos_diabetes DROP CONSTRAINT IF EXISTS calculos_diabetes_paciente_fk CASCADE;
ALTER TABLE public.calculos_diabetes ADD CONSTRAINT calculos_diabetes_paciente_fk FOREIGN KEY (paciente_id_paciente)
REFERENCES public.paciente (id_paciente) MATCH SIMPLE
ON DELETE CASCADE ON UPDATE NO ACTION;
-- ddl-end --

-- object: registro_glicemia_paciente_fk | type: CONSTRAINT --
-- ALTER TABLE public.registro_glicemia DROP CONSTRAINT IF EXISTS registro_glicemia_paciente_fk CASCADE;
ALTER TABLE public.registro_glicemia ADD CONSTRAINT registro_glicemia_paciente_fk FOREIGN KEY (paciente_id_paciente)
REFERENCES public.paciente (id_paciente) MATCH SIMPLE
ON DELETE CASCADE ON UPDATE NO ACTION;
-- ddl-end --

-- object: diagnosticos_medicos_paciente_fk | type: CONSTRAINT --
-- ALTER TABLE public.diagnosticos_medicos DROP CONSTRAINT IF EXISTS diagnosticos_medicos_paciente_fk CASCADE;
ALTER TABLE public.diagnosticos_medicos ADD CONSTRAINT diagnosticos_medicos_paciente_fk FOREIGN KEY (paciente_id_paciente)
REFERENCES public.paciente (id_paciente) MATCH SIMPLE
ON DELETE CASCADE ON UPDATE NO ACTION;
-- ddl-end --

-- object: esquema_insulinoterapia_paciente_fk | type: CONSTRAINT --
-- ALTER TABLE public.esquema_insulinoterapia DROP CONSTRAINT IF EXISTS esquema_insulinoterapia_paciente_fk CASCADE;
ALTER TABLE public.esquema_insulinoterapia ADD CONSTRAINT esquema_insulinoterapia_paciente_fk FOREIGN KEY (paciente_id_paciente)
REFERENCES public.paciente (id_paciente) MATCH SIMPLE
ON DELETE CASCADE ON UPDATE NO ACTION;
-- ddl-end --

-- object: complicaciones_diabetes_paciente_fk | type: CONSTRAINT --
-- ALTER TABLE public.complicaciones_diabetes DROP CONSTRAINT IF EXISTS complicaciones_diabetes_paciente_fk CASCADE;
ALTER TABLE public.complicaciones_diabetes ADD CONSTRAINT complicaciones_diabetes_paciente_fk FOREIGN KEY (paciente_id_paciente)
REFERENCES public.paciente (id_paciente) MATCH SIMPLE
ON DELETE CASCADE ON UPDATE NO ACTION;
-- ddl-end --

-- object: examen_paciente_fk | type: CONSTRAINT --
-- ALTER TABLE public.examen DROP CONSTRAINT IF EXISTS examen_paciente_fk CASCADE;
ALTER TABLE public.examen ADD CONSTRAINT examen_paciente_fk FOREIGN KEY (id_paciente)
REFERENCES public.paciente (id_paciente) MATCH SIMPLE
ON DELETE CASCADE ON UPDATE NO ACTION;
-- ddl-end --

-- object: examen_cita_fk | type: CONSTRAINT --
-- ALTER TABLE public.examen DROP CONSTRAINT IF EXISTS examen_cita_fk CASCADE;
ALTER TABLE public.examen ADD CONSTRAINT examen_cita_fk FOREIGN KEY (id_paciente,id_nutricionista_cita,fecha_hora_cita)
REFERENCES public.cita (paciente_id_paciente,nutricionista_id_nutricionista,fecha_hora) MATCH SIMPLE
ON DELETE SET NULL ON UPDATE NO ACTION;
-- ddl-end --

-- object: examen_tipo_fk | type: CONSTRAINT --
-- ALTER TABLE public.examen DROP CONSTRAINT IF EXISTS examen_tipo_fk CASCADE;
ALTER TABLE public.examen ADD CONSTRAINT examen_tipo_fk FOREIGN KEY (id_tipo_examen)
REFERENCES public.examen_tipo (id_tipo_examen) MATCH SIMPLE
ON DELETE NO ACTION ON UPDATE NO ACTION;
-- ddl-end --

-- object: examen_estado_archivo_fk | type: CONSTRAINT --
-- ALTER TABLE public.examen DROP CONSTRAINT IF EXISTS examen_estado_archivo_fk CASCADE;
ALTER TABLE public.examen ADD CONSTRAINT examen_estado_archivo_fk FOREIGN KEY (id_estado_archivo)
REFERENCES public.examen_estado_archivo (id_estado_archivo) MATCH SIMPLE
ON DELETE NO ACTION ON UPDATE NO ACTION;
-- ddl-end --

-- object: examen_estado_ocr_fk | type: CONSTRAINT --
-- ALTER TABLE public.examen DROP CONSTRAINT IF EXISTS examen_estado_ocr_fk CASCADE;
ALTER TABLE public.examen ADD CONSTRAINT examen_estado_ocr_fk FOREIGN KEY (id_estado_ocr)
REFERENCES public.examen_estado_ocr (id_estado_ocr) MATCH SIMPLE
ON DELETE NO ACTION ON UPDATE NO ACTION;
-- ddl-end --

-- object: perfil_deportivo_paciente_fk | type: CONSTRAINT --
-- ALTER TABLE public.perfil_deportivo DROP CONSTRAINT IF EXISTS perfil_deportivo_paciente_fk CASCADE;
ALTER TABLE public.perfil_deportivo ADD CONSTRAINT perfil_deportivo_paciente_fk FOREIGN KEY (paciente_id_paciente)
REFERENCES public.paciente (id_paciente) MATCH SIMPLE
ON DELETE CASCADE ON UPDATE NO ACTION;
-- ddl-end --

-- object: calculos_deportiva_paciente_fk | type: CONSTRAINT --
-- ALTER TABLE public.calculos_deportiva DROP CONSTRAINT IF EXISTS calculos_deportiva_paciente_fk CASCADE;
ALTER TABLE public.calculos_deportiva ADD CONSTRAINT calculos_deportiva_paciente_fk FOREIGN KEY (paciente_id_paciente)
REFERENCES public.paciente (id_paciente) MATCH SIMPLE
ON DELETE CASCADE ON UPDATE NO ACTION;
-- ddl-end --

-- object: sesion_ejercicio_paciente_fk | type: CONSTRAINT --
-- ALTER TABLE public.sesion_ejercicio DROP CONSTRAINT IF EXISTS sesion_ejercicio_paciente_fk CASCADE;
ALTER TABLE public.sesion_ejercicio ADD CONSTRAINT sesion_ejercicio_paciente_fk FOREIGN KEY (paciente_id_paciente)
REFERENCES public.paciente (id_paciente) MATCH SIMPLE
ON DELETE CASCADE ON UPDATE NO ACTION;
-- ddl-end --

-- object: sesion_ejercicio_catalogo_mets_fk | type: CONSTRAINT --
-- ALTER TABLE public.sesion_ejercicio DROP CONSTRAINT IF EXISTS sesion_ejercicio_catalogo_mets_fk CASCADE;
ALTER TABLE public.sesion_ejercicio ADD CONSTRAINT sesion_ejercicio_catalogo_mets_fk FOREIGN KEY (id_actividad_met)
REFERENCES public.catalogo_mets (id_actividad_met) MATCH SIMPLE
ON DELETE NO ACTION ON UPDATE NO ACTION;
-- ddl-end --

-- object: prescripcion_ejercicio_paciente_fk | type: CONSTRAINT --
-- ALTER TABLE public.prescripcion_ejercicio DROP CONSTRAINT IF EXISTS prescripcion_ejercicio_paciente_fk CASCADE;
ALTER TABLE public.prescripcion_ejercicio ADD CONSTRAINT prescripcion_ejercicio_paciente_fk FOREIGN KEY (paciente_id_paciente)
REFERENCES public.paciente (id_paciente) MATCH SIMPLE
ON DELETE CASCADE ON UPDATE NO ACTION;
-- ddl-end --

-- object: evaluacion_capacidad_fisica_paciente_fk | type: CONSTRAINT --
-- ALTER TABLE public.evaluacion_capacidad_fisica DROP CONSTRAINT IF EXISTS evaluacion_capacidad_fisica_paciente_fk CASCADE;
ALTER TABLE public.evaluacion_capacidad_fisica ADD CONSTRAINT evaluacion_capacidad_fisica_paciente_fk FOREIGN KEY (paciente_id_paciente)
REFERENCES public.paciente (id_paciente) MATCH SIMPLE
ON DELETE CASCADE ON UPDATE NO ACTION;
-- ddl-end --

-- object: control_pre_ejercicio_paciente_fk | type: CONSTRAINT --
-- ALTER TABLE public.control_pre_ejercicio DROP CONSTRAINT IF EXISTS control_pre_ejercicio_paciente_fk CASCADE;
ALTER TABLE public.control_pre_ejercicio ADD CONSTRAINT control_pre_ejercicio_paciente_fk FOREIGN KEY (paciente_id_paciente)
REFERENCES public.paciente (id_paciente) MATCH SIMPLE
ON DELETE CASCADE ON UPDATE NO ACTION;
-- ddl-end --

-- object: contraindicaciones_ejercicio_paciente_fk | type: CONSTRAINT --
-- ALTER TABLE public.contraindicaciones_ejercicio DROP CONSTRAINT IF EXISTS contraindicaciones_ejercicio_paciente_fk CASCADE;
ALTER TABLE public.contraindicaciones_ejercicio ADD CONSTRAINT contraindicaciones_ejercicio_paciente_fk FOREIGN KEY (paciente_id_paciente)
REFERENCES public.paciente (id_paciente) MATCH SIMPLE
ON DELETE CASCADE ON UPDATE NO ACTION;
-- ddl-end --

-- object: sesion_encuesta_id_paciente_fkey | type: CONSTRAINT --
-- ALTER TABLE public.sesion_encuesta DROP CONSTRAINT IF EXISTS sesion_encuesta_id_paciente_fkey CASCADE;
ALTER TABLE public.sesion_encuesta ADD CONSTRAINT sesion_encuesta_id_paciente_fkey FOREIGN KEY (id_paciente)
REFERENCES public.paciente (id_paciente) MATCH SIMPLE
ON DELETE CASCADE ON UPDATE NO ACTION;
-- ddl-end --

-- object: respuesta_encuesta_id_sesion_fkey | type: CONSTRAINT --
-- ALTER TABLE public.respuesta_encuesta DROP CONSTRAINT IF EXISTS respuesta_encuesta_id_sesion_fkey CASCADE;
ALTER TABLE public.respuesta_encuesta ADD CONSTRAINT respuesta_encuesta_id_sesion_fkey FOREIGN KEY (id_sesion)
REFERENCES public.sesion_encuesta (id_sesion) MATCH SIMPLE
ON DELETE CASCADE ON UPDATE NO ACTION;
-- ddl-end --

-- object: respuesta_encuesta_id_alimento_fkey | type: CONSTRAINT --
-- ALTER TABLE public.respuesta_encuesta DROP CONSTRAINT IF EXISTS respuesta_encuesta_id_alimento_fkey CASCADE;
ALTER TABLE public.respuesta_encuesta ADD CONSTRAINT respuesta_encuesta_id_alimento_fkey FOREIGN KEY (id_alimento)
REFERENCES public.alimento_encuesta (id_alimento) MATCH SIMPLE
ON DELETE NO ACTION ON UPDATE NO ACTION;
-- ddl-end --

-- object: respuesta_encuesta_frecuencia_fkey | type: CONSTRAINT --
-- ALTER TABLE public.respuesta_encuesta DROP CONSTRAINT IF EXISTS respuesta_encuesta_frecuencia_fkey CASCADE;
ALTER TABLE public.respuesta_encuesta ADD CONSTRAINT respuesta_encuesta_frecuencia_fkey FOREIGN KEY (frecuencia)
REFERENCES public.frecuencia_consumo (indice) MATCH SIMPLE
ON DELETE NO ACTION ON UPDATE NO ACTION;
-- ddl-end --

-- object: examen_version_markdown_examen_fk | type: CONSTRAINT --
-- ALTER TABLE public.examen_version_markdown DROP CONSTRAINT IF EXISTS examen_version_markdown_examen_fk CASCADE;
ALTER TABLE public.examen_version_markdown ADD CONSTRAINT examen_version_markdown_examen_fk FOREIGN KEY (id_examen)
REFERENCES public.examen (id_examen) MATCH SIMPLE
ON DELETE CASCADE ON UPDATE NO ACTION;
-- ddl-end --

-- object: examen_version_markdown_aviso_calidad_fk | type: CONSTRAINT --
-- ALTER TABLE public.examen_version_markdown DROP CONSTRAINT IF EXISTS examen_version_markdown_aviso_calidad_fk CASCADE;
ALTER TABLE public.examen_version_markdown ADD CONSTRAINT examen_version_markdown_aviso_calidad_fk FOREIGN KEY (id_aviso_calidad)
REFERENCES public.examen_aviso_calidad (id_aviso_calidad) MATCH SIMPLE
ON DELETE NO ACTION ON UPDATE NO ACTION;
-- ddl-end --

-- object: perfil_pediatrico_paciente_fk | type: CONSTRAINT --
-- ALTER TABLE public.perfil_pediatrico DROP CONSTRAINT IF EXISTS perfil_pediatrico_paciente_fk CASCADE;
ALTER TABLE public.perfil_pediatrico ADD CONSTRAINT perfil_pediatrico_paciente_fk FOREIGN KEY (paciente_id_paciente)
REFERENCES public.paciente (id_paciente) MATCH SIMPLE
ON DELETE CASCADE ON UPDATE NO ACTION;
-- ddl-end --

-- object: maduracion_puberal_paciente_fk | type: CONSTRAINT --
-- ALTER TABLE public.maduracion_puberal DROP CONSTRAINT IF EXISTS maduracion_puberal_paciente_fk CASCADE;
ALTER TABLE public.maduracion_puberal ADD CONSTRAINT maduracion_puberal_paciente_fk FOREIGN KEY (paciente_id_paciente)
REFERENCES public.paciente (id_paciente) MATCH SIMPLE
ON DELETE CASCADE ON UPDATE NO ACTION;
-- ddl-end --

-- object: calculos_pediatria_paciente_fk | type: CONSTRAINT --
-- ALTER TABLE public.calculos_pediatria DROP CONSTRAINT IF EXISTS calculos_pediatria_paciente_fk CASCADE;
ALTER TABLE public.calculos_pediatria ADD CONSTRAINT calculos_pediatria_paciente_fk FOREIGN KEY (paciente_id_paciente)
REFERENCES public.paciente (id_paciente) MATCH SIMPLE
ON DELETE CASCADE ON UPDATE NO ACTION;
-- ddl-end --

-- object: prescripcion_formula_paciente_fk | type: CONSTRAINT --
-- ALTER TABLE public.prescripcion_formula DROP CONSTRAINT IF EXISTS prescripcion_formula_paciente_fk CASCADE;
ALTER TABLE public.prescripcion_formula ADD CONSTRAINT prescripcion_formula_paciente_fk FOREIGN KEY (paciente_id_paciente)
REFERENCES public.paciente (id_paciente) MATCH SIMPLE
ON DELETE CASCADE ON UPDATE NO ACTION;
-- ddl-end --

-- object: perfil_renal_paciente_fk | type: CONSTRAINT --
-- ALTER TABLE public.perfil_renal DROP CONSTRAINT IF EXISTS perfil_renal_paciente_fk CASCADE;
ALTER TABLE public.perfil_renal ADD CONSTRAINT perfil_renal_paciente_fk FOREIGN KEY (paciente_id_paciente)
REFERENCES public.paciente (id_paciente) MATCH SIMPLE
ON DELETE CASCADE ON UPDATE NO ACTION;
-- ddl-end --

-- object: laboratorio_renal_paciente_fk | type: CONSTRAINT --
-- ALTER TABLE public.laboratorio_renal DROP CONSTRAINT IF EXISTS laboratorio_renal_paciente_fk CASCADE;
ALTER TABLE public.laboratorio_renal ADD CONSTRAINT laboratorio_renal_paciente_fk FOREIGN KEY (paciente_id_paciente)
REFERENCES public.paciente (id_paciente) MATCH SIMPLE
ON DELETE CASCADE ON UPDATE NO ACTION;
-- ddl-end --

-- object: evaluacion_nutricional_renal_paciente_fk | type: CONSTRAINT --
-- ALTER TABLE public.evaluacion_nutricional_renal DROP CONSTRAINT IF EXISTS evaluacion_nutricional_renal_paciente_fk CASCADE;
ALTER TABLE public.evaluacion_nutricional_renal ADD CONSTRAINT evaluacion_nutricional_renal_paciente_fk FOREIGN KEY (paciente_id_paciente)
REFERENCES public.paciente (id_paciente) MATCH SIMPLE
ON DELETE CASCADE ON UPDATE NO ACTION;
-- ddl-end --

-- object: calculos_renal_paciente_fk | type: CONSTRAINT --
-- ALTER TABLE public.calculos_renal DROP CONSTRAINT IF EXISTS calculos_renal_paciente_fk CASCADE;
ALTER TABLE public.calculos_renal ADD CONSTRAINT calculos_renal_paciente_fk FOREIGN KEY (paciente_id_paciente)
REFERENCES public.paciente (id_paciente) MATCH SIMPLE
ON DELETE CASCADE ON UPDATE NO ACTION;
-- ddl-end --

-- object: control_peso_dialisis_paciente_fk | type: CONSTRAINT --
-- ALTER TABLE public.control_peso_dialisis DROP CONSTRAINT IF EXISTS control_peso_dialisis_paciente_fk CASCADE;
ALTER TABLE public.control_peso_dialisis ADD CONSTRAINT control_peso_dialisis_paciente_fk FOREIGN KEY (paciente_id_paciente)
REFERENCES public.paciente (id_paciente) MATCH SIMPLE
ON DELETE CASCADE ON UPDATE NO ACTION;
-- ddl-end --

-- object: bano_peritoneal_paciente_fk | type: CONSTRAINT --
-- ALTER TABLE public.bano_peritoneal DROP CONSTRAINT IF EXISTS bano_peritoneal_paciente_fk CASCADE;
ALTER TABLE public.bano_peritoneal ADD CONSTRAINT bano_peritoneal_paciente_fk FOREIGN KEY (paciente_id_paciente)
REFERENCES public.paciente (id_paciente) MATCH SIMPLE
ON DELETE CASCADE ON UPDATE NO ACTION;
-- ddl-end --

-- object: examen_resumen_version_markdown_fk | type: CONSTRAINT --
-- ALTER TABLE public.examen_resumen DROP CONSTRAINT IF EXISTS examen_resumen_version_markdown_fk CASCADE;
ALTER TABLE public.examen_resumen ADD CONSTRAINT examen_resumen_version_markdown_fk FOREIGN KEY (id_version_markdown)
REFERENCES public.examen_version_markdown (id_version_markdown) MATCH SIMPLE
ON DELETE CASCADE ON UPDATE NO ACTION;
-- ddl-end --

-- object: examen_resumen_estado_resumen_fk | type: CONSTRAINT --
-- ALTER TABLE public.examen_resumen DROP CONSTRAINT IF EXISTS examen_resumen_estado_resumen_fk CASCADE;
ALTER TABLE public.examen_resumen ADD CONSTRAINT examen_resumen_estado_resumen_fk FOREIGN KEY (id_estado_resumen)
REFERENCES public.examen_estado_resumen (id_estado_resumen) MATCH SIMPLE
ON DELETE NO ACTION ON UPDATE NO ACTION;
-- ddl-end --

-- object: paciente_resumen_paciente_fk | type: CONSTRAINT --
-- ALTER TABLE public.paciente_resumen DROP CONSTRAINT IF EXISTS paciente_resumen_paciente_fk CASCADE;
ALTER TABLE public.paciente_resumen ADD CONSTRAINT paciente_resumen_paciente_fk FOREIGN KEY (id_paciente)
REFERENCES public.paciente (id_paciente) MATCH SIMPLE
ON DELETE CASCADE ON UPDATE NO ACTION;
-- ddl-end --

-- object: paciente_resumen_nutricionista_fk | type: CONSTRAINT --
-- ALTER TABLE public.paciente_resumen DROP CONSTRAINT IF EXISTS paciente_resumen_nutricionista_fk CASCADE;
ALTER TABLE public.paciente_resumen ADD CONSTRAINT paciente_resumen_nutricionista_fk FOREIGN KEY (id_nutricionista)
REFERENCES public.nutricionista (id_nutricionista) MATCH SIMPLE
ON DELETE CASCADE ON UPDATE NO ACTION;
-- ddl-end --

-- object: encuesta_global_subjetiva_id_paciente_fkey | type: CONSTRAINT --
-- ALTER TABLE public.encuesta_global_subjetiva DROP CONSTRAINT IF EXISTS encuesta_global_subjetiva_id_paciente_fkey CASCADE;
ALTER TABLE public.encuesta_global_subjetiva ADD CONSTRAINT encuesta_global_subjetiva_id_paciente_fkey FOREIGN KEY (id_paciente)
REFERENCES public.paciente (id_paciente) MATCH SIMPLE
ON DELETE CASCADE ON UPDATE NO ACTION;
-- ddl-end --

-- object: paciente_resumen_cita_fk | type: CONSTRAINT --
-- ALTER TABLE public.paciente_resumen DROP CONSTRAINT IF EXISTS paciente_resumen_cita_fk CASCADE;
ALTER TABLE public.paciente_resumen ADD CONSTRAINT paciente_resumen_cita_fk FOREIGN KEY (id_paciente,id_nutricionista,fecha_hora_cita)
REFERENCES public.cita (paciente_id_paciente,nutricionista_id_nutricionista,fecha_hora) MATCH SIMPLE
ON DELETE SET NULL ON UPDATE NO ACTION;
-- ddl-end --

-- object: nutricionista_documento_id_nutricionista_fkey | type: CONSTRAINT --
-- ALTER TABLE public.nutricionista_documento DROP CONSTRAINT IF EXISTS nutricionista_documento_id_nutricionista_fkey CASCADE;
ALTER TABLE public.nutricionista_documento ADD CONSTRAINT nutricionista_documento_id_nutricionista_fkey FOREIGN KEY (id_nutricionista)
REFERENCES public.nutricionista (id_nutricionista) MATCH SIMPLE
ON DELETE CASCADE ON UPDATE NO ACTION;
-- ddl-end --

