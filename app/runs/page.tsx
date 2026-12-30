import type { Metadata } from "next";
import Link from "next/link";
import { Notice, Page, Table, date } from "@/components/ui";
import { languageName } from "@/config/languages";
import { copy, list } from "@/content/copy";
import { runList } from "@/lib/db/read";
import { currentWorkspace, publicWorkspace } from "@/lib/server/auth";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: copy.runs.title };

export default async function Runs() {
  const mine = await currentWorkspace();
  const open = publicWorkspace();
  const runs = (await Promise.all([...new Set([mine ?? open, open])].map(runList))).flat();
  return (
    <Page title={copy.runs.title} lede={copy.runs.lede} aside={<Link className="btn" href="/new">{copy.new.title}</Link>}>
      {runs.length === 0 ? (
        <Notice>{copy.runs.empty}</Notice>
      ) : (
        <Table
          label={copy.runs.title}
          head={copy.runs.columns}
          num={[3, 4]}
          rows={runs.map((r) => [
            <Link key="t" className="block min-w-44 text-lg" href={`/runs/${r.id}`}>{r.title}</Link>,
            <span key="d" className="whitespace-nowrap">{date(r.createdAt)}</span>,
            list(r.languages.map(languageName)),
            r.lines,
            r.takes,
            r.state === "finished" ? copy.runLabels.saved : copy.runs.states[r.state],
          ])}
        />
      )}
    </Page>
  );
}
