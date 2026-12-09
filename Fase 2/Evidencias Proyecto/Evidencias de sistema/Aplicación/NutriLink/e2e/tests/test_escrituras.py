"""Casos que escriben en la API.

Corren con el mismo `pytest` que el resto, contra los pacientes ficticios de `e2e/.env`.
Si la edad del día no coincide, la prueba falla antes de pulsar un guardado.
"""

import pytest
from selenium.webdriver.common.by import By

from conftest import base_url
from paginas.historial import HistorialPage
from paginas.metricas import MetricasPage
from soporte import exigir_exito, exigir_persona, identificador


def _ficha(driver):
    return HistorialPage(driver, base_url()), MetricasPage(driver, base_url())


def _preparar_energia(driver, paciente, peso, talla, actividad, factor, formula, semanas=None, deportiva=False):
    historial, metricas = _ficha(driver)
    historial.abrir(paciente)
    if semanas is None:
        bloque = historial.por_id("bloqueEmbarazo")
        if bloque.is_displayed():
            historial.marcar("condicionEmbarazo", False)
    else:
        historial.embarazo(semanas)
    historial.elegir_radio_por_texto("factor_patologico", factor)
    exigir_exito(historial.guardar_historial())

    metricas.abrir(paciente)
    metricas.actividad(actividad)
    if not metricas.es_menor():
        metricas.deportiva(deportiva)
    exigir_exito(metricas.guardar_antropometria(peso, talla))
    if not metricas.es_menor():
        metricas.esperar_estable(
            "const caja=document.getElementById('activarNutricionDeportiva');"
            "return String(Boolean(caja && caja.checked));"
        )
        metricas.deportiva(deportiva)
    metricas.porcentajes(20, 50, 30)
    metricas.formula(formula)
    exigir_exito(metricas.calcular_requerimiento())
    return metricas


def test_HC_04_se_guarda_el_diagnostico(sesion, paciente_id):
    ficha = HistorialPage(sesion, base_url())
    ficha.abrir(paciente_id)
    ficha.diabetes(True)
    ficha.elegir_valor("diagDiabetes", "Diabetes Mellitus tipo 2")
    exigir_exito(ficha.guardar_diagnostico())
    ficha.abrir(paciente_id)
    ficha.diabetes(True)
    assert ficha.por_id("diagDiabetes").get_attribute("value") == "Diabetes Mellitus tipo 2"


def test_HC_06_se_guardan_las_complicaciones(sesion, paciente_id):
    ficha = HistorialPage(sesion, base_url())
    ficha.abrir(paciente_id)
    ficha.diabetes(True)
    ficha.marcar("retinopatiaDiabetica", True)
    exigir_exito(ficha.guardar_complicaciones())
    ficha.abrir(paciente_id)
    ficha.diabetes(True)
    assert ficha.por_id("retinopatiaDiabetica").is_selected()


def test_HC_07_y_HC_08_la_lectura_queda_en_la_tabla_y_los_campos_se_vacian(sesion, paciente_id):
    ficha = HistorialPage(sesion, base_url())
    ficha.abrir(paciente_id)
    ficha.diabetes(True)
    ficha.escribir("glicemiaAyuno", "111")
    exigir_exito(ficha.guardar_glicemia())
    assert ficha.por_id("glicemiaAyuno").get_attribute("value") == ""
    assert ficha.por_id("glicemia2h").get_attribute("value") == ""
    assert ficha.por_id("glicemiaCasual").get_attribute("value") == ""
    ficha.espera.until(lambda driver: "111" in driver.find_element(By.ID, "tablaGlicemias").text)


def test_HC_15_fragilidad_se_guarda_con_el_diagnostico(sesion, paciente_id):
    ficha = HistorialPage(sesion, base_url())
    ficha.abrir(paciente_id)
    ficha.diabetes(True)
    ficha.marcar("fragilidad", True)
    ficha.elegir_valor("diagDiabetes", "Diabetes Mellitus tipo 2")
    exigir_exito(ficha.guardar_diagnostico())
    ficha.abrir(paciente_id)
    ficha.diabetes(True)
    assert ficha.por_id("fragilidad").is_selected()
    assert ficha.por_id("diagDiabetes").get_attribute("value") == "Diabetes Mellitus tipo 2"


def test_AR_01_y_AR_02_el_carpo_se_guarda_y_un_vacio_no_lo_borra(sesion, paciente_id):
    metricas = MetricasPage(sesion, base_url())
    metricas.abrir(paciente_id)
    if metricas.es_menor():
        pytest.skip("AR-01 es de un adulto.")
    exigir_exito(metricas.guardar_antropometria(70, 170, "16.5"))
    assert metricas.carpo_de_hoy() in ("16,5", "16.5")
    exigir_exito(metricas.guardar_antropometria(70, 170, ""))
    assert metricas.carpo_de_hoy() in ("16,5", "16.5")


def test_AR_04_los_gramos_por_kilo_deben_cuadrar_con_la_energia(sesion, paciente_id):
    metricas = MetricasPage(sesion, base_url())
    metricas.abrir(paciente_id)
    exigir_persona(metricas, anios=30, sexo="masc")
    metricas = _preparar_energia(
        sesion, paciente_id, 70, 170, "Sedentaria", "Normal", "mifflin"
    )
    assert metricas.energia() == 2103
    metricas.gramos_por_kilo("1.2", "4", "1")
    exigir_exito(metricas.calcular_requerimiento())
    assert metricas.energia() == 2086
    metricas.gramos_por_kilo("1", "1", "1")
    texto = metricas.calcular_requerimiento()
    assert "kcal" in texto.casefold()
    assert "guardado" not in texto.casefold()


def test_AR_05_mifflin(sesion, paciente_id):
    metricas = MetricasPage(sesion, base_url())
    metricas.abrir(paciente_id)
    exigir_persona(metricas, anios=30, sexo="masc")
    metricas = _preparar_energia(
        sesion, paciente_id, 70, 170, "Sedentaria", "Normal", "mifflin"
    )
    assert metricas.energia() == 2103


def test_AR_06_harris(sesion, paciente_id):
    metricas = MetricasPage(sesion, base_url())
    metricas.abrir(paciente_id)
    exigir_persona(metricas, anios=30, sexo="masc")
    metricas = _preparar_energia(
        sesion, paciente_id, 70, 170, "Sedentaria", "Normal", "harris"
    )
    assert metricas.energia() == 2179


def test_AR_07_carrasco(sesion):
    paciente = identificador("NL_PACIENTE_SIN_ANTROPOMETRIA_ID")
    metricas = MetricasPage(sesion, base_url())
    metricas.abrir(paciente)
    exigir_persona(metricas, anios=30, sexo="masc")
    sin_antropometria = not metricas.hay_antropometria()
    historial, metricas = _ficha(sesion)
    historial.abrir(paciente)
    historial.elegir_radio_por_texto("factor_patologico", "Normal")
    if historial.por_id("bloqueEmbarazo").is_displayed():
        historial.marcar("condicionEmbarazo", False)
    exigir_exito(historial.guardar_historial())
    metricas.abrir(paciente)
    metricas.actividad("Sedentaria")
    metricas.deportiva(False)
    metricas.porcentajes(20, 50, 30)
    metricas.formula("carrasco")
    if sin_antropometria:
        rechazo = metricas.calcular_requerimiento()
        bajo = rechazo.casefold()
        assert "guardado" not in bajo
        assert "incompleta" in bajo or "peso y talla" in bajo or "antropom" in bajo
        metricas.cerrar_aviso()
    exigir_exito(metricas.guardar_antropometria(70, 175))
    metricas.porcentajes(20, 50, 30)
    metricas.formula("carrasco")
    metricas.esperar_coeficiente()
    exigir_exito(metricas.calcular_requerimiento())
    assert metricas.energia() == 2148


def test_AR_08_ges_no_reaplica_el_factor(sesion, paciente_id):
    metricas = MetricasPage(sesion, base_url())
    metricas.abrir(paciente_id)
    if metricas.es_menor():
        pytest.skip("AR-08 es de un adulto.")
    historial, metricas = _ficha(sesion)
    historial.abrir(paciente_id)
    if historial.por_id("bloqueEmbarazo").is_displayed():
        historial.marcar("condicionEmbarazo", False)
    historial.elegir_radio_por_texto("factor_patologico", "Peritonitis")
    exigir_exito(historial.guardar_historial())
    metricas.abrir(paciente_id)
    metricas.deportiva(False)
    exigir_exito(metricas.guardar_antropometria(70, 170))
    metricas.actividad("Reposo absoluto")
    metricas.formula("ges")
    metricas.espera.until(lambda driver: "coeficiente" in driver.find_element(By.ID, "formulaEditable").text.casefold())
    metricas.actividad("Sedentaria")
    metricas.porcentajes(20, 50, 30)
    exigir_exito(metricas.calcular_requerimiento())
    assert metricas.energia() == 2100


def test_AR_09_fao(sesion, paciente_id):
    metricas = MetricasPage(sesion, base_url())
    metricas.abrir(paciente_id)
    exigir_persona(metricas, anios=30, sexo="masc")
    metricas = _preparar_energia(
        sesion, paciente_id, 70, 170, "Sedentaria", "Normal", "fao"
    )
    assert metricas.energia() == 2275


def test_AR_11_el_embarazo_suma_0_340_o_452(sesion):
    paciente = identificador("NL_PACIENTE_EMBARAZADA_ID")
    metricas = MetricasPage(sesion, base_url())
    metricas.abrir(paciente)
    exigir_persona(metricas, anios=30, sexo="fem")
    esperados = {10: 1676, 20: 2016, 30: 2128}
    for semanas, energia in esperados.items():
        metricas = _preparar_energia(
            sesion, paciente, 60, 160, "Sedentaria", "Normal", "mifflin", semanas=semanas
        )
        assert metricas.energia() == energia
    metricas = _preparar_energia(
        sesion, paciente, 60, 160, "Sedentaria", "Peritonitis", "mifflin", semanas=20
    )
    assert metricas.energia() == 2145


def test_EN_01_ficha_renal(sesion):
    paciente = identificador("NL_PACIENTE_RENAL_ID")
    metricas = MetricasPage(sesion, base_url())
    metricas.abrir(paciente)
    exigir_persona(metricas, sexo="fem")
    historial = HistorialPage(sesion, base_url())
    historial.abrir(paciente)
    historial.renal(True)
    campo = historial.por_id("fechaConsultaRenal")
    from paginas.base import hoy_santiago
    sesion.execute_script(
        "arguments[0].value = arguments[1]; arguments[0].dispatchEvent(new Event('change', {bubbles:true}));",
        campo,
        hoy_santiago().isoformat(),
    )
    historial.elegir_valor("estadioKdigo", "5")
    historial.elegir_valor("modalidadTratamiento", "hemodialisis")
    historial.escribir("sesionesHdSemana", "3")
    historial.escribir("pesoSecoKg", "65")
    exigir_exito(historial.guardar_perfil_renal())
    metricas.abrir(paciente)
    exigir_exito(metricas.guardar_antropometria(70, 160))
    metricas.abrir(paciente)
    assert metricas.visible("formPrescripcionRenal")
    exigir_exito(metricas.calcular_prescripcion_renal())
    assert metricas.energia_renal() == 1950


def test_EN_02_ficha_deportiva(sesion):
    paciente = identificador("NL_PACIENTE_DEPORTIVO_ID")
    metricas = MetricasPage(sesion, base_url())
    metricas.abrir(paciente)
    exigir_persona(metricas, anios=30, sexo="masc")
    metricas.deportiva(True)
    if metricas.sesiones_recientes():
        pytest.fail(
            "Ya hay una sesión completada en los últimos siete días. "
            "EN-02 espera una sola sesión de 60 minutos y no se registró otra."
        )
    _preparar_energia(
        sesion, paciente, 80, 180, "Sedentaria", "Normal", "mifflin", deportiva=True
    )
    metricas.abrir(paciente)
    metricas.deportiva(True)
    exigir_exito(metricas.registrar_sesion("Ciclismo moderado", 60))
    metricas.porcentajes(20, 50, 30)
    metricas.formula("mifflin")
    exigir_exito(metricas.calcular_requerimiento())
    assert metricas.energia() == 2383


def test_EN_03_ficha_de_embarazada(sesion):
    paciente = identificador("NL_PACIENTE_EMBARAZADA_ID")
    metricas = MetricasPage(sesion, base_url())
    metricas.abrir(paciente)
    exigir_persona(metricas, anios=30, sexo="fem")
    metricas = _preparar_energia(
        sesion, paciente, 65, 165, "Sedentaria", "Normal", "mifflin", semanas=20
    )
    assert metricas.energia() == 2121


def test_EN_04_ficha_de_diabetes(sesion):
    paciente = identificador("NL_PACIENTE_DIABETICO_ID")
    metricas = MetricasPage(sesion, base_url())
    metricas.abrir(paciente)
    exigir_persona(metricas, anios=40, sexo="masc")
    ficha = HistorialPage(sesion, base_url())
    ficha.abrir(paciente)
    ficha.diabetes(True)
    ficha.elegir_valor("diagDiabetes", "Diabetes Mellitus tipo 2")
    exigir_exito(ficha.guardar_diagnostico())
    metricas = _preparar_energia(
        sesion, paciente, 90, 175, "Poco activa", "Normal", "mifflin"
    )
    assert metricas.energia() == 2518


def test_EN_05_ficha_de_recien_nacido(sesion):
    paciente = identificador("NL_PACIENTE_RECIEN_NACIDO_ID")
    metricas = MetricasPage(sesion, base_url())
    metricas.abrir(paciente)
    exigir_persona(metricas, sexo="masc", dias=15)
    # La ficha exige peso y talla para guardar. Butte solo usa el peso.
    exigir_exito(metricas.guardar_antropometria(4, 52))
    metricas.esperar_formulario_pediatrico()
    metricas.elegir_valor("tipoPeso", "real")
    metricas.elegir_valor("metodoEnergia", "butte")
    metricas.elegir_valor("tipoAlimentacion", "lme")
    metricas.escribir("gananciaGDia", "30")
    exigir_exito(metricas.calcular_pediatrico())
    assert metricas.energia_pediatrica() == 399


def test_EN_06_ficha_de_preescolar(sesion):
    paciente = identificador("NL_PACIENTE_PREESCOLAR_ID")
    metricas = MetricasPage(sesion, base_url())
    metricas.abrir(paciente)
    exigir_persona(metricas, anios=4, sexo="fem", cumpleanos=True)
    # kcal/kg usa el peso. La talla solo cumple la validación del formulario.
    exigir_exito(metricas.guardar_antropometria(16, 100))
    metricas.esperar_formulario_pediatrico()
    metricas.actividad("Intensa")
    metricas.elegir_valor("tipoPeso", "real")
    metricas.elegir_valor("metodoEnergia", "kcal_kg")
    exigir_exito(metricas.calcular_pediatrico())
    assert metricas.energia_pediatrica() == 1232
