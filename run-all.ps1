param(
    [switch]$SkipBuild,
    [switch]$Clean,
    [switch]$Detached
)

$ErrorActionPreference = "Stop"
$RootDir = $PSScriptRoot
$LogsDir = Join-Path $RootDir "logs"
$PidsFile = Join-Path $LogsDir "service-pids.json"

$Services = @(
    @{ Name = "eureka-server";     Port = 8761; Jar = "eureka-server\target\eureka-server-0.0.1-SNAPSHOT.jar" },
    @{ Name = "user-service";      Port = 8080; Jar = "user-service\target\user-service-0.0.1-SNAPSHOT.jar" },
    @{ Name = "equipment-service"; Port = 8081; Jar = "equipment-service\target\equipment-service-0.0.1-SNAPSHOT.jar" },
    @{ Name = "payment-service";   Port = 8082; Jar = "payment-service\target\payment-service-0.0.1-SNAPSHOT.jar" },
    @{ Name = "booking-service";   Port = 8083; Jar = "booking-service\target\booking-service-0.0.1-SNAPSHOT.jar" },
    @{ Name = "maps-service";      Port = 8090; Jar = "maps-service\target\maps-service-0.0.1-SNAPSHOT.jar" },
    @{ Name = "api-gateway";       Port = 8088; Jar = "api-gateway\target\api-gateway-0.0.1-SNAPSHOT.jar" }
)

function Invoke-MavenBuild {
    $goals = @("install", "-DskipTests")
    if ($Clean) {
        $goals = @("clean") + $goals
    }

    $mvnw = Join-Path $RootDir "mvnw.cmd"
    if (Test-Path $mvnw) {
        Write-Host "Building all modules using root Maven wrapper (mvnw.cmd $($goals -join ' '))..." -ForegroundColor Cyan
        & $mvnw @goals
        if ($LASTEXITCODE -eq 0) { return }

        if (Get-Command "mvn" -ErrorAction SilentlyContinue) {
            Write-Warning "mvnw.cmd failed (exit code $LASTEXITCODE); falling back to system 'mvn'..."
            & mvn @goals
            if ($LASTEXITCODE -eq 0) { return }
        }
        throw "Maven build failed with exit code $LASTEXITCODE."
    }
    elseif (Get-Command "mvn" -ErrorAction SilentlyContinue) {
        Write-Host "Building all modules using system Maven (mvn $($goals -join ' '))..." -ForegroundColor Cyan
        & mvn @goals
        if ($LASTEXITCODE -ne 0) {
            throw "Maven build failed with exit code $LASTEXITCODE."
        }
    }
    else {
        throw "Neither mvnw.cmd nor system 'mvn' was found."
    }
}

function Test-PortOpen {
    param([int]$Port)
    $client = New-Object System.Net.Sockets.TcpClient
    try {
        $async = $client.BeginConnect("127.0.0.1", $Port, $null, $null)
        $wait = $async.AsyncWaitHandle.WaitOne(300, $false)
        if ($wait -and $client.Connected) {
            $client.EndConnect($async)
            return $true
        }
        return $false
    }
    catch {
        return $false
    }
    finally {
        $client.Close()
    }
}

function Stop-LaunchedServices {
    param([array]$Launched)
    if (-not $Launched -or $Launched.Count -eq 0) { return }
    Write-Host "`nStopping all launched services..." -ForegroundColor Yellow
    foreach ($entry in $Launched) {
        try {
            $proc = Get-Process -Id $entry.Pid -ErrorAction SilentlyContinue
            if ($proc -and -not $proc.HasExited) {
                Stop-Process -Id $entry.Pid -Force -ErrorAction SilentlyContinue
                Write-Host "  Stopped $($entry.Name) (PID $($entry.Pid))"
            }
        }
        catch { }
    }
    if (Test-Path $PidsFile) {
        Remove-Item $PidsFile -Force -ErrorAction SilentlyContinue
    }
}

Push-Location $RootDir
try {
    if (-not (Get-Command "java" -ErrorAction SilentlyContinue)) {
        throw "'java' command not found in PATH. Please install Java 17+ and ensure it is on PATH."
    }

    if (-not $SkipBuild) {
        Invoke-MavenBuild
    }

    New-Item -ItemType Directory -Path $LogsDir -Force | Out-Null

    foreach ($svc in $Services) {
        $jarFull = Join-Path $RootDir $svc.Jar
        if (-not (Test-Path $jarFull)) {
            throw "Missing JAR for $($svc.Name): $jarFull. Run without -SkipBuild first."
        }
        if (Test-PortOpen -Port $svc.Port) {
            throw "Port $($svc.Port) ($($svc.Name)) is already in use. Stop existing services first (e.g. .\stop-all.cmd)."
        }
    }

    $launched = @()

    function Start-ServiceProcess {
        param($Svc)
        $jarFull = Join-Path $RootDir $Svc.Jar
        $svcDir  = Join-Path $RootDir $Svc.Name
        $outLog  = Join-Path $LogsDir "$($Svc.Name).log"
        $errLog  = Join-Path $LogsDir "$($Svc.Name).err.log"

        $proc = Start-Process -FilePath "java" `
            -ArgumentList "-jar", $jarFull `
            -WorkingDirectory $svcDir `
            -RedirectStandardOutput $outLog `
            -RedirectStandardError $errLog `
            -NoNewWindow `
            -PassThru
        $null = $proc.Handle

        return [PSCustomObject]@{
            Name    = $Svc.Name
            Port    = $Svc.Port
            Pid     = $proc.Id
            Process = $proc
            OutLog  = $outLog
            ErrLog  = $errLog
            ReportedExit = $false
        }
    }

    # 1. Start Eureka Server first and wait until port 8761 is listening
    $eureka = $Services[0]
    Write-Host "Starting $($eureka.Name) on port $($eureka.Port)..." -ForegroundColor Green
    $eurekaProc = Start-ServiceProcess -Svc $eureka
    $launched += $eurekaProc

    $deadline = (Get-Date).AddSeconds(60)
    while ((Get-Date) -lt $deadline) {
        if ($eurekaProc.Process.HasExited) {
            $eurekaProc.Process.WaitForExit()
            Write-Host "eureka-server exited unexpectedly (code $($eurekaProc.Process.ExitCode)). Check $($eurekaProc.OutLog)" -ForegroundColor Red
            Stop-LaunchedServices -Launched $launched
            exit 1
        }
        if (Test-PortOpen -Port $eureka.Port) {
            break
        }
        Start-Sleep -Milliseconds 500
    }

    if (-not (Test-PortOpen -Port $eureka.Port)) {
        Write-Warning "eureka-server did not open port $($eureka.Port) within 60s; continuing anyway..."
    }
    else {
        Write-Host "eureka-server is up on http://localhost:$($eureka.Port)" -ForegroundColor Green
    }

    # 2. Start all remaining microservices
    foreach ($svc in $Services[1..($Services.Count - 1)]) {
        Write-Host "Starting $($svc.Name) on port $($svc.Port)..." -ForegroundColor Green
        $launched += Start-ServiceProcess -Svc $svc
    }

    $launched | Select-Object Name, Port, Pid, OutLog, ErrLog | ConvertTo-Json | Set-Content -Path $PidsFile -Encoding UTF8

    Write-Host "`nAll services launched:" -ForegroundColor Cyan
    $launched | Select-Object Name, Port, Pid, OutLog | Format-Table -AutoSize

    if ($Detached) {
        Write-Host "Running in detached mode. Use .\stop-all.cmd to stop all services." -ForegroundColor Yellow
        return
    }

    Write-Host "Press Ctrl+C to stop all services (or run .\stop-all.cmd from another terminal)." -ForegroundColor Yellow
    try {
        while ($true) {
            foreach ($entry in $launched) {
                if (-not $entry.ReportedExit -and $entry.Process.HasExited) {
                    $entry.Process.WaitForExit()
                    $entry.ReportedExit = $true
                    Write-Host "[WARN] $($entry.Name) (PID $($entry.Pid)) exited with code $($entry.Process.ExitCode). Check $($entry.OutLog) / $($entry.ErrLog)" -ForegroundColor Red
                }
            }
            Start-Sleep -Seconds 2
        }
    }
    finally {
        Stop-LaunchedServices -Launched $launched
    }
}
finally {
    Pop-Location
}
