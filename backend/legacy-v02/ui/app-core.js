export const APP_CORE = String.raw`
(function(){
'use strict';
var TOKEN_KEY='familyguard_parent_token';
var LS_LANG='fg_lang', LS_THEME='fg_theme';
var S={route:'',lang:'en',theme:'dark',live:{state:'connecting',lastSeen:null,cursor:0,failures:0,polling:false},alerts:0,device:null,ended:'',renderId:0,heartbeat:null};

var ICONS={
  overview:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3" fill="currentColor" stroke="none"/>',
  devices:'<rect x="6" y="2.5" width="12" height="19" rx="2.5"/><path d="M10.5 18.5h3"/>',
  time:'<circle cx="12" cy="12" r="9"/><path d="M12 7.5V12l3 2"/>',
  apps:'<rect x="3.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.6"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.6"/>',
  categories:'<path d="M3.5 12.5V5.5a2 2 0 0 1 2-2h7l8 8-9 9-8-8z"/><circle cx="8" cy="8" r="1.4"/>',
  location:'<path d="M12 21s7-6.1 7-11a7 7 0 1 0-14 0c0 4.9 7 11 7 11z"/><circle cx="12" cy="10" r="2.6"/>',
  activity:'<path d="M3 12h4l3 7 4-14 3 7h4"/>',
  comms:'<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M4 7l8 6 8-6"/>',
  alerts:'<path d="M12 3.5l9 16H3l9-16z"/><path d="M12 10v4"/><path d="M12 17h.01"/>',
  reports:'<path d="M4 20V10"/><path d="M10 20V4"/><path d="M16 20v-7"/><path d="M22 20H2"/>',
  family:'<circle cx="9" cy="8" r="3.2"/><path d="M3.5 20a5.5 5.5 0 0 1 11 0"/><circle cx="17" cy="9.5" r="2.4"/><path d="M14.5 20a4.6 4.6 0 0 1 6.5-4.2"/>',
  security:'<path d="M12 3l8 3v6c0 5-3.4 8.2-8 9-4.6-.8-8-4-8-9V6l8-3z"/><path d="M9 12l2 2 4-4"/>',
  settings:'<circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v2.4M12 18.8v2.4M4.5 12H2.1M21.9 12h-2.4M6.7 6.7L5 5M19 19l-1.7-1.7M6.7 17.3L5 19M19 5l-1.7 1.7"/>'
};

var NAV=[
  {id:'overview',group:'main'},
  {id:'devices',group:'main'},
  {id:'screen-time',group:'main'},
  {id:'apps',group:'main'},
  {id:'categories',group:'main'},
  {id:'location',group:'main'},
  {id:'activity',group:'main'},
  {id:'communications',group:'main'},
  {id:'alerts',group:'main'},
  {id:'reports',group:'insight'},
  {id:'family',group:'insight'},
  {id:'security',group:'insight'},
  {id:'settings',group:'insight'}
];

var I18N={
 en:{
  nav_overview:'Overview',nav_devices:'Devices',nav_time:'Screen Time',nav_apps:'Applications',nav_categories:'Monitoring Categories',
  nav_location:'Location',nav_activity:'Activity Timeline',nav_comms:'Communication Reports',nav_alerts:'Alerts',nav_reports:'Reports & Analytics',
  nav_family:'Family Management',nav_security:'Security Center',nav_settings:'Settings',
  group_main:'Monitoring',group_insight:'Account',
  loading:'Loading',retry:'Retry',refresh:'Refresh',save:'Save',cancel:'Cancel',close:'Close',confirm:'Confirm',delete:'Delete',
  search:'Search',all:'All',none:'None',unknown:'Unknown',not_reported:'Not reported',unavailable:'Unavailable',
  online:'Online',delayed:'Delayed',offline:'Offline',never:'No contact yet',error:'Connection error',paused:'Paused',connecting:'Connecting',
  today:'Today',week:'This week',month:'This month',days:'days',minutes:'min',hours:'h',ago:'ago',just_now:'just now',
  last_sync:'Last synchronization',last_contact:'Last contact',sign_out:'Sign out',language:'Language',theme:'Theme',dark:'Dark',light:'Light',
  export:'Export CSV',print:'Print / PDF',request:'Request',withdraw:'Withdraw',pending:'Pending',approved:'Approved',declined:'Declined',
  on:'On',off:'Off',audit:'Configuration history',empty:'Nothing here yet',no_data:'No data reported yet',
  search_ph:'Search text, number or app',pair_title:'Pair this dashboard',pair_hint:'Enter the 12-digit code shown on the Android phone.',
  pair_btn:'Pair device',pair_error:'That code was not accepted.',
  cfg_only:'Configured — enforcement not available'
 },
 fa:{
  nav_overview:'نمای کلی',nav_devices:'دستگاه‌ها',nav_time:'زمان صفحه',nav_apps:'برنامه‌ها',nav_categories:'دسته‌های پایش',
  nav_location:'موقعیت',nav_activity:'خط زمانی فعالیت',nav_comms:'گزارش ارتباطات',nav_alerts:'هشدارها',nav_reports:'گزارش‌ها و تحلیل',
  nav_family:'مدیریت خانواده',nav_security:'مرکز امنیت',nav_settings:'تنظیمات',
  group_main:'پایش',group_insight:'حساب',
  loading:'در حال بارگذاری',retry:'تلاش دوباره',refresh:'تازه‌سازی',save:'ذخیره',cancel:'انصراف',close:'بستن',confirm:'تأیید',delete:'حذف',
  search:'جستجو',all:'همه',none:'هیچ',unknown:'نامشخص',not_reported:'گزارش نشده',unavailable:'در دسترس نیست',
  online:'آنلاین',delayed:'با تأخیر',offline:'آفلاین',never:'هنوز تماسی نبوده',error:'خطای اتصال',paused:'متوقف',connecting:'در حال اتصال',
  today:'امروز',week:'این هفته',month:'این ماه',days:'روز',minutes:'دقیقه',hours:'ساعت',ago:'پیش',just_now:'همین حالا',
  last_sync:'آخرین همگام‌سازی',last_contact:'آخرین تماس',sign_out:'خروج',language:'زبان',theme:'پوسته',dark:'تیره',light:'روشن',
  export:'خروجی CSV',print:'چاپ / PDF',request:'درخواست',withdraw:'لغو درخواست',pending:'در انتظار',approved:'تأیید شد',declined:'رد شد',
  on:'روشن',off:'خاموش',audit:'تاریخچه تنظیمات',empty:'هنوز چیزی نیست',no_data:'هنوز داده‌ای گزارش نشده',
  search_ph:'جستجوی متن، شماره یا برنامه',pair_title:'اتصال این داشبورد',pair_hint:'کد ۱۲ رقمی نمایش‌داده‌شده روی گوشی اندروید را وارد کنید.',
  pair_btn:'اتصال دستگاه',pair_error:'این کد پذیرفته نشد.',
  cfg_only:'تنظیم شده — اجرا در دستگاه ممکن نیست'
 }
};

function navKey(id){return id==='communications'?'comms':id==='screen-time'?'time':id}
function t(k){var d=I18N[S.lang]||I18N.en;return d[k]||I18N.en[k]||k;}
var LS_SESSION='fg_session_meta';
var Session={
  token:function(){try{return localStorage.getItem(TOKEN_KEY)||''}catch(e){return ''}},
  set:function(v){
    try{localStorage.setItem(TOKEN_KEY,v);localStorage.setItem(LS_SESSION,JSON.stringify({savedAt:Date.now()}))}catch(e){}
  },
  meta:function(){try{return JSON.parse(localStorage.getItem(LS_SESSION)||'{}')}catch(e){return {}}},
  clear:function(){try{localStorage.removeItem(TOKEN_KEY);localStorage.removeItem(LS_SESSION)}catch(e){}},
  /* Only a rejected credential ends a session. Network and server faults never do. */
  expire:function(reason){
    if(S.ended)return;
    S.ended=reason||'expired';
    Session.clear();
    teardownLive();
    if(S.heartbeat){clearInterval(S.heartbeat);S.heartbeat=null}
    if(S.alertsTimer){clearInterval(S.alertsTimer);S.alertsTimer=null}
    showPairing(S.ended);
  }
};
function token(){return Session.token()}
function setToken(v){Session.set(v)}
function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]})}
function icon(name){return '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(ICONS[name]||ICONS.overview)+'</svg>'}
function fmtMin(m){m=Math.max(0,Math.round(Number(m)||0));if(m<60)return m+' '+t('minutes');var h=Math.floor(m/60),r=m%60;return h+t('hours')+(r?' '+r+t('minutes'):'')}
function fmtNum(n){return Number(n||0).toLocaleString(S.lang==='fa'?'fa-IR':'en-US')}
function dt(ms){if(!ms)return t('not_reported');try{return new Date(Number(ms)).toLocaleString(S.lang==='fa'?'fa-IR':'en-GB',{dateStyle:'medium',timeStyle:'short'})}catch(e){return new Date(Number(ms)).toLocaleString()}}
function dayLabel(key){try{return new Date(key+'T12:00:00').toLocaleDateString(S.lang==='fa'?'fa-IR':'en-GB',{weekday:'short'})}catch(e){return key}}
function rel(ms){if(!ms)return t('never');var d=Date.now()-Number(ms);if(d<0)d=0;if(d<60000)return t('just_now');var m=Math.floor(d/60000);if(m<60)return m+'m '+t('ago');var h=Math.floor(m/60);if(h<24)return h+t('hours')+' '+t('ago');return Math.floor(h/24)+t('days')+' '+t('ago')}

function apiError(message,status,code){var e=new Error(message);e.status=status||0;e.code=code||'';return e}
var responseCache={},inFlight={},isOffline=false;
function syncOfflineBar(){
  var bar=document.getElementById('offlineBar');
  if(bar)bar.hidden=!isOffline;
}
function setOffline(v){
  if(isOffline===v){syncOfflineBar();return}
  isOffline=v;
  syncOfflineBar();
}
function invalidateCache(){responseCache={}}
/**
 * One place that talks to the Worker: bearer header, 15-second timeout, GET cache for ten
 * seconds, and one shared promise per identical request so two pages opening at once do not
 * both fetch. A 401 ends the session; a network or server fault never does.
 */
function api(path,opts){
  opts=opts||{};
  var method=(opts.method||'GET').toUpperCase();
  var key=method+' '+path+(opts.body?JSON.stringify(opts.body):'');
  var ttl=opts.cache!=null?opts.cache:(method==='GET'?10000:0);
  var hit=responseCache[key];
  if(method==='GET'&&!opts.force&&hit&&Date.now()-hit.at<ttl)return Promise.resolve(hit.data);
  if(inFlight[key])return inFlight[key];

  var controller=typeof AbortController!=='undefined'?new AbortController():null;
  var timer=setTimeout(function(){if(controller)controller.abort()},opts.timeout||15000);
  var headers={'Accept':'application/json'};
  if(opts.body)headers['Content-Type']='application/json';
  if(Session.token())headers.Authorization='Bearer '+Session.token();

  var request=fetch(path,{
    method:method,
    headers:headers,
    body:opts.body?JSON.stringify(opts.body):undefined,
    signal:controller?controller.signal:undefined,
    cache:'no-store'
  }).then(function(response){
    return response.json().catch(function(){return {}}).then(function(data){
      if(response.status===401||response.status===403){
        Session.expire('expired');
        throw apiError('Session expired.',''+response.status,'unauthorized');
      }
      if(!response.ok||data.ok===false){
        throw apiError(data.error||('Request failed ('+response.status+')'),response.status,'server');
      }
      if(method==='GET')responseCache[key]={at:Date.now(),data:data};
      // A ticket request is a read in disguise; only real mutations drop cached reads.
      else if(path!=='/api/live/ticket')invalidateCache();
      return data;
    });
  }).catch(function(e){
    if(e&&e.code)throw e;
    if(e&&e.name==='AbortError')throw apiError('The server took too long to answer.',0,'timeout');
    setOffline(true);
    throw apiError('No connection to the server.',0,'offline');
  }).then(function(value){
    clearTimeout(timer);delete inFlight[key];setOffline(false);return value;
  },function(e){
    clearTimeout(timer);delete inFlight[key];throw e;
  });

  inFlight[key]=request;
  return request;
}
function errorState(e,retry){
  var offline=e&&e.code==='offline';
  var title=offline?(S.lang==='fa'?'اتصال قطع است':'You are offline'):t('error');
  var hint=offline
    ?(S.lang==='fa'?'داده‌های ذخیره‌شده نمایش داده می‌شوند؛ با برگشتن اتصال دوباره تلاش می‌شود.':'The dashboard will retry as soon as the connection returns.')
    :((e&&e.message)||String(e));
  return '<div class="card" role="alert"><h3>'+esc(title)+'</h3><p class="muted small">'+esc(hint)+'</p>'+
    '<button class="btn ghost sm" data-retry type="button">'+esc(t('retry'))+'</button></div>';
}
function showSplash(){
  var root=document.getElementById('app');
  if(root)root.innerHTML='<div style="min-height:60vh;display:grid;place-items:center"><div style="width:min(420px,90vw)">'+skeleton()+'</div></div>';
}
/* Filters and paging survive navigation: pages read and write here instead of locals. */
var routeState={};
function pageState(key,value){
  var box=routeState[S.route]||(routeState[S.route]={});
  if(arguments.length>1){box[key]=value;return value}
  return box[key];
}

function toast(msg,kind){
  var box=document.getElementById('toasts');if(!box)return;
  var n=document.createElement('div');n.className='t '+(kind||'');n.textContent=msg;n.setAttribute('role','status');
  box.appendChild(n);setTimeout(function(){n.remove()},4200);
}
function confirmDialog(title,body,label,danger){
  return new Promise(function(resolve){
    var wrap=document.createElement('div');wrap.className='sheet';wrap.setAttribute('role','dialog');wrap.setAttribute('aria-modal','true');
    wrap.innerHTML='<div class="box"><h3>'+esc(title)+'</h3><p class="muted small">'+esc(body)+'</p>'+
      '<div class="row" style="justify-content:flex-end;margin-top:16px"><button class="btn ghost" data-x="0">'+esc(t('cancel'))+'</button>'+
      '<button class="btn '+(danger?'danger':'')+'" data-x="1">'+esc(label)+'</button></div></div>';
    document.body.appendChild(wrap);
    function done(v){wrap.remove();resolve(v)}
    wrap.addEventListener('click',function(e){
      if(e.target===wrap)return done(false);
      var b=e.target.closest('[data-x]');if(!b)return;done(b.getAttribute('data-x')==='1');
    });
    wrap.querySelector('[data-x="1"]').focus();
  });
}

function bars(days,opt){
  opt=opt||{};
  var w=opt.w||520,h=opt.h||140,pad=22,n=Math.max(1,days.length);
  var max=Math.max.apply(null,days.map(function(d){return d.minutes}).concat([opt.min||1]));
  var bw=Math.min(46,Math.max(8,(w-pad*2)/n*0.62)),step=(w-pad*2)/n;
  var out='<svg class="chart" viewBox="0 0 '+w+' '+(h+18)+'" role="img" aria-label="'+esc(opt.label||'usage chart')+'">';
  out+='<line class="grid" x1="'+pad+'" y1="'+(h-pad)+'" x2="'+(w-pad)+'" y2="'+(h-pad)+'"/>';
  days.forEach(function(d,i){
    var bh=Math.round((h-pad*1.6)*(Math.min(d.minutes,max)/max));
    var x=pad+step*i+(step-bw)/2,y=(h-pad)-bh;
    var hi=opt.highlight!=null?i===opt.highlight:(i===days.length-1);
    out+='<rect class="bar'+(hi?' hi':'')+'" x="'+x.toFixed(1)+'" y="'+y.toFixed(1)+'" width="'+bw.toFixed(1)+'" height="'+Math.max(1,bh)+'" rx="4"><title>'+esc(d.label||d.date)+': '+esc(fmtMin(d.minutes))+'</title></rect>';
    if(opt.labels!==false)out+='<text class="ax" x="'+(x+bw/2).toFixed(1)+'" y="'+(h-pad+12)+'" text-anchor="middle">'+esc(d.short||'')+'</text>';
  });
  out+='</svg>';return out;
}
function skeleton(){
  return '<div class="grid g4"><div class="card kpi"><div class="sk" style="width:40%"></div><div class="sk" style="height:26px;margin-top:12px;width:60%"></div></div>'+
    '<div class="card kpi"><div class="sk" style="width:40%"></div><div class="sk" style="height:26px;margin-top:12px;width:50%"></div></div>'+
    '<div class="card kpi"><div class="sk" style="width:40%"></div><div class="sk" style="height:26px;margin-top:12px;width:55%"></div></div>'+
    '<div class="card kpi"><div class="sk" style="width:40%"></div><div class="sk" style="height:26px;margin-top:12px;width:45%"></div></div></div>'+
    '<div class="card" style="margin-top:16px"><div class="sk" style="width:30%"></div><div class="sk" style="height:140px;margin-top:14px"></div></div>';
}
function emptyState(title,hint,action){
  return '<div class="empty"><span class="big">◌</span><div style="color:var(--text);font-weight:600;margin-bottom:4px">'+esc(title)+'</div><div>'+esc(hint||'')+'</div>'+(action||'')+'</div>';
}
function pill(state){
  var map={online:'online',delayed:'delayed',offline:'offline',never:'never',error:'error',paused:'paused',connecting:''};
  var label={online:t('online'),delayed:t('delayed'),offline:t('offline'),never:t('never'),error:t('error'),paused:t('paused'),connecting:t('connecting')};
  return '<span class="pill '+(map[state]||'')+'"><i class="dot"></i>'+esc(label[state]||state)+'</span>';
}

function navHtml(){
  var groups=[['main',t('group_main')],['insight',t('group_insight')]];
  var html='';
  groups.forEach(function(g){
    html+='<div class="navlabel">'+esc(g[1])+'</div><nav class="nav">';
    NAV.filter(function(n){return n.group===g[0]}).forEach(function(n){
      var label=t('nav_'+navKey(n.id));
      var cnt=n.id==='alerts'&&S.alerts?'<span class="cnt">'+S.alerts+'</span>':'';
      html+='<a href="#/'+n.id+'" data-nav="'+n.id+'"><span class="ic">'+icon(n.id==='screen-time'?'time':n.id==='apps'?'apps':n.id==='comms'?'comms':n.id)+'</span><span>'+esc(label)+'</span>'+cnt+'</a>';
    });
    html+='</nav>';
  });
  return html;
}
function mobileNav(){
  var items=['overview','activity','apps','alerts'];
  var html='<nav class="mnav" aria-label="Primary">';
  items.forEach(function(id){
    var label=t('nav_'+navKey(id));
    var cnt=id==='alerts'&&S.alerts?'<span class="cnt">'+S.alerts+'</span>':'';
    html+='<a href="#/'+id+'" data-nav="'+id+'"><span class="ic">'+icon(id==='activity'?'activity':id)+'</span><span>'+esc(label)+'</span>'+cnt+'</a>';
  });
  html+='<button type="button" id="moreBtn" class="more"><span class="ic">'+icon('settings')+'</span><span>'+esc(S.lang==='fa'?'بیشتر':'More')+'</span></button></nav>';
  return html;
}

function renderShell(){
  document.documentElement.setAttribute('dir',S.lang==='fa'?'rtl':'ltr');
  document.documentElement.setAttribute('lang',S.lang);
  document.documentElement.setAttribute('data-theme',S.theme);
  var root=document.getElementById('app');
  root.innerHTML=
    '<button class="skip" id="skipLink" type="button">'+esc(S.lang==='fa'?'رفتن به محتوا':'Skip to content')+'</button>'+
    '<div class="offlinebar" id="offlineBar" hidden>'+esc(S.lang==='fa'?'اتصال قطع است — داده‌های ذخیره‌شده نمایش داده می‌شوند':'Offline — showing the last data loaded')+'</div>'+
    '<div class="shell"><aside class="side"><div class="brand"><div class="mark">F</div><div><h1>FamilyGuard</h1><span>Parent console</span></div></div>'+
    navHtml()+
    '<div class="side-foot"><button class="btn ghost sm" id="langBtn">'+esc(S.lang==='fa'?'EN':'فا')+'</button>'+
    '<button class="btn ghost sm" id="themeBtn">'+esc(S.theme==='dark'?t('light'):t('dark'))+'</button></div></aside>'+
    '<div class="main"><header class="top"><div><h2 id="pageTitle">'+esc(t('nav_overview'))+'</h2><div class="sub" id="pageSub"></div></div>'+
    '<div class="grow"></div><span id="livePill">'+pill('connecting')+'</span>'+
    '<span class="clock" id="clock"></span>'+
    '<button class="iconbtn" id="bell" aria-label="Alerts">'+icon('alerts')+'<span class="badge" id="bellCount" hidden></span></button>'+
    '<div class="avatar" title="Parent">P</div></header>'+
    '<main class="content" id="main" tabindex="-1"></main></div></div>'+
    mobileNav()+'<div class="toast" id="toasts" aria-live="polite"></div>';
  document.getElementById('langBtn').onclick=function(){
    setLang(S.lang==='fa'?'en':'fa');
  };
  document.getElementById('themeBtn').onclick=function(){
    setTheme(S.theme==='dark'?'light':'dark');
  };
  document.getElementById('bell').onclick=function(){location.hash='#/alerts'};
  var skip=document.getElementById('skipLink');
  if(skip)skip.onclick=function(){
    var main=document.getElementById('main');
    if(main){main.setAttribute('tabindex','-1');main.focus()}
  };
  var more=document.getElementById('moreBtn');
  if(more)more.onclick=function(e){e.preventDefault();openMore()};
  document.querySelectorAll('[data-nav]').forEach(function(a){
    a.onclick=function(){markActive(a.getAttribute('data-nav'))};
  });
  syncOfflineBar();
  tickClock();setInterval(tickClock,30000);
  updateBell();
}
/* Language and theme are applied in place. A reload would drop the session view. */
function setLang(lang){
  S.lang=lang==='fa'?'fa':'en';
  try{localStorage.setItem(LS_LANG,S.lang)}catch(e){}
  renderShell();
  route({force:true});
}
function setTheme(theme){
  S.theme=theme==='light'?'light':'dark';
  try{localStorage.setItem(LS_THEME,S.theme)}catch(e){}
  document.documentElement.setAttribute('data-theme',S.theme);
  var button=document.getElementById('themeBtn');
  if(button)button.textContent=S.theme==='dark'?t('light'):t('dark');
}
function openMore(){
  var wrap=document.createElement('div');wrap.className='sheet';wrap.setAttribute('role','dialog');wrap.setAttribute('aria-modal','true');
  var html='<div class="box"><h3>'+esc(t('group_insight'))+'</h3><div class="list">';
  NAV.forEach(function(n){
    var label=t('nav_'+navKey(n.id));
    html+='<a class="item" href="#/'+n.id+'"><span class="ic">'+icon(n.id)+'</span><span class="t">'+esc(label)+'</span></a>';
  });
  html+='</div><button class="btn ghost" style="width:100%;margin-top:12px" id="closeMore">'+esc(t('close'))+'</button></div>';
  wrap.innerHTML=html;document.body.appendChild(wrap);
  wrap.addEventListener('click',function(e){if(e.target===wrap||e.target.id==='closeMore')wrap.remove()});
  wrap.querySelectorAll('a').forEach(function(a){a.onclick=function(){wrap.remove()}});
}
function tickClock(){
  var el=document.getElementById('clock');if(!el)return;
  el.textContent=new Date().toLocaleString(S.lang==='fa'?'fa-IR':'en-GB',{weekday:'short',day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'});
}
function markActive(id){
  document.querySelectorAll('[data-nav]').forEach(function(a){
    a.classList.toggle('on',a.getAttribute('data-nav')===id);
  });
}
function updateBell(){
  var b=document.getElementById('bellCount');if(!b)return;
  if(S.alerts){b.hidden=false;b.textContent=S.alerts}else b.hidden=true;
}
function setLive(state,detail){
  S.live.state=state;
  var el=document.getElementById('livePill');
  if(el){el.innerHTML=pill(state)+(detail?'<span class="tiny muted" style="margin-inline-start:8px">'+esc(detail)+'</span>':'')}
  var top=document.getElementById('pageSub');
  if(top&&S.route==='overview')top.textContent=detail||'';
}

var liveSource=null,liveTimer=null;
function teardownLive(){
  if(liveSource){try{liveSource.close()}catch(e){}liveSource=null}
  if(liveTimer){clearInterval(liveTimer);liveTimer=null}
}
function startLive(){
  if(!Session.token())return;
  teardownLive();
  api('/api/live/ticket',{method:'POST'}).then(function(ticket){
    var qs='?d='+encodeURIComponent(ticket.deviceId)+'&e='+ticket.exp+'&s='+encodeURIComponent(ticket.sig)+'&since='+S.live.cursor;
    if(liveSource){try{liveSource.close()}catch(e){}}
    liveSource=new EventSource('/api/live/stream'+qs);
    liveSource.addEventListener('status',function(ev){
      try{var d=JSON.parse(ev.data);S.live.failures=0;S.live.lastSeen=d.lastSeen;
        setLive(d.paused?'paused':d.state,d.lastSeen?t('last_contact')+': '+rel(d.lastSeen):t('never'));
        if(d.cursor)S.live.cursor=Math.max(S.live.cursor,Number(d.cursor));
        if(window.FG&&FG.onLiveStatus)FG.onLiveStatus(d);
      }catch(e){}
    });
    liveSource.addEventListener('activity',function(ev){
      try{var d=JSON.parse(ev.data);if(d.ts)S.live.cursor=Math.max(S.live.cursor,Number(d.ts));
        if(window.FG&&FG.onLiveEvent)FG.onLiveEvent(d);
      }catch(e){}
    });
    liveSource.onerror=function(){
      if(liveSource){try{liveSource.close()}catch(e){}liveSource=null}
      S.live.failures++;
      if(S.live.failures>=3){startPolling();return}
      setLive('connecting',(S.lang==='fa'?'تلاش دوباره':'retrying')+' '+Math.min(30,Math.pow(2,S.live.failures))+'s');
      setTimeout(startLive,Math.min(30000,1000*Math.pow(2,S.live.failures)));
    };
  }).catch(function(){S.live.failures++;if(S.live.failures>=3)startPolling();else setTimeout(startLive,4000)});
}
function startPolling(){
  if(liveTimer)return;
  setLive('delayed',(S.lang==='fa'?'پایش دوره‌ای':'polling')+' 20s');
  liveTimer=setInterval(function(){
    api('/api/live/state?since='+S.live.cursor).then(function(d){
      S.alerts=d.alerts?d.alerts.unread:S.alerts;
      setLive(d.status.state,d.status.lastSeen?t('last_contact')+': '+rel(d.status.lastSeen):t('never'));
      (d.events||[]).forEach(function(ev){if(window.FG&&FG.onLiveEvent)FG.onLiveEvent(ev)});
      if(d.cursor)S.live.cursor=Math.max(S.live.cursor,Number(d.cursor));
    }).catch(function(){setLive('error',t('error'))});
  },20000);
}

function showPairing(reason){
  document.documentElement.setAttribute('dir',S.lang==='fa'?'rtl':'ltr');
  document.documentElement.setAttribute('lang',S.lang);
  var reasonText=reason==='expired'
    ?(S.lang==='fa'?'نشست شما منقضی یا باطل شد. کد تازه‌ای از گوشی بگیرید.':'Your session expired or was revoked. Enter a fresh code from the phone.')
    :'';
  var root=document.getElementById('app');
  root.innerHTML='<div style="min-height:100vh;display:grid;place-items:center;padding:24px">'+
    '<div class="card" style="max-width:420px;width:100%">'+
    '<div class="brand" style="padding:0 0 10px"><div class="mark">F</div><div><h1>FamilyGuard</h1><span>Parent console</span></div></div>'+
    '<h3 style="font-size:18px">'+esc(t('pair_title'))+'</h3><p class="muted small">'+esc(t('pair_hint'))+'</p>'+
    '<div style="margin-top:14px"><label class="f" for="code">Code</label><input class="input mono" id="code" inputmode="numeric" autocomplete="one-time-code" maxlength="12" placeholder="000000000000"></div>'+
    '<p class="small" id="pairMsg" role="status" style="color:var(--danger);min-height:18px">'+esc(reasonText)+'</p>'+
    '<button class="btn" id="pairBtn" style="width:100%">'+esc(t('pair_btn'))+'</button>'+
    '<p class="tiny muted" style="margin-top:14px">'+esc(S.lang==='fa'?'کد روی گوشی در صفحه FamilyGuard، بخش «اتصال والد» نمایش داده می‌شود و ۱۰ دقیقه اعتبار دارد.':'The code appears on the phone in FamilyGuard under Parent connection, and expires after 10 minutes.')+'</p>'+
    '</div></div>';
  document.getElementById('pairBtn').onclick=function(){
    var code=(document.getElementById('code').value||'').trim();
    var msg=document.getElementById('pairMsg');
    if(!/^[0-9]{12}$/.test(code)){msg.textContent=S.lang==='fa'?'کد باید ۱۲ رقم باشد.':'The code is 12 digits.';return}
    var btn=this;btn.disabled=true;
    fetch('/api/pair/claim',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code:code})})
      .then(function(r){return r.json().then(function(d){return {ok:r.ok,d:d}})})
      .then(function(res){
        if(!res.ok||!res.d.parentToken){msg.textContent=res.d.error||t('pair_error');btn.disabled=false;return}
        Session.set(res.d.parentToken);
        S.ended='';
        invalidateCache();
        boot();
      }).catch(function(e){msg.textContent=e.message;btn.disabled=false});
  };
  document.getElementById('code').addEventListener('keydown',function(e){if(e.key==='Enter')document.getElementById('pairBtn').click()});
}

var ROUTE_IDS={};NAV.forEach(function(n){ROUTE_IDS[n.id]=true});
function currentRoute(){
  var raw=(location.hash||'').replace(/^#\/?/,'');
  raw=raw.split('?')[0].replace(/\/+$/,'');
  return raw||'overview';
}
/**
 * Renders the current hash. Unknown routes are rewritten with replace() so Back does not
 * bounce between a bad URL and itself. Re-entering the same route is a no-op unless a
 * caller asks for a forced refresh, which keeps navigation from refetching everything.
 */
function route(opts){
  opts=opts||{};
  var id=currentRoute();
  if(!ROUTE_IDS[id]){location.replace('#/overview');return}
  if(!Session.token()){showPairing('');return}
  if(S.route===id&&!opts.force){markActive(id);return}
  S.route=id;
  markActive(id);
  var page=window.FG_PAGES&&FG_PAGES[id];
  var main=document.getElementById('main');
  var title=document.getElementById('pageTitle'),sub=document.getElementById('pageSub');
  if(title)title.textContent=t('nav_'+navKey(id));
  if(sub)sub.textContent='';
  document.title='FamilyGuard — '+t('nav_'+navKey(id));
  if(!main)return;
  if(!page){main.innerHTML=emptyState(t('unavailable'),'');return}
  main.innerHTML=skeleton();
  try{window.scrollTo(0,0)}catch(e){}
  var generation=++S.renderId;
  function failed(e){
    if(!e||e.code==='unauthorized')return;
    if(generation!==S.renderId)return;
    main.innerHTML=errorState(e);
    var retry=main.querySelector('[data-retry]');
    if(retry)retry.onclick=function(){route({force:true})};
  }
  try{Promise.resolve(page.render(main)).catch(failed)}catch(e){failed(e)}
}

function applyOverview(d){
  if(!d)return;
  S.alerts=d.alerts?d.alerts.unread:0;
  S.device=d.device;
  updateBell();
  if(d.device&&d.device.status){
    setLive(d.device.status.state,d.device.status.lastSeen?t('last_contact')+': '+rel(d.device.status.lastSeen):t('never'));
  }
}

/**
 * Restores the stored session, confirms it once, and only then paints the shell. A failed
 * check is not an expired token: only a 401 from the server sends the user to pairing.
 */
function boot(){
  S.lang=localStorage.getItem(LS_LANG)||'en';
  S.theme=localStorage.getItem(LS_THEME)||'dark';
  S.ended='';
  if(!Session.token()){showPairing('');return}
  showSplash();
  api('/api/overview',{cache:0,timeout:9000}).then(function(d){
    applyOverview(d);
    renderShell();
    route();
    startLive();
    if(S.heartbeat)clearInterval(S.heartbeat);
    S.heartbeat=setInterval(function(){
      api('/api/overview',{cache:0}).then(applyOverview).catch(function(){});
    },60000);
  }).catch(function(e){
    if(e&&e.code==='unauthorized')return;
    renderShell();
    route();
    setOffline(!!(e&&e.code==='offline'));
  });
}

window.addEventListener('hashchange',function(){route()});
window.addEventListener('online',function(){setOffline(false);route({force:true})});
window.addEventListener('offline',function(){setOffline(true)});

window.FG={S:S,t:t,esc:esc,api:api,icon:icon,fmtMin:fmtMin,fmtNum:fmtNum,dt:dt,rel:rel,dayLabel:dayLabel,
  pill:pill,emptyState:emptyState,errorState:errorState,skeleton:skeleton,bars:bars,toast:toast,confirmDialog:confirmDialog,
  setLive:setLive,updateBell:updateBell,route:route,go:function(id){location.hash='#/'+id},
  token:token,setToken:setToken,Session:Session,renderPairing:showPairing,showPairing:showPairing,
  invalidate:invalidateCache,state:pageState,online:function(){return !isOffline},
  setLang:setLang,setTheme:setTheme,
  onLiveStatus:null,onLiveEvent:null};

if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();
})();
`;
