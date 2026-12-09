"""PDF e imágenes sintéticos para probar el clasificador, generados con reportlab y Pillow."""

import io

from PIL import Image
from reportlab.lib.pagesizes import letter
from reportlab.lib.pdfencrypt import StandardEncryption
from reportlab.lib.utils import ImageReader
from reportlab.pdfbase.pdfmetrics import stringWidth
from reportlab.pdfgen import canvas

ANCHO, ALTO = letter

LINEAS_EXAMEN = [
    "Laboratorio Clínico Simulado · Informe de resultados",
    "Paciente: Juan Pérez   RUT: 12.345.678-9   Fecha: 01/09/2026",
    "Examen            Resultado   Unidad   Valor de referencia",
    "Glucosa           110 *       mg/dL    70 - 100",
    "Colesterol total  185         mg/dL    < 200",
]


def _imagen(ancho: int = 200, alto: int = 200, formato: str = "PNG") -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (ancho, alto), (200, 200, 200)).save(buf, format=formato)
    return buf.getvalue()


def png() -> bytes:
    return _imagen(formato="PNG")


def jpeg() -> bytes:
    return _imagen(formato="JPEG")


def webp() -> bytes:
    return _imagen(formato="WEBP")


def _texto(c: canvas.Canvas, lineas: list[str] = LINEAS_EXAMEN) -> None:
    y = ALTO - 72
    for linea in lineas:
        c.drawString(72, y, linea)
        y -= 16


def _imagen_en(c: canvas.Canvas, fraccion: float) -> None:
    """Dibuja una imagen cuadrada que cubre `fraccion` del área de la página, abajo a la izquierda."""
    lado = (fraccion * ANCHO * ALTO) ** 0.5
    c.drawImage(ImageReader(io.BytesIO(png())), 36, 36, width=lado, height=lado)


def _curvas(c: canvas.Canvas) -> None:
    for i in range(10):
        c.bezier(72, 100 + i * 40, 200, 150 + i * 40, 300, 50 + i * 40, 500, 100 + i * 40)


def pdf(*paginas: str, encrypt: StandardEncryption | None = None) -> bytes:
    """Un PDF con una página por cada descripción:

    "texto", "texto+logo" (imagen del 2 %), "texto+imagen" (imagen del 30 %), "imagen" (página completa),
    "curvas" (solo trazos), "vacia" y "pie" (solo "Página 2 de 2", bajo el mínimo de caracteres).
    """
    buf = io.BytesIO()
    c = canvas.Canvas(buf, pagesize=letter, encrypt=encrypt)
    for pagina in paginas:
        if pagina == "texto":
            _texto(c)
        elif pagina == "texto+logo":
            _texto(c)
            _imagen_en(c, 0.02)
        elif pagina == "texto+imagen":
            _texto(c)
            _imagen_en(c, 0.30)
        elif pagina == "imagen":
            c.drawImage(ImageReader(io.BytesIO(png())), 0, 0, width=ANCHO, height=ALTO)
        elif pagina == "curvas":
            _curvas(c)
        elif pagina == "pie":
            c.drawString(ANCHO / 2, 36, "Página 2 de 2")
        elif pagina != "vacia":
            raise ValueError(pagina)
        c.showPage()
    c.save()
    return buf.getvalue()


class N(str):
    """Celda o línea en negrita para `pdf_tabla`."""


COLUMNAS_X = [72, 230, 320, 400]


def pdf_tabla(
    filas: list[list[str]],
    *,
    bordes: bool = False,
    antes: list[str] = ("Laboratorio Simulado · Informe de resultados",),
    despues: list[str] = (),
    titulo: str | None = None,
    x: list[float] = COLUMNAS_X,
    paginas: int = 1,
) -> bytes:
    """Un examen con una tabla. Cada celda es un texto; con "\\n" ocupa varias líneas, y si es N(...)
    va en negrita. Con bordes=True se dibuja la grilla de la tabla."""
    buf = io.BytesIO()
    c = canvas.Canvas(buf, pagesize=letter)
    derecha = 560
    for _ in range(paginas):
        y = ALTO - 60
        if titulo:
            c.setFont("Helvetica-Bold", 16)
            c.drawString(72, y, titulo)
            y -= 26
        for texto in antes:
            c.setFont("Helvetica-Bold" if isinstance(texto, N) else "Helvetica", 9)
            c.drawString(72, y, texto)
            y -= 13
        y -= 12
        for fila in filas:
            lineas_fila = max(len(celda.split("\n")) for celda in fila)
            alto = lineas_fila * 10 + 6
            for i, celda in enumerate(fila):
                if bordes:
                    fin = x[i + 1] - 6 if i + 1 < len(x) else derecha
                    c.rect(x[i] - 6, y - alto + 9, fin - (x[i] - 6), alto, stroke=1, fill=0)
                c.setFont("Helvetica-Bold" if isinstance(celda, N) else "Helvetica", 9)
                for k, linea in enumerate(celda.split("\n")):
                    c.drawString(x[i], y - k * 10, linea)
            y -= alto
        y -= 12
        for texto in despues:
            c.setFont("Helvetica-Bold" if isinstance(texto, N) else "Helvetica", 9)
            c.drawString(72, y, texto)
            y -= 13
        c.showPage()
    c.save()
    return buf.getvalue()


FILAS_EXAMEN = [
    ["Examen", "Resultado", "Unidad", "Valor de referencia"],
    ["Glucosa", "110 *", "mg/dL", "70 - 100"],
    ["Colesterol total", "185", "mg/dL", "< 200"],
]


def pdf_examen(**opciones) -> bytes:
    """Un examen tipo A mínimo que pasa la validación."""
    return pdf_tabla(FILAS_EXAMEN, **opciones)


def pdf_no_examen() -> bytes:
    """Un PDF con texto y tabla que no es un examen de laboratorio."""
    filas = [["Producto", "Cantidad", "Precio"], ["Pan", "2", "1.500"], ["Leche", "1", "990"]]
    return pdf_tabla(filas, antes=["Lista de compras del mes"])


def pdf_examen_completo() -> bytes:
    """Un examen con bordes y varias filas, con el texto de un examen real corto (para Docling)."""
    return pdf_tabla(
        FILAS_DOCLING,
        bordes=True,
        titulo="Laboratorio Simulado",
        antes=["Informe de resultados", "Paciente: Juan Pérez   RUT: 12.345.678-9", "Fecha de toma de muestra: 01/09/2026"],
        despues=["(*) Resultado fuera del rango de referencia."],
    )


def pdf_examen_sin_tablas() -> bytes:
    return pdf_tabla(
        [],
        antes=[
            "Laboratorio Simulado · Informe de resultados",
            "Glucosa: 95 mg/dL (referencia 70 - 100)",
            "Colesterol total: 180 mg/dL (referencia < 200)",
        ],
    )


def pdf_con_texto_rotado() -> bytes:
    buf = io.BytesIO()
    c = canvas.Canvas(buf, pagesize=letter)
    _texto(c)
    c.saveState()
    c.translate(300, 400)
    c.rotate(45)
    c.setFont("Helvetica", 40)
    c.drawString(0, 0, "COPIA SIMULADA")
    c.restoreState()
    c.showPage()
    c.save()
    return buf.getvalue()


def pdf_lado_a_lado() -> bytes:
    """Un pie con dos bloques lado a lado y líneas desfasadas."""
    buf = io.BytesIO()
    c = canvas.Canvas(buf, pagesize=letter)
    _texto(c)
    c.setFont("Helvetica", 9)
    for i, linea in enumerate(["Validado por: TM Ana Pérez", "Registro N° 12.345", "Validación: 01/09/2026"]):
        c.drawString(72, 150 - i * 12, linea)
    for i, linea in enumerate(["Documento ficticio", "Página 1 de 1"]):
        c.drawString(420, 144 - i * 12, linea)
    c.showPage()
    c.save()
    return buf.getvalue()


def pdf_etiqueta_montada() -> bytes:
    """Datos del paciente en cuatro columnas sin bordes, con una etiqueta en negrita que se monta
    0,16 em sobre su valor, como en perfil_bioquimico_ejemplo.pdf."""
    etiqueta = "Fecha toma de muestra:"
    x_valor = 57 + stringWidth(etiqueta, "Helvetica-Bold", 9) - 0.16 * 9
    filas = [
        [N("Paciente:"), "PÉREZ SOTO, JUAN", N("N° Orden:"), "2026-0458721"],
        [N("Sexo:"), "Masculino", N("Previsión:"), "FONASA B"],
        [N(etiqueta), "18-09-2026 08:12", N("Fecha de emisión:"), "18-09-2026 17:40"],
        [N("Tipo de muestra:"), "Suero", N("Condición:"), "Ayuno 10 horas"],
    ]
    return pdf_tabla(filas, x=[57, x_valor, x_valor + 165, x_valor + 260])


def _una_linea(dibujar) -> bytes:
    buf = io.BytesIO()
    c = canvas.Canvas(buf, pagesize=letter)
    dibujar(c)
    c.showPage()
    c.save()
    return buf.getvalue()


def pdf_letras_apretadas() -> bytes:
    """Letras con espaciado negativo: se traslapan 0,13 em, como con el kerning, sin cambiar de fuente."""

    def dibujar(c: canvas.Canvas) -> None:
        texto = c.beginText(72, ALTO - 72)
        texto.setFont("Helvetica-Bold", 9)
        texto.setCharSpace(-1.2)
        texto.textLine("Hemoglobina glicosilada")
        c.drawText(texto)

    return _una_linea(dibujar)


def pdf_negrita_pegada() -> bytes:
    """Una marca en negrita pegada a su valor, sin traslaparse, como «H7,6» en Mapocho."""

    def dibujar(c: canvas.Canvas) -> None:
        c.setFont("Helvetica-Bold", 9)
        c.drawString(72, ALTO - 72, "H")
        c.setFont("Helvetica", 9)
        c.drawString(72 + stringWidth("H", "Helvetica-Bold", 9), ALTO - 72, "7,6")

    return _una_linea(dibujar)


def png_examen(dpi: int = 150) -> bytes:
    """pdf_examen_completo como imagen PNG, como una captura de pantalla."""
    import pypdfium2 as pdfium

    buf = io.BytesIO()
    pdfium.PdfDocument(pdf_examen_completo())[0].render(scale=dpi / 72).to_pil().save(buf, "PNG")
    return buf.getvalue()


TITULO_DOCLING = "Laboratorio Simulado · Informe de resultados"
FILAS_DOCLING = [
    ["Examen", "Resultado", "Unidad", "Valor de referencia"],
    ["Glucosa", "110 *", "mg/dL", "70 - 100"],
    ["Colesterol total", "185", "mg/dL", "< 200"],
    ["Triglicéridos", "142", "mg/dL", "< 150"],
    ["Creatinina", "0,95", "mg/dL", "0,70 - 1,20"],
    ["Ácido úrico", "6,8", "mg/dL", "3,5 - 7,2"],
]


def documento_docling(vacio: bool = False, titulo: str = TITULO_DOCLING, filas: list[list[str]] = FILAS_DOCLING):
    """Un DoclingDocument de un examen: un título y una tabla. Con `vacio`, solo la página, como
    cuando Docling no encuentra texto."""
    from docling_core.types.doc import BoundingBox, CoordOrigin, DoclingDocument, ProvenanceItem, Size, TableCell, TableData

    def prov(t: float, b: float) -> ProvenanceItem:
        caja = BoundingBox(l=72, t=t, r=540, b=b, coord_origin=CoordOrigin.TOPLEFT)
        return ProvenanceItem(page_no=1, bbox=caja, charspan=(0, 0))

    doc = DoclingDocument(name="examen")
    doc.add_page(page_no=1, size=Size(width=ANCHO, height=ALTO))
    if vacio:
        return doc
    doc.add_heading(titulo, prov=prov(60, 80))
    if filas:
        celdas = [
            TableCell(text=texto, start_row_offset_idx=f, end_row_offset_idx=f + 1, start_col_offset_idx=c, end_col_offset_idx=c + 1)
            for f, fila in enumerate(filas)
            for c, texto in enumerate(fila)
        ]
        doc.add_table(data=TableData(table_cells=celdas, num_rows=len(filas), num_cols=len(filas[0])), prov=prov(100, 300))
    return doc


def lineas_docling(titulo: str = TITULO_DOCLING, filas: list[list[str]] = FILAS_DOCLING) -> dict:
    """Las líneas de la página de documento_docling, como las entrega Docling (para la cobertura)."""
    from procesador.docling_cpu import Celda

    lineas = [titulo] + [" ".join(fila) for fila in filas]
    return {1: [Celda(texto, 72, 60 + 20 * i, 540, 70 + 20 * i) for i, texto in enumerate(lineas)]}


def pdf_con_clave() -> bytes:
    return pdf("texto", encrypt=StandardEncryption("usuario", "dueno"))


def pdf_solo_clave_de_dueno() -> bytes:
    """Cifrado sin clave de apertura (solo restricciones): se lee igual."""
    return pdf("texto", encrypt=StandardEncryption("", "dueno"))
