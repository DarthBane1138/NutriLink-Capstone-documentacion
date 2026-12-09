import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

import { IonicModule } from '@ionic/angular';

import { AlimentosRechazadosComponent } from './alimentos-rechazados/alimentos-rechazados.component';
import { RegistrarRechazoComponent } from './alimentos-rechazados/registrar-rechazo.component';
import { HistorialClinicoPageRoutingModule } from './historial-clinico-routing.module';
import { HistorialClinicoPage } from './historial-clinico.page';
import { MaduracionPuberalComponent } from './maduracion-puberal/maduracion-puberal.component';
import { MaterialConsultaComponent } from './material-consulta/material-consulta.component';

@NgModule({
  imports: [
    CommonModule,
    FormsModule,
    IonicModule,
    HistorialClinicoPageRoutingModule
  ],
  declarations: [
    HistorialClinicoPage,
    AlimentosRechazadosComponent,
    RegistrarRechazoComponent,
    MaduracionPuberalComponent,
    MaterialConsultaComponent
  ]
})
export class HistorialClinicoPageModule {}
