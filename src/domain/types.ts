// API response DTOs use camel-free provider IDs and ISO instants throughout.
export type Channel = 'ChatGPT' | 'Gemini' | 'Perplexity';
export type Status = 'todo' | 'in_progress' | 'applied';
export type Scope = {
  target_brand_id?: string;
  channel?: string;
  current_round?: string;
  baseline_round?: string | null;
};
export type Counts = { mentioned: number; eligible: number };
export type TopicSummary = {
  topic_id: string;
  label: string;
  channel: string | null;
  current_round: string;
  baseline_round: string | null;
  current: Counts;
  baseline: Counts | null;
  pairs: number;
  delta_pp: number | null;
};
export type EvidenceRefs = {
  question_id: string;
  channel: string;
  baseline: { observation_id: string; citation_ids: string[] };
  current: { observation_id: string; citation_ids: string[] };
};
export type Recommendation = {
  recommendation_id: string;
  insight_id: string;
  option_no: number;
  title: string;
  rationale: string;
  expected_output: string;
  evidence_refs: EvidenceRefs;
  steps: string[];
};
export type Insight = {
  insight_id: string;
  finding: string;
  cause_hypothesis: string | null;
  evidence_refs: { baseline: string[]; current: string[] };
};
export type TopicDetail = TopicSummary & {
  analysis_id: string | null;
  by_channel: TopicSummary[];
  insights: Insight[];
  recommendations: Recommendation[];
  comparisons: {
    question_id: string;
    query: string;
    channel: string;
    baseline_observation_id: string;
    current_observation_id: string;
  }[];
};
export type ObservationFilter = {
  current_round?: string;
  topic_id?: string;
  channel?: string;
  question_id?: string;
  search?: string;
  included?: boolean;
  exclusion_reason?: string;
  signal?: string;
  collection_status?: string;
};
export type Observation = {
  observation_id: string;
  question_id: string;
  topic_id: string;
  topic_label: string;
  query: string;
  channel: string;
  source_snapshot_id: string;
  collected_at: string;
  collection_status: string;
  response_language: string;
  included: boolean;
  exclusion_reason: string | null;
  signals: string[];
  selected_observation_id: string | null;
  mentioned: boolean;
  mention_count: number;
  citation_count: number;
};
export type ObservationDetail = Observation & {
  response_text: string | null;
  raw_target_mentioned: boolean;
  raw_mention_count: number;
  raw_citation_count: number;
  mentions: {
    mention_id: string;
    brand_id: string;
    name: string;
    mention_rank: number;
    mention_context: string;
    sentiment: string;
  }[];
  citations: {
    citation_id: string;
    source_id: string;
    citation_rank: number;
    citation_context: string;
    title: string | null;
    url: string;
    domain: string;
  }[];
};
export type Action = {
  action_id: string;
  recommendation_id: string;
  title: string;
  target_url: string | null;
  status: Status;
  applied_at: string | null;
  created_at: string;
  updated_at: string;
};
export type ActionEvent = {
  event_id: string;
  event_type: string;
  from_status: string | null;
  to_status: string | null;
  occurred_at: string;
  measurement_analysis_id: string | null;
};
export type ActionDetail = Action & {
  recommendation: Recommendation;
  events: ActionEvent[];
  finding: string;
  topic_id: string;
  topic_label: string;
};
export type ActionInput = { recommendation_id: string; title: string; target_url?: string | null };
export type ActionPatch = {
  title?: string;
  target_url?: string | null;
  status?: Status;
  applied_at?: string | null;
};
