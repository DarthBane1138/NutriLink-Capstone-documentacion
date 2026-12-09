import pytest
from selenium.webdriver.common.by import By
from selenium.webdriver.support import expected_conditions as EC

from conftest import base_url
from paginas.historial import HistorialPage
from paginas.metricas import MetricasPage
from paginas.otras import ChatPage, MinutaPage, SuscripcionPage
from soporte import exigir_exito, identificador


def test_HC_01_diabetes_muestra_sus_tarjetas(sesion, paciente_id):
    ficha = HistorialPage(sesion, base_url())
    ficha.abrir(paciente_id)
    ficha.diabetes(False)
    assert not ficha.visible("panelesDiabetes")
    ficha.diabetes(True)
    assert ficha.visible("formDiagnostico")
    assert ficha.visible("formComplicaciones")
    assert ficha.visible("formGlicemia")


def test_HC_02_al_desmarcar_diabetes_se_ocultan_las_tarjetas(sesion, paciente_id):
    ficha = HistorialPage(sesion, base_url())
    ficha.abrir(paciente_id)
    ficha.diabetes(True)
    ficha.diabetes(False)
    assert not ficha.visible("panelesDiabetes")


def test_HC_03_sin_diabetes_tampoco_se_ve_la_insulina(sesion, paciente_id):
    ficha = HistorialPage(sesion, base_url())
    ficha.abrir(paciente_id)
    ficha.insulina(True)
    assert ficha.visible("panelesInsulina")
    ficha.diabetes(False)
    assert not ficha.visible("panelesInsulina")
    assert not ficha.visible("formCalculos")


def test_HC_05_la_sugerencia_no_cambia_el_selector(sesion, paciente_id):
    ficha = HistorialPage(sesion, base_url())
    ficha.abrir(paciente_id)
    ficha.diabetes(True)
    selector = ficha.por_id("diagDiabetes")
    valor_inicial = selector.get_attribute("value")
    ficha.escribir("glicemiaAyuno", "200")
    ficha.espera.until(EC.visibility_of_element_located((By.ID, "sugerenciaDiagnostico")))
    assert "Diabetes mellitus" in ficha.por_id("sugerenciaDiagnostico").text
    assert ficha.por_id("diagDiabetes").get_attribute("value") == valor_inicial


def test_HC_09_una_glicemia_bajo_70_muestra_el_rescate(sesion, paciente_id):
    ficha = HistorialPage(sesion, base_url())
    ficha.abrir(paciente_id)
    ficha.diabetes(True)
    ficha.escribir("glicemiaCasual", "60")
    ficha.espera.until(EC.visibility_of_element_located((By.ID, "alertaHipoglicemia")))
    texto = ficha.por_id("alertaHipoglicemia").text
    assert "Hipoglicemia" in texto
    assert "CHO" in texto


def test_HC_10_HC_11_HC_12_insulina_bolus_y_esquema(sesion, paciente_id):
    ficha = HistorialPage(sesion, base_url())
    ficha.abrir(paciente_id)
    ficha.diabetes(False)
    assert not ficha.visible("formCalculos")
    ficha.diabetes(True)
    ficha.marcar("insulinoDependiente", False)
    assert not ficha.visible("panelesInsulina")
    ficha.insulina(True)
    assert ficha.visible("formCalculos")
    assert ficha.visible("formBolo")
    assert ficha.visible("formEsquema")


def test_RH_01_la_casilla_muestra_fecha_perfil_y_laboratorio(sesion, paciente_id):
    ficha = HistorialPage(sesion, base_url())
    ficha.abrir(paciente_id)
    ficha.renal(False)
    assert not ficha.visible("fechaConsultaRenalBloque")
    assert not ficha.visible("panelesRenal")
    ficha.renal(True)
    assert ficha.visible("fechaConsultaRenal")
    assert ficha.visible("formPerfil")
    assert ficha.visible("formLaboratorio")
    dentro = sesion.execute_script(
        "return document.getElementById('panelesRenal').contains(document.getElementById('marcaDiabetes'));"
    )
    assert not dentro


def test_RH_02_al_desmarcar_desaparece_en_antropometria_e_indicaciones(sesion, paciente_id):
    ficha = HistorialPage(sesion, base_url())
    ficha.abrir(paciente_id)
    ficha.renal(True)
    ficha.renal(False)
    assert not ficha.visible("fechaConsultaRenalBloque")
    assert not ficha.visible("panelesRenal")

    metricas = MetricasPage(sesion, base_url())
    metricas.abrir(paciente_id)
    assert not metricas.visible("panelesRenal")

    minuta = MinutaPage(sesion, base_url())
    minuta.abrir(paciente_id)
    assert not minuta.titulo_renal_visible()


def test_RH_04_hemodialisis_muestra_sesiones_y_peso_seco(sesion, paciente_id):
    ficha = HistorialPage(sesion, base_url())
    ficha.abrir(paciente_id)
    ficha.renal(True)
    ficha.elegir_valor("modalidadTratamiento", "hemodialisis")
    assert ficha.visible("sesionesHdSemana")
    assert ficha.visible("pesoSecoKg")


def test_RH_05_peritoneodialisis_oculta_sesiones_y_peso_seco(sesion, paciente_id):
    ficha = HistorialPage(sesion, base_url())
    ficha.abrir(paciente_id)
    ficha.renal(True)
    ficha.elegir_valor("modalidadTratamiento", "peritoneodialisis")
    assert not ficha.visible("sesionesHdSemana")
    assert not ficha.visible("pesoSecoKg")


def test_RH_08_el_perfil_no_tiene_checkbox_de_diabetes(sesion, paciente_id):
    ficha = HistorialPage(sesion, base_url())
    ficha.abrir(paciente_id)
    ficha.renal(True)
    texto = ficha.por_id("formPerfil").text.casefold()
    assert "diabetes mellitus" not in texto
    assert ficha.visible("marcaDiabetes")


def test_AR_03_los_porcentajes_deben_sumar_100(sesion, paciente_id):
    metricas = MetricasPage(sesion, base_url())
    metricas.abrir(paciente_id)
    if metricas.es_menor():
        pytest.skip("AR-03 es de un adulto. El paciente de NL_PACIENTE_ID es menor de 18 años.")
    metricas.porcentajes(20, 50, 20)
    texto = metricas.calcular_requerimiento()
    assert "100" in texto
    assert "guardado" not in texto.casefold()


def test_AR_10_sin_antropometria_el_calculo_se_rechaza(sesion):
    paciente = identificador("NL_PACIENTE_SIN_ANTROPOMETRIA_2_ID")
    metricas = MetricasPage(sesion, base_url())
    metricas.abrir(paciente)
    if metricas.es_menor():
        pytest.skip("AR-10 es de un adulto.")
    if metricas.hay_antropometria():
        pytest.skip("Ya hay antropometría guardada. AR-10 no borra esos registros.")
    historial = HistorialPage(sesion, base_url())
    historial.abrir(paciente)
    historial.elegir_radio_por_texto("factor_patologico", "Normal")
    if historial.por_id("bloqueEmbarazo").is_displayed():
        historial.marcar("condicionEmbarazo", False)
    exigir_exito(historial.guardar_historial())
    metricas.abrir(paciente)
    metricas.actividad("Sedentaria")
    metricas.deportiva(False)
    metricas.porcentajes(20, 50, 30)
    metricas.formula("mifflin")
    metricas.esperar_coeficiente()
    texto = metricas.calcular_requerimiento()
    bajo = texto.casefold()
    assert "guardado" not in bajo
    assert "antropom" in bajo


def test_AR_12_el_menor_no_ve_el_get_deportivo(sesion, paciente_menor_id):
    metricas = MetricasPage(sesion, base_url())
    metricas.abrir(paciente_menor_id)
    assert not sesion.find_elements(By.ID, "panelesGetDeportivo")
    assert not sesion.find_elements(By.ID, "formulaKcal")
    assert not sesion.find_elements(By.ID, "modoProteinas")
    assert "Cálculos y GET deportivo" not in sesion.page_source


def test_ND_01_la_casilla_abre_las_tarjetas(sesion, paciente_id):
    metricas = MetricasPage(sesion, base_url())
    metricas.abrir(paciente_id)
    if metricas.es_menor():
        pytest.skip("ND-01 es de un adulto.")
    metricas.deportiva(False)
    assert not metricas.visible("panelesDeportiva")
    metricas.deportiva(True)
    texto = metricas.por_id("panelesDeportiva").text
    for titulo in (
        "Perfil deportivo",
        "Contraindicaciones",
        "Control pre-ejercicio",
        "Prescripción FITT",
        "Sesiones de ejercicio",
        "Evaluación de capacidad física",
    ):
        assert titulo in texto


def test_ND_02_al_desmarcar_se_ocultan_las_tarjetas(sesion, paciente_id):
    metricas = MetricasPage(sesion, base_url())
    metricas.abrir(paciente_id)
    if metricas.es_menor():
        pytest.skip("ND-02 es de un adulto.")
    metricas.deportiva(True)
    metricas.deportiva(False)
    assert not metricas.visible("panelesDeportiva")
    assert not metricas.visible("panelesGetDeportivo")


def test_RA_01_la_casilla_muestra_evaluacion_y_prescripcion(sesion, paciente_id):
    ficha = HistorialPage(sesion, base_url())
    ficha.abrir(paciente_id)
    ficha.renal(True)
    metricas = MetricasPage(sesion, base_url())
    metricas.abrir(paciente_id)
    assert metricas.visible("formEvaluacionRenal")
    assert metricas.visible("formPrescripcionRenal")


def test_RA_02_la_modalidad_decide_peso_o_banos(sesion, paciente_id):
    ficha = HistorialPage(sesion, base_url())
    ficha.abrir(paciente_id)
    ficha.renal(True)
    metricas = MetricasPage(sesion, base_url())
    metricas.abrir(paciente_id)
    assert metricas.visible("panelesRenal")
    hemodialisis = metricas.visible("formPesoHd")
    banos = metricas.visible("formBano")
    assert not (hemodialisis and banos)


def test_IN_01_sin_renal_no_aparece_el_recuadro(sesion, paciente_id):
    ficha = HistorialPage(sesion, base_url())
    ficha.abrir(paciente_id)
    ficha.renal(False)
    minuta = MinutaPage(sesion, base_url())
    minuta.abrir(paciente_id)
    assert not minuta.titulo_renal_visible()


def test_IN_02_con_la_casilla_aparece_el_titulo_nuevo(sesion, paciente_id):
    ficha = HistorialPage(sesion, base_url())
    ficha.abrir(paciente_id)
    ficha.renal(True)
    minuta = MinutaPage(sesion, base_url())
    minuta.abrir(paciente_id)
    assert minuta.titulo_renal_visible()
    assert "Alimentos a considerar en Enfermedad Renal" in minuta.por_id("panelAlimentosRenal").text


def test_CS_03_no_se_envia_un_texto_vacio(sesion):
    chat = ChatPage(sesion, base_url())
    chat.abrir()
    antes = chat.mensajes()
    chat.enviar_vacio()
    assert chat.mensajes() == antes
    assert chat.por_id("chat-input").get_attribute("value").strip() == ""


def test_CS_04_la_suscripcion_muestra_los_tres_planes(sesion):
    pagina = SuscripcionPage(sesion, base_url())
    pagina.abrir()
    assert pagina.planes() == ["Plan Starter", "Plan Professional", "Plan Ultimate"]
    botones = pagina.botones_compra()
    assert [boton.get_attribute("data-plan") for boton in botones] == [
        "starter",
        "professional",
        "ultimate",
    ]
