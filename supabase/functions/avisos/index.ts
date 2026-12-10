// =====================================================================
//  BARBER ERICK · Función "avisos" (Supabase Edge Function)
//  Manda las notificaciones al móvil de Erick y de los clientes.
//  Se ejecuta sola: al reservar y cada 5 minutos (ver 2_avisos.sql).
//
//  Secretos que necesita (Edge Functions → Secrets):
//    VAPID_PUBLICA, VAPID_PRIVADA, AVISOS_SECRETO
//  (SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY ya vienen puestos)
// =====================================================================
import webpush from "npm:web-push@3.6.7";
import { createClient } from "npm:@supabase/supabase-js@2";

const URL_SB = Deno.env.get("SUPABASE_URL")!;
const db = createClient(URL_SB, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
webpush.setVapidDetails("mailto:baarbeer.eeriick@gmail.com",
  Deno.env.get("VAPID_PUBLICA")!, Deno.env.get("VAPID_PRIVADA")!);

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info",
};

// ---------- Hora de Madrid como "minutos" comparables ----------
const pad = (n: number) => String(n).padStart(2, "0");
function ahoraMadrid() {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Madrid", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(new Date()).map((x) => [x.type, x.value]));
  const fecha = `${p.year}-${p.month}-${p.day}`;
  return { fecha, hora: +p.hour, min: aMin(fecha, `${p.hour}:${p.minute}`) };
}
const aMin = (fecha: string, hora: string) => {
  const [y, m, d] = fecha.split("-").map(Number), [h, mi] = hora.split(":").map(Number);
  return Date.UTC(y, m - 1, d, h, mi) / 60000;
};
const masDias = (fecha: string, n: number) => {
  const d = new Date(fecha + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const DIAS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const fechaCorta = (f: string) => { const d = new Date(f + "T12:00:00Z"); return `${DIAS[d.getUTCDay()]} ${d.getUTCDate()} ${MESES[d.getUTCMonth()]}`; };
const euros = (p: number) => `${Number(p) % 1 ? Number(p).toFixed(2).replace(".", ",") : Number(p)} €`;

type Sub = { id: number; rol: string; cita_id: number | null; endpoint: string; p256dh: string; auth: string };

async function enviar(subs: Sub[], aviso: { title: string; body: string; url?: string; tag?: string }) {
  let ok = 0;
  for (const s of subs) {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        JSON.stringify(aviso), { TTL: 60 * 60 * 12, urgency: "high" });
      ok++;
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) await db.from("push_subs").delete().eq("id", s.id); // móvil ya no existe
      else console.error("push", code, (e as Error).message);
    }
  }
  return ok;
}

async function trabajar() {
  const ahora = ahoraMadrid(), hoy = ahora.fecha, manana = masDias(hoy, 1);
  const hace2d = new Date(Date.now() - 2 * 864e5).toISOString();

  const sel = "id, nombre, telefono, origen, nota, fecha, hora_inicio, hora_fin, creada, estado, cambios, modificada, servicios(nombre, precio)";
  const [a, b, cc, cx] = await Promise.all([
    db.from("citas").select(sel).eq("estado", "confirmada").gte("fecha", hoy).lte("fecha", manana),
    db.from("citas").select(sel).eq("estado", "confirmada").gte("creada", hace2d),
    db.from("citas").select(sel).eq("estado", "confirmada").gt("cambios", 0).gte("modificada", hace2d),
    db.from("citas").select(sel).eq("estado", "cancelada").gte("modificada", hace2d),
  ]);
  const citas = new Map<number, any>();
  for (const c of [...(a.data || []), ...(b.data || []), ...(cc.data || [])]) citas.set(c.id, c);
  const canceladas = cx.data || [];
  const ids = [...citas.keys(), ...canceladas.map((c: any) => c.id)];

  const { data: subsTodas } = await db.from("push_subs").select("*");
  const subsErick = (subsTodas || []).filter((s: Sub) => s.rol === "erick");
  const subsDe = (id: number) => (subsTodas || []).filter((s: Sub) => s.cita_id === id);

  const { data: hechos } = ids.length
    ? await db.from("avisos_enviados").select("cita_id, tipo").in("cita_id", ids) : { data: [] };
  const ya = new Set((hechos || []).map((h: any) => `${h.cita_id}:${h.tipo}`));
  const marcar = async (id: number, tipo: string) => {
    ya.add(`${id}:${tipo}`);
    await db.from("avisos_enviados").upsert({ cita_id: id, tipo }, { onConflict: "cita_id,tipo", ignoreDuplicates: true });
  };

  let enviados = 0;
  for (const c of citas.values()) {
    const ini = c.hora_inicio.slice(0, 5), serv = c.servicios?.nombre ?? "Cita";
    const falta = aMin(c.fecha, ini) - ahora.min;                       // minutos hasta la cita
    const reciente = Date.now() - new Date(c.creada).getTime() < 3 * 3600e3; // reservada hace < 3 h
    const urlAdmin = "./admin.html", urlWeb = "./index.html";

    // ---- Erick: reserva nueva ----
    const tel = c.telefono ? ` · ${c.telefono}` : "";
    if (!ya.has(`${c.id}:erick_nueva`)) {
      if (c.origen !== "erick") enviados += await enviar(subsErick, { title: "✂️ Nueva cita", tag: `n${c.id}`, url: urlAdmin,
        body: `${c.nombre} · ${serv} (${euros(c.servicios?.precio ?? 0)})\n${fechaCorta(c.fecha)} a las ${ini}${tel}${c.nota ? `\n“${c.nota}”` : ""}` });
      await marcar(c.id, "erick_nueva");
    }
    // ---- Erick: 30 min antes ----
    if (falta > 0 && falta <= 35 && !ya.has(`${c.id}:erick_30`)) {
      enviados += await enviar(subsErick, { title: `⏰ A las ${ini}: ${c.nombre}`, tag: `r${c.id}`, url: urlAdmin,
        body: `${serv}${tel}` });
      await marcar(c.id, "erick_30");
    }

    const subsC = subsDe(c.id);
    if (!subsC.length) continue;
    // ---- Cliente: Erick le ha cambiado la cita ----
    if (c.cambios > 0 && !ya.has(`${c.id}:cliente_cambio_${c.cambios}`)) {
      enviados += await enviar(subsC, { title: "Tu cita ha cambiado ✂️", tag: `c${c.id}`, url: urlWeb,
        body: `Hola ${c.nombre}, Erick ha movido tu cita: ahora es el ${fechaCorta(c.fecha)} a las ${ini}.\n${serv} · ${euros(c.servicios?.precio ?? 0)}` });
      await marcar(c.id, `cliente_cambio_${c.cambios}`);
      await marcar(c.id, "cliente_ok");
    }
    // ---- Cliente: confirmación ----
    if (!ya.has(`${c.id}:cliente_ok`)) {
      enviados += await enviar(subsC, { title: "Cita confirmada ✂️", tag: `c${c.id}`, url: urlWeb,
        body: `Hola ${c.nombre}, te espero el ${fechaCorta(c.fecha)} a las ${ini}.\n${serv} · ${euros(c.servicios?.precio ?? 0)} · Barber Erick` });
      await marcar(c.id, "cliente_ok");
    }
    // ---- Cliente: la tarde de antes (a partir de las 20:00) ----
    if (c.fecha === manana && ahora.hora >= 20 && !ya.has(`${c.id}:cliente_dia`)) {
      if (!reciente) enviados += await enviar(subsC, { title: "Mañana tienes cita 💈", tag: `c${c.id}`, url: urlWeb,
        body: `${serv} a las ${ini} en Barber Erick. Si no puedes venir, avisa por Instagram.` });
      await marcar(c.id, "cliente_dia");
    }
    // ---- Cliente: 2 horas antes ----
    if (falta > 0 && falta <= 120 && !ya.has(`${c.id}:cliente_2h`)) {
      if (!reciente) enviados += await enviar(subsC, { title: `Hoy a las ${ini} ✂️`, tag: `c${c.id}`, url: urlWeb,
        body: `Te espero en Barber Erick para tu ${serv.toLowerCase()}.` });
      await marcar(c.id, "cliente_2h");
    }
  }

  // ---- Cliente: Erick le ha cancelado la cita ----
  for (const c of canceladas) {
    if (ya.has(`${c.id}:cliente_cancelada`)) continue;
    const subsC = subsDe(c.id);
    if (subsC.length) enviados += await enviar(subsC, { title: "Cita cancelada", tag: `c${c.id}`, url: "./index.html#reservar",
      body: `Hola ${c.nombre}, tu cita del ${fechaCorta(c.fecha)} a las ${c.hora_inicio.slice(0, 5)} se ha cancelado. Puedes reservar otra cuando quieras.` });
    await marcar(c.id, "cliente_cancelada");
  }

  // ---- Erick: agenda del día a las 9:00 ----
  if (ahora.hora === 9) {
    const { data: ok } = await db.from("agenda_enviada").select("fecha").eq("fecha", hoy).maybeSingle();
    if (!ok) {
      const hoyCitas = [...citas.values()].filter((c) => c.fecha === hoy)
        .sort((x, y) => x.hora_inicio.localeCompare(y.hora_inicio));
      const lista = hoyCitas.map((c) => `${c.hora_inicio.slice(0, 5)}  ${c.nombre} — ${c.servicios?.nombre}`).join("\n");
      enviados += await enviar(subsErick, { title: hoyCitas.length ? `☀️ Hoy tienes ${hoyCitas.length} cita${hoyCitas.length > 1 ? "s" : ""}` : "☀️ Hoy no tienes citas todavía",
        body: lista || "Cuando alguien reserve te aviso al momento.", tag: "agenda", url: "./admin.html" });
      await db.from("agenda_enviada").insert({ fecha: hoy });
    }
  }
  return enviados;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, "Content-Type": "application/json" } });

  // Botón "Probar aviso" del panel: solo Erick (con su sesión iniciada)
  const body = await req.json().catch(() => ({}));
  if (body?.prueba) {
    const jwt = (req.headers.get("authorization") || "").replace("Bearer ", "");
    const sb = createClient(URL_SB, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: `Bearer ${jwt}` } } });
    const { data: esErick } = await sb.rpc("es_erick");
    if (!esErick) return json({ error: "Solo Erick" }, 403);
    const { data: subs } = await db.from("push_subs").select("*").eq("rol", "erick");
    const n = await enviar(subs || [], { title: "✅ Avisos activados", body: "Así te llegarán las citas nuevas y los recordatorios.", url: "./admin.html" });
    return json({ enviados: n, moviles: subs?.length || 0 });
  }

  // Llamada automática (reserva nueva o cada 5 min)
  if (req.headers.get("x-avisos-secreto") !== Deno.env.get("AVISOS_SECRETO")) return json({ error: "No autorizado" }, 401);
  try { return json({ enviados: await trabajar() }); }
  catch (e) { console.error(e); return json({ error: (e as Error).message }, 500); }
});
