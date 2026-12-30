import { copy } from "@/content/copy";
import { toCsv } from "@/lib/intake/csv";
import { dictionary } from "@/lib/memory";
import { currentWorkspace, publicWorkspace, readableRun } from "@/lib/server/auth";
import { download } from "@/lib/server/file";
import { refuse, route } from "@/lib/server/reply";

/** The same columns the upload takes, so a dictionary can move between workspaces. */
export const GET = route(async (request) => {
  const runId = new URL(request.url).searchParams.get("run");
  const found = runId ? await readableRun(runId) : null;
  if (runId && !found) return refuse(copy.runs.notFound, 404);
  const entries = await dictionary(found?.run.workspaceId ?? (await currentWorkspace()) ?? publicWorkspace());
  const rows = entries.map((e) => [
    e.term, e.kind, e.language, e.written, e.spoken,
    e.source.type === "learned" ? `line ${e.source.line}, take ${e.source.take}, ${e.confirmedBy}` : e.confirmedBy,
  ]);
  return download(toCsv([["term", "kind", "language", "written", "spoken", "note"], ...rows]), "tailpop-dictionary.csv", "text/csv");
});
