import crypto from "crypto";
import fs from "fs";
import { q, q1, exec, hasColumn } from "../db";
import { fail, failPayload, ok } from "../http";
import {
  Ctx,
  currentLokalitiId,
  isManagement,
  lokalitiDescendantIds,
  logAction,
  roleFilled,
  userById,
} from "./core";
import { uploadPath, validDateYmd } from "./util";
import { uploadsDir } from "../session";

export async function financeBankRows(includeCash = true): Promise<{ id: number; iso: string; name: string }[]> {
  try {
    const rows = await q("SELECT id, iso, name FROM bank ORDER BY name");
    return rows
      .filter((row) => includeCash || String(row.iso || "").toUpperCase() !== "TUNAI")
      .map((row) => ({ id: Number(row.id), iso: String(row.iso ?? ""), name: String(row.name ?? "") }));
  } catch {
    return [];
  }
}

export async function financeBankCanonical(input: string): Promise<string | null> {
  const needle = String(input || "").trim().toUpperCase();
  if (needle === "") return null;
  const rows = await financeBankRows();
  if (!rows.length) return needle.length >= 2 ? needle : null;
  for (const row of rows) {
    if (row.name.toUpperCase() === needle || row.iso.toUpperCase() === needle) return row.name.toUpperCase();
  }
  return null;
}

export async function financeAccHasType(): Promise<boolean> {
  return hasColumn("finance_acc", "type");
}

async function financeTransRef(iso: string, date: string): Promise<string> {
  const year = date.slice(0, 4);
  for (let i = 0; i < 50; i++) {
    const ref = `${iso.toUpperCase()}/${year}/${String(crypto.randomInt(0, 100000)).padStart(5, "0")}`;
    const chk = await q1("SELECT COUNT(*) AS c FROM finance_trans WHERE trans_no = ?", [ref]);
    if (Number(chk?.c || 0) === 0) return ref;
  }
  return `${iso.toUpperCase()}/${year}/${String(crypto.randomInt(0, 100000)).padStart(5, "0")}`;
}

export async function handle(ctx: Ctx): Promise<any> {
  const { method, path: p } = ctx;
  const body = ctx.body || {};

  if (method === "GET" && p === "/roles") {
    if (!isManagement(ctx.auth)) {
      fail("Anda tiada kebenaran mengakses senarai jawatan.", 403);
    }
    const filled = await roleFilled();
    const rows = await q(
      `SELECT r.id, r.iso, r.name, r.lokaliti_type, r.qty_vacant, lt.name AS type_name
       FROM role r LEFT JOIN lokaliti_type lt ON lt.id = r.lokaliti_type ORDER BY r.id`
    );
    return ok({
      roles: rows.map((row) => {
        const used = Number(filled[Number(row.id)] || 0);
        return { ...row, filled: used, vacant: Math.max(Number(row.qty_vacant || 0) - used, 0) };
      }),
    });
  }

  if (method === "GET" && p === "/banks") {
    if (!isManagement(ctx.auth)) {
      fail("Anda tiada kebenaran mengakses senarai bank.", 403);
    }
    return ok({ banks: await financeBankRows(true) });
  }

  if (method === "GET" && p === "/finance_types") {
    if (!isManagement(ctx.auth)) {
      fail("Anda tiada kebenaran mengakses jenis kewangan.", 403);
    }
    return ok({ types: await q("SELECT id, ope, iso, name FROM finance_type ORDER BY ope, id") });
  }

  if (method === "GET" && p === "/finance_accs") {
    if (!isManagement(ctx.auth)) {
      fail("Anda tiada kebenaran mengakses akaun kewangan.", 403);
    }
    const locality = Number(ctx.query.get("locality") || 0);
    const where: string[] = [];
    const params: any[] = [];
    if (locality > 0) {
      where.push("a.locality = ?");
      params.push(locality);
    }
    if (ctx.scope > 0) {
      const scopeIds = await lokalitiDescendantIds(ctx.scope);
      if (!scopeIds.length) return ok({ accs: [] });
      where.push(`a.locality IN (${scopeIds.map(() => "?").join(",")})`);
      params.push(...scopeIds);
    }
    const typeCol = (await financeAccHasType())
      ? "a.type AS type"
      : "CASE WHEN a.acc_no = 'TUNAI DI TANGAN' OR UPPER(COALESCE(a.bank, '')) LIKE 'TUNAI%' OR a.acc_no IS NULL THEN 'TUNAI' ELSE 'BANK' END AS type";
    const rows = await q(
      `SELECT a.id, a.locality, ${typeCol}, a.bank, a.acc_no,
              COALESCE(SUM(CASE WHEN t.ope = 'PENDAPATAN' THEN t.rm ELSE -t.rm END), 0) AS balance
       FROM finance_acc a
       LEFT JOIN finance_trans t ON t.acc = a.id
       ${where.length ? "WHERE " + where.join(" AND ") : ""}
       GROUP BY a.id
       ORDER BY a.id`,
      params
    );
    return ok({ accs: rows.map((r) => ({ ...r, balance: Math.round(Number(r.balance || 0) * 100) / 100 })) });
  }

  if (method === "POST" && p === "/finance_acc/save") {
    const actor = await userById(Number(body.user || 0));
    if (!actor) fail("Akaun tidak ditemui.", 404);
    if (!isManagement(actor)) fail("Hanya pengurusan boleh mengurus aktiviti.", 403);
    const bank = await financeBankCanonical(String(body.bank ?? ""));
    const accNo = String(body.acc_no ?? "").trim();
    const errors: Record<string, string> = {};
    if (bank === null || bank.toUpperCase() === "TUNAI DI TANGAN") errors.bank = "Pilih bank daripada senarai.";
    if (!/^[0-9][0-9\-\s]{5,29}$/.test(accNo)) {
      errors.acc_no = "Masukkan nombor akaun yang sah.";
    } else {
      const dup = await q1("SELECT id FROM finance_acc WHERE acc_no = ? LIMIT 1", [accNo]);
      if (dup) errors.acc_no = "Nombor akaun ini telah didaftarkan.";
    }
    if (Object.keys(errors).length) failPayload(422, { error: "Sila semak maklumat akaun bank.", errors });
    const localityId = ctx.scope > 0 ? ctx.scope : await currentLokalitiId(Number(actor.id));
    const r = (await financeAccHasType())
      ? await exec("INSERT INTO finance_acc (locality, type, acc_no, bank, reg_user) VALUES (?, 'BANK', ?, ?, ?)", [
          localityId,
          accNo,
          String(bank).toUpperCase(),
          Number(actor.id),
        ])
      : await exec("INSERT INTO finance_acc (locality, acc_no, bank, reg_user) VALUES (?, ?, ?, ?)", [
          localityId,
          accNo,
          String(bank).toUpperCase(),
          Number(actor.id),
        ]);
    await logAction("finance_acc", Number(r.insertId), "ADD", Number(actor.id));
    return ok({ ok: true, id: Number(r.insertId) });
  }

  if (method === "GET" && p === "/finance_trans") {
    if (!isManagement(ctx.auth)) {
      fail("Anda tiada kebenaran mengakses transaksi kewangan.", 403);
    }
    const start = String(ctx.query.get("start") || "").trim();
    const end = String(ctx.query.get("end") || "").trim();
    const type = Number(ctx.query.get("type") || 0);
    const acc = Number(ctx.query.get("acc") || 0);
    const where = ["1 = 1"];
    const params: any[] = [];
    const hasStart = /^\d{4}-\d{2}-\d{2}$/.test(start);
    if (hasStart) {
      where.push("DATE(t.date) >= ?");
      params.push(start);
    }
    if (/^\d{4}-\d{2}-\d{2}$/.test(end)) {
      where.push("DATE(t.date) <= ?");
      params.push(end);
    }
    if (type > 0) {
      where.push("t.type = ?");
      params.push(type);
    }
    if (acc > 0) {
      where.push("t.acc = ?");
      params.push(acc);
    }
    const scopeId = ctx.scope;
    const scopeIds = scopeId > 0 ? await lokalitiDescendantIds(scopeId) : [];
    if (scopeId > 0) {
      if (!scopeIds.length) where.push("1 = 0");
      else {
        where.push(`t.acc IN (SELECT fa.id FROM finance_acc fa WHERE fa.locality IN (${scopeIds.map(() => "?").join(",")}))`);
        params.push(...scopeIds);
      }
    }
    const rows = await q(
      `SELECT t.id, t.ope, t.type, t.acc, t.trans_no, DATE_FORMAT(t.date, '%Y-%m-%d') AS date, t.rm AS amount, t.note,
              a.bank, a.acc_no, ft.name AS type_name, ft.iso AS type_iso,
              (SELECT att.file FROM attachment att
                WHERE att.table_name = 'finance_trans' AND att.table_id = t.id
                ORDER BY att.id DESC LIMIT 1) AS attach
       FROM finance_trans t
       LEFT JOIN finance_acc a ON a.id = t.acc
       LEFT JOIN finance_type ft ON ft.id = t.type
       WHERE ${where.join(" AND ")}
       ORDER BY t.date DESC, t.id DESC`,
      params
    );
    let income = 0;
    let expense = 0;
    const trans = rows.map((row) => {
      const amount = Number(row.amount || 0);
      if (String(row.ope) === "PERBELANJAAN") expense += amount;
      else income += amount;
      return { ...row, amount };
    });
    let bankTotal = 0;
    if (scopeId > 0) {
      if (scopeIds.length) {
        const r = await q1(
          `SELECT COALESCE(SUM(CASE WHEN ope = 'PENDAPATAN' THEN rm ELSE -rm END), 0) AS s
           FROM finance_trans WHERE acc IN (SELECT id FROM finance_acc WHERE locality IN (${scopeIds.map(() => "?").join(",")}))`,
          scopeIds
        );
        bankTotal = Number(r?.s || 0);
      }
    } else {
      const r = await q1("SELECT COALESCE(SUM(CASE WHEN ope = 'PENDAPATAN' THEN rm ELSE -rm END), 0) AS s FROM finance_trans");
      bankTotal = Number(r?.s || 0);
    }
    let opening = 0;
    if (hasStart) {
      const ow = ["DATE(t.date) < ?"];
      const op: any[] = [start];
      if (type > 0) {
        ow.push("t.type = ?");
        op.push(type);
      }
      if (acc > 0) {
        ow.push("t.acc = ?");
        op.push(acc);
      }
      if (scopeId > 0) {
        if (!scopeIds.length) ow.push("1 = 0");
        else {
          ow.push(`t.acc IN (SELECT fa.id FROM finance_acc fa WHERE fa.locality IN (${scopeIds.map(() => "?").join(",")}))`);
          op.push(...scopeIds);
        }
      }
      const r = await q1(
        `SELECT COALESCE(SUM(CASE WHEN t.ope = 'PERBELANJAAN' THEN -t.rm ELSE t.rm END), 0) AS s
         FROM finance_trans t WHERE ${ow.join(" AND ")}`,
        op
      );
      opening = Number(r?.s || 0);
    }
    const round2 = (n: number) => Math.round(n * 100) / 100;
    return ok({
      trans,
      summary: {
        count: rows.length,
        income: round2(income),
        expense: round2(expense),
        opening_balance: round2(opening),
        bank_total: round2(bankTotal),
      },
    });
  }

  if (method === "POST" && p === "/finance_trans/save") {
    const actor = await userById(Number(body.user || 0));
    if (!actor) fail("Akaun tidak ditemui.", 404);
    if (!isManagement(actor)) fail("Hanya pengurusan boleh mengurus aktiviti.", 403);
    const date = String(body.date ?? "").trim();
    const acc = Number(body.acc || 0);
    const type = Number(body.type || 0);
    const amountRaw = String(body.amount ?? "0").trim();
    const note = String(body.note ?? "").trim();
    const errors: Record<string, string> = {};
    if (!validDateYmd(date)) errors.date = "Pilih tarikh transaksi.";
    if (!(await q1("SELECT id FROM finance_acc WHERE id = ? LIMIT 1", [acc]))) errors.acc = "Pilih akaun bank.";
    const typeRow = await q1("SELECT id, iso, ope FROM finance_type WHERE id = ? LIMIT 1", [type]);
    if (!typeRow) errors.type = "Pilih jenis transaksi.";
    if (note.length < 3) errors.note = "Masukkan keterangan transaksi.";
    if (amountRaw === "" || !Number.isFinite(Number(amountRaw)) || Number(amountRaw) <= 0) {
      errors.amount = "Masukkan jumlah yang sah.";
    }
    const attachName = String(body.attachment_name ?? "").trim();
    const attachData = String(body.attachment_data ?? "");
    let attachFile = "";
    let attachBytes: Buffer | null = null;
    if (attachName !== "" || attachData !== "") {
      const safeName = (attachName.replace(/[\r\n"\\]/g, "").split(/[\\/]/).pop() || "").trim();
      let decoded: Buffer | null = null;
      try {
        decoded = Buffer.from(attachData.replace(/^data:[^;]+;base64,/, ""), "base64");
      } catch {
        decoded = null;
      }
      if (safeName === "" || !decoded || !decoded.length) {
        errors.attachment = "Lampiran tidak sah.";
      } else if (decoded.length > 8 * 1024 * 1024) {
        errors.attachment = "Saiz lampiran melebihi 8MB.";
      } else {
        let ext = (safeName.includes(".") ? safeName.split(".").pop()!.toLowerCase() : "");
        if (!/^[a-z0-9]{1,8}$/.test(ext)) ext = "bin";
        attachFile = `fin_${crypto.randomBytes(6).toString("hex")}.${ext}`;
        attachBytes = decoded;
      }
    }
    if (Object.keys(errors).length) failPayload(422, { error: "Sila semak maklumat transaksi.", errors });
    const ope = String(typeRow.ope) === "INCOME" ? "PENDAPATAN" : "PERBELANJAAN";
    const r = await exec(
      "INSERT INTO finance_trans (ope, type, acc, trans_no, date, rm, note, reg_user) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      [ope, type, acc, await financeTransRef(String(typeRow.iso || ""), date), `${date} 00:00:00`, Number(amountRaw).toFixed(2), note, Number(actor.id)]
    );
    const id = Number(r.insertId);
    await logAction("finance_trans", id, "ADD", Number(actor.id));
    if (attachFile !== "" && attachBytes) {
      fs.writeFileSync(uploadPath("finance", attachFile) || `${uploadsDir("finance")}/${attachFile}`, attachBytes);
      await exec("INSERT INTO attachment (table_name, table_id, user, file) VALUES ('finance_trans', ?, ?, ?)", [
        id,
        Number(actor.id),
        attachFile,
      ]);
    }
    return ok({ ok: true, id });
  }

  return null;
}
