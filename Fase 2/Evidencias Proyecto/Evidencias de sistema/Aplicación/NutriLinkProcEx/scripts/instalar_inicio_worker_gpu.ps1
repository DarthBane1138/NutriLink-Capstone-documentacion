<#
.SYNOPSIS
Crea (o quita) el acceso directo que abre el worker de la GPU al iniciar sesión en Windows (Paso 10).

.DESCRIPTION
Deja «NutriLink worker GPU.lnk» en la carpeta Inicio del usuario (shell:startup). Al iniciar sesión,
Windows abre scripts\worker_gpu.ps1 en una ventana de PowerShell minimizada, que se ve en la barra de
tareas. El acceso usa -ExecutionPolicy Bypass solo para ese script.

No pide permisos de administrador ni cambia nada fuera de la carpeta Inicio del usuario.

.EXAMPLE
.\scripts\instalar_inicio_worker_gpu.ps1

.EXAMPLE
.\scripts\instalar_inicio_worker_gpu.ps1 -Quitar
#>
param(
    # Quita el acceso directo: el worker deja de abrirse al iniciar sesión.
    [switch]$Quitar,
    # Dónde dejar el acceso. Por defecto, la carpeta Inicio del usuario; otra carpeta sirve para probar.
    [string]$Carpeta = [Environment]::GetFolderPath("Startup")
)

$ErrorActionPreference = "Stop"
$raiz = Split-Path -Parent $PSScriptRoot
$script = Join-Path $raiz "scripts\worker_gpu.ps1"
$inicio = $Carpeta
$acceso = Join-Path $inicio "NutriLink worker GPU.lnk"

if ($Quitar) {
    if (Test-Path $acceso) {
        Remove-Item -LiteralPath $acceso
        Write-Host "Quitado: el worker ya no se abre al iniciar sesión."
    } else {
        Write-Host "No había acceso directo en $inicio."
    }
    return
}

if (-not (Test-Path $script)) { throw "No existe $script." }
$shell = New-Object -ComObject WScript.Shell
$lnk = $shell.CreateShortcut($acceso)
$lnk.TargetPath = Join-Path $env:SystemRoot "System32\WindowsPowerShell\v1.0\powershell.exe"
$lnk.Arguments = "-NoProfile -ExecutionPolicy Bypass -File `"$script`""
$lnk.WorkingDirectory = $raiz
$lnk.WindowStyle = 7  # minimizada
$lnk.Description = "NutriLink: worker de la GPU (relee los exámenes marcados requiere GPU)"
$lnk.Save()
Write-Host "Listo: $acceso"
Write-Host "El worker se abrirá minimizado la próxima vez que inicies sesión. Para quitarlo:"
Write-Host "  .\scripts\instalar_inicio_worker_gpu.ps1 -Quitar"
