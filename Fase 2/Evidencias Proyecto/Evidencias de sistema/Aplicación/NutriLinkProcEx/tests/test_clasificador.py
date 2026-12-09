import re
from pathlib import Path

import pytest

from procesador.clasificador import clasificar, detectar_formato
from procesador.config import Config
from procesador.errores import NoProcesable
from tests import sinteticos

EJEMPLOS = Path(__file__).parent / "ejemplos"


@pytest.mark.parametrize(
    ("paginas", "tipo"),
    [
        (["texto"], "A"),
        (["texto", "texto"], "A"),
        (["texto+logo"], "A"),  # un logo chico no cuenta como imagen grande
        (["texto", "pie"], "A"),  # una página casi vacía no cuenta
        (["texto", "vacia"], "A"),
        (["imagen"], "B"),
        (["imagen", "imagen"], "B"),
        (["curvas"], "B"),  # texto convertido a trazos: el algoritmo A no lo puede leer
        (["texto", "imagen"], "D1"),
        (["imagen", "texto+imagen"], "D1"),  # si hay páginas sin texto, manda D1
        (["texto+imagen"], "D2"),
        (["texto", "texto+imagen"], "D2"),
    ],
)
def test_tipo_de_pdf(config, paginas, tipo):
    assert clasificar(sinteticos.pdf(*paginas), config).tipo == tipo


@pytest.mark.parametrize(("datos", "formato"), [(sinteticos.png(), "png"), (sinteticos.jpeg(), "jpeg"), (sinteticos.webp(), "webp")])
def test_imagen_es_tipo_c(config, datos, formato):
    clasificacion = clasificar(datos, config)
    assert (clasificacion.tipo, clasificacion.formato) == ("C", formato)


def test_pdf_con_bytes_antes_de_la_cabecera(config):
    assert clasificar(b"\r\n basura \r\n" + sinteticos.pdf("texto"), config).tipo == "A"


def test_pdf_solo_con_clave_de_dueno_se_lee(config):
    assert clasificar(sinteticos.pdf_solo_clave_de_dueno(), config).tipo == "A"


@pytest.mark.parametrize(
    ("datos", "codigo"),
    [
        (b"", "archivo_vacio"),
        (b"hola, esto es texto plano", "formato_no_soportado"),
        (b"PK\x03\x04 un docx o un zip", "formato_no_soportado"),
        (b"%PDF-1.4\n% sin nada mas\n", "pdf_danado"),
        (sinteticos.pdf("texto")[:300], "pdf_danado"),  # truncado
        (sinteticos.pdf_con_clave(), "pdf_protegido"),
        (sinteticos.pdf("vacia"), "pdf_sin_contenido"),
        (sinteticos.pdf("vacia", "pie"), "pdf_sin_contenido"),
    ],
)
def test_no_procesable(config, datos, codigo):
    with pytest.raises(NoProcesable) as exc:
        clasificar(datos, config)
    assert exc.value.codigo == codigo


def test_demasiadas_paginas(config):
    limitada = config.model_copy(update={"maximo_paginas": 2})
    with pytest.raises(NoProcesable) as exc:
        clasificar(sinteticos.pdf("texto", "texto", "texto"), limitada)
    assert exc.value.codigo == "demasiadas_paginas"


# --- Umbrales configurables --------------------------------------------------------------


def test_umbral_de_area_de_imagen(config):
    datos = sinteticos.pdf("texto+imagen")  # imagen del 30 % de la página
    assert clasificar(datos, config).tipo == "D2"
    assert clasificar(datos, config.model_copy(update={"clasificador_area_imagen": 0.5})).tipo == "A"


def test_umbral_de_caracteres(config):
    datos = sinteticos.pdf("texto", "pie")  # "Página 2 de 2": 11 caracteres
    assert clasificar(datos, config).tipo == "A"
    exigente = config.model_copy(update={"clasificador_min_caracteres": 1000})
    with pytest.raises(NoProcesable):
        clasificar(datos, exigente)  # ninguna página llega al mínimo y no hay imágenes


def test_umbrales_desde_variables_de_entorno(monkeypatch):
    monkeypatch.setenv("CLASIFICADOR_AREA_IMAGEN", "0.5")
    monkeypatch.setenv("CLASIFICADOR_MIN_CARACTERES", "10")
    config = Config(_env_file=None)
    assert (config.clasificador_area_imagen, config.clasificador_min_caracteres) == (0.5, 10)


def test_metricas_por_pagina(config):
    clasificacion = clasificar(sinteticos.pdf("texto", "texto+imagen", "vacia"), config)
    texto, con_imagen, vacia = clasificacion.paginas
    assert (texto.clase, texto.area_imagenes) == ("texto", 0)
    assert texto.caracteres >= config.clasificador_min_caracteres
    assert con_imagen.clase == "texto_con_imagen"
    assert con_imagen.area_imagenes == pytest.approx(0.30, abs=0.01)
    assert (vacia.clase, vacia.caracteres) == ("vacia", 0)


# --- Firma de bytes ----------------------------------------------------------------------


def test_la_firma_manda_sobre_la_extension():
    assert detectar_formato(sinteticos.png()) == "png"
    assert detectar_formato(sinteticos.pdf("texto")) == "pdf"


# --- Exámenes simulados (tests/ejemplos) -------------------------------------------------


@pytest.mark.parametrize("ruta", sorted(EJEMPLOS.glob("*.pdf")), ids=lambda r: r.name)
def test_examenes_simulados_son_tipo_a(config, ruta):
    assert clasificar(ruta.read_bytes(), config).tipo == "A"


# Derivados (scripts/derivar_ejemplos.py) y fotos: el prefijo del nombre dice el tipo esperado,
# por ejemplo b_..., c-foto_..., d2-tabla_...
_TIPO_POR_PREFIJO = {"b": "B", "c": "C", "d1": "D1", "d2": "D2"}
DERIVADOS_Y_FOTOS = [
    p
    for carpeta in ("derivados", "fotos")
    for p in sorted((EJEMPLOS / carpeta).glob("*"))
    if p.suffix.lower() in {".pdf", ".jpg", ".jpeg", ".png", ".webp"}
]


@pytest.mark.parametrize("ruta", DERIVADOS_Y_FOTOS, ids=lambda r: f"{r.parent.name}/{r.name}")
def test_derivados_y_fotos_tienen_el_tipo_de_su_prefijo(config, ruta):
    prefijo = re.match(r"([a-z0-9]+)[-_]", ruta.name.lower())
    assert prefijo and prefijo.group(1) in _TIPO_POR_PREFIJO, f"{ruta.name}: el nombre debe empezar con b, c, d1 o d2"
    assert clasificar(ruta.read_bytes(), config).tipo == _TIPO_POR_PREFIJO[prefijo.group(1)]
