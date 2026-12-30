/**
 * Checks the live site from outside. It reads public pages and knocks on doors that must stay shut.
 *
 * npm run smoke                      the live site
 * npm run smoke -- --take            also records one real sentence, which uses the free allowance and one visitor run
 * npm run smoke -- --at http://...   another address
 */
import { readFileSync } from "node:fs";
import { site } from "@/config/site";

const args = process.argv.slice(2);
const base = args.includes("--at") ? (args[args.indexOf("--at") + 1] ?? site.url) : site.url;
const run = "run_f1375f33eeb948f59448";
let failed = 0;
const check = (name: string, ok: boolean, detail = "") => {
  if (!ok) failed++;
  process.stdout.write(`${ok ? "ok  " : "FAIL"} ${name}${detail ? `: ${detail}` : ""}\n`);
};
const ask = (path: string, body?: unknown) =>
  fetch(new URL(path, base), body === undefined ? {} : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

for (const path of ["/", "/runs", "/try", "/languages", "/evidence", "/docs", "/dictionary", "/tools", "/guardrails", "/records", "/new", "/llms.txt", `/runs/${run}`, `/runs/${run}/trace`, `/runs/${run}/qc?lang=yo`, `/runs/${run}/lines/3?lang=yo`]) {
  const r = await ask(path);
  check(`page ${path}`, r.ok, String(r.status));
}

const home = await (await ask("/")).text();
const ref = readFileSync(".git/HEAD", "utf8").trim();
const head = ref.startsWith("ref: ") ? readFileSync(`.git/${ref.slice(5)}`, "utf8").trim() : ref;
const built = home.match(/\/commit\/([0-9a-f]{40})/)?.[1];
check("the site was built from this commit", built === head, `${built?.slice(0, 7) ?? "not stated"}, here ${head.slice(0, 7)}`);

const sheet = await (await ask(`/api/runs/${run}/qc.csv?lang=yo`)).text();
const audio = sheet.match(/https:\/\/\S+?\.mp3/)?.[0];
const clip = audio && (await fetch(audio, { headers: { range: "bytes=0-99" } }));
check("a saved take plays", Boolean(clip && clip.ok && clip.headers.get("content-type")?.startsWith("audio/")));

const shut: [string, string, unknown, number][] = [
  ["a full run without a key", "/api/runs", { title: "x", script: "x", languages: ["fr"], rights: { statement: "mine", confirmed: true }, capUsd: 0.01 }, 429],
  ["raising a limit without a key", `/api/runs/${run}/limit`, { capUsd: 0.01 }, 403],
  ["a review link without a key", `/api/runs/${run}/review`, { language: "yo" }, 403],
  ["approving without a key", `/api/runs/${run}/lines/39/approve`, { language: "yo", answer: { action: "approve", name: "Nobody" } }, 403],
  ["a review link nobody made", "/api/review/nothing", { line: 1, answer: "right", wrongAbout: [], note: "", reviewer: "Nobody" }, 404],
  ["uploads to public storage", "/api/blob/upload", {}, 404],
  ["a sentence that is too long", "/api/try", { text: "a".repeat(201), language: "fr", slotMs: 6000 }, 400],
];
for (const [name, path, body, status] of shut) {
  const r = await ask(path, body);
  check(`refused: ${name}`, r.status === status, String(r.status));
}

if (args.includes("--take")) {
  const reply = await ask("/api/try", { text: "One bag of rice costs 48,500 naira.", language: "fr", slotMs: 6000 });
  const { id: given = "", error } = (await reply.json()) as { id?: string; error?: string };
  const id = /^run_[0-9a-f]{20}$/.test(given) ? encodeURIComponent(given) : null;
  check("a live sentence starts", reply.status === 201 && id !== null, id ?? error);
  if (id) {
    const events = await (await ask(`/api/runs/${id}/events`)).text();
    const states = [...events.matchAll(/"state":"([\w-]+)"/g)].map((m) => m[1]);
    check("it is drafted, voiced, measured and heard", ["drafting", "voicing", "measuring", "listening"].every((s) => states.includes(s)));
    check("it passes", states.includes("passed"), `${states.join(" > ")}, ${base}/try?run=${id}`);
  }
}
process.stdout.write(failed ? `${failed} failed\n` : "All good.\n");
process.exitCode = failed ? 1 : 0;
