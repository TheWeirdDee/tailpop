"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { copy } from "@/content/copy";
import { send, type Sent } from "./send";

function useSend() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ bad: boolean; text: string } | null>(null);
  const go = async (work: () => Promise<Sent>, done: string | ((data: Record<string, unknown>) => void)) => {
    setBusy(true);
    setMessage(null);
    const reply = await work();
    setBusy(false);
    if (!reply.ok) return setMessage({ bad: true, text: reply.error });
    if (typeof done === "string") setMessage({ bad: false, text: done });
    else done(reply.data);
    router.refresh();
  };
  const note = message && <p role="status" className={message.bad ? "error" : "text-good"}>{message.text}</p>;
  return { busy, go, note, router };
}

export function Retake({ runId, line, language }: { runId: string; line: number; language: string }) {
  const { busy, go, note } = useSend();
  return (
    <div className="grid gap-2">
      <button type="button" className="btn btn-go" disabled={busy} onClick={() => void go(() => send(`/api/runs/${runId}/lines/${line}/retake`, { language }), copy.line.starting)}>
        {copy.line.actions.retake}
      </button>
      {note}
    </div>
  );
}

export function RaiseLimit({ runId, capUsd, most }: { runId: string; capUsd: number; most: number }) {
  const { busy, go, note } = useSend();
  if (capUsd >= most) return <p className="text-ink2">{copy.runs.overLimit(most)}</p>;
  return (
    <form
      className="flex flex-wrap items-end gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        const value = Number(new FormData(e.currentTarget).get("cap"));
        void go(() => send(`/api/runs/${runId}/limit`, { capUsd: value }), copy.line.sent);
      }}
    >
      <label className="field"><span>{copy.runs.raise}</span><input className="input" name="cap" type="number" step="0.01" min={capUsd} max={most} defaultValue={Math.min(capUsd + 0.25, most).toFixed(2)} /></label>
      <button type="submit" className="btn btn-go" disabled={busy}>{copy.runs.raiseGo}</button>
      {note}
    </form>
  );
}

/** A person approves the last take, or rewrites the line and sends it round again. */
export function PersonForm({ runId, line, language, written, canApprove, overlap }: { runId: string; line: number; language: string; written: string; canApprove: boolean; overlap: string | null }) {
  const { busy, go, note, router } = useSend();
  const [name, setName] = useState("");
  const [text, setText] = useState(written);
  const [sent, setSent] = useState(false);
  const [allowOverlap, setAllow] = useState(false);
  useEffect(() => {
    if (!sent) return;
    const again = setInterval(() => router.refresh(), 3000);
    const stop = setTimeout(() => clearInterval(again), 120_000);
    return () => {
      clearInterval(again);
      clearTimeout(stop);
    };
  }, [sent, router]);
  const answer = (value: object) =>
    void go(async () => {
      const reply = await send(`/api/runs/${runId}/lines/${line}/approve`, { language, answer: { ...value, name } });
      if (reply.ok) setSent(true);
      return reply;
    }, copy.line.sent);
  const ready = name.trim().length > 1 && !busy;
  return (
    <div className="grid gap-4">
      <label className="field max-w-sm"><span>{copy.line.yourName}</span><input className="input" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} /></label>
      {canApprove && overlap && (
        <div>
          <p className="text-signaltext">{overlap}</p>
          <label className="flex min-h-11 items-center gap-3"><input type="checkbox" checked={allowOverlap} onChange={(e) => setAllow(e.target.checked)} />{copy.line.allowOverlap}</label>
        </div>
      )}
      {canApprove && <button type="button" className="btn btn-go justify-self-start" disabled={!ready || (overlap !== null && !allowOverlap)} onClick={() => answer({ action: "approve", allowOverlap })}>{copy.line.actions.approve}</button>}
      <label className="field"><span>{copy.line.newWording}</span><textarea className="input" lang={language} value={text} onChange={(e) => setText(e.target.value)} /></label>
      <button type="button" className="btn justify-self-start" disabled={!ready || !text.trim() || (canApprove && text === written)} onClick={() => answer({ action: "reword", text })}>{copy.line.actions.reword}</button>
      {note}
    </div>
  );
}

export function ReviewLink({ runId, language }: { runId: string; language: string }) {
  const { busy, go, note } = useSend();
  const [link, setLink] = useState("");
  if (link)
    return (
      <div className="field">
        <span>{copy.review.linkReady}</span>
        <input className="input mono" readOnly value={link} aria-label={copy.runs.reviewer} onFocus={(e) => e.currentTarget.select()} />
      </div>
    );
  return (
    <>
      <button type="button" className="btn" disabled={busy} onClick={() => void go(() => send(`/api/runs/${runId}/review`, { language }), (d) => setLink(`${location.origin}${String(d.link)}`))}>{copy.review.makeLink}</button>
      {note}
    </>
  );
}

export function EntryForm({ id, written, spoken, children }: { id: string; written: string; spoken: string; children: ReactNode }) {
  const { busy, go, note } = useSend();
  return (
    <details>
      <summary className="cursor-pointer underline">{children}</summary>
      <form
        className="mt-3 grid min-w-56 gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          void go(() => send(`/api/dictionary/${id}`, Object.fromEntries(new FormData(e.currentTarget)), "PATCH"), copy.dictionary.saved);
        }}
      >
        <label className="field"><span>{copy.dictionary.columns[2]}</span><input className="input" name="written" defaultValue={written} required /></label>
        <label className="field"><span>{copy.dictionary.columns[3]}</span><input className="input" name="spoken" defaultValue={spoken} /></label>
        <label className="field"><span>{copy.line.yourName}</span><input className="input" name="name" required minLength={2} /></label>
        <div className="flex gap-2">
          <button type="submit" className="btn btn-sm btn-go" disabled={busy}>{copy.dictionary.edit}</button>
          <button type="button" className="btn btn-sm" disabled={busy} onClick={() => void go(() => send(`/api/dictionary/${id}`, undefined, "DELETE"), copy.dictionary.saved)}>{copy.dictionary.remove}</button>
        </div>
        {note}
      </form>
    </details>
  );
}

export const PrintButton = () => <button type="button" className="btn no-print" onClick={() => window.print()}>{copy.qc.print}</button>;
