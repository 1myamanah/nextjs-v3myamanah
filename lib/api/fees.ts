import crypto from "crypto";
import { q, q1, exec, hasColumn, withTransaction } from "../db";
import { fail, failPayload, ok } from "../http";
import {
  Ctx,
  ACTIVITY_MANAGEMENT_TYPES,
  FEE_PAY_METHODS,
  authTargetUser,
  currentLokalitiId,
  feeManageRole,
  lokalitiDescendantIds,
  logAction,
  name2Select,
  userById,
} from "./core";
import { feePasswordError, phoneDigits, toyyibpayConfig } from "./util";

const FEE_MEMBERSHIP_SQL = `lp.id = COALESCE(
  (SELECT MAX(x.id) FROM lokaliti_people x WHERE x.user = uf.user AND x.status = 'ACTIVE'),
  (SELECT MAX(x.id) FROM lokaliti_people x WHERE x.user = uf.user)
)`;

const MEMBER_MEMBERSHIP_SQL = `lp.id = COALESCE(
  (SELECT MAX(x.id) FROM lokaliti_people x WHERE x.user = u.id AND x.status = 'ACTIVE'),
  (SELECT MAX(x.id) FROM lokaliti_people x WHERE x.user = u.id)
)`;

async function feeSelect(): Promise<string> {
  const name2 = await name2Select("l", "lokaliti_name2");
  return `SELECT uf.id, uf.status, uf.date, uf.rm, uf.pay_ref, uf.method, uf.fees, uf.user,
    u.name AS user_name, u.ref_no, u.mykad,
    f.name AS fee_name, f.iso AS fee_iso,
    l.id AS lokaliti_id, l.name AS lokaliti_name, ${name2}, lt.name AS lokaliti_type
    FROM user_fees uf
    JOIN user u ON u.id = uf.user
    LEFT JOIN fees f ON f.id = uf.fees
    LEFT JOIN lokaliti_people lp ON ${FEE_MEMBERSHIP_SQL}
    LEFT JOIN lokaliti l ON l.id = lp.lokaliti
    LEFT JOIN lokaliti_type lt ON lt.id = l.type`;
}

function feePayload(row: any): any {
  return {
    id: Number(row.id),
    status: String(row.status ?? ""),
    date: String(row.date ?? ""),
    rm: Number(row.rm || 0),
    pay_ref: String(row.pay_ref ?? ""),
    method: String(row.method ?? ""),
    fee_name: String(row.fee_name ?? ""),
    fee_iso: String(row.fee_iso ?? ""),
    user: Number(row.user || 0),
    user_name: String(row.user_name ?? ""),
    ref_no: String(row.ref_no ?? ""),
    mykad: String(row.mykad ?? ""),
    lokaliti: Number(row.lokaliti_id || 0),
    lokaliti_name: String(row.lokaliti_name ?? ""),
    lokaliti_name2: String(row.lokaliti_name2 ?? ""),
    lokaliti_type: String(row.lokaliti_type ?? ""),
  };
}

async function feeScopeWhere(user: any, scope: number): Promise<[string, any[]]> {
  if (!user) return [" AND 1 = 0", []];
  const userId = Number(user.id);
  if (!(await feeManageRole(user))) return [" AND uf.user = ?", [userId]];
  if (scope > 0) {
    const ids = await lokalitiDescendantIds(scope);
    if (!ids.length) return [" AND 1 = 0", []];
    return [` AND l.id IN (${ids.map(() => "?").join(",")})`, ids];
  }
  if (ACTIVITY_MANAGEMENT_TYPES.includes(String(user.type))) return ["", []];
  const ids = await lokalitiDescendantIds(await currentLokalitiId(userId));
  if (!ids.length) return [" AND 1 = 0", []];
  return [` AND l.id IN (${ids.map(() => "?").join(",")})`, ids];
}

async function feeMemberScopeWhere(user: any, scope: number): Promise<[string, any[]]> {
  if (!user) return [" AND 1 = 0", []];
  if (scope > 0) {
    const ids = await lokalitiDescendantIds(scope);
    if (!ids.length) return [" AND 1 = 0", []];
    return [` AND l.id IN (${ids.map(() => "?").join(",")})`, ids];
  }
  if (ACTIVITY_MANAGEMENT_TYPES.includes(String(user.type))) return ["", []];
  if (!(await feeManageRole(user))) return [" AND u.id = ?", [Number(user.id)]];
  const ids = await lokalitiDescendantIds(await currentLokalitiId(Number(user.id)));
  if (!ids.length) return [" AND 1 = 0", []];
  return [` AND l.id IN (${ids.map(() => "?").join(",")})`, ids];
}

async function feeRowScope(user: any, ids: number[], scope: number): Promise<number[]> {
  const [where, params] = await feeScopeWhere(user, scope);
  const rows = await q(
    `SELECT uf.id FROM user_fees uf
     JOIN user u ON u.id = uf.user
     LEFT JOIN lokaliti_people lp ON ${FEE_MEMBERSHIP_SQL}
     LEFT JOIN lokaliti l ON l.id = lp.lokaliti
     WHERE uf.id IN (${ids.map(() => "?").join(",")})${where}`,
    [...ids, ...params]
  );
  return rows.map((r) => Number(r.id));
}

async function financeFeeTransRef(conn: any, iso: string, date: string): Promise<string> {
  const year = date.slice(0, 4);
  for (let i = 0; i < 50; i++) {
    const ref = `${iso.toUpperCase()}/${year}/${String(crypto.randomInt(0, 100000)).padStart(5, "0")}`;
    const [chk] = await conn.query("SELECT COUNT(*) AS c FROM finance_trans WHERE trans_no = ?", [ref]);
    if (Number((chk as any[])[0]?.c || 0) === 0) return ref;
  }
  return `${iso.toUpperCase()}/${year}/${String(crypto.randomInt(0, 100000)).padStart(5, "0")}`;
}

async function financeFeeAccountId(conn: any, userId: number, cash: boolean): Promise<number> {
  const [locRows] = await conn.query(
    "SELECT lokaliti FROM lokaliti_people WHERE user = ? AND lokaliti > 0 ORDER BY (status = 'ACTIVE') DESC, id DESC LIMIT 1",
    [userId]
  );
  let localityId = Number(((locRows as any[])[0]?.lokaliti) || 0);
  const cashExpr = "(UPPER(COALESCE(a.bank, '')) LIKE 'TUNAI%' OR UPPER(COALESCE(a.acc_no, '')) LIKE 'TUNAI%' OR a.acc_no IS NULL)";
  const order = cash ? cashExpr : `NOT (${cashExpr})`;
  let guard = 0;
  while (localityId > 0 && guard < 12) {
    const [accRows] = await conn.query(
      `SELECT a.id FROM finance_acc a WHERE a.locality = ? ORDER BY CASE WHEN ${order} THEN 0 ELSE 1 END, a.id ASC LIMIT 1`,
      [localityId]
    );
    const accId = Number(((accRows as any[])[0]?.id) || 0);
    if (accId > 0) return accId;
    const [parRows] = await conn.query("SELECT parent FROM lokaliti WHERE id = ? LIMIT 1", [localityId]);
    localityId = Number(((parRows as any[])[0]?.parent) || 0);
    guard++;
  }
  const [first] = await conn.query("SELECT id FROM finance_acc ORDER BY id LIMIT 1");
  return Number(((first as any[])[0]?.id) || 0);
}

async function financeFeeRecordTrans(conn: any, feeRowId: number, actorId = 0): Promise<void> {
  const [rows] = await conn.query(
    `SELECT uf.id, uf.rm, uf.method, uf.user, u.name AS user_name
     FROM user_fees uf JOIN user u ON u.id = uf.user WHERE uf.id = ? LIMIT 1`,
    [feeRowId]
  );
  const row = (rows as any[])[0];
  if (!row) return;
  const userId = Number(row.user || 0);
  const name = String(row.user_name || "").trim() || "-";
  const method = String(row.method || "").trim().toUpperCase();
  const isCash = method === "CASH" || method === "TUNAI";
  const note = isCash ? `BAYARAN YURAN TUNAI OLEH ${name}` : `BAYARAN ${method !== "" ? method : "LAIN"} OLEH ${name}`;
  const accId = await financeFeeAccountId(conn, userId, isCash);
  if (accId <= 0) {
    console.error("[myamanah-fee-finance] Tiada akaun kewangan untuk yuran #" + feeRowId);
    return;
  }
  const d = new Date();
  const p = (x: number) => String(x).padStart(2, "0");
  const date = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
  const transNo = await financeFeeTransRef(conn, "FEES", date);
  const regUser = actorId > 0 ? actorId : userId > 0 ? userId : 1;
  const [res] = await conn.query(
    "INSERT INTO finance_trans (ope, type, acc, trans_no, date, rm, note, reg_user) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    ["PENDAPATAN", 1, accId, transNo, date, Number(row.rm || 0).toFixed(2), note, regUser]
  );
  await logAction("finance_trans", Number((res as any).insertId), "ADD", regUser);
}

async function activatePendingMemberships(conn: any, userIds: number[]): Promise<number> {
  const ids = [...new Set(userIds.map((x) => Number(x) || 0).filter((x) => x > 0))];
  if (!ids.length) return 0;
  const [res] = await conn.query(
    `UPDATE lokaliti_people SET status = 'ACTIVE'
     WHERE user IN (${ids.map(() => "?").join(",")})
       AND status = 'WAITING'
       AND (date_apply_transfer IS NULL OR date_apply_transfer = '0000-00-00 00:00:00')
       AND (date_apply_berhenti IS NULL OR date_apply_berhenti = '0000-00-00 00:00:00')`,
    ids
  );
  return Number((res as any).affectedRows || 0);
}

async function toyyibFeeRowsByBill(billCode: string): Promise<any[]> {
  return q(
    `SELECT uf.id, uf.user, uf.fees, uf.status, uf.rm, uf.pay_ref,
            u.ref_no AS user_ref_no, u.name AS user_name, f.name AS fee_name
     FROM user_fees uf JOIN user u ON u.id = uf.user LEFT JOIN fees f ON f.id = uf.fees
     WHERE uf.pay_ref = ? ORDER BY uf.id DESC`,
    [billCode]
  );
}

async function toyyibFeeRowByBill(billCode: string): Promise<any | null> {
  const rows = await toyyibFeeRowsByBill(billCode);
  if (!rows.length) return null;
  const row: any = { ...rows[0] };
  if (rows.length > 1) {
    let total = 0;
    for (const item of rows) total += Number(item.rm || 0);
    row.rm = total;
    row.fee_name = `${rows.length} rekod yuran`;
  }
  return row;
}

async function toyyibMarkFee(billCode: string, paid: boolean): Promise<any | null> {
  const rows = await toyyibFeeRowsByBill(billCode);
  if (!rows.length) return null;
  if (paid) {
    await withTransaction(async (conn) => {
      const unpaidIds = rows.filter((r) => String(r.status || "") !== "PAID").map((r) => Number(r.id));
      await conn.query("UPDATE user_fees SET status = 'PAID', method = 'FPX', date = NOW() WHERE pay_ref = ?", [billCode]);
      for (const feeId of unpaidIds) await financeFeeRecordTrans(conn, feeId);
      await activatePendingMemberships(conn, rows.map((r) => Number(r.user)));
    });
  } else {
    await exec("UPDATE user_fees SET status = 'WAITING', method = 'FPX' WHERE pay_ref = ? AND status <> 'PAID'", [billCode]);
  }
  return toyyibFeeRowByBill(billCode);
}

function toyyibBaseUrl(): string {
  return String(process.env.MYAMANAH_APP_URL || "http://localhost:3000").replace(/\/+$/, "");
}

function cleanBillText(value: string, max: number): string {
  let clean = value.replace(/[^A-Za-z0-9 _]+/g, " ").replace(/\s+/g, " ").trim();
  if (max > 0 && clean.length > max) clean = clean.slice(0, max).trimEnd();
  return clean;
}

async function toyyibHttpPost(url: string, params: Record<string, string>): Promise<string> {
  const form = new URLSearchParams(params);
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body: form.toString(),
    signal: AbortSignal.timeout(20000),
  });
  return await res.text();
}

async function toyyibCreateBill(
  config: { secret: string; category: string },
  billName: string,
  billDesc: string,
  amount: number,
  refNo: string,
  billTo: string,
  billEmail: string,
  billPhone: string,
  returnUrl: string,
  callbackUrl: string
): Promise<string> {
  const cents = Math.round(amount * 100);
  if (cents < 100) throw new Error("ToyyibPay: jumlah bayaran minimum RM1.00.");
  const body = await toyyibHttpPost("https://toyyibpay.com/index.php/api/createBill", {
    userSecretKey: config.secret,
    categoryCode: config.category,
    billName,
    billDescription: billDesc,
    billPriceSetting: "1",
    billPayorInfo: "1",
    billAmount: String(cents),
    billReturnUrl: returnUrl,
    billCallbackUrl: callbackUrl,
    billExternalReferenceNo: refNo,
    billTo,
    billEmail,
    billPhone,
    billSplitPayment: "0",
    billSplitPaymentArgs: "",
    billPaymentChannel: "0",
  });
  const decoded = (() => {
    try {
      return JSON.parse(body.trim());
    } catch {
      return null;
    }
  })();
  if (Array.isArray(decoded) && decoded[0]?.BillCode) return String(decoded[0].BillCode);
  if (decoded && typeof decoded === "object" && (decoded as any).BillCode) return String((decoded as any).BillCode);
  if (decoded && typeof decoded === "object" && String((decoded as any).status || "").toLowerCase() === "error") {
    throw new Error("ToyyibPay: " + String((decoded as any).msg || "createBill gagal."));
  }
  const plain = body.replace(/<[^>]*>/g, "").trim();
  throw new Error("ToyyibPay: " + (plain !== "" ? plain.slice(0, 200) : "respons createBill tidak sah."));
}

async function toyyibBillStatus(secret: string, billCode: string): Promise<"PAID" | "WAITING"> {
  const body = await toyyibHttpPost("https://toyyibpay.com/index.php/api/getBillTransactions", {
    billCode,
    userSecretKey: secret,
  });
  let decoded: any;
  try {
    decoded = JSON.parse(body.trim());
  } catch {
    throw new Error("ToyyibPay: respons getBillTransactions tidak sah.");
  }
  if (!Array.isArray(decoded)) {
    if (decoded && String(decoded.status || "").toLowerCase() === "error") {
      throw new Error("ToyyibPay: " + String(decoded.msg || "getBillTransactions gagal."));
    }
    throw new Error("ToyyibPay: respons getBillTransactions tidak sah.");
  }
  for (const row of decoded) {
    if (row && String(row.billpaymentStatus ?? "") === "1") return "PAID";
  }
  return "WAITING";
}

function ph(ids: number[]): string {
  return ids.map(() => "?").join(",");
}

export async function handle(ctx: Ctx): Promise<any> {
  const { method, path: p } = ctx;
  const body = ctx.body || {};

  if (method === "GET" && p === "/user_fees/list") {
    const user = await userById(Number(ctx.query.get("user") || 0));
    if (!user) fail("Akaun tidak ditemui.", 404);
    const [where, params] = await feeScopeWhere(user, ctx.scope);
    const rows = await q(
      `${await feeSelect()} WHERE 1 = 1${where} ORDER BY uf.date DESC, uf.id DESC LIMIT 1000`,
      params
    );
    return ok({ fees: rows.map(feePayload), can_manage: await feeManageRole(user) });
  }

  if (method === "GET" && p === "/user_fees/members") {
    const actor = await userById(Number(ctx.query.get("user") || 0));
    if (!actor) fail("Akaun tidak ditemui.", 404);
    if (!(await feeManageRole(actor))) fail("Anda tiada kebenaran menambah rekod yuran.", 403);
    const [where, params] = await feeMemberScopeWhere(actor, ctx.scope);
    const rows = await q(
      `SELECT u.id, u.name, u.mykad, u.ref_no, l.name AS lokaliti_name, lt.name AS lokaliti_type
       FROM user u
       LEFT JOIN lokaliti_people lp ON ${MEMBER_MEMBERSHIP_SQL}
       LEFT JOIN lokaliti l ON l.id = lp.lokaliti
       LEFT JOIN lokaliti_type lt ON lt.id = l.type
       WHERE 1 = 1${where}
       ORDER BY u.name LIMIT 1000`,
      params
    );
    return ok({
      members: rows.map((r) => ({
        id: Number(r.id),
        name: String(r.name ?? ""),
        mykad: String(r.mykad ?? ""),
        ref_no: String(r.ref_no ?? ""),
        lokaliti_name: String(r.lokaliti_name ?? ""),
        lokaliti_type: String(r.lokaliti_type ?? ""),
      })),
    });
  }

  if (method === "POST" && p === "/user_fees/create") {
    const actorId = Number(body.user || 0);
    const actor = await userById(actorId);
    if (!actor) fail("Akaun tidak ditemui.", 404);
    if (!(await feeManageRole(actor))) fail("Anda tiada kebenaran menambah rekod yuran.", 403);
    const memberId = Number(body.member || 0);
    const feeId = Number(body.fees || 0);
    const methodValue = String(body.method ?? "").trim().toUpperCase();
    const payRef = String(body.pay_ref ?? "").trim();
    const errors: Record<string, string> = {};
    let feeRow: any = null;
    if (feeId <= 0) errors.fees = "Pilih jenis yuran.";
    else {
      feeRow = await q1("SELECT id, rm FROM fees WHERE id = ? LIMIT 1", [feeId]);
      if (!feeRow) errors.fees = "Jenis yuran tidak ditemui.";
    }
    if (memberId <= 0) errors.member = "Pilih ahli.";
    else {
      const [where, params] = await feeMemberScopeWhere(actor, ctx.scope);
      const found = await q1(
        `SELECT u.id FROM user u
         LEFT JOIN lokaliti_people lp ON ${MEMBER_MEMBERSHIP_SQL}
         LEFT JOIN lokaliti l ON l.id = lp.lokaliti
         WHERE u.id = ?${where} LIMIT 1`,
        [memberId, ...params]
      );
      if (!found) errors.member = "Ahli tidak sah atau di luar pertubuhan anda.";
    }
    if (!FEE_PAY_METHODS.includes(methodValue)) errors.method = "Pilih kaedah bayaran yang sah.";
    const passError = await feePasswordError(actorId, String(body.password ?? ""));
    if (passError) errors.password = passError;
    if (Object.keys(errors).length) failPayload(422, { error: "Sila semak maklumat yuran.", errors });
    const newId = await withTransaction(async (conn) => {
      const [res] = await conn.query(
        "INSERT INTO user_fees (status, user, fees, date, rm, pay_ref, method) VALUES ('PAID', ?, ?, NOW(), ?, ?, ?)",
        [memberId, feeId, Number(feeRow.rm || 0).toFixed(2), payRef === "" ? null : payRef, methodValue]
      );
      const id = Number((res as any).insertId);
      await financeFeeRecordTrans(conn, id, actorId);
      await activatePendingMemberships(conn, [memberId]);
      return id;
    });
    await logAction("user_fees", newId, "ADD", actorId);
    const row = await q1(`${await feeSelect()} WHERE uf.id = ? LIMIT 1`, [newId]);
    return ok({ ok: true, fee: feePayload(row) }, 201);
  }

  if (method === "POST" && p === "/user_fees/pay") {
    const userId = Number(body.user || 0);
    const user = await userById(userId);
    if (!user) fail("Akaun tidak ditemui.", 404);
    if (!(await feeManageRole(user))) fail("Anda tiada kebenaran merekod bayaran yuran.", 403);
    const rawIds = Array.isArray(body.ids) ? body.ids : [];
    const ids: number[] = [...new Set<number>(rawIds.map((x: any) => Number(x || 0)).filter((x: number) => x > 0))];
    if (!ids.length) fail("Sila pilih sekurang-kurangnya satu rekod yuran.", 422);
    const methodValue = String(body.method ?? "").trim().toUpperCase();
    const payRef = String(body.pay_ref ?? "").trim();
    const errors: Record<string, string> = {};
    if (!FEE_PAY_METHODS.includes(methodValue)) errors.method = "Pilih kaedah bayaran yang sah.";
    const passError = await feePasswordError(userId, String(body.password ?? ""));
    if (passError) errors.password = passError;
    if (Object.keys(errors).length) failPayload(422, { error: "Sila semak maklumat bayaran.", errors });
    const allowed = await feeRowScope(user, ids, ctx.scope);
    if (allowed.length !== ids.length) fail("Anda tiada kebenaran untuk sebahagian rekod yang dipilih.", 403);
    if (methodValue === "FPX") {
      if (payRef !== "" && !/^[A-Za-z0-9]{4,32}$/.test(payRef)) {
        failPayload(422, { error: "Sila semak maklumat bayaran.", errors: { pay_ref: "No. rujukan bayaran ToyyibPay tidak sah." } });
      }
      let billCode = payRef;
      if (billCode === "") {
        const config = await toyyibpayConfig();
        if (config.secret === "" || config.category === "") {
          fail("Gerbang pembayaran ToyyibPay belum dikonfigurasi. Sila hubungi urus setia.", 503);
        }
        const feeRows = await q(
          `SELECT uf.id, uf.rm, f.name AS fee_name, u.name AS user_name, u.email, u.tel, u.ref_no
           FROM user_fees uf JOIN user u ON u.id = uf.user LEFT JOIN fees f ON f.id = uf.fees
           WHERE uf.id IN (${ph(ids)}) ORDER BY uf.id`,
          ids
        );
        if (!feeRows.length) fail("Rekod yuran tidak ditemui.", 404);
        let total = 0;
        const feeNames: string[] = [];
        for (const fr of feeRows) {
          total += Number(fr.rm || 0);
          const feeName = String(fr.fee_name ?? "").trim();
          if (feeName !== "" && !feeNames.includes(feeName)) feeNames.push(feeName);
        }
        const first = feeRows[0];
        const refNo = String(first.ref_no ?? "").trim();
        const billName = cleanBillText("Yuran " + refNo, 30);
        const billDesc = cleanBillText("Yuran " + feeNames.join(", "), 100);
        const telDigits = phoneDigits(String(first.tel ?? ""));
        const base = toyyibBaseUrl();
        try {
          billCode = await toyyibCreateBill(
            config,
            billName === "" ? "Yuran Keahlian" : billName,
            billDesc === "" ? "Pembayaran yuran keahlian" : billDesc,
            total,
            refNo,
            String(first.user_name ?? "").trim(),
            String(first.email ?? "").trim(),
            "0" + telDigits,
            `${base}/bayaran`,
            `${base}/api/v1/toyyibpay/callback`
          );
        } catch (e) {
          console.error("[myamanah-toyyibpay-pay]", e);
          fail("Gagal memulakan pembayaran ToyyibPay. Sila cuba lagi.", 502);
        }
      }
      await exec(
        `UPDATE user_fees SET status = CASE WHEN status = 'PAID' THEN status ELSE 'WAITING' END, method = 'FPX', pay_ref = ?
         WHERE id IN (${ph(ids)})`,
        [billCode, ...ids]
      );
      await logAction("user_fees", ids[0], "EDIT", userId);
      return ok({ ok: true, paid: 0, bill_code: billCode, payment_url: "https://toyyibpay.com/" + encodeURIComponent(billCode) });
    }
    await withTransaction(async (conn) => {
      const [mRows] = await conn.query(`SELECT DISTINCT user FROM user_fees WHERE id IN (${ph(ids)})`, ids);
      const memberIds = (mRows as any[]).map((r) => Number(r.user));
      const [pRows] = await conn.query(`SELECT id FROM user_fees WHERE id IN (${ph(ids)}) AND status <> 'PAID'`, ids);
      const newPaidIds = (pRows as any[]).map((r) => Number(r.id));
      await conn.query(
        `UPDATE user_fees SET status = 'PAID', method = ?, pay_ref = ? WHERE id IN (${ph(ids)})`,
        [methodValue, payRef === "" ? null : payRef, ...ids]
      );
      for (const feeId of newPaidIds) await financeFeeRecordTrans(conn, feeId, userId);
      await activatePendingMemberships(conn, memberIds);
    });
    await logAction("user_fees", ids[0], "EDIT", userId);
    return ok({ ok: true, paid: ids.length });
  }

  if (method === "POST" && p === "/user_fees/pay-online") {
    const actor = ctx.auth;
    if (!actor) fail("Sesi log masuk diperlukan.", 401);
    const feeId = Number(body.fee ?? body.id ?? 0);
    if (feeId <= 0) fail("Rekod yuran tidak sah.", 422);
    const row = await q1(
      `SELECT uf.id, uf.user, uf.status, uf.rm, uf.pay_ref, uf.fees,
              f.name AS fee_name, u.name AS user_name, u.email, u.tel, u.ref_no
       FROM user_fees uf JOIN user u ON u.id = uf.user LEFT JOIN fees f ON f.id = uf.fees
       WHERE uf.id = ? LIMIT 1`,
      [feeId]
    );
    if (!row) fail("Rekod yuran tidak ditemui.", 404);
    if (Number(row.user) !== Number(actor.id)) fail("Anda hanya boleh membayar rekod yuran anda sendiri.", 403);
    if (String(row.status) !== "WAITING") fail("Hanya rekod yuran Menunggu boleh dibayar secara online.", 422);
    let billCode = String(row.pay_ref ?? "").trim();
    if (billCode !== "" && !/^[A-Za-z0-9]{4,32}$/.test(billCode)) billCode = "";
    if (billCode === "") {
      const config = await toyyibpayConfig();
      if (config.secret === "" || config.category === "") {
        fail("Gerbang pembayaran ToyyibPay belum dikonfigurasi. Sila hubungi urus setia.", 503);
      }
      const total = Math.round(Number(row.rm || 0) * 100) / 100;
      if (total < 1) fail("Jumlah yuran tidak mencukupi untuk pembayaran ToyyibPay.", 422);
      const refNo = String(row.ref_no ?? "").trim();
      const feeName = String(row.fee_name ?? "").trim();
      const billName = cleanBillText("Yuran " + refNo, 30);
      const billDesc = cleanBillText("Yuran " + feeName + " " + refNo, 100);
      const telDigits = phoneDigits(String(row.tel ?? ""));
      const base = toyyibBaseUrl();
      try {
        billCode = await toyyibCreateBill(
          config,
          billName === "" ? "Yuran Keahlian" : billName,
          billDesc === "" ? "Pembayaran yuran keahlian" : billDesc,
          total,
          refNo,
          String(row.user_name ?? "").trim(),
          String(row.email ?? "").trim(),
          "0" + telDigits,
          `${base}/bayaran`,
          `${base}/api/v1/toyyibpay/callback`
        );
      } catch (e) {
        console.error("[myamanah-toyyibpay-pay-online]", e);
        fail("Gagal memulakan pembayaran ToyyibPay. Sila cuba lagi.", 502);
      }
    }
    await exec("UPDATE user_fees SET status = 'WAITING', method = 'FPX', pay_ref = ? WHERE id = ? AND user = ?", [
      billCode,
      feeId,
      Number(actor.id),
    ]);
    await logAction("user_fees", feeId, "EDIT", Number(actor.id));
    return ok({ ok: true, paid: 0, bill_code: billCode, payment_url: "https://toyyibpay.com/" + encodeURIComponent(billCode) });
  }

  if (method === "POST" && p === "/user_fees/delete") {
    const userId = Number(body.user || 0);
    const user = await userById(userId);
    if (!user) fail("Akaun tidak ditemui.", 404);
    if (!(await feeManageRole(user))) fail("Anda tiada kebenaran memadam rekod yuran.", 403);
    const rawIds = Array.isArray(body.ids) ? body.ids : [];
    const ids: number[] = [...new Set<number>(rawIds.map((x: any) => Number(x || 0)).filter((x: number) => x > 0))];
    if (!ids.length) fail("Sila pilih sekurang-kurangnya satu rekod yuran.", 422);
    const passError = await feePasswordError(userId, String(body.password ?? ""));
    if (passError) failPayload(422, { error: "Sila semak kata laluan anda.", errors: { password: passError } });
    const allowed = await feeRowScope(user, ids, ctx.scope);
    if (allowed.length !== ids.length) fail("Anda tiada kebenaran untuk sebahagian rekod yang dipilih.", 403);
    await exec(`DELETE FROM user_fees WHERE id IN (${ph(ids)})`, ids);
    await logAction("user_fees", ids[0], "DELETE", userId);
    return ok({ ok: true, deleted: ids.length });
  }

  if (method === "GET" && p === "/user_fees") {
    const target = await authTargetUser(ctx, Number(ctx.query.get("user") || 0));
    const rows = await q(
      `SELECT uf.id, uf.status, uf.date, uf.rm, uf.pay_ref, uf.method, f.name AS fee_name, f.iso AS fee_iso
       FROM user_fees uf LEFT JOIN fees f ON f.id = uf.fees
       WHERE uf.user = ? ORDER BY uf.date DESC, uf.id DESC`,
      [Number(target.id)]
    );
    return ok({
      fees: rows.map((r) => ({
        id: Number(r.id),
        status: String(r.status ?? ""),
        date: String(r.date ?? ""),
        rm: Number(r.rm || 0),
        pay_ref: String(r.pay_ref ?? ""),
        method: String(r.method ?? ""),
        fee_name: String(r.fee_name ?? ""),
        fee_iso: String(r.fee_iso ?? ""),
      })),
    });
  }

  if (method === "GET" && p === "/toyyibpay/status") {
    const billCode = String(ctx.query.get("billcode") || "").trim();
    if (!/^[A-Za-z0-9]{4,32}$/.test(billCode)) fail("Kod bil ToyyibPay tidak sah.", 422);
    const row = await toyyibFeeRowByBill(billCode);
    if (!row) fail("Rekod bayaran tidak ditemui.", 404);
    if (String(row.status) === "PAID") {
      return ok({
        bill_code: billCode,
        status: "PAID",
        paid: true,
        ref_no: String(row.user_ref_no ?? ""),
        fee_name: String(row.fee_name ?? ""),
        rm: Number(row.rm || 0),
      });
    }
    const config = await toyyibpayConfig();
    if (config.secret === "") fail("Tetapan ToyyibPay belum lengkap.", 503);
    let state: string;
    try {
      state = await toyyibBillStatus(config.secret, billCode);
    } catch (e) {
      console.error("[myamanah-toyyibpay-status]", e);
      fail("Status pembayaran tidak dapat disemak. Sila cuba lagi.", 502);
    }
    const updated = (await toyyibMarkFee(billCode, state === "PAID")) ?? row;
    return ok({
      bill_code: billCode,
      status: String(updated.status),
      paid: String(updated.status) === "PAID",
      ref_no: String(updated.user_ref_no ?? ""),
      fee_name: String(updated.fee_name ?? ""),
      rm: Number(updated.rm || 0),
    });
  }

  if (method === "POST" && p === "/toyyibpay/callback") {
    const billCode = String(body.billcode ?? "").trim();
    const status = String(body.status ?? "");
    const orderId = String(body.order_id ?? "");
    const refno = String(body.refno ?? "");
    const hash = String(body.hash ?? "").trim().toLowerCase();
    if (billCode === "" || status === "" || hash === "") fail("Data callback tidak lengkap.", 400);
    const config = await toyyibpayConfig();
    if (config.secret === "") fail("Tetapan ToyyibPay belum lengkap.", 503);
    const expected = crypto.createHash("md5").update(config.secret + status + orderId + refno + "ok").digest("hex");
    const a = Buffer.from(expected);
    const b = Buffer.from(hash);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) fail("Hash callback tidak sah.", 403);
    const row = await toyyibFeeRowByBill(billCode);
    if (!row) fail("Rekod bayaran tidak ditemui.", 404);
    if (orderId !== "") {
      const billRows = await toyyibFeeRowsByBill(billCode);
      if (!billRows.some((r) => String(r.user_ref_no ?? "") === orderId)) fail("Rujukan pesanan tidak sepadan.", 403);
    }
    const updated = (await toyyibMarkFee(billCode, status === "1")) ?? row;
    return ok({ ok: true, status: String(updated.status) });
  }

  return null;
}

export async function hasTypeCol(): Promise<boolean> {
  return hasColumn("finance_acc", "type");
}
