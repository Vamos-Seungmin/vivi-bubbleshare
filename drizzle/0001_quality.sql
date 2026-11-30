-- Aggregate both child tables before joining them to preserve one row per attempt.
CREATE VIEW v_observation_quality AS
WITH mention_totals AS (
  SELECT observation_id, count(*)::int AS actual_mention_count,
         bool_or(brand_id = 'BR001') AS mentioned,
         array_agg(DISTINCT brand_id) AS brand_ids
  FROM mentions GROUP BY observation_id
), citation_totals AS (
  SELECT c.observation_id, count(*)::int AS actual_citation_count,
         bool_or(nullif(trim(s.title), '') IS NULL OR (s.is_brand_owned AND s.brand_id IS NULL)) AS missing_metadata
  FROM citations c JOIN sources s USING (source_id) GROUP BY c.observation_id
), checked AS (
  SELECT o.*, o.question_snapshot->>'topic_id' AS topic_id, o.question_snapshot->>'topic_label' AS topic_label,
         o.question_snapshot->>'query' AS query, coalesce(m.mentioned, false) AS mentioned,
         coalesce(m.brand_ids, ARRAY[]::text[]) AS brand_ids,
         coalesce(m.actual_mention_count, 0) AS actual_mention_count,
         coalesce(c.actual_citation_count, 0) AS actual_citation_count,
         coalesce(c.missing_metadata, false) AS missing_metadata,
         CASE WHEN o.collection_status='failed' THEN 'failed'
              WHEN o.collection_status='partial' OR o.quality_flag='truncated' THEN 'partial'
              WHEN nullif(trim(o.response_text),'') IS NULL THEN 'empty'
              WHEN o.response_language IS DISTINCT FROM o.question_snapshot->>'language' THEN 'language_mismatch'
         END AS invalid_reason
  FROM observations o LEFT JOIN mention_totals m USING (observation_id)
  LEFT JOIN citation_totals c USING (observation_id)
), ranked AS (
  SELECT checked.*, count(*) OVER series AS attempt_count,
         first_value(CASE WHEN invalid_reason IS NULL THEN observation_id END) OVER (
           PARTITION BY question_id,channel,source_snapshot_id
           ORDER BY (invalid_reason IS NULL) DESC,collected_at DESC,observation_id DESC
         ) AS selected_observation_id
  FROM checked WINDOW series AS (PARTITION BY question_id,channel,source_snapshot_id)
)
SELECT ranked.*,
       observation_id IS NOT DISTINCT FROM selected_observation_id AS included,
       coalesce(invalid_reason,CASE WHEN observation_id<>selected_observation_id THEN 'superseded_retry' END) AS exclusion_reason,
       array_remove(ARRAY[
         CASE WHEN collection_status='failed' THEN 'failed' END,
         CASE WHEN collection_status='partial' OR quality_flag='truncated' THEN 'partial' END,
         CASE WHEN nullif(trim(response_text),'') IS NULL THEN 'empty' END,
         CASE WHEN response_language IS DISTINCT FROM question_snapshot->>'language' THEN 'language_mismatch' END,
         CASE WHEN attempt_count>1 THEN 'retry' END,
         CASE WHEN target_mentioned<>mentioned OR mention_count<>actual_mention_count
               OR citation_count<>actual_citation_count THEN 'summary_mismatch' END,
         CASE WHEN missing_metadata THEN 'source_metadata' END,
         CASE WHEN response_text ~ '[0-9]+\)[[:space:]]*$' THEN 'suspected_truncation' END
       ],NULL) AS signals,
       'ko-v1'::text AS rule_version
FROM ranked;
--> statement-breakpoint
-- A generated result is addressable by its immutable scope and evidence fingerprint.
CREATE UNIQUE INDEX analysis_cache_identity ON topic_analyses ((snapshot->>'cache_key'));
