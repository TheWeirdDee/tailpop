import type { ReactNode } from "react";
import { copy } from "@/content/copy";
import type { Label, Shown } from "@/lib/db/read";
import type { Verdict } from "@/lib/records";

export type Tone = "good" | "bad" | "warn" | "busy" | "still";

const paths: Record<string, ReactNode> = {
  tick: <path d="M2.5 7.5 5.5 10.5 11.5 3.5" />,
  retake: <path d="M11.5 7a4.5 4.5 0 1 1-1.4-3.2M11.5 1.5v3h-3" />,
  cross: <path d="m3 3 8 8M11 3l-8 8" />,
  person: <path d="M7 6.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM2 13c0-2.8 2.2-4.5 5-4.5S12 10.2 12 13" />,
  split: <path d="M7 13V7M7 7 2.5 2M7 7l4.5-5" />,
  dot: <circle cx="7" cy="7" r="3.5" />,
  arc: <path d="M7 1.500A5.5 5.5 0 1 1 1.5 7" />,
};

export const Icon = ({ name }: { name: keyof typeof paths }) => (
  <svg viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {paths[name]}
  </svg>
);

const look: Record<Shown, [Tone, string]> = {
  queued: ["still", "dot"],
  drafting: ["busy", "arc"],
  voicing: ["busy", "arc"],
  listening: ["busy", "arc"],
  retaking: ["busy", "arc"],
  passed: ["good", "tick"],
  passedOnRetake: ["good", "retake"],
  listenersDisagree: ["warn", "split"],
  needsPerson: ["bad", "person"],
  approvedByPerson: ["good", "person"],
};

export const toneOf = (state: Shown) => look[state][0];

export function StateTag({ state }: { state: Shown }) {
  const [tone, icon] = look[state];
  return (
    <span className={`tag ${tone}`}>
      <Icon name={icon} />
      {copy.states[state]}
    </span>
  );
}

export function VerdictTag({ verdict }: { verdict: Verdict }) {
  if (verdict.outcome === "passed") return <span className="tag good"><Icon name="tick" />{copy.states.passed}</span>;
  if (verdict.outcome === "listeners-disagree") return <StateTag state="listenersDisagree" />;
  return <span className="tag bad"><Icon name="cross" />{copy.line.rejected}</span>;
}

export function LanguageLabel({ label }: { label: Label | undefined }) {
  const human = label?.kind === "human";
  return (
    <span className={`tag ${human ? "good" : ""}`}>
      <Icon name={human ? "person" : "dot"} />
      {human ? copy.languageLabels.humanBy(label.names, label.lines) : copy.languageLabels.machine}
    </span>
  );
}
