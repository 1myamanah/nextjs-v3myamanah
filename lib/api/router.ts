import { NextResponse } from "next/server";
import { apiErrorResponse, fail, json } from "../http";
import { sessionForget, sessionTouch, tokenFromRequest } from "../session";
import { Ctx, maintenanceError, projectLive, projectRow, scopeIdFromCtx, userById } from "./core";
import * as authApi from "./auth";
import * as activityApi from "./activity";
import * as usersApi from "./users";
import * as feesApi from "./fees";
import * as financeApi from "./finance";
import * as lokalitiApi from "./lokaliti";
import * as miscApi from "./misc";

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-API-Token",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
};

const PUBLIC_GET_PATHS = new Set([
  "/",
  "/health",
  "/google/status",
  "/mydigitalid/status",
  "/mydigitalid/authorize",
  "/mydigitalid/callback",
  "/mydigitalid/session",
  "/session",
  "/session/check",
  "/activity/public",
  "/activities/public",
  "/project",
  "/project/logo",
  "/stats",
  "/states",
  "/fees",
  "/activity_types",
  "/lokaliti",
  "/lokaliti_types",
  "/confirm",
  "/toyyibpay/status",
  "/register/check-mykad",
  "/firebase/config",
]);

const PUBLIC_POST_PATHS = new Set([
  "/login",
  "/google-login",
  "/face-login",
  "/logout",
  "/register",
  "/support",
  "/confirm",
  "/toyyibpay/callback",
  "/firebase-login",
]);

const TARGET_SCOPED_READS = new Set([
  "/face-photo",
  "/profile/lokaliti",
  "/profile/ivoter",
  "/user_fees",
  "/complaints",
  "/activities",
  "/activity",
  "/lokaliti",
]);

function allowsPublic(method: string, path: string, segments: string[]): boolean {
  if (method === "GET" || method === "HEAD") {
    if (PUBLIC_GET_PATHS.has(path)) return true;
    if (segments.length === 3 && segments[0] === "upload" && ["avatar", "activity"].includes(segments[1])) return true;
    return false;
  }
  if (method === "POST") return PUBLIC_POST_PATHS.has(path);
  return false;
}

async function parseBody(req: Request): Promise<any> {
  const method = req.method.toUpperCase();
  if (method !== "POST" && method !== "PUT" && method !== "PATCH") return {};
  let text = "";
  try {
    text = await req.text();
  } catch {
    return {};
  }
  if (!text) return {};
  const trimmed = text.trim();
  if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
    try {
      return JSON.parse(trimmed);
    } catch {}
  }
  const ct = (req.headers.get("content-type") || "").toLowerCase();
  if (!trimmed.startsWith("{") && (ct.includes("application/x-www-form-urlencoded") || /^[^=&\s]+=[^&]*(?:&[^=&\s]+=[^&]*)*$/.test(trimmed))) {
    const out: Record<string, string> = {};
    for (const [k, v] of new URLSearchParams(trimmed)) out[k] = v;
    return out;
  }
  try {
    return JSON.parse(text);
  } catch {
    return {};
  }
}

function clientIp(req: Request): string {
  const xff = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim();
  if (xff) return xff;
  return (req.headers.get("x-real-ip") || "").trim() || "127.0.0.1";
}

export async function handleApi(req: Request): Promise<Response> {
  try {
    const url = new URL(req.url);
    const method = req.method.toUpperCase();
    if (method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }
    const rawPath = url.pathname.replace(/^\/api(\/v1)?(?=\/|$)/, "") || "/";
    const segments = rawPath.split("/").filter((s) => s !== "");
    const path = "/" + segments.join("/");
    const query = url.searchParams;
    const ip = clientIp(req);
    const body = await parseBody(req);
    const token = tokenFromRequest(req, url);

    const publicRoute = allowsPublic(method, path, segments);
    let auth: any = null;
    if (publicRoute) {
      if (token !== "") {
        const stored = await sessionTouch(token);
        if (stored) {
          const sessionUser = await userById(Number(stored.user || 0));
          if (sessionUser && sessionUser.status === "ACTIVE" && (String(sessionUser.type) === "ADMIN" || (await projectLive()))) {
            auth = sessionUser;
          }
        }
      }
    } else {
      if (token === "") fail("Sesi log masuk diperlukan.", 401);
      const stored = await sessionTouch(token);
      if (stored === null) fail("Sesi log masuk telah tamat. Sila log masuk semula.", 401);
      const sessionUser = await userById(Number(stored.user || 0));
      if (sessionUser === null) {
        await sessionForget(token);
        fail("Akaun tidak ditemui.", 404);
      }
      if (sessionUser.status !== "ACTIVE") {
        await sessionForget(token);
        fail("Akaun anda belum aktif. Sila hubungi urus setia.", 403);
      }
      if (String(sessionUser.type) !== "ADMIN" && !(await projectLive())) {
        await sessionForget(token);
        fail(maintenanceError(await projectRow()), 403);
      }
      auth = sessionUser;
      const targetScopedRead = method === "GET" && TARGET_SCOPED_READS.has(path);
      let suppliedUser = Number(query.get("user") || 0) || 0;
      if (method === "POST" && body && typeof body === "object" && body.user !== undefined && body.user !== null && body.user !== "" && Number.isFinite(Number(body.user))) {
        suppliedUser = Number(body.user);
      }
      if (suppliedUser > 0 && suppliedUser !== Number(sessionUser.id) && !targetScopedRead) {
        fail("Sesi tidak sepadan dengan pengguna permintaan.", 403);
      }
    }

    const ctx: Ctx = {
      method,
      path,
      segments,
      url,
      query,
      body: body && typeof body === "object" ? body : {},
      token,
      auth,
      ip,
      scope: 0,
      headers: req.headers,
    };
    ctx.scope = scopeIdFromCtx(ctx);

    const handlers = [authApi, activityApi, usersApi, feesApi, financeApi, lokalitiApi, miscApi];
    if (method !== "GET" && method !== "POST") {
      return json({ error: "Laluan API tidak ditemui." }, 404);
    }
    for (const mod of handlers) {
      const result = await mod.handle(ctx);
      if (result === null || result === undefined) continue;
      if (result instanceof Response) return result;
      return NextResponse.json(result, { status: 200, headers: { ...CORS_HEADERS } });
    }
    fail("Laluan API tidak ditemui.", 404);
  } catch (err) {
    return apiErrorResponse(err);
  }
}
