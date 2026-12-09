"""Cliente de los endpoints del resumen del paciente en la API (nota de traspaso del Paso 2, «Lo que necesita
el Procesador»), sobre el cliente del worker (worker_gpu/api.py, sin modificarlo): el mismo WORKER_GPU_TOKEN y
el mismo manejo de 401/403 (TokenInvalido) y de la red (ErrorApi).

- POST /worker_gpu/resumen_paciente/tomar             toma el pedido más antiguo y entrega la ficha
- POST /worker_gpu/resumen_paciente/devolver/:id      devuelve el texto o la falla

El token y la ficha nunca se registran ni se muestran.
"""

from dataclasses import dataclass, field

from worker_gpu.api import ClienteApi, Devolucion, ErrorApi


class TrabajoSinId(ErrorApi):
    """La API entregó un pedido sin id_paciente_resumen: queda en curso y no se puede cerrar."""


@dataclass(frozen=True)
class TrabajoPaciente:
    id_paciente_resumen: int
    ficha: object = field(repr=False)  # la ficha del paciente: son datos de salud


@dataclass(frozen=True)
class Toma:
    trabajo: TrabajoPaciente | None
    mensaje: str  # el de la API cuando no hay trabajo: turno de los exámenes o cola vacía


class ClienteApiPaciente(ClienteApi):
    def tomar_paciente(self) -> Toma:
        """El siguiente pedido con su ficha, o ninguno con el mensaje de la API. Lanza ErrorApi con un 5xx o una
        falla de red, TrabajoSinId si el pedido llegó sin id y TokenInvalido con 401 o 403."""
        respuesta = self._pedir("POST", "/resumen_paciente/tomar")
        try:
            cuerpo = respuesta.json()
        except ValueError:
            cuerpo = None  # un 502 del proxy de Railway, por ejemplo, llega sin JSON
        cuerpo = cuerpo if isinstance(cuerpo, dict) else {}
        if respuesta.status_code != 200:
            detalle = cuerpo.get("mensaje") or "sin JSON"
            raise ErrorApi(
                f"La API respondió HTTP {respuesta.status_code} al pedir un resumen del paciente ({detalle}).",
                http=respuesta.status_code, cuerpo=cuerpo,
            )  # fmt: skip
        datos = cuerpo.get("trabajo")
        if datos is None:
            return Toma(None, str(cuerpo.get("mensaje") or ""))
        try:
            return Toma(TrabajoPaciente(int(datos["id_paciente_resumen"]), datos.get("ficha")), "")
        except (KeyError, TypeError, ValueError, AttributeError) as exc:
            # Sin el contenido: trae la ficha.
            raise TrabajoSinId(f"La API entregó un pedido sin id_paciente_resumen ({type(exc).__name__}).", http=200) from None

    def devolver_paciente(self, id_paciente_resumen: int, cuerpo: dict) -> Devolucion:
        """Devuelve el texto o la falla. Una falla de red da http None; 401 o 403, TokenInvalido."""
        return self._devolver(f"/resumen_paciente/devolver/{id_paciente_resumen}", cuerpo)
