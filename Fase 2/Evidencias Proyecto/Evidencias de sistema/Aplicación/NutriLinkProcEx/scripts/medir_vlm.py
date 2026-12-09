"""Mide la relectura con el VLM en la GPU (Paso 10): tiempo, VRAM, tokens, páginas cortadas, negrita
y cuánto del texto correcto recupera. No usa la API ni la cola.

Uso:  .venv\\Scripts\\python scripts\\medir_vlm.py [ENTRADAS...] [--modelos granite_docling,glm_ocr,lightonocr]
          [--escalas 2.0,1.5] [--largo 30] [--con-cpu | --cpu-previo RESULTADOS.json] [--salida DIR]

Por defecto relee tests/ejemplos (los A), tests/ejemplos/derivados y tests/ejemplos/Fotos. El texto
correcto es el Markdown aprobado del examen original (tests/ejemplos/esperados), como en
scripts/comparar_ocr.py.
- --largo N arma un escaneo de N páginas con las páginas de los B de derivados y mide si la
  relectura cabe en el plazo de la toma (12 min de trabajo dentro de los 15 de la API).
- --con-cpu relee además cada archivo con la ruta de la CPU (Docling + RapidOCR), para comparar.

Deja en --salida (por defecto salida/medicion_vlm): resultados.json, medicion.md y el Markdown de
cada archivo. Nunca imprime texto de los exámenes.
"""

import argparse
import io
import json
import re
import sys
import time
from collections import Counter
from datetime import datetime
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RAIZ))
sys.path.insert(0, str(RAIZ / "scripts"))

from comparar_ocr import ESPERADOS, EXTENSIONES, _NOMBRE, _conteos, comparar, referencia, texto_plano  # noqa: E402

EJEMPLOS = RAIZ / "tests" / "ejemplos"
LIMITE_TOMA_S = 12 * 60  # el worker corta a los 12 de los 15 min de la API
PLAZO_API_S = 15 * 60
_NEGRITA_MD = re.compile(r"(?<!\\)\*\*")


def correcto(ruta: Path) -> str | None:
    """El Markdown aprobado: el del propio archivo si es un A de tests/ejemplos, o el de su original."""
    if ruta.parent.resolve() == EJEMPLOS.resolve():
        esperado = ESPERADOS / f"{ruta.stem}.md"
        return esperado.read_text(encoding="utf-8") if esperado.exists() else None
    return referencia(ruta)


def grupo(ruta: Path, tipo: str | None) -> str:
    if ruta.parent.name.lower() == "fotos":
        return "C foto"
    m = _NOMBRE.match(ruta.stem) if ruta.parent.resolve() != EJEMPLOS.resolve() else None
    base = (tipo or (m["tipo"].upper() if m else "?")).upper()
    if m and m["variante"] in ("borrosa", "72dpi", "inclinada"):
        return f"{base} degradado"
    return base


def metricas(obtenido: str, esperado: str | None) -> dict | None:
    if esperado is None:
        return None
    m = comparar(obtenido, esperado)
    a, b = _conteos(texto_plano(obtenido)), _conteos(texto_plano(esperado))
    m["precision_numeros"] = (sum((a["numeros"] & b["numeros"]).values()), sum(a["numeros"].values()))
    m["negrita_esperada"] = len(_NEGRITA_MD.findall(esperado)) // 2
    m["negrita_obtenida"] = len(_NEGRITA_MD.findall(obtenido)) // 2
    return m


def archivos_de(entradas: list[str]) -> list[Path]:
    archivos: list[Path] = []
    for entrada in map(Path, entradas):
        if entrada.is_dir():
            archivos += sorted(p for p in entrada.iterdir() if p.suffix.lower() in EXTENSIONES)
        elif entrada.is_file():
            archivos.append(entrada)
    return archivos


def pdf_largo(paginas: int) -> bytes:
    """Un escaneo de `paginas` páginas, con las páginas de los B de derivados en orden, repetidas."""
    import pypdfium2 as pdfium

    fuentes = sorted((EJEMPLOS / "derivados").glob("b_*.pdf"))
    if not fuentes:
        raise SystemExit("No hay B en tests/ejemplos/derivados (scripts/derivar_ejemplos.py los arma).")
    nuevo = pdfium.PdfDocument.new()
    while len(nuevo) < paginas:
        for fuente in fuentes:
            origen = pdfium.PdfDocument(fuente.read_bytes())
            for i in range(len(origen)):
                if len(nuevo) < paginas:
                    nuevo.import_pages(origen, [i])
    buf = io.BytesIO()
    nuevo.save(buf)
    return buf.getvalue()


def _cpu(ruta: Path, esperado: str | None) -> dict:
    from procesador import pipeline
    from procesador.config import Config
    from procesador.errores import ErrorProcesador, NoProcesable

    inicio = time.perf_counter()
    try:
        r = pipeline.procesar(ruta.read_bytes(), None, Config(_env_file=None))
        fila = {"resultado": r.resultado, "calidad": r.calidad, "metricas": metricas(r.markdown, esperado)}
    except (NoProcesable, ErrorProcesador) as exc:
        fila = {"resultado": exc.codigo, "calidad": None, "metricas": None}
    fila["segundos"] = round(time.perf_counter() - inicio, 2)
    return fila


def medir(config, archivos: list[Path], carpeta: Path, con_cpu: bool, cpu_previo: dict) -> list[dict]:
    from procesador.errores import ErrorProcesador, NoProcesable
    from worker_gpu import relectura

    carpeta.mkdir(parents=True, exist_ok=True)
    filas = []
    for ruta in archivos:
        diagnostico: dict = {}
        esperado = correcto(ruta)
        fila: dict = {"archivo": f"{ruta.parent.name}/{ruta.name}"}
        inicio = time.perf_counter()
        try:
            r = relectura.releer(ruta.read_bytes(), None, config, limite=time.monotonic() + 3600, diagnostico=diagnostico)
            (carpeta / f"{ruta.stem}.md").write_text(r.markdown, encoding="utf-8")
            fila.update(resultado=r.resultado, calidad=r.calidad, metricas=metricas(r.markdown, esperado))
        except (NoProcesable, ErrorProcesador, relectura.ErrorRelectura) as exc:
            fila.update(resultado=exc.codigo, calidad=None, metricas=None)
        fila["segundos"] = round(time.perf_counter() - inicio, 2)
        fila["grupo"] = grupo(ruta, diagnostico.get("tipo"))
        claves = ("tipo", "paginas", "paginas_leidas", "paginas_cortadas", "paginas_releidas", "tablas_vacias", "tokens", "segundos_pagina", "vram_mb", "digitos", "dudosos", "probabilidades_digitos", "negrita", "marcas_negrita", "tokens_distintos", "tablas", "caracteres", "senales", "fallas")
        fila.update({k: diagnostico.get(k) for k in claves})
        if fila["archivo"] in cpu_previo:
            fila["cpu"] = cpu_previo[fila["archivo"]]
        elif con_cpu:
            fila["cpu"] = _cpu(ruta, esperado)
        filas.append(fila)
        print(
            f"  {fila['segundos']:6.1f} s  {fila['resultado']:<14} calidad {fila['calidad']}  "
            f"tokens {fila['tokens']}  {ruta.name[:70]}",
            flush=True,
        )
    return filas


def medir_largo(config, paginas: int, carpeta: Path) -> dict:
    from worker_gpu import vlm

    datos = pdf_largo(paginas)
    (carpeta / f"largo_{paginas}.pdf").write_bytes(datos)
    inicio = time.perf_counter()
    r = vlm.convertir_pdf(datos, config, limite=time.monotonic() + 3600)
    total = time.perf_counter() - inicio
    por_pagina = [p.segundos for p in r.paginas]
    fila = {
        "paginas": paginas,
        "mb": round(len(datos) / 2**20, 1),
        "segundos": round(total, 1),
        "s_pagina": round(total / max(len(por_pagina), 1), 2),
        "s_pagina_max": round(max(por_pagina, default=0), 2),
        "tokens_max": max((p.tokens for p in r.paginas), default=0),
        "cortadas": r.paginas_cortadas,
        "vram_mb": r.vram_mb,
        "cabe_12_min": total <= LIMITE_TOMA_S,
        "cabe_15_min": total <= PLAZO_API_S,
    }
    print(f"  largo {paginas} páginas: {fila['segundos']} s ({fila['s_pagina']} s/pág, máx {fila['s_pagina_max']}), cortadas {fila['cortadas']}")
    return fila


# --- Informe -------------------------------------------------------------------------------


def _pct(pares: list) -> str:
    total = sum(t for _, t in pares)
    return "—" if not total else f"{100 * sum(e for e, _ in pares) / total:.1f} %"


def _m(filas: list[dict], clave: str, cpu: bool = False) -> str:
    fuente = [(f["cpu"] if cpu else f).get("metricas") for f in filas if (f.get("cpu") if cpu else f)]
    return _pct([tuple(m[clave]) for m in fuente if m])


def informe(datos: dict) -> str:
    l = ["# Medición del VLM en la GPU (Paso 10)", ""]
    l += [f"{datos['fecha']} · {datos['gpu']} · {datos['dtype']} · atención {datos['atencion']} · lotes de {datos['lote']} páginas", ""]
    l += ["Recuperado = parte del texto correcto (Markdown aprobado del original) que aparece en la salida. Precisión de números = números de la salida que están en el texto correcto.", ""]
    resumen = ["## Resumen", "", "| Modelo · escala | Palabras | Números | Precisión números | s/página | Cortadas | Releídas | Tablas vacías | Resultados |", "|" + " --- |" * 9]
    for corrida in datos["corridas"]:
        filas = corrida["archivos"]
        paginas = sum(f["paginas"] or 1 for f in filas)
        resumen.append(
            f"| {corrida['motor']} · {corrida['escala']} | {_m(filas, 'palabras')} | {_m(filas, 'numeros')} | {_m(filas, 'precision_numeros')} | "
            f"{sum(f['segundos'] for f in filas) / paginas:.1f} | {sum(f['paginas_cortadas'] or 0 for f in filas)} | "
            f"{sum(f.get('paginas_releidas') or 0 for f in filas)} | {sum(f.get('tablas_vacias') or 0 for f in filas)} | "
            f"{', '.join(f'{k} {v}' for k, v in sorted(Counter(f['resultado'] for f in filas).items()))} |"
        )
    if any("cpu" in f for f in datos["corridas"][0]["archivos"]):
        filas = datos["corridas"][0]["archivos"]
        resumen.append(f"| CPU (Docling + RapidOCR) | {_m(filas, 'palabras', cpu=True)} | {_m(filas, 'numeros', cpu=True)} | {_m(filas, 'precision_numeros', cpu=True)} | — | — | — | — | {', '.join(f'{k} {v}' for k, v in sorted(Counter(f['cpu']['resultado'] for f in filas).items()))} |")
    l += resumen + [""]
    for corrida in datos["corridas"]:
        filas = corrida["archivos"]
        con_cpu = any("cpu" in f for f in filas)
        l += [f"## {corrida['motor']} · escala {corrida['escala']}", ""]
        l += [f"Carga del modelo: {corrida['carga_s']:.1f} s · VRAM reservada tras cargar: {corrida['vram_carga_mb']} MB.", ""]
        l += ["| Grupo | Archivos | Páginas | s/página (media · máx) | Tokens/página máx | Cortadas | VRAM pico | Palabras | Números | Precisión números | Resultados |" + (" CPU: números | CPU: resultados |" if con_cpu else "")]
        l += ["|" + " --- |" * (11 + (2 if con_cpu else 0))]
        for g in sorted({f["grupo"] for f in filas}):
            fs = [f for f in filas if f["grupo"] == g]
            paginas = sum(f["paginas"] or 1 for f in fs)
            por_pagina = [s for f in fs for s in (f["segundos_pagina"] or [])]
            tokens = [t for f in fs for t in (f["tokens"] or [])]
            resultados = Counter(f["resultado"] for f in fs)
            fila = (
                f"| {g} | {len(fs)} | {paginas} | {sum(f['segundos'] for f in fs) / paginas:.1f} · {max(por_pagina, default=0):.1f} | "
                f"{max(tokens, default=0)} | {sum(f['paginas_cortadas'] or 0 for f in fs)} | {max((f['vram_mb'] or 0) for f in fs):,} MB | "
                f"{_m(fs, 'palabras')} | {_m(fs, 'numeros')} | {_m(fs, 'precision_numeros')} | {', '.join(f'{k} {v}' for k, v in sorted(resultados.items()))} |"
            )
            if con_cpu:
                fila += f" {_m(fs, 'numeros', cpu=True)} | {', '.join(f'{k} {v}' for k, v in sorted(Counter(f['cpu']['resultado'] for f in fs).items()))} |"
            l.append(fila)
        l += ["", "### Por archivo", ""]
        l += ["| Archivo | Tipo | Pág | Resultado | Calidad | Confianza números | Dígitos dudosos | s | Tokens | Palabras | Números | Precisión números | Negrita (esperada → VLM) | Fallas |" + (" CPU |" if con_cpu else "")]
        l += ["|" + " --- |" * (14 + (1 if con_cpu else 0))]
        for f in filas:
            m = f["metricas"]
            senales = f["senales"] or {}
            negrita = f"{m['negrita_esperada']} → {m['negrita_obtenida']}" if m else "—"
            fila = (
                f"| {f['archivo']} | {f['tipo']} | {f['paginas']} | {f['resultado']} | {f['calidad']} | {senales.get('confianza')} | "
                f"{f['dudosos']} | {f['segundos']} | {f['tokens']} | {_pct([m['palabras']]) if m else '—'} | {_pct([m['numeros']]) if m else '—'} | "
                f"{_pct([m['precision_numeros']]) if m else '—'} | {negrita} | {'; '.join(f['fallas'] or []) or '—'} |"
            )
            if con_cpu:
                c = f["cpu"]
                fila += f" {c['resultado']} · {c['calidad']} · números {_pct([c['metricas']['numeros']]) if c['metricas'] else '—'} · {c['segundos']} s |"
            l.append(fila)
        negrita_esperada = sum(f["metricas"]["negrita_esperada"] for f in filas if f["metricas"])
        l += [
            "",
            f"**Negrita:** los textos correctos traen {negrita_esperada} marcas de negrita. El VLM devolvió "
            f"{sum(f['negrita'] or 0 for f in filas)} elementos con formato de negrita, {sum(f['marcas_negrita'] or 0 for f in filas)} marcas "
            f"en su respuesta cruda y {sum(f['metricas']['negrita_obtenida'] for f in filas if f['metricas'])} en el Markdown.",
            f"**Registro de confianza:** {sum(f['tokens_distintos'] or 0 for f in filas)} tokens registrados no calzan con los generados (debe ser 0).",
            "",
        ]
        if corrida.get("largo", {}).get("error"):
            l += ["### PDF largo", "", f"Falló: {corrida['largo']['error']}", ""]
        elif corrida.get("largo"):
            g = corrida["largo"]
            l += ["### PDF largo", "", "| Páginas | MB | s total | s/página (media · máx) | Tokens/página máx | Cortadas | VRAM pico | Cabe en 12 min | Cabe en 15 min |", "|" + " --- |" * 9]
            l += [f"| {g['paginas']} | {g['mb']} | {g['segundos']} | {g['s_pagina']} · {g['s_pagina_max']} | {g['tokens_max']} | {g['cortadas']} | {g['vram_mb']} MB | {'sí' if g['cabe_12_min'] else 'no'} | {'sí' if g['cabe_15_min'] else 'no'} |", ""]
    return "\n".join(l) + "\n"


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("entradas", nargs="*", default=[str(EJEMPLOS), str(EJEMPLOS / "derivados"), str(EJEMPLOS / "Fotos")])
    parser.add_argument("--modelos", default="granite_docling", help="VLM_MODELO a medir, separados por comas")
    parser.add_argument("--escalas", default="2.0", help="VLM_ESCALA a medir, separadas por comas")
    parser.add_argument("--largo", type=int, default=0, help="páginas del escaneo largo (0: no se mide)")
    parser.add_argument("--con-cpu", action="store_true", help="relee además con la ruta de la CPU, para comparar")
    parser.add_argument("--cpu-previo", type=Path, help="resultados.json de una medición anterior con --con-cpu: reutiliza su CPU")
    parser.add_argument("--salida", type=Path, default=RAIZ / "salida" / "medicion_vlm")
    args = parser.parse_args()

    from worker_gpu import vlm
    from worker_gpu.config import ConfigWorker

    if problema := vlm.cuda_no_disponible():
        print(f"No se puede usar la GPU: {problema}.")
        return 1
    cpu_previo: dict = {}
    if args.cpu_previo:
        previo = json.loads(args.cpu_previo.read_text(encoding="utf-8"))
        cpu_previo = {f["archivo"]: f["cpu"] for f in previo["corridas"][0]["archivos"] if "cpu" in f}
    archivos = archivos_de(args.entradas)
    datos: dict = {"fecha": datetime.now().strftime("%d-%m-%Y %H:%M"), "corridas": []}
    for modelo in args.modelos.split(","):
        for escala in (float(e) for e in args.escalas.split(",")):
            vlm.liberar()  # el modelo de la corrida anterior
            # Tope de tamaño alto: el escaneo largo pasa de 5 MB (en el worker real, lo limita la subida).
            config = ConfigWorker(_env_file=None, vlm_modelo=modelo, vlm_escala=escala, tamano_maximo_mb=100)
            cargado = vlm.cargar(config)
            datos.update(gpu=cargado.detalle["dispositivo"], dtype=cargado.detalle["dtype"], atencion=cargado.detalle["atencion"], lote=config.vlm_paginas_por_lote)
            print(f"{cargado.detalle['modelo']} · escala {escala}: cargado en {cargado.carga_s:.1f} s · {len(archivos)} archivos", flush=True)
            carpeta = args.salida / f"{modelo}_escala_{escala:g}"
            corrida = {"modelo": modelo, "motor": vlm.motor(config), "escala": escala, "carga_s": cargado.carga_s, "vram_carga_mb": cargado.vram_mb}
            corrida["archivos"] = medir(config, archivos, carpeta, args.con_cpu, cpu_previo)
            if args.largo:
                try:
                    corrida["largo"] = medir_largo(config, args.largo, carpeta)
                except Exception as exc:  # noqa: BLE001  (queda en el informe; no se pierde lo medido)
                    corrida["largo"] = {"error": f"{type(exc).__name__}: {exc}"}
                    print(f"  largo {args.largo} páginas: falló ({type(exc).__name__})", flush=True)
            datos["corridas"].append(corrida)
    vlm.liberar()

    args.salida.mkdir(parents=True, exist_ok=True)
    (args.salida / "resultados.json").write_text(json.dumps(datos, ensure_ascii=False, indent=1), encoding="utf-8")
    (args.salida / "medicion.md").write_text(informe(datos), encoding="utf-8")
    print(f"Informe: {args.salida / 'medicion.md'}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
