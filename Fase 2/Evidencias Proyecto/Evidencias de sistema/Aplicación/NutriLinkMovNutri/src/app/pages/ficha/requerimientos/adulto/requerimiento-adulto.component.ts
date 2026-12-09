import { Component, EventEmitter, Input, OnChanges, Output, SimpleChanges } from '@angular/core';
import { AlertController, ToastController } from '@ionic/angular';
import { lastValueFrom } from 'rxjs';
import { AntropometriaService } from 'src/app/services/antropometria.service';
import { RequerimientosService } from 'src/app/services/requerimientos.service';
import { SesionService } from 'src/app/services/sesion.service';
import { mensajeDeLaApi } from 'src/app/utils/errores';
import { fechaLocal } from 'src/app/utils/fechas';
import {
  CodigoFormula, DiagnosticoGuardado, DiagnosticoImc, FORMULAS, FormulaPropuesta, FormularioPorcentajes, MedidasDeHoy,
  coeficientesCompletos, cuerpoRequerimientos, diagnosticoImcDeHoy, formulaPropuesta, nivelGes, validarPorcentajes
} from 'src/app/utils/requerimientos';

// El requerimiento de 18 años o más, como en la web: los porcentajes de macronutrientes y la fórmula del requerimiento base,
// con sus coeficientes editables. La app propone los coeficientes; la energía y los nutrientes los calcula la base.
@Component({
  selector: 'app-requerimiento-adulto',
  templateUrl: './requerimiento-adulto.component.html',
  styleUrls: ['./requerimiento-adulto.component.scss'],
  standalone: false
})
export class RequerimientoAdultoComponent implements OnChanges {

  @Input() idPaciente: number = 0;
  @Input() sexo: string | null = null;   // 'F' o 'M'
  @Input() edad: number | null = null;   // años cumplidos
  // El peso y la talla de hoy. Sin medidas de hoy no se puede calcular: la API usa las de hoy.
  @Input() medidasDeHoy: MedidasDeHoy | null = null;
  // El nivel de actividad guardado: GES lo usa para su coeficiente
  @Input() idNivel: number | null = null;
  // Avisa a la página para que recargue la tabla
  @Output() calculado = new EventEmitter<void>();

  porcentajes: FormularioPorcentajes = { carbohidratos: null, proteinas: null, lipidos: null };
  // Como la web, al entrar: Mifflin y los porcentajes vacíos. Nada de esto queda guardado.
  formula: CodigoFormula = 'mifflin';
  propuesta: FormulaPropuesta = formulaPropuesta('mifflin', null, null, null, null);
  coeficientes: (number | null)[] = [];
  buscandoDiagnostico: boolean = false;
  calculando: boolean = false;

  readonly formulas = FORMULAS;

  // El grupo de IMC de hoy, que se busca la primera vez que se elige Carrasco o GES. undefined: todavía no se busca.
  private diagnostico: DiagnosticoImc | null | undefined = undefined;
  // Si se cambia de fórmula antes de que llegue el diagnóstico, solo vale la última
  private consulta: number = 0;
  private cambios: boolean = false;

  constructor(
    private antropometria: AntropometriaService,
    private requerimientos: RequerimientosService,
    private sesion: SesionService,
    private alertController: AlertController,
    private toastController: ToastController
  ) { }

  // Como la web: la fórmula se arma de nuevo al cambiar la actividad (GES) o las medidas de hoy (Carrasco y GES)
  ngOnChanges(cambios: SimpleChanges) {
    if (cambios['medidasDeHoy']) {
      this.diagnostico = undefined;
    }
    const inicio = Object.values(cambios).some(cambio => cambio.firstChange);
    const porActividad = !!cambios['idNivel'] && this.formula === 'ges';
    const porMedidas = !!cambios['medidasDeHoy'] && this.usaDiagnostico;
    if (inicio || porActividad || porMedidas || cambios['sexo'] || cambios['edad']) {
      this.proponer();
    }
  }

  get usaDiagnostico(): boolean {
    return this.formula === 'carrasco' || this.formula === 'ges';
  }

  // La página lo consulta antes de salir
  hayCambios(): boolean {
    return this.cambios;
  }

  marcarCambio() {
    this.cambios = true;
  }

  cambiarFormula(formula: CodigoFormula) {
    this.formula = formula;
    this.marcarCambio();
    this.proponer();
  }

  async guardar() {
    if (this.calculando || !this.medidasDeHoy) {
      return;
    }
    const problema = validarPorcentajes(this.porcentajes);
    if (problema) {
      await this.mostrarAlerta(problema.titulo, problema.mensaje);
      return;
    }
    const coeficientes = coeficientesCompletos(this.coeficientes);
    if (this.buscandoDiagnostico || this.propuesta.partes.length === 0 || !coeficientes) {
      // Los textos de la web
      await this.mostrarAlerta('Fórmula incompleta', 'Elige una fórmula disponible y completa sus valores numéricos.');
      return;
    }
    if (this.idNivel === null) {
      await this.mostrarAlerta('Falta información', 'Seleccione la actividad física en esta sección.');
      return;
    }
    if (!(await this.confirmarCalculo())) {
      return;
    }

    this.calculando = true;
    try {
      // Como la web: sin factor patológico, la base no puede calcular
      if (!(await this.hayFactorPatologico())) {
        await this.mostrarAlerta('Falta información', 'Recuerda agregar el factor patológico en la sección de historial clínico.');
        return;
      }
      const respuesta = await lastValueFrom(this.requerimientos.guardarRequerimientos(
        cuerpoRequerimientos(this.idPaciente, this.porcentajes, this.formula, coeficientes)
      ));
      this.cambios = false;
      await this.mostrarToast('Guardado', respuesta.mensaje ?? 'Porcentajes guardados y requerimientos calculados.');
      this.calculado.emit();
    } catch (error) {
      // Si la sesión venció, la app ya volvió al inicio de sesión
      if (this.sesion.haySesion()) {
        await this.mostrarAlerta('Error', mensajeDeLaApi(error, 'No se pudieron guardar los datos.'));
      }
    } finally {
      this.calculando = false;
    }
  }

  // Los coeficientes por defecto de la fórmula elegida. Reemplazan los que se hayan escrito, como en la web.
  private async proponer() {
    const consulta = ++this.consulta;
    if (this.usaDiagnostico && this.diagnostico === undefined) {
      this.buscandoDiagnostico = true;
      const diagnostico = await this.buscarDiagnostico();
      if (consulta !== this.consulta) {
        return;
      }
      this.diagnostico = diagnostico;
    }
    this.buscandoDiagnostico = false;
    this.propuesta = formulaPropuesta(this.formula, this.sexo, this.edad, this.diagnostico ?? null, nivelGes(this.idNivel));
    this.coeficientes = [...this.propuesta.coeficientes];
  }

  // El diagnóstico de IMC que guardó la base hoy y, si no está, el que sale del peso y la talla de hoy
  private async buscarDiagnostico(): Promise<DiagnosticoImc | null> {
    if (!this.medidasDeHoy) {
      return null;
    }
    let lista: DiagnosticoGuardado[] = [];
    try {
      lista = await lastValueFrom(this.antropometria.obtenerDiagnosticosDelDia(this.idPaciente, fechaLocal(new Date())));
    } catch {
      // Como la web: si no se puede leer, se usa el IMC de las medidas de hoy
      lista = [];
    }
    return diagnosticoImcDeHoy(lista, this.medidasDeHoy, this.edad);
  }

  private async hayFactorPatologico(): Promise<boolean> {
    const factor = await lastValueFrom(this.requerimientos.obtenerFactorDelPaciente(this.idPaciente));
    return !!factor.descripcion && factor.valor_factor !== null && factor.valor_factor !== undefined;
  }

  // Los textos de la web
  private async confirmarCalculo(): Promise<boolean> {
    const alerta = await this.alertController.create({
      header: '¿Calcular los requerimientos?',
      message: 'Se usarán los porcentajes y los datos antropométricos guardados hoy.',
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        { text: 'Sí, calcular', role: 'confirm' }
      ]
    });
    await alerta.present();
    const { role } = await alerta.onDidDismiss();
    return role === 'confirm';
  }

  private async mostrarAlerta(titulo: string, mensaje: string) {
    const alerta = await this.alertController.create({
      header: titulo,
      message: mensaje,
      buttons: ['Aceptar']
    });
    await alerta.present();
  }

  private async mostrarToast(titulo: string, mensaje: string) {
    const toast = await this.toastController.create({
      header: titulo,
      message: mensaje,
      duration: 3000,
      position: 'top'
    });
    await toast.present();
  }

}
