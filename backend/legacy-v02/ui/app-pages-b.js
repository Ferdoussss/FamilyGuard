export const APP_PAGES_B = String.raw`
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

/* ------------------------------------------------------------------ location */
PAGES.location={render:function(main){
  var F=P();
  main.innerHTML=
    '<div class="card"><div class="gate"><span class="big">◎</span>'+
    '<div style="font-size:16px;font-weight:700">'+E(F.S.lang==='fa'?'موقعیت مکانی جمع‌آوری نمی‌شود':'Location is not collected')+'</div>'+
    '<p class="muted small" style="max-width:520px">'+E(F.S.lang==='fa'
      ?'نسخه ۲.۰.۰ برنامه FamilyGuard مجوز موقعیت را درخواست نمی‌کند و هیچ نقطه‌ای به سرور نمی‌فرستد. به همین دلیل این صفحه نقشه یا «آخرین موقعیت» نشان نمی‌دهد؛ نمایش هر چیزی این‌جا ساختگی می‌بود.'
      :'FamilyGuard does not request location permission and sends no coordinates to the server. This page therefore shows no map and no "last known location" — anything shown here would be invented.')+'</p>'+
    '</div></div>'+
    sec(F.S.lang==='fa'?'اگر این قابلیت لازم است':'If you need this later')+
    '<div class="grid g2">'+
      card(F.S.lang==='fa'?'چه چیزی لازم است':'What it would take',
        '<div class="list">'+[
          F.S.lang==='fa'?'درخواست مجوز موقعیت در گوشی، با توضیح شفاف':'A location permission request on the phone, explained in plain language',
          F.S.lang==='fa'?'نمایش مداوم «اشتراک موقعیت روشن است»':'A persistent "location sharing is on" indicator',
          F.S.lang==='fa'?'آپلود دوره‌ای مختصات با تایم‌استمپ':'Periodic coordinate upload with timestamps',
          F.S.lang==='fa'?'ذخیره‌سازی و حذف تاریخچه موقعیت':'Stored location history with deletion controls'
        ].map(function(x){return '<div class="item"><div class="t" style="font-weight:500">'+E(x)+'</div></div>'}).join('')+'</div>','')+
      card(F.S.lang==='fa'?'آنچه سرور از قبل دارد':'What the server already has',
        '<p class="small muted">'+E(F.S.lang==='fa'
          ?'جدول‌های ژئوفنس و هشدارهای ورود/خروج در سرور وجود دارند، اما بدون داده موقعیت از گوشی، چیزی برای محاسبه نیست. هیچ هشدار ساختگی ساخته نمی‌شود.'
          :'Geofence and entry/exit tables exist on the server, but without coordinates from the phone there is nothing to evaluate. No synthetic alerts are created.')+'</p>'+
        '<div style="margin-top:10px">'+badge(F.S.lang==='fa'?'بدون داده':'no data','warn')+'</div>','')+
    '</div>';
}};

/* ------------------------------------------------------------------ activity */
PAGES.activity={render:function(main){
  var F=P();
  var filter=F.state('filter')||'', q=F.state('q')||'', offset=F.state('offset')||0, limit=50, total=0;
  // Query fragments, not raw types: the API filters login alerts with login=1.
  var TABS=[['','all'],['type=notification','notifications'],['type=sms','SMS'],['type=call','calls'],['login=1','login alerts']];
  function load(){
    main.innerHTML=F.skeleton();
    var qs='?limit='+limit+'&offset='+offset+(filter?'&'+filter:'')+(q?'&q='+encodeURIComponent(q):'');
    return F.api('/api/events'+qs).then(function(d){
      total=Number(d.total)||0;
      var evs=d.events||[];
      main.innerHTML=
        '<div class="row wrap" style="justify-content:space-between;margin-bottom:12px">'+
          '<div class="tabs" id="tabs">'+TABS.map(function(tb){
            return '<button class="tab '+(tb[0]===filter?'on':'')+'" data-f="'+E(tb[0])+'">'+E(tb[1]==='all'?F.t('all'):tb[1])+'</button>'}).join('')+'</div>'+
          '<div class="row"><input class="input" id="q" maxlength="120" placeholder="'+E(F.t('search_ph'))+'" style="max-width:260px" value="'+E(q)+'">'+
          '<button class="btn ghost sm" id="goBtn">'+E(F.t('search'))+'</button></div>'+
        '</div>'+
        (evs.length?('<div class="card" style="padding:6px 18px"><div class="list">'+evs.map(function(e){
          var p=e.payload||{};
          var title=p.sender||p.name||p.title||p.app||p.pkg||e.type;
          var sub=(p.text||p.bigText||'').slice(0,110);
          var tag=e.removedAt?badge(F.S.lang==='fa'?'حذف‌شده از گوشی':'deleted from phone','bad'):'';
          return '<div class="item" data-ev="'+E(e.ts)+'" style="cursor:pointer;align-items:flex-start"><div class="grow"><div class="t">'+E(title)+' '+tag+'</div>'+
            (sub?'<div class="s">'+E(sub)+'</div>':'')+
            '<div class="s tiny" style="margin-top:4px">'+E(e.type)+' · '+E(F.dt(e.ts))+'</div>'+
            '<pre class="tiny mono" data-details hidden style="white-space:pre-wrap;background:var(--bg2);padding:10px;border-radius:10px;margin-top:8px">'+E(JSON.stringify(p,null,1))+'</pre>'+
            '</div><div class="end tiny muted">'+E(F.rel(e.ts))+'</div></div>';
        }).join('')+'</div></div>'):card(F.t('no_data'),empty(F.t('no_data'),F.S.lang==='fa'?'با تغییر فیلترها یا پس از اولین گزارش دوباره امتحان کنید.':'Try another filter, or wait for the first report.'),''))+
        '<div class="row" style="justify-content:space-between;margin-top:14px"><div class="small muted">'+E(F.S.lang==='fa'?'مجموع: ':'Total: ')+E(total)+'</div>'+
        '<div class="row"><button class="btn ghost sm" id="newer" '+(offset<=0?'disabled':'')+'>'+E(F.S.lang==='fa'?'جدیدتر':'Newer')+'</button>'+
        '<button class="btn ghost sm" id="older" '+((offset+limit>=total)?'disabled':'')+'>'+E(F.S.lang==='fa'?'قدیمی‌تر':'Older')+'</button></div></div>'+
        '<div class="help" style="margin-top:16px">'+E(F.S.lang==='fa'
          ?'متن پیام‌ها فقط برای دسته‌هایی ذخیره می‌شود که روی گوشی روشن شده‌اند. کدهای یک‌بارمصرف پیش از ذخیره حذف می‌شوند.'
          :'Message text is stored only for categories switched on at the phone. One-time codes are replaced before storage.')+'</div>';

      document.getElementById('tabs').onclick=function(e){
        var b=e.target.closest('[data-f]');if(!b)return;filter=b.getAttribute('data-f');offset=0;F.state('filter',filter);F.state('offset',0);load();
      };
      document.getElementById('goBtn').onclick=function(){q=document.getElementById('q').value.trim();offset=0;load()};
      document.getElementById('q').addEventListener('keydown',function(e){if(e.key==='Enter'){q=this.value.trim();offset=0;load()}});
      document.getElementById('older').onclick=function(){offset+=limit;load()};
      document.getElementById('newer').onclick=function(){offset=Math.max(0,offset-limit);load()};
      main.querySelectorAll('[data-ev]').forEach(function(el){
        el.onclick=function(){
          var d=el.querySelector('[data-details]');if(d)d.hidden=!d.hidden;
        };
      });
    }).catch(function(err){
      if(String(err.message)==='unauthorized')return;
      main.innerHTML='<div class="card"><h3>'+E(F.S.lang==='fa'?'این فهرست بارگذاری نشد':'This list did not load')+'</h3>'+
        '<p class="muted small">'+E(err.message)+'</p>'+
        '<button class="btn ghost sm" id="retry">'+E(F.t('retry'))+'</button></div>';
      document.getElementById('retry').onclick=load;
    });
  }
  return load();
}};

/* ------------------------------------------------------------ communications */
PAGES.communications={render:function(main){
  var F=P();
  var revealed=false, current=null;
  function gate(){
    main.innerHTML='<div class="card"><div class="gate"><span class="big">✉</span>'+
      '<div style="font-size:16px;font-weight:700">'+E(F.S.lang==='fa'?'گزارش‌های ارتباطی محافظت‌شده':'Protected communication reports')+'</div>'+
      '<p class="muted small" style="max-width:520px">'+E(F.S.lang==='fa'
        ?'این بخش متن پیام‌ها و نام فرستنده را نشان می‌دهد. فقط برای دسته‌هایی پر می‌شود که روی گوشی روشن شده باشند، و هیچ‌گاه در نمای کلی نمایش داده نمی‌شود.'
        :'This section shows message text and sender names. It only contains data for categories switched on at the phone, and is never shown on the overview.')+'</p>'+
      '<button class="btn" id="reveal">'+E(F.S.lang==='fa'?'نمایش گزارش‌ها':'Show reports')+'</button></div></div>';
    document.getElementById('reveal').onclick=function(){revealed=true;list()};
  }
  function list(){
    main.innerHTML=F.skeleton();
    return F.api('/api/conversations').then(function(d){
      var conv=d.conversations||[];
      main.innerHTML=
        '<div class="row" style="justify-content:space-between;margin-bottom:12px"><div class="small muted">'+E(conv.length+' '+(F.S.lang==='fa'?'گفتگو':'conversations'))+'</div>'+
        '<div class="row"><button class="btn ghost sm" id="hide">'+E(F.t('close'))+'</button></div></div>'+
        (conv.length?('<div class="card" style="padding:6px 18px"><div class="list">'+conv.map(function(c,i){
          var rem=c.removed?badge(c.removed+' '+(F.S.lang==='fa'?'حذف‌شده':'deleted'),'bad'):'';
          return '<div class="item" data-i="'+i+'" style="cursor:pointer"><div class="grow"><div class="t">'+E(c.contact)+' '+rem+'</div>'+
            '<div class="s">'+E((c.lastText||'').slice(0,90))+'</div>'+
            '<div class="s tiny" style="margin-top:3px">'+E((c.app||c.pkg||'SMS')+' · '+c.messages+' '+(F.S.lang==='fa'?'پیام':'messages'))+'</div></div>'+
            '<div class="end tiny muted">'+E(F.rel(c.lastAt))+'</div></div>';
        }).join('')+'</div></div>'):card(F.t('no_data'),empty(F.t('no_data'),F.S.lang==='fa'?'پیام‌ها زمانی نمایش داده می‌شوند که دسته پیام روی گوشی روشن باشد.':'Messages appear when a message category is on at the phone.'),''))+
        '<div class="help" style="margin-top:16px">'+E(F.S.lang==='fa'
          ?'کدهای یک‌بارمصرف و رمزها پیش از ذخیره حذف می‌شوند. حذف کامل داده‌ها از بخش «مرکز امنیت» انجام می‌شود.'
          :'One-time codes and passwords are replaced before storage. To delete stored data, use the Security Center.')+'</div>';

      document.getElementById('hide').onclick=gate;
      main.querySelectorAll('[data-i]').forEach(function(el){
        el.onclick=function(){thread(conv[Number(el.getAttribute('data-i'))])};
      });
    });
  }
  function thread(c){
    main.innerHTML=F.skeleton();
    var qs='?pkg='+encodeURIComponent(c.pkg||'')+'&contact='+encodeURIComponent(c.contact)+'&limit=100&offset=0';
    return F.api('/api/conversations'+qs).then(function(d){
      var msgs=d.messages||[];
      main.innerHTML=
        '<div class="row" style="justify-content:space-between;margin-bottom:12px"><button class="btn ghost sm" id="back">← '+E(F.S.lang==='fa'?'بازگشت':'Back')+'</button>'+
        '<div class="small muted">'+E(c.contact)+'</div></div>'+
        '<div class="card"><div class="list">'+(msgs.length?msgs.map(function(m){
          var out=m.outgoing?' · '+(F.S.lang==='fa'?'ارسال':'sent'):'';
          return '<div class="item" style="align-items:flex-start"><div class="grow"><div class="t">'+E((m.text||'').slice(0,400))+'</div>'+
            '<div class="s tiny">'+E(F.dt(m.ts)+out)+'</div>'+
            (m.removedAt?'<div class="tiny" style="color:var(--danger);margin-top:4px">'+E(F.S.lang==='fa'?'از گوشی حذف شده — متن حفظ شده است':'deleted from the phone — text preserved')+'</div>':'')+
            '</div><div class="end tiny muted">'+E(F.rel(m.ts))+'</div></div>';
        }).join(''):empty(F.t('no_data'),''))+'</div></div>';
      document.getElementById('back').onclick=list;
    });
  }
  if(!revealed)gate();else list();
}};

/* -------------------------------------------------------------------- alerts */
PAGES.alerts={render:function(main){
  var F=P();
  return F.api('/api/alerts').then(function(d){
    var list=d.alerts||[];
    var unread=list.filter(function(a){return !a.readAt}).length;
    F.S.alerts=unread;F.updateBell();
    var sev={device_offline:'warn',low_battery:'warn',sync_failure:'bad',permission_revoked:'bad'};
    main.innerHTML=
      '<div class="row" style="justify-content:space-between;margin-bottom:14px"><div class="small muted">'+E(unread+' '+(F.S.lang==='fa'?'خوانده‌نشده':'unread'))+'</div>'+
      '<button class="btn ghost sm" id="allRead" '+(unread?'':'disabled')+'>'+E(F.S.lang==='fa'?'همه خوانده شد':'Mark all read')+'</button></div>'+
      (list.length?('<div class="card" style="padding:6px 18px"><div class="list">'+list.map(function(a){
        return '<div class="item"><div class="grow"><div class="t">'+(!a.readAt?'<span style="display:inline-block;width:7px;height:7px;border-radius:50%;background:var(--accent);margin-inline-end:8px"></span>':'')+E(a.title)+'</div>'+
          '<div class="s">'+E(a.body||'')+'</div><div class="s tiny">'+E(F.dt(a.at))+'</div></div>'+
          '<div class="end">'+badge(a.type.replace(/_/g,' '),sev[a.type]||'')+(a.readAt?'':' <button class="btn ghost sm" data-read="'+E(a.id)+'">'+E(F.S.lang==='fa'?'خواندم':'Read')+'</button>')+'</div></div>';
      }).join('')+'</div></div>'):card(F.t('empty'),empty(F.t('empty'),F.S.lang==='fa'?'هشدارها فقط از رویدادهای واقعی دستگاه ساخته می‌شوند: قطع ارتباط، باتری کم، تغییر تنظیمات.':'Alerts are created only from real device events: lost contact, low battery, configuration changes.'),''))+
      '<div class="help" style="margin-top:16px">'+E(F.S.lang==='fa'
        ?'هر نوع هشدار حداکثر یک‌بار در روز ثبت می‌شود تا اتصال ناپایدار، صفحه را پر نکند.'
        :'Each alert type is recorded at most once a day, so an unstable connection does not flood the page.')+'</div>';

    var all=document.getElementById('allRead');
    if(all)all.onclick=function(){
      F.api('/api/alerts/read',{method:'POST',body:{all:true}}).then(function(){
        F.S.alerts=0;F.updateBell();PAGES.alerts.render(main);
      }).catch(function(e){F.toast(e.message,'bad')});
    };
    main.querySelectorAll('[data-read]').forEach(function(b){
      b.onclick=function(){
        F.api('/api/alerts/read',{method:'POST',body:{id:b.getAttribute('data-read')}}).then(function(){
          PAGES.alerts.render(main);
        }).catch(function(e){F.toast(e.message,'bad')});
      };
    });
  });
}};

/* ------------------------------------------------------------------- reports */
PAGES.reports={render:function(main){
  var F=P();
  var days=F.state('days')||30;
  function load(){
    main.innerHTML=F.skeleton();
    return F.api('/api/usage/history?days='+days).then(function(h){
      var list=h.days||[];
      var total=list.reduce(function(a,b){return a+b.minutes},0);
      var avg=list.length?Math.round(total/list.length):0;
      var peak=list.slice().sort(function(a,b){return b.minutes-a.minutes})[0];
      main.innerHTML=
        '<div class="row wrap" style="justify-content:space-between;margin-bottom:14px">'+
          '<div class="tabs" id="rt">'+[7,30,90].map(function(n){return '<button class="tab '+(n===days?'on':'')+'" data-d="'+n+'">'+n+' '+F.t('days')+'</button>'}).join('')+'</div>'+
          '<div class="row"><button class="btn ghost sm" id="csv">'+E(F.t('export'))+'</button><button class="btn ghost sm" id="pdf">'+E(F.t('print'))+'</button></div>'+
        '</div>'+
        '<div class="grid g4">'+kpi(F.S.lang==='fa'?'مجموع':'Total',total?F.fmtMin(total):'—',days+' '+F.t('days'))+
          kpi(F.S.lang==='fa'?'میانگین':'Average',avg?F.fmtMin(avg):'—','')+
          kpi(F.S.lang==='fa'?'اوج':'Peak',peak?F.fmtMin(peak.minutes):'—',peak?peak.date:'')+
          kpi(F.S.lang==='fa'?'روزهای ثبت‌شده':'Days recorded',list.length,'')+'</div>'+
        '<div style="margin-top:16px">'+card(F.S.lang==='fa'?'روند مصرف':'Usage trend',list.length?F.bars(list.map(function(d){return {date:d.date,label:d.date,short:F.dayLabel(d.date),minutes:d.minutes}}),{label:'trend',h:200}):empty(F.t('no_data'),''),'')+'</div>'+
        '<div style="margin-top:16px">'+card(F.S.lang==='fa'?'جزئیات':'Detail',list.length?('<table class="tb"><thead><tr><th>'+E(F.S.lang==='fa'?'روز':'Day')+'</th><th>'+E(F.S.lang==='fa'?'مدت':'Minutes')+'</th><th>'+E(F.S.lang==='fa'?'برنامه‌ها':'Top apps')+'</th></tr></thead><tbody>'+
          list.slice().reverse().map(function(d){
            return '<tr><td>'+E(d.date)+'</td><td class="mono">'+E(d.minutes)+'</td><td class="small muted">'+E((d.top||[]).slice(0,3).map(function(a){return a.label+' ('+a.minutes+')'}).join(', ')||'—')+'</td></tr>'}).join('')+'</tbody></table>')
          :empty(F.t('no_data'),''),'')+'</div>'+
        '<div class="row wrap" style="justify-content:space-between;margin-top:14px"><div class="tiny muted">'+E((F.S.lang==='fa'?'دوره: ':'Period: ')+days+' '+F.t('days')+' · '+(F.S.lang==='fa'?'منطقه زمانی: ':'Timezone: ')+'UTC')+'</div>'+
        '<div class="tiny muted">'+E((F.S.lang==='fa'?'تازگی داده: ':'Data freshness: ')+(list.length?F.dt(Date.parse(list[list.length-1].date+'T00:00:00Z')):F.t('no_data')))+'</div></div>';

      document.getElementById('rt').onclick=function(e){var b=e.target.closest('[data-d]');if(!b)return;days=Number(b.getAttribute('data-d'));F.state('days',days);load()};
      document.getElementById('pdf').onclick=function(){window.print()};
      document.getElementById('csv').onclick=function(){
        var rows=[['date','minutes','top_app']].concat(list.map(function(d){
          return [d.date,d.minutes,((d.top&&d.top[0])?d.top[0].label:'').replace(/,/g,' ')]}));
        var csv=rows.map(function(r){return r.join(',')}).join('\n');
        var a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));
        a.download='familyguard-report-'+days+'d.csv';a.click();
      };
    });
  }
  return load();
}};

/* -------------------------------------------------------------------- family */
PAGES.family={render:function(main){
  var F=P();
  return F.api('/api/overview').then(function(d){
    main.innerHTML=
      '<div class="grid g2">'+
        card(F.S.lang==='fa'?'اعضای خانواده':'Family members',
          '<div class="list"><div class="item"><div class="avatar">'+E(((d.info&&d.info.model)||'D')[0].toUpperCase())+'</div>'+
          '<div class="grow"><div class="t">'+E((d.info&&d.info.model)||'Paired Android device')+'</div>'+
          '<div class="s">'+E((F.S.lang==='fa'?'فرزند · دستگاه':'Child · device')+' · '+(d.device.categories||[]).length+' '+(F.S.lang==='fa'?'دسته فعال':'categories on'))+'</div></div>'+
          '<div class="end">'+F.pill(d.device.status.state)+'</div></div></div>'+
          '<div style="margin-top:12px">'+badge(F.S.lang==='fa'?'یک والد':'one parent','')+' '+badge(F.S.lang==='fa'?'یک دستگاه':'one device','')+'</div>','')+
        card(F.S.lang==='fa'?'مدل چند فرزندی':'Multiple children',
          '<p class="small muted">'+E(F.S.lang==='fa'
            ?'این نسخه برای یک والد و یک دستگاه طراحی شده است: هر توکن والد به یک شناسه دستگاه محدود است و هیچ مسیر خواندن بین خانواده‌ها وجود ندارد. افزودن فرزند دوم نیازمند جدول خانواده در سرور و پشتیبانی گوشی است و هنوز پیاده‌سازی نشده است.'
            :'This version is built for one parent and one device: each parent token resolves to a single device id, and there is no cross-family read path. A second child needs a families table on the server and phone-side support, which is not implemented yet.')+'</p>'+
          '<div class="notice" style="margin-top:12px">'+E(F.S.lang==='fa'?'دکمه «افزودن فرزند» عمداً وجود ندارد، چون کاری انجام نمی‌داد.':'There is deliberately no "Add child" button, because it would not do anything.')+'</div>','')+
      '</div>'+
      sec(F.S.lang==='fa'?'نقش‌ها':'Roles')+
      '<div class="grid g3">'+
        card(F.S.lang==='fa'?'والد':'Parent','<p class="small muted">'+E(F.S.lang==='fa'?'می‌بیند، درخواست می‌دهد، متوقف می‌کند، قطع اتصال می‌کند. نمی‌تواند دسته‌ای را بی‌اطلاع گوشی روشن کند.':'Sees reports, requests categories, pauses collection, disconnects. Cannot switch a category on without the phone.')+'</p>','')+
        card(F.S.lang==='fa'?'کاربر گوشی':'Phone user','<p class="small muted">'+E(F.S.lang==='fa'?'روشن/خاموش کردن دسته‌ها، تأیید یا رد درخواست والد، توقف کامل اشتراک‌گذاری.':'Turns categories on or off, allows or declines parent requests, can stop sharing entirely.')+'</p>','')+
        card(F.S.lang==='fa'?'سرور':'Server','<p class="small muted">'+E(F.S.lang==='fa'?'ذخیره گزارش‌ها، اعتبارسنجی، محدودسازی هر توکن به دستگاه خودش، نگه‌داشتن تاریخچه تنظیمات.':'Stores reports, validates input, scopes every token to its own device, keeps the configuration history.')+'</p>','')+
      '</div>';
  });
}};

/* ------------------------------------------------------------------ security */
PAGES.security={render:function(main){
  var F=P();
  return Promise.all([F.api('/api/audit?limit=30'),F.api('/api/overview')]).then(function(res){
    var audit=res[0].entries||[], d=res[1];
    main.innerHTML=
      '<div class="grid g2">'+
        card(F.S.lang==='fa'?'مدل احراز هویت':'How authentication works',
          '<p class="small muted">'+E(F.S.lang==='fa'
            ?'این داشبورد حساب کاربری و رمز عبور ندارد. با اسکن کد ۱۲ رقمی گوشی، یک توکن والد ساخته می‌شود که در همین مرورگر ذخیره می‌شود و سرور آن را به یک دستگاه محدود می‌کند. هیچ رمزی روی سرور نیست که لو برود.'
            :'This dashboard has no account or password. Claiming the phone\'s 12-digit code issues a parent token, stored in this browser, that the server scopes to exactly one device. There is no password stored server-side to leak.')+'</p>'+
          '<div class="row" style="margin-top:12px">'+badge(F.token()?'token present':'no token',F.token()?'ok':'warn')+
          badge(F.S.lang==='fa'?'بدون رمز':'no password','')+badge(F.S.lang==='fa'?'بدون 2FA':'no 2FA','')+'</div>'+
          '<div class="notice" style="margin-top:12px">'+E(F.S.lang==='fa'
            ?'فرم رمز عبور یا ۲FA وجود ندارد چون چنین حسابی در سرور نیست؛ ساخت فرم بدون پشتیبانی سرور، نمایشی می‌بود.'
            :'There is no password or 2FA form because no such account exists on the server; building one would be theatre.')+'</div>','')+
        card(F.S.lang==='fa'?'نشست و دسترسی':'Session and access',
          '<div class="list">'+
            row(F.S.lang==='fa'?'توکن این مرورگر':'This browser token', F.token()?F.token().slice(0,6)+'…':F.t('none'), '')+
            row(F.S.lang==='fa'?'محدوده':'Scope', d.device.id, '')+
            row(F.S.lang==='fa'?'دستگاه‌های متصل':'Connected devices', '1', '')+
          '</div>'+
          '<div class="row wrap" style="margin-top:14px;gap:8px">'+
            '<button class="btn ghost sm" id="signOut">'+E(F.t('sign_out'))+'</button>'+
            '<button class="btn danger sm" id="wipe">'+E(F.S.lang==='fa'?'حذف همه فعالیت‌های ذخیره‌شده':'Delete all stored activity')+'</button>'+
          '</div>','')+
      '</div>'+
      sec(F.t('audit'))+
      card(F.S.lang==='fa'?'تغییرات تنظیمات':'Configuration changes',
        audit.length?('<div class="list">'+audit.map(function(a){
          return row((a.actor==='parent'?'Parent · ':'Phone · ')+a.action+(a.detail?' · '+a.detail:''),F.dt(a.at))}).join('')+'</div>')
        :empty(F.t('empty'),''),'')+
      '<div class="help" style="margin-top:16px">'+E(F.S.lang==='fa'
        ?'همه درخواست‌های حساس روی سرور با توکن بررسی می‌شوند؛ هر توکن فقط به دستگاه خودش دسترسی دارد و آزمون‌ها نشان می‌دهند خانواده دیگر چیزی نمی‌بیند.'
        :'Every sensitive request is authorized server-side; each token reaches only its own device, and the tests cover a second family seeing nothing.')+'</div>';

    document.getElementById('signOut').onclick=function(){
      F.setToken('');F.renderPairing();
    };
    document.getElementById('wipe').onclick=function(){
      F.confirmDialog(F.S.lang==='fa'?'حذف همه فعالیت‌ها؟':'Delete all stored activity?',
        F.S.lang==='fa'?'همه رویدادهای ذخیره‌شده این دستگاه حذف می‌شود. این کار برگشت‌پذیر نیست.':'Every stored event for this device is deleted. This cannot be undone.',
        F.t('delete'),true).then(function(ok){
        if(!ok)return;
        fetch('/api/events',{method:'DELETE',headers:{Authorization:'Bearer '+F.token()}})
          .then(function(r){return r.json()}).then(function(){
            F.toast(F.S.lang==='fa'?'داده‌ها حذف شد.':'Stored activity deleted.','ok');
            PAGES.security.render(main);
          }).catch(function(e){F.toast(e.message,'bad')});
      });
    };
  });
}};

/* ------------------------------------------------------------------ settings */
PAGES.settings={render:function(main){
  var F=P();
  main.innerHTML=
    '<div class="grid g2">'+
      card(F.t('language'),'<div class="tabs" id="langTabs">'+
        [['en','English'],['fa','فارسی / دری']].map(function(l){
          return '<button class="tab '+(F.S.lang===l[0]?'on':'')+'" data-l="'+l[0]+'">'+E(l[1])+'</button>'}).join('')+'</div>'+
        '<p class="tiny muted" style="margin-top:10px">'+E(F.S.lang==='fa'?'فارسی و دری با چیدمان راست‌به‌چپ نمایش داده می‌شوند.':'Persian and Dari render right-to-left.')+'</p>','')+
      card(F.t('theme'),'<div class="tabs" id="themeTabs">'+
        [['dark',F.t('dark')],['light',F.t('light')]].map(function(th){
          return '<button class="tab '+(F.S.theme===th[0]?'on':'')+'" data-th="'+th[0]+'">'+E(th[1])+'</button>'}).join('')+'</div>','')+
    '</div>'+
    sec(F.S.lang==='fa'?'داده و حریم خصوصی':'Data and privacy')+
    '<div class="grid g2">'+
      card(F.S.lang==='fa'?'خروجی داده':'Export data','<p class="small muted">'+E(F.S.lang==='fa'?'خروجی CSV از صفحه گزارش‌ها و زمان صفحه.':'CSV export lives on Reports and Screen Time.')+'</p>'+
        '<div class="row wrap" style="margin-top:12px;gap:8px"><a class="btn ghost sm" href="#/reports">'+E(F.t('nav_reports'))+'</a><a class="btn ghost sm" href="#/screen-time">'+E(F.t('nav_time'))+'</a></div>','')+
      card(F.S.lang==='fa'?'حذف و خروج':'Delete and sign out','<p class="small muted">'+E(F.S.lang==='fa'?'حذف داده‌ها و قطع اتصال در مرکز امنیت است.':'Data deletion and disconnecting live in the Security Center.')+'</p>'+
        '<div class="row wrap" style="margin-top:12px;gap:8px"><a class="btn ghost sm" href="#/security">'+E(F.t('nav_security'))+'</a></div>','')+
    '</div>'+
    '<div class="help" style="margin-top:16px">'+E(F.S.lang==='fa'
      ?'منطقه زمانی گزارش‌ها UTC است (روز مصرف از نیمه‌شب UTC). زمان‌ها در این صفحه به وقت محلی مرورگر نمایش داده می‌شوند.'
      :'Reports use UTC days (usage resets at midnight UTC). Times on this page are shown in your browser\'s local time.')+'</div>';

  document.getElementById('langTabs').onclick=function(e){
    var b=e.target.closest('[data-l]');if(!b)return;
    F.setLang(b.getAttribute('data-l'));
  };
  document.getElementById('themeTabs').onclick=function(e){
    var b=e.target.closest('[data-th]');if(!b)return;
    F.setTheme(b.getAttribute('data-th'));
  };
}};

window.FG_PAGES=Object.assign(window.FG_PAGES||{},PAGES);
})();
`;
