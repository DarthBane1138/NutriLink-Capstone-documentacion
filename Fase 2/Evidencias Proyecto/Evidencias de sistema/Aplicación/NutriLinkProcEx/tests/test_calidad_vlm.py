"""Control de calidad de la relectura con el VLM (worker_gpu/calidad_vlm.py). No necesita GPU."""

import pytest

from worker_gpu import calidad_vlm
from worker_gpu.config import ConfigWorker

EXAMEN = "Hemograma Resultado Unidad Valor de referencia Hemoglobina 11,4 g/dL Hematocrito 34,8 % " * 3


@pytest.fixture
def config() -> ConfigWorker:
    return ConfigWorker(_env_file=None)


def senales(config: ConfigWorker, **cambios) -> calidad_vlm.SenalesVlm:
    base = dict(
        texto=EXAMEN,
        tablas=1,
        confianza=0.999,
        pares=[(0.999, 3)] * 40,
        paginas_completas=1,
        paginas_total=1,
        parcial=False,
        config=config,
    )
    return calidad_vlm.senales(**{**base, **cambios})


def test_la_proporcion_dudosa_cuenta_digitos_no_tokens():
    pares = [(0.99, 4), (0.5, 1), (0.85, 3), (1.0, 2)]
    assert calidad_vlm.proporcion_dudosa(pares, 0.9) == pytest.approx(4 / 10)
    assert calidad_vlm.proporcion_dudosa([], 0.9) == 0.0


def test_una_lectura_confiable_sale_lista(config):
    e = calidad_vlm.evaluar(senales(config), config)
    assert e.listo and e.fallas == []
    assert e.senales.calidad == 0.999 and e.senales.parece_examen


@pytest.mark.parametrize(
    ("cambios", "falla"),
    [
        ({"confianza": 0.9}, "calidad 0.9000 < "),
        ({"tablas": 0}, "sin tablas"),
        ({"texto": "Hemograma 11,4 g/dL"}, "texto útil 15 < 100"),
        ({"paginas_completas": 1, "paginas_total": 2, "parcial": True}, "límite de tiempo: 1 de 2 páginas"),
        ({"paginas_completas": 0}, "calidad 0.0000"),  # la única página se cortó por un bucle
    ],
)
def test_cada_umbral_deja_la_relectura_en_calidad_baja(config, cambios, falla):
    e = calidad_vlm.evaluar(senales(config, **cambios), config)
    assert not e.listo and any(f.startswith(falla) for f in e.fallas), e.fallas


def test_demasiados_digitos_dudosos_dejan_calidad_baja(config):
    estricta = config.model_copy(update={"vlm_max_dudosos": 0.05})
    pares = [(0.999, 3)] * 18 + [(0.5, 3)] * 2  # 10 % de los dígitos
    e = calidad_vlm.evaluar(senales(estricta, pares=pares), estricta)
    assert e.senales.dudosos == pytest.approx(0.1)
    assert not e.listo and e.fallas == ["dígitos dudosos 0.1000 > 0.05"]


def test_sin_numeros_la_confianza_no_cuenta(config):
    s = senales(config, confianza=None, pares=[])
    assert (s.calidad, s.dudosos) == (1.0, 0.0)


def test_el_detalle_no_lleva_texto(config):
    detalle = senales(config).como_detalle()
    assert set(detalle) == {"calidad", "confianza", "dudosos", "legibilidad", "paginas", "caracteres_utiles", "tablas", "parece_examen"}
    assert "Hemoglobina" not in repr(detalle)


def test_umbrales_desde_el_entorno(monkeypatch):
    monkeypatch.setenv("VLM_PROBABILIDAD_DUDOSA", "0.95")
    monkeypatch.setenv("VLM_MAX_DUDOSOS", "0.03")
    config = ConfigWorker(_env_file=None)
    assert (config.vlm_probabilidad_dudosa, config.vlm_max_dudosos) == (0.95, 0.03)
