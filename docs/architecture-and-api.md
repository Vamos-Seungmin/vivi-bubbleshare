# 시스템 아키텍처와 API 가이드

이 문서에서는 VIVI의 화면과 서버, 데이터베이스가 어떻게 연결되어 동작하는지 살펴볼게요. 로컬 실행 옵션과 트러블슈팅 방법부터 11개 REST API 명세, 그리고 데이터 정합성을 지키기 위한 트랜잭션·동시성 설계까지 한눈에 확인하실 수 있습니다.

- **관련 문서**: [메인 README](../README.md) · [데이터 품질 기준과 DB 모델](data-and-quality.md) · [원가·품질 최적화와 검증 리포트](cost-and-verification.md)

---

## 전체 구조 한눈에 보기

평가자와 개발자가 한 주소(`http://localhost:3000`)에서 웹 화면 시연과 API 문서 실습을 모두 마칠 수 있도록 **Next.js(App Router) 단일 애플리케이션** 안에 React 클라이언트 화면과 Node.js 기반 Route Handler API를 함께 구성했습니다.

```mermaid
flowchart LR
    subgraph Client["브라우저 (localhost:3000)"]
        UI["React 19 워크스페이스 UI (src/components)"]
        SCALAR["Scalar 대화형 API 콘솔 (/docs)"]
    end

    subgraph Server["Next.js 16 서버 (Node.js 24)"]
        API["API Route Handlers (src/app/api)"]
        ZOD["Zod 단일 계약 · OpenAPI 3.1 생성 (src/api)"]
        DOMAIN["도메인 서비스 (src/domain)"]
        ORM["Drizzle ORM & node-postgres (src/db)"]
    end

    subgraph DB["PostgreSQL 18"]
        TABLES["12개 영속 테이블 (원본 · 분석 · 추천 · 작업 · 이력)"]
        VIEW["v_observation_quality (읽기 전용 품질 판정 뷰)"]
    end

    UI -->|"JSON 요청 · 응답"| API
    SCALAR -->|"OpenAPI 조회 & Test Request"| API
    API <--> ZOD
    API --> DOMAIN
    DOMAIN --> ORM
    ORM --> TABLES
    ORM --> VIEW
```

- **화면 코드**: [src/components/](../src/components/) (`workspace.tsx`, `topics.tsx`, `work.tsx`, `observations.tsx`, `shared.tsx`)
- **API 계약 및 라우트**: [src/api/](../src/api/) · [src/app/api/](../src/app/api/)
- **도메인 및 DB 계층**: [src/domain/](../src/domain/) · [src/db/](../src/db/)

---

## 실행 환경 상세 안내

### 1. Docker Compose 실행 (평가·시연 권장)

Docker Engine과 Docker Compose만 준비되어 있다면 호스트에 Node.js나 PostgreSQL을 따로 설치하지 않아도 돼요. 저장소 루트에서 아래 명령으로 실행합니다.

```sh
cp .env.example .env
docker compose up --build -d
```

- **컨테이너 시작 순서**: `db`(PostgreSQL 18.7)의 헬스체크가 통과되면 `app` 컨테이너가 시작되면서 자동으로 `npm run db:migrate`(테이블·뷰 생성) → `npm run db:seed`(원본 데이터 및 기본 분석 적재) → `next start`(프로덕션 서버 실행)를 차례대로 수행합니다. ([compose.yaml](../compose.yaml) · [Dockerfile](../Dockerfile))
- **영속성 확인하기**: 웹 화면([`http://localhost:3000`](http://localhost:3000))에서 작업을 하나 등록한 뒤 `docker compose restart`를 실행해 보세요. 컨테이너가 재시작된 뒤에도 `pgdata` 볼륨에 데이터가 보존되어 **내 작업**에서 수정한 제목과 상태, 최초 추천 근거를 그대로 다시 열 수 있습니다.
- **Docker 환경에서 Drizzle Studio 열기**: 앱 컨테이너가 실행 중일 때 `docker compose exec app npm run db:studio`를 실행하면 컨테이너의 `4983` 포트가 호스트의 `127.0.0.1:4983`으로 연결되어 [`https://local.drizzle.studio`](https://local.drizzle.studio)에서 바로 테이블을 조회할 수 있어요.
- **종료 및 재시작**: 잠시 끌 때는 `docker compose down`, 이전 DB 상태를 유지한 채 다시 켤 때는 `docker compose up -d`를 사용합니다.

### 2. 호스트 개발 서버 실행 (코드 수정·디버깅)

코드를 직접 고치며 빠른 새로고침(HMR)을 쓰고 싶다면 Node.js 24([.nvmrc](../.nvmrc)) 환경에서 PostgreSQL만 Docker로 띄우고 앱은 호스트에서 실행해 보세요. 이미 평가용 `app` 컨테이너가 떠 있다면 먼저 `docker compose stop app`으로 `3000`번과 `4983`번 포트를 비워줍니다.

```sh
cp .env.example .env
docker compose up -d --wait db
npm ci
npm run db:migrate
npm run db:seed
npm run dev
```

개발 서버가 켜진 상태에서 새 터미널을 열고 `npm run db:studio`를 실행하면 동일하게 Drizzle Studio를 사용할 수 있습니다.

### 3. 환경 변수 설정

[.env.example](../.env.example)에 기본값이 모두 준비되어 있어 포트 충돌이 없다면 수정 없이 그대로 쓰셔도 괜찮아요. Compose는 보안을 위해 노출 포트를 외부 네트워크가 아닌 로컬 루프백(`127.0.0.1`)에만 바인딩합니다.

| 변수명 | 기본값 | 역할 |
|---|---|---|
| `DATABASE_URL` | `postgresql://vivi:vivi_local@127.0.0.1:5432/vivi` | 호스트에서 실행하는 앱·스크립트·Drizzle Studio가 접속할 DB 주소입니다. *(컨테이너 내부 앱은 `compose.yaml`에서 `db:5432`로 자동 주입합니다.)* |
| `POSTGRES_PASSWORD` | `vivi_local` | PostgreSQL `vivi` 계정의 비밀번호입니다. 변경 시 `DATABASE_URL`도 함께 맞춰주세요. |
| `DB_PORT` | `5432` | 호스트에서 PostgreSQL 컨테이너에 접근할 포트입니다. |
| `APP_PORT` | `3000` | 호스트에서 웹 앱 및 Scalar 문서에 접근할 포트입니다. |
| `STUDIO_PORT` | `4983` | Docker `app` 컨테이너 내부에서 실행한 Drizzle Studio 게이트웨이 포트입니다. |

### 4. 자주 겪는 환경 문제 해결 (macOS 한글 경로 · Colima)

- **macOS 한글 폴더명에서 빌드 권한 오류가 날 때**: macOS의 한글이 포함된 폴더 경로에서 Docker Compose 5.5.1과 Buildx를 함께 실행하면 디렉터리 이름의 유니코드 정규화(NFD/NFC)를 서로 다르게 해석해 `additional privileges requested` 오류가 발생할 수 있어요. 영문 폴더명으로 클론하면 기본 명령이 바로 동작하며, 한글 경로를 그대로 유지하고 싶다면 저장소 루트에서 이미지를 직접 빌드한 뒤 시작해 주세요.
  ```sh
  docker build -t vivi-bubbleshare-app .
  docker compose up -d --no-build
  ```
- **Colima 사용 시 소켓 연결을 찾지 못할 때**: 먼저 `colima start`로 런타임을 깨우고 `docker context show`로 현재 컨텍스트를 확인해 보세요. 기본 컨텍스트로 잡혀 있어 연결 오류가 난다면 터미널에서 `export DOCKER_CONTEXT=colima`를 실행한 뒤 다시 시도하면 해결됩니다.

---

## API 엔드포인트와 요청·응답 계약

### 전체 API 목록 (워크플로우 4단계 그룹)

화면의 모든 기능은 아래 11개 HTTP API를 통해서만 데이터를 읽고 변경합니다. Scalar 문서([`/docs`](http://localhost:3000/docs))에서도 실제 사용 흐름에 맞춰 동일한 **2개 영역(`마케터 의사결정 워크플로우` / `원문 품질 검증 · 원가 제어`) · 4개 단계 태그**로 묶어 보여 줍니다. ([엔드포인트 정의](../src/api/endpoints.ts))

| 워크플로우 그룹 | 메서드 · 경로 | 하는 일과 연결 DB 계층 | 응답 코드 |
|---|---|---|---|
| **1. 주제 탐색 · 인사이트** | `GET /api/topics` | 회차·채널 조건에 맞는 15개 주제의 유효 응답·언급 수와 하락 폭(`delta_pp`)을 계산합니다. (`topics + v_observation_quality`) | `200`, `400`, `404`, `500` |
| **1. 주제 탐색 · 인사이트** | `GET /api/topics/{topic_id}` | 특정 주제의 채널별 요약, 비교 가능한 질문 쌍, 인사이트와 3종 추천안을 반환합니다. (`topic_analyses ➔ insights ➔ recommended_actions`) | `200`, `400`, `404`, `500` |
| **2. 추천 검토 · 작업 관리** | `GET /api/recommendations/{recommendation_id}` | 선택한 추천 원안의 제안 배경·결과물·실행 단계와 전후 관측·인용 포인터를 조회합니다. (`recommended_actions`) | `200`, `400`, `404`, `500` |
| **2. 추천 검토 · 작업 관리** | `POST /api/actions` | 추천안을 내 작업으로 등록합니다. 최초 등록은 `201`을, 중복 요청은 기존 작업과 `200`을 멱등 반환합니다. (`actions + action_events`) | `201`, `200`, `400`, `404`, `500` |
| **2. 추천 검토 · 작업 관리** | `GET /api/actions` | 등록한 작업 목록을 최신순 조회하며 상태(`todo`, `in_progress`, `applied`) 필터를 지원합니다. (`actions`) | `200`, `400`, `404`, `500` |
| **2. 추천 검토 · 작업 관리** | `GET /api/actions/{action_id}` | 작업의 현재 정보와 함께 최초 추천 원안, 주제 인사이트, 상태 이력(`events`)을 복원합니다. (`actions ⋈ recommended_actions ⋈ action_events`) | `200`, `400`, `404`, `500` |
| **2. 추천 검토 · 작업 관리** | `PATCH /api/actions/{action_id}` | 작업명·대상 URL·상태·적용일을 수정합니다. 이미 `applied`된 작업을 되돌리려 하면 `409`로 차단합니다. (`actions + action_events`) | `200`, `400`, `404`, `409`, `500` |
| **3. 수집 원문 · 품질 판정** | `GET /api/observations` | 수집 회차, 주제, 채널, 집계 포함 여부(`included`), 제외 사유, 품질 신호, 검색어로 관측 기록을 필터링합니다. (`v_observation_quality`) | `200`, `400`, `404`, `500` |
| **3. 수집 원문 · 품질 판정** | `GET /api/observations/{observation_id}` | 응답 본문, 품질 판정 신호, 원본 요약값 대조, 브랜드 언급(`mentions`)과 인용 출처(`citations`) 상세를 조회합니다. | `200`, `400`, `404`, `500` |
| **4. 분석 실행 · 예산 한도** | `POST /api/analyses` | 범위를 분석합니다. 동일 근거 캐시가 있으면 재사용(`reused`)하고, 월 48세트 한도 초과 시 대기(`202 waiting`)를 반환합니다. (`topic_analyses`) | `200`, `202`, `400`, `404`, `500` |
| **4. 분석 실행 · 예산 한도** | `GET /api/usage` | 이번 달(서울 시간 기준 `YYYY-MM`) 새로 생성한 추천 분석 세트 수(`generated`)와 월 상한(`limit: 48`)을 반환합니다. | `200`, `400`, `404`, `500` |

### Zod 스키마 기반 단일 계약과 Scalar 계층화 연동

요청 검증 규칙과 API 문서가 따로 놀지 않도록 [contracts.ts](../src/api/contracts.ts) 하나를 중심에 두었습니다.

1. **엄격한 입력 검증 (`400 INVALID_INPUT`)**: 경로 변수, 쿼리 문자열, JSON 본문 모두 `z.strictObject`로 정의해 선언되지 않은 필드나 중복 쿼리 키, 공백만 있는 작업명, `http(s)://`가 아닌 잘못된 URL, 존재하지 않는 날짜(`2026-02-30` 등)를 요청 입구에서 걸러냅니다. ([handler.ts](../src/api/handler.ts))
2. **출력 응답 검증 (`500 SERVER_ERROR`)**: 서버가 응답을 내려보내기 직전에도 같은 Zod 스키마로 `safeParse`를 수행합니다. 덕분에 문서에 약속하지 않은 상태 코드나 깨진 응답 형식이 클라이언트로 나가지 않습니다.
3. **워크플로우·DB 계층이 반영된 오프라인 Scalar 콘솔 (`/docs`)**: [openapi.ts](../src/api/openapi.ts)가 `x-tagGroups`(워크플로우 영역 구분)와 `L1`~`L4` 접두사를 붙인 DB 스키마 위계 모델(`L1_TopicSummary` ➔ `L2_ObservationDetail` ➔ `L3_Recommendation` ➔ `L4_ActionDetail`)을 정렬해 OpenAPI 3.1 명세([`/api/openapi.json`](http://localhost:3000/api/openapi.json))를 생성합니다. 외부 CDN이 없는 오프라인 환경에서도 [`http://localhost:3000/docs`](http://localhost:3000/docs)를 열어 모든 API를 구조적으로 탐색하고 테스트해 볼 수 있어요.

---

## 데이터 저장 방식과 동시성·예외 처리

### Drizzle ORM과 Raw SQL의 역할 분담

생산성과 정밀한 DB 제어를 모두 챙기기 위해 **Drizzle ORM**과 **PostgreSQL Raw SQL(`pg`)**을 각자의 강점에 맞춰 함께 사용했습니다.

- **Drizzle ORM이 맡는 영역**:
  - 12개 전체 테이블의 타입 안전 스키마 및 제약 조건 정의 ([src/db/schema.ts](../src/db/schema.ts))
  - SQL 마이그레이션 실행 ([scripts/db-migrate.ts](../scripts/db-migrate.ts)) 및 Drizzle Studio 테이블 탐색 ([drizzle.config.ts](../drizzle.config.ts))
  - 작업 목록 조회(`listActions`)와 중복 충돌 처리를 포함한 작업 생성 트랜잭션(`createAction`) ([src/domain/actions.ts](../src/domain/actions.ts))
- **Raw SQL(`pg`)이 맡는 영역**:
  - 다중 CTE와 윈도우 함수(`first_value() OVER (...)`)가 결합된 읽기 전용 품질 판정 뷰 조회 ([0001_quality.sql](../drizzle/0001_quality.sql), [observations.ts](../src/domain/observations.ts))
  - 트랜잭션 격리 수준 지정(`SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY`), 행 단위 배타 잠금(`SELECT ... FOR UPDATE`), 그리고 동시 실행 직렬화를 위한 PostgreSQL Advisory Lock(`pg_advisory_xact_lock`) ([actions.ts](../src/domain/actions.ts), [analysis.ts](../src/domain/analysis.ts))

### 트랜잭션·멱등성·상태 전이 보호

실제 사용 환경에서 버튼을 빠르게 두 번 누르거나 여러 요청이 겹쳐도 데이터가 깨지지 않도록 다음과 같은 보호 장치를 두었습니다.

- **작업과 이력의 원자적 저장**: 작업을 처음 만들 때(`actions` + `created` 이벤트)와 상태를 바꿀 때(`actions` + `status_changed` 이벤트) 항상 하나의 트랜잭션 안에서 처리합니다. 둘 중 하나만 반영되는 반쪽 저장이 일어나지 않아요.
- **동시 중복 등록 멱등성 (`201` / `200`)**: `actions.recommendation_id`에 `UNIQUE` 제약을 걸고 `ON CONFLICT DO NOTHING`으로 처리합니다. 같은 추천안에 등록 요청 두 개가 동시에 들어오면 먼저 도착한 요청은 새 작업을 만들고 `201`을, 뒤따른 요청은 방금 만들어진 같은 작업을 읽어 `200`을 돌려줍니다.
- **행 잠금 기반 상태 전이 검증 (`409`)**: `PATCH /api/actions/{action_id}`는 먼저 `SELECT ... FOR UPDATE`로 대상 행을 잠근 뒤 상태를 검사합니다. 똑같은 상태로 중복 요청을 보내면 불필요한 중복 이력을 남기지 않고 현재 상태를 그대로 반환하며, 이미 `applied`(적용 완료)로 확정된 작업을 이전 상태로 되돌리려 하면 `409` 오류를 반환합니다.
- **작업 상세의 일관된 스냅샷 읽기**: `GET /api/actions/{action_id}`는 `REPEATABLE READ` 읽기 전용 트랜잭션 안에서 작업 본문, 추천 원안, 상태 이력을 조회하므로 조회 도중 다른 요청이 상태를 바꾸더라도 앞뒤가 어긋나지 않은 일관된 시점의 데이터를 보여 줍니다.
- **예산 한도 동시성 직렬화**: 신규 분석 요청(`POST /api/analyses`)은 `pg_advisory_xact_lock(hashtext('vivi:analysis-budget'))` 잠금 안에서 캐시 적중 여부와 월간 생성 건수를 확인해, 동시 요청이 몰려도 월 48세트 예산 상한을 정확히 지킵니다.

참고한 주요 공식 문서는 아래 링크에서 더 살펴보실 수 있어요.  
[Next.js Route Handlers](https://nextjs.org/docs/app/getting-started/route-handlers) · [Drizzle ORM PostgreSQL](https://orm.drizzle.team/docs/get-started/postgresql-new) · [zod-to-openapi](https://github.com/asteasolutions/zod-to-openapi) · [Scalar API Reference](https://github.com/scalar/scalar)
