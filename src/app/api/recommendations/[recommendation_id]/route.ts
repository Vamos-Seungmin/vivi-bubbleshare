import { handler, reply } from "@/api/handler";
import { getRecommendation } from "@/domain/service";

export const runtime = "nodejs";

export const GET = handler("recommendation", async ({ params }) =>
  reply(200, await getRecommendation(params.recommendation_id)),
);
