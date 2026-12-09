-- object: public.alimento | type: TABLE --
-- DROP TABLE IF EXISTS public.alimento CASCADE;
CREATE TABLE public.alimento (
	id_alimento integer NOT NULL DEFAULT nextval('public.alimento_id_alimento_seq'::regclass),
	nombre_alimento character varying(60) NOT NULL,
	medida character varying(50) NOT NULL,
	masa numeric(7,2) NOT NULL,
	numero_medida numeric(5,2) NOT NULL,
	kcal numeric NOT NULL,
	proteinas_gr numeric NOT NULL,
	carbohidratos_gr numeric NOT NULL,
	lipidos_gr numeric NOT NULL,
	n3_gr numeric,
	vit_a_mcg numeric,
	vit_b12_mcg numeric,
	calcio_mg numeric,
	hierro_mg numeric,
	selenio_mcg numeric,
	zinc_mg numeric,
	potasio_mg numeric,
	sodio_mg numeric,
	id_grupo_alimenticio integer NOT NULL,
	origen text,
	id_nutricionista integer,
	fosforo_mg numeric

);
-- ddl-end --
COMMENT ON COLUMN public.alimento.medida IS E'Acá, pondremos si es: - Cucharada - Taza - Otras (medida y descripción, ej: 1/2 rebanada)';
-- ddl-end --
COMMENT ON COLUMN public.alimento.masa IS E'A cuantos gramos equivale la porción casera en este alimento';
-- ddl-end --
COMMENT ON COLUMN public.alimento.numero_medida IS E'ej: cuantas cucharadas';
-- ddl-end --
COMMENT ON COLUMN public.alimento.potasio_mg IS E'Mg de potasio por 100 g de alimento.';
-- ddl-end --
COMMENT ON COLUMN public.alimento.sodio_mg IS E'Mg de sodio por 100 g de alimento.';
-- ddl-end --
COMMENT ON COLUMN public.alimento.fosforo_mg IS E'Mg de fósforo total por 100 g de alimento. Opcional.';
-- ddl-end --
ALTER TABLE public.alimento OWNER TO postgres;
-- ddl-end --

-- object: public.alimento_rechazo | type: TABLE --
-- DROP TABLE IF EXISTS public.alimento_rechazo CASCADE;
CREATE TABLE public.alimento_rechazo (
	id_alimento_rechazado integer NOT NULL DEFAULT nextval('public.alimento_rechazo_id_alimento_rechazado_seq'::regclass),
	paciente_id_paciente integer NOT NULL,
	motivo_rechazo character varying(50) NOT NULL,
	id_alimento integer NOT NULL

);
-- ddl-end --
ALTER TABLE public.alimento_rechazo OWNER TO postgres;
-- ddl-end --

-- object: public.antropometria | type: TABLE --
-- DROP TABLE IF EXISTS public.antropometria CASCADE;
CREATE TABLE public.antropometria (
	paciente_id_paciente integer NOT NULL,
	fecha date NOT NULL,
	peso_kg numeric NOT NULL,
	talla_cm numeric NOT NULL,
	circunferencia_cintura_cm numeric,
	perimetro_braquial_mm numeric,
	pliegue_tricipital_mm numeric,
	pliegue_bicipital_mm numeric,
	pliegue_suprailiaco_mm numeric,
	pliegue_subescapular_mm numeric,
	perimetro_cefalico_cm numeric(4,1),
	posicion_talla character varying(12),
	perimetro_carpo_cm numeric(4,1)

);
-- ddl-end --
COMMENT ON COLUMN public.antropometria.perimetro_cefalico_cm IS E'Perímetro cefálico. Indicador PC/E. Obligatorio en la UI si la edad es menor de 3 años.';
-- ddl-end --
COMMENT ON COLUMN public.antropometria.posicion_talla IS E'decubito si la edad es menor de 2 años; bipedo desde los 2 años. talla_cm sigue siendo la longitud o la estatura.';
-- ddl-end --
COMMENT ON COLUMN public.antropometria.perimetro_carpo_cm IS E'Perímetro de carpo. Se usa en la evaluación de enfermedad renal.';
-- ddl-end --
ALTER TABLE public.antropometria OWNER TO postgres;
-- ddl-end --

-- object: public.calculo_adecuacion_dieta | type: TABLE --
-- DROP TABLE IF EXISTS public.calculo_adecuacion_dieta CASCADE;
CREATE TABLE public.calculo_adecuacion_dieta (
	id_adecuacion_dieta integer NOT NULL DEFAULT nextval('public.calculo_adecuacion_dieta_id_adecuacion_dieta_seq'::regclass),
	porc_adecuacion_calorico numeric NOT NULL,
	porc_adec_proteinas numeric NOT NULL,
	porc_adec_carbohidratos numeric NOT NULL,
	porc_adec_lipidos numeric NOT NULL,
	porc_adec_n3 numeric,
	porc_adec_vita numeric,
	porc_adec_b12 numeric,
	porc_adec_calcio numeric,
	porc_adec_hierro numeric,
	porc_adec_selenio numeric,
	porc_adec_zinc numeric,
	porc_adec_potasio numeric,
	porc_adec_sodio numeric,
	id_dieta integer NOT NULL

);
-- ddl-end --
ALTER TABLE public.calculo_adecuacion_dieta OWNER TO postgres;
-- ddl-end --

-- object: public.calculo_antropometria | type: TABLE --
-- DROP TABLE IF EXISTS public.calculo_antropometria CASCADE;
CREATE TABLE public.calculo_antropometria (
	id_calculos_antropometria integer NOT NULL DEFAULT nextval('public.calculo_antropometria_id_calculos_antropometria_seq'::regclass),
	antropometria_fecha date NOT NULL,
	imc numeric,
	indice_cintura_talla numeric,
	area_grasa_braquial numeric,
	area_muscular_braquial numeric,
	perimetro_muscular_braquial numeric,
	porc_grasa numeric,
	antropometria_id_paciente integer NOT NULL,
	edad_meses_usada numeric(5,1),
	referente character varying(12),
	z_peso_edad numeric(4,2),
	z_talla_edad numeric(4,2),
	z_peso_talla numeric(4,2),
	z_imc_edad numeric(4,2),
	z_pc_edad numeric(4,2),
	clasif_talla character varying(30),
	clasif_peso character varying(40),
	clasif_pc character varying(20),
	dni character varying(40),
	clasif_cintura character varying(30),
	talla_diana_cm numeric(4,1),
	delta_talla_6m_cm numeric(4,1),
	delta_talla_12m_cm numeric(4,1),
	delta_peso_6m_g integer,
	canal_talla character varying(12),
	alarma_estatural text,
	clasif_peso_edad character varying(30),
	clasif_peso_talla character varying(30),
	clasif_cintura_talla character varying(30)

);
-- ddl-end --
COMMENT ON COLUMN public.calculo_antropometria.referente IS E'oms_2006 bajo 5 años, oms_2007 desde los 5. cdc_nchs queda disponible para la ficha de práctica desde los 6 años.';
-- ddl-end --
COMMENT ON COLUMN public.calculo_antropometria.z_peso_edad IS E'Bajo 5 años y en peso/edad de 5 a 10, z por interpolación en la tabla. Talla/edad e IMC/edad desde 5 años, z por LMS.';
-- ddl-end --
COMMENT ON COLUMN public.calculo_antropometria.clasif_peso IS E'IMC/edad desde 5 años. NULL bajo 5 años, donde se usan clasif_peso_edad y clasif_peso_talla.';
-- ddl-end --
COMMENT ON COLUMN public.calculo_antropometria.clasif_cintura IS E'Cintura/edad desde 5 años, por año cumplido (catalogo_cintura_pediatria): normal bajo p75, riesgo de p75 a p90, obesidad_abdominal desde p90.';
-- ddl-end --
COMMENT ON COLUMN public.calculo_antropometria.clasif_peso_edad IS E'Peso/edad bajo 10 años: bajo_peso bajo -1 DE, normal de -1 a +1, sobrepeso_obesidad sobre +1.';
-- ddl-end --
COMMENT ON COLUMN public.calculo_antropometria.clasif_peso_talla IS E'Peso/longitud bajo 2 años y peso/estatura de 2 a 5 años, con los mismos cortes que clasif_peso_edad.';
-- ddl-end --
COMMENT ON COLUMN public.calculo_antropometria.clasif_cintura_talla IS E'Cintura/estatura desde 5 años: riesgo_cardiometabolico sobre 0,55; normal hasta 0,55.';
-- ddl-end --
ALTER TABLE public.calculo_antropometria OWNER TO postgres;
-- ddl-end --

-- object: public.cita | type: TABLE --
-- DROP TABLE IF EXISTS public.cita CASCADE;
CREATE TABLE public.cita (
	fecha_hora timestamp NOT NULL,
	estado character varying(30) NOT NULL,
	motivo_consulta character varying(200),
	paciente_id_paciente integer NOT NULL,
	nutricionista_id_nutricionista integer NOT NULL,
	notas text,
	id_centro integer

);
-- ddl-end --
COMMENT ON COLUMN public.cita.estado IS E'Estas sólo inlcuirán los estados de:\n- Reservada\n- Confirmada\n- Cancelada\n- Completada\nSin embargo el paciente sólo tendrá la oportunidad de reservar';
-- ddl-end --
COMMENT ON COLUMN public.cita.motivo_consulta IS E'Esto quedará como campo en caso de que el paciente necesite aclarar algo o dejar alguna observación';
-- ddl-end --
ALTER TABLE public.cita OWNER TO postgres;
-- ddl-end --

-- object: public.detalle_minuta | type: TABLE --
-- DROP TABLE IF EXISTS public.detalle_minuta CASCADE;
CREATE TABLE public.detalle_minuta (
	id_detalle_minuta integer NOT NULL DEFAULT nextval('public.detalle_minuta_id_detalle_minuta_seq'::regclass),
	numero_porciones_grupo numeric(5,2) NOT NULL,
	id_grupo_alimenticio integer NOT NULL,
	id_tiempo_comida integer NOT NULL,
	id_minuta integer NOT NULL,
	paciente_id_paciente integer NOT NULL,
	hora_tiempo_comida time NOT NULL

);
-- ddl-end --
COMMENT ON COLUMN public.detalle_minuta.numero_porciones_grupo IS E'Porciones intercambio, este número se relaciona con la porción estándar dictado en la hoja de Porciones de intercambio';
-- ddl-end --
ALTER TABLE public.detalle_minuta OWNER TO postgres;
-- ddl-end --

-- object: public.diagnostico | type: TABLE --
-- DROP TABLE IF EXISTS public.diagnostico CASCADE;
CREATE TABLE public.diagnostico (
	id_diagnostico integer NOT NULL DEFAULT nextval('public.diagnostico_id_diagnostico_seq'::regclass),
	descripcion character varying(50) NOT NULL

);
-- ddl-end --
ALTER TABLE public.diagnostico OWNER TO postgres;
-- ddl-end --

-- object: public.diagnostico_antropometria | type: TABLE --
-- DROP TABLE IF EXISTS public.diagnostico_antropometria CASCADE;
CREATE TABLE public.diagnostico_antropometria (
	id_diagnostico_antropometria integer NOT NULL DEFAULT nextval('public.diagnostico_antropometria_id_diagnostico_antropometria_seq'::regclass),
	id_calculos_antropometria integer NOT NULL,
	diagnostico_id_diagnostico integer NOT NULL,
	antropometria_fecha date NOT NULL

);
-- ddl-end --
ALTER TABLE public.diagnostico_antropometria OWNER TO postgres;
-- ddl-end --

-- object: public.dieta_diaria | type: TABLE --
-- DROP TABLE IF EXISTS public.dieta_diaria CASCADE;
CREATE TABLE public.dieta_diaria (
	id_dieta_previa integer NOT NULL DEFAULT nextval('public.dieta_diaria_id_dieta_previa_seq'::regclass),
	dieta_calorias numeric,
	dieta_proteinas numeric,
	dieta_carbohidratos numeric,
	dieta_lipidos numeric,
	dieta_n3 numeric,
	dieta_vita numeric,
	dieta_b12 numeric,
	dieta_calcio numeric,
	dieta_hierro numeric,
	dieta_selenio numeric,
	dieta_zinc numeric,
	dieta_potasio numeric,
	dieta_sodio numeric,
	paciente_id_paciente integer NOT NULL,
	notas text,
	fecha date NOT NULL

);
-- ddl-end --
ALTER TABLE public.dieta_diaria OWNER TO postgres;
-- ddl-end --

-- object: public.disponibilidad | type: TABLE --
-- DROP TABLE IF EXISTS public.disponibilidad CASCADE;
CREATE TABLE public.disponibilidad (
	id_disponibilidad integer NOT NULL DEFAULT nextval('public.disponibilidad_id_disponibilidad_seq'::regclass),
	fecha date NOT NULL,
	hora time NOT NULL,
	estado character varying(30) NOT NULL,
	nutricionista_id_nutricionista integer NOT NULL,
	id_centro integer

);
-- ddl-end --
ALTER TABLE public.disponibilidad OWNER TO postgres;
-- ddl-end --

-- object: public.especialidad | type: TABLE --
-- DROP TABLE IF EXISTS public.especialidad CASCADE;
CREATE TABLE public.especialidad (
	id_especialidad integer NOT NULL DEFAULT nextval('public.especialidad_id_especialidad_seq'::regclass),
	descripcion character varying(30) NOT NULL

);
-- ddl-end --
ALTER TABLE public.especialidad OWNER TO postgres;
-- ddl-end --

-- object: public.especialidad_nutricionista | type: TABLE --
-- DROP TABLE IF EXISTS public.especialidad_nutricionista CASCADE;
CREATE TABLE public.especialidad_nutricionista (
	id_especialidad_nutricionista integer NOT NULL DEFAULT nextval('public.especialidad_nutricionista_id_especialidad_nutricionista_seq'::regclass),
	nutricionista_id_nutricionista integer NOT NULL,
	especialidad_id_especialidad integer NOT NULL

);
-- ddl-end --
ALTER TABLE public.especialidad_nutricionista OWNER TO postgres;
-- ddl-end --

-- object: public.factor_patologico | type: TABLE --
-- DROP TABLE IF EXISTS public.factor_patologico CASCADE;
CREATE TABLE public.factor_patologico (
	id_factor_patologico integer NOT NULL DEFAULT nextval('public.factor_patologico_id_factor_patologico_seq'::regclass),
	descripcion character varying(50) NOT NULL,
	valor_factor numeric(3,2) NOT NULL

);
-- ddl-end --
ALTER TABLE public.factor_patologico OWNER TO postgres;
-- ddl-end --

-- object: public.grupo_alimenticio | type: TABLE --
-- DROP TABLE IF EXISTS public.grupo_alimenticio CASCADE;
CREATE TABLE public.grupo_alimenticio (
	id_grupo_alimenticio integer NOT NULL DEFAULT nextval('public.grupo_alimenticio_id_grupo_alimenticio_seq'::regclass),
	descripcion character varying(50) NOT NULL,
	aporte_calorico numeric NOT NULL,
	aporte_proteina numeric NOT NULL,
	aporte_lipidos numeric NOT NULL,
	aporte_carbohidratos numeric NOT NULL

);
-- ddl-end --
ALTER TABLE public.grupo_alimenticio OWNER TO postgres;
-- ddl-end --

-- object: public.nivel_actividad_fisica | type: TABLE --
-- DROP TABLE IF EXISTS public.nivel_actividad_fisica CASCADE;
CREATE TABLE public.nivel_actividad_fisica (
	id_actividad_fisica integer NOT NULL DEFAULT nextval('public.nivel_actividad_fisica_id_actividad_fisica_seq'::regclass),
	descripcion character varying(100) NOT NULL,
	valor_naf numeric(3,2) NOT NULL

);
-- ddl-end --
ALTER TABLE public.nivel_actividad_fisica OWNER TO postgres;
-- ddl-end --

-- object: public.nutricionista | type: TABLE --
-- DROP TABLE IF EXISTS public.nutricionista CASCADE;
CREATE TABLE public.nutricionista (
	id_nutricionista integer NOT NULL DEFAULT nextval('public.nutricionista_id_nutricionista_seq'::regclass),
	rut_nutricionista character varying(12) NOT NULL,
	dv character(1),
	primer_nombre character varying(50) NOT NULL,
	segundo_nombre character varying(50),
	apellido_paterno character varying(50) NOT NULL,
	apellido_materno character varying(50),
	fecha_nacimiento date,
	correo character varying(50) NOT NULL,
	contrasena character varying(255) NOT NULL,
	foto bytea,
	telefono character varying(30),
	estado_verificacion character varying(10) NOT NULL DEFAULT 'pendiente'

);
-- ddl-end --
ALTER TABLE public.nutricionista OWNER TO postgres;
-- ddl-end --

-- object: public.paciente | type: TABLE --
-- DROP TABLE IF EXISTS public.paciente CASCADE;
CREATE TABLE public.paciente (
	id_paciente integer NOT NULL DEFAULT nextval('public.paciente_id_paciente_seq'::regclass),
	rut_paciente character varying(12) NOT NULL,
	dv character(1),
	primer_nombre character varying(50) NOT NULL,
	segundo_nombre character varying(50),
	apellido_paterno character varying(50) NOT NULL,
	apellido_materno character varying(50),
	correo character varying(50) NOT NULL,
	contrasena character varying(255) NOT NULL,
	fecha_nacimiento date NOT NULL,
	telefono character varying(30),
	sexo character(1) NOT NULL,
	notas_varias text,
	ocupacion character varying(200),
	horario_laboral character varying(100),
	conviviente character varying(100),
	etapa_cambio_psicologico character varying(100),
	antecedentes_morbidos character varying(200),
	antecedentes_familiares character varying(200),
	semana_gestacion numeric(3,1),
	condicion_embarazo character(1),
	medicamentos_actuales character varying(200),
	id_actividad_fisica integer,
	id_factor_patologico integer,
	cirugias text,
	vacunas text,
	diuresis text,
	digestion text,
	reflujo boolean NOT NULL DEFAULT false,
	acidez boolean NOT NULL DEFAULT false,
	hinchazon boolean NOT NULL DEFAULT false,
	vomitos boolean NOT NULL DEFAULT false,
	nauseas boolean NOT NULL DEFAULT false,
	cefalea boolean NOT NULL DEFAULT false,
	mareos boolean NOT NULL DEFAULT false,
	tinnitus boolean NOT NULL DEFAULT false,
	calambres boolean NOT NULL DEFAULT false,
	ansiedad boolean NOT NULL DEFAULT false,
	apetito text,
	lactante boolean NOT NULL DEFAULT false,
	tipo_alimentacion character varying(20),
	usa_mamadera boolean NOT NULL DEFAULT false,
	formula_lactea text,
	preferencias text

);
-- ddl-end --
COMMENT ON COLUMN public.paciente.semana_gestacion IS E'Se refiere a la etapa del embarazo, que influyen en el requerimiento calórico y nutricional. Las opciones son:\n- 1 (primer trimestre) ------ 0 - 12 semanas\n- 2 (segundo trimestre) --- 13 - 27 semanas\n- 3 (tercer semestre) ------ 28 - 40 semanas\nQuedó como semana, me parece que es mejor trabajar con este dato ya que posteriormente con esto calcalculamos el trimestre';
-- ddl-end --
COMMENT ON COLUMN public.paciente.tipo_alimentacion IS E'Solo del lactante: lme, formula, mixta o familiar.';
-- ddl-end --
COMMENT ON COLUMN public.paciente.preferencias IS E'Alimentos que el paciente prefiere. Los rechazos siguen en alimento_rechazo.';
-- ddl-end --
ALTER TABLE public.paciente OWNER TO postgres;
-- ddl-end --

-- object: public.calculo_adecuacion_minuta | type: TABLE --
-- DROP TABLE IF EXISTS public.calculo_adecuacion_minuta CASCADE;
CREATE TABLE public.calculo_adecuacion_minuta (
	id_adecuacion_minuta integer NOT NULL DEFAULT nextval('public.calculo_adecuacion_minuta_id_adecuacion_minuta_seq'::regclass),
	porc_adecuacion_calorico numeric NOT NULL,
	porc_adec_proteinas numeric NOT NULL,
	porc_adec_carbohidratos numeric NOT NULL,
	porc_adec_lipidos numeric NOT NULL,
	id_requerimientos integer NOT NULL

);
-- ddl-end --
ALTER TABLE public.calculo_adecuacion_minuta OWNER TO postgres;
-- ddl-end --

-- object: public.requerimiento | type: TABLE --
-- DROP TABLE IF EXISTS public.requerimiento CASCADE;
CREATE TABLE public.requerimiento (
	id_requerimientos integer NOT NULL DEFAULT nextval('public.requerimiento_id_requerimientos_seq'::regclass),
	id_paciente integer NOT NULL,
	requerimiento_calorico numeric NOT NULL,
	requerimiento_proteinas numeric NOT NULL,
	requerimiento_carbohidratos numeric NOT NULL,
	requerimiento_lipidos numeric NOT NULL,
	requerimiento_n3 numeric,
	requerimiento_vita numeric,
	requerimiento_b12 numeric,
	requerimiento_calcio numeric,
	requerimiento_hierro numeric,
	requerimiento_selenio numeric,
	requerimiento_zinc numeric,
	requerimiento_potasio numeric,
	requerimiento_sodio numeric,
	fecha date NOT NULL

);
-- ddl-end --
COMMENT ON COLUMN public.requerimiento.requerimiento_calorico IS E'Consultar con Pablo';
-- ddl-end --
ALTER TABLE public.requerimiento OWNER TO postgres;
-- ddl-end --

-- object: public.minuta | type: TABLE --
-- DROP TABLE IF EXISTS public.minuta CASCADE;
CREATE TABLE public.minuta (
	id_minuta integer NOT NULL DEFAULT nextval('public.minuta_id_minuta_seq'::regclass),
	paciente_id_paciente integer NOT NULL,
	fecha date NOT NULL

);
-- ddl-end --
ALTER TABLE public.minuta OWNER TO postgres;
-- ddl-end --

-- object: public.detalle_dieta | type: TABLE --
-- DROP TABLE IF EXISTS public.detalle_dieta CASCADE;
CREATE TABLE public.detalle_dieta (
	id_detalle_dieta integer NOT NULL DEFAULT nextval('public.detalle_dieta_id_detalle_dieta_seq'::regclass),
	numero_porciones_dieta numeric(5,2) NOT NULL,
	id_tiempo_comida integer NOT NULL,
	dieta_diaria_id_dieta_previa integer NOT NULL,
	alimento_id_alimento integer NOT NULL,
	hora_tiempo_comida time NOT NULL

);
-- ddl-end --
ALTER TABLE public.detalle_dieta OWNER TO postgres;
-- ddl-end --

-- object: public.tiempo_comida | type: TABLE --
-- DROP TABLE IF EXISTS public.tiempo_comida CASCADE;
CREATE TABLE public.tiempo_comida (
	id_tiempo_comida integer NOT NULL DEFAULT nextval('public.tiempo_comida_id_tiempo_comida_seq'::regclass),
	descripcion character varying(30) NOT NULL

);
-- ddl-end --
ALTER TABLE public.tiempo_comida OWNER TO postgres;
-- ddl-end --

-- object: public.centro_atencion | type: TABLE --
-- DROP TABLE IF EXISTS public.centro_atencion CASCADE;
CREATE TABLE public.centro_atencion (
	id_centro integer NOT NULL DEFAULT nextval('public.seq_id_centro'::regclass),
	nombre_centro character varying(100) NOT NULL,
	direccion character varying(200) NOT NULL,
	id_nutricionista integer NOT NULL

);
-- ddl-end --
ALTER TABLE public.centro_atencion OWNER TO postgres;
-- ddl-end --

-- object: public.historial_clinico | type: TABLE --
-- DROP TABLE IF EXISTS public.historial_clinico CASCADE;
CREATE TABLE public.historial_clinico (
	id_historial_clinico integer NOT NULL DEFAULT nextval('public.historial_clinico_id_historial_clinico_seq'::regclass),
	id_paciente integer NOT NULL,
	notas_varias text,
	etapa_cambio_psicologico character varying(100),
	medicamentos_actuales character varying(200),
	id_actividad_fisica integer,
	id_factor_patologico integer NOT NULL,
	semana_gestacion numeric(3,1),
	condicion_embarazo character(1) NOT NULL,
	fecha date NOT NULL,
	cirugias text,
	vacunas text,
	diuresis text,
	digestion text,
	reflujo boolean NOT NULL DEFAULT false,
	acidez boolean NOT NULL DEFAULT false,
	hinchazon boolean NOT NULL DEFAULT false,
	vomitos boolean NOT NULL DEFAULT false,
	nauseas boolean NOT NULL DEFAULT false,
	cefalea boolean NOT NULL DEFAULT false,
	mareos boolean NOT NULL DEFAULT false,
	tinnitus boolean NOT NULL DEFAULT false,
	calambres boolean NOT NULL DEFAULT false,
	ansiedad boolean NOT NULL DEFAULT false,
	apetito text,
	lactante boolean NOT NULL DEFAULT false,
	tipo_alimentacion character varying(20),
	usa_mamadera boolean NOT NULL DEFAULT false,
	formula_lactea text,
	preferencias text

);
-- ddl-end --
ALTER TABLE public.historial_clinico OWNER TO postgres;
-- ddl-end --

-- object: public.subscripcion | type: TABLE --
-- DROP TABLE IF EXISTS public.subscripcion CASCADE;
CREATE TABLE public.subscripcion (
	id integer NOT NULL DEFAULT nextval('public.subscripcion_id_seq'::regclass),
	id_nutricionista integer NOT NULL,
	plan character varying(50) NOT NULL,
	monto numeric(12,0) NOT NULL,
	merchant_order_id character varying(64),
	session_token text,
	signature_token text,
	payment_token text,
	estado character varying(30) NOT NULL DEFAULT 'pendiente',
	motivo character varying(200),
	fecha_creacion timestamp NOT NULL DEFAULT now(),
	fecha_actualizacion timestamp NOT NULL DEFAULT now(),
	activa_hasta timestamp

);
-- ddl-end --
ALTER TABLE public.subscripcion OWNER TO postgres;
-- ddl-end --

-- object: public.calculos_diabetes | type: TABLE --
-- DROP TABLE IF EXISTS public.calculos_diabetes CASCADE;
CREATE TABLE public.calculos_diabetes (
	paciente_id_paciente integer NOT NULL,
	fecha date NOT NULL DEFAULT ((clock_timestamp() AT TIME ZONE 'America/Santiago'::text))::date,
	correccion_glicemia_pre integer,
	sensibilidad numeric(4,1),
	n_unidades_dia integer,
	n_unidades_dia_indic integer,
	ratio_teorico numeric(4,1),
	ratio_registro numeric(4,1),
	cho_t_comida_paciente numeric(4,1),
	cho_t_comida_indic numeric(4,1),
	n_unidades_precomida integer,
	glicemia_ayuno_meta integer,
	glicemia_ayuno_meta_t integer,
	glicemia_post_meta integer,
	glicemia_bedtime_meta integer,
	hba1c_meta numeric(3,1)

);
-- ddl-end --
COMMENT ON TABLE public.calculos_diabetes IS E'Configuración paramétrica del calculador de bolo de insulina (Bolus Wizard) del paciente insulinodependiente.';
-- ddl-end --
COMMENT ON COLUMN public.calculos_diabetes.correccion_glicemia_pre IS E'Unidades para bajar la glicemia a meta. GREATEST(0, ROUND((glicemia_ayuno - glicemia_ayuno_meta) / sensibilidad))';
-- ddl-end --
COMMENT ON COLUMN public.calculos_diabetes.sensibilidad IS E'Factor de Sensibilidad a la Insulina. mg/dL que descienden con 1U. Calculado: 1800 / n_unidades_dia';
-- ddl-end --
COMMENT ON COLUMN public.calculos_diabetes.n_unidades_dia IS E'Unidades de insulina que el paciente se administra al día. Valor dado por el médico.';
-- ddl-end --
COMMENT ON COLUMN public.calculos_diabetes.n_unidades_dia_indic IS E'Unidades que el paciente debiera administrarse al día. correccion_glicemia_pre + (cho_t_comida_indic / COALESCE(ratio_registro, ratio_teorico))';
-- ddl-end --
COMMENT ON COLUMN public.calculos_diabetes.ratio_teorico IS E'Gramos de CHO cubiertos por 1U. Calculado: 500 / n_unidades_dia. Se usa si ratio_registro es NULL.';
-- ddl-end --
COMMENT ON COLUMN public.calculos_diabetes.ratio_registro IS E'Gramos de CHO cubiertos por 1U. Calculado: cho_t_comida_paciente / n_unidades_precomida. Más exacto que ratio_teorico.';
-- ddl-end --
COMMENT ON COLUMN public.calculos_diabetes.glicemia_ayuno_meta IS E'Meta preprandial mg/dL. Escolar/adolescente: 70-130. Adulto: 80-130.';
-- ddl-end --
COMMENT ON COLUMN public.calculos_diabetes.glicemia_ayuno_meta_t IS E'Meta de Tiempo en Rango (%). DM1/DM2: 70. Frágil: 50. DM1 embarazada: 70. DM2 embarazada o gestacional: 85.';
-- ddl-end --
COMMENT ON COLUMN public.calculos_diabetes.glicemia_post_meta IS E'Meta postprandial mg/dL. Escolar/adolescente: 90-180. Adulto: <180.';
-- ddl-end --
COMMENT ON COLUMN public.calculos_diabetes.glicemia_bedtime_meta IS E'Meta bedtime mg/dL. Escolar/adolescente: 110-180. Adulto: 100-160.';
-- ddl-end --
COMMENT ON COLUMN public.calculos_diabetes.hba1c_meta IS E'Meta HbA1c %. Escolar/adolescente: <7.5. Adulto: <7.';
-- ddl-end --
ALTER TABLE public.calculos_diabetes OWNER TO postgres;
-- ddl-end --

-- object: public.registro_glicemia | type: TABLE --
-- DROP TABLE IF EXISTS public.registro_glicemia CASCADE;
CREATE TABLE public.registro_glicemia (
	paciente_id_paciente integer NOT NULL,
	fecha date NOT NULL DEFAULT ((clock_timestamp() AT TIME ZONE 'America/Santiago'::text))::date,
	glicemia_ayuno integer,
	glicemia_2h integer,
	glicemia_casual integer,
	hba1c numeric(4,1),
	nivel_hipoglicemia character varying(25),
	sintomas character varying(100),
	sintomas_presentes boolean,
	tratar_rescate_cho_g numeric(4,1)

);
-- ddl-end --
COMMENT ON TABLE public.registro_glicemia IS E'Lecturas capilares o de sensor para Tiempo en Rango (TIR) y alarmas de hipoglicemia.';
-- ddl-end --
COMMENT ON COLUMN public.registro_glicemia.nivel_hipoglicemia IS E'normal (todas las glicemias en rango) / leve o moderada (al menos una entre 54-69) / severa (al menos una < 54)';
-- ddl-end --
COMMENT ON COLUMN public.registro_glicemia.tratar_rescate_cho_g IS E'Gramos de CHO de rápida absorción. 10 g si peso < 50 kg; 15 g si peso >= 50 kg. Si glicemia < 70 mg/dL: azúcar 0,3 g/kg y recontrol HGT a los 10-15 min (meta > 100 mg/dL).';
-- ddl-end --
ALTER TABLE public.registro_glicemia OWNER TO postgres;
-- ddl-end --

-- object: public.diagnosticos_medicos | type: TABLE --
-- DROP TABLE IF EXISTS public.diagnosticos_medicos CASCADE;
CREATE TABLE public.diagnosticos_medicos (
	paciente_id_paciente integer NOT NULL,
	fecha date NOT NULL,
	diag_diabetes character varying(30) NOT NULL,
	fragilidad boolean NOT NULL

);
-- ddl-end --
COMMENT ON TABLE public.diagnosticos_medicos IS E'Diagnóstico de diabetes y fragilidad. Si el examen sale alterado se sugiere un diagnóstico modificable por el nutricionista (criterio ADA 2010).';
-- ddl-end --
COMMENT ON COLUMN public.diagnosticos_medicos.diag_diabetes IS E'DM1 / DM2 / DM gestacional / glicemia alterada en ayuno / intolerancia a la glucosa / alto riesgo de diabetes / glicemia normal';
-- ddl-end --
COMMENT ON COLUMN public.diagnosticos_medicos.fragilidad IS E'TRUE si el paciente es frágil. Baja la meta de TIR de 70% a 50%.';
-- ddl-end --
ALTER TABLE public.diagnosticos_medicos OWNER TO postgres;
-- ddl-end --

-- object: public.esquema_insulinoterapia | type: TABLE --
-- DROP TABLE IF EXISTS public.esquema_insulinoterapia CASCADE;
CREATE TABLE public.esquema_insulinoterapia (
	id_esquema_insulinoterapia integer NOT NULL DEFAULT nextval('public.esquema_insulinoterapia_id_esquema_insulinoterapia_seq'::regclass),
	paciente_id_paciente integer NOT NULL,
	fecha date NOT NULL,
	tipo_insulina character varying(30) NOT NULL,
	nombre_comercial character varying(50),
	dosis_unidades numeric(4,1) NOT NULL,
	horario_admin time NOT NULL,
	momento_dia character varying(25) NOT NULL,
	combinado_hgo boolean DEFAULT false,
	detalle_hgo text

);
-- ddl-end --
COMMENT ON TABLE public.esquema_insulinoterapia IS E'Esquema insulínico y farmacológico. NPH tiene pico a las 6-12 h y exige colación nocturna. iSGLT2 alerta contra dietas muy bajas en CHO. Se permite más de una dosis por fecha (PK serial).';
-- ddl-end --
COMMENT ON COLUMN public.esquema_insulinoterapia.tipo_insulina IS E'Ultrarrápida / Rápida / NPH / Lenta';
-- ddl-end --
COMMENT ON COLUMN public.esquema_insulinoterapia.nombre_comercial IS E'Nombre del fármaco/laboratorio registrado en ISP. Ej. Novorapid, Lantus, Humulin N';
-- ddl-end --
COMMENT ON COLUMN public.esquema_insulinoterapia.momento_dia IS E'pre_desayuno / pre_almuerzo / pre_cena / bedtime';
-- ddl-end --
COMMENT ON COLUMN public.esquema_insulinoterapia.detalle_hgo IS E'Metformina, iSGLT2, DPP4, etc.';
-- ddl-end --
ALTER TABLE public.esquema_insulinoterapia OWNER TO postgres;
-- ddl-end --

-- object: public.complicaciones_diabetes | type: TABLE --
-- DROP TABLE IF EXISTS public.complicaciones_diabetes CASCADE;
CREATE TABLE public.complicaciones_diabetes (
	id_complicaciones integer NOT NULL DEFAULT nextval('public.complicaciones_diabetes_id_complicaciones_seq'::regclass),
	paciente_id_paciente integer NOT NULL,
	retinopatia_diabetica boolean DEFAULT false,
	neuropatia_periferica boolean DEFAULT false,
	neuropatia_autonomica boolean DEFAULT false,
	nefropatia_diabetica boolean DEFAULT false,
	enfermedad_vascular boolean DEFAULT false,
	hta_concomitante boolean DEFAULT false

);
-- ddl-end --
COMMENT ON TABLE public.complicaciones_diabetes IS E'Complicaciones micro y macrovasculares. El backend las consulta para semáforo de seguridad en prescripción de ejercicio.';
-- ddl-end --
COMMENT ON COLUMN public.complicaciones_diabetes.retinopatia_diabetica IS E'Bloquea ejercicios con Valsalva o alta presión intraocular.';
-- ddl-end --
COMMENT ON COLUMN public.complicaciones_diabetes.neuropatia_periferica IS E'Exige calzado adecuado y evita alto impacto plantar.';
-- ddl-end --
COMMENT ON COLUMN public.complicaciones_diabetes.neuropatia_autonomica IS E'Exige ejercicios submáximos por hipotensión ortostática.';
-- ddl-end --
COMMENT ON COLUMN public.complicaciones_diabetes.nefropatia_diabetica IS E'Vigila alzas bruscas de PA durante el ejercicio.';
-- ddl-end --
COMMENT ON COLUMN public.complicaciones_diabetes.enfermedad_vascular IS E'Requiere programa de ejercicio supervisado.';
-- ddl-end --
COMMENT ON COLUMN public.complicaciones_diabetes.hta_concomitante IS E'Semáforo bloquea si PAS >= 160 o PAD >= 110.';
-- ddl-end --
ALTER TABLE public.complicaciones_diabetes OWNER TO postgres;
-- ddl-end --

-- object: public.examen_estado_archivo | type: TABLE --
-- DROP TABLE IF EXISTS public.examen_estado_archivo CASCADE;
CREATE TABLE public.examen_estado_archivo (
	id_estado_archivo integer NOT NULL DEFAULT nextval('public.examen_estado_archivo_id_estado_archivo_seq'::regclass),
	codigo character varying(20) NOT NULL,
	descripcion character varying(50) NOT NULL

);
-- ddl-end --
COMMENT ON TABLE public.examen_estado_archivo IS E'Catálogo del ciclo de vida del archivo en el bucket:\n- pendiente: se emitió la URL prefirmada de subida pero el archivo todavía no se confirma. La fila existe antes que el objeto.\n- confirmado: el objeto está en R2 y pasó la validación de magic bytes.\n- error: la subida falló o el archivo no pasó validación. La fila queda para auditoría.';
-- ddl-end --
COMMENT ON COLUMN public.examen_estado_archivo.codigo IS E'Identificador estable para el código de la API. No cambiar nunca; si hay que reescribir el texto visible, cambiar descripcion.';
-- ddl-end --
ALTER TABLE public.examen_estado_archivo OWNER TO postgres;
-- ddl-end --

-- object: public.examen_estado_ocr | type: TABLE --
-- DROP TABLE IF EXISTS public.examen_estado_ocr CASCADE;
CREATE TABLE public.examen_estado_ocr (
	id_estado_ocr integer NOT NULL DEFAULT nextval('public.examen_estado_ocr_id_estado_ocr_seq'::regclass),
	codigo character varying(20) NOT NULL,
	descripcion character varying(50) NOT NULL

);
-- ddl-end --
COMMENT ON TABLE public.examen_estado_ocr IS E'Estado del paso del examen a Markdown. Separado del estado del archivo a propósito: un archivo puede estar confirmado en R2 y su procesamiento fallido.\nIntermedios:\n- pendiente: sin procesar. Está en la cola solo si examen.fecha_encolado tiene valor.\n- procesando: tomado por el procesador o por el worker GPU.\n- error: el intento falló; se reintenta volviendo a encolar.\nFinales:\n- listo: Markdown con calidad suficiente.\n- provisorio: Markdown de calidad baja en CPU; el examen queda con requiere_gpu.\n- calidad_baja: la GPU tampoco logró una lectura confiable.\n- no_procesable: archivo ilegible o que no es un examen; no genera versión.';
-- ddl-end --
ALTER TABLE public.examen_estado_ocr OWNER TO postgres;
-- ddl-end --

-- object: public.examen_tipo | type: TABLE --
-- DROP TABLE IF EXISTS public.examen_tipo CASCADE;
CREATE TABLE public.examen_tipo (
	id_tipo_examen integer NOT NULL DEFAULT nextval('public.examen_tipo_id_tipo_examen_seq'::regclass),
	codigo character varying(40) NOT NULL,
	descripcion character varying(100) NOT NULL

);
-- ddl-end --
COMMENT ON TABLE public.examen_tipo IS E'Catálogo extensible de tipos de examen. Agregar un tipo es insertar una fila, no tocar el esquema. La FK desde examen es nulable: un examen puede quedar sin clasificar y etiquetarse después, incluso automáticamente por el OCR.';
-- ddl-end --
ALTER TABLE public.examen_tipo OWNER TO postgres;
-- ddl-end --

-- object: public.examen | type: TABLE --
-- DROP TABLE IF EXISTS public.examen CASCADE;
CREATE TABLE public.examen (
	id_examen integer NOT NULL DEFAULT nextval('public.examen_id_examen_seq'::regclass),
	uuid_examen uuid NOT NULL DEFAULT gen_random_uuid(),
	id_paciente integer NOT NULL,
	id_nutricionista_cita integer,
	fecha_hora_cita timestamp,
	clave_objeto character varying(255) NOT NULL,
	bucket character varying(63) NOT NULL,
	nombre_original character varying(255) NOT NULL,
	nombre_examen character varying(150) NOT NULL,
	id_tipo_examen integer,
	tipo_mime character varying(100) NOT NULL,
	tamano_bytes bigint,
	hash_sha256 character(64),
	fecha_examen date,
	id_estado_archivo integer NOT NULL DEFAULT 1,
	id_estado_ocr integer NOT NULL DEFAULT 1,
	id_nutricionista_carga integer,
	id_paciente_carga integer,
	fecha_carga timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
	fecha_actualizacion timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
	eliminado boolean NOT NULL DEFAULT false,
	fecha_eliminacion timestamp,
	fecha_encolado timestamp,
	intentos_procesamiento smallint NOT NULL DEFAULT 0,
	ultimo_error text,
	fecha_inicio_procesamiento timestamp,
	fecha_fin_procesamiento timestamp,
	requiere_gpu boolean NOT NULL DEFAULT false,
	fecha_solicitud_gpu timestamp

);
-- ddl-end --
COMMENT ON TABLE public.examen IS E'Metadatos de los exámenes médicos del paciente. El archivo vive en Cloudflare R2; acá solo la referencia al objeto. Nunca guardar el binario en esta tabla.';
-- ddl-end --
COMMENT ON COLUMN public.examen.uuid_examen IS E'Parte no adivinable del nombre del objeto. El id del paciente sí es adivinable, por eso el nombre del archivo no puede serlo. La defensa real contra IDOR igual es la verificación de propiedad en la API, no esto.';
-- ddl-end --
COMMENT ON COLUMN public.examen.clave_objeto IS E'Ruta completa dentro del bucket, con el formato examenes/{id_paciente}/{uuid_examen}.{ext}';
-- ddl-end --
COMMENT ON COLUMN public.examen.bucket IS E'Nombre del bucket. Se guarda por fila para poder migrar de bucket o de proveedor sin perder de vista dónde quedó cada archivo viejo. Hoy siempre es nutrilink-examenes-dev: hay un solo bucket, el sufijo -dev es histórico y el nombre de un bucket no se puede cambiar.';
-- ddl-end --
COMMENT ON COLUMN public.examen.nombre_original IS E'El nombre con que venía el archivo del computador del usuario. Solo informativo, nunca se usa para construir la ruta en R2.';
-- ddl-end --
COMMENT ON COLUMN public.examen.nombre_examen IS E'Nombre libre que pone quien sube el archivo. Siempre se llena, aun cuando id_tipo_examen quede nulo.';
-- ddl-end --
COMMENT ON COLUMN public.examen.tamano_bytes IS E'Tamaño real del objeto, leído de R2 en la confirmación. Nulo mientras el archivo esté pendiente.';
-- ddl-end --
COMMENT ON COLUMN public.examen.hash_sha256 IS E'SHA-256 en hexadecimal (64 caracteres), calculado en la confirmación. Sirve para detectar duplicados y para verificar integridad.';
-- ddl-end --
COMMENT ON COLUMN public.examen.fecha_examen IS E'Cuándo se tomó la muestra, no cuándo se subió el archivo. Es la fecha que ordena el historial. Nulable porque muchas veces no se sabe al momento de cargar; el OCR podrá proponerla.';
-- ddl-end --
COMMENT ON COLUMN public.examen.fecha_carga IS E'Timestamp automático de creación de la fila. Se usa para auditoría y para el job de limpieza de huérfanos.';
-- ddl-end --
COMMENT ON COLUMN public.examen.fecha_actualizacion IS E'La actualiza la API en cada UPDATE. No hay trigger: esta base no usa triggers en ninguna tabla y no quise introducir el primero acá.';
-- ddl-end --
COMMENT ON COLUMN public.examen.eliminado IS E'Borrado lógico. Todas las consultas del módulo deben filtrar por eliminado = false. El objeto en R2 no se borra en este paso; el plazo de retención es una política aparte que todavía no está definida.';
-- ddl-end --
COMMENT ON COLUMN public.examen.fecha_encolado IS E'Cuándo se pidió procesar el examen (botón "Procesar" o modo automático). Nulo si nadie lo ha pedido: en modo a pedido, un examen subido no entra solo a la cola. La cola CPU toma los pendientes con esta fecha, del más antiguo al más nuevo.';
-- ddl-end --
COMMENT ON COLUMN public.examen.intentos_procesamiento IS E'Intentos de procesamiento. La API lo suma en cada toma y decide cuándo dejar de reintentar.';
-- ddl-end --
COMMENT ON COLUMN public.examen.ultimo_error IS E'Mensaje del último intento fallido. Se limpia cuando un intento termina bien.';
-- ddl-end --
COMMENT ON COLUMN public.examen.fecha_inicio_procesamiento IS E'Cuándo se tomó el examen en el último intento. Sirve para medir tiempos y para detectar tomas colgadas (procesando desde hace demasiado).';
-- ddl-end --
COMMENT ON COLUMN public.examen.fecha_fin_procesamiento IS E'Cuándo terminó el último intento, bien o mal. Se deja nulo al tomar el examen de nuevo.';
-- ddl-end --
COMMENT ON COLUMN public.examen.requiere_gpu IS E'Marca "requiere GPU". La pone el control de calidad (estado provisorio) o el nutricionista a pedido, en cualquier estado. La quita la API cuando guarda la versión releída por la GPU.';
-- ddl-end --
COMMENT ON COLUMN public.examen.fecha_solicitud_gpu IS E'Cuándo se puso la marca requiere_gpu. Ordena la cola GPU. Nula si no hay marca.';
-- ddl-end --
ALTER TABLE public.examen OWNER TO postgres;
-- ddl-end --

-- object: public.catalogo_mets | type: TABLE --
-- DROP TABLE IF EXISTS public.catalogo_mets CASCADE;
CREATE TABLE public.catalogo_mets (
	id_actividad_met integer NOT NULL DEFAULT nextval('public.catalogo_mets_id_actividad_met_seq'::regclass),
	nombre_actividad character varying(80) NOT NULL,
	dominio character varying(30) NOT NULL,
	mets numeric(4,1) NOT NULL,
	intensidad character varying(15) NOT NULL

);
-- ddl-end --
COMMENT ON TABLE public.catalogo_mets IS E'Equivalente metabólico (MET) de actividades del Compendium para calcular kcal de sesión: MET × peso_kg × horas.';
-- ddl-end --
COMMENT ON COLUMN public.catalogo_mets.intensidad IS E'leve (< 3 MET) / moderada (3-5.9 MET) / vigorosa (>= 6 MET).';
-- ddl-end --
ALTER TABLE public.catalogo_mets OWNER TO postgres;
-- ddl-end --

-- object: public.perfil_deportivo | type: TABLE --
-- DROP TABLE IF EXISTS public.perfil_deportivo CASCADE;
CREATE TABLE public.perfil_deportivo (
	paciente_id_paciente integer NOT NULL,
	fecha date NOT NULL DEFAULT ((clock_timestamp() AT TIME ZONE 'America/Santiago'::text))::date,
	tipo_deporte character varying(50),
	objetivo character varying(40) NOT NULL,
	fase_entrenamiento character varying(25),
	nivel character varying(20) NOT NULL,
	horas_semana numeric(4,1) NOT NULL,
	minutos_semana_meta integer,
	kcal_semana_meta integer,
	pasos_dia_meta integer,
	restriccion_dietetica character varying(40),
	notas text

);
-- ddl-end --
COMMENT ON TABLE public.perfil_deportivo IS E'Contexto de entrenamiento: deporte, objetivo, fase y volumen semanal que alimentan GET por MET y prescripción FITT.';
-- ddl-end --
ALTER TABLE public.perfil_deportivo OWNER TO postgres;
-- ddl-end --

-- object: public.calculos_deportiva | type: TABLE --
-- DROP TABLE IF EXISTS public.calculos_deportiva CASCADE;
CREATE TABLE public.calculos_deportiva (
	paciente_id_paciente integer NOT NULL,
	fecha date NOT NULL DEFAULT ((clock_timestamp() AT TIME ZONE 'America/Santiago'::text))::date,
	kcal_ejercicio_semana integer,
	kcal_ejercicio_dia integer,
	cho_pre_g numeric(4,1),
	cho_post_g numeric(4,1),
	hidratacion_ml_dia integer

);
-- ddl-end --
COMMENT ON TABLE public.calculos_deportiva IS E'Extra calórico del ejercicio, CHO peri-ejercicio e hidratación. La energía y los macros del día viven en requerimiento.';
-- ddl-end --
COMMENT ON COLUMN public.calculos_deportiva.kcal_ejercicio_dia IS E'kcal de ejercicio de la semana / 7. Se suma al gasto base solo al calcular el requerimiento de un adulto.';
-- ddl-end --
ALTER TABLE public.calculos_deportiva OWNER TO postgres;
-- ddl-end --

-- object: public.sesion_ejercicio | type: TABLE --
-- DROP TABLE IF EXISTS public.sesion_ejercicio CASCADE;
CREATE TABLE public.sesion_ejercicio (
	paciente_id_paciente integer NOT NULL,
	fecha_hora timestamp NOT NULL DEFAULT (clock_timestamp() AT TIME ZONE 'America/Santiago'::text),
	id_actividad_met integer NOT NULL,
	tipo character varying(20) NOT NULL,
	duracion_min integer NOT NULL,
	intensidad_pct numeric(5,1),
	borg integer,
	fc_media integer,
	mets_usado numeric(4,1),
	kcal_sesion numeric(6,1),
	series integer,
	repeticiones integer,
	carga_kg numeric(6,1),
	completada boolean DEFAULT true,
	lugar character varying(20),
	notas text

);
-- ddl-end --
COMMENT ON TABLE public.sesion_ejercicio IS E'Registro de sesiones de ejercicio. Insumo del gasto por MET y adherencia al FITT.';
-- ddl-end --
COMMENT ON COLUMN public.sesion_ejercicio.kcal_sesion IS E'Calculado: mets_usado × peso_kg × (duracion_min / 60).';
-- ddl-end --
ALTER TABLE public.sesion_ejercicio OWNER TO postgres;
-- ddl-end --

-- object: public.prescripcion_ejercicio | type: TABLE --
-- DROP TABLE IF EXISTS public.prescripcion_ejercicio CASCADE;
CREATE TABLE public.prescripcion_ejercicio (
	paciente_id_paciente integer NOT NULL,
	fecha date NOT NULL,
	patologia_guia character varying(30) NOT NULL,
	tipo_aerobico character varying(80),
	freq_aerobico_sem integer NOT NULL,
	int_aerobico character varying(40) NOT NULL,
	tiempo_aerobico_min integer NOT NULL,
	tipo_fuerza character varying(80),
	freq_fuerza_sem integer NOT NULL,
	int_fuerza character varying(40) NOT NULL,
	series_reps character varying(30),
	flex_balance_sem integer,
	supervision boolean DEFAULT false,
	semaforo character varying(10) NOT NULL,
	indicaciones text

);
-- ddl-end --
COMMENT ON TABLE public.prescripcion_ejercicio IS E'Plan FITT vigente según objetivo y patología. Incluye semáforo de seguridad.';
-- ddl-end --
ALTER TABLE public.prescripcion_ejercicio OWNER TO postgres;
-- ddl-end --

-- object: public.evaluacion_capacidad_fisica | type: TABLE --
-- DROP TABLE IF EXISTS public.evaluacion_capacidad_fisica CASCADE;
CREATE TABLE public.evaluacion_capacidad_fisica (
	paciente_id_paciente integer NOT NULL,
	fecha date NOT NULL,
	tipo_test character varying(40) NOT NULL,
	vo2_ml_kg_min numeric(5,1),
	mets_capacidad numeric(4,1),
	distancia_6mwt_m integer,
	tiempo_protocolo_min numeric(5,2),
	fc_reposo integer,
	fc_max_medida integer,
	borg_final integer,
	spo2_min integer,
	rm_ejercicio character varying(40),
	rm_kg numeric(6,1),
	peso_levantado_kg numeric(6,1),
	reps_fallo integer,
	prension_kg numeric(5,1),
	sit_to_stand_30s integer,
	salto_largo_cm integer,
	pasos_dia integer,
	ipaq_categoria character varying(15),
	valida boolean DEFAULT true

);
-- ddl-end --
COMMENT ON TABLE public.evaluacion_capacidad_fisica IS E'Tests de condición física (VO2, 6MWT, RM, prensión, IPAQ, etc.) para prescribir intensidad.';
-- ddl-end --
ALTER TABLE public.evaluacion_capacidad_fisica OWNER TO postgres;
-- ddl-end --

-- object: public.control_pre_ejercicio | type: TABLE --
-- DROP TABLE IF EXISTS public.control_pre_ejercicio CASCADE;
CREATE TABLE public.control_pre_ejercicio (
	paciente_id_paciente integer NOT NULL,
	fecha_hora timestamp NOT NULL DEFAULT (clock_timestamp() AT TIME ZONE 'America/Santiago'::text),
	pas integer,
	pad integer,
	fc_reposo integer,
	glicemia_mg_dl integer,
	spo2 integer,
	hb_g_dl numeric(3,1),
	plaquetas integer,
	neutrofilos integer,
	temperatura_c numeric(3,1),
	sintomas_agudos boolean DEFAULT false,
	cho_rescate_g numeric(4,1),
	semaforo character varying(10) NOT NULL,
	motivo_bloqueo character varying(120)

);
-- ddl-end --
COMMENT ON TABLE public.control_pre_ejercicio IS E'Check de seguridad pre-sesión: PA, FC, glicemia, SpO2, Hb y síntomas.';
-- ddl-end --
ALTER TABLE public.control_pre_ejercicio OWNER TO postgres;
-- ddl-end --

-- object: public.contraindicaciones_ejercicio | type: TABLE --
-- DROP TABLE IF EXISTS public.contraindicaciones_ejercicio CASCADE;
CREATE TABLE public.contraindicaciones_ejercicio (
	id_contraindicaciones integer NOT NULL DEFAULT nextval('public.contraindicaciones_ejercicio_id_contraindicaciones_seq'::regclass),
	paciente_id_paciente integer NOT NULL,
	metastasis_osea boolean DEFAULT false,
	ostomia boolean DEFAULT false,
	neutropenia boolean DEFAULT false,
	caquexia_grave boolean DEFAULT false,
	neuropatia_periferica boolean DEFAULT false,
	angina_inestable boolean DEFAULT false,
	ic_descompensada boolean DEFAULT false,
	arritmia_descompensada boolean DEFAULT false,
	estenosis_aortica_severa boolean DEFAULT false,
	anticoagulacion boolean DEFAULT false,
	betabloqueador boolean DEFAULT false,
	diuretico boolean DEFAULT false,
	estatina_mialgia boolean DEFAULT false,
	restriccion_liquidos boolean DEFAULT false,
	dolor_oseo_actual boolean DEFAULT false,
	test_esfuerzo_indicado boolean DEFAULT false

);
-- ddl-end --
COMMENT ON TABLE public.contraindicaciones_ejercicio IS E'Flags crónicos de seguridad para prescripción de ejercicio. Complementa complicaciones_diabetes.';
-- ddl-end --
ALTER TABLE public.contraindicaciones_ejercicio OWNER TO postgres;
-- ddl-end --

-- object: public.frecuencia_consumo | type: TABLE --
-- DROP TABLE IF EXISTS public.frecuencia_consumo CASCADE;
CREATE TABLE public.frecuencia_consumo (
	indice smallint NOT NULL,
	etiqueta character varying(40) NOT NULL,
	veces_por_dia numeric(5,3) NOT NULL

);
-- ddl-end --
ALTER TABLE public.frecuencia_consumo OWNER TO postgres;
-- ddl-end --

-- object: public.alimento_encuesta | type: TABLE --
-- DROP TABLE IF EXISTS public.alimento_encuesta CASCADE;
CREATE TABLE public.alimento_encuesta (
	id_alimento integer NOT NULL DEFAULT nextval('public.alimento_encuesta_id_alimento_seq'::regclass),
	codigo character varying(50) NOT NULL,
	nombre character varying(200) NOT NULL,
	grupo character varying(50) NOT NULL,
	porcion_referencia character varying(100) NOT NULL,
	visible_omnivoro boolean NOT NULL DEFAULT true,
	visible_vegetariano boolean NOT NULL DEFAULT true,
	visible_vegano boolean NOT NULL DEFAULT true,
	orden smallint NOT NULL DEFAULT 0

);
-- ddl-end --
ALTER TABLE public.alimento_encuesta OWNER TO postgres;
-- ddl-end --

-- object: public.sesion_encuesta | type: TABLE --
-- DROP TABLE IF EXISTS public.sesion_encuesta CASCADE;
CREATE TABLE public.sesion_encuesta (
	id_sesion integer NOT NULL DEFAULT nextval('public.sesion_encuesta_id_sesion_seq'::regclass),
	id_paciente integer NOT NULL,
	fecha timestamp NOT NULL DEFAULT now(),
	dieta character varying(20) NOT NULL,
	otra_dieta text[] NOT NULL DEFAULT '{}'::text[],
	multivitaminico_frecuencia smallint NOT NULL DEFAULT 0,
	suplemento text[] NOT NULL DEFAULT '{}'::text[],
	toma_b12 boolean NOT NULL DEFAULT false,
	puntaje_total numeric(5,2),
	categoria character varying(30)

);
-- ddl-end --
ALTER TABLE public.sesion_encuesta OWNER TO postgres;
-- ddl-end --

-- object: public.respuesta_encuesta | type: TABLE --
-- DROP TABLE IF EXISTS public.respuesta_encuesta CASCADE;
CREATE TABLE public.respuesta_encuesta (
	id_respuesta integer NOT NULL DEFAULT nextval('public.respuesta_encuesta_id_respuesta_seq'::regclass),
	id_sesion integer NOT NULL,
	id_alimento integer NOT NULL,
	frecuencia smallint NOT NULL

);
-- ddl-end --
ALTER TABLE public.respuesta_encuesta OWNER TO postgres;
-- ddl-end --

-- object: public.examen_aviso_calidad | type: TABLE --
-- DROP TABLE IF EXISTS public.examen_aviso_calidad CASCADE;
CREATE TABLE public.examen_aviso_calidad (
	id_aviso_calidad integer NOT NULL DEFAULT nextval('public.examen_aviso_calidad_id_aviso_calidad_seq'::regclass),
	codigo character varying(30) NOT NULL,
	descripcion character varying(100) NOT NULL

);
-- ddl-end --
COMMENT ON TABLE public.examen_aviso_calidad IS E'Aviso de calidad de cada versión del Markdown, según la ruta que siguió y su resultado. descripcion es el texto visible para el nutricionista; codigo es el identificador estable para el código.';
-- ddl-end --
ALTER TABLE public.examen_aviso_calidad OWNER TO postgres;
-- ddl-end --

-- object: public.examen_version_markdown | type: TABLE --
-- DROP TABLE IF EXISTS public.examen_version_markdown CASCADE;
CREATE TABLE public.examen_version_markdown (
	id_version_markdown integer NOT NULL DEFAULT nextval('public.examen_version_markdown_id_version_markdown_seq'::regclass),
	id_examen integer NOT NULL,
	numero_version smallint NOT NULL,
	contenido_markdown text NOT NULL,
	tipo_documento character varying(2) NOT NULL,
	ruta character varying(20) NOT NULL,
	calidad numeric(5,4),
	id_aviso_calidad integer NOT NULL,
	motor character varying(50),
	fecha_creacion timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP

);
-- ddl-end --
COMMENT ON TABLE public.examen_version_markdown IS E'Versiones del Markdown de cada examen. La vigente es la de mayor numero_version. R2 guarda solo el archivo original; el Markdown vive aquí.';
-- ddl-end --
COMMENT ON COLUMN public.examen_version_markdown.numero_version IS E'1, 2, 3... por examen. La API lo calcula como el máximo actual + 1 al insertar; el índice único impide que dos versiones del mismo examen tengan el mismo número.';
-- ddl-end --
COMMENT ON COLUMN public.examen_version_markdown.tipo_documento IS E'Clase de archivo según el clasificador: A (PDF con texto), B (PDF solo imagen), C (imagen), D1 (PDF con páginas de texto y páginas imagen), D2 (página con texto e imagen grande).';
-- ddl-end --
COMMENT ON COLUMN public.examen_version_markdown.ruta IS E'Ruta que produjo esta versión: algoritmo_a (pdfplumber), docling_cpu (Docling con OCR en Railway) o vlm_gpu (worker con VLM en el PC).';
-- ddl-end --
COMMENT ON COLUMN public.examen_version_markdown.calidad IS E'Puntaje de calidad entre 0 y 1 que entrega el procesador. Nulo si la ruta no lo calcula. Los umbrales se fijan en el Paso 6.';
-- ddl-end --
COMMENT ON COLUMN public.examen_version_markdown.motor IS E'Motor o modelo usado (por ejemplo pdfplumber, tesseract, rapidocr, easyocr, granite-docling). Texto libre; sirve para comparar motores al calibrar.';
-- ddl-end --
ALTER TABLE public.examen_version_markdown OWNER TO postgres;
-- ddl-end --

-- object: public.examen_configuracion | type: TABLE --
-- DROP TABLE IF EXISTS public.examen_configuracion CASCADE;
CREATE TABLE public.examen_configuracion (
	id_configuracion integer NOT NULL DEFAULT 1,
	modo_automatico boolean NOT NULL DEFAULT false,
	id_nutricionista_actualizacion integer,
	fecha_actualizacion timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP

);
-- ddl-end --
COMMENT ON TABLE public.examen_configuracion IS E'Configuración global del lector de exámenes. Tiene una sola fila (id_configuracion = 1).';
-- ddl-end --
COMMENT ON COLUMN public.examen_configuracion.modo_automatico IS E'false: se procesa a pedido (botón "Procesar"). true: la API encola el examen al confirmar cada subida.';
-- ddl-end --
COMMENT ON COLUMN public.examen_configuracion.id_nutricionista_actualizacion IS E'Quién hizo el último cambio. Dato histórico sin FK, como id_nutricionista_carga en examen: si se borra al nutricionista, el dato se conserva. Nulo en la fila inicial.';
-- ddl-end --
COMMENT ON COLUMN public.examen_configuracion.fecha_actualizacion IS E'Cuándo se hizo el último cambio. La actualiza la API; no hay trigger.';
-- ddl-end --
ALTER TABLE public.examen_configuracion OWNER TO postgres;
-- ddl-end --

-- object: public.perfil_pediatrico | type: TABLE --
-- DROP TABLE IF EXISTS public.perfil_pediatrico CASCADE;
CREATE TABLE public.perfil_pediatrico (
	paciente_id_paciente integer NOT NULL,
	edad_gestacional_sem numeric(3,1),
	prematuro boolean NOT NULL DEFAULT false,
	peso_nacimiento_g integer,
	talla_nacimiento_cm numeric(4,1),
	pc_nacimiento_cm numeric(4,1),
	talla_padre_cm numeric(4,1),
	talla_madre_cm numeric(4,1),
	clasif_eg character varying(12),
	clasif_peso_eg character varying(3),
	subtipo_peg character varying(15),
	clasif_peso_nacimiento character varying(20),
	clasif_talla_rn character varying(6),
	clasif_pc_rn character varying(6),
	indice_ponderal numeric(4,2),
	rciu character varying(12),
	recien_nacido boolean NOT NULL DEFAULT false,
	tipo_parto character varying(40)

);
-- ddl-end --
COMMENT ON TABLE public.perfil_pediatrico IS E'Antecedentes perinatales y talla de los padres. 1:1 con paciente. La edad corregida se usa hasta los 24 meses si nació con 32 semanas o menos, y hasta los 12 meses si nació con 33 a 36. Las columnas de clasificación del recién nacido se calculan en fn_guardar_perfil_pediatrico.';
-- ddl-end --
COMMENT ON COLUMN public.perfil_pediatrico.prematuro IS E'Se calcula al guardar: verdadero si la edad gestacional es menor de 37 semanas.';
-- ddl-end --
COMMENT ON COLUMN public.perfil_pediatrico.clasif_eg IS E'termino de 38 a menos de 42 semanas, pretermino bajo 38, postermino desde 42.';
-- ddl-end --
COMMENT ON COLUMN public.perfil_pediatrico.clasif_peso_eg IS E'Peso de nacimiento según catalogo_rn_alarcon por semana cumplida: peg bajo p10, aeg de p10 a p90, geg sobre p90.';
-- ddl-end --
COMMENT ON COLUMN public.perfil_pediatrico.subtipo_peg IS E'Solo si es peg: severo bajo p3, leve_moderado desde p3.';
-- ddl-end --
COMMENT ON COLUMN public.perfil_pediatrico.clasif_peso_nacimiento IS E'macrosomico desde 4000 g; normal de 3000 a 3999; insuficiente de 2500 a 2999; bajo de 1500 a 2499; muy_bajo de 1000 a 1499; extremo_bajo bajo 1000.';
-- ddl-end --
COMMENT ON COLUMN public.perfil_pediatrico.indice_ponderal IS E'Peso (g) × 100 / talla (cm)³.';
-- ddl-end --
COMMENT ON COLUMN public.perfil_pediatrico.rciu IS E'Solo si es peg: asimetrico con índice ponderal bajo 2,32; simetrico desde 2,32.';
-- ddl-end --
COMMENT ON COLUMN public.perfil_pediatrico.recien_nacido IS E'Si es verdadero, la ficha muestra la edad gestacional, las medidas al nacer, la talla de los padres y el tipo de parto.';
-- ddl-end --
COMMENT ON COLUMN public.perfil_pediatrico.tipo_parto IS E'Tipo de parto, en texto libre.';
-- ddl-end --
ALTER TABLE public.perfil_pediatrico OWNER TO postgres;
-- ddl-end --

-- object: public.lms_oms | type: TABLE --
-- DROP TABLE IF EXISTS public.lms_oms CASCADE;
CREATE TABLE public.lms_oms (
	referente character varying(12) NOT NULL,
	indicador character varying(12) NOT NULL,
	sexo character(1) NOT NULL,
	edad_dias integer NOT NULL,
	l numeric(8,5) NOT NULL,
	m numeric(9,4) NOT NULL,
	s numeric(8,5) NOT NULL

);
-- ddl-end --
COMMENT ON TABLE public.lms_oms IS E'Coeficientes LMS de los patrones MINSAL 2018 (OMS 2006 y 2007). Se cargan con fn_inicializar_catalogos_pediatria. pl es peso/longitud (45 a 110 cm, bajo 2 años) y pt es peso/estatura (65 a 120 cm, desde 2 años).';
-- ddl-end --
COMMENT ON COLUMN public.lms_oms.edad_dias IS E'Edad en días (round(mes × 30,4375)), o longitud en mm cuando indicador es pl o pt.';
-- ddl-end --
ALTER TABLE public.lms_oms OWNER TO postgres;
-- ddl-end --

-- object: public.maduracion_puberal | type: TABLE --
-- DROP TABLE IF EXISTS public.maduracion_puberal CASCADE;
CREATE TABLE public.maduracion_puberal (
	paciente_id_paciente integer NOT NULL,
	fecha date NOT NULL DEFAULT ((clock_timestamp() AT TIME ZONE 'America/Santiago'::text))::date,
	estadio_mama smallint,
	estadio_genital smallint,
	estadio_vello smallint,
	menarquia boolean,
	fecha_menarquia date,
	edad_biologica_meses integer,
	clasif_madurador character varying(20),
	grado_tanner smallint

);
-- ddl-end --
COMMENT ON TABLE public.maduracion_puberal IS E'Tanner. Si la edad cronológica y la biológica difieren en más de 12 meses, el z que se guarda usa la edad biológica.';
-- ddl-end --
COMMENT ON COLUMN public.maduracion_puberal.grado_tanner IS E'Grado 1 a 5: desarrollo mamario en mujeres y genital en hombres.';
-- ddl-end --
ALTER TABLE public.maduracion_puberal OWNER TO postgres;
-- ddl-end --

-- object: public.catalogo_kcal_edad | type: TABLE --
-- DROP TABLE IF EXISTS public.catalogo_kcal_edad CASCADE;
CREATE TABLE public.catalogo_kcal_edad (
	id_kcal_edad integer NOT NULL DEFAULT nextval('public.catalogo_kcal_edad_id_kcal_edad_seq'::regclass),
	sexo character(1) NOT NULL,
	edad_desde_meses integer NOT NULL,
	edad_hasta_meses integer NOT NULL,
	peso_mediana_kg numeric(4,1),
	kcal_kg numeric(4,1) NOT NULL,
	actividad character varying(12) NOT NULL DEFAULT 'moderada',
	ganancia_g_dia numeric(4,1),
	deposito_kcal integer

);
-- ddl-end --
COMMENT ON TABLE public.catalogo_kcal_edad IS E'kcal/kg FAO/OMS/UNU 2004. El límite superior del tramo es exclusivo. 11 meses se extiende hasta los 13 meses: 1 año 0 meses sigue en ese tramo y 1 año 1 mes entra en 1,1-2. deposito_kcal es el depósito FAO del mes cuando no hay ganancia medida.';
-- ddl-end --
ALTER TABLE public.catalogo_kcal_edad OWNER TO postgres;
-- ddl-end --

-- object: public.catalogo_macro_pediatria | type: TABLE --
-- DROP TABLE IF EXISTS public.catalogo_macro_pediatria CASCADE;
CREATE TABLE public.catalogo_macro_pediatria (
	id_macro integer NOT NULL DEFAULT nextval('public.catalogo_macro_pediatria_id_macro_seq'::regclass),
	codigo character varying(30) NOT NULL,
	descripcion character varying(120) NOT NULL,
	prot_porc numeric(4,1) NOT NULL,
	lip_porc numeric(4,1) NOT NULL,
	cho_porc numeric(4,1) NOT NULL,
	nota text

);
-- ddl-end --
COMMENT ON TABLE public.catalogo_macro_pediatria IS E'Porcentajes del VCT que prescribe el calculador. En el menor de 3 años manda el resumen de práctica; el punto medio cierra la molécula.';
-- ddl-end --
ALTER TABLE public.catalogo_macro_pediatria OWNER TO postgres;
-- ddl-end --

-- object: public.catalogo_micro_pediatria | type: TABLE --
-- DROP TABLE IF EXISTS public.catalogo_micro_pediatria CASCADE;
CREATE TABLE public.catalogo_micro_pediatria (
	nutriente character varying(20) NOT NULL,
	tramo character varying(12) NOT NULL,
	sexo character(1) NOT NULL,
	valor numeric(10,3) NOT NULL,
	unidad character varying(12) NOT NULL

);
-- ddl-end --
COMMENT ON TABLE public.catalogo_micro_pediatria IS E'DRI IOM 2006 y vitamina D/calcio 2011. sexo A cuando el valor es el mismo. El tramo embarazo no reemplaza el calcio del grupo etario.';
-- ddl-end --
ALTER TABLE public.catalogo_micro_pediatria OWNER TO postgres;
-- ddl-end --

-- object: public.catalogo_suplemento_etario | type: TABLE --
-- DROP TABLE IF EXISTS public.catalogo_suplemento_etario CASCADE;
CREATE TABLE public.catalogo_suplemento_etario (
	id_suplemento integer NOT NULL DEFAULT nextval('public.catalogo_suplemento_etario_id_suplemento_seq'::regclass),
	codigo character varying(40) NOT NULL,
	orden smallint NOT NULL,
	grupo character varying(40) NOT NULL,
	condicion character varying(80) NOT NULL,
	suplemento character varying(80) NOT NULL,
	dosis character varying(160) NOT NULL,
	ventana character varying(200) NOT NULL

);
-- ddl-end --
COMMENT ON TABLE public.catalogo_suplemento_etario IS E'Lo que se indica, distinto del DRI. La vitamina D del embarazo queda escrita como en el resumen: 400 UI (15 µg).';
-- ddl-end --
ALTER TABLE public.catalogo_suplemento_etario OWNER TO postgres;
-- ddl-end --

-- object: public.catalogo_proteina_segura | type: TABLE --
-- DROP TABLE IF EXISTS public.catalogo_proteina_segura CASCADE;
CREATE TABLE public.catalogo_proteina_segura (
	id_proteina integer NOT NULL DEFAULT nextval('public.catalogo_proteina_segura_id_proteina_seq'::regclass),
	edad_desde_meses integer NOT NULL,
	edad_hasta_meses integer NOT NULL,
	sexo character(1) NOT NULL,
	g_kg numeric(4,2) NOT NULL

);
-- ddl-end --
COMMENT ON TABLE public.catalogo_proteina_segura IS E'Nivel seguro FAO/WHO/UNU 2007, g/kg, proteína de alta calidad. El límite superior es exclusivo. La corrección chilena se aplica en la función, no en esta tabla.';
-- ddl-end --
ALTER TABLE public.catalogo_proteina_segura OWNER TO postgres;
-- ddl-end --

-- object: public.catalogo_ganancia_gestacional | type: TABLE --
-- DROP TABLE IF EXISTS public.catalogo_ganancia_gestacional CASCADE;
CREATE TABLE public.catalogo_ganancia_gestacional (
	en_inicial character varying(20) NOT NULL,
	kg_min numeric(4,1),
	kg_max numeric(4,1),
	g_semana_min integer,
	g_semana_max integer,
	multiple_kg_min numeric(4,1),
	multiple_kg_max numeric(4,1)

);
-- ddl-end --
COMMENT ON TABLE public.catalogo_ganancia_gestacional IS E'Ganancia recomendada según el estado nutricional al inicio. Bajo peso no trae rango de embarazo múltiple.';
-- ddl-end --
ALTER TABLE public.catalogo_ganancia_gestacional OWNER TO postgres;
-- ddl-end --

-- object: public.calculos_pediatria | type: TABLE --
-- DROP TABLE IF EXISTS public.calculos_pediatria CASCADE;
CREATE TABLE public.calculos_pediatria (
	paciente_id_paciente integer NOT NULL,
	fecha date NOT NULL DEFAULT ((clock_timestamp() AT TIME ZONE 'America/Santiago'::text))::date,
	grupo_etario character varying(24) NOT NULL,
	metodo_energia character varying(20) NOT NULL DEFAULT 'kcal_kg',
	tipo_peso character varying(20) NOT NULL DEFAULT 'real',
	peso_usado_kg numeric(5,2) NOT NULL,
	tipo_alimentacion character varying(20),
	actividad character varying(12) NOT NULL DEFAULT 'moderada',
	puntaje_af smallint,
	get_kcal integer,
	kcal_crecimiento integer,
	kcal_extra_embarazo integer,
	requerimiento_kcal integer NOT NULL,
	prot_g_kg numeric(4,2),
	prot_porc_vct numeric(4,1),
	prot_g_dia numeric(6,1),
	lip_porc_vct numeric(4,1),
	lip_g_dia numeric(6,1),
	cho_porc_vct numeric(4,1),
	cho_g_dia numeric(6,1),
	fibra_g numeric(4,1),
	agua_ml integer,
	ganancia_gestacional_kg numeric(4,1),
	suplemento_sugerido text,
	notas text

);
-- ddl-end --
COMMENT ON TABLE public.calculos_pediatria IS E'Requerimiento del menor de 18 años. Actualiza public.requerimiento sin pasar por fn_calcular_kcal, que es Mifflin.';
-- ddl-end --
ALTER TABLE public.calculos_pediatria OWNER TO postgres;
-- ddl-end --

-- object: public.prescripcion_formula | type: TABLE --
-- DROP TABLE IF EXISTS public.prescripcion_formula CASCADE;
CREATE TABLE public.prescripcion_formula (
	paciente_id_paciente integer NOT NULL,
	fecha date NOT NULL DEFAULT ((clock_timestamp() AT TIME ZONE 'America/Santiago'::text))::date,
	tipo_formula character varying(24) NOT NULL,
	kcal_100ml numeric(4,1) NOT NULL,
	volumen_dia_ml integer,
	tomas_dia smallint,
	volumen_toma_ml integer,
	preparacion text,
	indicacion_medica boolean DEFAULT false

);
-- ddl-end --
COMMENT ON TABLE public.prescripcion_formula IS E'Volumen diario = requerimiento_kcal / kcal_100ml × 100. Las kcal/100 ml salen del rótulo.';
-- ddl-end --
ALTER TABLE public.prescripcion_formula OWNER TO postgres;
-- ddl-end --

-- object: public.catalogo_reconstitucion_formula | type: TABLE --
-- DROP TABLE IF EXISTS public.catalogo_reconstitucion_formula CASCADE;
CREATE TABLE public.catalogo_reconstitucion_formula (
	id_reconstitucion integer NOT NULL DEFAULT nextval('public.catalogo_reconstitucion_formula_id_reconstitucion_seq'::regclass),
	producto character varying(120) NOT NULL,
	g_medida numeric(5,2) NOT NULL,
	agua_ml numeric(5,1) NOT NULL,
	g_200ml numeric(5,1) NOT NULL,
	medidas_200ml numeric(4,1) NOT NULL,
	dilucion_porc numeric(4,1) NOT NULL

);
-- ddl-end --
COMMENT ON TABLE public.catalogo_reconstitucion_formula IS E'Dilución del resumen de práctica. Progress Gold 3 queda en 29% porque así está escrito; contrastar con el envase. No incluye kcal/100 ml.';
-- ddl-end --
ALTER TABLE public.catalogo_reconstitucion_formula OWNER TO postgres;
-- ddl-end --

-- object: public.catalogo_pnac | type: TABLE --
-- DROP TABLE IF EXISTS public.catalogo_pnac CASCADE;
CREATE TABLE public.catalogo_pnac (
	id_pnac integer NOT NULL DEFAULT nextval('public.catalogo_pnac_id_pnac_seq'::regclass),
	subprograma character varying(40) NOT NULL,
	producto character varying(40) NOT NULL,
	formato character varying(40) NOT NULL,
	desde_edad character varying(80) NOT NULL,
	hasta_edad character varying(120) NOT NULL,
	beneficiario character varying(160)

);
-- ddl-end --
COMMENT ON TABLE public.catalogo_pnac IS E'Entrega PNAC. LPM es de la gestante, no del lactante.';
-- ddl-end --
ALTER TABLE public.catalogo_pnac OWNER TO postgres;
-- ddl-end --

-- object: public.catalogo_vacuna | type: TABLE --
-- DROP TABLE IF EXISTS public.catalogo_vacuna CASCADE;
CREATE TABLE public.catalogo_vacuna (
	id_vacuna integer NOT NULL DEFAULT nextval('public.catalogo_vacuna_id_vacuna_seq'::regclass),
	orden smallint NOT NULL,
	grupo character varying(20) NOT NULL,
	edad character varying(80) NOT NULL,
	vacuna character varying(80) NOT NULL,
	protege_contra character varying(200) NOT NULL

);
-- ddl-end --
COMMENT ON TABLE public.catalogo_vacuna IS E'Calendario del resumen de práctica. Fiebre amarilla conserva el asterisco sin nota al pie: no se inventa la condición. La neumocócica de los 6 meses es solo para prematuros.';
-- ddl-end --
ALTER TABLE public.catalogo_vacuna OWNER TO postgres;
-- ddl-end --

-- object: public.catalogo_control_infantil | type: TABLE --
-- DROP TABLE IF EXISTS public.catalogo_control_infantil CASCADE;
CREATE TABLE public.catalogo_control_infantil (
	id_control integer NOT NULL DEFAULT nextval('public.catalogo_control_infantil_id_control_seq'::regclass),
	orden smallint NOT NULL,
	etapa character varying(20) NOT NULL,
	edad character varying(40) NOT NULL,
	profesional character varying(80) NOT NULL

);
-- ddl-end --
COMMENT ON TABLE public.catalogo_control_infantil IS E'Controles de salud del niño. Nutricionista a los 5 meses y a los 3 años 6 meses. El recordatorio no bloquea la minuta.';
-- ddl-end --
ALTER TABLE public.catalogo_control_infantil OWNER TO postgres;
-- ddl-end --

-- object: public.catalogo_incremento_oms | type: TABLE --
-- DROP TABLE IF EXISTS public.catalogo_incremento_oms CASCADE;
CREATE TABLE public.catalogo_incremento_oms (
	sexo character(1) NOT NULL,
	mes smallint NOT NULL,
	peso_g integer NOT NULL,
	talla_cm numeric(3,1) NOT NULL

);
-- ddl-end --
COMMENT ON TABLE public.catalogo_incremento_oms IS E'Incremento mensual estimado del primer año, OMS 2006. Sirve para mostrar la referencia junto al delta; no es un corte de alarma.';
-- ddl-end --
ALTER TABLE public.catalogo_incremento_oms OWNER TO postgres;
-- ddl-end --

-- object: public.mensaje | type: TABLE --
-- DROP TABLE IF EXISTS public.mensaje CASCADE;
CREATE TABLE public.mensaje (
	id integer NOT NULL DEFAULT nextval('public.mensaje_id_seq'::regclass),
	id_nutricionista integer NOT NULL,
	id_paciente integer NOT NULL,
	emisor character varying(15) NOT NULL,
	contenido text NOT NULL,
	creado_en timestamp DEFAULT now()

);
-- ddl-end --
ALTER TABLE public.mensaje OWNER TO postgres;
-- ddl-end --

-- object: public.perfil_renal | type: TABLE --
-- DROP TABLE IF EXISTS public.perfil_renal CASCADE;
CREATE TABLE public.perfil_renal (
	paciente_id_paciente integer NOT NULL,
	fecha date NOT NULL DEFAULT ((clock_timestamp() AT TIME ZONE 'America/Santiago'::text))::date,
	estadio_kdigo smallint NOT NULL,
	modalidad_tratamiento character varying(20) NOT NULL,
	fecha_inicio_dialisis date,
	sesiones_hd_semana smallint,
	peso_seco_kg numeric(5,2),
	diuresis_residual_ml_dia integer,
	etiologia character varying(40),
	acceso_vascular character varying(30),
	notas text

);
-- ddl-end --
COMMENT ON TABLE public.perfil_renal IS E'Estadio KDIGO y modalidad de tratamiento. La prescripción de proteína, sodio, potasio, fósforo y líquidos sale de aquí.';
-- ddl-end --
ALTER TABLE public.perfil_renal OWNER TO postgres;
-- ddl-end --

-- object: public.laboratorio_renal | type: TABLE --
-- DROP TABLE IF EXISTS public.laboratorio_renal CASCADE;
CREATE TABLE public.laboratorio_renal (
	paciente_id_paciente integer NOT NULL,
	fecha date NOT NULL DEFAULT ((clock_timestamp() AT TIME ZONE 'America/Santiago'::text))::date,
	creatinina_mg_dl numeric(4,2),
	egfr_ml_min numeric(5,1),
	urea_mg_dl numeric(5,1),
	albumina_g_dl numeric(3,1),
	sodio_meq_l numeric(4,1),
	potasio_meq_l numeric(4,1),
	fosforo_mg_dl numeric(3,1),
	calcio_mg_dl numeric(3,1),
	pth_pg_ml integer,
	bicarbonato_meq_l numeric(4,1),
	hemoglobina_g_dl numeric(3,1),
	proteinuria_mg_dia integer,
	microalbuminuria_mg integer,
	hba1c_pct numeric(3,1),
	ldl_mg_dl integer

);
-- ddl-end --
COMMENT ON TABLE public.laboratorio_renal IS E'Laboratorio que decide restricción de fósforo, potasio y metas de presión, proteinuria, HbA1c y LDL.';
-- ddl-end --
ALTER TABLE public.laboratorio_renal OWNER TO postgres;
-- ddl-end --

-- object: public.evaluacion_nutricional_renal | type: TABLE --
-- DROP TABLE IF EXISTS public.evaluacion_nutricional_renal CASCADE;
CREATE TABLE public.evaluacion_nutricional_renal (
	paciente_id_paciente integer NOT NULL,
	fecha date NOT NULL DEFAULT ((clock_timestamp() AT TIME ZONE 'America/Santiago'::text))::date,
	peso_usado_kg numeric(5,2),
	tipo_peso_usado character varying(20),
	mis_puntaje smallint,
	clasif_nutricional character varying(40),
	metodo_composicion character varying(20),
	observaciones text

);
-- ddl-end --
COMMENT ON TABLE public.evaluacion_nutricional_renal IS E'MIS, clasificación y peso usado en la consulta renal. El carpo, el brazo, el pliegue y el IMC viven en antropometría.';
-- ddl-end --
ALTER TABLE public.evaluacion_nutricional_renal OWNER TO postgres;
-- ddl-end --

-- object: public.calculos_renal | type: TABLE --
-- DROP TABLE IF EXISTS public.calculos_renal CASCADE;
CREATE TABLE public.calculos_renal (
	paciente_id_paciente integer NOT NULL,
	fecha date NOT NULL DEFAULT ((clock_timestamp() AT TIME ZONE 'America/Santiago'::text))::date,
	peso_referencia_kg numeric(5,2) NOT NULL,
	kcal_kg numeric(4,1) NOT NULL,
	prot_g_kg numeric(3,2) NOT NULL,
	pct_avb smallint NOT NULL DEFAULT 60,
	fosforo_mg_dia integer,
	liquidos_ml_dia integer,
	cho_g_dia numeric(5,1),
	cho_absorbido_pd_g numeric(5,1),
	esquema_proteina character varying(30) NOT NULL,
	alertas text

);
-- ddl-end --
COMMENT ON TABLE public.calculos_renal IS E'Prescripción renal que no cabe en requerimiento: peso de referencia, kcal/kg, g/kg, fósforo, líquidos, CHO de la dieta y dextrosa. La energía, la proteína, los lípidos, el sodio y el potasio viven en requerimiento.';
-- ddl-end --
COMMENT ON COLUMN public.calculos_renal.cho_g_dia IS E'Carbohidratos de la dieta después de descontar la dextrosa absorbida. requerimiento_carbohidratos guarda la suma de ambos.';
-- ddl-end --
ALTER TABLE public.calculos_renal OWNER TO postgres;
-- ddl-end --

-- object: public.control_peso_dialisis | type: TABLE --
-- DROP TABLE IF EXISTS public.control_peso_dialisis CASCADE;
CREATE TABLE public.control_peso_dialisis (
	paciente_id_paciente integer NOT NULL,
	fecha date NOT NULL DEFAULT ((clock_timestamp() AT TIME ZONE 'America/Santiago'::text))::date,
	peso_pre_hd_kg numeric(5,2),
	peso_post_hd_kg numeric(5,2),
	peso_seco_kg numeric(5,2),
	idwg_kg numeric(4,2),
	ultrafiltracion_ml integer,
	adherencia_liquidos character varying(12),
	observaciones text

);
-- ddl-end --
COMMENT ON TABLE public.control_peso_dialisis IS E'Ganancia interdiálisis = peso pre hemodiálisis menos peso seco.';
-- ddl-end --
ALTER TABLE public.control_peso_dialisis OWNER TO postgres;
-- ddl-end --

-- object: public.bano_peritoneal | type: TABLE --
-- DROP TABLE IF EXISTS public.bano_peritoneal CASCADE;
CREATE TABLE public.bano_peritoneal (
	paciente_id_paciente integer NOT NULL,
	fecha date NOT NULL DEFAULT ((clock_timestamp() AT TIME ZONE 'America/Santiago'::text))::date,
	orden smallint NOT NULL,
	volumen_ml integer NOT NULL,
	dextrosa_pct numeric(4,2) NOT NULL,
	glucosa_bano_g numeric(5,1) NOT NULL,
	tipo_bano character varying(20) NOT NULL

);
-- ddl-end --
COMMENT ON TABLE public.bano_peritoneal IS E'Intercambios del día. 1,5 % aporta 13,6 g/L, 2,5 % aporta 19,6 g/L y 4,25 % aporta 37 g/L, como en el ejemplo de la clase.';
-- ddl-end --
ALTER TABLE public.bano_peritoneal OWNER TO postgres;
-- ddl-end --

-- object: public.examen_estado_resumen | type: TABLE --
-- DROP TABLE IF EXISTS public.examen_estado_resumen CASCADE;
CREATE TABLE public.examen_estado_resumen (
	id_estado_resumen integer NOT NULL DEFAULT nextval('public.examen_estado_resumen_id_estado_resumen_seq'::regclass),
	codigo character varying(20) NOT NULL,
	descripcion character varying(50) NOT NULL

);
-- ddl-end --
COMMENT ON TABLE public.examen_estado_resumen IS E'Estado del resumen de una versión del Markdown. descripcion es el texto visible para el nutricionista; codigo es el identificador estable para el código.\n- en_cola: espera al worker. Se toma solo si su versión es la vigente y el examen está listo o calidad_baja, sin la marca requiere_gpu.\n- en_curso: el worker lo está generando.\n- listo: tiene texto. Final.\n- fallido: no se pudo generar; el motivo va en codigo_falla y mensaje_falla. Final.';
-- ddl-end --
ALTER TABLE public.examen_estado_resumen OWNER TO postgres;
-- ddl-end --

-- object: public.examen_resumen | type: TABLE --
-- DROP TABLE IF EXISTS public.examen_resumen CASCADE;
CREATE TABLE public.examen_resumen (
	id_resumen integer NOT NULL DEFAULT nextval('public.examen_resumen_id_resumen_seq'::regclass),
	id_version_markdown integer NOT NULL,
	id_estado_resumen integer NOT NULL DEFAULT 1,
	texto text,
	modelo character varying(50),
	version_prompt character varying(20),
	intentos smallint NOT NULL DEFAULT 0,
	fecha_encolado timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
	fecha_inicio timestamp,
	fecha_fin timestamp,
	codigo_falla character varying(40),
	mensaje_falla text

);
-- ddl-end --
COMMENT ON TABLE public.examen_resumen IS E'Resumen de cada versión del Markdown, generado por un LLM local en el PC (Paso 12). Una fila por versión; la fila nace al encolar. El resumen vigente es el de la versión vigente del examen. Solo lo ve el nutricionista.';
-- ddl-end --
COMMENT ON COLUMN public.examen_resumen.id_version_markdown IS E'Versión del Markdown que se resume. Una sola fila por versión (índice único). Si llega una versión nueva mientras se resume, la devolución se guarda igual en esta versión, como historial.';
-- ddl-end --
COMMENT ON COLUMN public.examen_resumen.texto IS E'Texto plano del resumen, tal como lo devolvió el worker después de validarlo; desde el prompt v4, con saltos de línea. Solo en listo: un resumen que no pasó la validación no se guarda. Hasta 1500 caracteres; el mínimo (40) lo revisan el worker y la API. La Web lo muestra como texto, nunca como HTML, con sus saltos de línea.';
-- ddl-end --
COMMENT ON COLUMN public.examen_resumen.modelo IS E'Modelo del LLM que generó el resumen, por ejemplo qwen3:8b. Obligatorio en listo. Texto libre, como motor en examen_version_markdown.';
-- ddl-end --
COMMENT ON COLUMN public.examen_resumen.version_prompt IS E'Versión del prompt, por ejemplo v3. Obligatoria en listo. Con el modelo, dice si rehacer el resumen daría otro texto: con temperatura 0, el mismo modelo y el mismo prompt dan el mismo resultado.';
-- ddl-end --
COMMENT ON COLUMN public.examen_resumen.intentos IS E'Tomas del worker. La API lo suma en cada toma y decide cuándo dejar de reintentar.';
-- ddl-end --
COMMENT ON COLUMN public.examen_resumen.fecha_encolado IS E'Cuándo entró a la cola. Ordena la cola. Un reintento la conserva, así que el resumen no pierde su lugar.';
-- ddl-end --
COMMENT ON COLUMN public.examen_resumen.fecha_inicio IS E'Cuándo se tomó en el último intento. Sirve para detectar tomas colgadas (en_curso desde hace demasiado).';
-- ddl-end --
COMMENT ON COLUMN public.examen_resumen.fecha_fin IS E'Cuándo terminó el último intento, bien o mal. Se deja nula al tomar el resumen de nuevo.';
-- ddl-end --
COMMENT ON COLUMN public.examen_resumen.codigo_falla IS E'Código de la falla del último intento: validacion, demasiado_largo, modelo_no_disponible o error_interno (del worker), o tiempo_agotado o guardado_fallido (de la API). Obligatorio en fallido. En en_cola, si tiene valor, es la falla de un intento que se va a reintentar. Nulo en listo.';
-- ddl-end --
COMMENT ON COLUMN public.examen_resumen.mensaje_falla IS E'Mensaje de la falla, de 1 a 300 caracteres. Nunca trae el nombre ni el RUT del paciente, pero puede nombrar parámetros y valores del examen.';
-- ddl-end --
ALTER TABLE public.examen_resumen OWNER TO postgres;
-- ddl-end --

-- object: public.catalogo_cintura_pediatria | type: TABLE --
-- DROP TABLE IF EXISTS public.catalogo_cintura_pediatria CASCADE;
CREATE TABLE public.catalogo_cintura_pediatria (
	sexo character(1) NOT NULL,
	edad_anios smallint NOT NULL,
	p10 numeric(4,1) NOT NULL,
	p25 numeric(4,1) NOT NULL,
	p50 numeric(4,1) NOT NULL,
	p75 numeric(4,1) NOT NULL,
	p90 numeric(4,1) NOT NULL

);
-- ddl-end --
COMMENT ON TABLE public.catalogo_cintura_pediatria IS E'Percentiles de perímetro de cintura por edad cumplida, de 5 a 18 años (Fernández 2004, patrones MINSAL 2018).';
-- ddl-end --
ALTER TABLE public.catalogo_cintura_pediatria OWNER TO postgres;
-- ddl-end --

-- object: public.catalogo_rn_alarcon | type: TABLE --
-- DROP TABLE IF EXISTS public.catalogo_rn_alarcon CASCADE;
CREATE TABLE public.catalogo_rn_alarcon (
	edad_gestacional_sem smallint NOT NULL,
	peso_p3 numeric(6,1) NOT NULL,
	peso_p10 numeric(6,1) NOT NULL,
	peso_p25 numeric(6,1) NOT NULL,
	peso_p50 numeric(6,1) NOT NULL,
	peso_p75 numeric(6,1) NOT NULL,
	peso_p90 numeric(6,1) NOT NULL,
	talla_p10 numeric(4,1) NOT NULL,
	talla_p50 numeric(4,1) NOT NULL,
	talla_p90 numeric(4,1) NOT NULL,
	pc_p10 numeric(4,1) NOT NULL,
	pc_p50 numeric(4,1) NOT NULL,
	pc_p90 numeric(4,1) NOT NULL

);
-- ddl-end --
COMMENT ON TABLE public.catalogo_rn_alarcon IS E'Curva Alarcón-Pittaluga del recién nacido, de 24 a 42 semanas: peso en g, talla y perímetro craneal en cm.';
-- ddl-end --
ALTER TABLE public.catalogo_rn_alarcon OWNER TO postgres;
-- ddl-end --

-- object: public.paciente_resumen | type: TABLE --
-- DROP TABLE IF EXISTS public.paciente_resumen CASCADE;
CREATE TABLE public.paciente_resumen (
	id_paciente_resumen integer NOT NULL DEFAULT nextval('public.paciente_resumen_id_paciente_resumen_seq'::regclass),
	id_paciente integer NOT NULL,
	id_nutricionista integer NOT NULL,
	estado character varying(20) NOT NULL DEFAULT 'en_cola',
	texto text,
	modelo character varying(50),
	version_prompt character varying(20),
	codigo_falla character varying(40),
	mensaje_falla text,
	fecha_pedido timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
	fecha_inicio timestamp,
	fecha_fin timestamp,
	fecha_hora_cita timestamp

);
-- ddl-end --
COMMENT ON TABLE public.paciente_resumen IS E'Pedidos del resumen del paciente para la consulta, generado por un LLM local en el PC. Un pedido por fila; los cerrados quedan como historial. Guarda solo el pedido y su resultado: la ficha se arma en la toma (fn_ficha_paciente) y no se guarda. Solo lo ve quien lo pidió.\n- en_cola: espera al proceso local.\n- en_curso: el proceso local lo está generando.\n- listo: tiene texto. Final.\n- fallido: no se pudo generar; el motivo va en codigo_falla y mensaje_falla. Final.';
-- ddl-end --
COMMENT ON COLUMN public.paciente_resumen.id_paciente IS E'Paciente del resumen.';
-- ddl-end --
COMMENT ON COLUMN public.paciente_resumen.id_nutricionista IS E'Nutricionista que pidió el resumen. La ficha trae solo sus citas. Hay un solo pedido abierto (en_cola o en_curso) por paciente y nutricionista (idx_uniq_paciente_resumen_abierto).';
-- ddl-end --
COMMENT ON COLUMN public.paciente_resumen.estado IS E'en_cola, en_curso, listo o fallido. Los mismos códigos de examen_estado_resumen.';
-- ddl-end --
COMMENT ON COLUMN public.paciente_resumen.texto IS E'Texto plano del resumen, tal como lo devolvió el proceso local después de validarlo. Solo en listo. Hasta 1500 caracteres (char_length); el mínimo (40) lo revisan el proceso local y la API. La Web lo muestra como texto, nunca como HTML.';
-- ddl-end --
COMMENT ON COLUMN public.paciente_resumen.modelo IS E'Modelo del LLM que generó el resumen, por ejemplo qwen3:8b. Obligatorio en listo.';
-- ddl-end --
COMMENT ON COLUMN public.paciente_resumen.version_prompt IS E'Versión del prompt (prompt.toml del proceso local). Obligatoria en listo.';
-- ddl-end --
COMMENT ON COLUMN public.paciente_resumen.codigo_falla IS E'Código de la falla: el del proceso local, o tiempo_agotado y error_ficha, que escribe la base. Minúsculas, números y guion bajo. Solo y siempre en fallido.';
-- ddl-end --
COMMENT ON COLUMN public.paciente_resumen.mensaje_falla IS E'Mensaje de la falla, de 1 a 300 caracteres. Va junto con el código. No trae datos que identifiquen al paciente.';
-- ddl-end --
COMMENT ON COLUMN public.paciente_resumen.fecha_pedido IS E'Cuándo se pidió (instante en UTC). Ordena la cola.';
-- ddl-end --
COMMENT ON COLUMN public.paciente_resumen.fecha_inicio IS E'Cuándo se tomó (instante en UTC). Sirve para detectar un pedido colgado: en_curso por más de 5 min.';
-- ddl-end --
COMMENT ON COLUMN public.paciente_resumen.fecha_fin IS E'Cuándo se cerró, como listo o como fallido (instante en UTC).';
-- ddl-end --
COMMENT ON COLUMN public.paciente_resumen.fecha_hora_cita IS E'Fecha y hora de la cita del pedido, en hora civil de Chile como cita.fecha_hora: no es un instante en UTC, como las otras fechas de la tabla. Con id_paciente e id_nutricionista apunta a la cita (paciente_resumen_cita_fk). La ficha la usa como cita actual. NULL: el pedido no tiene cita (el botón fuera de la ventana de fn_citas_ventana_resumen, un pedido anterior a la migración 09 o una cita que se borró).';
-- ddl-end --
ALTER TABLE public.paciente_resumen OWNER TO postgres;
-- ddl-end --

-- object: public.encuesta_global_subjetiva | type: TABLE --
-- DROP TABLE IF EXISTS public.encuesta_global_subjetiva CASCADE;
CREATE TABLE public.encuesta_global_subjetiva (
	id_encuesta integer NOT NULL DEFAULT nextval('public.encuesta_global_subjetiva_id_encuesta_seq'::regclass),
	id_paciente integer NOT NULL,
	fecha timestamp NOT NULL DEFAULT (clock_timestamp() AT TIME ZONE 'America/Santiago'::text),
	tipo character varying(20) NOT NULL,
	respuestas jsonb NOT NULL,
	puntaje smallint,
	resultado character varying(80) NOT NULL

);
-- ddl-end --
COMMENT ON TABLE public.encuesta_global_subjetiva IS E'Encuesta Global Subjetiva. hemodialisis suma 8 ítems de 1 a 5. predialisis y hospitalizado guardan la clase elegida, sin suma.';
-- ddl-end --
ALTER TABLE public.encuesta_global_subjetiva OWNER TO postgres;
-- ddl-end --

-- object: public.nutricionista_documento | type: TABLE --
-- DROP TABLE IF EXISTS public.nutricionista_documento CASCADE;
CREATE TABLE public.nutricionista_documento (
	id_documento integer NOT NULL DEFAULT nextval('public.nutricionista_documento_id_documento_seq'::regclass),
	id_nutricionista integer NOT NULL,
	nombre_archivo character varying(255) NOT NULL,
	tipo_mime character varying(100) NOT NULL,
	archivo bytea NOT NULL,
	fecha_subida timestamp with time zone NOT NULL DEFAULT now(),
	fecha_revision timestamp with time zone,
	revisado_por character varying(100),
	motivo_rechazo text

);
-- ddl-end --
ALTER TABLE public.nutricionista_documento OWNER TO postgres;
-- ddl-end --

-- object: public.administrador | type: TABLE --
-- DROP TABLE IF EXISTS public.administrador CASCADE;
CREATE TABLE public.administrador (
	id_administrador integer NOT NULL DEFAULT nextval('public.administrador_id_administrador_seq'::regclass),
	nombre character varying(100) NOT NULL,
	correo character varying(255) NOT NULL,
	contrasena character varying(255) NOT NULL,
	activo boolean NOT NULL DEFAULT true,
	fecha_creacion timestamp with time zone NOT NULL DEFAULT now()

);
-- ddl-end --
ALTER TABLE public.administrador OWNER TO postgres;
-- ddl-end --

