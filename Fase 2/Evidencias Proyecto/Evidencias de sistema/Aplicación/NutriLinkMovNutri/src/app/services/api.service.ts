import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, map } from 'rxjs';
import { environment } from 'src/environments/environment';

export type RespuestaLogin = {
  status: string;
  mensaje: string;
  id_nutricionista: number;
  token: string;
  rol: string;
};

// Solo lo que usa la app. La respuesta trae más campos, entre ellos la contraseña cifrada.
export type PerfilNutricionista = {
  rut_nutricionista: string;
  dv: string;
  primer_nombre: string;
  segundo_nombre: string | null;
  apellido_paterno: string;
  apellido_materno: string | null;
  fecha_nacimiento: string | null;
  correo: string;
  telefono: string | null;
  foto_base64?: string;
};

// Solo lo que usa la lista. La respuesta trae además fecha de nacimiento, sexo y teléfono.
export type PacienteDeLista = {
  id_paciente: number;
  primer_nombre: string;
  segundo_nombre: string | null;
  apellido_paterno: string;
  apellido_materno: string | null;
  rut_paciente: string;
  dv: string;
  correo: string | null;
};

// La ficha. fechanac llega como texto 'YYYY-MM-DD'
export type PacienteFicha = {
  id_paciente: number;
  rut_paciente: string;
  dv: string;
  primer_nombre: string;
  segundo_nombre: string | null;
  apellido_paterno: string;
  apellido_materno: string | null;
  correo: string | null;
  telefono: string | null;
  fechanac: string | null;
  sexo: string | null;
};

// Una cita de la agenda. No tiene id propio: la identifican paciente, nutricionista y fecha y hora
export type CitaNutricionista = {
  fecha: string;   // '2026-11-02T00:00:00.000Z': la API convierte el date de la base en fecha y hora
  hora: string;    // '15:00:00'
  primer_nombre: string | null;
  apellido_paterno: string | null;
  estado: string;
  id_paciente: number;
  nombre_centro: string;
};

type RespuestaCitas = {
  status: string;
  citas: CitaNutricionista[];
};

type RespuestaPacientes = {
  status: string;
  mensaje: string;
  data: PacienteDeLista[];
};

@Injectable({
  providedIn: 'root'
})
export class ApiService {

  // Se define en src/environments (environment.ts en desarrollo, environment.prod.ts en el build)
  private ruta: string = `${environment.apiUrl}/api_nutrilink`;

  constructor(private http: HttpClient) { }

  iniciarSesion(correo: string, contrasena: string): Observable<RespuestaLogin> {
    return this.http.post<RespuestaLogin>(`${this.ruta}/nutricionista/login`, { correo, contrasena });
  }

  obtenerPerfil(idNutricionista: number): Observable<PerfilNutricionista> {
    return this.http.get<PerfilNutricionista>(`${this.ruta}/nutricionista/obtener_nutricionista_mas_especialidades/${idNutricionista}`);
  }

  // Los pacientes que tienen al menos una cita con el nutricionista
  obtenerPacientes(idNutricionista: number): Observable<PacienteDeLista[]> {
    return this.http.get<RespuestaPacientes>(`${this.ruta}/nutricionista/obtener_pacientes_nutricionista/${idNutricionista}`)
      .pipe(map(respuesta => respuesta.data ?? []));
  }

  // Desde hoy hasta 30 días más, según la hora de Chile
  obtenerCitas(idNutricionista: number): Observable<CitaNutricionista[]> {
    return this.http.get<RespuestaCitas>(`${this.ruta}/agenda/citas_nutricionista/${idNutricionista}`)
      .pipe(map(respuesta => respuesta.citas ?? []));
  }

  obtenerPaciente(idPaciente: number): Observable<PacienteFicha> {
    return this.http.get<PacienteFicha>(`${this.ruta}/paciente/perfil/${idPaciente}`);
  }

}
