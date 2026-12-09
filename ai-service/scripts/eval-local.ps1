# Run the retrieval and answer evaluation inside the running AI service container.
# Compares keyword, vector, hybrid, chunking, query rewriting, reranking and answer modes,
# plus text-embedding-3-large as a second embedding model. Writes .local-run\eval-report.md.
$ErrorActionPreference = 'Continue'
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
$OutputEncoding = [Text.UTF8Encoding]::new($false)
$service = Split-Path -Parent $PSScriptRoot
$out = Join-Path $service '.local-run'
New-Item -ItemType Directory -Force -Path $out | Out-Null
Set-Location $service
$env:AI_PORT = if ($env:IKIOT_AI_PORT) { $env:IKIOT_AI_PORT } else { '8410' }

Write-Host '=== Khoi dong AI service' -ForegroundColor Cyan
docker compose up -d --build --wait --wait-timeout 180
if ($LASTEXITCODE -ne 0) { Write-Host 'AI service chua chay. Chay local-test.cmd truoc.' -ForegroundColor Red; exit 1 }

Write-Host '=== Danh gia (10-20 phut, goi OpenAI nhieu lan)' -ForegroundColor Cyan
# Python logs go to stderr. Merge them inside cmd so PowerShell does not show them as red errors.
cmd /c "docker compose exec -T -e EMBEDDINGS_COMPARE=text-embedding-3-large ai python -m agent.evaluation all --out /tmp/eval-report.md --json /tmp/eval-report.json 2>&1" |
  Tee-Object -FilePath (Join-Path $out 'eval.log')
if ($LASTEXITCODE -ne 0) { Write-Host "Danh gia loi (ma $LASTEXITCODE). Xem $out\eval.log" -ForegroundColor Red; exit 1 }
docker compose cp ai:/tmp/eval-report.md (Join-Path $out 'eval-report.md')
docker compose cp ai:/tmp/eval-report.json (Join-Path $out 'eval-report.json')
Write-Host "`nBao cao: $out\eval-report.md" -ForegroundColor Green
