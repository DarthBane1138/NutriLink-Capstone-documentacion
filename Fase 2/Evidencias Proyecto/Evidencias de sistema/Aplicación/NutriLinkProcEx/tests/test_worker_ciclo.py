"""El ciclo del worker de la GPU con la API, la descarga, la relectura, Ollama y el reloj simulados: cada
respuesta de la API (decisión 4 del Paso 10), los plazos, las esperas y Ctrl+C, para las relecturas y
para los resúmenes (pasos 12.4 y 12.6). Sin GPU, Ollama ni red."""

import asyncio
import logging
import signal

import httpx
import pytest

from procesador import descarga
from procesador.errores import DescargaFallida, NoProcesable
from procesador.modelos import RespuestaProcesar
from tests.ollama_simulado import EXAMEN, TEXTOS, OllamaSimulado
from worker_gpu import ciclo as modulo_ciclo
from worker_gpu.api import Devolucion, ErrorApi, TokenInvalido, Trabajo, TrabajoResumen
from worker_gpu.ciclo import Ciclo, Detencion
from worker_gpu.config import ConfigWorker
from worker_gpu.relectura import ErrorRelectura
from worker_gpu.resumen import VERSION_PROMPT

# El ciclo resume con VERSION_PROMPT (v4 desde el Paso 12.6): los resúmenes simulados son los de esa
# versión, y estas pruebas siguen valiendo si se vuelve a la v3.
BUENO, INCOMPLETO = TEXTOS[VERSION_PROMPT]

URL ="https://cuenta.r2.cloudflarestorage.com/bucket/examen.jpg?X-Amz-Signature=secreta"
TOKEN = "t" * 43


def trabajo(intento: int = 1, tamano: int | None = 4) -> Trabajo:
    return Trabajo("3f2b8c1e-0000-4000-8000-000000000001", "Prueba GPU", intento, 3, 15, "image/jpeg", tamano, URL, 300)


LISTO = RespuestaProcesar(
    resultado="listo", tipo_documento="C", ruta="vlm_gpu", calidad=0.9995, aviso_calidad="gpu", motor="docling 2.133.0 + LightOnOCR-2-1B", markdown="| a |\n"
)


class Reloj:
    """Reloj simulado: dormir() lo adelanta. `al_dormir` se llama en cada espera."""

    def __init__(self):
        self.t = 1000.0
        self.esperas: list[float] = []
        self.al_dormir = None

    def __call__(self) -> float:
        return self.t

    def dormir(self, s: float) -> None:
        self.esperas.append(s)
        self.t += s
        if self.al_dormir:
            self.al_dormir()


GUARDADO = Devolucion(200, {"mensaje": "Resumen guardado.", "resumen": {"id_resumen": 13, "estado": "listo"}})


class ApiFalsa:
    """`tomas`: lo que responde /tomar, en orden (un Trabajo, None o una excepción). `devoluciones`:
    lo que responde /devolver, en orden (una Devolucion); la última se repite. `resumenes` y
    `devoluciones_resumen`: lo mismo para /resumen/tomar y /resumen/devolver."""

    def __init__(
        self,
        tomas,
        devoluciones=(Devolucion(200, {"mensaje": "Resultado guardado.", "examen": {"estado_ocr": "listo"}}),),
        *,
        resumenes=(),
        devoluciones_resumen=(GUARDADO,),
    ):
        self.tomas = list(tomas)
        self.devoluciones = list(devoluciones)
        self.devueltos: list[tuple[str, dict]] = []
        self.resumenes = list(resumenes)
        self.devoluciones_resumen = list(devoluciones_resumen)
        self.devueltos_resumen: list[tuple[int, dict]] = []
        self.tomas_resumen = 0

    @staticmethod
    def _siguiente(cola: list):
        respuesta = cola.pop(0) if cola else None
        if isinstance(respuesta, Exception):
            raise respuesta
        return respuesta

    def tomar(self):
        return self._siguiente(self.tomas)

    def devolver(self, uuid, cuerpo):
        self.devueltos.append((uuid, cuerpo))
        return self.devoluciones.pop(0) if len(self.devoluciones) > 1 else self.devoluciones[0]

    def tomar_resumen(self):
        self.tomas_resumen += 1
        return self._siguiente(self.resumenes)

    def devolver_resumen(self, id_resumen, cuerpo):
        self.devueltos_resumen.append((id_resumen, cuerpo))
        return self.devoluciones_resumen.pop(0) if len(self.devoluciones_resumen) > 1 else self.devoluciones_resumen[0]


@pytest.fixture
def config() -> ConfigWorker:
    return ConfigWorker(_env_file=None)


def armar(config, api, *, releer=None, descargar=None, reloj=None, ollama: OllamaSimulado | None = None, resumir=None):
    reloj = reloj or Reloj()
    llamados: list[dict] = []

    def releer_falso(datos, mime, cfg, *, limite):
        llamados.append({"datos": datos, "mime": mime, "limite": limite})
        return LISTO

    extra = {"resumir": resumir} if resumir else {}
    c = Ciclo(
        config,
        api,
        ollama=ollama.cliente() if ollama else None,
        releer=releer or releer_falso,
        descargar=descargar or (lambda t, cfg: b"JPEG"),
        reloj=reloj,
        dormir=reloj.dormir,
        **extra,
    )
    return c, reloj, llamados


# --- Un trabajo ----------------------------------------------------------------------------------


def test_un_trabajo_listo_se_devuelve_con_su_intento(config):
    api = ApiFalsa([trabajo(intento=2)])
    c, reloj, llamados = armar(config, api)
    c.correr(una_vez=True)
    ((uuid, cuerpo),) = api.devueltos
    assert uuid == "3f2b8c1e-0000-4000-8000-000000000001"
    assert cuerpo == {"intento": 2, **LISTO.model_dump(mode="json")}
    assert set(cuerpo) == {"intento", "resultado", "tipo_documento", "ruta", "calidad", "aviso_calidad", "motor", "markdown", "motivo"}
    # La relectura se corta 3 min antes del plazo de 15 de la toma.
    assert llamados == [{"datos": b"JPEG", "mime": "image/jpeg", "limite": 1000.0 + 15 * 60 - 180}]


def test_con_la_cola_vacia_y_una_vez_no_hace_nada(config):
    api = ApiFalsa([None])
    c, reloj, llamados = armar(config, api)
    c.correr(una_vez=True)
    assert (api.devueltos, llamados, reloj.esperas) == ([], [], [])


def test_no_procesable_se_devuelve_como_resultado(config):
    def releer(*a, **k):
        raise NoProcesable("no_parece_examen", "El documento no parece un examen de laboratorio.", tipo_documento="C")

    api = ApiFalsa([trabajo()])
    c, _, _ = armar(config, api, releer=releer)
    c.correr(una_vez=True)
    cuerpo = api.devueltos[0][1]
    assert (cuerpo["resultado"], cuerpo["motivo"]) == ("no_procesable", {"codigo": "no_parece_examen", "mensaje": "El documento no parece un examen de laboratorio."})
    assert cuerpo["markdown"] is None and cuerpo["ruta"] is None


@pytest.mark.parametrize(
    ("falla", "error"),
    [
        (ErrorRelectura("tiempo_agotado", "La relectura con GPU no alcanzó a leer ninguna página antes del plazo.", reintentable=True), ("tiempo_agotado", True)),
        (DescargaFallida("El almacenamiento respondió HTTP 403 al descargar el examen.", reintentable=True), ("descarga_fallida", True)),
        (DescargaFallida("La URL del examen no apunta a un almacenamiento permitido.", reintentable=False), ("descarga_fallida", False)),
        (RuntimeError("CUDA out of memory"), ("error_interno", True)),
    ],
)
def test_las_fallas_se_devuelven_como_error_con_codigos_que_la_web_ya_traduce(config, falla, error):
    def releer(*a, **k):
        raise falla

    api = ApiFalsa([trabajo()])
    c, _, _ = armar(config, api, releer=releer)
    c.correr(una_vez=True)
    e = api.devueltos[0][1]["error"]
    assert (e["codigo"], e["reintentable"]) == error
    assert 1 <= len(e["mensaje"]) <= 300
    if isinstance(falla, RuntimeError):
        assert e["mensaje"] == "Error interno del worker de la GPU."  # el detalle queda solo en el registro local


def test_despues_de_devolver_un_error_espera_antes_de_pedir_otro(config):
    def releer(*a, **k):
        raise ErrorRelectura("tiempo_agotado", "x", reintentable=True)

    api = ApiFalsa([trabajo(), trabajo(intento=2)])
    c, reloj, _ = armar(config, api, releer=releer)
    reloj.al_dormir = lambda: setattr(c.detencion, "pedida", sum(reloj.esperas) >= 30)
    c.correr()
    assert len(api.devueltos) == 1 and sum(reloj.esperas) == 30


def test_despues_de_un_trabajo_bueno_pide_el_siguiente_de_inmediato(config):
    api = ApiFalsa([trabajo(), trabajo(intento=2), None])
    c, reloj, _ = armar(config, api)
    reloj.al_dormir = lambda: setattr(c.detencion, "pedida", True)
    c.correr()
    assert [cuerpo["intento"] for _, cuerpo in api.devueltos] == [1, 2]
    assert reloj.esperas == [1.0]  # la primera espera fue con la cola vacía


def test_con_la_cola_vacia_espera_30_s(config):
    api = ApiFalsa([None, None])
    c, reloj, _ = armar(config, api)
    reloj.al_dormir = lambda: setattr(c.detencion, "pedida", sum(reloj.esperas) >= 60)
    c.correr()
    assert sum(reloj.esperas) == 60 and all(e <= 1 for e in reloj.esperas)  # de a 1 s, para notar Ctrl+C


# --- Respuestas de la API --------------------------------------------------------------------------


@pytest.mark.parametrize("http", [404, 409])
def test_404_o_409_al_devolver_se_descarta(config, http):
    api = ApiFalsa([trabajo()], [Devolucion(http, {"mensaje": "La toma ya no está vigente."})])
    c, reloj, _ = armar(config, api)
    c.correr(una_vez=True)
    assert len(api.devueltos) == 1 and reloj.esperas == []


def test_422_se_reenvia_una_vez_como_respuesta_invalida(config):
    api = ApiFalsa([trabajo(intento=3)], [Devolucion(422, {"mensaje": "El resultado no cumple el contrato."})])
    c, _, _ = armar(config, api)
    c.correr(una_vez=True)
    assert len(api.devueltos) == 2  # el original y respuesta_invalida; el segundo 422 no se reenvía
    segundo = api.devueltos[1][1]
    assert segundo["intento"] == 3
    assert (segundo["error"]["codigo"], segundo["error"]["reintentable"]) == ("respuesta_invalida", False)


def test_500_con_examen_no_se_reenvia(config):
    cerrada = Devolucion(500, {"mensaje": "No se pudo guardar el resultado. La toma quedó cerrada como una falla.", "examen": {}})
    api = ApiFalsa([trabajo()], [cerrada])
    c, reloj, _ = armar(config, api)
    c.correr(una_vez=True)
    assert len(api.devueltos) == 1 and reloj.esperas == []


@pytest.mark.parametrize("falla", [Devolucion(500, {"mensaje": "No se pudo guardar la devolución. La toma sigue abierta: reintente la devolución."}), Devolucion(None, {}), Devolucion(502, {})])
def test_sin_respuesta_o_500_sin_examen_se_reenvia(config, falla):
    api = ApiFalsa([trabajo()], [falla, falla, Devolucion(200, {"mensaje": "Resultado guardado."})])
    c, reloj, _ = armar(config, api)
    c.correr(una_vez=True)
    assert len(api.devueltos) == 3 and reloj.esperas == [5, 15]
    assert api.devueltos[0][1] == api.devueltos[2][1]  # el mismo cuerpo


def test_los_reenvios_paran_en_el_plazo_de_la_toma(config):
    api = ApiFalsa([trabajo()], [Devolucion(None, {})])
    c, reloj, _ = armar(config, api)
    c.correr(una_vez=True)
    assert reloj.esperas[:5] == [5, 15, 30, 60, 60]
    assert reloj.t <= 1000.0 + 15 * 60  # no pasa del plazo de 15 min desde la toma


@pytest.mark.parametrize("http", [400, 413])
def test_400_o_413_es_un_error_del_worker_y_no_se_reenvia(config, http):
    api = ApiFalsa([trabajo()], [Devolucion(http, {"mensaje": "x"})])
    c, reloj, _ = armar(config, api)
    c.correr(una_vez=True)
    assert len(api.devueltos) == 1 and reloj.esperas == []


def test_una_devolucion_de_mas_de_1_mb_se_cambia_por_respuesta_invalida(config):
    enorme = LISTO.model_copy(update={"markdown": "x" * 1_100_000})
    api = ApiFalsa([trabajo()])
    c, _, _ = armar(config, api, releer=lambda *a, **k: enorme)
    c.correr(una_vez=True)
    ((_, cuerpo),) = api.devueltos
    assert cuerpo["error"]["codigo"] == "respuesta_invalida" and "markdown" not in cuerpo


def test_tomar_con_fallas_espera_cada_vez_mas_hasta_5_min(config, caplog):
    api = ApiFalsa([ErrorApi("La API respondió HTTP 502 al pedir un trabajo.", http=502)] * 6 + [trabajo()])
    c, reloj, _ = armar(config, api)
    c.correr(una_vez=True)
    esperas = [int(r.getMessage().split("en ")[-1].split(" s")[0]) for r in caplog.records if "Se vuelve a pedir" in r.getMessage()]
    assert esperas == [30, 60, 120, 240, 300, 300]
    assert sum(reloj.esperas) == sum(esperas)  # de a 1 s, para notar un Ctrl+C
    assert len(api.devueltos) == 1  # después de la falla, la toma buena se atiende


def test_un_token_rechazado_detiene_el_ciclo(config):
    api = ApiFalsa([TokenInvalido("Token inválido.", http=403)])
    c, _, _ = armar(config, api)
    with pytest.raises(TokenInvalido):
        c.correr()


# --- Ctrl+C ---------------------------------------------------------------------------------------


def test_el_primer_ctrl_c_termina_el_examen_y_el_segundo_corta():
    d = Detencion()
    previo = signal.getsignal(signal.SIGINT)
    try:
        d.instalar()
        d._manejar(signal.SIGINT, None)
        assert d.pedida
        with pytest.raises(KeyboardInterrupt):
            d._manejar(signal.SIGINT, None)
        assert signal.getsignal(signal.SIGINT) is signal.default_int_handler
    finally:
        signal.signal(signal.SIGINT, previo)


def test_un_corte_a_mitad_de_la_relectura_devuelve_error_y_se_detiene(config):
    def releer(*a, **k):
        raise KeyboardInterrupt

    api = ApiFalsa([trabajo(), trabajo(intento=2)])
    c, _, _ = armar(config, api, releer=releer)
    c.correr()
    ((_, cuerpo),) = api.devueltos  # no tomó el segundo
    assert cuerpo["error"] == {"codigo": "error_interno", "mensaje": "El worker de la GPU se detuvo antes de terminar.", "reintentable": True}
    assert c.detencion.pedida


# --- Descarga ---------------------------------------------------------------------------------------


def test_la_descarga_compara_los_bytes_con_el_tamano_confirmado(config, monkeypatch):
    recibido = {}

    async def descargar(url, **kwargs):
        recibido.update(kwargs)
        return b"1234"

    monkeypatch.setattr(descarga, "descargar", descargar)
    assert modulo_ciclo.descargar(trabajo(tamano=4), config) == b"1234"
    assert recibido["hosts_permitidos"] == ("*.r2.cloudflarestorage.com",)
    assert recibido["tope_bytes"] == config.tamano_maximo_bytes
    with pytest.raises(DescargaFallida) as exc:
        modulo_ciclo.descargar(trabajo(tamano=5), config)
    assert exc.value.reintentable


def test_la_descarga_real_rechaza_otros_hosts(config, r2_simulado):
    # El simulador de R2 de las pruebas del Procesador está en 127.0.0.1: no es un host permitido.
    t = Trabajo("x", "Prueba GPU", 1, 3, 15, "application/pdf", None, f"{r2_simulado}/examen.pdf", 300)
    with pytest.raises(DescargaFallida) as exc:
        modulo_ciclo.descargar(t, config)
    assert not exc.value.reintentable


def test_la_descarga_real_desde_un_host_permitido(config, r2_simulado):
    t = Trabajo("x", "Prueba GPU", 1, 3, 15, "application/pdf", None, f"{r2_simulado}/examen.pdf", 300)
    permitida = config.model_copy(update={"worker_hosts_descarga": "127.0.0.1"})
    assert modulo_ciclo.descargar(t, permitida).startswith(b"%PDF-")


# --- Lo que nunca se registra --------------------------------------------------------------------


def test_el_registro_no_muestra_el_token_ni_la_url_firmada(config, caplog):
    caplog.set_level(logging.DEBUG)
    api = ApiFalsa([trabajo(), None], [Devolucion(None, {}), Devolucion(200, {"mensaje": "Resultado guardado."})])
    c, reloj, _ = armar(config.model_copy(update={"worker_gpu_token": TOKEN}), api)
    c.correr(una_vez=True)
    assert "cuenta.r2.cloudflarestorage.com" in caplog.text  # el host sí
    assert "secreta" not in caplog.text and "X-Amz" not in caplog.text and TOKEN not in caplog.text
    assert "| a |" not in caplog.text  # ni el Markdown


def test_asyncio_queda_disponible_despues_de_descargar(config, monkeypatch):
    # descargar usa asyncio.run en cada trabajo: no debe dejar un bucle cerrado como el actual.
    async def descargar(url, **kwargs):
        return b"1234"

    monkeypatch.setattr(descarga, "descargar", descargar)
    modulo_ciclo.descargar(trabajo(tamano=4), config)
    modulo_ciclo.descargar(trabajo(tamano=4), config)
    assert asyncio.run(asyncio.sleep(0, result=True))


# --- Arranque y suspensión ----------------------------------------------------------------------------


def test_evitar_suspension_pide_a_windows_mantener_el_sistema(monkeypatch):
    pedidos = []

    class Kernel32:
        def SetThreadExecutionState(self, estado):
            pedidos.append(estado)
            return 0x80000000

    monkeypatch.setattr(modulo_ciclo.sys, "platform", "win32")
    monkeypatch.setattr(modulo_ciclo.ctypes, "windll", type("W", (), {"kernel32": Kernel32()})(), raising=False)
    assert modulo_ciclo.evitar_suspension() is True
    modulo_ciclo.evitar_suspension(False)
    # ES_CONTINUOUS | ES_SYSTEM_REQUIRED, y después solo ES_CONTINUOUS (vuelve a lo normal). Nunca
    # ES_DISPLAY_REQUIRED: la pantalla se puede apagar.
    assert pedidos == [0x80000001, 0x80000000]


def test_evitar_suspension_fuera_de_windows_no_hace_nada(monkeypatch):
    monkeypatch.setattr(modulo_ciclo.sys, "platform", "linux")
    assert modulo_ciclo.evitar_suspension() is False


class _Cargado:
    detalle = {"modelo": "LightOnOCR-2-1B"}
    carga_s = 5.0
    vram_mb = 1922


def _arrancar(monkeypatch, cola, *, correr=None):
    """Corre worker_gpu.__main__.correr con la API, el modelo y el ciclo simulados."""
    import argparse

    from worker_gpu import __main__ as principal

    eventos = []

    class Api:
        def cola(self):
            if isinstance(cola, Exception):
                raise cola
            return cola

        def cola_resumen(self):
            return {"en_espera": 0, "en_curso": 0}

        def cerrar(self):
            eventos.append("cerrar")

    class CicloFalso:
        def __init__(self, config, api, *, ollama):
            assert ollama is not None
            self.detencion = type("D", (), {"instalar": lambda s: eventos.append("instalar")})()

        def revisar_ollama(self):
            eventos.append("ollama")
            return False

        def correr(self, una_vez=False):
            eventos.append(("correr", una_vez))
            if correr:
                correr()

    config = ConfigWorker(_env_file=None, worker_gpu_token=TOKEN)
    monkeypatch.setattr(principal, "obtener_config_worker", lambda: config)
    monkeypatch.setattr(principal, "_cliente_api", lambda c: Api())
    monkeypatch.setattr(principal, "configurar_registro", lambda c: None)
    monkeypatch.setattr(principal.vlm, "cuda_no_disponible", lambda: None)
    monkeypatch.setattr(principal.vlm, "cargar", lambda c: _Cargado())
    monkeypatch.setattr(principal, "Ciclo", CicloFalso)
    monkeypatch.setattr(principal, "evitar_suspension", lambda activar=True: eventos.append(("suspension", activar)) or True)
    codigo = principal.correr(argparse.Namespace(una_vez=False))
    return codigo, eventos


def test_correr_evita_la_suspension_y_la_devuelve_al_terminar(monkeypatch):
    codigo, eventos = _arrancar(monkeypatch, {"en_espera": 0, "procesando": 0})
    assert codigo == 0
    assert eventos == ["ollama", "instalar", ("suspension", True), ("correr", False), ("suspension", False), "cerrar"]


def test_sin_red_al_arrancar_el_worker_sigue_y_reintenta(monkeypatch):
    # Al iniciar sesión, la red puede no estar lista todavía.
    codigo, eventos = _arrancar(monkeypatch, ErrorApi("No se pudo conectar con la API (ConnectError)."))
    assert codigo == 0 and ("correr", False) in eventos


def test_con_un_token_rechazado_el_worker_no_arranca(monkeypatch):
    codigo, eventos = _arrancar(monkeypatch, TokenInvalido("La API rechazó el token (HTTP 403).", http=403))
    assert codigo == 1 and ("correr", False) not in eventos and "cerrar" in eventos


def test_un_ctrl_c_a_mitad_de_la_espera_cierra_limpio(monkeypatch):
    def cortar():
        raise KeyboardInterrupt

    codigo, eventos = _arrancar(monkeypatch, {"en_espera": 0, "procesando": 0}, correr=cortar)
    assert codigo == 0 and eventos[-2:] == [("suspension", False), "cerrar"]


# --- Resumen (Paso 12.4) --------------------------------------------------------------------------------


def resumen_trabajo(intento: int = 1, markdown: str = EXAMEN) -> TrabajoResumen:
    return TrabajoResumen(13, "Prueba GPU", 3, "gpu", intento, 3, 5, markdown)


def test_primero_las_relecturas_y_con_la_gpu_vacia_los_resumenes(config):
    api = ApiFalsa([trabajo(), None], resumenes=[resumen_trabajo()])
    c, _, llamados = armar(config, api, ollama=OllamaSimulado(BUENO))
    c.correr(una_vez=True)
    assert (len(llamados), api.tomas_resumen) == (1, 0)  # había una relectura: no se pidió un resumen
    c.correr(una_vez=True)
    assert (len(llamados), api.tomas_resumen, len(api.devueltos_resumen)) == (1, 1, 1)


def test_un_resumen_se_devuelve_con_su_intento_el_modelo_y_el_prompt(config, caplog):
    caplog.set_level(logging.DEBUG)
    ollama = OllamaSimulado(BUENO)
    api = ApiFalsa([None], resumenes=[resumen_trabajo(intento=2)])
    c, _, _ = armar(config, api, ollama=ollama)
    c.correr(una_vez=True)
    assert api.devueltos_resumen == [(13, {"intento": 2, "texto": BUENO, "modelo": "qwen3:8b", "version_prompt": VERSION_PROMPT})]
    assert ollama.rutas() == ["/api/version", "/api/show", "/api/chat"]  # revisa Ollama antes de tomar
    chat = ollama.pedidos[2]["cuerpo"]
    assert chat["think"] is False and chat["keep_alive"] == "1m"
    assert "Resumen de «Prueba GPU» (versión 3, aviso gpu), intento 2 de 3" in caplog.text
    assert "pasa al 1.er intento" in caplog.text and "Resumen guardado. Queda en listo." in caplog.text
    # Ni el Markdown, ni el texto del resumen, ni los datos del paciente.
    assert "Glucosa" not in caplog.text and "Hemoglobina" not in caplog.text and "Ana" not in caplog.text


@pytest.mark.parametrize("ollama", [OllamaSimulado(caido=True), OllamaSimulado(modelos=["gemma3:12b"])])
def test_sin_ollama_listo_no_se_toma_ningun_resumen(config, ollama, caplog):
    api = ApiFalsa([None] * 4, resumenes=[resumen_trabajo()])
    c, reloj, _ = armar(config, api, ollama=ollama)
    reloj.al_dormir = lambda: setattr(c.detencion, "pedida", sum(reloj.esperas) >= 90)
    c.correr()
    assert api.tomas_resumen == 0 and api.devueltos_resumen == []  # ningún intento gastado
    assert sum(reloj.esperas) == 90  # sigue atendiendo la cola de la GPU cada 30 s
    assert len([r for r in caplog.records if "Ollama no está listo" in r.getMessage()]) == 1  # un aviso, no uno cada 30 s


def test_cuando_ollama_vuelve_se_toman_los_resumenes(config, caplog):
    caplog.set_level(logging.INFO)
    ollama = OllamaSimulado(BUENO, caido=True)
    api = ApiFalsa([None] * 3, resumenes=[resumen_trabajo()])
    c, reloj, _ = armar(config, api, ollama=ollama)

    def al_dormir():
        ollama.caido = False  # Ollama se abre durante la espera
        c.detencion.pedida = bool(api.devueltos_resumen)

    reloj.al_dormir = al_dormir
    c.correr()
    assert api.devueltos_resumen[0][1]["texto"] == BUENO
    mensajes = [r.getMessage() for r in caplog.records if r.getMessage().startswith("Ollama")]
    assert "Ollama no está listo" in mensajes[0]
    assert mensajes[1] == f"Ollama 0.40.3 con qwen3:8b (prompt {VERSION_PROMPT}): el worker toma resúmenes."


def test_un_markdown_demasiado_largo_se_devuelve_sin_llamar_al_llm(config):
    ollama = OllamaSimulado()
    api = ApiFalsa([None, None], resumenes=[resumen_trabajo(markdown="x" * 12_001)])
    c, reloj, _ = armar(config, api, ollama=ollama)
    reloj.al_dormir = lambda: setattr(c.detencion, "pedida", True)
    c.correr()
    ((_, cuerpo),) = api.devueltos_resumen
    assert (cuerpo["error"]["codigo"], cuerpo["error"]["reintentable"]) == ("demasiado_largo", False)
    assert "/api/chat" not in ollama.rutas()
    assert reloj.esperas == [1.0]  # no reintentable: sin la espera tras un error; solo la de la cola vacía


def test_un_resumen_que_no_pasa_es_validacion_y_el_registro_no_trae_los_motivos(config, caplog):
    caplog.set_level(logging.DEBUG)
    api = ApiFalsa([None], resumenes=[resumen_trabajo()])
    c, _, _ = armar(config, api, ollama=OllamaSimulado(INCOMPLETO, INCOMPLETO))
    c.correr(una_vez=True)
    e = api.devueltos_resumen[0][1]["error"]
    assert (e["codigo"], e["reintentable"]) == ("validacion", False) and "Hemoglobina 11,4" in e["mensaje"]
    assert "no pasa la validación (omite → omite)" in caplog.text
    assert "Hemoglobina" not in caplog.text and "11,4" not in caplog.text and "Ana" not in caplog.text


def test_si_ollama_se_cae_al_resumir_devuelve_modelo_no_disponible_y_espera(config):
    api = ApiFalsa([None, None], resumenes=[resumen_trabajo()])
    c, reloj, _ = armar(config, api, ollama=OllamaSimulado(httpx.ConnectError("se cerró")))
    reloj.al_dormir = lambda: setattr(c.detencion, "pedida", sum(reloj.esperas) >= 30)
    c.correr()
    e = api.devueltos_resumen[0][1]["error"]
    assert (e["codigo"], e["reintentable"]) == ("modelo_no_disponible", True)
    assert sum(reloj.esperas) == 30  # reintentable: el mismo resumen suele salir primero otra vez


def test_si_ollama_no_termina_en_3_min_devuelve_tiempo_agotado(config):
    ollama = OllamaSimulado(httpx.ReadTimeout("lento"))
    api = ApiFalsa([None], resumenes=[resumen_trabajo()])
    c, _, _ = armar(config, api, ollama=ollama)
    c.correr(una_vez=True)
    assert api.devueltos_resumen[0][1]["error"] == {"codigo": "tiempo_agotado", "mensaje": "Ollama no terminó el resumen en 3 min.", "reintentable": True}
    assert ollama.pedidos[-1]["timeout"]["read"] == 180


def test_un_error_de_la_api_al_tomar_un_resumen_espera_como_en_la_gpu(config):
    api = ApiFalsa([None, None], resumenes=[ErrorApi("La API respondió HTTP 502 al pedir un resumen.", http=502), resumen_trabajo()])
    c, reloj, _ = armar(config, api, ollama=OllamaSimulado(BUENO))
    c.correr(una_vez=True)
    assert sum(reloj.esperas) == 30 and len(api.devueltos_resumen) == 1


def test_un_token_rechazado_al_tomar_un_resumen_detiene_el_ciclo(config):
    api = ApiFalsa([None], resumenes=[TokenInvalido("Token inválido.", http=403)])
    c, _, _ = armar(config, api, ollama=OllamaSimulado())
    with pytest.raises(TokenInvalido):
        c.correr()


def test_con_las_dos_colas_vacias_y_una_vez_no_hace_nada(config, caplog):
    caplog.set_level(logging.INFO)
    api = ApiFalsa([None])
    c, reloj, _ = armar(config, api, ollama=OllamaSimulado())
    c.correr(una_vez=True)
    assert api.tomas_resumen == 1 and reloj.esperas == [] and api.devueltos_resumen == []
    assert "No hay exámenes en la cola de la GPU ni resúmenes en su cola." in caplog.text


# Las respuestas de /resumen/devolver: las mismas reglas que /devolver, con el plazo de 5 min del resumen.


@pytest.mark.parametrize("http", [404, 409])
def test_resumen_404_o_409_al_devolver_se_descarta(config, http):
    api = ApiFalsa([None], resumenes=[resumen_trabajo()], devoluciones_resumen=[Devolucion(http, {"mensaje": "La toma ya no está vigente."})])
    c, reloj, _ = armar(config, api, ollama=OllamaSimulado(BUENO))
    c.correr(una_vez=True)
    assert len(api.devueltos_resumen) == 1 and reloj.esperas == []


def test_resumen_422_se_reenvia_una_vez_como_respuesta_invalida(config, caplog):
    rechazo = Devolucion(422, {"mensaje": "texto debe tener de 40 a 1500 caracteres."})
    api = ApiFalsa([None], resumenes=[resumen_trabajo(intento=3)], devoluciones_resumen=[rechazo])
    c, _, _ = armar(config, api, ollama=OllamaSimulado(BUENO))
    c.correr(una_vez=True)
    assert len(api.devueltos_resumen) == 2  # el original y respuesta_invalida; el segundo 422 no se reenvía
    assert api.devueltos_resumen[1][1] == {
        "intento": 3,
        "error": {"codigo": "respuesta_invalida", "mensaje": "El worker armó un resumen que la API no acepta. Revisa el registro del worker.", "reintentable": False},
        "modelo": "qwen3:8b",
        "version_prompt": VERSION_PROMPT,
    }
    assert "HTTP 422: texto debe tener de 40 a 1500 caracteres." in caplog.text


def test_resumen_500_con_la_toma_cerrada_no_se_reenvia(config):
    cerrada = Devolucion(500, {"mensaje": "No se pudo guardar el resumen. La toma quedó cerrada como una falla.", "resumen": {"estado": "fallido"}})
    api = ApiFalsa([None], resumenes=[resumen_trabajo()], devoluciones_resumen=[cerrada])
    c, reloj, _ = armar(config, api, ollama=OllamaSimulado(BUENO))
    c.correr(una_vez=True)
    assert len(api.devueltos_resumen) == 1 and reloj.esperas == []


@pytest.mark.parametrize(
    "falla",
    [Devolucion(500, {"mensaje": "No se pudo guardar la devolución. La toma sigue abierta: reintente la devolución."}), Devolucion(None, {}), Devolucion(502, {})],
)
def test_resumen_sin_respuesta_o_500_abierto_se_reenvia(config, falla):
    api = ApiFalsa([None], resumenes=[resumen_trabajo()], devoluciones_resumen=[falla, falla, GUARDADO])
    c, reloj, _ = armar(config, api, ollama=OllamaSimulado(BUENO))
    c.correr(una_vez=True)
    assert len(api.devueltos_resumen) == 3 and reloj.esperas == [5, 15]
    assert api.devueltos_resumen[0][1] == api.devueltos_resumen[2][1]  # el mismo cuerpo


def test_resumen_los_reenvios_paran_en_el_plazo_de_5_min(config):
    api = ApiFalsa([None], resumenes=[resumen_trabajo()], devoluciones_resumen=[Devolucion(None, {})])
    c, reloj, _ = armar(config, api, ollama=OllamaSimulado(BUENO))
    c.correr(una_vez=True)
    assert reloj.esperas[:5] == [5, 15, 30, 60, 60]
    assert reloj.t <= 1000.0 + 5 * 60


@pytest.mark.parametrize("http", [400, 413])
def test_resumen_400_o_413_es_un_error_del_worker_y_no_se_reenvia(config, http):
    api = ApiFalsa([None], resumenes=[resumen_trabajo()], devoluciones_resumen=[Devolucion(http, {"mensaje": "x"})])
    c, reloj, _ = armar(config, api, ollama=OllamaSimulado(BUENO))
    c.correr(una_vez=True)
    assert len(api.devueltos_resumen) == 1 and reloj.esperas == []


# La VRAM: antes de una relectura, el LLM sale de la GPU (decisión 8 del Paso 12.1).


def test_antes_de_una_relectura_se_descarga_el_llm(config, caplog):
    caplog.set_level(logging.INFO)
    ollama = OllamaSimulado(cargados=["qwen3:8b"])
    en_la_relectura = {}

    def releer(datos, mime, cfg, *, limite):
        en_la_relectura["cargados"] = list(ollama.cargados)
        return LISTO

    c, _, _ = armar(config, ApiFalsa([trabajo()]), ollama=ollama, releer=releer)
    c.correr(una_vez=True)
    assert en_la_relectura["cargados"] == []
    assert any(p["ruta"] == "/api/generate" and p["cuerpo"] == {"model": "qwen3:8b", "keep_alive": 0} for p in ollama.pedidos)
    assert "qwen3:8b descargado de la GPU antes de la relectura" in caplog.text


@pytest.mark.parametrize("ollama", [OllamaSimulado(), OllamaSimulado(caido=True)])
def test_sin_el_llm_cargado_o_sin_ollama_se_relee_igual(config, ollama):
    c, _, llamados = armar(config, ApiFalsa([trabajo()]), ollama=ollama)
    c.correr(una_vez=True)
    assert len(llamados) == 1 and "/api/generate" not in ollama.rutas()  # no carga el modelo para descargarlo


def test_el_llm_queda_cargado_entre_resumenes_y_sale_antes_de_la_relectura_siguiente(config):
    ollama = OllamaSimulado(BUENO)
    en_la_relectura = {}

    def releer(datos, mime, cfg, *, limite):
        en_la_relectura["cargados"] = list(ollama.cargados)
        return LISTO

    api = ApiFalsa([None, trabajo(), None], resumenes=[resumen_trabajo()])
    c, reloj, _ = armar(config, api, ollama=ollama, releer=releer)
    reloj.al_dormir = lambda: setattr(c.detencion, "pedida", True)
    c.correr()
    assert len(api.devueltos_resumen) == 1 and len(api.devueltos) == 1
    assert en_la_relectura["cargados"] == []  # el resumen lo dejó cargado (keep_alive) y la relectura lo sacó


# Ctrl+C y fallas inesperadas al resumir.


def test_un_corte_a_mitad_del_resumen_devuelve_error_y_se_detiene(config):
    def resumir(*a, **k):
        raise KeyboardInterrupt

    api = ApiFalsa([None, None], resumenes=[resumen_trabajo(), resumen_trabajo(intento=2)])
    c, _, _ = armar(config, api, ollama=OllamaSimulado(), resumir=resumir)
    c.correr()
    ((_, cuerpo),) = api.devueltos_resumen  # no tomó el segundo
    assert cuerpo["error"] == {"codigo": "error_interno", "mensaje": "El worker se detuvo antes de terminar el resumen.", "reintentable": True}
    assert c.detencion.pedida


def test_una_falla_inesperada_al_resumir_es_error_interno_sin_el_detalle(config, caplog):
    def resumir(*a, **k):
        raise ValueError("Ana María Pérez, hemoglobina 11,4")

    api = ApiFalsa([None], resumenes=[resumen_trabajo()])
    c, _, _ = armar(config, api, ollama=OllamaSimulado(), resumir=resumir)
    c.correr(una_vez=True)
    cuerpo = api.devueltos_resumen[0][1]
    assert cuerpo["error"] == {"codigo": "error_interno", "mensaje": "Error interno del worker al resumir.", "reintentable": True}
    assert "falla inesperada (ValueError en test_worker_ciclo.py:" in caplog.text
    assert "Ana" not in caplog.text and "11,4" not in caplog.text
