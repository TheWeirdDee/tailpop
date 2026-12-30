import { and, count, eq, gt, inArray } from "drizzle-orm";
import { start } from "workflow/api";
import { languageName } from "@/config/languages";
import { policy } from "@/config/policy";
import { db } from "@/lib/db/client";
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
  await db().batch([
    db().insert(t.run).values({
      id,
      workspaceId: input.workspaceId,
      kind: input.kind,
      title: input.title,
      rights: input.rights,
      settings,
      capUsd: input.capUsd,
      visitor: input.visitor ?? null,
    }),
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
  ]);
  return { id, units };
}

export async function startRun(input: Omit<NewRun, "kind" | "visitor">) {
  const { id } = await insertRun({ ...input, kind: "full", capUsd: Math.min(input.capUsd, runCap()) });
  await start(runWorkflow, [id]);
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
  const hourAgo = new Date(Date.now() - 3_600_000).toISOString();
  const fresh = new Date(Date.now() - 6 * 60_000).toISOString();
  const [[mine], [running]] = await Promise.all([
    db().select({ n: count() }).from(t.run).where(and(eq(t.run.visitor, visitor), gt(t.run.createdAt, hourAgo))),
    db().select({ n: count() }).from(t.run).where(and(eq(t.run.kind, "try"), eq(t.run.state, "running"), gt(t.run.createdAt, fresh))),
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
    await start(tryWorkflow, [id, unit.id]);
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
