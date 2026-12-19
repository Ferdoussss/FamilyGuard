import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { JSDOM, VirtualConsole } from "jsdom";
import { DASHBOARD_HTML } from "../legacy-v02/ui/shell.js";
import worker from "../legacy-v02/worker-integrated.js";
import { freshEnv, seedDevice } from "./support/d1.js";

const NOW = Date.now();
const ROUTES = [
  "overview", "devices", "screen-time", "apps", "categories", "location", "activity",
  "communications", "alerts", "reports", "family", "security", "settings",
];

const OVERVIEW = {
  ok: true,
  now: NOW,
  device: {
    id: "device-a",
    pairedAt: NOW - 86400000,
    status: { state: "online", lastSeen: NOW - 5000, paused: false, ageMs: 5000 },
    paused: false,
    categories: ["notifications"],
  },
  info: { model: "Pixel 7", android: "14", appVersion: "2.0.2", battery: 62, charging: false, network: "wifi", reportedAt: NOW },
  report: {
    date: "2026-12-19",
    totalMinutes: 311,
    receivedAt: NOW - 60000,
    usage: [{ packageName: "com.whatsapp", label: "WhatsApp", minutes: 142 }],
  },
  week: [{ date: "2026-12-18", minutes: 200 }, { date: "2026-12-19", minutes: 311 }],
  activity: { last24h: [{ type: "notification", count: 12 }], lastEventAt: NOW },
  alerts: { unread: 2, recent: [{ id: "a1", title: "Battery low", at: NOW - 1000, readAt: null }] },
};

const FIXTURES = {
  "/api/overview": OVERVIEW,
  "/api/events": {
    ok: true, total: 1, limit: 5, offset: 0,
    events: [{ id: "e1", type: "notification", ts: NOW - 1000, payload: { sender: "Ahmad", text: "hello" } }],
  },
  "/api/usage/history": { ok: true, days: [{ date: "2026-12-19", minutes: 311, apps: [] }] },
  "/api/apps": { ok: true, days: 30, source: "history", apps: [{ packageName: "com.whatsapp", label: "WhatsApp", minutes: 142 }] },
  "/api/controls/screen-time": { ok: true, limit: null },
  "/api/config/requests": {
    ok: true, supported: ["notifications", "calls", "sms"], paused: false,
    categories: ["notifications"], categoriesReportedAt: NOW, pending: [], decided: [],
  },
  "/api/audit": { ok: true, entries: [{ id: "x1", action: "category.requested", detail: "calls", at: NOW }] },
  "/api/conversations": {
    ok: true,
    conversations: [{ pkg: "com.whatsapp", contact: "Ahmad", messages: 3, lastAt: NOW, preview: "hello" }],
  },
  "/api/alerts": { ok: true, alerts: [{ id: "a1", type: "battery_low", title: "Battery low", body: "15%", at: NOW, readAt: null }] },
  "/api/device/info": { ok: true, info: OVERVIEW.info },
  "/api/live/ticket": { ok: true, deviceId: "device-a", exp: Math.floor(NOW / 1000) + 120, sig: "sig" },
  "/api/live/state": { ok: true, status: OVERVIEW.device.status, alerts: { unread: 2 }, events: [], cursor: NOW },
};

const response = (status, body) => ({ ok: status < 400, status, json: () => Promise.resolve(body) });

function makeServer(handler) {
  const calls = [];
  const fetch = (path, init = {}) => {
    const method = (init.method || "GET").toUpperCase();
    const key = String(path).split("?")[0];
    calls.push({ path: String(path), key, method });
    if (handler) {
      const custom = handler(key, String(path), method, calls);
      if (custom) return custom;
    }
    if (method !== "GET") return Promise.resolve(response(200, { ok: true }));
    const body = FIXTURES[key];
    if (body === undefined) return Promise.resolve(response(404, { ok: false, error: "not found" }));
    return Promise.resolve(response(200, body));
  };
  return { calls, fetch };
}

const settle = (ms = 150) => new Promise((resolve) => setTimeout(resolve, ms));

async function boot({ hash = "#/overview", token = "parent-token-a", server = makeServer() } = {}) {
  const errors = [];
  const virtualConsole = new VirtualConsole();
  virtualConsole.on("jsdomError", (e) => errors.push(e));
  const dom = new JSDOM(DASHBOARD_HTML, {
    url: "https://console.test/" + hash,
    runScripts: "dangerously",
    pretendToBeVisual: true,
    virtualConsole,
    beforeParse(window) {
      window.fetch = server.fetch;
      window.EventSource = class {
        constructor(url) { this.url = url; }
        addEventListener() {}
        close() {}
      };
      window.scrollTo = () => {};
      if (token) window.localStorage.setItem("familyguard_parent_token", token);
    },
  });
  await settle();
  return { dom, w: dom.window, doc: dom.window.document, server, errors };
}

const close = (app) => app.dom.window.close();

test("every dashboard route renders without an error card", async () => {
  const app = await boot();
  for (const id of ROUTES) {
    app.w.location.hash = "#/" + id;
    await settle();
    const main = app.doc.getElementById("main");
    assert.ok(main, "shell missing for " + id);
    assert.equal(main.querySelector("[data-retry]"), null, id + " rendered an error state");
    assert.ok((main.textContent || "").trim().length > 20, id + " rendered nothing");
    assert.equal(app.w.FG.S.route, id);
    assert.match(app.w.document.title, /^FamilyGuard — /, "title not updated for " + id);
    assert.equal(app.doc.querySelector("[data-nav].on").getAttribute("data-nav"), id, "nav highlight wrong for " + id);
  }
  close(app);
});

test("internal navigation never reloads the document", async () => {
  const app = await boot();
  const marker = app.doc.createElement("meta");
  marker.id = "reload-marker";
  app.doc.head.appendChild(marker);
  for (const id of ROUTES.slice(0, 6)) {
    app.w.location.hash = "#/" + id;
    await settle();
  }
  assert.ok(app.doc.getElementById("reload-marker"), "the document was replaced during navigation");
  const navigations = app.errors.filter((e) => /Not implemented: navigation/i.test(e.message || ""));
  assert.equal(navigations.length, 0, "a full page navigation was attempted");
  close(app);
});

test("refreshing while authenticated stays on the requested route", async () => {
  const app = await boot({ hash: "#/apps" });
  assert.equal(app.w.FG.S.route, "apps");
  assert.equal(app.w.location.hash, "#/apps");
  assert.ok(app.doc.querySelector(".side"), "shell not restored");
  close(app);
});

test("a stored token restores the session in a new browser", async () => {
  const first = await boot();
  const stored = first.w.localStorage.getItem("familyguard_parent_token");
  assert.equal(stored, "parent-token-a");
  close(first);

  const second = await boot({ token: stored, hash: "#/activity" });
  assert.equal(second.w.FG.S.route, "activity");
  assert.ok(second.doc.querySelector(".side"));
  assert.equal(second.doc.getElementById("pairBtn"), null, "session was not restored");
  close(second);
});

test("a rejected token returns to pairing and clears storage", async () => {
  const server = makeServer(() => Promise.resolve(response(401, { ok: false, error: "Parent authorization required." })));
  const app = await boot({ server });
  assert.ok(app.doc.getElementById("pairBtn"), "pairing screen not shown");
  assert.equal(app.w.localStorage.getItem("familyguard_parent_token"), null);
  assert.match(app.doc.getElementById("pairMsg").textContent, /expired/i);
  assert.equal(app.doc.querySelectorAll("#pairBtn").length, 1, "pairing rendered more than once");
  close(app);
});

test("a server fault keeps the session and offers a retry", async () => {
  const server = makeServer(() => Promise.resolve(response(500, { ok: false, error: "boom" })));
  const app = await boot({ server });
  assert.ok(app.doc.querySelector(".side"), "shell was torn down by a server fault");
  assert.equal(app.w.localStorage.getItem("familyguard_parent_token"), "parent-token-a");
  assert.ok(app.doc.querySelector("#main [data-retry]"), "no retry offered");
  close(app);
});

test("an offline phone keeps the session and shows the offline state", async () => {
  const server = makeServer(() => Promise.reject(new TypeError("Failed to fetch")));
  const app = await boot({ server });
  assert.ok(app.doc.querySelector(".side"));
  assert.equal(app.w.localStorage.getItem("familyguard_parent_token"), "parent-token-a");
  assert.equal(app.doc.getElementById("offlineBar").hidden, false);
  assert.match(app.doc.getElementById("main").textContent, /offline/i);
  close(app);
});

test("revisiting a route inside the cache window does not refetch", async () => {
  const app = await boot();
  const overviewCalls = () => app.server.calls.filter((c) => c.key === "/api/overview").length;
  const first = overviewCalls();
  assert.equal(first, 1, "boot should check the session exactly once");
  app.w.location.hash = "#/apps";
  await settle();
  app.w.location.hash = "#/overview";
  await settle();
  assert.equal(overviewCalls(), first, "overview was refetched on revisit");
  close(app);
});

test("back and forward render the right page", async () => {
  const app = await boot();
  app.w.location.hash = "#/apps";
  await settle();
  app.w.location.hash = "#/activity";
  await settle();
  app.w.history.back();
  await settle();
  assert.equal(app.w.FG.S.route, "apps");
  app.w.history.forward();
  await settle();
  assert.equal(app.w.FG.S.route, "activity");
  close(app);
});

test("an unknown route is rewritten to the overview", async () => {
  const app = await boot({ hash: "#/nonsense" });
  assert.equal(app.w.location.hash, "#/overview");
  assert.equal(app.w.FG.S.route, "overview");
  close(app);
});

test("page filters survive navigating away and back", async () => {
  const app = await boot();
  app.w.location.hash = "#/activity";
  await settle();
  const sms = [...app.doc.querySelectorAll("#tabs [data-f]")].find((b) => b.getAttribute("data-f") === "type=sms");
  assert.ok(sms, "filter tab missing");
  sms.click();
  await settle();
  assert.ok(app.server.calls.some((c) => c.path.includes("type=sms")), "filter never applied");

  app.w.location.hash = "#/apps";
  await settle();
  app.w.location.hash = "#/activity";
  await settle();

  const active = app.doc.querySelector('#tabs [data-f="type=sms"]');
  assert.ok(active.classList.contains("on"), "the selected filter was forgotten");
  assert.equal(app.w.FG.state("filter"), "type=sms", "the filter state was lost");
  assert.ok((app.doc.getElementById("main").textContent || "").length > 20, "the filtered view came back empty");
  close(app);
});

test("switching language re-renders in place without blanking the page", async () => {
  const app = await boot();
  app.w.location.hash = "#/settings";
  await settle();
  app.doc.getElementById("langBtn").click();
  await settle();
  assert.equal(app.w.FG.S.lang, "fa");
  assert.equal(app.doc.documentElement.getAttribute("dir"), "rtl");
  assert.ok((app.doc.getElementById("main").textContent || "").length > 20, "page went blank after a language switch");
  app.doc.getElementById("langBtn").click();
  await settle();
  assert.equal(app.w.FG.S.lang, "en");
  close(app);
});

test("the dashboard source contains no full-page reload", () => {
  const source = ["app-core.js", "app-pages-a.js", "app-pages-b.js"]
    .map((file) => readFileSync(new URL(`../legacy-v02/ui/${file}`, import.meta.url), "utf8"))
    .join("\n");
  assert.equal(/location\.reload/.test(source), false, "a full-page reload is still wired up");
});

test("every endpoint the dashboard calls is served by the worker", async () => {
  const env = freshEnv();
  const { parentToken } = seedDevice(env);
  const source = ["app-core.js", "app-pages-a.js", "app-pages-b.js"]
    .map((file) => readFileSync(new URL(`../legacy-v02/ui/${file}`, import.meta.url), "utf8"))
    .join("\n");
  const calls = [...source.matchAll(/F\.api\('(\/api\/[^'?]+)'(?:,\{method:'(POST|DELETE)')?/g)]
    .map((m) => ({ path: m[1], method: m[2] || "GET" }));
  const unique = [...new Map(calls.map((c) => [c.path + " " + c.method, c])).values()];
  assert.ok(unique.length >= 10, "expected the UI to call at least ten endpoints, saw " + unique.length);

  for (const { path, method } of unique) {
    const request = new Request("https://worker.test" + path, {
      method,
      headers: { Authorization: "Bearer " + parentToken, "Content-Type": "application/json" },
      body: method === "GET" ? undefined : "{}",
    });
    const res = await worker.fetch(request, env);
    assert.notEqual(res.status, 404, path + " is not routed by the worker");
    assert.notEqual(res.status, 401, path + " rejected a valid parent token");
  }
});
