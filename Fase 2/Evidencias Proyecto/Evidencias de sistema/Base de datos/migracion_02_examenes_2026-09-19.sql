-- =============================================================================
-- Migración 02: módulo de exámenes médicos  (2026-09-19)
-- Fase 2 del Plan-Modulo-Examenes-NutriLink.md
--
-- Qué crea:
--   3 catálogos  -> examen_estado_archivo, examen_estado_ocr, examen_tipo
--   1 tabla      -> examen (metadatos del archivo; el binario vive en Cloudflare R2)
--   4 secuencias, 4 índices, las FK y los CHECK correspondientes
--
-- Qué NO crea: nada relacionado con los valores que extraiga el OCR. Un PDF de
-- laboratorio trae muchos analitos y el archivo no es el resultado; esa tabla va
-- después y referenciará a examen.
--
-- Convenciones seguidas (tomadas de table_create.sql, sequence_create.sql,
-- constraint_*.sql e index_create.sql):
--   - español, snake_case, esquema public, OWNER TO postgres explícito
--   - PK integer llamada id_<singular>, alimentada por una secuencia standalone
--     (CREATE SEQUENCE ... OWNED BY NONE + DEFAULT nextval(...)), no serial ni identity
--   - columnas FK con el estilo nuevo del esquema: id_<pk> a secas, como en
--     historial_clinico y centro_atencion, no paciente_id_paciente
--   - timestamp sin zona horaria, igual que cita.fecha_hora
--   - índices con FILLFACTOR = 90
--   - catálogos planos id + descripcion, como diagnostico o tiempo_comida
--
-- Requiere PostgreSQL 15 o superior (por ON DELETE SET NULL con lista de columnas
-- en el paso 5 y por gen_random_uuid() nativo en el paso 4).
--
-- Ejecutar completo. Es idempotente: se puede correr de nuevo sin romper nada.
-- Va todo dentro de una transacción, así que si algo falla no queda medio aplicado.
-- =============================================================================

BEGIN;


-- -----------------------------------------------------------------------------
-- 1. Secuencias
-- -----------------------------------------------------------------------------

CREATE SEQUENCE IF NOT EXISTS public.examen_estado_archivo_id_estado_archivo_seq
	INCREMENT BY 1
	MINVALUE 1
	MAXVALUE 2147483647
	START WITH 1
	CACHE 1
	NO CYCLE
	OWNED BY NONE;
ALTER SEQUENCE public.examen_estado_archivo_id_estado_archivo_seq OWNER TO postgres;

CREATE SEQUENCE IF NOT EXISTS public.examen_estado_ocr_id_estado_ocr_seq
	INCREMENT BY 1
	MINVALUE 1
	MAXVALUE 2147483647
	START WITH 1
	CACHE 1
	NO CYCLE
	OWNED BY NONE;
ALTER SEQUENCE public.examen_estado_ocr_id_estado_ocr_seq OWNER TO postgres;

CREATE SEQUENCE IF NOT EXISTS public.examen_tipo_id_tipo_examen_seq
	INCREMENT BY 1
	MINVALUE 1
	MAXVALUE 2147483647
	START WITH 1
	CACHE 1
	NO CYCLE
	OWNED BY NONE;
ALTER SEQUENCE public.examen_tipo_id_tipo_examen_seq OWNER TO postgres;

CREATE SEQUENCE IF NOT EXISTS public.examen_id_examen_seq
	INCREMENT BY 1
	MINVALUE 1
	MAXVALUE 2147483647
	START WITH 1
	CACHE 1
	NO CYCLE
	OWNED BY NONE;
ALTER SEQUENCE public.examen_id_examen_seq OWNER TO postgres;


-- -----------------------------------------------------------------------------
-- 2. Catálogos
--
-- Los catálogos que ya existen (diagnostico, especialidad, tiempo_comida) tienen
-- solo id + descripcion, y el código los referencia por id. Acá agrego además una
-- columna "codigo": la API necesita preguntar "¿está confirmado?" sin depender de
-- que el id 2 sea el confirmado, y "descripcion" es texto para mostrar al usuario,
-- que puede cambiar de redacción. El codigo es el identificador estable para el
-- código fuente; la descripcion es para la interfaz.
--
-- Hoy los estados en esta base son strings libres (cita.estado, disponibilidad.estado,
-- ambos varchar(30) sin validación). Estos catálogos son un patrón nuevo, no hay
-- precedente que copiar; por eso la decisión de agregar codigo.
-- -----------------------------------------------------------------------------

-- 2.1 Estado del archivo en R2
CREATE TABLE IF NOT EXISTS public.examen_estado_archivo (
	id_estado_archivo integer NOT NULL DEFAULT nextval('public.examen_estado_archivo_id_estado_archivo_seq'::regclass),
	codigo character varying(20) NOT NULL,
	descripcion character varying(50) NOT NULL
);
ALTER TABLE public.examen_estado_archivo OWNER TO postgres;

COMMENT ON TABLE public.examen_estado_archivo IS E'Catálogo del ciclo de vida del archivo en el bucket:\n- pendiente: se emitió la URL prefirmada de subida pero el archivo todavía no se confirma. La fila existe antes que el objeto.\n- confirmado: el objeto está en R2 y pasó la validación de magic bytes.\n- error: la subida falló o el archivo no pasó validación. La fila queda para auditoría.';
COMMENT ON COLUMN public.examen_estado_archivo.codigo IS E'Identificador estable para el código de la API. No cambiar nunca; si hay que reescribir el texto visible, cambiar descripcion.';

-- 2.2 Estado del procesamiento OCR
CREATE TABLE IF NOT EXISTS public.examen_estado_ocr (
	id_estado_ocr integer NOT NULL DEFAULT nextval('public.examen_estado_ocr_id_estado_ocr_seq'::regclass),
	codigo character varying(20) NOT NULL,
	descripcion character varying(50) NOT NULL
);
ALTER TABLE public.examen_estado_ocr OWNER TO postgres;

COMMENT ON TABLE public.examen_estado_ocr IS E'Catálogo del estado del pipeline de OCR. Separado del estado del archivo a propósito: un archivo puede estar perfectamente confirmado en R2 y tener el OCR fallido, o al revés.';

-- 2.3 Tipos de examen
CREATE TABLE IF NOT EXISTS public.examen_tipo (
	id_tipo_examen integer NOT NULL DEFAULT nextval('public.examen_tipo_id_tipo_examen_seq'::regclass),
	codigo character varying(40) NOT NULL,
	descripcion character varying(100) NOT NULL
);
ALTER TABLE public.examen_tipo OWNER TO postgres;

COMMENT ON TABLE public.examen_tipo IS E'Catálogo extensible de tipos de examen. Agregar un tipo es insertar una fila, no tocar el esquema. La FK desde examen es nulable: un examen puede quedar sin clasificar y etiquetarse después, incluso automáticamente por el OCR.';


-- -----------------------------------------------------------------------------
-- 3. PK, UNIQUE y semillas de los catálogos
--
-- Los ids van explícitos y fijos porque la API los va a usar como constantes.
-- El setval al final deja la secuencia lista para los tipos que agregues después.
-- -----------------------------------------------------------------------------

ALTER TABLE public.examen_estado_archivo DROP CONSTRAINT IF EXISTS examen_estado_archivo_pkey CASCADE;
ALTER TABLE public.examen_estado_archivo ADD CONSTRAINT examen_estado_archivo_pkey PRIMARY KEY (id_estado_archivo);

ALTER TABLE public.examen_estado_archivo DROP CONSTRAINT IF EXISTS uq_examen_estado_archivo_codigo CASCADE;
ALTER TABLE public.examen_estado_archivo ADD CONSTRAINT uq_examen_estado_archivo_codigo UNIQUE (codigo);

ALTER TABLE public.examen_estado_ocr DROP CONSTRAINT IF EXISTS examen_estado_ocr_pkey CASCADE;
ALTER TABLE public.examen_estado_ocr ADD CONSTRAINT examen_estado_ocr_pkey PRIMARY KEY (id_estado_ocr);

ALTER TABLE public.examen_estado_ocr DROP CONSTRAINT IF EXISTS uq_examen_estado_ocr_codigo CASCADE;
ALTER TABLE public.examen_estado_ocr ADD CONSTRAINT uq_examen_estado_ocr_codigo UNIQUE (codigo);

ALTER TABLE public.examen_tipo DROP CONSTRAINT IF EXISTS examen_tipo_pkey CASCADE;
ALTER TABLE public.examen_tipo ADD CONSTRAINT examen_tipo_pkey PRIMARY KEY (id_tipo_examen);

ALTER TABLE public.examen_tipo DROP CONSTRAINT IF EXISTS uq_examen_tipo_codigo CASCADE;
ALTER TABLE public.examen_tipo ADD CONSTRAINT uq_examen_tipo_codigo UNIQUE (codigo);


INSERT INTO public.examen_estado_archivo (id_estado_archivo, codigo, descripcion) VALUES
	(1, 'pendiente',  'Pendiente de subida'),
	(2, 'confirmado', 'Confirmado'),
	(3, 'error',      'Error en la subida')
ON CONFLICT (id_estado_archivo) DO NOTHING;

SELECT setval('public.examen_estado_archivo_id_estado_archivo_seq',
	(SELECT COALESCE(MAX(id_estado_archivo), 1) FROM public.examen_estado_archivo));


INSERT INTO public.examen_estado_ocr (id_estado_ocr, codigo, descripcion) VALUES
	(1, 'pendiente', 'Pendiente de procesar'),
	(2, 'procesado', 'Procesado'),
	(3, 'fallido',   'Procesamiento fallido')
ON CONFLICT (id_estado_ocr) DO NOTHING;

SELECT setval('public.examen_estado_ocr_id_estado_ocr_seq',
	(SELECT COALESCE(MAX(id_estado_ocr), 1) FROM public.examen_estado_ocr));


-- Revisá esta lista: son los exámenes que me parecen razonables para el uso
-- nutricional, pero vos sabés cuáles pide realmente la nutricionista. Agregar,
-- sacar o renombrar filas acá no tiene ningún costo.
INSERT INTO public.examen_tipo (id_tipo_examen, codigo, descripcion) VALUES
	(1,  'hemograma',        'Hemograma completo'),
	(2,  'perfil_bioquimico','Perfil bioquímico'),
	(3,  'perfil_lipidico',  'Perfil lipídico'),
	(4,  'perfil_hepatico',  'Perfil hepático'),
	(5,  'glicemia',         'Glicemia en ayunas'),
	(6,  'hba1c',            'Hemoglobina glicosilada (HbA1c)'),
	(7,  'insulinemia',      'Insulinemia'),
	(8,  'perfil_tiroideo',  'Perfil tiroideo (TSH, T4 libre)'),
	(9,  'orina_completa',   'Orina completa'),
	(10, 'electrolitos',     'Electrolitos plasmáticos'),
	(11, 'ferritina',        'Ferritina y cinética de fierro'),
	(12, 'vitamina_d',       'Vitamina D (25-OH)'),
	(13, 'vitamina_b12',     'Vitamina B12 y ácido fólico'),
	(14, 'microalbuminuria', 'Microalbuminuria'),
	(15, 'densitometria',    'Densitometría ósea'),
	(16, 'ecografia',        'Ecografía'),
	(99, 'otro',             'Otro examen')
ON CONFLICT (id_tipo_examen) DO NOTHING;

SELECT setval('public.examen_tipo_id_tipo_examen_seq',
	(SELECT COALESCE(MAX(id_tipo_examen), 1) FROM public.examen_tipo));


-- -----------------------------------------------------------------------------
-- 4. Tabla examen
--
-- Sobre la PK: el esquema entero usa id_<x> integer, y lo respeto. El UUID va
-- como columna aparte con índice único, que además es lo que pide el plan
-- ("índices únicos en UUID y en clave de objeto" implica que el UUID no es la PK).
-- El id integer es para los JOIN internos; el UUID es lo único que viaja al nombre
-- del objeto en R2, que es lo que no debe ser adivinable.
--
-- Sobre las dos fechas: fecha_examen es cuándo se tomó la muestra y es la que
-- ordena el historial clínico; fecha_carga es cuándo entró al sistema y sirve para
-- auditoría y para el job de limpieza de huérfanos (Fase 7).
-- -----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.examen (
	id_examen integer NOT NULL DEFAULT nextval('public.examen_id_examen_seq'::regclass),
	uuid_examen uuid NOT NULL DEFAULT gen_random_uuid(),

	-- A quién pertenece. El examen cuelga del paciente, no de la atención.
	id_paciente integer NOT NULL,

	-- Atención en la que se cargó. Es contexto, no propiedad: puede quedar vacío
	-- porque el examen llegó entre consultas o es previo a la primera. Junto con
	-- id_paciente arman la FK compuesta a cita (ver paso 5).
	id_nutricionista_cita integer,
	fecha_hora_cita timestamp,

	-- Ubicación del objeto en el bucket
	clave_objeto character varying(255) NOT NULL,
	bucket character varying(63) NOT NULL,

	-- Identificación del archivo
	nombre_original character varying(255) NOT NULL,
	nombre_examen character varying(150) NOT NULL,
	id_tipo_examen integer,

	-- Características del archivo. tipo_mime se declara al pedir la URL prefirmada
	-- porque hay que firmarla con un content-type; tamano_bytes y hash_sha256 en
	-- cambio quedan nulos hasta la confirmación, porque recién ahí se conocen los
	-- valores reales del objeto. Lo que el cliente declara antes de subir no es
	-- un dato confiable y no se guarda como si lo fuera.
	tipo_mime character varying(100) NOT NULL,
	tamano_bytes bigint,
	hash_sha256 character(64),

	-- Cuándo se tomó la muestra. Nulable: el OCR podrá proponerla más adelante.
	fecha_examen date,

	-- Estados
	id_estado_archivo integer NOT NULL DEFAULT 1,
	id_estado_ocr integer NOT NULL DEFAULT 1,

	-- Quién lo subió. Exactamente una de las dos tiene valor; el rol queda
	-- implícito en cuál, sin una columna extra que pueda contradecirlas.
	id_nutricionista_carga integer,
	id_paciente_carga integer,

	-- Auditoría y borrado lógico
	fecha_carga timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
	fecha_actualizacion timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
	eliminado boolean NOT NULL DEFAULT false,
	fecha_eliminacion timestamp
);
ALTER TABLE public.examen OWNER TO postgres;

COMMENT ON TABLE public.examen IS E'Metadatos de los exámenes médicos del paciente. El archivo vive en Cloudflare R2; acá solo la referencia al objeto. Nunca guardar el binario en esta tabla.';
COMMENT ON COLUMN public.examen.uuid_examen IS E'Parte no adivinable del nombre del objeto. El id del paciente sí es adivinable, por eso el nombre del archivo no puede serlo. La defensa real contra IDOR igual es la verificación de propiedad en la API, no esto.';
COMMENT ON COLUMN public.examen.clave_objeto IS E'Ruta completa dentro del bucket, con el formato examenes/{id_paciente}/{uuid_examen}.{ext}';
COMMENT ON COLUMN public.examen.bucket IS E'Nombre del bucket. Se guarda por fila para poder migrar de bucket o de proveedor sin perder de vista dónde quedó cada archivo viejo. Hoy siempre es nutrilink-examenes-dev: hay un solo bucket, el sufijo -dev es histórico y el nombre de un bucket no se puede cambiar.';
COMMENT ON COLUMN public.examen.nombre_original IS E'El nombre con que venía el archivo del computador del usuario. Solo informativo, nunca se usa para construir la ruta en R2.';
COMMENT ON COLUMN public.examen.nombre_examen IS E'Nombre libre que pone quien sube el archivo. Siempre se llena, aun cuando id_tipo_examen quede nulo.';
COMMENT ON COLUMN public.examen.tamano_bytes IS E'Tamaño real del objeto, leído de R2 en la confirmación. Nulo mientras el archivo esté pendiente.';
COMMENT ON COLUMN public.examen.hash_sha256 IS E'SHA-256 en hexadecimal (64 caracteres), calculado en la confirmación. Sirve para detectar duplicados y para verificar integridad.';
COMMENT ON COLUMN public.examen.fecha_examen IS E'Cuándo se tomó la muestra, no cuándo se subió el archivo. Es la fecha que ordena el historial. Nulable porque muchas veces no se sabe al momento de cargar; el OCR podrá proponerla.';
COMMENT ON COLUMN public.examen.fecha_carga IS E'Timestamp automático de creación de la fila. Se usa para auditoría y para el job de limpieza de huérfanos.';
COMMENT ON COLUMN public.examen.fecha_actualizacion IS E'La actualiza la API en cada UPDATE. No hay trigger: esta base no usa triggers en ninguna tabla y no quise introducir el primero acá.';
COMMENT ON COLUMN public.examen.eliminado IS E'Borrado lógico. Todas las consultas del módulo deben filtrar por eliminado = false. El objeto en R2 no se borra en este paso; el plazo de retención es una política aparte que todavía no está definida.';


-- -----------------------------------------------------------------------------
-- 5. PK, FK y CHECK de examen
-- -----------------------------------------------------------------------------

ALTER TABLE public.examen DROP CONSTRAINT IF EXISTS examen_pkey CASCADE;
ALTER TABLE public.examen ADD CONSTRAINT examen_pkey PRIMARY KEY (id_examen);

-- 5.1 Dueño del examen. CASCADE igual que todas las demás FK hacia paciente:
--     si se borra el paciente, sus exámenes se van con él.
ALTER TABLE public.examen DROP CONSTRAINT IF EXISTS examen_paciente_fk CASCADE;
ALTER TABLE public.examen ADD CONSTRAINT examen_paciente_fk FOREIGN KEY (id_paciente)
REFERENCES public.paciente (id_paciente) MATCH SIMPLE
ON DELETE CASCADE ON UPDATE NO ACTION;

-- 5.2 Atención en la que se cargó.
--
--     cita tiene PK compuesta de tres columnas
--     (paciente_id_paciente, nutricionista_id_nutricionista, fecha_hora).
--     En vez de repetir el paciente en una cuarta columna, reutilizo el id_paciente
--     que la tabla ya tiene. Eso no ahorra solo espacio: hace imposible por esquema
--     asociar un examen a una cita de otro paciente.
--
--     MATCH SIMPLE hace que la FK no se verifique si alguna columna es NULL, que es
--     justo el comportamiento que se busca acá para que la referencia sea opcional.
--     Es además el modo que usa todo el resto del esquema.
--
--     ON DELETE SET NULL con lista de columnas anula solo las dos de la cita y deja
--     id_paciente intacto. Si se borra una cita, el examen sobrevive sin contexto;
--     el archivo médico del paciente no puede desaparecer porque se borró una agenda.
ALTER TABLE public.examen DROP CONSTRAINT IF EXISTS examen_cita_fk CASCADE;
ALTER TABLE public.examen ADD CONSTRAINT examen_cita_fk
FOREIGN KEY (id_paciente, id_nutricionista_cita, fecha_hora_cita)
REFERENCES public.cita (paciente_id_paciente, nutricionista_id_nutricionista, fecha_hora) MATCH SIMPLE
ON DELETE SET NULL (id_nutricionista_cita, fecha_hora_cita) ON UPDATE NO ACTION;

-- 5.3 Catálogos. NO ACTION, igual que el resto de las FK hacia catálogos.
ALTER TABLE public.examen DROP CONSTRAINT IF EXISTS examen_tipo_fk CASCADE;
ALTER TABLE public.examen ADD CONSTRAINT examen_tipo_fk FOREIGN KEY (id_tipo_examen)
REFERENCES public.examen_tipo (id_tipo_examen) MATCH SIMPLE
ON DELETE NO ACTION ON UPDATE NO ACTION;

ALTER TABLE public.examen DROP CONSTRAINT IF EXISTS examen_estado_archivo_fk CASCADE;
ALTER TABLE public.examen ADD CONSTRAINT examen_estado_archivo_fk FOREIGN KEY (id_estado_archivo)
REFERENCES public.examen_estado_archivo (id_estado_archivo) MATCH SIMPLE
ON DELETE NO ACTION ON UPDATE NO ACTION;

ALTER TABLE public.examen DROP CONSTRAINT IF EXISTS examen_estado_ocr_fk CASCADE;
ALTER TABLE public.examen ADD CONSTRAINT examen_estado_ocr_fk FOREIGN KEY (id_estado_ocr)
REFERENCES public.examen_estado_ocr (id_estado_ocr) MATCH SIMPLE
ON DELETE NO ACTION ON UPDATE NO ACTION;

-- 5.4 Quién lo subió.
--
--     SET NULL, no CASCADE: el examen es del paciente. El nutricionista es quien
--     lo solicita o lo sube, no su dueño. Que se dé de baja al profesional no puede
--     llevarse la ficha del paciente. El examen sobrevive sin autor conocido.
ALTER TABLE public.examen DROP CONSTRAINT IF EXISTS examen_nutricionista_carga_fk CASCADE;
ALTER TABLE public.examen ADD CONSTRAINT examen_nutricionista_carga_fk FOREIGN KEY (id_nutricionista_carga)
REFERENCES public.nutricionista (id_nutricionista) MATCH SIMPLE
ON DELETE SET NULL ON UPDATE NO ACTION;

ALTER TABLE public.examen DROP CONSTRAINT IF EXISTS examen_paciente_carga_fk CASCADE;
ALTER TABLE public.examen ADD CONSTRAINT examen_paciente_carga_fk FOREIGN KEY (id_paciente_carga)
REFERENCES public.paciente (id_paciente) MATCH SIMPLE
ON DELETE CASCADE ON UPDATE NO ACTION;

-- 5.5 Nunca las dos columnas de carga a la vez.
--
--     Dice <= 1 y no = 1 a propósito, no es un descuido. La API siempre inserta con
--     una de las dos llena, así que en la práctica el invariante es "exactamente una".
--     El cero solo puede aparecer por el SET NULL del paso 5.4, cuando se borró al
--     nutricionista que subió el archivo. Con = 1 ese borrado fallaría y el CHECK
--     terminaría obligando a conservar exámenes atados a un profesional dado de baja.
--
--     Lo que el esquema sí impide en todos los casos es que las dos tengan valor,
--     que es la contradicción real: un archivo no lo subieron un nutricionista y un
--     paciente al mismo tiempo. El rol sigue implícito en cuál de las dos está llena.
--
--     Para detectar filas sin autor (esperables solo si borraste nutricionistas):
--       SELECT * FROM public.examen
--        WHERE num_nonnulls(id_nutricionista_carga, id_paciente_carga) = 0;
ALTER TABLE public.examen DROP CONSTRAINT IF EXISTS ck_examen_un_solo_cargador CASCADE;
ALTER TABLE public.examen ADD CONSTRAINT ck_examen_un_solo_cargador
CHECK (num_nonnulls(id_nutricionista_carga, id_paciente_carga) <= 1);

-- 5.6 Las dos columnas de la cita van juntas o no van.
--     Sin esto se podría guardar media referencia, que la FK con MATCH SIMPLE
--     dejaría pasar sin chistar.
ALTER TABLE public.examen DROP CONSTRAINT IF EXISTS ck_examen_cita_completa CASCADE;
ALTER TABLE public.examen ADD CONSTRAINT ck_examen_cita_completa
CHECK (num_nonnulls(id_nutricionista_cita, fecha_hora_cita) IN (0, 2));

-- 5.7 Coherencia del borrado lógico: si está eliminado tiene fecha, y si no, no.
ALTER TABLE public.examen DROP CONSTRAINT IF EXISTS ck_examen_eliminado_coherente CASCADE;
ALTER TABLE public.examen ADD CONSTRAINT ck_examen_eliminado_coherente
CHECK ((eliminado = false AND fecha_eliminacion IS NULL)
	OR (eliminado = true AND fecha_eliminacion IS NOT NULL));

-- 5.8 El tamaño, si viene, es positivo.
ALTER TABLE public.examen DROP CONSTRAINT IF EXISTS ck_examen_tamano_positivo CASCADE;
ALTER TABLE public.examen ADD CONSTRAINT ck_examen_tamano_positivo
CHECK (tamano_bytes IS NULL OR tamano_bytes > 0);


-- -----------------------------------------------------------------------------
-- 6. Índices
-- -----------------------------------------------------------------------------

-- 6.1 El UUID tiene que ser único o dos exámenes podrían apuntar al mismo objeto.
CREATE UNIQUE INDEX IF NOT EXISTS idx_uniq_examen_uuid ON public.examen
USING btree
(
	uuid_examen
)
WITH (FILLFACTOR = 90);

-- 6.2 La clave del objeto también. Esta es la que de verdad impide que dos filas
--     se pisen el mismo archivo en el bucket.
CREATE UNIQUE INDEX IF NOT EXISTS idx_uniq_examen_clave_objeto ON public.examen
USING btree
(
	clave_objeto
)
WITH (FILLFACTOR = 90);

-- 6.3 La consulta central del módulo: los exámenes de un paciente del más reciente
--     al más antiguo. NULLS LAST deja abajo los que todavía no tienen fecha de toma
--     de muestra. No lo hago parcial por eliminado para que también sirva de apoyo
--     al CASCADE de la FK hacia paciente.
CREATE INDEX IF NOT EXISTS idx_examen_paciente_fecha ON public.examen
USING btree
(
	id_paciente,
	fecha_examen DESC NULLS LAST
)
WITH (FILLFACTOR = 90);

-- 6.4 Apoyo para la FK compuesta a cita. Sin este índice, cada borrado de una cita
--     obliga a recorrer la tabla entera de exámenes para aplicar el SET NULL.
CREATE INDEX IF NOT EXISTS idx_examen_cita ON public.examen
USING btree
(
	id_paciente,
	id_nutricionista_cita,
	fecha_hora_cita
)
WITH (FILLFACTOR = 90);


COMMIT;


-- =============================================================================
-- Verificación. Correr después del COMMIT; no modifican nada.
-- =============================================================================

-- Las cuatro tablas creadas
-- SELECT table_name FROM information_schema.tables
--  WHERE table_schema = 'public' AND table_name LIKE 'examen%' ORDER BY table_name;

-- Las semillas
-- SELECT * FROM public.examen_estado_archivo ORDER BY id_estado_archivo;
-- SELECT * FROM public.examen_estado_ocr ORDER BY id_estado_ocr;
-- SELECT * FROM public.examen_tipo ORDER BY id_tipo_examen;

-- Las constraints de examen: deben quedar 12, o sea 1 PK + 7 FK + 4 CHECK.
-- (En PostgreSQL 17 o superior van a salir además las NOT NULL, que en esta vista
--  no aparecían antes. Si ves más de 12, contá solo contype p, f y c.)
-- SELECT conname, contype FROM pg_constraint
--  WHERE conrelid = 'public.examen'::regclass ORDER BY contype, conname;

-- Los índices: 5 en total, los 4 creados en el paso 6 más el de la PK
-- SELECT indexname FROM pg_indexes
--  WHERE schemaname = 'public' AND tablename = 'examen' ORDER BY indexname;

-- Que las secuencias quedaron donde corresponde
-- SELECT last_value FROM public.examen_tipo_id_tipo_examen_seq;  -- debería decir 99


-- =============================================================================
-- QUÉ PASA AL BORRAR CADA COSA — resumen, para no tener que deducirlo de las FK
--
--   Se borra el PACIENTE      -> sus exámenes se borran con él (CASCADE, paso 5.1).
--                                Los objetos quedan huérfanos en R2 y los limpia el
--                                job de la Fase 7.
--
--   Se borra el NUTRICIONISTA -> los exámenes SOBREVIVEN. El examen es del paciente;
--                                el nutricionista es quien lo solicita o lo sube.
--                                id_nutricionista_carga queda en NULL (paso 5.4).
--                                En la interfaz eso se muestra con COALESCE, algo
--                                como 'Profesional dado de baja'; no hay ni hace
--                                falta una fila centinela en la tabla nutricionista.
--
--   Se borra una CITA         -> el examen sobrevive y pierde solo el contexto:
--                                id_nutricionista_cita y fecha_hora_cita quedan en
--                                NULL, id_paciente queda intacto (paso 5.2). En la
--                                práctica esto solo ocurre dentro de los flujos de
--                                fn_eliminar_nutricionista y fn_eliminar_paciente,
--                                que son los únicos que borran citas.
--
--   Se borra un TIPO o un     -> falla si hay exámenes que lo usan (NO ACTION,
--   ESTADO del catálogo          paso 5.3). Es lo que corresponde: un catálogo en
--                                uso no se borra, se deja de ofrecer.
-- =============================================================================


-- =============================================================================
-- Rollback. Solo si hay que deshacer la migración completa.
-- Borra los exámenes registrados; los objetos en R2 quedan huérfanos y hay que
-- limpiarlos aparte desde la consola de Cloudflare.
--
-- BEGIN;
-- DROP TABLE IF EXISTS public.examen CASCADE;
-- DROP TABLE IF EXISTS public.examen_tipo CASCADE;
-- DROP TABLE IF EXISTS public.examen_estado_ocr CASCADE;
-- DROP TABLE IF EXISTS public.examen_estado_archivo CASCADE;
-- DROP SEQUENCE IF EXISTS public.examen_id_examen_seq CASCADE;
-- DROP SEQUENCE IF EXISTS public.examen_tipo_id_tipo_examen_seq CASCADE;
-- DROP SEQUENCE IF EXISTS public.examen_estado_ocr_id_estado_ocr_seq CASCADE;
-- DROP SEQUENCE IF EXISTS public.examen_estado_archivo_id_estado_archivo_seq CASCADE;
-- COMMIT;
-- =============================================================================
