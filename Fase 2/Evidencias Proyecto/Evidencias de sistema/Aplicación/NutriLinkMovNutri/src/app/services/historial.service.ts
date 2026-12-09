import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, catchError, map, of, tap, throwError } from 'rxjs';
import { CuerpoMaduracion, RegistroMaduracion } from 'src/app/utils/maduracion';
import { CatalogoMaterial, FilaCatalogo } from 'src/app/utils/material-consulta';
import { environment } from 'src/environments/environment';

// Los endpoints de cada catálogo del material de consulta
const RUTAS_CATALOGO: Record<CatalogoMaterial, string> = {
  vacunas: 'obtener_catalogo_vacuna',
  controles: 'obtener_catalogo_control_infantil',
  suplementos: 'obtener_catalogo_suplemento_etario',
  pnac: 'obtener_catalogo_pnac',
  reconstitucion: 'obtener_catalogo_reconstitucion',
  ganancia: 'obtener_catalogo_ganancia_gestacional',
  incrementos: 'obtener_incrementos_oms'
};

// Un registro del historial clínico, de una fecha. Trae los ids del factor y de la actividad, no sus descripciones.
export type RegistroHistorial = {
  fecha: string;   // 'YYYY-MM-DD'
  notas_varias: string | null;
  etapa_cambio_psicologico: string | null;
  medicamentos_actuales: string | null;
  id_factor_patologico: number | null;
  condicion_embarazo: string;   // 'S' o 'N'
  semana_gestacion: number | string | null;
  cirugias: string | null;
  vacunas: string | null;
  diuresis: string | null;
  digestion: string | null;
  apetito: string | null;
  formula_lactea: string | null;
  preferencias: string | null;
  tipo_alimentacion: string | null;
  usa_mamadera: boolean;
  reflujo: boolean;
  acidez: boolean;
  hinchazon: boolean;
  vomitos: boolean;
  nauseas: boolean;
  cefalea: boolean;
  mareos: boolean;
  tinnitus: boolean;
  calambres: boolean;
  ansiedad: boolean;
};

// La anamnesis social y los antecedentes. Están en el paciente, sin fecha.
export type Antecedentes = {
  ocupacion: string | null;
  horario_laboral: string | null;
  conviviente: string | null;
  antecedentes_morbidos: string | null;
  antecedentes_familiares: string | null;
};

export type FactorPatologico = {
  id_factor_patologico: number;
  descripcion: string;
  valor_factor: string;
};

export type CuerpoAntecedentes = {
  id_paciente: number;
  ocupacion: string;
  horario_laboral: string;
  conviviente: string;
  antecedentes_morbidos: string;
  antecedentes_familiares: string;
};

export type CuerpoPerfilClinico = {
  id_paciente: number;
  descripcion_factor: string;
  descripcion_naf: null;
  etapa_cambio_psicologico: string | null;
  medicamentos_actuales: string | null;
  notas_varias: string | null;
  condicion_embarazo: 'S' | 'N';
  semana_gestacion: number | null;
  cirugias: string;
  vacunas: string;
  diuresis: string;
  digestion: string;
  apetito: string;
  formula_lactea: string;
  preferencias: string;
  lactante: boolean;
  tipo_alimentacion: string | null;
  usa_mamadera: boolean;
  reflujo: boolean;
  acidez: boolean;
  hinchazon: boolean;
  vomitos: boolean;
  nauseas: boolean;
  cefalea: boolean;
  mareos: boolean;
  tinnitus: boolean;
  calambres: boolean;
  ansiedad: boolean;
};

// Sin fecha: es la lista vigente del paciente. La API no entrega ids.
export type AlimentoRechazado = {
  nombre_alimento: string;
  motivo_rechazo: string;
};

// Solo lo que usa el buscador: la API entrega además 19 columnas de nutrientes
export type Alimento = {
  id_alimento: number;
  nombre_alimento: string;
};

export type CuerpoRechazo = {
  pacienteId: number;
  alimentoId: number;
  motivoRechazo: string;
};

// Los antecedentes del recién nacido: uno por paciente, sin fecha.
// Las columnas numeric llegan como texto, por ejemplo '38.0'.
export type PerfilPediatrico = {
  edad_gestacional_sem: number | string | null;
  peso_nacimiento_g: number | null;
  talla_nacimiento_cm: number | string | null;
  pc_nacimiento_cm: number | string | null;
  talla_padre_cm: number | string | null;
  talla_madre_cm: number | string | null;
  tipo_parto: string | null;
  // Las clasificaciones que calcula la base al guardar el perfil, como códigos: 'pretermino', 'peg', 'bajo'.
  // Las muestra el perfil perinatal de antropometría; el historial no las usa.
  clasif_eg?: string | null;
  clasif_peso_nacimiento?: string | null;
  clasif_peso_eg?: string | null;
  subtipo_peg?: string | null;
  clasif_talla_rn?: string | null;
  clasif_pc_rn?: string | null;
  indice_ponderal?: number | string | null;
  rciu?: string | null;
};

export type CuerpoPerfilPediatrico = {
  pacienteId: number;
  edadGestacionalSem: number | null;
  pesoNacimientoG: number | null;
  tallaNacimientoCm: number | null;
  pcNacimientoCm: number | null;
  tallaPadreCm: number | null;
  tallaMadreCm: number | null;
  recienNacido: boolean;
  tipoParto: string;
};

export type RespuestaGuardado = {
  status: string;
  mensaje?: string;
  message?: string;
};

type RespuestaConDatos<T> = {
  status: string;
  data: T;
};

/** Los endpoints del historial clínico. */
@Injectable({
  providedIn: 'root'
})
export class HistorialService {

  private ruta: string = `${environment.apiUrl}/api_nutrilink`;

  // La lista de alimentos se pide una vez por sesión: puede ser larga y no cambia durante la consulta
  private alimentos: { idNutricionista: number; lista: Alimento[] } | null = null;

  // Los catálogos son iguales para todos los pacientes: cada uno se pide una vez mientras la app está abierta
  private catalogos = new Map<string, FilaCatalogo[]>();

  constructor(private http: HttpClient) { }

  // De la más reciente a la más antigua, como 'YYYY-MM-DD'
  obtenerFechas(idPaciente: number): Observable<string[]> {
    return this.http.get<RespuestaConDatos<string[]>>(`${this.ruta}/paciente/obtener_fechas_historial_clinico/${idPaciente}`)
      .pipe(map(respuesta => respuesta.data ?? []));
  }

  obtenerRegistro(idPaciente: number, fecha: string): Observable<RegistroHistorial> {
    return this.http.get<RespuestaConDatos<RegistroHistorial>>(`${this.ruta}/paciente/obtener_historial_clinico/${idPaciente}/${fecha}`)
      .pipe(map(respuesta => respuesta.data));
  }

  obtenerAntecedentes(idPaciente: number): Observable<Antecedentes> {
    return this.http.get<Antecedentes>(`${this.ruta}/paciente/antecedentes/${idPaciente}`);
  }

  obtenerFactoresPatologicos(): Observable<FactorPatologico[]> {
    return this.http.get<RespuestaConDatos<FactorPatologico[]>>(`${this.ruta}/requerimientos/obtener_factor_patologico`)
      .pipe(map(respuesta => respuesta.data ?? []));
  }

  // Reemplaza los cinco campos: el que no se envía queda vacío
  actualizarAntecedentes(cuerpo: CuerpoAntecedentes): Observable<RespuestaGuardado> {
    return this.http.patch<RespuestaGuardado>(`${this.ruta}/paciente/actualizar_info_antecedentes`, cuerpo);
  }

  // La fecha la pone la base: hoy, en hora de Chile. Si ya hay un registro de hoy, lo sobrescribe.
  actualizarPerfilClinico(cuerpo: CuerpoPerfilClinico): Observable<RespuestaGuardado> {
    return this.http.patch<RespuestaGuardado>(`${this.ruta}/paciente/actualizar_perfil_clinico`, cuerpo);
  }

  // Un paciente sin perfil recibe un 404: es lo normal antes del primer guardado
  obtenerPerfilPediatrico(idPaciente: number): Observable<PerfilPediatrico | null> {
    return this.http.get<RespuestaConDatos<PerfilPediatrico>>(`${this.ruta}/pediatria/obtener_perfil_pediatrico?pacienteId=${idPaciente}`).pipe(
      map(respuesta => respuesta.data ?? null),
      catchError(error => error instanceof HttpErrorResponse && error.status === 404 ? of(null) : throwError(() => error))
    );
  }

  // Reemplaza todas las medidas: la que llega vacía se borra. Las clasificaciones las calcula la base.
  guardarPerfilPediatrico(cuerpo: CuerpoPerfilPediatrico): Observable<RespuestaGuardado> {
    return this.http.post<RespuestaGuardado>(`${this.ruta}/pediatria/guardar_perfil_pediatrico`, cuerpo);
  }

  // De la más reciente a la más antigua
  obtenerMaduracion(idPaciente: number): Observable<RegistroMaduracion[]> {
    return this.http.get<RespuestaConDatos<RegistroMaduracion[]>>(`${this.ruta}/pediatria/obtener_maduracion_puberal?pacienteId=${idPaciente}`)
      .pipe(map(respuesta => respuesta.data ?? []));
  }

  // Si ya hay un registro de esa fecha, lo reemplaza. Devuelve lo guardado, con lo que calculó la base.
  guardarMaduracion(cuerpo: CuerpoMaduracion): Observable<RespuestaGuardado & { data?: RegistroMaduracion }> {
    return this.http.post<RespuestaGuardado & { data?: RegistroMaduracion }>(`${this.ruta}/pediatria/guardar_maduracion_puberal`, cuerpo);
  }

  // Los incrementos OMS se piden solo del sexo del paciente ('m' o 'f'). Un catálogo vacío no se carga desde la app:
  // la web lo hace con inicializar_catalogos_pediatria, que escribe en la base.
  obtenerCatalogo(catalogo: CatalogoMaterial, sexo: string | null): Observable<FilaCatalogo[]> {
    const filtro = catalogo === 'incrementos' && sexo ? `?sexo=${sexo.toLowerCase()}` : '';
    const ruta = `${RUTAS_CATALOGO[catalogo]}${filtro}`;
    const guardado = this.catalogos.get(ruta);
    if (guardado) {
      return of(guardado);
    }
    return this.http.get<RespuestaConDatos<FilaCatalogo[]>>(`${this.ruta}/pediatria/${ruta}`).pipe(
      map(respuesta => respuesta.data ?? []),
      tap(filas => this.catalogos.set(ruta, filas))
    );
  }

  // Ordenados por nombre
  obtenerRechazos(idPaciente: number): Observable<AlimentoRechazado[]> {
    return this.http.get<RespuestaConDatos<AlimentoRechazado[]>>(`${this.ruta}/minuta/obtener_alimentos_rechazados?pacienteId=${idPaciente}`)
      .pipe(map(respuesta => respuesta.data ?? []));
  }

  // Si el alimento ya estaba rechazado, solo cambia el motivo
  guardarRechazo(cuerpo: CuerpoRechazo): Observable<RespuestaGuardado> {
    return this.http.post<RespuestaGuardado>(`${this.ruta}/minuta/guardar_alimento_rechazo`, cuerpo);
  }

  // Los alimentos generales más los propios del nutricionista. La web usa /alimento/alimentos,
  // que trae también los alimentos propios de los demás nutricionistas.
  obtenerAlimentos(idNutricionista: number): Observable<Alimento[]> {
    if (this.alimentos?.idNutricionista === idNutricionista) {
      return of(this.alimentos.lista);
    }
    return this.http.get<RespuestaConDatos<Alimento[]>>(`${this.ruta}/alimento/alimentos/nutricionista/${idNutricionista}`).pipe(
      map(respuesta => (respuesta.data ?? []).map(({ id_alimento, nombre_alimento }) => ({ id_alimento, nombre_alimento }))),
      tap(lista => this.alimentos = { idNutricionista, lista })
    );
  }

}
