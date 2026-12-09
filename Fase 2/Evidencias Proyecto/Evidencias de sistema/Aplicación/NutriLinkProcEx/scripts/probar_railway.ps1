<#
.SYNOPSIS
Prueba el Procesador desplegado en Railway con exámenes reales de R2 (Paso 6).

.DESCRIPTION
Inicia sesión en la API de producción como nutricionista, pide la URL de descarga de cada examen
(/solicitar_descarga solo firma una URL: no cambia nada en la base) y se la manda al Procesador de
Railway, como lo hará la API desde el Paso 7. Muestra el resultado y el tiempo de cada examen, y
guarda el Markdown en salida\railway\ (no se versiona).

Nunca muestra la clave del Procesador, la contraseña, el token ni la URL firmada. La clave se lee
de PROCESADOR_API_KEY en el .env local, que es la misma que tiene el servicio en Railway.

.EXAMPLE
.\scripts\probar_railway.ps1

.EXAMPLE
.\scripts\probar_railway.ps1 -Examenes 91918b84-182c-4102-8685-3d65b4181cfd
#>
param(
    # Por defecto, los dos exámenes de prueba del paciente 48: un PDF tipo A y un PNG (ruta Docling).
    [string[]]$Examenes = @("91918b84-182c-4102-8685-3d65b4181cfd", "f885644a-0f6e-4a92-b08d-061802a1836c"),
    [int]$Paciente = 48,
    [string]$Api = "https://nutrilinkapi-production.up.railway.app/api_nutrilink",
    [string]$Procesador = "https://nutrilink-procesador-production.up.railway.app"
)

$ErrorActionPreference = "Stop"
$raiz = Split-Path -Parent $PSScriptRoot
$utf8 = New-Object System.Text.UTF8Encoding $false
# Lo mismo que la API: espera hasta 120 s al Procesador. Aquí se espera más, para medir aunque se pase.
$TOPE_API_S = 120

function Leer-Clave {
    $archivo = Join-Path $raiz ".env"
    if (-not (Test-Path $archivo)) { throw "No existe $archivo. Copia .env.example y completa PROCESADOR_API_KEY." }
    foreach ($linea in Get-Content $archivo -Encoding UTF8) {
        if ($linea -match '^\s*PROCESADOR_API_KEY\s*=\s*(.*)$') {
            $clave = $Matches[1].Trim().Trim('"').Trim("'")
            if ($clave) { return $clave }
        }
    }
    throw "PROCESADOR_API_KEY está vacía en $archivo."
}

function Enviar-Json([string]$Metodo, [string]$Url, $Cuerpo = $null, [hashtable]$Cabeceras = @{}, [int]$Timeout = 60) {
    <# Devuelve @{ Estado; Json }, con Estado 0 si no hubo respuesta (red o tiempo agotado).
       El cuerpo va en UTF-8 y la respuesta se lee como UTF-8: en PowerShell 5.1, Invoke-WebRequest
       decodifica mal un JSON sin charset y las tildes del Markdown se pierden. #>
    $parametros = @{ Uri = $Url; Method = $Metodo; Headers = $Cabeceras; UseBasicParsing = $true; TimeoutSec = $Timeout }
    if ($null -ne $Cuerpo) {
        $parametros.Body = $utf8.GetBytes(($Cuerpo | ConvertTo-Json -Compress))
        $parametros.ContentType = "application/json; charset=utf-8"
    }
    try {
        $respuesta = Invoke-WebRequest @parametros
        $estado = [int]$respuesta.StatusCode
        $texto = $utf8.GetString($respuesta.RawContentStream.ToArray())
    } catch {
        # Sin el mensaje de la excepción: algunas incluyen la dirección pedida.
        $http = $_.Exception.Response
        if ($null -eq $http) { return @{ Estado = 0; Json = $null } }
        $estado = [int]$http.StatusCode
        $texto = $_.ErrorDetails.Message
        if (-not $texto -and $http.PSObject.Methods.Name -contains "GetResponseStream") {
            try { $texto = (New-Object System.IO.StreamReader($http.GetResponseStream(), $utf8)).ReadToEnd() } catch { $texto = "" }
        }
    }
    $json = $null
    if ($texto) { try { $json = $texto | ConvertFrom-Json } catch { } }
    return @{ Estado = $estado; Json = $json }
}

function Es-RespuestaDelProxy($r) {
    # Un 502 o un 503 sin el formato de error del Procesador viene de Railway (por ejemplo, al despertar).
    return ($r.Estado -in 0, 502, 503) -and -not ($r.Json -and $r.Json.error)
}

function Main {
    Write-Host "Procesador: $Procesador"
    Write-Host "API:        $Api"
    $clave = Leer-Clave

    $correo = Read-Host "Correo de nutricionista"
    $segura = Read-Host "Contraseña" -AsSecureString
    $bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($segura)
    try { $contrasena = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr) }
    finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr) }
    $login = Enviar-Json POST "$Api/nutricionista/login" @{ correo = $correo; contrasena = $contrasena }
    $contrasena = $null
    if ($login.Estado -ne 200 -or -not $login.Json.token) {
        throw "No se pudo iniciar sesión en la API (HTTP $($login.Estado)): $($login.Json.mensaje)"
    }
    $sesion = @{ Authorization = "Bearer $($login.Json.token)" }
    Write-Host "Sesión iniciada en la API.`n"

    # Despertar: si el servicio dormía, esta es la espera del arranque en frío.
    $reloj = [Diagnostics.Stopwatch]::StartNew()
    for ($intento = 1; $intento -le 3; $intento++) {
        $salud = Enviar-Json GET "$Procesador/salud" -Timeout 180
        if (-not (Es-RespuestaDelProxy $salud)) { break }
        Write-Host ("  /salud respondió HTTP {0} (intento {1}); se reintenta en 15 s, como la API" -f $salud.Estado, $intento)
        Start-Sleep -Seconds 15
    }
    Write-Host ("Despertar: /salud respondió HTTP {0} en {1:N1} s`n" -f $salud.Estado, $reloj.Elapsed.TotalSeconds)

    $carpeta = Join-Path $raiz "salida\railway"
    New-Item -ItemType Directory -Force $carpeta | Out-Null
    foreach ($uuid in $Examenes) {
        $corto = $uuid.Substring(0, 8)
        $descarga = Enviar-Json GET "$Api/examen/solicitar_descarga/$Paciente/$uuid" -Cabeceras $sesion
        if ($descarga.Estado -ne 200) {
            Write-Host "${corto}: la API no entregó la URL (HTTP $($descarga.Estado)): $($descarga.Json.mensaje)"
            continue
        }
        $cuerpo = @{ url = $descarga.Json.descarga.url; mime = $descarga.Json.descarga.tipo_mime }

        $reloj = [Diagnostics.Stopwatch]::StartNew()
        $r = Enviar-Json POST "$Procesador/procesar" $cuerpo @{ "X-API-Key" = $clave } 300
        if (Es-RespuestaDelProxy $r) {
            Write-Host "${corto}: HTTP $($r.Estado) sin respuesta del Procesador; se reintenta en 15 s, como la API"
            Start-Sleep -Seconds 15
            $reloj = [Diagnostics.Stopwatch]::StartNew()
            $r = Enviar-Json POST "$Procesador/procesar" $cuerpo @{ "X-API-Key" = $clave } 300
        }
        $segundos = $reloj.Elapsed.TotalSeconds
        $sobre = if ($segundos -gt $TOPE_API_S) { "  <- pasa de los $TOPE_API_S s de la API" } else { "" }

        Write-Host ("{0} ({1}): HTTP {2} en {3:N1} s{4}" -f $corto, $descarga.Json.descarga.tipo_mime, $r.Estado, $segundos, $sobre)
        if ($r.Estado -eq 200 -and $r.Json.markdown) {
            $j = $r.Json
            Write-Host ("  {0} · tipo {1} · {2} · calidad {3} · aviso {4} · {5}" -f $j.resultado, $j.tipo_documento, $j.ruta, $j.calidad, $j.aviso_calidad, $j.motor)
            $destino = Join-Path $carpeta "$corto.md"
            [IO.File]::WriteAllText($destino, $j.markdown, $utf8)
            Write-Host ("  Markdown: {0} caracteres -> {1}" -f $j.markdown.Length, $destino)
        } elseif ($r.Estado -eq 200) {
            Write-Host ("  {0} · {1}: {2}" -f $r.Json.resultado, $r.Json.motivo.codigo, $r.Json.motivo.mensaje)
        } elseif ($r.Json -and $r.Json.error) {
            Write-Host ("  error {0} (reintentable: {1}): {2}" -f $r.Json.error.codigo, $r.Json.error.reintentable, $r.Json.error.mensaje)
        } else {
            Write-Host "  sin respuesta del Procesador (red, tiempo agotado o proxy de Railway)"
        }
    }
}

# Al cargarlo con ". .\scripts\probar_railway.ps1" solo define las funciones (para probarlas).
if ($MyInvocation.InvocationName -ne ".") { Main }
