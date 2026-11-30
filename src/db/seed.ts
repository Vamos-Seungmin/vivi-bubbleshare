import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { PoolClient } from 'pg';
import { transaction } from './transaction';

type Raw = Record<string, unknown>;
type SourceFile = 'brands' | 'questions' | 'observations' | 'mentions' | 'sources' | 'citations';
async function readSource(name: SourceFile): Promise<Raw[]> {
  return JSON.parse(await readFile(resolve('VIVI_MVP_Sample_Dataset', name + '.json'), 'utf8'));
}

// Names are compile-time table/column constants, all source values use a bound JSON parameter.
async function importRows(
  client: PoolClient,
  table: SourceFile | 'topics',
  key: string,
  rows: Raw[],
  immutable: boolean
) {
  const existing = `jsonb_populate_recordset(null::${table}, $1::jsonb)`;
  if (immutable) {
    const { rows: conflicts } = await client.query(
      `select s.${key} as id from ${existing} s join ${table} t using(${key}) where to_jsonb(s)<>to_jsonb(t) limit 1`,
      [JSON.stringify(rows)]
    );
    if (conflicts.length) throw new Error(`원본 ID 충돌: ${table} ${conflicts[0].id}`);
  }
  await client.query(`insert into ${table} select * from ${existing} on conflict (${key}) do nothing`, [
    JSON.stringify(rows),
  ]);
}

export async function seedSource() {
  const [brands, questions, observations, mentions, sources, citations] = await Promise.all([
    readSource('brands'),
    readSource('questions'),
    readSource('observations'),
    readSource('mentions'),
    readSource('sources'),
    readSource('citations'),
  ]);
  const topicRows = new Map(
    questions.map((q) => [q.topic_id, { topic_id: q.topic_id, label: q.topic_label }])
  );
  const snapshots = new Map(
    questions.map((q) => [
      q.question_id,
      {
        topic_id: q.topic_id,
        topic_label: q.topic_label,
        query: q.query,
        language: q.language,
        country: q.country,
      },
    ])
  );
  await transaction(async (client) => {
    await client.query("select pg_advisory_xact_lock(hashtext('vivi:seed'))");
    await importRows(client, 'brands', 'brand_id', brands, false);
    await importRows(client, 'topics', 'topic_id', [...topicRows.values()], false);
    await importRows(client, 'questions', 'question_id', questions, false);
    await importRows(
      client,
      'observations',
      'observation_id',
      observations.map((o) => ({ ...o, question_snapshot: snapshots.get(o.question_id) })),
      true
    );
    await importRows(client, 'sources', 'source_id', sources, true);
    await importRows(client, 'mentions', 'mention_id', mentions, true);
    await importRows(client, 'citations', 'citation_id', citations, true);
  });
  return [...topicRows.keys()].map(String);
}
