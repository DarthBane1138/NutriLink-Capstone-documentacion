import { AfterViewInit, Component, ElementRef, Input, OnChanges, OnDestroy, SimpleChanges, ViewChild } from '@angular/core';
import { BarController, BarElement, CategoryScale, Chart, LinearScale, Plugin, Tooltip } from 'chart.js';
import { BarraAdecuacion, ZonaAdecuacion, limiteEje, porcentaje } from 'src/app/utils/registro-24-horas';

// Solo las piezas que usa este gráfico: así chart.js pesa menos
Chart.register(BarController, BarElement, LinearScale, CategoryScale, Tooltip);

type GraficoBarras = Chart<'bar', number[], string>;

type ColoresTema = {
  texto: string;
  grilla: string;
  linea: string;
  valor: string;
};

// Los colores de las barras de la web (patients/views.py:685-690). Se leen igual en el modo claro y en el oscuro.
const COLORES_ZONA: Record<ZonaAdecuacion, { fondo: string; borde: string }> = {
  baja: { fondo: 'rgba(255, 99, 132, 0.7)', borde: 'rgb(255, 99, 132)' },
  adecuada: { fondo: 'rgba(75, 192, 192, 0.7)', borde: 'rgb(75, 192, 192)' },
  alta: { fondo: 'rgba(255, 206, 86, 0.7)', borde: 'rgb(255, 206, 86)' }
};

// La franja de 90 a 110 % de la web
const COLOR_FRANJA = 'rgba(144, 238, 144, 0.25)';

// El % de adecuación de cada nutriente, como el gráfico de la web, que dibuja el servidor.
// Aquí lo dibuja el teléfono, con chart.js, como los gráficos de Evolución.
@Component({
  selector: 'app-grafico-adecuacion',
  templateUrl: './grafico-adecuacion.component.html',
  styleUrls: ['./grafico-adecuacion.component.scss'],
  standalone: false
})
export class GraficoAdecuacionComponent implements OnChanges, AfterViewInit, OnDestroy {

  // De menor a mayor %
  @Input() barras: BarraAdecuacion[] = [];

  @ViewChild('lienzo', { static: true }) lienzo?: ElementRef<HTMLCanvasElement>;

  private grafico: GraficoBarras | null = null;
  private vistaLista: boolean = false;

  // Unos 28 px por barra, más el eje: con los 13 nutrientes, 412 px
  get alto(): number {
    return Math.max(160, this.barras.length * 28 + 48);
  }

  ngOnChanges(cambios: SimpleChanges) {
    if (cambios['barras'] && this.vistaLista) {
      this.dibujar();
    }
  }

  // El lienzo existe recién aquí
  ngAfterViewInit() {
    this.vistaLista = true;
    this.dibujar();
  }

  ngOnDestroy() {
    this.destruir();
  }

  private dibujar() {
    this.destruir();
    if (!this.lienzo || this.barras.length === 0) {
      return;
    }
    // Los colores del modo claro u oscuro, que están en variables de CSS. Si se cambia el modo, la página se abre de nuevo.
    const colores: ColoresTema = {
      texto: colorDelTema('--nl-texto-suave', '#5F6E76'),
      grilla: colorDelTema('--nl-separador', '#E8EDF0'),
      linea: colorDelTema('--ion-color-success', '#2DD55B'),
      valor: colorDelTema('--ion-color-primary', '#173B4C')
    };
    const barras = this.barras;
    this.grafico = new Chart<'bar', number[], string>(this.lienzo.nativeElement, {
      type: 'bar',
      data: {
        labels: barras.map(barra => barra.nombre),
        datasets: [{
          data: barras.map(barra => barra.valor),
          backgroundColor: barras.map(barra => COLORES_ZONA[barra.zona].fondo),
          borderColor: barras.map(barra => COLORES_ZONA[barra.zona].borde),
          borderWidth: 1
        }]
      },
      options: {
        // Barras horizontales, con la más baja arriba, como la web
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        // Espacio para el valor de la barra más larga
        layout: { padding: { right: 28 } },
        plugins: {
          tooltip: {
            callbacks: {
              title: puntos => puntos[0]?.label ?? '',
              label: punto => porcentaje(punto.parsed.x)
            }
          }
        },
        scales: {
          x: {
            min: 0,
            max: limiteEje(barras),
            grid: { color: colores.grilla },
            // Sin el tope del eje como marca: no es un número redondo
            ticks: { color: colores.texto, includeBounds: false, maxTicksLimit: 6, callback: valor => `${Number(valor).toLocaleString('es-CL')} %` }
          },
          y: {
            grid: { display: false },
            ticks: { color: colores.texto }
          }
        }
      },
      plugins: [pluginAdecuacion(colores)]
    });
  }

  private destruir() {
    this.grafico?.destroy();
    this.grafico = null;
  }

}

// Como el gráfico de la web: la franja de 90 a 110 % va bajo las barras, y la línea punteada de 100 % y el valor de cada barra, sobre ellas
function pluginAdecuacion(colores: ColoresTema): Plugin<'bar'> {
  return {
    id: 'adecuacion',
    beforeDatasetsDraw: grafico => {
      const { ctx, chartArea, scales } = grafico;
      const desde = scales['x'].getPixelForValue(90);
      const hasta = scales['x'].getPixelForValue(110);
      ctx.save();
      ctx.fillStyle = COLOR_FRANJA;
      ctx.fillRect(desde, chartArea.top, hasta - desde, chartArea.bottom - chartArea.top);
      ctx.restore();
    },
    afterDatasetsDraw: grafico => {
      const { ctx, chartArea, scales } = grafico;
      const cien = scales['x'].getPixelForValue(100);
      ctx.save();
      ctx.strokeStyle = colores.linea;
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(cien, chartArea.top);
      ctx.lineTo(cien, chartArea.bottom);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = colores.valor;
      ctx.font = `bold 11px ${Chart.defaults.font.family ?? 'sans-serif'}`;
      ctx.textBaseline = 'middle';
      const valores = grafico.data.datasets[0]?.data ?? [];
      grafico.getDatasetMeta(0).data.forEach((barra, indice) => {
        ctx.fillText(porcentaje(valores[indice]), barra.x + 4, barra.y);
      });
      ctx.restore();
    }
  };
}

function colorDelTema(variable: string, porDefecto: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(variable).trim() || porDefecto;
}
