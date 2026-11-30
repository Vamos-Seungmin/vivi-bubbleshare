"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type DragEvent, type FormEvent } from "react";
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

const kanbanColumns: {
  id: ActionState;
  label: string;
  subtitle: string;
  emptyText: string;
}[] = [
  {
    id: "todo",
    label: states.todo,
    subtitle: "검토 후 착수 전인 작업",
    emptyText: "할 일로 대기 중인 작업이 없습니다",
  },
  {
    id: "in_progress",
    label: states.in_progress,
    subtitle: "작성·보강을 진행 중인 작업",
    emptyText: "진행 중인 작업이 없습니다",
  },
  {
    id: "applied",
    label: states.applied,
    subtitle: "반영 확정 · 다른 상태로 전이 불가",
    emptyText: "적용 완료된 작업이 없습니다",
  },
];

function ApplyConfirmModal({
  action,
  onCancel,
  onConfirm,
}: {
  action: Action;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onCancel();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onCancel]);

  return (
    <div className="modal-backdrop" onClick={onCancel}>
      <div
        className="modal-dialog"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="apply-confirm-title"
        aria-describedby="apply-confirm-desc"
        onClick={(e) => e.stopPropagation()}
      >
        <span className="eyebrow">상태 확정 확인</span>
        <h3 id="apply-confirm-title">‘적용 완료’ 상태로 확정할까요?</h3>
        <div className="modal-target">
          <small>대상 작업</small>
          <strong>{action.title}</strong>
        </div>
        <p id="apply-confirm-desc">
          ‘적용 완료’ 열에 놓으면 오늘 날짜로 적용일이 기록되며, 확정 후에는
          ‘할 일’이나 ‘진행 중’ 등 다른 상태로 다시 전이할 수 없습니다.
        </p>
        <div className="modal-actions">
          <button type="button" className="button" onClick={onCancel}>
            취소
          </button>
          <button
            type="button"
            className="button primary"
            onClick={onConfirm}
            autoFocus
          >
            적용 완료로 확정
          </button>
        </div>
      </div>
    </div>
  );
}

function KanbanBoard({
  actions,
  from,
  onRefresh,
}: {
  actions: Action[];
  from: string;
  onRefresh: () => void;
}) {
  const [overrides, setOverrides] = useState<Record<string, Partial<Action>>>(
    {},
  );
  const [savingIds, setSavingIds] = useState<string[]>([]);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<ActionState | null>(null);
  const [confirmingAction, setConfirmingAction] = useState<Action | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    setOverrides({});
  }, [actions]);

  const merged = actions.map((a) =>
    overrides[a.action_id] ? { ...a, ...overrides[a.action_id] } : a,
  );
  const draggedAction = draggedId
    ? merged.find((x) => x.action_id === draggedId)
    : undefined;

  async function commitTransition(action: Action, nextStatus: ActionState) {
    const now = new Date().toISOString();
    const optimistic: Partial<Action> = {
      status: nextStatus,
      updated_at: now,
      ...(nextStatus === "applied" ? { applied_at: now } : {}),
    };
    setError("");
    setOverrides((prev) => ({ ...prev, [action.action_id]: optimistic }));
    setSavingIds((prev) => [...prev, action.action_id]);
    try {
      const payload: Record<string, string> = { status: nextStatus };
      if (nextStatus === "applied") payload.applied_at = now;
      const saved = await api<Action>("/api/actions/" + action.action_id, {
        method: "PATCH",
        body: JSON.stringify(payload),
      });
      setOverrides((prev) => ({ ...prev, [action.action_id]: saved }));
      onRefresh();
    } catch (e) {
      setOverrides((prev) => {
        const next = { ...prev };
        delete next[action.action_id];
        return next;
      });
      setError((e as Error).message);
    } finally {
      setSavingIds((prev) => prev.filter((id) => id !== action.action_id));
    }
  }

  function requestTransition(action: Action, nextStatus: ActionState) {
    if (action.status === nextStatus || savingIds.includes(action.action_id))
      return;
    if (action.status === "applied") {
      setError("적용 완료로 확정된 작업은 다른 상태로 전이할 수 없습니다.");
      return;
    }
    if (nextStatus === "applied") {
      setConfirmingAction(action);
      return;
    }
    void commitTransition(action, nextStatus);
  }

  function handleDragStart(e: DragEvent<HTMLElement>, action: Action) {
    if (action.status === "applied" || savingIds.includes(action.action_id)) {
      e.preventDefault();
      return;
    }
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", action.action_id);
    setDraggedId(action.action_id);
    setError("");
  }

  function handleDrop(e: DragEvent<HTMLElement>, targetStatus: ActionState) {
    e.preventDefault();
    setDropTarget(null);
    const rawId = draggedId || e.dataTransfer.getData("text/plain");
    setDraggedId(null);
    const found = merged.find((x) => x.action_id === rawId);
    if (found && found.status !== targetStatus) {
      requestTransition(found, targetStatus);
    }
  }

  return (
    <>
      {error && (
        <div className="error" role="alert">
          {error}
        </div>
      )}
      {actions.length === 0 && (
        <div className="callout">
          등록한 작업이 아직 없습니다. 위의 ‘이번 회차 추천’에서 작업을 등록하면{" "}
          <strong>할 일</strong> 열에 카드가 추가됩니다.
        </div>
      )}
      <div className="kanban-board" aria-label="등록한 작업 칸반 보드">
        {kanbanColumns.map((col) => {
          const items = merged
            .filter((a) => a.status === col.id)
            .sort(
              (a, b) =>
                b.updated_at.localeCompare(a.updated_at) ||
                b.created_at.localeCompare(a.created_at),
            );
          const canAccept = draggedAction
            ? draggedAction.status !== "applied" &&
              draggedAction.status !== col.id
            : true;
          const isDropActive =
            dropTarget === col.id &&
            (!draggedAction ||
              (draggedAction.status !== "applied" &&
                draggedAction.status !== col.id));
          return (
            <section
              key={col.id}
              data-column={col.id}
              aria-label={col.label + " 열"}
              className={
                "kanban-column" + (isDropActive ? " drop-active" : "")
              }
              onDragOver={(e) => {
                if (!canAccept) return;
                e.preventDefault();
                e.dataTransfer.dropEffect = "move";
                if (dropTarget !== col.id) setDropTarget(col.id);
              }}
              onDragEnter={(e) => {
                if (!canAccept) return;
                e.preventDefault();
                if (dropTarget !== col.id) setDropTarget(col.id);
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                  setDropTarget((cur) => (cur === col.id ? null : cur));
                }
              }}
              onDrop={(e) => handleDrop(e, col.id)}
            >
              <header className="kanban-column-header">
                <div className="kanban-column-title">
                  <span className={"status-dot " + col.id} aria-hidden />
                  <h3>{col.label}</h3>
                  <span className="kanban-count">{items.length}</span>
                </div>
                <p>{col.subtitle}</p>
              </header>
              <div className="kanban-cards">
                {items.length ? (
                  items.map((a) => {
                    const isLocked = a.status === "applied";
                    const isSaving = savingIds.includes(a.action_id);
                    const isDragging = draggedId === a.action_id;
                    return (
                      <article
                        key={a.action_id}
                        data-action-id={a.action_id}
                        data-status={a.status}
                        draggable={!isLocked && !isSaving}
                        onDragStart={(e) => handleDragStart(e, a)}
                        onDragEnd={() => {
                          setDraggedId(null);
                          setDropTarget(null);
                        }}
                        className={
                          "kanban-card" +
                          (isLocked ? " locked" : "") +
                          (isDragging ? " dragging" : "") +
                          (isSaving ? " saving" : "")
                        }
                      >
                        <div className="kanban-card-top">
                          {isLocked ? (
                            <span className="badge locked-badge">
                              확정됨 · 이동 불가
                            </span>
                          ) : (
                            <span className="drag-handle" aria-hidden>
                              ⠿ 드래그해 이동
                            </span>
                          )}
                          <span className="kanban-date">
                            {isLocked
                              ? "적용 " + formatDate(a.applied_at)
                              : formatDate(a.updated_at)}
                          </span>
                        </div>
                        <Link
                          draggable={false}
                          className="kanban-card-title"
                          href={href("/actions/" + a.action_id, { from })}
                        >
                          {a.title}
                        </Link>
                        <p className="kanban-url">
                          {a.target_url || "대상 URL 미지정"}
                        </p>
                        <div className="kanban-card-footer">
                          <Link
                            draggable={false}
                            className="text-link kanban-detail"
                            href={href("/actions/" + a.action_id, { from })}
                          >
                            상세 · 근거 ›
                          </Link>
                          {!isLocked && (
                            <div
                              className="kanban-quick-moves"
                              aria-label="상태 빠른 변경"
                            >
                              {a.status === "in_progress" && (
                                <button
                                  type="button"
                                  className="kanban-step-btn"
                                  disabled={isSaving}
                                  onClick={() => requestTransition(a, "todo")}
                                >
                                  ← 할 일
                                </button>
                              )}
                              {a.status === "todo" && (
                                <button
                                  type="button"
                                  className="kanban-step-btn"
                                  disabled={isSaving}
                                  onClick={() =>
                                    requestTransition(a, "in_progress")
                                  }
                                >
                                  진행 중 →
                                </button>
                              )}
                              <button
                                type="button"
                                className="kanban-step-btn apply-step"
                                disabled={isSaving}
                                onClick={() => requestTransition(a, "applied")}
                              >
                                적용 완료 ✓
                              </button>
                            </div>
                          )}
                        </div>
                      </article>
                    );
                  })
                ) : (
                  <div className="kanban-empty">
                    {isDropActive ? "여기에 놓아 상태 변경" : col.emptyText}
                  </div>
                )}
              </div>
            </section>
          );
        })}
      </div>
      {confirmingAction && (
        <ApplyConfirmModal
          action={confirmingAction}
          onCancel={() => setConfirmingAction(null)}
          onConfirm={() => {
            const target = confirmingAction;
            setConfirmingAction(null);
            void commitTransition(target, "applied");
          }}
        />
      )}
    </>
  );
}

export function ActionsPage() {
  const loc = useLocation(),
    router = useRouter();
  const src = useResource<Action[]>("/api/actions");
  const topics = useResource<TopicSummary[]>("/api/topics");
  const sel = loc.values.topic || "crm_basics";
  return (
    <>
      <PageTitle
        title="내 작업"
        description="최근 회차의 추천을 검토하고 등록한 작업 카드를 드래그해 진행 상태를 관리하세요."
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
        <div>
          <h2>등록한 작업</h2>
          {src.data && <span className="badge">총 {src.data.length}건</span>}
        </div>
        <span className="meta">
          카드를 끌어 상태를 옮기세요 · ‘적용 완료’는 확정 후 잠금됩니다
        </span>
      </div>
      <Resource source={src}>
        {(actions) => (
          <KanbanBoard
            actions={actions}
            from={loc.current}
            onRefresh={src.refresh}
          />
        )}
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
