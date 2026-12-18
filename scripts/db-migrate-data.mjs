import mysql from "mysql2/promise";

const source = {
  host: process.env.MYAMANAH_SOURCE_DB_HOST || "127.0.0.1",
  port: Number(process.env.MYAMANAH_SOURCE_DB_PORT || 3306),
  user: process.env.MYAMANAH_SOURCE_DB_USER || "root",
  password: process.env.MYAMANAH_SOURCE_DB_PASS || "",
  database: process.env.MYAMANAH_SOURCE_DB_NAME || "v3myamanah",
};
const target = {
  host: process.env.MYAMANAH_DB_HOST || "127.0.0.1",
  port: Number(process.env.MYAMANAH_DB_PORT || 3306),
  user: process.env.MYAMANAH_DB_USER || "root",
  password: process.env.MYAMANAH_DB_PASS || "",
  database: process.env.MYAMANAH_DB_NAME || "v3myamanah",
};

if (
  target.host === source.host &&
  target.port === source.port &&
  target.database === source.database
) {
  console.error(
    `Sasaran sama dengan sumber (${source.database}). Tetapkan MYAMANAH_DB_NAME kepada pangkalan data sasaran.`
  );
  process.exit(1);
}

const opts = { dateStrings: true, decimalNumbers: true, supportBigNumbers: true, bigNumberStrings: false };
const src = await mysql.createConnection({ ...source, ...opts });
const dst = await mysql.createConnection({ ...target, ...opts });

async function columnsOf(conn, table) {
  const [rows] = await conn.query(`SHOW COLUMNS FROM \`${table}\``);
  return rows.map((r) => r.Field);
}

async function insertRows(conn, table, cols, rows) {
  if (!rows.length) return 0;
  const colSql = cols.map((c) => `\`${c}\``).join(",");
  const sql = `INSERT INTO \`${table}\` (${colSql}) VALUES ?`;
  const batch = 1000;
  for (let i = 0; i < rows.length; i += batch) {
    const chunk = rows.slice(i, i + batch).map((r) => cols.map((c) => r[c]));
    await conn.query(sql, [chunk]);
  }
  return rows.length;
}

try {
  const existing = await dst.query("SHOW TABLES");
  if (!existing[0].length) throw new Error("Jadual sasaran tiada. Jalankan `npm run db:migrate` dahulu.");

  const [[projectRow]] = await src.query("SELECT * FROM project WHERE id = 1");
  const [lokalitiTypes] = await src.query("SELECT * FROM lokaliti_type ORDER BY id");
  const [allLokaliti] = await src.query("SELECT * FROM lokaliti ORDER BY id");
  const [allFees] = await src.query("SELECT * FROM fees ORDER BY id");
  const [allRoles] = await src.query("SELECT * FROM role ORDER BY id");
  const [allAttachments] = await src.query("SELECT * FROM attachment ORDER BY id");
  const [allActivityTypes] = await src.query("SELECT * FROM activity_type ORDER BY id");
  const [users] = await src.query("SELECT * FROM user WHERE id IN (1,2,3) ORDER BY id");
  const [userFees] = await src.query("SELECT * FROM user_fees WHERE user IN (1,2,3) ORDER BY id");

  const typeId = (name) => Number(lokalitiTypes.find((t) => String(t.name).toUpperCase() === name)?.id || 0);
  const T_NASIONAL = typeId("NASIONAL");
  const T_NEGERI = typeId("NEGERI");
  const T_KAWASAN = typeId("KAWASAN");
  const T_CAWANGAN = typeId("CAWANGAN");

  const isJohorMelaka = (row) => /(^|\b)(JOHOR|MELAKA)(\b|$)/.test(String(row.name || "").toUpperCase());
  const nasional = allLokaliti.filter((r) => Number(r.type) === T_NASIONAL);
  const negeri = allLokaliti.filter((r) => Number(r.type) === T_NEGERI);
  const negeriJM = negeri.filter(isJohorMelaka);
  const negeriJMIds = new Set(negeriJM.map((r) => Number(r.id)));
  const kawasanJM = allLokaliti.filter((r) => Number(r.type) === T_KAWASAN && negeriJMIds.has(Number(r.parent)));
  const kawasanJMIds = new Set(kawasanJM.map((r) => Number(r.id)));
  const cawanganJM = allLokaliti.filter((r) => Number(r.type) === T_CAWANGAN && kawasanJMIds.has(Number(r.parent)));
  const lokalitiRows = [...nasional, ...negeri, ...kawasanJM, ...cawanganJM];
  const lokalitiIds = lokalitiRows.map((r) => Number(r.id));
  if (!nasional.length || !negeriJM.length) throw new Error("Hierarki NASIONAL/JOHOR/MELAKA tidak ditemui dalam sumber.");

  console.log(
    `Lokaliti dipilih: ${lokalitiRows.length} (NASIONAL ${nasional.length}, NEGERI ${negeri.length}, KAWASAN J/M ${kawasanJM.length}, CAWANGAN J/M ${cawanganJM.length})`
  );

  const small = [
    ["lokaliti_type", lokalitiTypes],
    ["fees", allFees],
    ["role", allRoles],
    ["attachment", allAttachments],
    ["activity_type", allActivityTypes],
    ["project", projectRow ? [projectRow] : []],
    ["user", users],
    ["user_fees", userFees],
  ];

  await dst.beginTransaction();
  await dst.query("DELETE FROM `lokaliti_people`");
  await dst.query("DELETE FROM `lokaliti`");
  await dst.query("DELETE FROM `user_fees`");
  await dst.query("DELETE FROM `user`");
  await dst.query("DELETE FROM `project`");
  await dst.query("DELETE FROM `activity_type`");
  await dst.query("DELETE FROM `attachment`");
  await dst.query("DELETE FROM `role`");
  await dst.query("DELETE FROM `fees`");
  await dst.query("DELETE FROM `lokaliti_type`");

  for (const [table, rows] of small) {
    const cols = await columnsOf(src, table);
    const n = await insertRows(dst, table, cols, rows);
    console.log(`  ${table}: ${n} baris`);
  }
  const lokalitiCols = await columnsOf(src, "lokaliti");
  const nLok = await insertRows(dst, "lokaliti", lokalitiCols, lokalitiRows);
  console.log(`  lokaliti: ${nLok} baris`);

  const lpCols = await columnsOf(src, "lokaliti_people");
  let lpCount = 0;
  const lokChunk = 50;
  for (let i = 0; i < lokalitiIds.length; i += lokChunk) {
    const ids = lokalitiIds.slice(i, i + lokChunk);
    const [rows] = await src.query("SELECT * FROM lokaliti_people WHERE lokaliti IN (?) ORDER BY id", [ids]);
    lpCount += await insertRows(dst, "lokaliti_people", lpCols, rows);
  }
  console.log(`  lokaliti_people: ${lpCount} baris`);

  await dst.commit();
  console.log(`Migrasi data selesai ke ${target.database}.`);
} catch (err) {
  try {
    await dst.rollback();
  } catch {}
  console.error("Migrasi data gagal:", err.message);
  process.exitCode = 1;
} finally {
  await src.end();
  await dst.end();
}
