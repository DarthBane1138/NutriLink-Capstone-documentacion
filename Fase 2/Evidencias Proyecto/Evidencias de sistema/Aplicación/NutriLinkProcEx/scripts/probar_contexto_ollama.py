"""Qué hace la versión instalada de Ollama cuando la entrada no cabe en el contexto (Paso 3 del resumen del
paciente, ../propuesta-resumen-paciente.md). El proceso del resumen nunca debe dejar que Ollama recorte la
entrada sin avisar: se perdería el comienzo, donde van las instrucciones.

Solo texto sintético, contra el Ollama de este PC, con RESUMEN_MODELO (qwen3:8b) y num_ctx 8192, el del
worker: no obliga a recargar el modelo. Cinco pedidos cortos (menos de 1 min); con el worker abierto compite
por la VRAM esos segundos.

1. Cabe: la respuesta trae la clave A, que está en el mensaje de sistema. Da los tokens por registro.
2. No cabe (~14.000 tokens): ¿error o respuesta? ¿prompt_eval_count? ¿se perdió la clave A del comienzo?
3. Lo mismo con "truncate": false: ¿esta versión da error en vez de recortar?
4. Una conversación de reintento que no cabe: ¿descarta el mensaje con la clave B (los datos)?
5. La misma conversación con "truncate": false.
Al final muestra las líneas de recorte del registro de Ollama (%LOCALAPPDATA%\\Ollama\\server.log).

Hay que volver a correrlo si Ollama se actualiza (resumen_paciente/resumen.py, VERSION_OLLAMA_CONFIRMADA).

Uso: .venv\\Scripts\\python scripts\\probar_contexto_ollama.py
"""

import os
import re
import secrets
import sys
import time
from datetime import datetime
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from worker_gpu.config import obtener_config_worker  # noqa: E402
from worker_gpu.ollama import OPCIONES, ClienteOllama, ErrorOllama  # noqa: E402
from worker_gpu.resumen import KEEP_ALIVE, revisar_ollama  # noqa: E402

OPCIONES_PRUEBA = {**OPCIONES, "num_predict": 40}  # el mismo num_ctx del worker; respuestas cortas
REGISTROS_CABE = 100
REGISTROS_NO_CABE = 600


def relleno(n: int, desde: int = 1) -> str:
    """Registros sintéticos, con números, como una ficha larga."""
    return " ".join(
        f"Registro {i:04d}: la persona de prueba anotó {i % 13 + 2} vasos de agua y {i % 5 + 1} frutas."
        for i in range(desde, desde + n)
    )


def pedir(cliente: ClienteOllama, modelo: str, think: bool | None, mensajes: list[dict], truncate: bool | None = None) -> dict:
    """Un pedido a /api/chat. Usa _pedir del cliente del worker porque chat() no deja agregar "truncate"."""
    cuerpo: dict = {"model": modelo, "messages": mensajes, "stream": False, "options": OPCIONES_PRUEBA, "keep_alive": KEEP_ALIVE}
    if think is not None:
        cuerpo["think"] = think
    if truncate is not None:
        cuerpo["truncate"] = truncate
    inicio = time.perf_counter()
    try:
        r = cliente._pedir("POST", "/api/chat", cuerpo, timeout_s=180)
    except ErrorOllama as exc:
        return {"error": str(exc), "s": time.perf_counter() - inicio}
    return {
        "texto": ((r.get("message") or {}).get("content") or "").strip(),
        "entrada": r.get("prompt_eval_count"),
        "salida": r.get("eval_count"),
        "fin": r.get("done_reason"),
        "s": time.perf_counter() - inicio,
    }


def mostrar(nombre: str, r: dict, claves: dict[str, str], calculado: int | None = None) -> None:
    print(f"\n{nombre} ({r['s']:.1f} s)")
    if "error" in r:
        print(f"  ERROR: {r['error']}")
        return
    if calculado is not None:
        print(f"  entrada completa, calculada: ~{calculado} tokens; num_ctx {OPCIONES_PRUEBA['num_ctx']}")
    print(f"  prompt_eval_count {r['entrada']} · eval_count {r['salida']} · done_reason {r['fin']}")
    for nombre_clave, clave in claves.items():
        print(f"  clave {nombre_clave} ({clave}) en la respuesta: {'sí' if clave in r['texto'] else 'NO'}")
    print(f"  respuesta: {r['texto'][:100]!r}")


def lineas_de_recorte(desde: float) -> list[str]:
    """Las líneas del registro de Ollama que hablan de recortar, con fecha desde `desde` (traen solo números)."""
    ruta = Path(os.environ.get("LOCALAPPDATA", "")) / "Ollama" / "server.log"
    if not ruta.is_file() or ruta.stat().st_mtime < desde:
        return [f"(sin cambios en {ruta})"]
    encontradas = []
    for linea in ruta.read_text(encoding="utf-8", errors="replace").splitlines()[-3000:]:
        if not ("truncat" in linea.lower() or "exceed" in linea.lower()):
            continue
        m = re.match(r"time=(\S+)", linea)
        try:
            if m and datetime.fromisoformat(m[1]).timestamp() >= desde:
                encontradas.append(linea[:300])
        except ValueError:
            continue
    return encontradas[-10:] or ["(ninguna)"]


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    config = obtener_config_worker()
    modelo = config.resumen_modelo
    cliente = ClienteOllama(config.ollama_url, timeout_s=10)
    try:
        estado = revisar_ollama(cliente, modelo)
    except ErrorOllama as exc:
        print(f"Ollama no está listo: {exc}")
        return 1
    print(f"Ollama {estado.version} · {modelo} · num_ctx {OPCIONES_PRUEBA['num_ctx']} · num_predict {OPCIONES_PRUEBA['num_predict']}")
    inicio = time.time()
    clave_a, clave_b = f"PERDIZ-{secrets.token_hex(2).upper()}", f"TORDO-{secrets.token_hex(2).upper()}"
    sistema = {
        "role": "system",
        "content": f"Eres un asistente de pruebas. La clave A es {clave_a}. Cuando te pidan una clave, responde solo con ella.",
    }
    pregunta_a = "\n\n¿Cuál es la clave A? Responde solo con la clave A."

    r1 = pedir(cliente, modelo, estado.think, [sistema, {"role": "user", "content": relleno(REGISTROS_CABE) + pregunta_a}])
    mostrar("1. Cabe", r1, {"A": clave_a})
    por_registro = (r1.get("entrada") or 0) / REGISTROS_CABE  # calculado; incluye la parte fija, así que sobra un poco

    largo = [sistema, {"role": "user", "content": relleno(REGISTROS_NO_CABE) + pregunta_a}]
    mostrar("2. No cabe", pedir(cliente, modelo, estado.think, largo), {"A": clave_a}, round(por_registro * REGISTROS_NO_CABE))
    mostrar('3. No cabe, con "truncate": false', pedir(cliente, modelo, estado.think, largo, truncate=False), {"A": clave_a})

    conversacion = [
        sistema,
        {"role": "user", "content": f"Dato para recordar: la clave B es {clave_b}.\n" + relleno(250)},
        {"role": "assistant", "content": "Entendido."},
        {"role": "user", "content": relleno(200, desde=1000) + "\n\n¿Cuál es la clave B? Responde solo con la clave B."},
    ]
    calculado = round(por_registro * 450)
    mostrar("4. Conversación de reintento que no cabe", pedir(cliente, modelo, estado.think, conversacion), {"B": clave_b}, calculado)
    mostrar('5. La misma, con "truncate": false', pedir(cliente, modelo, estado.think, conversacion, truncate=False), {"B": clave_b})

    print("\nRegistro de Ollama (líneas de recorte desde el inicio de la prueba):")
    for linea in lineas_de_recorte(inicio):
        print(f"  {linea}")
    print(f"\nModelos cargados: {[(m.get('name'), m.get('context_length')) for m in cliente.cargados()]}")
    cliente.cerrar()
    return 0


if __name__ == "__main__":
    sys.exit(main())
