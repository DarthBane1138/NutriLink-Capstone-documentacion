import { Component } from '@angular/core';
import { AlertController } from '@ionic/angular';
import { lastValueFrom } from 'rxjs';
import { ApiService, PerfilNutricionista } from 'src/app/services/api.service';
import { SesionService } from 'src/app/services/sesion.service';
import { TemaService } from 'src/app/services/tema.service';
import { VencimientoSesionService } from 'src/app/services/vencimiento-sesion.service';
import { mensajeDeError } from 'src/app/utils/errores';
import { fechaATexto } from 'src/app/utils/fechas';
import { nombreCompleto } from 'src/app/utils/personas';

type DatoPerfil = {
  titulo: string;
  valor: string;
  icono: string;
};

const SIN_DATO = 'No registrado';

// Solo para leer. Editar, las especialidades, la contraseña y los centros de atención están en el backlog.
@Component({
  selector: 'app-perfil',
  templateUrl: './perfil.page.html',
  styleUrls: ['./perfil.page.scss'],
  standalone: false
})
export class PerfilPage {

  datos: DatoPerfil[] = [];
  foto: string | null = null;
  cargando: boolean = false;
  mensajeError: string = '';
  finDeSesion: Date | null = null;

  constructor(
    private api: ApiService,
    private sesion: SesionService,
    private vencimiento: VencimientoSesionService,
    private alertController: AlertController,
    public tema: TemaService
  ) { }

  // El interruptor de «Modo oscuro»: el cambio se ve al momento y queda guardado para la próxima vez
  cambiarModo(evento: Event) {
    this.tema.cambiar((evento as CustomEvent<{ checked: boolean }>).detail.checked);
  }

  ionViewWillEnter() {
    this.finDeSesion = this.sesion.obtenerFinDeSesion();
    this.cargarPerfil();
  }

  async cargarPerfil() {
    if (this.cargando) {
      return;
    }

    this.cargando = true;
    this.mensajeError = '';
    try {
      const perfil = await lastValueFrom(this.api.obtenerPerfil(this.sesion.obtenerIdNutricionista()));
      this.datos = this.armarDatos(perfil);
      this.foto = perfil.foto_base64 ?? null;
    } catch (error) {
      this.mensajeError = mensajeDeError(error, 'No se pudo cargar tu perfil. Intenta nuevamente.');
    } finally {
      this.cargando = false;
    }
  }

  // Los mismos textos de la web
  async confirmarCierreDeSesion() {
    const alerta = await this.alertController.create({
      header: '¿Estás seguro/a?',
      message: '¿Deseas cerrar sesión?',
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        { text: 'Sí, cerrar sesión', handler: () => this.vencimiento.cerrarSesion() }
      ]
    });
    await alerta.present();
  }

  // La pantalla se queda solo con lo que muestra: el resto de la respuesta no se conserva
  private armarDatos(perfil: PerfilNutricionista): DatoPerfil[] {
    return [
      { titulo: 'Nombre', valor: nombreCompleto(perfil), icono: 'person-outline' },
      { titulo: 'Correo', valor: perfil.correo, icono: 'mail-outline' },
      { titulo: 'RUT', valor: `${perfil.rut_nutricionista}-${perfil.dv}`, icono: 'document-outline' },
      { titulo: 'Fecha de nacimiento', valor: fechaATexto(perfil.fecha_nacimiento) || SIN_DATO, icono: 'calendar-outline' },
      { titulo: 'Teléfono', valor: perfil.telefono || SIN_DATO, icono: 'call-outline' }
    ];
  }

}
