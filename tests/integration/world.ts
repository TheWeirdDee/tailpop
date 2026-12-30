import { createHash } from "node:crypto";
import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import ffmpegPath from "ffmpeg-static";
import { Pool, type PoolClient } from "pg";
import { afterAll, beforeEach, inject, vi } from "vitest";

const exec = promisify(execFile);
const digest = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");
const storeHost = "https://teststore.public.blob.vercel-storage.com";

/** The one browser the routes see. Tests change its cookies and address. */
const browser = vi.hoisted(() => ({ cookies: new Map<string, string>(), ip: "203.0.113.1" }));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (browser.cookies.has(name) ? { name, value: browser.cookies.get(name) } : undefined),
    set: (name: string, value: string) => void browser.cookies.set(name, value),
  }),
  headers: async () => new Headers({ "x-forwarded-for": browser.ip }),
}));

export const world = {
  browser,
  /** What the voice really says when it is given a text. Tests swap this to plant a mistake. */
  say: (text: string): string => text,
  /** Gemini waits for this before it answers, so a test can keep runs going. */
  hold: Promise.resolve(),
  /** Gemini's stand-in as a translator: the first draft, the shorter one, and what a text means in English. */
  draft: "",
  shorter: "",
  english: (_prompt: string): string | null => "A literal translation.",
  /** Makes the next query that contains this text fail, as if the database dropped out. */
  breakOn: null as string | null,
  calls: { voice: [] as string[], listen: 0, write: 0 },
  files: new Map<string, Buffer>(),
  pool: new Pool({ connectionString: inject("postgres"), max: 30, types: { getTypeParser: () => (value: string | null) => value } }),
};

/** What each made recording says, so a listener can write it down without being told the script. */
const recordings = new Map<string, string>();

async function recording(text: string): Promise<Buffer> {
  const said = world.say(text);
  const dir = await mkdtemp(join(tmpdir(), "tailpop-voice-"));
  try {
    const out = join(dir, "voice.mp3");
    const tone = `sine=frequency=${300 + recordings.size * 7}:duration=${(said.length * 0.06).toFixed(2)}`;
    await exec(ffmpegPath ?? "", ["-hide_banner", "-y", "-f", "lavfi", "-i", tone, "-af", "volume=0.5", "-b:a", "128k", out]);
    const bytes = await readFile(out);
    recordings.set(digest(bytes), said);
    return bytes;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

const heard = (bytes: Uint8Array) => {
  const said = recordings.get(digest(bytes));
  if (said === undefined) throw new Error("A listener was sent audio that no voice made");
  world.calls.listen++;
  return said;
};

/** Neon's HTTP protocol, answered by the test Postgres. A list of queries runs in one transaction, as it does on Neon. */
async function neon(body: string): Promise<Response> {
  type Query = { query: string; params: unknown[] };
  const asked = JSON.parse(body) as Query | { queries: Query[] };
  const one = async (client: PoolClient, { query, params }: Query) => {
    if (world.breakOn && query.includes(world.breakOn)) {
      world.breakOn = null;
      throw Object.assign(new Error("The database dropped out"), { code: "57P01" });
    }
    const r = await client.query({ text: query, values: params, rowMode: "array" });
    return { command: r.command, rowCount: r.rowCount, rowAsArray: true, fields: r.fields, rows: r.rows };
  };
  const client = await world.pool.connect();
  try {
    if (!("queries" in asked)) return Response.json(await one(client, asked));
    await client.query("begin");
    const results = [];
    for (const q of asked.queries) results.push(await one(client, q));
    await client.query("commit");
    return Response.json({ results });
  } catch (error) {
    if ("queries" in asked) await client.query("rollback");
    const { message, code, constraint } = error as Error & { code?: string; constraint?: string };
    return Response.json({ message, code, constraint }, { status: 400 });
  } finally {
    client.release();
  }
}

const said = (text: string) => Response.json({ id: "test", steps: [{ type: "model_output", content: [{ type: "text", text }] }] });

async function google(body: string): Promise<Response> {
  const { input, response_format } = JSON.parse(body) as { input: string | { data: string }[]; response_format?: { schema: { properties: object } } };
  if (typeof input !== "string") return said(heard(Buffer.from(input[0]?.data ?? "", "base64")));
  world.calls.write++;
  await world.hold;
  const fields = response_format?.schema.properties ?? {};
  if ("english" in fields) {
    const english = world.english(input);
    return english === null ? new Response("down", { status: 400 }) : said(JSON.stringify({ english }));
  }
  if ("names" in fields) return said(JSON.stringify({ written: world.draft, names: [] }));
  if ("written" in fields) return said(JSON.stringify({ written: world.shorter }));
  throw new Error(`No stand-in for a reply with ${Object.keys(fields).join(", ")}`);
}

const answer: typeof fetch = async (target, init) => {
  const request = new Request(target, init);
  const url = new URL(request.url);
  if (url.pathname === "/sql") return neon(await request.text());
  if (url.hostname === "blob.test") {
    const wanted = url.searchParams.get("url");
    const known = wanted && [...world.files.keys()].find((k) => k.startsWith(`${storeHost}/${wanted}?`));
    if (known) return Response.json({ url: known, downloadUrl: known, pathname: wanted, size: 1, contentType: "audio/mpeg", contentDisposition: "inline", cacheControl: "", uploadedAt: new Date().toISOString(), etag: "1" });
    if (wanted) return Response.json({ error: { code: "not_found", message: "The requested blob does not exist" } }, { status: 404 });
    const path = url.searchParams.get("pathname") ?? url.pathname.slice(1);
    const stored = `${storeHost}/${path}?v=${world.files.size}`;
    world.files.set(stored, Buffer.from(await request.arrayBuffer()));
    return Response.json({ url: stored, downloadUrl: stored, pathname: path, contentType: "audio/mpeg", contentDisposition: "inline", etag: "1" });
  }
  if (url.origin === storeHost) {
    const file = world.files.get(request.url);
    return file ? new Response(new Uint8Array(file)) : new Response(null, { status: 404 });
  }
  if (url.hostname === "generativelanguage.googleapis.com") return google(await request.text());
  if (url.hostname === "api.elevenlabs.io" && url.pathname.startsWith("/v1/text-to-speech/")) {
    const { text } = (await request.json()) as { text: string };
    world.calls.voice.push(text);
    return new Response(new Uint8Array(await recording(text)), { headers: { "request-id": `voice-${world.calls.voice.length}` } });
  }
  if (url.hostname === "api.elevenlabs.io") {
    const file = (await request.formData()).get("file");
    if (!(file instanceof Blob)) throw new Error("The listener was sent no file");
    return Response.json({ text: heard(new Uint8Array(await file.arrayBuffer())), language_code: "fra" });
  }
  if (url.hostname === "api.spitch.app") return Response.json({ error: { code: "insufficient_credits" } }, { status: 402 });
  throw new Error(`A test tried to reach ${url.hostname}`);
};

Object.assign(process.env, {
  DATABASE_URL: "postgresql://test:test@db.neon.test/postgres",
  BLOB_READ_WRITE_TOKEN: "vercel_blob_rw_teststore_secret",
  VERCEL_BLOB_API_URL: "https://blob.test",
  GEMINI_API_KEY: "test",
  ELEVENLABS_API_KEY: "test",
  SPITCH_API_KEY: "test",
  TAILPOP_PUBLIC_WORKSPACE: "ws_public",
  TAILPOP_RUN_CAP_USD: "1",
  TAILPOP_DAY_CAP_USD: "5",
});
globalThis.fetch = answer;

beforeEach(async () => {
  browser.cookies.clear();
  browser.ip = "203.0.113.1";
  world.say = (text) => text;
  world.english = () => "A literal translation.";
  world.hold = Promise.resolve();
  world.breakOn = null;
  world.calls = { voice: [], listen: 0, write: 0 };
  world.files.clear();
  await world.pool.query("truncate workspace, spend, dictionary_change restart identity cascade");
  await world.pool.query("insert into workspace (id, key_hash) values ('ws_public', 'public')");
});
afterAll(() => world.pool.end());

export const rows = async <T>(text: string, values: unknown[] = []) => (await world.pool.query(text, values)).rows as T[];

export const post = (body: unknown = {}) =>
  new Request("https://tailpop.test/api", { method: "POST", headers: { host: "tailpop.test", origin: "https://tailpop.test" }, body: JSON.stringify(body) });
export const get = (query = "") => new Request(`https://tailpop.test/api${query}`, { headers: { host: "tailpop.test" } });
export const at = <T>(params: T) => ({ params: Promise.resolve(params) });

/** Waits until every workflow that was started has closed its run. */
export async function settled(): Promise<void> {
  await vi.waitFor(
    async () => {
      const going = await rows("select id from run where state = 'running'");
      if (going.length) throw new Error(`${going.length} runs are still going`);
    },
    { timeout: 100_000, interval: 200 },
  );
}
