import { handler, reply } from "@/api/handler";
import { getUsage } from "@/domain/service";

export const runtime = "nodejs";

export const GET = handler("usage", async () => reply(200, await getUsage()));
