"""Descarga del examen desde la URL prefirmada de R2.

La URL completa nunca se registra: su query lleva la firma, que da acceso al archivo.
"""

import asyncio
import logging
from urllib.parse import urlsplit

import httpx

from procesador.errores import DescargaFallida, archivo_muy_grande

registro = logging.getLogger(__name__)
# httpx registra cada pedido con la URL completa en nivel INFO: eso filtraría la firma.
logging.getLogger("httpx").setLevel(logging.WARNING)
logging.getLogger("httpcore").setLevel(logging.WARNING)

# 403: URL vencida o mal firmada; con una URL nueva puede funcionar.
_ESTADOS_REINTENTABLES = {403, 408, 429}


def host_de(url: str) -> str:
    return urlsplit(url).hostname or "?"


def host_permitido(host: str, permitidos: tuple[str, ...]) -> bool:
    """Sin lista, cualquier host. "*.dominio" acepta los subdominios de dominio, no dominio mismo."""
    if not permitidos:
        return True
    host = host.lower()
    return any(host.endswith(p[1:]) if p.startswith("*.") else host == p for p in permitidos)


async def descargar(url: str, *, tope_bytes: int, timeout_s: float, hosts_permitidos: tuple[str, ...] = ()) -> bytes:
    """Baja el archivo completo en memoria, sin seguir redirecciones y con un tope de tamaño.

    Con `hosts_permitidos` (DESCARGA_HOSTS_PERMITIDOS), una URL de otro host ni se intenta: así el
    Procesador no puede usarse para pedir direcciones internas de la red de Railway."""
    if not host_permitido(host_de(url), hosts_permitidos):
        registro.warning("Descarga rechazada: el host %s no está en DESCARGA_HOSTS_PERMITIDOS", host_de(url))
        raise DescargaFallida("La URL del examen no apunta a un almacenamiento permitido.", reintentable=False)
    try:
        async with asyncio.timeout(timeout_s):
            async with httpx.AsyncClient(timeout=timeout_s, follow_redirects=False) as cliente:
                async with cliente.stream("GET", url) as respuesta:
                    if respuesta.status_code != 200:
                        estado = respuesta.status_code
                        reintentable = estado >= 500 or estado in _ESTADOS_REINTENTABLES
                        raise DescargaFallida(
                            f"El almacenamiento respondió HTTP {estado} al descargar el examen.",
                            reintentable=reintentable,
                        )

                    largo = respuesta.headers.get("content-length")
                    if largo is not None and largo.isdigit() and int(largo) > tope_bytes:
                        raise archivo_muy_grande(tope_bytes)

                    datos = bytearray()
                    async for trozo in respuesta.aiter_bytes():
                        datos.extend(trozo)
                        if len(datos) > tope_bytes:
                            raise archivo_muy_grande(tope_bytes)
                    return bytes(datos)
    except (TimeoutError, httpx.TimeoutException):
        raise DescargaFallida(f"La descarga superó {timeout_s:g} s.", reintentable=True) from None
    except httpx.HTTPError as exc:
        # El mensaje de httpx puede incluir la URL con su firma: solo se informa el tipo de falla.
        registro.warning("Descarga fallida desde %s: %s", host_de(url), type(exc).__name__)
        raise DescargaFallida(
            f"No se pudo conectar con el almacenamiento ({type(exc).__name__}).", reintentable=True
        ) from None
