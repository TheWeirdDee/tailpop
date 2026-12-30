import { runCap } from "@/lib/db/log";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Live } from "@/components/live";
import { RaiseLimit, ReviewLink } from "@/components/owner";
import { PlayDot } from "@/components/player";
import { LanguageTabs, lineHref, pickLanguage, RightsLine, segmentsOf } from "@/components/run";
import { StateTag } from "@/components/state";
import { why } from "@/components/take";
import { Timeline } from "@/components/timeline";
import { Page, Section } from "@/components/ui";
import { languageName } from "@/config/languages";
import { copy } from "@/content/copy";
import { boardLines, labels, runHead, totals, type BoardLine } from "@/lib/db/read";
import { clock } from "@/lib/intake/time";
import { rules } from "@/lib/router/rules";
import { readableRun } from "@/lib/server/auth";

interface Props {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ lang?: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const found = await readableRun((await params).id);
  return { title: found?.run.title ?? copy.runs.title };
}

/** The newest rejected take on the board, in the words of the record the code acted on. */
function happening(lines: BoardLine[], language: string) {
  const last = lines
    .flatMap((l) => l.takes.map((v) => ({ l, v })))
    .filter(({ v }) => v.decision && v.verdict?.outcome !== "passed")
    .sort((a, b) => (b.v.decision?.createdAt ?? "").localeCompare(a.v.decision?.createdAt ?? ""))[0];
  if (!last?.v.decision) return null;
  return copy.runs.rejectedNow(last.l.n, languageName(language), last.v.take.number, why(last.v), rules[last.v.decision.rule].next);
}

export default async function RunBoard({ params, searchParams }: Props) {
  const { id } = await params;
  const found = await readableRun(id);
  const run = found && (await runHead(id));
  if (!run) notFound();
  if (run.kind === "try") redirect(`/try?run=${id}`);
  const language = pickLanguage(run, (await searchParams).lang);
  const [lines, marks] = await Promise.all([boardLines(id, language), labels(id)]);
  const sum = totals(lines);
  const track = run.tracks.find((t) => t.language === language);
  const live = run.state === "running";
  const now = live ? happening(lines, language) : null;
  const say = copy.runs;
  return (
    <Page title={run.title} lede={<RightsLine run={run} />}>
      <div className="grid gap-5">
        {live && <Live runId={id} />}
        <LanguageTabs run={run} language={language} base={`/runs/${id}`} labels={marks} />
        <div aria-live="polite">
          <p className="text-lg">{live ? say.running(sum.settled, sum.lines, languageName(language)) : say.totals(sum)}</p>
          {now && <p className="mt-1 text-ink2">{now}</p>}
          {!live && (sum.byPerson > 0 || sum.reused > 0) && (
            <p className="hint mt-1">{[sum.byPerson > 0 && say.byPerson(sum.byPerson), sum.reused > 0 && say.reuse(sum.reused)].filter(Boolean).join(" ")}</p>
          )}
        </div>
        {run.state === "stopped" && (
          <div className="panel grid gap-4">
            <p>{say.spendStopped(run.capUsd, sum.waiting)}</p>
            {found.owner && <RaiseLimit runId={id} capUsd={run.capUsd} most={runCap()} />}
          </div>
        )}
        <Timeline segments={segmentsOf(id, language, lines)} trackUrl={track?.mp3Url ?? null} language={language} />
        <div className="flex flex-wrap gap-2">
          <Link className="btn" href={`/runs/${id}/qc?lang=${language}`}>{say.actions.qc}</Link>
          <Link className="btn" href={`/runs/${id}/trace?lang=${language}`}>{say.actions.trace}</Link>
          {track?.wavUrl && <a className="btn" href={`${track.wavUrl}?download=1`}>{say.actions.wav}</a>}
          {track?.mp3Url && <a className="btn" href={`${track.mp3Url}?download=1`}>{say.actions.mp3}</a>}
          <a className="btn" href={`/api/runs/${id}/${language}.srt`}>{say.actions.srt}</a>
          <a className="btn" href={`/api/dictionary.csv?run=${id}`}>{say.actions.dictionary}</a>
          {found.owner && !live && <ReviewLink runId={id} language={language} />}
        </div>
      </div>
      <Section title={say.allLines}>
        <ol className="rows border-t border-line">
          {lines.map((l) => {
            const sound = l.kept ?? l.takes.at(-1);
            return (
              <li key={l.n} id={`line-${l.n}`} className="relative hover:bg-s1">
                <div className="line-row">
                  <div className="mono text-ink3"><span className="text-xl text-ink">{l.n}</span><br /><span className="text-[13px]">{clock(l.startMs)}</span></div>
                  <p>
                    <Link href={lineHref(id, l.n, language)} className="no-underline after:absolute after:inset-0">{l.approved}</Link>
                  </p>
                  <p lang={language} className="text-ink2">{l.written ?? copy.line.noTranslation}</p>
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <StateTag state={l.state} />
                      <p className="hint">{l.raw === "needs-person" && l.reason ? copy.reasons[l.reason] : say.takeCount(l.takes.length)}</p>
                    </div>
                    {sound && <div className="relative z-10"><PlayDot url={sound.take.audioUrl} label={`${copy.line.title} ${l.n}, ${copy.player.take(sound.take.number)}`} /></div>}
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      </Section>
    </Page>
  );
}
