# EntradasYa: levanta, detiene o revisa todo el sistema en tu PC (solo desarrollo).
#   iniciar.cmd  → .\entradasya-dev.ps1 iniciar
#   detener.cmd  → .\entradasya-dev.ps1 detener
#   estado.cmd   → .\entradasya-dev.ps1 estado
param([ValidateSet('iniciar', 'detener', 'estado')] [string]$Accion = 'estado')

$ErrorActionPreference = 'Stop'
$Raiz = Split-Path -Parent $PSScriptRoot
# Carpeta con los 8 repositorios entradasya-<servicio>. Por defecto, "repos" junto a este proyecto.
# Si los tienes en otra carpeta, define la variable de entorno REPOS_DIR con la ruta completa.
$Repos = if ($env:REPOS_DIR) { $env:REPOS_DIR } else { Join-Path (Split-Path -Parent $Raiz) 'repos' }
$PidsFile = Join-Path $PSScriptRoot '.pids'

# Dónde está Mailpit. Si lo guardaste en otra carpeta, cambia esta línea
# o define la variable de entorno MAILPIT_EXE.
$MailpitExe = if ($env:MAILPIT_EXE) { $env:MAILPIT_EXE } else { 'C:\mailpit\mailpit.exe' }

# Orden de arranque: primero lo que no depende de nadie.
$Componentes = @(
    @{ Nombre = 'mailpit';       Puerto = 8025; Carpeta = $null;                      Comando = "& '$MailpitExe'";                Salud = 'http://127.0.0.1:8025/' }
    @{ Nombre = 'auth';          Puerto = 3001; Carpeta = 'entradasya-auth';          Comando = 'npm start';                       Salud = 'http://127.0.0.1:3001/health' }
    @{ Nombre = 'events';        Puerto = 3002; Carpeta = 'entradasya-events';        Comando = '.\.venv\Scripts\python -m app.main'; Salud = 'http://127.0.0.1:3002/health' }
    @{ Nombre = 'payments';      Puerto = 3004; Carpeta = 'entradasya-payments';      Comando = 'go run .';                        Salud = 'http://127.0.0.1:3004/health' }
    @{ Nombre = 'tickets';       Puerto = 3005; Carpeta = 'entradasya-tickets';       Comando = '.\.venv\Scripts\python -m app.main'; Salud = 'http://127.0.0.1:3005/health' }
    @{ Nombre = 'notifications'; Puerto = 3006; Carpeta = 'entradasya-notifications'; Comando = 'npm start';                       Salud = 'http://127.0.0.1:3006/health' }
    @{ Nombre = 'orders';        Puerto = 3003; Carpeta = 'entradasya-orders';        Comando = 'npm start';                       Salud = 'http://127.0.0.1:3003/health' }
    @{ Nombre = 'checkin';       Puerto = 3007; Carpeta = 'entradasya-checkin';       Comando = 'go run .';                        Salud = 'http://127.0.0.1:3007/health' }
    @{ Nombre = 'web';           Puerto = 5173; Carpeta = 'entradasya-web';           Comando = 'npm run dev';                     Salud = 'http://localhost:5173/' }
)

function Get-PuertoPid([int]$Puerto) {
    $c = Get-NetTCPConnection -LocalPort $Puerto -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($c) { return [int]$c.OwningProcess }
    return $null
}

function Test-Salud([string]$Url) {
    try {
        $r = Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec 3
        return [int]$r.StatusCode
    } catch {
        if ($_.Exception.Response) { return [int]$_.Exception.Response.StatusCode }
        return 0
    }
}

function Show-Estado {
    Write-Host ''
    Write-Host ('{0,-15} {1,-7} {2}' -f 'Componente', 'Puerto', 'Estado')
    Write-Host ('{0,-15} {1,-7} {2}' -f '----------', '------', '------')
    foreach ($c in $Componentes) {
        $codigo = Test-Salud $c.Salud
        if ($codigo -eq 200) { $texto = 'OK'; $color = 'Green' }
        elseif ($codigo -eq 503) { $texto = 'responde, pero algo le falla (503: revisa su ventana)'; $color = 'Yellow' }
        elseif (Get-PuertoPid $c.Puerto) { $texto = "puerto ocupado, responde $codigo"; $color = 'Yellow' }
        else { $texto = 'apagado'; $color = 'Red' }
        Write-Host ('{0,-15} {1,-7} ' -f $c.Nombre, $c.Puerto) -NoNewline
        Write-Host $texto -ForegroundColor $color
    }
    Write-Host ''
}

function Start-Todo {
    if (-not (Test-Path $MailpitExe)) {
        Write-Host "No encuentro Mailpit en $MailpitExe. Cambia `$MailpitExe en este script." -ForegroundColor Yellow
    }
    $faltan = @($Componentes | Where-Object { $_.Carpeta -and -not (Test-Path (Join-Path $Repos $_.Carpeta)) } | ForEach-Object { $_.Carpeta })
    if ($faltan.Count) {
        Write-Host "Faltan repositorios en ${Repos}: $($faltan -join ', '). Mira cómo clonarlos en dev\README.md." -ForegroundColor Red
        return
    }
    # Go y otros programas pueden haberse instalado después de abrir esta terminal.
    $env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User')

    $abiertos = @()
    foreach ($c in $Componentes) {
        if (Get-PuertoPid $c.Puerto) {
            Write-Host ("{0,-15} ya está corriendo en el puerto {1}: no se abre otra vez" -f $c.Nombre, $c.Puerto) -ForegroundColor DarkGray
            continue
        }
        if ($c.Nombre -eq 'mailpit' -and -not (Test-Path $MailpitExe)) { continue }
        $dir = if ($c.Carpeta) { Join-Path $Repos $c.Carpeta } else { $PSScriptRoot }
        $titulo = "EntradasYa - $($c.Nombre) ($($c.Puerto))"
        # -NoExit: si el servicio falla, la ventana queda abierta y se puede leer el error.
        $script = "`$Host.UI.RawUI.WindowTitle = '$titulo'; Set-Location -LiteralPath '$dir'; $($c.Comando)"
        $p = Start-Process powershell -PassThru -ArgumentList @('-NoExit', '-ExecutionPolicy', 'Bypass', '-Command', $script)
        $abiertos += "$($c.Nombre)=$($p.Id)"
        Write-Host ("{0,-15} abierto (ventana `"{1}`")" -f $c.Nombre, $titulo)
        # Pausa corta para que los servicios no compitan al arrancar.
        Start-Sleep -Milliseconds 400
    }
    if ($abiertos.Count) { Add-Content -Path $PidsFile -Value $abiertos }

    # Esperar a que respondan (go run compila la primera vez y puede tardar).
    Write-Host ''
    Write-Host 'Esperando a que todos respondan (máximo 60 s)...'
    $limite = (Get-Date).AddSeconds(60)
    do {
        $pendientes = @($Componentes | Where-Object { (Test-Salud $_.Salud) -ne 200 })
        if ($pendientes.Count -eq 0) { break }
        Start-Sleep -Seconds 2
    } while ((Get-Date) -lt $limite)

    Show-Estado
    if ($pendientes.Count -eq 0) {
        Write-Host 'Todo listo:' -ForegroundColor Green
        Write-Host '  Web:     http://localhost:5173'
        Write-Host '  Correos: http://localhost:8025'
    } else {
        Write-Host 'Algunos no respondieron. Mira la ventana de cada uno para ver el error.' -ForegroundColor Yellow
    }
}

function Stop-Todo {
    # 1) Las ventanas que abrió iniciar.cmd, con todo lo que corre dentro (/T = árbol de procesos).
    if (Test-Path $PidsFile) {
        foreach ($linea in Get-Content $PidsFile) {
            $nombre, $id = $linea -split '='
            if (Get-Process -Id $id -ErrorAction SilentlyContinue) {
                & taskkill.exe /T /F /PID $id *> $null
                Write-Host ("{0,-15} cerrado" -f $nombre)
            }
        }
        Remove-Item $PidsFile -Force
    }
    # 2) Lo que siga escuchando en los puertos (por ejemplo, abierto a mano en otra terminal).
    foreach ($c in $Componentes) {
        $id = Get-PuertoPid $c.Puerto
        if ($id) {
            & taskkill.exe /T /F /PID $id *> $null
            Write-Host ("{0,-15} detenido (puerto {1})" -f $c.Nombre, $c.Puerto)
        }
    }
    Show-Estado
}

switch ($Accion) {
    'iniciar' { Start-Todo }
    'detener' { Stop-Todo }
    'estado'  { Show-Estado }
}
