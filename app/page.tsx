import Link from "next/link";
import type { ReactNode } from "react";
import { Leader } from "@/components/leader";
import { Motion } from "@/components/motion";
import { BackToBack, Player } from "@/components/player";
import { lineHref } from "@/components/run";
import { Icon, LanguageLabel } from "@/components/state";
import { Marked, TakePlayer, why } from "@/components/take";
import { date, dateTime } from "@/components/ui";
import { languageName } from "@/config/languages";
import { site } from "@/config/site";
import { checkNumbers } from "@/lib/checks";
import { numbersApproved } from "@/lib/checks/expect";
import { copy, seconds } from "@/content/copy";
import type { Example, TakeView } from "@/lib/db/read";
import { evidence } from "@/lib/evidence";
import { homeData, type HomeData } from "@/lib/home";
import { publicWorkspace } from "@/lib/server/auth";

export const dynamic = "force-dynamic";

export const revalidate = 60;

const home = copy.home;

const Screen = ({ id, label, claim, line, children, className = "" }: { id: string; label: string; claim: string; line: string; children: ReactNode; className?: string }) => (
  <section className={`screen ${className}`} id={id} aria-labelledby={`${id}-title`}>
    <div className="wrap">
      <p className="kicker">{label}</p>
      <h2 id={`${id}-title`}>{claim}</h2>
      <p className="say">{line}</p>
      <div className="mt-12" data-rise>{children}</div>
    </div>
  </section>
);

type Mistake = (typeof evidence.natural)[number];

/** The checks judge the saved transcript here too, so the reason shown is the one a run would give. */
function Clip({ clip, of }: { clip: Mistake["clips"][number]; of: Mistake }) {
  const year = numbersApproved(of.approved);
  const found = checkNumbers({ language: of.language, written: clip.spoken, slotMs: 0, numbers: year, names: [], glossary: [] }, clip.heard[0]?.text ?? "");
  const tone = found.passed ? "good" : "bad";
  return (
    <div className={`cue ${tone}`}>
      <p className={`tag ${tone}`}><Icon name={found.passed ? "tick" : "cross"} />{found.passed ? copy.review.right : copy.review.wrong}</p>
      <Player url={clip.audioUrl} peaks={clip.peaks} caption={home.hero.clip(clip.speechMs)} label={`${clip.label}, ${languageName(of.language)}`} />
      <p className={found.passed ? "text-ink2" : "text-lg"}>{found.passed ? home.hero.said(found.expected) : home.hero.wrongNumber(found.observed, found.expected)}</p>
    </div>
  );
}

const From = ({ e }: { e: Example }) => (
  <p className="hint mt-4"><Link href={lineHref(e.runId, e.line.n, e.language)}>{home.hero.from(e.title, e.line.n, languageName(e.language), date(e.date))}</Link></p>
);

function Side({ view, e, kept }: { view: TakeView; e: Example; kept: boolean }) {
  const heard = view.hearings[0];
  return (
    <div className="grid content-start gap-5 border-t-2 pt-5" style={{ borderColor: kept ? "var(--good)" : "var(--signal)" }}>
      <p className={`tag ${kept ? "good" : "bad"}`}><Icon name={kept ? "tick" : "cross"} />{kept ? home.hero.kept : home.hero.rejected}</p>
      <TakePlayer view={view} />
      {heard && <div className="text-2xl leading-snug lg:text-3xl"><Marked text={heard.transcript} against={`${e.line.written ?? ""} ${view.take.spoken}`} names={e.line.names} lang={e.language} passed={kept} /></div>}
      <p className="text-ink2">{why(view)}</p>
    </div>
  );
}

function SlotStory({ e }: { e: Example }) {
  const a = e.rejected.take.measurement;
  const b = e.kept.take.measurement;
  if (!a || !b) return null;
  const top = Math.max(a.speechMs, b.speechMs, a.slotMs);
  const at = (ms: number) => `${(ms / top) * 100}%`;
  const bar = (ms: number, take: number, over: boolean) => (
    <div>
      <p className="mono mb-2 text-[15px]">{`${copy.player.take(take)}, ${seconds(ms)}`}</p>
      <div className="relative h-14 md:h-20">
        <div data-grow className="absolute inset-y-0 left-0 bg-good" style={{ width: at(Math.min(ms, a.slotMs)) }} />
        {over && <div className="hatch absolute inset-y-0" style={{ left: at(a.slotMs), width: at(ms - a.slotMs) }} />}
      </div>
    </div>
  );
  return (
    <>
      <div className="relative grid gap-6 pt-9">
        <div className="pointer-events-none absolute inset-y-0 left-0 z-10 border-r-2 border-ink" style={{ width: at(a.slotMs) }}>
          <span className="mono absolute top-0 right-3 text-[15px] whitespace-nowrap">{home.slot.room(seconds(a.slotMs))}</span>
        </div>
        {bar(a.speechMs, e.rejected.take.number, a.overrunMs > 0)}
        {bar(b.speechMs, e.kept.take.number, b.speechMs > b.slotMs)}
      </div>
      <From e={e} />
    </>
  );
}

function Listeners({ e }: { e: Example }) {
  const { take, hearings } = e.rejected;
  return (
    <>
      <ol className="grid border border-line md:grid-cols-3">
        <li className="grid content-between gap-8 border-b border-line p-6 md:border-r md:border-b-0">
          <p><span className="hint block">{home.listeners.speaks}</span><span className="font-display text-2xl">{copy.providers[take.voice.provider]}</span><span className="mono hint block">{take.voice.model}</span></p>
          <TakePlayer view={e.rejected} />
        </li>
        {hearings.map((h, i) => (
          <li key={h.id} className="grid content-between gap-8 border-line p-6 not-last:border-b md:not-last:border-r md:not-last:border-b-0">
            <p><span className="hint block">{i === 0 ? home.listeners.first : home.listeners.second}</span><span className="font-display text-2xl">{copy.providers[h.listener.provider]}</span><span className="mono hint block">{h.listener.model}</span></p>
            <div className="text-lg"><Marked text={h.transcript} against={`${e.line.written ?? ""} ${take.spoken}`} names={e.line.names} lang={e.language} /></div>
          </li>
        ))}
      </ol>
      <p className="mt-5 text-lg">{why(e.rejected)}</p>
      <From e={e} />
    </>
  );
}

async function load(): Promise<{ data: HomeData | null; savedAt: string | null }> {
  try {
    return { data: await homeData(publicWorkspace()), savedAt: null };
  } catch {
    return { data: evidence.home, savedAt: evidence.savedAt };
  }
}

export default async function Home() {
  const { data, savedAt } = await load();
  const { hero, before, heard, slot } = data ?? { hero: null, before: null, heard: null, slot: null };
  const run = data?.finishedRun;
  const mistake = evidence.natural[0];
  return (
    <>
      <Leader />
      <Motion />
      <section className="hero">
        <div className="wrap">
          <p className="kicker">{home.hero.label}</p>
          <h1>{home.hero.claim}</h1>
          <div className="hero-grid">
            <div>
              <p className="say mt-0!">{home.hero.line}</p>
              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Link className="btn btn-go" href={run ? `/runs/${run.id}${hero ? `?lang=${hero.language}` : ""}` : "/runs"}>{home.hero.openRun}</Link>
                <Link className="btn" href="/try">{home.hero.tryOne}</Link>
              </div>
              <p className="hint mt-4">{home.hero.noSignUp}</p>
            </div>
            <div className="cues">
              {mistake && (
                <>
                  <div className="cue">
                    <p className="tag">{home.hero.approved}</p>
                    <p className="font-display text-2xl leading-snug md:text-[1.75rem]">{mistake.approved}</p>
                  </div>
                  {mistake.clips.slice(0, 2).map((c) => <Clip key={c.audioUrl} clip={c} of={mistake} />)}
                  <p className="hint mt-4"><Link href="/evidence">{home.hero.test(languageName(mistake.language), mistake.confirmedBy, date(mistake.on))}</Link></p>
                </>
              )}
              {savedAt && <p className="hint mt-2">{home.savedCopy(dateTime(savedAt))}</p>}
            </div>
          </div>
        </div>
      </section>

      {before && (
        <Screen id="before" {...home.rejected}>
          <p className="mb-8 max-w-[40ch] text-xl text-ink2">{before.line.approved}</p>
          <div className="grid gap-10 md:grid-cols-2">
            <Side view={before.rejected} e={before} kept={false} />
            <Side view={before.kept} e={before} kept />
          </div>
          <div className="mt-8 flex flex-wrap items-center gap-5"><BackToBack first={before.rejected.take.audioUrl} second={before.kept.take.audioUrl} /></div>
          <From e={before} />
        </Screen>
      )}
      {heard && <Screen id="listeners" label={home.listeners.label} claim={home.listeners.claim} line={home.listeners.line} className="bg-s1"><Listeners e={heard} /></Screen>}
      {slot && <Screen id="timing" label={home.slot.label} claim={home.slot.claim} line={home.slot.line}><SlotStory e={slot} /></Screen>}
      {data && (data.words.length > 0 || data.comparison) && (
        <Screen id="memory" {...home.dictionary} className="paper">
          <ul>
            {data.words.map((w) => (
              <li key={w.id} className="grid gap-1 border-t border-current/25 py-5 md:grid-cols-[1fr_1.4fr_1fr] md:items-baseline md:gap-8">
                <span className="font-display text-2xl">{w.term}</span>
                <span lang={w.language} className="text-2xl">{w.spoken ?? w.written}</span>
                {w.source.type === "learned" && <Link className="text-[15px]" href={lineHref(w.source.runId, w.source.line, w.language)}>{`${copy.dictionary.learned(w.source.line, w.source.take)}, ${languageName(w.language)}`}</Link>}
              </li>
            ))}
          </ul>
          {data.comparison && <p className="mt-8 max-w-[52ch] text-xl">{copy.dictionary.comparison(data.comparison.first.retakes, data.comparison.second.retakes, data.comparison.used)}</p>}
        </Screen>
      )}
      {data && (
        <Screen id="languages" label={home.languages.label} claim={home.languages.claim(data.languages.map((l) => l.name))} line={home.languages.line}>
          <ul className="border-t border-line">
            {data.languages.map((l) => (
              <li key={l.code} className="border-b border-line">
                <Link href={`/languages#${l.code}`} className="flex flex-wrap items-baseline justify-between gap-3 py-5 no-underline hover:bg-s1">
                  <span className="font-display text-3xl">{l.name}</span><LanguageLabel label={l.label ?? undefined} />
                </Link>
              </li>
            ))}
          </ul>
        </Screen>
      )}
      <Screen id="start" {...home.start}>
        <div className="flex flex-wrap items-center gap-4">
          <Link className="btn btn-go" href="/new">{home.start.startRun}</Link>
          <Link className="btn" href="/docs">{home.start.readDocs}</Link>
          <a href={site.repo}>{copy.nav.source}</a>
        </div>
      </Screen>
    </>
  );
}
