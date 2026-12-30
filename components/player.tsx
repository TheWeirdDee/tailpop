"use client";

import { useEffect, useRef, useState } from "react";
import { copy } from "@/content/copy";

/** One sound at a time across the whole page. */
let current: HTMLAudioElement | null = null;

export function playOnly(audio: HTMLAudioElement) {
  if (current && current !== audio) current.pause();
  current = audio;
  return audio.play();
}

interface Props {
  url: string;
  peaks: number[];
  caption: string;
  label: string;
}

export function Player({ url, peaks, caption, label }: Props) {
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [at, setAt] = useState(0);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    const step = () => {
      const a = audio.current;
      if (a?.duration) setAt(a.currentTime / a.duration);
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [playing]);

  const toggle = () => {
    const a = audio.current;
    if (!a) return;
    if (playing) a.pause();
    else playOnly(a).catch(() => setFailed(true));
  };
  const seek = (share: number) => {
    const a = audio.current;
    if (!a) return;
    const go = () => {
      a.currentTime = Math.min(1, Math.max(0, share)) * a.duration;
      setAt(share);
    };
    if (a.duration) go();
    else {
      a.addEventListener("loadedmetadata", go, { once: true });
      a.load();
    }
  };
  const top = Math.max(0.05, ...peaks);

  return (
    <div className="player">
      <button type="button" className="play" onClick={toggle} aria-pressed={playing} aria-label={`${playing ? copy.player.pause : copy.player.play}: ${label}`}>
        <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
          {playing ? <path d="M3 2h3.5v12H3zM9.5 2H13v12H9.5z" /> : <path d="M4 1.5v13l10-6.5z" />}
        </svg>
      </button>
      <svg
        className="wave"
        viewBox={`0 0 ${Math.max(1, peaks.length) * 3} 48`}
        preserveAspectRatio="none"
        role="slider"
        tabIndex={0}
        aria-label={copy.player.seek}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(at * 100)}
        onClick={(e) => {
          const box = e.currentTarget.getBoundingClientRect();
          seek((e.clientX - box.left) / box.width);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") seek(at + 0.05);
          if (e.key === "ArrowLeft") seek(at - 0.05);
        }}
      >
        {peaks.map((p, i) => {
          const h = Math.max(1.5, (p / top) * 46);
          return <rect key={i} className={i / peaks.length < at ? "past" : undefined} x={i * 3} y={24 - h / 2} width="2" height={h} />;
        })}
      </svg>
      <small className="mono">{failed ? copy.player.failed : caption}</small>
      <audio
        ref={audio}
        src={url}
        preload="none"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          setPlaying(false);
          setAt(0);
        }}
        onError={() => setFailed(true)}
      />
    </div>
  );
}

/** One round button, for lists where a waveform would be too much. */
export function PlayDot({ url, label }: { url: string; label: string }) {
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  return (
    <>
      <button
        type="button"
        className="play"
        aria-pressed={playing}
        aria-label={`${playing ? copy.player.pause : copy.player.play}: ${label}`}
        onClick={() => (playing ? audio.current?.pause() : audio.current && void playOnly(audio.current).catch(() => setPlaying(false)))}
      >
        <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
          {playing ? <path d="M3 2h3.5v12H3zM9.5 2H13v12H9.5z" /> : <path d="M4 1.5v13l10-6.5z" />}
        </svg>
      </button>
      <audio ref={audio} src={url} preload="none" onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)} />
    </>
  );
}

/** Plays the first rejected take, then the kept one, back to back. */
export function BackToBack({ first, second }: { first: string; second: string }) {
  const audio = useRef<HTMLAudioElement>(null);
  const [part, setPart] = useState<0 | 1 | 2>(0);
  const go = (next: 1 | 2) => {
    const a = audio.current;
    if (!a) return;
    a.src = next === 1 ? first : second;
    setPart(next);
    playOnly(a).catch(() => setPart(0));
  };
  return (
    <>
      <button type="button" className="btn" onClick={() => (part ? audio.current?.pause() : go(1))} aria-live="polite">
        {part === 0 ? copy.player.both : part === 1 ? copy.player.playingRejected : copy.player.playingKept}
      </button>
      <audio
        ref={audio}
        preload="none"
        onEnded={() => (part === 1 ? go(2) : setPart(0))}
        onPause={(e) => {
          if (!e.currentTarget.ended) setPart(0);
        }}
      />
    </>
  );
}
