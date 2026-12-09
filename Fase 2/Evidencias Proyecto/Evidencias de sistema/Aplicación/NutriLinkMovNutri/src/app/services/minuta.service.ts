import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, catchError, map, of, tap, throwError } from 'rxjs';
import { mensajeDeLaApi } from 'src/app/utils/errores';
import {
  AdecuacionMinuta, CuerpoDetalleMinuta, DetalleMinuta, DosisInsulina, FechaMinuta, GrupoAlimenticio, MinutaGenerada, PrescripcionEjercicio
} from 'src/app/utils/minuta';
import { environment } from 'src/environments/environment';

type RespuestaConDatos<T> = {
  status: string;
  data: T | null;
};

// Una minuta, como la arma la base: su id y las porciones de cada grupo en cada tiempo de comida
type DetallesMinuta = {
  id_minuta: number;
  detalles_minuta: DetalleMinuta[] | null;
};

// La adecuación de la minuta actual o, si la base no tiene el cálculo, su aviso
export type ResultadoAdecuacion = {
  adecuacion: AdecuacionMinuta | null;
  aviso: string;
};

// Si la API no trae su aviso. La web completa la frase con «agregues el primer tiempo de comida» (minuta.js:902).
const SIN_ADECUACION = 'Aún no hay porcentajes de adecuación.';

/** Los endpoints de la minuta: routes/minuta.js de la API, más el catálogo de grupos de alimentos. */
@Injectable({
  providedIn: 'root'
})
export class MinutaService {

  private raiz: string = `${environment.apiUrl}/api_nutrilink`;
  private ruta: string = `${this.raiz}/minuta`;

  // El catálogo se pide una vez mientras la app está abierta: no cambia durante la consulta
  private grupos: GrupoAlimenticio[] | null = null;

  constructor(private http: HttpClient) { }

  // Los grupos de la web (minuta.js:1740), que son las columnas de cada bloque. La API entrega la lista sola, sin {status, data},
  // y sin orden: van por id, como los grupos de las tarjetas.
  obtenerGrupos(): Observable<GrupoAlimenticio[]> {
    if (this.grupos) {
      return of(this.grupos);
    }
    return this.http.get<GrupoAlimenticio[]>(`${this.raiz}/alimento/obtener_grupos_alimenticios_con_id`).pipe(
      map(grupos => [...(grupos ?? [])].sort((a, b) => a.id_grupo_alimenticio - b.id_grupo_alimenticio)),
      tap(grupos => this.grupos = grupos)
    );
  }

  // Guarda las porciones de un grupo en la minuta de hoy, con la fecha de Chile, que la base crea vacía si no existe
  // (fn_guardar_minuta). Si el grupo ya estaba en ese tiempo de comida, la base le cambia las porciones y la hora.
  guardarDetalle(cuerpo: CuerpoDetalleMinuta): Observable<unknown> {
    return this.http.post(`${this.ruta}/guardar_detalle_minuta`, cuerpo);
  }

  // «Generar Minuta» de la web: por cada grupo de la última minuta, sus alimentos con la cantidad de las porciones, menos los que
  // el paciente rechaza (fn_obtener_minuta). Sin minuta, la API responde 404 con su mensaje.
  generarMinuta(idPaciente: number): Observable<MinutaGenerada> {
    return this.http.get<RespuestaConDatos<MinutaGenerada>>(`${this.ruta}/obtener_minuta?pacienteId=${idPaciente}`).pipe(
      map(respuesta => respuesta.data ?? { id_paciente: idPaciente, id_minuta: 0, tiempos_de_comida: [] })
    );
  }

  // Las dosis del esquema de insulina más reciente, por hora, que la web agrega a la minuta. Van aquí mientras Especialidades
  // no está en la app. Sin esquema, la API responde 404 con status 'not_found', y la lista llega vacía.
  obtenerEsquemaInsulina(idPaciente: number): Observable<DosisInsulina[]> {
    return this.http.get<RespuestaConDatos<DosisInsulina[]>>(`${this.raiz}/diabetes/obtener_esquema_insulinoterapia?pacienteId=${idPaciente}`).pipe(
      map(respuesta => respuesta.data ?? []),
      catchError(error => noEncontrado(error) ? of<DosisInsulina[]>([]) : throwError(() => error))
    );
  }

  // La última prescripción de ejercicio, que la web agrega a la minuta. Sin prescripción, la API responde 404 con status
  // 'not_found', y llega null.
  obtenerPrescripcionEjercicio(idPaciente: number): Observable<PrescripcionEjercicio | null> {
    return this.http.get<RespuestaConDatos<PrescripcionEjercicio>>(`${this.raiz}/deportiva/obtener_prescripcion_ejercicio?pacienteId=${idPaciente}`).pipe(
      map(respuesta => respuesta.data ?? null),
      catchError(error => noEncontrado(error) ? of(null) : throwError(() => error))
    );
  }

  // Borra un tiempo de comida, con todas sus porciones, en la última minuta del paciente, sea del día que sea: la página
  // lo usa solo si la última es la de hoy. Si no había nada que borrar, la API responde 404 con status 'not_found':
  // cuenta como borrado.
  borrarTiempo(idPaciente: number, idTiempo: number): Observable<unknown> {
    return this.http.delete(`${this.ruta}/eliminar_detalle_ultima_minuta?pacienteId=${idPaciente}&tiempoComidaId=${idTiempo}`).pipe(
      catchError(error => noEncontrado(error) ? of(null) : throwError(() => error))
    );
  }

  // Calcula la adecuación de la última minuta contra el último requerimiento, como la web después de guardar.
  // Sin requerimiento, la API responde 500 y no 404: busca «No se encontró» en el mensaje de la base, que dice
  // «No se encontraron requerimientos». La página lo distingue preguntando si el paciente tiene requerimiento.
  guardarAdecuacion(idPaciente: number): Observable<unknown> {
    return this.http.post(`${this.ruta}/guardar_adecuacion_minuta`, { pacienteId: idPaciente });
  }

  // La minuta actual es la última del paciente, sea del día que sea, como la elige la base. Sin minutas, la API responde 404
  // y la lista llega vacía, igual que una minuta sin tiempos de comida.
  obtenerActual(idPaciente: number): Observable<DetalleMinuta[]> {
    return this.http.get<RespuestaConDatos<DetallesMinuta>>(`${this.ruta}/obtener_detalle_minuta?pacienteId=${idPaciente}`).pipe(
      map(respuesta => respuesta.data?.detalles_minuta ?? []),
      catchError(error => noEncontrado(error) ? of<DetalleMinuta[]>([]) : throwError(() => error))
    );
  }

  // Las minutas del paciente, con su id y su fecha, como en el selector de la web. Sin minutas, la API responde una lista vacía.
  obtenerFechas(idPaciente: number): Observable<FechaMinuta[]> {
    return this.http.get<RespuestaConDatos<FechaMinuta[]>>(`${this.ruta}/minutas_por_fecha/?pacienteId=${idPaciente}`).pipe(
      map(respuesta => respuesta.data ?? [])
    );
  }

  // Una minuta anterior, por su id, con los mismos campos que la actual. Si no es del paciente, la API responde 404 con
  // status 'error': queda como error.
  obtenerMinuta(idPaciente: number, idMinuta: number): Observable<DetalleMinuta[]> {
    return this.http.get<RespuestaConDatos<DetallesMinuta>>(
      `${this.ruta}/detalle_minuta_por_id_minuta?pacienteId=${idPaciente}&idMinuta=${idMinuta}`
    ).pipe(
      map(respuesta => respuesta.data?.detalles_minuta ?? [])
    );
  }

  // La base guarda la adecuación al guardar un tiempo de comida, contra el último requerimiento, y aquí se lee lo guardado.
  // Si no hay cálculo para ese requerimiento, la API responde 404 con el aviso de la base, que la web muestra: aquí también.
  obtenerAdecuacion(idPaciente: number): Observable<ResultadoAdecuacion> {
    return this.http.get<RespuestaConDatos<AdecuacionMinuta>>(`${this.ruta}/obtener_adecuacion_minuta?pacienteId=${idPaciente}`).pipe(
      map((respuesta): ResultadoAdecuacion => respuesta.data
        ? { adecuacion: respuesta.data, aviso: '' }
        : { adecuacion: null, aviso: SIN_ADECUACION }),
      catchError(error => noEncontrado(error)
        ? of<ResultadoAdecuacion>({ adecuacion: null, aviso: mensajeDeLaApi(error, SIN_ADECUACION) })
        : throwError(() => error))
    );
  }

}

// El 404 de la base, con status 'not_found': no hay minuta o no hay cálculo. Otro 404, como una ruta mal escrita, sigue como error.
function noEncontrado(error: unknown): boolean {
  if (!(error instanceof HttpErrorResponse) || error.status !== 404) {
    return false;
  }
  const cuerpo = error.error as { status?: unknown } | null;
  return cuerpo?.status === 'not_found';
}
