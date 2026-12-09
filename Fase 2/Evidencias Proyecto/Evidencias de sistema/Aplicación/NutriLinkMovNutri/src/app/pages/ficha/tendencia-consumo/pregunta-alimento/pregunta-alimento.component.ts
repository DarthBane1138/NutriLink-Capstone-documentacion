import { Component, EventEmitter, Input, Output } from '@angular/core';
import { AlimentoEncuesta, OpcionFrecuencia } from 'src/app/utils/tendencia-consumo';

// Un alimento de la encuesta, como en la web: su nombre, su porción de referencia y los nueve botones de frecuencia.
// Solo avisa la frecuencia elegida: la página guarda las respuestas.
@Component({
  selector: 'app-pregunta-alimento',
  templateUrl: './pregunta-alimento.component.html',
  styleUrls: ['./pregunta-alimento.component.scss'],
  standalone: false
})
export class PreguntaAlimentoComponent {

  @Input({ required: true }) alimento!: AlimentoEncuesta;
  @Input() frecuencias: OpcionFrecuencia[] = [];
  // El índice de la frecuencia elegida; sin respuesta, undefined
  @Input() elegida: number | undefined;
  @Output() responder = new EventEmitter<number>();

}
