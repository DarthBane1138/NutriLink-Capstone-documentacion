# Resumen de exámenes con LLM: estructuras en Railway PostgreSQL

Paso 12.2 del "Plan de implementación" de `../propuesta-resumen-llm.md`. Un LLM local en el PC resume la versión vigente del Markdown de cada examen para el nutricionista. La BD guarda un resumen por versión, con su estado. Script: `migracion_05_resumen_examenes_2026-10-12.sql`, aplicado en Railway y verificado el 12-10-2026. En el Paso 12.6, `migracion_06_resumen_texto_1500_2026-10-20.sql` sube el máximo del texto de 1000 a 1500 caracteres; se aplicó en Railway y se verificó el 20-10-2026.

| Tabla PostgreSQL | Relación | Estado | Propósito |
| --- | --- | --- | --- |
| `public.examen_estado_resumen` | Catálogo de `examen_resumen` | NUEVA | Estados del resumen, con el texto que ve el nutricionista. |
| `public.examen_resumen` | 1 : 1 con `examen_version_markdown` | NUEVA | Un resumen por versión del Markdown. El vigente es el de la versión vigente. |

- **Lo que no cambia:** las tablas y los estados de la migración 04.
- **La cola no es una función de la base:** vive en el módulo de cola de la API, con el SQL de la sección «Consultas de referencia», como la del lector.

## A) Catálogo `public.examen_estado_resumen` (nuevo)

| id | codigo | descripcion (texto visible) | Clase |
| --- | --- | --- | --- |
| 1 | `en_cola` | Resumen pendiente | Intermedio. Valor por defecto. Se toma solo si su versión es la vigente y el examen está `listo` o `calidad_baja`, sin la marca "requiere GPU" |
| 2 | `en_curso` | Generando el resumen | Intermedio. Tomado por el worker |
| 3 | `listo` | Resumen listo | Final. El único estado con texto |
| 4 | `fallido` | No se pudo generar el resumen | Final. Con `codigo_falla` y `mensaje_falla` |

El código siempre debe buscar los estados por `codigo`, nunca por id.

**Transiciones:**
- **Sin fila:** la versión no tiene resumen. Pasa a `en_cola` al encolar.
- **`en_cola` → `en_curso`** al tomar.
- **Desde `en_curso`:**
  - a `listo`, con el texto;
  - de vuelta a `en_cola`, con una falla reintentable si quedan intentos, o con una toma colgada;
  - a `fallido`, con una falla no reintentable o con los intentos agotados.
- **`fallido` → `en_cola`:** solo a mano (ver «Volver a encolar un fallido»).

## B) Tabla `public.examen_resumen` (nueva)

La fila nace al encolar. Una versión nueva del Markdown deja el resumen anterior como historial y recibe el suyo.

| Campo | Tipo de Datos | Restricción / Key | Descripción | Valores |
| --- | --- | --- | --- | --- |
| `id_resumen` | INTEGER | PRIMARY KEY | Identificador. | Secuencia |
| `id_version_markdown` | INTEGER | NOT NULL, FK → `examen_version_markdown` ON DELETE CASCADE, único | Versión que se resume. | Una fila por versión |
| `id_estado_resumen` | INTEGER | NOT NULL, FK → `examen_estado_resumen` | Estado. | 1 (`en_cola`) |
| `texto` | TEXT | NULL; obligatorio en `listo` y solo en `listo` | Texto plano del resumen, tal como lo devolvió el worker. | Hasta 1500 caracteres. El mínimo de 40 lo revisan el worker y la API |
| `modelo` | VARCHAR(50) | NULL; obligatorio en `listo` | Modelo del LLM. | `qwen3:8b` |
| `version_prompt` | VARCHAR(20) | NULL; obligatorio en `listo` | Versión del prompt. | `v3` |
| `intentos` | SMALLINT | NOT NULL, ≥ 0 | Tomas del worker. | 0. Se suma al tomar |
| `fecha_encolado` | TIMESTAMP | NOT NULL | Cuándo entró a la cola. Ordena la cola. | `CURRENT_TIMESTAMP`. Un reintento la conserva |
| `fecha_inicio` | TIMESTAMP | NULL; obligatoria en `en_curso` y en `listo` | Cuándo se tomó en el último intento. | Detecta tomas colgadas |
| `fecha_fin` | TIMESTAMP | NULL; ≥ inicio; obligatoria en `listo` y `fallido` | Cuándo terminó el último intento, bien o mal. | Se deja NULL al tomar |
| `codigo_falla` | VARCHAR(40) | NULL; obligatorio en `fallido`; NULL en `listo` | Código de la falla del último intento. | Ver «Códigos de falla» |
| `mensaje_falla` | TEXT | NULL; va junto con el código | Mensaje de la falla. | De 1 a 300 caracteres |

- **No tiene `fecha_actualizacion`,** a diferencia de `examen`: las fechas de la cola registran cada cambio.
- **En `en_cola`, un `codigo_falla` con valor** es la falla de un intento que se va a reintentar.

**Restricciones** (si no se cumplen, la base lanza `23514`, check_violation, o `23505`, unique_violation):

| Restricción | Regla |
| --- | --- |
| `ck_examen_resumen_texto_solo_listo` | Un resumen `listo` tiene texto, y solo uno `listo` lo tiene. Un resumen que no pasó la validación no se guarda nunca |
| `ck_examen_resumen_texto_largo` | El texto tiene al menos un carácter visible y hasta 1500 caracteres (no bytes) |
| `ck_examen_resumen_listo_completo` | Un `listo` tiene modelo, versión del prompt, inicio y fin, y no tiene falla |
| `ck_examen_resumen_fallido_con_motivo` | Un `fallido` tiene código de falla y fin. No exige inicio: la API puede cerrar uno que el worker nunca tomó |
| `ck_examen_resumen_falla_completa` | El código y el mensaje de la falla van juntos |
| `ck_examen_resumen_codigo_falla_formato` | Minúsculas, números y guion bajo; empieza con letra. Un código de más de 40 caracteres lo rechaza el tipo, con `22001` |
| `ck_examen_resumen_mensaje_falla_largo` | El mensaje tiene al menos un carácter visible y hasta 300 caracteres |
| `ck_examen_resumen_en_curso_con_inicio` | Un `en_curso` tiene inicio, no tiene fin y lleva al menos 1 intento |
| `ck_examen_resumen_fechas` | El fin no es anterior al inicio |
| `ck_examen_resumen_intentos_no_negativo` | Los intentos no son negativos |
| `idx_uniq_examen_resumen_version` (índice único) | Un solo resumen por versión (`23505`) |

**Índices:**
- `idx_uniq_examen_resumen_version` sobre (`id_version_markdown`). Es único, y sirve además a la FK y a `ON CONFLICT` al encolar.
- `idx_examen_resumen_cola` sobre (`id_estado_resumen`, `fecha_encolado`), para la cola.

**Borrado:** un resumen se va con su versión, y la versión con el examen. Como `examen` usa borrado lógico, en la práctica esto solo pasa al borrar al paciente.

### Códigos de falla

La base no enumera los códigos, solo exige su formato, para que uno nuevo no pida una migración.

| `codigo_falla` | Quién | Reintentable | Cuándo |
| --- | --- | --- | --- |
| `validacion` | Worker | No | No pasó la validación después del reintento. El mensaje dice qué reglas; puede nombrar parámetros y valores, nunca el nombre ni el RUT |
| `demasiado_largo` | Worker | No | El Markdown pasa de ~12.000 caracteres |
| `modelo_no_disponible` | Worker | Sí | Ollama no responde o no tiene el modelo |
| `error_interno` | Worker | Sí | Otra falla del worker |
| `tiempo_agotado` | API | Sí | La toma se colgó: el worker no devolvió dentro del plazo |
| `guardado_fallido` | API | Lo decide la API (12.3) | La base rechazó el resumen, como en la GPU (nota del Paso 9) |

## C) Qué ve el nutricionista

La API combina el estado del examen, la marca y el resumen de la versión vigente. La marca va primero: con la marca puesta, el resumen espera aunque esté en cola.

| Examen | Resumen de la versión vigente | Qué ve |
| --- | --- | --- |
| `pendiente`, `error`, `no_procesable`, o una toma de la CPU | No aplica | Nada nuevo |
| `provisorio`, o con `requiere_gpu = true` (también durante una toma de la GPU) | El que tenga, o ninguno | «El resumen se genera después de la relectura con GPU» |
| `listo` o `calidad_baja`, sin la marca | Sin fila | Sin resumen: el examen es anterior al Paso 12 y no se encoló |
| `listo` o `calidad_baja`, sin la marca | `en_cola` | «Resumen pendiente» |
| `listo` o `calidad_baja`, sin la marca | `en_curso` | «Generando el resumen» |
| `listo` o `calidad_baja`, sin la marca | `listo` | El texto, con su aviso. Si el aviso de la versión es de calidad baja, el aviso lo dice también |
| `listo` o `calidad_baja`, sin la marca | `fallido` | «No se pudo generar el resumen», con el motivo |

Las tres frases entre comillas de los estados del resumen son la `descripcion` del catálogo.

## Consultas de referencia (para el módulo de cola de la API)

- **Los estados** se buscan por `codigo`.
- **`$n`** son parámetros.
- **Las fechas** se fijan con `CURRENT_TIMESTAMP` en el SQL, como en el resto del esquema.
- **Cada consulta se probó tal cual,** como sentencia preparada, en la base desechable.

**Encolar el resumen de la versión vigente** (`$1` = `id_examen`):

```sql
INSERT INTO examen_resumen (id_version_markdown, id_estado_resumen)
SELECT v.id_version_markdown,
       (SELECT id_estado_resumen FROM examen_estado_resumen WHERE codigo = 'en_cola')
  FROM examen e
  JOIN examen_version_markdown v ON v.id_examen = e.id_examen
 WHERE e.id_examen = $1
   AND e.eliminado = false
   AND e.requiere_gpu = false
   AND e.id_estado_ocr IN (SELECT id_estado_ocr FROM examen_estado_ocr WHERE codigo IN ('listo', 'calidad_baja'))
   AND v.numero_version = (SELECT MAX(numero_version) FROM examen_version_markdown WHERE id_examen = e.id_examen)
ON CONFLICT (id_version_markdown) DO NOTHING
RETURNING id_resumen, id_version_markdown;
```

- **Qué devuelve:**
  - 1 fila si encoló;
  - 0 filas si el examen no se puede resumir (provisorio, con la marca, sin versión o eliminado) o si su versión vigente ya tenía resumen.
- **Un segundo llamado** no duplica nada ni cambia la fecha. Por eso se puede correr en cada caso sin preguntar antes.
- **Cuándo se corre:**
  - **En `completar`,** dentro de su transacción y después del UPDATE del examen. Si la toma ya no estaba vigente, el ROLLBACK lo deshace también.
  - **Al quitar la marca sin una versión nueva:** un cierre definitivo de la GPU o un `no_procesable` que deja el examen en `listo` o `calidad_baja`. Si el resumen ya estaba en cola, no hace nada: la toma lo encuentra sola apenas se quita la marca.

**Encolar los exámenes que ya existen** (a mano, cuando el worker del 12.4 funcione; la migración no los encola):

```sql
INSERT INTO examen_resumen (id_version_markdown, id_estado_resumen)
SELECT v.id_version_markdown,
       (SELECT id_estado_resumen FROM examen_estado_resumen WHERE codigo = 'en_cola')
  FROM examen e
  JOIN examen_version_markdown v ON v.id_examen = e.id_examen
 WHERE e.eliminado = false
   AND e.requiere_gpu = false
   AND e.id_estado_ocr IN (SELECT id_estado_ocr FROM examen_estado_ocr WHERE codigo IN ('listo', 'calidad_baja'))
   AND v.numero_version = (SELECT MAX(numero_version) FROM examen_version_markdown WHERE id_examen = e.id_examen)
   AND e.id_paciente = 48   -- solo el paciente de prueba; sin esta línea, todos
 ORDER BY e.fecha_carga
ON CONFLICT (id_version_markdown) DO NOTHING
RETURNING id_resumen, id_version_markdown;
```

- **Las reglas** son las de «Encolar», sobre todos los exámenes del paciente.
- **El orden:** el `ORDER BY` deja primero en la cola los exámenes subidos antes.
- **También repara:** si alguna vez la API no alcanzó a encolar un resumen, esta consulta lo encola.

**Tomar el siguiente resumen** (worker; atómico: dos llamadas simultáneas nunca toman el mismo resumen):

```sql
WITH tomado AS (
  UPDATE examen_resumen
     SET id_estado_resumen = (SELECT id_estado_resumen FROM examen_estado_resumen WHERE codigo = 'en_curso'),
         intentos = intentos + 1,
         fecha_inicio = CURRENT_TIMESTAMP,
         fecha_fin = NULL
   WHERE id_resumen = (SELECT r.id_resumen
                         FROM examen_resumen r
                         JOIN examen_version_markdown v ON v.id_version_markdown = r.id_version_markdown
                         JOIN examen e ON e.id_examen = v.id_examen
                        WHERE r.id_estado_resumen = (SELECT id_estado_resumen FROM examen_estado_resumen WHERE codigo = 'en_cola')
                          AND e.eliminado = false
                          AND e.requiere_gpu = false
                          AND e.id_estado_ocr IN (SELECT id_estado_ocr FROM examen_estado_ocr WHERE codigo IN ('listo', 'calidad_baja'))
                          AND NOT EXISTS (SELECT 1 FROM examen_version_markdown nv
                                           WHERE nv.id_examen = v.id_examen AND nv.numero_version > v.numero_version)
                        ORDER BY r.fecha_encolado, r.id_resumen
                        LIMIT 1
                        FOR UPDATE OF r SKIP LOCKED)
  RETURNING id_resumen, id_version_markdown, intentos
)
SELECT t.id_resumen, t.id_version_markdown, t.intentos,
       e.uuid_examen, e.nombre_examen, v.numero_version, v.contenido_markdown, a.codigo AS aviso
  FROM tomado t
  JOIN examen_version_markdown v ON v.id_version_markdown = t.id_version_markdown
  JOIN examen e ON e.id_examen = v.id_examen
  JOIN examen_aviso_calidad a ON a.id_aviso_calidad = v.id_aviso_calidad;
```

- **Qué toma:** solo un resumen `en_cola` de la versión vigente, de un examen `listo` o `calidad_baja`, sin la marca y sin eliminar.
  - Un resumen en cola espera mientras hay una relectura pendiente: un examen con la marca o en `procesando`.
  - Un `en_cola` de una versión reemplazada no se toma nunca y queda como historial.
- **Qué bloquea:** `FOR UPDATE OF r` bloquea solo la fila del resumen, no la del examen, la de la versión ni la del catálogo.
- **Qué entrega:** el Markdown vigente, su número de versión y su aviso, y el intento. `nombre_examen` es solo para el log del worker.
- **0 filas:** la cola está vacía.

**Contar la cola** (para el `/cola` del worker; sin ids):

```sql
SELECT count(*) FILTER (WHERE er.codigo = 'en_cola'
                          AND e.requiere_gpu = false
                          AND eo.codigo IN ('listo', 'calidad_baja')
                          AND NOT EXISTS (SELECT 1 FROM examen_version_markdown nv
                                           WHERE nv.id_examen = v.id_examen AND nv.numero_version > v.numero_version)) AS en_espera,
       count(*) FILTER (WHERE er.codigo = 'en_curso') AS en_curso
  FROM examen_resumen r
  JOIN examen_estado_resumen er ON er.id_estado_resumen = r.id_estado_resumen
  JOIN examen_version_markdown v ON v.id_version_markdown = r.id_version_markdown
  JOIN examen e ON e.id_examen = v.id_examen
  JOIN examen_estado_ocr eo ON eo.id_estado_ocr = e.id_estado_ocr
 WHERE e.eliminado = false;
```

`en_espera` cuenta lo que la toma puede entregar.

**Cerrar bien** (`$1` = `id_resumen`, `$2` = intento de la toma, `$3` = texto, `$4` = modelo, `$5` = versión del prompt):

```sql
UPDATE examen_resumen
   SET id_estado_resumen = (SELECT id_estado_resumen FROM examen_estado_resumen WHERE codigo = 'listo'),
       texto = $3, modelo = $4, version_prompt = $5,
       codigo_falla = NULL, mensaje_falla = NULL,
       fecha_fin = CURRENT_TIMESTAMP
 WHERE id_resumen = $1
   AND id_estado_resumen = (SELECT id_estado_resumen FROM examen_estado_resumen WHERE codigo = 'en_curso')
   AND intentos = $2
RETURNING id_resumen;
```

- **0 filas:** la toma ya no está vigente. Se liberó por el plazo, ya se devolvió o el intento no corresponde. La API responde 409, como con la GPU.
- **Una devolución atrasada se guarda:** si llegó una versión nueva mientras el worker resumía, el resumen queda `listo` en su versión, como historial, porque el cierre no mira si la versión sigue vigente. La Web muestra el estado de la versión nueva.
- **El identificador:** `id_version_markdown` también identifica la toma, porque es único. La API puede usar cualquiera de los dos en sus endpoints.

**Cerrar con falla** (`$1` = `id_resumen`, `$2` = intento, `$3` = código, `$4` = mensaje, `$5` = reintentable, `$6` = máximo de intentos, `$7` = modelo, `$8` = versión del prompt):

```sql
UPDATE examen_resumen
   SET id_estado_resumen = CASE WHEN $5 AND intentos < $6
                                THEN (SELECT id_estado_resumen FROM examen_estado_resumen WHERE codigo = 'en_cola')
                                ELSE (SELECT id_estado_resumen FROM examen_estado_resumen WHERE codigo = 'fallido')
                           END,
       codigo_falla = $3, mensaje_falla = $4,
       modelo = $7, version_prompt = $8,
       fecha_fin = CURRENT_TIMESTAMP
 WHERE id_resumen = $1
   AND id_estado_resumen = (SELECT id_estado_resumen FROM examen_estado_resumen WHERE codigo = 'en_curso')
   AND intentos = $2
RETURNING id_resumen,
          (SELECT codigo FROM examen_estado_resumen er WHERE er.id_estado_resumen = examen_resumen.id_estado_resumen) AS estado;
```

- **Si es reintentable y quedan intentos,** vuelve a `en_cola`. Conserva `fecha_encolado` y con ella su lugar, así que suele salir primero otra vez.
- **Si no,** queda `fallido`.
- **El modelo y el prompt** pueden ir en NULL.
- **El máximo de intentos** lo fija la API. Se sugieren 3, como en la cola del lector.

**Liberar tomas colgadas** (`$1` = plazo en minutos, `$2` = máximo de intentos, `$3` = mensaje, por ejemplo «El worker no devolvió el resumen en 5 min.»):

```sql
UPDATE examen_resumen
   SET id_estado_resumen = CASE WHEN intentos < $2
                                THEN (SELECT id_estado_resumen FROM examen_estado_resumen WHERE codigo = 'en_cola')
                                ELSE (SELECT id_estado_resumen FROM examen_estado_resumen WHERE codigo = 'fallido')
                           END,
       codigo_falla = 'tiempo_agotado', mensaje_falla = $3,
       fecha_fin = CURRENT_TIMESTAMP
 WHERE id_estado_resumen = (SELECT id_estado_resumen FROM examen_estado_resumen WHERE codigo = 'en_curso')
   AND fecha_inicio < CURRENT_TIMESTAMP - make_interval(mins => $1)
RETURNING id_resumen,
          (SELECT codigo FROM examen_estado_resumen er WHERE er.id_estado_resumen = examen_resumen.id_estado_resumen) AS estado;
```

- **El plazo** lo fija la API. La nota del Paso 12.1 sugiere 5 min: un resumen tarda de 2 a 7 s, y el reintento lo duplica.
- **Basta un solo UPDATE,** como en la CPU, porque un resumen colgado siempre vuelve a la cola o falla, sin depender de otra tabla.

**Resumen vigente para la Web** (`$1` = `id_examen`):

```sql
SELECT v.numero_version, a.codigo AS aviso, a.descripcion AS texto_aviso,
       er.codigo AS estado_resumen, er.descripcion AS texto_estado_resumen,
       r.texto, r.modelo, r.version_prompt, r.intentos,
       r.fecha_encolado, r.fecha_inicio, r.fecha_fin, r.codigo_falla, r.mensaje_falla
  FROM examen_version_markdown v
  JOIN examen_aviso_calidad a ON a.id_aviso_calidad = v.id_aviso_calidad
  LEFT JOIN examen_resumen r ON r.id_version_markdown = v.id_version_markdown
  LEFT JOIN examen_estado_resumen er ON er.id_estado_resumen = r.id_estado_resumen
 WHERE v.id_examen = $1
 ORDER BY v.numero_version DESC
 LIMIT 1;
```

- **Cómo leer el resultado:**
  - sin filas: el examen no tiene versión;
  - `estado_resumen` NULL: la versión vigente no tiene resumen.
- **Con la consulta de la versión vigente:** tiene el mismo orden y el mismo `LIMIT` que «Versión vigente con su aviso» de `lector_examenes_bd.md`, así que la API puede agregar los LEFT JOIN a esa consulta en vez de hacer otra.
- **Qué mostrar:** la tabla de la sección C.

**Volver a encolar un fallido** (solo a mano mientras no se decida «Rehacer un resumen»; `$1` = `id_resumen`):

```sql
UPDATE examen_resumen
   SET id_estado_resumen = (SELECT id_estado_resumen FROM examen_estado_resumen WHERE codigo = 'en_cola'),
       intentos = 0, codigo_falla = NULL, mensaje_falla = NULL,
       fecha_encolado = CURRENT_TIMESTAMP, fecha_inicio = NULL, fecha_fin = NULL
 WHERE id_resumen = $1
   AND id_estado_resumen = (SELECT id_estado_resumen FROM examen_estado_resumen WHERE codigo = 'fallido')
RETURNING id_resumen;
```

Sirve, por ejemplo, si Ollama estuvo cerrado y `modelo_no_disponible` agotó los intentos. Un resumen `listo` no se reencola por esta vía.

**Volver a encolar los resúmenes de una versión del prompt** (a mano, cuando el worker ya use la versión nueva; la migración 06 no los reencola):

```sql
UPDATE examen_resumen r
   SET id_estado_resumen = (SELECT id_estado_resumen FROM examen_estado_resumen WHERE codigo = 'en_cola'),
       texto = NULL, modelo = NULL, version_prompt = NULL,
       intentos = 0, codigo_falla = NULL, mensaje_falla = NULL,
       fecha_encolado = CURRENT_TIMESTAMP, fecha_inicio = NULL, fecha_fin = NULL
  FROM examen_version_markdown v
  JOIN examen e ON e.id_examen = v.id_examen
 WHERE v.id_version_markdown = r.id_version_markdown
   AND r.id_estado_resumen = (SELECT id_estado_resumen FROM examen_estado_resumen WHERE codigo = 'listo')
   AND r.version_prompt = 'v3'   -- la versión del prompt que se rehace
   AND e.eliminado = false
   AND e.requiere_gpu = false
   AND e.id_estado_ocr IN (SELECT id_estado_ocr FROM examen_estado_ocr WHERE codigo IN ('listo', 'calidad_baja'))
   AND v.numero_version = (SELECT MAX(numero_version) FROM examen_version_markdown WHERE id_examen = e.id_examen)
RETURNING r.id_resumen, r.id_version_markdown, e.nombre_examen;
```

- **Qué reencola:** los `listo` de esa versión del prompt, en la versión vigente, de un examen que la toma puede entregar (`listo` o `calidad_baja`, sin la marca y sin eliminar). Los de una versión reemplazada quedan como historial, con su texto.
- **Un examen que espera una relectura** conserva su resumen. Si la relectura deja una versión nueva, esa recibe el suyo sola; si no, se corre la consulta otra vez.
- **Qué borra:** el texto anterior, porque `ck_examen_resumen_texto_solo_listo` no acepta texto fuera de `listo`, y también el modelo y el prompt, así que la fila queda igual que una recién encolada. Es la opción A de «Rehacer un resumen». Mientras espera, la Web muestra «Resumen pendiente»: conviene correrla con el worker encendido.
- **Un segundo llamado** no hace nada: lo reencolado ya no está `listo`, y lo rehecho tiene la versión nueva.
- **El orden:** todos reciben la misma fecha de encolado, así que salen por `id_resumen`, en el orden en que se encolaron la primera vez.

## Rehacer un resumen (decisión abierta de los pasos 12.3 y 12.5)

No se decide aquí: esta sección dice qué implicaría cada opción para la BD.

**Antes de decidir:**
- **Rehacer un `listo` sin cambios da el mismo texto.** El worker resume con temperatura 0 y semilla 42, así que el mismo modelo con el mismo prompt da el mismo resultado (nota del Paso 12.1, sección 2). Es lo mismo que pasaba con «Solicitar GPU» sobre una versión de la GPU (nota del Paso 10, sección 4).
- **Rehacer solo sirve:**
  - con un `fallido`;
  - con un `listo` hecho con otro modelo o con otra versión del prompt.
- **Para comparar,** la BD ya guarda `modelo` y `version_prompt` en cada resumen.

**Ejemplo:** «Prueba GPU» tiene un resumen `listo` en su versión 3, y el nutricionista pide rehacerlo.

| | Opción A: reabrir la misma fila | Opción B: un resumen nuevo por pedido |
| --- | --- | --- |
| Mecanismo | UPDATE del resumen a `en_cola`: el texto, la falla y las fechas quedan en NULL, los intentos en 0 y la fecha de encolado es nueva | INSERT de otro resumen para la misma versión, con un número de resumen nuevo |
| En el ejemplo | El resumen de la versión 3 vuelve a «Resumen pendiente» y pierde su texto hasta que el worker deje el nuevo | La versión 3 queda con el resumen 1 (el anterior) y el 2 (en cola); la Web muestra el 2 |
| Migración | **No hace falta.** Es la consulta de «Volver a encolar un fallido», sin exigir `fallido`. El texto se tiene que borrar, porque `ck_examen_resumen_texto_solo_listo` no acepta texto fuera de `listo` | **La 06:** una columna `numero_resumen` (≥ 1) y el índice único sobre (`id_version_markdown`, `numero_resumen`) en vez de `idx_uniq_examen_resumen_version` |
| Cambios en la API | Ninguno en la cola | **Encolar:** el `ON CONFLICT`. **Tomar** y **leer:** el último resumen de la versión vigente. **Cerrar:** igual, por `id_resumen` |
| El texto anterior | Se pierde | Se conserva como historial |
| Mientras espera | La Web no tiene un texto que mostrar | La Web puede mostrar el anterior hasta que llegue el nuevo |
| Quién lo pidió y cuándo | No queda registrado | Se pueden agregar `id_nutricionista_solicitud` (sin FK, como en `examen_configuracion`) y `fecha_solicitud` |

**En las dos opciones,** la API decide:
- cuándo se permite: por ejemplo, solo en `fallido` o con otro modelo o prompt;
- cómo se evita que un pedido repetido rehaga el resumen en un bucle.

## Verificación realizada (12-10-2026 y 20-10-2026)

**En Railway** (PostgreSQL 16.15), después de que Patricio aplicó la migración:

- **Conteos:** 4 estados, 12 columnas, 15 restricciones (10 CHECK, 2 FK, 2 PK y 1 UNIQUE), 5 índices y 0 resúmenes. Los comentarios quedaron con sus tildes.
- **`prueba_migracion_05_resumen.sql`,** dentro de `BEGIN … ROLLBACK`, con dos exámenes del paciente 48: «Prueba GPU» (`listo`, versión 3, aviso `gpu`) y «Tipo C papel lejos» (`calidad_baja`, versión 2, aviso `gpu_calidad_baja`). Dio 27 comprobaciones bien:
  - encolar y no duplicar, y contar la cola;
  - tomar, y cerrar bien con el intento correcto y con uno equivocado;
  - una falla reintentable, una toma colgada y una falla definitiva;
  - el resumen vigente y volver a encolar un fallido;
  - 5 rechazos: `listo` sin texto, texto de 1001 caracteres, `fallido` sin motivo, código con mayúscula y un segundo resumen para la misma versión.
- **«Encolar los exámenes que ya existen»** encolaría otros 6 exámenes del paciente 48, todos `listo` en su versión 1.
- **No quedó ningún resumen.** La secuencia de `id_resumen` sí avanzó, porque las secuencias no se deshacen con el ROLLBACK.

**Antes, en una base desechable:** el PostgreSQL 17.4 del PC, en un cluster temporal en el puerto 55440, solo en localhost. Llevaba tablas mínimas de `paciente`, `nutricionista` y `cita`, y las migraciones 02, 03 y 04.

- **Conteos:** la migración se aplicó dos veces sin errores. Quedan 4 estados, 12 columnas, 15 restricciones (10 CHECK, 2 FK, 2 PK y 1 UNIQUE), 5 índices y 0 resúmenes.
- **Las consultas de referencia,** tal cual: 83 comprobaciones bien, entre ellas:
  - encolar en cada estado del examen, con la marca, sin versión y eliminado;
  - la falla reintentable que conserva su lugar;
  - la devolución atrasada;
  - el `en_cola` de una versión reemplazada;
  - la marca que hace esperar al resumen;
  - las tomas colgadas, en el intento 1 y en el 3;
  - el borrado en cascada.
- **Toma simultánea:**
  - una sesión retuvo su toma 4 s, y otra tomó otro resumen en 77 ms;
  - con un solo resumen en cola, la segunda no esperó y no tomó nada.
- **La base rechazó, como corresponde:**
  - `listo` sin texto, sin modelo, sin prompt, sin inicio o con falla;
  - texto en `en_cola`;
  - texto de 1001 caracteres o con solo espacios;
  - `fallido` sin motivo o sin fin;
  - código sin mensaje y mensaje sin código;
  - código con mayúscula, con guion o que empieza con un número;
  - mensaje de 301 caracteres;
  - `en_curso` sin inicio, con fin o con 0 intentos;
  - fin anterior al inicio;
  - intentos negativos;
  - un estado o una versión que no existen;
  - un segundo resumen para la misma versión.
- **La base aceptó:**
  - un texto de 1000 caracteres con «ñ» (2000 bytes);
  - un texto de menos de 40 caracteres;
  - un `fallido` sin toma.
- **Reversión:** borra las 2 tablas y sus secuencias, y deja intactos los exámenes y sus versiones. Después la migración se vuelve a aplicar.

**Migración 06, en Railway** (20-10-2026), después de que Patricio la aplicó:

- **Conteos:** la regla termina en `(char_length(texto) <= 1500))))` y el comentario de `texto` quedó con sus tildes. Siguen 15 restricciones (10 CHECK, 2 FK, 2 PK y 1 UNIQUE) y 5 índices. Hay 12 resúmenes; el más largo tiene 526 caracteres.
- **`prueba_migracion_06_resumen.sql`,** dentro de `BEGIN … ROLLBACK`, con «Prueba GPU» del paciente 48 (resumen `listo` de 56 caracteres en `v3`): 6 comprobaciones bien. Aceptó 1500 caracteres con «ñ» y saltos de línea, y rechazó 1501 y un texto de solo espacios y saltos de línea.
- **No quedó nada:** después del ROLLBACK, el resumen de «Prueba GPU» siguió con 56 caracteres en `v3`. La prueba no inserta nada, así que ninguna secuencia avanzó.
- **La salida de la primera corrida no quedó guardada,** así que la verificación y la prueba se repitieron. Estas cifras son de la segunda.

**Antes, en una base desechable** (20-10-2026), como la del 12-10: el PostgreSQL 17.4 del PC, en un cluster temporal en el puerto 55440, solo en localhost, con las migraciones 02 a 05 y exámenes inventados del paciente 48.

- **Conteos:** la migración se aplicó dos veces sin errores. Siguen 15 restricciones (10 CHECK, 2 FK, 2 PK y 1 UNIQUE) y 5 índices, y los resúmenes que ya había no cambiaron. La regla termina en `(char_length(texto) <= 1500))))`, y el comentario de `texto` quedó con sus tildes. El resto de `examen_resumen` quedó igual.
- **Con la tabla tomada** por otra sesión, con un UPDATE sin confirmar, la migración se canceló a los 5 s (`55P03`) sin cambiar nada.
- **La base aceptó:**
  - 1500 «ñ» (3000 bytes);
  - un texto `v4` con saltos de línea y una línea en blanco, que se guardó tal cual;
  - un `v4` de 1500 caracteres justos;
  - un texto de menos de 40 caracteres.
- **La base rechazó** (`ck_examen_resumen_texto_largo`): 1501 caracteres, 1501 «ñ», un `v4` de 1501 y un texto de solo espacios y saltos de línea.
- **Reversión:** con un resumen de 1200 caracteres, falla con `23514` y la regla de 1500 sigue. Después de reencolar ese resumen, pasa y deja la regla y el comentario de la 05. Después, la 06 se vuelve a aplicar.
- **`prueba_migracion_06_resumen.sql`,** antes de entregarla, con una copia inventada de «Prueba GPU» y los mismos comandos de Railway:
  - sin la 06, se detiene en la primera condición;
  - con la 06, da 6 comprobaciones bien y el resumen queda como estaba;
  - con una falla después de escribir, se detiene sin dejar datos.
- **«Volver a encolar los resúmenes de una versión del prompt»,** tal cual y como sentencia preparada, sobre 10 exámenes con un caso por regla: 22 comprobaciones bien.
  - Reencoló los `listo` en `v3` de un examen `listo` y de uno `calidad_baja`, que quedaron iguales a uno recién encolado. El RETURNING los nombró.
  - No tocó un `v4`, una versión reemplazada (que conservó su texto), un `fallido`, un `en_cola`, ni los de un examen con la marca, en `procesando` o eliminado.
  - Una segunda corrida no hizo nada. Sin `texto = NULL`, la base rechaza el UPDATE (`ck_examen_resumen_texto_solo_listo`).
  - «Tomar» entregó los dos después de lo que ya estaba en la cola, y «Cerrar bien» los dejó `listo` en `v4`.
