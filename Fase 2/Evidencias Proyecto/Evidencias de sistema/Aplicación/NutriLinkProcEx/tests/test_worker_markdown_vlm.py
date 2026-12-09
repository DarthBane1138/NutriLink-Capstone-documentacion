"""Markdown de la relectura cuando el VLM responde en Markdown con tablas HTML (LightOnOCR-2): Docling lo
lee con su lector de Markdown, como en el pipeline VLM, y worker_gpu/markdown_vlm.py lo deja con el
formato del Procesador. No necesita GPU."""

from io import BytesIO

import pytest

from worker_gpu import markdown_vlm

EXAMEN = """# LABORATORIO SIMULADO

## Informe de resultados

**Paciente:** Juan Pérez  **RUT:** 12.345.678-9
Edad: 38 años

<table><tr><th>Examen</th><th>Resultado</th><th>Unidad</th><th>Referencia</th></tr><tr><td colspan="4">SERIE ROJA</td></tr><tr><td>Glucosa</td><td><b>110 *</b></td><td>mg/dL</td><td>Mujeres: 70 - 100<br>Hombres: 75 - 105</td></tr><tr><td>Colesterol</td><td>185</td><td>mg/dL</td><td>&lt; 200</td></tr></table>

(*) Fuera de rango.
1. No es una lista
"""


def leer(texto: str, preparar=markdown_vlm.preparar_respuesta):
    """Como PipelineVlmNutriLink._convert_text_page: la respuesta preparada (sin tokens especiales y con
    saltos duros), el lector de Markdown de Docling y una procedencia en cero para cada elemento, en la
    página 1."""
    from docling.backend.md_backend import MarkdownDocumentBackend
    from docling.datamodel.base_models import InputFormat
    from docling.datamodel.document import InputDocument
    from docling_core.types.doc import BoundingBox, DocItem, ProvenanceItem, Size

    datos = BytesIO(preparar(texto).encode())
    entrada = InputDocument(path_or_stream=datos, filename="pagina.md", format=InputFormat.MD, backend=MarkdownDocumentBackend)
    documento = MarkdownDocumentBackend(in_doc=entrada, path_or_stream=datos).convert()
    documento.add_page(page_no=1, size=Size(width=612, height=792))
    for item, _ in documento.iterate_items(with_groups=True):
        if isinstance(item, DocItem):
            item.prov = [ProvenanceItem(page_no=1, bbox=BoundingBox(l=0, t=0, r=0, b=0), charspan=(0, 0))]
    return documento


@pytest.fixture(scope="module")
def md():
    return markdown_vlm.convertir([leer(EXAMEN)])


def test_el_examen_queda_con_el_formato_del_procesador(md):
    assert md.markdown == (
        "## LABORATORIO SIMULADO\n\n"
        "## Informe de resultados\n\n"
        "**Paciente:** Juan Pérez **RUT:** 12.345.678-9  \n"
        "Edad: 38 años\n\n"
        "| Examen | Resultado | Unidad | Referencia |\n"
        "| --- | --- | --- | --- |\n"
        "| SERIE ROJA |  |  |  |\n"
        "| Glucosa | **110 \\*** | mg/dL | Mujeres: 70 - 100<br>Hombres: 75 - 105 |\n"
        "| Colesterol | 185 | mg/dL | &lt; 200 |\n\n"
        "(\\*) Fuera de rango.  \n"
        "1\\. No es una lista\n"
    )
    assert md.tablas == 1


def test_el_contenido_de_una_celda_con_br_no_se_repite_bajo_la_tabla(md):
    assert md.markdown.count("Mujeres: 70 - 100") == 1 and md.markdown.count("110") == 1


def test_el_texto_para_la_calidad_no_lleva_marcadores(md):
    assert not any(m in md.texto for m in (markdown_vlm.NEGRITA, markdown_vlm.SALTO_LINEA, markdown_vlm.SALTO_CELDA))
    assert "Paciente: Juan Pérez" in md.texto and "**" not in md.texto


def test_el_token_de_fin_de_lightonocr_no_queda_en_el_markdown(md):
    # LightOnOCR-2 termina cada página con <|im_end|>, pegado a la última línea.
    respuesta = EXAMEN.rstrip("\n") + "<|im_end|>"
    antes = markdown_vlm.convertir([leer(respuesta, preparar=markdown_vlm.saltos_duros)])
    assert "1\\. No es una lista&lt;\\|im\\_end\\|>" in antes.markdown  # lo que dejaba la relectura hasta el Paso 12.4
    ahora = markdown_vlm.convertir([leer(respuesta)])
    assert ahora.markdown == md.markdown and "im_end" not in ahora.texto


def test_preparar_quita_los_tokens_especiales_y_pone_los_saltos_duros():
    assert markdown_vlm.preparar_respuesta("uno<|im_end|>\ndos\n<|endoftext|>") == "uno  \ndos\n"
    # Lo que no es un token especial queda: un signo menor que y una barra del examen.
    assert markdown_vlm.preparar_respuesta("PCR < 5 | ok <|im_end|>") == "PCR < 5 | ok "


def test_saltos_duros_solo_entre_lineas_de_un_parrafo():
    texto = "uno\ndos\n\ntres\n<table><tr><td>x</td></tr></table>\n# Título\ncuatro\n| a | b |\n"
    assert markdown_vlm.saltos_duros(texto) == "uno  \ndos\n\ntres\n<table><tr><td>x</td></tr></table>\n# Título\ncuatro\n| a | b |\n"


def test_las_listas_conservan_su_marcador():
    md = markdown_vlm.convertir([leer("Texto.\n\n1. uno\n2. dos\n\n- a\n- b\n")])
    assert md.markdown == "Texto.  \n1\\. uno  \n2\\. dos  \n\\- a  \n\\- b\n"


def test_un_titulo_en_negrita_queda_sin_asteriscos():
    md = markdown_vlm.convertir([leer("# **INFORME**\n\nTexto con **negrita** al medio.\n")])
    assert md.markdown == "## INFORME\n\nTexto con **negrita** al medio.\n"


def test_un_documento_de_doctags_no_cambia():
    """granite-docling: sin celdas enriquecidas, grupos en línea ni negrita, sale igual que con
    markdown_docling."""
    from procesador import markdown_docling
    from tests.test_worker_relectura import doctags, documento

    assert markdown_vlm.convertir([documento(doctags())]).markdown == markdown_docling.convertir([documento(doctags())], {}).markdown
