import socket
import threading

import pytest

from procesador.servidor import abrir_socket


@pytest.mark.parametrize("familia, direccion", [(socket.AF_INET, "127.0.0.1"), (socket.AF_INET6, "::1")], ids=["ipv4", "ipv6"])
def test_el_socket_acepta_ipv4_e_ipv6(familia, direccion):
    # El healthcheck de Railway no llegaba con `uvicorn --host ::`, que deja el socket solo en IPv6.
    servidor = abrir_socket(0)
    servidor.listen()
    puerto = servidor.getsockname()[1]
    aceptadas = []
    hilo = threading.Thread(target=lambda: aceptadas.append(servidor.accept()[0]))
    hilo.start()
    try:
        with socket.socket(familia, socket.SOCK_STREAM) as cliente:
            cliente.settimeout(5)
            cliente.connect((direccion, puerto))
        hilo.join(5)
        assert aceptadas, f"el socket no aceptó la conexión por {direccion}"
    finally:
        for s in aceptadas:
            s.close()
        servidor.close()
