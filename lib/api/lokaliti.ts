import { q, q1, exec, withTransaction } from "../db";
import { fail, failPayload, ok } from "../http";
import {
  Ctx,
  activityScopeIds,
  hasName2,
  isManagement,
  localitiMapsInvalidate,
  logAction,
  membershipCurrentSql,
  name2Select,
  roleFilled,
  userById,
} from "./core";
import { feePasswordError, isEmail } from "./util";
import { financeAccHasType, financeBankCanonical } from "./finance";
import { hasColumn } from "../db";

async function isoSelect(alias: string): Promise<string> {
  return (await hasColumn("lokaliti", "iso")) ? `\`${alias}\`.iso` : "'' AS iso";
}

export async function lokalitiPayload(id: number): Promise<any | null> {
  const iso = await isoSelect("l");
  const n2 = await name2Select("l", "name2");
  const pn2 = await name2Select("p", "parent_name2");
  return q1(
    `SELECT l.id, l.type, l.parent, l.ros_ref, l.name, ${n2}, ${iso}, l.tel, l.email, l.address,
            lt.name AS type_name, p.name AS parent_name, ${pn2},
            COALESCE(agg.holders, 0) AS holders,
            COALESCE(agg.ahli, 0) AS ahli,
            COALESCE(agg.pimpinan, 0) AS pimpinan
     FROM lokaliti l
     LEFT JOIN lokaliti_type lt ON lt.id = l.type
     LEFT JOIN lokaliti p ON p.id = l.parent
     LEFT JOIN (
       SELECT lp.lokaliti,
              COUNT(*) AS holders,
              SUM(CASE WHEN LOWER(COALESCE(r.name, '')) LIKE 'ahli%' OR UPPER(COALESCE(r.iso, '')) = 'AHLI' THEN 1 ELSE 0 END) AS ahli,
              SUM(CASE WHEN LOWER(COALESCE(r.name, '')) LIKE 'ahli%' OR UPPER(COALESCE(r.iso, '')) = 'AHLI' THEN 0 ELSE 1 END) AS pimpinan
       FROM lokaliti_people lp
       JOIN (SELECT user, COALESCE(MAX(CASE WHEN status = 'ACTIVE' THEN id END), MAX(id)) AS cur_id
             FROM lokaliti_people GROUP BY user) cur ON cur.cur_id = lp.id
       LEFT JOIN role r ON r.id = lp.role
       WHERE lp.lokaliti = ?
       GROUP BY lp.lokaliti
     ) agg ON agg.lokaliti = l.id
     WHERE l.id = ? LIMIT 1`,
    [id, id]
  );
}

async function typeRank(type: number): Promise<number | null> {
  const row = await q1("SELECT name FROM lokaliti_type WHERE id = ? LIMIT 1", [type]);
  const name = String(row?.name || "").toUpperCase();
  const idx = ["NASIONAL", "NEGERI", "KAWASAN", "CAWANGAN"].indexOf(name);
  return idx < 0 ? null : idx;
}

async function parentErrors(type: number, parent: number, selfId: number, errors: Record<string, string>): Promise<void> {
  const levels = ["NASIONAL", "NEGERI", "KAWASAN", "CAWANGAN"];
  const rank = await typeRank(type);
  if (rank === null) return;
  if (parent <= 0) {
    if (rank > 0) errors.parent = "Pilih induk pertubuhan.";
    return;
  }
  if (selfId > 0 && parent === selfId) {
    errors.parent = "Induk tidak boleh pertubuhan ini sendiri.";
    return;
  }
  const row = await q1(
    `SELECT l.id, l.parent, lt.name AS type_name FROM lokaliti l
     LEFT JOIN lokaliti_type lt ON lt.id = l.type WHERE l.id = ? LIMIT 1`,
    [parent]
  );
  if (!row) {
    errors.parent = "Induk pertubuhan tidak ditemui.";
    return;
  }
  const parentRank = levels.indexOf(String(row.type_name || "").toUpperCase());
  if (parentRank < 0 || parentRank > rank) {
    errors.parent = "Induk mesti pertubuhan peringkat sama atau lebih tinggi.";
    return;
  }
  let cursor = Number(row.parent || 0);
  for (let guard = 0; guard < 32 && cursor > 0; guard++) {
    if (selfId > 0 && cursor === selfId) {
      errors.parent = "Induk tidak boleh pertubuhan bawahan sendiri.";
      return;
    }
    const up = await q1("SELECT parent FROM lokaliti WHERE id = ? LIMIT 1", [cursor]);
    cursor = Number(up?.parent || 0);
  }
}

type Account = { type: string; bank: string; acc_no: string };

async function financeParse(raw: any[], errors: Record<string, string>): Promise<Account[]> {
  const accounts: Account[] = [];
  for (const row of raw) {
    if (!row || typeof row !== "object") continue;
    const type = String(row.type ?? "").trim().toUpperCase();
    const rawBank = String(row.bank ?? "").trim();
    const bank = rawBank.toUpperCase();
    const accNo = String(row.acc_no ?? "").trim();
    if (type === "TUNAI DI TANGAN" || type === "TUNAI") {
      if (!accounts.some((a) => a.type === "TUNAI")) accounts.push({ type: "TUNAI", bank: "", acc_no: "TUNAI DI TANGAN" });
      continue;
    }
    if (type !== "BANK") continue;
    if (bank === "" && accNo === "") continue;
    if (bank === "" || !/^[0-9][0-9\-\s]{5,29}$/.test(accNo)) {
      errors.accounts = "Lengkapkan nama bank dan no. akaun yang sah.";
      continue;
    }
    const canonical = await financeBankCanonical(rawBank);
    if (canonical === null || canonical.toUpperCase() === "TUNAI DI TANGAN") {
      errors.accounts = "Pilih bank daripada senarai.";
      continue;
    }
    if (accounts.some((a) => a.acc_no === accNo)) {
      errors.accounts = "Nombor akaun bank tidak boleh berulang.";
      continue;
    }
    accounts.push({ type: "BANK", bank: canonical, acc_no: accNo });
  }
  return accounts;
}

async function financeInsert(conn: any, lokalitiId: number, accounts: Account[], userId: number): Promise<void> {
  if (!accounts.length) return;
  const hasType = await financeAccHasType();
  for (const account of accounts) {
    if (hasType) {
      await conn.query("INSERT INTO finance_acc (locality, type, acc_no, bank, reg_user) VALUES (?, ?, ?, ?, ?)", [
        lokalitiId,
        account.type,
        account.acc_no,
        account.bank,
        userId,
      ]);
    } else {
      await conn.query("INSERT INTO finance_acc (locality, acc_no, bank, reg_user) VALUES (?, ?, ?, ?)", [
        lokalitiId,
        account.acc_no,
        account.bank,
        userId,
      ]);
    }
  }
}

async function financeDuplicateErrors(accounts: Account[], errors: Record<string, string>): Promise<void> {
  for (const account of accounts) {
    if (account.type !== "BANK") continue;
    const dup = await q1("SELECT id FROM finance_acc WHERE acc_no = ? LIMIT 1", [account.acc_no]);
    if (dup) {
      errors.accounts = "Nombor akaun " + account.acc_no + " telah didaftarkan.";
      return;
    }
  }
}

type Pick = { user: number; role: number; name: string; qty: number };

async function checkPickQuota(picks: Pick[], errors: Record<string, string>): Promise<void> {
  if (!picks.length || errors.pimpinan) return;
  const filled = await roleFilled();
  const perRole: Record<number, number> = {};
  for (const pick of picks) perRole[pick.role] = (perRole[pick.role] || 0) + 1;
  for (const pick of picks) {
    const used = Number(filled[pick.role] || 0) + perRole[pick.role];
    if (used > pick.qty) {
      errors.pimpinan = "Jawatan " + pick.name + " tiada kekosongan lagi.";
      break;
    }
  }
}

async function managementActor(body: any): Promise<any> {
  const actor = await userById(Number(body.user || 0));
  if (!actor) fail("Akaun tidak ditemui.", 404);
  if (!isManagement(actor)) fail("Hanya pengurusan boleh mengurus aktiviti.", 403);
  return actor;
}

export async function handle(ctx: Ctx): Promise<any> {
  const { method, path: p, segments } = ctx;
  const body = ctx.body || {};

  if (method === "GET" && p === "/lokaliti") {
    const iso = await isoSelect("l");
    const n2 = await name2Select("l", "name2");
    const pn2 = await name2Select("p", "parent_name2");
    let rows = await q(
      `SELECT l.id, l.type, l.parent, l.ros_ref, l.name, ${n2}, ${iso}, l.tel, l.email, l.address,
              lt.name AS type_name, p.name AS parent_name, ${pn2},
              COALESCE(agg.holders, 0) AS holders,
              COALESCE(agg.ahli, 0) AS ahli,
              COALESCE(agg.pimpinan, 0) AS pimpinan
       FROM lokaliti l
       LEFT JOIN lokaliti_type lt ON lt.id = l.type
       LEFT JOIN lokaliti p ON p.id = l.parent
       LEFT JOIN (
         SELECT lp.lokaliti,
                COUNT(*) AS holders,
                SUM(CASE WHEN LOWER(COALESCE(r.name, '')) LIKE 'ahli%' OR UPPER(COALESCE(r.iso, '')) = 'AHLI' THEN 1 ELSE 0 END) AS ahli,
                SUM(CASE WHEN LOWER(COALESCE(r.name, '')) LIKE 'ahli%' OR UPPER(COALESCE(r.iso, '')) = 'AHLI' THEN 0 ELSE 1 END) AS pimpinan
         FROM lokaliti_people lp
         JOIN (SELECT user, COALESCE(MAX(CASE WHEN status = 'ACTIVE' THEN id END), MAX(id)) AS cur_id
               FROM lokaliti_people GROUP BY user) cur ON cur.cur_id = lp.id
         LEFT JOIN role r ON r.id = lp.role
         GROUP BY lp.lokaliti
       ) agg ON agg.lokaliti = l.id
       ORDER BY l.type, l.id`
    );
    let scopeUser = Number(ctx.query.get("user") || 0);
    if (ctx.auth && !isManagement(ctx.auth)) scopeUser = Number(ctx.auth.id);
    const scope = ctx.scope > 0
      ? await activityScopeIds(null, ctx.scope)
      : scopeUser > 0
      ? await activityScopeIds(await userById(scopeUser), 0)
      : null;
    if (scope !== null) {
      const set = new Set(scope);
      rows = rows.filter((r) => set.has(Number(r.id)));
    }
    return ok({ lokaliti: rows });
  }

  if (method === "GET" && p === "/lokaliti_types") {
    return ok({ types: await q("SELECT id, name FROM lokaliti_type ORDER BY id") });
  }

  if (method === "GET" && segments.length === 2 && segments[0] === "lokaliti" && /^\d+$/.test(segments[1])) {
    if (!isManagement(ctx.auth)) fail("Anda tiada kebenaran mengakses rekod pertubuhan ini.", 403);
    const id = Number(segments[1]);
    const iso = await isoSelect("l");
    const row = await q1(
      `SELECT l.id, l.type, l.parent, l.ros_ref, l.name, ${iso}, l.tel, l.email, l.address,
              lt.name AS type_name, p.name AS parent_name,
              COALESCE(agg.holders, 0) AS holders,
              COALESCE(agg.ahli, 0) AS ahli,
              COALESCE(agg.pimpinan, 0) AS pimpinan
       FROM lokaliti l
       LEFT JOIN lokaliti_type lt ON lt.id = l.type
       LEFT JOIN lokaliti p ON p.id = l.parent
       LEFT JOIN (
         SELECT lp.lokaliti,
                COUNT(*) AS holders,
                SUM(CASE WHEN LOWER(COALESCE(r.name, '')) LIKE 'ahli%' OR UPPER(COALESCE(r.iso, '')) = 'AHLI' THEN 1 ELSE 0 END) AS ahli,
                SUM(CASE WHEN LOWER(COALESCE(r.name, '')) LIKE 'ahli%' OR UPPER(COALESCE(r.iso, '')) = 'AHLI' THEN 0 ELSE 1 END) AS pimpinan
         FROM lokaliti_people lp
         JOIN (SELECT user, COALESCE(MAX(CASE WHEN status = 'ACTIVE' THEN id END), MAX(id)) AS cur_id
               FROM lokaliti_people GROUP BY user) cur ON cur.cur_id = lp.id
         LEFT JOIN role r ON r.id = lp.role
         WHERE lp.lokaliti = ?
         GROUP BY lp.lokaliti
       ) agg ON agg.lokaliti = l.id
       WHERE l.id = ?`,
      [id, id]
    );
    if (!row) fail("Pertubuhan tidak ditemui.", 404);
    const children = await q("SELECT id, name, ros_ref FROM lokaliti WHERE parent = ? ORDER BY id", [id]);
    const people = await q(
      `SELECT lp.user, lp.role,
              COALESCE(NULLIF(lp.date_approve_transfer, '0000-00-00 00:00:00'), NULLIF(lp.date_apply_transfer, '0000-00-00 00:00:00')) AS date_start,
              lp.status, u.name, u.tel, u.email, r.name AS role_name
       FROM role r
       STRAIGHT_JOIN lokaliti_people lp ON lp.role = r.id
       JOIN user u ON u.id = lp.user
       WHERE lp.lokaliti = ? AND ${membershipCurrentSql("lp")}
         AND NOT (LOWER(COALESCE(r.name, '')) LIKE 'ahli%' OR UPPER(COALESCE(r.iso, '')) = 'AHLI')
       ORDER BY lp.id`,
      [id]
    );
    return ok({ lokaliti: row, children, people });
  }

  if (method === "POST" && p === "/lokaliti/create") {
    const actor = await managementActor(body);
    const name = String(body.name ?? "").trim().toUpperCase();
    const name2 = String(body.name2 ?? "").trim().toUpperCase();
    const type = Number(body.type || 0);
    let parent = Number(body.parent || 0);
    const rosRef = String(body.ros_ref ?? "").trim().toUpperCase();
    const tel = String(body.tel ?? "").trim();
    const email = String(body.email ?? "").trim().toLowerCase();
    const address = String(body.address ?? "").trim();
    const errors: Record<string, string> = {};
    const passError = await feePasswordError(Number(actor.id), String(body.password ?? ""));
    if (passError) errors.password = passError;
    if (rosRef.length > 50) errors.ros_ref = "No. rujukan ROS terlalu panjang.";
    if (name.length < 3) errors.name = "Masukkan nama pertubuhan.";
    if (name2.length > 50) errors.name2 = "Nama pendek terlalu panjang.";
    if (!(await q1("SELECT id FROM lokaliti_type WHERE id = ? LIMIT 1", [type]))) errors.type = "Pilih jenis pertubuhan.";
    if (parent > 0) {
      if (!(await q1("SELECT id FROM lokaliti WHERE id = ? LIMIT 1", [parent]))) errors.parent = "Induk pertubuhan tidak ditemui.";
    } else parent = 0;
    if (!Object.keys(errors).length) await parentErrors(type, parent, 0, errors);
    if (name.length >= 3) {
      if (await q1("SELECT id FROM lokaliti WHERE LOWER(name) = LOWER(?) LIMIT 1", [name])) {
        errors.name = "Nama pertubuhan ini telah wujud.";
      }
    }
    if (email !== "" && !isEmail(email)) errors.email = "Format e-mel tidak sah.";
    if (tel !== "" && !/^[0-9+\-\s]{7,20}$/.test(tel)) errors.tel = "Format nombor telefon tidak sah.";
    if (address.length > 255) errors.address = "Alamat terlalu panjang.";
    const picks: Pick[] = [];
    const rawPimpinan = Array.isArray(body.pimpinan) ? body.pimpinan : [];
    for (const pick of rawPimpinan) {
      if (!pick || typeof pick !== "object") continue;
      const person = Number(pick.user || 0);
      const role = Number(pick.role || 0);
      if (person <= 0 || role <= 0) {
        errors.pimpinan = "Pilihan pimpinan tidak lengkap.";
        break;
      }
      if (picks.some((x) => x.user === person)) {
        errors.pimpinan = "Ahli yang sama dipilih lebih daripada sekali.";
        break;
      }
      if (!(await q1("SELECT u.id FROM user u WHERE u.id = ? AND u.type = 'AHLI' LIMIT 1", [person]))) {
        errors.pimpinan = "Pilih ahli (AHLI) sebagai setiausaha.";
        break;
      }
      const busy = await q1(
        `SELECT COUNT(*) AS c FROM lokaliti_people lp JOIN role r ON r.id = lp.role
         WHERE lp.user = ? AND r.name <> 'AHLI' AND ${membershipCurrentSql("lp")}`,
        [person]
      );
      if (Number(busy?.c || 0) > 0) {
        errors.pimpinan = "Ahli ini sudah memegang jawatan di pertubuhan lain.";
        break;
      }
      const roleRow = await q1("SELECT id, name, qty_vacant, lokaliti_type FROM role WHERE id = ? LIMIT 1", [role]);
      if (
        !roleRow ||
        String(roleRow.name || "").toUpperCase() === "AHLI" ||
        (type > 0 && Number(roleRow.lokaliti_type) !== type)
      ) {
        errors.pimpinan = "Pilih jawatan pimpinan yang sah.";
        break;
      }
      picks.push({ user: person, role, name: String(roleRow.name || ""), qty: Number(roleRow.qty_vacant || 0) });
    }
    await checkPickQuota(picks, errors);
    if (Object.keys(errors).length) failPayload(422, { error: "Sila semak maklumat pertubuhan.", errors });
    let accounts = await financeParse(Array.isArray(body.accounts) ? body.accounts : [], errors);
    accounts = accounts.filter((a) => a.type !== "TUNAI");
    await financeDuplicateErrors(accounts, errors);
    if (Object.keys(errors).length) failPayload(422, { error: "Sila semak maklumat pertubuhan.", errors });
    const useName2 = await hasName2();
    const hasType = await financeAccHasType();
    const lokalitiId = await withTransaction(async (conn) => {
      let res: any;
      if (useName2) {
        [res] = await conn.query(
          "INSERT INTO lokaliti (type, parent, ros_ref, name, `2name`, tel, email, address) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
          [type, parent, rosRef, name, name2, tel, email, address]
        );
      } else {
        [res] = await conn.query(
          "INSERT INTO lokaliti (type, parent, ros_ref, name, tel, email, address) VALUES (?, ?, ?, ?, ?, ?, ?)",
          [type, parent, rosRef, name, tel, email, address]
        );
      }
      const id = Number(res.insertId);
      const cashBank = ("TUNAI " + name.toUpperCase()).slice(0, 50);
      if (hasType) {
        await conn.query(
          "INSERT INTO finance_acc (locality, type, acc_no, bank, reg_user) VALUES (?, 'TUNAI', 'TUNAI DI TANGAN', ?, ?)",
          [id, cashBank, Number(actor.id)]
        );
      } else {
        await conn.query("INSERT INTO finance_acc (locality, acc_no, bank, reg_user) VALUES (?, 'TUNAI DI TANGAN', ?, ?)", [
          id,
          cashBank,
          Number(actor.id),
        ]);
      }
      await financeInsert(conn, id, accounts, Number(actor.id));
      for (const pick of picks) {
        await conn.query(
          "INSERT INTO lokaliti_people (status, lokaliti, user, role, excuse_transfer, date_apply_transfer) VALUES ('ACTIVE', ?, ?, ?, '', NOW())",
          [id, pick.user, pick.role]
        );
      }
      return id;
    });
    localitiMapsInvalidate();
    await logAction("lokaliti", lokalitiId, "ADD", Number(actor.id));
    return ok({ lokaliti: await lokalitiPayload(lokalitiId) });
  }

  if (method === "POST" && p === "/lokaliti/update") {
    const actor = await managementActor(body);
    const id = Number(body.id || 0);
    const name = String(body.name ?? "").trim().toUpperCase();
    const type = Number(body.type || 0);
    let parent = Number(body.parent || 0);
    const name2 = String(body.name2 ?? "").trim().toUpperCase();
    const tel = String(body.tel ?? "").trim();
    const email = String(body.email ?? "").trim().toLowerCase();
    const address = String(body.address ?? "").trim();
    if (id <= 0 || (await lokalitiPayload(id)) === null) fail("Pertubuhan tidak ditemui.", 404);
    const errors: Record<string, string> = {};
    const passError = await feePasswordError(Number(actor.id), String(body.password ?? ""));
    if (passError) errors.password = passError;
    if (name.length < 3) errors.name = "Masukkan nama pertubuhan (minimum 3 aksara).";
    else if (name.length > 150) errors.name = "Nama pertubuhan terlalu panjang.";
    else if (await q1("SELECT id FROM lokaliti WHERE LOWER(name) = LOWER(?) AND id <> ? LIMIT 1", [name, id])) {
      errors.name = "Nama pertubuhan ini telah wujud.";
    }
    if (name2.length > 50) errors.name2 = "Nama pendek terlalu panjang.";
    if (!(await q1("SELECT id FROM lokaliti_type WHERE id = ? LIMIT 1", [type]))) errors.type = "Pilih jenis pertubuhan.";
    else {
      await parentErrors(type, parent, id, errors);
      if ((await typeRank(type)) === 0) parent = 0;
    }
    if (email !== "" && !isEmail(email)) errors.email = "Format e-mel tidak sah.";
    if (tel !== "" && !/^[0-9+\-\s]{7,20}$/.test(tel)) errors.tel = "Format nombor telefon tidak sah.";
    if (address.length > 255) errors.address = "Alamat terlalu panjang.";
    let accounts = await financeParse(Array.isArray(body.accounts) ? body.accounts : [], errors);
    const hasType = await financeAccHasType();
    const cashRow = await q1(
      hasType
        ? "SELECT COUNT(*) AS c FROM finance_acc WHERE locality = ? AND type IN ('TUNAI', 'TUNAI DI TANGAN')"
        : "SELECT COUNT(*) AS c FROM finance_acc WHERE locality = ? AND acc_no LIKE 'TUNAI%'",
      [id]
    );
    const existingCash = Number(cashRow?.c || 0);
    const hasCash = existingCash > 0 || accounts.some((a) => a.type === "TUNAI");
    if (!hasCash && !errors.accounts) errors.accounts = "Daftarkan sekurang-kurangnya satu akaun Tunai di Tangan.";
    if (existingCash > 0) accounts = accounts.filter((a) => a.type !== "TUNAI");
    await financeDuplicateErrors(accounts, errors);
    const picks: Pick[] = [];
    const rawPimpinan = Array.isArray(body.pimpinan) ? body.pimpinan : [];
    for (const pick of rawPimpinan) {
      if (!pick || typeof pick !== "object") continue;
      const person = Number(pick.user || 0);
      const role = Number(pick.role || 0);
      if (person <= 0 || role <= 0) {
        errors.pimpinan = "Pilihan pimpinan tidak lengkap.";
        break;
      }
      if (picks.some((x) => x.user === person)) {
        errors.pimpinan = "Ahli yang sama dipilih lebih daripada sekali.";
        break;
      }
      const personOk = await q1(
        `SELECT u.id FROM user u
         JOIN lokaliti_people lp ON lp.user = u.id
         JOIN role r ON r.id = lp.role
         WHERE u.id = ? AND r.name = 'AHLI' AND ${membershipCurrentSql("lp")} LIMIT 1`,
        [person]
      );
      if (!personOk) {
        errors.pimpinan = "Pilih ahli berdaftar (AHLI) sebagai pimpinan.";
        break;
      }
      const member = await q1(
        `SELECT COUNT(*) AS c FROM lokaliti_people lp WHERE lp.lokaliti = ? AND lp.user = ? AND ${membershipCurrentSql("lp")}`,
        [id, person]
      );
      if (Number(member?.c || 0) > 0) {
        errors.pimpinan = "Ahli ini sudah memegang jawatan di pertubuhan ini.";
        break;
      }
      const roleRow = await q1("SELECT id, name, qty_vacant FROM role WHERE id = ? LIMIT 1", [role]);
      if (!roleRow || String(roleRow.name || "").toUpperCase() === "AHLI") {
        errors.pimpinan = "Pilih jawatan pimpinan yang sah.";
        break;
      }
      picks.push({ user: person, role, name: String(roleRow.name || ""), qty: Number(roleRow.qty_vacant || 0) });
    }
    await checkPickQuota(picks, errors);
    if (Object.keys(errors).length) failPayload(422, { error: "Sila semak maklumat pertubuhan.", errors });
    const useName2 = await hasName2();
    await withTransaction(async (conn) => {
      if (useName2) {
        await conn.query(
          "UPDATE lokaliti SET type = ?, parent = ?, name = ?, `2name` = ?, tel = ?, email = ?, address = ? WHERE id = ?",
          [type, parent, name, name2, tel, email, address, id]
        );
      } else {
        await conn.query("UPDATE lokaliti SET type = ?, parent = ?, name = ?, tel = ?, email = ?, address = ? WHERE id = ?", [
          type,
          parent,
          name,
          tel,
          email,
          address,
          id,
        ]);
      }
      await financeInsert(conn, id, accounts, Number(actor.id));
      for (const pick of picks) {
        await conn.query(
          "INSERT INTO lokaliti_people (status, lokaliti, user, role, excuse_transfer, date_apply_transfer) VALUES ('ACTIVE', ?, ?, ?, '', NOW())",
          [id, pick.user, pick.role]
        );
      }
    });
    localitiMapsInvalidate();
    await logAction("lokaliti", id, "EDIT", Number(actor.id));
    return ok({ ok: true, lokaliti: await lokalitiPayload(id) });
  }

  if (method === "POST" && p === "/lokaliti/pimpinan/update") {
    const actor = await managementActor(body);
    const lokalitiId = Number(body.lokaliti || 0);
    const person = Number(body.person || 0);
    let newUser = Number(body.new_user ?? person);
    const role = Number(body.role || 0);
    const lokRow = lokalitiId > 0 ? await lokalitiPayload(lokalitiId) : null;
    if (!lokRow) fail("Pertubuhan tidak ditemui.", 404);
    const errors: Record<string, string> = {};
    const passError = await feePasswordError(Number(actor.id), String(body.password ?? ""));
    if (passError) errors.password = passError;
    const current = await q1(
      `SELECT lp.id, lp.role, lp.user FROM lokaliti_people lp
       WHERE lp.lokaliti = ? AND lp.user = ? AND ${membershipCurrentSql("lp")} LIMIT 1`,
      [lokalitiId, person]
    );
    if (!current) fail("Pimpinan tidak ditemui pada pertubuhan ini.", 404);
    const oldRole = Number(current.role || 0);
    if (newUser <= 0) newUser = person;
    if (newUser !== person) {
      const ahli = await q1(
        `SELECT u.id FROM user u
         JOIN lokaliti_people lp ON lp.user = u.id
         JOIN role r ON r.id = lp.role
         WHERE u.id = ? AND r.name = 'AHLI' AND ${membershipCurrentSql("lp")} LIMIT 1`,
        [newUser]
      );
      if (!ahli) errors.pimpinan = "Pilih ahli berdaftar (AHLI) sebagai pimpinan.";
      else {
        const member = await q1(
          `SELECT COUNT(*) AS c FROM lokaliti_people lp WHERE lp.lokaliti = ? AND lp.user = ? AND ${membershipCurrentSql("lp")}`,
          [lokalitiId, newUser]
        );
        if (Number(member?.c || 0) > 0) errors.pimpinan = "Ahli ini sudah memegang jawatan di pertubuhan ini.";
      }
    }
    const roleRow = await q1("SELECT id, name, qty_vacant, lokaliti_type FROM role WHERE id = ? LIMIT 1", [role]);
    if (!roleRow || String(roleRow.name || "").toUpperCase() === "AHLI") {
      errors.pimpinan = "Pilih jawatan pimpinan yang sah.";
    } else if (
      roleRow.lokaliti_type !== null &&
      Number(roleRow.lokaliti_type) > 0 &&
      Number(roleRow.lokaliti_type) !== Number(lokRow.type || 0)
    ) {
      errors.pimpinan = "Pilih jawatan pimpinan yang sah.";
    } else if (role !== oldRole && !errors.pimpinan) {
      const filled = await roleFilled();
      if (Number(filled[role] || 0) + 1 > Number(roleRow.qty_vacant || 0)) {
        errors.pimpinan = "Jawatan " + String(roleRow.name || "") + " tiada kekosongan lagi.";
      }
    }
    if (Object.keys(errors).length) failPayload(422, { error: "Sila semak maklumat pimpinan.", errors });
    const oldId = Number(current.id);
    await withTransaction(async (conn) => {
      if (newUser === person) {
        await conn.query("UPDATE lokaliti_people SET role = ? WHERE id = ?", [role, oldId]);
      } else {
        await conn.query("DELETE FROM lokaliti_people WHERE id = ?", [oldId]);
        await conn.query(
          "INSERT INTO lokaliti_people (status, lokaliti, user, role, excuse_transfer, date_apply_transfer) VALUES ('ACTIVE', ?, ?, ?, '', NOW())",
          [lokalitiId, newUser, role]
        );
      }
    });
    localitiMapsInvalidate();
    await logAction("lokaliti_people", oldId, "EDIT", Number(actor.id));
    return ok({ ok: true });
  }

  if (method === "POST" && p === "/lokaliti/delete") {
    const actor = await managementActor(body);
    const id = Number(body.id || 0);
    if (id <= 0 || (await lokalitiPayload(id)) === null) fail("Pertubuhan tidak ditemui.", 404);
    const passError = await feePasswordError(Number(actor.id), String(body.password ?? ""));
    if (passError) failPayload(422, { error: "Sila semak kata laluan anda.", errors: { password: passError } });
    const children = await q1("SELECT COUNT(*) AS c FROM lokaliti WHERE parent = ?", [id]);
    if (Number(children?.c || 0) > 0) {
      fail("Pertubuhan ini masih mempunyai pertubuhan bawahan. Hapus atau pindahkan bawahan terlebih dahulu.", 422);
    }
    const people = await q1("SELECT COUNT(*) AS c FROM lokaliti_people WHERE lokaliti = ?", [id]);
    if (Number(people?.c || 0) > 0) fail("Pertubuhan ini masih mempunyai pimpinan atau ahli berdaftar.", 422);
    const activity = await q1("SELECT COUNT(*) AS c FROM activity WHERE locality = ?", [id]);
    if (Number(activity?.c || 0) > 0) fail("Pertubuhan ini mempunyai rekod aktiviti atau mesyuarat.", 422);
    await exec("DELETE FROM lokaliti WHERE id = ?", [id]);
    localitiMapsInvalidate();
    await logAction("lokaliti", id, "DELETE", Number(actor.id));
    return ok({ ok: true, deleted: 1 });
  }

  return null;
}
