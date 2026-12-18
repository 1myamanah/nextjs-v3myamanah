import crypto from "crypto";
import fs from "fs";
import path from "path";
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

function sessionFile(id: string) {
  return path.join(storeDir(), `auth-${id}.json`);
}

export function sessionPut(data: Record<string, any>): string {
  const id = crypto.randomBytes(32).toString("hex");
  const payload = { ...data, exp: Math.floor(Date.now() / 1000) + AUTH_SESSION_TTL };
  fs.writeFileSync(sessionFile(id), JSON.stringify(payload));
  try {
    for (const name of fs.readdirSync(storeDir())) {
      if (!name.startsWith("auth-") || !name.endsWith(".json")) continue;
      const full = path.join(storeDir(), name);
      try {
        const meta = JSON.parse(fs.readFileSync(full, "utf8"));
        if (!meta || Number(meta.exp || 0) < Math.floor(Date.now() / 1000)) fs.unlinkSync(full);
      } catch {
        try {
          fs.unlinkSync(full);
        } catch {}
      }
    }
  } catch {}
  return id;
}

export function sessionTouch(id: string): Record<string, any> | null {
  if (!/^[a-f0-9]{64}$/.test(id)) return null;
  const file = sessionFile(id);
  if (!fs.existsSync(file)) return null;
  let data: any = null;
  try {
    data = JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return null;
  }
  if (!data || Number(data.exp || 0) < Math.floor(Date.now() / 1000)) {
    try {
      fs.unlinkSync(file);
    } catch {}
    return null;
  }
  try {
    const mtime = fs.statSync(file).mtimeMs / 1000;
    if (Date.now() / 1000 - mtime > 60) {
      data.exp = Math.floor(Date.now() / 1000) + AUTH_SESSION_TTL;
      fs.writeFileSync(file, JSON.stringify(data));
      const now = new Date();
      fs.utimesSync(file, now, now);
    }
  } catch {}
  return data;
}

export function sessionForget(id: string): void {
  if (!/^[a-f0-9]{64}$/.test(id)) return;
  try {
    fs.unlinkSync(sessionFile(id));
  } catch {}
}

export function sessionForgetNonAdmin(adminType: string): void {
  try {
    const dir = storeDir();
    for (const name of fs.readdirSync(dir)) {
      if (!name.startsWith("auth-") || !name.endsWith(".json")) continue;
      const full = path.join(dir, name);
      try {
        const meta = JSON.parse(fs.readFileSync(full, "utf8"));
        if ((meta?.userType || "") !== adminType) fs.unlinkSync(full);
      } catch {}
    }
  } catch {}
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
