import { and, eq, sql } from "drizzle-orm";
import { policy } from "@/config/policy";
import type { LineState, Route, ToolName } from "@/lib/records";
import { GuardrailEvent, ToolCall } from "@/lib/records";
import { Blocked } from "@/lib/guardrails";
import { ProviderError } from "@/lib/providers/http";
import { db } from "./client";
import * as t from "./schema";

export const newId = (prefix: string) => `${prefix}_${crypto.randomUUID().replaceAll("-", "").slice(0, 20)}`;
export const now = () => new Date().toISOString();
export const today = () => now().slice(0, 10);

export type Lane = "run" | "visitor";

export class SpendStop extends Error {
  constructor(readonly which: "run" | "day") {
    super(which === "run" ? "This run's spend limit is reached." : "Today's spend limit is reached.");
    this.name = "SpendStop";
  }
}

const capOf = (name: string, fallback: number) => {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value > 0 ? value : fallback;
};
export const dayCap = (lane: Lane) =>
  lane === "visitor" ? policy.visitor.dayCapUsd : capOf("TAILPOP_DAY_CAP_USD", policy.dayCapUsd);
export const runCap = () => capOf("TAILPOP_RUN_CAP_USD", policy.runCapUsd);

/** Both limits are checked and raised in single conditional updates, so parallel lines can't overshoot. */
export async function reserve(runId: string, lane: Lane, usd: number) {
  const held = await db()
    .update(t.run)
    .set({ spentUsd: sql`${t.run.spentUsd} + ${usd}` })
    .where(and(eq(t.run.id, runId), sql`${t.run.spentUsd} + ${usd} <= ${t.run.capUsd}`))
    .returning({ id: t.run.id });
  if (held.length === 0) throw new SpendStop("run");
  const cap = dayCap(lane);
  const day = await db()
    .insert(t.spend)
    .values({ day: today(), lane, usd })
    .onConflictDoUpdate({
      target: [t.spend.day, t.spend.lane],
      set: { usd: sql`${t.spend.usd} + ${usd}` },
      setWhere: sql`${t.spend.usd} + ${usd} <= ${cap}`,
    })
    .returning({ usd: t.spend.usd });
  if (day.length === 0) {
    await db().update(t.run).set({ spentUsd: sql`${t.run.spentUsd} - ${usd}` }).where(eq(t.run.id, runId));
    throw new SpendStop("day");
  }
}

export async function adjust(runId: string, lane: Lane, difference: number) {
  if (Math.abs(difference) < 1e-9) return;
  await db().update(t.run).set({ spentUsd: sql`greatest(0, ${t.run.spentUsd} + ${difference})` }).where(eq(t.run.id, runId));
  await db()
    .insert(t.spend)
    .values({ day: today(), lane, usd: Math.max(0, difference) })
    .onConflictDoUpdate({ target: [t.spend.day, t.spend.lane], set: { usd: sql`greatest(0, ${t.spend.usd} + ${difference})` } });
}

export interface Place {
  runId: string;
  unitId: string | null;
  lane: Lane;
}

interface Job<T> {
  tool: ToolName;
  route: Route | { provider: string; model: null };
  input: string;
  estimateUsd?: number;
  work: () => Promise<T>;
  outcome?: (value: T) => { usd?: number; requestId?: string | null; output?: string };
  /** Saves what was paid for. It runs before anything else can fail, and its time isn't counted as the tool's. */
  keep?: (value: T) => Promise<void>;
}

/** Runs a tool, holds its cost against both limits first, and records what happened either way. */
export async function useTool<T>(place: Place, job: Job<T>): Promise<T> {
  const hold = job.estimateUsd ?? 0;
  if (hold > 0) await reserve(place.runId, place.lane, hold);
  const startedAt = now();
  let finishedAt: string | null = null;
  let status: ToolCall["status"] = "ok";
  let result: { usd?: number; requestId?: string | null; output?: string } = {};
  try {
    const value = await job.work();
    finishedAt = now();
    result = job.outcome?.(value) ?? {};
    await job.keep?.(value);
    return value;
  } catch (error) {
    const kind = error instanceof ProviderError ? error.kind : null;
    status = kind === "timeout" ? "timeout" : kind === "rate-limited" || kind === "quota" ? "rate-limited" : "error";
    result = { ...result, output: error instanceof Error ? error.message.slice(0, 200) : "Failed" };
    throw error;
  } finally {
    const usd = result.usd ?? 0;
    await adjust(place.runId, place.lane, usd - hold);
    const row = ToolCall.parse({
      id: newId("call"),
      runId: place.runId,
      unitId: place.unitId,
      tool: job.tool,
      provider: job.route.provider,
      model: job.route.model,
      inputRef: job.input.slice(0, 600),
      outputRef: result.output?.slice(0, 600) ?? null,
      startedAt,
      finishedAt: finishedAt ?? now(),
      costUsd: usd,
      costBasis: usd > 0 ? "estimated" : "none",
      requestId: result.requestId ?? null,
      status,
    });
    await db().insert(t.toolCall).values({ id: row.id, runId: place.runId, unitId: place.unitId, data: row });
  }
}

export async function recordBlock(block: Blocked, runId: string | null, unitId: string | null = null) {
  const row = GuardrailEvent.parse({
    id: newId("block"),
    rule: block.rule,
    runId,
    line: block.line,
    language: block.language,
    reason: block.message,
    createdAt: now(),
  });
  await db().insert(t.guardrailEvent).values({ id: row.id, runId, unitId, data: row });
}

export async function setState(unitId: string, runId: string, state: LineState, cause: string, more: Partial<typeof t.unit.$inferInsert> = {}) {
  await db().update(t.unit).set({ state, ...more }).where(eq(t.unit.id, unitId));
  await db().insert(t.lineEvent).values({ runId, unitId, state, cause });
}
