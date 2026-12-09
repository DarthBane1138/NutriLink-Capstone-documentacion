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

