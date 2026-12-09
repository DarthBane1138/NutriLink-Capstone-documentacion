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
	id_nutricionista integer

);
-- ddl-end --
COMMENT ON COLUMN public.alimento.medida IS E'Acá, pondremos si es: - Cucharada - Taza - Otras (medida y descripción, ej: 1/2 rebanada)';
-- ddl-end --
COMMENT ON COLUMN public.alimento.masa IS E'A cuantos gramos equivale la porción casera en este alimento';
-- ddl-end --
COMMENT ON COLUMN public.alimento.numero_medida IS E'ej: cuantas cucharadas';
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
	circunferencia_cintura_cm numeric NOT NULL,
	perimetro_braquial_mm numeric NOT NULL,
	pliegue_tricipital_mm numeric NOT NULL,
	pliegue_bicipital_mm numeric NOT NULL,
	pliegue_suprailiaco_mm numeric NOT NULL,
	pliegue_subescapular_mm numeric NOT NULL

);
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
	antropometria_id_paciente integer NOT NULL

);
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
	telefono character varying(30)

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
	contrasena character varying(30) NOT NULL,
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
	id_factor_patologico integer

);
-- ddl-end --
COMMENT ON COLUMN public.paciente.semana_gestacion IS E'Se refiere a la etapa del embarazo, que influyen en el requerimiento calórico y nutricional. Las opciones son:\n- 1 (primer trimestre) ------ 0 - 12 semanas\n- 2 (segundo trimestre) --- 13 - 27 semanas\n- 3 (tercer semestre) ------ 28 - 40 semanas\nQuedó como semana, me parece que es mejor trabajar con este dato ya que posteriormente con esto calcalculamos el trimestre';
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
	id_actividad_fisica integer NOT NULL,
	id_factor_patologico integer NOT NULL,
	semana_gestacion numeric(3,1),
	condicion_embarazo character(1) NOT NULL,
	fecha date NOT NULL

);
-- ddl-end --
ALTER TABLE public.historial_clinico OWNER TO postgres;
-- ddl-end --

