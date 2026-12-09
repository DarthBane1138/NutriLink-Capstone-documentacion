from selenium.webdriver.support import expected_conditions as EC
from selenium.webdriver.common.by import By

from paginas.base import Pagina


class MinutaPage(Pagina):
    def abrir(self, paciente_id):
        self.ir(f"/patients/{paciente_id}/minuta/")
        self.por_id("minuta-date-selector")
        self.esperar_estable(
            "const panel=document.getElementById('panelAlimentosRenal');"
            "return String(Boolean(panel && panel.hidden));"
        )

    def titulo_renal_visible(self):
        tarjetas = self.driver.find_elements(By.ID, "panelAlimentosRenal")
        if not tarjetas or not tarjetas[0].is_displayed():
            return False
        return "Alimentos a considerar en Enfermedad Renal" in tarjetas[0].text


class ChatPage(Pagina):
    def abrir(self):
        self.ir("/patients/chat/")
        self.espera.until(lambda driver: driver.find_elements(By.CSS_SELECTOR, "#chat-lista li"))

    def mensajes(self):
        return len(self.driver.find_elements(By.CSS_SELECTOR, "#chat-mensajes .mensaje"))

    def enviar_vacio(self):
        items = self.driver.find_elements(By.CSS_SELECTOR, "#chat-lista .chat-item")
        if items:
            self.desplazar(items[0])
            items[0].click()
            self.espera.until(EC.visibility_of_element_located((By.ID, "chat-conversacion")))
            self._esperar_mensajes_estables()
            self.escribir("chat-input", "   ")
            self.driver.find_element(By.CSS_SELECTOR, "#chat-form .chat-composer__enviar").click()
            return
        self.driver.execute_script(
            "document.getElementById('chat-input').value = '   ';"
            "document.getElementById('chat-form').requestSubmit();"
        )

    def _esperar_mensajes_estables(self):
        estado = {"anterior": None, "repeticiones": 0}

        def estable(driver):
            actual = len(driver.find_elements(By.CSS_SELECTOR, "#chat-mensajes .mensaje"))
            if actual == estado["anterior"]:
                estado["repeticiones"] += 1
            else:
                estado["anterior"] = actual
                estado["repeticiones"] = 0
            return estado["repeticiones"] >= 2

        self.espera.until(estable)


class SuscripcionPage(Pagina):
    def abrir(self):
        self.ir("/subscription/subscription/")
        self.espera.until(EC.visibility_of_element_located((By.CSS_SELECTOR, ".plan-badge")))

    def planes(self):
        return [badge.text.strip() for badge in self.driver.find_elements(By.CSS_SELECTOR, ".plan-badge")]

    def botones_compra(self):
        return self.driver.find_elements(By.CSS_SELECTOR, ".btn-buy")


class PanelPage(Pagina):
    def abrir_login(self):
        self.ir("/panel/login/")
        self.por_id("correo")

    def ingresar(self, correo, contrasena):
        self.abrir_login()
        self.escribir("correo", correo)
        self.escribir("contrasena", contrasena)
        self.pulsar("btn-ingresar")

    def alerta(self):
        aviso = self.espera.until(EC.visibility_of_element_located((By.ID, "alerta")))
        return aviso.text.strip()
