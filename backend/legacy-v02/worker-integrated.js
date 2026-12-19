import { handleEvents, handleConversations } from "./events.js";
import { handleLive } from "./live.js";
import { handleConfig } from "./config.js";
import { handleDashboardApi } from "./dashboard-api.js";
import { DASHBOARD_HTML } from "./ui/shell.js";
import { recordUsage, addAlert, storeDeviceInfo } from "./device-info.js";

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

// Stage 2 adapter for the deployed FamilyGuard v0.2.0 Worker schema.
// Import and call handleStage2(request, env, url) before the legacy "Not found" response.
const nowSec = () => Math.floor(Date.now() / 1000);
const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status,
  headers: { "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization", "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }
});
const fail = (error, status = 400) => json({ error }, status);
const stage2Bearer = request => {
  const value = request.headers.get("Authorization") || "";
  return value.startsWith("Bearer ") ? value.slice(7) : "";
};
async function sha256(value) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map(x => x.toString(16).padStart(2, "0")).join("");
}
async function bodyOf(request) {
  const raw = await request.text();
  if (raw.length > 32768) throw new Error("Request body too large.");
  try { return JSON.parse(raw || "{}"); } catch { throw new Error("Invalid JSON body."); }
}
function id() { return crypto.randomUUID(); }
function validPackage(value) { return typeof value === "string" && /^[A-Za-z0-9_]+(\.[A-Za-z0-9_]+)+$/.test(value) && value.length <= 200; }
function validDomain(value) {
  if (typeof value !== "string" || value.length > 253) return false;
  const d = value.toLowerCase().replace(/^https?:\/\//, "").replace(/\/$/, "");
  return /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(d);
}
function distanceMeters(aLat, aLon, bLat, bLon) {
  const r = Math.PI / 180, dLat = (bLat-aLat)*r, dLon = (bLon-aLon)*r;
  const x = Math.sin(dLat/2)**2 + Math.cos(aLat*r)*Math.cos(bLat*r)*Math.sin(dLon/2)**2;
  return 6371000 * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1-x));
}
async function parentDevice(request, env) {
  const token = stage2Bearer(request); if (!token) return null;
  return env.DB.prepare("SELECT device_id FROM devices WHERE parent_token_hash = ?").bind(await sha256(token)).first();
}
async function deviceRecord(request, env) {
  const token = stage2Bearer(request); if (!token) return null;
  return env.DB.prepare("SELECT device_id FROM devices WHERE device_token_hash = ? AND parent_token_hash IS NOT NULL")
    .bind(await sha256(token)).first();
}
async function parentOr401(request, env) {
  const device = await parentDevice(request, env);
  return device || fail("Parent authorization required.", 401);
}
async function deviceOr401(request, env) {
  const device = await deviceRecord(request, env);
  return device || fail("Device authorization required.", 401);
}
async function getPolicies(deviceId, env) {
  const [limit, apps, web] = await Promise.all([
    env.DB.prepare("SELECT daily_limit_minutes,timezone,updated_at FROM fg_screen_time_limits WHERE device_id=?").bind(deviceId).first(),
    env.DB.prepare("SELECT package_name,app_name,action,updated_at FROM fg_app_policies WHERE device_id=? ORDER BY package_name").bind(deviceId).all(),
    env.DB.prepare("SELECT domain,action,category,updated_at FROM fg_web_policies WHERE device_id=? ORDER BY domain").bind(deviceId).all()
  ]);
  return { screenTimeLimit: limit || { daily_limit_minutes: 120, timezone: "UTC", updated_at: null },
    appPolicies: apps.results || [], webPolicies: web.results || [] };
}

async function handleStage2(request, env, url = new URL(request.url)) {
  const path = url.pathname, method = request.method;
  if (!path.startsWith("/api/")) return null;
  if (path === "/api/controls/device" && method === "GET") {
    const device = await deviceOr401(request, env); if (device instanceof Response) return device;
    return json({ ok: true, ...(await getPolicies(device.device_id, env)),
      geofences: (await env.DB.prepare("SELECT id,name,latitude,longitude,radius_m AS radiusMeters,enabled FROM fg_geofences WHERE device_id=? AND enabled=1")
        .bind(device.device_id).all()).results || [] });
  }
  if (path === "/api/controls/screen-time") {
    const device = await parentOr401(request, env); if (device instanceof Response) return device;
    if (method === "GET") return json({ ok: true, limit: (await getPolicies(device.device_id, env)).screenTimeLimit });
    if (method !== "POST") return fail("Method not allowed.", 405);
    let b; try { b = await bodyOf(request); } catch (e) { return fail(e.message); }
    if (!Number.isInteger(b.dailyLimitMinutes) || b.dailyLimitMinutes < 1 || b.dailyLimitMinutes > 1440) return fail("dailyLimitMinutes must be an integer from 1 to 1440.");
    const timezone = typeof b.timezone === "string" && b.timezone.length <= 64 ? b.timezone : "UTC", now = nowSec();
    await env.DB.prepare("INSERT INTO fg_screen_time_limits(device_id,daily_limit_minutes,timezone,updated_at) VALUES(?,?,?,?) ON CONFLICT(device_id) DO UPDATE SET daily_limit_minutes=excluded.daily_limit_minutes,timezone=excluded.timezone,updated_at=excluded.updated_at")
      .bind(device.device_id, b.dailyLimitMinutes, timezone, now).run();
    return json({ ok: true, dailyLimitMinutes: b.dailyLimitMinutes, timezone, updatedAt: now });
  }
  if (path === "/api/controls/apps" || path === "/api/controls/web") {
    const device = await parentOr401(request, env); if (device instanceof Response) return device;
    const table = path.endsWith("/apps") ? "fg_app_policies" : "fg_web_policies";
    const isApp = table === "fg_app_policies";
    if (method === "GET") {
      const cols = isApp ? "package_name,app_name,action,updated_at" : "domain,action,category,updated_at";
      const rows = await env.DB.prepare("SELECT " + cols + " FROM " + table + " WHERE device_id=? ORDER BY 1").bind(device.device_id).all();
      return json({ ok: true, policies: rows.results || [] });
    }
    if (method !== "POST") return fail("Method not allowed.", 405);
    let b; try { b = await bodyOf(request); } catch (e) { return fail(e.message); }
    if (!Array.isArray(b.policies) || b.policies.length > (isApp ? 200 : 500)) return fail("Invalid policies array.");
    const seen = new Set(), stmts = [env.DB.prepare("DELETE FROM " + table + " WHERE device_id=?").bind(device.device_id)], now = nowSec();
    for (const p of b.policies) {
      if (!p || !["allow","block"].includes(p.action)) return fail("Each policy needs an allow/block action.");
      if (isApp) {
        if (!validPackage(p.packageName) || (p.appName !== undefined && (typeof p.appName !== "string" || p.appName.length > 120))) return fail("Invalid app policy.");
        if (seen.has(p.packageName)) return fail("Duplicate package name."); seen.add(p.packageName);
        stmts.push(env.DB.prepare("INSERT INTO fg_app_policies(device_id,package_name,app_name,action,updated_at) VALUES(?,?,?,?,?)")
          .bind(device.device_id,p.packageName,p.appName ?? null,p.action,now));
      } else {
        if (!validDomain(p.domain) || (p.category !== undefined && (typeof p.category !== "string" || p.category.length > 40))) return fail("Invalid web policy domain.");
        const domain = p.domain.toLowerCase().replace(/^https?:\/\//, "").replace(/\/$/, "");
        if (seen.has(domain)) return fail("Duplicate domain."); seen.add(domain);
        stmts.push(env.DB.prepare("INSERT INTO fg_web_policies(device_id,domain,action,category,updated_at) VALUES(?,?,?,?,?)")
          .bind(device.device_id,domain,p.action,p.category ?? null,now));
      }
    }
    await env.DB.batch(stmts);
    return json({ ok: true, saved: b.policies.length, updatedAt: now });
  }
  if (path === "/api/controls/geofences") {
    const device = await parentOr401(request, env); if (device instanceof Response) return device;
    if (method === "GET") {
      const rows = await env.DB.prepare("SELECT id,name,latitude,longitude,radius_m AS radiusMeters,enabled,created_at,updated_at FROM fg_geofences WHERE device_id=? ORDER BY created_at DESC")
        .bind(device.device_id).all();
      return json({ ok: true, geofences: rows.results || [] });
    }
    if (method === "POST") {
      let b; try { b = await bodyOf(request); } catch (e) { return fail(e.message); }
      if (typeof b.name !== "string" || !b.name.trim() || b.name.length > 80 ||
        !Number.isFinite(b.latitude) || b.latitude < -90 || b.latitude > 90 ||
        !Number.isFinite(b.longitude) || b.longitude < -180 || b.longitude > 180 ||
        !Number.isInteger(b.radiusMeters) || b.radiusMeters < 50 || b.radiusMeters > 10000) return fail("Invalid geofence; radius must be 50–10000 metres.");
      const now = nowSec(), fenceId = id();
      await env.DB.prepare("INSERT INTO fg_geofences(id,device_id,name,latitude,longitude,radius_m,enabled,created_at,updated_at) VALUES(?,?,?,?,?,?,1,?,?)")
        .bind(fenceId,device.device_id,b.name.trim(),b.latitude,b.longitude,b.radiusMeters,now,now).run();
      return json({ ok: true, id: fenceId, name: b.name.trim(), radiusMeters: b.radiusMeters }, 201);
    }
  }
  if (path.startsWith("/api/controls/geofences/") && method === "DELETE") {
    const device = await parentOr401(request, env); if (device instanceof Response) return device;
    const fenceId = path.slice("/api/controls/geofences/".length);
    const result = await env.DB.prepare("DELETE FROM fg_geofences WHERE id=? AND device_id=?").bind(fenceId,device.device_id).run();
    return result.meta?.changes ? json({ ok: true, deleted: true }) : fail("Geofence not found.",404);
  }
  if (path === "/api/location" && method === "POST") {
    const device = await deviceOr401(request, env); if (device instanceof Response) return device;
    let b; try { b = await bodyOf(request); } catch (e) { return fail(e.message); }
    if (!Number.isFinite(b.latitude) || b.latitude < -90 || b.latitude > 90 ||
        !Number.isFinite(b.longitude) || b.longitude < -180 || b.longitude > 180 ||
        (b.accuracyMeters !== undefined && (!Number.isFinite(b.accuracyMeters) || b.accuracyMeters < 0 || b.accuracyMeters > 10000))) return fail("Invalid location coordinates or accuracy.");
    const now = nowSec(), recordedAt = Number.isInteger(b.recordedAt) ? Math.min(b.recordedAt,now+60) : now;
    const locationWrite = await env.DB.prepare("INSERT INTO fg_device_locations(device_id,latitude,longitude,accuracy_m,recorded_at) VALUES(?,?,?,?,?) ON CONFLICT(device_id) DO UPDATE SET latitude=excluded.latitude,longitude=excluded.longitude,accuracy_m=excluded.accuracy_m,recorded_at=excluded.recorded_at WHERE excluded.recorded_at>=fg_device_locations.recorded_at")
      .bind(device.device_id,b.latitude,b.longitude,b.accuracyMeters ?? null,recordedAt).run();
    if (locationWrite.meta?.changes === 0) return json({ ok: true, stored: false, stale: true, recordedAt, geofencesEvaluated: 0 });
    const fences = await env.DB.prepare("SELECT id,name,latitude,longitude,radius_m FROM fg_geofences WHERE device_id=? AND enabled=1").bind(device.device_id).all();
    for (const fence of fences.results || []) {
      const inside = distanceMeters(b.latitude,b.longitude,fence.latitude,fence.longitude) <= fence.radius_m ? 1 : 0;
      const prior = await env.DB.prepare("SELECT inside FROM fg_geofence_state WHERE geofence_id=? AND device_id=?").bind(fence.id,device.device_id).first();
      if (prior && prior.inside !== inside) {
        const entered = inside === 1;
        await env.DB.prepare("INSERT INTO fg_alerts(id,device_id,alert_type,title,body,created_at) VALUES(?,?,?,?,?,?)")
          .bind(id(),device.device_id,entered ? "geofence_enter" : "geofence_exit",entered ? "Entered saved place" : "Left saved place",fence.name,now).run();
      }
      await env.DB.prepare("INSERT INTO fg_geofence_state(geofence_id,device_id,inside,updated_at) VALUES(?,?,?,?) ON CONFLICT(geofence_id,device_id) DO UPDATE SET inside=excluded.inside,updated_at=excluded.updated_at")
        .bind(fence.id,device.device_id,inside,now).run();
    }
    return json({ ok: true, stored: true, recordedAt, geofencesEvaluated: (fences.results || []).length });
  }
  if (path === "/api/usage" && method === "POST") {
    const device = await deviceOr401(request, env); if (device instanceof Response) return device;
    let b; try { b = await bodyOf(request); } catch (e) { return fail(e.message); }
    if (!Array.isArray(b.snapshots) || b.snapshots.length > 200) return fail("snapshots must contain at most 200 entries.");
    const seen = new Set(), now = nowSec(), statements = [];
    for (const item of b.snapshots) {
      if (!item || !validPackage(item.packageName) || !/^\d{4}-\d{2}-\d{2}$/.test(item.date) ||
        !Number.isInteger(item.foregroundMs) || item.foregroundMs < 0 || item.foregroundMs > 86400000 ||
        (item.appName !== undefined && (typeof item.appName !== "string" || item.appName.length > 120))) return fail("Invalid usage snapshot.");
      const d = new Date(item.date + "T00:00:00Z");
      if (Number.isNaN(d.getTime()) || d.toISOString().slice(0,10) !== item.date) return fail("Invalid snapshot date.");
      const key = item.date + "|" + item.packageName; if (seen.has(key)) return fail("Duplicate date/package snapshot."); seen.add(key);
      statements.push(env.DB.prepare("INSERT INTO fg_usage_snapshots(device_id,usage_date,package_name,app_name,foreground_ms,synced_at) VALUES(?,?,?,?,?,?) ON CONFLICT(device_id,usage_date,package_name) DO UPDATE SET app_name=excluded.app_name,foreground_ms=excluded.foreground_ms,synced_at=excluded.synced_at")
        .bind(device.device_id,item.date,item.packageName,item.appName ?? null,item.foregroundMs,now));
    }
    if (statements.length) await env.DB.batch(statements);
    return json({ ok: true, stored: statements.length, syncedAt: now });
  }
  if (path === "/api/dashboard" && method === "GET") {
    const device = await parentOr401(request, env); if (device instanceof Response) return device;
    const [row, policies, alerts, usage, geofences] = await Promise.all([
      env.DB.prepare("SELECT device_id,report_json,last_seen,consent_at FROM devices WHERE device_id=?").bind(device.device_id).first(),
      getPolicies(device.device_id,env),
      env.DB.prepare("SELECT id,alert_type,title,body,created_at,read_at FROM fg_alerts WHERE device_id=? ORDER BY created_at DESC LIMIT 30").bind(device.device_id).all(),
      env.DB.prepare("SELECT COALESCE(SUM(foreground_ms),0) AS total_ms FROM fg_usage_snapshots WHERE device_id=? AND usage_date=?")
        .bind(device.device_id,new Date().toISOString().slice(0,10)).first(),
      env.DB.prepare("SELECT COUNT(*) AS count FROM fg_geofences WHERE device_id=? AND enabled=1").bind(device.device_id).first()
    ]);
    let report = null; try { report = row?.report_json ? JSON.parse(row.report_json) : null; } catch {}
    return json({ ok: true, deviceId: row.device_id, consentAt: row.consent_at, lastSeen: row.last_seen,
      report, controls: policies, todayUsageMs: Number(usage?.total_ms || 0),
      alerts: alerts.results || [], activeGeofences: geofences?.count || 0 });
  }
  return null;
}


export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    const url = new URL(request.url);
    if (url.pathname === "/api/health" && request.method === "GET") {
      return reply({ ok: true, service: "FamilyGuard API", version: "2.0.1" });
    }
    if (!url.pathname.startsWith("/api/")) {
      if (request.method === "GET" && (url.pathname === "/" || url.pathname === "/index.html")) {
        return new Response(DASHBOARD_HTML, {
          headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" }
        });
      }
      return reply({ error: "Not found." }, 404);
    }
    if (!env.DB) return reply({ error: "Database is not configured." }, 503);

    try {
      if (url.pathname === "/api/overview" || url.pathname === "/api/usage/history" ||
          url.pathname === "/api/apps" || url.pathname === "/api/alerts" ||
          url.pathname === "/api/alerts/read" || url.pathname === "/api/device/info" ||
          url.pathname === "/api/device/sync") {
        const dashboardResponse = await handleDashboardApi(request, env, url);
        if (dashboardResponse) return dashboardResponse;
      }

      if (url.pathname.startsWith("/api/config") || url.pathname === "/api/audit") {
        const configResponse = await handleConfig(request, env, url);
        if (configResponse) return configResponse;
      }

      if (url.pathname.startsWith("/api/live")) {
        const liveResponse = await handleLive(request, env, url);
        if (liveResponse) return liveResponse;
      }

      if (url.pathname.startsWith("/api/conversations")) {
        const conversationsResponse = await handleConversations(request, env, url);
        if (conversationsResponse) return conversationsResponse;
      }

      if (url.pathname.startsWith("/api/events")) {
        const eventsResponse = await handleEvents(request, env, url);
        if (eventsResponse) return eventsResponse;
      }

      const stage2Response = await handleStage2(request, env, url);
      if (stage2Response) return stage2Response;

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
        const previous = await env.DB.prepare("SELECT last_seen FROM devices WHERE device_id = ?")
          .bind(device.device_id).first();
        await env.DB.prepare("UPDATE devices SET report_json = ?, last_seen = ? WHERE device_id = ?")
          .bind(json, now, device.device_id).run();
        try {
          await recordUsage(env, device.device_id, clean);
          if (body.device && typeof body.device === "object") {
            await storeDeviceInfo(env, device.device_id, body.device);
          }
          const gap = previous?.last_seen ? now - Number(previous.last_seen) : 0;
          if (gap > 1200) {
            await addAlert(
              env, device.device_id, "device_offline",
              "The phone was out of contact",
              "No report arrived for " + Math.round(gap / 60) + " minutes before this one."
            );
          }
          const battery = Number(body?.device?.battery);
          if (Number.isFinite(battery) && battery <= 15 && body?.device?.charging !== true) {
            await addAlert(
              env, device.device_id, "low_battery",
              "Battery is low on the phone",
              "The phone reported " + Math.round(battery) + "% and is not charging."
            );
          }
        } catch {
          // History and alerts must never reject a report the phone already sent.
        }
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