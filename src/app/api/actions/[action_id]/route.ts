import { handler, reply } from "@/api/handler";
import { getAction, updateAction } from "@/domain/service";

export const runtime = "nodejs";

export const GET = handler("action", async ({ params }) =>
  reply(200, await getAction(params.action_id)),
);

export const PATCH = handler("updateAction", async ({ params, body }) =>
  reply(200, await updateAction(params.action_id, body)),
);
