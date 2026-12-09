"""prompt.toml del resumen del paciente (Paso 3 de ../propuesta-resumen-paciente.md): lo lee, lo valida y arma
los mensajes para Ollama.

- El proceso lo lee antes de cada toma: un cambio rige desde el siguiente resumen, sin reiniciar. Si no es
  válido (PromptInvalido), no se toman pedidos: un error de edición no gasta pedidos.
- La ficha va en el mensaje del usuario entre marcas con un sufijo aleatorio, como el examen en el resumen
  de exámenes (worker_gpu/resumen.py): todo lo que está adentro son datos. Antes se le quitan los tokens de
  plantilla de los modelos y cualquier marca <ficha…> que traiga un texto libre.
"""

import hashlib
import re
import secrets
import tomllib
from dataclasses import dataclass
from pathlib import Path

from worker_gpu.ollama import OPCIONES
from worker_gpu.resumen import neutralizar
from worker_gpu.validacion_resumen import MINIMO, normalizar

RUTA = Path(__file__).with_name("prompt.toml")
CLAVES = {"version", "maximo_caracteres", "titulos", "instrucciones", "pedido", "reintento", "contexto"}
CLAVES_CONTEXTO = {"habitual", "maximo", "aviso"}
MAXIMO_BASE = 1500  # la base acepta hasta 1500 caracteres (char_length); la API, de 40 a 1500
LARGO_MAXIMO_VERSION = 20  # el de version_prompt en la API y la base
LARGO_MAXIMO_TITULO = 60
# Límites de cordura para [contexto]. Bajo 4096 no caben las instrucciones y las dos respuestas; con 32.768,
# qwen3:8b ocupa 9.380 MB de VRAM (medido) y no cabe con el worker abierto.
CONTEXTO_MINIMO = 4096
CONTEXTO_TOPE = 32768


class PromptInvalido(Exception):
    """prompt.toml no se puede leer o no trae lo que se espera. El mensaje dice qué."""


@dataclass(frozen=True)
class Contexto:
    habitual: int  # num_ctx de cada resumen
    maximo: int  # hasta dónde se agranda para un resumen que no cabe
    aviso: float  # desde qué parte del contexto se avisa (0.85 = 85 %)


@dataclass(frozen=True)
class Prompt:
    version: str
    maximo_caracteres: int
    titulos: tuple[str, ...]
    instrucciones: str
    pedido: str
    reintento: str
    contexto: Contexto
    huella: str  # del contenido del archivo: si cambia y la versión no, el registro lo avisa


def _entero(valor: object) -> bool:
    return isinstance(valor, int) and not isinstance(valor, bool)


def _problemas_titulos(titulos: object) -> list[str]:
    if not (isinstance(titulos, list) and titulos and all(isinstance(t, str) and t.strip() for t in titulos)):
        return ["titulos tiene que ser una lista de textos no vacíos"]
    limpios = [t.strip() for t in titulos]
    problemas = []
    if len({normalizar(t) for t in limpios}) < len(limpios):
        problemas.append("titulos tiene títulos repetidos")
    malos = [
        t for t in limpios
        if t[0] in "-•*·–" or t.endswith(":") or re.search(r"\d", t) or len(t) > LARGO_MAXIMO_TITULO
    ]  # fmt: skip
    if malos:
        problemas.append(
            f"un título no empieza con viñeta, no termina en «:», no lleva números y tiene hasta {LARGO_MAXIMO_TITULO} "
            "caracteres: " + ", ".join(f"«{t}»" for t in malos)
        )
    return problemas


def _problemas_contexto(contexto: object) -> list[str]:
    if not isinstance(contexto, dict):
        return ["[contexto] tiene que ser una tabla con habitual, maximo y aviso"]
    problemas = []
    if desconocidas := sorted(set(contexto) - CLAVES_CONTEXTO):
        problemas.append("claves desconocidas en [contexto]: " + ", ".join(desconocidas))
    if faltan := sorted(CLAVES_CONTEXTO - set(contexto)):
        problemas.append("faltan en [contexto]: " + ", ".join(faltan))
    habitual, maximo, aviso = contexto.get("habitual"), contexto.get("maximo"), contexto.get("aviso")
    if "habitual" in contexto and not (_entero(habitual) and CONTEXTO_MINIMO <= habitual <= CONTEXTO_TOPE):
        problemas.append(f"contexto.habitual tiene que ser un entero de {CONTEXTO_MINIMO} a {CONTEXTO_TOPE}")
    if "maximo" in contexto and not (_entero(maximo) and _entero(habitual) and habitual <= maximo <= CONTEXTO_TOPE):
        problemas.append(f"contexto.maximo tiene que ser un entero desde contexto.habitual hasta {CONTEXTO_TOPE}")
    if "aviso" in contexto and not (isinstance(aviso, (int, float)) and not isinstance(aviso, bool) and 0 < aviso <= 1):
        problemas.append("contexto.aviso tiene que ser un número mayor que 0 y hasta 1 (0.85 = 85 %)")
    return problemas


def _problemas(datos: dict) -> list[str]:
    problemas = []
    if desconocidas := sorted(set(datos) - CLAVES):
        problemas.append("claves desconocidas: " + ", ".join(desconocidas))
    if faltan := sorted(CLAVES - set(datos)):
        problemas.append("faltan: " + ", ".join(faltan))
    version = datos.get("version")
    if "version" in datos and not (isinstance(version, str) and 0 < len(version.strip()) <= LARGO_MAXIMO_VERSION):
        problemas.append(f"version tiene que ser un texto de 1 a {LARGO_MAXIMO_VERSION} caracteres")
    maximo = datos.get("maximo_caracteres")
    if "maximo_caracteres" in datos and not (_entero(maximo) and MINIMO < maximo <= MAXIMO_BASE):
        problemas.append(f"maximo_caracteres tiene que ser un entero de {MINIMO + 1} a {MAXIMO_BASE}")
    if "titulos" in datos:
        problemas += _problemas_titulos(datos["titulos"])
    for clave in ("instrucciones", "pedido", "reintento"):
        if clave in datos and not (isinstance(datos[clave], str) and datos[clave].strip()):
            problemas.append(f"{clave} tiene que ser un texto no vacío")
    if isinstance(datos.get("instrucciones"), str) and "{marca}" not in datos["instrucciones"]:
        problemas.append("instrucciones tiene que nombrar la marca que encierra la ficha: {marca}")
    if isinstance(datos.get("reintento"), str) and "{motivos}" not in datos["reintento"]:
        problemas.append("reintento tiene que llevar {motivos}: sin ellos, el modelo no sabe qué corregir")
    if "contexto" in datos:
        problemas += _problemas_contexto(datos["contexto"])
    return problemas


def cargar_prompt(ruta: Path = RUTA) -> Prompt:
    """Lee y valida prompt.toml. Lanza PromptInvalido con todos los problemas juntos."""
    try:
        contenido = ruta.read_bytes()
    except OSError as exc:
        raise PromptInvalido(f"No se pudo leer {ruta.name} ({type(exc).__name__}).") from None
    try:
        datos = tomllib.loads(contenido.decode("utf-8"))
    except UnicodeDecodeError:
        raise PromptInvalido(f"{ruta.name} no está en UTF-8.") from None
    except tomllib.TOMLDecodeError as exc:
        raise PromptInvalido(f"{ruta.name} no es un TOML válido: {exc}.") from None
    if problemas := _problemas(datos):
        raise PromptInvalido(f"{ruta.name} no es válido: " + "; ".join(problemas) + ".")
    contexto = datos["contexto"]
    return Prompt(
        version=datos["version"].strip(),
        maximo_caracteres=datos["maximo_caracteres"],
        titulos=tuple(t.strip() for t in datos["titulos"]),
        instrucciones=datos["instrucciones"].strip(),
        pedido=datos["pedido"].strip(),
        reintento=datos["reintento"].strip(),
        contexto=Contexto(contexto["habitual"], contexto["maximo"], float(contexto["aviso"])),
        huella=hashlib.sha256(contenido).hexdigest()[:12],
    )


def avisos(prompt: Prompt) -> list[str]:
    """Lo que no impide usar el prompt, pero conviene saber. El ciclo lo registra cuando cambia el archivo."""
    if prompt.contexto.habitual != OPCIONES["num_ctx"]:
        return [
            f"contexto.habitual es {prompt.contexto.habitual} y el worker usa {OPCIONES['num_ctx']}: "
            "al alternar con él, Ollama recargará el modelo."
        ]
    return []


def titulos_en_linea(titulos: tuple[str, ...]) -> str:
    """«Motivo de la consulta», «Alertas» y «Pendientes»."""
    citados = [f"«{t}»" for t in titulos]
    return citados[0] if len(citados) == 1 else ", ".join(citados[:-1]) + " y " + citados[-1]


_MARCA_FICHA = re.compile(r"(?:<|&lt;)\s*/?\s*ficha[^>\n]{0,20}?(?:>|&gt;)", re.I)


def armar_mensajes(prompt: Prompt, texto_ficha: str, *, sufijo: str | None = None) -> list[dict]:
    """Los mensajes para /api/chat: el sistema con las instrucciones y el usuario con la ficha entre marcas
    y el pedido."""
    marca = f"ficha-{sufijo or secrets.token_hex(3)}"
    ficha, _ = neutralizar(texto_ficha)
    ficha = _MARCA_FICHA.sub("", ficha)
    sistema = (
        prompt.instrucciones.replace("{marca}", marca)
        .replace("{maximo}", str(prompt.maximo_caracteres))
        .replace("{titulos}", titulos_en_linea(prompt.titulos))
    )
    return [
        {"role": "system", "content": sistema},
        {"role": "user", "content": f"<{marca}>\n{ficha.strip()}\n</{marca}>\n\n" + prompt.pedido.replace("{marca}", marca)},
    ]
