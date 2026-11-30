import { z } from "zod";
import * as c from "./contracts";

export const TAGS = {
  discovery: "1. 주제 탐색 · 인사이트",
  actions: "2. 추천 검토 · 작업 관리",
  evidence: "3. 수집 원문 · 품질 판정",
  budget: "4. 분석 실행 · 예산 한도",
} as const;

export interface Endpoint {
  method: "get" | "post" | "patch";
  path: string;
  tag: (typeof TAGS)[keyof typeof TAGS];
  summary: string;
  description: string;
  params?: z.ZodObject;
  query?: z.ZodObject;
  body?: z.ZodObject;
  responses: Record<number, z.ZodType>;
}

const readErrors = { 400: c.apiError, 404: c.apiError, 500: c.apiError };

export const endpoints = {
  // 1단계: 주제 탐색 · 인사이트 (topics ➔ topic_analyses ➔ insights)
  topics: {
    method: "get",
    path: "/api/topics",
    tag: TAGS.discovery,
    summary: "회차·채널별 주제 언급률 변화 목록",
    description:
      "마케터의 첫 진입 화면이에요. 15개 활성 주제의 유효 응답 수와 자사 언급률을 집계하고, 두 회차 모두 유효한 질문·채널 쌍(`pairs`)을 기준으로 하락 폭(`delta_pp`)이 큰 주제부터 정렬해 반환합니다. (`DB: topics + v_observation_quality`)",
    query: c.scope,
    responses: { 200: z.array(c.topicSummary), ...readErrors },
  },
  topic: {
    method: "get",
    path: "/api/topics/{topic_id}",
    tag: TAGS.discovery,
    summary: "주제 상세 분석 · 인사이트 · 3종 추천안 조회",
    description:
      "특정 주제를 선택했을 때 채널별 언급률 비교(`by_channel`), 전후 비교 응답 쌍(`comparisons`), 그리고 해당 범위에 저장된 인사이트(`insights`)와 3가지 개선 추천안(`recommendations`)을 한 번에 불러옵니다. (`DB: topic_analyses ➔ insights ➔ recommended_actions`)",
    params: c.topicPath,
    query: c.scope,
    responses: { 200: c.topicDetail, ...readErrors },
  },

  // 2단계: 추천 검토 · 작업 관리 (recommended_actions 1:1 ➔ actions 1:N ➔ action_events)
  recommendation: {
    method: "get",
    path: "/api/recommendations/{recommendation_id}",
    tag: TAGS.actions,
    summary: "추천 원안 및 전후 답변·인용 근거 조회",
    description:
      "작업을 등록하기 전에 선택한 추천 원안의 제안 배경(`rationale`), 기대 결과물(`expected_output`), 실행 단계(`steps`), 그리고 전후 응답·인용 포인터(`evidence_refs`)를 상세히 확인합니다. (`DB: recommended_actions`)",
    params: c.recommendationPath,
    responses: { 200: c.recommendation, ...readErrors },
  },
  createAction: {
    method: "post",
    path: "/api/actions",
    tag: TAGS.actions,
    summary: "추천안을 내 작업으로 등록 (중복 시 기존 작업 멱등 반환)",
    description:
      "검토한 추천안을 실제 실행 작업(`actions`)으로 등록하고 최초 `created` 이력(`action_events`)을 단일 트랜잭션으로 저장합니다. 최초 생성 시 `201`을 반환하며, 이미 등록된 추천안에 중복·동시 요청이 들어오면 기존 작업과 `200`을 안전하게 반환합니다. (`DB: recommended_actions 1:1 ➔ actions 1:N ➔ action_events`)",
    body: c.createInput,
    responses: { 200: c.action, 201: c.action, ...readErrors },
  },
  actions: {
    method: "get",
    path: "/api/actions",
    tag: TAGS.actions,
    summary: "등록한 작업 보드 목록 및 상태 필터",
    description:
      "마케터가 등록한 작업 목록을 최신순으로 조회합니다. `status` 쿼리로 할 일(`todo`), 진행 중(`in_progress`), 적용 완료(`applied`) 상태별 필터링을 지원합니다. (`DB: actions`)",
    query: c.actionFilter,
    responses: { 200: z.array(c.action), ...readErrors },
  },
  action: {
    method: "get",
    path: "/api/actions/{action_id}",
    tag: TAGS.actions,
    summary: "작업 상세 · 최초 추천 원안 복원 · 상태 이력 조회",
    description:
      "`REPEATABLE READ` 읽기 전용 스냅샷 트랜잭션 안에서 작업의 현재 상태와 타임라인 이력(`events`), 그리고 작업명이 바뀐 뒤에도 변하지 않는 최초 추천 원안(`recommendation`)과 주제 인사이트를 함께 복원합니다. (`DB: actions ⋈ recommended_actions ⋈ action_events`)",
    params: c.actionPath,
    responses: { 200: c.actionDetail, ...readErrors },
  },
  updateAction: {
    method: "patch",
    path: "/api/actions/{action_id}",
    tag: TAGS.actions,
    summary: "작업명·대상 URL 편집 및 상태 전이",
    description:
      "`SELECT ... FOR UPDATE` 행 잠금으로 동시 수정을 직렬화한 뒤 작업 정보와 상태를 갱신합니다. `applied`(적용 완료)로 전환할 때는 `applied_at` 시각이 필수이며, 이미 `applied`로 확정된 작업을 이전 상태로 되돌리거나 적용일을 바꾸려 하면 `409 Conflict`로 보호합니다. (`DB: actions + action_events`)",
    params: c.actionPath,
    body: c.updateInput,
    responses: { 200: c.action, 409: c.apiError, ...readErrors },
  },

  // 3단계: 수집 원문 · 품질 판정 (questions ➔ observations / v_observation_quality ➔ mentions/citations)
  observations: {
    method: "get",
    path: "/api/observations",
    tag: TAGS.evidence,
    summary: "원본 수집 시도(456건) 검색 및 품질·판정 필터",
    description:
      "읽기 전용 SQL 뷰(`v_observation_quality`)를 통해 수집 회차, 주제, 채널, 집계 포함 여부(`included`: 유효 430건 / 제외 26건), 제외 사유(`exclusion_reason`), 품질 주의 신호(`signal`) 조건으로 수집 기록을 탐색합니다. (`DB: v_observation_quality`)",
    query: c.observationFilter,
    responses: { 200: z.array(c.observation), ...readErrors },
  },
  observation: {
    method: "get",
    path: "/api/observations/{observation_id}",
    tag: TAGS.evidence,
    summary: "관측 원문 · 요약 대조 · 브랜드 언급 · 인용 출처 상세",
    description:
      "개별 수집 시도의 AI 응답 원문(`response_text`), 품질 판정 근거, 원본 요약값 대조(`raw_*` vs 실제 집계), 등장 브랜드(`mentions ⋈ brands`), 인용 웹페이지(`citations ⋈ sources`) 전체를 조회합니다. (`DB: observations 1:N mentions, citations`)",
    params: c.observationPath,
    responses: { 200: c.observationDetail, ...readErrors },
  },

  // 4단계: 분석 실행 · 예산 한도 (topic_analyses 캐시 & 월 48세트 상한 제어)
  analyze: {
    method: "post",
    path: "/api/analyses",
    tag: TAGS.budget,
    summary: "범위 분석 실행 또는 동일 근거 캐시 재사용 (예산 초과 시 202)",
    description:
      "선택한 주제·회차·채널 범위를 분석합니다. 동일한 관측 근거 해시(`cache_key`)로 이미 생성된 분석이 있으면 추가 모델·외부 API 비용 없이 즉시 재사용(`reused`, `200`)하고, 미생성 범위는 월 예산 상한(`48세트`, `$19.923`) 안에서 새로 생성(`generated`, `200`)합니다. 한도 도달 이후 신규 범위 요청은 `202 Accepted`(`waiting`)로 예산을 보호합니다. (`DB: topic_analyses ➔ insights ➔ recommended_actions`)",
    body: c.analyzeInput,
    responses: {
      200: c.finishedAnalysis,
      202: c.waitingAnalysis,
      ...readErrors,
    },
  },
  usage: {
    method: "get",
    path: "/api/usage",
    tag: TAGS.budget,
    summary: "이번 달 신규 분석 세트 사용량 및 예산 한도(48세트) 조회",
    description:
      "서울 시간 기준 당월(`YYYY-MM`)에 새로 생성된 추천 분석 세트 수(`generated`)와 고객당 허용 원가 `$20` 기준 월간 상한(`limit: 48`)을 반환합니다. (`DB: topic_analyses.snapshot->>'billing_month'`)",
    responses: { 200: c.usage, ...readErrors },
  },
} satisfies Record<string, Endpoint>;

export type Operation = keyof typeof endpoints;

/** Wire payload for a specific HTTP operation and documented status (client-side type-only import). */
export type ApiResponse<
  K extends Operation,
  Status extends keyof (typeof endpoints)[K]["responses"],
> = (typeof endpoints)[K]["responses"][Status] extends infer S extends z.ZodType
  ? z.output<S>
  : never;
