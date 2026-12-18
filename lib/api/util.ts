import crypto from "crypto";
import fs from "fs";
import path from "path";
import bcrypt from "bcryptjs";
import { q, q1, tableColumns, hasColumn } from "../db";
import { uploadsDir } from "../session";

export function randomHex(bytes: number): string {
  return crypto.randomBytes(bytes).toString("hex");
}

export function hashPassword(plain: string): string {
  const hash = bcrypt.hashSync(plain, 10);
  return hash.replace(/^\$2[aby]\$/, "$2y$");
}

export function verifyPassword(plain: string, stored: string): boolean {
  if (!stored) return false;
  const norm = stored.replace(/^\$2[aby]\$/, "$2b$");
  try {
    return bcrypt.compareSync(plain, norm);
  } catch {
    return false;
  }
}

export function passwordMatches(plain: string, stored: string): boolean {
  if (!stored) return false;
  if (stored.startsWith("$2")) return verifyPassword(plain, stored);
  return stored === plain;
}

export function isEmail(v: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
}

export function isGmail(v: string): boolean {
  return isEmail(v) && /@gmail\.com$/.test(v);
}

export function phoneDigits(raw: string): string {
  let d = raw.replace(/\D/g, "");
  if (d.startsWith("60")) d = d.slice(2);
  if (d.startsWith("0")) d = d.slice(1);
  return d;
}

export function pad(n: number, len: number): string {
  return String(n).padStart(len, "0");
}

export function nowSql(d = new Date()): string {
  const p = (x: number) => String(x).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

export function dateSql(d = new Date()): string {
  const p = (x: number) => String(x).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function validDateYmd(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function parseImageDataUrl(data: string): { ext: string; mime: string; bytes: Buffer } | null {
  if (typeof data !== "string") return null;
  const m = data.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,([\s\S]+)$/);
  if (!m) return null;
  const mime = m[1] === "image/jpg" ? "image/jpeg" : m[1];
  const ext = mime === "image/png" ? "png" : mime === "image/webp" ? "webp" : "jpg";
  let bytes: Buffer;
  try {
    bytes = Buffer.from(m[2].replace(/\s+/g, ""), "base64");
  } catch {
    return null;
  }
  if (!bytes.length) return null;
  // magic check
  const isJpg = bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const isPng = bytes.length > 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
  const isWebp = bytes.length > 12 && bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP";
  if ((ext === "jpg" && !isJpg) || (ext === "png" && !isPng) || (ext === "webp" && !isWebp)) return null;
  return { ext, mime, bytes };
}

export function parseAnyDataUrl(name: string, data: string): { ext: string; bytes: Buffer; safeName: string } | null {
  if (typeof data !== "string") return null;
  const m = data.match(/^data:([^;]+);base64,([\s\S]+)$/);
  if (!m) return null;
  let bytes: Buffer;
  try {
    bytes = Buffer.from(m[2].replace(/\s+/g, ""), "base64");
  } catch {
    return null;
  }
  if (!bytes.length) return null;
  const rawExt = (path.extname(name || "").slice(1) || "bin").toLowerCase();
  const ext = /^[a-z0-9]{1,8}$/.test(rawExt) ? rawExt : "bin";
  const safeName = (name || "").replace(/[^\w.\- ()]+/g, "_").slice(0, 120) || `fail.${ext}`;
  return { ext, bytes, safeName };
}

export function saveUpload(sub: string, prefix: string, ext: string, bytes: Buffer): string {
  const dir = uploadsDir(sub);
  const file = `${prefix}_${crypto.randomBytes(6).toString("hex")}.${ext}`;
  fs.writeFileSync(path.join(dir, file), bytes);
  return file;
}

export function uploadPath(sub: string, file: string): string {
  const base = uploadsDir(sub);
  const full = path.join(base, file);
  if (!full.startsWith(base)) return "";
  return full;
}

const MIMES: Record<string, string> = {
  pdf: "application/pdf",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  csv: "text/csv",
  txt: "text/plain",
};

export function mimeFor(file: string): string {
  const ext = (path.extname(file).slice(1) || "").toLowerCase();
  return MIMES[ext] || "application/octet-stream";
}

export async function toyyibpayConfig(): Promise<{ secret: string; category: string }> {
  const cols = await tableColumns("project");
  if (!cols.has("toyyibpay_secret_key") || !cols.has("toyyibpay_category_code")) {
    return { secret: "", category: "" };
  }
  const row = await q1("SELECT toyyibpay_secret_key, toyyibpay_category_code FROM project ORDER BY id LIMIT 1");
  return {
    secret: String(row?.toyyibpay_secret_key || "").trim(),
    category: String(row?.toyyibpay_category_code || "").trim(),
  };
}

export async function smtpSend(opts: {
  to: string;
  subject: string;
  text: string;
  html?: string;
  fromEmail?: string;
  attachments?: { filename: string; content: Buffer; contentType?: string }[];
}): Promise<boolean> {
  // Local clone: never send real mail unless explicitly enabled.
  if (process.env.MYAMANAH_ENABLE_MAIL !== "1") {
    console.log("[mail:skipped]", opts.to, "|", opts.subject);
    return true;
  }
  try {
    const nodemailer = await import("nodemailer");
    const row = await q1(
      "SELECT smtp_host, smtp_port, smtp_email, smtp_passw FROM project ORDER BY id LIMIT 1"
    );
    if (!row || !row.smtp_host) return false;
    const transport = nodemailer.createTransport({
      host: String(row.smtp_host),
      port: Number(row.smtp_port || 465),
      secure: Number(row.smtp_port || 465) === 465,
      auth: { user: String(row.smtp_email || ""), pass: String(row.smtp_passw || "") },
      tls: { rejectUnauthorized: false },
    });
    await transport.sendMail({
      from: opts.fromEmail || String(row.smtp_email || ""),
      to: opts.to,
      subject: opts.subject,
      text: opts.text,
      html: opts.html,
      attachments: opts.attachments,
    });
    return true;
  } catch (e) {
    console.error("[mail]", e);
    return false;
  }
}

export async function feePasswordError(userId: number, password: string): Promise<string | null> {
  if (password === "") return "Masukkan kata laluan anda.";
  const row = await q1("SELECT passw FROM user WHERE id = ? LIMIT 1", [userId]);
  const stored = String(row?.passw ?? "");
  if (!stored || !passwordMatches(password, stored)) return "Kata laluan tidak sah.";
  return null;
}

export function randomPassword(length = 10): string {
  const chars = "ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";
  let out = "";
  for (let i = 0; i < length; i++) out += chars[crypto.randomInt(0, chars.length)];
  return out;
}

export async function firebaseConfigRow(): Promise<any> {
  const cols = await tableColumns("project");
  if (!cols.has("firebase_project_id") || !cols.has("firebase_api_key")) return {};
  return (
    (await q1(
      `SELECT firebase_project_id, firebase_api_key, firebase_auth_domain, firebase_app_id,
              firebase_sender_id, firebase_measurement_id, sqlconnect_service_id, sqlconnect_location,
              sqlconnect_instance_id, sqlconnect_database
       FROM project ORDER BY id LIMIT 1`
    )) || {}
  );
}

export async function firebaseEnabled(): Promise<boolean> {
  const r = await firebaseConfigRow();
  return String(r.firebase_project_id || "").trim() !== "" && String(r.firebase_api_key || "").trim() !== "";
}

export function confirmSecret(): string {
  return process.env.MYAMANAH_CONFIRM_SECRET || "myamanah-confirm-fallback";
}

export function confirmToken(userId: number, cawanganId: number, days = 14): string {
  const exp = Math.floor(Date.now() / 1000) + days * 86400;
  const payload = `${userId}.${cawanganId}.${exp}`;
  const sig = crypto.createHmac("sha256", confirmSecret()).update(payload).digest("hex");
  return Buffer.from(`${payload}.${sig}`)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

export function confirmParse(token: string): { id: number; cawangan: number; exp: number } | null {
  if (!token) return null;
  const b64 = token.replace(/-/g, "+").replace(/_/g, "/");
  const padLen = b64.length % 4;
  const padded = padLen ? b64 + "=".repeat(4 - padLen) : b64;
  let decoded: string;
  try {
    decoded = Buffer.from(padded, "base64").toString("utf8");
  } catch {
    return null;
  }
  const parts = decoded.split(".");
  if (parts.length !== 4) return null;
  const [uid, cawangan, exp, sig] = parts;
  if (!/^\d+$/.test(uid) || !/^\d+$/.test(cawangan) || !/^\d+$/.test(exp)) return null;
  if (Number(exp) < Math.floor(Date.now() / 1000)) return null;
  const calc = crypto.createHmac("sha256", confirmSecret()).update(`${uid}.${cawangan}.${exp}`).digest("hex");
  const a = Buffer.from(calc);
  const b = Buffer.from(sig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  return { id: Number(uid), cawangan: Number(cawangan), exp: Number(exp) };
}

export async function hasAttachmentTable(): Promise<boolean> {
  const { hasTable } = await import("../db");
  return hasTable("attachment");
}

export async function columnOr(table: string, col: string, fallback: string): Promise<string> {
  return (await hasColumn(table, col)) ? col : fallback;
}

export async function formatDateFor2Name(): Promise<boolean> {
  return hasColumn("lokaliti", "2name");
}

export { q, q1 };
