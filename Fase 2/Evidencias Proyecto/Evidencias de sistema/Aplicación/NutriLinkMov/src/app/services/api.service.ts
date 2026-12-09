import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, catchError, map, of } from 'rxjs';
import { environment } from 'src/environments/environment';

@Injectable({
  providedIn: 'root'
})
export class ApiService {

  // Se define en src/environments (environment.ts en desarrollo, environment.prod.ts en el build)
  ruta: string = environment.apiUrl;

  constructor(private http: HttpClient) { }

  loginUsuario(correo: string, contrasena: string) {
    let objeto: any = {};
    objeto.correo = correo;
    objeto.contrasena = contrasena;

    return this.http.post(this.ruta + "/api_nutrilink/paciente/login", objeto);
  }

  obtencionNutricionistas() {
    return this.http.get(this.ruta + "/api_nutrilink/nutricionista/obtener_todos");
  }

  obtenerPaciente(id_paciente: number) {
    return this.http.get(this.ruta + `/api_nutrilink/paciente/obtener_paciente_citas/${id_paciente}`);
  }

  obtenerNutrisId(id_paciente: number) {
    return this.http.get<any[]>(this.ruta + `/api_nutrilink/paciente/obtener_vinculo_paciente_nutri/${id_paciente}`);
  }

  modificarNombrePaciente(
    id_paciente: number,
    primer_nombre: string,
    segundo_nombre: string,
    apellido_paterno: string,
    apellido_materno: string
  ) {
    let objeto: any = {
      id_paciente,
      primer_nombre,
      segundo_nombre,
      apellido_paterno,
      apellido_materno
    };

    return this.http.patch(this.ruta + "/api_nutrilink/paciente/modificar", objeto);
  }

  modificarSexoPaciente(id_paciente: number, sexo: string) {
    let objeto: any = {
      id_paciente,
      sexo
    };

    return this.http.patch(this.ruta + "/api_nutrilink/paciente/modificar", objeto);
  }

  modificarTelefonoPaciente(id_paciente: number, telefono: string) {
    let objeto: any = {
      id_paciente,
      telefono
    };

    return this.http.patch(this.ruta + "/api_nutrilink/paciente/modificar", objeto);
  }

  cambiarContrasenaPaciente(
    id_paciente: number,
    contrasena_actual: string,
    contrasena_nueva: string
  ) {
    const objeto = {
      id_paciente,
      contrasena_actual,
      contrasena_nueva
    };

    return this.http.patch(this.ruta + "/api_nutrilink/paciente/modificar_contrasena", objeto);
  }

  // Devuelve siempre un arreglo: [] si el nutricionista no tiene especialidades o si la llamada falla
  obtenerEspecialidadesNutricionista(id_nutricionista: number): Observable<any[]> {
    return this.http.get(this.ruta + `/api_nutrilink/nutricionista/obtener_nutricionista_especialidades/${id_nutricionista}`).pipe(
      map((respuesta: any): any[] => {
        if (Array.isArray(respuesta)) {
          return respuesta;
        }
        // Sin especialidades el servidor responde { mensaje }; cualquier otra respuesta se avisa
        if (!(respuesta && typeof respuesta === 'object' && 'mensaje' in respuesta)) {
          console.warn(`PLF: Respuesta inesperada para nutricionista ${id_nutricionista}:`, respuesta);
        }
        return [];
      }),
      catchError(error => {
        console.error('PLF Error al obtener especialidades del nutricionista:', error);
        return of([]);
      })
    );
  }

  obtenerAntropometria(id_paciente: number) {
    return this.http.get(`${this.ruta}/api_nutrilink/paciente/obtener_antropometria/${id_paciente}`);
  }

  obtenerCalculosAntropometricos(id_paciente: number, fecha: string): Observable<any> {
    const params = new HttpParams()
      .set('pacienteId', id_paciente.toString())
      .set('fecha', fecha);

    return this.http.get(this.ruta + `/api_nutrilink/antropometria/obtener_calculos_antropometricos`, { params });
  }

  obtenerDiagnosticosAntropometricos(id_paciente: number, fecha: string): Observable<any> {
    const params = new HttpParams()
      .set('pacienteId', id_paciente.toString())
      .set('fecha', fecha);

    return this.http.get(this.ruta + '/api_nutrilink/antropometria/obtener_diagnosticos_antropometricos', { params });
  }

  obtenerDisponibilidadNutricionista(id_nutricionista: number): Observable<any> {
    return this.http.get(`${this.ruta}/api_nutrilink/agenda/disponibilidad_nutricionista/${id_nutricionista}`);
  }

  solicitarCita(
    id_paciente: number,
    id_disponibilidad: number,
    id_centro: number,
    motivo_consulta: string
  ): Observable<any> {
    const body = {
      id_paciente,
      id_disponibilidad,
      id_centro,
      motivo_consulta
    };

    return this.http.post(`${this.ruta}/api_nutrilink/agenda/paciente_solicitar_cita`, body);
  }

  obtenerCitasPaciente(id_paciente: number): Observable<any> {
    return this.http.get(`${this.ruta}/api_nutrilink/agenda/citas_paciente/${id_paciente}`);
  }

  cancelarCitaPaciente(id_paciente: number, id_nutricionista: number, fecha_hora: string): Observable<any> {
    const body = { id_paciente, id_nutricionista, fecha_hora };
    return this.http.patch(`${this.ruta}/api_nutrilink/agenda/cancelar_cita_paciente`, body);
  }

  confirmarNotificacionCancelacion(
    id_paciente: number,
    id_nutricionista: number,
    fecha_hora: string,
    rol: string
  ): Observable<any> {
    const body = {
      id_paciente,
      id_nutricionista,
      fecha_hora,
      rol
    };

    return this.http.patch(`${this.ruta}/api_nutrilink/agenda/confirmar_notificacion_cancelacion`, body);
  }

  obtenerFechasMinutas(id_paciente: number): Observable<any> {
    const params = new HttpParams().set('pacienteId', id_paciente.toString());
    return this.http.get(`${this.ruta}/api_nutrilink/minuta/minutas_por_fecha/`, { params });
  }

  obtenerMinutaPorPaciente(pacienteId: number, idMinuta: number): Observable<any> {
    const params = new HttpParams()
      .set('pacienteId', pacienteId.toString())
      .set('idMinuta', idMinuta.toString());

    return this.http.get(`${this.ruta}/api_nutrilink/minuta/obtener_minuta`, { params });
  }

  eliminarCuentaPaciente(correo: string, contrasena: string): Observable<any> {
    const body = { correo, contrasena };
    return this.http.post(`${this.ruta}/api_nutrilink/paciente/eliminar_paciente`, body);
  }

  obtenerFotoNutricionista(id_nutricionista: number): Observable<Blob> {
    const url = `${this.ruta}/api_nutrilink/nutricionista/foto_nutricionista/${id_nutricionista}`;
    return this.http.get(url, { responseType: 'blob' });
  }

  // Exámenes (lector de exámenes). El archivo no pasa por la API: se sube y se descarga directo
  // con las URL firmadas que entregan solicitar_subida y solicitar_descarga. Esas URL son
  // credenciales: no se registran ni se muestran.

  obtenerTiposExamen(): Observable<any> {
    return this.http.get(`${this.ruta}/api_nutrilink/examen/tipos`);
  }

  // 200 es el máximo de la API: un paciente no llega a tantos exámenes, así que no hay paginación
  listarExamenes(id_paciente: number): Observable<any> {
    const params = new HttpParams().set('limite', '200');
    return this.http.get(`${this.ruta}/api_nutrilink/examen/listar/${id_paciente}`, { params });
  }

  solicitarSubidaExamen(id_paciente: number, datos: object): Observable<any> {
    return this.http.post(`${this.ruta}/api_nutrilink/examen/solicitar_subida/${id_paciente}`, datos);
  }

  confirmarSubidaExamen(id_paciente: number, uuid_examen: string): Observable<any> {
    return this.http.post(`${this.ruta}/api_nutrilink/examen/confirmar_subida/${id_paciente}/${uuid_examen}`, {});
  }

  solicitarDescargaExamen(id_paciente: number, uuid_examen: string): Observable<any> {
    return this.http.get(`${this.ruta}/api_nutrilink/examen/solicitar_descarga/${id_paciente}/${uuid_examen}`);
  }

  // Solo quien subió el examen puede eliminarlo: la página ofrece el botón solo en los del paciente
  eliminarExamen(id_paciente: number, uuid_examen: string): Observable<any> {
    return this.http.delete(`${this.ruta}/api_nutrilink/examen/eliminar/${id_paciente}/${uuid_examen}`);
  }

  // Estado de la lectura y motivo (ultimo_error). La respuesta trae también el Markdown, que la app no muestra
  obtenerEstadoLecturaExamen(id_paciente: number, uuid_examen: string): Observable<any> {
    return this.http.get(`${this.ruta}/api_nutrilink/examen/markdown/${id_paciente}/${uuid_examen}`);
  }

  obtenerHistorialChat(id_nutricionista: number): Observable<any[]> {
  return this.http.get<any[]>(`${this.ruta}/api_nutrilink/chat/${id_nutricionista}`);
  }

  obtenerConversacionesChat(): Observable<any[]> {
  return this.http.get<any[]>(`${this.ruta}/api_nutrilink/chat`);
  }

  obtenerAccesoVideollamada(id_nutricionista: number): Observable<{ url: string; token: string; sala: string }> {
  return this.http.post<{ url: string; token: string; sala: string }>(
    `${this.ruta}/api_nutrilink/videollamada/${id_nutricionista}`,
    {}
    );
  }
}
