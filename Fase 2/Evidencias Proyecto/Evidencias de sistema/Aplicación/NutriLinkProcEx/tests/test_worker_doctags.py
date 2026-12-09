"""Reparación de la respuesta de granite-docling (DocTags) antes de que Docling la lea, con el lector
real de docling_core. Los casos salen de respuestas reales del modelo (subpaso 2 del Paso 10)."""

from docling_core.types.doc import DoclingDocument
from docling_core.types.doc.document import DocTagsDocument
from PIL import Image

from procesador import markdown_docling
from worker_gpu import doctags


def leer(texto: str) -> str:
    """El Markdown de una respuesta reparada, leída como lo hace el worker."""
    imagen = Image.new("RGB", (612, 792), "white")
    documento = DoclingDocument.load_from_doctags(
        doctag_document=DocTagsDocument.from_doctags_and_image_pairs([doctags.reparar(texto)], [imagen])
    )
    doctags.restaurar(documento)
    return markdown_docling.convertir([documento], {}).markdown


TABLA = "<otsl><loc_40><loc_60><loc_460><loc_200><ched>Examen<ched>Resultado<nl><fcel>Glucosa<fcel>110 *<nl><fcel>Colesterol<fcel>185<nl></otsl>"


def test_una_respuesta_correcta_no_cambia():
    texto = f"<doctag><text><loc_40><loc_20><loc_460><loc_30>Laboratorio Simulado</text>{TABLA}</doctag>"
    assert doctags.reparar(texto) == texto


def test_las_coordenadas_giradas_pasan_a_un_rectangulo():
    # Una foto inclinada: las 4 esquinas de la caja (8 valores), y algunas sin el «<».
    texto = "<doctag><text><rec_87><rec_63><rec_300><rec_65>loc_300><rec_55><rec_87><rec_53>Paciente: Juan Pérez</text></doctag>"
    reparado = doctags.reparar(texto)
    assert reparado == "<doctag><text><loc_87><loc_53><loc_300><loc_65>Paciente: Juan Pérez</text></doctag>"
    assert "Paciente: Juan Pérez" in leer(texto)


def test_sin_reparar_el_lector_descartaba_el_texto_con_coordenadas_giradas():
    texto = "<doctag><text><rec_87><rec_63><rec_300><rec_65><rec_300><rec_55><rec_87><rec_53>Paciente: Juan Pérez</text></doctag>"
    documento = DoclingDocument.load_from_doctags(
        doctag_document=DocTagsDocument.from_doctags_and_image_pairs([texto], [Image.new("RGB", (612, 792), "white")])
    )
    assert "Paciente" not in markdown_docling.convertir([documento], {}).markdown
    assert "Paciente: Juan Pérez" in leer(texto)


def test_las_coordenadas_sueltas_dentro_del_texto_se_quitan():
    texto = "<doctag><text><loc_58><loc_355><loc_175><loc_360>Fecha de validación loc_58>loc_360></text></doctag>"
    assert "loc" not in leer(texto)


def test_el_signo_menor_que_del_examen_no_rompe_la_tabla():
    # Como lo escribe el modelo: «< 40» seguido de <nl>. Sin proteger, el lector juntaba esa celda con
    # la fila siguiente.
    texto = (
        "<doctag><otsl><loc_40><loc_60><loc_460><loc_200><ched>Examen<ched>Resultado<ched>Referencia<nl>"
        "<fcel>HDL<fcel>36<fcel>< 40<nl><fcel>Triglicéridos<fcel>142<fcel>< 150<nl></otsl></doctag>"
    )
    markdown = leer(texto)
    assert "| HDL | 36 | &lt; 40 |" in markdown
    assert "| Triglicéridos | 142 | &lt; 150 |" in markdown
    assert doctags.SIGNO_MENOR not in markdown


def test_una_respuesta_cortada_por_un_bucle_se_cierra_sin_las_repeticiones():
    fila = "<fcel>Glucosa<fcel>110 *<nl>"
    texto = "<doctag><text><loc_40><loc_20><loc_460><loc_30>Laboratorio Simulado</text><otsl><loc_40><loc_60><loc_460><loc_200><ched>Examen<ched>Resultado<nl>" + fila * 5 + "<fcel>Glu"
    reparado = doctags.reparar(texto)
    assert reparado.endswith(fila + "</otsl></doctag>")
    assert reparado.count(fila) == 1
    markdown = leer(texto)
    assert "Laboratorio Simulado" in markdown and markdown.count("| Glucosa | 110 \\* |") == 1


def test_un_bloque_repetido_al_final_se_quita_aunque_cambien_sus_coordenadas():
    bloques = "".join(f"<text><loc_40><loc_{100 + 12 * i}><loc_400><loc_{110 + 12 * i}>Muestra hemolizada</text>" for i in range(5))
    reparado = doctags.reparar("<doctag>" + bloques + "<text><loc_4")
    assert reparado.count("Muestra hemolizada") == 1 and reparado.endswith("</text></doctag>")


def test_las_filas_vacias_repetidas_no_se_quitan():
    # Una tabla con huecos: las filas sin texto se repiten de verdad.
    texto = "<doctag><otsl><loc_40><loc_60><loc_460><loc_200><ched>A<ched>B<nl>" + "<ecel><ecel><nl>" * 3
    assert doctags.reparar(texto).count("<ecel><ecel><nl>") == 3


def test_una_linea_en_bucle_se_corta_en_el_ultimo_elemento_completo():
    # La foto de lejos: el modelo repite «.A» dentro de un texto que nunca cierra.
    texto = "<doctag><section_header_level_2><loc_73><loc_105><loc_316><loc_115>LABORATORIO ANDES SUR</section_header_level_2><text><loc_337><loc_105><loc_445><loc_115>For Ll" + ".A" * 300
    reparado = doctags.reparar(texto)
    assert reparado.endswith("</section_header_level_2></doctag>") and ".A.A" not in reparado
    assert "LABORATORIO ANDES SUR" in leer(texto)
