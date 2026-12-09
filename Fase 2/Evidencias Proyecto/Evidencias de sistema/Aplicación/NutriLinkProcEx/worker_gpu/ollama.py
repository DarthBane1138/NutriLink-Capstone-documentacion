"""Cliente de Ollama para el resumen (Paso 12 de ../propuesta-resumen-llm.md). Lo usan el worker de la
GPU (Paso 12.4) y la medición (scripts/medir_resumen.py, Paso 12.1).

Solo habla con un Ollama de este mismo PC (127.0.0.1, localhost o ::1): el examen nunca sale de él. Los
errores nunca traen texto del examen.
"""

import time

import httpx

OLLAMA_URL = "http://127.0.0.1:11434"
HOSTS_LOCALES = {"127.0.0.1", "localhost", "::1"}
# Decodificación sin azar (temperatura 0 y semilla fija): el mismo examen da el mismo resumen. num_ctx es
# fijo porque cambiarlo obliga a Ollama a recargar el modelo; 8192 tokens caben de sobra en un examen de
# 1 o 2 páginas (~1.400 tokens) más el prompt. num_predict acota una respuesta que no termina: un resumen
# de 1000 caracteres son ~300 tokens y el JSON de 10 valores, ~700.
OPCIONES = {"temperature": 0, "seed": 42, "num_ctx": 8192, "num_predict": 1024}


class ErrorOllama(Exception):
    """Ollama no respondió o respondió con un error. El mensaje nunca trae texto del examen."""


class TiempoAgotadoOllama(ErrorOllama):
    """Ollama no terminó de responder dentro del tiempo del pedido (timeout_s)."""


class ClienteOllama:
    """Cliente mínimo de la API de Ollama (https://docs.ollama.com/api), con httpx. Solo habla con un
    Ollama de este mismo PC: el examen nunca sale de él."""

    def __init__(self, url: str = OLLAMA_URL, *, timeout_s: float = 600, transport: httpx.BaseTransport | None = None):
        if httpx.URL(url).host not in HOSTS_LOCALES:
            raise ValueError(f"Ollama tiene que estar en este PC (127.0.0.1 o localhost), no en {httpx.URL(url).host}")
        self._http = httpx.Client(base_url=url, timeout=timeout_s, transport=transport)

    def _pedir(self, metodo: str, ruta: str, cuerpo: dict | None = None, *, timeout_s: float | None = None) -> dict:
        """`timeout_s`: el tiempo de este pedido; sin él, el del cliente. Sin streaming, Ollama no manda nada
        hasta terminar, así que acota el pedido entero."""
        try:
            r = self._http.request(metodo, ruta, json=cuerpo, timeout=httpx.USE_CLIENT_DEFAULT if timeout_s is None else timeout_s)
        except (httpx.ReadTimeout, httpx.WriteTimeout):
            raise TiempoAgotadoOllama(f"Ollama no terminó de responder en {ruta} a tiempo.") from None
        except httpx.HTTPError as exc:
            raise ErrorOllama(f"Ollama no responde en {self._http.base_url} ({type(exc).__name__}). ¿Está abierto?") from None
        if r.status_code >= 400:
            try:
                detalle = str(r.json().get("error", ""))
            except ValueError:
                detalle = ""
            raise ErrorOllama(f"Ollama respondió HTTP {r.status_code} en {ruta}: {detalle[:200]}")
        try:
            return r.json()
        except ValueError:
            raise ErrorOllama(f"En {self._http.base_url} respondió algo que no es Ollama (sin JSON en {ruta}).") from None

    def version(self) -> str:
        return self._pedir("GET", "/api/version").get("version", "?")

    def mostrar(self, modelo: str) -> dict:
        """Lo que Ollama sabe del modelo: capacidades («thinking», «vision»…), parámetros, cuantización y
        contexto máximo. ErrorOllama si no está descargado."""
        d = self._pedir("POST", "/api/show", {"model": modelo})
        contexto = [v for k, v in (d.get("model_info") or {}).items() if k.endswith(".context_length")]
        detalles = d.get("details") or {}
        return {
            "capacidades": d.get("capabilities") or [],
            "parametros": detalles.get("parameter_size"),
            "cuantizacion": detalles.get("quantization_level"),
            "contexto_maximo": contexto[0] if contexto else None,
        }

    def chat(self, modelo: str, mensajes: list[dict], *, formato: dict | None = None, think: bool | None = None,
             opciones: dict | None = None, keep_alive: str | int | None = None, timeout_s: float | None = None) -> dict:  # fmt: skip
        cuerpo: dict = {"model": modelo, "messages": mensajes, "stream": False, "options": opciones or OPCIONES}
        if formato is not None:
            cuerpo["format"] = formato
        if think is not None:  # solo a los modelos que piensan: a los demás, Ollama lo rechaza
            cuerpo["think"] = think
        if keep_alive is not None:
            cuerpo["keep_alive"] = keep_alive
        return self._pedir("POST", "/api/chat", cuerpo, timeout_s=timeout_s)

    def cargados(self) -> list[dict]:
        """Los modelos en memoria: nombre, tamaño, parte en la GPU (bytes) y contexto."""
        return self._pedir("GET", "/api/ps").get("models") or []

    def descargar(self, modelo: str, espera_s: float = 30) -> bool:
        """Saca el modelo de la memoria (keep_alive 0) y espera a que /api/ps ya no lo muestre. No hace nada
        si no está cargado: un pedido con keep_alive 0 lo cargaría para descargarlo."""
        if not any(m.get("name") == modelo or m.get("model") == modelo for m in self.cargados()):
            return True
        self._pedir("POST", "/api/generate", {"model": modelo, "keep_alive": 0})
        limite = time.monotonic() + espera_s
        while time.monotonic() < limite:
            if not any(m.get("name") == modelo or m.get("model") == modelo for m in self.cargados()):
                return True
            time.sleep(0.5)
        return False

    def cerrar(self) -> None:
        self._http.close()


def metricas(r: dict) -> dict:
    """Los tokens y los tiempos de una respuesta de /api/chat (Ollama los da en nanosegundos)."""
    s = lambda clave: round((r.get(clave) or 0) / 1e9, 2)  # noqa: E731
    return {
        "carga_s": s("load_duration"),
        "entrada_tokens": r.get("prompt_eval_count") or 0,
        "entrada_s": s("prompt_eval_duration"),
        "salida_tokens": r.get("eval_count") or 0,
        "salida_s": s("eval_duration"),
        "total_s": s("total_duration"),
        "fin": r.get("done_reason"),
        "pensamiento": len((r.get("message") or {}).get("thinking") or ""),
    }
