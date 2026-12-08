// Lagistik – serverfunktion som synkar familjens Google Kalender åt båda hållen.
// Körs hos Supabase (Edge Function). Anropas av appen och av ett schema var 5:e minut.
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const env = (k) => (globalThis.Deno ? Deno.env.get(k) : process.env[k]);
const TZ = "Europe/Stockholm";
const DAYS_BACK = 31, DAYS_AHEAD = 365;
const CAL = "https://www.googleapis.com/calendar/v3";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-key",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...cors, "Content-Type": "application/json" } });

// ---- Datum och tid i svensk tid ----
const pad = (n) => (n < 10 ? "0" : "") + n;
function localParts(iso) {
  const f = new Intl.DateTimeFormat("sv-SE", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const p = {}; f.formatToParts(new Date(iso)).forEach((x) => (p[x.type] = x.value));
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
}
function addDays(dateStr, n) { const d = new Date(dateStr + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
function addHour(time) { const [h, m] = time.split(":").map(Number); const t = Math.min(h + 1, 23); return pad(t) + ":" + pad(h + 1 > 23 ? 59 : m); }

// ---- Google ----
async function accessToken(link, f) {
  const r = await f("https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: env("GOOGLE_CLIENT_ID"), client_secret: env("GOOGLE_CLIENT_SECRET"), refresh_token: link.refresh_token, grant_type: "refresh_token" }).toString(),
  });
  const j = await r.json();
  if (!r.ok || !j.access_token) {
    if (j.error === "invalid_grant") throw new Error("Kopplingen till Google har gått ut. Koppla Google Kalender igen under Inställningar → Kalendrar.");
    throw new Error("Google token: " + (j.error_description || j.error || r.status));
  }
  return j.access_token;
}
async function g(f, token, method, path, body) {
  const r = await f(CAL + path, { method, headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  if (r.status === 204) return {};
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error("Google " + method + " " + r.status + ": " + ((j.error && j.error.message) || "")); e.status = r.status; throw e; }
  return j;
}

// ---- Rad i databasen <-> händelse i Google ----
function toGoogle(row, isNew) {
  const meta = JSON.stringify({ who: row.who || [], drop_by: row.drop_by, pick_by: row.pick_by, pick_time: row.pick_time });
  const ev = { summary: row.title, extendedProperties: { private: { lagistik: meta } } };
  if (row.time) {
    const end = row.end_time || addHour(row.time);
    ev.start = { dateTime: `${row.date}T${row.time}:00`, timeZone: TZ };
    ev.end = { dateTime: `${row.end_date || row.date}T${end}:00`, timeZone: TZ };
  } else {
    ev.start = { date: row.date };
    ev.end = { date: addDays(row.end_date || row.date, 1) };
  }
  if (isNew && (row.rep === "w" || row.rep === "2w")) ev.recurrence = ["RRULE:FREQ=WEEKLY" + (row.rep === "2w" ? ";INTERVAL=2" : "")];
  return ev;
}
function fromGoogle(it, hid, memberIds) {
  let meta = {};
  try { meta = JSON.parse((it.extendedProperties && it.extendedProperties.private && it.extendedProperties.private.lagistik) || "{}"); } catch (_) { meta = {}; }
  const okId = (x) => typeof x === "string" && (x === "" || x === "-" || memberIds.has(x));
  const row = {
    household_id: hid, title: it.summary || "(utan titel)", rep: "n", source: "google", external_id: it.id,
    recurring_id: it.recurringEventId || null, sync_state: null, deleted: false,
    who: Array.isArray(meta.who) ? meta.who.filter((x) => UUID.test(x) && memberIds.has(x)) : [],
    drop_by: okId(meta.drop_by) ? meta.drop_by : null, pick_by: okId(meta.pick_by) ? meta.pick_by : null,
    pick_time: typeof meta.pick_time === "string" && /^\d\d:\d\d$/.test(meta.pick_time) ? meta.pick_time : null,
  };
  if (it.start && it.start.dateTime) {
    const s = localParts(it.start.dateTime), e = localParts(it.end && it.end.dateTime ? it.end.dateTime : it.start.dateTime);
    Object.assign(row, { date: s.date, time: s.time, end_time: e.time, end_date: e.date !== s.date ? e.date : null, all_day: false });
  } else {
    const d = it.start && it.start.date, ed = it.end && it.end.date ? addDays(it.end.date, -1) : d;
    Object.assign(row, { date: d, time: null, end_time: null, end_date: ed !== d ? ed : null, all_day: true });
  }
  return row;
}
const SAME = ["title", "date", "time", "end_time", "end_date", "all_day", "recurring_id", "drop_by", "pick_by", "pick_time"];
function changed(a, b) { for (const k of SAME) if ((a[k] ?? null) !== (b[k] ?? null)) return true; return JSON.stringify(a.who || []) !== JSON.stringify(b.who || []); }

// ---- Synka ett hushåll ----
export async function syncHousehold(db, f, link) {
  const hid = link.household_id, cal = encodeURIComponent(link.calendar_id);
  const token = await accessToken(link, f);
  const stats = { pushed: 0, deleted: 0, added: 0, updated: 0, removed: 0 };
  // 1. Skicka ändringar från appen till Google
  const { data: pend, error: pe } = await db.from("events").select("*").eq("household_id", hid).eq("sync_state", "push");
  if (pe) throw pe;
  for (const row of pend || []) {
    if (row.deleted) {
      if (row.external_id) { try { await g(f, token, "DELETE", `/calendars/${cal}/events/${encodeURIComponent(row.external_id)}`); } catch (e) { if (e.status !== 404 && e.status !== 410) throw e; } }
      await db.from("events").delete().eq("id", row.id); stats.deleted++; continue;
    }
    if (row.external_id) {
      try { await g(f, token, "PATCH", `/calendars/${cal}/events/${encodeURIComponent(row.external_id)}`, toGoogle(row, false)); }
      catch (e) { if (e.status === 404 || e.status === 410) { await db.from("events").delete().eq("id", row.id); continue; } throw e; }
      await db.from("events").update({ sync_state: null }).eq("id", row.id);
    } else {
      const created = await g(f, token, "POST", `/calendars/${cal}/events`, toGoogle(row, true));
      if (created.recurrence) await db.from("events").delete().eq("id", row.id); // tillfällena hämtas i steg 2
      else await db.from("events").update({ sync_state: null, source: "google", external_id: created.id }).eq("id", row.id);
    }
    stats.pushed++;
  }
  // 2. Hämta från Google
  const now = new Date();
  const tMin = new Date(now.getTime() - DAYS_BACK * 864e5), tMax = new Date(now.getTime() + DAYS_AHEAD * 864e5);
  const items = []; let page = "";
  do {
    const q = new URLSearchParams({ singleEvents: "true", timeMin: tMin.toISOString(), timeMax: tMax.toISOString(), maxResults: "2500", showDeleted: "false" });
    if (page) q.set("pageToken", page);
    const j = await g(f, token, "GET", `/calendars/${cal}/events?` + q.toString());
    (j.items || []).forEach((it) => { if (it.status !== "cancelled") items.push(it); });
    page = j.nextPageToken || "";
  } while (page);
  const { data: mem } = await db.from("members").select("id").eq("household_id", hid);
  const memberIds = new Set((mem || []).map((m) => m.id));
  const { data: existing, error: ee } = await db.from("events").select("*").eq("household_id", hid).eq("source", "google");
  if (ee) throw ee;
  const byExt = new Map((existing || []).map((r) => [r.external_id, r]));
  const seen = new Set(), ups = [];
  for (const it of items) {
    const row = fromGoogle(it, hid, memberIds); if (!row.date) continue;
    seen.add(row.external_id);
    const old = byExt.get(row.external_id);
    if (old && (old.sync_state === "push" || old.deleted)) continue;
    if (!old) { ups.push(row); stats.added++; } else if (changed(row, old)) { ups.push(row); stats.updated++; }
  }
  for (let i = 0; i < ups.length; i += 200) {
    const { error } = await db.from("events").upsert(ups.slice(i, i + 200), { onConflict: "household_id,source,external_id" });
    if (error) throw error;
  }
  const minDate = tMin.toISOString().slice(0, 10), maxDate = tMax.toISOString().slice(0, 10);
  for (const r of existing || []) {
    if (seen.has(r.external_id) || r.sync_state === "push" || r.deleted) continue;
    if (r.date < minDate || r.date > maxDate) continue;
    await db.from("events").delete().eq("id", r.id); stats.removed++;
  }
  await db.from("google_link").update({ last_sync: new Date().toISOString(), last_error: null }).eq("household_id", hid);
  return stats;
}

// ---- Anrop ----
export async function handle(req, deps) {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const db = deps.db || createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
  const f = deps.fetch || fetch;
  let body = {}; try { body = await req.json(); } catch (_) { body = {}; }
  const action = body.action || "sync";

  if (action === "cron") {
    if (!env("CRON_KEY") || req.headers.get("x-cron-key") !== env("CRON_KEY")) return json({ error: "Fel nyckel" }, 401);
    const { data: links } = await db.from("google_link").select("*").not("calendar_id", "is", null).not("refresh_token", "is", null);
    const out = [];
    for (const link of links || []) {
      try { out.push(await syncHousehold(db, f, link)); }
      catch (e) { await db.from("google_link").update({ last_error: String(e.message || e) }).eq("household_id", link.household_id); out.push({ error: String(e.message || e) }); }
    }
    return json({ ok: true, households: out.length });
  }

  // Inloggad användare
  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  const { data: u } = await db.auth.getUser(token);
  const user = u && u.user; if (!user) return json({ error: "Inte inloggad" }, 401);
  const { data: me } = await db.from("members").select("household_id, role").eq("user_id", user.id).limit(1);
  if (!me || !me.length) return json({ error: "Ingen familj" }, 403);
  const hid = me[0].household_id, editor = me[0].role === "edit";
  const { data: links } = await db.from("google_link").select("*").eq("household_id", hid).limit(1);
  const link = links && links[0];

  try {
    if (action === "connect") {
      if (!editor) return json({ error: "Bara den som kan ändra får koppla kalendern" }, 403);
      if (!body.refresh_token) return json({ error: "Google skickade ingen behörighet. Försök igen." }, 400);
      const row = { household_id: hid, user_id: user.id, refresh_token: body.refresh_token, last_error: null, updated_at: new Date().toISOString() };
      const { error } = await db.from("google_link").upsert(row, { onConflict: "household_id" }); if (error) throw error;
      return json({ ok: true });
    }
    if (!link || !link.refresh_token) return json({ error: "Google Kalender är inte kopplad" }, 400);
    if (action === "calendars") {
      const t = await accessToken(link, f);
      const j = await g(f, t, "GET", "/users/me/calendarList?minAccessRole=writer");
      return json({ calendars: (j.items || []).map((c) => ({ id: c.id, name: c.summaryOverride || c.summary, primary: !!c.primary })) });
    }
    if (action === "select") {
      if (!editor) return json({ error: "Bara den som kan ändra får välja kalender" }, 403);
      await db.from("events").delete().eq("household_id", hid).eq("source", "google").is("sync_state", null);
      await db.from("events").update({ source: "google", sync_state: "push" }).eq("household_id", hid).is("source", null).eq("deleted", false); // allt i appen ska också in i Google
      const { error } = await db.from("google_link").update({ calendar_id: body.calendar_id, calendar_name: body.calendar_name || body.calendar_id }).eq("household_id", hid);
      if (error) throw error;
      const stats = await syncHousehold(db, f, { ...link, calendar_id: body.calendar_id });
      return json({ ok: true, stats });
    }
    if (action === "disconnect") {
      if (!editor) return json({ error: "Bara den som kan ändra får koppla bort" }, 403);
      await db.from("google_link").delete().eq("household_id", hid);
      await db.from("events").delete().eq("household_id", hid).eq("source", "google");
      return json({ ok: true });
    }
    if (action === "sync") {
      if (!link.calendar_id) return json({ error: "Ingen kalender vald" }, 400);
      return json({ ok: true, stats: await syncHousehold(db, f, link) });
    }
    return json({ error: "Okänd åtgärd" }, 400);
  } catch (e) {
    const msg = String(e.message || e);
    await db.from("google_link").update({ last_error: msg }).eq("household_id", hid);
    return json({ error: msg }, 500);
  }
}

if (globalThis.Deno && !globalThis.__LAGISTIK_TEST) Deno.serve((req) => handle(req, {}));
