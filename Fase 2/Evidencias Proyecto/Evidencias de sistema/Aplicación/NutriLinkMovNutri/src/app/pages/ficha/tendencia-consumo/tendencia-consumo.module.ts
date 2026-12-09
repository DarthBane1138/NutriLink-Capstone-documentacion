import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

import { IonicModule } from '@ionic/angular';

import { TendenciaConsumoPageRoutingModule } from './tendencia-consumo-routing.module';
import { TendenciaConsumoPage } from './tendencia-consumo.page';
import { HistorialTendenciaComponent } from './historial-tendencia/historial-tendencia.component';
import { InfoTendenciaComponent } from './info-tendencia/info-tendencia.component';
import { PreguntaAlimentoComponent } from './pregunta-alimento/pregunta-alimento.component';
import { ResultadoIcaComponent } from './resultado-ica/resultado-ica.component';

@NgModule({
  imports: [
    CommonModule,
    FormsModule,
    IonicModule,
    TendenciaConsumoPageRoutingModule
  ],
  declarations: [
    TendenciaConsumoPage,
    PreguntaAlimentoComponent,
    ResultadoIcaComponent,
    HistorialTendenciaComponent,
    InfoTendenciaComponent
  ]
})
export class TendenciaConsumoPageModule {}
