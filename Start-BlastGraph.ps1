<#
.SYNOPSIS
    One-click offline launcher for BlastGraph Core (Pyodide WASM Workbench).
.DESCRIPTION
    Verifies local Python, built production React + Pyodide + core wheel assets,
    checks loopback port availability and existing instances, launches the local
    loopback static server cleanly, and opens BlastGraph Core in the default browser.
#>
param(
    [int]$Port = 4173,
    [switch]$NoBrowser,
    [switch]$ForceRestart
)

$ErrorActionPreference = "Stop"

$RepoRoot = (Resolve-Path $PSScriptRoot).Path
$PidFile = Join-Path $RepoRoot ".blastgraph-core.pid"
$LogDir = Join-Path $RepoRoot ".blastgraph-core-runtime"
$WebDist = Join-Path $RepoRoot "web\dist"
if (-not (Test-Path (Join-Path $WebDist "index.html")) -and (Test-Path (Join-Path $RepoRoot "dist\index.html"))) {
    # Support pre-packaged offline bundle layout where web assets are adjacent
    $WebDist = Join-Path $RepoRoot "dist"
}
$ServeScript = Join-Path $RepoRoot "scripts\serve_static.py"

function Find-PythonExe {
    $venvPy = Join-Path $RepoRoot ".venv\Scripts\python.exe"
    if (Test-Path $venvPy) { return $venvPy }
    $cmd = Get-Command python -ErrorAction SilentlyContinue
    if ($cmd -and $cmd.Source -notlike "*WindowsApps*") { return $cmd.Source }
    $cmd3 = Get-Command python3 -ErrorAction SilentlyContinue
    if ($cmd3 -and $cmd3.Source -notlike "*WindowsApps*") { return $cmd3.Source }
    throw "No usable Python interpreter found. Expected '$venvPy' or Python 3.12+ on PATH."
}

function Test-PortInUse([int]$CheckPort) {
    $tcp = New-Object System.Net.Sockets.TcpClient
    try {
        $iar = $tcp.BeginConnect("127.0.0.1", $CheckPort, $null, $null)
        if ($iar.AsyncWaitHandle.WaitOne(250, $false)) {
            $tcp.EndConnect($iar)
            return $true
        }
        return $false
    } catch {
        return $false
    } finally {
        $tcp.Dispose()
    }
}

$PythonExe = Find-PythonExe

$RequiredFiles = @(
    @{ Path = $ServeScript; Label = "Offline static server script (scripts/serve_static.py)" },
    @{ Path = (Join-Path $WebDist "index.html"); Label = "Built frontend index.html (run 'cd web; npm run build')" },
    @{ Path = (Join-Path $WebDist "manifest.webmanifest"); Label = "PWA manifest.webmanifest" },
    @{ Path = (Join-Path $WebDist "sw.js"); Label = "PWA Service Worker (sw.js)" },
    @{ Path = (Join-Path $WebDist "pyodide\pyodide.asm.wasm"); Label = "Local Pyodide WASM runtime (run .\scripts\sync_web_assets.ps1)" },
    @{ Path = (Join-Path $WebDist "wheels\blastgraph_core-1.0.0-py3-none-any.whl"); Label = "Bundled blastgraph_core-1.0.0 wheel" }
)

foreach ($req in $RequiredFiles) {
    if (-not (Test-Path $req.Path)) {
        throw "Missing required offline asset: $($req.Label)`nExpected at: $($req.Path)"
    }
}

if (Test-Path $PidFile) {
    try {
        $existing = Get-Content -Raw $PidFile | ConvertFrom-Json
        $proc = Get-Process -Id ([int]$existing.pid) -ErrorAction SilentlyContinue
        if ($proc) {
            if ($ForceRestart) {
                Stop-Process -Id $proc.Id -Force
                Start-Sleep -Milliseconds 400
                Remove-Item -Force $PidFile -ErrorAction SilentlyContinue
            } elseif (Test-PortInUse ([int]$existing.port)) {
                $existingUrl = "http://127.0.0.1:$($existing.port)/"
                Write-Output "BlastGraph Core is already running (PID $($proc.Id)) at $existingUrl"
                if (-not $NoBrowser) { Start-Process $existingUrl }
                exit 0
            }
        } else {
            Remove-Item -Force $PidFile -ErrorAction SilentlyContinue
        }
    } catch {
        Remove-Item -Force $PidFile -ErrorAction SilentlyContinue
    }
}

if (Test-PortInUse $Port) {
    throw "Port 127.0.0.1:$Port is already in use by another process. Stop that process or re-run with -Port <alternate-port>."
}

New-Item -ItemType Directory -Force -Path $LogDir | Out-Null
$StdOutLog = Join-Path $LogDir "core-server.out.log"
$StdErrLog = Join-Path $LogDir "core-server.err.log"

$proc = Start-Process -FilePath $PythonExe `
    -ArgumentList @($ServeScript, "--host", "127.0.0.1", "--port", "$Port", "--root", $WebDist) `
    -WorkingDirectory $RepoRoot `
    -RedirectStandardOutput $StdOutLog `
    -RedirectStandardError $StdErrLog `
    -WindowStyle Hidden `
    -PassThru

$url = "http://127.0.0.1:$Port/"
$ready = $false
for ($i = 0; $i -lt 40; $i++) {
    Start-Sleep -Milliseconds 250
    if ($proc.HasExited) {
        $errText = if (Test-Path $StdErrLog) { Get-Content -Raw $StdErrLog } else { "" }
        throw "BlastGraph Core server exited prematurely (code $($proc.ExitCode)).`n$errText"
    }
    try {
        $resp = Invoke-WebRequest -UseBasicParsing -Uri "$url" -TimeoutSec 2
        if ($resp.StatusCode -eq 200) {
            $ready = $true
            break
        }
    } catch {
        # Wait for bind
    }
}

if (-not $ready) {
    Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue
    throw "Timed out waiting for BlastGraph Core to answer at $url."
}

$stateObj = [ordered]@{
    service    = "blastgraph-core"
    pid        = $proc.Id
    port       = $Port
    url        = $url
    web_dist   = $WebDist
    started_at = (Get-Date).ToUniversalTime().ToString("o")
}
$stateObj | ConvertTo-Json | Set-Content -Encoding UTF8 $PidFile

Write-Output "BlastGraph Core (Offline WASM + PWA) running at $url (PID $($proc.Id))"
Write-Output "Run '.\Stop-BlastGraph.ps1' to stop safely."

if (-not $NoBrowser) {
    Start-Process $url
}
