import { pool } from '../db/client';
import { transaction } from '../db/transaction';
import { getRecommendation } from './analysis';
import { DomainError } from './errors';
import type { Action, ActionDetail, ActionEvent, ActionInput, ActionPatch, Status } from './types';

type StoredAction = Omit<Action, 'applied_at' | 'created_at' | 'updated_at'> & {
  applied_at: Date | null;
  created_at: Date;
  updated_at: Date;
};
function asAction(row: StoredAction): Action {
  return {
    ...row,
    applied_at: row.applied_at?.toISOString() ?? null,
    created_at: row.created_at.toISOString(),
    updated_at: row.updated_at.toISOString(),
  };
}
export async function listActions(status?: string): Promise<Action[]> {
  const { rows } = await pool.query<StoredAction>(
    'select * from actions where ($1::text is null or status=$1) order by created_at desc,action_id',
    [status ?? null]
  );
  return rows.map(asAction);
}
export async function getAction(id: string): Promise<ActionDetail> {
  // A single transaction snapshot keeps the action summary and its history consistent under concurrent updates.
  return transaction(async (client) => {
    await client.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
    const result = await client.query<StoredAction>('select * from actions where action_id=$1', [id]);
    if (!result.rowCount) throw new DomainError(404, 'NOT_FOUND', '작업을 찾을 수 없습니다.');
    const action = asAction(result.rows[0]);
    const recommendation = await getRecommendation(action.recommendation_id, client);
    const history = await client.query<Omit<ActionEvent, 'occurred_at'> & { occurred_at: Date }>(
      `
      select event_id,event_type,from_status,to_status,occurred_at,measurement_analysis_id
      from action_events where action_id=$1 order by occurred_at,event_id`,
      [id]
    );
    const context = await client.query<{ topic_id: string; topic_label: string; finding: string }>(
      `
      select a.topic_id,a.snapshot->'scope'->>'topic_label' as topic_label,i.finding
      from insights i join topic_analyses a using(analysis_id) where i.insight_id=$1`,
      [recommendation.insight_id]
    );
    return {
      ...action,
      recommendation,
      ...context.rows[0],
      events: history.rows.map((x) => ({ ...x, occurred_at: x.occurred_at.toISOString() })),
    };
  });
}

export async function createAction(input: ActionInput): Promise<{ created: boolean; action: Action }> {
  return transaction(async (client) => {
    await getRecommendation(input.recommendation_id, client);
    const result = await client.query<StoredAction>(
      `insert into actions (recommendation_id,title,target_url)
      values($1,$2,$3) on conflict(recommendation_id) do nothing returning *`,
      [input.recommendation_id, input.title.trim(), input.target_url ?? null]
    );
    if (!result.rowCount) {
      const prior = await client.query<StoredAction>('select * from actions where recommendation_id=$1', [
        input.recommendation_id,
      ]);
      return { created: false, action: asAction(prior.rows[0]) };
    }
    const action = asAction(result.rows[0]);
    await client.query(
      "insert into action_events (action_id,event_type,to_status) values($1,'created','todo')",
      [action.action_id]
    );
    return { created: true, action };
  });
}
export async function updateAction(id: string, patch: ActionPatch): Promise<Action> {
  return transaction(async (client) => {
    const result = await client.query<StoredAction>('select * from actions where action_id=$1 for update', [
      id,
    ]);
    if (!result.rowCount) throw new DomainError(404, 'NOT_FOUND', '작업을 찾을 수 없습니다.');
    const prior = asAction(result.rows[0]);
    const status: Status = patch.status ?? prior.status;
    if (prior.status === 'applied' && status !== 'applied')
      throw new DomainError(409, 'ACTION_ALREADY_APPLIED', '적용 완료 이력이 있는 작업입니다.');
    const applied = patch.applied_at ? new Date(patch.applied_at).toISOString() : prior.applied_at;
    if (status === 'applied' && !applied)
      throw new DomainError(400, 'APPLIED_AT_REQUIRED', '실제 적용 시각을 입력해 주세요.');
    if (prior.status === 'applied' && prior.applied_at !== applied)
      throw new DomainError(409, 'ACTION_ALREADY_APPLIED', '이미 확정된 적용 시각이 있습니다.');
    const title = patch.title?.trim() ?? prior.title;
    const url = patch.target_url === undefined ? prior.target_url : patch.target_url;
    if (
      title === prior.title &&
      status === prior.status &&
      url === prior.target_url &&
      applied === prior.applied_at
    )
      return prior;
    const changed = await client.query<StoredAction>(
      `update actions set title=$2,target_url=$3,status=$4,applied_at=$5,
      updated_at=clock_timestamp() where action_id=$1 returning *`,
      [id, title, url, status, applied]
    );
    if (status !== prior.status)
      await client.query(
        `insert into action_events (action_id,event_type,from_status,to_status)
      values ($1,'status_changed',$2,$3)`,
        [id, prior.status, status]
      );
    return asAction(changed.rows[0]);
  });
}
