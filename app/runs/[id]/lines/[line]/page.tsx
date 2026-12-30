import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Live, Watch } from "@/components/live";
import { PersonForm, Retake } from "@/components/owner";
import { BackToBack } from "@/components/player";
import { Back, lineHref, pickLanguage } from "@/components/run";
import { StateTag } from "@/components/state";
import { TakeCard } from "@/components/take";
import { dateTime, Page, Section, Tabs } from "@/components/ui";
import { languageName } from "@/config/languages";
import { copy } from "@/content/copy";
import { boardLines, changesOf, draftsOf, runHead, visitorTakes } from "@/lib/db/read";
import { clock } from "@/lib/intake/time";
import { DictionaryEntry } from "@/lib/records";
import { readableRun } from "@/lib/server/auth";

interface Props {
  params: Promise<{ id: string; line: string }>;
  searchParams: Promise<{ lang?: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: `${copy.line.title} ${Number((await params).line) || ""}` };
}

export default async function LinePage({ params, searchParams }: Props) {
  const { id, line: at } = await params;
  const found = await readableRun(id);
  const run = found && (await runHead(id));
  if (!run) notFound();
  const language = pickLanguage(run, (await searchParams).lang);
  const lines = await boardLines(id, language);
  const index = lines.findIndex((l) => l.n === Number(at));
  const line = lines[index];
  if (!line) notFound();
  const [drafts, visitors, changes] = await Promise.all([draftsOf(line.unitId), visitorTakes(id, language, line.n), changesOf(line.unitId)]);
  const say = copy.line;
  const best = line.kept ?? line.takes.at(-1);
  const draft = drafts.find((d) => d.id === best?.take.draftId) ?? drafts.at(-1);
  const writtenOf = (draftId: string) => drafts.find((d) => d.id === draftId)?.written ?? line.written ?? "";
  const rejected = line.takes.find((v) => v.verdict?.outcome === "rejected");
  const before = lines[index - 1];
  const after = lines[index + 1];
  const words = changes.flatMap((c) => {
    const entry = DictionaryEntry.safeParse(c.data);
    return entry.success && (c.action === "used" || c.action === "learned") ? [{ seq: c.seq, action: c.action, entry: entry.data }] : [];
  });
  return (
    <Page
      title={`${say.title} ${line.n}`}
      lede={<StateTag state={line.state} />}
      aside={
        <nav className="flex gap-2" aria-label={copy.runs.allLines}>
          {before && <Link className="btn btn-sm" href={lineHref(id, before.n, language)}>{`← ${before.n}`}</Link>}
          {after && <Link className="btn btn-sm" href={lineHref(id, after.n, language)}>{`${after.n} →`}</Link>}
        </nav>
      }
    >
      <div>
        {run.state === "running" ? <Live runId={id} /> : run.state === "finished" && !["passed", "approved-by-person", "needs-person"].includes(line.raw) && <Watch />}
        <Back href={run.kind === "try" ? `/try?run=${id}` : `/runs/${id}?lang=${language}`}>{run.title}</Back>
        {run.settings.languages.length > 1 && (
          <Tabs label={copy.languages.title} items={run.settings.languages.map((l) => ({ href: lineHref(id, line.n, l), text: languageName(l), on: l === language }))} />
        )}
        <div className="mt-8 grid gap-10 md:grid-cols-2">
          <div>
            <p className="hint flex items-center gap-2">
              <svg width="13" height="14" viewBox="0 0 13 14" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M1.5 6h10v7h-10zM3.5 6V4a3 3 0 0 1 6 0v2" /></svg>
              {say.approved}
            </p>
            <p className="mt-2 font-display text-2xl leading-snug md:text-3xl">{line.approved}</p>
            <p className="mono hint mt-3">{say.slot(clock(line.startMs), clock(line.endMs), line.endMs - line.startMs)}</p>
          </div>
          <div>
            <p className="hint">{languageName(language)}</p>
            <p lang={language} className="mt-2 text-2xl md:text-3xl">{line.written ?? say.noTranslation}</p>
            {draft?.backTranslation && <><p className="hint mt-4">{say.inEnglish}</p><p className="text-ink2">{draft.backTranslation}</p></>}
            {line.approvedBy && <p className="mt-3 text-good">{say.approvedBy(line.approvedBy)}{line.overlap && ` ${say.overlaps(line.overlap.ms, line.overlap.next)}`}</p>}
          </div>
        </div>
        <div className="mt-8 flex flex-wrap items-start gap-2">
          {run.kind === "full" && run.state !== "running" && <Retake runId={id} line={line.n} language={language} />}
          {rejected && line.kept && rejected !== line.kept && <BackToBack first={rejected.take.audioUrl} second={line.kept.take.audioUrl} />}
          <Link className="btn" href={`/runs/${id}/trace?lang=${language}&line=${line.n}`}>{say.actions.trace}</Link>
          <Link className="btn" href={`/runs/${id}/trace?lang=${language}&line=${line.n}&tab=records`}>{say.actions.records}</Link>
        </div>
      </div>
      {line.raw === "needs-person" && (
        <Section title={say.person} note={say.personWhy(copy.reasons[line.reason ?? "take-limit"])}>
          {found.owner ? <PersonForm runId={id} line={line.n} language={language} written={line.written ?? ""} canApprove={Boolean(best)} overlap={line.overlap && say.overlaps(line.overlap.ms, line.overlap.next)} /> : <p className="text-ink2">{say.ownerOnly}</p>}
        </Section>
      )}
      <Section title={say.takes}>
        {line.takes.length === 0 ? <p className="text-ink2">{copy.states[line.state]}</p> : (
          <div className="grid gap-4">{line.takes.map((v) => <TakeCard key={v.take.id} view={v} written={writtenOf(v.take.draftId)} names={line.names} language={language} />)}</div>
        )}
      </Section>
      {words.length > 0 && (
        <Section title={say.dictionaryUsed}>
          <ul className="grid gap-1">
            {words.map(({ seq, action, entry }) => (
              <li key={seq}>{(action === "used" ? say.usedHere : say.learnedHere)(entry.term, entry.spoken ?? entry.written)}</li>
            ))}
          </ul>
        </Section>
      )}
      {visitors.length > 0 && (
        <Section title={say.visitors}>
          <div className="grid gap-10">
            {visitors.map((v) => (
              <div key={v.id} className="grid gap-4">
                {v.state === "running" && <Live runId={v.id} />}
                <p className="flex flex-wrap items-center gap-4">
                  <span>{say.visitorTake(dateTime(v.createdAt))}</span>
                  {v.lines[0] && <StateTag state={v.lines[0].state} />}
                  <Link href={`/runs/${v.id}/trace`}>{copy.runs.actions.trace}</Link>
                </p>
                {v.lines[0]?.takes.map((t) => <TakeCard key={t.take.id} view={t} written={v.lines[0]?.written ?? ""} names={v.lines[0]?.names ?? []} language={language} />)}
              </div>
            ))}
          </div>
        </Section>
      )}
    </Page>
  );
}
