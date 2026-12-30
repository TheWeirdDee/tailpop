import { languageName } from "@/config/languages";
import { copy, seconds } from "@/content/copy";
import { markMissing } from "@/lib/checks/text";
import type { TakeView } from "@/lib/db/read";
import { rules } from "@/lib/router/rules";
import { Player } from "./player";
import { VerdictTag } from "./state";

export const caption = (v: TakeView) =>
  v.take.measurement ? copy.player.caption(v.take.number, v.take.measurement.speechMs, v.take.measurement.slotMs) : copy.player.unmeasured(v.take.number);

export const TakePlayer = ({ view, label }: { view: TakeView; label?: string }) => (
  <Player url={view.take.audioUrl} peaks={view.peaks} caption={caption(view)} label={label ?? copy.player.take(view.take.number)} />
);

/** The verdict in one plain sentence, taken from the failed check itself. */
export function why(v: TakeView): string {
  const verdict = v.verdict;
  if (!verdict) return copy.line.noVerdict;
  if (verdict.outcome === "passed") return copy.line.passed;
  if (verdict.outcome === "listeners-disagree") return copy.line.disagree;
  const failed = (name: string) => verdict.checks.find((c) => c.check === name && !c.passed);
  const parts: string[] = [];
  const number = failed("numbers");
  if (number) parts.push(copy.home.hero.wrongNumber(number.observed, number.expected));
  const name = failed("names") ?? failed("glossary");
  if (name) parts.push(copy.line.missed(name.expected));
  const words = failed("dropped-words");
  if (words) parts.push(copy.line.heardShare(words.observed));
  const m = v.take.measurement;
  if (failed("timing") && m) parts.push(copy.line.over(m.overrunMs));
  if (failed("audio")) parts.push(`${copy.reasons["bad-audio"]}.`);
  return parts.join(" ") || verdict.reasons.map((r) => `${copy.reasons[r]}.`).join(" ");
}

/** Words the script doesn't have stand out, unless the take passed. */
export function Marked({ text, against, names, lang, passed = false }: { text: string; against: string; names: string[]; lang: string; passed?: boolean }) {
  if (passed) return <p lang={lang}>{text}</p>;
  return (
    <p lang={lang}>
      {markMissing(text, against, names).map((w, i) => (
        <span key={i}>{w.missing ? <mark className="miss">{w.word}</mark> : w.word} </span>
      ))}
    </p>
  );
}

export function SlotBar({ view }: { view: TakeView }) {
  const m = view.take.measurement;
  if (!m) return null;
  const scale = 100 / Math.max(m.speechMs, m.slotMs);
  const inside = Math.min(m.speechMs, m.slotMs);
  return (
    <div>
      <div className="slot" role="img" aria-label={copy.line.slotBar(m.speechMs, m.slotMs)}>
        <div className="room" style={{ width: `${m.slotMs * scale}%` }} />
        <div className="talk" style={{ width: `${inside * scale}%` }} />
        {m.speechMs > m.slotMs && <div className="over" style={{ left: `${m.slotMs * scale}%`, width: `${(m.speechMs - m.slotMs) * scale}%` }} />}
      </div>
      <p className="mono hint">{copy.line.slotBar(m.speechMs, m.slotMs)}</p>
    </div>
  );
}

const Fact = ({ name, value }: { name: string; value: string }) => (
  <div>
    <dt className="hint">{name}</dt>
    <dd className="mono text-[15px]">{value}</dd>
  </div>
);

export function TakeCard({ view, written, names, language }: { view: TakeView; written: string; names: string[]; language: string }) {
  const { take, verdict, decision, plan } = view;
  const m = take.measurement;
  const say = copy.line;
  return (
    <article className="panel grid gap-5" id={`take-${take.number}`}>
      <header className="flex flex-wrap items-baseline justify-between gap-3">
        <h3 className="text-xl">{copy.player.take(take.number)}</h3>
        {verdict && <VerdictTag verdict={verdict} />}
      </header>
      <TakePlayer view={view} />
      <p className="text-lg">{why(view)}</p>
      {take.spoken !== written && (
        <div>
          <h4 className="hint">{say.spokenAs}</h4>
          <p lang={language}>{take.spoken}</p>
        </div>
      )}
      <div className="grid gap-4 md:grid-cols-2">
        {view.hearings.map((h) => (
          <div key={h.id}>
            <h4 className="hint">{say.heardBy(h.listener.model, copy.providers[h.listener.provider])}</h4>
            <Marked text={h.transcript || say.heardNothing} against={`${written} ${take.spoken}`} names={names} lang={language} passed={view.verdict?.outcome === "passed"} />
            {h.sharesProviderWithVoice && <p className="hint">{say.shares}</p>}
          </div>
        ))}
      </div>
      {m && (
        <dl className="flex flex-wrap gap-x-8 gap-y-3">
          <Fact name={say.facts.speech} value={seconds(m.speechMs)} />
          <Fact name={say.facts.silence} value={`${seconds(m.leadSilenceMs)} / ${seconds(m.tailSilenceMs)}`} />
          <Fact name={say.facts.loudness} value={`${m.loudnessLufs.toFixed(1)} LUFS`} />
          <Fact name={say.facts.peak} value={`${m.peakDb.toFixed(1)} dB`} />
          <Fact name={say.facts.voice} value={take.voice.model} />
          {take.tempo > 1 && <Fact name={say.facts.tempo} value={`${take.tempo.toFixed(2)}x`} />}
        </dl>
      )}
      {verdict && verdict.skipped.length > 0 && (
        <details className="hint">
          <summary className="cursor-pointer">{say.skipped(verdict.skipped.length)}</summary>
          <ul className="mt-2 grid gap-1">{verdict.skipped.map((s) => <li key={s.check}>{`${copy.checks[s.check]}. ${s.why}`}</li>)}</ul>
        </details>
      )}
      {decision && verdict?.outcome !== "passed" && (
        <p className="border-t border-line pt-4 text-ink2">{say.next(rules[decision.rule].next, decision.rule, rules[decision.rule].when)}</p>
      )}
      {plan && plan.respellings.length > 0 && (
        <p className="text-ink2" lang={language}>{plan.respellings.map((r) => `${r.term} → ${r.spoken}`).join(", ")}</p>
      )}
      {take.reusedFrom && <p className="hint">{say.reused}</p>}
      <span className="sr-only">{languageName(language)}</span>
    </article>
  );
}
