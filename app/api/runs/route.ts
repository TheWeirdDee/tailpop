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

const FileText = z.string().refine((text) => Buffer.byteLength(text) <= policy.script.maxBytes);
/** Both files at their limit, with room for JSON's escapes. Vercel refuses a body over 4.5 MB. */
const maxChars = 3_000_000;

const Input = z.object({
  title: z.string().trim().min(1).max(120),
  script: FileText,
  dictionary: FileText.nullable().default(null),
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

/** The files arrive as text and only their parsed lines are saved, in the workspace. No copy is put in public storage. */
export const POST = route(async (request) => {
  const workspaceId = await currentWorkspace();
  if (!workspaceId) throw await block(new Blocked("G3", copy.new.needsKey));
  const input = await body(request, Input, maxChars);
  const { rights } = input;
  if (!rights.confirmed || rights.statement.trim().length < 3) throw await block(new Blocked("G4", copy.new.rights.blocked));
  const { lines, problems } = parseScript(input.script);
  const first = problems[0];
  if (first) {
    await block(new Blocked("G9", first.message, first.line));
    return refuse(first.message, 400, { problems });
  }
  if (input.dictionary) {
    const parsed = parseDictionary(input.dictionary);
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
