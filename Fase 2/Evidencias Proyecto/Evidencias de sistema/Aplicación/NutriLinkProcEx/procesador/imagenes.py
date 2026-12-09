"""Normalización de las imágenes (tipo C) antes de pasarlas a Docling.

Es la rama IMAGEN del paso 4 del esquema detallado de ../propuesta-lectura-examenes.md:
- aplica la orientación EXIF (una foto tomada con el celular de lado);
- pasa a RGB, con la transparencia sobre blanco (y baja a 8 bits las imágenes de 16);
- ajusta la resolución: reduce el lado mayor a IMAGEN_LADO_MAXIMO_PX y fija un DPI con el que el
  lado mayor mide 11 pulgadas, como una hoja carta. Docling lee el OCR a 216 dpi sobre el tamaño
  de la página, así que cualquier imagen se lee con la misma resolución;
- la entrega como un PDF de una página: pasa por el mismo convertidor que un PDF escaneado (B), sin
  cargar otros modelos.
"""

import io
from dataclasses import dataclass

from PIL import Image, ImageOps, UnidentifiedImageError

from procesador.config import Config
from procesador.errores import NoProcesable

# Tope de píxeles antes de decodificar: una foto de celular tiene de 12 a 50 megapíxeles, y un PNG
# chico en bytes puede declarar muchos más para agotar la memoria.
TOPE_PIXELES = 100_000_000
# Lado mayor de una hoja carta, en pulgadas.
_LADO_PAGINA = 11
_CALIDAD_JPEG = 95  # la imagen va comprimida en JPEG dentro del PDF


@dataclass(frozen=True)
class ImagenNormalizada:
    pdf: bytes
    imagen: Image.Image
    tamano_original: tuple[int, int]
    dpi: float
    girada_exif: bool

    @property
    def reducida(self) -> bool:
        return max(self.imagen.size) < max(self.tamano_original)


def _danada() -> NoProcesable:
    return NoProcesable("imagen_danada", "La imagen está dañada o no se puede leer.", tipo_documento="C")


def _a_rgb(imagen: Image.Image) -> Image.Image:
    if imagen.mode in ("I", "I;16", "I;16B", "I;16L", "I;16N"):
        imagen = imagen.convert("I").point(lambda v: v * (1 / 256)).convert("L")
    if imagen.mode in ("RGBA", "LA", "PA") or (imagen.mode == "P" and "transparency" in imagen.info):
        con_alfa = imagen.convert("RGBA")
        fondo = Image.new("RGB", con_alfa.size, (255, 255, 255))
        fondo.paste(con_alfa, mask=con_alfa.getchannel("A"))
        return fondo
    return imagen.convert("RGB")


def normalizar(datos: bytes, config: Config) -> ImagenNormalizada:
    lado_maximo = config.imagen_lado_maximo_px
    try:
        imagen = Image.open(io.BytesIO(datos))
        tamano_original = imagen.size
        if imagen.width * imagen.height > TOPE_PIXELES:
            raise _danada()
        # En un JPEG grande, decodifica directo a un tamaño menor (1/2, 1/4 u 1/8): ahorra memoria.
        imagen.draft("RGB", (lado_maximo, lado_maximo))
        imagen.load()
        girada = imagen.getexif().get(0x0112, 1) not in (1, None)
        imagen = _a_rgb(ImageOps.exif_transpose(imagen))
    except NoProcesable:
        raise
    except (UnidentifiedImageError, OSError, SyntaxError, ValueError, Image.DecompressionBombError) as exc:
        raise _danada() from exc

    if max(imagen.size) > lado_maximo:
        escala = lado_maximo / max(imagen.size)
        imagen = imagen.resize((round(imagen.width * escala), round(imagen.height * escala)), Image.Resampling.LANCZOS)

    dpi = max(imagen.size) / _LADO_PAGINA
    buf = io.BytesIO()
    imagen.save(buf, "PDF", resolution=dpi, quality=_CALIDAD_JPEG)
    return ImagenNormalizada(buf.getvalue(), imagen, tamano_original, dpi, girada)
