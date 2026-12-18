import fs from "fs";
import path from "path";
import { q, q1, exec, withTransaction, hasColumn, tableColumns, hasTable } from "../db";
import { ApiError, fail, failPayload, json, ok } from "../http";
import { sessionForget, sessionPut, sessionTouch, throttleCheck, throttleHit, throttleClear } from "../session";
import {
  Ctx,
  loginPayload,
  logAction,
  projectRow,
  projectLive,
  maintenanceError,
  lokalitiChain,
  setiausahaRows,
  userById,
  membershipCurrentSql,
  isManagement,
} from "./core";
import {
  confirmParse,
  confirmToken,
  firebaseConfigRow,
  firebaseEnabled,
  hashPassword,
  isEmail,
  isGmail,
  pad,
  passwordMatches,
  phoneDigits,
  saveUpload,
  smtpSend,
  toyyibpayConfig,
  randomHex,
} from "./util";

function publicBase(ctx: Ctx): string {
  const proto = ctx.headers.get("x-forwarded-proto") || ctx.url.protocol.replace(":", "");
  return `${proto}://${ctx.headers.get("host") || ctx.url.host}`;
}

async function firebaseHttpPost(endpoint: string, payload: any): Promise<{ status: number; json: any }> {
  const row = await firebaseConfigRow();
  const key = String(row.firebase_api_key || "").trim();
  if (!key) return { status: 0, json: { error: { message: "FIREBASE_NOT_CONFIGURED" } } };
  try {
    const res = await fetch(`https://identitytoolkit.googleapis.com/v1/${endpoint}?key=${encodeURIComponent(key)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(20000),
    });
    const text = await res.text();
    let json: any = {};
    try {
      json = JSON.parse(text);
    } catch {}
    return { status: res.status, json };
  } catch {
    return { status: 0, json: { error: { message: "FIREBASE_UNAVAILABLE" } } };
  }
}

async function firebaseLookupIdToken(idToken: string): Promise<any | null> {
  if (!idToken || idToken.length > 8192) return null;
  const res = await firebaseHttpPost("accounts:lookup", { idToken });
  if (res.status !== 200) return null;
  const user = res.json?.users?.[0];
  if (!user || String(user.localId || "").trim() === "") return null;
  return user;
}

async function firebaseFindLocalUser(fbUser: any): Promise<any | null> {
  const uid = String(fbUser.localId || "").trim();
  if (uid && (await hasColumn("user", "firebase_uid"))) {
    const byUid = await q1("SELECT id FROM user WHERE firebase_uid = ? LIMIT 1", [uid]);
    if (byUid && Number(byUid.id) > 0) return byUid;
  }
  const email = String(fbUser.email || "").trim().toLowerCase();
  if (email) {
    const byEmail = await q1("SELECT id FROM user WHERE LOWER(email) = LOWER(?) LIMIT 1", [email]);
    if (byEmail && Number(byEmail.id) > 0) return byEmail;
  }
  const phone = phoneDigits(String(fbUser.phoneNumber || ""));
  if (phone) {
    const byPhone = await q1("SELECT id FROM user WHERE tel IN (?, ?, ?) LIMIT 1", ["+60" + phone, "0" + phone, phone]);
    if (byPhone && Number(byPhone.id) > 0) return byPhone;
  }
  return null;
}

async function firebaseCompleteLogin(idToken: string, ctx: Ctx): Promise<any> {
  throttleCheck(`flogin-ip:${ctx.ip}`, 60, 600);
  const fbUser = await firebaseLookupIdToken(idToken);
  if (!fbUser) {
    throttleHit(`flogin-ip:${ctx.ip}`, 600);
    fail("Pengesahan Firebase tidak sah atau telah tamat tempoh.", 401);
  }
  const found = await firebaseFindLocalUser(fbUser);
  if (!found) fail("Tiada akaun MYAMANAH didaftarkan untuk akaun Firebase ini.", 404);
  const user = await userById(Number(found.id));
  if (!user) fail("Akaun tidak ditemui.", 404);
  if (user.status !== "ACTIVE") fail("Akaun anda belum aktif. Sila hubungi urus setia.", 403);
  if (String(user.type) !== "ADMIN" && !(await projectLive())) fail(maintenanceError(await projectRow()), 403);
  const localEmail = String(user.email || "").trim().toLowerCase();
  const fbEmail = String(fbUser.email || "").trim().toLowerCase();
  if (localEmail !== "" && fbEmail !== localEmail) {
    fail("E-mel akaun Firebase tidak sepadan dengan akaun MYAMANAH anda.", 403);
  }
  if (localEmail !== "" && !fbUser.emailVerified) {
    fail("Sila sahkan e-mel anda sebelum log masuk.", 403);
  }
  const uid = String(fbUser.localId || "").trim();
  if (uid && (await hasColumn("user", "firebase_uid"))) {
    try {
      await exec("UPDATE user SET firebase_uid = '' WHERE firebase_uid = ? AND id <> ?", [uid, Number(user.id)]);
      const cols = await tableColumns("user");
      if (cols.has("email_verified_at")) {
        await exec("UPDATE user SET firebase_uid = ?, email_verified_at = COALESCE(email_verified_at, NOW()) WHERE id = ?", [
          uid,
          Number(user.id),
        ]);
      } else {
        await exec("UPDATE user SET firebase_uid = ? WHERE id = ?", [uid, Number(user.id)]);
      }
    } catch {}
  }
  await logAction("user", Number(user.id), "LOGIN", Number(user.id));
  return loginPayload(user);
}

export async function registerMember(
  data: any,
  requireAddress = true,
  onlinePayment = false,
  baseUrl = process.env.MYAMANAH_APP_URL || "http://localhost:3000"
): Promise<[number, any]> {
  const name = String(data.name ?? "").trim().toUpperCase();
  const mykadRaw = String(data.mykad ?? "").trim();
  const email = String(data.email ?? "").trim().toLowerCase();
  const telRaw = String(data.tel ?? "").trim();
  const password = String(data.password ?? "");
  const stateCode = String(data.state ?? "").trim();
  const lokalitiId = Number(data.lokaliti ?? 0) || 0;
  const addressInput = String(data.address ?? "").trim();
  const feeId = Number(data.fee ?? 0) || 0;

  const errors: Record<string, string> = {};
  if (name.length < 3) errors.name = "Masukkan nama penuh.";
  if (requireAddress && addressInput.length < 5) errors.address = "Masukkan alamat.";
  const mykadDigits = mykadRaw.replace(/\D/g, "");
  if (mykadDigits.length !== 12) errors.mykad = "Masukkan 12 digit MyKad tanpa -.";
  if (!isGmail(email)) errors.email = "Guna alamat e-mel @gmail.com sahaja.";
  const telDigits = phoneDigits(telRaw);
  if (telDigits.length < 9 || telDigits.length > 10) errors.tel = "Masukkan nombor telefon yang sah tanpa -.";
  if (password !== "" && password.length < 6) errors.password = "Kata laluan sekurang-kurangnya 6 aksara.";
  const state = await q1("SELECT id, code, name FROM state WHERE code = ? LIMIT 1", [stateCode]);
  if (!state) errors.state = "Pilih negeri yang sah.";
  const fee = await q1("SELECT id, name, rm FROM fees WHERE id = ? LIMIT 1", [feeId]);
  if (!fee) errors.fee = "Pilih yuran keahlian.";

  const lokalitiPath: string[] = [];
  let cawanganAddress = "";
  if (lokalitiId <= 0) {
    errors.lokaliti = "Sila pilih pertubuhan cawangan.";
  } else {
    let node = await q1(
      "SELECT l.id, l.name, l.parent, l.address, lt.name AS type_name FROM lokaliti l LEFT JOIN lokaliti_type lt ON lt.id = l.type WHERE l.id = ? LIMIT 1",
      [lokalitiId]
    );
    const types: string[] = [];
    const seen = new Set<number>();
    while (node && types.length < 6 && !seen.has(Number(node.id))) {
      seen.add(Number(node.id));
      if (!lokalitiPath.length) cawanganAddress = String(node.address ?? "").trim();
      types.push(String(node.type_name ?? "").toUpperCase());
      lokalitiPath.push(String(node.name));
      const parentId = Number(node.parent || 0);
      if (parentId <= 0) break;
      node = await q1(
        "SELECT l.id, l.name, l.parent, l.address, lt.name AS type_name FROM lokaliti l LEFT JOIN lokaliti_type lt ON lt.id = l.type WHERE l.id = ? LIMIT 1",
        [parentId]
      );
    }
    if (types.slice(0, 3).join(",") !== "CAWANGAN,KAWASAN,NEGERI") {
      errors.lokaliti = "Pilihan pertubuhan tidak lengkap.";
    } else {
      lokalitiPath.splice(3);
    }
  }
  if (Object.keys(errors).length) {
    return [422, { error: "Sila semak maklumat permohonan.", errors }];
  }

  const dupIc = await q1("SELECT id FROM user WHERE REPLACE(REPLACE(mykad, '-', ''), ' ', '') = ? LIMIT 1", [mykadDigits]);
  if (dupIc) {
    return [
      409,
      {
        error: "MyKad ini telah didaftarkan. Sila log masuk atau gunakan MyKad lain.",
        errors: { mykad: "MyKad ini telah didaftarkan." },
      },
    ];
  }
  const dupEmail = await q1("SELECT id FROM user WHERE LOWER(email) = LOWER(?) LIMIT 1", [email]);
  if (dupEmail) {
    return [
      409,
      {
        error: "E-mel ini telah didaftarkan. Sila log masuk atau gunakan e-mel lain.",
        errors: { email: "E-mel ini telah didaftarkan." },
      },
    ];
  }

  const feeTotal = (() => {
    let amount = Math.round(Number(fee!.rm || 0) * 100) / 100;
    if (String(fee!.name || "").toUpperCase().includes("KEAHLIAN TAHUNAN")) amount += 5;
    return Math.round(amount * 100) / 100;
  })();
  let toyyib = { secret: "", category: "" };
  if (onlinePayment) {
    toyyib = await toyyibpayConfig();
    if (!toyyib.secret || !toyyib.category) {
      return [503, { error: "Gerbang pembayaran ToyyibPay belum dikonfigurasi. Sila hubungi urus setia." }];
    }
  }

  const mykad = mykadDigits;
  const tel = "+60" + telDigits;
  const shortPath: string[] = [];
  for (let part of lokalitiPath) {
    part = part.trim().replace(/^PARTI AMANAH NEGARA\s+/i, "").replace(/^(NEGERI|KAWASAN|CAWANGAN)\s+/i, "");
    if (part) shortPath.push(part);
  }
  const locality = shortPath.length ? shortPath.join(", ") : `Pertubuhan #${lokalitiId}`;
  const address =
    addressInput !== "" ? `${addressInput} — ${locality}` : cawanganAddress !== "" ? cawanganAddress : locality;

  let newId = 0;
  let refNo = "";
  let feeRowId = 0;
  await withTransaction(async (conn) => {
    const [lock] = await conn.query("SELECT ref_no FROM user WHERE ref_no LIKE ? FOR UPDATE", [state!.code + "%"]);
    let next = 1;
    for (const row of lock as any[]) {
      const suffix = String(row.ref_no).slice(String(state!.code).length);
      if (suffix && /^\d+$/.test(suffix)) next = Math.max(next, Number(suffix) + 1);
    }
    refNo = String(state!.code) + pad(next, 8);
    const passHash = hashPassword(password !== "" ? password : randomHex(16));
    const [ins] = await conn.query(
      "INSERT INTO user (status, ref_no, type, mykad, email, tel, passw, name, address, state, avatar) VALUES ('WAITING', ?, 'AHLI', ?, ?, ?, ?, ?, ?, ?, 'user_avatar.webp')",
      [refNo, mykad, email, tel, passHash, name, address, Number(state!.id)]
    );
    newId = (ins as any).insertId;
    const [roleRows] = await conn.query(
      "SELECT r.id FROM role r JOIN lokaliti l ON l.type = r.lokaliti_type WHERE l.id = ? AND r.iso = 'AHLI' ORDER BY r.id LIMIT 1",
      [lokalitiId]
    );
    let roleId = Number((roleRows as any[])[0]?.id || 0);
    if (roleId <= 0) {
      const [r2] = await conn.query("SELECT id FROM role WHERE iso = 'AHLI' ORDER BY id LIMIT 1");
      roleId = Number((r2 as any[])[0]?.id || 0);
    }
    if (roleId > 0) {
      await conn.query(
        "INSERT INTO lokaliti_people (status, lokaliti, user, role, excuse_transfer, excuse_berhenti, date_apply_transfer, date_apply_berhenti) VALUES ('WAITING', ?, ?, ?, '', '', NULL, NULL)",
        [lokalitiId, newId, roleId]
      );
    }
    if (onlinePayment) {
      const [fi] = await conn.query(
        "INSERT INTO user_fees (status, user, fees, date, rm, pay_ref, method) VALUES ('WAITING', ?, ?, NOW(), ?, '', 'FPX')",
        [newId, Number(fee!.id), feeTotal.toFixed(2)]
      );
      feeRowId = (fi as any).insertId;
    }
  });

  let billCode = "";
  if (onlinePayment) {
    try {
      billCode = await createToyyibBill(toyyib, {
        billName: `Yuran Ahli ${refNo}`.replace(/[^A-Za-z0-9 _]+/g, " ").slice(0, 30).trim(),
        billDesc: `Yuran ${fee!.name} ${refNo}`.replace(/[^A-Za-z0-9 _]+/g, " ").slice(0, 100).trim(),
        amount: feeTotal,
        refNo,
        name,
        email,
        tel: "0" + telDigits,
        returnUrl: `${baseUrl}/bayaran`,
        callbackUrl: `${baseUrl}/api/v1/toyyibpay/callback`,
      });
    } catch {
      await exec("DELETE FROM user_fees WHERE id = ?", [feeRowId]);
      await exec("DELETE FROM lokaliti_people WHERE user = ?", [newId]);
      await exec("DELETE FROM user WHERE id = ?", [newId]);
      return [502, { error: "Gagal memulakan pembayaran ToyyibPay. Sila cuba lagi." }];
    }
    await exec("UPDATE user_fees SET pay_ref = ? WHERE id = ?", [billCode, feeRowId]);
  }

  // Local clone: confirmation e-mail is logged, not sent.
  try {
    const url = process.env.MYAMANAH_APP_URL || "http://localhost:3000";
    const token = confirmToken(newId, lokalitiId);
    await smtpSend({
      to: email,
      subject: "Pengesahan Pendaftaran Ahli MYAMANAH",
      text: `Salam sejahtera, ${name}.\r\n\r\nNo. rujukan : ${refNo}\r\nPertubuhan : ${locality}\r\n\r\nSahkan pendaftaran: ${url}/konfirmasi?token=${encodeURIComponent(token)}`,
    });
  } catch {}

  const result: any = { ref_no: refNo, user: await userById(newId) };
  if (onlinePayment && billCode) {
    result.bill_code = billCode;
    result.payment_url = `https://toyyibpay.com/${encodeURIComponent(billCode)}`;
    result.fee_total = feeTotal;
  }
  return [201, result];
}

export async function createToyyibBill(
  config: { secret: string; category: string },
  params: {
    billName: string;
    billDesc: string;
    amount: number;
    refNo: string;
    name: string;
    email: string;
    tel: string;
    returnUrl: string;
    callbackUrl: string;
  }
): Promise<string> {
  const form = new URLSearchParams();
  form.set("userSecretKey", config.secret);
  form.set("categoryCode", config.category);
  form.set("billName", params.billName);
  form.set("billDescription", params.billDesc);
  form.set("price", String(Math.max(100, Math.round(params.amount * 100))));
  form.set("chargeToCustomer", "1");
  form.set("billReturnUrl", params.returnUrl);
  form.set("billCallbackUrl", params.callbackUrl);
  form.set("billExternalReferenceNo", params.refNo);
  form.set("billTo", params.name);
  form.set("billEmail", params.email);
  form.set("billPhone", params.tel);
  form.set("billSplitPayment", "0");
  const res = await fetch("https://toyyibpay.com/index.php/api/createBill", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: form.toString(),
    signal: AbortSignal.timeout(20000),
  });
  const text = await res.text();
  let data: any = null;
  try {
    data = JSON.parse(text);
  } catch {}
  const code = Array.isArray(data) ? data[0]?.BillCode : data?.BillCode;
  if (!res.ok || !code) throw new Error(`ToyyibPay bill failed: ${res.status}`);
  return String(code);
}

export async function handle(ctx: Ctx) {
  const { method, path: p } = ctx;

  if (method === "GET" && (p === "/" || p === "/health")) {
    await q1("SELECT 1");
    return ok({ ok: true, db: true, time: new Date().toISOString() });
  }

  if (method === "POST" && p === "/login") {
    const data = ctx.body || {};
    const email = String(data.email ?? "").trim();
    const password = String(data.password ?? "");
    if (!email || !password) fail("E-mel dan kata laluan diperlukan.", 422);
    const loginKey = `login:${ctx.ip}:${email.toLowerCase()}`;
    throttleCheck(loginKey, 8, 600);
    throttleCheck(`login-ip:${ctx.ip}`, 60, 600);
    // ORDER BY id: duplicate emails exist in legacy data; always resolve the oldest account.
    const found = await q1("SELECT id, passw FROM user WHERE LOWER(email) = LOWER(?) ORDER BY id LIMIT 1", [email]);
    let verified = false;
    if (found) {
      const stored = String(found.passw || "");
      if (stored.startsWith("$2")) {
        verified = passwordMatches(password, stored);
      } else if (stored === password) {
        await exec("UPDATE user SET passw = ? WHERE id = ?", [hashPassword(password), Number(found.id)]);
        verified = true;
      }
    }
    if (!verified) {
      throttleHit(loginKey, 600);
      throttleHit(`login-ip:${ctx.ip}`, 600);
      fail("E-mel atau kata laluan tidak sah.", 401);
    }
    throttleClear(loginKey);
    const user = await userById(Number(found!.id));
    if (!user) fail("Akaun tidak ditemui.", 404);
    if (user.status !== "ACTIVE") fail("Akaun anda belum aktif. Sila hubungi urus setia.", 403);
    if (String(user.type) !== "ADMIN" && !(await projectLive())) fail(maintenanceError(await projectRow()), 403);
    await logAction("user", Number(user.id), "LOGIN", Number(user.id));
    return ok(await loginPayload(user));
  }

  if (method === "GET" && p === "/firebase/config") {
    const r = await firebaseConfigRow();
    const str = (k: string) => String(r[k] || "").trim();
    return ok({
      enabled: await firebaseEnabled(),
      projectId: str("firebase_project_id"),
      apiKey: str("firebase_api_key"),
      authDomain: str("firebase_auth_domain") || (str("firebase_project_id") ? `${str("firebase_project_id")}.firebaseapp.com` : ""),
      appId: str("firebase_app_id"),
      messagingSenderId: str("firebase_sender_id"),
      measurementId: str("firebase_measurement_id"),
      sqlConnect: {
        serviceId: str("sqlconnect_service_id"),
        location: str("sqlconnect_location"),
        instanceId: str("sqlconnect_instance_id"),
        database: str("sqlconnect_database"),
      },
    });
  }

  if (method === "POST" && p === "/firebase-login") {
    const idToken = String(ctx.body?.id_token ?? "").trim();
    if (!idToken) fail("Token Firebase diperlukan.", 422);
    if (!(await firebaseEnabled())) fail("Firebase belum dikonfigurasi. Sila guna e-mel dan kata laluan.", 503);
    return ok(await firebaseCompleteLogin(idToken, ctx));
  }

  if (method === "GET" && p === "/google/status") {
    return ok({ enabled: false, client_id: "" });
  }

  if (method === "POST" && p === "/google-login") {
    const credential = String(ctx.body?.credential ?? "").trim();
    if (!credential) fail("Pengesahan akaun Google diperlukan. Sila guna pemilih akaun Google.", 422);
    fail("Log masuk Google tidak tersedia dalam mod tempatan. Sila guna e-mel dan kata laluan.", 503);
  }

  if (method === "GET" && p === "/session") {
    const token = ctx.token || String(ctx.query.get("token") || "").trim();
    const stored = await sessionTouch(token);
    if (!stored) fail("Sesi log masuk telah tamat. Sila log masuk semula.", 401);
    const user = await userById(Number(stored.user || 0));
    if (!user) {
      await sessionForget(token);
      fail("Akaun tidak ditemui.", 404);
    }
    if (user.status !== "ACTIVE") {
      await sessionForget(token);
      fail("Akaun anda belum aktif. Sila hubungi urus setia.", 403);
    }
    if (String(user.type) !== "ADMIN" && !(await projectLive())) {
      await sessionForget(token);
      fail(maintenanceError(await projectRow()), 403);
    }
    return ok(await loginPayload(user, token));
  }

  if (method === "GET" && p === "/session/check") {
    const token = ctx.token || String(ctx.query.get("token") || "").trim();
    const stored = await sessionTouch(token);
    if (!stored) fail("Sesi log masuk telah tamat. Sila log masuk semula.", 401);
    const user = await userById(Number(stored.user || 0));
    if (!user) {
      await sessionForget(token);
      fail("Akaun tidak ditemui.", 404);
    }
    if (String(user.type) !== "ADMIN" && !(await projectLive())) {
      await sessionForget(token);
      fail(maintenanceError(await projectRow()), 403);
    }
    return ok({ ok: true });
  }

  if (method === "POST" && p === "/logout") {
    const token = String(ctx.body?.session ?? "").trim();
    const stored = await sessionTouch(token);
    await sessionForget(token);
    const uid = Number(stored?.user || 0);
    if (uid > 0) await logAction("user", uid, "LOGOUT", uid);
    return ok({ ok: true });
  }

  if (method === "POST" && p === "/register") {
    throttleCheck(`register-ip:${ctx.ip}`, 60, 3600);
    throttleHit(`register-ip:${ctx.ip}`, 3600);
    const [status, payload] = await registerMember(ctx.body || {}, true, true, publicBase(ctx));
    if (status === 201 && payload?.user?.id) await logAction("user", Number(payload.user.id), "ADD", Number(payload.user.id));
    return ok(payload, status);
  }

  if (method === "POST" && p === "/register/bulk") {
    const data = ctx.body || {};
    const actorId = Number(data.user || 0);
    if (actorId <= 0) {
      return ok({ error: "Sesi tamat. Sila log masuk semula.", errors: { password: "Sesi tamat. Sila log masuk semula." } }, 401);
    }
    if (!isManagement(ctx.auth)) fail("Hanya pengurusan boleh mendaftar ahli secara pukal.", 403);
    const pw = String(data.password ?? "");
    if (!pw) {
      return ok({ error: "Masukkan kata laluan anda.", errors: { password: "Masukkan kata laluan anda." } }, 422);
    }
    const stored = await q1("SELECT passw FROM user WHERE id = ? LIMIT 1", [actorId]);
    if (!passwordMatches(pw, String(stored?.passw || ""))) {
      return ok({ error: "Kata laluan tidak sah.", errors: { password: "Kata laluan tidak sah." } }, 422);
    }
    const members = Array.isArray(data.members) ? data.members : [];
    if (!members.length) {
      return ok({ error: "Tambah sekurang-kurangnya seorang ahli.", errors: { members: "Tambah sekurang-kurangnya seorang ahli." }, created: [] });
    }
    if (members.length > 20) {
      return ok({ error: "Maksimum 20 ahli untuk satu pendaftaran pukal.", errors: { members: "Maksimum 20 ahli." }, created: [] });
    }
    const created: any[] = [];
    const rowErrors: Record<string, any> = {};
    let firstCreatedId = 0;
    for (let i = 0; i < members.length; i++) {
      const row = { ...(members[i] || {}), state: data.state ?? "", lokaliti: data.lokaliti ?? 0, fee: data.fee ?? 0 };
      const [status, result] = await registerMember(row, false, false);
      if (status === 201) {
        if (!firstCreatedId) firstCreatedId = Number(result.user?.id || 0);
        created.push({ row: i, ref_no: result.ref_no, name: result.user?.name ?? String(row.name || "") });
      } else {
        rowErrors[String(i)] = result.errors || { umum: String(result.error || "Ralat pendaftaran.") };
      }
    }
    if (firstCreatedId) await logAction("user", firstCreatedId, "ADD", actorId);
    return ok({ created, errors: rowErrors });
  }

  if (method === "GET" && p === "/register/check-mykad") {
    throttleCheck(`register-mykad-ip:${ctx.ip}`, 240, 600);
    throttleHit(`register-mykad-ip:${ctx.ip}`, 600);
    const digits = String(ctx.query.get("mykad") || ctx.query.get("value") || "").replace(/\D/g, "");
    if (digits.length !== 12) return ok({ valid: false, exists: false });
    const found = await q1("SELECT id FROM user WHERE REPLACE(REPLACE(mykad, '-', ''), ' ', '') = ? LIMIT 1", [digits]);
    return ok({ valid: true, exists: !!found });
  }

  if (method === "POST" && p === "/support") {
    throttleCheck(`support-ip:${ctx.ip}`, 10, 600);
    throttleHit(`support-ip:${ctx.ip}`, 600);
    const data = ctx.body || {};
    const name = String(data.name ?? "").trim();
    const email = String(data.email ?? "").trim();
    const subject = String(data.subject ?? "").trim().replace(/[\r\n]+/g, " ");
    const message = String(data.message ?? "").trim();
    const errors: Record<string, string> = {};
    if (name.length < 3) errors.name = "Masukkan nama anda.";
    if (!isEmail(email)) errors.email = "Alamat e-mel tidak sah.";
    if (message.length < 10) errors.message = "Mesej sekurang-kurangnya 10 aksara.";
    if (Object.keys(errors).length) failPayload(422, { error: "Sila semak maklumat mesej.", errors });
    const row = await q1("SELECT owner_email FROM project ORDER BY id LIMIT 1");
    const to = String(row?.owner_email || "").trim() || "admin@myamanah.my";
    const sent = await smtpSend({
      to,
      fromEmail: email,
      subject: subject ? `Hubungi Kami: ${subject}` : "Hubungi Kami: Mesej daripada laman web",
      text: `Nama: ${name}\nE-mel: ${email}\n\n${message}`,
    });
    if (!sent) fail("E-mel tidak dapat dihantar buat masa ini. Sila cuba lagi atau hubungi urus setia.", 500);
    return ok({ message: "E-mel anda telah dihantar. Urus setia akan membalas dalam masa 24 jam." });
  }

  if (method === "GET" && p === "/confirm") {
    const parsed = confirmParse(String(ctx.query.get("token") || "").trim());
    if (!parsed) fail("Pautan pengesahan tidak sah atau telah tamat tempoh.", 410);
    const user = await userById(parsed.id);
    if (!user) fail("Akaun tidak ditemui.", 404);
    const levels = await lokalitiChain(parsed.cawangan);
    return ok({
      user: { id: Number(user.id), name: user.name, ref_no: user.ref_no, email: user.email, status: user.status },
      levels,
      secretaries: await setiausahaRows(levels),
      project: await projectRow(),
    });
  }

  if (method === "POST" && p === "/confirm") {
    const data = ctx.body || {};
    const parsed = confirmParse(String(data.token || "").trim());
    if (!parsed) fail("Pautan pengesahan tidak sah atau telah tamat tempoh.", 410);
    const password = String(data.password ?? "");
    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
      return ok(
        { error: "Kata laluan terlalu lemah.", errors: { password: "Sekurang-kurangnya 8 aksara, mengandungi huruf dan nombor." } },
        422
      );
    }
    const user = await userById(parsed.id);
    if (!user) fail("Akaun tidak ditemui.", 404);
    await exec("UPDATE user SET passw = ? WHERE id = ?", [hashPassword(password), parsed.id]);
    if (await hasColumn("user", "firebase_uid")) {
      const idToken = String(data.id_token || "").trim();
      if (idToken && (await firebaseEnabled())) {
        // Remote Firebase token linking is not performed in the local clone.
      }
    }
    await logAction("user", parsed.id, "EDIT", parsed.id);
    return ok({ ok: true, status: String(user.status) });
  }

  if (method === "GET" && p === "/states") {
    return ok({ states: await q("SELECT id, code, name FROM state ORDER BY id") });
  }

  if (method === "GET" && p === "/fees") {
    const fees = await q("SELECT id, iso, name, rm FROM fees ORDER BY id");
    return ok({ fees: fees.map((f) => ({ ...f, id: Number(f.id), rm: Number(f.rm) })) });
  }

  if (method === "GET" && p === "/activity_types") {
    let rows: any[] = [];
    if (await hasTable("activity_type")) {
      const cols = await tableColumns("activity_type");
      const typeCol = cols.has("type") ? "type" : "''";
      const qtyCol = cols.has("qty_perwakilan") ? "qty_perwakilan" : "NULL AS qty_perwakilan";
      const calmCol = cols.has("day_calmdown") ? "day_calmdown" : "NULL AS day_calmdown";
      rows = await q(`SELECT id, ${typeCol} AS type, iso, name, ${qtyCol}, ${calmCol} FROM activity_type ORDER BY id`);
      rows = rows.map((r) => ({
        ...r,
        id: Number(r.id),
        qty_perwakilan: cols.has("qty_perwakilan") ? (r.qty_perwakilan == null ? null : Number(r.qty_perwakilan)) : undefined,
        day_calmdown: cols.has("day_calmdown") ? (r.day_calmdown == null ? null : Number(r.day_calmdown)) : undefined,
      }));
    }
    return ok({ types: rows });
  }

  // ToyyibPay status/callback are implemented in fees module (shared helpers).
  return null;
}

export { };
