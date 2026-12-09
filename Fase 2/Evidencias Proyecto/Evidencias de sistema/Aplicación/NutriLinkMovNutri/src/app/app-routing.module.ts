import { NgModule } from '@angular/core';
import { PreloadAllModules, RouterModule, Routes } from '@angular/router';
import { conSesionGuard, sinSesionGuard } from './guards/sesion.guard';

const routes: Routes = [
  // Al abrir la app, la bienvenida, que después lleva a Citas de hoy o al inicio de sesión
  {
    path: '',
    redirectTo: 'bienvenida',
    pathMatch: 'full'
  },
  {
    path: 'bienvenida',
    loadChildren: () => import('./pages/bienvenida/bienvenida.module').then(m => m.BienvenidaPageModule)
  },
  {
    path: 'login',
    canActivate: [sinSesionGuard],
    loadChildren: () => import('./pages/login/login.module').then(m => m.LoginPageModule)
  },
  {
    path: 'citas-hoy',
    canActivate: [conSesionGuard],
    loadChildren: () => import('./pages/citas-hoy/citas-hoy.module').then(m => m.CitasHoyPageModule)
  },
  {
    path: 'pacientes',
    canActivate: [conSesionGuard],
    loadChildren: () => import('./pages/pacientes/pacientes.module').then(m => m.PacientesPageModule)
  },
  {
    path: 'perfil',
    canActivate: [conSesionGuard],
    loadChildren: () => import('./pages/perfil/perfil.module').then(m => m.PerfilPageModule)
  },
  // Antes que 'ficha/:id', para que esa ruta no las tome primero
  {
    path: 'ficha/:id/historial-clinico',
    canActivate: [conSesionGuard],
    loadChildren: () => import('./pages/ficha/historial-clinico/historial-clinico.module').then(m => m.HistorialClinicoPageModule)
  },
  {
    path: 'ficha/:id/antropometria',
    canActivate: [conSesionGuard],
    loadChildren: () => import('./pages/ficha/antropometria/antropometria.module').then(m => m.AntropometriaPageModule)
  },
  {
    path: 'ficha/:id/requerimientos',
    canActivate: [conSesionGuard],
    loadChildren: () => import('./pages/ficha/requerimientos/requerimientos.module').then(m => m.RequerimientosPageModule)
  },
  {
    path: 'ficha/:id/registro-24-horas',
    canActivate: [conSesionGuard],
    loadChildren: () => import('./pages/ficha/registro-24-horas/registro-24-horas.module').then(m => m.Registro24HorasPageModule)
  },
  {
    path: 'ficha/:id/tendencia-consumo',
    canActivate: [conSesionGuard],
    loadChildren: () => import('./pages/ficha/tendencia-consumo/tendencia-consumo.module').then(m => m.TendenciaConsumoPageModule)
  },
  {
    path: 'ficha/:id/global-subjetiva',
    canActivate: [conSesionGuard],
    loadChildren: () => import('./pages/ficha/global-subjetiva/global-subjetiva.module').then(m => m.GlobalSubjetivaPageModule)
  },
  {
    path: 'ficha/:id/indicaciones',
    canActivate: [conSesionGuard],
    loadChildren: () => import('./pages/ficha/indicaciones/indicaciones.module').then(m => m.IndicacionesPageModule)
  },
  {
    path: 'ficha/:id/examenes',
    canActivate: [conSesionGuard],
    loadChildren: () => import('./pages/ficha/examenes/examenes.module').then(m => m.ExamenesPageModule)
  },
  {
    path: 'ficha/:id',
    canActivate: [conSesionGuard],
    loadChildren: () => import('./pages/ficha/ficha.module').then(m => m.FichaPageModule)
  }
];

@NgModule({
  imports: [
    RouterModule.forRoot(routes, { preloadingStrategy: PreloadAllModules })
  ],
  exports: [RouterModule]
})
export class AppRoutingModule {}
