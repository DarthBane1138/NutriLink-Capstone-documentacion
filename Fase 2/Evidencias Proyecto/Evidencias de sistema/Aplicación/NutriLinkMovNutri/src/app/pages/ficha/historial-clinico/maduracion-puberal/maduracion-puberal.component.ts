import { Component, Input, OnInit } from '@angular/core';
import { AlertController, ToastController } from '@ionic/angular';
import { lastValueFrom } from 'rxjs';
import { HistorialService } from 'src/app/services/historial.service';
import { SesionService } from 'src/app/services/sesion.service';
import { mensajeDeError, mensajeDeLaApi } from 'src/app/utils/errores';
import { fechaATexto, fechaLarga, fechaLocal } from 'src/app/utils/fechas';
import {
  FormularioMaduracion, GRADOS_TANNER, RegistroMaduracion,
  cuerpoMaduracion, maduracionDesde, resumenMaduracion, textoEdadBiologica, textoGrado, textoMadurador, validarMaduracion
} from 'src/app/utils/maduracion';

// La maduración puberal, de 8 a 19 años. Se guarda aparte de «Actualizar datos», con «Guardar Tanner», como en la web.
// La fecha de la consulta es hoy: en la web se puede elegir otra, y así se sobrescribe un registro sin verlo.
@Component({
  selector: 'app-maduracion-puberal',
  templateUrl: './maduracion-puberal.component.html',
  styleUrls: ['./maduracion-puberal.component.scss'],
  standalone: false
})
export class MaduracionPuberalComponent implements OnInit {

  @Input() idPaciente: number = 0;
  @Input() sexo: string | null = null;   // 'F' o 'M'

  formulario: FormularioMaduracion = maduracionDesde(null, false);
  // Lo guardado hoy, con lo que calculó la base
  deHoy: RegistroMaduracion | null = null;
  resultado: { grado: string; edadBiologica: string; madurador: string } | null = null;
  historial: { fecha: string; detalle: string; resultado: string }[] = [];
  cargando: boolean = false;
  cargado: boolean = false;
  guardando: boolean = false;
  mensajeError: string = '';

  readonly grados = GRADOS_TANNER;
  readonly hoy = fechaLocal(new Date());
  readonly hoyTexto = fechaLarga(this.hoy);

  private registros: RegistroMaduracion[] = [];
  private cambios: boolean = false;

  constructor(
    private historialService: HistorialService,
    private sesion: SesionService,
    private alertController: AlertController,
    private toastController: ToastController
  ) { }

  ngOnInit() {
    this.cargar();
  }

  get mujer(): boolean {
    return this.sexo === 'F';
  }

  get ayudaGrado(): string {
    return textoGrado(this.formulario.grado, this.mujer);
  }

  // La pantalla del historial lo consulta antes de salir o de cambiar de registro
  hayCambios(): boolean {
    return this.cambios;
  }

  marcarCambio() {
    this.cambios = true;
  }

  async cargar() {
    if (this.cargando) {
      return;
    }

    this.cargando = true;
    this.mensajeError = '';
    try {
      this.mostrar(await lastValueFrom(this.historialService.obtenerMaduracion(this.idPaciente)));
      this.formulario = maduracionDesde(this.deHoy, this.mujer);
      this.cambios = false;
      this.cargado = true;
    } catch (error) {
      this.mensajeError = mensajeDeError(error, 'No se pudo cargar la maduración puberal.');
    } finally {
      this.cargando = false;
    }
  }

  async guardar() {
    if (this.guardando) {
      return;
    }
    const problema = validarMaduracion(this.formulario, this.hoy);
    if (problema) {
      await this.mostrarAlerta('Revisa la maduración', problema);
      return;
    }

    this.guardando = true;
    try {
      const respuesta = await lastValueFrom(this.historialService.guardarMaduracion(
        cuerpoMaduracion(this.idPaciente, this.hoy, this.formulario, this.mujer)
      ));
      // La respuesta trae la fila guardada: reemplaza la de hoy sin pedir la lista otra vez
      if (respuesta.data) {
        this.mostrar([respuesta.data, ...this.registros.filter(fila => fila.fecha.split('T')[0] !== this.hoy)]);
      }
      this.cambios = false;
      await this.mostrarToast('Listo', respuesta.mensaje ?? 'Maduración puberal guardada.');
    } catch (error) {
      // Si la sesión venció, la app ya volvió al inicio de sesión
      if (this.sesion.haySesion()) {
        await this.mostrarAlerta('Error', mensajeDeLaApi(error, 'No se pudo guardar la maduración.'));
      }
    } finally {
      this.guardando = false;
    }
  }

  private mostrar(registros: RegistroMaduracion[]) {
    this.registros = registros;
    this.deHoy = registros.find(fila => fila.fecha.split('T')[0] === this.hoy) ?? null;
    this.resultado = this.deHoy ? {
      grado: textoGrado(this.deHoy.grado_tanner, this.mujer) || '—',
      edadBiologica: textoEdadBiologica(this.deHoy.edad_biologica_meses),
      madurador: textoMadurador(this.deHoy.clasif_madurador)
    } : null;
    this.historial =registros.map(fila => ({ fecha: fechaATexto(fila.fecha), ...resumenMaduracion(fila, this.mujer) }));
  }

  private async mostrarAlerta(titulo: string, mensaje: string) {
    const alerta = await this.alertController.create({
      header: titulo,
      message: mensaje,
      buttons: ['Aceptar']
    });
    await alerta.present();
  }

  private async mostrarToast(titulo: string, mensaje: string) {
    const toast = await this.toastController.create({
      header: titulo,
      message: mensaje,
      duration: 3000,
      position: 'top'
    });
    await toast.present();
  }

}
