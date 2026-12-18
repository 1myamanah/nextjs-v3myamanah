import fs from "fs";
import path from "path";
import { uploadsDir } from "./session";

const bucketName = (process.env.MYAMANAH_GCS_BUCKET || "").trim();
let bucketRef: any = null;

async function bucket(): Promise<any> {
  if (!bucketRef) {
    const { Storage } = await import("@google-cloud/storage");
    const token = (process.env.CLOUD_SQL_ACCESS_TOKEN || "").trim();
    let storage: any;
    if (token) {
      const { OAuth2Client } = await import("google-auth-library");
      const oauth = new OAuth2Client();
      oauth.setCredentials({ access_token: token, expiry_date: Date.now() + 45 * 60 * 1000 });
      storage = new Storage({ projectId: process.env.GOOGLE_CLOUD_PROJECT || "v3myamanah", authClient: oauth } as any);
    } else {
      storage = new Storage();
    }
    bucketRef = storage.bucket(bucketName);
  }
  return bucketRef;
}

export async function putUpload(sub: string, file: string, bytes: Buffer): Promise<void> {
  if (bucketName) {
    await (await bucket()).file(`${sub}/${file}`).save(bytes, { resumable: false });
    return;
  }
  fs.writeFileSync(path.join(uploadsDir(sub), file), bytes);
}

export async function getUpload(sub: string, file: string): Promise<Buffer | null> {
  if (bucketName) {
    try {
      const [bytes] = await (await bucket()).file(`${sub}/${file}`).download();
      return bytes as Buffer;
    } catch {
      return null;
    }
  }
  const full = path.join(uploadsDir(sub), file);
  if (!full.startsWith(uploadsDir(sub)) || !fs.existsSync(full) || !fs.statSync(full).isFile()) return null;
  return fs.readFileSync(full);
}

export async function deleteUpload(sub: string, file: string): Promise<void> {
  if (bucketName) {
    try {
      await (await bucket()).file(`${sub}/${file}`).delete();
    } catch {}
    return;
  }
  try {
    fs.unlinkSync(path.join(uploadsDir(sub), file));
  } catch {}
}

export async function getProjectLogo(file: string): Promise<Buffer | null> {
  for (const sub of ["project", ""]) {
    const bytes = await getUpload(sub, file);
    if (bytes) return bytes;
  }
  const bundled = path.join(process.cwd(), "public", "images", file);
  if (fs.existsSync(bundled) && fs.statSync(bundled).isFile()) return fs.readFileSync(bundled);
  return null;
}
