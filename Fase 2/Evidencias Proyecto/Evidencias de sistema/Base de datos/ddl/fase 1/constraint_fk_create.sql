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

