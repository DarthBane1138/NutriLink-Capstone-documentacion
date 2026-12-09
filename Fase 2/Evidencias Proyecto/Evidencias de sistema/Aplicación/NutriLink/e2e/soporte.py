import os

import pytest

from paginas.base import edad_cumplida, hoy_santiago


def identificador(variable):
    valor = os.environ.get(variable, "").strip()
    if not valor:
        pytest.skip(f"Falta {variable}. No se abrió la ficha y no se guardó nada.")
    return valor


def _rechazar(mensaje):
    pytest.fail(f"{mensaje} No se modificó al paciente.")


def exigir_persona(pagina, anios=None, sexo=None, dias=None, cumpleanos=False):
    nacimiento = pagina.nacimiento()
    hoy = hoy_santiago()
    if anios is not None:
        edad = edad_cumplida(nacimiento, hoy)
        if edad != anios:
            _rechazar(
                f"Hoy ({hoy.isoformat()}) el paciente tiene {edad} años y el caso exige {anios}. "
                f"Nació el {nacimiento.isoformat()}."
            )
        if cumpleanos and (nacimiento.month, nacimiento.day) != (hoy.month, hoy.day):
            _rechazar(
                f"El caso exige que hoy sea el cumpleaños. Nació el {nacimiento.isoformat()} "
                f"y hoy es {hoy.isoformat()}."
            )
    if dias is not None and (hoy - nacimiento).days != dias:
        _rechazar(
            f"Hoy ({hoy.isoformat()}) han pasado {(hoy - nacimiento).days} días desde el "
            f"{nacimiento.isoformat()} y el caso exige {dias}."
        )
    if sexo is not None:
        actual = pagina.sexo().casefold()
        if not actual.startswith(sexo.casefold()):
            _rechazar(f"El caso exige sexo {sexo} y la ficha dice {pagina.sexo()}.")


def exigir_exito(texto):
    bajo = texto.casefold()
    if "error" in bajo or "incompleto" in bajo or "falta" in bajo or "atención" in bajo:
        pytest.fail(texto)
    return texto
