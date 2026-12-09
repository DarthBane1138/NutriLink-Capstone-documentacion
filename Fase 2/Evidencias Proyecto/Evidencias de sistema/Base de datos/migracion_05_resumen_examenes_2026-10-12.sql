-- =============================================================================
-- Migración 05: resumen de exámenes con LLM  (2026-10-12)
-- Paso 12.2 del "Plan de implementación" de ../propuesta-resumen-llm.md
--
-- Qué hace:
--   1. examen_estado_resumen -> catálogo nuevo con los estados del resumen
--   2. examen_resumen        -> tabla nueva: un resumen por versión del Markdown
--
-- Qué NO hace:
--   - No cambia nada de la migración 04. examen, examen_version_markdown, sus
--     estados y sus avisos quedan igual. Las versiones solo se insertan y el
--     resumen cambia de estado, por eso va en una tabla aparte y no en columnas
--     nuevas de examen_version_markdown.
--   - No encola los exámenes que ya existen. Eso se hace con el SQL de
--     resumen_examenes_bd.md ("Encolar los exámenes que ya existen") cuando el
--     worker del Paso 12.4 funcione.
--   - La cola (encolar, tomar, cerrar y liberar) no es una función de la base. Vive
--     en la API, con UPDATE ... FOR UPDATE SKIP LOCKED, como la cola del lector.
--
-- Convenciones: las de las migraciones 02 y 04 (español, snake_case, PK id_<x> con
-- secuencia independiente, catálogos codigo + descripcion con ids fijos, timestamp
-- sin zona horaria, índices con FILLFACTOR = 90, sin triggers).
--
-- Ejecutar completo. Es idempotente y va en una transacción: si algo falla, no
-- queda nada a medias.
-- =============================================================================

BEGIN;


-- -----------------------------------------------------------------------------
-- 1. Catálogo examen_estado_resumen
--
-- La descripcion es el texto que ve el nutricionista, por eso va en un catálogo,
-- como examen_estado_ocr, y no en un CHECK. Los ids son fijos porque los CHECK de
-- examen_resumen los usan. El código de la API siempre busca por codigo.
-- -----------------------------------------------------------------------------

CREATE SEQUENCE IF NOT EXISTS public.examen_estado_resumen_id_estado_resumen_seq
	INCREMENT BY 1
	MINVALUE 1
	MAXVALUE 2147483647
	START WITH 1
	CACHE 1
	NO CYCLE
	OWNED BY NONE;
ALTER SEQUENCE public.examen_estado_resumen_id_estado_resumen_seq OWNER TO postgres;

CREATE TABLE IF NOT EXISTS public.examen_estado_resumen (
	id_estado_resumen integer NOT NULL DEFAULT nextval('public.examen_estado_resumen_id_estado_resumen_seq'::regclass),
	codigo character varying(20) NOT NULL,
	descripcion character varying(50) NOT NULL
);
ALTER TABLE public.examen_estado_resumen OWNER TO postgres;

COMMENT ON TABLE public.examen_estado_resumen IS E'Estado del resumen de una versión del Markdown. descripcion es el texto visible para el nutricionista; codigo es el identificador estable para el código.\n- en_cola: espera al worker. Se toma solo si su versión es la vigente y el examen está listo o calidad_baja, sin la marca requiere_gpu.\n- en_curso: el worker lo está generando.\n- listo: tiene texto. Final.\n- fallido: no se pudo generar; el motivo va en codigo_falla y mensaje_falla. Final.';

ALTER TABLE public.examen_estado_resumen DROP CONSTRAINT IF EXISTS examen_estado_resumen_pkey CASCADE;
ALTER TABLE public.examen_estado_resumen ADD CONSTRAINT examen_estado_resumen_pkey PRIMARY KEY (id_estado_resumen);

ALTER TABLE public.examen_estado_resumen DROP CONSTRAINT IF EXISTS uq_examen_estado_resumen_codigo CASCADE;
ALTER TABLE public.examen_estado_resumen ADD CONSTRAINT uq_examen_estado_resumen_codigo UNIQUE (codigo);

INSERT INTO public.examen_estado_resumen (id_estado_resumen, codigo, descripcion) VALUES
	(1, 'en_cola',  'Resumen pendiente'),
	(2, 'en_curso', 'Generando el resumen'),
	(3, 'listo',    'Resumen listo'),
	(4, 'fallido',  'No se pudo generar el resumen')
ON CONFLICT (id_estado_resumen) DO NOTHING;

SELECT setval('public.examen_estado_resumen_id_estado_resumen_seq',
	(SELECT COALESCE(MAX(id_estado_resumen), 1) FROM public.examen_estado_resumen));


-- -----------------------------------------------------------------------------
-- 2. Tabla examen_resumen
--
-- Un resumen por versión del Markdown. La fila nace al encolar, así que una versión
-- sin fila no tiene resumen: no se puede resumir (provisorio, sin la versión
-- confiable) o espera la relectura con GPU. El resumen vigente es el de la versión
-- vigente (la de mayor numero_version). Una versión nueva deja este resumen como
-- historial y recibe el suyo.
-- -----------------------------------------------------------------------------

CREATE SEQUENCE IF NOT EXISTS public.examen_resumen_id_resumen_seq
	INCREMENT BY 1
	MINVALUE 1
	MAXVALUE 2147483647
	START WITH 1
	CACHE 1
	NO CYCLE
	OWNED BY NONE;
ALTER SEQUENCE public.examen_resumen_id_resumen_seq OWNER TO postgres;

CREATE TABLE IF NOT EXISTS public.examen_resumen (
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
ALTER TABLE public.examen_resumen OWNER TO postgres;

COMMENT ON TABLE public.examen_resumen IS E'Resumen de cada versión del Markdown, generado por un LLM local en el PC (Paso 12). Una fila por versión; la fila nace al encolar. El resumen vigente es el de la versión vigente del examen. Solo lo ve el nutricionista.';
COMMENT ON COLUMN public.examen_resumen.id_version_markdown IS E'Versión del Markdown que se resume. Una sola fila por versión (índice único). Si llega una versión nueva mientras se resume, la devolución se guarda igual en esta versión, como historial.';
COMMENT ON COLUMN public.examen_resumen.texto IS E'Texto plano del resumen, tal como lo devolvió el worker después de validarlo. Solo en listo: un resumen que no pasó la validación no se guarda. Hasta 1000 caracteres; el mínimo (40) lo revisan el worker y la API. La Web lo muestra como texto, nunca como HTML.';
COMMENT ON COLUMN public.examen_resumen.modelo IS E'Modelo del LLM que generó el resumen, por ejemplo qwen3:8b. Obligatorio en listo. Texto libre, como motor en examen_version_markdown.';
COMMENT ON COLUMN public.examen_resumen.version_prompt IS E'Versión del prompt, por ejemplo v3. Obligatoria en listo. Con el modelo, dice si rehacer el resumen daría otro texto: con temperatura 0, el mismo modelo y el mismo prompt dan el mismo resultado.';
COMMENT ON COLUMN public.examen_resumen.intentos IS E'Tomas del worker. La API lo suma en cada toma y decide cuándo dejar de reintentar.';
COMMENT ON COLUMN public.examen_resumen.fecha_encolado IS E'Cuándo entró a la cola. Ordena la cola. Un reintento la conserva, así que el resumen no pierde su lugar.';
COMMENT ON COLUMN public.examen_resumen.fecha_inicio IS E'Cuándo se tomó en el último intento. Sirve para detectar tomas colgadas (en_curso desde hace demasiado).';
COMMENT ON COLUMN public.examen_resumen.fecha_fin IS E'Cuándo terminó el último intento, bien o mal. Se deja nula al tomar el resumen de nuevo.';
COMMENT ON COLUMN public.examen_resumen.codigo_falla IS E'Código de la falla del último intento: validacion, demasiado_largo, modelo_no_disponible o error_interno (del worker), o tiempo_agotado o guardado_fallido (de la API). Obligatorio en fallido. En en_cola, si tiene valor, es la falla de un intento que se va a reintentar. Nulo en listo.';
COMMENT ON COLUMN public.examen_resumen.mensaje_falla IS E'Mensaje de la falla, de 1 a 300 caracteres. Nunca trae el nombre ni el RUT del paciente, pero puede nombrar parámetros y valores del examen.';

ALTER TABLE public.examen_resumen DROP CONSTRAINT IF EXISTS examen_resumen_pkey CASCADE;
ALTER TABLE public.examen_resumen ADD CONSTRAINT examen_resumen_pkey PRIMARY KEY (id_resumen);

-- 2.1 Los resúmenes se van con su versión, y las versiones con el examen. examen usa
--     borrado lógico, así que en la práctica esto solo ocurre al borrar al paciente.
ALTER TABLE public.examen_resumen DROP CONSTRAINT IF EXISTS examen_resumen_version_markdown_fk CASCADE;
ALTER TABLE public.examen_resumen ADD CONSTRAINT examen_resumen_version_markdown_fk FOREIGN KEY (id_version_markdown)
REFERENCES public.examen_version_markdown (id_version_markdown) MATCH SIMPLE
ON DELETE CASCADE ON UPDATE NO ACTION;

ALTER TABLE public.examen_resumen DROP CONSTRAINT IF EXISTS examen_resumen_estado_resumen_fk CASCADE;
ALTER TABLE public.examen_resumen ADD CONSTRAINT examen_resumen_estado_resumen_fk FOREIGN KEY (id_estado_resumen)
REFERENCES public.examen_estado_resumen (id_estado_resumen) MATCH SIMPLE
ON DELETE NO ACTION ON UPDATE NO ACTION;

-- 2.2 Un resumen listo tiene texto, y solo uno listo lo tiene: un resumen que no pasó
--     la validación no se guarda nunca. (3 = listo)
ALTER TABLE public.examen_resumen DROP CONSTRAINT IF EXISTS ck_examen_resumen_texto_solo_listo CASCADE;
ALTER TABLE public.examen_resumen ADD CONSTRAINT ck_examen_resumen_texto_solo_listo
CHECK ((id_estado_resumen = 3 AND texto IS NOT NULL)
	OR (id_estado_resumen <> 3 AND texto IS NULL));

-- 2.3 El texto tiene al menos un carácter visible y no pasa de 1000, el largo que
--     muestra la Web. El mínimo de 40 es una regla de calidad del Paso 12.1: lo
--     revisan el worker y la API, para que cambiarlo no pida una migración.
ALTER TABLE public.examen_resumen DROP CONSTRAINT IF EXISTS ck_examen_resumen_texto_largo CASCADE;
ALTER TABLE public.examen_resumen ADD CONSTRAINT ck_examen_resumen_texto_largo
CHECK (texto IS NULL OR (texto ~ '[^[:space:]]' AND char_length(texto) <= 1000));

-- 2.4 Un resumen listo dice con qué modelo y qué prompt se hizo, viene de una toma
--     terminada y no tiene falla. (3 = listo)
ALTER TABLE public.examen_resumen DROP CONSTRAINT IF EXISTS ck_examen_resumen_listo_completo CASCADE;
ALTER TABLE public.examen_resumen ADD CONSTRAINT ck_examen_resumen_listo_completo
CHECK (id_estado_resumen <> 3
	OR (modelo IS NOT NULL AND version_prompt IS NOT NULL
		AND fecha_inicio IS NOT NULL AND fecha_fin IS NOT NULL
		AND codigo_falla IS NULL));

-- 2.5 Un resumen fallido tiene su motivo y su fecha de fin. No exige inicio: la API
--     puede cerrar como fallido un resumen que nunca tomó el worker, por ejemplo
--     uno demasiado_largo. (4 = fallido)
ALTER TABLE public.examen_resumen DROP CONSTRAINT IF EXISTS ck_examen_resumen_fallido_con_motivo CASCADE;
ALTER TABLE public.examen_resumen ADD CONSTRAINT ck_examen_resumen_fallido_con_motivo
CHECK (id_estado_resumen <> 4 OR (codigo_falla IS NOT NULL AND fecha_fin IS NOT NULL));

-- 2.6 El código y el mensaje de la falla van juntos.
ALTER TABLE public.examen_resumen DROP CONSTRAINT IF EXISTS ck_examen_resumen_falla_completa CASCADE;
ALTER TABLE public.examen_resumen ADD CONSTRAINT ck_examen_resumen_falla_completa
CHECK (num_nonnulls(codigo_falla, mensaje_falla) IN (0, 2));

-- 2.7 El código tiene el formato del contrato de errores del worker (nota del Paso 9):
--     minúsculas, números y guion bajo, empieza con letra y tiene hasta 40 caracteres
--     (el largo lo pone el tipo). No se enumeran los códigos, para que uno nuevo no
--     pida una migración.
ALTER TABLE public.examen_resumen DROP CONSTRAINT IF EXISTS ck_examen_resumen_codigo_falla_formato CASCADE;
ALTER TABLE public.examen_resumen ADD CONSTRAINT ck_examen_resumen_codigo_falla_formato
CHECK (codigo_falla IS NULL OR codigo_falla ~ '^[a-z][a-z0-9_]*$');

-- 2.8 El mensaje, de 1 a 300 caracteres, como en el mismo contrato.
ALTER TABLE public.examen_resumen DROP CONSTRAINT IF EXISTS ck_examen_resumen_mensaje_falla_largo CASCADE;
ALTER TABLE public.examen_resumen ADD CONSTRAINT ck_examen_resumen_mensaje_falla_largo
CHECK (mensaje_falla IS NULL OR (mensaje_falla ~ '[^[:space:]]' AND char_length(mensaje_falla) <= 300));

-- 2.9 Un resumen en curso tiene fecha de inicio, sin ella no se podría detectar una
--     toma colgada; todavía no tiene fin, y ya lleva al menos un intento. Al tomar
--     hay que fijar el inicio y dejar el fin en NULL en el mismo UPDATE. (2 = en_curso)
ALTER TABLE public.examen_resumen DROP CONSTRAINT IF EXISTS ck_examen_resumen_en_curso_con_inicio CASCADE;
ALTER TABLE public.examen_resumen ADD CONSTRAINT ck_examen_resumen_en_curso_con_inicio
CHECK (id_estado_resumen <> 2
	OR (fecha_inicio IS NOT NULL AND fecha_fin IS NULL AND intentos >= 1));

-- 2.10 El fin, si está, no es anterior al inicio.
ALTER TABLE public.examen_resumen DROP CONSTRAINT IF EXISTS ck_examen_resumen_fechas CASCADE;
ALTER TABLE public.examen_resumen ADD CONSTRAINT ck_examen_resumen_fechas
CHECK (fecha_inicio IS NULL OR fecha_fin IS NULL OR fecha_fin >= fecha_inicio);

-- 2.11 Los intentos no pueden ser negativos.
ALTER TABLE public.examen_resumen DROP CONSTRAINT IF EXISTS ck_examen_resumen_intentos_no_negativo CASCADE;
ALTER TABLE public.examen_resumen ADD CONSTRAINT ck_examen_resumen_intentos_no_negativo
CHECK (intentos >= 0);

-- 2.12 Un solo resumen por versión. Sirve además de apoyo a la FK hacia
--      examen_version_markdown y a ON CONFLICT (id_version_markdown) al encolar.
CREATE UNIQUE INDEX IF NOT EXISTS idx_uniq_examen_resumen_version ON public.examen_resumen
USING btree
(
	id_version_markdown
)
WITH (FILLFACTOR = 90);

-- 2.13 Cola del resumen: por estado y del más antiguo al más nuevo. El estado va en
--      el índice y no en el WHERE, como en idx_examen_cola_cpu, para que sirva
--      también cuando la API busca el id por código.
CREATE INDEX IF NOT EXISTS idx_examen_resumen_cola ON public.examen_resumen
USING btree
(
	id_estado_resumen,
	fecha_encolado
)
WITH (FILLFACTOR = 90);


COMMIT;


-- =============================================================================
-- Verificación. Correr después del COMMIT; no modifican nada.
-- =============================================================================

-- Estados del resumen: 4 filas, ids 1 a 4
-- SELECT * FROM public.examen_estado_resumen ORDER BY id_estado_resumen;

-- Columnas de examen_resumen: deben salir las 12
-- SELECT column_name, data_type, is_nullable, column_default
--   FROM information_schema.columns
--  WHERE table_schema = 'public' AND table_name = 'examen_resumen'
--  ORDER BY ordinal_position;

-- Restricciones: 15 en total. En examen_estado_resumen, la PK y el UNIQUE del
-- código; en examen_resumen, la PK, 2 FK y 10 CHECK.
-- SELECT conrelid::regclass AS tabla, conname, contype, pg_get_constraintdef(oid)
--   FROM pg_constraint
--  WHERE conrelid IN ('public.examen_resumen'::regclass, 'public.examen_estado_resumen'::regclass)
--    AND contype IN ('p', 'f', 'c', 'u')
--  ORDER BY 1, 2;

-- Índices: 5 en total. examen_estado_resumen_pkey, uq_examen_estado_resumen_codigo,
-- examen_resumen_pkey, idx_uniq_examen_resumen_version e idx_examen_resumen_cola.
-- SELECT tablename, indexname, indexdef FROM pg_indexes
--  WHERE schemaname = 'public' AND tablename IN ('examen_resumen', 'examen_estado_resumen')
--  ORDER BY 1, 2;

-- Todavía no hay resúmenes: la migración no encola los exámenes que ya existen.
-- SELECT count(*) FROM public.examen_resumen;  -- debería decir 0


-- =============================================================================
-- Reversión. Solo si hay que deshacer la migración completa.
-- Borra todos los resúmenes. Los exámenes y sus versiones del Markdown no cambian.
--
-- BEGIN;
-- DROP TABLE IF EXISTS public.examen_resumen CASCADE;
-- DROP TABLE IF EXISTS public.examen_estado_resumen CASCADE;
-- DROP SEQUENCE IF EXISTS public.examen_resumen_id_resumen_seq CASCADE;
-- DROP SEQUENCE IF EXISTS public.examen_estado_resumen_id_estado_resumen_seq CASCADE;
-- COMMIT;
-- =============================================================================
