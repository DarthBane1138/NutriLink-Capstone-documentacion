# Comandos para ejecución de proyecto en Android Studio

## Preparación (solo la primera vez)

01. Instalación de dependencias

`npm install`

02. Instalar Ionic Cli globalmente (si no se tiene)

`npm install -g @ionic/cli`

03. Construir el proyecto web (necesario antes de agregar Android)

`ionic build`

04. Agregar la plataforma Android (solo si no existe la carpeta /android)

`npx cap add android`

## Desarrollo (pruebas, con logs de depuración)

Usa `src/environments/environment.ts`: código sin optimizar y logs `[NL]` encendidos.

01. Construir el proyecto web en modo desarrollo

`ionic build --configuration development`

02. Sincronizar los cambios del build con el proyecto nativo

`npx cap sync android`

03. Abrir el proyecto en Android Studio y ejecutar con ▶

`npx cap open android`

O ejecutar directamente en el celular conectado o el emulador:

`npx cap run android`

**Ver los logs en Logcat (Android Studio):** filtrar con `package:mine tag:Capacitor/Console [NL]`.
Solo errores: agregar `level:error`. Para apagar los logs: `debugHttp: false` en `environment.ts`.

## Pruebas en el navegador (sin celular)

Abre la app en Chrome del PC con la configuración de desarrollo (logs `[NL]` encendidos).
Sirve para revisar las peticiones a la API y lo guardado en la sesión.

01. Levantar la app en `http://localhost:8100`

`ionic serve`

(si `ionic` no se reconoce: `npx ionic serve`)

02. Abrir las herramientas de desarrollador con **F12**

- **Network**: marcar *Preserve log* y filtrar por *Fetch/XHR*. En *Headers > Request Headers* de
  cada petición debe aparecer `Authorization: Bearer ...`, excepto en el login. Las filas
  `OPTIONS` (tipo *preflight*) nunca lo llevan: es normal, revisar la fila GET/POST/PATCH.
- **Console**: los logs `[NL]` de cada petición y respuesta.
- **Application > Local Storage**: la sesión queda en la clave `capacitor-storage_sesion`, sin cifrar
  (en el navegador el plugin usa localStorage; en el celular va cifrada en el Keystore).

**Ojo:** la app apunta a la API de producción en Railway; lo que se haga en el navegador afecta
datos reales.

Para ver lo mismo con la app corriendo en el celular: conectarlo por USB, abrir `chrome://inspect`
en Chrome del PC y pulsar *inspect* bajo NutriLinkMov.

## Producción (versión para entregar)

Usa `src/environments/environment.prod.ts`: código optimizado y sin logs de depuración.

01. Construir el proyecto web en modo producción

`ionic build`

02. Sincronizar los cambios del build con el proyecto nativo

`npx cap sync android`

03. Abrir el proyecto en Android Studio

`npx cap open android`

04. Generar el APK o App Bundle firmado

En Android Studio: *Build > Generate Signed App Bundle / APK*

**Importante:** antes de generar la versión de entrega, volver a ejecutar `ionic build` sin
`--configuration development`. Si no, el APK lleva el código de desarrollo con los logs.

## Notas

- Ambas configuraciones apuntan a la misma API (`apiUrl` en `src/environments/`). Para probar
  contra una API local, cambiar `apiUrl` solo en `environment.ts`.
- Después de instalar o desinstalar un plugin de Capacitor, ejecutar `npx cap sync android`.
