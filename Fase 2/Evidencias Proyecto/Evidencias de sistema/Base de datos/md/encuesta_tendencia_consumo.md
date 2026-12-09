# Prompt / Especificación para LLM: Encuesta de Tendencia de Consumo en App de Nutrición Django

## 📌 Contexto y Objetivo
Este documento sirve como instrucción de ingeniería de prompts e implementación para un modelo de lenguaje (LLM) o equipo de desarrollo. El objetivo es construir e integrar la sección **"Encuesta de Tendencia de Consumo"** dentro de una aplicación web de nutrición desarrollada en **Django**.

La encuesta está basada en el **Cuestionario de Frecuencia de Consumo de Alimentos y Suplementos (FFQ - Food Frequency Questionnaire)** y ha sido adaptada para contemplar la **variabilidad de preferencias alimentarias (Omnívoros, Vegetarianos y Veganos)**.

---

## 🛠️ Instrucciones General para el LLM Desarrollador
Al leer este documento, el LLM debe ser capaz de:
1. Adaptar dinámicamente las preguntas presentadas al usuario según su preferencia alimentaria (Omnívoro, Vegetariano, Vegano) para evitar sesgos o preguntas irrelevantes.
2. Calcular un **Índice de Calidad de Alimentación (ICA / Diet Quality Index)** de 0 a 100 puntos con retroalimentación personalizada.

---

## 📋 MÓDULO 1: CUESTIONARIO ADAPTADO (FFQ)

### 1.1 Pregunta Filtro Inicial (Preferencia Alimentaria)
*Obligatoria antes de iniciar el cuestionario.*
- **¿Cuál es tu tipo de alimentación principal actual?**
  1. `omnivoro`: Consumo alimentos de origen animal y vegetal (carne, pescado, lácteos, huevos, plantas).
  2. `vegetariano`: Consumo vegetales, lácteos y/o huevos, pero NO carnes ni pescados.
  3. `vegano`: Consumo exclusivamente alimentos de origen vegetal (sin carnes, pescados, lácteos, huevos ni miel).

- **Otras dietas/patrones específicos (marcar los que apliquen):**
  - [ ] Mediterránea
  - [ ] Baja en carbohidratos / Paleo / Keto
  - [ ] Sin Gluten (Celiaquía / Sensibilidad)
  - [ ] Sin Lactosa / Intolerancia a la lactosa
  - [ ] Baja en Sodio
  - [ ] Ayuno Intermitente

---

### 1.2 Módulo de Suplementación y Vitaminas
*Preguntas generales aplicables a todos los usuarios, con énfasis en micronutrientes clave según preferencia.*

1. **¿Tomas multivitamínicos de forma regular?** (No / Sí, 1-2 días/semana / Sí, 3-5 días/semana / Sí, diario)
2. **Indica si tomas de forma regular alguno de los siguientes suplementos individuales:**
   - **Vitamina B12** (Cianocobalamina / Metilcobalamina) *(Crítico para veganos y vegetarianos)*
   - **Vitamina D / Calcio**
   - **Hierro**
   - **Omega-3** (Aceite de pescado o aceite de algas / lino)
   - **Magnesio / Zinc**
   - **Probióticos**
   - **Proteína en polvo** (Suero de leche / Soja / Guisante / Arroz)

---

### 1.3 Frecuencia de Consumo por Grupos de Alimentos
**Escala estándar de frecuencia de consumo (últimos 12 meses):**
- `0`: Nunca o menos de 1 vez al mes
- `1`: 1 a 3 veces al mes
- `2`: 1 vez por semana
- `3`: 2 a 4 veces por semana
- `4`: 5 a 6 veces por semana
- `5`: 1 vez al día
- `6`: 2 a 3 veces al día
- `7`: 4 a 5 veces al día
- `8`: 6 o más veces al día

---

#### 🟢 GRUPO 1: Frutas, Verduras y Hortalizas *(Para Todos)*
| Ítem | Porción de Referencia | Visibilidad |
| :--- | :--- | :--- |
| Frutas frescas (Manzana, plátano, naranja, fresas, etc.) | 1 pieza o 1 taza | Todos |
| Frutos secos y desecados (Nueces, almendras, pasas) | 1/4 taza (30g) | Todos |
| Verduras de hoja verde (Espinaca, acelga, kale, lechuga) | 1 taza fresca / 1/2 taza cocida | Todos |
| Verduras crucíferas (Brócoli, coliflor, repollo) | 1/2 taza | Todos |
| Otras verduras y hortalizas (Zanahoria, tomate, calabacín, pimiento) | 1/2 taza o 1 pieza media | Todos |

---

#### 🟡 GRUPO 2: Legumbres y Fuentes de Proteína Vegetal *(Para Todos - Enfocado en Vegetariano/Vegano)*
| Ítem | Porción de Referencia | Visibilidad |
| :--- | :--- | :--- |
| Legumbres tradicionales (Garbanzos, lentejas, alubias, judías) | 1/2 taza cocida | Todos |
| Tofu, Tempeh, Miso, Soja texturizada | 100g / 1/2 taza | Todos |
| Hamburguesas o análogos vegetales (Beyond Meat, Heura, etc.) | 1 hamburguesa o porción | Todos |
| Hummus o cremas de legumbres | 1/4 taza | Todos |

---

#### 🔵 GRUPO 3: Lácteos y Sustitutos Plant-Based
| Ítem | Porción de Referencia | Lógica de Visibilidad |
| :--- | :--- | :--- |
| Leche de vaca (entera, semi, desnatada) | 1 vaso (200ml) | `omnivoro`, `vegetariano` |
| Yogur tradicional o Queso | 1 unidad / 1/2 taza | `omnivoro`, `vegetariano` |
| Bebidas vegetales fortificadas (Almendra, Soja, Avena, Arroz, etc.) | 1 vaso (200ml) | Todos |
| Yogures o quesos vegetales fortificados | 1 unidad / 30g | Todos |

---

#### 🔴 GRUPO 4: Carnes y huevos
| Ítem | Porción de Referencia | Lógica de Visibilidad |
| :--- | :--- | :--- |
| Huevos (convencionales o enriquecidos en Omega-3) | 1 huevo | `omnivoro`, `vegetariano` |
| Pescado azul / graso (Salmón, atún, sardinas, caballa) | 1 filete (100-150g) | Solo `omnivoro` |
| Pescado blanco y mariscos (Merluza, bacalao, gambas) | 1 filete (100-150g) | Solo `omnivoro` |
| Aves (Pollo, pavo sin piel) | 1 pechuga/muslo (100-150g) | Solo `omnivoro` |
| Carnes rojas (Ternera, cerdo, cordero) | 1 corte (100-150g) | Solo `omnivoro` |
| Carnes procesadas y embutidos (Salchichas, bacon, jamón, salami) | 1 porción | Solo `omnivoro` |
| Carnes vegetales y procesados (Salchichas, bacon, jamón, salami, carne de soya, tofu, tempeh) | 1 porción | Todos |

---

#### 🟠 GRUPO 5: Cereales, Granos y Tubérculos *(Para Todos)*
| Ítem | Porción de Referencia | Visibilidad |
| :--- | :--- | :--- |
| Granos enteros (Arroz integral, avena, quinoa, cebada) | 1 taza cocida | Todos |
| Granos refinados (Arroz blanco, pasta blanca, pan blanco) | 1 taza cocida / 1 rebanada | Todos |
| Tubérculos (Patatas, camote/batata) | 1 pieza o 1 taza | Todos |

---

#### 🔴 GRUPO 6: Ultraprocesados, Bebidas Azucaradas y Grasas
| Ítem | Porción de Referencia | Visibilidad |
| :--- | :--- | :--- |
| Bebidas azucaradas o refrescos con cafeína/azúcar | 1 lata/vaso (250ml) | Todos |
| Aceite de Oliva Virgen Extra (AOVE) o Frutos secos crudos | 1 cucharada (15ml) | Todos |
| Mantequilla, margarina o grasas saturadas trans | 1 cucharada | Todos |
| Bollería, galletas, snacks fritos y dulces ultraprocesados | 1 porción | Todos |

---

## 📊 MÓDULO 2: ALGORITMO DE EVALUACIÓN (ÍNDICE DE CALIDAD DE ALIMENTACIÓN - ICA)

### 2.1 Puntuación Base (0 a 100 puntos)
El sistema evalúa el patrón global dividiendo los alimentos en **Alimentos Protectores (Suma Puntos)** y **Alimentos de Riesgo / Ultraprocesados (Resta Puntos o Puntos Inversos)**.

$$\text{Puntuación ICA} = \text{Subscore Protector} + \text{Subscore Balance Proteico} + \text{Subscore Grasas y Calidad} - \text{Penalización Ultraprocesados} + \text{Bonus Micronutrientes/Suplementación}$$

El resultado final se normaliza en una escala estricta de **0 a 100**.

---

### 2.2 Desglose de Subscores por Categoría

#### A. Alimentos Protectores (Máximo 40 puntos)
- **Frutas y Verduras:**
  - $\ge 5$ raciones/día $\rightarrow$ 15 pts.
  - 3-4 raciones/día $\rightarrow$ 10 pts.
  - 1-2 raciones/día $\rightarrow$ 5 pts.
  - $< 1$ ración/día $\rightarrow$ 0 pts.
- **Legumbres y Frutos Secos:**
  - $\ge 3$ veces/semana $\rightarrow$ 15 pts.
  - 1-2 veces/semana $\rightarrow$ 8 pts.
  - $< 1$ vez/semana $\rightarrow$ 2 pts.
- **Cereales Integrales:**
  - Consumo diario predominantemente integral $\rightarrow$ 10 pts.
  - Consumo ocasional $\rightarrow$ 5 pts.
  - Solo refinados $\rightarrow$ 0 pts.

---

#### B. Adecuación Proteica según Dieta (Máximo 25 puntos)
El algoritmo adapta el cálculo de la calidad proteica al perfil del usuario:

- **Para Veganos (`vegano`):**
  - Consumo frecuente de Legumbres + Tofu/Tempeh/Soja + Frutos Secos $\ge 2-3$ veces/día $\rightarrow$ 25 pts.
  - Consumo moderado (1-2 veces/día) $\rightarrow$ 18 pts.
  - **Requisito Crítico de B12:** Si no consume suplemento de B12 ni alimentos altamente fortificados $\rightarrow$ **Penalización automática de -15 pts** en el ICA total y alerta médica.

- **Para Vegetarianos (`vegetariano`):**
  - Combinación balanceada de Legumbres, Huevos, Lácteos no procesados y Frutos Secos $\rightarrow$ 25 pts.
  - **Requisito Crítico de B12:** Si no consume suplemento de B12 ni alimentos altamente fortificados $\rightarrow$ **Penalización automática de -15 pts** en el ICA total y alerta médica.

- **Para Omnívoros (`omnivoro`):**
  - Priorización de Pescado Azul, Aves y Legumbres sobre Carnes Rojas y Procesadas $\rightarrow$ 25 pts.
  - Ratio Carnes Rojas y Procesadas/Pescado o Legumbres $> 2$ $\rightarrow$ 10 pts.

---

#### C. Grasas Saludables vs. Saturadas Trans (Máximo 20 puntos)
- Uso preferente de **Aceite de Oliva Virgen Extra (AOVE)** $\rightarrow$ 10 pts.
- Consumo regular de Omega-3 (Pescado azul, nueces, chía, lino o suplemento de algas) $\rightarrow$ 10 pts.
- Uso frecuente de margarinas, mantequillas o fritos comerciales $\rightarrow$ 0 pts.

---

#### D. Penalización por Ultraprocesados y Azúcares (Resta hasta 35 puntos)
- Refrescos azucarados $\ge 1$ vez/día $\rightarrow$ -10 pts.
- Bollería, galletas y dulces $\ge 4$ veces/semana $\rightarrow$ -10 pts.
- Fritos y comida rápida $\ge 2$ veces/semana $\rightarrow$ -10 pts.
- Carnes procesadas (para omnívoros) $\ge 3$ veces/semana $\rightarrow$ -5 pts.

---

### 2.3 Categorización del Resultado Final
| Rango de Puntuación | Clasificación | Interpretación y Diagnóstico |
| :--- | :--- | :--- |
| **85 - 100 pts** | **Excelente** | Patrón alimentario altamente denso en nutrientes, equilibrado y cardioprotector. |
| **70 - 84 pts** | **Buena / Adecuada** | Alimentación saludable con ligeros márgenes de mejora en fibra, azúcares o micronutrientes. |
| **50 - 69 pts** | **Necesita Mejoras** | Consumo elevado de procesados o ingesta insuficiente de frutas, verduras o fuentes proteicas de calidad. |
| **< 50 pts** | **Deficiente / Riesgo** | Patrón desequilibrado. Alto riesgo de deficiencias nutricionales y enfermedades metabólicas. |

---

## 💻 MÓDULO 3: GUÍA DE IMPLEMENTACIÓN EN DJANGO (tomar como sugerencias, no implementar exactamente como están)

### 3.1 Arquitectura de Modelos (`models.py`)

```python
from django.db import models
from django.conf import settings

class DietaryPreference(models.TextChoices):
    OMNIVORE = 'omnivoro', 'Omnívoro'
    VEGETARIAN = 'vegetariano', 'Vegetariano'
    VEGAN = 'vegano', 'Vegano'

class FoodFrequency(models.IntegerChoices):
    NEVER = 0, 'Nunca o <1 vez/mes'
    MONTHLY_1_3 = 1, '1-3 veces/mes'
    WEEKLY_1 = 2, '1 vez/semana'
    WEEKLY_2_4 = 3, '2-4 veces/semana'
    WEEKLY_5_6 = 4, '5-6 veces/semana'
    DAILY_1 = 5, '1 vez/día'
    DAILY_2_3 = 6, '2-3 veces/día'
    DAILY_4_5 = 7, '4-5 veces/día'
    DAILY_6_PLUS = 8, '6+ veces/día'

class SurveySession(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='ffq_surveys')
    created_at = models.DateTimeField(auto_now_add=True)
    dietary_preference = models.CharField(max_length=20, choices=DietaryPreference.choices)
    takes_b12_supplement = models.BooleanField(default=False)
    takes_multivitamin = models.BooleanField(default=False)
    score_total = models.FloatField(null=True, blank=True)
    score_category = models.CharField(max_length=50, null=True, blank=True)

class FoodItem(models.Model):
    code = models.CharField(max_length=50, unique=True) # ej: 'legumbres', 'pescado_azul'
    name = models.CharField(max_length=150)
    category = models.CharField(max_length=50) # 'frutas', 'proteinas', etc.
    visible_for_omnivore = models.BooleanField(default=True)
    visible_for_vegetarian = models.BooleanField(default=True)
    visible_for_vegan = models.BooleanField(default=True)

class SurveyResponse(models.Model):
    session = models.ForeignKey(SurveySession, on_delete=models.CASCADE, related_name='responses')
    food_item = models.ForeignKey(FoodItem, on_delete=models.CASCADE)
    frequency = models.IntegerField(choices=FoodFrequency.choices)
```

---

### 3.2 Servicio de Cálculo del Score (`services/scoring.py`)

```python
class DietScoreCalculator:
    def __init__(self, survey_session):
        self.session = survey_session
        self.responses = {resp.food_item.code: resp.frequency for resp in survey_session.responses.select_related('food_item')}

    def calculate_total_score(self):
        score = 0.0
        alerts = []

        # 1. Frutas y Verduras
        fv_freq = self.responses.get('frutas', 0) + self.responses.get('verduras_hoja', 0) + self.responses.get('verduras_cruciferas', 0)
        if fv_freq >= 10: # Representa consumo diario frecuente
            score += 15
        elif fv_freq >= 5:
            score += 10
        else:
            score += 5

        # 2. Legumbres y Frutos Secos
        leg_freq = self.responses.get('legumbres', 0) + self.responses.get('frutos_secos', 0)
        if leg_freq >= 3:
            score += 15
        else:
            score += 5

        # 3. Lógica específica por preferencia alimentaria
        pref = self.session.dietary_preference
        if pref == 'vegano':
            # Verificación de B12
            if not self.session.takes_b12_supplement:
                score -= 15
                alerts.append("ALERTA CRÍTICA: En dietas veganas, la suplementación con Vitamina B12 es obligatoria.")
            else:
                score += 10

            tofu_leg_freq = self.responses.get('tofu_tempeh', 0) + self.responses.get('legumbres', 0)
            if tofu_leg_freq >= 4:
                score += 15

        elif pref == 'vegetariano':
            if not self.session.takes_b12_supplement and self.responses.get('huevos', 0) < 3 and self.responses.get('lacteos', 0) < 3:
                score -= 10
                alerts.append("ADVERTENCIA: Revisa tu ingesta o suplementación de Vitamina B12.")

        elif pref == 'omnivoro':
            pescado_freq = self.responses.get('pescado_azul', 0)
            carne_proc_freq = self.responses.get('carnes_procesadas', 0)
            if pescado_freq >= 2:
                score += 10
            if carne_proc_freq >= 3:
                score -= 10

        # 4. Ultraprocesados y refrescos (Penalización)
        refrescos = self.responses.get('bebidas_azucaradas', 0)
        bolleria = self.responses.get('ultraprocesados_dulces', 0)
        if refrescos >= 3 or bolleria >= 3:
            score -= 15

        # Normalización final entre 0 y 100
        final_score = max(0.0, min(100.0, score + 40)) # Base inicial ajustada
        
        # Categorización
        if final_score >= 85:
            cat = 'Excelente'
        elif final_score >= 70:
            cat = 'Buena'
        elif final_score >= 50:
            cat = 'Necesita Mejoras'
        else:
            cat = 'Deficiente'

        self.session.score_total = final_score
        self.session.score_category = cat
        self.session.save()

        return {
            'score': final_score,
            'category': cat,
            'alerts': alerts
        }
```

---

### 3.3 Indicaciones de Frontend y Flujo de Usuario (UX)
1. **Paso 1: Selector de Dieta**: El usuario selecciona su preferencia alimentaria (`Omnívoro`, `Vegetariano`, `Vegano`).
2. **Paso 2: Filtrado Dinámico**: El formulario oculta las preguntas no relevantes (ej. oculta carnes y pescados para veganos/vegetarianos; oculta lácteos animales para veganos).
3. **Paso 3: Pregunta de Suplementación B12**: Visible para todos.
4. **Paso 4: Pantalla de Resultados**: Muestra el puntaje del **Índice de Calidad de Alimentación (0-100)** con un gráfico visual (semáforo verde/amarillo/rojo) y recomendaciones nutricionales personalizadas.

Añadir que esta encuesta está basada en el Harvard FFQ, desarrollado por Walter Willett y su equipo en la Universidad de Harvard
