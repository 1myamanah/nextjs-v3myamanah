"use client";

export const API = (process.env.NEXT_PUBLIC_API_BASE || "/api/v1").replace(/\/+$/, "");

export type SessionUser = {
  id: number;
  name?: string;
  email?: string;
  phone?: string;
  type?: string;
  role?: string;
  status?: string;
  ref_no?: string;
  mykad?: string;
  address?: string;
  image?: string;
  face_registered_at?: string | null;
  date_register?: string;
  date_approve?: string;
  [k: string]: any;
};

export type Scope = { id: number; name: string; type?: string; typeName?: string; label?: string } | null;

export type ToastFn = (msg: string, kind?: "ok" | "error") => void;

const K_TOKEN = "myamanah_token";
const K_USER = "myamanah_user";
const K_PROJECT = "myamanah_project";
const K_SCOPE = "myamanah_scope";

export function getToken(): string {
  if (typeof window === "undefined") return "";
  return localStorage.getItem(K_TOKEN) || "";
}
export function setToken(t: string) {
  if (t) localStorage.setItem(K_TOKEN, t);
  else localStorage.removeItem(K_TOKEN);
}
export function readJSON<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
export function getUser(): SessionUser | null {
  return readJSON<SessionUser | null>(K_USER, null);
}
export function setUser(u: SessionUser | null) {
  if (u) localStorage.setItem(K_USER, JSON.stringify(u));
  else localStorage.removeItem(K_USER);
}
export function getProject(): any {
  return readJSON<any>(K_PROJECT, null);
}
export function setProject(p: any) {
  if (p) localStorage.setItem(K_PROJECT, JSON.stringify(p));
  else localStorage.removeItem(K_PROJECT);
}
export function getScope(): Scope {
  return readJSON<Scope>(K_SCOPE, null);
}
export function setScope(s: Scope) {
  if (s) localStorage.setItem(K_SCOPE, JSON.stringify(s));
  else localStorage.removeItem(K_SCOPE);
}
export function clearSession() {
  [K_TOKEN, K_USER, K_PROJECT, K_SCOPE].forEach((k) => localStorage.removeItem(k));
}

export async function api<T = any>(
  path: string,
  opts: { method?: string; body?: any; scope?: number | null; token?: string; raw?: boolean } = {}
): Promise<{ ok: boolean; status: number; data: T; error?: string }> {
  const token = opts.token ?? getToken();
  const method = opts.method || (opts.body !== undefined ? "POST" : "GET");
  let url = API + path;
  const scopeId = opts.scope ?? getScope()?.id ?? null;
  if (scopeId) url += (url.includes("?") ? "&" : "?") + "scope=" + scopeId;
  const headers: Record<string, string> = {};
  if (token) {
    headers.Authorization = "Bearer " + token;
    url += (url.includes("?") ? "&" : "?") + "token=" + encodeURIComponent(token);
  }
  let body: string | undefined;
  if (opts.body !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(opts.body);
  }
  let res: Response;
  try {
    res = await fetch(url, { method, headers, body, cache: "no-store" });
  } catch {
    return { ok: false, status: 0, data: null as any, error: "Rangkaian tidak dapat dihubungi. Sila cuba lagi." };
  }
  let data: any = null;
  const ct = res.headers.get("content-type") || "";
  if (ct.includes("application/json")) {
    try {
      data = await res.json();
    } catch {
      data = null;
    }
  } else if (opts.raw && res.ok) {
    data = await res.blob();
  }
  if (!res.ok) {
    const err = (data && (data.error || data.message)) || "Permintaan gagal (" + res.status + ").";
    return { ok: false, status: res.status, data: data as T, error: err };
  }
  return { ok: true, status: res.status, data: data as T };
}

export function facePhotoUrl(userId: number, token: string, v?: string | number | null): string {
  return `${API}/face-photo?user=${userId}&token=${encodeURIComponent(token)}${v ? `&v=${encodeURIComponent(String(v))}` : ""}`;
}

export function fmtDate(v: any, withTime = false): string {
  if (!v) return "-";
  const s = String(v);
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?/);
  if (!m) return s;
  const months = ["Jan", "Feb", "Mac", "Apr", "Mei", "Jun", "Jul", "Ogo", "Sep", "Okt", "Nov", "Dis"];
  let out = `${Number(m[3])} ${months[Number(m[2]) - 1]} ${m[1]}`;
  if (withTime && m[4]) out += ` · ${m[4]}:${m[5]}`;
  return out;
}

export function fmtRM(v: any): string {
  const n = Number(v || 0);
  return "RM " + n.toLocaleString("en-MY", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function fmtNum(v: any): string {
  return Number(v || 0).toLocaleString("en-MY");
}

export function initials(name?: string): string {
  const parts = String(name || "").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  const a = parts[0][0] || "";
  const b = parts.length > 1 ? parts[parts.length - 1][0] : parts[0][1] || "";
  return (a + b).toUpperCase();
}

export function roleLabel(type?: string): string {
  switch (type) {
    case "ADMIN":
      return "Pentadbir";
    case "MANAGER":
      return "Pengurus";
    case "STAFF":
      return "Kakitangan";
    default:
      return "Ahli";
  }
}

export function isManagement(u?: SessionUser | null): boolean {
  return !!u && ["ADMIN", "MANAGER", "STAFF"].includes(String(u.type || ""));
}

export function isPimpinan(u?: SessionUser | null): boolean {
  if (!u || isManagement(u)) return false;
  const role = String(u.role_name || "").trim().toUpperCase();
  return role !== "" && !role.startsWith("AHLI");
}

export function isAhli(u?: SessionUser | null): boolean {
  return !!u && !isManagement(u) && !isPimpinan(u);
}

export function apiErrorMessage(e: any, fallback = "Ralat berlaku. Sila cuba lagi."): string {
  if (!e) return fallback;
  return String(e.error || e.message || e || fallback);
}

export function getQueryParam(key: string): string {
  if (typeof window === "undefined") return "";
  return new URLSearchParams(window.location.search).get(key) || "";
}

export function saveSession(s: { token?: string; user?: SessionUser; project?: any }) {
  if (s.token) setToken(s.token);
  if (s.user) setUser(s.user);
  if (s.project) setProject(s.project);
}
