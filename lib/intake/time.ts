/** Accepts 00:01:02,500, 01:02.5 and 62.5. */
export function parseTime(text: string): number | null {
  const m = text.trim().match(/^(?:(?:(\d{1,2}):)?(\d{1,2}):)?(\d+)(?:[.,](\d{1,3}))?$/);
  if (!m) return null;
  const [, h = "0", min = "0", s = "0", ms = "0"] = m;
  return ((Number(h) * 60 + Number(min)) * 60 + Number(s)) * 1000 + Number(ms.padEnd(3, "0"));
}

const two = (n: number) => String(n).padStart(2, "0");

export const srtTime = (ms: number) =>
  `${two(Math.floor(ms / 3_600_000))}:${two(Math.floor(ms / 60_000) % 60)}:${two(Math.floor(ms / 1000) % 60)},${String(ms % 1000).padStart(3, "0")}`;

export const clock = (ms: number) =>
  `${two(Math.floor(ms / 60_000))}:${two(Math.floor(ms / 1000) % 60)}.${Math.floor((ms % 1000) / 100)}`;

export const toSrt = (lines: { startMs: number; endMs: number; text: string }[]) =>
  lines.map((l, i) => `${i + 1}\n${srtTime(l.startMs)} --> ${srtTime(l.endMs)}\n${l.text}\n`).join("\n");
