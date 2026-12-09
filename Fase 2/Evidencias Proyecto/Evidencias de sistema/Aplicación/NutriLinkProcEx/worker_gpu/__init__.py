"""Worker de la GPU (Paso 10): relee con el VLM los exámenes marcados «requiere GPU».

Corre en un PC con GPU NVIDIA, no en Railway: el Dockerfile copia solo procesador/. Reutiliza el
código del Procesador (clasificador, normalización de imágenes, Markdown y contrato) y cambia el
OCR en CPU por el pipeline VLM de Docling sobre CUDA, con LightOnOCR-2 (VLM_MODELO, worker_gpu/config.py).

Comando: .venv\\Scripts\\python -m worker_gpu <subcomando> (ver worker_gpu/__main__.py).
"""
