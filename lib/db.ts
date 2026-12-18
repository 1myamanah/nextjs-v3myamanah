import mysql from "mysql2/promise";

declare global {
  // eslint-disable-next-line no-var
  var __myamanahPool: mysql.Pool | undefined;
}

export function db(): mysql.Pool {
  if (!global.__myamanahPool) {
    global.__myamanahPool = mysql.createPool({
      host: process.env.MYAMANAH_DB_HOST || "127.0.0.1",
      port: Number(process.env.MYAMANAH_DB_PORT || 3306),
      database: process.env.MYAMANAH_DB_NAME || "v3myamanah",
      user: process.env.MYAMANAH_DB_USER || "root",
      password: process.env.MYAMANAH_DB_PASS || "",
      charset: "utf8mb4",
      waitForConnections: true,
      connectionLimit: 10,
      dateStrings: true,
      decimalNumbers: true,
      supportBigNumbers: true,
      bigNumberStrings: false,
    });
  }
  return global.__myamanahPool;
}

export async function q<T = any>(sql: string, params: any[] = []): Promise<T[]> {
  const [rows] = await db().query(sql, params);
  return rows as T[];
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

export async function exec(sql: string, params: any[] = []): Promise<mysql.ResultSetHeader> {
  const [res] = await db().query(sql, params);
  return res as mysql.ResultSetHeader;
}

const tableCache = new Map<string, boolean>();
const columnCache = new Map<string, Set<string>>();

export async function hasTable(table: string): Promise<boolean> {
  const key = table.toLowerCase();
  if (!tableCache.has(key)) {
    const safe = table.replace(/[^a-z0-9_]/gi, "");
    const row = await q1(`SHOW TABLES LIKE '${safe}'`);
    tableCache.set(key, !!row);
  }
  return tableCache.get(key)!;
}

export async function tableColumns(table: string): Promise<Set<string>> {
  const key = table.toLowerCase();
  if (!columnCache.has(key)) {
    const cols = new Set<string>();
    if (await hasTable(table)) {
      const safe = table.replace(/[^a-z0-9_]/gi, "");
      for (const r of await q(`SHOW COLUMNS FROM \`${safe}\``)) {
        cols.add(String(r.Field).toLowerCase());
      }
    }
    columnCache.set(key, cols);
  }
  return columnCache.get(key)!;
}

export async function hasColumn(table: string, column: string): Promise<boolean> {
  return (await tableColumns(table)).has(column.toLowerCase());
}

export async function withTransaction<T>(fn: (conn: mysql.PoolConnection) => Promise<T>): Promise<T> {
  const conn = await db().getConnection();
  try {
    await conn.beginTransaction();
    const result = await fn(conn);
    await conn.commit();
    return result;
  } catch (e) {
    try {
      await conn.rollback();
    } catch {}
    throw e;
  } finally {
    conn.release();
  }
}
