import { z } from "zod";
import { apiError } from "./contracts";
import { endpoints, type Endpoint, type Operation } from "./endpoints";
import { DomainError } from "@/domain/errors";

type Definition<K extends Operation> = (typeof endpoints)[K];
type Input<K extends Operation, P extends "query" | "body" | "params"> =
  Definition<K> extends Record<P, infer S extends z.ZodType>
    ? z.output<S>
    : undefined;
type Arguments<K extends Operation> = {
  [P in "query" | "body" | "params"]: Input<K, P>;
};
type Result<K extends Operation> = {
  status: keyof Definition<K>["responses"] & number;
  data: unknown;
};
type Context = { params: Promise<Record<string, string>> };

class BadRequest extends Error {}

function queryObject(url: string) {
  const pairs = new URL(url).searchParams;
  const values: Record<string, string> = Object.create(null);
  for (const [key, value] of pairs) {
    if (Object.hasOwn(values, key))
      throw new BadRequest("같은 검색 조건을 두 번 전달할 수 없습니다.");
    values[key] = value;
  }
  return values;
}

// The same endpoint definition drives the parameter parser, status/body checks and OpenAPI.
export function reply<S extends number>(status: S, data: unknown) {
  return { status, data };
}

export function handler<K extends Operation>(
  key: K,
  run: (input: Arguments<K>) => Promise<Result<K>>,
) {
  const definition: Endpoint = endpoints[key];
  function send(status: number, data: unknown) {
    const schema = definition.responses[status];
    if (!schema)
      throw new Error(`Undeclared HTTP status for ${key}: ${status}`);
    const parsed = schema.safeParse(data);
    if (!parsed.success)
      throw new Error(`Invalid response for ${key}: ${parsed.error.message}`);
    return Response.json(parsed.data, {
      status,
      headers: { "Cache-Control": "no-store" },
    });
  }
  return async (request: Request, context: Context) => {
    try {
      const params = definition.params?.parse(await context.params);
      const rawQuery = queryObject(request.url);
      if (!definition.query && Object.keys(rawQuery).length)
        throw new BadRequest("지원하지 않는 검색 조건입니다.");
      const query = definition.query?.parse(rawQuery);
      let body: unknown;
      if (definition.body) {
        try {
          body = await request.json();
        } catch {
          throw new BadRequest("올바른 JSON 본문을 입력해 주세요.");
        }
        body = definition.body.parse(body);
      }
      const result = await run({ params, query, body } as Arguments<K>);
      return send(result.status, result.data);
    } catch (err) {
      if (err instanceof z.ZodError) {
        return send(400, {
          code: "INVALID_INPUT",
          message: "입력값을 확인해 주세요.",
          fields: err.issues.map((i) => ({
            field: i.path.join(".") || "request",
            message: i.message,
          })),
        });
      }
      if (err instanceof BadRequest)
        return send(400, { code: "INVALID_INPUT", message: err.message });
      if (
        err instanceof DomainError &&
        definition.responses[err.status] === apiError
      ) {
        return send(err.status, { code: err.code, message: err.message });
      }
      console.error(
        `[VIVI API] ${key}`,
        err instanceof Error ? err.message : "Unknown failure",
      );
      return send(500, {
        code: "SERVER_ERROR",
        message: "요청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.",
      });
    }
  };
}
