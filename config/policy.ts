/** Every number here was set by a test on 29 Dec 2026 or by a provider's published price or limit. */
export const policy = {
  takesPerLine: { default: 4, max: 6, visitor: 3 },
  draftsPerLine: 3,
  respellingsPerLine: 2,

  timing: { overrunToleranceMs: 150, fitCeiling: 1.08, slotMarginMs: 150 },
  /** Share of written words that must appear in the transcript. Clean Yoruba and French lines scored 0.83 or more with scribe_v3. */
  wordsHeardFloor: 0.8,
  /** Used where that check is off. The worst good Hausa take scored 0.45. */
  wordsHeardLeast: 0.4,
  audio: { minMs: 300, clipDb: -0.1, silenceDb: -40, silenceSeconds: 0.15, silentLufs: -50 },
  track: { lufs: -16, truePeakDb: -1.5, sampleRate: 48_000, mp3Kbps: 128 },

  script: { maxLines: 400, minSlotMs: 1000, maxBytes: 1_000_000, visitorChars: 200 },
  trySlotMs: { min: 2000, max: 15_000, default: 6000 },

  visitor: { takesPerHour: 5, running: 3, dayCapUsd: 0.06 },
  workspacesPerDay: 100,
  runCapUsd: 0.5,
  dayCapUsd: 0.6,
  linesAtOnce: 3,
  providerTimeoutMs: 60_000,
  googleTimeoutMs: 30_000,
  providerWaitMaxMs: 65_000,
  /** Raised whenever a check changes what it accepts. Runs are only compared with runs of the same version. */
  checksVersion: 5,
  /** The oldest version whose verdicts still count as evidence. Later versions are stricter, and what the older ones let through is listed on the evidence page. */
  countedFrom: 2,

  /** List prices in US dollars, read 28 and 29 Dec 2026. */
  price: {
    elevenPerChar: 0.08 / 1000,
    spitchSpeechPerSecond: 0.084 / 60,
    spitchTranslatePerWord: 1 / 10_000,
    scribePerSecond: 0.2 / 3600,
    geminiTranscribePerSecond: 0.0032 / 60,
  },
} as const;
