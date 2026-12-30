import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { Live } from "@/components/live";
import { Back } from "@/components/run";
import { Notice, Page, span, Tabs, time, usd } from "@/components/ui";
import { languageName } from "@/config/languages";
import { copy } from "@/content/copy";
import { runHead, traceOf } from "@/lib/db/read";
import { DictionaryEntry } from "@/lib/records";
import { rules } from "@/lib/router/rules";
import { readableRun } from "@/lib/server/auth";

export const metadata: Metadata = { title: copy.trace.title };

const tabs = ["routing", "records", "memory", "tools", "guardrails"] as const;
type Tab = (typeof tabs)[number];
const perPage = 120;

interface Props {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ lang?: string; line?: string; tab?: string; page?: string }>;
}

interface Row {
  key: string;
  at: string;
  unitId: string | null;
  body: ReactNode;
}

const Json = ({ value }: { value: unknown }) => (
  <pre className="mono mt-3 max-h-96 overflow-auto border border-soft bg-bg p-4 text-[13px] whitespace-pre-wrap break-words">{JSON.stringify(value, null, 2)}</pre>
);
const Ref = ({ value }: { value: string }) => (/^https:\/\/\S+$/.test(value) ? <a href={value} className="break-all">{value.split("/").at(-1)}</a> : <span className="break-words">{value}</span>);

export default async function Trace({ params, searchParams }: Props) {
  const { id } = await params;
  const run = (await readableRun(id)) && (await runHead(id));
  if (!run) notFound();
  const query = await searchParams;
  const say = copy.trace;
  const tab: Tab = tabs.find((t) => t === query.tab) ?? "routing";
  const trace = await traceOf(id);
  const place = new Map(trace.units.map((u) => [u.id, u]));
  const language = run.settings.languages.find((l) => l === query.lang) ?? null;
  const line = Number(query.line) || null;
  const nameOf = (unitId: string | null) => {
    const u = unitId ? place.get(unitId) : null;
    return u ? { n: u.n, language: languageName(u.language) } : null;
  };
  const where = (unitId: string | null) => {
    const u = nameOf(unitId);
    return u ? `${copy.line.title} ${u.n}, ${u.language}` : "";
  };
  const takeOf = (takeId: string | null) => Number(takeId?.match(/\.t(\d+)$/)?.[1] ?? 0);

  const rowsOf: Record<Tab, () => Row[]> = {
    routing: () =>
      trace.decisions.map((d) => {
        const u = nameOf(d.unitId);
        const rule = rules[d.rule];
        const text = !u ? rule.next
          : d.rule === "R1" ? say.started(u.n, u.language)
          : d.takeId && d.rule !== "R10" ? say.decision({ line: u.n, language: u.language, take: takeOf(d.takeId), next: d.next, rule: d.rule, when: rule.when, model: d.route?.model ?? say.noModel })
          : say.refused(u.n, u.language, d.next, d.rule, rule.when);
        const facts = Object.entries(d.measured);
        return {
          key: d.id, at: d.createdAt, unitId: d.unitId,
          body: <><p>{text}</p>{d.rule === "R1" && d.route && <p className="hint">{copy.line.voicedBy(d.route.model)}</p>}{facts.length > 0 && d.rule !== "R1" && <p className="mono hint break-words">{facts.map(([k, v]) => `${k} ${v}`).join(" · ")}</p>}</>,
        };
      }),
    records: () =>
      trace.records.map((r, i) => ({
        key: `${r.schema}-${i}`, at: r.at, unitId: r.unitId,
        body: (
          <details>
            <summary className="cursor-pointer"><span className="mono">{r.schema}</span> <span className="hint">{where(r.unitId)}</span></summary>
            <p className="hint mt-2"><Link href={`/records#${r.schema}`}>{say.schema}</Link></p>
            <Json value={r.data} />
          </details>
        ),
      })),
    memory: () =>
      [
        ...trace.events.map((e) => ({ key: `e${e.seq}`, at: e.createdAt, unitId: e.unitId as string | null, body: <p>{`${where(e.unitId)}. ${e.cause}`} <span className="mono hint">{e.state}</span></p> })),
        ...trace.changes.map((c) => {
          const entry = DictionaryEntry.safeParse(c.data);
          return { key: `d${c.seq}`, at: c.createdAt, unitId: c.unitId, body: <p><strong className="font-medium">{say.changes[c.action]}</strong>{entry.success && ` ${entry.data.term} → ${entry.data.spoken ?? entry.data.written}`} <span className="hint">{where(c.unitId)}</span></p> };
        }),
      ].sort((a, b) => Date.parse(a.at) - Date.parse(b.at)),
    tools: () =>
      trace.calls.map((c) => ({
        key: c.id, at: c.startedAt, unitId: c.unitId,
        body: (
          <details>
            <summary className="cursor-pointer">
              <span className="mono">{c.tool}</span> {c.model ?? c.provider}
              <span className="mono hint">{` ${span(Date.parse(c.finishedAt) - Date.parse(c.startedAt))}${c.costUsd ? `, ${usd(c.costUsd)}` : ""}`}</span>
              {c.status !== "ok" && <span className="text-signaltext">{` ${copy.tools.status[c.status]}`}</span>} <span className="hint">{where(c.unitId)}</span>
            </summary>
            <dl className="mt-3 grid gap-2 text-[15px] sm:grid-cols-[7rem_1fr]">
              <dt className="hint">{say.input}</dt><dd><Ref value={c.inputRef} /></dd>
              <dt className="hint">{say.output}</dt><dd>{c.outputRef ? <Ref value={c.outputRef} /> : "–"}</dd>
              <dt className="hint">{say.request}</dt><dd className="mono break-all">{c.requestId ?? say.noRequest}</dd>
            </dl>
          </details>
        ),
      })),
    guardrails: () => trace.blocks.map((b) => ({ key: b.id, at: b.createdAt, unitId: b.unitId, body: <p><span className="mono">{b.rule}</span>{` ${b.reason}`} <span className="hint">{where(b.unitId)}</span></p> })),
  };
  const rows = rowsOf[tab]().filter((r) => {
    const u = r.unitId ? place.get(r.unitId) : null;
    if (!u) return !line;
    return (!language || u.language === language) && (!line || u.n === line);
  });
  const page = Math.min(Math.max(1, Number(query.page) || 1), Math.max(1, Math.ceil(rows.length / perPage)));
  const link = (change: Record<string, string>) => {
    const next = new URLSearchParams(Object.entries({ lang: language ?? "", line: line ? String(line) : "", tab, ...change }).filter(([, v]) => v));
    return `/runs/${id}/trace?${next}`;
  };
  const counts = {
    events: trace.events.length, tools: trace.calls.length, decisions: trace.decisions.length, blocks: trace.blocks.length,
    used: trace.changes.filter((c) => c.action === "used").length, learned: trace.changes.filter((c) => c.action === "learned").length,
  };
  return (
    <Page title={say.title} lede={say.totals(counts)}>
      <div>
        {run.state === "running" && <Live runId={id} />}
        <Back href={run.kind === "try" ? `/try?run=${id}` : `/runs/${id}${language ? `?lang=${language}` : ""}`}>{run.title}</Back>
        <form className="mb-6 flex flex-wrap items-end gap-3">
          <input type="hidden" name="tab" value={tab} />
          <label className="field"><span>{copy.try.language}</span>
            <select className="input" name="lang" defaultValue={language ?? ""}>
              <option value="">{copy.tools.all}</option>
              {run.settings.languages.map((l) => <option key={l} value={l}>{languageName(l)}</option>)}
            </select>
          </label>
          <label className="field w-32"><span>{say.line}</span><input className="input" name="line" inputMode="numeric" defaultValue={line ?? ""} placeholder={copy.tools.all} /></label>
          <button type="submit" className="btn">{say.filter}</button>
        </form>
        <Tabs label={say.title} items={tabs.map((t) => ({ href: link({ tab: t }), text: say.tabs[t], on: t === tab }))} />
        {tab === "memory" && run.tracks.some((t) => t.ratesAfter.length) && (
          <div className="panel mt-6">
            <h2 className="hint">{say.rates}</h2>
            <ul className="mt-2 grid gap-1">
              {run.tracks.flatMap((t) => t.ratesAfter.map((r) => (
                <li key={`${t.language}${r.model}`}>{say.ratesLine(languageName(t.language), r.model, t.ratesBefore.find((b) => b.model === r.model)?.secondsPerChar ?? 0, r.secondsPerChar)}</li>
              )))}
            </ul>
          </div>
        )}
        {rows.length === 0 ? <div className="mt-6"><Notice>{say.empty}</Notice></div> : (
          <ol className="rows">
            {rows.slice((page - 1) * perPage, page * perPage).map((r) => (
              <li key={r.key} className="grid gap-1 py-3 sm:grid-cols-[6rem_1fr] sm:gap-4">
                <time className="mono hint" dateTime={r.at}>{time(r.at)}</time>
                <div className="min-w-0">{r.body}</div>
              </li>
            ))}
          </ol>
        )}
        {rows.length > perPage && (
          <nav className="mt-6 flex items-center gap-3" aria-label={say.pages}>
            {page > 1 && <Link className="btn btn-sm" href={link({ page: String(page - 1) })}>{say.earlier}</Link>}
            <span className="hint">{say.showing((page - 1) * perPage + 1, Math.min(rows.length, page * perPage), rows.length)}</span>
            {page * perPage < rows.length && <Link className="btn btn-sm" href={link({ page: String(page + 1) })}>{say.later}</Link>}
          </nav>
        )}
      </div>
    </Page>
  );
}
