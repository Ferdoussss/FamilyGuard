export const THEME_CSS = String.raw`
:root{
  --bg:#0B1220;--bg2:#111C30;--card:#17243A;--card2:#1C2B45;
  --accent:#4F8CFF;--accent2:#20C997;--warn:#F5B942;--danger:#F06464;
  --text:#F5F7FC;--muted:#A7B4C8;--line:#243553;--line2:#2E4165;
  --r:16px;--r-sm:10px;--r-lg:22px;
  --sh:0 10px 30px rgba(4,10,22,.45);--sh-sm:0 4px 14px rgba(4,10,22,.35);
  --gap:16px;
  --font:system-ui,-apple-system,"Segoe UI",Roboto,"Noto Sans","Vazirmatn","Noto Naskh Arabic",sans-serif;
}
[data-theme="light"]{
  --bg:#F4F7FC;--bg2:#FFFFFF;--card:#FFFFFF;--card2:#F1F5FC;
  --text:#0B1220;--muted:#5A6B85;--line:#DCE4F0;--line2:#C9D5E8;
  --sh:0 10px 30px rgba(20,40,80,.10);--sh-sm:0 4px 14px rgba(20,40,80,.08);
}
*{box-sizing:border-box}
[hidden]{display:none!important}
html,body{margin:0;padding:0}
body{
  background:radial-gradient(1200px 700px at 15% -10%,rgba(79,140,255,.16),transparent 60%),
             radial-gradient(900px 600px at 110% 10%,rgba(32,201,151,.10),transparent 55%),var(--bg);
  color:var(--text);font-family:var(--font);font-size:14px;line-height:1.5;
  -webkit-font-smoothing:antialiased;min-height:100vh;
}
a{color:inherit;text-decoration:none}
button{font-family:inherit}
:focus-visible{outline:2px solid var(--accent);outline-offset:2px;border-radius:8px}
.skip{position:absolute;inset-inline-start:-9999px;top:8px;background:var(--accent);color:#fff;padding:10px 16px;border-radius:10px;z-index:99}
.skip:focus{inset-inline-start:8px}
.shell{display:grid;grid-template-columns:248px minmax(0,1fr);min-height:100vh}
.side{position:sticky;top:0;height:100vh;overflow-y:auto;background:linear-gradient(180deg,rgba(17,28,48,.96),rgba(11,18,32,.96));
  border-inline-end:1px solid var(--line);padding:18px 14px;display:flex;flex-direction:column;gap:6px}
.brand{display:flex;align-items:center;gap:10px;padding:6px 8px 14px}
.brand .mark{width:38px;height:38px;border-radius:12px;display:grid;place-items:center;font-weight:800;font-size:17px;
  background:linear-gradient(140deg,var(--accent),#2E6BE6);color:#fff;box-shadow:0 6px 18px rgba(79,140,255,.35)}
.brand h1{font-size:15px;margin:0;letter-spacing:.2px}
.brand span{font-size:10px;color:var(--muted);letter-spacing:.14em;text-transform:uppercase}
.navlabel{font-size:10px;letter-spacing:.14em;color:var(--muted);text-transform:uppercase;padding:14px 10px 6px}
.nav a{display:flex;align-items:center;gap:10px;padding:9px 10px;border-radius:10px;color:var(--muted);font-size:13px;font-weight:500;
  transition:background .15s,color .15s}
.nav a:hover{background:rgba(79,140,255,.10);color:var(--text)}
.nav a.on{background:linear-gradient(90deg,rgba(79,140,255,.22),rgba(79,140,255,.06));color:var(--text);
  box-shadow:inset 2px 0 0 var(--accent)}
.nav a .ic{width:18px;text-align:center;opacity:.9;flex:none}
.nav a .cnt{margin-inline-start:auto;background:var(--danger);color:#fff;font-size:10px;padding:1px 6px;border-radius:999px}
.side-foot{margin-top:auto;padding-top:12px;border-top:1px solid var(--line);display:flex;gap:8px;flex-wrap:wrap}
.main{min-width:0;display:flex;flex-direction:column}
.top{position:sticky;top:0;z-index:20;display:flex;align-items:center;gap:14px;padding:14px 24px;
  background:color-mix(in srgb,var(--bg) 82%,transparent);backdrop-filter:blur(14px);border-bottom:1px solid var(--line)}
.top h2{font-size:18px;margin:0}
.top .sub{font-size:11px;color:var(--muted)}
.top .grow{flex:1}
.pill{display:inline-flex;align-items:center;gap:6px;font-size:11px;font-weight:700;letter-spacing:.06em;
  padding:6px 11px;border-radius:999px;border:1px solid var(--line2);color:var(--muted);background:var(--card);white-space:nowrap}
.pill .dot{width:7px;height:7px;border-radius:50%;background:currentColor}
.pill.online{color:#8FE0B0;border-color:#2F6B46;background:rgba(32,201,151,.12)}
.pill.delayed{color:#F2D08A;border-color:#6B5A2F;background:rgba(245,185,66,.12)}
.pill.offline,.pill.never,.pill.error{color:#F0A0A0;border-color:#6B3535;background:rgba(240,100,100,.12)}
.pill.paused{color:#C0B0F0;border-color:#4D3F78;background:rgba(140,120,255,.12)}
.clock{font-size:12px;color:var(--muted);font-variant-numeric:tabular-nums}
.iconbtn{width:38px;height:38px;border-radius:12px;border:1px solid var(--line);background:var(--card);color:var(--text);
  display:grid;place-items:center;cursor:pointer;position:relative;font-size:15px}
.iconbtn:hover{border-color:var(--line2);background:var(--card2)}
.iconbtn .badge{position:absolute;top:-4px;inset-inline-end:-4px;background:var(--danger);color:#fff;font-size:10px;
  min-width:17px;height:17px;border-radius:999px;display:grid;place-items:center;padding:0 4px}
.avatar{width:38px;height:38px;border-radius:12px;display:grid;place-items:center;font-weight:700;
  background:linear-gradient(140deg,var(--accent2),#14A17B);color:#06231A}
.content{padding:22px 24px 96px;max-width:1240px;width:100%}
.card{background:linear-gradient(180deg,var(--card),color-mix(in srgb,var(--card) 88%,#000));border:1px solid var(--line);
  border-radius:var(--r);padding:18px;box-shadow:var(--sh-sm)}
.card.flat{background:var(--card)}
.card h3{margin:0 0 4px;font-size:14px}
.card .hint{color:var(--muted);font-size:12px}
.grid{display:grid;gap:var(--gap)}
.g2{grid-template-columns:repeat(2,minmax(0,1fr))}
.g3{grid-template-columns:repeat(3,minmax(0,1fr))}
.g4{grid-template-columns:repeat(4,minmax(0,1fr))}
.row{display:flex;align-items:center;gap:10px}
.wrap{flex-wrap:wrap}
.grow{flex:1;min-width:0}
.muted{color:var(--muted)}
.small{font-size:12px}
.tiny{font-size:11px}
.mono{font-variant-numeric:tabular-nums;font-family:ui-monospace,SFMono-Regular,Menlo,monospace}
h3.sec{font-size:13px;letter-spacing:.10em;text-transform:uppercase;color:var(--muted);margin:26px 0 10px;font-weight:700}
.divider{height:1px;background:var(--line);margin:14px 0}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;padding:10px 15px;border-radius:11px;border:1px solid transparent;
  background:linear-gradient(180deg,var(--accent),#3B77EA);color:#fff;font-size:13px;font-weight:600;cursor:pointer;
  transition:transform .12s,filter .12s}
.btn:hover{filter:brightness(1.07)}
.btn:active{transform:translateY(1px)}
.btn:disabled{opacity:.5;cursor:not-allowed}
.btn.ghost{background:var(--card2);border-color:var(--line2);color:var(--text)}
.btn.soft{background:rgba(79,140,255,.14);color:#BFD5FF;border-color:rgba(79,140,255,.3)}
.btn.danger{background:rgba(240,100,100,.14);color:#FFB4B4;border-color:rgba(240,100,100,.35)}
.btn.ok{background:rgba(32,201,151,.14);color:#8FE0C4;border-color:rgba(32,201,151,.35)}
.btn.sm{padding:7px 11px;font-size:12px;border-radius:9px}
.input,select.input,textarea.input{width:100%;padding:10px 12px;border-radius:11px;border:1px solid var(--line2);
  background:var(--bg2);color:var(--text);font-size:13px;font-family:inherit}
.input:focus{border-color:var(--accent);outline:none}
label.f{display:block;font-size:11px;color:var(--muted);margin:0 0 6px;letter-spacing:.06em;text-transform:uppercase}
.tabs{display:flex;gap:6px;flex-wrap:wrap}
.tab{padding:7px 12px;border-radius:999px;border:1px solid var(--line);background:transparent;color:var(--muted);font-size:12px;cursor:pointer}
.tab.on{background:rgba(79,140,255,.16);border-color:rgba(79,140,255,.45);color:#CFE0FF;font-weight:600}
.badge{display:inline-flex;align-items:center;gap:5px;font-size:10.5px;font-weight:700;letter-spacing:.05em;text-transform:uppercase;
  padding:3px 8px;border-radius:999px;border:1px solid var(--line2);color:var(--muted)}
.badge.ok{color:#8FE0B0;border-color:#2F6B46;background:rgba(32,201,151,.12)}
.badge.warn{color:#F2D08A;border-color:#6B5A2F;background:rgba(245,185,66,.12)}
.badge.bad{color:#F0A0A0;border-color:#6B3535;background:rgba(240,100,100,.12)}
.badge.info{color:#BFD5FF;border-color:rgba(79,140,255,.35);background:rgba(79,140,255,.12)}
.kpi{padding:16px 18px}
.kpi .k{font-size:10.5px;letter-spacing:.10em;text-transform:uppercase;color:var(--muted)}
.kpi .v{font-size:28px;font-weight:750;margin-top:6px;letter-spacing:-.5px;font-variant-numeric:tabular-nums}
.kpi .m{font-size:11.5px;color:var(--muted);margin-top:4px}
.list{display:flex;flex-direction:column}
.item{display:flex;align-items:center;gap:12px;padding:11px 0;border-bottom:1px solid var(--line)}
.item:last-child{border-bottom:0}
.item .t{font-size:13px;font-weight:600}
.item .s{font-size:11.5px;color:var(--muted)}
.item .end{margin-inline-start:auto;text-align:end;flex:none}
.empty{padding:34px 18px;text-align:center;color:var(--muted);font-size:13px}
.empty .big{font-size:26px;display:block;margin-bottom:8px;opacity:.6}
.sk{background:linear-gradient(90deg,var(--card) 25%,var(--card2) 37%,var(--card) 63%);background-size:400% 100%;
  animation:sh 1.4s ease infinite;border-radius:10px;height:14px}
@keyframes sh{0%{background-position:100% 50%}100%{background-position:0 50%}}
.toast{position:fixed;inset-inline-end:18px;bottom:88px;z-index:60;display:flex;flex-direction:column;gap:8px}
.toast .t{background:var(--card2);border:1px solid var(--line2);color:var(--text);padding:11px 15px;border-radius:12px;
  box-shadow:var(--sh);font-size:13px;max-width:340px;animation:pop .18s ease}
.toast .t.bad{border-color:rgba(240,100,100,.45)}
.toast .t.ok{border-color:rgba(32,201,151,.45)}
@keyframes pop{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
.chart{width:100%;height:auto;display:block;overflow:visible}
.chart .bar{fill:var(--accent);opacity:.85}
.chart .bar.hi{fill:var(--accent2)}
.chart .bar:hover{opacity:1}
.chart .ax{fill:var(--muted);font-size:9px}
.chart .grid{stroke:var(--line);stroke-width:1}
.barline{height:6px;border-radius:999px;background:var(--line);overflow:hidden;margin-top:6px}
.barline i{display:block;height:100%;border-radius:999px;background:linear-gradient(90deg,var(--accent),var(--accent2))}
table.tb{width:100%;border-collapse:collapse;font-size:13px}
table.tb th{text-align:start;font-size:10.5px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);
  padding:8px 10px;border-bottom:1px solid var(--line);font-weight:700}
table.tb td{padding:10px;border-bottom:1px solid var(--line)}
table.tb tr:last-child td{border-bottom:0}
.sheet{position:fixed;inset:0;z-index:70;background:rgba(4,10,22,.6);display:grid;place-items:end center;padding:0}
.sheet .box{width:100%;max-width:520px;background:var(--bg2);border:1px solid var(--line2);border-radius:18px 18px 0 0;
  padding:18px;box-shadow:var(--sh);max-height:80vh;overflow:auto}
.sheet .box h3{margin:0 0 10px}
.mnav{display:none}
.offlinebar{position:fixed;top:0;inset-inline:0;z-index:80;background:var(--warn-bg,#4a3a12);color:var(--warn-fg,#ffd479);
  font-size:12px;text-align:center;padding:6px 12px;border-bottom:1px solid rgba(255,255,255,.08)}
.offlinebar[hidden]{display:none}
.help{border-inline-start:3px solid var(--accent);padding:10px 12px;background:rgba(79,140,255,.07);border-radius:0 10px 10px 0;font-size:12.5px;color:var(--muted)}
.notice{border:1px solid var(--line2);background:rgba(245,185,66,.07);border-radius:12px;padding:12px 14px;font-size:12.5px;color:#F2D08A}
.gate{display:grid;place-items:center;padding:40px 20px;text-align:center;gap:12px}
.gate .big{font-size:34px}
[dir="rtl"] .nav a.on{box-shadow:inset -2px 0 0 var(--accent)}
[dir="rtl"] .help{border-radius:10px 0 0 10px}
@media (max-width:1080px){
  .shell{grid-template-columns:1fr}
  .side{display:none}
  .content{padding:16px 14px 96px}
  .top{padding:12px 14px}
  .g4{grid-template-columns:repeat(2,minmax(0,1fr))}
  .g3{grid-template-columns:1fr}
  .mnav{display:flex;position:fixed;bottom:0;inset-inline:0;z-index:50;background:color-mix(in srgb,var(--bg2) 92%,transparent);
    backdrop-filter:blur(14px);border-top:1px solid var(--line);padding:6px 4px calc(6px + env(safe-area-inset-bottom));justify-content:space-around}
  .mnav a,.mnav .more{flex:1;display:flex;flex-direction:column;align-items:center;gap:3px;padding:7px 2px;font-size:10px;color:var(--muted);border-radius:10px;position:relative;background:none;border:0;font-family:inherit;cursor:pointer}
  .mnav .more.on{color:var(--accent)}
  .content{padding-bottom:calc(64px + env(safe-area-inset-bottom))}
  .top .clock{display:none}
  .top h2{font-size:17px}
  .grid.g4{grid-template-columns:repeat(2,minmax(0,1fr))}
  .mnav a.on{color:var(--accent)}
  .mnav a .ic{font-size:17px;line-height:1}
  .mnav a .cnt{position:absolute;top:2px;inset-inline-end:22%;background:var(--danger);color:#fff;font-size:9px;
    min-width:15px;height:15px;border-radius:999px;display:grid;place-items:center}
  .toast{bottom:80px;inset-inline:14px}
  .toast .t{max-width:none}
  .clock{display:none}
}
@media (max-width:520px){
  .g4,.g2{grid-template-columns:1fr}
  .kpi .v{font-size:24px}
  .top h2{font-size:16px}
  table.tb{font-size:12px}
  table.tb th:nth-child(3),table.tb td:nth-child(3){display:none}
}
@media (prefers-reduced-motion:reduce){
  *{animation:none!important;transition:none!important}
}
@media print{
  .side,.top,.mnav,.toast,.btn{display:none!important}
  body{background:#fff;color:#000}
  .card{box-shadow:none;border-color:#ccc}
}
`;
