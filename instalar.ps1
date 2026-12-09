# =====================================================================
#  BARBER ERICK · Instalación completa desde el PC (Windows)
#  Ejecutar en PowerShell, dentro de la carpeta barber-erick:
#     powershell -ExecutionPolicy Bypass -File .\instalar.ps1
#  Hace: config.js, base de datos, funciones, claves y web en GitHub Pages.
#  Se puede volver a ejecutar sin miedo: reutiliza lo que ya está hecho.
# =====================================================================
param([switch]$NuevaClave)   # -NuevaClave: pone otra contraseña temporal a Erick
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
$utf8 = New-Object System.Text.UTF8Encoding $false
function Leer($p)        { [IO.File]::ReadAllText((Join-Path $PSScriptRoot $p)) }
function Escribir($p,$t) { [IO.File]::WriteAllText((Join-Path $PSScriptRoot $p), $t, $utf8) }
function Paso($t)        { Write-Host "`n==> $t" -ForegroundColor Cyan }
function Ok($t)          { Write-Host "    $t" -ForegroundColor Green }
function Comprobar($q)   { if ($LASTEXITCODE -ne 0) { throw "Ha fallado: $q" } }
function Preguntar($txt, $defecto) {
  $r = Read-Host ($(if ($defecto) { "$txt [$defecto]" } else { $txt }))
  if ([string]::IsNullOrWhiteSpace($r)) { $defecto } else { $r.Trim() }
}
function Aleatorio { $b = New-Object byte[] 24; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); ($b | ForEach-Object { $_.ToString('x2') }) -join '' }
function Callado([scriptblock]$b) { $old = $ErrorActionPreference; $ErrorActionPreference = 'Continue'; try { & $b 2>&1 | Out-Null } finally { $ErrorActionPreference = $old } }
function Poner($obj, $n, $v) { $obj | Add-Member -NotePropertyName $n -NotePropertyValue $v -Force }
function RecargarPath { $env:Path = [Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [Environment]::GetEnvironmentVariable('Path','User') }

# ---------- 1. Programas necesarios ----------
Paso 'Comprobando programas (Git, GitHub CLI, Node.js)'
foreach ($p in @(@('git','Git.Git'), @('gh','GitHub.cli'), @('node','OpenJS.NodeJS.LTS'))) {
  if (-not (Get-Command $p[0] -ErrorAction SilentlyContinue)) {
    Write-Host "    Instalando $($p[1])..."
    winget install --id $p[1] -e --accept-source-agreements --accept-package-agreements
    RecargarPath
  }
  Ok "$($p[0]) listo"
}

# ---------- 2. Datos (se guardan en .ajustes.json, que NO se sube a GitHub) ----------
Paso 'Datos del proyecto'
$aj = if (Test-Path .ajustes.json) { Get-Content .ajustes.json -Raw | ConvertFrom-Json } else { [pscustomobject]@{} }
$sec = if (Test-Path .secretos.json) { Get-Content .secretos.json -Raw | ConvertFrom-Json } else { [pscustomobject]@{} }
function Dato($nombre, $txt, $defecto) {
  $actual = $aj.$nombre; $v = Preguntar $txt $(if ($actual) { $actual } else { $defecto })
  Poner $aj $nombre $v; $v
}
function GuardarTodo { $aj | ConvertTo-Json | Set-Content .ajustes.json; $sec | ConvertTo-Json | Set-Content .secretos.json }

if (-not $sec.token) {
  Write-Host '    Necesito un token de Supabase. Se abre la página: pulsa "Generate new token", ponle de nombre "barber" y cópialo.' -ForegroundColor Yellow
  Start-Process 'https://supabase.com/dashboard/account/tokens'
  Poner $sec 'token' (Read-Host 'Pega aquí el token (empieza por sbp_)').Trim()
}
$env:SUPABASE_ACCESS_TOKEN = $sec.token
$H = @{ Authorization = "Bearer $($sec.token)" }
$API = 'https://api.supabase.com/v1'

$email = Dato 'email' 'Correo con el que Erick entrará al panel' 'baarbeer.eeriick@gmail.com'
$site  = Dato 'site'  'Turnstile Site Key de Cloudflare (Enter para dejarlo sin anti-robots de momento)' ''
$repo  = Dato 'repo'  'Nombre del repositorio en GitHub (pon USUARIO.github.io para la dirección corta)' 'barber-erick'
GuardarTodo

# ---------- Proyecto de Supabase: usar uno o crearlo ----------
Paso 'Proyecto de Supabase'
if (-not $aj.ref) {
  $ref = Preguntar 'ID de un proyecto que ya tengas (Enter = crear uno nuevo "barber-erick")' ''
  if (-not $ref) {
    $orgs = @(Invoke-RestMethod "$API/organizations" -Headers $H)
    if (-not $orgs.Count) { throw 'Tu cuenta de Supabase no tiene ninguna organización. Crea una en supabase.com.' }
    $org = $orgs[0]; $slug = if ($org.slug) { $org.slug } else { $org.id }
    if (-not $sec.dbpass) { Poner $sec 'dbpass' (Aleatorio); GuardarTodo }
    $body = @{ name = 'barber-erick'; organization_slug = $slug; organization_id = $org.id; db_pass = $sec.dbpass; region = 'eu-west-3' } | ConvertTo-Json
    $p = Invoke-RestMethod "$API/projects" -Method Post -Headers $H -ContentType 'application/json' -Body $body
    $ref = $p.ref; if (-not $ref) { $ref = $p.id }
    Ok "Proyecto creado: $ref (París, el más cercano a España)"
  } else {
    if (-not $sec.dbpass) { Poner $sec 'dbpass' (Read-Host 'Contraseña de la base de datos de ese proyecto') }
  }
  Poner $aj 'ref' $ref; GuardarTodo
}
$ref = $aj.ref
Write-Host '    Esperando a que el proyecto esté listo' -NoNewline
for ($i = 0; $i -lt 60; $i++) {
  $st = (Invoke-RestMethod "$API/projects/$ref" -Headers $H).status
  if ($st -eq 'ACTIVE_HEALTHY') { break }
  Write-Host '.' -NoNewline; Start-Sleep 10
}
Write-Host ''
$keys = @(Invoke-RestMethod "$API/projects/$ref/api-keys?reveal=true" -Headers $H)
function RolJwt($t) { try { $p = $t.Split('.')[1].Replace('-','+').Replace('_','/'); while ($p.Length % 4) { $p += '=' }; ([Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($p)) | ConvertFrom-Json).role } catch { $null } }
$vals = @($keys | ForEach-Object { $_.api_key } | Where-Object { $_ })
# Clave PÚBLICA (va en la web): publishable o la antigua "anon"
$anon = $vals | Where-Object { $_ -like 'sb_publishable_*' } | Select-Object -First 1
if (-not $anon) { $anon = $vals | Where-Object { (RolJwt $_) -eq 'anon' } | Select-Object -First 1 }
# Clave SECRETA (solo para crear la cuenta de Erick desde este PC; nunca va en la web)
$srv = $vals | Where-Object { $_ -like 'sb_secret_*' } | Select-Object -First 1
if (-not $srv) { $srv = $vals | Where-Object { (RolJwt $_) -eq 'service_role' } | Select-Object -First 1 }
if (-not $anon -or -not $srv) { throw 'No pude leer las claves del proyecto. ¿El token es correcto?' }
Poner $aj 'anon' $anon; GuardarTodo      # clave pública: actualizar.ps1 la vuelve a poner en config.js
Ok "Proyecto listo: https://$ref.supabase.co"

# ---------- 3. Claves secretas (en .secretos.json, que NO se sube a GitHub) ----------
Paso 'Claves de notificaciones y anti-robots'
if (-not $sec.vapidPublica) {
  $v = (npx --yes web-push@3.6.7 generate-vapid-keys --json) | ConvertFrom-Json; Comprobar 'generar claves VAPID'
  Poner $sec 'vapidPublica' $v.publicKey; Poner $sec 'vapidPrivada' $v.privateKey
}
if (-not $sec.avisos) { Poner $sec 'avisos' (Aleatorio) }
if ($site -and -not $sec.turnstile) { Poner $sec 'turnstile' (Read-Host 'Turnstile Secret Key de Cloudflare') }
GuardarTodo
Ok 'Claves guardadas en .secretos.json'

# ---------- 4. js/config.js ----------
Paso 'Escribiendo js/config.js'
$cfg = Leer 'js/config.js'
$cfg = [regex]::Replace($cfg, "SUPABASE_URL:\s*'[^']*'",      "SUPABASE_URL: 'https://$ref.supabase.co'")
$cfg = [regex]::Replace($cfg, "SUPABASE_KEY:\s*'[^']*'",      "SUPABASE_KEY: '$anon'")
$cfg = [regex]::Replace($cfg, "VAPID_PUBLICA:\s*'[^']*'",     "VAPID_PUBLICA: '$($sec.vapidPublica)'")
$cfg = [regex]::Replace($cfg, "TURNSTILE_SITEKEY:\s*'[^']*'", "TURNSTILE_SITEKEY: '$site'")
Escribir 'js/config.js' $cfg
Ok 'Hecho'

# ---------- 5. Base de datos ----------
Paso 'Preparando la base de datos'
New-Item -ItemType Directory -Force supabase/migrations | Out-Null
$sql1 = (Leer 'supabase/1_esquema.sql').Replace('baarbeer.eeriick@gmail.com', $email)
$sql2 = (Leer 'supabase/2_avisos.sql').Replace('https://TU-PROYECTO', "https://$ref").Replace("'PON_AQUI_UNA_CLAVE_LARGA'", "'$($sec.avisos)'")
Escribir 'supabase/migrations/20261209000001_esquema.sql' $sql1
Escribir 'supabase/migrations/20261209000002_avisos.sql'  $sql2
# Mejoras posteriores: supabase/3_*.sql, 4_*.sql... (sin datos privados)
Get-ChildItem supabase -Filter '*.sql' | Where-Object { $_.Name -match '^([3-9]|\d\d)_' } | ForEach-Object {
  $n = [int]($_.Name -split '_')[0]
  Escribir ("supabase/migrations/2026120900{0:D4}_{1}" -f $n, ($_.Name -replace '^\d+_', '')) (Leer "supabase/$($_.Name)")
}

$env:SUPABASE_DB_PASSWORD = $sec.dbpass
npx --yes supabase link --project-ref $ref; Comprobar 'supabase link'
npx --yes supabase db push --remote --yes;         Comprobar 'supabase db push'
Ok 'Tablas, reglas, seguridad y avisos creados'

# ---------- 6. Funciones y secretos ----------
Paso 'Subiendo las funciones (avisos y reservar)'
$secretos = @("VAPID_PUBLICA=$($sec.vapidPublica)", "VAPID_PRIVADA=$($sec.vapidPrivada)", "AVISOS_SECRETO=$($sec.avisos)")
if ($sec.turnstile) { $secretos += "TURNSTILE_SECRETO=$($sec.turnstile)" }
npx --yes supabase secrets set @secretos --project-ref $ref --yes; Comprobar 'secrets set'
foreach ($f in 'avisos','reservar') {
  npx --yes supabase functions deploy $f --no-verify-jwt --use-api --project-ref $ref --yes; Comprobar "deploy $f"
}
Ok 'Funciones publicadas'

# ---------- 6b. Usuario de Erick y cerrar registros ----------
Paso 'Cuenta de Erick para el panel'
Invoke-RestMethod "$API/projects/$ref/config/auth" -Method Patch -Headers $H -ContentType 'application/json' -Body '{"disable_signup":true}' | Out-Null
Ok 'Registros nuevos desactivados (solo entra Erick)'
# La contraseña es TEMPORAL: no se guarda en ningún archivo y Erick la cambia al entrar.
if ($sec.erickPass) { $sec.PSObject.Properties.Remove('erickPass'); GuardarTodo }   # versiones anteriores la guardaban
$temporal = $null
if (-not $aj.erickListo -or $NuevaClave) {
  $temporal = 'Tmp-' + (Aleatorio).Substring(0, 12)
  $hs = @{ apikey = $srv }; if ($srv -notlike 'sb_secret_*') { $hs.Authorization = "Bearer $srv" }
  $base = "https://$ref.supabase.co/auth/v1/admin/users"
  $datosU = @{ password = $temporal; email_confirm = $true; user_metadata = @{ cambiar_clave = $true } }
  $lista = Invoke-RestMethod "$base`?per_page=1000" -Headers $hs -UserAgent 'barber-instalador'
  $ya = @($lista.users) | Where-Object { $_.email -eq $email } | Select-Object -First 1
  if ($ya) {
    Invoke-RestMethod "$base/$($ya.id)" -Method Put -Headers $hs -UserAgent 'barber-instalador' -ContentType 'application/json' -Body ($datosU | ConvertTo-Json) | Out-Null
  } else {
    $datosU.email = $email
    Invoke-RestMethod $base -Method Post -Headers $hs -UserAgent 'barber-instalador' -ContentType 'application/json' -Body ($datosU | ConvertTo-Json) | Out-Null
  }
  Poner $aj 'erickListo' $true; GuardarTodo
  Ok "Cuenta de $email lista con contraseña temporal"
} else { Ok "La cuenta de $email ya estaba (para otra temporal: .\instalar.ps1 -NuevaClave)" }

# ---------- 7. Web en GitHub Pages ----------
Paso 'Publicando la web en GitHub Pages'
$cfgFinal = Leer 'js/config.js'
foreach ($m in [regex]::Matches($cfgFinal, "'([^']{20,})'")) {
  $v = $m.Groups[1].Value
  if ($v -like 'sb_secret_*' -or (RolJwt $v) -eq 'service_role') { throw 'js/config.js lleva una clave SECRETA. No se publica nada. Avisa a Claude.' }
}
Callado { gh auth status }
if ($LASTEXITCODE -ne 0) { gh auth login --web --git-protocol https; Comprobar 'gh auth login' }
$user = (gh api user -q .login).Trim()
if (-not (git config user.name))  { git config --global user.name $user }
if (-not (git config user.email)) { git config --global user.email "$user@users.noreply.github.com" }
if (-not (Test-Path .git)) { git init -b main | Out-Null }
git add -A
git diff --cached --quiet; if ($LASTEXITCODE -ne 0) { git commit -m 'Web Barber Erick' | Out-Null }
$remoto = git remote
if (-not $remoto) {
  Callado { gh repo view "$user/$repo" }
  if ($LASTEXITCODE -eq 0) { git remote add origin "https://github.com/$user/$repo.git"; git push -u origin main; Comprobar 'git push' }
  else { gh repo create $repo --public --source . --push; Comprobar 'gh repo create' }
}
else { git push -u origin main; Comprobar 'git push' }
Callado { gh api -X POST "repos/$user/$repo/pages" -f 'source[branch]=main' -f 'source[path]=/' }   # si ya estaba activado, no pasa nada
$url = if ($repo -ieq "$user.github.io") { "https://$($user.ToLower()).github.io/" } else { "https://$($user.ToLower()).github.io/$repo/" }

# ---------- 8. Lo que queda (2 minutos, en el navegador) ----------
Write-Host "`n=================================================================" -ForegroundColor Green
Write-Host " LISTO. La web estará en 1-2 minutos en:" -ForegroundColor Green
Write-Host "   $url" -ForegroundColor White
Write-Host "   Panel de Erick: ${url}admin.html" -ForegroundColor White
Write-Host "=================================================================" -ForegroundColor Green
Write-Host "`nPanel de Erick: ${url}admin.html  ·  correo: $email"
if ($temporal) {
  Write-Host "`n  CONTRASEÑA TEMPORAL (no hagas captura; díctasela a Erick):" -ForegroundColor Yellow
  Write-Host "     $temporal" -ForegroundColor White -BackgroundColor DarkRed
  Write-Host "  Al entrar por primera vez el panel le obliga a cambiarla por una suya." -ForegroundColor Yellow
  Read-Host "`n  Pulsa Enter cuando la tengas apuntada (se borrará de la pantalla)" | Out-Null
  Clear-Host
}
Write-Host @"

$(if ($site) { "Cloudflare > Turnstile > tu widget > Hostnames: comprueba que está $($user.ToLower()).github.io" } else { "Anti-robots sin activar." })
En el móvil de Erick: abre el panel en Chrome > entra > pon su contraseña > Instalar como app > Activar avisos > Probar.
Recuerda: .secretos.json tiene tus claves. No lo compartas ni lo mandes en capturas.
"@
