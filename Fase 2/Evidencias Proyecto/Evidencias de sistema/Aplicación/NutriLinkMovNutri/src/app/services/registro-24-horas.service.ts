import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, catchError, map, of, tap, throwError } from 'rxjs';
import {
  AlimentoRegistro, CuerpoDetalle, DetalleGuardado, FechaRegistro, ResumenRegistro, TiempoComida
} from 'src/app/utils/registro-24-horas';
import { environment } from 'src/environments/environment';

type RespuestaConDatos<T> = {
  status: string;
  data: T;
};

// Los alimentos y las notas de un registro. Sin registro en esa fecha, la API responde lo mismo, vacío.
export type DetalleRegistro = {
  notas: string | null;
  detalles: DetalleGuardado[];
};

// Al guardar, la base devuelve también el id del registro de hoy
export type RespuestaRegistro = {
  status: string;
  mensaje?: string;
  id_dieta_previa?: number;
};

/** Los endpoints del Registro de 24 horas: routes/dieta.js de la API, más los tiempos de comida y los alimentos. */
@Injectable({
  providedIn: 'root'
})
export class Registro24HorasService {

  private raiz: string = `${environment.apiUrl}/api_nutrilink`;
  private ruta: string = `${this.raiz}/dieta`;

  // Los catálogos se piden una vez mientras la app está abierta: no cambian durante la consulta
  private tiempos: TiempoComida[] | null = null;
  private alimentos: { idNutricionista: number; lista: AlimentoRegistro[] } | null = null;

  constructor(private http: HttpClient) { }

  // De la más reciente a la más antigua. Sin registros, la lista llega vacía.
  obtenerFechas(idPaciente: number): Observable<FechaRegistro[]> {
    return this.http.get<RespuestaConDatos<FechaRegistro[]>>(`${this.ruta}/registros_dieta_por_fecha?pacienteId=${idPaciente}`)
      .pipe(map(respuesta => respuesta.data ?? []));
  }

  // Lo consumido, el requerimiento y la adecuación de un registro. Si la base no puede armarlo, la API responde 404.
  obtenerResumen(idPaciente: number, idDieta: number): Observable<ResumenRegistro | null> {
    return this.http.get<RespuestaConDatos<ResumenRegistro>>(`${this.ruta}/obtener_resumen_nutricional_por_id_dieta?pacienteId=${idPaciente}&idDieta=${idDieta}`).pipe(
      map(respuesta => respuesta.data ?? null),
      catchError(error => error instanceof HttpErrorResponse && error.status === 404 ? of(null) : throwError(() => error))
    );
  }

  // El de la web (registro-dietario.js:84). La API entrega la lista sola, sin {status, data}, y sin orden.
  obtenerTiempos(): Observable<TiempoComida[]> {
    if (this.tiempos) {
      return of(this.tiempos);
    }
    return this.http.get<TiempoComida[]>(`${this.raiz}/minuta/obtener_tiempos_comida_con_id`).pipe(
      map(tiempos => [...(tiempos ?? [])].sort((a, b) => a.id_tiempo_comida - b.id_tiempo_comida)),
      tap(tiempos => this.tiempos = tiempos)
    );
  }

  // Los generales más los propios del nutricionista, como en «Alimentos rechazados», pero con sus nutrientes.
  // La web usa /alimento/alimentos, que trae también los propios de los demás nutricionistas.
  obtenerAlimentos(idNutricionista: number): Observable<AlimentoRegistro[]> {
    if (this.alimentos?.idNutricionista === idNutricionista) {
      return of(this.alimentos.lista);
    }
    const orden = new Intl.Collator('es');
    return this.http.get<RespuestaConDatos<AlimentoRegistro[]>>(`${this.raiz}/alimento/alimentos/nutricionista/${idNutricionista}`).pipe(
      map(respuesta => [...(respuesta.data ?? [])].sort((a, b) => orden.compare(a.nombre_alimento, b.nombre_alimento))),
      tap(lista => this.alimentos = { idNutricionista, lista })
    );
  }

  // Los alimentos de un registro y sus notas
  obtenerDetalle(idPaciente: number, fecha: string): Observable<DetalleRegistro> {
    return this.http.get<RespuestaConDatos<DetalleRegistro | null>>(`${this.ruta}/detalles_dieta?pacienteId=${idPaciente}&fecha=${fecha}`)
      .pipe(map(respuesta => ({ notas: respuesta.data?.notas ?? null, detalles: respuesta.data?.detalles ?? [] })));
  }

  // Guarda un alimento en el registro de hoy, que la base crea si no existe. Si ya estaba en ese tiempo de comida,
  // cambia sus porciones y su hora. Después la base recalcula los totales y la adecuación, y guarda las notas.
  guardarDetalle(cuerpo: CuerpoDetalle): Observable<RespuestaRegistro> {
    return this.http.post<RespuestaRegistro>(`${this.ruta}/guardar_detalle_dieta`, cuerpo);
  }

  // Los dos borrados de la web. La API borra en el registro más reciente, que la página usa solo si es el de hoy.
  // Después la base recalcula el registro de hoy y le borra las notas: la página las vuelve a enviar con los alimentos.
  borrarAlimento(idPaciente: number, idTiempo: number, idAlimento: number): Observable<RespuestaRegistro> {
    return this.http.delete<RespuestaRegistro>(
      `${this.ruta}/borrar_alimento_detalle_dieta?pacienteId=${idPaciente}&alimentoId=${idAlimento}&tiempoComidaId=${idTiempo}`);
  }

  // Todos los alimentos de un tiempo de comida
  borrarTiempo(idPaciente: number, idTiempo: number): Observable<RespuestaRegistro> {
    return this.http.delete<RespuestaRegistro>(`${this.ruta}/borrar_detalle_tiempo_comida?pacienteId=${idPaciente}&tiempoComidaId=${idTiempo}`);
  }

}
