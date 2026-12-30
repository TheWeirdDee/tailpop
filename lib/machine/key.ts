import { createHash } from "node:crypto";
import type { Route } from "@/lib/records";

export const requestKey = (voice: Route & { voiceId: string }, language: string, spoken: string) =>
  createHash("sha256")
    .update(JSON.stringify([voice.provider, voice.model, voice.voiceId, language, spoken.normalize("NFC")]))
    .digest("hex");
