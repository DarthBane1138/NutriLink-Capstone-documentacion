"""Formato común del Markdown de las dos rutas: el algoritmo A y, desde el Paso 5, Docling.

Sigue la sección 6 de ../traspasos/nota_traspaso_paso2_procesador.md: tablas GFM, <br> dentro de
las celdas, salto duro con dos espacios, ## para los títulos y --- entre páginas.

El escape deja el texto tal como se ve en el documento. < y & van como entidades y no con barra
invertida: la Web convierte cada < que no abre un <br> en &lt; antes de pasar el Markdown a
marked, así que un \\< terminaría mostrándose como «&lt;». El único HTML del Markdown es el <br>
que une las líneas de una celda, y se agrega después de escapar el texto.
"""

import re

_ESCAPES = str.maketrans(
    {
        "\\": "\\\\",
        "*": "\\*",
        "_": "\\_",
        "|": "\\|",
        "`": "\\`",
        "[": "\\[",
        "]": "\\]",
        "~": "\\~",
        "&": "&amp;",
        "<": "&lt;",
    }
)
# Un número de hasta 9 dígitos con punto o paréntesis, seguido de un espacio o del fin de la línea,
# abre una lista numerada (CommonMark y marked).
_LISTA_NUMERADA = re.compile(r"^(\d{1,9})([.)])(?=\s|$)")


def escapar(texto: str) -> str:
    """Escapa los caracteres que Markdown o el HTML interpretarían en cualquier parte de la línea."""
    return texto.translate(_ESCAPES)


def escapar_inicio(linea: str) -> str:
    """Evita que una línea de texto se lea como título, cita, lista o separador de Markdown."""
    if linea.startswith("**"):
        return linea
    if linea[:1] in ("#", ">") or re.match(r"[-+=](\s|$)|[-=\s]+$", linea):
        return "\\" + linea
    return _LISTA_NUMERADA.sub(r"\1\\\2", linea)


def tabla_gfm(filas: list[list[str]]) -> str:
    """Tabla GFM con celdas ya escapadas. La primera fila es el encabezado si no tiene dígitos; si
    los tiene, es un dato y el encabezado queda vacío, sin inventar nombres."""
    columnas = max(len(f) for f in filas)
    filas = [f + [""] * (columnas - len(f)) for f in filas]
    if any(ch.isdigit() for celda in filas[0] for ch in celda):
        encabezado, cuerpo = [""] * columnas, filas
    else:
        encabezado, cuerpo = filas[0], filas[1:]
    lineas = ["| " + " | ".join(encabezado) + " |", "|" + " --- |" * columnas]
    lineas += ["| " + " | ".join(f) + " |" for f in cuerpo]
    return "\n".join(lineas)
