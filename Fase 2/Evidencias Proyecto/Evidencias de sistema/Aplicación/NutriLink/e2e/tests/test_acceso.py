from selenium.webdriver.common.by import By
from selenium.webdriver.support import expected_conditions as EC

from conftest import base_url
from paginas.login import LoginPage
from paginas.otras import PanelPage


def test_el_login_local_abre(navegador):
    pagina = LoginPage(navegador, base_url())
    pagina.abrir()
    assert pagina.por_id("emailLogin").is_displayed()
    assert pagina.por_id("contraseñaLogin").is_displayed()
    assert "login" in navegador.current_url


def test_AD_02_credenciales_incorrectas_no_entran(navegador):
    panel = PanelPage(navegador, base_url())
    panel.ingresar("nadie-prueba-nl@example.com", "clave-incorrecta")
    panel.espera.until(lambda driver: "/panel/revision" not in driver.current_url or driver.find_elements(By.ID, "alerta"))
    assert "/panel/login" in navegador.current_url
    assert panel.alerta()


def test_AD_03_sin_sesion_la_revision_vuelve_al_login(navegador):
    panel = PanelPage(navegador, base_url())
    panel.ir("/panel/revision/")
    panel.espera.until(EC.url_contains("/panel/login/"))

    import os
    correo = os.environ.get("NL_ADMIN_CORREO", "").strip()
    contrasena = os.environ.get("NL_ADMIN_CONTRASENA", "").strip()
    if not correo or not contrasena:
        return
    panel.ingresar(correo, contrasena)
    panel.espera.until(EC.url_contains("/panel/revision/"))
    panel.pulsar("btn-salir")
    panel.espera.until(EC.url_contains("/panel/login/"))
    assert navegador.execute_script("return sessionStorage.getItem('admin_token');") in (None, "")
