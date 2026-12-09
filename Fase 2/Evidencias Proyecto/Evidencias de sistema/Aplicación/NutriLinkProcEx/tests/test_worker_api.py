"""Cliente de la API del worker de la GPU, con la API simulada (httpx.MockTransport): sin red."""

import json

import httpx
import pytest

from worker_gpu.api import ClienteApi, Devolucion, ErrorApi, TokenInvalido
from worker_gpu.config import ConfigWorker

TOKEN = "t" * 43
URL_FIRMADA = "https://cuenta.r2.cloudflarestorage.com/bucket/examen.jpg?X-Amz-Signature=secreta"
TRABAJO = {
    "uuid_examen": "3f2b8c1e-0000-4000-8000-000000000001",
    "nombre_examen": "Prueba GPU",
    "intento": 2,
    "max_intentos": 3,
    "plazo_minutos": 15,
    "tipo_mime": "image/jpeg",
    "tamano_bytes": 92907,
    "descarga": {"url": URL_FIRMADA, "expira_en_segundos": 300},
}
MARKDOWN = "## Laboratorio\n\n| Examen | Resultado |\n| --- | --- |\n| Glucosa | 112 MARCA-DEL-EXAMEN |\n"
TRABAJO_RESUMEN = {
    "id_resumen": 13,
    "nombre_examen": "Prueba GPU",
    "numero_version": 3,
    "aviso_calidad": "gpu",
    "intento": 1,
    "max_intentos": 3,
    "plazo_minutos": 5,
    "markdown": MARKDOWN,
}


def cliente(manejador) -> ClienteApi:
    return ClienteApi("https://api.ejemplo/api_nutrilink/", TOKEN, transport=httpx.MockTransport(manejador))


def test_cola_lleva_el_token_y_la_ruta_del_worker():
    vistos = []

    def manejador(pedido: httpx.Request) -> httpx.Response:
        vistos.append(pedido)
        return httpx.Response(200, json={"status": "ok", "cola": {"en_espera": 1, "procesando": 0}})

    assert cliente(manejador).cola() == {"en_espera": 1, "procesando": 0}
    (pedido,) = vistos
    assert (pedido.method, str(pedido.url)) == ("GET", "https://api.ejemplo/api_nutrilink/worker_gpu/cola")
    assert pedido.headers["Authorization"] == f"Bearer {TOKEN}"


@pytest.mark.parametrize("http", [401, 403])
def test_un_token_rechazado_es_token_invalido_sin_mostrarlo(http):
    api = cliente(lambda p: httpx.Response(http, json={"status": "error", "mensaje": "Token inválido."}))
    with pytest.raises(TokenInvalido) as exc:
        api.cola()
    assert exc.value.http == http and "WORKER_GPU_TOKEN" in exc.value.mensaje and TOKEN not in exc.value.mensaje


def test_tomar_con_la_cola_vacia_es_none():
    api = cliente(lambda p: httpx.Response(200, json={"status": "ok", "mensaje": "No hay exámenes en la cola de la GPU.", "trabajo": None}))
    assert api.tomar() is None


def test_tomar_entrega_el_trabajo_sin_mostrar_la_url():
    api = cliente(lambda p: httpx.Response(200, json={"status": "ok", "trabajo": TRABAJO}))
    t = api.tomar()
    assert (t.uuid_examen, t.nombre_examen, t.intento, t.plazo_minutos, t.tamano_bytes, t.url) == (
        TRABAJO["uuid_examen"],
        "Prueba GPU",
        2,
        15.0,
        92907,
        URL_FIRMADA,
    )
    assert t.host == "cuenta.r2.cloudflarestorage.com"
    assert "secreta" not in repr(t) and "X-Amz" not in repr(t)


def test_un_trabajo_mal_formado_no_muestra_la_url():
    malo = {**TRABAJO, "intento": "dos"}
    api = cliente(lambda p: httpx.Response(200, json={"status": "ok", "trabajo": malo}))
    with pytest.raises(ErrorApi) as exc:
        api.tomar()
    assert "secreta" not in str(exc.value)


@pytest.mark.parametrize(
    ("respuesta", "http"),
    [
        (httpx.Response(502, json={"status": "error", "mensaje": "No se pudo preparar la descarga del archivo."}), 502),
        (httpx.Response(502, text="<html>Bad Gateway</html>"), 502),  # el proxy de Railway, sin JSON
        (httpx.Response(500, json={"status": "error", "mensaje": "Error del servidor."}), 500),
    ],
)
def test_tomar_con_un_error_de_la_api_lanza_error_api(respuesta, http):
    with pytest.raises(ErrorApi) as exc:
        cliente(lambda p: respuesta).tomar()
    assert exc.value.http == http and not isinstance(exc.value, TokenInvalido)


def test_sin_conexion_es_error_api_sin_http():
    def manejador(pedido):
        raise httpx.ConnectError("sin red", request=pedido)

    with pytest.raises(ErrorApi) as exc:
        cliente(manejador).tomar()
    assert exc.value.http is None


def test_devolver_envia_el_cuerpo_y_entrega_la_respuesta():
    vistos = []

    def manejador(pedido: httpx.Request) -> httpx.Response:
        vistos.append(pedido)
        return httpx.Response(200, json={"status": "ok", "mensaje": "Resultado guardado.", "examen": {"estado_ocr": "listo"}})

    d = cliente(manejador).devolver(TRABAJO["uuid_examen"], {"intento": 2, "resultado": "listo"})
    assert (d.http, d.mensaje) == (200, "Resultado guardado.")
    (pedido,) = vistos
    assert str(pedido.url).endswith(f"/worker_gpu/devolver/{TRABAJO['uuid_examen']}")
    assert json.loads(pedido.content) == {"intento": 2, "resultado": "listo"}
    assert pedido.headers["Content-Type"] == "application/json"


def test_devolver_sin_conexion_da_http_none_para_reenviar():
    def manejador(pedido):
        raise httpx.ReadTimeout("lenta", request=pedido)

    d = cliente(manejador).devolver("x", {"intento": 1})
    assert (d.http, d.cuerpo) == (None, {})


def test_devolver_con_token_rechazado_lanza_token_invalido():
    with pytest.raises(TokenInvalido):
        cliente(lambda p: httpx.Response(403, json={"mensaje": "Token inválido."})).devolver("x", {"intento": 1})


# --- Resumen (nota del Paso 12.3, sección 3) ----------------------------------------------------------


def test_la_cola_del_resumen_lleva_el_token_y_su_ruta():
    vistos = []

    def manejador(pedido: httpx.Request) -> httpx.Response:
        vistos.append(pedido)
        return httpx.Response(200, json={"status": "ok", "cola": {"en_espera": 8, "en_curso": 0}})

    assert cliente(manejador).cola_resumen() == {"en_espera": 8, "en_curso": 0}
    (pedido,) = vistos
    assert (pedido.method, str(pedido.url)) == ("GET", "https://api.ejemplo/api_nutrilink/worker_gpu/resumen/cola")
    assert pedido.headers["Authorization"] == f"Bearer {TOKEN}"


@pytest.mark.parametrize("respuesta", [httpx.Response(500, json={"status": "error", "mensaje": "Error del servidor."}), httpx.Response(404, text="")])
def test_la_cola_del_resumen_con_un_error_es_error_api(respuesta):
    with pytest.raises(ErrorApi) as exc:
        cliente(lambda p: respuesta).cola_resumen()
    assert "la cola del resumen" in exc.value.mensaje


def test_tomar_un_resumen_con_la_cola_vacia_es_none():
    api = cliente(lambda p: httpx.Response(200, json={"status": "ok", "mensaje": "No hay resúmenes en la cola.", "trabajo": None}))
    assert api.tomar_resumen() is None


def test_tomar_un_resumen_entrega_el_markdown_sin_mostrarlo(caplog):
    vistos = []

    def manejador(pedido: httpx.Request) -> httpx.Response:
        vistos.append(pedido)
        return httpx.Response(200, json={"status": "ok", "trabajo": TRABAJO_RESUMEN})

    caplog.set_level("DEBUG")
    t = cliente(manejador).tomar_resumen()
    assert (vistos[0].method, str(vistos[0].url)) == ("POST", "https://api.ejemplo/api_nutrilink/worker_gpu/resumen/tomar")
    assert (t.id_resumen, t.nombre_examen, t.numero_version, t.aviso_calidad, t.intento, t.max_intentos, t.plazo_minutos) == (
        13, "Prueba GPU", 3, "gpu", 1, 3, 5.0,
    )  # fmt: skip
    assert t.markdown == MARKDOWN
    assert "MARCA-DEL-EXAMEN" not in repr(t)
    assert all("MARCA-DEL-EXAMEN" not in r.getMessage() and TOKEN not in r.getMessage() for r in caplog.records)


@pytest.mark.parametrize(
    "malo",
    [
        {**TRABAJO_RESUMEN, "intento": "uno MARCA-DEL-EXAMEN"},
        {k: v for k, v in TRABAJO_RESUMEN.items() if k != "markdown"},
        {**TRABAJO_RESUMEN, "markdown": None},
        {**TRABAJO_RESUMEN, "id_resumen": None},
        "MARCA-DEL-EXAMEN",
    ],
)
def test_un_resumen_mal_formado_no_muestra_el_markdown(malo):
    api = cliente(lambda p: httpx.Response(200, json={"status": "ok", "trabajo": malo}))
    with pytest.raises(ErrorApi) as exc:
        api.tomar_resumen()
    assert "MARCA-DEL-EXAMEN" not in str(exc.value) and "MARCA-DEL-EXAMEN" not in str(exc.value.cuerpo)
    assert "un resumen sin el formato esperado" in exc.value.mensaje


def test_tomar_un_resumen_con_un_error_de_la_api_lanza_error_api():
    with pytest.raises(ErrorApi) as exc:
        cliente(lambda p: httpx.Response(500, json={"status": "error", "mensaje": "Error del servidor."})).tomar_resumen()
    assert exc.value.http == 500 and "al pedir un resumen (Error del servidor.)" in exc.value.mensaje


def test_devolver_un_resumen_envia_el_cuerpo_y_entrega_la_respuesta():
    vistos = []

    def manejador(pedido: httpx.Request) -> httpx.Response:
        vistos.append(pedido)
        return httpx.Response(200, json={"status": "ok", "mensaje": "Resumen guardado.", "resumen": {"id_resumen": 13, "estado": "listo"}})

    cuerpo = {"intento": 1, "texto": "Glucosa 112 mg/dL, sobre el rango (70 - 99).", "modelo": "qwen3:8b", "version_prompt": "v3"}
    d = cliente(manejador).devolver_resumen(13, cuerpo)
    assert (d.http, d.mensaje, d.cuerpo["resumen"]["estado"]) == (200, "Resumen guardado.", "listo")
    (pedido,) = vistos
    assert (pedido.method, str(pedido.url)) == ("POST", "https://api.ejemplo/api_nutrilink/worker_gpu/resumen/devolver/13")
    assert json.loads(pedido.content) == cuerpo and pedido.headers["Content-Type"] == "application/json"


def test_devolver_un_resumen_con_la_toma_cerrada_trae_el_resumen_para_no_reenviar():
    cerrada = {"status": "error", "mensaje": "No se pudo guardar el resumen. La toma quedó cerrada como una falla.", "resumen": {"id_resumen": 13, "estado": "fallido"}}
    d = cliente(lambda p: httpx.Response(500, json=cerrada)).devolver_resumen(13, {"intento": 1})
    assert d == Devolucion(500, cerrada)


def _comando_cola(monkeypatch, manejador) -> int:
    from worker_gpu import __main__ as principal

    config = ConfigWorker(_env_file=None, worker_gpu_token=TOKEN, worker_api_url="https://api.ejemplo/api_nutrilink")
    monkeypatch.setattr(principal, "obtener_config_worker", lambda: config)
    monkeypatch.setattr(principal, "_cliente_api", lambda c: cliente(manejador))
    return principal.cola()


def test_el_comando_cola_muestra_las_dos_colas_sin_tomar_nada(monkeypatch, capsys):
    vistos = []

    def manejador(pedido: httpx.Request) -> httpx.Response:
        vistos.append((pedido.method, pedido.url.path))
        if pedido.url.path.endswith("/resumen/cola"):
            return httpx.Response(200, json={"status": "ok", "cola": {"en_espera": 8, "en_curso": 0}})
        return httpx.Response(200, json={"status": "ok", "cola": {"en_espera": 0, "procesando": 0}})

    assert _comando_cola(monkeypatch, manejador) == 0
    assert capsys.readouterr().out.splitlines() == [
        "Cola de la GPU en api.ejemplo: 0 en espera, 0 procesando.",
        "Cola del resumen: 8 en espera, 0 en curso.",
    ]
    assert vistos == [("GET", "/api_nutrilink/worker_gpu/cola"), ("GET", "/api_nutrilink/worker_gpu/resumen/cola")]


def test_el_comando_cola_termina_con_error_si_la_del_resumen_falla(monkeypatch, capsys):
    def manejador(pedido: httpx.Request) -> httpx.Response:
        if pedido.url.path.endswith("/resumen/cola"):
            return httpx.Response(404, json={"status": "error", "mensaje": "Ruta no encontrada."})
        return httpx.Response(200, json={"status": "ok", "cola": {"en_espera": 0, "procesando": 0}})

    assert _comando_cola(monkeypatch, manejador) == 1
    salida = capsys.readouterr().out
    assert "Cola de la GPU" in salida and "HTTP 404 al consultar la cola del resumen" in salida and TOKEN not in salida


def test_devolver_un_resumen_sin_conexion_da_http_none_y_con_token_rechazado_se_detiene():
    def manejador(pedido):
        raise httpx.ConnectError("sin red", request=pedido)

    assert cliente(manejador).devolver_resumen(13, {"intento": 1}) == Devolucion(None, {})
    with pytest.raises(TokenInvalido):
        cliente(lambda p: httpx.Response(401, json={"mensaje": "Token no proporcionado."})).devolver_resumen(13, {"intento": 1})


# --- Configuración del token -------------------------------------------------------------------


@pytest.mark.parametrize("valor", ["corto", "con espacios " + "a" * 40, '"' + "a" * 40 + '"', "ñ" * 40])
def test_un_token_mal_formado_no_se_acepta_y_no_se_muestra(monkeypatch, valor):
    from pydantic import ValidationError

    monkeypatch.setenv("WORKER_GPU_TOKEN", valor)
    with pytest.raises(ValidationError) as exc:
        ConfigWorker(_env_file=None)
    assert valor not in str(exc.value) and "WORKER_GPU_TOKEN debe tener" in str(exc.value)


def test_token_valido_y_valores_por_defecto(monkeypatch):
    monkeypatch.setenv("WORKER_GPU_TOKEN", "A-b_" + "9" * 40)
    config = ConfigWorker(_env_file=None)
    assert config.worker_gpu_token.get_secret_value() == "A-b_" + "9" * 40
    assert "9999" not in repr(config)
    assert config.worker_api_url == "https://nutrilinkapi-production.up.railway.app/api_nutrilink"
    assert (config.worker_espera_cola_vacia_s, config.worker_margen_plazo_s) == (30, 180)
    assert config.hosts_descarga == ("*.r2.cloudflarestorage.com",)


def test_sin_token_la_configuracion_carga_igual(monkeypatch):
    # precargar y local no hablan con la API: no lo necesitan.
    monkeypatch.setenv("WORKER_GPU_TOKEN", "")
    assert ConfigWorker(_env_file=None).worker_gpu_token is None


# --- Configuración del resumen -------------------------------------------------------------------


def test_el_resumen_usa_qwen3_8b_en_el_ollama_de_este_pc_por_defecto():
    config = ConfigWorker(_env_file=None)
    assert (config.resumen_modelo, config.ollama_url) == ("qwen3:8b", "http://127.0.0.1:11434")


@pytest.mark.parametrize("url", ["http://localhost:11434", "http://127.0.0.1:11500", "http://[::1]:11434"])
def test_ollama_puede_estar_en_otro_puerto_de_este_pc(monkeypatch, url):
    monkeypatch.setenv("OLLAMA_URL", url)
    assert ConfigWorker(_env_file=None).ollama_url == url


@pytest.mark.parametrize("url", ["http://192.168.1.5:11434", "https://ollama.com", "http://0.0.0.0:11434", "127.0.0.1:11434", "no es una url"])
def test_ollama_fuera_de_este_pc_no_se_acepta(monkeypatch, url):
    from pydantic import ValidationError

    monkeypatch.setenv("OLLAMA_URL", url)
    with pytest.raises(ValidationError) as exc:
        ConfigWorker(_env_file=None)
    assert "OLLAMA_URL tiene que ser de este PC" in str(exc.value)


@pytest.mark.parametrize("modelo", ["", "m" * 51])
def test_el_modelo_del_resumen_tiene_de_1_a_50_caracteres(monkeypatch, modelo):
    from pydantic import ValidationError

    monkeypatch.setenv("RESUMEN_MODELO", modelo)
    with pytest.raises(ValidationError):
        ConfigWorker(_env_file=None)
