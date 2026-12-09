import { Component, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { AlertController, ToastController } from '@ionic/angular';
import { lastValueFrom } from 'rxjs';
import { ConCambios } from 'src/app/guards/cambios.guard';
import { AntropometriaService } from 'src/app/services/antropometria.service';
import { ApiService } from 'src/app/services/api.service';
import { SesionService } from 'src/app/services/sesion.service';
import {
  FormularioMedidas, POSICIONES_TALLA, REFERENTES, RegistroAntropometria, TarjetaRegistro,
  cuerpoCurvas, cuerpoMedidas, medidasDesde, tarjetaRegistro, validarMedidas
} from 'src/app/utils/antropometria';
import { ReglasPorEdad, reglasPorEdad } from 'src/app/utils/edad';
import { mensajeDeError, mensajeDeLaApi } from 'src/app/utils/errores';
import { fechaATexto, fechaLarga, fechaLocal } from 'src/app/utils/fechas';
import { nombreCompleto } from 'src/app/utils/personas';

// La antropometría, como en la web: las medidas de hoy, los registros anteriores y los diagnósticos por fecha.
@Component({
  selector: 'app-antropometria',
  templateUrl: './antropometria.page.html',
  styleUrls: ['./antropometria.page.scss'],
  standalone: false
})
export class AntropometriaPage implements OnInit, ConCambios {

  idPaciente: number = 0;
  nombre: string = '';
  reglas: ReglasPorEdad | null = null;
  formulario: FormularioMedidas = medidasDesde(null, null);
  registros: TarjetaRegistro[] = [];
  // Los registros como llegan, para los gráficos de evolución. Se reemplaza en cada carga: así los gráficos se rehacen al guardar.
  historialMedidas: RegistroAntropometria[] = [];
  // Las fechas de los registros, para los diagnósticos. Se reemplaza en cada carga: así los diagnósticos se recargan al guardar.
  fechas: string[] = [];
  // Las secciones que se abrieron alguna vez. Los diagnósticos se piden recién al abrir la suya.
  abiertas = new Set<string>();
  hoyTexto: string = '';            // '6 de noviembre de 2026'
  hayMedidasDeHoy: boolean = false;
  cargando: boolean = false;
  cargado: boolean = false;
  guardando: boolean = false;
  mensajeError: string = '';

  readonly posiciones = POSICIONES_TALLA;
  readonly referentes = REFERENTES;

  private cambios: boolean = false;

  constructor(
    private route: ActivatedRoute,
    private api: ApiService,
    private antropometria: AntropometriaService,
    private sesion: SesionService,
    private alertController: AlertController,
    private toastController: ToastController
  ) { }

  ngOnInit() {
    this.idPaciente = Number(this.route.snapshot.paramMap.get('id'));
    this.cargar();
  }

  get esMenor18(): boolean {
    return this.reglas?.esMenor18 ?? false;
  }

  hayCambios(): boolean {
    return this.cambios;
  }

  marcarCambio() {
    this.cambios = true;
  }

  // Los campos de adentro también emiten ionChange, y llega hasta aquí: solo cuenta el del grupo
  seccionesCambiadas(evento: Event) {
    if (evento.target !== evento.currentTarget) {
      return;
    }
    const valor = (evento as CustomEvent<{ value: string | string[] | null }>).detail.value;
    (Array.isArray(valor) ? valor : [valor]).forEach(seccion => {
      if (seccion) {
        this.abiertas.add(seccion);
      }
    });
  }

  async cargar() {
    if (this.cargando) {
      return;
    }

    this.cargando = true;
    this.mensajeError = '';
    try {
      // «Hoy» se toma en cada carga: la app puede quedar abierta de un día para otro
      const hoy = fechaLocal(new Date());
      const [paciente, registros] = await Promise.all([
        lastValueFrom(this.api.obtenerPaciente(this.idPaciente)),
        lastValueFrom(this.antropometria.obtenerRegistros(this.idPaciente))
      ]);
      const reglas = reglasPorEdad(paciente.fechanac);
      const deHoy = registros.find(registro => registro.fecha.split('T')[0] === hoy) ?? null;
      // El referente no está en la tabla de medidas: sin él, guardar otra vez lo cambiaría por el de la edad
      const pediatrica = deHoy && reglas?.esMenor18
        ? await lastValueFrom(this.antropometria.obtenerPediatrica(this.idPaciente, hoy))
        : null;

      this.nombre = nombreCompleto(paciente);
      this.reglas = reglas;
      this.hoyTexto = fechaLarga(hoy);
      this.hayMedidasDeHoy = deHoy !== null;
      this.formulario = medidasDesde(deHoy, pediatrica?.referente ?? null);
      this.registros = registros.map(registro => tarjetaRegistro(registro, fechaATexto(registro.fecha)));
      this.historialMedidas = registros;
      this.fechas = registros.map(registro => registro.fecha.split('T')[0]);
      this.cambios = false;
      this.cargado = true;
    } catch (error) {
      this.mensajeError = mensajeDeError(error, 'No se pudo cargar la antropometría. Intenta nuevamente.');
    } finally {
      this.cargando = false;
    }
  }

  async guardar() {
    if (this.guardando) {
      return;
    }
    const problema = validarMedidas(this.formulario, this.esMenor18, this.reglas?.esMenor3 ?? false);
    if (problema) {
      // El título de la web
      await this.mostrarAlerta('Datos incompletos', problema);
      return;
    }
    if (!(await this.confirmarGuardado())) {
      return;
    }

    this.guardando = true;
    const hoy = fechaLocal(new Date());
    try {
      // Como la web: primero las medidas y, en menores de 18, después las curvas
      const respuesta = await lastValueFrom(this.antropometria.guardarMedidas(cuerpoMedidas(this.idPaciente, hoy, this.formulario)));
      this.cambios = false;
      if (this.esMenor18 && !(await this.aplicarCurvas(hoy))) {
        await this.cargar();
        return;
      }
      await this.mostrarToast('Guardado', respuesta.mensaje ?? 'Datos antropométricos guardados.');
      await this.cargar();
    } catch (error) {
      // Si la sesión venció, la app ya volvió al inicio de sesión
      if (this.sesion.haySesion()) {
        await this.mostrarAlerta('Error', mensajeDeLaApi(error, 'No se pudieron guardar los datos.'));
      }
    } finally {
      this.guardando = false;
    }
  }

  // Las medidas ya quedaron guardadas: si las curvas fallan, se avisa con el texto de la web.
  // Guardar otra vez es seguro, porque todo reemplaza lo de hoy.
  private async aplicarCurvas(hoy: string): Promise<boolean> {
    try {
      await lastValueFrom(this.antropometria.aplicarCurvas(cuerpoCurvas(this.idPaciente, hoy, this.formulario)));
      return true;
    } catch (error) {
      if (this.sesion.haySesion()) {
        await this.mostrarAlerta('Datos guardados',
          `La antropometría se guardó, pero no se calcularon las curvas. ${mensajeDeLaApi(error, 'Intenta guardar nuevamente.')}`);
      }
      return false;
    }
  }

  // Los textos de la web
  private async confirmarGuardado(): Promise<boolean> {
    const alerta = await this.alertController.create({
      header: '¿Guardar las mediciones?',
      message: 'Se guardarán con la fecha de hoy y se calcularán los diagnósticos antropométricos.',
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        { text: 'Sí, guardar', role: 'confirm' }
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

  // Arriba: abajo taparía el botón de guardar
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
