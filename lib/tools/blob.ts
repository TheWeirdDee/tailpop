import { readFile, writeFile } from "node:fs/promises";
import { createHmac } from "node:crypto";
import { BlobNotFoundError, head, put } from "@vercel/blob";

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

/** The same take and text always give the same path. The store's own secret goes in, so nobody else can work it out. */
const onlyPath = (place: string, key: string) =>
  `${place}-${createHmac("sha256", process.env.BLOB_READ_WRITE_TOKEN ?? "").update(`${place}:${key}`).digest("base64url").slice(0, 32)}.mp3`;

export async function storeOnce(place: string, key: string, audio: Buffer): Promise<string> {
  const saved = await put(onlyPath(place, key), audio, { access: "public", contentType: "audio/mpeg", addRandomSuffix: false, allowOverwrite: true, cacheControlMaxAge: 31_536_000 });
  return saved.url;
}

/** Asks the store itself, not its public address, because a public "not found" could be cached. */
export async function findStored(place: string, key: string): Promise<string | null> {
  try {
    return (await head(onlyPath(place, key))).url;
  } catch (error) {
    if (error instanceof BlobNotFoundError) return null;
    throw error;
  }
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
