import { Component, Input, OnChanges } from '@angular/core';
import {
  ArcoPuntaje, ColorCategoria, ResultadoEncuesta, arcoDelPuntaje, colorDeCategoria, puntajeTexto
} from 'src/app/utils/tendencia-consumo';

// El resultado de la web al guardar: el Índice de Calidad de Alimentación en un círculo, la categoría en su color y las alertas.
// Todo viene de la API.
@Component({
  selector: 'app-resultado-ica',
  templateUrl: './resultado-ica.component.html',
  styleUrls: ['./resultado-ica.component.scss'],
  standalone: false
})
export class ResultadoIcaComponent implements OnChanges {

  @Input({ required: true }) resultado!: ResultadoEncuesta;

  puntaje: string = '';
  color: ColorCategoria = 'danger';
  arco: ArcoPuntaje = arcoDelPuntaje(0);

  ngOnChanges() {
    this.puntaje = puntajeTexto(this.resultado.puntaje);
    this.color = colorDeCategoria(this.resultado.categoria);
    this.arco = arcoDelPuntaje(this.resultado.puntaje);
  }

}
