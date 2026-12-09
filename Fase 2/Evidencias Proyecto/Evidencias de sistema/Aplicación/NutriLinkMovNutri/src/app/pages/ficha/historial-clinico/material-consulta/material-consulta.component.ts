import { Component, Input, OnInit } from '@angular/core';
import { lastValueFrom } from 'rxjs';
import { HistorialService } from 'src/app/services/historial.service';
import { FilaMaterial, SECCIONES_MATERIAL, TipoMaterial, filasDelMaterial } from 'src/app/utils/material-consulta';

type SeccionMaterial = {
  titulo: string;
  filas: FilaMaterial[];
  error: boolean;
};

// Los textos de la web
const AYUDA: Record<TipoMaterial, string> = {
  embarazo: 'Vacunas, suplementos, PNAC y ganancia de peso del embarazo. No bloquean la pauta de alimentación.',
  pediatrico: 'Vacunas, controles, suplementos, PNAC y reconstitución. No bloquean la pauta de alimentación.'
};

// El material de consulta, solo para leer. Se crea al abrir su sección: la web pide los 7 catálogos siempre, aunque el paciente sea adulto.
@Component({
  selector: 'app-material-consulta',
  templateUrl: './material-consulta.component.html',
  styleUrls: ['./material-consulta.component.scss'],
  standalone: false
})
export class MaterialConsultaComponent implements OnInit {

  @Input() tipo: TipoMaterial = 'pediatrico';
  @Input() sexo: string | null = null;   // para los incrementos OMS

  secciones: SeccionMaterial[] = [];
  cargando: boolean = false;
  cargado: boolean = false;

  constructor(private historial: HistorialService) { }

  ngOnInit() {
    this.cargar();
  }

  get ayuda(): string {
    return AYUDA[this.tipo];
  }

  get hayErrores(): boolean {
    return this.secciones.some(seccion => seccion.error);
  }

  // Cada catálogo por su lado: si uno falla, los demás se muestran igual. Los que ya llegaron no se piden de nuevo.
  async cargar() {
    if (this.cargando) {
      return;
    }

    this.cargando = true;
    this.secciones = await Promise.all(SECCIONES_MATERIAL[this.tipo].map(async ({ catalogo, titulo }) => {
      try {
        const filas = await lastValueFrom(this.historial.obtenerCatalogo(catalogo, this.sexo));
        return { titulo, filas: filasDelMaterial(this.tipo, catalogo, filas), error: false };
      } catch {
        return { titulo, filas: [], error: true };
      }
    }));
    this.cargado = true;
    this.cargando = false;
  }

}
