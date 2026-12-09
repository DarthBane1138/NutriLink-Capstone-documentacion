import pytest

from procesador.markdown import escapar, escapar_inicio, tabla_gfm

# --- Escape ------------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("texto", "esperado"),
    [
        ("110 *", "110 \\*"),
        ("a_b", "a\\_b"),
        ("A|B", "A\\|B"),
        ("c:\\x", "c:\\\\x"),
        ("`x`", "\\`x\\`"),
        # < y & van como entidades: la Web convierte cada < en &lt; antes de marked, y un \< se vería «&lt;».
        ("<200", "&lt;200"),
        ("<Negativo>", "&lt;Negativo>"),
        ("<br>", "&lt;br>"),  # un <br> escrito en el PDF es texto, no un salto de línea
        ("Fono & Fax", "Fono &amp; Fax"),
        ("&lt;5", "&amp;lt;5"),  # una entidad escrita en el PDF se ve tal cual
        ("[ver](https://x.cl)", "\\[ver\\](https://x.cl)"),
        ("~~105~~", "\\~\\~105\\~\\~"),
        ("~5~", "\\~5\\~"),
        ("> 40", "> 40"),  # > solo cuenta al inicio de la línea (escapar_inicio)
    ],
)
def test_escapar(texto, esperado):
    assert escapar(texto) == esperado


@pytest.mark.parametrize(
    ("linea", "esperado"),
    [
        ("# 1", "\\# 1"),
        ("> 60 mL/min", "\\> 60 mL/min"),
        ("- nota", "\\- nota"),
        ("+ 5", "\\+ 5"),
        ("----", "\\----"),
        ("===", "\\==="),
        ("-0,5", "-0,5"),
        ("**Nota:** x", "**Nota:** x"),
        ("Glucosa", "Glucosa"),
        # Un número con punto o paréntesis al inicio abriría una lista numerada.
        ("1. Ayuno de 8 horas", "1\\. Ayuno de 8 horas"),
        ("2) Ayuno", "2\\) Ayuno"),
        ("10.", "10\\."),
        ("18.09.2026 08:12", "18.09.2026 08:12"),  # sin espacio después del punto no es una lista
        ("2026 Informe", "2026 Informe"),
        ("1234567890. x", "1234567890. x"),  # más de 9 dígitos no abre una lista
        ("Valor 1. x", "Valor 1. x"),  # solo cuenta al inicio
    ],
)
def test_escapar_inicio(linea, esperado):
    assert escapar_inicio(linea) == esperado


# --- Tablas ------------------------------------------------------------------------------


def test_tabla_con_encabezado():
    assert tabla_gfm([["Examen", "Resultado"], ["Glucosa", "95"]]) == (
        "| Examen | Resultado |\n| --- | --- |\n| Glucosa | 95 |"
    )


def test_tabla_sin_encabezado_si_la_primera_fila_tiene_digitos():
    assert tabla_gfm([["Edad", "45"], ["Sexo", "F"]]) == "|  |  |\n| --- | --- |\n| Edad | 45 |\n| Sexo | F |"


def test_tabla_completa_las_filas_cortas():
    assert tabla_gfm([["a", "b", "c"], ["x"]]) == "| a | b | c |\n| --- | --- | --- |\n| x |  |  |"
