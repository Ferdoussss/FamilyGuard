import { ok, fail } from '../responses.js';
import { requireParent } from '../auth.js';
import { isUuid } from '../validate.js';

export async function dashboard(request,env,childId=null){
  const auth=await requireParent(request,env); if(auth instanceof Response) return auth;
  const childrenQuery=childId
    ? await env.DB.prepare('SELECT id,name,created_at FROM children WHERE id=? AND parent_id=?').bind(childId,auth.parent.id).all()
    : await env.DB.prepare('SELECT id,name,created_at FROM children WHERE parent_id=? ORDER BY created_at DESC').bind(auth.parent.id).all();
  const children=childrenQuery.results||[];
  if(childId && (!isUuid(childId)||children.length===0)) return fail('NOT_FOUND','Child not found',404);
  const today=new Date().toISOString().slice(0,10);
  const output=[];
  for(const child of children){
    const [devices,limit,usage,apps,alerts,location,geofences]=await Promise.all([
      env.DB.prepare('SELECT id,device_name,platform,battery_level,is_charging,is_online,last_sync_at,last_seen_at,app_version FROM devices WHERE child_id=? AND parent_id=? AND revoked_at IS NULL ORDER BY created_at DESC').bind(child.id,auth.parent.id).all(),
      env.DB.prepare('SELECT daily_limit_minutes,timezone,updated_at FROM screen_time_limits WHERE child_id=?').bind(child.id).first(),
      env.DB.prepare('SELECT COALESCE(SUM(foreground_ms),0) AS total_ms FROM usage_snapshots u JOIN devices d ON d.id=u.device_id WHERE d.child_id=? AND d.parent_id=? AND u.date=?').bind(child.id,auth.parent.id,today).first(),
      env.DB.prepare('SELECT u.package_name,u.app_name,u.foreground_ms FROM usage_snapshots u JOIN devices d ON d.id=u.device_id WHERE d.child_id=? AND d.parent_id=? AND u.date=? ORDER BY u.foreground_ms DESC LIMIT 10').bind(child.id,auth.parent.id,today).all(),
      env.DB.prepare('SELECT a.id,a.alert_type,a.title,a.body,a.created_at,a.read_at,d.device_name FROM alerts a JOIN devices d ON d.id=a.device_id WHERE d.child_id=? AND d.parent_id=? ORDER BY a.created_at DESC LIMIT 20').bind(child.id,auth.parent.id).all(),
      env.DB.prepare('SELECT l.latitude,l.longitude,l.accuracy_m,l.recorded_at FROM device_locations l JOIN devices d ON d.id=l.device_id WHERE d.child_id=? AND d.parent_id=? AND d.revoked_at IS NULL ORDER BY l.recorded_at DESC LIMIT 1').bind(child.id,auth.parent.id).first(),
      env.DB.prepare('SELECT COUNT(*) AS count FROM geofences WHERE child_id=? AND enabled=1').bind(child.id).first()
    ]);
    const totalMs=Number(usage?.total_ms||0),limitMinutes=limit?.daily_limit_minutes??120;
    output.push({child,devices:devices.results||[],screenTime:{usedMs:totalMs,usedMinutes:Math.floor(totalMs/60000),dailyLimitMinutes:limitMinutes,remainingMinutes:Math.max(0,limitMinutes-Math.floor(totalMs/60000)),limitReached:totalMs>=limitMinutes*60000},topApps:apps.results||[],alerts:alerts.results||[],latestLocation:location||null,activeGeofences:geofences?.count||0});
  }
  return ok({date:today,children:output});
}
