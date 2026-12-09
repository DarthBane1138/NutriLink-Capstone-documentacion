"""Ruta Docling en CPU (paso 4 del esquema detallado de ../propuesta-lectura-examenes.md).

Convierte con Docling como librería, con el pipeline estándar y OCR clásico, los PDF tipo B, D1 y
D2, y los A que no pasan la validación. Docling usa la capa de texto donde existe, aplica OCR solo a
las páginas o regiones que son imagen y reconstruye las tablas con su modelo.

- Un solo convertidor por proceso: se carga con el primer examen que lo necesita (los tipo A no lo
  pagan) y convierte un examen a la vez, para no duplicar la RAM.
- Siempre en CPU: en Railway no hay GPU. La GPU y el VLM son del Paso 10.
- OCR_MOTOR elige el motor (rapidocr, tesseract o easyocr), siempre con el modelo de español.
- DOCLING_TIEMPO_MAXIMO_S corta antes que la API (que espera 120 s): lo leído hasta ahí queda como
  resultado parcial.

Docling se importa dentro de las funciones: importarlo toma varios segundos.
"""

import ctypes
import gc
import io
import logging
import os
import shutil
import subprocess
import sys
import threading
import time
import warnings
from dataclasses import dataclass, field
from importlib.metadata import version
from importlib.util import find_spec
from pathlib import Path

from procesador.config import Config

# Sin telemetría ni barras de progreso de Hugging Face; en Windows, sin el aviso de los enlaces simbólicos.
os.environ.setdefault("HF_HUB_DISABLE_TELEMETRY", "1")
os.environ.setdefault("HF_HUB_DISABLE_PROGRESS_BARS", "1")
os.environ.setdefault("HF_HUB_DISABLE_SYMLINKS_WARNING", "1")

registro = logging.getLogger(__name__)
_RUIDOSOS = ("docling", "docling_core", "docling_ibm_models", "docling_parse", "RapidOCR", "transformers")
# Un aviso interno de torch con el modelo de layout; no afecta el resultado.
warnings.filterwarnings("ignore", message="Using padding='same'")


class _SoloAvisos(logging.Filter):
    def filter(self, record: logging.LogRecord) -> bool:
        return record.levelno >= logging.WARNING


def _silenciar() -> None:
    """Docling y RapidOCR registran cada descarga y cada etapa en INFO. RapidOCR vuelve a fijar su
    nivel en INFO cada vez que carga un módulo, así que a su logger se le pone además un filtro."""
    for nombre in _RUIDOSOS:
        logger = logging.getLogger(nombre)
        logger.setLevel(logging.WARNING)
        if not any(isinstance(f, _SoloAvisos) for f in logger.filters):
            logger.addFilter(_SoloAvisos())


_silenciar()

VERSION_DOCLING = version("docling")
# El OCR forzado rasteriza a la misma resolución con que Docling lee las regiones (escala 3 sobre 72 dpi).
DPI_OCR_FORZADO = 216

_lock = threading.Lock()
_convertidor = None
_clave_convertidor: tuple | None = None


@dataclass(frozen=True)
class Celda:
    """Una línea de texto de la página, de la capa de texto o del OCR, con su caja en puntos
    medidos desde arriba (como pdfplumber)."""

    texto: str
    x0: float
    top: float
    x1: float
    bottom: float

    @property
    def centro_x(self) -> float:
        return (self.x0 + self.x1) / 2

    @property
    def centro_y(self) -> float:
        return (self.top + self.bottom) / 2


@dataclass
class ResultadoDocling:
    documentos: list  # un DoclingDocument por bloque de páginas (ver convertir_pdf)
    celdas: dict[int, list[Celda]]  # líneas de texto de cada página, para recuperar los saltos
    paginas_total: int
    paginas_leidas: int
    parcial: bool  # se alcanzó DOCLING_TIEMPO_MAXIMO_S (u otra falla en alguna página)
    confianza_ocr: float | None  # media de las líneas leídas con OCR, ponderada por caracteres
    caracteres_ocr: int  # caracteres leídos con OCR; 0 si solo se usó la capa de texto
    segundos: float
    etapas: dict[str, float] = field(default_factory=dict)  # segundos por etapa de Docling
    motor_ocr: str = ""
    lector: str = ""  # lector de PDF usado: docling-parse o pypdfium2
    memoria_mb: int | None = None  # memoria del proceso al terminar, ya liberada (para el registro)

    @property
    def motor(self) -> str:
        """Para el campo motor de la respuesta (máximo 50 caracteres)."""
        if self.caracteres_ocr:
            return f"docling {VERSION_DOCLING} + {self.motor_ocr}"
        return f"docling {VERSION_DOCLING}"


def liberar_memoria() -> int | None:
    """Devuelve al sistema la memoria que dejó libre el último examen. Devuelve la memoria del
    proceso en MB, o None si no se puede medir.

    En Railway (Paso 6) la memoria crecía examen tras examen hasta que el sistema mataba el proceso:
    en Linux, glibc reserva zonas de memoria por cada hilo y casi no las devuelve. malloc_trim las
    devuelve (solo existe en Linux con glibc); el Dockerfile, además, limita las zonas con
    MALLOC_ARENA_MAX."""
    gc.collect()
    if sys.platform.startswith("linux"):
        try:
            ctypes.CDLL("libc.so.6").malloc_trim(0)
        except (OSError, AttributeError):
            pass  # otra libc (por ejemplo musl): no tiene malloc_trim
    try:
        import psutil

        return round(psutil.Process().memory_info().rss / 2**20)
    except ImportError:
        return None


def motor_no_disponible(config: Config) -> str | None:
    """Por qué el motor de OCR configurado no se puede usar, o None. No carga modelos."""
    if config.ocr_motor in ("rapidocr", "easyocr"):
        if find_spec(config.ocr_motor) is None:
            return f"el paquete {config.ocr_motor} no está instalado"
        return None
    comando = shutil.which(config.ocr_tesseract_cmd)
    if comando is None:
        return f"no se encontró Tesseract en «{config.ocr_tesseract_cmd}» (ver OCR_TESSERACT_CMD)"
    idiomas = subprocess.run([comando, "--list-langs"], capture_output=True, text=True, timeout=30).stdout.split()
    if "spa" not in idiomas:
        return "Tesseract no tiene instalado el idioma español (spa)"
    return None


def _clave(config: Config) -> tuple:
    return (
        config.ocr_motor,
        config.ocr_tesseract_cmd,
        config.docling_hilos,
        config.docling_tablas,
        config.docling_emparejar_celdas,
        config.docling_lector_pdf,
        config.docling_tiempo_maximo_s,
        config.docling_modelos_dir,
    )


def _crear_convertidor(config: Config):
    from docling.datamodel.accelerator_options import AcceleratorDevice, AcceleratorOptions
    from docling.datamodel.base_models import InputFormat
    from docling.datamodel.pipeline_options import (
        EasyOcrOptions,
        PdfPipelineOptions,
        RapidOcrOptions,
        TableFormerMode,
        TableStructureOptions,
        TesseractCliOcrOptions,
    )
    from docling.datamodel.settings import settings
    from docling.document_converter import DocumentConverter, PdfFormatOption

    settings.debug.profile_pipeline_timings = True  # tiempos por etapa y por página
    if config.ocr_motor == "rapidocr":
        import rapidocr  # noqa: F401  (crea su logger en INFO; _silenciar lo baja)

        # PP-OCRv6 de español, sobre torch (que Docling ya trae); no hace falta onnxruntime.
        ocr = RapidOcrOptions(lang=["es"], backend="torch")
    elif config.ocr_motor == "tesseract":
        ocr = TesseractCliOcrOptions(lang=["spa"], tesseract_cmd=config.ocr_tesseract_cmd)
    else:
        ocr = EasyOcrOptions(lang=["es"])
    _silenciar()
    modo = TableFormerMode.ACCURATE if config.docling_tablas == "precisa" else TableFormerMode.FAST
    opciones = PdfPipelineOptions(
        do_ocr=True,
        ocr_options=ocr,
        do_table_structure=True,
        # Con emparejamiento, el texto de cada celda sale de las líneas de la página que calzan con la
        # grilla predicha; las que no calzan se descartan. Sin él, sale de las cajas que predice el
        # modelo de tablas. Ver la comparación del subpaso 7.
        table_structure_options=TableStructureOptions(mode=modo, do_cell_matching=config.docling_emparejar_celdas),
        accelerator_options=AcceleratorOptions(device=AcceleratorDevice.CPU, num_threads=config.docling_hilos),
        document_timeout=config.docling_tiempo_maximo_s,
        generate_parsed_pages=True,  # las líneas de cada página, con su confianza
        artifacts_path=config.docling_modelos_dir,
    )
    from docling.backend.pypdfium2_backend import PyPdfiumDocumentBackend

    # Los dos lectores comparten las opciones, así que comparten el pipeline y sus modelos: Docling lo
    # guarda por opciones, y el lector se elige recién al abrir cada documento (ver convertir_pdf).
    convertidor = DocumentConverter(
        allowed_formats=[InputFormat.PDF], format_options={InputFormat.PDF: PdfFormatOption(pipeline_options=opciones)}
    )
    convertidor.formatos_por_lector = {
        "docling-parse": convertidor.format_to_options[InputFormat.PDF],
        "pypdfium2": PdfFormatOption(pipeline_options=opciones, backend=PyPdfiumDocumentBackend),
    }
    return convertidor


def _obtener_convertidor(config: Config):
    """El convertidor del proceso; se rehace solo si cambia la configuración (en las pruebas)."""
    global _convertidor, _clave_convertidor
    clave = _clave(config)
    if _convertidor is None or clave != _clave_convertidor:
        _convertidor = None  # suelta el anterior antes de cargar otro
        _convertidor = _crear_convertidor(config)
        _clave_convertidor = clave
    return _convertidor


def precargar(config: Config) -> float:
    """Carga los modelos sin convertir nada. Devuelve los segundos que tomó."""
    from docling.datamodel.base_models import InputFormat

    inicio = time.perf_counter()
    with _lock:
        _obtener_convertidor(config).initialize_pipeline(InputFormat.PDF)
    return time.perf_counter() - inicio


def rasterizar(datos: bytes, dpi: int = DPI_OCR_FORZADO) -> bytes:
    """El PDF como imágenes, sin capa de texto, para que Docling aplique OCR a todo (un A ilegible)."""
    import pypdfium2 as pdfium

    pdf = pdfium.PdfDocument(datos)
    imagenes = [pagina.render(scale=dpi / 72).to_pil().convert("L") for pagina in pdf]
    buf = io.BytesIO()
    imagenes[0].save(buf, "PDF", resolution=dpi, save_all=True, append_images=imagenes[1:])
    return buf.getvalue()


def _acumular_celdas(paginas, celdas: dict[int, list[Celda]]) -> tuple[float, int]:
    """Agrega a `celdas` las líneas de cada página. Devuelve la confianza del OCR sumada y ponderada
    por caracteres, y los caracteres leídos con OCR."""
    ponderada, caracteres = 0.0, 0
    for pagina in paginas:
        if pagina.parsed_page is None or pagina.size is None:
            continue
        lista = celdas.setdefault(pagina.page_no, [])  # desde 1, como en el DoclingDocument
        for c in pagina.parsed_page.textline_cells:
            caja = c.rect.to_bounding_box().to_top_left_origin(pagina.size.height)
            lista.append(Celda(c.text, caja.l, caja.t, caja.r, caja.b))
            if c.from_ocr:
                n = len("".join(c.text.split()))
                ponderada += c.confidence * n
                caracteres += n
    return ponderada, caracteres


def elegir_lector(config: Config, con_texto: bool) -> str:
    """El lector de PDF para un examen (comparación del subpaso 7 y su corrección):
    - docling-parse si el PDF trae capa de texto (D1, D2 y los A que fallan por estructura): la lee
      completa y en orden. pypdfium2 la parte en las puntuaciones y Docling la desordena.
    - pypdfium2 si solo trae imágenes (B, las imágenes C y los A rasterizados): renderiza mejor para
      el OCR (fotos: 84 % de las palabras contra 64 %) y evita una lectura de memoria inválida que
      docling-parse 7.22.1 tiene a veces al renderizar en Windows.
    DOCLING_LECTOR_PDF fija uno de los dos para todo."""
    if config.docling_lector_pdf != "auto":
        return config.docling_lector_pdf
    return "docling-parse" if con_texto else "pypdfium2"


def contar_paginas(datos: bytes) -> int:
    import pypdfium2 as pdfium

    pdf = pdfium.PdfDocument(datos)
    try:
        return len(pdf)
    finally:
        pdf.close()


def convertir_pdf(datos: bytes, config: Config, *, con_texto: bool = False) -> ResultadoDocling:
    """`con_texto`: si el PDF trae capa de texto en alguna página (decide el lector en modo auto).

    Convierte por bloques de DOCLING_PAGINAS_POR_BLOQUE páginas, con el mismo convertidor: Docling
    procesa varias páginas a la vez, y en Railway un escaneo de 8 páginas convertido de una vez hacía
    que el sistema matara el proceso por memoria (Paso 6). Entre bloques se libera la memoria y se
    revisa el tope de tiempo: si no alcanza para otro bloque, lo leído hasta ahí queda como parcial.
    """
    from docling.datamodel.base_models import ConversionStatus, DocumentStream, InputFormat

    lector = elegir_lector(config, con_texto)
    total = contar_paginas(datos)
    por_bloque = config.docling_paginas_por_bloque
    documentos: list = []
    celdas: dict[int, list[Celda]] = {}
    ponderada, caracteres_ocr, paginas_leidas = 0.0, 0, 0
    parcial = False
    etapas: dict[str, float] = {}
    memoria: int | None = None

    with _lock:
        convertidor = _obtener_convertidor(config)
        convertidor.format_to_options[InputFormat.PDF] = convertidor.formatos_por_lector[lector]
        inicio = time.perf_counter()
        bloques = list(range(1, total + 1, por_bloque))
        for n, desde in enumerate(bloques):
            transcurrido = time.perf_counter() - inicio
            # No empieza un bloque que, al ritmo de los anteriores, se pasaría del tope.
            if n and transcurrido + transcurrido / n > config.docling_tiempo_maximo_s:
                parcial = True
                break
            hasta = min(desde + por_bloque - 1, total)
            resultado = convertidor.convert(
                DocumentStream(name="examen.pdf", stream=io.BytesIO(datos)),
                raises_on_error=False,
                page_range=(desde, hasta),
            )
            try:
                if resultado.status not in (ConversionStatus.SUCCESS, ConversionStatus.PARTIAL_SUCCESS):
                    # Sin el detalle del error: podría traer texto del examen.
                    raise RuntimeError(f"Docling no pudo convertir el examen (estado {resultado.status.value})")
                documentos.append(resultado.document)
                suma, caracteres = _acumular_celdas(resultado.pages, celdas)
                ponderada += suma
                caracteres_ocr += caracteres
                paginas_leidas += sum(1 for p in resultado.pages if p.assembled is not None)
                parcial = parcial or resultado.status == ConversionStatus.PARTIAL_SUCCESS
                for nombre, t in resultado.timings.items():
                    etapas[nombre] = round(etapas.get(nombre, 0) + sum(t.times), 2)
            finally:
                # Las páginas del resultado (imágenes renderizadas, celdas, lectores) son lo más
                # pesado: se sueltan antes de devolver la memoria al sistema.
                del resultado
                memoria = liberar_memoria()
            if len(bloques) > 1:
                registro.info("docling: bloque páginas %d-%d de %d, memoria_mb=%s", desde, hasta, total, memoria)
            if parcial:
                break
        segundos = time.perf_counter() - inicio

    return ResultadoDocling(
        documentos=documentos,
        celdas=celdas,
        paginas_total=total,
        paginas_leidas=paginas_leidas,
        parcial=parcial,
        confianza_ocr=ponderada / caracteres_ocr if caracteres_ocr else None,
        caracteres_ocr=caracteres_ocr,
        segundos=segundos,
        etapas=etapas,
        motor_ocr=config.ocr_motor,
        lector=lector,
        memoria_mb=memoria,
    )
