import { Component, ElementRef, NgZone, OnDestroy, ViewChild } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { NavController, ToastController } from '@ionic/angular';
import { lastValueFrom } from 'rxjs';
import { Room, RoomEvent, Track } from 'livekit-client';
import { ApiService } from 'src/app/services/api.service';

@Component({
  selector: 'app-videollamada',
  templateUrl: './videollamada.page.html',
  styleUrls: ['./videollamada.page.scss'],
  standalone: false
})
export class VideollamadaPage implements OnDestroy {
  @ViewChild('videoLocal')  videoLocal!: ElementRef<HTMLVideoElement>;
  @ViewChild('videoRemoto') videoRemoto!: ElementRef<HTMLVideoElement>;
  @ViewChild('audios') audios!: ElementRef<HTMLDivElement>;

  idNutricionista = 0;
  nombre = 'Nutricionista';
  iniciales = 'N';

  estado: 'conectando' | 'conectado' | 'error' = 'conectando';
  micActivo = false;
  camActivo = false;
  localSinCamara = true;
  remotoSinCamara = true;
  remotoPresente = false;

  private sala: Room | null = null;

  constructor(
    private route: ActivatedRoute,
    private api: ApiService,
    private nav: NavController,
    private toast: ToastController,
    private zone: NgZone
  ) {}

  ionViewDidEnter() {
    this.idNutricionista = Number(this.route.snapshot.paramMap.get('idNutricionista'));
    const nombre = history.state?.nombre;
    if (nombre) {
      this.nombre = nombre;
      this.iniciales = nombre.split(' ').map((p: string) => p[0]).slice(0, 2).join('').toUpperCase();
    }
    this.iniciar();
  }

  ionViewWillLeave() { this.limpiar(); }
  ngOnDestroy()      { this.limpiar(); }

  private async iniciar() {
    if (this.sala) return;
    this.estado = 'conectando';

    try {
      // 1) Pedir a la API el acceso a la sala (valida el vínculo)
      const { url, token } = await lastValueFrom(
        this.api.obtenerAccesoVideollamada(this.idNutricionista)
      );

      // 2) Conectar y reaccionar a lo que llega de la otra persona
      const sala = new Room();
      this.sala = sala;

      sala.on(RoomEvent.TrackSubscribed, (track) => this.zone.run(() => {
        if (track.kind === Track.Kind.Video) track.attach(this.videoRemoto.nativeElement);
        else this.audios.nativeElement.appendChild(track.attach());   // audio: no se ve, pero suena
        this.refrescar();
      }));
      sala.on(RoomEvent.TrackUnsubscribed, (track) => this.zone.run(() => {
        track.detach().forEach((e) => { if (e.tagName === 'AUDIO') e.remove(); });
        this.refrescar();
      }));
      sala.on(RoomEvent.TrackMuted, () => this.zone.run(() => this.refrescar()));
      sala.on(RoomEvent.TrackUnmuted, () => this.zone.run(() => this.refrescar()));
      sala.on(RoomEvent.ParticipantConnected, () => this.zone.run(() => this.refrescar()));
      sala.on(RoomEvent.ParticipantDisconnected, () => this.zone.run(() => this.refrescar()));
      sala.on(RoomEvent.Disconnected, () => this.zone.run(() => this.salir()));

      await sala.connect(url, token);
      this.estado = 'conectado';

      // 3) Encender cámara y micrófono (el sistema pide permiso)
      try {
        const pub = await sala.localParticipant.setCameraEnabled(true);
        if (pub?.track) pub.track.attach(this.videoLocal.nativeElement);
        await sala.localParticipant.setMicrophoneEnabled(true);
      } catch {
        this.avisar('Revisa los permisos de cámara y micrófono');
      }
      this.refrescar();
    } catch (e) {
      console.error('PLF Videollamada:', (e as Error).message);
      this.estado = 'error';
      this.avisar('No se pudo iniciar la videollamada');
      this.salir();
    }
  }

  // Lee el estado real de la llamada y actualiza lo que muestra la pantalla
  private refrescar() {
    const s = this.sala;
    if (!s) return;
    const lp = s.localParticipant;
    this.micActivo = lp.isMicrophoneEnabled;
    this.camActivo = lp.isCameraEnabled;
    this.localSinCamara = !this.camActivo;

    const remoto = Array.from(s.remoteParticipants.values())[0];
    this.remotoPresente = !!remoto;
    const pub = remoto?.getTrackPublication(Track.Source.Camera);
    this.remotoSinCamara = !(pub && pub.track && !pub.isMuted);
  }

  async alternarMic() {
    if (!this.sala) return;
    await this.sala.localParticipant.setMicrophoneEnabled(!this.sala.localParticipant.isMicrophoneEnabled);
    this.refrescar();
  }

  async alternarCam() {
    if (!this.sala) return;
    try {
      const pub = await this.sala.localParticipant.setCameraEnabled(!this.sala.localParticipant.isCameraEnabled);
      if (pub?.track) pub.track.attach(this.videoLocal.nativeElement);
    } catch { /* sin permiso: se queda apagada */ }
    this.refrescar();
  }

  salir() {
    this.limpiar();
    this.nav.back();
  }

  private limpiar() {
    const s = this.sala;
    this.sala = null;
    if (s) s.disconnect();
  }

  private async avisar(mensaje: string) {
    const t = await this.toast.create({ message: mensaje, duration: 2500, position: 'top' });
    await t.present();
  }
}