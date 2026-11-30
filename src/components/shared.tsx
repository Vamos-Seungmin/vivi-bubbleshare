"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState, type ReactNode } from "react";

export const channels = ["ChatGPT", "Gemini", "Perplexity"] as const;
export const roundChoices = [
  ["SNAP-2", "9월 15일 → 10월 6일"],
  ["SNAP-1", "9월 15일 · 첫 회차"],
] as const;
export const states = {
  todo: "할 일",
  in_progress: "진행 중",
  applied: "적용 완료",
} as const;
export type ActionState = keyof typeof states;
export const roundName = (id: string) =>
  id === "SNAP-1" ? "9월 15일" : id === "SNAP-2" ? "10월 6일" : id;
export type Query = Record<string, string | number | null | undefined>;

export function href(path: string, entries: Query = {}) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(entries))
    if (value !== undefined && value !== null && value !== "")
      query.set(key, String(value));
  return query.size ? path + "?" + query.toString() : path;
}

export function useLocation() {
  const path = usePathname();
  const search = useSearchParams();
  const values = Object.fromEntries(search.entries());
  const current = href(path, values);
  const round = values.round || "SNAP-2";
  const channel = values.channel || "";
  return {
    path,
    values,
    current,
    round,
    channel,
    patch: (changed: Query) => href(path, { ...values, ...changed }),
  };
}

export function backPath(raw: string | undefined, fallback: string) {
  if (!raw || !/^\/(?!\/)[\w/?=&%#.\-+]*$/.test(raw)) return fallback;
  try {
    const url = new URL(raw, "https://vivi.local");
    return url.origin === "https://vivi.local" &&
      /^\/(?:$|(?:topics|actions|recommendations|quality|observations|tracking|usage)(?:\/|$))/.test(
        url.pathname,
      )
      ? raw
      : fallback;
  } catch {
    return fallback;
  }
}

export async function api<T>(
  url: string,
  options: RequestInit = {},
): Promise<T> {
  const res = await fetch(url, {
    cache: "no-store",
    ...options,
    headers: {
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...options.headers,
    },
  }).catch((error: unknown) => {
    if (error instanceof TypeError) {
      throw new Error(
        "서버에 연결할 수 없습니다. 연결을 확인하고 다시 시도해 주세요.",
      );
    }
    throw error;
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as {
      message?: string;
      fields?: { field: string; message: string }[];
    } | null;
    const detail = body?.fields
      ?.map((f) => f.message)
      .filter(Boolean)
      .join(" · ");
    throw new Error(
      [
        body?.message || "요청을 처리하지 못했습니다 (" + res.status + ").",
        detail,
      ]
        .filter(Boolean)
        .join(" "),
    );
  }
  return res.json() as Promise<T>;
}

export function useResource<T>(url: string) {
  const [record, setRecord] = useState<{
    url: string;
    data?: T;
    error?: string;
  } | null>(null);
  const [version, setVersion] = useState(0);
  const refresh = useCallback(() => setVersion((v) => v + 1), []);
  const retry = useCallback(() => {
    setRecord(null);
    refresh();
  }, [refresh]);
  useEffect(() => {
    const ctl = new AbortController();
    api<T>(url, { signal: ctl.signal })
      .then((data) => {
        if (!ctl.signal.aborted) setRecord({ url, data });
      })
      .catch((e: Error) => {
        if (!ctl.signal.aborted) setRecord({ url, error: e.message });
      });
    return () => ctl.abort();
  }, [url, version]);
  return {
    data: record?.url === url ? record.data : undefined,
    error: record?.url === url ? record.error : undefined,
    retry,
    refresh,
  };
}

export function Resource<T>({
  source,
  children,
}: {
  source: ReturnType<typeof useResource<T>>;
  children: (data: T) => ReactNode;
}) {
  if (source.error)
    return (
      <div className="notice" role="alert">
        <strong>데이터를 불러오지 못했습니다</strong>
        <p>{source.error}</p>
        <button className="button" onClick={source.retry}>
          다시 시도
        </button>
      </div>
    );
  if (source.data === undefined)
    return (
      <div className="loading" role="status">
        <span className="spinner" />
        불러오는 중…
      </div>
    );
  return <>{children(source.data)}</>;
}

export function PageTitle({
  title,
  description,
  back,
  backLabel,
  children,
}: {
  title: string;
  description?: string;
  back?: string;
  backLabel?: string;
  children?: ReactNode;
}) {
  return (
    <header className="page-title">
      {back && (
        <Link className="back" href={back}>
          ← {backLabel || "목록으로"}
        </Link>
      )}
      <div className="title-row">
        <h1>{title}</h1>
        {children}
      </div>
      {description && <p>{description}</p>}
    </header>
  );
}

export function Empty({
  title,
  children,
}: {
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="empty">
      <strong>{title}</strong>
      {children && <div>{children}</div>}
    </div>
  );
}

export function ScopeControls() {
  const loc = useLocation();
  return (
    <div className="filters">
      <div aria-label="AI 채널" className="segments">
        {["", ...channels].map((c) => (
          <Link
            key={c}
            href={loc.patch({ channel: c, page: null })}
            aria-current={loc.channel === c ? "page" : undefined}
            className={loc.channel === c ? "selected" : ""}
          >
            {c || "전체"}
          </Link>
        ))}
      </div>
      <RoundSelect
        round={loc.round}
        onHref={(round) => loc.patch({ round, page: null })}
      />
    </div>
  );
}

export function RoundSelect({
  round,
  onHref,
}: {
  round: string;
  onHref: (id: string) => string;
}) {
  return (
    <details className="round-menu" key={round}>
      <summary>
        {roundChoices.find((r) => r[0] === round)?.[1] || "회차 선택"}{" "}
        <span>⌄</span>
      </summary>
      <div role="group" aria-label="수집 회차 선택">
        {roundChoices.map(([id, label]) => (
          <Link
            key={id}
            aria-current={round === id ? "page" : undefined}
            href={onHref(id)}
          >
            {label}
          </Link>
        ))}
      </div>
    </details>
  );
}

export function statusLabel(status: string) {
  return states[status as ActionState] ?? status;
}
export function formatDate(raw: string | null | undefined) {
  if (!raw) return "미지정";
  const d = new Date(raw);
  return isNaN(d.getTime())
    ? raw
    : new Intl.DateTimeFormat("ko-KR", {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        timeZone: "Asia/Seoul",
      }).format(d);
}
