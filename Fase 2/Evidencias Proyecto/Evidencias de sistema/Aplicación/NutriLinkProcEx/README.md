# NutriLink · Procesador

Convierte los exámenes de laboratorio a Markdown y genera los resúmenes con IA de NutriLink. Solo trabaja con la API de NutriLink (`NutriLinkAPI`): no se conecta a la base de datos ni tiene credenciales de R2, y recibe cada archivo por una URL prefirmada.

Este repositorio tiene tres programas:

| Programa | Qué hace | Dónde corre |
| --- | --- | --- |
| **Procesador** (`procesador/`) | Convierte cada examen a Markdown, en CPU: los PDF con texto, con pdfplumber; los escaneos y las fotos, con Docling y OCR. Si el resultado no es confiable, lo marca «requiere GPU» | En Railway o en un PC. La API lo llama |
| **Worker de la GPU** (`worker_gpu/`) | Relee con un VLM (LightOnOCR-2) los exámenes «requiere GPU» y resume cada examen con un LLM (Qwen3 8B en Ollama) | Solo en un PC con GPU NVIDIA. Le pide el trabajo a la API |
| **Resumen del paciente** (`resumen_paciente/`) | Resume la ficha del paciente para la consulta, con el mismo LLM | En el PC del worker. Le pide el trabajo a la API |

El worker y el resumen del paciente no van en Railway, que no tiene GPU. Como son ellos los que llaman a la API, el PC no necesita puertos abiertos.

Los comandos son para PowerShell, en Windows, y se corren desde la carpeta del repositorio.

## Requisitos

| Para | Hace falta |
| --- | --- |
| Todo | Windows, Python 3.13 (`py -0` muestra las versiones instaladas) y acceso a la configuración de la API, para compartir las claves |
| Worker de la GPU | GPU NVIDIA con un driver que acepte CUDA 13.0 o más (`nvidia-smi` lo muestra arriba a la derecha) y unos 11 GB de disco para las librerías y los modelos. Probado con 12 GB de VRAM (RTX 3080 Ti) |
| Resúmenes | [Ollama para Windows](https://ollama.com/download), probado con la versión 0.40.10 |

## 1. Instalación base

```powershell
py -3.13 -m venv .venv
.venv\Scripts\python -m pip install -r requirements-dev.txt
Copy-Item .env.example .env
```

Después, completa en `.env` las claves que se comparten con la API. Cada una tiene que ser igual a la de la API (su `.env` en local, o la variable del servicio en Railway). Si la API todavía no la tiene, genera una y ponla en los dos lados:

```powershell
.venv\Scripts\python -c "import secrets; print(secrets.token_urlsafe(32))"
```

| Variable | Para qué | Dónde |
| --- | --- | --- |
| `PROCESADOR_API_KEY` | La API la usa para llamar al Procesador. Sin ella, el Procesador no arranca | Donde corre el Procesador |
| `WORKER_GPU_TOKEN` | El worker y el resumen del paciente la usan para llamar a la API | En el PC del worker |

El resto de las variables traen valores por defecto, explicados en `.env.example`.

## 2. Procesador en un PC

```powershell
.venv\Scripts\uvicorn procesador.app:app --reload --port 8010
```

- **Comprobar:** http://127.0.0.1:8010/salud responde `{"estado": "ok"}`, y http://127.0.0.1:8010/docs abre Swagger.
- **El primer examen que pasa por Docling** (un escaneo o una foto) tarda unos 30 s más, porque Docling descarga sus modelos (~570 MB).
- **Puerto 8010,** porque el 8000 es de la Web.

**Con la API y la Web en local,** cada servicio va en su propia terminal, en este orden. Si la API arranca sin el Procesador, los exámenes en cola fallan y quedan en `error`.

| Orden | Servicio | Carpeta | Comando |
| --- | --- | --- | --- |
| 1 | Procesador (8010) | `NutriLinkProcEx` | `.venv\Scripts\uvicorn procesador.app:app --reload --port 8010` |
| 2 | API (3000) | `NutriLinkAPI` | `$env:TZ = "UTC"; npm start` |
| 3 | Web (8000) | `NutriLink` | `myvenv\Scripts\python manage.py runserver` |

El `.env` de la API necesita `PROCESADOR_URL=http://127.0.0.1:8010` y la misma `PROCESADOR_API_KEY`. Para comprobar la conexión, corre `node scripts/check-procesador.js` desde la carpeta de la API.

## 3. Procesador en Railway

Railway construye la imagen con el `Dockerfile` en cada push a `main`. La imagen lleva solo `procesador/`, torch para CPU y los modelos de Docling. **Railway no usa el `.env`:** las variables van en el panel del servicio.

**Crear el servicio,** en el mismo proyecto de la API:

1. Crea un servicio desde el repositorio de GitHub. Railway detecta el `Dockerfile`.
2. Agrega las variables:

   | Variable | Valor |
   | --- | --- |
   | `PROCESADOR_API_KEY` | Una clave (ver «Instalación base») |
   | `PORT` | `8010` |
   | `DOCS_ACTIVOS` | `false` |
   | `DESCARGA_HOSTS_PERMITIDOS` | `*.r2.cloudflarestorage.com` |
   | `DOCLING_TIEMPO_MAXIMO_S` | `75` |
   | `NIVEL_LOG` | `INFO` |
   | `PYTHONFAULTHANDLER` | `1` |

3. En Settings: healthcheck en `/salud`, Serverless activado (el servicio se duerme sin trabajo) y límites de 4 vCPU y 6 GB.
4. En el servicio de la API:
   - `PROCESADOR_URL=http://<nombre del servicio>.railway.internal:8010`: la red privada, con `http` y con el puerto;
   - `PROCESADOR_API_KEY=${{<nombre del servicio>.PROCESADOR_API_KEY}}`;
   - después, un Redeploy de la API.

**Comprobar:**

- En Deployments, el despliegue debe quedar **Active**.
- `/salud` debe responder en el dominio público.
- `.\scripts\probar_railway.ps1` manda exámenes reales de R2 al Procesador de Railway, como lo hace la API. Pide la cuenta de nutricionista.

**El servicio de hoy:** `nutrilink-procesador`, con el dominio `https://nutrilink-procesador-production.up.railway.app`.

**Si cambia la versión de torch,** hay que cambiarla a la vez en el `Dockerfile` y en `requirements-gpu.txt`.

## 4. Worker de la GPU: relectura y resumen de exámenes

**Instalar,** después de la instalación base y con `WORKER_GPU_TOKEN` en `.env`:

```powershell
.venv\Scripts\python -m pip install -r requirements-gpu.txt
.venv\Scripts\python -m worker_gpu precargar
.venv\Scripts\python -m worker_gpu cola
```

| Comando | Qué hace |
| --- | --- |
| `pip install -r requirements-gpu.txt` | Cambia torch por la versión con CUDA (~1,9 GB). Si después reinstalas las dependencias y el worker no encuentra la GPU, vuelve a correrlo |
| `worker_gpu precargar` | Descarga el VLM (~1,9 GB), lo carga en la GPU y relee una página de prueba. Termina con «Listo: el worker puede releer con la GPU.» |
| `worker_gpu cola` | Muestra las colas de la API sin tomar nada. Así se comprueban el token y la conexión |

**Para el resumen de exámenes,** instala Ollama y después corre:

```powershell
[Environment]::SetEnvironmentVariable("OLLAMA_MAX_LOADED_MODELS", "1", "User")
[Environment]::SetEnvironmentVariable("OLLAMA_NO_CLOUD", "1", "User")
ollama pull qwen3:8b
```

- **Las dos variables:**
  - un solo modelo en memoria a la vez, porque el VLM y el LLM comparten la GPU;
  - sin los modelos en la nube de Ollama, para que el examen no salga del PC.

  Para que Ollama las tome, ciérralo desde la bandeja y vuelve a abrirlo.
- **`qwen3:8b`** pesa 5,2 GB.
- **Probar sin la API:** `.venv\Scripts\python -m worker_gpu resumir <examen.md>`, con un examen simulado. Sirve un `.md` que deje `procesador.cli` en `salida\`. Debe decir «pasa al 1.er intento» o «al 2.º».

**Arrancar:**

| Comando | Qué hace |
| --- | --- |
| `.\scripts\worker_gpu.ps1` | Abre el worker en esa ventana. Atiende primero las relecturas y, si Ollama está abierto, los resúmenes |
| `.\scripts\instalar_inicio_worker_gpu.ps1` | Hace que el worker se abra solo al iniciar sesión. Con `-Quitar` se deshace |

- **Detener:** Ctrl+C. El primero termina el trabajo en curso; el segundo lo corta y lo devuelve a la cola.
- **Para que atienda,** el PC tiene que estar encendido, con la sesión iniciada y la ventana del worker abierta. Para los resúmenes, también con Ollama abierto.
- **Sin GPU NVIDIA, el worker no arranca.** Sin Ollama, solo relee.
- **El registro** queda en `logs\worker_gpu.log`.
- **La API:** por defecto, la de producción. Se cambia con `WORKER_API_URL`.

## 5. Resumen del paciente

Necesita la instalación base, `WORKER_GPU_TOKEN` en `.env` y Ollama con `qwen3:8b` (sección 4). No usa el VLM.

```powershell
.\scripts\instalar_inicio_resumen_paciente.ps1
.\scripts\resumen_paciente.ps1
```

| Comando | Qué hace |
| --- | --- |
| `instalar_inicio_resumen_paciente.ps1` | Hace que se abra solo al iniciar sesión, junto al worker. Con `-Quitar` se deshace |
| `resumen_paciente.ps1` | Lo abre ahora. Debe decir «Ollama … con qwen3:8b: se toman pedidos.» |

- **Detener:** Ctrl+C. Un resumen a medias se devuelve como falla.
- **El registro** queda en `logs\resumen_paciente.log`.
- **La respuesta la define `resumen_paciente/prompt.toml`,** que se lee antes de cada pedido: un cambio rige sin reiniciar. Si cambias el texto, sube la versión.
- **Si actualizas Ollama,** corre `.venv\Scripts\python scripts\probar_contexto_ollama.py`. El resumen depende de que Ollama no recorte la entrada sin avisar.

## Pruebas y herramientas

| Comando | Qué hace |
| --- | --- |
| `.venv\Scripts\python -m pytest -m "not docling"` | Corre las pruebas rápidas, sin los modelos (~20 s) |
| `.venv\Scripts\python -m pytest` | Corre todas las pruebas, con los modelos de Docling y, si hay GPU, con el VLM (~2 min) |
| `.venv\Scripts\python -m procesador.cli <archivos> --detalle` | Convierte archivos locales sin la API. Los `.md` quedan en `salida\` |
| `.venv\Scripts\python -m worker_gpu local <archivos> --detalle` | Relee archivos locales con el VLM, sin la API |
| `.venv\Scripts\python -m resumen_paciente local <ficha.json>` | Resume una ficha guardada sin la API. La ficha es el JSON de `SELECT fn_ficha_paciente(<paciente>, <nutricionista>);` |

- **Los exámenes de prueba** van en `tests\ejemplos`, que no está en git (ver `tests\ejemplos\LEEME.txt`). Si la carpeta está vacía, las pruebas que los usan se omiten.
- **Nunca uses exámenes ni fichas de pacientes reales.**
- **Los otros scripts de `scripts\`** (medición y comparación) explican su uso al comienzo del archivo.

## Más información

Las decisiones, las mediciones y los contratos con la API están en las notas del proyecto, en la carpeta `NutriLink` que reúne los repositorios. Esas notas no están en git.

- **Lector de exámenes:** `propuesta-lectura-examenes.md` y `traspasos\`. El contrato del worker está en `nota_traspaso_paso9_api.md`.
- **Resumen de exámenes:** `propuesta-resumen-llm.md` y las notas `traspasos\nota_traspaso_paso12_*`.
- **Resumen del paciente:** `propuesta-resumen-paciente.md` y `resumen-paciente-notas\`.
