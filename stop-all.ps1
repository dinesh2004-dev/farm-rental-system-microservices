$ErrorActionPreference = "SilentlyContinue"
$RootDir = $PSScriptRoot
$PidsFile = Join-Path $RootDir "logs\service-pids.json"

if (-not (Test-Path $PidsFile)) {
    Write-Host "No running service PID file found at $PidsFile." -ForegroundColor Yellow
    exit 0
}

$entries = Get-Content -Raw $PidsFile | ConvertFrom-Json
foreach ($entry in $entries) {
    $proc = Get-Process -Id $entry.Pid -ErrorAction SilentlyContinue
    if ($proc -and -not $proc.HasExited) {
        Stop-Process -Id $entry.Pid -Force -ErrorAction SilentlyContinue
        Write-Host "Stopped $($entry.Name) (PID $($entry.Pid), port $($entry.Port))" -ForegroundColor Green
    }
    else {
        Write-Host "$($entry.Name) (PID $($entry.Pid)) was already stopped." -ForegroundColor DarkGray
    }
}

Remove-Item $PidsFile -Force -ErrorAction SilentlyContinue
Write-Host "All tracked services stopped." -ForegroundColor Cyan

