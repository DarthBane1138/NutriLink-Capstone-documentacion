"""Control de calidad de la ruta Docling (paso 5 del esquema detallado de ../propuesta-lectura-examenes.md).

Decide si el Markdown queda listo (aviso «ocr») o provisorio (aviso «calidad_baja_pendiente», y la
API marca el examen «requiere GPU»). Señales, cada una entre 0 y 1 salvo los conteos:
- confianza: la del OCR, ponderada por caracteres (1 si solo se usó la capa de texto del PDF);
- cobertura: la parte del texto leído en las páginas que llegó al Markdown. Baja cuando Docling
  descarta texto, por ejemplo las celdas que no calzan con la grilla de una tabla;
- legibilidad: la misma del algoritmo A (procesador/validacion.py);
- páginas: las leídas sobre el total (baja si se alcanzó DOCLING_TIEMPO_MAXIMO_S);
- texto útil (letras y dígitos) y tablas detectadas.

calidad = min(confianza, cobertura, legibilidad, páginas), con 4 decimales. Es listo si la calidad
llega a DOCLING_MIN_CALIDAD, hay al menos DOCLING_MIN_CARACTERES de texto útil, se detectó una tabla
(si DOCLING_EXIGIR_TABLA) y no se cortó por el tope de tiempo. La confianza del OCR sola no basta:
una foto tomada de lejos puede leer mal los números con confianza alta, pero pierde las tablas.
"""

from dataclasses import dataclass, field

from procesador import validacion
from procesador.config import Config

# Palabras típicas de un examen que se exigen, si no hay una unidad de laboratorio, para decir que un
# documento bien leído parece un examen. Los 12 exámenes aprobados tienen entre 10 y 14 y todos traen
# unidades; el diagrama de la base de datos que se subió como prueba tenía 2 (Paso 6).
PALABRAS_EXAMEN_DOCLING = 4


def _sin_espacios(texto: str) -> int:
    return len("".join(texto.split()))


@dataclass(frozen=True)
class Senales:
    confianza: float | None  # None si no se aplicó OCR
    cobertura: float
    legibilidad: float
    paginas_leidas: int
    paginas_total: int
    parcial: bool
    caracteres_utiles: int
    tablas: int
    parece_examen: bool

    @property
    def calidad(self) -> float:
        paginas = self.paginas_leidas / self.paginas_total if self.paginas_total else 0.0
        confianza = 1.0 if self.confianza is None else self.confianza
        return round(min(confianza, self.cobertura, self.legibilidad, paginas), 4)

    def como_detalle(self) -> dict:
        return {
            "calidad": self.calidad,
            "confianza": None if self.confianza is None else round(self.confianza, 4),
            "cobertura": round(self.cobertura, 4),
            "legibilidad": round(self.legibilidad, 4),
            "paginas": f"{self.paginas_leidas}/{self.paginas_total}",
            "caracteres_utiles": self.caracteres_utiles,
            "tablas": self.tablas,
            "parece_examen": self.parece_examen,
        }


@dataclass(frozen=True)
class Evaluacion:
    senales: Senales
    listo: bool
    fallas: list[str] = field(default_factory=list)  # los umbrales que no se alcanzaron


def senales(
    texto_markdown: str,
    texto_paginas: list[str],
    tablas: int,
    confianza: float | None,
    paginas_leidas: int,
    paginas_total: int,
    parcial: bool,
) -> Senales:
    """`texto_markdown`: el texto que quedó en el Markdown, sin marcas. `texto_paginas`: el texto de
    cada línea leída en las páginas (capa de texto u OCR)."""
    leido = sum(_sin_espacios(t) for t in texto_paginas)
    en_markdown = _sin_espacios(texto_markdown)
    return Senales(
        confianza=confianza,
        cobertura=min(en_markdown / leido, 1.0) if leido else 0.0,
        legibilidad=validacion.legibilidad(texto_markdown),
        paginas_leidas=paginas_leidas,
        paginas_total=paginas_total,
        parcial=parcial,
        caracteres_utiles=sum(1 for c in texto_markdown if c.isalnum()),
        tablas=tablas,
        parece_examen=validacion.parece_examen(texto_markdown, minimo_palabras=PALABRAS_EXAMEN_DOCLING),
    )


def evaluar(s: Senales, config: Config) -> Evaluacion:
    fallas = []
    if s.calidad < config.docling_min_calidad:
        fallas.append(f"calidad {s.calidad:.4f} < {config.docling_min_calidad}")
    if s.caracteres_utiles < config.docling_min_caracteres:
        fallas.append(f"texto útil {s.caracteres_utiles} < {config.docling_min_caracteres}")
    if config.docling_exigir_tabla and s.tablas == 0:
        fallas.append("sin tablas")
    if s.parcial:
        fallas.append(f"tope de tiempo: {s.paginas_leidas} de {s.paginas_total} páginas")
    return Evaluacion(s, listo=not fallas, fallas=fallas)
