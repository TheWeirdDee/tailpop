import { and, asc, eq, gt, inArray, sql } from "drizzle-orm";
import { join } from "node:path";
import { policy } from "@/config/policy";
import { copy } from "@/content/copy";
import { judge, reasonFor } from "@/lib/checks";
import { hasDigits, inWords, numbersIn, showNumber } from "@/lib/checks/numbers";
import { overlapOf } from "@/lib/checks/overlap";
import { termHeard } from "@/lib/checks/text";
import { db } from "@/lib/db/client";
import { adjust, newId, now, recordBlock, setState, SpendStop, useTool } from "@/lib/db/log";
import * as t from "@/lib/db/schema";
import { Blocked, guardTake, guardVoice, mayExport } from "@/lib/guardrails";
import { addRate, dictionary, ratesFor, save } from "@/lib/memory";
import { listen, ProviderError, speak, speechEstimate, write } from "@/lib/providers";
import { RespellReply, respellPrompt } from "@/lib/providers/prompts";
import { Hearing, RetakePlan, RouteDecision, Take, type Reason, type Route, type RuleId, type Verdict } from "@/lib/records";
import { geminiText, listenersFor, voiceAt } from "@/lib/router/routes";
import { decide, leadReason, rules, type Decision } from "@/lib/router/rules";
import { assemble, fit, inFolder, measure, peaks } from "@/lib/tools/audio";
import { download, fetchStored, findStored, storeOnce, upload } from "@/lib/tools/blob";
import { draftLine, expectedFor, numberRespellings, type Plan, type Respelling } from "./draft";
import { draftById, history, loadUnit, takeById, type Loaded } from "./load";
import { requestKey } from "./key";

export type Settled = "passed" | "needs-person" | "waiting";
export type Next = { plan: Plan } | { settled: Settled };

async function note(u: Loaded, takeId: string | null, rule: RuleId, measured: Decision["measured"], route: Route | null = null) {
  const row = RouteDecision.parse({
    id: newId("route"),
    unitId: u.unit.id,
    takeId,
    rule,
    next: rules[rule].next,
    route: route && { provider: route.provider, model: route.model },
    measured,
    createdAt: now(),
  });
  await db().insert(t.routeDecision).values({ id: row.id, runId: u.run.id, unitId: u.unit.id, data: row });
}

async function toPerson(u: Loaded, reason: Reason, cause: string): Promise<Next> {
  await setState(u.unit.id, u.run.id, "needs-person", cause, { reason, settledAt: now() });
  return { settled: "needs-person" };
}

/** A spend stop leaves the line queued, so raising the limit picks it up again. */
async function onStop(u: Loaded, error: SpendStop): Promise<Next> {
  await recordBlock(new Blocked("G2", error.message, u.line.n, u.unit.language), u.run.id, u.unit.id);
  await note(u, null, "R12", { limit: error.which });
  await setState(u.unit.id, u.run.id, "queued", error.message, { reason: "spend-limit" });
  return { settled: "waiting" };
}

async function guarded(u: Loaded, work: () => Promise<Next>): Promise<Next> {
  try {
    return await work();
  } catch (error) {
    if (error instanceof SpendStop) return onStop(u, error);
    if (error instanceof Blocked) {
      await recordBlock(error, u.run.id, u.unit.id);
      return toPerson(u, "meaning-changed", error.message);
    }
    if (error instanceof ProviderError) {
      if (error.kind === "schema")
        await recordBlock(new Blocked("G7", error.message, u.line.n, u.unit.language), u.run.id, u.unit.id);
      await note(u, null, "R10", { provider: error.provider, kind: error.kind });
      return toPerson(u, "provider-unavailable", `${error.provider} didn't answer (${error.kind}).`);
    }
    throw error;
  }
}

export async function draftStep(unitId: string, given: string | null = null, base = 0): Promise<Next> {
  "use step";
  const u = await loadUnit(unitId);
  return guarded(u, async () => {
    await setState(unitId, u.run.id, "drafting", "The line started.");
    const voice = u.settings.firstVoice[u.unit.language] ?? 0;
    await note(u, null, "R1", { slotMs: u.slotMs }, voiceAt(u.language, voice));
    const drafted = await draftLine(u, { voice, respellings: [], base, ...(given ? { given } : {}) });
    if (drafted.ok) return { plan: drafted.plan };
    await note(u, null, "R2", { failed: drafted.what });
    return toPerson(u, drafted.reason, `The text check failed: ${drafted.what}.`);
  });
}

export async function voiceStep(unitId: string, number: number, plan: Plan): Promise<Next | { takeId: string }> {
  "use step";
  const u = await loadUnit(unitId);
  const takeId = `${unitId}.t${number}`;
  if (await takeById(takeId)) return { takeId };
  let result: { takeId: string } | null = null;
  const next = await guarded(u, async () => {
    guardTake(u.line.n, u.unit.language, number, plan.base + u.settings.takeLimit);
    const voice = voiceAt(u.language, plan.voice);
    guardVoice(voice.provider, voice.voiceId);
    await setState(unitId, u.run.id, "voicing", plan.fit ? `Tightening take ${number - 1}.` : `Recording take ${number}.`);
    const key = requestKey(voice, u.unit.language, plan.spoken);
    let audioUrl: string | null = null;
    let reusedFrom: string | null = null;
    if (plan.fit) {
      const base = await takeById(plan.fit.takeId);
      if (!base) throw new Error("The take to tighten is missing");
      const { tempo } = plan.fit;
      audioUrl = await useTool(u.place, {
        tool: "fit",
        route: { provider: "ffmpeg", model: null },
        input: `${base.audioUrl} at ${tempo.toFixed(3)}`,
        work: () =>
          inFolder(async (dir) => {
            const out = join(dir, "fit.mp3");
            await fit(await download(base.audioUrl, join(dir, "in.mp3")), tempo, out);
            return upload(`takes/${u.run.id}/${takeId}.mp3`, out, "audio/mpeg");
          }),
        outcome: (output) => ({ output }),
      });
    } else if (u.settings.reuseTakes && !plan.fresh && number === 1 && u.run.kind === "full") {
      const [earlier] = await db()
        .select({ data: t.take.data })
        .from(t.take)
        .innerJoin(t.run, eq(t.run.id, t.take.runId))
        .innerJoin(t.verdict, eq(t.verdict.id, sql`${t.take.id} || '.v'`))
        .where(and(eq(t.take.requestKey, key), eq(t.run.workspaceId, u.run.workspaceId), sql`${t.verdict.data}->>'outcome' = 'passed'`))
        .orderBy(asc(t.take.seq))
        .limit(1);
      if (earlier) {
        const same = Take.parse(earlier.data);
        audioUrl = same.audioUrl;
        reusedFrom = same.id;
      }
    }
    /** Named from the take and its text, so a step that died after paying finds the audio it already has. */
    const place = `takes/${u.run.id}/${takeId}`;
    audioUrl ??= await findStored(place, key);
    if (!audioUrl) {
      try {
        await useTool(u.place, {
          tool: "synthesize",
          route: voice,
          input: plan.spoken,
          estimateUsd: speechEstimate(voice.provider, plan.spoken),
          work: () => speak(voice, plan.spoken, u.unit.language),
          outcome: (s) => ({ usd: s.usd, requestId: s.requestId, output: `${s.audio.length} bytes` }),
          keep: async (s) => {
            audioUrl = await useTool(u.place, {
              tool: "store",
              route: { provider: "vercel-blob", model: null },
              input: `${takeId}.mp3`,
              work: () => storeOnce(place, key, s.audio),
              outcome: (output) => ({ output }),
            });
          },
        });
      } catch (error) {
        if (!(error instanceof ProviderError) || plan.voice + 1 >= u.language.voices.length) throw error;
        await note(u, null, "R10", { provider: error.provider, kind: error.kind }, voiceAt(u.language, plan.voice + 1));
        return { plan: { ...plan, voice: plan.voice + 1 } };
      }
    }
    const row = Take.parse({
      id: takeId,
      unitId,
      draftId: plan.draftId,
      number,
      lane: u.place.lane,
      voice: { provider: voice.provider, model: voice.model, voiceId: voice.voiceId },
      spoken: plan.spoken,
      audioUrl,
      tempo: plan.fit?.tempo ?? 1,
      reusedFrom,
      measurement: null,
      createdAt: now(),
    });
    await db().insert(t.take).values({ id: takeId, runId: u.run.id, unitId, requestKey: key, data: row }).onConflictDoNothing();
    result = { takeId };
    return { plan };
  });
  return result ?? next;
}

export async function measureStep(unitId: string, takeId: string): Promise<void> {
  "use step";
  const u = await loadUnit(unitId);
  const take = await takeById(takeId);
  if (!take || take.measurement) return;
  await setState(unitId, u.run.id, "measuring", `Measuring take ${take.number}.`);
  const found = await useTool(u.place, {
    tool: "probe",
    route: { provider: "ffmpeg", model: null },
    input: take.audioUrl,
    work: () =>
      inFolder(async (dir) => {
        const file = await download(take.audioUrl, join(dir, "take.mp3"));
        const measurement = await measure(file, u.slotMs);
        return { measurement, peaks: await peaks(file, dir) };
      }),
    outcome: ({ measurement: m }) => ({
      output: `speech ${m.speechMs} ms, silence ${m.leadSilenceMs}+${m.tailSilenceMs} ms, ${m.loudnessLufs} LUFS, peak ${m.peakDb} dB`,
    }),
  });
  await db()
    .update(t.take)
    .set({ data: { ...take, measurement: found.measurement }, peaks: found.peaks })
    .where(eq(t.take.id, takeId));
  const seconds = found.measurement.durationMs / 1000;
  if (take.voice.provider === "spitch" && !take.reusedFrom && take.tempo === 1) {
    const billed = seconds * policy.price.spitchSpeechPerSecond;
    await adjust(u.run.id, u.place.lane, billed - speechEstimate("spitch", take.spoken));
  }
}

async function hear(u: Loaded, take: Take, listener: Route, order: number): Promise<Hearing> {
  const id = `${take.id}.h${order}`;
  const [known] = await db().select().from(t.hearing).where(eq(t.hearing.id, id));
  if (known) return Hearing.parse(known.data);
  const seconds = (take.measurement?.durationMs ?? 0) / 1000;
  const heard = await useTool(u.place, {
    tool: "transcribe",
    route: listener,
    input: take.audioUrl,
    estimateUsd: 0.001,
    work: async () => listen(listener, await fetchStored(take.audioUrl), seconds, u.unit.language),
    outcome: (h) => ({ usd: h.usd, requestId: h.requestId, output: h.transcript }),
  });
  const draft = await draftById(take.draftId);
  const row = Hearing.parse({
    id,
    takeId: take.id,
    listener,
    sharesProviderWithVoice: listener.provider === take.voice.provider,
    transcript: heard.transcript,
    detectedLanguage: heard.detectedLanguage,
    backTranslation: "",
    numbersHeard: numbersIn(u.unit.language, heard.transcript).map(showNumber),
    namesHeard: draft.namesRendered.filter((n) => termHeard(n.written, heard.transcript)).map((n) => n.written),
  });
  await db().insert(t.hearing).values({ id, runId: u.run.id, unitId: u.unit.id, data: row }).onConflictDoNothing();
  return row;
}

/** The second listener is called only when the first hears a problem, unless the run asks for both. */
export async function listenStep(unitId: string, takeId: string): Promise<{ verdict: Verdict } | Next> {
  "use step";
  const u = await loadUnit(unitId);
  const take = await takeById(takeId);
  if (!take?.measurement) throw new Error(`Take ${takeId} hasn't been measured`);
  const { measurement } = take;
  const draft = await draftById(take.draftId);
  const expected = await expectedFor(u, draft);
  const rule = (hearings: Hearing[]) =>
    judge({ takeId, expected, measurement, hearings, on: u.language.checks, off: u.language.off });
  let verdict = rule([]);
  const next = await guarded(u, async () => {
    if (!verdict.reasons.includes("bad-audio")) {
      const pair = listenersFor(take.voice.provider);
      await setState(unitId, u.run.id, "listening", `${pair.first.model} is hearing take ${take.number}.`);
      const hearings: Hearing[] = [];
      let missed: ProviderError | null = null;
      try {
        hearings.push(await hear(u, take, pair.first, 1));
      } catch (error) {
        if (!(error instanceof ProviderError)) throw error;
        missed = error;
        await note(u, takeId, "R10", { provider: error.provider, kind: error.kind }, pair.second);
      }
      verdict = rule(hearings);
      const doubt = verdict.reasons.some((r) => r !== "overrun");
      if (missed || doubt || u.settings.secondListener === "always") {
        await setState(unitId, u.run.id, "relistening", `${pair.second.model} is hearing take ${take.number} too.`);
        try {
          hearings.push(await hear(u, take, pair.second, 2));
        } catch (error) {
          if (!(error instanceof ProviderError) || missed) throw error;
          await note(u, takeId, "R10", { provider: error.provider, kind: error.kind });
        }
        verdict = rule(hearings);
      }
    }
    await db().insert(t.verdict).values({ id: `${takeId}.v`, runId: u.run.id, unitId, data: verdict }).onConflictDoNothing();
    return { settled: "waiting" };
  });
  const [saved] = await db().select({ id: t.verdict.id }).from(t.verdict).where(eq(t.verdict.id, `${takeId}.v`));
  return saved ? { verdict } : next;
}

async function director(u: Loaded, term: string, heard: string, tried: string[]): Promise<string> {
  const r = await useTool(u.place, {
    tool: "translate",
    route: geminiText,
    input: `Respell ${term}`,
    estimateUsd: 0.001,
    work: () => write(geminiText, respellPrompt({ term, language: u.unit.language, heard, tried }), RespellReply),
    outcome: (x) => ({ usd: x.usd, requestId: x.requestId, output: x.value.spoken }),
  });
  return r.value.spoken.normalize("NFC").replace(/["“”.]/g, "").trim();
}

/** Code picks the next step from the rule table. The director only writes the words that step asks for. */
export async function decideStep(unitId: string, takeId: string, plan: Plan): Promise<Next> {
  "use step";
  const u = await loadUnit(unitId);
  const past = await history(unitId);
  const take = past.takes.find((x) => x.id === takeId);
  const verdict = past.verdicts.find((v) => v.takeId === takeId);
  if (!take?.measurement || !verdict) throw new Error(`Take ${takeId} has no verdict`);
  const { measurement } = take;
  const earlier = past.takes.filter((x) => x.number < take.number && x.number > plan.base);
  const verdictOf = (x: Take) => past.verdicts.find((v) => v.takeId === x.id);
  const sameVoice = earlier.filter((x) => x.voice.model === take.voice.model);
  const [decided] = await db().select({ data: t.retakePlan.data }).from(t.retakePlan).where(eq(t.retakePlan.id, `${takeId}.p`));
  const known = (decided?.data as { plan?: Plan } | undefined)?.plan;
  if (known) return { plan: known };
  return guarded(u, async () => {
    await setState(unitId, u.run.id, "deciding", `Deciding on take ${take.number}.`, {
      ...(verdict.outcome === "listeners-disagree" ? { disagreed: true } : {}),
    });
    const hasNextVoice = plan.voice + 1 < u.language.voices.length;
    const d = decide({
      verdict,
      overrunMs: measurement.overrunMs,
      slotMs: measurement.slotMs,
      takeNumber: take.number,
      takeLimit: plan.base + u.settings.takeLimit,
      earlierReasons: sameVoice.flatMap((x) => leadReason(verdictOf(x)?.reasons ?? []) ?? []),
      earlierDisagreements: sameVoice.filter((x) => verdictOf(x)?.outcome === "listeners-disagree").length,
      hasNextVoice,
      spokenHasDigits: hasDigits(take.spoken),
      respellingsUsed: plan.respellings.filter((r) => !/^\d/.test(r.term)).length,
    });

    if (d.next === "keep") {
      await learn(u, take, plan, sameVoice.flatMap((x) => verdictOf(x) ?? []));
      await addRate(u.run.workspaceId, u.unit.language, take.voice.model, (measurement.speechMs / 1000) * take.tempo, take.spoken.length);
      await setState(unitId, u.run.id, "passed", `Take ${take.number} passed.`, { keptTakeId: takeId, reason: null, settledAt: now() });
      return { settled: "passed" };
    }
    const nextVoice = d.next === "switch-voice" ? plan.voice + 1 : plan.voice;
    await note(u, takeId, d.rule, d.measured, d.next === "person" ? null : voiceAt(u.language, nextVoice));
    if (d.next === "person") return toPerson(u, d.reason ?? verdict.reasons[0] ?? "take-limit", `Take limit reached. ${rules[d.rule].when}.`);

    const draft = await draftById(plan.draftId);
    const expected = await expectedFor(u, draft);
    let next: Plan = { ...plan, voice: nextVoice, fit: null, fresh: true };
    let respellings: Respelling[] = [];
    let writtenText: string | null = null;
    if (d.next === "fit") {
      const tempo = Math.min(policy.timing.fitCeiling, Math.max(1.01, measurement.speechMs / measurement.slotMs));
      next = { ...next, fit: { takeId, tempo } };
    } else if (d.next === "reword-shorter") {
      const drafted = await draftLine(u, { voice: nextVoice, respellings: plan.respellings, base: plan.base, shorten: { from: draft, overBy: measurement.speechMs / measurement.slotMs } });
      if (!drafted.ok) return toPerson(u, "overrun", `No shorter wording passed the text check: ${drafted.what}.`);
      next = drafted.plan;
      writtenText = drafted.draft.written;
    } else if (d.next === "number-in-words") {
      respellings = numberRespellings(u.unit.language, draft.written, expected.numbers);
      next.spoken = inWords(u.unit.language, take.spoken);
      next.respellings = [...plan.respellings, ...respellings];
    } else if (d.next === "respell") {
      const heard = past.hearings.filter((h) => h.takeId === takeId);
      const missing = [...expected.names, ...expected.glossary].filter((n) => heard.some((h) => !termHeard(n.written, h.transcript)));
      for (const term of missing.slice(0, 2)) {
        const tried = plan.respellings.filter((r) => r.term === term.term).map((r) => r.spoken);
        respellings.push({ ...term, spoken: await director(u, term.written, heard[0]?.transcript ?? "", tried) });
      }
      let spoken = take.spoken;
      const learned = await dictionary(u.run.workspaceId, u.unit.language);
      for (const r of respellings) {
        const current = plan.respellings.findLast((x) => x.term === r.term)?.spoken ?? learned.find((e) => e.term === r.term && e.spoken)?.spoken ?? r.written;
        spoken = spoken.replaceAll(current, r.spoken);
      }
      next.spoken = spoken;
      next.respellings = [...plan.respellings.filter((x) => !respellings.some((r) => r.term === x.term)), ...respellings];
    }
    const row = RetakePlan.parse({
      rule: d.rule,
      kind: d.next,
      writtenText,
      spokenText: next.spoken,
      respellings: respellings.map(({ term, spoken }) => ({ term, spoken })),
    });
    await db().insert(t.retakePlan).values({ id: `${takeId}.p`, runId: u.run.id, unitId, data: { ...row, plan: next } }).onConflictDoNothing();
    return { plan: next };
  });
}

/** A form is remembered only when the same voice failed without it and passed with it. */
async function learn(u: Loaded, take: Take, plan: Plan, verdicts: Verdict[]) {
  if (u.run.kind !== "full" || take.number === 1) return;
  const failed = new Set(verdicts.filter((v) => v.outcome === "rejected").flatMap((v) => v.reasons));
  for (const r of plan.respellings) {
    const digits = /^\d/.test(r.term);
    if (!failed.has(digits ? reasonFor.numbers : reasonFor.names) && !failed.has(reasonFor.glossary)) continue;
    await save(
      u.run.workspaceId,
      u.unit.language,
      { term: r.term, written: r.written, spoken: r.spoken, kind: digits ? "glossary" : "name" },
      { type: "learned", runId: u.run.id, line: u.line.n, take: take.number },
      "Machine",
      u.unit.id,
    );
  }
}

export async function openRun(runId: string): Promise<{ languages: { code: string; units: string[] }[]; workspaceId: string }> {
  "use step";
  const [run] = await db().update(t.run).set({ state: "running", finishedAt: null }).where(eq(t.run.id, runId)).returning();
  if (!run) throw new Error(`No run ${runId}`);
  const units = await db()
    .select()
    .from(t.unit)
    .where(and(eq(t.unit.runId, runId), eq(t.unit.state, "queued")))
    .orderBy(asc(t.unit.n));
  const codes = [...new Set(units.map((x) => x.language))];
  for (const code of codes)
    await db()
      .insert(t.runLanguage)
      .values({ runId, language: code, ratesBefore: await ratesFor(run.workspaceId, code) })
      .onConflictDoUpdate({ target: [t.runLanguage.runId, t.runLanguage.language], set: { state: "running" } });
  return { workspaceId: run.workspaceId, languages: codes.map((code) => ({ code, units: units.filter((x) => x.language === code).map((x) => x.id) })) };
}

/** Lines that haven't passed stay silent, and each one is recorded as a block. */
export async function trackStep(runId: string, language: string): Promise<string[]> {
  "use step";
  const [run] = await db().select().from(t.run).where(eq(t.run.id, runId));
  if (!run) throw new Error(`No run ${runId}`);
  const rows = await db()
    .select({ unit: t.unit, line: t.line })
    .from(t.unit)
    .innerJoin(t.line, and(eq(t.line.runId, t.unit.runId), eq(t.line.n, t.unit.n)))
    .where(and(eq(t.unit.runId, runId), eq(t.unit.language, language)))
    .orderBy(asc(t.unit.n));
  const open = rows.filter((r) => !mayExport(r.unit.state));
  const stopped = open.some((r) => r.unit.state === "queued");
  const place = { runId, unitId: null, lane: "run" as const };
  const kept = rows.filter((r) => mayExport(r.unit.state) && r.unit.keptTakeId);
  const takes = kept.length
    ? await db().select().from(t.take).where(inArray(t.take.id, kept.flatMap((r) => r.unit.keptTakeId ?? [])))
    : [];
  const ends = kept.map((r) => r.line.startMs + (Take.safeParse(takes.find((x) => x.id === r.unit.keptTakeId)?.data).data?.measurement?.speechMs ?? 0));
  const lengthMs = Math.max(...rows.map((r) => r.line.endMs), ...ends) + 500;
  const made = await useTool(place, {
    tool: "assemble",
    route: { provider: "ffmpeg", model: null },
    input: `${kept.length} takes, ${language}`,
    work: () =>
      inFolder(async (dir) => {
        const placed = await Promise.all(
          kept.flatMap((r) => {
            const row = takes.find((x) => x.id === r.unit.keptTakeId);
            if (!row) return [];
            const take = Take.parse(row.data);
            return [
              download(take.audioUrl, join(dir, `${r.line.n}.mp3`)).then((file) => ({
                file,
                startMs: r.line.startMs,
                leadSilenceMs: take.measurement?.leadSilenceMs ?? 0,
              })),
            ];
          }),
        );
        const track = await assemble(placed, lengthMs, dir);
        const [wavUrl, mp3Url] = await Promise.all([
          upload(`tracks/${runId}/${language}.wav`, track.wav, "audio/wav"),
          upload(`tracks/${runId}/${language}.mp3`, track.mp3, "audio/mpeg"),
        ]);
        return { wavUrl, mp3Url, report: { ...track.report, lines: placed.length } };
      }),
    outcome: (r) => ({ output: r.wavUrl }),
  });
  for (const r of open)
    await recordBlock(new Blocked("G10", `Line ${r.line.n} hasn't passed. Its slot is silent in the track.`, r.line.n, language), runId, r.unit.id);
  await db()
    .update(t.runLanguage)
    .set({
      state: stopped ? "stopped" : "finished",
      wavUrl: made.wavUrl,
      mp3Url: made.mp3Url,
      track: made.report,
      ratesAfter: await ratesFor(run.workspaceId, language),
      finishedAt: now(),
    })
    .where(and(eq(t.runLanguage.runId, runId), eq(t.runLanguage.language, language)));
  return open.filter((r) => r.unit.state === "needs-person").map((r) => r.unit.id);
}

export async function closeRun(runId: string): Promise<void> {
  "use step";
  const [left] = await db()
    .select({ n: sql<number>`count(*)::int` })
    .from(t.unit)
    .where(and(eq(t.unit.runId, runId), eq(t.unit.state, "queued")));
  await db()
    .update(t.run)
    .set({ state: (left?.n ?? 0) > 0 ? "stopped" : "finished", finishedAt: now() })
    .where(eq(t.run.id, runId));
}

export async function failLine(unitId: string, why: string): Promise<Settled> {
  "use step";
  const u = await loadUnit(unitId);
  await toPerson(u, "provider-unavailable", why);
  return "needs-person";
}

/** A reworded line that met a spend limit goes back to the person, who can send it again later. */
export async function askAgain(unitId: string): Promise<void> {
  "use step";
  const u = await loadUnit(unitId);
  await toPerson(u, "spend-limit", "The new wording is waiting on a spend limit. Send it again later.");
}

/** The overlap is checked again here, because this is the step that puts the take in the track. */
export async function approveStep(unitId: string, name: string, allowOverlap = false): Promise<{ runId: string; language: string } | null> {
  "use step";
  const u = await loadUnit(unitId);
  if (u.unit.state !== "needs-person") return null;
  const { takes } = await history(unitId);
  const best = takes.at(-1);
  if (!best) return null;
  const [next] = await db().select().from(t.line).where(and(eq(t.line.runId, u.run.id), gt(t.line.n, u.line.n))).orderBy(asc(t.line.n)).limit(1);
  const overlap = overlapOf(u.line, best.measurement?.speechMs ?? 0, next);
  if (overlap && !allowOverlap) return null;
  await setState(unitId, u.run.id, "approved-by-person", `${name} approved take ${best.number}.${overlap ? ` ${copy.line.overlaps(overlap.ms, overlap.next)}` : ""}`, {
    keptTakeId: best.id,
    approvedBy: name,
    settledAt: now(),
  });
  return { runId: u.run.id, language: u.unit.language };
}

export async function placeOf(unitId: string): Promise<{ runId: string; language: string; takes: number }> {
  "use step";
  const u = await loadUnit(unitId);
  return { runId: u.run.id, language: u.unit.language, takes: (await history(unitId)).takes.length };
}
