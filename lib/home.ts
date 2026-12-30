import { languages } from "@/config/languages";
import { examples, labels, memoryOf, runList, type Example, type Label } from "@/lib/db/read";
import type { DictionaryEntry } from "@/lib/records";

export interface HomeData {
  finishedRun: { id: string; title: string } | null;
  hero: Example | null;
  before: Example | null;
  heard: Example | null;
  slot: Example | null;
  words: DictionaryEntry[];
  comparison: Awaited<ReturnType<typeof memoryOf>>["comparison"];
  languages: { code: string; name: string; label: Label | null }[];
}

/** Everything the home page shows, picked from saved runs. A section with nothing real to show gets null. */
export async function homeData(workspaceId: string): Promise<HomeData> {
  const [found, marks, memory, runs] = await Promise.all([examples(workspaceId), labels(), memoryOf(workspaceId), runList(workspaceId)]);
  const failed = (e: Example, reason: string) => e.rejected.verdict?.reasons.some((r) => r === reason) ?? false;
  const run = runs.find((r) => r.state === "finished");
  const hero = found[0] ?? null;
  const spoken = found.filter((e) => !(e.rejected.verdict?.reasons.length === 1 && failed(e, "overrun")));
  return {
    finishedRun: hero ? { id: hero.runId, title: hero.title } : run ? { id: run.id, title: run.title } : null,
    hero,
    before: spoken.find((e) => e !== hero) ?? spoken[0] ?? null,
    heard: found.find((e) => e.rejected.hearings.length === 2) ?? null,
    slot: found.find((e) => failed(e, "overrun") && e.kept.take.measurement) ?? null,
    words: memory.entries.filter((e) => e.source.type === "learned").slice(0, 3),
    comparison: memory.comparison,
    languages: languages.map((l) => ({ code: l.code, name: l.name, label: marks[l.code] ?? null })),
  };
}
