import { handler, reply } from "@/api/handler";
import { getTopic } from "@/domain/service";

export const runtime = "nodejs";

export const GET = handler("topic", async ({ params, query }) =>
  reply(200, await getTopic(params.topic_id, query)),
);
