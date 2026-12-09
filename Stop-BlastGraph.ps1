<#
.SYNOPSIS
    Safely stops the running BlastGraph Core local loopback server.
#>
$ErrorActionPreference = "Stop"

$RepoRoot = (Resolve-Path $PSScriptRoot).Path
$PidFile = Join-Path $RepoRoot ".blastgraph-core.pid"

if (-not (Test-Path $PidFile)) {
    Write-Output "BlastGraph Core is not running (no .blastgraph-core.pid found)."
    exit 0
}

$state = Get-Content -Raw $PidFile | ConvertFrom-Json
$targetPid = [int]$state.pid
$proc = Get-Process -Id $targetPid -ErrorAction SilentlyContinue

if ($proc) {
    Stop-Process -Id $targetPid -Force
    $proc.WaitForExit(3000) | Out-Null
    Write-Output "Stopped BlastGraph Core (PID $targetPid, port $($state.port))."
} else {
    Write-Output "Cleaned up stale PID file for PID $targetPid (process already exited)."
}

Remove-Item -Force $PidFile -ErrorAction SilentlyContinue
