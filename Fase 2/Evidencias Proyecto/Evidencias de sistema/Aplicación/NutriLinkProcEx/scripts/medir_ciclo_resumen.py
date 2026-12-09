"""Mide el ciclo del worker con los dos modelos en la GPU (Paso 12.4 de ../propuesta-resumen-llm.md):
LightOnOCR-2 cargado en espera, como con el worker abierto, y Qwen3 8B en Ollama.

Uso:  .venv\\Scripts\\python scripts\\medir_ciclo_resumen.py [--resumenes 4] [--paginas 4] [--salida DIR]

Corre el Ciclo real de worker_gpu/ciclo.py con una API simulada en memoria (sin red ni la cola real),
el VLM y Ollama reales, y solo exámenes simulados: N resúmenes de los Markdown aprobados de los exámenes
A (tests/ejemplos/esperados), la relectura de un PDF de P páginas (las de los B de derivados, como
scripts/medir_vlm.py --largo) y otros N resúmenes. Muestrea la VRAM de toda la GPU con nvidia-smi cada
0,5 s y pregunta a Ollama (/api/ps) cuánto del LLM está en la GPU.

Deja en --salida (por defecto salida/medicion_resumen/ciclo) resultados.json y medicion.md, solo con
números: nunca el texto de los exámenes ni de los resúmenes. No mide si el worker de la GPU está abierto.
"""

import argparse
import json
import logging
import sys
import time
from datetime import datetime
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RAIZ))
sys.path.insert(0, str(RAIZ / "scripts"))

from medir_resumen import ESPERADOS, MuestreoVram, en_memoria, nombre_gpu, worker_abierto  # noqa: E402
from medir_vlm import pdf_largo  # noqa: E402

from worker_gpu import relectura, resumen, vlm  # noqa: E402
from worker_gpu.api import Devolucion, Trabajo, TrabajoResumen  # noqa: E402
from worker_gpu.ciclo import Ciclo  # noqa: E402
from worker_gpu.config import ConfigWorker  # noqa: E402
from worker_gpu.ollama import ClienteOllama, ErrorOllama  # noqa: E402

SALIDA = RAIZ / "salida" / "medicion_resumen" / "ciclo"


def examenes_a() -> list[Path]:
    """Los Markdown aprobados de los exámenes A originales (sin prefijo de derivado)."""
    return sorted(p for p in ESPERADOS.glob("*.md") if not p.name.startswith(("b_", "b-", "c_", "c-", "d1_", "d2")))


class ApiMedicion:
    """Una API en memoria: entrega los trabajos de la secuencia en orden, cada uno por su endpoint, y
    responde 200 a cada devolución. Anota lo devuelto, sin guardar el texto."""

    def __init__(self, secuencia: list):
        self.secuencia = list(secuencia)
        self.devoluciones: list[dict] = []

    def _siguiente(self, tipo):
        return self.secuencia.pop(0) if self.secuencia and isinstance(self.secuencia[0], tipo) else None

    def tomar(self):
        return self._siguiente(Trabajo)

    def tomar_resumen(self):
        return self._siguiente(TrabajoResumen)

    def devolver(self, uuid_examen: str, cuerpo: dict) -> Devolucion:
        self.devoluciones.append({"tipo": "relectura", "resultado": cuerpo.get("resultado") or cuerpo.get("error", {}).get("codigo")})
        return Devolucion(200, {"mensaje": "Resultado guardado (simulado).", "examen": {"estado_ocr": cuerpo.get("resultado")}})

    def devolver_resumen(self, id_resumen: int, cuerpo: dict) -> Devolucion:
        error = cuerpo.get("error")
        self.devoluciones.append({"tipo": "resumen", "resultado": error["codigo"] if error else "listo", "caracteres": len(cuerpo.get("texto") or "")})
        return Devolucion(200, {"mensaje": "Resumen guardado (simulado).", "resumen": {"estado": "fallido" if error else "listo"}})


def medir(args: argparse.Namespace) -> dict:
    config = ConfigWorker(_env_file=None)  # los valores por defecto son los del worker; sin el token
    modelo = config.resumen_modelo
    ollama = ClienteOllama(config.ollama_url, timeout_s=resumen.TIEMPO_CONSULTA_S)
    try:
        estado = resumen.revisar_ollama(ollama, modelo)
    except ErrorOllama as exc:
        raise SystemExit(f"Ollama no está listo: {exc}") from None
    for cargado in ollama.cargados():  # la base, sin ningún modelo de Ollama en memoria
        ollama.descargar(cargado.get("name") or cargado.get("model"))

    markdowns = examenes_a()
    pdf = pdf_largo(args.paginas)

    def trabajo_resumen(i: int) -> TrabajoResumen:
        ruta = markdowns[i % len(markdowns)]
        return TrabajoResumen(i + 1, ruta.stem, 1, "texto_pdf", 1, 3, 5, ruta.read_text(encoding="utf-8"))

    antes = [trabajo_resumen(i) for i in range(args.resumenes)]
    despues = [trabajo_resumen(args.resumenes + i) for i in range(args.resumenes)]
    lectura = Trabajo("00000000-0000-4000-8000-000000000000", f"PDF de {args.paginas} páginas", 1, 3, 15, "application/pdf", len(pdf), "https://simulado.r2.cloudflarestorage.com/x.pdf")
    api = ApiMedicion([*antes, lectura, *despues])

    datos: dict = {
        "fecha": datetime.now().strftime("%d-%m-%Y %H:%M"),
        "gpu": nombre_gpu(),
        "ollama": estado.version,
        "modelo": modelo,
        "prompt": resumen.VERSION_PROMPT,
        "keep_alive": resumen.KEEP_ALIVE,
        "paginas_por_lote": config.vlm_paginas_por_lote,
        "pasos": [],
    }
    with MuestreoVram() as vram:
        datos["vram_total_mb"] = vram.total
        datos["vram_base_mb"] = vram.estable()
        cargado = vlm.cargar(config)
        datos["vlm"] = {"modelo": cargado.detalle["modelo"], "carga_s": round(cargado.carga_s, 1), "reservada_mb": cargado.vram_mb}
        datos["vram_vlm_en_espera_mb"] = vram.estable()
        print(f"{datos['gpu']} · VRAM base {datos['vram_base_mb']} MB · con {cargado.detalle['modelo']} en espera {datos['vram_vlm_en_espera_mb']} MB", flush=True)

        al_releer: dict = {}

        def releer(datos_pdf, mime, cfg, *, limite):
            # Justo antes de releer, después de que el ciclo descargó el LLM. El pico del paso se mide desde
            # aquí: antes estaba el LLM. nvidia-smi muestrea cada 0,5 s: se espera 1 s para que la lectura
            # sea posterior a la descarga (Ollama libera la VRAM en ~0,1 s).
            al_releer.update(llm=en_memoria(ollama, modelo), vram_mb=vram.estable(1.0))
            vram.reiniciar_pico()
            return relectura.releer(datos_pdf, mime, cfg, limite=limite)

        metricas_resumen: list[dict] = []

        def resumir(*a, **k):
            cuerpo, r = resumen.resumir_trabajo(*a, **k)
            metricas_resumen.append({"intentos": len(r.intentos) if r else 0, "carga_s": r.intentos[0].metricas["carga_s"] if r else None})
            return cuerpo, r

        ciclo = Ciclo(config, api, ollama=ollama, releer=releer, descargar=lambda t, c: pdf, resumir=resumir)
        ciclo.revisar_ollama()
        while api.secuencia:
            siguiente = api.secuencia[0]
            es_resumen = isinstance(siguiente, TrabajoResumen)
            vram.reiniciar_pico()
            inicio = time.perf_counter()
            ciclo.correr(una_vez=True)
            paso = {
                "tipo": "resumen" if es_resumen else "relectura",
                "nombre": siguiente.nombre_examen,
                "segundos": round(time.perf_counter() - inicio, 1),
                "vram_pico_mb": vram.pico,
                "resultado": api.devoluciones[-1]["resultado"],
            }
            if es_resumen:
                paso.update(metricas_resumen[-1], caracteres=api.devoluciones[-1]["caracteres"], llm=en_memoria(ollama, modelo))
            else:
                paso.update(al_empezar=dict(al_releer), paginas=args.paginas, s_pagina=round(paso["segundos"] / args.paginas, 1))
            datos["pasos"].append(paso)
            print(f"  {paso['tipo']:<9} {paso['nombre'][:58]:<58} {paso['resultado']:<12} {paso['segundos']:6.1f} s · VRAM pico {paso['vram_pico_mb']} MB", flush=True)
        ollama.descargar(modelo)
        vlm.liberar()
        datos["vram_al_terminar_mb"] = vram.estable()
    ollama.cerrar()
    return datos


def informe(datos: dict) -> str:
    resumenes = [p for p in datos["pasos"] if p["tipo"] == "resumen"]
    relecturas = [p for p in datos["pasos"] if p["tipo"] == "relectura"]
    pico_resumen = max(p["vram_pico_mb"] or 0 for p in resumenes)
    pico_relectura = max(p["vram_pico_mb"] or 0 for p in relecturas)
    en_gpu = [p["llm"].get("en_gpu") for p in resumenes if p.get("llm")]
    fuera = all(not r["al_empezar"]["llm"] for r in relecturas)
    l = [
        "# Medición del ciclo del worker con los dos modelos (Paso 12.4)",
        "",
        f"{datos['fecha']} · {datos['gpu']} ({datos['vram_total_mb']} MB) · Ollama {datos['ollama']} · {datos['modelo']} · prompt {datos['prompt']} · "
        f"keep_alive {datos['keep_alive']} · {datos['vlm']['modelo']} con lotes de {datos['paginas_por_lote']} páginas. Solo exámenes simulados; API simulada en memoria.",
        "",
        "## VRAM de toda la GPU (nvidia-smi)",
        "",
        "| Momento | MB |",
        "| --- | --- |",
        f"| Sin modelos (escritorio y otros programas) | {datos['vram_base_mb']} |",
        f"| Con {datos['vlm']['modelo']} en espera (cargado en {datos['vlm']['carga_s']} s) | {datos['vram_vlm_en_espera_mb']} |",
        f"| Resumiendo, pico (VLM en espera + LLM) | {pico_resumen} |",
        f"| Al empezar la relectura (LLM {'fuera de la GPU' if fuera else 'TODAVÍA CARGADO'}) | {', '.join(str(r['al_empezar']['vram_mb']) for r in relecturas)} |",
        f"| Releyendo, pico | {pico_relectura} |",
        f"| Al terminar (todo descargado) | {datos['vram_al_terminar_mb']} |",
        "",
        f"- **El LLM en la GPU,** según Ollama (/api/ps): {', '.join(f'{100 * x:.0f} %' for x in en_gpu if x is not None)}.",
        f"- **El pico más alto:** {max(pico_resumen, pico_relectura)} MB de {datos['vram_total_mb']}.",
        "",
        "## Cada trabajo",
        "",
        "| # | Trabajo | Examen | Resultado | s | Carga del LLM, s | Intentos | VRAM pico, MB |",
        "| --- | --- | --- | --- | --- | --- | --- | --- |",
    ]
    for n, p in enumerate(datos["pasos"], start=1):
        carga = "" if p.get("carga_s") is None else p["carga_s"]
        intentos = p.get("intentos", "")
        nombre = p["nombre"] + (f" ({p['s_pagina']} s/página)" if p["tipo"] == "relectura" else "")
        l.append(f"| {n} | {p['tipo']} | {nombre} | {p['resultado']} | {p['segundos']} | {carga} | {intentos} | {p['vram_pico_mb']} |")
    return "\n".join(l) + "\n"


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--resumenes", type=int, default=4, help="resúmenes antes y después de la relectura (por defecto 4)")
    parser.add_argument("--paginas", type=int, default=4, help="páginas del PDF que se relee (por defecto 4, un lote)")
    parser.add_argument("--salida", type=Path, default=SALIDA, help="carpeta del informe")
    args = parser.parse_args()
    if pids := worker_abierto():
        print(f"El worker de la GPU está abierto (proceso {', '.join(map(str, pids))}): ciérralo con Ctrl+C en su ventana antes de medir.")
        return 1
    if (problema := vlm.cuda_no_disponible()) is not None:
        print(f"No se puede usar la GPU: {problema}.")
        return 1
    logging.basicConfig(level=logging.WARNING, format="%(levelname)s %(name)s: %(message)s")
    datos = medir(args)
    args.salida.mkdir(parents=True, exist_ok=True)
    (args.salida / "resultados.json").write_text(json.dumps(datos, ensure_ascii=False, indent=1), encoding="utf-8")
    (args.salida / "medicion.md").write_text(informe(datos), encoding="utf-8")
    print(f"Informe: {args.salida / 'medicion.md'}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
