import { defineHook } from "workflow";
import { start } from "workflow/api";
import { z } from "zod";
import { policy } from "@/config/policy";
import {
  approveStep, askAgain, closeRun, decideStep, draftStep, failLine, listenStep, measureStep, openRun, placeOf, trackStep, voiceStep,
  type Settled,
} from "./steps";

export const Answer = z.discriminatedUnion("action", [
  z.object({ action: z.literal("approve"), name: z.string().min(1).max(80), allowOverlap: z.boolean().default(false) }),
  z.object({ action: z.literal("reword"), name: z.string().min(1).max(80), text: z.string().min(1).max(2000) }),
]);
export const personHook = defineHook({ schema: Answer });
export const personToken = (unitId: string) => `person:${unitId}`;

/** Draft, voice, measure, listen, decide, and again until the line passes or a person is needed. */
async function runLine(unitId: string, given: string | null = null, from = 0): Promise<Settled> {
  const drafted = await draftStep(unitId, given, from);
  if ("settled" in drafted) return drafted.settled;
  let { plan } = drafted;
  let number = from + 1;
  for (let turn = 0; turn < 12; turn++) {
    const voiced = await voiceStep(unitId, number, plan);
    if ("settled" in voiced) return voiced.settled;
    if ("plan" in voiced) {
      plan = voiced.plan;
      continue;
    }
    await measureStep(unitId, voiced.takeId);
    const heard = await listenStep(unitId, voiced.takeId);
    if ("settled" in heard) return heard.settled;
    const next = await decideStep(unitId, voiced.takeId, plan);
    if ("settled" in next) return next.settled;
    plan = next.plan;
    number++;
  }
  return failLine(unitId, "The line ran out of turns.");
}

export async function lineWorkflow(unitId: string): Promise<Settled> {
  "use workflow";
  return runLine(unitId);
}

/** One sentence from a visitor. It has no track to assemble. */
export async function tryWorkflow(runId: string, unitId: string) {
  "use workflow";
  await openRun(runId);
  try {
    await runLine(unitId);
  } catch {
    await failLine(unitId, "The line stopped on an unexpected error.");
  }
  await closeRun(runId);
}

export async function runWorkflow(runId: string) {
  "use workflow";
  const { languages } = await openRun(runId);
  const waiting = languages.flatMap((l) => l.units);
  const left = new Map(languages.map((l) => [l.code, new Set(l.units)]));
  const tracks: Promise<void>[] = [];

  const finish = async (language: string) => {
    for (const unitId of await trackStep(runId, language)) await start(personWorkflow, [unitId]);
  };
  const lane = async () => {
    for (let unitId = waiting.shift(); unitId; unitId = waiting.shift()) {
      try {
        const line = await start(lineWorkflow, [unitId]);
        await line.returnValue;
      } catch {
        await failLine(unitId, "The line stopped on an unexpected error.");
      }
      for (const [code, units] of left)
        if (units.delete(unitId) && units.size === 0) tracks.push(finish(code));
    }
  };
  await Promise.all(Array.from({ length: policy.linesAtOnce }, lane));
  await Promise.all(tracks);
  await closeRun(runId);
}

/** Sleeps until someone answers, however long that takes, then puts the line back in the track. */
export async function personWorkflow(unitId: string) {
  "use workflow";
  using hook = personHook.create({ token: personToken(unitId) });
  for await (const answer of hook) {
    if (answer.action === "approve") {
      const place = await approveStep(unitId, answer.name, answer.allowOverlap);
      if (!place) continue;
      await trackStep(place.runId, place.language);
      return;
    }
    let settled: Settled;
    const { runId, language, takes } = await placeOf(unitId);
    try {
      settled = await runLine(unitId, answer.text, takes);
    } catch {
      settled = await failLine(unitId, "The line stopped on an unexpected error.");
    }
    if (settled === "waiting") await askAgain(unitId);
    if (settled !== "passed") continue;
    await trackStep(runId, language);
    return;
  }
}
