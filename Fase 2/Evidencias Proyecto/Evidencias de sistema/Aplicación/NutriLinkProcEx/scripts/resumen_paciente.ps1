<#
.SYNOPSIS
Abre el proceso del resumen del paciente (Paso 3 de ../propuesta-resumen-paciente.md) en esta ventana: toma
los pedidos de la API, los resume con Ollama y los devuelve hasta un Ctrl+C.

.DESCRIPTION
Corre `python -m resumen_paciente correr` con el .venv del repositorio, desde la carpeta del repositorio (ahí
lee el .env y escribe logs\resumen_paciente.log). Pregunta a la API cada 30 s; los turnos con los exámenes
los decide la API. Si Ollama todavía no está abierto (al iniciar sesión), espera sin tomar pedidos.

- Detenerlo: Ctrl+C en esta ventana, o cerrarla. Un Ctrl+C durante un resumen lo devuelve como
  error_interno; cerrar la ventana a mitad de un resumen deja el pedido en curso hasta que la base lo cierre.
- Si termina con un error (token, .env), la ventana queda abierta con el motivo.

Lo abre solo, al iniciar sesión, el acceso directo que crea scripts\instalar_inicio_resumen_paciente.ps1.

.EXAMPLE
.\scripts\resumen_paciente.ps1
#>
$raiz = Split-Path -Parent $PSScriptRoot
Set-Location $raiz
$Host.UI.RawUI.WindowTitle = "NutriLink - resumen del paciente"
# Que esta ventana muestre bien las tildes, la «·» y la «→» del registro (el archivo logs\resumen_paciente.log
# siempre queda bien): consola y Python en UTF-8, y la fuente Consolas, como en scripts\worker_gpu.ps1.
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false
$env:PYTHONIOENCODING = "utf-8"
try {
    Add-Type -Namespace NutriLink -Name Consola -ErrorAction Stop -MemberDefinition @'
[StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
public struct FuenteConsola {
    public uint cbSize; public uint nFont; public short X; public short Y;
    public int FontFamily; public int FontWeight;
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string FaceName;
}
[DllImport("kernel32.dll", SetLastError = true)] public static extern IntPtr GetStdHandle(int nStdHandle);
[DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
public static extern bool SetCurrentConsoleFontEx(IntPtr hConsoleOutput, bool bMaximumWindow, ref FuenteConsola info);
public static bool Usar(string nombre, short alto) {
    var info = new FuenteConsola();
    info.cbSize = (uint)Marshal.SizeOf(info);
    info.Y = alto; info.FontFamily = 54; info.FontWeight = 400; info.FaceName = nombre;
    return SetCurrentConsoleFontEx(GetStdHandle(-11), false, ref info);
}
'@
    [void][NutriLink.Consola]::Usar("Consolas", 16)
} catch {}
$python = Join-Path $raiz ".venv\Scripts\python.exe"
if (-not (Test-Path $python)) {
    Write-Host "No existe $python. Crea el entorno virtual (ver el README)."
    Read-Host "Enter para cerrar"
    exit 1
}

& $python -m resumen_paciente correr
$codigo = $LASTEXITCODE
if ($codigo -ne 0) {
    Write-Host ""
    Write-Host "El proceso del resumen del paciente terminó con código $codigo. El detalle está arriba y en logs\resumen_paciente.log."
    Read-Host "Enter para cerrar"
}
exit $codigo
