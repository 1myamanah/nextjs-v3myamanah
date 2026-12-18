import { hasColumn, hasTable, q, q1, exec } from "../db";
import { fail } from "../http";

export const ACTIVITY_STATUSES = ["WAITING", "ON PROGRESS", "DONE"];
export const ACTIVITY_MANAGEMENT_TYPES = ["ADMIN", "MANAGER", "STAFF"];
export const ACTIVITY_PAY_METHODS = ["CASH", "FPX", "TRANSFER"];
export const ACTIVITY_ATTEND_STATUSES = ["MAYBE", "HADIR", "TIDAK HADIR"];
export const FEE_PAY_METHODS = ["CASH", "FPX", "CARD", "E-WALLET"];

export interface Ctx {
  method: string;
  path: string;
  segments: string[];
  url: URL;
  query: URLSearchParams;
  body: any;
  token: string;
  auth: any | null;
  ip: string;
  scope: number;
  headers: Headers;
}

export function isManagement(user: any): boolean {
  return !!user && ACTIVITY_MANAGEMENT_TYPES.includes(String(user.type));
}

export function isAdmin(user: any): boolean {
  return !!user && String(user.type) === "ADMIN";
}

export function scopeIdFromCtx(ctx: Ctx): number {
  return Math.max(0, Number(ctx.query.get("scope") || 0) || 0);
}

export async function projectRow(): Promise<any> {
  const row = await q1(
    "SELECT id, `_live`, iso, name, version, logo, owner_logo, owner_name, owner_ref_no, owner_tel, owner_email, owner_web, owner_address FROM project ORDER BY id LIMIT 1"
  );
  return row || {};
}

export async function projectLive(): Promise<boolean> {
  const p = await projectRow();
  return String(p._live || "").toUpperCase() === "YES";
}

export function maintenanceError(project: any): string {
  const tel = String(project?.owner_tel || "").trim();
  return `Sistem sedang dalam mod naiktaraf dan down. Sila hubungi ${tel} untuk maklumat lanjut.`;
}

export async function faceSupported(): Promise<boolean> {
  return hasColumn("user", "face_registered_at");
}

export async function hasName2(): Promise<boolean> {
  return hasColumn("lokaliti", "2name");
}

export async function name2Select(alias: string, column: string): Promise<string> {
  return (await hasName2()) ? `\`${alias}\`.\`2name\` AS ${column}` : `'' AS ${column}`;
}

export function membershipCurrentSql(alias: string): string {
  return `${alias}.id = COALESCE(
    (SELECT MAX(x.id) FROM lokaliti_people x WHERE x.user = ${alias}.user AND x.status = 'ACTIVE'),
    (SELECT MAX(x.id) FROM lokaliti_people x WHERE x.user = ${alias}.user)
  )`;
}

export async function userSelect(): Promise<string> {
  const face = (await faceSupported()) ? "u.face_registered_at" : "NULL AS face_registered_at";
  const n2 = await name2Select("l", "lokaliti_name2");
  return `SELECT u.id, u.ref_no, u.name, u.email, u.tel, u.mykad, u.address, u.avatar,
                 u.type, u.status, u.state AS state_id, ${face}, u.date_reg AS date_start,
                 r.name AS role_name, l.name AS lokaliti_name, ${n2}, lt.name AS lokaliti_type
          FROM user u
          LEFT JOIN lokaliti_people lp
                 ON lp.id = COALESCE(
                      (SELECT MAX(x.id) FROM lokaliti_people x WHERE x.user = u.id AND x.status = 'ACTIVE'),
                      (SELECT MAX(x.id) FROM lokaliti_people x WHERE x.user = u.id)
                 )
          LEFT JOIN role r ON r.id = lp.role
          LEFT JOIN lokaliti l ON l.id = lp.lokaliti
          LEFT JOIN lokaliti_type lt ON lt.id = l.type`;
}

export async function userById(id: number): Promise<any | null> {
  if (!id || id <= 0) return null;
  const sel = await userSelect();
  const row = await q1(`${sel} WHERE u.id = ?`, [id]);
  return row || null;
}

export async function currentLokalitiId(userId: number): Promise<number> {
  const v = await q1<any>(
    `SELECT COALESCE(
       (SELECT lokaliti FROM lokaliti_people WHERE user = ? AND status = 'ACTIVE' ORDER BY id DESC LIMIT 1),
       (SELECT lokaliti FROM lokaliti_people WHERE user = ? ORDER BY id DESC LIMIT 1)
     ) AS id`,
    [userId, userId]
  );
  return Number(v?.id || 0);
}

let mapsCache: { parents: Record<number, number>; children: Record<number, number[]> } | null = null;

export async function lokalitiMaps() {
  if (!mapsCache) {
    const parents: Record<number, number> = {};
    const children: Record<number, number[]> = {};
    for (const r of await q("SELECT id, parent FROM lokaliti")) {
      const id = Number(r.id);
      const parent = Number(r.parent || 0);
      parents[id] = parent;
      (children[parent] ||= []).push(id);
    }
    mapsCache = { parents, children };
  }
  return mapsCache;
}

export function localitiMapsInvalidate() {
  mapsCache = null;
}

export async function lokalitiDescendantIds(root: number): Promise<number[]> {
  if (root <= 0) return [];
  const { children } = await lokalitiMaps();
  const ids: Record<number, boolean> = { [root]: true };
  const queue: number[] = [root];
  while (queue.length) {
    const node = queue.shift()!;
    for (const child of children[node] || []) {
      if (!ids[child]) {
        ids[child] = true;
        queue.push(child);
      }
    }
  }
  return Object.keys(ids).map(Number);
}

export async function lokalitiChain(nodeId: number) {
  const levels: Record<string, { id: number; name: string } | null> = {
    CAWANGAN: null,
    KAWASAN: null,
    NEGERI: null,
  };
  const seen = new Set<number>();
  let current = nodeId;
  while (current > 0 && seen.size < 6 && !seen.has(current)) {
    seen.add(current);
    const node = await q1(
      "SELECT l.id, l.name, l.parent, lt.name AS type_name FROM lokaliti l LEFT JOIN lokaliti_type lt ON lt.id = l.type WHERE l.id = ? LIMIT 1",
      [current]
    );
    if (!node) break;
    const type = String(node.type_name || "").toUpperCase();
    if (type in levels && levels[type] === null) {
      levels[type] = { id: Number(node.id), name: String(node.name) };
    }
    current = Number(node.parent || 0);
  }
  return levels;
}

export async function setiausahaRows(levels: Record<string, { id: number; name: string } | null>) {
  const rows: any[] = [];
  for (const [level, node] of Object.entries(levels)) {
    if (!node) {
      rows.push({ level, lokaliti: "", name: null, email: null, tel: null, role: null });
      continue;
    }
    const people = await q(
      `SELECT u.name, u.email, u.tel, r.name AS role_name
       FROM lokaliti_people lp
       JOIN user u ON u.id = lp.user
       JOIN role r ON r.id = lp.role
       WHERE lp.lokaliti = ? AND ${membershipCurrentSql("lp")}
             AND UPPER(r.name) LIKE '%SETIAUSAHA%'
       ORDER BY lp.id`,
      [node.id]
    );
    if (!people.length) {
      rows.push({ level, lokaliti: node.name, name: null, email: null, tel: null, role: null });
      continue;
    }
    for (const p of people) {
      rows.push({
        level,
        lokaliti: node.name,
        name: String(p.name || ""),
        email: String(p.email || ""),
        tel: String(p.tel || ""),
        role: String(p.role_name || ""),
      });
    }
  }
  return rows;
}

export async function waitingUsers(): Promise<any[]> {
  const sel = await userSelect();
  return q(`${sel} WHERE u.status = 'WAITING' ORDER BY u.name LIMIT 50`);
}

export async function roleFilled(): Promise<Record<number, number>> {
  const counts: Record<number, number> = {};
  try {
    for (const r of await q(
      `SELECT role, COUNT(*) AS c FROM (
         SELECT role, ROW_NUMBER() OVER (
             PARTITION BY user ORDER BY (status = 'ACTIVE') DESC, id DESC
         ) AS rn
         FROM lokaliti_people
       ) t WHERE rn = 1 GROUP BY role`
    )) {
      counts[Number(r.role)] = Number(r.c);
    }
  } catch {
    return {};
  }
  return counts;
}

export async function memberDemographics(scopeIds: number[] | null = null) {
  const gender: Record<string, number> = { LELAKI: 0, PEREMPUAN: 0 };
  const age: Record<string, number> = { "18-25": 0, "26-40": 0, "41-60": 0, "61+": 0 };
  let otherGender = 0;
  let otherAge = 0;
  let total = 0;
  let rows: any[] = [];
  if (scopeIds === null) {
    rows = await q("SELECT mykad FROM user WHERE type = 'AHLI' AND status = 'ACTIVE'");
  } else if (scopeIds.length) {
    const inSql = scopeIds.map(() => "?").join(",");
    rows = await q(
      `SELECT u.mykad
         FROM (SELECT user, COALESCE(MAX(CASE WHEN status = 'ACTIVE' THEN id END), MAX(id)) AS cur_id
                 FROM lokaliti_people GROUP BY user) mc
         JOIN lokaliti_people lp ON lp.id = mc.cur_id AND lp.lokaliti IN (${inSql})
         JOIN user u ON u.id = lp.user
        WHERE u.type = 'AHLI' AND u.status = 'ACTIVE'`,
      scopeIds
    );
  }
  const now = new Date();
  const todayYear = now.getFullYear();
  const todayMonth = now.getMonth() + 1;
  const todayDay = now.getDate();
  const currentYY = todayYear % 100;
  for (const row of rows) {
    total++;
    const digits = String(row.mykad || "").replace(/\D+/g, "");
    if (!digits) otherGender++;
    else {
      const last = Number(digits.slice(-1));
      if (last % 2 === 0) gender.PEREMPUAN++;
      else gender.LELAKI++;
    }
    let ageCounted = false;
    if (digits.length >= 6) {
      const yy = Number(digits.slice(0, 2));
      const mm = Number(digits.slice(2, 4));
      const dd = Number(digits.slice(4, 6));
      const year = yy <= currentYY ? 2000 + yy : 1900 + yy;
      const dt = new Date(year, mm - 1, dd);
      const valid = mm >= 1 && mm <= 12 && dd >= 1 && dt.getFullYear() === year && dt.getMonth() === mm - 1 && dt.getDate() === dd;
      if (valid) {
        let years = todayYear - year;
        if (todayMonth < mm || (todayMonth === mm && todayDay < dd)) years--;
        if (years >= 0) {
          ageCounted = true;
          if (years < 18) otherAge++;
          else if (years <= 25) age["18-25"]++;
          else if (years <= 40) age["26-40"]++;
          else if (years <= 60) age["41-60"]++;
          else age["61+"]++;
        }
      }
    }
    if (!ageCounted) otherAge++;
  }
  if (otherGender > 0) gender.LAIN = otherGender;
  if (otherAge > 0) age.LAIN = otherAge;
  return { total, gender, age };
}

export async function stats(): Promise<any> {
  const byStatus: Record<string, number> = { ACTIVE: 0, WAITING: 0, HOLD: 0, "": 0 };
  const byType: Record<string, number> = { ADMIN: 0, AHLI: 0, MANAGER: 0, STAFF: 0 };
  for (const r of await q("SELECT status, type, COUNT(*) AS c FROM user GROUP BY status, type")) {
    const count = Number(r.c);
    byStatus[String(r.status)] = (byStatus[String(r.status)] || 0) + count;
    byType[String(r.type)] = (byType[String(r.type)] || 0) + count;
  }
  const lokalitiByType: Record<string, number> = {};
  let totalLokaliti = 0;
  for (const r of await q(
    "SELECT lt.name, COUNT(*) AS c FROM lokaliti l JOIN lokaliti_type lt ON lt.id = l.type GROUP BY lt.name, l.type ORDER BY l.type"
  )) {
    lokalitiByType[String(r.name)] = Number(r.c);
    totalLokaliti += Number(r.c);
  }
  const filled = await roleFilled();
  let totalRoles = 0;
  let totalQty = 0;
  let vacant = 0;
  for (const r of await q("SELECT id, qty_vacant FROM role")) {
    totalRoles++;
    const qty = Number(r.qty_vacant);
    const used = filled[Number(r.id)] || 0;
    totalQty += qty;
    vacant += Math.max(qty - used, 0);
  }
  const year = new Date().getFullYear();
  const membersRegistered = Number((await q1("SELECT COUNT(*) AS c FROM user WHERE type = 'AHLI'"))?.c || 0);
  let activitiesThisYear = 0;
  try {
    activitiesThisYear = Number((await q1("SELECT COUNT(*) AS c FROM aktiviti WHERE YEAR(start_date) = ?", [year]))?.c || 0);
  } catch {
    activitiesThisYear = 0;
  }
  let pendingTransfer = 0;
  if (await hasColumn("lokaliti_people", "date_apply_transfer")) {
    pendingTransfer = Number(
      (
        await q1(
          "SELECT COUNT(DISTINCT user) AS c FROM lokaliti_people WHERE date_apply_transfer IS NOT NULL AND date_apply_transfer <> '0000-00-00 00:00:00'"
        )
      )?.c || 0
    );
  }
  let pendingBerhenti = 0;
  if (await hasColumn("lokaliti_people", "date_apply_berhenti")) {
    pendingBerhenti = Number(
      (
        await q1(
          "SELECT COUNT(DISTINCT user) AS c FROM lokaliti_people WHERE date_apply_berhenti IS NOT NULL AND date_apply_berhenti <> '0000-00-00 00:00:00'"
        )
      )?.c || 0
    );
  }
  const memberNew = Array(12).fill(0);
  for (const r of await q(
    "SELECT MONTH(date_reg) AS m, COUNT(*) AS c FROM user WHERE type = 'AHLI' AND YEAR(date_reg) = ? GROUP BY MONTH(date_reg)",
    [year]
  )) {
    const idx = Number(r.m) - 1;
    if (idx >= 0 && idx < 12) memberNew[idx] = Number(r.c);
  }
  let running = Number(
    (await q1("SELECT COUNT(*) AS c FROM user WHERE type = 'AHLI' AND date_reg < ?", [`${year}-01-01 00:00:00`]))?.c || 0
  );
  const memberExisting: number[] = [];
  for (let i = 0; i < 12; i++) {
    memberExisting.push(running);
    running += memberNew[i];
  }
  return {
    users: { total: Object.values(byStatus).reduce((a, b) => a + b, 0), by_status: byStatus, by_type: byType },
    lokaliti: { total: totalLokaliti, by_type: lokalitiByType },
    roles: { total: totalRoles, qty: totalQty, filled: totalQty - vacant, vacant },
    members: { registered: membersRegistered },
    pertubuhan: { total: totalLokaliti },
    aktiviti: { year, total: activitiesThisYear },
    applications: { transfer: pendingTransfer, berhenti: pendingBerhenti },
    member_report: { year, new: memberNew, existing: memberExisting },
    demographics: await memberDemographics(),
  };
}

export async function statsScoped(scopeId: number): Promise<any> {
  const ids = await lokalitiDescendantIds(scopeId);
  const totalLokalitiRows = Number((await q1("SELECT COUNT(*) AS c FROM lokaliti"))?.c || 0);
  if (ids.length && ids.length >= totalLokalitiRows) return stats();
  const year = new Date().getFullYear();
  const byStatus: Record<string, number> = { ACTIVE: 0, WAITING: 0, HOLD: 0, "": 0 };
  const byType: Record<string, number> = { ADMIN: 0, AHLI: 0, MANAGER: 0, STAFF: 0 };
  const lokalitiByType: Record<string, number> = {};
  let membersRegistered = 0;
  let activities = 0;
  let pendingTransfer = 0;
  let pendingBerhenti = 0;
  const memberNew = Array(12).fill(0);
  const memberExisting = Array(12).fill(0);
  if (ids.length) {
    const inSql = ids.map(() => "?").join(",");
    for (const r of await q(
      `SELECT u.status, u.type, COUNT(*) AS c
         FROM (SELECT user, COALESCE(MAX(CASE WHEN status = 'ACTIVE' THEN id END), MAX(id)) AS cur_id
                 FROM lokaliti_people GROUP BY user) mc
         JOIN lokaliti_people lp ON lp.id = mc.cur_id AND lp.lokaliti IN (${inSql})
         JOIN user u ON u.id = lp.user
        GROUP BY u.status, u.type`,
      ids
    )) {
      const count = Number(r.c);
      byStatus[String(r.status)] = (byStatus[String(r.status)] || 0) + count;
      byType[String(r.type)] = (byType[String(r.type)] || 0) + count;
      if (String(r.type) === "AHLI") membersRegistered += count;
    }
    for (const r of await q(
      `SELECT lt.name, COUNT(*) AS c FROM lokaliti l JOIN lokaliti_type lt ON lt.id = l.type WHERE l.id IN (${inSql}) GROUP BY lt.name`,
      ids
    )) {
      lokalitiByType[String(r.name)] = Number(r.c);
    }
    try {
      activities = Number(
        (await q1(`SELECT COUNT(*) AS c FROM aktiviti WHERE YEAR(start_date) = ? AND locality IN (${inSql})`, [year, ...ids]))?.c || 0
      );
    } catch {
      activities = 0;
    }
    for (const [key, col] of [["transfer", "date_apply_transfer"], ["berhenti", "date_apply_berhenti"]] as const) {
      if (!(await hasColumn("lokaliti_people", col))) continue;
      const count = Number(
        (
          await q1(
            `SELECT COUNT(DISTINCT lpp.user) AS c FROM lokaliti_people lpp
              WHERE lpp.${col} IS NOT NULL AND lpp.${col} <> '0000-00-00 00:00:00'
                AND EXISTS (SELECT 1 FROM lokaliti_people cur
                             WHERE cur.user = lpp.user AND cur.lokaliti IN (${inSql})
                               AND cur.id = (SELECT COALESCE(MAX(CASE WHEN x.status = 'ACTIVE' THEN x.id END), MAX(x.id)) FROM lokaliti_people x WHERE x.user = lpp.user))`,
            ids
          )
        )?.c || 0
      );
      if (key === "transfer") pendingTransfer = count;
      else pendingBerhenti = count;
    }
    const scopedUsers = `(SELECT su.type, su.date_reg
        FROM (SELECT user, COALESCE(MAX(CASE WHEN status = 'ACTIVE' THEN id END), MAX(id)) AS cur_id FROM lokaliti_people GROUP BY user) mc
        JOIN lokaliti_people lp ON lp.id = mc.cur_id AND lp.lokaliti IN (${inSql})
        JOIN user su ON su.id = lp.user) scoped_users`;
    for (const r of await q(
      `SELECT MONTH(date_reg) AS m, COUNT(*) AS c FROM ${scopedUsers} WHERE type = 'AHLI' AND YEAR(date_reg) = ? GROUP BY MONTH(date_reg)`,
      [...ids, year]
    )) {
      const idx = Number(r.m) - 1;
      if (idx >= 0 && idx < 12) memberNew[idx] = Number(r.c);
    }
    let running = Number(
      (await q1(`SELECT COUNT(*) AS c FROM ${scopedUsers} WHERE type = 'AHLI' AND date_reg < ?`, [...ids, `${year}-01-01 00:00:00`]))?.c || 0
    );
    for (let i = 0; i < 12; i++) {
      memberExisting[i] = running;
      running += memberNew[i];
    }
  }
  const totalLokaliti = Object.values(lokalitiByType).reduce((a, b) => a + b, 0);
  return {
    users: { total: Object.values(byStatus).reduce((a, b) => a + b, 0), by_status: byStatus, by_type: byType },
    lokaliti: { total: totalLokaliti, by_type: lokalitiByType },
    roles: { total: 0, qty: 0, filled: 0, vacant: 0 },
    members: { registered: membersRegistered },
    pertubuhan: { total: totalLokaliti },
    aktiviti: { year, total: activities },
    applications: { transfer: pendingTransfer, berhenti: pendingBerhenti },
    member_report: { year, new: memberNew, existing: memberExisting },
    demographics: await memberDemographics(ids),
  };
}

export async function logAction(table: string, tableId: number, action: string, userId: number): Promise<void> {
  try {
    const cols = await (await import("../db")).tableColumns("action");
    if (cols.has("date_reg") && cols.has("date_user")) {
      await exec("INSERT INTO action (table_name, table_id, action, date_reg, date_user) VALUES (?, ?, ?, NOW(), ?)", [
        table,
        tableId,
        action,
        userId,
      ]);
    } else {
      await exec("INSERT INTO action (table_name, table_id, action, reg_date, reg_user) VALUES (?, ?, ?, NOW(), ?)", [
        table,
        tableId,
        action,
        userId,
      ]);
    }
  } catch (e) {
    console.error("[myamanah-action]", e);
  }
}

export async function loginPayload(user: any, session?: string | null): Promise<any> {
  const { sessionPut } = await import("../session");
  const token = session ?? (await sessionPut({ user: Number(user.id), userType: String(user.type) }));
  return {
    user,
    project: await projectRow(),
    stats: await stats(),
    waiting: await waitingUsers(),
    session: token,
  };
}

export async function authTargetUser(ctx: Ctx, requestedId: number, allowManagement = true): Promise<any> {
  const self = ctx.auth;
  if (!self) fail("Sesi log masuk diperlukan.", 401);
  const selfId = Number(self.id);
  const targetId = requestedId > 0 ? requestedId : selfId;
  if (targetId !== selfId && !(allowManagement && isManagement(self))) {
    fail("Anda tiada kebenaran untuk mengakses rekod pengguna ini.", 403);
  }
  const target = targetId === selfId ? self : await userById(targetId);
  if (!target) fail("Akaun tidak ditemui.", 404);
  return target;
}

export async function activityScopeIds(user: any | null, scopeOverride: number): Promise<number[] | null> {
  if (scopeOverride > 0) return lokalitiDescendantIds(scopeOverride);
  if (!user) return null;
  if (ACTIVITY_MANAGEMENT_TYPES.includes(String(user.type))) return null;
  const loc = await currentLokalitiId(Number(user.id));
  if (loc <= 0) return [];
  const { parents, children } = await lokalitiMaps();
  const ids: Record<number, boolean> = { [loc]: true };
  let cur = loc;
  while ((parents[cur] || 0) > 0 && !ids[parents[cur]]) {
    ids[parents[cur]] = true;
    cur = parents[cur];
  }
  const queue = [loc];
  while (queue.length) {
    const node = queue.shift()!;
    for (const child of children[node] || []) {
      if (!ids[child]) {
        ids[child] = true;
        queue.push(child);
      }
    }
  }
  return Object.keys(ids).map(Number);
}

export async function feeManageRole(user: any): Promise<boolean> {
  if (!user) return false;
  if (isManagement(user)) return true;
  const role = String(user.role_name || "").toUpperCase();
  return role.includes("SETIAUSAHA") || role.includes("PENGERUSI") || role.includes("BENDAHARI");
}

export async function logThrow(err: unknown) {
  console.error("[api]", err);
}

export { hasTable, hasColumn, q, q1, exec };
