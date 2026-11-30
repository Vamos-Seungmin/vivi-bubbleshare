import { handler, reply } from "@/api/handler";
import { listObservations } from "@/domain/service";

export const runtime = "nodejs";

export const GET = handler("observations", async ({ query }) => {
  const { source_snapshot_id, included, ...filter } = query;
  const rows = await listObservations({
    ...filter,
    current_round: source_snapshot_id ?? filter.current_round,
    included: included === undefined ? undefined : included === "true",
  });
  return reply(200, rows);
});
