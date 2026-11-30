import { handler, reply } from "@/api/handler";
import { getObservation } from "@/domain/service";

export const runtime = "nodejs";

export const GET = handler("observation", async ({ params }) =>
  reply(200, await getObservation(params.observation_id)),
);
