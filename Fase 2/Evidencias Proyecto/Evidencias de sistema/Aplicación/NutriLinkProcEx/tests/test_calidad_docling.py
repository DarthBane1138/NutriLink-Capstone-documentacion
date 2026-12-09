"""Control de calidad de la ruta Docling: señales, calidad y decisión (sin modelos)."""

import pytest

from procesador.calidad_docling import Senales, evaluar, senales
from procesador.config import Config

TEXTO = "Laboratorio Simulado Examen Resultado Unidad Glucosa 110 * mg/dL 70 - 100 " * 4


def _senales(**cambios) -> Senales:
    base = dict(
        confianza=0.99,
        cobertura=1.0,
        legibilidad=1.0,
        paginas_leidas=1,
        paginas_total=1,
        parcial=False,
        caracteres_utiles=500,
        tablas=1,
        parece_examen=True,
    )
    return Senales(**{**base, **cambios})


def test_calidad_es_el_minimo_de_las_senales():
    assert _senales(confianza=0.98, cobertura=0.95, legibilidad=0.99).calidad == 0.95
    assert _senales(paginas_leidas=1, paginas_total=4).calidad == 0.25


def test_sin_ocr_la_confianza_no_cuenta():
    assert _senales(confianza=None).calidad == 1.0


def test_senales_desde_el_texto():
    s = senales(TEXTO, [TEXTO, TEXTO], tablas=2, confianza=0.97, paginas_leidas=2, paginas_total=2, parcial=False)
    assert s.cobertura == pytest.approx(0.5)  # en el Markdown quedó la mitad de lo leído en las páginas
    assert (s.legibilidad, s.parece_examen, s.tablas) == (1.0, True, 2)
    assert s.caracteres_utiles == sum(1 for c in TEXTO if c.isalnum())


def test_la_ruta_docling_pide_mas_palabras_de_examen():
    # 2 palabras típicas y ninguna unidad alcanzan en el algoritmo A, pero no aquí.
    diagrama = "Modelo de datos paciente id nombre medicion id valor numeric"
    assert not senales(diagrama, [diagrama], 1, 0.99, 1, 1, False).parece_examen


def test_sin_lineas_leidas_la_cobertura_es_cero():
    assert senales(TEXTO, [], 1, None, 1, 1, False).cobertura == 0.0


def test_listo_si_todo_alcanza(config):
    evaluacion = evaluar(_senales(), config)
    assert evaluacion.listo and evaluacion.fallas == []


@pytest.mark.parametrize(
    ("cambios", "falla"),
    [
        ({"confianza": 0.94}, "calidad 0.9400 < 0.96"),
        ({"cobertura": 0.6}, "calidad 0.6000 < 0.96"),
        ({"caracteres_utiles": 50}, "texto útil 50 < 100"),
        ({"tablas": 0}, "sin tablas"),
        ({"parcial": True, "paginas_leidas": 3, "paginas_total": 4}, "tope de tiempo: 3 de 4 páginas"),
    ],
)
def test_cada_umbral_que_no_se_alcanza(config, cambios, falla):
    evaluacion = evaluar(_senales(**cambios), config)
    assert not evaluacion.listo
    assert falla in evaluacion.fallas


def test_sin_exigir_tabla(config):
    assert evaluar(_senales(tablas=0), config.model_copy(update={"docling_exigir_tabla": False})).listo


def test_umbrales_desde_variables_de_entorno(monkeypatch):
    monkeypatch.setenv("DOCLING_MIN_CALIDAD", "0.9")
    monkeypatch.setenv("DOCLING_MIN_CARACTERES", "50")
    monkeypatch.setenv("DOCLING_EXIGIR_TABLA", "false")
    config = Config(_env_file=None)
    assert (config.docling_min_calidad, config.docling_min_caracteres, config.docling_exigir_tabla) == (0.9, 50, False)
