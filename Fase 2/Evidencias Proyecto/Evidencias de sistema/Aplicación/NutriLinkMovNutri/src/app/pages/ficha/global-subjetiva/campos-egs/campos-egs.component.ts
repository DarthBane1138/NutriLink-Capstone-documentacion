import { Component, EventEmitter, Input, Output } from '@angular/core';
import { numeroONull } from 'src/app/utils/historial';
import { CampoEgs, RespuestasEgs, textoOpcion } from 'src/app/utils/global-subjetiva';

// Una lista de campos de la Global Subjetiva, en el orden de la web: números, opciones, casillas y texto.
// La usan las fichas de prediálisis y hospitalizado. Cambia las respuestas que recibe y avisa.
// En una encuesta guardada, todo se ve en solo lectura.
@Component({
  selector: 'app-campos-egs',
  templateUrl: './campos-egs.component.html',
  styleUrls: ['./campos-egs.component.scss'],
  standalone: false
})
export class CamposEgsComponent {

  @Input({ required: true }) campos!: CampoEgs[];
  @Input({ required: true }) respuestas!: RespuestasEgs;
  @Input() soloLectura: boolean = false;
  // Mientras se guarda, nada se puede cambiar
  @Input() deshabilitada: boolean = false;
  @Output() cambio = new EventEmitter<void>();

  numero(clave: string): number | null {
    return numeroONull(this.respuestas[clave]);
  }

  opcion(clave: string): string | null {
    return textoOpcion(this.respuestas[clave]);
  }

  texto(clave: string): string {
    return textoOpcion(this.respuestas[clave]) ?? '';
  }

  marcada(clave: string, valor: string): boolean {
    const lista = this.respuestas[clave];
    return Array.isArray(lista) && lista.map(String).includes(valor);
  }

  cambiar(clave: string, valor: unknown) {
    this.respuestas[clave] = valor;
    this.cambio.emit();
  }

  // Como la web, las casillas se guardan como una lista con lo marcado
  alternar(clave: string, valor: string, marcada: boolean) {
    const lista = Array.isArray(this.respuestas[clave]) ? (this.respuestas[clave] as unknown[]).map(String) : [];
    const sin = lista.filter(otro => otro !== valor);
    this.cambiar(clave, marcada ? [...sin, valor] : sin);
  }

}
