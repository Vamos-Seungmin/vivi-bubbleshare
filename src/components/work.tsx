"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import type {
  Action,
  ActionDetail,
  Recommendation,
  TopicDetail,
  TopicSummary,
} from "../domain/types";
import {
  api,
  backPath,
  Empty,
  formatDate,
  href,
  PageTitle,
  Resource,
  states,
  statusLabel,
  useLocation,
  useResource,
  type ActionState,
} from "./shared";
import { ComparisonEvidence } from "./observations";
import { RecommendationCards } from "./topics";

function Evidence({
  rec,
  from,
  open = false,
}: {
  rec: Recommendation;
  from: string;
  open?: boolean;
}) {
  const ref = rec.evidence_refs;
  return (
    <details className="evidence" open={open || undefined}>
      <summary>
        답변 근거 · {ref.question_id} · {ref.channel}
      </summary>
      <div>
        <ComparisonEvidence
          before={ref.baseline}
          after={ref.current}
          from={from}
        />
      </div>
    </details>
  );
}

function RecOriginal({ r }: { r: Recommendation }) {
  return (
    <section className="card original">
      <span className="eyebrow">
        추천 원안 {String(r.option_no).padStart(2, "0")}
      </span>
      <h2>{r.title}</h2>
      <p>{r.rationale}</p>
      <div className="output">
        <small>작업 결과물</small>
        <strong>{r.expected_output}</strong>
      </div>
      {r.steps.length > 0 && (
        <>
          <h4>실행 단계</h4>
          <ol>
            {r.steps.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ol>
        </>
      )}
    </section>
  );
}

function TaskForm({
  rec,
  task,
  onSaved,
}: {
  rec: Recommendation;
  task?: Action;
  onSaved: (a: Action) => void;
}) {
  const [title, setTitle] = useState(task?.title || rec.title),
    [url, setUrl] = useState(task?.target_url || ""),
    [state, setState] = useState<ActionState>(task?.status || "todo");
  const dateInSeoul = (stamp: string) =>
    new Date(new Date(stamp).getTime() + 9 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);
  const [applied, setApplied] = useState(
    task?.applied_at ? dateInSeoul(task.applied_at) : "",
  );
  const [error, setError] = useState(""),
    [saving, setSaving] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (saving) return;
    if (!title.trim()) {
      setError("작업명을 입력해 주세요.");
      return;
    }
    if (url.trim()) {
      try {
        const parsed = new URL(url.trim());
        if (!["https:", "http:"].includes(parsed.protocol)) throw Error();
      } catch {
        setError(
          "대상 URL에는 http 또는 https로 시작하는 전체 주소를 입력해 주세요.",
        );
        return;
      }
    }
    if (task && state === "applied" && !applied) {
      setError("실제 변경을 적용한 날짜를 선택해 주세요.");
      return;
    }
    setSaving(true);
    setError("");
    const patch: Record<string, string | null> = {
      title: title.trim(),
      target_url: url.trim() || null,
    };
    if (task) {
      if (
        state !== task.status ||
        (state === "applied" &&
          applied !== (task.applied_at ? dateInSeoul(task.applied_at) : ""))
      ) {
        patch.status = state;
        if (state === "applied")
          patch.applied_at = new Date(
            applied + "T00:00:00+09:00",
          ).toISOString();
      }
    } else patch.recommendation_id = rec.recommendation_id;
    try {
      const saved = await api<Action>(
        task ? "/api/actions/" + task.action_id : "/api/actions",
        { method: task ? "PATCH" : "POST", body: JSON.stringify(patch) },
      );
      onSaved(saved);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }
  return (
    <form className="card edit-form" onSubmit={submit}>
      <h2>{task ? "작업 정보·상태 편집" : "내 작업 준비"}</h2>
      <label>
        작업명
        <input
          required
          maxLength={500}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
      </label>
      <label>
        대상 URL <span className="optional">선택</span>
        <input
          type="url"
          value={url}
          placeholder="https://"
          onChange={(e) => setUrl(e.target.value)}
        />
      </label>
      {task && (
        <>
          <label>
            작업 상태
            <select
              value={state}
              disabled={task.status === "applied"}
              onChange={(e) => setState(e.target.value as ActionState)}
            >
              {Object.entries(states).map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          {state === "applied" && (
            <label>
              적용일
              <input
                type="date"
                required
                readOnly={task.status === "applied"}
                value={applied}
                onChange={(e) => setApplied(e.target.value)}
              />
            </label>
          )}
        </>
      )}
      {error && (
        <div className="error" role="alert">
          {error} 입력한 내용은 유지됩니다.
        </div>
      )}
      <button className="button primary" disabled={saving} type="submit">
        {saving ? "저장 중…" : task ? "변경 저장" : "내 작업에 등록"}
      </button>
    </form>
  );
}

export function RecommendationPage({ id }: { id: string }) {
  const loc = useLocation(),
    router = useRouter(),
    src = useResource<Recommendation>(
      "/api/recommendations/" + encodeURIComponent(id),
    );
  return (
    <Resource source={src}>
      {(rec) => (
        <>
          <PageTitle
            title="추천 검토 · 내 작업 준비"
            back={backPath(loc.values.from, "/actions")}
            backLabel="추천 목록"
            description="추천 근거와 결과물을 확인하고, 등록할 작업의 이름과 대상을 정하세요."
          />
          <div className="split">
            <RecOriginal r={rec} />
            <TaskForm
              rec={rec}
              onSaved={(a) => router.push("/actions/" + a.action_id)}
            />
          </div>
          <Evidence rec={rec} from={loc.current} open />
        </>
      )}
    </Resource>
  );
}

function BoardSuggestions({ topic, from }: { topic: string; from: string }) {
  const src = useResource<TopicDetail>(
    href("/api/topics/" + encodeURIComponent(topic), {
      current_round: "SNAP-2",
      baseline_round: "SNAP-1",
    }),
  );
  return (
    <Resource source={src}>
      {(t) => (
        <>
          {t.insights[0] && (
            <p className="board-finding">{t.insights[0].finding}</p>
          )}
          {t.recommendations.length ? (
            <RecommendationCards items={t.recommendations} from={from} />
          ) : (
            <Empty title="이 주제에 채택할 추천이 없습니다">
              <Link href={href("/topics/" + topic, { from })}>
                주제 인사이트 보기
              </Link>
            </Empty>
          )}
        </>
      )}
    </Resource>
  );
}

export function ActionsPage() {
  const loc = useLocation(),
    router = useRouter();
  const src = useResource<Action[]>(
    href("/api/actions", { status: loc.values.status }),
  );
  const topics = useResource<TopicSummary[]>("/api/topics");
  const sel = loc.values.topic || "crm_basics";
  return (
    <>
      <PageTitle
        title="내 작업"
        description="최근 회차의 추천을 검토하고 등록한 작업의 진행 상태를 확인하세요."
      />
      <section className="board-section">
        <div className="section-bar">
          <h2>이번 회차 추천</h2>
          <Resource source={topics}>
            {(ts) => (
              <label className="select-field compact">
                <span>추천 주제</span>
                <select
                  value={sel}
                  onChange={(e) =>
                    router.push(loc.patch({ topic: e.target.value }))
                  }
                >
                  {ts.map((t) => (
                    <option key={t.topic_id} value={t.topic_id}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </Resource>
        </div>
        <BoardSuggestions topic={sel} from={loc.current} />
      </section>
      <div className="section-bar">
        <h2>등록한 작업</h2>
        <label className="select-field compact">
          <span>상태</span>
          <select
            value={loc.values.status || ""}
            onChange={(e) => router.push(loc.patch({ status: e.target.value }))}
          >
            <option value="">전체</option>
            {Object.entries(states).map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <Resource source={src}>
        {(actions) =>
          actions.length ? (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>작업명</th>
                    <th>상태</th>
                    <th>대상 URL</th>
                    <th>최근 변경</th>
                  </tr>
                </thead>
                <tbody>
                  {actions.map((a) => (
                    <tr key={a.action_id}>
                      <th scope="row">
                        <Link
                          className="text-link"
                          href={href("/actions/" + a.action_id, {
                            from: loc.current,
                          })}
                        >
                          {a.title} ›
                        </Link>
                      </th>
                      <td>
                        <span className="badge">{statusLabel(a.status)}</span>
                      </td>
                      <td>{a.target_url || "미지정"}</td>
                      <td>{formatDate(a.updated_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty
              title={
                loc.values.status
                  ? "이 상태의 작업이 없습니다"
                  : "등록한 작업이 없습니다"
              }
            >
              위의 추천안을 검토한 뒤 첫 작업을 등록하세요.
            </Empty>
          )
        }
      </Resource>
    </>
  );
}

export function ActionPage({ id }: { id: string }) {
  const loc = useLocation(),
    src = useResource<ActionDetail>("/api/actions/" + encodeURIComponent(id));
  const [edit, setEdit] = useState(false),
    [notice, setNotice] = useState("");
  return (
    <Resource source={src}>
      {(a) => (
        <>
          <PageTitle
            title={a.title}
            back={backPath(loc.values.from, "/actions")}
            backLabel="내 작업 목록"
            description={a.topic_label + " · " + statusLabel(a.status)}
          >
            <button
              className="button"
              aria-expanded={edit}
              onClick={() => {
                setEdit(!edit);
                setNotice("");
              }}
            >
              {edit ? "편집 닫기" : "작업 정보·상태 편집"}
            </button>
          </PageTitle>
          {notice && (
            <p role="status" className="success">
              {notice}
            </p>
          )}
          {edit ? (
            <TaskForm
              task={a}
              rec={a.recommendation}
              onSaved={() => {
                setEdit(false);
                setNotice("작업 변경을 저장했습니다.");
                src.retry();
              }}
            />
          ) : (
            <section className="card">
              <h2>내가 등록한 작업</h2>
              <dl className="facts">
                <dt>작업 상태</dt>
                <dd>
                  <span className="badge">{statusLabel(a.status)}</span>
                </dd>
                <dt>대상 URL</dt>
                <dd>
                  {a.target_url ? (
                    <a href={a.target_url} target="_blank" rel="noreferrer">
                      {a.target_url} ↗
                    </a>
                  ) : (
                    "미지정"
                  )}
                </dd>
                <dt>작업 결과물</dt>
                <dd>{a.recommendation.expected_output}</dd>
                <dt>적용일</dt>
                <dd>{formatDate(a.applied_at)}</dd>
              </dl>
              {a.status === "applied" && (
                <div className="callout">
                  {a.events.some((e) => e.event_type === "remeasured")
                    ? "후속 분석 기록이 있습니다."
                    : "재측정 대기 · 적용일 이후 같은 질문·채널의 유효 응답이 필요합니다."}
                </div>
              )}
            </section>
          )}
          <section className="card">
            <h2>작업이 시작된 곳</h2>
            <p>{a.finding}</p>
            <p>
              <strong>채택한 추천 원안</strong> · {a.recommendation.title}
            </p>
            <p>{a.recommendation.rationale}</p>
            <div className="row">
              <Link
                className="text-link"
                href={href("/topics/" + a.topic_id, { from: loc.current })}
              >
                주제 인사이트 →
              </Link>
            </div>
          </section>
          <Evidence rec={a.recommendation} from={loc.current} />
          <section className="card">
            <h2>진행 기록</h2>
            <ol className="timeline">
              {a.events.map((e) => (
                <li key={e.event_id}>
                  <strong>
                    {e.event_type === "created"
                      ? "작업 등록"
                      : e.event_type === "remeasured"
                        ? "재측정"
                        : (e.from_status
                            ? statusLabel(e.from_status) + " → "
                            : "") +
                          (e.to_status
                            ? statusLabel(e.to_status)
                            : "상태 변경")}
                  </strong>
                  <span>{formatDate(e.occurred_at)}</span>
                </li>
              ))}
            </ol>
          </section>
        </>
      )}
    </Resource>
  );
}
