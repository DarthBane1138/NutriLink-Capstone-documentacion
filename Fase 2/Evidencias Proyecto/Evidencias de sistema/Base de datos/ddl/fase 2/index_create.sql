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

-- object: idx_esquema_insulinoterapia_paciente_fecha | type: INDEX --
-- DROP INDEX IF EXISTS public.idx_esquema_insulinoterapia_paciente_fecha CASCADE;
CREATE INDEX idx_esquema_insulinoterapia_paciente_fecha ON public.esquema_insulinoterapia
USING btree
(
	paciente_id_paciente,
	fecha
)
WITH (FILLFACTOR = 90);
-- ddl-end --

-- object: idx_uniq_examen_uuid | type: INDEX --
-- DROP INDEX IF EXISTS public.idx_uniq_examen_uuid CASCADE;
CREATE UNIQUE INDEX idx_uniq_examen_uuid ON public.examen
USING btree
(
	uuid_examen
)
WITH (FILLFACTOR = 90);
-- ddl-end --

-- object: idx_uniq_examen_clave_objeto | type: INDEX --
-- DROP INDEX IF EXISTS public.idx_uniq_examen_clave_objeto CASCADE;
CREATE UNIQUE INDEX idx_uniq_examen_clave_objeto ON public.examen
USING btree
(
	clave_objeto
)
WITH (FILLFACTOR = 90);
-- ddl-end --

-- object: idx_examen_paciente_fecha | type: INDEX --
-- DROP INDEX IF EXISTS public.idx_examen_paciente_fecha CASCADE;
CREATE INDEX idx_examen_paciente_fecha ON public.examen
USING btree
(
	id_paciente,
	fecha_examen DESC NULLS LAST
)
WITH (FILLFACTOR = 90);
-- ddl-end --

-- object: idx_examen_cita | type: INDEX --
-- DROP INDEX IF EXISTS public.idx_examen_cita CASCADE;
CREATE INDEX idx_examen_cita ON public.examen
USING btree
(
	id_paciente,
	id_nutricionista_cita,
	fecha_hora_cita
)
WITH (FILLFACTOR = 90);
-- ddl-end --

-- object: idx_sesion_ejercicio_paciente_fecha | type: INDEX --
-- DROP INDEX IF EXISTS public.idx_sesion_ejercicio_paciente_fecha CASCADE;
CREATE INDEX idx_sesion_ejercicio_paciente_fecha ON public.sesion_ejercicio
USING btree
(
	paciente_id_paciente,
	fecha_hora DESC NULLS FIRST
)
WITH (FILLFACTOR = 90);
-- ddl-end --

-- object: idx_catalogo_mets_dominio | type: INDEX --
-- DROP INDEX IF EXISTS public.idx_catalogo_mets_dominio CASCADE;
CREATE INDEX idx_catalogo_mets_dominio ON public.catalogo_mets
USING btree
(
	dominio
)
WITH (FILLFACTOR = 90);
-- ddl-end --

-- object: idx_encuesta_sesion_paciente | type: INDEX --
-- DROP INDEX IF EXISTS public.idx_encuesta_sesion_paciente CASCADE;
CREATE INDEX idx_encuesta_sesion_paciente ON public.sesion_encuesta
USING btree
(
	id_paciente,
	fecha DESC NULLS FIRST
)
WITH (FILLFACTOR = 90);
-- ddl-end --

-- object: idx_examen_cola_cpu | type: INDEX --
-- DROP INDEX IF EXISTS public.idx_examen_cola_cpu CASCADE;
CREATE INDEX idx_examen_cola_cpu ON public.examen
USING btree
(
	id_estado_ocr,
	fecha_encolado
)
WITH (FILLFACTOR = 90)
WHERE (fecha_encolado IS NOT NULL AND eliminado = false);
-- ddl-end --

-- object: idx_examen_cola_gpu | type: INDEX --
-- DROP INDEX IF EXISTS public.idx_examen_cola_gpu CASCADE;
CREATE INDEX idx_examen_cola_gpu ON public.examen
USING btree
(
	fecha_solicitud_gpu
)
WITH (FILLFACTOR = 90)
WHERE (requiere_gpu = true AND eliminado = false);
-- ddl-end --

-- object: idx_uniq_examen_version_markdown_numero | type: INDEX --
-- DROP INDEX IF EXISTS public.idx_uniq_examen_version_markdown_numero CASCADE;
CREATE UNIQUE INDEX idx_uniq_examen_version_markdown_numero ON public.examen_version_markdown
USING btree
(
	id_examen,
	numero_version DESC NULLS FIRST
)
WITH (FILLFACTOR = 90);
-- ddl-end --

-- object: idx_catalogo_vacuna_orden | type: INDEX --
-- DROP INDEX IF EXISTS public.idx_catalogo_vacuna_orden CASCADE;
CREATE INDEX idx_catalogo_vacuna_orden ON public.catalogo_vacuna
USING btree
(
	orden
)
WITH (FILLFACTOR = 90);
-- ddl-end --

-- object: idx_catalogo_control_infantil_orden | type: INDEX --
-- DROP INDEX IF EXISTS public.idx_catalogo_control_infantil_orden CASCADE;
CREATE INDEX idx_catalogo_control_infantil_orden ON public.catalogo_control_infantil
USING btree
(
	orden
)
WITH (FILLFACTOR = 90);
-- ddl-end --

-- object: idx_catalogo_suplemento_etario_orden | type: INDEX --
-- DROP INDEX IF EXISTS public.idx_catalogo_suplemento_etario_orden CASCADE;
CREATE INDEX idx_catalogo_suplemento_etario_orden ON public.catalogo_suplemento_etario
USING btree
(
	orden
)
WITH (FILLFACTOR = 90);
-- ddl-end --

-- object: idx_laboratorio_renal_paciente_fecha | type: INDEX --
-- DROP INDEX IF EXISTS public.idx_laboratorio_renal_paciente_fecha CASCADE;
CREATE INDEX idx_laboratorio_renal_paciente_fecha ON public.laboratorio_renal
USING btree
(
	paciente_id_paciente,
	fecha DESC NULLS FIRST
)
WITH (FILLFACTOR = 90);
-- ddl-end --

-- object: idx_control_peso_dialisis_paciente_fecha | type: INDEX --
-- DROP INDEX IF EXISTS public.idx_control_peso_dialisis_paciente_fecha CASCADE;
CREATE INDEX idx_control_peso_dialisis_paciente_fecha ON public.control_peso_dialisis
USING btree
(
	paciente_id_paciente,
	fecha DESC NULLS FIRST
)
WITH (FILLFACTOR = 90);
-- ddl-end --

-- object: idx_bano_peritoneal_paciente_fecha | type: INDEX --
-- DROP INDEX IF EXISTS public.idx_bano_peritoneal_paciente_fecha CASCADE;
CREATE INDEX idx_bano_peritoneal_paciente_fecha ON public.bano_peritoneal
USING btree
(
	paciente_id_paciente,
	fecha DESC NULLS FIRST
)
WITH (FILLFACTOR = 90);
-- ddl-end --

-- object: idx_uniq_examen_resumen_version | type: INDEX --
-- DROP INDEX IF EXISTS public.idx_uniq_examen_resumen_version CASCADE;
CREATE UNIQUE INDEX idx_uniq_examen_resumen_version ON public.examen_resumen
USING btree
(
	id_version_markdown
)
WITH (FILLFACTOR = 90);
-- ddl-end --

-- object: idx_examen_resumen_cola | type: INDEX --
-- DROP INDEX IF EXISTS public.idx_examen_resumen_cola CASCADE;
CREATE INDEX idx_examen_resumen_cola ON public.examen_resumen
USING btree
(
	id_estado_resumen,
	fecha_encolado
)
WITH (FILLFACTOR = 90);
-- ddl-end --

-- object: idx_uniq_paciente_resumen_abierto | type: INDEX --
-- DROP INDEX IF EXISTS public.idx_uniq_paciente_resumen_abierto CASCADE;
CREATE UNIQUE INDEX idx_uniq_paciente_resumen_abierto ON public.paciente_resumen
USING btree
(
	id_paciente,
	id_nutricionista
)
WITH (FILLFACTOR = 90)
WHERE (estado::text = ANY (ARRAY['en_cola'::character varying, 'en_curso'::character varying]::text[]));
-- ddl-end --

-- object: idx_paciente_resumen_cola | type: INDEX --
-- DROP INDEX IF EXISTS public.idx_paciente_resumen_cola CASCADE;
CREATE INDEX idx_paciente_resumen_cola ON public.paciente_resumen
USING btree
(
	estado,
	fecha_pedido
)
WITH (FILLFACTOR = 90);
-- ddl-end --

-- object: idx_paciente_resumen_historial | type: INDEX --
-- DROP INDEX IF EXISTS public.idx_paciente_resumen_historial CASCADE;
CREATE INDEX idx_paciente_resumen_historial ON public.paciente_resumen
USING btree
(
	id_paciente,
	id_nutricionista,
	id_paciente_resumen
)
WITH (FILLFACTOR = 90);
-- ddl-end --

-- object: idx_encuesta_egs_paciente | type: INDEX --
-- DROP INDEX IF EXISTS public.idx_encuesta_egs_paciente CASCADE;
CREATE INDEX idx_encuesta_egs_paciente ON public.encuesta_global_subjetiva
USING btree
(
	id_paciente,
	fecha DESC NULLS FIRST
)
WITH (FILLFACTOR = 90);
-- ddl-end --

-- object: idx_paciente_resumen_cita | type: INDEX --
-- DROP INDEX IF EXISTS public.idx_paciente_resumen_cita CASCADE;
CREATE INDEX idx_paciente_resumen_cita ON public.paciente_resumen
USING btree
(
	id_paciente,
	id_nutricionista,
	fecha_hora_cita
)
WITH (FILLFACTOR = 90)
WHERE (fecha_hora_cita IS NOT NULL);
-- ddl-end --

-- object: idx_nutricionista_documento_nutricionista | type: INDEX --
-- DROP INDEX IF EXISTS public.idx_nutricionista_documento_nutricionista CASCADE;
CREATE INDEX idx_nutricionista_documento_nutricionista ON public.nutricionista_documento
USING btree
(
	id_nutricionista
)
WITH (FILLFACTOR = 90);
-- ddl-end --

