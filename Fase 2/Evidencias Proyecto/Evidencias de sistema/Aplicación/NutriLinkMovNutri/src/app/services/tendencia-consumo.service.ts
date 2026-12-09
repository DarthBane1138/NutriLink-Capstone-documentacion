import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, map } from 'rxjs';
import {
  AlimentoEncuesta, CuerpoEncuesta, Dieta, FrecuenciaConsumo, ResultadoEncuesta, SesionEncuesta
} from 'src/app/utils/tendencia-consumo';
import { environment } from 'src/environments/environment';

type RespuestaPreguntas = {
  status: string;
  alimentos: AlimentoEncuesta[];
  frecuencias: FrecuenciaConsumo[];
};

type RespuestaGuardado = {
  status: string;
  mensaje?: string;
  id_sesion: number;
  puntaje: number;
  categoria: string;
  alertas?: string[];
};

type RespuestaHistorial = {
  status: string;
  sesiones: SesionEncuesta[];
};

// Las preguntas de una dieta: sus alimentos, ya ordenados, y la escala de frecuencias
export type PreguntasEncuesta = {
  alimentos: AlimentoEncuesta[];
  frecuencias: FrecuenciaConsumo[];
};

/** Los endpoints de la Encuesta de Tendencia de Consumo: routes/nutricionista.js de la API (21, 22 y 23). */
@Injectable({
  providedIn: 'root'
})
export class TendenciaConsumoService {

  private ruta: string = `${environment.apiUrl}/api_nutrilink/nutricionista/encuesta`;

  constructor(private http: HttpClient) { }

  // La dieta va como parámetro, no escrita en la ruta: el log de depuración registra solo la ruta
  obtenerPreguntas(dieta: Dieta): Observable<PreguntasEncuesta> {
    return this.http.get<RespuestaPreguntas>(`${this.ruta}/alimentos`, { params: { dieta } })
      .pipe(map(respuesta => ({ alimentos: respuesta.alimentos ?? [], frecuencias: respuesta.frecuencias ?? [] })));
  }

  // La API guarda la encuesta y después calcula el puntaje, la categoría y las alertas
  guardar(cuerpo: CuerpoEncuesta): Observable<ResultadoEncuesta> {
    return this.http.post<RespuestaGuardado>(`${this.ruta}/guardar`, cuerpo).pipe(
      map(respuesta => ({ puntaje: Number(respuesta.puntaje), categoria: respuesta.categoria, alertas: respuesta.alertas ?? [] }))
    );
  }

  // Las encuestas del paciente, de la más reciente a la más antigua. Sin encuestas, la lista llega vacía.
  obtenerHistorial(idPaciente: number): Observable<SesionEncuesta[]> {
    return this.http.get<RespuestaHistorial>(`${this.ruta}/historial/${idPaciente}`)
      .pipe(map(respuesta => respuesta.sesiones ?? []));
  }

}
