import { Component, OnInit } from '@angular/core';
import { lastValueFrom } from 'rxjs';
import { ApiService } from 'src/app/services/api.service';
import { SesionService } from 'src/app/services/sesion.service';

@Component({
  selector: 'app-nutricionistas',
  templateUrl: './nutricionistas.page.html',
  styleUrls: ['./nutricionistas.page.scss'],
  standalone: false
})
export class NutricionistasPage implements OnInit {

  listaNutricionistas: any [] = []

  id_paciente: number = 0;

  constructor(private api: ApiService, private sesion: SesionService) { }

  ngOnInit() {
    this.id_paciente = this.sesion.obtenerIdPaciente();
    this.verNutricionistas();
  }

  async verNutricionistas() {
    this.listaNutricionistas = []
    const json: any = await lastValueFrom(this.api.obtencionNutricionistas());
    for (const nutri of json) {
      const id_nutricionista = nutri.id_nutricionista;
      const nutricionista: any = {
        id_nutricionista: id_nutricionista,
        primer_nombre: nutri.primer_nombre,
        apellido_p: nutri.apellido_materno,
        correo: nutri.correo,
        especialidades: []
      };
      nutricionista.especialidades = await lastValueFrom(this.api.obtenerEspecialidadesNutricionista(id_nutricionista));
      this.listaNutricionistas.push(nutricionista);
    }
  }

}
