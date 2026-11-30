# 데이터 품질 기준과 DB 모델

AI 검색 데이터를 분석할 때는 **“실제로 유효한 답변만 골라냈는가?”**와 **“나중에 작업 이름이 바뀌어도 처음 판단 근거를 다시 찾아볼 수 있는가?”**라는 두 가지 질문이 핵심이에요.  
이 문서에서는 원본 데이터 456건에서 유효 응답 430건을 가려내는 품질 규칙(`ko-v1`)부터 12개 PostgreSQL 테이블 구조, 그리고 근거 스냅샷 복원 원리까지 데이터 흐름 순서대로 정리했습니다.

- **관련 문서**: [메인 README](../README.md) · [시스템 아키텍처와 API 가이드](architecture-and-api.md) · [원가·품질 최적화와 검증 리포트](cost-and-verification.md)

---

## 1부 · 어떤 답변을 언급률 계산에 쓰나요?

예를 들어 9월 15일에 수집을 시도한 `OBS0187` 기록을 열어보면 응답 본문이 비어 있습니다. 이런 기록은 “수집을 시도했지만 실패했다”는 운영 지표로는 꼭 남겨두어야 하지만, AI가 OrbitCRM을 언급할 기회 자체가 없었으므로 **언급률 분모에 넣으면 수치가 왜곡**됩니다. 그래서 VIVI는 원본 기록 456건을 모두 DB에 그대로 보존하되, 언급률 집계에서는 유효한 응답만 걸러내어 사용합니다.

### 핵심 숫자 세 가지 (456건 · 430건 · 205쌍)

| 알고 싶은 질문 | 무엇을 세나요? | 제공 데이터셋 집계 결과 |
|---|---|---|
| **총 몇 번 수집을 시도했나요?** | 실패와 재시도를 포함해 질문 1개를 채널 1개에서 수집할 때마다 1건으로 셉니다. | 원본 수집 시도 **456건** *(75문항 × 3채널 × 2회차 = 450건 + 재수집 6건)* |
| **유효한 답변 중 자사가 얼마나 나왔나요?** | 회차·질문·채널별로 분석에 쓸 수 있는 대표 유효 응답을 고른 뒤 OrbitCRM 등장 여부를 셉니다. | 유효 응답 **430건** 중 **136건(31.6%)**에서 OrbitCRM이 언급됐습니다. |
| **두 회차 사이에 무엇이 달라졌나요?** | 같은 질문(문구·언어·국가 동일)과 같은 채널에서 **양쪽 회차 모두 유효한 답변이 있을 때만** 1쌍으로 묶어 비교합니다. | 전후 비교 가능한 **205쌍**으로 언급률 변화(`delta_pp`)를 계산합니다. |

9월 15일(`SNAP-1`)에는 유효 응답 218건 중 73건에서, 10월 6일(`SNAP-2`)에는 유효 응답 212건 중 63건에서 OrbitCRM이 등장했어요. 두 회차의 유효 질문 구성이 조금씩 다르기 때문에, 주제별 증감을 비교할 때는 양쪽 모두 유효한 쌍만 골라 **두 회차에 똑같은 분모**를 적용합니다.

- 예시: **리드 관리(`lead`)** 주제는 비교 가능한 `15쌍` 중 이전 `8건` → 현재 `5건`에서 언급되어 `(5 − 8) ÷ 15 × 100 = -20%p`로 계산됩니다. ([topics.ts](../src/domain/topics.ts))
- 첫 회차(`SNAP-1`)만 단독으로 열면 그날의 유효 응답 수와 언급 수만 보여 주고, 비교 가능한 쌍이 `0쌍`인 조건에서는 변화량(`delta_pp`)을 `null`(`비교 불가`)로 비워 둡니다.

### 456건에서 유효 응답 430건을 고르는 5단계 규칙

집계 규칙 버전 이름은 `ko-v1`입니다. 여러 문제가 겹친 기록은 아래 표의 위쪽 단계에서 처음 해당한 사유로 한 번만 제외해요.

| 단계 | 제외 사유 (`exclusion_reason`) | 판정 기준 | 제외 건수 | 남은 건수 |
|---:|---|---|---:|---:|
| **1** | 수집 실패 (`failed`) | 수집기가 `collection_status = 'failed'`를 기록한 경우 | 5건 | 451건 |
| **2** | 부분 수집 · 잘림 (`partial`) | `collection_status = 'partial'`이거나 `quality_flag = 'truncated'`인 경우 | 12건 | 439건 |
| **3** | 빈 본문 (`empty`) | 응답 본문(`response_text`)이 비어 있는 경우 *(이번 데이터셋의 빈 본문 5건은 모두 1단계에서 먼저 제외됨)* | 0건 | 439건 |
| **4** | 언어 불일치 (`language_mismatch`) | 응답 언어(`response_language`)가 수집 당시 질문의 기대 언어(`ko`)와 다른 경우 | 3건 | 436건 |
| **5** | 재수집 이전 시도 (`superseded_retry`) | 같은 회차·질문·채널에 더 늦게 수집된 유효 응답이 있어 대체된 경우 | 6건 | **430건** |

- **재시도 대표 응답 선택 규칙**: 같은 회차·질문·채널에 여러 시도가 있으면 유효한 응답 중 **수집 시각(`collected_at`)이 가장 늦은 응답**을 채택합니다(시각까지 같으면 `observation_id` 내림차순). 만약 마지막 재시도가 실패했더라도 앞서 성공한 유효 응답이 있다면 그 응답을 살려 사용합니다.
- **중복 뻥튀기 방지 집계**: 언급률의 분자는 브랜드가 한 번 이상 등장한 **응답 수**입니다(`recommended` 추천과 `listed` 단순 나열 모두 포함). 한 답변에 브랜드 언급 3건과 인용 2건이 있을 때 두 테이블을 바로 조인하면 6행으로 부풀려질 수 있어, SQL 뷰에서는 `mentions`와 `citations`를 각각 먼저 `observation_id` 단위로 집계한 뒤 결합합니다. ([0001_quality.sql](../drizzle/0001_quality.sql))

### 품질 경고 신호는 어떻게 다루나요?

응답을 무조건 버리는 대신, 원문을 읽는 마케터와 개발자가 참고할 수 있도록 품질 신호(`signals`)를 함께 붙여 보여 줍니다. 경고가 붙어 있더라도 위 5단계 제외 사유에 해당하지 않으면 유효 응답(`430건`)에 포함돼요.

| 확인 항목 | 판정 방식과 제공 데이터셋 내 실제 사례 |
|---|---|
| **수집 실패와 빈 본문** | 실패(`failed`)와 빈 본문(`empty`) 신호를 각각 표시합니다. 실패 5건은 모두 두 신호를 함께 갖고 있어요. `OBS0187`은 원본 요약에 자사 미언급(`false`)으로 적혀 있지만 본문 자체가 없으므로 집계에서 제외합니다. |
| **부분 수집과 잘림** | `OBS0031`은 목록 번호 `2)`에서 문장이 끊겨 있고, `OBS0110`은 문장은 자연스러워 보이지만 수집기가 `truncated`를 남겼습니다. 두 경우 모두 불완전한 답변이므로 제외합니다. |
| **잘림 의심 (`suspected_truncation`)** | 본문이 숫자와 닫는 괄호(정규식 `[0-9]+\)[[:space:]]*$`)로 끝나면 주의 신호를 붙입니다. 규칙상 이 신호만으로는 응답을 제외하지 않으며, 이번 데이터셋에서 감지된 1건(`OBS0031`)은 부분 수집(`partial`) 상태라 함께 제외됐어요. |
| **언어 불일치 (`language_mismatch`)** | 한국어 질문에 영어로 답한 `OBS0131` 등 3건은 원문은 보관하되 한국어 기준 비교에서는 제외합니다. |
| **재수집 (`retry`)** | 재수집이 일어난 6개 조합의 원본과 재시도 양쪽 모두에 `retry` 신호를 붙여 총 12행이 표시됩니다. 예를 들어 `Q054`의 9월 15일 Perplexity 답변은 14:00의 `OBS0321` 대신 14:05의 `OBS0451`을 채택합니다. *(추가 시도 6건 중 원본 `quality_flag`에 `possible_duplicate`가 적힌 것은 4건입니다.)* |
| **요약값 불일치 (`summary_mismatch`)** | 원본 `observations`에 적힌 편의용 요약값과 실제 `mentions`·`citations` 상세 행을 대조합니다. 전체 456건 중 자사 언급 여부 불일치 **3건**, 언급 수 불일치 **2건**이 있었고 인용 수는 모두 일치했습니다. 대표 사례인 `OBS0127`은 원본 요약이 `false`이지만 `mentions`에 OrbitCRM이 실제로 기록되어 있어 **언급됨(`true`)**으로 바로잡아 집계합니다. |
| **출처 메타데이터 누락 (`source_metadata`)** | 인용된 출처 페이지에 제목(`title`)이 비어 있거나(2곳), 브랜드 소유(`is_brand_owned = true`)인데 소유 브랜드 ID가 비어 있는 출처(`SRC024`)를 인용한 응답 **55건**에 표시합니다. 제목이 없는 출처는 화면에서 URL을 대신 보여 줍니다. |

### 앱 화면과 SQL 뷰로 판정 확인하기

- **웹 화면에서 보기**: 왼쪽 메뉴 **데이터 품질**을 열면 전체 `456건`, 분석 포함 `430건`, 집계 제외 `26건`과 함께 경고가 있는 유효 응답(**포함 · 주의 63건**)을 바로 필터링해 볼 수 있어요. **수집·사용량**에서는 9월 실패 2건(`OBS0187`·`OBS0296`)과 10월 실패 3건(`OBS0305`·`OBS0311`·`OBS0317`)을 회차별로 나누어 확인합니다.
- **API와 DB 뷰로 보기**: `v_observation_quality`는 원본 관측 1건당 1행을 돌려주는 읽기 전용 SQL 뷰입니다([0001_quality.sql](../drizzle/0001_quality.sql)). API에서는 `GET /api/observations?included=true&signal=summary_mismatch`처럼 조건을 조합해 원하는 품질 사례만 바로 조회할 수 있습니다.

---

## 2부 · 데이터를 어떻게 저장하고 연결하나요?

### 데이터 흐름과 테이블 구성

PostgreSQL에는 역할에 따라 나뉜 **12개 테이블**이 있습니다([src/db/schema.ts](../src/db/schema.ts)). 원본 JSON 6종과 CSV에는 동일한 데이터가 들어 있으며, 시드 스크립트([src/db/seed.ts](../src/db/seed.ts))는 JSON 파일 6종을 읽어 초기 데이터를 적재합니다.

| 데이터 계층 | 포함 테이블 | 언제 누가 기록하나요? |
|---|---|---|
| **1. 추적 기준 정보** | `brands`, `topics`, `questions` | 초기 시드 적재 시 브랜드 5개와 질문 75개를 넣고, 질문에서 주제 15개를 추출해 만듭니다. |
| **2. 수집 원문과 언급·인용** | `observations`, `mentions`, `sources`, `citations` | 초기 시드 적재 시 관측 456건, 브랜드 언급 976건, 출처 49개, 인용 1,118건을 적재합니다. 재실행해도 중복 생성되지 않으며 원본 값이 달라지면 충돌 오류를 알립니다. |
| **3. 분석·인사이트·추천 원안** | `topic_analyses`, `insights`, `recommended_actions` | 분석 서비스([analysis.ts](../src/domain/analysis.ts))가 비교 범위와 진단·추천안 3종을 저장합니다. 처음 앱을 열었을 때 바로 시연할 수 있도록 기본 분석도 시드에 함께 준비됩니다. |
| **4. 마케터의 실행 작업과 이력** | `actions`, `action_events` | 마케터가 추천안을 내 작업으로 등록하거나 제목·상태를 수정할 때 작업 API([actions.ts](../src/domain/actions.ts))가 트랜잭션으로 기록합니다. |

> [!TIP]
> 문서의 테이블 구조를 실제 데이터와 나란히 보고 싶다면 터미널에서 `npm run db:studio`(Docker 환경은 `docker compose exec app npm run db:studio`)를 실행하고 [`https://local.drizzle.studio`](https://local.drizzle.studio)를 열어보세요!

### 테이블 관계도 (ERD)

선 하나는 외래 키(FK) 연결을 뜻해요. 예를 들어 질문 하나(`questions`)에 여러 수집 응답(`observations`)이 달리고, 추천 원안 하나(`recommended_actions`)에서 최대 하나의 실행 작업(`actions`)이 만들어집니다.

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

### 12개 테이블 데이터 사전

표를 읽을 때 참고할 간단한 용어예요.
- **PK(기본 키)**: 각 행을 구분하는 고유 ID입니다. 원본 데이터는 제공된 문자열 ID(`BR001`, `Q068`, `OBS0408`)를 그대로 쓰고, 앱에서 새로 만드는 분석·추천·작업·이력에는 PostgreSQL이 고유 `uuid`를 부여합니다.
- **FK(외래 키)**: 다른 테이블의 행을 가리키는 연결 고리입니다.
- **UNIQUE**: 중복 저장을 막는 제약입니다. `timestamptz`는 시간대가 포함된 시각, `jsonb`는 구조화된 JSON 데이터입니다.

#### 1. `brands` · 추적하는 자사 및 경쟁사 브랜드
| 필드 | 타입 | 제약 | 설명 | 예시 |
|---|---|---|---|---|
| `brand_id` | `text` | PK · 필수 | 브랜드 고유 ID | `BR001` |
| `name` | `text` | 필수 | 화면에 표시할 브랜드 이름 | `OrbitCRM` |
| `role` | `text` | 필수 | 자사(`target`)와 경쟁사(`competitor`) 구분 | `target` |
| `domain` | `text` | 필수 | 브랜드 대표 도메인 | `orbitcrm.example` |
| `description` | `text` | 선택 | 브랜드 및 고객층 소개 | `중소기업을 위한 CRM·영업 자동화 솔루션` |
| `archived_at` | `timestamptz` | 선택 | 추적 중단 시각 (현재 모두 `NULL`) | `NULL` |

#### 2. `topics` · 질문을 묶는 15개 주제
| 필드 | 타입 | 제약 | 설명 | 예시 |
|---|---|---|---|---|
| `topic_id` | `text` | PK · 필수 | 주제 고유 ID | `lead` |
| `label` | `text` | 필수 | 화면에 표시하는 주제명 (`questions.topic_label`에서 추출) | `리드 관리` |
| `description` | `text` | 선택 | 주제 범위 설명 | `NULL` |
| `archived_at` | `timestamptz` | 선택 | 보관 처리 시각 (`NULL`인 활성 주제만 목록 노출) | `NULL` |

#### 3. `questions` · AI 채널에 던진 75개 구매·탐색 질문
| 필드 | 타입 | 제약 | 설명 | 예시 |
|---|---|---|---|---|
| `question_id` | `text` | PK · 필수 | 질문 고유 ID | `Q068` |
| `topic_id` | `text` | FK → `topics` · 필수 | 소속 주제 ID | `lead` |
| `query` | `text` | 필수 | AI에 입력한 질문 문구 | `웹사이트 문의를 CRM 리드로 자동 등록하는 방법은?` |
| `search_intent` | `text` | 필수 | 검색 의도 (`informational` · `commercial` · `transactional`) | `informational` |
| `importance_score` | `smallint` | 필수 | 과제에서 부여한 합성 중요도 (`0~100`) | `83` |
| `estimated_monthly_interest` | `integer` | 필수 | 가정된 월간 관심도 지표 | `1100` |
| `language` / `country` | `text` | 필수 | 기대 답변 언어 및 대상 국가 | `ko` / `KR` |
| `archived_at` | `timestamptz` | 선택 | 질문 추적 중단 시각 | `NULL` |

#### 4. `observations` · 채널별 AI 답변 수집 시도 (456건)
| 필드 | 타입 | 제약 | 설명 | 예시 |
|---|---|---|---|---|
| `observation_id` | `text` | PK · 필수 | 수집 시도 고유 ID (원가표의 `COL001` 1회에 해당) | `OBS0408` |
| `question_id` | `text` | FK → `questions` · 필수 | 수집한 질문 ID | `Q068` |
| `channel` | `text` | 필수 | 수집 채널 (`ChatGPT` · `Gemini` · `Perplexity`) | `Perplexity` |
| `collected_at` | `timestamptz` | 필수 | 수집 시각 | `2026-10-06 14:00+09` |
| `response_text` | `text` | 선택 | 답변 원문 (실패 시 `NULL` 가능) | `리드 관리는 유입 경로 기록…` |
| `collection_status` | `text` | 필수 | 수집 상태 (`complete` · `partial` · `failed`) | `complete` |
| `target_mentioned` | `boolean` | 필수 | 원본 파일에 적힌 편의용 자사 언급 요약값 | `false` |
| `mention_count` / `citation_count` | `integer` | 필수 | 원본 파일에 적힌 브랜드 언급 수 / 인용 수 요약값 | `2` / `3` |
| `response_language` | `text` | 필수 | 실제 응답 언어 | `ko` |
| `source_snapshot_id` | `text` | 필수 | 수집 회차 ID (`SNAP-1`: 9월 15일, `SNAP-2`: 10월 6일) | `SNAP-2` |
| `quality_flag` | `text` | 선택 | 수집기가 남긴 원본 품질 표시 (`truncated`, `possible_duplicate` 등) | `NULL` |
| `question_snapshot` | `jsonb` | 필수 | 수집 당시 질문의 주제·문구·언어·국가 스냅샷 *(제품에서 추가)* | 3부 스냅샷 참고 |

#### 5. `mentions` · 답변에 등장한 브랜드 기록 (976건)
| 필드 | 타입 | 제약 | 설명 | 예시 |
|---|---|---|---|---|
| `mention_id` | `text` | PK · 필수 | 언급 고유 ID | `M00878` |
| `observation_id` | `text` | FK → `observations` · 필수 | 브랜드가 등장한 답변 ID | `OBS0408` |
| `brand_id` | `text` | FK → `brands` · 필수 | 등장한 브랜드 ID | `BR003` |
| `mention_rank` | `integer` | 필수 | 답변 내 첫 등장 순서 (1부터 시작) | `1` |
| `mention_context` | `text` | 필수 | 추천(`recommended`) 또는 단순 나열(`listed`) | `recommended` |
| `sentiment` | `text` | 필수 | 언급 어조 (`positive` · `neutral` · `negative`) | `neutral` |

#### 6. `sources` · 인용된 웹페이지 메타데이터 (49개)
| 필드 | 타입 | 제약 | 설명 | 예시 |
|---|---|---|---|---|
| `source_id` | `text` | PK · 필수 | 출처 페이지 고유 ID | `SRC042` |
| `domain` / `url` | `text` | 필수 | 도메인 및 전체 예시 URL (`.example` 가상 주소) | `https://marketbrief.example/report/retention` |
| `source_type` | `text` | 필수 | 출처 유형 (`report`, `official_docs`, `blog` 등) | `report` |
| `title` | `text` | 선택 | 페이지 제목 (없는 2곳은 화면에서 URL로 대체 노출) | `고객 이탈 관리 트렌드` |
| `is_brand_owned` | `boolean` | 필수 | 특정 브랜드 소유 페이지 여부 | `false` |
| `brand_id` | `text` | FK → `brands` · 선택 | 식별된 소유 브랜드 ID (제3자 출처 등 25곳은 `NULL`) | `NULL` |

#### 7. `citations` · 답변과 인용 페이지의 연결 (1,118건)
| 필드 | 타입 | 제약 | 설명 | 예시 |
|---|---|---|---|---|
| `citation_id` | `text` | PK · 필수 | 인용 연결 고유 ID | `C00983` |
| `observation_id` | `text` | FK → `observations` · 필수 | 인용이 포함된 답변 ID | `OBS0408` |
| `source_id` | `text` | FK → `sources` · 필수 | 인용된 출처 페이지 ID | `SRC042` |
| `citation_rank` | `integer` | 필수 | 답변 내 인용 순서 (1부터 시작) | `1` |
| `citation_context` | `text` | 필수 | 인용 역할 (`brand_official` · `comparison_table` · `user_review` · `supporting_reference`) | `supporting_reference` |

#### 8. `topic_analyses` · 주제·범위별 분석 실행 기록
| 필드 | 타입 | 제약 | 설명 | 예시 |
|---|---|---|---|---|
| `analysis_id` | `uuid` | PK · 필수 | 분석 기록 고유 ID | UUID |
| `topic_id` | `text` | FK → `topics` · 필수 | 분석 대상 주제 ID | `lead` |
| `target_brand_id` | `text` | FK → `brands` · 필수 | 분석 대상 브랜드 ID | `BR001` |
| `as_of_at` | `timestamptz` | 필수 | 현재 회차의 마지막 수집 시각 | `2026-10-06 14:00+09` |
| `baseline_analysis_id` | `uuid` | FK → `topic_analyses` · 선택 | 비교 기준이 된 이전 회차 분석 ID (`SNAP-1` 단독 분석은 `NULL`) | 이전 분석 UUID |
| `snapshot` | `jsonb` | 필수 · `cache_key` UNIQUE | 분석 범위, 캐시 키, 과금 월, 관측 판정, 비교 쌍 전체 스냅샷 | 3부 스냅샷 참고 |
| `created_at` | `timestamptz` | 필수 | 분석 생성 시각 | `2026-10-07 09:00+09` |

#### 9. `insights` · 분석에서 도출한 핵심 변화와 원인 가설
| 필드 | 타입 | 제약 | 설명 | 실제 저장 예시 |
|---|---|---|---|---|
| `insight_id` | `uuid` | PK · 필수 | 인사이트 고유 ID | UUID |
| `analysis_id` | `uuid` | FK → `topic_analyses` · 필수 | 상위 주제 분석 ID | UUID |
| `finding` | `text` | 필수 | 집계로 확인된 객관적 변화 사실 | `Perplexity에서 OrbitCRM 언급이 5/5 → 0/5로 감소했습니다.` |
| `cause_hypothesis` | `text` | 선택 | 마케터가 원문으로 검증할 원인 가설 | `경쟁사 자료가 웹 문의 등록과 유입 경로 추적을 더 구체적으로 설명했을 수 있습니다. 인용된 자료와 자사 설명을 대조해 확인하세요.` |
| `evidence_refs` | `jsonb` | 필수 | 인사이트를 뒷받침하는 이전·현재 회차 응답 ID 배열 | `{"baseline":["OBS0393",...],"current":["OBS0396",...]}` |
| `created_at` | `timestamptz` | 필수 | 생성 시각 | `2026-10-07 09:01+09` |

#### 10. `recommended_actions` · 인사이트별 3가지 개선 추천 원안
| 필드 | 타입 | 제약 | 설명 | 실제 저장 예시 |
|---|---|---|---|---|
| `recommendation_id` | `uuid` | PK · 필수 | 추천 원안 고유 ID | UUID |
| `insight_id` | `uuid` | FK → `insights` · 필수 | 상위 인사이트 ID | UUID |
| `option_no` | `smallint` | 필수 · `1~3` · `(insight_id, option_no)` UNIQUE | 추천안 표시 순번 (1~3) | `2` |
| `title` | `text` | 필수 | 처음 제안한 추천 작업 제목 | `문의 폼 연결 절차 보강하기` |
| `rationale` | `text` | 필수 | 이 추천을 제안한 질문·채널 근거 설명 | `Q068 · Perplexity에서 OrbitCRM 언급은 이전 있음, 현재 없음입니다. “웹사이트 문의를 CRM 리드로 자동 등록하는 방법은?”에 현재 자료가 어떻게 답하는지 검토합니다.` |
| `expected_output` | `text` | 필수 | 작업을 마쳤을 때 남길 기대 결과물 | `웹 문의에서 CRM 리드가 생성될 때까지의 설정 체크리스트` |
| `evidence_refs` | `jsonb` | 필수 | 선택한 질문·채널 및 전후 응답·인용 ID 포인터 | 아래 `Q068` JSON 예시 참고 |
| `steps` | `jsonb` | 필수 | 순서대로 실행할 단계 목록(문자열 배열) | `["두 회차의 원문과 인용을 대조한다.", "문의 폼 연결 절차 보강하기", "웹 문의에서 CRM 리드가 생성될 때까지의 설정 체크리스트을 남긴다."]` |
| `created_at` | `timestamptz` | 필수 | 원안 생성 시각 | `2026-10-07 09:02+09` |

#### 11. `actions` · 마케터가 실제로 채택·등록한 작업
| 필드 | 타입 | 제약 | 설명 | 예시 |
|---|---|---|---|---|
| `action_id` | `uuid` | PK · 필수 | 등록 작업 고유 ID | UUID |
| `recommendation_id` | `uuid` | FK → `recommended_actions` · UNIQUE · 필수 | 채택한 추천 원안 ID (추천 1개당 최대 1개 작업) | UUID |
| `title` | `text` | 필수 | 마케터가 편집·관리하는 현재 작업명 | `홈페이지 문의 폼 개선` |
| `target_url` | `text` | 선택 | 수정·점검할 대상 페이지의 `http(s)://` 주소 | `https://orbitcrm.example/features` |
| `status` | `text` | 필수 · CHECK | 진행 상태 (`todo` · `in_progress` · `applied`) | `applied` |
| `applied_at` | `timestamptz` | 선택 · CHECK | 실제 변경 적용 시각 (`status = 'applied'`일 때만 필수 저장) | `2026-10-07 00:00+09` |
| `created_at` / `updated_at` | `timestamptz` | 필수 | 최초 등록 시각 / 마지막 편집·상태 변경 시각 | `2026-10-07 15:05+09` |

#### 12. `action_events` · 작업 등록 및 상태 변경 타임라인 이력
| 필드 | 타입 | 제약 | 설명 | 예시 |
|---|---|---|---|---|
| `event_id` | `uuid` | PK · 필수 | 이력 고유 ID | UUID |
| `action_id` | `uuid` | FK → `actions` · 필수 | 대상 작업 ID | UUID |
| `event_type` | `text` | 필수 | 이벤트 종류 (`created` · `status_changed` · 향후 `remeasured`) | `status_changed` |
| `from_status` / `to_status` | `text` | 선택 | 변경 전 상태(`created` 시 `NULL`) / 변경 후 상태 | `in_progress` / `applied` |
| `occurred_at` | `timestamptz` | 필수 | 상태 변경을 기록한 시각 | `2026-10-07 15:05+09` |
| `measurement_analysis_id` | `uuid` | FK → `topic_analyses` · 선택 | 향후 재측정(`remeasured`) 시 연결할 후속 분석 ID | `NULL` |

---

## 3부 · 작업명을 바꿔도 왜 처음 근거가 남나요?

### 스냅샷과 근거 참조 구조

시간이 지나 질문 문구가 편집되거나 마케터가 작업 제목을 실무 용어로 바꾸더라도 *“당시 어떤 데이터를 보고 이 결정을 내렸는가?”*를 그대로 재현할 수 있도록 단계마다 스냅샷을 남깁니다.

| 저장 위치 | 보관하는 정보와 역할 |
|---|---|
| `observations.question_snapshot` | 수집 당시 질문의 `topic_id`, `topic_label`, `query`, `language`, `country`를 보관합니다. 나중에 질문 분류가 바뀌어도 수집 당시 기준을 잃지 않아요. |
| `topic_analyses.snapshot` | 판정 규칙 버전(`ko-v1`), 동일 요청 재사용을 판별하는 SHA-256 `cache_key`, 과금 월(`billing_month` — 초기 시드 및 기준 회차는 `null`), 측정 범위(`scope`), 각 시도의 채택·제외 판정(`attempts[]`), 비교 쌍(`comparison_pairs[]`)을 통째로 기록합니다. |
| `insights.evidence_refs` | 인사이트 전체를 뒷받침하는 전후 응답 ID 목록(`baseline[]`, `current[]`)을 담습니다. |
| `recommended_actions.evidence_refs` | 그중 **해당 추천안 하나가 직접 근거로 삼은 질문·채널·전후 응답 1쌍과 대표 인용 ID**를 가리킵니다. |

### 실제 Q068 근거 저장과 복원 예시

**리드 관리(`lead`) · Perplexity** 범위에서는 9월 15일 `5/5` 언급에서 10월 6일 `0/5` 언급으로 떨어진 변화를 바탕으로, 아래처럼 서로 다른 질문과 인용 출처를 가리키는 3가지 추천안이 만들어집니다.

| 순번 · 추천안 제목 | 연결 질문 | 9월 15일 답변 · 첫 인용 → 출처 | 10월 6일 답변 · 첫 인용 → 출처 | 기대 결과물 |
|---|---|---|---|---|
| **01 · 웹 문의 자동 등록 설명 대조하기** | `Q066` | `OBS0393` · `C00942` → `SRC022` | `OBS0396` · `C00949` → `SRC044` | 리드 수집 가이드의 자동 등록 설명을 인용 자료와 대조한 수정안 |
| **02 · 문의 폼 연결 절차 보강하기** | `Q068` | `OBS0405` · `C00975` → `SRC022` | `OBS0408` · `C00983` → `SRC042` | 웹 문의에서 CRM 리드가 생성될 때까지의 설정 체크리스트 |
| **03 · 리드 관리 체험 안내 점검하기** | `Q070` | `OBS0417` · `C01011` → `SRC032` | `OBS0420` · `C01020` → `SRC043` | 체험 페이지에서 리드 수집을 직접 확인하는 시나리오 |

두 번째 추천안(`Q068`)의 `recommended_actions.evidence_refs`에는 다음과 같은 JSON이 저장돼요.

```json
{
  "question_id": "Q068",
  "channel": "Perplexity",
  "baseline": { "observation_id": "OBS0405", "citation_ids": ["C00975"] },
  "current": { "observation_id": "OBS0408", "citation_ids": ["C00983"] }
}
```

1. **저장 전 무결성 대조**: JSON 내부의 관측·인용 ID는 DB 외래 키만으로 검증하기 어렵기 때문에, [analysis.ts](../src/domain/analysis.ts)의 `verifyRecommendationEvidence()`가 저장 직전에 해당 응답들이 인사이트의 비교 쌍에 실제로 속하는지, 그리고 선택한 `citation_ids`가 실제로 그 `observation_id`에 달린 인용인지 SQL로 대조합니다.
2. **작업 편집 후에도 끊기지 않는 연결**: 마케터가 작업 제목을 `홈페이지 문의 폼 개선`으로 바꾸면 `actions.title`만 업데이트되고, 외래 키인 `actions.recommendation_id`는 원래의 `recommended_actions` 행을 계속 가리킵니다. 덕분에 언제든 **내 작업 상세 → 답변 근거**를 열면 `OBS0405`와 `OBS0408` 원문, 그리고 `C00975`·`C00983` 인용 표시가 처음 그대로 복원됩니다.
3. **적용 후 재측정 확장 설계**: 작업을 `applied`로 바꾸면 `applied_at`을 기록하고, 현재 데이터셋에는 10월 6일 이후 수집본이 없으므로 화면에 **재측정 대기**를 안내합니다. 향후 새 회차가 수집되면 `action_events`의 `remeasured` 이벤트와 `measurement_analysis_id`(`UNIQUE(action_id, measurement_analysis_id)`)로 적용 후 변화를 연결할 수 있도록 스키마를 열어 두었습니다.
