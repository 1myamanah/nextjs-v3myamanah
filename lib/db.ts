import { Pool, PoolClient, types } from "pg";
import { Connector, AuthTypes, IpAddressTypes } from "@google-cloud/cloud-sql-connector";

// Match mysql2's dateStrings/decimalNumbers behaviour so existing payloads stay identical.
types.setTypeParser(20, (v) => Number(v));
types.setTypeParser(1700, (v) => Number(v));
types.setTypeParser(1114, (v) => v);
types.setTypeParser(1184, (v) => String(v).replace(/[+-]\d{2}(:\d{2})?$/, "").trim());
types.setTypeParser(1082, (v) => v);
types.setTypeParser(1083, (v) => v);

declare global {
  // eslint-disable-next-line no-var
  var __myamanahPgPool: Promise<Pool> | undefined;
}

const INSTANCE = process.env.CLOUD_SQL_CONNECTION_NAME || "v3myamanah:us-east4:v3myamanah-instance";
const DB_NAME = process.env.CLOUD_SQL_DB || "v3myamanah-database";
const DB_USER = process.env.CLOUD_SQL_IAM_USER || process.env.MYAMANAH_DB_USER || "1myamanah@gmail.com";

async function makePool(): Promise<Pool> {
  let auth: any;
  const token = (process.env.CLOUD_SQL_ACCESS_TOKEN || "").trim();
  if (token) {
    const { OAuth2Client } = await import("google-auth-library");
    const oauth = new OAuth2Client();
    oauth.setCredentials({ access_token: token, expiry_date: Date.now() + 45 * 60 * 1000 });
    auth = oauth;
  }
  const connector = new Connector(auth ? { auth } : {});
  const clientOpts = await connector.getOptions({
    instanceConnectionName: INSTANCE,
    authType: AuthTypes.IAM,
    ipType: IpAddressTypes.PUBLIC,
  });
  const pool = new Pool({
    ...clientOpts,
    user: DB_USER,
    database: DB_NAME,
    max: 5,
    idleTimeoutMillis: 60_000,
    options: "-c timezone=UTC",
  });
  pool.on("error", (e) => console.error("[db] pool error", e.message));
  return pool;
}

export async function db(): Promise<Pool> {
  if (!global.__myamanahPgPool) global.__myamanahPgPool = makePool();
  return global.__myamanahPgPool;
}

const FORMAT_TOKENS: Record<string, string> = {
  Y: "YYYY", y: "YY", m: "MM", c: "FMMM", d: "DD", e: "FMDD", H: "HH24",
  h: "HH12", I: "HH12", i: "MI", s: "SS", S: "SS", p: "AM", M: "FMMonth",
  b: "Mon", W: "FMDay", a: "Dy", j: "DDD",
};

function mysqlFmtToPg(fmt: string): string {
  let out = "";
  for (let i = 0; i < fmt.length; i++) {
    const ch = fmt[i];
    if (ch !== "%" || i + 1 >= fmt.length) {
      out += ch;
      continue;
    }
    const tok = fmt[++i];
    if (tok === "%") out += "%";
    else out += FORMAT_TOKENS[tok] ?? tok;
  }
  return out;
}

function findParenClose(s: string, open: number): number {
  let depth = 0;
  let i = open;
  let quote: string | null = null;
  while (i < s.length) {
    const ch = s[i];
    if (quote) {
      if (ch === quote) {
        if (s[i + 1] === quote) i++;
        else quote = null;
      }
    } else if (ch === "'" || ch === '"') quote = ch;
    else if (ch === "(") depth++;
    else if (ch === ")") {
      depth--;
      if (depth === 0) return i;
    }
    i++;
  }
  return -1;
}

function splitTopLevel(s: string, sep: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let quote: string | null = null;
  let start = 0;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (quote) {
      if (ch === quote) {
        if (s[i + 1] === quote) i++;
        else quote = null;
      }
      continue;
    }
    if (ch === "'" || ch === '"') quote = ch;
    else if (ch === "(") depth++;
    else if (ch === ")") depth--;
    else if (ch === sep && depth === 0) {
      parts.push(s.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(s.slice(start));
  return parts;
}

function rewriteDateFormat(sql: string): string {
  let out = "";
  let i = 0;
  const lower = sql.toLowerCase();
  while (i < sql.length) {
    const at = lower.indexOf("date_format", i);
    if (at < 0) {
      out += sql.slice(i);
      break;
    }
    let open = at + "date_format".length;
    while (open < sql.length && /\s/.test(sql[open])) open++;
    if (sql[open] !== "(") {
      out += sql.slice(i, open);
      i = open;
      continue;
    }
    const close = findParenClose(sql, open);
    if (close < 0) {
      out += sql.slice(i);
      break;
    }
    const inner = sql.slice(open + 1, close);
    const args = splitTopLevel(inner, ",");
    if (args.length < 2 || !/^\s*'/.test(args[1])) {
      out += sql.slice(i, close + 1);
      i = close + 1;
      continue;
    }
    const expr = args[0].trim();
    const fmt = args.slice(1).join(",").trim().replace(/^'|'$/g, "").replace(/''/g, "'");
    out += sql.slice(i, at) + `to_char(${expr}, '${mysqlFmtToPg(fmt).replace(/'/g, "''")}')`;
    i = close + 1;
  }
  return out;
}

function convertParams(sql: string): string {
  let out = "";
  let n = 0;
  let i = 0;
  while (i < sql.length) {
    const ch = sql[i];
    if (ch === "'") {
      let j = i + 1;
      while (j < sql.length) {
        if (sql[j] === "'") {
          if (sql[j + 1] === "'") j += 2;
          else break;
        } else j++;
      }
      out += sql.slice(i, j + 1);
      i = j + 1;
      continue;
    }
    if (ch === '"') {
      let j = i + 1;
      while (j < sql.length && sql[j] !== '"') j++;
      out += sql.slice(i, j + 1);
      i = j + 1;
      continue;
    }
    if (ch === "`") {
      let j = i + 1;
      let ident = "";
      while (j < sql.length && sql[j] !== "`") {
        ident += sql[j] === '"' ? '""' : sql[j];
        j++;
      }
      out += '"' + ident + '"';
      i = j + 1;
      continue;
    }
    if (ch === "-" && sql[i + 1] === "-") {
      const nl = sql.indexOf("\n", i);
      const end = nl < 0 ? sql.length : nl;
      out += sql.slice(i, end);
      i = end;
      continue;
    }
    if (ch === "/" && sql[i + 1] === "*") {
      const end = sql.indexOf("*/", i + 2);
      const stop = end < 0 ? sql.length : end + 2;
      out += sql.slice(i, stop);
      i = stop;
      continue;
    }
    if (/[A-Za-z_]/.test(ch)) {
      let j = i + 1;
      while (j < sql.length && /[A-Za-z0-9_$]/.test(sql[j])) j++;
      const word = sql.slice(i, j);
      const prev = out.trimEnd().slice(-1);
      if (word.toLowerCase() === "user" && prev !== "." && prev !== ":") out += '"user"';
      else out += word;
      i = j;
      continue;
    }
    if (ch === "?") {
      n++;
      out += "$" + n;
      i++;
      continue;
    }
    out += ch;
    i++;
  }
  return out;
}

export function toPg(sql: string): string {
  let s = rewriteDateFormat(sql);
  s = s.replace(/\s+AND\s+([\w."]+)\s*<>\s*'0000-00-00( 00:00:00)?'/gi, "");
  s = s.replace(/([\w."]+)\s+IS\s+NULL\s+OR\s+\1\s*=\s*'0000-00-00( 00:00:00)?'/gi, "$1 IS NULL");
  s = s.replace(/NULLIF\s*\(\s*([^,()]+)\s*,\s*'0000-00-00( 00:00:00)?'\s*\)/gi, "($1)");
  s = s.replace(/'0000-00-00( 00:00:00)?'/gi, "NULL");
  s = s.replace(/\bNOW\s*\(\s*\)/gi, "(NOW() AT TIME ZONE 'Asia/Kuala_Lumpur')");
  s = s.replace(/\bCURDATE\s*\(\s*\)/gi, "((NOW() AT TIME ZONE 'Asia/Kuala_Lumpur')::date)");
  s = s.replace(/\bYEAR\s*\(([^()]+)\)/gi, "EXTRACT(YEAR FROM $1)");
  s = s.replace(/\bMONTH\s*\(([^()]+)\)/gi, "EXTRACT(MONTH FROM $1)");
  s = s.replace(/\bNOT\s+LIKE\b/gi, "NOT ILIKE").replace(/\bLIKE\b/gi, "ILIKE");
  s = convertParams(s);
  return s;
}

type RunResult<T> = {
  rows: T[];
  insertId: number;
  affectedRows: number;
  isWrite: boolean;
  command: string;
};

async function run<T = any>(client: Pool | PoolClient, sql: string, params: any[] = []): Promise<RunResult<T>> {
  const text = toPg(sql);
  const isInsert = /^\s*insert\b/i.test(text);
  const appendReturning = isInsert && !/\breturning\b/i.test(text);
  const exec = async (finalSql: string) => client.query(finalSql, params.length ? params : undefined);
  let res;
  try {
    res = await exec(appendReturning ? text + " RETURNING id" : text);
  } catch (e: any) {
    if (appendReturning && e && e.code === "42703") res = await exec(text);
    else throw e;
  }
  const isWrite = !["SELECT", "SHOW"].includes(String(res.command).toUpperCase()) && !/^\s*(select|with\s+.*\bselect)\b/i.test(text);
  const rows = (res.rows || []) as T[];
  return {
    rows,
    insertId: isWrite && rows.length ? Number((rows[0] as any).id || 0) : 0,
    affectedRows: res.rowCount || 0,
    isWrite,
    command: String(res.command || ""),
  };
}

export async function q<T = any>(sql: string, params: any[] = []): Promise<T[]> {
  return (await run<T>(await db(), sql, params)).rows;
}

export async function q1<T = any>(sql: string, params: any[] = []): Promise<T | null> {
  const rows = await q<T>(sql, params);
  return rows.length ? rows[0] : null;
}

export async function val<T = any>(sql: string, params: any[] = []): Promise<T | null> {
  const row = await q1<Record<string, any>>(sql, params);
  if (!row) return null;
  const keys = Object.keys(row);
  return (keys.length ? (row[keys[0]] as T) : null);
}

export type WriteResult = { insertId: number; affectedRows: number };

export async function exec(sql: string, params: any[] = []): Promise<WriteResult> {
  const res = await run(await db(), sql, params);
  return { insertId: res.insertId, affectedRows: res.affectedRows };
}

export type TxConn = {
  query(sql: string, params?: any[]): Promise<[any, any]>;
};

const tableCache = new Map<string, boolean>();
const columnCache = new Map<string, Set<string>>();

export async function hasTable(table: string): Promise<boolean> {
  const key = table.toLowerCase();
  if (!tableCache.has(key)) {
    const safe = table.replace(/[^a-z0-9_]/gi, "").toLowerCase();
    const row = await q1("SELECT 1 AS ok FROM information_schema.tables WHERE table_schema = 'public' AND table_name = ? LIMIT 1", [safe]);
    tableCache.set(key, !!row);
  }
  return tableCache.get(key)!;
}

export async function tableColumns(table: string): Promise<Set<string>> {
  const key = table.toLowerCase();
  if (!columnCache.has(key)) {
    const cols = new Set<string>();
    if (await hasTable(table)) {
      const safe = table.replace(/[^a-z0-9_]/gi, "").toLowerCase();
      for (const r of await q("SELECT column_name AS name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = ?", [safe])) {
        cols.add(String(r.name).toLowerCase());
      }
    }
    columnCache.set(key, cols);
  }
  return columnCache.get(key)!;
}

export async function hasColumn(table: string, column: string): Promise<boolean> {
  return (await tableColumns(table)).has(column.toLowerCase());
}

export async function withTransaction<T>(fn: (conn: TxConn) => Promise<T>): Promise<T> {
  const client = await (await db()).connect();
  const conn: TxConn = {
    query: async (sql: string, params: any[] = []) => {
      const res = await run(client, sql, params);
      if (res.isWrite && !/^\s*select\b/i.test(sql)) return [{ insertId: res.insertId, affectedRows: res.affectedRows }, undefined];
      return [res.rows, undefined];
    },
  };
  try {
    await client.query("BEGIN");
    const result = await fn(conn);
    await client.query("COMMIT");
    return result;
  } catch (e) {
    try {
      await client.query("ROLLBACK");
    } catch {}
    throw e;
  } finally {
    client.release();
  }
}
