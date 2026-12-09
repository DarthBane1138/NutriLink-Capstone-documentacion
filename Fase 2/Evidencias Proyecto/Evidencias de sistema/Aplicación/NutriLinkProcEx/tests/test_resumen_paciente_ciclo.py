"""El proceso del resumen del paciente (Paso 3): el contexto, el resumen con Ollama y el ciclo con la API, con un
Ollama y una API simulados (httpx.MockTransport). Sin Ollama, GPU ni red."""

import json
import logging

import httpx
import pytest

from resumen_paciente import resumen
from resumen_paciente.api import ClienteApiPaciente
from resumen_paciente.ciclo import Ciclo
from resumen_paciente.prompt import cargar_prompt
from tests.ollama_simulado import OllamaSimulado
from tests.test_resumen_paciente_ficha import EJEMPLO
from tests.test_resumen_paciente_validacion import BUENO
from worker_gpu.config import ConfigWorker


class ApiSimulada:
    """Responde /resumen_paciente/tomar con `tomas` y /devolver con los códigos de `devoluciones`, en orden.
    Guarda cada cuerpo devuelto."""

    def __init__(self, tomas=(), devoluciones=()):
        self.tomas = list(tomas)
        self.devoluciones = list(devoluciones)
        self.devueltos: list[dict] = []

    def __call__(self, request: httpx.Request) -> httpx.Response:
        if request.url.path.endswith("/resumen_paciente/tomar"):
            return httpx.Response(200, json=self.tomas.pop(0))
        cuerpo = json.loads(request.content)
        self.devueltos.append(cuerpo)
        codigo = self.devoluciones.pop(0)
        if codigo == 200:
            estado = "fallido" if "error" in cuerpo else "listo"
            return httpx.Response(200, json={"status": "ok", "resumen": {"id_paciente_resumen": 17, "estado": estado}})
        return httpx.Response(codigo, json={"status": "error", "mensaje": f"simulado {codigo}"})


def _ciclo(api: ApiSimulada, ollama: OllamaSimulado) -> Ciclo:
    cliente_api = ClienteApiPaciente("https://api.simulada/api_nutrilink", "t" * 40, transport=httpx.MockTransport(api))
    cliente_ollama = resumen.ClienteOllamaSinRecorte(transport=httpx.MockTransport(ollama))
    return Ciclo(ConfigWorker(_env_file=None), cliente_api, cliente_ollama, dormir=lambda s: None)


def test_un_pedido_que_pasa_se_devuelve_y_el_registro_no_trae_la_ficha_ni_el_texto(caplog):
    api = ApiSimulada(tomas=[{"status": "ok", "trabajo": {"id_paciente_resumen": 17, "ficha": EJEMPLO}}], devoluciones=[200])
    ollama = OllamaSimulado(BUENO)
    with caplog.at_level(logging.INFO):
        assert _ciclo(api, ollama).correr(una_vez=True) == 0
    assert api.devueltos == [{"texto": BUENO, "modelo": "qwen3:8b", "version_prompt": cargar_prompt().version}]
    chat = next(p["cuerpo"] for p in ollama.pedidos if p["ruta"] == "/api/chat")
    assert chat["truncate"] is False and chat["options"]["num_ctx"] == 8192 and chat["think"] is False
    assert "Pedido 17 · ficha " in caplog.text and "contexto 960 de 8192" in caplog.text and "pasa al 1.er intento → listo." in caplog.text
    assert "Hipotiroidismo" not in caplog.text and "control mensual" not in caplog.text


@pytest.mark.parametrize(
    "devoluciones, codigos, estado",
    [
        ([422, 200], [None, "respuesta_invalida"], "fallido"),
        ([409], [None], "descartado: la API respondió 409, ya no estaba en curso"),
        ([500, 200], [None, None], "listo"),
        ([500, 500], [None, None], "sin devolver (HTTP 500: simulado 500); queda en curso hasta que la base lo cierre"),
    ],
    ids=["422_se_cierra_con_respuesta_invalida", "409_se_descarta", "500_se_reenvia_una_vez", "500_dos_veces"],
)
def test_las_respuestas_de_la_api_al_devolver(devoluciones, codigos, estado):
    api = ApiSimulada(devoluciones=devoluciones)
    assert _ciclo(api, OllamaSimulado()).entregar(17, resumen.cuerpo_texto(BUENO, "qwen3:8b", "v1"))[0] == estado
    assert [(d.get("error") or {}).get("codigo") for d in api.devueltos] == codigos


def test_una_ficha_grande_agranda_el_contexto_y_una_enorme_no_llega_al_modelo():
    prompt = cargar_prompt()
    grande = resumen.preparar({"paciente": {"edad": 40, "notas": "Anota lo que come cada día. " * 400}}, prompt)
    v = grande.ventana
    assert v.agrandada and v.num_ctx % 1024 == 0 and v.necesario <= v.num_ctx <= prompt.contexto.maximo
    ollama = OllamaSimulado(BUENO, BUENO)
    resumen.resumir(resumen.ClienteOllamaSinRecorte(transport=httpx.MockTransport(ollama)), "qwen3:8b", grande, prompt)
    assert {p["cuerpo"]["options"]["num_ctx"] for p in ollama.pedidos} == {v.num_ctx}

    enorme = resumen.preparar({"paciente": {"notas": "x" * 40_000}}, prompt)
    ollama = OllamaSimulado()
    r = resumen.resumir(resumen.ClienteOllamaSinRecorte(transport=httpx.MockTransport(ollama)), "qwen3:8b", enorme, prompt)
    assert r.codigo == "demasiado_largo" and not r.intentos and not ollama.pedidos


def test_si_ollama_dice_que_la_entrada_no_cabe_es_demasiado_largo():
    def ollama(request: httpx.Request) -> httpx.Response:
        assert json.loads(request.content)["truncate"] is False
        return httpx.Response(400, json={"error": "request (9000 tokens) exceeds the available context size (8192 tokens), try increasing it"})

    prompt = cargar_prompt()
    r = resumen.resumir(resumen.ClienteOllamaSinRecorte(transport=httpx.MockTransport(ollama)), "qwen3:8b", resumen.preparar(EJEMPLO, prompt), prompt)
    assert r.codigo == "demasiado_largo" and "Ollama midió 9000 tokens" in r.cuerpo["error"]["mensaje"]
    assert r.problema_contexto[0] == logging.ERROR
