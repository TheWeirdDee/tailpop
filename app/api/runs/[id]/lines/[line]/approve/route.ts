import { and, eq } from "drizzle-orm";
import { HookNotFoundError } from "workflow/errors";
import { z } from "zod";
import { copy } from "@/content/copy";
import { db } from "@/lib/db/client";
import { take, unit } from "@/lib/db/schema";
import { Answer, personHook, personToken } from "@/lib/machine/workflows";
import { readableRun } from "@/lib/server/auth";
import { body, refuse, route } from "@/lib/server/reply";

/** Wakes the workflow that is waiting for a person. */
export const POST = route<{ params: Promise<{ id: string; line: string }> }>(async (request, { params }) => {
  const { id, line } = await params;
  const { language, answer } = await body(request, z.object({ language: z.string(), answer: Answer }));
  const found = await readableRun(id);
  if (!found?.owner) return refuse(copy.new.needsKey, 403);
  const [row] = await db()
    .select()
    .from(unit)
    .where(and(eq(unit.runId, id), eq(unit.language, language), eq(unit.n, Number(line) || 0)));
  if (!row || row.state !== "needs-person") return refuse(copy.line.notWaiting, 409);
  if (answer.action === "approve") {
    const [made] = await db().select({ id: take.id }).from(take).where(eq(take.unitId, row.id)).limit(1);
    if (!made) return refuse(copy.line.nothingToApprove, 409);
  }
  try {
    await personHook.resume(personToken(row.id), answer);
  } catch (error) {
    if (HookNotFoundError.is(error)) return refuse(copy.line.notWaiting, 409);
    throw error;
  }
  return Response.json({ ok: true });
});
