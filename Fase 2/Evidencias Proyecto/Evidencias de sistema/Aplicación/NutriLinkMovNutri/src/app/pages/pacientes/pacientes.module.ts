import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';

import { IonicModule } from '@ionic/angular';

import { SharedModule } from 'src/app/components/shared.module';
import { PacientesPageRoutingModule } from './pacientes-routing.module';
import { PacientesPage } from './pacientes.page';

@NgModule({
  imports: [
    CommonModule,
    IonicModule,
    SharedModule,
    PacientesPageRoutingModule
  ],
  declarations: [PacientesPage]
})
export class PacientesPageModule {}
