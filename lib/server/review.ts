import { and, eq, gt } from "drizzle-orm";
import { cache } from "react";
import { db } from "@/lib/db/client";
import { boardLines, reviewsOf } from "@/lib/db/read";
import { reviewLink } from "@/lib/db/schema";
import { hash } from "./keys";

/** What one review link opens: the lines of one run in one language that have a kept take. */
export const openReview = cache(async (token: string) => {
  const [link] = await db()
    .select()
    .from(reviewLink)
    .where(and(eq(reviewLink.tokenHash, hash(token)), gt(reviewLink.expiresAt, new Date().toISOString())));
  if (!link) return null;
  const [lines, reviews] = await Promise.all([boardLines(link.runId, link.language), reviewsOf(link.runId)]);
  return {
    runId: link.runId,
    language: link.language,
    lines: lines.filter((l) => l.kept),
    reviews: reviews.filter((r) => r.language === link.language),
  };
});
