# TechDriver - Watchdog de encaminhamento de porta (Gate 7, Parte 6)
#
# Achado real (2026-09-11): depois de "wsl --shutdown" (o que tambem acontece
# num reboot real do Windows), os containers do docker-compose voltam
# sozinhos e reportam "healthy" no healthcheck INTERNO (roda dentro do
# container, onde localhost sempre funciona) - mas o encaminhamento de porta
# Windows -> WSL2 pra HTTP (3001 backend, 3000 frontend) pode ficar travado
# mesmo assim, e so um "docker compose restart <servico>" resolve. Um
# healthcheck do Docker NUNCA detecta isso (ele testa de dentro do
# container). Este script testa do lado de fora (Windows) e reinicia so o
# que estiver realmente inacessivel.
#
# Uso manual:
#   powershell -File scripts\watchdog\host-port-watchdog.ps1
#
# Uso automatico (rodar 1x no boot do Windows):
#   schtasks /create /tn "TechDriver Watchdog" /tr "powershell -File \"<repo>\scripts\watchdog\host-port-watchdog.ps1\"" /sc onstart /delay 0002:00 /ru "%USERNAME%"
#   (remover depois: schtasks /delete /tn "TechDriver Watchdog" /f)

param(
  [string]$ProjectDir = (Resolve-Path "$PSScriptRoot\..\..").Path,
  [int]$TimeoutSec = 5
)

$ErrorActionPreference = 'Continue'
$logFile = Join-Path $ProjectDir 'scripts\watchdog\watchdog.log'

function Write-Log($msg) {
  $line = "[$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')] $msg"
  Write-Host $line
  Add-Content -Path $logFile -Value $line
}

$checks = @(
  @{ Service = 'backend';  Url = 'http://127.0.0.1:3001/api/v1/health/live' },
  @{ Service = 'frontend'; Url = 'http://127.0.0.1:3000/' }
)

$unhealthy = @()
foreach ($c in $checks) {
  try {
    $r = Invoke-WebRequest -Uri $c.Url -TimeoutSec $TimeoutSec -UseBasicParsing -ErrorAction Stop
    if ($r.StatusCode -ge 200 -and $r.StatusCode -lt 500) {
      Write-Log "OK   $($c.Service) - $($c.Url) -> $($r.StatusCode)"
      continue
    }
    Write-Log "FAIL $($c.Service) - $($c.Url) -> status $($r.StatusCode)"
    $unhealthy += $c.Service
  } catch {
    Write-Log "FAIL $($c.Service) - $($c.Url) -> $($_.Exception.Message)"
    $unhealthy += $c.Service
  }
}

if ($unhealthy.Count -eq 0) {
  Write-Log "Tudo acessivel do host - nada a fazer."
  exit 0
}

Write-Log "Reiniciando servicos inacessiveis do host (containers saudaveis por dentro, porta travada por fora): $($unhealthy -join ', ')"
Push-Location $ProjectDir
try {
  & docker compose restart @unhealthy 2>&1 | ForEach-Object { Write-Log $_ }
} finally {
  Pop-Location
}
Write-Log "Restart concluido."
