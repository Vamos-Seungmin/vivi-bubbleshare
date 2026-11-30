# VIVI · 데이터 모델과 품질 기준

이 문서는 OrbitCRM 마케터를 위한 VIVI의 개발 전 명세다. 화면과 사용자 흐름은 [Figma 데스크톱 설계](https://www.figma.com/design/XavhMQMv3Kd8Vj4HzJ7zW6/VIVI?node-id=103-2)를 기준으로 한다. 아래 12개 테이블과 뷰는 PostgreSQL·Drizzle 구현을 위한 설계다. 현재 이 폴더에서 검산할 수 있는 것은 제공 데이터와 집계 결과다. [제공 자료 설명](VIVI_MVP_Sample_Dataset/README.md) · [원본 키](VIVI_MVP_Sample_Dataset/manifest.json)

**대표 검수 경로.** 주제 탐색에서 두 회차 모두 유효한 동일 질문·채널의 언급률 하락 폭을 비교한다. 두 회차의 유효 응답은 각각 218건과 212건이며, 전후 비교가 가능한 조합은 205쌍이다. 리드 관리의 전체 언급은 8/15에서 5/15로, Perplexity는 5/5에서 0/5로 변했다. 마케터는 Q066의 두 답변 OBS0393·OBS0396과 인용을 읽고, 세 추천안의 근거·결과물을 비교한 뒤 작업명과 대상 URL을 정해 등록한다. [질문별 근거](https://www.figma.com/design/XavhMQMv3Kd8Vj4HzJ7zW6/VIVI?node-id=151-3854) · [추천안 비교](https://www.figma.com/design/XavhMQMv3Kd8Vj4HzJ7zW6/VIVI?node-id=106-291)

| 마케터가 묻는 것 | 답 |
|---|---|
| 무엇을 수정할 수 있나? | 추적 브랜드·주제·질문을 관리하고, 선택한 추천안을 내 작업으로 등록해 상태를 바꾼다. 답변 원문·언급·출처·인용은 읽기 전용이다. |
| 왜 원문은 456건인데 분석 표본은 430건인가? | 두 회차의 모든 시도를 보관했다. 한국어 기본 집계에서 실패 5건, 부분 수집 12건, 언어 불일치 3건, 앞선 유효 시도 6건을 제외했다. OrbitCRM을 언급한 유효 응답은 **136/430건(31.6%)**이다. |
| 질문이 바뀌면 예전 작업의 근거는 어디에 남나? | 작업에서 선택한 추천안, 상황 인사이트, 날짜별 주제 분석 기록을 따라간다. 기록에 고정한 질문 문구와 응답 ID로 당시 원문을 연다. |

## 개발 전 확정 사항

### 앱과 로컬 실행 환경

마케터 화면은 Next.js App Router의 React·TypeScript로 구현하고, 같은 앱의 Node.js Route Handler에서 API를 제공한다. PostgreSQL에는 `pg` 드라이버와 Drizzle ORM으로 연결하고, Drizzle 마이그레이션에서 아래 12개 테이블과 품질 뷰를 관리한다. 구현 착수일에 상호 호환되는 최신 안정 버전을 확인해 패키지 잠금 파일과 PostgreSQL 이미지 버전을 고정하고 Node 실행 버전도 기록한다.

| 실행 대상 | 프로세스와 데이터 | 실행 확인 기준 |
|---|---|---|
| 개발자 | 호스트에서 Next.js 개발 서버를 실행하고 Docker Compose로 PostgreSQL만 기동한다. 호스트용 `DATABASE_URL`은 공개한 로컬 DB 포트를 가리킨다. | 소스 수정 후 화면·API 변경을 확인하고 동일 DB에서 마이그레이션과 시드를 반복할 수 있다. |
| 평가자 | Docker Compose의 `app`(Next.js)과 `db`(PostgreSQL) 두 컨테이너로 실행한다. 앱은 Compose의 DB 서비스명으로 접속하고 PostgreSQL 데이터는 named volume에 저장한다. | 빈 DB에서 마이그레이션·시드 후 화면과 API를 열고, 볼륨을 유지한 채 두 컨테이너를 재시작해 작업과 이력을 복원한다. |

두 실행 모드는 같은 Compose 구성, PostgreSQL named volume, Drizzle 마이그레이션과 시드를 사용한다. 구현 후 검증한 설치 명령, 환경 변수 예시, 마이그레이션·시드·기동 순서, 접속 주소를 이 절에 기록한다.

### API 요청·응답 계약

각 Route Handler의 경로 변수·쿼리·요청 본문, 상태 코드별 성공·오류 응답을 Zod 스키마로 정의한다. 서버는 입력을 검증한 뒤 서비스를 호출하고 응답도 해당 스키마로 검증한다. 동일한 Zod 스키마와 HTTP 메서드·경로·상태 코드를 `@asteasolutions/zod-to-openapi`에 등록하고 OpenAPI 3.1 문서를 생성해 `GET /api/openapi.json`으로 제공한다. 같은 Next.js 앱의 `/docs`는 이 문서를 읽는 Scalar API Reference 화면이며 평가자가 브라우저에서 실제 API를 호출하는 진입점이다. [Next.js Route Handlers](https://nextjs.org/docs/app/getting-started/route-handlers) · [Zod 기반 OpenAPI 생성기](https://github.com/asteasolutions/zod-to-openapi) · [Scalar Next.js 통합](https://github.com/scalar/scalar/blob/main/documentation/integrations/nextjs.md)

| 주요 경로 · 계획 | 입력 | 성공 응답 |
|---|---|---|
| `GET /api/topics` · `GET /api/topics/{topic_id}` | 대상 브랜드, 현재·기준 회차, 채널. 상세는 주제 ID 추가 | 200. 목록은 주제별 언급 수·유효 응답 수·비교 쌍 수·변화량, 상세는 해당 분석·인사이트와 근거 경로를 반환한다. 첫 회차는 기준 회차와 변화량이 `null`이다. |
| `GET /api/recommendations/{recommendation_id}` | 추천 UUID | 200. 추천 원안과 `expected_output`, 질문·채널, 전후 응답과 선택 인용을 반환한다. |
| `POST /api/actions` | 추천 UUID, 확정한 작업명, 선택 대상 URL | 201. 생성한 작업 ID·추천 ID·상태 `todo`·저장 시각을 반환한다. 동일 추천 재등록은 200과 기존 작업을 반환하며 최초 이력을 중복 기록하지 않는다. |
| `GET /api/actions` · `GET /api/actions/{action_id}` | 선택 상태 필터 또는 작업 UUID | 200. 목록은 등록한 작업, 상세는 편집한 작업과 추천 원안·결과물·근거·상태 이력을 반환한다. 빈 목록은 빈 배열이다. |
| `PATCH /api/actions/{action_id}` | 작업 UUID와 변경할 작업명·URL 또는 상태·적용일 | 200. 갱신한 작업을 반환한다. `applied` 전이는 적용일을 요구하고, 작업과 상태 이력을 함께 저장한다. |

빈 작업명, 잘못된 UUID·상태·날짜, HTTP(S) 절대 URL 형식에 맞지 않는 대상은 400으로 응답한다. 형식이 유효한 ID의 대상이 없으면 404다. 공통 오류 응답에는 `code`와 사용자용 `message`를, 필드 오류에는 해당 필드와 사유를 싣는다. 서버가 응답 계약을 위반하거나 저장에 실패하면 500을 반환하고 화면은 초안을 유지해 재시도를 제공한다. 진행 중에는 로딩을 표시하고 동일 등록 요청을 연속 제출해도 작업은 하나만 남는다.

## 관계와 쓰기 권한

단일 고객사의 로컬 워크스페이스를 기준으로 한다. 표에서 **쓰기 주체**는 추후 API와 DB 접근 경로에 적용할 권한이다. 마케터 화면에 편집 버튼을 숨기는 것만으로 쓰기 권한을 통제할 수 없으므로, 수집·분류 데이터의 쓰기는 내부 적재 경로에서만 허용한다.

| 영역 | 테이블 | 쓰기 주체와 단위 |
|---|---|---|
| 추적 대상 | `brands`, `topics`, `questions` | 최초 가져오기와 마케터 관리 API. 추가·수정·보관하며, 이미 참조된 대상은 FK로 물리 삭제를 제한한다. |
| 수집·분류 근거 | `observations`, `mentions`, `sources`, `citations` | 가져오기·수집·분류 프로세스. 마케터는 조회한다. 재수집은 별도 관측으로 추가하고 확정된 원문과 연결 행은 보존한다. |
| 분석·추천 | `topic_analyses`, `insights`, `recommended_actions` | 분석 서비스. 당시의 집계, 발견과 가설, 추천안을 생성 시점에 확정한다. 다른 근거로 재분석하면 새 기록을 만든다. |
| 작업·이력 | `actions`, `action_events` | 작업 API가 마케터의 선택과 상태 변경을 저장한다. 재측정 프로세스가 적용 후 분석을 이벤트로 연결한다. |

```mermaid
erDiagram
    topics ||--o{ questions : groups
    questions ||--o{ observations : receives
    observations ||--o{ mentions : contains
    brands ||--o{ mentions : appears_in
    brands |o--o{ sources : owns
    observations ||--o{ citations : cites
    sources ||--o{ citations : referenced_in
    topics ||--o{ topic_analyses : analyzed_at
    brands ||--o{ topic_analyses : tracked_in
    topic_analyses |o--o{ topic_analyses : baseline_for
    topic_analyses ||--o{ insights : supports
    insights ||--o{ recommended_actions : suggests
    recommended_actions ||--o| actions : selected_as
    actions ||--o{ action_events : records
    topic_analyses |o--o{ action_events : remeasured_in
```

### 직접 연결 · DB 외래 키

ERD의 선 하나는 DB의 FK 하나를 나타낸다. **연결**은 왼쪽에서 오른쪽으로, **FK 화살표**는 `FK를 저장하는 컬럼` → `참조 대상 컬럼`으로 읽는다. `1:N`의 `N`은 ERD에서 0개 이상을 뜻하며, 필수·선택 및 개수를 제한하는 제품 규칙은 의미 열에 적었다.

| 연결 | 유형 | 의미 | 실제 FK 위치 → 참조 대상 |
|---|---|---|---|
| `topics` → `questions` | 1:N | 주제 하나에 질문이 여러 개 속할 수 있다. 질문 하나는 현재 주제 하나에 속한다. | `questions.topic_id` → `topics.topic_id` |
| `questions` → `observations` | 1:N | 질문 하나를 여러 번 수집할 수 있다. 각 관측은 질문 하나에 대한 시도이며, 같은 채널·회차의 재시도도 별도 행으로 보존한다. | `observations.question_id` → `questions.question_id` |
| `observations` → `mentions` | 1:N | 관측 하나에 여러 브랜드의 언급이 기록될 수 있다. 각 언급은 관측 하나에 속한다. | `mentions.observation_id` → `observations.observation_id` |
| `brands` → `mentions` | 1:N | 브랜드 하나는 여러 관측에서 언급될 수 있다. 각 언급은 브랜드 하나를 가리킨다. | `mentions.brand_id` → `brands.brand_id` |
| `brands` → `sources` | 1:N · 소유 브랜드 선택 | 브랜드 하나에 출처가 여러 개 연결될 수 있다. 출처는 식별한 소유 브랜드를 최대 하나 참조한다. FK가 비어 있으면 `is_brand_owned`로 정상적인 미연결과 메타데이터 누락을 구분한다. | `sources.brand_id` → `brands.brand_id` |
| `observations` → `citations` | 1:N | 관측 하나에서 여러 출처를 인용할 수 있다. 각 인용은 관측 하나에 속한다. | `citations.observation_id` → `observations.observation_id` |
| `sources` → `citations` | 1:N | 같은 출처가 여러 관측에서 인용될 수 있다. 각 인용은 출처 하나를 가리킨다. | `citations.source_id` → `sources.source_id` |
| `topics` → `topic_analyses` | 1:N | 주제 하나에 여러 분석 기록을 남길 수 있다. 각 분석은 주제 하나를 대상으로 한다. | `topic_analyses.topic_id` → `topics.topic_id` |
| `brands` → `topic_analyses` | 1:N | 브랜드 하나에 여러 분석 기록을 남길 수 있다. 각 분석은 대상 브랜드 하나를 측정한다. | `topic_analyses.target_brand_id` → `brands.brand_id` |
| `topic_analyses` → `topic_analyses` | 1:N · 자기 참조 | 기준 분석 하나를 여러 후속 분석이 참조할 수 있다. 후속 분석이 기준을 지정한다면 같은 주제·대상 브랜드의 앞선 분석 하나여야 한다. | `topic_analyses.baseline_analysis_id` → `topic_analyses.analysis_id` |
| `topic_analyses` → `insights` | 1:N | 분석 하나에서 여러 인사이트가 나올 수 있다. 각 인사이트는 분석 하나에 속한다. | `insights.analysis_id` → `topic_analyses.analysis_id` |
| `insights` → `recommended_actions` | 1:N | 각 추천안은 인사이트 하나에 속한다. 제품에서는 개선이 필요한 인사이트에 추천안 3개를 한 세트로 저장하고, `(insight_id, option_no)`의 중복을 허용하지 않는다. | `recommended_actions.insight_id` → `insights.insight_id` |
| `recommended_actions` → `actions` | 1:0..1 | 작업은 추천안 하나에서 출발한다. FK가 필수이면서 `UNIQUE`이므로 추천안 하나로 작업을 최대 하나 등록할 수 있다. | `actions.recommendation_id` → `recommended_actions.recommendation_id` |
| `actions` → `action_events` | 1:N | 각 이벤트는 작업 하나에 속한다. 작업을 등록할 때는 최초 `created` 이벤트를 같은 트랜잭션에 기록한다. | `action_events.action_id` → `actions.action_id` |
| `topic_analyses` → `action_events` | 1:N · 분석 선택 | 분석 하나를 여러 이벤트가 참조할 수 있다. `remeasured` 이벤트에는 적용 후 분석이 필수이고, 같은 작업·후속 분석 쌍은 한 번만 기록한다. | `action_events.measurement_analysis_id` → `topic_analyses.analysis_id` |

### 중간 테이블을 통한 연결 · N:M

아래 관계는 ERD에 별도의 FK 선을 추가하는 것이 아니라, 중간 테이블에 저장된 두 FK를 통해 연결된다.

| 연결 | 유형 | 의미 | 실제 FK 위치 → 참조 대상 |
|---|---|---|---|
| `observations` ↔ `brands` | N:M · `mentions` 경유 | 한 관측에서 여러 브랜드가 언급될 수 있고, 같은 브랜드도 여러 관측에서 언급될 수 있다. | `mentions.observation_id` → `observations.observation_id`<br>`mentions.brand_id` → `brands.brand_id` |
| `observations` ↔ `sources` | N:M · `citations` 경유 | 한 관측이 여러 출처를 인용할 수 있고, 같은 출처도 여러 관측에서 인용될 수 있다. | `citations.observation_id` → `observations.observation_id`<br>`citations.source_id` → `sources.source_id` |
| `topics` ↔ `brands` | N:M · `topic_analyses` 경유 | 한 주제에서 여러 브랜드를 분석할 수 있고, 한 브랜드도 여러 주제에서 분석할 수 있다. 같은 주제·브랜드 쌍에 여러 분석 기록을 남길 수 있다. | `topic_analyses.topic_id` → `topics.topic_id`<br>`topic_analyses.target_brand_id` → `brands.brand_id` |

**근거를 복원하는 경로.** 작업에서 추천안·인사이트·분석까지는 FK로 이동한다. 분석의 `snapshot`, 인사이트와 추천안 각각의 `evidence_refs` 안에 있는 ID는 저장 트랜잭션에서 검증하는 JSONB 참조다. 당시 질문 문구·주제는 스냅샷에서, 개별 추천이 사용한 전후 응답과 인용은 추천 원안에서 읽는다. 인용 페이지는 `citations.source_id`로 연다. [근거 스냅샷과 복원](#근거-스냅샷과-복원)

**집계 시 주의.** `observations`에는 원본 시도 456행을 보존하고, `ko-v1` 기본 집계에는 그중 채택한 응답 430건만 포함한다. 관측에 `mentions`와 `citations`를 동시에 조인하면 두 상세 행의 개수가 서로 곱해질 수 있으므로 각각 먼저 집계한다.

## 데이터 사전

각 표의 쓰기 주체는 해당 표의 모든 컬럼에 적용한다. 최초 제공 ID는 그대로 보존한다. 새 제품 기록의 UUID는 서비스가 생성하며, 예시의 `A1`(분석), `I1`(인사이트), `R1`(추천), `W1`(작업), `E1`(이벤트)은 지면상 UUID의 별칭이다. `필수`는 PostgreSQL의 NOT NULL, `선택`은 NULL 허용을 뜻한다. 시각은 `timestamptz`로 저장하고 화면에는 한국 시각으로 표시한다.

### 1. brands · 추적 브랜드

한 행은 자사 또는 경쟁 브랜드 하나다. 쓰기 주체는 최초 가져오기와 브랜드 관리 API다. 운영 중 활성 자사 브랜드 한 곳을 유지한다. 보관한 경쟁사는 새 추적 목록에서 빠지고 과거 언급에서는 계속 열린다.

| 컬럼 | PostgreSQL 타입 | 키·필수 여부 | 의미 | 예시 |
|---|---|---|---|---|
| `brand_id` | text | PK · 필수 | 이름이 바뀌어도 유지되는 브랜드 식별자 | BR001 |
| `name` | text | 필수 | 마케터에게 표시할 브랜드명 | OrbitCRM |
| `role` | text | 필수 | 분석 대상 또는 경쟁사 역할 | target, competitor |
| `domain` | text | 필수 | 브랜드 대표 도메인 | orbitcrm.example |
| `description` | text | 선택 | 제품과 고객층 설명 | 중소기업을 위한 CRM·영업 자동화 솔루션 |
| `archived_at` | timestamptz | 선택 | 추적을 중단한 시각. NULL이면 활성 | NULL |

### 2. topics · 주제

한 행은 비슷한 구매 관심사를 가진 질문 묶음이다. 쓰기 주체는 최초 가져오기와 주제 관리 API다. 원본 질문의 `topic_id`와 `topic_label`에서 15개 주제를 추출하고 이름은 `topics.label`에서 관리한다.

| 컬럼 | PostgreSQL 타입 | 키·필수 여부 | 의미 | 예시 |
|---|---|---|---|---|
| `topic_id` | text | PK · 필수 | 주제 이름과 독립된 식별자 | lead |
| `label` | text | 필수 | 마케터가 정한 주제명. 원본 questions.topic_label 대응 | 리드 관리 |
| `description` | text | 선택 | 이 묶음에 포함할 질문의 범위 | 유입된 잠재고객의 등록부터 영업 기회 전환까지 |
| `archived_at` | timestamptz | 선택 | 주제 단위 추적을 중단한 시각 | NULL |

### 3. questions · 구매 질문

한 행은 한 주제에 소속된 질문 하나다. 쓰기 주체는 최초 가져오기와 질문 관리 API다. 질문의 주제·문구를 수정할 수 있다. 같은 리드 관리 주제에서도 Q066은 비교·추천, Q068은 정보 탐색, Q070은 체험·구매 의도다.

| 컬럼 | PostgreSQL 타입 | 키·필수 여부 | 의미 | 예시 |
|---|---|---|---|---|
| `question_id` | text | PK · 필수 | 질문 식별자 | Q066 |
| `topic_id` | text | FK → topics.topic_id · 필수 | 현재 소속 주제 | lead |
| `query` | text | 필수 | 채널에 보낼 현재 질문 문구 | 잠재고객 관리에 강한 CRM 추천해줘 |
| `search_intent` | text | 필수 | informational, commercial, transactional 중 질문 의도 | commercial |
| `importance_score` | smallint | 필수 | 가상 중요도, 0~100 | 98 |
| `estimated_monthly_interest` | integer | 필수 | 가상 월간 관심도, 0 이상 | 1100 |
| `language` | text | 필수 | 추적할 답변의 기대 언어 | ko |
| `country` | text | 필수 | 질문이 겨냥하는 국가 | KR |
| `archived_at` | timestamptz | 선택 | 질문 추적을 중단한 시각 | NULL |

### 4. observations · 개별 수집 시도

한 행은 질문 하나를 채널 하나에서 수집한 한 번의 시도다. 쓰기 주체는 가져오기·수집 프로세스다. `COL001`의 과금 단위에 대응한다. 같은 질문·채널·회차의 재시도도 각각 ID를 갖는다. 가져오기를 재실행하면 같은 PK와 내용은 재사용하고, 같은 PK에 다른 원문이 들어오면 충돌로 보고한다.

| 컬럼 | PostgreSQL 타입 | 키·필수 여부 | 의미 | 예시 |
|---|---|---|---|---|
| `observation_id` | text | PK · 필수 | 응답 또는 실패 시도의 식별자 | OBS0396 |
| `question_id` | text | FK → questions.question_id · 필수 | 어떤 질문을 수집했는지 가리킴 | Q066 |
| `channel` | text | 필수 | 답변을 수집한 AI 채널 | Perplexity |
| `collected_at` | timestamptz | 필수 | 이 시도를 수집한 시각 | 2026-10-06 14:00+09 |
| `response_text` | text | 선택 | 답변 전문. 실패하면 비어 있을 수 있음 | 리드 관리는 유입 경로 기록… |
| `collection_status` | text | 필수 | complete, partial, failed 중 수집 결과 | complete |
| `target_mentioned` | boolean | 필수 | 수집기가 제공한 자사 언급 요약값 | false |
| `mention_count` | integer | 필수 | 수집기가 제공한 언급 행 수, 0 이상 | 3 |
| `citation_count` | integer | 필수 | 수집기가 제공한 인용 행 수, 0 이상 | 3 |
| `response_language` | text | 필수 | 실제 응답의 언어 코드 | ko |
| `source_snapshot_id` | text | 필수 | 원본 수집 회차 키. 같은 회차의 재시도는 이 값을 공유 | SNAP-2 |
| `quality_flag` | text | 선택 | 수집기 신호. truncated, possible_duplicate, language_mismatch, collection_failed | truncated |
| `question_snapshot` | jsonb | 필수 · 제품에서 추가 | 질문을 보낼 때의 주제 ID·명칭, 문구, 언어·국가. 제공분은 함께 배포된 질문에서 초기화 | 아래 JSON 규격 참고 |

`source_snapshot_id`는 수집 회차의 식별자이고 `topic_analyses.analysis_id`는 해당 데이터로 만든 분석 기록의 식별자다. 하나의 회차를 여러 주제에서 분석할 수 있다. 제공분에는 과거 질문 편집 이력이 없으므로 두 회차 모두 제공된 질문 문구를 사용한다.

### 5. mentions · 답변의 브랜드 언급

한 행은 특정 응답 안에 등장한 특정 브랜드의 첫 등장 순서와 성격이다. 쓰기 주체는 가져오기·분류 프로세스다. 제공된 언급 행을 그대로 사용한다. 응답별 언급 브랜드 수와 브랜드별 언급 응답 수는 구분해서 집계한다.

| 컬럼 | PostgreSQL 타입 | 키·필수 여부 | 의미 | 예시 |
|---|---|---|---|---|
| `mention_id` | text | PK · 필수 | 언급 행 식별자 | M00001 |
| `observation_id` | text | FK → observations.observation_id · 필수 | 브랜드가 등장한 답변 | OBS0001 |
| `brand_id` | text | FK → brands.brand_id · 필수 | 등장한 브랜드 | BR001 |
| `mention_rank` | integer | 필수 | 최초 등장 순서, 1부터 시작 | 1 |
| `mention_context` | text | 필수 | 근거를 들어 추천하면 recommended, 이름을 나열하면 listed | recommended |
| `sentiment` | text | 필수 | 해당 언급의 감성. positive, neutral, negative | neutral |

### 6. sources · 인용 출처 페이지

한 행은 여러 답변이 인용할 수 있는 페이지 하나다. 쓰기 주체는 가져오기·출처 수집 프로세스다. 브랜드 소유 여부와 소유 브랜드 식별 여부를 따로 보존한다. 제공분에는 제목이 없는 2개 페이지와 소유 브랜드 ID가 비어 있는 25개 페이지가 있다.

| 컬럼 | PostgreSQL 타입 | 키·필수 여부 | 의미 | 예시 |
|---|---|---|---|---|
| `source_id` | text | PK · 필수 | 출처 식별자 | SRC001 |
| `domain` | text | 필수 | 인용 도메인 | orbitcrm.example |
| `url` | text | 필수 | 실제 인용 경로 | https://orbitcrm.example/features |
| `source_type` | text | 필수 | 원본의 출처 유형 | product |
| `title` | text | 선택 | 페이지 제목. 누락 시 UI에는 URL 표시 | OrbitCRM 제품 기능 |
| `is_brand_owned` | boolean | 필수 | 브랜드가 소유한 페이지로 분류됐는지 | true |
| `brand_id` | text | FK → brands.brand_id · 선택 | 소유 브랜드를 식별했을 때 연결 | BR001 |

### 7. citations · 응답과 출처의 인용 관계

한 행은 한 응답이 한 출처를 인용한 관계다. 쓰기 주체는 가져오기·인용 분류 프로세스다. 같은 URL이 여러 응답에서 인용되면 응답마다 연결 행을 둔다.

| 컬럼 | PostgreSQL 타입 | 키·필수 여부 | 의미 | 예시 |
|---|---|---|---|---|
| `citation_id` | text | PK · 필수 | 인용 행 식별자 | C00001 |
| `observation_id` | text | FK → observations.observation_id · 필수 | 인용이 등장한 답변 | OBS0001 |
| `source_id` | text | FK → sources.source_id · 필수 | 인용한 페이지 | SRC001 |
| `citation_rank` | integer | 필수 | 답변 안의 인용 순서, 1부터 시작 | 1 |
| `citation_context` | text | 필수 | brand_official, comparison_table, user_review, supporting_reference 중 인용 맥락 | brand_official |

### 8. topic_analyses · 날짜별 주제 분석 기록

한 행은 대상 브랜드 하나에 대해 한 시점의 주제별 측정 범위와 결과를 고정한 기록이다. 쓰기 주체는 집계 서비스다. 같은 수집 회차라도 분석 대상이나 규칙이 달라지면 과거 행을 보존하고 새 기록을 만든다.

| 컬럼 | PostgreSQL 타입 | 키·필수 여부 | 의미 | 예시 |
|---|---|---|---|---|
| `analysis_id` | uuid | PK · 필수 | 한 번 확정한 분석 기록의 식별자 | A1 |
| `topic_id` | text | FK → topics.topic_id · 필수 | 분석한 주제 | lead |
| `target_brand_id` | text | FK → brands.brand_id · 필수 | 언급 여부를 측정한 브랜드 | BR001 |
| `as_of_at` | timestamptz | 필수 | 분석 대상 데이터의 기준 시각 | 2026-10-06 23:59+09 |
| `baseline_analysis_id` | uuid | FK → topic_analyses.analysis_id · 선택 | 변화 비교에 사용한 이전 기록. 첫 회차는 NULL | 9월 15일 분석의 UUID |
| `snapshot` | jsonb | 필수 | 당시의 표시명·질문·측정 조건·각 시도의 판정·집계값과 규칙 버전 | 아래 JSON 규격 참고 |
| `created_at` | timestamptz | 필수 | 이 버전을 생성한 시각 | 2026-10-07 09:00+09 |

비교 기준은 같은 주제·대상 브랜드의 앞선 기록으로 제한한다. 두 회차의 비교값은 양쪽에서 질문 ID·문구·언어·국가·채널이 같은 유효 조합으로 다시 센다. 새 질문·수정된 질문·비교할 수 없는 시도는 따로 표시한다. 비교 가능한 표본이 0이면 ‘데이터 없음’으로 표시한다.

### 9. insights · 상황 인사이트

한 행은 한 주제 분석 기록에서 발견한 상황 하나다. 쓰기 주체는 분석 서비스다. 확인한 사실과 원인 가설을 별도 컬럼에 두어 마케터가 근거의 강도를 판단할 수 있게 한다.

| 컬럼 | PostgreSQL 타입 | 키·필수 여부 | 의미 | 예시 |
|---|---|---|---|---|
| `insight_id` | uuid | PK · 필수 | 발견 식별자 | I1 |
| `analysis_id` | uuid | FK → topic_analyses.analysis_id · 필수 | 발견을 낳은 분석 기록 | A1 |
| `finding` | text | 필수 | 근거에서 관찰한 사실 | Perplexity의 자사 언급이 5/5건에서 0/5건으로 줄었다. |
| `cause_hypothesis` | text | 선택 | 검토할 원인 가설. 자료가 부족하면 비워 둠 | 경쟁사 자료가 웹 문의 등록 기능을 더 구체적으로 설명했을 수 있다. |
| `evidence_refs` | jsonb | 필수 | 현재·비교 기록에서 이 발견을 뒷받침하는 응답 ID 목록 | 아래 JSON 규격 참고 |
| `created_at` | timestamptz | 필수 | 진단 생성 시각 | 2026-10-07 09:01+09 |

### 10. recommended_actions · 추천 액션

한 행은 특정 상황 인사이트를 바탕으로 제안한 실행안 하나다. 쓰기 주체는 추천 서비스다. 개선이 필요한 인사이트에 세 안을 한 세트로 저장한다. `(insight_id, option_no)`는 유일하다. 이미 보여준 초안의 제목과 근거를 보존한다.

| 컬럼 | PostgreSQL 타입 | 키·필수 여부 | 의미 | 예시 |
|---|---|---|---|---|
| `recommendation_id` | uuid | PK · 필수 | 추천안 식별자 | R1 |
| `insight_id` | uuid | FK → insights.insight_id · 필수 | 이 작업을 추천한 이유가 담긴 인사이트 | I1 |
| `option_no` | smallint | 필수 | 세 추천안의 표시 순번, 1~3 | 1 |
| `title` | text | 필수 | 제안한 작업명 | 인용 자료와 자사 제품 설명 대조하기 |
| `rationale` | text | 필수 | 이 방법이 도움이 될 것으로 보는 이유 | 웹 문의 자동 등록이 경쟁사 추천 이유로 제시됐다. |
| `expected_output` | text | 필수 | 마케터가 작업을 마치면 만들 결과물. 추천 생성 시 고정한다. | 웹 문의에서 CRM 리드가 생성될 때까지의 설정 체크리스트 |
| `evidence_refs` | jsonb | 필수 | 이 추천을 뒷받침하는 질문·채널, 전후 응답 및 각 응답에서 선택한 인용 ID | 아래 Q068 예시 |
| `steps` | jsonb | 필수 | 실행 순서대로 배열한 비어 있지 않은 문자열 목록 | ["인용 페이지 확인", "자사 설명 대조"] |
| `created_at` | timestamptz | 필수 | 초안 생성 시각 | 2026-10-07 09:02+09 |

### 11. actions · 마케터가 등록한 작업

한 행은 마케터가 추천안 하나를 선택해 실제로 등록한 작업이다. 작업 초안은 추천 제목으로 시작하며, 작업 API는 등록 시점에 마케터가 확정한 작업명과 대상 URL을 저장한다. 이후에도 둘을 편집할 수 있다. 한 추천안을 두 번 누르면 같은 작업을 돌려준다.

| 컬럼 | PostgreSQL 타입 | 키·필수 여부 | 의미 | 예시 |
|---|---|---|---|---|
| `action_id` | uuid | PK · 필수 | 보드의 작업 식별자 | W1 |
| `recommendation_id` | uuid | FK → recommended_actions.recommendation_id · UNIQUE · 필수 | 등록의 출발점이 된 추천안 | R1 |
| `title` | text | 필수 | 보드에 표시할 현재 작업명 | 리드 관리 기능 설명 점검 |
| `target_url` | text | 선택 | 마케터가 확인하거나 수정할 페이지 URL | https://orbitcrm.example/features |
| `status` | text | 필수 | todo(할 일), in_progress(진행 중), applied(적용 완료) | in_progress |
| `applied_at` | timestamptz | 선택 | 실제 변경을 적용한 시각. applied에서 필수 | 2026-10-07 15:00+09 |
| `created_at` | timestamptz | 필수 | 작업 등록 시각 | 2026-10-07 10:00+09 |
| `updated_at` | timestamptz | 필수 | 작업 내용이나 상태를 마지막으로 변경한 시각 | 2026-10-07 15:05+09 |

### 12. action_events · 상태 이력과 재측정

한 행은 작업에서 일어난 사건 하나다. 쓰기 주체는 작업 API와 재측정 프로세스다. 등록·상태 변경은 작업 행과 이력을 같은 트랜잭션에서 저장한다. 동시 요청은 기존 상태를 확인한 뒤 전이하고 같은 상태로의 재시도는 이력을 중복 생성하지 않는다.

| 컬럼 | PostgreSQL 타입 | 키·필수 여부 | 의미 | 예시 |
|---|---|---|---|---|
| `event_id` | uuid | PK · 필수 | 이력 식별자 | E1 |
| `action_id` | uuid | FK → actions.action_id · 필수 | 사건이 발생한 작업 | W1 |
| `event_type` | text | 필수 | created(등록), status_changed(진행·적용), remeasured(재측정) | status_changed |
| `from_status` | text | 선택 | 상태 변경 직전 단계. 등록·재측정은 NULL | in_progress |
| `to_status` | text | 선택 | 등록·상태 변경 후 단계. 재측정은 NULL | applied |
| `occurred_at` | timestamptz | 필수 | 이력을 기록한 시각. 작업의 실제 적용 시각은 applied_at에 보존 | 2026-10-07 15:05+09 |
| `measurement_analysis_id` | uuid | FK → topic_analyses.analysis_id · 선택 | 재측정 이벤트에서만 필수인 적용 후 분석 기록 | 후속 분석의 UUID |

작업 등록 시 `created`와 `to_status=todo`를 기록한다. `applied`이고 비교 가능한 후속 기록이 없으면 **적용 완료 · 재측정 대기**다. 같은 브랜드·질문·채널에서 적용 후 새로 수집된 유효 표본을 확보하면 `remeasured`를 추가한다. 동일 작업·후속 분석 쌍의 재측정 이벤트는 한 번만 저장한다. 제공 데이터에는 실제 작업 이력이나 10월 6일 이후 재측정값이 없다.

## 근거 스냅샷과 복원

| JSONB 경로 | 저장할 값과 예시 |
|---|---|
| `observations.question_snapshot` | 수집 시점의 `topic_id`, `topic_label`, `query`, `language`, `country`. Q066에서는 각각 `lead`, `리드 관리`, `잠재고객 관리에 강한 CRM 추천해줘`, `ko`, `KR`. 추후 질문을 편집해도 고정한다. |
| `topic_analyses.snapshot.rule_version`, `.scope` | 예시 버전 `ko-v1`. 범위에는 당시 `topic_label`, `brand_name`, `source_snapshot_id`, `channels`, `language`, `country`를 저장한다. |
| `snapshot.questions[]` | 당시 추적한 질문마다 `question_id`, `query`, `language`, `country`를 저장한다. 정상 응답이 하나도 없는 질문도 남긴다. |
| `snapshot.attempts[]` | 범위에 해당하는 **모든 시도**마다 `observation_id`, `question_id`, `channel`, `included`, `signals[]`, `exclusion_reason`을 저장한다. 같은 조합에 채택한 행이 있으면 `selected_observation_id`에 그 ID를 둔다. |
| `snapshot.totals`, `.by_channel` | 전체 및 채널별 `mentioned`(자사 언급 응답 수), `eligible`(유효 응답 수). 10월 6일 리드 관리 전체는 5/15, Perplexity는 0/5다. |
| `snapshot.comparison_pairs[]` | 두 회차에서 실제로 비교한 `question_id`, `channel`, `baseline_observation_id`, `current_observation_id`. Q066·Perplexity는 OBS0393과 OBS0396이다. 첫 회차는 빈 배열이다. |
| `insights.evidence_refs` | `baseline`과 `current` 배열에 해당 발견의 근거 ID를 보존한다. 5개 질문에 관한 발견이면 다섯 쌍을 넣고, 개별 답변의 원문 예시는 해당 ID로 연다. |
| `recommended_actions.evidence_refs` | 선택한 질문·채널의 전후 응답 쌍과 각 응답에서 추천에 사용한 `citation_ids`를 저장한다. 인용이 없는 응답은 빈 배열로 보존한다. |

JSONB 내부 ID는 DB의 FK 제약이 적용되지 않는다. 저장 트랜잭션에서 집계 서비스가 응답의 존재, 질문·채널·회차 일치, 현재·비교 기록 포함 여부를 검증한다. 판정된 시도와 기록의 분자·분모가 일치해야 확정한다. 이후 원문은 응답 ID로 열고, 당시 질문명은 스냅샷에서 읽는다.

리드 관리의 Perplexity 인사이트 하나에서 나온 세 추천은 서로 다른 답변을 사용한다. 아래는 각 추천이 보관할 전후 응답과 각 응답의 첫 인용이다. 원문 상세에서는 응답에 달린 다른 인용도 조회할 수 있다. [추천안 비교](https://www.figma.com/design/XavhMQMv3Kd8Vj4HzJ7zW6/VIVI?node-id=106-291)

| 추천 원안 · 질문 | 9월 15일 응답 · 인용 → 출처 | 10월 6일 응답 · 인용 → 출처 | 기대 결과물 |
|---|---|---|---|
| 웹 문의 자동 등록 설명 대조하기 · Q066 | OBS0393 · C00942 → SRC022 | OBS0396 · C00949 → SRC044 | 리드 수집 가이드의 자동 등록 설명을 인용 자료와 대조한 수정안 |
| 문의 폼 연결 절차 보강하기 · Q068 | OBS0405 · C00975 → SRC022 | OBS0408 · C00983 → SRC042 | 웹 문의에서 CRM 리드가 생성될 때까지의 설정 체크리스트 |
| 리드 관리 체험 안내 점검하기 · Q070 | OBS0417 · C01011 → SRC032 | OBS0420 · C01020 → SRC043 | 체험 페이지에서 리드 수집을 직접 확인하는 시나리오 |

Q068 추천의 `evidence_refs` 예시는 다음과 같다.

```json
{
  "question_id": "Q068",
  "channel": "Perplexity",
  "baseline": { "observation_id": "OBS0405", "citation_ids": ["C00975"] },
  "current": { "observation_id": "OBS0408", "citation_ids": ["C00983"] }
}
```

추천 저장 시 두 응답이 상위 인사이트의 근거와 분석의 비교 쌍에 속하는지, 각 인용의 `observation_id`가 해당 쪽 응답과 일치하는지 검증한다. 작업 상세는 `actions.recommendation_id`로 고정된 원안의 `expected_output`과 `evidence_refs`를 읽는다. 마케터가 작업명을 바꾸거나 질문을 다른 주제로 옮겨도 선택한 추천의 결과물과 인용은 그대로 열린다.

**예시 경로.** 리드 관리의 Perplexity 언급이 5/5에서 0/5가 된 것을 보고 자료 대조 작업을 등록했다. 나중에 Q066이 다른 주제로 옮겨져도 W1 → R1 → I1 → A1을 따르면 10월 6일의 질문 5개를 확인할 수 있다. Q066의 이전 응답 OBS0393에는 OrbitCRM 추천이 있고, 이번 응답 OBS0396에는 PicoSales·LeadFlow 추천과 ClientNest 나열이 있다. 이 차이는 관찰 사실이다. 자사 페이지 설명이 부족했는지는 마케터가 별도로 확인할 가설이다.

## 데이터 품질 · 재확인

### 집계 규칙 `ko-v1`

1. **범위를 정한다.** 제공분의 두 수집 회차는 SNAP-1(9월 15일)과 SNAP-2(10월 6일)이다. 전체 검산은 두 회차·세 채널·75개 질문·대상 브랜드 BR001을 사용한다. 주제별 분석에서는 수집 당시 주제와 질문을 적용한다.
2. **응답 자체의 유효성을 판정한다.** 실패, 부분 수집 또는 명시적 잘림, 비어 있는 본문, 기대 언어 불일치를 기본 집계에서 제외한다. 여러 신호는 모두 보관하고, 제외 사유별 합산에는 이 순서에서 처음 해당하는 사유 하나만 쓴다. 자연어 끝맺음만으로는 제외하지 않는다.
3. **유효한 시도 중 회차 대표를 고른다.** `(question_id, channel, source_snapshot_id)`별로 유효한 행을 `collected_at DESC, observation_id DESC`로 정렬해 첫 행을 채택한다. 나머지 유효 행의 제외 사유는 `superseded_retry`다. 마지막 시도가 실패했어도 더 이른 유효 행이 있으면 채택한다. 같은 회차의 재시도는 같은 질문 문구로 수집하며 문구가 바뀌면 새 회차를 연다.
4. **응답 단위로 계산한다.** 분모는 채택한 응답 수다. 그중 해당 `observation_id`에 `mentions.brand_id = 'BR001'`인 행이 하나 이상 있는 응답 수가 분자다. 추천 여부는 이 조건에 `mention_context = 'recommended'`를 더한다. 인용은 `citations`에서 별도로 집계한다. 두 상세 테이블을 한꺼번에 조인하면 언급과 인용의 행 수가 서로 곱해질 수 있으므로 각각 먼저 집계한다.

| 제공 데이터 전체 검산 | 건수 | 처리 결과 |
|---|---:|---|
| 원본 시도 | 456 | observations에 456행 보존 |
| 실패 | −5 | 451 |
| 부분 수집 | −12 | 439 |
| 기대 언어와 다른 완료 응답 | −3 | 436 |
| 더 늦은 유효 시도가 있는 행 | −6 | **430** |
| 유효 응답에서 OrbitCRM 언급 | **136** | **136/430 = 31.6%** |

같은 질문·채널·회차의 조합은 총 450개다. 재시도 6개를 담기 위해 이 세 컬럼에 UNIQUE 제약을 걸지 않는다. 430은 마케터의 기본 분석 분모이고, 수집 성공을 운영 관점에서 점검할 때는 실패를 포함한 456건 전체를 본다.

### 신호와 집계 결정은 독립적으로 표시한다

| 발견 사유 | 찾아내는 방법 | 상세에서 보여줄 근거와 집계 결정 |
|---|---|---|
| 부분 수집·잘림 | `collection_status=partial` 또는 `quality_flag=truncated` | OBS0031의 원문은 두 번째 목록 번호 `2)`에서 끝난다. OBS0110은 완전한 문장으로 끝나지만 수집기는 잘림을 기록했다. 둘 다 원문과 수집기 신호를 보여주고 제외한다. |
| 잘림 의심 | 완료된 본문의 마지막 토큰이 `2)`처럼 내용 없는 목록 번호로 끝나면 의심 신호를 붙인다. 마침표가 없다는 사실만으로 판정하지 않는다. | 원문 끝부분을 강조하고 전체 답변을 열 수 있게 한다. 이는 휴리스틱 예시이며 다른 유효 조건을 충족한 응답은 포함한다. 추후 수집기가 길이 제한 종료를 명시하면 확정된 잘림으로 처리한다. |
| 실패·빈 본문 | 실패 상태 또는 공백을 제거한 본문이 비어 있는지 검사 | OBS0187은 자사 언급 요약이 false지만 실제 본문이 없다. ‘수집 실패 · 제외’로 표시한다. |
| 언어 불일치 | 수집 당시 질문의 기대 언어와 `response_language`를 비교 | OBS0131의 한국어 질문에 영어 응답이 수집됐다. 두 언어와 원문을 보여주고 한국어 집계에서 제외한다. |
| 재수집 | 같은 질문·채널·회차의 시도가 둘 이상인지 확인 | Q054·Perplexity·SNAP-1의 OBS0321(14:00)과 OBS0451(14:05)을 함께 연다. 둘 다 완료됐으므로 뒤의 OBS0451을 포함한다. 재시도 추가분 6건 중 4건에만 possible_duplicate가 붙어 있다. |
| 요약값 불일치 | 대상 브랜드의 언급 존재 여부, 언급 행 수, 인용 행 수를 원본 요약 3개와 각각 대조 | OBS0127은 요약 false이지만 BR001 언급 행이 있고 유효 표본이다. ‘요약값 불일치 · 포함’과 두 값을 함께 표시한다. 전체에서 대상 언급 여부 불일치 3건, 언급 수 불일치 2건, 인용 수 불일치 0건이다. |
| 출처 메타데이터 누락 | 인용한 출처의 제목이 비었거나 브랜드 소유로 표시된 출처의 소유 브랜드 ID가 비었는지 검사 | 출처 ID·URL과 누락 필드를 보여준다. 응답과 인용 연결은 보존한다. 제3자 페이지에 소유 브랜드 FK가 없는 것은 정상이다. |

### 읽기 전용 뷰와 화면

현재 데이터의 계산 결과는 **`v_observation_quality` SQL 뷰**에서 읽는다. 기본 워크스페이스의 분석 대상 브랜드를 기준으로 **1행 = 원본 관측 1건**이다. `included`와 `signals`를 독립적으로 계산하므로, 정상 표본에 포함된 재시도나 요약 불일치도 찾을 수 있다. 뷰는 12개 테이블 수에 포함되지 않는다.

| 뷰 출력 | 화면의 용도 |
|---|---|
| `observation_id`, `question_id`, 당시 질문 문구·주제, `channel`, `source_snapshot_id`, `collected_at` | 어느 질문을 언제 어디서 수집했는지 표시하고 원문을 연다. |
| `included`, `exclusion_reason`, `signals`, `selected_observation_id`, `rule_version` | 표본 포함 여부, 제외의 주된 이유, 동시에 발견한 신호 전체, 같은 조합에서 선택한 응답을 표시한다. 유효 시도가 없으면 선택 ID는 NULL이다. |
| 원본 요약 3개와 상세 행에서 다시 센 대상 언급 여부·언급 수·인용 수 | 불일치의 양쪽 값을 대조한다. 원문 상세는 observation_id로 조회한다. |

마케터가 **‘유효 답변 430건’**을 누르면 현재 주제·회차·채널 조건을 유지한 재확인 목록이 열린다. 기본 목록은 **제외된 행 또는 신호가 있는 행**을 표시한다. 전체 범위에서 ‘집계 제외’를 선택하면 26건이 보이고, 주제로 좁히면 그 주제의 제외 건수만 보인다. ‘포함 · 주의’ 필터로 집계에 들어간 의심 사례를 확인한다. 한 행에 신호가 여러 개여도 한 번만 표시한다. 비교 조건에 해당하는 응답이 없으면 ‘비교할 유효 답변 없음’과 제외 사유를 보여준다.

과거 분석에서 같은 목록을 열 때는 저장된 `topic_analyses.snapshot.attempts`의 판정과 규칙 버전을 읽는다. 상세 원문에서 목록으로 돌아가면 기존 필터와 행을 유지한다. 첫 버전의 재확인 화면은 확인·비교를 제공하며 수동 덮어쓰기나 검토 완료 상태 저장은 지원 범위 밖이다.

## 구현 인수 기준

| 확인할 흐름 | 기대 결과 |
|---|---|
| 원본 6종 가져오기 | 브랜드 5, 질문 75, 관측 456, 언급 976, 출처 49, 인용 1,118행. 질문에서 주제 15개가 만들어진다. CSV와 JSON은 동일 데이터의 두 표현이므로 하나를 선택한다. 빈 문자열은 컬럼의 NULL 규칙으로 해석한다. |
| 권한과 재현성 | 마케터는 추적 대상을 편집·보관할 수 있고, 네 개의 근거 테이블에는 쓰기 경로가 없다. 가져오기를 반복해도 같은 시도나 언급·인용이 늘어나지 않는다. |
| 품질 판단 | 430개 채택 ID와 26개 제외 ID가 겹치지 않고 합계가 456이다. OBS0451은 중복 의심 표시가 있어도 채택되고 OBS0127은 원본 언급 근거로 자사 언급에 포함된다. |
| 과거 작업 복원 | 추천안 세 개 중 하나를 선택하면 실제 작업 한 건이 생긴다. Q066을 이동하거나 수정한 뒤에도 작업 상세에서 당시 질문 문구, 두 회차의 원문, 원래 추천 이유를 확인한다. |
| 상태 변경·재측정 | 할 일 → 진행 중 → 적용 완료로 이동한 뒤 서버를 재시작해도 상태·적용일·이력이 일치한다. 후속 표본이 없으면 대기, 유효 측정이 생기면 같은 질문·채널에서 기록한 전후 분자와 분모를 보여준다. |
| 추천 근거와 예외 | Q066·Q068·Q070에 연결한 세 안에서 각각 해당 질문의 근거 응답·인용·기대 결과물을 연다. 수집 실패 OBS0187은 원문 없음으로 표시하고 이 응답만으로 경쟁사 추천을 생성하지 않는다. 작업 저장 실패 후 입력한 초안으로 재시도해 작업 하나만 남는다. |
| 요청 검증 | 존재하지 않는 작업과 형식이 틀린 작업 ID를 구분해 오류를 돌려주고, 기존 작업은 보존한다. 대상 URL과 적용일은 서버에서도 검증한다. |

### Figma 데스크톱과 대조할 세 가지 시나리오

2026년 11월 30일 ego lite에서 Gemini 첫 회차와 확장성 상세 간 왕복, 9·10월 실패 관측 상세와 원래 목록 복귀, 리드 관리 둘째 추천의 작업명 변경 후 Q068 근거 복원을 확인했다. 아래 항목은 앱 구현 후 실제 API와 PostgreSQL을 연결해 다시 검증한다.

1. **첫 회차의 탐색 범위.** 주제 탐색에서 첫 수집 회차를 선택하면 현재 채널 기준으로 15개 주제의 당시 언급 수와 유효 응답 수를 표시한다. 주제 상세에서 진입하면 선택한 주제와 채널을 유지한다. 기준 회차가 없으므로 변화율은 표시하지 않는다. 뒤로 가기와 비교 화면 복귀 시 진입 당시의 주제·채널·비교 범위를 복원한다. [Gemini 첫 회차 목록](https://www.figma.com/design/XavhMQMv3Kd8Vj4HzJ7zW6/VIVI?node-id=205-1630) · [첫 수집 상세](https://www.figma.com/design/XavhMQMv3Kd8Vj4HzJ7zW6/VIVI?node-id=106-385)
2. **회차별 수집 실패.** 수집 회차에서 실패 목록을 열면 9월 15일에는 OBS0187·OBS0296 두 건, 10월 6일에는 OBS0305·OBS0311·OBS0317 세 건을 표시한다. 전체 회차는 다섯 건이다. 실패 상세에서 돌아오면 회차와 실패 필터가 유지된다. [9월 실패 2건](https://www.figma.com/design/XavhMQMv3Kd8Vj4HzJ7zW6/VIVI?node-id=205-1349) · [10월 실패 3건](https://www.figma.com/design/XavhMQMv3Kd8Vj4HzJ7zW6/VIVI?node-id=205-1388) · [전체 실패 목록](https://www.figma.com/design/XavhMQMv3Kd8Vj4HzJ7zW6/VIVI?node-id=108-663)
3. **채택한 추천의 근거 복원.** 세 추천에서 Q066·Q068·Q070 각각의 Perplexity 전후 응답, 양쪽의 해당 인용, 고유한 결과물을 확인한다. 두 번째 추천을 등록하고 작업명을 바꾼 후 작업 상세를 다시 열면 Q068의 OBS0405 → OBS0408, C00975 → C00983, 처음 제시한 설정 체크리스트가 복원되어야 한다. [추천 비교](https://www.figma.com/design/XavhMQMv3Kd8Vj4HzJ7zW6/VIVI?node-id=106-291) · [작업 상세](https://www.figma.com/design/XavhMQMv3Kd8Vj4HzJ7zW6/VIVI?node-id=107-627)

**비용 검증 계획.** 같은 달을 기준으로 비교한다. 주간 수집이 5회 있는 달에 75문항 × 3채널 × 5회 = 1,125건을 수집한다고 가정한다. 월 분석·추천 1,000회 중 신규 40세트, 저장된 결과 재사용 960회라는 시나리오에서 인프라 $6, 수집 $4.50, AI-S 분류 $3.375, AI-L 진단 $2.40, AI-M 추천 3안 $2.16, 외부 API $0.48이다. 고객당 합계는 $18.915, 매출총이익률은 81.085%다. 같은 달에 요청마다 AI-M과 외부 API를 쓰는 기준 구조는 $40.50이다. 구현 후에는 조회·상태 변경을 제외한 1,000회 요청을 재현해 생성·재사용·대기 건수, 실제 환산 호출 수, 근거의 회차 일치를 검증한다. [고정 단가와 품질 가정](VIVI_MVP_Sample_Dataset/pricing_assumptions.json) · [Figma 비용 시나리오](https://www.figma.com/design/XavhMQMv3Kd8Vj4HzJ7zW6/VIVI?node-id=63-33)

## 개발 TODO와 완료 기준

- [ ] **개발·평가 환경 준비.** Next.js 앱과 PostgreSQL Compose 설정, 버전 잠금 파일과 환경 변수 예시를 추가한다. 호스트 개발 모드와 평가용 두 컨테이너 모드를 각각 시작한다.
- [ ] **DB와 원본 적재.** Drizzle 마이그레이션으로 빈 DB에 12개 테이블과 뷰를 만든다. 같은 데이터로 두 번 시드한 뒤 원본 관측 456행, 채택 430건, 제외 26건과 원본 6종의 행 수를 확인한다.
- [ ] **첫 사용자 흐름 완성.** 주제 목록 → 상세 → 추천 근거 → 작업 생성 → 내 작업 목록 → 상태 변경을 실제 API로 연결한다. 앱·DB 컨테이너를 재시작한 후 작업명·상태·근거·이력이 유지되는지 확인하고 위 Figma 세 시나리오를 검수한다.
- [ ] **API 계약 검증.** 구현된 경로의 입력과 상태 코드별 응답을 검증한다. Scalar에서 분석 목록·상세, 추천별 근거, 작업 생성·조회·상태 변경을 실행한다. 잘못된 ID·URL·적용일의 400과 존재하지 않는 ID의 404를 재현한다. 자동 테스트에서 실제 HTTP 상태·응답 본문을 생성된 OpenAPI의 상태별 스키마로 검증한다.
- [ ] **월 비용·품질 검증.** 위 1,000회 시나리오를 재생해 신규 생성·재사용·예산 대기, 티어별 호출·인용 근거·감지 지연을 기록한다. 환산 원가·마진을 기준 구조와 대조하고 고객 수와 요청량을 늘린 경우도 같은 방식으로 계산한다.
- [ ] **제출 준비.** 새 환경에서 실행과 재시작을 재검증한 뒤 GitHub 저장소, 배포 URL 또는 검증한 로컬 실행 방법, 자율 기능의 문제·가설·성공 기준·검증 결과, 완성 범위·미구현·한계를 README에 기록한다.
