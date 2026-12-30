import { z } from "zod";
import { copy } from "@/content/copy";
import { db } from "@/lib/db/client";
import { runHead } from "@/lib/db/read";
import { reviewLink } from "@/lib/db/schema";
import { readableRun } from "@/lib/server/auth";
import { hash, secret } from "@/lib/server/keys";
import { body, refuse, route } from "@/lib/server/reply";

const days = 14;

export const POST = route<{ params: Promise<{ id: string }> }>(async (request, { params }) => {
  const { id } = await params;
  const { language } = await body(request, z.object({ language: z.string() }));
  const found = await readableRun(id);
  if (!found?.owner) return refuse(copy.new.needsKey, 403);
  if (!(await runHead(id))?.settings.languages.includes(language)) return refuse(copy.runs.notFound, 404);
  const token = secret();
  await db().insert(reviewLink).values({
    tokenHash: hash(token),
    runId: id,
    language,
    expiresAt: new Date(Date.now() + days * 86_400_000).toISOString(),
  });
  return Response.json({ link: `/review/${token}` }, { status: 201 });
});
