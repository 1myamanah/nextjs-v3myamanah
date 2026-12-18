import fs from "fs";
import path from "path";
import mysql from "mysql2/promise";

const host = process.env.MYAMANAH_DB_HOST || "127.0.0.1";
const port = Number(process.env.MYAMANAH_DB_PORT || 3306);
const user = process.env.MYAMANAH_DB_USER || "root";
const password = process.env.MYAMANAH_DB_PASS || "";
const database = process.env.MYAMANAH_DB_NAME || "v3myamanah";

const schemaPath = path.join(process.cwd(), "database", "schema.sql");
const schema = fs.readFileSync(schemaPath, "utf8");

const root = await mysql.createConnection({ host, port, user, password, multipleStatements: true });
const dbName = database.replace(/[^A-Za-z0-9_]/g, "");
await root.query(`CREATE DATABASE IF NOT EXISTS \`${dbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci`);
await root.query(`USE \`${dbName}\``);
await root.query(schema);
const [rows] = await root.query("SHOW TABLES");
console.log(`Skema dimigrasi ke ${dbName}: ${rows.length} jadual dicipta (tanpa data).`);
await root.end();
