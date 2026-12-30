/**
 * Fills data/evidence.json. Records takes with one planted fault each, judges them with the product's own checks,
 * and saves a copy of the home page's data for the day the store can't be reached.
 * A take already in the file is never paid for twice.
 *
 * npx tsx --env-file=.env --env-file=.env.local scripts/evidence.ts
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { languageByCode } from "@/config/languages";
import { judge } from "@/lib/checks";
import { numbersApproved, namesShared } from "@/lib/checks/expect";
import type { Planted } from "@/lib/evidence";
import { homeData } from "@/lib/home";
import { listen, speak } from "@/lib/providers";
import type { Hearing, Reason } from "@/lib/records";
import { listenersFor, voiceAt } from "@/lib/router/routes";
import { inFolder, measure } from "@/lib/tools/audio";
import { store } from "@/lib/tools/blob";

interface Plant { language: string; fault: Planted["fault"]; approved: string; written: string; spoken: string }

const plants = JSON.parse(readFileSync("tests/fixtures/planted.json", "utf8")) as Plant[];
const file = "data/evidence.json";
const saved = JSON.parse(readFileSync(file, "utf8")) as { planted: Planted[] } & Record<string, unknown>;
const save = () => writeFileSync(file, `${JSON.stringify(saved, null, 2)}\n`);
const reason: Record<Planted["fault"], Reason> = { number: "wrong-number", name: "wrong-name", "dropped-words": "words-dropped", overrun: "overrun" };
const slotMs = 20_000;

for (const [i, plant] of plants.entries()) {
  const id = `${plant.language}-${plant.fault}-${i + 1}`;
  if (saved.planted.some((p) => p.id === id)) continue;
  const language = languageByCode(plant.language);
  if (!language) throw new Error(`Unknown language ${plant.language}`);
  const voice = voiceAt(language, 0);
  const { audio } = await speak(voice, plant.spoken, plant.language);
  const measurement = await inFolder(async (dir) => {
    const path = join(dir, "take.mp3");
    writeFileSync(path, audio);
    return measure(path, slotMs);
  });
  const expected = {
    language: plant.language, written: plant.written, slotMs, glossary: [],
    numbers: numbersApproved(plant.approved), names: namesShared(plant.approved, plant.written),
  };
  const pair = listenersFor(voice.provider);
  const hearings: Pick<Hearing, "transcript">[] = [];
  const heard: Planted["heard"] = [];
  const verdict = () => judge({ takeId: id, expected, measurement, hearings, on: language.checks, off: language.off });
  for (const listener of [pair.first, pair.second]) {
    if (hearings.length && verdict().outcome === "passed") break;
    const { transcript } = await listen(listener, audio, measurement.durationMs / 1000, plant.language);
    hearings.push({ transcript });
    heard.push({ model: listener.model, text: transcript });
  }
  const { outcome, reasons } = verdict();
  const caught = outcome !== "passed" && reasons.includes(reason[plant.fault]);
  saved.planted.push({ ...plant, id, voice: voice.model, heard, outcome, reasons, caught, audioUrl: await store(`evidence/${id}.mp3`, audio, "audio/mpeg"), on: new Date().toISOString().slice(0, 10) });
  save();
  process.stdout.write(`${id}: ${caught ? "caught" : "missed"} (${outcome})\n`);
}

const space = process.env.TAILPOP_PUBLIC_WORKSPACE;
if (!space) throw new Error("TAILPOP_PUBLIC_WORKSPACE is not set");
const home: unknown = JSON.parse(JSON.stringify(await homeData(space)).replaceAll(space, "public"));
Object.assign(saved, { home, savedAt: new Date().toISOString() });
save();
process.stdout.write("Home copy saved.\n");
