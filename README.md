# VIVI · AI 검색 분석을 마케터의 다음 작업으로 연결해요

가상의 B2B SaaS 서비스인 **OrbitCRM**을 운영하는 마케터 상황을 떠올려 볼게요.  
9월에는 *“웹사이트 문의를 CRM 리드로 자동 등록하는 방법은?”*이라는 질문에 AI가 OrbitCRM을 추천했지만, 10월 답변에서는 감쪽같이 사라졌습니다. 단순히 “언급률이 떨어졌다”는 숫자만 보고서는 제품 소개 페이지를 고쳐야 할지, 문의 폼 연동 가이드를 보강해야 할지 결정하기 어렵습니다.

**VIVI**는 AI 검색 가시성 데이터를 실제 개선 행동(Action)으로 이어주는 워크스페이스입니다. 마케터가 **어떤 주제의 언급이 줄었는지 찾고 → 전후 AI 답변 원문과 인용 출처를 나란히 비교한 뒤 → 지금 당장 실행할 작업을 골라 등록하고 추적**할 수 있도록 설계했습니다.

---

## 한눈에 보는 탐색 허브

프로젝트를 실행하기 전후로 기획·디자인, 웹 화면, API 문서, DB 상태, 심화 설계 문서를 바로 찾아갈 수 있도록 모았어요.

| 확인하고 싶은 항목 | 바로가기 | 설명 |
|---|---|---|
| **실제 동작 녹화 영상** | [**GitHub에서 바로 재생하기 (`docs/videos`)**](docs/videos/README.md) · [기능별 클립 표](#기능별-동작-녹화-영상) | 파일 다운로드 없이 GitHub 웹 플레이어에서 전체 데모와 4개 기능 클립을 바로 재생할 수 있어요. |
| **기획 · UI 디자인** | [데스크톱 첫 화면 (`주제 탐색`)](https://www.figma.com/design/XavhMQMv3Kd8Vj4HzJ7zW6/VIVI-%C2%B7-Discovery---Actions?node-id=105-112) · [전체 화면 보드](https://www.figma.com/design/XavhMQMv3Kd8Vj4HzJ7zW6/VIVI-%C2%B7-Discovery---Actions?node-id=103-2) · [레퍼런스 분석](https://www.figma.com/design/XavhMQMv3Kd8Vj4HzJ7zW6/VIVI-%C2%B7-Discovery---Actions?node-id=24-2) · [제품 기획](https://www.figma.com/design/XavhMQMv3Kd8Vj4HzJ7zW6/VIVI-%C2%B7-Discovery---Actions?node-id=27-2) | `VIVI · Discovery & Actions` 화면 설계와 참고 서비스(GSC·AthenaHQ·Ahrefs) 분석을 볼 수 있어요. |
| **로컬 웹 앱** | [`http://localhost:3000`](http://localhost:3000) | 주제 탐색, 원문·인용 비교, 작업 등록·관리를 직접 조작해 볼 수 있습니다. *(실행 후 접속)* |
| **대화형 API 문서 (Scalar)** | [`http://localhost:3000/docs`](http://localhost:3000/docs) | 브라우저에서 API 명세를 읽고 로컬 서버로 직접 요청을 보내 응답을 확인해요. *(실행 후 접속)* |
| **OpenAPI 3.1 원본 스펙** | [`http://localhost:3000/api/openapi.json`](http://localhost:3000/api/openapi.json) | 서버의 Zod 스키마에서 자동 생성되는 OpenAPI JSON 문서입니다. *(실행 후 접속)* |
| **DB 테이블 조회 (Drizzle)** | [`https://local.drizzle.studio`](https://local.drizzle.studio) | `db:studio` 실행 후 12개 테이블에 적재·저장된 데이터를 GUI로 살펴볼 수 있어요. |
| **심화 문서 3종** | [아키텍처·API](docs/architecture-and-api.md) · [데이터·품질·DB 모델](docs/data-and-quality.md) · [원가 최적화·검증 리포트](docs/cost-and-verification.md) | 코드 구현 원리, 테이블 사전, 비용 산식, 테스트 결과를 깊이 있게 다룹니다. |
| **과제 안내 원문** | [채용 과제 안내문(PDF)](버블쉐어%20개발자%20과제전형.pdf) · [제공 데이터셋 안내](VIVI_MVP_Sample_Dataset/README.md) | 과제 요구사항 원문과 합성 데이터셋(v2) 명세입니다. |

---

## 빠른 시작 (로컬 실행 가이드)

별도의 유료 AI API 키나 외부 계정 없이 바로 실행할 수 있어요. 가장 간편한 **Docker Compose 실행**을 권장하며, 코드를 수정하며 디버깅할 때는 **로컬 Node.js 개발 서버**를 사용할 수 있습니다.

### 방법 A · Docker Compose로 한 번에 실행하기 (권장)

Docker가 웹 앱과 PostgreSQL 데이터베이스를 함께 준비해 주므로 Node.js나 PostgreSQL을 따로 설치하지 않아도 돼요.

#### 1. 실행 환경을 확인해요
Git과 Docker Desktop(또는 Docker Compose)이 설치되어 있는지 확인합니다. ([Git 설치](https://git-scm.com/downloads/) · [Mac용 Docker](https://docs.docker.com/desktop/setup/install/mac-install/) · [Windows용 Docker](https://docs.docker.com/desktop/setup/install/windows-install/))

```sh
git --version
docker compose version
```

#### 2. 저장소를 받고 컨테이너를 실행해요
아래 명령어를 순서대로 입력합니다. 처음 실행할 때는 이미지 빌드와 패키지 설치로 잠시 시간이 걸릴 수 있어요.

```sh
git clone https://github.com/Vamos-Seungmin/vivi-bubbleshare.git
cd vivi-bubbleshare
cp .env.example .env
docker compose up --build -d
```

> [!TIP]
> 만약 macOS에서 **한글이 포함된 폴더 경로** 그대로 `docker compose up --build`를 실행하다가 Buildx 권한 오류(`additional privileges requested`)가 난다면, 아래 두 줄로 이미지를 먼저 빌드한 뒤 컨테이너를 띄워주세요. 자세한 원인은 [환경 문제 해결 가이드](docs/architecture-and-api.md#4-자주-겪는-환경-문제-해결-macos-한글-경로--colima)에 정리해 두었습니다.
> ```sh
> docker build -t vivi-bubbleshare-app .
> docker compose up -d --no-build
> ```

#### 3. 첫 화면이 잘 열리는지 확인해요
`docker compose logs app`에서 `Ready` 메시지가 보이면 [`http://localhost:3000`](http://localhost:3000)을 열어보세요.  
**주제 탐색** 화면에 15개 주제가 나타나고 상단에 **CRM 도입 · 7/15 → 1/15** 카드가 보이면 DB 마이그레이션과 예시 데이터 적재까지 모두 정상 완료된 상태입니다. ([첫 화면 스크린샷 보기](docs/images/topic-explorer.png))

- **종료할 때**: `docker compose down` (DB 볼륨 `pgdata`는 그대로 유지됩니다)
- **다시 켤 때**: `docker compose up -d` (이전에 등록해 둔 작업과 상태 이력을 이어서 볼 수 있어요)

### 방법 B · 로컬 Node.js 개발 서버로 실행하기

코드를 직접 수정하거나 로컬 터미널에서 스크립트를 바로 실행하고 싶다면 Node.js 24 환경에서 PostgreSQL만 Docker로 띄워 실행할 수 있습니다. (이미 Docker 앱 컨테이너가 떠 있다면 `docker compose stop app`으로 `3000`번 포트를 먼저 비워주세요.)

```sh
cp .env.example .env
docker compose up -d --wait db
npm ci
npm run db:migrate
npm run db:seed
npm run dev
```

---

## 기획·디자인 / API / DB / 코드 직접 확인하기

이 프로젝트가 어떻게 기획되었고, API와 DB, 코드가 실제로 어떻게 맞물려 돌아가는지 가장 빠르게 살펴보는 방법이에요.

### 1. 기획 · 디자인 및 서비스 레퍼런스 확인하기 (Figma)

화면 레이아웃과 정보 구조는 처음부터 백지에서 그리는 대신, 마케터들이 실제로 검색·AI 가시성 분석에 사용하는 **Google Search Console**, **AthenaHQ**, **Ahrefs**의 실사용 흐름을 먼저 뜯어보고 VIVI의 목적에 맞게 재구성했어요. 전체 기획 과정과 UI 설계는 Figma에서 바로 확인하실 수 있습니다.

- **핵심 Figma 페이지 바로가기**:
  - [데스크톱 첫 메인 화면 (`주제 탐색 · 전체 · 1`)](https://www.figma.com/design/XavhMQMv3Kd8Vj4HzJ7zW6/VIVI-%C2%B7-Discovery---Actions?node-id=105-112) · [데스크톱 전체 106개 화면 오버뷰](https://www.figma.com/design/XavhMQMv3Kd8Vj4HzJ7zW6/VIVI-%C2%B7-Discovery---Actions?node-id=103-2)
  - [제품 기획 · 판단과 우선순위 (`기획 의도 · 모델 선택`)](https://www.figma.com/design/XavhMQMv3Kd8Vj4HzJ7zW6/VIVI-%C2%B7-Discovery---Actions?node-id=28-2) · [기획 페이지 전체](https://www.figma.com/design/XavhMQMv3Kd8Vj4HzJ7zW6/VIVI-%C2%B7-Discovery---Actions?node-id=27-2)
  - [레퍼런스 서비스들 전체 보드](https://www.figma.com/design/XavhMQMv3Kd8Vj4HzJ7zW6/VIVI-%C2%B7-Discovery---Actions?node-id=24-2) · [실사용 레퍼런스 · 14개 흐름 목차](https://www.figma.com/design/XavhMQMv3Kd8Vj4HzJ7zW6/VIVI-%C2%B7-Discovery---Actions?node-id=51-282) · [데스크톱 설계 방향 도출](https://www.figma.com/design/XavhMQMv3Kd8Vj4HzJ7zW6/VIVI-%C2%B7-Discovery---Actions?node-id=25-2)

| 참고한 레퍼런스 서비스 | VIVI 기획·설계에 반영한 포인트 | Figma 섹션 바로가기 |
|---|---|---|
| **Google Search Console** | 기간 전후 성과 비교와 수집 오류·제외 사유를 지표 모수에서 투명하게 분리해 보여 주는 구조를 참고했습니다. | [실사용 흐름 분석](https://www.figma.com/design/XavhMQMv3Kd8Vj4HzJ7zW6/VIVI-%C2%B7-Discovery---Actions?node-id=51-179) |
| **AthenaHQ** | GEO(AI 검색 가시성) 도메인에서 프롬프트·응답 원문·인용 출처를 실행 액션과 연결하는 흐름을 참고했어요. | [실사용 흐름 분석](https://www.figma.com/design/XavhMQMv3Kd8Vj4HzJ7zW6/VIVI-%C2%B7-Discovery---Actions?node-id=51-85) · [화면 레퍼런스 섹션](https://www.figma.com/design/XavhMQMv3Kd8Vj4HzJ7zW6/VIVI-%C2%B7-Discovery---Actions?node-id=25-36) |
| **Ahrefs (Brand Radar)** | 자사·경쟁사 언급 점유율과 채널·주제별 필터 탐색 경험을 참고해 주제 탐색 테이블과 상세 비교 뷰를 다듬었습니다. | [실사용 흐름 분석](https://www.figma.com/design/XavhMQMv3Kd8Vj4HzJ7zW6/VIVI-%C2%B7-Discovery---Actions?node-id=51-2) · [Brand Radar 섹션](https://www.figma.com/design/XavhMQMv3Kd8Vj4HzJ7zW6/VIVI-%C2%B7-Discovery---Actions?node-id=25-79) |

- **VIVI 화면 설계에서 함께 보면 좋은 포인트**:
  - **일관된 주제 탐색 테이블**: 언급률 하락 폭이 큰 주제를 상단에 배치하고, 첫 수집 회차(`9월 15일`) 단독 조회와 두 회차 비교 조회(`9월 15일 → 10월 6일`) 모두 **동일한 `TopicTable` 뷰**를 유지하되 첫 회차는 비교 표본·이전 언급·차이만 `—`로 비워 혼란을 없앴습니다. ([첫 회차 테이블 보기](docs/images/first-round-table.png))
  - **내 작업 Drag & Drop 칸반 보드**: 상단의 `이번 회차 추천` 검토 영역과 하단의 3열(`할 일` · `진행 중` · `적용 완료`) 칸반 보드를 결합해 카드를 끌어다 놓으며 상태를 관리합니다. `적용 완료`에 놓을 때는 비가역 확정 안내 모달을 거쳐 적용일을 자동 기록합니다. ([칸반 보드 보기](docs/images/kanban-board.png))
  - **추천안 비교 & 데이터 품질 분리**: 전후 답변 원문·인용 출처를 나란히 배치하고, 수집 실패(`failed`)를 단순 ‘미언급’으로 오해하지 않도록 별도 배지와 필터 경로로 분리했습니다.

### 2. API 명세 확인 및 직접 실행해보기 (Scalar)

모든 API는 [contracts.ts](src/api/contracts.ts)에 정의한 **단일 Zod 스키마**로 요청·응답 런타임 검증과 OpenAPI 3.1 문서 생성을 동시에 처리합니다. 특히 문서를 읽기 쉽도록 **마케터의 실제 워크플로우 4단계(`x-tagGroups` · `tags`)**와 **PostgreSQL DB 스키마 4계층 위계(`L1` ➔ `L4` Models)**에 맞춰 그룹화해 두었어요. Scalar 번들을 앱 내부에서 직접 서빙하므로 오프라인에서도 동작합니다.

1. 앱을 실행한 상태에서 브라우저로 [`http://localhost:3000/docs`](http://localhost:3000/docs)에 접속해 주세요.
2. 왼쪽 사이드바에서 워크플로우 순서대로 정리된 4개 그룹(**`1. 주제 탐색 · 인사이트`** / **`2. 추천 검토 · 작업 관리`** / **`3. 수집 원문 · 품질 판정`** / **`4. 분석 실행 · 예산 한도`**) 중 확인하고 싶은 API를 선택합니다.
3. 우측의 **Test Request** 버튼을 누르면 실행 창이 열려요. 쿼리 조건이나 JSON 본문을 확인한 뒤 상단의 **Send** 버튼을 누르면 로컬 서버와 PostgreSQL을 거친 실제 응답(`200`, `201`, `202`, `400`, `404`, `409`)이 바로 표시됩니다.
4. 왼쪽 하단 **Models** 섹션을 열면 `L1_TopicSummary` ➔ `L2_Observation` ➔ `L3_Recommendation` ➔ `L4_ActionDetail` 순서로 DB 테이블의 상위·하위 참조 위계를 한눈에 확인하실 수 있습니다.

![워크플로우 4단계와 DB 스키마 4계층 위계로 구조화된 Scalar API 문서 화면](docs/images/scalar-topics.png)

- 원본 OpenAPI 스펙이 필요하면 [`http://localhost:3000/api/openapi.json`](http://localhost:3000/api/openapi.json)에서 확인하실 수 있어요.
- 11개 전체 API 목록과 상태 코드 규칙은 [시스템 아키텍처와 API 가이드](docs/architecture-and-api.md#api-엔드포인트와-요청응답-계약)에 정리되어 있습니다.

### 3. DB 상태와 스키마 확인하기 (Drizzle ORM & Studio)

데이터베이스 스키마(12개 테이블)와 마이그레이션은 **Drizzle ORM**([schema.ts](src/db/schema.ts), [drizzle.config.ts](drizzle.config.ts))으로 관리합니다. 웹 화면에서 작업을 등록하거나 상태를 바꾼 뒤 실제 DB 테이블에 어떻게 저장됐는지 **Drizzle Studio**로 편하게 확인해 보세요.

#### GUI로 테이블 살펴보기 (Drizzle Studio)
실행 방식에 맞춰 아래 명령어 중 하나를 터미널에 입력합니다.

```sh
# Docker Compose로 실행 중일 때 (Node.js 미설치 환경에서도 바로 동작해요)
docker compose exec app npm run db:studio

# 로컬 Node.js 개발 환경일 때
npm run db:studio
```

명령어를 실행한 뒤 브라우저에서 [`https://local.drizzle.studio`](https://local.drizzle.studio)를 열면 PostgreSQL에 적재된 12개 테이블을 표 형태로 조회할 수 있습니다.
- **초기 적재 원본 확인**: `brands`(5행), `topics`(15행), `questions`(75행), `observations`(456행), `mentions`(976행), `sources`(49행), `citations`(1,118행)
- **분석·추천 결과 확인**: `topic_analyses`, `insights`, `recommended_actions`
- **사용자 작업 저장 확인**: 앱에서 추천안을 작업으로 등록하거나 상태를 바꾸고 새로고침하면 `actions`와 `action_events` 테이블에 행이 실시간으로 기록되는 모습을 볼 수 있어요.

#### 주요 DB 관리 스크립트 및 SQL 뷰 조회
- `npm run db:migrate`: `drizzle/` 폴더의 SQL 마이그레이션(12개 테이블 + `v_observation_quality` 품질 판정 뷰)을 반영합니다.
- `npm run db:seed`: 샘플 데이터셋 원본과 초기 시연용 분석 결과를 중복 없이(멱등하게) 적재합니다.
- Drizzle Studio는 테이블 중심으로 표시하므로, 읽기 전용 SQL 뷰(`v_observation_quality`)의 집계 결과까지 직접 쿼리해 보고 싶다면 아래 명령어로 확인하실 수 있어요.

```sh
docker compose exec db psql -U vivi -d vivi -c "SELECT included, exclusion_reason, count(*) FROM v_observation_quality GROUP BY 1, 2 ORDER BY 1 DESC, 3 DESC;"
```

### 4. 코드베이스 구조 한눈에 보기

프론트엔드 화면과 백엔드 API를 하나의 Next.js(App Router) 프로젝트로 묶어 한 주소에서 시연과 검증이 모두 가능하도록 구성했습니다.

```text
.
├── src/
│   ├── app/
│   │   ├── [[...view]]/page.tsx   # 프론트엔드 워크스페이스 진입 라우트
│   │   ├── api/                   # REST API Route Handlers (topics, observations, analyses, recommendations, actions, usage, openapi.json)
│   │   └── docs/                  # 오프라인 번들 기반 Scalar API 문서 라우트 (/docs)
│   ├── api/                       # Zod 요청·응답 계약(contracts.ts), 엔드포인트 레지스트리, 공통 핸들러, OpenAPI 생성기
│   ├── domain/                    # 핵심 비즈니스 로직 (주제 비교, 분석·추천 생성, 작업 상태 전이, 원가·예산 판정)
│   ├── db/                        # PostgreSQL 커넥션 풀, Drizzle 12개 테이블 스키마(schema.ts), 트랜잭션 헬퍼, 시드 적재
│   └── components/                # 화면별 React 클라이언트 컴포넌트 (주제 탐색, 작업 보드·상세, 관측 원문·품질·사용량)
├── drizzle/                       # SQL 마이그레이션 파일 (0000_product.sql, 0001_quality.sql 품질 판정 뷰)
├── scripts/                       # 마이그레이션·시드 실행기, HTTP 스키마 통합 테스트(test-api.mjs), 1,000회 비용 재현(replay-cost.ts)
└── VIVI_MVP_Sample_Dataset/       # 과제 제공 합성 데이터셋 원본 (JSON/CSV 및 단가·성능 가정)
```

---

## 기능별 동작 녹화 영상

로컬에서 앱을 띄우거나 영상 파일을 내려받지 않아도, GitHub 웹 화면에서 곧장 재생할 수 있도록 `ego-browser`로 구동 화면(`1440×900 · 30fps`)을 녹화해 두었어요. 아래 플레이어에서 **전체 통합 데모 영상**을 바로 재생하거나, [**데모 영상 전용 페이지 (`docs/videos/README.md`)**](docs/videos/README.md)로 이동해 5개 클립을 모두 웹 플레이어로 확인하실 수 있습니다.

https://github.com/user-attachments/assets/00e90e5a-b939-4599-a31c-513d7976ecc8

| 녹화 영상 (`30fps`) | 분량 | 바로 재생 / 원본 파일 | 시연하는 과제 PDF 요구사항 및 주요 동작 |
|---|---:|---|---|
| **00 · 전체 통합 데모 영상** | `1분 15초` | [**웹에서 바로 재생**](docs/videos/README.md#00--전체-통합-데모-영상-1분-15초) · [MP4](docs/videos/00-vivi-full-demo.mp4) | 아래 네 가지 30fps 클립을 처음부터 끝까지 하나로 이어 붙인 전체 워크스루 영상입니다. |
| **01 · 주제 탐색 · 일관된 테이블 뷰 · 빈 상태 복구** | `13초` | [**웹에서 바로 재생**](docs/videos/README.md#01--주제-탐색--일관된-테이블-뷰--빈-상태-복구-13초) · [MP4](docs/videos/01-topic-discovery-and-filters.mp4) | **`01 해결할 문제` · `02 프론트엔드/공통 품질`** — 언급률 하락 폭순 정렬(`CRM 도입 7/15 → 1/15`), 빈 검색 결과 안내와 즉시 초기화, **첫 회차 단독 조회 시에도 동일한 `TopicTable` 유지(`—` 빈 칸 표시)**, 리드 관리 상세 진입을 보여 줍니다. |
| **02 · 근거 대조 · 칸반 Drag & Drop · 확정 모달 · 재시작** | `22초` | [**웹에서 바로 재생**](docs/videos/README.md#02--근거-대조--칸반-drag--drop--확정-모달--재시작-복원-22초) · [MP4](docs/videos/02-evidence-and-action-lifecycle.mp4) | **`02 백엔드/핵심 흐름` · `03 자율 문제 해결`** — 3종 추천안(`Q066`·`Q068`·`Q070`) 비교, `Q068` 전후 원문·인용 대조, 잘못된 URL(`ftp://`) 검증 오류, 작업 등록(`201`) → **칸반 Drag & Drop(`할 일` → `진행 중` → `적용 완료` 확정 확인 모달)** → **실제 `docker compose restart app` 재기동 후 복원**까지 담았습니다. |
| **03 · 데이터 품질 정제 · 원가 계산 · 캐시 재사용** | `22초` | [**웹에서 바로 재생**](docs/videos/README.md#03--데이터-품질-정제--원가-계산--캐시-재사용-22초) · [MP4](docs/videos/03-data-quality-and-cost-optimization.mp4) | **`04 비용 최적화` · `06 데이터 품질 검증`** — `456건 → 430건` 제외 사유 분리, `OBS0127` 요약값 불일치 자동 보정, `OBS0187` 실패 관측 분리, 월 원가(`$40.50 → $18.915` · 마진 `81.085%`) 및 신규 생성(`generated`) vs 캐시 재사용(`reused` · `1/48세트`) 동작을 시연합니다. |
| **04 · Scalar 대화형 API (워크플로우 · DB 위계 · 실시간 호출)** | `18초` | [**웹에서 바로 재생**](docs/videos/README.md#04--scalar-대화형-api-워크플로우--db-위계--실시간-호출-18초) · [MP4](docs/videos/04-scalar-api-live-requests.mp4) | **`02 백엔드 API` · `05 기술 조건`** — 워크플로우 4단계 그룹과 DB 스키마 4계층(`L1`~`L4`)으로 구조화된 `/docs` Scalar 콘솔에서 `GET /api/topics`, `GET /api/actions`(재시작 후 보존된 작업 JSON), `Models` 위계를 실시간 확인합니다. |

---

## 3분 대표 시연 가이드

앱을 띄운 뒤 아래 세 단계만 따라가 보면 VIVI의 핵심 흐름인 **문제 발견 → 근거 대조 및 작업 등록 → 편집·재시작 후 근거 복원**을 모두 경험할 수 있어요.

### 1단계 · 어떤 질문에서 우리 브랜드가 사라졌나요?

왼쪽 메뉴에서 **주제 탐색 → 리드 관리 → Perplexity**를 차례로 열어보세요. ([비교 화면 바로 열기](http://localhost:3000/topics/lead?round=SNAP-2&channel=Perplexity))  
9월 15일에는 같은 질문 5개 모두에서 OrbitCRM이 언급됐지만(`100%`), 10월 6일에는 단 한 번도 언급되지 않았습니다(`0%`). 상단의 **질문·답변 보기**를 누르면 개별 구매 질문별 원문 표로 바로 내려갈 수 있어요.

![리드 관리 주제의 Perplexity 답변에서 자사 언급률이 100%에서 0%로 떨어진 화면](docs/images/lead-comparison.png)

### 2단계 · 어떤 자료를 보고 무엇을 고치면 될까요?

아래쪽 **이 인사이트에서 시작할 작업** 섹션에는 서로 다른 질문과 인용 자료를 바탕으로 한 3가지 추천안이 준비되어 있어요.  
두 번째 추천안인 **문의 폼 연결 절차 보강하기 → 근거 확인 · 작업 준비**를 눌러보세요. 화면 아래 **답변 근거**에서 `Q068` 질문의 9월·10월 답변 원문과 각 답변이 실제로 인용한 출처를 나란히 읽을 수 있습니다. 확인을 마쳤다면 위쪽 **내 작업 준비**에서 작업명을 정하고 **내 작업에 등록**을 눌러주세요. ([등록 화면 스크린샷](docs/images/recommendation-draft.png))

![Q068의 이전 답변과 현재 답변을 나란히 보여 주고 추천에 사용한 인용을 표시한 화면](docs/images/citation-comparison.png)

### 3단계 · 칸반에서 상태를 옮기고 서버를 재시작해도 처음 근거가 남나요?

왼쪽 **내 작업** 메뉴([바로 열기](http://localhost:3000/actions))를 열면 상단에 **이번 회차 추천**이, 하단에 **할 일 · 진행 중 · 적용 완료** 3열 칸반 보드가 나타납니다. ([칸반 보드 스크린샷](docs/images/kanban-board.png))  
방금 등록한 카드를 마우스로 끌어 **진행 중** 열로 옮긴 뒤, 다시 **적용 완료** 열에 놓아 보세요. 재전이 불가 안내 모달에서 **적용 완료로 확정**을 누르면 오늘 날짜가 적용일로 자동 저장되고 카드가 잠금됩니다.  
그다음 터미널에서 `docker compose restart`로 컨테이너를 재시작하고 다시 작업을 열어보면, 칸반 상태와 진행 기록(`작업 등록 → 진행 중 → 적용 완료`)이 그대로 남아 있는 것은 물론, **답변 근거**에서 `Q068`의 전후 답변(`OBS0405 → OBS0408`)과 인용(`C00975 → C00983`), 설정 체크리스트 원안이 변함없이 복원됩니다.

![내 작업의 상단 추천 검토와 하단 3열 Drag & Drop 칸반 보드 화면](docs/images/kanban-board.png)

![컨테이너 재시작 뒤에도 최초 추천 원안과 적용 완료까지의 진행 기록이 보존된 화면](docs/images/saved-action.png)

---

## 자율 정의 기능 · 추천별 근거 스냅샷 보존

과제의 **03. 자율 문제 해결** 항목으로 직접 정의하고 구현한 기능은 **추천안마다 질문·전후 답변·선택 인용·기대 결과물을 불변 근거로 묶어 보관하는 구조**입니다.

- **해결하려는 문제**: “리드 관리 언급률이 100%에서 0%로 떨어졌다”는 지표만으로는 마케터가 제품 소개서를 고쳐야 할지, 연동 가이드를 써야 할지, 무료 체험 안내를 손봐야 할지 판단하기 어렵습니다. 또한 작업을 등록한 뒤 실무에 맞게 작업 제목을 고치거나 시간이 흐르면 *“처음에 왜 이 페이지를 고치기로 했지?”*라는 맥락이 쉽게 끊어집니다.
- **기대 가치**: 같은 주제 안에서도 성격이 다른 3가지 추천안에 각기 다른 구매 질문(`Q066`·`Q068`·`Q070`)과 실제 인용 출처, 최종 결과물을 연결해 마케터가 근거를 직접 비교하고 우선순위를 고를 수 있게 돕습니다.
- **가설과 검증 방법**: 추천 원안과 실행 작업을 분리해 연결(`recommended_actions` 1:1 `actions`)하고 수집·분석 시점의 근거를 스냅샷으로 저장하면, 담당자가 작업명이나 상태를 여러 번 바꾸고 서버를 재시작하더라도 최초 의사결정 근거를 온전히 복원할 수 있다고 보았습니다.
- **성공 기준 및 확인 결과**:
  1. 한 주제의 세 추천안이 각각 서로 다른 질문·인용 근거와 기대 결과물을 열어야 합니다. → 실제 앱과 API 테스트에서 `Q066`·`Q068`·`Q070` 각각의 근거 매핑을 확인했습니다.
  2. 등록한 작업의 제목과 상태를 수정하고 컨테이너를 재시작한 뒤에도 최초 추천 원안과 전후 답변·인용이 그대로 열려야 합니다. → 실제 브라우저 시연 및 자동화 통합 테스트(`npm run test:api`)에서 검증을 마쳤습니다.
  - *(후속 검증 지표)* 실제 마케터 조직에 도입할 때는 ‘세 추천안을 열람한 진단 중 하나 이상 실제 작업 등록으로 이어진 비율(채택률)’과 ‘근거 확인부터 작업 등록까지 걸린 의사결정 시간’으로 효과를 측정할 계획입니다.

---

## 데이터 처리 기준과 원가·품질 최적화 요약

### 1. 어떤 데이터를 분석에 포함하나요? (456건 → 430건 → 205쌍)

처음 실행할 때 적재되는 원본 JSON 6종(총 **2,679행**: 브랜드 5개, 질문 75개/15개 주제, 관측 456건, 언급 976건, 출처 49개, 인용 1,118건)에는 현실적인 수집 오류가 섞여 있어요. VIVI는 원본 기록을 삭제하지 않고 그대로 보존하되, 읽기 전용 SQL 뷰(`v_observation_quality`)에서 아래 기준으로 유효 표본을 가려냅니다.

- **유효 응답 선별 (`456건 → 430건`)**: 수집 실패(`5건`), 부분 수집·본문 잘림(`12건`), 언어 불일치(`3건`), 재수집으로 대체된 이전 시도(`6건`) 등 총 **26건**을 언급률 모수에서 제외합니다. 앱의 **데이터 품질** 메뉴에서 포함·제외 사유별 원문을 모두 열어볼 수 있어요. ([데이터 품질 화면](docs/images/quality-review.png))
- **요약값 불일치 보정**: 원본 `observations`의 요약 필드(`target_mentioned` 등)에 오류가 있는 사례(`OBS0127` 등 3건)가 있어, 집계할 때는 항상 실제 `mentions`·`citations` 상세 테이블을 기준으로 계산합니다.
- **공정한 전후 비교 (`205쌍`)**: 9월(유효 218건)과 10월(유효 212건)은 성공한 질문 구성이 조금씩 다릅니다. 언급률 변화(`delta_pp`)를 계산할 때는 **같은 질문·같은 채널에서 두 회차 모두 유효한 205쌍**만 짝지어 양쪽 분모를 똑같이 맞춥니다.
- **모의 분석기 동작 규칙**: 비교 가능한 쌍이 있고 자사 언급률이 하락했거나 현재 언급률이 50% 미만인 범위에서 3가지 추천 작업안을 생성합니다.

👉 5단계 제외 규칙과 12개 테이블 상세 스키마는 [데이터 품질 기준과 DB 모델](docs/data-and-quality.md)에서 확인하실 수 있어요.

### 2. 왜 분류에는 S, 진단에는 L, 초안에는 M을 쓰나요? ($40.50 → $18.915)

과제에서 주어진 비즈니스 제약은 **월 구독료 $100 · 고객당 월 분석 요청 1,000회 · 목표 매출총이익률 80% 이상(고객당 월 허용 원가 $20 이하)**입니다. 요청마다 중형 모델(`AI-M`)과 외부 API를 매번 호출하는 기준 구조는 월 **$40.50**(마진 `59.5%`)가 들어 목표를 넘기게 됩니다.

이를 해결하기 위해 **① 동일한 관측 근거에 대한 분석 결과 재사용(캐시)**과 **② 작업 성격에 맞춘 S·L·M 모델 티어 분리**를 적용했습니다. ([단가·성능 가정 원본](VIVI_MVP_Sample_Dataset/pricing_assumptions.json))

| 단계별 작업 | 선택한 티어와 단가 | 왜 이렇게 선택했나요? |
|---|---|---|
| **1. 응답 분류**<br>(언급·맥락 판별) | **AI-S** (`$0.003`/회) | 주 1회 수집이 5번 있는 달에는 **1,125회** 호출이 필요합니다. `M`(97%, 월 `$20.25`) 대신 `S`(94%, 월 `$3.375`)를 쓰면 정확도 차이는 `3%p`인 반면 분류비만으로 `$20` 예산을 초과하는 문제를 막고 비용을 **83.3% 절감**합니다. |
| **2. 원인 진단**<br>(우선 살펴볼 변화 판단) | **AI-L** (`$0.060`/회) | 진단 하나가 뒤따르는 초안 3개의 방향을 결정해요. 신규 진단 40건 기준 `M`에서 `L`로 높이면 월 **`$1.68`만 추가**하고 진단 정확도를 **81% → 92%(+11%p)**로 끌어올릴 수 있습니다. |
| **3. 액션 초안 생성**<br>(서로 다른 작업안 3개) | **AI-M × 3회** (`$0.054`/세트) | `L` 초안 1개(`$0.060`, 채택률 83%)보다 **10% 낮은 비용(`$0.054`)**으로 설명 수정안·설정 체크리스트·체험 시나리오 3가지를 제시합니다. 각 안의 채택(68%)이 독립이라면 하나 이상 채택될 기대 확률은 **96.72%**이며, 진단이 빗나갈 위험을 감안해도 실제 등록률이 **74.7%**만 넘으면 등록 1건당 초안 비용이 `L` 단독보다 유리해집니다. |

- **1,000회 재현 실험 결과**: 서로 다른 분석 범위 40개를 포함해 1,000회 요청을 실행(`npm run cost:replay`)한 결과 **신규 생성 40건 · 캐시 재사용 960건 · 대기 0건**으로 처리됐습니다. 고객당 월 원가는 **$40.50 → $18.915**로 **53.3%** 줄고, 매출총이익률은 **81.085%**를 달성했습니다. ([비용 화면 스크린샷](docs/images/monthly-cost.png))
- **예산 상한 보호 (`48세트`)**: 고정 인프라·수집·분류비(`$13.875`)를 제외하고 월 `$20` 안에서 새로 만들 수 있는 추천 세트는 최대 **48세트**(`$19.923`)입니다. 49번째 신규 범위 요청이 들어오면 예산을 넘기지 않도록 `202 Accepted`(`waiting`)를 반환하며, 이미 저장된 분석은 한도 도달 후에도 제한 없이 조회할 수 있습니다.

👉 고객 수·요청량 확장 시나리오와 상세 수식은 [원가·품질 최적화와 검증 리포트](docs/cost-and-verification.md)에 정리해 두었어요.

---

## 과제 요구사항 대조 및 검증 범위

과제 안내문의 요구사항별로 어디에서 어떻게 구현·검증했는지 바로 찾아볼 수 있는 요약표입니다.

| 과제 항목 | 해결 방식 요약 | 바로 확인하기 |
|---|---|---|
| **01 · 해결할 문제** | 언급률이 가장 크게 떨어진 주제를 먼저 보여 주고, 전후 답변·인용 비교부터 개선 작업 등록까지 한 흐름으로 연결했습니다. | [클립 01 재생](docs/videos/README.md#01--주제-탐색--일관된-테이블-뷰--빈-상태-복구-13초) · [주제 탐색 화면](docs/images/topic-explorer.png) · [웹 앱 열기](http://localhost:3000) |
| **02 · 프론트엔드 필수 기능** | 회차 간 일관된 `TopicTable`, 채널·검색 필터, 추천 검토, 그리고 **3열 Drag & Drop 칸반 보드(`적용 완료` 확정 확인 모달 포함)** UI를 구현했습니다. | [클립 01 재생](docs/videos/README.md#01--주제-탐색--일관된-테이블-뷰--빈-상태-복구-13초) · [칸반 보드](docs/images/kanban-board.png) · [화면 컴포넌트](src/components/) |
| **02 · 백엔드 & DB 영속성** | PostgreSQL에 작업(`actions`)과 상태 변경 이력(`action_events`)을 트랜잭션으로 함께 저장해 새로고침·컨테이너 재시작 뒤에도 그대로 복원됩니다. | [클립 02 재생](docs/videos/README.md#02--근거-대조--칸반-drag--drop--확정-모달--재시작-복원-22초) · [저장된 작업 화면](docs/images/saved-action.png) · [작업 도메인 코드](src/domain/actions.ts) |
| **02 · API 연동 & 공통 품질** | 로딩·빈 검색 결과 초기화·오류 시 입력 초안 유지 후 재시도를 지원하며, 서버는 잘못된 URL·적용일·상태 역전(`409`)을 엄격히 검증합니다. | [클립 02 재생](docs/videos/README.md#02--근거-대조--칸반-drag--drop--확정-모달--재시작-복원-22초) · [빈 검색 결과](docs/images/empty-search.png) · [HTTP 통합 테스트](scripts/test-api.mjs) |
| **03 · 자율 문제 해결** | 추천안마다 개별 질문·전후 답변·선택 인용·기대 결과물을 스냅샷으로 보존해 작업명·상태 변경 후에도 최초 근거를 복원합니다. | [클립 02 재생](docs/videos/README.md#02--근거-대조--칸반-drag--drop--확정-모달--재시작-복원-22초) · [Q068 근거 대조](docs/images/citation-comparison.png) · [데이터·근거 모델](docs/data-and-quality.md#3부--작업명을-바꿔도-왜-처음-근거가-남나요) |
| **04 · 원가·품질·규모 변화** | 근거 캐시와 S·L·M 티어 분리로 월 원가 `$18.915`(마진 `81.085%`) 및 48세트 예산 보호를 구현하고 1,000회 재현 스크립트로 검증했습니다. | [클립 03 재생](docs/videos/README.md#03--데이터-품질-정제--원가-계산--캐시-재사용-22초) · [비용 화면](docs/images/monthly-cost.png) · [원가·확장 분석](docs/cost-and-verification.md#1부--월-원가-계산과-모델-티어-최적화) |
| **05 · 기술 조건 & 문서화** | React 19 + TypeScript + Next.js(Node.js) + PostgreSQL(Drizzle)을 Docker Compose로 묶고, Figma·Scalar·Drizzle Studio 가이드를 갖췄습니다. | [클립 04 재생](docs/videos/README.md#04--scalar-대화형-api-워크플로우--db-위계--실시간-호출-18초) · [아키텍처·API](docs/architecture-and-api.md) · [Scalar 열기](http://localhost:3000/docs) |
| **06 · 검증 및 한계 설명** | OpenAPI 스키마 대조 테스트 5종, 2,679행 적재 전수 대조, 모바일·데스크톱 화면 검수를 통과했습니다. | [전체 데모 영상 재생](docs/videos/README.md) · [전체 검증 리포트](docs/cost-and-verification.md#2부--자동화-테스트와-재현-환경) |

### 완성 범위와 후속 과제

- **이번 MVP에서 완성·검증한 범위**: 두 수집 회차의 품질 필터링 및 공정 비교, 주제별 인사이트·3종 추천안 생성, 추천별 원문·인용 근거 스냅샷 보존, 작업 등록·편집·상태 이력 관리(재시작 후 복원), 월 예산 한도 제어, OpenAPI/Scalar 문서화 및 자동화 검증까지 포함합니다.
- **미구현 및 후속 검증 범위**: 현재는 단일 고객사(`OrbitCRM`)의 두 회차 합성 데이터와 규칙 기반 모의 분석기로 동작합니다. 여러 고객사 간 테넌트 권한 분리, 실시간 AI 채널 수집 스케줄러, 실제 유료 LLM 연동, 예산 대기(`waiting`) 요청의 익월 자동 큐 처리, 그리고 작업 적용일 이후 새 회차 수집을 통한 **적용 전후 언급률 재측정(`remeasured`)**과 실제 마케터 채택률 실험은 다음 단계 과제로 남겨 두었습니다.
