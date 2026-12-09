"""Reparación de la respuesta de granite-docling (DocTags) antes de que Docling la lea.

granite-docling a veces escribe cosas que el lector de DocTags de Docling (docling_core) no entiende, y
ese lector descarta en silencio lo que no reconoce: un examen bien leído terminaba como «sin texto» o
«no parece examen» (subpaso 2 del Paso 10). Se reparan tres casos, sin cambiar el texto leído:

- Coordenadas: en una foto inclinada el modelo escribe las esquinas de una caja girada (<rec_N>, 8
  valores) y a veces las deja mal formadas (loc_53>, sin el «<»). Se cambian por las 4 <loc_N> del
  rectángulo que contiene la caja.
- Signo «<» del examen («< 200», «< 0,5»): el lector lo toma como el inicio de una etiqueta y junta
  la celda con la fila siguiente. Se reemplaza por un carácter de uso privado antes de leer, y
  restaurar() lo devuelve en el documento.
- Respuesta cortada (por un bucle o por el tope de tokens): se quitan las filas o bloques repetidos
  del final, se corta en el último elemento completo y se cierran las etiquetas abiertas.
"""

import re

# Reemplaza al «<» del texto mientras Docling lee el DocTags: un carácter de uso privado que ni Docling ni
# transformers usan (el lector de HTML de Docling ya usa U+E000 para los <br>).
SIGNO_MENOR = ""

# Una etiqueta DocTags: <doctag>, </otsl>, <fcel>, <section_header_level_1>, <loc_12>…
_ETIQUETA = re.compile(r"</?[a-z][a-z0-9_]*>")
_COORDENADAS = re.compile(r"(?:<?(?:loc|rec)_\d+>)+")
_NUMERO = re.compile(r"\d+")
_APERTURA_CON_COORDENADAS = re.compile(r"(<[a-z][a-z0-9_]*>)((?:<?(?:loc|rec)_\d+>)+)")
# Etiquetas que no abren un elemento: celdas de tabla, saltos de fila y coordenadas.
_SIN_CIERRE = re.compile(r"<(?:[a-z]cel|nl|ched|rhed|srow|loc_\d+)>")
_FIN_DE_ELEMENTO = re.compile(r"</[a-z][a-z0-9_]*>|<nl>")
_APERTURAS_AL_INICIO = re.compile(r"^(?:\s*<(?!(?:[a-z]cel|nl|ched|rhed|srow)>)[a-z][a-z0-9_]*>)+")
_ESCALA = 500  # granite-docling da las coordenadas de 0 a 500


def _caja(coordenadas: str) -> str:
    """Las 4 <loc_N> del rectángulo que contiene los puntos (x, y) de `coordenadas`. Con 4 valores son
    izquierda, arriba, derecha y abajo, y quedan iguales."""
    n = [min(int(v), _ESCALA) for v in _NUMERO.findall(coordenadas)]
    if len(n) < 4:
        n = [0, 0, _ESCALA, _ESCALA]
    xs, ys = n[0 : len(n) // 2 * 2 : 2], n[1 : len(n) // 2 * 2 : 2]
    return "".join(f"<loc_{v}>" for v in (min(xs), min(ys), max(xs), max(ys)))


def _proteger_menor(texto: str) -> str:
    """Reemplaza cada «<» que no abre una etiqueta."""
    partes, inicio = [], 0
    for i in (m.start() for m in re.finditer("<", texto)):
        if not _ETIQUETA.match(texto, i):
            partes += [texto[inicio:i], SIGNO_MENOR]
            inicio = i + 1
    return "".join(partes) + texto[inicio:]


def _sin_repeticiones_al_final(texto: str) -> str:
    """Quita del final los elementos (filas o bloques) que repiten al anterior, sin contar las
    coordenadas: el bucle que cortó la generación."""
    cortes = [m.end() for m in _FIN_DE_ELEMENTO.finditer(texto)]
    elementos = [texto[a:b] for a, b in zip([0, *cortes], cortes)]
    # Sin coordenadas ni las aperturas del comienzo: la primera repetición arrastra el <doctag> o el
    # <otsl> que la antecede.
    clave = lambda e: _APERTURAS_AL_INICIO.sub("", _COORDENADAS.sub("", e)).strip()  # noqa: E731
    # Las filas sin texto (celdas vacías) se repiten de verdad en una tabla con huecos: no se quitan.
    while len(elementos) >= 2 and clave(elementos[-1]) == clave(elementos[-2]) and _ETIQUETA.sub("", clave(elementos[-1])).strip():
        elementos.pop()
    return "".join(elementos)


def _cerrar(texto: str) -> str:
    """Cierra, en orden, las etiquetas que quedaron abiertas."""
    abiertas: list[str] = []
    for m in _ETIQUETA.finditer(texto):
        etiqueta = m.group()
        if _SIN_CIERRE.fullmatch(etiqueta):
            continue
        if etiqueta.startswith("</"):
            nombre = etiqueta[2:-1]
            if nombre in abiertas:
                while abiertas and abiertas.pop() != nombre:
                    pass
        else:
            abiertas.append(etiqueta[1:-1])
    return texto + "".join(f"</{nombre}>" for nombre in reversed(abiertas))


def reparar(texto: str) -> str:
    """La respuesta del modelo, lista para el lector de DocTags de Docling."""
    texto = _APERTURA_CON_COORDENADAS.sub(lambda m: m.group(1) + _caja(m.group(2)), texto)
    # Coordenadas sueltas dentro del texto (restos mal formados): no son del examen.
    partes = re.split(r"(<[a-z][a-z0-9_]*>(?:<loc_\d+>){4})", texto)
    texto = "".join(p if i % 2 else _COORDENADAS.sub("", p) for i, p in enumerate(partes))
    texto = _proteger_menor(texto)
    if "</doctag>" not in texto:
        fin = max((m.end() for m in _FIN_DE_ELEMENTO.finditer(texto)), default=0)
        texto = _cerrar(_sin_repeticiones_al_final(texto[:fin]))
    return texto


def restaurar(documento) -> None:
    """Devuelve el «<» del examen a los textos y las celdas del documento leído."""
    for item in documento.texts:
        item.text = item.text.replace(SIGNO_MENOR, "<")
        item.orig = item.orig.replace(SIGNO_MENOR, "<")
    for tabla in documento.tables:
        for celda in tabla.data.table_cells:
            celda.text = celda.text.replace(SIGNO_MENOR, "<")
