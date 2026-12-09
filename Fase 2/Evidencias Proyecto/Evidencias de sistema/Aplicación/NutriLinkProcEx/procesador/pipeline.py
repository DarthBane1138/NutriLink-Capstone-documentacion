"""Orquesta el procesamiento de un archivo ya descargado.

Devuelve una RespuestaProcesar cuando hay versión del Markdown. Si el archivo no se puede
procesar, lanza NoProcesable; ante una falla técnica o un caso no soportado, ErrorProcesador.

Rutas (ver "Rutas de procesamiento" en ../propuesta-lectura-examenes.md):
- A: algoritmo A, con pdfplumber. Si no pasa la validación mínima, va a Docling: con su capa de
  texto si falló la estructura, o rasterizado (OCR de todo) si el texto es ilegible.
- B, D1 y D2: Docling, que decide por página y por región dónde aplicar OCR.
- C (imagen): se normaliza (procesador/imagenes.py) y pasa a Docling como un PDF de una página.
"""

import logging

from procesador import algoritmo_a, calidad_docling, docling_cpu, imagenes, validacion
from procesador.clasificador import MIME_POR_FORMATO, abrir_pdf, clasificar_pdf, detectar_formato
from procesador.config import Config
from procesador.errores import ErrorProcesador, NoProcesable, archivo_muy_grande
from procesador.modelos import RespuestaProcesar, TipoDocumento

registro = logging.getLogger(__name__)


def procesar(
    datos: bytes, mime_declarado: str | None, config: Config, diagnostico: dict | None = None
) -> RespuestaProcesar:
    """`diagnostico`, si se pasa, se llena con métricas internas (tipo, páginas y tiempos de Docling)
    para el CLI y scripts/comparar_ocr.py. Nunca lleva texto del examen."""
    diagnostico = {} if diagnostico is None else diagnostico
    if len(datos) > config.tamano_maximo_bytes:
        raise archivo_muy_grande(config.tamano_maximo_bytes)

    formato = detectar_formato(datos)
    mime_real = MIME_POR_FORMATO[formato]
    if mime_declarado and mime_declarado.lower().replace("image/jpg", "image/jpeg") != mime_real:
        registro.warning("MIME declarado %s no coincide con la firma (%s); manda la firma", mime_declarado, mime_real)

    if formato != "pdf":
        imagen = imagenes.normalizar(datos, config)
        registro.info(
            "imagen %s: %dx%d -> %dx%d a %.0f dpi, girada por EXIF=%s",
            formato,
            *imagen.tamano_original,
            *imagen.imagen.size,
            imagen.dpi,
            imagen.girada_exif,
        )
        diagnostico.update(tipo="C", paginas=1)
        return _por_docling(imagen.pdf, "C", config, diagnostico, con_texto=False)

    with abrir_pdf(datos) as pdf:
        clasificacion = clasificar_pdf(pdf, config)
        registro.info(
            "clasificado tipo=%s paginas=%s",
            clasificacion.tipo,
            [f"{p.clase}:{p.caracteres}c:{p.area_imagenes:.2f}img" for p in clasificacion.paginas],
        )
        diagnostico.update(tipo=clasificacion.tipo, paginas=len(clasificacion.paginas))
        resultado = algoritmo_a.convertir(pdf, config) if clasificacion.tipo == "A" else None

    if resultado is None:
        return _por_docling(datos, clasificacion.tipo, config, diagnostico, con_texto=clasificacion.tipo != "B")

    registro.info(
        "algoritmo A: tablas=%d filas=%d sucias=%d caracteres=%d/%d rotados=%d",
        resultado.tablas,
        resultado.filas,
        resultado.filas_sucias,
        resultado.caracteres_markdown,
        resultado.caracteres_pagina,
        resultado.caracteres_rotados,
    )
    return _validar_a(datos, resultado, config, diagnostico)


def _validar_a(datos: bytes, resultado: algoritmo_a.ResultadoA, config: Config, diagnostico: dict) -> RespuestaProcesar:
    """Decide con la validación mínima: listo, no procesable o la ruta Docling."""
    v = validacion.validar(resultado)
    registro.info("validación A: %s", v.como_detalle())

    # Primero la legibilidad: si el texto no se leyó bien, tampoco se puede juzgar si es un examen.
    # La capa de texto no sirve, así que Docling lee las páginas como imágenes.
    if not resultado.markdown.strip() or v.legibilidad < config.a_min_legibilidad:
        registro.info("A ilegible (legibilidad %.4f): va a Docling con OCR de todas las páginas", v.legibilidad)
        return _por_docling(docling_cpu.rasterizar(datos), "A", config, diagnostico, con_texto=False)
    if not v.parece_examen:
        raise NoProcesable(
            "no_parece_examen", "El documento no parece un examen de laboratorio.", tipo_documento="A"
        )
    if fallas := validacion.fallas(v, config):
        registro.info("A no pasa la validación (%s): va a Docling con su capa de texto", "; ".join(fallas))
        return _por_docling(datos, "A", config, diagnostico, con_texto=True)

    return RespuestaProcesar(
        resultado="listo",
        tipo_documento="A",
        ruta="algoritmo_a",
        calidad=v.calidad,
        aviso_calidad="texto_pdf",
        motor="pdfplumber",
        markdown=resultado.markdown,
    )


def _por_docling(
    datos: bytes, tipo: TipoDocumento, config: Config, diagnostico: dict, *, con_texto: bool
) -> RespuestaProcesar:
    """`con_texto`: si el PDF trae capa de texto en alguna página; elige el lector de PDF."""
    from procesador import markdown_docling  # importa docling_core: solo cuando hace falta

    r = docling_cpu.convertir_pdf(datos, config, con_texto=con_texto)
    md = markdown_docling.convertir(r.documentos, r.celdas)
    lineas = [c.texto for celdas in r.celdas.values() for c in celdas]
    s = calidad_docling.senales(md.texto, lineas, md.tablas, r.confianza_ocr, r.paginas_leidas, r.paginas_total, r.parcial)
    evaluacion = calidad_docling.evaluar(s, config)
    diagnostico.update(
        lector=r.lector,
        memoria_mb=r.memoria_mb,
        docling_segundos=r.segundos,
        etapas=r.etapas,
        paginas_leidas=r.paginas_leidas,
        parcial=r.parcial,
        confianza_ocr=r.confianza_ocr,
        caracteres_ocr=r.caracteres_ocr,
        tablas=md.tablas,
        caracteres=len(md.texto),
        senales=s.como_detalle(),
        fallas=evaluacion.fallas,
    )
    registro.info(
        "docling: tipo=%s lector=%s s=%.1f memoria_mb=%s caracteres_ocr=%d etapas=%s calidad=%s fallas=%s",
        tipo,
        r.lector,
        r.segundos,
        r.memoria_mb,
        r.caracteres_ocr,
        r.etapas,
        s.como_detalle(),
        evaluacion.fallas,
    )

    if not md.markdown.strip() or s.caracteres_utiles == 0:
        if r.parcial and r.paginas_leidas == 0:
            raise ErrorProcesador(
                "error_interno",
                f"Docling no alcanzó a leer ninguna página en {config.docling_tiempo_maximo_s:g} s.",
                http=500,
                reintentable=True,
                tipo_documento=tipo,
            )
        raise NoProcesable("sin_texto", "No se encontró texto legible en el archivo.", tipo_documento=tipo)

    # Solo se descarta como «no es un examen» una lectura confiable; una lectura pobre queda
    # provisoria, para que la GPU la relea.
    if not s.parece_examen and s.calidad >= config.docling_min_calidad:
        raise NoProcesable("no_parece_examen", "El documento no parece un examen de laboratorio.", tipo_documento=tipo)

    return RespuestaProcesar(
        resultado="listo" if evaluacion.listo else "provisorio",
        tipo_documento=tipo,
        ruta="docling_cpu",
        calidad=s.calidad,
        aviso_calidad="ocr" if evaluacion.listo else "calidad_baja_pendiente",
        motor=r.motor,
        markdown=md.markdown,
    )
