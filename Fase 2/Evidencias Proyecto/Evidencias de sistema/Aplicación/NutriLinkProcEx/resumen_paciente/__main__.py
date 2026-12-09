"""Comandos del resumen del paciente.

Uso:  .venv\\Scripts\\python -m resumen_paciente <subcomando>

- correr [--una-vez] [--guardar-ficha]: el proceso. Toma los pedidos de la API, los resume con Ollama y los
  devuelve, hasta un Ctrl+C. Registra en logs\\resumen_paciente.log. --una-vez: atiende un pedido (o ninguno)
  y termina. --guardar-ficha: deja cada ficha en salida\\resumen_paciente\\fichas, para repetirla con `local`;
  solo con pacientes de prueba.
- local <ficha.json> [--ver-ficha]: resume una ficha guardada (como sale de fn_ficha_paciente), sin la API ni
  el registro, y muestra el texto de cada intento, la validación, los tokens y el tiempo. Es el ciclo para
  iterar prompt.toml. --ver-ficha: muestra también el texto que lee el modelo.

`correr` necesita WORKER_GPU_TOKEN en el .env (el mismo del worker de la GPU); `local` no habla con la API.
"""

import argparse
import json
import logging
import sys
from pathlib import Path

from pydantic import ValidationError

from procesador.descarga import host_de
from resumen_paciente import resumen
from resumen_paciente.api import ClienteApiPaciente
from resumen_paciente.ciclo import CARPETA_FICHAS, Ciclo, configurar_registro
from resumen_paciente.ficha import FichaInvalida
from resumen_paciente.prompt import Prompt, PromptInvalido, cargar_prompt
from worker_gpu.api import TokenInvalido
from worker_gpu.config import obtener_config_worker
from worker_gpu.ollama import ErrorOllama
from worker_gpu.resumen import TIEMPO_CONSULTA_S, revisar_ollama

registro = logging.getLogger("resumen_paciente")


def correr(args: argparse.Namespace) -> int:
    config = obtener_config_worker()
    if config.worker_gpu_token is None:
        print("Falta WORKER_GPU_TOKEN en el .env de este repositorio (el mismo del worker de la GPU; ver .env.example).")
        return 1
    configurar_registro(config)
    api = ClienteApiPaciente(config.worker_api_url, config.worker_gpu_token.get_secret_value(), timeout_s=config.worker_timeout_api_s)
    # Las consultas cortas (versión, modelo) esperan TIEMPO_CONSULTA_S; el resumen, su propio tope.
    ollama = resumen.ClienteOllamaSinRecorte(config.ollama_url, timeout_s=TIEMPO_CONSULTA_S)
    ciclo = Ciclo(config, api, ollama, carpeta_fichas=CARPETA_FICHAS if args.guardar_ficha else None)
    try:
        registro.info(
            "Resumen del paciente · API %s · %s%s. Ctrl+C para detener.",
            host_de(config.worker_api_url), config.resumen_modelo, " · un solo pedido" if args.una_vez else "",
        )  # fmt: skip
        if args.guardar_ficha:
            registro.warning("--guardar-ficha: cada ficha queda en %s. Solo con pacientes de prueba.", CARPETA_FICHAS)
        codigo = ciclo.correr(una_vez=args.una_vez)
    except TokenInvalido as exc:
        registro.error(exc.mensaje)
        return 1
    except KeyboardInterrupt:
        registro.warning("Detenido.")
        return 0
    finally:
        api.cerrar()
        ollama.cerrar()
    registro.info("Terminado.")
    return codigo


def _mostrar(r: resumen.Resultado, prompt: Prompt, modelo: str) -> None:
    """Cada intento con sus métricas, su texto y sus fallas, y lo que se devolvería."""
    v = r.preparado.ventana
    for n, intento in enumerate(r.intentos, start=1):
        m = intento.metricas
        estimada = f" (estimada {v.entrada_estimada})" if n == 1 else ""
        print(
            f"\nIntento {n} · {m['total_s']:.1f} s (carga {m['carga_s']:.1f} s) · entrada {m['entrada_tokens']} tokens{estimada} · "
            f"salida {m['salida_tokens']} · {len(intento.texto)} caracteres"
        )
        for linea in intento.texto.splitlines():
            print(f"  {linea}")
        for f in intento.fallas:
            print(f"  Falla {f.regla}: {f.motivo}")
        if not intento.fallas:
            print("  Pasa la validación.")
    if r.problema_contexto:
        print(f"\nContexto medido: {r.problema_contexto[1]}.")
    if r.codigo is None:
        vuelta = "1.er" if len(r.intentos) == 1 else "2.º"
        print(
            f"\nResultado: pasa al {vuelta} intento · {r.segundos:.1f} s. Se devolvería el texto del intento {len(r.intentos)} "
            f"({len(r.cuerpo['texto'])} caracteres), con {modelo} y el prompt {prompt.version}."
        )
    else:
        e = r.cuerpo["error"]
        print(f"\nResultado: {e['codigo']} · {r.segundos:.1f} s. Se devolvería la falla: {e['mensaje']}")


def local(args: argparse.Namespace) -> int:
    """Resume una ficha guardada por el mismo camino de `correr`, sin la API ni el registro."""
    config = obtener_config_worker()
    ruta = Path(args.ficha)
    try:
        crudo = ruta.read_text(encoding="utf-8-sig")
    except OSError as exc:
        print(f"No se pudo leer {ruta} ({type(exc).__name__}).")
        return 1
    try:
        ficha = json.loads(crudo)
    except json.JSONDecodeError as exc:
        print(f"{ruta.name} no es un JSON válido ({exc}).")
        return 1
    try:
        prompt = cargar_prompt()
        preparado = resumen.preparar(ficha, prompt)
    except (PromptInvalido, FichaInvalida) as exc:
        print(exc)
        return 1
    secciones = ", ".join(ficha)
    print(f"Ficha {ruta} · {len(crudo.strip())} caracteres en JSON, {len(preparado.texto_ficha)} en texto · secciones: {secciones}")
    if args.ver_ficha:
        print(f"\n{preparado.texto_ficha}\n")
    v = preparado.ventana
    contexto = f"Contexto: entrada estimada {v.entrada_estimada} tokens; con dos respuestas y el reintento, {v.necesario} (calculado)"
    if not v.cabe:
        print(f"{contexto}: no cabe ni en el máximo de {v.maximo}.")
    elif v.agrandada:
        print(f"{contexto}: no cabe en {v.habitual}; se agranda a {v.num_ctx} ({v.uso:.0%}).")
    else:
        print(f"{contexto} de {v.num_ctx} ({v.uso:.0%}).")

    modelo = config.resumen_modelo
    ollama = resumen.ClienteOllamaSinRecorte(config.ollama_url, timeout_s=TIEMPO_CONSULTA_S)
    try:
        think = None
        if v.cabe:
            try:
                estado = revisar_ollama(ollama, modelo)
            except ErrorOllama as exc:
                print(f"Ollama no está listo para resumir: {exc}")
                return 1
            think = estado.think
            print(f"Ollama {estado.version} con {modelo} · prompt {prompt.version}", flush=True)
            if estado.version != resumen.VERSION_OLLAMA_CONFIRMADA:
                print(f"  Qué hace Ollama con una entrada que no cabe se confirmó con {resumen.VERSION_OLLAMA_CONFIRMADA}: vuelve a correr scripts\\probar_contexto_ollama.py.")
        r = resumen.resumir(ollama, modelo, preparado, prompt, think=think)
        _mostrar(r, prompt, modelo)
        if v.agrandada and r.intentos and (memoria := resumen.vram(ollama, modelo)):
            print(f"VRAM: {memoria}.")
        return 0
    finally:
        ollama.cerrar()


def main(argv: list[str] | None = None) -> int:
    for flujo in (sys.stdout, sys.stderr):
        if hasattr(flujo, "reconfigure"):
            flujo.reconfigure(encoding="utf-8")  # el registro lleva «·», «→» y tildes
    parser = argparse.ArgumentParser(prog="python -m resumen_paciente", description="Resumen del paciente de NutriLink.")
    sub = parser.add_subparsers(dest="subcomando", required=True)
    p_correr = sub.add_parser("correr", help="toma los pedidos de la API, los resume y los devuelve, hasta un Ctrl+C")
    p_correr.add_argument("--una-vez", action="store_true", help="atiende un pedido (o ninguno) y termina")
    p_correr.add_argument(
        "--guardar-ficha", action="store_true", help="guarda cada ficha en salida\\resumen_paciente\\fichas (solo pacientes de prueba)"
    )
    p_local = sub.add_parser("local", help="resume una ficha guardada, sin la API, y muestra el texto")
    p_local.add_argument("ficha", help="la ficha en JSON, como la devuelve fn_ficha_paciente")
    p_local.add_argument("--ver-ficha", action="store_true", help="muestra también el texto que lee el modelo")
    args = parser.parse_args(argv)

    try:
        obtener_config_worker()
    except ValidationError as exc:
        # hide_input_in_errors: el mensaje no trae los valores (podría ser el token).
        print(f"La configuración del .env no es válida:\n{exc}")
        return 1
    return correr(args) if args.subcomando == "correr" else local(args)


if __name__ == "__main__":
    sys.exit(main())
