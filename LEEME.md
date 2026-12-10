# Barber Erick · Web de reservas

Web en negro y blanco con reservas de verdad, panel para Erick (instalable como app) y notificaciones al móvil.
Todo gratis: **Supabase** (base de datos y avisos) + **GitHub Pages** (la web).

```
barber-erick/
├── index.html            ← la web que ven los clientes
├── admin.html            ← panel de Erick (se instala como app «Mis citas»)
├── sw.js                 ← recibe las notificaciones
├── manifest*.json        ← para instalar la web como app
├── css/estilos.css
├── js/config.js          ← AQUÍ van las claves de Supabase
├── js/datos.js           ← habla con Supabase (o modo demo)
├── js/web.js · js/admin.js
├── img/                  ← fotos de cortes, local y diplomas
└── supabase/
    ├── 1_esquema.sql         ← tablas, reglas y seguridad
    ├── 2_avisos.sql          ← lanza los avisos (al reservar y cada 5 min)
    └── functions/avisos/index.ts ← la función que manda las notificaciones
```

> Sin claves en `config.js` la web funciona en **modo demo** (guarda en el navegador). Sirve para probarla.

---

## ⚡ Instalación rápida desde el PC (Windows) — recomendada

Lo hace casi todo solo: config.js, base de datos, funciones, claves de avisos y la web en GitHub Pages.

**Un solo comando** (con `barber-erick.zip` en *Descargas*), en PowerShell:

```powershell
Expand-Archive "$HOME\Downloads\barber-erick.zip" "$HOME" -Force; cd "$HOME\barber-erick"; powershell -ExecutionPolicy Bypass -File .\instalar.ps1
```

Solo te pedirá: un **token de Supabase** (abre la página sola), el correo de Erick y, si quieres, la **Site Key de Cloudflare Turnstile**.
Crea el proyecto de Supabase, la cuenta de Erick (te enseña su contraseña), cierra los registros nuevos y publica la web.

Te pregunta los datos, abre el navegador para entrar en Supabase y en GitHub, y al final te dice la dirección de la web.
Para la dirección corta `erickbarber.github.io`: entra en GitHub con la cuenta **erickbarber** y como repositorio pon `erickbarber.github.io`.

**Cada vez que cambies algo:**

```powershell
powershell -ExecutionPolicy Bypass -File .\actualizar.ps1
```

> `.secretos.json` y `.ajustes.json` guardan tus claves en el PC y **nunca se suben a GitHub** (están en `.gitignore`). No los compartas.

Los apartados 1–3 de abajo son el mismo proceso hecho a mano (por si lo haces desde el móvil).

---

## 1. Base de datos en Supabase

1. Entra en <https://supabase.com> → **New project** (región: Europe West).
2. **SQL Editor** → pega entero `supabase/1_esquema.sql` → **Run**.
   - Al final del archivo está el correo de Erick (`baarbeer.eeriick@gmail.com`). Si va a entrar con otro, cámbialo antes.
3. **Authentication → Users → Add user → Create new user**: ese mismo correo + una contraseña. Marca *Auto Confirm User*.
4. **Authentication → Sign In / Providers → Email**: desactiva **Allow new users to sign up** (así nadie más puede crearse cuenta).
5. **Project Settings → API**: copia *Project URL* y la clave *anon public* en `js/config.js`:

```js
SUPABASE_URL: 'https://xxxxxxxx.supabase.co',
SUPABASE_KEY: 'eyJhbGciOi...',   // anon public, NUNCA service_role
```

### Qué protege la base de datos
- **Antispam**: **máximo 5 citas al mes por cliente** (mismo teléfono o mismo nombre), máximo 10 reservas en 30 días desde un mismo móvil (freno antispam), y cada reserva pasa por el anti-robots de Cloudflare (función `reservar`).
- Los clientes **no pueden ver** nombres ni teléfonos de otros: la web solo recibe las horas ocupadas.
- Las reservas se comprueban en el servidor: horario, descanso 13–16, días libres, domingos y **que no se pisen dos citas**.
- Solo el correo que está en la tabla `admins` puede ver citas, bloquear días o cambiar el horario.

---

## 2. Notificaciones al móvil (gratis)

**a) Crear las claves** (en Termux):

```bash
pkg install -y nodejs openssl
npx web-push generate-vapid-keys     # apunta Public Key y Private Key
openssl rand -hex 24                 # apunta esta clave: será AVISOS_SECRETO
```

**b) Crear las 2 funciones** en Supabase → **Edge Functions → Deploy a new function → Via Editor** (una vez por cada una):
- `avisos` → pega entero `supabase/functions/avisos/index.ts` → **Deploy**
- `reservar` → pega entero `supabase/functions/reservar/index.ts` → **Deploy**
- En cada función → **Details** → desactiva **Enforce JWT verification** (*Verify JWT*) → Save

**c) Secretos**: Edge Functions → **Secrets** → añade:

| Nombre | Valor |
|---|---|
| `VAPID_PUBLICA` | la Public Key |
| `VAPID_PRIVADA` | la Private Key |
| `AVISOS_SECRETO` | la clave de `openssl` |
| `TURNSTILE_SECRETO` | la Secret Key de Cloudflare Turnstile |

**d)** En `js/config.js` pon la Public Key en `VAPID_PUBLICA` y la Site Key de Turnstile en `TURNSTILE_SITEKEY`.

**e)** Database → **Extensions** → activa **pg_net** y **pg_cron**. Abre `supabase/2_avisos.sql`, cambia `TU-PROYECTO` (lo ves en la URL del proyecto) y `PON_AQUI_UNA_CLAVE_LARGA` (la misma de `AVISOS_SECRETO`) → pégalo en el SQL Editor → **Run**.

### Qué avisos salen
| A quién | Cuándo |
|---|---|
| Erick | Al momento de cada reserva · 30 min antes de cada cita · agenda a las 9:00 |
| Cliente | Confirmación al reservar · la tarde antes (20:00) · 2 h antes |

El cliente activa sus avisos al reservar (viene marcado; el móvil le pide **Permitir**).
En iPhone primero tiene que añadir la web a la pantalla de inicio (la web se lo explica).
Además, al terminar puede añadir la cita a **Google Calendar** o al calendario del iPhone.

### Instalar «Mis citas» en el móvil de Erick
1. En **Chrome** abre `https://TU-USUARIO.github.io/barber-erick/admin.html` y entra.
2. Pulsa **📲 Instalar como app** (o menú ⋮ → *Añadir a pantalla de inicio* → Instalar).
3. Abre **Mis citas** desde el icono → **Activar** avisos → **Permitir** → **Probar**.
4. Para que no se pierda ninguno: Ajustes → Aplicaciones → **Chrome** → Batería → **Sin restricciones**.

---

## 3. Publicar la web gratis desde el móvil (Termux + GitHub Pages)

Descarga `barber-erick.zip` en el móvil (se queda en *Descargas*). En Termux:

```bash
termux-setup-storage            # acepta el permiso
pkg update -y && pkg install -y git gh unzip nano
cd ~ && unzip -o ~/storage/downloads/barber-erick.zip
cd ~/barber-erick
nano js/config.js               # pega SUPABASE_URL y SUPABASE_KEY · guardar: Ctrl+O, Enter, Ctrl+X
gh auth login                   # GitHub.com → HTTPS → Login with a web browser
git config --global user.name "tu-usuario"
git config --global user.email "tu-correo@ejemplo.com"
git init -b main && git add . && git commit -m "Web Barber Erick"
gh repo create barber-erick --public --source . --push
gh api -X POST "repos/{owner}/barber-erick/pages" -f "source[branch]=main" -f "source[path]=/"
echo "Tu web: https://$(gh api user -q .login).github.io/barber-erick/"
```

En 1–2 minutos la web está en esa dirección. Para subir cambios después:

```bash
cd ~/barber-erick && git add . && git commit -m "Cambios" && git push
```

Los pasos 1 y 2 (Supabase) se hacen en el navegador del móvil, en supabase.com.
El panel está en `.../barber-erick/admin.html` (también hay un enlace «Acceso Erick» abajo del todo).

---

## Uso diario (Erick)

- **Citas**: flechas para cambiar de día. Botones para llamar, mandar WhatsApp, marcar ✓ hecha o ✕ cancelar (el hueco queda libre).
- **Días libres**: «Hoy no trabajo», «Mañana no trabajo» o un rango de fechas para vacaciones. Esos días salen tachados en la web.
- **Horario**: cambia horas de apertura o el descanso. Para cerrar un día entero, quita «Abro».

Servicios y precios se cambian en Supabase → **Table Editor → servicios**.
