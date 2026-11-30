import { handler, reply } from "@/api/handler";
import { listActions, createAction } from "@/domain/service";

export const runtime = "nodejs";

export const GET = handler("actions", async ({ query }) =>
  reply(200, await listActions(query.status)),
);

export const POST = handler("createAction", async ({ body }) => {
  const result = await createAction(body);
  return reply(result.created ? 201 : 200, result.action);
});
