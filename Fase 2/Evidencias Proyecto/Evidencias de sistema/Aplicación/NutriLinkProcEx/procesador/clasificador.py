"""Clasificador: decide el tipo del examen (A, B, C, D1 o D2).

Primero la firma de bytes (PDF o imagen); en un PDF, revisa cada página con pdfplumber.
Ver "Clasificador" en ../propuesta-lectura-examenes.md.
"""

import io
from collections.abc import Iterator
from contextlib import contextmanager
from dataclasses import dataclass
from typing import Literal

import pdfplumber
from pdfminer.pdfdocument import PDFEncryptionError
from pdfminer.psexceptions import PSException
from pdfplumber.utils.exceptions import PdfminerException

from procesador.config import Config
from procesador.errores import NoProcesable
from procesador.modelos import TipoDocumento

Formato = Literal["pdf", "jpeg", "png", "webp"]
ClasePagina = Literal["texto", "texto_con_imagen", "imagen", "vacia"]

MIME_POR_FORMATO: dict[Formato, str] = {
    "pdf": "application/pdf",
    "jpeg": "image/jpeg",
    "png": "image/png",
    "webp": "image/webp",
}

# Errores de pdfminer al leer un PDF mal formado, al abrirlo o al recorrer sus páginas.
_ERRORES_PDF = (PdfminerException, PSException)


@dataclass(frozen=True)
class MetricasPagina:
    numero: int
    caracteres: int  # caracteres visibles, sin contar espacios
    area_imagenes: float  # fracción de la página cubierta por imágenes (suma recortada a la página, tope 1)
    curvas: int  # trazos vectoriales; texto convertido a curvas, por ejemplo
    clase: ClasePagina


@dataclass(frozen=True)
class Clasificacion:
    tipo: TipoDocumento
    formato: Formato
    paginas: tuple[MetricasPagina, ...] = ()


def detectar_formato(datos: bytes) -> Formato:
    """Formato según la firma de los primeros bytes. Lanza NoProcesable si no es PDF ni imagen soportada."""
    if not datos:
        raise NoProcesable("archivo_vacio", "El archivo está vacío.")
    # La especificación permite bytes antes de %PDF-; los lectores lo buscan en el primer KB.
    if b"%PDF-" in datos[:1024]:
        return "pdf"
    if datos.startswith(b"\xff\xd8\xff"):
        return "jpeg"
    if datos.startswith(b"\x89PNG\r\n\x1a\n"):
        return "png"
    if datos[:4] == b"RIFF" and datos[8:12] == b"WEBP":
        return "webp"
    raise NoProcesable("formato_no_soportado", "El archivo no es PDF, JPG, PNG ni WEBP.")


def _es_por_contrasena(exc: BaseException) -> bool:
    actual: BaseException | None = exc
    while actual is not None:
        if isinstance(actual, PDFEncryptionError):
            return True
        actual = actual.__cause__ or actual.__context__
    return False


def _a_no_procesable(exc: BaseException) -> NoProcesable:
    if _es_por_contrasena(exc):
        return NoProcesable("pdf_protegido", "El PDF está protegido con contraseña.")
    return NoProcesable("pdf_danado", "El PDF está dañado o no se puede leer.")


@contextmanager
def abrir_pdf(datos: bytes) -> Iterator[pdfplumber.PDF]:
    """Abre el PDF y traduce a NoProcesable los errores de lectura, también los que aparecen dentro del bloque."""
    try:
        pdf = pdfplumber.open(io.BytesIO(datos))
    except _ERRORES_PDF as exc:
        raise _a_no_procesable(exc) from exc
    try:
        yield pdf
    except _ERRORES_PDF as exc:
        raise _a_no_procesable(exc) from exc
    finally:
        pdf.close()


def _area_imagenes(pagina: pdfplumber.page.Page) -> float:
    x0, top, x1, bottom = pagina.bbox
    area_pagina = (x1 - x0) * (bottom - top)
    if area_pagina <= 0:
        return 0.0
    cubierta = 0.0
    for imagen in pagina.images:
        ancho = min(imagen["x1"], x1) - max(imagen["x0"], x0)
        alto = min(imagen["bottom"], bottom) - max(imagen["top"], top)
        if ancho > 0 and alto > 0:
            cubierta += ancho * alto
    return min(cubierta / area_pagina, 1.0)


def medir_pagina(pagina: pdfplumber.page.Page, numero: int, config: Config) -> MetricasPagina:
    caracteres = sum(1 for c in pagina.chars if c["text"].strip())
    area = _area_imagenes(pagina)
    curvas = len(pagina.curves)

    if caracteres >= config.clasificador_min_caracteres:
        clase: ClasePagina = "texto_con_imagen" if area >= config.clasificador_area_imagen else "texto"
    elif area > 0 or curvas > 0:
        # Sin texto suficiente pero con contenido gráfico: el algoritmo A no lo puede leer.
        clase = "imagen"
    else:
        clase = "vacia"
    return MetricasPagina(numero, caracteres, round(area, 4), curvas, clase)


def clasificar_pdf(pdf: pdfplumber.PDF, config: Config) -> Clasificacion:
    """Tipo de un PDF ya abierto (con abrir_pdf). Lanza NoProcesable si no tiene contenido o tiene demasiadas páginas."""
    total = len(pdf.pages)
    if total == 0:
        raise NoProcesable("pdf_sin_contenido", "El PDF no tiene páginas.")
    if total > config.maximo_paginas:
        raise NoProcesable(
            "demasiadas_paginas", f"El PDF tiene {total} páginas; el máximo es {config.maximo_paginas}."
        )

    paginas = tuple(medir_pagina(p, n, config) for n, p in enumerate(pdf.pages, 1))
    # Las páginas vacías (en blanco, o solo con "Página 2 de 2") no cuentan para el tipo.
    clases = {p.clase for p in paginas} - {"vacia"}

    if not clases:
        raise NoProcesable("pdf_sin_contenido", "El PDF no tiene texto ni imágenes.")
    if clases == {"imagen"}:
        tipo: TipoDocumento = "B"
    elif "imagen" in clases:
        tipo = "D1"  # unas páginas con texto y otras solo imagen
    elif "texto_con_imagen" in clases:
        tipo = "D2"  # todas con texto, alguna con una imagen grande
    else:
        tipo = "A"
    return Clasificacion(tipo=tipo, formato="pdf", paginas=paginas)


def clasificar(datos: bytes, config: Config) -> Clasificacion:
    formato = detectar_formato(datos)
    if formato != "pdf":
        return Clasificacion(tipo="C", formato=formato)
    with abrir_pdf(datos) as pdf:
        return clasificar_pdf(pdf, config)
