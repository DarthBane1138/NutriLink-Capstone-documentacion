# Imagen del Procesador para Railway (Paso 6). Solo CPU: Railway no tiene GPU (la GPU es del Paso 10).
# Railway la construye sola al detectar este archivo en la raíz del repositorio.
FROM python:3.13-slim-bookworm

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    HF_HOME=/opt/modelos/huggingface

WORKDIR /app

# torch y torchvision desde el índice de CPU de PyTorch: el de PyPI, en Linux, trae CUDA y pesa varios
# GB más. Son las mismas versiones que docling instala en el PC.
RUN pip install torch==2.14.1 torchvision==0.29.1 --index-url https://download.pytorch.org/whl/cpu

COPY requirements.txt .
# OpenCV sin interfaz gráfica: la versión normal, que pide RapidOCR, necesita librerías de escritorio
# (libGL) que la imagen no tiene. Las dos dan el mismo módulo cv2.
RUN pip install -r requirements.txt \
 && pip uninstall -y opencv-python \
 && pip install opencv-python-headless==5.0.0.93

COPY procesador ./procesador

# El servicio no corre como root. Los modelos de RapidOCR se guardan en la carpeta del paquete, así que
# esa carpeta (y la de Hugging Face) quedan a nombre del usuario para la precarga.
RUN useradd --create-home --uid 1000 procesador \
 && mkdir -p "$HF_HOME" \
 && chown -R procesador /opt/modelos "$(python -c 'import os, rapidocr; print(os.path.join(os.path.dirname(rapidocr.__file__), "models"))')"
USER procesador

# Modelos dentro de la imagen (unos 570 MB) y prueba de la ruta Docling con los dos lectores de PDF:
# si falta algo, la construcción falla aquí y no con el primer examen.
RUN python -m procesador.precargar

# En producción no se baja ningún modelo. MALLOC_ARENA_MAX: glibc reserva zonas de memoria por cada
# hilo y casi no las devuelve; con los hilos de Docling, la memoria crecía examen tras examen hasta que
# Railway mataba el proceso (Paso 6). Va aquí, al final, para no invalidar las capas de arriba.
ENV HF_HUB_OFFLINE=1 \
    MALLOC_ARENA_MAX=2

# Railway entrega el puerto en PORT. procesador.servidor escucha en IPv4 e IPv6 a la vez: el
# healthcheck, el dominio público y la red privada (nutrilink-procesador.railway.internal). Con
# `uvicorn --host ::` el socket quedaba solo en IPv6 y el healthcheck nunca llegaba.
CMD ["python", "-m", "procesador.servidor"]
