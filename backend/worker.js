const DASHBOARD_HTML = "<!doctype html>\n<html lang=\"en\">\n<head>\n<meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">\n<meta name=\"theme-color\" content=\"#101b36\"><title>FamilyGuard · Parent dashboard</title>\n<style>\n:root{color-scheme:dark;--bg:#0b1224;--panel:#131f39;--line:#293957;--text:#f4f7ff;--muted:#9aabc7;--blue:#83adff;--green:#55d6a0;font-family:system-ui,-apple-system,sans-serif}\n*{box-sizing:border-box}body{margin:0;background:radial-gradient(ellipse at 80% -10%,#243b68 0,transparent 45%),var(--bg);color:var(--text);min-height:100vh}\n.wrap{max-width:980px;margin:auto;padding:26px 18px 50px}.top{display:flex;align-items:center;justify-content:space-between;gap:16px;margin-bottom:24px}\n.brand{display:flex;align-items:center;gap:12px}.mark{width:46px;height:46px;border-radius:15px;background:linear-gradient(145deg,#8cb7ff,#536fe0);display:grid;place-items:center;color:#09152c;font-size:24px;font-weight:900}\nh1{font-size:22px;margin:0}.sub{font-size:12px;color:var(--muted);margin-top:4px}.state{font-size:11px;border:1px solid var(--line);padding:8px 11px;border-radius:30px;color:var(--muted)}\n.hero{border:1px solid #344b73;background:linear-gradient(120deg,#1b3157,#142440 70%);border-radius:22px;padding:23px;margin:18px 0 16px;display:flex;justify-content:space-between;align-items:center;gap:20px}\n.hero h2{margin:0 0 7px;font-size:20px}.hero p{margin:0;color:#b7c7e3;font-size:13px;line-height:1.55}.orb{width:60px;height:60px;flex:none;border-radius:20px;background:#ffffff12;display:grid;place-items:center;font-size:28px}\n.grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin:14px 0}.card,.panel{background:var(--panel);border:1px solid var(--line);border-radius:18px;padding:18px;min-width:0}\n.metric-label{font-size:12px;color:var(--muted)}.metric{font-size:28px;font-weight:750;margin:9px 0 3px}.hint{font-size:11px;color:var(--muted)}\n.section{margin-top:18px}.section-head{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:12px}.section h3{font-size:15px;margin:0}\n.row{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:12px 0;border-bottom:1px solid #253450}.row:last-child{border:0}.row small{display:block;color:var(--muted);font-size:11px;margin-top:4px}.row strong{font-size:13px}\n.empty{padding:26px 12px;text-align:center;color:var(--muted);font-size:13px;line-height:1.6}\nbutton,input{font:inherit}button{border:0;border-radius:12px;padding:12px 16px;background:linear-gradient(135deg,#8db7ff,#6388f4);color:#07152d;font-weight:750;cursor:pointer}button.secondary{background:#263958;color:#e4edff;border:1px solid #3a5277}button.danger{background:#432b3a;color:#ffb4b4;border:1px solid #744355}button:disabled{opacity:.45;cursor:not-allowed}\ninput{width:100%;background:#0d1830;border:1px solid #344968;border-radius:12px;padding:14px;color:var(--text);outline:none}input:focus{border-color:var(--blue)}\n.pair{display:flex;gap:10px;margin-top:12px}.pair input{max-width:230px;letter-spacing:4px;font-size:18px;font-weight:700}\n.notice{font-size:12px;line-height:1.6;color:#b9c8e2;background:#182944;border:1px solid #344b6e;padding:13px 15px;border-radius:13px;margin-top:14px}.notice b{color:#fff}.msg{font-size:12px;margin-top:12px;color:#ffc66d;min-height:18px}\n[hidden]{display:none!important}footer{color:#7184a3;font-size:11px;margin-top:24px;text-align:center}\n@media(max-width:620px){.wrap{padding:20px 13px 38px}.hero{padding:19px}.orb{width:50px;height:50px}.grid{grid-template-columns:1fr}.metric{font-size:25px}.top{align-items:flex-start}.pair{flex-direction:column}.pair input{max-width:none}.pair button{width:100%}}\n</style></head>\n<body><main class=\"wrap\">\n<header class=\"top\"><div class=\"brand\"><div class=\"mark\">F</div><div><h1>FamilyGuard</h1><div class=\"sub\">PARENT DASHBOARD · REMOTE REPORTS</div></div></div><span class=\"state\" id=\"connection\">NOT CONNECTED</span></header>\n<section class=\"hero\"><div><h2>Stay informed. Stay connected.</h2><p>View the latest screen-time report shared by your paired Android device.<br>Reports refresh when the device synchronizes.</p></div><div class=\"orb\">⌁</div></section>\n<section class=\"panel\" id=\"pairPanel\"><div class=\"section-head\"><h3>Connect an Android device</h3><span class=\"state\">PAIRING</span></div>\n<p class=\"sub\" style=\"font-size:13px;line-height:1.6\">On the Android phone, open FamilyGuard, review the sharing notice, and choose <b>Allow parent connection</b>. Enter the 12-digit code shown on that phone.</p>\n<div class=\"pair\"><input id=\"pairCode\" inputmode=\"numeric\" autocomplete=\"one-time-code\" maxlength=\"12\" placeholder=\"12-digit code\" aria-label=\"12-digit pairing code\"><button id=\"pairBtn\">Connect device</button></div><div class=\"msg\" id=\"pairMsg\" role=\"status\"></div>\n<div class=\"notice\"><b>Privacy:</b> screen-time totals, app names and package identifiers are sent to the configured cloud database after the Android user approves pairing. Only the latest report is retained. Disconnecting deletes the paired record and latest report.</div></section>\n<section id=\"connectedPanel\" hidden>\n<div class=\"grid\"><article class=\"card\"><div class=\"metric-label\">Today's screen time</div><div class=\"metric\" id=\"totalTime\">—</div><div class=\"hint\">Reported by Android</div></article><article class=\"card\"><div class=\"metric-label\">Installed apps</div><div class=\"metric\" id=\"installedCount\">—</div><div class=\"hint\">Launchable apps reported</div></article><article class=\"card\"><div class=\"metric-label\">Last synchronization</div><div class=\"metric\" id=\"lastSync\">—</div><div class=\"hint\" id=\"deviceId\">Device</div></article></div>\n<section class=\"section\"><div class=\"section-head\"><h3>App usage today</h3><button class=\"secondary\" id=\"refreshBtn\">Refresh</button></div><div class=\"panel\" id=\"usageList\"><div class=\"empty\">No report received yet.</div></div></section>\n<section class=\"section\"><div class=\"section-head\"><h3>Installed apps</h3><span class=\"state\" id=\"appsCount\">0 apps</span></div><div class=\"panel\" id=\"appsList\"><div class=\"empty\">No app list received yet.</div></div></section>\n<div class=\"section-head\" style=\"margin-top:18px\"><span class=\"sub\" id=\"reportDate\">Waiting for first report</span><button class=\"danger\" id=\"disconnectBtn\">Disconnect device</button></div></section>\n<footer>FamilyGuard · Consent-based monitoring · No ads or analytics</footer></main>\n<script>\nconst $ = id => document.getElementById(id);\nlet parentToken = localStorage.getItem(\"familyguard_parent_token\") || \"\";\nasync function call(path, options={}) {\n  const headers = Object.assign({\"Content-Type\":\"application/json\"}, options.headers || {});\n  if (parentToken) headers.Authorization = \"Bearer \" + parentToken;\n  const response = await fetch(path, Object.assign({}, options, {headers}));\n  const data = await response.json().catch(()=>({error:\"Invalid server response\"}));\n  if (!response.ok) throw new Error(data.error || \"Request failed (\" + response.status + \")\");\n  return data;\n}\nfunction duration(minutes) {\n  const n=Math.max(0,Number(minutes)||0),h=Math.floor(n/60),m=n%60;\n  return h ? h+\"h \"+m+\"m\" : m+\"m\";\n}\nfunction showPaired(paired) {\n  $(\"pairPanel\").hidden=paired;$(\"connectedPanel\").hidden=!paired;\n  $(\"connection\").textContent=paired?\"PAIRED DEVICE\":\"NOT CONNECTED\";\n}\nasync function connect() {\n  const code=$(\"pairCode\").value.trim();\n  if(!/^\\d{12}$/.test(code)){$(\"pairMsg\").textContent=\"Enter all 12 digits.\";return;}\n  $(\"pairBtn\").disabled=true;$(\"pairMsg\").textContent=\"Connecting securely…\";\n  try {\n    const data=await call(\"/api/pair/claim\",{method:\"POST\",body:JSON.stringify({code})});\n    parentToken=data.parentToken;localStorage.setItem(\"familyguard_parent_token\",parentToken);\n    $(\"pairMsg\").textContent=\"Device paired. Loading report…\";showPaired(true);await refresh();\n  } catch(e){$(\"pairMsg\").textContent=e.message;}\n  finally{$(\"pairBtn\").disabled=false;}\n}\nfunction renderRows(target,items,showTime) {\n  const box=$(target);box.innerHTML=\"\";\n  if(!items||!items.length){box.innerHTML='<div class=\"empty\">No data reported yet.</div>';return;}\n  items.forEach(item=>{\n    const row=document.createElement(\"div\");row.className=\"row\";\n    const left=document.createElement(\"div\"),name=document.createElement(\"strong\"),sub=document.createElement(\"small\");\n    name.textContent=item.label||\"App\";sub.textContent=item.packageName||\"\";left.append(name,sub);row.append(left);\n    if(showTime){const right=document.createElement(\"strong\");right.textContent=duration(item.minutes);row.append(right);}\n    box.append(row);\n  });\n}\nasync function refresh() {\n  $(\"refreshBtn\").disabled=true;\n  try {\n    const data=await call(\"/api/report\"),r=data.report;\n    $(\"deviceId\").textContent=\"ID: \"+data.deviceId;\n    $(\"lastSync\").textContent=data.lastSeen?new Date(data.lastSeen*1000).toLocaleString():\"Not yet\";\n    $(\"reportDate\").textContent=r?\"Report date: \"+(r.date||\"Today\"):\"Waiting for first report\";\n    if(!r)return;\n    $(\"totalTime\").textContent=duration(r.totalMinutes);\n    $(\"installedCount\").textContent=(r.installedApps||[]).length;\n    $(\"appsCount\").textContent=(r.installedApps||[]).length+\" apps\";\n    renderRows(\"usageList\",r.usage||[],true);renderRows(\"appsList\",r.installedApps||[],false);\n  } catch(e) {\n    $(\"connection\").textContent=\"CONNECTION ERROR\";\n    if(e.message.includes(\"authorization\")||e.message.includes(\"paired\")){localStorage.removeItem(\"familyguard_parent_token\");parentToken=\"\";showPaired(false);}\n    alert(e.message);\n  } finally {$(\"refreshBtn\").disabled=false;}\n}\nasync function disconnect() {\n  if(!confirm(\"Disconnect this Android device and delete its stored latest report?\"))return;\n  try{await call(\"/api/pair\",{method:\"DELETE\"});localStorage.removeItem(\"familyguard_parent_token\");parentToken=\"\";showPaired(false);}\n  catch(e){alert(e.message);}\n}\n$(\"pairBtn\").addEventListener(\"click\",connect);\n$(\"pairCode\").addEventListener(\"input\",e=>{e.target.value=e.target.value.replace(/\\D/g,\"\").slice(0,12);});\n$(\"refreshBtn\").addEventListener(\"click\",refresh);$(\"disconnectBtn\").addEventListener(\"click\",disconnect);\nif(parentToken){showPaired(true);refresh().catch(()=>showPaired(false));}else showPaired(false);\n</script></body></html>";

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