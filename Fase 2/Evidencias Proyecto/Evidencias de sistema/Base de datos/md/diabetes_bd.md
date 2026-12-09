# Resumen de Estructuras Agregadas y Modificadas en Railway PostgreSQL

| Tabla PostgreSQL | Relación con Paciente | Estado en Fase 2 | Propósito Principal |
| --- | --- | --- | --- |
| `public.calculos_diabetes` | 1 : N | NUEVA | Configuración paramétrica de ratios I:CHO por comida, sensibilidad y metas metabólicas. |
| `public.esquema_insulinoterapia` | 1 : N | NUEVA | Registro detallado de tipos de insulina (NPH, ultrarrápida, etc.), dosis, horarios y HGO. |
| `public.registro_glicemia` | 1 : N | NUEVA | Lecturas capilares/sensores, momento del día, nivel de hipoglicemia y dosis de rescate. |
| `public.complicaciones_diabetes` | 1 : 1 | NUEVA | Complicaciones micro/macrovasculares para validación de seguridad en prescripción de ejercicio. |
| `public.diagnosticos_medicos` | 1 : N | NUEVA | Sugerencias de diagnósticos con recordatorio de síntomas clásicos. |

## Nuevas Tablas a Incorporar en Railway PostgreSQL

### A) Tabla: `public.calculos_diabetes` (1 : N con `public.paciente`)

Almacena la configuración clínica paramétrica necesaria para el algoritmo del calculador de bolo de insulina (Bolus Wizard) del paciente insulinodependiente.

| Campo | Tipo de Datos | Restricción / Key | Descripción | Valor por Defecto / Regla |
| --- | --- | --- | --- | --- |
| `paciente_id_paciente` | INTEGER | FOREIGN KEY (`paciente.id_paciente`) ON DELETE CASCADE, UNIQUE<br>PRIMARY KEY | Vínculo con el paciente. Relación de tipo 1:N. | N/A |
| `fecha_hora` | TIMESTAMP | PRIMARY KEY | Fecha y hora exacta de la lectura glicémica. | `DEFAULT CURRENT_TIMESTAMP` |
| `correccion_glicemia_pre` | INTEGER | | N° unidades que se requieren para bajar la glicemia a un nivel normal | Calculado:<br>`IF (ROUND((glicemia_ayuno-glicemia_ayuno_meta)/sensibilidad)) < 0: 0 ELSE (ROUND((glicemia_ayuno-glicemia_ayuno_meta)/sensibilidad)` |
| `sensibilidad` | NUMERIC(4,1) | | Factor de Sensibilidad a la Insulina. Cantidad de glicemia en mg/dL que desciende con 1U de insulina. | Calculado: `1800/n_unidades_dia` |
| `n_unidades_dia` | INTEGER | | Número de unidades de insulina que el paciente se administra al día | El paciente llega con este valor dado por el médico |
| `n_unidades_dia_indic` | INTEGER | | Número de unidades de insulina que el paciente debiera administrarse al día | `correccion_glicemia_pre + (cho_t_comida_indic / IF ratio_registro NOT NULL THEN ratio_registro ELSE ratio_teorico)` |
| `ratio_teorico` | NUMERIC(4,1) | | Gramos de carbohidratos cubiertos por 1 unidad de insulina. | Calculado: `500/n_unidades_dia`<br>(usado cuando no tenemos `ratio_registro`) |
| `ratio_registro` | NUMERIC(4,1) | | Gramos de carbohidratos cubiertos por 1 unidad de insulina. | Calculado: `cho_t_comida_paciente / n_unidades_precomida`<br>(más exacto que `ratio_teorico`) |
| `cho_t_comida_paciente` | NUMERIC(4,1) | | Gramos de carbohidratos consumidos por el paciente por tiempo de comida | Calculado a partir de datos de registro de dieta (ver consulta SQL debajo de esta tabla) |
| `cho_t_comida_indic` | NUMERIC(4,1) | | Gramos de carbohidratos consumidos por el paciente por tiempo de comida indicado por nutri | Nutricionista ingresa este valor |
| `n_unidades_precomida` | INTEGER | | | El paciente llega con este valor |
| `glicemia_ayuno_meta` | INTEGER | | Meta de glicemia preprandial (ayunas) del paciente en mg/dL. | Calculado:<br>Escolares/adolescentes: 70-130 mg/dl<br>Adultos: 80-130 mg/dl |
| `glicemia_ayuno_meta_t` | INTEGER | | Meta de glicemia por tiempo en rango | Calculado:<br>`diag_diabetes` = DM1 o DM2: > 70% (70–180 mg/dL)<br>`diag_diabetes` = DM1 o DM2 + `fragilidad` = TRUE: > 50% (70–180 mg/dL)<br>`diag_diabetes` = DM1 + embarazada: > 70% (63–140 mg/dL)<br>`diag_diabetes` = DM2 + embarazada o DM gestacional: > 85% (63–140 mg/dL) |
| `glicemia_post_meta` | INTEGER | | Meta de glicemia postprandial (después de comer) del paciente en mg/dL. | Calculado:<br>Escolares/adolescentes: 90-180 mg/dl<br>Adultos: <180 mg/dl |
| `glicemia_bedtime_meta` | INTEGER | | Meta de glicemia antes de acostarse del paciente en mg/dL. | Calculado:<br>Escolares/adolescentes: 110-180 mg/dl<br>Adultos: 100–160 mg/dL |
| `hba1c_meta` | NUMERIC(3, 1) | | Nivel de glucosa en sangre promedio en los últimos 3 meses | Calculado:<br>Escolares/adolescentes: <7.5%<br>Adultos: <7% |

#### Obtención de `cho_t_comida_paciente`

Consulta extraída del documento original:

[Consulta SQL para cho_t_comida_paciente]

```sql
SELECT DISTINCT primer_nombre || ' ' || apellido_paterno
, dieta_carbohidratos
, COUNT(DISTINCT det.id_tiempo_comida) "tiempos_comida"
, dieta_carbohidratos / COUNT(DISTINCT det.id_tiempo_comida) "cho_t_comida_paciente"
FROM public.paciente p
JOIN public.dieta_diaria dd
ON p.id_paciente = dd.paciente_id_paciente
JOIN public.detalle_dieta det
ON dd.id_dieta_previa = det.dieta_diaria_id_dieta_previa
WHERE id_paciente = 2
AND dd.fecha = (
    SELECT MAX(dd.fecha)
    FROM public.paciente p
    JOIN public.dieta_diaria dd
    ON p.id_paciente = dd.paciente_id_paciente
    WHERE id_paciente = (id_paciente a buscar)
)
GROUP BY primer_nombre || ' ' || apellido_paterno
, dieta_carbohidratos
```

Ejemplo de resultado:

| dieta_carbohidratos | tiempos_comida | cho_t_comida_paciente |
| ---: | ---: | ---: |
| 174.34000 | 4 | 43.585000000000000 |

* Escolar / adolescente / adulto --> obtenido de public.paciente.fecha_nacimiento con la siguiente consulta

```sql
SELECT 
	fecha_nacimiento,
    AGE(CURRENT_DATE, fecha_nacimiento) AS edad_intervalo,
    CASE 
        WHEN (CURRENT_DATE - fecha_nacimiento) <= 28 THEN 'Recién nacido'
        WHEN AGE(CURRENT_DATE, fecha_nacimiento) < INTERVAL '2 years' THEN 'Lactante'
        WHEN AGE(CURRENT_DATE, fecha_nacimiento) < INTERVAL '6 years' THEN 'Preescolar'
        WHEN AGE(CURRENT_DATE, fecha_nacimiento) < INTERVAL '10 years' THEN 'Escolar'
        WHEN AGE(CURRENT_DATE, fecha_nacimiento) < INTERVAL '20 years' THEN 'Adolescente'
        WHEN AGE(CURRENT_DATE, fecha_nacimiento) < INTERVAL '60 years' THEN 'Adulto'
        ELSE 'Adulto Mayor'
    END AS grupo_etario
FROM public.paciente;
```

### B) Tabla: `public.registro_glicemia` (1 : N con `public.paciente`)

Almacena las lecturas de glicemia diaria registradas de manera capilar o mediante sensores continuos para los cálculos de Tiempo en Rango (TIR) y alarmas de emergencia de hipoglicemia.

| Campo | Tipo de Datos | Restricción / Key | Descripción | Valor por Defecto / Regla |
| --- | --- | --- | --- | --- |
| `paciente_id_paciente` | INTEGER | FOREIGN KEY (`paciente.id_paciente`) ON DELETE CASCADE<br>PRIMARY KEY | Vínculo con el paciente. | N/A |
| `fecha_hora` | TIMESTAMP | PRIMARY KEY | Fecha y hora exacta de la lectura glicémica. | `DEFAULT CURRENT_TIMESTAMP` |
| `glicemia_ayuno` | INTEGER | | Nivel de glucosa en sangre en mg/dL en ayunas | N/A |
| `glicemia_2h` | INTEGER | | Nivel de glucosa en sangre en mg/dL post-carga de glucosa | N/A |
| `glicemia_casual` | INTEGER | | Nivel de glucosa en sangre en mg/dL en cualquier momento del día | N/A |
| `hba1c` | NUMERIC(4, 1) | | Nivel de glucosa en sangre en últimos 3 meses en % | N/A |
| `nivel_hipoglicemia` | VARCHAR(25) | | Clasificación automática de riesgo según valor de glicemia. Si cualquiera de los valores glicemia_ayuno, glicemia_2h o glicemia_casual están bajos, se genera la siguiente alerta: | normal (todos los valores normales) / leve o moderada (al menos una de las mediciones de glicemia entre 54-69) / severa (al menos una de las mediciones de glicemia < 54) |
| `sintomas` | VARCHAR(100) | | Nutricionista describe síntomas de diabetes. | N/A |
| `sintomas_presentes` | BOOLEAN | | Indica si el paciente reporta mareos, sudor, etc. Nutricionista selecciona mediante checkbox. | TRUE / FALSE |
| `tratar_rescate_cho_g` | NUMERIC(4,1) | | Gramos de CHO de rápida absorción consumidos. | 10g (niño) / 15g (adulto) |

- Añadir advertencia en el front si glicemia < 70 mg/dl (hipoglicemia), dar **AZÚCAR 0,3g por Kg de peso**. Medir HGT (hemoglucotest) en sangre después de 10-15 min; debiera esperarse idealmente HGT > 100 mg/dL.

### C) Tabla: `public.diagnosticos_medicos` (1 : N con `public.paciente`)

| Campo | Tipo de Datos | Restricción / Key | Descripción | Valor por Defecto / Regla |
| --- | --- | --- | --- | --- |
| `paciente_id_paciente` | INTEGER | FOREIGN KEY (`paciente.id_paciente`) ON DELETE CASCADE<br>PRIMARY KEY | Vínculo con el paciente. | N/A |
| `fecha` | DATE | PRIMARY KEY | | |
| `diag_diabetes` | VARCHAR(30) | NOT NULL | Diagnóstico de diabetes mellitus: DM1, DM2, DM gestacional | |
| `fragilidad` | BOOLEAN | NOT NULL | TRUE si el paciente es frágil, FALSE si no | |

- Criterio ADA 2010:
  - **Glicemia normal:**
    - Glicemia ayuno < 100 mg/dl
    - Glicemia 2 hrs post-carga < 140 mg/dl
  - **Glicemia alterada en ayuno:**
    - Glicemia ayuno 100-125 mg/dl
  - **Intolerancia a la glucosa:**
    - Glicemia 2 hrs post-carga 140-199 mg/dl
  - **Alto riesgo de diabetes:**
    - HbA1C 5.7-6.4
  - **Diabetes mellitus:**
    - 2x Glicemia ayuno >= 126 mg/dl
    - 2x Glicemia 2 hrs post-carga >= 200 mg/dl
    - HbA1C >= 6.5
    - Glicemia casual >= 200 mg/dl + síntomas clásicos de DM

(Síntomas clásicos: polidipsia, poliuria, polifagia, nicturia, pérdida de peso de rápida evolución, deshidratación y en ocasiones cetoacidosis, compromiso de conciencia) → añadir a sección diabetes de ficha clínica como texto recordatorio.

**Si el examen sale alterado aparecerá una sugerencia de diagnóstico modificable por el nutri.**

### D) Tabla: `public.esquema_insulinoterapia` (NUEVA - Relación 1 : N con `public.paciente`)

Esta tabla almacena el esquema insulínico y farmacológico del paciente. Es fundamental porque las insulinas NPH presentan un pico de acción a las 6-12 horas que exige programar colaciones nocturnas obligatorias para evitar hipoglicemias a las 4:00 AM, mientras que medicamentos como iSGLT2 alertan contra dietas muy bajas en carbohidratos.

| Campo | Tipo de Dato | Key / Restricción | Descripción Clínica / Regla | Valor / Fórmula |
| --- | --- | --- | --- | --- |
| `paciente_id_paciente` | INTEGER | FOREIGN KEY (`paciente.id_paciente`) ON DELETE CASCADE<br>PRIMARY KEY | Vínculo con el paciente. | N/A |
| `fecha` | DATE | PRIMARY KEY | Fecha del esquema de insulinoterapia | |
| `tipo_insulina` | VARCHAR(30) | NOT NULL | Clasificación de acción de la insulina. | Ultrarrápida / Rápida / NPH / Lenta |
| `nombre_comercial` | VARCHAR(50) | | Nombre del fármaco/laboratorio registrado en ISP. | Ej. Novorapid, Lantus, Humulin N |
| `dosis_unidades` | NUMERIC(4,1) | NOT NULL | Unidades de insulina inyectadas en ese horario. | Ej. 16.0 U |
| `horario_admin` | TIME | NOT NULL | Hora exacta de inyección. | Ej. 07:00:00, 21:00:00 |
| `momento_dia` | VARCHAR(25) | NOT NULL | Ocasión de la dosis. | pre_desayuno / pre_cena / bedtime |
| `combinado_hgo` | BOOLEAN | DEFAULT FALSE | Indica si el paciente utiliza hipoglicemiante oral. | TRUE / FALSE |
| `detalle_hgo` | TEXT | | Especificación del fármaco oral si aplica. | Metformina, iSGLT2, DPP4, etc. |

### E) Tabla: `public.complicaciones_diabetes` (NUEVA - Relación 1 : 1 con `public.paciente`)

Esta nueva tabla almacena la presencia de complicaciones crónicas micro y macrovasculares de la diabetes. El backend consulta esta tabla para activar filtros y contraindicaciones automáticas de seguridad en la sección de prescripción de ejercicio físico de la Minuta.

| Campo | Tipo de Datos | Key / Restricción | Descripción Clínica / Regla | Valor / Fórmula |
| --- | --- | --- | --- | --- |
| `id_complicaciones` | INTEGER | PRIMARY KEY | Identificador del registro de complicaciones. | N/A |
| `paciente_id_paciente` | INTEGER | FOREIGN KEY, UNIQUE | Vínculo 1:1 con la ficha del paciente. | ON DELETE CASCADE |
| `retinopatia_diabetica` | BOOLEAN | DEFAULT FALSE | Presencia de retinopatía. | Bloquea ejercicios con Valsalva/alta PA intraocular |
| `neuropatia_periferica` | BOOLEAN | DEFAULT FALSE | Presencia de neuropatía periférica. | Exige calzado adecuado y evita alto impacto plantar |
| `neuropatia_autonomica` | BOOLEAN | DEFAULT FALSE | Presencia de neuropatía autonómica. | Exige ejercicios submáximos por hipotensión ortostática |
| `nefropatia_diabetica` | BOOLEAN | DEFAULT FALSE | Presencia de daño renal diabético. | Vigila alzas bruscas de PA durante el ejercicio |
| `enfermedad_vascular` | BOOLEAN | DEFAULT FALSE | Presencia de enfermedad vascular/EAP. | Requiere programa de ejercicio supervisado |
| `hta_concomitante` | BOOLEAN | DEFAULT FALSE | Presencia de hipertensión arterial. | Semáforo bloquea si PAS >= 160 o PAD >= 110 |

## Consultas SQL Optimizadas y Algoritmos de Backend

### A) Algoritmo en Backend (PL/pgSQL / Node.js) para Calculador de Bolo (Bolus Wizard)

El backend ejecutará la siguiente función lógica al recibir la solicitud de dosis pre-comida:

1. **Obtención de Parámetros:** Obtener `ratio_registro`. Si es NULL, usar `ratio_teorico` (`500 / n_unidades_dia`).
2. **Componente Prandial (Insulina para comer):** `Bolo_CHO = cho_ingresados_g / ratio`
3. **Componente Corrección (Insulina para hiperglicemia):** `Sensibilidad = 1800 / n_unidades_dia`. `Correccion = (glicemia_capilar_actual - glicemia_ayuno_meta) / Sensibilidad`.
4. **Validación de Seguridad:** Si la glicemia actual es menor a la meta, Corrección será negativa. La suma `Bolo_Total = GREATEST(0, Bolo_CHO + Correccion)` evita dosis negativas. Redondear al 0.5 U más cercano.

El control glicémico preciso requiere armonizar la ingesta de hidratos de carbono (CHO) con la dosis de insulina rápida administrada por el paciente antes de cada comida (bolo prandial).

### B) Algoritmo del Calculador de Bolo (Bolus Wizard)

La dosis de bolo prandial se compone de dos partes: el bolo de alimentos (para metabolizar los carbohidratos a consumir) y el bolo de corrección (para retornar una glicemia elevada al rango meta de seguridad):

```text
Bolo Prandial = (Gramos_CHO / Ratio_CHO) + ((glicemia - Glicemia_Objetivo) / FSI)
```

**Reglas de Redondeo Físico para el Programador (Controlador Node.js):**

El resultado de la división de corrección puede ser negativo si la glicemia actual es inferior a la meta. Se permite la resta, pero el Bolo Prandial total sugerido final nunca debe ser menor a cero; de lo contrario, setear automáticamente en 0.0 U para evitar hipoglicemias críticas.

Las jeringas y bombas de insulina del mercado chileno tienen graduaciones físicas de 0.5 unidades. Por lo tanto, el backend debe redondear el bolo resultante al 0.5 más cercano.

### C) Protocolo de Rescate de Hipoglicemia (Regla de los 15)

Si un paciente registra una glicemia capilar menor a 70 mg/dL, el sistema debe gatillar una alerta crítica de UI en la app web con instrucciones claras. El volumen de carbohidratos simples a inyectar por vía oral se determina en base al peso corporal actual para evitar rebotes hiperglucémicos severos:

- **Si Peso < 50 kg (generalmente pediátricos o adultos de bajo peso):** Sugerir la ingesta inmediata de 10 gramos de carbohidratos de absorción rápida (ej. 2 tabletas de glucosa o 2 cucharaditas de azúcar disueltas en agua).
- **Si Peso >= 50 kg (población adulta estándar):** Sugerir la ingesta inmediata de 15 gramos de carbohidratos de absorción rápida (ej. 1 vaso de jugo de fruta de 200 ml, o 3 cucharaditas de azúcar disueltas).