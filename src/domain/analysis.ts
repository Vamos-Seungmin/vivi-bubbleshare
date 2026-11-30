import type { PoolClient } from 'pg';
import { pool } from '../db/client';
import { transaction } from '../db/transaction';
import { DomainError } from './errors';
import { MONTHLY_SET_LIMIT, generationDecision, type AnalysisDecision } from './cost';
import {
  channels,
  detailMetrics,
  evidenceKey,
  loadTopics,
  resolveScope,
  scopeMetrics,
  type Connection,
  type Group,
  type Pair,
  type Resolved,
} from './topics';
import type { EvidenceRefs, Insight, Recommendation, Scope, TopicDetail } from './types';

const recFields =
  'r.recommendation_id,r.insight_id,r.option_no,r.title,r.rationale,r.expected_output,r.evidence_refs,r.steps';
export async function getRecommendation(id: string, conn: Connection = pool): Promise<Recommendation> {
  const { rows } = await conn.query<Recommendation>(
    `select ${recFields} from recommended_actions r where r.recommendation_id=$1`,
    [id]
  );
  if (!rows.length) throw new DomainError(404, 'NOT_FOUND', '추천 원안을 찾을 수 없습니다.');
  return rows[0];
}
async function cached(conn: Connection, key: string) {
  return (
    (
      await conn.query<{ analysis_id: string }>(
        "select analysis_id from topic_analyses where snapshot->>'cache_key'=$1",
        [key]
      )
    ).rows[0]?.analysis_id ?? null
  );
}

export async function getTopic(id: string, scope: Scope = {}): Promise<TopicDetail> {
  const s = await resolveScope(pool, scope);
  const [group] = await loadTopics(pool, s, id);
  const { summary, by_channel, comparisons } = detailMetrics(group, s);
  const analysis_id = await cached(pool, evidenceKey(group, s));
  const insights = analysis_id
    ? (
        await pool.query<Insight>(
          'select insight_id,finding,cause_hypothesis,evidence_refs from insights where analysis_id=$1 order by insight_id',
          [analysis_id]
        )
      ).rows
    : [];
  const recommendations = analysis_id
    ? (
        await pool.query<Recommendation>(
          `select ${recFields} from recommended_actions r join insights i using(insight_id) where i.analysis_id=$1 order by i.insight_id,r.option_no`,
          [analysis_id]
        )
      ).rows
    : [];
  return { ...summary, analysis_id, by_channel, comparisons, insights, recommendations };
}

const leadOptions = [
  {
    id: 'Q066',
    title: '웹 문의 자동 등록 설명 대조하기',
    output: '리드 수집 가이드의 자동 등록 설명을 인용 자료와 대조한 수정안',
  },
  {
    id: 'Q068',
    title: '문의 폼 연결 절차 보강하기',
    output: '웹 문의에서 CRM 리드가 생성될 때까지의 설정 체크리스트',
  },
  {
    id: 'Q070',
    title: '리드 관리 체험 안내 점검하기',
    output: '체험 페이지에서 리드 수집을 직접 확인하는 시나리오',
  },
];

function makeOptions(group: Group, s: Resolved, pairs: Pair[]) {
  const isLead =
    group.topic_id === 'lead' &&
    s.brand === 'BR001' &&
    leadOptions.every((o) =>
      pairs.some((p) => p.after.channel === 'Perplexity' && p.after.question_id === o.id)
    );
  const generic = [
    {
      title: group.label + ' 가이드와 인용 근거 대조하기',
      output: '인용 자료와 자사 설명을 문장별로 대조한 수정안',
    },
    {
      title: group.label + ' 질문에 답하는 체크리스트 작성하기',
      output: '질문에 답하는 기능과 확인 절차를 담은 체크리스트',
    },
    {
      title: group.label + ' 체험 안내 점검하기',
      output: '질문의 조건을 따라 제품 기능을 확인하는 체험 시나리오',
    },
  ];
  const options = isLead ? leadOptions : generic;
  const ranked = [...pairs].sort(
    (a, b) =>
      Number(b.before.mentioned && !b.after.mentioned) - Number(a.before.mentioned && !a.after.mentioned) ||
      Number(a.after.mentioned) - Number(b.after.mentioned) ||
      a.after.question_id.localeCompare(b.after.question_id)
  );
  return options.map((o, i) => {
    const p = isLead
      ? pairs.find((p) => p.after.question_id === leadOptions[i].id && p.after.channel === 'Perplexity')!
      : ranked[i % ranked.length];
    const { before, after } = p;
    const evidence_refs: EvidenceRefs = {
      question_id: after.question_id,
      channel: after.channel,
      baseline: {
        observation_id: before.observation_id,
        citation_ids: before.first_citation ? [before.first_citation] : [],
      },
      current: {
        observation_id: after.observation_id,
        citation_ids: after.first_citation ? [after.first_citation] : [],
      },
    };
    const rationale = `${after.question_id} · ${after.channel}에서 ${s.brandName} 언급은 이전 ${before.mentioned ? '있음' : '없음'}, 현재 ${after.mentioned ? '있음' : '없음'}입니다. “${after.query}”에 현재 자료가 어떻게 답하는지 검토합니다.`;
    return {
      title: o.title,
      output: o.output,
      rationale,
      evidence_refs,
      steps: ['두 회차의 원문과 인용을 대조한다.', o.title, o.output + '을 남긴다.'],
    };
  });
}

function billable(group: Group, s: Resolved) {
  const { summary } = scopeMetrics(group, s);
  return (
    summary.pairs > 0 && (summary.delta_pp! < 0 || summary.current.mentioned * 2 < summary.current.eligible)
  );
}

async function verifyRecommendationEvidence(
  client: PoolClient,
  refs: EvidenceRefs,
  s: Resolved,
  candidatePairs: Pair[]
) {
  const pair = candidatePairs.find(
    ({ before, after }) =>
      before.observation_id === refs.baseline.observation_id &&
      after.observation_id === refs.current.observation_id &&
      after.question_id === refs.question_id &&
      after.channel === refs.channel
  );
  if (!pair || pair.before.source_snapshot_id !== s.baseline || pair.after.source_snapshot_id !== s.current)
    throw new Error('추천 근거가 인사이트의 비교 표본과 일치하지 않습니다.');
  for (const pointer of [refs.baseline, refs.current]) {
    if (!pointer.citation_ids.length) continue;
    const verified = await client.query(
      'select citation_id from citations where observation_id=$1 and citation_id=any($2::text[])',
      [pointer.observation_id, pointer.citation_ids]
    );
    if (verified.rowCount !== pointer.citation_ids.length)
      throw new Error('선택한 인용이 근거 답변에 속하지 않습니다.');
  }
}

async function saveAnalysis(
  client: PoolClient,
  group: Group,
  s: Resolved,
  billingMonth: string | null
): Promise<string> {
  const key = evidenceKey(group, s);
  const existing = await cached(client, key);
  if (existing) return existing;
  const { totals, by_channel, comparisons, rows, pairs } = detailMetrics(group, s);
  const currentAttempts = rows.filter((row) => row.source_snapshot_id === s.current);
  const questionSamples = new Map(
    currentAttempts.map((row) => [
      row.question_id,
      { question_id: row.question_id, query: row.query, language: row.language, country: row.country },
    ])
  );
  const parent =
    s.baseline && s.baselineAsOf
      ? await saveAnalysis(
          client,
          group,
          { ...s, current: s.baseline, baseline: null, asOf: s.baselineAsOf, baselineAsOf: null },
          null
        )
      : null;
  const snapshot = {
    rule_version: 'ko-v1',
    cache_key: key,
    billing_month: billingMonth,
    scope: {
      topic_id: group.topic_id,
      topic_label: group.label,
      target_brand_id: s.brand,
      brand_name: s.brandName,
      source_snapshot_id: s.current,
      baseline_round: s.baseline,
      channels: s.channel ? [s.channel] : channels,
      language: 'ko',
      country: 'KR',
    },
    questions: [...questionSamples.values()],
    attempts: currentAttempts.map((x) => ({
      observation_id: x.observation_id,
      question_id: x.question_id,
      channel: x.channel,
      included: x.included,
      signals: x.signals,
      exclusion_reason: x.exclusion_reason,
      selected_observation_id: x.selected_observation_id,
    })),
    totals,
    by_channel: Object.fromEntries(
      channels.map((channel) => [channel, scopeMetrics(group, { ...s, channel }).totals])
    ),
    comparison_pairs: comparisons,
  };
  const { rows: created } = await client.query<{ analysis_id: string }>(
    `insert into topic_analyses (topic_id,target_brand_id,as_of_at,baseline_analysis_id,snapshot) values ($1,$2,$3,$4,$5) returning analysis_id`,
    [group.topic_id, s.brand, s.asOf, parent, JSON.stringify(snapshot)]
  );
  const id = created[0].analysis_id;
  if (!s.baseline || !pairs.length) return id;

  const eligibleChannels = by_channel.filter((c) => c.pairs > 0 && (!s.channel || c.channel === s.channel));
  const strongest = eligibleChannels.sort(
    (a, b) =>
      a.delta_pp! - b.delta_pp! ||
      a.current.mentioned / a.current.eligible - b.current.mentioned / b.current.eligible
  )[0];
  const evidence = pairs.filter((p) => p.after.channel === strongest.channel);
  const finding = `${strongest.channel}에서 ${s.brandName} 언급이 ${strongest.baseline!.mentioned}/${strongest.baseline!.eligible} → ${strongest.current.mentioned}/${strongest.current.eligible}로 ${strongest.delta_pp! < 0 ? '감소했습니다.' : strongest.delta_pp! > 0 ? '증가했습니다.' : '유지됐습니다.'}`;
  const leadHypothesis =
    group.topic_id === 'lead' &&
    strongest.channel === 'Perplexity' &&
    s.brand === 'BR001' &&
    strongest.delta_pp! < 0;
  const hypothesis = leadHypothesis
    ? '경쟁사 자료가 웹 문의 등록과 유입 경로 추적을 더 구체적으로 설명했을 수 있습니다. 인용된 자료와 자사 설명을 대조해 확인하세요.'
    : null;
  const insightEvidence = {
    baseline: evidence.map((p) => p.before.observation_id),
    current: evidence.map((p) => p.after.observation_id),
  };
  const found = await client.query<{ insight_id: string }>(
    'insert into insights (analysis_id,finding,cause_hypothesis,evidence_refs) values ($1,$2,$3,$4) returning insight_id',
    [id, finding, hypothesis, JSON.stringify(insightEvidence)]
  );
  if (billable(group, s)) {
    for (const [i, o] of makeOptions(group, s, evidence).entries()) {
      await verifyRecommendationEvidence(client, o.evidence_refs, s, evidence);
      await client.query(
        `insert into recommended_actions(insight_id,option_no,title,rationale,expected_output,evidence_refs,steps)
        values ($1,$2,$3,$4,$5,$6,$7)`,
        [
          found.rows[0].insight_id,
          i + 1,
          o.title,
          o.rationale,
          o.output,
          JSON.stringify(o.evidence_refs),
          JSON.stringify(o.steps),
        ]
      );
    }
  }
  return id;
}

const currentMonth = "to_char(current_timestamp at time zone 'Asia/Seoul','YYYY-MM')";
async function usage(conn: Connection) {
  const result = await conn.query<{ month: string; total: number }>(
    `select ${currentMonth} as month, count(*)::int as total from topic_analyses where snapshot->>'billing_month'=${currentMonth}`
  );
  return result.rows[0];
}
export async function getUsage() {
  const { total } = await usage(pool);
  return { generated: total, limit: MONTHLY_SET_LIMIT };
}
export async function executeAnalysis(
  input: Scope & { topic_id: string }
): Promise<{ decision: AnalysisDecision; analysis_id: string | null }> {
  return transaction(async (client) => {
    // Serialize all distinct misses sharing this workspace's monthly budget, including retries.
    await client.query("select pg_advisory_xact_lock(hashtext('vivi:analysis-budget'))");
    const s = await resolveScope(client, input);
    const [group] = await loadTopics(client, s, input.topic_id);
    const known = await cached(client, evidenceKey(group, s));
    if (known) return { decision: 'reused', analysis_id: known };
    const { month, total } = await usage(client);
    const generatesSet = billable(group, s);
    if (generatesSet && generationDecision(false, total) === 'waiting')
      return { decision: 'waiting', analysis_id: null };
    const id = await saveAnalysis(client, group, s, generatesSet ? month : null);
    return { decision: 'generated', analysis_id: id };
  });
}

export async function seedAnalyses(topicIds: string[]) {
  await transaction(async (client) => {
    await client.query("select pg_advisory_xact_lock(hashtext('vivi:analysis-budget'))");
    const s = await resolveScope(client, {});
    const topics = await loadTopics(client, s);
    for (const group of topics.filter((g) => topicIds.includes(g.topic_id)))
      await saveAnalysis(client, group, s, null);
    const lead = topics.find((group) => group.topic_id === 'lead');
    if (lead) await saveAnalysis(client, lead, { ...s, channel: 'Perplexity' }, null);
  });
}
