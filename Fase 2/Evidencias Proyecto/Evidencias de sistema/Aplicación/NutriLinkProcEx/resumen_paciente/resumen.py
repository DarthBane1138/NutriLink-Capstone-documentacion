"""El resumen de una ficha con el LLM de Ollama (Paso 3 de ../propuesta-resumen-paciente.md): el contexto, el
ciclo de pedir, validar y reintentar (conversar, del worker) y la devolución a la API.

El contexto ([contexto] de prompt.toml):
- Antes de pedir se estima la entrada (calculado: FACTOR_TEXTO tokens por carácter de las instrucciones y el
  pedido, FACTOR_FICHA por carácter de la ficha) y lo necesario: la entrada, dos respuestas completas
  (num_predict) y el mensaje de reintento. Si no cabe en el habitual, se agranda solo para este resumen, hasta
  el máximo; si ni así cabe, demasiado_largo, sin llamar al modelo.
- Ollama 0.40.10 recorta sin avisar una entrada que no cabe: de 15.903 tokens dejó 4.098, sin el comienzo, y
  de una conversación que no cabe descartó el mensaje con los datos. Con "truncate": false responde HTTP 400
  con los tokens medidos (scripts/probar_contexto_ollama.py, 24-10-2026). Por eso cada pedido lo lleva
  (ClienteOllamaSinRecorte), y ese 400 es demasiado_largo.
- Después de pedir se compara con lo medido: si entrada + salida llegó al contexto, el modelo pudo perder el
  comienzo mientras respondía, y el resumen se descarta.

Los mensajes de las fallas van a la API (la base los guarda y la Web los muestra): nunca traen la ficha, y el
de validacion cita a lo más trozos cortos del resumen.
"""

import logging
import math
import re
import time
from collections.abc import Callable
from dataclasses import dataclass, field
from datetime import date

from resumen_paciente.ficha import ficha_a_texto
from resumen_paciente.prompt import Prompt, armar_mensajes
from resumen_paciente.validacion import acomodar, validar
from worker_gpu.ollama import OPCIONES, ClienteOllama, ErrorOllama, TiempoAgotadoOllama
from worker_gpu.resumen import KEEP_ALIVE, TIEMPO_MAXIMO_S, Intento, conversar, limpiar_resumen, mensaje_reintento, recortar
from worker_gpu.validacion_resumen import Falla

registro = logging.getLogger(__name__)

# La versión de Ollama con que se confirmó qué hace con una entrada que no cabe. Con otra, `correr` avisa:
# hay que volver a correr scripts/probar_contexto_ollama.py.
VERSION_OLLAMA_CONFIRMADA = "0.40.10"
# Tokens por carácter (calculado). FACTOR_TEXTO viene de la medición v4 del resumen de exámenes (~1.294 tokens
# fijos para ~4.500 caracteres de instrucciones: 0,29). FACTOR_FICHA queda sobre los 0,484 medidos con el
# Markdown de exámenes, que trae más números que la ficha (Qwen3 lee cada dígito como un token).
FACTOR_TEXTO = 0.30
FACTOR_FICHA = 0.50
TOKENS_PLANTILLA = 20  # los de la plantilla del chat (<|im_start|>, roles…)
# Caracteres de motivos en el mensaje de reintento: varias reglas con sus citas.
RESERVA_MOTIVOS = 600
MULTIPLO_CONTEXTO = 1024  # al agrandar, el contexto sube al múltiplo siguiente


# --- Ollama sin recortes ---------------------------------------------------------------------------------

_EXCEDE = re.compile(r"request \((\d+) tokens\) exceeds the available context size \((\d+) tokens\)")


class EntradaNoCabe(ErrorOllama):
    """Ollama midió más tokens de entrada que el contexto (HTTP 400 con "truncate": false)."""

    def __init__(self, tokens: int, contexto: int):
        super().__init__(f"La entrada tiene {tokens} tokens y no cabe en el contexto de {contexto}.")
        self.tokens = tokens
        self.contexto = contexto


class ClienteOllamaSinRecorte(ClienteOllama):
    """ClienteOllama (worker_gpu/ollama.py, sin modificarlo) que pide "truncate": false en cada /api/chat: si
    la entrada no cabe en num_ctx, Ollama responde HTTP 400 (EntradaNoCabe) en vez de recortarla sin avisar."""

    def _pedir(self, metodo: str, ruta: str, cuerpo: dict | None = None, *, timeout_s: float | None = None) -> dict:
        if ruta == "/api/chat" and cuerpo is not None:
            cuerpo = {**cuerpo, "truncate": False}
        try:
            return super()._pedir(metodo, ruta, cuerpo, timeout_s=timeout_s)
        except TiempoAgotadoOllama:
            raise
        except ErrorOllama as exc:
            if m := _EXCEDE.search(str(exc)):
                raise EntradaNoCabe(int(m[1]), int(m[2])) from None
            raise


def vram(cliente: ClienteOllama, modelo: str) -> str:
    """Cuánto ocupa el modelo en la GPU según /api/ps (medido), para el registro de un contexto agrandado.
    Vacío si Ollama no responde."""
    try:
        cargados = cliente.cargados()
    except ErrorOllama:
        return ""
    for m in cargados:
        if modelo in (m.get("name"), m.get("model")) and m.get("size"):
            en_gpu, total = m.get("size_vram") or 0, m["size"]
            return f"{modelo} con contexto {m.get('context_length', '?')} ocupa {en_gpu / 2**20:.0f} MB en la GPU ({en_gpu / total:.0%} del modelo)"
    return ""


# --- El contexto -----------------------------------------------------------------------------------------


@dataclass(frozen=True)
class Ventana:
    """El contexto de un resumen: lo estimado (calculado) y el num_ctx que se usa."""

    entrada_estimada: int
    necesario: int  # la entrada, dos respuestas completas y el mensaje de reintento
    num_ctx: int  # el habitual o, si no cabe, el agrandado
    habitual: int
    maximo: int
    aviso: float

    @property
    def cabe(self) -> bool:
        return self.necesario <= self.num_ctx

    @property
    def agrandada(self) -> bool:
        return self.num_ctx > self.habitual

    @property
    def uso(self) -> float:
        return self.necesario / self.num_ctx

    @property
    def cerca(self) -> bool:
        """Si el necesario pasa del aviso de prompt.toml (85 %): el registro lo avisa."""
        return self.cabe and self.uso > self.aviso


def estimar_entrada(mensajes: list[dict], texto_ficha: str) -> int:
    """Los tokens de entrada (calculado): FACTOR_FICHA por carácter de la ficha y FACTOR_TEXTO por el resto."""
    resto = sum(len(m["content"]) for m in mensajes) - len(texto_ficha)
    return math.ceil(FACTOR_TEXTO * resto + FACTOR_FICHA * len(texto_ficha)) + TOKENS_PLANTILLA


def elegir_ventana(entrada: int, prompt: Prompt) -> Ventana:
    """El contexto de un resumen. Se reservan dos respuestas completas y el mensaje de reintento: si el
    reintento no cupiera, Ollama descartaría sin avisar el mensaje con la ficha."""
    reintento = math.ceil(FACTOR_TEXTO * (len(prompt.reintento) + RESERVA_MOTIVOS))
    necesario = entrada + 2 * OPCIONES["num_predict"] + reintento
    c = prompt.contexto
    num_ctx = c.habitual if necesario <= c.habitual else min(math.ceil(necesario / MULTIPLO_CONTEXTO) * MULTIPLO_CONTEXTO, c.maximo)
    return Ventana(entrada, necesario, num_ctx, c.habitual, c.maximo, c.aviso)


# --- Un resumen ------------------------------------------------------------------------------------------


@dataclass(frozen=True)
class Preparado:
    """Lo que se le pide al modelo: la ficha en texto, los mensajes y el contexto."""

    texto_ficha: str = field(repr=False)  # datos de salud
    mensajes: list[dict] = field(repr=False)
    ventana: Ventana


def preparar(ficha: object, prompt: Prompt, hoy: date | None = None) -> Preparado:
    """Lanza ficha.FichaInvalida si la ficha no es un objeto con la sección paciente."""
    texto_ficha = ficha_a_texto(ficha, hoy)
    mensajes = armar_mensajes(prompt, texto_ficha)
    return Preparado(texto_ficha, mensajes, elegir_ventana(estimar_entrada(mensajes, texto_ficha), prompt))


@dataclass
class Resultado:
    cuerpo: dict  # la devolución a la API, sin el id
    preparado: Preparado | None  # None si la ficha no sirvió
    intentos: list[Intento]  # los pedidos al modelo; vacío si no se le pidió
    segundos: float
    problema_contexto: tuple[int, str] | None = None  # nivel y mensaje para el registro, si lo medido no calzó

    @property
    def codigo(self) -> str | None:
        return (self.cuerpo.get("error") or {}).get("codigo")


def cuerpo_texto(texto: str, modelo: str, version: str) -> dict:
    return {"texto": texto, "modelo": modelo, "version_prompt": version}


def cuerpo_falla(codigo: str, mensaje: str, modelo: str, version: str) -> dict:
    """Sin «reintentable»: la API no reintenta los pedidos (nota del Paso 2)."""
    return {"error": {"codigo": codigo, "mensaje": recortar(mensaje)}, "modelo": modelo, "version_prompt": version}


def mensaje_validacion(fallas: list[Falla]) -> str:
    """Las reglas y sus motivos, hasta 300 caracteres. La ficha no trae datos que identifiquen al paciente."""
    return recortar("No pasó la validación después del reintento: " + "; ".join(f"{f.regla}: {f.motivo}" for f in fallas) + ".")


def resumir(cliente: ClienteOllama, modelo: str, preparado: Preparado, prompt: Prompt, *, think: bool | None = None,
            reloj: Callable[[], float] = time.monotonic) -> Resultado:  # fmt: skip
    """Pide el resumen, lo acomoda y lo valida y, si no pasa, lo pide una vez más en la misma conversación, con
    los motivos. El cuerpo es el texto o la falla, con los códigos del plan: demasiado_largo, validacion,
    tiempo_agotado y modelo_no_disponible."""
    inicio = reloj()
    v = preparado.ventana

    def falla(codigo: str, mensaje: str, intentos: list[Intento], problema: tuple[int, str] | None = None) -> Resultado:
        return Resultado(cuerpo_falla(codigo, mensaje, modelo, prompt.version), preparado, intentos, reloj() - inicio, problema)

    if not v.cabe:
        mensaje = (
            f"La ficha es demasiado larga para el modelo: necesita unos {v.necesario} tokens con las respuestas y el "
            f"reintento, y el máximo es {v.maximo}."
        )
        return falla("demasiado_largo", mensaje, [])

    def evaluar(respuesta: str) -> tuple[str, None, list[Falla]]:
        texto = acomodar(limpiar_resumen(respuesta), prompt.titulos)
        return texto, None, validar(texto, preparado.texto_ficha, prompt.titulos, prompt.maximo_caracteres)

    try:
        intentos = conversar(
            cliente, modelo, preparado.mensajes, evaluar, lambda fallas: mensaje_reintento(fallas, prompt.reintento),
            think=think, opciones={**OPCIONES, "num_ctx": v.num_ctx}, keep_alive=KEEP_ALIVE,
            tiempo_maximo_s=TIEMPO_MAXIMO_S, reloj=reloj,
        )  # fmt: skip
    except EntradaNoCabe as exc:
        problema = (logging.ERROR, f"Ollama midió {exc.tokens} tokens de entrada y el contexto era de {exc.contexto}: la estimación se quedó corta")
        mensaje = f"La ficha no cupo en el contexto del modelo: Ollama midió {exc.tokens} tokens y el contexto era de {exc.contexto}."
        return falla("demasiado_largo", mensaje, [], problema)
    except TiempoAgotadoOllama:
        return falla("tiempo_agotado", f"Ollama no terminó el resumen en {TIEMPO_MAXIMO_S // 60} min.", [])
    except ErrorOllama as exc:
        registro.warning("Ollama: %s", exc)  # el mensaje de ErrorOllama nunca trae la ficha
        return falla("modelo_no_disponible", f"Ollama no respondió en el PC del proceso o no tiene el modelo {modelo}.", [])

    medidos = [(i.metricas["entrada_tokens"], i.metricas["salida_tokens"]) for i in intentos]
    if any(entrada + salida >= v.num_ctx for entrada, salida in medidos):
        problema = (logging.ERROR, f"entrada + salida llegó al contexto ({medidos} de {v.num_ctx}): revisar FACTOR_FICHA y FACTOR_TEXTO")
        mensaje = f"La respuesta llegó al límite del contexto de {v.num_ctx} tokens, así que el resumen se descartó."
        return falla("demasiado_largo", mensaje, intentos, problema)
    problema = None
    if medidos[0][0] > v.entrada_estimada:
        problema = (logging.WARNING, f"la entrada medida ({medidos[0][0]} tokens) pasó la estimada ({v.entrada_estimada}): revisar FACTOR_FICHA")
    if not intentos[-1].fallas:
        return Resultado(cuerpo_texto(intentos[-1].texto, modelo, prompt.version), preparado, intentos, reloj() - inicio, problema)
    return falla("validacion", mensaje_validacion(intentos[-1].fallas), intentos, problema)
