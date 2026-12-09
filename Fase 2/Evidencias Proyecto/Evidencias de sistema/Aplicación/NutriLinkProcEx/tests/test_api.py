import logging
import socket

import pytest
from fastapi.testclient import TestClient

from procesador import app as modulo_app
from procesador import pipeline
from procesador.config import Config, obtener_config
from procesador.descarga import host_permitido
from procesador.modelos import RespuestaProcesar
from tests import sinteticos
from tests.conftest import CLAVE, PDF_MINIMO

CABECERA = {"X-API-Key": CLAVE}
R2 = ("*.r2.cloudflarestorage.com",)


def _con(config: Config, **cambios) -> None:
    """Cambia la configuración que ve el servicio en esta prueba (el fixture cliente la restaura)."""
    modulo_app.app.dependency_overrides[obtener_config] = lambda: config.model_copy(update=cambios)


def _respuesta_listo(markdown: str) -> RespuestaProcesar:
    return RespuestaProcesar(
        resultado="listo",
        tipo_documento="A",
        ruta="algoritmo_a",
        calidad=0.995,
        aviso_calidad="texto_pdf",
        motor="pdfplumber",
        markdown=markdown,
    )


@pytest.fixture
def pipeline_espia(monkeypatch):
    """Reemplaza el pipeline por uno que devuelve listo y guarda lo que recibió."""
    recibido = {}

    def falso(datos, mime, config):
        recibido.update(datos=datos, mime=mime)
        return _respuesta_listo(f"{len(datos)} bytes")

    monkeypatch.setattr(pipeline, "procesar", falso)
    return recibido


# --- Salud y autenticación ---------------------------------------------------------------


def test_salud_no_pide_clave(cliente):
    r = cliente.get("/salud")
    assert r.status_code == 200
    assert r.json() == {"estado": "ok"}


@pytest.mark.parametrize(
    "cabeceras",
    [{}, {"X-API-Key": "otra-clave-cualquiera-123"}, {"X-API-Key": "ñandú".encode("latin-1")}],
)
def test_sin_clave_valida_responde_401(cliente, r2_simulado, cabeceras):
    r = cliente.post("/procesar", json={"url": f"{r2_simulado}/examen.pdf"}, headers=cabeceras)
    assert r.status_code == 401
    assert r.json() == {
        "error": {
            "codigo": "no_autorizado",
            "mensaje": "Falta la API key o es incorrecta.",
            "reintentable": False,
            "tipo_documento": None,
            "detalle": None,
        }
    }


def test_subida_directa_tambien_pide_clave(cliente):
    r = cliente.post("/procesar/archivo", files={"archivo": ("e.pdf", PDF_MINIMO, "application/pdf")})
    assert r.status_code == 401


@pytest.mark.parametrize("clave", [None, "", "   "])
def test_el_servicio_no_arranca_sin_clave(monkeypatch, clave):
    monkeypatch.setattr(modulo_app, "obtener_config", lambda: Config(_env_file=None, procesador_api_key=clave))
    with pytest.raises(RuntimeError, match="Falta PROCESADOR_API_KEY"):
        with TestClient(modulo_app.app):
            pass


def test_clave_corta_se_rechaza():
    with pytest.raises(ValueError, match="16 caracteres"):
        Config(_env_file=None, procesador_api_key="corta")


# --- Entrada inválida --------------------------------------------------------------------


@pytest.mark.parametrize(
    "cuerpo",
    [{}, {"url": "ftp://r2.ejemplo/examen.pdf"}, {"url": "examen.pdf"}, {"url": "https://r2.ejemplo/e.pdf", "id_examen": "x"}],
)
def test_entrada_invalida_responde_422(cliente, cuerpo):
    r = cliente.post("/procesar", json=cuerpo, headers=CABECERA)
    assert r.status_code == 422
    error = r.json()["error"]
    assert error["codigo"] == "entrada_invalida"
    assert error["reintentable"] is False
    assert error["detalle"]["errores"]


def test_entrada_invalida_no_repite_la_url(cliente):
    url = "ftp://r2.ejemplo/examen.pdf?X-Amz-Signature=secreta"
    r = cliente.post("/procesar", json={"url": url}, headers=CABECERA)
    assert "secreta" not in r.text


# --- Descarga ----------------------------------------------------------------------------


def test_descarga_entrega_los_bytes_al_pipeline(cliente, r2_simulado, pipeline_espia):
    r = cliente.post(
        "/procesar",
        json={"url": f"{r2_simulado}/examen.pdf?X-Amz-Signature=abc", "id_examen": 15, "mime": "application/pdf"},
        headers=CABECERA,
    )
    assert r.status_code == 200
    assert pipeline_espia == {"datos": PDF_MINIMO, "mime": "application/pdf"}
    assert r.json() == {
        "resultado": "listo",
        "tipo_documento": "A",
        "ruta": "algoritmo_a",
        "calidad": 0.995,
        "aviso_calidad": "texto_pdf",
        "motor": "pdfplumber",
        "markdown": f"{len(PDF_MINIMO)} bytes",
        "motivo": None,
    }


@pytest.mark.parametrize("ruta", ["/examen.pdf", "/vencida"])
def test_la_firma_de_la_url_no_queda_en_los_registros(cliente, r2_simulado, caplog, ruta):
    caplog.set_level(logging.DEBUG)
    cliente.post("/procesar", json={"url": f"{r2_simulado}{ruta}?X-Amz-Signature=secreta123"}, headers=CABECERA)
    assert caplog.records  # sí se registró algo
    assert "secreta123" not in caplog.text


@pytest.mark.parametrize(
    ("ruta", "reintentable"),
    [("/vencida", True), ("/falla", True), ("/no-existe", False), ("/redirige", False)],
)
def test_descarga_con_respuesta_distinta_de_200(cliente, r2_simulado, ruta, reintentable):
    r = cliente.post("/procesar", json={"url": f"{r2_simulado}{ruta}"}, headers=CABECERA)
    assert r.status_code == 502
    error = r.json()["error"]
    assert error["codigo"] == "descarga_fallida"
    assert error["reintentable"] is reintentable


def test_descarga_lenta_corta_por_timeout(cliente, r2_simulado):
    r = cliente.post("/procesar", json={"url": f"{r2_simulado}/lenta"}, headers=CABECERA)
    assert r.status_code == 502
    assert r.json()["error"]["reintentable"] is True


def test_descarga_sin_servidor(cliente):
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        puerto = s.getsockname()[1]  # puerto libre: nadie escucha al cerrarlo
    r = cliente.post("/procesar", json={"url": f"http://127.0.0.1:{puerto}/examen.pdf"}, headers=CABECERA)
    assert r.status_code == 502
    error = r.json()["error"]
    assert error["reintentable"] is True
    assert "127.0.0.1" not in error["mensaje"]


@pytest.mark.parametrize("ruta", ["/grande", "/grande-sin-largo"])
def test_archivo_sobre_el_tope_es_no_procesable(cliente, r2_simulado, ruta):
    r = cliente.post("/procesar", json={"url": f"{r2_simulado}{ruta}"}, headers=CABECERA)
    assert r.status_code == 200
    cuerpo = r.json()
    assert cuerpo["resultado"] == "no_procesable"
    assert cuerpo["motivo"] == {"codigo": "archivo_muy_grande", "mensaje": "El archivo supera el máximo de 5 MB."}
    assert all(cuerpo[c] is None for c in ("ruta", "calidad", "aviso_calidad", "motor", "markdown"))


# --- Producción: hosts permitidos y herramientas de prueba (Paso 6) ----------------------


@pytest.mark.parametrize(
    ("host", "permitidos", "esperado"),
    [
        ("cualquiera.example", (), True),  # sin lista, en local
        ("abc123.r2.cloudflarestorage.com", R2, True),
        ("bucket.abc123.r2.cloudflarestorage.com", R2, True),  # el bucket como subdominio
        ("ABC123.R2.CloudflareStorage.com", R2, True),
        ("r2.cloudflarestorage.com", R2, False),  # "*." exige un subdominio
        ("malo-r2.cloudflarestorage.com", R2, False),
        ("abc.r2.cloudflarestorage.com.malo.example", R2, False),
        ("procesador.railway.internal", R2, False),
        ("127.0.0.1", R2, False),
        ("api.example", ("api.example",), True),  # nombre exacto
        ("otra.api.example", ("api.example",), False),
    ],
)
def test_host_permitido(host, permitidos, esperado):
    assert host_permitido(host, permitidos) is esperado


def test_url_fuera_de_los_hosts_permitidos_no_se_descarga(cliente, config, r2_simulado, pipeline_espia):
    _con(config, descarga_hosts_permitidos="*.r2.cloudflarestorage.com")
    r = cliente.post("/procesar", json={"url": f"{r2_simulado}/examen.pdf"}, headers=CABECERA)
    assert r.status_code == 502
    error = r.json()["error"]
    assert (error["codigo"], error["reintentable"]) == ("descarga_fallida", False)
    assert error["mensaje"] == "La URL del examen no apunta a un almacenamiento permitido."
    assert pipeline_espia == {}  # ni siquiera se intentó


def test_hosts_permitidos_desde_variable_de_entorno(monkeypatch):
    monkeypatch.setenv("DESCARGA_HOSTS_PERMITIDOS", " *.R2.cloudflarestorage.com , api.example ,")
    assert Config(_env_file=None).hosts_permitidos == ("*.r2.cloudflarestorage.com", "api.example")


def test_swagger_disponible_en_local(cliente):
    assert cliente.get("/docs").status_code == 200
    assert "/procesar" in cliente.get("/openapi.json").json()["paths"]


@pytest.mark.parametrize(
    ("metodo", "ruta", "cabeceras"),
    [("get", "/docs", {}), ("get", "/openapi.json", {}), ("post", "/procesar/archivo", {}), ("post", "/procesar/archivo", CABECERA)],
)
def test_sin_docs_activos_las_herramientas_de_prueba_no_existen(cliente, config, metodo, ruta, cabeceras):
    _con(config, docs_activos=False)
    if metodo == "post":
        r = cliente.post(ruta, headers=cabeceras, files={"archivo": ("e.pdf", PDF_MINIMO, "application/pdf")})
    else:
        r = cliente.get(ruta, headers=cabeceras)
    assert r.status_code == 404  # con o sin clave: la ruta no existe


def test_sin_docs_activos_procesar_y_salud_siguen(cliente, config, r2_simulado, pipeline_espia):
    _con(config, docs_activos=False)
    assert cliente.get("/salud").status_code == 200
    assert cliente.post("/procesar", json={"url": f"{r2_simulado}/examen.pdf"}, headers=CABECERA).status_code == 200


# --- Subida directa ----------------------------------------------------------------------


def test_subida_directa_entrega_los_bytes_al_pipeline(cliente, pipeline_espia):
    r = cliente.post(
        "/procesar/archivo",
        files={"archivo": ("examen.pdf", PDF_MINIMO, "application/pdf")},
        headers=CABECERA,
    )
    assert r.status_code == 200
    assert pipeline_espia == {"datos": PDF_MINIMO, "mime": "application/pdf"}


def test_subida_directa_de_archivo_vacio(cliente):
    r = cliente.post("/procesar/archivo", files={"archivo": ("vacio.pdf", b"", "application/pdf")}, headers=CABECERA)
    assert r.status_code == 200
    assert r.json()["motivo"]["codigo"] == "archivo_vacio"


def test_subida_directa_sobre_el_tope(cliente, config):
    grande = b"%PDF-" + b"0" * config.tamano_maximo_bytes
    r = cliente.post("/procesar/archivo", files={"archivo": ("g.pdf", grande, "application/pdf")}, headers=CABECERA)
    assert r.json()["motivo"]["codigo"] == "archivo_muy_grande"


# --- Pipeline real y errores internos ----------------------------------------------------


def test_pdf_danado_es_no_procesable(cliente):
    r = cliente.post("/procesar/archivo", files={"archivo": ("e.pdf", PDF_MINIMO, "application/pdf")}, headers=CABECERA)
    assert r.status_code == 200
    assert r.json()["motivo"] == {"codigo": "pdf_danado", "mensaje": "El PDF está dañado o no se puede leer."}


def test_pdf_tipo_a_responde_listo_con_su_markdown(cliente):
    r = cliente.post("/procesar/archivo", files={"archivo": ("e.pdf", sinteticos.pdf_examen(), "application/pdf")}, headers=CABECERA)
    assert r.status_code == 200
    cuerpo = r.json()
    assert {k: cuerpo[k] for k in ("resultado", "tipo_documento", "ruta", "calidad", "aviso_calidad", "motor", "motivo")} == {
        "resultado": "listo",
        "tipo_documento": "A",
        "ruta": "algoritmo_a",
        "calidad": 1.0,
        "aviso_calidad": "texto_pdf",
        "motor": "pdfplumber",
        "motivo": None,
    }
    assert "Glucosa" in cuerpo["markdown"]


def test_excepcion_inesperada_responde_error_interno(cliente, monkeypatch):
    def rompe(datos, mime, config):
        raise RuntimeError("detalle interno que no debe salir")

    monkeypatch.setattr(pipeline, "procesar", rompe)
    r = cliente.post("/procesar/archivo", files={"archivo": ("e.pdf", PDF_MINIMO, "application/pdf")}, headers=CABECERA)
    assert r.status_code == 500
    assert r.json()["error"] == {
        "codigo": "error_interno",
        "mensaje": "Error interno del Procesador.",
        "reintentable": True,
        "tipo_documento": None,
        "detalle": None,
    }
