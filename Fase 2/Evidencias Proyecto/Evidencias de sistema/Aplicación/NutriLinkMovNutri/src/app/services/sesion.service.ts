import { Injectable } from '@angular/core';
import { SecureStorage } from '@aparajita/capacitor-secure-storage';
import { SESION_DURACION_MINUTOS } from 'src/app/config/sesion.config';
import { errNL, logNL } from 'src/app/utils/log';
import { estaVigente, msRestantes } from 'src/app/utils/vigencia';

// Lo único que la app guarda en el teléfono, cifrado. Ningún dato clínico.
type Sesion = {
  token: string;
  id_nutricionista: number;
  inicio: number;
};

// Clave bajo la que se guarda la sesión en el almacenamiento seguro (Keystore en Android)
const CLAVE_SESION = 'sesion';

const DURACION_MS = SESION_DURACION_MINUTOS * 60 * 1000;

@Injectable({
  providedIn: 'root'
})
export class SesionService {

  // Copia en memoria: el interceptor lee el token en cada petición sin esperar al almacenamiento
  private sesion: Sesion | null = null;

  // Primero se persiste: si falla, el error llega al inicio de sesión y la memoria no queda a medias
  async guardarSesion(token: string, id_nutricionista: number) {
    const sesion: Sesion = { token, id_nutricionista, inicio: Date.now() };
    await SecureStorage.set(CLAVE_SESION, sesion);
    this.sesion = sesion;
    logNL('Sesión guardada');
  }

  // Se ejecuta una vez al iniciar la app (provideAppInitializer en app.module.ts).
  // No debe lanzar errores: si esta promesa se rechaza, la app no arranca.
  async cargarSesion() {
    try {
      const guardada = await SecureStorage.get(CLAVE_SESION);
      this.sesion = this.esSesion(guardada) ? guardada : null;

      if (this.sesion && !this.estaVigente()) {
        logNL('La sesión guardada ya venció');
        await this.cerrarSesion();
      }
    } catch (error) {
      // Datos que no se pueden descifrar, por ejemplo después de reinstalar la app
      errNL('No se pudo cargar la sesión guardada', error);
      await this.cerrarSesion();
    }
  }

  obtenerToken(): string | null {
    return this.sesion?.token ?? null;
  }

  obtenerIdNutricionista(): number {
    return this.sesion?.id_nutricionista ?? 0;
  }

  haySesion(): boolean {
    return !!this.sesion;
  }

  estaVigente(): boolean {
    return !!this.sesion && estaVigente(this.sesion.inicio, Date.now(), DURACION_MS);
  }

  msRestantes(): number {
    return this.sesion ? msRestantes(this.sesion.inicio, Date.now(), DURACION_MS) : 0;
  }

  obtenerFinDeSesion(): Date | null {
    return this.sesion ? new Date(this.sesion.inicio + DURACION_MS) : null;
  }

  // La memoria se limpia antes del await: las peticiones que fallen después ya no ven sesión
  async cerrarSesion() {
    this.sesion = null;
    logNL('Sesión cerrada');
    try {
      await SecureStorage.remove(CLAVE_SESION);
    } catch (error) {
      errNL('No se pudo borrar la sesión guardada', error);
    }
  }

  private esSesion(dato: unknown): dato is Sesion {
    const s = dato as Sesion | null;
    return !!s
      && typeof s.token === 'string'
      && typeof s.id_nutricionista === 'number'
      && typeof s.inicio === 'number';
  }

}
