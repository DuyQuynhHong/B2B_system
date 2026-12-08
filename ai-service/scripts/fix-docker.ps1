# Restart Docker Desktop and WSL 2, update WSL, wait for the engine, then start the AI smoke test.
# Runs as Administrator (Windows asks once). Does not delete any image, container or volume.
$ErrorActionPreference = 'Continue'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$out = Join-Path (Split-Path -Parent $here) '.local-run'
New-Item -ItemType Directory -Force -Path $out | Out-Null
Start-Transcript -Path (Join-Path $out 'fix-docker.log') -Force | Out-Null

function Step($text) { Write-Host "`n=== $text" -ForegroundColor Cyan }
function EngineReady {
  $job = Start-Job { docker info --format '{{.ServerVersion}}' 2>&1; "exit:$LASTEXITCODE" }
  if (-not (Wait-Job $job -Timeout 20)) { Stop-Job $job; Remove-Job $job -Force; return $false }
  $text = Receive-Job $job | Out-String
  Remove-Job $job -Force
  return $text -match 'exit:0'
}

Step 'Tat Docker Desktop'
Get-Process -Name 'Docker Desktop', 'com.docker.backend', 'com.docker.build', 'docker' -ErrorAction SilentlyContinue |
  Stop-Process -Force -ErrorAction SilentlyContinue
Start-Sleep -Seconds 5

Step 'Tat WSL'
wsl --shutdown
Start-Sleep -Seconds 5

Step 'Cap nhat WSL'
wsl --update
wsl --status
wsl -l -v

Step 'Mo lai Docker Desktop'
$desktop = Join-Path $env:ProgramFiles 'Docker\Docker\Docker Desktop.exe'
if (-not (Test-Path $desktop)) { Write-Host "Khong tim thay $desktop" -ForegroundColor Red }
else { Start-Process $desktop }

Step 'Doi Docker Engine (toi da 5 phut)'
$deadline = (Get-Date).AddMinutes(5)
$ready = $false
while ((Get-Date) -lt $deadline) {
  Start-Sleep -Seconds 10
  if (EngineReady) { $ready = $true; break }
  Write-Host '  ...van dang khoi dong'
}

if ($ready) {
  Write-Host "`nDocker da san sang." -ForegroundColor Green
  Stop-Transcript | Out-Null
  Start-Process -FilePath (Join-Path $here 'local-test.cmd')
} else {
  Write-Host "`nDocker van chua len sau 5 phut. Hay khoi dong lai may tinh roi bam dup file nay lan nua." -ForegroundColor Yellow
  Write-Host "Log: $out\fix-docker.log"
  Stop-Transcript | Out-Null
}
