"""Comando del worker de la GPU.

Uso:  .venv\\Scripts\\python -m worker_gpu <subcomando>

- cola: muestra la cola de la GPU y la del resumen en la API, sin tomar nada. Sirve para revisar el token.
- correr [--una-vez]: el worker. Revisa el token, carga el VLM y atiende las dos colas hasta un Ctrl+C
  (el primero termina el trabajo en curso; el segundo corta): primero las relecturas y, con la cola de
  la GPU vacía y Ollama listo, los resúmenes. Registra en logs\\worker_gpu.log y, mientras está abierto,
  Windows no se suspende. Lo abre scripts\\worker_gpu.ps1.
- precargar: descarga el modelo de VLM_MODELO la primera vez (LightOnOCR-2, ~1,9 GB, a la caché de
  Hugging Face), lo carga en la GPU y relee una página de prueba. Si algo falla, termina con código 1.
- local <archivo|carpeta|patrón>... [--salida DIR] [--detalle] [--json]: relee archivos locales con
  el VLM, sin la API ni la cola, y deja los .md en --salida (por defecto, salida\\vlm).
- resumir <archivo.md|carpeta|patrón>... [--salida DIR] [--prompt v3|v4]: resume Markdown locales con el
  LLM de Ollama (RESUMEN_MODELO), por el mismo camino del ciclo, sin la API ni la cola. En la consola,
  solo el resultado de cada archivo; el texto y los motivos quedan en --salida (por defecto,
  salida\\resumen). Por defecto, con el prompt del ciclo (v4, en puntos, desde el Paso 12.6); --prompt v3
  prueba el de un párrafo. Solo para exámenes simulados.

`cola` y `correr` necesitan WORKER_GPU_TOKEN en el .env; `precargar`, `local` y `resumir` no hablan con
la API.
"""

import argparse
import glob
import io
import json
import logging
import sys
import time
from datetime import datetime
from pathlib import Path

from pydantic import ValidationError

from procesador.cli import _expandir
from procesador.descarga import host_de
from procesador.errores import ErrorProcesador, NoProcesable
from worker_gpu import relectura, resumen, vlm
from worker_gpu.api import ClienteApi, ErrorApi, TokenInvalido
from worker_gpu.ciclo import Ciclo, configurar_registro, evitar_suspension
from worker_gpu.config import obtener_config_worker
from worker_gpu.ollama import ClienteOllama, ErrorOllama

registro = logging.getLogger("worker_gpu")


def _pagina_de_prueba() -> bytes:
    """Un examen simulado como imagen dentro de un PDF de una página, dibujado con Pillow."""
    from PIL import Image, ImageDraw, ImageFont

    imagen = Image.new("RGB", (1275, 1650), "white")  # carta a 150 dpi
    dibujo = ImageDraw.Draw(imagen)
    titulo, letra = ImageFont.load_default(size=40), ImageFont.load_default(size=28)
    dibujo.text((120, 120), "Laboratorio Simulado · Informe de resultados", fill="black", font=titulo)
    filas = [
        ("Examen", "Resultado", "Unidad", "Referencia"),
        ("Glucosa", "110 *", "mg/dL", "70 - 100"),
        ("Colesterol total", "185", "mg/dL", "menor a 200"),
        ("Creatinina", "0,95", "mg/dL", "0,70 - 1,20"),
    ]
    columnas = (120, 520, 760, 960)
    for f, fila in enumerate(filas):
        y = 260 + f * 60
        dibujo.rectangle((100, y - 12, 1180, y + 48), outline="black", width=2)
        for x, texto in zip(columnas, fila):
            dibujo.text((x, y), texto, fill="black", font=letra)
    buf = io.BytesIO()
    imagen.save(buf, "PDF", resolution=150)
    return buf.getvalue()


def precargar() -> int:
    config = obtener_config_worker()
    if (problema := vlm.cuda_no_disponible()) is not None:
        print(f"No se puede usar la GPU: {problema}.")
        return 1
    print(f"Cargando {vlm.MODELOS[config.vlm_modelo][1]} en la GPU (la primera vez lo descarga)…", flush=True)
    try:
        cargado = vlm.cargar(config)
    except Exception as exc:  # noqa: BLE001  (se muestra y se termina con código 1)
        print(f"No se pudo cargar el modelo: {type(exc).__name__}: {exc}")
        return 1
    detalle = cargado.detalle
    print(
        f"Modelo cargado en {cargado.carga_s:.1f} s · {detalle['dispositivo']} · {detalle['dtype']} · "
        f"atención {detalle['atencion']} · VRAM reservada {cargado.vram_mb} MB"
    )

    try:
        r = vlm.convertir_pdf(_pagina_de_prueba(), config, limite=time.monotonic() + 300)
    finally:
        vlm.liberar()
    pagina = r.paginas[0] if r.paginas else None
    if pagina is None or pagina.tokens == 0:
        print("La página de prueba no produjo respuesta del modelo.")
        return 1
    confianza = pagina.confianza.confianza
    print(
        f"Página de prueba: {pagina.segundos:.1f} s · {pagina.tokens} tokens · {pagina.confianza.digitos} dígitos · "
        f"confianza en los números {'—' if confianza is None else f'{confianza:.4f}'} · VRAM pico {pagina.vram_mb} MB"
    )
    if confianza is None or r.tokens_distintos:
        print(f"El registro de confianza no funcionó (dígitos {pagina.confianza.digitos}, tokens distintos {r.tokens_distintos}).")
        return 1
    print("Listo: el worker puede releer con la GPU.")
    return 0


def local(args: argparse.Namespace) -> int:
    config = obtener_config_worker()
    if (problema := vlm.cuda_no_disponible()) is not None:
        print(f"No se puede usar la GPU: {problema}.")
        return 1
    cargado = vlm.cargar(config)
    print(f"{cargado.detalle['modelo']} cargado en {cargado.carga_s:.1f} s · VRAM reservada {cargado.vram_mb} MB")

    carpeta = Path(args.salida)
    hubo_error = False
    for ruta in _expandir(args.entradas):
        if not ruta.is_file():
            print(f"{ruta}: no existe")
            hubo_error = True
            continue
        diagnostico: dict = {}
        inicio = time.perf_counter()
        try:
            respuesta = relectura.releer(
                ruta.read_bytes(), None, config, limite=time.monotonic() + config.vlm_tiempo_maximo_s, diagnostico=diagnostico
            )
        except NoProcesable as exc:
            respuesta = exc.como_respuesta()
        except (ErrorProcesador, relectura.ErrorRelectura) as exc:
            hubo_error = True
            print(f"{ruta.name}: error {exc.codigo} · {exc.mensaje}")
            continue
        segundos = time.perf_counter() - inicio

        if respuesta.markdown is not None:
            carpeta.mkdir(parents=True, exist_ok=True)
            destino = carpeta / f"{ruta.stem}.md"
            destino.write_text(respuesta.markdown, encoding="utf-8")
            print(f"{ruta.name}: {respuesta.resultado} · {respuesta.tipo_documento} · calidad {respuesta.calidad} → {destino}")
        else:
            print(f"{ruta.name}: {respuesta.resultado} · {respuesta.motivo.codigo} · {respuesta.motivo.mensaje}")
        if args.detalle and "senales" in diagnostico:
            paginas = diagnostico["paginas"] or 1
            print(
                f"  vlm: {segundos:.1f} s ({segundos / paginas:.1f} s/pág) · tokens {diagnostico['tokens']} · "
                f"cortadas {diagnostico['paginas_cortadas']} · releídas {diagnostico['paginas_releidas']} · "
                f"VRAM pico {diagnostico['vram_mb']} MB · "
                f"dígitos {diagnostico['digitos']} (dudosos {diagnostico['dudosos']})"
            )
            senales = " ".join(f"{k}={'—' if v is None else v}" for k, v in diagnostico["senales"].items())
            print(f"  calidad: {senales}\n  umbrales que fallan: {'; '.join(diagnostico['fallas']) or 'ninguna'}")
        if args.json:
            print(json.dumps(respuesta.model_dump(mode="json", exclude={"markdown"}), ensure_ascii=False, indent=2))
    return 1 if hubo_error else 0


def _markdowns(entradas: list[str]) -> list[Path]:
    """Los .md de las entradas: archivos, carpetas (sus .md) o patrones."""
    archivos: list[Path] = []
    for entrada in entradas:
        for ruta in [Path(p) for p in glob.glob(entrada)] or [Path(entrada)]:
            archivos.extend(sorted(ruta.glob("*.md")) if ruta.is_dir() else [ruta])
    return archivos


def _informe_resumen(nombre: str, modelo: str, cuerpo: dict, r: resumen.Resumen | None, segundos: float) -> str:
    """Lo que queda en el .txt de un resumen local: el resultado, el texto, y cada intento con sus métricas
    y los motivos de sus fallas."""
    lineas = [f"Resumen de {nombre} · {modelo} · prompt {cuerpo['version_prompt']} · {datetime.now():%d-%m-%Y %H:%M} · {segundos:.1f} s", ""]
    if "error" in cuerpo:
        e = cuerpo["error"]
        lineas += [f"Sin resumen: {e['codigo']} ({'reintentable' if e['reintentable'] else 'no reintentable'}).", e["mensaje"], ""]
    else:
        lineas += [cuerpo["texto"], ""]
    for n, intento in enumerate(r.intentos if r else [], start=1):
        m = intento.metricas
        lineas.append(f"Intento {n}: {m['total_s']} s (carga {m['carga_s']} s) · {m['entrada_tokens']} tokens de entrada · {m['salida_tokens']} de salida · {len(intento.texto)} caracteres")
        lineas += [f"- {f.regla}: {f.motivo}" for f in intento.fallas] or ["- pasa la validación"]
    return "\n".join(lineas) + "\n"


def resumir_local(args: argparse.Namespace) -> int:
    """Resume Markdown locales por el mismo camino del ciclo (resumen.resumir_trabajo), sin la API. Nunca
    muestra el texto ni los motivos en la consola: quedan en --salida."""
    config = obtener_config_worker()
    ollama = ClienteOllama(config.ollama_url, timeout_s=resumen.TIEMPO_CONSULTA_S)
    try:
        try:
            estado = resumen.revisar_ollama(ollama, config.resumen_modelo)
        except ErrorOllama as exc:
            print(f"Ollama no está listo para resumir: {exc}")
            print(f"Ábrelo (queda en la bandeja) y descarga el modelo con: ollama pull {config.resumen_modelo}")
            return 1
        print(f"Ollama {estado.version} con {config.resumen_modelo} · prompt {args.prompt}", flush=True)
        carpeta = Path(args.salida)
        hubo_error = False
        cuenta = {"1.er": 0, "2.º": 0, "sin": 0}
        for ruta in _markdowns(args.entradas):
            if not ruta.is_file():
                print(f"{ruta}: no existe")
                hubo_error = True
                continue
            inicio = time.perf_counter()
            markdown = ruta.read_text(encoding="utf-8")
            cuerpo, r = resumen.resumir_trabajo(ollama, config.resumen_modelo, markdown, think=estado.think, version=args.prompt)
            segundos = time.perf_counter() - inicio
            carpeta.mkdir(parents=True, exist_ok=True)
            destino = carpeta / f"{ruta.stem}.txt"
            destino.write_text(_informe_resumen(ruta.name, config.resumen_modelo, cuerpo, r, segundos), encoding="utf-8")
            if "error" in cuerpo:
                cuenta["sin"] += 1
                reglas = " → ".join(", ".join(dict.fromkeys(f.regla for f in i.fallas)) for i in r.intentos) if r else ""
                print(f"{ruta.name}: sin resumen, {cuerpo['error']['codigo']}{f' ({reglas})' if reglas else ''} · {segundos:.1f} s → {destino}", flush=True)
            else:
                vuelta = "1.er" if len(r.intentos) == 1 else "2.º"
                cuenta[vuelta] += 1
                carga = r.intentos[0].metricas["carga_s"]
                print(f"{ruta.name}: pasa al {vuelta} intento · {len(cuerpo['texto'])} caracteres · {segundos:.1f} s (carga {carga:.1f} s) → {destino}", flush=True)
        print(f"Pasan al 1.er intento: {cuenta['1.er']} · al 2.º: {cuenta['2.º']} · sin resumen: {cuenta['sin']}.")
        return 1 if hubo_error else 0
    finally:
        try:
            ollama.descargar(config.resumen_modelo)  # libera la GPU al terminar
        except ErrorOllama:
            pass
        ollama.cerrar()


def _cliente_api(config) -> ClienteApi | None:
    if config.worker_gpu_token is None:
        print("Falta WORKER_GPU_TOKEN en el .env de este repositorio (el mismo de la API; ver .env.example).")
        return None
    return ClienteApi(config.worker_api_url, config.worker_gpu_token.get_secret_value(), timeout_s=config.worker_timeout_api_s)


def cola() -> int:
    """Muestra la cola de la GPU y la del resumen sin tomar nada: sirve para revisar el token y la conexión."""
    config = obtener_config_worker()
    if (api := _cliente_api(config)) is None:
        return 1
    try:
        estado = api.cola()
        print(f"Cola de la GPU en {host_de(config.worker_api_url)}: {estado.get('en_espera')} en espera, {estado.get('procesando')} procesando.")
        estado = api.cola_resumen()
        print(f"Cola del resumen: {estado.get('en_espera')} en espera, {estado.get('en_curso')} en curso.")
    except ErrorApi as exc:
        print(exc.mensaje)
        return 1
    finally:
        api.cerrar()
    return 0


def correr(args: argparse.Namespace) -> int:
    """El worker: revisa el token, carga el VLM y atiende las colas de la GPU y del resumen hasta un Ctrl+C."""
    config = obtener_config_worker()
    if (api := _cliente_api(config)) is None:
        return 1
    configurar_registro(config)
    if (problema := vlm.cuda_no_disponible()) is not None:
        registro.error("No se puede usar la GPU: %s.", problema)
        api.cerrar()
        return 1
    # Las consultas cortas (versión, modelo, descargar) esperan TIEMPO_CONSULTA_S; el resumen, su propio tope.
    ollama = ClienteOllama(config.ollama_url, timeout_s=resumen.TIEMPO_CONSULTA_S)
    suspension_evitada = False
    try:
        try:
            estado = api.cola()
            registro.info(
                "Worker de la GPU · API %s · cola: %s en espera, %s procesando.",
                host_de(config.worker_api_url),
                estado.get("en_espera"),
                estado.get("procesando"),
            )
            estado = api.cola_resumen()
            registro.info("Cola del resumen: %s en espera, %s en curso.", estado.get("en_espera"), estado.get("en_curso"))
        except TokenInvalido:
            raise
        except ErrorApi as exc:
            # Al iniciar sesión la red puede no estar lista: el ciclo vuelve a intentar solo.
            registro.warning("%s Se sigue: el ciclo vuelve a intentar.", exc.mensaje)
        cargado = vlm.cargar(config)
        registro.info("%s cargado en %.1f s · VRAM reservada %s MB.", cargado.detalle["modelo"], cargado.carga_s, cargado.vram_mb)
        ciclo = Ciclo(config, api, ollama=ollama)
        ciclo.revisar_ollama()  # registra si Ollama está listo; sin él, el worker solo relee
        ciclo.detencion.instalar()
        if config.worker_evitar_suspension:
            suspension_evitada = evitar_suspension()
            registro.info("Suspensión de Windows: %s mientras el worker esté abierto.", "evitada" if suspension_evitada else "sin cambios")
        registro.info("Atendiendo las colas%s. Ctrl+C para detener.", " (un solo trabajo)" if args.una_vez else "")
        ciclo.correr(una_vez=args.una_vez)
    except TokenInvalido as exc:
        registro.error(exc.mensaje)
        return 1
    except KeyboardInterrupt:
        registro.warning("Detenido.")
        return 0
    finally:
        if suspension_evitada:
            evitar_suspension(False)
        api.cerrar()
        ollama.cerrar()
    registro.info("Worker detenido.")
    return 0


def main(argv: list[str] | None = None) -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(prog="python -m worker_gpu", description="Worker de la GPU de NutriLink.")
    sub = parser.add_subparsers(dest="subcomando", required=True)
    sub.add_parser("cola", help="muestra la cola de la GPU y la del resumen en la API, sin tomar nada (revisa el token)")
    p_correr = sub.add_parser("correr", help="atiende las colas de la GPU y del resumen hasta un Ctrl+C")
    p_correr.add_argument("--una-vez", action="store_true", help="atiende un solo trabajo (o ninguno si las dos colas están vacías) y termina")
    sub.add_parser("precargar", help="descarga y carga el modelo en la GPU, y relee una página de prueba")
    p_local = sub.add_parser("local", help="relee archivos locales con el VLM, sin la API")
    p_local.add_argument("entradas", nargs="+", help="archivos, carpetas o patrones como tests/ejemplos/derivados/*.pdf")
    p_local.add_argument("--salida", default=str(Path("salida") / "vlm"), help="carpeta para los .md (por defecto: salida\\vlm)")
    p_local.add_argument("--detalle", action="store_true", help="muestra tiempos, tokens, VRAM y señales de calidad")
    p_local.add_argument("--json", action="store_true", help="muestra la respuesta en JSON, sin el Markdown")
    p_resumir = sub.add_parser("resumir", help="resume Markdown locales con el LLM de Ollama, sin la API (solo exámenes simulados)")
    p_resumir.add_argument("entradas", nargs="+", help="archivos .md, carpetas o patrones como tests/ejemplos/esperados/*.md")
    p_resumir.add_argument("--salida", default=str(Path("salida") / "resumen"), help="carpeta para los .txt (por defecto: salida\\resumen)")
    p_resumir.add_argument(
        "--prompt", default=resumen.VERSION_PROMPT, choices=[resumen.VERSION_PROMPT_V3, resumen.VERSION_PROMPT_V4],
        help=f"versión del prompt (por defecto la del ciclo, {resumen.VERSION_PROMPT}; v3: un párrafo; v4: en puntos)",
    )  # fmt: skip
    args = parser.parse_args(argv)

    try:
        obtener_config_worker()
    except ValidationError as exc:
        # hide_input_in_errors: el mensaje no trae los valores (podría ser el token).
        print(f"La configuración del .env no es válida:\n{exc}")
        return 1
    acciones = {
        "cola": cola,
        "correr": lambda: correr(args),
        "precargar": precargar,
        "local": lambda: local(args),
        "resumir": lambda: resumir_local(args),
    }
    try:
        return acciones[args.subcomando]()
    finally:
        vlm.liberar()


if __name__ == "__main__":
    sys.exit(main())
