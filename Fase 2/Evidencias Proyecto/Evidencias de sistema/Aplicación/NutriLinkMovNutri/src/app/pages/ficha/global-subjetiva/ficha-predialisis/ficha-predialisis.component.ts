import { Component, EventEmitter, Input, OnChanges, Output } from '@angular/core';
import {
  CAMBIO_PORCENTUAL, CLASE_PREDIALISIS, EXPLORACION_PREDIALISIS, HISTORIA_PREDIALISIS, LineaFormula, PESOS, RespuestasEgs,
  calcularPerdida, categoriaPre, claseElegida, formulaPerdida, textoOpcion
} from 'src/app/utils/global-subjetiva';

// La ficha de prediálisis de la web: la historia clínica, la exploración física y la clase A, B o C.
// El cambio porcentual se marca solo con los pesos, con la fórmula de hemodiálisis. No hay suma: el resultado es la clase.
// Cambia las respuestas que recibe y avisa a la página. Una encuesta guardada se ve en solo lectura.
@Component({
  selector: 'app-ficha-predialisis',
  templateUrl: './ficha-predialisis.component.html',
  styleUrls: ['./ficha-predialisis.component.scss'],
  standalone: false
})
export class FichaPredialisisComponent implements OnChanges {

  @Input({ required: true }) respuestas!: RespuestasEgs;
  @Input() soloLectura: boolean = false;
  @Input() deshabilitada: boolean = false;
  @Output() cambio = new EventEmitter<void>();

  // Abiertas al entrar, como en el Registro de 24 horas
  readonly abiertas = ['historia', 'exploracion', 'clase'];
  readonly pesos = PESOS;
  readonly cambioPorcentual = CAMBIO_PORCENTUAL;
  readonly historia = HISTORIA_PREDIALISIS;
  readonly exploracion = EXPLORACION_PREDIALISIS;
  readonly clases = CLASE_PREDIALISIS;

  // Lo que se calcula de las respuestas: se vuelve a calcular con cada cambio
  cambioMarcado: string | null = null;
  formula: LineaFormula[] = formulaPerdida(null);
  clase: string | null = null;

  ngOnChanges() {
    this.calcular();
  }

  alCambiar() {
    this.calcular();
    this.cambio.emit();
  }

  private calcular() {
    const calculo = calcularPerdida(this.respuestas);
    // Como la web: con los pesos se marca solo; en una guardada sin ellos, el que quedó en la base
    this.cambioMarcado = calculo
      ? categoriaPre(calculo.porcentaje)
      : (this.soloLectura ? textoOpcion(this.respuestas['cambio_porcentual']) : null);
    this.formula = formulaPerdida(calculo);
    this.clase = claseElegida(this.respuestas);
  }

}
