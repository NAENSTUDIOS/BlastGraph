$ErrorActionPreference = "Stop"

$RepoRoot = Resolve-Path (Join-Path $PSScriptRoot "..")
$DistWheel = Join-Path $RepoRoot "dist\blastgraph_core-1.0.0-py3-none-any.whl"
$WebPublic = Join-Path $RepoRoot "web\public"
$WheelDestDir = Join-Path $WebPublic "wheels"
$ScenarioDestDir = Join-Path $WebPublic "scenarios"
$PyodideSrcDir = Join-Path $RepoRoot "web\node_modules\pyodide"
$PyodideDestDir = Join-Path $WebPublic "pyodide"

if (-not (Test-Path $DistWheel)) {
    throw "Wheel not found at $DistWheel. Build the wheel first with pip wheel."
}

New-Item -ItemType Directory -Force -Path $WheelDestDir | Out-Null
New-Item -ItemType Directory -Force -Path $ScenarioDestDir | Out-Null
New-Item -ItemType Directory -Force -Path $PyodideDestDir | Out-Null

Copy-Item -Force $DistWheel (Join-Path $WheelDestDir "blastgraph_core-1.0.0-py3-none-any.whl")
Copy-Item -Force (Join-Path $RepoRoot "fixtures\*.json") $ScenarioDestDir

if (Test-Path $PyodideSrcDir) {
    $pyodideFiles = @(
        "pyodide.js",
        "pyodide.mjs",
        "pyodide.asm.js",
        "pyodide.asm.wasm",
        "python_stdlib.zip",
        "pyodide-lock.json",
        "package.json"
    )
    foreach ($pf in $pyodideFiles) {
        $src = Join-Path $PyodideSrcDir $pf
        if (Test-Path $src) {
            Copy-Item -Force $src (Join-Path $PyodideDestDir $pf)
        }
    }
    Write-Output "Synced wheel, scenarios, and local Pyodide runtime to web/public/."
} else {
    Write-Output "Synced wheel and scenarios to web/public/. (Run npm install first for Pyodide runtime assets.)"
}
