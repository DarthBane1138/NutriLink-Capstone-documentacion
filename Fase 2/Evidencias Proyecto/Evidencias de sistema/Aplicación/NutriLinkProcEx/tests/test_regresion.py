"""Regresión: cada examen de tests/ejemplos (y los derivados y fotos que tengan su aprobado) debe dar
exactamente el Markdown aprobado en tests/ejemplos/esperados/<nombre>.md.

Si un cambio altera un Markdown a propósito y el resultado nuevo se revisa y aprueba, se
regeneran los esperados con:
    .venv\\Scripts\\python -m procesador.cli tests\\ejemplos --salida tests\\ejemplos\\esperados
"""

import difflib
from pathlib import Path

import pytest

from procesador import pipeline

EJEMPLOS = Path(__file__).parent / "ejemplos"
ESPERADOS = EJEMPLOS / "esperados"
CASOS = sorted(p for p in EJEMPLOS.glob("*.pdf") if (ESPERADOS / f"{p.stem}.md").exists())
# Derivados y fotos que pasan por Docling (con los modelos reales). Sus aprobados se regeneran con
#   .venv\Scripts\python -m procesador.cli <archivo> --salida tests\ejemplos\esperados
CASOS_DOCLING = sorted(
    p for carpeta in ("derivados", "fotos") for p in (EJEMPLOS / carpeta).glob("*") if (ESPERADOS / f"{p.stem}.md").exists()
)


def _comparar(ruta: Path, config) -> None:
    esperado = (ESPERADOS / f"{ruta.stem}.md").read_text(encoding="utf-8")
    obtenido = pipeline.procesar(ruta.read_bytes(), None, config).markdown
    if obtenido != esperado:
        diferencias = "\n".join(
            difflib.unified_diff(esperado.splitlines(), obtenido.splitlines(), "aprobado", "obtenido", lineterm="")
        )
        pytest.fail(f"El Markdown de {ruta.name} cambió respecto del aprobado:\n{diferencias}")


@pytest.mark.parametrize("ruta", CASOS, ids=lambda r: r.name)
def test_markdown_igual_al_aprobado(config, ruta):
    _comparar(ruta, config)


@pytest.mark.docling
@pytest.mark.parametrize("ruta", CASOS_DOCLING, ids=lambda r: f"{r.parent.name}/{r.name}")
def test_markdown_de_docling_igual_al_aprobado(config, ruta):
    _comparar(ruta, config)
