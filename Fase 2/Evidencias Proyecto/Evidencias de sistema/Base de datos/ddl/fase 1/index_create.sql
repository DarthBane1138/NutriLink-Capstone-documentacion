-- object: calculo_antropometria__idx | type: INDEX --
-- DROP INDEX IF EXISTS public.calculo_antropometria__idx CASCADE;
CREATE UNIQUE INDEX calculo_antropometria__idx ON public.calculo_antropometria
USING btree
(
	antropometria_id_paciente,
	antropometria_fecha
)
WITH (FILLFACTOR = 90);
-- ddl-end --

-- object: idx_uniq_esp_nutri | type: INDEX --
-- DROP INDEX IF EXISTS public.idx_uniq_esp_nutri CASCADE;
CREATE UNIQUE INDEX idx_uniq_esp_nutri ON public.especialidad_nutricionista
USING btree
(
	nutricionista_id_nutricionista,
	especialidad_id_especialidad
)
WITH (FILLFACTOR = 90);
-- ddl-end --

-- object: idx_uniq_nutri_rut | type: INDEX --
-- DROP INDEX IF EXISTS public.idx_uniq_nutri_rut CASCADE;
CREATE UNIQUE INDEX idx_uniq_nutri_rut ON public.nutricionista
USING btree
(
	rut_nutricionista
)
WITH (FILLFACTOR = 90);
-- ddl-end --

-- object: idx_uniq_pac_rut | type: INDEX --
-- DROP INDEX IF EXISTS public.idx_uniq_pac_rut CASCADE;
CREATE UNIQUE INDEX idx_uniq_pac_rut ON public.paciente
USING btree
(
	rut_paciente
)
WITH (FILLFACTOR = 90);
-- ddl-end --

-- object: uq_diag_antropo_calculo_diag | type: INDEX --
-- DROP INDEX IF EXISTS public.uq_diag_antropo_calculo_diag CASCADE;
CREATE UNIQUE INDEX uq_diag_antropo_calculo_diag ON public.diagnostico_antropometria
USING btree
(
	id_calculos_antropometria,
	diagnostico_id_diagnostico
)
WITH (FILLFACTOR = 90);
-- ddl-end --

-- object: calculo_adecuacion_minuta__idx | type: INDEX --
-- DROP INDEX IF EXISTS public.calculo_adecuacion_minuta__idx CASCADE;
CREATE UNIQUE INDEX calculo_adecuacion_minuta__idx ON public.calculo_adecuacion_minuta
USING btree
(
	id_requerimientos
)
WITH (FILLFACTOR = 90);
-- ddl-end --

-- object: idx_alimento_upsert_key | type: INDEX --
-- DROP INDEX IF EXISTS public.idx_alimento_upsert_key CASCADE;
CREATE UNIQUE INDEX idx_alimento_upsert_key ON public.alimento
USING btree
(
	(lower(TRIM(BOTH FROM nombre_alimento))),
	id_grupo_alimenticio,
	(COALESCE(id_nutricionista, 0))
)
WITH (FILLFACTOR = 90);
-- ddl-end --

-- object: calculo_adecuacion_dieta__idx | type: INDEX --
-- DROP INDEX IF EXISTS public.calculo_adecuacion_dieta__idx CASCADE;
CREATE UNIQUE INDEX calculo_adecuacion_dieta__idx ON public.calculo_adecuacion_dieta
USING btree
(
	id_dieta
)
WITH (FILLFACTOR = 90);
-- ddl-end --

