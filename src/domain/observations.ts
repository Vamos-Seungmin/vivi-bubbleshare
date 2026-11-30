import { pool } from '../db/client';
import type { Observation, ObservationDetail, ObservationFilter } from './types';
import { DomainError } from './errors';

const selectFields = `
  observation_id,question_id,topic_id,topic_label,query,channel,source_snapshot_id,
  to_char(collected_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS"Z"') as collected_at,
  collection_status,response_language,included,exclusion_reason,signals,selected_observation_id,
  mentioned,actual_mention_count AS mention_count,actual_citation_count AS citation_count`;

export async function listObservations(filter: ObservationFilter = {}): Promise<Observation[]> {
  const where: string[] = [];
  const args: unknown[] = [];
  function add(expression: string, value: unknown) {
    args.push(value);
    where.push(expression.replaceAll('?', '$' + args.length));
  }
  if (filter.current_round) add('source_snapshot_id=?', filter.current_round);
  if (filter.topic_id) add('topic_id=?', filter.topic_id);
  if (filter.channel && filter.channel !== 'all') add('channel=?', filter.channel);
  if (filter.question_id) add('question_id=?', filter.question_id);
  if (filter.included !== undefined) add('included=?', filter.included);
  if (filter.exclusion_reason) add('exclusion_reason=?', filter.exclusion_reason);
  if (filter.collection_status) add('collection_status=?', filter.collection_status);
  if (filter.signal) add('?=any(signals)', filter.signal);
  if (filter.search?.trim())
    add(
      "position(lower(?) in lower(concat_ws(' ',observation_id,question_id,query,response_text)))>0",
      filter.search.trim()
    );
  const result = await pool.query<Observation>(
    `select ${selectFields} from v_observation_quality ${where.length ? 'where ' + where.join(' AND ') : ''} order by collected_at desc,observation_id`,
    args
  );
  return result.rows;
}

export async function getObservation(id: string): Promise<ObservationDetail> {
  const { rows } = await pool.query(
    `select ${selectFields},response_text,target_mentioned as raw_target_mentioned,
    mention_count as raw_mention_count,citation_count as raw_citation_count from v_observation_quality where observation_id=$1`,
    [id]
  );
  if (!rows.length) throw new DomainError(404, 'NOT_FOUND', '수집 기록을 찾을 수 없습니다.');
  const [mentions, citations] = await Promise.all([
    pool.query(
      'select m.mention_id,m.brand_id,b.name,m.mention_rank,m.mention_context,m.sentiment from mentions m join brands b using(brand_id) where m.observation_id=$1 order by mention_rank,mention_id',
      [id]
    ),
    pool.query(
      'select c.citation_id,c.source_id,c.citation_rank,c.citation_context,s.title,s.domain,s.url from citations c join sources s using(source_id) where c.observation_id=$1 order by citation_rank,citation_id',
      [id]
    ),
  ]);
  return { ...rows[0], mentions: mentions.rows, citations: citations.rows } as ObservationDetail;
}
