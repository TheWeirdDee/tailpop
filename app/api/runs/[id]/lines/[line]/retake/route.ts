import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { copy } from "@/content/copy";
import { db } from "@/lib/db/client";
import * as t from "@/lib/db/schema";
import { startTry } from "@/lib/machine/create";
import { draftById, takeById } from "@/lib/machine/load";
import { Rights } from "@/lib/records/settings";
import { publicWorkspace, readableRun, visitorId } from "@/lib/server/auth";
import { body, refuse, route } from "@/lib/server/reply";

/** Runs the line again in a run of its own. The saved run and its track are never touched. */
export const POST = route<{ params: Promise<{ id: string; line: string }> }>(async (request, { params }) => {
  const { id, line } = await params;
  const { language } = await body(request, z.object({ language: z.string() }));
  const found = await readableRun(id);
  const [row] = await db()
    .select({ unit: t.unit, line: t.line })
    .from(t.unit)
    .innerJoin(t.line, and(eq(t.line.runId, t.unit.runId), eq(t.line.n, t.unit.n)))
    .where(and(eq(t.unit.runId, id), eq(t.unit.language, language), eq(t.unit.n, Number(line) || 0)));
  if (!found || !row) return refuse(copy.runs.notFound, 404);
  const kept = row.unit.keptTakeId ? await takeById(row.unit.keptTakeId) : null;
  const tryId = await startTry({
    workspaceId: found.owner ? found.run.workspaceId : publicWorkspace(),
    visitor: await visitorId(),
    text: row.line.approved,
    language,
    slotMs: row.line.endMs - row.line.startMs,
    source: {
      runId: id,
      line: row.line.n,
      written: kept ? (await draftById(kept.draftId)).written : row.unit.supplied,
      rights: Rights.parse(found.run.rights),
    },
  });
  return Response.json({ id: tryId }, { status: 201 });
});
