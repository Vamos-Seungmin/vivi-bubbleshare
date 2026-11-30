import {
  OpenAPIRegistry,
  OpenApiGeneratorV31,
} from "@asteasolutions/zod-to-openapi";
import { orderedSchemas } from "./contracts";
import { endpoints, TAGS, type Endpoint } from "./endpoints";

const statusDescription: Record<number, string> = {
  200: "성공 (조회 완료 · 기존 작업 멱등 반환 · 캐시 분석 재사용)",
  201: "신규 작업 등록 완료",
  202: "월간 신규 분석 예산 한도(48세트) 도달로 인한 대기 처리",
  400: "입력 검증 실패 (잘못된 파라미터 · URL · 날짜 형식 등)",
  404: "요청한 대상 리소스를 찾을 수 없음",
  409: "상태 전이 충돌 (이미 적용 완료된 작업의 상태 역전 또는 적용일 변경 시도)",
  500: "서버 처리 또는 응답 스키마 검증 오류",
};

const apiGuideMarkdown = `
OrbitCRM 마케터가 **AI 검색 언급 하락 주제를 찾고 ➔ 원문·인용 근거를 검증한 뒤 ➔ 개선 작업을 등록·추적**하는 전체 과정을 지원하는 REST API입니다.

> **실시간 호출 안내**: 각 엔드포인트 우측의 **Test Request ➔ Send** 버튼을 누르면 현재 실행 중인 로컬 서버와 PostgreSQL 데이터베이스를 상대로 실제 요청을 보내고 응답을 바로 확인하실 수 있어요.

### 1. 마케터 워크플로우와 API 그룹 구성

좌측 메뉴는 실제 사용자 흐름과 운영 목적에 맞춰 **2개 영역 · 4개 단계**로 묶여 있습니다.

| 단계 그룹 | 하는 일 | 주요 엔드포인트 |
|---|---|---|
| **1. 주제 탐색 · 인사이트** | 언급률이 크게 떨어진 주제를 찾고 채널별 요약과 3종 추천안을 확인해요. | \`GET /api/topics\`, \`GET /api/topics/{topic_id}\` |
| **2. 추천 검토 · 작업 관리** | 추천 근거를 검토해 내 작업으로 등록하고 진행 상태(\`todo\` ➔ \`in_progress\` ➔ \`applied\`)를 관리해요. | \`GET /api/recommendations/{id}\`, \`POST/GET/PATCH /api/actions\` |
| **3. 수집 원문 · 품질 판정** | 원본 수집 시도 \`456건\` 중 유효 \`430건\`과 제외 \`26건\`, 브랜드 언급·인용 출처 원문을 검증해요. | \`GET /api/observations\`, \`GET /api/observations/{id}\` |
| **4. 분석 실행 · 예산 한도** | 동일 근거 캐시 재사용(\`reused\`)과 월 \`48세트\`(\`$19.923\`) 원가 상한 보호를 제어합니다. | \`POST /api/analyses\`, \`GET /api/usage\` |

### 2. PostgreSQL DB 스키마 4계층 위계 (Models 매핑)

하단 **Models** 섹션의 스키마 이름은 데이터의 생성·참조 위계(\`L1\` ➔ \`L4\`)를 그대로 반영합니다.

| DB 계층 | 소속 테이블 (뷰) | 상위 ➔ 하위 참조 관계 | 대응 API 모델 |
|---|---|---|---|
| **L1 · 추적 기준** | \`brands\`, \`topics\`, \`questions\` | \`topics (1:N) ➔ questions\` | \`L1_TopicSummary\` |
| **L2 · 수집 원문·품질** | \`observations\`(\`v_observation_quality\`), \`mentions\`, \`sources\`, \`citations\` | \`questions (1:N) ➔ observations (1:N) ➔ mentions, citations\` | \`L2_Observation\`, \`L2_ObservationDetail\`, \`L2_BrandMention\`, \`L2_SourceCitation\` |
| **L3 · 분석·추천 스냅샷** | \`topic_analyses\`, \`insights\`, \`recommended_actions\` | \`topic_analyses (1:N) ➔ insights (1:3) ➔ recommended_actions\` | \`L3_TopicDetail\`, \`L3_Insight\`, \`L3_Recommendation\`, \`L3_MonthlyUsage\` |
| **L4 · 실행 작업·이력** | \`actions\`, \`action_events\` | \`recommended_actions (1:1) ➔ actions (1:N) ➔ action_events\` | \`L4_Action\`, \`L4_ActionDetail\`, \`L4_ActionEvent\` |
`.trim();

export function generateDocument() {
  const registry = new OpenAPIRegistry();

  // Register component schemas in clean L1 -> L4 DB hierarchy order
  for (const schema of orderedSchemas) {
    registry.registerPath; // keep registry initialized
    const meta = (schema as unknown as { _def?: { openapi?: { _internal?: { refId?: string } } } });
    void meta;
  }

  for (const [operationId, definition] of Object.entries(endpoints)) {
    const e: Endpoint = definition;
    registry.registerPath({
      method: e.method,
      path: e.path,
      tags: [e.tag],
      summary: e.summary,
      description: e.description,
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

  const doc = new OpenApiGeneratorV31(registry.definitions).generateDocument({
    openapi: "3.1.0",
    info: {
      title: "VIVI API · Discovery & Actions",
      version: "1.0.0",
      description: apiGuideMarkdown,
    },
    servers: [{ url: "/", description: "현재 실행 중인 로컬 VIVI 서버" }],
    tags: [
      {
        name: TAGS.discovery,
        description:
          "**[워크플로우 1단계]** 수집 회차와 AI 채널 조건에 따라 15개 주제의 언급률 변화를 비교하고, 하락 원인과 3종 추천 작업안을 탐색합니다. (`DB 계층: topics ➔ topic_analyses ➔ insights ➔ recommended_actions`)",
      },
      {
        name: TAGS.actions,
        description:
          "**[워크플로우 2단계]** 추천 원안의 전후 답변·인용 근거를 확인한 뒤 실제 작업(`actions`)으로 등록하고, 상태 전이와 타임라인 이력(`action_events`)을 관리합니다. 작업명을 수정해도 최초 추천 근거가 보존됩니다. (`DB 계층: recommended_actions 1:1 ➔ actions 1:N ➔ action_events`)",
      },
      {
        name: TAGS.evidence,
        description:
          "**[데이터 품질 검증]** 원본 수집 시도 `456건`에서 유효 응답 `430건`과 제외 `26건`을 가려낸 `v_observation_quality` 판정 결과와 브랜드 언급·인용 출처 원문을 조회합니다. (`DB 계층: questions ➔ observations ➔ mentions, citations, sources`)",
      },
      {
        name: TAGS.budget,
        description:
          "**[원가 및 예산 제어]** 월 구독료 `$100` 대비 직접 원가 `$20` 이하(마진 `80%` 이상)를 유지하기 위해 동일 근거 캐시 재사용(`reused`)과 월간 신규 생성 상한(`48세트`)을 관리합니다. (`DB 계층: topic_analyses.snapshot`)",
      },
    ],
  });

  // Sort component schemas alphabetically by L1 -> L2 -> L3 -> L4 -> Common hierarchy prefix
  if (doc.components?.schemas) {
    const rank = (name: string) =>
      name.startsWith("L1_")
        ? 1
        : name.startsWith("L2_")
          ? 2
          : name.startsWith("L3_")
            ? 3
            : name.startsWith("L4_")
              ? 4
              : name.endsWith("Request")
                ? 5
                : 6;
    doc.components.schemas = Object.fromEntries(
      Object.entries(doc.components.schemas).sort(
        ([a], [b]) => rank(a) - rank(b) || a.localeCompare(b),
      ),
    );
  }

  return {
    ...doc,
    "x-tagGroups": [
      {
        name: "마케터 의사결정 워크플로우",
        tags: [TAGS.discovery, TAGS.actions],
      },
      {
        name: "원문 품질 검증 · 원가 제어",
        tags: [TAGS.evidence, TAGS.budget],
      },
    ],
  };
}
