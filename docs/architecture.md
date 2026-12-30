# Architecture

```mermaid
flowchart TD
  U[Browser] -->|script| S[(Postgres)]
  S --> R[Run workflow]
  R -->|three at a time| D
  subgraph Line workflow
    D[Draft] --> T{Text check, in code}
    T -->|fails, up to 3 drafts| D
    T -->|passes| V[Voice]
    V --> M[Measure with ffmpeg]
    M --> L1[First listener, another provider]
    L1 --> C{Checks, in code}
    C -->|doubt| L2[Second listener]
    L2 --> C
    C -->|failed| X[Rule picks the next step]
    X -->|reword| D
    X -->|respell, tighten or retake| V
  end
  C -->|passed| K[Kept take]
  X -->|out of takes| P[Person]
  P -->|approve| K
  P -->|reword| D
  K --> A[Assemble the track]
  A --> B[(Vercel Blob)]
  K -->|a respelling that worked| Y[(Dictionary)]
  Y --> D
```

## State of a line

`queued`, `drafting`, `voicing`, `measuring`, `listening`, `relistening`, `deciding`, then `passed`, `needs-person` or `approved-by-person`. Each change is a row in `line_event` with its cause. The run page follows those rows as they are written.

## What is stored

| Table | One row for |
| --- | --- |
| `run`, `run_language` | a run, and each of its languages with the finished track |
| `line`, `unit` | an approved English line, and that line in one language |
| `draft`, `take`, `hearing`, `verdict`, `retake_plan` | what was written, recorded, heard, decided and planned |
| `route_decision` | a rule that fired, with the numbers it used |
| `tool_call` | a call to a model, ffmpeg or storage, with time and cost |
| `guardrail_event` | a refusal and its reason |
| `dictionary_entry`, `dictionary_change`, `speaking_rate` | what is remembered between runs |
| `spend` | reserved and spent money, per day and lane |
| `workspace`, `review_link`, `review` | who may edit, and what reviewers said |

Edit keys and review links are stored as hashes. The key itself is shown once.

## Repeats and failures

- Ids come from the run, language, line and take number. A step that runs twice finds the take, transcript or verdict it already saved.
- The next step chosen after a failed take is saved with that take, so a resumed line follows the same path.
- A take with the same voice, language and text as an earlier one in the workspace is reused, unless it is a deliberate retake.
- A paid call reserves its estimate first. The real cost replaces it afterwards.
- Visitors have their own daily limit, so they can't stop a full run.
- Limits on visitor runs and new workspaces are counted and taken in one transaction behind a Postgres advisory lock, so requests that arrive together can't all slip under them.

## Who can open what

- Scripts are sent in the request, parsed and saved as lines in Postgres. No copy of the file is stored.
- A run opens for its own workspace. Runs in the public workspace open for everyone. Anything else answers as if the run didn't exist.
- Audio is in a public Blob store under unguessable addresses. Anyone who has an address can play it.
- Review links are bearer links. Reviewer names are typed by the reviewer and aren't verified. One link can't replace another link's answers.

## Tests

`npm test` checks the rules, the number readers and the provider replies. `npm run test:integration` starts a throwaway Postgres and the real workflow engine, then drives the site's own routes from a script to a finished track. ffmpeg is real too. Google, ElevenLabs and Blob are stand-ins, so it costs nothing and proves nothing about the voices. `npm run smoke` checks the live site.

## Layout

| Folder | Holds |
| --- | --- |
| `app` | pages and routes |
| `components` | interface parts |
| `config` | languages, limits, prices |
| `content` | every sentence on the site, docs, scripts |
| `lib/machine` | the workflows and their steps |
| `lib/checks` | number readers and the checks |
| `lib/router` | the rules and who listens to whom |
| `lib/guardrails` | what is blocked |
| `lib/providers`, `lib/tools` | models, ffmpeg, storage |
| `lib/memory` | dictionary and speaking rates |
| `lib/records` | the shape of every record |
| `data` | saved evidence |
| `tests` | tests and their fixtures |
