# NutriLink Nutri

App móvil del nutricionista de NutriLink, para usarla cuando no tiene el computador a su alcance. Inicia sesión con el rol de nutricionista y consume la API desplegada en Railway. Está hecha con Ionic 8, Angular 19 y Capacitor 7, solo para Android.

Lo que lleva la app y su avance están en `definicion-funcionalidades.md`.

## Qué hace

- **Bienvenida:** al abrir la app, el logo aparece grande y se achica hasta el centro. Después pasa a Citas de hoy, o al inicio de sesión si la sesión venció.
- **Inicio de sesión y perfil:** entra con la cuenta de nutricionista; el perfil se ve sin editar.
- **Modo claro u oscuro:** se elige en Perfil → Apariencia. Por defecto, el claro.
- **Citas de hoy:** las citas del día, con acceso a la ficha y, en las reservadas o completadas, a los exámenes de esa atención.
- **Pacientes:** la lista con buscador por nombre o RUT.
- **Ficha del paciente:** los datos personales y el acceso a ocho secciones.
  - **Historial clínico:** anamnesis, alimentación, alimentos rechazados, embarazo, recién nacido, registros anteriores en solo lectura, maduración puberal y material de consulta.
  - **Antropometría:** las medidas de hoy, los registros anteriores, los diagnósticos por fecha, el perfil perinatal del recién nacido y los gráficos de evolución (IMC, peso y % de grasa).
  - **Requerimientos:** la actividad física, que se guarda al elegirla, y el requerimiento del día.
    - En adultos: los porcentajes de macronutrientes con la fórmula y sus coeficientes, y la tabla de requerimientos.
    - En menores de 18: el método, el peso usado, la alimentación y la ganancia, y bajo los 2 años, la prescripción de fórmula.
    - El cálculo lo hace la base, con las medidas de hoy.
  - **Registro de 24 horas:** lo que comió el paciente, comparado con su requerimiento.
    - El resumen y el % de adecuación de 13 nutrientes, con su gráfico. Los calcula la base al guardar.
    - Los tiempos de comida con su hora, los alimentos con sus porciones, y las notas.
    - Solo se edita el registro de hoy. Los de otros días se ven en solo lectura, en «Ver registro».
    - Pide la actividad física, el factor patológico y un requerimiento guardado.
  - **Tendencia de consumo:** la encuesta de la web, paso a paso: el tipo de alimentación, la frecuencia de cada alimento y los suplementos.
    - Al guardar, el Índice de Calidad de Alimentación (0 a 100), su categoría y las alertas. Los calcula la API.
    - Al final, el historial, con la fecha y la hora del teléfono.
  - **Global Subjetiva:** la encuesta de hemodiálisis, prediálisis u hospitalizado.
    - La base valida las respuestas y calcula el resultado. Si falta algo, su mensaje sale en una alerta.
    - Las encuestas anteriores se ven en solo lectura, en «Ver encuesta».
  - **Indicaciones:** la minuta, que es el plan de alimentación por porciones de cada grupo de alimentos. Por ahora solo se consulta; se arma en la web.
    - El resumen de adecuación: qué porcentaje del requerimiento cubre la minuta actual. Lo calcula la base.
    - Las porciones de cada tiempo de comida, con su hora.
    - Las minutas anteriores se ven en «Ver minuta».
  - **Exámenes:** ver, subir un archivo, tomar una foto, escanear y eliminar. Desde una cita, lo que se sube queda vinculado a esa atención.

## Preparación (solo la primera vez)

01. Instalar las dependencias

`npm install`

02. Instalar Ionic CLI globalmente, si no se tiene

`npm install -g @ionic/cli`

03. Construir el proyecto web, necesario antes de agregar Android

`ionic build`

04. Agregar la plataforma Android, si no existe la carpeta `android/`

`npx cap add android`

## Desarrollo, con logs de depuración

Usa `src/environments/environment.ts`.

01. Construir el proyecto web en modo desarrollo

`ionic build --configuration development`

02. Pasar los cambios al proyecto de Android

`npx cap sync android`

03. Ejecutar en el celular conectado o en el emulador

`npx cap run android`

También se puede abrir en Android Studio con `npx cap open android` y ejecutar con ▶.

## Pruebas en el navegador, sin celular

`ionic serve` abre la app en `http://localhost:8100`. La cámara y el escáner solo funcionan en la app instalada.

## Versión para instalar (APK)

Usa `src/environments/environment.prod.ts`, sin logs de depuración.

01. Construir el proyecto web en modo producción

`ionic build`

02. Pasar los cambios al proyecto de Android

`npx cap sync android`

03. Abrir el proyecto en Android Studio

`npx cap open android`

04. Generar el APK firmado

En Android Studio: *Build > Generate Signed App Bundle / APK*.

**Importante:**
- Antes de generar el APK hay que volver a ejecutar `ionic build`, sin `--configuration development`. Si no, el APK lleva el código de desarrollo.
- Para instalar el APK firmado en un teléfono que tiene la app de desarrollo, primero hay que desinstalarla: las firmas no coinciden. Solo se pierde la sesión.

## Estructura de `src/app`

- **`pages/`:** una carpeta por pantalla: `bienvenida` (la animación del logo al abrir la app), `login`, `citas-hoy`, `pacientes`, `perfil` y `ficha`. Dentro de `ficha` están `historial-clinico`, `antropometria`, `requerimientos`, `registro-24-horas`, `tendencia-consumo`, `global-subjetiva`, `indicaciones` y `examenes`, cada una con sus componentes.
- **`components/nav-bar`:** el menú de abajo.
- **`services/`:** las peticiones a la API, separadas por tema:
  - `api`: inicio de sesión, perfil, pacientes y citas;
  - `historial`, `antropometria`, `requerimientos`, `registro-24-horas`, `tendencia-consumo`, `global-subjetiva`, `minuta` y `examenes`;
  - `sesion` y `vencimiento-sesion`: guardar la sesión y cerrarla al vencer;
  - `captura`: la cámara y el escáner;
  - `tema`: el modo claro u oscuro.
- **`utils/`:** funciones sin estado, con su `.spec.ts`, salvo `log.ts`. Son las fechas, la edad, los nombres y el RUT, los mensajes de error, y las reglas y textos de cada sección.
- **`guards/`:**
  - `sesion`: con o sin sesión iniciada;
  - `cambios`: el aviso «Cambios sin guardar» al salir de un formulario.
- **`interceptors/auth.interceptor.ts`:** agrega el token, corta las peticiones a los 30 segundos y vuelve al inicio de sesión ante un 401.
- **`config/sesion.config.ts`:** la duración de la sesión.

## Plugins de Capacitor

| Plugin | Para qué |
|---|---|
| `@capacitor/app` | El botón atrás de Android y revisar la sesión al volver a la app. |
| `@capacitor/keyboard` | Que el teclado no tape los campos (ver «Notas»). |
| `@aparajita/capacitor-secure-storage` | Guardar la sesión cifrada. |
| `@capacitor/camera` | Tomar la foto de un examen. |
| `@capacitor-mlkit/document-scanner` | El escáner de documentos de Google. La primera vez descarga su módulo. |
| `@capacitor/filesystem` | Borrar el PDF que deja el escáner, apenas la app lo lee. |
| `@capacitor/status-bar` | Instalado desde la estructura inicial; la app no lo usa en el código. |

## Sesión

- **Dura 2 horas,** contadas desde el inicio de sesión. Para cambiarla: `SESION_DURACION_MINUTOS` en `src/app/config/sesion.config.ts`.
- **Es independiente de la duración del token de la API.** Si el token venciera antes, la API responde 401 y la app también vuelve al inicio de sesión.
- **La app guarda a propósito solo,** cifrados, el token, el id del nutricionista y la hora de inicio.
- **El navegador interno de la app conserva en su caché lo que descarga,** por ejemplo la imagen de un examen abierto en el visor. Se decidió no vaciarla (07-11-2026).

## Exámenes

- **El archivo nunca pasa por la API.** La subida tiene tres pasos:
  1. La API registra el examen y entrega una URL firmada.
  2. La app sube el archivo directo al almacenamiento (R2), sin el token y con hasta 3 minutos de espera.
  3. La API confirma el examen y revisa que el contenido sea PDF, JPG, PNG o WEBP.
- **Las URL firmadas duran 5 minutos.** La app las pide al momento de usarlas y nunca las registra.
- **El origen de la app es `https://localhost`.** Tiene que estar en el CORS de R2. Si no, la subida falla con «No se pudo conectar con el almacenamiento».
- **La foto y el escaneo no dejan archivos en el teléfono:**
  - La foto se pide en base64, así que el plugin borra la suya. Si se cancela la cámara, el plugin deja un archivo vacío, de 0 bytes y sin datos.
  - El PDF del escáner queda en la caché de la app, y se borra apenas se lee.

## Datos y ambiente

- **Solo hay un ambiente:** las dos configuraciones apuntan a la API de Railway, que usa la base de producción. Todo lo que se prueba en la app escribe en datos reales.
- **Los pacientes de prueba se conservan,** para poblar la app. Se llaman «Prueba …», como Prueba Adulto o Prueba Lactante.
- **Los archivos de los exámenes quedan en el almacenamiento,** aunque se eliminen en la app: el borrado es lógico.

## Verificación

Para revisar la app por cuenta propia. Los comandos van en la terminal de VS Code, en la carpeta del proyecto.

**01. Pruebas unitarias y revisión del código**

```
npx ng test --watch=false
npx ng lint
```

Deben terminar con `Executed 119 of 119 SUCCESS` (o más, si se agregan pruebas) y con `All files pass linting.`

**02. Compilar y abrir en el teléfono conectado**

```
ionic build
npx cap run android
```

**03. Recorrido corto, con un paciente de prueba**

| Pantalla | Qué hacer | Qué debe verse |
|---|---|---|
| Inicio de sesión | Entrar con una contraseña equivocada y después con la correcta. | «Correo o contraseña incorrectos», y después **Citas de hoy**. |
| Citas de hoy | Deslizar hacia abajo. | Las citas del día, o «No tienes citas programadas para hoy». Las reservadas tienen **Ver exámenes**. |
| Pacientes | Buscar `prueba` y después un RUT sin puntos. | Solo los pacientes que coinciden. |
| Ficha | Abrir un paciente. | Sus datos y las ocho secciones activas. |
| Historial clínico | Cambiar un campo y tocar **Actualizar datos** → **Sí, guardar**. | «Historial actualizado» y la fecha de hoy arriba. |
| Antropometría | Escribir peso y talla y guardar. Abrir **Diagnósticos** y **Evolución**. | «Guardado», los diagnósticos de hoy, iguales a los de la web, y el punto de hoy en los gráficos. |
| Requerimientos | En un adulto con medidas de hoy: elegir la actividad física, escribir 50, 20 y 30 y tocar **Guardar porcentajes y calcular requerimientos** → **Sí, calcular**. | «Actividad física guardada», y la tabla con la fecha de hoy, igual a la de la web. |
| Registro de 24 horas | En un paciente con requerimiento guardado: elegir el tiempo de comida y la hora, tocar **Añadir alimento**, elegir uno y tocar **Guardar y calcular adecuación**. | «Guardado», y la tabla y el gráfico iguales a los de la web. |
| Tendencia de consumo | Elegir «Omnívoro», tocar una frecuencia en cada alimento, elegir el multivitamínico y tocar **Guardar encuesta**. | El puntaje y su categoría, y la encuesta primera en «Historial de encuestas». |
| Global Subjetiva | Elegir «Hemodiálisis», escribir los tres pesos, elegir los siete ítems y tocar **Guardar encuesta**. | El resultado, igual al de la web, y la encuesta en «Ver encuesta». |
| Indicaciones | En un paciente con minutas de varias fechas, elegir una anterior en **Ver minuta** y volver a «Minuta actual». | La adecuación y las tarjetas de la minuta actual, iguales a las de la web. Con una anterior, el aviso amarillo y sus tarjetas, sin la adecuación. |
| Exámenes | Abrir un examen con imagen y subir un PDF sin datos reales. | La imagen en la ventana, y «¡Listo!» con el examen nuevo en la lista. |
| Perfil | Activar **Modo oscuro**, cerrar la app y volver a abrirla. Después, desactivarlo. | La app en gris oscuro, también al volver a abrirla. Al desactivarlo, los colores de siempre. |
| Navegación | Presionar atrás en **Citas de hoy**. | La app se minimiza. Al volver, la sesión sigue abierta. |

**04. Qué archivos quedan en el teléfono**

Solo funciona con la app instalada con `npx cap run android`: el APK firmado no permite `run-as`.

```
& "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe" shell run-as cl.nutrilink.nutricionista ls -laR cache
```

```
& "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe" shell ls -la /sdcard/Android/data/cl.nutrilink.nutricionista/files/Pictures
```

- **Lo normal en la caché:**
  - las carpetas del navegador interno, con lo que descargó (ver «Sesión»);
  - la carpeta `mlkit_docscan_ui_client` vacía, porque el PDF del escáner ya se borró.
- **Lo normal en `Pictures`:** nada, o solo archivos de 0 bytes, los que deja la cámara al cancelar.
- **Si aparece un `.pdf` o un `.jpg` con datos fuera de la caché del navegador,** algo no se borró.

**05. Que el APK no tenga logs de depuración**

Con el APK instalado, usar la app un momento y ejecutar:

```
& "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe" logcat -d | Select-String "\[NL\]"
```

No debe mostrar nada. Con `ionic build --configuration development`, en cambio, aparecen líneas como `[NL] → GET /api_nutrilink/...`.

## Notas

- **Las peticiones a la API esperan hasta 30 segundos.** Después, la app muestra «Tiempo de espera agotado». El valor es `TIEMPO_ESPERA_MS`, en `src/app/interceptors/auth.interceptor.ts`. La subida directa al almacenamiento no pasa por ahí y espera hasta 3 minutos (`TIEMPO_SUBIDA_MS`, en `src/app/utils/examenes.ts`).
- **Las barras de Android:** `adjustMarginsForEdgeToEdge`, en `capacitor.config.ts`, deja la app entre las barras del sistema. El color que se ve detrás es `android:windowBackground`, en `android/app/src/main/res/values/styles.xml`. Ese ajuste necesita `resizeOnFullScreen`, también en `capacitor.config.ts`: sin él, el teclado tapa los campos.
- **El inicio de sesión con el teclado abierto:** la parte de arriba se achica, sin desaparecer, para que el botón «Iniciar sesión» quede a la vista. Lo activan los eventos `keyboardWillShow` y `keyboardWillHide` del plugin del teclado.
- **Los colores de la app** están en `src/theme/variables.scss`, para los dos modos. Las pantallas usan esas variables (`--nl-*` de la app y `--ion-*` de Ionic), no colores fijos.
  - **El modo oscuro es gris, no negro:** fondo `#23292D` y tarjetas `#2D3439`.
  - **`TemaService`** pone la clase `modo-oscuro` en `<html>` al abrir la app. Guarda la elección en el teléfono (`localStorage`, clave `nl-modo-oscuro`). Es una preferencia de pantalla, no un dato clínico, y se mantiene al cerrar sesión.
- **Después de instalar o desinstalar un plugin de Capacitor,** hay que ejecutar `npx cap sync android`. `npx cap run android` también lo hace.
- **Los textos que vienen de la API** se muestran siempre como texto (`{{ }}`), nunca como HTML: el nombre de un examen lo escribe quien lo sube.
- **Los gráficos de evolución y de adecuación usan `chart.js`,** la misma librería de NutriLinkMov. Va solo en los módulos de Antropometría y del Registro de 24 horas, que se cargan al abrir esas páginas. Sus colores salen de las variables del modo claro u oscuro.
- **Las dos encuestas guardan la hora de forma distinta:**
  - **La Tendencia de Consumo la guarda en UTC,** y la app la muestra en la hora del teléfono.
  - **La Global Subjetiva la guarda en hora de Chile,** aunque la API la entregue con «Z». La app la lee del texto (`fechaYHoraCivil`, en `src/app/utils/fechas.ts`). La web la convierte otra vez, y por eso allá se ve 3 horas antes.
- **Angular limita el tamaño de los estilos de cada componente** (`anyComponentStyle`, en `angular.json`): sobre 2 kB da una advertencia, y sobre 4 kB el build se detiene. Por eso las páginas largas reparten sus estilos en componentes, como las dos encuestas, el Registro de 24 horas e Indicaciones.
- **La minuta actual es la última del paciente, sea del día que sea,** como la elige la base. Su adecuación la calcula la base al guardar un tiempo de comida, contra el último requerimiento. Si después cambia el requerimiento, la app muestra el cálculo anterior o el aviso de la base, igual que la web.
- **El Registro de 24 horas guarda un alimento por envío, uno tras otro:** enviados a la vez, uno podría quedar fuera de los totales que calcula la base. Antes de enviarlos borra lo quitado, porque la API borra las notas al quitar algo y los envíos las vuelven a guardar.
