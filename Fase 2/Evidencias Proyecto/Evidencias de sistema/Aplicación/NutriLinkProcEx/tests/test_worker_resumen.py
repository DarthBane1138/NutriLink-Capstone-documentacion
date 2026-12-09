"""El resumen en el worker (Paso 12.4): el prompt v3, la validación, el ciclo de pedir, validar y
reintentar, y la devolución de un trabajo de la cola, con un Ollama simulado. Sin Ollama ni GPU. Desde el
Paso 12.6 el ciclo usa la v4 (tests/test_resumen_v4.py): aquí la v3 se pide explícitamente.

Las reglas una por una las prueban tests/test_resumen_llm.py (Paso 12.1), a través de scripts/resumen_llm.py.
El ciclo con la API está en tests/test_worker_ciclo.py."""

import sys
from pathlib import Path

import httpx
import pytest

from tests.ollama_simulado import BUENO, EXAMEN, INCOMPLETO, OllamaSimulado
from worker_gpu import resumen, validacion_resumen
from worker_gpu.ollama import OPCIONES, ErrorOllama, TiempoAgotadoOllama
from worker_gpu.validacion_resumen import Falla

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))

import resumen_llm as rl  # noqa: E402


def test_la_v3_del_worker_es_la_de_la_medicion():
    assert rl.PROMPTS["v3"]["sistema"]["texto"] is resumen.SISTEMA
    assert rl.PROMPTS["v3"]["pedido"]["texto"] == resumen.PEDIDO and rl.PROMPTS["v3"]["reintento"]["texto"] == resumen.REINTENTO
    for texto in (BUENO, INCOMPLETO, BUENO + " Paciente Ana Pérez.", "<b>Glucosa 112</b>"):
        assert validacion_resumen.validar(texto, EXAMEN) == rl.validar(texto, EXAMEN, version="v3")
    assert rl.armar_mensajes(EXAMEN, "texto", "v3", sufijo="abc123") == resumen.armar_mensajes(EXAMEN, sufijo="abc123")


def test_el_examen_va_entre_marcas_sin_los_tokens_de_plantilla():
    sistema, usuario = resumen.armar_mensajes(EXAMEN, sufijo="abc123")
    assert "<examen-abc123>" in sistema["content"] and "{marca}" not in sistema["content"]
    assert usuario["content"].startswith("<examen-abc123>\n## LABORATORIO") and "im\\_end" not in usuario["content"]


# --- resumir y conversar --------------------------------------------------------------------------


def test_un_resumen_que_pasa_al_primer_intento():
    ollama = OllamaSimulado(BUENO)
    r = resumen.resumir(ollama.cliente(), "qwen3:8b", EXAMEN, think=False, keep_alive="1m", version="v3")
    assert r.paso and r.texto == BUENO and len(r.intentos) == 1
    cuerpo = ollama.pedidos[0]["cuerpo"]
    assert cuerpo["options"] == OPCIONES and cuerpo["think"] is False and cuerpo["keep_alive"] == "1m" and "format" not in cuerpo


def test_si_no_pasa_se_reintenta_en_la_misma_conversacion_con_los_motivos():
    ollama = OllamaSimulado(INCOMPLETO, BUENO)
    r = resumen.resumir(ollama.cliente(), "qwen3:8b", EXAMEN, version="v3")
    assert r.paso and [f.regla for f in r.intentos[0].fallas] == ["omite"]
    mensajes = ollama.pedidos[1]["cuerpo"]["messages"]
    assert [m["role"] for m in mensajes] == ["system", "user", "assistant", "user"]
    assert "Hemoglobina 11,4" in mensajes[3]["content"]


def _conversar(ollama: OllamaSimulado, tiempo_maximo_s: float, reloj):
    return resumen.conversar(
        ollama.cliente(), "qwen3:8b", resumen.armar_mensajes(EXAMEN),
        lambda x: (x, None, validacion_resumen.validar(x, EXAMEN)), resumen.mensaje_reintento,
        tiempo_maximo_s=tiempo_maximo_s, reloj=reloj,
    )  # fmt: skip


def test_cada_pedido_espera_solo_el_tiempo_que_queda():
    t = [100.0]

    def reloj():
        t[0] += 20  # cada lectura del reloj adelanta 20 s
        return t[0]

    ollama = OllamaSimulado(INCOMPLETO, BUENO)
    assert len(_conversar(ollama, 180, reloj)) == 2
    assert [p["timeout"]["read"] for p in ollama.pedidos] == [160.0, 140.0]


def test_sin_tiempo_para_el_reintento_es_tiempo_agotado():
    t = [0.0]

    def reloj():
        t[0] += 100
        return t[0]

    ollama = OllamaSimulado(INCOMPLETO)
    with pytest.raises(TiempoAgotadoOllama):
        _conversar(ollama, 150, reloj)
    assert len(ollama.pedidos) == 1


def test_ollama_que_no_termina_a_tiempo_es_tiempo_agotado_y_sin_conexion_no():
    with pytest.raises(TiempoAgotadoOllama) as exc:
        resumen.resumir(OllamaSimulado(httpx.ReadTimeout("lento")).cliente(), "qwen3:8b", EXAMEN, tiempo_maximo_s=180)
    assert isinstance(exc.value, ErrorOllama) and "Ana" not in str(exc.value)
    with pytest.raises(ErrorOllama) as exc:
        resumen.resumir(OllamaSimulado(caido=True).cliente(), "qwen3:8b", EXAMEN)
    assert not isinstance(exc.value, TiempoAgotadoOllama) and "no responde" in str(exc.value)


# --- Revisar Ollama ---------------------------------------------------------------------------------


def test_revisar_ollama_dice_la_version_y_si_el_modelo_piensa():
    assert resumen.revisar_ollama(OllamaSimulado().cliente(), "qwen3:8b") == resumen.EstadoOllama("0.40.3", False)
    assert resumen.revisar_ollama(OllamaSimulado(modelos=["gemma3:12b"], capacidades=["completion"]).cliente(), "gemma3:12b").think is None


@pytest.mark.parametrize("ollama", [OllamaSimulado(caido=True), OllamaSimulado(modelos=["gemma3:12b"])])
def test_revisar_ollama_sin_ollama_o_sin_el_modelo_es_error(ollama):
    with pytest.raises(ErrorOllama):
        resumen.revisar_ollama(ollama.cliente(), "qwen3:8b")
    assert "/api/chat" not in ollama.rutas()  # revisar no carga el modelo


def test_otro_programa_en_el_puerto_de_ollama_es_error_ollama():
    from worker_gpu.ollama import ClienteOllama

    otro = ClienteOllama(transport=httpx.MockTransport(lambda p: httpx.Response(200, text="<html>otro programa</html>")))
    with pytest.raises(ErrorOllama, match="no es Ollama"):
        resumen.revisar_ollama(otro, "qwen3:8b")


# --- Un trabajo de la cola: la devolución -----------------------------------------------------------


def test_un_resumen_que_pasa_se_devuelve_con_el_modelo_y_la_version_del_prompt():
    ollama = OllamaSimulado(BUENO)
    cuerpo, r = resumen.resumir_trabajo(ollama.cliente(), "qwen3:8b", EXAMEN, think=False, version="v3")
    assert cuerpo == {"texto": BUENO, "modelo": "qwen3:8b", "version_prompt": "v3"} and r.paso
    chat = ollama.pedidos[0]
    assert chat["cuerpo"]["keep_alive"] == "1m" and chat["cuerpo"]["think"] is False
    assert chat["timeout"]["read"] == pytest.approx(180, abs=1)


def test_uno_que_no_pasa_tras_el_reintento_es_validacion_no_reintentable():
    cuerpo, r = resumen.resumir_trabajo(OllamaSimulado(INCOMPLETO, INCOMPLETO).cliente(), "qwen3:8b", EXAMEN, version="v3")
    assert len(r.intentos) == 2 and not r.paso
    assert (cuerpo["error"]["codigo"], cuerpo["error"]["reintentable"]) == ("validacion", False)
    assert cuerpo["error"]["mensaje"] == (
        "No pasó la validación después del reintento: omite: no destaca estos valores que el examen marca o que "
        "están fuera de su rango: Hemoglobina 11,4 *."
    )
    assert (cuerpo["modelo"], cuerpo["version_prompt"]) == ("qwen3:8b", "v3") and "texto" not in cuerpo


def test_un_markdown_de_mas_de_12000_caracteres_no_llega_al_llm():
    ollama = OllamaSimulado()
    largo = EXAMEN + "x" * (12_001 - len(EXAMEN))
    cuerpo, r = resumen.resumir_trabajo(ollama.cliente(), "qwen3:8b", largo, version="v3")
    assert r is None and ollama.pedidos == []
    assert cuerpo["error"] == {
        "codigo": "demasiado_largo",
        "mensaje": "El examen tiene 12.001 caracteres; se resumen hasta 12.000 (unas 5 páginas).",
        "reintentable": False,
    }
    # Con 12.000 justos sí se resume.
    justo = OllamaSimulado(INCOMPLETO, INCOMPLETO)
    resumen.resumir_trabajo(justo.cliente(), "qwen3:8b", largo[:12_000], version="v3")
    assert justo.rutas() == ["/api/chat", "/api/chat"]


@pytest.mark.parametrize(
    ("ollama", "codigo"),
    [
        (OllamaSimulado(httpx.ReadTimeout("lento")), "tiempo_agotado"),
        (OllamaSimulado(caido=True), "modelo_no_disponible"),
        (OllamaSimulado(modelos=[]), "modelo_no_disponible"),
        (OllamaSimulado(INCOMPLETO, httpx.ConnectError("se cerró")), "modelo_no_disponible"),  # se cae antes del reintento
    ],
)
def test_las_fallas_de_ollama_son_reintentables(ollama, codigo):
    cuerpo, _ = resumen.resumir_trabajo(ollama.cliente(), "qwen3:8b", EXAMEN)
    assert (cuerpo["error"]["codigo"], cuerpo["error"]["reintentable"]) == (codigo, True)
    assert "Ana" not in cuerpo["error"]["mensaje"] and len(cuerpo["error"]["mensaje"]) <= 300


def test_si_el_mensaje_trajera_datos_del_paciente_lleva_solo_las_reglas():
    fallas = [Falla("omite", "no destaca: Pérez 11,4"), Falla("sentido", "presenta como alterados: Soto 0,80")]
    assert resumen.mensaje_validacion(fallas, EXAMEN) == "No pasó la validación después del reintento: omite, sentido."


def test_el_comando_resumir_deja_el_texto_en_el_archivo_y_no_en_la_consola(monkeypatch, tmp_path, capsys):
    from worker_gpu import __main__ as principal
    from worker_gpu.config import ConfigWorker

    (tmp_path / "bueno.md").write_text(EXAMEN, encoding="utf-8")
    (tmp_path / "incompleto.md").write_text(EXAMEN, encoding="utf-8")
    ollama = OllamaSimulado(BUENO, INCOMPLETO, INCOMPLETO)  # el primero pasa; el segundo no pasa tras el reintento
    monkeypatch.setattr(principal, "obtener_config_worker", lambda: ConfigWorker(_env_file=None))
    monkeypatch.setattr(principal, "ClienteOllama", lambda url, timeout_s: ollama.cliente())
    salida = tmp_path / "salida"
    assert principal.main(["resumir", str(tmp_path), "--salida", str(salida), "--prompt", "v3"]) == 0
    consola = capsys.readouterr().out
    assert "bueno.md: pasa al 1.er intento" in consola and "incompleto.md: sin resumen, validacion (omite → omite)" in consola
    assert "Pasan al 1.er intento: 1 · al 2.º: 0 · sin resumen: 1." in consola
    assert "Glucosa" not in consola and "Hemoglobina" not in consola
    assert BUENO in (salida / "bueno.txt").read_text(encoding="utf-8")
    assert "- omite: no destaca estos valores" in (salida / "incompleto.txt").read_text(encoding="utf-8")
    assert ollama.cargados == [] and "/api/generate" in ollama.rutas()  # al terminar, el LLM sale de la GPU


def test_el_comando_resumir_sin_ollama_termina_con_error(monkeypatch, tmp_path, capsys):
    from worker_gpu import __main__ as principal
    from worker_gpu.config import ConfigWorker

    monkeypatch.setattr(principal, "obtener_config_worker", lambda: ConfigWorker(_env_file=None))
    monkeypatch.setattr(principal, "ClienteOllama", lambda url, timeout_s: OllamaSimulado(caido=True).cliente())
    assert principal.main(["resumir", str(tmp_path)]) == 1
    assert "ollama pull qwen3:8b" in capsys.readouterr().out


def test_el_mensaje_se_recorta_a_300_caracteres():
    fallas = [Falla("omite", "no destaca estos valores: " + "; ".join(f"Parámetro {i} 1{i},5" for i in range(40)))]
    mensaje = resumen.mensaje_validacion(fallas, EXAMEN)
    assert len(mensaje) == 300 and mensaje.endswith("…")
    assert resumen.cuerpo_falla("x", "  " + "a" * 400, True, "qwen3:8b")["error"]["mensaje"] == "a" * 299 + "…"
