# 데이터 모델과 근거 복원

## 관계와 쓰기 권한

단일 고객사의 로컬 워크스페이스 설계다. 표의 **쓰기 주체**는 각 데이터의 책임을 표시한다. 이 제출판에서 추적 대상은 시드로 적재하고, 마케터의 쓰기 경로는 분석 실행과 작업 생성·수정이다. 추적 대상 관리 API와 적용 후 자동 재측정은 후속 범위다. 마케터 화면에 편집 버튼을 숨기는 것만으로 쓰기 권한을 통제할 수 없으므로, 수집·분류 데이터의 쓰기는 내부 적재 경로에서만 허용한다.

| 영역 | 테이블 | 쓰기 주체와 단위 |
|---|---|---|
| 추적 대상 | `brands`, `topics`, `questions` | 시드가 최초 적재한다. 마케터용 추가·수정·보관 API는 후속 범위다. 기존 참조가 있는 행은 FK가 삭제를 제한한다. |
| 수집·분류 근거 | `observations`, `mentions`, `sources`, `citations` | 시드가 제공된 수집·분류 결과를 적재하고, 마케터는 API에서 조회한다. 원본의 재시도는 별도 관측으로 보존한다. 실시간 수집·분류는 후속 범위다. |
| 분석·추천 | `topic_analyses`, `insights`, `recommended_actions` | 분석 서비스. 당시의 집계, 발견과 가설, 추천안을 생성 시점에 확정한다. 다른 근거로 재분석하면 새 기록을 만든다. |
| 작업·이력 | `actions`, `action_events` | 작업 API가 마케터의 선택과 상태 변경을 저장한다. 후속 재측정 이벤트를 연결할 FK와 중복 방지 제약이 있다. 제출판은 등록과 상태 변경 이벤트를 쓴다. |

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

**근거를 복원하는 경로.** 작업에서 추천안·인사이트·분석까지는 FK로 이동한다. 분석의 `snapshot`, 인사이트와 추천안 각각의 `evidence_refs` 안에 있는 ID는 서비스가 유효 관측과 해당 인용에서 추출한 JSONB 참조다. 당시 질문 문구·주제는 스냅샷에서, 개별 추천이 사용한 전후 응답과 인용은 추천 원안에서 읽는다. 인용 페이지는 `citations.source_id`로 연다. [근거 스냅샷과 복원](#근거-스냅샷과-복원)

**집계 시 주의.** `observations`에는 원본 시도 456행을 보존하고, `ko-v1` 기본 집계에는 그중 채택한 응답 430건만 포함한다. 관측에 `mentions`와 `citations`를 동시에 조인하면 두 상세 행의 개수가 서로 곱해질 수 있으므로 각각 먼저 집계한다.

## 데이터 사전

각 표의 쓰기 주체는 해당 표의 모든 컬럼에 적용한다. 최초 제공 ID는 그대로 보존한다. 새 제품 기록의 UUID는 PostgreSQL의 `gen_random_uuid()` 기본값으로 생성하며, 예시의 `A1`(분석), `I1`(인사이트), `R1`(추천), `W1`(작업), `E1`(이벤트)은 지면상 UUID의 별칭이다. `필수`는 PostgreSQL의 NOT NULL, `선택`은 NULL 허용을 뜻한다. 시각은 `timestamptz`로 저장하고 화면에는 한국 시각으로 표시한다.

### 1. brands · 추적 브랜드

한 행은 자사 또는 경쟁 브랜드 하나다. 시드는 자사 한 곳과 경쟁사 네 곳을 적재한다. `archived_at`은 후속 브랜드 관리에 사용할 컬럼이다.

| 컬럼 | PostgreSQL 타입 | 키·필수 여부 | 의미 | 예시 |
|---|---|---|---|---|
| `brand_id` | text | PK · 필수 | 이름이 바뀌어도 유지되는 브랜드 식별자 | BR001 |
| `name` | text | 필수 | 마케터에게 표시할 브랜드명 | OrbitCRM |
| `role` | text | 필수 | 분석 대상 또는 경쟁사 역할 | target, competitor |
| `domain` | text | 필수 | 브랜드 대표 도메인 | orbitcrm.example |
| `description` | text | 선택 | 제품과 고객층 설명 | 중소기업을 위한 CRM·영업 자동화 솔루션 |
| `archived_at` | timestamptz | 선택 | 추적을 중단한 시각. NULL이면 활성 | NULL |

### 2. topics · 주제

한 행은 비슷한 구매 관심사를 가진 질문 묶음이다. 시드가 적재한다. 주제 목록은 `archived_at IS NULL`인 주제를 반환하며, 관리 API는 후속 범위다. 원본 질문의 `topic_id`와 `topic_label`에서 15개 주제를 추출하고 이름은 `topics.label`에서 관리한다.

| 컬럼 | PostgreSQL 타입 | 키·필수 여부 | 의미 | 예시 |
|---|---|---|---|---|
| `topic_id` | text | PK · 필수 | 주제 이름과 독립된 식별자 | lead |
| `label` | text | 필수 | 마케터가 정한 주제명. 원본 questions.topic_label 대응 | 리드 관리 |
| `description` | text | 선택 | 이 묶음에 포함할 질문의 범위 | 유입된 잠재고객의 등록부터 영업 기회 전환까지 |
| `archived_at` | timestamptz | 선택 | 주제 단위 추적을 중단한 시각 | NULL |

### 3. questions · 구매 질문

한 행은 한 주제에 소속된 질문 하나다. 시드가 적재한다. 주제·문구를 바꾸는 관리 API는 후속 범위다. 같은 리드 관리 주제에서도 Q066은 비교·추천, Q068은 정보 탐색, Q070은 체험·구매 의도다.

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

한 행은 질문 하나를 채널 하나에서 수집한 한 번의 시도다. 시드가 제공된 관측을 적재한다. `COL001`의 과금 단위에 대응한다. 같은 질문·채널·회차의 재시도도 각각 ID를 갖는다. 가져오기를 재실행하면 같은 PK와 내용은 재사용하고, 같은 PK에 다른 원문이 들어오면 충돌로 보고한다.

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

한 행은 특정 응답 안에 등장한 특정 브랜드의 첫 등장 순서와 성격이다. 시드가 제공된 분류 결과를 적재한다. 제공된 언급 행을 그대로 사용한다. 응답별 언급 브랜드 수와 브랜드별 언급 응답 수는 구분해서 집계한다.

| 컬럼 | PostgreSQL 타입 | 키·필수 여부 | 의미 | 예시 |
|---|---|---|---|---|
| `mention_id` | text | PK · 필수 | 언급 행 식별자 | M00001 |
| `observation_id` | text | FK → observations.observation_id · 필수 | 브랜드가 등장한 답변 | OBS0001 |
| `brand_id` | text | FK → brands.brand_id · 필수 | 등장한 브랜드 | BR001 |
| `mention_rank` | integer | 필수 | 최초 등장 순서, 1부터 시작 | 1 |
| `mention_context` | text | 필수 | 근거를 들어 추천하면 recommended, 이름을 나열하면 listed | recommended |
| `sentiment` | text | 필수 | 해당 언급의 감성. positive, neutral, negative | neutral |

### 6. sources · 인용 출처 페이지

한 행은 여러 답변이 인용할 수 있는 페이지 하나다. 시드가 제공된 출처를 적재한다. 브랜드 소유 여부와 소유 브랜드 식별 여부를 따로 보존한다. 제공분에는 제목이 없는 2개 페이지와 소유 브랜드 ID가 비어 있는 25개 페이지가 있다. 이 가운데 브랜드 소유로 표시돼 소유자 식별이 필요한 페이지는 SRC024 한 곳이다.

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

한 행은 한 응답이 한 출처를 인용한 관계다. 시드가 제공된 인용을 적재한다. 같은 URL이 여러 응답에서 인용되면 응답마다 연결 행을 둔다.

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
| `as_of_at` | timestamptz | 필수 | 해당 회차 전체의 마지막 수집 시각 | 2026-10-06 14:00+09 |
| `baseline_analysis_id` | uuid | FK → topic_analyses.analysis_id · 선택 | 변화 비교에 사용한 이전 기록. 첫 회차는 NULL | 9월 15일 분석의 UUID |
| `snapshot` | jsonb | 필수 | 당시의 표시명·질문·측정 조건·각 시도의 판정·집계값과 규칙 버전 | 아래 JSON 규격 참고 |
| `created_at` | timestamptz | 필수 | 이 버전을 생성한 시각 | 2026-10-07 09:00+09 |

비교 기준은 같은 주제·대상 브랜드의 앞선 기록으로 제한한다. 두 회차의 비교값은 양쪽에서 질문 ID·문구·언어·국가·채널이 같은 유효 조합으로 다시 센다. 조건이 달라진 관측은 비교 쌍에서 빠진다. 상세에서 현재 회차의 시도와 포함 여부를 조회할 수 있다. 비교 쌍이 0이면 API는 `delta_pp: null`을 반환한다. 변경된 질문을 유형별로 분류하는 화면은 후속 범위다.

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

한 행은 작업에서 일어난 사건 하나다. 현재 쓰기 주체는 작업 API다. 등록·상태 변경은 작업 행과 이력을 같은 트랜잭션에서 저장한다. 동시 요청은 기존 상태를 확인한 뒤 전이하고 같은 상태로의 재시도는 이력을 중복 생성하지 않는다.

| 컬럼 | PostgreSQL 타입 | 키·필수 여부 | 의미 | 예시 |
|---|---|---|---|---|
| `event_id` | uuid | PK · 필수 | 이력 식별자 | E1 |
| `action_id` | uuid | FK → actions.action_id · 필수 | 사건이 발생한 작업 | W1 |
| `event_type` | text | 필수 | created(등록), status_changed(진행·적용), remeasured(재측정) | status_changed |
| `from_status` | text | 선택 | 상태 변경 직전 단계. 등록·재측정은 NULL | in_progress |
| `to_status` | text | 선택 | 등록·상태 변경 후 단계. 재측정은 NULL | applied |
| `occurred_at` | timestamptz | 필수 | 이력을 기록한 시각. 작업의 실제 적용 시각은 applied_at에 보존 | 2026-10-07 15:05+09 |
| `measurement_analysis_id` | uuid | FK → topic_analyses.analysis_id · 선택 | 재측정 이벤트에서만 필수인 적용 후 분석 기록 | 후속 분석의 UUID |

작업 등록 시 `created`와 `to_status=todo`를 기록한다. `applied`이고 비교 가능한 후속 기록이 없으면 **적용 완료 · 재측정 대기**다. 후속 재측정 프로세스는 같은 브랜드·질문·채널의 적용 후 유효 표본을 확보했을 때 `remeasured`를 기록하도록 설계했다. 동일 작업·후속 분석 쌍의 재측정 이벤트는 한 번만 저장한다. 제공 데이터에는 실제 작업 이력이나 10월 6일 이후 재측정값이 없다.

## 근거 스냅샷과 복원

| JSONB 경로 | 저장할 값과 예시 |
|---|---|
| `observations.question_snapshot` | 수집 시점의 `topic_id`, `topic_label`, `query`, `language`, `country`. Q066에서는 각각 `lead`, `리드 관리`, `잠재고객 관리에 강한 CRM 추천해줘`, `ko`, `KR`. 추후 질문을 편집해도 고정한다. |
| `topic_analyses.snapshot.rule_version`, `.scope` | 현재 버전은 `ko-v1`이다. `scope`에는 `topic_id`, `topic_label`, `target_brand_id`, `brand_name`, `source_snapshot_id`, `baseline_round`, `channels`, `language`, `country`가 있다. |
| `snapshot.cache_key`, `snapshot.billing_month` | `cache_key`는 규칙·추천 버전, 범위, 근거 행의 SHA-256이다. 유일 인덱스가 같은 결과의 중복 저장을 막는다. 과금된 신규 세트는 서울 시각 기준 YYYY-MM, 시드·기준 분석 및 규칙 분석은 NULL이다. |
| `snapshot.questions[]` | 선택한 현재 회차·채널에 수집 시도가 있는 질문마다 `question_id`, `query`, `language`, `country`를 저장한다. 실패만 있는 질문도 포함하며 시도가 전혀 없으면 행이 없다. |
| `snapshot.attempts[]` | 선택한 현재 회차·채널의 **모든 시도**마다 `observation_id`, `question_id`, `channel`, `included`, `signals[]`, `exclusion_reason`을 저장한다. 같은 조합에 채택한 행이 있으면 `selected_observation_id`에 그 ID를 둔다. |
| `snapshot.totals`, `.by_channel` | `totals`는 선택한 범위의 현재 유효 응답 전체, `by_channel`은 같은 주제·현재 회차의 세 채널별 집계다. 각각 `mentioned`(대상 브랜드 언급 응답 수)와 `eligible`(유효 응답 수)을 저장한다. 10월 6일 리드 관리 전체는 5/15, Perplexity는 0/5다. |
| `snapshot.comparison_pairs[]` | 두 회차에서 실제로 비교한 `question_id`, `query`, `channel`, `baseline_observation_id`, `current_observation_id`. Q066·Perplexity는 OBS0393과 OBS0396이다. 첫 회차는 빈 배열이다. |
| `insights.evidence_refs` | `baseline`과 `current` 배열에 해당 발견의 근거 ID를 보존한다. 5개 질문에 관한 발견이면 다섯 쌍을 넣고, 개별 답변의 원문 예시는 해당 ID로 연다. |
| `recommended_actions.evidence_refs` | 선택한 질문·채널의 전후 응답 쌍과 각 응답에서 추천에 사용한 `citation_ids`를 저장한다. 인용이 없는 응답은 빈 배열로 보존한다. |

JSONB 내부 ID에는 DB 외래 키가 없다. 분석 서비스는 품질 뷰에서 두 회차의 유효 행을 읽고 질문 ID·문구·채널·언어·국가가 일치하는 쌍을 구성한다. 같은 행에서 인사이트·추천 근거를 만들고 한 트랜잭션에 저장한다. API는 비교 기준이 있는 주제 요약의 `current`·`baseline`에 이 쌍들의 분자·분모를 반환한다. 그 값은 전체 유효 응답을 담는 `snapshot.totals`와 다를 수 있다. [분석 저장 코드](../src/domain/analysis.ts) · [표본 비교 코드](../src/domain/topics.ts)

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

추천은 상위 인사이트를 만든 채널의 비교 쌍에서 전후 응답을 선택한다. 각 응답에서 인용 순위와 ID순 첫 항목을 연결한다. 비용 재생 검증은 저장된 전후 응답의 질문·채널·회차를 대조하고, HTTP 테스트는 Q068의 양쪽 인용 ID까지 확인한다. 작업 상세는 `actions.recommendation_id`로 고정된 원안의 `expected_output`과 `evidence_refs`를 읽는다. 마케터가 작업명을 바꾸거나 질문을 다른 주제로 옮겨도 선택한 추천의 결과물과 인용은 그대로 열린다.

**예시 경로.** 리드 관리의 Perplexity 언급이 5/5에서 0/5가 된 것을 보고 자료 대조 작업을 등록했다. 나중에 Q066이 다른 주제로 옮겨져도 W1 → R1 → I1 → A1을 따르면 10월 6일의 질문 5개를 확인할 수 있다. Q066의 이전 응답 OBS0393에는 OrbitCRM 추천이 있고, 이번 응답 OBS0396에는 PicoSales·LeadFlow 추천과 ClientNest 나열이 있다. 이 차이는 관찰 사실이다. 자사 페이지 설명이 부족했는지는 마케터가 별도로 확인할 가설이다.
