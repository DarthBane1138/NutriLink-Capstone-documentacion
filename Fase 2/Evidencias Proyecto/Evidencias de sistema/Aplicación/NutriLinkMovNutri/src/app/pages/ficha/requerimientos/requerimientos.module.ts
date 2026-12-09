import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

import { IonicModule } from '@ionic/angular';

import { RequerimientosPageRoutingModule } from './requerimientos-routing.module';
import { RequerimientosPage } from './requerimientos.page';
import { RequerimientoAdultoComponent } from './adulto/requerimiento-adulto.component';
import { PrescripcionFormulaComponent } from './formula/prescripcion-formula.component';
import { RequerimientoPediatricoComponent } from './pediatrico/requerimiento-pediatrico.component';

@NgModule({
  imports: [
    CommonModule,
    FormsModule,
    IonicModule,
    RequerimientosPageRoutingModule
  ],
  declarations: [
    RequerimientosPage,
    RequerimientoAdultoComponent,
    RequerimientoPediatricoComponent,
    PrescripcionFormulaComponent
  ]
})
export class RequerimientosPageModule {}
