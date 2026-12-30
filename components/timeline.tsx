"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { copy } from "@/content/copy";
import { clock } from "@/lib/intake/time";
import type { Shown } from "@/lib/db/read";
import { playOnly } from "./player";
import { StateTag, toneOf } from "./state";

export interface Segment {
  n: number;
  startMs: number;
  endMs: number;
  approved: string;
  written: string | null;
  state: Shown;
  takes: number;
  href: string;
  peaks: number[];
}

const zooms = [0, 12, 28];

export function Timeline({ segments, trackUrl, language }: { segments: Segment[]; trackUrl: string | null; language: string }) {
  const audio = useRef<HTMLAudioElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const head = useRef<HTMLDivElement>(null);
  const [playing, setPlaying] = useState(false);
  const [picked, setPicked] = useState(segments[0]?.n ?? 1);
  const [zoom, setZoom] = useState(1);
  const total = (segments.at(-1)?.endMs ?? 1000) + 500;
  const perSecond = zooms[zoom] ?? 0;
  const width = perSecond ? Math.round((total / 1000) * perSecond) : 0;
  const at = (ms: number) => `${(ms / total) * 100}%`;
  const line = segments.find((s) => s.n === picked);

  const show = (ms: number) => {
    if (head.current) head.current.style.left = at(ms);
    const now = segments.findLast((s) => s.startMs <= ms);
    if (now) setPicked(now.n);
  };
  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    const step = () => {
      const a = audio.current;
      const box = scroller.current;
      if (a) {
        const ms = a.currentTime * 1000;
        show(ms);
        if (box) {
          const x = (ms / total) * box.scrollWidth;
          if (x < box.scrollLeft || x > box.scrollLeft + box.clientWidth * 0.8) box.scrollLeft = x - box.clientWidth * 0.2;
        }
      }
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  });
  const jump = (s: Segment) => {
    setPicked(s.n);
    if (head.current) head.current.style.left = at(s.startMs);
    if (audio.current) audio.current.currentTime = s.startMs / 1000;
  };
  const every = [5, 10, 15, 30, 60, 120].find((s) => (total / 1000 / s) * 64 < (width || 900)) ?? 300;
  const ticks = Array.from({ length: Math.floor(total / 1000 / every) + 1 }, (_, i) => i * every * 1000);

  return (
    <section aria-label={copy.runs.timeline}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        {trackUrl ? (
          <button type="button" className="btn btn-go" onClick={() => (playing ? audio.current?.pause() : audio.current && void playOnly(audio.current).catch(() => setPlaying(false)))}>
            {playing ? copy.player.pauseTrack : copy.player.track}
          </button>
        ) : <span className="hint">{copy.runs.noTrack}</span>}
        <div className="flex gap-1" role="group" aria-label={copy.runs.zoom}>
          {copy.runs.zooms.map((z, i) => <button key={z} type="button" className="btn btn-sm" aria-pressed={zoom === i} onClick={() => setZoom(i)}>{z}</button>)}
        </div>
      </div>
      <div className="timeline" ref={scroller}>
        <div className="lanes" style={{ width: width ? `max(100%, ${width}px)` : "100%" }}>
          <div className="ruler mono" aria-hidden="true">{ticks.map((t) => <span key={t} style={{ left: at(t) }}>{clock(t).slice(0, 5)}</span>)}</div>
          {segments.map((s) => (
            <button
              key={s.n}
              type="button"
              className={`seg ${toneOf(s.state)}`}
              aria-pressed={s.n === picked}
              aria-label={`${copy.line.title} ${s.n}, ${copy.states[s.state]}`}
              style={{ left: at(s.startMs), width: at(s.endMs - s.startMs) }}
              onClick={() => jump(s)}
            >
              <span className="mono">{s.n}</span>
              {s.peaks.length > 0 && (
                <svg className="shape" viewBox={`0 0 ${s.peaks.length} 40`} preserveAspectRatio="none" aria-hidden="true">
                  {s.peaks.map((p, i) => <rect key={i} x={i} y={20 - p * 20} width=".7" height={Math.max(1, p * 40)} />)}
                </svg>
              )}
            </button>
          ))}
          <div className="head" ref={head} style={{ left: 0 }} />
        </div>
      </div>
      {line && (
        <div className="panel grid gap-5 border-t-0 md:grid-cols-[1fr_1fr_auto]">
          <div>
            <p className="mono hint">{`${line.n}. ${clock(line.startMs)} – ${clock(line.endMs)}`}</p>
            <p className="mt-1 text-lg">{line.approved}</p>
          </div>
          <div className="md:pt-6"><p lang={language} className="text-lg text-ink2">{line.written ?? copy.line.noTranslation}</p></div>
          <div className="flex items-center gap-5 md:flex-col md:items-end">
            <StateTag state={line.state} />
            <Link className="btn btn-sm" href={line.href}>{copy.runs.openLine(line.n)}</Link>
          </div>
        </div>
      )}
      {trackUrl && (
        <audio ref={audio} src={trackUrl} preload="none" onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)} />
      )}
    </section>
  );
}
