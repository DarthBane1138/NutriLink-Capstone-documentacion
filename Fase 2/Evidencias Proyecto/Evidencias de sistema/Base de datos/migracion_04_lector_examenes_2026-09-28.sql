-- =============================================================================
-- Migración 04: lector de exámenes  (2026-09-28)
-- Paso 1 del "Plan de implementación" de ../propuesta-lectura-examenes.md
--
-- Qué hace:
--   1. examen_estado_ocr   -> renombra 2 y 3 y agrega los estados que faltan
--   2. examen              -> columnas de la cola y marca "requiere GPU" (solo ADD)
--   3. examen_aviso_calidad    -> catálogo nuevo con el texto del aviso
--   4. examen_version_markdown -> tabla nueva con las versiones del Markdown
--   5. examen_configuracion    -> tabla de una fila con el modo automático (global)
--
-- Qué NO hace: la toma atómica de la cola no es una función de la base. Vive en el
-- módulo de cola de la API, con UPDATE ... FOR UPDATE SKIP LOCKED, igual que el
-- resto del módulo de exámenes, que usa SQL directo.
--
-- Convenciones: las mismas de la migración 02 (español, snake_case, PK id_<x> con
-- secuencia independiente, catálogos codigo + descripcion con ids fijos, timestamp
-- sin zona horaria, índices con FILLFACTOR = 90, sin triggers).
--
-- Ejecutar completo. Es idempotente y va en una transacción: si algo falla, no
-- queda nada a medias.
-- =============================================================================

BEGIN;


-- -----------------------------------------------------------------------------
-- 1. Estados de procesamiento: se reutiliza examen_estado_ocr
--
-- Los ids 2 (procesado) y 3 (fallido) cambian de código. Es seguro solo si ningún
-- examen está en esos estados, lo que hoy se cumple porque todavía no se procesa
-- nada. La guarda lo comprueba y, si no se cumple, aborta la migración completa.
-- En una segunda ejecución los códigos ya son los nuevos y la guarda no actúa.
-- -----------------------------------------------------------------------------

DO $guarda$
BEGIN
	IF EXISTS (SELECT 1 FROM public.examen_estado_ocr
	            WHERE (id_estado_ocr = 2 AND codigo = 'procesado')
	               OR (id_estado_ocr = 3 AND codigo = 'fallido'))
	   AND EXISTS (SELECT 1 FROM public.examen WHERE id_estado_ocr IN (2, 3)) THEN
		RAISE EXCEPTION 'Hay exámenes en estado procesado o fallido; revisar antes de renombrar los estados.';
	END IF;
END
$guarda$;

UPDATE public.examen_estado_ocr SET codigo = 'listo', descripcion = 'Listo'
 WHERE id_estado_ocr = 2;
UPDATE public.examen_estado_ocr SET codigo = 'error', descripcion = 'Error al procesar'
 WHERE id_estado_ocr = 3;

INSERT INTO public.examen_estado_ocr (id_estado_ocr, codigo, descripcion) VALUES
	(4, 'procesando',    'Procesando'),
	(5, 'provisorio',    'Provisorio, requiere GPU'),
	(6, 'calidad_baja',  'Calidad baja'),
	(7, 'no_procesable', 'No procesable')
ON CONFLICT (id_estado_ocr) DO NOTHING;

SELECT setval('public.examen_estado_ocr_id_estado_ocr_seq',
	(SELECT COALESCE(MAX(id_estado_ocr), 1) FROM public.examen_estado_ocr));

COMMENT ON TABLE public.examen_estado_ocr IS E'Estado del paso del examen a Markdown. Separado del estado del archivo a propósito: un archivo puede estar confirmado en R2 y su procesamiento fallido.\nIntermedios:\n- pendiente: sin procesar. Está en la cola solo si examen.fecha_encolado tiene valor.\n- procesando: tomado por el procesador o por el worker GPU.\n- error: el intento falló; se reintenta volviendo a encolar.\nFinales:\n- listo: Markdown con calidad suficiente.\n- provisorio: Markdown de calidad baja en CPU; el examen queda con requiere_gpu.\n- calidad_baja: la GPU tampoco logró una lectura confiable.\n- no_procesable: archivo ilegible o que no es un examen; no genera versión.';


-- -----------------------------------------------------------------------------
-- 2. Columnas nuevas en examen
--
-- Solo se agregan columnas; ninguna existente cambia. requiere_gpu es independiente
-- del estado porque el nutricionista puede pedir la GPU para cualquier examen.
-- -----------------------------------------------------------------------------

ALTER TABLE public.examen ADD COLUMN IF NOT EXISTS fecha_encolado timestamp;
ALTER TABLE public.examen ADD COLUMN IF NOT EXISTS intentos_procesamiento smallint NOT NULL DEFAULT 0;
ALTER TABLE public.examen ADD COLUMN IF NOT EXISTS ultimo_error text;
ALTER TABLE public.examen ADD COLUMN IF NOT EXISTS fecha_inicio_procesamiento timestamp;
ALTER TABLE public.examen ADD COLUMN IF NOT EXISTS fecha_fin_procesamiento timestamp;
ALTER TABLE public.examen ADD COLUMN IF NOT EXISTS requiere_gpu boolean NOT NULL DEFAULT false;
ALTER TABLE public.examen ADD COLUMN IF NOT EXISTS fecha_solicitud_gpu timestamp;

COMMENT ON COLUMN public.examen.fecha_encolado IS E'Cuándo se pidió procesar el examen (botón "Procesar" o modo automático). Nulo si nadie lo ha pedido: en modo a pedido, un examen subido no entra solo a la cola. La cola CPU toma los pendientes con esta fecha, del más antiguo al más nuevo.';
COMMENT ON COLUMN public.examen.intentos_procesamiento IS E'Intentos de procesamiento. La API lo suma en cada toma y decide cuándo dejar de reintentar.';
COMMENT ON COLUMN public.examen.ultimo_error IS E'Mensaje del último intento fallido. Se limpia cuando un intento termina bien.';
COMMENT ON COLUMN public.examen.fecha_inicio_procesamiento IS E'Cuándo se tomó el examen en el último intento. Sirve para medir tiempos y para detectar tomas colgadas (procesando desde hace demasiado).';
COMMENT ON COLUMN public.examen.fecha_fin_procesamiento IS E'Cuándo terminó el último intento, bien o mal. Se deja nulo al tomar el examen de nuevo.';
COMMENT ON COLUMN public.examen.requiere_gpu IS E'Marca "requiere GPU". La pone el control de calidad (estado provisorio) o el nutricionista a pedido, en cualquier estado. La quita la API cuando guarda la versión releída por la GPU.';
COMMENT ON COLUMN public.examen.fecha_solicitud_gpu IS E'Cuándo se puso la marca requiere_gpu. Ordena la cola GPU. Nula si no hay marca.';

-- 2.1 La marca y su fecha van juntas, igual que eliminado y fecha_eliminacion.
ALTER TABLE public.examen DROP CONSTRAINT IF EXISTS ck_examen_gpu_coherente CASCADE;
ALTER TABLE public.examen ADD CONSTRAINT ck_examen_gpu_coherente
CHECK ((requiere_gpu = false AND fecha_solicitud_gpu IS NULL)
	OR (requiere_gpu = true AND fecha_solicitud_gpu IS NOT NULL));

-- 2.2 Los intentos no pueden ser negativos.
ALTER TABLE public.examen DROP CONSTRAINT IF EXISTS ck_examen_intentos_no_negativo CASCADE;
ALTER TABLE public.examen ADD CONSTRAINT ck_examen_intentos_no_negativo
CHECK (intentos_procesamiento >= 0);

-- 2.3 El fin, si está, no es anterior al inicio. Al volver a tomar un examen hay que
--     fijar el inicio y dejar el fin en NULL en el mismo UPDATE.
ALTER TABLE public.examen DROP CONSTRAINT IF EXISTS ck_examen_fechas_procesamiento CASCADE;
ALTER TABLE public.examen ADD CONSTRAINT ck_examen_fechas_procesamiento
CHECK (fecha_inicio_procesamiento IS NULL OR fecha_fin_procesamiento IS NULL
	OR fecha_fin_procesamiento >= fecha_inicio_procesamiento);

-- 2.4 Un examen en procesamiento tiene fecha de inicio; sin ella no se podría
--     detectar una toma colgada. (4 = procesando)
ALTER TABLE public.examen DROP CONSTRAINT IF EXISTS ck_examen_procesando_con_inicio CASCADE;
ALTER TABLE public.examen ADD CONSTRAINT ck_examen_procesando_con_inicio
CHECK (id_estado_ocr <> 4 OR fecha_inicio_procesamiento IS NOT NULL);

-- 2.5 Un examen provisorio siempre queda marcado "requiere GPU", como dice la
--     propuesta. (5 = provisorio)
ALTER TABLE public.examen DROP CONSTRAINT IF EXISTS ck_examen_provisorio_requiere_gpu CASCADE;
ALTER TABLE public.examen ADD CONSTRAINT ck_examen_provisorio_requiere_gpu
CHECK (id_estado_ocr <> 5 OR requiere_gpu = true);

-- 2.6 Cola CPU: pendientes encolados, del más antiguo al más nuevo. El estado va en
--     el índice y no en el WHERE para que sirva también cuando la API busca el id
--     por código (WHERE codigo = 'pendiente').
CREATE INDEX IF NOT EXISTS idx_examen_cola_cpu ON public.examen
USING btree
(
	id_estado_ocr,
	fecha_encolado
)
WITH (FILLFACTOR = 90)
WHERE fecha_encolado IS NOT NULL AND eliminado = false;

-- 2.7 Cola GPU: exámenes marcados, por orden de solicitud.
CREATE INDEX IF NOT EXISTS idx_examen_cola_gpu ON public.examen
USING btree
(
	fecha_solicitud_gpu
)
WITH (FILLFACTOR = 90)
WHERE requiere_gpu = true AND eliminado = false;


-- -----------------------------------------------------------------------------
-- 3. Catálogo examen_aviso_calidad
--
-- La descripcion es el texto que ve el nutricionista, por eso va en un catálogo y
-- no en un CHECK. no_procesable no tiene aviso aquí porque no genera versión.
-- -----------------------------------------------------------------------------

CREATE SEQUENCE IF NOT EXISTS public.examen_aviso_calidad_id_aviso_calidad_seq
	INCREMENT BY 1
	MINVALUE 1
	MAXVALUE 2147483647
	START WITH 1
	CACHE 1
	NO CYCLE
	OWNED BY NONE;
ALTER SEQUENCE public.examen_aviso_calidad_id_aviso_calidad_seq OWNER TO postgres;

CREATE TABLE IF NOT EXISTS public.examen_aviso_calidad (
	id_aviso_calidad integer NOT NULL DEFAULT nextval('public.examen_aviso_calidad_id_aviso_calidad_seq'::regclass),
	codigo character varying(30) NOT NULL,
	descripcion character varying(100) NOT NULL
);
ALTER TABLE public.examen_aviso_calidad OWNER TO postgres;

COMMENT ON TABLE public.examen_aviso_calidad IS E'Aviso de calidad de cada versión del Markdown, según la ruta que siguió y su resultado. descripcion es el texto visible para el nutricionista; codigo es el identificador estable para el código.';

ALTER TABLE public.examen_aviso_calidad DROP CONSTRAINT IF EXISTS examen_aviso_calidad_pkey CASCADE;
ALTER TABLE public.examen_aviso_calidad ADD CONSTRAINT examen_aviso_calidad_pkey PRIMARY KEY (id_aviso_calidad);

ALTER TABLE public.examen_aviso_calidad DROP CONSTRAINT IF EXISTS uq_examen_aviso_calidad_codigo CASCADE;
ALTER TABLE public.examen_aviso_calidad ADD CONSTRAINT uq_examen_aviso_calidad_codigo UNIQUE (codigo);

INSERT INTO public.examen_aviso_calidad (id_aviso_calidad, codigo, descripcion) VALUES
	(1, 'texto_pdf',              'Extraído del texto del PDF'),
	(2, 'ocr',                    'Convertido con OCR'),
	(3, 'calidad_baja_pendiente', 'Calidad baja: pendiente de relectura'),
	(4, 'gpu',                    'Releído con GPU'),
	(5, 'gpu_calidad_baja',       'No se logró una lectura confiable; revisar el original')
ON CONFLICT (id_aviso_calidad) DO NOTHING;

SELECT setval('public.examen_aviso_calidad_id_aviso_calidad_seq',
	(SELECT COALESCE(MAX(id_aviso_calidad), 1) FROM public.examen_aviso_calidad));


-- -----------------------------------------------------------------------------
-- 4. Tabla examen_version_markdown
--
-- Un examen puede tener varias versiones (CPU y luego GPU). La vigente es la de
-- mayor numero_version. Solo se insertan versiones; no se modifican.
-- -----------------------------------------------------------------------------

CREATE SEQUENCE IF NOT EXISTS public.examen_version_markdown_id_version_markdown_seq
	INCREMENT BY 1
	MINVALUE 1
	MAXVALUE 2147483647
	START WITH 1
	CACHE 1
	NO CYCLE
	OWNED BY NONE;
ALTER SEQUENCE public.examen_version_markdown_id_version_markdown_seq OWNER TO postgres;

CREATE TABLE IF NOT EXISTS public.examen_version_markdown (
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
ALTER TABLE public.examen_version_markdown OWNER TO postgres;

COMMENT ON TABLE public.examen_version_markdown IS E'Versiones del Markdown de cada examen. La vigente es la de mayor numero_version. R2 guarda solo el archivo original; el Markdown vive aquí.';
COMMENT ON COLUMN public.examen_version_markdown.numero_version IS E'1, 2, 3... por examen. La API lo calcula como el máximo actual + 1 al insertar; el índice único impide que dos versiones del mismo examen tengan el mismo número.';
COMMENT ON COLUMN public.examen_version_markdown.tipo_documento IS E'Clase de archivo según el clasificador: A (PDF con texto), B (PDF solo imagen), C (imagen), D1 (PDF con páginas de texto y páginas imagen), D2 (página con texto e imagen grande).';
COMMENT ON COLUMN public.examen_version_markdown.ruta IS E'Ruta que produjo esta versión: algoritmo_a (pdfplumber), docling_cpu (Docling con OCR en Railway) o vlm_gpu (worker con VLM en el PC).';
COMMENT ON COLUMN public.examen_version_markdown.calidad IS E'Puntaje de calidad entre 0 y 1 que entrega el procesador. Nulo si la ruta no lo calcula. Los umbrales se fijan en el Paso 6.';
COMMENT ON COLUMN public.examen_version_markdown.motor IS E'Motor o modelo usado (por ejemplo pdfplumber, tesseract, rapidocr, easyocr, granite-docling). Texto libre; sirve para comparar motores al calibrar.';

ALTER TABLE public.examen_version_markdown DROP CONSTRAINT IF EXISTS examen_version_markdown_pkey CASCADE;
ALTER TABLE public.examen_version_markdown ADD CONSTRAINT examen_version_markdown_pkey PRIMARY KEY (id_version_markdown);

-- 4.1 Las versiones se van con el examen. examen usa borrado lógico, así que en la
--     práctica esto solo ocurre al borrar al paciente.
ALTER TABLE public.examen_version_markdown DROP CONSTRAINT IF EXISTS examen_version_markdown_examen_fk CASCADE;
ALTER TABLE public.examen_version_markdown ADD CONSTRAINT examen_version_markdown_examen_fk FOREIGN KEY (id_examen)
REFERENCES public.examen (id_examen) MATCH SIMPLE
ON DELETE CASCADE ON UPDATE NO ACTION;

ALTER TABLE public.examen_version_markdown DROP CONSTRAINT IF EXISTS examen_version_markdown_aviso_calidad_fk CASCADE;
ALTER TABLE public.examen_version_markdown ADD CONSTRAINT examen_version_markdown_aviso_calidad_fk FOREIGN KEY (id_aviso_calidad)
REFERENCES public.examen_aviso_calidad (id_aviso_calidad) MATCH SIMPLE
ON DELETE NO ACTION ON UPDATE NO ACTION;

-- 4.2 Valores fijos. Son técnicos y no se muestran como texto, por eso van en CHECK
--     y no en catálogo.
ALTER TABLE public.examen_version_markdown DROP CONSTRAINT IF EXISTS ck_examen_version_markdown_tipo_documento CASCADE;
ALTER TABLE public.examen_version_markdown ADD CONSTRAINT ck_examen_version_markdown_tipo_documento
CHECK (tipo_documento IN ('A', 'B', 'C', 'D1', 'D2'));

ALTER TABLE public.examen_version_markdown DROP CONSTRAINT IF EXISTS ck_examen_version_markdown_ruta CASCADE;
ALTER TABLE public.examen_version_markdown ADD CONSTRAINT ck_examen_version_markdown_ruta
CHECK (ruta IN ('algoritmo_a', 'docling_cpu', 'vlm_gpu'));

ALTER TABLE public.examen_version_markdown DROP CONSTRAINT IF EXISTS ck_examen_version_markdown_calidad_rango CASCADE;
ALTER TABLE public.examen_version_markdown ADD CONSTRAINT ck_examen_version_markdown_calidad_rango
CHECK (calidad IS NULL OR (calidad >= 0 AND calidad <= 1));

ALTER TABLE public.examen_version_markdown DROP CONSTRAINT IF EXISTS ck_examen_version_markdown_numero_positivo CASCADE;
ALTER TABLE public.examen_version_markdown ADD CONSTRAINT ck_examen_version_markdown_numero_positivo
CHECK (numero_version >= 1);

-- 4.3 Una versión vacía no sirve; si no hay texto, el examen es no_procesable.
ALTER TABLE public.examen_version_markdown DROP CONSTRAINT IF EXISTS ck_examen_version_markdown_contenido_no_vacio CASCADE;
ALTER TABLE public.examen_version_markdown ADD CONSTRAINT ck_examen_version_markdown_contenido_no_vacio
CHECK (length(btrim(contenido_markdown)) > 0);

-- 4.4 Un número por examen. El orden DESC deja la versión vigente primero, y el
--     índice sirve también de apoyo a la FK hacia examen.
CREATE UNIQUE INDEX IF NOT EXISTS idx_uniq_examen_version_markdown_numero ON public.examen_version_markdown
USING btree
(
	id_examen,
	numero_version DESC
)
WITH (FILLFACTOR = 90);


-- -----------------------------------------------------------------------------
-- 5. Tabla examen_configuracion (una sola fila)
--
-- El modo automático es global y no por nutricionista: el paciente también sube
-- exámenes y puede tener varios nutricionistas, y el gasto sale de un solo crédito
-- de Railway. Una sola fila, con id fijo en 1; por eso no lleva secuencia.
-- -----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.examen_configuracion (
	id_configuracion integer NOT NULL DEFAULT 1,
	modo_automatico boolean NOT NULL DEFAULT false,
	id_nutricionista_actualizacion integer,
	fecha_actualizacion timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP
);
ALTER TABLE public.examen_configuracion OWNER TO postgres;

COMMENT ON TABLE public.examen_configuracion IS E'Configuración global del lector de exámenes. Tiene una sola fila (id_configuracion = 1).';
COMMENT ON COLUMN public.examen_configuracion.modo_automatico IS E'false: se procesa a pedido (botón "Procesar"). true: la API encola el examen al confirmar cada subida.';
COMMENT ON COLUMN public.examen_configuracion.id_nutricionista_actualizacion IS E'Quién hizo el último cambio. Dato histórico sin FK, como id_nutricionista_carga en examen: si se borra al nutricionista, el dato se conserva. Nulo en la fila inicial.';
COMMENT ON COLUMN public.examen_configuracion.fecha_actualizacion IS E'Cuándo se hizo el último cambio. La actualiza la API; no hay trigger.';

ALTER TABLE public.examen_configuracion DROP CONSTRAINT IF EXISTS examen_configuracion_pkey CASCADE;
ALTER TABLE public.examen_configuracion ADD CONSTRAINT examen_configuracion_pkey PRIMARY KEY (id_configuracion);

ALTER TABLE public.examen_configuracion DROP CONSTRAINT IF EXISTS ck_examen_configuracion_fila_unica CASCADE;
ALTER TABLE public.examen_configuracion ADD CONSTRAINT ck_examen_configuracion_fila_unica
CHECK (id_configuracion = 1);

INSERT INTO public.examen_configuracion (id_configuracion, modo_automatico) VALUES (1, false)
ON CONFLICT (id_configuracion) DO NOTHING;


COMMIT;


-- =============================================================================
-- Verificación. Correr después del COMMIT; no modifican nada.
-- =============================================================================

-- Estados: 7 filas, ids 1 a 7
-- SELECT * FROM public.examen_estado_ocr ORDER BY id_estado_ocr;

-- Avisos: 5 filas
-- SELECT * FROM public.examen_aviso_calidad ORDER BY id_aviso_calidad;

-- Configuración: 1 fila con modo_automatico = false
-- SELECT * FROM public.examen_configuracion;

-- Columnas nuevas de examen: deben salir las 7
-- SELECT column_name, data_type, is_nullable, column_default
--   FROM information_schema.columns
--  WHERE table_schema = 'public' AND table_name = 'examen'
--    AND column_name IN ('fecha_encolado', 'intentos_procesamiento', 'ultimo_error',
--                        'fecha_inicio_procesamiento', 'fecha_fin_procesamiento',
--                        'requiere_gpu', 'fecha_solicitud_gpu');

-- Constraints nuevas de examen y de las tablas nuevas
-- SELECT conrelid::regclass AS tabla, conname, pg_get_constraintdef(oid)
--   FROM pg_constraint
--  WHERE conrelid IN ('public.examen'::regclass, 'public.examen_version_markdown'::regclass,
--                     'public.examen_aviso_calidad'::regclass, 'public.examen_configuracion'::regclass)
--  ORDER BY 1, 2;

-- Índices: idx_examen_cola_cpu, idx_examen_cola_gpu, idx_uniq_examen_version_markdown_numero
-- SELECT tablename, indexname, indexdef FROM pg_indexes
--  WHERE schemaname = 'public' AND tablename IN ('examen', 'examen_version_markdown')
--  ORDER BY 1, 2;


-- =============================================================================
-- Reversión. Solo si hay que deshacer la migración completa.
-- Borra las versiones del Markdown. Antes de devolver los estados, los exámenes
-- que estén en 4 a 7 deben volver a 1 (pendiente); si no, el DELETE falla.
--
-- BEGIN;
-- DROP TABLE IF EXISTS public.examen_configuracion CASCADE;
-- DROP TABLE IF EXISTS public.examen_version_markdown CASCADE;
-- DROP TABLE IF EXISTS public.examen_aviso_calidad CASCADE;
-- DROP SEQUENCE IF EXISTS public.examen_version_markdown_id_version_markdown_seq CASCADE;
-- DROP SEQUENCE IF EXISTS public.examen_aviso_calidad_id_aviso_calidad_seq CASCADE;
-- DROP INDEX IF EXISTS public.idx_examen_cola_cpu;
-- DROP INDEX IF EXISTS public.idx_examen_cola_gpu;
-- ALTER TABLE public.examen DROP CONSTRAINT IF EXISTS ck_examen_provisorio_requiere_gpu;
-- ALTER TABLE public.examen DROP CONSTRAINT IF EXISTS ck_examen_procesando_con_inicio;
-- ALTER TABLE public.examen DROP CONSTRAINT IF EXISTS ck_examen_fechas_procesamiento;
-- ALTER TABLE public.examen DROP CONSTRAINT IF EXISTS ck_examen_intentos_no_negativo;
-- ALTER TABLE public.examen DROP CONSTRAINT IF EXISTS ck_examen_gpu_coherente;
-- ALTER TABLE public.examen
--   DROP COLUMN IF EXISTS fecha_solicitud_gpu,
--   DROP COLUMN IF EXISTS requiere_gpu,
--   DROP COLUMN IF EXISTS fecha_fin_procesamiento,
--   DROP COLUMN IF EXISTS fecha_inicio_procesamiento,
--   DROP COLUMN IF EXISTS ultimo_error,
--   DROP COLUMN IF EXISTS intentos_procesamiento,
--   DROP COLUMN IF EXISTS fecha_encolado;
-- DELETE FROM public.examen_estado_ocr WHERE id_estado_ocr IN (4, 5, 6, 7);
-- UPDATE public.examen_estado_ocr SET codigo = 'procesado', descripcion = 'Procesado' WHERE id_estado_ocr = 2;
-- UPDATE public.examen_estado_ocr SET codigo = 'fallido', descripcion = 'Procesamiento fallido' WHERE id_estado_ocr = 3;
-- SELECT setval('public.examen_estado_ocr_id_estado_ocr_seq', 3);
-- COMMENT ON TABLE public.examen_estado_ocr IS E'Catálogo del estado del pipeline de OCR. Separado del estado del archivo a propósito: un archivo puede estar perfectamente confirmado en R2 y tener el OCR fallido, o al revés.';
-- COMMIT;
-- =============================================================================
