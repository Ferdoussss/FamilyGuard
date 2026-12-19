export const APP_PAGES_A = String.raw`
(function(){
'use strict';
function P(){return window.FG}
function E(v){return P().esc(v)}
function card(title,inner,hint,extra){
  return '<div class="card"><div class="row" style="justify-content:space-between;align-items:flex-start"><div><h3>'+E(title)+'</h3>'+
    (hint?'<div class="hint">'+E(hint)+'</div>':'')+'</div>'+(extra||'')+'</div><div style="margin-top:14px">'+inner+'</div></div>';
}
function kpi(k,v,m){return '<div class="card kpi"><div class="k">'+E(k)+'</div><div class="v">'+E(v)+'</div><div class="m">'+E(m||'')+'</div></div>'}
function sec(x){return '<h3 class="sec">'+E(x)+'</h3>'}
function row(t,s,end){return '<div class="item"><div class="grow"><div class="t">'+E(t)+'</div>'+(s?'<div class="s">'+E(s)+'</div>':'')+'</div>'+(end||'')+'</div>'}
function badge(text,kind){return '<span class="badge '+(kind||'')+'">'+E(text)+'</span>'}
function empty(title,hint){return P().emptyState(title,hint)}

var PAGES={};

/* ------------------------------------------------------------------ overview */
PAGES.overview={render:function(main){
  var F=P();
  return F.api('/api/overview').then(function(d){
    var st=d.device.status, info=d.info, rep=d.report, week=d.week||[];
    var totalWeek=week.reduce(function(a,b){return a+(b.minutes||0)},0);
    var appsTracked=rep&&rep.usage?rep.usage.length:0;
    var ev24=(d.activity.last24h||[]).reduce(function(a,b){return a+b.count},0);
    var deviceName=(info&&info.model)?info.model:'Paired Android device';
    var bits=[];
    if(info&&info.android)bits.push('Android '+info.android);
    if(info&&info.appVersion)bits.push('app '+info.appVersion);
    if(!bits.length)bits.push(F.t('not_reported'));
    var battery='';
    if(info&&info.battery!==null&&info.battery!==undefined){
      var lvl=Math.max(0,Math.min(100,Number(info.battery)));
      var col=lvl<=15?'var(--danger)':lvl<=35?'var(--warn)':'var(--accent2)';
      battery='<div class="tiny muted">'+E((F.S.lang==='fa'?'باتری':'Battery')+' '+lvl+'%'+(info.charging?' · '+ (F.S.lang==='fa'?'در شارژ':'charging'):''))+
        '</div><div class="barline" style="width:120px"><i style="width:'+lvl+'%;background:'+col+'"></i></div>';
    }
    var top=(rep&&rep.usage)?rep.usage.slice(0,5):[];
    var maxTop=top.length?Math.max.apply(null,top.map(function(a){return a.minutes||0})):1;

    main.innerHTML=
      '<div class="grid g2">'+
        '<div class="card"><div class="row"><div class="avatar" style="width:52px;height:52px;border-radius:16px;font-size:20px">'+
          E((deviceName[0]||'D').toUpperCase())+'</div><div class="grow"><div style="font-size:16px;font-weight:700">'+E(deviceName)+'</div>'+
          '<div class="small muted">'+E(bits.join(' · '))+'</div></div><div>'+F.pill(d.device.paused?'paused':st.state)+'</div></div>'+
          '<div class="divider"></div>'+
          '<div class="grid g2" style="gap:10px"><div><div class="tiny muted">'+E(F.t('last_contact'))+'</div><div class="small">'+E(st.lastSeen?F.rel(st.lastSeen):F.t('never'))+'</div></div>'+
          '<div><div class="tiny muted">'+E(F.t('last_sync'))+'</div><div class="small">'+E(rep?F.dt(rep.receivedAt):F.t('not_reported'))+'</div></div></div>'+
          (battery?'<div style="margin-top:12px">'+battery+'</div>':'')+
          (info&&info.network?'<div class="tiny muted" style="margin-top:8px">'+E((F.S.lang==='fa'?'شبکه':'Network')+': '+info.network)+'</div>':'')+
          '</div>'+
        '<div class="grid" style="grid-template-columns:1fr 1fr;gap:12px">'+
          kpi(F.t('today'),rep?F.fmtMin(rep.totalMinutes):'—',rep?F.dt(rep.receivedAt):F.t('no_data'))+
          kpi(F.t('week'),totalWeek?F.fmtMin(totalWeek):'—',week.length?(week.length===1?'1 '+(F.S.lang==='fa'?'روز':'day'):week.length+' '+F.t('days')):F.t('no_data'))+
          kpi(F.t('nav_apps'),appsTracked||'—',rep?F.t('today'):F.t('no_data'))+
          kpi(F.S.lang==='fa'?'رویدادها (۲۴ ساعت)':'Events (24h)',ev24,F.t('nav_activity'))+
        '</div>'+
      '</div>'+
      '<div class="grid g2" style="margin-top:16px">'+
        card(F.t('week'),week.length?F.bars(week.map(function(w){return {date:w.date,label:w.date,short:F.dayLabel(w.date),minutes:w.minutes}}),{label:'weekly screen time'}):empty(F.t('no_data'),F.S.lang==='fa'?'نمودار از اولین گزارش گوشی پر می‌شود.':'The chart fills in from the phone\'s next report.'),'')+
        card(F.t('nav_apps'),top.length?('<div class="list">'+top.map(function(a){
          return '<div style="padding:8px 0"><div class="row" style="justify-content:space-between"><div class="small">'+E(a.label||a.packageName)+'</div><div class="small mono">'+E(F.fmtMin(a.minutes))+'</div></div>'+
            '<div class="barline"><i style="width:'+Math.round((a.minutes/maxTop)*100)+'%"></i></div></div>'}).join('')+'</div>'):empty(F.t('no_data'),''),'',rep?'<a class="btn ghost sm" href="#/apps">'+E(F.t('nav_apps'))+'</a>':'')+
      '</div>'+
      '<div class="grid g2" style="margin-top:16px">'+
        card(F.t('nav_activity'),'<div id="ovActivity">'+F.skeleton()+'</div>','', '<a class="btn ghost sm" href="#/activity">'+E(F.t('all'))+'</a>')+
        card(F.t('nav_alerts'),(d.alerts.recent&&d.alerts.recent.length)?('<div class="list">'+d.alerts.recent.map(function(a){
          return row(a.title,F.dt(a.at),a.readAt?'':badge('new','info'))}).join('')+'</div>'):empty(F.t('empty'),F.S.lang==='fa'?'هشدارها از رویدادهای واقعی ساخته می‌شوند.':'Alerts are created from real device events.'),'', '<a class="btn ghost sm" href="#/alerts">'+E(F.t('all'))+'</a>')+
      '</div>';

    F.api('/api/events?limit=5').then(function(ev){
      var box=document.getElementById('ovActivity');if(!box)return;
      var items=(ev.events||[]);
      box.innerHTML=items.length?('<div class="list">'+items.map(function(e){
        var p=e.payload||{};
        var title=p.sender||p.name||p.title||p.app||p.pkg||e.type;
        var sub=(p.text||p.bigText||'').slice(0,90);
        return row(title,sub?sub+' · '+F.rel(e.ts):F.rel(e.ts))}).join('')+'</div>'):empty(F.t('no_data'),'');
    }).catch(function(){});

    F.onLiveStatus=function(s){
      var el=document.querySelector('#main .card .row .pill');
      if(el)el.outerHTML=F.pill(s.paused?'paused':s.state);
    };
    var t=null;
    F.onLiveEvent=function(){
      if(F.S.route!=='overview')return;
      if(t)return;
      t=setTimeout(function(){t=null;if(document.visibilityState==='visible')PAGES.overview.render(main)},4000);
    };
  });
}};

/* ------------------------------------------------------------------- devices */
PAGES.devices={render:function(main){
  var F=P();
  return Promise.all([F.api('/api/overview'),F.api('/api/device/info')]).then(function(res){
    var d=res[0], info=d.info||{};
    var st=d.device.status;
    var rows=[
      [F.S.lang==='fa'?'شناسه دستگاه':'Device ID', d.device.id],
      [F.S.lang==='fa'?'مدل':'Model', info.model||F.t('not_reported')],
      [F.S.lang==='fa'?'نسخه اندروید':'Android version', info.android||F.t('not_reported')],
      [F.S.lang==='fa'?'نسخه برنامه':'App version', info.appVersion||F.t('not_reported')],
      [F.S.lang==='fa'?'باتری':'Battery', (info.battery!==null&&info.battery!==undefined)?(info.battery+'%'+(info.charging?' · charging':'')):F.t('not_reported')],
      [F.S.lang==='fa'?'شبکه':'Network', info.network||F.t('not_reported')],
      [F.t('last_contact'), st.lastSeen?F.dt(st.lastSeen):F.t('never')],
      [F.S.lang==='fa'?'وضعیت':'Status', F.t(st.state==='never'?'never':st.state)],
      [F.S.lang==='fa'?'دسته‌های فعال':'Active categories', (d.device.categories&&d.device.categories.length)?d.device.categories.join(', '):F.t('none')],
      [F.S.lang==='fa'?'جفت‌شدن':'Paired at', d.device.pairedAt?F.dt(d.device.pairedAt):F.t('not_reported')]
    ];
    main.innerHTML=
      '<div class="grid g2">'+
        card(F.S.lang==='fa'?'مشخصات دستگاه':'Device details',
          '<table class="tb"><tbody>'+rows.map(function(r){
            return '<tr><th style="width:45%">'+E(r[0])+'</th><td class="mono small">'+E(r[1])+'</td></tr>'}).join('')+'</tbody></table>','')+
        card(F.S.lang==='fa'?'دسترسی‌ها':'Permissions and services',
          '<div class="help">'+E(F.S.lang==='fa'
            ?'این برنامه فقط دسته‌هایی را گزارش می‌کند که کاربر گوشی روشن کرده است. وضعیت دقیق مجوزهای اندروید از راه دور قابل خواندن نیست؛ اگر دسته‌ای «روشن» گزارش شده باشد، مجوز آن هم داده شده است.'
            :'The app reports only the categories the phone user switched on. Exact Android permission state cannot be read remotely; a category reported as on means its permission was granted.')+'</div>'+
          '<div class="list" style="margin-top:12px">'+
            ['notifications','calls','sms'].map(function(c){
              var on=(d.device.categories||[]).indexOf(c)>=0;
              return row(c, on?F.t('on'):F.t('off'), badge(on?F.t('on'):F.t('off'), on?'ok':''))}).join('')+
          '</div>'+
          '<div class="divider"></div><div class="tiny muted">'+E((F.S.lang==='fa'?'گزارش‌شده در ':'Reported ')+(d.device.categoriesAt?F.dt(d.device.categoriesAt):F.t('not_reported')))+'</div>',
          '')+
      '</div>'+
      sec(F.S.lang==='fa'?'مدیریت':'Management')+
      '<div class="card"><div class="row wrap" style="gap:10px">'+
        '<button class="btn" id="syncBtn">'+E(F.S.lang==='fa'?'درخواست همگام‌سازی':'Request synchronization')+'</button>'+
        (d.device.paused
          ? '<button class="btn ok" id="pauseBtn">'+E(F.S.lang==='fa'?'ادامه جمع‌آوری':'Resume collection')+'</button>'
          : '<button class="btn ghost" id="pauseBtn">'+E(F.S.lang==='fa'?'توقف جمع‌آوری':'Pause collection')+'</button>')+
        '<button class="btn ghost" id="reloadBtn">'+E(F.t('refresh'))+'</button>'+
        '<button class="btn danger" id="disconnectBtn">'+E(F.S.lang==='fa'?'قطع اتصال دستگاه':'Disconnect device')+'</button>'+
      '</div><p class="tiny muted" style="margin:12px 0 0">'+E(F.S.lang==='fa'
        ?'همگام‌سازی در بررسی بعدی برنامه روی گوشی اجرا می‌شود (حداکثر ۳۰ دقیقه یا با باز کردن برنامه). «توقف جمع‌آوری» فقط آپلود تازه را متوقف می‌کند و تاریخچه می‌ماند. «قطع اتصال» رکورد دستگاه را حذف می‌کند و همه رویدادهای ذخیره‌شده آن نیز پاک می‌شوند.'
        :'A sync request runs at the phone\'s next check, up to 30 minutes, or immediately when the app is opened. Pause stops new uploads and keeps the history. Disconnect removes the device record, and every stored event goes with it.')+'</p></div>';

    document.getElementById('reloadBtn').onclick=function(){PAGES.devices.render(main)};
    document.getElementById('syncBtn').onclick=function(){
      var b=this;b.disabled=true;
      F.api('/api/device/sync',{method:'POST',body:{}}).then(function(){
        F.toast(F.S.lang==='fa'?'درخواست همگام‌سازی ثبت شد.':'Sync requested.','ok');
        b.disabled=false;
      }).catch(function(e){F.toast(e.message,'bad');b.disabled=false});
    };
    document.getElementById('pauseBtn').onclick=function(){
      var b=this;b.disabled=true;
      F.api('/api/events/pause',{method:'POST',body:{paused:!d.device.paused}}).then(function(){
        F.toast(d.device.paused?(F.S.lang==='fa'?'جمع‌آوری ادامه یافت.':'Collection resumed.'):(F.S.lang==='fa'?'جمع‌آوری متوقف شد.':'Collection paused.'),'ok');
        PAGES.devices.render(main);
      }).catch(function(e){F.toast(e.message,'bad');b.disabled=false});
    };
    document.getElementById('disconnectBtn').onclick=function(){
      F.confirmDialog(F.S.lang==='fa'?'قطع اتصال و حذف تاریخچه؟':'Disconnect and delete the history?',
        F.S.lang==='fa'
          ?'این کار اتصال را قطع می‌کند و همه رویدادهای ذخیره‌شده این دستگاه را برای همیشه حذف می‌کند. اگر فقط می‌خواهید آپلود متوقف شود، «توقف جمع‌آوری» را بزنید. برای اتصال دوباره باید از گوشی کد بگیرید.'
          :'This removes the pairing and permanently deletes every stored event for this device. If you only want to stop new uploads, use Pause collection instead. Pairing again needs a new code from the phone.',
        F.S.lang==='fa'?'قطع اتصال و حذف':'Disconnect and delete',true).then(function(ok){
        if(!ok)return;
        fetch('/api/pair',{method:'DELETE',headers:{Authorization:'Bearer '+F.token()}}).then(function(r){
          if(r.ok){F.setToken('');F.renderPairing()}
          else F.toast('Could not disconnect.','bad');
        }).catch(function(e){F.toast(e.message,'bad')});
      });
    };
  });
}};

/* --------------------------------------------------------------- screen-time */
PAGES['screen-time']={render:function(main){
  var F=P();
  var days=F.state('days')||7;
  function load(){
    main.innerHTML=F.skeleton();
    return Promise.all([F.api('/api/usage/history?days='+days),F.api('/api/controls/screen-time').catch(function(){return {limit:null}})]).then(function(res){
      var h=res[0], limit=res[1]&&res[1].limit?res[1].limit:null;
      var list=h.days||[];
      var total=list.reduce(function(a,b){return a+b.minutes},0);
      var best=list.slice().sort(function(a,b){return b.minutes-a.minutes})[0];
      main.innerHTML=
        '<div class="row wrap" style="justify-content:space-between;margin-bottom:14px"><div class="tabs" id="rangeTabs">'+
          [7,30,90].map(function(n){return '<button class="tab '+(n===days?'on':'')+'" data-d="'+n+'">'+n+' '+F.t('days')+'</button>'}).join('')+
        '</div><div class="row"><button class="btn ghost sm" id="csvBtn">'+E(F.t('export'))+'</button><button class="btn ghost sm" id="printBtn">'+E(F.t('print'))+'</button></div></div>'+
        '<div class="grid g3">'+
          kpi(F.t('today'),list.length?F.fmtMin(list[list.length-1].minutes):'—','')+
          kpi(F.S.lang==='fa'?'میانگین روزانه':'Daily average',list.length?F.fmtMin(Math.round(total/list.length)):'—',list.length+' '+F.t('days'))+
          kpi(F.S.lang==='fa'?'بیشترین روز':'Busiest day',best?F.fmtMin(best.minutes):'—',best?best.date:'')+
        '</div>'+
        '<div style="margin-top:16px">'+card(F.S.lang==='fa'?'روند':'Trend',list.length?F.bars(list.map(function(d){return {date:d.date,label:d.date,short:F.dayLabel(d.date),minutes:d.minutes}}),{label:'screen time',h:180}):empty(F.t('no_data'),F.S.lang==='fa'?'تاریخچه از زمان فعال شدن این نسخه جمع می‌شود.':'History accumulates from the moment this version started recording.'),'')+'</div>'+
        '<div style="margin-top:16px">'+card(F.t('nav_time'),list.length?('<table class="tb"><thead><tr><th>'+E(F.S.lang==='fa'?'روز':'Day')+'</th><th>'+E(F.S.lang==='fa'?'مدت':'Duration')+'</th><th>'+E(F.S.lang==='fa'?'بیشترین برنامه':'Top app')+'</th></tr></thead><tbody>'+
          list.slice().reverse().map(function(d){
            var top=(d.top&&d.top[0])?d.top[0].label+' · '+F.fmtMin(d.top[0].minutes):'—';
            return '<tr><td>'+E(d.date)+'</td><td class="mono">'+E(F.fmtMin(d.minutes))+'</td><td class="small muted">'+E(top)+'</td></tr>'}).join('')+'</tbody></table>'):empty(F.t('no_data'),''),'')+'</div>'+
        '<div style="margin-top:16px">'+card(F.S.lang==='fa'?'محدودیت روزانه':'Daily limit',
          '<div class="row wrap" style="gap:10px"><div style="flex:1;min-width:180px"><label class="f" for="lim">'+E(F.S.lang==='fa'?'دقیقه در روز':'Minutes per day')+'</label>'+
          '<input class="input" id="lim" type="number" min="1" max="1440" value="'+(limit&&limit.dailyLimitMinutes?limit.dailyLimitMinutes:'')+'" placeholder="120"></div>'+
          '<button class="btn" id="saveLim" style="align-self:flex-end">'+E(F.t('save'))+'</button></div>'+
          '<div style="margin-top:12px">'+badge(F.t('cfg_only'),'warn')+'</div>'+
          '<p class="tiny muted" style="margin-top:8px">'+E(F.S.lang==='fa'
            ?'این مقدار فقط در سرور ذخیره می‌شود. نسخه ۲.۰.۰ برنامه اندروید آن را اجرا نمی‌کند، بنابراین به‌عنوان «فعال» نمایش داده نمی‌شود.'
            :'This value is stored on the server only. The 2.0.0 Android app does not enforce it, so it is never shown as active.')+'</p>','')+'</div>';

      document.getElementById('rangeTabs').onclick=function(e){
        var b=e.target.closest('[data-d]');if(!b)return;days=Number(b.getAttribute('data-d'));F.state('days',days);load();
      };
      document.getElementById('printBtn').onclick=function(){window.print()};
      document.getElementById('csvBtn').onclick=function(){
        var rows=[['date','minutes']].concat(list.map(function(d){return [d.date,d.minutes]}));
        var csv=rows.map(function(r){return r.join(',')}).join('\n');
        var a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));
        a.download='familyguard-screen-time.csv';a.click();
      };
      document.getElementById('saveLim').onclick=function(){
        var v=Number(document.getElementById('lim').value);
        if(!Number.isInteger(v)||v<1||v>1440){F.toast(F.S.lang==='fa'?'عدد بین ۱ تا ۱۴۴۰ لازم است.':'Enter a whole number from 1 to 1440.','bad');return}
        F.api('/api/controls/screen-time',{method:'POST',body:{dailyLimitMinutes:v,timezone:'UTC'}})
          .then(function(){F.toast(F.S.lang==='fa'?'ذخیره شد.':'Saved.','ok');load()})
          .catch(function(e){F.toast(e.message,'bad')});
      };
    });
  }
  return load();
}};

/* ---------------------------------------------------------------------- apps */
PAGES.apps={render:function(main){
  var F=P();
  return F.api('/api/apps?days=30').then(function(d){
    var apps=d.apps||[];
    var total=apps.reduce(function(a,b){return a+b.minutes},0);
    var src=d.source==='history'?(F.S.lang==='fa'?'۳۰ روز اخیر':'last 30 days'):d.source==='latest-report'?(F.S.lang==='fa'?'آخرین گزارش':'latest report only'):F.t('no_data');
    main.innerHTML=
      '<div class="row wrap" style="justify-content:space-between;margin-bottom:14px"><div class="small muted">'+E((F.S.lang==='fa'?'منبع: ':'Source: ')+src)+'</div>'+
      '<input class="input" id="appSearch" placeholder="'+E(F.t('search_ph'))+'" style="max-width:280px"></div>'+
      '<div class="grid g3">'+kpi(F.t('nav_apps'),apps.length,'')+kpi(F.S.lang==='fa'?'مجموع زمان':'Total time',total?F.fmtMin(total):'—','')+
      kpi(F.S.lang==='fa'?'برترین برنامه':'Top app',apps.length?apps[0].label:'—',apps.length?F.fmtMin(apps[0].minutes):'')+'</div>'+
      '<div style="margin-top:16px">'+
      (apps.length?card(F.S.lang==='fa'?'استفاده برنامه‌ها':'Application usage','<table class="tb"><thead><tr><th>'+E(F.S.lang==='fa'?'برنامه':'App')+'</th><th>'+E(F.S.lang==='fa'?'بسته':'Package')+'</th><th>'+E(F.S.lang==='fa'?'مدت':'Time')+'</th><th>'+E(F.S.lang==='fa'?'آخرین روز':'Last day')+'</th></tr></thead><tbody id="appRows">'+
        apps.map(function(a){
          return '<tr data-name="'+E((a.label+' '+a.packageName).toLowerCase())+'"><td>'+E(a.label)+'</td><td class="small muted mono">'+E(a.packageName)+'</td>'+
            '<td class="mono">'+E(F.fmtMin(a.minutes))+'</td><td class="small muted">'+E(a.lastDay||'—')+'</td></tr>'}).join('')+'</tbody></table>',
        d.source==='latest-report'?F.S.lang==='fa'?'فقط گزارش اخیر در دسترس است؛ تاریخچه با گزارش‌های بعدی ساخته می‌شود.':'Only the latest report exists so far; history builds with later reports.':'')
      :card(F.t('no_data'),empty(F.t('no_data'),F.S.lang==='fa'?'برنامه‌ها زمانی نمایش داده می‌شوند که گوشی استفاده را گزارش کند.':'Apps appear once the phone reports usage.'),''))+
      '</div>'+
      '<div class="notice" style="margin-top:16px">'+E(F.S.lang==='fa'
        ?'این فهرست شامل برنامه‌هایی است که گوشی استفاده‌شان را گزارش کرده است، نه فهرست کامل برنامه‌های نصب‌شده. FamilyGuard فهرست کامل برنامه‌ها را جمع‌آوری نمی‌کند.'
        :'This list contains apps the phone reported usage for, not a full installed-app inventory. FamilyGuard does not collect a complete app list.')+'</div>';

    var search=document.getElementById('appSearch');
    search.oninput=function(){
      var q=search.value.trim().toLowerCase();
      document.querySelectorAll('#appRows tr').forEach(function(tr){
        tr.style.display=!q||tr.getAttribute('data-name').indexOf(q)>=0?'':'none';
      });
    };
  });
}};

/* ---------------------------------------------------------------- categories */
PAGES.categories={render:function(main){
  var F=P();
  var LABELS={notifications:'Notifications',calls:'Call log',sms:'SMS messages'};
  var INFO=[
    {id:'screen-time',title:'Screen-time reports',note:F.S.lang==='fa'?'از گزارش دوره‌ای گوشی خوانده می‌شود.':'Collected from the periodic usage report.'},
    {id:'app-usage',title:'App usage',note:F.S.lang==='fa'?'همراه همان گزارش.':'Collected with the same report.'},
    {id:'device-health',title:'Device health',note:F.S.lang==='fa'?'مدل، نسخه اندروید، باتری و شبکه — اگر برنامه گزارش کند.':'Model, Android version, battery and network, when the app reports them.'},
    {id:'location',title:'Location sharing',note:F.S.lang==='fa'?'برنامه موقعیت را جمع نمی‌کند.':'The app does not collect location.'}
  ];
  return Promise.all([F.api('/api/config/requests'),F.api('/api/audit?limit=25')]).then(function(res){
    var d=res[0], audit=res[1].entries||[];
    var on={};(d.categories||[]).forEach(function(c){on[c]=true});
    var pending={};(d.pending||[]).forEach(function(p){pending[p.category]=p});
    main.innerHTML=
      '<div class="help" style="margin-bottom:16px">'+E(F.S.lang==='fa'
        ?'گوشی تصمیم می‌گیرد. درخواست از این‌جا تا زمانی که کسی روی گوشی «اجازه» را نزند فعال نمی‌شود. خاموش کردن یک دسته فوراً اعمال می‌شود.'
        :'The phone decides. A request from here waits until someone on the phone taps Allow; nothing is switched on remotely. Turning a category off takes effect immediately.')+'</div>'+
      '<div class="grid g3">'+(d.supported||[]).map(function(c){
        var isOn=!!on[c], p=pending[c];
        var statusText=p?(F.S.lang==='fa'?'در انتظار تأیید گوشی':'waiting for the phone'):(isOn?F.t('on'):F.t('off'));
        var action=p?('<button class="btn ghost sm" data-withdraw="'+E(p.id)+'">'+E(F.t('withdraw'))+'</button>')
          :(isOn?badge(F.t('on'),'ok'):('<button class="btn sm" data-request="'+E(c)+'">'+E(F.t('request'))+'</button>'));
        return '<div class="card"><div class="row" style="justify-content:space-between"><h3>'+E(LABELS[c]||c)+'</h3>'+
          badge(statusText,p?'warn':(isOn?'ok':''))+'</div>'+
          '<div class="tiny muted" style="margin-top:8px">'+E((F.S.lang==='fa'?'آخرین گزارش: ':'Last reported: ')+(d.categoriesReportedAt?F.dt(d.categoriesReportedAt):F.t('not_reported')))+'</div>'+
          '<div class="row" style="margin-top:14px">'+action+'</div></div>';
      }).join('')+'</div>'+
      sec(F.S.lang==='fa'?'دسته‌های فقط‌خواندنی':'Information-only categories')+
      '<div class="grid g2">'+INFO.map(function(i){
        return '<div class="card flat"><div class="row" style="justify-content:space-between"><h3>'+E(i.title)+'</h3>'+badge(i.id==='location'?'not collected':'reported','')+'</div>'+
          '<div class="hint" style="margin-top:6px">'+E(i.note)+'</div></div>'}).join('')+'</div>'+
      sec(F.t('audit'))+
      card(F.S.lang==='fa'?'تغییرات تنظیمات':'Configuration changes',
        audit.length?('<div class="list">'+audit.map(function(a){
          return row((a.actor==='parent'?'Parent · ':'Phone · ')+a.action+(a.detail?' · '+a.detail:''),F.dt(a.at))}).join('')+'</div>')
        :empty(F.t('empty'),''),'');

    main.onclick=function(e){
      var r=e.target.closest('[data-request]'),w=e.target.closest('[data-withdraw]');
      if(r){
        r.disabled=true;
        F.api('/api/config/request',{method:'POST',body:{category:r.getAttribute('data-request')}})
          .then(function(){F.toast(F.S.lang==='fa'?'درخواست ارسال شد.':'Request sent.','ok');PAGES.categories.render(main)})
          .catch(function(err){F.toast(err.message,'bad');r.disabled=false});
      }
      if(w){
        w.disabled=true;
        F.api('/api/config/withdraw',{method:'POST',body:{id:w.getAttribute('data-withdraw')}})
          .then(function(){F.toast(F.S.lang==='fa'?'درخواست لغو شد.':'Request withdrawn.','ok');PAGES.categories.render(main)})
          .catch(function(err){F.toast(err.message,'bad');w.disabled=false});
      }
    };
  });
}};

window.FG_PAGES=Object.assign(window.FG_PAGES||{},PAGES);
})();
`;
