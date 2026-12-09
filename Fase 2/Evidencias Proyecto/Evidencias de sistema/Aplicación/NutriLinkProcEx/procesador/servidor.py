"""Arranca el servicio en producción (Railway), escuchando en IPv4 e IPv6 a la vez.

Uso:  python -m procesador.servidor     (el puerto viene en la variable PORT; 8010 por defecto)

`uvicorn --host ::` deja el socket solo en IPv6: asyncio y uvloop desactivan el modo dual cuando
reciben una dirección. En el primer despliegue (Paso 6), el healthcheck de Railway nunca llegó
aunque el servicio estaba arriba. Aquí el socket se abre en :: con IPV6_V6ONLY desactivado y se le
entrega a uvicorn ya abierto, así acepta las dos familias: el healthcheck, el dominio público y la
red privada (nutrilink-procesador.railway.internal), tenga el entorno IPv4 o solo IPv6.

En local se sigue usando `uvicorn procesador.app:app --reload --port 8010`.
"""

import os
import socket

import uvicorn


def abrir_socket(puerto: int) -> socket.socket:
    """Socket TCP en :: que acepta conexiones IPv6 e IPv4 (como ::ffff:a.b.c.d)."""
    sock = socket.socket(socket.AF_INET6, socket.SOCK_STREAM)
    if os.name != "nt":
        # En Linux permite reabrir el puerto al reiniciar; en Windows tiene otro significado.
        sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    sock.setsockopt(socket.IPPROTO_IPV6, socket.IPV6_V6ONLY, 0)
    sock.bind(("::", puerto))
    return sock


def main() -> None:
    puerto = int(os.environ.get("PORT", "8010"))
    sock = abrir_socket(puerto)
    # host y port solo se usan en el mensaje de inicio: el socket ya está abierto.
    config = uvicorn.Config("procesador.app:app", host="::", port=puerto)
    uvicorn.Server(config).run(sockets=[sock])


if __name__ == "__main__":
    main()
