# NutriLinkAPI

API REST de NutriLink (Express + PostgreSQL). Se despliega en Railway.

## Requisitos

- [Node.js](https://nodejs.org/) 20 o superior (desarrollado con 22.14)
- Git
- Acceso al panel de Railway del proyecto (para obtener las variables de entorno)

## Instalación en un equipo nuevo

```bash
git clone https://github.com/DarthBane1138/NutriLinkAPI.git
cd NutriLinkAPI
npm install
```

## Variables de entorno

Las variables locales van en un archivo `.env`, que **no se versiona**. Créalo a partir de la plantilla:

```powershell
# PowerShell (Windows)
Copy-Item .env.example .env
```

```bash
# Git Bash / macOS / Linux
cp .env.example .env
```

Completa los valores con los del panel **Variables** del servicio en Railway. Para `PORT` usa un puerto local, por ejemplo `3000`.

### Datos de conexión a la base

`DB_HOST` y `DB_PORT` son la excepción: **no** sirven los del servicio de la API.

Ese panel muestra `postgres.railway.internal`, que es el nombre de la red privada de Railway. Lo resuelven los servicios desplegados ahí, pero no tu equipo, así que en local falla con `getaddrinfo ENOTFOUND postgres.railway.internal`.

Para trabajar en local, toma los datos **públicos** desde el servicio **Postgres** (pestaña Variables, en `DATABASE_PUBLIC_URL`):

- `DB_HOST`: el host que termina en `.proxy.rlwy.net`
- `DB_PORT`: el puerto que aparece ahí, que no es 5432

`DB_USER`, `DB_PASSWORD` y `DB_NAME` son los mismos en ambos casos. En producción no hay que hacer nada: la API usa el host interno, que es más rápido y no expone la base a internet.

> ⚠️ El `.env` local apunta a la base de datos de **producción**. Todo lo que hagas en local afecta datos reales.

## Ejecutar

```bash
npm start
```

La API queda disponible en `http://localhost:<PORT>/api_nutrilink`.

## Despliegue

Cada push a `master` se despliega automáticamente en Railway. En producción las variables vienen del panel de Railway, no del `.env`.

Si agregas una variable de entorno nueva:

1. Agrégala en el panel de Railway **antes** de hacer push.
2. Agrégala a `.env.example` (sin valor).
3. Léela en `config.js`, que es el único archivo que accede a `process.env`.

## Modo automático del lector de exámenes

Con el modo automático encendido, cada examen confirmado al subirlo entra solo a la cola de la CPU, sin apretar «Procesar» en la Web. Da lo mismo si lo sube el nutricionista o el paciente. Desde ahí sigue solo:

1. el Procesador de Railway genera el Markdown;
2. si queda `provisorio`, la API lo marca «requiere GPU» y el worker del PC lo relee cuando el PC está encendido;
3. cuando queda `listo` o `calidad_baja`, se encola su resumen.

- **Es global:** una sola fila en `examen_configuracion`, para todos los nutricionistas y pacientes. Parte apagado.
- **Consume crédito de Railway:** se procesa todo lo que se confirme. Cada examen que pasa por Docling cuesta ~0,003 USD.
- **Rige desde la siguiente confirmación:** lo que ya estaba subido sigue esperando «Procesar».
- **Solo se cambia con SQL.** No hay endpoint para cambiarlo. La Web lo muestra con `GET /modo_automatico`, sin casilla.
- **En el log,** cada examen encolado así deja `Lector: examen <id> encolado por el modo automático.`

Consultar:

```sql
SELECT modo_automatico, fecha_actualizacion
  FROM examen_configuracion
 WHERE id_configuracion = 1;
```

Encender:

```sql
UPDATE examen_configuracion
   SET modo_automatico = true, id_nutricionista_actualizacion = NULL, fecha_actualizacion = CURRENT_TIMESTAMP
 WHERE id_configuracion = 1
RETURNING modo_automatico, fecha_actualizacion;
```

Apagar:

```sql
UPDATE examen_configuracion
   SET modo_automatico = false, id_nutricionista_actualizacion = NULL, fecha_actualizacion = CURRENT_TIMESTAMP
 WHERE id_configuracion = 1
RETURNING modo_automatico, fecha_actualizacion;
```

El detalle está en `C:\NutriLink\traspasos\nota_traspaso_paso7_api.md`, sección 5.
