import { copy } from "@/content/copy";
import { boardLines } from "@/lib/db/read";
import { mayExport } from "@/lib/guardrails";
import { toSrt } from "@/lib/intake/time";
import { readableRun } from "@/lib/server/auth";
import { download } from "@/lib/server/file";
import { refuse, route } from "@/lib/server/reply";

/** Subtitles for one language, for example yo.srt. Only lines that are in the track are listed. */
export const GET = route<{ params: Promise<{ id: string; file: string }> }>(async (_request, { params }) => {
  const { id, file } = await params;
  const language = file.match(/^([a-z]{2,3})\.srt$/)?.[1];
  if (!language || !(await readableRun(id))) return refuse(copy.runs.notFound, 404);
  const lines = await boardLines(id, language);
  if (lines.length === 0) return refuse(copy.runs.notFound, 404);
  const kept = lines.filter((l) => mayExport(l.raw) && l.written).map((l) => ({ ...l, text: l.written ?? "" }));
  return download(toSrt(kept), `tailpop-${file}`, "application/x-subrip");
});
