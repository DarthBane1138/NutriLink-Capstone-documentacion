<#
.SYNOPSIS
Abre el worker de la GPU (pasos 10 y 12.4) en esta ventana: atiende las colas de la GPU y del resumen
hasta un Ctrl+C.

.DESCRIPTION
Corre `python -m worker_gpu correr` con el .venv del repositorio, desde la carpeta del repositorio
(ahí lee el .env y escribe logs\worker_gpu.log). Primero las relecturas y, si Ollama está abierto con
el modelo, los resúmenes. Mientras está abierto, Windows no se suspende por inactividad; la pantalla sí
se apaga.

- Detenerlo: Ctrl+C en esta ventana. El primero termina el trabajo en curso y cierra; el segundo lo
  corta y lo devuelve a la cola. Cerrar la ventana también lo detiene, pero un trabajo a medias espera
  a que la API libere la toma (15 min una relectura, 5 min un resumen).
- Si termina con un error (token, GPU), la ventana queda abierta con el motivo.

Lo abre solo, al iniciar sesión, el acceso directo que crea scripts\instalar_inicio_worker_gpu.ps1.

.EXAMPLE
.\scripts\worker_gpu.ps1
#>
$raiz = Split-Path -Parent $PSScriptRoot
Set-Location $raiz
$Host.UI.RawUI.WindowTitle = "NutriLink - worker de la GPU"
# Que esta ventana muestre bien las tildes y la «·» del registro (el archivo logs\worker_gpu.log siempre
# queda bien): consola y Python en UTF-8, y la fuente Consolas. Con Windows en UTF-8 (página 65001), la
# fuente por defecto de una consola abierta desde un acceso directo es la de mapa de bits, que dibuja
# mal esos caracteres. Solo cambia esta ventana; si no se puede (Windows Terminal), se sigue igual.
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

& $python -m worker_gpu correr
$codigo = $LASTEXITCODE
if ($codigo -ne 0) {
    Write-Host ""
    Write-Host "El worker terminó con código $codigo. El detalle está arriba y en logs\worker_gpu.log."
    Read-Host "Enter para cerrar"
}
exit $codigo
