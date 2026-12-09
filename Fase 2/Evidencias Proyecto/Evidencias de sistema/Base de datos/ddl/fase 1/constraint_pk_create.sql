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

