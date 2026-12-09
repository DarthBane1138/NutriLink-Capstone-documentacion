# Pruebas web de la fase 2

La suite usa Chrome, pytest y Selenium 4. Vive aparte de los `tests.py` de Django. Un solo comando corre la interfaz y los guardados.

## Entorno

Ubuntu 24.04 necesita Google Chrome del repositorio oficial. El Chromium de Snap choca con el driver. Selenium Manager descarga el ChromeDriver compatible; no hace falta fijarlo a mano.

```bash
python3 -m venv .venv-e2e
.venv-e2e/bin/pip install -r e2e/requirements.txt
cp e2e/.env.example e2e/.env
```

Esos comandos se ejecutan en la raíz del repositorio. `.venv-e2e/` queda ignorado por Git.

`e2e/.env` no se versiona. Ahí van `NL_BASE_URL` (por defecto `http://127.0.0.1:8000`), el correo y la contraseña de un nutricionista de prueba, y los id de pacientes ficticios. Con `NL_VENTANA=1` Chrome se abre en una ventana; si no, usa `--headless=new --no-sandbox`.

Django tiene que estar levantado en esa URL. La web sigue llamando a la API de producción, así que un guardado de la segunda etapa escribe en esa base.

## Cómo correrla

```bash
.venv-e2e/bin/pytest
```

El reporte queda en `e2e/reporte.html`. Para comprobar solo que el login local abre:

```bash
.venv-e2e/bin/python e2e/abrir_login.py
```

Hace falta `NL_CORREO`, `NL_CONTRASENA` y `NL_PACIENTE_ID` para Historial, Antropometría, Indicaciones, chat, suscripción y los guardados del adulto. `NL_PACIENTE_MENOR_ID` se usa en la parte del menor de AR-12. AD-02 y AD-03 no usan al nutricionista. Cerrar sesión del panel solo se prueba si además existen `NL_ADMIN_CORREO` y `NL_ADMIN_CONTRASENA`; esa parte no aprueba ni rechaza cuentas.

AR-07 usa `NL_PACIENTE_SIN_ANTROPOMETRIA_ID`. El rechazo del cálculo solo se comprueba si ese paciente no tiene ninguna antropometría; si ya tiene alguna, esa parte se omite y la prueba sigue. Después guarda 70 kg y 175 cm y espera Carrasco en 2148 kcal. AR-10 usa `NL_PACIENTE_SIN_ANTROPOMETRIA_2_ID` y se omite por completo si ese paciente tiene cualquier antropometría, de hoy o anterior. La suite no borra registros, por eso AR-10 no comparte la ficha de AR-07.

Cada ficha energética lee la fecha de nacimiento antes de guardar. Si hoy, en America/Santiago, la edad no es la del caso, la prueba falla y no pulsa ningún guardado. Los id van en variables distintas:

| Variable | Caso |
| --- | --- |
| `NL_PACIENTE_ID` | HC-04, HC-06, HC-07, HC-08, HC-15, AR-01, AR-02, AR-04 a AR-06, AR-08 y AR-09 |
| `NL_PACIENTE_SIN_ANTROPOMETRIA_ID` | AR-07, hombre de 30 años; el rechazo solo si no tiene antropometría |
| `NL_PACIENTE_SIN_ANTROPOMETRIA_2_ID` | AR-10, adulto sin ninguna antropometría guardada |
| `NL_PACIENTE_EMBARAZADA_ID` | AR-11 y EN-03, mujer que cumple 30 años |
| `NL_PACIENTE_RENAL_ID` | EN-01, mujer en hemodiálisis |
| `NL_PACIENTE_DEPORTIVO_ID` | EN-02, hombre que cumple 30 años y sin otra sesión en siete días |
| `NL_PACIENTE_DIABETICO_ID` | EN-04, hombre que cumple 40 años |
| `NL_PACIENTE_RECIEN_NACIDO_ID` | EN-05, niño nacido hace 15 días |
| `NL_PACIENTE_PREESCOLAR_ID` | EN-06, niña que cumple 4 años hoy |

AR-04, AR-05 y AR-06 exigen un hombre que cumpla 30 años. AR-07 exige lo mismo en `NL_PACIENTE_SIN_ANTROPOMETRIA_ID`. El rechazo inicial solo corre si no hay antropometría previa.

Siguen siendo manuales la compra con ETpay, la videollamada, el OCR, la relectura por GPU, aprobar o rechazar una cuenta real y las curvas OMS.
