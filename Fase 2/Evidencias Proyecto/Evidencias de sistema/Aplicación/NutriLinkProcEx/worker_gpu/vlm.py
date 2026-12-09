"""Relectura con el VLM en la GPU (paso 7 del esquema detallado de ../propuesta-lectura-examenes.md).

Convierte con Docling como librería, con el pipeline VLM sobre CUDA, un PDF ya listo (las imágenes
llegan como un PDF de una página, igual que en la CPU). El VLM lee la imagen de cada página y responde
en DocTags (granite-docling) o en Markdown (GLM-OCR, LightOnOCR-2), que Docling convierte en un
DoclingDocument. VLM_MODELO elige el preset de Docling.

- Un solo convertidor por proceso: se carga al arrancar el worker y relee un examen a la vez.
- Por lotes de VLM_PAGINAS_POR_LOTE páginas, en una sola llamada al modelo: en un modelo tan chico, cada
  paso de la generación lo limita la CPU (la GPU queda al ~30 %), y un lote reparte ese costo. Con 8
  páginas, cada una sale 4,3 veces más rápida que de a una (subpaso 2 del Paso 10). Entre lotes se
  revisa el límite de la toma; lo leído hasta ahí queda como resultado parcial.
- Confianza: el motor de transformers de Docling no entrega la probabilidad de los tokens. El worker
  envuelve `generate` del modelo con un procesador de logits que, en cada paso, guarda la
  probabilidad del token elegido en cada página del lote (la decodificación es greedy). Docling no se
  modifica.
- Bucles: a veces el modelo repite lo mismo hasta el tope de tokens, y las demás páginas del lote lo
  esperan. Un criterio de parada propio corta esa página (en_bucle). Una página cortada así, o que
  llega a VLM_MAX_TOKENS, queda marcada: el motor siempre informa stop_reason "unspecified".
- DocTags: la respuesta de granite-docling se repara antes de leerla (worker_gpu/doctags.py).
- Tablas vacías: si una página sale con una tabla sin celdas, se relee una vez con un render más suave.
"""

import copy
import gc
import io
import logging
import os
import re
import threading
import time
from contextlib import contextmanager
from dataclasses import dataclass, field
from pathlib import Path

from procesador import docling_cpu  # además, baja a WARNING los registros de Docling y transformers
from worker_gpu import doctags, markdown_vlm
from worker_gpu.config import ConfigWorker

registro = logging.getLogger(__name__)

# Preset de Docling → (repositorio en Hugging Face, nombre para el campo motor).
MODELOS = {
    "granite_docling": ("ibm-granite/granite-docling-258M", "granite-docling-258M"),
    "glm_ocr": ("zai-org/GLM-OCR", "GLM-OCR"),
    "lightonocr": ("lightonai/LightOnOCR-2-1B", "LightOnOCR-2-1B"),
}


def motor(config: ConfigWorker) -> str:
    """El campo motor de la respuesta (máximo 50 caracteres)."""
    return f"docling {docling_cpu.VERSION_DOCLING} + {MODELOS[config.vlm_modelo][1]}"


def modelo_en_cache(preset: str = "granite_docling") -> bool:
    """Si el modelo ya está en la caché de Hugging Face. No importa huggingface_hub."""
    cache = os.environ.get("HF_HUB_CACHE") or os.path.join(
        os.environ.get("HF_HOME") or os.path.join(Path.home(), ".cache", "huggingface"), "hub"
    )
    instantaneas = Path(cache) / f"models--{MODELOS[preset][0].replace('/', '--')}" / "snapshots"
    return any(instantaneas.glob("*/*.safetensors"))


class _SinAvisosConocidos(logging.Filter):
    """Avisos de transformers al cargar los modelos, revisados en el subpaso 2 del Paso 10, que no
    afectan el resultado:
    - granite-docling: un pad_token_id (128002) fuera de un vocabulario de 32000. Viene de una
      subconfiguración publicada con el modelo; la que se usa tiene un vocabulario de 100352 y el pad
      100257.
    - LightOnOCR-2: su config.json dice model_type mistral3 y se carga con su clase propia (ver
      _cargar_con_su_clase); y una expresión regular de su tokenizador que solo cambia cómo se divide
      el texto de la indicación, que en este modelo va vacía.
    - Opciones de muestreo (temperature, top_p, top_k) que no aplican: la decodificación es greedy."""

    _CONOCIDOS = (
        "pad_token_id must be `None`",
        "incorrect regex pattern",
        "to instantiate a model of type `lighton_ocr`",
        "generation flags are not valid",
    )

    def filter(self, record: logging.LogRecord) -> bool:
        mensaje = record.getMessage()
        return not any(c in mensaje for c in self._CONOCIDOS)


def _silenciar_transformers() -> None:
    """transformers escribe sus avisos con su propio manejador: el filtro va en él (y en el logger, por
    si no lo tiene). También apaga su barra «Loading weights»."""
    import transformers

    transformers.utils.logging.disable_progress_bar()
    raiz = logging.getLogger("transformers")
    for destino in (raiz, *raiz.handlers):
        if not any(isinstance(f, _SinAvisosConocidos) for f in destino.filters):
            destino.addFilter(_SinAvisosConocidos())


# Etiquetas en el texto generado. granite-docling escribe las coordenadas de cada bloque como texto
# común («<», «loc», «_», «39», «>»), no como tokens especiales, y esos dígitos salen con
# probabilidad baja (la posición exacta de una caja es incierta): no son números del examen.
_ETIQUETA = re.compile(r"</?[A-Za-z_]\w*>")
_COORDENADA = re.compile(r"<loc_\d+>")
# Fin de un bloque: </text>, </section_header_level_1>, </tr>… Las celdas HTML (</td>, </th>) no
# cuentan: cuatro celdas seguidas iguales («Negativo») no son un bucle.
_CIERRE = re.compile(r"</(?!t[dh]>)[A-Za-z_]\w*>")
# Un trozo corto repetido muchas veces al final de una línea («.A.A.A.A…»): un bucle dentro de la línea.
_REPETICION = re.compile(r"(.{1,12}?)\1{24,}$")
# Marcas de negrita en la respuesta cruda del modelo (DocTags no tiene una; se cuentan por si acaso).
_NEGRITA = re.compile(r"</?b(?:old)?>|\*\*")
DPI_SUAVE = 144  # render de la relectura de una tabla vacía: la página como imagen JPEG a 144 dpi

_lock = threading.Lock()
_cargado: "_Convertidor | None" = None
_clase: type | None = None


# --- Confianza y bucles durante la generación ---------------------------------------------------


@dataclass(frozen=True)
class FilaGenerada:
    """Lo que generó el modelo para una página del lote."""

    ids: list[int]
    probabilidades: list[float]
    distintos: int  # tokens registrados que no calzan con los que devolvió generate (debería ser 0)
    bucle: bool  # la cortó CorteBucles


class RegistroConfianza:
    """Procesador de logits que no cambia nada: en cada paso de la generación guarda, para cada página
    del lote, el token de mayor probabilidad y su probabilidad. Con decodificación greedy, ese es el
    token que elige el modelo, y transformers pone los procesadores propios al final de la cadena, así
    que ve los mismos puntajes con que se elige. Los valores quedan en la GPU hasta el final, para no
    sincronizar en cada paso."""

    def __init__(self):
        self._ids: list = []
        self._probabilidades: list = []
        self._filas: list[FilaGenerada] = []

    def __call__(self, input_ids, scores):
        import torch

        probabilidad, token = torch.softmax(scores.float(), dim=-1).max(dim=-1)
        self._ids.append(token)
        self._probabilidades.append(probabilidad)
        return scores

    def reiniciar(self) -> None:
        self._ids.clear()
        self._probabilidades.clear()

    def cerrar(self, generados: list[list[int]], relleno: int | None, cortadas: set[int] = frozenset()) -> None:
        """Termina una generación: separa lo registrado por página. `generados`: los tokens que devolvió
        generate para cada página, sin la entrada. Una página que terminó antes que las demás sigue con
        el token de relleno, que no cuenta (como en Docling)."""
        import torch

        ids = torch.stack(self._ids, dim=1).tolist() if self._ids else [[] for _ in generados]
        probabilidades = torch.stack(self._probabilidades, dim=1).tolist() if self._probabilidades else [[] for _ in generados]
        for fila, generado in enumerate(generados):
            n = sum(1 for t in generado if t != relleno)
            ids_fila, probabilidades_fila = ids[fila][:n], probabilidades[fila][:n]
            distintos = abs(len(ids_fila) - n) + sum(1 for a, b in zip(ids_fila, generado) if a != b)
            self._filas.append(FilaGenerada(ids_fila, probabilidades_fila, distintos, fila in cortadas))
        self.reiniciar()

    def tomar(self) -> list[FilaGenerada]:
        """Las páginas generadas desde la última vez, en orden, y deja el registro vacío."""
        filas, self._filas = self._filas, []
        return filas


def en_bucle(texto: str, repeticiones: int = 4) -> bool:
    """Si el final del texto generado está en un bucle:
    - repite `repeticiones` veces seguidas la misma fila de tabla (DocTags: separadas por <nl>), el
      mismo bloque (cerrado por </…>) o la misma línea (Markdown y DocTags), sin contar las
      coordenadas. El último trozo no cuenta, porque puede estar a medias. Las filas sin texto
      (celdas vacías) tampoco;
    - o termina con un trozo corto, con letras o dígitos, repetido 25 veces o más («.A.A.A…»). Los
      puntos de relleno de un examen («Glucosa ........ 95») no tienen letras y no cuentan."""
    for partes in (texto.split("<nl>")[:-1], _CIERRE.split(texto)[:-1], texto.split("\n")[:-1]):
        ultimas = [_COORDENADA.sub("", p).strip() for p in partes[-repeticiones:]]
        if len(ultimas) == repeticiones and len(set(ultimas)) == 1 and sum(c.isalnum() for c in _ETIQUETA.sub("", ultimas[0])) >= 3:
            return True
    m = _REPETICION.search(texto.rstrip()[-600:])
    return m is not None and any(c.isalnum() for c in m.group(1))


class CorteBucles:
    """Criterio de parada por página: cada CADA pasos revisa el final de cada página del lote y corta
    la que entró en un bucle (en_bucle). Las demás siguen."""

    CADA = 32
    VENTANA = 400  # tokens del final que se revisan

    def __init__(self, tokenizador, relleno: int | None):
        self.tokenizador = tokenizador
        self.relleno = relleno
        self.cortadas: set[int] = set()
        self._inicio = 0
        self._llamadas = 0

    def reiniciar(self, largo_entrada: int) -> None:
        self.cortadas = set()
        self._inicio = largo_entrada
        self._llamadas = 0

    def __call__(self, input_ids, scores, **kwargs):
        import torch

        self._llamadas += 1
        parar = torch.zeros(input_ids.shape[0], dtype=torch.bool, device=input_ids.device)
        if self._llamadas % self.CADA:
            return parar
        cola = input_ids[:, max(self._inicio, input_ids.shape[1] - self.VENTANA) :].tolist()
        textos = self.tokenizador.batch_decode(cola, skip_special_tokens=False)
        for fila, (tokens, texto) in enumerate(zip(cola, textos)):
            # Una página que ya terminó sigue con el token de relleno: no se revisa.
            if fila in self.cortadas or (tokens and tokens[-1] == self.relleno):
                continue
            if en_bucle(texto):
                self.cortadas.add(fila)
                parar[fila] = True
        return parar


@dataclass(frozen=True)
class ConfianzaPagina:
    digitos: int  # dígitos en el texto leído (sin etiquetas ni coordenadas)
    confianza: float | None  # probabilidad media de los tokens con dígitos, ponderada por dígitos
    minima: float | None  # la menor probabilidad de un token con dígitos
    # (probabilidad, dígitos) de cada token con dígitos, en orden: con esto worker_gpu/calidad_vlm.py
    # cuenta los dígitos dudosos.
    pares: tuple[tuple[float, int], ...] = ()


def confianza_numeros(ids: list[int], probabilidades: list[float], textos: list[str], especiales: set[int]) -> ConfianzaPagina:
    """La confianza del VLM en los números de una página. `textos`: cada token decodificado por
    separado. `especiales`: los ids que no son texto (las etiquetas DocTags que sí son tokens).
    Cuentan solo los dígitos que quedan fuera de una etiqueta en el texto armado."""
    unido = "".join(textos)
    en_etiqueta = bytearray(len(unido))
    for m in _ETIQUETA.finditer(unido):
        en_etiqueta[m.start() : m.end()] = b"\x01" * (m.end() - m.start())
    suma, digitos, minima = 0.0, 0, None
    pares: list[tuple[float, int]] = []
    posicion = 0
    for token, probabilidad, texto in zip(ids, probabilidades, textos):
        inicio, posicion = posicion, posicion + len(texto)
        if token in especiales:
            continue
        n = sum(1 for k, c in enumerate(texto) if c.isdigit() and not en_etiqueta[inicio + k])
        if not n:
            continue
        suma += probabilidad * n
        digitos += n
        minima = probabilidad if minima is None else min(minima, probabilidad)
        pares.append((probabilidad, n))
    return ConfianzaPagina(digitos, suma / digitos if digitos else None, minima, tuple(pares))


# --- Resultado --------------------------------------------------------------------------------


@dataclass(frozen=True)
class PaginaVlm:
    numero: int
    segundos: float  # los del lote, repartidos entre sus páginas (más la relectura, si hubo)
    tokens: int
    cortada: bool  # la cortó CorteBucles o llegó a VLM_MAX_TOKENS
    confianza: ConfianzaPagina
    marcas_negrita: int  # marcas de negrita en la respuesta cruda
    vram_mb: int | None  # pico de memoria de la GPU reservada por torch durante el lote
    bucle: bool = False  # la cortó CorteBucles
    releida: bool = False  # salió con una tabla vacía y se releyó con un render más suave
    tabla_vacia: bool = False  # quedó con una tabla sin celdas (también después de releerla)


@dataclass
class ResultadoVlm:
    documentos: list  # un DoclingDocument por página leída, con su número de página del PDF
    paginas: list[PaginaVlm]
    paginas_total: int
    parcial: bool  # se alcanzó el límite antes de leer todas las páginas
    segundos: float
    negrita: int = 0  # elementos con formato de negrita en los documentos
    tokens_distintos: int = 0  # tokens registrados que no calzan con los generados (debería ser 0)

    @property
    def paginas_leidas(self) -> int:
        return len(self.paginas)

    @property
    def paginas_cortadas(self) -> int:
        return sum(1 for p in self.paginas if p.cortada)

    @property
    def digitos(self) -> int:
        return sum(p.confianza.digitos for p in self.paginas)

    @property
    def confianza_numeros(self) -> float | None:
        """La de todas las páginas, ponderada por dígitos; None si no se leyó ningún número."""
        con_numeros = [p.confianza for p in self.paginas if p.confianza.confianza is not None]
        digitos = sum(c.digitos for c in con_numeros)
        return sum(c.confianza * c.digitos for c in con_numeros) / digitos if digitos else None

    @property
    def vram_mb(self) -> int | None:
        picos = [p.vram_mb for p in self.paginas if p.vram_mb is not None]
        return max(picos) if picos else None


# --- Carga del modelo ---------------------------------------------------------------------------


@dataclass
class _Convertidor:
    convertidor: object  # DocumentConverter
    pipeline: object  # la instancia de _clase_pipeline()
    registro: RegistroConfianza
    tokenizador: object
    especiales: set[int]
    clave: tuple
    carga_s: float
    vram_mb: int | None = None
    detalle: dict = field(default_factory=dict)


def cuda_no_disponible() -> str | None:
    """Por qué no se puede usar la GPU, o None. No carga el modelo."""
    try:
        import torch
    except ImportError:
        return "torch no está instalado"
    if not torch.cuda.is_available():
        if "+cpu" in torch.__version__:
            return f"torch {torch.__version__} es solo para CPU: instala requirements-gpu.txt"
        return "torch no encuentra una GPU con CUDA (revisa el driver de NVIDIA)"
    return None


def _clase_pipeline() -> type:
    """El pipeline VLM de Docling con tres agregados: repara la respuesta DocTags antes de leerla; a una
    respuesta en Markdown le quita los tokens especiales (el <|im_end|> de LightOnOCR-2) y le pone saltos
    duros, para que cada línea quede en la suya (markdown_vlm.preparar_respuesta); y guarda una copia del
    documento de cada página (Docling las une en uno por llamada), para poder cambiar una página releída."""
    global _clase
    if _clase is None:
        from docling.datamodel.base_models import InputFormat
        from docling.pipeline.vlm_pipeline import VlmPipeline

        class PipelineVlmNutriLink(VlmPipeline):
            def __init__(self, pipeline_options):
                super().__init__(pipeline_options)
                self.documentos_por_pagina: dict[int, object] = {}

            @staticmethod
            def _doctags_page_document(predicted_text, image):
                documento = VlmPipeline._doctags_page_document(doctags.reparar(predicted_text), image)
                doctags.restaurar(documento)
                return documento

            def _convert_text_page(self, conv_res, page, input_format, backend_class):
                respuesta = page.predictions.vlm_response
                if input_format == InputFormat.MD and respuesta is not None and respuesta.text:
                    respuesta.text = markdown_vlm.preparar_respuesta(respuesta.text)
                return super()._convert_text_page(conv_res, page, input_format, backend_class)

            def _finalize_page_document(self, conv_res, page):
                documento = super()._finalize_page_document(conv_res, page)
                self.documentos_por_pagina[page.page_no] = copy.deepcopy(documento)
                return documento

        _clase = PipelineVlmNutriLink
    return _clase


@contextmanager
def _cargar_con_su_clase(preset: str):
    """LightOnOCR-2 publica model_type «mistral3» en su config.json, y Docling lo carga con
    AutoModelForImageTextToText, que arma un Mistral3: los pesos de la parte visual no calzan y
    quedan sin entrenar (el modelo responde basura). Mientras se carga, el motor de transformers de
    Docling usa su clase propia, LightOnOcrForConditionalGeneration. Docling no se modifica."""
    if preset != "lightonocr":
        yield
        return
    import transformers
    from docling.models.inference_engines.vlm import transformers_engine

    generica = transformers_engine.AutoModelForImageTextToText

    class _ConSuClase:
        @staticmethod
        def from_pretrained(ruta, *args, **kwargs):
            return transformers.LightOnOcrForConditionalGeneration.from_pretrained(ruta, *args, **kwargs)

    transformers_engine.AutoModelForImageTextToText = _ConSuClase
    try:
        yield
    finally:
        transformers_engine.AutoModelForImageTextToText = generica


def _clave(config: ConfigWorker) -> tuple:
    return (config.vlm_modelo, config.vlm_escala, config.vlm_max_tokens, config.vlm_dtype, config.docling_modelos_dir)


def igualar_tamanos(entradas: list) -> list:
    """Las imágenes de un lote, todas del tamaño de la mayor, con blanco a la derecha y abajo. El
    procesador de LightOnOCR-2 no puede juntar en un lote imágenes de distinto tamaño (un PDF con
    páginas carta y A4); el blanco agregado no tiene texto que leer."""
    from PIL import Image

    if len({e.image.size for e in entradas}) <= 1:
        return entradas
    ancho = max(e.image.width for e in entradas)
    alto = max(e.image.height for e in entradas)
    salida = []
    for e in entradas:
        if e.image.size != (ancho, alto):
            fondo = Image.new("RGB", (ancho, alto), "white")
            fondo.paste(e.image.convert("RGB"), (0, 0))
            e = e.model_copy(update={"image": fondo})
        salida.append(e)
    return salida


def _instalar_registro(motor_vlm) -> tuple[RegistroConfianza, object, set[int]]:
    """Envuelve `generate` del modelo para que cada generación pase por RegistroConfianza y
    CorteBucles. Falla con un mensaje claro si la estructura interna de Docling cambió."""
    from transformers import LogitsProcessorList, StoppingCriteriaList

    modelo = getattr(motor_vlm, "vlm_model", None)
    procesador = getattr(motor_vlm, "processor", None)
    tokenizador = getattr(procesador, "tokenizer", None)
    if modelo is None or tokenizador is None or not callable(getattr(modelo, "generate", None)):
        raise RuntimeError(
            f"No se pudo instalar el registro de confianza: Docling {docling_cpu.VERSION_DOCLING} no expone el "
            "modelo ni su tokenizador como se esperaba (engine.vlm_model, engine.processor.tokenizer)."
        )
    relleno = getattr(tokenizador, "pad_token_id", None)
    registro_confianza = RegistroConfianza()
    corte = CorteBucles(tokenizador, relleno)
    original = modelo.generate

    def generate(*args, **kwargs):
        procesadores = kwargs.pop("logits_processor", None) or []
        criterios = kwargs.pop("stopping_criteria", None) or []
        entrada = kwargs.get("input_ids")
        largo = entrada.shape[1] if entrada is not None else 0
        registro_confianza.reiniciar()
        corte.reiniciar(largo)
        salida = original(
            *args,
            logits_processor=LogitsProcessorList([*procesadores, registro_confianza]),
            stopping_criteria=StoppingCriteriaList([*criterios, corte]),
            **kwargs,
        )
        secuencias = salida if getattr(salida, "ndim", 0) == 2 else getattr(salida, "sequences", None)
        generados = secuencias[:, largo:].tolist() if secuencias is not None else []
        registro_confianza.cerrar(generados, relleno, corte.cortadas)
        return salida

    modelo.generate = generate
    if callable(predict_batch := getattr(motor_vlm, "predict_batch", None)):
        motor_vlm.predict_batch = lambda entradas: predict_batch(igualar_tamanos(entradas))
    especiales = set(getattr(tokenizador, "all_special_ids", []) or [])
    especiales |= set(getattr(tokenizador, "added_tokens_decoder", {}) or {})
    return registro_confianza, tokenizador, especiales


def _crear(config: ConfigWorker) -> _Convertidor:
    if (problema := cuda_no_disponible()) is not None:
        raise RuntimeError(f"No se puede usar la GPU: {problema}.")
    # Con el modelo ya descargado, no se consulta Hugging Face al cargarlo: el worker arranca aunque el
    # Hub no responda, y sin el aviso «unauthenticated requests». Tiene que fijarse antes de importar
    # huggingface_hub (lo importa Docling, abajo). HF_HUB_OFFLINE en el entorno manda.
    if modelo_en_cache(config.vlm_modelo):
        os.environ.setdefault("HF_HUB_OFFLINE", "1")

    import torch
    from docling.backend.pypdfium2_backend import PyPdfiumDocumentBackend
    from docling.datamodel.accelerator_options import AcceleratorDevice, AcceleratorOptions
    from docling.datamodel.base_models import InputFormat
    from docling.datamodel.pipeline_options import VlmConvertOptions, VlmPipelineOptions
    from docling.datamodel.vlm_engine_options import TransformersVlmEngineOptions
    from docling.document_converter import DocumentConverter, PdfFormatOption

    inicio = time.perf_counter()
    motor_opciones = TransformersVlmEngineOptions(
        device=AcceleratorDevice.CUDA, torch_dtype=config.vlm_dtype, compile_model=False
    )
    vlm = VlmConvertOptions.from_preset(config.vlm_modelo, engine_options=motor_opciones, scale=config.vlm_escala)
    vlm = vlm.model_copy(update={"model_spec": vlm.model_spec.model_copy(update={"max_new_tokens": config.vlm_max_tokens})})
    opciones = VlmPipelineOptions(
        vlm_options=vlm,
        accelerator_options=AcceleratorOptions(device=AcceleratorDevice.CUDA),
        # Sin guardar la imagen de cada página en el documento: el Markdown no la usa.
        generate_page_images=False,
        artifacts_path=config.docling_modelos_dir,
    )
    # pypdfium2 solo renderiza: el VLM lee la imagen de cada página, también en los PDF con texto.
    convertidor = DocumentConverter(
        allowed_formats=[InputFormat.PDF],
        format_options={
            InputFormat.PDF: PdfFormatOption(pipeline_cls=_clase_pipeline(), pipeline_options=opciones, backend=PyPdfiumDocumentBackend)
        },
    )
    _silenciar_transformers()
    with _cargar_con_su_clase(config.vlm_modelo):
        pipeline = convertidor._get_pipeline(InputFormat.PDF)  # carga el modelo en la GPU
    etapas = getattr(pipeline, "build_pipe", None) or [None]
    motor_vlm = getattr(etapas[0], "engine", None)
    registro_confianza, tokenizador, especiales = _instalar_registro(motor_vlm)
    vram = round(torch.cuda.memory_reserved() / 2**20)
    detalle = {
        "modelo": MODELOS[config.vlm_modelo][1],
        "dispositivo": torch.cuda.get_device_name(0),
        "dtype": config.vlm_dtype,
        "atencion": getattr(motor_vlm.vlm_model.config, "_attn_implementation", None),
    }
    return _Convertidor(convertidor, pipeline, registro_confianza, tokenizador, especiales, _clave(config), time.perf_counter() - inicio, vram, detalle)


def _obtener(config: ConfigWorker) -> _Convertidor:
    global _cargado
    if _cargado is None or _cargado.clave != _clave(config):
        if _cargado is not None:
            _soltar()
        _cargado = _crear(config)
    return _cargado


def cargar(config: ConfigWorker) -> _Convertidor:
    """Carga el modelo en la GPU (lo descarga la primera vez). Devuelve el convertidor cargado, con
    los segundos de la carga y la memoria de la GPU que quedó reservada."""
    with _lock:
        return _obtener(config)


def _soltar() -> None:
    global _cargado
    if _cargado is None:
        return
    for pipeline in list(_cargado.convertidor.initialized_pipelines.values()):
        for etapa in getattr(pipeline, "build_pipe", []):
            if (motor_vlm := getattr(etapa, "engine", None)) is not None:
                motor_vlm.cleanup()
                # Sin el motor, el __del__ de la etapa ya no tiene nada que limpiar, aunque algo la
                # retenga hasta el cierre de Python.
                del etapa.engine
    _cargado.convertidor.initialized_pipelines.clear()
    _cargado = None
    gc.collect()  # el envoltorio de generate deja un ciclo modelo → función → modelo
    import torch

    if torch.cuda.is_available():
        torch.cuda.empty_cache()


def liberar() -> None:
    """Suelta el modelo y la memoria de la GPU. Se llama antes de salir: si el modelo se suelta recién
    al cerrar Python, Docling intenta limpiarlo cuando sus módulos ya no existen y deja un error en la
    consola («Exception ignored in VlmConvertModel.__del__»)."""
    with _lock:
        _soltar()


# --- Relectura ----------------------------------------------------------------------------------


def _contar_negrita(documento) -> int:
    return sum(1 for item, _ in documento.iterate_items() if getattr(getattr(item, "formatting", None), "bold", False))


def _tabla_vacia(documento) -> bool:
    return any(not any(c.text.strip() for c in tabla.data.table_cells) for tabla in documento.tables)


def _numerar(documento, numero: int):
    """El documento de una página (Docling lo deja como página 1) con su número de página del PDF."""
    from docling_core.types.doc import ContentLayer

    for item, _ in documento.iterate_items(traverse_pictures=True, included_content_layers=set(ContentLayer)):
        for prov in getattr(item, "prov", []):
            prov.page_no = numero
    if documento.pages:
        pagina = next(iter(documento.pages.values()))
        pagina.page_no = numero
        documento.pages = {numero: pagina}
    return documento


def pagina_suave(datos: bytes, numero: int) -> bytes:
    """La página `numero` del PDF como un PDF de una página con su imagen en JPEG a DPI_SUAVE. Docling
    la vuelve a renderizar a 3x y la reduce, y queda más suave que la original: con eso, granite-docling
    llenó la tabla que había dejado vacía (subpaso 2 del Paso 10)."""
    import pypdfium2 as pdfium

    pdf = pdfium.PdfDocument(datos)
    try:
        imagen = pdf[numero - 1].render(scale=DPI_SUAVE / 72).to_pil().convert("RGB")
    finally:
        pdf.close()
    buf = io.BytesIO()
    imagen.save(buf, "PDF", resolution=DPI_SUAVE, quality=90)
    return buf.getvalue()


def _convertir(cargado: _Convertidor, datos: bytes, desde: int, hasta: int, por_lote: int, config: ConfigWorker):
    """Una llamada a Docling por las páginas desde..hasta. Devuelve, por página leída, su PaginaVlm (sin
    tiempo ni VRAM) y su documento numerado."""
    from docling.datamodel.base_models import ConversionStatus, DocumentStream
    from docling.datamodel.settings import settings

    cargado.pipeline.documentos_por_pagina.clear()
    # Docling junta en una sola llamada al modelo hasta page_batch_size páginas (4 por defecto).
    previo = settings.perf.page_batch_size
    settings.perf.page_batch_size = por_lote
    try:
        resultado = cargado.convertidor.convert(
            DocumentStream(name="examen.pdf", stream=io.BytesIO(datos)), raises_on_error=False, page_range=(desde, hasta)
        )
    finally:
        settings.perf.page_batch_size = previo
    try:
        if resultado.status not in (ConversionStatus.SUCCESS, ConversionStatus.PARTIAL_SUCCESS):
            # Sin el detalle del error: podría traer texto del examen.
            raise RuntimeError(f"Docling no pudo releer las páginas {desde}-{hasta} (estado {resultado.status.value})")
        filas = cargado.registro.tomar()
        con_respuesta = [p for p in resultado.pages if p.predictions.vlm_response is not None]
        leidas, distintos = [], abs(len(filas) - len(con_respuesta))
        for pagina, fila in zip(con_respuesta, filas):
            respuesta = pagina.predictions.vlm_response
            tokens = respuesta.num_tokens or 0
            distintos += fila.distintos + abs(len(fila.ids) - tokens)
            documento = cargado.pipeline.documentos_por_pagina.get(pagina.page_no)
            if documento is None:
                continue
            textos = cargado.tokenizador.batch_decode([[i] for i in fila.ids], skip_special_tokens=False)
            vlm_pagina = PaginaVlm(
                numero=pagina.page_no,
                segundos=0.0,
                tokens=tokens,
                cortada=fila.bucle or tokens >= config.vlm_max_tokens,
                confianza=confianza_numeros(fila.ids, fila.probabilidades, textos, cargado.especiales),
                marcas_negrita=len(_NEGRITA.findall(respuesta.text or "")),
                vram_mb=None,
                bucle=fila.bucle,
            )
            leidas.append((vlm_pagina, documento))
        return leidas, distintos
    finally:
        del resultado


def convertir_pdf(datos: bytes, config: ConfigWorker, *, limite: float) -> ResultadoVlm:
    """Relee el PDF por lotes de VLM_PAGINAS_POR_LOTE páginas. `limite`: instante (time.monotonic)
    desde el que no se empieza otro lote; tampoco se empieza uno que, al ritmo de los anteriores, lo
    pasaría. Un lote empezado no se interrumpe. Una página que sale con una tabla vacía se relee una vez
    con un render más suave, si queda tiempo."""
    import torch

    total = docling_cpu.contar_paginas(datos)
    por_lote = config.vlm_paginas_por_lote
    documentos: list = []
    paginas: list[PaginaVlm] = []
    duraciones: list[float] = []
    parcial = False
    negrita = distintos = 0

    with _lock:
        cargado = _obtener(config)
        inicio = time.perf_counter()
        for desde in range(1, total + 1, por_lote):
            ritmo = sum(duraciones) / len(duraciones) if duraciones else 0.0
            if time.monotonic() + ritmo > limite:
                parcial = True
                break
            hasta = min(desde + por_lote - 1, total)
            torch.cuda.reset_peak_memory_stats()
            antes = time.perf_counter()
            leidas, d = _convertir(cargado, datos, desde, hasta, por_lote, config)
            distintos += d
            duracion = time.perf_counter() - antes
            duraciones.append(duracion)
            for i, (p, documento) in enumerate(leidas):
                p = PaginaVlm(**{**p.__dict__, "segundos": duracion / len(leidas), "tabla_vacia": _tabla_vacia(documento)})
                if p.tabla_vacia and config.vlm_reintentar_tablas_vacias and time.monotonic() + duracion / len(leidas) < limite:
                    antes_relectura = time.perf_counter()
                    otra, d = _convertir(cargado, pagina_suave(datos, p.numero), 1, 1, 1, config)
                    distintos += d
                    extra = time.perf_counter() - antes_relectura
                    if otra and not _tabla_vacia(otra[0][1]):
                        nueva, documento = otra[0]
                        p = PaginaVlm(**{**nueva.__dict__, "numero": p.numero, "segundos": p.segundos + extra, "releida": True})
                    else:
                        p = PaginaVlm(**{**p.__dict__, "segundos": p.segundos + extra, "releida": True})
                vram = round(torch.cuda.max_memory_reserved() / 2**20)
                p = PaginaVlm(**{**p.__dict__, "vram_mb": vram})
                documentos.append(_numerar(documento, p.numero))
                negrita += _contar_negrita(documento)
                paginas.append(p)
                registro.info(
                    "vlm: página %d de %d tokens=%d cortada=%s bucle=%s tabla_vacia=%s releida=%s digitos=%d confianza=%s minima=%s",
                    p.numero,
                    total,
                    p.tokens,
                    p.cortada,
                    p.bucle,
                    p.tabla_vacia,
                    p.releida,
                    p.confianza.digitos,
                    None if p.confianza.confianza is None else round(p.confianza.confianza, 4),
                    None if p.confianza.minima is None else round(p.confianza.minima, 4),
                )
            registro.info("vlm: lote páginas %d-%d de %d s=%.1f", desde, hasta, total, duracion)
        segundos = time.perf_counter() - inicio

    docling_cpu.liberar_memoria()
    torch.cuda.empty_cache()  # en espera, el worker ocupa solo el modelo en la GPU
    return ResultadoVlm(documentos, paginas, total, parcial, segundos, negrita, distintos)
