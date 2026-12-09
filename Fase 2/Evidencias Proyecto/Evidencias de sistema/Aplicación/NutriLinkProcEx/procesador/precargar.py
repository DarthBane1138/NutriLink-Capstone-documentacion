"""Descarga y carga los modelos de Docling, y prueba la ruta Docling con un examen sintético.

Uso:  python -m procesador.precargar

Lo corre el Dockerfile al construir la imagen: así los modelos (unos 570 MB) quedan dentro de ella y
un arranque en frío no los baja de internet. La prueba convierte una imagen con texto con los dos
lectores de PDF; si falta una librería del sistema o el OCR no lee nada, la construcción falla ahí
y no al procesar el primer examen. No necesita PROCESADOR_API_KEY.
"""

import io
import sys
import time

from PIL import Image, ImageDraw, ImageFont

from procesador import docling_cpu, imagenes
from procesador.config import Config

_LINEAS = ["Laboratorio de prueba", "Glucosa 95 mg/dL", "Colesterol total 180 mg/dL"]


def _imagen_de_prueba() -> bytes:
    imagen = Image.new("RGB", (1275, 1650), "white")
    dibujo = ImageDraw.Draw(imagen)
    fuente = ImageFont.load_default(size=48)
    for i, linea in enumerate(_LINEAS):
        dibujo.text((120, 160 + i * 110), linea, fill="black", font=fuente)
    buf = io.BytesIO()
    imagen.save(buf, "PNG")
    return buf.getvalue()


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    config = Config(_env_file=None)
    if problema := docling_cpu.motor_no_disponible(config):
        print(f"OCR_MOTOR={config.ocr_motor} no está disponible: {problema}.")
        return 1

    print(f"Cargando los modelos de Docling ({config.ocr_motor}, {config.docling_hilos} hilos)...", flush=True)
    print(f"  listo en {docling_cpu.precargar(config):.1f} s", flush=True)

    pdf = imagenes.normalizar(_imagen_de_prueba(), config).pdf
    for con_texto in (False, True):
        lector = docling_cpu.elegir_lector(config, con_texto)
        inicio = time.perf_counter()
        r = docling_cpu.convertir_pdf(pdf, config, con_texto=con_texto)
        print(f"  prueba con {lector}: {r.caracteres_ocr} caracteres leídos con OCR en {time.perf_counter() - inicio:.1f} s")
        if r.caracteres_ocr < 20:
            print("  El OCR no leyó el texto de prueba: la imagen no está lista.")
            return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
