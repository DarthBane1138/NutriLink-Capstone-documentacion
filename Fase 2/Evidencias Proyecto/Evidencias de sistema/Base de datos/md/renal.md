# Resumen de Estructuras Agregadas y Modificadas en Railway PostgreSQL

El requerimiento calórico de adultos (`fn_calcular_kcal`, Mifflin-St Jeor) no basta para enfermedad renal: hay que ajustar proteína, sodio, potasio, fósforo y líquidos según estadio KDIGO y modalidad de tratamiento (prediálisis, hemodiálisis, diálisis peritoneal o trasplante). El peso útil para prescripción suele ser el **peso ideal (PI)** o **peso seco**, no el peso edematoso.

Fuente principal: clases de Dietoterapia II, Universidad de Chile (`renal.pdf`, Nta. Karen Basfi-Fer O.). Referencias explícitas en las diapositivas: **K/DOQI 2019**, **KDIGO 2012-2013**, **Guías GES MINSAL ERC 2017**. Material de apoyo citado en clase: listados de alimentos en [nefro.cl – biblioteca](https://www.nefro.cl/v2/biblioteca_a.php) y guías PD/HD (enlaces en diapositivas). Donde las tablas de requerimientos vienen solo como imagen en el PDF, el calculador usa **K/DOQI 2019** como regla operativa y el texto lo indica.

| Tabla PostgreSQL | Relación con Paciente | Estado en Fase 2 | Propósito Principal |
| --- | --- | --- | --- |
| `public.perfil_renal` | 1 : N | NUEVA | Estadio KDIGO, modalidad de tratamiento, peso seco y metas clínicas de la consulta. |
| `public.laboratorio_renal` | 1 : N | NUEVA | Creatinina, eGFR, electrolitos, albúmina, PTH, Hb y proteinuria para guiar la dieta. |
| `public.evaluacion_nutricional_renal` | 1 : N | NUEVA | Antropometría renal, SGA/VGS, MIS y clasificación del estado nutricional. |
| `public.calculos_renal` | 1 : N | NUEVA | Prescripción dietética: kcal, proteína, Na, K, P, líquidos y CHO neto en PD. |
| `public.control_peso_dialisis` | 1 : N | NUEVA | Peso pre/post HD, ganancia interdiálisis (IDWG) y adherencia hídrica. |
| `public.bano_peritoneal` | 1 : N | NUEVA | Volúmenes y concentración de dextrosa en PD para calcular glucosa absorbida. |
| `public.alimento.fosforo_mg` | columna | MODIFICAR | Fósforo total, mg por 100 g. Opcional. La clasificación alto Na/K/P se calcula, no se guarda. |

**Tablas existentes a consumir (no se recrean):**

- `public.paciente`: sexo, fecha de nacimiento, comorbilidades.
- `public.antropometria`: peso, talla, cintura, perímetro braquial y pliegues (PMB/AMB/AGB cuando aplique).
- `public.requerimiento`: el GET y macros finales de la minuta deben salir de `calculos_renal` cuando la especialidad renal esté activa, no solo de Mifflin.
- `public.dieta_diaria` / registro dietético: en HD usar recordatorio **48–72 h** (día de diálisis, día sin diálisis y fin de semana), en lugar del registro habitual de 24 hrs.
- `public.calculos_diabetes`, `public.esquema_insulinoterapia`, `public.registro_glicemia`: si hay DM; ver reglas HD + diabetes más abajo.
- `public.prescripcion_ejercicio` (deportiva): ERC en diálisis exige supervisión y checks de PA/Hb/glicemia; no contradecir restricción de líquidos.

---

## Marco clínico para la consulta

### Definición y estadios (GES MINSAL 2017 / KDIGO)

- **ERC:** daño renal objetivado en **≥ 2 ocasiones separadas por 3 meses** (diferencia injuria renal aguda de ERC).
- **eGFR &lt; 60 mL/min/1,73 m²:** confirmar con un nuevo examen en **≤ 2 semanas** para descartar injuria aguda.
- **Estadios 1–4:** manejo farmacológico y nutricional; **control de PA** es uno de los objetivos centrales.
- **Estadio 5:** reemplazo renal (hemodiálisis, peritoneodiálisis o trasplante).

| Estadio | eGFR (mL/min/1,73 m²) | Enfoque nutricional (resumen) |
| --- | --- | --- |
| 1 | ≥ 90 | Prevención; metas metabólicas; proteinuria y PA |
| 2 | 60–89 | Igual; vigilar progresión |
| 3a | 45–59 | Valorar restricción de P; inicio de restricción proteica según proteinuria y PTH |
| 3b | 30–44 | Dieta renoprotectora; fósforo si PTH/P elevados |
| 4 | 15–29 | Restricción proteica bajo supervisión; energía adecuada |
| 5 | &lt; 15 | Prediálisis estricto o modalidad de diálisis |

### Signos, síntomas y complicaciones relevantes para la dieta

A medida que avanza la enfermedad aparecen:

1. **Menor excreción de agua y electrolitos** → edema, HTA, restricción de Na/K/líquidos.
2. **Menor excreción de tóxicos nitrogenados** → uremia, anorexia, náuseas; ajuste de proteína.
3. **Menor síntesis de hormonas renales** → anemia, osteodistrofia (Ca, P, PTH, vitamina D).

Otras complicaciones citadas en la clase: **acidosis metabólica**, **osteodistrofia renal**, **HTA**, **anemia**, **desnutrición**, **dislipidemia** y alteración del metabolismo de **CHO** y **lípidos**.

### Metas del tratamiento (diapositiva «Metas del tratamiento»)

| Parámetro | Meta |
| --- | --- |
| PA (sin proteinuria) | &lt; 130 / 80 mmHg |
| PA (proteinuria &gt; 1 g/día) | &lt; 125 / 75 mmHg |
| Microalbuminuria | &lt; 30 mg |
| Proteinuria | &lt; 200 mg |
| HbA1c | &lt; 7 % |
| LDL colesterol | &lt; 100 mg/dL |

### Objetivos nutricionales generales (ERC)

1. Promover adecuado **estado nutricional**.
2. **Minimizar desechos nitrogenados** (tóxinas urémicas).
3. **Retardar progresión** del daño renal.
4. Prevenir **hiperparatiroidismo secundario**.
5. Contrarrestar **acidosis metabólica** y alteraciones metabólicas.
6. Disminuir progresión de **enfermedad cardiovascular** (edema y PA).

---

## Evaluación del estado nutricional

En la clase se distingue el cuadro según modalidad: **prediálisis**, **hemodiálisis** y **peritoneodiálisis**, con fenómenos de **obesidad**, **desnutrición** y **obesidad con desnutrición proteica** («sarcopenia» / pérdida de masa magra con exceso de grasa).

### Herramientas

| Tipo | Prediálisis | Hemodiálisis | Peritoneodiálisis |
| --- | --- | --- | --- |
| Objetivas | Peso, talla, IMC, circunferencia de carpo (contextura), CB, pliegue tricipital, área grasa/muscular braquial | Igual + peso seco, IDWG; pliegues si **no hay edema**; MF-BIA ≥ 30 min post-HD | Igual + peso, albúmina; considerar pérdida proteica en dializado |
| Subjetivas | **SGA / VGS** (A bien nutrido, B leve/moderado, C grave) | Recordatorio 48–72 h, Encuesta de Tendencia de Consumo, registro escrito; **Encuesta Global Subjetiva modificada para diálisis**; **MIS** (Malnutrition-Inflammation Score) | Anamnesis + SGA; vigilar hipoalbuminemia |

Referencia SGA: Detsky et al., JPEN 1987.

### Recomendaciones KDOQI citadas en la clase (monitoreo)

| Población | Peso / IMC / composición corporal |
| --- | --- |
| HD y PD estables | Al menos **mensual** |
| Estadios 4–5 no dializados y postrasplante | Al menos cada **3 meses** |
| Estadios 1–3 no dializados | Al menos cada **6 meses** |

- **Peso:** usar criterio clínico (peso real, serie histórica, ajuste por edema, ascitis, riñones poliquísticos). No hay una única norma de referencia.
- **IMC y mortalidad:** en **prediálisis**, bajo peso ↑ mortalidad; sobrepeso/obesidad menos claro. En **HD**, sobrepeso/obesidad se asocia a ↓ mortalidad («paradoja»); bajo peso y obesidad mórbida ↑ mortalidad. En **trasplante**, bajo peso y sobrepeso/obesidad ↑ mortalidad.
- **MF-BIA:** sugerida en adultos en **HD** (preferir multifrecuencia); medir **≥ 30 min** después de la sesión. En no dializados o PD: evidencia insuficiente para recomendar BIA (2D).
- **DEXA:** razonable cuando esté disponible (estándar de oro, afectado por volumen).
- **Pliegues cutáneos:** útiles **sin edema** (ERC 1–5D).
- **Circunferencia de cintura:** en ERC 5D puede evaluar obesidad abdominal; **baja confiabilidad** para cambios en el tiempo.

### Campos clínicos que el front debe capturar en `evaluacion_nutricional_renal`

| Campo | Uso |
| --- | --- |
| `peso_registrado_kg` | Peso en balanza |
| `peso_seco_kg` | Meta post-HD o peso sin edema clínico |
| `peso_ideal_kg` | Hamwi o fórmula institucional; base g/kg |
| `ajuste_edema` | `real` / `seco` / `ideal` / `estimado_sin_edema` |
| `mis_puntaje` | MIS si se aplica en HD |
| `clasif_global` | bien_nutrido / malnutricion_leve / malnutricion_grave / obesidad / obesidad_desnutricion_proteica |
| `perimetro_carpo_cm` | Contextura (prediálisis) |
| `albumina_g_dl` | Copia del último laboratorio; hipoalbuminemia en PD/HD |
| `notas_edema` | Texto libre |

---

## Dietoterapia: prediálisis (estadios 1–4, no dializado)

### Proteínas (KDOQI 2019 en diapositiva)

Decidir **cuándo** restringir según estadio ERC y **proteinuria**. Beneficio modesto pero significativo sobre progresión. **Energía suficiente** siempre; al menos **60 % de proteína de alto valor biológico (AVB)**.

| Esquema | g proteína / kg PI / día | Notas |
| --- | ---: | --- |
| Dieta **baja en proteínas** | **0,55 – 0,60** | Prediálisis cuando está indicada la restricción |
| Dieta **muy baja en proteínas** | **0,28 – 0,43** | Con **análogos de cetoácidos** para completar hasta ~0,55–0,60 g/kg PI/día |

Si **no** hay indicación de restricción estricta (estadios iniciales, sin proteinuria importante), muchos equipos mantienen **0,8 g/kg/día** hasta estadio 3–4; el calculador debe permitir override del nutricionista con justificación.

### Fósforo (K/DOQI en diapositiva)

Restringir ingesta a **800–1000 mg/día** cuando:

| Situación | Umbral sérico de fósforo |
| --- | --- |
| Estadios **3 y 4** | &gt; **4,6 mg/dL** |
| Estadio **5** (prediálisis) | &gt; **5,5 mg/dL** |

- Reevaluar **mensualmente** tras iniciar restricción.
- En estadios tempranos, **PTH** puede ser mejor marcador que P sérico para iniciar restricción de fósforo en dieta.

**Estimación de fósforo dietético (método de la clase):**

```text
fósforo_mg_día ≈ proteína_prescripta_g × (12 a 16)
```

Usar el rango **12–16 mg de P por gramo de proteína** prescripta; elegir el valor bajo si se usan quelantes o dieta muy controlada.

**Absorción de fósforo:**

| Tipo | Absorción intestinal aproximada |
| --- | --- |
| Fósforo **inorgánico** (aditivos) | 90–100 % |
| Fósforo **orgánico** (alimentos naturales) | 40–60 % |

**Fuentes frecuentes de fósforo inorgánico** (etiquetar en catálogo): bebidas cola, comidas congeladas/precocinadas, cereales de desayuno, quesos procesados, productos instantáneos, salchichas, galletas y bollería.

**Técnicas culinarias:** desleír, remojar y desechar agua de cocción para reducir **Na, K y P** (diapositiva dedicada; detalle en listados nefro.cl).

---

## Dietoterapia: hemodiálisis (HD)

### Objetivos nutricionales (diapositiva HD)

1. Proteína suficiente para compensar pérdidas, equilibrio nitrogenado y evitar acumulación de toxinas.
2. Energía adecuada para evitar catabolismo de masa magra.
3. Limitar **Na** (PA, sed, edema).
4. Controlar **K** (hipercalemia, arritmias).
5. Controlar **líquidos** (hiponatremia dilucional, peso interdiálisis).
6. Limitar **fósforo** (hiperfosfatemia, osteodistrofia).

### Requerimientos operativos (KDOQI 2019; tablas resumen en imagen en PDF)

| Nutriente | Prescripción habitual | Regla en calculador |
| --- | --- | --- |
| Energía | **25–35 kcal/kg PI/día** (metabólicamente estable) | `kcal_kg × peso_ideal` dentro del rango; ↑ si catabolismo, ↓ si obesidad mórbida sedentaria |
| Proteína | **1,0 – 1,2 g/kg PI/día** | Default **1,1**; mínimo 1,0 en HD estándar |
| Sodio | **2–3 g Na/día** (~5–7,5 g sal) | Individualizar según PA, edema e IDWG |
| Potasio | **3–4 g K/día** | Individualizar según K sérico y diálisis |
| Fósforo | **800–1000 mg/día** si P elevado | Usar fórmula P ≈ proteína × 12–16 mg |
| Líquidos | **1000–1500 mL + diuresis residual** | Si anúrico: típico 1000–1500 mL/día según IDWG |

**Tipo de proteína:** KDOQI 2019 — no hay evidencia suficiente para preferir vegetal vs animal en efecto sobre estado nutricional, Ca, P o lípidos (1B / opinión postrasplante).

### HD y diabetes mellitus (diapositiva)

| Contexto | Recomendación |
| --- | --- |
| **Día de diálisis** | Revisar tipo y dosis de insulina para prevenir **hipoglicemia** en sesión. Con dializado **sin glucosa** se **remueven ~26 g** de glucosa; con dializado **180 mg/dL** se **absorben ~30 g**. Programar **colación intradialítica ~25 g CHO** (preferir complejos). Insulina **no** se elimina por diálisis: ajuste **paciente a paciente**. |
| **Día sin diálisis** | Insulina según esquema; **4 comidas + 2 colaciones** con horario y porciones regulares. |

Integrar con módulo diabetes (`esquema_insulinoterapia`, `registro_glicemia`) y mostrar alerta de hipoglicemia si glicemia &lt; 70 mg/dL en día HD.

### Control de peso en HD (`control_peso_dialisis`)

| Campo | Descripción |
| --- | --- |
| `fecha` | Fecha de la sesión |
| `peso_pre_kg` | Pre-HD |
| `peso_post_kg` | Post-HD |
| `idwg_kg` | Ganancia interdiálisis = pre − peso seco |
| `ultrafiltracion_ml` | Opcional, desde registro de enfermería |
| `adherencia_liquidos` | normal / exceso / bajo (criterio clínico) |

---

## Dietoterapia: peritoneodiálisis (PD)

Modalidades citadas: **DPCA** (4 intercambios/día) y **DPCC** (ciclos nocturnos).

### Consideraciones específicas

| Tema | Contenido de la clase |
| --- | --- |
| Energía | Gasto energético **menor** que en HD |
| Proteínas | Pérdida proteica inducida por dializado **5–15 g/día**; aporte adecuado para prevenir desnutrición y pérdida de reservas musculares; **hipoalbuminemia** frecuente |
| CHO | Absorción de **dextrosa del dializado**; descontar del aporte dietético |
| Absorción de glucosa | **60–80 %** de la glucosa del dializado; en **nefropatía diabética** usar **15–20 %** para ser más conservador |
| Potasio | Depuración de K **mejor que en HD**; rara hiperK; posible **hipoK** (diuréticos, vómitos, diarrea, baja ingesta proteica) |
| Ca y P | Eliminación sustancial de P en PD, pero **insuficiente** para evitar **quelantes** |
| Agua | **No** se restringe en PD salvo HTA/edema |
| Sodio | Restringir en **hipertenso**; dieta hiposódica mejora evolución; monitorear peso y PA; vigilar sal en cada control |

### Requerimientos operativos PD (KDOQI 2019 + ejemplo de clase)

| Nutriente | Prescripción habitual |
| --- | --- |
| Proteína | **1,2 – 1,3 g/kg PI/día** (clase usa **1,2 g/kg** en ejemplo) + considerar pérdida 5–15 g/día en dializado |
| Energía | **25–35 kcal/kg PI/día** (ajustar por glucosa absorbida) |
| Sodio | Individualizar; restricción si HTA/edema |
| Potasio | Individualizar; hipoK más frecuente que hiperK |
| Fósforo | 800–1000 mg/día si hiperfosfatemia; quelantes frecuentes |

### Cálculo de glucosa absorbida en PD (ejemplo de la clase)

Por cada baño, estimar gramos de glucosa en el dializado (según volumen y concentración % de dextrosa del fabricante). Sumar **todos los baños del día**.

```text
glucosa_absorbida_g = glucosa_total_banos_g × factor_absorcion
factor_absorcion = 0,60 a 0,80  (0,15 a 0,20 si DM + nefropatía)
```

**Ejemplo numérico del PDF:**

| Baño | Cálculo en diapositiva | g glucosa en baño |
| --- | --- | ---: |
| 2000 mL al 1,5 % | 13,6 g × 2 | 27,2 |
| 1500 mL al 2,5 % | 19,6 g × 1,5 | 29,4 |
| 1000 mL al 4,25 % | 37 g × 1 | 37,0 |
| **Total baños** | | **93,6 g** |
| Absorción al 60 % | | **57,8 g** |

**Distribución de macros (mismo ejemplo):** GET **1800 kcal**, peso **60 kg** (= PI).

```text
Proteína: 1,2 g/kg × 60 = 72 g → 288 kcal (16 % VCT)
Lípidos: 30 % VCT → 60 g (1 g/kg)
CHO total: 54 % VCT → 243 g
CHO en dieta = 243 − 57,8 (glucosa absorbida) = 185 g/día
```

El front debe mostrar **CHO dietético neto** y advertir que la adecuación de CHO es difícil si no se descuenta la dextrosa. Preferir **índice glicémico bajo** en DM ([tabla IG](http://www.glycemicindex.ca/glycemicindexfoods.pdf)).

---

## Nuevas tablas a incorporar en Railway PostgreSQL

### A) Tabla: `public.perfil_renal` (1 : N con `public.paciente`)

| Campo | Tipo de Datos | Restricción / Key | Descripción | Valor por Defecto / Regla |
| --- | --- | --- | --- | --- |
| `paciente_id_paciente` | INTEGER | FOREIGN KEY, PRIMARY KEY | Vínculo con el paciente. | N/A |
| `fecha` | DATE | PRIMARY KEY | Fecha de vigencia del perfil. | `DEFAULT CURRENT_DATE` |
| `estadio_kdigo` | SMALLINT | NOT NULL | Estadio 1–5. | Desde laboratorio o ingreso manual |
| `modalidad_tratamiento` | VARCHAR(20) | NOT NULL | `predialisis` / `hemodialisis` / `peritoneodialisis` / `trasplante` |
| `fecha_inicio_dialisis` | DATE | | Inicio de HD o PD. | NULL si prediálisis |
| `sesiones_hd_semana` | SMALLINT | | 3 o más típico. | NULL fuera de HD |
| `peso_seco_kg` | NUMERIC(5,2) | | Peso meta post-HD. | NULL si prediálisis |
| `diuresis_residual_ml_dia` | INTEGER | | Orina residual. | Suma a líquidos permitidos |
| `etiologia` | VARCHAR(40) | | DM, HTA, GN, PKD, etc. | Opcional |
| `acceso_vascular` | VARCHAR(30) | | FAV, catéter, PD catéter. | Opcional |
| `comorbilidad_dm` | BOOLEAN | DEFAULT FALSE | DM concomitante. | Activa reglas HD-DM |
| `notas` | TEXT | | Observaciones clínicas. | |

### B) Tabla: `public.laboratorio_renal` (1 : N con `public.paciente`)

| Campo | Tipo | Descripción | Regla / alerta UI |
| --- | --- | --- | --- |
| `paciente_id_paciente` | INTEGER PK (FK) | | |
| `fecha` | DATE PK | | |
| `creatinina_mg_dl` | NUMERIC(4,2) | | |
| `egfr_ml_min` | NUMERIC(5,1) | | Confirmar &lt; 60 en 2 semanas si nuevo |
| `urea_mg_dl` | NUMERIC(5,1) | BUN | |
| `albumina_g_dl` | NUMERIC(3,1) | | &lt; 3,5: riesgo nutricional |
| `sodio_meq_l` | NUMERIC(4,1) | | |
| `potasio_meq_l` | NUMERIC(4,1) | | K &gt; 5,5: restricción estricta |
| `fosforo_mg_dl` | NUMERIC(3,1) | | &gt; 4,6 (3–4) o &gt; 5,5 (5): dieta P |
| `calcio_mg_dl` | NUMERIC(3,1) | | |
| `pth_pg_ml` | INTEGER | | Marcador temprano para restricción P |
| `bicarbonato_meq_l` | NUMERIC(4,1) | | Acidosis si bajo |
| `hemoglobina_g_dl` | NUMERIC(3,1) | | Anemia urémica |
| `proteinuria_mg_dia` | INTEGER | | &gt; 1 g/día: meta PA 125/75 |
| `microalbuminuria_mg` | INTEGER | | Meta &lt; 30 mg |
| `hba1c_pct` | NUMERIC(3,1) | | Meta &lt; 7 % |
| `ldl_mg_dl` | INTEGER | | Meta &lt; 100 mg/dL |

### C) Tabla: `public.evaluacion_nutricional_renal` (1 : N con `public.paciente`)

| Campo | Tipo | Descripción |
| --- | --- | --- |
| `paciente_id_paciente` | INTEGER PK (FK) | |
| `fecha` | DATE PK | |
| `modalidad` | VARCHAR(20) | Copia de perfil vigente |
| `peso_usado_kg` | NUMERIC(5,2) | Tras regla de edema |
| `tipo_peso_usado` | VARCHAR(20) | real / seco / ideal |
| `imc` | NUMERIC(4,1) | Calculado |
| `perimetro_carpo_cm` | NUMERIC(4,1) | Prediálisis |
| `circunferencia_braquial_mm` | INTEGER | Copia o medición |
| `pliegue_tricipital_mm` | NUMERIC(4,1) | Solo sin edema |
| `mis_puntaje` | SMALLINT | HD |
| `clasif_nutricional` | VARCHAR(40) | Ver enum en evaluación |
| `metodo_composicion` | VARCHAR(20) | antropometria / bia / dexa / no_realizado |
| `observaciones` | TEXT | |

### D) Tabla: `public.calculos_renal` (1 : N con `public.paciente`)

Prescripción dietética de la consulta. El backend escribe aquí y sincroniza `public.requerimiento`.

| Campo | Tipo | Descripción | Fórmula / default |
| --- | --- | --- | --- |
| `paciente_id_paciente` | INTEGER PK (FK) | | |
| `fecha` | DATE PK | | |
| `peso_referencia_kg` | NUMERIC(5,2) | PI o peso seco | |
| `kcal_dia` | INTEGER | GET | `ROUND(kcal_kg × peso_ref)` |
| `kcal_kg` | NUMERIC(4,1) | | 25–35 según modalidad |
| `prot_g_dia` | NUMERIC(5,1) | | g/kg × peso_ref |
| `prot_g_kg` | NUMERIC(3,2) | | Ver tabla por modalidad |
| `pct_avb` | SMALLINT | | ≥ 60 % AVB (clase) |
| `sodio_mg_dia` | INTEGER | | 2000–3000 mg Na típico HD |
| `potasio_mg_dia` | INTEGER | | 3000–4000 mg K típico HD |
| `fosforo_mg_dia` | INTEGER | | 800–1000 o prot×12–16 |
| `liquidos_ml_dia` | INTEGER | | 1000–1500 + diuresis |
| `cho_g_dia` | NUMERIC(5,1) | CHO **dietético** | En PD: total − glucosa absorbida |
| `cho_absorbido_pd_g` | NUMERIC(5,1) | | Suma baños × factor |
| `lip_g_dia` | NUMERIC(5,1) | | Resto calórico o % VCT |
| `esquema_proteina` | VARCHAR(30) | | normal / baja / muy_baja_cetoacidos |
| `alertas` | TEXT | | Concatenar alertas clínicas |

#### Defaults de `prot_g_kg` por modalidad

| Modalidad | `prot_g_kg` default | Rango |
| --- | ---: | --- |
| Prediálisis (restricción) | 0,60 | 0,55–0,60 |
| Prediálisis (muy baja + cetoácidos) | 0,35 | 0,28–0,43 (+ suplemento) |
| Prediálisis sin restricción | 0,80 | 0,8 (hasta indicación) |
| Hemodiálisis | 1,10 | 1,0–1,2 |
| Peritoneodiálisis | 1,20 | 1,2–1,3 |
| Trasplante | 1,00 | Individualizar |

### E) Tabla: `public.control_peso_dialisis` (1 : N con `public.paciente`)

| Campo | Tipo | Descripción |
| --- | --- | --- |
| `paciente_id_paciente` | INTEGER PK (FK) | |
| `fecha` | DATE PK | |
| `peso_pre_hd_kg` | NUMERIC(5,2) | |
| `peso_post_hd_kg` | NUMERIC(5,2) | |
| `peso_seco_kg` | NUMERIC(5,2) | |
| `idwg_kg` | NUMERIC(4,2) | pre − seco |
| `observaciones` | TEXT | |

### F) Tabla: `public.bano_peritoneal` (1 : N con `public.paciente`)

| Campo | Tipo | Descripción |
| --- | --- | --- |
| `paciente_id_paciente` | INTEGER PK (FK) | |
| `fecha` | DATE PK (parte) | |
| `orden` | SMALLINT PK | 1–4+ intercambios |
| `volumen_ml` | INTEGER | Ej. 2000 |
| `dextrosa_pct` | NUMERIC(4,2) | 1,5 / 2,5 / 4,25 |
| `glucosa_bano_g` | NUMERIC(5,1) | Del fabricante o tabla |
| `tipo_bano` | VARCHAR(20) | dpca / dpcc |

Función sugerida:

```sql
-- glucosa absorbida del día PD
SELECT ROUND(SUM(b.glucosa_bano_g) * :factor_absorcion, 1) AS glucosa_absorbida_g
FROM public.bano_peritoneal b
WHERE b.paciente_id_paciente = :id AND b.fecha = :fecha;
```

### G) Clasificación de alimentos (`fn_clasificar_alimento_renal`)

No hay catálogo aparte. `sodio_mg`, `potasio_mg` y `fosforo_mg` de `public.alimento` están **por 100 g**. El fósforo inorgánico no se evalúa. La porción en gramos es `masa`.

| Mineral | Alto en | Regla |
| --- | --- | --- |
| Sodio | sólido | `sodio_mg` ≥ 400 (Ley 20.606, por 100 g) |
| Sodio | líquido | `sodio_mg` ≥ 100 si la medida es ml/cc/litro o el grupo es bebida |
| Potasio | porción | `(potasio_mg × masa / 100) > 200` (NKF) |
| Fósforo | porción | `(fosforo_mg × masa / 100) ≥ 200` (American Kidney Fund) |

Si el mineral o la masa faltan, el flag queda NULL.

---

## Consultas SQL y algoritmos de backend

### A) Flujo de la consulta nutricional (orden sugerido en UI)

1. Confirmar **estadio** y **modalidad** (`perfil_renal`).
2. Registrar **laboratorio** reciente y metas (PA, proteinuria, HbA1c, LDL).
3. **Antropometría** + decisión de peso (real vs seco vs ideal).
4. **Evaluación subjetiva** (SGA/MIS) y anamnesis (48–72 h en HD).
5. Calcular **requerimientos** (`calculos_renal`); en PD registrar **baños** y descontar glucosa.
6. Generar **minuta** con restricciones Na/K/P/líquidos; si DM, cruzar con insulinoterapia y colación HD.
7. Plan de **seguimiento** (mensual HD/PD; 3–6 meses prediálisis según estadio).

### B) Algoritmo de prescripción de fósforo

```text
SI fosforo_serico > umbral_estadio O PTH elevada con indicación clínica:
    fosforo_mg_dia = MIN(1000, MAX(800, proteina_prescripta_g × factor_mg_p_por_g_prot))
    factor_mg_p_por_g_prot ∈ [12, 16]  -- nutricionista elige dentro del rango
SINO:
    fosforo_mg_dia = proteína × 14  -- mantenimiento orientativo
```

### C) Algoritmo PD: CHO neto

```text
glucosa_banos = SUM(glucosa_bano_g) del día
factor = 0.60–0.80  (0.15–0.20 si perfil_renal.comorbilidad_dm)
glucosa_absorbida = glucosa_banos × factor
cho_dieta = cho_total_prescripto − glucosa_absorbida
IF cho_dieta < 0: alerta «revisar baños o GET»
```

### D) Peso ideal (Hamwi — uso habitual en nefrología)

```text
Hombre: PI_kg = 48 + 2.3 × (talla_pulg − 60)   [talla_cm / 2.54]
Mujer:  PI_kg = 45.5 + 2.3 × (talla_pulg − 60)
```

Si `peso_seco_kg` está definido en HD, usarlo como `peso_referencia_kg` en lugar de PI.

---

## Integración con otros módulos

| Módulo | Uso en ERC |
| --- | --- |
| Diabetes | Metas HbA1c &lt; 7 %; HD-DM: colación 25 g CHO; no eliminar insulina en diálisis |
| Deportiva | ERC: solo ejercicio leve-moderado supervisado; respetar líquidos y K |
| Minuta | Mostrar restricciones iónicas y, si aplica, esquema de insulinoterapia y prescripción de ejercicio debajo del plan alimentario |
| Registro de 24 hrs | Priorizar en HD (días con y sin diálisis) |

---

## Texto recordatorio para ficha clínica (UI)

Mostrar como ayuda contextual, no como diagnóstico automático:

- La **paradoja nutricional** en HD: obesidad puede asociarse a mejor supervivencia; bajo peso y obesidad mórbida empeoran pronóstico. No interpretar IMC alto como «bien nutrido» sin masa muscular y albúmina.
- **Edema** invalida pliegues y puede falsear peso; preferir **peso seco** en dializados.
- **Fósforo oculto** en ultraprocesados: leer etiqueta de aditivos fosfatados.
- **PD:** la dextrosa del dializado es **CHO**; omitirla lleva a sobreestimar restricción o a hipoglucemia en DM.
- Listados de alimentos: [nefro.cl biblioteca](https://www.nefro.cl/v2/biblioteca_a.php).

---

## Referencias citadas en `renal.pdf`

- K/DOQI Nutrition Guidelines, actualización **2019**.
- KDIGO Clinical Practice Guideline (2012-2013).
- MINSAL. **Guías de Práctica Clínicas GES Prevención Secundaria ERC**, 2017.
- Detsky AS et al. Subjective Global Assessment. JPEN 1987.
- Semin Dial 2007;20(4):295-301 (absorción de fósforo).
- Pascual V et al. ERC y dislipidemia. Clin Investig Arterioscler 2016.
- Bureo JC et al. Endocrinol Nutr 2015 (metabolismo en ERC).
