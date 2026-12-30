import type { Metadata } from "next";
import Link from "next/link";
import { Live } from "@/components/live";
import { StateTag, toneOf } from "@/components/state";
import { TakeCard } from "@/components/take";
import { TryForm } from "@/components/try-form";
import { Page, Section, span } from "@/components/ui";
import { languages, languageName, tryFirst } from "@/config/languages";
import { policy } from "@/config/policy";
import { copy, seconds } from "@/content/copy";
import { boardLines, draftsOf, runHead, traceOf } from "@/lib/db/read";
import { visitorUse } from "@/lib/machine/create";
import { readableRun, visitorId } from "@/lib/server/auth";
import { stepsOf } from "@/lib/steps";

export const metadata: Metadata = { title: copy.try.title };

async function Result({ id }: { id: string }) {
  const run = (await readableRun(id)) && (await runHead(id));
  const language = run?.settings.languages[0] ?? "";
  const line = run && (await boardLines(id, language))[0];
  if (!run || !line) return <p>{copy.runs.notFound}</p>;
  const [drafts, trace] = await Promise.all([draftsOf(line.unitId), traceOf(id)]);
  const steps = stepsOf(line, drafts, trace.calls, language);
  const running = run.state === "running";
  const say = copy.try;
  return (
    <>
      {running && <Live runId={id} />}
      <div aria-live="polite" className="grid gap-5">
        <div>
          <p className="hint">{`${languageName(language)}, ${say.slot(seconds(line.endMs))}`}</p>
          <p className="mt-1 font-display text-2xl leading-snug">{line.approved}</p>
          {line.written && <p lang={language} className="mt-2 text-xl text-ink2">{line.written}</p>}
        </div>
        <ol className="rows border-t border-line">
          {steps.map((s, i) => (
            <li key={i} className="flex flex-wrap items-baseline justify-between gap-x-4 py-3">
              <span className={s.bad ? "text-signaltext" : undefined}>{`${i + 1}. ${s.text}`}</span>
              {s.ms !== null && <span className="mono hint">{`${s.provider}, ${span(s.ms)}`}</span>}
            </li>
          ))}
          <li className="py-4"><StateTag state={line.state} />{line.raw === "needs-person" && <p className="mt-1 text-ink2">{line.reason === "provider-unavailable" ? copy.line.providerDown(languageName(language)) : line.takes.length >= policy.takesPerLine.visitor ? say.takeLimit : `${copy.reasons[line.reason ?? "take-limit"]}.`}</p>}{line.reason === "spend-limit" && <p className="mt-1 text-ink2">{say.stopped}</p>}</li>
        </ol>
        {!running && <Link className="btn justify-self-start" href={`/runs/${id}/trace`}>{say.trace}</Link>}
      </div>
      {line.takes.length > 0 && (
        <div className={`grid gap-4 ${toneOf(line.state)}`}>
          <h2 className="section-title mb-0!">{say.result}</h2>
          {line.takes.map((v) => <TakeCard key={v.take.id} view={v} written={drafts.find((d) => d.id === v.take.draftId)?.written ?? ""} names={line.names} language={language} />)}
        </div>
      )}
    </>
  );
}

export default async function Try({ searchParams }: { searchParams: Promise<{ run?: string }> }) {
  const { run } = await searchParams;
  const [use, shown] = await Promise.all([visitorUse(await visitorId()), run ? readableRun(run) : null]);
  const say = copy.try;
  return (
    <Page title={say.title} lede={say.lede}>
      <div className="grid gap-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-16">
        <div className="lg:sticky lg:top-8 lg:self-start">
          <TryForm first={tryFirst} languages={languages.map(({ code, name }) => ({ code, name }))} chips={say.sentences} busy={shown?.run.state === "running"} />
          <p className="hint mt-4">{`${say.takesLeft(Math.max(0, policy.visitor.takesPerHour - use.thisHour))} ${say.publicNote}`}</p>
        </div>
        <div className="grid content-start gap-10">{run ? <Result id={run} /> : <Section title={say.how}><ol className="grid gap-3 text-lg text-ink2">{say.stages.map((s, i) => <li key={s} className="flex gap-4 border-b border-soft pb-3"><span className="mono text-ink3">{i + 1}</span>{s}</li>)}</ol></Section>}</div>
      </div>
    </Page>
  );
}
