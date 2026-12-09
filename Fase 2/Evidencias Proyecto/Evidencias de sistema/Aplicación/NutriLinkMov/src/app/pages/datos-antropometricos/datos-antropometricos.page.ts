import { Component, OnInit } from '@angular/core';
import { lastValueFrom } from 'rxjs';
import { ApiService } from 'src/app/services/api.service';
import { SesionService } from 'src/app/services/sesion.service';
import { AlertController } from '@ionic/angular';
import { fechaLarga } from 'src/app/utils/fechas';

@Component({
  selector: 'app-datos-antropometricos',
  templateUrl: './datos-antropometricos.page.html',
  styleUrls: ['./datos-antropometricos.page.scss'],
  standalone: false
})
export class DatosAntropometricosPage implements OnInit {

  peso: number = 0;
  talla: number = 0;
  cintura: number = 0;
  brazo: number = 0;
  tricipital: number = 0;
  bicipital: number = 0;
  suprailiaco: number = 0;
  subescapular: number = 0;
  id_paciente: number = 0;
  nombre_paciente: string = '';
  fecha: string = '';
  registrosAntropometria: any[] = [];
  calculosAntropometricos: any = null;
  mensajeErrorCalculos: string = '';
  diagnosticosAntropometricos: string[] = [];
  mensajeErrorDiagnosticos: string = '';
  mostrarTodasFechas: boolean = false;  // NUEVO

  constructor(private api: ApiService, private sesion: SesionService, private alertController: AlertController) { }

  ngOnInit() {
    this.id_paciente = this.sesion.obtenerIdPaciente();
    this.cargarNombrePaciente();
    this.verAntropometria(this.id_paciente);
  }

  async cargarNombrePaciente() {
  try {
    const paciente: any = await lastValueFrom(this.api.obtenerPaciente(this.id_paciente));
    this.nombre_paciente = `${paciente.primer_nombre} ${paciente.apellido_paterno}`;
  } catch (error) {
    console.error('Error al obtener el nombre del paciente:', error);
  }
}

  async verAntropometria(id_paciente: number) {
    try {
      const datos = this.api.obtenerAntropometria(id_paciente);
      const respuesta: any = await lastValueFrom(datos);

      if (respuesta.status === 'ok') {
        const registros = respuesta.datos;

        this.registrosAntropometria = [];

        for (const dato of registros) {
          const fechaISO = dato.fecha ? dato.fecha.slice(0, 10) : ''; // YYYY-MM-DD

          this.registrosAntropometria.push({
            fecha: fechaISO,
            fechaNatural: this.formatearFechaNatural(fechaISO),
            peso: dato.peso_kg,
            talla: dato.talla_cm,
            cintura: dato.circunferencia_cintura_cm,
            brazo: dato.perimetro_braquial_mm,
            tricipital: dato.pliegue_tricipital_mm,
            bicipital: dato.pliegue_bicipital_mm,
            suprailiaco: dato.pliegue_suprailiaco_mm,
            subescapular: dato.pliegue_subescapular_mm
          });
        }

        // Opcional: mostrar el primero por defecto
        if (this.registrosAntropometria.length > 0) {
          this.mostrarRegistro(this.registrosAntropometria[0]);
        }

      } else {
        this.mostrarAlerta('Error', respuesta.mensaje);
      }

    } catch (error: any) {
      console.error("PLF: Error inesperado:", JSON.stringify(error, null, 2));
      if (error?.error?.mensaje) {
        this.mostrarAlerta('Error', error.error.mensaje);
      } else {
        this.mostrarAlerta('Error', 'No se pudo conectar con el servidor.');
      }
    }
  }

  // Nueva función
  mostrarRegistro(registro: any) {
    this.fecha = registro.fecha;
    this.peso = registro.peso;
    this.talla = registro.talla;
    this.cintura = registro.cintura;
    this.brazo = registro.brazo;
    this.tricipital = registro.tricipital;
    this.bicipital = registro.bicipital;
    this.suprailiaco = registro.suprailiaco;
    this.subescapular = registro.subescapular;

    // Limpiar resultados anteriores
    this.calculosAntropometricos = null;
    this.mensajeErrorCalculos = '';
    this.diagnosticosAntropometricos = [];
    this.mensajeErrorDiagnosticos = '';

    // registro.fecha ya viene como YYYY-MM-DD, el formato que espera la API
    const fechaFormatoApi = registro.fecha;

    // Llamar a los cálculos antropométricos
    this.api.obtenerCalculosAntropometricos(this.id_paciente, fechaFormatoApi)
      .subscribe({
        next: (resp) => {
          if (resp.status === 'success') {
            this.calculosAntropometricos = resp.data;
          } else {
            this.mensajeErrorCalculos = resp.mensaje || 'No se pudieron obtener los cálculos.';
          }
        },
        error: (err) => {
          console.error('Error al obtener cálculos antropométricos:', err);
          this.mensajeErrorCalculos = 'Error al conectar con el servidor de cálculos.';
        }
      });

    // Llamar a los diagnósticos antropométricos
    this.api.obtenerDiagnosticosAntropometricos(this.id_paciente, fechaFormatoApi)
      .subscribe({
        next: (resp) => {
          if (resp.status === 'success') {
            const diagnosticosArray = resp.data?.diagnosticos || [];

            this.diagnosticosAntropometricos = diagnosticosArray.map((item: any) => item.descripcion);

          } else {
            this.mensajeErrorDiagnosticos = resp.mensaje || 'No se pudieron obtener los diagnósticos.';
          }
        },
        error: (err) => {
          console.error('PLF: Error al obtener diagnósticos antropométricos:', JSON.stringify(err, null, 2));
          this.mensajeErrorDiagnosticos = 'Error al conectar con el servidor de diagnósticos.';
        }
      });
  }

  async mostrarAlerta(titulo: string, mensaje: string) {
    const alerta = await this.alertController.create({
      header: titulo,
      message: mensaje,
      buttons: ['OK']
    });
    await alerta.present();
  }

  formatearFechaNatural(fechaISO: string): string {
    return fechaLarga(fechaISO, true);
  }

}
