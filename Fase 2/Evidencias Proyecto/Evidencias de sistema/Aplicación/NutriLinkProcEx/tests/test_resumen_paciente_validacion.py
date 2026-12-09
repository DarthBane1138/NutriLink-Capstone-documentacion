"""La validación del resumen del paciente (Paso 3, resumen_paciente/validacion.py): acomodar la forma y las
cuatro reglas, cada una con su motivo. Sin Ollama ni la API."""

import pytest

from resumen_paciente.validacion import acomodar, validar
from tests.test_resumen_paciente_ficha import ESPERADO as FICHA
from worker_gpu.validacion_resumen import Falla

TITULOS = ("Motivo de la consulta", "Desde la última consulta", "Alertas", "Antecedentes clave", "Pendientes")

# Un resumen de la ficha del ejemplo 5.4 que pasa: cada número está en la ficha.
BUENO = """Motivo de la consulta
- Cita del 23-10-2026 a las 15:00, por control mensual, según el motivo que escribió el paciente.
Desde la última consulta
- Última cita el 25-09-2026, 28 días antes de la cita actual.
- Bajó 1,6 kg en 36 días, entre las dos últimas mediciones.
- Según las notas de la última cita: bajar bebidas azucaradas.
Alertas
- Síntomas activos: reflujo e hinchazón.
- Diagnóstico de la última medición: Obesidad I.
Antecedentes clave
- Hipotiroidismo, con levotiroxina 50 µg.
- Rechaza el brócoli; prefiere preparaciones al horno.
Pendientes
- Revisar en el próximo control, según las notas de la última cita."""


def test_un_resumen_bueno_pasa_y_acomodar_no_lo_cambia():
    assert acomodar(BUENO, TITULOS) == BUENO
    assert validar(BUENO, FICHA, TITULOS, 1500) == []


def test_acomodar_arregla_solo_la_forma():
    desordenado = (
        "**Motivo de la consulta:**\n"
        "• Cita del 23-10-2026 a las 15:00, por control mensual.\n"
        "\n"
        "### ALERTAS\n"
        "  * Síntomas activos: reflujo e hinchazón.\n"
        "«Pendientes»: Revisar en el próximo control.\n"
        "- Desde la ultima consulta\n"
        "- Última cita el 25-09-2026.\n"
        "–\n"
    )
    assert acomodar(desordenado, TITULOS) == (
        "Motivo de la consulta\n"
        "- Cita del 23-10-2026 a las 15:00, por control mensual.\n"
        "Alertas\n"
        "- Síntomas activos: reflujo e hinchazón.\n"
        "Pendientes\n"
        "- Revisar en el próximo control.\n"
        "Desde la última consulta\n"
        "- Última cita el 25-09-2026."
    )


@pytest.mark.parametrize(
    "texto, maximo, falla",
    [
        ("Alertas\n- Reflujo.", 1500, Falla("largo", "tiene 18 caracteres; el mínimo es 40")),
        (BUENO, 300, Falla("largo", f"tiene {len(BUENO)} caracteres; el máximo es 300")),
        (
            "Resumen del paciente\n" + BUENO, 1500,
            Falla("titulos", "no tiene la forma pedida: estas líneas no son un título ni un punto con «- »: «Resumen del paciente»"),
        ),
        (
            BUENO.removesuffix("\n- Revisar en el próximo control, según las notas de la última cita."), 1500,
            Falla("titulos", "no tiene la forma pedida: estos títulos no tienen puntos: «Pendientes». Si la ficha no trae datos para un título, no lo escribas"),
        ),
        (
            "- Síntomas activos: reflujo e hinchazón, según la ficha.", 1500,
            Falla("titulos", "no tiene la forma pedida: no tiene ninguno de los títulos: «Motivo de la consulta», "
                  "«Desde la última consulta», «Alertas», «Antecedentes clave» y «Pendientes»"),
        ),
        (BUENO.replace("reflujo e hinchazón", "**reflujo** e hinchazón"), 1500, Falla("formato", "no es texto plano: trae negrita")),
        (
            BUENO + "\n- Lleva 3 controles.", 1500,
            Falla("numeros", "trae números que no están en la ficha: 3. Usa solo los números de la ficha, tal como aparecen; no calcules ni cuentes"),
        ),
    ],
    ids=["corto", "largo", "linea_suelta", "titulo_sin_puntos", "sin_titulos", "markdown", "numero_ajeno"],
)  # fmt: skip
def test_cada_regla_falla_con_su_motivo(texto, maximo, falla):
    assert validar(texto, FICHA, TITULOS, maximo) == [falla]
