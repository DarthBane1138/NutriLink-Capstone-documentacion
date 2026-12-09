"""Algoritmo A: convierte un PDF con texto (tipo A) a Markdown, sin OCR.

Por página: palabras con posición, fuente y tamaño → líneas → tablas y párrafos → Markdown.

- Tablas con bordes: pdfplumber ubica la tabla y sus filas; las columnas salen de los bordes
  verticales agrupados (Word los dibuja desalineados) y una celda combinada se reconoce porque
  en esa fila falta el borde.
- Tablas sin bordes: las columnas son las franjas verticales sin texto en todas las filas; las
  filas se cortan en los bordes horizontales si los hay, y si no, una línea con la primera
  columna vacía, o más pegada que el interlineado de la tabla, continúa la fila anterior.
- Texto suelto: cada línea del PDF queda en su propia línea; los títulos (letra más grande) van
  con ##, y dos bloques lado a lado (un pie con dos columnas) salen uno después del otro.

Es fiel al documento: el texto se copia tal cual, sin corregir ni normalizar valores, unidades,
rangos ni marcas. Solo se escapan los caracteres que Markdown interpretaría, la negrita va entre
** y las líneas de una misma celda se unen con <br>.
"""

import re
import statistics
from collections import Counter
from dataclasses import dataclass, field

import pdfplumber
from pdfplumber.page import Page
from pdfplumber.table import Table

from procesador.config import Config
from procesador.markdown import escapar, escapar_inicio, tabla_gfm

# Ancho mínimo de una franja vacía entre columnas de una tabla sin bordes, en fracciones del
# tamaño de letra. Es menor que A_SEPARACION_COLUMNAS porque debe repetirse en todas las filas.
_RIO_MIN = 0.4
# ... y en múltiplos del espacio entre palabras de la tabla (en letra monoespaciada, un espacio
# ya es más ancho que _RIO_MIN).
_RIO_MIN_ESPACIOS = 1.5
# Proporción mínima de filas con texto en una columna nueva para aceptar su frontera.
_RIO_USO = 0.5
# Dos palabras con un hueco menor que esta fracción del tamaño de letra se unen sin espacio: son
# una misma palabra que se cortó por un cambio de tamaño.
_SIN_ESPACIO = 0.1
# Ancho mínimo (en tamaños de letra) de la franja vacía que separa dos bloques de texto lado a lado.
_BLOQUES_LADO_A_LADO = 2.0
# Un salto vertical mayor que este múltiplo del interlineado típico separa bloques.
_SALTO_BLOQUE = 1.6
# Tamaño relativo al cuerpo del texto desde el que una línea es un título.
_TITULO = 1.15
# Distancia máxima entre bordes verticales que marcan la misma frontera de columna.
_TOL_BORDES = 5.0
# Proporción mínima de pares de líneas separados por un borde para cortar filas por bordes.
_FILAS_POR_BORDES = 0.5
# En una tabla sin bordes, una línea más pegada que esta fracción del interlineado de la tabla
# continúa la fila anterior (una celda de dos líneas).
_CONTINUACION = 0.85
# Dos textos que chocan (una etiqueta en negrita que se monta sobre su valor) llegan del PDF como una
# sola palabra. Se cortan donde un carácter empieza antes de que termine el anterior, por más de esta
# fracción del tamaño de letra, y además cambia la negrita. El kerning traslapa letras hasta ~0,14 em,
# pero sin cambiar la negrita.
_CHOQUE = 0.05
# Traslape máximo en x, en tamaños de letra, entre dos palabras de una misma línea: el de un choque.
_TRASLAPE_LINEA = 0.25

_NEGRITA = re.compile(r"bold|black|heavy|semibold|demibold", re.IGNORECASE)


@dataclass(eq=False)
class Palabra:
    trozos: list[tuple[str, bool]]  # tramos de texto con su negrita, tal como vienen en el PDF
    x0: float
    x1: float
    top: float
    bottom: float
    tamano: float

    @property
    def texto(self) -> str:
        return "".join(t for t, _ in self.trozos)

    @property
    def centro_x(self) -> float:
        return (self.x0 + self.x1) / 2

    @property
    def centro_y(self) -> float:
        return (self.top + self.bottom) / 2


@dataclass(eq=False)
class Linea:
    palabras: list[Palabra]

    @property
    def top(self) -> float:
        return min(p.top for p in self.palabras)

    @property
    def bottom(self) -> float:
        return max(p.bottom for p in self.palabras)

    @property
    def x0(self) -> float:
        return self.palabras[0].x0

    @property
    def x1(self) -> float:
        return max(p.x1 for p in self.palabras)

    @property
    def centro_y(self) -> float:
        return statistics.fmean(p.centro_y for p in self.palabras)

    @property
    def tamano(self) -> float:
        return statistics.median(p.tamano for p in self.palabras)


@dataclass
class ResultadoA:
    markdown: str
    texto: str  # todo el texto emitido, para medir la legibilidad
    caracteres_pagina: int = 0  # caracteres visibles de las páginas (sin espacios ni texto rotado)
    caracteres_markdown: int = 0  # de esos, los que quedaron en el Markdown
    caracteres_rotados: int = 0  # texto rotado (marcas de agua), fuera del armado
    tablas: int = 0
    filas: int = 0
    filas_sucias: int = 0  # filas donde el texto no calza con las columnas


@dataclass
class _Estado:
    config: Config
    textos: list[str] = field(default_factory=list)
    caracteres_pagina: int = 0
    caracteres_markdown: int = 0
    caracteres_rotados: int = 0
    tablas: int = 0
    filas: int = 0
    filas_sucias: int = 0


@dataclass
class _Elemento:
    top: float
    markdown: str


# --- Texto -------------------------------------------------------------------------------


def _texto(palabras: list[Palabra], estado: _Estado, negrita: bool = True) -> str:
    """Une las palabras de una línea con un espacio y pone ** alrededor de la negrita."""
    piezas: list[tuple[str, str, bool]] = []  # (separador previo, texto escapado, negrita)
    for i, p in enumerate(palabras):
        estado.caracteres_markdown += len(p.texto)
        estado.textos.append(p.texto)
        pegada = i and p.x0 - palabras[i - 1].x1 < _SIN_ESPACIO * min(p.tamano, palabras[i - 1].tamano)
        for j, (texto, en_negrita) in enumerate(p.trozos):
            piezas.append((" " if i and j == 0 and not pegada else "", escapar(texto), en_negrita and negrita))

    salida = ""
    i = 0
    while i < len(piezas):
        j = i + 1
        while j < len(piezas) and piezas[j][2] == piezas[i][2]:
            j += 1
        grupo = piezas[i][1] + "".join(sep + txt for sep, txt, _ in piezas[i + 1 : j])
        salida += piezas[i][0] + (f"**{grupo}**" if piezas[i][2] else grupo)
        i = j
    return salida


# --- Palabras y líneas -------------------------------------------------------------------


def _es_negrita(caracter: dict) -> bool:
    return bool(_NEGRITA.search(caracter["fontname"]))


def _cortar_choques(caracteres: list[dict]) -> list[list[dict]]:
    """Separa los caracteres de una palabra donde dos textos chocan (ver _CHOQUE)."""
    grupos = [[caracteres[0]]]
    for a, b in zip(caracteres, caracteres[1:]):
        traslape = a["x1"] - b["x0"]
        if traslape > _CHOQUE * min(a["size"], b["size"]) and _es_negrita(a) != _es_negrita(b):
            grupos.append([b])
        else:
            grupos[-1].append(b)
    return grupos


def _palabras(pagina: Page) -> list[Palabra]:
    """Palabras separadas por los espacios del PDF, por huecos reales, por un cambio de tamaño de
    letra (un título pegado a un texto chico) o por un choque, con la negrita por carácter.

    No se corta por cambio de fuente: Word reparte una misma palabra en subconjuntos de fuente distintos.
    """
    palabras = []
    for w in pagina.extract_words(extra_attrs=["size"], return_chars=True):
        for caracteres in _cortar_choques(w["chars"]):
            trozos: list[tuple[str, bool]] = []
            for c in caracteres:
                negrita = _es_negrita(c)
                if trozos and trozos[-1][1] == negrita:
                    trozos[-1] = (trozos[-1][0] + c["text"], negrita)
                else:
                    trozos.append((c["text"], negrita))
            tamano = statistics.median(c["size"] for c in caracteres)
            x0, x1 = min(c["x0"] for c in caracteres), max(c["x1"] for c in caracteres)
            top, bottom = min(c["top"] for c in caracteres), max(c["bottom"] for c in caracteres)
            palabras.append(Palabra(trozos, x0, x1, top, bottom, tamano))
    return palabras


def _se_tapan(a: Palabra, b: Palabra) -> bool:
    """Dos palabras se tapan si se solapan en x más que el choque de dos textos (_TRASLAPE_LINEA)."""
    return min(a.x1, b.x1) - max(a.x0, b.x0) > _TRASLAPE_LINEA * min(a.tamano, b.tamano)


def _agrupar_lineas(palabras: list[Palabra]) -> list[Linea]:
    """Agrupa por línea de base: centros cercanos, tamaños parecidos y sin taparse en x."""
    lineas: list[Linea] = []
    for palabra in sorted(palabras, key=lambda p: (p.top, p.x0)):
        destino, mejor = None, None
        for linea in lineas[-6:]:
            menor = min(linea.tamano, palabra.tamano)
            distancia = abs(linea.centro_y - palabra.centro_y)
            if (
                distancia <= 0.4 * menor
                and max(linea.tamano, palabra.tamano) <= 1.3 * menor
                and not any(_se_tapan(p, palabra) for p in linea.palabras)
                and (mejor is None or distancia < mejor)
            ):
                destino, mejor = linea, distancia
        if destino is None:
            lineas.append(Linea([palabra]))
        else:
            destino.palabras.append(palabra)
    for linea in lineas:
        linea.palabras.sort(key=lambda p: p.x0)
    return sorted(lineas, key=lambda l: (l.top, l.x0))


def _segmentos(palabras: list[Palabra], factor: float, choques: bool = False) -> list[list[Palabra]]:
    """Corta una línea donde el hueco entre palabras es de al menos `factor` veces el tamaño de letra.
    Con `choques`, también donde una palabra empieza antes de que termine la anterior."""
    segmentos = [[palabras[0]]]
    for anterior, actual in zip(palabras, palabras[1:]):
        hueco = actual.x0 - anterior.x1
        if hueco >= factor * min(anterior.tamano, actual.tamano) or (choques and hueco < 0):
            segmentos.append([actual])
        else:
            segmentos[-1].append(actual)
    return segmentos


# --- Tablas: armado común ----------------------------------------------------------------


def _celda(lineas: list[list[Palabra]], estado: _Estado) -> str:
    return "<br>".join(_texto(sorted(ps, key=lambda p: p.x0), estado) for ps in lineas if ps)


def _filas_sucias(filas: list[list[list[list[Palabra]]]], factor: float) -> list[bool]:
    """Marca las filas con columnas que parecen fundidas.

    Un hueco grande (de al menos `factor` veces el tamaño de letra) dentro de una celda es sospechoso
    solo si otra fila tiene uno en la misma columna y a la misma altura horizontal: eso es una
    columna que no se separó. Un hueco aislado (un doble espacio, un margen) no cuenta.
    """
    huecos: list[list[tuple[int, float, float]]] = []  # por fila: (columna, x0, x1)
    for celdas in filas:
        de_la_fila = []
        for c, celda in enumerate(celdas):
            for palabras in celda:
                ordenadas = sorted(palabras, key=lambda p: p.x0)
                for a, b in zip(ordenadas, ordenadas[1:]):
                    if b.x0 - a.x1 >= factor * min(a.tamano, b.tamano):
                        de_la_fila.append((c, a.x1, b.x0))
        huecos.append(de_la_fila)

    def repetido(i: int, hueco: tuple[int, float, float]) -> bool:
        c, x0, x1 = hueco
        return any(
            j != i and otro_c == c and otro_x0 < x1 and x0 < otro_x1
            for j, otros in enumerate(huecos)
            for otro_c, otro_x0, otro_x1 in otros
        )

    return [any(repetido(i, h) for h in de_la_fila) for i, de_la_fila in enumerate(huecos)]


def _registrar_tabla(filas: list[list[str]], sucias: int, estado: _Estado) -> None:
    estado.tablas += 1
    estado.filas += len(filas)
    estado.filas_sucias += sucias


def _como_parrafo(lineas: list[Linea], estado: _Estado) -> str:
    return "  \n".join(escapar_inicio(_texto(l.palabras, estado)) for l in lineas)


# --- Tablas con bordes -------------------------------------------------------------------


def _tablas_con_bordes(pagina: Page) -> list[Table]:
    x0, top, x1, bottom = pagina.bbox
    area_pagina = (x1 - x0) * (bottom - top)
    tablas = []
    for tabla in pagina.find_tables({"vertical_strategy": "lines", "horizontal_strategy": "lines"}):
        tx0, ttop, tx1, tbottom = tabla.bbox
        if len(tabla.rows) < 2 or max(len(f.cells) for f in tabla.rows) < 2:
            continue
        if (tx1 - tx0) * (tbottom - ttop) > 0.9 * area_pagina:
            continue  # el marco de la página, no una tabla
        tablas.append(tabla)
    return tablas


def _dentro(palabra: Palabra, bbox: tuple[float, float, float, float]) -> bool:
    x0, top, x1, bottom = bbox
    return x0 - 1 <= palabra.centro_x <= x1 + 1 and top - 1 <= palabra.centro_y <= bottom + 1


def _agrupar_bordes(xs: list[float]) -> list[list[float]]:
    """Agrupa las x de los bordes verticales en zonas [x_min, x_max] de una misma frontera."""
    zonas: list[list[float]] = []
    for x in sorted(xs):
        if zonas and x - zonas[-1][1] <= _TOL_BORDES:
            zonas[-1][1] = x
        else:
            zonas.append([x, x])
    return zonas


def _tabla_con_bordes(
    pagina: Page, tabla: Table, palabras: list[Palabra], estado: _Estado
) -> _Elemento:
    tx0, ttop, tx1, tbottom = tabla.bbox
    bordes = [
        e
        for e in pagina.vertical_edges
        if tx0 - 2 <= e["x0"] <= tx1 + 2 and e["top"] < tbottom and e["bottom"] > ttop
    ]
    zonas = _agrupar_bordes([e["x0"] for e in bordes] + [tx0, tx1])

    # Columnas entre zonas; las que no reciben texto se funden con la frontera vecina.
    def columna_de(x: float, zs: list[list[float]]) -> int:
        medios = [(a + b) / 2 for a, b in zs]
        return max(0, min(len(zs) - 2, sum(1 for m in medios if m < x) - 1))

    usadas = {columna_de(p.centro_x, zonas) for p in palabras}
    fundidas: list[list[float]] = [zonas[0][:]]
    for i in range(1, len(zonas)):
        if i - 1 in usadas:
            fundidas.append(zonas[i][:])
        else:
            fundidas[-1][1] = zonas[i][1]
    if len(fundidas) - 1 < 2:
        return _Elemento(ttop, _como_parrafo(_agrupar_lineas(palabras), estado))
    zonas = fundidas
    n_columnas = len(zonas) - 1

    lineas = _agrupar_lineas(palabras)
    filas_lineas: list[list[Linea]] = [[] for _ in tabla.rows]
    for linea in lineas:
        centros = [((f.bbox[1] + f.bbox[3]) / 2, i) for i, f in enumerate(tabla.rows)]
        dentro = [i for i, f in enumerate(tabla.rows) if f.bbox[1] - 1 <= linea.centro_y <= f.bbox[3] + 1]
        i = dentro[0] if dentro else min(centros, key=lambda c: abs(c[0] - linea.centro_y))[1]
        filas_lineas[i].append(linea)
    if sum(1 for ls in filas_lineas if ls) < 2:
        return _Elemento(ttop, _como_parrafo(lineas, estado))  # una sola fila con texto: no es tabla

    filas_celdas: list[list[list[list[Palabra]]]] = []
    cruzadas: list[bool] = []
    for fila, lineas_fila in zip(tabla.rows, filas_lineas):
        if not lineas_fila:
            continue
        y = (fila.bbox[1] + fila.bbox[3]) / 2
        # Fronteras interiores con borde dibujado en esta fila; sin borde, las celdas están combinadas.
        presentes = [
            any(z[0] - 1 <= e["x0"] <= z[1] + 1 and e["top"] - 1 <= y <= e["bottom"] + 1 for e in bordes)
            for z in zonas[1:-1]
        ]
        celdas: list[list[list[Palabra]]] = [[] for _ in range(n_columnas)]
        sucia = False
        for linea in lineas_fila:
            por_columna: list[list[Palabra]] = [[] for _ in range(n_columnas)]
            for p in linea.palabras:
                por_columna[columna_de(p.centro_x, zonas)].append(p)
                cruza = any(
                    presente and p.x0 < z[0] - 1 and p.x1 > z[1] + 1 for presente, z in zip(presentes, zonas[1:-1])
                )
                sucia = sucia or cruza
            # Celdas combinadas: el texto va a la primera columna del tramo.
            destino = 0
            for c in range(n_columnas):
                if c > 0 and presentes[c - 1]:
                    destino = c
                if c != destino:
                    por_columna[destino].extend(por_columna[c])
                    por_columna[c] = []
            for c in range(n_columnas):
                celdas[c].append(por_columna[c])
        filas_celdas.append(celdas)
        cruzadas.append(sucia)

    fundidas = _filas_sucias(filas_celdas, estado.config.a_separacion_columnas)
    sucias = sum(a or b for a, b in zip(cruzadas, fundidas))
    filas = [[_celda(celda, estado) for celda in celdas] for celdas in filas_celdas]
    _registrar_tabla(filas, sucias, estado)
    return _Elemento(ttop, tabla_gfm(filas))


# --- Flujo: párrafos, títulos y tablas sin bordes ----------------------------------------


def _rios(lineas: list[Linea], factor: float) -> list[float]:
    """Fronteras de columna: mitades de las franjas verticales sin texto en ninguna de las líneas.

    La franja debe ser más ancha que un espacio entre palabras, y la columna que abre debe tener
    texto en al menos la mitad de las líneas.
    """
    tamano = statistics.median(l.tamano for l in lineas)
    espacios = [
        b.x0 - a.x1
        for l in lineas
        for a, b in zip(l.palabras, l.palabras[1:])
        if 0 < b.x0 - a.x1 < factor * min(a.tamano, b.tamano)
    ]
    ancho_min = max(_RIO_MIN * tamano, _RIO_MIN_ESPACIOS * statistics.median(espacios) if espacios else 0)

    intervalos = sorted((p.x0, p.x1) for l in lineas for p in l.palabras)
    candidatas = []
    fin = intervalos[0][1]
    for x0, x1 in intervalos[1:]:
        if x0 - fin >= ancho_min:
            candidatas.append((fin + x0) / 2)
        fin = max(fin, x1)

    fronteras: list[float] = []
    for k, frontera in enumerate(candidatas):
        siguiente = candidatas[k + 1] if k + 1 < len(candidatas) else float("inf")
        con_texto = sum(any(frontera < p.centro_x < siguiente for p in l.palabras) for l in lineas)
        if con_texto >= _RIO_USO * len(lineas):
            fronteras.append(frontera)
    return fronteras


def _columna(x: float, fronteras: list[float]) -> int:
    return sum(1 for f in fronteras if f < x)


def _separada_por_borde(a: Linea, b: Linea, bordes: list[dict], x0: float, x1: float) -> bool:
    return any(a.centro_y < e["top"] < b.centro_y and e["x0"] < x1 and e["x1"] > x0 for e in bordes)


def _tabla_sin_bordes(
    lineas: list[Linea], fronteras: list[float], guias: set[int], pagina: Page, estado: _Estado
) -> _Elemento:
    """`guias` son los id de las líneas que definieron las columnas; las demás (una celda que abarca
    varias columnas, una segunda línea) se ubican por el comienzo de cada tramo de texto."""
    factor = estado.config.a_separacion_columnas
    n_columnas = len(fronteras) + 1
    x0 = min(l.x0 for l in lineas)
    x1 = max(l.x1 for l in lineas)
    bordes = pagina.horizontal_edges
    pares = list(zip(lineas, lineas[1:]))
    separados = [_separada_por_borde(a, b, bordes, x0, x1) for a, b in pares]
    por_bordes = bool(pares) and sum(separados) >= _FILAS_POR_BORDES * len(pares)
    interlineado = statistics.median(b.top - a.top for a, b in pares) if pares else 0

    filas_celdas: list[list[list[list[Palabra]]]] = []
    for i, linea in enumerate(lineas):
        por_columna: list[list[Palabra]] = [[] for _ in range(n_columnas)]
        if id(linea) in guias:
            for p in linea.palabras:
                por_columna[_columna(p.centro_x, fronteras)].append(p)
        else:
            # Un choque también corta el tramo: el valor sobre el que se monta una etiqueta va a la
            # columna donde empieza. Esa línea no sirve de guía, porque no deja franja vacía.
            for segmento in _segmentos(linea.palabras, factor, choques=True):
                por_columna[_columna(segmento[0].x0, fronteras)].extend(segmento)
        if por_bordes:
            nueva = i == 0 or separados[i - 1]
        else:
            # Continúa la fila anterior si la primera columna viene vacía o si la línea va más pegada.
            pegada = i > 0 and linea.top - lineas[i - 1].top < _CONTINUACION * interlineado
            nueva = i == 0 or (bool(por_columna[0]) and not pegada)
        if nueva:
            filas_celdas.append([[] for _ in range(n_columnas)])
        for c in range(n_columnas):
            filas_celdas[-1][c].append(por_columna[c])

    if len(filas_celdas) < 2:
        return _Elemento(lineas[0].top, _como_parrafo(lineas, estado))  # una sola fila: no es tabla
    sucias = sum(_filas_sucias(filas_celdas, factor))
    filas = [[_celda(celda, estado) for celda in celdas] for celdas in filas_celdas]
    _registrar_tabla(filas, sucias, estado)
    return _Elemento(lineas[0].top, tabla_gfm(filas))


def _armar_tramo(lineas: list[Linea], pagina: Page, estado: _Estado) -> list[_Elemento | Linea]:
    """Dentro de un tramo sin saltos grandes, separa la tabla sin bordes (si hay) de las líneas sueltas."""
    factor = estado.config.a_separacion_columnas
    multiples = [i for i, l in enumerate(lineas) if len(_segmentos(l.palabras, factor)) > 1]
    if len(multiples) < 2:
        return list(lineas)
    primera, ultima = multiples[0], multiples[-1]
    # Las columnas salen de las líneas con la cantidad de tramos más común; una fila con menos
    # tramos puede tener una celda que abarca varias columnas y taparía la separación.
    tramos = {i: len(_segmentos(lineas[i].palabras, factor)) for i in multiples}
    moda = max(Counter(tramos.values()).items(), key=lambda par: (par[1], par[0]))[0]
    guias = [i for i in multiples if tramos[i] == moda]
    if len(guias) < 2:
        guias = multiples
    fronteras = _rios([lineas[i] for i in guias], factor)
    if not fronteras:
        return list(lineas)

    def calza(linea: Linea) -> bool:
        return _columna(linea.x0, fronteras) == _columna(linea.x1, fronteras)

    # Una línea suelta entre filas de la tabla queda dentro si cabe en una columna (un subtítulo,
    # la segunda línea de una celda); si no, corta la tabla en dos.
    for k in range(primera + 1, ultima):
        if k not in multiples and not calza(lineas[k]):
            return _armar_tramo(lineas[:k], pagina, estado) + [lineas[k]] + _armar_tramo(lineas[k + 1 :], pagina, estado)

    # Después de la última fila siguen dentro las líneas que continúan una celda: caben en una
    # columna que no es la primera, o vienen más pegadas que el interlineado de la tabla.
    pasos = [b.top - a.top for a, b in zip(lineas[primera:ultima], lineas[primera + 1 : ultima + 1])]
    interlineado = statistics.median(pasos) if pasos else 0
    fin = ultima + 1
    while fin < len(lineas) and calza(lineas[fin]) and (
        _columna(lineas[fin].x0, fronteras) > 0
        or lineas[fin].top - lineas[fin - 1].top < _CONTINUACION * interlineado
    ):
        fin += 1

    tabla = _tabla_sin_bordes(lineas[primera:fin], fronteras, {id(lineas[i]) for i in guias}, pagina, estado)
    return list(lineas[:primera]) + [tabla] + list(lineas[fin:])


def _lado_a_lado(lineas: list[Linea], cuerpo: float) -> list[list[Linea]]:
    """Separa líneas sueltas en bloques lado a lado (un pie con dos columnas, por ejemplo) si una
    franja vertical ancha queda vacía en todas; si no, las deja en un solo bloque."""
    intervalos = sorted((p.x0, p.x1) for l in lineas for p in l.palabras)
    fin = intervalos[0][1]
    for x0, x1 in intervalos[1:]:
        if x0 - fin >= _BLOQUES_LADO_A_LADO * cuerpo:
            corte = (fin + x0) / 2
            izquierda = [Linea([p for p in l.palabras if p.x1 <= corte]) for l in lineas]
            derecha = [Linea([p for p in l.palabras if p.x0 >= corte]) for l in lineas]
            return _lado_a_lado([l for l in izquierda if l.palabras], cuerpo) + _lado_a_lado(
                [l for l in derecha if l.palabras], cuerpo
            )
        fin = max(fin, x1)
    return [lineas]


def _flujo(lineas: list[Linea], pagina: Page, cuerpo: float, estado: _Estado) -> list[_Elemento]:
    if not lineas:
        return []
    saltos = [b.top - a.top for a, b in zip(lineas, lineas[1:]) if 0.5 * cuerpo < b.top - a.top < 3 * cuerpo]
    interlineado = statistics.median(saltos) if saltos else 1.2 * cuerpo

    def es_titulo(linea: Linea) -> bool:
        return all(p.tamano >= _TITULO * cuerpo for p in linea.palabras)

    # Tramos: grupos de líneas sin saltos grandes; los títulos van aparte.
    tramos: list[list[Linea]] = []
    elementos: list[_Elemento] = []
    for i, linea in enumerate(lineas):
        if es_titulo(linea):
            elementos.append(_Elemento(linea.top, "## " + escapar_inicio(_texto(linea.palabras, estado, negrita=False))))
            tramos.append([])
            continue
        if not tramos or not tramos[-1] or linea.top - tramos[-1][-1].top > _SALTO_BLOQUE * interlineado:
            tramos.append([])
        tramos[-1].append(linea)

    for tramo in tramos:
        if not tramo:
            continue
        # Las líneas sueltas seguidas forman un párrafo; cada línea del PDF queda en su propia línea.
        pendientes: list[Linea] = []
        for item in _armar_tramo(tramo, pagina, estado) + [None]:
            if isinstance(item, Linea):
                pendientes.append(item)
                continue
            if pendientes:
                for k, bloque in enumerate(_lado_a_lado(pendientes, cuerpo)):
                    # Mismo top para que los bloques de un grupo queden juntos y en orden.
                    elementos.append(_Elemento(pendientes[0].top + k * 1e-3, _como_parrafo(bloque, estado)))
                pendientes = []
            if item is not None:
                elementos.append(item)
    return elementos


# --- Página y documento ------------------------------------------------------------------


def _rotado(caracter: dict) -> bool:
    """Texto girado (una marca de agua, por ejemplo). La cursiva inclina sin girar: no cuenta."""
    a, b, _, d, _, _ = caracter["matrix"]
    return not caracter.get("upright", True) or abs(b) > 0.05 * max(abs(a), abs(d), 1e-9)


def _convertir_pagina(pagina: Page, estado: _Estado) -> str:
    pagina = pagina.dedupe_chars()
    # El texto rotado queda fuera del armado; solo se cuenta.
    estado.caracteres_rotados += sum(len(c["text"]) for c in pagina.chars if c["text"].strip() and _rotado(c))
    pagina = pagina.filter(lambda o: not (o.get("object_type") == "char" and _rotado(o)))
    estado.caracteres_pagina += sum(len(c["text"]) for c in pagina.chars if c["text"].strip())
    palabras = _palabras(pagina)
    if not palabras:
        return ""
    cuerpo = statistics.median(p.tamano for p in palabras for _ in p.texto)

    elementos: list[_Elemento] = []
    libres = palabras
    for tabla in _tablas_con_bordes(pagina):
        dentro = [p for p in libres if _dentro(p, tabla.bbox)]
        if dentro:
            ids = {id(p) for p in dentro}
            libres = [p for p in libres if id(p) not in ids]
            elementos.append(_tabla_con_bordes(pagina, tabla, dentro, estado))
    elementos += _flujo(_agrupar_lineas(libres), pagina, cuerpo, estado)
    elementos.sort(key=lambda e: e.top)
    return "\n\n".join(e.markdown for e in elementos if e.markdown)


def convertir(pdf: pdfplumber.PDF, config: Config) -> ResultadoA:
    estado = _Estado(config)
    paginas = [_convertir_pagina(p, estado) for p in pdf.pages]
    markdown = "\n\n---\n\n".join(md for md in paginas if md)
    return ResultadoA(
        markdown=markdown + "\n" if markdown else "",
        texto=" ".join(estado.textos),
        caracteres_pagina=estado.caracteres_pagina,
        caracteres_markdown=estado.caracteres_markdown,
        caracteres_rotados=estado.caracteres_rotados,
        tablas=estado.tablas,
        filas=estado.filas,
        filas_sucias=estado.filas_sucias,
    )
