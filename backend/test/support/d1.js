import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { createHash } from "node:crypto";

export const sha256 = (value) => createHash("sha256").update(value).digest("hex");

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

export class FakeD1 {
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

const SCHEMA = `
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

/** Real SQLite behind a D1-shaped adapter, so the worker's SQL actually runs. */
export function freshEnv() {
  const db = new DatabaseSync(":memory:");
  db.exec(SCHEMA);
  for (const file of ["0006_legacy_v02_config.sql", "0007_legacy_v02_dashboard.sql"]) {
    const sql = readFileSync(new URL(`../../legacy-v02/${file}`, import.meta.url), "utf8")
      .replace(/--[^\n]*/g, "");
    for (const statement of sql.split(";")) if (statement.trim()) db.exec(statement);
  }
  return { DB: new FakeD1(db), raw: db };
}

export function seedDevice(env, { id = "device-a", parent = "parent-token-a", device = "device-token-a" } = {}) {
  env.raw
    .prepare(
      "INSERT INTO devices(device_id, device_token_hash, parent_token_hash, consent_at, last_seen, created_at) VALUES(?,?,?,?,?,?)",
    )
    .run(id, sha256(device), sha256(parent), 1, Math.floor(Date.now() / 1000), 1);
  return { deviceId: id, parentToken: parent, deviceToken: device };
}
