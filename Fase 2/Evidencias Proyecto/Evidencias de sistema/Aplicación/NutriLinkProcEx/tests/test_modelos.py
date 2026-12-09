import pytest
from pydantic import ValidationError

from procesador.modelos import Motivo, RespuestaProcesar

LISTO_A = dict(
    resultado="listo",
    tipo_documento="A",
    ruta="algoritmo_a",
    calidad=1.0,
    aviso_calidad="texto_pdf",
    motor="pdfplumber",
    markdown="| a | b |",
)


def test_listo_del_algoritmo_a_es_valido():
    RespuestaProcesar(**LISTO_A)


@pytest.mark.parametrize(
    "cambio",
    [
        {"aviso_calidad": "ocr"},  # el algoritmo A solo da texto_pdf
        {"resultado": "provisorio"},  # el algoritmo A no deja provisorio
        {"markdown": "   "},  # la BD rechaza contenido vacío
        {"calidad": 1.5},
        {"tipo_documento": "E"},
        {"ruta": "docling"},
        {"motor": "x" * 51},  # varchar(50)
        {"motivo": Motivo(codigo="pdf_danado", mensaje="x")},
    ],
)
def test_combinaciones_invalidas(cambio):
    with pytest.raises(ValidationError):
        RespuestaProcesar(**{**LISTO_A, **cambio})


def test_no_procesable_exige_motivo_y_nada_mas():
    RespuestaProcesar(resultado="no_procesable", motivo=Motivo(codigo="pdf_protegido", mensaje="x"))
    with pytest.raises(ValidationError):
        RespuestaProcesar(resultado="no_procesable")
    with pytest.raises(ValidationError):
        RespuestaProcesar(resultado="no_procesable", motivo=Motivo(codigo="pdf_danado", mensaje="x"), markdown="algo")


@pytest.mark.parametrize(
    ("ruta", "resultado", "aviso"),
    [
        ("docling_cpu", "listo", "ocr"),
        ("docling_cpu", "provisorio", "calidad_baja_pendiente"),
        ("vlm_gpu", "listo", "gpu"),
        ("vlm_gpu", "calidad_baja", "gpu_calidad_baja"),
    ],
)
def test_combinaciones_de_la_nota_del_paso_1(ruta, resultado, aviso):
    RespuestaProcesar(**{**LISTO_A, "ruta": ruta, "resultado": resultado, "aviso_calidad": aviso})
