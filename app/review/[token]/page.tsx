import type { Metadata } from "next";
import { ReviewForm } from "@/components/review-form";
import { caption } from "@/components/take";
import { Notice, Page } from "@/components/ui";
import { languageName } from "@/config/languages";
import { copy } from "@/content/copy";
import { runHead } from "@/lib/db/read";
import { openReview } from "@/lib/server/review";

/** The address is a secret, so it is kept out of search engines and referrers. */
export const metadata: Metadata = { title: copy.review.title, robots: { index: false }, referrer: "no-referrer" };

export default async function Review({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const found = await openReview(token);
  const run = found && (await runHead(found.runId));
  if (!found || !run) return <Page title={copy.review.title}><Notice>{copy.review.invalid}</Notice></Page>;
  const items = found.lines.flatMap((l) => (l.kept ? [{ n: l.n, approved: l.approved, url: l.kept.take.audioUrl, peaks: l.kept.peaks, caption: caption(l.kept) }] : []));
  return (
    <Page title={copy.review.title} lede={`${run.title}, ${languageName(found.language)}`}>
      <ReviewForm token={token} items={items} language={languageName(found.language)} />
    </Page>
  );
}
