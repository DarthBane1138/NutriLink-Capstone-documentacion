import { Component, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { AlertController, ModalController, ToastController } from '@ionic/angular';
import { lastValueFrom } from 'rxjs';
import { ConCambios, confirmarDescarte } from 'src/app/guards/cambios.guard';
import { ApiService } from 'src/app/services/api.service';
import { MinutaService } from 'src/app/services/minuta.service';
import { Registro24HorasService } from 'src/app/services/registro-24-horas.service';
import { RequerimientosService } from 'src/app/services/requerimientos.service';
import { SesionService } from 'src/app/services/sesion.service';
import { reglasPorEdad } from 'src/app/utils/edad';
import { mensajeDeError, mensajeDeLaApi } from 'src/app/utils/errores';
import { fechaLarga, fechaLocal } from 'src/app/utils/fechas';
import {
  BloqueMinuta, BorradoMinuta, FechaMinuta, FilaAdecuacion, FilaGrupo, GrupoAlimenticio, OpcionMinuta, TiempoMinuta, bloquesDeMinuta,
  borraEnLaDeHoy, borradoDeBloque, borradosSinRepetir, enviosDeMinuta, filasAdecuacion, minutasDelPaciente, ordenarBloques, tiemposDeMinuta,
  validarMinuta
} from 'src/app/utils/minuta';
import { nombreCompleto } from 'src/app/utils/personas';
import { TiempoComida, tiemposLibres } from 'src/app/utils/registro-24-horas';
import { MinutaGeneradaComponent } from './minuta-generada/minuta-generada.component';

// El valor de «Minuta actual» en «Ver minuta». Las anteriores usan su id.
const MINUTA_ACTUAL = 'actual';

// Las Indicaciones de la web (patients/minuta.html), en una página de la ficha: la minuta actual, la última del paciente,
// con su adecuación y sus porciones, y las anteriores. La actual se edita, y las anteriores se ven en solo lectura.
@Component({
  selector: 'app-indicaciones',
  templateUrl: './indicaciones.page.html',
  styleUrls: ['./indicaciones.page.scss'],
  standalone: false
})
export class IndicacionesPage implements OnInit, ConCambios {

  idPaciente: number = 0;
  nombre: string = '';
  edadTexto: string = '';
  cargando: boolean = false;
  cargado: boolean = false;
  mensajeError: string = '';

  // «Ver minuta»: la actual, las anteriores y la anterior que se ve; null en la actual
  actual: FechaMinuta | null = null;
  anteriores: OpcionMinuta[] = [];
  seleccion: number | string = MINUTA_ACTUAL;
  anterior: OpcionMinuta | null = null;
  cargandoFechas: boolean = false;
  errorFechas: string = '';

  // «Resumen de adecuación»: las cuatro filas o el aviso de la base
  filas: FilaAdecuacion[] = [];
  avisoAdecuacion: string = '';
  adecuacionLista: boolean = false;
  cargandoAdecuacion: boolean = false;
  errorAdecuacion: string = '';

  // «Porciones por tiempo de comida»: en una anterior, una tarjeta de solo lectura por tiempo de comida.
  // En la actual, las tarjetas que se editan, con los catálogos de tiempos de comida y de grupos.
  tiempos: TiempoMinuta[] = [];
  bloques: BloqueMinuta[] = [];
  catalogoTiempos: TiempoComida[] = [];
  catalogoGrupos: GrupoAlimenticio[] = [];
  minutaLista: boolean = false;
  cargandoMinuta: boolean = false;
  errorMinuta: string = '';
  guardando: boolean = false;
  progreso: string = '';   // '3 de 8', mientras se envían los grupos

  // Abiertas al entrar, como en el Registro de 24 horas
  readonly abiertasAlEntrar = ['adecuacion', 'porciones'];
  readonly minutaActual = MINUTA_ACTUAL;

  // La fecha del teléfono con que se cargó la lista de minutas, como 'YYYY-MM-DD'
  private hoy: string = '';
  private cambios: boolean = false;
  // Lo guardado que se quitó de la pantalla: se borra de la base al guardar, antes de los envíos
  private borrados: BorradoMinuta[] = [];

  constructor(
    private route: ActivatedRoute,
    private api: ApiService,
    private minuta: MinutaService,
    private registro: Registro24HorasService,
    private requerimientos: RequerimientosService,
    private sesion: SesionService,
    private alertController: AlertController,
    private toastController: ToastController,
    private modalController: ModalController
  ) { }

  ngOnInit() {
    this.idPaciente = Number(this.route.snapshot.paramMap.get('id'));
    this.cargar();
  }

  get soloLectura(): boolean {
    return this.anterior !== null;
  }

  // '25 de octubre de 2026'
  get actualTexto(): string {
    return this.actual ? fechaLarga(this.actual.fecha_minuta) : '';
  }

  get anteriorTexto(): string {
    return this.anterior ? fechaLarga(this.anterior.fecha_minuta) : '';
  }

  // La base guarda en la minuta de hoy (fn_guardar_minuta): si la actual es de otro día, al guardar se crea la de hoy
  get actualDeOtroDia(): boolean {
    return this.actual !== null && this.actual.fecha_minuta.split('T')[0] !== this.hoy;
  }

  // Como la web: otra tarjeta, mientras queden tiempos de comida sin usar
  get puedeAnadirTiempo(): boolean {
    return this.bloques.length < this.catalogoTiempos.length;
  }

  // La base genera la minuta con lo guardado: sin tiempos de comida guardados, no hay nada que generar
  get hayGuardados(): boolean {
    return this.bloques.some(bloque => bloque.guardado);
  }

  // El texto del Registro de 24 horas. Mientras guarda, cuenta los envíos y después avisa que calcula la adecuación.
  get textoGuardar(): string {
    if (!this.guardando) {
      return 'Guardar y calcular adecuación';
    }
    return this.progreso ? `Guardando ${this.progreso}…` : 'Calculando adecuación…';
  }

  hayCambios(): boolean {
    return this.cambios;
  }

  async cargar() {
    if (this.cargando) {
      return;
    }

    this.cargando = true;
    this.mensajeError = '';
    try {
      const paciente = await lastValueFrom(this.api.obtenerPaciente(this.idPaciente));
      this.nombre = nombreCompleto(paciente);
      this.edadTexto = reglasPorEdad(paciente.fechanac)?.edadTexto ?? '';
      this.cargado = true;
    } catch (error) {
      this.mensajeError = mensajeDeError(error, 'No se pudieron cargar las indicaciones. Intenta nuevamente.');
    } finally {
      this.cargando = false;
    }

    // Aparte, para que cada parte se vea aunque otra falle: sin la lista de minutas, la actual se ve igual
    if (this.cargado) {
      this.cargarFechas();
      this.cargarAdecuacion();
      this.cargarMinuta();
    }
  }

  async cargarFechas() {
    if (this.cargandoFechas) {
      return;
    }

    this.cargandoFechas = true;
    this.errorFechas = '';
    try {
      const minutas = minutasDelPaciente(await lastValueFrom(this.minuta.obtenerFechas(this.idPaciente)));
      // «Hoy» se toma en cada carga: la app puede quedar abierta de un día para otro
      this.hoy = fechaLocal(new Date());
      this.actual = minutas.actual;
      this.anteriores = minutas.anteriores;
    } catch (error) {
      this.errorFechas = mensajeDeError(error, 'No se pudo cargar la lista de minutas.');
    } finally {
      this.cargandoFechas = false;
    }
  }

  async cargarAdecuacion() {
    if (this.cargandoAdecuacion) {
      return;
    }

    this.cargandoAdecuacion = true;
    this.errorAdecuacion = '';
    try {
      const resultado = await lastValueFrom(this.minuta.obtenerAdecuacion(this.idPaciente));
      this.filas = resultado.adecuacion ? filasAdecuacion(resultado.adecuacion) : [];
      this.avisoAdecuacion = resultado.aviso;
      this.adecuacionLista = true;
    } catch (error) {
      this.errorAdecuacion = mensajeDeError(error, 'No se pudo cargar la adecuación. Intenta nuevamente.');
    } finally {
      this.cargandoAdecuacion = false;
    }
  }

  // La minuta que se ve: la anterior elegida, en solo lectura, o la actual, para editarla
  async cargarMinuta() {
    if (this.cargandoMinuta) {
      return;
    }

    this.cargandoMinuta = true;
    this.errorMinuta = '';
    const anterior = this.anterior;
    try {
      if (anterior) {
        this.tiempos = tiemposDeMinuta(await lastValueFrom(this.minuta.obtenerMinuta(this.idPaciente, anterior.id_minuta)));
      } else {
        // Los catálogos se piden una vez mientras la app está abierta
        const [detalles, tiempos, grupos] = await Promise.all([
          lastValueFrom(this.minuta.obtenerActual(this.idPaciente)),
          lastValueFrom(this.registro.obtenerTiempos()),
          lastValueFrom(this.minuta.obtenerGrupos())
        ]);
        this.catalogoTiempos = tiempos;
        this.catalogoGrupos = grupos;
        this.bloques = bloquesDeMinuta(detalles);
        // La pantalla muestra otra vez lo que hay en la base: no queda nada por borrar
        this.borrados = [];
        this.cambios = false;
      }
      this.minutaLista = true;
    } catch (error) {
      this.errorMinuta = mensajeDeError(error, 'No se pudo cargar la minuta. Intenta nuevamente.');
    } finally {
      this.cargandoMinuta = false;
    }
  }

  // Como el Registro de 24 horas: una minuta anterior se ve en solo lectura, y «Minuta actual» vuelve a cargar la actual.
  // Mientras carga una, el campo no deja elegir otra: así la página muestra siempre la última que se eligió.
  async verMinuta(valor: number | string) {
    const previa = this.seleccion;
    this.seleccion = valor;
    if (valor === previa) {
      return;
    }
    if (this.hayCambios() && !(await confirmarDescarte(this.alertController))) {
      this.seleccion = previa;
      return;
    }

    this.anterior = this.anteriores.find(opcion => opcion.id_minuta === valor) ?? null;
    // Lo no guardado se descartó, también lo quitado
    this.borrados = [];
    this.cambios = false;
    // Sin minutaLista, la pantalla no muestra las tarjetas de la otra minuta mientras carga
    this.minutaLista = false;
    await this.cargarMinuta();
  }

  tiemposPara(bloque: BloqueMinuta): TiempoComida[] {
    return tiemposLibres(this.catalogoTiempos, this.bloques, bloque);
  }

  anadirTiempo() {
    this.bloques = [...this.bloques, { idTiempo: null, hora: '', guardado: false, grupos: [] }];
    this.cambios = true;
  }

  // Una tarjeta cambió. Si fue la hora, quedan otra vez en orden, como en la web.
  bloqueCambiado() {
    this.cambios = true;
    this.bloques = ordenarBloques(this.bloques);
  }

  // Como un alimento en el Registro de 24 horas, sale sin preguntar. En la web, una casilla que se vacía no se envía,
  // y la porción anterior sigue guardada. Aquí, si la tarjeta estaba guardada, al guardar se borra su tiempo
  // y se vuelven a enviar los grupos que quedan.
  quitarGrupo(bloque: BloqueMinuta, fila: FilaGrupo) {
    const borrado = borradoDeBloque(bloque, this.nombreDelTiempo(bloque));
    if (borrado) {
      this.borrados.push(borrado);
    }
    bloque.grupos = bloque.grupos.filter(otra => otra !== fila);
    this.cambios = true;
  }

  // Como el Registro de 24 horas, pregunta antes de quitar un tiempo guardado, que se borra al guardar.
  // La web lo borra de la base al confirmar.
  async eliminarTiempo(bloque: BloqueMinuta) {
    const nombre = this.nombreDelTiempo(bloque);
    if (bloque.guardado
      && !(await this.confirmar(`¿Eliminar "${nombre}"?`, 'Sus porciones se quitarán de la minuta al guardar.', 'Sí, eliminarlo'))) {
      return;
    }
    const borrado = borradoDeBloque(bloque, nombre);
    if (borrado) {
      this.borrados.push(borrado);
    }
    this.bloques = this.bloques.filter(otro => otro !== bloque);
    this.cambios = true;
  }

  // Como el Registro de 24 horas: primero se borra lo quitado y después va un envío por grupo, uno tras otro, con el avance
  // en el botón. La web guarda y borra cada bloque por separado. Se envían todos los grupos de la pantalla, porque la base
  // guarda en la minuta de hoy: si la actual es de otro día, la de hoy queda igual a la pantalla, y la anterior no cambia
  // (decisión 2 de Patricio, 14-11-2026). Después la base calcula la adecuación, como en la web.
  async guardar() {
    if (this.guardando || this.soloLectura) {
      return;
    }
    const problema = validarMinuta(this.bloques);
    if (problema) {
      await this.mostrarAlerta(problema.titulo, problema.mensaje);
      return;
    }
    const pendientes = borradosSinRepetir(this.borrados);
    // Sin la lista de minutas no se sabe si la actual es la de hoy, y la API borraría en la última, sea del día que sea
    if (pendientes.length > 0 && this.errorFechas) {
      await this.mostrarAlerta('Falta la lista de minutas',
        'Para quitar lo guardado, la app necesita saber de qué día es la minuta actual. Toca «Reintentar», arriba, y vuelve a guardar.');
      return;
    }
    const borrarEnLaDeHoy = borraEnLaDeHoy(this.actual, fechaLocal(new Date()));
    const borrados = borrarEnLaDeHoy ? pendientes : [];
    const envios = enviosDeMinuta(this.idPaciente, this.bloques);
    if (envios.length === 0 && borrados.length === 0) {
      await this.mostrarAlerta('Sin datos', 'No hay grupos para guardar.');
      return;
    }

    this.guardando = true;
    const total = borrados.length + envios.length;
    const noBorrados: BorradoMinuta[] = [];
    const noGuardados: string[] = [];
    let primerError: unknown = null;
    let adecuacionFallida = false;
    let sinRequerimiento = false;
    try {
      for (const [indice, borrado] of borrados.entries()) {
        this.progreso = `${indice + 1} de ${total}`;
        try {
          await lastValueFrom(this.minuta.borrarTiempo(this.idPaciente, borrado.idTiempo));
        } catch (error) {
          // Si la sesión venció, la app ya volvió al inicio de sesión
          if (!this.sesion.haySesion()) {
            return;
          }
          primerError = primerError ?? error;
          noBorrados.push(borrado);
        }
      }
      for (const [indice, envio] of envios.entries()) {
        this.progreso = `${borrados.length + indice + 1} de ${total}`;
        try {
          await lastValueFrom(this.minuta.guardarDetalle(envio.cuerpo));
          envio.bloque.guardado = true;
        } catch (error) {
          if (!this.sesion.haySesion()) {
            return;
          }
          primerError = primerError ?? error;
          noGuardados.push(`${envio.fila.nombre} (${this.nombreDelTiempo(envio.bloque)})`);
        }
      }
      // Con algo borrado o guardado, la adecuación cambia: también cuando solo se eliminó. Sin requerimiento, la base no
      // la calcula: no es un error, y la sección muestra el aviso de la base. La web lo muestra como error.
      if (noBorrados.length + noGuardados.length < total) {
        this.progreso = '';
        try {
          await lastValueFrom(this.minuta.guardarAdecuacion(this.idPaciente));
        } catch {
          if (!this.sesion.haySesion()) {
            return;
          }
          sinRequerimiento = await this.faltaRequerimiento();
          adecuacionFallida = !sinRequerimiento;
        }
      }
    } finally {
      this.guardando = false;
      this.progreso = '';
    }

    // Lo que no se pudo borrar queda para el próximo intento. Si la actual era de otro día no se borró nada,
    // y no hace falta: la de hoy se crea con lo que hay en la pantalla.
    this.borrados = borrarEnLaDeHoy ? noBorrados : [];
    const fallidos = noBorrados.length + noGuardados.length;
    // La fecha de la actual y la adecuación cambian con lo que alcanzó a guardarse
    this.cargarFechas();
    this.cargarAdecuacion();
    if (fallidos === 0) {
      // Todo está en la base, aunque después falle la recarga
      this.cambios = false;
      this.cargarMinuta();
      if (adecuacionFallida) {
        await this.mostrarAlerta('Adecuación sin calcular',
          'Las porciones quedaron guardadas, pero no se pudo calcular la adecuación. Toca «Guardar y calcular adecuación» para intentarlo otra vez.');
      } else if (sinRequerimiento) {
        await this.mostrarAlerta('Guardado',
          'Las porciones quedaron guardadas. La adecuación no se calculó, porque el paciente no tiene un requerimiento guardado: se calcula en Requerimientos.');
      } else {
        // El texto de la web
        await this.mostrarToast('Guardado exitosamente.');
      }
      return;
    }

    // La pantalla conserva todo para reintentar. Lo que ya se guardó se vuelve a enviar sin duplicarse: la base lo actualiza.
    if (fallidos === total) {
      await this.mostrarAlerta('Error', mensajeDeLaApi(primerError, 'No se pudo guardar la minuta.'));
    } else {
      const partes: string[] = [];
      if (noBorrados.length > 0) {
        partes.push(`No se quitaron: ${noBorrados.map(borrado => borrado.nombre).join(', ')}.`);
      }
      if (noGuardados.length > 0) {
        partes.push(`No se guardaron: ${noGuardados.join(', ')}.`);
      }
      await this.mostrarAlerta('Error al guardar',
        `${partes.join(' ')} Lo demás quedó guardado. Toca «Guardar y calcular adecuación» para intentarlo otra vez.`);
    }
  }

  // La ventana se abre sobre toda la app, como el buscador de alimentos del Registro. La base genera la última minuta
  // con lo guardado: con cambios sin guardar, la ventana mostraría otra cosa que la pantalla. La web no avisa.
  async generarMinuta() {
    if (this.hayCambios()) {
      await this.mostrarAlerta('Cambios sin guardar', 'La minuta se genera con lo guardado. Guarda los cambios antes de generarla.');
      return;
    }
    const ventana = await this.modalController.create({
      component: MinutaGeneradaComponent,
      componentProps: { idPaciente: this.idPaciente, nombre: this.nombre, actual: this.actual }
    });
    await ventana.present();
  }

  // Si el paciente no tiene un requerimiento guardado. Si tampoco se puede saber, cuenta como un error de la adecuación.
  private async faltaRequerimiento(): Promise<boolean> {
    try {
      return (await lastValueFrom(this.requerimientos.obtenerRequerimientos(this.idPaciente))) === null;
    } catch {
      return false;
    }
  }

  private nombreDelTiempo(bloque: BloqueMinuta): string {
    return this.catalogoTiempos.find(tiempo => tiempo.id_tiempo_comida === bloque.idTiempo)?.descripcion ?? 'tiempo de comida';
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

  private async confirmar(titulo: string, mensaje: string, aceptar: string): Promise<boolean> {
    const alerta = await this.alertController.create({
      header: titulo,
      message: mensaje,
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        { text: aceptar, role: 'confirm' }
      ]
    });
    await alerta.present();
    const { role } = await alerta.onDidDismiss();
    return role === 'confirm';
  }

  private async mostrarToast(mensaje: string) {
    const toast = await this.toastController.create({
      message: mensaje,
      duration: 3000,
      position: 'top'
    });
    await toast.present();
  }

}
