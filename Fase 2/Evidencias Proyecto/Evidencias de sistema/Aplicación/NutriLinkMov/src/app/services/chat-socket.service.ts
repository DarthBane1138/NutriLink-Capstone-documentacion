import { Injectable } from '@angular/core';
import { Router } from '@angular/router';
import { Subject } from 'rxjs';
import { io, Socket } from 'socket.io-client';
import { environment } from 'src/environments/environment';
import { SesionService } from 'src/app/services/sesion.service';
import { logNL } from 'src/app/utils/log';

export type Mensaje = {
  id: number;
  id_nutricionista: number;
  id_paciente: number;
  emisor: 'nutricionista' | 'paciente';
  contenido: string;
  creado_en: string;
};

@Injectable({ providedIn: 'root' })
export class ChatSocketService {

  private socket: Socket | null = null;
  private tokenConectado: string | null = null;
  private salaActual: number | null = null;   // id del nutricionista del chat abierto

  // Cada mensaje que llega por el socket sale por aquí; las páginas se suscriben
  private mensajesSubject = new Subject<Mensaje>();
  mensajes$ = this.mensajesSubject.asObservable();

  constructor(private sesion: SesionService, private router: Router) { }

  // Crea la conexión si no existe. Si cambió la sesión (otro usuario), la recrea.
  private conectar(): Socket {
    const token = this.sesion.obtenerToken();
    if (this.socket && this.tokenConectado === token) return this.socket;

    this.desconectar();
    this.tokenConectado = token;
    const socket = io(environment.apiUrl, { auth: { token } });
    this.socket = socket;

    socket.on('connect', () => {
      logNL('Socket conectado');
      // Si la conexión se cayó y volvió, el servidor olvidó la sala: hay que reentrar
      if (this.salaActual !== null) this.unirse(this.salaActual);
    });

    socket.on('connect_error', async (err) => {
      console.error('PLF: socket rechazado:', err.message);
      if (err.message === 'Authentication error') {
        this.desconectar();
        if (this.sesion.haySesion()) {
          await this.sesion.cerrarSesion();
          this.router.navigate(['login'], { replaceUrl: true });
        }
      }
    });

    socket.on('mensaje_nuevo', (m: Mensaje) => this.mensajesSubject.next(m));
    return socket;
  }

  desconectar() {
    this.socket?.disconnect();
    this.socket = null;
    this.tokenConectado = null;
    this.salaActual = null;
  }

  async unirse(idNutricionista: number): Promise<boolean> {
    const socket = this.conectar();
    this.salaActual = idNutricionista;
    try {
      const r = await socket.timeout(8000).emitWithAck('unirse_chat', { idContraparte: idNutricionista });
      return !!r?.ok;
    } catch {
      return false;
    }
  }

  async enviar(contenido: string): Promise<{ ok: boolean; error?: string }> {
    const socket = this.conectar();
    try {
      return await socket.timeout(8000).emitWithAck('enviar_mensaje', { contenido });
    } catch {
      return { ok: false, error: 'Sin conexión con el servidor' };
    }
  }

  salir() {
    this.salaActual = null;
  }
}