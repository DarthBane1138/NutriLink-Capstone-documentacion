"""Arma exámenes derivados B, C, D1 y D2 a partir de los PDF tipo A de tests/ejemplos.

Uso:  .venv\\Scripts\\python scripts\\derivar_ejemplos.py [--origen DIR] [--destino DIR]

Los derivados quedan en tests/ejemplos/derivados/, que no se versiona y se regenera completa cada
vez. Cada nombre es <tipo>[-<variante>]_<nombre del original>: el prefijo dice qué tipo debe dar el
clasificador, y el resto, contra qué Markdown aprobado se compara. Son reproducibles: el ruido usa
una semilla fija por archivo. Ver "Datos de prueba" en ../propuesta-lectura-examenes.md.
"""

import argparse
import io
import random
import sys
import unicodedata
from pathlib import Path

import pdfplumber
import pypdfium2 as pdfium
import pypdfium2.raw as pdfium_c
from PIL import Image, ImageChops, ImageFilter

RAIZ = Path(__file__).resolve().parent.parent
DPI_ESCANEO = 200
DPI_IMAGEN = 150
BLANCO = (255, 255, 255)
MESA = (96, 84, 72)  # fondo de la foto simulada

# Qué exámenes llevan cada variante, por una parte de su nombre. Las variantes cuyo examen no está
# se omiten. Los B y los C limpios se arman para todos.
VARIANTES = {
    "b-72dpi": ["Andes Sur"],
    "c-exif": ["Pehuén"],
    "c-foto": ["Andes Sur", "Costa Austral"],
    "c-borrosa": ["Andes Sur"],
    "c-72dpi": ["Andes Sur"],
    "c-inclinada": ["Andes Sur"],
    "d1": ["Mapocho", "perfil_bioquimico"],
    "d2-tabla": ["Andes Sur", "quillay", "Mapocho"],
    "d2-ocr": ["Pehuén", "tricahue"],
}
# Los C limpios alternan formato entre exámenes.
FORMATOS_C = [("png", "PNG"), ("jpg", "JPEG"), ("webp", "WEBP")]


def _normal(texto: str) -> str:
    return unicodedata.normalize("NFC", texto).casefold()


def _lleva(variante: str, original: Path) -> bool:
    return any(_normal(parte) in _normal(original.stem) for parte in VARIANTES[variante])


# --- Imágenes ----------------------------------------------------------------------------


def renderizar(pagina: pdfium.PdfPage, dpi: int) -> Image.Image:
    return pagina.render(scale=dpi / 72).to_pil().convert("RGB")


def escanear(imagen: Image.Image, semilla: str, inclinar: bool = True) -> Image.Image:
    """Gris, una leve inclinación y un poco de ruido, como un escáner de oficina."""
    gris = imagen.convert("L")
    if inclinar:
        gris = gris.rotate(0.4, resample=Image.Resampling.BICUBIC, fillcolor=255)
    ruido = Image.frombytes("L", gris.size, random.Random(semilla).randbytes(gris.width * gris.height))
    return ImageChops.subtract(gris, ruido.point(lambda v: v // 12))


def _resolver(filas: list[list[float]], valores: list[float]) -> list[float]:
    """Gauss-Jordan con pivoteo parcial, para el sistema de 8 x 8 de la perspectiva."""
    n = len(valores)
    m = [fila + [valor] for fila, valor in zip(filas, valores)]
    for col in range(n):
        pivote = max(range(col, n), key=lambda r: abs(m[r][col]))
        m[col], m[pivote] = m[pivote], m[col]
        for r in range(n):
            if r != col:
                factor = m[r][col] / m[col][col]
                m[r] = [a - factor * b for a, b in zip(m[r], m[col])]
    return [m[i][n] / m[i][i] for i in range(n)]


def _perspectiva(destino: list[tuple[float, float]], origen: list[tuple[float, float]]) -> list[float]:
    """Coeficientes de Image.transform(PERSPECTIVE): llevan cada punto de la foto (destino) al
    punto de la página (origen)."""
    filas, valores = [], []
    for (x, y), (u, v) in zip(destino, origen):
        filas.append([x, y, 1, 0, 0, 0, -u * x, -u * y])
        valores.append(u)
        filas.append([0, 0, 0, x, y, 1, -v * x, -v * y])
        valores.append(v)
    return _resolver(filas, valores)


def foto(imagen: Image.Image) -> Image.Image:
    """La hoja sobre una mesa, en perspectiva (la cámara inclinada), con luz dispareja y un leve
    desenfoque."""
    w, h = imagen.size
    margen = round(0.08 * w)
    lienzo = (w + 2 * margen, h + 2 * margen)
    esquinas = [
        (margen + 0.06 * w, margen + 0.02 * h),
        (margen + 0.95 * w, margen),
        (margen + w, margen + h),
        (margen - 0.01 * w, margen + 0.98 * h),
    ]
    coeficientes = _perspectiva(esquinas, [(0, 0), (w, 0), (w, h), (0, h)])
    hoja = imagen.transform(lienzo, Image.Transform.PERSPECTIVE, coeficientes, Image.Resampling.BICUBIC, fillcolor=MESA)
    # Más oscuro hacia abajo, como con la luz del techo detrás de quien toma la foto.
    luz = Image.linear_gradient("L").resize(lienzo).point(lambda v: 255 - round(v * 0.3))
    return ImageChops.multiply(hoja, luz.convert("RGB")).filter(ImageFilter.GaussianBlur(0.8))


def con_exif_girada(imagen: Image.Image, destino: Path) -> None:
    """Guarda los píxeles girados 90° a la izquierda, con EXIF Orientation = 6 (girar 90° a la
    derecha para verla bien), como una foto tomada con el celular de lado."""
    exif = Image.Exif()
    exif[0x0112] = 6
    imagen.transpose(Image.Transpose.ROTATE_90).save(destino, "JPEG", quality=90, exif=exif)


# --- PDF ---------------------------------------------------------------------------------


def pdf_de_imagenes(imagenes: list[Image.Image], dpi: int) -> bytes:
    buf = io.BytesIO()
    imagenes[0].save(buf, "PDF", resolution=dpi, save_all=True, append_images=imagenes[1:])
    return buf.getvalue()


def escaneado(original: Path, dpi: int, semilla: str) -> bytes:
    pdf = pdfium.PdfDocument(original)
    imagenes = [escanear(renderizar(pagina, dpi), f"{semilla}-{n}") for n, pagina in enumerate(pdf)]
    return pdf_de_imagenes(imagenes, dpi)


def _imagen_jpeg(pdf: pdfium.PdfDocument, imagen: Image.Image) -> pdfium.PdfImage:
    buf = io.BytesIO()
    imagen.save(buf, "JPEG", quality=85)
    buf.seek(0)
    objeto = pdfium.PdfImage.new(pdf)
    objeto.load_jpeg(buf, inline=True)
    return objeto


def _franja_de_tabla(original: Path, alto: float) -> tuple[float, float]:
    """Franja horizontal de la página 1, en puntos desde arriba, de ~35 % a ~75 % del alto, con
    los bordes en huecos entre líneas de texto. Ahí suele estar la tabla de resultados."""
    with pdfplumber.open(original) as pdf:
        ocupado = sorted((c["top"], c["bottom"]) for c in pdf.pages[0].chars if c["text"].strip())
    huecos = []
    fin = ocupado[0][1]
    for top, bottom in ocupado[1:]:
        if top > fin:
            huecos.append((fin + top) / 2)
        fin = max(fin, bottom)
    return min(huecos, key=lambda y: abs(y - 0.35 * alto)), min(huecos, key=lambda y: abs(y - 0.75 * alto))


def tabla_como_imagen(original: Path) -> bytes:
    """La página 1 con la franja de la tabla cambiada por su imagen: el texto de la franja se
    quita y queda solo en la imagen, como una tabla pegada desde otro programa."""
    pdf = pdfium.PdfDocument(original)
    pagina = pdf[0]
    ancho, alto = pagina.get_size()
    arriba, abajo = _franja_de_tabla(original, alto)
    escala = DPI_ESCANEO / 72
    recorte = renderizar(pagina, DPI_ESCANEO).crop((0, round(arriba * escala), round(ancho * escala), round(abajo * escala)))

    textos = list(pagina.get_objects(filter=[pdfium_c.FPDF_PAGEOBJ_TEXT], max_depth=0))
    for objeto in textos:
        _, y0, _, y1 = objeto.get_bounds()
        centro = alto - (y0 + y1) / 2  # desde arriba, como pdfplumber
        if arriba <= centro <= abajo:
            pagina.remove_obj(objeto)

    imagen = _imagen_jpeg(pdf, recorte)
    imagen.set_matrix(pdfium.PdfMatrix().scale(ancho, abajo - arriba).translate(0, alto - abajo))
    pagina.insert_obj(imagen)
    pagina.gen_content()
    buf = io.BytesIO()
    pdf.save(buf)
    return buf.getvalue()


def con_capa_ocr(original: Path, semilla: str) -> bytes:
    """La página tapada por su imagen escaneada, con el texto debajo: lo mismo que deja OCRmyPDF
    (una imagen con una capa de texto invisible), pero con el texto exacto."""
    pdf = pdfium.PdfDocument(original)
    for n, pagina in enumerate(pdf):
        ancho, alto = pagina.get_size()
        escaneo = escanear(renderizar(pagina, DPI_ESCANEO), f"{semilla}-{n}", inclinar=False)
        imagen = _imagen_jpeg(pdf, escaneo)
        imagen.set_matrix(pdfium.PdfMatrix().scale(ancho, alto))
        pagina.insert_obj(imagen)
        pagina.gen_content()
    buf = io.BytesIO()
    pdf.save(buf)
    return buf.getvalue()


def mixto(original: Path, b: bytes) -> bytes:
    """La página 1 con su texto y las demás escaneadas (tomadas del B del mismo examen)."""
    nuevo = pdfium.PdfDocument.new()
    nuevo.import_pages(pdfium.PdfDocument(original), [0])
    escaneo = pdfium.PdfDocument(b)
    nuevo.import_pages(escaneo, list(range(1, len(escaneo))))
    buf = io.BytesIO()
    nuevo.save(buf)
    return buf.getvalue()


# --- Armado ------------------------------------------------------------------------------


def derivar(original: Path, indice: int, destino: Path) -> list[Path]:
    nombre = original.stem
    escritos: list[Path] = []

    def escribir(archivo: str, datos: bytes | None = None, imagen: Image.Image | None = None, formato: str = "") -> None:
        ruta = destino / archivo
        if datos is not None:
            ruta.write_bytes(datos)
        elif imagen is not None:
            imagen.save(ruta, formato, **({"quality": 90} if formato in ("JPEG", "WEBP") else {}))
        escritos.append(ruta)

    b = escaneado(original, DPI_ESCANEO, f"b_{nombre}")
    escribir(f"b_{nombre}.pdf", b)
    if _lleva("b-72dpi", original):
        escribir(f"b-72dpi_{nombre}.pdf", escaneado(original, 72, f"b-72dpi_{nombre}"))

    pagina = pdfium.PdfDocument(original)[0]
    imagen = renderizar(pagina, DPI_IMAGEN)
    extension, formato = FORMATOS_C[indice % len(FORMATOS_C)]
    escribir(f"c_{nombre}.{extension}", imagen=imagen, formato=formato)
    if _lleva("c-exif", original):
        con_exif_girada(imagen, destino / f"c-exif_{nombre}.jpg")
        escritos.append(destino / f"c-exif_{nombre}.jpg")
    if _lleva("c-foto", original):
        escribir(f"c-foto_{nombre}.jpg", imagen=foto(imagen), formato="JPEG")
    if _lleva("c-borrosa", original):
        escribir(f"c-borrosa_{nombre}.jpg", imagen=imagen.filter(ImageFilter.GaussianBlur(2.2)), formato="JPEG")
    if _lleva("c-72dpi", original):
        escribir(f"c-72dpi_{nombre}.png", imagen=renderizar(pagina, 72), formato="PNG")
    if _lleva("c-inclinada", original):
        inclinada = imagen.rotate(7, resample=Image.Resampling.BICUBIC, expand=True, fillcolor=BLANCO)
        escribir(f"c-inclinada_{nombre}.jpg", imagen=inclinada, formato="JPEG")

    if _lleva("d1", original):
        if len(pdfium.PdfDocument(original)) < 2:
            print(f"  (sin d1 para {nombre}: tiene una sola página)")
        else:
            escribir(f"d1_{nombre}.pdf", mixto(original, b))
    if _lleva("d2-tabla", original):
        escribir(f"d2-tabla_{nombre}.pdf", tabla_como_imagen(original))
    if _lleva("d2-ocr", original):
        escribir(f"d2-ocr_{nombre}.pdf", con_capa_ocr(original, f"d2-ocr_{nombre}"))
    return escritos


def main(argv: list[str] | None = None) -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(prog="python scripts\\derivar_ejemplos.py", description=__doc__.splitlines()[0])
    parser.add_argument("--origen", type=Path, default=RAIZ / "tests" / "ejemplos", help="carpeta con los PDF tipo A")
    parser.add_argument("--destino", type=Path, default=RAIZ / "tests" / "ejemplos" / "derivados")
    args = parser.parse_args(argv)

    originales = sorted(args.origen.glob("*.pdf"))
    if not originales:
        print(f"No hay PDF en {args.origen}.")
        return 1
    args.destino.mkdir(parents=True, exist_ok=True)
    viejos = [p for p in args.destino.iterdir() if p.is_file()]
    for p in viejos:
        p.unlink()

    total = 0
    for indice, original in enumerate(originales):
        print(original.name)
        for ruta in derivar(original, indice, args.destino):
            print(f"  {ruta.name}  ({ruta.stat().st_size / 1024:,.0f} KB)")
            total += 1
    print(f"{total} derivados en {args.destino} (se borraron {len(viejos)} anteriores).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
