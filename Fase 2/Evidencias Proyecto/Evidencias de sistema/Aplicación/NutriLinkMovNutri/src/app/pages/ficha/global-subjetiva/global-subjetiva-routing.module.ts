import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';

import { cambiosGuard } from 'src/app/guards/cambios.guard';
import { GlobalSubjetivaPage } from './global-subjetiva.page';

const routes: Routes = [
  {
    path: '',
    component: GlobalSubjetivaPage,
    // Va aquí y no en app-routing: canDeactivate recibe el componente de esta ruta
    canDeactivate: [cambiosGuard]
  }
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule]
})
export class GlobalSubjetivaPageRoutingModule {}
