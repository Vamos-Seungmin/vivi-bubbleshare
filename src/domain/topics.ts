import { createHash } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import { pool } from '../db/client';
import { DomainError } from './errors';
import type { Channel, Counts, Scope, TopicSummary, TopicDetail } from './types';

export type Connection = Pool | PoolClient;
export const channels: Channel[] = ['ChatGPT', 'Gemini', 'Perplexity'];
export type Resolved = {
  brand: string;
  brandName: string;
  current: string;
  baseline: string | null;
  channel: string | null;
  asOf: string;
  baselineAsOf: string | null;
};
type Attempt = {
  observation_id: string;
  question_id: string;
  query: string;
  language: string;
  country: string;
  topic_id: string;
  channel: string;
  source_snapshot_id: string;
  included: boolean;
  mentioned: boolean;
  first_citation: string | null;
  signals: string[];
  exclusion_reason: string | null;
  selected_observation_id: string | null;
};
export type Group = { topic_id: string; label: string; rows: Attempt[] };
export type Pair = { before: Attempt; after: Attempt };
export async function resolveScope(conn: Connection, scope: Scope): Promise<Resolved> {
  const brand = scope.target_brand_id ?? 'BR001';
  const [brands, rounds] = await Promise.all([
    conn.query<{ name: string }>('select name from brands where brand_id=$1', [brand]),
    conn.query<{ round: string; as_of: Date }>(
      'select source_snapshot_id as round, max(collected_at) as as_of from observations group by 1 order by max(collected_at),1'
    ),
  ]);
  if (!brands.rowCount) throw new DomainError(404, 'NOT_FOUND', '대상 브랜드를 찾을 수 없습니다.');
  const ordered = rounds.rows;
  const current = scope.current_round ?? ordered.at(-1)?.round;
  const idx = ordered.findIndex((r) => r.round === current);
  if (!current || idx < 0) throw new DomainError(404, 'NOT_FOUND', '현재 수집 회차를 찾을 수 없습니다.');
  const baseline =
    scope.baseline_round === undefined ? (ordered[idx - 1]?.round ?? null) : scope.baseline_round;
  const bidx = baseline ? ordered.findIndex((r) => r.round === baseline) : -1;
  if (baseline && bidx < 0) throw new DomainError(404, 'NOT_FOUND', '기준 수집 회차를 찾을 수 없습니다.');
  if (bidx >= idx) throw new DomainError(400, 'INVALID_BASELINE', '기준 회차는 현재 회차보다 앞서야 합니다.');
  const channel = scope.channel && scope.channel !== 'all' ? scope.channel : null;
  return {
    brand,
    brandName: brands.rows[0].name,
    current,
    baseline,
    channel,
    asOf: ordered[idx].as_of.toISOString(),
    baselineAsOf: ordered[bidx]?.as_of.toISOString() ?? null,
  };
}

export async function loadTopics(conn: Connection, s: Resolved, id?: string): Promise<Group[]> {
  // Historical membership comes from the question at collection time, including archived or moved questions.
  const [topics, attempts] = await Promise.all([
    conn.query<{ topic_id: string; label: string }>(
      `select topic_id,label from topics where ($1::text is null and archived_at is null) or topic_id=$1 order by topic_id`,
      [id ?? null]
    ),
    conn.query<Attempt>(
      `select v.observation_id,v.question_id,v.query,
      v.question_snapshot->>'language' as language,v.question_snapshot->>'country' as country,
      v.topic_id,v.channel,v.source_snapshot_id,v.included,$1=any(v.brand_ids) as mentioned,
      v.signals,v.exclusion_reason,v.selected_observation_id,
      (select c.citation_id from citations c where c.observation_id=v.observation_id order by c.citation_rank,c.citation_id limit 1) as first_citation
      from v_observation_quality v where source_snapshot_id=any($2::text[]) and ($3::text is null or topic_id=$3)
      order by question_id,channel,source_snapshot_id,observation_id`,
      [s.brand, [s.current, s.baseline].filter(Boolean), id ?? null]
    ),
  ]);
  const map = new Map<string, Group>(topics.rows.map((t) => [t.topic_id, { ...t, rows: [] }]));
  for (const row of attempts.rows) map.get(row.topic_id)?.rows.push(row);
  if (id && !map.has(id)) throw new DomainError(404, 'NOT_FOUND', '주제를 찾을 수 없습니다.');
  return [...map.values()];
}

function pairKey(row: Attempt) {
  return JSON.stringify([row.question_id, row.channel, row.query, row.language, row.country]);
}

export function scopeMetrics(group: Group, s: Resolved) {
  const rows = group.rows.filter((x) => !s.channel || s.channel === x.channel);
  const eligible = rows.filter((x) => x.included);
  const current = eligible.filter((x) => x.source_snapshot_id === s.current);
  const previous = new Map(
    eligible.filter((x) => x.source_snapshot_id === s.baseline).map((x) => [pairKey(x), x])
  );
  const pairs: Pair[] = [];
  for (const after of current) {
    const before = previous.get(pairKey(after));
    if (before) pairs.push({ before, after });
  }
  const counts = (list: Attempt[]): Counts => ({
    mentioned: list.filter((x) => x.mentioned).length,
    eligible: list.length,
  });
  const now = counts(s.baseline ? pairs.map((p) => p.after) : current);
  const before = s.baseline ? counts(pairs.map((p) => p.before)) : null;
  const delta =
    before && pairs.length
      ? Math.round((1000 * (now.mentioned - before.mentioned)) / pairs.length) / 10
      : null;
  const summary: TopicSummary = {
    topic_id: group.topic_id,
    label: group.label,
    channel: s.channel,
    current_round: s.current,
    baseline_round: s.baseline,
    current: now,
    baseline: before,
    pairs: pairs.length,
    delta_pp: delta,
  };
  return { rows, pairs, summary, totals: counts(current) };
}

export function evidenceKey(group: Group, s: Resolved) {
  const rows = group.rows.filter(
    (x) =>
      (!s.channel || s.channel === x.channel) &&
      (x.source_snapshot_id === s.current || x.source_snapshot_id === s.baseline)
  );
  // IDs resolve to immutable observations, mentions and citations in this imported dataset.
  return createHash('sha256')
    .update(
      JSON.stringify([
        'ko-v1',
        'draft-v1',
        group.topic_id,
        group.label,
        s.brand,
        s.brandName,
        s.current,
        s.baseline,
        s.channel,
        rows,
      ])
    )
    .digest('hex');
}

export async function listTopics(scope: Scope = {}): Promise<TopicSummary[]> {
  const s = await resolveScope(pool, scope);
  const groups = await loadTopics(pool, s);
  return groups
    .map((g) => scopeMetrics(g, s).summary)
    .sort(
      (a, b) => (a.delta_pp ?? Infinity) - (b.delta_pp ?? Infinity) || a.label.localeCompare(b.label, 'ko')
    );
}

export function detailMetrics(group: Group, s: Resolved) {
  const data = scopeMetrics(group, s);
  const by_channel = channels.map((channel) => scopeMetrics(group, { ...s, channel }).summary);
  const comparisons: TopicDetail['comparisons'] = data.pairs.map(({ before, after }) => ({
    question_id: after.question_id,
    query: after.query,
    channel: after.channel,
    baseline_observation_id: before.observation_id,
    current_observation_id: after.observation_id,
  }));
  return { ...data, by_channel, comparisons };
}
