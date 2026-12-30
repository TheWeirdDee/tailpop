import type { Metadata } from "next";
import { NewRun, Workspace } from "@/components/new-form";
import { LanguageLabel } from "@/components/state";
import { Page } from "@/components/ui";
import { languages, notOffered } from "@/config/languages";
import { copy } from "@/content/copy";
import { runCap } from "@/lib/db/log";
import { labels } from "@/lib/db/read";
import { dictionary } from "@/lib/memory";
import { currentWorkspace } from "@/lib/server/auth";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: copy.new.title };

export default async function New() {
  const mine = await currentWorkspace();
  const [marks, entries] = await Promise.all([labels(), mine ? dictionary(mine) : []]);
  const runs = new Set(entries.flatMap((e) => (e.source.type === "learned" ? [e.source.runId] : [])));
  return (
    <Page title={copy.new.title} lede={copy.new.lede}>
      <Workspace owner={Boolean(mine)} />
      <NewRun
        owner={Boolean(mine)}
        loaded={{ entries: entries.length, runs: runs.size }}
        capUsd={runCap()}
        choices={languages.map((l) => ({ code: l.code, name: l.name, numbers: l.numbers, voices: l.voices.map((v) => v.model), label: <LanguageLabel label={marks[l.code]} /> }))}
        notOffered={notOffered.map((l) => copy.new.notOffered(l.name, l.reason))}
      />
    </Page>
  );
}
