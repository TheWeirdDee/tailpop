import { and, asc, count, desc, eq, inArray, isNotNull, sql } from "drizzle-orm";
import { cache } from "react";
import { languageByCode, languages } from "@/config/languages";
import { policy } from "@/config/policy";
import { overlapOf, type Overlap } from "@/lib/checks/overlap";
import { dictionary, ratesFor } from "@/lib/memory";
import {
  Draft, GuardrailEvent, Hearing, LineState, RetakePlan, Review, RouteDecision, Take, ToolCall, Verdict, type Reason,
} from "@/lib/records";
import { Rates, Rights, Settings, Track } from "@/lib/records/settings";
import { db } from "./client";
import * as t from "./schema";

const Peaks = (value: unknown): number[] =>
  Array.isArray(value) ? value.filter((v): v is number => typeof v === "number") : [];

export type Shown =
  | "queued" | "drafting" | "voicing" | "listening" | "retaking" | "passed" | "passedOnRetake"
  | "listenersDisagree" | "needsPerson" | "approvedByPerson";

/** The words on screen are derived from the stored state, never stored themselves. */
export function shownState(state: string, takes: number, disagreed = false): Shown {
  switch (LineState.parse(state)) {
    case "queued": return "queued";
    case "drafting": return takes > 0 ? "retaking" : "drafting";
    case "voicing": return takes > 0 ? "retaking" : "voicing";
    case "deciding": return disagreed ? "listenersDisagree" : "listening";
    case "measuring":
    case "listening":
    case "relistening": return "listening";
    case "passed": return takes > 1 ? "passedOnRetake" : "passed";
    case "needs-person": return disagreed ? "listenersDisagree" : "needsPerson";
    case "approved-by-person": return "approvedByPerson";
  }
}

export interface TakeView {
  take: Take;
  peaks: number[];
  hearings: Hearing[];
  verdict: Verdict | null;
  decision: RouteDecision | null;
  plan: RetakePlan | null;
}

export interface BoardLine {
  unitId: string;
  n: number;
  startMs: number;
  endMs: number;
  approved: string;
  written: string | null;
  /** Written forms of the names this line must say. */
  names: string[];
  state: Shown;
  raw: string;
  reason: Reason | null;
  disagreed: boolean;
  approvedBy: string | null;
  /** How far the kept take, or the last one, talks over the line after it. */
  overlap: Overlap | null;
  takes: TakeView[];
  kept: TakeView | null;
}

const settledPass = (l: BoardLine) => l.raw === "passed" || l.raw === "approved-by-person";

export function totals(lines: BoardLine[]) {
  const all = lines.flatMap((l) => l.takes);
  const reasons: Partial<Record<Reason, number>> = {};
  for (const v of all) for (const r of v.verdict?.outcome === "rejected" ? v.verdict.reasons : []) reasons[r] = (reasons[r] ?? 0) + 1;
  return {
    lines: lines.length,
    firstTake: lines.filter((l) => l.raw === "passed" && l.takes.length === 1).length,
    retake: lines.filter((l) => l.raw === "passed" && l.takes.length > 1).length,
    byPerson: lines.filter((l) => l.raw === "approved-by-person").length,
    needPerson: lines.filter((l) => l.raw === "needs-person").length,
    settled: lines.filter((l) => settledPass(l) || l.raw === "needs-person").length,
    waiting: lines.filter((l) => l.raw === "queued").length,
    takes: all.length,
    reused: all.filter((v) => v.take.reusedFrom).length,
    rejected: all.filter((v) => v.verdict && v.verdict.outcome !== "passed").length,
    retakes: lines.reduce((n, l) => n + Math.max(0, l.takes.length - 1), 0),
    disagreements: all.filter((v) => v.hearings.length === 2 && v.verdict?.outcome === "listeners-disagree").length,
    audioMs: all.reduce((n, v) => n + (v.take.measurement?.durationMs ?? 0), 0),
    keptMs: lines.reduce((n, l) => n + (l.kept?.take.measurement?.speechMs ?? 0), 0),
    reasons,
  };
}

export const boardLines = cache(async (runId: string, language: string): Promise<BoardLine[]> => {
  const units = await db()
    .select({ unit: t.unit, line: t.line })
    .from(t.unit)
    .innerJoin(t.line, and(eq(t.line.runId, t.unit.runId), eq(t.line.n, t.unit.n)))
    .where(and(eq(t.unit.runId, runId), eq(t.unit.language, language)))
    .orderBy(asc(t.unit.n));
  const ids = units.map((u) => u.unit.id);
  if (ids.length === 0) return [];
  const [drafts, takes, hearings, verdicts, decisions, plans] = await Promise.all([
    db().select().from(t.draft).where(inArray(t.draft.unitId, ids)).orderBy(asc(t.draft.seq)),
    db().select().from(t.take).where(inArray(t.take.unitId, ids)).orderBy(asc(t.take.seq)),
    db().select().from(t.hearing).where(inArray(t.hearing.unitId, ids)).orderBy(asc(t.hearing.seq)),
    db().select().from(t.verdict).where(inArray(t.verdict.unitId, ids)),
    db().select().from(t.routeDecision).where(inArray(t.routeDecision.unitId, ids)).orderBy(asc(t.routeDecision.seq)),
    db().select().from(t.retakePlan).where(inArray(t.retakePlan.unitId, ids)),
  ]);
  const heard = hearings.map((r) => Hearing.parse(r.data));
  const judged = verdicts.map((r) => Verdict.parse(r.data));
  const decided = decisions.map((r) => RouteDecision.parse(r.data));
  const written = drafts.map((r) => Draft.parse(r.data));
  return units.map(({ unit, line }, i) => {
    const views = takes
      .filter((r) => r.unitId === unit.id)
      .map((r): TakeView => {
        const plan = plans.find((p) => p.id === `${r.id}.p`);
        return {
          take: Take.parse(r.data),
          peaks: Peaks(r.peaks),
          hearings: heard.filter((h) => h.takeId === r.id),
          verdict: judged.find((v) => v.takeId === r.id) ?? null,
          decision: decided.find((d) => d.takeId === r.id && d.rule !== "R10") ?? null,
          plan: plan ? RetakePlan.parse(plan.data) : null,
        };
      });
    const kept = views.find((v) => v.take.id === unit.keptTakeId) ?? null;
    const own = written.filter((d) => d.unitId === unit.id);
    const draft = own.find((d) => d.id === (kept ?? views.at(-1))?.take.draftId) ?? own.at(-1);
    return {
      unitId: unit.id,
      n: line.n,
      startMs: line.startMs,
      endMs: line.endMs,
      approved: line.approved,
      written: draft?.written ?? unit.supplied,
      names: draft?.namesRendered.map((n) => n.written) ?? [],
      state: shownState(unit.state, views.length, unit.disagreed && unit.state === "needs-person"),
      raw: unit.state,
      reason: unit.reason as Reason | null,
      disagreed: unit.disagreed,
      approvedBy: unit.approvedBy,
      overlap: overlapOf(line, (kept ?? views.at(-1))?.take.measurement?.speechMs ?? 0, units[i + 1]?.line),
      takes: views,
      kept,
    };
  });
});

export const draftsOf = async (unitId: string) =>
  (await db().select().from(t.draft).where(eq(t.draft.unitId, unitId)).orderBy(asc(t.draft.seq))).map((r) => Draft.parse(r.data));

export const changesOf = (unitId: string) =>
  db().select().from(t.dictionaryChange).where(eq(t.dictionaryChange.unitId, unitId)).orderBy(asc(t.dictionaryChange.seq));

export const runHead = cache(async (runId: string) => {
  const [[run], tracks] = await Promise.all([
    db().select().from(t.run).where(eq(t.run.id, runId)),
    db().select().from(t.runLanguage).where(eq(t.runLanguage.runId, runId)),
  ]);
  if (!run) return null;
  return {
    ...run,
    rights: Rights.parse(run.rights),
    settings: Settings.parse(run.settings),
    tracks: tracks.map((x) => ({
      ...x,
      track: x.track ? Track.parse(x.track) : null,
      ratesBefore: x.ratesBefore ? Rates.parse(x.ratesBefore) : [],
      ratesAfter: x.ratesAfter ? Rates.parse(x.ratesAfter) : [],
    })),
  };
});
export type RunHead = NonNullable<Awaited<ReturnType<typeof runHead>>>;

export async function runList(workspaceId: string) {
  const runs = await db()
    .select()
    .from(t.run)
    .where(and(eq(t.run.workspaceId, workspaceId), eq(t.run.kind, "full")))
    .orderBy(desc(t.run.createdAt))
    .limit(50);
  if (runs.length === 0) return [];
  const ids = runs.map((r) => r.id);
  const [lines, takes] = await Promise.all([
    db().select({ id: t.line.runId, n: count() }).from(t.line).where(inArray(t.line.runId, ids)).groupBy(t.line.runId),
    db().select({ id: t.take.runId, n: count() }).from(t.take).where(inArray(t.take.runId, ids)).groupBy(t.take.runId),
  ]);
  return runs.map((r) => ({
    id: r.id,
    title: r.title,
    state: r.state,
    createdAt: r.createdAt,
    languages: Settings.parse(r.settings).languages,
    checks: Settings.parse(r.settings).checks,
    lines: lines.find((x) => x.id === r.id)?.n ?? 0,
    takes: takes.find((x) => x.id === r.id)?.n ?? 0,
    spentUsd: r.spentUsd,
  }));
}

const rank: Partial<Record<Reason, number>> = { "wrong-number": 0, "wrong-name": 1, "words-dropped": 2, overrun: 3 };

export interface Example {
  runId: string;
  title: string;
  date: string;
  language: string;
  line: BoardLine;
  rejected: TakeView;
  kept: TakeView;
}

/** Real before-and-after pairs from saved runs, the most telling mistakes first. */
export const examples = cache(async (workspaceId: string): Promise<Example[]> => {
  const rows = await db()
    .select({ unit: t.unit, run: t.run })
    .from(t.unit)
    .innerJoin(t.run, eq(t.run.id, t.unit.runId))
    .where(and(eq(t.run.workspaceId, workspaceId), eq(t.run.kind, "full"), sql`(${t.run.settings}->>'checks')::int >= ${policy.countedFrom}`, isNotNull(t.unit.keptTakeId), sql`${t.unit.keptTakeId} not like '%.t1'`))
    .orderBy(desc(t.run.createdAt))
    .limit(60);
  const out: Example[] = [];
  for (const key of new Set(rows.map((r) => `${r.run.id}|${r.unit.language}`))) {
    const [runId = "", language = ""] = key.split("|");
    const run = rows.find((r) => r.run.id === runId)?.run;
    const wanted = new Set(rows.filter((r) => r.run.id === runId && r.unit.language === language).map((r) => r.unit.id));
    for (const line of await boardLines(runId, language)) {
      const rejected = line.takes.find((v) => v.verdict?.outcome === "rejected");
      if (run && wanted.has(line.unitId) && line.raw === "passed" && line.kept && rejected)
        out.push({ runId, title: run.title, date: run.createdAt, language, line, rejected, kept: line.kept });
    }
  }
  const score = (e: Example) => Math.min(...(e.rejected.verdict?.reasons ?? []).map((r) => rank[r] ?? 9), 9);
  return out.sort((a, b) => score(a) - score(b));
});

/** Without a run, only reviews of public runs count, so a private workspace can't change a public label. */
export const reviewsOf = cache(async (runId?: string) => {
  const rows = await db()
    .select({ data: t.review.data })
    .from(t.review)
    .innerJoin(t.run, eq(t.run.id, t.review.runId))
    .where(runId ? eq(t.run.id, runId) : eq(t.run.workspaceId, process.env.TAILPOP_PUBLIC_WORKSPACE ?? ""))
    .orderBy(asc(t.review.seq));
  return rows.map((r) => Review.parse(r.data));
});

export interface Label {
  kind: "human" | "machine";
  names: string[];
  lines: number;
}

/** Says that reviewers have answered, never that they were verified. */
export const labels = cache(async (runId?: string): Promise<Record<string, Label>> => {
  const reviews = await reviewsOf(runId);
  return Object.fromEntries(
    languages.map((l) => {
      const own = reviews.filter((r) => r.language === l.code && r.answer !== "not-sure");
      const names = [...new Set(own.map((r) => r.reviewer))];
      return [l.code, { kind: names.length ? "human" : "machine", names, lines: new Set(own.map((r) => `${r.runId}:${r.line}`)).size }];
    }),
  );
});

export async function traceOf(runId: string) {
  const [events, decisions, calls, blocks, changes, drafts, takes, hearings, verdicts, plans, units] = await Promise.all([
    db().select().from(t.lineEvent).where(eq(t.lineEvent.runId, runId)).orderBy(asc(t.lineEvent.seq)),
    db().select().from(t.routeDecision).where(eq(t.routeDecision.runId, runId)).orderBy(asc(t.routeDecision.seq)),
    db().select().from(t.toolCall).where(eq(t.toolCall.runId, runId)).orderBy(asc(t.toolCall.seq)),
    db().select().from(t.guardrailEvent).where(eq(t.guardrailEvent.runId, runId)).orderBy(asc(t.guardrailEvent.seq)),
    db().select().from(t.dictionaryChange).where(eq(t.dictionaryChange.runId, runId)).orderBy(asc(t.dictionaryChange.seq)),
    db().select().from(t.draft).where(eq(t.draft.runId, runId)).orderBy(asc(t.draft.seq)),
    db().select().from(t.take).where(eq(t.take.runId, runId)).orderBy(asc(t.take.seq)),
    db().select().from(t.hearing).where(eq(t.hearing.runId, runId)).orderBy(asc(t.hearing.seq)),
    db().select().from(t.verdict).where(eq(t.verdict.runId, runId)).orderBy(asc(t.verdict.seq)),
    db().select().from(t.retakePlan).where(eq(t.retakePlan.runId, runId)).orderBy(asc(t.retakePlan.seq)),
    db().select({ id: t.unit.id, n: t.unit.n, language: t.unit.language }).from(t.unit).where(eq(t.unit.runId, runId)),
  ]);
  const at = (rows: { data: unknown; createdAt: string; unitId: string | null }[], schema: string) =>
    rows.map((r) => ({ schema, data: r.data, at: r.createdAt, unitId: r.unitId }));
  return {
    units,
    events,
    decisions: decisions.map((r) => RouteDecision.parse(r.data)),
    calls: calls.map((r) => ToolCall.parse(r.data)),
    blocks: blocks.map((r) => ({ ...GuardrailEvent.parse(r.data), unitId: r.unitId })),
    changes,
    records: [
      ...at(drafts, "Draft"), ...at(takes, "Take"), ...at(hearings, "Hearing"), ...at(verdicts, "Verdict"),
      ...at(plans, "RetakePlan"), ...at(decisions, "RouteDecision"),
    ].sort((a, b) => a.at.localeCompare(b.at)),
  };
}

/** Rows a visitor may see: the public workspace, plus their own when they hold its key. */
const inWorkspaces = (ids: string[]) => inArray(t.run.workspaceId, ids);

export async function toolLog(workspaces: string[], filter: { tool?: string; provider?: string; status?: string }) {
  const where = and(
    inWorkspaces(workspaces),
    filter.tool ? sql`${t.toolCall.data}->>'tool' = ${filter.tool}` : undefined,
    filter.provider ? sql`${t.toolCall.data}->>'provider' = ${filter.provider}` : undefined,
    filter.status ? sql`${t.toolCall.data}->>'status' = ${filter.status}` : undefined,
  );
  const ms = sql`extract(epoch from ((${t.toolCall.data}->>'finishedAt')::timestamptz - (${t.toolCall.data}->>'startedAt')::timestamptz)) * 1000`;
  const tool = sql<string>`${t.toolCall.data}->>'tool'`;
  const provider = sql<string>`${t.toolCall.data}->>'provider'`;
  const [rows, speeds] = await Promise.all([
    db().select({ data: t.toolCall.data }).from(t.toolCall).innerJoin(t.run, eq(t.run.id, t.toolCall.runId)).where(where).orderBy(desc(t.toolCall.seq)).limit(200),
    db()
      .select({
        tool,
        provider,
        n: count(),
        p50: sql<number>`percentile_cont(0.5) within group (order by ${ms})::float`,
        p95: sql<number>`percentile_cont(0.95) within group (order by ${ms})::float`,
        slowest: sql<number>`max(${ms})::float`,
        failed: sql<number>`count(*) filter (where ${t.toolCall.data}->>'status' <> 'ok')::int`,
        usd: sql<number>`sum((${t.toolCall.data}->>'costUsd')::float)::float`,
      })
      .from(t.toolCall)
      .innerJoin(t.run, eq(t.run.id, t.toolCall.runId))
      .where(inWorkspaces(workspaces))
      .groupBy(tool, provider)
      .orderBy(tool, provider),
  ]);
  return { rows: rows.map((r) => ToolCall.parse(r.data)), speeds };
}

export async function blockLog(workspaces: string[]) {
  const rows = await db()
    .select({ data: t.guardrailEvent.data })
    .from(t.guardrailEvent)
    .leftJoin(t.run, eq(t.run.id, t.guardrailEvent.runId))
    .where(sql`${t.guardrailEvent.runId} is null or ${inWorkspaces(workspaces)}`)
    .orderBy(desc(t.guardrailEvent.seq))
    .limit(500);
  return rows.map((r) => GuardrailEvent.parse(r.data));
}

export async function memoryOf(workspaceId: string) {
  const [entries, rates, runs] = await Promise.all([
    dictionary(workspaceId),
    Promise.all(languages.map(async (l) => ({ language: l.code, rates: await ratesFor(workspaceId, l.code) }))),
    runList(workspaceId),
  ]);
  return { entries, rates, comparison: await compare(runs) };
}

/** The first two finished runs of one script in one language. */
async function compare(runs: Awaited<ReturnType<typeof runList>>) {
  const oldest = [...runs].reverse().filter((r) => r.state === "finished" && r.checks >= policy.countedFrom);
  for (const first of oldest)
    for (const language of first.languages) {
      const second = oldest.find((r) => r.title === first.title && r.checks === first.checks && r.createdAt > first.createdAt && r.languages.includes(language));
      if (!second) continue;
      const [a, b, used] = await Promise.all([
        boardLines(first.id, language),
        boardLines(second.id, language),
        db()
          .select({ id: t.dictionaryChange.entryId })
          .from(t.dictionaryChange)
          .where(and(eq(t.dictionaryChange.runId, second.id), eq(t.dictionaryChange.action, "used"))),
      ]);
      return {
        language: languageByCode(language)?.name ?? language,
        first: { id: first.id, ...totals(a) },
        second: { id: second.id, ...totals(b) },
        used: new Set(used.map((u) => u.id)).size,
      };
    }
  return null;
}

export async function findRecord(id: string, workspaces: string[]) {
  const tables = { Draft: t.draft, Hearing: t.hearing, Verdict: t.verdict, RetakePlan: t.retakePlan, RouteDecision: t.routeDecision, ToolCall: t.toolCall, Take: t.take } as const;
  for (const [schema, table] of Object.entries(tables)) {
    const [row] = await db()
      .select({ data: table.data })
      .from(table)
      .innerJoin(t.run, eq(t.run.id, table.runId))
      .where(and(eq(table.id, id), inWorkspaces(workspaces)));
    if (row) return { schema, data: row.data };
  }
  return null;
}

/** The newest record of each kind from a full public run, for the page that explains the shapes. */
export async function exampleRecords(workspaceId: string): Promise<Record<string, unknown>> {
  const tables = { Draft: t.draft, Take: t.take, Hearing: t.hearing, Verdict: t.verdict, RetakePlan: t.retakePlan, RouteDecision: t.routeDecision, ToolCall: t.toolCall, GuardrailEvent: t.guardrailEvent, Review: t.review } as const;
  const found = await Promise.all(
    Object.entries(tables).map(async ([name, table]) => {
      const [row] = await db()
        .select({ data: table.data })
        .from(table)
        .innerJoin(t.run, eq(t.run.id, table.runId))
        .where(and(eq(t.run.workspaceId, workspaceId), eq(t.run.kind, "full")))
        .orderBy(desc(table.seq))
        .limit(1);
      return [name, row?.data] as const;
    }),
  );
  const out: Record<string, unknown> = Object.fromEntries(found);
  const take = Take.safeParse(out.Take);
  return { ...out, Measurement: take.success ? take.data.measurement : null, DictionaryEntry: (await dictionary(workspaceId))[0] };
}

export async function visitorTakes(runId: string, language: string, n: number) {
  const rows = await db()
    .select()
    .from(t.run)
    .where(and(eq(t.run.kind, "try"), sql`${t.run.settings}->'source'->>'runId' = ${runId}`, sql`${t.run.settings}->'source'->>'language' = ${language}`, sql`(${t.run.settings}->'source'->>'line')::int = ${n}`))
    .orderBy(desc(t.run.createdAt))
    .limit(5);
  return Promise.all(rows.map(async (r) => ({ id: r.id, state: r.state, createdAt: r.createdAt, lines: await boardLines(r.id, language) })));
}
