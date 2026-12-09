"""Relectura del worker de la GPU con el VLM simulado: tipo, ruta vlm_gpu, Markdown desde DocTags y
la decisión entre listo, calidad_baja y no_procesable. No necesita GPU."""

import pytest
from PIL import Image

from procesador.clasificador import clasificar
from procesador.errores import NoProcesable
from tests import sinteticos
from worker_gpu import relectura, vlm
from worker_gpu.config import ConfigWorker

LEJOS = 10**9  # un límite que no se alcanza


@pytest.fixture
def config() -> ConfigWorker:
    return ConfigWorker(_env_file=None)


def doctags(titulo: str = sinteticos.TITULO_DOCLING, filas: list[list[str]] = sinteticos.FILAS_DOCLING) -> str:
    """Una página en DocTags, como la responde granite-docling: un título y una tabla (OTSL)."""
    tabla = ""
    if filas:
        celdas = "<nl>".join("".join(("<ched>" if f == 0 else "<fcel>") + texto for texto in fila) for f, fila in enumerate(filas))
        tabla = f"<otsl><loc_40><loc_60><loc_460><loc_300>{celdas}<nl></otsl>"
    return f"<doctag><section_header_level_1><loc_40><loc_20><loc_460><loc_40>{titulo}</section_header_level_1>{tabla}</doctag>"


def documento(texto_doctags: str):
    from docling_core.types.doc import DoclingDocument
    from docling_core.types.doc.document import DocTagsDocument

    imagen = Image.new("RGB", (612, 792), "white")
    return DoclingDocument.load_from_doctags(doctag_document=DocTagsDocument.from_doctags_and_image_pairs([texto_doctags], [imagen]))


def pagina(numero: int = 1, *, confianza: float | None = 0.9995, digitos: int = 40, cortada: bool = False) -> vlm.PaginaVlm:
    """Una página leída con todos sus dígitos a la misma probabilidad, `confianza`."""
    pares = ((confianza, digitos),) if confianza is not None and digitos else ()
    return vlm.PaginaVlm(
        numero=numero,
        segundos=1.0,
        tokens=8192 if cortada else 600,
        cortada=cortada,
        confianza=vlm.ConfianzaPagina(digitos, confianza, confianza, pares),
        marcas_negrita=0,
        vram_mb=1500,
    )


class VlmFalso:
    """Hace de vlm.convertir_pdf sin GPU: devuelve un examen fijo leído de DocTags y guarda los PDF
    que recibió. `cambios` ajusta los campos de ResultadoVlm."""

    def __init__(self):
        self.recibidos: list[bytes] = []
        self.cambios: dict = {}

    def __call__(self, datos: bytes, config: ConfigWorker, *, limite: float) -> vlm.ResultadoVlm:
        self.recibidos.append(datos)
        base = dict(documentos=[documento(doctags())], paginas=[pagina()], paginas_total=1, parcial=False, segundos=1.0)
        return vlm.ResultadoVlm(**{**base, **self.cambios})


@pytest.fixture
def vlm_falso(monkeypatch) -> VlmFalso:
    falso = VlmFalso()
    monkeypatch.setattr(vlm, "convertir_pdf", falso)
    return falso


def test_un_b_se_relee_con_el_vlm_y_sale_listo(config, vlm_falso):
    datos = sinteticos.pdf("imagen")
    r = relectura.releer(datos, "application/pdf", config, limite=LEJOS)
    assert (r.resultado, r.tipo_documento, r.ruta, r.aviso_calidad, r.motor) == ("listo", "B", "vlm_gpu", "gpu", vlm.motor(config))
    assert r.calidad == 0.9995
    assert "## Laboratorio Simulado · Informe de resultados" in r.markdown
    assert "| Glucosa | 110 \\* | mg/dL | 70 - 100 |" in r.markdown
    assert "**" not in r.markdown  # DocTags no trae negrita
    assert vlm_falso.recibidos == [datos]


@pytest.mark.parametrize(("modelo", "nombre"), [("granite_docling", "granite-docling-258M"), ("glm_ocr", "GLM-OCR"), ("lightonocr", "LightOnOCR-2-1B")])
def test_el_motor_cabe_en_el_contrato(config, modelo, nombre):
    motor = vlm.motor(config.model_copy(update={"vlm_modelo": modelo}))
    assert len(motor) <= 50 and motor.endswith(f"+ {nombre}")


def test_un_a_tambien_lo_lee_el_vlm(config, vlm_falso):
    datos = sinteticos.pdf_examen()
    r = relectura.releer(datos, None, config, limite=LEJOS)
    assert (r.tipo_documento, r.ruta) == ("A", "vlm_gpu")
    assert vlm_falso.recibidos == [datos]  # el PDF tal cual: el VLM lee la imagen de la página


@pytest.mark.parametrize("datos", [sinteticos.png(), sinteticos.jpeg(), sinteticos.webp()])
def test_una_imagen_llega_al_vlm_como_pdf_de_una_pagina(config, vlm_falso, datos):
    r = relectura.releer(datos, "image/png", config, limite=LEJOS)
    assert (r.tipo_documento, r.ruta) == ("C", "vlm_gpu")
    (recibido,) = vlm_falso.recibidos
    clasificacion = clasificar(recibido, config)
    assert (clasificacion.tipo, len(clasificacion.paginas)) == ("B", 1)


@pytest.mark.parametrize(
    ("cambios", "calidad", "falla"),
    [
        # El VLM dudó de los números: la confianza baja la calidad.
        ({"paginas": [pagina(confianza=0.9)]}, 0.9, "calidad 0.9000 < 0.999"),
        # Una de dos páginas llegó al tope de tokens (un bucle): esa página no cuenta como leída.
        ({"documentos": [documento(doctags())] * 2, "paginas": [pagina(1), pagina(2, cortada=True)], "paginas_total": 2}, 0.5, "calidad 0.5000"),
        # Se alcanzó el límite de la toma con una de dos páginas leídas.
        ({"paginas_total": 2, "parcial": True}, 0.5, "límite de tiempo: 1 de 2 páginas"),
    ],
)
def test_calidad_baja_sale_con_el_aviso_de_la_gpu(config, vlm_falso, caplog, cambios, calidad, falla):
    vlm_falso.cambios = cambios
    caplog.set_level("INFO")
    r = relectura.releer(sinteticos.pdf("imagen"), None, config, limite=LEJOS)
    assert (r.resultado, r.aviso_calidad, r.ruta, r.calidad) == ("calidad_baja", "gpu_calidad_baja", "vlm_gpu", calidad)
    assert falla in caplog.text


def test_sin_tabla_queda_en_calidad_baja(config, vlm_falso, caplog):
    # Sin tabla, el texto sigue pareciendo un examen por sus unidades.
    titulo = "Laboratorio Simulado · Glucosa 110 mg/dL · Colesterol total 185 mg/dL · Creatinina 0,95 mg/dL"
    vlm_falso.cambios = {"documentos": [documento(doctags(titulo, filas=[]))]}
    caplog.set_level("INFO")
    r = relectura.releer(sinteticos.pdf("imagen"), None, config.model_copy(update={"vlm_min_caracteres": 10}), limite=LEJOS)
    assert (r.resultado, r.aviso_calidad) == ("calidad_baja", "gpu_calidad_baja")
    assert "sin tablas" in caplog.text


def test_digitos_dudosos_dejan_calidad_baja_aunque_la_confianza_media_sea_alta(config, vlm_falso, caplog):
    # Como la foto de frente de un examen de orina: confianza media 0,9999, pero 3,5 % de los dígitos
    # elegidos con menos de 0,999 de probabilidad, y el 15 % de los números mal leídos.
    pares = ((0.99999, 1),) * 193 + ((0.995, 1),) * 7
    p = pagina()
    vlm_falso.cambios = {"paginas": [vlm.PaginaVlm(**{**p.__dict__, "confianza": vlm.ConfianzaPagina(200, 0.9999, 0.995, pares)})]}
    caplog.set_level("INFO")
    r = relectura.releer(sinteticos.pdf("imagen"), None, config, limite=LEJOS)
    assert (r.resultado, r.aviso_calidad, r.calidad) == ("calidad_baja", "gpu_calidad_baja", 0.9999)
    assert "dígitos dudosos 0.0350 > 0.02" in caplog.text


def test_sin_numeros_leidos_la_confianza_no_cuenta(config, vlm_falso):
    vlm_falso.cambios = {"paginas": [pagina(confianza=None, digitos=0)]}
    r = relectura.releer(sinteticos.pdf("imagen"), None, config, limite=LEJOS)
    assert r.calidad == 1.0  # queda la legibilidad, que en este examen es 1


def test_los_umbrales_son_configurables(config, vlm_falso):
    vlm_falso.cambios = {"paginas": [pagina(confianza=0.9)]}
    permisiva = config.model_copy(update={"vlm_min_calidad": 0.85, "vlm_max_dudosos": 1.0})
    assert relectura.releer(sinteticos.pdf("imagen"), None, permisiva, limite=LEJOS).resultado == "listo"


def test_un_documento_bien_leido_que_no_es_examen_es_no_procesable(config, vlm_falso):
    filas = [["Producto", "Cantidad", "Precio"], ["Pan amasado", "2", "1.500"], ["Leche entera", "1", "990"]] * 6
    vlm_falso.cambios = {"documentos": [documento(doctags("Supermercado del Barrio · Boleta electrónica", filas))]}
    with pytest.raises(NoProcesable) as exc:
        relectura.releer(sinteticos.pdf("imagen"), None, config, limite=LEJOS)
    assert (exc.value.codigo, exc.value.tipo_documento) == ("no_parece_examen", "B")


def test_un_documento_mal_leido_que_no_parece_examen_queda_en_calidad_baja(config, vlm_falso):
    filas = [["Prdcto", "Cntdd", "Prc"], ["Pn msd", "2", "1.500"]] * 8
    vlm_falso.cambios = {"documentos": [documento(doctags("Sprmrcd", filas))], "paginas": [pagina(confianza=0.6)]}
    assert relectura.releer(sinteticos.pdf("imagen"), None, config, limite=LEJOS).resultado == "calidad_baja"


def test_sin_texto_es_no_procesable(config, vlm_falso):
    vlm_falso.cambios = {"documentos": [documento("<doctag></doctag>")]}
    with pytest.raises(NoProcesable) as exc:
        relectura.releer(sinteticos.pdf("imagen"), None, config, limite=LEJOS)
    assert (exc.value.codigo, exc.value.tipo_documento) == ("sin_texto", "B")


def test_limite_sin_ninguna_pagina_leida_es_tiempo_agotado_reintentable(config, vlm_falso):
    vlm_falso.cambios = {"documentos": [], "paginas": [], "paginas_total": 3, "parcial": True}
    with pytest.raises(relectura.ErrorRelectura) as exc:
        relectura.releer(sinteticos.pdf("imagen"), None, config, limite=LEJOS)
    assert (exc.value.codigo, exc.value.reintentable, exc.value.tipo_documento) == ("tiempo_agotado", True, "B")


@pytest.mark.parametrize(
    ("datos", "codigo"),
    [
        (b"\x89PNG\r\n\x1a\n" + b"basura" * 100, "imagen_danada"),
        (sinteticos.pdf_con_clave(), "pdf_protegido"),
        (b"hola", "formato_no_soportado"),
        (b"%PDF-" + b"0" * (6 * 1024 * 1024), "archivo_muy_grande"),
    ],
    ids=["imagen_danada", "pdf_protegido", "formato", "grande"],
)
def test_los_archivos_ilegibles_no_llegan_al_vlm(config, vlm_falso, datos, codigo):
    with pytest.raises(NoProcesable) as exc:
        relectura.releer(datos, None, config, limite=LEJOS)
    assert exc.value.codigo == codigo
    assert vlm_falso.recibidos == []


def test_el_diagnostico_no_lleva_texto_del_examen(config, vlm_falso):
    diagnostico: dict = {}
    relectura.releer(sinteticos.pdf("imagen"), None, config, limite=LEJOS, diagnostico=diagnostico)
    assert diagnostico["tipo"] == "B" and diagnostico["senales"]["calidad"] == 0.9995
    assert "Glucosa" not in repr(diagnostico)


def test_variables_del_vlm_desde_el_entorno(monkeypatch):
    monkeypatch.setenv("VLM_ESCALA", "1.5")
    monkeypatch.setenv("VLM_MAX_TOKENS", "4096")
    monkeypatch.setenv("VLM_DTYPE", "float16")
    monkeypatch.setenv("VLM_MIN_CALIDAD", "0.9")
    monkeypatch.setenv("VLM_EXIGIR_TABLA", "false")
    config = ConfigWorker(_env_file=None)
    assert (config.vlm_escala, config.vlm_max_tokens, config.vlm_dtype, config.vlm_min_calidad, config.vlm_exigir_tabla) == (
        1.5,
        4096,
        "float16",
        0.9,
        False,
    )
    # Hereda la configuración del Procesador (clasificador, imágenes y límites).
    assert config.maximo_paginas == 30 and config.imagen_lado_maximo_px == 3300
