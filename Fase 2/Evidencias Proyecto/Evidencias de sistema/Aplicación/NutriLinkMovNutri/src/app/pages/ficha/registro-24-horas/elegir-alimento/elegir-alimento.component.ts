import { Component, Input, OnInit } from '@angular/core';
import { ModalController } from '@ionic/angular';
import { normalizar } from 'src/app/utils/personas';
import { AlimentoRegistro, porcionDe } from 'src/app/utils/registro-24-horas';

// El nombre sin tildes ni mayúsculas, calculado una vez: la lista puede tener miles de alimentos
type AlimentoBuscable = {
  alimento: AlimentoRegistro;
  clave: string;
};

// Una fila de la lista: el alimento, su porción y si ya está en el tiempo de comida
type Resultado = {
  alimento: AlimentoRegistro;
  porcion: string;
  yaEsta: boolean;
};

const MAXIMO_RESULTADOS = 50;

// El buscador de «Añadir alimento». La web usa una lista flotante con 40 resultados; aquí, el buscador de «Alimentos rechazados».
// Devuelve el alimento elegido al cerrarse.
@Component({
  selector: 'app-elegir-alimento',
  templateUrl: './elegir-alimento.component.html',
  styleUrls: ['./elegir-alimento.component.scss'],
  standalone: false
})
export class ElegirAlimentoComponent implements OnInit {

  @Input() alimentos: AlimentoRegistro[] = [];
  // Los que ya están en el tiempo de comida: la base guarda uno solo por tiempo
  @Input() idsEnElTiempo: number[] = [];

  busqueda: string = '';
  resultados: Resultado[] = [];
  coincidencias: number = 0;

  readonly maximo = MAXIMO_RESULTADOS;

  private buscables: AlimentoBuscable[] = [];
  private enElTiempo = new Set<number>();

  constructor(private modalController: ModalController) { }

  ngOnInit() {
    this.buscables = this.alimentos.map(alimento => ({ alimento, clave: normalizar(alimento.nombre_alimento) }));
    this.enElTiempo = new Set(this.idsEnElTiempo);
  }

  buscar(evento: Event) {
    this.busqueda = (evento.target as HTMLIonSearchbarElement).value ?? '';
    this.filtrar();
  }

  elegir(resultado: Resultado) {
    if (!resultado.yaEsta) {
      this.modalController.dismiss(resultado.alimento, 'confirm');
    }
  }

  cerrar() {
    this.modalController.dismiss(null, 'cancel');
  }

  porId(_indice: number, resultado: Resultado): number {
    return resultado.alimento.id_alimento;
  }

  // Cada palabra buscada, en cualquier parte del nombre. Sin búsqueda no muestra nada: serían miles de filas.
  private filtrar() {
    const palabras = normalizar(this.busqueda).split(/\s+/).filter(palabra => !!palabra);
    const coincidentes = palabras.length === 0
      ? []
      : this.buscables.filter(buscable => palabras.every(palabra => buscable.clave.includes(palabra)));
    this.coincidencias = coincidentes.length;
    this.resultados = coincidentes.slice(0, MAXIMO_RESULTADOS).map(({ alimento }) => ({
      alimento,
      porcion: porcionDe(alimento),
      yaEsta: this.enElTiempo.has(alimento.id_alimento)
    }));
  }

}
