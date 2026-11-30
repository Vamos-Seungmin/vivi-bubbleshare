"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { monthlyCosts } from "../domain/cost";
import pricing from "../../VIVI_MVP_Sample_Dataset/pricing_assumptions.json";
import type { Observation, ObservationDetail } from "../domain/types";
import {
  backPath,
  channels,
  Empty,
  formatDate,
  href,
  PageTitle,
  Resource,
  roundName,
  useLocation,
  useResource,
} from "./shared";

const reasons: Record<string, string> = {
  failed: "수집 실패",
  partial: "부분 수집",
  empty: "빈 본문",
  language_mismatch: "언어 불일치",
  superseded_retry: "재수집 이전 시도",
};
const signals: Record<string, string> = {
  ...reasons,
  retry: "재수집",
  source_metadata: "출처 메타데이터 누락",
  suspected_truncation: "잘림 의심",
  truncated: "답변 잘림",
  possible_duplicate: "재수집 의심",
  target_mismatch: "자사 언급 요약 불일치",
  mention_count_mismatch: "언급 수 요약 불일치",
  citation_count_mismatch: "인용 수 요약 불일치",
  missing_source_metadata: "출처 메타데이터 누락",
  summary_mismatch: "요약값 불일치",
  collection_failed: "수집 실패",
};
const judgment = (o: Observation) =>
  o.exclusion_reason
    ? reasons[o.exclusion_reason] || o.exclusion_reason
    : o.included
      ? "집계 포함"
      : "집계 제외";
const idSort = (a: Observation, b: Observation) =>
  a.observation_id.localeCompare(b.observation_id, "en", { numeric: true });
function SelectField({
  label,
  value,
  children,
  onChange,
}: {
  label: string;
  value: string;
  children: ReactNode;
  onChange: (v: string) => void;
}) {
  return (
    <label className="select-field">
      <span>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {children}
      </select>
    </label>
  );
}

export function ObservationList() {
  const loc = useLocation(),
    v = loc.values,
    router = useRouter();
  const source = useResource<Observation[]>(
    href("/api/observations", {
      source_snapshot_id: v.round,
      topic_id: v.topic,
      channel: v.channel,
      question_id: v.question,
      collection_status: v.reason === "failed" ? "failed" : undefined,
      exclusion_reason: v.reason === "failed" ? undefined : v.reason,
      included: v.included,
      search: v.q,
      signal: v.signal,
    }),
  );
  const patch = (q: Record<string, string | null>) =>
    router.push(loc.patch({ ...q, page: null }));
  return (
    <>
      <PageTitle
        title={v.reason === "failed" ? "실패 관측 목록" : "질문·답변 원문"}
        description={[
          v.round ? roundName(v.round) : "전체 회차",
          v.channel || "전체 채널",
          v.reason
            ? reasons[v.reason]
            : v.included === "false"
              ? "집계 제외"
              : v.included === "true"
                ? "집계 포함"
                : "모든 수집 시도",
        ].join(" · ")}
        back={v.from ? backPath(v.from, "/quality") : undefined}
        backLabel="이전 화면"
      />
      <div className="filter-panel">
        <SelectField
          label="회차"
          value={v.round || ""}
          onChange={(round) => patch({ round })}
        >
          <option value="">전체 회차</option>
          <option value="SNAP-1">9월 15일</option>
          <option value="SNAP-2">10월 6일</option>
        </SelectField>
        <SelectField
          label="채널"
          value={v.channel || ""}
          onChange={(channel) => patch({ channel })}
        >
          <option value="">전체</option>
          {channels.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </SelectField>
        <SelectField
          label="집계 판정"
          value={v.reason || (v.attention ? "attention" : v.included) || ""}
          onChange={(val) =>
            patch({
              reason: val in reasons ? val : null,
              included:
                val === "attention"
                  ? "true"
                  : val === "true" || val === "false"
                    ? val
                    : null,
              attention: val === "attention" ? "1" : null,
            })
          }
        >
          <option value="">모든 판정</option>
          <option value="true">집계 포함</option>
          <option value="attention">포함 · 주의</option>
          <option value="false">집계 제외</option>
          {Object.entries(reasons).map(([key, name]) => (
            <option key={key} value={key}>
              {name}
            </option>
          ))}
        </SelectField>
        <form
          key={v.q || ""}
          onSubmit={(e) => {
            e.preventDefault();
            patch({
              q: String(new FormData(e.currentTarget).get("q") || "").trim(),
            });
          }}
          className="inline-search"
        >
          <label className="select-field">
            <span>질문·관측 검색</span>
            <input
              type="search"
              name="q"
              defaultValue={v.q}
              placeholder="질문 또는 관측 ID"
            />
          </label>
          <button className="button">검색</button>
        </form>
        <Link
          href={href("/observations", { from: v.from })}
          className="text-link"
        >
          필터 초기화
        </Link>
      </div>
      <Resource source={source}>
        {(data) => {
          const all = data
              .filter(
                (o) => !v.attention || (o.included && o.signals.length > 0),
              )
              .sort(idSort),
            per = 24,
            pages = Math.max(1, Math.ceil(all.length / per)),
            page = Math.min(
              pages,
              Math.max(1, Number.parseInt(v.page || "1", 10) || 1),
            ),
            rows = all.slice((page - 1) * per, page * per);
          return (
            <>
              <div className="section-bar">
                <h2>관측 {all.length}건</h2>
                <span className="meta">관측 ID순</span>
              </div>
              {rows.length ? (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>관측 ID</th>
                        <th>구매 질문</th>
                        <th>채널</th>
                        <th>수집 회차</th>
                        <th>집계 판정</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((o) => (
                        <tr key={o.observation_id} id={o.observation_id}>
                          <th scope="row">
                            <Link
                              className="text-link"
                              href={href("/observations/" + o.observation_id, {
                                from: loc.current + "#" + o.observation_id,
                              })}
                            >
                              {o.observation_id} ›
                            </Link>
                          </th>
                          <td>
                            <small>
                              {o.topic_label} · {o.question_id}
                            </small>
                            {o.query}
                          </td>
                          <td>{o.channel}</td>
                          <td>{roundName(o.source_snapshot_id)}</td>
                          <td>
                            <span
                              className={"badge " + (o.included ? "" : "warn")}
                            >
                              {judgment(o)}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <Empty title="조건에 맞는 관측이 없습니다">
                  <Link href="/observations">전체 관측 보기</Link>
                </Empty>
              )}
              {pages > 1 && (
                <nav aria-label="관측 목록 페이지" className="pager">
                  {page > 1 && (
                    <Link href={loc.patch({ page: page - 1 })}>← 이전</Link>
                  )}
                  <span>
                    {page} / {pages}
                  </span>
                  {page < pages && (
                    <Link href={loc.patch({ page: page + 1 })}>다음 →</Link>
                  )}
                </nav>
              )}
            </>
          );
        }}
      </Resource>
    </>
  );
}

const mentionRole: Record<string, string> = {
  recommended: "추천",
  listed: "목록 언급",
  positive: "긍정",
  neutral: "중립",
  negative: "부정",
};
const safeHttp = (v: string) => /^https?:\/\//i.test(v);

export function AnswerCard({
  answer,
  chosen,
  title,
}: {
  answer: ObservationDetail;
  chosen?: string[];
  title: string;
}) {
  return (
    <article className="card answer-card">
      <div className="section-bar">
        <span className="eyebrow">{title}</span>
        <span className={"badge " + (answer.included ? "" : "warn")}>
          {judgment(answer)}
        </span>
      </div>
      <h3>
        {roundName(answer.source_snapshot_id)} · {answer.channel}
      </h3>
      <p className="meta">
        {answer.question_id} · {answer.observation_id} ·{" "}
        {answer.response_language}
      </p>
      <div className="answer-text">
        {answer.response_text || "수집된 답변 본문이 없습니다."}
      </div>
      <h4>언급된 브랜드</h4>
      {answer.mentions.length ? (
        <div className="tags">
          {answer.mentions.map((m) => (
            <span className="badge" key={m.mention_id}>
              {m.name} · {mentionRole[m.mention_context] || m.mention_context}
            </span>
          ))}
        </div>
      ) : (
        <p className="meta">기록된 브랜드 언급이 없습니다.</p>
      )}
      <h4>인용 출처</h4>
      {answer.citations.length ? (
        <ol className="sources">
          {answer.citations.map((c) => (
            <li
              key={c.citation_id}
              className={chosen?.includes(c.citation_id) ? "chosen" : ""}
            >
              {safeHttp(c.url) ? (
                <a href={c.url} target="_blank" rel="noreferrer">
                  {c.title || c.url} ↗
                </a>
              ) : (
                <strong>{c.title || c.url}</strong>
              )}
              <small>
                {c.citation_id} · {c.domain}
                {chosen?.includes(c.citation_id) ? " · 추천에 사용한 인용" : ""}
              </small>
            </li>
          ))}
        </ol>
      ) : (
        <p className="meta">기록된 인용이 없습니다.</p>
      )}
    </article>
  );
}

export function ComparisonEvidence({
  before,
  after,
  from,
}: {
  before: { observation_id: string; citation_ids: string[] };
  after: { observation_id: string; citation_ids: string[] };
  from: string;
}) {
  const prev = useResource<ObservationDetail>(
      "/api/observations/" + encodeURIComponent(before.observation_id),
    ),
    cur = useResource<ObservationDetail>(
      "/api/observations/" + encodeURIComponent(after.observation_id),
    );
  return (
    <Resource source={prev}>
      {(p) => (
        <Resource source={cur}>
          {(c) => (
            <>
              <h3>{c.query}</h3>
              <p className="meta">
                {c.question_id} · {c.channel} · {p.observation_id} →{" "}
                {c.observation_id}
              </p>
              <div className="answers">
                <AnswerCard
                  title="이전 회차"
                  answer={p}
                  chosen={before.citation_ids}
                />
                <AnswerCard
                  title="현재 회차"
                  answer={c}
                  chosen={after.citation_ids}
                />
              </div>
              <Link
                className="text-link"
                href={href("/observations/" + c.observation_id, {
                  before: p.observation_id,
                  from,
                })}
              >
                관측 상세에서 열기 →
              </Link>
            </>
          )}
        </Resource>
      )}
    </Resource>
  );
}

function ComparedAnswer({
  id,
  current,
}: {
  id: string;
  current: ObservationDetail;
}) {
  const src = useResource<ObservationDetail>(
    "/api/observations/" + encodeURIComponent(id),
  );
  return (
    <Resource source={src}>
      {(prev) =>
        prev.question_id === current.question_id &&
        prev.channel === current.channel &&
        prev.source_snapshot_id !== current.source_snapshot_id ? (
          <div className="answers">
            <AnswerCard title="이전 회차" answer={prev} />
            <AnswerCard title="현재 회차" answer={current} />
          </div>
        ) : (
          <>
            <div className="notice">
              같은 질문·채널의 서로 다른 회차만 비교할 수 있습니다.
            </div>
            <AnswerCard title="선택한 관측" answer={current} />
          </>
        )
      }
    </Resource>
  );
}

export function ObservationPage({ id }: { id: string }) {
  const loc = useLocation(),
    src = useResource<ObservationDetail>(
      "/api/observations/" + encodeURIComponent(id),
    );
  return (
    <Resource source={src}>
      {(o) => (
        <>
          <PageTitle
            title={o.query}
            back={backPath(loc.values.from, "/observations")}
            backLabel="이전 목록·근거로"
            description={
              o.topic_label + " · " + o.question_id + " · " + o.observation_id
            }
          />
          {loc.values.before ? (
            <ComparedAnswer id={loc.values.before} current={o} />
          ) : (
            <AnswerCard title="수집 답변" answer={o} />
          )}
          <section className="card">
            <h2>집계 판정</h2>
            <dl className="facts">
              <dt>표본</dt>
              <dd>{judgment(o)}</dd>
              <dt>품질 신호</dt>
              <dd>
                {o.signals.map((s) => signals[s] || s).join(" · ") || "없음"}
              </dd>
              <dt>이 조합의 대표 관측</dt>
              <dd>{o.selected_observation_id || "유효 응답 없음"}</dd>
              <dt>원본 요약 / 상세 행</dt>
              <dd>
                자사 언급 {o.raw_target_mentioned ? "있음" : "없음"} /{" "}
                {o.mentioned ? "있음" : "없음"} · 언급 수 {o.raw_mention_count}{" "}
                / {o.mention_count} · 인용 수 {o.raw_citation_count} /{" "}
                {o.citation_count}
              </dd>
              <dt>수집일</dt>
              <dd>{formatDate(o.collected_at)}</dd>
            </dl>
          </section>
        </>
      )}
    </Resource>
  );
}

function UsageCount() {
  const exampleSets = 40;
  const example = monthlyCosts(
    pricing.monthly_requests_per_customer,
    exampleSets,
    exampleSets * 3,
  );
  const source = useResource<{ generated: number; limit: number }>(
    "/api/usage",
  );
  return (
    <Resource source={source}>
      {(u) => (
        <div className="card">
          <h2>이번 달 새 분석 사용량</h2>
          <p className="large-number">
            {u.generated} <small>/ {u.limit}세트</small>
          </p>
          <p className="meta">
            같은 근거의 분석을 다시 요청하면 저장된 결과를 재사용합니다. 단순
            목록 조회와 상태 변경은 분석 요청에서 제외합니다.
          </p>
          <details className="cost-note">
            <summary>월 원가와 분석 한도 계산 기준</summary>
            <p>
              주 1회 수집이 5회인 달, 고객당 분석·추천{" "}
              {pricing.monthly_requests_per_customer.toLocaleString("ko-KR")}회
              중 {exampleSets}회 새 분석과{" "}
              {pricing.monthly_requests_per_customer - exampleSets}회 재사용을
              가정한 예시입니다.
            </p>
            <dl className="facts">
              <dt>기준 구조</dt>
              <dd>${example.baseline_usd.toFixed(2)} / 고객·월</dd>
              <dt>최적화 예시</dt>
              <dd>
                ${example.optimized_usd.toFixed(3)} / 고객·월 · 마진{" "}
                {example.gross_margin_pct}%
              </dd>
              <dt>원가 상한</dt>
              <dd>
                ${pricing.maximum_cogs_per_customer_usd} / 고객·월. 남은 예산이
                부족하면 새 분석을 대기합니다.
              </dd>
            </dl>
          </details>
        </div>
      )}
    </Resource>
  );
}

export function Operations({ mode }: { mode: "quality" | "usage" }) {
  const loc = useLocation(),
    source = useResource<Observation[]>("/api/observations"),
    quality = mode === "quality";
  const lookup = (props: Record<string, string>) =>
    href("/observations", { ...props, from: loc.current });
  return (
    <>
      <PageTitle
        title={quality ? "데이터 품질" : "수집·사용량"}
        description={
          quality
            ? "수집 시도와 분석 표본을 구분하고, 제외된 답변의 원문과 판정 기준을 확인합니다."
            : "제공된 두 회차의 수집 시도, 유효 응답과 분석 사용량을 확인합니다."
        }
      />
      <Resource source={source}>
        {(all) => {
          const valid = all.filter((o) => o.included),
            excluded = all.length - valid.length;
          return (
            <>
              <div className="stats">
                {[
                  ["원본 수집 시도", all.length, lookup({})],
                  ["분석에 포함", valid.length, lookup({ included: "true" })],
                  ["집계에서 제외", excluded, lookup({ included: "false" })],
                ].map(([name, num, to]) => (
                  <Link key={name} href={String(to)}>
                    <span>{name}</span>
                    <strong>
                      {num}
                      <small>건</small>
                    </strong>
                  </Link>
                ))}
              </div>
              {quality ? (
                <>
                  <div className="section-bar">
                    <h2>제외 사유별 관측</h2>
                  </div>
                  <div className="card list-links">
                    {Object.entries(reasons).map(([key, name]) => {
                      const cnt = all.filter(
                        (o) => o.exclusion_reason === key,
                      ).length;
                      return cnt > 0 ? (
                        <Link key={key} href={lookup({ reason: key })}>
                          <strong>{name}</strong>
                          <span>{cnt}건 ›</span>
                        </Link>
                      ) : null;
                    })}
                  </div>
                  <Link
                    className="text-link"
                    href={lookup({ included: "true", attention: "1" })}
                  >
                    포함 · 주의{" "}
                    {valid.filter((o) => o.signals.length > 0).length}건의 근거
                    보기 →
                  </Link>
                  <div className="card">
                    <h2>요약과 근거 행이 다를 때</h2>
                    <p>
                      자사 언급은 해당 답변의 브랜드 언급 행에서 확인합니다.
                      OBS0127은 원본 요약이 미언급이지만 OrbitCRM의 언급 행이
                      있어 집계에 포함됩니다.
                    </p>
                    <Link
                      className="text-link"
                      href={href("/observations/OBS0127", {
                        from: loc.current,
                      })}
                    >
                      OBS0127의 판정 근거 보기 →
                    </Link>
                  </div>
                </>
              ) : (
                <>
                  <div className="section-bar">
                    <h2>수집 회차</h2>
                  </div>
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>수집일</th>
                          <th>수집 시도</th>
                          <th>유효 응답</th>
                          <th>수집 실패</th>
                        </tr>
                      </thead>
                      <tbody>
                        {["SNAP-2", "SNAP-1"].map((r) => {
                          const group = all.filter(
                            (o) => o.source_snapshot_id === r,
                          );
                          return (
                            <tr key={r}>
                              <th scope="row">
                                <Link href={lookup({ round: r })}>
                                  {roundName(r)} ›
                                </Link>
                              </th>
                              <td>{group.length}건</td>
                              <td>
                                {group.filter((o) => o.included).length}건
                              </td>
                              <td>
                                <Link
                                  className="text-link"
                                  href={lookup({ round: r, reason: "failed" })}
                                >
                                  실패 관측{" "}
                                  {
                                    group.filter(
                                      (o) => o.exclusion_reason === "failed",
                                    ).length
                                  }
                                  건 ›
                                </Link>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  <Link
                    className="text-link"
                    href={lookup({ reason: "failed" })}
                  >
                    전체 회차 실패 관측 보기 →
                  </Link>
                  <UsageCount />
                </>
              )}
            </>
          );
        }}
      </Resource>
    </>
  );
}
