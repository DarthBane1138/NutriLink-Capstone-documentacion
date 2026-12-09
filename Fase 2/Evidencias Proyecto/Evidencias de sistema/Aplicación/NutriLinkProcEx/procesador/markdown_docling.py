"""Markdown de la ruta Docling, con el mismo formato que el algoritmo A (procesador/markdown.py).

Se arma desde el DoclingDocument y no con export_to_markdown, para seguir la sección 6 de
../traspasos/nota_traspaso_paso2_procesador.md:
- los títulos (title y section_header) van con ##, en una sola línea;
- las tablas, en GFM: una celda combinada lleva el texto en su primera fila y columna, y las
  líneas de una celda se unen con <br>;
- el resto del texto va línea por línea, con salto duro; los bloques seguidos forman un párrafo;
- las páginas se separan con ---;
- el encabezado y el pie de página se incluyen, por fidelidad. Las imágenes no dejan marcador,
  pero el texto que Docling lee dentro de ellas se conserva.

Docling junta en un solo texto las líneas de un párrafo o de una celda. Las líneas se recuperan de
las celdas de texto de la página (Celda), solo si unidas dan exactamente el texto de Docling; si no,
el texto queda en una sola línea. Así se agregan saltos, pero nunca se cambia el texto.
"""

from dataclasses import dataclass

from docling_core.types.doc import (
    BoundingBox,
    ContentLayer,
    DocItemLabel,
    DoclingDocument,
    ListItem,
    PictureItem,
    TableItem,
)

from procesador.docling_cpu import Celda
from procesador.markdown import escapar, escapar_inicio, tabla_gfm

_TITULOS = (DocItemLabel.TITLE, DocItemLabel.SECTION_HEADER)
# Holgura, en puntos, para decidir que una celda de texto cae dentro de un bloque o de una celda.
_HOLGURA = 1.0


@dataclass
class MarkdownDocling:
    markdown: str
    texto: str  # todo el texto emitido, sin marcas, para medir la legibilidad
    tablas: int  # tablas de al menos 2 filas y 2 columnas
    paginas: int  # páginas con contenido


def _normal(texto: str) -> str:
    return " ".join(texto.split())


def _caja(bbox: BoundingBox, alto_pagina: float) -> BoundingBox:
    return bbox.to_top_left_origin(alto_pagina)


def _agrupar_en_lineas(celdas: list[Celda]) -> list[str]:
    """Une las celdas que comparten línea (centros cercanos en y), de izquierda a derecha."""
    lineas: list[list[Celda]] = []
    for celda in sorted(celdas, key=lambda c: (c.centro_y, c.x0)):
        if lineas:
            ultima = lineas[-1]
            alto = min(celda.bottom - celda.top, ultima[0].bottom - ultima[0].top)
            if abs(celda.centro_y - ultima[0].centro_y) <= 0.5 * alto:
                ultima.append(celda)
                continue
        lineas.append([celda])
    return [" ".join(_normal(c.texto) for c in sorted(linea, key=lambda c: c.x0)) for linea in lineas]


def _lineas(texto: str, caja: BoundingBox | None, celdas: list[Celda]) -> list[str]:
    """Las líneas de un texto de Docling, recuperadas de las celdas que caen en su caja."""
    texto = _normal(texto)
    if not texto:
        return []
    if caja is not None:
        dentro = [
            c
            for c in celdas
            if caja.l - _HOLGURA <= c.centro_x <= caja.r + _HOLGURA and caja.t - _HOLGURA <= c.centro_y <= caja.b + _HOLGURA
        ]
        lineas = [l for l in _agrupar_en_lineas(dentro) if l]
        if len(lineas) > 1 and " ".join(lineas) == texto:
            return lineas
    return [texto]


def _texto_de(item) -> str:
    texto = getattr(item, "text", "") or ""
    if isinstance(item, ListItem) and item.marker:
        return f"{item.marker} {texto}"
    return texto


def _en_orden(items: list) -> list:
    """El encabezado de página primero, después el cuerpo en el orden de lectura de Docling y al
    final el resto (el pie de página)."""
    encabezado = [i for i in items if i.content_layer == ContentLayer.FURNITURE and i.label == DocItemLabel.PAGE_HEADER]
    cuerpo = [i for i in items if i.content_layer != ContentLayer.FURNITURE]
    resto = [i for i in items if i.content_layer == ContentLayer.FURNITURE and i.label != DocItemLabel.PAGE_HEADER]
    return encabezado + cuerpo + resto


def _filas(tabla: TableItem, celdas: list[Celda], alto_pagina: float, textos: list[str]) -> list[list[str]]:
    filas = []
    for r, fila in enumerate(tabla.data.grid):
        salida = []
        for c, celda in enumerate(fila):
            # En la grilla, una celda combinada se repite en cada posición que cubre.
            if celda.start_row_offset_idx != r or celda.start_col_offset_idx != c:
                salida.append("")
                continue
            caja = _caja(celda.bbox, alto_pagina) if celda.bbox is not None else None
            lineas = _lineas(celda.text, caja, celdas)
            textos.extend(lineas)
            salida.append("<br>".join(escapar(l) for l in lineas))
        if any(salida):
            filas.append(salida)
    return filas


def convertir(
    documentos: DoclingDocument | list[DoclingDocument], celdas: dict[int, list[Celda]]
) -> MarkdownDocling:
    """`documentos`: el DoclingDocument del examen, o uno por bloque de páginas (docling_cpu convierte
    los PDF largos por bloques; los números de página son los del PDF completo). `celdas`: las líneas
    de texto de cada página, por número de página."""
    if isinstance(documentos, DoclingDocument):
        documentos = [documentos]
    por_pagina: dict[int, list] = {}
    altos: dict[int, float] = {}
    capas = {ContentLayer.BODY, ContentLayer.FURNITURE}
    for documento in documentos:
        for numero, pagina in documento.pages.items():
            altos[numero] = pagina.size.height
        for item, _ in documento.iterate_items(included_content_layers=capas, traverse_pictures=True):
            if isinstance(item, PictureItem) or not getattr(item, "prov", None):
                continue
            por_pagina.setdefault(item.prov[0].page_no, []).append(item)

    paginas: list[str] = []
    textos: list[str] = []
    tablas = 0
    for numero in sorted(por_pagina):
        alto = altos[numero]
        de_la_pagina = celdas.get(numero, [])
        bloques: list[str] = []
        parrafo: list[str] = []

        def cerrar_parrafo() -> None:
            if parrafo:
                bloques.append("  \n".join(parrafo))
                parrafo.clear()

        for item in _en_orden(por_pagina[numero]):
            if isinstance(item, TableItem):
                cerrar_parrafo()
                filas = _filas(item, de_la_pagina, alto, textos)
                if filas:
                    bloques.append(tabla_gfm(filas))
                    tablas += len(filas) >= 2 and max(len(f) for f in filas) >= 2
            elif item.label in _TITULOS:
                cerrar_parrafo()
                texto = _normal(_texto_de(item))
                if texto:
                    bloques.append("## " + escapar_inicio(escapar(texto)))
                    textos.append(texto)
            else:
                lineas = _lineas(_texto_de(item), _caja(item.prov[0].bbox, alto), de_la_pagina)
                textos.extend(lineas)
                parrafo.extend(escapar_inicio(escapar(l)) for l in lineas)
        cerrar_parrafo()
        if bloques:
            paginas.append("\n\n".join(bloques))

    markdown = "\n\n---\n\n".join(paginas)
    return MarkdownDocling(markdown + "\n" if markdown else "", " ".join(textos), tablas, len(paginas))
