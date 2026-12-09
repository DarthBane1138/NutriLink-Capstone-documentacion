"""Configuración del worker de la GPU: la del Procesador (límites, clasificador e imágenes) más la
del VLM, la del resumen y la del ciclo con la API. Se lee de variables de entorno y del .env de este
repositorio. Los plazos y los límites del resumen son constantes de worker_gpu/resumen.py."""

import re
from functools import lru_cache
from pathlib import Path
from typing import Literal

import httpx
from pydantic import Field, SecretStr, field_validator
from pydantic_settings import SettingsConfigDict

from procesador.config import Config
from worker_gpu.ollama import HOSTS_LOCALES

# El mismo formato que exige la API al arrancar (nota del Paso 9, sección 6): al menos 32 letras,
# números, - o _. Descarta también las comillas o los espacios que se cuelan al pegarlo.
_FORMATO_TOKEN = re.compile(r"[A-Za-z0-9_-]{32,}")


class ConfigWorker(Config):
    # Un error de validación nunca muestra el valor recibido: podría ser el token.
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore", hide_input_in_errors=True)

    # Ciclo con la API (nota del Paso 9, secciones 3 y 9). El token es el mismo WORKER_GPU_TOKEN de
    # la API; solo lo exigen `cola` y `correr`.
    worker_gpu_token: SecretStr | None = None
    worker_api_url: str = "https://nutrilinkapi-production.up.railway.app/api_nutrilink"
    # Con la cola vacía, cada cuánto se vuelve a pedir un trabajo (decisión 3 del Paso 10).
    worker_espera_cola_vacia_s: float = Field(30, gt=0)
    # Después de devolver un error, de un 5xx de /tomar o de una falla de red. Con fallas seguidas,
    # la espera se duplica hasta WORKER_ESPERA_MAXIMA_S.
    worker_espera_tras_error_s: float = Field(30, gt=0)
    worker_espera_maxima_s: float = Field(300, gt=0)
    # La relectura se corta este margen antes del plazo de la toma (15 min): queda tiempo para
    # devolver, y para reenviar si la API no responde.
    worker_margen_plazo_s: float = Field(180, ge=0)
    worker_timeout_api_s: float = Field(30, gt=0)
    # Solo se descarga de R2, como en el Procesador de Railway.
    worker_hosts_descarga: str = "*.r2.cloudflarestorage.com"
    # Carpeta del registro (worker_gpu.log, rotativo), relativa a la carpeta del repositorio.
    worker_log_dir: Path = Path("logs")
    # Mientras `correr` está abierto, Windows no se suspende por inactividad (ciclo.evitar_suspension).
    worker_evitar_suspension: bool = True

    @field_validator("worker_gpu_token", mode="before")
    @classmethod
    def _token_vacio_es_falta(cls, valor: object) -> object:
        return None if isinstance(valor, str) and not valor.strip() else valor

    @field_validator("worker_gpu_token")
    @classmethod
    def _formato_token(cls, valor: SecretStr | None) -> SecretStr | None:
        if valor is not None and not _FORMATO_TOKEN.fullmatch(valor.get_secret_value()):
            raise ValueError("WORKER_GPU_TOKEN debe tener al menos 32 caracteres: letras, números, - o _")
        return valor

    @property
    def hosts_descarga(self) -> tuple[str, ...]:
        return tuple(h.strip().lower() for h in self.worker_hosts_descarga.split(",") if h.strip())

    # VLM, con transformers en la GPU: un preset de Docling. Elegido en el subpaso 2 del Paso 10, con los
    # 41 exámenes de prueba: lightonocr (LightOnOCR-2, 1B), 99 % de los números y tablas en todos.
    # granite_docling (el de la propuesta) leyó el 78 % y glm_ocr (GLM-OCR) el 96 %, pero sin tablas.
    vlm_modelo: Literal["granite_docling", "glm_ocr", "lightonocr"] = "lightonocr"
    # Si una página sale con una tabla sin celdas, se relee una vez con un render más suave: a
    # granite-docling le pasa con algunas imágenes nítidas (subpaso 2 del Paso 10).
    vlm_reintentar_tablas_vacias: bool = True
    # Escala con que se renderiza cada página para el VLM (2 = 144 dpi, la del preset de Docling).
    vlm_escala: float = Field(2.0, gt=0, le=4)
    # Páginas que el modelo lee juntas, en una sola llamada. Con LightOnOCR-2 y 4 páginas: 22,6 s por
    # página (de a una, ~70 s) y 6,5 GB de VRAM mientras dura el lote. Con 8 no cabe en los 12 GB de
    # la 3080 Ti, y Windows pasa el resto a la RAM, mucho más lenta (subpaso 2 del Paso 10).
    vlm_paginas_por_lote: int = Field(4, ge=1, le=30)
    # Tope de tokens por página (el preset trae 8192). Una página que lo alcanza casi siempre es un
    # bucle, y en un lote las demás páginas la esperan.
    vlm_max_tokens: int = Field(4096, ge=256)
    vlm_dtype: Literal["bfloat16", "float16", "float32"] = "bfloat16"
    # Tope de una relectura con `python -m worker_gpu local`. En el ciclo lo fija el plazo de la toma.
    vlm_tiempo_maximo_s: float = Field(720, gt=0)

    # Control de calidad de la relectura (worker_gpu/calidad_vlm.py). Calibrados en el subpaso 3 del
    # Paso 10 con los 41 exámenes de prueba, contra la exactitud real de los números (buena: 97 % o más
    # recuperados y bien leídos; 35 buenas y 6 malas, todas fotos): con estos valores ninguna mala sale
    # listo y 3 buenas quedan en calidad_baja. LightOnOCR-2 casi nunca duda: 32 de las 35 buenas tienen
    # calidad ≥ 0,999 y 1,6 % o menos de dígitos dudosos; la foto de lejos, 0,992 y 14,7 %.
    vlm_min_calidad: float = Field(0.999, ge=0, le=1)
    # Un dígito es dudoso si el modelo lo eligió con probabilidad bajo VLM_PROBABILIDAD_DUDOSA; la
    # relectura queda en calidad_baja si la parte de dígitos dudosos pasa de VLM_MAX_DUDOSOS (1 = no se
    # revisa). Detecta lo que la confianza media no ve: una foto con 15 % de números mal leídos tuvo
    # confianza media 0,9999, pero 3,5 % de dígitos dudosos.
    vlm_probabilidad_dudosa: float = Field(0.999, gt=0, le=1)
    vlm_max_dudosos: float = Field(0.02, ge=0, le=1)
    vlm_min_caracteres: int = Field(100, ge=0)
    vlm_exigir_tabla: bool = True

    # Resumen de exámenes (Paso 12.4), con un LLM en Ollama. El modelo lo eligió la medición del Paso 12.1
    # (qwen3:8b, 4 bits); otro modelo pide volver a medir con scripts/medir_resumen.py. Va tal cual en el
    # campo modelo de cada resumen, que acepta hasta 50 caracteres.
    resumen_modelo: str = Field("qwen3:8b", min_length=1, max_length=50)
    # Ollama tiene que estar en este PC: el examen no sale de él. El puerto lo fija Ollama (OLLAMA_HOST).
    ollama_url: str = "http://127.0.0.1:11434"

    @field_validator("ollama_url")
    @classmethod
    def _ollama_en_este_pc(cls, valor: str) -> str:
        try:
            host = httpx.URL(valor).host
        except httpx.InvalidURL:
            host = ""
        if host not in HOSTS_LOCALES:
            raise ValueError("OLLAMA_URL tiene que ser de este PC: 127.0.0.1, localhost o ::1")
        return valor


@lru_cache
def obtener_config_worker() -> ConfigWorker:
    return ConfigWorker()
