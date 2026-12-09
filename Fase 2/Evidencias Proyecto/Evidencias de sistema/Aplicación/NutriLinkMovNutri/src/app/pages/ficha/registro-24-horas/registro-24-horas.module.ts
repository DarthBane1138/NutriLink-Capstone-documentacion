import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

import { IonicModule } from '@ionic/angular';

import { Registro24HorasPageRoutingModule } from './registro-24-horas-routing.module';
import { Registro24HorasPage } from './registro-24-horas.page';
import { ElegirAlimentoComponent } from './elegir-alimento/elegir-alimento.component';
import { GraficoAdecuacionComponent } from './grafico-adecuacion/grafico-adecuacion.component';
import { TiempoComidaComponent } from './tiempo-comida/tiempo-comida.component';

@NgModule({
  imports: [
    CommonModule,
    FormsModule,
    IonicModule,
    Registro24HorasPageRoutingModule
  ],
  declarations: [
    Registro24HorasPage,
    GraficoAdecuacionComponent,
    TiempoComidaComponent,
    ElegirAlimentoComponent
  ]
})
export class Registro24HorasPageModule {}
