import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

import { IonicModule } from '@ionic/angular';

import { GlobalSubjetivaPageRoutingModule } from './global-subjetiva-routing.module';
import { GlobalSubjetivaPage } from './global-subjetiva.page';
import { CamposEgsComponent } from './campos-egs/campos-egs.component';
import { FichaHemodialisisComponent } from './ficha-hemodialisis/ficha-hemodialisis.component';
import { FichaHospitalizadoComponent } from './ficha-hospitalizado/ficha-hospitalizado.component';
import { FichaPredialisisComponent } from './ficha-predialisis/ficha-predialisis.component';
import { InfoGlobalSubjetivaComponent } from './info-global-subjetiva/info-global-subjetiva.component';

@NgModule({
  imports: [
    CommonModule,
    FormsModule,
    IonicModule,
    GlobalSubjetivaPageRoutingModule
  ],
  declarations: [
    GlobalSubjetivaPage,
    FichaHemodialisisComponent,
    FichaPredialisisComponent,
    FichaHospitalizadoComponent,
    CamposEgsComponent,
    InfoGlobalSubjetivaComponent
  ]
})
export class GlobalSubjetivaPageModule {}
