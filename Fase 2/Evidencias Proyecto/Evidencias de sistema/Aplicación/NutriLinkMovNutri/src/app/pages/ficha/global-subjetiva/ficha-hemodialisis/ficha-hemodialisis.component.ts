import { Component, EventEmitter, Input, OnChanges, Output } from '@angular/core';
import { numeroONull } from 'src/app/utils/historial';
import {
  CalculoPerdida, ITEMS_HEMODIALISIS, LineaFormula, RespuestasEgs, TotalHemodialisis, calcularPerdida, categoriaHd, formulaPerdida,
  textoOpcion, totalHemodialisis
} from 'src/app/utils/global-subjetiva';

// La ficha de hemodiálisis de la web: los tres pesos y los ocho ítems de 1 a 5. La pérdida de peso se marca sola
// con el % de pérdida, y el total aparece cuando todo está completo. Cambia las respuestas que recibe y avisa a la página.
// Una encuesta guardada se ve en solo lectura, como en la web.
@Component({
  selector: 'app-ficha-hemodialisis',
  templateUrl: './ficha-hemodialisis.component.html',
  styleUrls: ['./ficha-hemodialisis.component.scss'],
  standalone: false
})
export class FichaHemodialisisComponent implements OnChanges {

  @Input({ required: true }) respuestas!: RespuestasEgs;
  @Input() soloLectura: boolean = false;
  // Mientras se guarda, nada se puede cambiar
  @Input() deshabilitada: boolean = false;
  @Output() cambio = new EventEmitter<void>();

  // Abiertas al entrar, como en el Registro de 24 horas
  readonly abiertas = ['pesos', 'items'];
  readonly itemPerdida = ITEMS_HEMODIALISIS[0];
  readonly itemsElegidos = ITEMS_HEMODIALISIS.slice(1);

  // Lo que se calcula de las respuestas: se vuelve a calcular con cada cambio
  perdidaMarcada: string | null = null;
  formula: LineaFormula[] = formulaPerdida(null);
  total: TotalHemodialisis | null = null;

  ngOnChanges() {
    this.calcular();
  }

  numero(clave: string): number | null {
    return numeroONull(this.respuestas[clave]);
  }

  opcion(clave: string): string | null {
    return textoOpcion(this.respuestas[clave]);
  }

  cambiarNumero(clave: string, valor: number | null) {
    this.respuestas[clave] = valor;
    this.calcular();
    this.cambio.emit();
  }

  elegir(clave: string, valor: string) {
    this.respuestas[clave] = valor;
    this.calcular();
    this.cambio.emit();
  }

  private calcular() {
    const calculo: CalculoPerdida | null = calcularPerdida(this.respuestas);
    // Como la web: con los pesos se marca sola; en una guardada sin ellos, la que quedó en la base
    this.perdidaMarcada = calculo
      ? String(categoriaHd(calculo.porcentaje))
      : (this.soloLectura ? textoOpcion(this.respuestas['perdida_peso']) : null);
    this.formula = formulaPerdida(calculo);
    this.total = totalHemodialisis(this.respuestas);
  }

}
