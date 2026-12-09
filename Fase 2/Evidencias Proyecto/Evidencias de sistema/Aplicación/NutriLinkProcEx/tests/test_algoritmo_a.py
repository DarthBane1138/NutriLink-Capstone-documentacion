import io

import pdfplumber
import pytest

from procesador import algoritmo_a
from procesador.algoritmo_a import Palabra, _filas_sucias
from tests import sinteticos
from tests.sinteticos import N

ENCABEZADO = ["Examen", "Resultado", "Unidad", "Valor de referencia"]
FILAS = [
    ENCABEZADO,
    ["Glucosa", N("110 *"), "mg/dL", "70 - 100"],
    ["Colesterol total", "215 *", "mg/dL", "Deseable: < 200\nLímite alto: 200 - 239"],
    ["Leucocitos", "7,4", "x10³/µL", "4,5 - 11,0"],
    ["HDL | directo", "58", "mg/dL", "> 40"],
    ["Aspecto", "Claro", "—", "Claro"],
]
TABLA_ESPERADA = "\n".join(
    [
        "| Examen | Resultado | Unidad | Valor de referencia |",
        "| --- | --- | --- | --- |",
        "| Glucosa | **110 \\*** | mg/dL | 70 - 100 |",
        "| Colesterol total | 215 \\* | mg/dL | Deseable: &lt; 200<br>Límite alto: 200 - 239 |",
        "| Leucocitos | 7,4 | x10³/µL | 4,5 - 11,0 |",
        "| HDL \\| directo | 58 | mg/dL | > 40 |",
        "| Aspecto | Claro | — | Claro |",
    ]
)


def _convertir(datos: bytes, config) -> algoritmo_a.ResultadoA:
    with pdfplumber.open(io.BytesIO(datos)) as pdf:
        return algoritmo_a.convertir(pdf, config)


# --- Tablas ------------------------------------------------------------------------------


@pytest.mark.parametrize("bordes", [False, True], ids=["sin_bordes", "con_bordes"])
def test_tabla_fiel_al_documento(config, bordes):
    resultado = _convertir(sinteticos.pdf_tabla(FILAS, bordes=bordes), config)
    assert TABLA_ESPERADA in resultado.markdown
    assert (resultado.tablas, resultado.filas, resultado.filas_sucias) == (1, len(FILAS), 0)


def test_subtitulo_dentro_de_la_tabla(config):
    filas = [ENCABEZADO, ["Serie roja", "", "", ""], ["Hemoglobina", "12,9 *", "g/dL", "13,5 - 17,5"]]
    markdown = _convertir(sinteticos.pdf_tabla(filas), config).markdown
    assert "| Serie roja |  |  |  |\n| Hemoglobina | 12,9 \\* | g/dL | 13,5 - 17,5 |" in markdown


def test_celda_combinada_en_tabla_con_bordes(config):
    # Una fila de sección que abarca todas las columnas: sin bordes interiores en esa fila.
    datos = sinteticos.pdf_tabla(FILAS[:2], bordes=True)
    markdown = _convertir(datos, config).markdown
    assert "| Glucosa | **110 \\*** | mg/dL | 70 - 100 |" in markdown


def test_encabezado_vacio_si_la_primera_fila_tiene_digitos(config):
    filas = [["Paciente", "Juan Pérez", "RUT", "12.345.678-9"], ["Edad", "45 años", "Sexo", "Masculino"]]
    markdown = _convertir(sinteticos.pdf_tabla(filas), config).markdown
    assert "|  |  |  |  |\n| --- | --- | --- | --- |\n| Paciente | Juan Pérez | RUT | 12.345.678-9 |" in markdown


# --- Texto, títulos y páginas ------------------------------------------------------------


def test_titulo_parrafo_y_notas(config):
    datos = sinteticos.pdf_tabla(
        FILAS,
        titulo="Laboratorio Simulado",
        antes=["Paciente: Juan Pérez", "RUT: 12.345.678-9"],
        despues=[N("Comentario:"), "(*) Resultado fuera de rango.", "- nota con guion", "# 1 muestra", "1. Ayuno de 8 horas"],
    )
    markdown = _convertir(datos, config).markdown
    assert markdown.startswith("## Laboratorio Simulado\n\nPaciente: Juan Pérez  \nRUT: 12.345.678-9\n\n")
    assert (
        "**Comentario:**  \n(\\*) Resultado fuera de rango.  \n\\- nota con guion  \n\\# 1 muestra  \n1\\. Ayuno de 8 horas"
    ) in markdown


def test_paginas_separadas_con_regla(config):
    markdown = _convertir(sinteticos.pdf_tabla(FILAS, paginas=2), config).markdown
    assert markdown.count("\n\n---\n\n") == 1
    assert markdown.count(TABLA_ESPERADA) == 2


def test_bloques_lado_a_lado_salen_en_orden(config):
    markdown = _convertir(sinteticos.pdf_lado_a_lado(), config).markdown
    assert (
        "Validado por: TM Ana Pérez  \nRegistro N° 12.345  \nValidación: 01/09/2026\n\n"
        "Documento ficticio  \nPágina 1 de 1"
    ) in markdown


def test_texto_rotado_queda_fuera(config):
    resultado = _convertir(sinteticos.pdf_con_texto_rotado(), config)
    # Ni la frase ni sus letras sueltas (cada una quedaría en su propia línea).
    lineas = resultado.markdown.splitlines()
    assert "COPIA" not in resultado.markdown and "C" not in lineas and "S" not in lineas
    assert resultado.caracteres_rotados == len("COPIASIMULADA")
    assert "Glucosa" in resultado.markdown


def test_cobertura_completa(config):
    resultado = _convertir(sinteticos.pdf_tabla(FILAS, despues=["Nota final"]), config)
    assert resultado.caracteres_markdown == resultado.caracteres_pagina > 0


# --- Textos que chocan -------------------------------------------------------------------


def _textos_de_palabras(datos: bytes) -> list[str]:
    with pdfplumber.open(io.BytesIO(datos)) as pdf:
        return [p.texto for p in algoritmo_a._palabras(pdf.pages[0])]


def test_etiqueta_montada_sobre_su_valor_queda_en_su_columna(config):
    # Como en perfil_bioquimico_ejemplo.pdf: pdfplumber une la etiqueta y el valor en una palabra.
    resultado = _convertir(sinteticos.pdf_etiqueta_montada(), config)
    fila = "| **Fecha toma de muestra:** | 18-09-2026 08:12 | **Fecha de emisión:** | 18-09-2026 17:40 |"
    assert fila in resultado.markdown
    assert resultado.filas_sucias == 0


def test_letras_apretadas_de_una_misma_fuente_no_se_cortan():
    # El kerning o un espaciado negativo traslapan letras, pero sin cambiar la negrita.
    assert _textos_de_palabras(sinteticos.pdf_letras_apretadas()) == ["Hemoglobina", "glicosilada"]


def test_negrita_pegada_sin_traslape_no_se_corta(config):
    # Como «H7,6» en Mapocho: cambia la negrita, pero las letras no se traslapan.
    datos = sinteticos.pdf_negrita_pegada()
    assert _textos_de_palabras(datos) == ["H7,6"]
    assert "**H**7,6" in _convertir(datos, config).markdown


# --- Filas sucias ------------------------------------------------------------------------


def _p(texto: str, x0: float, x1: float) -> Palabra:
    return Palabra([(texto, False)], x0, x1, 100, 109, 9)


def _fila(nombre: Palabra, *valor: Palabra) -> list[list[list[Palabra]]]:
    """Una fila de dos columnas; cada celda con una sola línea."""
    return [[[nombre]], [list(valor)]]


def test_hueco_repetido_en_la_misma_columna_marca_columnas_fundidas():
    # Resultado y unidad quedaron en una columna: el hueco entre ambos se repite en cada fila.
    filas = [
        _fila(_p("Glucosa", 50, 90), _p("95", 200, 210), _p("mg/dL", 240, 265)),
        _fila(_p("Urea", 50, 70), _p("32,1", 195, 210), _p("mg/dL", 240, 265)),
        _fila(_p("Sodio", 50, 75), _p("140", 196, 210), _p("mmol/L", 240, 270)),
    ]
    assert _filas_sucias(filas, 0.7) == [True, True, True]


def test_hueco_aislado_no_marca_la_fila():
    # Un doble espacio o un margen en una sola fila no es una columna fundida.
    filas = [
        _fila(_p("Hemoglobina", 50, 100), _p("12,9", 200, 215), _p("g/dL", 218, 235)),
        _fila(_p("Hematocrito", 50, 100), _p("39,4", 200, 215), _p("%", 218, 224), _p("*", 236, 240)),
        _fila(_p("VCM", 50, 70), _p("91,2", 200, 215), _p("fL", 218, 226)),
    ]
    assert _filas_sucias(filas, 0.7) == [False, False, False]


def test_huecos_en_columnas_distintas_no_se_juntan():
    filas = [
        [[[_p("Edad:", 50, 70), _p("52", 90, 100)]], [[_p("x", 200, 205)]]],
        [[[_p("Sexo", 50, 70)]], [[_p("y", 200, 205), _p("z", 220, 225)]]],
    ]
    assert _filas_sucias(filas, 0.7) == [False, False]
