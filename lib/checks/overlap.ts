import { policy } from "@/config/policy";

export interface Overlap {
  ms: number;
  /** The line it talks over. */
  next: number;
}

/** A take may run past its slot into silence. Running into the next line is different: both voices would be heard at once. */
export function overlapOf(line: { startMs: number }, speechMs: number, next: { n: number; startMs: number } | undefined): Overlap | null {
  if (!next) return null;
  const ms = line.startMs + speechMs - next.startMs;
  return ms > policy.timing.overrunToleranceMs ? { ms, next: next.n } : null;
}
