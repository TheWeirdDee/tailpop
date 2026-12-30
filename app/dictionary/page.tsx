import type { Metadata } from "next";
import Link from "next/link";
import { EntryForm } from "@/components/owner";
import { lineHref } from "@/components/run";
import { Notice, Page, Section, Table } from "@/components/ui";
import { languageName } from "@/config/languages";
import { copy } from "@/content/copy";
import { memoryOf } from "@/lib/db/read";
import { currentWorkspace, publicWorkspace } from "@/lib/server/auth";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: copy.dictionary.title };

export default async function Dictionary() {
  const mine = await currentWorkspace();
  const { entries, rates, comparison } = await memoryOf(mine ?? publicWorkspace());
  const say = copy.dictionary;
  return (
    <Page
      title={say.title}
      lede={comparison ? say.comparison(comparison.first.retakes, comparison.second.retakes, comparison.used) : say.lede}
      aside={entries.length > 0 && <a className="btn" href="/api/dictionary.csv">{say.download}</a>}
    >
      {entries.length === 0 ? <Notice>{say.empty}</Notice> : (
        <Table
          label={say.title}
          head={say.columns}
          num={[6]}
          rows={entries.map((e) => [
            <span key="t">{mine ? <EntryForm id={e.id} written={e.written} spoken={e.spoken ?? ""}>{e.term}</EntryForm> : e.term}<span className="hint block">{say.kinds[e.kind]}</span></span>,
            languageName(e.language),
            <span key="w" lang={e.language}>{e.written}</span>,
            <span key="s" lang={e.language}>{e.spoken ?? "–"}</span>,
            e.source.type === "learned" ? <Link key="c" href={lineHref(e.source.runId, e.source.line, e.language)}>{say.learned(e.source.line, e.source.take)}</Link> : say.uploaded,
            e.confirmedBy,
            e.uses,
          ])}
        />
      )}
      {comparison && (
        <Section title={say.compareTitle} note={comparison.second.reused > 0 ? say.reusedNote(comparison.second.reused) : undefined}>
          <Table
            label={say.compareTitle}
            head={say.compareColumns}
            num={[1, 2, 3, 4]}
            rows={[comparison.first, comparison.second].map((r, i) => [<Link key="r" href={`/runs/${r.id}`}>{say.runNumber(i + 1, comparison.language)}</Link>, r.takes, r.retakes, r.firstTake, r.needPerson])}
          />
        </Section>
      )}
      <Section title={say.ratesTitle}>
        <Table label={say.ratesTitle} head={say.rateColumns} num={[2, 3]} rows={rates.flatMap((l) => l.rates.map((r) => [languageName(l.language), <span key="m" className="mono text-[15px]">{r.model}</span>, r.secondsPerChar.toFixed(4), r.takes]))} />
      </Section>
    </Page>
  );
}
