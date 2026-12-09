"""Cliente de los endpoints del worker en la API de NutriLink: los de la GPU (nota del Paso 9, sección 3)
y los del resumen (nota del Paso 12.3, sección 3).

- GET  /worker_gpu/cola                            cuántos exámenes esperan a la GPU; no cambia nada
- POST /worker_gpu/tomar                           toma el siguiente y entrega la URL para descargarlo
- POST /worker_gpu/devolver/:uuid_examen           devuelve el resultado o el error de una toma
- GET  /worker_gpu/resumen/cola                    cuántos resúmenes esperan; no cambia nada
- POST /worker_gpu/resumen/tomar                   toma el siguiente resumen y entrega el Markdown vigente
- POST /worker_gpu/resumen/devolver/:id_resumen    devuelve el texto del resumen o la falla

Todas las llamadas llevan Authorization: Bearer <WORKER_GPU_TOKEN>. El token, la URL firmada y el
Markdown del examen nunca se registran ni se muestran: el trabajo de la GPU solo deja ver el host de la
descarga, y el del resumen, el largo del Markdown.
"""

import logging
from dataclasses import dataclass, field

import httpx

from procesador.descarga import host_de

registro = logging.getLogger(__name__)


class ErrorApi(Exception):
    """La API respondió algo distinto de 200, o no respondió (`http` None). `cuerpo`: su JSON, si trajo."""

    def __init__(self, mensaje: str, *, http: int | None = None, cuerpo: dict | None = None):
        super().__init__(mensaje)
        self.mensaje = mensaje
        self.http = http
        self.cuerpo = cuerpo or {}


class TokenInvalido(ErrorApi):
    """401 o 403: el worker no puede seguir sin un token válido."""


@dataclass(frozen=True)
class Trabajo:
    uuid_examen: str
    nombre_examen: str
    intento: int
    max_intentos: int
    plazo_minutos: float
    tipo_mime: str | None
    tamano_bytes: int | None
    url: str = field(repr=False)  # URL prefirmada de R2: es una credencial
    expira_en_segundos: int | None = None

    @property
    def host(self) -> str:
        return host_de(self.url)


@dataclass(frozen=True)
class TrabajoResumen:
    """Un resumen tomado de la cola (nota del Paso 12.3, sección 3.4)."""

    id_resumen: int
    nombre_examen: str
    numero_version: int | None
    aviso_calidad: str | None
    intento: int
    max_intentos: int
    plazo_minutos: float
    markdown: str = field(repr=False)  # el Markdown vigente del examen: es un dato de salud


@dataclass(frozen=True)
class Devolucion:
    """La respuesta de /devolver: el código HTTP y el JSON (vacío si no trajo, o si no hubo respuesta)."""

    http: int | None
    cuerpo: dict

    @property
    def mensaje(self) -> str:
        return str(self.cuerpo.get("mensaje") or "")


def _json(respuesta: httpx.Response) -> dict:
    try:
        cuerpo = respuesta.json()
    except ValueError:
        return {}  # un 502 del proxy de Railway, por ejemplo, llega sin JSON
    return cuerpo if isinstance(cuerpo, dict) else {}


def _trabajo(datos: dict) -> Trabajo:
    try:
        descarga = datos["descarga"]
        return Trabajo(
            uuid_examen=str(datos["uuid_examen"]),
            nombre_examen=str(datos.get("nombre_examen") or ""),
            intento=int(datos["intento"]),
            max_intentos=int(datos.get("max_intentos") or 0),
            plazo_minutos=float(datos.get("plazo_minutos") or 15),
            tipo_mime=datos.get("tipo_mime"),
            tamano_bytes=datos.get("tamano_bytes"),
            url=str(descarga["url"]),
            expira_en_segundos=descarga.get("expira_en_segundos"),
        )
    except (KeyError, TypeError, ValueError) as exc:
        # Sin el contenido: trae la URL firmada.
        raise ErrorApi(f"La API entregó un trabajo sin el formato esperado ({type(exc).__name__}).", http=200) from None


def _trabajo_resumen(datos: dict) -> TrabajoResumen:
    try:
        if not isinstance(datos["markdown"], str):
            raise TypeError("markdown")
        return TrabajoResumen(
            id_resumen=int(datos["id_resumen"]),
            nombre_examen=str(datos.get("nombre_examen") or ""),
            numero_version=None if datos.get("numero_version") is None else int(datos["numero_version"]),
            aviso_calidad=datos.get("aviso_calidad"),
            intento=int(datos["intento"]),
            max_intentos=int(datos.get("max_intentos") or 0),
            plazo_minutos=float(datos.get("plazo_minutos") or 5),
            markdown=datos["markdown"],
        )
    except (KeyError, TypeError, ValueError) as exc:
        # Sin el contenido ni el detalle de la excepción: trae el Markdown del examen.
        raise ErrorApi(f"La API entregó un resumen sin el formato esperado ({type(exc).__name__}).", http=200) from None


class ClienteApi:
    def __init__(self, base: str, token: str, *, timeout_s: float = 30, transport: httpx.BaseTransport | None = None):
        self._cliente = httpx.Client(
            base_url=base.rstrip("/") + "/worker_gpu",
            headers={"Authorization": f"Bearer {token}"},
            timeout=timeout_s,
            follow_redirects=False,
            transport=transport,
        )

    def cerrar(self) -> None:
        self._cliente.close()

    def _pedir(self, metodo: str, ruta: str, **kwargs) -> httpx.Response:
        try:
            respuesta = self._cliente.request(metodo, ruta, **kwargs)
        except httpx.HTTPError as exc:
            raise ErrorApi(f"No se pudo conectar con la API ({type(exc).__name__}).") from None
        if respuesta.status_code in (401, 403):
            cuerpo = _json(respuesta)
            raise TokenInvalido(
                f"La API rechazó el token (HTTP {respuesta.status_code}: {cuerpo.get('mensaje', '')}). "
                "Revisa WORKER_GPU_TOKEN en el .env: debe ser el mismo de la API.",
                http=respuesta.status_code,
                cuerpo=cuerpo,
            )
        return respuesta

    def _cola(self, ruta: str, que: str) -> dict:
        respuesta = self._pedir("GET", ruta)
        cuerpo = _json(respuesta)
        if respuesta.status_code != 200 or not isinstance(cuerpo.get("cola"), dict):
            raise ErrorApi(f"La API respondió HTTP {respuesta.status_code} al consultar {que}.", http=respuesta.status_code, cuerpo=cuerpo)
        return cuerpo["cola"]

    def _tomar(self, ruta: str, que: str) -> dict | None:
        """El trabajo que entregó la API, o None con la cola vacía. Lanza ErrorApi con un 5xx o una falla de red."""
        respuesta = self._pedir("POST", ruta)
        cuerpo = _json(respuesta)
        if respuesta.status_code != 200:
            detalle = cuerpo.get("mensaje") or "sin JSON"
            raise ErrorApi(f"La API respondió HTTP {respuesta.status_code} al pedir {que} ({detalle}).", http=respuesta.status_code, cuerpo=cuerpo)
        return cuerpo.get("trabajo")

    def _devolver(self, ruta: str, cuerpo: dict) -> Devolucion:
        """Una falla de red da http None, para que el ciclo reenvíe."""
        try:
            respuesta = self._pedir("POST", ruta, json=cuerpo)
        except TokenInvalido:
            raise
        except ErrorApi:
            return Devolucion(None, {})
        return Devolucion(respuesta.status_code, _json(respuesta))

    def cola(self) -> dict:
        """{"en_espera": n, "procesando": m}."""
        return self._cola("/cola", "la cola")

    def tomar(self) -> Trabajo | None:
        """El siguiente trabajo, o None con la cola vacía. Lanza ErrorApi con un 5xx o una falla de red."""
        datos = self._tomar("/tomar", "un trabajo")
        return None if datos is None else _trabajo(datos)

    def devolver(self, uuid_examen: str, cuerpo: dict) -> Devolucion:
        """Devuelve el resultado o el error. Una falla de red da http None, para que el ciclo reenvíe."""
        return self._devolver(f"/devolver/{uuid_examen}", cuerpo)

    def cola_resumen(self) -> dict:
        """{"en_espera": n, "en_curso": m}."""
        return self._cola("/resumen/cola", "la cola del resumen")

    def tomar_resumen(self) -> TrabajoResumen | None:
        """El siguiente resumen, con el Markdown vigente, o None con la cola vacía. Lanza ErrorApi con un
        5xx o una falla de red."""
        datos = self._tomar("/resumen/tomar", "un resumen")
        return None if datos is None else _trabajo_resumen(datos)

    def devolver_resumen(self, id_resumen: int, cuerpo: dict) -> Devolucion:
        """Devuelve el texto del resumen o la falla. Una falla de red da http None, para que el ciclo reenvíe."""
        return self._devolver(f"/resumen/devolver/{id_resumen}", cuerpo)
