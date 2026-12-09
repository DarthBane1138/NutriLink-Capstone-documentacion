from selenium.webdriver.common.by import By
from selenium.webdriver.support import expected_conditions as EC

from paginas.base import Pagina


class LoginPage(Pagina):
    def abrir(self):
        self.ir("/accounts/login/")
        self.por_id("emailLogin")

    def ingresar(self, correo, contrasena):
        self.abrir()
        recordar = self.por_id("remember_me")
        if recordar.is_selected():
            recordar.click()
        self.escribir("emailLogin", correo)
        self.escribir("contraseñaLogin", contrasena)
        self.driver.find_element(By.CSS_SELECTOR, "#login-form .login-btn").click()
        self.espera.until(EC.url_contains("/accounts/dashboard"))
