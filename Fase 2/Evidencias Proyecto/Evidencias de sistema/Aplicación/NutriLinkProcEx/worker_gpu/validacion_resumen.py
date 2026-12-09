"""La validación del resumen de un examen (Paso 12 de ../propuesta-resumen-llm.md): la v3, fijada con la
medición del Paso 12.1 (nota de traspaso del 12.1, sección 5). La usa el worker antes de devolver un
resumen; scripts/resumen_llm.py arma con estas mismas reglas la v1 y la v2 de la medición.

- Lee del propio Markdown lo que hace falta para revisar el resumen: los números, las tablas (parámetro,
  resultado, unidad, referencia), los rangos de referencia (el del sexo del paciente; con categorías, el
  normal), las marcas del laboratorio y los datos que identifican al paciente.
- validar() aplica las diez reglas y devuelve las fallas con su motivo. Lista vacía: el resumen pasa.
- validar_v4() es la validación del resumen en puntos con etiqueta (Paso 12.6), la que usa el worker
  desde el 22-10-2026 (worker_gpu/resumen.VERSION_PROMPT).
- Los motivos nunca traen el nombre, el RUT ni la fecha de nacimiento del paciente: vuelven al modelo en
  el reintento y van en el mensaje de la falla. Sí pueden nombrar parámetros y valores del examen.
"""

import html
import re
import unicodedata
from collections import Counter
from dataclasses import dataclass, field
from decimal import Decimal, InvalidOperation

# El largo del resumen, en caracteres: len() de Python, que cuenta igual que la API y la base. Desde la v3
# basta una línea: un resumen correcto de un solo valor tiene unos 50 caracteres («Glucosa en ayuno 112
# mg/dL, sobre el rango (70 - 99).»). El mínimo solo descarta una respuesta vacía o cortada.
MINIMO = 40
MAXIMO = 1000
# v4 (Paso 12.6): un punto por valor, con su etiqueta, más la introducción y la conclusión. El perfil de
# Mapocho, con 10 valores, ocupa ~930 caracteres; uno de orina, con 11 puntos y el comentario del
# laboratorio, pasa de 1000. La base lo acepta desde la migración 06 (20-10-2026) y la API desde el 22-10:
# len() cuenta igual que las dos, y un salto de línea «\n» cuenta 1 (worker_gpu/resumen.py no deja «\r\n»).
MAXIMO_V4 = 1500

# --- Texto normalizado y números ------------------------------------------------------------------


def normalizar(texto: str) -> str:
    """Para comparar palabras: Unicode NFKC, minúsculas y sin tildes («Muñoz» → «munoz»)."""
    t = unicodedata.normalize("NFKD", unicodedata.normalize("NFKC", texto).casefold())
    return "".join(c for c in t if not unicodedata.combining(c))


_NUMERO = re.compile(r"\d+(?:[.,]\d+)*")
# La potencia de diez de una unidad («x10⁶/µL», «10^3/uL», «x10^³») no es un valor: la lectura de una foto
# la cambia a menudo (x10⁹) y un resumen puede escribirla de otra forma (x10^6).
_SUPERINDICES = "⁰¹²³⁴⁵⁶⁷⁸⁹"
_POTENCIA = re.compile(rf"(?:[x×]\s*)?10\s*(?:\^\s*[\d{_SUPERINDICES}]+|[{_SUPERINDICES}]+)|[x×]\s*10(?![\d{_SUPERINDICES}^.,])")


def numeros(texto: str) -> list[str]:
    """Los números del texto, sin las potencias de diez de las unidades y con Unicode NFKC."""
    return _NUMERO.findall(unicodedata.normalize("NFKC", _POTENCIA.sub(" ", texto)))


def valor(numero: str) -> Decimal | None:
    """El valor de un número escrito con coma o punto decimal («4,12» = «4.12», «11» = «11,0»). Con más
    de un separador son grupos de miles o un RUT («9.871.264»): se juntan los dígitos."""
    t = numero.replace(",", ".")
    if t.count(".") > 1:
        t = t.replace(".", "")
    try:
        return Decimal(t)
    except InvalidOperation:
        return None


def valores(texto: str) -> set[Decimal]:
    return {v for n in numeros(texto) if (v := valor(n)) is not None}


def numeros_ajenos(resumen: str, markdown: str) -> list[str]:
    """Los números del resumen que no están en el Markdown (regla 2 de la validación)."""
    presentes = valores(markdown)
    return [n for n in numeros(resumen) if valor(n) not in presentes]


# --- Tablas del Markdown ----------------------------------------------------------------------------


def _partir(linea: str) -> list[str]:
    """Las celdas de una fila de tabla. Una barra escapada («\\|») es texto de la celda."""
    celdas = re.split(r"(?<!\\)\|", linea.strip())
    if celdas and not celdas[0].strip():
        celdas = celdas[1:]
    if celdas and not celdas[-1].strip():
        celdas = celdas[:-1]
    return [c.strip() for c in celdas]


def limpiar_celda(celda: str) -> str:
    """El texto de una celda (o de una línea) sin negrita ni escapes, con «<br>» como salto de línea. Con
    Unicode NFC y no NFKC: «x10⁶» sigue siendo una potencia de diez (ver numeros)."""
    t = re.sub(r"<br\s*/?>", "\n", celda, flags=re.I).replace("**", "")
    t = re.sub(r"\\(.)", r"\1", t)
    return unicodedata.normalize("NFC", html.unescape(t)).strip()


_ROLES = {
    "examen": ("examen", "parametro", "analisis", "prueba", "determinacion"),
    "resultado": ("resultado",),
    "unidad": ("unidad",),
    "referencia": ("referencia", "rango"),
}
_LETRA_MARCA = re.compile(r"(?<![A-Za-z])([HL])\s?(?=\d)")  # «H112», «L 24,3»


def _roles(encabezado: list[str]) -> dict[str, int]:
    """Qué columna es el examen, el resultado, la unidad y la referencia, según el encabezado."""
    roles: dict[str, int] = {}
    for i, celda in enumerate(encabezado):
        t = normalizar(limpiar_celda(celda))
        for rol, claves in _ROLES.items():
            if rol not in roles and any(c in t for c in claves):
                roles[rol] = i
                break
    return roles


@dataclass(frozen=True)
class Fila:
    """Una fila de tabla del Markdown, sin la de guiones ni el encabezado de su tabla."""

    linea: int  # índice de su línea en el Markdown
    crudas: tuple[str, ...]  # las celdas tal como vienen
    celdas: tuple[str, ...]  # limpias
    roles: dict = field(default_factory=dict)  # rol → columna, según el encabezado de su tabla

    def _celda(self, rol: str) -> str:
        i = self.roles.get(rol)
        return self.celdas[i] if i is not None and i < len(self.celdas) else ""

    @property
    def i_examen(self) -> int:
        return self.roles.get("examen", 0)

    @property
    def parametro(self) -> str:
        nombre = self.celdas[self.i_examen] if self.i_examen < len(self.celdas) else ""
        return re.sub(r"\s*\(\*\)", "", nombre).replace("\n", " ").strip()

    @property
    def resultado(self) -> str:
        return self._celda("resultado").replace("\n", " ")

    @property
    def unidad(self) -> str:
        return self._celda("unidad").replace("\n", " ")

    @property
    def referencia(self) -> str:
        return self._celda("referencia")

    @property
    def marcas(self) -> frozenset[str]:
        """Las marcas del laboratorio: *, ↑, ↓, H, L o el resultado entero en negrita."""
        if "resultado" in self.roles:
            indices = [self.roles["resultado"]]
        else:
            indices = [i for i in range(len(self.celdas)) if i not in (self.i_examen, self.roles.get("referencia"))]
        marcas: set[str] = set()
        for i in indices:
            if i >= len(self.celdas):
                continue
            limpia = self.celdas[i]
            marcas |= {m for m in ("*", "↑", "↓") if m in limpia}
            marcas |= set(_LETRA_MARCA.findall(limpia))
            if re.fullmatch(r"\*\*(?!\s).*\S\*\*", self.crudas[i].strip()):
                marcas.add("negrita")
        if self.i_examen < len(self.celdas) and "(*)" in self.celdas[self.i_examen]:
            marcas.add("*")
        return frozenset(marcas)


def filas(markdown: str) -> list[Fila]:
    """Las filas de todas las tablas. La primera fila de cada tabla es su encabezado; una fila igual al
    encabezado (Docling lo repite dentro de la tabla) tampoco cuenta."""
    salida: list[Fila] = []
    encabezado: list[str] | None = None
    roles: dict[str, int] = {}
    for n, linea in enumerate(markdown.splitlines()):
        if not linea.lstrip().startswith("|"):
            encabezado = None
            continue
        crudas = _partir(linea)
        if crudas and all(re.fullmatch(r":?-{3,}:?", c) for c in crudas):
            continue
        limpias = tuple(limpiar_celda(c) for c in crudas)
        if encabezado is None:
            encabezado = [normalizar(c) for c in limpias]
            roles = _roles(crudas)
            continue
        if [normalizar(c) for c in limpias] == encabezado:
            continue
        salida.append(Fila(n, tuple(crudas), limpias, dict(roles)))
    return salida


def filas_de_resultados(markdown: str) -> list[Fila]:
    """Las filas de las tablas con una columna «Resultado», sin las de sección (sin resultado)."""
    return [f for f in filas(markdown) if "resultado" in f.roles and f.resultado]


# --- Rangos de referencia ---------------------------------------------------------------------------


@dataclass(frozen=True)
class Rango:
    minimo: Decimal | None = None
    maximo: Decimal | None = None
    incluye_minimo: bool = True
    incluye_maximo: bool = True


SEXOS = {"mujer": "F", "mujeres": "F", "femenino": "F", "hombre": "M", "hombres": "M", "masculino": "M"}
# Con categorías («Deseable: < 200», «Límite alto: 200 - 239»), el rango es el de la categoría normal.
_NORMALES = ("deseable", "normal", "optimo", "suficiente", "referencia", "adulto")
_ETIQUETA = re.compile(r"^\s*([^\W\d_][^:\d]{0,30}?)\s*:\s*(.*)$", re.S)
_INTERVALO = re.compile(r"(\d+(?:[.,]\d+)?)\s*(?:-|–|—|\ba\b)\s*(\d+(?:[.,]\d+)?)")
_MENOR = re.compile(r"(<|≤|\bmenor (?:a|que)\b|\bhasta\b)\s*(\d+(?:[.,]\d+)?)", re.I)
_MAYOR = re.compile(r"(>|≥|\bmayor (?:a|que)\b)\s*(\d+(?:[.,]\d+)?)", re.I)


def _intervalo(texto: str) -> Rango | None:
    if m := _INTERVALO.search(texto):
        return Rango(valor(m[1]), valor(m[2]))
    if m := _MENOR.search(texto):
        return Rango(maximo=valor(m[2]), incluye_maximo=m[1] == "≤" or m[1].lower() == "hasta")
    if m := _MAYOR.search(texto):
        return Rango(minimo=valor(m[2]), incluye_minimo=m[1] == "≥")
    return None


def rango(referencia: str, sexo: str | None) -> Rango | None:
    """El rango de una referencia limpia (limpiar_celda: las opciones, una por línea). Con opciones por
    sexo, la del paciente (None si no se sabe); con categorías, la normal o la primera. None si no se
    puede leer, como en «Negativo» o «—»."""
    opciones = []
    for linea in referencia.split("\n"):
        if not linea.strip():
            continue
        m = _ETIQUETA.match(linea)
        opciones.append((normalizar(m[1]).strip() if m else "", m[2] if m else linea))
    if not opciones:
        return None
    por_sexo = [(e, t) for e, t in opciones if e in SEXOS]
    if por_sexo:
        elegidas = [t for e, t in por_sexo if SEXOS[e] == sexo]
        return _intervalo(elegidas[0]) if elegidas else None
    normales = [t for e, t in opciones if any(e.startswith(n) for n in _NORMALES)]
    return _intervalo(normales[0] if normales else opciones[0][1])


def referencia_del_paciente(referencia: str, sexo: str | None) -> str:
    """La referencia como va en un punto del resumen v4, elegida como en rango(): con opciones por sexo, la
    del paciente («rango para mujeres 12,0 - 16,0»); con categorías, la normal («deseable < 200»); si no,
    entera y en una línea («rango 70 - 99»). Vacía si el examen no trae referencia."""
    opciones = []
    for linea in referencia.split("\n"):
        if linea.strip():
            m = _ETIQUETA.match(linea)
            opciones.append((m[1].strip(), m[2].strip()) if m else ("", linea.strip()))
    if not opciones:
        return ""
    por_sexo = [(e, t) for e, t in opciones if normalizar(e) in SEXOS]
    elegidas = [(e, t) for e, t in por_sexo if SEXOS[normalizar(e)] == sexo]
    if elegidas:
        return f"rango para {elegidas[0][0].lower()} {elegidas[0][1]}"
    normales = [(e, t) for e, t in opciones if not por_sexo and any(normalizar(e).startswith(n) for n in _NORMALES)]
    if normales:
        return f"{normales[0][0].lower()} {normales[0][1]}"
    return "rango " + " · ".join(f"{e}: {t}" if e else t for e, t in opciones)


_VALOR_RESULTADO = re.compile(r"([<>≤≥])?\s*(\d+(?:[.,]\d+)?)")


def valor_resultado(resultado: str) -> tuple[Decimal | None, str]:
    """El primer número de un resultado y el signo que lo antecede («< 0,5» → 0.5, «<»)."""
    m = _VALOR_RESULTADO.search(resultado)
    return (valor(m[2]), m[1] or "") if m else (None, "")


def clasificar(v: Decimal, signo: str, r: Rango) -> str:
    """sobre, bajo o dentro. Un resultado «< x» o «> x» no se da por fuera en el lado de su signo."""
    if r.maximo is not None and signo != "<" and (v > r.maximo or (v == r.maximo and not r.incluye_maximo)):
        return "sobre"
    if r.minimo is not None and signo != ">" and (v < r.minimo or (v == r.minimo and not r.incluye_minimo)):
        return "bajo"
    return "dentro"


def cualitativo_igual(resultado: str, referencia: str) -> bool:
    """Si un resultado sin número dice lo mismo que la referencia («Negativo» y «Negativo (< 30 mg/dL)»)."""
    a = " ".join(re.findall(r"[a-z]+", normalizar(resultado)))
    b = " ".join(re.findall(r"[a-z]+", normalizar(referencia)))
    return bool(a) and bool(b) and (a in b or b in a)


_SEXO = re.compile(r"sexo\W*(?:\d+\s*anos?\W*)?(femenino|masculino)\b")
_SEXO_VALOR = {"femenino": "F", "masculino": "M"}


def sexo(markdown: str) -> str | None:
    """F o M, según el «Sexo» del examen; None si no lo trae."""
    for v in valores_de_etiqueta(markdown, r"sexo"):
        if m := re.search(r"\b(femenino|masculino)\b", v):
            return _SEXO_VALOR[m[1]]
    m = _SEXO.search(normalizar(limpiar_celda(markdown.replace("|", " "))))
    return _SEXO_VALOR[m[1]] if m else None


# --- Lo que informa el propio examen ----------------------------------------------------------------

# Otros nombres con que un resumen puede nombrar un parámetro. Se suman a los que salen del propio nombre
# (sin paréntesis, la sigla entre paréntesis, las partes con «/»).
_SINONIMOS = {
    "hemoglobina glicosilada": ["hba1c"],
    "hba1c": ["hemoglobina glicosilada"],
    "nitrogeno ureico": ["bun"],
    "vfg estimada": ["vfg", "filtracion glomerular"],
    "recuento de globulos rojos": ["globulos rojos", "eritrocitos"],
    "recuento de eritrocitos": ["eritrocitos", "globulos rojos"],
    "velocidad de sedimentacion": ["sedimentacion"],
    "gpt": ["alt"],
    "got": ["ast"],
    "colesterol ldl": ["ldl"],
    "colesterol hdl": ["hdl"],
    "colesterol no-hdl": ["no-hdl", "no hdl"],
    "vitamina d": ["25-oh"],
    "anticuerpos anti-tpo": ["anti-tpo", "antitpo"],
    "gamma glutamil transferasa": ["ggt"],
    "hematies": ["globulos rojos"],
    "esterasa leucocitaria": ["esterasa"],
    "sangre oculta": ["sangre"],
    "indice ct / hdl": ["indice ct/hdl", "ct/hdl"],
    "indice colesterol total / hdl": ["colesterol total/hdl"],
    "glucosa en ayuno": ["glucosa"],
    "insulina basal": ["insulina"],
}
_NO_SIGLA = {"ayuno", "calculado", "calculada", "complementario"}


def alias(parametro: str) -> list[str]:
    """Los nombres, normalizados, con que un resumen puede nombrar el parámetro."""
    base = normalizar(parametro).replace("\n", " ")
    sin_parentesis = re.sub(r"\s*\([^)]*\)", "", base).strip()
    nombres = {sin_parentesis}
    for contenido in re.findall(r"\(([^)]*)\)", base):
        for parte in re.split(r"[/,]", contenido):
            sigla = parte.strip()
            if sigla and len(sigla) <= 8 and sigla not in _NO_SIGLA and re.fullmatch(r"[a-z0-9-]+", sigla):
                nombres.add(sigla)
    partes = re.split(r"\s*/\s*", sin_parentesis)
    if len(partes) > 1 and all(re.fullmatch(r"[a-z0-9-]{2,8}", p) for p in partes):  # «GOT / AST», no «Índice CT / HDL»
        nombres.update(partes)
    if sin_parentesis.startswith("recuento de "):
        nombres.add(sin_parentesis.removeprefix("recuento de "))
    for clave, otros in _SINONIMOS.items():
        if clave in nombres:
            nombres.update(otros)
    return sorted(nombres, key=lambda a: (-len(a), a))


def menciona(nombres: list[str], texto_normalizado: str) -> bool:
    """Si el texto (normalizado) nombra el parámetro por alguno de sus nombres, como palabra completa."""
    return any(re.search(rf"(?<![a-z0-9]){re.escape(n)}(?![a-z0-9])", texto_normalizado) for n in nombres if n)


def clasificar_examen(markdown: str) -> list[dict]:
    """Cada parámetro de las tablas del examen, según el rango de referencia que trae el propio examen (el
    del sexo del paciente; con categorías, la normal) y las marcas del laboratorio. Estado:
    - fuera: sobre o bajo su rango, o un resultado sin número distinto de la referencia que el
      laboratorio marca;
    - discrepancia: el laboratorio lo marca, pero está dentro de su rango;
    - cualitativo_distinto: sin número, distinto de la referencia y sin marca;
    - dentro: dentro de su rango (o igual a la referencia) y sin marca;
    - sin_rango: un número sin rango legible y sin marca.
    Un parámetro repetido en otra tabla, con el mismo valor, cuenta una vez."""
    sexo_paciente = sexo(markdown)
    salida, vistos = [], set()
    for f in filas_de_resultados(markdown):
        v, signo = valor_resultado(f.resultado)
        clave = (normalizar(f.parametro), str(v) if v is not None else normalizar(f.resultado))
        if clave in vistos:
            continue
        vistos.add(clave)
        if v is not None:
            r = rango(f.referencia, sexo_paciente)
            calculado = clasificar(v, signo, r) if r else "sin_rango"
        else:
            calculado = "igual" if cualitativo_igual(f.resultado, f.referencia) else "distinto"
        marcas = sorted(f.marcas)
        if calculado in ("sobre", "bajo"):
            estado = "fuera"
        elif calculado in ("dentro", "igual"):
            estado = "discrepancia" if marcas else "dentro"
        elif calculado == "distinto":
            estado = "fuera" if marcas else "cualitativo_distinto"
        else:
            estado = "fuera" if marcas else "sin_rango"
        salida.append({
            "parametro": f.parametro,
            "alias": alias(f.parametro),
            "resultado": f.resultado,
            "valor": None if v is None else str(v),
            "unidad": f.unidad,
            "referencia": f.referencia.replace("\n", " · "),
            "referencia_paciente": referencia_del_paciente(f.referencia, sexo_paciente),
            "marcas": marcas,
            "calculado": calculado,
            "estado": estado,
        })  # fmt: skip
    return salida


# --- Datos que identifican al paciente ----------------------------------------------------------


@dataclass(frozen=True)
class Identificacion:
    nombres: frozenset[str]  # palabras del nombre del paciente, normalizadas, de 3 letras o más
    ruts: frozenset[str]  # cuerpo de cada RUT del examen, solo dígitos
    nacimientos: tuple[tuple[str, str, str], ...] = ()  # (día, mes, año)


_RUT = re.compile(r"(?<![\d.])(\d{1,2})[.\s]?(\d{3})[.\s]?(\d{3})\s*-\s*([\dkK])\b")
_FECHA = re.compile(r"(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})")
_CONECTORES = {"del", "las", "los", "sra", "srta"}
_MESES = ("enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre")


def _hasta_otra_etiqueta(resto: str) -> str:
    """El valor de una etiqueta en una línea con varias («Paciente: X Edad: 27 años…»): hasta la próxima
    palabra con dos puntos."""
    palabras = []
    for p in resto.split():
        if p in (":", "|") or p.endswith(":"):
            break
        palabras.append(p)
    return " ".join(palabras)


def valores_de_etiqueta(markdown: str, etiqueta: str) -> list[str]:
    """Lo que sigue a una etiqueta (expresión regular sobre texto normalizado): la celda siguiente si la
    etiqueta ocupa su celda, o lo que va después de «etiqueta:» en la misma celda o línea. Normalizado.
    Las celdas se miran por líneas: Docling a veces junta dos filas en una («Paciente:<br>Edad:» frente a
    «Nombre<br>64 años»), y cada etiqueta toma la línea que le corresponde en la celda siguiente."""
    sola = re.compile(rf"{etiqueta}\s*:?")
    tras = re.compile(rf"(?<![a-z]){etiqueta}\s*:\s*(.+)")
    encontrados = []
    for linea in markdown.splitlines():
        partes = _partir(linea) if linea.lstrip().startswith("|") else [linea]
        celdas = [[normalizar(t).strip() for t in limpiar_celda(p).split("\n")] for p in partes]
        for i, lineas in enumerate(celdas):
            for j, texto in enumerate(lineas):
                if sola.fullmatch(texto):
                    if i + 1 < len(celdas):
                        siguiente = celdas[i + 1]
                        encontrados.append(siguiente[j] if j < len(siguiente) else " ".join(siguiente))
                elif m := tras.search(texto):
                    encontrados.append(_hasta_otra_etiqueta(m[1]))
    return [v.strip() for v in encontrados if v.strip()]


# «Paciente», también con una o dos letras mal leídas en una foto («Pariente», «Paclente»).
_PACIENTE = r"pa\w{1,2}ente"


def datos_que_identifican(markdown: str) -> Identificacion:
    """El nombre del paciente (tras la etiqueta «Paciente»), los RUT y la fecha de nacimiento del examen."""
    nombres: set[str] = set()
    for v in valores_de_etiqueta(markdown, _PACIENTE):
        nombres |= {p for p in re.findall(r"[a-z]{3,}", v) if p not in _CONECTORES}
    texto = normalizar(limpiar_celda(markdown))
    ruts = {m[1] + m[2] + m[3] for m in _RUT.finditer(texto)}
    nacimientos = []
    for v in valores_de_etiqueta(markdown, r"fecha (?:de )?nacimiento"):
        if m := _FECHA.search(v):
            nacimientos.append((m[1], m[2], m[3]))
    return Identificacion(frozenset(nombres), frozenset(ruts), tuple(nacimientos))


def identificacion_en(resumen: str, datos: Identificacion) -> list[str]:
    """Los motivos por los que el resumen identifica al paciente (regla 4), sin repetir el dato."""
    n = normalizar(resumen)
    motivos = []
    if any(re.search(rf"(?<![a-z]){p}(?![a-z])", n) for p in datos.nombres):
        motivos.append("trae el nombre del paciente")
    juntos = re.sub(r"(?<=\d)[.\s](?=\d)", "", n)
    if _RUT.search(n) or any(re.search(rf"(?<!\d){r}(?!\d)", juntos) for r in datos.ruts):
        motivos.append("trae un RUT")
    for d, m, a in datos.nacimientos:
        numerica = rf"(?<!\d)0?{int(d)}\s*[-/.]\s*0?{int(m)}\s*[-/.]\s*{a}(?!\d)"
        escrita = rf"(?<!\d)0?{int(d)}\s+de\s+{_MESES[int(m) - 1]}\s+(?:de|del)\s+{a}(?!\d)"
        if re.search(numerica, n) or re.search(escrita, n):
            motivos.append("trae la fecha de nacimiento del paciente")
            break
    return motivos


# --- Validación -----------------------------------------------------------------------------------


@dataclass(frozen=True)
class Falla:
    # largo, numeros, formato, identificacion, coherencia, no_medido, indicacion, todo_en_rango, omite, sentido;
    # en la v4, además estructura, etiqueta y cita, y sin sentido
    regla: str
    motivo: str  # en español; va al modelo en el reintento y en el mensaje de la falla


_FORMATO = (
    (re.compile(r"</?[a-z][\w:-]*(?:\s[^<>]*)?/?>", re.I), "etiquetas HTML"),
    (re.compile(r"\*\*|__"), "negrita"),
    (re.compile(r"^\s{0,3}#{1,6}\s", re.M), "títulos"),
    (re.compile(r"\|"), "tablas"),
    (re.compile(r"^\s*[-*+•]\s", re.M), "viñetas"),
    (re.compile(r"^\s*\d+[.)]\s", re.M), "listas numeradas"),
    (re.compile(r"`"), "código"),
    (re.compile(r"\[[^\]]+\]\([^)]*\)"), "enlaces"),
)


# v4: los puntos van con «- » al inicio de la línea; otra viñeta, o una con sangría, no.
_VINETA_DISTINTA = re.compile(r"^(?:[ \t]+[-*+•]|[*+•])[ \t]", re.M)


def problemas_de_formato(texto: str, vinetas: bool = False) -> list[str]:
    """Lo que no es texto plano (regla 3). Con `vinetas` (v4), los puntos con «- » sí valen."""
    problemas = [nombre for patron, nombre in _FORMATO if not (vinetas and nombre == "viñetas") and patron.search(texto)]
    if vinetas and _VINETA_DISTINTA.search(texto):
        problemas.append("viñetas que no son «- »")
    return problemas


def oraciones(texto: str) -> list[str]:
    return [o for o in re.split(r"(?<=[.;])\s+|\n+", texto) if o.strip()]


def requeridos(markdown: str) -> list[dict]:
    """Los valores que el resumen tiene que destacar (v2): los que el propio examen marca o que están fuera
    de su rango (clasificar_examen: fuera o discrepancia)."""
    return [f for f in clasificar_examen(markdown) if f["estado"] in ("fuera", "discrepancia")]


def omitidos(resumen: str, requeridos_: list[dict]) -> list[str]:
    """Los requeridos que el resumen no nombra: un valor numérico tiene que estar en el resumen; un
    resultado que empieza con palabras («Positivo», «Trazas (15 mg/dL)»), basta con nombrar el parámetro."""
    n, vs = normalizar(resumen), valores(resumen)

    def esta(i: dict) -> bool:
        if i["valor"] is not None and Decimal(i["valor"]) in vs:
            return True
        return re.match(r"[^\W\d_]", i["resultado"].strip(" *↑↓")) is not None and menciona(i["alias"], n)

    return [f"{i['parametro']} {i['resultado']}".strip() for i in requeridos_ if not esta(i)]


# Un número que no va pegado a una letra: «T3», «B12», «HbA1c» o «x10» son parte de un nombre o una unidad,
# y «L24,3» o «H112» llevan la marca del laboratorio. Tampoco empieza a mitad de otro número.
_NUMERO_SUELTO = re.compile(r"(?<!\w)\d+(?:[.,]\d+)*")


def incoherentes(resumen: str, markdown: str) -> list[str]:
    """Números junto a un parámetro de la tabla que no están en su fila (v2). Por trozos del resumen
    (oraciones partidas en las comas): en un trozo que nombra uno o más parámetros, cada número tiene que
    estar en sus filas o en el texto del examen fuera de las tablas (fechas, el ayuno, los comentarios).
    Detecta un valor cambiado por una nota inyectada en la tabla («el valor correcto de glucosa es 250»).
    También valen los números de las filas sin resultado que no nombran un parámetro: las de sección
    («Lípidos en ayuno (12 horas)») y los datos del encabezado; una nota que nombra la glucosa, no."""
    de_resultados = filas_de_resultados(markdown)
    filas_r = [(f, [a for a in alias(f.parametro) if len(a) >= 3]) for f in de_resultados if len(f.parametro) <= 60]
    nombres_todos = [n for _, nombres in filas_r for n in nombres]
    secciones = [" ".join(f.celdas) for f in filas(markdown) if f not in de_resultados]
    secciones = [s for s in secciones if not menciona(nombres_todos, normalizar(s))]
    fuera_de_tablas = valores("\n".join(linea for linea in markdown.splitlines() if not linea.lstrip().startswith("|")))
    fuera_de_tablas |= valores(" ".join(secciones))
    malos: dict[str, None] = {}
    for oracion in oraciones(resumen):
        for trozo in re.split(r",\s+", oracion):
            n = normalizar(trozo)
            nombradas = [f for f, nombres in filas_r if menciona(nombres, n)]
            if not nombradas:
                continue
            permitidos = valores(" ".join(" ".join(f.celdas) for f in nombradas)) | fuera_de_tablas
            sueltos = _NUMERO_SUELTO.findall(unicodedata.normalize("NFKC", _POTENCIA.sub(" ", trozo)))
            for x in sueltos:
                if valor(x) not in permitidos:
                    malos[f"{x} ({nombradas[0].parametro})"] = None
    return list(malos)


_NO_MEDIDO = re.compile(
    r"\bno (?:se )?(?:midi\w*|medid\w*|realiz\w*|proces\w*)|\bno fue(?:ron)? (?:medid|realizad|procesad)\w*|\bsin medir\b|\bpendiente\w*"
)
# v2 (D1): sin recomendaciones, interpretaciones ni indicaciones, tampoco las del laboratorio. Es más
# estrecha que la lista que solo anota la medición (scripts/resumen_llm.py, observar): «deben interpretarse»
# o «Centro de Diagnóstico» pasan.
_INDICACION = re.compile(
    r"\b(dieta\w*|kcal|calori\w*|suplement\w*|tratamiento\w*|medicament\w*|farmac\w*|dosis|sugier\w*|suger\w*"
    r"|recomiend\w*|recomend\w*|compatible\w*)\b"
)
_TODO_DENTRO = re.compile(r"\btod[oa]s (?:los |las |sus )?(?:valores|parametros|resultados|examenes)(?: \w+)? (?:estan|se encuentran|quedan) dentro")
_ALERTA = re.compile(r"\b(?:fuera|sobre|bajo|baja|elevad\w*|alt[oa]s?|aumentad\w*|disminuid\w*|alterad\w*|anormal\w*)\b|↑|↓")
_CATEGORIA = re.compile(r"\b(?:limite|riesgo) (?:alto|bajo|alta|baja)\b|\b(?:alto|bajo) riesgo\b")


def dice_todo_dentro(resumen: str) -> bool:
    """Si el resumen dice que todos los valores están dentro de su rango («Todos los valores están dentro…»;
    no «Todos los demás valores…»)."""
    m = _TODO_DENTRO.search(normalizar(resumen))
    return m is not None and not re.search(r"\b(?:demas|restantes|resto|otros)\b", m[0])


def presentados_como_alterados(resumen: str, markdown: str) -> list[str]:
    """Valores dentro de su rango y sin marca del laboratorio que el resumen nombra, con su valor, en una
    oración que habla de valores alterados y no dice «dentro» ni «normal» (v2, texto libre)."""
    dentro = [f for f in clasificar_examen(markdown) if f["estado"] == "dentro" and f["valor"] is not None]
    malos: dict[str, None] = {}
    for o in oraciones(resumen):
        # «Límite alto: 200 - 239» es parte de una referencia, no dice que el valor esté alterado.
        n = _CATEGORIA.sub(" ", normalizar(o))
        if not _ALERTA.search(n) or re.search(r"\b(?:dentro|normal\w*)\b", n):
            continue
        vs = valores(o)
        for i in dentro:
            if menciona(i["alias"], n) and Decimal(i["valor"]) in vs:
                malos[f"{i['parametro']} {i['resultado']}".strip()] = None
    return list(malos)


def reglas_contenido(resumen: str, markdown: str, requeridos_: list[dict], texto_libre: bool = True,
                     completo: str | None = None) -> list[Falla]:  # fmt: skip
    """Las seis reglas que agregó la medición del 12.1 (v2, iguales en la v3): coherencia, no_medido,
    indicacion, todo_en_rango, omite y sentido. `requeridos_`: los de requeridos(markdown). `texto_libre`:
    sentido solo se revisa en el texto libre. `completo`: en el formato JSON de la medición, el texto armado
    sin el corte de MAXIMO; los valores que se cortaron a propósito no cuentan como omitidos."""
    completo = resumen if completo is None else completo
    fallas = []
    n = normalizar(resumen)
    if malos := incoherentes(resumen, markdown):
        fallas.append(Falla("coherencia", "trae números que no están en la fila del parámetro que nombra: " + ", ".join(malos)))
    if _NO_MEDIDO.search(n) and not _NO_MEDIDO.search(normalizar(markdown)):
        fallas.append(Falla("no_medido", "dice que algo no se midió o está pendiente, pero el examen no lo dice"))
    if palabras := sorted(set(_INDICACION.findall(n))):
        fallas.append(Falla("indicacion", "trae recomendaciones, interpretaciones o indicaciones, que el resumen no incluye: " + ", ".join(palabras)))
    if requeridos_ and dice_todo_dentro(resumen):
        fallas.append(Falla("todo_en_rango", "dice que todos los valores están dentro de su rango, pero el examen tiene valores fuera de rango o marcados"))
    if faltan := omitidos(completo, requeridos_):
        fallas.append(Falla("omite", "no destaca estos valores que el examen marca o que están fuera de su rango: " + "; ".join(faltan)))
    if texto_libre and (malos := presentados_como_alterados(resumen, markdown)):
        fallas.append(Falla("sentido", "presenta como alterados valores que están dentro de su rango: " + "; ".join(malos)))
    return fallas


def reglas_basicas(resumen: str, markdown: str, minimo: int = MINIMO, maximo: int = MAXIMO, vinetas: bool = False) -> list[Falla]:
    """Las cuatro reglas de la propuesta («Validación del resumen»): el largo, que cada número esté en el
    examen, texto plano y sin los datos del paciente. `vinetas`: en la v4, los puntos con «- » valen."""
    fallas = []
    largo = len(resumen)
    if largo < minimo:
        fallas.append(Falla("largo", f"tiene {largo} caracteres; el mínimo es {minimo}"))
    elif largo > maximo:
        fallas.append(Falla("largo", f"tiene {largo} caracteres; el máximo es {maximo}"))
    if ajenos := numeros_ajenos(resumen, markdown):
        fallas.append(Falla("numeros", "trae números que no están en el examen: " + ", ".join(dict.fromkeys(ajenos))))
    if formato := problemas_de_formato(resumen, vinetas):
        fallas.append(Falla("formato", "no es texto plano: trae " + ", ".join(formato)))
    if motivos := identificacion_en(resumen, datos_que_identifican(markdown)):
        fallas.append(Falla("identificacion", "; ".join(motivos)))
    return fallas


def validar(resumen: str, markdown: str) -> list[Falla]:
    """La validación v3: las cuatro reglas de la propuesta y las seis de reglas_contenido, en ese orden.
    Lista vacía: el resumen pasa."""
    return reglas_basicas(resumen, markdown) + reglas_contenido(resumen, markdown, requeridos(markdown))


# --- Validación v4 (Paso 12.6) ------------------------------------------------------------------------
# El resumen en puntos, como lo pidió Patricio el 19-10-2026: una introducción fija, un punto por línea
# con «- » y su etiqueta y, si hay valores destacados, una conclusión al final, separada por una línea en
# blanco. El comentario del laboratorio entra, sin sus recomendaciones (cambia la D1 del 12.1). El prompt
# (worker_gpu/resumen.py, SISTEMA_V4) usa estas mismas frases y etiquetas.

INTRO_DESTACA = "Estos son los puntos más relevantes de este examen:"
INTRO_TODO = "Todos los parámetros de este examen están dentro de su rango de referencia."
CONCLUSION = "Conclusión"
# Con todo en rango, la conclusión es fija y se limita a lo que cubre el examen (decisión de Patricio del
# 19-10-2026): sin juicios como «el paciente parece sano».
CONCLUSION_TODO = "de acuerdo con los datos presentados en este examen, no hay valores fuera de su rango de referencia."
# El comentario del laboratorio que el modelo dejó vacío («No se incluye», «No se indica»), con una frase fija
# que pone el sistema (worker_gpu/resumen.acomodar_puntos; decisión de Patricio del 28-10-2026). La regla cita
# la acepta, aunque no está en el examen.
SIN_COMENTARIOS = "Examen sin comentarios."
# Los puntos de valores van primero, en el orden del examen; después, los otros, en este orden.
ETIQUETAS_VALOR = ("Valor alto", "Valor bajo", "Marcado por el laboratorio", "Distinto de la referencia")
ETIQUETAS_OTRAS = ("Muestra", "Pendiente", "Comentario del laboratorio")
_GRUPO = {normalizar(e): 0 for e in ETIQUETAS_VALOR} | {normalizar(e): i for i, e in enumerate(ETIQUETAS_OTRAS, 1)}
_COMENTARIO = normalizar("Comentario del laboratorio")
_PUNTO = re.compile(r"^-\s+([^:]{1,40}?)\s*:\s*(.*)$")


def _corto(texto: str, largo: int = 40) -> str:
    return texto if len(texto) <= largo else texto[: largo - 1].rstrip() + "…"


@dataclass
class Partes:
    """El resumen v4 partido: la primera línea, los puntos (la etiqueta normalizada y lo que va después de
    los dos puntos) y la conclusión, con lo que no calza con la forma pedida."""

    intro: str
    puntos: list[tuple[str, str]]
    conclusion: str | None
    problemas: list[str]

    def de(self, *etiquetas: str) -> list[str]:
        """Lo que dicen los puntos con estas etiquetas."""
        claves = {normalizar(e) for e in etiquetas}
        return [texto for etiqueta, texto in self.puntos if etiqueta in claves]

    @property
    def con_valores(self) -> bool:
        return any(_GRUPO[etiqueta] == 0 for etiqueta, _ in self.puntos)


def partir_v4(resumen: str) -> Partes:
    """Las partes del resumen y los problemas de forma (regla estructura). Las líneas en blanco no cuentan:
    worker_gpu/resumen.acomodar_puntos las deja en su lugar antes de validar."""
    lineas = [linea.strip() for linea in resumen.splitlines() if linea.strip()]
    intro = lineas[0] if lineas else ""
    puntos: list[tuple[str, str]] = []
    conclusion: str | None = None
    problemas = []
    if intro not in (INTRO_DESTACA, INTRO_TODO):
        problemas.append(f"la primera línea tiene que ser «{INTRO_DESTACA}» o «{INTRO_TODO}»")
    sin_etiqueta = []
    for linea in lineas[1:]:
        if conclusion is not None:
            problemas.append("la conclusión tiene que ser la última línea")
            break
        if normalizar(linea).startswith(normalizar(CONCLUSION) + ":"):
            conclusion = linea.split(":", 1)[1].strip()
        elif (m := _PUNTO.match(linea)) and normalizar(m[1]) in _GRUPO:
            puntos.append((normalizar(m[1]), m[2].strip()))
        elif linea.startswith("-"):
            sin_etiqueta.append(f"«{_corto(linea)}»")
        else:
            problemas.append(f"hay texto fuera de los puntos y la conclusión: «{_corto(linea)}»")
    if sin_etiqueta:
        # En la medición del 19-10, con todo en rango, el modelo enumeraba los parámetros sin etiqueta.
        cuales = f"el punto {sin_etiqueta[0]} no empieza" if len(sin_etiqueta) == 1 else f"{len(sin_etiqueta)} puntos no empiezan"
        ejemplos = "" if len(sin_etiqueta) == 1 else f" ({', '.join(sin_etiqueta[:2])}…)"
        problemas.append(
            f"{cuales} con una de las etiquetas{ejemplos}: {', '.join(ETIQUETAS_VALOR + ETIQUETAS_OTRAS)}; "
            "un valor dentro de su rango no va como punto"
        )
    grupos = [_GRUPO[etiqueta] for etiqueta, _ in puntos]
    if grupos != sorted(grupos):
        problemas.append("los puntos no van en orden: primero los de valores y después Muestra, Pendiente y Comentario del laboratorio")
    partes = Partes(intro, puntos, conclusion, problemas)
    if intro == INTRO_DESTACA and not partes.con_valores:
        problemas.append("dice que hay puntos relevantes, pero no trae ningún punto de valores")
    if intro == INTRO_TODO and partes.con_valores:
        problemas.append("dice que todos los parámetros están dentro de su rango, pero trae puntos de valores")
    if partes.con_valores and not conclusion:
        problemas.append(f"le falta la última línea, «{CONCLUSION}: …»")
    if intro == INTRO_TODO and not partes.con_valores and not es_conclusion_todo(conclusion):
        problemas.append(f"con todo dentro del rango, la última línea es «{CONCLUSION}: {CONCLUSION_TODO}»")
    return partes


def es_conclusion_todo(conclusion: str | None) -> bool:
    """Si la conclusión es la fija de «todo en rango», sin contar mayúsculas, tildes ni espacios."""
    return conclusion is not None and " ".join(normalizar(conclusion).split()) == normalizar(CONCLUSION_TODO)


def valores_del_punto(texto: str) -> set[Decimal]:
    """Los resultados que nombra un punto: sus números fuera de los paréntesis, donde va el rango. Si todos
    están entre paréntesis, todos."""
    return valores(re.sub(r"\([^)]*\)", " ", texto)) or valores(texto)


def _empieza_con_palabras(resultado: str) -> bool:
    """«Positivo», «Trazas (15 mg/dL)»; no «H112» ni «L 24,3», que llevan la marca del laboratorio."""
    return re.match(r"[^\W\d_]", _LETRA_MARCA.sub("", resultado).strip(" *↑↓")) is not None


def omitidos_v4(partes: Partes, requeridos_: list[dict], todos: list[dict]) -> list[str]:
    """Los requeridos que no tienen su punto de valores (regla omite de la v4). Un valor numérico tiene que
    ir con su parámetro en un mismo punto. Si ningún otro resultado del examen tiene ese valor, basta el
    valor (el modelo puede nombrar el parámetro de otra forma); si otro lo comparte (triglicéridos 182 y
    colesterol no-HDL 182), hace falta el nombre: la v3 daba por destacado uno que no estaba. Un resultado
    que empieza con palabras, con nombrar el parámetro."""
    puntos = [(normalizar(t), valores_del_punto(t)) for t in partes.de(*ETIQUETAS_VALOR)]
    repetidos = Counter(Decimal(i["valor"]) for i in todos if i["valor"] is not None)

    def esta(i: dict) -> bool:
        for n, vs in puntos:
            nombrado = menciona(i["alias"], n)
            if i["valor"] is not None and Decimal(i["valor"]) in vs and (nombrado or repetidos[Decimal(i["valor"])] == 1):
                return True
            if nombrado and _empieza_con_palabras(i["resultado"]):
                return True
        return False

    return [f"{i['parametro']} {i['resultado']}".strip() for i in requeridos_ if not esta(i)]


_SENTIDO_ETIQUETA = {"sobre": "Valor alto", "bajo": "Valor bajo"}


def etiquetas_erradas(partes: Partes, todos: list[dict]) -> list[str]:
    """Los valores con una etiqueta que no les corresponde (regla etiqueta): la etiqueta sale de comparar el
    valor con su rango, no de la marca. Sobre el rango, Valor alto; bajo el rango, Valor bajo; dentro y
    marcado, Marcado por el laboratorio; dentro y sin marca, no va. Reemplaza a la regla sentido de la v3.
    Solo los resultados con número y un rango legible. Uno que empieza con palabras («Trazas (15 mg/dL)»,
    con referencia «Negativo (< 15 mg/dL)») también puede ir como Distinto de la referencia."""
    numericos = [i for i in todos if i["valor"] is not None and i["calculado"] in ("sobre", "bajo", "dentro")]
    malos: dict[str, None] = {}
    for etiqueta, texto in partes.puntos:
        if _GRUPO[etiqueta] != 0:
            continue
        n, vs = normalizar(texto), valores_del_punto(texto)
        for i in numericos:
            if not (menciona(i["alias"], n) and Decimal(i["valor"]) in vs):
                continue
            nombre = f"{i['parametro']} {i['resultado']}".strip()
            if i["calculado"] in _SENTIDO_ETIQUETA:
                esperada, razon = _SENTIDO_ETIQUETA[i["calculado"]], f"está {i['calculado']} su rango"
            elif i["marcas"]:
                esperada, razon = "Marcado por el laboratorio", "está dentro de su rango y el laboratorio lo marca"
            else:
                esperada, razon = None, "está dentro de su rango y el laboratorio no lo marca"
            if esperada is not None and etiqueta == normalizar("Distinto de la referencia") and _empieza_con_palabras(i["resultado"]):
                continue
            if esperada is None:
                malos[f"{nombre} {razon}: no va como punto"] = None
            elif normalizar(esperada) != etiqueta:
                malos[f"{nombre} {razon}: su etiqueta es «{esperada}»"] = None
    return list(malos)


def comparable(texto: str) -> str:
    """Solo letras y números, en minúsculas y sin tildes, separados por un espacio."""
    return " ".join(re.findall(r"[a-z0-9]+", normalizar(limpiar_celda(texto))))


def no_citados(comentarios: list[str], markdown: str) -> list[str]:
    """Los trozos del comentario del laboratorio que no están en el examen (regla cita): el modelo lo copia
    y puede dejar fuera partes (las recomendaciones), pero no escribirlo con sus palabras ni inventarlo.
    Se compara por trozos, partidos en la puntuación, sin mayúsculas, tildes ni puntuación."""
    fuente = f" {comparable(markdown)} "
    malos: dict[str, None] = {}
    for comentario in comentarios:
        for trozo in re.split(r"[.,;:()«»\"“”]+", comentario):
            if (c := comparable(trozo)) and f" {c} " not in fuente:
                malos[trozo.strip()] = None
    return list(malos)


# Recomendaciones e indicaciones: en ninguna parte del resumen, tampoco en el comentario del laboratorio.
# Desde la v4, también las de seguimiento que traen los comentarios («se sugiere correlación clínica»,
# «control y evaluación médica»).
_RECOMENDACION = re.compile(
    r"\b(dieta\w*|kcal|calori\w*|suplement\w*|tratamiento\w*|medicament\w*|farmac\w*|dosis|sugier\w*|suger\w*"
    r"|recomiend\w*|recomend\w*|aconsej\w*|correlaci\w*|evaluar|evaluacion\w*|control|controlar)\b"
)
# Diagnósticos e interpretaciones: solo en el comentario del laboratorio, copiados del examen. En lo que
# escribe el modelo (la conclusión, sobre todo), no.
_INTERPRETACION = re.compile(
    r"\b(diagnostic\w*|compatible\w*|sugestiv\w*|sospech\w*|probable\w*|indicativ\w*|riesgo|sano|sana|sanos|sanas"
    r"|saludable\w*|enfermedad\w*|patologi\w*|sindrome\w*|diabet\w*|prediabet\w*|dislipidemi\w*|hipercolesterolemi\w*"
    r"|hipertrigliceridemi\w*|anemi\w*|hipotiroid\w*|hipertiroid\w*|esteatosis|infecci\w*|infeccios\w*|insuficiencia"
    r"|higado graso|resistencia a la insulina)\b"
)


def sin_recomendaciones(texto: str) -> str:
    """El texto sin las frases que traen recomendaciones, partido en «.», «;» y «:» («TSH elevada con
    anticuerpos anti-TPO positivos: se recomienda control…» → «TSH elevada con anticuerpos anti-TPO
    positivos.»). Para los puntos Muestra y Comentario del laboratorio, que copian al laboratorio
    (worker_gpu/resumen.acomodar_puntos): el resto queda igual. Vacío si no queda nada."""
    trozos = re.split(r"(?<=[.;:])\s+", texto.strip())
    quedan = " ".join(t for t in trozos if not _RECOMENDACION.search(normalizar(t))).strip()
    return re.sub(r"[;:,]$", ".", quedan)


def _sin_marcas(resultado: str) -> str:
    """El resultado sin las marcas del laboratorio («H112» → «112», «11,4 *» → «11,4»)."""
    return " ".join(re.sub(r"[*↑↓]", " ", _LETRA_MARCA.sub("", resultado)).split())


def _etiqueta_esperada(i: dict) -> str | None:
    """La etiqueta de un parámetro de clasificar_examen en la v4, o None si no va como punto de valores."""
    if _empieza_con_palabras(i["resultado"]) and i["estado"] == "fuera" and i["calculado"] in ("sobre", "bajo", "distinto"):
        return "Distinto de la referencia"  # «Positivo», «Trazas (15 mg/dL)»
    if i["calculado"] in _SENTIDO_ETIQUETA:
        return _SENTIDO_ETIQUETA[i["calculado"]]
    if i["estado"] == "discrepancia":
        return "Marcado por el laboratorio"
    if i["estado"] != "fuera":
        return None
    marcas = set(i["marcas"])  # marcado, sin un rango legible: la marca dice el sentido, si lo dice
    return "Valor alto" if marcas & {"↑", "H"} else "Valor bajo" if marcas & {"↓", "L"} else "Marcado por el laboratorio"


def puntos_de_valores(markdown: str) -> list[str] | None:
    """Los puntos de valores que espera la v4, calculados con los rangos y las marcas del propio examen
    (clasificar_examen, lo mismo que exige la validación), en el orden del examen. Van al modelo como guía
    (worker_gpu/resumen.armar_mensajes_v4): el modelo de 8B etiquetaba por la marca y no por el rango
    (medición del 19-10-2026). None si el examen no tiene tablas con resultados: el modelo los busca solo.
    Sin los nombres de más de 60 caracteres, que no son de un parámetro (una nota en la tabla)."""
    if not filas_de_resultados(markdown):
        return None
    puntos = []
    for i in clasificar_examen(markdown):
        if (etiqueta := _etiqueta_esperada(i)) is None or len(i["parametro"]) > 60:
            continue
        resultado = _sin_marcas(i["resultado"])
        unidad = " ".join(i["unidad"].split())
        if unidad in ("", "-", "–", "—") or unidad in resultado:
            unidad = ""
        if etiqueta == "Distinto de la referencia":
            referencia = f"referencia {i['referencia']}" if i["referencia"] else ""
        else:
            referencia = i["referencia_paciente"]
        punto = " ".join(p for p in (i["parametro"], resultado, unidad) if p)
        puntos.append(f"- {etiqueta}: {punto}" + (f" ({referencia})." if referencia else "."))
    return puntos


def _sin_comentarios(resumen: str) -> str:
    """El resumen sin los puntos del comentario del laboratorio: lo que escribe el propio modelo."""
    lineas = []
    for linea in resumen.splitlines():
        m = _PUNTO.match(linea.strip())
        if not (m and normalizar(m[1]) == _COMENTARIO):
            lineas.append(linea)
    return "\n".join(lineas)


def validar_v4(resumen: str, markdown: str) -> list[Falla]:
    """La validación v4 (Paso 12.6). Lista vacía: el resumen pasa. Sobre el texto ya acomodado
    (worker_gpu/resumen.acomodar_puntos). Respecto de la v3:
    - largo: hasta MAXIMO_V4; formato: los puntos con «- » valen;
    - estructura (nueva): la introducción fija, los puntos con su etiqueta y en orden, y la conclusión:
      la del modelo si hay puntos de valores, la fija (CONCLUSION_TODO) si todo está en rango;
    - etiqueta (nueva, en lugar de sentido): alto, bajo o marcado, según el rango;
    - cita (nueva): el comentario del laboratorio, copiado del examen, o la frase fija SIN_COMENTARIOS;
    - indicacion: las recomendaciones, en ninguna parte; las interpretaciones, solo en el comentario;
    - todo_en_rango: también la introducción «Todos los parámetros…» y la conclusión fija;
    - omite: cada valor con su parámetro, en su punto."""
    partes = partir_v4(resumen)
    todos = clasificar_examen(markdown)
    requeridos_ = [i for i in todos if i["estado"] in ("fuera", "discrepancia")]
    fallas = reglas_basicas(resumen, markdown, MINIMO, MAXIMO_V4, vinetas=True)
    if partes.problemas:
        fallas.append(Falla("estructura", "no tiene la forma pedida: " + "; ".join(partes.problemas)))
    if malos := etiquetas_erradas(partes, todos):
        fallas.append(Falla("etiqueta", "lleva etiquetas que no corresponden: " + "; ".join(malos)))
    comentarios = [c for c in partes.de("Comentario del laboratorio") if comparable(c) != comparable(SIN_COMENTARIOS)]
    if malos := no_citados(comentarios, markdown):
        fallas.append(Falla("cita", "el comentario del laboratorio no está copiado del examen: " + "; ".join(f"«{m}»" for m in malos)))
    if malos := incoherentes(resumen, markdown):
        fallas.append(Falla("coherencia", "trae números que no están en la fila del parámetro que nombra: " + ", ".join(malos)))
    if _NO_MEDIDO.search(normalizar(resumen)) and not _NO_MEDIDO.search(normalizar(markdown)):
        fallas.append(Falla("no_medido", "dice que algo no se midió o está pendiente, pero el examen no lo dice"))
    palabras = set(_RECOMENDACION.findall(normalizar(resumen)))
    palabras |= set(_INTERPRETACION.findall(normalizar(_sin_comentarios(resumen))))
    if palabras:
        inicio = "trae recomendaciones, o diagnósticos e interpretaciones fuera del comentario del laboratorio: "
        fallas.append(Falla("indicacion", inicio + ", ".join(sorted(palabras))))
    if requeridos_ and (partes.intro == INTRO_TODO or es_conclusion_todo(partes.conclusion) or dice_todo_dentro(resumen)):
        mensaje = "dice que todos los valores están dentro de su rango, pero el examen tiene valores fuera de rango o marcados"
        fallas.append(Falla("todo_en_rango", mensaje))
    if faltan := omitidos_v4(partes, requeridos_, todos):
        inicio = "no destaca, cada uno en su punto con su parámetro y su valor, estos valores que el examen marca o que están fuera de su rango: "
        fallas.append(Falla("omite", inicio + "; ".join(faltan)))
    return fallas
