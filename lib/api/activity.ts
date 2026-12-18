import { q, q1, exec, hasTable, hasColumn, tableColumns, withTransaction } from "../db";
import { fail, failPayload, ok } from "../http";
import {
  Ctx,
  ACTIVITY_ATTEND_STATUSES,
  ACTIVITY_MANAGEMENT_TYPES,
  ACTIVITY_PAY_METHODS,
  ACTIVITY_STATUSES,
  activityScopeIds,
  currentLokalitiId,
  isManagement,
  lokalitiMaps,
  logAction,
  membershipCurrentSql,
  name2Select,
  userById,
  faceSupported,
} from "./core";
import { pad, randomHex, saveUpload } from "./util";
import { deleteUpload } from "../storage";
import fs from "fs";

function normalizeDt(value: string): string | null {
  let v = String(value || "").trim().replace("T", " ");
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(v)) v += ":00";
  if (!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(v)) return null;
  const [d, t] = v.split(" ");
  const [y, m, day] = d.split("-").map(Number);
  const [hh, mm, ss] = t.split(":").map(Number);
  if (m < 1 || m > 12 || day < 1 || day > 31 || hh > 23 || mm > 59 || ss > 59) return null;
  const probe = new Date(y, m - 1, day);
  if (probe.getFullYear() !== y || probe.getMonth() !== m - 1 || probe.getDate() !== day) return null;
  return v;
}

async function typeGroup(typeId: number): Promise<string> {
  if (typeId <= 0 || !(await hasTable("activity_type")) || !(await hasColumn("activity_type", "type"))) return "";
  return String((await q1("SELECT type FROM activity_type WHERE id = ? LIMIT 1", [typeId]))?.type || "").toUpperCase();
}

async function typeQtyPerwakilan(typeId: number): Promise<number> {
  if (typeId <= 0 || !(await hasTable("activity_type")) || !(await hasColumn("activity_type", "qty_perwakilan"))) return 0;
  const v = await q1("SELECT qty_perwakilan FROM activity_type WHERE id = ? LIMIT 1", [typeId]);
  return v?.qty_perwakilan == null ? 0 : Math.max(0, Number(v.qty_perwakilan));
}

async function typeDayCalmdown(typeId: number): Promise<number | null> {
  if (typeId <= 0 || !(await hasTable("activity_type")) || !(await hasColumn("activity_type", "day_calmdown"))) return null;
  const v = await q1("SELECT day_calmdown FROM activity_type WHERE id = ? LIMIT 1", [typeId]);
  if (v?.day_calmdown == null || v.day_calmdown === "") return null;
  return Math.max(0, Number(v.day_calmdown));
}

async function agendaSupported(): Promise<boolean> {
  return (await hasTable("activity_agenda")) && (await hasTable("agenda"));
}
async function perwakilanSupported(): Promise<boolean> {
  return (await agendaSupported()) && (await hasTable("activity_perwakilan"));
}
async function peopleColumn(): Promise<string> {
  const cols = await tableColumns("activity_perwakilan");
  return cols.has("people") ? "people" : cols.has("perwakilan") ? "perwakilan" : "people";
}
async function attachmentSupported(): Promise<boolean> {
  return hasTable("attachment");
}
async function hadirStatusSupported(): Promise<boolean> {
  return hasColumn("activity_hadir", "status");
}
async function gmapSupported(): Promise<boolean> {
  return hasColumn("activity", "gmap");
}

export async function activitySelect(): Promise<string> {
  const typeSupported = await hasTable("activity_type");
  const typeCols = typeSupported ? await tableColumns("activity_type") : new Set<string>();
  const typeIso = typeSupported ? "at.iso AS type_iso, at.name AS type_name" : "'' AS type_iso, '' AS type_name";
  const typeGroupExpr = typeSupported && typeCols.has("type") ? "at.type AS type_group" : "'' AS type_group";
  const typeJoin = typeSupported ? " LEFT JOIN activity_type at ON at.id = a.type" : "";
  const hadirWhere = (await hadirStatusSupported()) ? " AND h.status = 'HADIR'" : "";
  const gmapExpr = (await gmapSupported()) ? "a.gmap" : "'' AS gmap";
  const n2 = await name2Select("l", "lokaliti_name2");
  return `SELECT a.id, a.locality, a.type, a.status, a.ref_no, a.name,
                 DATE_FORMAT(a.date_start, '%Y-%m-%d %H:%i') AS date_start,
                 DATE_FORMAT(a.date_end, '%Y-%m-%d %H:%i') AS date_end,
                 a.venue, ${gmapExpr}, a.fees, a.photo, a.reg_user, ${typeIso}, ${typeGroupExpr},
                 l.name AS lokaliti_name, ${n2}, lt.name AS lokaliti_type,
                 (SELECT COUNT(*) FROM activity_hadir h WHERE h.activity = a.id${hadirWhere}) AS hadir
          FROM activity a${typeJoin}
          LEFT JOIN lokaliti l ON l.id = a.locality
          LEFT JOIN lokaliti_type lt ON lt.id = l.type`;
}

async function hadirCount(activityId: number): Promise<number> {
  const where = (await hadirStatusSupported()) ? " AND status = 'HADIR'" : "";
  return Number((await q1(`SELECT COUNT(*) AS c FROM activity_hadir WHERE activity = ?${where}`, [activityId]))?.c || 0);
}

async function attended(activityId: number, userId: number): Promise<boolean> {
  const where = (await hadirStatusSupported()) ? " AND status = 'HADIR'" : "";
  return !!(await q1(`SELECT 1 AS x FROM activity_hadir WHERE activity = ? AND people = ?${where} LIMIT 1`, [activityId, userId]));
}

export async function activityPayload(row: any, userId: number | null, attendedIds?: Set<number> | null) {
  let isAttended = false;
  if (userId !== null) {
    isAttended = attendedIds ? attendedIds.has(Number(row.id)) : await attended(Number(row.id), userId);
  }
  return {
    id: Number(row.id),
    ref_no: String(row.ref_no || ""),
    name: String(row.name || ""),
    type: String(row.type ?? ""),
    type_iso: String(row.type_iso ?? ""),
    type_name: String(row.type_name ?? ""),
    type_group: String(row.type_group ?? ""),
    agenda_enabled: await agendaSupported(),
    status: String(row.status || ""),
    locality: Number(row.locality || 0),
    lokaliti_name: String(row.lokaliti_name ?? ""),
    lokaliti_name2: String(row.lokaliti_name2 ?? ""),
    lokaliti_type: String(row.lokaliti_type ?? ""),
    date_start: String(row.date_start || ""),
    date_end: String(row.date_end || ""),
    venue: String(row.venue || ""),
    gmap: String(row.gmap ?? ""),
    fees: Number(row.fees || 0),
    photo: String(row.photo ?? ""),
    hadir: Number(row.hadir || 0),
    attended: isAttended,
  };
}

function agendaWajibPerwakilan(raw: any): number | null {
  if (raw === null || raw === undefined || raw === "") return null;
  const n = Number(raw);
  if (!Number.isFinite(n)) return null;
  return n > 0 ? Math.trunc(n) : null;
}

async function agendaTemplateIds(activityId: number, typeId: number, localityId: number): Promise<number[]> {
  if (!(await agendaSupported())) return [];
  const ids: Record<number, boolean> = {};
  const loc = localityId > 0
    ? await q1("SELECT l.type, lt.name AS type_name FROM lokaliti l LEFT JOIN lokaliti_type lt ON lt.id = l.type WHERE l.id = ? LIMIT 1", [localityId])
    : null;
  const typeIdString = String(Number(loc?.type || 0));
  const typeNameUpper = String(loc?.type_name || "").toUpperCase();
  const agCols = await tableColumns("agenda");
  const agTypeCol = agCols.has("activity_type") ? "activity_type" : agCols.has("meeting_type") ? "meeting_type" : "";
  const agLtCol = agCols.has("lokaliti_type") ? "lokaliti_type" : agCols.has("localiti_type") ? "localiti_type" : "";
  const where: string[] = [];
  const params: any[] = [];
  if (agTypeCol) {
    where.push(`\`${agTypeCol}\` IN (0, ?)`);
    params.push(typeId);
  }
  if (agLtCol) {
    const clauses = [`\`${agLtCol}\` IS NULL`, `TRIM(CAST(\`${agLtCol}\` AS CHAR)) IN ('', '0')`];
    if (typeIdString !== "0") {
      clauses.push(`TRIM(CAST(\`${agLtCol}\` AS CHAR)) = ?`);
      params.push(typeIdString);
    }
    if (typeNameUpper) {
      clauses.push(`UPPER(TRIM(CAST(\`${agLtCol}\` AS CHAR))) = ?`);
      params.push(typeNameUpper);
    }
    where.push("(" + clauses.join(" OR ") + ")");
  }
  const order = (agCols.has("sort") ? "`sort` ASC, " : "") + "`id` ASC";
  const rows = await q(`SELECT id FROM agenda${where.length ? " WHERE " + where.join(" AND ") : ""} ORDER BY ${order}`, params);
  for (const r of rows) if (Number(r.id) > 0) ids[Number(r.id)] = true;
  if (await hasTable("lokaliti_agenda")) {
    const laCols = await tableColumns("lokaliti_agenda");
    if (laCols.has("agenda")) {
      const laWhere: string[] = [];
      const laParams: any[] = [];
      const laLtCol = laCols.has("lokaliti_type") ? "lokaliti_type" : laCols.has("localiti_type") ? "localiti_type" : "";
      if (laLtCol) {
        const clauses = [`\`${laLtCol}\` IS NULL`, `TRIM(CAST(\`${laLtCol}\` AS CHAR)) IN ('', '0')`];
        if (typeIdString !== "0") {
          clauses.push(`TRIM(CAST(\`${laLtCol}\` AS CHAR)) = ?`);
          laParams.push(typeIdString);
        }
        if (typeNameUpper) {
          clauses.push(`UPPER(TRIM(CAST(\`${laLtCol}\` AS CHAR))) = ?`);
          laParams.push(typeNameUpper);
        }
        laWhere.push("(" + clauses.join(" OR ") + ")");
      }
      if (laCols.has("lokaliti")) {
        laWhere.push("(`lokaliti` IS NULL OR `lokaliti` IN (0, ?))");
        laParams.push(localityId);
      }
      if (laCols.has("activity")) {
        laWhere.push("(`activity` IS NULL OR `activity` IN (0, ?))");
        laParams.push(activityId);
      }
      if (laCols.has("activity_type")) {
        laWhere.push("(`activity_type` IS NULL OR `activity_type` IN (0, ?))");
        laParams.push(typeId);
      }
      const laRows = await q(
        `SELECT DISTINCT agenda FROM lokaliti_agenda${laWhere.length ? " WHERE " + laWhere.join(" AND ") : ""} ORDER BY agenda ASC`,
        laParams
      );
      for (const r of laRows) if (Number(r.agenda) > 0) ids[Number(r.agenda)] = true;
    }
  }
  return Object.keys(ids).map(Number);
}

async function syncAgenda(activityId: number, typeId: number, typeChanged = false): Promise<void> {
  if (activityId <= 0 || !(await agendaSupported())) return;
  if (typeChanged) {
    let dirty = 0;
    const r = await q1(
      "SELECT COUNT(*) AS c FROM activity_agenda WHERE activity = ? AND (TRIM(COALESCE(result, '')) <> '' OR pencadang > 0 OR penyokong > 0)",
      [activityId]
    );
    dirty += Number(r?.c || 0);
    if (await perwakilanSupported()) {
      const r2 = await q1(
        "SELECT COUNT(*) AS c FROM activity_perwakilan ap JOIN activity_agenda aa ON aa.id = ap.activity_agenda WHERE aa.activity = ?",
        [activityId]
      );
      dirty += Number(r2?.c || 0);
    }
    if (dirty > 0) return;
    await exec("DELETE FROM activity_agenda WHERE activity = ?", [activityId]);
  }
  if (typeId <= 0 || (await typeGroup(typeId)) !== "MESYUARAT") return;
  const localityId = Number((await q1("SELECT locality FROM activity WHERE id = ? LIMIT 1", [activityId]))?.locality || 0);
  const templateIds = await agendaTemplateIds(activityId, typeId, localityId);
  if (!templateIds.length) return;
  const have = new Set((await q("SELECT agenda FROM activity_agenda WHERE activity = ?", [activityId])).map((r) => Number(r.agenda)));
  for (const tid of templateIds) {
    if (!have.has(tid)) {
      await exec("INSERT INTO activity_agenda (activity, agenda, result, pencadang, penyokong) VALUES (?, ?, '', 0, 0)", [activityId, tid]);
    }
  }
}

async function meetingsRepsSupported(): Promise<boolean> {
  return perwakilanSupported();
}

async function agendasPayload(activityId: number, typeId: number) {
  if (!(await agendaSupported())) return [];
  const qty = await typeQtyPerwakilan(typeId);
  const pwSupported = await perwakilanSupported();
  const agCols = await tableColumns("agenda");
  const titleExpr = agCols.has("title") ? "ag.title" : agCols.has("agenda") ? "ag.agenda" : "''";
  const sortExpr = agCols.has("sort") ? "ag.sort" : "0";
  const wajibCsExpr = agCols.has("wajib_cadang_sokong") ? "ag.wajib_cadang_sokong" : "'NO'";
  const wajibPwExpr = agCols.has("wajib_perwakilan") ? "ag.wajib_perwakilan" : "NULL";
  const rows = await q(
    `SELECT aa.id, aa.agenda, aa.result, aa.pencadang, aa.penyokong,
            ${titleExpr} AS title, ${sortExpr} AS sort,
            ${wajibCsExpr} AS wajib_cadang_sokong, ${wajibPwExpr} AS wajib_perwakilan,
            pu.name AS pencadang_name, su.name AS penyokong_name
     FROM activity_agenda aa
     JOIN agenda ag ON ag.id = aa.agenda
     LEFT JOIN user pu ON pu.id = aa.pencadang
     LEFT JOIN user su ON su.id = aa.penyokong
     WHERE aa.activity = ?
     ORDER BY ${sortExpr} ASC, ag.id ASC, aa.id ASC`,
    [activityId]
  );
  const repsByAgenda: Record<number, any[]> = {};
  if (pwSupported && rows.length) {
    const peopleCol = await peopleColumn();
    const n2 = await name2Select("l", "lokaliti_name2");
    const reps = await q(
      `SELECT ap.id, ap.activity_agenda, ap.lokaliti, ap.\`${peopleCol}\` AS people,
              ap.reg_date, ap.reg_user, u.name AS people_name, u.mykad, l.name AS lokaliti_name, ${n2}
       FROM activity_perwakilan ap
       JOIN activity_agenda aa ON aa.id = ap.activity_agenda
       LEFT JOIN user u ON u.id = ap.\`${peopleCol}\`
       LEFT JOIN lokaliti l ON l.id = ap.lokaliti
       WHERE aa.activity = ?
       ORDER BY ap.id ASC`,
      [activityId]
    );
    for (const rep of reps) {
      (repsByAgenda[Number(rep.activity_agenda)] ||= []).push({
        id: Number(rep.id),
        lokaliti: Number(rep.lokaliti),
        lokaliti_name: String(rep.lokaliti_name2 || rep.lokaliti_name || ""),
        people: Number(rep.people),
        name: String(rep.people_name || "Ahli"),
        mykad: String(rep.mykad || ""),
        reg_date: String(rep.reg_date || ""),
        reg_user: Number(rep.reg_user || 0),
        approve_date: "",
        approve_user: 0,
      });
    }
  }
  return rows.map((row) => ({
    id: Number(row.id),
    agenda: Number(row.agenda),
    title: String(row.title || ""),
    sort: Number(row.sort || 0),
    wajib_cadang_sokong: String(row.wajib_cadang_sokong || "").toUpperCase() === "YES",
    wajib_perwakilan: agendaWajibPerwakilan(row.wajib_perwakilan),
    result: String(row.result ?? ""),
    pencadang: Number(row.pencadang || 0),
    pencadang_name: String(row.pencadang_name || ""),
    penyokong: Number(row.penyokong || 0),
    penyokong_name: String(row.penyokong_name || ""),
    qty_perwakilan: qty,
    perwakilan: repsByAgenda[Number(row.id)] || [],
  }));
}

async function templatesPayload(typeId: number, localityId: number) {
  if (!(await agendaSupported()) || typeId <= 0 || localityId <= 0) return [];
  if ((await typeGroup(typeId)) !== "MESYUARAT") return [];
  const ids = await agendaTemplateIds(0, typeId, localityId);
  if (!ids.length) return [];
  const agCols = await tableColumns("agenda");
  const titleExpr = agCols.has("title") ? "title" : agCols.has("agenda") ? "agenda" : "''";
  const sortExpr = agCols.has("sort") ? "sort" : "0";
  const wajibCsExpr = agCols.has("wajib_cadang_sokong") ? "wajib_cadang_sokong" : "'NO'";
  const wajibPwExpr = agCols.has("wajib_perwakilan") ? "wajib_perwakilan" : "NULL";
  const ph = ids.map(() => "?").join(",");
  const rows = await q(
    `SELECT id, ${titleExpr} AS title, ${sortExpr} AS sort, ${wajibCsExpr} AS wajib_cadang_sokong, ${wajibPwExpr} AS wajib_perwakilan
     FROM agenda WHERE id IN (${ph}) ORDER BY ${sortExpr} ASC, id ASC`,
    ids
  );
  const qty = await typeQtyPerwakilan(typeId);
  return rows.map((row) => ({
    id: 0,
    agenda: Number(row.id),
    title: String(row.title || ""),
    sort: Number(row.sort || 0),
    wajib_cadang_sokong: String(row.wajib_cadang_sokong || "").toUpperCase() === "YES",
    wajib_perwakilan: agendaWajibPerwakilan(row.wajib_perwakilan),
    result: "",
    pencadang: 0,
    pencadang_name: "",
    penyokong: 0,
    penyokong_name: "",
    qty_perwakilan: qty,
    perwakilan: [],
  }));
}

async function meetingRepsPayload(activityId: number) {
  if (activityId <= 0 || !(await meetingsRepsSupported())) return [];
  const peopleCol = await peopleColumn();
  const face = (await faceSupported()) ? "u.face_registered_at" : "NULL";
  const n2 = await name2Select("l", "lokaliti_name2");
  const rows = await q(
    `SELECT rep.id, rep.people,
            DATE_FORMAT(rep.reg_date_raw, '%Y-%m-%d %H:%i') AS reg_date,
            a.id AS activity, a.locality AS lokaliti,
            u.name, u.mykad, u.tel, u.email, u.avatar, ${face} AS face_registered_at,
            l.name AS lokaliti_name, ${n2},
            (SELECT CONCAT(r.name, '|', COALESCE(r.iso, ''))
             FROM lokaliti_people lp JOIN role r ON r.id = lp.role
             WHERE lp.user = rep.people AND lp.lokaliti = a.locality AND ${membershipCurrentSql("lp")}
             LIMIT 1) AS role_info
     FROM (
       SELECT ap.\`${peopleCol}\` AS people, MIN(ap.id) AS id, MIN(ap.reg_date) AS reg_date_raw
       FROM activity_perwakilan ap
       JOIN activity_agenda aa ON aa.id = ap.activity_agenda
       WHERE aa.activity = ?
       GROUP BY ap.\`${peopleCol}\`
     ) rep
     JOIN activity a ON a.id = ?
     LEFT JOIN user u ON u.id = rep.people
     LEFT JOIN lokaliti l ON l.id = a.locality
     WHERE a.status <> 'DELETED'
     ORDER BY rep.id ASC`,
    [activityId, activityId]
  );
  const out = rows.map((r) => {
    const [roleName = "", roleIsoRaw = ""] = String(r.role_info || "").split("|");
    const iso = roleIsoRaw.trim().toUpperCase();
    const isPimpinan = roleName.trim() !== "" && !roleName.toLowerCase().startsWith("ahli") && iso !== "AHLI";
    return {
      id: Number(r.id),
      activity: Number(r.activity),
      lokaliti: Number(r.lokaliti),
      people: Number(r.people),
      name: String(r.name || "Ahli"),
      mykad: String(r.mykad || ""),
      tel: String(r.tel || ""),
      email: String(r.email || ""),
      avatar: String(r.avatar || ""),
      face_registered_at: String(r.face_registered_at || ""),
      lokaliti_name: String(r.lokaliti_name2 || r.lokaliti_name || ""),
      lokaliti_name_full: String(r.lokaliti_name || ""),
      role_name: roleName.trim(),
      source: isPimpinan ? "PIMPINAN" : "AHLI",
      reg_date: String(r.reg_date || ""),
    };
  });
  out.sort((a, b) => {
    const pa = a.source === "PIMPINAN" ? 0 : 1;
    const pb = b.source === "PIMPINAN" ? 0 : 1;
    return pa === pb ? a.id - b.id : pa - pb;
  });
  return out;
}

async function candidatesPayload(activityId: number, localityId: number, query: string, excludeMeeting: boolean) {
  if (localityId <= 0) return [];
  const face = (await faceSupported()) ? "u.face_registered_at" : "NULL";
  let sql = `SELECT u.id, u.name, u.mykad, u.tel, u.email, u.avatar, ${face} AS face_registered_at, r.name AS role_name
             FROM lokaliti_people lp
             JOIN user u ON u.id = lp.user
             LEFT JOIN role r ON r.id = lp.role
             WHERE lp.lokaliti = ? AND ${membershipCurrentSql("lp")} AND u.status = 'ACTIVE'`;
  const params: any[] = [localityId];
  if (query.trim()) {
    const like = `%${query.trim().replace(/[\\%_]/g, (m) => "\\" + m)}%`;
    sql += " AND (u.name LIKE ? OR u.mykad LIKE ? OR u.email LIKE ? OR u.tel LIKE ?)";
    params.push(like, like, like, like);
  }
  if (excludeMeeting && activityId > 0 && (await meetingsRepsSupported())) {
    const peopleCol = await peopleColumn();
    sql += ` AND NOT EXISTS (SELECT 1 FROM activity_perwakilan ap JOIN activity_agenda aa ON aa.id = ap.activity_agenda WHERE aa.activity = ? AND ap.\`${peopleCol}\` = u.id)`;
    params.push(activityId);
  }
  sql += " ORDER BY u.name ASC LIMIT 60";
  return (await q(sql, params)).map((r) => ({
    id: Number(r.id),
    name: String(r.name || "Ahli"),
    mykad: String(r.mykad || ""),
    tel: String(r.tel || ""),
    email: String(r.email || ""),
    avatar: String(r.avatar || ""),
    face_registered_at: String(r.face_registered_at || ""),
    role_name: String(r.role_name || ""),
  }));
}

export async function activityDocumentsPayload(activityId: number) {
  if (activityId <= 0 || !(await attachmentSupported())) return [];
  const rows = await q(
    `SELECT id, table_id AS activity, user, file, mime, size, DATE_FORMAT(date, '%Y-%m-%d %H:%i') AS date
     FROM attachment WHERE table_name = 'activity' AND table_id = ? ORDER BY id DESC`,
    [activityId]
  );
  return rows.map((r) => ({
    id: Number(r.id),
    activity: Number(r.activity),
    user: Number(r.user),
    name: String(r.file).split(/[\\/]/).pop() || String(r.file),
    file: String(r.file),
    mime: String(r.mime || ""),
    size: Number(r.size || 0),
    date: String(r.date || ""),
  }));
}

function activityRef(): string {
  return "BBMHQ/" + randomHex(6).toUpperCase();
}

async function managementUser(userId: number) {
  const u = await userById(userId);
  if (!u) fail("Akaun tidak ditemui.", 404);
  if (!isManagement(u)) fail("Hanya pengurusan boleh mengurus aktiviti.", 403);
  return u;
}

function actorCanManage(actor: any, regUserId: number): boolean {
  if (ACTIVITY_MANAGEMENT_TYPES.includes(String(actor?.type || ""))) return true;
  return regUserId > 0 && Number(actor?.id || 0) === regUserId;
}

async function agendaWajibRepsMissing(activityId: number, typeId: number): Promise<string | null> {
  if (activityId <= 0 || !(await perwakilanSupported())) return null;
  if ((await typeGroup(typeId)) !== "MESYUARAT") return null;
  if (!(await hasColumn("agenda", "wajib_perwakilan"))) return null;
  const rows = await q(
    `SELECT aa.id, ag.title, ag.wajib_perwakilan,
            (SELECT COUNT(*) FROM activity_perwakilan ap WHERE ap.activity_agenda = aa.id) AS selected
     FROM activity_agenda aa JOIN agenda ag ON ag.id = aa.agenda
     WHERE aa.activity = ? AND ag.wajib_perwakilan IS NOT NULL AND ag.wajib_perwakilan > 0
     ORDER BY ag.sort ASC, ag.id ASC, aa.id ASC`,
    [activityId]
  );
  for (const row of rows) {
    const qty = Number(row.wajib_perwakilan);
    if (Number(row.selected) !== qty) return `Pilih ${qty} perwakilan untuk agenda "${row.title}".`;
  }
  return null;
}

async function addMaybe(activityId: number, peopleId: number, actorId: number) {
  const exists = await q1("SELECT id FROM activity_hadir WHERE activity = ? AND people = ? LIMIT 1", [activityId, peopleId]);
  if (exists) return;
  if (await hadirStatusSupported()) {
    await exec(
      "INSERT INTO activity_hadir (activity, people, status, fees_rm, pay_ref, pay_method, reg_user) VALUES (?, ?, 'MAYBE', 0.00, '', '', ?)",
      [activityId, peopleId, actorId]
    );
  } else {
    await exec(
      "INSERT INTO activity_hadir (activity, people, fees_rm, pay_ref, pay_method, reg_user) VALUES (?, ?, 0.00, '', '', ?)",
      [activityId, peopleId, actorId]
    );
  }
  await logAction("activity_hadir", 0, "ADD", actorId);
}

async function insertPerwakilan(agendaId: number, lokaliti: number, peopleId: number, actorId: number): Promise<number> {
  const peopleCol = await peopleColumn();
  const cols = await tableColumns("activity_perwakilan");
  const fields = ["activity_agenda", "lokaliti", `\`${peopleCol}\``, "reg_user"];
  const values = ["?", "?", "?", "?"];
  const params: any[] = [agendaId, lokaliti, peopleId, actorId];
  if (cols.has("approve_date")) {
    fields.push("approve_date");
    values.push("NOW()");
  }
  if (cols.has("approve_user")) {
    fields.push("approve_user");
    values.push("?");
    params.push(actorId);
  }
  const res = await exec(`INSERT INTO activity_perwakilan (${fields.join(", ")}) VALUES (${values.join(", ")})`, params);
  return Number(res.insertId);
}

export async function handle(ctx: Ctx) {
  const { method, path: p } = ctx;

  if (method === "GET" && p === "/activity/public") {
    const ref = String(ctx.query.get("ref") || "").trim();
    if (!ref || ref.length > 64) fail("Aktiviti tidak ditemui.", 404);
    const sel = await activitySelect();
    const row = await q1(`${sel} WHERE a.ref_no = ? AND a.status <> 'DELETED' ORDER BY a.id DESC LIMIT 1`, [ref]);
    if (!row) fail("Aktiviti tidak ditemui.", 404);
    return ok({ activity: await activityPayload(row, null) });
  }

  if (method === "GET" && p === "/activities/public") {
    if (!(await hasTable("activity_type")) || !(await hasColumn("activity_type", "type"))) return ok({ activities: [] });
    const nat = await q1("SELECT id FROM lokaliti WHERE type = 1 ORDER BY id ASC LIMIT 1");
    const nationalId = Number(nat?.id || 0);
    if (nationalId <= 0) return ok({ activities: [] });
    const sel = await activitySelect();
    const rows = await q(
      `${sel} WHERE a.status <> 'DELETED' AND at.type = 'AKTIVITI' AND a.locality = ? ORDER BY a.date_start DESC, a.id DESC LIMIT 2`,
      [nationalId]
    );
    const out = [];
    for (const row of rows) out.push(await activityPayload(row, null));
    return ok({ activities: out });
  }

  if (method === "GET" && p === "/activities") {
    let requestedUser = Number(ctx.query.get("user") || 0);
    if (ctx.auth && !isManagement(ctx.auth)) requestedUser = Number(ctx.auth.id);
    const user = requestedUser > 0 ? await userById(requestedUser) : null;
    const scope = await activityScopeIds(user, ctx.scope);
    if (scope && scope.length === 0) return ok({ activities: [], all: false });
    let sql = (await activitySelect()) + " WHERE a.status <> 'DELETED'";
    const params: any[] = [];
    if (scope !== null) {
      sql += ` AND a.locality IN (${scope.map(() => "?").join(",")})`;
      params.push(...scope);
    }
    const start = String(ctx.query.get("start") || "").trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(start)) {
      sql += " AND a.date_end >= ?";
      params.push(start + " 00:00:00");
    }
    const end = String(ctx.query.get("end") || "").trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(end)) {
      sql += " AND a.date_start <= ?";
      params.push(end + " 23:59:59");
    }
    const status = String(ctx.query.get("status") || "").trim();
    if (ACTIVITY_STATUSES.includes(status)) {
      sql += " AND a.status = ?";
      params.push(status);
    }
    const type = String(ctx.query.get("type") || "").trim();
    if (/^\d+$/.test(type) && Number(type) > 0) {
      sql += " AND a.type = ?";
      params.push(Number(type));
    }
    const lok = Number(ctx.query.get("lokaliti") || 0);
    if (lok > 0) {
      sql += " AND a.locality = ?";
      params.push(lok);
    }
    sql += " ORDER BY a.date_start ASC, a.id ASC LIMIT 500";
    const rawRows = await q(sql, params);
    let attendedIds: Set<number> | null = null;
    if (user) {
      const where = (await hadirStatusSupported()) ? " AND status = 'HADIR'" : "";
      attendedIds = new Set(
        (await q(`SELECT activity FROM activity_hadir WHERE people = ?${where}`, [Number(user.id)])).map((r) => Number(r.activity))
      );
    }
    const rows = [];
    for (const row of rawRows) rows.push(await activityPayload(row, user ? Number(user.id) : null, attendedIds));
    return ok({ activities: rows, all: scope === null });
  }

  if (method === "GET" && p === "/activity") {
    const id = Number(ctx.query.get("id") || 0);
    const sel = await activitySelect();
    const row = await q1(`${sel} WHERE a.id = ? AND a.status <> 'DELETED' LIMIT 1`, [id]);
    if (!row) fail("Aktiviti tidak ditemui.", 404);
    let requestedUser = Number(ctx.query.get("user") || 0);
    if (ctx.auth && !isManagement(ctx.auth)) requestedUser = Number(ctx.auth.id);
    const user = requestedUser > 0 ? await userById(requestedUser) : null;
    const scope = await activityScopeIds(user, ctx.scope);
    if (scope !== null && !scope.includes(Number(row.locality))) fail("Aktiviti tidak ditemui.", 404);
    await syncAgenda(Number(row.id), Number(row.type));
    const activity: any = await activityPayload(row, user ? Number(user.id) : null);
    const face = (await faceSupported()) ? "u.face_registered_at" : "NULL AS face_registered_at";
    const statusSelect = (await hadirStatusSupported()) ? "h.status, h.excuse," : "'HADIR' AS status, NULL AS excuse,";
    const people = await q(
      `SELECT h.id AS hadir_id, u.id AS user_id, u.name, ${face}, ${statusSelect}
              h.pay_method, h.pay_ref, DATE_FORMAT(h.date, '%Y-%m-%d %H:%i') AS date, h.fees_rm
       FROM activity_hadir h LEFT JOIN user u ON u.id = h.people
       WHERE h.activity = ? ORDER BY h.id DESC LIMIT 100`,
      [id]
    );
    activity.attendees = people.map((p) => ({
      id: Number(p.hadir_id || 0),
      user: Number(p.user_id || 0),
      name: String(p.name || "Ahli"),
      face_registered_at: String(p.face_registered_at || ""),
      status: String(p.status || ""),
      excuse: String(p.excuse || ""),
      pay_method: String(p.pay_method || ""),
      pay_ref: String(p.pay_ref || ""),
      date: String(p.date || ""),
      fees: Number(p.fees_rm || 0),
    }));
    activity.agendas = await agendasPayload(Number(row.id), Number(row.type));
    activity.perwakilan = await meetingRepsPayload(Number(row.id));
    activity.perwakilan_enabled = await meetingsRepsSupported();
    activity.documents = await activityDocumentsPayload(Number(row.id));
    activity.documents_enabled = await attachmentSupported();
    return ok({ activity });
  }

  if (method === "POST" && p === "/activity/save") {
    const data = ctx.body || {};
    const userId = Number(data.user || 0);
    const actor = await userById(userId);
    if (!actor) fail("Akaun tidak ditemui.", 404);
    const isManager = isManagement(actor);
    let id = Number(data.id || 0);
    if (!isManager && id > 0) fail("Hanya pengurusan boleh mengubah aktiviti.", 403);
    const name = String(data.name ?? "").trim();
    const type = Number(data.type || 0);
    const status = isManager ? String(data.status ?? "WAITING").trim() : "WAITING";
    const locality = Number(data.locality || 0);
    const venue = String(data.venue ?? "").trim();
    let gmap = String(data.gmap ?? "").trim();
    const feesRaw = String(data.fees ?? "0").trim();
    let photo = String(data.photo ?? "").trim();
    if (!/^act_[a-f0-9]{12}\.(jpg|png|webp)$/.test(photo)) photo = "";
    const dateStart = normalizeDt(String(data.date_start ?? ""));
    const dateEnd = normalizeDt(String(data.date_end ?? ""));

    const errors: Record<string, string> = {};
    if (name.length < 3) errors.name = "Masukkan nama aktiviti.";
    let typeOk = false;
    if (type > 0) {
      if (await hasTable("activity_type")) {
        typeOk = !!(await q1("SELECT id FROM activity_type WHERE id = ? LIMIT 1", [type]));
      } else typeOk = true;
    }
    if (!typeOk) errors.type = "Pilih jenis aktiviti.";
    if (!ACTIVITY_STATUSES.includes(status)) errors.status = "Pilih status aktiviti.";
    const lok = await q1("SELECT id FROM lokaliti WHERE id = ? LIMIT 1", [locality]);
    if (!lok) errors.locality = "Pilih pertubuhan.";
    if (!isManager) {
      const scope = await activityScopeIds(actor, ctx.scope);
      if (scope !== null && !scope.includes(locality)) errors.locality = "Pilih pertubuhan anda.";
    }
    if (!dateStart) errors.date_start = "Pilih tarikh mula.";
    if (!dateEnd) errors.date_end = "Pilih tarikh tamat.";
    if (dateStart && dateEnd && new Date(dateEnd.replace(" ", "T")) < new Date(dateStart.replace(" ", "T"))) {
      errors.date_end = "Tarikh tamat mesti selepas tarikh mula.";
    }
    let applyCalmdown = id <= 0;
    if (id > 0) {
      const existingRow = await q1(
        "SELECT type, DATE_FORMAT(date_start, '%Y-%m-%d %H:%i') AS date_start FROM activity WHERE id = ? AND status <> 'DELETED' LIMIT 1",
        [id]
      );
      if (existingRow) {
        const sameStart = !dateStart || dateStart.slice(0, 16) === String(existingRow.date_start);
        const sameType = type === Number(existingRow.type);
        applyCalmdown = !sameStart || !sameType;
      }
    }
    if (applyCalmdown && dateStart) {
      const calmDays = (await typeDayCalmdown(type)) ?? 0;
      const min = new Date();
      min.setHours(0, 0, 0, 0);
      min.setDate(min.getDate() + calmDays);
      const minStart = `${min.getFullYear()}-${pad(min.getMonth() + 1, 2)}-${pad(min.getDate(), 2)}`;
      if (dateStart.slice(0, 10) < minStart) {
        errors.date_start = calmDays > 0
          ? `Tarikh mula mesti pada atau selepas ${minStart} (${calmDays} hari selepas hari ini).`
          : "Tarikh mula tidak boleh sebelum hari ini.";
      }
    }
    if (!/^-?\d+(\.\d+)?$/.test(feesRaw) || Number(feesRaw) < 0) errors.fees = "Masukkan yuran yang sah.";
    if (gmap) {
      if (!/^https?:\/\//i.test(gmap)) {
        if (/^[a-z][a-z0-9+.-]*:/i.test(gmap)) {
          errors.gmap = "Pautan Google Maps mesti bermula dengan http:// atau https://.";
        } else gmap = "https://" + gmap;
      }
      if (!errors.gmap && !/^https?:\/\/[^\s]+$/i.test(gmap)) errors.gmap = "Masukkan pautan Google Maps yang sah.";
      if (!errors.gmap && gmap.length > 1000) errors.gmap = "Pautan Google Maps terlalu panjang.";
    }
    if (Object.keys(errors).length) failPayload(422, { error: "Sila semak maklumat aktiviti.", errors });

    const fees = Number(feesRaw).toFixed(2);
    const wasEdit = id > 0;
    let previousType = 0;
    let previousLocality = 0;
    const gmapOk = await gmapSupported();
    if (id > 0) {
      const existing = await q1("SELECT id, type, locality FROM activity WHERE id = ? AND status <> 'DELETED' LIMIT 1", [id]);
      if (!existing) fail("Aktiviti tidak ditemui.", 404);
      previousType = Number(existing.type);
      previousLocality = Number(existing.locality);
      const missing = await agendaWajibRepsMissing(id, type);
      if (missing) failPayload(422, { error: missing, errors: { agenda_perwakilan: missing } });
      if (gmapOk) {
        await exec(
          "UPDATE activity SET locality = ?, type = ?, status = ?, name = ?, date_start = ?, date_end = ?, venue = ?, gmap = ?, fees = ?, photo = ? WHERE id = ?",
          [locality, type, status, name, dateStart, dateEnd, venue, gmap, fees, photo, id]
        );
      } else {
        await exec(
          "UPDATE activity SET locality = ?, type = ?, status = ?, name = ?, date_start = ?, date_end = ?, venue = ?, fees = ?, photo = ? WHERE id = ?",
          [locality, type, status, name, dateStart, dateEnd, venue, fees, photo, id]
        );
      }
    } else {
      if (gmapOk) {
        const r = await exec(
          "INSERT INTO activity (locality, type, status, ref_no, name, date_start, date_end, venue, gmap, fees, photo, reg_user) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
          [locality, type, status, activityRef(), name, dateStart, dateEnd, venue, gmap, fees, photo, userId]
        );
        id = Number(r.insertId);
      } else {
        const r = await exec(
          "INSERT INTO activity (locality, type, status, ref_no, name, date_start, date_end, venue, fees, photo, reg_user) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
          [locality, type, status, activityRef(), name, dateStart, dateEnd, venue, fees, photo, userId]
        );
        id = Number(r.insertId);
      }
    }
    const localityChanged = wasEdit && previousLocality !== locality;
    if (localityChanged && (await perwakilanSupported())) {
      const peopleCol = await peopleColumn();
      const oldPeople = (await q(
        `SELECT DISTINCT ap.\`${peopleCol}\` AS people FROM activity_perwakilan ap JOIN activity_agenda aa ON aa.id = ap.activity_agenda WHERE aa.activity = ?`,
        [id]
      )).map((r) => Number(r.people));
      await exec(
        "DELETE ap FROM activity_perwakilan ap JOIN activity_agenda aa ON aa.id = ap.activity_agenda WHERE aa.activity = ?",
        [id]
      );
      if (oldPeople.length && (await hadirStatusSupported())) {
        for (const oldPerson of oldPeople) {
          await exec("DELETE FROM activity_hadir WHERE activity = ? AND people = ? AND status = 'MAYBE'", [id, oldPerson]);
        }
      }
    }
    await syncAgenda(id, type, wasEdit && (previousType !== type || localityChanged));
    await logAction("activity", id, wasEdit ? "EDIT" : "ADD", userId);
    const sel = await activitySelect();
    const row = await q1(`${sel} WHERE a.id = ? LIMIT 1`, [id]);
    const activity: any = await activityPayload(row, userId);
    activity.agendas = await agendasPayload(id, type);
    return ok({ activity });
  }

  if (method === "POST" && p === "/activity/delete") {
    const data = ctx.body || {};
    const actor = await managementUser(Number(data.user || 0));
    const id = Number(data.id || 0);
    if (id <= 0) fail("Aktiviti tidak sah.", 422);
    if ((await hadirCount(id)) > 0) fail("Aktiviti tidak boleh dipadam kerana mempunyai rekod kehadiran.", 422);
    if (await perwakilanSupported()) {
      const rep = await q1(
        "SELECT COUNT(*) AS c FROM activity_perwakilan ap JOIN activity_agenda aa ON aa.id = ap.activity_agenda WHERE aa.activity = ?",
        [id]
      );
      if (Number(rep?.c || 0) > 0) fail("Aktiviti tidak boleh dipadam kerana mempunyai rekod perwakilan.", 422);
    }
    let docFiles: string[] = [];
    if (await attachmentSupported()) {
      docFiles = (await q("SELECT file FROM attachment WHERE table_name = 'activity' AND table_id = ?", [id])).map((r) => String(r.file));
      await exec("DELETE FROM attachment WHERE table_name = 'activity' AND table_id = ?", [id]);
    }
    if (await hadirStatusSupported()) await exec("DELETE FROM activity_hadir WHERE activity = ? AND status = 'MAYBE'", [id]);
    await exec("UPDATE activity SET status = 'DELETED' WHERE id = ?", [id]);
    for (const f of docFiles) {
      if (/^doc_[a-f0-9]{12}\.[a-z0-9]{1,8}$/.test(f)) {
        try {
          await deleteUpload("activity_doc", f);
        } catch {}
      }
    }
    await logAction("activity", id, "DELETE", Number(actor.id));
    return ok({ ok: true });
  }

  if (method === "POST" && p === "/activity/attend") {
    const data = ctx.body || {};
    const userId = Number(data.user || 0);
    const activityId = Number(data.activity || 0);
    const user = await userById(userId);
    if (!user) fail("Akaun tidak ditemui.", 404);
    if (user.status !== "ACTIVE") fail("Akaun anda belum aktif. Sila hubungi urus setia.", 403);
    const row = await q1("SELECT id, locality FROM activity WHERE id = ? AND status <> 'DELETED' LIMIT 1", [activityId]);
    if (!row) fail("Aktiviti tidak ditemui.", 404);
    const scope = await activityScopeIds(user, ctx.scope);
    if (scope !== null && !scope.includes(Number(row.locality))) fail("Aktiviti tidak ditemui.", 404);
    const sys = await hadirStatusSupported();
    const existing = await q1(
      `SELECT id${sys ? ", status" : ""} FROM activity_hadir WHERE activity = ? AND people = ? LIMIT 1`,
      [activityId, userId]
    );
    const already = !!existing && (!sys || String(existing.status || "") === "HADIR");
    if (existing) {
      if (!already && sys) {
        await exec("UPDATE activity_hadir SET status = 'HADIR', excuse = NULL WHERE id = ?", [Number(existing.id)]);
        await logAction("activity_hadir", Number(existing.id), "EDIT", userId);
      }
    } else if (sys) {
      const r = await exec(
        "INSERT INTO activity_hadir (activity, people, status, fees_rm, pay_ref, pay_method, reg_user) VALUES (?, ?, 'HADIR', 0.00, '', '', ?)",
        [activityId, userId, userId]
      );
      await logAction("activity_hadir", Number(r.insertId), "ADD", userId);
    } else {
      const r = await exec(
        "INSERT INTO activity_hadir (activity, people, fees_rm, pay_ref, pay_method, reg_user) VALUES (?, ?, 0.00, ?, '', ?)",
        [activityId, userId, "", userId]
      );
      await logAction("activity_hadir", Number(r.insertId), "ADD", userId);
    }
    return ok({ ok: true, attended: true, already, hadir: await hadirCount(activityId) });
  }

  if (method === "POST" && p === "/activity/attendance/record") {
    const data = ctx.body || {};
    const actor = await managementUser(Number(data.user || 0));
    const activityId = Number(data.activity || 0);
    const peopleId = Number(data.people || 0);
    const methodCode = ({ CASH: "CASH", FPX: "FPX", TRANSFER: "TRANSFER", Tunai: "CASH", "Pindahan Bank": "TRANSFER", "DuitNow/QR": "FPX", "Lain-lain": "TRANSFER" } as Record<string, string>)[String(data.method || "").trim()] || "";
    const amountRaw = String(data.amount ?? "").trim();
    const row = await q1("SELECT id, locality FROM activity WHERE id = ? AND status <> 'DELETED' LIMIT 1", [activityId]);
    if (!row) fail("Aktiviti tidak ditemui.", 404);
    const scope = await activityScopeIds(actor, ctx.scope);
    if (scope !== null && !scope.includes(Number(row.locality))) fail("Aktiviti tidak ditemui.", 404);
    const person = await userById(peopleId);
    if (!person) fail("Ahli tidak ditemui.", 422);
    if (person.status !== "ACTIVE") fail("Kehadiran hanya boleh direkod untuk ahli aktif.", 422);
    const errors: Record<string, string> = {};
    if (!ACTIVITY_PAY_METHODS.includes(methodCode)) errors.method = "Pilih kaedah bayaran.";
    if (!/^-?\d+(\.\d+)?$/.test(amountRaw) || Number(amountRaw) < 0) errors.amount = "Masukkan jumlah yang sah.";
    if (Object.keys(errors).length) failPayload(422, { error: "Sila semak maklumat kehadiran.", errors });
    const sys = await hadirStatusSupported();
    const existing = await q1(
      `SELECT id${sys ? ", status" : ""} FROM activity_hadir WHERE activity = ? AND people = ? LIMIT 1`,
      [activityId, peopleId]
    );
    const amount = Number(amountRaw).toFixed(2);
    if (existing) {
      if (sys && String(existing.status || "") !== "HADIR") {
        await exec(
          "UPDATE activity_hadir SET status = 'HADIR', excuse = NULL, fees_rm = ?, pay_ref = '', pay_method = ?, reg_user = ? WHERE id = ?",
          [amount, methodCode, Number(actor.id), Number(existing.id)]
        );
        await logAction("activity_hadir", Number(existing.id), "EDIT", Number(actor.id));
      } else {
        fail("Ahli ini telah direkod hadir untuk aktiviti ini.", 422);
      }
    } else if (sys) {
      const r = await exec(
        "INSERT INTO activity_hadir (activity, people, status, fees_rm, pay_ref, pay_method, reg_user) VALUES (?, ?, 'HADIR', ?, '', ?, ?)",
        [activityId, peopleId, amount, methodCode, Number(actor.id)]
      );
      await logAction("activity_hadir", Number(r.insertId), "ADD", Number(actor.id));
    } else {
      const r = await exec(
        "INSERT INTO activity_hadir (activity, people, fees_rm, pay_ref, pay_method, reg_user) VALUES (?, ?, ?, ?, ?, ?)",
        [activityId, peopleId, amount, "", methodCode, Number(actor.id)]
      );
      await logAction("activity_hadir", Number(r.insertId), "ADD", Number(actor.id));
    }
    return ok({ ok: true, hadir: await hadirCount(activityId) });
  }

  if (method === "POST" && p === "/activity/attendance/status") {
    const data = ctx.body || {};
    const actor = await managementUser(Number(data.user || 0));
    if (!(await hadirStatusSupported())) fail("Status kehadiran tidak disokong.", 422);
    const activityId = Number(data.activity || 0);
    const hadirId = Number(data.id || 0);
    const status = String(data.status ?? "").trim().toUpperCase();
    let excuse = String(data.excuse ?? "").trim();
    if (excuse.length > 500) excuse = excuse.slice(0, 500);
    const errors: Record<string, string> = {};
    if (!ACTIVITY_ATTEND_STATUSES.includes(status)) errors.status = "Pilih status kehadiran.";
    const row = await q1(
      "SELECT h.id FROM activity_hadir h JOIN activity a ON a.id = h.activity WHERE h.id = ? AND h.activity = ? AND a.status <> 'DELETED' LIMIT 1",
      [hadirId, activityId]
    );
    if (!row) fail("Rekod kehadiran tidak ditemui.", 404);
    const act = await q1("SELECT locality FROM activity WHERE id = ? AND status <> 'DELETED' LIMIT 1", [activityId]);
    const scope = await activityScopeIds(actor, ctx.scope);
    if (scope !== null && !scope.includes(Number(act?.locality || 0))) fail("Rekod kehadiran tidak ditemui.", 404);
    if (Object.keys(errors).length) failPayload(422, { error: "Sila semak status kehadiran.", errors });
    await exec("UPDATE activity_hadir SET status = ?, excuse = ? WHERE id = ?", [status, excuse === "" ? null : excuse, hadirId]);
    await logAction("activity_hadir", hadirId, "EDIT", Number(actor.id));
    return ok({ ok: true, hadir: await hadirCount(activityId) });
  }

  if (method === "POST" && p === "/activity/agenda/save") {
    const data = ctx.body || {};
    const actor = await managementUser(Number(data.user || 0));
    if (!(await agendaSupported())) fail("Agenda tidak disokong.", 422);
    const agendaId = Number(data.id || 0);
    const row = await q1(
      `SELECT aa.id, aa.activity, aa.agenda, a.locality, a.type, ag.wajib_cadang_sokong
       FROM activity_agenda aa JOIN agenda ag ON ag.id = aa.agenda JOIN activity a ON a.id = aa.activity
       WHERE aa.id = ? AND a.status <> 'DELETED' LIMIT 1`,
      [agendaId]
    );
    if (!row) fail("Agenda tidak ditemui.", 404);
    const scope = await activityScopeIds(actor, ctx.scope);
    if (scope !== null && !scope.includes(Number(row.locality))) fail("Agenda tidak ditemui.", 404);
    let result = String(data.result ?? "").trim();
    if (result.length > 5000) result = result.slice(0, 5000);
    const pencadang = Math.max(0, Number(data.pencadang || 0));
    const penyokong = Math.max(0, Number(data.penyokong || 0));
    const errors: Record<string, string> = {};
    for (const [field, personId] of [["pencadang", pencadang], ["penyokong", penyokong]] as const) {
      if (personId <= 0) continue;
      const person = await userById(personId);
      if (!person || String(person.status) !== "ACTIVE") errors[field] = "Pilih ahli aktif.";
    }
    if (String(row.wajib_cadang_sokong || "").toUpperCase() === "YES") {
      if (pencadang <= 0) errors.pencadang = "Pilih pencadang.";
      if (penyokong <= 0) errors.penyokong = "Pilih penyokong.";
      if (pencadang > 0 && pencadang === penyokong) errors.penyokong = "Pencadang dan penyokong mesti berlainan.";
    }
    if (Object.keys(errors).length) failPayload(422, { error: "Sila semak maklumat agenda.", errors });
    await exec("UPDATE activity_agenda SET result = ?, pencadang = ?, penyokong = ? WHERE id = ?", [result, pencadang, penyokong, agendaId]);
    await logAction("activity_agenda", agendaId, "EDIT", Number(actor.id));
    return ok({ ok: true, agendas: await agendasPayload(Number(row.activity), Number(row.type)) });
  }

  if (method === "POST" && p === "/activity/perwakilan/add") {
    const data = ctx.body || {};
    const actor = await managementUser(Number(data.user || 0));
    if (!(await perwakilanSupported())) fail("Perwakilan tidak disokong.", 422);
    const agendaId = Number(data.agenda || 0);
    const peopleId = Number(data.people || 0);
    const wajibExpr = (await hasColumn("agenda", "wajib_perwakilan")) ? "ag.wajib_perwakilan" : "NULL AS wajib_perwakilan";
    const row = await q1(
      `SELECT aa.id, aa.activity, a.locality, a.type, ${wajibExpr}
       FROM activity_agenda aa JOIN agenda ag ON ag.id = aa.agenda JOIN activity a ON a.id = aa.activity
       WHERE aa.id = ? AND a.status <> 'DELETED' LIMIT 1`,
      [agendaId]
    );
    if (!row) fail("Agenda tidak ditemui.", 404);
    const scope = await activityScopeIds(actor, ctx.scope);
    if (scope !== null && !scope.includes(Number(row.locality))) fail("Agenda tidak ditemui.", 404);
    const qty = agendaWajibPerwakilan(row.wajib_perwakilan);
    if (qty === null) fail("Agenda ini tidak memerlukan perwakilan.", 422);
    if ((await typeGroup(Number(row.type))) !== "MESYUARAT") fail("Perwakilan hanya untuk mesyuarat.", 422);
    const person = await userById(peopleId);
    if (!person) fail("Ahli tidak ditemui.", 422);
    if (String(person.status) !== "ACTIVE") fail("Perwakilan mesti ahli yang aktif.", 422);
    const member = await q1(
      `SELECT 1 AS x FROM lokaliti_people lp WHERE lp.lokaliti = ? AND lp.user = ? AND ${membershipCurrentSql("lp")} LIMIT 1`,
      [Number(row.locality), peopleId]
    );
    if (!member) fail("Pilih ahli pertubuhan ini.", 422);
    const peopleCol = await peopleColumn();
    const dup = await q1(`SELECT id FROM activity_perwakilan WHERE activity_agenda = ? AND \`${peopleCol}\` = ? LIMIT 1`, [agendaId, peopleId]);
    if (dup) fail("Ahli ini telah dipilih sebagai perwakilan untuk agenda ini.", 422);
    const count = Number((await q1("SELECT COUNT(*) AS c FROM activity_perwakilan WHERE activity_agenda = ?", [agendaId]))?.c || 0);
    if (count >= qty) fail(`Kuota perwakilan (${qty} orang) telah penuh.`, 422);
    const activityId = Number(row.activity);
    const repId = await insertPerwakilan(agendaId, Number(row.locality), peopleId, Number(actor.id));
    await logAction("activity_perwakilan", repId, "ADD", Number(actor.id));
    await addMaybe(activityId, peopleId, Number(actor.id));
    return ok({ ok: true, agendas: await agendasPayload(activityId, Number(row.type)) });
  }

  if (method === "POST" && p === "/activity/agenda/perwakilan/save") {
    const data = ctx.body || {};
    const actor = await managementUser(Number(data.user || 0));
    if (!(await perwakilanSupported())) fail("Perwakilan tidak disokong.", 422);
    const agendaId = Number(data.agenda || 0);
    const wajibExpr = (await hasColumn("agenda", "wajib_perwakilan")) ? "ag.wajib_perwakilan" : "NULL AS wajib_perwakilan";
    const row = await q1(
      `SELECT aa.id, aa.activity, a.locality, a.type, ${wajibExpr}
       FROM activity_agenda aa JOIN agenda ag ON ag.id = aa.agenda JOIN activity a ON a.id = aa.activity
       WHERE aa.id = ? AND a.status <> 'DELETED' LIMIT 1`,
      [agendaId]
    );
    if (!row) fail("Agenda tidak ditemui.", 404);
    const scope = await activityScopeIds(actor, ctx.scope);
    if (scope !== null && !scope.includes(Number(row.locality))) fail("Agenda tidak ditemui.", 404);
    const qty = agendaWajibPerwakilan(row.wajib_perwakilan);
    if (qty === null) fail("Agenda ini tidak memerlukan perwakilan.", 422);
    if ((await typeGroup(Number(row.type))) !== "MESYUARAT") fail("Perwakilan hanya untuk mesyuarat.", 422);
    const raw = Array.isArray(data.people) ? data.people : [data.people];
    const seen = new Set<number>();
    for (const v of raw) {
      const pid = Number(v || 0);
      if (pid > 0) seen.add(pid);
    }
    const peopleIds = [...seen];
    if (peopleIds.length !== qty) {
      const message = `Pilih tepat ${qty} ahli sebagai perwakilan.`;
      failPayload(422, { error: message, errors: { people: message } });
    }
    for (const peopleId of peopleIds) {
      const person = await userById(peopleId);
      if (!person || String(person.status) !== "ACTIVE") {
        const message = "Pilih ahli aktif sebagai perwakilan.";
        failPayload(422, { error: message, errors: { people: message } });
      }
      const member = await q1(
        `SELECT 1 AS x FROM lokaliti_people lp WHERE lp.lokaliti = ? AND lp.user = ? AND ${membershipCurrentSql("lp")} LIMIT 1`,
        [Number(row.locality), peopleId]
      );
      if (!member) {
        const message = "Perwakilan mesti ahli pertubuhan ini.";
        failPayload(422, { error: message, errors: { people: message } });
      }
    }
    const activityId = Number(row.activity);
    await exec("DELETE FROM activity_perwakilan WHERE activity_agenda = ?", [agendaId]);
    for (const peopleId of peopleIds) {
      const repId = await insertPerwakilan(agendaId, Number(row.locality), peopleId, Number(actor.id));
      await logAction("activity_perwakilan", repId, "ADD", Number(actor.id));
      await addMaybe(activityId, peopleId, Number(actor.id));
    }
    return ok({ ok: true, agendas: await agendasPayload(activityId, Number(row.type)) });
  }

  if (method === "POST" && p === "/activity/perwakilan/delete") {
    const data = ctx.body || {};
    const actor = await managementUser(Number(data.user || 0));
    if (!(await perwakilanSupported())) fail("Perwakilan tidak disokong.", 422);
    const id = Number(data.id || 0);
    const row = await q1(
      `SELECT ap.id, aa.activity, a.locality, a.type FROM activity_perwakilan ap
       JOIN activity_agenda aa ON aa.id = ap.activity_agenda JOIN activity a ON a.id = aa.activity
       WHERE ap.id = ? AND a.status <> 'DELETED' LIMIT 1`,
      [id]
    );
    if (!row) fail("Rekod perwakilan tidak ditemui.", 404);
    const scope = await activityScopeIds(actor, ctx.scope);
    if (scope !== null && !scope.includes(Number(row.locality))) fail("Rekod perwakilan tidak ditemui.", 404);
    await exec("DELETE FROM activity_perwakilan WHERE id = ?", [id]);
    await logAction("activity_perwakilan", id, "DELETE", Number(actor.id));
    return ok({ ok: true, agendas: await agendasPayload(Number(row.activity), Number(row.type)) });
  }

  if (method === "GET" && p === "/activity/agenda/templates") {
    const typeId = Number(ctx.query.get("type") || 0);
    const localityId = Number(ctx.query.get("locality") || 0);
    if (localityId > 0) {
      const lok = await q1("SELECT id FROM lokaliti WHERE id = ? LIMIT 1", [localityId]);
      if (!lok) fail("Pertubuhan tidak ditemui.", 422);
      const scope = await activityScopeIds(ctx.auth, ctx.scope);
      if (scope !== null && !scope.includes(localityId)) fail("Pertubuhan tidak ditemui.", 404);
    }
    return ok({ agendas: await templatesPayload(typeId, localityId) });
  }

  if (method === "GET" && p === "/activity/meeting/perwakilan/candidates") {
    if (!(await meetingsRepsSupported())) fail("Perwakilan tidak disokong.", 422);
    const activityId = Number(ctx.query.get("activity") || 0);
    let localityId = Number(ctx.query.get("locality") || 0);
    if (activityId > 0) {
      const row = await q1("SELECT id, locality, type FROM activity WHERE id = ? AND status <> 'DELETED' LIMIT 1", [activityId]);
      if (!row) fail("Aktiviti tidak ditemui.", 404);
      if ((await typeGroup(Number(row.type))) !== "MESYUARAT") fail("Perwakilan hanya untuk mesyuarat.", 422);
      localityId = Number(row.locality);
    } else {
      if (localityId <= 0) fail("Aktiviti tidak ditemui.", 404);
      const lok = await q1("SELECT id FROM lokaliti WHERE id = ? LIMIT 1", [localityId]);
      if (!lok) fail("Pertubuhan tidak ditemui.", 422);
    }
    const scope = await activityScopeIds(ctx.auth, ctx.scope);
    if (scope !== null && !scope.includes(localityId)) fail("Aktiviti tidak ditemui.", 404);
    const excludeMeeting = String(ctx.query.get("for") || "").trim().toLowerCase() !== "agenda";
    return ok({
      candidates: await candidatesPayload(activityId, localityId, String(ctx.query.get("q") || ""), excludeMeeting),
    });
  }

  if (method === "POST" && p === "/activity/meeting/perwakilan/delete") {
    const data = ctx.body || {};
    const actor = ctx.auth;
    if (!(await meetingsRepsSupported())) fail("Perwakilan tidak disokong.", 422);
    const id = Number(data.id || 0);
    const peopleCol = await peopleColumn();
    const row = await q1(
      `SELECT ap.id, aa.activity, ap.\`${peopleCol}\` AS people, a.locality, a.reg_user
       FROM activity_perwakilan ap JOIN activity_agenda aa ON aa.id = ap.activity_agenda
       JOIN activity a ON a.id = aa.activity
       WHERE ap.id = ? AND a.status <> 'DELETED' LIMIT 1`,
      [id]
    );
    if (!row) fail("Rekod perwakilan tidak ditemui.", 404);
    const scope = await activityScopeIds(actor, ctx.scope);
    if (scope !== null && !scope.includes(Number(row.locality))) fail("Rekod perwakilan tidak ditemui.", 404);
    if (!actorCanManage(actor, Number(row.reg_user || 0))) fail("Hanya pencipta atau pengurusan boleh mengurus perwakilan.", 403);
    const activityId = Number(row.activity);
    const peopleId = Number(row.people);
    await exec(
      `DELETE ap FROM activity_perwakilan ap JOIN activity_agenda aa ON aa.id = ap.activity_agenda WHERE aa.activity = ? AND ap.\`${peopleCol}\` = ?`,
      [activityId, peopleId]
    );
    if (await hadirStatusSupported()) {
      await exec("DELETE FROM activity_hadir WHERE activity = ? AND people = ? AND status = 'MAYBE'", [activityId, peopleId]);
    }
    await logAction("activity_perwakilan", id, "DELETE", Number(actor?.id || 0));
    return ok({ ok: true, perwakilan: await meetingRepsPayload(activityId) });
  }

  if (method === "POST" && p === "/activity/document/upload") {
    const data = ctx.body || {};
    const actor = ctx.auth;
    if (!(await attachmentSupported())) fail("Lampiran dokumen tidak disokong.", 422);
    const activityId = Number(data.activity || 0);
    const row = await q1("SELECT id, locality, type, reg_user FROM activity WHERE id = ? AND status <> 'DELETED' LIMIT 1", [activityId]);
    if (!row) fail("Aktiviti tidak ditemui.", 404);
    if ((await typeGroup(Number(row.type))) !== "MESYUARAT") fail("Lampiran dokumen hanya untuk mesyuarat.", 422);
    const scope = await activityScopeIds(actor, ctx.scope);
    if (scope !== null && !scope.includes(Number(row.locality))) fail("Aktiviti tidak ditemui.", 404);
    if (!actorCanManage(actor, Number(row.reg_user || 0))) fail("Hanya pencipta atau pengurusan boleh memuat naik lampiran.", 403);
    let name = String(data.name ?? "").replace(/[\x00-\x1F\x7F]/g, "").trim().slice(0, 200);
    let raw = String(data.data ?? "").trim();
    const m = raw.match(/^data:[^,;]+(?:;[^,;]+)*;base64,/i);
    if (m) raw = raw.slice(m[0].length);
    let bytes: Buffer;
    try {
      bytes = Buffer.from(raw.replace(/\s+/g, ""), "base64");
    } catch {
      fail("Fail tidak sah (maksimum 8MB).", 422);
    }
    if (!bytes!.length || bytes!.length > 8 * 1024 * 1024) fail("Fail tidak sah (maksimum 8MB).", 422);
    const ext = name.includes(".") ? name.split(".").pop()!.toLowerCase() : "";
    const docMimes: Record<string, string> = {
      pdf: "application/pdf", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp",
      doc: "application/msword", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      xls: "application/vnd.ms-excel", xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      ppt: "application/vnd.ms-powerpoint", pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
      csv: "text/csv", txt: "text/plain",
    };
    if (!ext || !docMimes[ext]) fail("Format fail tidak dibenarkan.", 422);
    if (!name) name = `Lampiran.${ext}`;
    const file = await saveUpload("activity_doc", "doc", ext, bytes!);
    const r = await exec(
      "INSERT INTO attachment (table_name, table_id, user, file, mime, size) VALUES ('activity', ?, ?, ?, ?, ?)",
      [activityId, Number(actor.id), file, docMimes[ext], bytes!.length]
    );
    await logAction("attachment", Number(r.insertId), "ADD", Number(actor.id));
    return ok({ ok: true, documents: await activityDocumentsPayload(activityId) });
  }

  if (method === "POST" && p === "/activity/document/delete") {
    const data = ctx.body || {};
    const actor = ctx.auth;
    if (!(await attachmentSupported())) fail("Lampiran dokumen tidak disokong.", 422);
    const id = Number(data.id || 0);
    const row = await q1(
      `SELECT att.id, att.table_id AS activity, att.file, a.locality, a.reg_user
       FROM attachment att JOIN activity a ON a.id = att.table_id
       WHERE att.id = ? AND att.table_name = 'activity' AND a.status <> 'DELETED' LIMIT 1`,
      [id]
    );
    if (!row) fail("Lampiran tidak ditemui.", 404);
    const scope = await activityScopeIds(actor, ctx.scope);
    if (scope !== null && !scope.includes(Number(row.locality))) fail("Lampiran tidak ditemui.", 404);
    if (!actorCanManage(actor, Number(row.reg_user || 0))) fail("Hanya pencipta atau pengurusan boleh memadam lampiran.", 403);
    await exec("DELETE FROM attachment WHERE id = ? AND table_name = 'activity'", [id]);
    const file = String(row.file || "");
    if (/^doc_[a-f0-9]{12}\.[a-z0-9]{1,8}$/.test(file)) {
      try {
        await deleteUpload("activity_doc", file);
      } catch {}
    }
    await logAction("attachment", id, "DELETE", Number(actor.id));
    return ok({ ok: true, documents: await activityDocumentsPayload(Number(row.activity)) });
  }

  if (method === "POST" && p === "/activity/banner") {
    await managementUser(Number(ctx.auth?.id || 0));
    const data = ctx.body || {};
    const userId = Number(data.user || 0);
    if (!(await userById(userId))) fail("Akaun tidak ditemui.", 404);
    let raw = String(data.data ?? "").trim();
    let mime = "";
    const m = raw.match(/^data:(image\/(?:jpeg|png|webp));base64,/);
    if (m) {
      mime = m[1];
      raw = raw.slice(m[0].length);
    }
    let bytes: Buffer;
    try {
      bytes = Buffer.from(raw, "base64");
    } catch {
      fail("Imej sepanduk tidak sah (maksimum 3MB).", 422);
    }
    if (!bytes!.length || bytes!.length < 500 || bytes!.length > 3 * 1024 * 1024) fail("Imej sepanduk tidak sah (maksimum 3MB).", 422);
    const valid: Record<string, [string, number[]]> = {
      "image/jpeg": ["jpg", [0xff, 0xd8, 0xff]],
      "image/png": ["png", [0x89, 0x50, 0x4e, 0x47]],
      "image/webp": ["webp", [0x52, 0x49, 0x46, 0x46]],
    };
    const spec = valid[mime];
    if (!spec || !spec[1].every((b, i) => bytes![i] === b) || (mime === "image/webp" && bytes!.toString("ascii", 8, 12) !== "WEBP")) {
      fail("Format imej mesti JPG, PNG atau WEBP.", 422);
    }
    const photo = await saveUpload("activity", "act", spec[0], bytes!);
    return ok({ photo });
  }

  return null;
}
