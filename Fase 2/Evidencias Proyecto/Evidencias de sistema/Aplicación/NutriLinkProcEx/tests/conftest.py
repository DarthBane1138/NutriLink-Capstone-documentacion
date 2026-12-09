import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit

import pytest
from fastapi.testclient import TestClient

from procesador import docling_cpu
from procesador.app import app
from procesador.config import Config, obtener_config
from tests import sinteticos

CLAVE = "clave-de-prueba-0123456789"
PDF_MINIMO = b"%PDF-1.4\n% prueba\n"
SEIS_MB = 6 * 1024 * 1024


@pytest.fixture
def config() -> Config:
    # _env_file=None: las pruebas no leen el .env local.
    return Config(_env_file=None, procesador_api_key=CLAVE, timeout_descarga_s=1)


@pytest.fixture
def cliente(config: Config):
    """Cliente del servicio con la configuración de prueba. No corre el arranque (lifespan)."""
    app.dependency_overrides[obtener_config] = lambda: config
    yield TestClient(app, raise_server_exceptions=False)
    app.dependency_overrides.clear()


class DoclingFalso:
    """Hace de docling_cpu.convertir_pdf sin cargar modelos: devuelve un examen fijo (título y una
    tabla, con sus líneas de página) que pasa el control de calidad, y guarda los bytes que recibió.
    `cambios` ajusta los campos de ResultadoDocling."""

    def __init__(self):
        self.recibidos: list[bytes] = []
        self.con_texto: list[bool] = []
        self.cambios: dict = {}

    def __call__(self, datos: bytes, config: Config, *, con_texto: bool = False) -> docling_cpu.ResultadoDocling:
        self.recibidos.append(datos)
        self.con_texto.append(con_texto)
        base = dict(
            documentos=[sinteticos.documento_docling()],
            celdas=sinteticos.lineas_docling(),
            paginas_total=1,
            paginas_leidas=1,
            parcial=False,
            confianza_ocr=0.99,
            caracteres_ocr=240,
            segundos=0.1,
            motor_ocr=config.ocr_motor,
        )
        return docling_cpu.ResultadoDocling(**{**base, **self.cambios})


@pytest.fixture
def docling_falso(monkeypatch) -> DoclingFalso:
    falso = DoclingFalso()
    monkeypatch.setattr(docling_cpu, "convertir_pdf", falso)
    return falso


class _ServidorSilencioso(ThreadingHTTPServer):
    daemon_threads = True

    def handle_error(self, request, client_address):
        # El cliente corta la conexión a propósito (tope de tamaño, timeout).
        pass


class _SimuladorR2(BaseHTTPRequestHandler):
    """Hace de R2: cada ruta simula una respuesta del almacenamiento."""

    def do_GET(self):
        ruta = urlsplit(self.path).path
        if ruta == "/examen.pdf":
            self._responder(200, PDF_MINIMO)
        elif ruta == "/vencida":
            self._responder(403, b"<Error>AccessDenied</Error>")
        elif ruta == "/no-existe":
            self._responder(404, b"<Error>NoSuchKey</Error>")
        elif ruta == "/falla":
            self._responder(500, b"")
        elif ruta == "/redirige":
            self.send_response(302)
            self.send_header("Location", "/examen.pdf")
            self.send_header("Content-Length", "0")
            self.end_headers()
        elif ruta == "/grande":
            self._responder(200, b"%PDF-" + b"0" * SEIS_MB)
        elif ruta == "/grande-sin-largo":
            # HTTP/1.0 sin Content-Length: el tope se detecta mientras llegan los bytes.
            self.send_response(200)
            self.end_headers()
            for _ in range(6):
                self.wfile.write(b"0" * 1024 * 1024)
        elif ruta == "/lenta":
            time.sleep(3)
            self._responder(200, PDF_MINIMO)
        else:
            self._responder(404, b"")

    def _responder(self, estado: int, cuerpo: bytes) -> None:
        self.send_response(estado)
        self.send_header("Content-Length", str(len(cuerpo)))
        self.end_headers()
        self.wfile.write(cuerpo)

    def log_message(self, *args):
        pass


@pytest.fixture(scope="session")
def r2_simulado():
    """URL base de un servidor HTTP local que simula las URL prefirmadas de R2."""
    servidor = _ServidorSilencioso(("127.0.0.1", 0), _SimuladorR2)
    hilo = threading.Thread(target=servidor.serve_forever, daemon=True)
    hilo.start()
    yield f"http://127.0.0.1:{servidor.server_address[1]}"
    servidor.shutdown()
    servidor.server_close()
