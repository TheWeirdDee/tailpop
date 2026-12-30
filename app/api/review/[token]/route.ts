import { z } from "zod";
import { copy } from "@/content/copy";
import { db } from "@/lib/db/client";
import { now } from "@/lib/db/log";
import { review } from "@/lib/db/schema";
import { Review } from "@/lib/records";
import { hash } from "@/lib/server/keys";
import { body, refuse, route } from "@/lib/server/reply";
import { openReview } from "@/lib/server/review";

const { line, answer, wrongAbout, note } = Review.shape;
const Input = z.object({
  line,
  answer,
  wrongAbout,
  note,
  reviewer: z.string().trim().min(2).max(80),
});

/**
 * Answering a line again on the same link replaces the earlier answer under that name.
 * Names aren't verified, so an answer from another link is kept apart and can't overwrite it.
 */
export const POST = route<{ params: Promise<{ token: string }> }>(async (request, { params }) => {
  const input = await body(request, Input);
  const { token } = await params;
  const found = await openReview(token);
  if (!found) return refuse(copy.review.invalid, 404);
  const kept = found.lines.find((l) => l.n === input.line);
  if (!kept?.kept) return refuse(copy.errors.input);
  const place = `${hash(token)}:${found.runId}:${found.language}:${input.line}:${input.reviewer.toLowerCase()}`;
  const row = Review.parse({
    ...input,
    wrongAbout: input.answer === "wrong" ? input.wrongAbout : [],
    id: `review_${hash(place).slice(0, 20)}`,
    runId: found.runId,
    language: found.language,
    takeId: kept.kept.take.id,
    createdAt: now(),
  });
  await db()
    .insert(review)
    .values({ id: row.id, runId: row.runId, unitId: kept.unitId, data: row })
    .onConflictDoUpdate({ target: review.id, set: { data: row } });
  return Response.json({ ok: true });
});
