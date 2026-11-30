import { z } from "zod";
import * as c from "./contracts";

export interface Endpoint {
  method: "get" | "post" | "patch";
  path: string;
  summary: string;
  params?: z.ZodObject;
  query?: z.ZodObject;
  body?: z.ZodObject;
  responses: Record<number, z.ZodType>;
}

const readErrors = { 400: c.apiError, 404: c.apiError, 500: c.apiError };
export const endpoints = {
  topics: {
    method: "get",
    path: "/api/topics",
    summary: "회차·채널별 주제 비교",
    query: c.scope,
    responses: { 200: z.array(c.topicSummary), ...readErrors },
  },
  topic: {
    method: "get",
    path: "/api/topics/{topic_id}",
    summary: "주제의 분석·인사이트·추천·근거 쌍",
    params: c.topicPath,
    query: c.scope,
    responses: { 200: c.topicDetail, ...readErrors },
  },
  recommendation: {
    method: "get",
    path: "/api/recommendations/{recommendation_id}",
    summary: "추천 원안과 개별 근거",
    params: c.recommendationPath,
    responses: { 200: c.recommendation, ...readErrors },
  },
  observations: {
    method: "get",
    path: "/api/observations",
    summary: "원본 수집 시도 검색 및 품질 필터",
    query: c.observationFilter,
    responses: { 200: z.array(c.observation), ...readErrors },
  },
  observation: {
    method: "get",
    path: "/api/observations/{observation_id}",
    summary: "관측 원문·판정·언급·인용",
    params: c.observationPath,
    responses: { 200: c.observationDetail, ...readErrors },
  },
  actions: {
    method: "get",
    path: "/api/actions",
    summary: "작업 보드와 상태 필터",
    query: c.actionFilter,
    responses: { 200: z.array(c.action), ...readErrors },
  },
  action: {
    method: "get",
    path: "/api/actions/{action_id}",
    summary: "작업과 원래 추천·상태 이력",
    params: c.actionPath,
    responses: { 200: c.actionDetail, ...readErrors },
  },
  createAction: {
    method: "post",
    path: "/api/actions",
    summary: "추천을 작업으로 등록 (동일 추천 재등록 시 기존 작업 반환)",
    body: c.createInput,
    responses: { 200: c.action, 201: c.action, ...readErrors },
  },
  updateAction: {
    method: "patch",
    path: "/api/actions/{action_id}",
    summary: "작업 편집·상태 전이",
    params: c.actionPath,
    body: c.updateInput,
    responses: { 200: c.action, 409: c.apiError, ...readErrors },
  },
  analyze: {
    method: "post",
    path: "/api/analyses",
    summary: "분석을 실행하거나 저장된 결과 재사용 (예산 대기 시 202)",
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
    summary: "월간 신규 분석 세트 사용량",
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
