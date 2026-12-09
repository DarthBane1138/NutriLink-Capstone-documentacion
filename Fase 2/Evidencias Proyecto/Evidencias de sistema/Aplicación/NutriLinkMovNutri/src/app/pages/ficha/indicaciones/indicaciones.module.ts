import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

import { IonicModule } from '@ionic/angular';

import { IndicacionesPageRoutingModule } from './indicaciones-routing.module';
import { IndicacionesPage } from './indicaciones.page';
import { AdecuacionMinutaComponent } from './adecuacion-minuta/adecuacion-minuta.component';
import { InsulinaEjercicioComponent } from './insulina-ejercicio/insulina-ejercicio.component';
import { MinutaGeneradaComponent } from './minuta-generada/minuta-generada.component';
import { PorcionesMinutaComponent } from './porciones-minuta/porciones-minuta.component';
import { TiempoMinutaComponent } from './tiempo-minuta/tiempo-minuta.component';

@NgModule({
  imports: [
    CommonModule,
    FormsModule,
    IonicModule,
    IndicacionesPageRoutingModule
  ],
  declarations: [
    IndicacionesPage,
    AdecuacionMinutaComponent,
    PorcionesMinutaComponent,
    TiempoMinutaComponent,
    MinutaGeneradaComponent,
    InsulinaEjercicioComponent
  ]
})
export class IndicacionesPageModule {}
