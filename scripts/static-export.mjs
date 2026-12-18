import { existsSync, renameSync, rmSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";

const root = process.cwd();
const apiDir = path.join(root, "app", "api");
const tempDir = path.join(root, ".api-routes-tmp");
const outDir = path.join(root, "out");
const nextBin = path.join(root, "node_modules", "next", "dist", "bin", "next");

if (!existsSync(nextBin)) {
  console.error("next tidak dijumpai. Jalankan `npm install` dahulu.");
  process.exit(1);
}
if (existsSync(tempDir)) rmSync(tempDir, { recursive: true, force: true });
if (!existsSync(apiDir)) {
  console.error("app/api tiada; pastikan projek dalam keadaan asal.");
  process.exit(1);
}

renameSync(apiDir, tempDir);
let code = 1;
try {
  if (existsSync(outDir)) rmSync(outDir, { recursive: true, force: true });
  const r = spawnSync(process.execPath, [nextBin, "build"], {
    cwd: root,
    stdio: "inherit",
    env: { ...process.env, MYAMANAH_STATIC_EXPORT: "1" },
  });
  code = r.status ?? 1;
} finally {
  if (existsSync(tempDir)) renameSync(tempDir, apiDir);
}

if (code === 0 && existsSync(outDir)) {
  console.log("Eksport statik siap di folder out/.");
}
process.exit(code);
