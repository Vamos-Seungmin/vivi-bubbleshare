import { handler, reply } from "@/api/handler";
import { executeAnalysis } from "@/domain/service";

export const runtime = "nodejs";

export const POST = handler("analyze", async ({ body }) => {
  const result = await executeAnalysis(body);
  return reply(result.decision === "waiting" ? 202 : 200, result);
});
