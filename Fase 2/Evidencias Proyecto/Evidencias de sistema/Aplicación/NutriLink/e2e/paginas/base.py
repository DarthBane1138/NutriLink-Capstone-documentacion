import re
from datetime import datetime
from zoneinfo import ZoneInfo

from selenium.webdriver.common.by import By
from selenium.webdriver.support import expected_conditions as EC
from selenium.webdriver.support.ui import Select, WebDriverWait


ZONA = ZoneInfo("America/Santiago")


def hoy_santiago():
    return datetime.now(ZONA).date()


def edad_cumplida(nacimiento, dia):
    return dia.year - nacimiento.year - ((dia.month, dia.day) < (nacimiento.month, nacimiento.day))


def entero_kcal(texto):
    base = str(texto).lower().split("kcal")[0]
    base = base.replace("\xa0", "").replace(" ", "")
    base = base.split(",")[0].replace(".", "")
    coincidencia = re.search(r"\d+", base)
    if not coincidencia:
        raise AssertionError(f"No hay un número de kcal en: {texto!r}")
    return int(coincidencia.group())


class Pagina:
    def __init__(self, driver, base_url):
        self.driver = driver
        self.base_url = base_url.rstrip("/")
        self.espera = WebDriverWait(driver, 20)

    def ir(self, ruta):
        try:
            self.driver.execute_script("if (window.Swal && Swal.close) Swal.close();")
        except Exception:
            pass
        self.driver.get(f"{self.base_url}{ruta}")

    def esperar_paciente(self, paciente_id):
        esperado = str(paciente_id)
        self.espera.until(
            lambda driver: driver.execute_script(
                """
                const ids = [
                    document.getElementById('form-antropometrico')?.dataset.pacienteId,
                    document.getElementById('id_paciente_hidden')?.value,
                    document.getElementById('id_paciente')?.value,
                    document.querySelector('[data-id-paciente]')?.dataset.idPaciente
                ].filter(Boolean).map(String);
                return ids.includes(arguments[0]);
                """,
                esperado,
            )
        )

    def por_id(self, identificador):
        return self.espera.until(EC.presence_of_element_located((By.ID, identificador)))

    def visible(self, identificador):
        elemento = self.por_id(identificador)
        return elemento.is_displayed()

    def desplazar(self, elemento):
        self.driver.execute_script(
            """
            const elemento = arguments[0];
            let nodo = elemento.parentElement;
            while (nodo && nodo !== document.body) {
                const estilo = window.getComputedStyle(nodo);
                const scrollea = estilo.overflowY === 'auto' || estilo.overflowY === 'scroll';
                if (scrollea && nodo.scrollHeight > nodo.clientHeight + 1) {
                    const rect = elemento.getBoundingClientRect();
                    const padre = nodo.getBoundingClientRect();
                    nodo.scrollTop += rect.top - padre.top - (nodo.clientHeight - rect.height) / 2;
                }
                nodo = nodo.parentElement;
            }
            const rect = elemento.getBoundingClientRect();
            const arriba = window.scrollY + rect.top - (window.innerHeight - rect.height) / 2;
            window.scrollTo(0, Math.max(0, arriba));
            """,
            elemento,
        )

    def en_vista(self, elemento):
        return self.driver.execute_script(
            """
            const elemento = arguments[0];
            const rect = elemento.getBoundingClientRect();
            if (rect.width === 0 || rect.height === 0) return false;
            const centroX = rect.left + rect.width / 2;
            const centroY = rect.top + rect.height / 2;
            if (centroX < 1 || centroY < 1 || centroX >= window.innerWidth || centroY >= window.innerHeight) {
                return false;
            }
            const encima = document.elementFromPoint(centroX, centroY);
            return encima === elemento || elemento.contains(encima);
            """,
            elemento,
        )

    def marcar(self, identificador, activo):
        casilla = self.por_id(identificador)
        self.desplazar(casilla)
        if casilla.is_selected() != activo:
            self.driver.execute_script("arguments[0].click();", casilla)

    def escribir(self, identificador, valor):
        campo = self.por_id(identificador)
        self.desplazar(campo)
        campo.clear()
        if valor is not None and valor != "":
            campo.send_keys(str(valor))
        self.driver.execute_script(
            "arguments[0].dispatchEvent(new Event('input', {bubbles:true}));"
            "arguments[0].dispatchEvent(new Event('change', {bubbles:true}));",
            campo,
        )

    def vaciar(self, identificador):
        campo = self.por_id(identificador)
        self.driver.execute_script(
            "arguments[0].value = '';"
            "arguments[0].dispatchEvent(new Event('input', {bubbles:true}));"
            "arguments[0].dispatchEvent(new Event('change', {bubbles:true}));",
            campo,
        )

    def elegir_valor(self, identificador, valor):
        campo = self.por_id(identificador)
        self.desplazar(campo)
        Select(campo).select_by_value(valor)
        self.driver.execute_script(
            "arguments[0].dispatchEvent(new Event('change', {bubbles:true}));",
            campo,
        )

    def elegir_texto(self, identificador, texto):
        campo = self.por_id(identificador)
        self.desplazar(campo)
        selector = Select(campo)
        buscado = texto.casefold()
        for opcion in selector.options:
            if buscado in opcion.text.casefold():
                selector.select_by_visible_text(opcion.text)
                self.driver.execute_script(
                    "arguments[0].dispatchEvent(new Event('change', {bubbles:true}));",
                    campo,
                )
                return opcion.text
        raise AssertionError(f"No está la opción {texto!r} en #{identificador}.")

    def elegir_radio_por_texto(self, nombre, texto):
        buscado = texto.casefold()
        radios = self.driver.find_elements(By.CSS_SELECTOR, f'input[name="{nombre}"]')
        for radio in radios:
            etiqueta = radio.find_element(By.XPATH, "following-sibling::label[1]").text
            if etiqueta.casefold().startswith(buscado):
                self.desplazar(radio)
                if not radio.is_selected():
                    self.driver.execute_script("arguments[0].click();", radio)
                return etiqueta
        raise AssertionError(f"No está el factor {texto!r}.")

    def pulsar(self, identificador):
        boton = self.por_id(identificador)

        def listo(driver):
            if driver.execute_script("return !!(window.Swal && Swal.isVisible())"):
                return False
            self.desplazar(boton)
            return self.en_vista(boton)

        self.espera.until(listo)
        boton.click()

    def _esperar_sin_aviso(self, segundos=8):
        def cerrado(driver):
            return driver.execute_script(
                """
                if (window.Swal && Swal.isVisible()) return false;
                return document.querySelector('.swal2-container') === null;
                """
            )

        WebDriverWait(self.driver, segundos).until(cerrado)

    def aceptar_pregunta(self):
        popup = self.espera.until(EC.visibility_of_element_located((By.CSS_SELECTOR, ".swal2-popup")))
        popup.find_element(By.CSS_SELECTOR, ".swal2-confirm").click()

    def cerrar_aviso(self):
        self.driver.execute_script("if (window.Swal && Swal.isVisible()) Swal.close();")
        self._esperar_sin_aviso()

    def aviso(self, segundos=20):
        def resuelto(driver):
            texto = driver.execute_script(
                """
                if (!window.Swal || !Swal.isVisible() || !Swal.getPopup) return '';
                const popup = Swal.getPopup();
                return popup ? (popup.innerText || '') : '';
                """
            ) or ""
            limpio = texto.strip()
            if not limpio:
                return False
            bajo = limpio.casefold()
            if "sí," in bajo or bajo.startswith("¿"):
                return False
            if "guardando" in bajo or "calculando" in bajo or "ingresando" in bajo:
                return False
            return limpio

        return WebDriverWait(self.driver, segundos).until(resuelto)

    def esperar_estable(self, script, veces=3):
        estado = {"firma": None, "repeticiones": 0}

        def estable(driver):
            firma = driver.execute_script(script)
            if firma == estado["firma"]:
                estado["repeticiones"] += 1
            else:
                estado["firma"] = firma
                estado["repeticiones"] = 0
            return estado["repeticiones"] >= veces

        self.espera.until(estable)

    def nacimiento(self):
        formularios = self.driver.find_elements(By.CSS_SELECTOR, "[data-nacimiento]")
        for formulario in formularios:
            valor = (formulario.get_attribute("data-nacimiento") or "").strip()
            if valor:
                return self.parsear_fecha(valor)
        raise AssertionError("La ficha no trae fecha de nacimiento.")

    def sexo(self):
        visible = self.driver.execute_script(
            """
            const genero = document.getElementById('patient-gender');
            if (genero && genero.textContent.trim()) return genero.textContent.trim();
            const ficha = document.getElementById('form-antropometrico');
            const id = ficha ? String(ficha.dataset.pacienteId) : '';
            const marcas = Array.from(document.querySelectorAll('[data-sexo]'));
            const propia = marcas.find((nodo) => !id || nodo.dataset.pacienteId === id) || marcas[0];
            return propia ? (propia.dataset.sexo || '').trim() : '';
            """
        )
        if visible:
            return visible
        raise AssertionError("La ficha no trae el sexo.")

    @staticmethod
    def parsear_fecha(valor):
        texto = valor.strip()[:10]
        for formato in ("%Y-%m-%d", "%d-%m-%Y", "%d/%m/%Y"):
            try:
                return datetime.strptime(texto, formato).date()
            except ValueError:
                continue
        raise AssertionError(f"No pude leer la fecha de nacimiento {valor!r}. No se guardó nada.")

    def fila_de_hoy(self):
        hoy = hoy_santiago().isoformat()
        filas = self.driver.find_elements(By.CSS_SELECTOR, "#tablaAntropometria tr")
        for fila in filas:
            celdas = fila.find_elements(By.TAG_NAME, "td")
            if celdas and celdas[0].text.strip() == hoy:
                return celdas
        return None
