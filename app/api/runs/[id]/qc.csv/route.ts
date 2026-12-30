import { copy } from "@/content/copy";
import { boardLines } from "@/lib/db/read";
import { toCsv } from "@/lib/intake/csv";
import { clock } from "@/lib/intake/time";
import { readableRun } from "@/lib/server/auth";
import { download } from "@/lib/server/file";
import { refuse, route } from "@/lib/server/reply";

const heading = [
  "line", "start", "end", "slot_ms", "approved", "written", "state", "takes", "kept_take", "kept_speech_ms",
  "rejected_for", "listener_1", "heard_1", "listener_2", "heard_2", "approved_by", "audio", "talks_over_next_ms",
];

export const GET = route<{ params: Promise<{ id: string }> }>(async (request, { params }) => {
  const { id } = await params;
  const language = new URL(request.url).searchParams.get("lang") ?? "";
  if (!(await readableRun(id))) return refuse(copy.runs.notFound, 404);
  const lines = await boardLines(id, language);
  if (lines.length === 0) return refuse(copy.runs.notFound, 404);
  const rows = lines.map((l) => {
    const last = l.kept ?? l.takes.at(-1);
    const [one, two] = last?.hearings ?? [];
    return [
      l.n, clock(l.startMs), clock(l.endMs), l.endMs - l.startMs, l.approved, l.written, copy.states[l.state], l.takes.length,
      l.kept?.take.number ?? null, l.kept?.take.measurement?.speechMs ?? null,
      l.takes.flatMap((v) => (v.verdict?.outcome === "rejected" ? [`${v.take.number}: ${v.verdict.reasons.map((r) => copy.reasons[r]).join(" + ")}`] : [])).join("; "),
      one?.listener.model ?? null, one?.transcript ?? null, two?.listener.model ?? null, two?.transcript ?? null,
      l.approvedBy, l.kept?.take.audioUrl ?? null, l.kept && l.overlap ? l.overlap.ms : null,
    ];
  });
  return download(toCsv([heading, ...rows]), `tailpop-qc-${language}.csv`, "text/csv");
});
