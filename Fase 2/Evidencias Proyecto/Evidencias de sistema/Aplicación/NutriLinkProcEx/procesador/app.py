"""Servicio HTTP del Procesador (nutrilink-procesador).

Levantar en local:  .venv\\Scripts\\uvicorn procesador.app:app --reload --port 8010
(el puerto 8000 es de la Web Django). En Railway lo levanta el Dockerfile.
"""

import logging
import secrets
import time
from contextlib import asynccontextmanager
from typing import Annotated

from fastapi import Depends, FastAPI, File, Form, HTTPException, Request, Security, UploadFile
from fastapi.exceptions import RequestValidationError
from fastapi.openapi.docs import get_swagger_ui_html
from fastapi.responses import HTMLResponse, JSONResponse
from fastapi.security import APIKeyHeader
from starlette.concurrency import run_in_threadpool

from procesador import docling_cpu, pipeline
from procesador.config import Config, obtener_config
from procesador.descarga import descargar, host_de
from procesador.errores import ErrorProcesador, NoProcesable
from procesador.modelos import DetalleError, RespuestaError, RespuestaProcesar, SolicitudProcesar

registro = logging.getLogger("procesador")


@asynccontextmanager
async def ciclo_de_vida(app: FastAPI):
    config = obtener_config()
    if config.procesador_api_key is None:
        raise RuntimeError("Falta PROCESADOR_API_KEY: el servicio no arranca sin su API key.")
    # Sin cargar modelos: Docling se carga con el primer examen que lo necesita.
    if (problema := docling_cpu.motor_no_disponible(config)) is not None:
        raise RuntimeError(f"OCR_MOTOR={config.ocr_motor} no está disponible: {problema}.")
    logging.basicConfig(level=config.nivel_log, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
    yield


# Swagger se sirve con rutas propias (abajo), para poder apagarlo con DOCS_ACTIVOS.
app = FastAPI(
    title="NutriLink · Procesador",
    description="Clasifica el examen y lo convierte a Markdown.",
    version="0.5.0",
    lifespan=ciclo_de_vida,
    docs_url=None,
    redoc_url=None,
    openapi_url=None,
)

ConfigDep = Annotated[Config, Depends(obtener_config)]
_esquema_api_key = APIKeyHeader(name="X-API-Key", auto_error=False)


def solo_con_docs_activos(config: ConfigDep) -> None:
    """Las herramientas de prueba no existen en producción: 404, como una ruta inexistente."""
    if not config.docs_activos:
        raise HTTPException(status_code=404)


def verificar_api_key(config: ConfigDep, clave: str | None = Security(_esquema_api_key)) -> None:
    esperada = config.procesador_api_key
    if clave is None or esperada is None or not secrets.compare_digest(
        clave.encode(), esperada.get_secret_value().encode()
    ):
        raise ErrorProcesador("no_autorizado", "Falta la API key o es incorrecta.", http=401, reintentable=False)


_RESPUESTAS_ERROR = {
    codigo: {"model": RespuestaError, "description": descripcion}
    for codigo, descripcion in {
        401: "no_autorizado",
        422: "entrada_invalida",
        502: "descarga_fallida",
        500: "error_interno",
    }.items()
}


def _iniciar(request: Request, id_examen: int | None) -> None:
    request.state.id_examen = id_examen
    request.state.inicio = time.perf_counter()


def _registrar_resultado(request: Request, respuesta: RespuestaProcesar) -> None:
    inicio = getattr(request.state, "inicio", time.perf_counter())
    registro.info(
        "examen=%s resultado=%s tipo=%s ruta=%s calidad=%s motivo=%s ms=%d",
        getattr(request.state, "id_examen", None),
        respuesta.resultado,
        respuesta.tipo_documento,
        respuesta.ruta,
        respuesta.calidad,
        respuesta.motivo.codigo if respuesta.motivo else None,
        (time.perf_counter() - inicio) * 1000,
    )


@app.get("/salud")
async def salud() -> dict[str, str]:
    return {"estado": "ok"}


@app.get("/openapi.json", include_in_schema=False, dependencies=[Depends(solo_con_docs_activos)])
async def esquema_openapi() -> JSONResponse:
    return JSONResponse(app.openapi())


@app.get("/docs", include_in_schema=False, dependencies=[Depends(solo_con_docs_activos)])
async def swagger() -> HTMLResponse:
    return get_swagger_ui_html(openapi_url="/openapi.json", title=f"{app.title} · Swagger")


@app.post(
    "/procesar",
    response_model=RespuestaProcesar,
    responses=_RESPUESTAS_ERROR,
    dependencies=[Depends(verificar_api_key)],
    summary="Procesa el examen desde su URL prefirmada",
)
async def procesar_url(solicitud: SolicitudProcesar, request: Request, config: ConfigDep) -> RespuestaProcesar:
    _iniciar(request, solicitud.id_examen)
    registro.info("examen=%s descargando desde %s", solicitud.id_examen, host_de(solicitud.url))
    datos = await descargar(
        solicitud.url,
        tope_bytes=config.tamano_maximo_bytes,
        timeout_s=config.timeout_descarga_s,
        hosts_permitidos=config.hosts_permitidos,
    )
    respuesta = await run_in_threadpool(pipeline.procesar, datos, solicitud.mime, config)
    _registrar_resultado(request, respuesta)
    return respuesta


@app.post(
    "/procesar/archivo",
    response_model=RespuestaProcesar,
    responses=_RESPUESTAS_ERROR,
    # Primero el 404: sin DOCS_ACTIVOS la ruta no existe, con o sin clave.
    dependencies=[Depends(solo_con_docs_activos), Depends(verificar_api_key)],
    summary="Procesa un archivo subido directamente, sin pasar por R2 (pruebas en local)",
)
async def procesar_archivo(
    request: Request,
    config: ConfigDep,
    archivo: UploadFile = File(...),
    mime: str | None = Form(None),
    id_examen: int | None = Form(None),
) -> RespuestaProcesar:
    _iniciar(request, id_examen)
    # Se lee un byte más que el tope para que el pipeline detecte el exceso.
    datos = await archivo.read(config.tamano_maximo_bytes + 1)
    respuesta = await run_in_threadpool(pipeline.procesar, datos, mime or archivo.content_type, config)
    _registrar_resultado(request, respuesta)
    return respuesta


@app.exception_handler(NoProcesable)
async def _manejar_no_procesable(request: Request, exc: NoProcesable) -> JSONResponse:
    respuesta = exc.como_respuesta()
    _registrar_resultado(request, respuesta)
    return JSONResponse(respuesta.model_dump(mode="json"), status_code=200)


@app.exception_handler(ErrorProcesador)
async def _manejar_error(request: Request, exc: ErrorProcesador) -> JSONResponse:
    registro.warning(
        "examen=%s error=%s http=%d tipo=%s",
        getattr(request.state, "id_examen", None),
        exc.codigo,
        exc.http,
        exc.tipo_documento,
    )
    return JSONResponse(exc.como_respuesta().model_dump(mode="json"), status_code=exc.http)


@app.exception_handler(RequestValidationError)
async def _manejar_entrada_invalida(request: Request, exc: RequestValidationError) -> JSONResponse:
    # Solo campo y mensaje: el valor recibido podría ser la URL firmada.
    errores = [{"campo": ".".join(str(p) for p in e["loc"]), "mensaje": e["msg"]} for e in exc.errors()]
    cuerpo = RespuestaError(
        error=DetalleError(
            codigo="entrada_invalida",
            mensaje="La solicitud no tiene el formato esperado.",
            reintentable=False,
            detalle={"errores": errores},
        )
    )
    return JSONResponse(cuerpo.model_dump(mode="json"), status_code=422)


@app.exception_handler(Exception)
async def _manejar_error_interno(request: Request, exc: Exception) -> JSONResponse:
    registro.exception("examen=%s error_interno", getattr(request.state, "id_examen", None))
    cuerpo = RespuestaError(
        error=DetalleError(codigo="error_interno", mensaje="Error interno del Procesador.", reintentable=True)
    )
    return JSONResponse(cuerpo.model_dump(mode="json"), status_code=500)
