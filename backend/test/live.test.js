import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { handleLive } from "../legacy-v02/live.js";
import { handleConfig } from "../legacy-v02/config.js";
import { handleEvents } from "../legacy-v02/events.js";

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
`;

function migrate(db) {
  const sql = readFileSync(new URL("../legacy-v02/0006_legacy_v02_config.sql", import.meta.url), "utf8")
    .replace(/--[^\n]*/g, "");
  for (const statement of sql.split(";")) {
    if (statement.trim()) db.exec(statement);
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
