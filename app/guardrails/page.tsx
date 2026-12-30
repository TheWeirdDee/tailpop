import type { Metadata } from "next";
import Link from "next/link";
import { lineHref } from "@/components/run";
import { dateTime, Notice, Page, Section, Table } from "@/components/ui";
import { languageName } from "@/config/languages";
import { copy } from "@/content/copy";
import { blockLog } from "@/lib/db/read";
import { guardrails } from "@/lib/guardrails";
import type { GuardrailId } from "@/lib/records";
import { currentWorkspace, publicWorkspace } from "@/lib/server/auth";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: copy.guardrails.title };

export default async function Guardrails() {
  const blocks = await blockLog([...new Set([publicWorkspace(), (await currentWorkspace()) ?? publicWorkspace()])]);
  const say = copy.guardrails;
  return (
    <Page title={say.title} lede={say.lede}>
      <ul className="border-t border-line">
        {(Object.entries(guardrails) as [GuardrailId, string][]).map(([id, text]) => (
          <li key={id} className="grid gap-x-6 gap-y-1 border-b border-soft py-4 sm:grid-cols-[4rem_1fr_7rem]">
            <span className="mono text-xl">{id}</span>
            <span className="max-w-[70ch]">{text}</span>
            <span className="mono hint sm:text-right">{say.blocked(blocks.filter((b) => b.rule === id).length)}</span>
          </li>
        ))}
      </ul>
      <Section title={say.log}>
        {blocks.length === 0 ? <Notice>{say.empty}</Notice> : (
          <Table
            label={say.log}
            head={say.columns}
            rows={blocks.map((b) => [
              <span key="w" className="hint whitespace-nowrap">{dateTime(b.createdAt)}</span>,
              <span key="r" className="mono">{b.rule}</span>,
              b.runId && b.line ? <Link key="l" className="whitespace-nowrap" href={lineHref(b.runId, b.line, b.language ?? "")}>{`${copy.line.title} ${b.line}${b.language ? `, ${languageName(b.language)}` : ""}`}</Link> : "–",
              b.reason,
            ])}
          />
        )}
      </Section>
    </Page>
  );
}
