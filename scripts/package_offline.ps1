<#
.SYNOPSIS
    Creates a self-contained offline Windows distribution bundle (.zip) for BlastGraph Core.
#>
param(
    [string]$OutDir = "dist\release\BlastGraph-Core-v1.0.0-offline-win",
    [switch]$RebuildWheel
)

$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"
$RepoRoot = (Resolve-Path $PSScriptRoot\..).Path
Push-Location $RepoRoot
try {

$PythonExe = Join-Path $RepoRoot ".venv\Scripts\python.exe"
if (-not (Test-Path $PythonExe)) {
    throw "Virtual environment Python not found at $PythonExe."
}

$WebDist = Join-Path $RepoRoot "web\dist"
if (-not (Test-Path (Join-Path $WebDist "index.html"))) {
    throw "Built frontend not found at $WebDist. Run 'cd web; npm run build' first."
}

$CanonWheel = Join-Path $RepoRoot "dist\blastgraph_core-1.0.0-py3-none-any.whl"
if ($RebuildWheel -or -not (Test-Path $CanonWheel)) {
    & $PythonExe -m pip wheel --no-deps --no-build-isolation --wheel-dir dist .
    if ($LASTEXITCODE -ne 0) { throw "Failed to build blastgraph-core wheel." }
}

$StageRoot = Join-Path $RepoRoot $OutDir
if (Test-Path $StageRoot) { Remove-Item -Recurse -Force $StageRoot }
New-Item -ItemType Directory -Force -Path $StageRoot | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $StageRoot "wheelhouse") | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $StageRoot "scripts") | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $StageRoot "fixtures") | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $StageRoot "docs") | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $StageRoot "web") | Out-Null

Copy-Item -Force (Join-Path $RepoRoot "dist\blastgraph_core-1.0.0-py3-none-any.whl") (Join-Path $StageRoot "wheelhouse\")
$OptionalWheel = Get-ChildItem -Path (Join-Path $RepoRoot "dist") -Filter "rfc8785-*.whl" -ErrorAction SilentlyContinue
if ($OptionalWheel) {
    Copy-Item -Force $OptionalWheel.FullName (Join-Path $StageRoot "wheelhouse\")
}

Copy-Item -Recurse -Force $WebDist (Join-Path $StageRoot "web\dist")
Copy-Item -Force (Join-Path $RepoRoot "fixtures\*.json") (Join-Path $StageRoot "fixtures\")
Copy-Item -Force (Join-Path $RepoRoot "scripts\serve_static.py") (Join-Path $StageRoot "scripts\")
Copy-Item -Force (Join-Path $RepoRoot "Start-BlastGraph.ps1") $StageRoot
Copy-Item -Force (Join-Path $RepoRoot "Stop-BlastGraph.ps1") $StageRoot
Copy-Item -Force (Join-Path $RepoRoot "README.md") $StageRoot
Copy-Item -Force (Join-Path $RepoRoot "SECURITY.md") $StageRoot
Copy-Item -Force (Join-Path $RepoRoot "CHANGELOG.md") $StageRoot
Copy-Item -Recurse -Force (Join-Path $RepoRoot "docs\*") (Join-Path $StageRoot "docs\")

$ZipPath = "$StageRoot.zip"
if (Test-Path $ZipPath) { Remove-Item -Force $ZipPath }
Add-Type -AssemblyName System.IO.Compression.FileSystem
[System.IO.Compression.ZipFile]::CreateFromDirectory($StageRoot, $ZipPath, [System.IO.Compression.CompressionLevel]::Optimal, $false)

$Hash = (Get-FileHash -Algorithm SHA256 $ZipPath).Hash.ToLowerInvariant()
Set-Content -Encoding UTF8 -Path "$ZipPath.sha256" -Value "$Hash  $(Split-Path -Leaf $ZipPath)"

Write-Output "Packaged offline bundle: $ZipPath"
Write-Output "SHA-256: $Hash"
} finally {
    Pop-Location
}
