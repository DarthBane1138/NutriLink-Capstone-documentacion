import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, catchError, map, of, tap, throwError } from 'rxjs';
import {
  CalculoPediatrico, CuerpoCalculosPediatria, CuerpoFormula, PrescripcionFormula
} from 'src/app/utils/requerimiento-pediatrico';
import { CuerpoRequerimientos, RequerimientoGuardado } from 'src/app/utils/requerimientos';
import { environment } from 'src/environments/environment';

// Un nivel del catálogo de actividad física. valor_naf es numeric: llega como texto, por ejemplo '1.55'.
export type NivelActividad = {
  id_actividad_fisica: number;
  descripcion: string;
  valor_naf: number | string | null;
};

// El nivel del paciente. Sin nivel, los tres llegan null.
export type ActividadPaciente = {
  id_actividad_fisica: number | null;
  descripcion: string | null;
  valor_naf: number | string | null;
};

// El factor patológico del paciente, que se elige en el historial clínico. Sin factor, los dos llegan null.
export type FactorDelPaciente = {
  descripcion: string | null;
  valor_factor: number | string | null;
};

export type RespuestaRequerimientos = {
  status: string;
  mensaje?: string;
};

type RespuestaConDatos<T> = {
  status: string;
  data: T;
};

// Lo que responde la pediatría al guardar: la fila guardada, con lo que calculó la base
export type RespuestaCalculoPediatrico = RespuestaRequerimientos & { data?: CalculoPediatrico };
export type RespuestaFormula = RespuestaRequerimientos & { volumenDiaMl?: number | null; data?: PrescripcionFormula };

/** Los endpoints de la página de requerimientos. */
@Injectable({
  providedIn: 'root'
})
export class RequerimientosService {

  private ruta: string = `${environment.apiUrl}/api_nutrilink`;

  // El catálogo es el mismo para todos los pacientes: se pide una vez mientras la app está abierta
  private niveles: NivelActividad[] | null = null;

  constructor(private http: HttpClient) { }

  // La API entrega la lista sola, sin {status, data}
  obtenerNiveles(): Observable<NivelActividad[]> {
    if (this.niveles) {
      return of(this.niveles);
    }
    return this.http.get<NivelActividad[]>(`${this.ruta}/paciente/niveles_actividad_fisica`)
      .pipe(tap(niveles => this.niveles = niveles ?? []));
  }

  // La fila sola, sin {status, data}
  obtenerActividad(idPaciente: number): Observable<ActividadPaciente> {
    return this.http.get<ActividadPaciente>(`${this.ruta}/paciente/obtener_actividad_fisica/${idPaciente}`);
  }

  // Como la web: se envía el nombre del nivel, y la base lo busca sin distinguir mayúsculas. Con null, lo quita.
  guardarActividad(idPaciente: number, descripcion: string | null): Observable<RespuestaRequerimientos> {
    return this.http.patch<RespuestaRequerimientos>(`${this.ruta}/paciente/actualizar_actividad_fisica`, {
      id_paciente: idPaciente,
      descripcion_naf: descripcion
    });
  }

  // La fila sola, sin {status, data}. La web lo revisa antes de calcular el requerimiento de adulto.
  obtenerFactorDelPaciente(idPaciente: number): Observable<FactorDelPaciente> {
    return this.http.get<FactorDelPaciente>(`${this.ruta}/paciente/obtener_factor_patologico/${idPaciente}`);
  }

  // La base usa las medidas de hoy y, si ya hay un requerimiento de hoy, lo reemplaza
  guardarRequerimientos(cuerpo: CuerpoRequerimientos): Observable<RespuestaRequerimientos> {
    return this.http.post<RespuestaRequerimientos>(`${this.ruta}/requerimientos/guardar_requerimientos`, cuerpo);
  }

  // El más reciente, lo haya guardado el cálculo de adulto, el pediátrico o el renal. Sin ninguno, la API responde 404.
  obtenerRequerimientos(idPaciente: number): Observable<RequerimientoGuardado | null> {
    return this.http.get<RespuestaConDatos<RequerimientoGuardado>>(`${this.ruta}/requerimientos/obtener_requerimientos?pacienteId=${idPaciente}`).pipe(
      map(respuesta => respuesta.data ?? null),
      catchError(error => error instanceof HttpErrorResponse && error.status === 404 ? of(null) : throwError(() => error))
    );
  }

  // El cálculo pediátrico de esa fecha. Sin cálculo, la API responde 404.
  obtenerCalculosPediatria(idPaciente: number, fecha: string): Observable<CalculoPediatrico | null> {
    return this.http.get<RespuestaConDatos<CalculoPediatrico>>(`${this.ruta}/pediatria/obtener_calculos_pediatria?pacienteId=${idPaciente}&fecha=${fecha}`).pipe(
      map(respuesta => respuesta.data ?? null),
      catchError(error => error instanceof HttpErrorResponse && error.status === 404 ? of(null) : throwError(() => error))
    );
  }

  // Necesita las medidas de esa fecha. Reemplaza el cálculo y el requerimiento de esa fecha.
  guardarCalculosPediatria(cuerpo: CuerpoCalculosPediatria): Observable<RespuestaCalculoPediatrico> {
    return this.http.post<RespuestaCalculoPediatrico>(`${this.ruta}/pediatria/guardar_calculos_pediatria`, cuerpo);
  }

  // La fórmula de esa fecha. Sin fórmula, la API responde 404.
  obtenerFormula(idPaciente: number, fecha: string): Observable<PrescripcionFormula | null> {
    return this.http.get<RespuestaConDatos<PrescripcionFormula>>(`${this.ruta}/pediatria/obtener_prescripcion_formula?pacienteId=${idPaciente}&fecha=${fecha}`).pipe(
      map(respuesta => respuesta.data ?? null),
      catchError(error => error instanceof HttpErrorResponse && error.status === 404 ? of(null) : throwError(() => error))
    );
  }

  // Necesita el cálculo pediátrico de esa fecha: la base saca el volumen de su requerimiento
  guardarFormula(cuerpo: CuerpoFormula): Observable<RespuestaFormula> {
    return this.http.post<RespuestaFormula>(`${this.ruta}/pediatria/guardar_prescripcion_formula`, cuerpo);
  }

}
