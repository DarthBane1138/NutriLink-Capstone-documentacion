Plataforma web para el seguimiento clínico de pacientes, con historial médico, métricas y recomendaciones personalizadas, diseñada para nutricionistas.

## Levantar el ambiente en local

1. Crear entorno virtual
`python -m venv myvenv`

2. Activar el entorno virtual
`myvenv\Scripts\activate`

3. Instalar dependencias
`pip install -r requirements.txt`

4. (Opcional) Crear archivo .env en la raíz si se necesita el envío de correos (corregir si es necesario)
con las variables: EMAIL_BACKEND, EMAIL_HOST, EMAIL_PORT, EMAIL_USE_TLS,
EMAIL_HOST_USER, EMAIL_HOST_PASSWORD, DEFAULT_FROM_EMAIL

5. Aplicar migraciones
`python manage.py migrate`

6. Levantar el servidor de desarrollo
`python manage.py runserver`


El sitio queda disponible en `http://127.0.0.1:8000/`.

## Pruebas de la interfaz

La suite de Chrome y Selenium está en `e2e/`. El entorno, las variables y el comando para correrla están en `e2e/README.md`.

> Nota: `requirements.txt` está codificado en UTF-16. Si `pip install -r requirements.txt` falla por un error de codificación, guarda el archivo como UTF-8 y vuelve a intentar.
> También es posible que se genere un problema por las versiones de Numpy presentes en el requirements.txt, para solucionar esto se debe hacer lo siguiente antes de montar ambiente (myvenv). Para ello se llevan a cabo la instalación del venv de la siguiente manera

`py -3.12 -m venv myvenv`

Esto en la terminal, ubicado en la raíz del proyecto

