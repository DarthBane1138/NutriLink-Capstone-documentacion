"""Contrato HTTP del Procesador.

Los valores de tipo_documento, ruta, aviso_calidad y resultado son exactamente los que acepta
la base de datos (ver ../traspasos/nota_traspaso_paso1_bd.md, sección 3). Si cambian allá,
cambian aquí.
"""

from typing import Any, Literal
from urllib.parse import urlsplit

from pydantic import BaseModel, Field, field_validator, model_validator

Resultado = Literal["listo", "provisorio", "calidad_baja", "no_procesable"]
TipoDocumento = Literal["A", "B", "C", "D1", "D2"]
Ruta = Literal["algoritmo_a", "docling_cpu", "vlm_gpu"]
AvisoCalidad = Literal["texto_pdf", "ocr", "calidad_baja_pendiente", "gpu", "gpu_calidad_baja"]

CodigoMotivo = Literal[
    "formato_no_soportado",
    "archivo_vacio",
    "archivo_muy_grande",
    "pdf_danado",
    "pdf_protegido",
    "pdf_sin_contenido",
    "demasiadas_paginas",
    "no_parece_examen",
    # Desde el Paso 5:
    "sin_texto",  # Docling no encontró ningún texto
    "imagen_danada",  # la imagen no se puede decodificar
]
CodigoError = Literal[
    "no_autorizado",
    "entrada_invalida",
    "descarga_fallida",
    "error_interno",
]

# Tabla "Resultado → estado, aviso y marca" de la nota del Paso 1: cada ruta y resultado
# tiene un único aviso posible.
AVISO_POR_RUTA_Y_RESULTADO: dict[tuple[str, str], str] = {
    ("algoritmo_a", "listo"): "texto_pdf",
    ("docling_cpu", "listo"): "ocr",
    ("docling_cpu", "provisorio"): "calidad_baja_pendiente",
    ("vlm_gpu", "listo"): "gpu",
    ("vlm_gpu", "calidad_baja"): "gpu_calidad_baja",
}


class SolicitudProcesar(BaseModel):
    url: str = Field(max_length=4096, description="URL prefirmada de descarga del examen en R2.")
    id_examen: int | None = Field(None, description="Solo para los registros del Procesador.")
    mime: str | None = Field(
        None,
        max_length=100,
        description="MIME declarado al subir. Manda la firma de bytes; si no coincide, solo se registra.",
    )

    @field_validator("url")
    @classmethod
    def _url_http(cls, valor: str) -> str:
        # Se guarda el texto original sin normalizar, para no alterar la firma de la URL.
        partes = urlsplit(valor)
        if partes.scheme not in ("http", "https") or not partes.netloc:
            raise ValueError("la URL debe ser http o https")
        return valor


class Motivo(BaseModel):
    codigo: CodigoMotivo
    mensaje: str


class RespuestaProcesar(BaseModel):
    """Respuesta con resultado (HTTP 200). Los campos que no aplican van en null."""

    resultado: Resultado
    tipo_documento: TipoDocumento | None = None
    ruta: Ruta | None = None
    calidad: float | None = Field(None, ge=0, le=1)
    aviso_calidad: AvisoCalidad | None = None
    motor: str | None = Field(None, max_length=50)
    markdown: str | None = None
    motivo: Motivo | None = None

    @model_validator(mode="after")
    def _coherente(self) -> "RespuestaProcesar":
        if self.resultado == "no_procesable":
            if self.motivo is None:
                raise ValueError("no_procesable exige motivo")
            if any(v is not None for v in (self.ruta, self.calidad, self.aviso_calidad, self.motor, self.markdown)):
                raise ValueError("no_procesable no lleva ruta, calidad, aviso, motor ni markdown")
            return self

        if self.motivo is not None:
            raise ValueError("solo no_procesable lleva motivo")
        if self.tipo_documento is None or self.ruta is None or self.aviso_calidad is None:
            raise ValueError("un resultado con versión exige tipo_documento, ruta y aviso_calidad")
        if not self.markdown or not self.markdown.strip():
            raise ValueError("el markdown no puede estar vacío")
        esperado = AVISO_POR_RUTA_Y_RESULTADO.get((self.ruta, self.resultado))
        if self.aviso_calidad != esperado:
            raise ValueError(f"la ruta {self.ruta} con resultado {self.resultado} no admite el aviso {self.aviso_calidad}")
        return self


class DetalleError(BaseModel):
    codigo: CodigoError
    mensaje: str
    reintentable: bool
    tipo_documento: TipoDocumento | None = None
    detalle: dict[str, Any] | None = None


class RespuestaError(BaseModel):
    """Respuesta de falla técnica (HTTP 4xx o 5xx). No lleva resultado."""

    error: DetalleError
