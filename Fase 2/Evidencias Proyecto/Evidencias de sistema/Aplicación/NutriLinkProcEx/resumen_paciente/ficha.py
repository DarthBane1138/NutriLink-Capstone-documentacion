"""La ficha del paciente como texto para el modelo (Paso 3 de ../propuesta-resumen-paciente.md; la ficha está
descrita en su sección 5).

La API entrega la ficha tal como la arma fn_ficha_paciente (migración 08 de Nutrilink_BD): un JSON con una
clave por sección, solo las secciones con datos y sin campos vacíos. Aquí toma forma de documento:

- una sección por clave, en un orden fijo (el jsonb no conserva el orden de las claves), con su nombre entre
  corchetes para que el modelo no lo copie como un título del resumen. Una clave desconocida (una sección de
  las iteraciones 3 y 4, o un campo nuevo) entra igual, con un nombre sacado de la clave: nada se pierde;
- las fechas en dd-mm-aaaa; los números sin ceros de sobra, con coma decimal y sin separador de miles (la
  validación leería «1.500» como 1,5); los textos completos, con los saltos de línea pasados a espacios;
- lo calculado, que el modelo no calcula: los días desde la última cita, la variación de peso entre las dos
  últimas mediciones y el aviso de una última cita Reservada, que ya pasó y no figura como completada.

Cada número del resumen tiene que estar en este texto (la validación): por eso lo calculado va escrito aquí.
"""

import re
from datetime import date, datetime
from decimal import Decimal, InvalidOperation
from zoneinfo import ZoneInfo

# Las fechas de la ficha son hora civil de Chile (como cita.fecha_hora), y «hoy» también.
ZONA_CHILE = ZoneInfo("America/Santiago")

# Las secciones de la iteración 1, en el orden en que van. Las demás van después, en orden alfabético.
SECCIONES = {
    "paciente": "Paciente",
    "cita_actual": "Cita actual",
    "ultima_cita": "Última cita",
    "antropometria": "Mediciones",
    "rechazos": "Alimentos que rechaza",
}
# Los campos de la sección paciente, en orden. La edad, el sexo y el embarazo tienen su propia forma (_paciente).
CAMPOS_PACIENTE = {
    "ocupacion": "Ocupación",
    "horario_laboral": "Horario laboral",
    "conviviente": "Conviviente",
    "etapa_cambio": "Etapa de cambio",
    "actividad_fisica": "Actividad física",
    "factor_patologico": "Factor patológico",
    "antecedentes_morbidos": "Antecedentes mórbidos",
    "antecedentes_familiares": "Antecedentes familiares",
    "medicamentos": "Medicamentos",
    "cirugias": "Cirugías",
    "digestion": "Digestión",
    "diuresis": "Diuresis",
    "apetito": "Apetito",
    "sintomas": "Síntomas activos",
    "preferencias": "Preferencias",
    "notas": "Notas varias",
}
# Los campos de una medición, en orden: etiqueta y unidad.
CAMPOS_MEDICION = {
    "peso_kg": ("peso", "kg"),
    "talla_cm": ("talla", "cm"),
    "cintura_cm": ("cintura", "cm"),
    "imc": ("IMC", ""),
    "cintura_talla": ("cintura/talla", ""),
    "porc_grasa": ("grasa", "%"),
    "diagnostico": ("diagnóstico", ""),
}
SEXOS = {"F": "femenino", "M": "masculino"}


class FichaInvalida(Exception):
    """La ficha no es un objeto con la sección paciente."""


# --- Valores -------------------------------------------------------------------------------------------

_FECHA_ISO = re.compile(r"\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?")


def _momento(texto: object) -> tuple[datetime, bool] | None:
    """La fecha de un texto ISO que es solo una fecha («2026-09-25» o «2026-09-25T10:00»), en hora de Chile si
    trae zona horaria, y si trae hora. None si el texto no es solo una fecha: una fecha dentro de una nota
    no se toca."""
    if not isinstance(texto, str) or not _FECHA_ISO.fullmatch(texto.strip()):
        return None
    try:
        momento = datetime.fromisoformat(texto.strip())
    except ValueError:
        return None
    if momento.tzinfo is not None:
        momento = momento.astimezone(ZONA_CHILE)
    return momento, len(texto.strip()) > 10


def _dia(texto: object) -> date | None:
    m = _momento(texto)
    return m[0].date() if m else None


def _numero(valor: int | float | Decimal) -> str:
    """Sin ceros de sobra, con coma decimal y sin separador de miles: 65.00 → «65», 82.40 → «82,4»,
    1800 → «1800»."""
    d = valor if isinstance(valor, Decimal) else Decimal(str(valor))
    if not d.is_finite():
        return str(valor)
    if d == d.to_integral_value():
        return str(int(d))
    return format(d.normalize(), "f").replace(".", ",")


def _decimal(valor: object) -> Decimal | None:
    """El valor como número exacto, para calcular (82.4 − 84.0 da 1,6 y no 1,5999…). None si no es un número."""
    if isinstance(valor, bool) or not isinstance(valor, (int, float, Decimal, str)):
        return None
    try:
        d = valor if isinstance(valor, Decimal) else Decimal(str(valor).strip())
    except InvalidOperation:
        return None
    return d if d.is_finite() else None


def _es_numero(valor: object) -> bool:
    return isinstance(valor, (int, float, Decimal)) and not isinstance(valor, bool)


def _cantidad(n: int | Decimal, singular: str, plural: str) -> str:
    return f"{_numero(n)} {singular if n == 1 else plural}"


def _nombre(clave: object) -> str:
    """El nombre de una clave desconocida: «requerimiento_kcal» → «requerimiento kcal»."""
    return " ".join(str(clave).replace("_", " ").split())


def _etiqueta(clave: object) -> str:
    nombre = _nombre(clave)
    return nombre[:1].upper() + nombre[1:]


def _valor(valor: object) -> str:
    """Un valor de la ficha como texto; vacío si no hay dato."""
    if valor is None:
        return ""
    if isinstance(valor, bool):
        return "sí" if valor else "no"
    if _es_numero(valor):
        return _numero(valor)
    if isinstance(valor, str):
        m = _momento(valor)
        if m:
            momento, con_hora = m
            return f"{momento:%d-%m-%Y %H:%M}" if con_hora else f"{momento:%d-%m-%Y}"
        return " ".join(valor.split())
    if isinstance(valor, list):
        textos = [t for v in valor if (t := _valor(v))]
        # Con números se separa con «; »: con «, » no se distinguiría «1,5, 2» de «1, 5, 2».
        compuesta = any(_es_numero(v) or isinstance(v, (dict, list)) for v in valor)
        return ("; " if compuesta else ", ").join(textos)
    if isinstance(valor, dict):
        return "; ".join(f"{_nombre(k)} {t}" for k, v in valor.items() if (t := _valor(v)))
    return " ".join(str(valor).split())


def _campos(datos: dict, conocidos: set) -> list[str]:
    """«Etiqueta: valor» de cada campo con dato que no está en `conocidos`, en el orden de la ficha."""
    return [f"{_etiqueta(k)}: {t}" for k, v in datos.items() if k not in conocidos and (t := _valor(v))]


# --- Secciones -----------------------------------------------------------------------------------------


def _paciente(p: dict) -> list[str]:
    lineas, usados = [], set(CAMPOS_PACIENTE)
    if t := _valor(p.get("edad")):
        lineas.append(f"Edad: {t} años")
        usados.add("edad")
    elif (meses := _decimal(p.get("edad_meses"))) is not None:  # bajo los 2 años, la ficha trae los meses
        lineas.append(f"Edad: {_cantidad(meses, 'mes', 'meses')}")
        usados.add("edad_meses")
    if t := _valor(p.get("sexo")):
        lineas.append(f"Sexo: {SEXOS.get(t.upper(), t)}")
        usados.add("sexo")
    if t := _valor(p.get("embarazo")):
        semana = _valor(p.get("semana_gestacion"))
        lineas.append(f"Embarazo: {t}" + (f", semana {semana} de gestación" if semana else ""))
        usados |= {"embarazo", "semana_gestacion"}
    lineas += [f"{etiqueta}: {t}" for clave, etiqueta in CAMPOS_PACIENTE.items() if (t := _valor(p.get(clave)))]
    return lineas + _campos(p, usados)


def _cita_actual(c: dict) -> list[str]:
    lineas = []
    if t := _valor(c.get("fecha_hora")):
        lineas.append(f"Fecha y hora: {t}")
    if t := _valor(c.get("motivo")):
        lineas.append(f"Motivo, escrito por el paciente: {t}")
    return lineas + _campos(c, {"fecha_hora", "motivo"})


def _dias_desde(inicio: date | None, cita_actual: date | None, hoy: date) -> str:
    """Los días desde la última cita: hasta la cita actual si hay; si no, hasta hoy."""
    if inicio is None:
        return ""
    if cita_actual is not None:
        n = (cita_actual - inicio).days
        if n == 0:
            return "el mismo día de la cita actual"
        return f"{_cantidad(n, 'día', 'días')} antes de la cita actual" if n > 0 else ""
    n = (hoy - inicio).days
    if n == 0:
        return "hoy"
    return f"hace {_cantidad(n, 'día', 'días')}" if n > 0 else ""


def _ultima_cita(c: dict, actual: object, hoy: date) -> list[str]:
    lineas = []
    if t := _valor(c.get("fecha_hora")):
        dias = _dias_desde(_dia(c.get("fecha_hora")), _dia(actual.get("fecha_hora")) if isinstance(actual, dict) else None, hoy)
        lineas.append(f"Fecha y hora: {t}" + (f", {dias}" if dias else ""))
    if t := _valor(c.get("estado")):
        # La última cita es anterior a la actual: si sigue Reservada, ya pasó y nadie la marcó como completada
        # (nota del Paso 1).
        lineas.append(f"Estado: {t}" + (" (ya pasó y no figura como completada)" if t.casefold() == "reservada" else ""))
    if t := _valor(c.get("motivo")):
        lineas.append(f"Motivo, escrito por el paciente: {t}")
    if t := _valor(c.get("notas")):
        lineas.append(f"Notas del nutricionista: {t}")
    return lineas + _campos(c, {"fecha_hora", "estado", "motivo", "notas"})


def _variacion_peso(mediciones: list[dict]) -> str:
    """Entre las dos mediciones más recientes con fecha y peso (`mediciones` va de la más reciente a la más
    antigua). Vacío si no hay dos."""
    con_peso = [(d, p) for m in mediciones if (d := _dia(m.get("fecha"))) and (p := _decimal(m.get("peso_kg"))) is not None]
    if len(con_peso) < 2:
        return ""
    (fin, peso_fin), (inicio, peso_inicio) = con_peso[0], con_peso[1]
    cambio = peso_fin - peso_inicio
    if cambio > 0:
        texto = f"subió {_numero(cambio)} kg"
    elif cambio < 0:
        texto = f"bajó {_numero(-cambio)} kg"
    else:
        texto = "sin cambio"
    return f"Variación de peso: {texto} en {_cantidad((fin - inicio).days, 'día', 'días')}, del {inicio:%d-%m-%Y} al {fin:%d-%m-%Y}"


def _mediciones(lista: list) -> list[str]:
    """Una línea por medición, de la más reciente a la más antigua, y la variación de peso."""
    mediciones = sorted((m for m in lista if isinstance(m, dict)), key=lambda m: _dia(m.get("fecha")) or date.min, reverse=True)
    lineas = []
    for m in mediciones:
        campos = [f"{etiqueta} {t}" + (f" {unidad}" if unidad else "") for clave, (etiqueta, unidad) in CAMPOS_MEDICION.items() if (t := _valor(m.get(clave)))]
        campos += [f"{_nombre(k)} {t}" for k, v in m.items() if k != "fecha" and k not in CAMPOS_MEDICION and (t := _valor(v))]
        fecha = _valor(m.get("fecha")) or "Sin fecha"
        lineas.append(f"{fecha}: {'; '.join(campos)}" if campos else fecha)
    lineas += [t for v in lista if not isinstance(v, dict) and (t := _valor(v))]
    if variacion := _variacion_peso(mediciones):
        lineas.append(variacion)
    return lineas


def _rechazos(lista: list) -> list[str]:
    """Un alimento por línea, con su motivo, en el orden de la ficha (los más recientes primero)."""
    lineas = []
    for r in lista:
        if not isinstance(r, dict):
            if t := _valor(r):
                lineas.append(t)
            continue
        alimento = _valor(r.get("alimento")) or "Alimento sin nombre"
        motivo = _valor(r.get("motivo"))
        otros = "".join(f"; {_nombre(k)} {t}" for k, v in r.items() if k not in ("alimento", "motivo") and (t := _valor(v)))
        lineas.append(alimento + (f": {motivo}" if motivo else "") + otros)
    return lineas


def _generica(valor: object) -> list[str]:
    """Las líneas de una sección desconocida: un campo por línea o, en una lista, un elemento por línea."""
    if isinstance(valor, dict):
        return _campos(valor, set())
    if isinstance(valor, list):
        return [t for v in valor if (t := _valor(v))]
    return [t] if (t := _valor(valor)) else []


def _seccion(clave: str, valor: object, ficha: dict, hoy: date) -> list[str]:
    if clave == "paciente" and isinstance(valor, dict):
        return _paciente(valor)
    if clave == "cita_actual" and isinstance(valor, dict):
        return _cita_actual(valor)
    if clave == "ultima_cita" and isinstance(valor, dict):
        return _ultima_cita(valor, ficha.get("cita_actual"), hoy)
    if clave == "antropometria" and isinstance(valor, list):
        return _mediciones(valor)
    if clave == "rechazos" and isinstance(valor, list):
        return _rechazos(valor)
    return _generica(valor)


def ficha_a_texto(ficha: object, hoy: date | None = None) -> str:
    """La ficha como texto para el modelo. `hoy`: la fecha de Chile (por defecto, la de ahora); va en el
    encabezado y, sin cita actual, cuenta los días desde la última. Lanza FichaInvalida si la ficha no es un
    objeto con la sección paciente (fn_ficha_paciente devuelve NULL si el paciente no existe)."""
    if not isinstance(ficha, dict) or not isinstance(ficha.get("paciente"), dict):
        raise FichaInvalida("La ficha llegó sin el formato esperado.")
    hoy = hoy or datetime.now(ZONA_CHILE).date()
    bloques = [f"Ficha del paciente al {hoy:%d-%m-%Y}"]
    claves = [k for k in SECCIONES if k in ficha] + sorted(k for k in ficha if k not in SECCIONES)
    for clave in claves:
        if lineas := _seccion(clave, ficha[clave], ficha, hoy):
            bloques.append("\n".join([f"[{SECCIONES.get(clave) or _etiqueta(clave)}]", *lineas]))
    return "\n\n".join(bloques)
