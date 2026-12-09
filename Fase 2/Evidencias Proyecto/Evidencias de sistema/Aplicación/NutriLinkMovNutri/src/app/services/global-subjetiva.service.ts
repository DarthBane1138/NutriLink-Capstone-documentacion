import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, map } from 'rxjs';
import { EncuestaEgs, RespuestasEgs, TipoEgs } from 'src/app/utils/global-subjetiva';
import { environment } from 'src/environments/environment';

type RespuestaGuardado = {
  status: string;
  mensaje?: string;
  encuesta: EncuestaEgs;
};

type RespuestaHistorial = {
  status: string;
  encuestas: EncuestaEgs[];
};

/** Los endpoints de la Encuesta Global Subjetiva: routes/nutricionista.js de la API (24 y 25). */
@Injectable({
  providedIn: 'root'
})
export class GlobalSubjetivaService {

  private ruta: string = `${environment.apiUrl}/api_nutrilink/nutricionista/encuesta_egs`;

  constructor(private http: HttpClient) { }

  // La base valida las respuestas y calcula el resultado. Si falta algo, la API responde 400 con el mensaje de la base,
  // por ejemplo «Indique el diagnóstico principal.». Devuelve la encuesta como quedó guardada.
  guardar(idPaciente: number, tipo: TipoEgs, respuestas: RespuestasEgs): Observable<EncuestaEgs> {
    return this.http.post<RespuestaGuardado>(`${this.ruta}/guardar`, { id_paciente: idPaciente, tipo, respuestas })
      .pipe(map(respuesta => respuesta.encuesta));
  }

  // Las encuestas del paciente, con todas sus respuestas, de la más reciente a la más antigua. Sin encuestas, la lista llega vacía.
  obtenerHistorial(idPaciente: number): Observable<EncuestaEgs[]> {
    return this.http.get<RespuestaHistorial>(`${this.ruta}/historial/${idPaciente}`)
      .pipe(map(respuesta => respuesta.encuestas ?? []));
  }

}
