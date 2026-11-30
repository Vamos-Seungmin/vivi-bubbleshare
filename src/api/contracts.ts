import { extendZodWithOpenApi } from "@asteasolutions/zod-to-openapi";
import { z } from "zod";

extendZodWithOpenApi(z);

const uuid = z.uuid();
const instant = z.iso.datetime({ offset: true });
const count = z.number().int().nonnegative();
const topicId = z.string().regex(/^[a-z][a-z0-9_-]{0,79}$/);
const observationId = z.string().regex(/^OBS[0-9]{4,}$/);
const questionId = z.string().regex(/^Q[0-9]{3,}$/);
const channel = z.enum(["ChatGPT", "Gemini", "Perplexity"]);
const round = z.string().regex(/^SNAP-[1-9][0-9]*$/);
const status = z.enum(["todo", "in_progress", "applied"]);
const exclusion = z.enum([
  "failed",
  "partial",
  "empty",
  "language_mismatch",
  "superseded_retry",
]);
const title = z
  .string()
  .trim()
  .min(1, "작업명을 입력해 주세요.")
  .max(500)
  .openapi({ pattern: "\\S" });
const httpUrl = z
  .url({ protocol: /^https?$/ })
  .refine(
    (value) => /^https?:\/\//i.test(value),
    "HTTP(S) 절대 URL을 입력해 주세요.",
  )
  .openapi({ format: "uri", pattern: "^[hH][tT][tT][pP][sS]?://" });
const counts = z.strictObject({ mentioned: count, eligible: count });

export const scope = z.strictObject({
  target_brand_id: z
    .string()
    .regex(/^BR[0-9]{3,}$/)
    .optional(),
  channel: z.union([channel, z.literal("all")]).optional(),
  current_round: round.optional(),
  baseline_round: round.optional(),
});
export const analyzeInput = scope.extend({ topic_id: topicId });
const collectionStatus = z.enum(["complete", "partial", "failed"]);
export const observationFilter = z
  .strictObject({
    source_snapshot_id: round
      .optional()
      .describe(
        "원본 수집 회차. current_round와 함께 주면 두 값이 같아야 합니다.",
      ),
    collection_status: collectionStatus.optional(),
    current_round: round.optional(),
    topic_id: topicId.optional(),
    channel: z.union([channel, z.literal("all")]).optional(),
    question_id: questionId.optional(),
    search: z.string().max(500).optional(),
    included: z.enum(["true", "false"]).optional(),
    exclusion_reason: exclusion.optional(),
    signal: z.string().trim().min(1).max(100).optional(),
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
export const actionFilter = z.strictObject({ status: status.optional() });
export const topicPath = z.strictObject({ topic_id: topicId });
export const observationPath = z.strictObject({
  observation_id: observationId,
});
export const recommendationPath = z.strictObject({ recommendation_id: uuid });
export const actionPath = z.strictObject({ action_id: uuid });
export const createInput = z.strictObject({
  recommendation_id: uuid,
  title,
  target_url: httpUrl.nullable().optional(),
});
export const updateInput = z
  .strictObject({
    title: title.optional(),
    target_url: httpUrl.nullable().optional(),
    status: status.optional(),
    applied_at: instant.nullable().optional(),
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
  .openapi({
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

export const topicSummary = z
  .strictObject({
    topic_id: topicId,
    label: z.string(),
    channel: channel.nullable(),
    current_round: round,
    baseline_round: round.nullable(),
    current: counts,
    baseline: counts.nullable(),
    pairs: count,
    delta_pp: z.number().min(-100).max(100).nullable(),
  })
  .openapi("TopicSummary");
const pointer = z.strictObject({
  observation_id: observationId,
  citation_ids: z.array(z.string()),
});
export const recommendation = z
  .strictObject({
    recommendation_id: uuid,
    insight_id: uuid,
    option_no: z.number().int().positive(),
    title: z.string(),
    rationale: z.string(),
    expected_output: z.string(),
    steps: z.array(z.string()),
    evidence_refs: z.strictObject({
      question_id: questionId,
      channel,
      baseline: pointer,
      current: pointer,
    }),
  })
  .openapi("Recommendation");
const insight = z.strictObject({
  insight_id: uuid,
  finding: z.string(),
  cause_hypothesis: z.string().nullable(),
  evidence_refs: z.strictObject({
    baseline: z.array(observationId),
    current: z.array(observationId),
  }),
});
const comparison = z.strictObject({
  question_id: questionId,
  query: z.string(),
  channel,
  baseline_observation_id: observationId,
  current_observation_id: observationId,
});
export const topicDetail = z
  .strictObject({
    ...topicSummary.shape,
    analysis_id: uuid.nullable(),
    by_channel: z.array(topicSummary),
    insights: z.array(insight),
    recommendations: z.array(recommendation),
    comparisons: z.array(comparison),
  })
  .openapi("TopicDetail");

export const observation = z
  .strictObject({
    observation_id: observationId,
    question_id: questionId,
    topic_id: topicId,
    topic_label: z.string(),
    query: z.string(),
    channel,
    source_snapshot_id: round,
    collected_at: instant,
    collection_status: collectionStatus,
    response_language: z.string(),
    included: z.boolean(),
    exclusion_reason: exclusion.nullable(),
    signals: z.array(z.string()),
    selected_observation_id: observationId.nullable(),
    mentioned: z.boolean(),
    mention_count: count,
    citation_count: count,
  })
  .openapi("Observation");
export const observationDetail = z
  .strictObject({
    ...observation.shape,
    response_text: z.string().nullable(),
    raw_target_mentioned: z.boolean(),
    raw_mention_count: count,
    raw_citation_count: count,
    mentions: z.array(
      z.strictObject({
        mention_id: z.string(),
        brand_id: z.string(),
        name: z.string(),
        mention_rank: count,
        mention_context: z.string(),
        sentiment: z.string(),
      }),
    ),
    citations: z.array(
      z.strictObject({
        citation_id: z.string(),
        source_id: z.string(),
        citation_rank: count,
        citation_context: z.string(),
        title: z.string().nullable(),
        url: httpUrl,
        domain: z.string(),
      }),
    ),
  })
  .openapi("ObservationDetail");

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
  .openapi("Action");
const event = z.strictObject({
  event_id: uuid,
  event_type: z.enum(["created", "status_changed", "remeasured"]),
  from_status: status.nullable(),
  to_status: status.nullable(),
  occurred_at: instant,
  measurement_analysis_id: uuid.nullable(),
});
export const actionDetail = z
  .strictObject({
    ...action.shape,
    recommendation,
    events: z.array(event),
    finding: z.string(),
    topic_id: topicId,
    topic_label: z.string(),
  })
  .openapi("ActionDetail");
export const finishedAnalysis = z
  .strictObject({
    decision: z.enum(["generated", "reused"]),
    analysis_id: uuid,
  })
  .openapi("FinishedAnalysis");
export const waitingAnalysis = z
  .strictObject({ decision: z.literal("waiting"), analysis_id: z.null() })
  .openapi("WaitingAnalysis");
export const apiError = z
  .strictObject({
    code: z.string(),
    message: z.string(),
    fields: z
      .array(z.strictObject({ field: z.string(), message: z.string() }))
      .optional(),
  })
  .openapi("ApiError");

export const usage = z
  .strictObject({ generated: count, limit: count })
  .openapi("Usage");
