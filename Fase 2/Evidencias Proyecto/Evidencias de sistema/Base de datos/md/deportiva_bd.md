# Resumen de Estructuras Agregadas y Modificadas en Railway PostgreSQL

El requerimiento calórico actual (`fn_calcular_kcal`) usa Mifflin-St Jeor × (`valor_naf` + `valor_factor`). La NAF de `public.nivel_actividad_fisica` describe el estilo de vida, no la sesión de ejercicio. En nutrición deportiva el gasto de entrenamiento se calcula con MET y se suma al GET, y la prescripción FITT se filtra por un semáforo de seguridad según patología.

| Tabla PostgreSQL | Relación con Paciente | Estado en Fase 2 | Propósito Principal |
| --- | --- | --- | --- |
| `public.catalogo_mets` | Catálogo (sin FK a paciente) | NUEVA | MET de actividades para calcular kcal de sesión (`MET × peso_kg × horas`). |
| `public.perfil_deportivo` | 1 : N | NUEVA | Deporte, objetivo, fase y volumen semanal que condicionan GET, macros y FITT. |
| `public.calculos_deportiva` | 1 : N | NUEVA | GET por MET, extra calórico semanal, CHO peri-ejercicio, proteína g/kg e hidratación. |
| `public.sesion_ejercicio` | 1 : N | NUEVA | Registro de sesiones (tipo, intensidad, duración, Borg, MET y kcal). |
| `public.prescripcion_ejercicio` | 1 : N | NUEVA | Plan FITT (frecuencia, intensidad, tipo, tiempo) según objetivo y patología. |
| `public.evaluacion_capacidad_fisica` | 1 : N | NUEVA | Tests de fitness (VO2, 6MWT, RM, prensión, sit-to-stand, salto, IPAQ). |
| `public.control_pre_ejercicio` | 1 : N | NUEVA | Check de seguridad pre-sesión: PA, FC, glicemia, SpO2, Hb y síntomas. |
| `public.contraindicaciones_ejercicio` | 1 : 1 | NUEVA | Flags de seguridad (cáncer, CV, DM, ERC, obesidad) para semáforo de prescripción. |

**Tablas existentes a consumir (no se recrean):**

- `public.nivel_actividad_fisica`: NAF de estilo de vida. No reemplaza el gasto por sesión.
- `public.requerimiento`: el GET final debe incorporar `kcal_ejercicio_dia` de `calculos_deportiva`.
- `public.antropometria` / `public.paciente`: peso, talla, sexo, fecha de nacimiento y `id_actividad_fisica`.
- `public.complicaciones_diabetes` (Fase 2 diabetes): retinopatía, neuropatía, nefropatía, EAP y HTA para el semáforo.

## Nuevas Tablas a Incorporar en Railway PostgreSQL

### A) Tabla: `public.catalogo_mets` (catálogo, sin relación a paciente)

Almacena el equivalente metabólico (MET) de actividades del Compendium para calcular el gasto de cada sesión. 1 MET = 3,5 ml O2/kg/min. Clasificación de intensidad: leve 1,6–2,9 MET; moderada 3,0–5,9 MET; vigorosa ≥ 6 MET.

| Campo | Tipo de Datos | Restricción / Key | Descripción | Valor por Defecto / Regla |
| --- | --- | --- | --- | --- |
| `id_actividad_met` | INTEGER | PRIMARY KEY | Identificador de la actividad. | Sequence |
| `nombre_actividad` | VARCHAR(80) | NOT NULL, UNIQUE | Nombre de la actividad o deporte. | Ej. Caminata 5 km/h, Ciclismo moderado, Pesas |
| `dominio` | VARCHAR(30) | NOT NULL | Dominio de la actividad. | aerobico / fuerza / flexibilidad / neuromotor / cotidiano |
| `mets` | NUMERIC(4,1) | NOT NULL | Equivalente metabólico de la actividad. | Ej. 3.5, 6.0, 8.0 |
| `intensidad` | VARCHAR(15) | NOT NULL | Categoría de intensidad según MET. | Calculado: `leve` si MET < 3; `moderada` si 3–5.9; `vigorosa` si ≥ 6 |

### B) Tabla: `public.perfil_deportivo` (1 : N con `public.paciente`)

Describe el contexto de entrenamiento del paciente. Distingue recreativo, clínico y competitivo, y fija el volumen semanal que alimenta el cálculo de GET por MET.

| Campo | Tipo de Datos | Restricción / Key | Descripción | Valor por Defecto / Regla |
| --- | --- | --- | --- | --- |
| `paciente_id_paciente` | INTEGER | FOREIGN KEY (`paciente.id_paciente`) ON DELETE CASCADE<br>PRIMARY KEY | Vínculo con el paciente. | N/A |
| `fecha` | DATE | PRIMARY KEY | Fecha de vigencia del perfil. | `DEFAULT CURRENT_DATE` |
| `tipo_deporte` | VARCHAR(50) | | Deporte o modalidad principal. | Resistencia / Fuerza / Mixto / Recreativo / Rehabilitación |
| `objetivo` | VARCHAR(40) | NOT NULL | Objetivo nutricional y de entrenamiento. | prevencion_aumento_peso / baja_peso / mantencion / rendimiento / clinico |
| `fase_entrenamiento` | VARCHAR(25) | | Periodización actual. | adaptacion / general / especifica / competencia / transicion |
| `nivel` | VARCHAR(20) | NOT NULL | Nivel de práctica. | sedentario / recreativo / acondicionamiento / competitivo |
| `horas_semana` | NUMERIC(4,1) | NOT NULL | Horas de entrenamiento semanal declaradas. | Nutricionista o paciente ingresa este valor |
| `minutos_semana_meta` | INTEGER | | Meta de minutos/semana según objetivo. | Calculado (ver reglas debajo) |
| `kcal_semana_meta` | INTEGER | | Meta de gasto semanal por ejercicio. | Calculado (ver reglas debajo) |
| `pasos_dia_meta` | INTEGER | | Meta de pasos/día. | 7000; +2000 pasos/día se asocia a beneficio adicional |
| `restriccion_dietetica` | VARCHAR(40) | | Restricción que altera timing o tipo de CHO. | ninguna / low_carb / cetogenica / restriccion_liquidos / otra |
| `notas` | TEXT | | Observaciones (horario de entreno, restricciones). | N/A |

#### Metas de volumen según `objetivo`

| Objetivo | Minutos / semana | Kcal ejercicio / semana | Fuente en clase |
| --- | --- | --- | --- |
| `prevencion_aumento_peso` | 150–250 | 1200–2000 | ACSM obesidad |
| `baja_peso` (2–3 kg) | > 150 | — | ACSM obesidad |
| `baja_peso` (5–7,5 kg) | 225–420 | — | ACSM obesidad |
| `mantencion` | 200–300 | — | ACSM obesidad |
| `clinico` dislipidemia / CV | — | ≥ 1000 | ACSM lípidos / Circulation |
| Salud general (OMS/ACSM) | 150–300 moderada **o** 75–150 vigorosa | ≈ 1000 | Physical Activity Guidelines |

Recomendación de salud pública: 3,0–5,9 MET (moderada) o ≥ 6 MET (vigorosa); ≥ 10 MET·h/semana. “Some is good, more is better”, con techo cuando el daño supera el beneficio.

### C) Tabla: `public.calculos_deportiva` (1 : N con `public.paciente`)

Configuración paramétrica para el GET deportivo, el extra calórico por entrenamiento, el timing de CHO y la proteína g/kg. El backend usa esta tabla al recalcular `public.requerimiento`.

| Campo | Tipo de Datos | Restricción / Key | Descripción | Valor por Defecto / Regla |
| --- | --- | --- | --- | --- |
| `paciente_id_paciente` | INTEGER | FOREIGN KEY (`paciente.id_paciente`) ON DELETE CASCADE<br>PRIMARY KEY | Vínculo con el paciente. | N/A |
| `fecha` | DATE | PRIMARY KEY | Fecha del cálculo. | `DEFAULT CURRENT_DATE` |
| `ger_mifflin` | INTEGER | | Gasto energético en reposo (Mifflin-St Jeor). | Hombre: `10·peso + 6.25·talla − 5·edad + 5`<br>Mujer: `10·peso + 6.25·talla − 5·edad − 161` |
| `naf_estilo_vida` | NUMERIC(3,2) | | NAF de `nivel_actividad_fisica` (sin sesiones). | Copiado de `paciente.id_actividad_fisica` |
| `kcal_naf` | INTEGER | | GET por estilo de vida, sin ejercicio estructurado. | `ROUND(ger_mifflin × (naf_estilo_vida + factor_patologico))` |
| `kcal_ejercicio_semana` | INTEGER | | Suma de kcal de sesiones de la semana vigente. | Ver consulta SQL debajo |
| `kcal_ejercicio_dia` | INTEGER | | Extra calórico diario atribuible al entrenamiento. | `ROUND(kcal_ejercicio_semana / 7)` |
| `get_deportiva` | INTEGER | | GET final para minuta deportiva. | `kcal_naf + kcal_ejercicio_dia` |
| `prot_g_kg` | NUMERIC(3,2) | | Proteína g/kg según contexto clínico/deportivo. | Calculado (ver reglas debajo) |
| `prot_g_dia` | NUMERIC(6,1) | | Proteína total diaria. | `ROUND(prot_g_kg × peso_kg, 1)` |
| `cho_g_kg` | NUMERIC(3,2) | | CHO g/kg según volumen e intensidad. | Calculado (ver reglas debajo) |
| `cho_g_dia` | NUMERIC(6,1) | | CHO total diario. | `ROUND(cho_g_kg × peso_kg, 1)` |
| `cho_pre_g` | NUMERIC(4,1) | | CHO de absorción rápida pre-ejercicio si aplica. | 15 g si glicemia < 100 mg/dL + insulina/secretagogo |
| `cho_post_g` | NUMERIC(4,1) | | CHO post-ejercicio por riesgo de hipoglicemia. | 5–30 g si usa insulina o secretagogo |
| `hidratacion_ml_dia` | INTEGER | | Meta hídrica diaria. | Nutricionista indica; bloquear alza libre si `restriccion_liquidos` o ERC |
| `peso_referencia_kg` | NUMERIC(5,2) | | Peso usado en las fórmulas (última antropometría). | `antropometria.peso_kg` de la fecha más reciente |

#### Obtención de `kcal_ejercicio_semana`

Consulta extraída del documento de clase (cálculo de requerimientos según MET):

```sql
SELECT
    p.id_paciente,
    p.primer_nombre || ' ' || p.apellido_paterno AS paciente,
    a.peso_kg,
    SUM(cm.mets * a.peso_kg * (s.duracion_min / 60.0)) AS kcal_ejercicio_semana
FROM public.paciente p
JOIN public.antropometria a
    ON a.paciente_id_paciente = p.id_paciente
   AND a.fecha = (
        SELECT MAX(a2.fecha)
        FROM public.antropometria a2
        WHERE a2.paciente_id_paciente = p.id_paciente
    )
JOIN public.sesion_ejercicio s
    ON s.paciente_id_paciente = p.id_paciente
JOIN public.catalogo_mets cm
    ON cm.id_actividad_met = s.id_actividad_met
WHERE p.id_paciente = :id_paciente
  AND s.fecha BETWEEN (CURRENT_DATE - INTERVAL '6 days') AND CURRENT_DATE
GROUP BY p.id_paciente, p.primer_nombre, p.apellido_paterno, a.peso_kg;
```

Ejemplo de resultado:

| peso_kg | mets | duracion_min | kcal_sesion | kcal_ejercicio_semana (3 sesiones) |
| ---: | ---: | ---: | ---: | ---: |
| 80.00 | 6.0 | 45 | 360.0 | 1080.0 |

#### Reglas de `prot_g_kg` y `cho_g_kg`

El PDF enfatiza sarcopenia/dinapenia (cáncer, ERC, “sarcobesity”) y el rol de CHO peri-ejercicio en DM2. Rangos operativos para el backend:

| Contexto | `prot_g_kg` | `cho_g_kg` |
| --- | ---: | ---: |
| Recreativo / acondicionamiento, sin ERC | 1.2–1.6 | 3–5 |
| Volumen alto o competitivo | 1.6–2.0 | 5–8 |
| Baja de peso (preservar masa magra) | 1.4–1.8 | 2–4 |
| ERC pre-diálisis | 0.6–0.8 | según GET; no low-carb extremo |
| ERC diálisis / ejercicio intradálisis | 1.0–1.2 | según GET |
| Cáncer / caquexia (pérdida < 35%) | 1.2–1.5 | según tolerancia e inflamación |
| DM2 + insulina/secretagogo | 1.0–1.5 | timing peri-ejercicio obligatorio |

- Escolar / adolescente / adulto se obtiene de `public.paciente.fecha_nacimiento` con la misma consulta de grupo etario de `diabetes_bd.md`.
- Si `restriccion_dietetica` = `low_carb` o `cetogenica`, no auto-subir `cho_g_kg`; advertir interacción con estatinas (mialgias) e iSGLT2 (cetoacidosis).

### D) Tabla: `public.sesion_ejercicio` (1 : N con `public.paciente`)

Registra cada sesión (hecha o planificada). Es el insumo del gasto por MET y del control de adherencia al FITT.

| Campo | Tipo de Datos | Restricción / Key | Descripción | Valor por Defecto / Regla |
| --- | --- | --- | --- | --- |
| `paciente_id_paciente` | INTEGER | FOREIGN KEY (`paciente.id_paciente`) ON DELETE CASCADE<br>PRIMARY KEY | Vínculo con el paciente. | N/A |
| `fecha_hora` | TIMESTAMP | PRIMARY KEY | Inicio de la sesión. | `DEFAULT CURRENT_TIMESTAMP` |
| `id_actividad_met` | INTEGER | FOREIGN KEY (`catalogo_mets.id_actividad_met`) | Actividad del catálogo MET. | N/A |
| `tipo` | VARCHAR(20) | NOT NULL | Dominio FITT. | aerobico / fuerza / flexibilidad / neuromotor / mixto |
| `duracion_min` | INTEGER | NOT NULL | Tiempo efectivo de la sesión. | Ej. 30–60 min aeróbico; 20–40 min intradálisis |
| `intensidad_pct` | NUMERIC(5,1) | | %FCmax, %FCR, %VO2max o %1RM. | Aeróbico cáncer 60–80% FCmax; CV 40–85% VO2/FCR; fuerza 60–85% 1RM |
| `borg` | INTEGER | | Esfuerzo percibido 6–20. | Aeróbico 11–15; fuerza 12–15; ERC: preferir Borg (β-bloqueadores alteran FC) |
| `fc_media` | INTEGER | | FC media de la sesión (lpm). | En cardiópata: mantener 10 lpm bajo umbral de isquemia |
| `mets_usado` | NUMERIC(4,1) | | MET aplicado (copia del catálogo o override). | Default = `catalogo_mets.mets` |
| `kcal_sesion` | NUMERIC(6,1) | | Gasto de la sesión. | Calculado: `mets_usado × peso_kg × (duracion_min / 60)` |
| `series` | INTEGER | | Series de fuerza. | 1–3 (obesidad/cáncer: 2 sets 8–15 reps) |
| `repeticiones` | INTEGER | | Repeticiones por serie. | 8–15 hipertrofia/clínico; 6–8 vigoroso DM2 |
| `carga_kg` | NUMERIC(6,1) | | Carga de fuerza si aplica. | N/A |
| `completada` | BOOLEAN | DEFAULT TRUE | TRUE si se realizó; FALSE si solo estaba planificada. | TRUE / FALSE |
| `lugar` | VARCHAR(20) | | Contexto. | gimnasio / domicilio / intradialisis / aire_libre / supervision |
| `notas` | TEXT | | Dolor óseo, Valsalva, hidratación, etc. | N/A |

### E) Tabla: `public.prescripcion_ejercicio` (1 : N con `public.paciente`)

Plan FITT vigente. El backend propone defaults según patología y el nutricionista los ajusta. Siempre exige calentamiento 10 min y enfriamiento, y progresión gradual.

| Campo | Tipo de Dato | Key / Restricción | Descripción Clínica / Regla | Valor / Fórmula |
| --- | --- | --- | --- | --- |
| `paciente_id_paciente` | INTEGER | FOREIGN KEY (`paciente.id_paciente`) ON DELETE CASCADE<br>PRIMARY KEY | Vínculo con el paciente. | N/A |
| `fecha` | DATE | PRIMARY KEY | Fecha de la prescripción. | |
| `patologia_guia` | VARCHAR(30) | NOT NULL | Patología que manda el FITT. | cancer / cv_hta / dislipidemia / obesidad / dm2 / erc / sano |
| `tipo_aerobico` | VARCHAR(80) | | Actividades rítmicas de grandes grupos. | Caminata, ciclismo, continuo/HIIT |
| `freq_aerobico_sem` | INTEGER | NOT NULL | Días/semana de aeróbico. | Cáncer 3; CV 3–5; DM2 3–7; obesidad ≥ 5 si baja de peso |
| `int_aerobico` | VARCHAR(40) | NOT NULL | Zona de intensidad aeróbica. | 60–80% FCmax / 40–85% VO2 o FCR / Borg 11–15 |
| `tiempo_aerobico_min` | INTEGER | NOT NULL | Minutos por sesión aeróbica. | 30–60 (cáncer/CV); DM2 150 min/sem moderado o 75 vigoroso |
| `tipo_fuerza` | VARCHAR(80) | | Medios de fuerza. | Máquinas, pesos libres, bandas, propio peso |
| `freq_fuerza_sem` | INTEGER | NOT NULL | Días/semana no consecutivos. | 2–3 |
| `int_fuerza` | VARCHAR(40) | NOT NULL | Zona de fuerza. | 60–80% 1RM (cáncer); 60–70% → 70–85% 1RM (obesidad); 15RM a 6–8RM (DM2) |
| `series_reps` | VARCHAR(30) | | Volumen de fuerza. | 2×8–15 (cáncer); 1–3×8–12 (obesidad); 8–10 ejercicios (DM2) |
| `flex_balance_sem` | INTEGER | | Días de flexibilidad/neuromotor. | 2–3; estático 10–30 s, 2–4 series; 20–30 min/día neuromotor |
| `supervision` | BOOLEAN | DEFAULT FALSE | TRUE si requiere programa supervisado. | TRUE si EAP, metástasis ósea, ERC diálisis, cardiopatía de alto riesgo |
| `semaforo` | VARCHAR(10) | NOT NULL | Estado de seguridad al prescribir. | Calculado: verde / amarillo / rojo (ver algoritmo C) |
| `indicaciones` | TEXT | | Texto clínico para la minuta/app. | Nutricionista edita el default generado |

#### Defaults FITT por `patologia_guia`

| Patología | Aeróbico | Fuerza | Precauciones que el front debe mostrar |
| --- | --- | --- | --- |
| Cáncer | 3×/sem, 60–80% FCmax, Borg 11–15, 30–60 min | 2–3×/sem, 60–80% 1RM, Borg 12–15, 2×8–15 | Supervisado; metástasis ósea; ostomía; neutropenia; protección solar (melanoma) |
| CV / HTA | 3–5×/sem, 40–85% VO2 o FCR, 30–60 min + 10 min calentamiento | Aeróbico + fuerza; PSE moderado | FC 10 lpm bajo isquemia; no contacto si antiagregante/anticoagulante + AINE |
| Dislipidemia | Volumen > intensidad; ≥ 1000 kcal/sem | Más series/reps que intensidad | Horario y comida pre-entreno; estatinas → mialgias |
| Obesidad | 150–420 min/sem según meta de peso | 2–3×/sem, 60–70% → 70–85% 1RM, 8–12 reps, descanso 2–3 min | Fraccionar; calor; equilibrio; calzado; inicio paulatino |
| DM2 | 3–7 d, 150 min mod. / 75 vigoroso | 2–3 d, 8–10 ejercicios, 15RM a 6–8RM | Glicemia pre; CHO 15 g si < 100; hidratar si > 300 |
| ERC | Ligero-moderado; intradálisis ciclismo 50% trabajo máx. 20–40 min 3×/sem | Bandas, libres o peso corporal | Check PA/FC/Hb/glicemia/SpO2; Borg (no FC si β-bloqueador) |

### F) Tabla: `public.evaluacion_capacidad_fisica` (1 : N con `public.paciente`)

Guarda tests de condición física usados para prescribir intensidad y para estimar VO2. El PDF indica que VO2 máx. es el predictor más potente de mortalidad: +1 MET (3,5 ml/kg/min) ↑ 12% expectativa de vida en hombres y 17% en mujeres, y ↓ 15% mortalidad CV.

| Campo | Tipo de Datos | Restricción / Key | Descripción | Valor por Defecto / Regla |
| --- | --- | --- | --- | --- |
| `paciente_id_paciente` | INTEGER | FOREIGN KEY (`paciente.id_paciente`) ON DELETE CASCADE<br>PRIMARY KEY | Vínculo con el paciente. | N/A |
| `fecha` | DATE | PRIMARY KEY | Fecha de la evaluación. | |
| `tipo_test` | VARCHAR(40) | PRIMARY KEY | NOT NULL | Protocolo aplicado. | balke / bruce / 6mwt / chester / naveta / prension / sit_to_stand / salto_largo / rm_epley / ipaq / pasos |
| `vo2_ml_kg_min` | NUMERIC(5,1) | | VO2 máx. o peak. | Balke ♂: `1.444 × tiempo_min + 14.99`<br>Balke ♀: `1.38 × tiempo_min + 5.22` |
| `mets_capacidad` | NUMERIC(4,1) | | Capacidad cardiorrespiratoria en MET. | `vo2_ml_kg_min / 3.5` |
| `distancia_6mwt_m` | INTEGER | | Distancia del test de marcha de 6 min. | Comparar vs Enright/Sherrill o Troosters; < 350 m en EPOC ↑ mortalidad |
| `tiempo_protocolo_min` | NUMERIC(5,2) | | Tiempo del protocolo incremental. | Usado en Balke/Bruce |
| `fc_reposo` | INTEGER | | FC de reposo (lpm). | FC reposo alta se asocia a ↑ mortalidad (Jouven 2005) |
| `fc_max_medida` | INTEGER | | FC máxima alcanzada. | Detener si no sube con la carga |
| `borg_final` | INTEGER | | Borg al término. | Escala 6–20 |
| `spo2_min` | INTEGER | | Saturación mínima (%). | Detener si clínica de desaturación; reposo < 89% contraindica 6MWT |
| `rm_ejercicio` | VARCHAR(40) | | Ejercicio de 1RM (ej. press banca, sentadilla). | N/A |
| `rm_kg` | NUMERIC(6,1) | | 1RM medida o estimada. | Epley: `(peso × 0.0333 × reps_fallo) + peso` |
| `peso_levantado_kg` | NUMERIC(6,1) | | Carga usada en el test de RM. | Ej. 80 kg × 6 reps → RM 95.9 kg |
| `reps_fallo` | INTEGER | | Repeticiones hasta el fallo (estimación). | N/A |
| `prension_kg` | NUMERIC(5,1) | | Fuerza de prensión palmar. | Predictor de mortalidad y esperanza de vida |
| `sit_to_stand_30s` | INTEGER | | Repeticiones en 30 s. | Fitness en ERC / adulto mayor |
| `salto_largo_cm` | INTEGER | | Mejor de 2 intentos, talón a línea. | Fuerza explosiva tren inferior |
| `pasos_dia` | INTEGER | | Promedio de pasos (podómetro). | Meta 7000; marcha < 3,2 km/h = riesgo de muerte prematura |
| `ipaq_categoria` | VARCHAR(15) | | Nivel de AF por cuestionario. | bajo / moderado / alto |
| `valida` | BOOLEAN | DEFAULT TRUE | FALSE si se anuló el test. | Anular salto si doble impulso, pisar línea o deslizamiento |

#### Criterios para detener una prueba incremental (no guardar como válida)

Caída de PAS > 10 mmHg al subir carga; PAS > 250 o PAD > 115 mmHg; angina; disnea; confusión, mareo, cianosis o palidez; FC que no aumenta; fatiga verbal o física.

### G) Tabla: `public.control_pre_ejercicio` (1 : N con `public.paciente`)

Check de seguridad del día. Si el semáforo queda en rojo, el front bloquea la sesión y muestra la causa.

| Campo | Tipo de Datos | Restricción / Key | Descripción | Valor por Defecto / Regla |
| --- | --- | --- | --- | --- |
| `paciente_id_paciente` | INTEGER | FOREIGN KEY (`paciente.id_paciente`) ON DELETE CASCADE<br>PRIMARY KEY | Vínculo con el paciente. | N/A |
| `fecha_hora` | TIMESTAMP | PRIMARY KEY | Momento del check. | `DEFAULT CURRENT_TIMESTAMP` |
| `pas` | INTEGER | | Presión arterial sistólica (mmHg). | ERC: permitir si 100–180; 6MWT relativo si > 180 |
| `pad` | INTEGER | | Presión arterial diastólica (mmHg). | ERC: 50–100; 6MWT relativo si > 100 |
| `fc_reposo` | INTEGER | | FC de reposo (lpm). | ERC: < 100; 6MWT relativo si > 120 |
| `glicemia_mg_dl` | INTEGER | | Glicemia capilar pre-ejercicio. | Ver protocolo DM debajo |
| `spo2` | INTEGER | | Saturación de O2 (%). | ERC: > 90; 6MWT relativo si reposo < 89 |
| `hb_g_dl` | NUMERIC(3,1) | | Hemoglobina. | Cáncer: evitar alta intensidad si < 8; ERC: registrar si < 9 |
| `plaquetas` | INTEGER | | Recuento plaquetario. | Cáncer: evitar contacto/impacto si < 50.000 |
| `neutrofilos` | INTEGER | | Segmentados. | < 500: evitar natación, gym concurrido y alta intensidad |
| `temperatura_c` | NUMERIC(3,1) | | Temperatura. | Bloquear si > 38 °C |
| `sintomas_agudos` | BOOLEAN | DEFAULT FALSE | Cefalea, mareos, náuseas, fiebre, tos, angina. | TRUE bloquea (ERC: también hospitalización < 7 días) |
| `cho_rescate_g` | NUMERIC(4,1) | | CHO administrados si glicemia baja. | 15 g si < 100 mg/dL + insulina/secretagogo |
| `semaforo` | VARCHAR(10) | NOT NULL | Resultado del check. | Calculado: verde / amarillo / rojo |
| `motivo_bloqueo` | VARCHAR(120) | | Causa si semáforo ≠ verde. | Texto generado por el algoritmo |

#### Protocolo glicemia pre-ejercicio (ACSM/ADA 2016, clase DM2)

| Glicemia | Acción |
| --- | --- |
| < 100 mg/dL | 15 g CHO si usa insulina o secretagogo. Riesgo de hipoglicemia: 5–30 g CHO post. |
| 100–300 mg/dL | Inicio de ejercicio. |
| > 300 mg/dL | Hidratación; precaución con ejercicio vigoroso. |

El efecto de sensibilidad a la insulina se mantiene 2–72 h post-sesión: no “compensar” bajando CHO del día siguiente sin revisar glicemias.

### H) Tabla: `public.contraindicaciones_ejercicio` (NUEVA - Relación 1 : 1 con `public.paciente`)

Flags crónicos que el backend consulta para armar el semáforo de la minuta. Complementa `complicaciones_diabetes` (micro/macrovasculares) con el resto de patologías de la clase.

| Campo | Tipo de Datos | Key / Restricción | Descripción Clínica / Regla | Valor / Fórmula |
| --- | --- | --- | --- | --- |
| `id_contraindicaciones` | INTEGER | PRIMARY KEY | Identificador del registro. | Sequence |
| `paciente_id_paciente` | INTEGER | FOREIGN KEY, UNIQUE | Vínculo 1:1 con la ficha. | ON DELETE CASCADE |
| `metastasis_osea` | BOOLEAN | DEFAULT FALSE | Metástasis ósea. | Amarillo: dolor óseo, adaptar por sitio, prevenir caídas; no contacto/alto impacto |
| `ostomía` | BOOLEAN | DEFAULT FALSE | Ostomía. | Vaciar antes; no Valsalva; evitar ↑ presión intraabdominal; ileostomía → deshidratación |
| `neutropenia` | BOOLEAN | DEFAULT FALSE | Neutropenia de riesgo. | Evitar natación, lugares concurridos y alta intensidad |
| `caquexia_grave` | BOOLEAN | DEFAULT FALSE | Pérdida de peso > 35%. | Bloquea intensidad moderada (masa muscular insuficiente) |
| `neuropatia_periferica` | BOOLEAN | DEFAULT FALSE | Neuropatía / ataxia. | Balance; bicicleta > cinta; máquinas > libres; guantes; no cinta si mareo |
| `angina_inestable` | BOOLEAN | DEFAULT FALSE | Angina inestable. | Rojo absoluto (también estenosis aórtica severa sintomática) |
| `ic_descompensada` | BOOLEAN | DEFAULT FALSE | Insuficiencia cardiaca descompensada. | Rojo absoluto |
| `arritmia_descompensada` | BOOLEAN | DEFAULT FALSE | Arritmia descompensada. | Rojo absoluto |
| `estenosis_aortica_severa` | BOOLEAN | DEFAULT FALSE | Estenosis aórtica severa sintomática. | Rojo absoluto |
| `anticoagulacion` | BOOLEAN | DEFAULT FALSE | Antiagregante o anticoagulante. | Evitar deportes de contacto; alerta si usa AINE |
| `betabloqueador` | BOOLEAN | DEFAULT FALSE | β-bloqueador. | Prescribir por Borg/PSE, no por FC; ↓ cronotropismo y glucólisis |
| `diuretico` | BOOLEAN | DEFAULT FALSE | Diurético. | Vigilar hiponatremia, hipokalemia, hipovolemia post-ejercicio |
| `estatina_mialgia` | BOOLEAN | DEFAULT FALSE | Mialgias por estatina. | Ajustar volumen de fuerza y dolor muscular |
| `restriccion_liquidos` | BOOLEAN | DEFAULT FALSE | ERC u otra restricción hídrica. | No sugerir hidratación libre |
| `dolor_oseo_actual` | BOOLEAN | DEFAULT FALSE | Dolor óseo activo. | Evitar contacto y alto impacto (fractura) |
| `test_esfuerzo_indicado` | BOOLEAN | DEFAULT FALSE | Requiere test de esfuerzo previo. | TRUE si DM2 > 40 años, o > 30 años + DM2 > 10 años / HTA / tabaco / DLP / retinopatía / microalbuminuria, o cualquier edad con ECV, EAP, neuropatía autonómica o nefropatía |

Contraindicación absoluta adicional (no flag permanente): infección aguda, fiebre > 38 °C, IAM o angina inestable en el primer mes (6MWT).

## Consultas SQL Optimizadas y Algoritmos de Backend

### A) Algoritmo en Backend (PL/pgSQL / Node.js) para GET deportivo

El backend ejecutará la siguiente lógica al guardar antropometría, perfil o sesiones de la semana:

1. **GER:** Mifflin-St Jeor con peso y talla de la antropometría de la fecha y edad a esa fecha.
2. **GET estilo de vida:** `GER × (valor_naf + valor_factor)` (+ extra de embarazo si aplica). Es el valor actual de `fn_calcular_kcal`.
3. **Gasto por ejercicio:** sumar `kcal_sesion` de `sesion_ejercicio` con `completada = TRUE` en los últimos 7 días. Si aún no hay sesiones, usar `kcal_semana_meta` del `perfil_deportivo` vigente / 7.
4. **GET deportiva:** `GET_estilo_vida + kcal_ejercicio_dia`.
5. **Macros:** `prot_g_dia = prot_g_kg × peso`; `cho_g_dia = cho_g_kg × peso`; lípidos = resto energético (`(GET − prot×4 − CHO×4) / 9`), salvo `low_carb`/`cetogenica` indicada por el nutri.
6. **Persistir** en `calculos_deportiva` y actualizar `public.requerimiento` de la misma fecha.

```text
kcal_sesion = MET × peso_kg × (duracion_min / 60)
kcal_ejercicio_dia = SUM(kcal_sesion, últimos 7 días) / 7
GET_deportiva = GER_mifflin × (NAF + factor_patologico) + kcal_ejercicio_dia
```

Si el paciente es sedentario (`nivel` = sedentario) y no hay sesiones, **no inventar** extra MET: usar solo NAF. La clase insiste en que “algo es mejor que nada” (pasos, AF no relacionada al ejercicio).

### B) Estimación de 1RM (Epley) y zonas de fuerza

La medición directa de RM es exigente, imprecisa si falta motivación y cambia en pocas semanas. Preferir estimación:

```text
RM = (peso_levantado × 0.0333 × reps_fallo) + peso_levantado
```

Zonas (Naclerio 2011) para traducir `int_fuerza` a carga:

- Explosiva: 30–60% 1RM
- Potencia: 60–80% 1RM
- Máxima: > 80% 1RM
- Resistencia: 30–60% (baja) o 60–80% (alta)

Progresión de resistencia en obesidad: +2–10% de carga al sumar 1–2 repeticiones.

### C) Semáforo de seguridad para prescripción y sesión

El backend combina `contraindicaciones_ejercicio`, `complicaciones_diabetes` (si existe) y el último `control_pre_ejercicio`.

**Rojo (bloquear sesión / no generar minuta de ejercicio):**

- Angina inestable, estenosis aórtica severa sintomática, arritmia descompensada, IC descompensada, infección aguda, fiebre > 38 °C.
- Síntomas agudos inesperados o hospitalización < 7 días (ERC).
- Caquexia grave (pérdida de peso > 35%).
- 6MWT/prueba: angina inestable o IAM en el primer mes; imposibilidad aguda para caminar.
- Cardiópata: PAS ≥ 250 o PAD ≥ 115 durante la prueba; caída de PAS > 10 mmHg al aumentar carga.

**Amarillo (permitir con adaptación automática del FITT):**

| Flag | Adaptación |
| --- | --- |
| Metástasis ósea / dolor óseo | Quitar impacto y contacto; prevenir caídas |
| Ostomía | Prohibir Valsalva y ejercicios de ↑ presión intraabdominal |
| Neutropenia (< 500) o Hb < 8 | Quitar alta intensidad, natación y gym concurrido |
| Plaquetas < 50.000 | Quitar contacto y alto impacto |
| Neuropatía periférica / ataxia | Bicicleta o máquinas; entrenar balance; no cinta |
| Neuropatía autonómica | Submáximo por FCR; isquemia silente e hipotensión ortostática |
| Retinopatía diabética | No Valsalva, no cargas altas, no contacto |
| Nefropatía | Solo leve-moderado; vigilar alza de PA |
| EAP / enfermedad vascular | Programa supervisado; impacto moderado; revisar calzado/úlceras |
| HTA | Semáforo rojo del check si PAS ≥ 180 o PAD ≥ 110–100 según protocolo |
| β-bloqueador | Intensidad por Borg, no por FC |
| Restricción de líquidos | No empujar hidratación libre |
| Glicemia < 100 + insulina/secretagogo | Exigir 15 g CHO antes de iniciar |
| Glicemia > 300 | No vigoroso; hidratar |
| Estatina + mialgia | Bajar volumen de fuerza |

**Verde:** ningún flag rojo/amarillo activo y check pre-ejercicio dentro de rangos.

En ERC el check de admisión de sesión es: PA 100–180 / 50–100 mmHg, FC reposo < 100, sin enfermedad aguda, Hb y glicemia en rango, SpO2 > 90%.

### D) Texto recordatorio para ficha clínica (sección nutrición deportiva)

Mostrar en UI, no persistir como diagnóstico:

- Actividad física ≠ ejercicio: AF es cualquier movimiento; ejercicio es planeado, estructurado y repetitivo para mejorar condición física.
- Conducta sedentaria: vigilia con gasto apenas sobre basal (TV, estar sentado). Inactividad: no cumplir el mínimo internacional de AF.
- El ejercicio es parte de prevención primaria, secundaria y terciaria (cáncer, CV, obesidad, DM2, ERC).
- Beneficios no se limitan al gasto energético: ↓ grasa visceral, ↓ inflamación (PCR, TNF-α, IL-6), ↑ sensibilidad a insulina 2–72 h, ↑ fitness cardiorrespiratorio.
- Dieta + ejercicio fue ~20% más efectiva para bajar de peso que solo dieta.
- Paciente DM2 > 40 años, o > 30 con FRCV o complicaciones: sugerir test de esfuerzo antes de vigoroso.
- Medicamentos que cambian la respuesta al ejercicio: β-bloqueadores, diuréticos, bloqueadores de calcio, insulina/secretagogos, estatinas, anticoagulantes.
