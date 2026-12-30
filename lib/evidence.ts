import { z } from "zod";
import saved from "@/data/evidence.json";
import type { HomeData } from "@/lib/home";
import { Reason } from "@/lib/records";

const Heard = z.object({ model: z.string(), text: z.string() });

/** One recording made with a known fault, to see whether the checks catch it. */
export const Planted = z.object({
  id: z.string(),
  language: z.string(),
  fault: z.enum(["number", "name", "dropped-words", "overrun"]),
  approved: z.string(),
  written: z.string(),
  spoken: z.string(),
  voice: z.string(),
  heard: z.array(Heard),
  outcome: z.enum(["passed", "rejected", "listeners-disagree"]),
  reasons: z.array(Reason),
  /** Caught for the fault that was planted, not for some other reason. */
  caught: z.boolean(),
  audioUrl: z.url(),
  on: z.string(),
});
export type Planted = z.infer<typeof Planted>;

export const Natural = z.object({
  title: z.string(),
  approved: z.string(),
  language: z.string(),
  confirmedBy: z.string(),
  on: z.string(),
  clips: z.array(z.object({ label: z.string(), spoken: z.string(), right: z.boolean(), voice: z.string(), heard: z.array(Heard), audioUrl: z.url(), peaks: z.array(z.number()), speechMs: z.number() })),
});

const Evidence = z.object({
  savedAt: z.string().nullable(),
  /** The home page's data as it was at `savedAt`, shown when the store can't be reached. */
  home: z.custom<HomeData>().nullable(),
  planted: z.array(Planted),
  natural: z.array(Natural),
  /** Mistakes the checks let through, found afterwards by reading the run. */
  slipped: z.array(z.object({ text: z.string(), href: z.string(), on: z.string() })),
  tests: z.array(z.object({ name: z.string(), result: z.string(), on: z.string() })),
});

export const evidence = Evidence.parse(saved);
