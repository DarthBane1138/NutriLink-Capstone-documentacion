import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';

import { cambiosGuard } from 'src/app/guards/cambios.guard';
import { IndicacionesPage } from './indicaciones.page';

const routes: Routes = [
  {
    path: '',
    component: IndicacionesPage,
    // Desde la etapa 2 la minuta actual se edita. Va aquí y no en app-routing: canDeactivate recibe el componente de esta ruta.
    canDeactivate: [cambiosGuard]
  }
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule]
})
export class IndicacionesPageRoutingModule {}
