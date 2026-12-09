"""Control de calidad de la relectura con el VLM (decisión 1 del Paso 10: la confianza de los tokens).

Decide si la relectura queda listo (aviso «gpu») o calidad_baja (aviso «gpu_calidad_baja»). El VLM no
da la confianza del OCR: el worker registra la probabilidad de cada token que el modelo elige
(worker_gpu/vlm.py) y mira la de los tokens con dígitos, porque un número mal leído es el error que
más importa en un examen.

Señales:
- confianza: la probabilidad media de los tokens con dígitos, ponderada por dígitos;
- dudosos: la parte de los dígitos que el modelo eligió con probabilidad bajo VLM_PROBABILIDAD_DUDOSA;
- legibilidad: la misma del algoritmo A (procesador/validacion.py);
- páginas: las completas sobre el total (una página cortada por un bucle no cuenta);
- texto útil (letras y dígitos), tablas y si parece un examen.

calidad = min(confianza, legibilidad, páginas), con 4 decimales. Es listo si la calidad llega a
VLM_MIN_CALIDAD, los dudosos no pasan de VLM_MAX_DUDOSOS, hay texto útil y una tabla, y no se cortó
por el límite de la toma. Los umbrales se calibraron con la exactitud medida en los exámenes de prueba
(subpaso 3 del Paso 10).
"""

from dataclasses import dataclass, field

from procesador import calidad_docling, validacion
from worker_gpu.config import ConfigWorker


@dataclass(frozen=True)
class SenalesVlm:
    confianza: float | None  # la del VLM en los números; None si no leyó ninguno
    dudosos: float  # parte de los dígitos leídos con probabilidad bajo VLM_PROBABILIDAD_DUDOSA
    legibilidad: float
    paginas_completas: int  # leídas y cerradas por el modelo, sin llegar al tope de tokens
    paginas_total: int
    parcial: bool
    caracteres_utiles: int
    tablas: int
    parece_examen: bool

    @property
    def calidad(self) -> float:
        paginas = self.paginas_completas / self.paginas_total if self.paginas_total else 0.0
        confianza = 1.0 if self.confianza is None else self.confianza
        return round(min(confianza, self.legibilidad, paginas), 4)

    def como_detalle(self) -> dict:
        return {
            "calidad": self.calidad,
            "confianza": None if self.confianza is None else round(self.confianza, 4),
            "dudosos": round(self.dudosos, 4),
            "legibilidad": round(self.legibilidad, 4),
            "paginas": f"{self.paginas_completas}/{self.paginas_total}",
            "caracteres_utiles": self.caracteres_utiles,
            "tablas": self.tablas,
            "parece_examen": self.parece_examen,
        }


@dataclass(frozen=True)
class EvaluacionVlm:
    senales: SenalesVlm
    listo: bool
    fallas: list[str] = field(default_factory=list)


def proporcion_dudosa(pares: list[tuple[float, int]], umbral: float) -> float:
    """La parte de los dígitos en tokens con probabilidad bajo `umbral`. `pares`: (probabilidad,
    dígitos) de cada token con dígitos."""
    digitos = sum(n for _, n in pares)
    return sum(n for p, n in pares if p < umbral) / digitos if digitos else 0.0


def senales(
    texto: str,
    tablas: int,
    confianza: float | None,
    pares: list[tuple[float, int]],
    paginas_completas: int,
    paginas_total: int,
    parcial: bool,
    config: ConfigWorker,
) -> SenalesVlm:
    """`texto`: el texto del Markdown, sin marcas. `pares`: (probabilidad, dígitos) de cada token con
    dígitos de todas las páginas."""
    return SenalesVlm(
        confianza=confianza,
        dudosos=proporcion_dudosa(pares, config.vlm_probabilidad_dudosa),
        legibilidad=validacion.legibilidad(texto),
        paginas_completas=paginas_completas,
        paginas_total=paginas_total,
        parcial=parcial,
        caracteres_utiles=sum(1 for c in texto if c.isalnum()),
        tablas=tablas,
        parece_examen=validacion.parece_examen(texto, minimo_palabras=calidad_docling.PALABRAS_EXAMEN_DOCLING),
    )


def evaluar(s: SenalesVlm, config: ConfigWorker) -> EvaluacionVlm:
    fallas = []
    if s.calidad < config.vlm_min_calidad:
        fallas.append(f"calidad {s.calidad:.4f} < {config.vlm_min_calidad}")
    if s.dudosos > config.vlm_max_dudosos:
        fallas.append(f"dígitos dudosos {s.dudosos:.4f} > {config.vlm_max_dudosos}")
    if s.caracteres_utiles < config.vlm_min_caracteres:
        fallas.append(f"texto útil {s.caracteres_utiles} < {config.vlm_min_caracteres}")
    if config.vlm_exigir_tabla and s.tablas == 0:
        fallas.append("sin tablas")
    if s.parcial:
        fallas.append(f"límite de tiempo: {s.paginas_completas} de {s.paginas_total} páginas")
    return EvaluacionVlm(s, listo=not fallas, fallas=fallas)
