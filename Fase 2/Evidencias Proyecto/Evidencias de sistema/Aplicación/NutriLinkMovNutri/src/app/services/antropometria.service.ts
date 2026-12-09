import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, catchError, map, of, throwError } from 'rxjs';
import { CuerpoCurvas, CuerpoMedidas, DiagnosticosAdulto, RegistroAntropometria } from 'src/app/utils/antropometria';
import { DiagnosticoGuardado } from 'src/app/utils/requerimientos';
import { environment } from 'src/environments/environment';

// Lo que calcula la base para un menor de 18 en una fecha: puntajes z, clasificaciones y crecimiento.
// Las columnas numeric llegan como texto. diagnosticosPediatricos las convierte en la lista de la pantalla.
export type AntropometriaPediatrica = {
  fecha: string;
  referente: string | null;
  [campo: string]: unknown;
};

export type RespuestaAntropometria = {
  status: string;
  mensaje?: string;
};

type RespuestaConDatos<T> = {
  status: string;
  data: T;
};

/** Los endpoints de la antropometría. */
@Injectable({
  providedIn: 'root'
})
export class AntropometriaService {

  private ruta: string = `${environment.apiUrl}/api_nutrilink`;

  constructor(private http: HttpClient) { }

  // De la más reciente a la más antigua
  obtenerRegistros(idPaciente: number): Observable<RegistroAntropometria[]> {
    return this.http.get<RespuestaConDatos<{ registros: RegistroAntropometria[] }>>(`${this.ruta}/antropometria/obtener_antropometria?pacienteId=${idPaciente}`)
      .pipe(map(respuesta => respuesta.data?.registros ?? []));
  }

  // Sin cálculo de esa fecha, la API responde 404
  obtenerPediatrica(idPaciente: number, fecha: string): Observable<AntropometriaPediatrica | null> {
    return this.http.get<RespuestaConDatos<AntropometriaPediatrica>>(`${this.ruta}/pediatria/obtener_antropometria_pediatria?pacienteId=${idPaciente}&fecha=${fecha}`).pipe(
      map(respuesta => respuesta.data ?? null),
      catchError(error => error instanceof HttpErrorResponse && error.status === 404 ? of(null) : throwError(() => error))
    );
  }

  // Los de un adulto en una fecha. Sin cálculos de esa fecha, la API responde 200 con un mensaje, o 404.
  obtenerDiagnosticosAdulto(idPaciente: number, fecha: string): Observable<DiagnosticosAdulto | null> {
    return this.http.get<RespuestaConDatos<DiagnosticosAdulto & { mensaje?: string }>>(
      `${this.ruta}/antropometria/obtener_calculos_y_diagnosticos_antropometria?pacienteId=${idPaciente}&fecha=${fecha}`
    ).pipe(
      map(respuesta => respuesta.data && !respuesta.data.mensaje ? respuesta.data : null),
      catchError(error => error instanceof HttpErrorResponse && error.status === 404 ? of(null) : throwError(() => error))
    );
  }

  // Los diagnósticos que guardó la base en una fecha, con su id. El requerimiento de adulto busca ahí el de IMC.
  // Sin cálculos de esa fecha, la API responde 404.
  obtenerDiagnosticosDelDia(idPaciente: number, fecha: string): Observable<DiagnosticoGuardado[]> {
    return this.http.get<RespuestaConDatos<{ diagnosticos: DiagnosticoGuardado[] | null }>>(
      `${this.ruta}/antropometria/obtener_diagnosticos_antropometricos?pacienteId=${idPaciente}&fecha=${fecha}`
    ).pipe(
      map(respuesta => respuesta.data?.diagnosticos ?? []),
      catchError(error => error instanceof HttpErrorResponse && error.status === 404 ? of([]) : throwError(() => error))
    );
  }

  // Si ya hay medidas de esa fecha, las reemplaza todas. La base calcula los indicadores y sus diagnósticos.
  guardarMedidas(cuerpo: CuerpoMedidas): Observable<RespuestaAntropometria> {
    return this.http.post<RespuestaAntropometria>(`${this.ruta}/antropometria/guardar_calculo_antropometria`, cuerpo);
  }

  // Solo en menores de 18, después de guardar las medidas de esa fecha
  aplicarCurvas(cuerpo: CuerpoCurvas): Observable<RespuestaAntropometria> {
    return this.http.post<RespuestaAntropometria>(`${this.ruta}/pediatria/aplicar_antropometria_pediatria`, cuerpo);
  }

}
