import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { handleLive } from "../legacy-v02/live.js";
import { handleConfig } from "../legacy-v02/config.js";
import { handleEvents } from "../legacy-v02/events.js";
import { handleDashboardApi } from "../legacy-v02/dashboard-api.js";
import { recordUsage, addAlert } from "../legacy-v02/device-info.js";

/** Minimal D1 stand-in backed by a real SQLite database, so the SQL under test runs. */
class Statement {
  constructor(db, sql) {
    this.db = db;
    this.sql = sql;
    this.params = [];
  }
  bind(...params) {
    this.params = params;
    return this;
  }
  async first() {
    return this.db.prepare(this.sql).get(...this.params) ?? null;
  }
  async all() {
    return { results: this.db.prepare(this.sql).all(...this.params) };
  }
  async run() {
    const info = this.db.prepare(this.sql).run(...this.params);
    return { meta: { changes: Number(info.changes || 0) } };
  }
}

class FakeD1 {
  constructor(db) {
    this.db = db;
  }
  prepare(sql) {
    return new Statement(this.db, sql);
  }
  async batch(statements) {
    const results = [];
    for (const statement of statements) results.push(await statement.run());
    return results;
  }
}

const sha256 = (value) => createHash("sha256").update(value).digest("hex");

const BASE_SCHEMA = `
CREATE TABLE devices (
  device_id TEXT PRIMARY KEY,
  device_token_hash TEXT,
  parent_token_hash TEXT,
  pair_code_hash TEXT,
  pair_expires_at INTEGER,
  consent_at INTEGER,
  last_seen INTEGER,
  report_json TEXT,
  created_at INTEGER
);
CREATE TABLE fg_events (
  id TEXT PRIMARY KEY,
  device_id TEXT NOT NULL,
  client_id TEXT,
  event_type TEXT NOT NULL,
  occurred_at_ms INTEGER NOT NULL,
  ref TEXT,
  dedupe_key TEXT,
  payload TEXT,
  received_at INTEGER,
  removed_at INTEGER
);
CREATE UNIQUE INDEX idx_fg_events_dedupe ON fg_events(device_id, dedupe_key);
CREATE TABLE fg_device_settings (
  device_id TEXT PRIMARY KEY,
  events_paused INTEGER DEFAULT 0,
  updated_at INTEGER
);
CREATE TABLE fg_usage_snapshots (
  device_id TEXT NOT NULL,
  usage_date TEXT NOT NULL,
  package_name TEXT NOT NULL,
  app_name TEXT,
  foreground_ms INTEGER NOT NULL,
  synced_at INTEGER
);
CREATE TABLE fg_alerts (
  id TEXT PRIMARY KEY,
  device_id TEXT NOT NULL,
  alert_type TEXT NOT NULL,
  title TEXT,
  body TEXT,
  created_at INTEGER NOT NULL,
  read_at INTEGER
);
`;

function migrate(db) {
  for (const file of ["0006_legacy_v02_config.sql", "0007_legacy_v02_dashboard.sql"]) {
    const sql = readFileSync(new URL(`../legacy-v02/${file}`, import.meta.url), "utf8")
      .replace(/--[^\n]*/g, "");
    for (const statement of sql.split(";")) {
      if (statement.trim()) db.exec(statement);
    }
  }
}

function freshEnv() {
  const db = new DatabaseSync(":memory:");
  db.exec(BASE_SCHEMA);
  migrate(db);
  return { DB: new FakeD1(db), raw: db };
}

function seedDevice(env, { id = "device-a", parent = "parent-token-a", device = "device-token-a", lastSeen = null } = {}) {
  env.raw
    .prepare(
      "INSERT INTO devices(device_id, device_token_hash, parent_token_hash, consent_at, last_seen, created_at) VALUES(?,?,?,?,?,?)",
    )
    .run(id, sha256(device), sha256(parent), 1, lastSeen, 1);
  return { deviceId: id, parentToken: parent, deviceToken: device };
}

function get(path, token) {
  const headers = token ? { Authorization: `Bearer ${token}` } : {};
  return new Request(`https://familyguard.test${path}`, { method: "GET", headers });
}

function post(path, body, token) {
  const headers = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  return new Request(`https://familyguard.test${path}`, {
    method: "POST",
    headers,
    body: JSON.stringify(body ?? {}),
  });
}

const now = () => Math.floor(Date.now() / 1000);

test("migration adds the audit and request tables without touching existing rows", () => {
  const env = freshEnv();
  const device = seedDevice(env, { lastSeen: now() });
  const columns = env.raw.prepare("SELECT name FROM pragma_table_info('fg_device_settings')").all().map((c) => c.name);
  assert.ok(columns.includes("categories"));
  assert.ok(columns.includes("categories_at"));
  const audit = env.raw.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='fg_audit'").all();
  assert.equal(audit.length, 1);
  assert.equal(env.raw.prepare("SELECT COUNT(*) AS n FROM devices WHERE device_id = ?").get(device.deviceId).n, 1);
});

test("live ticket needs a parent token", async () => {
  const env = freshEnv();
  seedDevice(env);
  const anonymous = await handleLive(post("/api/live/ticket"), env, new URL("https://x/api/live/ticket"));
  assert.equal(anonymous.status, 401);
  const wrong = await handleLive(
    post("/api/live/ticket", {}, "not-a-token"),
    env,
    new URL("https://x/api/live/ticket"),
  );
  assert.equal(wrong.status, 401);
});

test("live ticket is scoped to one device and expires", async () => {
  const env = freshEnv();
  const a = seedDevice(env, { id: "device-a", parent: "parent-a" });
  seedDevice(env, { id: "device-b", parent: "parent-b" });

  const response = await handleLive(post("/api/live/ticket"), env, new URL("https://x/api/live/ticket"));
  assert.equal(response.status, 401, "no bearer token");

  const okResponse = await handleLive(
    post("/api/live/ticket", {}, a.parentToken),
    env,
    new URL("https://x/api/live/ticket"),
  );
  assert.equal(okResponse.status, 200);
  const ticket = await okResponse.json();
  assert.equal(ticket.deviceId, "device-a");
  assert.ok(ticket.exp > Date.now());
  assert.ok(ticket.sig.length > 20);

  const forged = await handleLive(
    get(`/api/live/stream?d=device-a&e=${ticket.exp}&s=${ticket.sig.replace(/.$/, "x")}`),
    env,
    new URL(`https://x/api/live/stream?d=device-a&e=${ticket.exp}&s=${ticket.sig.replace(/.$/, "x")}`),
  );
  assert.equal(forged.status, 401, "a tampered signature is rejected");

  const expired = await handleLive(
    get("/api/live/stream?d=device-a&e=1000&s=whatever"),
    env,
    new URL("https://x/api/live/stream?d=device-a&e=1000&s=whatever"),
  );
  assert.equal(expired.status, 401, "an expired ticket is rejected");
});

test("stream opens with a status frame for a valid ticket", async () => {
  const env = freshEnv();
  const a = seedDevice(env, { lastSeen: now() });
  const ticket = await (
    await handleLive(post("/api/live/ticket", {}, a.parentToken), env, new URL("https://x/api/live/ticket"))
  ).json();
  const path = `/api/live/stream?d=${ticket.deviceId}&e=${ticket.exp}&s=${encodeURIComponent(ticket.sig)}`;
  const response = await handleLive(get(path), env, new URL(`https://x${path}`));
  assert.equal(response.status, 200);
  assert.match(response.headers.get("Content-Type"), /text\/event-stream/);

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffered = "";
  while (!buffered.includes("event: status")) {
    const { value, done } = await reader.read();
    if (done) break;
    buffered += decoder.decode(value, { stream: true });
  }
  await reader.cancel();
  assert.match(buffered, /retry: 5000/);
  assert.match(buffered, /"state":"online"/);
});

test("state reports online, delayed and offline without guessing", async () => {
  const env = freshEnv();
  const a = seedDevice(env, { lastSeen: now() - 30 });
  const read = async () =>
    (
      await handleLive(get("/api/live/state", a.parentToken), env, new URL("https://x/api/live/state"))
    ).json();

  assert.equal((await read()).status.state, "online");

  env.raw.prepare("UPDATE devices SET last_seen = ? WHERE device_id = ?").run(now() - 400, a.deviceId);
  assert.equal((await read()).status.state, "delayed");

  env.raw.prepare("UPDATE devices SET last_seen = ? WHERE device_id = ?").run(now() - 4000, a.deviceId);
  assert.equal((await read()).status.state, "offline");

  env.raw.prepare("UPDATE devices SET last_seen = NULL WHERE device_id = ?").run(a.deviceId);
  assert.equal((await read()).status.state, "never");
});

test("state only returns events after the cursor", async () => {
  const env = freshEnv();
  const a = seedDevice(env, { lastSeen: now() });
  const insert = env.raw.prepare(
    "INSERT INTO fg_events(id,device_id,event_type,occurred_at_ms,payload,received_at) VALUES(?,?,?,?,?,?)",
  );
  insert.run("e1", a.deviceId, "notification", 1_000, JSON.stringify({ app: "WhatsApp", text: "one" }), 1);
  insert.run("e2", a.deviceId, "notification", 2_000, JSON.stringify({ app: "WhatsApp", text: "two" }), 2);

  const first = await (
    await handleLive(get("/api/live/state?since=0", a.parentToken), env, new URL("https://x/api/live/state?since=0"))
  ).json();
  assert.deepEqual(first.events.map((e) => e.id), ["e1", "e2"]);
  assert.equal(first.cursor, 2_000);

  const second = await (
    await handleLive(
      get("/api/live/state?since=2000", a.parentToken),
      env,
      new URL("https://x/api/live/state?since=2000"),
    )
  ).json();
  assert.deepEqual(second.events, []);
});

test("unsupported categories are rejected before anything is written", async () => {
  const env = freshEnv();
  const a = seedDevice(env);
  const response = await handleConfig(
    post("/api/config/request", { category: "keylogger" }, a.parentToken),
    env,
    new URL("https://x/api/config/request"),
  );
  assert.equal(response.status, 400);
  assert.equal(env.raw.prepare("SELECT COUNT(*) AS n FROM fg_category_requests").get().n, 0);
});

test("a request waits for the phone and the decision is audited", async () => {
  const env = freshEnv();
  const a = seedDevice(env);

  const requested = await (
    await handleConfig(
      post("/api/config/request", { category: "sms" }, a.parentToken),
      env,
      new URL("https://x/api/config/request"),
    )
  ).json();
  assert.equal(requested.pending.length, 1);
  assert.equal(requested.pending[0].category, "sms");

  const duplicate = await (
    await handleConfig(
      post("/api/config/request", { category: "sms" }, a.parentToken),
      env,
      new URL("https://x/api/config/request"),
    )
  ).json();
  assert.equal(duplicate.pending.length, 1, "a second request does not duplicate");

  const deviceView = await (
    await handleConfig(get("/api/config", a.deviceToken), env, new URL("https://x/api/config"))
  ).json();
  assert.equal(deviceView.pending.length, 1);

  const requestId = deviceView.pending[0].id;
  const decided = await handleConfig(
    post("/api/config/decide", { id: requestId, decision: "approved" }, a.deviceToken),
    env,
    new URL("https://x/api/config/decide"),
  );
  assert.equal(decided.status, 200);

  const after = await (
    await handleConfig(get("/api/config/requests", a.parentToken), env, new URL("https://x/api/config/requests"))
  ).json();
  assert.equal(after.pending.length, 0);
  assert.equal(after.decided.length, 1);
  assert.equal(after.decided[0].decision, "approved");

  const audit = await (
    await handleConfig(get("/api/audit", a.parentToken), env, new URL("https://x/api/audit"))
  ).json();
  assert.deepEqual(
    audit.entries.map((entry) => entry.action).sort(),
    ["category.approved", "category.requested"],
  );
});

test("one family cannot read another family's requests", async () => {
  const env = freshEnv();
  const a = seedDevice(env, { id: "device-a", parent: "parent-a", device: "device-token-a" });
  const b = seedDevice(env, { id: "device-b", parent: "parent-b", device: "device-token-b" });

  await handleConfig(
    post("/api/config/request", { category: "calls" }, a.parentToken),
    env,
    new URL("https://x/api/config/request"),
  );

  const otherFamily = await (
    await handleConfig(get("/api/config/requests", b.parentToken), env, new URL("https://x/api/config/requests"))
  ).json();
  assert.deepEqual(otherFamily.pending, []);

  const otherDevice = await (
    await handleConfig(get("/api/config", b.deviceToken), env, new URL("https://x/api/config"))
  ).json();
  assert.deepEqual(otherDevice.pending, []);

  const audit = await (
    await handleConfig(get("/api/audit", b.parentToken), env, new URL("https://x/api/audit"))
  ).json();
  assert.deepEqual(audit.entries, []);
});

test("the phone's reported categories are stored and filtered", async () => {
  const env = freshEnv();
  const a = seedDevice(env, { lastSeen: now() });
  const response = await handleEvents(
    post("/api/events", { events: [], categories: ["sms", "teleportation", "notifications"] }, a.deviceToken),
    env,
    new URL("https://x/api/events"),
  );
  assert.equal(response.status, 200);

  const state = await (
    await handleConfig(get("/api/config/requests", a.parentToken), env, new URL("https://x/api/config/requests"))
  ).json();
  assert.deepEqual(state.categories.sort(), ["notifications", "sms"]);
  assert.ok(state.categoriesReportedAt > 0);
});

test("pausing is written to the audit trail", async () => {
  const env = freshEnv();
  const a = seedDevice(env, { lastSeen: now() });
  const response = await handleEvents(
    post("/api/events/pause", { paused: true }, a.parentToken),
    env,
    new URL("https://x/api/events/pause"),
  );
  assert.equal(response.status, 200);
  const audit = await (
    await handleConfig(get("/api/audit", a.parentToken), env, new URL("https://x/api/audit"))
  ).json();
  assert.deepEqual(audit.entries.map((entry) => entry.action), ["events.paused"]);
});

const dash = (request, env) => handleDashboardApi(request, env, new URL(request.url));

test("overview reports nothing rather than zero when the phone is silent", async () => {
  const env = freshEnv();
  const a = seedDevice(env, { lastSeen: null });
  const data = await (await dash(get("/api/overview", a.parentToken), env)).json();
  assert.equal(data.info, null);
  assert.equal(data.report, null);
  assert.deepEqual(data.week, []);
  assert.equal(data.device.status.state, "never");
  assert.equal(data.activity.total, 0);
  assert.equal(data.alerts.unread, 0);
});

test("usage reports become daily totals and per-app history", async () => {
  const env = freshEnv();
  const a = seedDevice(env, { lastSeen: now() });
  const report = {
    date: "2026-12-19",
    totalMinutes: 120,
    usage: [
      { packageName: "com.whatsapp", label: "WhatsApp", minutes: 90 },
      { packageName: "com.android.chrome", label: "Chrome", minutes: 30 },
    ],
  };
  await recordUsage(env, a.deviceId, report);
  await recordUsage(env, a.deviceId, report);

  assert.equal(env.raw.prepare("SELECT COUNT(*) AS n FROM fg_daily_totals").get().n, 1);
  assert.equal(env.raw.prepare("SELECT COUNT(*) AS n FROM fg_usage_snapshots").get().n, 2);

  const history = await (await dash(get("/api/usage/history?days=7", a.parentToken), env)).json();
  assert.equal(history.days.length, 1);
  assert.equal(history.days[0].minutes, 120);
  assert.equal(history.days[0].top[0].label, "WhatsApp");
  assert.equal(history.days[0].top[0].minutes, 90);

  const apps = await (await dash(get("/api/apps?days=30", a.parentToken), env)).json();
  assert.equal(apps.source, "history");
  assert.equal(apps.apps[0].packageName, "com.whatsapp");
  assert.equal(apps.apps[0].minutes, 90);
});

test("apps fall back to the latest report and say so", async () => {
  const env = freshEnv();
  const a = seedDevice(env, { lastSeen: now() });
  env.raw
    .prepare("UPDATE devices SET report_json = ? WHERE device_id = ?")
    .run(JSON.stringify({
      date: "2026-12-19",
      totalMinutes: 30,
      usage: [{ packageName: "com.tencent.ig", label: "PUBG MOBILE", minutes: 30 }],
      installedApps: [],
    }), a.deviceId);

  const apps = await (await dash(get("/api/apps", a.parentToken), env)).json();
  assert.equal(apps.source, "latest-report");
  assert.equal(apps.reportDate, "2026-12-19");
  assert.equal(apps.apps[0].label, "PUBG MOBILE");
});

test("alerts are listed, marked read individually and all at once", async () => {
  const env = freshEnv();
  const a = seedDevice(env, { lastSeen: now() });
  assert.equal(await addAlert(env, a.deviceId, "low_battery", "Battery is low", "12%"), true);
  assert.equal(await addAlert(env, a.deviceId, "low_battery", "Battery is low", "11%"), false);
  await addAlert(env, a.deviceId, "device_offline", "Out of contact", "20 minutes");

  const listed = await (await dash(get("/api/alerts", a.parentToken), env)).json();
  assert.equal(listed.alerts.length, 2);
  assert.equal(listed.alerts.filter((alert) => alert.readAt === null).length, 2);

  const first = listed.alerts[0].id;
  await dash(post("/api/alerts/read", { id: first }, a.parentToken), env);
  const partial = await (await dash(get("/api/alerts", a.parentToken), env)).json();
  assert.equal(partial.alerts.filter((alert) => alert.readAt === null).length, 1);

  await dash(post("/api/alerts/read", { all: true }, a.parentToken), env);
  const all = await (await dash(get("/api/alerts", a.parentToken), env)).json();
  assert.equal(all.alerts.filter((alert) => alert.readAt === null).length, 0);
});

test("device self-report is stored, bounded and readable by the parent", async () => {
  const env = freshEnv();
  const a = seedDevice(env, { lastSeen: now() });
  const stored = await dash(
    post("/api/device/info", { model: "Pixel 7", android: "14", appVersion: "2.0.1", battery: 143, charging: true, network: "wifi" }, a.deviceToken),
    env,
  );
  assert.equal(stored.status, 200);

  const data = await (await dash(get("/api/device/info", a.parentToken), env)).json();
  assert.equal(data.info.model, "Pixel 7");
  assert.equal(data.info.android, "14");
  assert.equal(data.info.battery, null, "an impossible battery value is dropped, not clamped");
  assert.equal(data.info.charging, true);
  assert.equal(data.info.network, "wifi");
});

test("a sync request is handed to the phone exactly once", async () => {
  const env = freshEnv();
  const a = seedDevice(env, { lastSeen: now() });
  const requested = await dash(post("/api/device/sync", {}, a.parentToken), env);
  assert.equal(requested.status, 200);

  const first = await (await handleConfig(get("/api/config", a.deviceToken), env, new URL("https://x/api/config"))).json();
  assert.equal(first.syncRequested, true);

  const second = await (await handleConfig(get("/api/config", a.deviceToken), env, new URL("https://x/api/config"))).json();
  assert.equal(second.syncRequested, false, "the request is cleared after delivery");
});

test("one family sees nothing of another family's dashboard", async () => {
  const env = freshEnv();
  const a = seedDevice(env, { id: "device-a", parent: "parent-a", device: "device-token-a", lastSeen: now() });
  const b = seedDevice(env, { id: "device-b", parent: "parent-b", device: "device-token-b", lastSeen: now() });
  await recordUsage(env, a.deviceId, { date: "2026-12-19", totalMinutes: 500, usage: [] });
  await addAlert(env, a.deviceId, "device_offline", "Out of contact", "x");

  const other = await (await dash(get("/api/overview", b.parentToken), env)).json();
  assert.deepEqual(other.week, []);
  assert.equal(other.alerts.unread, 0);

  const otherAlerts = await (await dash(get("/api/alerts", b.parentToken), env)).json();
  assert.deepEqual(otherAlerts.alerts, []);

  const anonymous = await dash(get("/api/overview", ""), env);
  assert.equal(anonymous.status, 401);
});

test("the event filter accepts login=1 and rejects type=login", async () => {
  const env = freshEnv();
  const a = seedDevice(env, { lastSeen: now() });

  const wrong = await handleEvents(
    get("/api/events?type=login", a.parentToken), env,
    new URL("https://x/api/events?type=login"),
  );
  assert.equal(wrong.status, 400, "an unknown event type must not be treated as a filter");

  const right = await handleEvents(
    get("/api/events?login=1", a.parentToken), env,
    new URL("https://x/api/events?login=1"),
  );
  assert.equal(right.status, 200);
  const data = await right.json();
  assert.equal(data.ok, true);
  assert.ok(Array.isArray(data.events));
});

test("an upload counts as contact even without an app version", async () => {
  const env = freshEnv();
  const a = seedDevice(env, { lastSeen: null });
  const response = await handleEvents(
    post("/api/events", { events: [], categories: [] }, a.deviceToken),
    env,
    new URL("https://x/api/events"),
  );
  assert.equal(response.status, 200);
  const row = env.raw.prepare("SELECT last_seen FROM devices WHERE device_id = ?").get(a.deviceId);
  assert.ok(row.last_seen > 0, "the device that just uploaded is not 'never contacted'");
});
