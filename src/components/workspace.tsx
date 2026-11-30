"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { TopicList, TopicPage } from "./topics";
import { ActionsPage, ActionPage, RecommendationPage } from "./work";
import { ObservationList, ObservationPage, Operations } from "./observations";

const navigation = [
  ["/", "주제 탐색"],
  ["/actions", "내 작업"],
  ["/observations", "질문·답변 원문"],
  ["/quality", "데이터 품질"],
  ["/usage", "수집·사용량"],
] as const;

function activeNav(path: string, link: string) {
  if (link === "/") return path === "/" || path.startsWith("/topics");
  if (link === "/actions")
    return path.startsWith("/actions") || path.startsWith("/recommendations");
  return path.startsWith(link);
}

export function Workspace() {
  const path = usePathname();
  const [menu, setMenu] = useState(false);
  useEffect(() => {
    setMenu(false);
  }, [path]);
  const [section, id, extra] = path.split("/").filter(Boolean);
  let content;
  if (!extra && (!section || section === "topics"))
    content = id ? <TopicPage id={id} /> : <TopicList />;
  else if (!extra && section === "actions")
    content = id ? <ActionPage id={id} /> : <ActionsPage />;
  else if (!extra && section === "recommendations" && id)
    content = <RecommendationPage id={id} />;
  else if (!extra && section === "observations")
    content = id ? <ObservationPage id={id} /> : <ObservationList />;
  else if (!id && (section === "quality" || section === "usage"))
    content = <Operations mode={section} />;
  else
    content = (
      <section className="notice">
        <h1>페이지를 찾을 수 없습니다</h1>
        <Link href="/">주제 탐색으로</Link>
      </section>
    );

  return (
    <div className="workspace">
      <a className="skip" href="#content">
        본문으로 이동
      </a>
      <aside className="sidebar">
        <div className="brand-row">
          <div>
            <Link className="wordmark" href="/">
              VIVI
            </Link>
            <p>
              OrbitCRM <span>/</span> 워크스페이스
            </p>
          </div>
          <button
            type="button"
            className="menu-toggle"
            aria-expanded={menu}
            aria-controls="workspace-nav"
            onClick={() => setMenu(!menu)}
          >
            {menu ? "메뉴 닫기" : "메뉴 열기"}
          </button>
        </div>
        <nav
          id="workspace-nav"
          className={menu ? "expanded" : ""}
          aria-label="워크스페이스 탐색"
        >
          {navigation.map(([to, label], i) => (
            <div key={to}>
              {i === 2 && <p className="nav-group">데이터 관리</p>}
              <Link
                className={activeNav(path, to) ? "active" : ""}
                aria-current={activeNav(path, to) ? "page" : undefined}
                href={to}
                onClick={() => setMenu(false)}
              >
                {label}
              </Link>
            </div>
          ))}
        </nav>
      </aside>
      <main id="content" tabIndex={-1} className="content">
        <div className="stage" key={path}>
          {content}
        </div>
      </main>
    </div>
  );
}
