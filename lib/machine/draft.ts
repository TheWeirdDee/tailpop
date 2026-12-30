import { eq } from "drizzle-orm";
import { policy } from "@/config/policy";
import { chatResidue, lostWords, namesApproved, namesShared, numbersApproved, numbersInvented, numbersMissing, type Expected } from "@/lib/checks/expect";
import { inWords, numbersIn, sayNumber, showNumber } from "@/lib/checks/numbers";
import { edits, fold, termHeard } from "@/lib/checks/text";
import { db } from "@/lib/db/client";
import { now, recordBlock, SpendStop, useTool } from "@/lib/db/log";
import * as t from "@/lib/db/schema";
import { Blocked } from "@/lib/guardrails";
import { dictionary, entriesFor, markUsed, rateOf, respell } from "@/lib/memory";
import { translate, write } from "@/lib/providers";
import { BackReply, backPrompt, DraftReply, draftPrompt, ShorterReply, shorterPrompt } from "@/lib/providers/prompts";
import { Draft, type DictionaryEntry, type Reason, type Route } from "@/lib/records";
import { backTranslatorFor, geminiText, supplied, voiceAt } from "@/lib/router/routes";
import { draftById, takeById, type Loaded } from "./load";

export interface Respelling {
  term: string;
  written: string;
  spoken: string;
}

/** What the next take will say, and on which voice. */
export interface Plan {
  draftId: string;
  spoken: string;
  voice: number;
  respellings: Respelling[];
  /** Set when an earlier take is tightened instead of recorded again. */
  fit: { takeId: string; tempo: number } | null;
  /** A deliberate retake always records fresh audio. */
  fresh: boolean;
  /** Takes already made before a person reworded the line. The take limit starts again after them. */
  base: number;
}

export const budgetFor = async (u: Loaded, voice: number) =>
  Math.max(
    8,
    Math.floor(
      (u.slotMs - policy.timing.slotMarginMs) / 1000 / (await rateOf(u.run.workspaceId, u.unit.language, voiceAt(u.language, voice))),
    ),
  );

export function spokenForm(u: Loaded, written: string, respellings: Respelling[], entries: DictionaryEntry[]): string {
  const text = respell(written, [...respellings, ...entries.filter((e) => e.spoken)]);
  const style = u.settings.numbers[u.unit.language] ?? u.language.numbers;
  return style === "own-language" ? inWords(u.unit.language, text) : style === "english" ? inWords("en", text) : text;
}

export async function expectedFor(u: Loaded, draft: Draft): Promise<Expected> {
  const entries = entriesFor(await dictionary(u.run.workspaceId, u.unit.language), u.line.approved, draft.written);
  const names = new Map(draft.namesRendered.map((n) => [fold(n.term).join(" "), n]));
  for (const e of entries) if (e.kind === "name") names.set(fold(e.term).join(" "), { term: e.term, written: e.written });
  return {
    language: u.unit.language,
    written: draft.written,
    slotMs: u.slotMs,
    numbers: numbersApproved(u.line.approved),
    names: [...names.values()],
    glossary: entries
      .filter((e) => e.kind !== "name" && !/^\d/.test(e.term))
      .map((e) => ({ term: e.term, written: e.kind === "keep" ? e.term : e.written })),
  };
}

/** Everything that can be known to be wrong before any audio is paid for. */
export function textFaults(u: Loaded, draft: Draft, entries: DictionaryEntry[], from: Draft | null = null): { reason: Reason; what: string }[] {
  const faults: { reason: Reason; what: string }[] = [];
  const residue = chatResidue(draft.written);
  if (residue) faults.push({ reason: "chat-residue", what: `it contains the chat phrase "${residue}"` });
  for (const n of numbersMissing(u.unit.language, numbersApproved(u.line.approved), draft.written))
    faults.push({ reason: "wrong-number", what: `the number ${showNumber(n)} is missing` });
  for (const e of entries)
    if (e.kind !== "name" && !/^\d/.test(e.term) && !termHeard(e.kind === "keep" ? e.term : e.written, draft.written))
      faults.push({ reason: "glossary-missing", what: `the term ${e.kind === "keep" ? e.term : e.written} is missing` });
  if (draft.translator.provider !== "supplied") {
    for (const n of numbersInvented(u.unit.language, u.line.approved, draft.written))
      faults.push({ reason: "wrong-number", what: `the number ${showNumber(n)} is not in the English` });
    for (const name of namesApproved(u.line.approved)) {
      const key = fold(name).join("");
      const known = draft.namesRendered.some((n) => fold(n.term).join("").includes(key) && termHeard(n.written, draft.written));
      const near = fold(draft.written).some((w) => edits(w, key) <= Math.floor(key.length / 4));
      if (!known && !near) faults.push({ reason: "wrong-name", what: `the name ${name} is missing` });
    }
  }
  if (from) {
    if (draft.written.length > from.written.length * 0.95)
      faults.push({ reason: "overrun", what: `it has ${draft.written.length} characters and the longer line had ${from.written.length}` });
    if (from.backTranslation && draft.backTranslation) {
      const lost = lostWords(u.line.approved, from.backTranslation, draft.backTranslation);
      if (lost.length) faults.push({ reason: "words-dropped", what: `it lost ${lost.join(", ")}` });
    } else faults.push({ reason: "meaning-changed", what: "nothing could check that it keeps the meaning" });
  }
  return faults;
}

/**
 * Shown to people, and used to see whether a shorter wording lost a fact. When Spitch can't answer, Gemini does.
 * When neither can, it is left empty, and a shorter wording is then refused because nothing checked it.
 */
export async function backTranslate(u: Loaded, text: string, route: Route): Promise<string> {
  if (!text.trim()) return "";
  try {
    return await useTool(u.place, {
      tool: "backTranslate",
      route,
      input: text,
      estimateUsd: 0.002,
      work: async () => {
        if (route.provider === "spitch") {
          const r = await translate(text, u.unit.language, "en");
          return { ...r, english: r.text };
        }
        const r = await write(route, backPrompt(text, u.unit.language), BackReply);
        return { ...r, english: r.value.english };
      },
      outcome: (r) => ({ usd: r.usd, requestId: r.requestId, output: r.english }),
    }).then((r) => r.english);
  } catch (error) {
    if (error instanceof SpendStop) throw error;
    return route.provider === "spitch" ? backTranslate(u, text, geminiText) : "";
  }
}

async function store(u: Loaded, draft: Omit<Draft, "id" | "unitId" | "createdAt" | "numbersRendered">): Promise<Draft> {
  const row = Draft.parse({
    ...draft,
    id: `${u.unit.id}.d${draft.attempt}`,
    unitId: u.unit.id,
    numbersRendered: numbersIn(u.unit.language, draft.written).map(String),
    createdAt: now(),
  });
  await db().insert(t.draft).values({ id: row.id, runId: u.run.id, unitId: u.unit.id, data: row }).onConflictDoNothing();
  return row;
}

export type Drafted = { ok: true; plan: Plan; draft: Draft } | { ok: false; reason: Reason; what: string };

interface Ask {
  voice: number;
  respellings: Respelling[];
  /** The line to shorten, when timing asked for it. */
  shorten?: { from: Draft; overBy: number };
  /** Wording a person typed for this line. */
  given?: string;
  base?: number;
}

/** The wording a stopped line had already reached, so raising the limit doesn't change what it says. */
async function reached(u: Loaded, base: number, last: Draft): Promise<Draft | null> {
  const first = await takeById(`${u.unit.id}.t${base + 1}`);
  if (first) return draftById(first.draftId);
  const entries = entriesFor(await dictionary(u.run.workspaceId, u.unit.language), u.line.approved, last.written);
  return textFaults(u, last, entries).length === 0 ? last : null;
}

/** Writes a line and refuses it until the text itself is right, at most three times. */
export async function draftLine(u: Loaded, ask: Ask): Promise<Drafted> {
  const { language } = u.unit;
  const all = await dictionary(u.run.workspaceId, language);
  const [last] = await db().select().from(t.draft).where(eq(t.draft.unitId, u.unit.id)).then((r) => r.sort((a, b) => b.seq - a.seq));
  const latest = last ? Draft.parse(last.data) : null;
  let attempt = latest?.attempt ?? 0;
  const base = ask.base ?? 0;
  if (latest && !ask.given && !ask.shorten) {
    const draft = await reached(u, base, latest);
    if (draft) return { ok: true, draft, plan: { draftId: draft.id, spoken: draft.spoken, voice: ask.voice, respellings: ask.respellings, fit: null, fresh: false, base } };
  }
  let failed: { reason: Reason; what: string }[] = [];
  let previous: string | null = null;
  const given = ask.given ?? (!ask.shorten && attempt === 0 ? u.unit.supplied : null);
  const budget = ask.shorten
    ? Math.max(8, Math.floor((ask.shorten.from.written.length * 0.96) / ask.shorten.overBy))
    : await budgetFor(u, ask.voice);

  for (let i = 0; i < policy.draftsPerLine; i++) {
    attempt++;
    let written: string;
    let names: Draft["namesRendered"];
    let translator: Route;
    if (given) {
      written = given.normalize("NFC");
      names = namesShared(u.line.approved, written);
      translator = supplied;
    } else {
      translator = geminiText;
      const terms = entriesFor(all, u.line.approved, "");
      const shorten = ask.shorten;
      const reply = await useTool(u.place, {
        tool: "translate",
        route: geminiText,
        input: u.line.approved,
        estimateUsd: 0.002,
        work: async () => {
          if (!shorten)
            return write(
              geminiText,
              draftPrompt({ approved: u.line.approved, language, budgetChars: budget, terms, failed: failed.map((f) => f.what), previous }),
              DraftReply,
            );
          const keep = [...shorten.from.namesRendered.map((n) => n.written), ...shorten.from.numbersRendered.map((n) => showNumber(Number(n)))];
          const r = await write(
            geminiText,
            shorterPrompt({ approved: u.line.approved, written: shorten.from.written, language, budgetChars: budget, keep, failed: failed.map((f) => f.what) }),
            ShorterReply,
          );
          return { ...r, value: { written: r.value.written, names: shorten.from.namesRendered } };
        },
        outcome: (r) => ({ usd: r.usd, requestId: r.requestId, output: r.value.written }),
      });
      written = reply.value.written.normalize("NFC").trim();
      const listed = reply.value.names.filter((n) => /^\p{Lu}[^\d]+$/u.test(n.term) && u.line.approved.includes(n.term));
      names = [...listed, ...namesShared(u.line.approved, written).filter((s) => !listed.some((n) => n.term.includes(s.term)))];
    }
    const entries = entriesFor(all, u.line.approved, written);
    const spoken = spokenForm(u, written, ask.respellings, entries);
    const draft = await store(u, {
      attempt,
      translator,
      written,
      spoken,
      glossaryUsed: entries.map((e) => e.term),
      namesRendered: names,
      budgetChars: budget,
      backTranslation: (await backTranslate(u, written, backTranslatorFor(translator.provider))) || null,
    });
    failed = textFaults(u, draft, entries, ask.shorten?.from);
    if (failed.length === 0) {
      await markUsed(entries.filter((e) => e.spoken), u.run.id, u.unit.id);
      return { ok: true, draft, plan: { draftId: draft.id, spoken, voice: ask.voice, respellings: ask.respellings, fit: null, fresh: Boolean(ask.shorten ?? ask.given), base } };
    }
    if (failed[0]?.reason === "chat-residue")
      await recordBlock(new Blocked("G8", `Draft refused: ${failed[0].what}.`, u.line.n, language), u.run.id, u.unit.id);
    previous = written;
    if (given) break;
  }
  return { ok: false, reason: failed[0]?.reason ?? "meaning-changed", what: failed.map((f) => f.what).join("; ") };
}

export const numberRespellings = (language: string, written: string, numbers: number[]): Respelling[] =>
  [...written.matchAll(/\d[\d,\u00a0\u202f]*\d|\d/g)].flatMap((m) => {
    const n = Number(m[0].replace(/\D/g, ""));
    return numbers.includes(n) ? [{ term: m[0], written: m[0], spoken: sayNumber(language, n) }] : [];
  });
