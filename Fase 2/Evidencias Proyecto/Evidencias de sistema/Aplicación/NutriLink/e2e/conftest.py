import os
import shutil
from pathlib import Path

import pytest
from selenium import webdriver

from paginas.login import LoginPage


SCRIPT_LISTO = """
window.__nlHistorialListo = false;
document.addEventListener('historial-listo', function () {
    window.__nlHistorialListo = true;
});
"""


def pytest_configure(config):
    ruta = Path(__file__).resolve().parent / ".env"
    if not ruta.exists():
        return
    for linea in ruta.read_text(encoding="utf-8").splitlines():
        limpia = linea.strip()
        if not limpia or limpia.startswith("#") or "=" not in limpia:
            continue
        clave, valor = limpia.split("=", 1)
        os.environ.setdefault(clave.strip(), valor.strip().strip('"').strip("'"))


def base_url():
    return os.environ.get("NL_BASE_URL", "http://127.0.0.1:8000").rstrip("/")


def binario_chrome():
    for nombre in ("google-chrome", "google-chrome-stable"):
        ruta = shutil.which(nombre)
        if ruta:
            return ruta
    pytest.exit(
        "No está Google Chrome. En Ubuntu 24.04 no uses el Chromium de Snap: "
        "instala el paquete oficial google-chrome-stable.",
        returncode=2,
    )


def crear_driver():
    opciones = webdriver.ChromeOptions()
    if os.environ.get("NL_VENTANA") != "1":
        opciones.add_argument("--headless=new")
    opciones.add_argument("--no-sandbox")
    opciones.add_argument("--disable-dev-shm-usage")
    opciones.add_argument("--window-size=1440,1200")
    opciones.binary_location = binario_chrome()
    driver = webdriver.Chrome(options=opciones)
    driver.set_page_load_timeout(45)
    driver.execute_cdp_cmd("Page.addScriptToEvaluateOnNewDocument", {"source": SCRIPT_LISTO})
    return driver


@pytest.fixture
def navegador():
    driver = crear_driver()
    yield driver
    driver.quit()


@pytest.fixture(scope="session")
def sesion():
    correo = os.environ.get("NL_CORREO", "").strip()
    contrasena = os.environ.get("NL_CONTRASENA", "").strip()
    if not correo or not contrasena:
        pytest.skip("Faltan NL_CORREO y NL_CONTRASENA. No se inició sesión.")
    driver = crear_driver()
    try:
        LoginPage(driver, base_url()).ingresar(correo, contrasena)
    except Exception:
        driver.quit()
        raise
    yield driver
    driver.quit()


@pytest.fixture(scope="session")
def paciente_id():
    valor = os.environ.get("NL_PACIENTE_ID", "").strip()
    if not valor:
        pytest.skip("Falta NL_PACIENTE_ID. No se abrió una ficha.")
    return valor


@pytest.fixture(scope="session")
def paciente_menor_id():
    valor = os.environ.get("NL_PACIENTE_MENOR_ID", "").strip()
    if not valor:
        pytest.skip("Falta NL_PACIENTE_MENOR_ID. AR-12 del menor no se ejecutó.")
    return valor
