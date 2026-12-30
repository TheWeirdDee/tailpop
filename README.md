Tailpop listens to every dubbed line against the approved script and re-records the ones that came out wrong.

On 30 Dec 2026 it finished four full runs in Yoruba, French and Hausa: 141 lines, 163 takes. It threw away 32 takes after checking them and handed 10 lines to a person. Every take is playable at **https://tailpop.vercel.app**, including the bad ones.

[![ci](https://github.com/TheWeirdDee/tailpop/actions/workflows/ci.yml/badge.svg)](https://github.com/TheWeirdDee/tailpop/actions/workflows/ci.yml)

- [Try it in 60 seconds](#try-it-in-60-seconds-no-sign-up)
- [What it is](#what-it-is-and-who-it-is-for)
- [Where to find each thing](#where-to-find-each-thing)
- [Run it](#run-it)
- [How it works](#how-it-works)
- [Architecture and setup summary](#architecture-and-setup-summary)
- [Evidence](#evidence)
- [Languages](#languages)
- [Credits](#credits)
- [Built during the event](#built-during-the-event)
- [Limits](#limits)

## Try it in 60 seconds, no sign-up

1. Open [tailpop.vercel.app](https://tailpop.vercel.app). Play the voice that got the year wrong, then the one that got it right.
2. Press **Open a finished run**. Open a line marked *Passed on retake* and read why its first take was refused.
3. Press **Try one sentence**. Pick an example, drag the slot short, press **Run it** and watch the steps.
4. Press **See the trace for this run** and open the five tabs.

## What it is and who it is for

Tailpop is for people who dub narrated video and can't speak every language they publish in.
You upload an approved English script with timings. It hands back an audio track for each language.
A voice model can say 2,600 when the script says 2,500 and still sound sure, so Tailpop never lets the voice check itself.
Other models write down what they hear, code compares that with the script, and a failed line is recorded again.

## Where to find each thing

| Judging criterion | Page | Files |
| --- | --- | --- |
| Technical architecture and engineering depth | [a run's trace](https://tailpop.vercel.app/runs/run_f1375f33eeb948f59448/trace) | [lib/machine](lib/machine), [lib/checks](lib/checks), [lib/router](lib/router), [tests](tests) |
| Innovation and originality | [home](https://tailpop.vercel.app), [a line with its takes](https://tailpop.vercel.app/runs/run_f1375f33eeb948f59448/lines/3?lang=yo) | [lib/machine/steps.ts](lib/machine/steps.ts) |
| Real-world utility and scalability | [a QC sheet](https://tailpop.vercel.app/runs/run_f1375f33eeb948f59448/qc), [evidence](https://tailpop.vercel.app/evidence) | [config/policy.ts](config/policy.ts), [lib/db/log.ts](lib/db/log.ts) |
| Execution and demo clarity | [try one sentence](https://tailpop.vercel.app/try), [docs](https://tailpop.vercel.app/docs) | [app](app), [components](components) |

| Trait | Page | Files |
| --- | --- | --- |
| Routing | [/languages](https://tailpop.vercel.app/languages) | [lib/router/rules.ts](lib/router/rules.ts), [lib/router/routes.ts](lib/router/routes.ts) |
| Structured outputs | [/records](https://tailpop.vercel.app/records) | [lib/records/index.ts](lib/records/index.ts) |
| Memory and state | [/dictionary](https://tailpop.vercel.app/dictionary) | [lib/memory/index.ts](lib/memory/index.ts), [lib/db/schema.ts](lib/db/schema.ts) |
| Tool execution | [/tools](https://tailpop.vercel.app/tools) | [lib/tools](lib/tools), [lib/providers](lib/providers) |
| Guardrails | [/guardrails](https://tailpop.vercel.app/guardrails) | [lib/guardrails/index.ts](lib/guardrails/index.ts) |

The trace of every run shows all five, one tab each.

## Run it

You need Node 22.19 or newer, a Postgres database on [Neon](https://neon.tech) and a [Vercel Blob](https://vercel.com/docs/vercel-blob) store with public access.

```
npm ci
cp .env.example .env
npm run db:migrate
npm run workspace
npm run dev
```

`npm run workspace` prints an id for `TAILPOP_PUBLIC_WORKSPACE` and an edit link. Runs in that workspace are the public ones.

| Name | What it is for |
| --- | --- |
| `DATABASE_URL` | Neon Postgres |
| `BLOB_READ_WRITE_TOKEN` | Audio files |
| `GEMINI_API_KEY` | Translating, and one listener. Needed for every language |
| `ELEVENLABS_API_KEY` | The French and Hausa voice, the backup Yoruba voice, and one listener. Needed for every language |
| `SPITCH_API_KEY` | The first Yoruba voice, and the English back-translation shown to people |
| `TAILPOP_PUBLIC_WORKSPACE` | The workspace visitors see |
| `TAILPOP_RUN_CAP_USD`, `TAILPOP_DAY_CAP_USD` | Optional. The most a run or a day may spend |

Checks and deploy:

```
npm run typecheck
npm test
npm run test:integration
npm run build
npx vercel deploy --prod --build-env TAILPOP_COMMIT=$(git rev-parse HEAD)
npm run smoke
```

No test needs a key. `npm test` judges saved transcripts of real recordings in [tests/fixtures/heard.json](tests/fixtures/heard.json).

`npm run test:integration` starts a throwaway Postgres and the real workflow engine, then drives the site's own routes: a script goes in, a planted wrong number is caught and fixed, a person approves a line, and a finished track comes out. It also breaks a step halfway, hits the spend limit and resumes, sends 20 requests at once, and tries every door of a private run without its key. ffmpeg is real. Google, ElevenLabs and Blob are stand-ins, so this says nothing about how good the voices are.

`npm run smoke` checks the live site and that it was built from your commit. The footer of every page links to that commit. `npm run smoke -- --take` records one real sentence too.

## How it works

One line goes through these steps. Each step is saved, so a crash or a deploy resumes where it stopped.

1. The English is fingerprinted. The fingerprint is checked before every step.
2. The line is drafted to a length that should fit its slot, from that voice's measured speaking rate. A translation you supply is used as it is.
3. Code checks the draft: every number and name is there, no number was added, no chat phrase got in.
4. Learned pronunciations are applied, and numbers are written in words where a voice misreads digits.
5. A voice records it.
6. ffmpeg measures speech length, silence, loudness and peak.
7. A listener from another provider writes down what it hears.
8. Code compares that with the script: numbers missing or added, names, glossary terms, missing words.
9. If something looks wrong, a second listener from a different provider hears the take too.
10. If the take failed, a rule picks the next step and the line goes round again.
11. A take that passes is kept. If a respelling fixed it, the dictionary remembers.
12. A line it can't fix goes to a person. Its slot stays silent until someone settles it.

**Who decides what.** Models translate, speak, transcribe and suggest a respelling. Code decides whether a take passes and what happens next.

| Rule | When | Next step |
| --- | --- | --- |
| R1 | a line starts | use the first voice for the language |
| R2 | the text check fails | write a new draft, with the failed checks named |
| R3 | over its slot by 8 percent or less | tighten the take, then listen again |
| R4 | over its slot by more than 8 percent | reword shorter. If no shorter wording keeps the meaning, a person decides |
| R5 | wrong number | write the number out in words |
| R6 | a name or glossary term came out wrong | respell the term |
| R7 | words dropped, or a number already in words came out wrong | record the same text again |
| R8 | the same reason twice on one voice | switch to the next voice |
| R9 | the listeners disagree | record one clean take of the same text |
| R10 | a provider fails or is over its limit | wait and ask again, then switch voice or hand the line to a person |
| R11 | the take limit is reached | hand the line to a person |
| R12 | a spend limit is reached | stop starting steps |

| Guardrail | Blocks |
| --- | --- |
| G1 | any change to the approved English after upload |
| G2 | a take beyond the line's limit, or a step beyond a run's or a day's spend limit |
| G3 | a full run without a workspace key, and visitor runs beyond 5 an hour each or 3 at once for everyone |
| G4 | a run without a rights statement |
| G5 | a language that isn't on the tested list. Each one has two listeners from two providers |
| G6 | voice cloning. Only ready-made voices can be used |
| G7 | a model reply that doesn't match its record twice in a row |
| G8 | chat phrases in a draft. The translator is also told to treat script text as text, not instructions |
| G9 | overlapping lines, slots under 1 s, more than 400 lines, visitor sentences over 200 characters |
| G10 | a line that hasn't passed from the exported track |

## Architecture and setup summary

The diagram and the tables are in [docs/architecture.md](docs/architecture.md).

**System design.** One Next.js app on Vercel. A run is a [Vercel Workflow](https://vercel.com/docs/workflow) that starts three lines at a time, each its own workflow. Every step reads its line from Postgres, does one thing, writes a record and ends. Ids are fixed by run, language, line and take, so a repeated step finds a take or transcript that was already saved instead of paying again. Lines waiting for a person sleep in a workflow of their own until someone answers.

**Audio.** No function accepts or returns audio. Scripts are sent as text, parsed and saved as lines in Postgres, and the file is not stored. Steps write takes to Blob and pages play them from there. ffmpeg runs inside the function for measuring, tightening and assembling.

**Models and tools.**

| Job | Model | Provider |
| --- | --- | --- |
| Translate, reword, respell | `gemini-3.1-flash-lite` | Google |
| Speak Yoruba | `spitch-tts`, voice funmi | Spitch |
| Speak French and Hausa, back up Yoruba | `eleven_v4` | ElevenLabs |
| Listen | `scribe_v3` | ElevenLabs |
| Listen | `gemini-transcribe-1` | Google |
| English back-translation, for people only | Spitch or Gemini, whichever didn't translate | Spitch, Google |
| Measure, tighten, assemble | ffmpeg and ffprobe | local binary |

**Errors and edge cases.**

- A rate limit waits as long as the provider asks, up to 65 s, up to three times. A dropped connection, a server error or a Google timeout is tried once more. A paid voice call that timed out isn't. Then the line moves to the next voice, or to a person.
- Every written model reply and transcript is parsed with zod. A written reply that doesn't fit is asked for once more.
- If one listener is down, the other hears the take.
- Spending is reserved before each paid call. At the limit, lines wait. Raising a run's limit, up to the most the site allows, carries on with the same wording and takes.
- If the database can't be reached, the home page shows a dated saved copy and other pages say so.
- Tone marks, spacing and long vowels are folded before words are compared, because listeners spell them differently.

**How to test.** `npm test` runs 94 tests over the number readers, the checks, the retake rules, the ten guardrails, the providers, the script parser and the record shapes. `npm run test:integration` runs 12 more over whole runs ([tests/integration](tests/integration)). [CI](.github/workflows/ci.yml) runs types, both sets of tests and a build on every push to `main`. On the live site, `/try` with a 2 s slot forces the reword path.

## Evidence

Everything below is on [/evidence](https://tailpop.vercel.app/evidence) with playable audio. Models are the ones named above. Costs use list prices read on 28 and 29 Dec 2026.

| Run, 30 Dec 2026 | Language | Lines | Takes | First take | On a retake | Needs a person | Cost |
| --- | --- | --- | --- | --- | --- | --- | --- |
| [A Tiny Seed](https://tailpop.vercel.app/runs/run_f1375f33eeb948f59448) | Yoruba | 39 | 46 | 31 | 7 | 1 | $0.093 |
| [A Tiny Seed, second time](https://tailpop.vercel.app/runs/run_7d325a183b134e68bea7) | Yoruba | 39 | 44 | 33 | 5 | 1 | $0.057 |
| [A Tiny Seed](https://tailpop.vercel.app/runs/run_904648cf95b94a699c85) | French | 39 | 43 | 37 | 1 | 1 | $0.234 |
| [Say the Number](https://tailpop.vercel.app/runs/run_e7d90c1c732d4becb75d) | Hausa | 24 | 30 | 11 | 6 | 7 | $0.134 |

Yoruba and French used the published human translations of the story. Only a line too long for its slot was reworded by a model. Hausa was machine-translated, and did worst.

The two Yoruba runs reused 31 and 34 recordings from earlier runs of the same text, so they cost less than a first run. An [earlier Yoruba run](https://tailpop.vercel.app/runs/run_0501d3a709494a298e0c) used an older version of the checks. It stays public and isn't counted.

**One take against the loop.** 25 of the 141 lines failed a check on their first take. The loop fixed 17 and handed 8 to a person. 2 more went to a person because Google didn't answer in time, so they were never recorded. Of the 32 takes thrown away, 23 ran over their slot. The rest had missing words or a wrong name, or the listeners disagreed. No voice said a wrong number in these runs. The same checks judged both, so this shows what the loop repaired, not an outside opinion.

**Planted errors.** On 30 Dec 2026, 16 takes were recorded with one fault each: 6 Yoruba, 6 French, 4 Hausa. Yoruba and French had two each of a changed number, a changed name and dropped words. Hausa had two numbers and two names, because its dropped-words check is off. All 16 were caught, each for the fault that was planted. It is a small set, the faults were chosen by hand, and no good takes were mixed in. The set is in [tests/fixtures/planted.json](tests/fixtures/planted.json) and the script is [scripts/evidence.ts](scripts/evidence.ts).

**A mistake nobody planted.** Given "2011" in digits, `eleven_v4` said a different number in Yoruba. Both listeners heard it. Divine Dilibe, who speaks Yoruba, confirmed it on 29 Dec 2026, and confirmed that two takes with the year in words are right. All three are on the page.

**Memory.** In the first Yoruba run, two lines were retaken because the voice blurred "Wangari". Divine Dilibe listened on 30 Dec 2026 and confirmed that both rejected takes say the name badly and both kept takes say it right. The difference is small, most of all on line 7. The respelling that fixed it was saved. In the second run both lines passed on the first take, and retakes fell from 7 to 5. Line 3 said exactly what the first run had kept, so that recording was reused. Line 7 used the saved respelling too.

**What it got wrong.** In the Hausa run the translator added a number the script didn't have on lines 9, 15 and 16, and the takes were kept. On line 14 the listener heard "Logozi" for Ngozi, and that was kept too, because a name opening a sentence wasn't checked. Both are now refused ([lib/checks/expect.ts](lib/checks/expect.ts)). Every saved transcript of the four runs was put through the newer checks, and line 14 was the only verdict that changed. The runs stay public as they were.

## Languages

| Language | Voice | First listener | Second listener | Checks off | Label |
| --- | --- | --- | --- | --- | --- |
| Yoruba | Spitch, then ElevenLabs | ElevenLabs, or Google when ElevenLabs speaks | Google, or ElevenLabs | meaning | Machine-only |
| French | ElevenLabs | Google | ElevenLabs | meaning | Machine-only |
| Hausa | ElevenLabs | Google | ElevenLabs | meaning, dropped words | Machine-only |

Machine-only means no one who speaks the language has reviewed a full run. A reviewer link changes the label to Human-checked, with the name the reviewer typed and how many lines they heard. Tailpop doesn't verify who they are or that they speak the language, and the label says so.

Not offered: Igbo, because the listeners misheard amounts that were spoken correctly. Nigerian Pidgin and Spanish, because they weren't tested enough.

## Credits

**Scripts.** *A Tiny Seed: The Story of Wangari Maathai* by Nicola Rijsdijk, illustrated by Maya Marshak, [African Storybook](https://africanstorybook.org/reader.php?id=9809), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). French by Boulanger Mirei, Translators without Borders. Yoruba from the Storybooks Nigeria edition, translator not named. Text split into one sentence per line, timings added, one missing space added in the Yoruba. In the runs, a few lines were reworded shorter to fit their slots. *Say the Number* is original fiction written for this project, drafted with an AI assistant at the direction of Divine Dilibe.

**Models and voices.** Google Gemini, ElevenLabs (`eleven_v4` with a ready-made voice, `scribe_v3`), Spitch (voice funmi). No voice was cloned.

**Services.** Vercel (Functions, Workflows, Blob), Neon Postgres.

**Libraries.** Next.js, React, Tailwind CSS, zod, Drizzle ORM, Neon serverless driver, Vercel Blob, Workflow SDK, ffmpeg-static, ffprobe-static, GSAP, Lenis, Vitest, tsx, TypeScript.

**Fonts.** Space Grotesk, Geist, IBM Plex Mono and Noto Sans, from Google Fonts.

**Help.** Designed, directed and tested by Divine Dilibe. Code written with an AI coding assistant.

## Built during the event

The event's build window is 1 to 31 December 2026. The first commit is dated 29 Dec 2026. Nothing here existed before the event.

## Limits

- Audio is stored under long, unguessable public addresses. Anyone who has an address can play it. Scripts are not stored as files.
- Reviewer names, and the name on an approved line, are whatever the person typed.
- Tone marks and tone are not judged. A take with the wrong tone can pass. A person has to hear that.
- A check is only as good as its listener. A line both listeners mishear the same way can pass or fail wrongly.
- When ElevenLabs speaks, the second listener is also from ElevenLabs. The page says so on those lines.
- All three languages are Machine-only. One Yoruba speaker has confirmed a few test clips, not a full run. No Hausa or French speaker has heard anything.
- Nobody outside the project has tested it yet.
- The dropped-words check is off for Hausa. It failed 1 of 5 good takes. Of the 17 Hausa lines that passed, 8 had no number, name or fixed term, so only their timing and audio were judged. A Hausa take with under 40% of its words is now refused.
- Some rejected takes sound nearly right. The rejected take of Yoruba line 3 was judged wrong by a Yoruba speaker on one listen and acceptable on another. Most rejections are for length, not for words.
- One short missing word, such as "not", can pass, because up to 20% of the words may go unheard.
- A take approved by a person can run over the start of the next line.
- Anyone can make a workspace, and all full runs share one daily limit, so a busy day can stop new ones.
- The clean-take tests are small: 11 Yoruba, 7 French and 5 Hausa takes.
- French spells endings that aren't pronounced, so a listener can write a different form of the same sound. French line 21 failed four takes on such words. No French speaker has judged it.
- Yoruba line 39 is with a person because the published translation, with its year in words, doesn't fit its slot.
- Voices give a different result each time, so a second run won't match the first.
- A crash in the seconds between a voice answering and the take being saved would pay for that take twice.
- It runs on free allowances. Google's free tier may use text to improve its products, and heavy use will meet rate limits. The site says this before you type.
- It makes audio tracks. It doesn't edit video or match lip movement.
- Prices and model names are as of 30 Dec 2026.
