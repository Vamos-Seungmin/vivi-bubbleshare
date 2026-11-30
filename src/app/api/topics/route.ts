import { handler, reply } from "@/api/handler";
import { listTopics } from "@/domain/service";

export const runtime = "nodejs";

export const GET = handler("topics", async ({ query }) =>
  reply(200, await listTopics(query)),
);
