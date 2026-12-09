"""Relectura de un examen con el VLM: el equivalente de procesador/pipeline.py para el worker.

Recibe el archivo ya descargado y devuelve una RespuestaProcesar con ruta vlm_gpu, la misma que el
worker le devuelve a la API (nota del Paso 9, sección 3.5):
- el tipo sale de la firma de bytes y del clasificador del Procesador (A, B, C, D1 o D2);
- las imágenes se normalizan como en la CPU y llegan al VLM como un PDF de una página;
- el VLM lee la imagen de cada página en todos los tipos, también en los PDF con texto;
- el Markdown tiene el formato de siempre (procesador/markdown_docling.py, con los ajustes de
  worker_gpu/markdown_vlm.py). La negrita sale solo si el modelo la marca: granite-docling (DocTags) no
  la trae nunca.

Termina sin Markdown con NoProcesable (un resultado) o con ErrorRelectura (una falla técnica). La
calidad la decide worker_gpu/calidad_vlm.py.
"""

import logging

from procesador import imagenes
from procesador.clasificador import MIME_POR_FORMATO, abrir_pdf, clasificar_pdf, detectar_formato
from procesador.errores import NoProcesable, archivo_muy_grande
from procesador.modelos import RespuestaProcesar, TipoDocumento
from worker_gpu import calidad_vlm, markdown_vlm, vlm
from worker_gpu.config import ConfigWorker

registro = logging.getLogger(__name__)


class ErrorRelectura(Exception):
    """Falla técnica de la relectura, sin resultado. `codigo` es uno de los que la Web ya traduce
    (tiempo_agotado, error_interno…), y `reintentable` le dice a la API si vale la pena otro intento."""

    def __init__(self, codigo: str, mensaje: str, *, reintentable: bool, tipo_documento: TipoDocumento | None = None):
        super().__init__(mensaje)
        self.codigo = codigo
        self.mensaje = mensaje
        self.reintentable = reintentable
        self.tipo_documento = tipo_documento


def releer(
    datos: bytes, mime_declarado: str | None, config: ConfigWorker, *, limite: float, diagnostico: dict | None = None
) -> RespuestaProcesar:
    """`limite`: instante (time.monotonic) desde el que no se empieza otra página. `diagnostico`, si
    se pasa, se llena con métricas para el CLI y la medición; nunca lleva texto del examen."""
    diagnostico = {} if diagnostico is None else diagnostico
    if len(datos) > config.tamano_maximo_bytes:
        raise archivo_muy_grande(config.tamano_maximo_bytes)

    formato = detectar_formato(datos)
    mime_real = MIME_POR_FORMATO[formato]
    if mime_declarado and mime_declarado.lower().replace("image/jpg", "image/jpeg") != mime_real:
        registro.warning("MIME declarado %s no coincide con la firma (%s); manda la firma", mime_declarado, mime_real)

    if formato != "pdf":
        imagen = imagenes.normalizar(datos, config)
        registro.info("imagen %s: %dx%d -> %dx%d", formato, *imagen.tamano_original, *imagen.imagen.size)
        tipo: TipoDocumento = "C"
        pdf = imagen.pdf
    else:
        with abrir_pdf(datos) as documento:
            tipo = clasificar_pdf(documento, config).tipo
        pdf = datos
    diagnostico.update(tipo=tipo)

    r = vlm.convertir_pdf(pdf, config, limite=limite)
    md = markdown_vlm.convertir(r.documentos)
    pares = [par for p in r.paginas for par in p.confianza.pares]
    s = calidad_vlm.senales(
        md.texto, md.tablas, r.confianza_numeros, pares, r.paginas_leidas - r.paginas_cortadas, r.paginas_total, r.parcial, config
    )
    evaluacion = calidad_vlm.evaluar(s, config)
    diagnostico.update(
        paginas=r.paginas_total,
        paginas_leidas=r.paginas_leidas,
        paginas_cortadas=r.paginas_cortadas,
        paginas_releidas=sum(1 for p in r.paginas if p.releida),
        tablas_vacias=sum(1 for p in r.paginas if p.tabla_vacia),
        parcial=r.parcial,
        vlm_segundos=r.segundos,
        vram_mb=r.vram_mb,
        tokens=[p.tokens for p in r.paginas],
        segundos_pagina=[round(p.segundos, 2) for p in r.paginas],
        digitos=r.digitos,
        dudosos=sum(n for pr, n in pares if pr < config.vlm_probabilidad_dudosa),
        # Probabilidad de cada token con dígitos y cuántos trae: números, sin el texto del examen.
        probabilidades_digitos=[(round(pr, 6), n) for pr, n in pares],
        negrita=r.negrita,
        marcas_negrita=sum(p.marcas_negrita for p in r.paginas),
        tokens_distintos=r.tokens_distintos,
        tablas=md.tablas,
        caracteres=len(md.texto),
        senales=s.como_detalle(),
        fallas=evaluacion.fallas,
    )
    registro.info(
        "vlm: tipo=%s páginas=%d/%d cortadas=%d s=%.1f vram_mb=%s calidad=%s fallas=%s",
        tipo,
        r.paginas_leidas,
        r.paginas_total,
        r.paginas_cortadas,
        r.segundos,
        r.vram_mb,
        s.como_detalle(),
        evaluacion.fallas,
    )

    if not md.markdown.strip() or s.caracteres_utiles == 0:
        if r.parcial and r.paginas_leidas == 0:
            raise ErrorRelectura(
                "tiempo_agotado",
                "La relectura con GPU no alcanzó a leer ninguna página antes del plazo.",
                reintentable=True,
                tipo_documento=tipo,
            )
        raise NoProcesable("sin_texto", "No se encontró texto legible en el archivo.", tipo_documento=tipo)

    # Como en la CPU: solo una lectura confiable se descarta como «no es un examen».
    if not s.parece_examen and s.calidad >= config.vlm_min_calidad:
        raise NoProcesable("no_parece_examen", "El documento no parece un examen de laboratorio.", tipo_documento=tipo)

    return RespuestaProcesar(
        resultado="listo" if evaluacion.listo else "calidad_baja",
        tipo_documento=tipo,
        ruta="vlm_gpu",
        calidad=s.calidad,
        aviso_calidad="gpu" if evaluacion.listo else "gpu_calidad_baja",
        motor=vlm.motor(config),
        markdown=md.markdown,
    )
