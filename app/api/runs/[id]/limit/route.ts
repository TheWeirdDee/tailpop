import { z } from "zod";
import { copy } from "@/content/copy";
import { runCap } from "@/lib/db/log";
import { resumeRun } from "@/lib/machine/create";
import { readableRun } from "@/lib/server/auth";
import { body, refuse, route } from "@/lib/server/reply";

export const POST = route<{ params: Promise<{ id: string }> }>(async (request, { params }) => {
  const { id } = await params;
  const found = await readableRun(id);
  if (!found?.owner) return refuse(copy.new.needsKey, 403);
  const { capUsd } = await body(request, z.object({ capUsd: z.number().positive().max(100) }));
  const result = await resumeRun(id, capUsd);
  if (result === "over-limit") return refuse(copy.runs.overLimit(runCap()));
  return result === "resumed" ? Response.json({ ok: true }) : refuse(copy.runs.notStopped, 409);
});
