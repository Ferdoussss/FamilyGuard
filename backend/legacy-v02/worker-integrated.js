import { handleEvents, handleConversations } from "./events.js";
import { handleLive } from "./live.js";
import { handleConfig } from "./config.js";
const DASHBOARD_HTML = "<!doctype html>\n<html lang=\"en\">\n<head>\n<meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">\n<meta name=\"theme-color\" content=\"#101b36\"><title>FamilyGuard \u00b7 Parent dashboard</title>\n<style>\n:root{color-scheme:dark;--bg:#0b1224;--panel:#131f39;--line:#293957;--text:#f4f7ff;--muted:#9aabc7;--blue:#83adff;--green:#55d6a0;font-family:system-ui,-apple-system,sans-serif}\n*{box-sizing:border-box}body{margin:0;background:radial-gradient(ellipse at 80% -10%,#243b68 0,transparent 45%),var(--bg);color:var(--text);min-height:100vh}\n.wrap{max-width:980px;margin:auto;padding:26px 18px 50px}.top{display:flex;align-items:center;justify-content:space-between;gap:16px;margin-bottom:24px}\n.brand{display:flex;align-items:center;gap:12px}.mark{width:46px;height:46px;border-radius:15px;background:linear-gradient(145deg,#8cb7ff,#536fe0);display:grid;place-items:center;color:#09152c;font-size:24px;font-weight:900}\nh1{font-size:22px;margin:0}.sub{font-size:12px;color:var(--muted);margin-top:4px}.state{font-size:11px;border:1px solid var(--line);padding:8px 11px;border-radius:30px;color:var(--muted)}\n.hero{border:1px solid #344b73;background:linear-gradient(120deg,#1b3157,#142440 70%);border-radius:22px;padding:23px;margin:18px 0 16px;display:flex;justify-content:space-between;align-items:center;gap:20px}\n.hero h2{margin:0 0 7px;font-size:20px}.hero p{margin:0;color:#b7c7e3;font-size:13px;line-height:1.55}.orb{width:60px;height:60px;flex:none;border-radius:20px;background:#ffffff12;display:grid;place-items:center;font-size:28px}\n.grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin:14px 0}.card,.panel{background:var(--panel);border:1px solid var(--line);border-radius:18px;padding:18px;min-width:0}\n.metric-label{font-size:12px;color:var(--muted)}.metric{font-size:28px;font-weight:750;margin:9px 0 3px}.hint{font-size:11px;color:var(--muted)}\n.section{margin-top:18px}.section-head{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:12px}.section h3{font-size:15px;margin:0}\n.row{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:12px 0;border-bottom:1px solid #253450}.row:last-child{border:0}.row small{display:block;color:var(--muted);font-size:11px;margin-top:4px}.row strong{font-size:13px}\n.empty{padding:26px 12px;text-align:center;color:var(--muted);font-size:13px;line-height:1.6}\nbutton,input,select{font:inherit}button{border:0;border-radius:12px;padding:12px 16px;background:linear-gradient(135deg,#8db7ff,#6388f4);color:#07152d;font-weight:750;cursor:pointer}button.secondary{background:#263958;color:#e4edff;border:1px solid #3a5277}button.danger{background:#432b3a;color:#ffb4b4;border:1px solid #744355}button:disabled{opacity:.45;cursor:not-allowed}\ninput{width:100%;background:#0d1830;border:1px solid #344968;border-radius:12px;padding:14px;color:var(--text);outline:none}input:focus{border-color:var(--blue)}select{background:#0d1830;border:1px solid #344968;border-radius:12px;padding:12px;color:var(--text)}.rule-remove{padding:7px 10px;font-size:11px}\n.pair{display:flex;gap:10px;margin-top:12px}.pair input{max-width:230px;letter-spacing:4px;font-size:18px;font-weight:700}\n.notice{font-size:12px;line-height:1.6;color:#b9c8e2;background:#182944;border:1px solid #344b6e;padding:13px 15px;border-radius:13px;margin-top:14px}.notice b{color:#fff}.msg{font-size:12px;margin-top:12px;color:#ffc66d;min-height:18px}\n.tabs{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:6px}\n.tab{background:#0d1830;border:1px solid #344968;color:#a9bcd8;border-radius:10px;padding:8px 12px;font-size:12px;font-weight:600}\n.tab.active{background:#26395c;color:#fff;border-color:#4a689b}\n#activitySearch{font-size:13px;letter-spacing:0;font-weight:600;max-width:none;padding:11px 12px}\n.ev{display:flex;justify-content:space-between;gap:14px;padding:11px 0;border-bottom:1px solid #253450}\n.ev:last-child{border:0}\n.ev-main{min-width:0}\n.ev-title{font-size:13px;font-weight:700;word-break:break-word}\n.ev-body{font-size:12px;color:#b9c8e2;margin-top:3px;line-height:1.5;word-break:break-word}\n.ev-meta{font-size:11px;color:#7184a3;margin-top:4px;word-break:break-word}\n.ev-side{flex:none;text-align:right;font-size:11px;color:#7184a3;white-space:nowrap}\n.tag{display:inline-block;font-size:10px;border:1px solid #3a5277;border-radius:6px;padding:1px 6px;margin-left:6px;color:#a9bcd8}\n.tag.deleted{color:#ffb4b4;border-color:#744355}\n.tag.out{color:#83adff;border-color:#3a5277}\n.conv-row{display:flex;justify-content:space-between;gap:12px;padding:12px 0;border-bottom:1px solid #253450;cursor:pointer}\n.conv-row:last-child{border:0}.conv-row:hover{background:#182944}\n.conv-main{min-width:0}.conv-name{font-size:13px;font-weight:700}\n.conv-preview{font-size:12px;color:#9aabc7;margin-top:3px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}\n.conv-side{flex:none;text-align:right;font-size:11px;color:#7184a3;white-space:nowrap}\n.bubble{max-width:80%;padding:10px 12px;border-radius:14px;margin:7px 0;font-size:13px;line-height:1.5;word-break:break-word;background:#1b2b4a;border:1px solid #2f4467}\n.bubble.out{margin-left:auto;background:#22384f;border-color:#3a5a86}\n.bubble.gone{background:#3a2230;border-color:#744355}\n.bubble .meta{font-size:10px;color:#93a6c4;margin-top:6px}\n.live{font-size:10px;letter-spacing:.08em;padding:5px 9px;border-radius:999px;border:1px solid #2f4467;background:#16233b;color:#93a6c4;margin-left:8px;font-weight:700}\n.live-online{background:#12301f;border-color:#2f6b46;color:#8fe0b0}\n.live-delayed{background:#332a12;border-color:#6b5a2f;color:#e6cd8a}\n.live-offline{background:#331a1a;border-color:#6b3535;color:#e8a0a0}\n.live-error{background:#331a1a;border-color:#8b3b3b;color:#ff9b9b}\n.live-paused{background:#2a2340;border-color:#4d3f78;color:#c0b0f0}\n.live-connecting{background:#16233b;border-color:#2f4467;color:#8fa8cf}\n.live-never{background:#331a1a;border-color:#6b3535;color:#e8a0a0}\n.cat-row{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:12px 0;border-bottom:1px solid #253450}\n.cat-row:last-child{border:0}\n.cat-name{font-size:13px;font-weight:700}\n.cat-sub{font-size:11px;color:#8fa3c2;margin-top:3px}\n.cat-actions{flex:none;display:flex;gap:8px;align-items:center}\n.cat-actions button{padding:7px 12px;font-size:11px}\n.audit-row{display:flex;justify-content:space-between;gap:12px;padding:8px 0;border-bottom:1px solid #1e2c44;font-size:12px}\n.audit-row:last-child{border:0}\n.audit-what{color:#cfdcf0}\n.audit-when{color:#7184a3;flex:none;font-size:11px}\n[hidden]{display:none!important}footer{color:#7184a3;font-size:11px;margin-top:24px;text-align:center}\n@media(max-width:620px){.wrap{padding:20px 13px 38px}.hero{padding:19px}.orb{width:50px;height:50px}.grid{grid-template-columns:1fr}.metric{font-size:25px}.top{align-items:flex-start}.pair{flex-direction:column}.pair input{max-width:none}.pair button{width:100%}}\n</style></head>\n<body><main class=\"wrap\">\n<header class=\"top\"><div class=\"brand\"><div class=\"mark\">F</div><div><h1>FamilyGuard</h1><div class=\"sub\">PARENT DASHBOARD \u00b7 REMOTE REPORTS</div></div></div><div style=\"display:flex;flex-direction:column;align-items:flex-end;gap:4px\"><span class=\"state\" id=\"connection\">NOT CONNECTED</span><span class=\"live live-connecting\" id=\"liveState\">CONNECTING</span><span class=\"sub\" id=\"liveDetail\" style=\"font-size:10px\"></span></div></header>\n<section class=\"hero\"><div><h2>Stay informed. Stay connected.</h2><p>View the latest screen-time report shared by your paired Android device.<br>Reports refresh when the device synchronizes.</p></div><div class=\"orb\">\u2301</div></section>\n<section class=\"panel\" id=\"pairPanel\"><div class=\"section-head\"><h3>Connect an Android device</h3><span class=\"state\">PAIRING</span></div>\n<p class=\"sub\" style=\"font-size:13px;line-height:1.6\">On the Android phone, open FamilyGuard, review the sharing notice, and choose <b>Allow parent connection</b>. Enter the 12-digit code shown on that phone.</p>\n<div class=\"pair\"><input id=\"pairCode\" inputmode=\"numeric\" autocomplete=\"one-time-code\" maxlength=\"12\" placeholder=\"12-digit code\" aria-label=\"12-digit pairing code\"><button id=\"pairBtn\">Connect device</button></div><div class=\"msg\" id=\"pairMsg\" role=\"status\"></div>\n<div class=\"notice\"><b>Privacy:</b> screen-time totals, app names and package identifiers are sent to the configured cloud database after the Android user approves pairing. Only the latest report is retained. Disconnecting deletes the paired record and latest report.</div></section>\n<section id=\"connectedPanel\" hidden>\n<div class=\"grid\"><article class=\"card\"><div class=\"metric-label\">Today's screen time</div><div class=\"metric\" id=\"totalTime\">\u2014</div><div class=\"hint\">Reported by Android</div></article><article class=\"card\"><div class=\"metric-label\">App inventory</div><div class=\"metric\" id=\"installedCount\">Not collected</div><div class=\"hint\">Installed-app lists are not shared</div></article><article class=\"card\"><div class=\"metric-label\">Last synchronization</div><div class=\"metric\" id=\"lastSync\">\u2014</div><div class=\"hint\" id=\"deviceId\">Device</div></article></div>\n<section class=\"section\"><div class=\"section-head\"><h3>App usage today</h3><button class=\"secondary\" id=\"refreshBtn\">Refresh latest report</button></div><p class=\"sub\" style=\"font-size:12px;line-height:1.5\">This reloads the latest report already received. To send newer usage, open FamilyGuard on Android and tap \u201cSync usage now\u201d.</p><div class=\"panel\" id=\"usageList\"><div class=\"empty\">No report received yet.</div></div></section>\n<section class=\"section\"><div class=\"section-head\"><h3>Installed-app inventory</h3><span class=\"state\" id=\"appsCount\">Not collected</span></div><div class=\"panel\" id=\"appsList\"><div class=\"empty\">For privacy, FamilyGuard does not collect or upload a full list of installed apps. The usage report above shows only apps with recorded activity.</div></div></section>\n<div class=\"section-head\" style=\"margin-top:18px\"><span class=\"sub\" id=\"reportDate\">Waiting for first report</span><button class=\"danger\" id=\"disconnectBtn\">Disconnect device</button></div></section>\n<section class=\"section\" id=\"activitySection\" hidden>\n<div class=\"section-head\"><h3>Device activity</h3><span class=\"state\" id=\"activityState\">\u2014</span></div>\n<div class=\"panel\">\n<div class=\"tabs\" id=\"activityTabs\" role=\"tablist\">\n<button class=\"tab active\" data-tab=\"all\">All</button>\n<button class=\"tab\" data-tab=\"notifications\">Notifications</button>\n<button class=\"tab\" data-tab=\"chat\">Chat apps</button>\n<button class=\"tab\" data-tab=\"sms\">SMS</button>\n<button class=\"tab\" data-tab=\"calls\">Calls</button>\n<button class=\"tab\" data-tab=\"logins\">Login alerts</button>\n<button class=\"tab\" data-tab=\"deleted\">Deleted from phone</button>\n</div>\n<div class=\"pair\" style=\"margin-top:12px\">\n<input id=\"activitySearch\" placeholder=\"Search text, number or app\" style=\"max-width:none\" aria-label=\"Search device activity\">\n<button class=\"secondary\" id=\"activitySearchBtn\">Search</button>\n<button class=\"secondary\" id=\"activityExportBtn\">CSV</button>\n<button class=\"secondary\" id=\"activityPauseBtn\">Pause</button>\n</div>\n<div class=\"notice\" style=\"margin-top:12px\">Only the categories switched on for this phone are uploaded, and one-time codes are removed before storage. A row marked <b>deleted from phone</b> was captured first and removed from the phone afterwards.</div>\n<div id=\"activityList\" class=\"empty\">No activity received yet.</div>\n<div class=\"pair\" style=\"justify-content:space-between;margin-top:10px\">\n<span class=\"sub\" id=\"activityCount\"></span>\n<span><button class=\"secondary\" id=\"activityNewerBtn\">Newer</button> <button class=\"secondary\" id=\"activityOlderBtn\">Older</button> <button class=\"danger\" id=\"activityDeleteBtn\" style=\"padding:8px 12px;font-size:12px\">Delete stored activity</button></span>\n</div>\n<div class=\"msg\" id=\"activityMsg\" role=\"status\"></div>\n</div></section>\n<section class=\"section\" id=\"conversationsSection\" hidden>\n<div class=\"section-head\"><h3>Conversations</h3><span class=\"state\" id=\"convState\">\u2014</span></div>\n<div class=\"notice\" style=\"margin-bottom:12px\">One row per contact or group, built from captured messages. A message that was later removed from the phone keeps its text and is shown in red.</div>\n<div class=\"panel\" id=\"convList\"><div class=\"empty\">No messages captured yet.</div></div>\n<div class=\"panel\" id=\"convThread\" hidden>\n<div class=\"section-head\"><h3 id=\"convTitle\">Conversation</h3><button class=\"secondary\" id=\"convBack\">All conversations</button></div>\n<div id=\"convMessages\"></div>\n<div class=\"pair\" style=\"justify-content:space-between;margin-top:10px\">\n<span class=\"sub\" id=\"convCount\"></span>\n<span><button class=\"secondary\" id=\"convNewer\">Newer</button> <button class=\"secondary\" id=\"convOlder\">Older</button></span>\n</div>\n</div>\n</section>\n<section class=\"section\" id=\"categoriesSection\" hidden>\n<div class=\"section-head\"><h3>Monitoring categories</h3><span class=\"state\" id=\"catState\">\u2014</span></div>\n<div class=\"notice\" style=\"margin-bottom:12px\">The phone decides. A request here waits until someone on the phone taps Allow, because a collector is never switched on behind the phone user's back. Turning a category off takes effect immediately.</div>\n<div class=\"panel\" id=\"catList\"><div class=\"empty\">Loading\u2026</div></div>\n<div class=\"panel\" style=\"margin-top:12px\">\n<div class=\"section-head\"><h3>Configuration history</h3><span class=\"state\" id=\"auditState\">\u2014</span></div>\n<div id=\"auditList\"><div class=\"empty\">Nothing recorded yet.</div></div>\n</div>\n</section>\n<section class=\"section\" id=\"stage2Section\"><div class=\"section-head\"><h3>Parental controls & alerts</h3><span class=\"state\" id=\"stage2State\">CHECKING</span></div><div class=\"grid\"><article class=\"card\"><div class=\"metric-label\">Stage 2 usage today</div><div class=\"metric\" id=\"stage2Usage\">\u2014</div><div class=\"hint\">UTC calendar day</div></article><article class=\"card\"><div class=\"metric-label\">Daily screen-time limit</div><div class=\"metric\" id=\"stage2Limit\">\u2014</div><div class=\"hint\">Configured policy</div></article><article class=\"card\"><div class=\"metric-label\">Saved rules</div><div class=\"metric\" id=\"stage2Rules\">\u2014</div><div class=\"hint\">App, web and place rules</div></article></div><div class=\"panel\"><div class=\"section-head\"><h3>Recent place alerts</h3><span class=\"state\" id=\"alertCount\">0 alerts</span></div><div id=\"stage2Alerts\" class=\"empty\">No alerts loaded.</div></div><div class=\"panel\" style=\"margin-top:12px\"><div class=\"section-head\"><h3>Screen-time policy</h3><span class=\"state\">UTC</span></div><p class=\"sub\">This saves a policy on the server. Android does not enforce this limit yet.</p><div class=\"pair\"><input id=\"limitMinutes\" type=\"number\" min=\"1\" max=\"1440\" inputmode=\"numeric\" placeholder=\"Daily limit in minutes\" aria-label=\"Daily limit in minutes\"><button id=\"saveLimitBtn\">Save limit</button></div></div><div class=\"panel\" style=\"margin-top:12px\"><h3>App rules</h3><p class=\"sub\">Use the Android package name, such as com.example.app.</p><div class=\"pair\"><input id=\"appPackage\" placeholder=\"Android package name\" aria-label=\"Android package name\"><select id=\"appAction\" aria-label=\"App rule action\"><option value=\"block\">Block</option><option value=\"allow\">Allow</option></select><button id=\"addAppBtn\">Add rule</button></div><div id=\"appRules\" class=\"empty\">No app rules saved.</div></div><div class=\"panel\" style=\"margin-top:12px\"><h3>Website rules</h3><p class=\"sub\">Enter a domain, such as example.com. These rules are stored but not enforced on Android.</p><div class=\"pair\"><input id=\"webDomain\" placeholder=\"example.com\" aria-label=\"Website domain\"><select id=\"webAction\" aria-label=\"Website rule action\"><option value=\"block\">Block</option><option value=\"allow\">Allow</option></select><button id=\"addWebBtn\">Add rule</button></div><div id=\"webRules\" class=\"empty\">No website rules saved.</div></div><div class=\"msg\" id=\"controlMsg\" role=\"status\"></div><div class=\"notice\">Location coordinates are not displayed here. Place alerts appear only when the paired device explicitly shares location. Screen-time and app/web rules are saved by the backend; Android enforcement is not yet implemented.</div></section>\n<footer>FamilyGuard \u00b7 Consent-based monitoring \u00b7 No ads or analytics</footer></main>\n<script>\nconst $ = id => document.getElementById(id);\nlet parentToken = localStorage.getItem(\"familyguard_parent_token\") || \"\";\nasync function call(path, options={}) {\n  const headers = Object.assign({\"Content-Type\":\"application/json\"}, options.headers || {});\n  if (parentToken) headers.Authorization = \"Bearer \" + parentToken;\n  const response = await fetch(path, Object.assign({}, options, {headers}));\n  const data = await response.json().catch(()=>({error:\"Invalid server response\"}));\n  if (!response.ok) throw new Error(data.error || \"Request failed (\" + response.status + \")\");\n  return data;\n}\nfunction duration(minutes) {\n  const n=Math.max(0,Number(minutes)||0),h=Math.floor(n/60),m=n%60;\n  return h ? h+\"h \"+m+\"m\" : m+\"m\";\n}\nfunction showPaired(paired) {\n  $(\"pairPanel\").hidden=paired;$(\"connectedPanel\").hidden=!paired;\n  $(\"stage2Section\").hidden=!paired;\n  $(\"activitySection\").hidden=!paired;\n  $(\"conversationsSection\").hidden=!paired;\n  $(\"categoriesSection\").hidden=!paired;\n  $(\"connection\").textContent=paired?\"PAIRED DEVICE\":\"NOT CONNECTED\";\n}\nasync function connect() {\n  const code=$(\"pairCode\").value.trim();\n  if(!/^\\d{12}$/.test(code)){$(\"pairMsg\").textContent=\"Enter all 12 digits.\";return;}\n  $(\"pairBtn\").disabled=true;$(\"pairMsg\").textContent=\"Connecting securely\u2026\";\n  try {\n    const data=await call(\"/api/pair/claim\",{method:\"POST\",body:JSON.stringify({code})});\n    parentToken=data.parentToken;localStorage.setItem(\"familyguard_parent_token\",parentToken);\n    $(\"pairMsg\").textContent=\"Device paired. Loading report\u2026\";showPaired(true);await refresh();\n  } catch(e){$(\"pairMsg\").textContent=e.message;}\n  finally{$(\"pairBtn\").disabled=false;}\n}\nfunction renderRows(target,items,showTime) {\n  const box=$(target);box.innerHTML=\"\";\n  if(!items||!items.length){box.innerHTML='<div class=\"empty\">No data reported yet.</div>';return;}\n  items.forEach(item=>{\n    const row=document.createElement(\"div\");row.className=\"row\";\n    const left=document.createElement(\"div\"),name=document.createElement(\"strong\"),sub=document.createElement(\"small\");\n    name.textContent=item.label||\"App\";sub.textContent=item.packageName||\"\";left.append(name,sub);row.append(left);\n    if(showTime){const right=document.createElement(\"strong\");right.textContent=duration(item.minutes);row.append(right);}\n    box.append(row);\n  });\n}\nlet currentControls={appPolicies:[],webPolicies:[]};\nfunction renderRules(target,items,key,label) {\n  const box=$(target);box.replaceChildren();\n  if(!items.length){box.textContent=\"No \"+label+\" rules saved.\";box.className=\"empty\";return;}\n  box.className=\"\";\n  items.forEach((item,index)=>{\n    const row=document.createElement(\"div\");row.className=\"row\";\n    const title=document.createElement(\"strong\");title.textContent=item[key]+\" \u00b7 \"+item.action.toUpperCase();\n    const remove=document.createElement(\"button\");remove.className=\"secondary rule-remove\";remove.textContent=\"Remove\";\n    remove.addEventListener(\"click\",()=>removeRule(target,index));\n    row.append(title,remove);box.append(row);\n  });\n}\nasync function savePolicies(kind,items) {\n  const path=kind===\"app\"?\"/api/controls/apps\":\"/api/controls/web\";\n  await call(path,{method:\"POST\",body:JSON.stringify({policies:items})});\n  await loadStage2Dashboard();\n}\nasync function removeRule(target,index) {\n  try {\n    if(target===\"appRules\") await savePolicies(\"app\",currentControls.appPolicies.filter((_,i)=>i!==index).map(x=>({packageName:x.package_name,appName:x.app_name||undefined,action:x.action})));\n    else await savePolicies(\"web\",currentControls.webPolicies.filter((_,i)=>i!==index).map(x=>({domain:x.domain,category:x.category||undefined,action:x.action})));\n    $(\"controlMsg\").textContent=\"Rule removed.\";\n  } catch(e){$(\"controlMsg\").textContent=e.message;}\n}\nasync function addAppRule() {\n  const value=$(\"appPackage\").value.trim(),action=$(\"appAction\").value;\n  if(!value){$(\"controlMsg\").textContent=\"Enter an Android package name.\";return;}\n  try {await savePolicies(\"app\",currentControls.appPolicies.map(x=>({packageName:x.package_name,appName:x.app_name||undefined,action:x.action})).concat([{packageName:value,action}]));$(\"appPackage\").value=\"\";$(\"controlMsg\").textContent=\"App rule saved on server (not enforced on Android).\";}\n  catch(e){$(\"controlMsg\").textContent=e.message;}\n}\nasync function addWebRule() {\n  const value=$(\"webDomain\").value.trim(),action=$(\"webAction\").value;\n  if(!value){$(\"controlMsg\").textContent=\"Enter a website domain.\";return;}\n  try {await savePolicies(\"web\",currentControls.webPolicies.map(x=>({domain:x.domain,category:x.category||undefined,action:x.action})).concat([{domain:value,action}]));$(\"webDomain\").value=\"\";$(\"controlMsg\").textContent=\"Website rule saved on server (not enforced on Android).\";}\n  catch(e){$(\"controlMsg\").textContent=e.message;}\n}\nasync function saveLimit() {\n  const minutes=Number($(\"limitMinutes\").value);\n  if(!Number.isInteger(minutes)||minutes<1||minutes>1440){$(\"controlMsg\").textContent=\"Enter a daily limit from 1 to 1440 minutes.\";return;}\n  try {await call(\"/api/controls/screen-time\",{method:\"POST\",body:JSON.stringify({dailyLimitMinutes:minutes,timezone:\"UTC\"})});await loadStage2Dashboard();$(\"controlMsg\").textContent=\"Daily limit saved on server (not enforced on Android).\";}\n  catch(e){$(\"controlMsg\").textContent=e.message;}\n}\nfunction formatMs(ms) { return duration(Math.floor(Math.max(0,Number(ms)||0)/60000)); }\nasync function loadStage2Dashboard() {\n  try {\n    const data=await call(\"/api/dashboard\");\n    currentControls=data.controls||{appPolicies:[],webPolicies:[]};\n    $(\"limitMinutes\").value=currentControls.screenTimeLimit?.daily_limit_minutes||120;\n    renderRules(\"appRules\",currentControls.appPolicies||[],\"package_name\",\"app\");\n    renderRules(\"webRules\",currentControls.webPolicies||[],\"domain\",\"website\");\n    $(\"stage2State\").textContent=\"CONNECTED\";\n    $(\"stage2Usage\").textContent=formatMs(data.todayUsageMs);\n    const limit=Number(data.controls?.screenTimeLimit?.daily_limit_minutes);\n    $(\"stage2Limit\").textContent=Number.isFinite(limit)&&limit>0?duration(limit):\"Default 2h\";\n    const apps=data.controls?.appPolicies?.length||0, web=data.controls?.webPolicies?.length||0, places=Number(data.activeGeofences)||0;\n    $(\"stage2Rules\").textContent=(apps+web+places)+\" rules\";\n    const alerts=Array.isArray(data.alerts)?data.alerts:[];\n    $(\"alertCount\").textContent=alerts.length+\" alerts\";\n    const box=$(\"stage2Alerts\");box.textContent=\"\";\n    if(!alerts.length){box.textContent=\"No recent place alerts.\";box.className=\"empty\";return;}\n    box.className=\"\";\n    alerts.forEach(item=>{const row=document.createElement(\"div\");row.className=\"row\";const left=document.createElement(\"div\"),title=document.createElement(\"strong\"),detail=document.createElement(\"small\"),time=document.createElement(\"small\");title.textContent=item.title||\"Place alert\";detail.textContent=item.body||\"Saved place\";time.textContent=item.created_at?new Date(item.created_at*1000).toLocaleString():\"\";left.append(title,detail);row.append(left,time);box.append(row);});\n  } catch(e) {\n    $(\"stage2State\").textContent=e.message.includes(\"(404)\")?\"NOT ENABLED\":\"UNAVAILABLE\";\n    $(\"stage2Usage\").textContent=\"\u2014\";$(\"stage2Limit\").textContent=\"\u2014\";$(\"stage2Rules\").textContent=\"\u2014\";\n    $(\"stage2Alerts\").textContent=\"Stage 2 data is not available yet. The legacy screen-time report remains available above.\";\n  }\n}\n/* ---------------- device activity ---------------- */\nconst ACTIVITY_TABS={all:{},notifications:{type:\"notification\",kind:\"system\"},chat:{type:\"notification\",kind:\"message\"},sms:{type:\"sms\"},calls:{type:\"call\"},logins:{login:\"1\"},deleted:{type:\"deleted\"}};\nlet activityTab=\"all\",activityOffset=0,activityQuery=\"\",activityPaused=false,activityTotal=0;\nconst ACTIVITY_PAGE=50;\nfunction relTime(ms){\n  const diff=Math.max(0,Date.now()-Number(ms||0));\n  if(diff<60000)return Math.floor(diff/1000)+\"s ago\";\n  if(diff<3600000)return Math.floor(diff/60000)+\"m ago\";\n  if(diff<86400000)return Math.floor(diff/3600000)+\"h ago\";\n  return Math.floor(diff/86400000)+\"d ago\";\n}\nfunction el(tag,cls,text){const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;}\nfunction tag(text,kind){return el(\"span\",\"tag\"+(kind?\" \"+kind:\"\"),text);}\nfunction activityRow(ev){\n  const p=ev.payload||{},row=el(\"div\",\"ev\"),main=el(\"div\",\"ev-main\"),side=el(\"div\",\"ev-side\");\n  const app=p.app||p.pkg||\"\";\n  const removedAt=ev.removedAt?new Date(ev.removedAt):null;\n  const metaBits=[];\n  const addMeta=value=>{if(value&&value!==title&&metaBits.indexOf(value)<0)metaBits.push(value);};\n  let title=\"\",body=\"\";\n  if(ev.type===\"notification\"||ev.type===\"notification_dismissed\"){\n    const sender=(p.sender||\"\").trim(),posted=p.title||\"\";\n    if(ev.type===\"notification_dismissed\"){\n      title=posted||app||\"Notification\";\n      body=p.text||p.bigText||\"\";\n      addMeta(app);\n      addMeta(\"removed while FamilyGuard was not listening\");\n    }else{\n      title=(sender||posted||app||\"Notification\").trim();\n      body=p.bigText||p.text||\"\";\n      addMeta(posted);\n      addMeta(app);\n      if(sender&&sender!==title)addMeta(\"from \"+sender);\n    }\n  }else if(ev.type===\"sms\"||ev.type===\"sms_deleted\"){\n    title=p.name||p.address||\"SMS\";\n    body=p.body||\"\";\n    addMeta(p.address);\n    addMeta(p.direction===\"out\"?\"sent\":\"received\");\n  }else if(ev.type===\"call\"||ev.type===\"call_deleted\"){\n    title=p.name||p.number||\"Call\";\n    body=[p.callType,p.duration?duration(Math.floor(p.duration/60)):\"\"].filter(Boolean).join(\" \\u00b7 \");\n    addMeta(p.number);\n  }else if(ev.type===\"app_usage\"){\n    title=p.appLabel||p.pkg||\"App\";\n    body=formatMs(p.ms)+\" in the foreground\"+(p.day?\" \\u00b7 \"+p.day:\"\");\n    addMeta(p.pkg);\n  }else{\n    title=\"Device status\";\n    body=p.note||\"\";\n  }\n  if(removedAt)addMeta(\"removed \"+removedAt.toLocaleTimeString([],{hour:\"2-digit\",minute:\"2-digit\"}));\n  const titleNode=el(\"div\",\"ev-title\",title);\n  if(p.loginAlert)titleNode.append(tag(\"sign-in\"));\n  if(p.kind===\"message\")titleNode.append(tag(\"chat\"));\n  if(ev.type===\"sms\"&&p.direction===\"out\")titleNode.append(tag(\"sent\",\"out\"));\n  if(removedAt||ev.sourceDeleted)titleNode.append(tag(\"deleted from phone\",\"deleted\"));\n  main.append(titleNode);\n  if(body)main.append(el(\"div\",\"ev-body\",body));\n  if(metaBits.length)main.append(el(\"div\",\"ev-meta\",metaBits.join(\" \\u00b7 \")));\n  side.append(el(\"div\",\"\",new Date(ev.ts).toLocaleString()),el(\"div\",\"\",relTime(ev.ts)));\n  row.append(main,side);\n  return row;\n}\nasync function loadActivity(){\n  const params=new URLSearchParams(Object.assign({limit:String(ACTIVITY_PAGE),offset:String(activityOffset)},ACTIVITY_TABS[activityTab]));\n  if(activityQuery)params.set(\"q\",activityQuery);\n  const data=await call(\"/api/events?\"+params.toString());\n  activityTotal=Number(data.total)||0;\n  const box=$(\"activityList\");box.replaceChildren();\n  const events=Array.isArray(data.events)?data.events:[];\n  if(!events.length){box.className=\"empty\";box.textContent=activityQuery?\"No match for that search.\":\"No activity received yet.\";}\n  else{box.className=\"\";events.forEach(ev=>box.append(activityRow(ev)));}\n  $(\"activityCount\").textContent=activityTotal+\" record\"+(activityTotal===1?\"\":\"s\")+\" \u00b7 showing \"+events.length;\n  $(\"activityNewerBtn\").disabled=activityOffset===0;\n  $(\"activityOlderBtn\").disabled=activityOffset+events.length>=activityTotal;\n  $(\"activityState\").textContent=activityPaused?\"PAUSED BY PARENT\":\"RECEIVING\";\n}\nasync function loadPauseState(){\n  try{const data=await call(\"/api/events/pause\");activityPaused=!!data.paused;$(\"activityPauseBtn\").textContent=activityPaused?\"Resume\":\"Pause\";$(\"activityState\").textContent=activityPaused?\"PAUSED BY PARENT\":\"RECEIVING\";}\n  catch(e){activityPaused=false;}\n}\nasync function togglePause(){\n  try{const data=await call(\"/api/events/pause\",{method:\"POST\",body:JSON.stringify({paused:!activityPaused})});activityPaused=!!data.paused;$(\"activityPauseBtn\").textContent=activityPaused?\"Resume\":\"Pause\";$(\"activityMsg\").textContent=activityPaused?\"Paused. The phone keeps its queue and sends it after you resume.\":\"Resumed.\";await loadActivity();}\n  catch(e){$(\"activityMsg\").textContent=e.message;}\n}\nasync function exportActivity(){\n  try{\n    const params=new URLSearchParams(Object.assign({limit:\"5000\"},ACTIVITY_TABS[activityTab]));\n    if(activityQuery)params.set(\"q\",activityQuery);\n    const response=await fetch(\"/api/events/export.csv?\"+params.toString(),{headers:{Authorization:\"Bearer \"+parentToken}});\n    if(!response.ok)throw new Error(\"Export failed (\"+response.status+\")\");\n    const blob=await response.blob(),link=document.createElement(\"a\");\n    link.href=URL.createObjectURL(blob);link.download=\"familyguard-activity.csv\";link.click();\n    URL.revokeObjectURL(link.href);$(\"activityMsg\").textContent=\"CSV downloaded.\";\n  }catch(e){$(\"activityMsg\").textContent=e.message;}\n}\nasync function deleteActivity(){\n  if(!confirm(\"Delete all stored activity for this device? Notifications, messages, calls and usage rows are removed from the server and cannot be recovered.\"))return;\n  try{\n    const data=await call(\"/api/events\",{method:\"DELETE\"});\n    $(\"activityMsg\").textContent=\"Deleted \"+data.deleted+\" stored record(s).\";\n    activityOffset=0;await loadActivity();\n  }catch(e){$(\"activityMsg\").textContent=e.message;}\n}\nfunction setActivityTab(name){\n  activityTab=name;activityOffset=0;\n  document.querySelectorAll(\"#activityTabs .tab\").forEach(btn=>btn.classList.toggle(\"active\",btn.dataset.tab===name));\n  loadActivity().catch(e=>{$(\"activityMsg\").textContent=e.message;});\n}\nlet convCurrent=null,convOffset=0;\nconst CONV_PAGE=100;\nasync function loadConversations(){\n  try{\n    const data=await call(\"/api/conversations\");\n    const list=Array.isArray(data.conversations)?data.conversations:[];\n    $(\"convState\").textContent=list.length?list.length+\" contact\"+(list.length===1?\"\":\"s\"):\"NO MESSAGES\";\n    const box=$(\"convList\");box.replaceChildren();\n    if(!list.length){box.className=\"empty\";box.textContent=\"No messages captured yet. Chat apps only report what they notify.\";return;}\n    box.className=\"\";\n    list.forEach(item=>{\n      const row=el(\"div\",\"conv-row\"),left=el(\"div\",\"conv-main\"),right=el(\"div\",\"conv-side\");\n      left.append(el(\"div\",\"conv-name\",item.contact),el(\"div\",\"conv-preview\",item.lastText||\"(no text)\"));\n      const bits=[item.app||item.pkg||\"SMS\"];\n      if(item.messages>1)bits.push(item.messages+\" messages\");\n      if(item.removed>0)bits.push(item.removed+\" deleted\");\n      right.append(el(\"div\",\"\",relTime(item.lastAt)),el(\"div\",\"\",bits.filter(Boolean).join(\" \\u00b7 \")));\n      row.append(left,right);\n      row.addEventListener(\"click\",()=>openConversation(item));\n      box.append(row);\n    });\n  }catch(e){$(\"convState\").textContent=\"UNAVAILABLE\";}\n}\nasync function openConversation(item){\n  convCurrent=item;convOffset=0;\n  $(\"convTitle\").textContent=item.contact;\n  $(\"convList\").hidden=true;$(\"convThread\").hidden=false;\n  await loadThread();\n}\nasync function loadThread(){\n  if(!convCurrent)return;\n  const params=new URLSearchParams({pkg:convCurrent.pkg||\"\",contact:convCurrent.contact,limit:String(CONV_PAGE),offset:String(convOffset)});\n  const data=await call(\"/api/conversations/thread?\"+params.toString());\n  const msgs=(Array.isArray(data.messages)?data.messages:[]).slice().reverse();\n  const box=$(\"convMessages\");box.replaceChildren();\n  if(!msgs.length)box.append(el(\"div\",\"empty\",\"No messages in this conversation.\"));\n  msgs.forEach(m=>{\n    const bubble=el(\"div\",\"bubble \"+(m.direction===\"out\"?\"out\":\"in\")+(m.removedAt?\" gone\":\"\"));\n    bubble.append(el(\"div\",\"\",m.text||\"(no text)\"));\n    const bits=[new Date(m.ts).toLocaleString()];\n    if(m.removedAt)bits.push(\"deleted from phone \"+new Date(m.removedAt).toLocaleTimeString([],{hour:\"2-digit\",minute:\"2-digit\"}));\n    bubble.append(el(\"div\",\"meta\",bits.join(\" \\u00b7 \")));\n    box.append(bubble);\n  });\n  const total=Number(data.total)||0;\n  $(\"convCount\").textContent=total+\" message\"+(total===1?\"\":\"s\")+\" \\u00b7 showing \"+msgs.length;\n  $(\"convNewer\").disabled=convOffset===0;\n  $(\"convOlder\").disabled=convOffset+msgs.length>=total;\n}\nconst CATEGORY_LABELS={notifications:\"Notifications\",calls:\"Call log\",sms:\"SMS\"};\nlet liveSeen=new Set(),liveCursor=0,liveSource=null,liveFailures=0,livePolling=false,livePollTimer=null;\nfunction contactText(lastSeen){\n  return lastSeen?(\"last contact \"+relTime(lastSeen)):\"no contact yet\";\n}\nfunction setLive(state,detail){\n  const pill=$(\"liveState\");\n  pill.textContent=state;\n  pill.className=\"live live-\"+state.toLowerCase();\n  $(\"liveDetail\").textContent=detail||\"\";\n}\nfunction applyLiveEvent(ev){\n  const key=ev.id||(ev.type+\"|\"+ev.ts+\"|\"+(ev.payload?(ev.payload.sender||\"\")+(ev.payload.text||\"\"):\"\"));\n  if(liveSeen.has(key))return;\n  liveSeen.add(key);\n  if(ev.ts)liveCursor=Math.max(liveCursor,ev.ts);\n  if(activityTab!==\"all\"||activityOffset!==0||activityQuery)return;\n  const box=$(\"activityList\");\n  if(!box)return;\n  box.className=\"\";\n  const row=activityRow(ev);\n  row.style.animation=\"none\";\n  if(box.firstChild)box.insertBefore(row,box.firstChild);else box.append(row);\n  activityTotal+=1;\n  $(\"activityCount\").textContent=activityTotal+\" record\"+(activityTotal===1?\"\":\"s\")+\" \u00b7 showing \"+(box.children.length||0);\n}\nasync function startLive(){\n  if(!parentToken)return;\n  try{\n    const snap=await call(\"/api/live/state?since=0\");\n    (snap.events||[]).forEach(applyLiveEvent);\n    liveCursor=Math.max(liveCursor,Number(snap.cursor)||0);\n    setLive(snap.status.state.toUpperCase(),contactText(snap.status.lastSeen));\n  }catch(e){\n    setLive(\"ERROR\",e.message);\n  }\n  connectStream();\n}\nasync function connectStream(){\n  if(livePolling)return;\n  try{\n    const ticket=await call(\"/api/live/ticket\",{method:\"POST\"});\n    const qs=\"?d=\"+encodeURIComponent(ticket.deviceId)+\"&e=\"+ticket.exp+\"&s=\"+encodeURIComponent(ticket.sig)+\"&since=\"+liveCursor;\n    if(liveSource){try{liveSource.close();}catch(_){}}\n    liveSource=new EventSource(\"/api/live/stream\"+qs);\n    liveSource.addEventListener(\"status\",event=>{\n      liveFailures=0;\n      try{\n        const s=JSON.parse(event.data);\n        setLive(s.state.toUpperCase(),contactText(s.lastSeen));\n        if(s.cursor)liveCursor=Math.max(liveCursor,Number(s.cursor));\n      }catch(_){}\n    });\n    liveSource.addEventListener(\"activity\",event=>{\n      try{applyLiveEvent(JSON.parse(event.data));}catch(_){}\n    });\n    liveSource.onerror=()=>{\n      if(liveSource){try{liveSource.close();}catch(_){}liveSource=null;}\n      liveFailures+=1;\n      if(liveFailures>=3){startPolling(\"live stream unavailable\");return;}\n      setLive(\"CONNECTING\",\"retrying in \"+Math.min(30,Math.pow(2,liveFailures))+\"s\");\n      setTimeout(connectStream,Math.min(30000,1000*Math.pow(2,liveFailures)));\n    };\n  }catch(e){\n    liveFailures+=1;\n    if(liveFailures>=3){startPolling(e.message);return;}\n    setLive(\"CONNECTING\",\"retrying\");\n    setTimeout(connectStream,Math.min(30000,1000*Math.pow(2,liveFailures)));\n  }\n}\nfunction startPolling(reason){\n  if(livePolling)return;\n  livePolling=true;\n  if(liveSource){try{liveSource.close();}catch(_){}liveSource=null;}\n  setLive(\"DELAYED\",(reason?reason+\" \u2014 \":\"\")+\"polling every 20s\");\n  const tick=async()=>{\n    try{\n      const snap=await call(\"/api/live/state?since=\"+liveCursor);\n      (snap.events||[]).forEach(applyLiveEvent);\n      setLive(snap.status.state.toUpperCase(),\"polling \u00b7 \"+contactText(snap.status.lastSeen));\n    }catch(e){\n      setLive(\"ERROR\",e.message);\n    }\n  };\n  tick();\n  livePollTimer=setInterval(tick,20000);\n}\nasync function loadCategories(){\n  try{\n    const data=await call(\"/api/config/requests\");\n    const on=new Set(Array.isArray(data.categories)?data.categories:[]);\n    const pending=new Map((data.pending||[]).map(p=>[p.category,p]));\n    $(\"catState\").textContent=data.paused?\"PAUSED\":\"ACTIVE\";\n    const box=$(\"catList\");box.replaceChildren();box.className=\"\";\n    (data.supported||[]).forEach(cat=>{\n      const row=el(\"div\",\"cat-row\"),main=el(\"div\",\"cat-main\"),actions=el(\"div\",\"cat-actions\");\n      main.append(el(\"div\",\"cat-name\",CATEGORY_LABELS[cat]||cat));\n      const isOn=on.has(cat),p=pending.get(cat);\n      let line=isOn?(\"on \u00b7 phone reported \"+relTime(data.categoriesReportedAt)):\"off\";\n      if(p)line=\"request sent \u00b7 waiting for the phone to allow it\";\n      main.append(el(\"div\",\"cat-sub\",line));\n      if(p){\n        const b=el(\"button\",\"secondary\",\"Withdraw\");\n        b.addEventListener(\"click\",()=>withdrawCategory(p.id));\n        actions.append(b);\n      }else if(isOn){\n        actions.append(el(\"span\",\"live live-online\",\"ON\"));\n      }else{\n        const b=el(\"button\",\"\",\"Request on\");\n        b.addEventListener(\"click\",()=>requestCategory(cat));\n        actions.append(b);\n      }\n      row.append(main,actions);\n      box.append(row);\n    });\n    await loadAudit();\n  }catch(e){\n    $(\"catState\").textContent=\"UNAVAILABLE\";\n    const box=$(\"catList\");box.className=\"empty\";box.textContent=e.message;\n  }\n}\nasync function requestCategory(category){\n  try{\n    await call(\"/api/config/request\",{method:\"POST\",body:JSON.stringify({category})});\n    await loadCategories();\n  }catch(e){$(\"catState\").textContent=e.message;}\n}\nasync function withdrawCategory(id){\n  try{\n    await call(\"/api/config/withdraw\",{method:\"POST\",body:JSON.stringify({id})});\n    await loadCategories();\n  }catch(e){$(\"catState\").textContent=e.message;}\n}\nasync function loadAudit(){\n  try{\n    const data=await call(\"/api/audit?limit=25\");\n    const entries=Array.isArray(data.entries)?data.entries:[];\n    $(\"auditState\").textContent=entries.length?entries.length+\" entries\":\"EMPTY\";\n    const box=$(\"auditList\");box.replaceChildren();\n    if(!entries.length){box.append(el(\"div\",\"empty\",\"Nothing recorded yet.\"));return;}\n    entries.forEach(entry=>{\n      const row=el(\"div\",\"audit-row\");\n      row.append(el(\"div\",\"audit-what\",(entry.actor===\"parent\"?\"Parent \u00b7 \":\"Phone \u00b7 \")+entry.action+(entry.detail?\" \u00b7 \"+entry.detail:\"\")),\n                 el(\"div\",\"audit-when\",new Date(entry.at).toLocaleString()));\n      box.append(row);\n    });\n  }catch(e){$(\"auditState\").textContent=\"UNAVAILABLE\";}\n}\nasync function refresh() {\n  $(\"refreshBtn\").disabled=true;\n  try {\n    const data=await call(\"/api/report\"),r=data.report;\n    $(\"deviceId\").textContent=\"ID: \"+data.deviceId;\n    $(\"lastSync\").textContent=data.lastSeen?new Date(data.lastSeen*1000).toLocaleString():\"Not yet\";\n    $(\"reportDate\").textContent=r?\"Report date: \"+(r.date||\"Today\"):\"Waiting for first report\";\n    await loadStage2Dashboard();\n    await loadPauseState();\n    await loadActivity().catch(()=>{});\n    await loadConversations().catch(()=>{});\n    await loadCategories().catch(()=>{});\n    if(!r) {\n      $(\"totalTime\").textContent=\"\u2014\";\n      $(\"installedCount\").textContent=\"Not collected\";\n      $(\"appsCount\").textContent=\"Not collected\";\n      $(\"usageList\").textContent=\"No report received yet.\";\n      $(\"usageList\").className=\"empty\";\n      $(\"appsList\").textContent=\"For privacy, FamilyGuard does not collect or upload a full list of installed apps. The usage report above shows only apps with recorded activity.\";\n      $(\"appsList\").className=\"empty\";\n      return;\n    }\n    $(\"totalTime\").textContent=duration(r.totalMinutes);\n    $(\"installedCount\").textContent=\"Not collected\";\n    $(\"appsCount\").textContent=\"Not collected\";\n    renderRows(\"usageList\",r.usage||[],true);\n    $(\"appsList\").textContent=\"For privacy, FamilyGuard does not collect or upload a full list of installed apps. The usage report above shows only apps with recorded activity.\";\n    $(\"appsList\").className=\"empty\";\n  } catch(e) {\n    $(\"connection\").textContent=\"CONNECTION ERROR\";\n    if(e.message.includes(\"authorization\")||e.message.includes(\"paired\")){localStorage.removeItem(\"familyguard_parent_token\");parentToken=\"\";showPaired(false);}\n    alert(e.message);\n  } finally {$(\"refreshBtn\").disabled=false;}\n}\nasync function disconnect() {\n  if(!confirm(\"Disconnect this Android device and delete its stored latest report?\"))return;\n  try{await call(\"/api/pair\",{method:\"DELETE\"});localStorage.removeItem(\"familyguard_parent_token\");parentToken=\"\";showPaired(false);}\n  catch(e){alert(e.message);}\n}\n$(\"saveLimitBtn\").addEventListener(\"click\",saveLimit);$(\"addAppBtn\").addEventListener(\"click\",addAppRule);$(\"addWebBtn\").addEventListener(\"click\",addWebRule);\n$(\"pairBtn\").addEventListener(\"click\",connect);\n$(\"pairCode\").addEventListener(\"input\",e=>{e.target.value=e.target.value.replace(/\\D/g,\"\").slice(0,12);});\n$(\"refreshBtn\").addEventListener(\"click\",refresh);$(\"disconnectBtn\").addEventListener(\"click\",disconnect);\ndocument.querySelectorAll(\"#activityTabs .tab\").forEach(btn=>btn.addEventListener(\"click\",()=>setActivityTab(btn.dataset.tab)));\n$(\"activitySearchBtn\").addEventListener(\"click\",()=>{activityQuery=$(\"activitySearch\").value.trim();activityOffset=0;loadActivity().catch(e=>{$(\"activityMsg\").textContent=e.message;});});\n$(\"activitySearch\").addEventListener(\"keydown\",e=>{if(e.key===\"Enter\")$(\"activitySearchBtn\").click();});\n$(\"activityExportBtn\").addEventListener(\"click\",exportActivity);\n$(\"activityDeleteBtn\").addEventListener(\"click\",deleteActivity);\n$(\"activityPauseBtn\").addEventListener(\"click\",togglePause);\n$(\"convBack\").addEventListener(\"click\",()=>{convCurrent=null;$(\"convThread\").hidden=true;$(\"convList\").hidden=false;});\n$(\"convNewer\").addEventListener(\"click\",()=>{convOffset=Math.max(0,convOffset-CONV_PAGE);loadThread().catch(e=>{$(\"convCount\").textContent=e.message;});});\n$(\"convOlder\").addEventListener(\"click\",()=>{convOffset+=CONV_PAGE;loadThread().catch(e=>{$(\"convCount\").textContent=e.message;});});\n$(\"activityNewerBtn\").addEventListener(\"click\",()=>{activityOffset=Math.max(0,activityOffset-ACTIVITY_PAGE);loadActivity().catch(e=>{$(\"activityMsg\").textContent=e.message;});});\n$(\"activityOlderBtn\").addEventListener(\"click\",()=>{activityOffset+=ACTIVITY_PAGE;loadActivity().catch(e=>{$(\"activityMsg\").textContent=e.message;});});\nif(parentToken){showPaired(true);refresh().catch(()=>showPaired(false));startLive();}else showPaired(false);\n</script></body></html>";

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
      return reply({ ok: true, service: "FamilyGuard API", version: "1.7.0" });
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