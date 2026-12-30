"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { policy } from "@/config/policy";
import { copy, seconds } from "@/content/copy";
import { send } from "./send";

export function TryForm({ languages, first, chips, busy }: { languages: { code: string; name: string }[]; first: string; chips: readonly string[]; busy: boolean }) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [language, setLanguage] = useState(first);
  const [slotMs, setSlot] = useState<number>(policy.trySlotMs.default);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const say = copy.try;
  const submit = async () => {
    const sentence = text.trim();
    if (sentence.length < 3) return setError(say.empty);
    if (sentence.length > policy.script.visitorChars) return setError(say.tooLong);
    setSending(true);
    setError(null);
    const reply = await send("/api/try", { text: sentence, language, slotMs });
    setSending(false);
    if (!reply.ok) return setError(reply.error);
    router.push(`/try?run=${String(reply.data.id)}`, { scroll: false });
  };
  return (
    <form
      className="grid gap-6"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <label className="field">
        <span>{say.sentence}</span>
        <textarea className="input text-lg" value={text} placeholder={say.placeholder} onChange={(e) => setText(e.target.value)} aria-describedby="count" />
        <span id="count" className={`mono text-right text-[13px]! ${text.length > policy.script.visitorChars ? "text-signaltext" : "text-ink3"}`}>{`${text.length} / ${policy.script.visitorChars}`}</span>
      </label>
      <div>
        <p className="hint mb-2">{say.chips}</p>
        <div className="flex flex-wrap gap-2">
          {chips.map((c) => <button key={c} type="button" className="btn btn-sm h-auto! py-2 text-left whitespace-normal!" onClick={() => setText(c)}>{c}</button>)}
        </div>
      </div>
      <fieldset className="grid gap-3">
        <legend className="mb-3">{say.language}</legend>
        <div className="flex flex-wrap gap-5">
          {languages.map((l) => (
            <label key={l.code} className="flex min-h-11 items-center gap-2">
              <input type="radio" name="language" checked={language === l.code} onChange={() => setLanguage(l.code)} />{l.name}
            </label>
          ))}
        </div>
      </fieldset>
      <label className="field">
        <span className="mono">{say.slot(seconds(slotMs))}</span>
        <input type="range" min={policy.trySlotMs.min} max={policy.trySlotMs.max} step={100} value={slotMs} aria-valuetext={seconds(slotMs)} onChange={(e) => setSlot(Number(e.target.value))} />
        <span className="hint font-normal!">{say.tip}</span>
      </label>
      <p className="hint">{say.privacy}</p>
      <div className="flex flex-wrap items-center gap-4">
        <button type="submit" className="btn btn-go" disabled={sending || busy}>{sending || busy ? say.working : say.run}</button>
        <p role="alert" className="error">{error}</p>
      </div>
    </form>
  );
}
