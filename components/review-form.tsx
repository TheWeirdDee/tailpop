"use client";

import { useState } from "react";
import { copy } from "@/content/copy";
import type { Review } from "@/lib/records";
import { Player } from "./player";
import { send } from "./send";

export interface ReviewItem {
  n: number;
  approved: string;
  url: string;
  peaks: number[];
  caption: string;
}

const kinds = Object.entries(copy.review.kinds) as [Review["wrongAbout"][number], string][];
const answers = [["right", copy.review.right], ["wrong", copy.review.wrong], ["not-sure", copy.review.notSure]] as const;

export function ReviewForm({ token, items, language }: { token: string; items: ReviewItem[]; language: string }) {
  const say = copy.review;
  const [name, setName] = useState("");
  const [begun, setBegun] = useState(false);
  const [at, setAt] = useState(0);
  const [wrong, setWrong] = useState(0);
  const [answer, setAnswer] = useState<Review["answer"] | null>(null);
  const [about, setAbout] = useState<Review["wrongAbout"]>([]);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const item = items[at];

  if (!begun)
    return (
      <form
        className="grid max-w-md gap-5"
        onSubmit={(e) => {
          e.preventDefault();
          setBegun(true);
        }}
      >
        <label className="field">
          <span>{say.name}</span>
          <input className="input" required minLength={2} maxLength={80} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
          <span className="hint font-normal!">{say.nameHint}</span>
        </label>
        <button type="submit" className="btn btn-go justify-self-start">{say.begin}</button>
      </form>
    );
  if (!item) return <p className="font-display text-3xl" role="status">{say.done(items.length, wrong)}</p>;

  const next = async () => {
    if (!answer) return;
    setBusy(true);
    const reply = await send(`/api/review/${token}`, { reviewer: name.trim(), line: item.n, answer, wrongAbout: answer === "wrong" ? about : [], note });
    setBusy(false);
    if (!reply.ok) return setError(reply.error);
    if (answer === "wrong") setWrong(wrong + 1);
    setError("");
    setAnswer(null);
    setAbout([]);
    setNote("");
    setAt(at + 1);
  };
  return (
    <div className="grid max-w-3xl gap-8">
      <div>
        <p className="mono hint" role="status">{say.progress(at, items.length)}</p>
        <div className="mt-2 h-1 bg-s2"><div className="h-1 bg-signal" style={{ width: `${(at / items.length) * 100}%` }} /></div>
      </div>
      <p className="font-display text-3xl leading-tight md:text-4xl">{item.approved}</p>
      <Player key={item.n} url={item.url} peaks={item.peaks} caption={item.caption} label={`${copy.line.title} ${item.n}, ${language}`} />
      <fieldset className="grid gap-3">
        <legend className="mb-3">{say.ask}</legend>
        <div className="flex flex-wrap gap-3">
          {answers.map(([value, text]) => (
            <button key={value} type="button" aria-pressed={answer === value} className={`btn min-w-28 ${answer === value ? "btn-go" : ""}`} onClick={() => setAnswer(value)}>{text}</button>
          ))}
        </div>
      </fieldset>
      {answer === "wrong" && (
        <fieldset>
          <legend className="mb-2">{say.about}</legend>
          <div className="flex flex-wrap gap-x-6">
            {kinds.map(([k, text]) => (
              <label key={k} className="flex min-h-11 items-center gap-2">
                <input type="checkbox" checked={about.includes(k)} onChange={() => setAbout(about.includes(k) ? about.filter((x) => x !== k) : [...about, k])} />{text}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <label className="field"><span>{say.note}</span><textarea className="input" maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} /></label>
      <div className="flex flex-wrap items-center gap-4">
        <button type="button" className="btn btn-go" disabled={!answer || busy} onClick={() => void next()}>{say.send}</button>
        {error && <p role="alert" className="error">{error}</p>}
      </div>
    </div>
  );
}
