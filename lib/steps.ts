import { languageName } from "@/config/languages";
import { copy } from "@/content/copy";
import type { BoardLine, traceOf } from "@/lib/db/read";
import type { Draft, ToolCall } from "@/lib/records";

export interface Step {
  text: string;
  bad?: boolean;
  ms: number | null;
  provider: string | null;
}

/** One visitor run as a list of finished steps, read from the records it wrote. */
export function stepsOf(line: BoardLine, drafts: Draft[], calls: Awaited<ReturnType<typeof traceOf>>["calls"], language: string): Step[] {
  const say = copy.try.steps;
  const of = (c: ToolCall | undefined) => ({
    ms: c ? Date.parse(c.finishedAt) - Date.parse(c.startedAt) : null,
    provider: c ? (copy.providers[c.provider as keyof typeof copy.providers] ?? c.provider) : null,
  });
  const drafted = (d: Draft, i: number): Step[] => [
    {
      text: i === 0 ? say.drafted(languageName(language), d.written.length, line.endMs - line.startMs) : say.reworded(d.written.length),
      ...of(calls.findLast((c) => c.tool === "translate" && c.finishedAt <= d.createdAt)),
    },
    ...(i === 0 ? [{ text: say.textCheckPassed, ms: null, provider: null }] : []),
  ];
  const steps: Step[] = [];
  const shown = new Set<string>();
  for (const { take, hearings, verdict } of line.takes) {
    const at = drafts.findIndex((d) => d.id === take.draftId);
    const draft = drafts[at];
    if (draft && !shown.has(draft.id)) {
      shown.add(draft.id);
      steps.push(...drafted(draft, at));
    }
    const m = take.measurement;
    const made = calls.find((c) => (take.tempo > 1 ? c.outputRef === take.audioUrl && c.tool === "fit" : c.tool === "synthesize" && c.inputRef === take.spoken.slice(0, 600) && c.status === "ok"));
    if (m) {
      steps.push({ text: (take.tempo > 1 ? say.tightened : say.voiced)(take.number, m.speechMs), ...of(made) });
      steps.push({
        text: m.overrunMs > 0 ? say.measuredOver(m.overrunMs) : say.measuredInside,
        bad: verdict?.checks.some((c) => c.check === "timing" && !c.passed) ?? false,
        ...of(calls.find((c) => c.tool === "probe" && c.inputRef === take.audioUrl)),
      });
    }
    const spoken = verdict?.checks.filter((c) => c.check === "numbers" || c.check === "names" || c.check === "glossary" || c.check === "dropped-words") ?? [];
    for (const h of hearings) {
      const good = spoken.every((c) => c.passed);
      steps.push({
        text: good ? say.heardMatch(h.listener.model) : say.heard(h.listener.model),
        ...of(calls.find((c) => c.tool === "transcribe" && c.inputRef === take.audioUrl && c.model === h.listener.model)),
      });
    }
    if (verdict)
      steps.push({
        text: verdict.outcome === "passed" ? say.passed(take.number) : verdict.outcome === "rejected" ? say.rejected(take.number, verdict.reasons.map((r) => copy.reasons[r]).join(". ")) : copy.line.disagree,
        bad: verdict.outcome !== "passed",
        ms: null,
        provider: null,
      });
  }
  const waiting = drafts.at(-1);
  if (waiting && !shown.has(waiting.id)) steps.push(...drafted(waiting, drafts.length - 1));
  return steps;
}
