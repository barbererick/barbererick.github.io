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

# ---------- Poner las claves en js/config.js (el zip lo trae vacío) ----------
Write-Host '==> Poniendo las claves en js/config.js' -ForegroundColor Cyan
$utf8 = New-Object System.Text.UTF8Encoding $false
function RolJwt($t) { try { $p = $t.Split('.')[1].Replace('-','+').Replace('_','/'); while ($p.Length % 4) { $p += '=' }; ([Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($p)) | ConvertFrom-Json).role } catch { $null } }
if (-not $aj.anon) {
  # versiones anteriores no la guardaban: se pide a Supabase con el token
  $keys = @(Invoke-RestMethod "https://api.supabase.com/v1/projects/$($aj.ref)/api-keys?reveal=true" -Headers @{ Authorization = "Bearer $($sec.token)" })
  $vals = @($keys | ForEach-Object { $_.api_key } | Where-Object { $_ })
  $anon = $vals | Where-Object { $_ -like 'sb_publishable_*' } | Select-Object -First 1
  if (-not $anon) { $anon = $vals | Where-Object { (RolJwt $_) -eq 'anon' } | Select-Object -First 1 }
  if (-not $anon) { throw 'No pude leer la clave pública de Supabase. ¿Ha caducado el token? Crea otro y ponlo en .secretos.json (campo token).' }
  $aj | Add-Member -NotePropertyName anon -NotePropertyValue $anon -Force
  $aj | ConvertTo-Json | Set-Content .ajustes.json
}
$cfgPath = Join-Path $PSScriptRoot 'js/config.js'
$cfg = [IO.File]::ReadAllText($cfgPath)
$cfg = [regex]::Replace($cfg, "SUPABASE_URL:\s*'[^']*'",      "SUPABASE_URL: 'https://$($aj.ref).supabase.co'")
$cfg = [regex]::Replace($cfg, "SUPABASE_KEY:\s*'[^']*'",      "SUPABASE_KEY: '$($aj.anon)'")
$cfg = [regex]::Replace($cfg, "VAPID_PUBLICA:\s*'[^']*'",     "VAPID_PUBLICA: '$($sec.vapidPublica)'")
$cfg = [regex]::Replace($cfg, "TURNSTILE_SITEKEY:\s*'[^']*'", "TURNSTILE_SITEKEY: '$($aj.site)'")
if ($aj.direccion) { $cfg = [regex]::Replace($cfg, "DIRECCION:\s*'[^']*'", "DIRECCION: '$($aj.direccion)'") }
[IO.File]::WriteAllText($cfgPath, $cfg, $utf8)
# Seguridad: nunca publicar sin claves (la web quedaría en modo demo) ni con una clave secreta
if ($cfg -match "SUPABASE_URL:\s*''" -or $cfg -match "SUPABASE_KEY:\s*''") { throw 'js/config.js sigue sin claves: no se publica nada.' }
foreach ($m in [regex]::Matches($cfg, "'([^']{20,})'")) {
  $v = $m.Groups[1].Value
  if ($v -like 'sb_secret_*' -or (RolJwt $v) -eq 'service_role') { throw 'js/config.js lleva una clave SECRETA. No se publica nada.' }
}
Write-Host '    Claves puestas' -ForegroundColor Green

# Marca los archivos con la fecha para que los móviles no usen una copia vieja
$ver = Get-Date -Format 'yyyyMMddHHmm'
foreach ($h in 'index.html','admin.html') {
  $ruta = Join-Path $PSScriptRoot $h
  $html = [IO.File]::ReadAllText($ruta)
  $html = [regex]::Replace($html, '((?:src|href)="(?:js|css)/[^"?]+)(\?v=\d+)?"', ('$1?v=' + $ver + '"'))
  [IO.File]::WriteAllText($ruta, $html, $utf8)
}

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
