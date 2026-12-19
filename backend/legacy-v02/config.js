import { parentFor, deviceFor, SUPPORTED_CATEGORIES } from "./events.js";

/**
 * Configuration changes, with an audit trail.
 *
 * The parent dashboard can ask the phone to turn a category on. It cannot do it. The
 * request waits until the phone user taps Allow, because switching a collector on
 * without the phone user knowing is the one thing this design refuses to do.
 *
 * What the parent can do unilaterally: turn categories off, and pause everything. Both
 * only reduce collection.
 */

const cors = {
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...cors, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}

function fail(error, status = 400) {
  return json({ error }, status);
}

async function bodyOf(request) {
  try {
    const body = await request.json();
    return body && typeof body === "object" ? body : {};
  } catch {
    return null;
  }
}

export async function audit(env, deviceId, actor, action, detail) {
  await env.DB.prepare(
    "INSERT INTO fg_audit(id,device_id,actor,action,detail,created_at) VALUES(?,?,?,?,?,?)",
  )
    .bind(crypto.randomUUID(), deviceId, actor, action, String(detail || "").slice(0, 200), Math.floor(Date.now() / 1000))
    .run();
}

async function pendingFor(env, deviceId) {
  const rows = await env.DB.prepare(
    "SELECT id, category, requested_at FROM fg_category_requests " +
      "WHERE device_id = ? AND decided_at IS NULL ORDER BY requested_at ASC",
  )
    .bind(deviceId)
    .all();
  return (rows.results || []).map((row) => ({
    id: row.id,
    category: row.category,
    requestedAt: Number(row.requested_at) * 1000,
  }));
}

export async function handleConfig(request, env, url = new URL(request.url)) {
  const path = url.pathname;
  const method = request.method;

  /* ---------------------------------------------------------------- parent side */

  if (path === "/api/config/request" && method === "POST") {
    const device = await parentFor(request, env);
    if (!device) return fail("Parent authorization required.", 401);
    const body = await bodyOf(request);
    if (!body) return fail("Invalid JSON body.");
    const category = String(body.category || "").trim().toLowerCase();
    if (!SUPPORTED_CATEGORIES.includes(category)) {
      return fail(`Unsupported category. Supported: ${SUPPORTED_CATEGORIES.join(", ")}.`);
    }
    try {
      await env.DB.prepare(
        "INSERT INTO fg_category_requests(id,device_id,category,requested_at) VALUES(?,?,?,?)",
      )
        .bind(crypto.randomUUID(), device.device_id, category, Math.floor(Date.now() / 1000))
        .run();
      await audit(env, device.device_id, "parent", "category.requested", category);
    } catch (e) {
      if (!String(e?.message || "").includes("UNIQUE")) {
        return fail("Could not record the request.", 500);
      }
      // Already pending: treat as success, the phone has not answered yet.
    }
    return json({ ok: true, pending: await pendingFor(env, device.device_id) });
  }

  if (path === "/api/config/withdraw" && method === "POST") {
    const device = await parentFor(request, env);
    if (!device) return fail("Parent authorization required.", 401);
    const body = await bodyOf(request);
    const id = String(body?.id || "");
    if (!id) return fail("id is required.");
    const result = await env.DB.prepare(
      "DELETE FROM fg_category_requests WHERE id = ? AND device_id = ? AND decided_at IS NULL",
    )
      .bind(id, device.device_id)
      .run();
    if (!result.meta?.changes) return fail("No pending request with that id.", 404);
    await audit(env, device.device_id, "parent", "category.withdrawn", id);
    return json({ ok: true, pending: await pendingFor(env, device.device_id) });
  }

  if (path === "/api/config/requests" && method === "GET") {
    const device = await parentFor(request, env);
    if (!device) return fail("Parent authorization required.", 401);
    const decided = await env.DB.prepare(
      "SELECT id, category, requested_at, decided_at, decision FROM fg_category_requests " +
        "WHERE device_id = ? AND decided_at IS NOT NULL ORDER BY decided_at DESC LIMIT 20",
    )
      .bind(device.device_id)
      .all();
    const state = await env.DB.prepare(
      "SELECT events_paused, categories, categories_at FROM fg_device_settings WHERE device_id = ?",
    )
      .bind(device.device_id)
      .first();
    let reported = [];
    try {
      reported = JSON.parse(state?.categories || "[]");
    } catch {
      reported = [];
    }
    return json({
      ok: true,
      supported: SUPPORTED_CATEGORIES,
      paused: state ? Number(state.events_paused) === 1 : false,
      categories: Array.isArray(reported) ? reported : [],
      categoriesReportedAt: state?.categories_at ? Number(state.categories_at) * 1000 : 0,
      pending: await pendingFor(env, device.device_id),
      decided: (decided.results || []).map((row) => ({
        id: row.id,
        category: row.category,
        requestedAt: Number(row.requested_at) * 1000,
        decidedAt: Number(row.decided_at) * 1000,
        decision: row.decision,
      })),
    });
  }

  if (path === "/api/audit" && method === "GET") {
    const device = await parentFor(request, env);
    if (!device) return fail("Parent authorization required.", 401);
    const limit = Math.min(Math.max(Number(url.searchParams.get("limit")) || 50, 1), 200);
    const rows = await env.DB.prepare(
      "SELECT actor, action, detail, created_at FROM fg_audit WHERE device_id = ? " +
        "ORDER BY created_at DESC, rowid DESC LIMIT ?",
    )
      .bind(device.device_id, limit)
      .all();
    return json({
      ok: true,
      entries: (rows.results || []).map((row) => ({
        actor: row.actor,
        action: row.action,
        detail: row.detail || "",
        at: Number(row.created_at) * 1000,
      })),
    });
  }

  /* ---------------------------------------------------------------- device side */

  if (path === "/api/config" && method === "GET") {
    const device = await deviceFor(request, env);
    if (!device) return fail("Device authorization required.", 401);
    const state = await env.DB.prepare(
      "SELECT sync_requested_at FROM fg_device_settings WHERE device_id = ?",
    )
      .bind(device.device_id)
      .first();
    const requestedAt = state?.sync_requested_at ? Number(state.sync_requested_at) : 0;
    if (requestedAt) {
      await env.DB.prepare("UPDATE fg_device_settings SET sync_requested_at = NULL WHERE device_id = ?")
        .bind(device.device_id)
        .run();
    }
    return json({
      ok: true,
      pending: await pendingFor(env, device.device_id),
      syncRequested: requestedAt > 0,
      syncRequestedAt: requestedAt ? requestedAt * 1000 : null,
    });
  }

  if (path === "/api/config/decide" && method === "POST") {
    const device = await deviceFor(request, env);
    if (!device) return fail("Device authorization required.", 401);
    const body = await bodyOf(request);
    const id = String(body?.id || "");
    const decision = body?.decision === "approved" ? "approved" : body?.decision === "declined" ? "declined" : "";
    if (!id || !decision) return fail("id and decision (approved|declined) are required.");
    const row = await env.DB.prepare(
      "SELECT category FROM fg_category_requests WHERE id = ? AND device_id = ? AND decided_at IS NULL",
    )
      .bind(id, device.device_id)
      .first();
    if (!row) return fail("No pending request with that id.", 404);
    await env.DB.prepare(
      "UPDATE fg_category_requests SET decided_at = ?, decision = ? WHERE id = ?",
    )
      .bind(Math.floor(Date.now() / 1000), decision, id)
      .run();
    await audit(env, device.device_id, "device", `category.${decision}`, row.category);
    return json({ ok: true, category: row.category, decision });
  }

  return null;
}
