"""El ciclo del worker: las relecturas de la GPU (nota del Paso 9, sección 9) y los resúmenes (nota del
Paso 12.3, sección 9), de a un trabajo.

- Primero las relecturas: pide a /tomar. Solo con la cola de la GPU vacía, y si Ollama responde y tiene
  el modelo, pide a /resumen/tomar: cada modelo_no_disponible gastaría un intento del resumen. Con las dos
  vacías (o sin Ollama) espera WORKER_ESPERA_COLA_VACIA_S (30 s) y vuelve a pedir; después de un trabajo
  terminado pide el siguiente de inmediato, y después de devolver un error reintentable espera
  WORKER_ESPERA_TRAS_ERROR_S, porque el mismo trabajo suele salir primero otra vez.
- Relectura: descarga apenas toma (la URL dura 5 min) y compara los bytes con tamano_bytes. Antes de
  releer descarga el LLM de la GPU (un lote de 4 páginas sube a ~6,5 GB); el VLM queda cargado. La
  relectura se corta WORKER_MARGEN_PLAZO_S antes del plazo de la toma (a los 12 de los 15 min): lo leído
  hasta ahí sale como calidad_baja.
- Resumen: worker_gpu/resumen.py (resumir_trabajo), con el prompt VERSION_PROMPT y un tiempo máximo de 3
  de los 5 min de la toma.
- Las respuestas de la API siguen la decisión 4 del Paso 10, iguales para las dos colas (ver
  Ciclo._entregar).
- Ctrl+C: el primero termina el trabajo en curso y se detiene; el segundo lo corta, devuelve error_interno
  reintentable y se detiene (decisión 2 del Paso 10).

El registro nombra los exámenes por su nombre en la Web y nunca muestra el token, la URL firmada, el
texto del examen, el del resumen ni los motivos de la validación (nombran valores del examen).
"""

import asyncio
import ctypes
import json
import logging
import signal
import sys
import time
import traceback
from collections.abc import Callable
from dataclasses import dataclass
from logging.handlers import RotatingFileHandler
from pathlib import Path

from procesador import descarga
from procesador.errores import DescargaFallida, ErrorProcesador, NoProcesable
from worker_gpu import relectura, resumen
from worker_gpu.api import ClienteApi, Devolucion, ErrorApi, TokenInvalido, Trabajo, TrabajoResumen
from worker_gpu.config import ConfigWorker
from worker_gpu.ollama import ClienteOllama, ErrorOllama

registro = logging.getLogger(__name__)

# El parser de /devolver acepta hasta 1 MB («1mb» de Express: 1.048.576 bytes); se deja margen.
MAXIMO_CUERPO_BYTES = 1_000_000
LARGO_MAXIMO_MENSAJE = 300  # el que acepta la API en error.mensaje
ESPERAS_REENVIO_S = (5, 15, 30, 60)  # entre reenvíos de una devolución; después, 60 s


def configurar_registro(config: ConfigWorker) -> None:
    """En la consola y en WORKER_LOG_DIR/worker_gpu.log (1 MB por archivo, 5 archivos)."""
    formato = logging.Formatter("%(asctime)s %(levelname)s %(name)s: %(message)s")
    config.worker_log_dir.mkdir(parents=True, exist_ok=True)
    archivo = RotatingFileHandler(config.worker_log_dir / "worker_gpu.log", maxBytes=1_000_000, backupCount=5, encoding="utf-8")
    consola = logging.StreamHandler()
    raiz = logging.getLogger()
    raiz.setLevel(config.nivel_log)
    for manejador in (archivo, consola):
        manejador.setFormatter(formato)
        raiz.addHandler(manejador)


ES_CONTINUOUS = 0x80000000
ES_SYSTEM_REQUIRED = 0x00000001


def evitar_suspension(activar: bool = True) -> bool:
    """Que Windows no se suspenda por inactividad mientras el worker está abierto (decisión 2 del Paso
    10): con el PC suspendido, la cola espera. SetThreadExecutionState vale mientras el hilo que lo
    pidió siga vivo; la pantalla sí se apaga, y una suspensión pedida a mano (menú Inicio, cerrar la
    tapa) sigue funcionando. Se ve con `powercfg /requests`, en una consola de administrador.
    Devuelve True si Windows aceptó el pedido (False fuera de Windows)."""
    if sys.platform != "win32":
        return False
    estado = ES_CONTINUOUS | ES_SYSTEM_REQUIRED if activar else ES_CONTINUOUS
    return ctypes.windll.kernel32.SetThreadExecutionState(estado) != 0


class Detencion:
    """Ctrl+C en dos tiempos. El primero solo pide detenerse: el trabajo en curso termina y se devuelve.
    El segundo vuelve al comportamiento normal de Python y corta lo que esté haciendo."""

    def __init__(self):
        self.pedida = False

    def instalar(self) -> None:
        signal.signal(signal.SIGINT, self._manejar)

    def _manejar(self, signum, frame) -> None:
        if not self.pedida:
            self.pedida = True
            registro.warning("Ctrl+C: el worker termina el trabajo en curso y se detiene. Otro Ctrl+C lo corta ya.")
            return
        signal.signal(signal.SIGINT, signal.default_int_handler)
        raise KeyboardInterrupt


def descargar(trabajo: Trabajo, config: ConfigWorker) -> bytes:
    """El archivo del trabajo, desde R2. Lanza DescargaFallida (reintentable o no, como en el Procesador)
    o NoProcesable si pasa del tope de tamaño."""
    datos = asyncio.run(
        descarga.descargar(
            trabajo.url,
            tope_bytes=config.tamano_maximo_bytes,
            timeout_s=config.timeout_descarga_s,
            hosts_permitidos=config.hosts_descarga,
        )
    )
    if trabajo.tamano_bytes is not None and len(datos) != trabajo.tamano_bytes:
        raise DescargaFallida("El archivo descargado no coincide con el tamaño confirmado al subirlo.", reintentable=True)
    return datos


def cuerpo_error(codigo: str, mensaje: str, reintentable: bool) -> dict:
    return {"error": {"codigo": codigo, "mensaje": mensaje.strip()[:LARGO_MAXIMO_MENSAJE], "reintentable": reintentable}}


RESPUESTA_INVALIDA = (
    "respuesta_invalida",
    "El worker de la GPU armó un resultado que la API no acepta. Revisa el registro del worker.",
    False,
)
RESPUESTA_INVALIDA_RESUMEN = (
    "respuesta_invalida",
    "El worker armó un resumen que la API no acepta. Revisa el registro del worker.",
    False,
)


def _lugar(exc: BaseException) -> str:
    """Dónde ocurrió una excepción (archivo y línea), sin su mensaje: podría traer texto del examen."""
    pila = traceback.extract_tb(exc.__traceback__)
    return f"{Path(pila[-1].filename).name}:{pila[-1].lineno}" if pila else "?"


@dataclass(frozen=True)
class _Destino:
    """Cómo se devuelve un trabajo: cambia entre la cola de la GPU y la del resumen."""

    etiqueta: str  # cómo lo nombra el registro: «Examen «X»» o «Resumen de «X»»
    que: str  # «el examen» o «el resumen»: lo que vuelve a la cola si no se alcanza a devolver
    enviar: Callable[[dict], Devolucion]
    cerrada: str  # la clave que trae un 500 cuando la API ya cerró la toma como guardado_fallido
    estado: Callable[[dict], object]  # el estado que queda, desde la respuesta 200
    invalida: dict  # el cuerpo de respuesta_invalida, sin el intento


class Ciclo:
    def __init__(
        self,
        config: ConfigWorker,
        api: ClienteApi,
        *,
        ollama: ClienteOllama | None = None,
        releer: Callable = relectura.releer,
        descargar: Callable[[Trabajo, ConfigWorker], bytes] = descargar,
        resumir: Callable = resumen.resumir_trabajo,
        reloj: Callable[[], float] = time.monotonic,
        dormir: Callable[[float], None] = time.sleep,
        detencion: Detencion | None = None,
    ):
        self.config = config
        self.api = api
        # Sin Ollama (None) el worker solo relee.
        self.ollama = ollama
        self._releer = releer
        self._descargar = descargar
        self._resumir = resumir
        self._reloj = reloj
        self._dormir = dormir
        self.detencion = detencion or Detencion()
        self.estado_ollama: resumen.EstadoOllama | None = None
        self._ollama_listo: bool | None = None  # None: aún no se revisa; el registro avisa solo los cambios

    def _esperar(self, segundos: float) -> None:
        """Duerme de a poco, para que un Ctrl+C se note enseguida (en Windows, time.sleep sí se
        interrumpe con Ctrl+C)."""
        fin = self._reloj() + segundos
        while not self.detencion.pedida and (resto := fin - self._reloj()) > 0:
            self._dormir(min(resto, 1.0))

    def revisar_ollama(self) -> bool:
        """Si Ollama responde y tiene RESUMEN_MODELO. Se revisa antes de cada toma del resumen; el registro
        avisa al arrancar y cuando cambia."""
        if self.ollama is None:
            return False
        try:
            self.estado_ollama = resumen.revisar_ollama(self.ollama, self.config.resumen_modelo)
        except ErrorOllama as exc:
            self.estado_ollama = None
            if self._ollama_listo is not False:
                registro.warning("Ollama no está listo para resumir (%s). Los resúmenes esperan en la cola, sin gastar intentos.", exc)
            self._ollama_listo = False
            return False
        if self._ollama_listo is not True:
            registro.info(
                "Ollama %s con %s (prompt %s): el worker toma resúmenes.",
                self.estado_ollama.version, self.config.resumen_modelo, resumen.VERSION_PROMPT,
            )  # fmt: skip
        self._ollama_listo = True
        return True

    def correr(self, *, una_vez: bool = False) -> None:
        """Pide trabajos hasta que se pida detenerse (o, con `una_vez`, hasta atender uno o encontrar
        las dos colas vacías). Deja pasar TokenInvalido: sin token no tiene sentido seguir."""
        fallas = 0
        while not self.detencion.pedida:
            trabajo = trabajo_resumen = None
            try:
                trabajo = self.api.tomar()
                if trabajo is None and self.revisar_ollama():
                    trabajo_resumen = self.api.tomar_resumen()
            except TokenInvalido:
                raise
            except ErrorApi as exc:
                fallas += 1
                espera = min(self.config.worker_espera_tras_error_s * 2 ** (fallas - 1), self.config.worker_espera_maxima_s)
                registro.warning("%s Se vuelve a pedir en %.0f s.", exc.mensaje, espera)
                self._esperar(espera)
                continue
            fallas = 0
            if trabajo is not None:
                hubo_error = self.atender(trabajo)
            elif trabajo_resumen is not None:
                hubo_error = self.atender_resumen(trabajo_resumen)
            else:
                if una_vez:
                    registro.info(
                        "No hay exámenes en la cola de la GPU%s.",
                        " ni resúmenes en su cola" if self._ollama_listo else "; los resúmenes esperan a Ollama" if self.ollama else "",
                    )
                    return
                registro.debug("Colas vacías: se vuelve a pedir en %.0f s.", self.config.worker_espera_cola_vacia_s)
                self._esperar(self.config.worker_espera_cola_vacia_s)
                continue
            if una_vez:
                return
            if hubo_error:
                self._esperar(self.config.worker_espera_tras_error_s)

    def _descargar_llm(self) -> None:
        """Saca el LLM del resumen de la GPU antes de una relectura (decisión 8 del Paso 12.1): un lote de 4
        páginas de LightOnOCR-2 sube a ~6,5 GB, y junto al LLM (~6 GB) no caben en los 12 GB. Si Ollama no
        responde, se relee igual."""
        if self.ollama is None:
            return
        modelo = self.config.resumen_modelo
        try:
            if not any(modelo in (m.get("name"), m.get("model")) for m in self.ollama.cargados()):
                return
            inicio = self._reloj()
            if self.ollama.descargar(modelo):
                registro.info("%s descargado de la GPU antes de la relectura (%.1f s).", modelo, self._reloj() - inicio)
            else:
                registro.warning("%s sigue en la GPU después de pedir que se descargue; se relee igual.", modelo)
        except ErrorOllama as exc:
            registro.debug("No se pudo revisar Ollama antes de la relectura (%s); se relee igual.", exc)

    def atender(self, trabajo: Trabajo) -> bool:
        """Descarga, relee y devuelve un trabajo. Devuelve True si se devolvió un error."""
        inicio = self._reloj()
        plazo = inicio + trabajo.plazo_minutos * 60
        limite = max(plazo - self.config.worker_margen_plazo_s, inicio + 60)
        registro.info(
            "Examen «%s», intento %d de %d: %s, %s bytes, desde %s.",
            trabajo.nombre_examen,
            trabajo.intento,
            trabajo.max_intentos,
            trabajo.tipo_mime,
            trabajo.tamano_bytes,
            trabajo.host,
        )
        self._descargar_llm()
        detenido = False
        try:
            datos = self._descargar(trabajo, self.config)
            respuesta = self._releer(datos, trabajo.tipo_mime, self.config, limite=limite)
            cuerpo = respuesta.model_dump(mode="json")
        except NoProcesable as exc:
            cuerpo = exc.como_respuesta().model_dump(mode="json")
        except (relectura.ErrorRelectura, ErrorProcesador) as exc:
            cuerpo = cuerpo_error(exc.codigo, exc.mensaje, exc.reintentable)
        except KeyboardInterrupt:
            detenido = True
            self.detencion.pedida = True
            cuerpo = cuerpo_error("error_interno", "El worker de la GPU se detuvo antes de terminar.", True)
        except Exception:
            # El detalle va solo al registro local; a la API, un mensaje genérico.
            registro.exception("Examen «%s»: falla inesperada en la relectura.", trabajo.nombre_examen)
            cuerpo = cuerpo_error("error_interno", "Error interno del worker de la GPU.", True)

        if "error" in cuerpo:
            e = cuerpo["error"]
            registro.warning(
                "Examen «%s»: error %s (%s): %s",
                trabajo.nombre_examen,
                e["codigo"],
                "reintentable" if e["reintentable"] else "no reintentable",
                e["mensaje"],
            )
        else:
            registro.info(
                "Examen «%s»: %s · tipo %s · calidad %s · motivo %s · %.0f s.",
                trabajo.nombre_examen,
                cuerpo["resultado"],
                cuerpo.get("tipo_documento"),
                cuerpo.get("calidad"),
                (cuerpo.get("motivo") or {}).get("codigo"),
                self._reloj() - inicio,
            )
        destino = _Destino(
            etiqueta=f"Examen «{trabajo.nombre_examen}»",
            que="el examen",
            enviar=lambda c: self.api.devolver(trabajo.uuid_examen, c),
            cerrada="examen",
            estado=lambda r: (r.get("examen") or {}).get("estado_ocr"),
            invalida=cuerpo_error(*RESPUESTA_INVALIDA),
        )
        self._entregar(destino, trabajo.intento, cuerpo, plazo)
        if detenido:
            registro.warning("El worker se detuvo a mitad de una relectura (segundo Ctrl+C).")
        return "error" in cuerpo

    def atender_resumen(self, trabajo: TrabajoResumen) -> bool:
        """Resume y devuelve un trabajo de la cola del resumen. Devuelve True si se devolvió una falla
        reintentable (la de validacion o demasiado_largo no se repite: el resumen queda fallido)."""
        inicio = self._reloj()
        plazo = inicio + trabajo.plazo_minutos * 60
        modelo = self.config.resumen_modelo
        etiqueta = f"Resumen de «{trabajo.nombre_examen}»"
        registro.info(
            "%s (versión %s, aviso %s), intento %d de %d: Markdown de %d caracteres.",
            etiqueta,
            trabajo.numero_version,
            trabajo.aviso_calidad,
            trabajo.intento,
            trabajo.max_intentos,
            len(trabajo.markdown),
        )
        detenido = False
        r = None
        try:
            think = self.estado_ollama.think if self.estado_ollama else None
            cuerpo, r = self._resumir(self.ollama, modelo, trabajo.markdown, think=think, reloj=self._reloj)
        except KeyboardInterrupt:
            detenido = True
            self.detencion.pedida = True
            cuerpo = resumen.cuerpo_falla("error_interno", "El worker se detuvo antes de terminar el resumen.", True, modelo)
        except Exception as exc:
            # Sin el mensaje ni la traza completa: podrían traer texto del examen.
            registro.error("%s: falla inesperada (%s en %s).", etiqueta, type(exc).__name__, _lugar(exc))
            cuerpo = resumen.cuerpo_falla("error_interno", "Error interno del worker al resumir.", True, modelo)
        self._registrar_resumen(etiqueta, cuerpo, r, self._reloj() - inicio)
        destino = _Destino(
            etiqueta=etiqueta,
            que="el resumen",
            enviar=lambda c: self.api.devolver_resumen(trabajo.id_resumen, c),
            cerrada="resumen",
            estado=lambda respuesta: (respuesta.get("resumen") or {}).get("estado"),
            invalida=resumen.cuerpo_falla(*RESPUESTA_INVALIDA_RESUMEN, modelo),
        )
        self._entregar(destino, trabajo.intento, cuerpo, plazo)
        if detenido:
            registro.warning("El worker se detuvo a mitad de un resumen (segundo Ctrl+C).")
        error = cuerpo.get("error")
        return bool(error and error["reintentable"])

    @staticmethod
    def _registrar_resumen(etiqueta: str, cuerpo: dict, r: resumen.Resumen | None, segundos: float) -> None:
        """Una línea con el resultado: los intentos, las reglas que fallaron, el largo y el tiempo. Nunca el
        texto ni los motivos de la validación (nombran valores del examen)."""
        if r is not None:
            carga = r.intentos[0].metricas.get("carga_s") or 0
            reglas = [", ".join(dict.fromkeys(f.regla for f in i.fallas)) for i in r.intentos]
            if "error" not in cuerpo:
                previo = f" (reglas del 1.º: {reglas[0]})" if len(r.intentos) > 1 else ""
                registro.info(
                    "%s: pasa al %s intento%s · %d caracteres · %.1f s (carga %.1f s).",
                    etiqueta, "1.er" if len(r.intentos) == 1 else "2.º", previo, len(cuerpo["texto"]), segundos, carga,
                )  # fmt: skip
            else:
                registro.warning(
                    "%s: no pasa la validación (%s) · %.1f s · se devuelve validacion, no reintentable.",
                    etiqueta, " → ".join(reglas), segundos,
                )  # fmt: skip
            return
        e = cuerpo["error"]
        # Estos mensajes no traen datos del examen; el de validacion sí podría, y nunca llega aquí sin r.
        registro.warning("%s: error %s (%s): %s", etiqueta, e["codigo"], "reintentable" if e["reintentable"] else "no reintentable", e["mensaje"])

    def _entregar(self, destino: _Destino, intento: int, cuerpo: dict, plazo: float) -> None:
        """Devuelve el cuerpo con el intento de la toma (decisión 4 del Paso 10, la misma para el resumen):
        - 200: listo. 404 o 409: la toma ya no está vigente; se descarta.
        - 422: la API no aceptó el cuerpo; se reenvía una vez como respuesta_invalida, no reintentable,
          para que el trabajo no espere el plazo.
        - 500 con «examen» o «resumen»: la API cerró la toma como guardado_fallido; no se reenvía.
        - 400 o 413: un error del worker; se registra.
        - Sin respuesta, otro 500 («reintente la devolución») u otro 5xx: se reenvía con espera creciente
          hasta el plazo. Si después llega 409, ya estaba cerrada."""
        cuerpo = {"intento": intento, **cuerpo}
        if len(json.dumps(cuerpo, ensure_ascii=False).encode()) > MAXIMO_CUERPO_BYTES:
            registro.error("%s: la devolución pasa de 1 MB; se devuelve respuesta_invalida.", destino.etiqueta)
            cuerpo = {"intento": intento, **destino.invalida}
        reenvios = 0
        while True:
            d = destino.enviar(cuerpo)
            if d.http == 200:
                registro.info("%s: %s Queda en %s.", destino.etiqueta, d.mensaje, destino.estado(d.cuerpo))
                return
            if d.http in (404, 409):
                registro.warning("%s: devolución descartada (HTTP %d: %s).", destino.etiqueta, d.http, d.mensaje)
                return
            if d.http == 422:
                registro.error("%s: la API rechazó la devolución (HTTP 422: %s).", destino.etiqueta, d.mensaje)
                if (cuerpo.get("error") or {}).get("codigo") == destino.invalida["error"]["codigo"]:
                    return
                cuerpo = {"intento": intento, **destino.invalida}
                continue
            if d.http == 500 and destino.cerrada in d.cuerpo:
                registro.error("%s: %s", destino.etiqueta, d.mensaje)
                return
            if d.http in (400, 413):
                registro.error("%s: error del worker al devolver (HTTP %d: %s).", destino.etiqueta, d.http, d.mensaje)
                return
            espera = ESPERAS_REENVIO_S[min(reenvios, len(ESPERAS_REENVIO_S) - 1)]
            if self._reloj() + espera > plazo:
                registro.error(
                    "%s: no se pudo devolver antes del plazo de la toma; la API la liberará y %s vuelve a la cola.",
                    destino.etiqueta,
                    destino.que,
                )
                return
            motivo = f"HTTP {d.http}: {d.mensaje}" if d.http else "sin conexión con la API"
            registro.warning("%s: no se pudo devolver (%s). Se reenvía en %d s.", destino.etiqueta, motivo, espera)
            self._dormir(espera)
            reenvios += 1
