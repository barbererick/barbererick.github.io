# =====================================================================
#  BARBER ERICK · Subir cambios (web y funciones)
#     powershell -ExecutionPolicy Bypass -File .\actualizar.ps1
# =====================================================================
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
if (-not (Test-Path .ajustes.json)) { throw 'Primero ejecuta instalar.ps1' }
$aj = Get-Content .ajustes.json -Raw | ConvertFrom-Json
$sec = Get-Content .secretos.json -Raw | ConvertFrom-Json
$env:SUPABASE_ACCESS_TOKEN = $sec.token

Write-Host '==> Subiendo la web a GitHub' -ForegroundColor Cyan
git add -A
git diff --cached --quiet
if ($LASTEXITCODE -ne 0) {
  $msg = Read-Host 'Describe el cambio (Enter = "Cambios")'
  if (-not $msg) { $msg = 'Cambios' }
  git commit -m $msg | Out-Null
}
git push; if ($LASTEXITCODE -ne 0) { throw 'git push ha fallado' }

Write-Host '==> Actualizando la base de datos (si hay cambios nuevos)' -ForegroundColor Cyan
$utf8 = New-Object System.Text.UTF8Encoding $false
New-Item -ItemType Directory -Force supabase/migrations | Out-Null
Get-ChildItem supabase -Filter '*.sql' | Where-Object { $_.Name -match '^([3-9]|\d\d)_' } | ForEach-Object {
  $n = [int]($_.Name -split '_')[0]
  $dest = Join-Path $PSScriptRoot ("supabase/migrations/2026120900{0:D4}_{1}" -f $n, ($_.Name -replace '^\d+_', ''))
  [IO.File]::WriteAllText($dest, [IO.File]::ReadAllText($_.FullName), $utf8)
}
$env:SUPABASE_DB_PASSWORD = $sec.dbpass
npx --yes supabase db push --remote --yes
if ($LASTEXITCODE -ne 0) { throw 'db push ha fallado' }

Write-Host '==> Actualizando las funciones de Supabase' -ForegroundColor Cyan
foreach ($f in 'avisos','reservar') {
  npx --yes supabase functions deploy $f --no-verify-jwt --use-api --project-ref $aj.ref --yes
  if ($LASTEXITCODE -ne 0) { throw "deploy $f ha fallado" }
}
Write-Host "`nHecho. En 1-2 minutos se ven los cambios en la web." -ForegroundColor Green
