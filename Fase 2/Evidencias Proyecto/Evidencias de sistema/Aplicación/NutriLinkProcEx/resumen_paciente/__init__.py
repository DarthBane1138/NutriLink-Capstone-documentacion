"""Resumen del paciente para la consulta (Paso 3 de ../propuesta-resumen-paciente.md): un proceso aparte del
worker de la GPU, en el mismo PC, que toma los pedidos de la API, escribe el resumen con el LLM de Ollama
(qwen3:8b) y lo devuelve. Importa de worker_gpu/ sin modificarlo.

- prompt.toml: todo lo que define la respuesta. prompt.py lo lee antes de cada toma y arma los mensajes.
- ficha.py: la ficha que entrega la API (el JSON de fn_ficha_paciente) como texto para el modelo.
- validacion.py: acomoda la forma del resumen y lo valida (largo, títulos, formato y números).
- resumen.py: el contexto (sin dejar que Ollama recorte la entrada) y el ciclo de pedir, validar y reintentar.
- api.py y ciclo.py: tomar y devolver los pedidos, con una línea por pedido en logs/resumen_paciente.log.

Comando: .venv\\Scripts\\python -m resumen_paciente <subcomando> (ver __main__.py).
"""
