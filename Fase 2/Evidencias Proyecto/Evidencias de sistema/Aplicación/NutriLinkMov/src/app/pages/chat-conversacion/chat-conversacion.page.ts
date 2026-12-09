import { Component, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { IonContent, ToastController } from '@ionic/angular';
import { Subscription } from 'rxjs';
import { ApiService } from 'src/app/services/api.service';
import { ChatSocketService, Mensaje } from 'src/app/services/chat-socket.service';

@Component({
  selector: 'app-chat-conversacion',
  templateUrl: './chat-conversacion.page.html',
  styleUrls: ['./chat-conversacion.page.scss'],
  standalone: false
})

export class ChatConversacionPage implements OnInit, OnDestroy {

  @ViewChild(IonContent) content?: IonContent;

  idNutricionista = 0;
  nombre = 'Nutricionista';
  mensajes: Mensaje[] = [];
  texto = '';
  cargando = true;

  private suscripcion?: Subscription;

  constructor(
    private route: ActivatedRoute,
    private api: ApiService,
    private chat: ChatSocketService,
    private toastController: ToastController,
    private router: Router
  ) { }

  async ngOnInit() {
    this.idNutricionista = Number(this.route.snapshot.paramMap.get('idNutricionista'));
    this.nombre = history.state?.nombre ?? this.nombre;

    // 1) escuchar mensajes en vivo
    this.suscripcion = this.chat.mensajes$.subscribe(m => {
      if (m.id_nutricionista === this.idNutricionista) this.agregar(m);
    });

    // 2) entrar a la sala
    const unido = await this.chat.unirse(this.idNutricionista);
    if (!unido) {
      this.cargando = false;
      this.avisar('No se pudo abrir el chat');
      return;
    }

    // 3) pedir el historial
    this.api.obtenerHistorialChat(this.idNutricionista).subscribe({
      next: lista => {
        lista.forEach(m => this.agregar(m));
        this.mensajes.sort((a, b) => a.id - b.id);
        this.cargando = false;
        this.irAlFinal();
      },
      error: () => {
        this.cargando = false;
        this.avisar('No se pudo cargar el historial');
      }
    });
  }

  ngOnDestroy() {
    this.suscripcion?.unsubscribe();
    this.chat.salir();
  }

  async enviar() {
    const contenido = this.texto.trim();
    if (!contenido) return;
    this.texto = '';
    const r = await this.chat.enviar(contenido);
    if (!r.ok) {
      this.texto = contenido;   // devolver el texto para no perderlo
      this.avisar(r.error ?? 'No se pudo enviar');
    }
  }

  esMio(m: Mensaje) { return m.emisor === 'paciente'; }
  porId(_: number, m: Mensaje) { return m.id; }

  hora(iso: string) {
    return new Date(iso).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' });
  }

  // Una invitación a videollamada
  readonly MARCA_VIDEO = '[[VIDEOLLAMADA]]';
  private readonly VIGENCIA_VIDEO_MS = 30 * 60 * 1000;   // 30 minutos activa

  esInvitacion(m: Mensaje) { return m.contenido === this.MARCA_VIDEO; }

  // La invitación solo sirve un rato; después se considera finalizada
  invitacionVigente(m: Mensaje) {
    return Date.now() - new Date(m.creado_en).getTime() < this.VIGENCIA_VIDEO_MS;
  }

  unirseVideollamada() {
    this.router.navigate(['videollamada', this.idNutricionista], {
      state: { nombre: this.nombre }
    });
  }

  private agregar(m: Mensaje) {
    if (this.mensajes.some(x => x.id === m.id)) return;   // ya estaba (historial + socket)
    this.mensajes.push(m);
    this.irAlFinal();
  }

  private irAlFinal() {
    setTimeout(() => this.content?.scrollToBottom(200), 50);
  }

  private async avisar(message: string) {
    const toast = await this.toastController.create({ message, duration: 3000, position: 'bottom' });
    await toast.present();
  }
}
