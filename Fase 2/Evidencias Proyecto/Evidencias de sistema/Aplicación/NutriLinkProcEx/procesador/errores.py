"""Las dos formas de terminar sin un Markdown.

- NoProcesable: el archivo es ilegible o no es un examen. Es un resultado (HTTP 200) y la API
  deja el examen en no_procesable.
- ErrorProcesador: falla técnica. La API recibe un error sin resultado y deja el examen en
  error; `reintentable` le dice si vale la pena volver a intentar.
"""

from typing import Any

from procesador.modelos import (
    CodigoError,
    CodigoMotivo,
    DetalleError,
    Motivo,
    RespuestaError,
    RespuestaProcesar,
    TipoDocumento,
)


class NoProcesable(Exception):
    def __init__(self, codigo: CodigoMotivo, mensaje: str, tipo_documento: TipoDocumento | None = None):
        super().__init__(mensaje)
        self.codigo = codigo
        self.mensaje = mensaje
        self.tipo_documento = tipo_documento

    def como_respuesta(self) -> RespuestaProcesar:
        return RespuestaProcesar(
            resultado="no_procesable",
            tipo_documento=self.tipo_documento,
            motivo=Motivo(codigo=self.codigo, mensaje=self.mensaje),
        )


def archivo_muy_grande(tope_bytes: int) -> NoProcesable:
    return NoProcesable("archivo_muy_grande", f"El archivo supera el máximo de {tope_bytes / 1024 / 1024:g} MB.")


class ErrorProcesador(Exception):
    def __init__(
        self,
        codigo: CodigoError,
        mensaje: str,
        *,
        http: int,
        reintentable: bool,
        tipo_documento: TipoDocumento | None = None,
        detalle: dict[str, Any] | None = None,
    ):
        super().__init__(mensaje)
        self.codigo = codigo
        self.mensaje = mensaje
        self.http = http
        self.reintentable = reintentable
        self.tipo_documento = tipo_documento
        self.detalle = detalle

    def como_respuesta(self) -> RespuestaError:
        return RespuestaError(
            error=DetalleError(
                codigo=self.codigo,
                mensaje=self.mensaje,
                reintentable=self.reintentable,
                tipo_documento=self.tipo_documento,
                detalle=self.detalle,
            )
        )


class DescargaFallida(ErrorProcesador):
    def __init__(self, mensaje: str, *, reintentable: bool):
        super().__init__("descarga_fallida", mensaje, http=502, reintentable=reintentable)
