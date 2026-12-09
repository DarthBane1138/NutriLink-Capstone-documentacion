import { Component, EventEmitter, Input, OnChanges, Output, SimpleChanges } from '@angular/core';
import { AlertController, ToastController } from '@ionic/angular';
import { lastValueFrom } from 'rxjs';
import { RequerimientosService } from 'src/app/services/requerimientos.service';
import { SesionService } from 'src/app/services/sesion.service';
import { mensajeConMotivo } from 'src/app/utils/errores';
import { fechaLarga, fechaLocal } from 'src/app/utils/fechas';
import {
  ALIMENTACIONES, CalculoPediatrico, ESTADOS_INICIALES, FilaResultado, FormularioPediatrico, METODOS_ENERGIA, MetodoEnergia, TIPOS_PESO,
  actividadParaCalculo, cuerpoCalculos, ecuacionPediatrica, factorEditable, factorOms2004, filasCalculo, mesesEnFecha,
  pediatricoDesde, validarPediatrico
} from 'src/app/utils/requerimiento-pediatrico';

// El requerimiento de menor de 18, como en la web: método, peso usado, alimentación y ganancia.
// Se calcula siempre con la fecha de hoy, como el de adulto y las medidas de la app. La web deja elegir la fecha,
// pero al cambiarla no carga lo guardado en esa fecha.
@Component({
  selector: 'app-requerimiento-pediatrico',
  templateUrl: './requerimiento-pediatrico.component.html',
  styleUrls: ['./requerimiento-pediatrico.component.scss'],
  standalone: false
})
export class RequerimientoPediatricoComponent implements OnChanges {

  @Input() idPaciente: number = 0;
  @Input() sexo: string | null = null;   // 'F' o 'M'
  @Input() fechaNacimiento: string | null = null;
  // La base necesita las medidas de la misma fecha
  @Input() hayMedidasDeHoy: boolean = false;
  // El nivel de actividad guardado y su NAF
  @Input() idNivel: number | null = null;
  @Input() valorNaf: number | string | null = null;
  // Desde los 2 años, como la web
  @Input() actividadObligatoria: boolean = true;
  // Si el último historial marca embarazo: entonces se pide el estado nutricional inicial
  @Input() embarazada: boolean = false;
  // El cálculo de hoy, si ya hay. Solo se usa al entrar; después manda lo que se calcula aquí.
  @Input() calculoDeHoy: CalculoPediatrico | null = null;
  @Output() calculado = new EventEmitter<CalculoPediatrico>();

  formulario: FormularioPediatrico = pediatricoDesde(null, null, null, null);
  calculo: CalculoPediatrico | null = null;
  resultado: FilaResultado[] = filasCalculo(null);
  meses: number | null = null;
  calculando: boolean = false;

  readonly metodos = METODOS_ENERGIA;
  readonly tiposPeso = TIPOS_PESO;
  readonly alimentaciones = ALIMENTACIONES;
  readonly estadosIniciales = ESTADOS_INICIALES;
  readonly hoy = fechaLocal(new Date());
  readonly hoyTexto = fechaLarga(this.hoy);

  private cambios: boolean = false;

  constructor(
    private requerimientos: RequerimientosService,
    private sesion: SesionService,
    private alertController: AlertController,
    private toastController: ToastController
  ) { }

  ngOnChanges(cambios: SimpleChanges) {
    if (cambios['fechaNacimiento']) {
      this.meses = mesesEnFecha(this.fechaNacimiento, this.hoy);
    }
    if (cambios['calculoDeHoy']?.firstChange) {
      this.calculo = this.calculoDeHoy;
      this.resultado = filasCalculo(this.calculo);
      this.formulario = pediatricoDesde(this.calculo, this.meses, this.sexo, this.idNivel);
    } else if (cambios['idNivel'] && this.editable) {
      // Como la web: al cambiar la actividad, el factor vuelve al de la tabla
      this.formulario.kcal_kg = factorOms2004(this.meses, this.sexo, this.idNivel);
    }
  }

  // El factor de kcal/kg se escribe de 13 a 131 meses; con los demás métodos, la fórmula se muestra como texto
  get editable(): boolean {
    return factorEditable(this.formulario.metodo, this.meses);
  }

  get menorDeSeis(): boolean {
    return this.meses !== null && this.meses < 72;
  }

  get ecuacion(): string {
    return ecuacionPediatrica(this.formulario.metodo, this.sexo, this.meses, this.formulario.alimentacion, this.valorNaf, this.calculo);
  }

  // La página lo consulta antes de salir
  hayCambios(): boolean {
    return this.cambios;
  }

  marcarCambio() {
    this.cambios = true;
  }

  // Como la web: con el método, el factor vuelve al de la tabla
  cambiarMetodo(metodo: MetodoEnergia) {
    this.formulario.metodo = metodo;
    this.formulario.kcal_kg = factorEditable(metodo, this.meses) ? factorOms2004(this.meses, this.sexo, this.idNivel) : null;
    this.marcarCambio();
  }

  async calcular() {
    if (this.calculando || !this.hayMedidasDeHoy) {
      return;
    }
    const actividad = actividadParaCalculo(this.idNivel, this.actividadObligatoria);
    if (!actividad) {
      // El texto de la web
      await this.mostrarAlerta('Error', 'Seleccione un nivel de actividad física.');
      return;
    }
    const problema = validarPediatrico(this.formulario);
    if (problema) {
      await this.mostrarAlerta('Revisa el requerimiento', problema);
      return;
    }

    this.calculando = true;
    try {
      const respuesta = await lastValueFrom(this.requerimientos.guardarCalculosPediatria(
        cuerpoCalculos(this.idPaciente, this.hoy, this.formulario, actividad, this.meses, this.embarazada)
      ));
      // El factor escrito se queda: la web lo cambia por el de la tabla al mostrar el resultado
      this.calculo = respuesta.data ?? null;
      this.resultado = filasCalculo(this.calculo);
      this.cambios = false;
      await this.mostrarToast('Listo', respuesta.mensaje ?? 'Requerimiento pediátrico guardado.');
      if (this.calculo) {
        this.calculado.emit(this.calculo);
      }
    } catch (error) {
      // Si la sesión venció, la app ya volvió al inicio de sesión
      if (this.sesion.haySesion()) {
        await this.mostrarAlerta('Error', mensajeConMotivo(error, 'No se pudo calcular el requerimiento.'));
      }
    } finally {
      this.calculando = false;
    }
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
