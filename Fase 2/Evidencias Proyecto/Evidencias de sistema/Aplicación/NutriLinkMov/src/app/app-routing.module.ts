import { NgModule } from '@angular/core';
import { PreloadAllModules, RouterModule, Routes } from '@angular/router';

const routes: Routes = [
  {
    path: '',
    redirectTo: 'bienvenida',
    pathMatch: 'full'
  },
  {
    path: 'home',
    loadChildren: () => import('./pages/home/home.module').then( m => m.HomePageModule)
  },
  {
    path: 'agenda',
    loadChildren: () => import('./pages/agenda/agenda.module').then( m => m.AgendaPageModule)
  },
  {
    path: 'bienvenida',
    loadChildren: () => import('./pages/bienvenida/bienvenida.module').then( m => m.BienvenidaPageModule)
  },
  {
    path: 'datos-antropometricos',
    loadChildren: () => import('./pages/datos-antropometricos/datos-antropometricos.module').then( m => m.DatosAntropometricosPageModule)
  },
  {
    path: 'estadisticas',
    loadChildren: () => import('./pages/estadisticas/estadisticas.module').then( m => m.EstadisticasPageModule)
  },
  {
    path: 'login',
    loadChildren: () => import('./pages/login/login.module').then( m => m.LoginPageModule)
  },
  {
    path: 'nutricionistas',
    loadChildren: () => import('./pages/nutricionistas/nutricionistas.module').then( m => m.NutricionistasPageModule)
  },
  {
    path: 'perfil',
    loadChildren: () => import('./pages/perfil/perfil.module').then( m => m.PerfilPageModule)
  },
  {
    path: 'plan-nutricional',
    loadChildren: () => import('./pages/plan-nutricional/plan-nutricional.module').then( m => m.PlanNutricionalPageModule)
  },
  {
    path: 'examenes',
    loadChildren: () => import('./pages/examenes/examenes.module').then( m => m.ExamenesPageModule)
  },
  {
    path: 'chat',
    loadChildren: () => import('./pages/chat/chat.module').then( m => m.ChatPageModule)
  },
  {
    path: 'chat/:idNutricionista',
    loadChildren: () => import('./pages/chat-conversacion/chat-conversacion.module').then( m => m.ChatConversacionPageModule)
  },
  {
    path: 'videollamada/:idNutricionista',
    loadChildren: () => import('./pages/videollamada/videollamada.module').then( m => m.VideollamadaPageModule)
  },
];

@NgModule({
  imports: [
    RouterModule.forRoot(routes, { preloadingStrategy: PreloadAllModules })
  ],
  exports: [RouterModule]
})
export class AppRoutingModule { }
