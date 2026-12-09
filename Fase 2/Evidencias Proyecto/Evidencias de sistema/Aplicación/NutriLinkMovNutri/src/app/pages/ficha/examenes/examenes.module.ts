import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

import { IonicModule } from '@ionic/angular';

import { ExamenesPageRoutingModule } from './examenes-routing.module';
import { ExamenesPage } from './examenes.page';
import { SubirExamenComponent } from './subir-examen/subir-examen.component';

@NgModule({
  imports: [
    CommonModule,
    FormsModule,
    IonicModule,
    ExamenesPageRoutingModule
  ],
  declarations: [
    ExamenesPage,
    SubirExamenComponent
  ]
})
export class ExamenesPageModule {}
