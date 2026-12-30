import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PrintButton } from "@/components/owner";
import { Back, LanguageTabs, lineHref, pickLanguage } from "@/components/run";
import { StateTag } from "@/components/state";
import { why } from "@/components/take";
import { Page, Section, span, Table, usd } from "@/components/ui";
import { languageName } from "@/config/languages";
import { copy, seconds } from "@/content/copy";
import { boardLines, labels, runHead, totals } from "@/lib/db/read";
import { clock } from "@/lib/intake/time";
import type { Reason } from "@/lib/records";
import { readableRun } from "@/lib/server/auth";

export const metadata: Metadata = { title: copy.qc.title };

interface Props {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ lang?: string }>;
}

export default async function Qc({ params, searchParams }: Props) {
  const { id } = await params;
  const run = (await readableRun(id)) && (await runHead(id));
  if (!run) notFound();
  const language = pickLanguage(run, (await searchParams).lang);
  const [all, marks] = await Promise.all([boardLines(id, language), labels(id)]);
  const lines = [...all].sort((a, b) => Number(b.raw === "needs-person") - Number(a.raw === "needs-person") || a.n - b.n);
  const sum = totals(all);
  const track = run.tracks.find((t) => t.language === language);
  const say = copy.qc;
  const wall = track?.finishedAt ? span(Date.parse(track.finishedAt) - Date.parse(run.createdAt)) : "–";
  const facts = [
    sum.lines, sum.firstTake, sum.retake, sum.byPerson, sum.needPerson, sum.takes, sum.disagreements, seconds(sum.audioMs), usd(run.spentUsd), wall,
  ];
  const reasons = Object.entries(sum.reasons) as [Reason, number][];
  return (
    <Page
      title={say.title}
      lede={`${run.title}, ${languageName(language)}`}
      aside={
        <div className="no-print flex gap-2">
          <a className="btn" href={`/api/runs/${id}/qc.csv?lang=${language}`}>{say.csv}</a>
          <PrintButton />
        </div>
      }
    >
      <div>
        <div className="no-print"><Back href={`/runs/${id}?lang=${language}`}>{run.title}</Back></div>
        <LanguageTabs run={run} language={language} base={`/runs/${id}/qc`} labels={marks} />
        <dl className="mt-8 grid grid-cols-2 gap-x-6 gap-y-6 sm:grid-cols-3 lg:grid-cols-5">
          {say.facts.map((name, i) => (
            <div key={name} className="flex flex-col-reverse justify-end border-t border-line pt-3">
              <dt className="hint">{name}</dt>
              <dd className="mono text-2xl">{facts[i]}</dd>
            </div>
          ))}
        </dl>
        {run.settings.languages.length > 1 && <p className="hint mt-3">{say.wholeRun}</p>}
      </div>
      <Section title={say.byReason}>
        {reasons.length === 0 ? <p className="text-ink2">{say.none}</p> : (
          <ul className="flex flex-wrap gap-x-8 gap-y-2">{reasons.map(([r, n]) => <li key={r}>{`${copy.reasons[r]}: ${n}`}</li>)}</ul>
        )}
      </Section>
      <Section title={copy.runs.allLines} note={say.silent}>
        <Table
          label={say.title}
          head={say.columns}
          num={[2, 3, 4]}
          rows={lines.map((l) => {
            const last = l.kept ?? l.takes.at(-1);
            return [
              <Link key="n" href={lineHref(id, l.n, language)} className="mono">{l.n}</Link>,
              <span key="t" className="mono whitespace-nowrap text-sm">{clock(l.startMs)}<br />{clock(l.endMs)}</span>,
              seconds(l.endMs - l.startMs),
              l.kept?.take.measurement ? seconds(l.kept.take.measurement.speechMs) : "–",
              l.takes.length,
              <span key="s"><StateTag state={l.state} />{l.raw === "needs-person" && l.reason && <><br />{copy.reasons[l.reason]}</>}{l.approvedBy && <><br />{l.approvedBy}{l.overlap && <><br />{copy.line.overlaps(l.overlap.ms, l.overlap.next)}</>}</>}</span>,
              <span key="r" className="block min-w-48">{l.takes.filter((v) => v.verdict && v.verdict.outcome !== "passed").map((v) => <span key={v.take.id} className="block">{`${v.take.number}. ${why(v)}`}</span>)}</span>,
              <span key="h" className="block min-w-64">{last?.hearings.map((h) => <span key={h.id} className="block"><span className="hint">{h.listener.model}</span> <span lang={language}>{h.transcript}</span></span>)}</span>,
            ];
          })}
        />
        {track?.track && <p className="hint mt-4">{say.track(track.track.lufs, track.track.truePeakDb)}</p>}
      </Section>
    </Page>
  );
}
