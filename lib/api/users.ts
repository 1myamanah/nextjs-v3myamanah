import fs from "fs";
import { q, q1, exec, hasColumn, hasTable, tableColumns, withTransaction } from "../db";
import { fail, failPayload, ok } from "../http";
import {
  ACTIVITY_MANAGEMENT_TYPES,
  Ctx,
  activityScopeIds,
  authTargetUser,
  currentLokalitiId,
  isManagement,
  lokalitiDescendantIds,
  lokalitiMaps,
  loginPayload,
  logAction,
  maintenanceError,
  membershipCurrentSql,
  name2Select,
  projectLive,
  projectRow,
  userById,
  userSelect,
} from "./core";
import {
  feePasswordError,
  hashPassword,
  isEmail,
  isGmail,
  mimeFor,
  pad,
  passwordMatches,
  phoneDigits,
  randomPassword,
  saveUpload,
  smtpSend,
  uploadPath,
} from "./util";
import { throttleCheck, throttleHit } from "../session";

async function isoSelect(alias: string): Promise<string> {
  return (await hasColumn("lokaliti", "iso")) ? `\`${alias}\`.iso` : "'' AS iso";
}

async function systemAdmin(userId: number): Promise<any> {
  const user = await userById(userId);
  if (!user) fail("Pengguna tidak sah.", 400);
  if (String(user.type) !== "ADMIN") fail("Hanya pentadbir boleh mengakses tetapan sistem.", 403);
  return user;
}

async function managementActor(userId: number): Promise<any> {
  const actor = await userById(userId);
  if (!actor) fail("Akaun tidak ditemui.", 404);
  if (!isManagement(actor)) fail("Hanya pengurusan boleh mengurus aktiviti.", 403);
  return actor;
}

function fileResponse(filePath: string, mime: string, extra: Record<string, string> = {}): Response {
  const bytes = fs.readFileSync(filePath);
  return new Response(new Uint8Array(bytes), {
    status: 200,
    headers: {
      "Content-Type": mime,
      "Content-Length": String(bytes.length),
      "X-Content-Type-Options": "nosniff",
      ...extra,
    },
  });
}

function imageMime(file: string): string {
  if (file.endsWith(".png")) return "image/png";
  if (file.endsWith(".webp")) return "image/webp";
  return "image/jpeg";
}

function faceImageClean(raw: string): string {
  let v = String(raw || "").trim();
  if (v.startsWith("data:")) {
    const comma = v.indexOf(",");
    v = comma < 0 ? "" : v.slice(comma + 1);
  }
  return v.replace(/\s+/g, "");
}

function faceImageValid(image: string): boolean {
  if (image.length < 500 || image.length > 4000000) return false;
  for (const ch of image) {
    if (!/[A-Za-z0-9+/=]/.test(ch)) return false;
  }
  const bytes = Buffer.from(image, "base64");
  if (!bytes.length) return false;
  const jpg = bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const png = bytes.length > 4 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
  return jpg || png;
}

function faceVector(candidate: any): number[] | null {
  if (!Array.isArray(candidate)) return null;
  const vec: number[] = [];
  for (const v of candidate) {
    if (typeof v !== "number" || !Number.isFinite(v)) {
      if (v === null || v === "" || typeof v === "boolean") return null;
      const n = Number(v);
      if (!Number.isFinite(n)) return null;
      vec.push(n);
    } else vec.push(v);
  }
  return vec.length === 128 ? vec : null;
}

function faceTemplates(raw: string): number[][] {
  const text = String(raw || "").trim();
  if (!text) return [];
  try {
    const parsed = JSON.parse(text);
    if (Array.isArray(parsed) || (parsed && typeof parsed === "object")) {
      const list: any[] = parsed && !Array.isArray(parsed) && Array.isArray(parsed.templates) ? parsed.templates : Array.isArray(parsed) ? parsed : [];
      const out: number[][] = [];
      for (const item of list) {
        const v = faceVector(item);
        if (v) out.push(v);
      }
      return out;
    }
  } catch {}
  const parts = text.split(/[\s,]+/).map((x) => (x === "" ? NaN : Number(x)));
  const v = faceVector(parts);
  return v ? [v] : [];
}

function faceDistance(a: number[], b: number[]): number {
  let sum = 0;
  for (let i = 0; i < 128; i++) {
    const d = a[i] - b[i];
    sum += d * d;
  }
  return Math.sqrt(sum);
}

export async function handle(ctx: Ctx): Promise<any> {
  const { method, path: p, segments } = ctx;
  const body = ctx.body || {};

  if (method === "GET" && p === "/profile/ivoter") {
    const target = await authTargetUser(ctx, Number(ctx.query.get("user") || 0));
    const mykad = String(target.mykad || "").replace(/\D+/g, "");
    if (mykad === "") fail("MyKad belum didaftarkan pada profil anda.", 422);
    const cols = await tableColumns("project");
    if (!cols.has("ivoter_api_url") || !cols.has("ivoter_api_key")) fail("API iVoters belum dikonfigurasi.", 503);
    const cfg = (await q1("SELECT ivoter_api_url, ivoter_api_key FROM project ORDER BY id LIMIT 1")) || {};
    const base = String(cfg.ivoter_api_url || "").trim().replace(/\/+$/, "");
    const apiKey = String(cfg.ivoter_api_key || "").trim();
    if (base === "" || apiKey === "") fail("API iVoters belum dikonfigurasi.", 503);
    let status = 0;
    let text = "";
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 15000);
      const res = await fetch(`${base}/${encodeURIComponent(mykad)}`, {
        headers: { Accept: "application/json", "X-API-Key": apiKey },
        signal: ctrl.signal,
      });
      clearTimeout(timer);
      status = res.status;
      text = await res.text();
    } catch {
      fail("Perkhidmatan iVoters tidak dapat dihubungi. Sila cuba lagi.", 502);
    }
    if (status === 400 || status === 404 || status === 422) fail("Rekod iVoters tidak dijumpai untuk MyKad ini.", 404);
    if (status < 200 || status >= 300) fail("Perkhidmatan iVoters mengembalikan ralat.", 502);
    let record: any;
    try {
      record = JSON.parse(text);
    } catch {
      fail("Respons iVoters tidak sah.", 502);
    }
    if (!record || typeof record !== "object") fail("Respons iVoters tidak sah.", 502);
    return ok({ record, mykad });
  }

  if (method === "GET" && p === "/profile/lokaliti") {
    const target = await authTargetUser(ctx, Number(ctx.query.get("user") || 0));
    const userId = Number(target.id);
    const pendingRow = await q1(
      `SELECT l.name, DATE_FORMAT(COALESCE(NULLIF(lp.date_apply_transfer, '0000-00-00 00:00:00'), NULLIF(lp.date_approve_transfer, '0000-00-00 00:00:00')), '%Y-%m-%d') AS date
       FROM lokaliti_people lp
       JOIN lokaliti l ON l.id = lp.lokaliti
       WHERE lp.user = ? AND lp.status = 'WAITING'
             AND lp.id > COALESCE(
                 (SELECT MAX(x.id) FROM lokaliti_people x WHERE x.user = ? AND x.status = 'ACTIVE'),
                 (SELECT MAX(x.id) FROM lokaliti_people x WHERE x.user = ?))
       ORDER BY lp.id DESC LIMIT 1`,
      [userId, userId, userId]
    );
    const pending = pendingRow ? { name: String(pendingRow.name), date: String(pendingRow.date || "") } : null;
    const iso = await isoSelect("l");
    const n2 = await name2Select("l", "name2");
    const mapRow = (row: any) => ({
      id: Number(row.id),
      name: String(row.name || ""),
      name2: String(row.name2 || ""),
      iso: String(row.iso || ""),
      type_name: String(row.type_name || ""),
      role_name: String(row.role_name || ""),
      status: String(row.status || ""),
    });
    const activeRows = await q(
      `SELECT l.id, l.name, ${n2}, ${iso}, lt.name AS type_name, lp.status, r.name AS role_name
       FROM lokaliti_people lp
       JOIN lokaliti l ON l.id = lp.lokaliti
       LEFT JOIN lokaliti_type lt ON lt.id = l.type
       LEFT JOIN role r ON r.id = lp.role
       WHERE lp.user = ? AND lp.status = 'ACTIVE'
       ORDER BY lp.id DESC`,
      [userId]
    );
    const lokalitis: any[] = [];
    const seen = new Set<number>();
    for (const row of activeRows) {
      const lid = Number(row.id);
      if (seen.has(lid)) continue;
      seen.add(lid);
      lokalitis.push(mapRow(row));
    }
    if (!lokalitis.length) {
      const latest = await q1(
        `SELECT l.id, l.name, ${n2}, ${iso}, lt.name AS type_name, lp.status, r.name AS role_name
         FROM lokaliti_people lp
         JOIN lokaliti l ON l.id = lp.lokaliti
         LEFT JOIN lokaliti_type lt ON lt.id = l.type
         LEFT JOIN role r ON r.id = lp.role
         WHERE lp.user = ?
         ORDER BY lp.id DESC LIMIT 1`,
        [userId]
      );
      if (latest) lokalitis.push(mapRow(latest));
    }
    const lokalitiId = await currentLokalitiId(userId);
    if (lokalitiId <= 0) return ok({ lokaliti: null, setiausaha: null, pending, lokalitis });
    const lokaliti = await q1(
      `SELECT l.id, l.name, ${iso}, l.tel, l.email, l.address, lt.name AS type_name
       FROM lokaliti l
       LEFT JOIN lokaliti_type lt ON lt.id = l.type
       WHERE l.id = ? LIMIT 1`,
      [lokalitiId]
    );
    if (!lokaliti) return ok({ lokaliti: null, setiausaha: null, pending, lokalitis });
    const face = (await hasColumn("user", "face_registered_at")) ? "u.face_registered_at" : "NULL AS face_registered_at";
    const setRow = await q1(
      `SELECT u.id, u.name, u.tel, u.email, ${face}, r.name AS role_name
       FROM lokaliti_people lp
       JOIN user u ON u.id = lp.user
       LEFT JOIN role r ON r.id = lp.role
       WHERE lp.lokaliti = ? AND ${membershipCurrentSql("lp")}
             AND r.name LIKE '%SETIAUSAHA%'
       ORDER BY (r.name = 'SETIAUSAHA') DESC, (r.name LIKE 'SETIAUSAHA%') DESC, lp.id ASC
       LIMIT 1`,
      [lokalitiId]
    );
    return ok({
      lokaliti: {
        id: Number(lokaliti.id),
        name: String(lokaliti.name || ""),
        iso: String(lokaliti.iso || ""),
        type_name: String(lokaliti.type_name || ""),
        tel: String(lokaliti.tel || ""),
        email: String(lokaliti.email || ""),
        address: String(lokaliti.address || ""),
      },
      setiausaha: setRow
        ? {
            id: Number(setRow.id),
            name: String(setRow.name || ""),
            tel: String(setRow.tel || ""),
            email: String(setRow.email || ""),
            role_name: String(setRow.role_name || ""),
            face_registered_at: String(setRow.face_registered_at || ""),
          }
        : null,
      pending,
      lokalitis,
    });
  }

  if (method === "POST" && p === "/profile/lokaliti") {
    const userId = Number(body.user || 0);
    const user = await userById(userId);
    if (!user) fail("Akaun tidak ditemui.", 404);
    const rawIds = Array.isArray(body.lokalitis) ? body.lokalitis : [];
    const password = String(body.password ?? "");
    const errors: Record<string, string> = {};
    let targets: number[] = [];
    for (const raw of rawIds) {
      const id = Number(raw || 0);
      if (id > 0 && !targets.includes(id)) targets.push(id);
    }
    if (!targets.length) {
      errors.lokaliti = "Pilih sekurang-kurangnya satu pertubuhan baharu.";
    } else {
      const foundRows = await q(`SELECT id FROM lokaliti WHERE id IN (${targets.map(() => "?").join(",")})`, targets);
      const found = new Set(foundRows.map((r) => Number(r.id)));
      if (targets.some((t) => !found.has(t))) errors.lokaliti = "Pertubuhan tidak ditemui.";
    }
    if (password === "") {
      errors.password = "Masukkan kata laluan anda.";
    } else {
      const stored = String((await q1("SELECT passw FROM user WHERE id = ? LIMIT 1", [userId]))?.passw ?? "");
      if (!stored || !passwordMatches(password, stored)) errors.password = "Kata laluan tidak sah.";
    }
    const excuse = String(body.excuse ?? "").trim();
    if (excuse === "") errors.excuse = "Masukkan alasan pertukaran.";
    else if (excuse.length > 500) errors.excuse = "Alasan terlalu panjang (maksimum 500 aksara).";
    if (Object.keys(errors).length) failPayload(422, { error: "Sila semak maklumat pertukaran pertubuhan.", errors });
    const currentRows = await q("SELECT lokaliti FROM lokaliti_people WHERE user = ? AND status = 'ACTIVE'", [userId]);
    const currentIds = new Set(currentRows.map((r) => Number(r.lokaliti)));
    targets = targets.filter((t) => !currentIds.has(t));
    if (!targets.length) fail("Tiada pertukaran pertubuhan baharu dipilih.", 422);
    let roleId = Number((await q1("SELECT role FROM lokaliti_people WHERE user = ? ORDER BY id DESC LIMIT 1", [userId]))?.role || 0);
    if (roleId <= 0) roleId = Number((await q1("SELECT id FROM role WHERE iso = 'AHLI' ORDER BY id LIMIT 1"))?.id || 0);
    let firstLpId = 0;
    for (const lokalitiId of targets) {
      const r = await exec(
        "INSERT INTO lokaliti_people (status, lokaliti, user, role, excuse_transfer, date_apply_transfer) VALUES ('ACTIVE', ?, ?, ?, ?, NOW())",
        [lokalitiId, userId, roleId, excuse]
      );
      if (!firstLpId) firstLpId = Number(r.insertId);
    }
    await logAction("lokaliti_people", firstLpId, "ADD", userId);
    return ok({ ok: true, inserted: targets.length, user: await userById(userId) });
  }

  if (method === "POST" && p === "/profile/update") {
    const userId = Number(body.user || 0);
    if (!(await userById(userId))) fail("Akaun tidak ditemui.", 404);
    const name = String(body.name ?? "").trim().toUpperCase();
    const email = String(body.email ?? "").trim().toLowerCase();
    const telRaw = String(body.tel ?? "").trim();
    const mykadRaw = String(body.mykad ?? "").trim();
    const address = String(body.address ?? "").trim();
    const errors: Record<string, string> = {};
    if (name.length < 3) errors.name = "Masukkan nama penuh.";
    if (!isGmail(email)) errors.email = "Guna alamat e-mel @gmail.com sahaja.";
    const telDigits = phoneDigits(telRaw);
    if (telDigits.length < 9 || telDigits.length > 10) errors.tel = "Masukkan nombor telefon yang sah tanpa -.";
    const mykadDigits = mykadRaw.replace(/\D/g, "");
    if (mykadDigits.length !== 12) errors.mykad = "Masukkan 12 digit MyKad tanpa -.";
    if (address.length < 5) errors.address = "Masukkan alamat.";
    if (!Object.keys(errors).length) {
      const dup = await q1("SELECT id FROM user WHERE LOWER(email) = LOWER(?) AND id <> ? LIMIT 1", [email, userId]);
      if (dup) errors.email = "E-mel ini telah digunakan oleh akaun lain.";
    }
    if (Object.keys(errors).length) failPayload(422, { error: "Sila semak maklumat profil.", errors });
    const currentUser = await userById(userId);
    const emailChanged = String(currentUser.email || "").trim().toLowerCase() !== email;
    const telChanged = phoneDigits(String(currentUser.tel || "")) !== telDigits;
    await exec("UPDATE user SET name = ?, email = ?, tel = ?, mykad = ?, address = ? WHERE id = ?", [
      name,
      email,
      "+60" + telDigits,
      mykadDigits,
      address,
      userId,
    ]);
    const sets: string[] = [];
    if (emailChanged && (await hasColumn("user", "email_verified_at"))) sets.push("email_verified_at = NULL");
    if (telChanged && (await hasColumn("user", "phone_verified_at"))) sets.push("phone_verified_at = NULL");
    if (sets.length) await exec(`UPDATE user SET ${sets.join(", ")} WHERE id = ?`, [userId]);
    await logAction("user", userId, "EDIT", userId);
    return ok({ user: await userById(userId) });
  }

  if (method === "GET" && p === "/face-photo") {
    let userId = Number(ctx.query.get("user") || 0);
    if (userId <= 0) userId = Number(ctx.auth?.id || 0);
    await authTargetUser(ctx, userId);
    if (userId <= 0 || !(await hasColumn("user", "face_image"))) fail("Foto muka tidak ditemui.", 404);
    const row = await q1("SELECT face_image FROM user WHERE id = ? LIMIT 1", [userId]);
    const image = faceImageClean(String(row?.face_image || ""));
    const bytes = image === "" ? null : Buffer.from(image, "base64");
    if (!bytes || !bytes.length) fail("Foto muka tidak ditemui.", 404);
    const mime = bytes.length > 4 && bytes[0] === 0x89 && bytes[1] === 0x50 ? "image/png" : "image/jpeg";
    return new Response(new Uint8Array(bytes), {
      status: 200,
      headers: {
        "Content-Type": mime,
        "Cache-Control": "private, max-age=3600",
        "Content-Length": String(bytes.length),
        "X-Content-Type-Options": "nosniff",
      },
    });
  }

  if (method === "GET" && segments.length === 3 && segments[0] === "upload" && segments[1] === "avatar") {
    const file = String(segments[2] || "");
    if (!/^ava_[a-f0-9]{12}\.(jpg|png|webp)$/.test(file)) fail("Imej tidak ditemui.", 404);
    const fp = uploadPath("avatar", file);
    if (!fp || !fs.existsSync(fp)) fail("Imej tidak ditemui.", 404);
    return fileResponse(fp, imageMime(file), { "Cache-Control": "public, max-age=86400" });
  }

  if (method === "GET" && segments.length === 3 && segments[0] === "upload" && segments[1] === "activity") {
    const file = String(segments[2] || "");
    if (!/^act_[a-f0-9]{12}\.(jpg|png|webp)$/.test(file)) fail("Imej tidak ditemui.", 404);
    const fp = uploadPath("activity", file);
    if (!fp || !fs.existsSync(fp)) fail("Imej tidak ditemui.", 404);
    return fileResponse(fp, imageMime(file), { "Cache-Control": "public, max-age=86400" });
  }

  if (method === "GET" && segments.length === 3 && segments[0] === "upload" && segments[1] === "activity_doc") {
    const file = String(segments[2] || "");
    if (!/^doc_[a-f0-9]{12}\.[a-z0-9]{1,8}$/.test(file)) fail("Lampiran tidak ditemui.", 404);
    if (!(await hasTable("attachment"))) fail("Lampiran tidak ditemui.", 404);
    const doc = await q1(
      `SELECT att.file, att.mime, att.size, att.table_id AS activity, a.locality
       FROM attachment att JOIN activity a ON a.id = att.table_id
       WHERE att.table_name = 'activity' AND att.file = ? AND a.status <> 'DELETED' LIMIT 1`,
      [file]
    );
    if (!doc) fail("Lampiran tidak ditemui.", 404);
    const scope = await activityScopeIds(ctx.auth, ctx.scope);
    if (scope !== null && !scope.includes(Number(doc.locality))) fail("Lampiran tidak ditemui.", 404);
    const fp = uploadPath("activity_doc", file);
    if (!fp || !fs.existsSync(fp)) fail("Lampiran tidak ditemui.", 404);
    const disposition = String(ctx.query.get("download") || "") === "1" ? "attachment" : "inline";
    const name = file.replace(/["\\\r\n]/g, "");
    const ascii = name.replace(/[^\x20-\x7E]/g, "_");
    return fileResponse(fp, mimeFor(file), {
      "Cache-Control": "private, max-age=3600",
      "Content-Disposition": `${disposition}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`,
    });
  }

  if (method === "GET" && segments.length === 3 && segments[0] === "upload" && segments[1] === "finance") {
    if (!isManagement(ctx.auth)) fail("Anda tiada kebenaran membuka lampiran kewangan.", 403);
    const file = String(segments[2] || "");
    if (!/^fin_[a-f0-9]{12}\.[a-z0-9]{1,8}$/.test(file)) fail("Lampiran tidak ditemui.", 404);
    const fp = uploadPath("finance", file);
    if (!fp || !fs.existsSync(fp)) fail("Lampiran tidak ditemui.", 404);
    return fileResponse(fp, mimeFor(file), { "Content-Disposition": `inline; filename="${file}"` });
  }

  if (method === "GET" && segments.length === 3 && segments[0] === "upload" && segments[1] === "aduan") {
    if (!isManagement(ctx.auth)) fail("Anda tiada kebenaran membuka lampiran aduan.", 403);
    const file = String(segments[2] || "");
    if (!/^adu_[a-f0-9]{12}\.[a-z0-9]{1,8}$/.test(file)) fail("Lampiran tidak ditemui.", 404);
    const fp = uploadPath("aduan", file);
    if (!fp || !fs.existsSync(fp)) fail("Lampiran tidak ditemui.", 404);
    return fileResponse(fp, mimeFor(file), { "Content-Disposition": `inline; filename="${file}"` });
  }

  if (method === "GET" && p === "/mydigitalid/status") return ok({ enabled: false });
  if (method === "GET" && p === "/mydigitalid/authorize") {
    const target = new URL("/?mydid_error=unconfigured", ctx.url.origin);
    return Response.redirect(target.toString(), 302);
  }
  if (method === "GET" && p === "/mydigitalid/callback") {
    const target = new URL("/?mydid_error=unconfigured", ctx.url.origin);
    return Response.redirect(target.toString(), 302);
  }
  if (method === "GET" && p === "/mydigitalid/session") {
    fail("Sesi log masuk MYDigitalID tidak sah atau telah tamat. Sila cuba lagi.", 410);
  }

  if (method === "POST" && p === "/face") {
    if (!(await hasColumn("user", "face_image")) || !(await hasColumn("user", "face_descriptor"))) {
      fail("Ciri pengenalan muka belum diaktifkan pada pelayan.", 503);
    }
    const userId = Number(body.user || 0);
    const image = faceImageClean(String(body.image ?? ""));
    if (userId <= 0) fail("Akaun tidak sah.", 422);
    if (!faceImageValid(image)) fail("Imej muka tidak sah. Sila ambil semula.", 422);
    const row = await q1("SELECT id, face_descriptor FROM user WHERE id = ? LIMIT 1", [userId]);
    if (!row) fail("Akaun tidak ditemui.", 404);
    const templates = faceTemplates(String(row.face_descriptor || ""));
    const probe = faceVector(body.descriptor ?? null);
    if (probe) {
      let replaced = false;
      for (let i = 0; i < templates.length; i++) {
        if (faceDistance(templates[i], probe) < 0.35) {
          templates[i] = probe;
          replaced = true;
          break;
        }
      }
      if (!replaced) templates.push(probe);
      while (templates.length > 3) templates.shift();
    } else if (body.descriptor !== null && body.descriptor !== undefined) {
      fail("Data pengenalan muka tidak sah. Sila imbas semula.", 422);
    }
    const stored = templates.length ? JSON.stringify({ v: 2, templates }) : null;
    await exec("UPDATE user SET face_image = ?, face_descriptor = ?, face_registered_at = NOW() WHERE id = ?", [
      image,
      stored,
      userId,
    ]);
    const stamp = await q1("SELECT face_registered_at FROM user WHERE id = ? LIMIT 1", [userId]);
    await logAction("user", userId, "EDIT", userId);
    return ok({
      ok: true,
      face_registered_at: String(stamp?.face_registered_at || ""),
      samples: Math.max(1, templates.length),
    });
  }

  if (method === "POST" && p === "/face-login") {
    if (!(await hasColumn("user", "face_image")) || !(await hasColumn("user", "face_descriptor"))) {
      fail("Ciri pengenalan muka belum diaktifkan pada pelayan.", 503);
    }
    throttleCheck("face-ip:" + ctx.ip, 60, 600);
    throttleHit("face-ip:" + ctx.ip, 600);
    const email = String(body.email ?? "").trim().toLowerCase();
    const probe = faceVector(body.descriptor ?? null);
    if (!probe && body.descriptor !== null && body.descriptor !== undefined && body.descriptor !== "") {
      fail("Data pengenalan muka tidak sah. Sila imbas semula.", 422);
    }
    if (!probe) {
      fail("Log masuk Imbas Muka memerlukan pengesanan muka pada peranti ini. Sila log masuk dengan e-mel dan kata laluan.", 422);
    }
    const threshold = 0.55;
    let matchedUserId = 0;
    if (email !== "") {
      const row = await q1("SELECT id, face_descriptor, face_image FROM user WHERE LOWER(email) = LOWER(?) LIMIT 1", [email]);
      if (!row) fail("Tiada akaun dengan e-mel tersebut.", 404);
      const templates = faceTemplates(String(row.face_descriptor || ""));
      if (!templates.length) fail("Muka belum didaftarkan untuk akaun ini. Sila rekod muka melalui profil anda.", 403);
      let best: number | null = null;
      for (const t of templates) {
        const d = faceDistance(probe!, t);
        if (best === null || d < best) best = d;
      }
      if (best === null || best > threshold) {
        fail("Muka tidak sepadan dengan akaun ini. Sila cuba lagi atau log masuk dengan kata laluan.", 401);
      }
      matchedUserId = Number(row.id);
    } else {
      const candidates = await q("SELECT id, face_descriptor FROM user WHERE face_descriptor IS NOT NULL AND face_descriptor <> ''");
      let best: number | null = null;
      let second: number | null = null;
      for (const row of candidates) {
        const templates = faceTemplates(String(row.face_descriptor || ""));
        let userBest: number | null = null;
        for (const t of templates) {
          const d = faceDistance(probe!, t);
          if (userBest === null || d < userBest) userBest = d;
        }
        if (userBest === null) continue;
        if (best === null || userBest < best) {
          second = best;
          best = userBest;
          matchedUserId = Number(row.id);
        } else if (second === null || userBest < second) {
          second = userBest;
        }
      }
      if (best === null || best > threshold) {
        fail("Muka tidak dikenali. Sila imbas semula atau log masuk dengan e-mel dan kata laluan.", 401);
      }
      if (second !== null && second - best < 0.05) {
        fail("Muka tidak dapat dikenal pasti dengan pasti. Sila log masuk dengan e-mel berdaftar.", 409);
      }
    }
    const user = await userById(matchedUserId);
    if (!user) fail("Akaun tidak ditemui.", 404);
    if (user.status !== "ACTIVE") fail("Akaun anda belum aktif. Sila hubungi urus setia.", 403);
    if (String(user.type) !== "ADMIN" && !(await projectLive())) {
      fail(maintenanceError(await projectRow()), 403);
    }
    await logAction("user", Number(user.id), "LOGIN", Number(user.id));
    return ok(await loginPayload(user));
  }

  if (method === "GET" && p === "/users") {
    if (!isManagement(ctx.auth)) fail("Anda tiada kebenaran mengakses senarai pengguna.", 403);
    const baseWhere: string[] = [];
    const baseParams: any[] = [];
    const kw = String(ctx.query.get("q") || "").trim();
    if (kw !== "") {
      baseWhere.push("(u.name LIKE ? OR u.mykad LIKE ?)");
      const like = `%${kw}%`;
      baseParams.push(like, like);
    }
    const typeFilter = String(ctx.query.get("type") || "");
    if (["ADMIN", "AHLI", "MANAGER", "STAFF"].includes(typeFilter)) {
      baseWhere.push("u.type = ?");
      baseParams.push(typeFilter);
    }
    if (String(ctx.query.get("team") || "") === "1") {
      baseWhere.push("u.type IN ('ADMIN', 'MANAGER', 'STAFF')");
    }
    if (String(ctx.query.get("free") || "") === "1") {
      baseWhere.push(`NOT EXISTS (SELECT 1 FROM lokaliti_people lp3 JOIN role r3 ON r3.id = lp3.role
                      WHERE lp3.user = u.id AND r3.name <> 'AHLI' AND ${membershipCurrentSql("lp3")})`);
    }
    const scopeId = ctx.scope;
    if (scopeId > 0) {
      const scopeIds = await lokalitiDescendantIds(scopeId);
      const allLokaliti = Object.keys((await lokalitiMaps()).parents).length;
      if (allLokaliti > 0 && scopeIds.length >= allLokaliti) {
        // Scope covers every pertubuhan (e.g. NASIONAL root); skip the IN filter for speed.
      } else if (!scopeIds.length) baseWhere.push("1 = 0");
      else {
        baseWhere.push(`u.id IN (SELECT lp4.user FROM lokaliti_people lp4
                         WHERE lp4.status IN ('ACTIVE', 'WAITING') AND lp4.lokaliti IN (${scopeIds.map(() => "?").join(",")}))`);
        baseParams.push(...scopeIds);
      }
    }
    const where = [...baseWhere];
    const params = [...baseParams];
    const status = String(ctx.query.get("status") || "");
    if (status === "TRANSFER") {
      where.push(`EXISTS (SELECT 1 FROM lokaliti_people lpt WHERE lpt.user = u.id
                  AND lpt.date_apply_transfer IS NOT NULL AND lpt.date_apply_transfer <> '0000-00-00 00:00:00')`);
    } else if (status === "BERHENTI") {
      where.push(`EXISTS (SELECT 1 FROM lokaliti_people lpb WHERE lpb.user = u.id
                  AND lpb.date_apply_berhenti IS NOT NULL AND lpb.date_apply_berhenti <> '0000-00-00 00:00:00')`);
    } else if (["ACTIVE", "WAITING", "HOLD"].includes(status)) {
      where.push("u.status = ?");
      params.push(status);
    } else if (status === "INACTIVE") {
      where.push("u.status = ''");
    }
    const perPageRaw = Number(ctx.query.get("per_page") || 0);
    const page = Math.max(1, Number(ctx.query.get("page") || 1));
    let limitSql: string;
    let perPage = 0;
    if (perPageRaw > 0) {
      perPage = Math.max(1, Math.min(perPageRaw, 500));
      limitSql = ` LIMIT ${perPage} OFFSET ${(page - 1) * perPage}`;
    } else {
      const limit = Math.max(1, Math.min(Number(ctx.query.get("limit") || 200), 500));
      limitSql = ` LIMIT ${limit}`;
    }
    const sel = await userSelect();
    const sql = `SELECT u.*,
      (SELECT l.name FROM lokaliti_people lp2 JOIN lokaliti l ON l.id = lp2.lokaliti JOIN lokaliti_type lt2 ON lt2.id = l.type
        WHERE lp2.user = u.id AND lp2.status = 'ACTIVE' AND lt2.name = 'KAWASAN' ORDER BY lp2.id DESC LIMIT 1) AS kawasan_name,
      (SELECT lt2.name FROM lokaliti_people lp2 JOIN lokaliti l ON l.id = lp2.lokaliti JOIN lokaliti_type lt2 ON lt2.id = l.type
        WHERE lp2.user = u.id AND lp2.status = 'ACTIVE' AND lt2.name = 'KAWASAN' ORDER BY lp2.id DESC LIMIT 1) AS kawasan_type,
      (SELECT COALESCE(f.name, '') FROM user_fees uf LEFT JOIN fees f ON f.id = uf.fees
        WHERE uf.user = u.id ORDER BY uf.date DESC, uf.id DESC LIMIT 1) AS fee_name,
      (SELECT uf.rm FROM user_fees uf WHERE uf.user = u.id ORDER BY uf.date DESC, uf.id DESC LIMIT 1) AS fee_rm,
      (SELECT uf.date FROM user_fees uf WHERE uf.user = u.id ORDER BY uf.date DESC, uf.id DESC LIMIT 1) AS fee_date,
      (SELECT l.name FROM lokaliti_people lpw JOIN lokaliti l ON l.id = lpw.lokaliti
        WHERE lpw.user = u.id AND lpw.date_apply_transfer IS NOT NULL AND lpw.date_apply_transfer <> '0000-00-00 00:00:00'
        ORDER BY lpw.id DESC LIMIT 1) AS transfer_name,
      (SELECT lt.name FROM lokaliti_people lpw JOIN lokaliti l ON l.id = lpw.lokaliti LEFT JOIN lokaliti_type lt ON lt.id = l.type
        WHERE lpw.user = u.id AND lpw.date_apply_transfer IS NOT NULL AND lpw.date_apply_transfer <> '0000-00-00 00:00:00'
        ORDER BY lpw.id DESC LIMIT 1) AS transfer_type,
      (SELECT DATE_FORMAT(lpw.date_apply_transfer, '%Y-%m-%d') FROM lokaliti_people lpw
        WHERE lpw.user = u.id AND lpw.date_apply_transfer IS NOT NULL AND lpw.date_apply_transfer <> '0000-00-00 00:00:00'
        ORDER BY lpw.id DESC LIMIT 1) AS transfer_date,
      (SELECT lpw.excuse_transfer FROM lokaliti_people lpw
        WHERE lpw.user = u.id AND lpw.date_apply_transfer IS NOT NULL AND lpw.date_apply_transfer <> '0000-00-00 00:00:00'
        ORDER BY lpw.id DESC LIMIT 1) AS transfer_excuse,
      (SELECT DATE_FORMAT(lpb.date_apply_berhenti, '%Y-%m-%d') FROM lokaliti_people lpb
        WHERE lpb.user = u.id AND lpb.date_apply_berhenti IS NOT NULL AND lpb.date_apply_berhenti <> '0000-00-00 00:00:00'
        ORDER BY lpb.id DESC LIMIT 1) AS berhenti_date,
      (SELECT lpb.excuse_berhenti FROM lokaliti_people lpb
        WHERE lpb.user = u.id AND lpb.date_apply_berhenti IS NOT NULL AND lpb.date_apply_berhenti <> '0000-00-00 00:00:00'
        ORDER BY lpb.id DESC LIMIT 1) AS berhenti_excuse
      FROM (${sel}) u${where.length ? " WHERE " + where.join(" AND ") : ""} ORDER BY u.name${limitSql}`;
    const response: any = { users: await q(sql, params) };
    if (perPage > 0) {
      const counts: Record<string, number> = { ALL: 0, ACTIVE: 0, WAITING: 0, HOLD: 0, INACTIVE: 0, TRANSFER: 0, BERHENTI: 0 };
      const baseSql = `SELECT u.status, COUNT(*) AS c FROM user u${baseWhere.length ? " WHERE " + baseWhere.join(" AND ") : ""} GROUP BY u.status`;
      for (const row of await q(baseSql, baseParams)) {
        const c = Number(row.c);
        const st = String(row.status || "").trim();
        counts.ALL += c;
        const key = st === "" ? "INACTIVE" : st;
        counts[key] = (counts[key] || 0) + c;
      }
      for (const [key, col] of [["TRANSFER", "date_apply_transfer"], ["BERHENTI", "date_apply_berhenti"]] as const) {
        const pendingWhere = [...baseWhere, `EXISTS (SELECT 1 FROM lokaliti_people lpp WHERE lpp.user = u.id AND lpp.\`${col}\` IS NOT NULL AND lpp.\`${col}\` <> '0000-00-00 00:00:00')`];
        const cnt = await q1(`SELECT COUNT(*) AS c FROM (${sel}) u WHERE ${pendingWhere.join(" AND ")}`, baseParams);
        counts[key] = Number(cnt?.c || 0);
      }
      const total = await q1(`SELECT COUNT(*) AS c FROM user u${where.length ? " WHERE " + where.join(" AND ") : ""}`, params);
      response.total = Number(total?.c || 0);
      response.counts = counts;
    }
    return ok(response);
  }

  if (method === "GET" && segments.length === 2 && segments[0] === "users" && /^\d+$/.test(segments[1])) {
    if (!isManagement(ctx.auth)) fail("Anda tiada kebenaran mengakses rekod pengguna ini.", 403);
    const user = await userById(Number(segments[1]));
    if (!user) fail("Ahli tidak ditemui.", 404);
    return ok({ user });
  }

  if (method === "POST" && p === "/users/create") {
    const actor = await managementActor(Number(body.user || 0));
    const name = String(body.name ?? "").trim().toUpperCase();
    const email = String(body.email ?? "").trim().toLowerCase();
    const telRaw = String(body.tel ?? "").trim();
    const type = String(body.type ?? "").trim().toUpperCase();
    const password = String(body.password ?? "");
    const errors: Record<string, string> = {};
    if (name.length < 3) errors.name = "Masukkan nama penuh pengguna.";
    else if (name.length > 50) errors.name = "Nama pengguna terlalu panjang.";
    if (!isEmail(email) || email.length > 50) errors.email = "Masukkan alamat e-mel yang sah.";
    const telDigits = phoneDigits(telRaw);
    if (telDigits.length < 9 || telDigits.length > 10) errors.tel = "Masukkan nombor telefon yang sah tanpa -.";
    if (!ACTIVITY_MANAGEMENT_TYPES.includes(type)) errors.type = "Pilih peranan pengguna.";
    if (password.length < 6) errors.password = "Kata laluan sekurang-kurangnya 6 aksara.";
    if (!errors.email) {
      const dup = await q1("SELECT id FROM user WHERE LOWER(email) = ? LIMIT 1", [email]);
      if (dup) failPayload(409, { error: "E-mel ini telah didaftarkan.", errors: { email: "E-mel ini telah didaftarkan." } });
    }
    if (Object.keys(errors).length) failPayload(422, { error: "Sila semak maklumat pengguna.", errors });
    let stateId = Number(actor.state_id || 0);
    let stateRow = stateId > 0 ? await q1("SELECT id, code FROM state WHERE id = ? LIMIT 1", [stateId]) : null;
    if (!stateRow) stateRow = await q1("SELECT id, code FROM state ORDER BY id LIMIT 1");
    stateId = Number(stateRow?.id || 0);
    const stateCode = String(stateRow?.code || "01");
    const newId = await withTransaction(async (conn) => {
      const [lock] = await conn.query("SELECT ref_no FROM user WHERE ref_no LIKE ? FOR UPDATE", [stateCode + "%"]);
      let next = 1;
      for (const row of lock as any[]) {
        const suffix = String(row.ref_no || "").slice(stateCode.length);
        if (/^\d+$/.test(suffix)) next = Math.max(next, Number(suffix) + 1);
      }
      const refNo = stateCode + pad(next, 8);
      const [res] = await conn.query(
        `INSERT INTO user (status, ref_no, type, mykad, email, tel, passw, name, address, state, avatar, date_approve, approver)
         VALUES ('ACTIVE', ?, ?, '000000000000', ?, ?, ?, ?, 'Ibu Pejabat MYAMANAH', ?, 'user_avatar.webp', NOW(), ?)`,
        [refNo, type, email, "+60" + telDigits, hashPassword(password), name, stateId, Number(actor.id)]
      );
      return Number((res as any).insertId);
    });
    await logAction("user", newId, "ADD", Number(actor.id));
    return ok({ user: await userById(newId) }, 201);
  }

  if (method === "POST" && p === "/users/reset-password") {
    const actor = await systemAdmin(Number(body.user || 0));
    const target = await userById(Number(body.target || 0));
    if (!target) fail("Pengguna tidak ditemui.", 404);
    const passError = await feePasswordError(Number(actor.id), String(body.password ?? ""));
    if (passError) failPayload(422, { error: "Kata laluan tidak sah.", errors: { password: passError } });
    const targetId = Number(target.id);
    const targetName = String(target.name || "");
    const to = String(target.email || "").trim();
    const newPassword = randomPassword(10);
    const now = new Date();
    const p2 = (x: number) => String(x).padStart(2, "0");
    const dmy = `${p2(now.getDate())}/${p2(now.getMonth() + 1)}/${now.getFullYear()} ${p2(now.getHours())}:${p2(now.getMinutes())}`;
    const ymd = `${now.getFullYear()}${p2(now.getMonth() + 1)}${p2(now.getDate())}`;
    await withTransaction(async (conn) => {
      await conn.query("UPDATE user SET passw = ? WHERE id = ?", [hashPassword(newPassword), targetId]);
      const title = "Kata Laluan Ditetapkan Semula";
      const note = `Kata laluan akaun anda telah ditetapkan semula oleh pentadbir sistem pada ${dmy}. Kata laluan baharu telah dihantar ke e-mel berdaftar anda. Sila log masuk dan tukar kata laluan anda selepas itu.`;
      const refNo = `NOTI/${ymd}/${pad(Math.floor(Math.random() * 100000), 5)}`;
      const [nr] = await conn.query("INSERT INTO noti (ref_no, type, title, note, reg_user) VALUES (?, ?, ?, ?, ?)", [
        refNo,
        "SYSTEM",
        title,
        note,
        Number(actor.id),
      ]);
      const notiId = Number((nr as any).insertId);
      await conn.query("INSERT INTO noti_send (noti, user) VALUES (?, ?)", [notiId, targetId]);
      if (await hasTable("noti_push")) {
        await conn.query("INSERT INTO noti_push (user, noti, title, body) VALUES (?, ?, ?, ?)", [
          targetId,
          notiId,
          title,
          "Kata laluan akaun anda telah ditetapkan semula. Sila semak e-mel berdaftar untuk kata laluan baharu.",
        ]);
      }
    });
    let emailSent = false;
    if (to !== "" && isEmail(to)) {
      const safe = (v: string) =>
        v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#039;");
      const mailBody = `Salam sejahtera, ${targetName}.\r\n\r\nKata laluan akaun MYAMANAH anda telah ditetapkan semula oleh pentadbir sistem.\r\n\r\nE-mel log masuk  : ${to}\r\nKata laluan baharu: ${newPassword}\r\n\r\nSila log masuk dan tukar kata laluan anda selepas ini. Jika anda tidak meminta penetapan semula ini, sila hubungi pentadbir sistem dengan segera.\r\n\r\nMYAMANAH`;
      const mailHtml = `<div style="background:#f6f7fa;padding:28px 12px;font-family:Arial,Helvetica,sans-serif;color:#0d1526;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e9ecf2;"><tr><td style="background:#f7921f;padding:22px 28px;color:#ffffff;"><div style="font-size:12px;letter-spacing:2px;text-transform:uppercase;opacity:.9;">Tetapan Semula Kata Laluan</div><div style="font-size:24px;font-weight:700;margin-top:4px;">MYAMANAH</div></td></tr><tr><td style="padding:28px;"><p style="margin:0 0 12px;font-size:15px;">Salam sejahtera, <strong>${safe(targetName)}</strong>.</p><p style="margin:0 0 18px;font-size:14px;line-height:1.6;color:#344054;">Kata laluan akaun anda telah ditetapkan semula oleh pentadbir sistem. Gunakan maklumat di bawah untuk log masuk.</p><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fff9f2;border:1px solid #ffe3c2;border-radius:12px;font-size:13px;"><tr><td style="padding:14px 16px;color:#667085;">E-mel log masuk</td><td style="padding:14px 16px;font-weight:700;">${safe(to)}</td></tr><tr><td style="padding:0 16px 14px;color:#667085;">Kata laluan baharu</td><td style="padding:0 16px 14px;font-weight:700;letter-spacing:1px;">${safe(newPassword)}</td></tr></table><p style="margin:18px 0 0;font-size:12px;line-height:1.6;color:#667085;">Sila log masuk dan tukar kata laluan anda selepas ini. Jika anda tidak meminta penetapan semula ini, sila hubungi pentadbir sistem dengan segera.</p></td></tr><tr><td style="background:#f6f7fa;padding:16px 28px;font-size:11px;color:#98a2b3;">E-mel ini dijana secara automatik oleh MYAMANAH.</td></tr></table></div>`;
      emailSent = await smtpSend({
        to,
        subject: "Kata Laluan MYAMANAH Ditetapkan Semula",
        text: mailBody,
        html: mailHtml,
      });
    }
    await logAction("user", targetId, "EDIT", Number(actor.id));
    return ok({ ok: true, email: to, email_sent: emailSent, password: emailSent ? "" : newPassword });
  }

  if (method === "POST" && p === "/users/status") {
    const actor = await userById(Number(body.user || 0));
    if (!actor) fail("Akaun tidak ditemui.", 404);
    if (!isManagement(actor)) fail("Anda tiada kebenaran mengesahkan keahlian.", 403);
    const action = String(body.action ?? "").trim().toUpperCase();
    if (!["APPROVE", "DECLINE"].includes(action)) fail("Tindakan tidak sah.", 422);
    const rawIds = Array.isArray(body.ids) ? body.ids : [];
    const ids: number[] = [...new Set<number>(rawIds.map((x: any) => Number(x || 0)).filter((x: number) => x > 0))];
    if (!ids.length) fail("Pilih sekurang-kurangnya seorang ahli.", 422);
    const passError = await feePasswordError(Number(actor.id), String(body.password ?? ""));
    if (passError) failPayload(422, { error: "Kata laluan tidak sah.", errors: { password: passError } });
    const newStatus = action === "APPROVE" ? "ACTIVE" : "HOLD";
    const ph = ids.map(() => "?").join(",");
    let updated = 0;
    await withTransaction(async (conn) => {
      const [res] = await conn.query(
        `UPDATE user SET status = ?, date_approve = NOW(), approver = ? WHERE id IN (${ph})`,
        [newStatus, Number(actor.id), ...ids]
      );
      updated = Number((res as any).affectedRows || 0);
      await conn.query(
        `UPDATE lokaliti_people SET status = ?
          WHERE user IN (${ph}) AND status = 'WAITING'
            AND (date_apply_transfer IS NULL OR date_apply_transfer = '0000-00-00 00:00:00')
            AND (date_apply_berhenti IS NULL OR date_apply_berhenti = '0000-00-00 00:00:00')`,
        [newStatus === "ACTIVE" ? "ACTIVE" : "DECLINE", ...ids]
      );
    });
    await logAction("user", ids[0], "EDIT", Number(actor.id));
    return ok({ ok: true, updated, status: newStatus });
  }

  if (method === "POST" && p === "/users/apply") {
    const actor = await managementActor(Number(body.user || 0));
    const memberId = Number(body.id || 0);
    if (memberId <= 0 || !(await userById(memberId))) fail("Ahli tidak ditemui.", 404);
    const type = String(body.type ?? "").trim().toUpperCase();
    if (!["TRANSFER", "BERHENTI"].includes(type)) fail("Jenis permohonan tidak sah.", 422);
    const excuse = String(body.excuse ?? "").trim();
    const errors: Record<string, string> = {};
    if (excuse === "") errors.excuse = type === "TRANSFER" ? "Masukkan alasan pertukaran." : "Masukkan alasan berhenti keahlian.";
    else if (excuse.length > 500) errors.excuse = "Alasan terlalu panjang (maksimum 500 aksara).";
    const activeRows = await q(
      "SELECT lokaliti, role FROM lokaliti_people WHERE user = ? AND status = 'ACTIVE' ORDER BY id DESC",
      [memberId]
    );
    if (type === "TRANSFER") {
      const targetId = Number(body.lokaliti || 0);
      if (targetId <= 0) errors.lokaliti = "Pilih pertubuhan baharu.";
      else {
        const lok = await q1("SELECT id FROM lokaliti WHERE id = ? LIMIT 1", [targetId]);
        if (!lok) errors.lokaliti = "Pertubuhan tidak ditemui.";
      }
      if (targetId > 0 && activeRows.some((row) => Number(row.lokaliti) === targetId)) {
        errors.lokaliti = "Ahli sudah menjadi ahli pertubuhan ini.";
      }
      if (Object.keys(errors).length) failPayload(422, { error: "Sila semak maklumat permohonan.", errors });
      let roleId = Number(activeRows[0]?.role || 0);
      if (roleId <= 0) roleId = Number((await q1("SELECT role FROM lokaliti_people WHERE user = ? ORDER BY id DESC LIMIT 1", [memberId]))?.role || 0);
      if (roleId <= 0) roleId = Number((await q1("SELECT id FROM role WHERE iso = 'AHLI' ORDER BY id LIMIT 1"))?.id || 0);
      const pending = await q1(
        `SELECT id FROM lokaliti_people WHERE user = ? AND status = 'WAITING'
         AND date_apply_transfer IS NOT NULL AND date_apply_transfer <> '0000-00-00 00:00:00'
         ORDER BY id DESC LIMIT 1`,
        [memberId]
      );
      let rowId: number;
      let action: string;
      if (pending) {
        rowId = Number(pending.id);
        await exec("UPDATE lokaliti_people SET lokaliti = ?, role = ?, excuse_transfer = ?, date_apply_transfer = NOW() WHERE id = ?", [
          targetId,
          roleId,
          excuse,
          rowId,
        ]);
        action = "EDIT";
      } else {
        const r = await exec(
          "INSERT INTO lokaliti_people (status, lokaliti, user, role, excuse_transfer, excuse_berhenti, date_apply_transfer) VALUES ('WAITING', ?, ?, ?, ?, '', NOW())",
          [targetId, memberId, roleId, excuse]
        );
        rowId = Number(r.insertId);
        action = "ADD";
      }
      await logAction("lokaliti_people", rowId, action, Number(actor.id));
      return ok({ ok: true, id: rowId });
    }
    if (Object.keys(errors).length) failPayload(422, { error: "Sila semak maklumat permohonan.", errors });
    let lokalitiId = Number(activeRows[0]?.lokaliti || 0);
    let roleId = Number(activeRows[0]?.role || 0);
    if (lokalitiId <= 0 || roleId <= 0) {
      const latest = await q1("SELECT lokaliti, role FROM lokaliti_people WHERE user = ? ORDER BY id DESC LIMIT 1", [memberId]);
      if (lokalitiId <= 0) lokalitiId = Number(latest?.lokaliti || 0);
      if (roleId <= 0) roleId = Number(latest?.role || 0);
    }
    if (lokalitiId <= 0) fail("Ahli tiada rekod pertubuhan.", 422);
    if (roleId <= 0) roleId = Number((await q1("SELECT id FROM role WHERE iso = 'AHLI' ORDER BY id LIMIT 1"))?.id || 0);
    const pending = await q1(
      `SELECT id FROM lokaliti_people WHERE user = ? AND status = 'WAITING'
       AND date_apply_berhenti IS NOT NULL AND date_apply_berhenti <> '0000-00-00 00:00:00'
       ORDER BY id DESC LIMIT 1`,
      [memberId]
    );
    let rowId: number;
    let action: string;
    if (pending) {
      rowId = Number(pending.id);
      await exec("UPDATE lokaliti_people SET excuse_berhenti = ?, date_apply_berhenti = NOW() WHERE id = ?", [excuse, rowId]);
      action = "EDIT";
    } else {
      const r = await exec(
        "INSERT INTO lokaliti_people (status, lokaliti, user, role, excuse_berhenti, date_apply_berhenti) VALUES ('WAITING', ?, ?, ?, ?, NOW())",
        [lokalitiId, memberId, roleId, excuse]
      );
      rowId = Number(r.insertId);
      action = "ADD";
    }
    await logAction("lokaliti_people", rowId, action, Number(actor.id));
    return ok({ ok: true, id: rowId });
  }

  if (method === "POST" && p === "/users/application") {
    const actor = await userById(Number(body.user || 0));
    if (!actor) fail("Akaun tidak ditemui.", 404);
    if (!isManagement(actor)) fail("Anda tiada kebenaran mengesahkan permohonan.", 403);
    const type = String(body.type ?? "").trim().toUpperCase();
    if (!["TRANSFER", "BERHENTI"].includes(type)) fail("Jenis permohonan tidak sah.", 422);
    const action = String(body.action ?? "").trim().toUpperCase();
    if (!["APPROVE", "DECLINE"].includes(action)) fail("Tindakan tidak sah.", 422);
    const rawIds = Array.isArray(body.ids) ? body.ids : [];
    const ids: number[] = [...new Set<number>(rawIds.map((x: any) => Number(x || 0)).filter((x: number) => x > 0))];
    if (!ids.length) fail("Pilih sekurang-kurangnya seorang ahli.", 422);
    const passError = await feePasswordError(Number(actor.id), String(body.password ?? ""));
    if (passError) failPayload(422, { error: "Kata laluan tidak sah.", errors: { password: passError } });
    let updated = 0;
    await withTransaction(async (conn) => {
      if (type === "TRANSFER") {
        const rowStatus = action === "APPROVE" ? "ACTIVE" : "DECLINE";
        for (const id of ids) {
          const [res] = await conn.query(
            `UPDATE lokaliti_people SET status = ?, date_approve_transfer = NOW()
             WHERE user = ? AND status = 'WAITING'
               AND date_apply_transfer IS NOT NULL AND date_apply_transfer <> '0000-00-00 00:00:00'`,
            [rowStatus, id]
          );
          updated += Number((res as any).affectedRows || 0);
        }
      } else if (action === "APPROVE") {
        for (const id of ids) {
          const [res] = await conn.query(
            `UPDATE lokaliti_people SET status = '', date_approve_berhenti = NOW()
             WHERE user = ? AND status = 'WAITING'
               AND date_apply_berhenti IS NOT NULL AND date_apply_berhenti <> '0000-00-00 00:00:00'`,
            [id]
          );
          updated += Number((res as any).affectedRows || 0);
          await conn.query("UPDATE lokaliti_people SET status = '' WHERE user = ? AND status = 'ACTIVE'", [id]);
          await conn.query("UPDATE user SET status = '' WHERE id = ?", [id]);
        }
      } else {
        for (const id of ids) {
          const [res] = await conn.query(
            `UPDATE lokaliti_people SET status = 'DECLINE', date_approve_berhenti = NOW()
             WHERE user = ? AND status = 'WAITING'
               AND date_apply_berhenti IS NOT NULL AND date_apply_berhenti <> '0000-00-00 00:00:00'`,
            [id]
          );
          updated += Number((res as any).affectedRows || 0);
        }
      }
    });
    await logAction("lokaliti_people", ids[0], "EDIT", Number(actor.id));
    return ok({ ok: true, updated });
  }

  if (method === "POST" && p === "/users/update") {
    const actor = await managementActor(Number(body.user || 0));
    const id = Number(body.id || 0);
    if (id <= 0 || !(await userById(id))) fail("Ahli tidak ditemui.", 404);
    const passError = await feePasswordError(Number(actor.id), String(body.password ?? ""));
    if (passError) failPayload(422, { error: "Sila semak kata laluan anda.", errors: { password: passError } });
    const name = String(body.name ?? "").trim().toUpperCase();
    const email = String(body.email ?? "").trim().toLowerCase();
    const telRaw = String(body.tel ?? "").trim();
    const address = String(body.address ?? "").trim();
    const mykadRaw = String(body.mykad ?? "").trim();
    const stateId = Number(body.state || 0);
    const errors: Record<string, string> = {};
    if (name.length < 3) errors.name = "Masukkan nama penuh.";
    if (!isGmail(email)) errors.email = "Guna alamat e-mel @gmail.com sahaja.";
    const telDigits = phoneDigits(telRaw);
    if (telDigits.length < 9 || telDigits.length > 10) errors.tel = "Masukkan nombor telefon yang sah tanpa -.";
    if (address !== "" && address.length < 5) errors.address = "Masukkan alamat.";
    const mykadDigits = mykadRaw.replace(/\D/g, "");
    if (mykadDigits.length !== 12) errors.mykad = "Masukkan 12 digit MyKad tanpa -.";
    let stateRow = null;
    if (stateId > 0) stateRow = await q1("SELECT id, code, name FROM state WHERE id = ? LIMIT 1", [stateId]);
    if (!stateRow) errors.state = "Pilih negeri yang sah.";
    if (!Object.keys(errors).length) {
      const dup = await q1("SELECT id FROM user WHERE LOWER(email) = LOWER(?) AND id <> ? LIMIT 1", [email, id]);
      if (dup) errors.email = "E-mel ini telah digunakan oleh akaun lain.";
      const dupIc = await q1(
        "SELECT id FROM user WHERE REPLACE(REPLACE(mykad, '-', ''), ' ', '') = ? AND id <> ? LIMIT 1",
        [mykadDigits, id]
      );
      if (dupIc) errors.mykad = "MyKad ini telah digunakan oleh akaun lain.";
    }
    if (Object.keys(errors).length) failPayload(422, { error: "Sila semak maklumat ahli.", errors });
    const existing = await userById(id);
    let mykad = String(existing.mykad || "");
    if (mykad.replace(/\D/g, "") !== mykadDigits) mykad = mykadDigits;
    await exec("UPDATE user SET name = ?, email = ?, tel = ?, mykad = ?, state = ?, address = ? WHERE id = ?", [
      name,
      email,
      "+60" + telDigits,
      mykad,
      Number(stateRow.id),
      address,
      id,
    ]);
    await logAction("user", id, "EDIT", Number(actor.id));
    return ok({ user: await userById(id) });
  }

  if (method === "POST" && p === "/users/email") {
    const actor = await managementActor(Number(body.user || 0));
    const id = Number(body.id || 0);
    const target = id > 0 ? await userById(id) : null;
    if (!target) fail("Ahli tidak ditemui.", 404);
    const subject = String(body.subject ?? "").trim().replace(/[\r\n]+/g, " ");
    const message = String(body.message ?? "").trim();
    const attachmentName = String(body.attachment_name ?? "").trim();
    let attachmentMime = String(body.attachment_mime ?? "").trim();
    const attachmentData = String(body.attachment_data ?? "");
    const errors: Record<string, string> = {};
    if (subject.length < 3) errors.subject = "Masukkan tajuk e-mel.";
    if (message.length < 10) errors.message = "Mesej sekurang-kurangnya 10 aksara.";
    let attachment: { filename: string; content: Buffer; contentType: string } | null = null;
    if (attachmentName !== "" || attachmentData !== "") {
      const safeName = attachmentName.replace(/[\r\n"\\]/g, "").split(/[\\/]/).pop() || "";
      const bytes = Buffer.from(attachmentData.replace(/^data:[^;]+;base64,/, ""), "base64");
      if (!safeName || !bytes.length) errors.attachment = "Lampiran tidak sah.";
      else if (bytes.length > 8 * 1024 * 1024) errors.attachment = "Saiz lampiran melebihi 8MB.";
      else {
        if (!/^[a-z0-9.+-]+\/[a-z0-9.+-]+$/i.test(attachmentMime)) attachmentMime = "application/octet-stream";
        attachment = { filename: safeName, content: bytes, contentType: attachmentMime };
      }
    }
    if (Object.keys(errors).length) failPayload(422, { error: "Sila semak e-mel anda.", errors });
    const to = String(target.email || "").trim();
    if (!isEmail(to)) fail("Ahli tiada alamat e-mel yang sah.", 422);
    const now = new Date();
    const p2 = (x: number) => String(x).padStart(2, "0");
    const bodyText = `E-mel daripada urus setia MYAMANAH.\r\n\r\nKepada : ${target.name || ""}\r\nMasa   : ${p2(now.getDate())}/${p2(now.getMonth() + 1)}/${now.getFullYear()} ${p2(now.getHours())}:${p2(now.getMinutes())}\r\n\r\n${message}\r\n\r\nDihantar oleh: ${actor.name || ""}\r\n`;
    const sent = await smtpSend({
      to,
      subject,
      text: bodyText,
      fromEmail: String(actor.email || "") || undefined,
      attachments: attachment ? [attachment] : undefined,
    });
    if (!sent) fail("E-mel tidak dapat dihantar buat masa ini. Sila cuba lagi.", 500);
    return ok({ message: `E-mel telah dihantar kepada ${to}.` });
  }

  if (method === "POST" && p === "/users/avatar") {
    const actor = await managementActor(Number(body.user || 0));
    const id = Number(body.id || 0);
    if (id <= 0 || !(await userById(id))) fail("Ahli tidak ditemui.", 404);
    let raw = String(body.data ?? "").trim();
    let mime = "";
    const m = raw.match(/^data:(image\/(?:jpeg|png|webp));base64,/);
    if (m) {
      mime = m[1];
      raw = raw.slice(m[0].length);
    }
    const bytes = Buffer.from(raw, "base64");
    if (bytes.length < 500 || bytes.length > 3 * 1024 * 1024) fail("Imej avatar tidak sah (maksimum 3MB).", 422);
    const valid: Record<string, [string, number[]]> = {
      "image/jpeg": ["jpg", [0xff, 0xd8, 0xff]],
      "image/png": ["png", [0x89, 0x50, 0x4e, 0x47]],
      "image/webp": ["webp", [0x52, 0x49, 0x46, 0x46]],
    };
    const spec = valid[mime];
    if (!spec || !spec[1].every((b, i) => bytes[i] === b) || (mime === "image/webp" && bytes.toString("ascii", 8, 12) !== "WEBP")) {
      fail("Format imej mesti JPG, PNG atau WEBP.", 422);
    }
    const file = saveUpload("avatar", "ava", spec[0], bytes);
    await exec("UPDATE user SET avatar = ? WHERE id = ?", [file, id]);
    await logAction("user", id, "EDIT", Number(actor.id));
    return ok({ avatar: file });
  }

  if (method === "POST" && p === "/users/delete") {
    const actor = await managementActor(Number(body.user || 0));
    const id = Number(body.id || 0);
    if (id <= 0 || !(await userById(id))) fail("Ahli tidak ditemui.", 404);
    if (id === Number(actor.id)) fail("Anda tidak boleh memadam akaun sendiri.", 422);
    const passError = await feePasswordError(Number(actor.id), String(body.password ?? ""));
    if (passError) failPayload(422, { error: "Sila semak kata laluan anda.", errors: { password: passError } });
    const fees = await q1("SELECT COUNT(*) AS c FROM user_fees WHERE user = ?", [id]);
    if (Number(fees?.c || 0) > 0) fail("Ahli ini mempunyai rekod yuran. Padam rekod yuran terlebih dahulu.", 422);
    try {
      await withTransaction(async (conn) => {
        await conn.query("DELETE FROM lokaliti_people WHERE user = ?", [id]);
        await conn.query("DELETE FROM user WHERE id = ?", [id]);
      });
    } catch {
      fail("Gagal memadam ahli. Sila cuba lagi.", 500);
    }
    await logAction("user", id, "DELETE", Number(actor.id));
    return ok({ ok: true, deleted: 1 });
  }

  if (method === "GET" && p === "/check-mykad") {
    if (!isManagement(ctx.auth)) fail("Anda tiada kebenaran menyemak MyKad.", 403);
    const digits = String(ctx.query.get("value") || "").replace(/\D/g, "");
    if (digits.length !== 12) return ok({ valid: false, exists: false });
    const row = await q1("SELECT id FROM user WHERE REPLACE(REPLACE(mykad, '-', ''), ' ', '') = ? LIMIT 1", [digits]);
    return ok({ valid: true, exists: !!row });
  }

  return null;
}
