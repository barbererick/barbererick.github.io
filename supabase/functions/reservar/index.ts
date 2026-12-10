// =====================================================================
//  BARBER ERICK · Función "reservar" (Supabase Edge Function)
//  1) Comprueba el anti-robots de Cloudflare (Turnstile)
//  2) Guarda la cita con todas las reglas de la base de datos
//  Secreto: TURNSTILE_SECRETO   (si no está puesto, no se comprueba)
// =====================================================================
import { createClient } from "npm:@supabase/supabase-js@2";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const MAX_POR_DISPOSITIVO = 10;  // reservas en 30 días desde el mismo móvil/conexión (freno antispam; el límite real es 5 al mes por cliente)
const MAX_POR_HORA = 15;         // reservas en total por hora (freno de emergencia)

async function sha256(t: string) {
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t));
  return [...new Uint8Array(h)].map((x) => x.toString(16).padStart(2, "0")).join("");
}

const json = (o: unknown, status = 200) =>
  new Response(JSON.stringify(o), { status, headers: { ...CORS, "Content-Type": "application/json" } });

async function captchaOk(token: string | undefined, ip: string | null) {
  const secreto = Deno.env.get("TURNSTILE_SECRETO");
  if (!secreto) return true;                      // anti-robots sin configurar
  if (!token) return false;
  const form = new FormData();
  form.append("secret", secreto);
  form.append("response", token);
  if (ip) form.append("remoteip", ip);
  const r = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body: form });
  const j = await r.json().catch(() => ({}));
  return j.success === true;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "Método no permitido" }, 405);

  const b = await req.json().catch(() => null);
  if (!b) return json({ error: "Datos no válidos" }, 400);

  const ip = req.headers.get("cf-connecting-ip") || req.headers.get("x-forwarded-for")?.split(",")[0].trim() || null;
  if (!(await captchaOk(b.captcha, ip))) return json({ error: "Comprobación anti-robots fallida. Vuelve a intentarlo." }, 400);

  // ---- Límites contra abusos ----
  // 1) Máximo 10 reservas en 30 días desde el mismo móvil/conexión (se guarda una huella cifrada, no la IP).
  //    Las citas que Erick cancela no cuentan.
  const huella = ip ? await sha256(ip + (Deno.env.get("AVISOS_SECRETO") ?? "")) : null;
  await db.from("intentos_reserva").delete().lt("creada", new Date(Date.now() - 40 * 864e5).toISOString());
  if (huella) {
    const { data: n } = await db.rpc("reservas_de_huella", { p_huella: huella });
    if ((n ?? 0) >= MAX_POR_DISPOSITIVO)
      return json({ error: "Desde este móvil se han hecho demasiadas reservas este mes. Si necesitas otra, escribe a Erick." }, 429);
  }
  // 2) Freno general: si entran muchas reservas en una hora, algo raro pasa
  const { count: ultimaHora } = await db.from("citas").select("id", { count: "exact", head: true })
    .gte("creada", new Date(Date.now() - 3600e3).toISOString());
  if ((ultimaHora ?? 0) >= MAX_POR_HORA)
    return json({ error: "Ahora mismo hay muchas reservas. Inténtalo dentro de un rato." }, 429);

  const { data, error } = await db.rpc("reservar", {
    p_servicio: Number(b.servicio_id), p_nombre: String(b.nombre ?? ""), p_telefono: String(b.telefono ?? ""),
    p_fecha: String(b.fecha ?? ""), p_hora: String(b.hora ?? ""), p_nota: b.nota ? String(b.nota).slice(0, 200) : null,
  });
  if (error) return json({ error: error.message }, 400);
  if (huella) {
    const { data: c } = await db.from("citas").select("id").eq("token", data).maybeSingle();
    await db.from("intentos_reserva").insert({ huella, cita_id: c?.id ?? null });
  }
  return json({ token: data });
});
