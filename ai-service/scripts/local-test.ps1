# Start the AI service locally, wait for the knowledge index, then run the end-to-end smoke test.
# Output goes to ai-service/.local-run/ so it can be reviewed afterwards. Nothing is committed.
$ErrorActionPreference = 'Continue'
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
$OutputEncoding = [Text.UTF8Encoding]::new($false)
$service = Split-Path -Parent $PSScriptRoot
$out = Join-Path $service '.local-run'
New-Item -ItemType Directory -Force -Path $out | Out-Null
$log = Join-Path $out 'local-test.log'
Start-Transcript -Path $log -Force | Out-Null
Set-Location $service

function Step($text) { Write-Host "`n=== $text" -ForegroundColor Cyan }

try {
  Step 'Kiem tra Docker'
  $probe = Start-Job { docker version --format '{{.Server.Version}}' 2>&1; "exit:$LASTEXITCODE" }
  if (-not (Wait-Job $probe -Timeout 30)) {
    Stop-Job $probe
    throw 'Docker khong tra loi sau 30 giay. Mo Docker Desktop, doi hien Engine running roi chay lai.'
  }
  $answer = Receive-Job $probe | Out-String
  Remove-Job $probe -Force
  Write-Host $answer.Trim()
  if ($answer -notmatch 'exit:0') { throw 'Docker Desktop chua san sang. Doi hien Engine running roi chay lai.' }

  Step 'Kiem tra NestJS tai http://127.0.0.1:3002'
  try {
    Invoke-RestMethod -Uri 'http://127.0.0.1:3002/api/v1/health/ready' -TimeoutSec 5 -ErrorAction Stop | ConvertTo-Json -Compress
  } catch {
    throw 'NestJS chua chay o cong 3002. Chay backend (npm.cmd run start:api) roi chay lai file nay.'
  }

  Step 'Khoi dong AI service'
  # Port 8400 is taken on this machine; the shell value overrides AI_PORT in ai-service\.env.
  $aiPort = if ($env:IKIOT_AI_PORT) { [int]$env:IKIOT_AI_PORT } else { 8410 }
  $env:AI_PORT = "$aiPort"
  # Test the multi-step agent unless the caller chose a mode.
  if (-not $env:AGENT_MODE) { $env:AGENT_MODE = 'multi' }
  $busy = Get-NetTCPConnection -LocalPort $aiPort -State Listen -ErrorAction SilentlyContinue |
    Where-Object { (Get-Process -Id $_.OwningProcess -ErrorAction SilentlyContinue).ProcessName -notmatch 'docker|wslrelay|vpnkit|com.docker' }
  if ($busy) { throw "Cong $aiPort dang bi chuong trinh khac dung. Doi AI_PORT trong ai-service\.env." }
  docker compose up -d --build --wait --wait-timeout 180
  if ($LASTEXITCODE -ne 0) {
    $dbLog = docker compose logs --no-color --tail 40 vector-db 2>&1 | Out-String
    if ($dbLog -match 'error while loading shared libraries|file too short|gosu|exec format error') {
      Write-Host "`nImage PostgreSQL bi hong. Xoa image va du lieu AI cu (chi cua ai-service), tai lai..." -ForegroundColor Yellow
      docker compose down -v --remove-orphans
      docker image rm -f pgvector/pgvector:0.8.7-pg17-bookworm
      docker compose pull vector-db
      docker compose up -d --build --wait --wait-timeout 180
    }
  }
  if ($LASTEXITCODE -ne 0) {
    $diag = Join-Path $out 'docker-diagnostics.txt'
    & {
      '--- docker compose ps -a'; docker compose ps -a 2>&1
      '--- vector-db logs'; docker compose logs --no-color --tail 120 vector-db 2>&1
      '--- vector-db config'; docker inspect --format '{{json .Config.User}} {{json .HostConfig.SecurityOpt}} {{json .State}}' ikiot-ai-service-vector-db-1 2>&1
      '--- docker info'; docker info --format '{{json .SecurityOptions}} {{.OperatingSystem}} {{.KernelVersion}} {{.ServerVersion}}' 2>&1
      '--- docker version'; docker version 2>&1
    } | Out-File -Encoding utf8 $diag
    Get-Content $diag | Select-Object -First 60 | Write-Host
    throw 'docker compose up that bai. Log da duoc ghi lai, bao Claude doc.'
  }
  Invoke-RestMethod -Uri "http://127.0.0.1:$aiPort/health/ready" -TimeoutSec 10 -ErrorAction Stop | ConvertTo-Json -Compress

  Step 'Doi tao embedding (toi da 3 phut)'
  $deadline = (Get-Date).AddMinutes(3)
  do {
    Start-Sleep -Seconds 5
    $logs = docker compose logs ai 2>&1 | Out-String
  } until ($logs -match 'Embedded \d+ knowledge sections' -or $logs -match 'Embedding knowledge failed' -or (Get-Date) -gt $deadline)
  ($logs -split "`n" | Select-String -Pattern 'Knowledge base ready|Embedded|Embedding knowledge failed|OpenAI') -join "`n"

  Step 'Tai khoan quan ly de test (khong luu lai)'
  $user = if ($env:IKIOT_SMOKE_USER) { $env:IKIOT_SMOKE_USER } else { Read-Host 'Ten dang nhap quan ly' }
  $password = if ($env:IKIOT_SMOKE_PASSWORD) { $env:IKIOT_SMOKE_PASSWORD } else {
    $secure = Read-Host 'Mat khau' -AsSecureString
    [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure))
  }

  Step 'Chay smoke test'
  docker compose cp qa/smoke.py ai:/tmp/smoke.py
  docker compose exec -T -e IKIOT_SMOKE_USER=$user -e IKIOT_SMOKE_PASSWORD=$password ai python /tmp/smoke.py |
    Tee-Object -Variable report | Out-Host
  $report | Out-File -Encoding utf8 (Join-Path $out 'smoke-report.txt')
  $code = $LASTEXITCODE
  docker compose logs --no-color ai | Out-File -Encoding utf8 (Join-Path $out 'ai-service.log')
  Write-Host "`nBao cao: $out\smoke-report.txt" -ForegroundColor Green
  if ($code -ne 0) { Write-Host 'Co cau chua dat. Bao Claude doc bao cao de sua.' -ForegroundColor Yellow }
} catch {
  Write-Host $_ -ForegroundColor Red
} finally {
  Stop-Transcript | Out-Null
}
