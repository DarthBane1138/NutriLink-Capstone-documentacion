"""Ruta Docling: enrutamiento y resultado con Docling simulado, y unas pocas pruebas con los modelos
reales (marca `docling`; se saltan con  pytest -m "not docling")."""

import pytest
from fastapi.testclient import TestClient

from procesador import algoritmo_a, docling_cpu, pipeline
from procesador import app as modulo_app
from procesador.algoritmo_a import ResultadoA
from procesador.clasificador import clasificar
from procesador.config import Config
from procesador.errores import ErrorProcesador, NoProcesable
from tests import sinteticos
from tests.conftest import CLAVE

MOTOR = f"docling {docling_cpu.VERSION_DOCLING} + rapidocr"

# --- Enrutamiento ------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("datos", "tipo"),
    [(sinteticos.pdf("imagen"), "B"), (sinteticos.pdf("texto", "imagen"), "D1"), (sinteticos.pdf("texto+imagen"), "D2")],
)
def test_b_d1_y_d2_van_por_docling_con_el_pdf(config, docling_falso, datos, tipo):
    r = pipeline.procesar(datos, "application/pdf", config)
    assert (r.resultado, r.tipo_documento, r.ruta, r.aviso_calidad, r.motor) == ("listo", tipo, "docling_cpu", "ocr", MOTOR)
    assert r.calidad == 0.99
    assert "| Glucosa | 110 \\* | mg/dL | 70 - 100 |" in r.markdown
    assert docling_falso.recibidos == [datos]
    # Un B solo trae imágenes; D1 y D2 traen capa de texto (decide el lector de PDF).
    assert docling_falso.con_texto == [tipo != "B"]


def test_a_que_falla_por_estructura_va_por_docling_con_su_capa_de_texto(config, docling_falso):
    datos = sinteticos.pdf_examen_sin_tablas()
    r = pipeline.procesar(datos, None, config)
    assert (r.tipo_documento, r.ruta) == ("A", "docling_cpu")
    assert docling_falso.recibidos == [datos]
    assert docling_falso.con_texto == [True]


@pytest.mark.parametrize(
    ("configurado", "con_texto", "lector"),
    [
        ("auto", True, "docling-parse"),  # lee la capa de texto completa y en orden
        ("auto", False, "pypdfium2"),  # mejor OCR en fotos y escaneos
        ("pypdfium2", True, "pypdfium2"),
        ("docling-parse", False, "docling-parse"),
    ],
)
def test_lector_de_pdf_segun_la_capa_de_texto(config, configurado, con_texto, lector):
    assert docling_cpu.elegir_lector(config.model_copy(update={"docling_lector_pdf": configurado}), con_texto) == lector


def test_a_ilegible_va_por_docling_rasterizado(config, docling_falso, monkeypatch):
    # Un PDF con una fuente sin mapeo Unicode es difícil de generar: se simula lo que devolvería el algoritmo A.
    ilegible = ResultadoA(markdown="| a | b |", texto="(cid:12)(cid:15)(cid:3) 110 mg/dL", caracteres_pagina=10, caracteres_markdown=10, tablas=1, filas=2)
    monkeypatch.setattr(algoritmo_a, "convertir", lambda pdf, config: ilegible)
    original = sinteticos.pdf_examen()
    r = pipeline.procesar(original, None, config)
    assert (r.tipo_documento, r.ruta) == ("A", "docling_cpu")
    # Docling recibió el PDF sin capa de texto, para leerlo entero con OCR.
    (recibido,) = docling_falso.recibidos
    assert recibido != original
    assert clasificar(recibido, config).tipo == "B"
    assert docling_falso.con_texto == [False]


def test_sin_ocr_el_motor_es_solo_docling_y_la_calidad_1(config, docling_falso):
    docling_falso.cambios = {"confianza_ocr": None, "caracteres_ocr": 0}
    r = pipeline.procesar(sinteticos.pdf("texto+imagen"), None, config)
    assert (r.motor, r.calidad) == (f"docling {docling_cpu.VERSION_DOCLING}", 1.0)


def test_resultado_parcial_por_el_tope_queda_provisorio(config, docling_falso):
    docling_falso.cambios = {"parcial": True, "paginas_total": 4, "paginas_leidas": 3}
    r = pipeline.procesar(sinteticos.pdf("imagen"), None, config)
    assert (r.resultado, r.aviso_calidad, r.calidad) == ("provisorio", "calidad_baja_pendiente", 0.75)


@pytest.mark.parametrize(
    ("cambios", "falla"),
    [
        ({"confianza_ocr": 0.94}, "calidad 0.9400 < 0.96"),  # una foto de lejos: lee mal con confianza alta
        ({"documentos": [sinteticos.documento_docling(filas=[])]}, "sin tablas"),  # la tabla no se reconstruyó
        # Docling descartó texto leído: en las líneas de la página hay más de lo que llegó al Markdown.
        ({"celdas": sinteticos.lineas_docling(filas=sinteticos.FILAS_DOCLING * 2)}, "calidad 0.5"),
    ],
)
def test_calidad_baja_queda_provisorio(config, docling_falso, caplog, cambios, falla):
    docling_falso.cambios = cambios
    caplog.set_level("INFO")
    r = pipeline.procesar(sinteticos.pdf("imagen"), None, config)
    assert (r.resultado, r.aviso_calidad, r.ruta) == ("provisorio", "calidad_baja_pendiente", "docling_cpu")
    assert falla in caplog.text


def test_los_umbrales_de_calidad_son_configurables(config, docling_falso):
    titulo = "Laboratorio Simulado · Glucosa 110 mg/dL"  # sin tabla, pero con una unidad
    docling_falso.cambios = {
        "confianza_ocr": 0.94,
        "documentos": [sinteticos.documento_docling(titulo=titulo, filas=[])],
        "celdas": sinteticos.lineas_docling(titulo, filas=[]),
    }
    permisiva = config.model_copy(update={"docling_min_calidad": 0.9, "docling_exigir_tabla": False, "docling_min_caracteres": 10})
    assert pipeline.procesar(sinteticos.pdf("imagen"), None, permisiva).resultado == "listo"


def test_un_documento_bien_leido_que_no_es_examen_es_no_procesable(config, docling_falso):
    filas = [["Producto", "Cantidad", "Precio"], ["Pan amasado", "2", "1.500"], ["Leche entera", "1", "990"]] * 6
    titulo = "Supermercado del Barrio · Boleta electrónica"
    docling_falso.cambios = {"documentos": [sinteticos.documento_docling(titulo=titulo, filas=filas)], "celdas": sinteticos.lineas_docling(titulo, filas)}
    with pytest.raises(NoProcesable) as exc:
        pipeline.procesar(sinteticos.pdf("imagen"), None, config)
    assert (exc.value.codigo, exc.value.tipo_documento) == ("no_parece_examen", "B")


def test_un_diagrama_bien_leido_con_dos_palabras_de_examen_es_no_procesable(config, docling_falso):
    # El PNG del Paso 6: un diagrama de la base de datos, con "paciente" y "valor" y sin unidades.
    filas = [["Tabla", "Columna", "Tipo"], ["paciente", "nombre", "varchar"], ["medicion", "valor", "numeric"]] * 4
    titulo = "Modelo de datos NutriLink"
    docling_falso.cambios = {"documentos": [sinteticos.documento_docling(titulo=titulo, filas=filas)], "celdas": sinteticos.lineas_docling(titulo, filas)}
    with pytest.raises(NoProcesable) as exc:
        pipeline.procesar(sinteticos.pdf("imagen"), None, config)
    assert exc.value.codigo == "no_parece_examen"


def test_un_documento_mal_leido_que_no_parece_examen_queda_provisorio(config, docling_falso):
    # Si la lectura no es confiable, no se puede juzgar si es un examen: que lo relea la GPU.
    filas = [["Prdcto", "Cntdd", "Prc"], ["Pn msd", "2", "1.500"]] * 8
    docling_falso.cambios = {
        "documentos": [sinteticos.documento_docling(titulo="Sprmrcd", filas=filas)],
        "celdas": sinteticos.lineas_docling("Sprmrcd", filas),
        "confianza_ocr": 0.6,
    }
    assert pipeline.procesar(sinteticos.pdf("imagen"), None, config).resultado == "provisorio"


def test_tope_sin_ninguna_pagina_leida_es_error_reintentable(config, docling_falso):
    docling_falso.cambios = {"documentos": [sinteticos.documento_docling(vacio=True)], "parcial": True, "paginas_total": 2, "paginas_leidas": 0}
    with pytest.raises(ErrorProcesador) as exc:
        pipeline.procesar(sinteticos.pdf("imagen"), None, config)
    assert (exc.value.codigo, exc.value.reintentable, exc.value.tipo_documento) == ("error_interno", True, "B")


def test_sin_texto_es_no_procesable(config, docling_falso):
    docling_falso.cambios = {"documentos": [sinteticos.documento_docling(vacio=True)]}
    with pytest.raises(NoProcesable) as exc:
        pipeline.procesar(sinteticos.pdf("imagen"), None, config)
    assert (exc.value.codigo, exc.value.tipo_documento) == ("sin_texto", "B")


@pytest.mark.parametrize("datos", [sinteticos.png(), sinteticos.jpeg(), sinteticos.webp()])
def test_una_imagen_va_por_docling_como_pdf_de_una_pagina(config, docling_falso, datos):
    r = pipeline.procesar(datos, "image/png", config)
    assert (r.resultado, r.tipo_documento, r.ruta, r.aviso_calidad) == ("listo", "C", "docling_cpu", "ocr")
    (recibido,) = docling_falso.recibidos
    clasificacion = clasificar(recibido, config)
    assert (clasificacion.tipo, len(clasificacion.paginas)) == ("B", 1)
    assert docling_falso.con_texto == [False]


def test_por_http_una_imagen_danada_es_no_procesable(cliente):
    datos = b"\x89PNG\r\n\x1a\n" + b"basura" * 100
    r = cliente.post("/procesar/archivo", files={"archivo": ("e.png", datos, "image/png")}, headers={"X-API-Key": CLAVE})
    assert r.status_code == 200
    assert r.json()["motivo"] == {"codigo": "imagen_danada", "mensaje": "La imagen está dañada o no se puede leer."}


def test_por_http_un_b_responde_200_por_docling(cliente, docling_falso):
    r = cliente.post("/procesar/archivo", files={"archivo": ("e.pdf", sinteticos.pdf("imagen"), "application/pdf")}, headers={"X-API-Key": CLAVE})
    assert r.status_code == 200
    cuerpo = r.json()
    assert (cuerpo["resultado"], cuerpo["tipo_documento"], cuerpo["ruta"], cuerpo["aviso_calidad"], cuerpo["motor"]) == (
        "listo",
        "B",
        "docling_cpu",
        "ocr",
        MOTOR,
    )


# --- Motor, rasterizado y arranque -------------------------------------------------------


def test_liberar_memoria_devuelve_la_memoria_del_proceso():
    # En Linux además devuelve al sistema la memoria libre (malloc_trim); en Windows solo la mide.
    memoria = docling_cpu.liberar_memoria()
    assert isinstance(memoria, int) and memoria > 0


def test_rasterizar_deja_las_paginas_sin_capa_de_texto(config):
    raster = docling_cpu.rasterizar(sinteticos.pdf_examen(paginas=2))
    clasificacion = clasificar(raster, config)
    assert (clasificacion.tipo, len(clasificacion.paginas)) == ("B", 2)


def test_rapidocr_esta_disponible(config):
    assert docling_cpu.motor_no_disponible(config) is None


def test_tesseract_inexistente_no_esta_disponible(config):
    sin_tesseract = config.model_copy(update={"ocr_motor": "tesseract", "ocr_tesseract_cmd": r"C:\no\existe\tesseract.exe"})
    assert "no se encontró Tesseract" in docling_cpu.motor_no_disponible(sin_tesseract)


def test_el_servicio_no_arranca_si_el_motor_no_esta_disponible(monkeypatch):
    config = Config(_env_file=None, procesador_api_key=CLAVE, ocr_motor="tesseract", ocr_tesseract_cmd=r"C:\no\existe\tesseract.exe")
    monkeypatch.setattr(modulo_app, "obtener_config", lambda: config)
    with pytest.raises(RuntimeError, match="OCR_MOTOR=tesseract no está disponible"):
        with TestClient(modulo_app.app):
            pass


def test_motor_y_umbrales_desde_variables_de_entorno(monkeypatch):
    monkeypatch.setenv("OCR_MOTOR", "easyocr")
    monkeypatch.setenv("DOCLING_HILOS", "2")
    monkeypatch.setenv("DOCLING_TIEMPO_MAXIMO_S", "60")
    monkeypatch.setenv("DOCLING_MODELOS_DIR", "")
    monkeypatch.setenv("DOCLING_EMPAREJAR_CELDAS", "false")
    monkeypatch.setenv("DOCLING_LECTOR_PDF", "pypdfium2")
    monkeypatch.setenv("DOCLING_PAGINAS_POR_BLOQUE", "3")
    config = Config(_env_file=None)
    assert (config.ocr_motor, config.docling_hilos, config.docling_tiempo_maximo_s, config.docling_modelos_dir) == ("easyocr", 2, 60, None)
    assert (config.docling_emparejar_celdas, config.docling_lector_pdf, config.docling_paginas_por_bloque) == (False, "pypdfium2", 3)


# --- Con los modelos reales de Docling ---------------------------------------------------


@pytest.mark.docling
def test_real_pdf_escaneado_sale_listo_con_su_tabla(config):
    # Con bordes: una tabla chica sin bordes, Docling la entrega como líneas sueltas.
    escaneado = docling_cpu.rasterizar(sinteticos.pdf_examen_completo(), dpi=200)
    r = pipeline.procesar(escaneado, "application/pdf", config)
    _resultado_real_coherente(r, "B", config)


def _resultado_real_coherente(r, tipo: str, config) -> None:
    """Con los modelos reales, el resultado depende de cuán bien lea el OCR esa letra chica: se exige
    que la ruta funcione y que el aviso sea coherente con la calidad, no una lectura perfecta."""
    assert (r.tipo_documento, r.ruta, r.motor) == (tipo, "docling_cpu", MOTOR)
    esperado = ("listo", "ocr") if r.calidad >= config.docling_min_calidad else ("provisorio", "calidad_baja_pendiente")
    assert (r.resultado, r.aviso_calidad) == esperado
    assert 0.8 <= r.calidad <= 1
    assert "| --- | --- | --- | --- |" in r.markdown
    assert "| Glucosa |" in r.markdown and "Ácido úrico" in r.markdown


@pytest.mark.docling
def test_real_por_bloques_cada_pagina_conserva_su_texto(config):
    # Los PDF se convierten por bloques de páginas para acotar la memoria (Railway). De una vez,
    # Docling junta el encabezado que se repite en cada página y lo deja dos veces en la primera; de a
    # una página, cada una queda con el suyo, como en el PDF.
    dos_paginas = docling_cpu.rasterizar(sinteticos.pdf_tabla(sinteticos.FILAS_DOCLING, bordes=True, paginas=2), dpi=200)
    r = pipeline.procesar(dos_paginas, None, config.model_copy(update={"docling_paginas_por_bloque": 1}))
    primera, segunda = r.markdown.rstrip("\n").split("\n\n---\n\n")
    assert primera == segunda  # las dos páginas del PDF son iguales
    assert "Laboratorio Simulado" in primera


@pytest.mark.docling
def test_real_imagen_sale_listo_con_su_tabla(config):
    _resultado_real_coherente(pipeline.procesar(sinteticos.png_examen(), "image/png", config), "C", config)


@pytest.mark.docling
def test_real_a_sin_tablas_usa_su_capa_de_texto_sin_ocr(config):
    r = pipeline.procesar(sinteticos.pdf_examen_sin_tablas(), None, config)
    assert (r.tipo_documento, r.ruta, r.motor, r.calidad) == ("A", "docling_cpu", f"docling {docling_cpu.VERSION_DOCLING}", 1.0)
    assert "Glucosa: 95 mg/dL (referencia 70 - 100)" in r.markdown


@pytest.mark.docling
def test_real_pagina_escaneada_en_blanco_es_sin_texto(config):
    with pytest.raises(NoProcesable) as exc:
        pipeline.procesar(sinteticos.pdf("imagen"), None, config)
    assert (exc.value.codigo, exc.value.tipo_documento) == ("sin_texto", "B")
