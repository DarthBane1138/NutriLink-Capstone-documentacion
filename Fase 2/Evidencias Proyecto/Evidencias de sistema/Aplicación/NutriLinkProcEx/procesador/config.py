"""Configuración del Procesador, leída de variables de entorno (y de .env en local)."""

from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import Field, SecretStr, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Config(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    # Servicio. La key es opcional aquí para que el CLI funcione sin ella;
    # el servicio HTTP se niega a arrancar si falta (ver app.py).
    procesador_api_key: SecretStr | None = None
    nivel_log: Literal["DEBUG", "INFO", "WARNING", "ERROR"] = "INFO"
    # Herramientas de prueba: Swagger (/docs) y la subida directa (/procesar/archivo). En producción
    # (Railway) van apagadas; si no, responden 404, como una ruta que no existe.
    docs_activos: bool = True

    # Límites del archivo recibido
    tamano_maximo_mb: float = Field(5, gt=0)
    maximo_paginas: int = Field(30, gt=0)
    timeout_descarga_s: float = Field(30, gt=0)
    # Hosts desde los que se acepta descargar, separados por comas; "*.dominio" acepta cualquier
    # subdominio. Vacío acepta cualquiera (en local). En producción: *.r2.cloudflarestorage.com.
    descarga_hosts_permitidos: str = ""

    # Clasificador
    clasificador_min_caracteres: int = Field(30, ge=1)
    clasificador_area_imagen: float = Field(0.10, gt=0, le=1)

    # Algoritmo A y su validación
    a_separacion_columnas: float = Field(0.7, gt=0)
    a_min_legibilidad: float = Field(0.98, ge=0, le=1)
    a_min_cobertura: float = Field(0.99, ge=0, le=1)
    a_min_consistencia: float = Field(0.90, ge=0, le=1)

    # Ruta Docling, siempre en CPU (la GPU es del Paso 10)
    ocr_motor: Literal["rapidocr", "tesseract", "easyocr"] = "rapidocr"
    ocr_tesseract_cmd: str = "tesseract"
    docling_hilos: int = Field(4, ge=1)
    docling_tablas: Literal["precisa", "rapida"] = "precisa"
    docling_emparejar_celdas: bool = True
    # auto: docling-parse si el PDF trae capa de texto, pypdfium2 si solo trae imágenes (ver
    # docling_cpu.elegir_lector). Los otros dos valores fijan un lector para todo.
    docling_lector_pdf: Literal["auto", "docling-parse", "pypdfium2"] = "auto"
    docling_tiempo_maximo_s: float = Field(90, gt=0)
    # Páginas por llamada a Docling. Un PDF se convierte por bloques para acotar la memoria (en
    # Railway, 8 páginas de una vez hacían que el sistema matara el proceso). Con 1, además, cada
    # página conserva su encabezado: convertido entero, Docling junta los que se repiten.
    docling_paginas_por_bloque: int = Field(1, ge=1)
    docling_modelos_dir: Path | None = None

    # Control de calidad de la ruta Docling (procesador/calidad_docling.py). Fijados con los 34
    # archivos de prueba del Paso 5; se recalibran en el Paso 6
    docling_min_calidad: float = Field(0.96, ge=0, le=1)
    docling_min_caracteres: int = Field(100, ge=0)  # solo atrapa lecturas casi vacías
    docling_exigir_tabla: bool = True

    # Imágenes (tipo C): tope del lado mayor, en píxeles, antes de pasarlas a Docling
    imagen_lado_maximo_px: int = Field(3300, ge=500)

    @field_validator("procesador_api_key", "docling_modelos_dir", mode="before")
    @classmethod
    def _vacia_es_falta(cls, valor: object) -> object:
        # "PROCESADOR_API_KEY=" sin valor (recién copiado de .env.example) cuenta como falta.
        return None if isinstance(valor, str) and not valor.strip() else valor

    @field_validator("procesador_api_key")
    @classmethod
    def _largo_minimo_key(cls, valor: SecretStr | None) -> SecretStr | None:
        if valor is not None and len(valor.get_secret_value()) < 16:
            raise ValueError("PROCESADOR_API_KEY debe tener al menos 16 caracteres")
        return valor

    @property
    def tamano_maximo_bytes(self) -> int:
        return int(self.tamano_maximo_mb * 1024 * 1024)

    @property
    def hosts_permitidos(self) -> tuple[str, ...]:
        return tuple(h.strip().lower() for h in self.descarga_hosts_permitidos.split(",") if h.strip())


@lru_cache
def obtener_config() -> Config:
    """Carga la configuración una sola vez."""
    return Config()
