import { Component, EventEmitter, Input, Output } from '@angular/core';
import { ModalController } from '@ionic/angular';
import {
  AlimentoRegistro, BloqueComida, CantidadNutriente, FilaAlimento, TiempoComida, cantidadesDeFila, nombreDeFila, porcionDe, porcionesTexto
} from 'src/app/utils/registro-24-horas';
import { ElegirAlimentoComponent } from '../elegir-alimento/elegir-alimento.component';

// Lo que muestra un alimento: lo que suman sus porciones. Se calcula de nuevo solo si cambian las porciones.
type VistaFila = {
  porciones: number | null;
  gramos: string;
  energia: string;
  macros: CantidadNutriente[];
  otros: CantidadNutriente[];
};

// Un tiempo de comida del registro de hoy, como un bloque de la web: su nombre, su hora y sus alimentos.
// La tarjeta cambia el tiempo de comida que recibe y avisa a la página, que ordena las tarjetas y guarda.
// Para quitar un alimento o la tarjeta, solo avisa: la página anota lo que hay que borrar en la base al guardar.
// En un registro anterior se ve en solo lectura, como en la web.
@Component({
  selector: 'app-tiempo-comida',
  templateUrl: './tiempo-comida.component.html',
  styleUrls: ['./tiempo-comida.component.scss'],
  standalone: false
})
export class TiempoComidaComponent {

  @Input({ required: true }) bloque!: BloqueComida;
  // Los tiempos que puede elegir: los que no usan las otras tarjetas
  @Input() tiempos: TiempoComida[] = [];
  @Input() alimentos: AlimentoRegistro[] = [];
  // Mientras se guarda, nada se puede cambiar
  @Input() deshabilitada: boolean = false;
  // Un registro anterior: sin campos ni botones de edición
  @Input() soloLectura: boolean = false;
  @Output() cambio = new EventEmitter<void>();
  @Output() quitarAlimento = new EventEmitter<FilaAlimento>();
  @Output() eliminarTiempo = new EventEmitter<void>();

  // Las filas con «Ver más» abierto, y lo que muestra cada una. Al quitar una fila, se olvida sola.
  private abiertas = new WeakSet<FilaAlimento>();
  private vistas = new WeakMap<FilaAlimento, VistaFila>();

  constructor(private modalController: ModalController) { }

  porcion(alimento: AlimentoRegistro): string {
    return porcionDe(alimento);
  }

  nombre(fila: FilaAlimento): string {
    return nombreDeFila(fila);
  }

  // En solo lectura, el nombre del tiempo de comida va como texto. La lista incluye siempre el de esta tarjeta.
  get nombreDelTiempo(): string {
    return this.tiempos.find(tiempo => tiempo.id_tiempo_comida === this.bloque.idTiempo)?.descripcion ?? 'Tiempo de comida';
  }

  porciones(fila: FilaAlimento): string {
    return porcionesTexto(fila.porciones);
  }

  vista(fila: FilaAlimento): VistaFila | null {
    if (!fila.alimento) {
      return null;
    }
    const anterior = this.vistas.get(fila);
    if (anterior && anterior.porciones === fila.porciones) {
      return anterior;
    }
    const { gramos, nutrientes } = cantidadesDeFila(fila.alimento, fila.porciones);
    const nueva: VistaFila = {
      porciones: fila.porciones,
      gramos,
      energia: nutrientes[0].valor,
      macros: nutrientes.slice(1, 4),
      otros: nutrientes.slice(4)
    };
    this.vistas.set(fila, nueva);
    return nueva;
  }

  estaAbierta(fila: FilaAlimento): boolean {
    return this.abiertas.has(fila);
  }

  alternar(fila: FilaAlimento) {
    if (this.abiertas.has(fila)) {
      this.abiertas.delete(fila);
    } else {
      this.abiertas.add(fila);
    }
  }

  porNombre(_indice: number, nutriente: CantidadNutriente): string {
    return nutriente.nombre;
  }

  avisarCambio() {
    this.cambio.emit();
  }

  // Con ModalController el buscador se abre sobre toda la app, no dentro de la sección plegable
  async anadirAlimento() {
    const modal = await this.modalController.create({
      component: ElegirAlimentoComponent,
      componentProps: { alimentos: this.alimentos, idsEnElTiempo: this.bloque.filas.map(fila => fila.idAlimento) }
    });
    await modal.present();
    const { data, role } = await modal.onDidDismiss<AlimentoRegistro>();
    if (role === 'confirm' && data) {
      // Como la web: un alimento nuevo parte con 1 porción
      this.bloque.filas.push({ idAlimento: data.id_alimento, alimento: data, porciones: 1, guardada: false });
      this.avisarCambio();
    }
  }

}
