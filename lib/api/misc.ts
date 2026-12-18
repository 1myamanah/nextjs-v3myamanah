import crypto from "crypto";
import fs from "fs";
import { q, q1, exec, hasColumn, hasTable, withTransaction } from "../db";
import { fail, failPayload, ok } from "../http";
import {
  Ctx,
  isAdmin,
  isManagement,
  lokalitiDescendantIds,
  logAction,
  projectRow,
  stats,
  statsScoped,
  userById,
} from "./core";
import { feePasswordError, firebaseEnabled, isEmail, mimeFor, uploadPath } from "./util";
import { uploadsDir } from "../session";
import { sessionForgetNonAdmin } from "../session";

async function systemAdminById(userId: number): Promise<any> {
  const user = await userById(userId);
  if (!user) fail("Pengguna tidak sah.", 400);
  if (String(user.type) !== "ADMIN") fail("Hanya pentadbir boleh mengakses tetapan sistem.", 403);
  return user;
}

async function projectFullRow(): Promise<any> {
  return (await q1("SELECT * FROM project ORDER BY id LIMIT 1")) || null;
}

async function systemSettingsPayload(): Promise<any> {
  const row = await projectFullRow();
  if (!row) return {};
  const str = (key: string) => String(row[key] ?? "").trim();
  let saEmail = "";
  try {
    const parsed = JSON.parse(str("firebase_service_account"));
    if (parsed && typeof parsed === "object") saEmail = String(parsed.client_email || "").trim();
  } catch {}
  return {
    id: Number(row.id),
    _live: str("_live"),
    iso: str("iso"),
    name: str("name"),
    version: str("version"),
    logo: str("logo"),
    smtp_host: str("smtp_host"),
    smtp_port: str("smtp_port"),
    smtp_email: str("smtp_email"),
    ftp_host: str("ftp_host"),
    ftp_port: str("ftp_port"),
    ftp_encryption: str("ftp_encryption"),
    ftp_username: str("ftp_username"),
    db_host: str("db_host"),
    db_name: str("db_name"),
    db_user: str("db_user"),
    ivoter_api_url: str("ivoter_api_url"),
    sisAhliV1_api_url: str("sisAhliV1_api_url"),
    firebase_project_id: str("firebase_project_id"),
    firebase_api_key: str("firebase_api_key"),
    firebase_auth_domain: str("firebase_auth_domain"),
    firebase_app_id: str("firebase_app_id"),
    firebase_sender_id: str("firebase_sender_id"),
    firebase_measurement_id: str("firebase_measurement_id"),
    firebase_service_account_email: saEmail,
    sqlconnect_service_id: str("sqlconnect_service_id"),
    sqlconnect_location: str("sqlconnect_location"),
    sqlconnect_instance_id: str("sqlconnect_instance_id"),
    sqlconnect_database: str("sqlconnect_database"),
    has_smtp_passw: str("smtp_passw") !== "",
    has_ftp_passw: str("ftp_passw") !== "",
    has_db_passw: str("db_passw") !== "",
    has_ivoter_api_key: str("ivoter_api_key") !== "",
    has_sisAhliV1_api_key: str("sisAhliV1_api_key") !== "",
    has_firebase_service_account: str("firebase_service_account") !== "",
    firebase_enabled: await firebaseEnabled(),
  };
}

async function managementActor(body: any): Promise<any> {
  const actor = await userById(Number(body.user || 0));
  if (!actor) fail("Akaun tidak ditemui.", 404);
  if (!isManagement(actor)) fail("Hanya pengurusan boleh mengurus aktiviti.", 403);
  return actor;
}

function parseBase64(value: string): Buffer | null {
  try {
    const clean = String(value || "").replace(/^data:[^;]+;base64,/, "").replace(/\s+/g, "");
    if (!clean) return null;
    return Buffer.from(clean, "base64");
  } catch {
    return null;
  }
}

export async function handle(ctx: Ctx): Promise<any> {
  const { method, path: p, segments } = ctx;
  const body = ctx.body || {};

  if (method === "GET" && segments.length === 3 && segments[0] === "upload" && ["avatar", "activity", "project", "aduan", "finance"].includes(segments[1])) {
    const sub = segments[1];
    const file = String(segments[2] || "").replace(/[^A-Za-z0-9._\-]/g, "");
    if (!file || file.includes("..")) fail("Fail tidak ditemui.", 404);
    const fp = uploadPath(sub, file);
    if (!fp || !fs.existsSync(fp) || !fs.statSync(fp).isFile()) fail("Fail tidak ditemui.", 404);
    const bytes = fs.readFileSync(fp);
    return new Response(new Uint8Array(bytes), {
      status: 200,
      headers: {
        "Content-Type": mimeFor(file),
        "Cache-Control": "public, max-age=3600",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }

  if (method === "GET" && p === "/project/logo") {
    const kind = String(ctx.query.get("kind") || "");
    const field = kind === "owner" ? "owner_logo" : "logo";
    const pr = await projectRow();
    const logo = String(pr?.[field] || "").trim().split(/[\\/]/).pop() || "";
    const ext = (logo.split(".").pop() || "").toLowerCase();
    const mimes: Record<string, string> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp" };
    if (logo === "" || !mimes[ext]) fail("Logo tidak ditemui.", 404);
    for (const fp of [uploadPath("project", logo), uploadPath("", logo), `${process.cwd()}/public/images/${logo}`]) {
      if (fp && fs.existsSync(fp) && fs.statSync(fp).isFile()) {
        const bytes = fs.readFileSync(fp);
        return new Response(new Uint8Array(bytes), {
          status: 200,
          headers: {
            "Content-Type": mimes[ext],
            "Cache-Control": "public, max-age=86400",
            "Content-Length": String(bytes.length),
            "X-Content-Type-Options": "nosniff",
          },
        });
      }
    }
    fail("Logo tidak ditemui.", 404);
  }

  if (method === "POST" && p === "/project/logo") {
    const actor = ctx.auth;
    if (!actor) fail("Sesi log masuk diperlukan.", 401);
    const kind = String(body.kind ?? "") === "owner" ? "owner" : "project";
    if (kind === "owner" && !isManagement(actor)) fail("Anda tiada kebenaran mengemas kini logo organisasi.", 403);
    if (kind === "project" && !isAdmin(actor)) fail("Hanya pentadbir boleh mengemas kini logo sistem.", 403);
    let raw = String(body.data ?? "").trim();
    let mime = "";
    const m = raw.match(/^data:(image\/(?:jpeg|png|webp));base64,/);
    if (m) {
      mime = m[1];
      raw = raw.slice(m[0].length);
    }
    const bytes = Buffer.from(raw, "base64");
    if (!bytes.length || bytes.length < 500 || bytes.length > 3 * 1024 * 1024) {
      fail("Imej logo tidak sah (maksimum 3MB).", 422);
    }
    const valid: Record<string, [string, number[]]> = {
      "image/jpeg": ["jpg", [0xff, 0xd8, 0xff]],
      "image/png": ["png", [0x89, 0x50, 0x4e, 0x47]],
      "image/webp": ["webp", [0x52, 0x49, 0x46, 0x46]],
    };
    const spec = valid[mime];
    if (!spec || !spec[1].every((b, i) => bytes[i] === b) || (mime === "image/webp" && bytes.toString("ascii", 8, 12) !== "WEBP")) {
      fail("Format logo mesti JPG, PNG atau WEBP.", 422);
    }
    const dir = uploadsDir("project");
    const field = kind === "owner" ? "owner_logo" : "logo";
    const file = `${kind}_logo_${crypto.randomBytes(6).toString("hex")}.${spec[0]}`;
    fs.writeFileSync(`${dir}/${file}`, bytes);
    const pr = await projectFullRow();
    if (!pr) fail("Rekod projek tidak ditemui.", 404);
    const old = String(pr[field] || "").trim().split(/[\\/]/).pop() || "";
    await exec(`UPDATE project SET \`${field}\` = ? WHERE id = ?`, [file, Number(pr.id)]);
    if (old !== "" && old !== file && fs.existsSync(`${dir}/${old}`)) {
      try {
        fs.unlinkSync(`${dir}/${old}`);
      } catch {}
    }
    await logAction("project", Number(pr.id), "EDIT", Number(actor.id));
    return ok({ logo: file, kind });
  }

  if (method === "GET" && p === "/project") {
    return ok({ project: await projectRow() });
  }

  if (method === "GET" && p === "/system/settings") {
    await systemAdminById(Number(ctx.query.get("user") || 0));
    return ok({ settings: await systemSettingsPayload() });
  }

  if (method === "POST" && p === "/system/live") {
    const actor = await systemAdminById(Number(body.user || 0));
    const passError = await feePasswordError(Number(actor.id), String(body.password ?? ""));
    if (passError) failPayload(422, { error: "Kata laluan tidak sah.", errors: { password: passError } });
    const live = String(body.live ?? "").trim().toUpperCase() === "NO" ? "NO" : "YES";
    const pr = await projectFullRow();
    if (!pr) fail("Rekod projek tidak ditemui.", 404);
    await exec("UPDATE project SET `_live` = ? WHERE id = ?", [live, Number(pr.id)]);
    if (live === "NO") sessionForgetNonAdmin("ADMIN");
    await logAction("project", Number(pr.id), "EDIT", Number(actor.id));
    return ok({ settings: await systemSettingsPayload() });
  }

  if (method === "POST" && p === "/system/basic") {
    const actor = await systemAdminById(Number(body.user || 0));
    const passError = await feePasswordError(Number(actor.id), String(body.password ?? ""));
    const errors: Record<string, string> = {};
    if (passError) errors.password = passError;
    const iso = String(body.iso ?? "").trim();
    const name = String(body.name ?? "").trim();
    const version = String(body.version ?? "").trim();
    const fields: Record<string, string> = {};
    for (const key of [
      "smtp_host",
      "smtp_port",
      "smtp_email",
      "ftp_host",
      "ftp_port",
      "ftp_encryption",
      "ftp_username",
      "db_host",
      "db_name",
      "db_user",
    ]) {
      fields[key] = String(body[key] ?? "").trim();
    }
    for (const [key, value] of Object.entries({ iso, name, version })) {
      if (value === "") errors[key] = "Medan ini diperlukan.";
      else if (value.length > 50) errors[key] = "Maksimum 50 aksara.";
    }
    for (const [key, value] of Object.entries(fields)) {
      if (value.length > 50) errors[key] = "Maksimum 50 aksara.";
    }
    if (fields.smtp_email !== "" && !isEmail(fields.smtp_email)) errors.smtp_email = "Format e-mel tidak sah.";
    for (const key of ["smtp_port", "ftp_port"]) {
      if (fields[key] !== "" && !/^[0-9]{1,5}$/.test(fields[key])) errors[key] = "Nombor port tidak sah.";
    }
    for (const key of ["smtp_passw", "ftp_passw", "db_passw"]) {
      if (String(body[key] ?? "").trim().length > 50) errors[key] = "Maksimum 50 aksara.";
    }
    if (Object.keys(errors).length) failPayload(422, { error: "Sila semak tetapan asas.", errors });
    const sets = ["iso = ?", "name = ?", "version = ?"];
    const params: any[] = [iso, name, version];
    for (const [key, value] of Object.entries(fields)) {
      sets.push(`${key} = ?`);
      params.push(value);
    }
    for (const key of ["smtp_passw", "ftp_passw", "db_passw"]) {
      const value = String(body[key] ?? "").trim();
      if (value !== "") {
        sets.push(`${key} = ?`);
        params.push(value);
      }
    }
    const pr = await projectFullRow();
    if (!pr) fail("Rekod projek tidak ditemui.", 404);
    params.push(Number(pr.id));
    await exec(`UPDATE project SET ${sets.join(", ")} WHERE id = ?`, params);
    await logAction("project", Number(pr.id), "EDIT", Number(actor.id));
    return ok({ settings: await systemSettingsPayload() });
  }

  if (method === "POST" && p === "/system/firebase") {
    const actor = await systemAdminById(Number(body.user || 0));
    const passError = await feePasswordError(Number(actor.id), String(body.password ?? ""));
    const errors: Record<string, string> = {};
    if (passError) errors.password = passError;
    if (!(await hasColumn("project", "firebase_project_id"))) {
      fail("Jalankan migrasi firebase_migration.sql pada pangkalan data terlebih dahulu.", 503);
    }
    const fields: Record<string, string> = {};
    for (const key of [
      "firebase_project_id",
      "firebase_api_key",
      "firebase_auth_domain",
      "firebase_app_id",
      "firebase_sender_id",
      "firebase_measurement_id",
      "sqlconnect_service_id",
      "sqlconnect_location",
      "sqlconnect_instance_id",
      "sqlconnect_database",
    ]) {
      fields[key] = String(body[key] ?? "").trim();
      if (fields[key].length > 255) errors[key] = "Maksimum 255 aksara.";
    }
    const serviceAccount = String(body.firebase_service_account ?? "").trim();
    if (serviceAccount !== "") {
      let decoded: any = null;
      try {
        decoded = JSON.parse(serviceAccount);
      } catch {}
      if (!decoded || typeof decoded !== "object" || String(decoded.client_email || "").trim() === "" || String(decoded.private_key || "").trim() === "") {
        errors.firebase_service_account = "JSON service account mesti mengandungi client_email dan private_key.";
      } else if (serviceAccount.length > 16000) {
        errors.firebase_service_account = "Saiz service account terlalu besar.";
      }
    }
    if (Object.keys(errors).length) failPayload(422, { error: "Sila semak tetapan Firebase.", errors });
    const sets: string[] = [];
    const params: any[] = [];
    for (const [key, value] of Object.entries(fields)) {
      sets.push(`${key} = ?`);
      params.push(value);
    }
    if (serviceAccount !== "") {
      sets.push("firebase_service_account = ?");
      params.push(serviceAccount);
    }
    const pr = await projectFullRow();
    if (!pr) fail("Rekod projek tidak ditemui.", 404);
    params.push(Number(pr.id));
    await exec(`UPDATE project SET ${sets.join(", ")} WHERE id = ?`, params);
    await logAction("project", Number(pr.id), "EDIT", Number(actor.id));
    return ok({ settings: await systemSettingsPayload() });
  }

  if (method === "POST" && p === "/system/apis") {
    const actor = await systemAdminById(Number(body.user || 0));
    const passError = await feePasswordError(Number(actor.id), String(body.password ?? ""));
    const errors: Record<string, string> = {};
    if (passError) errors.password = passError;
    const ivoterUrl = String(body.ivoter_api_url ?? "").trim();
    const sisUrl = String(body.sisAhliV1_api_url ?? "").trim();
    const ivoterKey = String(body.ivoter_api_key ?? "").trim();
    const sisKey = String(body.sisAhliV1_api_key ?? "").trim();
    for (const [key, value] of Object.entries({ ivoter_api_url: ivoterUrl, sisAhliV1_api_url: sisUrl })) {
      if (value.length > 255) errors[key] = "Maksimum 255 aksara.";
      else if (value !== "" && !/^https?:\/\//i.test(value)) errors[key] = "URL mesti bermula dengan http:// atau https://.";
    }
    for (const [key, value] of Object.entries({ ivoter_api_key: ivoterKey, sisAhliV1_api_key: sisKey })) {
      if (value.length > 255) errors[key] = "Maksimum 255 aksara.";
    }
    if (Object.keys(errors).length) failPayload(422, { error: "Sila semak tetapan API.", errors });
    const sets = ["ivoter_api_url = ?", "sisAhliV1_api_url = ?"];
    const params: any[] = [ivoterUrl, sisUrl];
    if (ivoterKey !== "") {
      sets.push("ivoter_api_key = ?");
      params.push(ivoterKey);
    }
    if (sisKey !== "") {
      sets.push("sisAhliV1_api_key = ?");
      params.push(sisKey);
    }
    const pr = await projectFullRow();
    if (!pr) fail("Rekod projek tidak ditemui.", 404);
    params.push(Number(pr.id));
    await exec(`UPDATE project SET ${sets.join(", ")} WHERE id = ?`, params);
    await logAction("project", Number(pr.id), "EDIT", Number(actor.id));
    return ok({ settings: await systemSettingsPayload() });
  }

  if (method === "POST" && p === "/project/owner") {
    const actor = ctx.auth;
    if (!actor) fail("Sesi log masuk diperlukan.", 401);
    if (!isManagement(actor)) fail("Anda tiada kebenaran mengemas kini maklumat organisasi.", 403);
    const errors: Record<string, string> = {};
    const cut = (v: any) => String(v ?? "").trim().slice(0, 50);
    const ownerName = cut(body.owner_name);
    const ownerRefNo = cut(body.owner_ref_no);
    const ownerTel = cut(body.owner_tel);
    const ownerEmail = cut(body.owner_email);
    const ownerWeb = cut(body.owner_web);
    const ownerAddress = String(body.owner_address ?? "").trim();
    if (ownerName === "") errors.owner_name = "Masukkan nama organisasi.";
    if (ownerTel === "") errors.owner_tel = "Masukkan no. telefon.";
    if (ownerEmail === "" || !isEmail(ownerEmail)) errors.owner_email = "Masukkan alamat e-mel yang sah.";
    if (ownerAddress === "") errors.owner_address = "Masukkan alamat berdaftar.";
    const passError = await feePasswordError(Number(actor.id), String(body.password ?? ""));
    if (passError) errors.password = passError;
    if (Object.keys(errors).length) failPayload(422, { error: "Sila semak maklumat organisasi.", errors });
    const pr = await projectFullRow();
    if (!pr) fail("Rekod projek tidak ditemui.", 404);
    await exec(
      `UPDATE project SET owner_name = ?, owner_ref_no = ?, owner_tel = ?, owner_email = ?, owner_web = ?, owner_address = ? WHERE id = ?`,
      [ownerName, ownerRefNo, ownerTel, ownerEmail, ownerWeb, ownerAddress, Number(pr.id)]
    );
    await logAction("project", Number(pr.id), "EDIT", Number(actor.id));
    return ok({ project: await projectRow() });
  }

  if (method === "GET" && p === "/stats") {
    return ok(ctx.scope > 0 ? await statsScoped(ctx.scope) : await stats());
  }

  if (method === "GET" && p === "/complaints") {
    const where: string[] = [];
    const params: any[] = [];
    const kw = String(ctx.query.get("q") || "").trim();
    if (kw !== "") {
      where.push("(a.ref_no LIKE ? OR a.note LIKE ? OR u.name LIKE ?)");
      const like = `%${kw}%`;
      params.push(like, like, like);
    }
    const status = String(ctx.query.get("status") || "").trim().toUpperCase();
    if (["NEW", "ON PROGRESS", "COMPLETED", "HOLD"].includes(status)) {
      where.push("a.status = ?");
      params.push(status);
    }
    const type = String(ctx.query.get("type") || "").trim().toUpperCase();
    if (["TERBUKA", "SYSTEM", "DISPLIN", "ORGANISASI"].includes(type)) {
      where.push("a.type = ?");
      params.push(type);
    }
    let user = Number(ctx.query.get("user") || 0);
    if (!isManagement(ctx.auth)) {
      const selfId = Number(ctx.auth?.id || 0);
      if (user > 0 && user !== selfId) fail("Anda tiada kebenaran mengakses aduan pengguna lain.", 403);
      user = selfId;
    }
    if (user > 0) {
      where.push("a.user = ?");
      params.push(user);
    }
    const lokaliti = Number(ctx.query.get("lokaliti") || 0);
    if (lokaliti > 0) {
      where.push("a.user IN (SELECT lp.user FROM lokaliti_people lp WHERE lp.lokaliti = ? AND lp.status = 'ACTIVE')");
      params.push(lokaliti);
    }
    if (ctx.scope > 0) {
      const scopeIds = await lokalitiDescendantIds(ctx.scope);
      if (!scopeIds.length) where.push("1 = 0");
      else {
        where.push(
          `a.user IN (SELECT lp4.user FROM lokaliti_people lp4 WHERE lp4.status = 'ACTIVE' AND lp4.lokaliti IN (${scopeIds.map(() => "?").join(",")}))`
        );
        params.push(...scopeIds);
      }
    }
    const limit = Math.max(1, Math.min(Number(ctx.query.get("limit") || 200), 500));
    const rows = await q(
      `SELECT a.id, a.ref_no, a.type, a.status, a.urgency, a.pic,
              DATE_FORMAT(a.date, '%Y-%m-%d %H:%i:%s') AS date, a.note,
              u.name AS complainant, p.name AS officer,
              (SELECT att.file FROM attachment att WHERE att.table_name = 'aduan' AND att.table_id = a.id ORDER BY att.id DESC LIMIT 1) AS attach
       FROM aduan a LEFT JOIN user u ON u.id = a.user LEFT JOIN user p ON p.id = a.pic
       ${where.length ? "WHERE " + where.join(" AND ") : ""}
       ORDER BY a.date DESC, a.id DESC LIMIT ${limit}`,
      params
    );
    return ok({ complaints: rows });
  }

  if (method === "GET" && p === "/complaint") {
    const id = Number(ctx.query.get("id") || 0);
    if (id <= 0) fail("Aduan tidak sah.", 400);
    const complaint = await q1(
      `SELECT a.id, a.ref_no, a.type, a.status, a.urgency, a.pic,
              DATE_FORMAT(a.date, '%Y-%m-%d %H:%i:%s') AS date, a.note,
              u.name AS complainant, p.name AS officer,
              (SELECT att.file FROM attachment att WHERE att.table_name = 'aduan' AND att.table_id = a.id ORDER BY att.id DESC LIMIT 1) AS attach
       FROM aduan a LEFT JOIN user u ON u.id = a.user LEFT JOIN user p ON p.id = a.pic
       WHERE a.id = ? LIMIT 1`,
      [id]
    );
    if (!complaint) fail("Aduan tidak ditemui.", 404);
    if (!isManagement(ctx.auth)) {
      const owner = await q1("SELECT user FROM aduan WHERE id = ? LIMIT 1", [id]);
      if (Number(owner?.user || 0) !== Number(ctx.auth?.id || 0)) fail("Anda tiada kebenaran mengakses aduan ini.", 403);
    }
    const replies = await q(
      `SELECT r.id, DATE_FORMAT(r.date, '%Y-%m-%d %H:%i:%s') AS date, r.note, u.name AS user
       FROM aduan_reply r LEFT JOIN user u ON u.id = r.user
       WHERE r.aduan = ? ORDER BY r.date ASC, r.id ASC`,
      [id]
    );
    return ok({ complaint, replies });
  }

  if (method === "GET" && p === "/notifications") {
    if (!isManagement(ctx.auth)) fail("Anda tiada kebenaran mengakses senarai notifikasi.", 403);
    const type = String(ctx.query.get("type") || "").trim().toUpperCase();
    const limit = Math.max(1, Math.min(Number(ctx.query.get("limit") || 200), 500));
    const where: string[] = [];
    const params: any[] = [];
    if (["ANN", "SYSTEM", "TINDAKAN", "PENA PIMPINAN"].includes(type)) {
      where.push("n.type = ?");
      params.push(type);
    }
    const rows = await q(
      `SELECT n.id, n.ref_no, n.type, n.title, n.note,
              DATE_FORMAT(n.reg_date, '%Y-%m-%d %H:%i:%s') AS date, u.name AS sender,
              (SELECT COUNT(*) FROM noti_send s WHERE s.noti = n.id) AS recipients,
              (SELECT COUNT(*) FROM noti_send s WHERE s.noti = n.id AND s._read IS NOT NULL) AS read_count
       FROM noti n LEFT JOIN user u ON u.id = n.reg_user
       ${where.length ? "WHERE " + where.join(" AND ") : ""}
       ORDER BY n.reg_date DESC, n.id DESC LIMIT ${limit}`,
      params
    );
    return ok({ notifications: rows });
  }

  if (method === "GET" && p === "/notification") {
    if (!isManagement(ctx.auth)) fail("Anda tiada kebenaran mengakses notifikasi ini.", 403);
    const id = Number(ctx.query.get("id") || 0);
    if (id <= 0) fail("Notifikasi tidak sah.", 400);
    const notification = await q1(
      `SELECT n.id, n.ref_no, n.type, n.title, n.note, DATE_FORMAT(n.reg_date, '%Y-%m-%d %H:%i:%s') AS date,
              n.reg_user, u.name AS sender
       FROM noti n LEFT JOIN user u ON u.id = n.reg_user WHERE n.id = ? LIMIT 1`,
      [id]
    );
    if (!notification) fail("Notifikasi tidak ditemui.", 404);
    const sends = await q(
      `SELECT s.id, s.user, u.name, u.email, DATE_FORMAT(s._sent, '%Y-%m-%d %H:%i:%s') AS sent,
              DATE_FORMAT(s._read, '%Y-%m-%d %H:%i:%s') AS read_at
       FROM noti_send s LEFT JOIN user u ON u.id = s.user
       WHERE s.noti = ? ORDER BY s.id ASC`,
      [id]
    );
    return ok({ notification, sends });
  }

  if (method === "GET" && p === "/notifications/mine") {
    const user = Number(ctx.query.get("user") || 0);
    if (user <= 0) fail("Pengguna tidak sah.", 400);
    const rows = await q(
      `SELECT n.id, n.ref_no, n.type, n.title, n.note,
              DATE_FORMAT(n.reg_date, '%Y-%m-%d %H:%i:%s') AS date,
              DATE_FORMAT(s._sent, '%Y-%m-%d %H:%i:%s') AS sent,
              DATE_FORMAT(s._read, '%Y-%m-%d %H:%i:%s') AS read_at
       FROM noti_send s JOIN noti n ON n.id = s.noti
       WHERE s.user = ? ORDER BY n.reg_date DESC, n.id DESC LIMIT 50`,
      [user]
    );
    return ok({ notifications: rows });
  }

  if (method === "POST" && p === "/notification/read") {
    const user = Number(body.user || 0);
    const id = Number(body.id || 0);
    if (user <= 0 || !(await userById(user))) fail("Pengguna tidak sah.", 400);
    if (id <= 0) fail("Notifikasi tidak sah.", 400);
    await exec("UPDATE noti_send SET _read = NOW() WHERE noti = ? AND user = ? AND _read IS NULL", [id, user]);
    await logAction("noti_send", id, "EDIT", user);
    return ok({ ok: true });
  }

  if (method === "GET" && p === "/push/pending") {
    const user = Number(ctx.query.get("user") || 0);
    if (user <= 0 || !(await userById(user))) fail("Pengguna tidak sah.", 400);
    if (!(await hasTable("noti_push"))) return ok({ pushes: [] });
    const pushes = await q(
      `SELECT id, noti, title, body, DATE_FORMAT(_queued, '%Y-%m-%d %H:%i:%s') AS date
       FROM noti_push WHERE user = ? AND _delivered IS NULL ORDER BY id ASC LIMIT 50`,
      [user]
    );
    if (pushes.length) {
      const ids = pushes.map((r) => Number(r.id));
      await exec(`UPDATE noti_push SET _delivered = NOW() WHERE id IN (${ids.map(() => "?").join(",")})`, ids);
    }
    return ok({ pushes });
  }

  if (method === "POST" && p === "/complaint/save") {
    const actor = await managementActor(body);
    const title = String(body.title ?? "").trim();
    const description = String(body.description ?? "").trim();
    let type = String(body.type ?? "TERBUKA").trim().toUpperCase();
    let urgency = String(body.urgency ?? "NORMAL").trim().toUpperCase();
    const errors: Record<string, string> = {};
    if (title.length < 3) errors.title = "Masukkan tajuk aduan sekurang-kurangnya 3 aksara.";
    if (description.length < 3) errors.description = "Masukkan butiran aduan sekurang-kurangnya 3 aksara.";
    if (!["TERBUKA", "SYSTEM", "DISPLIN", "ORGANISASI"].includes(type)) type = "TERBUKA";
    if (!["NORMAL", "URGENT", "EMERGENCY", ""].includes(urgency)) urgency = "NORMAL";
    const attachName = String(body.attachment_name ?? "").trim();
    const attachData = String(body.attachment_data ?? "");
    let attachFile = "";
    let attachBytes: Buffer | null = null;
    if (attachName !== "" || attachData !== "") {
      const safeName = (attachName.replace(/[\r\n"\\]/g, "").split(/[\\/]/).pop() || "").trim();
      const bytes = parseBase64(attachData);
      if (safeName === "" || !bytes || !bytes.length) errors.attachment = "Lampiran tidak sah.";
      else if (bytes.length > 8 * 1024 * 1024) errors.attachment = "Saiz lampiran melebihi 8MB.";
      else {
        let ext = safeName.includes(".") ? safeName.split(".").pop()!.toLowerCase() : "";
        if (!/^[a-z0-9]{1,8}$/.test(ext)) ext = "bin";
        attachFile = `adu_${crypto.randomBytes(6).toString("hex")}.${ext}`;
        attachBytes = bytes;
      }
    }
    if (Object.keys(errors).length) failPayload(422, { error: "Sila semak maklumat aduan.", errors });
    const year = new Date().getFullYear();
    let ref = "";
    for (let i = 0; i < 50; i++) {
      const candidate = `ADUAN/${year}/${String(crypto.randomInt(0, 100000)).padStart(5, "0")}`;
      const chk = await q1("SELECT COUNT(*) AS c FROM aduan WHERE ref_no = ?", [candidate]);
      if (Number(chk?.c || 0) === 0) {
        ref = candidate;
        break;
      }
    }
    if (ref === "") ref = `ADUAN/${year}/${String(crypto.randomInt(0, 100000)).padStart(5, "0")}`;
    const r = await exec(
      "INSERT INTO aduan (status, urgency, type, ref_no, user, pic, date, note) VALUES ('NEW', ?, ?, ?, ?, 0, NOW(), ?)",
      [urgency, type, ref, Number(actor.id), title + "\n\n" + description]
    );
    const newId = Number(r.insertId);
    await logAction("aduan", newId, "ADD", Number(actor.id));
    if (attachFile !== "" && attachBytes) {
      fs.writeFileSync(uploadPath("aduan", attachFile) || `${uploadsDir("aduan")}/${attachFile}`, attachBytes);
      await exec("INSERT INTO attachment (table_name, table_id, user, file) VALUES ('aduan', ?, ?, ?)", [
        newId,
        Number(actor.id),
        attachFile,
      ]);
    }
    return ok({ ok: true, id: newId, ref });
  }

  if (method === "POST" && p === "/complaint/update") {
    const actor = await managementActor(body);
    const id = Number(body.id || 0);
    if (id <= 0) fail("Aduan tidak sah.", 400);
    if (!(await q1("SELECT id FROM aduan WHERE id = ?", [id]))) fail("Aduan tidak ditemui.", 404);
    const type = String(body.type ?? "").trim().toUpperCase();
    const urgency = String(body.urgency ?? "").trim().toUpperCase();
    const status = String(body.status ?? "").trim().toUpperCase();
    const pic = Number(body.pic || 0);
    const errors: Record<string, string> = {};
    if (!["TERBUKA", "SYSTEM", "DISPLIN", "ORGANISASI"].includes(type)) errors.type = "Kategori tidak sah.";
    if (!["NORMAL", "URGENT", "EMERGENCY", ""].includes(urgency)) errors.urgency = "Keutamaan tidak sah.";
    if (!["NEW", "ON PROGRESS", "COMPLETED", "HOLD"].includes(status)) errors.status = "Status tidak sah.";
    if (pic > 0 && !(await userById(pic))) errors.pic = "Pegawai tidak ditemui.";
    else if (pic < 0) errors.pic = "Pegawai tidak sah.";
    if (Object.keys(errors).length) failPayload(422, { error: "Sila semak maklumat aduan.", errors });
    await exec("UPDATE aduan SET type = ?, urgency = ?, status = ?, pic = ? WHERE id = ?", [type, urgency, status, pic, id]);
    await logAction("aduan", id, "EDIT", Number(actor.id));
    return ok({ ok: true });
  }

  if (method === "POST" && p === "/complaint/reply") {
    const actor = await managementActor(body);
    const id = Number(body.id || 0);
    const note = String(body.note ?? "").trim();
    if (id <= 0) fail("Aduan tidak sah.", 400);
    if (note.length < 3) {
      failPayload(422, { error: "Sila semak tindakan.", errors: { note: "Masukkan catatan tindakan sekurang-kurangnya 3 aksara." } });
    }
    if (!(await q1("SELECT id FROM aduan WHERE id = ?", [id]))) fail("Aduan tidak ditemui.", 404);
    const r = await exec("INSERT INTO aduan_reply (aduan, user, note) VALUES (?, ?, ?)", [id, Number(actor.id), note]);
    const replyId = Number(r.insertId);
    await logAction("aduan_reply", replyId, "ADD", Number(actor.id));
    return ok({ ok: true, id: replyId });
  }

  if (method === "GET" && p === "/backup/download") {
    await systemAdminById(Number(ctx.auth?.id || 0));
    const { db } = await import("../db");
    const pool = db();
    const [tableRows] = await pool.query("SHOW FULL TABLES WHERE Table_type = 'BASE TABLE'");
    const tables = (tableRows as any[]).map((row) => String(Object.values(row)[0]));
    const quote = (value: string | null): string => {
      if (value === null) return "NULL";
      const escaped = value
        .replace(/\\/g, "\\\\")
        .replace(/\0/g, "\\0")
        .replace(/\n/g, "\\n")
        .replace(/\r/g, "\\r")
        .replace(/\x1a/g, "\\Z")
        .replace(/'/g, "\\'");
      return `'${escaped}'`;
    };
    const now = new Date();
    const p2 = (x: number) => String(x).padStart(2, "0");
    const stamp = `${now.getFullYear()}-${p2(now.getMonth() + 1)}-${p2(now.getDate())} ${p2(now.getHours())}:${p2(now.getMinutes())}:${p2(now.getSeconds())}`;
    const lines: string[] = [
      "-- MYAMANAH BACKUP",
      "-- Generated: " + stamp,
      "SET NAMES utf8mb4;",
      "SET FOREIGN_KEY_CHECKS=0;",
    ];
    for (const table of tables) {
      const safeTable = table.replace(/`/g, "``");
      const [createRows] = await pool.query(`SHOW CREATE TABLE \`${safeTable}\``);
      const createRow: any = (createRows as any[])[0] || {};
      let ddl = String(createRow["Create Table"] || "");
      if (ddl === "") continue;
      ddl = ddl.replace(/[\r\n\t]/g, " ");
      lines.push(`DROP TABLE IF EXISTS \`${table.replace(/`/g, "``")}\`;`);
      lines.push(ddl + ";");
      const [rows] = await pool.query({ sql: `SELECT * FROM \`${safeTable}\``, rowsAsArray: false });
      let cols: string[] | null = null;
      for (const row of rows as any[]) {
        if (cols === null) cols = Object.keys(row);
        const values = cols.map((col) => {
          const v = row[col];
          if (v === null || v === undefined) return "NULL";
          if (Buffer.isBuffer(v)) return quote(v.toString("utf8"));
          if (v instanceof Date) {
            const q2 = (x: number) => String(x).padStart(2, "0");
            return quote(
              `${v.getFullYear()}-${q2(v.getMonth() + 1)}-${q2(v.getDate())} ${q2(v.getHours())}:${q2(v.getMinutes())}:${q2(v.getSeconds())}`
            );
          }
          return quote(String(v));
        });
        lines.push(`INSERT INTO \`${table.replace(/`/g, "``")}\` (\`${cols.map((c) => c.replace(/`/g, "``")).join("`, `")}\`) VALUES (${values.join(", ")});`);
      }
    }
    lines.push("SET FOREIGN_KEY_CHECKS=1;");
    const sql = lines.join("\n") + "\n";
    const bytes = Buffer.from(sql, "utf8");
    const fileStamp = `${now.getFullYear()}${p2(now.getMonth() + 1)}${p2(now.getDate())}_${p2(now.getHours())}${p2(now.getMinutes())}${p2(now.getSeconds())}`;
    return new Response(new Uint8Array(bytes), {
      status: 200,
      headers: {
        "Content-Type": "application/sql; charset=utf-8",
        "Content-Disposition": `attachment; filename="myamanah_backup_${fileStamp}.sql"`,
        "Content-Length": String(bytes.length),
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }

  if (method === "POST" && p === "/backup/restore") {
    const actor = await managementActor(body);
    const passError = await feePasswordError(Number(actor.id), String(body.password ?? ""));
    if (passError) failPayload(422, { error: "Kata laluan tidak sah.", errors: { password: passError } });
    const bytes = parseBase64(String(body.data ?? ""));
    if (!bytes || bytes.toString("utf8").trim() === "") fail("Fail sandaran tidak sah.", 422);
    if (bytes.length > 40 * 1024 * 1024) fail("Saiz fail sandaran melebihi 40MB.", 422);
    const text = bytes.toString("utf8");
    if (!text.replace(/^\s+/, "").startsWith("-- MYAMANAH BACKUP")) fail("Fail ini bukan sandaran MYAMANAH yang sah.", 422);
    const { db } = await import("../db");
    const pool = db();
    let statements = 0;
    await pool.query("SET FOREIGN_KEY_CHECKS=0");
    try {
      for (const rawLine of text.split(/\r\n|\r|\n/)) {
        const line = rawLine.trim();
        if (line === "" || line.startsWith("--") || !line.endsWith(";")) continue;
        await pool.query(line);
        statements++;
      }
    } catch (e) {
      console.error("MYAMANAH restore failed:", e);
      try {
        await pool.query("SET FOREIGN_KEY_CHECKS=1");
      } catch {}
      fail("Pemulihan sandaran gagal. Fail mungkin tidak lengkap.", 500);
    }
    await pool.query("SET FOREIGN_KEY_CHECKS=1");
    await logAction("backup", 0, "EDIT", Number(actor.id));
    return ok({ restored: true, statements });
  }

  return null;
}
