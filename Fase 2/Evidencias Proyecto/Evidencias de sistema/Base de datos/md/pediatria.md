# Resumen de Estructuras Agregadas y Modificadas en Railway PostgreSQL

`fn_calcular_kcal` usa Mifflin-St Jeor y sirve desde los 18 años. En pediatría el requerimiento es **GET + energía de crecimiento**, con kcal/kg FAO/OMS/UNU 2004 como método de consulta, y la talla se juzga con puntaje z (OMS 2006 antes de los 5 años y OMS 2007 desde los 5), no con IMC de adulto.

Fuente: clases de Dietética Infantojuvenil, Universidad de Chile (`clases_dij.pdf`), más los resúmenes de práctica comunitaria en Cristo Vive (`Resumen.docx` y `Resumen 2.docx`). Cuando las dos fuentes no coinciden, el texto lo dice y el calculador usa la regla que se indica en esa fila.

| Tabla PostgreSQL | Relación con Paciente | Estado | Propósito Principal |
| --- | --- | --- | --- |
| `public.antropometria` | 1 : N | MODIFICAR | Sumar perímetro cefálico y posición de la talla (decúbito / bipedestación). |
| `public.calculo_antropometria` | 1 : N | MODIFICAR | Puntaje z, diagnóstico nutricional integrado, talla diana, velocidad y alarmas de talla. |
| `public.perfil_pediatrico` | 1 : 1 | NUEVA | Edad gestacional, antropometría al nacer, talla de los padres y clasificación del recién nacido. |
| `public.lms_oms` | Catálogo | NUEVA | Coeficientes L, M, S de OMS 2006 y OMS 2007 (patrones MINSAL 2018) para calcular z. |
| `public.catalogo_cintura_pediatria` | Catálogo | NUEVA | Percentiles p10 a p90 de cintura por sexo y edad cumplida, de 5 a 18 años. |
| `public.catalogo_rn_alarcon` | Catálogo | NUEVA | Curva Alarcón-Pittaluga: peso, talla y perímetro craneal por semana de gestación, de 24 a 42. |
| `public.catalogo_kcal_edad` | Catálogo | NUEVA | kcal/kg/día por sexo y tramo de edad (FAO/OMS/UNU 2004). |
| `public.catalogo_macro_pediatria` | Catálogo | NUEVA | % VCT y g/kg de proteína, lípidos y CHO por grupo etario. |
| `public.catalogo_micro_pediatria` | Catálogo | NUEVA | Vitaminas y minerales DRI por tramo de edad, más fila de embarazo. |
| `public.catalogo_suplemento_etario` | Catálogo | NUEVA | Suplemento que la clase manda indicar, por edad y tipo de alimentación. |
| `public.calculos_pediatria` | 1 : N | NUEVA | Resultado del calculador: kcal, macros, agua, peso usado y suplementos sugeridos. |
| `public.maduracion_puberal` | 1 : N | NUEVA | Tanner, edad biológica y madurador (normal, temprano, precoz, tardío). |
| `public.prescripcion_formula` | 1 : N | NUEVA | Volumen y fraccionamiento de fórmula de inicio o continuación. |
| `public.catalogo_reconstitucion_formula` | Catálogo | NUEVA | Gramos por medida, agua y dilución de fórmulas y productos PNAC. |
| `public.catalogo_pnac` | Catálogo | NUEVA | Producto, formato y edad de entrega del PNAC. |
| `public.catalogo_vacuna` | Catálogo | NUEVA | Calendario de vacunas del lactante, escolar y embarazada. |
| `public.catalogo_control_infantil` | Catálogo | NUEVA | Control de salud por edad y profesional, incluido el del nutricionista. |

**Tablas existentes a consumir (no se recrean):**

- `public.paciente`: `fecha_nacimiento`, `sexo`, `condicion_embarazo`, `semana_gestacion`.
- `public.antropometria` / `public.calculo_antropometria`: peso, talla, cintura y pliegues ya existen. Pediatría les agrega columnas; no abre una antropometría paralela.
- `public.requerimiento`: si la edad es &lt; 18 años, kcal y los micronutrientes compartidos se escriben desde `calculos_pediatria`, no desde Mifflin.
- `fn_calcular_kcal`: se mantiene para ≥ 18 años. Bajo 18 años el backend no la usa como GET final.

**Calendario de vacunas:** las clases de dietética no lo traen (solo la profilaxis con vitamina K al nacer). El resumen de práctica sí lo trae, y queda en `catalogo_vacuna`: lactante, escolar y dTp de la embarazada desde las 28 semanas.

## Extensión de la antropometría ya existente

Los pliegues, la cintura, el IMC y el índice cintura/talla siguen calculándose como hoy cuando esos campos vienen llenos. En el menor de 5 años el diagnóstico de consulta es el diagnóstico nutricional integrado (P/E bajo 1 año, P/T desde 1 año), y la talla y el PC se informan aparte. Desde los 5 años el diagnóstico es el IMC/edad OMS 2007, no el IMC de adulto.

### Columnas nuevas en `public.antropometria`

Todas nullable, para no romper controles de adultos.

| Campo | Tipo de Datos | Restricción / Key | Descripción | Valor por Defecto / Regla |
| --- | --- | --- | --- | --- |
| `perimetro_cefalico_cm` | NUMERIC(4,1) | | Perímetro cefálico (circunferencia craneal). Indicador PC/E: tamaño cerebral alcanzado respecto de la edad. | Obligatorio en la UI si edad &lt; 3 años. Incremento esperado en preescolar: cerca de 2 cm en todo el período (2 a 6 años). A los 3 años el cerebro es ~75% del adulto; a los 6 años, ~90%. |
| `posicion_talla` | VARCHAR(12) | | Cómo se midió la estatura. | `decubito` si edad &lt; 2 años (longitud); `bipedo` si edad ≥ 2 años |

`talla_cm` sigue siendo la columna de longitud o estatura. No se duplica.

### Columnas nuevas en `public.calculo_antropometria`

| Campo | Tipo de Datos | Descripción | Regla |
| --- | --- | --- | --- |
| `edad_meses_usada` | NUMERIC(5,1) | Edad con la que se entra a las tablas OMS. | Cronológica, o corregida en el prematuro según la regla de `perfil_pediatrico`. Las tablas se leen por mes cumplido. |
| `referente` | VARCHAR(12) | Patrón. | `oms_2006` si edad &lt; 5 años; `oms_2007` si edad ≥ 5 años |
| `z_peso_edad` | NUMERIC(4,2) | z de peso/edad. | Bajo 5 años con OMS 2006 y de 5 a 10 años con OMS 2007. z por interpolación en la tabla |
| `z_talla_edad` | NUMERIC(4,2) | z de talla/edad. | Bajo 5 años, z por interpolación en la tabla; desde 5 años, z por LMS |
| `z_peso_talla` | NUMERIC(4,2) | z de peso/longitud bajo 2 años y de peso/estatura de 2 a 5. | OMS 2006, talla redondeada a 0,5 cm. z por interpolación en la tabla |
| `z_imc_edad` | NUMERIC(4,2) | z de IMC/edad. | Desde los 5 años (OMS 2007), z por LMS |
| `z_pc_edad` | NUMERIC(4,2) | z de perímetro cefálico/edad. | OMS 2006, hasta los 36 meses. Queda NULL: la fuente no trae los coeficientes de PC/edad |
| `clasif_talla` | VARCHAR(30) | Ver corte de T/E más abajo. | `talla_baja` / `normal` / `talla_alta` bajo 5 años; se suman `normal_baja` y `talla_normal_alta` desde los 5 |
| `clasif_peso_edad` | VARCHAR(30) | P/E bajo 10 años. | `bajo_peso` bajo −1 DE; `normal` de −1 a +1; `sobrepeso_obesidad` sobre +1 |
| `clasif_peso_talla` | VARCHAR(30) | P/T bajo 5 años. | Mismos cortes que `clasif_peso_edad` |
| `clasif_peso` | VARCHAR(40) | IMC/edad desde 5 años. | Ver IMC/edad. NULL bajo 5 años |
| `clasif_pc` | VARCHAR(20) | PC bajo / adecuado / PC alto. | z ≤ −2 / entre −2 y +2 / z ≥ +2. La clase define el indicador PC/E y no publica otro corte: se usa el mismo −2 / +2 DS de T/E OMS 2006 |
| `dni` | VARCHAR(40) | Diagnóstico nutricional integrado. | `eutrofia` / `riesgo_desnutricion` / `desnutricion` / `sobrepeso` / `obesidad` / `obesidad_severa` |
| `clasif_cintura` | VARCHAR(30) | Cintura/edad desde 5 años, por año cumplido. | `normal` &lt; p75; `riesgo` de p75 a menos de p90; `obesidad_abdominal` desde p90 |
| `clasif_cintura_talla` | VARCHAR(30) | Cintura/estatura desde 5 años. | `riesgo_cardiometabolico` sobre 0,55; `normal` hasta 0,55. El valor queda en `indice_cintura_talla` |
| `talla_diana_cm` | NUMERIC(4,1) | Talla genética. | Ver fórmula. NULL si falta la talla de un padre |
| `delta_talla_6m_cm` | NUMERIC(4,1) | cm ganados respecto del control más cercano a 6 meses atrás. | Alarma estatural |
| `delta_talla_12m_cm` | NUMERIC(4,1) | cm ganados en ~12 meses. | Alarma estatural |
| `delta_peso_6m_g` | INTEGER | Gramos ganados en ~6 meses. | Se compara con el incremento esperado del grupo etario |
| `canal_talla` | VARCHAR(12) | Canal del gráfico. | `&lt;p3` / `p3_p15` / `p15_p50` / `p50_p85` / `p85_p97` / `&gt;p97` |
| `alarma_estatural` | TEXT | Texto para el front. Concatenar las alarmas que apliquen. | NULL si no hay alarma |

Puntaje z por LMS, con L, M y S de `lms_oms` (`fn_z_desde_lms`):

```text
si L ≠ 0:  z = ((valor / M) ^ L − 1) / (L × S)
si L = 0:  z = ln(valor / M) / S
```

Las clasificaciones siguen la planilla `logica_pediatria.ods`: la medida se compara con el valor publicado de la tabla en −3, −2, −1, 0, +1, +2 y +3 DE. Ese valor se calcula con L, M y S y se redondea a 1 decimal, como en los patrones MINSAL 2018 (`fn_valor_lms_de`):

```text
valor en z DE = M × (1 + L × S × z) ^ (1 / L)      (si L = 0: M × e^(S × z))
```

`fn_z_corte_lms` interpola entre esos valores y vale exactamente −2 cuando la medida es igual al valor de −2 DE; las funciones de clasificación reciben ese z. El z que se guarda y se muestra es el de la planilla:

- **Bajo 5 años, y peso/edad de 5 a 10 años** (`fn_z_tabla_lms`): bajo la mediana, (x − M) / (M − (−1 DE)); sobre la mediana, (x − M) / (+1 DE − M), con los valores de la tabla. La hoja `L-5A` divide siempre por (+1 DE − M); aquí se usa el denominador del lado que corresponde.
- **Talla/edad e IMC/edad desde 5 años:** z por LMS.

Caso de la planilla, verificado: niña de 7 años 11 meses, 25 kg y 128 cm. P/E z 0,04 (normal), T/E normal e IMC/E normal.

#### Chequeo de talla adecuada para la edad

**Menor de 5 años (OMS 2006), indicador T/E**

| Clasificación | Corte |
| --- | --- |
| Talla alta | z ≥ +2 |
| Normal | −2 &lt; z &lt; +2 |
| Talla baja | z ≤ −2 |

Son los tres tramos de la hoja `L-5A`. El tramo de −2 a −1 DE sigue a la vista en el z y en la alarma de T/E entre −1 y −2 DE desde los 5 años.

**5 a 19 años (OMS 2007 / MINSAL 2016), indicador T/E**

| Clasificación | Corte |
| --- | --- |
| Talla alta | z ≥ +2 |
| Talla normal alta | +1 ≤ z &lt; +2 |
| Talla normal | −1 &lt; z &lt; +1 |
| Talla normal baja | −2 &lt; z ≤ −1 |
| Talla baja o retraso de talla | z ≤ −2 |

Referente por edad. La clase de Burrows (MINSAL 2016) usa OMS 2007 desde los 5 años, y ese es el default del calculador: OMS 2006 si la edad es &lt; 5 años y OMS 2007 desde los 5. El resumen de práctica mide peso, talla y circunferencia craneana con curvas OMS hasta los 6 años, y peso y talla con CDC/NCHS desde los 6. `referente = cdc_nchs` queda disponible para esa ficha: talla alta &gt; p90, normal p10–p90, talla baja ≤ p10, retraso ≤ p5. IMC CDC: ≥ p95 obesidad, p85 a p95 riesgo, p10 a p85 eutrofia, ≤ p10 déficit.

**Talla diana (Burrows)**

```text
varón:  ((talla_padre_cm + talla_madre_cm) / 2) + 6,5
mujer:  ((talla_padre_cm + talla_madre_cm) / 2) − 6,5
```

Ejemplo de la clase: padre 170 cm y madre 165 cm → hijo 175,5 cm, hija 162,5 cm. Los 13 cm marcados en la diapositiva son la diferencia entre ambos sexos, no un margen de tolerancia. El front muestra la diana al lado de la talla actual y prende «falta de coincidencia con la talla diana» para que el nutricionista la juzgue; no hay un ± cm publicado en la clase.

**Velocidad que se muestra junto al z**

| Etapa | Peso | Talla | PC |
| --- | --- | --- | --- |
| Primer año | El peso se triplica. Ver incrementos mensuales OMS 2006 | ~25 cm en el año (la estatura sube ~50%) | Medir y llevar z PC/E |
| 12–24 meses | 2–2,5 kg/año | ~12 cm/año | |
| Preescolar (2–5 años) | 2–3 kg/año. 2–4,5 años: 1000 g/semestre. 5–5,5 años: 1200 g/semestre | 5–7 cm/año (estable; la clase de preescolar también cita ~6 cm/año) | ~2 cm en todo el período |
| Escolar | ~2 kg/año al inicio; ~3,5 kg/año cerca de la pubertad | 5–6 cm/año | |

Incremento mensual estimado del primer año (OMS 2006), para comparar con el delta observado:

| Mes | Peso niño (g) | Talla niño (cm) | Peso niña (g) | Talla niña (cm) |
| --- | ---: | ---: | ---: | ---: |
| 1 | 1200 | 4,8 | 1000 | 4,6 |
| 2 | 1100 | 3,7 | 900 | 3,4 |
| 3 | 800 | 3,0 | 700 | 2,7 |
| 4 | 600 | 2,5 | 600 | 2,3 |
| 5 | 500 | 2,0 | 500 | 1,9 |
| 6 | 400 | 1,7 | 400 | 1,7 |
| 7 | 400 | 1,6 | 300 | 1,6 |
| 8 | 300 | 1,4 | 300 | 1,4 |
| 9 | 300 | 1,4 | 300 | 1,4 |
| 10 | 300 | 1,3 | 300 | 1,4 |
| 11 | 200 | 1,2 | 200 | 1,3 |
| 12 | 200 | 1,2 | 200 | 1,2 |

**Alarmas de talla, 5 a 19 años (MINSAL 2016, clase de Burrows).** El front las lista y no las cierra solas. El control anterior es la última `calculo_antropometria` antes de la fecha:

- Cambio de clasificación de talla/edad, IMC/edad o peso/edad respecto del control anterior, si ese control también fue desde los 5 años.
- El IMC cambia 1,5 puntos o más, en cualquier sentido, si pasaron 6 meses o menos y el niño tiene más de 5 años.
- T/E entre p5 y p10, o entre −1 y −2 DE.
- Falta de coincidencia con la talla diana.
- Incremento de talla &lt; 2,5 cm en 6 meses, o &lt; 5 cm en un año.
- Incremento de talla &gt; 3,5 cm en 6 meses en edad prepuberal (posible pubertad precoz).

El resumen de práctica agrega alarmas del adolescente, más finas que las anteriores:

- Con pubertad ya iniciada, estatura que sube menos de 3 cm en 6 meses.
- Sin inicio puberal, estatura que sube menos de 2 cm en 6 meses.
- El canal de IMC baja sin tratamiento para bajar de peso, y hay cambio de conducta alimentaria, dieta vegetariana o vegana, deporte de alto rendimiento, consumo de sustancias o trastorno del ánimo.

#### Diagnóstico de peso según edad

**Menor de 5 años (OMS 2006).** Cada indicador se clasifica por separado, y el DNI se arma con el que corresponde a la edad. Peso/talla usa peso/longitud bajo 2 años (45 a 110 cm) y peso/estatura de 2 a 5 años (65 a 120 cm).

| Indicador | Bajo peso | Normal | Sobrepeso u obesidad |
| --- | --- | --- | --- |
| Peso/edad (`clasif_peso_edad`) | z &lt; −1 | −1 a +1 | z &gt; +1 |
| Peso/talla (`clasif_peso_talla`) | z &lt; −1 | −1 a +1 | z &gt; +1 |

Peso/edad se calcula también de 5 a 10 años con OMS 2007, con los mismos cortes.

**DNI bajo 5 años** (`fn_clasificar_dni_pediatria`, hoja `L-5A`):

| DNI | Corte |
| --- | --- |
| Desnutrición | Déficit z ≤ −2 |
| Riesgo de desnutrición | Déficit −2 &lt; z ≤ −1 |
| Sobrepeso | P/T +1 ≤ z &lt; +2, desde 1 mes |
| Obesidad | P/T z ≥ +2, desde 1 mes |
| Eutrofia | El resto |

El déficit se lee con P/E bajo 12 meses y con P/T desde 12 meses. El exceso se lee con P/T desde el mes de vida. Bajo 5 años no se rotula obesidad severa.

**5 a 19 años, IMC/edad, OMS 2007 (MINSAL 2016).** Este reemplaza a P/T, y el DNI es esta misma clasificación (`clasif_peso`).

| Clasificación | Corte |
| --- | --- |
| Obesidad severa | z ≥ +3 |
| Obesidad | +2 ≤ z &lt; +3 |
| Sobrepeso o riesgo de obesidad | +1 ≤ z &lt; +2 |
| Eutrofia | −1 &lt; z &lt; +1 |
| Riesgo de desnutrición | −2 &lt; z ≤ −1 |
| Desnutrición | z ≤ −2 |

`calculo_antropometria.dni` acepta solo `eutrofia`, `riesgo_desnutricion`, `desnutricion`, `sobrepeso`, `obesidad` y `obesidad_severa`. La talla se informa aparte en `clasif_talla`.

**Cintura desde 5 años.** `antropometria.circunferencia_cintura_cm` ya existe y es opcional. La cintura/edad se compara con `catalogo_cintura_pediatria` (sexo y año cumplido; desde los 18 años se usa la fila de 18):

| Diagnóstico | Percentil de cintura |
| --- | --- |
| Normal | &lt; p75 |
| Riesgo de obesidad abdominal | p75 a menos de p90 |
| Obesidad abdominal | ≥ p90 |

La cintura/estatura se guarda en `indice_cintura_talla` con 2 decimales y marca riesgo cardiometabólico sobre 0,55 (`clasif_cintura_talla`).

La tabla de percentiles de la planilla tiene la niña de 10 años con p75 58,7 cm, entre 66,3 (9 años) y 71,1 (11 años). En el catálogo queda 68,7.

## Nuevas Tablas a Incorporar en Railway PostgreSQL

### A) Tabla: `public.perfil_pediatrico` (1 : 1 con `public.paciente`)

Antecedentes que no cambian en cada control y que modifican la edad de las curvas y la talla diana.

| Campo | Tipo de Datos | Restricción / Key | Descripción | Valor por Defecto / Regla |
| --- | --- | --- | --- | --- |
| `paciente_id_paciente` | INTEGER | PRIMARY KEY, FOREIGN KEY (`paciente.id_paciente`) ON DELETE CASCADE | Vínculo 1:1. | |
| `edad_gestacional_sem` | NUMERIC(3,1) | | Semanas al nacer. | Prematuro si &lt; 37 |
| `prematuro` | BOOLEAN | NOT NULL DEFAULT FALSE | | `TRUE` si `edad_gestacional_sem` &lt; 37 |
| `peso_nacimiento_g` | INTEGER | | | PEG es factor de riesgo de dificultad alimentaria |
| `talla_nacimiento_cm` | NUMERIC(4,1) | | | |
| `pc_nacimiento_cm` | NUMERIC(4,1) | | Perímetro cefálico al nacer. | |
| `talla_padre_cm` | NUMERIC(4,1) | | Para la talla diana. | |
| `talla_madre_cm` | NUMERIC(4,1) | | Para la talla diana. | |
| `clasif_eg` | VARCHAR(12) | CHECK | Edad gestacional. | `pretermino` &lt; 38 semanas; `termino` 38 a 41; `postermino` ≥ 42 |
| `clasif_peso_eg` | VARCHAR(3) | CHECK | Peso para la edad gestacional (Alarcón-Pittaluga). | `peg` &lt; p10; `aeg` p10 a p90; `geg` &gt; p90 |
| `subtipo_peg` | VARCHAR(15) | CHECK | Solo en PEG. | `severo` &lt; p3; `leve_moderado` p3 a p10 |
| `clasif_peso_nacimiento` | VARCHAR(20) | CHECK | Peso de nacimiento en gramos. | `macrosomico` ≥ 4000; `normal` 3000–3999; `insuficiente` 2500–2999; `bajo` 1500–2499; `muy_bajo` 1000–1499; `extremo_bajo` &lt; 1000 |
| `clasif_talla_rn` | VARCHAR(6) | CHECK | Talla al nacer (Alarcón-Pittaluga). | `baja` &lt; p10; `normal` p10 a p90; `alta` &gt; p90 |
| `clasif_pc_rn` | VARCHAR(6) | CHECK | Perímetro craneal al nacer (Alarcón-Pittaluga). | `bajo` &lt; p10; `normal` p10 a p90; `alto` &gt; p90 |
| `indice_ponderal` | NUMERIC(4,2) | | Peso (g) × 100 / talla (cm)³. | |
| `rciu` | VARCHAR(12) | CHECK | Tipo de restricción del crecimiento, solo en PEG. | `asimetrico` si el índice ponderal es &lt; 2,32; `simetrico` desde 2,32 |

`fn_guardar_perfil_pediatrico` calcula estas columnas al guardar el perfil. La curva se lee por semana cumplida y cubre de 24 a 42 semanas; fuera de ese rango, las clasificaciones por percentil quedan NULL.

Edad corregida. Las curvas, el referente y los suplementos usan la edad corregida del prematuro (menos de 37 semanas) mientras la edad cronológica sea menor que el límite (`fn_meses_correccion_pediatria`):

| Edad gestacional | Se corrige hasta |
| --- | --- |
| 32 semanas o menos | 24 meses |
| 33 a 36 semanas | 12 meses |

```text
semanas_que_faltaron = 40 − edad_gestacional_sem
edad_corregida = edad_cronológica − semanas_que_faltaron
```

Si la corregida resulta negativa, se usa 0.

### B) Tabla: `public.lms_oms` (catálogo)

`fn_inicializar_catalogos_pediatria` carga 1520 filas de los patrones MINSAL 2018 (Tablas.ods), solo si la tabla está vacía:

| Referente | Indicador | Rango | Filas por sexo |
| --- | --- | --- | ---: |
| `oms_2006` | `pe`, `te` | 0 a 60 meses | 61 cada uno |
| `oms_2006` | `pl` | 45 a 110 cm, cada 0,5 cm | 131 |
| `oms_2006` | `pt` | 65 a 120 cm, cada 0,5 cm | 111 |
| `oms_2007` | `pe` | 61 a 120 meses | 60 |
| `oms_2007` | `te`, `imc` | 61 a 228 meses | 168 cada uno |

Las fuentes no traen PC/edad ni IMC bajo 5 años; esos indicadores quedan sin filas. En el mes 24, talla/edad usa la estatura (de pie).

Correcciones aplicadas a la planilla al cargar:

- Longitud de niños, meses 10 y 11: L, M y S de la columna Edad.
- P/E de niñas, mes 58: L = −0,3492.
- IMC de niños, meses 118 y 119: L = −1,7266 y −1,7337.
- P/L de niñas, 93 a 104,5 cm: M dividido por 10.

| Campo | Tipo de Datos | Restricción / Key | Descripción |
| --- | --- | --- | --- |
| `referente` | VARCHAR(12) | PRIMARY KEY | `oms_2006` / `oms_2007` |
| `indicador` | VARCHAR(12) | PRIMARY KEY | `pe` / `te` / `pl` / `pt` / `imc` / `pc` |
| `sexo` | CHAR(1) | PRIMARY KEY | `M` / `F` |
| `edad_dias` | INTEGER | PRIMARY KEY | Edad en días: ROUND(mes × 30,4375). En `pl` y `pt`, la talla en mm |
| `l` | NUMERIC(8,5) | NOT NULL | |
| `m` | NUMERIC(9,4) | NOT NULL | Mediana. También es el peso ideal de esa edad o de esa talla |
| `s` | NUMERIC(8,5) | NOT NULL | |

`fn_buscar_lms` devuelve la fila de mayor `edad_dias` que no pasa la clave pedida. La clave de edad sale del mes cumplido; en OMS 2007, los meses 60 y 61 usan la primera fila (1857). La talla se redondea a 0,5 cm: clave = ROUND(talla × 2) × 5.

Peso ideal: `ideal_edad` usa la mediana de P/E hasta los 120 meses; `ideal_talla` usa peso/longitud bajo 2 años y peso/estatura desde los 2, dentro del rango de talla de la tabla.

### B2) Tabla: `public.catalogo_cintura_pediatria` (catálogo)

28 filas: sexo × edad cumplida de 5 a 18 años, con p10, p25, p50, p75 y p90 en cm (`NUMERIC(4,1)`). Clave primaria (`sexo`, `edad_anios`).

### B3) Tabla: `public.catalogo_rn_alarcon` (catálogo)

19 filas, de 24 a 42 semanas. Clave primaria `edad_gestacional_sem`.

| Campo | Tipo de Datos | Descripción |
| --- | --- | --- |
| `edad_gestacional_sem` | SMALLINT | Semana cumplida |
| `peso_p3` … `peso_p90` | NUMERIC(6,1) | Peso en g: p3, p10, p25, p50, p75, p90 |
| `talla_p10`, `talla_p50`, `talla_p90` | NUMERIC(4,1) | Talla en cm |
| `pc_p10`, `pc_p50`, `pc_p90` | NUMERIC(4,1) | Perímetro craneal en cm |

### C) Tabla: `public.maduracion_puberal` (1 : N con `public.paciente`)

La propuesta MINSAL de la clase pide madurez biológica en niñas de 8 a 14 años y en varones de 10 a 16 años. Si la edad cronológica y la biológica difieren en 1 año o menos, el estado nutricional se lee con la edad cronológica. Si difieren en más de 1 año, se lee con la edad biológica (se calculan dos z y el panel muestra ambos).

| Campo | Tipo de Datos | Restricción / Key | Descripción | Valor por Defecto / Regla |
| --- | --- | --- | --- | --- |
| `paciente_id_paciente` | INTEGER | FOREIGN KEY, PRIMARY KEY | | |
| `fecha` | DATE | PRIMARY KEY | | `DEFAULT CURRENT_DATE` |
| `estadio_mama` | SMALLINT | | Tanner mamario 1–5. Niñas. | |
| `estadio_genital` | SMALLINT | | Tanner genital 1–5. Varones. | |
| `estadio_vello` | SMALLINT | | Vello púbico 1–5, si se registra. | |
| `menarquia` | BOOLEAN | | | |
| `fecha_menarquia` | DATE | | | |
| `edad_biologica_meses` | INTEGER | | Traducción del evento puberal. | Ver tabla |
| `clasif_madurador` | VARCHAR(20) | | | `normal` / `temprano` / `precoz` / `tardio` / `retrasado` |

Equivalencia Tanner → edad biológica (estándares chilenos, Rev Chil Nutr 1999, diapositiva de la clase):

| Evento | Edad biológica |
| --- | --- |
| Mama 2 | 10 años 6 meses |
| Mama 3 | 11 años |
| Mama 4 sin menarquia | 12 años |
| Menarquia | 12 años 8 meses |
| Postmenarquia | 12 años 8 meses + tiempo desde la menarquia |
| Genital 2 | 12 años |
| Genital 3 | 12 años 6 meses |
| Genital 4 | 13 años 6 meses |
| Estirón puberal (varón) | 13 a 14 años |
| Genital 5 | 14 años 6 meses |

El resumen de práctica describe el estadio, no solo la edad biológica. Mama 5 del resumen corresponde a 12 años 8 meses (la clase suma después el tiempo desde la menarquia para la postmenarquia).

| Estadio | Niñas (mama) | Varones (genital) |
| --- | --- | --- |
| 1 | Prepuberal: no hay tejido mamario palpable, solo protruye el pezón, areola sin pigmentar. Edad biológica &lt; 10 años 6 meses | Testículos &lt; 4 cc, escroto y pene infantiles. &lt; 12 años |
| 2 | Botón: tejido bajo la areola, sin sobrepasarla; areola y pezón protruyen juntos | Pene sin cambio. Testículos 4–8 cc. Escroto enrojecido y más laxo. 12 años |
| 3 | La mama crece, la areola se pigmenta y mama y areola tienen un solo contorno. 11 años | Crece el pene en longitud. Testículos 6–12 cc. Escroto más laxo. 12 años 6 meses |
| 4 | Areola más pigmentada y solevantada: doble contorno. 12 años si no hay menarquia | Pene más grueso, con glande. Testículos 15–20 cc. Escroto pigmentado. 13 años 6 meses |
| 5 | Mama adulta: solo protruye el pezón y la areola vuelve al contorno de la mama. 12 años 8 meses | Genitales de tipo adulto. Volumen testicular 25 cc. 14 años 6 meses |

| Clasificación | Regla de la clase |
| --- | --- |
| Normal | \|EC − EB\| ≤ 1 año, o inicio entre 9 y 11 años en la mujer y entre 11 y 13 en el varón |
| Temprano | EB adelantada 1 a 2 años, o inicio entre 8 y 9 años en la mujer y entre 10 y 11 en el varón |
| Precoz | EB adelantada más de 2 años, o inicio antes de los 8 años en la mujer y antes de los 9 en el varón. Menarquia antes de los 10 años |
| Tardío | EB atrasada 1 a 2 años, o inicio entre 11 y 12 años en la mujer y entre 13 y 14 en el varón. Menarquia entre 13 y 14 años |
| Retrasado | EB atrasada más de 2 años, o inicio después de los 12 años en la mujer y de los 14 en el varón. Menarquia después de los 14 años |

### D) Tabla: `public.catalogo_kcal_edad` (catálogo)

kcal/kg/día ya incluyen crecimiento y, desde el año, actividad moderada. Método por defecto del calculador: `kcal_kg × peso`. No sumar crecimiento otra vez.

Ajuste de actividad. De 1 a 6 años el resumen solo publica la columna moderada, y se mantiene el ajuste de la clase: leve o puntaje de actividad &lt; 5 → × 0,85; vigorosa → × 1,15. El puntaje es el anexo de Rev Méd Chile 2008; 136: 1155-1162. Desde los 6 hasta los 11 años el resumen trae kcal/kg por nivel y esas cifras reemplazan al ±15%:

| Años | Niño leve | Niño moderada | Niño intensa | Niña leve | Niña moderada | Niña intensa |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 6–7 | 62 | 73 | 84 | 59 | 69 | 80 |
| 7–8 | 60 | 71 | 81 | 57 | 67 | 77 |
| 8–9 | 59 | 69 | 79 | 54 | 64 | 73 |
| 9–10 | 56 | 67 | 76 | 52 | 61 | 70 |
| 10–11 | 55 | 65 | 74 | 49 | 58 | 66 |

La columna moderada de 6–11 coincide con la tabla FAO de más abajo. Desde los 11 años solo está la columna moderada (65/58 a los 10,1–11, y sigue la tabla hasta los 18); leve e intensa vuelven al × 0,85 y × 1,15.

**Primer año.** Peso de la columna = mediana OMS citada en la clase. Energía en kcal/kg/día.

| Edad (meses) | Peso niño | Peso niña | kcal/kg niño | kcal/kg niña |
| --- | ---: | ---: | ---: | ---: |
| 0–1 | 4,5 | 4,2 | 113 | 107 |
| 1–2 | 5,6 | 5,1 | 104 | 101 |
| 2–3 | 6,4 | 5,8 | 95 | 94 |
| 3–4 | 7,0 | 6,4 | 82 | 84 |
| 4–5 | 7,5 | 6,9 | 81 | 82 |
| 5–6 | 7,9 | 7,3 | 81 | 81 |
| 6–7 | 8,3 | 7,6 | 79 | 78 |
| 7–8 | 8,6 | 7,9 | 79 | 78 |
| 8–9 | 8,9 | 8,2 | 79 | 78 |
| 9–10 | 9,2 | 8,5 | 80 | 79 |
| 10–11 | 9,4 | 8,7 | 80 | 79 |
| 11–12 | 9,6 | 8,9 | 81 | 79 |

**Desde 1 año hasta 18 (FAO/OMS/UNU 2004, actividad moderada).**

| Edad (años) | Peso niño | Peso niña | kcal/kg niño | kcal/kg niña |
| --- | ---: | ---: | ---: | ---: |
| 1,1–2 | 11,6 | 10,9 | 82 | 80 |
| 2,1–3 | 13,5 | 13,1 | 84 | 81 |
| 3,1–4 | 15,4 | 14,9 | 80 | 77 |
| 4,1–5 | 17,4 | 17,1 | 77 | 74 |
| 5,1–6 | 19,7 | 19,2 | 74 | 72 |
| 6,1–7 | 22,0 | 21,6 | 73 | 69 |
| 7,1–8 | 24,5 | 24,3 | 71 | 67 |
| 8,1–9 | 27,3 | 27,5 | 69 | 64 |
| 9,1–10 | 30,4 | 31,1 | 67 | 61 |
| 10,1–11 | 34,3 | 35,2 | 65 | 58 |
| 11,1–12 | 38,2 | 39,6 | 62 | 56 |
| 12,1–13 | 43,3 | 43,9 | 60 | 52 |
| 13,1–14 | 48,5 | 47,8 | 58 | 49 |
| 14,1–15 | 53,9 | 50,8 | 56 | 47 |
| 15,1–16 | 58,5 | 53,1 | 53 | 46 |
| 16,1–17 | 62,9 | 54,6 | 52 | 44 |
| 17,1–18 | 66,0 | 55,7 | 50 | 44 |

El tramo se elige por la edad cumplida (1 año 1 mes cae en 1,1–2; 2 años 0 meses sigue en 1,1–2 hasta cumplir 2 años 1 mes).

### E) Tabla: `public.calculos_pediatria` (1 : N con `public.paciente`)

Una fila por fecha de cálculo. Es la que lee el panel de pediatría y la que actualiza `public.requerimiento` en el menor de 18 años.

| Campo | Tipo de Datos | Restricción / Key | Descripción | Valor por Defecto / Regla |
| --- | --- | --- | --- | --- |
| `paciente_id_paciente` | INTEGER | FOREIGN KEY, PRIMARY KEY | | |
| `fecha` | DATE | PRIMARY KEY | | `DEFAULT CURRENT_DATE` |
| `grupo_etario` | VARCHAR(24) | NOT NULL | Ver grupos más abajo. | Calculado |
| `metodo_energia` | VARCHAR(20) | NOT NULL | | Default `kcal_kg`. Alternativas: `butte`, `fao_polinomio`, `schofield` |
| `tipo_peso` | VARCHAR(20) | NOT NULL | | `real` / `ideal_edad` / `ideal_talla` |
| `peso_usado_kg` | NUMERIC(5,2) | NOT NULL | | Real mantiene el peso actual. Ideal (mediana P/E o P/T) lo corrige: sube el aporte si está bajo y lo baja si está alto |
| `tipo_alimentacion` | VARCHAR(20) | | Solo cambia Butte y el suplemento de hierro. | `lme` / `formula` / `mixta` / `familiar` |
| `actividad` | VARCHAR(12) | NOT NULL DEFAULT `moderada` | | `leve` / `moderada` / `vigorosa` |
| `puntaje_af` | SMALLINT | | Anexo de actividad. &lt; 5 fuerza `actividad = leve`. | |
| `get_kcal` | INTEGER | | Gasto sin crecimiento cuando el método lo separa. | |
| `kcal_crecimiento` | INTEGER | | 0 si el método es `kcal_kg` (ya va incluido). | |
| `kcal_extra_embarazo` | INTEGER | | Solo si `condicion_embarazo = S`. | 0 / 340 / 452 según trimestre, igual que `fn_calcular_kcal` |
| `requerimiento_kcal` | INTEGER | NOT NULL | | `ROUND((get + crecimiento) × factor_actividad) + kcal_extra_embarazo` |
| `prot_g_kg` | NUMERIC(4,2) | | Nivel seguro FAO 2007, con corrección chilena si aplica. | |
| `prot_porc_vct` | NUMERIC(4,1) | | % que se usa para prescribir. | |
| `prot_g_dia` | NUMERIC(6,1) | | | El mayor entre g/kg corregido × peso y el gramo que sale del % VCT, mostrado por separado; la minuta usa el % VCT |
| `lip_porc_vct` | NUMERIC(4,1) | | | |
| `lip_g_dia` | NUMERIC(6,1) | | | `kcal × lip% / 9` |
| `cho_porc_vct` | NUMERIC(4,1) | | | Por diferencia, dentro del rango del grupo |
| `cho_g_dia` | NUMERIC(6,1) | | | `kcal × cho% / 4` |
| `fibra_g` | NUMERIC(4,1) | | | `MAX(14 × kcal/1000, edad_años + 5)` |
| `agua_ml` | INTEGER | | Holliday-Segar. En el adolescente, además 1500–2000 ml. | Ver agua |
| `ganancia_gestacional_kg` | NUMERIC(4,1) | | Solo si `condicion_embarazo = S`. | Se compara con el rango según IMC inicial |
| `suplemento_sugerido` | TEXT | | Texto listo para la ficha. | Según catálogo |
| `notas` | TEXT | | Mitos o advertencias de la edad. | |

#### Grupos etarios de la clase

| Grupo | Rango |
| --- | --- |
| `recien_nacido` | 0 a 29 días |
| `lactante_menor` | 1 mes a 11 meses 29 días. Hierro, vitamina D y papilla se deciden por meses dentro de este tramo (4 meses y 6 meses) |
| `lactante_mayor` | 12 meses a 1 año 11 meses 29 días |
| `preescolar_menor` | 2 años a 3 años 11 meses 29 días |
| `preescolar_mayor` | 4 años a 5 años 11 meses 29 días |
| `escolar` | Desde los 6 años hasta antes de los 8 en la niña y de los 10 en el niño |
| `adolescente` | Desde los 8 años en la niña y los 10 en el niño, hasta antes de los 18. A los 18 años el GET pasa a Mifflin |

Las kcal/kg no usan este rótulo: usan la edad en meses o años de la tabla. El rótulo elige suplemento, % de macros, consistencia y mensajes.

#### Métodos de energía

**1. `kcal_kg` (default)**

```text
requerimiento = ROUND(kcal_kg(sexo, edad) × peso_usado × factor_actividad)
factor_actividad = 0,85 si leve; 1 si moderada; 1,15 si vigorosa
```

En el primer año la tabla ya es el requerimiento total; `factor_actividad` se aplica desde los 12 meses, que es donde la clase lo escribe.

**2. `butte` (menor de 1 año).** GET sin crecimiento. Butte 2010, diapositiva FAO/OMS 2001:

```text
fórmula láctea:  82,6 × peso − 29,0
LME:             92,8 × peso − 152
```

Luego se agrega crecimiento. El resumen de práctica fija el factor que usa el calculador: **6 kcal/g/día de 0 a 3 meses y 2 kcal/g/día de 3 a 24 meses**. La clase decía 6,3 kcal/g en los primeros 3 meses y 2,3 kcal/g al final del primer año; el ejemplo de la diapositiva ya usa × 6 (35,2 g × 6 = 211 kcal). Desde los 2 años la clase mantiene 2 kcal/g hasta los 18. El resumen de práctica publica la ganancia de referencia (g/día) para ese factor. De 1 a 2 años la celda viene vacía: usar 2 kcal/g solo si hay una ganancia medida.

| Meses | Niño (g/día) | Niña (g/día) |
| --- | ---: | ---: |
| 0–1 | 35,2 | 28,3 |
| 1–2 | 30,4 | 25,5 |
| 2–3 | 23,2 | 21,2 |
| 3–4 | 19,1 | 18,4 |
| 4–5 | 16,1 | 15,5 |
| 5–6 | 12,8 | 12,8 |
| 6–7 | 11,0 | 11,0 |
| 7–8 | 10,4 | 9,2 |
| 8–9 | 9,0 | 8,4 |
| 9–10 | 7,9 | 7,7 |
| 10–11 | 7,7 | 6,6 |
| 11–12 | 8,2 | 6,3 |

Si no hay ganancia medida, los depósitos diarios de la tabla FAO son:

| Mes | Niño GET | Niño depósito | Niño total | Niña GET | Niña depósito | Niña total |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 0–1 | 306 | 211 | 518 | 286 | 178 | 464 |
| 1–2 | 388 | 183 | 570 | 356 | 161 | 517 |
| 2–3 | 457 | 139 | 596 | 416 | 134 | 550 |
| 3–4 | 515 | 53 | 569 | 469 | 68 | 537 |
| 4–5 | 563 | 45 | 608 | 514 | 57 | 571 |
| 5–6 | 603 | 36 | 639 | 552 | 47 | 599 |
| 6–7 | 636 | 17 | 653 | 584 | 20 | 604 |
| 7–8 | 664 | 16 | 680 | 612 | 17 | 629 |
| 8–9 | 688 | 14 | 702 | 637 | 15 | 652 |
| 9–10 | 710 | 21 | 731 | 658 | 18 | 676 |
| 10–11 | 731 | 21 | 752 | 679 | 15 | 694 |
| 11–12 | 753 | 22 | 775 | 698 | 14 | 712 |

Esos GET son «sin identificar tipo de alimentación». Si el nutricionista elige Butte, el GET sale de la fórmula LME o fórmula y el depósito sale de esta columna. Al final del primer año el costo baja a ~2,3 kcal/g. No mezclar este total con la tabla kcal/kg: son dos caminos.

**3. `fao_polinomio` (1 a 18 años).** Actividad moderada ya incluida. La diapositiva escribe un asterisco en la ecuación de niños (`310,2 * (63,3 × peso)`), que dispara el resultado. La ecuación FAO/OMS/UNU 2004, y la de niñas en la misma diapositiva, es una suma:

```text
niños: 310,2 + (63,3 × peso) − (0,263 × peso²)
niñas: 263,4 + (65,3 × peso) − (0,454 × peso²)
crecimiento (≥ 2 años) = 2 kcal × gramos de peso ganado al día
```

De 1 a 2 años el costo aún está en la transición hacia 2 kcal/g; si no hay ganancia medida, preferir `kcal_kg` en ese tramo. Entre 2 y 18 años, 2 kcal/g, y el crecimiento deja de sumar cerca de los 20 años. Los primeros 2 meses de vida el crecimiento puede llegar a ~200 kcal/día: eso ya está en el depósito del mes 0–1, no se suma de nuevo.

**4. `schofield`.** GER, y después hay que agregar actividad, crecimiento y patología. La talla entra en cm, que es la unidad de `antropometria.talla_cm`.

Peso solo (kcal/día):

| Edad | Niños | Niñas |
| --- | --- | --- |
| 0–3 años | 59,48 × P − 30,33 | 58,29 × P − 31,05 |
| 3–10 años | 22,7 × P + 505 | 20,3 × P + 486 |
| 10–18 años | 17,686 × P + 658,2 | 13,384 × P + 692,6 |

Peso y talla (kcal/día, talla en cm). Equivale a las ecuaciones en metros de la diapositiva de GER:

| Edad | Niños | Niñas |
| --- | --- | --- |
| 0–3 | 0,167 × P + 15,174 × T − 617,6 | 16,25 × P + 10,232 × T − 413,5 |
| 3–10 | 19,6 × P + 1,303 × T + 414,9 | 16,97 × P + 1,618 × T + 371,2 |
| 10–18 | 16,25 × P + 1,372 × T + 515,5 | 8,365 × P + 4,65 × T + 200 |

En 10–18 años usar estas filas (diapositiva de adolescencia, Schofield 1985). La diapositiva de GER invierte el peso-solo de niños y niñas a esa edad (pone 13,4 × P + 693 en niños); no usarla.

FAO/OMS 1985 para TMB, peso solo, si se pide TMB y no GER:

| Edad | Niños | Niñas |
| --- | --- | --- |
| 0–3 | 60,9 × P − 54 | 61 × P − 51 |
| 3–10 | 22,7 × P + 495 | 22,5 × P + 499 |
| 10–18 | 17,5 × P + 651 | 12,2 × P + 746 |

La diapositiva de TMB cita la Serie Técnica 724. En niñas de 3–10 el coeficiente se ve como 22,4 o 22,5 según la copia; el calculador usa 22,5. En la diapositiva de adolescencia el término independiente de niños 10–18 se lee «+ 65»; es + 651, como en la diapositiva de TMB.

Sobre el GER se aplica el mismo factor de actividad (±15%, o la tabla de 6–11 años) y se suma crecimiento: 6 kcal/g de 0 a 3 meses y 2 kcal/g desde los 3 meses. El factor patológico de `public.factor_patologico` se suma igual que en el adulto solo si el nutricionista elige este método. El default de consulta sigue siendo kcal/kg, sin ese factor.

**Peso que multiplica.** Si `tipo_peso = ideal_edad`, el peso es la mediana M de peso/edad. Si `ideal_talla`, la mediana M de peso/talla a la longitud medida. El front debe decir cuál se usó: el peso real tiende a mantener el peso; el ideal tiende a corregirlo.

**Embarazo.** El extra calórico es el mismo en la clase y en el resumen de práctica: semanas 1–12, GET + 0; 13–28, GET + 340; 29–40, GET + 452. Incluye a la adolescente. El panel muestra el mito de la clase: no basta con «aumentar un poco los alimentos que siempre consume».

Ganancia de peso que el resumen recomienda vigilar, según el estado nutricional al inicio:

| Estado nutricional inicial | Kg en toda la gestación | g/semana desde la semana 11 | Embarazo múltiple (kg) |
| --- | --- | ---: | --- |
| Bajo peso | 12 a 18 | 420 a 540 | — |
| Normal | 10 a 13 | 340 a 430 | 17 a 25 |
| Sobrepeso | 7 a 10 | 230 a 330 | 14 a 23 |
| Obesidad | 5 a 7 | 160 a 230 | 11 a 19 |

`calculos_pediatria` guarda `ganancia_gestacional_kg` observada y la compara con ese rango. El estado nutricional inicial de una embarazada adulta usa el IMC adulto; si es adolescente, el IMC/edad del momento en que se confirma el embarazo.

#### Macros que se prescriben

El % de CHO cierra la molécula: `cho% = 100 − prot% − lip%`, y se avisa si cae fuera del rango.

El resumen de práctica afina el % del lactante y es el que prescribe el calculador en menores de 3 años. La clase de dietética queda como rango de respaldo.

| Grupo | Proteína % VCT | Lípidos % VCT | CHO |
| --- | --- | --- | --- |
| 0–6 meses, lactante puro | 7% si LME, 9% si fórmula | 0–1 año: 40–50%. La clase separa LME 50–55% y fórmula 40–45% en los primeros 6 meses | 40–50%. RN de la clase: 10–16 g/kg/día |
| 0–6 meses, lactante mixto | 9% si predomina LME, 12% si predomina fórmula | Igual que la fila anterior | 40–50% |
| 6 meses a 2 años | 9–12% (clase: FL + alimentación complementaria) | 1–3 años: 30–40%. La clase baja a ~30% después de los 2 años | 50–60% |
| Escolar y adolescente | 12–15%, además del g/kg FAO | Adolescente: 25–30, ácidos grasos saturados : poli : mono = 1 : 1 : 1, énfasis en monoinsaturados y omega-3 | 50–60%. Complejos 95%, azúcares refinados 5%. RDA de CHO desde el año: 130 g/día; AMDR 45–65% |

Siempre: ácidos grasos saturados &lt; 7% del VCT; relación omega-6 : omega-3 = 5 : 1; ácido linoleico 2–4% del VCT. Colesterol de referencia: 100 mg por cada 100 kcal.

AGE, ingesta adecuada (g/día), ambos sexos:

| Edad | Linoleico | Alfa-linolénico |
| --- | ---: | ---: |
| 0–6 meses | 4,4 | 0,5 |
| 7–12 meses | 4,6 | 0,5 |
| 1–3 años | 7 | 0,7 |

Nivel seguro de proteína FAO/WHO/UNU 2007 (g/kg/día), proteína de alta calidad:

| Edad | Niños g/kg | Niñas g/kg |
| --- | ---: | ---: |
| 6 meses | 1,31 | 1,31 |
| 1 año | 1,14 | 1,14 |
| 1,5 años | 1,03 | 1,03 |
| 2 años | 0,97 | 0,97 |
| 3 años | 0,90 | 0,90 |
| 4–6 años | 0,87 | 0,87 |
| 7–10 años | 0,92 | 0,92 |
| 11–14 años | 0,90 | 0,89 |
| 15–18 años | 0,87 | 0,84 |

La tabla práctica de preescolar, si se prefiere a la FAO en ese tramo: 2–2,9 años 1,1 g/kg; 3–5 años 0,95 g/kg. El calculador muestra las dos y prescribe con la FAO salvo que el nutricionista fije el otro valor.

Corrección chilena de calidad (la clase: digestibilidad media 85%): dieta mixta &lt; 2 años × 1,20; ≥ 2 años × 1,30. No corregir si la alimentación es solo leche materna o fórmula.

Distribución del régimen del adolescente: desayuno 20–25%, almuerzo 30–35%, once 15–20%, cena 25%, colaciones 5% cada una. Horarios de la clase: 7:00, 13:00, 16:00, 21:00.

### F) Tabla: `public.catalogo_micro_pediatria` (catálogo)

DRI de las diapositivas (IOM 2006 y vitamina D/calcio 2011). Una fila por nutriente, sexo (si difiere) y tramo: `0_6m`, `7_12m`, `1_3a`, `4_8a`, `9_13a`, `14_18a`, `embarazo`.

Vitaminas:

| Nutriente | 0–6 m | 7–12 m | 1–3 a | 4–8 a | 9–13 a | 14–18 a |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| Vitamina A (µg ER) | 400 | 500 | 300 | 400 | 600 | 900 niños / 700 niñas |
| Vitamina D (µg) | 10 | 10 | 15 | 15 | 15 | 15 |
| Vitamina E (mg) | 4 | 5 | 6 | 7 | 11 | 15 |
| Vitamina K (µg) | 2 | 2,5 | 30 | 55 | 60 | 75 |
| Vitamina C (mg) | 40 | 50 | 15 | 25 | 45 | 75 niños / 65 niñas |
| Tiamina (mg) | 0,2 | 0,3 | 0,5 | 0,6 | 0,9 | 1,2 niños / 1,0 niñas |
| Riboflavina (mg) | 0,3 | 0,4 | 0,5 | 0,6 | 0,9 | 1,3 niños / 1,0 niñas |
| Niacina (mg eq.) | 2 | 4 | 6 | 8 | 12 | 16 niños / 14 niñas |
| Vitamina B6 (mg) | 0,1 | 0,3 | 0,5 | 0,6 | 1,0 | 1,3 niños / 1,2 niñas |
| Folato (µg) | 65 | 80 | 150 | 200 | 300 | 400 |
| Vitamina B12 (µg) | 0,4 | 0,5 | 0,9 | 1,2 | 1,8 | 2,4 |
| Ác. pantoténico (mg) | 1,7 | 1,8 | 2 | 3 | 4 | 5 |
| Biotina (µg) | 5 | 6 | 8 | 12 | 20 | 25 |
| Colina (mg) | 125 | 150 | 200 | 250 | 375 | 550 niños / 400 niñas |

10 µg de vitamina D = 400 UI; 15 µg = 600 UI.

Minerales:

| Nutriente | 0–6 m | 7–12 m | 1–3 a | 4–8 a | 9–13 a | 14–18 a |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| Calcio (mg) | 200 | 260 | 700 | 1000 | 1300 | 1300 |
| Fósforo (mg) | 100 | 275 | 460 | 500 | 1250 | 1250 |
| Cobre (µg) | 200 | 220 | 340 | 440 | 700 | 890 |
| Flúor (mg) | 0,01 | 0,5 | 0,7 | 1 | 2 | 3 |
| Yodo (µg) | 110 | 130 | 90 | 90 | 120 | 150 |
| Hierro (mg) | 0,27 | 11 | 7 | 10 | 8 | 11 niños / 15 niñas |
| Zinc (mg) | 2 | 3 | 3 | 5 | 8 | 11 niños / 9 niñas |
| Potasio (mg) | 400 | 700 | 3000 | 3800 | 4500 | 4700 |
| Sodio (mg) | 120 | 370 | 1000 | 1200 | 1500 | 1500 |
| Cloro (mg) | 180 | 570 | 1500 | 1900 | 2300 | 2300 |
| Magnesio (mg) | 30 | 75 | 80 | 130 | 240 | 410 niños / 360 niñas |
| Selenio (µg) | 15 | 20 | 20 | 30 | 40 | 55 |
| Cromo (µg) | 0,2 | 5,5 | 11 | 15 | 25 niños / 21 niñas | 35 niños / 24 niñas |
| Manganeso (mg) | 0,003 | 0,6 | 1,2 | 1,5 | 1,9 niños / 1,6 niñas | 2,2 niños / 1,6 niñas |
| Molibdeno (µg) | 2 | 3 | 17 | 22 | 34 | 43 |

Los que ya viven en `public.requerimiento` (energía, proteína, CHO, lípidos, omega-3, vitamina A, B12, calcio, hierro, selenio, zinc, potasio, sodio) se actualizan con estos valores cuando el paciente tiene menos de 18 años. Vitamina D, folato, vitamina C, fibra y agua se muestran desde `calculos_pediatria`; no hace falta abrir columnas nuevas en `requerimiento` para el primer corte.

**Embarazo, incluida la adolescente.** El requerimiento de la ficha adulta se mantiene (hierro 27 mg, vitamina A 770 µg, B12 2,6 µg, zinc 11 mg, selenio 60 µg, omega-3 3,4 g, calcio según edad y 1300 mg si es adolescente). El resumen de práctica es el que manda la suplementación que se indica y se entrega en el CESFAM, y no es el mismo número:

| Nutriente | Forma | Dosis/día | Cuándo |
| --- | --- | --- | --- |
| Ácido fólico | — | 0,4–0,8 mg | 3 meses antes de la concepción y hasta 12 semanas después |
| Hierro | Sulfato ferroso | 30–60 mg | Desde las 16 semanas |
| Vitamina D | — | 400 UI (15 µg) | Embarazo. El resumen no acota el trimestre |
| Calcio | — | Sin dosis en el resumen | En el segundo trimestre se entrega junto con sulfato ferroso en el CESFAM |

En el primer trimestre el resumen destaca ácido fólico; en el segundo, sulfato ferroso + calcio. La dTp acelular de la embarazada entra desde las 28 semanas (ver vacunas). El folato de las clases de dietética sigue sin dosis; la dosis de este cuadro sale del resumen de práctica.

Nutrientes críticos que el panel destaca en el adolescente, aunque el número salga de la tabla: calcio (40% de la masa ósea adulta se deposita en la pubertad; pico en mujeres a los 14–16 años y en hombres a los 16–18; cierra hacia los 25), hierro (volumen sanguíneo, masa muscular, menstruación, embarazo adolescente; la vitamina C y la carne favorecen el hierro no hemo, y lo inhiben fitatos, polifenoles, caseína, calcio y fosfatos) y zinc (gónadas y crecimiento).

### G) Tabla: `public.catalogo_suplemento_etario` (catálogo)

Lo que la clase dice **indicar**, distinto del requerimiento DRI.

| Grupo | Condición | Suplemento | Dosis | Desde |
| --- | --- | --- | --- | --- |
| Primer año | Todos | Vitamina D (el resumen la anota como vitamina ACD) | 400 UI/día | Hasta el año de edad corregida si es prematuro; si no, hasta el año cronológico |
| 4–12 meses | Lactancia materna exclusiva | Hierro, sulfato ferroso | 1 mg/kg/día. La clase también acepta 7 mg/día fijos | 4 meses hasta el año |
| Prematuro extremo | Fórmula predominante o exclusiva | Hierro, sulfato ferroso | 1 mg/kg/día. No dar zinc | Mientras la fórmula sea predominante o exclusiva |
| Prematuro moderado o tardío | Fórmula predominante o exclusiva | Hierro, sulfato ferroso | 2 mg/kg/día. No dar zinc | Mientras la fórmula sea predominante o exclusiva |
| Recién nacido | Todos | Vitamina K | Profilaxis universal. Ninguna fuente da la dosis | Al nacer |
| Preconcepción y embarazo | `condicion_embarazo = S`, o los 3 meses previos si se registran | Ácido fólico | 0,4–0,8 mg/día | 3 meses antes y 12 semanas post concepción |
| Embarazo | Desde las 16 semanas | Hierro, sulfato ferroso | 30–60 mg/día. El requerimiento de la dieta sigue en 27 mg | 16 semanas en adelante |
| Embarazo | Segundo trimestre | Calcio | Entrega en CESFAM junto con el sulfato ferroso. Sin mg en el resumen | Segundo trimestre |
| Embarazo | — | Vitamina D | 400 UI (15 µg)/día | Gestación |
| Cualquier edad, solo si hay indicación clínica | Malabsorción, esteatorrea, SIC, refuerzo | Módulos | Nessucar (5 g, maltodextrina), MCT (8,55 kcal/ml), Proteinex (8,5 g aportan 5 g de proteína) | No son suplemento de rutina por edad |

No indicar el hierro de 1 mg/kg del lactante de término si recibe fórmula fortificada: el DRI de 7–12 meses (11 mg) se cubre con la fórmula. La excepción es el prematuro con fórmula, con la dosis de la tabla y sin zinc.

Desde el año el DRI de vitamina D es 15 µg (600 UI). La clase no ordena seguir suplementando 400 UI después del año. Una diapositiva práctica de preescolar anota 200 UI/día a los 2–5 años; contradice el DRI de 15 µg de la misma unidad, así que el calculador no la usa como default.

### H) Tabla: `public.prescripcion_formula` (1 : N con `public.paciente`)

Cuando no hay LME. Fórmula de inicio &lt; 6 meses; fórmula de continuación desde los 6 hasta los 12 meses; al año se pasa a preparación familiar (LPF o Purita cereal).

| Campo | Tipo de Datos | Restricción / Key | Descripción | Regla |
| --- | --- | --- | --- | --- |
| `paciente_id_paciente` | INTEGER | FOREIGN KEY, PRIMARY KEY | | |
| `fecha` | DATE | PRIMARY KEY | | |
| `tipo_formula` | VARCHAR(24) | NOT NULL | | `inicio` / `continuacion` / `lpf` / `purita_cereal` / `especial` |
| `kcal_100ml` | NUMERIC(4,1) | NOT NULL | Del rótulo o de la preparación. | El nutricionista lo ingresa |
| `volumen_dia_ml` | INTEGER | | | `ROUND(requerimiento_kcal / kcal_100ml × 100)` |
| `tomas_dia` | SMALLINT | | | Primeros 2–3 meses: cada 3–4 h (7 u 8 tomas). A los 6 meses: cada 4 h (5 o 6 tomas), una o dos de ellas nocturnas. Primeros días ~60 ml por toma; a los 5 meses ~200 ml por toma |
| `volumen_toma_ml` | INTEGER | | | `volumen_dia_ml / tomas_dia`. Control a los 5 meses: 140–160 ml × kg/día |
| `preparacion` | TEXT | | Texto de dilución. | Ver abajo |
| `indicacion_medica` | BOOLEAN | DEFAULT FALSE | Fórmulas especiales (alergia, error congénito, gastrointestinal). | La clase: solo bajo prescripción médica |

Preparaciones del programa, cuando no hay fórmula comercial:

| Edad | Preparación |
| --- | --- |
| &lt; 6 meses, sin fórmula de inicio | Leche Purita fortificada al 7,5% + maltodextrina al 3% (o sacarosa al 3%) + aceite al 2% (canola o soya) |
| 6 meses a 11 meses 29 días | LPF al 7,5%, medida de 5 g. El resumen anota azúcar 5% y aceite; cereal no. La clase, en cambio, agrega cereal al 5% |
| 1 año a 1 año 5 meses 29 días | LPF al 10%, medida de 5 g, azúcar 5% |
| 1 año 6 meses a 5 años 11 meses 29 días | Leche Purita Cereal al 10%, medida de 5 g |
| Recién nacido a 5 meses 29 días | Leche Purita Mamá: 25 g, 1 medida en 200 ml (12,5%). Es de la gestante, no del lactante |
| 6 meses a 5 años 11 meses 29 días, refuerzo | Mi Sopita: 50 g, 1 medida en 200 ml (25%) |
| 18–72 meses | Purita cereal al 10% (20 g en 200 ml) si no está en el tramo LPC. Cubre ~85% de la proteína de ese alimento |

Leche de vaca sin modificar: no corresponde en el menor de 1 año (relación caseína/albúmina inadecuada).

Pasos que muestra el front, en este orden: requerimientos → tipo de fórmula según edad → kcal/100 ml → volumen diario → número de tomas → ml por toma.

## Agua

Holliday-Segar, que es la fórmula que la clase nombra. El tramo &gt; 20 kg de la diapositiva dice «1000 ml + 20 ml por kg por encima de 10 kg» y no cierra con el tramo de 10–20 kg. El calculador usa los tres tramos clásicos:

```text
recién nacido:     125–145 ml/kg  (sugerir 135 si no hay otra indicación)
< 10 kg:           100 ml/kg
10 a 20 kg:        1000 + 50 × (kg − 10)
> 20 kg:           1500 + 20 × (kg − 20)
```

Rojas y Guerrero, como rango alternativo en pantalla (ml/kg/día): primera semana 85; recién nacido 120–150; lactante 100–120; preescolar 80–100; escolar 60–80; adolescente 40–60. El resumen fija además, para el adolescente, 1,5–2 litros al día (6–8 vasos).

## Controles de salud del niño

`catalogo_control_infantil`. Resumen 2 de la práctica. El nutricionista aparece a los 5 meses y a los 3 años 6 meses; el resto del calendario sirve para saber con quién coincide el control y para recordar el odontológico.

| Etapa | Edad | Profesional |
| --- | --- | --- |
| RN | Díada, antes de los 10 días | Matrona o médico |
| RN | 1 mes | Médico |
| Lactante menor | 2 meses | Enfermera o médico |
| Lactante menor | 3 meses | Médico |
| Lactante menor | 4 meses | Enfermera o médico |
| Lactante menor | 5 meses | Nutricionista |
| Lactante menor | 6 meses | Enfermera o médico, y odontólogo |
| Lactante menor | 8 meses | Enfermera o médico |
| Lactante mayor | 12 y 18 meses | Enfermera o médico |
| Preescolar | 2 años | Enfermera o médico, y odontólogo |
| Preescolar | 3 años | Enfermera o médico |
| Preescolar | 3 años 6 meses | Nutricionista |
| Preescolar | 4 años | Enfermera o médico, y odontólogo |
| Preescolar | 5 años | Enfermera o médico |
| Escolar | 6 años | Enfermera o médico, y odontólogo |
| Escolar | 7, 8 y 9 años | Enfermera o médico |

## Vacunas

`catalogo_vacuna`. Sale del resumen de práctica. La vitamina K del recién nacido no es una vacuna: sigue como profilaxis aparte. El asterisco de fiebre amarilla está en el resumen y la nota al pie no viene en el documento; el front la muestra igual, sin inventar la condición.

| Edad | Vacuna | Protege contra |
| --- | --- | --- |
| Recién nacido | BCG | Enfermedad invasora por *M. tuberculosis* |
| Recién nacido | Hepatitis B | Hepatitis B |
| 2, 4 y 6 meses | Hexavalente | Hepatitis B, difteria, tétanos, tos convulsiva, Hib y poliomielitis |
| 2 y 4 meses | Neumocócica conjugada | Enfermedad invasora por *S. pneumoniae* |
| 6 meses | Neumocócica conjugada | La misma. En el resumen esta dosis queda marcada solo para prematuros |
| 12 meses | Tres vírica | Sarampión, rubéola y parotiditis |
| 12 meses | Meningocócica conjugada | *N. meningitidis* |
| 12 meses | Neumocócica conjugada | *S. pneumoniae* |
| 18 meses | Hexavalente | Hepatitis B, difteria, tétanos, tos convulsiva, Hib y poliomielitis |
| 18 meses | Hepatitis A | Hepatitis A |
| 18 meses | Varicela | Varicela |
| 18 meses | Fiebre amarilla | Fiebre amarilla |
| 1° básico | Tres vírica y dTp acelular | Sarampión, rubéola, parotiditis; difteria, tétanos, tos convulsiva |
| 4° básico | VPH, primera dosis | Virus papiloma humano |
| 5° básico | VPH, segunda dosis | Virus papiloma humano |
| 8° básico | dTp acelular | Difteria, tétanos, tos convulsiva |
| Embarazo, desde las 28 semanas | dTp acelular | Difteria, tétanos, tos convulsiva |

La neumocócica del adulto mayor de 65 años no entra en este módulo.

## PNAC

`catalogo_pnac`. Formato y hasta qué edad se entrega. LPM es de la gestante (control APS, FONASA libre elección o ISAPRE de FF.AA.), no del niño.

| Subprograma | Producto | Formato | Desde | Hasta |
| --- | --- | --- | --- | --- |
| Básico | LPF | 1 kg | 6 meses | 1 año 5 meses 29 días |
| Básico | LPC | 1 kg | 1 año 6 meses | 5 años 11 meses 29 días |
| Básico | LPM | 1/2 kg | Gestación en control | 5 meses 29 días |
| Refuerzo (DN o riesgo de DN) | LPF | 1 kg | 6 meses | 1 año 5 meses 29 días |
| Refuerzo | LPC | 1 kg | 1 año 6 meses | 5 años 11 meses 29 días |
| Refuerzo | LPM | 1/2 kg | Gestación en control | 5 meses 29 días |
| Refuerzo | Mi Sopita | 1 kg | 6 meses | 5 años 11 meses 29 días |
| Prematuros | Fórmula de inicio | 400 y 900 g | Nacimiento &lt; 1500 g y/o &lt; 32 semanas | 12 meses de edad gestacional corregida |
| Prematuros | Fórmula de continuación | 400 y 900 g | La misma condición | 12 meses de edad gestacional corregida |
| Prematuros | LPM | 1/2 kg | Gestante | 5 meses 29 días de edad gestacional corregida, como lo anota el resumen |
| Enfermedades especiales | Sustitutos proteicos | 200, 400, 500 y 900 g | Nacimiento | 17 años 11 meses 29 días. También mujeres con PKU embarazadas o en etapa preconcepcional |

## Reconstitución de fórmulas

`catalogo_reconstitucion_formula`. Una medida del envase se disuelve en el agua indicada. `gr_200ml`, medidas por 200 ml y dilución sirven para armar el volumen del día. El resumen además trae equivalencias de medida entre marcas (por ejemplo cuántas medidas de Nestum arroz reemplazan una de NAN); no se copian aquí porque cambian con el envase y el nutricionista las confirma en el tarro. Las kcal/100 ml siguen saliendo del rótulo: esta tabla no las trae.

| Producto | g/medida | Agua (ml) | g/200 ml | Medidas/200 ml | Dilución (%) |
| --- | ---: | ---: | ---: | ---: | ---: |
| NAN Prematuros | 5,37 | 30 | 35,8 | 7 | 18 |
| Similac NeoSure | 9,8 | 60 | 32,6 | 3 | 16 |
| SMA Gold Transición | 4,7 | 30 | 31,3 | 7 | 16 |
| Enfamil Enfacare Premium | 9,8 | 60 | 32,7 | 3 | 16 |
| S26 PDF Gold | 8,8 | 50 | 35,2 | 4 | 18 |
| Nutrilon Prematuro | 5,6 | 30 | 37,3 | 7 | 19 |
| NAN 1, NAN 1 Optipro, Nidal 1 | 4,3 | 30 | 28,7 | 7 | 14 |
| Similac 1 | 8,8 | 60 | 29,3 | 3 | 15 |
| Nutrilon Premium 1 | 4,5 | 30 | 30,0 | 7 | 15 |
| S26 Gold | 4,2 | 30 | 28,0 | 7 | 14 |
| NAN 2 | 4,6 | 30 | 30,7 | 7 | 15 |
| Similac 2 | 10,4 | 60 | 34,7 | 3 | 17 |
| NAN 2 Optipro | 4,63 | 30 | 30,9 | 7 | 15 |
| Nidal 2, Promil Gold 2 | 4,7 | 30 | 31,3 | 7 | 16 |
| Nutrilon Premium 2 | 4,9 | 30 | 32,7 | 7 | 16 |
| NAN 3 | 4,6 | 30 | 30,7 | 7 | 15 |
| Similac 3 | 10,4 | 60 | 34,7 | 3 | 17 |
| NAN 3 Optipro | 4,63 | 30 | 30,9 | 7 | 15 |
| Nutrilon Premium 3 | 5 | 30 | 33,3 | 7 | 17 |
| Progress Gold 3 | 8,8 | 30 | 58,7 | 7 | 29 |
| NAN H.A. | 4,37 | 30 | 29,1 | 7 | 15 |
| NAN Confort, NAN Soya, NAN Sin Lactosa, NAN A.R., NAN Althera | 4,4 | 30 | 29,3 | 7 | 15 |
| Alfamino | 4,6 | 30 | 30,7 | 7 | 15 |
| Nutrilon Peptijunior | 4,3 | 30 | 28,7 | 7 | 14 |
| Neocate | 4,75 | 30 | 31,7 | 7 | 16 |
| Nutrilon H.A., Nutrilon Comfort | 4,6 | 30 | 30,7 | 7 | 15 |
| Nutrilon A.R. | 4,4 | 30 | 29,3 | 7 | 15 |
| Nutrilon Sin Lactosa | 4,3 | 30 | 28,7 | 7 | 14 |

Progress Gold 3 queda con 29% porque así está en el resumen; conviene contrastarlo con el envase antes de usarlo en una preparación.

## Recordatorios de consulta que no son tablas

Alimentación del niño sano, para el texto de la minuta:

- 0–6 meses: LME. Si no alcanza, fórmula de inicio. Partir cerca de 60 ml por toma.
- Desde los 6 meses: alimentación complementaria. Densidad 65–70 kcal/100 g. Las dos papillas no deben pasar del 50% de la energía del día; el resto sigue siendo leche. Sin sal, sin azúcar, sin edulcorantes. Aceite crudo 2,5–3 ml en la sopa puré. Temperatura tibia (~37 °C).
- Orden de la guía MINSAL 2015 citada en clase: cereales con gluten desde los 6 meses (también con familiar celíaco de primer grado); pescado 2 veces/semana desde los 6–7 meses (también con antecedente de atopia); legumbres molidas a los 7–8 meses; huevo a los 9–10 meses.
- Consistencia: puré fino a los 6 meses; más grueso con los incisivos (8–9 meses); molido con tenedor al año.
- Horarios: 6–8 meses, cinco tomas (7, 11, 15, 19, 23 h); desde los 12 meses, cuatro (8, 12, 16, 20 h).
- 12–24 meses: se incorpora a la mesa familiar. Leche materna puede continuar.

Dificultad alimentaria: la clase separa lo orgánico de lo no orgánico (neofobia, selectividad, apetito limitado). Prematurez y PEG son factores de riesgo. No generar un diagnóstico psiquiátrico desde el z-score; si hay falla de crecimiento, el panel solo marca la alarma estatural y de peso.

Actividad, como texto del escolar y no como FITT de `calculos_deportiva`: sesión de 30–45 min entre los 2 y 5 años; 60–90 min entre los 6 y 14. El gasto no se calcula con MET en este módulo.

## Algoritmo del backend

Al guardar antropometría de un paciente menor de 18 años:

1. Leer `perfil_pediatrico`. En el prematuro, la edad de las curvas es la corregida hasta los 24 meses (32 semanas o menos) o los 12 meses (33 a 36 semanas).
2. Buscar L, M, S en `lms_oms` para el mes cumplido (o la talla, en peso/longitud y peso/estatura) y calcular el z de cada indicador: P/E bajo 10 años, T/E, P/T bajo 5 años, IMC/E desde 5 años.
3. Clasificar talla, peso/edad, peso/talla, IMC/edad, PC, cintura, cintura/estatura y DNI con los cortes de este documento. Default: OMS 2006 bajo 5 años y OMS 2007 desde los 5. CDC/NCHS se puede elegir desde los 6 años y no calcula z.
4. Si hay Tanner y \|EC − EB\| &gt; 12 meses, repetir el z con la edad biológica y mostrar los dos resultados. El que manda para el DNI es el de la edad biológica.
5. Calcular talla diana si están las dos tallas parentales.
6. Comparar con el control anterior: cambio de clasificación desde 5 años, cm en 6 y 12 meses, gramos en 6 meses y cambio de IMC de 1,5 puntos o más en 6 meses o menos. Armar `alarma_estatural`.
7. Calcular `calculos_pediatria` con `kcal_kg` salvo que el nutricionista haya fijado otro método. Entre 6 y 11 años usar la kcal/kg del nivel de actividad, no el ±15%. Escribir kcal y micronutrientes compartidos en `public.requerimiento`. Si está embarazada, sumar 0 / 340 / 452 kcal y contrastar la ganancia con el rango del resumen.
8. Devolver el suplemento sugerido: vitamina D hasta el año de edad corregida, hierro 1 mg/kg si hay LME desde los 4 meses, hierro 1 o 2 mg/kg sin zinc si es prematuro con fórmula, vitamina K si es recién nacido, y en el embarazo ácido fólico, sulfato ferroso desde las 16 semanas, vitamina D 400 UI y calcio del segundo trimestre.
9. Si la edad cae en un control de `catalogo_control_infantil` o en una vacuna de `catalogo_vacuna` todavía no registrada, el front lo muestra como recordatorio. No bloquea la minuta.

Ejemplo de la pieza de energía por defecto:

```sql
SELECT
    p.id_paciente,
    a.peso_kg,
    a.talla_cm,
    a.perimetro_cefalico_cm,
    c.kcal_kg,
    ROUND(c.kcal_kg * a.peso_kg) AS kcal_dia_moderada
FROM public.paciente p
JOIN public.antropometria a
  ON a.paciente_id_paciente = p.id_paciente
 AND a.fecha = :fecha
JOIN public.catalogo_kcal_edad c
  ON c.sexo = p.sexo
 AND :edad_meses >= c.edad_desde_meses
 AND :edad_meses < c.edad_hasta_meses
WHERE p.id_paciente = :id_paciente;
```

`catalogo_kcal_edad` guarda `edad_desde_meses` y `edad_hasta_meses` además de las columnas de las tablas de arriba (`sexo`, `peso_mediana_kg`, `kcal_kg`).
