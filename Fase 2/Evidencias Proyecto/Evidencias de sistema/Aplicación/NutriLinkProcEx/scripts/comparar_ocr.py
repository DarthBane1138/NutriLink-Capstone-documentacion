"""Compara los motores de OCR de la ruta Docling: tiempo, RAM y cuánto del texto correcto recuperan.

Uso:  .venv\\Scripts\\python scripts\\comparar_ocr.py [--motores rapidocr,tesseract,easyocr] [--hilos 4]
          [--tesseract RUTA] [--salida DIR] [ENTRADAS...]

Por defecto procesa tests/ejemplos/derivados y tests/ejemplos/fotos. Cada motor corre en su propio
proceso (así la RAM de uno no se mezcla con la de otro) y procesa todos los archivos en caliente,
después de cargar sus modelos. El texto correcto es el Markdown aprobado del examen original
(tests/ejemplos/esperados/<original>.md); una imagen se compara solo con la página 1.

Deja en --salida (por defecto salida/comparacion_ocr): resultados.json, comparacion.md y el Markdown
de cada archivo por motor. Nunca imprime texto de los exámenes.
"""

import argparse
import json
import re
import subprocess
import sys
import time
import unicodedata
from collections import Counter
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RAIZ))

EJEMPLOS = RAIZ / "tests" / "ejemplos"
ESPERADOS = EJEMPLOS / "esperados"
IMAGENES = {".jpg", ".jpeg", ".png", ".webp"}
EXTENSIONES = IMAGENES | {".pdf"}
TESSERACT_WINDOWS = Path(r"C:\Program Files\Tesseract-OCR\tesseract.exe")

# --- Texto correcto y métricas -----------------------------------------------------------

_NOMBRE = re.compile(r"^(?P<tipo>[a-z0-9]+)(?:-(?P<variante>[^_]+))?_(?P<original>.+)$")
_TOKEN = re.compile(r"\d+(?:[.,]\d+)*|[^\W\d_]+|[*↑↓]")
_MARCA = re.compile(r"[*↑↓]|(?<![\w/])[HL](?=\s?\d)")
_TILDES = set("áéíóúüñÁÉÍÓÚÜÑ")


def referencia(ruta: Path) -> str | None:
    """El Markdown aprobado del examen del que sale este archivo, o None."""
    m = _NOMBRE.match(ruta.stem)
    if not m:
        return None
    esperado = ESPERADOS / f"{m['original']}.md"
    if not esperado.exists():
        return None
    texto = esperado.read_text(encoding="utf-8")
    return texto.split("\n\n---\n\n")[0] if ruta.suffix.lower() in IMAGENES else texto


def texto_plano(markdown: str) -> str:
    """Quita las marcas de Markdown (tablas, negrita, títulos, escapes) y unifica Unicode (NFKC)."""
    t = re.sub(r"^\|(\s*---\s*\|)+\s*$", " ", markdown, flags=re.M)  # separador de tabla
    t = re.sub(r"^---$", " ", t, flags=re.M)  # cambio de página
    t = re.sub(r"^#+\s", "", t, flags=re.M)
    t = t.replace("<br>", " ").replace("**", "")
    t = t.replace("\\|", "\0")  # una barra escapada es texto
    t = t.replace("|", " ").replace("\0", "|")
    t = re.sub(r"\\(.)", r"\1", t)
    t = t.replace("&lt;", "<").replace("&amp;", "&")
    return unicodedata.normalize("NFKC", t)


def _conteos(texto: str) -> dict[str, Counter]:
    tokens = _TOKEN.findall(texto)
    palabras = [t for t in tokens if t[0].isalpha()]
    return {
        "palabras": Counter(palabras),
        "numeros": Counter(t for t in tokens if t[0].isdigit()),
        "tildes": Counter(p for p in palabras if _TILDES & set(p)),
        "marcas": Counter(_MARCA.findall(texto)),
    }


def comparar(obtenido: str, correcto: str) -> dict[str, tuple[int, int]]:
    """Por categoría, (encontrados, total en el texto correcto). Más 'sobrantes' de palabras: las
    que el OCR inventó o leyó mal (encontradas, total leídas)."""
    a, b = _conteos(texto_plano(obtenido)), _conteos(texto_plano(correcto))
    salida = {k: (sum((a[k] & b[k]).values()), sum(b[k].values())) for k in b}
    salida["precision_palabras"] = (sum((a["palabras"] & b["palabras"]).values()), sum(a["palabras"].values()))
    return salida


# --- Trabajador: un motor, todos los archivos --------------------------------------------


def _corrida(motor: str, hilos: int, emparejar: bool, lector: str) -> str:
    # Las corridas viejas sin sufijo de lector son de docling-parse.
    return f"{motor}-{hilos}h" + ("" if emparejar else "-sin-emparejar") + ("" if lector == "docling-parse" else f"-{lector}")


def trabajar(motor: str, hilos: int, emparejar: bool, lector: str, tesseract: str, archivos: list[Path], salida: Path) -> None:
    from procesador import pipeline
    from procesador.cli import MedidorRam, medir_carga
    from procesador.config import Config
    from procesador.errores import ErrorProcesador, NoProcesable

    config = Config(
        _env_file=None,
        ocr_motor=motor,
        docling_hilos=hilos,
        docling_emparejar_celdas=emparejar,
        docling_lector_pdf=lector,
        ocr_tesseract_cmd=tesseract,
    )
    carga = medir_carga(config)
    carpeta = salida / _corrida(motor, hilos, emparejar, lector)
    carpeta.mkdir(parents=True, exist_ok=True)
    filas = []
    for ruta in archivos:
        diagnostico: dict = {}
        inicio = time.perf_counter()
        fila = {"archivo": f"{ruta.parent.name}/{ruta.name}"}
        try:
            with MedidorRam() as ram:
                r = pipeline.procesar(ruta.read_bytes(), None, config, diagnostico)
            fila.update(resultado=r.resultado, calidad=r.calidad, motor=r.motor)
            (carpeta / f"{ruta.stem}.md").write_text(r.markdown, encoding="utf-8")
            correcto = referencia(ruta)
            fila["metricas"] = comparar(r.markdown, correcto) if correcto else None
        except (NoProcesable, ErrorProcesador) as exc:
            fila.update(resultado=getattr(exc, "codigo", "error"), calidad=None, metricas=None)
            ram = None
        fila.update(
            segundos=round(time.perf_counter() - inicio, 2),
            ram_pico_mb=round(ram.pico / 2**20) if ram else None,
            **{k: diagnostico.get(k) for k in ("tipo", "paginas", "paginas_leidas", "parcial", "tablas", "confianza_ocr", "etapas", "senales", "fallas")},
        )
        filas.append(fila)
        print(f"  {motor} {hilos}h  {fila['segundos']:6.1f} s  {fila['resultado']:<14} {ruta.name[:70]}", flush=True)
    (carpeta / "resultados.json").write_text(json.dumps({"carga": carga, "archivos": filas}, ensure_ascii=False, indent=1), encoding="utf-8")


# --- Informe -------------------------------------------------------------------------------


def _grupo(fila: dict) -> str:
    carpeta, nombre = fila["archivo"].split("/", 1)
    m = _NOMBRE.match(Path(nombre).stem)
    tipo = (m["tipo"] if m else "?").upper()
    if carpeta == "fotos":
        return "foto"
    if m and m["variante"] in ("borrosa", "72dpi", "inclinada"):
        return f"{tipo} degradado"
    return tipo


def _pct(pares: list[tuple[int, int]]) -> str:
    total = sum(t for _, t in pares)
    return "—" if not total else f"{100 * sum(e for e, _ in pares) / total:.1f} %"


def informe(salida: Path, corridas: list[str]) -> str:
    lineas = ["# Comparación de motores de OCR (ruta Docling, CPU)", ""]
    lineas += ["Recuperado = parte del texto correcto (Markdown aprobado del original) que aparece en la salida.", ""]
    lineas += [
        "| Motor | Carga (importar + modelos) | RAM tras cargar | RAM pico | s/página | Palabras | Números | Tildes | Marcas fuera de rango | Precisión de palabras | Tablas | Resultados |",
        "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
    ]
    por_grupo: dict[str, list[str]] = {}
    for corrida in corridas:
        datos = json.loads((salida / corrida / "resultados.json").read_text(encoding="utf-8"))
        carga, filas = datos["carga"], datos["archivos"]
        con = [f for f in filas if f.get("metricas")]
        paginas = sum(f["paginas"] or 1 for f in filas)
        resultados = Counter(f["resultado"] for f in filas)
        metr = lambda k, fs=con: _pct([tuple(f["metricas"][k]) for f in fs])  # noqa: E731
        lineas.append(
            f"| {corrida} | {carga['importar_s']:.1f} + {carga['modelos_s']:.1f} s | {carga['ram_despues_mb']:,.0f} MB | "
            f"{max((f['ram_pico_mb'] or 0) for f in filas):,} MB | {sum(f['segundos'] for f in filas) / paginas:.1f} | "
            f"{metr('palabras')} | {metr('numeros')} | {metr('tildes')} | {metr('marcas')} | {metr('precision_palabras')} | "
            f"{sum(f['tablas'] or 0 for f in filas)} | {', '.join(f'{k} {v}' for k, v in sorted(resultados.items()))} |"
        )
        for grupo in sorted({_grupo(f) for f in filas}):
            fs = [f for f in filas if _grupo(f) == grupo]
            cf = [f for f in fs if f.get("metricas")]
            pag = sum(f["paginas"] or 1 for f in fs)
            por_grupo.setdefault(grupo, []).append(
                f"| {corrida} | {len(fs)} | {sum(f['segundos'] for f in fs) / pag:.1f} | {max((f['ram_pico_mb'] or 0) for f in fs):,} MB | "
                f"{metr('palabras', cf)} | {metr('numeros', cf)} | {metr('tildes', cf)} | {metr('marcas', cf)} | "
                f"{sum(f['tablas'] or 0 for f in fs)} |"
            )
    for grupo, filas_md in por_grupo.items():
        lineas += ["", f"## {grupo}", "", "| Motor | Archivos | s/página | RAM pico | Palabras | Números | Tildes | Marcas | Tablas |", "| --- | --- | --- | --- | --- | --- | --- | --- | --- |"]
        lineas += filas_md
    return "\n".join(lineas) + "\n"


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("entradas", nargs="*", default=[str(EJEMPLOS / "derivados"), str(EJEMPLOS / "fotos")])
    parser.add_argument("--motores", default="rapidocr,tesseract,easyocr")
    parser.add_argument("--hilos", type=int, default=4)
    parser.add_argument("--emparejar", choices=["si", "no"], default="si", help="DOCLING_EMPAREJAR_CELDAS")
    parser.add_argument("--lector", choices=["auto", "docling-parse", "pypdfium2"], default="auto", help="DOCLING_LECTOR_PDF")
    parser.add_argument("--tesseract", default=str(TESSERACT_WINDOWS) if TESSERACT_WINDOWS.exists() else "tesseract")
    parser.add_argument("--salida", type=Path, default=RAIZ / "salida" / "comparacion_ocr")
    parser.add_argument("--trabajador", help=argparse.SUPPRESS)  # uso interno: el motor de este proceso
    parser.add_argument("--solo-informe", action="store_true", help="rehace comparacion.md con las corridas que ya están")
    args = parser.parse_args()

    archivos = []
    for entrada in map(Path, args.entradas):
        archivos += sorted(p for p in entrada.iterdir() if p.suffix.lower() in EXTENSIONES) if entrada.is_dir() else [entrada]

    emparejar = args.emparejar == "si"
    if args.trabajador:
        trabajar(args.trabajador, args.hilos, emparejar, args.lector, args.tesseract, archivos, args.salida)
        return 0

    from procesador import docling_cpu
    from procesador.config import Config

    if not args.solo_informe:
        for motor in args.motores.split(","):
            config = Config(_env_file=None, ocr_motor=motor, ocr_tesseract_cmd=args.tesseract)
            if problema := docling_cpu.motor_no_disponible(config):
                print(f"{motor}: se omite, {problema}")
                continue
            print(f"{_corrida(motor, args.hilos, emparejar, args.lector)}: {len(archivos)} archivos", flush=True)
            subprocess.run(
                [
                    sys.executable, __file__, "--trabajador", motor, "--hilos", str(args.hilos), "--emparejar", args.emparejar,
                    "--lector", args.lector, "--tesseract", args.tesseract, "--salida", str(args.salida), *map(str, archivos),
                ],
                check=True,
            )
    corridas = sorted(p.parent.name for p in args.salida.glob("*/resultados.json"))
    (args.salida / "comparacion.md").write_text(informe(args.salida, corridas), encoding="utf-8")
    print(f"Informe: {args.salida / 'comparacion.md'}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
