import { z } from "zod";
import { policy } from "@/config/policy";
import { copy } from "@/content/copy";
import { Blocked } from "@/lib/guardrails";
import { parseDictionary, parseScript } from "@/lib/intake/script";
import { startRun } from "@/lib/machine/create";
import { save } from "@/lib/memory";
import { NumberStyle } from "@/lib/records/settings";
import { currentWorkspace } from "@/lib/server/auth";
import { block, body, refuse, route } from "@/lib/server/reply";
import { fetchStored } from "@/lib/tools/blob";

const Input = z.object({
  title: z.string().trim().min(1).max(120),
  scriptUrl: z.url(),
  dictionaryUrl: z.url().nullable().default(null),
  languages: z.array(z.string()).min(1).max(10),
  numbers: z.record(z.string(), NumberStyle).default({}),
  firstVoice: z.record(z.string(), z.number().int().min(0).max(5)).default({}),
  rights: z.object({
    statement: z.string().max(300),
    confirmed: z.boolean(),
    url: z.url({ protocol: /^https$/ }).nullable().default(null),
    fiction: z.boolean().default(false),
  }),
  takeLimit: z.number().int().min(1).max(policy.takesPerLine.max).default(policy.takesPerLine.default),
  capUsd: z.number().positive().max(100),
  secondListener: z.enum(["on-problem", "always"]).default("on-problem"),
});

export const POST = route(async (request) => {
  const workspaceId = await currentWorkspace();
  if (!workspaceId) throw await block(new Blocked("G3", copy.new.needsKey));
  const input = await body(request, Input);
  const { rights } = input;
  if (!rights.confirmed || rights.statement.trim().length < 3) throw await block(new Blocked("G4", copy.new.rights.blocked));
  const { lines, problems } = parseScript((await fetchStored(input.scriptUrl, policy.script.maxBytes)).toString("utf8"));
  const first = problems[0];
  if (first) {
    await block(new Blocked("G9", first.message, first.line));
    return refuse(first.message, 400, { problems });
  }
  if (input.dictionaryUrl) {
    const parsed = parseDictionary((await fetchStored(input.dictionaryUrl, policy.script.maxBytes)).toString("utf8"));
    if (parsed.problems[0]) return refuse(parsed.problems[0].message, 400, { problems: parsed.problems });
    for (const { language, ...term } of parsed.entries)
      await save(workspaceId, language, term, { type: "uploaded" }, copy.dictionary.uploadedBy);
  }
  const id = await startRun({
    workspaceId,
    title: input.title,
    lines,
    capUsd: input.capUsd,
    rights: { ...rights, confirmed: true },
    settings: {
      languages: [...new Set(input.languages)],
      numbers: input.numbers,
      firstVoice: input.firstVoice,
      takeLimit: input.takeLimit,
      secondListener: input.secondListener,
    },
  });
  return Response.json({ id }, { status: 201 });
});
