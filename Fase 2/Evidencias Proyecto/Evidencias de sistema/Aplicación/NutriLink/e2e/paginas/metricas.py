from selenium.common.exceptions import TimeoutException
from selenium.webdriver.common.by import By
from selenium.webdriver.support import expected_conditions as EC
from selenium.webdriver.support.ui import WebDriverWait

from paginas.base import Pagina, entero_kcal, hoy_santiago


class MetricasPage(Pagina):
    def abrir(self, paciente_id):
        self.ir(f"/patients/{paciente_id}/metricas/")
        self.esperar_paciente(paciente_id)
        self.por_id("id_peso")
        self._esperar_tabla_antropometria()
        self.esperar_estable(
            "const renal=document.getElementById('panelesRenal');"
            "const deportiva=document.getElementById('activarNutricionDeportiva');"
            "return [Boolean(renal && renal.hidden), Boolean(deportiva && deportiva.checked)].join();"
        )

    def _esperar_tabla_antropometria(self):
        def lista(driver):
            texto = driver.find_element(By.ID, "tablaAntropometria").text
            if "Cargando" in texto:
                return False
            return "No hay" in texto or "No se pudieron" in texto or "-" in texto

        self.espera.until(lista)

    def es_menor(self):
        return not self.driver.find_elements(By.ID, "formulaKcal")

    def deportiva(self, activo):
        if not self.driver.find_elements(By.ID, "activarNutricionDeportiva"):
            raise AssertionError("Este paciente no tiene la casilla de nutrición deportiva.")
        self.marcar("activarNutricionDeportiva", activo)

    def renal(self, activo):
        self.driver.execute_script(
            "const id = document.getElementById('form-antropometrico').dataset.pacienteId;"
            "const clave = 'nl-marcas-especialidad-' + id;"
            "const marcas = JSON.parse(localStorage.getItem(clave) || '{}');"
            "marcas.renal = arguments[0];"
            "localStorage.setItem(clave, JSON.stringify(marcas));",
            activo,
        )
        self.driver.refresh()
        self.por_id("id_peso")

    def actividad(self, texto):
        elegido = self.elegir_texto("actividadFisicaSelect", texto)
        self.espera.until(
            lambda driver: (
                driver.find_element(By.ID, "actividadFisicaSelect").get_attribute("data-descripcion-guardada")
                or ""
            ) == elegido
        )
        return elegido

    def formula(self, valor):
        self.elegir_valor("formulaKcal", valor)

    def esperar_coeficiente(self):
        def listo(driver):
            valores = driver.execute_script(
                """
                return Array.from(document.querySelectorAll('#formulaEditable .coef-formula'))
                    .map((campo) => campo.value);
                """
            )
            if not valores:
                return False
            for valor in valores:
                texto = "" if valor is None else str(valor).strip().replace(",", ".")
                if texto == "":
                    return False
                try:
                    float(texto)
                except ValueError:
                    return False
            return True

        self.espera.until(listo)

    def porcentajes(self, proteinas, carbohidratos, lipidos):
        for modo in ("modoCarbohidratos", "modoProteinas", "modoLipidos"):
            if self.driver.find_elements(By.ID, modo):
                self.elegir_valor(modo, "porcentaje")
        self.escribir("id_porc_proteinas", proteinas)
        self.escribir("id_porc_carbohidratos", carbohidratos)
        self.escribir("id_porc_lipidos", lipidos)

    def gramos_por_kilo(self, proteinas, carbohidratos, lipidos):
        self.elegir_valor("modoProteinas", "g_kg")
        self.elegir_valor("modoCarbohidratos", "g_kg")
        self.elegir_valor("modoLipidos", "g_kg")
        self._fijar("id_porc_proteinas", proteinas)
        self._fijar("id_porc_carbohidratos", carbohidratos)
        self._fijar("id_porc_lipidos", lipidos)

    def _fijar(self, identificador, valor):
        campo = self.por_id(identificador)
        self.desplazar(campo)
        self.driver.execute_script(
            """
            const campo = arguments[0];
            campo.value = arguments[1];
            campo.dispatchEvent(new Event('input', {bubbles: true}));
            campo.dispatchEvent(new Event('change', {bubbles: true}));
            """,
            campo,
            str(valor),
        )

    def calcular_requerimiento(self):
        self.driver.execute_script(
            """
            if (!window.__nlReqEscucha) {
                window.__nlReq = 0;
                document.addEventListener('requerimiento-listo', () => { window.__nlReq += 1; });
                window.__nlReqEscucha = true;
            }
            """
        )
        antes = self.driver.execute_script("return window.__nlReq || 0")
        self._esperar_sin_aviso()
        self.pulsar("btnGuardarMacros")
        self.aceptar_pregunta()
        texto = self.aviso()
        if "guardado" in texto.casefold():
            self._esperar_sin_aviso()
            WebDriverWait(self.driver, 12).until(
                lambda driver: driver.execute_script("return window.__nlReq || 0") > antes
            )
        return texto

    def guardar_antropometria(self, peso, talla, carpo=""):
        self.escribir("id_peso", peso)
        self.escribir("id_talla", talla)
        if carpo == "":
            self.vaciar("perimetroCarpoCm")
        else:
            self.escribir("perimetroCarpoCm", carpo)
        self.pulsar("btnGuardarAntropometria")
        self.aceptar_pregunta()
        texto = self.aviso()
        if "guardado" in texto.casefold():
            try:
                popup = self.driver.find_element(By.CSS_SELECTOR, ".swal2-popup")
                WebDriverWait(self.driver, 8).until(EC.staleness_of(popup))
            except TimeoutException:
                pass
            self.por_id("id_peso")
            self._esperar_tabla_antropometria()
        return texto

    def carpo_de_hoy(self):
        self._esperar_tabla_antropometria()
        celdas = self.fila_de_hoy()
        if not celdas or len(celdas) < 6:
            return None
        return celdas[5].text.strip()

    def hay_antropometria_hoy(self):
        return self.fila_de_hoy() is not None

    def hay_antropometria(self):
        self._esperar_tabla_antropometria()
        for fila in self.driver.find_elements(By.CSS_SELECTOR, "#tablaAntropometria tr"):
            celdas = fila.find_elements(By.TAG_NAME, "td")
            if not celdas:
                continue
            texto = celdas[0].text.strip()
            if len(texto) >= 10 and texto[4] == "-":
                return True
        return False

    def energia(self):
        self.espera.until(
            lambda driver: "Energía" in driver.find_element(By.ID, "tablaRequerimientos").text
        )
        filas = self.driver.find_elements(By.CSS_SELECTOR, "#tablaRequerimientos tr")
        for fila in filas:
            celdas = fila.find_elements(By.TAG_NAME, "td")
            if len(celdas) >= 2 and celdas[0].text.strip() == "Energía":
                return entero_kcal(celdas[1].text)
        raise AssertionError("La tabla de requerimientos no muestra la energía.")

    def energia_pediatrica(self):
        self.espera.until(lambda driver: "kcal" in driver.find_element(By.ID, "metReq").text.casefold())
        return entero_kcal(self.por_id("metReq").text)

    def energia_renal(self):
        self.espera.until(lambda driver: "kcal" in driver.find_element(By.ID, "metKcal").text.casefold())
        return entero_kcal(self.por_id("metKcal").text)

    def registrar_sesion(self, actividad, minutos):
        self.deportiva(True)
        self.driver.execute_script(
            """
            if (!window.__nlReqEscucha) {
                window.__nlReq = 0;
                document.addEventListener('requerimiento-listo', () => { window.__nlReq += 1; });
                window.__nlReqEscucha = true;
            }
            """
        )
        antes = self.driver.execute_script("return window.__nlReq || 0")
        self.espera.until(
            lambda driver: "Cargando" not in driver.find_element(By.ID, "idActividadMet").text
        )
        self.elegir_texto("idActividadMet", actividad)
        self.escribir("duracionMin", minutos)
        self.marcar("completada", True)
        self.pulsar("btnGuardarSesion")
        self.aceptar_pregunta()
        texto = self.aviso()
        bajo = texto.casefold()
        if "error" not in bajo and "incompleto" not in bajo and "bloqueada" not in bajo:
            self._esperar_sin_aviso(20)
            if self.driver.find_elements(By.ID, "btnGuardarMacros"):
                try:
                    WebDriverWait(self.driver, 15).until(
                        lambda driver: driver.execute_script("return window.__nlReq || 0") > antes
                    )
                except TimeoutException:
                    pass
        return texto

    def sesiones_recientes(self, dias=7):
        self.espera.until(
            lambda driver: "Cargando" not in driver.find_element(By.ID, "tablaSesiones").text
        )
        hoy = hoy_santiago()
        fechas = []
        for fila in self.driver.find_elements(By.CSS_SELECTOR, "#tablaSesiones tr"):
            celdas = fila.find_elements(By.TAG_NAME, "td")
            if not celdas:
                continue
            texto = celdas[0].text.strip()
            if len(texto) >= 10 and texto[4] == "-":
                from datetime import date
                try:
                    dia = date.fromisoformat(texto[:10])
                except ValueError:
                    continue
                if 0 <= (hoy - dia).days <= dias:
                    fechas.append(dia)
        return fechas

    def esperar_formulario_pediatrico(self):
        self.espera.until(
            lambda driver: driver.execute_script(
                "return document.body && document.body.dataset.pediatriaLista === '1';"
            )
        )

    def calcular_pediatrico(self):
        self.esperar_formulario_pediatrico()
        campo = self.por_id("fechaConsulta")
        self.driver.execute_script(
            "arguments[0].value = arguments[1];"
            "arguments[0].dispatchEvent(new Event('change', {bubbles:true}));",
            campo,
            hoy_santiago().isoformat(),
        )
        self.pulsar("btnGuardarCalculos")
        return self.aviso(45)

    def calcular_prescripcion_renal(self):
        if not self.por_id("fechaConsultaRenal").get_attribute("value"):
            self.elegir_valor_fecha()
        self.vaciar("kcalKg")
        self.pulsar("btnCalcularPrescripcionRenal")
        return self.aviso()

    def elegir_valor_fecha(self):
        campo = self.por_id("fechaConsultaRenal")
        self.driver.execute_script(
            "arguments[0].value = arguments[1];"
            "arguments[0].dispatchEvent(new Event('change', {bubbles:true}));",
            campo,
            hoy_santiago().isoformat(),
        )
