import { Component, Input } from '@angular/core';
import { TiempoMinuta } from 'src/app/utils/minuta';

// «Porciones por tiempo de comida» de la web (minuta.html:86-97), en solo lectura: una tarjeta por tiempo de comida,
// con su hora y los grupos que tienen porciones guardadas. La web muestra una columna por grupo; en el teléfono no caben.
@Component({
  selector: 'app-porciones-minuta',
  templateUrl: './porciones-minuta.component.html',
  styleUrls: ['./porciones-minuta.component.scss'],
  standalone: false
})
export class PorcionesMinutaComponent {

  // Ordenados por hora
  @Input() tiempos: TiempoMinuta[] = [];

}
