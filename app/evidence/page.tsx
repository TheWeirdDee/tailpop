import type { Metadata } from "next";
import Link from "next/link";
import { PlayDot } from "@/components/player";
import { lineHref } from "@/components/run";
import { date, Notice, Page, Section, span, Table, usd } from "@/components/ui";
import { languages, languageName, notOffered } from "@/config/languages";
import { policy } from "@/config/policy";
import { copy } from "@/content/copy";
import { boardLines, memoryOf, reviewsOf, runHead, runList, toolLog, totals } from "@/lib/db/read";
import { evidence } from "@/lib/evidence";
import type { Reason } from "@/lib/records";
import { publicWorkspace } from "@/lib/server/auth";

export const metadata: Metadata = { title: copy.evidence.title };
export const dynamic = "force-dynamic";

async function measured() {
  const space = publicWorkspace();
  const [runs, memory, tools, reviews] = await Promise.all([runList(space), memoryOf(space), toolLog([space], {}), reviewsOf()]);
  const done = runs.filter((r) => r.state === "finished").reverse();
  const rows = await Promise.all(
    done.flatMap((r) =>
      r.languages.map(async (language) => {
        const [lines, head] = await Promise.all([boardLines(r.id, language), runHead(r.id)]);
        const track = head?.tracks.find((t) => t.language === language);
        const spent = lines.length ? r.spentUsd / r.languages.length : 0;
        return { run: r, language, lines, sum: totals(lines), spent, wallMs: track?.finishedAt ? Date.parse(track.finishedAt) - Date.parse(r.createdAt) : null };
      }),
    ),
  );
  return { rows, memory, tools, reviews };
}

export default async function Evidence() {
  const say = copy.evidence;
  const { rows, memory, tools, reviews } = await measured();
  const lines = rows.filter((r) => r.run.checks >= policy.countedFrom).flatMap((r) => r.lines.map((l) => ({ ...r, line: l })));
  const badFirst = lines.filter(({ line }) => line.takes[0]?.verdict?.outcome === "rejected");
  const badLeft = badFirst.filter(({ line }) => line.raw === "needs-person" || line.raw === "approved-by-person").length;
  const neverRecorded = lines.filter(({ line }) => line.takes.length === 0).length;
  const open = lines.filter(({ line }) => line.raw === "needs-person");
  const second = lines.flatMap(({ line }) => line.takes).filter((v) => v.hearings.length === 2);
  const cleared = second.filter((v) => v.verdict?.outcome === "listeners-disagree").length;
  const faults = Object.entries(Object.groupBy(evidence.planted, (p) => `${p.language}|${p.fault}`));
  const missed = evidence.planted.filter((p) => !p.caught);
  const judged = languages.map((l) => ({ l, own: reviews.filter((r) => r.language === l.code) })).filter((x) => x.own.length);
  const perMinute = languages.flatMap((l) => {
    const single = rows.filter((r) => r.language === l.code && r.run.languages.length === 1 && r.sum.reused === 0 && r.sum.keptMs > 0);
    const ms = single.reduce((n, r) => n + r.sum.keptMs, 0);
    return ms ? [say.perMinute(l.name, single.reduce((n, r) => n + r.spent, 0) / (ms / 60_000))] : [];
  });
  return (
    <Page title={say.title} lede={say.lede}>
      <Section title={say.runs}>
        {rows.length === 0 ? <Notice>{copy.runs.empty}</Notice> : (
          <Table
            label={say.runs}
            head={say.runColumns}
            num={[2, 3, 4, 5, 6, 7, 8, 9]}
            rows={rows.map((r) => [
              <span key="r" className="block min-w-44"><Link href={`/runs/${r.run.id}?lang=${r.language}`}>{r.run.title}</Link><span className="hint block">{r.run.checks < policy.countedFrom ? `${date(r.run.createdAt)}. ${say.oldChecks}` : date(r.run.createdAt)}</span></span>,
              languageName(r.language), r.sum.lines, r.sum.takes, r.sum.firstTake, r.sum.retake, r.sum.needPerson, r.sum.disagreements,
              usd(r.spent), <span key="t" className="whitespace-nowrap">{r.wallMs ? span(r.wallMs) : "–"}</span>,
            ])}
          />
        )}
        {rows.length > 0 && <p className="mt-4 text-ink2">{say.reasons(Object.entries(rows.filter((r) => r.run.checks >= policy.countedFrom).reduce<Partial<Record<Reason, number>>>((all, r) => { for (const [k, n] of Object.entries(r.sum.reasons) as [Reason, number][]) all[k] = (all[k] ?? 0) + n; return all; }, {})).map(([r, n]) => `${copy.reasons[r as Reason]} ${n}`))}</p>}
      </Section>
      {lines.length > 0 && (
        <Section title={say.oneShot} note={say.oneShotNote}>
          <p className="max-w-[46ch] font-display text-3xl leading-tight">{say.oneShotLine(badFirst.length, lines.length, badFirst.length - badLeft, badLeft)}</p>
          {neverRecorded > 0 && <p className="mt-3 text-ink2">{say.neverRecorded(neverRecorded)}</p>}
        </Section>
      )}
      {evidence.natural.map((n) => (
        <Section key={n.title} title={n.title} note={say.confirmed(n.confirmedBy, date(n.on))}>
          <p className="mb-4 text-lg">{n.approved}</p>
          <ul className="grid gap-4 lg:grid-cols-3">
            {n.clips.map((c) => (
              <li key={c.audioUrl} className="panel grid content-start gap-3">
                <div className="flex items-center gap-4"><PlayDot url={c.audioUrl} label={c.label} /><div><p className="font-medium">{c.label}</p><p className={c.right ? "text-good" : "text-signaltext"}>{c.right ? copy.review.right : copy.review.wrong}</p></div></div>
                <p lang={n.language}>{c.spoken}</p>
                {c.heard.map((h) => <p key={h.model}><span className="mono hint block">{h.model}</span><span lang={n.language} className="text-ink2">{h.text}</span></p>)}
              </li>
            ))}
          </ul>
        </Section>
      ))}
      {faults.length > 0 && (
        <Section title={say.planted} note={say.plantedNote}>
          <Table
            label={say.planted}
            head={say.plantedColumns}
            num={[2, 3]}
            rows={faults.map(([key, set]) => {
              const [language = "", fault = ""] = key.split("|");
              return [languageName(language), say.faults[fault as keyof typeof say.faults], set?.filter((p) => p.caught).length ?? 0, set?.length ?? 0];
            })}
          />
          <details className="mt-5">
            <summary className="cursor-pointer underline">{say.listen}</summary>
            <ul className="mt-4 grid gap-3 md:grid-cols-2">
              {evidence.planted.map((p) => (
                <li key={p.id} className="panel flex gap-4">
                  <PlayDot url={p.audioUrl} label={`${languageName(p.language)}, ${say.faults[p.fault]}`} />
                  <div className="min-w-0">
                    <p className={p.caught ? "text-good" : "text-signaltext"}>{`${say.faults[p.fault]}. ${p.caught ? say.caught : say.missed}`}</p>
                    <p>{p.approved}</p>
                    <p lang={p.language} className="text-ink2">{p.spoken}</p>
                    <p className="mono hint">{`${p.voice}, ${date(p.on)}`}</p>
                  </div>
                </li>
              ))}
            </ul>
          </details>
        </Section>
      )}
      <Section title={say.people} note={say.peopleNote}>
        {judged.length === 0 ? <p className="text-ink2">{say.peopleNone}</p> : (
          <>
            <Table label={say.people} head={say.peopleColumns} num={[1, 2, 3, 4]} rows={judged.map(({ l, own }) => [l.name, own.length, own.filter((r) => r.answer === "right").length, own.filter((r) => r.answer === "wrong").length, own.filter((r) => r.answer === "not-sure").length])} />
            <ul className="mt-4 grid gap-2">
              {reviews.filter((r) => r.answer === "wrong").map((r) => <li key={r.id}><Link href={lineHref(r.runId, r.line, r.language)}>{`${copy.line.title} ${r.line}, ${languageName(r.language)}`}</Link>{` ${r.wrongAbout.map((k) => copy.review.kinds[k]).join(", ")}. ${r.note}`}</li>)}
            </ul>
          </>
        )}
      </Section>
      <Section title={say.memory}>
        <p className="text-lg">{memory.comparison ? copy.dictionary.comparison(memory.comparison.first.retakes, memory.comparison.second.retakes, memory.comparison.used) : say.memoryNone}</p>
        {memory.comparison && <p className="mt-1 text-ink2">{[memory.comparison.second.reused > 0 && copy.dictionary.reusedNote(memory.comparison.second.reused)].filter(Boolean).join(" ")} <Link href="/dictionary">{copy.dictionary.title}</Link></p>}
      </Section>
      {second.length > 0 && <Section title={say.listeners}><p className="text-lg">{say.listenersLine(second.length, lines.flatMap(({ line }) => line.takes).length, cleared)}</p></Section>}
      <Section title={say.speed}>
        <Table label={say.speed} head={copy.tools.speedColumns} num={[2, 3, 4, 5, 6, 7]} rows={tools.speeds.map((s) => [<span key="t" className="mono">{s.tool}</span>, s.provider, s.n, span(s.p50), span(s.p95), span(s.slowest), s.failed, usd(s.usd)])} />
        <ul className="mt-4 text-ink2">{perMinute.map((p) => <li key={p}>{p}</li>)}</ul>
      </Section>
      <Section title={say.misses}>
        <ul className="grid gap-2">
          {open.map(({ run, language, line }) => <li key={`${run.id}${language}${line.n}`}><Link href={lineHref(run.id, line.n, language)}>{`${run.title}, ${copy.line.title.toLowerCase()} ${line.n}, ${languageName(language)}`}</Link>{line.reason && `. ${copy.reasons[line.reason]}.`}</li>)}
          {evidence.slipped.map((m) => <li key={m.href}><Link href={m.href}>{m.text}</Link></li>)}
          {missed.map((p) => <li key={p.id}>{say.missedLine(languageName(p.language), say.faults[p.fault], p.approved)}</li>)}
          {open.length === 0 && evidence.slipped.length === 0 && lines.length > 0 && <li>{say.missesNone(lines.length)}</li>}
          {notOffered.map((l) => <li key={l.code}>{copy.new.notOffered(l.name, l.reason)}</li>)}
        </ul>
      </Section>
      {evidence.tests.length > 0 && (
        <Section title={say.tests}>
          <ul>{evidence.tests.map((t) => <li key={t.name} className="grid gap-1 border-b border-soft py-3 md:grid-cols-[18rem_1fr]"><span className="font-medium">{t.name}</span><span className="text-ink2">{t.result} <span className="hint">{date(t.on)}</span></span></li>)}</ul>
        </Section>
      )}
    </Page>
  );
}
