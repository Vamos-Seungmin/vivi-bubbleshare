"use client";

import Link from "next/link";
import { useState } from "react";
import type {
  Counts,
  Observation,
  Recommendation,
  TopicDetail,
  TopicSummary,
} from "../domain/types";
import {
  api,
  backPath,
  channels,
  Empty,
  href,
  PageTitle,
  Resource,
  ScopeControls,
  useLocation,
  useResource,
} from "./shared";

export const fraction = (d: Counts) => d.mentioned + "/" + d.eligible;
const percentage = (d: Counts) =>
  d.eligible ? Math.round((d.mentioned / d.eligible) * 100) + "%" : "표본 없음";
const delta = (v: number | null) =>
  v == null ? "비교 불가" : (v > 0 ? "+" : "") + Number(v.toFixed(1)) + "%p";
const scopeQuery = (round: string, channel: string) => ({
  current_round: round,
  baseline_round: round === "SNAP-2" ? "SNAP-1" : undefined,
  channel,
});
const magnitude = (v: number | null) => v ?? Infinity;

function Count({ label, value }: { label: string; value: Counts }) {
  return (
    <div className="count">
      <span>{label}</span>
      <b>{fraction(value)}</b>
    </div>
  );
}

export function TopicList() {
  const loc = useLocation();
  const input = loc.values.q || "";
  function setInput(value: string) {
    window.history.replaceState(null, "", loc.patch({ q: value }));
  }
  const first = loc.round === "SNAP-1";
  const source = useResource<TopicSummary[]>(
    href("/api/topics", scopeQuery(loc.round, loc.channel)),
  );
  const to = (row: TopicSummary) =>
    href("/topics/" + row.topic_id, {
      round: loc.round,
      channel: loc.channel,
      q: input,
    });
  return (
    <>
      <PageTitle
        title={first ? "첫 회차 주제 목록" : "주제 탐색"}
        description={
          first
            ? "9월 15일에 OrbitCRM을 언급한 답변 수와 유효 응답 수입니다. 첫 수집에는 비교할 이전 회차가 없습니다."
            : "같은 질문·채널에서 자사를 언급한 답변 수를 두 회차에 걸쳐 비교합니다."
        }
      />
      <Resource source={source}>
        {(items) => {
          const ranked = [...items].sort((a, b) =>
            first
              ? a.label.localeCompare(b.label, "ko")
              : magnitude(a.delta_pp) - magnitude(b.delta_pp) ||
                a.label.localeCompare(b.label, "ko"),
          );
          const top = ranked[0];
          const rows = ranked.filter((r) =>
            r.label.toLowerCase().includes(input.trim().toLowerCase()),
          );
          return (
            <>
              {!first && top && top.delta_pp !== null && top.delta_pp < 0 && (
                <section className="hero">
                  <div>
                    <div className="hero-label">가장 큰 언급률 하락</div>
                    <h2>{top.label}</h2>
                    <p>
                      {loc.channel || "전체 채널"} · 비교 가능한 질문·채널{" "}
                      {top.pairs}쌍
                    </p>
                  </div>
                  <div className="hero-numbers">
                    {top.baseline && (
                      <Count label="이전 회차" value={top.baseline} />
                    )}
                    <Count label="이번 회차" value={top.current} />
                  </div>
                  <Link className="button hero-link" href={to(top)}>
                    주제 분석 열기 →
                  </Link>
                </section>
              )}
              <ScopeControls />
              <div className="section-bar">
                <div>
                  <h2>{first ? "첫 수집 기록" : "주제별 변화"}</h2>
                  <span className="badge">
                    {first ? "주제명순" : "언급률 하락 폭순"}
                  </span>
                </div>
                <label className="search">
                  <span className="sr-only">주제 검색</span>
                  <input
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    type="search"
                    placeholder="주제명 검색"
                  />
                </label>
              </div>
              {!rows.length ? (
                <Empty title="조건에 맞는 주제가 없습니다">
                  <button className="button" onClick={() => setInput("")}>
                    검색 지우기
                  </button>
                </Empty>
              ) : first ? (
                <div className="card-grid">
                  {rows.map((row) => (
                    <Link
                      className="topic-card"
                      key={row.topic_id}
                      href={to(row)}
                    >
                      <strong>{row.label}</strong>
                      <span>
                        자사 언급 {fraction(row.current)}건 <b aria-hidden>›</b>
                      </span>
                    </Link>
                  ))}
                </div>
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>주제</th>
                        <th>비교 표본</th>
                        <th>이전 언급</th>
                        <th>현재 언급</th>
                        <th>차이</th>
                        <th>
                          <span className="sr-only">상세</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((r) => (
                        <tr key={r.topic_id}>
                          <th scope="row">
                            <Link href={to(r)}>{r.label}</Link>
                          </th>
                          <td>{r.pairs}쌍</td>
                          <td>{r.baseline ? fraction(r.baseline) : "—"}</td>
                          <td>{fraction(r.current)}</td>
                          <td>
                            <span
                              className={
                                "change " +
                                (r.delta_pp !== null && r.delta_pp < 0
                                  ? "down"
                                  : "")
                              }
                            >
                              {delta(r.delta_pp)}
                            </span>
                          </td>
                          <td>
                            <Link
                              className="text-link"
                              href={to(r)}
                              aria-label={r.label + " 분석 열기"}
                            >
                              분석 열기 ›
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <div className="table-count">{rows.length}개 주제</div>
            </>
          );
        }}
      </Resource>
    </>
  );
}

export function RecommendationCards({
  items,
  from,
}: {
  items: Recommendation[];
  from: string;
}) {
  return (
    <div className="card-grid">
      {items.map((r) => (
        <article className="card recommendation-card" key={r.recommendation_id}>
          <span className="eyebrow">
            추천안 {String(r.option_no).padStart(2, "0")}
          </span>
          <h3>{r.title}</h3>
          <p>{r.rationale}</p>
          <span className="meta">
            {r.evidence_refs.question_id} · {r.evidence_refs.channel}
          </span>
          <div className="output">
            <small>작업 결과물</small>
            <strong>{r.expected_output}</strong>
          </div>
          <Link
            className="button"
            href={href("/recommendations/" + r.recommendation_id, { from })}
          >
            근거 확인 · 작업 준비 →
          </Link>
        </article>
      ))}
    </div>
  );
}

function QuestionMatrix({
  id,
  round,
  channel,
  from,
}: {
  id: string;
  round: string;
  channel: string;
  from: string;
}) {
  const obs = useResource<Observation[]>(
    href("/api/observations", { topic_id: id, channel }),
  );
  const displayChannels = channel ? [channel] : channels;
  return (
    <section id="questions">
      <div className="section-bar">
        <h2>질문·답변 원문</h2>
      </div>
      <Resource source={obs}>
        {(all) => {
          const records = all.filter((row) => row.source_snapshot_id === round);
          const prev = all.filter((row) => row.source_snapshot_id === "SNAP-1");
          const qs = [
            ...new Map(records.map((r) => [r.question_id, r.query])).entries(),
          ].sort((a, b) => a[0].localeCompare(b[0]));
          const select = (set: Observation[], q: string, ch: string) =>
            set
              .filter((o) => o.question_id === q && o.channel === ch)
              .sort(
                (a, b) =>
                  Number(b.included) - Number(a.included) ||
                  b.collected_at.localeCompare(a.collected_at) ||
                  b.observation_id.localeCompare(a.observation_id),
              )[0];
          return qs.length ? (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>구매 질문</th>
                    {displayChannels.map((ch) => (
                      <th key={ch}>{ch}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {qs.map(([q, text]) => (
                    <tr key={q}>
                      <th scope="row">
                        <small>{q}</small>
                        {text}
                      </th>
                      {displayChannels.map((ch) => {
                        const o = select(records, q, ch),
                          before =
                            round === "SNAP-2"
                              ? select(prev, q, ch)
                              : undefined;
                        return (
                          <td key={ch}>
                            {o ? (
                              <Link
                                className="text-link nowrap"
                                href={href(
                                  "/observations/" + o.observation_id,
                                  { before: before?.observation_id, from },
                                )}
                              >
                                {o.included
                                  ? o.mentioned
                                    ? "언급"
                                    : "미언급"
                                  : o.collection_status === "failed"
                                    ? "수집 실패"
                                    : o.collection_status === "partial"
                                      ? "부분 수집"
                                      : "집계 제외"}{" "}
                                ›
                              </Link>
                            ) : (
                              "수집 없음"
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty title="선택 조건의 응답이 없습니다" />
          );
        }}
      </Resource>
    </section>
  );
}

function AnalysisRequest({
  id,
  round,
  channel,
  onUpdate,
}: {
  id: string;
  round: string;
  channel: string;
  onUpdate: () => void;
}) {
  const [state, setState] = useState(""),
    [busy, setBusy] = useState(false);
  async function execute() {
    if (busy) return;
    setBusy(true);
    setState("");
    try {
      const result = await api<{ decision: string }>("/api/analyses", {
        method: "POST",
        body: JSON.stringify({
          topic_id: id,
          current_round: round,
          ...(round === "SNAP-2" ? { baseline_round: "SNAP-1" } : {}),
          ...(channel ? { channel } : {}),
        }),
      });
      setState(
        result.decision === "waiting"
          ? "이번 달 분석 한도에 도달했습니다. 저장한 분석은 계속 열 수 있습니다."
          : result.decision === "reused"
            ? "같은 범위에 저장된 분석을 불러왔습니다."
            : "분석을 저장했습니다.",
      );
      if (result.decision !== "waiting") onUpdate();
    } catch (e) {
      setState((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="row">
      <button onClick={execute} disabled={busy} className="button">
        {busy ? "분석 요청 중…" : "이 범위 분석 요청"}
      </button>
      {state && <span role="status">{state}</span>}
    </div>
  );
}

export function TopicPage({ id }: { id: string }) {
  const loc = useLocation(),
    first = loc.round === "SNAP-1";
  const source = useResource<TopicDetail>(
    href(
      "/api/topics/" + encodeURIComponent(id),
      scopeQuery(loc.round, loc.channel),
    ),
  );
  const back = backPath(
    loc.values.from,
    href("/", { round: loc.round, channel: loc.channel, q: loc.values.q }),
  );
  return (
    <Resource source={source}>
      {(t) => (
        <>
          <PageTitle
            title={t.label}
            back={back}
            backLabel={loc.values.from ? "이전 화면" : "주제 목록"}
            description={
              first ? "첫 회차 · 9월 15일" : "수집 회차 · 9월 15일 → 10월 6일"
            }
          />
          <ScopeControls />
          <section className="analysis-top">
            <div>
              <span className="eyebrow">
                {loc.channel || "전체 채널"} · 자사 언급률
              </span>
              <h2>
                {first
                  ? percentage(t.current)
                  : t.pairs === 0
                    ? "비교할 유효 답변 없음"
                    : (t.baseline ? percentage(t.baseline) : "—") +
                      " → " +
                      percentage(t.current)}
              </h2>
              <p>
                {first
                  ? "첫 회차 유효 답변 " +
                    fraction(t.current) +
                    "건 · 비교 기준 없음"
                  : "비교 가능한 질문·채널 " +
                    t.pairs +
                    "쌍 · " +
                    (t.baseline ? fraction(t.baseline) : "—") +
                    " → " +
                    fraction(t.current)}
              </p>
            </div>
            <div className="row">
              <a className="button" href="#questions">
                질문·답변 보기 ↓
              </a>
              {first ? (
                <Link
                  className="button primary"
                  href={loc.patch({ round: "SNAP-2" })}
                >
                  다음 회차와 비교하기 →
                </Link>
              ) : (
                <a className="button primary" href="#recommendations">
                  추천안 검토 ↓
                </a>
              )}
            </div>
          </section>
          {!first &&
            t.insights.map((i) => (
              <div className="insight" key={i.insight_id}>
                <h3>관찰된 변화</h3>
                <p>{i.finding}</p>
                {i.cause_hypothesis && (
                  <>
                    <h3>검토할 원인 가설</h3>
                    <p>{i.cause_hypothesis}</p>
                  </>
                )}
              </div>
            ))}
          <div className="section-bar">
            <h2>채널별 자사 언급률</h2>
          </div>
          <div className="card-grid">
            {t.by_channel.map((c) => (
              <Link
                className="card channel-card"
                key={c.channel}
                href={loc.patch({ channel: c.channel })}
              >
                <strong>{c.channel}</strong>
                <b>
                  {first
                    ? percentage(c.current)
                    : c.pairs === 0
                      ? "비교 불가"
                      : (c.baseline ? percentage(c.baseline) : "—") +
                        " → " +
                        percentage(c.current)}
                </b>
                <div className="bar-track">
                  <i
                    style={{
                      width:
                        (c.current.eligible
                          ? (c.current.mentioned / c.current.eligible) * 100
                          : 0) + "%",
                    }}
                  />
                </div>
                <small>자사 언급 / 유효 응답 · {fraction(c.current)}</small>
              </Link>
            ))}
          </div>
          <QuestionMatrix
            id={id}
            round={loc.round}
            channel={loc.channel}
            from={loc.current + "#questions"}
          />
          {!first && (
            <section id="recommendations">
              <div className="section-bar">
                <h2>이 인사이트에서 시작할 작업</h2>
              </div>
              {t.recommendations.length ? (
                <RecommendationCards
                  items={t.recommendations}
                  from={loc.current + "#recommendations"}
                />
              ) : (
                <Empty title="이 범위에 등록된 추천안이 없습니다" />
              )}
              <AnalysisRequest
                id={id}
                round={loc.round}
                channel={loc.channel}
                onUpdate={source.refresh}
              />
            </section>
          )}
          <p className="meta">
            수집 원문과 제외 근거는{" "}
            <Link
              href={href("/observations", {
                topic: id,
                round: loc.round,
                channel: loc.channel,
                from: loc.current,
              })}
            >
              회차별 관측 목록
            </Link>
            에서 확인할 수 있습니다.
          </p>
        </>
      )}
    </Resource>
  );
}
