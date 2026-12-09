"""Validación mínima del Markdown del algoritmo A y su calidad.

Métricas, cada una entre 0 y 1:
- legibilidad: el texto se leyó bien. Detecta fuentes sin mapeo Unicode, que dejan "(cid:N)",
  y mapeos erróneos, que dejan símbolos raros o palabras sin vocales.
- cobertura: los caracteres visibles de las páginas que llegaron al Markdown.
- consistencia: las filas de tabla cuyo texto calza con las columnas.
Además exige al menos una tabla (estructura) y revisa si el texto parece un examen de laboratorio.

calidad = min(legibilidad, cobertura, consistencia), con 4 decimales para numeric(5,4).
"""

import re
import unicodedata
from dataclasses import dataclass

from procesador.algoritmo_a import ResultadoA
from procesador.config import Config

_CID = re.compile(r"\(cid:\d+\)")
_ILEGIBLE = "�"
# Símbolos de "otros" (So) que aparecen en exámenes; el resto de esa categoría se considera raro.
_SIMBOLOS_ESPERADOS = set("°©®™•◦▪■□●○✓✔") | {chr(c) for c in range(0x2190, 0x2200)}  # flechas
_VOCALES = set("aeiouyáéíóúüàèìòùâêîôûäëïö")
# Palabras de 5 letras o más, para revisar que tengan vocales.
_PALABRA_LARGA = re.compile(r"[^\W\d_]{5,}")

# Señales de que el documento es un examen de laboratorio. Se buscan sin tildes ni mayúsculas.
_PALABRAS_EXAMEN = (
    "resultado",
    "referencia",
    "examen",
    "laboratorio",
    "muestra",
    "unidad",
    "paciente",
    "rango",
    "valor",
    "hemograma",
    "glucosa",
    "colesterol",
    "orina",
    "perfil",
    "bioquimic",
    "hematolog",
    "analisis",
)
_UNIDADES = re.compile(
    r"\b(?:mg|g|ng|pg|μg|ug|mmol|μmol|umol|meq|mui|μui|ui|u|ml)\s*/\s*(?:dl|l|ml|μl|ul|mm3|min|h)\b"
    # Sin tildes, "x10³" queda "x103" (NFKD baja los superíndices).
    r"|\b(?:fl|mm/h)\b|x\s?10\s*\^?\d|10\^\d"
)


@dataclass(frozen=True)
class Validacion:
    legibilidad: float
    cobertura: float
    consistencia: float
    tablas: int
    parece_examen: bool

    @property
    def calidad(self) -> float:
        return round(min(self.legibilidad, self.cobertura, self.consistencia), 4)

    def como_detalle(self) -> dict[str, float | int | bool]:
        return {
            "legibilidad": round(self.legibilidad, 4),
            "cobertura": round(self.cobertura, 4),
            "consistencia": round(self.consistencia, 4),
            "tablas": self.tablas,
            "parece_examen": self.parece_examen,
        }


def _caracter_esperado(caracter: str) -> bool:
    categoria = unicodedata.category(caracter)
    if categoria.startswith("L"):
        nombre = unicodedata.name(caracter, "")
        return nombre.startswith(("LATIN", "GREEK")) or caracter == "µ"
    if categoria in ("Nd", "No", "Sm", "Sc", "Sk") or categoria.startswith("P"):
        return True
    return caracter in _SIMBOLOS_ESPERADOS


def legibilidad(texto: str) -> float:
    """El mínimo entre la proporción de caracteres esperados y la de palabras largas con vocales."""
    # Cada "(cid:N)" es un solo glifo que no se pudo leer.
    caracteres = [c for c in _CID.sub(_ILEGIBLE, texto) if not c.isspace()]
    if not caracteres:
        return 0.0
    esperados = sum(1 for c in caracteres if c != _ILEGIBLE and _caracter_esperado(c))
    por_caracter = esperados / len(caracteres)

    palabras = _PALABRA_LARGA.findall(texto)
    con_vocal = sum(1 for p in palabras if _VOCALES & set(p.lower()))
    por_palabra = con_vocal / len(palabras) if palabras else 1.0
    return min(por_caracter, por_palabra)


def _sin_tildes(texto: str) -> str:
    descompuesto = unicodedata.normalize("NFKD", texto.lower())
    return "".join(c for c in descompuesto if not unicodedata.combining(c))


def parece_examen(texto: str, minimo_palabras: int = 2) -> bool:
    """Una unidad de laboratorio, o `minimo_palabras` palabras típicas de un examen.

    Con 2 es un criterio conservador (un falso negativo deja el examen como no procesable), el del
    algoritmo A. La ruta Docling pide más (ver calidad_docling): ahí llegan fotos e imágenes de
    cualquier cosa, y un diagrama de la base de datos de NutriLink pasó con "paciente" y "valor"."""
    normal = _sin_tildes(texto)
    palabras = sum(1 for p in _PALABRAS_EXAMEN if re.search(rf"\b{p}", normal))
    return palabras >= minimo_palabras or _UNIDADES.search(normal) is not None


def validar(resultado: ResultadoA) -> Validacion:
    cobertura = resultado.caracteres_markdown / resultado.caracteres_pagina if resultado.caracteres_pagina else 0.0
    consistencia = 1 - resultado.filas_sucias / resultado.filas if resultado.filas else 1.0
    return Validacion(
        legibilidad=legibilidad(resultado.texto),
        cobertura=min(cobertura, 1.0),
        consistencia=consistencia,
        tablas=resultado.tablas,
        parece_examen=parece_examen(resultado.texto),
    )


def fallas(validacion: Validacion, config: Config) -> list[str]:
    """Las métricas que no alcanzan su mínimo, sin contar la legibilidad (se revisa aparte)."""
    lista = []
    if validacion.cobertura < config.a_min_cobertura:
        lista.append(f"cobertura {validacion.cobertura:.4f} < {config.a_min_cobertura}")
    if validacion.consistencia < config.a_min_consistencia:
        lista.append(f"consistencia {validacion.consistencia:.4f} < {config.a_min_consistencia}")
    if validacion.tablas == 0:
        lista.append("sin tablas")
    return lista
