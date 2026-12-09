import { Component, Input, OnChanges, OnInit, SimpleChanges } from '@angular/core';
import { AlertController, ToastController } from '@ionic/angular';
import { lastValueFrom } from 'rxjs';
import { RequerimientosService } from 'src/app/services/requerimientos.service';
import { SesionService } from 'src/app/services/sesion.service';
import { mensajeConMotivo, mensajeDeError } from 'src/app/utils/errores';
import { fechaLocal } from 'src/app/utils/fechas';
import {
  FormularioFormula, PrescripcionFormula, TIPOS_FORMULA, cuerpoFormula, formulaDesde, validarFormula, volumenTexto
} from 'src/app/utils/requerimiento-pediatrico';

// La prescripción de fórmula de menores de 2 años, como en la web. El volumen lo calcula la base
// con el requerimiento pediátrico de la misma fecha, que aquí es siempre hoy.
@Component({
  selector: 'app-prescripcion-formula',
  templateUrl: './prescripcion-formula.component.html',
  styleUrls: ['./prescripcion-formula.component.scss'],
  standalone: false
})
export class PrescripcionFormulaComponent implements OnInit, OnChanges {

  @Input() idPaciente: number = 0;
  // Sin el requerimiento de hoy, la base no puede sacar el volumen
  @Input() hayRequerimientoDeHoy: boolean = false;
  // Sube cada vez que se calcula el requerimiento: si ya había fórmula de hoy, su volumen quedó viejo
  @Input() versionRequerimiento: number = 0;

  formulario: FormularioFormula = formulaDesde(null);
  volumenDia: string = '—';
  volumenToma: string = '—';
  // La base no actualiza el volumen sola cuando cambia el requerimiento
  avisoRecalculo: boolean = false;
  cargando: boolean = false;
  cargado: boolean = false;
  guardando: boolean = false;
  mensajeError: string = '';

  readonly tipos = TIPOS_FORMULA;
  readonly hoy = fechaLocal(new Date());

  private guardada: PrescripcionFormula | null = null;
  private cambios: boolean = false;

  constructor(
    private requerimientos: RequerimientosService,
    private sesion: SesionService,
    private alertController: AlertController,
    private toastController: ToastController
  ) { }

  ngOnInit() {
    this.cargar();
  }

  ngOnChanges(cambios: SimpleChanges) {
    const version = cambios['versionRequerimiento'];
    if (version && !version.firstChange && this.guardada) {
      this.avisoRecalculo = true;
    }
  }

  // La página lo consulta antes de salir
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
      const guardada = await lastValueFrom(this.requerimientos.obtenerFormula(this.idPaciente, this.hoy));
      this.mostrar(guardada);
      this.formulario = formulaDesde(guardada);
      this.cambios = false;
      this.cargado = true;
    } catch (error) {
      this.mensajeError = mensajeDeError(error, 'No se pudo cargar la fórmula. Intenta nuevamente.');
    } finally {
      this.cargando = false;
    }
  }

  async guardar() {
    if (this.guardando || !this.hayRequerimientoDeHoy) {
      return;
    }
    const problema = validarFormula(this.formulario);
    if (problema) {
      // El título de la web
      await this.mostrarAlerta('Error', problema);
      return;
    }

    this.guardando = true;
    try {
      const respuesta = await lastValueFrom(this.requerimientos.guardarFormula(cuerpoFormula(this.idPaciente, this.hoy, this.formulario)));
      this.mostrar(respuesta.data ?? null);
      this.avisoRecalculo = false;
      this.cambios = false;
      // El texto de la web
      await this.mostrarToast('Listo', `${respuesta.mensaje ?? 'Prescripción guardada.'} Volumen: ${volumenTexto(respuesta.volumenDiaMl)}`);
    } catch (error) {
      // Si la sesión venció, la app ya volvió al inicio de sesión
      if (this.sesion.haySesion()) {
        await this.mostrarAlerta('Error', mensajeConMotivo(error, 'No se pudo guardar la fórmula.'));
      }
    } finally {
      this.guardando = false;
    }
  }

  private mostrar(guardada: PrescripcionFormula | null) {
    this.guardada = guardada;
    this.volumenDia = volumenTexto(guardada?.volumen_dia_ml);
    this.volumenToma = volumenTexto(guardada?.volumen_toma_ml);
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
