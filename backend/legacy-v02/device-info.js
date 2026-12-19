/**
 * Device self-report and derived history.
 *
 * The dashboard must never invent a battery level, a model name or a weekly chart. These
 * helpers store only what the phone actually sent, and aggregate only what was stored.
 */

const MAX_TEXT = 60;

function clean(value) {
  return String(value ?? "").replace(/[^\w\s.\-+()/]/g, "").slice(0, MAX_TEXT).trim();
}

/** Stores what the phone says about itself. Unknown fields are dropped, not guessed. */
export async function storeDeviceInfo(env, deviceId, info) {
  if (!info || typeof info !== "object") return;
  const batteryRaw = Number(info.battery);
  const battery = Number.isFinite(batteryRaw) && batteryRaw >= 0 && batteryRaw <= 100
    ? Math.round(batteryRaw)
    : null;
  await env.DB.prepare(
    "INSERT INTO fg_device_info(device_id,model,android,app_version,battery,charging,network,reported_at) " +
      "VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(device_id) DO UPDATE SET model=excluded.model, " +
      "android=excluded.android, app_version=excluded.app_version, battery=excluded.battery, " +
      "charging=excluded.charging, network=excluded.network, reported_at=excluded.reported_at",
  )
    .bind(
      deviceId,
      clean(info.model) || null,
      clean(info.android) || null,
      clean(info.appVersion) || null,
      battery,
      info.charging === true ? 1 : info.charging === false ? 0 : null,
      clean(info.network) || null,
      Math.floor(Date.now() / 1000),
    )
    .run();
}

export async function getDeviceInfo(env, deviceId) {
  const row = await env.DB.prepare(
    "SELECT model, android, app_version, battery, charging, network, reported_at " +
      "FROM fg_device_info WHERE device_id = ?",
  )
    .bind(deviceId)
    .first();
  if (!row) return null;
  return {
    model: row.model || null,
    android: row.android || null,
    appVersion: row.app_version || null,
    battery: row.battery === null || row.battery === undefined ? null : Number(row.battery),
    charging: row.charging === null || row.charging === undefined ? null : Number(row.charging) === 1,
    network: row.network || null,
    reportedAt: row.reported_at ? Number(row.reported_at) * 1000 : null,
  };
}

/**
 * Turns a usage report into history rows. Called on every report, so the charts fill in
 * from the moment this shipped; earlier days stay empty rather than being back-filled
 * with invented numbers.
 */
export async function recordUsage(env, deviceId, report) {
  if (!report || !report.date) return;
  const now = Math.floor(Date.now() / 1000);
  const statements = [
    env.DB.prepare(
      "INSERT INTO fg_daily_totals(device_id,usage_date,total_minutes,reported_at) VALUES(?,?,?,?) " +
        "ON CONFLICT(device_id,usage_date) DO UPDATE SET total_minutes=excluded.total_minutes, reported_at=excluded.reported_at",
    ).bind(deviceId, report.date, Math.max(0, Math.min(1440, Number(report.totalMinutes) || 0)), now),
  ];
  for (const app of Array.isArray(report.usage) ? report.usage : []) {
    const pkg = String(app.packageName || "").slice(0, 200);
    if (!pkg) continue;
    statements.push(
      env.DB.prepare(
        "INSERT INTO fg_usage_snapshots(device_id,usage_date,package_name,app_name,foreground_ms,synced_at) " +
          "VALUES(?,?,?,?,?,?) ON CONFLICT(device_id,usage_date,package_name) DO UPDATE SET " +
          "foreground_ms=excluded.foreground_ms, app_name=excluded.app_name, synced_at=excluded.synced_at",
      ).bind(
        deviceId,
        report.date,
        pkg,
        String(app.label || "App").slice(0, 100),
        Math.max(0, Math.round((Number(app.minutes) || 0) * 60000)),
        now,
      ),
    );
  }
  await env.DB.batch(statements);
}

/** Inserts an alert at most once per kind per day, so a flapping connection is not noisy. */
export async function addAlert(env, deviceId, kind, title, body) {
  const since = Math.floor(Date.now() / 1000) - 86400;
  const existing = await env.DB.prepare(
    "SELECT id FROM fg_alerts WHERE device_id = ? AND alert_type = ? AND created_at > ? LIMIT 1",
  )
    .bind(deviceId, kind, since)
    .first();
  if (existing) return false;
  await env.DB.prepare(
    "INSERT INTO fg_alerts(id,device_id,alert_type,title,body,created_at,read_at) VALUES(?,?,?,?,?,?,NULL)",
  )
    .bind(crypto.randomUUID(), deviceId, kind, String(title).slice(0, 120), String(body).slice(0, 400), Math.floor(Date.now() / 1000))
    .run();
  return true;
}
