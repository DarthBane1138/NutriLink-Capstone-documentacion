-- object: chk_paciente_contrasena_bcrypt | type: CONSTRAINT --
-- ALTER TABLE public.paciente DROP CONSTRAINT IF EXISTS chk_paciente_contrasena_bcrypt CASCADE;
ALTER TABLE public.paciente ADD CONSTRAINT chk_paciente_contrasena_bcrypt CHECK (((contrasena)::text ~ '^\$2[aby]\$\d{2}\$.{53}$'::text));
-- ddl-end --

-- object: ck_examen_cita_completa | type: CONSTRAINT --
-- ALTER TABLE public.examen DROP CONSTRAINT IF EXISTS ck_examen_cita_completa CASCADE;
ALTER TABLE public.examen ADD CONSTRAINT ck_examen_cita_completa CHECK ((num_nonnulls(id_nutricionista_cita, fecha_hora_cita) = ANY (ARRAY[0, 2])));
-- ddl-end --

-- object: ck_examen_eliminado_coherente | type: CONSTRAINT --
-- ALTER TABLE public.examen DROP CONSTRAINT IF EXISTS ck_examen_eliminado_coherente CASCADE;
ALTER TABLE public.examen ADD CONSTRAINT ck_examen_eliminado_coherente CHECK ((((eliminado = false) AND (fecha_eliminacion IS NULL)) OR ((eliminado = true) AND (fecha_eliminacion IS NOT NULL))));
-- ddl-end --

-- object: ck_examen_tamano_positivo | type: CONSTRAINT --
-- ALTER TABLE public.examen DROP CONSTRAINT IF EXISTS ck_examen_tamano_positivo CASCADE;
ALTER TABLE public.examen ADD CONSTRAINT ck_examen_tamano_positivo CHECK (((tamano_bytes IS NULL) OR (tamano_bytes > 0)));
-- ddl-end --

-- object: ck_examen_un_solo_cargador | type: CONSTRAINT --
-- ALTER TABLE public.examen DROP CONSTRAINT IF EXISTS ck_examen_un_solo_cargador CASCADE;
ALTER TABLE public.examen ADD CONSTRAINT ck_examen_un_solo_cargador CHECK ((num_nonnulls(id_nutricionista_carga, id_paciente_carga) = 1));
-- ddl-end --

-- object: ck_examen_paciente_carga_es_el_dueno | type: CONSTRAINT --
-- ALTER TABLE public.examen DROP CONSTRAINT IF EXISTS ck_examen_paciente_carga_es_el_dueno CASCADE;
ALTER TABLE public.examen ADD CONSTRAINT ck_examen_paciente_carga_es_el_dueno CHECK (((id_paciente_carga IS NULL) OR (id_paciente_carga = id_paciente)));
-- ddl-end --

-- object: frecuencia_consumo_indice_check | type: CONSTRAINT --
-- ALTER TABLE public.frecuencia_consumo DROP CONSTRAINT IF EXISTS frecuencia_consumo_indice_check CASCADE;
ALTER TABLE public.frecuencia_consumo ADD CONSTRAINT frecuencia_consumo_indice_check CHECK (((indice >= 0) AND (indice <= 8)));
-- ddl-end --

-- object: sesion_encuesta_dieta_check | type: CONSTRAINT --
-- ALTER TABLE public.sesion_encuesta DROP CONSTRAINT IF EXISTS sesion_encuesta_dieta_check CASCADE;
ALTER TABLE public.sesion_encuesta ADD CONSTRAINT sesion_encuesta_dieta_check CHECK (((dieta)::text = ANY ((ARRAY['omnivoro'::character varying, 'vegetariano'::character varying, 'vegano'::character varying])::text[])));
-- ddl-end --

-- object: sesion_encuesta_multivitaminico_frecuencia_check | type: CONSTRAINT --
-- ALTER TABLE public.sesion_encuesta DROP CONSTRAINT IF EXISTS sesion_encuesta_multivitaminico_frecuencia_check CASCADE;
ALTER TABLE public.sesion_encuesta ADD CONSTRAINT sesion_encuesta_multivitaminico_frecuencia_check CHECK (((multivitaminico_frecuencia >= 0) AND (multivitaminico_frecuencia <= 3)));
-- ddl-end --

-- object: ck_examen_gpu_coherente | type: CONSTRAINT --
-- ALTER TABLE public.examen DROP CONSTRAINT IF EXISTS ck_examen_gpu_coherente CASCADE;
ALTER TABLE public.examen ADD CONSTRAINT ck_examen_gpu_coherente CHECK ((((requiere_gpu = false) AND (fecha_solicitud_gpu IS NULL)) OR ((requiere_gpu = true) AND (fecha_solicitud_gpu IS NOT NULL))));
-- ddl-end --

-- object: ck_examen_intentos_no_negativo | type: CONSTRAINT --
-- ALTER TABLE public.examen DROP CONSTRAINT IF EXISTS ck_examen_intentos_no_negativo CASCADE;
ALTER TABLE public.examen ADD CONSTRAINT ck_examen_intentos_no_negativo CHECK ((intentos_procesamiento >= 0));
-- ddl-end --

-- object: ck_examen_fechas_procesamiento | type: CONSTRAINT --
-- ALTER TABLE public.examen DROP CONSTRAINT IF EXISTS ck_examen_fechas_procesamiento CASCADE;
ALTER TABLE public.examen ADD CONSTRAINT ck_examen_fechas_procesamiento CHECK (((fecha_inicio_procesamiento IS NULL) OR (fecha_fin_procesamiento IS NULL) OR (fecha_fin_procesamiento >= fecha_inicio_procesamiento)));
-- ddl-end --

-- object: ck_examen_procesando_con_inicio | type: CONSTRAINT --
-- ALTER TABLE public.examen DROP CONSTRAINT IF EXISTS ck_examen_procesando_con_inicio CASCADE;
ALTER TABLE public.examen ADD CONSTRAINT ck_examen_procesando_con_inicio CHECK (((id_estado_ocr <> 4) OR (fecha_inicio_procesamiento IS NOT NULL)));
-- ddl-end --

-- object: ck_examen_provisorio_requiere_gpu | type: CONSTRAINT --
-- ALTER TABLE public.examen DROP CONSTRAINT IF EXISTS ck_examen_provisorio_requiere_gpu CASCADE;
ALTER TABLE public.examen ADD CONSTRAINT ck_examen_provisorio_requiere_gpu CHECK (((id_estado_ocr <> 5) OR (requiere_gpu = true)));
-- ddl-end --

-- object: ck_examen_version_markdown_tipo_documento | type: CONSTRAINT --
-- ALTER TABLE public.examen_version_markdown DROP CONSTRAINT IF EXISTS ck_examen_version_markdown_tipo_documento CASCADE;
ALTER TABLE public.examen_version_markdown ADD CONSTRAINT ck_examen_version_markdown_tipo_documento CHECK (((tipo_documento)::text = ANY ((ARRAY['A'::character varying, 'B'::character varying, 'C'::character varying, 'D1'::character varying, 'D2'::character varying])::text[])));
-- ddl-end --

-- object: ck_examen_version_markdown_ruta | type: CONSTRAINT --
-- ALTER TABLE public.examen_version_markdown DROP CONSTRAINT IF EXISTS ck_examen_version_markdown_ruta CASCADE;
ALTER TABLE public.examen_version_markdown ADD CONSTRAINT ck_examen_version_markdown_ruta CHECK (((ruta)::text = ANY ((ARRAY['algoritmo_a'::character varying, 'docling_cpu'::character varying, 'vlm_gpu'::character varying])::text[])));
-- ddl-end --

-- object: ck_examen_version_markdown_calidad_rango | type: CONSTRAINT --
-- ALTER TABLE public.examen_version_markdown DROP CONSTRAINT IF EXISTS ck_examen_version_markdown_calidad_rango CASCADE;
ALTER TABLE public.examen_version_markdown ADD CONSTRAINT ck_examen_version_markdown_calidad_rango CHECK (((calidad IS NULL) OR ((calidad >= (0)::numeric) AND (calidad <= (1)::numeric))));
-- ddl-end --

-- object: ck_examen_version_markdown_numero_positivo | type: CONSTRAINT --
-- ALTER TABLE public.examen_version_markdown DROP CONSTRAINT IF EXISTS ck_examen_version_markdown_numero_positivo CASCADE;
ALTER TABLE public.examen_version_markdown ADD CONSTRAINT ck_examen_version_markdown_numero_positivo CHECK ((numero_version >= 1));
-- ddl-end --

-- object: ck_examen_version_markdown_contenido_no_vacio | type: CONSTRAINT --
-- ALTER TABLE public.examen_version_markdown DROP CONSTRAINT IF EXISTS ck_examen_version_markdown_contenido_no_vacio CASCADE;
ALTER TABLE public.examen_version_markdown ADD CONSTRAINT ck_examen_version_markdown_contenido_no_vacio CHECK ((length(btrim(contenido_markdown)) > 0));
-- ddl-end --

-- object: ck_examen_configuracion_fila_unica | type: CONSTRAINT --
-- ALTER TABLE public.examen_configuracion DROP CONSTRAINT IF EXISTS ck_examen_configuracion_fila_unica CASCADE;
ALTER TABLE public.examen_configuracion ADD CONSTRAINT ck_examen_configuracion_fila_unica CHECK ((id_configuracion = 1));
-- ddl-end --

-- object: ck_antropometria_posicion_talla | type: CONSTRAINT --
-- ALTER TABLE public.antropometria DROP CONSTRAINT IF EXISTS ck_antropometria_posicion_talla CASCADE;
ALTER TABLE public.antropometria ADD CONSTRAINT ck_antropometria_posicion_talla CHECK (((posicion_talla IS NULL) OR ((posicion_talla)::text = ANY ((ARRAY['decubito'::character varying, 'bipedo'::character varying])::text[]))));
-- ddl-end --

-- object: ck_calculo_antropometria_referente | type: CONSTRAINT --
-- ALTER TABLE public.calculo_antropometria DROP CONSTRAINT IF EXISTS ck_calculo_antropometria_referente CASCADE;
ALTER TABLE public.calculo_antropometria ADD CONSTRAINT ck_calculo_antropometria_referente CHECK (((referente IS NULL) OR ((referente)::text = ANY ((ARRAY['oms_2006'::character varying, 'oms_2007'::character varying, 'cdc_nchs'::character varying])::text[]))));
-- ddl-end --

-- object: ck_calculo_antropometria_clasif_cintura | type: CONSTRAINT --
-- ALTER TABLE public.calculo_antropometria DROP CONSTRAINT IF EXISTS ck_calculo_antropometria_clasif_cintura CASCADE;
ALTER TABLE public.calculo_antropometria ADD CONSTRAINT ck_calculo_antropometria_clasif_cintura CHECK (((clasif_cintura IS NULL) OR ((clasif_cintura)::text = ANY ((ARRAY['normal'::character varying, 'riesgo'::character varying, 'obesidad_abdominal'::character varying])::text[]))));
-- ddl-end --

-- object: ck_perfil_pediatrico_eg | type: CONSTRAINT --
-- ALTER TABLE public.perfil_pediatrico DROP CONSTRAINT IF EXISTS ck_perfil_pediatrico_eg CASCADE;
ALTER TABLE public.perfil_pediatrico ADD CONSTRAINT ck_perfil_pediatrico_eg CHECK (((edad_gestacional_sem IS NULL) OR ((edad_gestacional_sem >= (22)::numeric) AND (edad_gestacional_sem <= (44)::numeric))));
-- ddl-end --

-- object: ck_maduracion_puberal_clasif | type: CONSTRAINT --
-- ALTER TABLE public.maduracion_puberal DROP CONSTRAINT IF EXISTS ck_maduracion_puberal_clasif CASCADE;
ALTER TABLE public.maduracion_puberal ADD CONSTRAINT ck_maduracion_puberal_clasif CHECK (((clasif_madurador IS NULL) OR ((clasif_madurador)::text = ANY ((ARRAY['normal'::character varying, 'temprano'::character varying, 'precoz'::character varying, 'tardio'::character varying, 'retrasado'::character varying])::text[]))));
-- ddl-end --

-- object: ck_catalogo_kcal_edad_dominio | type: CONSTRAINT --
-- ALTER TABLE public.catalogo_kcal_edad DROP CONSTRAINT IF EXISTS ck_catalogo_kcal_edad_dominio CASCADE;
ALTER TABLE public.catalogo_kcal_edad ADD CONSTRAINT ck_catalogo_kcal_edad_dominio CHECK (((sexo = ANY (ARRAY['M'::bpchar, 'F'::bpchar])) AND ((actividad)::text = ANY ((ARRAY['leve'::character varying, 'moderada'::character varying, 'intensa'::character varying])::text[])) AND (edad_hasta_meses > edad_desde_meses) AND (kcal_kg > (0)::numeric)));
-- ddl-end --

-- object: ck_catalogo_micro_pediatria_dominio | type: CONSTRAINT --
-- ALTER TABLE public.catalogo_micro_pediatria DROP CONSTRAINT IF EXISTS ck_catalogo_micro_pediatria_dominio CASCADE;
ALTER TABLE public.catalogo_micro_pediatria ADD CONSTRAINT ck_catalogo_micro_pediatria_dominio CHECK (((sexo = ANY (ARRAY['A'::bpchar, 'M'::bpchar, 'F'::bpchar])) AND ((tramo)::text = ANY ((ARRAY['0_6m'::character varying, '7_12m'::character varying, '1_3a'::character varying, '4_8a'::character varying, '9_13a'::character varying, '14_18a'::character varying, 'embarazo'::character varying])::text[]))));
-- ddl-end --

-- object: ck_catalogo_proteina_segura_dominio | type: CONSTRAINT --
-- ALTER TABLE public.catalogo_proteina_segura DROP CONSTRAINT IF EXISTS ck_catalogo_proteina_segura_dominio CASCADE;
ALTER TABLE public.catalogo_proteina_segura ADD CONSTRAINT ck_catalogo_proteina_segura_dominio CHECK (((sexo = ANY (ARRAY['A'::bpchar, 'M'::bpchar, 'F'::bpchar])) AND (edad_hasta_meses > edad_desde_meses) AND (g_kg > (0)::numeric)));
-- ddl-end --

-- object: ck_catalogo_ganancia_gestacional_en | type: CONSTRAINT --
-- ALTER TABLE public.catalogo_ganancia_gestacional DROP CONSTRAINT IF EXISTS ck_catalogo_ganancia_gestacional_en CASCADE;
ALTER TABLE public.catalogo_ganancia_gestacional ADD CONSTRAINT ck_catalogo_ganancia_gestacional_en CHECK (((en_inicial)::text = ANY ((ARRAY['bajo_peso'::character varying, 'normal'::character varying, 'sobrepeso'::character varying, 'obesidad'::character varying])::text[])));
-- ddl-end --

-- object: ck_calculos_pediatria_dominio | type: CONSTRAINT --
-- ALTER TABLE public.calculos_pediatria DROP CONSTRAINT IF EXISTS ck_calculos_pediatria_dominio CASCADE;
ALTER TABLE public.calculos_pediatria ADD CONSTRAINT ck_calculos_pediatria_dominio CHECK ((((grupo_etario)::text = ANY ((ARRAY['recien_nacido'::character varying, 'lactante_menor'::character varying, 'lactante_mayor'::character varying, 'preescolar_menor'::character varying, 'preescolar_mayor'::character varying, 'escolar'::character varying, 'adolescente'::character varying])::text[])) AND ((metodo_energia)::text = ANY ((ARRAY['kcal_kg'::character varying, 'butte'::character varying, 'fao_polinomio'::character varying, 'schofield'::character varying])::text[])) AND ((tipo_peso)::text = ANY ((ARRAY['real'::character varying, 'ideal_edad'::character varying, 'ideal_talla'::character varying])::text[])) AND ((actividad)::text = ANY ((ARRAY['leve'::character varying, 'moderada'::character varying, 'vigorosa'::character varying])::text[])) AND ((tipo_alimentacion IS NULL) OR ((tipo_alimentacion)::text = ANY ((ARRAY['lme'::character varying, 'formula'::character varying, 'mixta'::character varying, 'familiar'::character varying])::text[])))));
-- ddl-end --

-- object: ck_prescripcion_formula_tipo | type: CONSTRAINT --
-- ALTER TABLE public.prescripcion_formula DROP CONSTRAINT IF EXISTS ck_prescripcion_formula_tipo CASCADE;
ALTER TABLE public.prescripcion_formula ADD CONSTRAINT ck_prescripcion_formula_tipo CHECK (((tipo_formula)::text = ANY ((ARRAY['inicio'::character varying, 'continuacion'::character varying, 'lpf'::character varying, 'purita_cereal'::character varying, 'especial'::character varying])::text[])));
-- ddl-end --

-- object: ck_catalogo_incremento_oms_dominio | type: CONSTRAINT --
-- ALTER TABLE public.catalogo_incremento_oms DROP CONSTRAINT IF EXISTS ck_catalogo_incremento_oms_dominio CASCADE;
ALTER TABLE public.catalogo_incremento_oms ADD CONSTRAINT ck_catalogo_incremento_oms_dominio CHECK (((sexo = ANY (ARRAY['M'::bpchar, 'F'::bpchar])) AND ((mes >= 1) AND (mes <= 12))));
-- ddl-end --

-- object: ck_maduracion_puberal_estadios | type: CONSTRAINT --
-- ALTER TABLE public.maduracion_puberal DROP CONSTRAINT IF EXISTS ck_maduracion_puberal_estadios CASCADE;
ALTER TABLE public.maduracion_puberal ADD CONSTRAINT ck_maduracion_puberal_estadios CHECK ((((estadio_mama IS NULL) OR ((estadio_mama >= 1) AND (estadio_mama <= 5))) AND ((estadio_genital IS NULL) OR ((estadio_genital >= 1) AND (estadio_genital <= 5))) AND ((estadio_vello IS NULL) OR ((estadio_vello >= 1) AND (estadio_vello <= 5))) AND ((grado_tanner IS NULL) OR ((grado_tanner >= 1) AND (grado_tanner <= 5)))));
-- ddl-end --

-- object: mensaje_emisor_check | type: CONSTRAINT --
-- ALTER TABLE public.mensaje DROP CONSTRAINT IF EXISTS mensaje_emisor_check CASCADE;
ALTER TABLE public.mensaje ADD CONSTRAINT mensaje_emisor_check CHECK (((emisor)::text = ANY ((ARRAY['nutricionista'::character varying, 'paciente'::character varying])::text[])));
-- ddl-end --

-- object: ck_perfil_renal_dominio | type: CONSTRAINT --
-- ALTER TABLE public.perfil_renal DROP CONSTRAINT IF EXISTS ck_perfil_renal_dominio CASCADE;
ALTER TABLE public.perfil_renal ADD CONSTRAINT ck_perfil_renal_dominio CHECK ((((estadio_kdigo >= 1) AND (estadio_kdigo <= 5)) AND ((modalidad_tratamiento)::text = ANY ((ARRAY['predialisis'::character varying, 'hemodialisis'::character varying, 'peritoneodialisis'::character varying, 'trasplante'::character varying])::text[])) AND ((sesiones_hd_semana IS NULL) OR ((sesiones_hd_semana >= 1) AND (sesiones_hd_semana <= 7))) AND ((peso_seco_kg IS NULL) OR (peso_seco_kg > (0)::numeric)) AND ((diuresis_residual_ml_dia IS NULL) OR (diuresis_residual_ml_dia >= 0))));
-- ddl-end --

-- object: ck_laboratorio_renal_positivos | type: CONSTRAINT --
-- ALTER TABLE public.laboratorio_renal DROP CONSTRAINT IF EXISTS ck_laboratorio_renal_positivos CASCADE;
ALTER TABLE public.laboratorio_renal ADD CONSTRAINT ck_laboratorio_renal_positivos CHECK ((((creatinina_mg_dl IS NULL) OR (creatinina_mg_dl > (0)::numeric)) AND ((egfr_ml_min IS NULL) OR (egfr_ml_min > (0)::numeric)) AND ((albumina_g_dl IS NULL) OR (albumina_g_dl > (0)::numeric)) AND ((potasio_meq_l IS NULL) OR (potasio_meq_l > (0)::numeric)) AND ((fosforo_mg_dl IS NULL) OR (fosforo_mg_dl > (0)::numeric)) AND ((hemoglobina_g_dl IS NULL) OR (hemoglobina_g_dl > (0)::numeric)) AND ((hba1c_pct IS NULL) OR (hba1c_pct > (0)::numeric))));
-- ddl-end --

-- object: ck_control_peso_dialisis_dominio | type: CONSTRAINT --
-- ALTER TABLE public.control_peso_dialisis DROP CONSTRAINT IF EXISTS ck_control_peso_dialisis_dominio CASCADE;
ALTER TABLE public.control_peso_dialisis ADD CONSTRAINT ck_control_peso_dialisis_dominio CHECK ((((peso_pre_hd_kg IS NULL) OR (peso_pre_hd_kg > (0)::numeric)) AND ((peso_post_hd_kg IS NULL) OR (peso_post_hd_kg > (0)::numeric)) AND ((peso_seco_kg IS NULL) OR (peso_seco_kg > (0)::numeric)) AND ((adherencia_liquidos IS NULL) OR ((adherencia_liquidos)::text = ANY ((ARRAY['normal'::character varying, 'exceso'::character varying, 'bajo'::character varying])::text[])))));
-- ddl-end --

-- object: ck_bano_peritoneal_dominio | type: CONSTRAINT --
-- ALTER TABLE public.bano_peritoneal DROP CONSTRAINT IF EXISTS ck_bano_peritoneal_dominio CASCADE;
ALTER TABLE public.bano_peritoneal ADD CONSTRAINT ck_bano_peritoneal_dominio CHECK (((orden >= 1) AND (volumen_ml > 0) AND (dextrosa_pct > (0)::numeric) AND (glucosa_bano_g >= (0)::numeric) AND ((tipo_bano)::text = ANY ((ARRAY['dpca'::character varying, 'dpcc'::character varying])::text[]))));
-- ddl-end --

-- object: ck_alimento_fosforo_no_negativo | type: CONSTRAINT --
-- ALTER TABLE public.alimento DROP CONSTRAINT IF EXISTS ck_alimento_fosforo_no_negativo CASCADE;
ALTER TABLE public.alimento ADD CONSTRAINT ck_alimento_fosforo_no_negativo CHECK (((fosforo_mg IS NULL) OR (fosforo_mg >= (0)::numeric)));
-- ddl-end --

-- object: ck_examen_resumen_texto_solo_listo | type: CONSTRAINT --
-- ALTER TABLE public.examen_resumen DROP CONSTRAINT IF EXISTS ck_examen_resumen_texto_solo_listo CASCADE;
ALTER TABLE public.examen_resumen ADD CONSTRAINT ck_examen_resumen_texto_solo_listo CHECK ((((id_estado_resumen = 3) AND (texto IS NOT NULL)) OR ((id_estado_resumen <> 3) AND (texto IS NULL))));
-- ddl-end --

-- object: ck_examen_resumen_listo_completo | type: CONSTRAINT --
-- ALTER TABLE public.examen_resumen DROP CONSTRAINT IF EXISTS ck_examen_resumen_listo_completo CASCADE;
ALTER TABLE public.examen_resumen ADD CONSTRAINT ck_examen_resumen_listo_completo CHECK (((id_estado_resumen <> 3) OR ((modelo IS NOT NULL) AND (version_prompt IS NOT NULL) AND (fecha_inicio IS NOT NULL) AND (fecha_fin IS NOT NULL) AND (codigo_falla IS NULL))));
-- ddl-end --

-- object: ck_examen_resumen_fallido_con_motivo | type: CONSTRAINT --
-- ALTER TABLE public.examen_resumen DROP CONSTRAINT IF EXISTS ck_examen_resumen_fallido_con_motivo CASCADE;
ALTER TABLE public.examen_resumen ADD CONSTRAINT ck_examen_resumen_fallido_con_motivo CHECK (((id_estado_resumen <> 4) OR ((codigo_falla IS NOT NULL) AND (fecha_fin IS NOT NULL))));
-- ddl-end --

-- object: ck_examen_resumen_falla_completa | type: CONSTRAINT --
-- ALTER TABLE public.examen_resumen DROP CONSTRAINT IF EXISTS ck_examen_resumen_falla_completa CASCADE;
ALTER TABLE public.examen_resumen ADD CONSTRAINT ck_examen_resumen_falla_completa CHECK ((num_nonnulls(codigo_falla, mensaje_falla) = ANY (ARRAY[0, 2])));
-- ddl-end --

-- object: ck_examen_resumen_codigo_falla_formato | type: CONSTRAINT --
-- ALTER TABLE public.examen_resumen DROP CONSTRAINT IF EXISTS ck_examen_resumen_codigo_falla_formato CASCADE;
ALTER TABLE public.examen_resumen ADD CONSTRAINT ck_examen_resumen_codigo_falla_formato CHECK (((codigo_falla IS NULL) OR ((codigo_falla)::text ~ '^[a-z][a-z0-9_]*$'::text)));
-- ddl-end --

-- object: ck_examen_resumen_mensaje_falla_largo | type: CONSTRAINT --
-- ALTER TABLE public.examen_resumen DROP CONSTRAINT IF EXISTS ck_examen_resumen_mensaje_falla_largo CASCADE;
ALTER TABLE public.examen_resumen ADD CONSTRAINT ck_examen_resumen_mensaje_falla_largo CHECK (((mensaje_falla IS NULL) OR ((mensaje_falla ~ '[^[:space:]]'::text) AND (char_length(mensaje_falla) <= 300))));
-- ddl-end --

-- object: ck_examen_resumen_en_curso_con_inicio | type: CONSTRAINT --
-- ALTER TABLE public.examen_resumen DROP CONSTRAINT IF EXISTS ck_examen_resumen_en_curso_con_inicio CASCADE;
ALTER TABLE public.examen_resumen ADD CONSTRAINT ck_examen_resumen_en_curso_con_inicio CHECK (((id_estado_resumen <> 2) OR ((fecha_inicio IS NOT NULL) AND (fecha_fin IS NULL) AND (intentos >= 1))));
-- ddl-end --

-- object: ck_examen_resumen_fechas | type: CONSTRAINT --
-- ALTER TABLE public.examen_resumen DROP CONSTRAINT IF EXISTS ck_examen_resumen_fechas CASCADE;
ALTER TABLE public.examen_resumen ADD CONSTRAINT ck_examen_resumen_fechas CHECK (((fecha_inicio IS NULL) OR (fecha_fin IS NULL) OR (fecha_fin >= fecha_inicio)));
-- ddl-end --

-- object: ck_examen_resumen_intentos_no_negativo | type: CONSTRAINT --
-- ALTER TABLE public.examen_resumen DROP CONSTRAINT IF EXISTS ck_examen_resumen_intentos_no_negativo CASCADE;
ALTER TABLE public.examen_resumen ADD CONSTRAINT ck_examen_resumen_intentos_no_negativo CHECK ((intentos >= 0));
-- ddl-end --

-- object: ck_calculo_antropometria_clasif_cintura_talla | type: CONSTRAINT --
-- ALTER TABLE public.calculo_antropometria DROP CONSTRAINT IF EXISTS ck_calculo_antropometria_clasif_cintura_talla CASCADE;
ALTER TABLE public.calculo_antropometria ADD CONSTRAINT ck_calculo_antropometria_clasif_cintura_talla CHECK (((clasif_cintura_talla IS NULL) OR ((clasif_cintura_talla)::text = ANY (ARRAY[('normal'::character varying)::text, ('riesgo_cardiometabolico'::character varying)::text]))));
-- ddl-end --

-- object: ck_perfil_pediatrico_rn | type: CONSTRAINT --
-- ALTER TABLE public.perfil_pediatrico DROP CONSTRAINT IF EXISTS ck_perfil_pediatrico_rn CASCADE;
ALTER TABLE public.perfil_pediatrico ADD CONSTRAINT ck_perfil_pediatrico_rn CHECK ((((clasif_eg IS NULL) OR ((clasif_eg)::text = ANY (ARRAY[('pretermino'::character varying)::text, ('termino'::character varying)::text, ('postermino'::character varying)::text]))) AND ((clasif_peso_eg IS NULL) OR ((clasif_peso_eg)::text = ANY (ARRAY[('peg'::character varying)::text, ('aeg'::character varying)::text, ('geg'::character varying)::text]))) AND ((subtipo_peg IS NULL) OR ((subtipo_peg)::text = ANY (ARRAY[('severo'::character varying)::text, ('leve_moderado'::character varying)::text]))) AND ((clasif_peso_nacimiento IS NULL) OR ((clasif_peso_nacimiento)::text = ANY (ARRAY[('macrosomico'::character varying)::text, ('normal'::character varying)::text, ('insuficiente'::character varying)::text, ('bajo'::character varying)::text, ('muy_bajo'::character varying)::text, ('extremo_bajo'::character varying)::text]))) AND ((clasif_talla_rn IS NULL) OR ((clasif_talla_rn)::text = ANY (ARRAY[('baja'::character varying)::text, ('normal'::character varying)::text, ('alta'::character varying)::text]))) AND ((clasif_pc_rn IS NULL) OR ((clasif_pc_rn)::text = ANY (ARRAY[('bajo'::character varying)::text, ('normal'::character varying)::text, ('alto'::character varying)::text]))) AND ((rciu IS NULL) OR ((rciu)::text = ANY (ARRAY[('asimetrico'::character varying)::text, ('simetrico'::character varying)::text])))));
-- ddl-end --

-- object: ck_catalogo_cintura_pediatria_dominio | type: CONSTRAINT --
-- ALTER TABLE public.catalogo_cintura_pediatria DROP CONSTRAINT IF EXISTS ck_catalogo_cintura_pediatria_dominio CASCADE;
ALTER TABLE public.catalogo_cintura_pediatria ADD CONSTRAINT ck_catalogo_cintura_pediatria_dominio CHECK (((sexo = ANY (ARRAY['M'::bpchar, 'F'::bpchar])) AND ((edad_anios >= 5) AND (edad_anios <= 18)) AND (p10 <= p25) AND (p25 <= p50) AND (p50 <= p75) AND (p75 <= p90)));
-- ddl-end --

-- object: ck_catalogo_rn_alarcon_dominio | type: CONSTRAINT --
-- ALTER TABLE public.catalogo_rn_alarcon DROP CONSTRAINT IF EXISTS ck_catalogo_rn_alarcon_dominio CASCADE;
ALTER TABLE public.catalogo_rn_alarcon ADD CONSTRAINT ck_catalogo_rn_alarcon_dominio CHECK (((edad_gestacional_sem >= 24) AND (edad_gestacional_sem <= 42) AND (peso_p3 <= peso_p10) AND (peso_p10 <= peso_p90) AND (talla_p10 <= talla_p90) AND (pc_p10 <= pc_p90)));
-- ddl-end --

-- object: ck_lms_oms_dominio | type: CONSTRAINT --
-- ALTER TABLE public.lms_oms DROP CONSTRAINT IF EXISTS ck_lms_oms_dominio CASCADE;
ALTER TABLE public.lms_oms ADD CONSTRAINT ck_lms_oms_dominio CHECK ((((referente)::text = ANY (ARRAY['oms_2006'::text, 'oms_2007'::text])) AND ((indicador)::text = ANY (ARRAY['pe'::text, 'te'::text, 'pl'::text, 'pt'::text, 'imc'::text, 'pc'::text])) AND ((sexo)::text = ANY (ARRAY['M'::text, 'F'::text])) AND (s <> (0)::numeric)));
-- ddl-end --

-- object: ck_paciente_tipo_alimentacion | type: CONSTRAINT --
-- ALTER TABLE public.paciente DROP CONSTRAINT IF EXISTS ck_paciente_tipo_alimentacion CASCADE;
ALTER TABLE public.paciente ADD CONSTRAINT ck_paciente_tipo_alimentacion CHECK (((tipo_alimentacion IS NULL) OR ((tipo_alimentacion)::text = ANY (ARRAY['lme'::text, 'formula'::text, 'mixta'::text, 'familiar'::text]))));
-- ddl-end --

-- object: ck_historial_clinico_tipo_alimentacion | type: CONSTRAINT --
-- ALTER TABLE public.historial_clinico DROP CONSTRAINT IF EXISTS ck_historial_clinico_tipo_alimentacion CASCADE;
ALTER TABLE public.historial_clinico ADD CONSTRAINT ck_historial_clinico_tipo_alimentacion CHECK (((tipo_alimentacion IS NULL) OR ((tipo_alimentacion)::text = ANY (ARRAY['lme'::text, 'formula'::text, 'mixta'::text, 'familiar'::text]))));
-- ddl-end --

-- object: ck_calculo_antropometria_dni | type: CONSTRAINT --
-- ALTER TABLE public.calculo_antropometria DROP CONSTRAINT IF EXISTS ck_calculo_antropometria_dni CASCADE;
ALTER TABLE public.calculo_antropometria ADD CONSTRAINT ck_calculo_antropometria_dni CHECK (((dni IS NULL) OR ((dni)::text = ANY (ARRAY[('eutrofia'::character varying)::text, ('riesgo_desnutricion'::character varying)::text, ('desnutricion'::character varying)::text, ('sobrepeso'::character varying)::text, ('obesidad'::character varying)::text, ('obesidad_severa'::character varying)::text, ('sobrepeso_obesidad'::character varying)::text, ('desnutricion_aguda'::character varying)::text, ('desnutricion_cronica_compensada'::character varying)::text, ('desnutricion_cronica_descompensada'::character varying)::text]))));
-- ddl-end --

-- object: ck_calculo_antropometria_clasif_peso_edad | type: CONSTRAINT --
-- ALTER TABLE public.calculo_antropometria DROP CONSTRAINT IF EXISTS ck_calculo_antropometria_clasif_peso_edad CASCADE;
ALTER TABLE public.calculo_antropometria ADD CONSTRAINT ck_calculo_antropometria_clasif_peso_edad CHECK (((clasif_peso_edad IS NULL) OR ((clasif_peso_edad)::text = ANY (ARRAY[('bajo_peso'::character varying)::text, ('normal'::character varying)::text, ('sobrepeso_obesidad'::character varying)::text, ('desnutricion'::character varying)::text, ('riesgo_desnutricion'::character varying)::text, ('eutrofia'::character varying)::text]))));
-- ddl-end --

-- object: ck_calculo_antropometria_clasif_peso_talla | type: CONSTRAINT --
-- ALTER TABLE public.calculo_antropometria DROP CONSTRAINT IF EXISTS ck_calculo_antropometria_clasif_peso_talla CASCADE;
ALTER TABLE public.calculo_antropometria ADD CONSTRAINT ck_calculo_antropometria_clasif_peso_talla CHECK (((clasif_peso_talla IS NULL) OR ((clasif_peso_talla)::text = ANY (ARRAY[('bajo_peso'::character varying)::text, ('normal'::character varying)::text, ('sobrepeso_obesidad'::character varying)::text, ('desnutricion'::character varying)::text, ('riesgo_desnutricion'::character varying)::text, ('eutrofia'::character varying)::text, ('sobrepeso'::character varying)::text, ('obesidad'::character varying)::text]))));
-- ddl-end --

-- object: ck_examen_resumen_texto_largo | type: CONSTRAINT --
-- ALTER TABLE public.examen_resumen DROP CONSTRAINT IF EXISTS ck_examen_resumen_texto_largo CASCADE;
ALTER TABLE public.examen_resumen ADD CONSTRAINT ck_examen_resumen_texto_largo CHECK (((texto IS NULL) OR ((texto ~ '[^[:space:]]'::text) AND (char_length(texto) <= 1500))));
-- ddl-end --

-- object: ck_paciente_resumen_estado | type: CONSTRAINT --
-- ALTER TABLE public.paciente_resumen DROP CONSTRAINT IF EXISTS ck_paciente_resumen_estado CASCADE;
ALTER TABLE public.paciente_resumen ADD CONSTRAINT ck_paciente_resumen_estado CHECK (((estado)::text = ANY ((ARRAY['en_cola'::character varying, 'en_curso'::character varying, 'listo'::character varying, 'fallido'::character varying])::text[])));
-- ddl-end --

-- object: ck_paciente_resumen_fechas_por_estado | type: CONSTRAINT --
-- ALTER TABLE public.paciente_resumen DROP CONSTRAINT IF EXISTS ck_paciente_resumen_fechas_por_estado CASCADE;
ALTER TABLE public.paciente_resumen ADD CONSTRAINT ck_paciente_resumen_fechas_por_estado CHECK (((((estado)::text = 'en_cola'::text) AND (fecha_inicio IS NULL) AND (fecha_fin IS NULL)) OR (((estado)::text = 'en_curso'::text) AND (fecha_inicio IS NOT NULL) AND (fecha_fin IS NULL)) OR (((estado)::text = ANY ((ARRAY['listo'::character varying, 'fallido'::character varying])::text[])) AND (fecha_inicio IS NOT NULL) AND (fecha_fin IS NOT NULL))));
-- ddl-end --

-- object: ck_paciente_resumen_fechas_orden | type: CONSTRAINT --
-- ALTER TABLE public.paciente_resumen DROP CONSTRAINT IF EXISTS ck_paciente_resumen_fechas_orden CASCADE;
ALTER TABLE public.paciente_resumen ADD CONSTRAINT ck_paciente_resumen_fechas_orden CHECK (((fecha_inicio IS NULL) OR (fecha_fin IS NULL) OR (fecha_fin >= fecha_inicio)));
-- ddl-end --

-- object: ck_paciente_resumen_texto_solo_listo | type: CONSTRAINT --
-- ALTER TABLE public.paciente_resumen DROP CONSTRAINT IF EXISTS ck_paciente_resumen_texto_solo_listo CASCADE;
ALTER TABLE public.paciente_resumen ADD CONSTRAINT ck_paciente_resumen_texto_solo_listo CHECK (((((estado)::text = 'listo'::text) AND (texto IS NOT NULL)) OR (((estado)::text <> 'listo'::text) AND (texto IS NULL))));
-- ddl-end --

-- object: ck_paciente_resumen_texto_largo | type: CONSTRAINT --
-- ALTER TABLE public.paciente_resumen DROP CONSTRAINT IF EXISTS ck_paciente_resumen_texto_largo CASCADE;
ALTER TABLE public.paciente_resumen ADD CONSTRAINT ck_paciente_resumen_texto_largo CHECK (((texto IS NULL) OR ((texto ~ '[^[:space:]]'::text) AND (char_length(texto) <= 1500))));
-- ddl-end --

-- object: ck_paciente_resumen_listo_con_modelo | type: CONSTRAINT --
-- ALTER TABLE public.paciente_resumen DROP CONSTRAINT IF EXISTS ck_paciente_resumen_listo_con_modelo CASCADE;
ALTER TABLE public.paciente_resumen ADD CONSTRAINT ck_paciente_resumen_listo_con_modelo CHECK ((((estado)::text <> 'listo'::text) OR ((modelo IS NOT NULL) AND (version_prompt IS NOT NULL))));
-- ddl-end --

-- object: ck_paciente_resumen_falla_solo_fallido | type: CONSTRAINT --
-- ALTER TABLE public.paciente_resumen DROP CONSTRAINT IF EXISTS ck_paciente_resumen_falla_solo_fallido CASCADE;
ALTER TABLE public.paciente_resumen ADD CONSTRAINT ck_paciente_resumen_falla_solo_fallido CHECK (((((estado)::text = 'fallido'::text) AND (codigo_falla IS NOT NULL)) OR (((estado)::text <> 'fallido'::text) AND (codigo_falla IS NULL))));
-- ddl-end --

-- object: ck_paciente_resumen_falla_completa | type: CONSTRAINT --
-- ALTER TABLE public.paciente_resumen DROP CONSTRAINT IF EXISTS ck_paciente_resumen_falla_completa CASCADE;
ALTER TABLE public.paciente_resumen ADD CONSTRAINT ck_paciente_resumen_falla_completa CHECK ((num_nonnulls(codigo_falla, mensaje_falla) = ANY (ARRAY[0, 2])));
-- ddl-end --

-- object: ck_paciente_resumen_codigo_falla_formato | type: CONSTRAINT --
-- ALTER TABLE public.paciente_resumen DROP CONSTRAINT IF EXISTS ck_paciente_resumen_codigo_falla_formato CASCADE;
ALTER TABLE public.paciente_resumen ADD CONSTRAINT ck_paciente_resumen_codigo_falla_formato CHECK (((codigo_falla IS NULL) OR ((codigo_falla)::text ~ '^[a-z][a-z0-9_]*$'::text)));
-- ddl-end --

-- object: ck_paciente_resumen_mensaje_falla_largo | type: CONSTRAINT --
-- ALTER TABLE public.paciente_resumen DROP CONSTRAINT IF EXISTS ck_paciente_resumen_mensaje_falla_largo CASCADE;
ALTER TABLE public.paciente_resumen ADD CONSTRAINT ck_paciente_resumen_mensaje_falla_largo CHECK (((mensaje_falla IS NULL) OR ((mensaje_falla ~ '[^[:space:]]'::text) AND (char_length(mensaje_falla) <= 300))));
-- ddl-end --

-- object: encuesta_global_subjetiva_tipo_check | type: CONSTRAINT --
-- ALTER TABLE public.encuesta_global_subjetiva DROP CONSTRAINT IF EXISTS encuesta_global_subjetiva_tipo_check CASCADE;
ALTER TABLE public.encuesta_global_subjetiva ADD CONSTRAINT encuesta_global_subjetiva_tipo_check CHECK (((tipo)::text = ANY (ARRAY[('hospitalizado'::character varying)::text, ('hemodialisis'::character varying)::text, ('predialisis'::character varying)::text])));
-- ddl-end --

-- object: encuesta_global_subjetiva_puntaje_check | type: CONSTRAINT --
-- ALTER TABLE public.encuesta_global_subjetiva DROP CONSTRAINT IF EXISTS encuesta_global_subjetiva_puntaje_check CASCADE;
ALTER TABLE public.encuesta_global_subjetiva ADD CONSTRAINT encuesta_global_subjetiva_puntaje_check CHECK (((((tipo)::text = 'hemodialisis'::text) AND (puntaje >= 8) AND (puntaje <= 40)) OR (((tipo)::text <> 'hemodialisis'::text) AND (puntaje IS NULL))));
-- ddl-end --

-- object: chk_estado_verificacion | type: CONSTRAINT --
-- ALTER TABLE public.nutricionista DROP CONSTRAINT IF EXISTS chk_estado_verificacion CASCADE;
ALTER TABLE public.nutricionista ADD CONSTRAINT chk_estado_verificacion CHECK (((estado_verificacion)::text = ANY ((ARRAY['pendiente'::character varying, 'aprobado'::character varying, 'rechazado'::character varying])::text[])));
-- ddl-end --

