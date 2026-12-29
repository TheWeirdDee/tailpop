const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export const list = (items: readonly string[]) =>
  items.length < 2 ? (items[0] ?? "") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;

export const seconds = (ms: number) => `${(ms / 1000).toFixed(1)} s`;

export const copy = {
  site: {
    name: "Tailpop",
    description:
      "Tailpop listens to every dubbed line against the approved script and re-records the ones that came out wrong.",
  },

  states: {
    queued: "Queued",
    drafting: "Drafting",
    voicing: "Voicing",
    listening: "Listening",
    retaking: "Retaking",
    passed: "Passed",
    passedOnRetake: "Passed on retake",
    listenersDisagree: "Listeners disagree",
    needsPerson: "Needs a person",
    approvedByPerson: "Approved by a person",
  },

  reasons: {
    overrun: "Runs over its slot",
    "wrong-number": "Wrong number",
    "wrong-name": "Wrong name",
    "glossary-missing": "Glossary term missing",
    "words-dropped": "Words dropped",
    "meaning-changed": "Meaning changed",
    "bad-audio": "Silent or clipped audio",
    "chat-residue": "Chat residue in the text",
    "provider-unavailable": "Provider unavailable",
    "take-limit": "Take limit reached",
    "spend-limit": "Spend limit reached",
  },

  languageLabels: {
    human: "Human-checked",
    machine: "Machine-only",
    notOffered: "Not offered",
  },

  runLabels: { saved: "Saved run", live: "Live" },

  player: {
    caption: (take: number, lengthMs: number, slotMs: number) =>
      `Take ${take}. ${seconds(lengthMs)} in a ${seconds(slotMs)} slot.`,
  },

  home: {
    hero: {
      label: "Dubbing that checks itself",
      claim: "It listens to every line it records.",
      line: "Tailpop voices your script in each language, hears every take back against the approved English, and re-records the ones that came out wrong.",
      openRun: "Open a finished run",
      tryOne: "Try one sentence",
      noSignUp: "No sign-up.",
      wrongNumber: (heard: string, approved: string) =>
        `Wrong number. Heard ${heard}, script says ${approved}.`,
    },
    rejected: {
      label: "Before and after",
      claim: "Hear the mistake. Then hear the fix.",
      line: "Every take it throws away stays on the line, with the reason.",
    },
    listeners: {
      label: "Two listeners",
      claim: "The model that speaks never marks its own work.",
      line: "A model from another provider transcribes each take. If it hears a problem, a second one listens before anything is re-recorded.",
    },
    slot: {
      label: "Timing",
      claim: "Every line fits its slot.",
      line: "A take that runs over is tightened or reworded until it fits the picture.",
    },
    dictionary: {
      label: "Memory",
      claim: "It learns a name once.",
      line: "A pronunciation that fixed a line is saved. The next script starts with it.",
    },
    languages: {
      label: "Languages",
      claim: (names: readonly string[]) => `${list(names)}.`,
      line: "Each language says who checked it: a person, or the machine alone.",
    },
    start: {
      label: "Start",
      claim: "Bring a script and its timings.",
      line: "SRT or CSV in. Audio tracks, a QC sheet and your dictionary out.",
      startRun: "Start a run",
      readDocs: "Read the docs",
    },
  },

  runs: {
    title: "Runs",
    empty: "No runs yet. Start one.",
    writtenBy: (author: string, date: string) => `Written by ${author}, ${date}.`,
    totals: (t: {
      lines: number;
      firstTake: number;
      retake: number;
      needPerson: number;
      takes: number;
      audioMs: number;
    }) =>
      `${plural(t.lines, "line")}. ${t.firstTake} passed on the first take. ${t.retake} passed on a retake. ${t.needPerson} ${t.needPerson === 1 ? "needs" : "need"} a person. ${plural(t.takes, "take")}. ${seconds(t.audioMs)} of audio.`,
    running: (done: number, total: number, language: string) =>
      `Running. ${done} of ${total} lines done in ${language}.`,
    overSlotRewording: (line: number, language: string, take: number, overMs: number) =>
      `Line ${line}, ${language}: take ${take} ran ${seconds(overMs)} over its slot. Rewording it shorter.`,
    actions: {
      qc: "QC sheet",
      trace: "Trace",
      wav: "Download track (WAV)",
      mp3: "Download track (MP3)",
      srt: "Download SRT",
      dictionary: "Download dictionary",
    },
    notFound: "No run with that address.",
    spendStopped: (capUsd: number, waiting: number) =>
      `This run reached its spend limit of $${capUsd.toFixed(2)}. ${plural(waiting, "line")} ${waiting === 1 ? "is" : "are"} waiting. Raise the limit to finish them.`,
    unreachable: "Can't load this run right now.",
  },

  line: {
    title: "Line",
    approved: "Approved. Never changed.",
    slot: (start: string, end: string, slotMs: number) => `${start} to ${end}, ${seconds(slotMs)}.`,
    voicedBy: (model: string) => `Voiced by ${model}`,
    rejectedOverrun: (overMs: number) =>
      `Rejected. Runs over its slot by ${seconds(overMs)}.`,
    nextReword: "Next: reword shorter. Rule: over by more than 8 percent.",
    actions: {
      retake: "Retake this line",
      trace: "See this line in the trace",
      records: "Show the records",
      approve: "Approve this take",
      reword: "Change the wording",
    },
    visitorTake: (when: string) => `Live take by a visitor, ${when}`,
    busy: (running: number) =>
      `${running === 3 ? "Three" : running} live takes are running. Yours is next.`,
    visitorLimit: (n: number) =>
      `You've run ${n} live takes this hour. Every saved take still plays.`,
    dayCap: "Live takes are done for today. Every saved take still plays.",
    providerDown: (language: string) =>
      `The voice for ${language} isn't answering. Tried twice. Nothing was changed.`,
  },

  try: {
    title: "One sentence",
    placeholder: "On 14 March, Amina paid 2,500 naira for 3 bags of rice in Kano.",
    run: "Run it",
    tip: "Give it a slot that's too short and watch it reword the line.",
    steps: {
      drafted: (language: string, chars: number, slotMs: number) =>
        `Drafted in ${language}. ${chars} characters for a ${seconds(slotMs)} slot.`,
      textCheckPassed: "Text check passed. Numbers and names are in the draft.",
      voiced: (take: number, ms: number) => `Voiced. Take ${take} is ${seconds(ms)}.`,
      measuredOver: (ms: number) => `Measured. ${seconds(ms)} over the slot.`,
      heardMatch: (listener: string) => `Heard by ${listener}. Numbers and names match.`,
      rejectedOverrun: "Rejected. Runs over its slot.",
      reworded: (chars: number) => `Reworded shorter. ${chars} characters.`,
      heardPassed: (listener: string) => `Heard by ${listener}. Passed.`,
    },
    trace: "See the trace for this run",
    pacing: (s: number) => `A take takes about ${s} s to voice and hear.`,
    empty: "Type a sentence, or pick one.",
    tooLong: "Keep it under 200 characters.",
    takeLimit: "Three takes, none passed. Here is why each was rejected.",
  },

  new: {
    title: "Start a run",
    script: {
      endsBeforeStart: (line: number) => `Line ${line} ends before it starts.`,
      overlap: (a: number, b: number, ms: number) =>
        `Lines ${a} and ${b} overlap by ${seconds(ms)}.`,
      shortSlot: (line: number, ms: number) =>
        `Line ${line} has a ${seconds(ms)} slot. The shortest slot Tailpop voices is 1.0 s.`,
    },
    dictionaryLoaded: (entries: number, runs: number) =>
      `${plural(entries, "entry", "entries")} from ${plural(runs, "earlier run")}.`,
    notOffered: (language: string, reason: string) => `${language}. Not offered. ${reason}`,
    oneListener: "Only one model could hear it.",
    numbersIn: (language: string) => `Say numbers in ${language}`,
    rights: {
      question: "Who wrote this script, or what licence is it under?",
      tick: "I wrote this or have the right to use it.",
      blocked: "Tailpop only voices scripts you have the right to use.",
    },
    secondListener: { onProblem: "When the first hears a problem", always: "On every line" },
    start: "Start the run",
    needsKey:
      "Starting a full run needs a workspace key. Try one sentence, or open the finished run.",
  },

  qc: {
    title: "QC sheet",
    csv: "Download CSV",
    print: "Print",
    silent: "Lines that need a person are silent in the exported track.",
  },

  trace: {
    title: "Trace",
    tabs: {
      routing: "Routing",
      records: "Records",
      memory: "Memory",
      tools: "Tools",
      guardrails: "Guardrails",
    },
    decision: (d: {
      line: number;
      language: string;
      take: number;
      next: string;
      rule: string;
      when: string;
      model: string;
    }) =>
      `Line ${d.line}, ${d.language}, take ${d.take} rejected. Next step: ${d.next}. Rule ${d.rule}: ${d.when}. Model: ${d.model}.`,
    totals: (t: {
      events: number;
      tools: number;
      decisions: number;
      blocks: number;
      used: number;
      learned: number;
    }) =>
      `${plural(t.events, "event")}. ${plural(t.tools, "tool call")}. ${plural(t.decisions, "routing decision")}. ${plural(t.blocks, "block")}. ${plural(t.used, "dictionary entry", "dictionary entries")} used, ${t.learned} learned.`,
  },

  languages: {
    title: "Languages",
    voicedBy: (model: string) =>
      `Voiced by ${model}. It passed the gate and two other providers can hear it.`,
    checks: (names: readonly string[]) => {
      const text = names.join(", ");
      return `${text.charAt(0).toUpperCase()}${text.slice(1)}.`;
    },
  },

  records: { title: "Records" },

  dictionary: {
    title: "Dictionary",
    learned: (run: number, line: number, take: number) =>
      `Learned in run ${run}, line ${line}, take ${take}`,
    uploaded: "Uploaded",
    machine: "Machine",
    comparison: (first: number, second: number, learned: number) =>
      `Run 1 needed ${plural(first, "retake")}. Run 2, same script, needed ${second}. ${plural(learned, "learned pronunciation")} ${learned === 1 ? "was" : "were"} used.`,
  },

  tools: { title: "Tools" },

  guardrails: {
    title: "Guardrails",
    approvedWrite: "A step tried to write the approved English. Blocked.",
    oneListener: (language: string) => `${language}. One listener only. Not offered.`,
    schemaTwice: "Model output failed its schema twice. Step failed closed.",
  },

  review: {
    title: "Review",
    right: "Right",
    wrong: "Wrong",
    notSure: "Not sure",
    progress: (heard: number, total: number) => `${heard} of ${total} heard.`,
    done: (heard: number, wrong: number) =>
      `Thank you. ${plural(heard, "line")} heard, ${wrong} marked wrong.`,
  },

  evidence: { title: "Evidence", planted: "Planted errors" },

  docs: {
    title: "Docs",
    pages: [
      "Quickstart",
      "Script format",
      "Dictionary format",
      "How a line is checked",
      "The checks",
      "Languages",
      "Retakes",
      "Listeners",
      "Limits and caps",
      "Exports",
      "Reviewer links",
      "Running it yourself",
      "Records",
    ],
  },
} as const;
