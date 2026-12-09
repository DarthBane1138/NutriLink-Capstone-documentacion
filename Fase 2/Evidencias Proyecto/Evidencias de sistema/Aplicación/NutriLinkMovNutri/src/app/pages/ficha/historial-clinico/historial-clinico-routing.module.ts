import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';

import { cambiosGuard } from 'src/app/guards/cambios.guard';
import { HistorialClinicoPage } from './historial-clinico.page';

const routes: Routes = [
  {
    path: '',
    component: HistorialClinicoPage,
    // Va aquí y no en app-routing: canDeactivate recibe el componente de esta ruta
    canDeactivate: [cambiosGuard]
  }
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule]
})
export class HistorialClinicoPageRoutingModule {}
