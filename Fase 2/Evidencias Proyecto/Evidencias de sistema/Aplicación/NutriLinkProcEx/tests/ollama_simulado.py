"""Un Ollama simulado (httpx.MockTransport) y un examen sintético con sus resúmenes v3 y v4, para las
pruebas del resumen en el worker (pasos 12.4 y 12.6). Sin Ollama ni GPU."""

import json

import httpx

from worker_gpu.ollama import ClienteOllama
from worker_gpu.validacion_resumen import INTRO_DESTACA

# Un examen sintético: dos valores fuera de rango (glucosa con H, hemoglobina con *) y uno dentro. Termina
# con el token de fin de LightOnOCR-2 escapado, como las relecturas de la GPU.
EXAMEN = r"""## LABORATORIO DE PRUEBA

| **Paciente** | Ana María Pérez Soto | **RUT** | 12.345.678-5 |
| --- | --- | --- | --- |
| **Sexo** | Femenino | **Fecha nacimiento:** | 05-04-1986 |

| **Examen** | **Resultado** | **Unidad** | **Valor de referencia** |
| --- | --- | --- | --- |
| Glucosa (ayuno) | **H**112 | mg/dL | 70 - 99 |
| Hemoglobina | 11,4 \* | g/dL | Mujeres: 12,0 - 16,0<br>Hombres: 13,5 - 17,5 |
| Creatinina | 0,80 | mg/dL | 0,50 - 1,00 |

Muestra en ayuno de 12 horas.&lt;\|im\_end\|>
"""
# Pasa la validación v3.
BUENO = (
    "Glucosa en ayuno 112 mg/dL, sobre el rango (70 - 99); hemoglobina 11,4 g/dL, bajo el rango (12,0 - 16,0). "
    "Muestra en ayuno de 12 horas."
)
# No pasa: omite la hemoglobina.
INCOMPLETO = "Glucosa 112 mg/dL, sobre el rango (70 - 99)."
# Pasa la validación v4 (glucosa sobre el rango, hemoglobina bajo el de mujeres, creatinina dentro).
BUENO_V4 = (
    f"{INTRO_DESTACA}\n\n"
    "- Valor alto: Glucosa (ayuno) 112 mg/dL (rango 70 - 99).\n"
    "- Valor bajo: Hemoglobina 11,4 g/dL (rango para mujeres 12,0 - 16,0).\n"
    "- Muestra: en ayuno de 12 horas.\n\n"
    "Conclusión: destacan la glucosa sobre su rango y la hemoglobina bajo su rango."
)
# No pasa la v4: omite la hemoglobina (solo la regla omite).
INCOMPLETO_V4 = (
    f"{INTRO_DESTACA}\n\n"
    "- Valor alto: Glucosa (ayuno) 112 mg/dL (rango 70 - 99).\n"
    "- Muestra: en ayuno de 12 horas.\n\n"
    "Conclusión: destaca la glucosa sobre su rango."
)
# Los de cada versión del prompt: (pasa, no pasa por omitir la hemoglobina).
TEXTOS = {"v3": (BUENO, INCOMPLETO), "v4": (BUENO_V4, INCOMPLETO_V4)}


class OllamaSimulado:
    """Responde /api/version, /api/show, /api/chat, /api/ps y /api/generate (keep_alive 0 descarga).

    - `respuestas`: lo que responde /api/chat, en orden: un texto o una excepción de httpx, que se lanza.
    - `modelos`: los descargados en el disco; /api/show y /api/chat responden 404 con otro.
    - `capacidades`: las de /api/show («thinking»: el modelo piensa, como Qwen3).
    - `caido`: no responde nada, como Ollama cerrado.
    Guarda cada pedido (ruta, cuerpo y timeout) y los modelos cargados en memoria (`cargados`)."""

    def __init__(self, *respuestas, modelos=("qwen3:8b",), capacidades=("completion", "thinking"), caido=False, cargados=()):
        self.respuestas = list(respuestas)
        self.modelos = set(modelos)
        self.capacidades = list(capacidades)
        self.caido = caido
        self.cargados = list(cargados)
        self.pedidos: list[dict] = []

    def __call__(self, request: httpx.Request) -> httpx.Response:
        cuerpo = json.loads(request.content) if request.content else {}
        ruta, modelo = request.url.path, cuerpo.get("model")
        self.pedidos.append({"ruta": ruta, "cuerpo": cuerpo, "timeout": request.extensions.get("timeout")})
        if self.caido:
            raise httpx.ConnectError("conexión rechazada", request=request)
        if ruta == "/api/version":
            return httpx.Response(200, json={"version": "0.40.3"})
        if ruta in ("/api/show", "/api/chat") and modelo not in self.modelos:
            return httpx.Response(404, json={"error": f"model '{modelo}' not found"})
        if ruta == "/api/show":
            return httpx.Response(200, json={
                "capabilities": self.capacidades, "details": {"parameter_size": "8.2B", "quantization_level": "Q4_K_M"},
                "model_info": {"qwen3.context_length": 40960},
            })  # fmt: skip
        if ruta == "/api/chat":
            respuesta = self.respuestas.pop(0)
            if isinstance(respuesta, Exception):
                raise respuesta
            if modelo not in self.cargados:
                self.cargados.append(modelo)
            return httpx.Response(200, json={
                "message": {"role": "assistant", "content": respuesta}, "done_reason": "stop",
                "load_duration": 4_800_000_000, "prompt_eval_count": 900, "eval_count": 60, "total_duration": 5_100_000_000,
            })  # fmt: skip
        if ruta == "/api/ps":
            return httpx.Response(200, json={"models": [{"name": m, "model": m, "size": 6 * 2**30, "size_vram": 6 * 2**30} for m in self.cargados]})
        if ruta == "/api/generate":
            if cuerpo.get("keep_alive") == 0 and modelo in self.cargados:
                self.cargados.remove(modelo)
            return httpx.Response(200, json={"done": True})
        return httpx.Response(404, json={"error": "ruta no simulada"})

    def cliente(self) -> ClienteOllama:
        return ClienteOllama(transport=httpx.MockTransport(self))

    def rutas(self) -> list[str]:
        return [p["ruta"] for p in self.pedidos]
