import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';

import { IonicModule } from '@ionic/angular';

import { SharedModule } from 'src/app/components/shared.module';
import { CitasHoyPageRoutingModule } from './citas-hoy-routing.module';
import { CitasHoyPage } from './citas-hoy.page';

@NgModule({
  imports: [
    CommonModule,
    IonicModule,
    SharedModule,
    CitasHoyPageRoutingModule
  ],
  declarations: [CitasHoyPage]
})
export class CitasHoyPageModule {}
