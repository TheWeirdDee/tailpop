import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { GET as exportFile } from "@/app/api/runs/[id]/[file]/route";
import { POST as approve } from "@/app/api/runs/[id]/lines/[line]/approve/route";
import { POST as retake } from "@/app/api/runs/[id]/lines/[line]/retake/route";
import { POST as raiseLimit } from "@/app/api/runs/[id]/limit/route";
import { GET as qcSheet } from "@/app/api/runs/[id]/qc.csv/route";
import { POST as makeReviewLink } from "@/app/api/runs/[id]/review/route";
import { GET as follow } from "@/app/api/runs/[id]/events/route";
import { POST as startRun } from "@/app/api/runs/route";
import { POST as answerReview } from "@/app/api/review/[token]/route";
import { GET as dictionaryFile } from "@/app/api/dictionary.csv/route";
import { POST as makeWorkspace } from "@/app/api/workspace/route";
import { boardLines, findRecord, labels, runHead } from "@/lib/db/read";
import { inFolder, loudness, silence } from "@/lib/tools/audio";
import { at, get, post, rows, settled, world } from "./world";

const script = [
  "line,start,end,speaker,text,text_fr",
  "1,00:00:00.000,00:00:05.000,narrator,Amina sells rice in a small shop.,Amina vend du riz dans une petite boutique.",
  "2,00:00:05.000,00:00:11.000,narrator,She paid 2500 naira for one bag.,Elle a payé 2500 nairas pour un sac.",
  "3,00:00:11.000,00:00:16.000,narrator,Her mother walks home in the evening.,Sa mère rentre à la maison le soir.",
].join("\n");

const order = (more: object = {}) => ({
  title: "Rice", script, languages: ["fr"], rights: { statement: "I wrote it", confirmed: true }, capUsd: 1, ...more,
});
const openWorkspace = async () => {
  world.browser.cookies.clear();
  expect((await makeWorkspace(post(), undefined)).status).toBe(201);
  return new Map(world.browser.cookies);
};
const actAs = (cookies: Map<string, string>) => {
  world.browser.cookies.clear();
  cookies.forEach((value, name) => world.browser.cookies.set(name, value));
};
const start = async (more: object = {}) => {
  const reply = await startRun(post(order(more)), undefined);
  const body = (await reply.json()) as { id: string; error?: string };
  expect([reply.status, body.error]).toEqual([201, undefined]);
  await settled();
  return body.id;
};
/** The voice misreads the amount in digits, and never gets line 3 out whole. */
const troubled = (text: string) => (text.startsWith("Sa mère") ? "Sa mère." : text.replace("2500", "2050"));
const track = async (id: string) => {
  const url = (await runHead(id))?.tracks[0]?.wavUrl ?? "";
  const wav = world.files.get(url);
  if (!wav) throw new Error("The run has no track");
  return wav;
};
/** Loudness of one slot of the finished track, so a silent line is told apart from a spoken one. */
const heardIn = (wav: Buffer, fromMs: number, toMs: number) =>
  inFolder(async (dir) => {
    const file = join(dir, "slot.wav");
    const perMs = 48 * 2;
    const cut = wav.subarray(44).subarray(fromMs * perMs, toMs * perMs);
    const head = Buffer.from(wav.subarray(0, 44));
    head.write("data", 36);
    head.writeUInt32LE(cut.length + 36, 4);
    head.writeUInt32LE(cut.length, 40);
    await writeFile(file, Buffer.concat([head, cut]));
    return (await loudness(file)).peakDb;
  });

describe("a script to a finished track", () => {
  it("catches a wrong number, fixes it, holds back a line it can't fix, and finishes when a person approves", async () => {
    world.say = troubled;
    await openWorkspace();
    const id = await start();
    const [one, two, three] = await boardLines(id, "fr");

    expect([one?.raw, one?.takes.length]).toEqual(["passed", 1]);

    expect(two?.takes.map((v) => v.verdict?.outcome)).toEqual(["rejected", "passed"]);
    expect(two?.takes[0]?.verdict?.reasons).toEqual(["wrong-number"]);
    expect(two?.takes[0]?.hearings.map((h) => h.listener.provider)).toEqual(["google", "elevenlabs"]);
    expect(two?.takes[0]?.decision?.rule).toBe("R5");
    expect(two?.kept?.take.spoken).toContain("deux mille cinq cents");

    expect([three?.raw, three?.kept]).toEqual(["needs-person", null]);
    const silent = await track(id);
    expect(await heardIn(silent, 5000, 7000)).toBeGreaterThan(-20);
    expect(await heardIn(silent, 11_500, 15_500)).toBeLessThan(-80);
    const srt = async () => (await exportFile(get(), at({ id, file: "fr.srt" }))).text();
    expect(await srt()).not.toContain("Sa mère");
    expect(await rows("select 1 from guardrail_event where run_id = $1 and data->>'rule' = 'G10'", [id])).toHaveLength(1);

    const settle = () => approve(post({ language: "fr", answer: { action: "approve", name: "Ada" } }), at({ id, line: "3" }));
    await vi.waitFor(async () => expect((await settle()).status).toBe(200), { timeout: 20_000, interval: 300 });
    await vi.waitFor(async () => expect((await track(id)).equals(silent)).toBe(false), { timeout: 40_000, interval: 300 });
    expect(await heardIn(await track(id), 11_000, 11_400)).toBeGreaterThan(-20);
    expect(await srt()).toContain("Sa mère rentre à la maison le soir.");
    expect(await (await qcSheet(get("?lang=fr"), at({ id }))).text()).toContain("Ada");
    expect((await settle()).status).toBe(409);
  });

  it("keeps the script out of public storage", async () => {
    await openWorkspace();
    await start({ dictionary: "term,kind,language,written,spoken,note\nAmina,name,fr,Amina,Amina," });
    const stored = [...world.files.keys()].map((url) => new URL(url).pathname.split("/")[1]);
    expect(new Set(stored)).toEqual(new Set(["takes", "tracks"]));
    expect([...world.files.values()].some((file) => file.includes("Amina sells rice"))).toBe(false);
  });

  it("says what is wrong with a script and starts nothing", async () => {
    await openWorkspace();
    const refused = async (more: object) => (await startRun(post(order(more)), undefined)).status;
    expect(await refused({ script: script.replace("00:00:05.000,00:00:11.000", "00:00:04.000,00:00:11.000") })).toBe(400);
    expect(await refused({ script: "x".repeat(1_000_001) })).toBe(400);
    expect(await refused({ rights: { statement: "", confirmed: false } })).toBe(400);
    expect(await refused({ languages: ["ig"] })).toBe(400);
    world.browser.cookies.clear();
    expect(await refused({})).toBe(429);
    expect(await rows("select id from run")).toEqual([]);
  });

  it("starts the second run of a script with what the first one learned", async () => {
    world.say = (text) => text.replace("2500", "2050");
    await openWorkspace();
    await start();
    const paid = world.calls.voice.length;
    const again = await start();
    const lines = await boardLines(again, "fr");
    expect(lines.map((l) => [l.raw, l.takes.length])).toEqual([["passed", 1], ["passed", 1], ["passed", 1]]);
    expect(paid).toBe(4);
    expect(world.calls.voice).toHaveLength(paid);
  });
});

describe("a take that is too long for its line", () => {
  it("can't be approved over the next line unless a person allows it, and then says so", async () => {
    const long = "Sa mère rentre à la maison le soir après une très longue journée de travail au marché du village, puis elle se repose un peu.";
    await openWorkspace();
    const id = await start({
      takeLimit: 1,
      script: ["line,start,end,speaker,text,text_fr", `1,00:00:00.000,00:00:03.000,narrator,Her mother walks home.,"${long}"`, "2,00:00:03.000,00:00:08.000,narrator,Amina sells rice.,Amina vend du riz."].join("\n"),
    });
    const line = async () => (await boardLines(id, "fr"))[0];
    expect((await line())?.raw).toBe("needs-person");
    expect((await line())?.overlap?.next).toBe(2);
    const settle = (allowOverlap?: boolean) => approve(post({ language: "fr", answer: { action: "approve", name: "Ada", allowOverlap } }), at({ id, line: "1" }));
    const refused = await settle();
    expect(refused.status).toBe(409);
    expect(((await refused.json()) as { error: string }).error).toContain("into line 2");
    expect((await line())?.raw).toBe("needs-person");
    await vi.waitFor(async () => expect((await settle(true)).status).toBe(200), { timeout: 20_000, interval: 300 });
    await vi.waitFor(async () => expect((await line())?.raw).toBe("approved-by-person"), { timeout: 20_000, interval: 300 });
    expect((await rows<{ cause: string }>("select cause from line_event where state = 'approved-by-person'"))[0]?.cause).toContain("into line 2");
    expect(await (await qcSheet(get("?lang=fr"), at({ id }))).text()).toMatch(/talks_over_next_ms[\s\S]*,\d{4}/);
  });
});

describe("a shorter wording when Spitch has no credit left, as on 30 Dec 2026", () => {
  const full = "She paid 2,500 naira for three bags of rice and carried them home alone.";
  const long = "Elle a payé 2500 nairas pour trois sacs de riz et les a ramenés seule à la maison.";
  const tight = ["line,start,end,speaker,text", `1,00:00:00.000,00:00:02.000,narrator,"${full}"`].join("\n");

  it.each([
    ["Gemini reads it back and finds what it lost", (prompt: string) => (prompt.includes("maison") ? full : "2500, 3 rice")],
    ["nothing can read it back", (prompt: string) => (prompt.includes("maison") ? full : null)],
  ])("is refused before it is voiced: %s", async (_name, english) => {
    Object.assign(world, { draft: long, shorter: "2500, trois riz", english });
    await openWorkspace();
    const id = await start({ script: tight });
    const [line] = await boardLines(id, "fr");
    expect([line?.raw, line?.takes.length]).toEqual(["needs-person", 1]);
    expect(world.calls.voice).toEqual([long]);
  });
});

describe("when something stops a run", () => {
  it("picks up after a failed step without paying for the take again", async () => {
    await openWorkspace();
    world.breakOn = 'update "take"';
    const id = await start();
    expect(world.breakOn).toBeNull();
    expect((await boardLines(id, "fr")).map((l) => l.raw)).toEqual(["passed", "passed", "passed"]);
    expect(world.calls.voice).toHaveLength(3);
  });

  it.each(['insert into "take"', 'insert into "tool_call"'])("doesn't pay for a voice twice when it dies on: %s", async (query) => {
    await openWorkspace();
    const step = world.say;
    /** Armed by the first voice call, so the failure lands between paying and saving the take. */
    world.say = (text) => {
      if (world.calls.voice.length === 1) world.breakOn = query;
      return step(text);
    };
    const id = await start();
    expect(world.breakOn).toBeNull();
    expect((await boardLines(id, "fr")).map((l) => l.raw)).toEqual(["passed", "passed", "passed"]);
    expect(world.calls.voice).toHaveLength(3);
    expect(new Set(world.calls.voice).size).toBe(3);
  });

  it("stops at the spend limit, makes no more paid calls, and finishes when the limit is raised", async () => {
    await openWorkspace();
    const id = await start({ capUsd: 0.006 });
    const spent = async () => Number((await rows<{ spent_usd: string }>("select spent_usd from run where id = $1", [id]))[0]?.spent_usd);
    const before = world.calls.voice.length;
    expect((await runHead(id))?.state).toBe("stopped");
    expect(before).toBeLessThan(3);
    expect(await spent()).toBeLessThanOrEqual(0.006);

    expect((await raiseLimit(post({ capUsd: 50 }), at({ id }))).status).toBe(400);
    expect((await raiseLimit(post({ capUsd: 1 }), at({ id }))).status).toBe(200);
    await settled();
    expect((await runHead(id))?.state).toBe("finished");
    expect((await boardLines(id, "fr")).map((l) => l.raw)).toEqual(["passed", "passed", "passed"]);
    expect(world.calls.voice).toHaveLength(3);
    expect((await silenceOf(id)).leadMs).toBeLessThan(200);
  });
});

const silenceOf = (id: string) =>
  inFolder(async (dir) => {
    const file = join(dir, "track.wav");
    await writeFile(file, await track(id));
    return silence(file, 16_500);
  });

describe("who can open what", () => {
  it("shows a private run to its own workspace and to nobody else", async () => {
    world.say = troubled;
    const owner = await openWorkspace();
    const id = await start();
    const record = `${id}.fr.1.t1`;
    const [{ workspace_id: mine } = { workspace_id: "" }] = await rows<{ workspace_id: string }>("select workspace_id from run where id = $1", [id]);
    const doors = {
      srt: () => exportFile(get(), at({ id, file: "fr.srt" })),
      qc: () => qcSheet(get("?lang=fr"), at({ id })),
      events: () => follow(get(), at({ id })),
      dictionary: () => dictionaryFile(get(`?run=${id}`), undefined),
      retake: () => retake(post({ language: "fr" }), at({ id, line: "1" })),
      review: () => makeReviewLink(post({ language: "fr" }), at({ id })),
      limit: () => raiseLimit(post({ capUsd: 1 }), at({ id })),
      approve: () => approve(post({ language: "fr", answer: { action: "approve", name: "Eve" } }), at({ id, line: "3" })),
    };
    const knock = async () => Object.fromEntries(await Promise.all(Object.entries(doors).map(async ([name, open]) => [name, (await open()).status] as const)));
    const shut = { srt: 404, qc: 404, events: 404, dictionary: 404, retake: 404, review: 403, limit: 403, approve: 403 };

    world.browser.cookies.clear();
    expect(await knock()).toEqual(shut);
    await openWorkspace();
    expect(await knock()).toEqual(shut);
    expect(await findRecord(record, ["ws_public"])).toBeNull();
    expect(await findRecord(record, [mine])).not.toBeNull();

    actAs(owner);
    expect((await doors.srt()).status).toBe(200);
    expect((await doors.qc()).status).toBe(200);
    expect((await doors.review()).status).toBe(201);
  });

  it("lets a review link answer for its own run only, and never overwrite another link's answer", async () => {
    await openWorkspace();
    const id = await start();
    const link = async () => {
      const { link: path } = (await (await makeReviewLink(post({ language: "fr" }), at({ id }))).json()) as { link: string };
      return path.split("/").at(-1) ?? "";
    };
    const [first, second] = [await link(), await link()];
    world.browser.cookies.clear();
    const say = async (token: string, answer: string, line = 1) =>
      (await answerReview(post({ reviewer: "Marie", line, answer, wrongAbout: [], note: "" }), at({ token }))).status;
    expect(await say(first, "wrong")).toBe(200);
    expect(await say(first, "right")).toBe(200);
    expect(await say(second, "wrong")).toBe(200);
    expect(await say(first, "right", 99)).toBe(400);
    expect(await say("not-a-token", "right")).toBe(404);
    const kept = await rows<{ answer: string }>("select data->>'answer' answer from review where run_id = $1 order by seq", [id]);
    expect(kept.map((r) => r.answer)).toEqual(["right", "wrong"]);
    expect((await labels()).fr?.kind).toBe("machine");
    expect((await labels(id)).fr).toEqual({ kind: "human", names: ["Marie"], lines: 1 });
    await rows("update review_link set expires_at = now() - interval '1 minute'");
    expect(await say(first, "right")).toBe(404);
  });
});
