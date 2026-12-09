<#
.SYNOPSIS
Crea (o quita) el acceso directo que abre el proceso del resumen del paciente al iniciar sesión en Windows
(Paso 3 de ../propuesta-resumen-paciente.md).

.DESCRIPTION
Deja «NutriLink resumen del paciente.lnk» en la carpeta Inicio del usuario (shell:startup). Al iniciar sesión,
Windows abre scripts\resumen_paciente.ps1 en una ventana de PowerShell minimizada, que se ve en la barra de
tareas, junto a la del worker de la GPU. El acceso usa -ExecutionPolicy Bypass solo para ese script.

No pide permisos de administrador ni cambia nada fuera de la carpeta Inicio del usuario.

.EXAMPLE
.\scripts\instalar_inicio_resumen_paciente.ps1

.EXAMPLE
.\scripts\instalar_inicio_resumen_paciente.ps1 -Quitar
#>
param(
    # Quita el acceso directo: el proceso deja de abrirse al iniciar sesión.
    [switch]$Quitar,
    # Dónde dejar el acceso. Por defecto, la carpeta Inicio del usuario; otra carpeta sirve para probar.
    [string]$Carpeta = [Environment]::GetFolderPath("Startup")
)

$ErrorActionPreference = "Stop"
$raiz = Split-Path -Parent $PSScriptRoot
$script = Join-Path $raiz "scripts\resumen_paciente.ps1"
$inicio = $Carpeta
$acceso = Join-Path $inicio "NutriLink resumen del paciente.lnk"

if ($Quitar) {
    if (Test-Path $acceso) {
        Remove-Item -LiteralPath $acceso
        Write-Host "Quitado: el resumen del paciente ya no se abre al iniciar sesión."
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
$lnk.Description = "NutriLink: resumen del paciente (toma los pedidos de la API y los resume con Ollama)"
$lnk.Save()
Write-Host "Listo: $acceso"
Write-Host "El resumen del paciente se abrirá minimizado la próxima vez que inicies sesión. Para quitarlo:"
Write-Host "  .\scripts\instalar_inicio_resumen_paciente.ps1 -Quitar"
