import Link from "next/link";
import { languageName } from "@/config/languages";
import { copy } from "@/content/copy";
import type { BoardLine, Label, RunHead } from "@/lib/db/read";
import type { Segment } from "./timeline";
import { LanguageLabel } from "./state";
import { date, Tabs } from "./ui";

export const lineHref = (runId: string, n: number, language: string) => `/runs/${runId}/lines/${n}?lang=${language}`;

/** Search values come from the address bar, so only a language the run has is accepted. */
export const pickLanguage = (run: RunHead, wanted: string | undefined) =>
  run.settings.languages.find((l) => l === wanted) ?? run.settings.languages[0] ?? "";

export function RightsLine({ run }: { run: RunHead }) {
  const { rights } = run;
  return (
    <p>
      {copy.runs.byLicence(rights.statement.replace(/\.$/, ""))}{" "}
      {rights.url && <a href={rights.url} rel="noreferrer">{copy.runs.licence}</a>}
      {rights.fiction && ` ${copy.runs.fiction}`}{" "}
      <span className="text-ink3">{`${copy.runLabels[run.state === "running" ? "live" : "saved"]}, ${date(run.createdAt)}.`}</span>
    </p>
  );
}

export const LanguageTabs = ({ run, language, base, labels }: { run: RunHead; language: string; base: string; labels: Record<string, Label> }) => (
  <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
    <div className="grow">
      <Tabs label={copy.languages.title} items={run.settings.languages.map((l) => ({ href: `${base}?lang=${l}`, text: languageName(l), on: l === language }))} />
    </div>
    <LanguageLabel label={labels[language]} />
  </div>
);

const thin = (peaks: number[], n: number) => {
  if (peaks.length <= n) return peaks;
  const step = peaks.length / n;
  return Array.from({ length: n }, (_, i) => Number(Math.max(...peaks.slice(Math.floor(i * step), Math.floor((i + 1) * step))).toFixed(2)));
};

export const segmentsOf = (runId: string, language: string, lines: BoardLine[]): Segment[] =>
  lines.map((l) => ({
    n: l.n,
    startMs: l.startMs,
    endMs: l.endMs,
    approved: l.approved,
    written: l.written,
    state: l.state,
    takes: l.takes.length,
    href: lineHref(runId, l.n, language),
    peaks: thin(l.kept?.peaks ?? l.takes.at(-1)?.peaks ?? [], 48),
  }));

export const Back = ({ href, children }: { href: string; children: string }) => (
  <Link href={href} className="hint mb-4 inline-block hover:text-ink">{`← ${children}`}</Link>
);
