from pathlib import Path

import pytest

from procesador import algoritmo_a, pipeline
from procesador.algoritmo_a import ResultadoA
from procesador.errores import NoProcesable
from procesador.validacion import Validacion, fallas, legibilidad, parece_examen, validar
from tests import sinteticos

EJEMPLOS = Path(__file__).parent / "ejemplos"


# --- Legibilidad -------------------------------------------------------------------------


@pytest.mark.parametrize(
    "texto",
    [
        "Glucosa 110 * mg/dL 70 - 100",
        "Recuento de leucocitos 6,85 x10³/µL 4,50 - 11,00",
        "TSH 6.85 mUI/L ↑ 0.40 - 4.00 · γ-GT ± 5 °C — HbA1c ≤ 5,7 %",
    ],
)
def test_texto_normal_es_legible(texto):
    assert legibilidad(texto) == 1.0


@pytest.mark.parametrize(
    "texto",
    [
        "(cid:12)(cid:15)(cid:3) (cid:22)(cid:8) 110",  # fuente sin mapeo Unicode
        "  110",  # caracteres de uso privado
        "��� 110",  # caracteres de reemplazo
        "Xqzrtv bnmkl pqrst 110",  # mapeo erróneo: palabras sin vocales
        "\x03\x04\x05\x06 110",  # caracteres de control
    ],
)
def test_texto_mal_leido_no_es_legible(texto):
    assert legibilidad(texto) < 0.98


def test_cid_cuenta_como_un_solo_caracter():
    # 8 caracteres legibles y 2 glifos sin mapeo: 0,8, no una proporción inflada por "(cid:N)".
    assert legibilidad("Glucosa1(cid:3)(cid:4)") == pytest.approx(8 / 10)


# --- ¿Parece un examen? ------------------------------------------------------------------


@pytest.mark.parametrize(
    "texto",
    [
        "Informe de resultados · Laboratorio Clínico",
        "Glucosa 95 mg/dL",  # sin palabras clave, pero con unidad
        "Leucocitos 7,4 x10³/µL",
        "HEMOGRAMA: VALORES DE REFERENCIA",
    ],
)
def test_parece_examen(texto):
    assert parece_examen(texto)


@pytest.mark.parametrize("texto", ["Lista de compras del mes Pan 2 1.500", "Contrato de arriendo. Cláusula primera."])
def test_no_parece_examen(texto):
    assert not parece_examen(texto)


def test_parece_examen_con_minimo_de_palabras():
    # Como el diagrama de la base de datos que se subió en el Paso 6: 2 palabras típicas y ninguna unidad.
    diagrama = "Modelo de datos NutriLink: paciente (id, nombre), medicion (id, valor numeric)"
    assert parece_examen(diagrama)
    assert not parece_examen(diagrama, minimo_palabras=4)
    assert parece_examen(diagrama + " Glucosa 95 mg/dL", minimo_palabras=4)  # una unidad basta
    assert parece_examen("Laboratorio · Examen · Resultado · Valor de referencia", minimo_palabras=4)


# --- Métricas y fallas -------------------------------------------------------------------


def _resultado(**cambios) -> ResultadoA:
    base = dict(
        markdown="| a | b |", texto="Glucosa 95 mg/dL", caracteres_pagina=100, caracteres_markdown=100, tablas=1, filas=10
    )
    return ResultadoA(**{**base, **cambios})


def test_calidad_es_el_minimo_de_las_metricas(config):
    v = validar(_resultado(caracteres_markdown=99, filas=20, filas_sucias=1))
    assert (v.cobertura, v.consistencia, v.calidad) == (0.99, 0.95, 0.95)
    assert fallas(v, config) == []


@pytest.mark.parametrize(
    ("cambios", "falla"),
    [
        ({"caracteres_markdown": 90}, "cobertura 0.9000 < 0.99"),
        ({"filas": 10, "filas_sucias": 2}, "consistencia 0.8000 < 0.9"),
        ({"tablas": 0, "filas": 0}, "sin tablas"),
    ],
)
def test_fallas(config, cambios, falla):
    assert fallas(validar(_resultado(**cambios)), config) == [falla]


def test_calidad_con_cuatro_decimales():
    v = Validacion(legibilidad=1.0, cobertura=0.987654, consistencia=1.0, tablas=1, parece_examen=True)
    assert v.calidad == 0.9877


# --- Pipeline ----------------------------------------------------------------------------


def test_examen_valido_queda_listo_con_calidad(config):
    respuesta = pipeline.procesar(sinteticos.pdf_examen(), None, config)
    assert (respuesta.resultado, respuesta.aviso_calidad, respuesta.calidad) == ("listo", "texto_pdf", 1.0)


def test_no_examen_es_no_procesable(config):
    with pytest.raises(NoProcesable) as exc:
        pipeline.procesar(sinteticos.pdf_no_examen(), None, config)
    assert (exc.value.codigo, exc.value.tipo_documento) == ("no_parece_examen", "A")


def test_examen_sin_tablas_no_pasa_la_validacion_y_va_a_docling(config, docling_falso, caplog):
    caplog.set_level("INFO")
    respuesta = pipeline.procesar(sinteticos.pdf_examen_sin_tablas(), None, config)
    assert (respuesta.tipo_documento, respuesta.ruta) == ("A", "docling_cpu")
    assert "sin tablas" in caplog.text


def test_texto_ilegible_no_pasa_la_validacion_y_va_a_docling(config, docling_falso, monkeypatch, caplog):
    # Un PDF con una fuente sin mapeo Unicode es difícil de generar: se simula lo que devolvería el algoritmo A.
    ilegible = _resultado(texto="(cid:12)(cid:15)(cid:3) (cid:22)(cid:8) 110 mg/dL")
    monkeypatch.setattr(algoritmo_a, "convertir", lambda pdf, config: ilegible)
    caplog.set_level("INFO")
    respuesta = pipeline.procesar(sinteticos.pdf_examen(), None, config)
    assert respuesta.ruta == "docling_cpu"
    assert "A ilegible" in caplog.text


def test_legibilidad_se_revisa_antes_que_parece_examen(config, docling_falso, monkeypatch):
    # Un texto ilegible tampoco parece examen, pero debe ir a Docling, no quedar no procesable.
    ilegible = _resultado(texto="(cid:12)(cid:15)(cid:3)(cid:22)(cid:8)")
    monkeypatch.setattr(algoritmo_a, "convertir", lambda pdf, config: ilegible)
    assert pipeline.procesar(sinteticos.pdf_examen(), None, config).ruta == "docling_cpu"


def test_umbrales_configurables(config):
    exigente = config.model_copy(update={"a_min_consistencia": 1.0})
    v = validar(_resultado(filas=20, filas_sucias=1))
    assert fallas(v, config) == [] and fallas(v, exigente) == ["consistencia 0.9500 < 1.0"]


@pytest.mark.parametrize("ruta", sorted(EJEMPLOS.glob("*.pdf")), ids=lambda r: r.name)
def test_examenes_simulados_quedan_listos(config, ruta):
    respuesta = pipeline.procesar(ruta.read_bytes(), "application/pdf", config)
    assert respuesta.resultado == "listo"
    assert respuesta.calidad >= config.a_min_consistencia
