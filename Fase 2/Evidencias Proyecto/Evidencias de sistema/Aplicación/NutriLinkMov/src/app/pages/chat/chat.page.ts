import { Component, OnDestroy  } from '@angular/core';
import { DomSanitizer, SafeUrl } from '@angular/platform-browser';
import { Router } from '@angular/router';
import { ViewWillEnter } from '@ionic/angular';
import { lastValueFrom } from 'rxjs';
import { ApiService } from 'src/app/services/api.service';
import { SesionService } from 'src/app/services/sesion.service';

type NutriChat = {
  id_nutricionista: number;
  nombre: string;
  iniciales: string;
  fotoUrl: SafeUrl | null;
  ultimoMensaje: string | null;
  ultimaFecha: string | null;
};

@Component({
  selector: 'app-chat',
  templateUrl: './chat.page.html',
  styleUrls: ['./chat.page.scss'],
  standalone: false
})

export class ChatPage implements ViewWillEnter, OnDestroy {

  nutris: NutriChat[] = [];
  cargando = true;
  error = false;

  constructor(
  private api: ApiService,
  private sesion: SesionService,
  private router: Router,
  private sanitizer: DomSanitizer
  ) { }

  // Ionic mantiene las páginas en memoria con ngOnInit corre una sola vez
  // ionViewWillEnter corre cada vez que se vuelve a la pantalla
  ionViewWillEnter() {
    this.cargar();
  }

  async cargar() {
    this.liberarFotos();
    this.cargando = true;
    this.error = false;
    try {
      const [lista, conversaciones] = await Promise.all([
        lastValueFrom(this.api.obtenerNutrisId(this.sesion.obtenerIdPaciente())),
        lastValueFrom(this.api.obtenerConversacionesChat()).catch(() => [] as any[])
      ]);

      const ultimos = new Map<number, any>(
        conversaciones.map(c => [c.id_nutricionista, c] as [number, any])
      );

      this.nutris = lista.map(n => {
        const u = ultimos.get(n.id_nutricionista);
        return {
          id_nutricionista: n.id_nutricionista,
          nombre: `${n.primer_nombre} ${n.apellido_materno}`.trim(),
          iniciales: ((n.primer_nombre?.[0] ?? '') + (n.apellido_materno?.[0] ?? '')).toUpperCase(),
          fotoUrl: null,
          ultimoMensaje: u
            ? (u.ultimo_emisor === 'paciente' ? 'Tú: ' : '')
              + (u.ultimo_mensaje === '[[VIDEOLLAMADA]]' ? '📹 Videollamada' : u.ultimo_mensaje)
            : null,
          ultimaFecha: u?.ultima_fecha ?? null
        };
      }).sort((a, b) => {
        // Mensaje reciente más arriba; si no hay mensaje, orden alfabético
        if (a.ultimaFecha && b.ultimaFecha) return Date.parse(b.ultimaFecha) - Date.parse(a.ultimaFecha);
        if (a.ultimaFecha) return -1;
        if (b.ultimaFecha) return 1;
        return a.nombre.localeCompare(b.nombre);
      });

      this.cargarFotos();
    } catch (e) {
      console.error('PLF Error al cargar nutricionistas del chat:', e);
      this.error = true;
    } finally {
      this.cargando = false;
    }
  }

  private urlsFotos: string[] = [];

  private cargarFotos() {
    this.nutris.forEach(async (n) => {
      try {
        const blob = await lastValueFrom(this.api.obtenerFotoNutricionista(n.id_nutricionista));
        if (blob && blob.size > 0) {
          const url = URL.createObjectURL(blob);
          this.urlsFotos.push(url);
          n.fotoUrl = this.sanitizer.bypassSecurityTrustUrl(url);
        }
      } catch {
        // Sin foto: se quedan las iniciales
      }
    });
  }

  // Cada URL temporal ocupa memoria hasta que se libera
  private liberarFotos() {
    this.urlsFotos.forEach(u => URL.revokeObjectURL(u));
    this.urlsFotos = [];
  }

  ngOnDestroy() {
    this.liberarFotos();
  }

  abrir(n: { id_nutricionista: number; nombre: string }) {
    // El nombre viaja en el "state" para que el título de la conversación salga al instante
    this.router.navigate(['chat', n.id_nutricionista], { state: { nombre: n.nombre } });
  }

  fechaCorta(iso: string): string {
    const f = new Date(iso);
    const hoy = new Date();
    const ayer = new Date();
    ayer.setDate(hoy.getDate() - 1);
    if (f.toDateString() === hoy.toDateString()) {
      return f.toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' });
    }
    if (f.toDateString() === ayer.toDateString()) return 'Ayer';
    return f.toLocaleDateString('es-CL', { day: '2-digit', month: '2-digit' });
  }
}