import { Component, Input, OnChanges, SimpleChanges } from '@angular/core';
import { lastValueFrom } from 'rxjs';
import { AntropometriaService } from 'src/app/services/antropometria.service';
import { FilaDiagnostico, GrupoDiagnostico, diagnosticosAdulto, diagnosticosPediatricos } from 'src/app/utils/antropometria';
import { mensajeDeError } from 'src/app/utils/errores';
import { fechaLarga } from 'src/app/utils/fechas';

// Los diagnósticos de una fecha, como «Buscar diagnósticos» de la web. Solo se leen.
// Adulto: los seis indicadores con su diagnóstico. Menor de 18: el panel de puntajes z y clasificaciones.
@Component({
  selector: 'app-diagnosticos',
  templateUrl: './diagnosticos.component.html',
  styleUrls: ['./diagnosticos.component.scss'],
  standalone: false
})
export class DiagnosticosComponent implements OnChanges {

  @Input() idPaciente: number = 0;
  @Input() esMenor18: boolean = false;
  // 'YYYY-MM-DD', de la más reciente a la más antigua. Cambia cuando la pantalla se recarga después de guardar.
  @Input() fechas: string[] = [];

  opciones: { fecha: string; texto: string }[] = [];
  fecha: string | null = null;
  adulto: FilaDiagnostico[] | null = null;
  pediatrico: GrupoDiagnostico[] | null = null;
  sinDatos: boolean = false;
  cargando: boolean = false;
  mensajeError: string = '';

  // Si se cambia de fecha antes de que llegue la respuesta anterior, solo se muestra la última
  private consulta: number = 0;

  constructor(private antropometria: AntropometriaService) { }

  // Como la web: al entrar, la fecha más reciente
  ngOnChanges(cambios: SimpleChanges) {
    if (cambios['fechas']) {
      this.opciones = this.fechas.map(fecha => ({ fecha, texto: fechaLarga(fecha) }));
      this.fecha = this.fechas[0] ?? null;
      this.cargar();
    }
  }

  elegirFecha(fecha: string) {
    this.fecha = fecha;
    this.cargar();
  }

  async cargar() {
    const consulta = ++this.consulta;
    this.adulto = null;
    this.pediatrico = null;
    this.sinDatos = false;
    this.mensajeError = '';
    if (!this.fecha) {
      return;
    }

    this.cargando = true;
    try {
      if (this.esMenor18) {
        const datos = await lastValueFrom(this.antropometria.obtenerPediatrica(this.idPaciente, this.fecha));
        if (consulta !== this.consulta) {
          return;
        }
        this.pediatrico = datos ? diagnosticosPediatricos(datos) : null;
        this.sinDatos = !datos;
      } else {
        const datos = await lastValueFrom(this.antropometria.obtenerDiagnosticosAdulto(this.idPaciente, this.fecha));
        if (consulta !== this.consulta) {
          return;
        }
        this.adulto = datos ? diagnosticosAdulto(datos) : null;
        this.sinDatos = !datos;
      }
    } catch (error) {
      if (consulta === this.consulta) {
        this.mensajeError = mensajeDeError(error, 'No se pudieron cargar los diagnósticos. Intenta nuevamente.');
      }
    } finally {
      if (consulta === this.consulta) {
        this.cargando = false;
      }
    }
  }

}
