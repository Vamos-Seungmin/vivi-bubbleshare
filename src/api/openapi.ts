import {
  OpenAPIRegistry,
  OpenApiGeneratorV31,
} from "@asteasolutions/zod-to-openapi";
import { endpoints, type Endpoint } from "./endpoints";

const statusDescription: Record<number, string> = {
  200: "성공",
  201: "작업 생성",
  202: "예산 대기",
  400: "입력 오류",
  404: "대상 없음",
  409: "상태 충돌",
  500: "저장 또는 응답 검증 오류",
};

export function generateDocument() {
  const registry = new OpenAPIRegistry();
  for (const [operationId, definition] of Object.entries(endpoints)) {
    const e: Endpoint = definition;
    registry.registerPath({
      method: e.method,
      path: e.path,
      summary: e.summary,
      operationId,
      request: {
        params: e.params,
        query: e.query,
        body: e.body
          ? {
              required: true,
              content: { "application/json": { schema: e.body } },
            }
          : undefined,
      },
      responses: Object.fromEntries(
        Object.entries(e.responses).map(([status, schema]) => [
          status,
          {
            description: statusDescription[Number(status)],
            content: { "application/json": { schema } },
          },
        ]),
      ),
    });
  }
  return new OpenApiGeneratorV31(registry.definitions).generateDocument({
    openapi: "3.1.0",
    info: {
      title: "VIVI API",
      version: "1.0.0",
      description: "OrbitCRM AI 검색 분석과 마케터 작업 관리",
    },
    servers: [{ url: "/" }],
  });
}
