# Lector de exámenes: estructuras en Railway PostgreSQL

Paso 1 del "Plan de implementación" de `../propuesta-lectura-examenes.md`. Cada examen se convierte a Markdown y el resultado se guarda como versiones en PostgreSQL; R2 guarda solo el archivo original. Script: `migracion_04_lector_examenes_2026-09-28.sql`, aplicado y verificado el 28-09-2026.

| Tabla PostgreSQL | Relación | Estado | Propósito |
| --- | --- | --- | --- |
| `public.examen_estado_ocr` | Catálogo de `examen` | MODIFICADA | Estados de procesamiento: 2 renombrados y 4 nuevos. |
| `public.examen` | 1 : N con `paciente` | MODIFICADA | 7 columnas nuevas: cola y marca "requiere GPU". |
| `public.examen_aviso_calidad` | Catálogo de `examen_version_markdown` | NUEVA | Texto del aviso de calidad que ve el nutricionista. |
| `public.examen_version_markdown` | N : 1 con `examen` | NUEVA | Versiones del Markdown; la de mayor número es la vigente. |
| `public.examen_configuracion` | Una sola fila | NUEVA | Modo automático, global. |

La toma atómica de la cola no es una función de la base: vive en el módulo de cola de la API, con el SQL de la sección "Consultas de referencia".

## A) Catálogo `public.examen_estado_ocr` (modificado)

Se conserva la tabla y la FK `examen.id_estado_ocr`. Los ids 2 y 3 cambiaron de código; ningún examen estaba en ellos.

| id | codigo | descripcion | Clase |
| --- | --- | --- | --- |
| 1 | `pendiente` | Pendiente de procesar | Intermedio. En la cola solo si `fecha_encolado` tiene valor. Valor por defecto. |
| 4 | `procesando` | Procesando | Intermedio. Tomado por el procesador o por el worker GPU. |
| 3 | `error` | Error al procesar | Intermedio. Antes `fallido`. Se reintenta volviendo a encolar. |
| 2 | `listo` | Listo | Final. Antes `procesado`. |
| 5 | `provisorio` | Provisorio, requiere GPU | Final. Siempre con `requiere_gpu = true`. |
| 6 | `calidad_baja` | Calidad baja | Final. La GPU tampoco logró una lectura confiable. |
| 7 | `no_procesable` | No procesable | Final. Archivo ilegible o que no es un examen; no genera versión. |

El código siempre debe buscar los estados por `codigo`, nunca por id.

### Estado, aviso y marca según la ruta

| Ruta y resultado | Estado | Aviso (`codigo`) | `requiere_gpu` |
| --- | --- | --- | --- |
| A, pasa la validación | `listo` | `texto_pdf` | Sin cambio |
| Docling en CPU, calidad suficiente | `listo` | `ocr` | Sin cambio |
| Docling en CPU, calidad baja | `provisorio` | `calidad_baja_pendiente` | `true` |
| GPU, buen resultado | `listo` | `gpu` | `false` |
| GPU, sigue bajo | `calidad_baja` | `gpu_calidad_baja` | `false` (se puede volver a pedir) |
| Archivo ilegible o que no es un examen | `no_procesable` | Sin versión | Sin cambio |
| Falla técnica (excepción, tiempo agotado) | `error` | Sin versión | Sin cambio |

Transiciones: `pendiente` → `procesando` → (`listo` · `provisorio` · `calidad_baja` · `no_procesable` · `error`). `error` → `pendiente` al volver a encolar. Un examen con `requiere_gpu` pasa de nuevo a `procesando` cuando lo toma el worker GPU.

## B) Columnas nuevas en `public.examen`

| Campo | Tipo de Datos | Restricción | Descripción | Valor por Defecto / Regla |
| --- | --- | --- | --- | --- |
| `fecha_encolado` | TIMESTAMP | NULL | Cuándo se pidió procesar (botón "Procesar" o modo automático). | NULL = nadie lo ha pedido. Se conserva al terminar. |
| `intentos_procesamiento` | SMALLINT | NOT NULL, ≥ 0 | Intentos de la ronda actual. | 0. Se suma al tomar; vuelve a 0 al encolar y al marcar "requiere GPU". |
| `ultimo_error` | TEXT | NULL | Mensaje del último intento fallido o motivo de `no_procesable`. | Se limpia al terminar bien. |
| `fecha_inicio_procesamiento` | TIMESTAMP | NULL; obligatoria en `procesando` | Cuándo se tomó en el último intento. | Detecta tomas colgadas. |
| `fecha_fin_procesamiento` | TIMESTAMP | NULL; ≥ inicio | Cuándo terminó el último intento, bien o mal. | Se deja NULL al tomar. |
| `requiere_gpu` | BOOLEAN | NOT NULL; obligatoria en `provisorio` | Marca "requiere GPU", independiente del estado. | `false`. La pone el control de calidad o el nutricionista; la quita la API al guardar la versión GPU. |
| `fecha_solicitud_gpu` | TIMESTAMP | NULL; va junto con la marca | Cuándo se puso la marca. Ordena la cola GPU. | NULL si `requiere_gpu = false`. |

Restricciones: `ck_examen_gpu_coherente`, `ck_examen_intentos_no_negativo`, `ck_examen_fechas_procesamiento`, `ck_examen_procesando_con_inicio`, `ck_examen_provisorio_requiere_gpu`.

Índices:
- `idx_examen_cola_cpu` sobre (`id_estado_ocr`, `fecha_encolado`), filtrado por `fecha_encolado IS NOT NULL AND eliminado = false`.
- `idx_examen_cola_gpu` sobre (`fecha_solicitud_gpu`), filtrado por `requiere_gpu = true AND eliminado = false`.

## C) Catálogo `public.examen_aviso_calidad` (nuevo)

| id | codigo | descripcion (texto visible) |
| --- | --- | --- |
| 1 | `texto_pdf` | Extraído del texto del PDF |
| 2 | `ocr` | Convertido con OCR |
| 3 | `calidad_baja_pendiente` | Calidad baja: pendiente de relectura |
| 4 | `gpu` | Releído con GPU |
| 5 | `gpu_calidad_baja` | No se logró una lectura confiable; revisar el original |

`no_procesable` no tiene aviso porque no genera versión; la Web muestra la descripción del estado ("No procesable").

## D) Tabla `public.examen_version_markdown` (nueva)

Solo se insertan filas; no se modifican. La vigente es la de mayor `numero_version`.

| Campo | Tipo de Datos | Restricción / Key | Descripción | Valores |
| --- | --- | --- | --- | --- |
| `id_version_markdown` | INTEGER | PRIMARY KEY | Identificador. | Secuencia |
| `id_examen` | INTEGER | NOT NULL, FK → `examen` ON DELETE CASCADE | Examen al que pertenece. | |
| `numero_version` | SMALLINT | NOT NULL, ≥ 1, único por examen | Número de la versión. | Máximo actual + 1 |
| `contenido_markdown` | TEXT | NOT NULL, no vacío | Markdown del examen. | |
| `tipo_documento` | VARCHAR(2) | NOT NULL, CHECK | Clase según el clasificador. | `A`, `B`, `C`, `D1`, `D2` |
| `ruta` | VARCHAR(20) | NOT NULL, CHECK | Ruta que produjo la versión. | `algoritmo_a`, `docling_cpu`, `vlm_gpu` |
| `calidad` | NUMERIC(5,4) | NULL, entre 0 y 1 | Puntaje de calidad del procesador. | NULL si la ruta no lo calcula |
| `id_aviso_calidad` | INTEGER | NOT NULL, FK → `examen_aviso_calidad` | Aviso de calidad. | Ver sección C |
| `motor` | VARCHAR(50) | NULL | Motor o modelo usado. | Libre: `pdfplumber`, `tesseract`, `rapidocr`, `easyocr`, `granite-docling`… |
| `fecha_creacion` | TIMESTAMP | NOT NULL | Cuándo se guardó. | `CURRENT_TIMESTAMP` |

Índice único `idx_uniq_examen_version_markdown_numero` sobre (`id_examen`, `numero_version DESC`).

## E) Tabla `public.examen_configuracion` (nueva, una fila)

| Campo | Tipo de Datos | Restricción / Key | Descripción | Valor por Defecto |
| --- | --- | --- | --- | --- |
| `id_configuracion` | INTEGER | PRIMARY KEY, siempre 1 | Única fila. | 1 |
| `modo_automatico` | BOOLEAN | NOT NULL | `false`: a pedido. `true`: la API encola al confirmar cada subida. | `false` |
| `id_nutricionista_actualizacion` | INTEGER | NULL, sin FK | Quién hizo el último cambio (dato histórico). | NULL |
| `fecha_actualizacion` | TIMESTAMP | NOT NULL | Cuándo se hizo el último cambio. | `CURRENT_TIMESTAMP` |

Es global y no por nutricionista por tres razones. El paciente también sube exámenes y puede tener varios nutricionistas, así que no queda claro qué opción aplicaría. El gasto sale de un solo crédito de Railway. Y así la API y la casilla de la Web quedan más simples.

## Consultas de referencia (para el módulo de cola de la API)

Los estados y avisos se buscan por `codigo`. `$n` son parámetros.

**Encolar** (botón "Procesar", o al confirmar la subida con `modo_automatico = true`):

```sql
UPDATE examen
   SET id_estado_ocr = (SELECT id_estado_ocr FROM examen_estado_ocr WHERE codigo = 'pendiente'),
       fecha_encolado = CURRENT_TIMESTAMP, intentos_procesamiento = 0, ultimo_error = NULL,
       fecha_actualizacion = CURRENT_TIMESTAMP
 WHERE uuid_examen = $1 AND eliminado = false
   AND id_estado_archivo = (SELECT id_estado_archivo FROM examen_estado_archivo WHERE codigo = 'confirmado')
   AND id_estado_ocr IN (SELECT id_estado_ocr FROM examen_estado_ocr WHERE codigo IN ('pendiente', 'error'))
RETURNING id_examen;
```

**Tomar el siguiente de la cola CPU** (atómico; dos llamadas simultáneas nunca toman el mismo examen):

```sql
UPDATE examen
   SET id_estado_ocr = (SELECT id_estado_ocr FROM examen_estado_ocr WHERE codigo = 'procesando'),
       intentos_procesamiento = intentos_procesamiento + 1,
       fecha_inicio_procesamiento = CURRENT_TIMESTAMP, fecha_fin_procesamiento = NULL,
       fecha_actualizacion = CURRENT_TIMESTAMP
 WHERE id_examen = (SELECT id_examen FROM examen
                     WHERE id_estado_ocr = (SELECT id_estado_ocr FROM examen_estado_ocr WHERE codigo = 'pendiente')
                       AND fecha_encolado IS NOT NULL AND eliminado = false
                     ORDER BY fecha_encolado
                     LIMIT 1
                     FOR UPDATE SKIP LOCKED)
RETURNING id_examen, uuid_examen, bucket, clave_objeto, tipo_mime, intentos_procesamiento;
```

Para tomar un examen puntual (cuando Express llama al procesador por un examen dado), se cambia el subselect por `WHERE id_examen = $1 AND id_estado_ocr = <pendiente> AND fecha_encolado IS NOT NULL`. Si devuelve 0 filas, otro proceso ya lo tomó.

**Tomar el siguiente de la cola GPU** (worker):

```sql
UPDATE examen
   SET id_estado_ocr = (SELECT id_estado_ocr FROM examen_estado_ocr WHERE codigo = 'procesando'),
       intentos_procesamiento = intentos_procesamiento + 1,
       fecha_inicio_procesamiento = CURRENT_TIMESTAMP, fecha_fin_procesamiento = NULL,
       fecha_actualizacion = CURRENT_TIMESTAMP
 WHERE id_examen = (SELECT id_examen FROM examen
                     WHERE requiere_gpu = true AND eliminado = false
                       AND id_estado_ocr <> (SELECT id_estado_ocr FROM examen_estado_ocr WHERE codigo = 'procesando')
                     ORDER BY fecha_solicitud_gpu
                     LIMIT 1
                     FOR UPDATE SKIP LOCKED)
RETURNING id_examen, uuid_examen, bucket, clave_objeto, tipo_mime, intentos_procesamiento;
```

**Completar** (en una sola transacción: versión nueva y estado final):

```sql
BEGIN;
INSERT INTO examen_version_markdown
       (id_examen, numero_version, contenido_markdown, tipo_documento, ruta, calidad, id_aviso_calidad, motor)
SELECT $1, COALESCE(MAX(numero_version), 0) + 1, $2, $3, $4, $5,
       (SELECT id_aviso_calidad FROM examen_aviso_calidad WHERE codigo = $6), $7
  FROM examen_version_markdown
 WHERE id_examen = $1;

-- CPU, calidad suficiente ($8 = 'listo'): no toca requiere_gpu.
-- CPU, calidad baja ($8 = 'provisorio'): requiere_gpu = true, fecha_solicitud_gpu = COALESCE(fecha_solicitud_gpu, CURRENT_TIMESTAMP), intentos_procesamiento = 0.
-- GPU ($8 = 'listo' o 'calidad_baja'): requiere_gpu = false, fecha_solicitud_gpu = NULL.
UPDATE examen
   SET id_estado_ocr = (SELECT id_estado_ocr FROM examen_estado_ocr WHERE codigo = $8),
       fecha_fin_procesamiento = CURRENT_TIMESTAMP, ultimo_error = NULL,
       fecha_actualizacion = CURRENT_TIMESTAMP
       -- + las columnas de GPU que correspondan según el caso
 WHERE id_examen = $1;
COMMIT;
```

**Fallar** (`error`) o **no procesable** (`no_procesable`), sin versión:

```sql
UPDATE examen
   SET id_estado_ocr = (SELECT id_estado_ocr FROM examen_estado_ocr WHERE codigo = $2),
       ultimo_error = $3, fecha_fin_procesamiento = CURRENT_TIMESTAMP,
       fecha_actualizacion = CURRENT_TIMESTAMP
 WHERE id_examen = $1
   AND id_estado_ocr = (SELECT id_estado_ocr FROM examen_estado_ocr WHERE codigo = 'procesando');
```

**Pedir GPU** (nutricionista):

```sql
UPDATE examen
   SET requiere_gpu = true, fecha_solicitud_gpu = CURRENT_TIMESTAMP, intentos_procesamiento = 0,
       fecha_actualizacion = CURRENT_TIMESTAMP
 WHERE uuid_examen = $1 AND eliminado = false AND requiere_gpu = false;
```

**Liberar tomas colgadas** (el plazo lo fija la API):

```sql
UPDATE examen
   SET id_estado_ocr = (SELECT id_estado_ocr FROM examen_estado_ocr WHERE codigo = 'error'),
       ultimo_error = 'Tiempo de procesamiento agotado', fecha_fin_procesamiento = CURRENT_TIMESTAMP,
       fecha_actualizacion = CURRENT_TIMESTAMP
 WHERE id_estado_ocr = (SELECT id_estado_ocr FROM examen_estado_ocr WHERE codigo = 'procesando')
   AND fecha_inicio_procesamiento < CURRENT_TIMESTAMP - $1::interval;
```

**Versión vigente con su aviso:**

```sql
SELECT v.numero_version, v.contenido_markdown, v.tipo_documento, v.ruta, v.calidad, v.motor, v.fecha_creacion,
       a.codigo AS aviso, a.descripcion AS texto_aviso
  FROM examen_version_markdown v
  JOIN examen_aviso_calidad a ON a.id_aviso_calidad = v.id_aviso_calidad
 WHERE v.id_examen = $1
 ORDER BY v.numero_version DESC
 LIMIT 1;
```

**Modo automático:**

```sql
SELECT modo_automatico FROM examen_configuracion WHERE id_configuracion = 1;

UPDATE examen_configuracion
   SET modo_automatico = $1, id_nutricionista_actualizacion = $2, fecha_actualizacion = CURRENT_TIMESTAMP
 WHERE id_configuracion = 1;
```

## Verificación realizada (28-09-2026)

- Conteos: 7 estados, 5 avisos, 1 fila de configuración, 7 columnas nuevas, 17 restricciones y 3 índices.
- Prueba dentro de `BEGIN … ROLLBACK` sobre un examen real: toma atómica con `SKIP LOCKED`, versión provisoria en CPU, versión GPU y versión vigente = 2.
- Se comprobó que la base rechaza: provisorio sin marca, marca sin fecha, `procesando` sin inicio, número de versión repetido, `tipo_documento` inválido, contenido vacío y calidad fuera de rango.
