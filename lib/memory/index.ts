import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import type { Voice } from "@/config/languages";
import { languageByCode } from "@/config/languages";
import { fold } from "@/lib/checks/text";
import { db } from "@/lib/db/client";
import { newId } from "@/lib/db/log";
import * as t from "@/lib/db/schema";
import { DictionaryEntry, type Term } from "@/lib/records";
import type { Rates } from "@/lib/records/settings";

export async function dictionary(workspaceId: string, language?: string): Promise<DictionaryEntry[]> {
  const rows = await db()
    .select()
    .from(t.dictionaryEntry)
    .where(
      and(
        eq(t.dictionaryEntry.workspaceId, workspaceId),
        isNull(t.dictionaryEntry.deletedAt),
        language ? eq(t.dictionaryEntry.language, language) : undefined,
      ),
    )
    .orderBy(desc(t.dictionaryEntry.createdAt));
  return rows.map((r) => DictionaryEntry.parse({ ...(r.data as object), uses: r.uses }));
}

const holds = (text: string, term: string) => ` ${fold(text).join(" ")} `.includes(` ${fold(term).join(" ")} `);

export const entriesFor = (entries: DictionaryEntry[], approved: string, written: string) =>
  entries.filter((e) => holds(approved, e.term) || holds(written, e.written));

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Swaps each written form for its spoken form, whole words only. */
export function respell(text: string, pairs: { written: string; spoken: string | null }[]): string {
  let out = text.normalize("NFC");
  for (const p of pairs) {
    if (!p.spoken) continue;
    const written = escape(p.written.normalize("NFC"));
    out = out.replace(new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])${written}(?![\\p{L}\\p{M}\\p{N}])`, "giu"), p.spoken);
  }
  return out;
}

export async function save(
  workspaceId: string,
  language: string,
  term: Term,
  source: DictionaryEntry["source"],
  confirmedBy: string,
  unitId: string | null = null,
) {
  const entry = DictionaryEntry.parse({ id: newId("word"), workspaceId, language, ...term, source, confirmedBy, uses: 0 });
  const saved = await db()
    .insert(t.dictionaryEntry)
    .values({ id: entry.id, workspaceId, language, term: term.term, data: entry })
    .onConflictDoUpdate({
      target: [t.dictionaryEntry.workspaceId, t.dictionaryEntry.language, t.dictionaryEntry.term],
      targetWhere: isNull(t.dictionaryEntry.deletedAt),
      set: { data: entry },
      /** A person's entry is never replaced by a machine's. */
      setWhere: source.type === "learned" ? sql`${t.dictionaryEntry.data}->>'confirmedBy' = 'Machine'` : undefined,
    })
    .returning({ id: t.dictionaryEntry.id });
  if (saved[0])
    await db().insert(t.dictionaryChange).values({
      workspaceId,
      entryId: saved[0].id,
      runId: source.type === "learned" ? source.runId : null,
      unitId,
      action: source.type,
      data: entry,
    });
}

export async function markUsed(entries: DictionaryEntry[], runId: string, unitId: string) {
  if (entries.length === 0) return;
  await db()
    .update(t.dictionaryEntry)
    .set({ uses: sql`${t.dictionaryEntry.uses} + 1` })
    .where(inArray(t.dictionaryEntry.id, entries.map((e) => e.id)));
  await db().insert(t.dictionaryChange).values(
    entries.map((e) => ({ workspaceId: e.workspaceId, entryId: e.id, runId, unitId, action: "used" as const, data: e })),
  );
}

const seedCharacters = (voice: Voice) => voice.ratedOn * 55;

export async function rateOf(workspaceId: string, language: string, voice: Voice): Promise<number> {
  const [row] = await db()
    .select()
    .from(t.speakingRate)
    .where(and(eq(t.speakingRate.workspaceId, workspaceId), eq(t.speakingRate.language, language), eq(t.speakingRate.model, voice.model)));
  const seed = seedCharacters(voice);
  return ((row?.seconds ?? 0) + seed * voice.secondsPerChar) / ((row?.characters ?? 0) + seed);
}

/** Kept takes join the test takes in a running total, so one odd take can't swing the budget. */
export async function addRate(workspaceId: string, language: string, model: string, seconds: number, characters: number) {
  await db()
    .insert(t.speakingRate)
    .values({ workspaceId, language, model, seconds, characters, takes: 1 })
    .onConflictDoUpdate({
      target: [t.speakingRate.workspaceId, t.speakingRate.language, t.speakingRate.model],
      set: {
        seconds: sql`${t.speakingRate.seconds} + ${seconds}`,
        characters: sql`${t.speakingRate.characters} + ${characters}`,
        takes: sql`${t.speakingRate.takes} + 1`,
      },
    });
}

export async function ratesFor(workspaceId: string, language: string): Promise<Rates> {
  const voices = languageByCode(language)?.voices ?? [];
  const rows = await db()
    .select()
    .from(t.speakingRate)
    .where(and(eq(t.speakingRate.workspaceId, workspaceId), eq(t.speakingRate.language, language)));
  return Promise.all(
    voices.map(async (v) => ({
      model: v.model,
      secondsPerChar: Number((await rateOf(workspaceId, language, v)).toFixed(4)),
      takes: v.ratedOn + (rows.find((r) => r.model === v.model)?.takes ?? 0),
    })),
  );
}
