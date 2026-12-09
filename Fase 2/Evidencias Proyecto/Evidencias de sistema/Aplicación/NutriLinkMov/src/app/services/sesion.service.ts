import { Injectable } from '@angular/core';
import { SecureStorage } from '@aparajita/capacitor-secure-storage';
import { logNL } from 'src/app/utils/log';

export type Sesion = {
  token: string;
  id_paciente: number;
  correo: string;
};

// Clave bajo la que se guarda la sesión en el almacenamiento seguro (Keystore en Android)
const CLAVE_SESION = 'sesion';

@Injectable({
  providedIn: 'root'
})
export class SesionService {

  // Copia en memoria: el interceptor lee el token en cada petición sin esperar al almacenamiento
  private sesion: Sesion | null = null;

  // Primero se persiste: si falla, el error llega al login y la memoria no queda a medias
  async guardarSesion(sesion: Sesion) {
    await SecureStorage.set(CLAVE_SESION, sesion);
    this.sesion = sesion;
    logNL('Sesión guardada: id_paciente=', sesion.id_paciente, 'correo=', sesion.correo);
  }

  // Se ejecuta una vez al iniciar la app (provideAppInitializer en app.module.ts).
  // No debe lanzar errores: si esta promesa se rechaza, la app no arranca.
  async cargarSesion() {
    try {
      const guardada = await SecureStorage.get(CLAVE_SESION);
      this.sesion = this.esSesion(guardada) ? guardada : null;

      if (this.sesion) {
        logNL('Sesión cargada: id_paciente=', this.sesion.id_paciente, 'correo=', this.sesion.correo);
      } else if (guardada === null) {
        logNL('Al iniciar no hay sesión guardada');
      } else {
        logNL('Sesión guardada con formato inválido, se ignora');
      }
    } catch (e) {
      // Datos que no se pueden descifrar (p. ej. un respaldo restaurado en otro teléfono)
      console.error('PLF: ERROR AL CARGAR SESIÓN:', e);
      await this.cerrarSesion();
    }
  }

  obtenerToken(): string | null {
    return this.sesion?.token ?? null;
  }

  obtenerIdPaciente(): number {
    return this.sesion?.id_paciente ?? 0;
  }

  obtenerCorreo(): string {
    return this.sesion?.correo ?? '';
  }

  haySesion(): boolean {
    return !!this.sesion?.token;
  }

  // La memoria se limpia antes del await: las peticiones que fallen después ya no ven sesión
  async cerrarSesion() {
    this.sesion = null;
    logNL('Sesión cerrada');
    try {
      await SecureStorage.remove(CLAVE_SESION);
    } catch (e) {
      console.error('PLF: ERROR AL BORRAR SESIÓN:', e);
    }
  }

  private esSesion(dato: unknown): dato is Sesion {
    const s = dato as Sesion | null;
    return !!s && typeof s.token === 'string' && typeof s.id_paciente === 'number';
  }

}
