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
    humanBy: (names: readonly string[], lines: number) => `Reviewer feedback on ${plural(lines, "line")}, signed ${list(names)}. Not verified`,
    machine: "Machine-only",
    notOffered: "Not offered",
  },

  errors: {
    origin: "That request came from another site.",
    input: "Something in that form isn't right. Check it and try again.",
    unexpected: "That didn't work. Nothing was changed. Try again in a minute.",
    retry: "Try again",
    noPage: "There is no page here.",
    visitor: (why: string) => `${why} Every saved take still plays.`,
  },

  runLabels: { saved: "Saved run", live: "Live" },

  checks: {
    timing: "Timing",
    numbers: "Numbers",
    names: "Names",
    glossary: "Glossary",
    "dropped-words": "Dropped words",
    meaning: "Meaning",
    audio: "Audio",
  },

  providers: { google: "Google", elevenlabs: "ElevenLabs", spitch: "Spitch", supplied: "Supplied" },

  nav: {
    skip: "Skip to content",
    menu: "Menu",
    more: "More",
    theme: "Light or dark",
    main: [
      ["/runs", "Runs"],
      ["/try", "Try it"],
      ["/languages", "Languages"],
      ["/evidence", "Evidence"],
      ["/docs", "Docs"],
    ],
    inside_: [
      ["/dictionary", "Dictionary"],
      ["/tools", "Tools"],
      ["/guardrails", "Guardrails"],
      ["/records", "Records"],
      ["/new", "Start a run"],
    ],
    product: "Product",
    inside: "How it works inside",
    project: "Project",
    source: "Source code",
    llms: "Text for language models",
    version: (commit: string) => `Built from ${commit}`,
  },

  player: {
    play: "Play",
    pause: "Pause",
    seek: "Position in the take",
    failed: "This take can't be played right now.",
    take: (n: number) => `Take ${n}`,
    unmeasured: (n: number) => `Take ${n}. Not measured yet.`,
    both: "Play the mistake, then the fix",
    playingRejected: "Playing the rejected take",
    playingKept: "Playing the kept take",
    track: "Play the whole track",
    pauseTrack: "Pause the track",
    caption: (take: number, lengthMs: number, slotMs: number) =>
      `Take ${take}. ${seconds(lengthMs)} in a ${seconds(slotMs)} slot.`,
  },

  home: {
    skipIntro: "Skip the intro",
    savedCopy: (when: string) => `The run store can't be reached. This is the saved copy from ${when}.`,
    hero: {
      label: "Dubbing that checks itself",
      claim: "It listens to every line it records.",
      line: "Tailpop voices your script in each language, hears every take back against the approved English, and re-records the ones that came out wrong.",
      openRun: "Open a finished run",
      tryOne: "Try one sentence",
      noSignUp: "No sign-up.",
      wrongNumber: (heard: string, approved: string) =>
        `Wrong number. Heard ${heard}, script says ${approved}.`,
      approved: "Approved script",
      rejected: "Rejected",
      kept: "Kept",
      from: (title: string, line: number, language: string, date: string) => `${title}, line ${line}, ${language}. Saved run, ${date}.`,
      said: (approved: string) => `It says ${approved}. Both listeners heard it too.`,
      clip: (ms: number) => `${seconds(ms)} of speech.`,
      test: (language: string, name: string, date: string) => `A voice test in ${language}, ${date}. ${name}, who speaks it, confirmed both. Hear all three clips`,
    },
    rejected: {
      label: "Before and after",
      claim: "Too long. Then it fits.",
      line: "The first take runs past its slot, so Tailpop rewords the line and records it again. Both takes stay, with the reason.",
    },
    listeners: {
      label: "Two listeners",
      speaks: "Speaks",
      first: "Listens first",
      second: "Listens if there is doubt",
      claim: "The model that speaks never marks its own work.",
      line: "A model from another provider transcribes each take. If it hears a wrong or missing word, a second one listens before anything is re-recorded.",
    },
    slot: {
      label: "Timing",
      room: (length: string) => `Slot, ${length}`,
      claim: "Every line is checked against its slot.",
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
    lede: "Every take is kept, including the ones it threw away.",
    columns: ["Script", "Date", "Languages", "Lines", "Takes", ""],
    fiction: "A fictional story.",
    licence: "Read the licence",
    byLicence: (statement: string) => `${statement}.`,
    timeline: "Timeline",
    zoom: "Zoom",
    zooms: ["Fit", "Closer", "Closest"],
    noTrack: "The track is ready when every line has been decided.",
    reviewer: "Reviewer link",
    takeCount: (n: number) => plural(n, "take"),
    rejectedNow: (line: number, language: string, take: number, reason: string, next: string) =>
      `Line ${line}, ${language}: take ${take} rejected. ${reason} Next: ${next}.`,
    live: "Now",
    openLine: (n: number) => `Open line ${n}`,
    reuse: (n: number) => `${plural(n, "take")} reused from an earlier run.`,
    cost: (usd: number) => `$${usd.toFixed(3)} at list prices.`,
    byPerson: (n: number) => `${n} approved by a person.`,
    raise: "New limit in dollars",
    raiseGo: "Raise the limit",
    download: "Downloads",
    allLines: "Lines",
    states: { running: "Running", finished: "Finished", stopped: "Stopped at its limit", failed: "Stopped" },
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
    notStopped: "This run isn't waiting on its limit.",
    overLimit: (usd: number) => `A run here can spend up to $${usd.toFixed(2)}.`,
    spendStopped: (capUsd: number, waiting: number) =>
      `This run reached its spend limit of $${capUsd.toFixed(2)}. ${plural(waiting, "line")} ${waiting === 1 ? "is" : "are"} waiting. Raise the limit to finish them.`,
    unreachable: "Can't load this page right now.",
  },

  line: {
    title: "Line",
    approved: "Approved. Never changed.",
    slot: (start: string, end: string, slotMs: number) => `${start} to ${end}, ${seconds(slotMs)}.`,
    voicedBy: (model: string) => `Voiced by ${model}`,
    rejected: "Rejected",
    noVerdict: "Still being checked.",
    passed: "Passed. It says what the script says and fits its slot.",
    disagree: "The two listeners heard different things, so the line gets one more clean take.",
    missed: (terms: string) => `Not heard: ${terms}.`,
    heardShare: (share: string) => `Only ${share} were heard.`,
    over: (ms: number) => `Runs over its slot by ${seconds(ms)}.`,
    slotBar: (speechMs: number, slotMs: number) => `${seconds(speechMs)} of speech, ${seconds(slotMs)} slot`,
    spokenAs: "Spoken as",
    heardBy: (model: string, provider: string) => `Heard by ${model}, ${provider}`,
    heardNothing: "Nothing",
    shares: "This listener comes from the same company as the voice. The first one doesn't.",
    skipped: (n: number) => `${plural(n, "check")} not used on this language`,
    next: (next: string, rule: string, when: string) => `Next: ${next}. Rule ${rule}: ${when}.`,
    reused: "Same text and voice as an earlier run, so that recording was used again.",
    facts: { speech: "Speech", silence: "Silence, start / end", loudness: "Loudness", peak: "Peak", voice: "Voice", tempo: "Tightened" },
    inEnglish: "Back in English",
    noTranslation: "No translation yet.",
    takes: "Takes",
    dictionaryUsed: "Dictionary",
    learnedHere: (term: string, spoken: string) => `Learned here: ${term}, spoken as ${spoken}`,
    usedHere: (term: string, spoken: string) => `Used here: ${term}, spoken as ${spoken}`,
    visitors: "Live takes by visitors",
    person: "A person decides this one",
    personWhy: (reason: string) => `${reason}. Listen to the last take, then approve it or change the wording.`,
    ownerOnly: "Only the workspace owner can settle it. Until then its slot stays silent in the track.",
    approvedBy: (name: string) => `Approved by ${name}.`,
    overlaps: (ms: number, next: number) => `It runs ${seconds(ms)} into line ${next}.`,
    allowOverlap: "Let it talk over the next line",
    overlapRefused: (ms: number, next: number) => `This take runs ${seconds(ms)} into line ${next}. Change the wording, or allow the overlap.`,
    yourName: "Your name",
    newWording: "New wording",
    sent: "Sent. The line is moving again.",
    starting: "Starting a live take.",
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
    notWaiting: "This line isn't waiting for a person.",
    nothingToApprove: "This line has no take to approve. Give it new wording instead.",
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
    lede: "Type a line, choose a language and a slot. Tailpop records it, listens back and fixes what came out wrong.",
    sentence: "Sentence in English",
    language: "Language",
    slot: (s: string) => `Slot: ${s}`,
    sentences: [
      "One bag of rice costs 48,500 naira.",
      "Wangari died in 2011, but we can think of her every time we see a beautiful tree.",
      "In a village on the slopes of Mount Kenya, a little girl worked in the fields with her mother.",
    ],
    how: "What happens",
    stages: [
      "The line is translated to fit its slot.",
      "A voice records it.",
      "The recording is measured against the slot.",
      "A model from another provider writes down what it hears.",
      "Code compares that with your sentence: numbers, names and missing words.",
      "If something is wrong, it is fixed and recorded again, up to three takes.",
    ],
    chips: "Or use one of these",
    privacy: "Your sentence is sent to Google, Spitch and ElevenLabs. Google may use it to improve its products, so don't type anything private.",
    publicNote: "Runs here are public.",
    working: "Working",
    done: "Finished",
    result: "Takes",
    again: "Try another",
    stopped: "Live takes are done for today. Every saved take still plays.",
    takesLeft: (n: number) => `${n} live ${n === 1 ? "run" : "runs"} left this hour.`,
    placeholder: "On 14 March, Amina paid 2,500 naira for 3 bags of rice in Kano.",
    run: "Run it",
    tip: "Give it a slot that's too short and watch it reword the line.",
    steps: {
      drafted: (language: string, chars: number, slotMs: number) =>
        `Drafted in ${language}. ${chars} characters for a ${seconds(slotMs)} slot.`,
      textCheckPassed: "Text check passed. Numbers and names are in the draft.",
      voiced: (take: number, ms: number) => `Voiced. Take ${take} is ${seconds(ms)}.`,
      tightened: (take: number, ms: number) => `Tightened. Take ${take} is ${seconds(ms)}.`,
      measuredInside: "Measured. It fits the slot.",
      heard: (listener: string) => `Heard by ${listener}. It isn't what the script says.`,
      passed: (take: number) => `Take ${take} passed.`,
      rejected: (take: number, reasons: string) => `Take ${take} rejected. ${reasons}.`,
      measuredOver: (ms: number) => `Measured. ${seconds(ms)} over the slot.`,
      heardMatch: (listener: string) => `Heard by ${listener}. Numbers and names match.`,
      reworded: (chars: number) => `Reworded shorter. ${chars} characters.`,
    },
    trace: "See the trace for this run",
    pacing: (s: number) => `A take takes about ${s} s to voice and hear.`,
    empty: "Type a sentence, or pick one.",
    tooLong: "Keep it under 200 characters.",
    takeLimit: "Three takes, none passed. Here is why each was rejected.",
  },

  new: {
    title: "Start a run",
    lede: "Upload an approved English script with timings. Tailpop hands back a checked audio track for each language.",
    steps: { script: "Script", dictionary: "Dictionary", languages: "Languages", rights: "Rights", limits: "Limits" },
    scriptHint: "SRT, or CSV with line, start, end, speaker and text. Add a text_yo, text_fr or text_ha column to use a translation you already trust.",
    dictionaryHint: "Optional. CSV with term, kind, language, written, spoken and note.",
    runTitle: "Name of this run",
    choose: "Choose a file",
    read: (n: number, s: string) => `${plural(n, "line")}, ${s} long.`,
    supplied: (n: number, language: string) => `${plural(n, "line")} already translated into ${language}.`,
    numbers: "How numbers are spoken",
    numberStyles: { "as-written": "As written", "own-language": "In words", english: "In English" },
    entries: (n: number) => `${plural(n, "entry", "entries")} to add.`,
    firstVoice: "First voice",
    licenceUrl: "Link to the licence, if there is one",
    fiction: "This story is fictional.",
    takes: "Takes per line",
    cap: "Spend limit in dollars",
    listeners: "Second listener",
    makeWorkspace: "Make a workspace",
    workspaceHint: "One button, no account and no email. You get an edit link that opens this workspace again.",
    link: "Your edit link. It is shown once, so save it now.",
    copyLink: "Copy the link",
    copied: "Copied",
    open: "Workspace open.",
    starting: "Starting the run",
    privacy: "Your script is sent to Google, Spitch and ElevenLabs. Google may use it to improve its products, so don't upload anything secret.",
    keptPrivate: "Only your edit link and the reviewer links you make open its lines.",
    publicAudio: "Audio files get long, unguessable addresses. Anyone you give an address to can play it.",
    script: {
      endsBeforeStart: (line: number) => `Line ${line} ends before it starts.`,
      overlap: (a: number, b: number, ms: number) =>
        `Lines ${a} and ${b} overlap by ${seconds(ms)}.`,
      shortSlot: (line: number, ms: number) =>
        `Line ${line} has a ${seconds(ms)} slot. The shortest slot Tailpop voices is 1.0 s.`,
      badTime: (line: number) => `Line ${line} has a time Tailpop can't read. Use 00:01:02.500.`,
      noText: (line: number) => `Line ${line} has no text, or more than 1,000 characters.`,
      twice: (line: number) => `Line number ${line} is used more than once.`,
      empty: "No lines found. Use an SRT file, or a CSV with line, start, end, speaker and text.",
      tooMany: (n: number, max: number) => `The script has ${n} lines. The limit is ${max}.`,
      badEntry: (row: number) => `Dictionary row ${row} needs a term and a kind: name, glossary or keep.`,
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
    workspacesFull: "No more workspaces can be made today. Try one sentence, or open a finished run.",
    badKey: "That edit link doesn't open a workspace.",
    needsKey:
      "Starting a full run needs a workspace key. Try one sentence, or open the finished run.",
  },

  qc: {
    title: "QC sheet",
    facts: ["Lines", "First take", "On a retake", "Approved by a person", "Need a person", "Takes", "Listeners disagreed", "Audio", "Cost", "Time"],
    wholeRun: "Cost covers every language in this run.",
    byReason: "Rejected takes by reason",
    none: "No take was rejected.",
    columns: ["Line", "Time", "Slot", "Kept", "Takes", "State", "Rejected for", "Last heard"],
    track: (lufs: number, peak: number) => `Track loudness ${lufs.toFixed(1)} LUFS, true peak ${peak.toFixed(1)} dB.`,
    csv: "Download CSV",
    print: "Print",
    silent: "Lines that need a person are silent in the exported track.",
  },

  trace: {
    title: "Trace",
    all: "All lines",
    line: "Line",
    filter: "Show",
    empty: "Nothing here for this run.",
    started: (n: number, language: string) => `Line ${n}, ${language}. Started.`,
    refused: (n: number, language: string, next: string, rule: string, when: string) => `Line ${n}, ${language}. Next step: ${next}. Rule ${rule}: ${when}.`,
    rates: "Speaking rates, in seconds per character",
    ratesLine: (language: string, model: string, before: number, after: number) => `${language}, ${model}: ${before.toFixed(4)} at the start, ${after.toFixed(4)} at the end.`,
    changes: { used: "Used", learned: "Learned", uploaded: "Uploaded", edited: "Edited", deleted: "Deleted" },
    input: "Input",
    output: "Output",
    schema: "See the schema",
    request: "Request id",
    noRequest: "None given",
    noModel: "None, a person decides",
    pages: "Pages",
    earlier: "Earlier",
    later: "Later",
    showing: (from: number, to: number, of: number) => `${from} to ${to} of ${of}`,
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
    lede: "Who speaks each language, who listens, and which checks can be trusted there.",
    voice: "Voices, in order",
    listeners: "Listeners",
    on: "Checks in use",
    off: "Not used",
    clean: "Good test takes a check wrongly failed",
    cleanLine: (check: string, failed: number, of: number) => `${check}: ${failed} of ${of}`,
    shared: "Same company as the voice",
    pair: (voice: string, first: string, second: string) => `When ${voice} speaks, ${first} listens first and ${second} second.`,
    shares: "The second listener comes from the same company as this voice.",
    rules: "What happens after a failed take",
    ruleColumns: ["Rule", "When", "Next step"],
    notOffered: "Not offered",
    voicedBy: (model: string) =>
      `Voiced by ${model}. It passed the gate and two other providers can hear it.`,
    checks: (names: readonly string[]) => {
      const text = names.join(", ");
      return `${text.charAt(0).toUpperCase()}${text.slice(1)}.`;
    },
  },

  records: {
    title: "Records",
    lede: "Everything a run writes has a fixed shape. A model reply that doesn't fit is refused.",
    search: "Find a record by its id",
    find: "Find",
    missing: "No public record has that id.",
    columns: ["Field", "Type"],
    example: "A real one from a saved run",
    noExample: "None written yet.",
  },

  dictionary: {
    title: "Dictionary",
    lede: "Forms that fixed a line, saved for the next script.",
    columns: ["Term", "Language", "Written", "Spoken", "Came from", "Confirmed by", "Used"],
    empty: "Nothing learned yet.",
    ratesTitle: "Speaking rates",
    rateColumns: ["Language", "Voice", "Seconds per character", "Takes measured"],
    download: "Download CSV",
    edit: "Save",
    remove: "Delete",
    saved: "Saved.",
    kinds: { name: "Name", glossary: "Glossary", keep: "Keep in English" },
    compareTitle: "The same script, twice",
    compareColumns: ["Run", "Takes", "Retakes", "Passed first time", "Need a person"],
    runNumber: (n: number, language: string) => `Run ${n}, ${language}`,
    reusedNote: (n: number) => `${plural(n, "recording")} with unchanged text ${n === 1 ? "was" : "were"} reused in run 2.`,
    learned: (line: number, take: number) => `Learned on line ${line}, take ${take}`,
    uploaded: "Uploaded",
    uploadedBy: "Uploaded by the workspace owner",
    machine: "Machine",
    comparison: (first: number, second: number, learned: number) =>
      `Run 1 needed ${plural(first, "retake")}. Run 2, same script, needed ${second}. ${plural(learned, "learned pronunciation")} ${learned === 1 ? "was" : "were"} used.`,
  },

  tools: {
    title: "Tools",
    lede: "Every call to a model, to ffmpeg or to storage, with its time and cost.",
    speeds: "Speed",
    speedColumns: ["Tool", "Provider", "Calls", "Median", "95th percentile", "Slowest", "Failed", "Cost"],
    log: "Latest calls",
    columns: ["When", "Tool", "Provider", "Status", "Time", "Cost", "Output"],
    all: "All",
    empty: "No calls match.",
    status: { ok: "Worked", error: "Failed", timeout: "Timed out", "rate-limited": "Over its limit" },
  },

  guardrails: {
    title: "Guardrails",
    lede: "Ten things Tailpop refuses to do. Every refusal is written down.",
    log: "Blocks",
    columns: ["When", "Rule", "Line", "Reason"],
    blocked: (n: number) => plural(n, "block"),
    empty: "Nothing has been blocked yet.",
    approvedWrite: "A step tried to write the approved English. Blocked.",
    oneListener: (language: string) => `${language}. One listener only. Not offered.`,
    schemaTwice: "Model output failed its schema twice. Step failed closed.",
  },

  review: {
    title: "Review",
    name: "Your name",
    nameHint: "Your name is shown next to the language you checked. Tailpop shows it as you type it and doesn't verify it.",
    begin: "Start listening",
    ask: "Does the recording say what the English says?",
    about: "What is wrong?",
    kinds: { number: "Number", name: "Name", word: "Word", tone: "Tone or pronunciation", meaning: "Meaning" },
    note: "Note, if you have one",
    send: "Next line",
    invalid: "This review link has expired or was never made.",
    makeLink: "Make a review link",
    linkReady: "Send this link only to someone who speaks the language. Anyone who has it can answer under any name. It works for 14 days.",
    right: "Right",
    wrong: "Wrong",
    notSure: "Not sure",
    progress: (heard: number, total: number) => `${heard} of ${total} heard.`,
    done: (heard: number, wrong: number) =>
      `Thank you. ${plural(heard, "line")} heard, ${wrong} marked wrong.`,
  },

  evidence: {
    title: "Evidence",
    planted: "Planted errors",
    lede: "What it caught, what it missed and what it cost. Every number is counted from saved runs or dated tests.",
    runs: "Runs",
    runColumns: ["Script", "Language", "Lines", "Takes", "First take", "On a retake", "Need a person", "Disagreed", "Cost", "Time"],
    oldChecks: "Older version of the checks. Not counted below.",
    oneShot: "One take against the full loop",
    oneShotLine: (bad: number, lines: number, fixed: number, left: number) =>
      `${bad} of ${lines} lines failed a check on their first take. The loop fixed ${fixed} and handed ${left} to a person.`,
    neverRecorded: (n: number) => `${n} more ${n === 1 ? "line" : "lines"} went to a person because a provider didn't answer.`,
    oneShotNote: "The same checks judged both, so this shows what the loop repaired, not an outside opinion.",
    reasons: (counts: readonly string[]) => (counts.length ? `Rejected for: ${counts.join(", ")}.` : "No take was rejected."),
    confirmed: (name: string, on: string) => `A mistake the voice made by itself. Confirmed by ${name}, who speaks the language, ${on}.`,
    faults: { number: "Changed number", name: "Changed name", "dropped-words": "Dropped words", overrun: "Runs over its slot" },
    caught: "Caught",
    missed: "Missed",
    listen: "Listen to every planted take",
    missedLine: (language: string, fault: string, approved: string) => `${language}. Planted fault missed: ${fault.toLowerCase()}. ${approved}`,
    listeners: "Listeners",
    listenersLine: (second: number, takes: number, disagreed: number) =>
      `The second listener was called on ${second} of ${takes} takes. It disagreed with the first on ${disagreed}.`,
    plantedNote: "Made on purpose to test the checks. These are not mistakes a voice made by itself.",
    plantedColumns: ["Language", "Fault", "Caught", "Tested"],
    people: "People against the machine",
    peopleColumns: ["Language", "Heard", "Right", "Wrong", "Not sure"],
    peopleNote: "Reviewers type their own names. Tailpop doesn't verify who they are or that they speak the language.",
    peopleNone: "No one has reviewed a full run yet.",
    memory: "Memory",
    memoryNone: "Shown once the same script has run twice.",
    speed: "Speed and cost",
    perMinute: (language: string, usd: number) => `${language}: $${usd.toFixed(2)} for each finished minute, at list prices.`,
    misses: "Where it fell short",
    missesNone: (n: number) => `No line of ${n} needed a person.`,
    tests: "Tests before the build",
    measuredOn: (date: string) => `Measured ${date}.`,
  },

  docs: {
    title: "Docs",
    lede: "Short pages, one job each.",
    limits: "Known limits are in the README",
  },
} as const;
