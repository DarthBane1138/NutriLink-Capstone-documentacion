import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';

import { cambiosGuard } from 'src/app/guards/cambios.guard';
import { AntropometriaPage } from './antropometria.page';

const routes: Routes = [
  {
    path: '',
    component: AntropometriaPage,
    // Va aquí y no en app-routing: canDeactivate recibe el componente de esta ruta
    canDeactivate: [cambiosGuard]
  }
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule]
})
export class AntropometriaPageRoutingModule {}
