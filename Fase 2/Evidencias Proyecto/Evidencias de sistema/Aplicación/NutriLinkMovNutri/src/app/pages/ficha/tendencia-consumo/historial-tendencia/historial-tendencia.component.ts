import { Component, EventEmitter, Input, Output } from '@angular/core';
import { FilaHistorial } from 'src/app/utils/tendencia-consumo';

// «Historial de encuestas», el panel de la web: cada encuesta se abre al tocarla.
// Sin las respuestas ni las alertas, que la API no entrega. La página lo carga, y lo vuelve a cargar al guardar.
@Component({
  selector: 'app-historial-tendencia',
  templateUrl: './historial-tendencia.component.html',
  styleUrls: ['./historial-tendencia.component.scss'],
  standalone: false
})
export class HistorialTendenciaComponent {

  @Input() filas: FilaHistorial[] = [];
  @Input() cargando: boolean = false;
  // Ya cargó una vez: al volver a cargar, la lista sigue a la vista
  @Input() listo: boolean = false;
  @Input() error: string = '';
  @Output() reintentar = new EventEmitter<void>();

}
