import type { Metadata } from "next";
import { dateTime, Notice, Page, Section, span, Table, usd } from "@/components/ui";
import { copy } from "@/content/copy";
import { toolLog } from "@/lib/db/read";
import { ToolCall, ToolName } from "@/lib/records";
import { currentWorkspace, publicWorkspace } from "@/lib/server/auth";

export const metadata: Metadata = { title: copy.tools.title };

export default async function Tools({ searchParams }: { searchParams: Promise<{ tool?: string; provider?: string; status?: string }> }) {
  const query = await searchParams;
  const { rows, speeds } = await toolLog([...new Set([publicWorkspace(), (await currentWorkspace()) ?? publicWorkspace()])], query);
  const say = copy.tools;
  const status = ToolCall.shape.status.options;
  const filters = [
    ["tool", say.columns[1], ToolName.options.map((t) => [t, t] as const)],
    ["provider", say.columns[2], [...new Set(speeds.map((s) => s.provider))].map((p) => [p, copy.providers[p as keyof typeof copy.providers] ?? p] as const)],
    ["status", say.columns[3], status.map((s) => [s, say.status[s]] as const)],
  ] as const;
  return (
    <Page title={say.title} lede={say.lede}>
      <Section title={say.speeds}>
        {speeds.length === 0 ? <Notice>{say.empty}</Notice> : (
          <Table label={say.speeds} head={say.speedColumns} num={[2, 3, 4, 5, 6, 7]} rows={speeds.map((s) => [<span key="t" className="mono">{s.tool}</span>, s.provider, s.n, span(s.p50), span(s.p95), span(s.slowest), s.failed, usd(s.usd)])} />
        )}
      </Section>
      <Section title={say.log}>
        <form className="mb-5 flex flex-wrap items-end gap-3">
          {filters.map(([name, label, options]) => (
            <label key={name} className="field"><span>{label}</span>
              <select className="input" name={name} defaultValue={query[name] ?? ""}><option value="">{say.all}</option>{options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
            </label>
          ))}
          <button type="submit" className="btn">{copy.trace.filter}</button>
        </form>
        {rows.length === 0 ? <Notice>{say.empty}</Notice> : (
          <Table
            label={say.log}
            head={say.columns}
            num={[4, 5]}
            rows={rows.map((c) => [
              <span key="w" className="hint whitespace-nowrap">{dateTime(c.startedAt)}</span>,
              <span key="t" className="mono text-[15px]">{c.tool}</span>,
              <span key="p">{copy.providers[c.provider as keyof typeof copy.providers] ?? c.provider}{c.model && <span className="mono hint block">{c.model}</span>}</span>,
              <span key="s" className={c.status === "ok" ? undefined : "text-signaltext"}>{say.status[c.status]}</span>,
              span(Date.parse(c.finishedAt) - Date.parse(c.startedAt)),
              usd(c.costUsd),
              <span key="o" className="line-clamp-2 min-w-52 max-w-md break-words text-ink2">{c.outputRef?.startsWith("https://") ? <a href={c.outputRef}>{c.outputRef.split("/").at(-1)}</a> : c.outputRef}</span>,
            ])}
          />
        )}
      </Section>
    </Page>
  );
}
