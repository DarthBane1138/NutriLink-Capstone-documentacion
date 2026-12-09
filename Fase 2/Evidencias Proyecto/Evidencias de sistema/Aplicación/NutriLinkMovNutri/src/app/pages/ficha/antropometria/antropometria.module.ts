import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

import { IonicModule } from '@ionic/angular';

import { AntropometriaPageRoutingModule } from './antropometria-routing.module';
import { AntropometriaPage } from './antropometria.page';
import { DiagnosticosComponent } from './diagnosticos/diagnosticos.component';
import { EvolucionComponent } from './evolucion/evolucion.component';
import { PerinatalComponent } from './perinatal/perinatal.component';

@NgModule({
  imports: [
    CommonModule,
    FormsModule,
    IonicModule,
    AntropometriaPageRoutingModule
  ],
  declarations: [
    AntropometriaPage,
    DiagnosticosComponent,
    PerinatalComponent,
    EvolucionComponent
  ]
})
export class AntropometriaPageModule {}
