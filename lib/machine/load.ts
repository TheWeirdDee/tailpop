import { and, asc, eq } from "drizzle-orm";
import { languageByCode } from "@/config/languages";
import { db } from "@/lib/db/client";
import * as t from "@/lib/db/schema";
import { guardApproved } from "@/lib/guardrails";
import { Draft, Hearing, Take, Verdict } from "@/lib/records";
import { Settings } from "@/lib/records/settings";
import type { Lane } from "@/lib/db/log";

/** Everything a step needs about one line. The approved English is checked against its fingerprint every time. */
export async function loadUnit(unitId: string) {
  const [row] = await db()
    .select({ unit: t.unit, line: t.line, run: t.run })
    .from(t.unit)
    .innerJoin(t.run, eq(t.run.id, t.unit.runId))
    .innerJoin(t.line, and(eq(t.line.runId, t.unit.runId), eq(t.line.n, t.unit.n)))
    .where(eq(t.unit.id, unitId));
  if (!row) throw new Error(`No line ${unitId}`);
  const language = languageByCode(row.unit.language);
  if (!language) throw new Error(`${row.unit.language} isn't offered`);
  guardApproved(row.line.n, row.line.approved, row.line.approvedHash);
  const lane: Lane = row.run.kind === "try" ? "visitor" : "run";
  return {
    ...row,
    language,
    settings: Settings.parse(row.run.settings),
    slotMs: row.line.endMs - row.line.startMs,
    place: { runId: row.run.id, unitId, lane },
  };
}
export type Loaded = Awaited<ReturnType<typeof loadUnit>>;

export async function history(unitId: string) {
  const [drafts, takes, hearings, verdicts] = await Promise.all([
    db().select().from(t.draft).where(eq(t.draft.unitId, unitId)).orderBy(asc(t.draft.seq)),
    db().select().from(t.take).where(eq(t.take.unitId, unitId)).orderBy(asc(t.take.seq)),
    db().select().from(t.hearing).where(eq(t.hearing.unitId, unitId)).orderBy(asc(t.hearing.seq)),
    db().select().from(t.verdict).where(eq(t.verdict.unitId, unitId)).orderBy(asc(t.verdict.seq)),
  ]);
  return {
    drafts: drafts.map((r) => Draft.parse(r.data)),
    takes: takes.map((r) => Take.parse(r.data)),
    hearings: hearings.map((r) => Hearing.parse(r.data)),
    verdicts: verdicts.map((r) => Verdict.parse(r.data)),
  };
}

export async function draftById(id: string) {
  const [row] = await db().select().from(t.draft).where(eq(t.draft.id, id));
  if (!row) throw new Error(`No draft ${id}`);
  return Draft.parse(row.data);
}

export async function takeById(id: string) {
  const [row] = await db().select().from(t.take).where(eq(t.take.id, id));
  return row ? Take.parse(row.data) : null;
}
