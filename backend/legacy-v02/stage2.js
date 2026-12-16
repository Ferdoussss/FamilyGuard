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
export function validTimeZone(value) {
  if (typeof value !== "string" || !value || value.length > 64) return false;
  try { new Intl.DateTimeFormat("en-US", { timeZone: value }).format(0); return true; }
  catch { return false; }
}
export function validPackage(value) { return typeof value === "string" && /^[A-Za-z0-9_]+(\.[A-Za-z0-9_]+)+$/.test(value) && value.length <= 200; }
export function validDomain(value) {
  if (typeof value !== "string" || value.length > 253) return false;
  const d = value.toLowerCase().replace(/^https?:\/\//, "").replace(/\/$/, "");
  return /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(d);
}
export function distanceMeters(aLat, aLon, bLat, bLon) {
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

export async function handleStage2(request, env, url = new URL(request.url)) {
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
    const timezone = b.timezone === undefined ? "UTC" : b.timezone;
    if (!validTimeZone(timezone)) return fail("timezone must be a valid IANA time-zone name.");
    const now = nowSec();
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
    const [row, policies, location, alerts, usage, geofences] = await Promise.all([
      env.DB.prepare("SELECT device_id,report_json,last_seen,consent_at FROM devices WHERE device_id=?").bind(device.device_id).first(),
      getPolicies(device.device_id,env),
      env.DB.prepare("SELECT latitude,longitude,accuracy_m,recorded_at FROM fg_device_locations WHERE device_id=?").bind(device.device_id).first(),
      env.DB.prepare("SELECT id,alert_type,title,body,created_at,read_at FROM fg_alerts WHERE device_id=? ORDER BY created_at DESC LIMIT 30").bind(device.device_id).all(),
      env.DB.prepare("SELECT COALESCE(SUM(foreground_ms),0) AS total_ms FROM fg_usage_snapshots WHERE device_id=? AND usage_date=?")
        .bind(device.device_id,new Date().toISOString().slice(0,10)).first(),
      env.DB.prepare("SELECT COUNT(*) AS count FROM fg_geofences WHERE device_id=? AND enabled=1").bind(device.device_id).first()
    ]);
    let report = null; try { report = row?.report_json ? JSON.parse(row.report_json) : null; } catch {}
    return json({ ok: true, deviceId: row.device_id, consentAt: row.consent_at, lastSeen: row.last_seen,
      report, controls: policies, todayUsageMs: Number(usage?.total_ms || 0),
      latestLocation: location || null, alerts: alerts.results || [], activeGeofences: geofences?.count || 0 });
  }
  return null;
}
