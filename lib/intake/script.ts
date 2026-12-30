import { z } from "zod";
import { languages } from "@/config/languages";
import { policy } from "@/config/policy";
import { copy } from "@/content/copy";
import { Term } from "@/lib/records";
import { parseTable } from "./csv";
import { parseTime } from "./time";

export const ScriptLine = z.object({
  line: z.number().int().positive(),
  startMs: z.number().int().nonnegative(),
  endMs: z.number().int().positive(),
  speaker: z.string().max(80),
  text: z.string().min(1).max(1000),
  /** Translations the producer already trusts, by language code. */
  supplied: z.record(z.string(), z.string().min(1).max(2000)),
});
export type ScriptLine = z.infer<typeof ScriptLine>;

export interface Parsed {
  lines: ScriptLine[];
  problems: { line: number; message: string }[];
}

const codes = languages.map((l) => l.code);

function fromSrt(text: string): { raw: Omit<ScriptLine, "startMs" | "endMs">; start: string; end: string }[] {
  return text
    .replace(/^\uFEFF/, "")
    .replace(/\r\n?/g, "\n")
    .split(/\n{2,}/)
    .map((block) => block.trim().split("\n"))
    .filter((rows) => rows.some((r) => r.includes("-->")))
    .map((rows, i) => {
      const at = rows.findIndex((r) => r.includes("-->"));
      const [start = "", end = ""] = (rows[at] ?? "").split("-->").map((t) => t.trim().split(" ")[0] ?? "");
      return {
        raw: { line: Number(rows[at - 1]) || i + 1, speaker: "", text: rows.slice(at + 1).join(" ").trim(), supplied: {} },
        start,
        end,
      };
    });
}

const fromCsv = (text: string) =>
  parseTable(text).map((r, i) => ({
    raw: {
      line: Number(r.line) || i + 1,
      speaker: r.speaker ?? "",
      text: r.text ?? "",
      supplied: Object.fromEntries(
        codes.flatMap((c) => (r[`text_${c}`] ? [[c, r[`text_${c}`] ?? ""] as const] : [])),
      ),
    },
    start: r.start ?? "",
    end: r.end ?? "",
  }));

export function parseScript(text: string): Parsed {
  const say = copy.new.script;
  const problems: Parsed["problems"] = [];
  const lines: ScriptLine[] = [];
  const rows = text.includes("-->") ? fromSrt(text) : fromCsv(text);
  if (rows.length === 0) problems.push({ line: 1, message: say.empty });
  if (rows.length > policy.script.maxLines)
    problems.push({ line: policy.script.maxLines + 1, message: say.tooMany(rows.length, policy.script.maxLines) });
  for (const { raw, start, end } of rows.slice(0, policy.script.maxLines)) {
    const startMs = parseTime(start);
    const endMs = parseTime(end);
    if (startMs === null || endMs === null) {
      problems.push({ line: raw.line, message: say.badTime(raw.line) });
      continue;
    }
    const parsed = ScriptLine.safeParse({ ...raw, startMs, endMs });
    if (endMs <= startMs) problems.push({ line: raw.line, message: say.endsBeforeStart(raw.line) });
    else if (endMs - startMs < policy.script.minSlotMs)
      problems.push({ line: raw.line, message: say.shortSlot(raw.line, endMs - startMs) });
    else if (!parsed.success) problems.push({ line: raw.line, message: say.noText(raw.line) });
    else lines.push(parsed.data);
  }
  lines.forEach((l, i) => {
    const before = lines[i - 1];
    if (before && l.startMs < before.endMs)
      problems.push({ line: l.line, message: say.overlap(before.line, l.line, before.endMs - l.startMs) });
    if (lines.findIndex((o) => o.line === l.line) !== i)
      problems.push({ line: l.line, message: say.twice(l.line) });
  });
  return { lines, problems };
}

const DictionaryRow = z.object({
  term: z.string().min(1).max(120),
  kind: z.enum(["name", "glossary", "keep"]),
  language: z.string(),
  written: z.string().max(200),
  spoken: z.string().max(200),
});

export function parseDictionary(text: string) {
  const entries: (Term & { language: string })[] = [];
  const problems: Parsed["problems"] = [];
  parseTable(text).forEach((row, i) => {
    const parsed = DictionaryRow.safeParse({ written: "", spoken: "", language: "", ...row });
    if (!parsed.success) {
      problems.push({ line: i + 2, message: copy.new.script.badEntry(i + 2) });
      return;
    }
    const { term, kind, language, written, spoken } = parsed.data;
    const targets = language && language !== "*" ? [language] : codes;
    for (const code of targets)
      if (codes.includes(code))
        entries.push({ term, kind, language: code, written: written || term, spoken: spoken || null });
  });
  return { entries, problems };
}
