// Lagistik – serverfunktion för aviseringar (web push).
// Körs hos Supabase (Edge Function) med namnet "push". Anropas av appen och av ett schema varje minut.
// Ingen extern push-tjänst behövs: nycklar och kryptering görs här med webbläsarstandarden Web Crypto.
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const env = (k) => (globalThis.Deno ? Deno.env.get(k) : process.env[k]);
const TZ = "Europe/Stockholm";
const SUBJECT = "https://karljimmie.github.io/lagistik/";
const DEF = { job: true, event: true, morning: true, change: true, lead: 30, mt: "06:45" };
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-key",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...cors, "Content-Type": "application/json" } });

// ---------- base64url och bytes ----------
const te = new TextEncoder();
export const b64u = (buf) => {
  const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = ""; for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
export const unb64u = (s) => {
  s = String(s).replace(/-/g, "+").replace(/_/g, "/"); while (s.length % 4) s += "=";
  const bin = atob(s); const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i); return out;
};
const cat = (...a) => { const n = a.reduce((x, y) => x + y.length, 0); const o = new Uint8Array(n); let p = 0; for (const x of a) { o.set(x, p); p += x.length; } return o; };
const subtle = () => globalThis.crypto.subtle;
async function hmac(key, data) {
  const k = await subtle().importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await subtle().sign("HMAC", k, data));
}

// ---------- VAPID (serverns nyckelpar) ----------
export async function newVapid() {
  const kp = await subtle().generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  const jwk = await subtle().exportKey("jwk", kp.privateKey);
  const raw = new Uint8Array(await subtle().exportKey("raw", kp.publicKey));
  return { public_key: b64u(raw), private_jwk: jwk };
}
export async function vapidAuth(endpoint, vapid, now = Date.now()) {
  const aud = new URL(endpoint).origin;
  const head = b64u(te.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const body = b64u(te.encode(JSON.stringify({ aud, exp: Math.floor(now / 1000) + 3600, sub: SUBJECT })));
  const key = await subtle().importKey("jwk", { ...vapid.private_jwk, key_ops: ["sign"], ext: true }, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const sig = new Uint8Array(await subtle().sign({ name: "ECDSA", hash: "SHA-256" }, key, te.encode(head + "." + body)));
  return "vapid t=" + head + "." + body + "." + b64u(sig) + ", k=" + vapid.public_key;
}

// ---------- Kryptering av meddelandet (RFC 8291, aes128gcm) ----------
// fixed: bara för test (känd nyckel och salt)
export async function encrypt(payload, p256dh, authSecret, fixed) {
  const ua = unb64u(p256dh), auth = unb64u(authSecret);
  let asKeys, asPub, salt;
  if (fixed) {
    asPub = unb64u(fixed.pub); salt = unb64u(fixed.salt);
    const jwk = { kty: "EC", crv: "P-256", d: fixed.priv, x: b64u(asPub.slice(1, 33)), y: b64u(asPub.slice(33, 65)), ext: true };
    asKeys = { privateKey: await subtle().importKey("jwk", jwk, { name: "ECDH", namedCurve: "P-256" }, false, ["deriveBits"]) };
  } else {
    asKeys = await subtle().generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
    asPub = new Uint8Array(await subtle().exportKey("raw", asKeys.publicKey));
    salt = globalThis.crypto.getRandomValues(new Uint8Array(16));
  }
  const uaKey = await subtle().importKey("raw", ua, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const ecdh = new Uint8Array(await subtle().deriveBits({ name: "ECDH", public: uaKey }, asKeys.privateKey, 256));
  const prkKey = await hmac(auth, ecdh);
  const ikm = await hmac(prkKey, cat(te.encode("WebPush: info\0"), ua, asPub, new Uint8Array([1])));
  const prk = await hmac(salt, ikm);
  const cek = (await hmac(prk, cat(te.encode("Content-Encoding: aes128gcm\0"), new Uint8Array([1])))).slice(0, 16);
  const nonce = (await hmac(prk, cat(te.encode("Content-Encoding: nonce\0"), new Uint8Array([1])))).slice(0, 12);
  const k = await subtle().importKey("raw", cek, { name: "AES-GCM" }, false, ["encrypt"]);
  const plain = cat(typeof payload === "string" ? te.encode(payload) : payload, new Uint8Array([2]));
  const ct = new Uint8Array(await subtle().encrypt({ name: "AES-GCM", iv: nonce }, k, plain));
  const rs = new Uint8Array([0, 0, 16, 0]);
  return cat(salt, rs, new Uint8Array([asPub.length]), asPub, ct);
}

export async function sendPush(f, sub, vapid, msg) {
  const body = await encrypt(JSON.stringify(msg), sub.p256dh, sub.auth);
  const r = await f(sub.endpoint, {
    method: "POST",
    headers: { Authorization: await vapidAuth(sub.endpoint, vapid), "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream", TTL: "3600", Urgency: "high" },
    body,
  });
  return r.status;
}

// ---------- Tid i Sverige ----------
export function local(now) {
  const p = new Intl.DateTimeFormat("sv-SE", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(new Date(now));
  const g = (t) => p.find((x) => x.type === t).value;
  return { day: g("year") + "-" + g("month") + "-" + g("day"), hm: (g("hour") === "24" ? "00" : g("hour")) + ":" + g("minute") };
}
const prefsOf = (s) => ({ ...DEF, ...(s.prefs || {}) });

// Vilka köposter ska skickas till en viss telefon nu?
export function dueFor(sub, items, sentKeys, now, ids) {
  const p = prefsOf(sub), L = local(now), out = [];
  const mine = ids || new Set([sub.member_id]);
  for (const it of items) {
    if (!mine.has(it.member_id) || sentKeys.has(it.key)) continue;
    if (it.kind === "morning") {
      if (p.morning && it.day === L.day && L.hm >= (p.mt || "06:45") && L.hm < "11:00") out.push(it);
    } else if ((it.kind === "job" && p.job) || (it.kind === "event" && p.event)) {
      if (!it.at) continue;
      const at = Date.parse(it.at), lead = Math.max(0, +p.lead || 30) * 60000;
      if (now >= at - lead && now < at) out.push(it);
    }
  }
  return out;
}

async function getVapid(db) {
  const { data } = await db.from("push_vapid").select("*").eq("id", 1).limit(1);
  if (data && data[0]) return data[0];
  const v = await newVapid();
  const { error } = await db.from("push_vapid").insert({ id: 1, ...v });
  if (error) { const again = await db.from("push_vapid").select("*").eq("id", 1).limit(1); if (again.data && again.data[0]) return again.data[0]; throw error; }
  return v;
}

async function deliver(db, f, vapid, sub, msg) {
  try {
    const st = await sendPush(f, sub, vapid, msg);
    if (st === 404 || st === 410) { await db.from("push_subs").delete().eq("id", sub.id); return "borta"; }
    if (st >= 300) { await db.from("push_subs").update({ last_error: "Svar " + st }).eq("id", sub.id); return "fel"; }
    await db.from("push_subs").update({ last_ok: new Date().toISOString(), last_error: null }).eq("id", sub.id);
    return "ok";
  } catch (e) {
    await db.from("push_subs").update({ last_error: String(e && e.message || e) }).eq("id", sub.id);
    return "fel";
  }
}
const clip = (s, n) => { s = String(s || ""); return s.length > n ? s.slice(0, n - 1) + "…" : s; };

export async function handle(req, deps = {}) {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const db = deps.db || createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
  const f = deps.fetch || fetch;
  const now = deps.now || Date.now();
  let body = {}; try { body = await req.json(); } catch (_) { body = {}; }
  const action = body.action || "";

  try {
    if (action === "cron") {
      if (!env("CRON_KEY") || req.headers.get("x-cron-key") !== env("CRON_KEY")) return json({ error: "Fel nyckel" }, 401);
      const { data: subs } = await db.from("push_subs").select("*");
      if (!subs || !subs.length) return json({ ok: true, sent: 0 });
      const vapid = await getVapid(db);
      const L = local(now);
      const from = local(now - 864e5).day;
      let sent = 0;
      const { data: links } = await db.from("helper_links").select("household_id, member_id, user_id").not("user_id", "is", null);
      const cache = {};
      const itemsFor = async (hid) => {
        if (!cache[hid]) { const { data } = await db.from("push_queue").select("*").eq("household_id", hid).gte("day", from); cache[hid] = data || []; }
        return cache[hid];
      };
      for (const s of subs) {
        const ids = new Set(), hh = new Set();
        if (s.member_id && s.household_id) { ids.add(s.member_id); hh.add(s.household_id); }
        for (const l of links || []) if (l.user_id === s.user_id) { ids.add(l.member_id); hh.add(l.household_id); }
        if (!ids.size) continue;
        let items = [];
        for (const hid of hh) items = items.concat(await itemsFor(hid));
        if (!items.length) continue;
        const { data: done } = await db.from("push_sent").select("key").eq("sub_id", s.id);
        const keys = new Set((done || []).map((x) => x.key));
        for (const it of dueFor(s, items, keys, now, ids)) {
          const k = it.household_id ? it.household_id.slice(0, 8) + "|" + it.key : it.key;
          if (keys.has(k)) continue;
          keys.add(k);
          await db.from("push_sent").insert({ sub_id: s.id, key: k });
          const r = await deliver(db, f, vapid, s, { title: clip(it.title, 120), body: clip(it.body, 600), tag: it.key.slice(0, 60), kind: it.kind });
          if (r === "ok") sent++;
          if (r === "borta") break;
        }
      }
      // Städa: gamla köposter och gammal logg
      await db.from("push_queue").delete().lt("day", from);
      await db.from("push_sent").delete().lt("sent_at", new Date(now - 3 * 864e5).toISOString());
      return json({ ok: true, sent, day: L.day });
    }

    // Inloggad användare
    const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    const { data: u } = await db.auth.getUser(token);
    const user = u && u.user; if (!user) return json({ error: "Inte inloggad" }, 401);
    const { data: me, error: me_err } = await db.from("members").select("id, household_id, role, name").eq("user_id", user.id).limit(1);
    if (me_err) throw me_err;
    let hid = null, mid = null;
    if (me && me.length) { hid = me[0].household_id; mid = me[0].id; }
    else {
      const { data: hl } = await db.from("helper_links").select("member_id").eq("user_id", user.id).limit(1);
      if (!hl || !hl.length) return json({ error: "Ingen familj" }, 403);
    }

    if (action === "key") { const v = await getVapid(db); return json({ key: v.public_key }); }

    if (action === "subscribe") {
      const s = body.sub || {}; const k = s.keys || {};
      if (!/^https:\/\//.test(s.endpoint || "") || !k.p256dh || !k.auth) return json({ error: "Ogiltig prenumeration" }, 400);
      const row = { household_id: hid, user_id: user.id, member_id: mid, endpoint: s.endpoint, p256dh: k.p256dh, auth: k.auth, prefs: { ...DEF, ...(body.prefs || {}) }, last_error: null };
      const { error } = await db.from("push_subs").upsert(row, { onConflict: "endpoint" }); if (error) throw error;
      return json({ ok: true });
    }
    if (action === "prefs") {
      const { error } = await db.from("push_subs").update({ prefs: { ...DEF, ...(body.prefs || {}) } }).eq("endpoint", String(body.endpoint || "")).eq("user_id", user.id);
      if (error) throw error; return json({ ok: true });
    }
    if (action === "unsubscribe") {
      await db.from("push_subs").delete().eq("endpoint", String(body.endpoint || "")).eq("user_id", user.id);
      return json({ ok: true });
    }
    if (action === "status") {
      const { data } = await db.from("push_subs").select("prefs, last_ok, last_error").eq("endpoint", String(body.endpoint || "")).eq("user_id", user.id).limit(1);
      return json({ on: !!(data && data[0]), sub: data && data[0] || null });
    }
    if (action === "test") {
      const vapid = await getVapid(db);
      let q = db.from("push_subs").select("*").eq("user_id", user.id);
      if (body.endpoint) q = q.eq("endpoint", String(body.endpoint));
      const { data: subs } = await q;
      if (!subs || !subs.length) return json({ error: "Aviseringar är inte på för den här telefonen" }, 400);
      const res = [];
      for (const s of subs) res.push(await deliver(db, f, vapid, s, { title: "Lagistik", body: "Det fungerar! Så här ser en avisering ut.", tag: "test" }));
      return json({ ok: res.includes("ok"), result: res });
    }
    if (action === "notify") {
      if (!mid || me[0].role !== "edit") return json({ error: "Bara den som får ändra kan skicka" }, 403);
      const to = Array.isArray(body.to) ? body.to.slice(0, 20).map(String) : [];
      if (!to.length) return json({ ok: true, sent: 0 });
      const { data: fam } = await db.from("members").select("id").eq("household_id", hid);
      const ok = new Set((fam || []).map((m) => m.id));
      const { data: own } = await db.from("push_subs").select("*").eq("household_id", hid);
      const { data: hl } = await db.from("helper_links").select("member_id, user_id").eq("household_id", hid);
      const helperOf = {};
      for (const l of hl || []) if (l.user_id && to.includes(l.member_id) && ok.has(l.member_id)) helperOf[l.user_id] = l.member_id;
      const hu = Object.keys(helperOf);
      const { data: hsubs } = hu.length ? await db.from("push_subs").select("*").in("user_id", hu) : { data: [] };
      const seen = new Set(), cand = [];
      for (const s of (own || []).concat(hsubs || [])) { if (!seen.has(s.id)) { seen.add(s.id); cand.push(s); } }
      const vapid = await getVapid(db);
      let sent = 0;
      for (const s of cand) {
        if (s.user_id === user.id || !prefsOf(s).change) continue;
        const target = (s.household_id === hid && ok.has(s.member_id) && to.includes(s.member_id)) ? s.member_id : helperOf[s.user_id];
        if (!target) continue;
        const msgs = (body.msgs && body.msgs[target]) || null;
        const title = clip(msgs ? msgs.title : body.title, 120), text = clip(msgs ? msgs.body : body.body, 600);
        if (!title) continue;
        if ((await deliver(db, f, vapid, s, { title, body: text, tag: "change-" + Date.now(), kind: "change" })) === "ok") sent++;
      }
      return json({ ok: true, sent });
    }
    return json({ error: "Okänd åtgärd" }, 400);
  } catch (e) {
    return json({ error: String(e && e.message || e) }, 500);
  }
}

if (globalThis.Deno && !globalThis.__LAGISTIK_TEST) Deno.serve((req) => handle(req, {}));
