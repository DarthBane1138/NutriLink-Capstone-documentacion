import { Component, Input, OnInit } from '@angular/core';
import { lastValueFrom } from 'rxjs';
import { HistorialService } from 'src/app/services/historial.service';
import { mensajeDeError } from 'src/app/utils/errores';
import { FilaPerinatal, filasPerinatal } from 'src/app/utils/perinatal';

// El perfil perinatal del recién nacido, como en la web. Solo se lee:
// los datos de nacimiento se anotan en el historial clínico, y la base los clasifica al guardarlos.
@Component({
  selector: 'app-perinatal',
  templateUrl: './perinatal.component.html',
  styleUrls: ['./perinatal.component.scss'],
  standalone: false
})
export class PerinatalComponent implements OnInit {

  @Input() idPaciente: number = 0;

  filas: FilaPerinatal[] = [];
  cargando: boolean = false;
  mensajeError: string = '';

  constructor(private historial: HistorialService) { }

  // Se crea al abrir la sección: ahí se piden los datos
  ngOnInit() {
    this.cargar();
  }

  async cargar() {
    if (this.cargando) {
      return;
    }

    this.cargando = true;
    this.mensajeError = '';
    try {
      // Sin perfil, la API responde 404 y el servicio entrega null: todo queda en '—', como en la web
      const perfil = await lastValueFrom(this.historial.obtenerPerfilPediatrico(this.idPaciente));
      this.filas = filasPerinatal(perfil);
    } catch (error) {
      this.filas = [];
      this.mensajeError = mensajeDeError(error, 'No se pudo cargar el perfil perinatal. Intenta nuevamente.');
    } finally {
      this.cargando = false;
    }
  }

}
