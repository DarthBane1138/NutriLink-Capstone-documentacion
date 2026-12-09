"""El VLM del worker: confianza en los números, registro de los tokens y una relectura real en la GPU
(marcas `docling` y `gpu`; se salta sin CUDA o sin el modelo descargado)."""

import time

import pytest
import torch

from procesador import docling_cpu
from tests import sinteticos
from worker_gpu import relectura, vlm
from worker_gpu.config import ConfigWorker


@pytest.fixture
def config() -> ConfigWorker:
    return ConfigWorker(_env_file=None)

# --- Confianza en los números ---------------------------------------------------------------


def test_la_confianza_cuenta_solo_los_digitos_del_texto():
    # Como lo genera granite-docling: <otsl> es un token especial, pero las coordenadas van como
    # texto común, en varios tokens («<», «loc», «_», «39», «><»…). Sus dígitos no son del examen.
    textos = ["<otsl>", "<", "loc", "_", "39", "><", "loc", "_", "463", ">", "<fcel>", "Gluc", "osa", "<fcel>", "1", "10", ",", "5"]
    probabilidades = [0.6, 1.0, 1.0, 1.0, 0.43, 1.0, 1.0, 1.0, 0.45, 1.0, 0.99, 0.99, 0.98, 0.99, 1.0, 0.5, 0.97, 0.8]
    ids = list(range(len(textos)))
    c = vlm.confianza_numeros(ids, probabilidades, textos, especiales={0, 10, 13})
    assert c.digitos == 4  # «1», «10» y «5»
    assert c.confianza == pytest.approx((1.0 * 1 + 0.5 * 2 + 0.8 * 1) / 4)
    assert c.minima == 0.5
    assert c.pares == ((1.0, 1), (0.5, 2), (0.8, 1))  # para contar los dígitos dudosos


def test_un_signo_menor_que_del_examen_no_es_una_etiqueta():
    # «< 200» es un valor de referencia: su número cuenta.
    c = vlm.confianza_numeros([1, 2, 3], [0.9, 0.95, 0.9], ["<", " 2", "00"], especiales=set())
    assert c.digitos == 3


def test_sin_numeros_la_confianza_es_none():
    c = vlm.confianza_numeros([1, 2], [0.9, 0.8], ["Hemo", "grama"], especiales=set())
    assert (c.digitos, c.confianza, c.minima) == (0, None, None)


def test_la_confianza_del_examen_pondera_las_paginas_por_digitos():
    paginas = [
        vlm.PaginaVlm(1, 1.0, 100, False, vlm.ConfianzaPagina(30, 1.0, 1.0), 0, 1),
        vlm.PaginaVlm(2, 1.0, 100, False, vlm.ConfianzaPagina(10, 0.6, 0.6), 0, 2),
        vlm.PaginaVlm(3, 1.0, 100, True, vlm.ConfianzaPagina(0, None, None), 0, 3, bucle=True),
    ]
    r = vlm.ResultadoVlm(documentos=[], paginas=paginas, paginas_total=3, parcial=False, segundos=3.0)
    assert r.confianza_numeros == pytest.approx(0.9)
    assert (r.paginas_leidas, r.paginas_cortadas, r.digitos, r.vram_mb) == (3, 1, 40, 3)


# --- Registro de los tokens -------------------------------------------------------------------


RELLENO = 3


def test_el_registro_guarda_el_token_elegido_de_cada_pagina_del_lote():
    registro = vlm.RegistroConfianza()
    # Dos páginas en el lote, dos pasos.
    puntajes = torch.tensor([[0.0, 2.0, 1.0, 0.0], [5.0, 0.0, 0.0, 0.0]])
    assert registro(None, puntajes) is puntajes  # no cambia los puntajes
    registro(None, torch.tensor([[3.0, 0.0, 0.0, 0.0], [0.0, 0.0, 0.0, 9.0]]))
    # La segunda página terminó en el primer paso: después viene el relleno, que no cuenta.
    registro.cerrar([[1, 0], [0, RELLENO]], relleno=RELLENO)
    primera, segunda = registro.tomar()
    assert (primera.ids, segunda.ids) == ([1, 0], [0])
    assert primera.probabilidades[0] == pytest.approx(torch.softmax(torch.tensor([0.0, 2.0, 1.0, 0.0]), 0)[1].item())
    assert (primera.distintos, segunda.distintos, primera.bucle) == (0, 0, False)
    assert registro.tomar() == []  # tomar deja el registro vacío


def test_el_registro_avisa_si_no_calza_con_lo_generado():
    registro = vlm.RegistroConfianza()
    registro(None, torch.tensor([[0.0, 2.0]]))
    registro.cerrar([[0, 1]], relleno=None, cortadas={0})
    (fila,) = registro.tomar()
    assert (fila.distintos, fila.bucle) == (2, True)  # un token distinto, uno de más, y cortada


# --- Bucles -----------------------------------------------------------------------------------

FILA = "<fcel>Glucosa<fcel>110 *<fcel>mg/dL<fcel>70 - 100<nl>"


def test_una_fila_de_tabla_repetida_es_un_bucle():
    assert vlm.en_bucle("<otsl><loc_1><loc_2><loc_3><loc_4><ched>Examen<nl>" + FILA * 4 + "<fcel>Glu")


def test_un_bloque_repetido_es_un_bucle_aunque_cambien_sus_coordenadas():
    bloques = "".join(f"<text><loc_40><loc_{100 + 12 * i}><loc_400><loc_{110 + 12 * i}>Muestra hemolizada</text>" for i in range(4))
    assert vlm.en_bucle(bloques + "<text><loc_4")


def test_una_linea_que_repite_un_trozo_corto_es_un_bucle():
    # La foto de lejos del hemograma: «For Ll.A.A.A.A…» dentro de un mismo texto.
    assert vlm.en_bucle("<text><loc_337><loc_105><loc_445><loc_115>For Ll" + ".A" * 40)


def test_una_fila_de_markdown_repetida_es_un_bucle():
    # GLM-OCR y LightOnOCR-2 responden en Markdown: una línea por fila.
    assert vlm.en_bucle("| Examen | Resultado |\n" + "| Glucosa | 110 |\n" * 4 + "| Glu")


@pytest.mark.parametrize(
    "texto",
    [
        FILA * 3 + "<fcel>Glu",  # solo 3 repeticiones
        "".join(f"<fcel>Examen {i}<fcel>{i}<nl>" for i in range(8)),  # filas distintas
        "<ecel><ecel><ecel><nl>" * 6,  # filas vacías de una tabla con huecos
        "<fcel>A<nl>" * 6,  # menos de 3 letras o dígitos: no se juzga
        "Glucosa " + "." * 60 + " 95",  # puntos de relleno: sin letras
        "Glucosa " + "." * 60,  # aunque la línea termine en los puntos
    ],
)
def test_lo_que_no_es_un_bucle(texto):
    assert not vlm.en_bucle(texto)


# --- Tablas vacías y páginas ---------------------------------------------------------------------


def _documento(doctags_pagina: str):
    from docling_core.types.doc import DoclingDocument
    from docling_core.types.doc.document import DocTagsDocument
    from PIL import Image

    imagen = Image.new("RGB", (612, 792), "white")
    return DoclingDocument.load_from_doctags(doctag_document=DocTagsDocument.from_doctags_and_image_pairs([doctags_pagina], [imagen]))


def test_una_tabla_sin_celdas_es_una_tabla_vacia():
    # Como la responde granite-docling: detecta la tabla, pero no escribe ninguna celda.
    vacia = _documento("<doctag><otsl><loc_40><loc_60><loc_460><loc_200></otsl></doctag>")
    llena = _documento("<doctag><otsl><loc_40><loc_60><loc_460><loc_200><ched>Examen<ched>Resultado<nl><fcel>Glucosa<fcel>110<nl></otsl></doctag>")
    assert vlm._tabla_vacia(vacia) and not vlm._tabla_vacia(llena)


def test_numerar_deja_la_pagina_con_su_numero_del_pdf():
    from procesador import markdown_docling

    documento = vlm._numerar(_documento("<doctag><text><loc_40><loc_20><loc_460><loc_30>Página tres</text></doctag>"), 3)
    assert list(documento.pages) == [3] and documento.texts[0].prov[0].page_no == 3
    assert markdown_docling.convertir([documento], {}).paginas == 1


def test_la_pagina_suave_es_un_pdf_de_una_pagina_solo_con_imagen(config):
    from procesador.clasificador import clasificar

    datos = vlm.pagina_suave(sinteticos.pdf_examen(paginas=2), 2)
    clasificacion = clasificar(datos, config)
    assert (clasificacion.tipo, len(clasificacion.paginas)) == ("B", 1)


class _Tokenizador:
    """Decodifica cada id como el texto de la lista VOCABULARIO."""

    VOCABULARIO = {0: "<fcel>", 1: "Glucosa", 2: "110", 4: "<nl>", 5: "<doctag>", RELLENO: "<|end_of_text|>"}
    all_special_ids = [5]
    added_tokens_decoder = {9: None}
    pad_token_id = RELLENO

    def batch_decode(self, secuencias, skip_special_tokens=False):
        return ["".join(self.VOCABULARIO.get(i, "?") for i in s) for s in secuencias]


def test_el_corte_detiene_solo_la_pagina_en_bucle():
    corte = vlm.CorteBucles(_Tokenizador(), relleno=RELLENO)
    corte.reiniciar(largo_entrada=1)
    bucle = [5] + [0, 1, 0, 2, 4] * 5  # entrada + la misma fila 5 veces
    normal = [5] + [0, 1, 0, 2, 4] + [0, 2, 0, 1, 4] + [0, 1, 0, 2] * 3 + [0, 1, 0]  # dos filas distintas
    terminada = [5] + [0, 1, 0, 2, 4] * 4 + [RELLENO] * 5  # ya terminó: no se revisa
    entrada = torch.tensor([bucle, normal, terminada])
    for _ in range(vlm.CorteBucles.CADA - 1):
        assert not corte(entrada, None).any()  # solo revisa cada CADA pasos
    assert corte(entrada, None).tolist() == [True, False, False]
    assert corte.cortadas == {0}


class _ModeloFalso:
    """Un modelo con generate que hace tres pasos con dos páginas, pasando por los procesadores de
    logits y los criterios de parada, y devuelve la entrada más los tokens de mayor puntaje (greedy).
    La segunda página termina en el segundo paso y sigue con el relleno."""

    def generate(self, input_ids, logits_processor=None, stopping_criteria=None, **kwargs):
        secuencia = input_ids
        terminadas = torch.tensor([False, False])
        for paso, puntajes in enumerate(([[0.0, 5.0, 0.0, 0.0], [4.0, 0.0, 0.0, 0.0]], [[4.0, 0.0, 0.0, 0.0], [0.0, 0.0, 0.0, 9.0]], [[0.0, 0.0, 1.0, 0.0]] * 2)):
            puntajes = logits_processor(secuencia, torch.tensor(puntajes))
            siguiente = torch.where(terminadas, torch.tensor(RELLENO), puntajes.argmax(-1))
            terminadas = terminadas | (siguiente == RELLENO) | stopping_criteria(secuencia, None)
            secuencia = torch.cat([secuencia, siguiente[:, None]], dim=1)
        return secuencia


class _Motor:
    def __init__(self):
        self.vlm_model = _ModeloFalso()
        self.processor = type("Procesador", (), {"tokenizer": _Tokenizador()})()


def test_instalar_el_registro_envuelve_generate_y_comprueba_lo_generado():
    motor = _Motor()
    registro, tokenizador, especiales = vlm._instalar_registro(motor)
    salida = motor.vlm_model.generate(input_ids=torch.tensor([[5, 5], [5, 5]]), stopping_criteria=[])
    assert salida.tolist() == [[5, 5, 1, 0, 2], [5, 5, 0, RELLENO, RELLENO]]
    primera, segunda = registro.tomar()
    assert (primera.ids, primera.distintos, segunda.ids, segunda.distintos) == ([1, 0, 2], 0, [0], 0)
    assert especiales == {5, 9} and isinstance(tokenizador, _Tokenizador)


def test_instalar_el_registro_falla_claro_si_docling_cambio():
    with pytest.raises(RuntimeError, match="registro de confianza"):
        vlm._instalar_registro(object())


def test_sin_cuda_dice_por_que(monkeypatch):
    monkeypatch.setattr(torch.cuda, "is_available", lambda: False)
    monkeypatch.setattr(torch, "__version__", "2.14.1+cpu")
    assert "requirements-gpu.txt" in vlm.cuda_no_disponible()
    monkeypatch.setattr(torch, "__version__", "2.14.1+cu130")
    assert "driver" in vlm.cuda_no_disponible()


# --- Con la GPU y el modelo real ------------------------------------------------------------


requiere_gpu = pytest.mark.skipif(
    not torch.cuda.is_available() or not vlm.modelo_en_cache(ConfigWorker(_env_file=None).vlm_modelo),
    reason="sin CUDA o sin el modelo del worker descargado (python -m worker_gpu precargar)",
)


@pytest.mark.docling
@pytest.mark.gpu
@requiere_gpu
def test_real_un_escaneo_se_relee_en_la_gpu():
    config = ConfigWorker(_env_file=None)
    escaneado = docling_cpu.rasterizar(sinteticos.pdf_examen_completo(), dpi=200)
    diagnostico: dict = {}
    try:
        r = relectura.releer(escaneado, "application/pdf", config, limite=time.monotonic() + 300, diagnostico=diagnostico)
    finally:
        vlm.liberar()
    assert (r.tipo_documento, r.ruta, r.motor) == ("B", "vlm_gpu", vlm.motor(config))
    esperado = ("listo", "gpu") if r.calidad >= config.vlm_min_calidad else ("calidad_baja", "gpu_calidad_baja")
    assert (r.resultado, r.aviso_calidad) == esperado
    assert "Glucosa" in r.markdown and "| --- |" in r.markdown
    # El registro de confianza vio exactamente los tokens que generó el modelo.
    assert diagnostico["tokens_distintos"] == 0 and diagnostico["digitos"] > 0
    assert diagnostico["senales"]["confianza"] is not None
