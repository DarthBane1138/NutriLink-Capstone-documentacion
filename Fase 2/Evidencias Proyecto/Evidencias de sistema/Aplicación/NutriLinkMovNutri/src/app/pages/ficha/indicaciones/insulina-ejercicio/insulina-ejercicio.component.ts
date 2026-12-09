import { Component, Input } from '@angular/core';
import { DosisTexto, EjercicioTexto } from 'src/app/utils/minuta';

// Las dos partes que la web agrega al final de la minuta generada (minuta.js:262-396): el esquema de insulina y la
// prescripción de ejercicio. La web las muestra en tablas de 6 y 5 columnas, que no caben en el teléfono: aquí, en tarjetas.
// Sin datos, la parte no aparece.
@Component({
  selector: 'app-insulina-ejercicio',
  templateUrl: './insulina-ejercicio.component.html',
  styleUrls: ['./insulina-ejercicio.component.scss'],
  standalone: false
})
export class InsulinaEjercicioComponent {

  @Input() dosis: DosisTexto[] = [];
  @Input() ejercicio: EjercicioTexto | null = null;

}
