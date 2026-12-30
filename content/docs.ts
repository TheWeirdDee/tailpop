import { languages, notOffered } from "@/config/languages";
import { policy } from "@/config/policy";
import { guardrails } from "@/lib/guardrails";
import { records } from "@/lib/records";
import { rules } from "@/lib/router/rules";
import { list } from "./copy";

export interface Doc {
  slug: string;
  title: string;
  summary: string;
  /** Paragraphs split by blank lines. A block may start with "## ", "- " or "```". */
  body: string;
}

const names = list(languages.map((l) => l.name));
const fence = "```";

export const docs: Doc[] = [
  {
    slug: "quickstart",
    title: "Quickstart",
    summary: "Hear a finished run, try one sentence, then start your own run.",
    body: `Tailpop takes an approved English script with timings. It translates each line, voices it, listens to the recording, and records it again when something is wrong.

## Look first
Open Runs and pick a finished run. Every take is there, with the reason it was kept or rejected. No sign-up.

## Try one sentence
On Try it, type up to ${policy.script.visitorChars} characters, pick a language and a slot length, and press Run it. Make the slot too short and it will reword the line.

## Start a run
- Open Start a run and press Make a workspace.
- Save the edit link. It is shown once.
- Choose a script, pick languages, say who holds the rights, and start.

Languages offered now: ${names}.`,
  },
  {
    slug: "script-format",
    title: "Script format",
    summary: "The SRT and CSV files Tailpop reads.",
    body: `Upload an SRT file, or a CSV with a header row and these columns.

${fence}
line,start,end,speaker,text
1,00:00:01.000,00:00:04.300,narrator,Amina sells rice in a small shop in Kano.
${fence}

Times can be 00:01:02.500, 00:01:02,500, 01:02.5 or 62.5.

## A translation you already trust
Add a column named ${languages.map((l) => `text_${l.code}`).join(", ")}. Tailpop voices that wording and doesn't translate the line. It only changes the wording when a take can't fit its slot.

## What is refused
- A line that ends before it starts, or overlaps the one before it.
- A slot under ${(policy.script.minSlotMs / 1000).toFixed(1)} s.
- More than ${policy.script.maxLines} lines, or a file over 1 MB.
- The same line number twice.

Each problem names its line, so you can fix the file and upload it again.

## Where it goes
The file itself isn't stored. Its lines are saved in your workspace, and only your edit link and your reviewer links open them. The audio made from them is different: each recording has a long, unguessable address that anyone who has it can play.`,
  },
  {
    slug: "dictionary-format",
    title: "Dictionary format",
    summary: "Names and terms you want said a certain way.",
    body: `A CSV with a header row.

${fence}
term,kind,language,written,spoken,note
Chinedu,name,yo,Chinedu,Chí-né-dù,
SMS,keep,*,SMS,,
${fence}

- term is the word in the English script.
- kind is name, glossary or keep. keep leaves the term in English.
- language is ${languages.map((l) => l.code).join(", ")}, or * for all.
- written is how it appears in the translation. Empty means the same as the term.
- spoken is what the voice is given. Empty means the written form.

Tailpop adds an entry by itself when a respelling turned a failed take into a passing one on the same voice. It never replaces an entry a person added.`,
  },
  {
    slug: "how-a-line-is-checked",
    title: "How a line is checked",
    summary: "The steps between an English line and a kept take.",
    body: `- The English is locked. Its fingerprint is checked before every step.
- The line is drafted to a length that should fit the slot, from the measured speaking rate of the voice.
- Code checks the draft for every number and name, and for chat phrases.
- A voice records it.
- ffmpeg measures speech length, silence, loudness and peak.
- A listener from another provider writes down what it hears.
- Code compares that with the approved line.
- If it hears a problem, a second listener from a different provider hears the take too.
- If both agree something is wrong, a rule picks the fix and the line is recorded again.
- If they disagree, the line gets one more clean take before anything is changed.
- A take that passes is kept. A line that runs out of takes goes to a person.

Models translate, speak and transcribe. Code decides whether a take passes and what happens next.`,
  },
  {
    slug: "the-checks",
    title: "The checks",
    summary: "What each check compares, and the limits it uses.",
    body: `- Timing. Speech may run up to ${policy.timing.overrunToleranceMs} ms past the slot.
- Numbers. Every amount, date and count in the approved line must be heard, and no other number may be. A translation with a number the English doesn't have is refused before it is voiced. Number words in ${names} are read as numbers.
- Names. Each name must be heard. One letter in six may differ, because listeners spell names in their own way.
- Glossary. Each fixed term must be heard.
- Dropped words. At least ${policy.wordsHeardFloor * 100}% of the written words must be heard. Where this check is off, a take with under ${policy.wordsHeardLeast * 100}% is still refused.
- Audio. A silent, very short or clipped take is rejected.

Accents and tone marks are ignored when words are compared, because listeners write them differently. So Tailpop can't tell when a tone is wrong. A person has to hear that.

The English back-translation is shown to help people. It never decides a line, because in testing it changed numbers that were correct.`,
  },
  {
    slug: "languages",
    title: "Languages",
    summary: "What is offered, what isn't, and what the labels mean.",
    body: `Offered: ${names}.

A language is offered when a voice can speak it and two listeners from two providers can hear it well enough to check it.

## Not offered
${notOffered.map((l) => `- ${l.name}. ${l.reason}`).join("\n")}

## Labels
- Reviewer feedback means someone with a review link has answered on its lines. The label says how many lines and the name they typed. Tailpop doesn't verify who they are or that they speak the language.
- Machine-only means no one has reviewed it yet.

## Checks that are off
${languages.map((l) => `- ${l.name}. ${l.off.map((o) => o.why).join(" ")}`).join("\n")}`,
  },
  {
    slug: "retakes",
    title: "Retakes",
    summary: "The rules that pick the next step after a failed take.",
    body: `The rules are read in code from one file, and every decision is saved with the numbers it used.

${Object.entries(rules).map(([id, r]) => `- ${id}. When ${r.when}: ${r.next}.`).join("\n")}

A line gets ${policy.takesPerLine.default} takes unless you choose another number, up to ${policy.takesPerLine.max}. A visitor's line gets ${policy.takesPerLine.visitor}.`,
  },
  {
    slug: "listeners",
    title: "Listeners",
    summary: "Why two models listen, and why neither made the recording.",
    body: `A voice model can say 2,600 when the script says 2,500 and still sound sure. So the model that speaks never checks itself.

The first listener always comes from a different provider than the voice. The second comes from a different provider than the first. When ElevenLabs speaks, the second listener is also from ElevenLabs, and the line says so.

The second listener is called when the first hears a problem. In a run you can ask for both on every line.

If both listeners mishear a take in the same way, a bad take can pass or a good one can fail. That is why lines can be reviewed by people.`,
  },
  {
    slug: "limits-and-caps",
    title: "Limits and caps",
    summary: "How much a run may spend, and what visitors may do.",
    body: `- Each run has a spend limit you set. It is checked before every paid step.
- Each day has a limit too. When either is reached, lines stop and wait. Raise the run's limit, up to the most this site allows, and its lines carry on. After a day's limit, carry on the next day.
- Visitors get ${policy.visitor.takesPerHour} live runs an hour each. At most ${policy.visitor.running} visitor runs go at once.
- Visitor sentences can have ${policy.script.visitorChars} characters.

Costs are worked out from list prices and shown on each run.

## What is always blocked
${Object.entries(guardrails).map(([id, text]) => `- ${id}. ${text}`).join("\n")}`,
  },
  {
    slug: "exports",
    title: "Exports",
    summary: "The files you get from a finished run.",
    body: `- Track, WAV or MP3. Every kept take at its place in the script, at ${policy.track.lufs} LUFS.
- SRT. The kept wording with the script's times.
- QC sheet, on the page, as CSV, or printed.
- Dictionary, as a CSV you can upload to another workspace.

A line that hasn't passed is silent in the track and left out of the SRT. The QC sheet lists it first. When a person approves it, the track is made again with the line in it. If that take would talk over the next line, it can only be approved by ticking a box that allows it, and the QC sheet says so.`,
  },
  {
    slug: "reviewer-links",
    title: "Reviewer links",
    summary: "Let someone who speaks the language check it.",
    body: `Open a finished run in your workspace and press Make a review link. Send it to someone who speaks the language. They need no account.

They give their name and hear one line at a time. For each they press Right, Wrong or Not sure, and can say what was wrong.

The link works for 14 days and opens one language of one run. The reviewer's name is shown next to that language.

Tailpop doesn't verify who a reviewer is or that they speak the language. Anyone with the link can answer under any name, so send it only to someone you know. An answer from one link never replaces an answer from another.`,
  },
  {
    slug: "running-it-yourself",
    title: "Running it yourself",
    summary: "The keys, commands and services behind it.",
    body: `You need Node 22.19 or newer, a Postgres database and a Vercel Blob store.

${fence}
npm ci
cp .env.example .env
npm run db:migrate
npm run workspace
npm run dev
npm test
npm run test:integration
${fence}

The workspace command prints the id to put in TAILPOP_PUBLIC_WORKSPACE, and your edit link.

- GEMINI_API_KEY translates and listens.
- ELEVENLABS_API_KEY speaks and listens.
- SPITCH_API_KEY is the first Yoruba voice.
- DATABASE_URL is Postgres. Tailpop uses Neon.
- BLOB_READ_WRITE_TOKEN stores audio.

The free allowances of these services are enough to try it.`,
  },
  {
    slug: "records",
    title: "Records",
    summary: "The fixed shapes a run writes.",
    body: `Every step writes a record with a fixed shape: ${list(Object.keys(records))}.

A written reply that doesn't fit is asked for once more. If it fails again the line goes to a person.

The Records page lists the fields with a real example, and finds any public record by its id.`,
  },
];
