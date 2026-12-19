import { parentFor, deviceFor } from "./events.js";
import { getDeviceInfo, storeDeviceInfo } from "./device-info.js";
import { statusOf } from "./live.js";

/**
 * Aggregate reads for the dashboard.
 *
 * Every number here comes from a row the phone sent. When a row does not exist the
 * response says null or an empty list, and the interface renders "not reported" rather
 * than a plausible-looking zero.
 */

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

async function bodyOf(request) {
  try {
    const body = await request.json();
    return body && typeof body === "object" ? body : {};
  } catch {
    return null;
  }
}

function dayKey(offsetDays = 0) {
  const date = new Date(Date.now() - offsetDays * 86400000);
  return date.toISOString().slice(0, 10);
}

async function settingsFor(env, deviceId) {
  const row = await env.DB.prepare(
    "SELECT events_paused, categories, categories_at, sync_requested_at FROM fg_device_settings WHERE device_id = ?",
  )
    .bind(deviceId)
    .first();
  let categories = [];
  try {
    categories = JSON.parse(row?.categories || "[]");
  } catch {
    categories = [];
  }
  return {
    paused: row ? Number(row.events_paused) === 1 : false,
    categories: Array.isArray(categories) ? categories : [],
    categoriesAt: row?.categories_at ? Number(row.categories_at) * 1000 : null,
    syncRequestedAt: row?.sync_requested_at ? Number(row.sync_requested_at) * 1000 : null,
  };
}

async function dailyTotals(env, deviceId, days) {
  const from = dayKey(days - 1);
  const rows = await env.DB.prepare(
    "SELECT usage_date, total_minutes FROM fg_daily_totals WHERE device_id = ? AND usage_date >= ? ORDER BY usage_date ASC",
  )
    .bind(deviceId, from)
    .all();
  return (rows.results || []).map((row) => ({
    date: row.usage_date,
    minutes: Number(row.total_minutes) || 0,
  }));
}

export async function handleDashboardApi(request, env, url = new URL(request.url)) {
  const path = url.pathname;
  const method = request.method;

  if (path === "/api/overview" && method === "GET") {
    const device = await parentFor(request, env);
    if (!device) return fail("Parent authorization required.", 401);
    const row = await env.DB.prepare(
      "SELECT device_id, last_seen, consent_at, report_json FROM devices WHERE device_id = ?",
    )
      .bind(device.device_id)
      .first();
    let report = null;
    try {
      report = row?.report_json ? JSON.parse(row.report_json) : null;
    } catch {
      report = null;
    }
    const now = Date.now();
    const status = statusOf(row, now, false);
    const settings = await settingsFor(env, device.device_id);
    const info = await getDeviceInfo(env, device.device_id);

    const since24h = now - 86400000;
    const counts = await env.DB.prepare(
      "SELECT event_type, COUNT(*) AS n FROM fg_events WHERE device_id = ? AND occurred_at_ms >= ? GROUP BY event_type",
    )
      .bind(device.device_id, since24h)
      .all();
    const lastEvent = await env.DB.prepare(
      "SELECT MAX(occurred_at_ms) AS ts, COUNT(*) AS total FROM fg_events WHERE device_id = ?",
    )
      .bind(device.device_id)
      .first();
    const unread = await env.DB.prepare(
      "SELECT COUNT(*) AS n FROM fg_alerts WHERE device_id = ? AND read_at IS NULL",
    )
      .bind(device.device_id)
      .first();
    const alerts = await env.DB.prepare(
      "SELECT id, alert_type, title, body, created_at, read_at FROM fg_alerts WHERE device_id = ? ORDER BY created_at DESC LIMIT 5",
    )
      .bind(device.device_id)
      .all();

    return json({
      ok: true,
      now,
      device: {
        id: device.device_id,
        pairedAt: row?.consent_at ? Number(row.consent_at) * 1000 : null,
        status,
        paused: settings.paused,
        categories: settings.categories,
        categoriesAt: settings.categoriesAt,
        syncRequestedAt: settings.syncRequestedAt,
      },
      info,
      report: report
        ? {
            date: report.date || null,
            totalMinutes: Number(report.totalMinutes) || 0,
            usage: Array.isArray(report.usage) ? report.usage.slice(0, 12) : [],
            receivedAt: status.lastSeen || null,
          }
        : null,
      week: await dailyTotals(env, device.device_id, 7),
      activity: {
        last24h: (counts.results || []).map((c) => ({ type: c.event_type, count: Number(c.n) })),
        total: Number(lastEvent?.total || 0),
        lastEventAt: lastEvent?.ts ? Number(lastEvent.ts) : null,
      },
      alerts: {
        unread: Number(unread?.n || 0),
        recent: (alerts.results || []).map((a) => ({
          id: a.id,
          type: a.alert_type,
          title: a.title,
          body: a.body,
          at: Number(a.created_at) * 1000,
          readAt: a.read_at ? Number(a.read_at) * 1000 : null,
        })),
      },
    });
  }

  if (path === "/api/usage/history" && method === "GET") {
    const device = await parentFor(request, env);
    if (!device) return fail("Parent authorization required.", 401);
    const days = Math.min(Math.max(Number(url.searchParams.get("days")) || 30, 1), 180);
    const totals = await dailyTotals(env, device.device_id, days);
    const from = dayKey(days - 1);
    const apps = await env.DB.prepare(
      "SELECT usage_date, package_name, app_name, foreground_ms FROM fg_usage_snapshots " +
        "WHERE device_id = ? AND usage_date >= ? ORDER BY usage_date ASC, foreground_ms DESC",
    )
      .bind(device.device_id, from)
      .all();
    const byDay = new Map();
    for (const row of apps.results || []) {
      const list = byDay.get(row.usage_date) || [];
      if (list.length < 5) {
        list.push({
          packageName: row.package_name,
          label: row.app_name || row.package_name,
          minutes: Math.round((Number(row.foreground_ms) || 0) / 60000),
        });
      }
      byDay.set(row.usage_date, list);
    }
    return json({
      ok: true,
      days: totals.map((day) => ({ ...day, top: byDay.get(day.date) || [] })),
      firstRecorded: totals.length ? totals[0].date : null,
    });
  }

  if (path === "/api/apps" && method === "GET") {
    const device = await parentFor(request, env);
    if (!device) return fail("Parent authorization required.", 401);
    const days = Math.min(Math.max(Number(url.searchParams.get("days")) || 30, 1), 180);
    const rows = await env.DB.prepare(
      "SELECT package_name, app_name, SUM(foreground_ms) AS ms, MAX(usage_date) AS last_day " +
        "FROM fg_usage_snapshots WHERE device_id = ? AND usage_date >= ? GROUP BY package_name, app_name " +
        "ORDER BY ms DESC LIMIT 200",
    )
      .bind(device.device_id, dayKey(days - 1))
      .all();
    const apps = (rows.results || []).map((row) => ({
      packageName: row.package_name,
      label: row.app_name || row.package_name,
      minutes: Math.round((Number(row.ms) || 0) / 60000),
      lastDay: row.last_day,
    }));
    if (apps.length) return json({ ok: true, source: "history", windowDays: days, apps });

    // No history yet: fall back to the single report the phone last sent, labelled as such.
    const row = await env.DB.prepare("SELECT report_json FROM devices WHERE device_id = ?")
      .bind(device.device_id)
      .first();
    let report = null;
    try {
      report = row?.report_json ? JSON.parse(row.report_json) : null;
    } catch {
      report = null;
    }
    return json({
      ok: true,
      source: report ? "latest-report" : "none",
      windowDays: null,
      reportDate: report?.date || null,
      apps: (report?.usage || []).map((app) => ({
        packageName: app.packageName,
        label: app.label,
        minutes: Number(app.minutes) || 0,
        lastDay: report?.date || null,
      })),
    });
  }

  if (path === "/api/alerts" && method === "GET") {
    const device = await parentFor(request, env);
    if (!device) return fail("Parent authorization required.", 401);
    const limit = Math.min(Math.max(Number(url.searchParams.get("limit")) || 50, 1), 200);
    const rows = await env.DB.prepare(
      "SELECT id, alert_type, title, body, created_at, read_at FROM fg_alerts WHERE device_id = ? " +
        "ORDER BY created_at DESC LIMIT ?",
    )
      .bind(device.device_id, limit)
      .all();
    return json({
      ok: true,
      alerts: (rows.results || []).map((a) => ({
        id: a.id,
        type: a.alert_type,
        title: a.title,
        body: a.body,
        at: Number(a.created_at) * 1000,
        readAt: a.read_at ? Number(a.read_at) * 1000 : null,
      })),
    });
  }

  if (path === "/api/alerts/read" && method === "POST") {
    const device = await parentFor(request, env);
    if (!device) return fail("Parent authorization required.", 401);
    const body = await bodyOf(request);
    if (!body) return fail("Invalid JSON body.");
    const now = Math.floor(Date.now() / 1000);
    if (body.all === true) {
      await env.DB.prepare("UPDATE fg_alerts SET read_at = ? WHERE device_id = ? AND read_at IS NULL")
        .bind(now, device.device_id)
        .run();
      return json({ ok: true });
    }
    const id = String(body.id || "");
    if (!id) return fail("id or all is required.");
    const result = await env.DB.prepare(
      "UPDATE fg_alerts SET read_at = ? WHERE id = ? AND device_id = ? AND read_at IS NULL",
    )
      .bind(now, id, device.device_id)
      .run();
    return json({ ok: true, changed: Number(result.meta?.changes || 0) });
  }

  if (path === "/api/device/info" && method === "GET") {
    const device = await parentFor(request, env);
    if (!device) return fail("Parent authorization required.", 401);
    return json({ ok: true, info: await getDeviceInfo(env, device.device_id) });
  }

  if (path === "/api/device/info" && method === "POST") {
    const device = await deviceFor(request, env);
    if (!device) return fail("Device authorization required.", 401);
    const body = await bodyOf(request);
    if (!body) return fail("Invalid JSON body.");
    await storeDeviceInfo(env, device.device_id, body);
    return json({ ok: true });
  }

  if (path === "/api/device/sync" && method === "POST") {
    const device = await parentFor(request, env);
    if (!device) return fail("Parent authorization required.", 401);
    await env.DB.prepare(
      "INSERT INTO fg_device_settings(device_id,events_paused,sync_requested_at,updated_at) VALUES(?,0,?,?) " +
        "ON CONFLICT(device_id) DO UPDATE SET sync_requested_at=excluded.sync_requested_at",
    )
      .bind(device.device_id, Math.floor(Date.now() / 1000), Math.floor(Date.now() / 1000))
      .run();
    return json({ ok: true, requestedAt: Date.now() });
  }

  return null;
}
