-- Migración 03: quién subió el examen pasa a ser un dato histórico, sin clave foránea
-- Fecha: 2026-09-21
--
-- Contexto
--
-- La migración 02 dejó id_nutricionista_carga e id_paciente_carga como claves foráneas:
--   - examen_nutricionista_carga_fk, ON DELETE SET NULL
--   - examen_paciente_carga_fk,      ON DELETE CASCADE
--
-- Eso tenía tres problemas:
--
-- 1. Al borrar a un nutricionista, el SET NULL vaciaba la columna y el examen perdía para
--    siempre el dato de quién lo subió.
-- 2. La etiqueta "Profesional dado de baja" del listado nunca podía aparecer: el COALESCE
--    solo actúa cuando hay un id sin nutricionista, y el SET NULL lo impedía.
-- 3. Por ese mismo SET NULL, el CHECK de "quién lo subió" tuvo que quedar en <= 1 en vez
--    de = 1, porque las dos columnas podían quedar vacías.
--
-- Además, el CASCADE de id_paciente_carga no aportaba nada: los exámenes ya se borran con
-- el paciente por examen_paciente_fk (id_paciente), que no cambia.
--
-- Sin las claves foráneas, la base ya no comprueba que el id exista. No es un riesgo
-- real: la API toma ese id del token firmado, nunca de lo que envía el cliente, y las
-- secuencias de PostgreSQL no reutilizan números, así que un id nunca pasa a apuntar a
-- otra persona.
--
-- Va en una transacción: si alguna fila existente viola las restricciones nuevas, falla
-- todo y la tabla queda como estaba.

BEGIN;

-- Quién subió el examen pasa a ser un dato histórico, sin relación
ALTER TABLE public.examen DROP CONSTRAINT examen_nutricionista_carga_fk;
ALTER TABLE public.examen DROP CONSTRAINT examen_paciente_carga_fk;

-- Ahora que borrar a alguien ya no vacía la columna, se exige exactamente uno
ALTER TABLE public.examen DROP CONSTRAINT ck_examen_un_solo_cargador;
ALTER TABLE public.examen ADD CONSTRAINT ck_examen_un_solo_cargador
  CHECK (num_nonnulls(id_nutricionista_carga, id_paciente_carga) = 1);

-- Si lo subió el paciente, tiene que ser el dueño del examen
ALTER TABLE public.examen ADD CONSTRAINT ck_examen_paciente_carga_es_el_dueno
  CHECK (id_paciente_carga IS NULL OR id_paciente_carga = id_paciente);

COMMIT;


-- Verificación (solo lectura): deben aparecer los dos CHECK nuevos y ya no las dos FK
--
-- SELECT conname, pg_get_constraintdef(oid)
--   FROM pg_constraint
--  WHERE conrelid = 'public.examen'::regclass
--  ORDER BY conname;


-- Reversión, si alguna vez hace falta volver al estado de la migración 02.
-- Ojo: volver a crear examen_nutricionista_carga_fk falla si algún examen conserva el id
-- de un nutricionista que ya fue eliminado, que es justamente lo que esta migración permite.
--
-- BEGIN;
-- ALTER TABLE public.examen DROP CONSTRAINT ck_examen_paciente_carga_es_el_dueno;
-- ALTER TABLE public.examen DROP CONSTRAINT ck_examen_un_solo_cargador;
-- ALTER TABLE public.examen ADD CONSTRAINT ck_examen_un_solo_cargador
--   CHECK (num_nonnulls(id_nutricionista_carga, id_paciente_carga) <= 1);
-- ALTER TABLE public.examen ADD CONSTRAINT examen_nutricionista_carga_fk
--   FOREIGN KEY (id_nutricionista_carga) REFERENCES public.nutricionista (id_nutricionista)
--   MATCH SIMPLE ON DELETE SET NULL ON UPDATE NO ACTION;
-- ALTER TABLE public.examen ADD CONSTRAINT examen_paciente_carga_fk
--   FOREIGN KEY (id_paciente_carga) REFERENCES public.paciente (id_paciente)
--   MATCH SIMPLE ON DELETE CASCADE ON UPDATE NO ACTION;
-- COMMIT;
