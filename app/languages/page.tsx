import type { Metadata } from "next";
import { LanguageLabel } from "@/components/state";
import { Page, Section, Table } from "@/components/ui";
import { languages, notOffered } from "@/config/languages";
import { copy } from "@/content/copy";
import { labels } from "@/lib/db/read";
import { listenersFor } from "@/lib/router/routes";
import { rules } from "@/lib/router/rules";

export const metadata: Metadata = { title: copy.languages.title };
export const dynamic = "force-dynamic";

export default async function Languages() {
  const say = copy.languages;
  const marks = await labels().catch(() => null);
  return (
    <Page title={say.title} lede={say.lede}>
      <div>
        {languages.map((l) => (
          <article key={l.code} id={l.code} className="grid gap-6 border-t border-line py-8 lg:grid-cols-[280px_1fr_1fr]">
            <header>
              <h2 className="text-4xl">{l.name}</h2>
              {marks && <div className="mt-3"><LanguageLabel label={marks[l.code]} /></div>}
            </header>
            <div className="grid content-start gap-4">
              <h3 className="font-sans! text-[15px]! tracking-normal! text-ink3">{say.voice}</h3>
              {l.voices.map((v, i) => {
                const pair = listenersFor(v.provider);
                return (
                  <div key={v.model}>
                    <p>{`${i + 1}. `}<span className="mono">{v.model}</span>{`, ${copy.providers[v.provider]}`}</p>
                    <p className="hint">{say.pair(v.model, `${pair.first.model} (${copy.providers[pair.first.provider]})`, `${pair.second.model} (${copy.providers[pair.second.provider]})`)}</p>
                    {pair.secondSharesVoice && <p className="hint">{say.shares}</p>}
                  </div>
                );
              })}
            </div>
            <div className="grid content-start gap-4">
              <div>
                <h3 className="font-sans! text-[15px]! tracking-normal! text-ink3">{say.on}</h3>
                <p>{say.checks(l.checks.map((c) => copy.checks[c].toLowerCase()))}</p>
              </div>
              <div>
                <h3 className="font-sans! text-[15px]! tracking-normal! text-ink3">{say.off}</h3>
                {l.off.map((o) => <p key={o.check}>{`${copy.checks[o.check]}. ${o.why}`}</p>)}
              </div>
              <div>
                <h3 className="font-sans! text-[15px]! tracking-normal! text-ink3">{say.clean}</h3>
                {l.cleanTakes.map((c) => <p key={c.check} className="mono text-[15px]">{say.cleanLine(copy.checks[c.check], c.failed, c.of)}</p>)}
              </div>
            </div>
          </article>
        ))}
        <article className="border-t border-line py-8">
          <h2 className="text-2xl">{say.notOffered}</h2>
          <ul className="mt-4 grid gap-2">{notOffered.map((l) => <li key={l.code}><span className="font-medium">{l.name}.</span> <span className="text-ink2">{l.reason}</span></li>)}</ul>
        </article>
      </div>
      <Section title={say.rules} id="rules">
        <Table label={say.rules} head={say.ruleColumns} rows={Object.entries(rules).map(([id, r]) => [<span key="i" className="mono">{id}</span>, r.when, r.next])} />
      </Section>
    </Page>
  );
}
