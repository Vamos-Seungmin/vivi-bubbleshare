import { sql } from 'drizzle-orm';
import {
  pgTable,
  text,
  integer,
  smallint,
  boolean,
  timestamp,
  jsonb,
  uuid,
  unique,
  check,
  index,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';

const instant = (name: string) => timestamp(name, { withTimezone: true, mode: 'string' });
const id = (name: string) => uuid(name).defaultRandom().primaryKey();
const created = () => instant('created_at').notNull().defaultNow();

export const brands = pgTable('brands', {
  brand_id: text().primaryKey(),
  name: text().notNull(),
  role: text().notNull(),
  domain: text().notNull(),
  description: text(),
  archived_at: instant('archived_at'),
});
export const topics = pgTable('topics', {
  topic_id: text().primaryKey(),
  label: text().notNull(),
  description: text(),
  archived_at: instant('archived_at'),
});
export const questions = pgTable('questions', {
  question_id: text().primaryKey(),
  topic_id: text()
    .notNull()
    .references(() => topics.topic_id),
  query: text().notNull(),
  search_intent: text().notNull(),
  importance_score: smallint().notNull(),
  estimated_monthly_interest: integer().notNull(),
  language: text().notNull(),
  country: text().notNull(),
  archived_at: instant('archived_at'),
});
export const observations = pgTable(
  'observations',
  {
    observation_id: text().primaryKey(),
    question_id: text()
      .notNull()
      .references(() => questions.question_id),
    channel: text().notNull(),
    collected_at: instant('collected_at').notNull(),
    response_text: text(),
    collection_status: text().notNull(),
    target_mentioned: boolean().notNull(),
    mention_count: integer().notNull(),
    citation_count: integer().notNull(),
    response_language: text().notNull(),
    source_snapshot_id: text().notNull(),
    quality_flag: text(),
    question_snapshot: jsonb().notNull(),
  },
  (t) => [index('observation_series').on(t.question_id, t.channel, t.source_snapshot_id)]
);
export const mentions = pgTable(
  'mentions',
  {
    mention_id: text().primaryKey(),
    observation_id: text()
      .notNull()
      .references(() => observations.observation_id),
    brand_id: text()
      .notNull()
      .references(() => brands.brand_id),
    mention_rank: integer().notNull(),
    mention_context: text().notNull(),
    sentiment: text().notNull(),
  },
  (t) => [index('mention_observation').on(t.observation_id)]
);
export const sources = pgTable('sources', {
  source_id: text().primaryKey(),
  domain: text().notNull(),
  url: text().notNull(),
  source_type: text().notNull(),
  title: text(),
  is_brand_owned: boolean().notNull(),
  brand_id: text().references(() => brands.brand_id),
});
export const citations = pgTable(
  'citations',
  {
    citation_id: text().primaryKey(),
    observation_id: text()
      .notNull()
      .references(() => observations.observation_id),
    source_id: text()
      .notNull()
      .references(() => sources.source_id),
    citation_rank: integer().notNull(),
    citation_context: text().notNull(),
  },
  (t) => [index('citation_observation').on(t.observation_id)]
);
export const topicAnalyses = pgTable(
  'topic_analyses',
  {
    analysis_id: id('analysis_id'),
    topic_id: text()
      .notNull()
      .references(() => topics.topic_id),
    target_brand_id: text()
      .notNull()
      .references(() => brands.brand_id),
    as_of_at: instant('as_of_at').notNull(),
    baseline_analysis_id: uuid().references((): AnyPgColumn => topicAnalyses.analysis_id),
    snapshot: jsonb().notNull(),
    created_at: created(),
  },
  (t) => [index('analysis_scope').on(t.topic_id, t.target_brand_id, t.as_of_at)]
);
export const insights = pgTable('insights', {
  insight_id: id('insight_id'),
  analysis_id: uuid()
    .notNull()
    .references(() => topicAnalyses.analysis_id),
  finding: text().notNull(),
  cause_hypothesis: text(),
  evidence_refs: jsonb().notNull(),
  created_at: created(),
});
export const recommendedActions = pgTable(
  'recommended_actions',
  {
    recommendation_id: id('recommendation_id'),
    insight_id: uuid()
      .notNull()
      .references(() => insights.insight_id),
    option_no: smallint().notNull(),
    title: text().notNull(),
    rationale: text().notNull(),
    expected_output: text().notNull(),
    evidence_refs: jsonb().notNull(),
    steps: jsonb().notNull(),
    created_at: created(),
  },
  (t) => [
    unique('recommendation_option').on(t.insight_id, t.option_no),
    check('option_range', sql`${t.option_no} between 1 and 3`),
  ]
);
export const actions = pgTable(
  'actions',
  {
    action_id: id('action_id'),
    recommendation_id: uuid()
      .notNull()
      .unique()
      .references(() => recommendedActions.recommendation_id),
    title: text().notNull(),
    target_url: text(),
    status: text({ enum: ['todo', 'in_progress', 'applied'] })
      .notNull()
      .default('todo'),
    applied_at: instant('applied_at'),
    created_at: created(),
    updated_at: instant('updated_at').notNull().defaultNow(),
  },
  (t) => [
    check('valid_work_status', sql`${t.status} in ('todo','in_progress','applied')`),
    check('valid_work_date', sql`(${t.status}='applied')=(${t.applied_at} is not null)`),
  ]
);
export const actionEvents = pgTable(
  'action_events',
  {
    event_id: id('event_id'),
    action_id: uuid()
      .notNull()
      .references(() => actions.action_id),
    event_type: text().notNull(),
    from_status: text(),
    to_status: text(),
    occurred_at: instant('occurred_at').notNull().defaultNow(),
    measurement_analysis_id: uuid().references(() => topicAnalyses.analysis_id),
  },
  (t) => [
    unique('measurement_once').on(t.action_id, t.measurement_analysis_id),
    check(
      'valid_measurement_event',
      sql`(${t.event_type}='remeasured')=(${t.measurement_analysis_id} is not null)`
    ),
  ]
);
