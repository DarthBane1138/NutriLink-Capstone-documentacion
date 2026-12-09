"""El proceso del resumen del paciente (Paso 3 de ../propuesta-resumen-paciente.md): toma los pedidos de la API,
resume cada ficha con el LLM de Ollama y devuelve el texto o la falla, de a uno. Los turnos con los exámenes
los decide la API.

- Cada vuelta lee prompt.toml (si no es válido, no toma) y revisa que Ollama responda y tenga el modelo (si no,
  tampoco: la API no reintenta y el pedido quedaría fallido). Con un pedido, lo resume, lo devuelve y pregunta
  de nuevo enseguida. Sin pedido (turno de los exámenes o cola vacía) espera WORKER_ESPERA_COLA_VACIA_S (30 s);
  tras un 5xx o una falla de red, WORKER_ESPERA_TRAS_ERROR_S, que se duplica hasta WORKER_ESPERA_MAXIMA_S. El
  registro avisa solo los cambios de estado.
- La devolución sigue la nota del Paso 2 (Ciclo.entregar).
- Una línea por pedido, en la consola y en logs/resumen_paciente.log: id, caracteres de la ficha, tokens de
  entrada y de salida, contexto, tiempo y estado. Nunca el token, la ficha, el texto del resumen ni el mensaje
  de la falla (puede citar el resumen): solo códigos y nombres de reglas.
- Ctrl+C: en una espera, termina; durante un resumen, devuelve error_interno y termina.
"""

import json
import logging
import time
import traceback
from collections.abc import Callable
from logging.handlers import RotatingFileHandler
from pathlib import Path

from resumen_paciente import resumen
from resumen_paciente.api import ClienteApiPaciente, TrabajoPaciente, TrabajoSinId
from resumen_paciente.ficha import FichaInvalida
from resumen_paciente.prompt import Prompt, PromptInvalido, avisos, cargar_prompt
from worker_gpu.api import ErrorApi, TokenInvalido
from worker_gpu.config import ConfigWorker
from worker_gpu.ollama import ClienteOllama, ErrorOllama
from worker_gpu.resumen import EstadoOllama, Intento, revisar_ollama

registro = logging.getLogger(__name__)

ESPERA_REENVIO_S = 5
RESPUESTA_INVALIDA = "El proceso armó un resumen que la API no acepta. Revisa su registro."
CARPETA_FICHAS = Path("salida") / "resumen_paciente" / "fichas"


def configurar_registro(config: ConfigWorker) -> None:
    """En la consola y en WORKER_LOG_DIR/resumen_paciente.log (1 MB por archivo, 5 archivos), con el formato del
    registro del worker."""
    formato = logging.Formatter("%(asctime)s %(levelname)s %(name)s: %(message)s")
    config.worker_log_dir.mkdir(parents=True, exist_ok=True)
    archivo = RotatingFileHandler(config.worker_log_dir / "resumen_paciente.log", maxBytes=1_000_000, backupCount=5, encoding="utf-8")
    consola = logging.StreamHandler()
    raiz = logging.getLogger()
    raiz.setLevel(config.nivel_log)
    for manejador in (archivo, consola):
        manejador.setFormatter(formato)
        raiz.addHandler(manejador)
    # httpx anota cada pedido HTTP en INFO: serían varias líneas cada 30 s, sin nada que contar.
    for nombre in ("httpx", "httpcore"):
        logging.getLogger(nombre).setLevel(logging.WARNING)


def _lugar(exc: BaseException) -> str:
    """Dónde ocurrió una excepción (archivo y línea), sin su mensaje: podría traer datos de la ficha."""
    pila = traceback.extract_tb(exc.__traceback__)
    return f"{Path(pila[-1].filename).name}:{pila[-1].lineno}" if pila else "?"


def _reglas(intento: Intento) -> str:
    return ", ".join(dict.fromkeys(f.regla for f in intento.fallas))


def linea_reporte(id_: int, r: resumen.Resultado, estado: str) -> str:
    """La línea de un pedido: id, caracteres de la ficha en texto, tokens de entrada y de salida (uno por
    intento), contexto (el mayor entrada + salida medido, sobre el num_ctx usado), tiempo, lo que se devolvió y
    lo que quedó en la API. Sin la ficha ni el texto."""
    partes = [f"Pedido {id_}"]
    if r.preparado is not None:
        partes.append(f"ficha {len(r.preparado.texto_ficha)} caracteres")
    if r.intentos:
        m = [i.metricas for i in r.intentos]
        partes += [
            "entrada " + "+".join(str(x["entrada_tokens"]) for x in m) + " tokens",
            "salida " + "+".join(str(x["salida_tokens"]) for x in m),
            f"contexto {max(x['entrada_tokens'] + x['salida_tokens'] for x in m)} de {r.preparado.ventana.num_ctx}",
            f"{r.segundos:.1f} s (carga {m[0]['carga_s']:.1f} s)",
        ]
    elif r.preparado is not None:
        partes.append("sin pedir al modelo")
    if r.preparado is not None and r.preparado.ventana.cerca:
        v = r.preparado.ventana
        partes.append(f"aviso: el necesario calculado es {v.necesario} de {v.num_ctx} ({v.uso:.0%})")
    if r.codigo is None:
        hecho = "pasa al 1.er intento" if len(r.intentos) == 1 else f"pasa al 2.º intento (1.º: {_reglas(r.intentos[0])})"
    elif r.codigo == "validacion" and r.intentos:
        hecho = "validacion (" + " → ".join(_reglas(i) for i in r.intentos) + ")"
    else:
        hecho = r.codigo
    partes.append(f"{hecho} → {estado}")
    return " · ".join(partes) + "."


class Ciclo:
    def __init__(
        self,
        config: ConfigWorker,
        api: ClienteApiPaciente,
        ollama: ClienteOllama,
        *,
        cargar: Callable[[], Prompt] = cargar_prompt,
        dormir: Callable[[float], None] = time.sleep,
        reloj: Callable[[], float] = time.monotonic,
        carpeta_fichas: Path | None = None,
    ):
        self.config = config
        self.api = api
        self.ollama = ollama  # un resumen.ClienteOllamaSinRecorte
        self._cargar = cargar
        self._dormir = dormir
        self._reloj = reloj
        self.carpeta_fichas = carpeta_fichas  # con --guardar-ficha
        self.estado_ollama: EstadoOllama | None = None
        # Para avisar solo los cambios: None es «aún no se revisa».
        self._ollama_listo: bool | None = None
        self._prompt: Prompt | None = None
        self._error_prompt: str | None = None
        self._mensaje_toma: str | None = None

    def leer_prompt(self) -> Prompt | None:
        """prompt.toml, leído en cada vuelta: un cambio rige desde el siguiente resumen. None si no es válido."""
        try:
            prompt = self._cargar()
        except PromptInvalido as exc:
            if str(exc) != self._error_prompt:
                registro.error("%s No se toman pedidos hasta corregirlo.", exc)
            self._error_prompt = str(exc)
            return None
        self._error_prompt = None
        anterior = self._prompt
        if anterior is None or prompt.huella != anterior.huella:
            if anterior is not None and prompt.version == anterior.version:
                registro.warning(
                    "prompt.toml cambió y sigue en la versión %s: súbela para poder comparar los resúmenes de cada versión.",
                    prompt.version,
                )
            c = prompt.contexto
            registro.info(
                "prompt.toml: versión %s · contexto %d, hasta %d · aviso desde el %.0f %%.", prompt.version, c.habitual, c.maximo, c.aviso * 100
            )
            for aviso in avisos(prompt):
                registro.warning("prompt.toml: %s", aviso)
        self._prompt = prompt
        return prompt

    def revisar_ollama(self) -> bool:
        """Si Ollama responde y tiene RESUMEN_MODELO. Sin eso no se toma: el pedido quedaría fallido."""
        modelo = self.config.resumen_modelo
        try:
            self.estado_ollama = revisar_ollama(self.ollama, modelo)
        except ErrorOllama as exc:
            self.estado_ollama = None
            if self._ollama_listo is not False:
                registro.warning("Ollama no está listo (%s). No se toman pedidos hasta que responda.", exc)
            self._ollama_listo = False
            return False
        if self._ollama_listo is not True:
            registro.info("Ollama %s con %s: se toman pedidos.", self.estado_ollama.version, modelo)
            if self.estado_ollama.version != resumen.VERSION_OLLAMA_CONFIRMADA:
                registro.warning(
                    "Qué hace Ollama con una entrada que no cabe se confirmó con la versión %s: vuelve a correr "
                    "scripts\\probar_contexto_ollama.py.",
                    resumen.VERSION_OLLAMA_CONFIRMADA,
                )
        self._ollama_listo = True
        return True

    def correr(self, *, una_vez: bool = False) -> int:
        """Atiende pedidos hasta un Ctrl+C (el KeyboardInterrupt sale de aquí). Con `una_vez`, atiende uno o
        ninguno y devuelve el código de salida: 0 si atendió uno o no había, 1 si no pudo preguntar. Deja pasar
        TokenInvalido: sin token no tiene sentido seguir."""
        c = self.config
        fallas = 0
        while True:
            prompt = self.leer_prompt()
            if prompt is None or not self.revisar_ollama():
                if una_vez:
                    return 1
                self._dormir(c.worker_espera_cola_vacia_s)
                continue
            try:
                toma = self.api.tomar_paciente()
            except TokenInvalido:
                raise
            except TrabajoSinId as exc:
                registro.error("%s Queda en curso hasta que la base lo cierre.", exc.mensaje)
                if una_vez:
                    return 1
                self._dormir(c.worker_espera_cola_vacia_s)
                continue
            except ErrorApi as exc:
                fallas += 1
                espera = min(c.worker_espera_tras_error_s * 2 ** (fallas - 1), c.worker_espera_maxima_s)
                registro.warning("%s Se vuelve a preguntar en %.0f s.", exc.mensaje, espera)
                if una_vez:
                    return 1
                self._dormir(espera)
                continue
            fallas = 0
            if toma.trabajo is None:
                mensaje = toma.mensaje or "la API no entregó un pedido."
                if una_vez:
                    registro.info("No se tomó ningún pedido: %s", mensaje)
                    return 0
                if toma.mensaje != self._mensaje_toma:
                    registro.info("Sin pedidos: %s Se vuelve a preguntar cada %.0f s.", mensaje, c.worker_espera_cola_vacia_s)
                    self._mensaje_toma = toma.mensaje
                self._dormir(c.worker_espera_cola_vacia_s)
                continue
            self._mensaje_toma = None
            self.atender(toma.trabajo, prompt)
            if una_vez:
                return 0

    def _guardar_ficha(self, trabajo: TrabajoPaciente) -> None:
        """--guardar-ficha: la ficha tal como llegó, para repetirla con `local` (solo pacientes de prueba)."""
        destino = self.carpeta_fichas / f"pedido_{trabajo.id_paciente_resumen}.json"
        try:
            self.carpeta_fichas.mkdir(parents=True, exist_ok=True)
            destino.write_text(json.dumps(trabajo.ficha, ensure_ascii=False, indent=2), encoding="utf-8")
        except (OSError, TypeError, ValueError) as exc:
            registro.warning("Pedido %d: no se pudo guardar la ficha (%s).", trabajo.id_paciente_resumen, type(exc).__name__)
            return
        registro.info("Pedido %d: ficha guardada en %s.", trabajo.id_paciente_resumen, destino)

    def atender(self, trabajo: TrabajoPaciente, prompt: Prompt) -> None:
        """Resume y devuelve un pedido, con su línea en el registro. Con Ctrl+C durante el resumen devuelve
        error_interno y vuelve a lanzar KeyboardInterrupt, para terminar."""
        id_, modelo = trabajo.id_paciente_resumen, self.config.resumen_modelo
        inicio = self._reloj()

        def falla(mensaje: str) -> resumen.Resultado:
            return resumen.Resultado(resumen.cuerpo_falla("error_interno", mensaje, modelo, prompt.version), None, [], self._reloj() - inicio)

        if self.carpeta_fichas is not None:
            self._guardar_ficha(trabajo)
        detenido = False
        try:
            preparado = resumen.preparar(trabajo.ficha, prompt)
            v = preparado.ventana
            if v.agrandada:
                registro.warning(
                    "Pedido %d: la ficha no cabe en el contexto de %d (necesario calculado: %d tokens, con dos respuestas "
                    "y el reintento). Se agranda a %d solo para este resumen.",
                    id_, v.habitual, v.necesario, v.num_ctx,
                )  # fmt: skip
            think = self.estado_ollama.think if self.estado_ollama else None
            r = resumen.resumir(self.ollama, modelo, preparado, prompt, think=think, reloj=self._reloj)
        except FichaInvalida as exc:
            r = falla(str(exc))
        except KeyboardInterrupt:
            detenido = True
            r = falla("El proceso se detuvo antes de terminar el resumen.")
        except Exception as exc:  # noqa: BLE001  (se devuelve error_interno y el proceso sigue)
            registro.error("Pedido %d: falla inesperada (%s en %s).", id_, type(exc).__name__, _lugar(exc))
            r = falla("Error interno del proceso al resumir.")
        if r.problema_contexto:
            nivel, mensaje = r.problema_contexto
            registro.log(nivel, "Pedido %d: %s.", id_, mensaje)
        if r.preparado is not None and r.preparado.ventana.agrandada and r.intentos and (memoria := resumen.vram(self.ollama, modelo)):
            registro.info("Pedido %d: %s.", id_, memoria)
        estado, nivel = self.entregar(id_, r.cuerpo)
        if r.codigo is not None or (r.preparado is not None and r.preparado.ventana.cerca):
            nivel = max(nivel, logging.WARNING)
        registro.log(nivel, linea_reporte(id_, r, estado))
        if detenido:
            raise KeyboardInterrupt

    def entregar(self, id_: int, cuerpo: dict) -> tuple[str, int]:
        """Devuelve el cuerpo (nota del Paso 2, «Devolver») y da lo que quedó, con su nivel para el registro:
        - 200: listo o fallido. 409: ya no estaba en curso (se devolvió antes, o la base lo cerró); se descarta.
        - 422 o 400 con el texto: el pedido sigue en curso; se devuelve respuesta_invalida para cerrarlo. Con una
          falla, no se insiste: queda en curso hasta que la base lo cierre.
        - 500 o sin respuesta: se reenvía una vez, a los ESPERA_REENVIO_S (si ya se había guardado, la API
          responde 409). Con otro código (413…), no se insiste."""
        reenviado = False
        while True:
            d = self.api.devolver_paciente(id_, cuerpo)
            if d.http == 200:
                return str((d.cuerpo.get("resumen") or {}).get("estado") or "devuelto"), logging.INFO
            if d.http == 409:
                return "descartado: la API respondió 409, ya no estaba en curso", logging.WARNING
            if d.http in (400, 422) and "error" not in cuerpo:
                registro.error("Pedido %d: la API no aceptó el resumen (HTTP %d: %s). Se devuelve respuesta_invalida.", id_, d.http, d.mensaje)
                cuerpo = resumen.cuerpo_falla("respuesta_invalida", RESPUESTA_INVALIDA, cuerpo["modelo"], cuerpo["version_prompt"])
                reenviado = False
                continue
            motivo = (f"HTTP {d.http}" + (f": {d.mensaje}" if d.mensaje else "")) if d.http else "sin conexión con la API"
            if reenviado or (d.http is not None and d.http < 500):
                return f"sin devolver ({motivo}); queda en curso hasta que la base lo cierre", logging.ERROR
            registro.warning("Pedido %d: no se pudo devolver (%s). Se reenvía en %d s.", id_, motivo, ESPERA_REENVIO_S)
            self._dormir(ESPERA_REENVIO_S)
            reenviado = True
