"use client";

import { upload } from "@vercel/blob/client";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { policy } from "@/config/policy";
import { copy, seconds } from "@/content/copy";
import { parseDictionary, parseScript, type Parsed } from "@/lib/intake/script";
import { clock } from "@/lib/intake/time";
import type { NumberStyle } from "@/lib/records/settings";
import { send } from "./send";

export interface Choice {
  code: string;
  name: string;
  label: ReactNode;
  numbers: NumberStyle;
  voices: string[];
}

interface Props {
  owner: boolean;
  loaded: { entries: number; runs: number };
  choices: Choice[];
  notOffered: string[];
  capUsd: number;
}

const say = copy.new;
const Step = ({ n, title, children }: { n: number; title: string; children: ReactNode }) => (
  <section className="grid gap-5 border-t border-line pt-6 md:grid-cols-[200px_1fr]">
    <h2 className="flex items-baseline gap-3 text-xl"><span className="mono text-base text-ink3">{n}</span>{title}</h2>
    <div className="grid max-w-3xl gap-5">{children}</div>
  </section>
);

export function Workspace({ owner }: { owner: boolean }) {
  const router = useRouter();
  const [link, setLink] = useState("");
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const key = location.hash.match(/^#key=([\w-]{20,100})$/)?.[1];
    if (!key) return;
    void send("/api/workspace/session", { key }).then((r) => {
      router.replace("/new");
      if (r.ok) router.refresh();
      else setError(r.error);
    });
  }, [router]);
  const make = async () => {
    setBusy(true);
    const reply = await send("/api/workspace");
    setBusy(false);
    if (!reply.ok) return setError(reply.error);
    setLink(`${location.origin}${String(reply.data.link)}`);
    router.refresh();
  };
  return (
    <div className="panel grid gap-4">
      {link ? (
        <>
          <p>{say.link}</p>
          <div className="flex flex-wrap gap-2">
            <input className="input mono flex-1 min-w-60!" readOnly value={link} aria-label={say.link} onFocus={(e) => e.currentTarget.select()} />
            <button type="button" className="btn btn-go" onClick={() => void navigator.clipboard.writeText(link).then(() => setCopied(true))}>{copied ? say.copied : say.copyLink}</button>
          </div>
        </>
      ) : owner ? <p className="text-good">{say.open}</p> : (
        <>
          <p>{say.needsKey}</p>
          <div className="flex flex-wrap items-center gap-4">
            <button type="button" className="btn btn-go" disabled={busy} onClick={() => void make()}>{say.makeWorkspace}</button>
            <span className="hint">{say.workspaceHint}</span>
          </div>
        </>
      )}
      {error && <p role="alert" className="error">{error}</p>}
    </div>
  );
}

const Pick = ({ id, accept, onFile, label, name }: { id: string; accept: string; label: string; name: string; onFile: (f: File) => void }) => (
  <div
    className="flex flex-wrap items-center gap-4 border border-dashed border-line p-5"
    onDragOver={(e) => e.preventDefault()}
    onDrop={(e) => {
      e.preventDefault();
      const file = e.dataTransfer.files[0];
      if (file) onFile(file);
    }}
  >
    <label className="btn focus-within:outline-2 focus-within:outline-signal" htmlFor={id}>
      {say.choose}
      <input id={id} type="file" accept={accept} className="sr-only" aria-label={label} onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); }} />
    </label>
    <span className="mono hint">{name || accept}</span>
  </div>
);

export function NewRun({ owner, loaded, choices, notOffered, capUsd }: Props) {
  const router = useRouter();
  const [script, setScript] = useState<(Parsed & { file: File }) | null>(null);
  const [words, setWords] = useState<{ file: File; count: number; problems: Parsed["problems"] } | null>(null);
  const [title, setTitle] = useState("");
  const [picked, setPicked] = useState<string[]>([choices[0]?.code ?? ""]);
  const [numbers, setNumbers] = useState<Record<string, NumberStyle>>(Object.fromEntries(choices.map((c) => [c.code, c.numbers])));
  const [voices, setVoices] = useState<Record<string, number>>({});
  const [rights, setRights] = useState({ statement: "", confirmed: false, url: "", fiction: false });
  const [limits, setLimits] = useState({ takes: policy.takesPerLine.default as number, cap: capUsd, second: "on-problem" });
  const [phase, setPhase] = useState("");
  const [error, setError] = useState("");

  const cleared = rights.confirmed && rights.statement.trim().length >= 3;
  const ready = owner && script && script.problems.length === 0 && cleared && title.trim() && picked.length > 0 && !words?.problems.length;
  const put = (file: File) => {
    const kind = file.name.toLowerCase().endsWith(".srt") ? "srt" : "csv";
    const name = file.name.replace(/\.[^.]*$/, "").replace(/[^\w-]+/g, "-").slice(0, 60) || "script";
    return upload(`scripts/${name}.${kind}`, file, { access: "public", handleUploadUrl: "/api/blob/upload", contentType: kind === "srt" ? "application/x-subrip" : "text/csv" });
  };
  const go = async () => {
    if (!script || !ready) return;
    setError("");
    setPhase(say.uploading);
    try {
      const [main, dictionary] = await Promise.all([put(script.file), words ? put(words.file) : null]);
      setPhase(say.starting);
      const reply = await send("/api/runs", {
        title: title.trim(),
        scriptUrl: main.url,
        dictionaryUrl: dictionary?.url ?? null,
        languages: picked,
        numbers: Object.fromEntries(picked.map((c) => [c, numbers[c]])),
        firstVoice: Object.fromEntries(picked.flatMap((c) => (voices[c] ? [[c, voices[c]]] : []))),
        rights: { ...rights, url: rights.url.trim() || null },
        takeLimit: limits.takes,
        capUsd: limits.cap,
        secondListener: limits.second,
      });
      if (reply.ok) return router.push(`/runs/${String(reply.data.id)}`);
      setError(reply.error);
    } catch {
      setError(copy.errors.unexpected);
    }
    setPhase("");
  };

  return (
    <form
      className="grid gap-10"
      onSubmit={(e) => {
        e.preventDefault();
        void go();
      }}
    >
      <Step n={1} title={say.steps.script}>
        <p className="hint">{say.scriptHint}</p>
        <Pick
          id="script" accept=".srt,.csv" label={say.steps.script} name={script?.file.name ?? ""}
          onFile={(file) => void file.text().then((t) => {
            setScript({ ...parseScript(t), file });
            setTitle((now) => now || file.name.replace(/\.[^.]*$/, ""));
          })}
        />
        {script && script.problems.length > 0 && <ul className="error grid gap-1" role="alert">{script.problems.slice(0, 12).map((p, i) => <li key={i}>{p.message}</li>)}</ul>}
        {script && script.lines.length > 0 && (
          <>
            <p>{say.read(script.lines.length, seconds(script.lines.at(-1)?.endMs ?? 0))} {choices.map((c) => ({ c, n: script.lines.filter((l) => l.supplied[c.code]).length })).filter((x) => x.n).map(({ c, n }) => <span key={c.code}>{`${say.supplied(n, c.name)} `}</span>)}</p>
            <ol className="max-h-64 overflow-auto border border-soft bg-s1" tabIndex={0} aria-label={say.steps.script}>
              {script.lines.map((l) => <li key={l.line} className="grid grid-cols-[3rem_6rem_1fr] gap-2 border-b border-soft px-3 py-2 text-[15px]"><span className="mono">{l.line}</span><span className="mono hint">{clock(l.startMs)}</span>{l.text}</li>)}
            </ol>
          </>
        )}
        <label className="field"><span>{say.runTitle}</span><input className="input" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} /></label>
      </Step>
      <Step n={2} title={say.steps.dictionary}>
        {loaded.entries > 0 && <p>{say.dictionaryLoaded(loaded.entries, loaded.runs)}</p>}
        <p className="hint">{say.dictionaryHint}</p>
        <Pick id="dictionary" accept=".csv" label={say.steps.dictionary} name={words?.file.name ?? ""} onFile={(file) => void file.text().then((t) => { const p = parseDictionary(t); setWords({ file, count: p.entries.length, problems: p.problems }); })} />
        {words && (words.problems.length ? <ul className="error" role="alert">{words.problems.slice(0, 8).map((p, i) => <li key={i}>{p.message}</li>)}</ul> : <p>{say.entries(words.count)}</p>)}
      </Step>
      <Step n={3} title={say.steps.languages}>
        <ul className="grid gap-4">
          {choices.map((c) => {
            const on = picked.includes(c.code);
            return (
              <li key={c.code} className="grid gap-3 border-b border-soft pb-4">
                <label className="flex min-h-11 items-center gap-3">
                  <input type="checkbox" checked={on} onChange={() => setPicked(on ? picked.filter((x) => x !== c.code) : [...picked, c.code])} />
                  <span className="font-medium">{c.name}</span>{c.label}
                </label>
                {on && (
                  <div className="grid gap-4 pl-8 sm:grid-cols-2">
                    <label className="field"><span>{say.numbersIn(c.name)}</span>
                      <select className="input" value={numbers[c.code]} onChange={(e) => setNumbers({ ...numbers, [c.code]: e.target.value as NumberStyle })}>
                        {Object.entries(say.numberStyles).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                      </select>
                    </label>
                    {c.voices.length > 1 && (
                      <label className="field"><span>{say.firstVoice}</span>
                        <select className="input" value={voices[c.code] ?? 0} onChange={(e) => setVoices({ ...voices, [c.code]: Number(e.target.value) })}>
                          {c.voices.map((v, i) => <option key={v} value={i}>{v}</option>)}
                        </select>
                      </label>
                    )}
                  </div>
                )}
              </li>
            );
          })}
          {notOffered.map((n) => <li key={n} className="hint">{n}</li>)}
        </ul>
      </Step>
      <Step n={4} title={say.steps.rights}>
        <label className="field"><span>{say.rights.question}</span><input className="input" required maxLength={300} value={rights.statement} onChange={(e) => setRights({ ...rights, statement: e.target.value })} /></label>
        <label className="field"><span>{say.licenceUrl}</span><input className="input" type="url" pattern="https://.*" value={rights.url} onChange={(e) => setRights({ ...rights, url: e.target.value })} /></label>
        <label className="flex min-h-11 items-center gap-3"><input type="checkbox" checked={rights.confirmed} onChange={(e) => setRights({ ...rights, confirmed: e.target.checked })} />{say.rights.tick}</label>
        <label className="flex min-h-11 items-center gap-3"><input type="checkbox" checked={rights.fiction} onChange={(e) => setRights({ ...rights, fiction: e.target.checked })} />{say.fiction}</label>
        {!cleared && <p className="hint">{say.rights.blocked}</p>}
      </Step>
      <Step n={5} title={say.steps.limits}>
        <div className="grid gap-5 sm:grid-cols-2">
          <label className="field"><span>{say.takes}</span><input className="input" type="number" min={1} max={policy.takesPerLine.max} value={limits.takes} onChange={(e) => setLimits({ ...limits, takes: Number(e.target.value) })} /></label>
          <label className="field"><span>{say.cap}</span><input className="input" type="number" min={0.01} max={capUsd} step={0.01} value={limits.cap} onChange={(e) => setLimits({ ...limits, cap: Number(e.target.value) })} /></label>
        </div>
        <fieldset>
          <legend className="mb-2">{say.listeners}</legend>
          {([["on-problem", say.secondListener.onProblem], ["always", say.secondListener.always]] as const).map(([value, text]) => (
            <label key={value} className="flex min-h-11 items-center gap-3"><input type="radio" name="second" checked={limits.second === value} onChange={() => setLimits({ ...limits, second: value })} />{text}</label>
          ))}
        </fieldset>
        <p className="hint">{`${say.privacy} ${say.publicAudio}`}</p>
        <div className="flex flex-wrap items-center gap-4">
          <button className="btn btn-go" disabled={!ready || Boolean(phase)}>{phase || say.start}</button>
          {!owner && <span className="hint">{say.needsKey}</span>}
          {error && <p role="alert" className="error">{error}</p>}
        </div>
      </Step>
    </form>
  );
}
