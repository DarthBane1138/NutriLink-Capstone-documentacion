import { Component, EventEmitter, Input, Output } from '@angular/core';
import { ActionSheetController } from '@ionic/angular';
import { BloqueMinuta, FilaGrupo, GrupoAlimenticio, anadirGrupo, gruposLibres } from 'src/app/utils/minuta';
import { TiempoComida } from 'src/app/utils/registro-24-horas';

// Un tiempo de comida de la minuta actual, como un bloque de la web (minuta.js:1303): su tiempo, su hora y las porciones
// de cada grupo. La web muestra una columna por grupo; en el teléfono no caben, así que la tarjeta lleva solo sus grupos,
// y «Añadir grupo» suma otro. Como la tarjeta del Registro de 24 horas, cambia el bloque que recibe y avisa a la página,
// que ordena las tarjetas y guarda. Para quitar un grupo o la tarjeta, solo avisa: la página anota lo que hay que borrar
// en la base al guardar.
@Component({
  selector: 'app-tiempo-minuta',
  templateUrl: './tiempo-minuta.component.html',
  styleUrls: ['./tiempo-minuta.component.scss'],
  standalone: false
})
export class TiempoMinutaComponent {

  @Input({ required: true }) bloque!: BloqueMinuta;
  // Los tiempos que puede elegir: los que no usan las otras tarjetas
  @Input() tiempos: TiempoComida[] = [];
  // El catálogo de grupos, por id
  @Input() grupos: GrupoAlimenticio[] = [];
  // Mientras se guarda, nada se puede cambiar
  @Input() deshabilitada: boolean = false;
  @Output() cambio = new EventEmitter<void>();
  @Output() quitarGrupo = new EventEmitter<FilaGrupo>();
  @Output() eliminarTiempo = new EventEmitter<void>();

  constructor(private actionSheetController: ActionSheetController) { }

  get libres(): GrupoAlimenticio[] {
    return gruposLibres(this.grupos, this.bloque);
  }

  avisarCambio() {
    this.cambio.emit();
  }

  // Los grupos que le faltan, en una lista sobre la pantalla: se toca uno y queda en la tarjeta, con 1 porción
  async elegirGrupo() {
    const lista = await this.actionSheetController.create({
      header: 'Añadir grupo',
      buttons: [
        ...this.libres.map(grupo => ({ text: grupo.descripcion, data: grupo })),
        { text: 'Cancelar', role: 'cancel' }
      ]
    });
    await lista.present();
    const { data, role } = await lista.onDidDismiss<GrupoAlimenticio>();
    if (data && role !== 'cancel') {
      anadirGrupo(this.bloque, data);
      this.avisarCambio();
    }
  }

}
