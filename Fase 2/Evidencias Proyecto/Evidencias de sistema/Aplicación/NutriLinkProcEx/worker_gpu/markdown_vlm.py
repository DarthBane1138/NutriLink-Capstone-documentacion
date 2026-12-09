"""Markdown de la relectura con el VLM: el de procesador/markdown_docling.py, con ajustes para los
modelos que responden en Markdown con tablas HTML (LightOnOCR-2). procesador/ no cambia.

Lo que Docling hace con esa respuesta, y cómo se corrige (subpaso 2 del Paso 10 y Paso 12.4):
- El token de fin del modelo: LightOnOCR-2 termina cada página con <|im_end|>, y Docling lo dejaría como
  texto («&lt;\\|im\\_end\\|>» al final de la página). Antes de leer la respuesta se quitan los tokens
  especiales (preparar_respuesta).
- Las líneas seguidas de un párrafo: Docling las junta en una. Antes de leer la respuesta se les agrega
  un salto duro (saltos_duros), y cada línea queda en su propia línea, como en la CPU.
- Una celda con <br>: Docling guarda su contenido como elementos hijos de la tabla, además del texto de
  la celda, y markdown_docling lo escribiría dos veces, debajo de la tabla. Se quitan los hijos, y la
  celda conserva sus líneas unidas con <br>.
- Una línea con partes en negrita («**Paciente:** Juan»): Docling la parte en varios elementos y
  markdown_docling escribiría cada uno en su línea. Se vuelven a unir en una.
- La negrita (formatting.bold) va entre **, como en el algoritmo A.

markdown_docling escapa el texto y une los espacios, así que los saltos y la negrita viajan como
caracteres de uso privado, que no escapa ni separa, y se cambian al final.
"""

import re

from procesador import markdown_docling
from procesador.markdown import escapar_inicio

NEGRITA = ""
SALTO_LINEA = ""  # salto duro entre líneas de un párrafo
SALTO_CELDA = ""  # <br> dentro de una celda
_MARCADORES = (NEGRITA, SALTO_LINEA, SALTO_CELDA)
_BLOQUE = re.compile(r"^\s*(?:<|\||#|```|---|\*\*\*|___)")
# Tokens especiales del modelo, como <|im_end|> o <|endoftext|>: no son texto del examen.
_TOKEN_ESPECIAL = re.compile(r"<\|[A-Za-z0-9_]{1,40}\|>")


def preparar_respuesta(texto: str) -> str:
    """La respuesta del VLM lista para el lector de Markdown de Docling: sin tokens especiales y con un
    salto duro entre las líneas de un párrafo (saltos_duros)."""
    return saltos_duros(_TOKEN_ESPECIAL.sub("", texto))


def saltos_duros(texto: str) -> str:
    """Agrega un salto duro (dos espacios) al final de cada línea de un párrafo que sigue en la línea de
    abajo. No toca las tablas, el HTML, los títulos ni las líneas en blanco."""
    lineas = texto.split("\n")
    for i, linea in enumerate(lineas[:-1]):
        siguiente = lineas[i + 1]
        if linea.strip() and siguiente.strip() and not _BLOQUE.match(linea) and not _BLOQUE.match(siguiente):
            lineas[i] = linea.rstrip() + "  "
    return "\n".join(lineas)


def _negrita(texto: str, negrita: bool) -> str:
    return f"{NEGRITA}{texto}{NEGRITA}" if negrita and texto.strip() else texto


def _lineas(texto: str, negrita: bool, salto: str) -> str:
    """Las líneas del texto, cada una con su negrita, unidas con el marcador de salto."""
    return salto.join(_negrita(linea.strip(), negrita) for linea in texto.split("\n") if linea.strip())


def _es_negrita(item) -> bool:
    return bool(getattr(getattr(item, "formatting", None), "bold", False))


def _descendientes(documento, nodo) -> list:
    salida, pila = [], list(getattr(nodo, "children", []))
    while pila:
        item = pila.pop(0).resolve(documento)
        salida.append(item)
        pila.extend(getattr(item, "children", []))
    return salida


def preparar(documento) -> None:
    """Deja el documento listo para markdown_docling (ver el docstring del módulo). Lo modifica."""
    from docling_core.types.doc import DocItemLabel, GroupLabel, ListItem, TableCell, TextItem

    borrar: list = []
    for tabla in documento.tables:
        celdas = []
        for celda in tabla.data.table_cells:
            negrita = False
            if (ref := getattr(celda, "ref", None)) is not None:
                grupo = ref.resolve(documento)
                textos = [d for d in _descendientes(documento, grupo) if isinstance(d, TextItem) and d.text.strip()]
                negrita = bool(textos) and all(_es_negrita(t) for t in textos)
                borrar.append(grupo)
                celda = TableCell(**celda.model_dump(exclude={"ref"}))
            celda.text = _lineas(celda.text, negrita, SALTO_CELDA)
            celdas.append(celda)
        tabla.data.table_cells = celdas
    if borrar:
        documento.delete_items(node_items=borrar)

    for grupo in list(documento.groups):
        if grupo.label != GroupLabel.INLINE:
            continue
        hijos = [h.resolve(documento) for h in grupo.children]
        textos = [h for h in hijos if isinstance(h, TextItem)]
        if not textos:
            continue
        unido = " ".join(t for t in (_lineas(h.text, _es_negrita(h), SALTO_LINEA) for h in textos) if t)
        primero = textos[0]
        primero.text = primero.orig = unido
        primero.formatting = None
        if len(textos) > 1:
            documento.delete_items(node_items=textos[1:])

    for item in documento.texts:
        if isinstance(item, ListItem) and not item.marker:
            # Docling deja sin marcador las viñetas y, a veces, un número que corta un párrafo.
            hermanos = [h.cref for h in item.parent.resolve(documento).children] if item.parent else []
            item.marker = f"{hermanos.index(item.self_ref) + 1}." if item.enumerated and item.self_ref in hermanos else "-"
        if not isinstance(item, TextItem) or (item.text and any(m in item.text for m in _MARCADORES)):
            continue  # ya preparado (un grupo en línea unido arriba)
        if item.label in (DocItemLabel.TITLE, DocItemLabel.SECTION_HEADER):
            item.text = " ".join(item.text.split())  # un título va en una sola línea, sin negrita
        else:
            item.text = _lineas(item.text, _es_negrita(item), SALTO_LINEA)


def _negrita_md(texto: str) -> str:
    return re.sub(f"{NEGRITA}(.*?){NEGRITA}", lambda m: f"**{m.group(1)}**" if m.group(1).strip() else m.group(1), texto).replace(NEGRITA, "")


def _saltos_md(markdown: str) -> str:
    """Cada SALTO_LINEA pasa a un salto duro; la línea que empieza ahí se escapa como cualquier línea
    (escapar_inicio), para que no se lea como título, lista o cita."""
    salida = []
    for linea in markdown.split("\n"):
        primera, *resto = linea.split(SALTO_LINEA)
        salida.append(primera + "".join("  \n" + escapar_inicio(r.strip()) for r in resto))
    return "\n".join(salida).replace(SALTO_CELDA, "<br>")


def convertir(documentos: list) -> markdown_docling.MarkdownDocling:
    """Como markdown_docling.convertir, sin las líneas de la página (el VLM no las da)."""
    for documento in documentos:
        preparar(documento)
    md = markdown_docling.convertir(documentos, {})
    texto = md.texto.replace(NEGRITA, "").replace(SALTO_LINEA, " ").replace(SALTO_CELDA, " ")
    return markdown_docling.MarkdownDocling(_saltos_md(_negrita_md(md.markdown)), texto, md.tablas, md.paginas)
