import { promises as fs } from "fs";
import path from "path";
import crypto from "crypto";

// Local-disk storage for dev. In Azure, replace these three functions with Blob Storage calls.
const root = path.resolve(process.env.STORAGE_DIR ?? "./storage");

function full(key: string) {
  const p = path.resolve(root, key);
  if (!p.startsWith(root + path.sep)) throw new Error("Bad storage key");
  return p;
}

export async function putFile(prefix: string, name: string, data: Buffer | Uint8Array) {
  const safe = name.replace(/[^\w.\- ]+/g, "_").slice(-120);
  const key = `${prefix}/${crypto.randomUUID()}-${safe}`;
  await fs.mkdir(path.dirname(full(key)), { recursive: true });
  await fs.writeFile(full(key), data);
  return key;
}

export async function getFile(key: string) {
  return fs.readFile(full(key));
}

export async function deleteFile(key: string) {
  await fs.rm(full(key), { force: true });
}
