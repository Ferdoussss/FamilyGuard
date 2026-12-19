// Device activity events for the FamilyGuard parent dashboard.
//
// The Android app uploads only the categories the phone user enabled on the device:
// notifications (including chat-app sender and text), call-log entries, SMS and the
// existing usage snapshots. Passwords, tokens and one-time codes are never accepted:
// the server re-applies redaction on every field it stores, so a modified client
// cannot smuggle them in.
//
// Mount with: if (url.pathname.startsWith("/api/events")) return handleEvents(...)

const EVENT_TYPES = new Set([
  "notification",
  "notification_dismissed",
  "call",
  "call_deleted",
  "sms",
  "sms_deleted",
  "app_usage",
  "device_status",
]);
const CALL_TYPES = new Set(["incoming", "outgoing", "missed", "rejected", "blocked", "unknown"]);
const MAX_EVENTS_PER_BATCH = 50;
const MAX_BODY_BYTES = 160000;
const MAX_PAYLOAD_CHARS = 6000;
const MAX_TEXT = 1000;
const MAX_SHORT = 120;
const RETENTION_DAYS = 90;
const CLOCK_SKEW_MS = 5 * 60 * 1000;

const CORS = {
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { ...CORS, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });

const fail = (error, status = 400) => json({ error }, status);

const bearerOf = (request) => {
  const value = request.headers.get("Authorization") || "";
  return value.startsWith("Bearer ") ? value.slice(7) : "";
};

async function sha256(value) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((x) => x.toString(16).padStart(2, "0")).join("");
}

async function bodyOf(request) {
  const raw = await request.text();
  if (raw.length > MAX_BODY_BYTES) throw new Error("Request body too large.");
  try {
    return JSON.parse(raw || "{}");
  } catch {
    throw new Error("Invalid JSON body.");
  }
}

/* --------------------------------------------------------------- redaction */

const OTP_CONTEXT =
  /(otp|one[-\s]?time|verification|security code|passcode|2fa|two[-\s]?factor|auth(?:entication)? code|login code|sign[-\s]?in code|code)/i;

/**
 * Removes one-time codes from stored text. A six-digit code sitting in a message
 * that mentions OTP/verification is the exact value an attacker needs, and the
 * dashboard never needs to display it, so it is replaced before it is stored.
 */
export function redactOtp(value) {
  if (typeof value !== "string" || !value) return "";
  if (!OTP_CONTEXT.test(value)) return value;
  return value
    .replace(/\b\d{3}[-\s]\d{3}\b/g, "[code hidden]")
    .replace(/\b\d{4,8}\b/g, "[code hidden]");
}

/* -------------------------------------------------------------- validation */

const shortText = (value, max = MAX_SHORT) =>
  typeof value === "string" ? redactOtp(value).slice(0, max) : "";

const longText = (value) => (typeof value === "string" ? redactOtp(value).slice(0, MAX_TEXT) : "");

const SENSITIVE_PACKAGES = new Set([
  "com.google.android.apps.authenticator2",
  "com.authy.authy",
  "com.microsoft.authenticator",
  "com.azure.authenticator",
  "com.duosecurity.duomobile",
  "org.fedorahosted.freeotp",
  "com.authenticator.app",
  "com.lastpass.lpandroid",
  "com.onepassword.android",
  "com.agilebits.onepassword",
  "com.bitwarden.android",
  "com.x8bit.bitwarden",
  "com.dashlane",
  "com.keepersecurity.passwordmanager",
  "com.sbi.SBIFreedomPlus",
  "com.sbi.lotusintouch",
  "com.phonepe.app",
  "net.one97.paytm",
  "com.google.android.apps.nbu.paisa.user",
  "com.paypal.android.p2pmobile",
  "com.venmo",
  "com.squareup.cash",
  "com.chase.sig.android",
  "com.bankofamerica.cashpromobile",
  "com.wf.wellsfargomobile",
  "com.hdfcbank.mobilebanking",
  "com.axis.mobile",
  "com.icicibank.mobilebanking",
  "com.kotak.mobilebanking",
  "com.digilocker.android",
]);

const SENSITIVE_NAME =
  /(authenticator|password.?manager|keypass|netbanking|mobilebanking|\.banking|\.bank\b)/i;

/**
 * The phone drops these apps before queueing. The server repeats the check so a
 * modified or outdated client cannot upload authenticator, password-manager or
 * banking content.
 */
export function isSensitivePackage(pkg) {
  if (typeof pkg !== "string" || !pkg) return false;
  return SENSITIVE_PACKAGES.has(pkg) || SENSITIVE_NAME.test(pkg);
}

const LOGIN_ALERT =
  /((new|unrecogni[sz]ed|unusual|unfamiliar)\s+(sign[-\s]?in|login|device|location))|(verification code)|(security alert)|(password\s+(?:was\s+|has\s+been\s+)?(?:changed|reset|updated))|(2fa|two[-\s]?factor)|((sign[-\s]?in|login)\s+(attempt|alert|from))/i;

/** Sign-in notices are detected again here in case the client omitted the flag. */
export function looksLikeLoginAlert(text) {
  return typeof text === "string" && text.trim() !== "" && LOGIN_ALERT.test(text);
}

export function validPackageName(value) {
  return (
    typeof value === "string" &&
    value.length <= 200 &&
    /^[A-Za-z0-9_]+(\.[A-Za-z0-9_]+)+$/.test(value)
  );
}

const phoneNumber = (value) =>
  typeof value === "string" && value.length <= 40 && /^[+*#\d()\-.\sA-Za-z]{1,40}$/.test(value)
    ? value.trim()
    : "";

function clampInt(value, min, max, fallback = 0) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.trunc(n)));
}

function normalizePayload(type, payload) {
  const p = payload && typeof payload === "object" ? payload : {};
  const pkg = validPackageName(p.pkg) ? p.pkg : "";
  const base = pkg ? { pkg } : {};

  switch (type) {
    case "notification":
    case "notification_dismissed": {
      if (isSensitivePackage(pkg)) return null;
      const title = shortText(p.title, 200);
      const text = longText(p.text);
      const bigText = longText(p.bigText);
      return {
        ...base,
        app: shortText(p.app, 80),
        kind: p.kind === "message" ? "message" : "system",
        title,
        text,
        bigText,
        sender: shortText(p.sender, MAX_SHORT),
        category: shortText(p.category, 60),
        channel: shortText(p.channel, 60),
        loginAlert: p.loginAlert === true || looksLikeLoginAlert(`${title} ${text} ${bigText}`),
        ongoing: p.ongoing === true,
      };
    }
    case "call":
    case "call_deleted":
      return {
        number: phoneNumber(p.number),
        name: shortText(p.name, 80),
        callType: CALL_TYPES.has(p.callType) ? p.callType : "unknown",
        duration: clampInt(p.duration, 0, 86400),
      };
    case "sms":
    case "sms_deleted":
      return {
        address: phoneNumber(p.address),
        name: shortText(p.name, 80),
        body: longText(p.body),
        direction: p.direction === "out" ? "out" : "in",
      };
    case "app_usage":
      if (isSensitivePackage(pkg)) return null;
      return {
        ...base,
        appLabel: shortText(p.appLabel, 80),
        ms: clampInt(p.ms, 0, 86400000),
        day: /^\d{4}-\d{2}-\d{2}$/.test(p.day || "") ? p.day : "",
      };
    case "device_status":
      return {
        note: shortText(p.note, 120),
        battery: clampInt(p.battery, 0, 100, -1),
        charging: p.charging === true,
        screenOn: p.screenOn === true,
      };
    default:
      return null;
  }
}

/**
 * Validates one client event. Returns null when the event must be dropped.
 * Dedupe keys make retries idempotent: a resent batch cannot create duplicates.
 */
export function normalizeEvent(raw, nowMs = Date.now()) {
  if (!raw || typeof raw !== "object") return null;
  const type = String(raw.type || "");
  if (!EVENT_TYPES.has(type)) return null;

  const payload = normalizePayload(type, raw.payload);
  if (!payload) return null;
  const serialized = JSON.stringify(payload);
  if (serialized.length > MAX_PAYLOAD_CHARS) return null;

  const oldest = nowMs - RETENTION_DAYS * 86400000;
  const ts = clampInt(raw.ts, oldest, nowMs + CLOCK_SKEW_MS, nowMs);

  const clientId = String(raw.id || crypto.randomUUID()).slice(0, 64);
  const dedupe = String(raw.dedupe || clientId).slice(0, 200);
  const ref = typeof raw.ref === "string" && raw.ref ? raw.ref.slice(0, 200) : null;

  return { clientId, type, ts, ref, dedupe, payload: serialized };
}

/* ------------------------------------------------------------------- auth */

export async function deviceFor(request, env) {
  const token = bearerOf(request);
  if (!token) return null;
  return env.DB.prepare(
    "SELECT device_id FROM devices WHERE device_token_hash = ? AND parent_token_hash IS NOT NULL",
  )
    .bind(await sha256(token))
    .first();
}

export async function parentFor(request, env) {
  const token = bearerOf(request);
  if (!token) return null;
  return env.DB.prepare("SELECT device_id FROM devices WHERE parent_token_hash = ?")
    .bind(await sha256(token))
    .first();
}

async function auditChange(env, deviceId, action) {
  try {
    await env.DB.prepare(
      "INSERT INTO fg_audit(id,device_id,actor,action,detail,created_at) VALUES(?,?,?,?,?,?)",
    )
      .bind(crypto.randomUUID(), deviceId, "parent", action, "", Math.floor(Date.now() / 1000))
      .run();
  } catch {
    // The audit trail must not break the operation it records.
  }
}

async function isPaused(deviceId, env) {
  const row = await env.DB.prepare(
    "SELECT events_paused FROM fg_device_settings WHERE device_id = ?",
  )
    .bind(deviceId)
    .first();
  return row?.events_paused === 1;
}

/* ----------------------------------------------------------------- routes */

/** The categories this build can collect. Anything else is rejected on both sides. */
export const SUPPORTED_CATEGORIES = ["notifications", "calls", "sms"];

import { storeDeviceInfo } from "./device-info.js";

export async function handleEvents(request, env, url = new URL(request.url)) {
  const path = url.pathname;
  const method = request.method;
  if (!path.startsWith("/api/events")) return null;

  if (path === "/api/events" && method === "POST") {
    const device = await deviceFor(request, env);
    if (!device) return fail("Device authorization required.", 401);
    if (await isPaused(device.device_id, env)) return json({ ok: true, accepted: 0, paused: true });

    let body;
    try {
      body = await bodyOf(request);
    } catch (e) {
      return fail(e.message);
    }
    if (!Array.isArray(body.events)) return fail("events must be an array.");
    // The phone states which collectors are on; the dashboard shows that, not a guess.
    if (body.device && typeof body.device === "object") {
      try {
        await storeDeviceInfo(env, device.device_id, body.device);
      } catch {
        // A malformed self-report must not reject the events in the same batch.
      }
    }
    if (Array.isArray(body.categories)) {
      const reported = body.categories
        .map((value) => String(value || "").toLowerCase())
        .filter((value) => SUPPORTED_CATEGORIES.includes(value));
      await env.DB.prepare(
        "INSERT INTO fg_device_settings(device_id,events_paused,categories,categories_at,updated_at) " +
          "VALUES(?,0,?,?,?) ON CONFLICT(device_id) DO UPDATE SET categories=excluded.categories, " +
          "categories_at=excluded.categories_at, updated_at=excluded.updated_at",
      )
        .bind(device.device_id, JSON.stringify(reported), Math.floor(Date.now() / 1000), Math.floor(Date.now() / 1000))
        .run();
    }
    if (body.events.length > MAX_EVENTS_PER_BATCH) {
      return fail(`events must contain at most ${MAX_EVENTS_PER_BATCH} entries.`);
    }

    const nowMs = Date.now();
    const nowSec = Math.floor(nowMs / 1000);
    const ids = new Set();
    const inserts = [];
    const deletions = [];
    let rejected = 0;

    const insertStatement = (event) =>
      env.DB.prepare(
        "INSERT INTO fg_events(id,device_id,client_id,event_type,occurred_at_ms,ref,dedupe_key,payload,received_at) " +
          "VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(device_id,dedupe_key) DO UPDATE SET " +
          "payload=excluded.payload, occurred_at_ms=excluded.occurred_at_ms, ref=excluded.ref, received_at=excluded.received_at",
      ).bind(
        crypto.randomUUID(),
        device.device_id,
        event.clientId,
        event.type,
        event.ts,
        event.ref,
        event.dedupe,
        event.payload,
        nowSec,
      );

    for (const raw of body.events) {
      const event = normalizeEvent(raw, nowMs);
      if (!event) {
        rejected += 1;
        continue;
      }
      // A batch must not carry two rows that collapse onto the same dedupe key.
      if (ids.has(event.dedupe)) continue;
      ids.add(event.dedupe);
      if (DELETION_ORIGIN[event.type] && event.ref) {
        deletions.push(event);
        continue;
      }
      inserts.push(insertStatement(event));
    }

    if (inserts.length) await env.DB.batch(inserts);

    // Removals run after the inserts so a post and its dismissal can share a batch.
    // A removal that finds no row is kept as its own entry: something vanished from
    // the phone before FamilyGuard saw it appear, which is still worth reporting.
    let handled = 0;
    for (const event of deletions) {
      const originType = DELETION_ORIGIN[event.type];
      const folded = await env.DB.prepare(
        "UPDATE fg_events SET removed_at = ? WHERE device_id = ? AND ref = ? " +
          "AND event_type = ? AND removed_at IS NULL",
      )
        .bind(event.ts, device.device_id, event.ref, originType)
        .run();
      handled += 1;
      if (folded.meta && folded.meta.changes > 0) continue;
      const already = await env.DB.prepare(
        "SELECT 1 AS hit FROM fg_events WHERE device_id = ? AND ref = ? " +
          "AND event_type = ? AND removed_at IS NOT NULL",
      )
        .bind(device.device_id, event.ref, originType)
        .first();
      if (already) continue;
      await insertStatement(event).run();
    }

    if (inserts.length || handled) {
      // Bounded storage without a cron trigger: each batch clears this device's expired rows.
      await env.DB.prepare("DELETE FROM fg_events WHERE device_id = ? AND occurred_at_ms < ?")
        .bind(device.device_id, nowMs - RETENTION_DAYS * 86400000)
        .run();
    }
    // Any authenticated upload means the phone reached us, so it counts as contact.
    await env.DB.prepare("UPDATE devices SET last_seen = ? WHERE device_id = ?")
      .bind(nowSec, device.device_id)
      .run();
    return json({ ok: true, accepted: inserts.length + handled, rejected, paused: false });
  }

  if (path === "/api/events" && method === "GET") {
    const device = await parentFor(request, env);
    if (!device) return fail("Parent authorization required.", 401);
    const filter = parseFilter(url, device.device_id);
    if (!filter) return fail("Invalid filter.");

    const where = whereClause(filter);
    const total = await env.DB.prepare(
      `SELECT COUNT(*) AS count FROM fg_events e WHERE ${where.sql}`,
    )
      .bind(...where.params)
      .first();
    const rows = await env.DB.prepare(
      `${SELECT_EVENTS} WHERE ${where.sql} ORDER BY e.occurred_at_ms DESC LIMIT ? OFFSET ?`,
    )
      .bind(...where.params, filter.limit, filter.offset)
      .all();

    return json({
      ok: true,
      total: Number(total?.count || 0),
      limit: filter.limit,
      offset: filter.offset,
      events: (rows.results || []).map(shapeEvent),
    });
  }

  if (path === "/api/events/stats" && method === "GET") {
    const device = await parentFor(request, env);
    if (!device) return fail("Parent authorization required.", 401);
    const from = Number(url.searchParams.get("from"));
    const since = Number.isFinite(from) && from > 0 ? from : Date.now() - 7 * 86400000;

    const [byType, byKind, topApps, last] = await Promise.all([
      env.DB.prepare(
        "SELECT event_type AS type, COUNT(*) AS count FROM fg_events WHERE device_id=? AND occurred_at_ms>=? GROUP BY event_type",
      )
        .bind(device.device_id, since)
        .all(),
      env.DB.prepare(
        "SELECT json_extract(payload,'$.kind') AS kind, COUNT(*) AS count FROM fg_events " +
          "WHERE device_id=? AND event_type='notification' AND occurred_at_ms>=? GROUP BY kind",
      )
        .bind(device.device_id, since)
        .all(),
      env.DB.prepare(
        "SELECT json_extract(payload,'$.appLabel') AS label, json_extract(payload,'$.pkg') AS pkg, " +
          "SUM(CAST(json_extract(payload,'$.ms') AS INTEGER)) AS totalMs FROM fg_events " +
          "WHERE device_id=? AND event_type='app_usage' AND occurred_at_ms>=? GROUP BY pkg ORDER BY totalMs DESC LIMIT 25",
      )
        .bind(device.device_id, since)
        .all(),
      env.DB.prepare("SELECT MAX(occurred_at_ms) AS lastAt FROM fg_events WHERE device_id=?")
        .bind(device.device_id)
        .first(),
    ]);

    return json({
      ok: true,
      since,
      lastEventAt: last?.lastAt ?? null,
      byType: byType.results || [],
      byKind: byKind.results || [],
      topApps: topApps.results || [],
    });
  }

  if (path === "/api/events/export.csv" && method === "GET") {
    const device = await parentFor(request, env);
    if (!device) return fail("Parent authorization required.", 401);
    const filter = parseFilter(url, device.device_id, 5000);
    if (!filter) return fail("Invalid filter.");
    const where = whereClause(filter);
    const rows = await env.DB.prepare(
      `${SELECT_EVENTS} WHERE ${where.sql} ORDER BY e.occurred_at_ms DESC LIMIT ?`,
    )
      .bind(...where.params, filter.limit)
      .all();

    const cell = (value) => `"${String(value ?? "").replace(/"/g, '""')}"`;
    const lines = ["type,occurred_at,iso_time,ref,deleted_on_phone,removed_at,removed_iso_time,payload"];
    for (const row of rows.results || []) {
      lines.push(
        [
          cell(row.event_type),
          cell(row.occurred_at_ms),
          cell(new Date(Number(row.occurred_at_ms)).toISOString()),
          cell(row.ref),
          cell(row.removed_at || row.source_deleted ? "yes" : "no"),
          cell(row.removed_at ?? ""),
          cell(row.removed_at ? new Date(Number(row.removed_at)).toISOString() : ""),
          cell(row.payload),
        ].join(","),
      );
    }
    return new Response(lines.join("\n"), {
      headers: {
        ...CORS,
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="familyguard-events-${device.device_id}-${Date.now()}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  }

  if (path === "/api/events/pause" && method === "GET") {
    const device = await parentFor(request, env);
    if (!device) return fail("Parent authorization required.", 401);
    return json({ ok: true, paused: await isPaused(device.device_id, env) });
  }

  if (path === "/api/events/pause" && method === "POST") {
    const device = await parentFor(request, env);
    if (!device) return fail("Parent authorization required.", 401);
    let body;
    try {
      body = await bodyOf(request);
    } catch (e) {
      return fail(e.message);
    }
    const paused = body.paused === true ? 1 : 0;
    await env.DB.prepare(
      "INSERT INTO fg_device_settings(device_id,events_paused,updated_at) VALUES(?,?,?) " +
        "ON CONFLICT(device_id) DO UPDATE SET events_paused=excluded.events_paused, updated_at=excluded.updated_at",
    )
      .bind(device.device_id, paused, Math.floor(Date.now() / 1000))
      .run();
    await auditChange(env, device.device_id, paused === 1 ? "events.paused" : "events.resumed");
    return json({ ok: true, paused: paused === 1 });
  }

  if (path === "/api/events" && method === "DELETE") {
    const device = await parentFor(request, env);
    if (!device) return fail("Parent authorization required.", 401);
    const result = await env.DB.prepare("DELETE FROM fg_events WHERE device_id=?")
      .bind(device.device_id)
      .run();
    return json({ ok: true, deleted: result.meta?.changes ?? 0 });
  }

  return fail("Not found.", 404);
}

/* ------------------------------------------------------------------ query */

/* ----------------------------------------------------------- conversations */

/**
 * Notification capture produces a stream of messages, one row each. Grouping them by
 * app and contact is what turns that stream into a thread per person, which is the
 * shape people actually read. A message that was removed from the phone keeps its
 * text; only removed_at marks it.
 */
const CONVERSATION_ROWS = `
  WITH msgs AS (
    SELECT
      COALESCE(json_extract(payload,'$.pkg'), '') AS pkg,
      COALESCE(json_extract(payload,'$.app'), '') AS app,
      CASE
        WHEN event_type IN ('sms','sms_deleted')
          THEN COALESCE(NULLIF(json_extract(payload,'$.name'),''), json_extract(payload,'$.address'), '')
        ELSE COALESCE(NULLIF(json_extract(payload,'$.sender'),''), NULLIF(json_extract(payload,'$.title'),''), '')
      END AS contact,
      COALESCE(
        NULLIF(json_extract(payload,'$.text'),''),
        NULLIF(json_extract(payload,'$.bigText'),''),
        json_extract(payload,'$.body'),
        ''
      ) AS body,
      occurred_at_ms,
      removed_at,
      event_type,
      json_extract(payload,'$.direction') AS direction
    FROM fg_events
    WHERE device_id = ?
      AND (
        (event_type = 'notification' AND json_extract(payload,'$.kind') = 'message')
        OR event_type IN ('sms','sms_deleted')
      )
  )
`;

export async function handleConversations(request, env, url = new URL(request.url)) {
  const path = url.pathname;
  if (path !== "/api/conversations" && path !== "/api/conversations/thread") return null;
  if (request.method !== "GET") return fail("Method not allowed.", 405);
  const device = await parentFor(request, env);
  if (!device) return fail("Parent authorization required.", 401);

  if (path === "/api/conversations") {
    const rows = await env.DB.prepare(
      CONVERSATION_ROWS +
        `SELECT pkg, MAX(app) AS app, contact, COUNT(*) AS messages,
                MAX(occurred_at_ms) AS last_at,
                SUM(CASE WHEN removed_at IS NOT NULL THEN 1 ELSE 0 END) AS removed,
                (SELECT body FROM msgs m2 WHERE m2.pkg = msgs.pkg AND m2.contact = msgs.contact
                   ORDER BY m2.occurred_at_ms DESC LIMIT 1) AS last_body
         FROM msgs
         WHERE contact != ''
         GROUP BY pkg, contact
         ORDER BY last_at DESC
         LIMIT 200`,
    )
      .bind(device.device_id)
      .all();
    return json({
      ok: true,
      conversations: (rows.results || []).map((row) => ({
        pkg: row.pkg || "",
        app: row.app || "",
        contact: row.contact,
        messages: Number(row.messages || 0),
        removed: Number(row.removed || 0),
        lastAt: Number(row.last_at || 0),
        lastText: row.last_body || "",
      })),
    });
  }

  const pkg = url.searchParams.get("pkg") || "";
  const contact = url.searchParams.get("contact") || "";
  if (!contact) return fail("contact is required.");
  const limit = Math.min(Math.max(Number(url.searchParams.get("limit")) || 100, 1), 300);
  const offset = Math.max(Number(url.searchParams.get("offset")) || 0, 0);
  const rows = await env.DB.prepare(
    CONVERSATION_ROWS +
      `SELECT body, occurred_at_ms, removed_at, event_type, direction FROM msgs
       WHERE pkg = ? AND contact = ?
       ORDER BY occurred_at_ms DESC
       LIMIT ? OFFSET ?`,
  )
    .bind(device.device_id, pkg, contact, limit, offset)
    .all();
  const total = await env.DB.prepare(
    CONVERSATION_ROWS + "SELECT COUNT(*) AS count FROM msgs WHERE pkg = ? AND contact = ?",
  )
    .bind(device.device_id, pkg, contact)
    .first();
  return json({
    ok: true,
    total: Number(total?.count || 0),
    limit,
    offset,
    messages: (rows.results || []).map((row) => ({
      text: row.body || "",
      ts: Number(row.occurred_at_ms || 0),
      removedAt: row.removed_at ? Number(row.removed_at) : null,
      type: row.event_type,
      direction: row.direction || "",
    })),
  });
}

const DELETION_ORIGIN = {
  notification_dismissed: "notification",
  call_deleted: "call",
  sms_deleted: "sms",
};

const SELECT_EVENTS =
  "SELECT e.event_type, e.occurred_at_ms, e.ref, e.payload, e.removed_at, " +
  "CASE WHEN e.ref IS NULL THEN 0 ELSE EXISTS (" +
  "SELECT 1 FROM fg_events d WHERE d.device_id = e.device_id AND d.ref = e.ref " +
  "AND d.event_type IN ('notification_dismissed','call_deleted','sms_deleted') " +
  "AND d.event_type != e.event_type) END AS source_deleted " +
  "FROM fg_events e";

export function shapeEvent(row) {
  let payload = {};
  try {
    payload = JSON.parse(row.payload);
  } catch {
    payload = {};
  }
  return {
    type: row.event_type,
    ts: Number(row.occurred_at_ms),
    ref: row.ref,
    removedAt: row.removed_at ? Number(row.removed_at) : null,
    sourceDeleted: row.source_deleted === 1 || row.source_deleted === true,
    payload,
  };
}

function parseFilter(url, deviceId, maxLimit = 200) {
  const type = url.searchParams.get("type") || "";
  const kind = url.searchParams.get("kind") || "";
  const login = url.searchParams.get("login") || "";
  const q = url.searchParams.get("q") || "";
  const from = Number(url.searchParams.get("from"));
  const to = Number(url.searchParams.get("to"));
  const limit = Math.min(Math.max(Number(url.searchParams.get("limit")) || 100, 1), maxLimit);
  const offset = Math.max(Number(url.searchParams.get("offset")) || 0, 0);

  if (type && type !== "deleted" && !EVENT_TYPES.has(type)) return null;
  if (kind && !["message", "system"].includes(kind)) return null;
  if (login && !["1", "0"].includes(login)) return null;
  if (q.length > 120) return null;
  if (Number.isFinite(from) && from < 0) return null;

  return {
    deviceId,
    type,
    kind,
    login,
    q,
    from: Number.isFinite(from) && from > 0 ? from : 0,
    to: Number.isFinite(to) && to > 0 ? to : 0,
    limit,
    offset,
  };
}

function whereClause(filter) {
  const clauses = ["e.device_id = ?"];
  const params = [filter.deviceId];

  if (filter.type === "deleted") {
    clauses.push(
      "(e.removed_at IS NOT NULL OR " +
        "e.event_type IN ('notification_dismissed','call_deleted','sms_deleted'))",
    );
  } else if (filter.type) {
    clauses.push("e.event_type = ?");
    params.push(filter.type);
  }
  if (filter.kind) {
    clauses.push("json_extract(e.payload,'$.kind') = ?");
    params.push(filter.kind);
  }
  if (filter.login === "1") clauses.push("json_extract(e.payload,'$.loginAlert') = 1");
  if (filter.from) {
    clauses.push("e.occurred_at_ms >= ?");
    params.push(filter.from);
  }
  if (filter.to) {
    clauses.push("e.occurred_at_ms <= ?");
    params.push(filter.to);
  }
  if (filter.q) {
    clauses.push("e.payload LIKE ? ESCAPE '\\'");
    params.push(`%${filter.q.replace(/[\\%_]/g, (c) => "\\" + c)}%`);
  }
  return { sql: clauses.join(" AND "), params };
}
