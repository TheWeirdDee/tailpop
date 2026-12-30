import { z } from "zod";
import { policy } from "@/config/policy";
import { startTry } from "@/lib/machine/create";
import { publicWorkspace, visitorId } from "@/lib/server/auth";
import { body, route } from "@/lib/server/reply";

const Input = z.object({
  text: z.string().trim().min(3).max(2000),
  language: z.string(),
  slotMs: z.number().int().min(policy.trySlotMs.min).max(policy.trySlotMs.max),
});

export const POST = route(async (request) => {
  const input = await body(request, Input);
  const id = await startTry({ ...input, workspaceId: publicWorkspace(), visitor: await visitorId() });
  return Response.json({ id }, { status: 201 });
});
