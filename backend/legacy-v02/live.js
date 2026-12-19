import { parentFor, shapeEvent } from "./events.js";

/**
 * Live view for the parent dashboard.
 *
 * EventSource cannot send an Authorization header, so the parent exchanges its bearer
 * token for a short-lived ticket signed with the device's own parent-token hash. The
 * token itself never appears in a URL, and a leaked ticket is dead in two minutes.
 */

const TICKET_TTL_MS = 120_000;
const STREAM_MS = 45_000;
const POLL_MS = 6_000;
const ONLINE_MS = 180_000;
const DELAYED_MS = 900_000;

const cors = {
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...cors, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}

function fail(error, status = 400) {
  return json({ error }, status);
}

function bearerOf(request) {
  const header = request.headers.get("Authorization") || "";
  return header.startsWith("Bearer ") ? header.slice(7).trim() : "";
}

function base64url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function hmac(secret, data) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(data));
  return base64url(new Uint8Array(signature));
}

/** Length-independent comparison so a ticket cannot be guessed byte by byte. */
function sameSecret(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export function statusOf(row, now, paused) {
  const lastSeen = Number(row?.last_seen || 0) * 1000;
  if (!lastSeen) return { state: "never", lastSeen: 0, paused: !!paused };
  const age = now - lastSeen;
  const state = age <= ONLINE_MS ? "online" : age <= DELAYED_MS ? "delayed" : "offline";
  return { state, lastSeen, paused: !!paused, ageMs: age };
}

async function pausedFor(env, deviceId) {
  const row = await env.DB.prepare("SELECT events_paused FROM fg_device_settings WHERE device_id = ?")
    .bind(deviceId)
    .first();
  return row ? Number(row.events_paused) === 1 : false;
}

async function eventsSince(env, deviceId, since, limit = 50) {
  const rows = await env.DB.prepare(
    "SELECT id, event_type, occurred_at_ms, ref, payload, removed_at FROM fg_events " +
      "WHERE device_id = ? AND occurred_at_ms > ? ORDER BY occurred_at_ms ASC LIMIT ?",
  )
    .bind(deviceId, since, limit)
    .all();
  return (rows.results || []).map((row) => ({ id: row.id, ...shapeEvent(row) }));
}

export async function handleLive(request, env, url = new URL(request.url)) {
  const path = url.pathname;

  if (path === "/api/live/ticket") {
    if (request.method !== "POST") return fail("Method not allowed.", 405);
    const device = await parentFor(request, env);
    if (!device) return fail("Parent authorization required.", 401);
    const row = await env.DB.prepare("SELECT parent_token_hash FROM devices WHERE device_id = ?")
      .bind(device.device_id)
      .first();
    if (!row?.parent_token_hash) return fail("Parent authorization required.", 401);
    const exp = Date.now() + TICKET_TTL_MS;
    const sig = await hmac(row.parent_token_hash, `${device.device_id}.${exp}`);
    return json({ ok: true, deviceId: device.device_id, exp, sig, ttlMs: TICKET_TTL_MS });
  }

  if (path === "/api/live/state") {
    if (request.method !== "GET") return fail("Method not allowed.", 405);
    const device = await parentFor(request, env);
    if (!device) return fail("Parent authorization required.", 401);
    const row = await env.DB.prepare("SELECT device_id, last_seen, created_at FROM devices WHERE device_id = ?")
      .bind(device.device_id)
      .first();
    const now = Date.now();
    const since = Math.max(Number(url.searchParams.get("since")) || 0, 0);
    const events = await eventsSince(env, device.device_id, since);
    return json({
      ok: true,
      now,
      status: statusOf(row, now, await pausedFor(env, device.device_id)),
      cursor: events.length ? events[events.length - 1].ts : since,
      events,
    });
  }

  if (path === "/api/live/stream") {
    if (request.method !== "GET") return fail("Method not allowed.", 405);
    const deviceId = url.searchParams.get("d") || "";
    const exp = Number(url.searchParams.get("e") || 0);
    const sig = url.searchParams.get("s") || "";
    if (!deviceId || !exp || !sig) return fail("Ticket required.", 401);
    if (Date.now() > exp) return fail("Ticket expired. Request a new one.", 401);
    const row = await env.DB.prepare("SELECT device_id, parent_token_hash, last_seen FROM devices WHERE device_id = ?")
      .bind(deviceId)
      .first();
    if (!row?.parent_token_hash) return fail("Ticket rejected.", 401);
    const expected = await hmac(row.parent_token_hash, `${deviceId}.${exp}`);
    if (!sameSecret(expected, sig)) return fail("Ticket rejected.", 401);

    const since = Math.max(Number(url.searchParams.get("since")) || 0, 0);
    const { readable, writable } = new TransformStream();
    const writer = writable.getWriter();
    const encoder = new TextEncoder();

    const pump = async () => {
      const started = Date.now();
      let cursor = since;
      try {
        await writer.write(encoder.encode("retry: 5000\n\n"));
        while (Date.now() - started < STREAM_MS) {
          const fresh = await eventsSince(env, deviceId, cursor);
          for (const event of fresh) {
            await writer.write(
              encoder.encode(`event: activity\ndata: ${JSON.stringify(event)}\n\n`),
            );
            cursor = Math.max(cursor, event.ts);
          }
          const current = await env.DB.prepare("SELECT last_seen FROM devices WHERE device_id = ?")
            .bind(deviceId)
            .first();
          const status = statusOf(current, Date.now(), await pausedFor(env, deviceId));
          await writer.write(
            encoder.encode(`event: status\ndata: ${JSON.stringify({ ...status, cursor, now: Date.now() })}\n\n`),
          );
          await new Promise((resolve) => setTimeout(resolve, POLL_MS));
        }
      } catch {
        // A closed connection or a D1 hiccup ends this stream; the client reconnects.
      } finally {
        try {
          await writer.close();
        } catch {
          // Already closed.
        }
      }
    };
    pump();

    return new Response(readable, {
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-store, no-transform",
        Connection: "keep-alive",
        "X-Accel-Buffering": "no",
      },
    });
  }

  return null;
}
