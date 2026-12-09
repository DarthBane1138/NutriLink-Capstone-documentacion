"""Markdown de la ruta Docling, con documentos armados a mano (sin los modelos de Docling)."""

from docling_core.types.doc import (
    BoundingBox,
    ContentLayer,
    CoordOrigin,
    DocItemLabel,
    DoclingDocument,
    ProvenanceItem,
    Size,
    TableCell,
    TableData,
)

from procesador.docling_cpu import Celda
from procesador.markdown_docling import convertir


def _caja(l: float, t: float, r: float, b: float) -> BoundingBox:
    return BoundingBox(l=l, t=t, r=r, b=b, coord_origin=CoordOrigin.TOPLEFT)


def _prov(pagina: int, l: float, t: float, r: float, b: float) -> ProvenanceItem:
    return ProvenanceItem(page_no=pagina, bbox=_caja(l, t, r, b), charspan=(0, 0))


def _documento(paginas: int = 1) -> DoclingDocument:
    doc = DoclingDocument(name="examen")
    for n in range(1, paginas + 1):
        doc.add_page(page_no=n, size=Size(width=612, height=792))
    return doc


def _celda(texto: str, fila: int, col: int, *, columnas: int = 1, caja: BoundingBox | None = None) -> TableCell:
    return TableCell(
        text=texto,
        start_row_offset_idx=fila,
        end_row_offset_idx=fila + 1,
        start_col_offset_idx=col,
        end_col_offset_idx=col + columnas,
        col_span=columnas,
        bbox=caja,
    )


def _tabla(doc: DoclingDocument, celdas: list[TableCell], filas: int, columnas: int, pagina: int = 1) -> None:
    datos = TableData(table_cells=celdas, num_rows=filas, num_cols=columnas)
    doc.add_table(data=datos, prov=_prov(pagina, 50, 200, 560, 400))


def test_formato_igual_al_del_algoritmo_a():
    doc = _documento()
    # Se agregan fuera de orden: el pie va al final y el encabezado de página al principio.
    doc.add_text(DocItemLabel.PAGE_FOOTER, "Página 1 de 1", prov=_prov(1, 50, 760, 200, 770), content_layer=ContentLayer.FURNITURE)
    doc.add_heading("LABORATORIO SIMULADO", prov=_prov(1, 50, 40, 400, 60))
    doc.add_text(DocItemLabel.TEXT, "Paciente: Juan Pérez", prov=_prov(1, 50, 70, 300, 80))
    doc.add_text(DocItemLabel.TEXT, "1. Ayuno de 8 horas", prov=_prov(1, 50, 82, 300, 92))
    doc.add_text(DocItemLabel.PAGE_HEADER, "Folio 123", prov=_prov(1, 450, 20, 560, 30), content_layer=ContentLayer.FURNITURE)
    _tabla(
        doc,
        [
            _celda("Examen", 0, 0),
            _celda("Resultado", 0, 1),
            _celda("Referencia", 0, 2),
            _celda("Glucosa", 1, 0),
            _celda("110 *", 1, 1),
            _celda("< 100", 1, 2),
        ],
        filas=2,
        columnas=3,
    )

    md = convertir(doc, {})
    assert md.markdown == (
        "Folio 123\n\n"
        "## LABORATORIO SIMULADO\n\n"
        "Paciente: Juan Pérez  \n1\\. Ayuno de 8 horas\n\n"
        "| Examen | Resultado | Referencia |\n| --- | --- | --- |\n| Glucosa | 110 \\* | &lt; 100 |\n\n"
        "Página 1 de 1\n"
    )
    assert md.tablas == 1 and md.paginas == 1
    assert "Glucosa" in md.texto and "**" not in md.texto


def test_celda_combinada_lleva_el_texto_en_su_primera_columna():
    doc = _documento()
    _tabla(
        doc,
        [
            _celda("Examen", 0, 0),
            _celda("Resultado", 0, 1),
            _celda("SERIE ROJA", 1, 0, columnas=2),
            _celda("Hemoglobina", 2, 0),
            _celda("12,9", 2, 1),
        ],
        filas=3,
        columnas=2,
    )
    assert "| SERIE ROJA |  |\n| Hemoglobina | 12,9 |" in convertir(doc, {}).markdown


def test_las_lineas_se_recuperan_de_las_celdas_de_la_pagina():
    doc = _documento()
    doc.add_text(DocItemLabel.TEXT, "Comentario: muestra levemente hemolizada.", prov=_prov(1, 50, 500, 400, 525))
    _tabla(
        doc,
        [
            _celda("Hemoglobina", 0, 0),
            _celda("Mujeres: 12,0 - 16,0 Hombres: 13,5 - 17,5", 0, 1, caja=_caja(300, 250, 450, 275)),
            _celda("Hematocrito", 1, 0),
            _celda("36,0 - 46,0", 1, 1),
        ],
        filas=2,
        columnas=2,
    )
    lineas = {
        1: [
            Celda("Comentario: muestra", 50, 500, 200, 511),
            Celda("levemente hemolizada.", 50, 513, 210, 524),
            Celda("Hombres: 13,5 - 17,5", 300, 263, 440, 274),  # el orden no importa
            Celda("Mujeres: 12,0 - 16,0", 300, 251, 440, 262),
            Celda("Hemoglobina", 50, 251, 150, 262),  # fuera de la celda
        ]
    }
    md = convertir(doc, lineas).markdown
    assert "| Hemoglobina | Mujeres: 12,0 - 16,0<br>Hombres: 13,5 - 17,5 |" in md
    assert "Comentario: muestra  \nlevemente hemolizada." in md


def test_si_las_lineas_no_calzan_con_el_texto_queda_en_una_sola_linea():
    doc = _documento()
    doc.add_text(DocItemLabel.TEXT, "Muestra procesada en equipo automatizado.", prov=_prov(1, 50, 500, 400, 525))
    lineas = {1: [Celda("Muestra procesada", 50, 500, 200, 511), Celda("en otro equipo.", 50, 513, 210, 524)]}
    assert convertir(doc, lineas).markdown == "Muestra procesada en equipo automatizado.\n"


def test_las_paginas_se_separan_con_regla():
    doc = _documento(paginas=3)
    doc.add_text(DocItemLabel.TEXT, "Página uno", prov=_prov(1, 50, 50, 200, 60))
    doc.add_text(DocItemLabel.TEXT, "Página tres", prov=_prov(3, 50, 50, 200, 60))  # la 2 queda en blanco
    md = convertir(doc, {})
    assert md.markdown == "Página uno\n\n---\n\nPágina tres\n"
    assert md.paginas == 2


def test_una_imagen_no_deja_marcador_pero_si_su_texto():
    doc = _documento()
    imagen = doc.add_picture(prov=_prov(1, 50, 50, 300, 150))
    doc.add_text(DocItemLabel.TEXT, "Laboratorio del logo", prov=_prov(1, 60, 60, 200, 70), parent=imagen)
    md = convertir(doc, {}).markdown
    assert md == "Laboratorio del logo\n"


def test_una_tabla_de_una_sola_fila_no_cuenta_como_tabla():
    doc = _documento()
    _tabla(doc, [_celda("Glucosa", 0, 0), _celda("95", 0, 1)], filas=1, columnas=2)
    md = convertir(doc, {})
    assert md.tablas == 0
    assert "| Glucosa | 95 |" in md.markdown


def test_documento_sin_texto():
    md = convertir(_documento(), {})
    assert (md.markdown, md.texto, md.tablas, md.paginas) == ("", "", 0, 0)
