import { AfterViewInit, Component, ElementRef, Input, OnChanges, OnDestroy, SimpleChanges, ViewChild } from '@angular/core';
import { CategoryScale, Chart, LineController, LineElement, LinearScale, PointElement, Tooltip } from 'chart.js';
import { lastValueFrom } from 'rxjs';
import { AntropometriaService } from 'src/app/services/antropometria.service';
import { RegistroAntropometria } from 'src/app/utils/antropometria';
import { mensajeDeError } from 'src/app/utils/errores';
import { SerieEvolucion, fechasConPliegues, seriesEvolucion } from 'src/app/utils/evolucion';
import { fechaATexto } from 'src/app/utils/fechas';
import { numeroONull } from 'src/app/utils/historial';

// Solo las piezas que usan estos gráficos: así chart.js pesa menos
Chart.register(LineController, LineElement, PointElement, LinearScale, CategoryScale, Tooltip);

// Una línea con un valor por fecha; null donde no hay
type GraficoLinea = Chart<'line', (number | null)[], string>;

// La evolución del IMC, el peso y el % de grasa, como los gráficos de la web, que dibuja el servidor.
// Aquí los dibuja el teléfono, con chart.js, la librería de NutriLinkMov.
@Component({
  selector: 'app-evolucion',
  templateUrl: './evolucion.component.html',
  styleUrls: ['./evolucion.component.scss'],
  standalone: false
})
export class EvolucionComponent implements OnChanges, AfterViewInit, OnDestroy {

  @Input() idPaciente: number = 0;
  // Los registros que la página ya cargó, de la más reciente a la más antigua. Cambian al guardar las medidas.
  @Input() registros: RegistroAntropometria[] = [];

  @ViewChild('lienzoImc', { static: true }) lienzoImc?: ElementRef<HTMLCanvasElement>;
  @ViewChild('lienzoPeso', { static: true }) lienzoPeso?: ElementRef<HTMLCanvasElement>;
  @ViewChild('lienzoGrasa', { static: true }) lienzoGrasa?: ElementRef<HTMLCanvasElement>;

  serie: SerieEvolucion = seriesEvolucion([]);
  // El % de grasa que guardó la base en cada fecha de la serie; null donde no hay
  grasa: (number | null)[] = [];
  cargandoGrasa: boolean = false;
  errorGrasa: string = '';

  private graficos: GraficoLinea[] = [];
  private graficoGrasa: GraficoLinea | null = null;
  private vistaLista: boolean = false;
  // Si los registros cambian antes de que llegue el % de grasa, solo vale lo último
  private consulta: number = 0;

  constructor(private antropometria: AntropometriaService) { }

  get hayGrasa(): boolean {
    return this.grasa.some(valor => valor !== null);
  }

  // El % de grasa se pide aquí y no al terminar la vista: cambiar lo que muestra la vista ya revisada da error en desarrollo
  ngOnChanges(cambios: SimpleChanges) {
    if (cambios['registros']) {
      this.serie = seriesEvolucion(this.registros);
      this.grasa = this.serie.fechas.map(() => null);
      if (this.vistaLista) {
        this.dibujar();
      }
      this.cargarGrasa();
    }
  }

  // Los lienzos existen recién aquí
  ngAfterViewInit() {
    this.vistaLista = true;
    this.dibujar();
  }

  ngOnDestroy() {
    this.consulta++;
    this.destruir();
  }

  // Una petición por fecha con los cuatro pliegues, todas a la vez
  async cargarGrasa() {
    const consulta = ++this.consulta;
    const fechas = fechasConPliegues(this.registros);
    this.errorGrasa = '';
    if (fechas.length === 0) {
      this.cargandoGrasa = false;
      return;
    }

    this.cargandoGrasa = true;
    try {
      const datos = await Promise.all(fechas.map(fecha =>
        lastValueFrom(this.antropometria.obtenerDiagnosticosAdulto(this.idPaciente, fecha))
      ));
      if (consulta !== this.consulta) {
        return;
      }
      const porFecha = new Map(fechas.map((fecha, indice) => [fecha, numeroONull(datos[indice]?.porc_grasa?.calculado)]));
      this.grasa = this.serie.fechas.map(fecha => porFecha.get(fecha) ?? null);
      if (this.graficoGrasa) {
        this.graficoGrasa.data.datasets[0].data = this.grasa;
        this.graficoGrasa.update();
      }
    } catch (error) {
      if (consulta === this.consulta) {
        this.errorGrasa = mensajeDeError(error, 'No se pudo cargar el % de grasa. Intenta nuevamente.');
      }
    } finally {
      if (consulta === this.consulta) {
        this.cargandoGrasa = false;
      }
    }
  }

  private dibujar() {
    this.destruir();
    if (this.serie.fechas.length === 0) {
      return;
    }
    // Los colores del modo claro u oscuro, que están en variables de CSS. Si se cambia el modo, la página se abre de nuevo.
    const colores = {
      linea: colorDelTema('--ion-color-primary', '#173B4C'),
      texto: colorDelTema('--nl-texto-suave', '#5F6E76'),
      grilla: colorDelTema('--nl-separador', '#E8EDF0')
    };
    const imc = this.grafico(this.lienzoImc, this.serie.imc, 'kg/m²', colores);
    const peso = this.grafico(this.lienzoPeso, this.serie.peso, 'kg', colores);
    this.graficoGrasa = this.grafico(this.lienzoGrasa, this.grasa, '%', colores);
    this.graficos = [imc, peso, this.graficoGrasa].filter((grafico): grafico is GraficoLinea => grafico !== null);
  }

  // Una línea con puntos, como la web. Al tocar un punto se ven su fecha y su valor.
  private grafico(
    lienzo: ElementRef<HTMLCanvasElement> | undefined,
    valores: (number | null)[],
    unidad: string,
    colores: { linea: string; texto: string; grilla: string }
  ): GraficoLinea | null {
    if (!lienzo) {
      return null;
    }
    const fechas = this.serie.fechas;
    return new Chart<'line', (number | null)[], string>(lienzo.nativeElement, {
      type: 'line',
      data: {
        labels: this.serie.etiquetas,
        datasets: [{
          data: valores,
          borderColor: colores.linea,
          backgroundColor: colores.linea,
          borderWidth: 2,
          pointRadius: 4,
          pointHoverRadius: 6,
          // Una fecha sin valor no corta la línea
          spanGaps: true
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        plugins: {
          tooltip: {
            callbacks: {
              title: puntos => fechaATexto(fechas[puntos[0]?.dataIndex ?? 0]),
              label: punto => `${conComa(punto.parsed.y)} ${unidad}`
            }
          }
        },
        scales: {
          x: { grid: { display: false }, ticks: { color: colores.texto, maxRotation: 0, autoSkip: true } },
          y: { grid: { color: colores.grilla }, ticks: { color: colores.texto, callback: valor => conComa(Number(valor)) } }
        }
      }
    });
  }

  private destruir() {
    this.graficos.forEach(grafico => grafico.destroy());
    this.graficos = [];
    this.graficoGrasa = null;
  }

}

function colorDelTema(variable: string, porDefecto: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(variable).trim() || porDefecto;
}

// Con coma decimal y hasta dos decimales, como el resto de la app
function conComa(valor: number | null): string {
  return valor === null || !Number.isFinite(valor) ? '—' : valor.toLocaleString('es-CL', { maximumFractionDigits: 2 });
}
