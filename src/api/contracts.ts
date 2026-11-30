import { extendZodWithOpenApi } from "@asteasolutions/zod-to-openapi";
import { z } from "zod";

extendZodWithOpenApi(z);

const uuid = z.uuid();
const instant = z.iso.datetime({ offset: true });
const count = z.number().int().nonnegative();
const topicId = z
  .string()
  .regex(/^[a-z][a-z0-9_-]{0,79}$/)
  .openapi({ example: "lead", description: "주제 고유 ID (topics.topic_id)" });
const observationId = z
  .string()
  .regex(/^OBS[0-9]{4,}$/)
  .openapi({
    example: "OBS0408",
    description: "수집 시도 고유 ID (observations.observation_id)",
  });
const questionId = z
  .string()
  .regex(/^Q[0-9]{3,}$/)
  .openapi({
    example: "Q068",
    description: "질문 고유 ID (questions.question_id)",
  });
const channel = z
  .enum(["ChatGPT", "Gemini", "Perplexity"])
  .openapi({ example: "Perplexity", description: "AI 검색 수집 채널" });
const round = z
  .string()
  .regex(/^SNAP-[1-9][0-9]*$/)
  .openapi({
    example: "SNAP-2",
    description: "수집 회차 ID (SNAP-1: 9월 15일, SNAP-2: 10월 6일)",
  });
const status = z
  .enum(["todo", "in_progress", "applied"])
  .openapi({
    example: "in_progress",
    description: "작업 진행 상태 (todo: 할 일, in_progress: 진행 중, applied: 적용 완료)",
  });
const exclusion = z
  .enum([
    "failed",
    "partial",
    "empty",
    "language_mismatch",
    "superseded_retry",
  ])
  .openapi({
    description:
      "집계 제외 사유 (failed: 수집 실패, partial: 부분 수집·잘림, empty: 빈 본문, language_mismatch: 언어 불일치, superseded_retry: 재시도 이전 응답)",
  });
const title = z
  .string()
  .trim()
  .min(1, "작업명을 입력해 주세요.")
  .max(500)
  .openapi({
    pattern: "\\S",
    example: "웹 문의 폼 → CRM 리드 자동 등록 가이드 보강",
    description: "마케터가 관리할 작업 제목 (1~500자)",
  });
const httpUrl = z
  .url({ protocol: /^https?$/ })
  .refine(
    (value) => /^https?:\/\//i.test(value),
    "HTTP(S) 절대 URL을 입력해 주세요.",
  )
  .openapi({
    format: "uri",
    pattern: "^[hH][tT][tT][pP][sS]?://",
    example: "https://orbitcrm.example/docs/lead-form",
    description: "수정·점검할 대상 페이지의 http(s):// 전체 URL",
  });

export const counts = z
  .strictObject({
    mentioned: count.openapi({
      example: 5,
      description: "유효 응답 중 대상 브랜드가 1회 이상 언급된 응답 수",
    }),
    eligible: count.openapi({
      example: 15,
      description: "품질 필터(ko-v1)를 통과한 유효 응답 모수",
    }),
  })
  .openapi({
    description:
      "선택 범위의 유효 응답 수(eligible)와 대상 브랜드 언급 응답 수(mentioned) 집계입니다.",
  });

export const scope = z.strictObject({
  target_brand_id: z
    .string()
    .regex(/^BR[0-9]{3,}$/)
    .optional()
    .openapi({
      example: "BR001",
      description: "분석 대상 브랜드 ID (기본값: BR001 OrbitCRM)",
    }),
  channel: z
    .union([channel, z.literal("all")])
    .optional()
    .openapi({
      example: "all",
      description: "특정 AI 채널로 좁히거나 전체 채널(all 또는 생략)을 비교합니다.",
    }),
  current_round: round.optional().openapi({
    example: "SNAP-2",
    description: "기준이 될 현재 수집 회차 (생략 시 최신 회차 SNAP-2)",
  }),
  baseline_round: round.optional().openapi({
    example: "SNAP-1",
    description: "비교할 이전 수집 회차 (SNAP-2 조회 시 기본값 SNAP-1)",
  }),
});

export const analyzeInput = scope
  .extend({ topic_id: topicId })
  .openapi("AnalyzeRequest", {
    description:
      "[계층 3 · topic_analyses 입력] 분석을 실행하거나 캐시된 분석을 조회할 주제 및 범위 조건입니다.",
  });

const collectionStatus = z.enum(["complete", "partial", "failed"]).openapi({
  description: "수집기가 기록한 원본 수집 상태",
});

export const observationFilter = z
  .strictObject({
    source_snapshot_id: round
      .optional()
      .describe(
        "원본 수집 회차(SNAP-1 또는 SNAP-2). current_round와 함께 전달하면 두 값이 같아야 합니다.",
      ),
    collection_status: collectionStatus.optional(),
    current_round: round
      .optional()
      .describe("조회할 수집 회차 별칭 (source_snapshot_id와 동일 역할)"),
    topic_id: topicId.optional(),
    channel: z.union([channel, z.literal("all")]).optional(),
    question_id: questionId.optional(),
    search: z
      .string()
      .max(500)
      .optional()
      .openapi({
        description: "관측 ID, 질문 ID, 질문 문구, 응답 본문 통합 검색어",
      }),
    included: z
      .enum(["true", "false"])
      .optional()
      .openapi({
        description: "언급률 집계 포함 여부 필터 (true: 유효 430건, false: 제외 26건)",
      }),
    exclusion_reason: exclusion.optional(),
    signal: z
      .string()
      .trim()
      .min(1)
      .max(100)
      .optional()
      .openapi({
        example: "summary_mismatch",
        description:
          "품질 주의 신호 필터 (예: summary_mismatch, source_metadata, retry, suspected_truncation)",
      }),
  })
  .refine(
    (q) =>
      !q.current_round ||
      !q.source_snapshot_id ||
      q.current_round === q.source_snapshot_id,
    {
      path: ["current_round"],
      message: "두 회차 조건이 서로 다릅니다.",
    },
  );

export const actionFilter = z.strictObject({
  status: z
    .enum(["todo", "in_progress", "applied"])
    .optional()
    .openapi({
      description:
        "특정 진행 상태(todo · in_progress · applied)만 조회할 때 선택합니다. 비워 두면 전체 작업을 반환합니다.",
    }),
});
export const topicPath = z.strictObject({ topic_id: topicId });
export const observationPath = z.strictObject({
  observation_id: observationId,
});
export const recommendationPath = z.strictObject({
  recommendation_id: uuid.openapi({
    description: "추천 원안 UUID (recommended_actions.recommendation_id)",
  }),
});
export const actionPath = z.strictObject({
  action_id: uuid.openapi({
    description: "등록된 작업 UUID (actions.action_id)",
  }),
});

export const createInput = z
  .strictObject({
    recommendation_id: uuid.openapi({
      description: "채택할 추천 원안 UUID (추천 1건당 작업 1건 멱등 생성)",
    }),
    title,
    target_url: httpUrl.nullable().optional(),
  })
  .openapi("CreateActionRequest", {
    description:
      "[계층 4 · actions 생성 입력] 선택한 추천 원안(recommended_actions)을 마케터의 실행 작업(actions)으로 등록합니다.",
  });

export const updateInput = z
  .strictObject({
    title: title.optional(),
    target_url: httpUrl.nullable().optional(),
    status: status.optional(),
    applied_at: instant.nullable().optional().openapi({
      example: "2026-10-07T00:00:00+09:00",
      description: "실제 변경을 적용한 시각 (status가 applied일 때 필수)",
    }),
  })
  .superRefine((value, ctx) => {
    if (Object.keys(value).length === 0)
      ctx.addIssue({ code: "custom", message: "변경할 항목을 입력해 주세요." });
    if (value.status === "applied" && !value.applied_at) {
      ctx.addIssue({
        code: "custom",
        path: ["applied_at"],
        message: "적용 완료에는 적용 시각이 필요합니다.",
      });
    }
    if (value.applied_at !== undefined && value.status !== "applied") {
      ctx.addIssue({
        code: "custom",
        path: ["applied_at"],
        message: "적용 시각은 적용 완료 상태와 함께 입력해 주세요.",
      });
    }
  })
  .openapi("UpdateActionRequest", {
    description:
      "[계층 4 · actions 수정 입력] 작업명·대상 URL을 수정하거나 상태를 전이합니다. 상태가 바뀌면 action_events 이력이 트랜잭션으로 함께 기록됩니다.",
    minProperties: 1,
    anyOf: [
      {
        required: ["status", "applied_at"],
        properties: {
          status: { enum: ["applied"] },
          applied_at: { type: "string", format: "date-time" },
        },
      },
      {
        not: {
          anyOf: [
            { required: ["applied_at"] },
            {
              required: ["status"],
              properties: { status: { enum: ["applied"] } },
            },
          ],
        },
      },
    ],
  });

// ============================================================================
// DB 계층 1·2: 수집 원문 · 품질 판정 · 언급 · 인용 (questions ➔ observations ➔ mentions/citations)
// ============================================================================
export const observation = z
  .strictObject({
    observation_id: observationId,
    question_id: questionId,
    topic_id: topicId,
    topic_label: z.string().openapi({ example: "리드 관리" }),
    query: z
      .string()
      .openapi({ example: "웹사이트 문의를 CRM 리드로 자동 등록하는 방법은?" }),
    channel,
    source_snapshot_id: round,
    collected_at: instant,
    collection_status: collectionStatus,
    response_language: z.string().openapi({ example: "ko" }),
    included: z
      .boolean()
      .openapi({ description: "언급률 계산 모수(430건) 포함 여부" }),
    exclusion_reason: exclusion.nullable(),
    signals: z
      .array(z.string())
      .openapi({ description: "감지된 품질 주의 신호 목록" }),
    selected_observation_id: observationId
      .nullable()
      .openapi({ description: "동일 질문·채널·회차에서 최종 채택된 대표 관측 ID" }),
    mentioned: z
      .boolean()
      .openapi({ description: "mentions 상세 행 기준 실제 자사(OrbitCRM) 언급 여부" }),
    mention_count: count.openapi({ description: "mentions 테이블 기준 실제 언급 브랜드 수" }),
    citation_count: count.openapi({ description: "citations 테이블 기준 실제 인용 출처 수" }),
  })
  .openapi("L2_Observation", {
    description:
      "[DB 계층 2 · observations + v_observation_quality 뷰] AI 답변 수집 시도 1건의 메타데이터와 5단계 품질 판정 결과입니다.",
  });

export const brandMention = z
  .strictObject({
    mention_id: z.string().openapi({ example: "M00878" }),
    brand_id: z.string().openapi({ example: "BR001" }),
    name: z.string().openapi({ example: "OrbitCRM" }),
    mention_rank: count.openapi({ example: 1, description: "답변 내 첫 등장 순서(1부터)" }),
    mention_context: z
      .string()
      .openapi({ example: "recommended", description: "recommended(추천) 또는 listed(나열)" }),
    sentiment: z
      .string()
      .openapi({ example: "positive", description: "언급 어조 (positive · neutral · negative)" }),
  })
  .openapi("L2_BrandMention", {
    description:
      "[DB 계층 2 · mentions ⋈ brands] 개별 응답 본문에 등장한 자사·경쟁사 브랜드 기록입니다.",
  });

export const sourceCitation = z
  .strictObject({
    citation_id: z.string().openapi({ example: "C00983" }),
    source_id: z.string().openapi({ example: "SRC042" }),
    citation_rank: count.openapi({ example: 1, description: "답변 내 인용 순서(1부터)" }),
    citation_context: z.string().openapi({
      example: "supporting_reference",
      description:
        "인용 맥락 (brand_official · comparison_table · user_review · supporting_reference)",
    }),
    title: z.string().nullable().openapi({ example: "고객 이탈 관리 트렌드" }),
    url: httpUrl,
    domain: z.string().openapi({ example: "marketbrief.example" }),
  })
  .openapi("L2_SourceCitation", {
    description:
      "[DB 계층 2 · citations ⋈ sources] 응답이 근거로 인용한 웹페이지 출처 연결 정보입니다.",
  });

export const observationDetail = z
  .strictObject({
    ...observation.shape,
    response_text: z
      .string()
      .nullable()
      .openapi({ description: "AI 응답 원문 전체 (수집 실패 시 null)" }),
    raw_target_mentioned: z
      .boolean()
      .openapi({ description: "원본 파일에 적힌 편의용 자사 언급 요약값 (대조 검증용)" }),
    raw_mention_count: count.openapi({ description: "원본 파일의 언급 수 요약값" }),
    raw_citation_count: count.openapi({ description: "원본 파일의 인용 수 요약값" }),
    mentions: z.array(brandMention),
    citations: z.array(sourceCitation),
  })
  .openapi("L2_ObservationDetail", {
    description:
      "[DB 계층 2 · observations 1:N mentions/citations] 관측 원문과 원본 요약값 대조 결과, 등장 브랜드 및 인용 출처 상세입니다.",
  });

// ============================================================================
// DB 계층 1·3: 주제 비교 · 분석 스냅샷 · 인사이트 · 추천 원안 (topics ➔ topic_analyses ➔ insights ➔ recommended_actions)
// ============================================================================
export const topicSummary = z
  .strictObject({
    topic_id: topicId,
    label: z.string().openapi({ example: "리드 관리" }),
    channel: channel.nullable(),
    current_round: round,
    baseline_round: round.nullable(),
    current: counts,
    baseline: counts.nullable(),
    pairs: count.openapi({
      example: 15,
      description: "두 회차 모두 유효하여 공정 비교에 사용된 동일 질문·채널 쌍 수",
    }),
    delta_pp: z
      .number()
      .min(-100)
      .max(100)
      .nullable()
      .openapi({
        example: -20,
        description: "이전 회차 대비 자사 언급률 변화(%p). 첫 회차 단독 조회 시 null",
      }),
  })
  .openapi("L1_TopicSummary", {
    description:
      "[DB 계층 1·3 · topics + v_observation_quality] 주제 1개의 회차·채널별 유효 응답 및 자사 언급률 변화 요약입니다.",
  });

export const pointer = z
  .strictObject({
    observation_id: observationId,
    citation_ids: z
      .array(z.string())
      .openapi({ example: ["C00975"], description: "추천 근거로 채택한 대표 인용 ID 목록" }),
  })
  .openapi("L3_EvidencePointer", {
    description:
      "[DB 계층 3 · 스냅샷 포인터] 특정 회차의 근거 응답 ID와 핵심 인용 ID 묶음입니다.",
  });

export const recommendationEvidence = z
  .strictObject({
    question_id: questionId,
    channel,
    baseline: pointer,
    current: pointer,
  })
  .openapi("L3_RecommendationEvidence", {
    description:
      "[DB 계층 3 · recommended_actions.evidence_refs] 작업명이 바뀌어도 최초 의사결정 근거를 복원할 수 있도록 고정 저장한 전후 응답·인용 스냅샷입니다.",
  });

export const recommendation = z
  .strictObject({
    recommendation_id: uuid,
    insight_id: uuid,
    option_no: z
      .number()
      .int()
      .positive()
      .openapi({ example: 2, description: "인사이트 내 추천안 순번 (1~3)" }),
    title: z.string().openapi({ example: "문의 폼 연결 절차 보강하기" }),
    rationale: z.string(),
    expected_output: z
      .string()
      .openapi({ example: "웹 문의에서 CRM 리드가 생성될 때까지의 설정 체크리스트" }),
    steps: z.array(z.string()),
    evidence_refs: recommendationEvidence,
  })
  .openapi("L3_Recommendation", {
    description:
      "[DB 계층 3 · recommended_actions] 인사이트(insights) 아래 1:N(3개)으로 생성되는 개선 추천 원안입니다.",
  });

export const insight = z
  .strictObject({
    insight_id: uuid,
    finding: z
      .string()
      .openapi({ example: "Perplexity에서 OrbitCRM 언급이 5/5 → 0/5로 감소했습니다." }),
    cause_hypothesis: z.string().nullable(),
    evidence_refs: z.strictObject({
      baseline: z.array(observationId),
      current: z.array(observationId),
    }),
  })
  .openapi("L3_Insight", {
    description:
      "[DB 계층 3 · insights] 주제 분석(topic_analyses)에서 도출된 변화 사실(finding)과 원인 가설(cause_hypothesis)입니다.",
  });

export const comparison = z
  .strictObject({
    question_id: questionId,
    query: z.string(),
    channel,
    baseline_observation_id: observationId,
    current_observation_id: observationId,
  })
  .openapi("L3_ComparisonPair", {
    description:
      "[DB 계층 3 · topic_analyses.snapshot] 전후 회차에서 모두 유효 판정을 받아 1:1로 짝지어진 질문·채널 응답 쌍입니다.",
  });

export const topicDetail = z
  .strictObject({
    ...topicSummary.shape,
    analysis_id: uuid
      .nullable()
      .openapi({ description: "저장된 분석 ID (아직 생성 전인 범위는 null)" }),
    by_channel: z.array(topicSummary),
    insights: z.array(insight),
    recommendations: z.array(recommendation),
    comparisons: z.array(comparison),
  })
  .openapi("L3_TopicDetail", {
    description:
      "[DB 계층 3 통합 · topic_analyses ➔ insights ➔ recommended_actions] 주제 상세 화면을 구성하는 채널별 요약, 비교 쌍, 인사이트, 3종 추천안 전체입니다.",
  });

export const finishedAnalysis = z
  .strictObject({
    decision: z.enum(["generated", "reused"]).openapi({
      description:
        "generated: 신규 분석·추천 생성(예산 차감), reused: 동일 근거 캐시 재사용(추가 원가 $0)",
    }),
    analysis_id: uuid,
  })
  .openapi("L3_FinishedAnalysis", {
    description:
      "[DB 계층 3 · 분석 완료 응답] 신규 생성되었거나 기존 캐시에서 즉시 재사용된 분석 결과입니다.",
  });

export const waitingAnalysis = z
  .strictObject({ decision: z.literal("waiting"), analysis_id: z.null() })
  .openapi("L3_WaitingAnalysis", {
    description:
      "[DB 계층 3 · 예산 상한 보호 응답(202)] 월 48세트($19.923) 한도에 도달해 신규 생성이 대기 처리된 응답입니다.",
  });

export const usage = z
  .strictObject({
    generated: count.openapi({ example: 1, description: "이번 달 새로 생성한 추천 분석 세트 수" }),
    limit: count.openapi({ example: 48, description: "월 $20 원가 상한 기준 최대 생성 가능 세트 수" }),
  })
  .openapi("L3_MonthlyUsage", {
    description:
      "[DB 계층 3 · 비용 모니터링] 서울 시간 기준 당월(YYYY-MM) 신규 분석 세트 사용량과 예산 한도입니다.",
  });

// ============================================================================
// DB 계층 4: 마케터 실행 작업 · 상태 변경 이력 (recommended_actions 1:1 ➔ actions 1:N ➔ action_events)
// ============================================================================
export const action = z
  .strictObject({
    action_id: uuid,
    recommendation_id: uuid,
    title,
    target_url: httpUrl.nullable(),
    status,
    applied_at: instant.nullable(),
    created_at: instant,
    updated_at: instant,
  })
  .openapi("L4_Action", {
    description:
      "[DB 계층 4 · actions] 추천 원안(recommended_actions)과 1:1로 연결되어 마케터가 실제 편집·추적하는 개선 작업입니다.",
  });

export const actionEvent = z
  .strictObject({
    event_id: uuid,
    event_type: z
      .enum(["created", "status_changed", "remeasured"])
      .openapi({ description: "created: 작업 등록, status_changed: 상태 전이, remeasured: 후속 재측정" }),
    from_status: status.nullable(),
    to_status: status.nullable(),
    occurred_at: instant,
    measurement_analysis_id: uuid.nullable(),
  })
  .openapi("L4_ActionEvent", {
    description:
      "[DB 계층 4 · action_events] 작업(actions)과 단일 트랜잭션으로 함께 저장되는 상태 변경 타임라인 이력입니다.",
  });

export const actionDetail = z
  .strictObject({
    ...action.shape,
    recommendation,
    events: z.array(actionEvent),
    finding: z.string(),
    topic_id: topicId,
    topic_label: z.string(),
  })
  .openapi("L4_ActionDetail", {
    description:
      "[DB 계층 4 통합 · actions ⋈ recommended_actions ⋈ action_events] 현재 작업 상태와 타임라인 이력은 물론, 최초 채택했던 추천 원안과 Q068 등의 근거 스냅샷까지 함께 복원합니다.",
  });

export const apiError = z
  .strictObject({
    code: z.string().openapi({ example: "INVALID_INPUT" }),
    message: z.string().openapi({ example: "입력값을 확인해 주세요." }),
    fields: z
      .array(z.strictObject({ field: z.string(), message: z.string() }))
      .optional(),
  })
  .openapi("Common_ApiError", {
    description:
      "[공통 오류 응답] 입력 검증 실패(400), 리소스 미존재(404), 적용 완료 작업의 상태 역전 충돌(409), 서버 오류(500)에서 공통으로 반환하는 형식입니다.",
  });

export const orderedSchemas = [
  topicSummary,
  observation,
  observationDetail,
  brandMention,
  sourceCitation,
  topicDetail,
  insight,
  recommendation,
  recommendationEvidence,
  pointer,
  comparison,
  analyzeInput,
  finishedAnalysis,
  waitingAnalysis,
  usage,
  createInput,
  updateInput,
  action,
  actionDetail,
  actionEvent,
  apiError,
] as const;
