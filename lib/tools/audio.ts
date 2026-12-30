import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import ffmpegPath from "ffmpeg-static";
import { path as ffprobePath } from "ffprobe-static";
import { policy } from "@/config/policy";
import type { Measurement } from "@/lib/records";

const exec = promisify(execFile);
const { silenceDb, silenceSeconds } = policy.audio;

async function ffmpeg(args: string[]): Promise<string> {
  if (!ffmpegPath) throw new Error("ffmpeg isn't available on this platform");
  const { stderr } = await exec(ffmpegPath, ["-hide_banner", "-nostdin", "-y", ...args], { maxBuffer: 2e7 });
  return stderr;
}

export async function inFolder<T>(work: (dir: string) => Promise<T>): Promise<T> {
  const dir = await mkdtemp(join(tmpdir(), "tailpop-"));
  try {
    return await work(dir);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

export async function probe(file: string): Promise<number> {
  const { stdout } = await exec(ffprobePath, ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file]);
  const seconds = Number(stdout.trim());
  if (!Number.isFinite(seconds) || seconds <= 0) throw new Error("The audio has no length");
  return Math.round(seconds * 1000);
}

const last = (text: string, pattern: RegExp) => [...text.matchAll(pattern)].at(-1)?.[1];

export async function silence(file: string, durationMs: number): Promise<{ leadMs: number; tailMs: number }> {
  const log = await ffmpeg(["-i", file, "-af", `silencedetect=noise=${silenceDb}dB:d=${silenceSeconds}`, "-f", "null", "-"]);
  const starts = [...log.matchAll(/silence_start: (-?[\d.]+)/g)].map((m) => Math.max(0, Number(m[1]) * 1000));
  const ends = [...log.matchAll(/silence_end: ([\d.]+)/g)].map((m) => Number(m[1]) * 1000);
  const leadMs = (starts[0] ?? Infinity) < 20 ? (ends[0] ?? durationMs) : 0;
  const lastStart = starts.at(-1);
  const lastEnd = ends.at(-1) ?? 0;
  const open = starts.length > ends.length || durationMs - lastEnd < 60;
  const tailMs = lastStart !== undefined && lastStart >= leadMs && open ? durationMs - lastStart : 0;
  return { leadMs: Math.round(leadMs), tailMs: Math.max(0, Math.round(tailMs)) };
}

export async function loudness(file: string): Promise<{ lufs: number; peakDb: number }> {
  const log = await ffmpeg(["-i", file, "-af", "ebur128,volumedetect", "-f", "null", "-"]);
  const lufs = Number(last(log, /I:\s+(-?[\d.]+) LUFS/g));
  const peakDb = Number(log.match(/max_volume: (-?[\d.]+) dB/)?.[1]);
  return { lufs: Number.isFinite(lufs) ? lufs : -70, peakDb: Number.isFinite(peakDb) ? peakDb : -91 };
}

export async function measure(file: string, slotMs: number): Promise<Measurement> {
  const durationMs = await probe(file);
  const [quiet, loud] = await Promise.all([silence(file, durationMs), loudness(file)]);
  const speechMs = Math.max(0, durationMs - quiet.leadMs - quiet.tailMs);
  return {
    durationMs,
    speechMs,
    leadSilenceMs: quiet.leadMs,
    tailSilenceMs: quiet.tailMs,
    loudnessLufs: loud.lufs,
    peakDb: loud.peakDb,
    slotMs,
    overrunMs: Math.max(0, speechMs - slotMs),
  };
}

/** Peak level of 120 equal slices, 0 to 1, read from the decoded audio. */
export async function peaks(file: string, dir: string, slices = 120): Promise<number[]> {
  const raw = join(dir, "peaks.raw");
  await ffmpeg(["-i", file, "-ac", "1", "-ar", "8000", "-f", "s16le", raw]);
  const bytes = await readFile(raw);
  const samples = Math.floor(bytes.length / 2);
  const size = Math.max(1, Math.floor(samples / slices));
  return Array.from({ length: Math.min(slices, samples) }, (_, i) => {
    let top = 0;
    for (let s = i * size; s < Math.min(samples, (i + 1) * size); s++) top = Math.max(top, Math.abs(bytes.readInt16LE(s * 2)));
    return Number((top / 32768).toFixed(3));
  });
}

export async function fit(file: string, tempo: number, out: string) {
  if (tempo < 1 || tempo > policy.timing.fitCeiling) throw new Error("Tempo is outside the tested range");
  await ffmpeg(["-i", file, "-af", `atempo=${tempo.toFixed(4)}`, "-b:a", "128k", out]);
}

export interface Placed {
  file: string;
  startMs: number;
  leadSilenceMs: number;
}

export interface TrackReport {
  lengthMs: number;
  lufs: number;
  truePeakDb: number;
}

/** Kept takes start speaking at their slot on a silent bed. Loudness is measured first, then set. */
export async function assemble(takes: Placed[], lengthMs: number, dir: string) {
  const { lufs, truePeakDb, sampleRate, mp3Kbps } = policy.track;
  const wav = join(dir, "track.wav");
  const mp3 = join(dir, "track.mp3");
  const bed = join(dir, "bed.wav");
  const placed = takes.map(
    (t, i) =>
      `[${i + 1}:a]atrim=start=${(t.leadSilenceMs / 1000).toFixed(3)},asetpts=PTS-STARTPTS,aresample=${sampleRate},aformat=channel_layouts=mono,adelay=${t.startMs}:all=1[a${i}]`,
  );
  const mix = `[0:a]${takes.map((_, i) => `[a${i}]`).join("")}amix=inputs=${takes.length + 1}:normalize=0:duration=first[o]`;
  await writeFile(join(dir, "mix.txt"), [...placed, mix].join(";"));
  await ffmpeg([
    "-f", "lavfi", "-t", String(lengthMs / 1000), "-i", `anullsrc=r=${sampleRate}:cl=mono`,
    ...takes.flatMap((t) => ["-i", t.file]),
    "-filter_complex_script", join(dir, "mix.txt"), "-map", "[o]", "-c:a", "pcm_s16le", bed,
  ]);
  const target = `loudnorm=I=${lufs}:TP=${truePeakDb}:LRA=11`;
  const report = await ffmpeg(["-i", bed, "-af", `${target}:print_format=json`, "-f", "null", "-"]);
  const value = (key: string) => report.match(new RegExp(`"${key}"\\s*:\\s*"(-?[\\d.]+|-inf)"`))?.[1] ?? "-inf";
  const quiet = takes.length === 0 || value("input_i") === "-inf";
  const second = quiet
    ? "anull"
    : `${target}:measured_I=${value("input_i")}:measured_TP=${value("input_tp")}:measured_LRA=${value("input_lra")}:measured_thresh=${value("input_thresh")}:offset=${value("target_offset")}:linear=true`;
  await ffmpeg(["-i", bed, "-af", `${second},aresample=${sampleRate}`, "-c:a", "pcm_s16le", wav]);
  await ffmpeg(["-i", wav, "-b:a", `${mp3Kbps}k`, mp3]);
  const check = await ffmpeg(["-i", wav, "-af", "ebur128=peak=true", "-f", "null", "-"]);
  const made: TrackReport = {
    lengthMs: await probe(wav),
    lufs: Number(last(check, /I:\s+(-?[\d.]+) LUFS/g) ?? -70),
    truePeakDb: Number(last(check, /Peak:\s+(-?[\d.]+) dBFS/g) ?? -91),
  };
  return { wav, mp3, report: made };
}
