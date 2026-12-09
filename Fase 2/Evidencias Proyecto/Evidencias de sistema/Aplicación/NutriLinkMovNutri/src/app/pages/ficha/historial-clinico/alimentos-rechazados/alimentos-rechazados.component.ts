import { Component, Input, OnInit } from '@angular/core';
import { ModalController } from '@ionic/angular';
import { lastValueFrom } from 'rxjs';
import { AlimentoRechazado, HistorialService } from 'src/app/services/historial.service';
import { mensajeDeError } from 'src/app/utils/errores';
import { etiquetaMotivo } from 'src/app/utils/historial';
import { RegistrarRechazoComponent } from './registrar-rechazo.component';

// La lista de alimentos rechazados del paciente. Se guarda aparte de «Actualizar datos», como en la web.
@Component({
  selector: 'app-alimentos-rechazados',
  templateUrl: './alimentos-rechazados.component.html',
  styleUrls: ['./alimentos-rechazados.component.scss'],
  standalone: false
})
export class AlimentosRechazadosComponent implements OnInit {

  @Input() idPaciente: number = 0;

  rechazos: AlimentoRechazado[] = [];
  cargando: boolean = false;
  cargado: boolean = false;
  mensajeError: string = '';

  readonly etiquetaMotivo = etiquetaMotivo;

  constructor(
    private historial: HistorialService,
    private modalController: ModalController
  ) { }

  ngOnInit() {
    this.cargar();
  }

  async cargar() {
    if (this.cargando) {
      return;
    }

    this.cargando = true;
    this.mensajeError = '';
    try {
      this.rechazos = await lastValueFrom(this.historial.obtenerRechazos(this.idPaciente));
      this.cargado = true;
    } catch (error) {
      // El texto de la web
      this.mensajeError = mensajeDeError(error, 'No se pudieron cargar los alimentos rechazados.');
    } finally {
      this.cargando = false;
    }
  }

  // Con ModalController el modal se abre sobre toda la app, no dentro de la sección plegable
  async abrirRegistro() {
    const modal = await this.modalController.create({
      component: RegistrarRechazoComponent,
      componentProps: { idPaciente: this.idPaciente, rechazos: this.rechazos }
    });
    await modal.present();
    const { data } = await modal.onDidDismiss();
    if (data?.guardado) {
      await this.cargar();
    }
  }

}
