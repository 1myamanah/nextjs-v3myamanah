import crypto from "crypto";
import fs from "fs";
import path from "path";
import { exec, q1 } from "./db";
import { fail } from "./http";

export const AUTH_SESSION_TTL = 604800; // 7 days sliding

export function storeDir(): string {
  const dir = process.env.MYAMANAH_STORE_DIR || path.join(process.cwd(), ".data", "store");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function uploadsDir(sub = ""): string {
  const dir = path.join(process.env.MYAMANAH_UPLOADS_DIR || path.join(process.cwd(), ".data", "uploads"), sub);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export async function sessionPut(data: Record<string, any>): Promise<string> {
  const id = crypto.randomBytes(32).toString("hex");
  const exp = Math.floor(Date.now() / 1000) + AUTH_SESSION_TTL;
  const payload = { ...data, exp };
  await exec("INSERT INTO app_session (id, payload, exp) VALUES (?, ?::jsonb, to_timestamp(?))", [id, JSON.stringify(payload), exp]);
  if (Math.random() < 0.05) {
    exec("DELETE FROM app_session WHERE exp < now()").catch(() => {});
  }
  return id;
}

export async function sessionTouch(id: string): Promise<Record<string, any> | null> {
  if (!/^[a-f0-9]{64}$/.test(id)) return null;
  const row = await q1<{ payload: any }>("SELECT payload FROM app_session WHERE id = ? AND exp > now() LIMIT 1", [id]);
  if (!row) {
    exec("DELETE FROM app_session WHERE id = ?", [id]).catch(() => {});
    return null;
  }
  const data = typeof row.payload === "string" ? JSON.parse(row.payload) : { ...row.payload };
  if (!data || Number(data.exp || 0) < Math.floor(Date.now() / 1000)) {
    await exec("DELETE FROM app_session WHERE id = ?", [id]).catch(() => {});
    return null;
  }
  data.exp = Math.floor(Date.now() / 1000) + AUTH_SESSION_TTL;
  await exec("UPDATE app_session SET payload = ?::jsonb, exp = to_timestamp(?) WHERE id = ?", [JSON.stringify(data), data.exp, id]).catch(() => {});
  return data;
}

export async function sessionForget(id: string): Promise<void> {
  if (!/^[a-f0-9]{64}$/.test(id)) return;
  await exec("DELETE FROM app_session WHERE id = ?", [id]).catch(() => {});
}

export async function sessionForgetNonAdmin(adminType: string): Promise<void> {
  await exec("DELETE FROM app_session WHERE COALESCE(payload->>'userType', '') <> ?", [adminType]).catch(() => {});
}

const throttle = new Map<string, { start: number; count: number }>();

export function throttleCheck(key: string, max: number, windowSec: number): void {
  const st = throttle.get(key);
  if (!st) return;
  if (Date.now() / 1000 - st.start > windowSec) return;
  if (st.count >= max) {
    const retry = Math.max(1, Math.ceil(windowSec - (Date.now() / 1000 - st.start)));
    fail(
      `Terlalu banyak cubaan. Sila cuba lagi selepas ${Math.max(1, Math.ceil(retry / 60))} minit.`,
      429,
      {},
      { "Retry-After": String(retry) }
    );
  }
}

export function throttleHit(key: string, windowSec: number): void {
  const st = throttle.get(key);
  const now = Date.now() / 1000;
  if (!st || now - st.start > windowSec) {
    throttle.set(key, { start: Math.floor(now), count: 1 });
  } else {
    st.count += 1;
  }
}

export function throttleClear(key: string): void {
  throttle.delete(key);
}

export function tokenFromRequest(req: Request, url: URL): string {
  const auth = (req.headers.get("authorization") || "").trim();
  let m = auth.match(/^Bearer\s+([a-f0-9]{64})$/i);
  if (m) return m[1].toLowerCase();
  const alt = (req.headers.get("x-api-token") || "").trim();
  if (/^[a-f0-9]{64}$/i.test(alt)) return alt.toLowerCase();
  const qt = (url.searchParams.get("token") || "").trim();
  if (/^[a-f0-9]{64}$/i.test(qt)) return qt.toLowerCase();
  return "";
}
