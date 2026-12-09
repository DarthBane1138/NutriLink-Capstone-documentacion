from selenium.webdriver.common.by import By
from selenium.webdriver.support import expected_conditions as EC

from paginas.base import Pagina


class HistorialPage(Pagina):
    def abrir(self, paciente_id):
        self.ir(f"/patients/{paciente_id}/historial-clinico/")
        self.esperar_paciente(paciente_id)
        self.espera.until(
            lambda driver: driver.execute_script("return window.__nlHistorialListo === true;")
        )
        self.esperar_estable(
            "const d=document.getElementById('marcaDiabetes');"
            "const r=document.getElementById('marcaEnfermedadRenal');"
            "return [Boolean(d && d.checked), Boolean(r && r.checked)].join();"
        )
        self.abrir_anamnesis()

    def abrir_anamnesis(self):
        seccion = self.por_id("seccionAnamnesisMedica")
        if not seccion.is_displayed():
            boton = self.espera.until(
                EC.presence_of_element_located((By.CSS_SELECTOR, '[data-bs-target="#seccionAnamnesisMedica"]'))
            )

            def listo(driver):
                self.desplazar(boton)
                return self.en_vista(boton)

            self.espera.until(listo)
            boton.click()
        self.espera.until(EC.visibility_of_element_located((By.ID, "marcaDiabetes")))

    def diabetes(self, activo):
        self.marcar("marcaDiabetes", activo)
        if activo:
            self.espera.until(EC.visibility_of_element_located((By.ID, "panelesDiabetes")))

    def insulina(self, activo):
        self.diabetes(True)
        self.marcar("insulinoDependiente", activo)
        if activo:
            self.espera.until(EC.visibility_of_element_located((By.ID, "panelesInsulina")))

    def renal(self, activo):
        self.marcar("marcaEnfermedadRenal", activo)
        if activo:
            self.espera.until(EC.visibility_of_element_located((By.ID, "panelesRenal")))

    def guardar_diagnostico(self):
        self.pulsar("btnGuardarDiagnostico")
        self.aceptar_pregunta()
        return self.aviso()

    def guardar_complicaciones(self):
        self.pulsar("btnGuardarComplicaciones")
        self.aceptar_pregunta()
        return self.aviso()

    def guardar_glicemia(self):
        self.pulsar("btnGuardarGlicemia")
        self.aceptar_pregunta()
        return self.aviso()

    def guardar_historial(self):
        self.pulsar("btnActualizarPerfilCompleto")
        self.aceptar_pregunta()
        return self.aviso()

    def guardar_perfil_renal(self):
        self.pulsar("btnGuardarPerfil")
        return self.aviso()

    def embarazo(self, semanas):
        bloque = self.por_id("bloqueEmbarazo")
        if not bloque.is_displayed():
            raise AssertionError("Esta ficha no muestra el recuadro de embarazo. No se guardó el historial.")
        self.marcar("condicionEmbarazo", True)
        self.escribir("inputSemanas", semanas)
