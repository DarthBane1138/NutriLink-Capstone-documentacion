"""Normalización de las imágenes (tipo C) antes de Docling."""

import io

import pytest
from PIL import Image

from procesador import imagenes
from procesador.clasificador import clasificar
from procesador.errores import NoProcesable


def _guardar(imagen: Image.Image, formato: str, **opciones) -> bytes:
    buf = io.BytesIO()
    imagen.save(buf, formato, **opciones)
    return buf.getvalue()


def _hoja(ancho: int = 300, alto: int = 400) -> Image.Image:
    """Una hoja blanca, vertical, con una franja negra arriba para saber cuál es su orientación."""
    hoja = Image.new("RGB", (ancho, alto), (255, 255, 255))
    hoja.paste((0, 0, 0), (0, 0, ancho, alto // 10))
    return hoja


def test_aplica_la_orientacion_exif(config):
    exif = Image.Exif()
    exif[0x0112] = 6  # girar 90° a la derecha para verla bien
    datos = _guardar(_hoja().transpose(Image.Transpose.ROTATE_90), "JPEG", exif=exif)
    n = imagenes.normalizar(datos, config)
    assert n.girada_exif
    assert n.imagen.size == (300, 400)  # vertical otra vez
    assert n.imagen.getpixel((150, 10)) < (60, 60, 60)  # la franja negra quedó arriba


def test_sin_exif_no_se_gira(config):
    n = imagenes.normalizar(_guardar(_hoja(), "PNG"), config)
    assert not n.girada_exif and n.imagen.size == (300, 400)


@pytest.mark.parametrize("formato", ["PNG", "JPEG", "WEBP"])
def test_sale_un_pdf_de_una_pagina_sin_texto_del_tamano_de_una_carta(config, formato):
    n = imagenes.normalizar(_guardar(_hoja(), formato), config)
    clasificacion = clasificar(n.pdf, config)
    assert (clasificacion.tipo, len(clasificacion.paginas)) == ("B", 1)  # solo imagen, como un escaneo
    assert n.dpi == pytest.approx(400 / 11)  # el lado mayor mide 11 pulgadas (792 puntos)


def test_la_transparencia_queda_sobre_blanco(config):
    transparente = Image.new("RGBA", (300, 400), (0, 0, 0, 0))
    transparente.paste((0, 0, 0, 255), (0, 0, 300, 40))
    n = imagenes.normalizar(_guardar(transparente, "PNG"), config)
    assert n.imagen.mode == "RGB"
    assert n.imagen.getpixel((150, 200)) == (255, 255, 255)
    assert n.imagen.getpixel((150, 10)) == (0, 0, 0)


def test_una_imagen_de_16_bits_no_queda_en_blanco(config):
    gris = Image.new("I;16", (300, 400), 65535)
    gris.paste(0, (0, 0, 300, 40))
    n = imagenes.normalizar(_guardar(gris, "PNG"), config)
    assert n.imagen.getpixel((150, 10)) == (0, 0, 0)
    assert n.imagen.getpixel((150, 200)) == (255, 255, 255)


def test_una_imagen_grande_se_reduce(config):
    n = imagenes.normalizar(_guardar(_hoja(3000, 4400), "JPEG"), config)
    assert max(n.imagen.size) == config.imagen_lado_maximo_px and n.reducida
    assert n.dpi == pytest.approx(config.imagen_lado_maximo_px / 11)


def test_una_imagen_chica_no_se_agranda(config):
    n = imagenes.normalizar(_guardar(_hoja(612, 792), "PNG"), config)
    assert n.imagen.size == (612, 792) and not n.reducida
    assert n.dpi == pytest.approx(72)


def test_el_tope_del_lado_es_configurable(config):
    chica = config.model_copy(update={"imagen_lado_maximo_px": 1000})
    assert max(imagenes.normalizar(_guardar(_hoja(1500, 2000), "PNG"), chica).imagen.size) == 1000


@pytest.mark.parametrize(
    "datos",
    [
        b"\x89PNG\r\n\x1a\n" + b"basura" * 100,  # firma de PNG, contenido roto
        b"\xff\xd8\xff" + b"\x00" * 50,  # JPEG truncado
        b"RIFF\x00\x00\x00\x00WEBPVP8 basura",
    ],
)
def test_imagen_danada_es_no_procesable(config, datos):
    with pytest.raises(NoProcesable) as exc:
        imagenes.normalizar(datos, config)
    assert (exc.value.codigo, exc.value.tipo_documento) == ("imagen_danada", "C")


def test_una_imagen_con_demasiados_pixeles_no_se_decodifica(config, monkeypatch):
    monkeypatch.setattr(imagenes, "TOPE_PIXELES", 100_000)
    with pytest.raises(NoProcesable) as exc:
        imagenes.normalizar(_guardar(_hoja(400, 400), "PNG"), config)
    assert exc.value.codigo == "imagen_danada"
