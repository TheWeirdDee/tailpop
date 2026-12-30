import { and, count, eq, gt, inArray, sql } from "drizzle-orm";
import { start } from "workflow/api";
import { languageName } from "@/config/languages";
import { policy } from "@/config/policy";
import { db, oneAtATime } from "@/lib/db/client";
import { newId, recordBlock, runCap } from "@/lib/db/log";
import * as t from "@/lib/db/schema";
import { Blocked, fingerprint, guardLanguage, guardRights, guardVisitor, guardVisitorSentence } from "@/lib/guardrails";
import type { ScriptLine } from "@/lib/intake/script";
import { Settings, type Rights } from "@/lib/records/settings";
import type { z } from "zod";
import { runWorkflow, tryWorkflow } from "./workflows";

interface NewRun {
  workspaceId: string;
  kind: "full" | "try";
  title: string;
  rights: Rights;
  settings: z.input<typeof Settings>;
  lines: ScriptLine[];
  capUsd: number;
  visitor?: string;
}

async function insertRun(input: NewRun) {
  guardRights(input.rights);
  const settings = Settings.parse({ ...input.settings, checks: policy.checksVersion });
  settings.languages.forEach(guardLanguage);
  const id = newId("run");
  const units = settings.languages.flatMap((language) =>
    input.lines.map((l) => ({
      id: `${id}.${language}.${l.line}`,
      runId: id,
      language,
      n: l.line,
      supplied: l.supplied[language] ?? null,
    })),
  );
  const { visitor } = input;
  const row = { id, workspaceId: input.workspaceId, kind: input.kind, title: input.title, rights: input.rights, settings, capUsd: input.capUsd };
  const lines = [
    db().insert(t.line).values(
      input.lines.map((l) => ({
        runId: id,
        n: l.line,
        startMs: l.startMs,
        endMs: l.endMs,
        speaker: l.speaker,
        approved: l.text,
        approvedHash: fingerprint(l.text),
      })),
    ),
    db().insert(t.unit).values(units),
  ] as const;
  if (!visitor) await db().batch([db().insert(t.run).values(row), ...lines]);
  else
    try {
      await db().batch([oneAtATime("visitor runs"), visitorRun({ ...row, visitor }), ...lines]);
    } catch (error) {
      if (!lostItsRun(error)) throw error;
      const use = await visitorUse(visitor);
      guardVisitor(use.thisHour, use.running);
      throw new Blocked("G3", "Too many live runs were started at once.");
    }
  return { id, units };
}

const hourAgo = sql`now() - interval '1 hour'`;
/**
 * A run holds its place for as long as it is doing something, however old it is. One that has written nothing for ten minutes has died:
 * the longest a live step can stay quiet, waiting out a provider's limits, is under six.
 */
const alive = sql`run.kind = 'try' and run.state = 'running' and greatest(
  run.created_at,
  (select max(created_at) from line_event where run_id = run.id),
  (select max(created_at) from tool_call where run_id = run.id)
) > now() - interval '10 minutes'`;

/** Adds the run only while both visitor limits have room. The limits are read in the same statement that takes the place. */
const visitorRun = (run: { id: string; workspaceId: string; kind: string; title: string; rights: Rights; settings: Settings; capUsd: number; visitor: string }) =>
  db().execute(sql`
    insert into run (id, workspace_id, kind, title, rights, settings, cap_usd, visitor)
    select ${run.id}, ${run.workspaceId}, ${run.kind}, ${run.title}, ${JSON.stringify(run.rights)}::jsonb, ${JSON.stringify(run.settings)}::jsonb, ${run.capUsd}::float8, ${run.visitor}
    where (select count(*) from run where visitor = ${run.visitor} and created_at > ${hourAgo}) < ${policy.visitor.takesPerHour}
      and (select count(*) from run where ${alive}) < ${policy.visitor.running}`);

/** When no run was added, its lines have nothing to belong to, so Postgres refuses them and undoes the whole batch. */
function lostItsRun(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  return ("code" in error && error.code === "23503") || lostItsRun(error.cause);
}

/** A run whose workflow never started is closed, so it doesn't hold a place or look alive. */
async function launch(runId: string, begin: () => Promise<unknown>) {
  try {
    await begin();
  } catch (error) {
    await db().update(t.run).set({ state: "failed" }).where(eq(t.run.id, runId));
    throw error;
  }
}

export async function startRun(input: Omit<NewRun, "kind" | "visitor">) {
  const { id } = await insertRun({ ...input, kind: "full", capUsd: Math.min(input.capUsd, runCap()) });
  await launch(id, () => start(runWorkflow, [id]));
  return id;
}

export interface TryInput {
  workspaceId: string;
  visitor: string;
  text: string;
  language: string;
  slotMs: number;
  /** The kept wording of a saved line, when a visitor retakes it. */
  source?: { runId: string; line: number; written: string | null; rights: Rights };
}

export async function visitorUse(visitor: string) {
  const [[mine], [running]] = await Promise.all([
    db().select({ n: count() }).from(t.run).where(and(eq(t.run.visitor, visitor), gt(t.run.createdAt, hourAgo))),
    db().select({ n: count() }).from(t.run).where(alive),
  ]);
  return { thisHour: mine?.n ?? 0, running: running?.n ?? 0 };
}

export async function startTry(input: TryInput) {
  try {
    guardVisitorSentence(input.source ? "" : input.text);
    const use = await visitorUse(input.visitor);
    guardVisitor(use.thisHour, use.running);
    const { id, units } = await insertRun({
      workspaceId: input.workspaceId,
      kind: "try",
      title: input.text.slice(0, 80),
      rights: input.source?.rights ?? { statement: "Typed by a visitor", confirmed: true, url: null, fiction: false },
      settings: {
        languages: [input.language],
        takeLimit: policy.takesPerLine.visitor,
        reuseTakes: false,
        source: input.source ? { runId: input.source.runId, language: input.language, line: input.source.line } : null,
      },
      lines: [
        {
          line: 1,
          startMs: 0,
          endMs: input.slotMs,
          speaker: "",
          text: input.text,
          supplied: input.source?.written ? { [input.language]: input.source.written } : {},
        },
      ],
      capUsd: policy.visitor.dayCapUsd,
      visitor: input.visitor,
    });
    const unit = units[0];
    if (!unit) throw new Error(`No line for ${languageName(input.language)}`);
    await launch(id, () => start(tryWorkflow, [id, unit.id]));
    return id;
  } catch (error) {
    if (error instanceof Blocked) await recordBlock(error, null);
    throw error;
  }
}

/** Lines stopped by a spend limit go back in the queue when the limit is raised. */
export async function resumeRun(runId: string, capUsd: number): Promise<"resumed" | "not-stopped" | "over-limit"> {
  if (capUsd > runCap()) return "over-limit";
  const [run] = await db()
    .update(t.run)
    .set({ capUsd, state: "running", finishedAt: null })
    .where(and(eq(t.run.id, runId), inArray(t.run.state, ["stopped"])))
    .returning({ id: t.run.id });
  if (!run) return "not-stopped";
  try {
    await start(runWorkflow, [runId]);
  } catch (error) {
    await db().update(t.run).set({ state: "stopped" }).where(eq(t.run.id, runId));
    throw error;
  }
  return "resumed";
}
