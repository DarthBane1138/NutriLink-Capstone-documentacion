-- =============================================================================
-- Migración 06: el texto del resumen, de 1000 a 1500 caracteres  (2026-10-20)
-- Paso 12.6 del "Plan de implementación" de ../propuesta-resumen-llm.md
--
-- Qué hace:
--   1. ck_examen_resumen_texto_largo -> acepta hasta 1500 caracteres (char_length,
--      no bytes). El resto de la regla no cambia: al menos un carácter visible.
--   2. El comentario de examen_resumen.texto -> dice 1500 y que, desde el prompt
--      v4, el texto trae saltos de línea.
--
-- Por qué: con el prompt v4, el resumen pasa de un párrafo a un punto por línea. En
-- la medición del 20-10-2026 (69 exámenes de prueba), los resúmenes v4 midieron 791
-- caracteres de media y 1172 como máximo, y 6 pasaron de 1000. Con 1500 caben unos
-- 17 valores fuera de rango. Si un examen tiene más, el worker devuelve
-- demasiado_largo, un código que ya existe.
--
-- Qué NO hace:
--   - No cambia nada más de examen_resumen ni de las tablas del lector. La regla
--     conserva su nombre, y el mínimo de 40 lo siguen revisando el worker y la API.
--   - No toca ningún resumen. Los que ya existen tienen hasta 1000 caracteres, así
--     que cumplen la regla nueva.
--   - No vuelve a encolar los resúmenes v3. Eso se hace con el SQL de
--     resumen_examenes_bd.md ("Volver a encolar los resúmenes de una versión del
--     prompt") cuando el worker ya use la v4.
--
-- El orden: primero esta migración, después la API sube su máximo a 1500 y al final
-- el worker manda resúmenes v4. Si el worker mandara un texto de más de 1000 antes
-- de esta migración, la base lo rechazaría y el resumen quedaría fallido con
-- guardado_fallido.
--
-- Después de esta migración no hay que volver a correr la 05: su paso 2.3 borra la
-- regla y la crea otra vez con 1000. Si se corre, hay que correr la 06 de nuevo.
--
-- examen_resumen ya está en uso. Cambiar la regla bloquea la tabla hasta el COMMIT;
-- con pocas filas, son milisegundos. Si otra sesión la tiene tomada, lock_timeout
-- cancela la migración a los 5 s sin aplicar nada, en vez de dejar esperando detrás
-- a la cola del worker y a la Web. Basta volver a correrla.
--
-- Ejecutar completo. Es idempotente y va en una transacción: si algo falla, no
-- queda nada a medias.
-- =============================================================================

BEGIN;
SET LOCAL lock_timeout = '5s';


-- -----------------------------------------------------------------------------
-- 1. El texto del resumen: hasta 1500 caracteres
--
-- La regla se borra y se vuelve a crear con el mismo nombre, como en la 05. Las dos
-- sentencias van en la misma transacción, así que ninguna otra sesión ve la tabla
-- sin la regla. Al crearla, la base revisa los resúmenes que ya existen.
-- -----------------------------------------------------------------------------

-- 1.1 El texto tiene al menos un carácter visible y no pasa de 1500 (antes, 1000).
--     Los saltos de línea cuentan como caracteres, pero no como visibles, igual que
--     los espacios. El mínimo de 40 es una regla de calidad del Paso 12.1: lo
--     revisan el worker y la API, para que cambiarlo no pida una migración.
ALTER TABLE public.examen_resumen DROP CONSTRAINT IF EXISTS ck_examen_resumen_texto_largo CASCADE;
ALTER TABLE public.examen_resumen ADD CONSTRAINT ck_examen_resumen_texto_largo
CHECK (texto IS NULL OR (texto ~ '[^[:space:]]' AND char_length(texto) <= 1500));

-- 1.2 El comentario de la columna.
COMMENT ON COLUMN public.examen_resumen.texto IS E'Texto plano del resumen, tal como lo devolvió el worker después de validarlo; desde el prompt v4, con saltos de línea. Solo en listo: un resumen que no pasó la validación no se guarda. Hasta 1500 caracteres; el mínimo (40) lo revisan el worker y la API. La Web lo muestra como texto, nunca como HTML, con sus saltos de línea.';


COMMIT;


-- =============================================================================
-- Verificación. Correr después del COMMIT; no modifican nada.
-- =============================================================================

-- La regla: debe terminar en (char_length(texto) <= 1500))))
-- SELECT conname, pg_get_constraintdef(oid)
--   FROM pg_constraint
--  WHERE conrelid = 'public.examen_resumen'::regclass
--    AND conname = 'ck_examen_resumen_texto_largo';

-- El comentario de texto: debe decir "Hasta 1500 caracteres", con sus tildes
-- SELECT col_description('public.examen_resumen'::regclass, attnum)
--   FROM pg_attribute
--  WHERE attrelid = 'public.examen_resumen'::regclass AND attname = 'texto';

-- Restricciones: siguen las 15. c = 10 CHECK, f = 2 FK, p = 2 PK y u = 1 UNIQUE.
-- SELECT contype, count(*)
--   FROM pg_constraint
--  WHERE conrelid IN ('public.examen_resumen'::regclass, 'public.examen_estado_resumen'::regclass)
--    AND contype IN ('p', 'f', 'c', 'u')
--  GROUP BY contype
--  ORDER BY contype;

-- Índices: siguen los 5
-- SELECT count(*) FROM pg_indexes
--  WHERE schemaname = 'public' AND tablename IN ('examen_resumen', 'examen_estado_resumen');

-- Los resúmenes no cambian: correr antes y después de la migración; debe dar lo mismo
-- SELECT count(*) AS resumenes, max(char_length(texto)) AS largo_maximo FROM public.examen_resumen;


-- =============================================================================
-- Reversión. Solo si hay que volver al máximo de 1000.
--
-- El orden es el inverso: primero el worker deja de mandar textos de más de 1000,
-- después la API vuelve a 1000 y al final la base. Si la base volviera a 1000 con la
-- API en 1500, un texto de 1001 a 1500 pasaría la API, la base lo rechazaría y el
-- resumen quedaría fallido con guardado_fallido.
--
-- Si ya hay textos de más de 1000, la reversión no se aplica: el ADD CONSTRAINT
-- revisa todas las filas y falla con 23514 ("is violated by some row"). Como va en
-- una transacción, el DROP también se deshace y la regla de 1500 queda como estaba.
-- Antes hay que volver a encolar esos resúmenes, lo que deja su texto en NULL.
--
-- En la práctica no hace falta: con 1500, la base acepta todo lo que aceptaba con
-- 1000. Para volver al prompt v3 basta con el worker.
--
-- Cuántos resúmenes pasan de 1000 (debe dar 0):
-- SELECT count(*) FROM public.examen_resumen WHERE char_length(texto) > 1000;
--
-- BEGIN;
-- SET LOCAL lock_timeout = '5s';
-- ALTER TABLE public.examen_resumen DROP CONSTRAINT IF EXISTS ck_examen_resumen_texto_largo CASCADE;
-- ALTER TABLE public.examen_resumen ADD CONSTRAINT ck_examen_resumen_texto_largo
-- CHECK (texto IS NULL OR (texto ~ '[^[:space:]]' AND char_length(texto) <= 1000));
-- COMMENT ON COLUMN public.examen_resumen.texto IS E'Texto plano del resumen, tal como lo devolvió el worker después de validarlo. Solo en listo: un resumen que no pasó la validación no se guarda. Hasta 1000 caracteres; el mínimo (40) lo revisan el worker y la API. La Web lo muestra como texto, nunca como HTML.';
-- COMMIT;
-- =============================================================================
