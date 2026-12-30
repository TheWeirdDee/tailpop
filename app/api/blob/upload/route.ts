import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { policy } from "@/config/policy";
import { copy } from "@/content/copy";
import { currentWorkspace } from "@/lib/server/auth";
import { refuse, route } from "@/lib/server/reply";

/** Hands the browser a short-lived token. The file goes straight to storage and never reaches this function. */
export const POST = route(async (request) => {
  const text = await request.text();
  if (text.length > 20_000) return refuse(copy.errors.input);
  const body = JSON.parse(text) as HandleUploadBody;
  const reply = await handleUpload({
    body,
    request,
    onBeforeGenerateToken: async (path) => {
      if (!(await currentWorkspace()) || !/^scripts\/[\w.-]{1,100}\.(srt|csv)$/.test(path)) throw new Error(copy.errors.input);
      return {
        allowedContentTypes: ["text/csv", "text/plain", "application/x-subrip", "application/vnd.ms-excel", "application/octet-stream"],
        maximumSizeInBytes: policy.script.maxBytes,
        addRandomSuffix: true,
        validUntil: Date.now() + 5 * 60_000,
      };
    },
  });
  return Response.json(reply);
});
