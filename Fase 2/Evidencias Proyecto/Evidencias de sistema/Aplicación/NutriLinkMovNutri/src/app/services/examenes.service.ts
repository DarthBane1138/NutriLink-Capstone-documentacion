import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, map } from 'rxjs';
import { EXAMENES_POR_PAGINA, Examen, SubidaFirmada } from 'src/app/utils/examenes';
import { environment } from 'src/environments/environment';

export type TipoExamen = {
  id_tipo_examen: number;
  descripcion: string;
};

// Lo que entrega solicitar_subida: el examen ya registrado, pendiente, y la URL para subir el archivo
export type SolicitudSubida = {
  examen?: { uuid_examen?: string };
  subida?: SubidaFirmada;
};

export type RespuestaExamen = {
  status: string;
  mensaje?: string;
};

// La URL firmada de un archivo. Dura 5 minutos y es una credencial: no se registra ni se guarda.
export type DescargaExamen = {
  url: string;
  tipo_mime: string;
  nombre_original: string;
};

/** Los endpoints de los exámenes. El id del paciente va en la ruta, y la API revisa que esté vinculado. */
@Injectable({
  providedIn: 'root'
})
export class ExamenesService {

  private ruta: string = `${environment.apiUrl}/api_nutrilink/examen`;

  constructor(private http: HttpClient) { }

  // De a 50, como la web
  listar(idPaciente: number, desplazamiento: number): Observable<Examen[]> {
    return this.http.get<{ examenes: Examen[] }>(
      `${this.ruta}/listar/${idPaciente}?limite=${EXAMENES_POR_PAGINA}&desplazamiento=${desplazamiento}`
    ).pipe(map(respuesta => respuesta.examenes ?? []));
  }

  // El tipo es opcional al subir: si el catálogo no carga, igual se puede subir sin clasificar
  tipos(): Observable<TipoExamen[]> {
    return this.http.get<{ tipos: TipoExamen[] }>(`${this.ruta}/tipos`).pipe(map(respuesta => respuesta.tipos ?? []));
  }

  // Primer paso de la subida: registra el examen como pendiente
  solicitarSubida(idPaciente: number, cuerpo: Record<string, string | number>): Observable<SolicitudSubida> {
    return this.http.post<SolicitudSubida>(`${this.ruta}/solicitar_subida/${idPaciente}`, cuerpo);
  }

  // Último paso: la API revisa que el archivo esté y que su contenido sea PDF, JPG, PNG o WEBP.
  // Confirmar dos veces no es un error.
  confirmarSubida(idPaciente: number, uuid: string): Observable<RespuestaExamen> {
    return this.http.post<RespuestaExamen>(`${this.ruta}/confirmar_subida/${idPaciente}/${uuid}`, {});
  }

  // Borrado lógico: el examen deja de verse, pero la fila y el archivo se conservan
  eliminar(idPaciente: number, uuid: string): Observable<RespuestaExamen> {
    return this.http.delete<RespuestaExamen>(`${this.ruta}/eliminar/${idPaciente}/${uuid}`);
  }

  // Se pide cada vez que se abre el archivo: la anterior pudo vencer
  solicitarDescarga(idPaciente: number, uuid: string): Observable<DescargaExamen> {
    return this.http.get<{ descarga: DescargaExamen }>(`${this.ruta}/solicitar_descarga/${idPaciente}/${uuid}`).pipe(
      map(respuesta => {
        if (!respuesta.descarga?.url) {
          throw new Error('La API no devolvió el enlace del archivo.');
        }
        return respuesta.descarga;
      })
    );
  }

}
