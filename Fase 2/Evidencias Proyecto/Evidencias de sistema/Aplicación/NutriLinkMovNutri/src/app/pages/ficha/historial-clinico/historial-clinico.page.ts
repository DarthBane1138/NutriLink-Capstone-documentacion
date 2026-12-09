import { Component, OnInit, ViewChild } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { AlertController, ToastController } from '@ionic/angular';
import { lastValueFrom } from 'rxjs';
import { ConCambios, confirmarDescarte } from 'src/app/guards/cambios.guard';
import { ApiService } from 'src/app/services/api.service';
import { FactorPatologico, HistorialService } from 'src/app/services/historial.service';
import { SesionService } from 'src/app/services/sesion.service';
import { ReglasPorEdad, reglasPorEdad } from 'src/app/utils/edad';
import { DatosEmbarazo, datosEmbarazo, muestraEmbarazo } from 'src/app/utils/embarazo';
import { mensajeDeError, mensajeDeLaApi } from 'src/app/utils/errores';
import { fechaLarga } from 'src/app/utils/fechas';
import {
  FormularioHistorial, FormularioRecienNacido, LARGO_MAXIMO, SINTOMAS, TIPOS_ALIMENTACION,
  cuerpoAntecedentes, cuerpoPerfilClinico, cuerpoPerfilPediatrico, descripcionEtapa, formularioDesde, numeroONull,
  opcionesEtapa, recienNacidoDesde, validarHistorial
} from 'src/app/utils/historial';
import { nombreCompleto } from 'src/app/utils/personas';
import { MaduracionPuberalComponent } from './maduracion-puberal/maduracion-puberal.component';

// El valor de «Registro actual» en el selector; las demás opciones son fechas 'YYYY-MM-DD'
const REGISTRO_ACTUAL = 'actual';

// El historial clínico, como en la web: el formulario con el embarazo y el recién nacido, los alimentos rechazados,
// los registros anteriores en solo lectura, la maduración puberal y el material de consulta.
@Component({
  selector: 'app-historial-clinico',
  templateUrl: './historial-clinico.page.html',
  styleUrls: ['./historial-clinico.page.scss'],
  standalone: false
})
export class HistorialClinicoPage implements OnInit, ConCambios {

  idPaciente: number = 0;
  nombre: string = '';
  reglas: ReglasPorEdad | null = null;
  factores: FactorPatologico[] = [];
  formulario: FormularioHistorial = formularioDesde(null, null, [], false);
  // null si el paciente no es recién nacido: entonces su perfil no se muestra ni se guarda
  recienNacido: FormularioRecienNacido | null = null;
  muestraEmbarazo: boolean = false;
  sexo: string | null = null;   // 'F' o 'M'
  // Las secciones que se abrieron alguna vez. La maduración y el material se crean, y piden sus datos, al abrirlas.
  abiertas = new Set<string>();
  etapas: string[] = opcionesEtapa(null);
  ultimoRegistro: string = '';   // '3 de octubre de 2026'; vacío si no tiene registros
  // Las opciones de «Ver registro», de la más reciente a la más antigua
  registros: { fecha: string; texto: string }[] = [];
  seleccion: string = REGISTRO_ACTUAL;
  // La fecha del registro anterior que se ve en solo lectura; null en el registro actual
  fechaVista: string | null = null;
  cargando: boolean = false;
  cargado: boolean = false;
  cargandoRegistro: boolean = false;
  guardando: boolean = false;
  mensajeError: string = '';

  readonly sintomas = SINTOMAS;
  readonly tiposAlimentacion = TIPOS_ALIMENTACION;
  readonly largo = LARGO_MAXIMO;
  readonly registroActual = REGISTRO_ACTUAL;

  // Tiene su propio botón de guardar, pero sus cambios también se pierden al salir
  @ViewChild(MaduracionPuberalComponent) maduracion?: MaduracionPuberalComponent;

  private cambios: boolean = false;

  constructor(
    private route: ActivatedRoute,
    private api: ApiService,
    private historial: HistorialService,
    private sesion: SesionService,
    private alertController: AlertController,
    private toastController: ToastController
  ) { }

  ngOnInit() {
    this.idPaciente = Number(this.route.snapshot.paramMap.get('id'));
    this.cargar();
  }

  get ayudaEtapa(): string {
    return descripcionEtapa(this.formulario.etapa_cambio_psicologico);
  }

  get embarazo(): DatosEmbarazo {
    return datosEmbarazo(numeroONull(this.formulario.semana_gestacion));
  }

  get soloLectura(): boolean {
    return this.fechaVista !== null;
  }

  // '2 de noviembre de 2026'
  get fechaVistaTexto(): string {
    return this.fechaVista ? fechaLarga(this.fechaVista) : '';
  }

  hayCambios(): boolean {
    return this.cambios || (this.maduracion?.hayCambios() ?? false);
  }

  // El grupo de secciones avisa también cuando se abre una tabla del material, que tiene su propio grupo adentro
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

  marcarCambio() {
    this.cambios = true;
  }

  // Al desmarcarlo, las semanas siguen escritas, pero no se envían
  cambiarEmbarazo(marcado: boolean) {
    this.formulario.condicion_embarazo = marcado ? 'S' : 'N';
    this.marcarCambio();
  }

  async cargar() {
    if (this.cargando) {
      return;
    }

    this.cargando = true;
    this.mensajeError = '';
    try {
      const [paciente, fechas, antecedentes, factores] = await Promise.all([
        lastValueFrom(this.api.obtenerPaciente(this.idPaciente)),
        lastValueFrom(this.historial.obtenerFechas(this.idPaciente)),
        lastValueFrom(this.historial.obtenerAntecedentes(this.idPaciente)),
        lastValueFrom(this.historial.obtenerFactoresPatologicos())
      ]);
      // «Registro actual» es el último, de cualquier fecha, como en la web
      const ultimaFecha = [...fechas].sort().reverse()[0] ?? null;
      const reglas = reglasPorEdad(paciente.fechanac);
      const esRecienNacido = reglas?.esRecienNacido ?? false;
      // El perfil se pide solo para un recién nacido. Si falla, no se muestra el historial:
      // con los campos vacíos, guardar borraría lo que ya tiene.
      const [registro, perfil] = await Promise.all([
        ultimaFecha ? lastValueFrom(this.historial.obtenerRegistro(this.idPaciente, ultimaFecha)) : Promise.resolve(null),
        esRecienNacido ? lastValueFrom(this.historial.obtenerPerfilPediatrico(this.idPaciente)) : Promise.resolve(null)
      ]);

      this.nombre = nombreCompleto(paciente);
      this.reglas = reglas;
      this.sexo = paciente.sexo;
      this.muestraEmbarazo = muestraEmbarazo(paciente.sexo, reglas?.edad ?? 0);
      this.factores = factores;
      this.formulario = formularioDesde(registro, antecedentes, factores, this.muestraEmbarazo);
      this.recienNacido = esRecienNacido ? recienNacidoDesde(perfil) : null;
      this.etapas = opcionesEtapa(this.formulario.etapa_cambio_psicologico);
      this.ultimoRegistro = ultimaFecha ? fechaLarga(ultimaFecha) : '';
      this.registros = [...fechas].sort().reverse().map(fecha => ({ fecha, texto: `Historial del ${fechaLarga(fecha)}` }));
      this.seleccion = REGISTRO_ACTUAL;
      this.fechaVista = null;
      this.cambios = false;
      this.cargado = true;
    } catch (error) {
      this.mensajeError = mensajeDeError(error, 'No se pudo cargar el historial. Intenta nuevamente.');
    } finally {
      this.cargando = false;
    }
  }

  // Como la web: una fecha anterior se ve en solo lectura, y «Registro actual» vuelve a cargar el historial
  async verRegistro(valor: string) {
    const anterior = this.seleccion;
    this.seleccion = valor;
    if (valor === anterior) {
      return;
    }
    if (this.hayCambios() && !(await confirmarDescarte(this.alertController))) {
      this.seleccion = anterior;
      return;
    }

    if (valor === REGISTRO_ACTUAL) {
      // Sin cargado, la pantalla no muestra lo anterior como si fuera editable mientras carga, ni si la carga falla.
      // Las secciones vuelven plegadas: la maduración y el material se crean otra vez al abrirlas.
      this.cargado = false;
      this.abiertas.clear();
      await this.cargar();
      return;
    }

    this.cargandoRegistro = true;
    try {
      const registro = await lastValueFrom(this.historial.obtenerRegistro(this.idPaciente, valor));
      // Sin antecedentes: no tienen fecha, y en un registro anterior no se muestran
      this.formulario = formularioDesde(registro, null, this.factores, this.muestraEmbarazo);
      this.etapas = opcionesEtapa(this.formulario.etapa_cambio_psicologico);
      this.fechaVista = valor;
      this.cambios = false;
    } catch (error) {
      this.seleccion = anterior;
      if (this.sesion.haySesion()) {
        await this.mostrarAlerta('Error', mensajeDeError(error, 'No se pudo cargar el registro. Intenta nuevamente.'));
      }
    } finally {
      this.cargandoRegistro = false;
    }
  }

  volverAlActual() {
    this.verRegistro(REGISTRO_ACTUAL);
  }

  async guardar() {
    if (this.guardando || this.soloLectura) {
      return;
    }
    const problema = validarHistorial(this.formulario, this.recienNacido);
    if (problema) {
      await this.mostrarAlerta('Revisa el historial', problema);
      return;
    }
    if (!(await this.confirmarGuardado())) {
      return;
    }

    this.guardando = true;
    try {
      // Como la web: primero los antecedentes, después el historial de hoy y al final el perfil del recién nacido.
      // La web guarda el perfil con cualquier paciente, y así crea uno vacío para cada adulto: aquí, solo si es recién nacido.
      await lastValueFrom(this.historial.actualizarAntecedentes(cuerpoAntecedentes(this.idPaciente, this.formulario)));
      const factor = this.factores.find(opcion => opcion.id_factor_patologico === this.formulario.id_factor_patologico);
      const respuesta = await lastValueFrom(this.historial.actualizarPerfilClinico(
        cuerpoPerfilClinico(this.idPaciente, this.formulario, factor?.descripcion ?? '', this.reglas?.esMenor2 ?? false)
      ));
      if (this.recienNacido) {
        await lastValueFrom(this.historial.guardarPerfilPediatrico(cuerpoPerfilPediatrico(this.idPaciente, this.recienNacido)));
      }
      this.cambios = false;
      await this.mostrarToast('Historial actualizado', respuesta.mensaje ?? 'Datos actualizados.');
      await this.cargar();
    } catch (error) {
      // Si la sesión venció, la app ya volvió al inicio de sesión: aquí no hay nada que avisar
      if (this.sesion.haySesion()) {
        await this.mostrarAlerta('Error', mensajeDeLaApi(error, 'No se pudo guardar el historial.'));
      }
    } finally {
      this.guardando = false;
    }
  }

  // Los textos de la web
  private async confirmarGuardado(): Promise<boolean> {
    const alerta = await this.alertController.create({
      header: '¿Guardar el historial?',
      message: 'Se guardarán la anamnesis, la alimentación y los factores de esta fecha.',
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
