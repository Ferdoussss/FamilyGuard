const cors = {
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization"
};

function reply(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...cors, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }
  });
}

function bearer(request) {
  const value = request.headers.get("Authorization") || "";
  return value.startsWith("Bearer ") ? value.slice(7) : "";
}

function randomToken(bytes = 32) {
  const data = crypto.getRandomValues(new Uint8Array(bytes));
  return btoa(String.fromCharCode(...data)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

async function hash(value) {
  const data = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(data)).map(x => x.toString(16).padStart(2, "0")).join("");
}

async function readJson(request) {
  const length = Number(request.headers.get("Content-Length") || 0);
  if (length > 120000) throw new Error("Request too large.");
  const body = await request.json();
  if (new TextEncoder().encode(JSON.stringify(body)).length > 120000) {
    throw new Error("Request too large.");
  }
  return body;
}

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    const url = new URL(request.url);
    if (url.pathname === "/api/health" && request.method === "GET") {
      return reply({ ok: true, service: "FamilyGuard API", version: "0.2.0" });
    }
    if (!url.pathname.startsWith("/api/") && env.ASSETS) return env.ASSETS.fetch(request);
    if (!env.DB) return reply({ error: "Database is not configured." }, 503);

    try {
      if (url.pathname === "/api/pair/start" && request.method === "POST") {
        const body = await readJson(request);
        if (body.consent !== true) return reply({ error: "Device-user consent is required." }, 400);
        if (typeof body.deviceId !== "string" || body.deviceId.length < 8 || body.deviceId.length > 80) {
          return reply({ error: "Invalid device identifier." }, 400);
        }
        if (typeof body.deviceToken !== "string" || body.deviceToken.length < 32 || body.deviceToken.length > 160) {
          return reply({ error: "Invalid device credential." }, 400);
        }
        const existing = await env.DB.prepare("SELECT parent_token_hash FROM devices WHERE device_id = ?").bind(body.deviceId).first();
        if (existing && existing.parent_token_hash) return reply({ error: "This device is already paired. Unpair it before starting again." }, 409);

        const random = crypto.getRandomValues(new Uint8Array(6));
        const randomValue = random.reduce((value, byte) => (value << 8n) | BigInt(byte), 0n);
        const code = String(randomValue % 1000000000000n).padStart(12, "0");
        const codeHash = await hash(code);
        const deviceHash = await hash(body.deviceToken);
        const now = Math.floor(Date.now() / 1000);
        await env.DB.prepare(
          "INSERT INTO devices (device_id, device_token_hash, pair_code_hash, pair_expires_at, consent_at, created_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(device_id) DO UPDATE SET device_token_hash=excluded.device_token_hash, pair_code_hash=excluded.pair_code_hash, pair_expires_at=excluded.pair_expires_at, consent_at=excluded.consent_at"
        ).bind(body.deviceId, deviceHash, codeHash, now + 600, now, now).run();
        return reply({ ok: true, pairingCode: code, expiresInSeconds: 600 });
      }

      if (url.pathname === "/api/pair/claim" && request.method === "POST") {
        const ip = request.headers.get("CF-Connecting-IP") || "unknown";
        const ipHash = await hash(ip);
        const now = Math.floor(Date.now() / 1000);
        const windowStart = now - (now % 600);
        await env.DB.prepare("DELETE FROM pair_attempts WHERE window_start < ?").bind(now - 86400).run();
        await env.DB.prepare(
          "INSERT INTO pair_attempts (ip_hash, window_start, attempts) VALUES (?, ?, 1) ON CONFLICT(ip_hash) DO UPDATE SET attempts = CASE WHEN pair_attempts.window_start < ? THEN 1 ELSE pair_attempts.attempts + 1 END, window_start = CASE WHEN pair_attempts.window_start < ? THEN ? ELSE pair_attempts.window_start END"
        ).bind(ipHash, windowStart, windowStart, windowStart, windowStart).run();
        const attemptRow = await env.DB.prepare("SELECT attempts FROM pair_attempts WHERE ip_hash = ?").bind(ipHash).first();
        if (attemptRow && attemptRow.attempts > 10) return reply({ error: "Too many pairing attempts. Wait 10 minutes and try again." }, 429);
        const body = await readJson(request);
        if (typeof body.code !== "string" || !/^\d{12}$/.test(body.code)) return reply({ error: "Enter the 12-digit pairing code." }, 400);
        const codeHash = await hash(body.code);
        const currentTime = Math.floor(Date.now() / 1000);
        const device = await env.DB.prepare(
          "SELECT device_id FROM devices WHERE pair_code_hash = ? AND pair_expires_at > ? AND parent_token_hash IS NULL"
        ).bind(codeHash, currentTime).first();
        if (!device) return reply({ error: "Code is invalid, expired, or already used." }, 404);
        const parentToken = randomToken();
        const claimed = await env.DB.prepare(
          "UPDATE devices SET parent_token_hash = ?, pair_code_hash = NULL, pair_expires_at = NULL WHERE device_id = ? AND pair_code_hash = ? AND parent_token_hash IS NULL"
        ).bind(await hash(parentToken), device.device_id, codeHash).run();
        if (!claimed.meta || claimed.meta.changes !== 1) return reply({ error: "This pairing code has already been used." }, 409);
        return reply({ ok: true, parentToken, deviceId: device.device_id });
      }

      if (url.pathname === "/api/report" && request.method === "POST") {
        const token = bearer(request);
        if (!token) return reply({ error: "Device authorization required." }, 401);
        const deviceHash = await hash(token);
        const device = await env.DB.prepare("SELECT device_id FROM devices WHERE device_token_hash = ? AND parent_token_hash IS NOT NULL").bind(deviceHash).first();
        if (!device) return reply({ error: "Device is not paired." }, 401);
        const body = await readJson(request);
        if (!Array.isArray(body.usage) || !Array.isArray(body.installedApps) || body.usage.length > 250 || body.installedApps.length > 300) {
          return reply({ error: "Invalid report format or list too large." }, 400);
        }
        const clean = {
          date: String(body.date || "").slice(0, 30),
          totalMinutes: Math.max(0, Math.min(1440, Number(body.totalMinutes) || 0)),
          usage: body.usage.map(item => ({
            packageName: String(item.packageName || "").slice(0, 200),
            label: String(item.label || "App").slice(0, 100),
            minutes: Math.max(0, Math.min(1440, Number(item.minutes) || 0))
          })),
          installedApps: body.installedApps.map(item => ({
            packageName: String(item.packageName || "").slice(0, 200),
            label: String(item.label || "App").slice(0, 100)
          }))
        };
        const json = JSON.stringify(clean);
        if (json.length > 100000) return reply({ error: "Report is too large." }, 413);
        const now = Math.floor(Date.now() / 1000);
        await env.DB.prepare("UPDATE devices SET report_json = ?, last_seen = ? WHERE device_id = ?")
          .bind(json, now, device.device_id).run();
        return reply({ ok: true, receivedAt: now });
      }

      if (url.pathname === "/api/report" && request.method === "GET") {
        const token = bearer(request);
        if (!token) return reply({ error: "Parent authorization required." }, 401);
        const parentHash = await hash(token);
        const row = await env.DB.prepare(
          "SELECT device_id, report_json, last_seen, consent_at FROM devices WHERE parent_token_hash = ?"
        ).bind(parentHash).first();
        if (!row) return reply({ error: "No paired device found." }, 404);
        return reply({
          ok: true,
          deviceId: row.device_id,
          report: row.report_json ? JSON.parse(row.report_json) : null,
          lastSeen: row.last_seen,
          consentAt: row.consent_at
        });
      }

      if (url.pathname === "/api/pair/revoke" && request.method === "POST") {
        const token = bearer(request);
        if (!token) return reply({ error: "Device authorization required." }, 401);
        const result = await env.DB.prepare("DELETE FROM devices WHERE device_token_hash = ?").bind(await hash(token)).run();
        if (!result.meta || result.meta.changes !== 1) return reply({ error: "No paired device found." }, 404);
        return reply({ ok: true, revoked: true });
      }

      if (url.pathname === "/api/pair" && request.method === "DELETE") {
        const token = bearer(request);
        if (!token) return reply({ error: "Parent authorization required." }, 401);
        const result = await env.DB.prepare("DELETE FROM devices WHERE parent_token_hash = ?").bind(await hash(token)).run();
        if (!result.meta || result.meta.changes !== 1) return reply({ error: "No paired device found." }, 404);
        return reply({ ok: true, unpaired: true });
      }

      return reply({ error: "Not found." }, 404);
    } catch (error) {
      return reply({ error: error && error.message ? error.message : "Request failed." }, 400);
    }
  }
};