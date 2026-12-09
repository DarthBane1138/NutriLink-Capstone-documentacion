"""Procesa archivos locales sin pasar por R2 ni por HTTP.

Uso:  .venv\\Scripts\\python -m procesador.cli <archivo|carpeta|patrón>... [--salida DIR] [--json] [--detalle] [--medir]

Escribe el Markdown de cada archivo en --salida (por defecto, salida/) y muestra una línea por archivo.
Con --medir, primero carga Docling y mide esa carga, y después mide el tiempo y la RAM de cada examen.
No necesita PROCESADOR_API_KEY.
"""

import argparse
import glob
import json
import sys
import threading
import time
from pathlib import Path

from procesador import algoritmo_a, docling_cpu, pipeline, validacion
from procesador.clasificador import abrir_pdf, clasificar
from procesador.config import Config, obtener_config
from procesador.errores import ErrorProcesador, NoProcesable

_EXTENSIONES = {".pdf", ".jpg", ".jpeg", ".png", ".webp"}
_MB = 1024 * 1024


class MedidorRam:
    """Pico de la memoria del proceso (RSS) mientras está activo, muestreado cada 50 ms en un hilo.
    Usa psutil, que se instala con Docling (y está en requirements-dev.txt)."""

    def __init__(self):
        import psutil

        self._proceso = psutil.Process()
        self.inicial = self.pico = self._proceso.memory_info().rss
        self._parar = threading.Event()
        self._hilo = threading.Thread(target=self._muestrear, daemon=True)

    def _muestrear(self) -> None:
        while not self._parar.wait(0.05):
            self.pico = max(self.pico, self._proceso.memory_info().rss)

    def __enter__(self) -> "MedidorRam":
        self._hilo.start()
        return self

    def __exit__(self, *_) -> None:
        self._parar.set()
        self._hilo.join()
        self.pico = max(self.pico, self._proceso.memory_info().rss)


def medir_carga(config: Config) -> dict[str, float]:
    """Importa Docling y carga sus modelos, midiendo cada parte y la RAM del proceso."""
    with MedidorRam() as ram:
        inicio = time.perf_counter()
        import docling.document_converter  # noqa: F401

        importar = time.perf_counter() - inicio
        cargar = docling_cpu.precargar(config)
    return {"importar_s": importar, "modelos_s": cargar, "ram_antes_mb": ram.inicial / _MB, "ram_despues_mb": ram.pico / _MB}


def _expandir(entradas: list[str]) -> list[Path]:
    archivos: list[Path] = []
    for entrada in entradas:
        coincidencias = [Path(p) for p in glob.glob(entrada)] or [Path(entrada)]
        for ruta in coincidencias:
            if ruta.is_dir():
                archivos.extend(sorted(p for p in ruta.iterdir() if p.suffix.lower() in _EXTENSIONES))
            else:
                archivos.append(ruta)
    return archivos


def _mostrar_detalle(ruta: Path, datos: bytes, config) -> None:
    try:
        clasificacion = clasificar(datos, config)
    except (NoProcesable, ErrorProcesador):
        return  # el motivo sale en la línea del resultado
    print(f"{ruta.name}: tipo {clasificacion.tipo} ({clasificacion.formato})")
    for p in clasificacion.paginas:
        print(f"  pág {p.numero}: {p.clase:<16} caracteres={p.caracteres:<5} área_imágenes={p.area_imagenes:.3f} curvas={p.curvas}")
    if clasificacion.tipo == "A":
        with abrir_pdf(datos) as pdf:
            resultado = algoritmo_a.convertir(pdf, config)
        metricas = validacion.validar(resultado).como_detalle()
        print("  validación:", " ".join(f"{k}={v}" for k, v in metricas.items()), f"filas_sucias={resultado.filas_sucias}")


def _detalle_docling(diagnostico: dict) -> str:
    senales = " ".join(f"{k}={'—' if v is None else v}" for k, v in diagnostico["senales"].items())
    fallas = "; ".join(diagnostico["fallas"]) or "ninguna"
    return f"  docling: {senales} caracteres_ocr={diagnostico['caracteres_ocr']}\n  umbrales que fallan: {fallas}"


def _medicion(segundos: float, ram: MedidorRam, diagnostico: dict) -> str:
    paginas = diagnostico.get("paginas") or 1
    etapas = diagnostico.get("etapas") or {}
    detalle = " · ".join(f"{nombre} {etapas[clave]:.1f} s" for clave, nombre in (("layout", "layout"), ("ocr", "OCR"), ("table_structure", "tablas")) if clave in etapas)
    return (
        f"  medición: tipo {diagnostico.get('tipo', '?')} · {paginas} pág · {segundos:.1f} s ({segundos / paginas:.1f} s/pág) · "
        f"RAM pico {ram.pico / _MB:,.0f} MB" + (f" · {detalle}" if detalle else "")
    )


def main(argv: list[str] | None = None) -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(prog="python -m procesador.cli", description=__doc__.splitlines()[0])
    parser.add_argument("entradas", nargs="+", help="archivos, carpetas o patrones como ejemplos/*.pdf")
    parser.add_argument("--salida", default="salida", help="carpeta para los .md (por defecto: salida)")
    parser.add_argument("--json", action="store_true", help="muestra la respuesta completa en JSON, sin el Markdown")
    parser.add_argument("--detalle", action="store_true", help="muestra el tipo y las métricas de cada página y de Docling")
    parser.add_argument("--medir", action="store_true", help="mide la carga de Docling y el tiempo y la RAM de cada examen")
    args = parser.parse_args(argv)

    config = obtener_config()
    carpeta_salida = Path(args.salida)
    hubo_error = False

    if args.medir:
        carga = medir_carga(config)
        print(
            f"carga de Docling ({config.ocr_motor}, {config.docling_hilos} hilos): importar {carga['importar_s']:.1f} s · "
            f"modelos {carga['modelos_s']:.1f} s · RAM {carga['ram_antes_mb']:,.0f} → {carga['ram_despues_mb']:,.0f} MB"
        )

    for ruta in _expandir(args.entradas):
        if not ruta.is_file():
            print(f"{ruta}: no existe")
            hubo_error = True
            continue

        datos = ruta.read_bytes()
        if args.detalle:
            _mostrar_detalle(ruta, datos, config)

        diagnostico: dict = {}
        medidor = MedidorRam() if args.medir else None
        inicio = time.perf_counter()
        try:
            if medidor:
                with medidor:
                    respuesta = pipeline.procesar(datos, None, config, diagnostico)
            else:
                respuesta = pipeline.procesar(datos, None, config, diagnostico)
        except NoProcesable as exc:
            respuesta = exc.como_respuesta()
        except ErrorProcesador as exc:
            hubo_error = True
            error = exc.como_respuesta().error
            print(f"{ruta.name}: error {error.codigo} · {error.mensaje}")
            if args.json:
                print(json.dumps(exc.como_respuesta().model_dump(mode="json"), ensure_ascii=False, indent=2))
            continue
        segundos = time.perf_counter() - inicio

        if respuesta.markdown is not None:
            carpeta_salida.mkdir(parents=True, exist_ok=True)
            destino = carpeta_salida / f"{ruta.stem}.md"
            destino.write_text(respuesta.markdown, encoding="utf-8")
            print(
                f"{ruta.name}: {respuesta.resultado} · {respuesta.tipo_documento} · {respuesta.ruta} · "
                f"calidad {respuesta.calidad} · {respuesta.motor} → {destino}"
            )
        else:
            print(f"{ruta.name}: {respuesta.resultado} · {respuesta.motivo.codigo} · {respuesta.motivo.mensaje}")
        if args.detalle and "etapas" in diagnostico:
            print(_detalle_docling(diagnostico))
        if medidor:
            print(_medicion(segundos, medidor, diagnostico))

        if args.json:
            print(json.dumps(respuesta.model_dump(mode="json", exclude={"markdown"}), ensure_ascii=False, indent=2))

    return 1 if hubo_error else 0


if __name__ == "__main__":
    sys.exit(main())
