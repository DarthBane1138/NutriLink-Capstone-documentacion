// This file can be replaced during build by using the `fileReplacements` array.
// `ng build` replaces `environment.ts` with `environment.prod.ts`.
// The list of file replacements can be found in `angular.json`.

export const environment = {
  production: false,
  // URL base de la API. Para probar contra una API local usar 'http://localhost:3000'
  apiUrl: 'https://nutrilinkapi-production.up.railway.app',
  // Logs temporales de depuración con prefijo [NL] (peticiones, respuestas y sesión).
  // Poner en false para apagarlos. En el build de producción están siempre apagados.
  debugHttp: true
};

/*
 * For easier debugging in development mode, you can import the following file
 * to ignore zone related error stack frames such as `zone.run`, `zoneDelegate.invokeTask`.
 *
 * This import should be commented out in production mode because it will have a negative impact
 * on performance if an error is thrown.
 */
// import 'zone.js/plugins/zone-error';  // Included with Angular CLI.
