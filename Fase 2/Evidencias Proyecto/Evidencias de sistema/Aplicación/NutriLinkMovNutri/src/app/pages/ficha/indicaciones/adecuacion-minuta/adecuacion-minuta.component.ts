import { Component, Input } from '@angular/core';
import { FilaAdecuacion } from 'src/app/utils/minuta';

// «Resumen de adecuación» de la web (minuta.html:55-84): el porcentaje del requerimiento que cubre la minuta actual,
// como lo guardó la base. Sin cálculo, el aviso de la base, como en la web.
@Component({
  selector: 'app-adecuacion-minuta',
  templateUrl: './adecuacion-minuta.component.html',
  styleUrls: ['./adecuacion-minuta.component.scss'],
  standalone: false
})
export class AdecuacionMinutaComponent {

  @Input() filas: FilaAdecuacion[] = [];
  @Input() aviso: string = '';

}
