import { Component, OnInit, ViewChild } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { AlertController, ToastController } from '@ionic/angular';
import { lastValueFrom } from 'rxjs';
import { ConCambios } from 'src/app/guards/cambios.guard';
import { AntropometriaService } from 'src/app/services/antropometria.service';
import { ApiService } from 'src/app/services/api.service';
import { HistorialService } from 'src/app/services/historial.service';
import { NivelActividad, RequerimientosService } from 'src/app/services/requerimientos.service';
import { SesionService } from 'src/app/services/sesion.service';
import { ReglasPorEdad, reglasPorEdad } from 'src/app/utils/edad';
import { muestraEmbarazo } from 'src/app/utils/embarazo';
import { mensajeDeError, mensajeDeLaApi } from 'src/app/utils/errores';
import { fechaLarga, fechaLocal } from 'src/app/utils/fechas';
import { numeroONull } from 'src/app/utils/historial';
import { nombreCompleto } from 'src/app/utils/personas';
import { CalculoPediatrico } from 'src/app/utils/requerimiento-pediatrico';
import { FilaRequerimiento, MedidasDeHoy, RequerimientoGuardado, filasRequerimientos } from 'src/app/utils/requerimientos';
import { RequerimientoAdultoComponent } from './adulto/requerimiento-adulto.component';
import { PrescripcionFormulaComponent } from './formula/prescripcion-formula.component';
import { RequerimientoPediatricoComponent } from './pediatrico/requerimiento-pediatrico.component';

// Los requerimientos de «Antropometría y requerimientos» de la web, en una página aparte (decisión de Patricio, 07-11-2026):
// la actividad física, el requerimiento de adulto o de menor de 18, la fórmula y la tabla. Cada bloque guarda solo lo suyo.
@Component({
  selector: 'app-requerimientos',
  templateUrl: './requerimientos.page.html',
  styleUrls: ['./requerimientos.page.scss'],
  standalone: false
})
export class RequerimientosPage implements OnInit, ConCambios {

  idPaciente: number = 0;
  nombre: string = '';
  sexo: string | null = null;   // 'F' o 'M'
  fechaNacimiento: string | null = null;
  reglas: ReglasPorEdad | null = null;
  // El peso y la talla guardados hoy; null si hoy no hay medidas
  medidasDeHoy: MedidasDeHoy | null = null;
  niveles: NivelActividad[] = [];
  // El nivel que muestra la lista y el que quedó guardado. Si guardar falla, la lista vuelve al guardado.
  idNivel: number | null = null;
  idNivelGuardado: number | null = null;
  guardandoActividad: boolean = false;
  // La tabla de requerimientos del adulto: el último requerimiento guardado
  requerimiento: RequerimientoGuardado | null = null;
  filasTabla: FilaRequerimiento[] = [];
  fechaTabla: string = '';   // '8 de noviembre de 2026'
  cargandoTabla: boolean = false;
  errorTabla: string = '';
  // Menor de 18: el cálculo de hoy, si ya hay, y si el último historial marca embarazo
  calculoDeHoy: CalculoPediatrico | null = null;
  embarazada: boolean = false;
  // Sube con cada cálculo pediátrico: la fórmula de hoy avisa que su volumen quedó viejo
  versionRequerimiento: number = 0;
  cargando: boolean = false;
  cargado: boolean = false;
  mensajeError: string = '';

  // Todas las secciones abiertas al entrar: la página se usa de arriba abajo
  readonly abiertasAlEntrar = ['actividad', 'macronutrientes', 'tabla', 'requerimiento', 'formula'];

  // Cada bloque tiene su botón, pero sus cambios también se pierden al salir
  @ViewChild(RequerimientoAdultoComponent) adulto?: RequerimientoAdultoComponent;
  @ViewChild(RequerimientoPediatricoComponent) pediatrico?: RequerimientoPediatricoComponent;
  @ViewChild(PrescripcionFormulaComponent) formula?: PrescripcionFormulaComponent;

  constructor(
    private route: ActivatedRoute,
    private api: ApiService,
    private antropometria: AntropometriaService,
    private historial: HistorialService,
    private requerimientos: RequerimientosService,
    private sesion: SesionService,
    private alertController: AlertController,
    private toastController: ToastController
  ) { }

  ngOnInit() {
    this.idPaciente = Number(this.route.snapshot.paramMap.get('id'));
    this.cargar();
  }

  // Como la web: desde los 2 años. Sin fecha de nacimiento, también.
  get actividadObligatoria(): boolean {
    return !(this.reglas?.esMenor2 ?? false);
  }

  get esAdulto(): boolean {
    return this.reglas !== null && !this.reglas.esMenor18;
  }

  // El NAF del nivel guardado: la fórmula de FAO y la de Schofield lo muestran
  get valorNafGuardado(): number | string | null {
    return this.niveles.find(nivel => nivel.id_actividad_fisica === this.idNivelGuardado)?.valor_naf ?? null;
  }

  hayCambios(): boolean {
    return (this.adulto?.hayCambios() ?? false)
      || (this.pediatrico?.hayCambios() ?? false)
      || (this.formula?.hayCambios() ?? false);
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
      const [paciente, registros, niveles, actividad] = await Promise.all([
        lastValueFrom(this.api.obtenerPaciente(this.idPaciente)),
        lastValueFrom(this.antropometria.obtenerRegistros(this.idPaciente)),
        lastValueFrom(this.requerimientos.obtenerNiveles()),
        lastValueFrom(this.requerimientos.obtenerActividad(this.idPaciente))
      ]);

      const reglas = reglasPorEdad(paciente.fechanac);
      const [calculoDeHoy, embarazada]: [CalculoPediatrico | null, boolean] = reglas?.esMenor18
        ? await Promise.all([
          lastValueFrom(this.requerimientos.obtenerCalculosPediatria(this.idPaciente, hoy)),
          this.leerEmbarazo(paciente.sexo, reglas)
        ])
        : [null, false];

      this.nombre = nombreCompleto(paciente);
      this.sexo = paciente.sexo;
      this.fechaNacimiento = paciente.fechanac;
      this.reglas = reglas;
      this.calculoDeHoy = calculoDeHoy;
      this.embarazada = embarazada;
      const deHoy = registros.find(registro => registro.fecha.split('T')[0] === hoy);
      const peso = numeroONull(deHoy?.peso_kg);
      const talla = numeroONull(deHoy?.talla_cm);
      this.medidasDeHoy = peso !== null && talla !== null ? { peso, talla } : null;
      this.niveles = niveles;
      // Un nivel que ya no está en el catálogo queda sin elegir
      const idGuardado = actividad.id_actividad_fisica;
      this.idNivelGuardado = niveles.some(nivel => nivel.id_actividad_fisica === idGuardado) ? idGuardado : null;
      this.idNivel = this.idNivelGuardado;
      this.cargado = true;
    } catch (error) {
      this.mensajeError = mensajeDeError(error, 'No se pudieron cargar los requerimientos. Intenta nuevamente.');
    } finally {
      this.cargando = false;
    }

    // Aparte, para que la página se vea aunque la tabla falle
    if (this.cargado && this.esAdulto) {
      this.cargarTabla();
    }
  }

  async cargarTabla() {
    this.cargandoTabla = true;
    this.errorTabla = '';
    try {
      this.requerimiento = await lastValueFrom(this.requerimientos.obtenerRequerimientos(this.idPaciente));
      this.filasTabla = this.requerimiento ? filasRequerimientos(this.requerimiento) : [];
      this.fechaTabla = this.requerimiento ? fechaLarga(this.requerimiento.fecha) : '';
    } catch (error) {
      // El texto de la web
      this.errorTabla = mensajeDeError(error, 'No se pudieron cargar los requerimientos.');
    } finally {
      this.cargandoTabla = false;
    }
  }

  // El cálculo de hoy cambió: la fórmula lo necesita para el volumen
  requerimientoCalculado(calculo: CalculoPediatrico) {
    this.calculoDeHoy = calculo;
    this.versionRequerimiento++;
  }

  // Como la web (metricas.js:682-717): se guarda al elegirlo, sin botón
  async elegirNivel(id: number | null) {
    // Primero la lista muestra lo elegido: así, al volver al nivel guardado, la lista cambia de verdad
    this.idNivel = id;
    if (id === this.idNivelGuardado) {
      return;
    }

    const nivel = this.niveles.find(opcion => opcion.id_actividad_fisica === id) ?? null;
    if (!nivel && this.actividadObligatoria) {
      // Los textos de la web
      await this.mostrarAlerta('Campo requerido', 'Seleccione un nivel de actividad física.');
      this.idNivel = this.idNivelGuardado;
      return;
    }

    this.guardandoActividad = true;
    try {
      await lastValueFrom(this.requerimientos.guardarActividad(this.idPaciente, nivel ? nivel.descripcion.trim() : null));
      this.idNivelGuardado = nivel ? nivel.id_actividad_fisica : null;
      // La web no avisa; en el teléfono sirve saber que quedó guardado
      await this.mostrarToast('Guardado', 'Actividad física guardada.');
    } catch (error) {
      this.idNivel = this.idNivelGuardado;
      // Si la sesión venció, la app ya volvió al inicio de sesión
      if (this.sesion.haySesion()) {
        await this.mostrarAlerta('Error', mensajeDeLaApi(error, 'No se pudo guardar la actividad física.'));
      }
    } finally {
      this.guardandoActividad = false;
    }
  }

  // Como la web (pediatria.js:829-849): el estado nutricional inicial aparece si el último historial marca embarazo.
  // Solo se pregunta por mujeres de 10 años o más, las únicas en que el historial muestra el embarazo.
  private async leerEmbarazo(sexo: string | null, reglas: ReglasPorEdad): Promise<boolean> {
    if (!muestraEmbarazo(sexo, reglas.edad)) {
      return false;
    }
    try {
      const fechas = await lastValueFrom(this.historial.obtenerFechas(this.idPaciente));
      if (fechas.length === 0) {
        return false;
      }
      const registro = await lastValueFrom(this.historial.obtenerRegistro(this.idPaciente, fechas[0]));
      return registro?.condicion_embarazo === 'S';
    } catch {
      // Como la web: si no se puede leer, el campo no aparece y el requerimiento se calcula igual
      return false;
    }
  }

  private async mostrarAlerta(titulo: string, mensaje: string) {
    const alerta = await this.alertController.create({
      header: titulo,
      message: mensaje,
      buttons: ['Aceptar']
    });
    await alerta.present();
    await alerta.onDidDismiss();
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
