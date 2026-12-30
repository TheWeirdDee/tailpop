import { readFile, writeFile } from "node:fs/promises";
import { put } from "@vercel/blob";

/** Only files this app stored are ever fetched, so a pasted address can't point the server elsewhere. */
export function trusted(url: string): URL {
  const u = new URL(url);
  const store = process.env.BLOB_READ_WRITE_TOKEN?.split("_")[3]?.toLowerCase();
  if (u.protocol !== "https:" || !store || u.hostname !== `${store}.public.blob.vercel-storage.com`)
    throw new Error("That file isn't in Tailpop's storage");
  return u;
}

export async function store(path: string, body: Buffer, contentType: string): Promise<string> {
  const saved = await put(path, body, { access: "public", contentType, addRandomSuffix: true, cacheControlMaxAge: 31_536_000 });
  return saved.url;
}

export async function fetchStored(url: string, maxBytes = 30_000_000): Promise<Buffer> {
  const r = await fetch(trusted(url), { signal: AbortSignal.timeout(20_000) });
  if (!r.ok) throw new Error(`Stored file answered ${r.status}`);
  const bytes = Buffer.from(await r.arrayBuffer());
  if (bytes.length > maxBytes) throw new Error("The stored file is too large");
  return bytes;
}

export async function download(url: string, to: string) {
  await writeFile(to, await fetchStored(url));
  return to;
}

export const upload = async (path: string, file: string, contentType: string) =>
  store(path, await readFile(file), contentType);
