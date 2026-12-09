import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';

import { CitasHoyPage } from './citas-hoy.page';

const routes: Routes = [
  {
    path: '',
    component: CitasHoyPage
  }
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule]
})
export class CitasHoyPageRoutingModule {}
