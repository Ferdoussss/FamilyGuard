import { ok, fail } from '../responses.js';
import { requireParent, requireDevice } from '../auth.js';
import { randomId } from '../crypto.js';
import { isUuid, isNonEmptyString } from '../validate.js';
import { validDomain, validPackage, validLimit, validCoordinates, distanceMeters } from '../policies.js';

const nowSec = () => Math.floor(Date.now() / 1000);
async function bodyJson(request) {
  const raw = await request.text();
  if (raw.length > 32768) throw new Error('BODY_TOO_LARGE');
  return JSON.parse(raw || '{}');
}
async function childOwned(env, parentId, childId) {
  return env.DB.prepare('SELECT id FROM children WHERE id = ? AND parent_id = ?')
    .bind(childId, parentId).first();
}
async function deviceChild(env, device) {
  return env.DB.prepare('SELECT id FROM children WHERE id = ? AND parent_id = ?')
    .bind(device.child_id, device.parent_id).first();
}
function authError(ctx) { return ctx instanceof Response ? ctx : null; }

export async function screenTime(request, env, childId) {
  const ctx = await requireParent(request, env); if (authError(ctx)) return ctx;
  if (!isUuid(childId)) return fail('INVALID_ID','Malformed child id',400);
  if (!await childOwned(env,ctx.parent.id,childId)) return fail('NOT_FOUND','Child not found',404);
  if (request.method === 'GET') {
    const limit = await env.DB.prepare('SELECT daily_limit_minutes,timezone,updated_at FROM screen_time_limits WHERE child_id=?').bind(childId).first();
    return ok({limit:limit || {daily_limit_minutes:120,timezone:'UTC',updated_at:null}});
  }
  let body; try { body=await bodyJson(request); } catch { return fail('INVALID_BODY','Invalid or oversized JSON body',400); }
  if (!validLimit(body.dailyLimitMinutes)) return fail('INVALID_LIMIT','dailyLimitMinutes must be 1–1440',400);
  const timezone = typeof body.timezone === 'string' && body.timezone.length <= 64 ? body.timezone : 'UTC';
  const now=nowSec();
  await env.DB.prepare(`INSERT INTO screen_time_limits(child_id,daily_limit_minutes,timezone,updated_at) VALUES(?,?,?,?)
    ON CONFLICT(child_id) DO UPDATE SET daily_limit_minutes=excluded.daily_limit_minutes,timezone=excluded.timezone,updated_at=excluded.updated_at`)
    .bind(childId,body.dailyLimitMinutes,timezone,now).run();
  return ok({saved:true,dailyLimitMinutes:body.dailyLimitMinutes,timezone,updatedAt:now});
}

export async function appPolicies(request, env, childId) {
  const ctx=await requireParent(request,env); if(authError(ctx)) return ctx;
  if(!isUuid(childId)) return fail('INVALID_ID','Malformed child id',400);
  if(!await childOwned(env,ctx.parent.id,childId)) return fail('NOT_FOUND','Child not found',404);
  if(request.method==='GET'){
    const {results=[]}=await env.DB.prepare('SELECT package_name,app_name,action,updated_at FROM app_policies WHERE child_id=? ORDER BY package_name').bind(childId).all();
    return ok({policies:results});
  }
  let body; try{body=await bodyJson(request)}catch{return fail('INVALID_BODY','Invalid or oversized JSON body',400)}
  if(!Array.isArray(body.policies)||body.policies.length>200) return fail('INVALID_POLICIES','policies must be an array of at most 200 entries',400);
  const seen=new Set();
  for(const p of body.policies){
    if(!p||!validPackage(p.packageName)||!['allow','block'].includes(p.action)|| (p.appName!==undefined && (typeof p.appName!=='string'||p.appName.length>120))) return fail('INVALID_POLICY','Each policy needs a valid packageName and allow/block action',400);
    if(seen.has(p.packageName)) return fail('DUPLICATE_PACKAGE','Each package may appear once',400);
    seen.add(p.packageName);
  }
  const now=nowSec();
  const stmts=[env.DB.prepare('DELETE FROM app_policies WHERE child_id=?').bind(childId)];
  for(const p of body.policies) stmts.push(env.DB.prepare('INSERT INTO app_policies(id,child_id,package_name,app_name,action,updated_at) VALUES(?,?,?,?,?,?)').bind(randomId(),childId,p.packageName,p.appName??null,p.action,now));
  await env.DB.batch(stmts);
  return ok({saved:body.policies.length,updatedAt:now});
}

export async function webPolicies(request, env, childId) {
  const ctx=await requireParent(request,env); if(authError(ctx)) return ctx;
  if(!isUuid(childId)) return fail('INVALID_ID','Malformed child id',400);
  if(!await childOwned(env,ctx.parent.id,childId)) return fail('NOT_FOUND','Child not found',404);
  if(request.method==='GET'){
    const {results=[]}=await env.DB.prepare('SELECT domain,action,category,updated_at FROM web_policies WHERE child_id=? ORDER BY domain').bind(childId).all();
    return ok({policies:results});
  }
  let body; try{body=await bodyJson(request)}catch{return fail('INVALID_BODY','Invalid or oversized JSON body',400)}
  if(!Array.isArray(body.policies)||body.policies.length>500) return fail('INVALID_POLICIES','policies must be an array of at most 500 entries',400);
  const normalized=[]; const seen=new Set();
  for(const p of body.policies){
    if(!p||!validDomain(p.domain)||!['allow','block'].includes(p.action)||(p.category!==undefined&&(typeof p.category!=='string'||p.category.length>40))) return fail('INVALID_POLICY','Each rule needs a valid domain and allow/block action',400);
    const domain=p.domain.toLowerCase().replace(/^https?:\\/\\//,'').replace(/\\/$/,'');
    if(seen.has(domain)) return fail('DUPLICATE_DOMAIN','Each domain may appear once',400);
    seen.add(domain); normalized.push({...p,domain});
  }
  const now=nowSec();
  const stmts=[env.DB.prepare('DELETE FROM web_policies WHERE child_id=?').bind(childId)];
  for(const p of normalized) stmts.push(env.DB.prepare('INSERT INTO web_policies(id,child_id,domain,action,category,updated_at) VALUES(?,?,?,?,?,?)').bind(randomId(),childId,p.domain,p.action,p.category??null,now));
  await env.DB.batch(stmts);
  return ok({saved:normalized.length,updatedAt:now});
}

export async function geofences(request,env,childId,geofenceId=null){
  const ctx=await requireParent(request,env); if(authError(ctx)) return ctx;
  if(!isUuid(childId)) return fail('INVALID_ID','Malformed child id',400);
  if(!await childOwned(env,ctx.parent.id,childId)) return fail('NOT_FOUND','Child not found',404);
  if(request.method==='GET'){
    const {results=[]}=await env.DB.prepare('SELECT id,name,latitude,longitude,radius_m AS radiusMeters,enabled,created_at,updated_at FROM geofences WHERE child_id=? ORDER BY created_at DESC').bind(childId).all();
    return ok({geofences:results});
  }
  if(request.method==='DELETE'){
    if(!isUuid(geofenceId)) return fail('INVALID_ID','Malformed geofence id',400);
    const result=await env.DB.prepare('DELETE FROM geofences WHERE id=? AND child_id=?').bind(geofenceId,childId).run();
    if(!result.meta?.changes) return fail('NOT_FOUND','Geofence not found',404);
    return ok({deleted:true});
  }
  let body; try{body=await bodyJson(request)}catch{return fail('INVALID_BODY','Invalid or oversized JSON body',400)}
  if(!isNonEmptyString(body.name,80)||!validCoordinates(body.latitude,body.longitude)||!Number.isInteger(body.radiusMeters)||body.radiusMeters<50||body.radiusMeters>10000) return fail('INVALID_GEOFENCE','Provide name, valid coordinates, and radiusMeters from 50 to 10000',400);
  const id=randomId(),now=nowSec();
  await env.DB.prepare('INSERT INTO geofences(id,child_id,name,latitude,longitude,radius_m,enabled,created_at,updated_at) VALUES(?,?,?,?,?,?,1,?,?)').bind(id,childId,body.name,body.latitude,body.longitude,body.radiusMeters,now,now).run();
  return ok({id,name:body.name,latitude:body.latitude,longitude:body.longitude,radiusMeters:body.radiusMeters,enabled:true},201);
}

export async function devicePolicies(request,env){
  const ctx=await requireDevice(request,env); if(authError(ctx)) return ctx;
  const child=await deviceChild(env,ctx.device); if(!child) return fail('UNAUTHENTICATED','Device is not linked to a child',401);
  const [limit,apps,web]=await Promise.all([
    env.DB.prepare('SELECT daily_limit_minutes,timezone,updated_at FROM screen_time_limits WHERE child_id=?').bind(ctx.device.child_id).first(),
    env.DB.prepare('SELECT package_name,app_name,action,updated_at FROM app_policies WHERE child_id=?').bind(ctx.device.child_id).all(),
    env.DB.prepare('SELECT domain,action,category,updated_at FROM web_policies WHERE child_id=?').bind(ctx.device.child_id).all()
  ]);
  return ok({screenTimeLimit:limit||{daily_limit_minutes:120,timezone:'UTC'},appPolicies:apps.results||[],webPolicies:web.results||[]});
}

export async function uploadLocation(request,env){
  const ctx=await requireDevice(request,env); if(authError(ctx)) return ctx;
  let body; try{body=await bodyJson(request)}catch{return fail('INVALID_BODY','Invalid or oversized JSON body',400)}
  if(!validCoordinates(body.latitude,body.longitude)) return fail('INVALID_COORDINATES','Valid latitude and longitude required',400);
  if(body.accuracyMeters!==undefined&&(!Number.isFinite(body.accuracyMeters)||body.accuracyMeters<0||body.accuracyMeters>10000)) return fail('INVALID_ACCURACY','Invalid accuracyMeters',400);
  const now=nowSec(), recordedAt=Number.isInteger(body.recordedAt)?Math.min(body.recordedAt,now+60):now;
  await env.DB.prepare('INSERT INTO device_locations(device_id,latitude,longitude,accuracy_m,recorded_at) VALUES(?,?,?,?,?) ON CONFLICT(device_id) DO UPDATE SET latitude=excluded.latitude,longitude=excluded.longitude,accuracy_m=excluded.accuracy_m,recorded_at=excluded.recorded_at WHERE excluded.recorded_at>=device_locations.recorded_at')
    .bind(ctx.device.id,body.latitude,body.longitude,body.accuracyMeters??null,recordedAt).run();
  const {results=[]}=await env.DB.prepare('SELECT id,name,latitude,longitude,radius_m FROM geofences WHERE child_id=? AND enabled=1').bind(ctx.device.child_id).all();
  for(const fence of results){
    const inside=distanceMeters(body.latitude,body.longitude,fence.latitude,fence.longitude)<=fence.radius_m?1:0;
    const prior=await env.DB.prepare('SELECT inside FROM geofence_state WHERE geofence_id=? AND device_id=?').bind(fence.id,ctx.device.id).first();
    if(prior && prior.inside!==inside){
      const entered=inside===1;
      await env.DB.prepare('INSERT INTO alerts(id,device_id,alert_type,title,body,created_at) VALUES(?,?,?,?,?,?)')
        .bind(randomId(),ctx.device.id,entered?'geofence_enter':'geofence_exit',entered?'Entered safe place':'Left safe place',fence.name,now).run();
    }
    await env.DB.prepare('INSERT INTO geofence_state(geofence_id,device_id,inside,updated_at) VALUES(?,?,?,?) ON CONFLICT(geofence_id,device_id) DO UPDATE SET inside=excluded.inside,updated_at=excluded.updated_at')
      .bind(fence.id,ctx.device.id,inside,now).run();
  }
  await env.DB.prepare('UPDATE devices SET last_seen_at=?,is_online=1 WHERE id=?').bind(now,ctx.device.id).run();
  return ok({stored:true,recordedAt,geofencesEvaluated:results.length});
}


export async function uploadUsage(request,env){
  const ctx=await requireDevice(request,env); if(authError(ctx)) return ctx;
  let body; try{body=await bodyJson(request)}catch{return fail('INVALID_BODY','Invalid or oversized JSON body',400)}
  if(!Array.isArray(body.snapshots)||body.snapshots.length>200) return fail('INVALID_SNAPSHOTS','snapshots must be an array of at most 200 entries',400);
  const seen=new Set();
  for(const item of body.snapshots){
    if(!item||!validPackage(item.packageName)||!/^\\d{4}-\\d{2}-\\d{2}$/.test(item.date)||!Number.isInteger(item.foregroundMs)||item.foregroundMs<0||item.foregroundMs>86400000||(item.appName!==undefined&&(typeof item.appName!=='string'||item.appName.length>120))) return fail('INVALID_SNAPSHOT','Each snapshot needs date, packageName and foregroundMs from 0 to 86400000',400);
    const parsed=new Date(item.date+'T00:00:00Z');
    if(Number.isNaN(parsed.getTime())||parsed.toISOString().slice(0,10)!==item.date) return fail('INVALID_DATE','Snapshot date must be a real YYYY-MM-DD date',400);
    const key=item.date+'|'+item.packageName;
    if(seen.has(key)) return fail('DUPLICATE_SNAPSHOT','Each date/package pair may appear once',400);
    seen.add(key);
  }
  const now=nowSec();
  const statements=body.snapshots.map(item=>env.DB.prepare(`INSERT INTO usage_snapshots(id,device_id,date,package_name,app_name,foreground_ms,synced_at) VALUES(?,?,?,?,?,?,?)
    ON CONFLICT(device_id,date,package_name) DO UPDATE SET app_name=excluded.app_name,foreground_ms=excluded.foreground_ms,synced_at=excluded.synced_at`)
    .bind(randomId(),ctx.device.id,item.date,item.packageName,item.appName??null,item.foregroundMs,now));
  if(statements.length) await env.DB.batch(statements);
  await env.DB.prepare('UPDATE devices SET last_sync_at=?,last_seen_at=?,is_online=1 WHERE id=?').bind(now,now,ctx.device.id).run();
  return ok({stored:body.snapshots.length,syncedAt:now});
}
