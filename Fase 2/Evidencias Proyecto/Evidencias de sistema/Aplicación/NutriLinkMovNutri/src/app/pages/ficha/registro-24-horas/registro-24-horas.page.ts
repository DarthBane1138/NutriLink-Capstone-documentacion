import { Component, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { AlertController, NavController, ToastController } from '@ionic/angular';
import { lastValueFrom } from 'rxjs';
import { ConCambios, confirmarDescarte } from 'src/app/guards/cambios.guard';
import { ApiService } from 'src/app/services/api.service';
import { DetalleRegistro, Registro24HorasService } from 'src/app/services/registro-24-horas.service';
import { RequerimientosService } from 'src/app/services/requerimientos.service';
import { SesionService } from 'src/app/services/sesion.service';
import { ReglasPorEdad, reglasPorEdad } from 'src/app/utils/edad';
import { mensajeDeError, mensajeDeLaApi } from 'src/app/utils/errores';
import { fechaLarga, fechaLocal } from 'src/app/utils/fechas';
import { nombreCompleto } from 'src/app/utils/personas';
import {
  AlimentoRegistro, BarraAdecuacion, BloqueComida, Borrado, BotonRequisito, FechaRegistro, FilaAlimento, FilaResumen, OpcionRegistro,
  RequisitoFaltante, TiempoComida, barrasAdecuacion, bloquesDesdeDetalles, borradoDeAlimento, borradoDeTiempo, borradosEnOrden,
  botonesRequisitos, enviosDeGuardado, filasResumen, nombreDeFila, ordenarPorHora, registrosAnteriores, requisitosFaltantes, tiemposLibres,
  validarRegistro
} from 'src/app/utils/registro-24-horas';

// El valor de «Registro de hoy» en «Ver registro»; las demás opciones son fechas 'YYYY-MM-DD'
const REGISTRO_DE_HOY = 'hoy';

// El Registro de 24 horas de la web, en una página de la ficha. Solo se edita el registro de hoy;
// los de otros días se ven en solo lectura (decisión A de Patricio, 08-11-2026).
@Component({
  selector: 'app-registro-24-horas',
  templateUrl: './registro-24-horas.page.html',
  styleUrls: ['./registro-24-horas.page.scss'],
  standalone: false
})
export class Registro24HorasPage implements OnInit, ConCambios {

  idPaciente: number = 0;
  nombre: string = '';
  reglas: ReglasPorEdad | null = null;
  // Lo que falta para usar el registro, y un botón por cada página donde se completa
  faltantes: RequisitoFaltante[] = [];
  botones: BotonRequisito[] = [];
  hoyTexto: string = '';   // '8 de noviembre de 2026'
  // El registro de hoy; null si todavía no hay
  registroDeHoy: FechaRegistro | null = null;
  // Las opciones de «Ver registro» además del de hoy, y el registro anterior que se ve; null en el de hoy
  anteriores: OpcionRegistro[] = [];
  seleccion: string = REGISTRO_DE_HOY;
  anterior: OpcionRegistro | null = null;
  // Las filas de «Resumen y adecuación» y las barras del gráfico: salen del mismo resumen
  filas: FilaResumen[] = [];
  barras: BarraAdecuacion[] = [];
  // El registro existe, pero la base no armó su resumen
  sinResumen: boolean = false;
  cargandoResumen: boolean = false;
  errorResumen: string = '';
  // Los tiempos de comida y las notas del registro que se ve, con los catálogos para mostrarlos y editarlos
  tiempos: TiempoComida[] = [];
  alimentos: AlimentoRegistro[] = [];
  bloques: BloqueComida[] = [];
  notas: string = '';
  registroListo: boolean = false;
  cargandoRegistro: boolean = false;
  errorRegistro: string = '';
  guardando: boolean = false;
  progreso: string = '';   // '3 de 12', mientras se guarda
  cargando: boolean = false;
  cargado: boolean = false;
  mensajeError: string = '';

  // Abiertas al entrar, como en Requerimientos: la página se usa de arriba abajo
  readonly abiertasAlEntrar = ['resumen', 'grafico', 'tiempos', 'notas'];
  readonly registroHoy = REGISTRO_DE_HOY;

  // La fecha con que se cargó la página, como 'YYYY-MM-DD'
  private hoy: string = '';
  private cambios: boolean = false;
  // Lo guardado que se quitó de la pantalla: se borra de la base al guardar, antes de enviar los alimentos
  private borrados: Borrado[] = [];

  constructor(
    private route: ActivatedRoute,
    private api: ApiService,
    private requerimientos: RequerimientosService,
    private registro: Registro24HorasService,
    private sesion: SesionService,
    private navController: NavController,
    private alertController: AlertController,
    private toastController: ToastController
  ) { }

  ngOnInit() {
    this.idPaciente = Number(this.route.snapshot.paramMap.get('id'));
    this.cargar();
  }

  // Al volver de completar lo que faltaba, se revisa otra vez. La primera carga la hace ngOnInit.
  ionViewWillEnter() {
    if (this.cargado && this.faltantes.length > 0) {
      this.cargar();
    }
  }

  // Como la web: otra tarjeta, mientras queden tiempos de comida sin usar
  get puedeAnadirTiempo(): boolean {
    return this.bloques.length < this.tiempos.length;
  }

  get soloLectura(): boolean {
    return this.anterior !== null;
  }

  // '30 de octubre de 2026'
  get anteriorTexto(): string {
    return this.anterior ? fechaLarga(this.anterior.fecha_dieta) : '';
  }

  // El registro que muestra la página: el anterior elegido o el de hoy, que puede no existir todavía
  get registroVisto(): FechaRegistro | null {
    return this.anterior ?? this.registroDeHoy;
  }

  // Mientras carga un registro, no se elige otro: la respuesta del anterior podría llegar después
  get cargandoVista(): boolean {
    return this.cargandoResumen || this.cargandoRegistro;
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
      // «Hoy» se toma en cada carga: la app puede quedar abierta de un día para otro
      const hoy = fechaLocal(new Date());
      const [paciente, actividad, factor, requerimiento, fechas] = await Promise.all([
        lastValueFrom(this.api.obtenerPaciente(this.idPaciente)),
        lastValueFrom(this.requerimientos.obtenerActividad(this.idPaciente)),
        lastValueFrom(this.requerimientos.obtenerFactorDelPaciente(this.idPaciente)),
        lastValueFrom(this.requerimientos.obtenerRequerimientos(this.idPaciente)),
        lastValueFrom(this.registro.obtenerFechas(this.idPaciente))
      ]);

      const reglas = reglasPorEdad(paciente.fechanac);
      this.nombre = nombreCompleto(paciente);
      this.reglas = reglas;
      // Sin fecha de nacimiento, la actividad se pide, como en Requerimientos
      this.faltantes = requisitosFaltantes(actividad, factor, requerimiento !== null, reglas?.esMenor2 ?? false);
      this.botones = botonesRequisitos(this.faltantes);
      this.hoy = hoy;
      this.hoyTexto = fechaLarga(hoy);
      this.registroDeHoy = fechas.find(fecha => fecha.fecha_dieta === hoy) ?? null;
      // Cada carga parte en el registro de hoy
      this.anteriores = registrosAnteriores(fechas, hoy);
      this.seleccion = REGISTRO_DE_HOY;
      this.anterior = null;
      this.cargado = true;
    } catch (error) {
      this.mensajeError = mensajeDeError(error, 'No se pudo cargar el registro de 24 horas. Intenta nuevamente.');
    } finally {
      this.cargando = false;
    }

    // Aparte, para que la página se vea aunque una de las dos partes falle
    if (this.cargado && this.faltantes.length === 0) {
      this.cargarResumen();
      this.cargarRegistro();
    }
  }

  async cargarResumen() {
    this.filas = [];
    this.barras = [];
    this.sinResumen = false;
    this.errorResumen = '';
    const visto = this.registroVisto;
    if (!visto) {
      return;
    }

    this.cargandoResumen = true;
    try {
      const resumen = await lastValueFrom(this.registro.obtenerResumen(this.idPaciente, visto.id_dieta));
      this.filas = resumen ? filasResumen(resumen) : [];
      this.barras = resumen ? barrasAdecuacion(resumen.adecuacion) : [];
      this.sinResumen = !resumen;
    } catch (error) {
      this.errorResumen = mensajeDeError(error, 'No se pudo cargar el resumen. Intenta nuevamente.');
    } finally {
      this.cargandoResumen = false;
    }
  }

  // Los tiempos de comida y las notas del registro que se ve, con los catálogos que se piden una vez mientras la app está abierta
  async cargarRegistro() {
    if (this.cargandoRegistro) {
      return;
    }

    this.cargandoRegistro = true;
    this.errorRegistro = '';
    const visto = this.registroVisto;
    const soloLectura = this.soloLectura;
    try {
      const sinRegistro: DetalleRegistro = { notas: null, detalles: [] };
      const [tiempos, alimentos, detalle] = await Promise.all([
        lastValueFrom(this.registro.obtenerTiempos()),
        lastValueFrom(this.registro.obtenerAlimentos(this.sesion.obtenerIdNutricionista())),
        visto ? lastValueFrom(this.registro.obtenerDetalle(this.idPaciente, visto.fecha_dieta)) : Promise.resolve(sinRegistro)
      ]);
      this.tiempos = tiempos;
      this.alimentos = alimentos;
      const bloques = bloquesDesdeDetalles(detalle.detalles, alimentos);
      // Como la web: sin tiempos de comida, el de hoy parte con una tarjeta vacía. Uno anterior no se edita.
      this.bloques = bloques.length > 0 || soloLectura ? bloques : [bloqueVacio()];
      this.notas = detalle.notas ?? '';
      // La pantalla muestra otra vez lo que hay en la base: no queda nada por borrar
      this.borrados = [];
      this.cambios = false;
      this.registroListo = true;
    } catch (error) {
      this.errorRegistro = mensajeDeError(error, 'No se pudieron cargar los tiempos de comida. Intenta nuevamente.');
    } finally {
      this.cargandoRegistro = false;
    }
  }

  // Como Historial clínico: una fecha anterior se ve en solo lectura, y «Registro de hoy» vuelve a cargar el de hoy.
  // Si una parte no carga, su sección muestra el error y su botón «Reintentar».
  async verRegistro(valor: string) {
    const previa = this.seleccion;
    this.seleccion = valor;
    if (valor === previa) {
      return;
    }
    if (this.hayCambios() && !(await confirmarDescarte(this.alertController))) {
      this.seleccion = previa;
      return;
    }

    this.anterior = this.anteriores.find(opcion => opcion.fecha_dieta === valor) ?? null;
    // Lo no guardado se descartó, también lo quitado
    this.borrados = [];
    this.cambios = false;
    // Sin registroListo, la pantalla no muestra los campos del otro registro mientras carga
    this.registroListo = false;
    this.cargarResumen();
    await this.cargarRegistro();
  }

  tiemposPara(bloque: BloqueComida): TiempoComida[] {
    return tiemposLibres(this.tiempos, this.bloques, bloque);
  }

  anadirTiempo() {
    this.bloques = [...this.bloques, bloqueVacio()];
    this.cambios = true;
  }

  // Una tarjeta cambió. Si fue la hora, quedan otra vez en orden, como en la web.
  bloqueCambiado() {
    this.cambios = true;
    this.bloques = ordenarPorHora(this.bloques);
  }

  marcarCambio() {
    this.cambios = true;
  }

  // La web lo borra de la base al confirmar y vuelve a cargar la página: se pierde lo no guardado, y también las notas,
  // que la API borra. Aquí sale de la pantalla y se borra al guardar.
  quitarAlimento(bloque: BloqueComida, fila: FilaAlimento) {
    const borrado = borradoDeAlimento(bloque, fila);
    if (borrado) {
      this.borrados.push(borrado);
    }
    bloque.filas = bloque.filas.filter(otra => otra !== fila);
    this.cambios = true;
  }

  // Como la web, pregunta antes de quitar alimentos guardados. Se borran al guardar.
  async eliminarTiempo(bloque: BloqueComida) {
    const nombre = this.tiempos.find(tiempo => tiempo.id_tiempo_comida === bloque.idTiempo)?.descripcion ?? 'este tiempo de comida';
    if (bloque.filas.some(fila => fila.guardada)
      && !(await this.confirmar(`¿Eliminar "${nombre}"?`, 'Sus alimentos se quitarán del registro al guardar.', 'Sí, eliminarlo'))) {
      return;
    }
    const borrado = borradoDeTiempo(bloque, nombre);
    if (borrado) {
      this.borrados.push(borrado);
    }
    this.bloques = this.bloques.filter(otro => otro !== bloque);
    this.cambios = true;
  }

  // Como la web: un envío por alimento, cada uno con las notas. La web los envía todos a la vez; aquí van
  // uno tras otro, para que el último cálculo de la base incluya todos los alimentos. Antes se borra lo quitado:
  // la API borra también las notas, y los envíos las vuelven a guardar.
  async guardar() {
    if (this.guardando || this.soloLectura) {
      return;
    }
    // Pasada la medianoche, la API borraría en el registro de ayer y copiaría los alimentos en el de hoy
    if (fechaLocal(new Date()) !== this.hoy) {
      await this.mostrarAlerta('Cambió el día',
        `La página tiene el registro del ${this.hoyTexto}, y ya es otro día. Se cargará el registro de hoy, y lo que no se guardó se perderá.`);
      this.cambios = false;
      this.registroListo = false;
      await this.cargar();
      return;
    }
    const problema = validarRegistro(this.bloques);
    if (problema) {
      await this.mostrarAlerta(problema.titulo, problema.mensaje);
      return;
    }
    const borrados = borradosEnOrden(this.borrados);
    const envios = enviosDeGuardado(this.idPaciente, this.bloques, this.notas);
    if (envios.length === 0 && borrados.length === 0) {
      // La API no guarda notas sin alimentos: la web lo intenta y recibe un error
      if (this.notas.trim()) {
        await this.mostrarAlerta('Faltan alimentos', 'Las notas se guardan junto con los alimentos: agrega al menos uno.');
      } else {
        await this.mostrarAlerta('Sin datos', 'No hay alimentos para guardar.');
      }
      return;
    }
    // Sin alimentos que enviar, las notas que borra la API no se pueden volver a guardar
    if (envios.length === 0 && this.notas.trim() && !(await this.confirmar('Las notas no se guardarán',
      'Sin alimentos, las notas no se pueden guardar. El registro de hoy quedará sin alimentos y sin notas.', 'Guardar igual'))) {
      return;
    }

    this.guardando = true;
    const total = borrados.length + envios.length;
    const noBorrados: Borrado[] = [];
    const noGuardados: string[] = [];
    let primerError: unknown = null;
    try {
      for (const [indice, borrado] of borrados.entries()) {
        this.progreso = `${indice + 1} de ${total}`;
        try {
          await lastValueFrom(borrado.tipo === 'tiempo'
            ? this.registro.borrarTiempo(this.idPaciente, borrado.idTiempo)
            : this.registro.borrarAlimento(this.idPaciente, borrado.idTiempo, borrado.idAlimento));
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
          const respuesta = await lastValueFrom(this.registro.guardarDetalle(envio.cuerpo));
          envio.fila.guardada = true;
          envio.bloque.guardado = true;
          // La base crea el registro de hoy con el primer alimento: su id sirve para el resumen
          if (respuesta.id_dieta_previa) {
            this.registroDeHoy = { id_dieta: respuesta.id_dieta_previa, fecha_dieta: this.hoy };
          }
        } catch (error) {
          if (!this.sesion.haySesion()) {
            return;
          }
          primerError = primerError ?? error;
          noGuardados.push(nombreDeFila(envio.fila));
        }
      }
    } finally {
      this.guardando = false;
      this.progreso = '';
    }

    // Lo que no se pudo borrar queda para el próximo intento
    this.borrados = noBorrados;
    const fallidos = noBorrados.length + noGuardados.length;
    if (fallidos === 0) {
      // Todo está en la base, aunque después falle la recarga
      this.cambios = false;
      // El texto de la web
      await this.mostrarToast('Guardado', 'El registro dietario ha sido guardado exitosamente.');
      this.cargarResumen();
      await this.cargarRegistro();
      return;
    }

    // Lo que alcanzó a guardarse ya está en la base: el resumen lo muestra, y la pantalla conserva todo para reintentar
    this.cargarResumen();
    if (fallidos === total) {
      await this.mostrarAlerta('Error', mensajeDeLaApi(primerError, 'No se pudo guardar el registro.'));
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

  // La página se apila sobre esta: al volver con atrás, se revisa otra vez lo que faltaba
  irA(boton: BotonRequisito) {
    this.navController.navigateForward(['/ficha', this.idPaciente, boton.destino]);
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

// Como la web: una tarjeta sin tiempo, sin hora y sin alimentos
function bloqueVacio(): BloqueComida {
  return { idTiempo: null, hora: '', guardado: false, filas: [] };
}
