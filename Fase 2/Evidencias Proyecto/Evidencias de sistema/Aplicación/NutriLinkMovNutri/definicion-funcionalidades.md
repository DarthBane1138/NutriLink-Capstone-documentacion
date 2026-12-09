# NutriLink · Funcionalidades, directrices para confección de app móvil nutricionista

30-10-2026 · Patricio. Archivo de referencia para decidir qué lleva la app y dar seguimiento a esa decisión. **Lo que va y lo que no quedó acordado, y el plan está aprobado** (sección 8). **El MVP está terminado. La siguiente entrega es lo pendiente de la lista de Pablo,** decidido el 07-11-2026 (sección 9).
El inventario sale del código de la web (`NutriLink`, rama `main`, hasta el commit «Implementación resumen paciente», del 25-10-2026). Las sugerencias de Pablo salen de `definicion-funcionalidades Pablo.md`, que no se modifica. Son una referencia, no una regla.

## 1. Propósito y criterios

- **Propósito:** que el nutricionista use la app cuando no tiene el computador a su alcance, preferentemente fuera de la oficina.
- **Cómo funciona:** el nutricionista inicia sesión con su rol y la app usa la API desplegada en Railway. La app es un punto de entrada y de consumo de datos.
- **Referencia:** la app se basa en NutriLinkMov, sin copiarla: toma su tecnología, la estructura del proyecto y el diseño visual. Las funcionalidades y la lógica salen de la web, adaptadas al teléfono. La app tendrá algo que la distinga.
- **Criterios para elegir:**
  1. ¿Se necesita cuando no hay computador?
  2. ¿Se puede hacer bien en la pantalla de un teléfono?
  3. ¿Depende de otra sección que no va? (Ver sección 6.)
  4. ¿La API ya lo ofrece? (Ver sección 7.)
- **«Tal como está en la web»:** los mismos datos y las mismas reglas, con la pantalla adaptada al teléfono.

## 2. MVP, Lista de Pablo, iteración 2 y backlog

**MVP (la primera entrega):**
- Iniciar y cerrar sesión (A1 y A3), y ver el perfil del nutricionista, sin editarlo (A5).
- Citas de hoy, como parte de la Agenda, con acceso a la ficha y a los exámenes (B7, D3 y D8). La forma de mostrarlas se propone cuando se vayan a construir.
- Lista de pacientes con buscador, para abrir la ficha de cualquier paciente, tenga o no cita (C1 y C2). El buscador no existe en la web, y en un teléfono hace falta.
- Cabecera y datos personales de la ficha (E1 y E2).
- Historial clínico, tal como está en la web (F1 a F13).
- Medidas y diagnósticos de antropometría (G1, G2 y G9).
- Exámenes: ver, subir, y sacar una foto o escanear, de forma similar a NutriLinkMov y en el contexto del nutricionista. La vinculación con la cita va como en la web (M1 a M6 y T1).

Límite conocido del MVP: la app necesita señal. Sin conexión, lo que no se guardó se puede perder.

**Lista de Pablo (la segunda entrega, decidida el 07-11-2026):** lo que la lista de Pablo pide y el MVP no tiene. Se construye en este orden, por las dependencias de la sección 6:
1. **Antropometría completa (G3 a G8 y G10):** perfil perinatal, actividad física, requerimientos y gráficos de evolución.
2. **Registro de 24 horas (I).**
3. **Encuestas (J y K):** Tendencia de Consumo y Global Subjetiva.
4. **Indicaciones (L):** van tal como están en la web, por etapas: primero consultar la minuta actual y las anteriores, después armarla.
5. **Especialidades (N, O y P):** repartidas en Historial clínico, Antropometría e Indicaciones. Se revisan con Patricio al llegar, porque Pablo está haciendo cambios.
6. **Agenda completa (C6 y D2 a D7):** citas agendadas con sus acciones, avisos de solicitudes y cancelaciones, y agendar. Configurar la disponibilidad (D1) queda en el backlog: Pablo no la pide. Mientras no esté, las solicitudes y cancelaciones de los pacientes solo se ven en la web.

**Iteración 2:**
- Notificaciones, recordatorios y desbloqueo con huella (T2, T3 y T5). No están en la lista de Pablo.

**Backlog (sin iteración asignada):**
- **Cuenta y pacientes (A5 editar, A6 a A9, C3 a C5 y E5):** editar el perfil; foto, especialidades, contraseña y centros de la cuenta; registrar, editar y eliminar pacientes; y la ayuda de cada sección.
- **Configurar la disponibilidad de la agenda (D1):** Pablo no la pide. Mientras no esté, se configura en la web.
- **Lector y resúmenes de exámenes (M7 a M11) y resumen del paciente (E4).**
- **Dashboard (B1 a B6):** hay que repensarlo, porque no puede vivir en el teléfono como en la web.
- **Chat y videollamada (R):** se planifican por si se incorporan. Mientras no estén, los mensajes de los pacientes solo se ven en la web.
- **Modo sin conexión (T4):** guardar lo escrito en el teléfono y enviarlo al recuperar la señal. Para una iteración tardía.

**No va:** recordar sesión (choca con la vigencia de 2 horas), registrar y eliminar la cuenta, credenciales del paciente, base de alimentos, crear un alimento desde el Registro de 24 horas y suscripción (A2, A4, A10, E3, Q, I5 y S).

## 3. Decisiones

Tomadas por Patricio el 30-10-2026.

**Punto 1. Qué entra en el MVP.** La lista de Pablo completa es demasiado para una primera entrega. Queda la división de la sección 2.

**Punto 2. Indicaciones (minuta).** En la web, la pestaña Indicaciones es la página de la minuta. La lista de Pablo la incluye «tal como está», y su último párrafo dice que la minuta se vuelve lenta en el teléfono. Va tal como está en la web, por etapas: primero consultar, después armar. Cómo resolver el PDF y el correo se ve al llegar (sección 7).

**Punto 3. Especialidades.** Fuera del MVP. Patricio cree que Pablo se refiere a la subdivisión lógica de la web. Pablo está haciendo cambios, así que se revisa cómo va cuando llegue el momento.

**Punto 4. Llegar a un paciente sin cita.** Un paciente puede existir sin cita, como en la web. Lista de pacientes para abrir la ficha, con buscador, sin alta ni eliminación en el MVP. Se sigue la lógica de la página.

**Punto 5. Agenda.** Va con sus funcionalidades, y la referencia es la web. En el MVP, las citas de hoy. En el backlog, las citas agendadas con sus acciones y avisos. Configurar la disponibilidad, al final.

**Punto 6. Foto de un examen.** Entra en el MVP. Es una función de la web (subir un examen), hecha con la cámara del teléfono. Se basa en cómo está en NutriLinkMov, en el contexto del nutricionista.

**Punto 7. Chat y videollamada.** Backlog. Se planifican por si se incorporan.

**Punto 8. Resumen del paciente.** Todavía no. Backlog.

**Punto 9. Atender sin señal.** No está desarrollado. Se considera para una iteración tardía.

**Citas de hoy.** Siguen en el MVP como parte de la Agenda, y el Dashboard va al backlog. La forma de mostrarlas se propone cuando se vayan a construir.

**Perfil del nutricionista.** En el MVP, una pantalla solo de lectura con el botón de cerrar sesión. Editarlo queda en el backlog.

**Funciones propias del teléfono.** Las notificaciones, los recordatorios y la huella pasan a la iteración 2. La cámara y el escáner siguen en el MVP, porque son parte de Exámenes en NutriLinkMov.

**Otros choques con la lista de Pablo:**
- **Dashboard:** Pablo lo deja fuera, con razón: no puede vivir en el teléfono como en la web. Queda en el backlog.
- **Registro de 24 horas «tal como está»:** incluye crear un alimento (fila I5), y la base de alimentos no va. Decidido el 07-11-2026: no va, porque edita el catálogo que Pablo excluye. El alimento nuevo se crea desde la web.
- **Antropometría «tal como está»:** incluye los requerimientos (filas G5 a G8), y su razón deja fuera los «cálculos largos». Quedaron en el backlog, y el 07-11-2026 pasaron a la Lista de Pablo.

**Punto 10. Lo pendiente de la lista de Pablo.** Decidido el 07-11-2026: entra todo, como segunda entrega, en el orden de la sección 2. Solo entra lo que Pablo pide: crear un alimento (I5) no va, y configurar la disponibilidad (D1) queda en el backlog. Las funciones propias del teléfono (notificaciones, recordatorios y huella) siguen aparte, en la iteración 2.

## 4. Inventario de la web

**Cómo leer las tablas:**
- **Estado:** sale del código y de los commits. No se probó cada función en el navegador.
  - *Hecha:* está implementada.
  - *Con pendientes:* funciona, y su plan todavía tiene ajustes abiertos.
  - *En construcción:* funciona una parte, y su plan todavía tiene pasos por hacer.
  - *Parcial:* el código muestra que una parte no llega a funcionar.
- **Pablo:** *Sí* y *No* son lo que él sugiere. *¿Sí?* significa que no lo detalla y que lo deduje de su texto. *—* significa que no lo menciona.
- **Decisión:** *MVP*, *Lista de Pablo* (la segunda entrega), *Iteración 2*, *Backlog* o *No va*.

### A. Cuenta y sesión

| Id | Funcionalidad | Qué hace | Estado | Pablo | Decisión |
|---|---|---|---|---|---|
| A1 | Iniciar sesión | Correo y contraseña; entra con el rol de nutricionista | Hecha | — | MVP |
| A2 | Recordar sesión | Casilla del inicio de sesión para mantenerla entre visitas | Hecha | — | No va |
| A3 | Cerrar sesión | Pide confirmación y limpia la sesión | Hecha | — | MVP |
| A4 | Registrar nutricionista | Crea una cuenta nueva con RUT, nombre, correo y contraseña | Hecha | — | No va |
| A5 | Ver y editar perfil | Nombres, fecha de nacimiento y teléfono; correo y RUT no se editan | Hecha | No | MVP (solo ver) |
| A6 | Foto de perfil | Sube o cambia la foto | Hecha | No | Backlog |
| A7 | Especialidades del nutricionista | Elige y guarda sus especialidades | Hecha | No | Backlog |
| A8 | Cambiar contraseña | Actual, nueva y confirmación | Hecha | No | Backlog |
| A9 | Centros de atención | Ver, agregar, editar y eliminar | Hecha | No | Backlog |
| A10 | Eliminar cuenta | Doble confirmación y contraseña | Hecha | No | No va |

### B. Dashboard

| Id | Funcionalidad | Qué hace | Estado | Pablo | Decisión |
|---|---|---|---|---|---|
| B1 | Saludo | Bienvenida con el nombre del nutricionista | Hecha | No | Backlog |
| B2 | Total de pacientes | Tarjeta con el número de pacientes | Hecha | No | Backlog |
| B3 | Total de minutas | Tarjeta con el número de minutas | Hecha | No | Backlog |
| B4 | Pacientes por género | Gráfico | Hecha | No | Backlog |
| B5 | Pacientes por edad | Gráfico | Hecha | No | Backlog |
| B6 | Minutas por mes | Gráfico de evolución | Hecha | No | Backlog |
| B7 | Citas de hoy | Lista del día, con «Iniciar consulta» (abre la ficha) y «Ver exámenes» | Hecha | Sí | MVP (en la Agenda) |

### C. Pacientes

| Id | Funcionalidad | Qué hace | Estado | Pablo | Decisión |
|---|---|---|---|---|---|
| C1 | Lista de pacientes | Tabla paginada con nombre, correo y RUT, y el total | Hecha | — (punto 4) | MVP |
| C2 | Abrir la ficha | Desde la fila del paciente | Hecha | — (punto 4) | MVP |
| C3 | Registrar paciente | Datos personales y de contacto; respeta el límite del plan | Hecha | No | Backlog |
| C4 | Editar datos del paciente | Los mismos datos del registro | Hecha | — | Backlog |
| C5 | Eliminar paciente | Con confirmación | Hecha | — | Backlog |
| C6 | Agendar cita | Centro, hora disponible, motivo y notas | Hecha | ¿Sí? (punto 5) | Lista de Pablo |

### D. Agenda

| Id | Funcionalidad | Qué hace | Estado | Pablo | Decisión |
|---|---|---|---|---|---|
| D1 | Configurar disponibilidad | Centro, fecha y bloques de hora; desmarcar una hora reservada cancela la cita | Hecha | — (punto 5) | Backlog |
| D2 | Resumen de agenda | Horas disponibles y reservadas | Hecha | ¿Sí? (punto 5) | Lista de Pablo |
| D3 | Citas agendadas | Lista por fecha, con centro, hora y estado | Hecha | ¿Sí? (punto 5) | MVP (las de hoy); las demás, Lista de Pablo |
| D4 | Cancelar cita | Con confirmación | Hecha | ¿Sí? (punto 5) | Lista de Pablo |
| D5 | Completar cita | La marca como completada | Hecha | ¿Sí? (punto 5) | Lista de Pablo |
| D6 | Citas solicitadas por el paciente | Aviso al entrar a la Agenda, para confirmarlas | Hecha | ¿Sí? (punto 5) | Lista de Pablo |
| D7 | Citas canceladas por el paciente | Aviso al entrar a la Agenda | Hecha | ¿Sí? (punto 5) | Lista de Pablo |
| D8 | Ver exámenes desde una cita | Abre los exámenes del paciente asociados a esa cita | Hecha | ¿Sí? (punto 5) | MVP |

### E. Ficha del paciente: lo común

| Id | Funcionalidad | Qué hace | Estado | Pablo | Decisión |
|---|---|---|---|---|---|
| E1 | Cabecera | Avatar y nombre, con el acceso a cada sección | Hecha | Sí | MVP |
| E2 | Datos personales | RUT, edad, género, teléfono y correo | Hecha | ¿Sí? | MVP |
| E3 | Credenciales del paciente | Muestra la contraseña provisoria y la envía por correo; avisa si el paciente ya la cambió | Hecha | No | No va |
| E4 | Resumen del paciente (NutrIA) | Lo genera con un botón o solo antes de la cita; muestra el último, con aviso de IA | En construcción | — (punto 8) | Backlog |
| E5 | Ayuda de cada sección | Botón «¿Cómo usar esta sección?» | Hecha | — | Backlog |

### F. Historial clínico

| Id | Funcionalidad | Qué hace | Estado | Pablo | Decisión |
|---|---|---|---|---|---|
| F1 | Anamnesis social | Ocupación, horario laboral y con quién vive | Hecha | Sí | MVP |
| F2 | Anamnesis médica | Antecedentes, medicamentos, cirugías, vacunas, diuresis, digestión y 10 síntomas | Hecha | Sí | MVP |
| F3 | Embarazo | Mujeres desde 10 años: semanas, trimestre y energía extra | Hecha | Sí | MVP |
| F4 | Perfil del recién nacido | Hasta 29 días: edad gestacional, datos al nacer, talla de los padres y parto | Hecha | Sí | MVP |
| F5 | Alimentación | Apetito y preferencias; en menores de 2 años, tipo de alimentación y fórmula | Hecha | Sí | MVP |
| F6 | Alimentos rechazados | Alimento y motivo (rechazo, intolerancia o alergia); se guarda aparte | Hecha | Sí | MVP |
| F7 | Etapa de cambio psicológico | Elige la etapa y muestra su descripción | Hecha | Sí | MVP |
| F8 | Notas | Texto libre | Hecha | Sí | MVP |
| F9 | Factor patológico | Una opción; se usa en el requerimiento | Hecha | Sí | MVP |
| F10 | Registros anteriores | Abre una fecha previa en solo lectura | Hecha | Sí | MVP |
| F11 | Material de consulta embarazada | Tablas de vacunas, suplementos, PNAC y ganancia gestacional | Hecha | Sí | MVP |
| F12 | Maduración puberal | De 8 a 19 años: grado de Tanner, menarquia y su historial | Hecha | Sí | MVP |
| F13 | Material de consulta pediátrica | Menores de 18: vacunas, controles, suplementos, PNAC, fórmulas e incrementos OMS | Hecha | Sí | MVP |

### G. Antropometría y requerimientos

| Id | Funcionalidad | Qué hace | Estado | Pablo | Decisión |
|---|---|---|---|---|---|
| G1 | Registrar medidas | Peso, talla, cintura, braquial y 4 pliegues; en menores de 18, también perímetro cefálico, posición y referente. Usa la fecha de hoy | Hecha | Sí | MVP |
| G2 | Tablas de registros | Medidas guardadas, por fecha | Hecha | Sí | MVP |
| G3 | Perfil perinatal | Recién nacido: clasificación según los datos de nacimiento | Hecha | Sí | Lista de Pablo |
| G4 | Actividad física | Elige el nivel y se guarda al elegirlo; alimenta el requerimiento | Hecha | Sí | Lista de Pablo |
| G5 | Requerimiento de adulto | Porcentajes de macronutrientes y fórmula (Mifflin, Harris-Benedict, Carrasco, GES 2006, FAO/OMS), con factor editable | Hecha | ¿Sí? (punto 1) | Lista de Pablo |
| G6 | Requerimiento de menor de 18 | Método (kcal/kg, Butte, FAO, Schofield), peso usado, alimentación y ganancia | Hecha | ¿Sí? (punto 1) | Lista de Pablo |
| G7 | Prescripción de fórmula | Menores de 2 años: tipo, tomas y volumen | Hecha | ¿Sí? (punto 1) | Lista de Pablo |
| G8 | Tabla de requerimientos | Nutrientes del último cálculo | Hecha | ¿Sí? (punto 1) | Lista de Pablo |
| G9 | Diagnósticos por fecha | Adulto: IMC, ICT, PMB, AMB, AGB y % de grasa. Menor de 18: puntuaciones z y clasificaciones | Hecha | Sí | MVP |
| G10 | Gráficos de evolución | IMC, peso y % de grasa | Hecha | Sí | Lista de Pablo |

### H. Encuestas

La web agrupa en «Encuestas» el Registro de 24 horas (I), la Encuesta de Tendencia de Consumo (J) y la Encuesta Global Subjetiva (K).

### I. Registro de 24 horas

| Id | Funcionalidad | Qué hace | Estado | Pablo | Decisión |
|---|---|---|---|---|---|
| I1 | Resumen y adecuación | Consumido, requerimiento y % de adecuación de 13 nutrientes; el % del potasio y del sodio sale 1.000 veces más bajo | Parcial | Sí | Lista de Pablo |
| I2 | Gráfico de adecuación | Los mismos datos en barras; con el mismo error del potasio y del sodio | Parcial | Sí | Lista de Pablo |
| I3 | Tiempos de comida | Agregar, poner hora y eliminar | Hecha | Sí | Lista de Pablo |
| I4 | Alimentos y porciones | Busca el alimento, y la medida y los nutrientes se calculan según las porciones | Hecha | Sí | Lista de Pablo |
| I5 | Crear alimento | Crea un alimento nuevo desde el registro | Hecha | ¿No? | No va |
| I6 | Notas | Suplementos, agua u otra observación; no se guardan sin alimentos, y quitar un alimento o un tiempo de comida las borra | Parcial | Sí | Lista de Pablo |
| I7 | Registros anteriores | Abre una fecha previa en solo lectura | Hecha | Sí | Lista de Pablo |

### J. Encuesta de Tendencia de Consumo

| Id | Funcionalidad | Qué hace | Estado | Pablo | Decisión |
|---|---|---|---|---|---|
| J1 | Responder la encuesta | Paso a paso, según alimentación omnívora, vegetariana o vegana | Hecha | Sí | Lista de Pablo |
| J2 | Resultado | Índice de Calidad de Alimentación (0 a 100), categoría y alertas | Hecha | Sí | Lista de Pablo |
| J3 | Historial | Encuestas anteriores | Hecha | Sí | Lista de Pablo |

### K. Encuesta Global Subjetiva

| Id | Funcionalidad | Qué hace | Estado | Pablo | Decisión |
|---|---|---|---|---|---|
| K1 | Aplicar la encuesta | Instrumento de hemodiálisis, prediálisis u hospitalizado | Hecha | Sí | Lista de Pablo |
| K2 | Resultado | Pérdida de peso, total en hemodiálisis y clasificación | Hecha | Sí | Lista de Pablo |
| K3 | Historial | Encuestas anteriores; la hora se ve 3 horas antes (4 en invierno) | Hecha | Sí | Lista de Pablo |

### L. Indicaciones (minuta)

| Id | Funcionalidad | Qué hace | Estado | Pablo | Decisión |
|---|---|---|---|---|---|
| L1 | Resumen de adecuación | % de calorías, proteínas, carbohidratos y lípidos de la minuta actual | Hecha | ¿Sí? (punto 2) | Lista de Pablo |
| L2 | Porciones por tiempo de comida | Tiempo, hora y porciones por grupo; guardar y eliminar | Hecha | ¿Sí? (punto 2) | Lista de Pablo |
| L3 | Generar la minuta | Arma el plan con opciones por grupo; el texto y las indicaciones se pueden editar | Hecha | ¿Sí? (punto 2) | Lista de Pablo |
| L4 | Insulina y ejercicio en la minuta | Agrega el esquema de Diabetes y la prescripción de Deportiva | Hecha | ¿Sí? (punto 2) | Lista de Pablo |
| L5 | Guardar en PDF | Descarga el plan | Hecha | ¿Sí? (punto 2) | Lista de Pablo |
| L6 | Enviar por correo | Se lo envía al paciente | Hecha | ¿Sí? (punto 2) | Lista de Pablo |
| L7 | Minutas anteriores | Abre una fecha previa en solo lectura | Hecha | ¿Sí? (punto 2) | Lista de Pablo |

### M. Exámenes

| Id | Funcionalidad | Qué hace | Estado | Pablo | Decisión |
|---|---|---|---|---|---|
| M1 | Lista de exámenes | Por fecha del examen, con «Ver más» | Hecha | Sí | MVP |
| M2 | Ver el original | Visor del PDF o de la imagen | Hecha | Sí | MVP |
| M3 | Abrir aparte o descargar | Abre en otra pestaña o descarga el archivo | Hecha | — | MVP |
| M4 | Subir un archivo | PDF, JPG, PNG o WEBP de hasta 5 MB, con nombre, fecha y tipo | Hecha | ¿Sí? (punto 6) | MVP |
| M5 | Asociar a la cita | Si se entra desde una cita, el examen queda asociado a ella | Hecha | — | MVP |
| M6 | Eliminar | Solo quien lo subió | Hecha | — | MVP |
| M7 | Procesar | Convierte el examen en texto (Markdown) | Con pendientes | — | Backlog |
| M8 | Ver el texto | Muestra el Markdown, con su aviso de calidad y su estado | Con pendientes | — | Backlog |
| M9 | Solicitar GPU | Pide una relectura de mejor calidad | Con pendientes | — | Backlog |
| M10 | Modo automático | Solo informa si las subidas se procesan solas | Con pendientes | — | Backlog |
| M11 | Resumen del examen (NutrIA) | Resumen de IA por examen, con su estado y sus avisos | Hecha | — | Backlog |

### N. Especialidades: Diabetes

| Id | Funcionalidad | Qué hace | Estado | Pablo | Decisión |
|---|---|---|---|---|---|
| N1 | Diagnóstico | Clasificación y fragilidad; la sugerencia de diagnóstico llama a una ruta que no está en la API | Parcial | Repartida (punto 3) | Lista de Pablo |
| N2 | Complicaciones | Micro y macrovasculares; alimentan el semáforo de Deportiva | Hecha | Repartida (punto 3) | Lista de Pablo |
| N3 | Registro de glicemia | Lecturas y bitácora; alerta de hipoglicemia con rescate | Hecha | Repartida (punto 3) | Lista de Pablo |
| N4 | Cálculos y bolo | Ratio, sensibilidad, metas y calculador de bolo; el CHO de la dieta llama a una ruta que no está en la API | Parcial | Repartida (punto 3) | Lista de Pablo |
| N5 | Esquema de insulinoterapia | Dosis por momento del día; agregar y eliminar | Hecha | Repartida (punto 3) | Lista de Pablo |

### O. Especialidades: Nutrición deportiva

| Id | Funcionalidad | Qué hace | Estado | Pablo | Decisión |
|---|---|---|---|---|---|
| O1 | Perfil deportivo | Objetivo, nivel, horas por semana y metas orientativas | Hecha | Repartida (punto 3) | Lista de Pablo |
| O2 | Contraindicaciones | Condiciones que limitan el ejercicio | Hecha | Repartida (punto 3) | Lista de Pablo |
| O3 | Cálculos | Calorías, proteína y carbohidratos según el entrenamiento | Hecha | Repartida (punto 3) | Lista de Pablo |
| O4 | Control pre-ejercicio | Checklist con semáforo verde, amarillo o rojo | Hecha | Repartida (punto 3) | Lista de Pablo |
| O5 | Prescripción FITT | Sugiere y guarda el plan de ejercicio | Hecha | Repartida (punto 3) | Lista de Pablo |
| O6 | Sesiones de ejercicio | Registra cada entrenamiento y sus calorías | Hecha | Repartida (punto 3) | Lista de Pablo |
| O7 | Capacidad física | Registra tests (Balke, marcha, RM, prensión y otros) | Hecha | Repartida (punto 3) | Lista de Pablo |

### P. Especialidades: Enfermedad renal

| Id | Funcionalidad | Qué hace | Estado | Pablo | Decisión |
|---|---|---|---|---|---|
| P1 | Perfil renal | Estadio y modalidad | Hecha | Repartida (punto 3) | Lista de Pablo |
| P2 | Laboratorio | Registro por fecha | Hecha | Repartida (punto 3) | Lista de Pablo |
| P3 | Evaluación nutricional | Estado nutricional; en hemodiálisis manda el peso seco | Hecha | Repartida (punto 3) | Lista de Pablo |
| P4 | Prescripción | Cálculo según la modalidad | Hecha | Repartida (punto 3) | Lista de Pablo |
| P5 | Peso de hemodiálisis | Control del peso | Hecha | Repartida (punto 3) | Lista de Pablo |
| P6 | Baños de peritoneodiálisis | Registro; la dextrosa se descuenta de los carbohidratos | Hecha | Repartida (punto 3) | Lista de Pablo |
| P7 | Alimentos | Marca los altos en sodio, potasio y fósforo | Hecha | Repartida (punto 3) | Lista de Pablo |

### Q. Base de alimentos

| Id | Funcionalidad | Qué hace | Estado | Pablo | Decisión |
|---|---|---|---|---|---|
| Q1 | Buscar y filtrar | Por nombre y grupo, con paginación | Hecha | No | No va |
| Q2 | Información nutricional | Detalle de cada alimento | Hecha | No | No va |
| Q3 | Agregar alimento | Datos básicos, macronutrientes y micronutrientes | Hecha | No | No va |
| Q4 | Editar alimento | Solo los propios; los de USDA son de lectura | Hecha | No | No va |
| Q5 | Eliminar alimento | Solo los propios | Hecha | No | No va |

### R. NutriChat

| Id | Funcionalidad | Qué hace | Estado | Pablo | Decisión |
|---|---|---|---|---|---|
| R1 | Lista de conversaciones | Con el último mensaje y un buscador de pacientes | Hecha | No (punto 7) | Backlog |
| R2 | Conversación | Mensajes en tiempo real; muestra los últimos 50 | Hecha | No (punto 7) | Backlog |
| R3 | Videollamada | Invita al paciente desde el chat; micrófono y cámara | Hecha | — (punto 7) | Backlog |

### S. Suscripción

| Id | Funcionalidad | Qué hace | Estado | Pablo | Decisión |
|---|---|---|---|---|---|
| S1 | Ver planes | Starter (10 pacientes), Professional (35) y Ultimate (100), con su precio | Hecha | No | No va |
| S2 | Comprar un plan | Pago en el widget de la pasarela | Hecha | No | No va |
| S3 | Indicador del plan | El menú lateral dice «Plan Gratuito», con texto fijo | Parcial | No | No va |

## 5. Lo que la web no tiene

El inventario sale de la web, así que no muestra lo que solo un teléfono puede hacer, como avisar con una notificación aunque la app esté cerrada. Estas filas dejan constancia de que se consideraron.

| Id | Funcionalidad | Qué permitiría | Pablo | Decisión |
|---|---|---|---|---|
| T1 | Cámara y escáner | Subir un examen en papel durante la consulta | Sí (punto 6) | MVP |
| T2 | Notificaciones | Avisar de una cita, una cancelación o un mensaje sin abrir la app | — | Iteración 2 |
| T3 | Recordatorios | Avisar de la próxima cita | — | Iteración 2 |
| T4 | Uso sin conexión | Trabajar sin señal y enviar los datos al recuperarla | — (punto 9) | Backlog (iteración tardía) |
| T5 | Desbloqueo con huella | Entrar sin escribir la contraseña | — | Iteración 2 |

## 6. Dependencias entre secciones

Mientras una sección no esté en la app, la que depende de ella se completa con lo guardado desde la web.

- **Registro de 24 horas** exige actividad física (G4), factor patológico (F9) y un requerimiento calculado (G5 o G6).
- **Indicaciones** comparan contra el requerimiento (G5 o G6), y la minuta agrega la insulina (N5) y el ejercicio (O5).
- **Nutrición deportiva** usa las complicaciones de Diabetes (N2), y su cálculo también aparece en Antropometría y requerimientos.
- **Enfermedad renal** lee el historial de la Encuesta Global Subjetiva (K3).
- **La ficha cambia según la edad y el sexo del paciente:** embarazo, recién nacido, menor de 2 años, menor de 18 y maduración puberal.

## 7. Lo que hoy no pasa por la API

- **Necesita otra vía, el correo:** enviar la minuta (L6) y las credenciales (E3) lo hace el servidor de la web, con las credenciales de correo de su `.env`, que no pueden ir en la app. Se resuelve cuando llegue la minuta.
- **Se escribe de nuevo en la app, sin credenciales de por medio:**
  - el PDF de la minuta (L5), que hoy genera el navegador;
  - los gráficos de evolución y de adecuación (G10 e I2), que hoy dibuja el servidor de la web, con datos que sí están en la API;
  - las reglas según la edad y el sexo (sección 6), que hoy calcula la web. Deben coincidir con ella.

## 8. Plan y avance del MVP

Aprobado el 30-10-2026. El detalle está en `notas/app_nutricionista_plan_mvp.md`.

- [x] Paso 0. Estructura y repositorio
- [x] Paso 1. Inicio de sesión y sesión
- [x] Paso 2. Diseño base y menú
- [x] Paso 3. Perfil del nutricionista
- [x] Paso 4. Pacientes
- [x] Paso 5. Ficha: cabecera, datos y reglas por edad
- [x] Paso 6. Citas de hoy
- [x] Paso 7. Historial clínico
- [x] Paso 8. Antropometría: medidas y diagnósticos
- [x] Paso 9. Exámenes
- [x] Paso 10. Cierre del MVP

**Definido para la app:**
- La sesión dura 2 horas, contadas desde el inicio de sesión. El valor queda en un solo lugar fácil de cambiar y anotado en el `README.md`. No tiene que ser igual a la duración del token de la API.
- Las peticiones a la API esperan hasta 30 segundos. Después, la app muestra «Tiempo de espera agotado». Es para cuando hay señal débil.
- La carpeta `notas/` no se versiona.
- En el teléfono, la app guarda a propósito solo el token, el id del nutricionista y la hora de inicio, cifrados, y la elección de modo claro u oscuro, que no es un dato clínico. Las fotos y los escaneos de exámenes no dejan archivos.
- La app tiene modo claro y modo oscuro, gris y no negro. Se elige en Perfil, y por defecto es el claro. Decidido el 07-11-2026.
- La caché del navegador interno no se vacía. Conserva lo que la app descarga, por ejemplo la imagen de un examen abierto en el visor. Decidido el 07-11-2026.
- El perfil del recién nacido (F4) se guarda solo mientras el paciente es recién nacido, hasta los 29 días de vida. La web lo guarda con cualquier paciente, y así crea un perfil vacío para cada adulto. Decidido el 04-11-2026.
- En menores de 3 años, el perímetro cefálico es obligatorio para guardar la antropometría, como pide la base. La web no lo exige. Decidido el 06-11-2026.
- Los pacientes de prueba se conservan, para poblar la app. Decidido el 06-11-2026.

**Cerrado en el Paso 10:**
- El recorrido completo de la app salió sin correcciones (07-11-2026).
- El teclado tapaba el botón de inicio de sesión: con el teclado abierto, la parte de arriba se achica sin desaparecer (07-11-2026).
- Se sumaron, a pedido de Patricio, la animación de bienvenida al abrir la app y el modo oscuro (07-11-2026).

**Pendiente, para la iteración 2:**
- Rediseño sutil de cómo se presenta el logo (no del logo en sí), para que la app no parezca la misma que NutriLinkMov.

## 9. Plan y avance de la Lista de Pablo

Decidida el 07-11-2026 (sección 2). Cada sección tiene su propio plan, que se aprueba antes de construirla. Antes de cada plan se revisa la web, la API y la base, porque pueden haber cambiado desde este inventario.

- [x] 1. Antropometría completa: perfil perinatal, actividad física, requerimientos y gráficos de evolución (08-11-2026)
  - Los requerimientos van en una página aparte, «Requerimientos», con la actividad física. Antropometría suma el perfil perinatal y los gráficos (decisión de Patricio, 07-11-2026).
  - El requerimiento pediátrico se calcula con la fecha de hoy, como el de adulto. La web deja elegir la fecha.
  - Los gráficos muestran también el % de grasa, que en la web no aparece.
- [x] 2. Registro de 24 horas: resumen, gráfico, tiempos de comida, alimentos, notas y registros anteriores (08-11-2026)
  - Solo se edita el registro de hoy, y los de otros días se ven en solo lectura. La web edita el último, aunque sea de otro día (decisión de Patricio, 08-11-2026).
  - Lo quitado se borra de la base al guardar, no al tocar el ícono. Pasada la medianoche, la app no guarda y carga el registro del día nuevo.
  - Las notas se guardan junto con los alimentos. Sin alimentos, la app avisa que no se pueden guardar.
  - La lista de alimentos es la de «Alimentos rechazados»: los generales y los del nutricionista.
  - **Por revisar después, en otros repositorios** (filas I1, I2 e I6):
    - en la base, el % del potasio y del sodio sale 1.000 veces más bajo: divide los mg consumidos por 1.000, como si el requerimiento estuviera en gramos;
    - en la API, las notas no se guardan sin alimentos, y quitar un alimento o un tiempo de comida las borra.
    - La app muestra lo que calculan la base y la API: al corregirlas, se verá bien sin cambios.
- [x] 3. Encuestas: Tendencia de Consumo y Global Subjetiva (11-11-2026)
  - Son dos páginas de la ficha, «Tendencia de consumo» y «Global Subjetiva», con las preguntas, las opciones y los textos de la web. El puntaje y el resultado los calculan la API y la base.
  - Las alertas de la Tendencia se ven solo al guardar. La API no las guarda, y por eso el historial no las tiene, tampoco en la web.
  - El historial de la Tendencia muestra los nombres de las dietas y los suplementos. La web muestra sus códigos, como «sin_gluten».
  - Las Global Subjetiva anteriores se abren en solo lectura desde «Ver encuesta», como en Historial clínico. Antes de descartar lo escrito, la app pregunta.
  - **Por revisar después, en la web** (fila K3): la Global Subjetiva muestra la hora 3 horas antes. La app la muestra bien (medido por Patricio, 11-11-2026). El detalle está en `../CLAUDE.local.md`.
- [ ] 4. Indicaciones: consultar la minuta y después armarla
  - **Etapa 1, consultar (cerrada el 14-11-2026).** Es una página de la ficha, «Indicaciones», que muestra la minuta actual en solo lectura, con el resumen de adecuación y las porciones de cada tiempo de comida (L1 y L2). Las minutas anteriores se abren desde «Ver minuta», también en solo lectura (L7).
  - **La minuta actual** es la última del paciente, sea del día que sea, como la elige la base. La app muestra su fecha; la web no.
  - **Cada tiempo de comida es una tarjeta,** con su hora en formato de 24 horas y solo los grupos que tienen porciones guardadas. La web muestra una columna por grupo. Los porcentajes van con coma.
  - **«Ver minuta» aparece solo si hay minutas anteriores,** y la actual figura una sola vez. Al ver una anterior se oculta la adecuación, porque es la de la actual.
  - **Lo que no está:** la ayuda «?», que está en el backlog (E5), y la guía de alimentos para la enfermedad renal, que va en la sección 5 (P7).
  - **Etapa 2, pendiente:** armar la minuta (L2), generarla (L3), sumar la insulina y el ejercicio (L4), el PDF (L5) y el envío por correo (L6).
  - **Por revisar después, en la web:** al eliminar un tiempo de comida, la adecuación no se recalcula. La app muestra lo mismo, porque lee los porcentajes que guarda la base. El detalle está en `../CLAUDE.local.md`.
- [ ] 5. Especialidades (Diabetes, Nutrición deportiva y Enfermedad renal), repartidas en Historial clínico, Antropometría e Indicaciones, sin secciones aparte
- [ ] 6. Agenda completa
