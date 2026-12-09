import { Component, EventEmitter, Input, OnChanges, Output } from '@angular/core';
import {
  ANAMNESIS_HOSPITALIZADO, CLASE_HOSPITALIZADO, EXAMEN_HOSPITALIZADO, RespuestasEgs, claseElegida
} from 'src/app/utils/global-subjetiva';

// La ficha de hospitalizado de la web: la anamnesis, el examen físico y la evaluación subjetiva.
// Como en la web, el % de pérdida se escribe a mano, y todos los campos se ven siempre: la base pide solo los que corresponden.
// No hay suma: el resultado es la clase. Cambia las respuestas que recibe y avisa a la página.
@Component({
  selector: 'app-ficha-hospitalizado',
  templateUrl: './ficha-hospitalizado.component.html',
  styleUrls: ['./ficha-hospitalizado.component.scss'],
  standalone: false
})
export class FichaHospitalizadoComponent implements OnChanges {

  @Input({ required: true }) respuestas!: RespuestasEgs;
  @Input() soloLectura: boolean = false;
  @Input() deshabilitada: boolean = false;
  @Output() cambio = new EventEmitter<void>();

  // Abiertas al entrar, como en el Registro de 24 horas
  readonly abiertas = ['anamnesis', 'examen', 'clase'];
  readonly anamnesis = ANAMNESIS_HOSPITALIZADO;
  readonly examen = EXAMEN_HOSPITALIZADO;
  readonly clases = CLASE_HOSPITALIZADO;

  clase: string | null = null;

  ngOnChanges() {
    this.clase = claseElegida(this.respuestas);
  }

  alCambiar() {
    this.clase = claseElegida(this.respuestas);
    this.cambio.emit();
  }

}
