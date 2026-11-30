# 데이터 모델과 근거 복원

마케터가 **문의 폼 연결 절차 보강하기**를 **홈페이지 문의 폼 개선**으로 바꾸면 무엇이 달라질까요? 내 작업에는 새 이름이 표시됩니다. 작업 상세를 열면 예전 추천, 추천 당시의 질문, 두 답변의 원문과 인용 출처를 다시 확인할 수 있습니다. 이를 위해 VIVI는 제공받은 자료, 분석 결과, 마케터가 선택한 작업을 서로 연결해 저장합니다. [실제 Q068 근거 예시](#근거-스냅샷과-복원)

## 어떤 데이터가 어디에서 생기나요?

| 저장하는 내용 | 테이블 | 누가 언제 기록하나요? |
|---|---|---|
| 추적할 브랜드·주제·질문 | `brands`, `topics`, `questions` | 처음 실행할 때 제공된 브랜드 5개와 질문 75개를 넣습니다. 질문에서 주제 15개를 추출합니다. |
| 답변과 그 안의 언급·인용 | `observations`, `mentions`, `sources`, `citations` | 같은 초기 적재 과정에서 제공된 수집 시도 456건, 언급 976건, 출처 49곳, 인용 1,118건을 넣습니다. 마케터는 화면에서 원문을 읽을 수 있습니다. |
| 주제 분석·인사이트·추천 원안 | `topic_analyses`, `insights`, `recommended_actions` | 분석 서비스가 비교 범위와 결과를 저장합니다. 초기 데이터에는 바로 열어 볼 수 있는 분석 예시도 함께 준비합니다. |
| 마케터의 작업과 이력 | `actions`, `action_events` | 마케터가 추천을 등록하거나 상태를 바꿀 때 작업 API가 저장합니다. 제공 파일에는 마케터가 수행한 작업 이력이 없습니다. |

원본 JSON과 CSV에는 같은 자료가 들어 있습니다. VIVI는 초기 적재에 JSON 여섯 종류를 사용합니다. 현재 앱에서 마케터가 기록을 만드는 경로는 분석 실행과 작업 등록·편집입니다. 추적 대상 편집, 실시간 수집, 적용 후 자동 재측정은 후속 개발 범위입니다. [원본 데이터 안내](../VIVI_MVP_Sample_Dataset/README.md) · [초기 적재 코드](../src/db/seed.ts)

## 표 사이의 연결은 어떻게 읽나요?

Q068은 웹사이트 문의를 CRM에 자동 등록하는 방법을 묻습니다. 이 질문을 여러 번 수집했으므로 답변은 여럿입니다. 10월 6일 Perplexity 답변 `OBS0408`의 첫 인용 `C00983`이 가리키는 페이지는 `SRC042`입니다. 같은 질문의 다른 날짜 답변도 독립된 기록으로 남습니다.

아래 그림의 선은 한 표가 다른 표의 행을 가리키는 관계입니다. 한 답변에 여러 브랜드가 나오면 `mentions`가 답변과 브랜드를 연결합니다. 여러 페이지를 인용하면 `citations`가 답변과 페이지를 연결합니다. 여러 주제에서 같은 브랜드를 분석하면 `topic_analyses`가 주제와 브랜드를 연결합니다. 각 선에 해당하는 실제 필드 이름은 아래 데이터 사전의 ‘연결·필수 여부’에서 확인할 수 있습니다.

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

## 데이터 사전

**행**은 질문 하나나 인용 한 건처럼 표에 저장하는 기록 하나입니다. **기본 키(PK)**는 행을 구분하는 고유 ID이고, **외래 키(FK)**는 다른 표에서 가리키는 행의 ID입니다. **UNIQUE**가 있으면 같은 값을 두 번 저장할 수 없습니다. **필수**는 반드시 값이 있어야 하고, **선택**은 NULL로 비워 둘 수 있다는 뜻입니다.

`text`는 글자, `integer`와 `smallint`는 정수, `boolean`은 참·거짓입니다. `timestamptz`는 시간대를 고려해 시각을 저장하고, `jsonb`는 관련된 값 여러 개를 하나의 구조로 보관합니다. 원본 ID는 제공 파일의 값을 사용합니다. 앱이 만드는 기록에는 PostgreSQL이 고유 ID(`uuid`)를 부여합니다. 예시의 A1·I1·R1·W1·E1은 각각 분석·인사이트·추천·작업·이력 ID를 짧게 쓴 표기입니다. 제품 기록의 작업명과 시각은 형식을 설명하기 위한 예시입니다. [실제 테이블 정의](../src/db/schema.ts)

### 1. brands · 어떤 브랜드를 추적하나요?

OrbitCRM 한 곳과 경쟁사 네 곳을 담습니다. 언급 기록과 인용 페이지는 이 표의 브랜드 ID로 연결됩니다.

| 필드 | PostgreSQL 타입 | 연결·필수 여부 | 무엇을 저장하나요? | 예시 |
|---|---|---|---|---|
| `brand_id` | text | PK · 필수 | 브랜드를 구분하는 ID입니다. 이름이 바뀌어도 같은 값을 사용합니다. | BR001 |
| `name` | text | 필수 | 화면에 표시하는 브랜드 이름입니다. | OrbitCRM |
| `role` | text | 필수 | 자사(target)와 경쟁사(competitor)를 구분합니다. | target |
| `domain` | text | 필수 | 브랜드의 대표 도메인입니다. | orbitcrm.example |
| `description` | text | 선택 | 제품과 고객층을 설명합니다. | 중소기업을 위한 CRM·영업 자동화 솔루션 |
| `archived_at` | timestamptz | 선택 | 추적을 중단한 시각입니다. 현재 제공분에서는 비어 있습니다. | NULL |

### 2. topics · 어떤 질문을 함께 보나요?

주제 한 개가 한 행입니다. 초기 적재에서 질문에 적힌 주제 ID와 이름을 모아 15개 주제를 만듭니다. 주제 목록은 보관 시각이 비어 있는 주제를 표시합니다.

| 필드 | PostgreSQL 타입 | 연결·필수 여부 | 무엇을 저장하나요? | 예시 |
|---|---|---|---|---|
| `topic_id` | text | PK · 필수 | 주제를 구분하는 ID입니다. | lead |
| `label` | text | 필수 | 질문 파일의 topic_label에서 가져온 주제 이름입니다. | 리드 관리 |
| `description` | text | 선택 | 어떤 질문을 이 주제에 포함할지 설명하는 선택 항목입니다. | NULL |
| `archived_at` | timestamptz | 선택 | 주제를 보관한 시각입니다. 비어 있으면 목록에 표시합니다. | NULL |

### 3. questions · 고객은 무엇을 물었나요?

질문은 현재 한 주제에 속합니다. 한 주제 안에도 정보 탐색, 제품 비교, 체험 신청처럼 목적이 다른 질문이 있습니다. Q068은 웹사이트 문의를 CRM에 자동으로 등록하는 방법을 묻습니다.

| 필드 | PostgreSQL 타입 | 연결·필수 여부 | 무엇을 저장하나요? | 예시 |
|---|---|---|---|---|
| `question_id` | text | PK · 필수 | 질문을 구분하는 ID입니다. | Q068 |
| `topic_id` | text | FK → topics.topic_id · 필수 | 현재 이 질문이 속한 주제를 가리킵니다. | lead |
| `query` | text | 필수 | AI 채널에 보내는 질문 문구입니다. | 웹사이트 문의를 CRM 리드로 자동 등록하는 방법은? |
| `search_intent` | text | 필수 | 정보 탐색(informational), 비교·추천(commercial), 체험·구매(transactional) 중 하나입니다. | informational |
| `importance_score` | smallint | 필수 | 0~100의 합성 중요도입니다. | 83 |
| `estimated_monthly_interest` | integer | 필수 | 제공자가 가정한 월간 관심도입니다. 실제 검색량을 측정한 값은 아닙니다. | 1100 |
| `language` | text | 필수 | 기대하는 답변의 언어입니다. | ko |
| `country` | text | 필수 | 질문이 대상으로 하는 국가입니다. | KR |
| `archived_at` | timestamptz | 선택 | 질문 추적을 중단한 시각입니다. | NULL |

### 4. observations · 답변을 받으려고 몇 번 시도했나요?

질문 하나를 한 채널에서 한 번 수집할 때마다 기록 한 건을 둡니다. 답변이 비었거나 같은 질문을 다시 수집해도 각 시도에 고유 ID가 있습니다. 이 단위는 비용표의 수집 1회(COL001)에 해당합니다. 동일한 원본을 다시 적재하면 기존 기록을 재사용하고, 같은 ID에 다른 수집 내용이 들어오면 충돌을 알립니다.

| 필드 | PostgreSQL 타입 | 연결·필수 여부 | 무엇을 저장하나요? | 예시 |
|---|---|---|---|---|
| `observation_id` | text | PK · 필수 | 응답과 실패 시도를 각각 구분하는 ID입니다. | OBS0408 |
| `question_id` | text | FK → questions.question_id · 필수 | 어느 질문을 보냈는지 나타냅니다. | Q068 |
| `channel` | text | 필수 | 답변을 수집한 AI 채널입니다. | Perplexity |
| `collected_at` | timestamptz | 필수 | 이 시도를 수집한 시각입니다. | 2026-10-06 14:00+09 |
| `response_text` | text | 선택 | 응답 원문입니다. 실패한 시도는 본문이 비어 있을 수 있습니다. | 리드 관리는 유입 경로 기록, 리드 점… |
| `collection_status` | text | 필수 | 수집 완료(complete), 부분 수집(partial), 실패(failed)를 구분합니다. | complete |
| `target_mentioned` | boolean | 필수 | 제공 파일에 적힌 자사 언급 여부입니다. | false |
| `mention_count` | integer | 필수 | 제공 파일에 적힌 브랜드 언급 수입니다. | 2 |
| `citation_count` | integer | 필수 | 제공 파일에 적힌 인용 수입니다. | 3 |
| `response_language` | text | 필수 | 실제 응답의 언어입니다. | ko |
| `source_snapshot_id` | text | 필수 | 수집 회차 ID입니다. 같은 회차의 재시도는 이 값을 공유합니다. | SNAP-2 |
| `quality_flag` | text | 선택 | 수집기가 남긴 표시입니다. truncated는 잘림, possible_duplicate는 중복 의심, language_mismatch는 언어 불일치, collection_failed는 수집 실패를 뜻합니다. | NULL |
| `question_snapshot` | jsonb | 필수 · 제품에서 추가 | 수집 당시 질문의 주제·문구·언어·국가를 보관합니다. | 아래 근거 스냅샷 참고 |

### 5. mentions · 답변에 어떤 브랜드가 나왔나요?

한 답변에서 특정 브랜드의 첫 등장 순서와 맥락을 기록합니다. 같은 답변에서 브랜드 여러 곳을 언급하면 브랜드마다 행이 있습니다. 언급률은 해당 브랜드가 등장한 응답 수를 기준으로 계산합니다.

| 필드 | PostgreSQL 타입 | 연결·필수 여부 | 무엇을 저장하나요? | 예시 |
|---|---|---|---|---|
| `mention_id` | text | PK · 필수 | 언급 한 건을 구분하는 ID입니다. | M00878 |
| `observation_id` | text | FK → observations.observation_id · 필수 | 이 브랜드가 등장한 답변을 가리킵니다. | OBS0408 |
| `brand_id` | text | FK → brands.brand_id · 필수 | 등장한 브랜드를 가리킵니다. | BR003 |
| `mention_rank` | integer | 필수 | 답변에서 처음 등장한 순서입니다. 1부터 셉니다. | 1 |
| `mention_context` | text | 필수 | 근거를 들어 추천하면 recommended, 이름을 나열하면 listed입니다. | recommended |
| `sentiment` | text | 필수 | 해당 언급의 어조입니다. positive, neutral, negative를 사용합니다. | neutral |

### 6. sources · 어느 페이지를 인용했나요?

페이지마다 한 행을 둡니다. 같은 페이지를 여러 답변이 인용할 수 있습니다. 출처 49개 중 제목이 없는 페이지는 2개이고, 소유 브랜드 ID가 없는 페이지는 25개입니다. 이 중 브랜드 소유라고 표시됐지만 소유주를 식별할 수 없는 페이지는 SRC024입니다. 제공 자료의 .example 주소는 가상의 URL입니다.

| 필드 | PostgreSQL 타입 | 연결·필수 여부 | 무엇을 저장하나요? | 예시 |
|---|---|---|---|---|
| `source_id` | text | PK · 필수 | 인용 페이지를 구분하는 ID입니다. | SRC042 |
| `domain` | text | 필수 | 페이지가 속한 도메인입니다. | marketbrief.example |
| `url` | text | 필수 | 제공 자료에 실린 페이지 주소입니다. | https://marketbrief.example/report/retention |
| `source_type` | text | 필수 | 제품 페이지 등 원본에서 구분한 출처 유형입니다. | report |
| `title` | text | 선택 | 페이지 제목입니다. 제목이 없으면 화면에 URL을 표시합니다. | 고객 이탈 관리 트렌드 |
| `is_brand_owned` | boolean | 필수 | 브랜드 소유로 분류된 페이지인지 나타냅니다. | false |
| `brand_id` | text | FK → brands.brand_id · 선택 | 식별된 소유 브랜드를 가리킵니다. 제3자 페이지는 비어 있을 수 있습니다. | NULL |

### 7. citations · 어느 답변이 그 페이지를 인용했나요?

답변 한 건과 페이지 한 곳의 연결을 기록합니다. 같은 출처여도 인용한 답변이 다르면 별개의 인용 ID가 생깁니다. 추천은 이 ID를 저장하므로 어느 답변의 몇 번째 인용을 골랐는지 알 수 있습니다.

| 필드 | PostgreSQL 타입 | 연결·필수 여부 | 무엇을 저장하나요? | 예시 |
|---|---|---|---|---|
| `citation_id` | text | PK · 필수 | 답변 안의 인용 한 건을 구분하는 ID입니다. | C00983 |
| `observation_id` | text | FK → observations.observation_id · 필수 | 인용이 등장한 답변을 가리킵니다. | OBS0408 |
| `source_id` | text | FK → sources.source_id · 필수 | 인용한 페이지를 가리킵니다. | SRC042 |
| `citation_rank` | integer | 필수 | 답변 안에서 인용된 순서입니다. 1부터 셉니다. | 1 |
| `citation_context` | text | 필수 | 공식 자료(brand_official), 비교표(comparison_table), 후기(user_review), 참고 자료(supporting_reference)를 구분합니다. | supporting_reference |

### 8. topic_analyses · 어떤 조건에서 변화를 계산했나요?

대상 브랜드, 주제, 회차, 채널과 그때의 결과를 함께 저장합니다. 동일한 근거로 같은 분석을 요청하면 기존 결과를 다시 읽습니다. 분석 범위나 근거가 달라지면 새 기록을 만들어 이전 분석을 보존합니다.

| 필드 | PostgreSQL 타입 | 연결·필수 여부 | 무엇을 저장하나요? | 예시 |
|---|---|---|---|---|
| `analysis_id` | uuid | PK · 필수 | 저장한 분석 한 건을 구분합니다. | A1 |
| `topic_id` | text | FK → topics.topic_id · 필수 | 분석한 주제를 가리킵니다. | lead |
| `target_brand_id` | text | FK → brands.brand_id · 필수 | 언급 여부를 측정한 브랜드를 가리킵니다. | BR001 |
| `as_of_at` | timestamptz | 필수 | 해당 회차 전체의 마지막 수집 시각입니다. | 2026-10-06 14:00+09 |
| `baseline_analysis_id` | uuid | FK → topic_analyses.analysis_id · 선택 | 같은 주제·브랜드에서 비교 기준으로 사용한 이전 분석을 가리킵니다. 첫 회차에는 비워 둡니다. | 9월 15일 분석의 UUID |
| `snapshot` | jsonb | 필수 | 당시의 측정 범위, 판정, 비교한 응답 쌍과 집계 결과를 보관합니다. | 아래 JSON 규격 참고 |
| `created_at` | timestamptz | 필수 | 이 분석 기록을 생성한 시각입니다. | 2026-10-07 09:00+09 |

### 9. insights · 자료에서 무엇을 발견했나요?

이 표의 한 행은 주제 분석에서 관찰한 변화 한 가지입니다. 실제로 센 결과와 추가 검토가 필요한 원인 가설을 따로 읽을 수 있습니다.

| 필드 | PostgreSQL 타입 | 연결·필수 여부 | 무엇을 저장하나요? | 예시 |
|---|---|---|---|---|
| `insight_id` | uuid | PK · 필수 | 발견 한 건을 구분합니다. | I1 |
| `analysis_id` | uuid | FK → topic_analyses.analysis_id · 필수 | 이 발견을 낳은 주제 분석을 가리킵니다. | A1 |
| `finding` | text | 필수 | 전후 응답에서 확인한 사실을 기록합니다. | Perplexity에서 OrbitCRM 언급이 5/5에서 0/5로 감소했습니다. |
| `cause_hypothesis` | text | 선택 | 마케터가 검토할 원인 가설입니다. 제시할 가설이 없으면 비워 둡니다. | 경쟁사 자료가 웹 문의 등록을 더 구체적으로 설명했을 수 있습니다. |
| `evidence_refs` | jsonb | 필수 | 이 발견의 근거인 이전·현재 회차의 응답 ID 목록입니다. | 아래 JSON 규격 참고 |
| `created_at` | timestamptz | 필수 | 이 발견을 기록한 시각입니다. | 2026-10-07 09:01+09 |

### 10. recommended_actions · 무엇을 고칠 수 있나요?

개선이 필요한 인사이트에는 서로 비교할 세 가지 추천안을 저장합니다. 각 추천안에는 독자적인 근거와 기대 결과물이 있습니다. 같은 인사이트 안에서는 표시 순번을 중복해서 사용할 수 없습니다.

| 필드 | PostgreSQL 타입 | 연결·필수 여부 | 무엇을 저장하나요? | 예시 |
|---|---|---|---|---|
| `recommendation_id` | uuid | PK · 필수 | 추천안 하나를 구분합니다. | R1 |
| `insight_id` | uuid | FK → insights.insight_id · 필수 | 이 작업을 제안한 근거가 있는 인사이트를 가리킵니다. | I1 |
| `option_no` | smallint | 필수 | 세 추천안의 표시 순번입니다. 1부터 3까지 사용합니다. | 2 |
| `title` | text | 필수 | 마케터에게 처음 제안한 작업명입니다. | 문의 폼 연결 절차 보강하기 |
| `rationale` | text | 필수 | 어떤 관찰을 근거로 이 작업을 제안했는지 설명합니다. | Q068의 전후 언급 차이를 보고 문의 등록 설명을 검토합니다. |
| `expected_output` | text | 필수 | 작업을 마치면 만들 결과물입니다. 추천 생성 시 확정합니다. | 웹 문의에서 CRM 리드가 생성될 때까지의 설정 체크리스트 |
| `evidence_refs` | jsonb | 필수 | 이 추천에서 선택한 질문·채널, 전후 응답과 각 응답의 인용 ID를 보관합니다. | 아래 Q068 예시 |
| `steps` | jsonb | 필수 | 실행할 단계를 순서대로 담은 문자열 목록입니다. | 전후 원문과 인용 대조 → 문의 폼 절차 보강 → 설정 체크리스트 작성 |
| `created_at` | timestamptz | 필수 | 원안을 생성한 시각입니다. | 2026-10-07 09:02+09 |

### 11. actions · 마케터가 실제로 선택한 일은 무엇인가요?

추천안을 열면 추천 제목으로 작업 초안을 시작합니다. 마케터가 제목과 대상 페이지를 정해 등록하면 작업이 생깁니다. 같은 추천을 다시 등록해도 같은 작업을 돌려줍니다. 작업명을 편집해도 원래 추천의 제목과 결과물은 유지됩니다.

| 필드 | PostgreSQL 타입 | 연결·필수 여부 | 무엇을 저장하나요? | 예시 |
|---|---|---|---|---|
| `action_id` | uuid | PK · 필수 | 내 작업에서 사용하는 ID입니다. | W1 |
| `recommendation_id` | uuid | FK → recommended_actions.recommendation_id · UNIQUE · 필수 | 마케터가 채택한 추천안입니다. 한 추천에서 최대 한 작업만 만들 수 있습니다. | R1 |
| `title` | text | 필수 | 작업 목록에 표시하는 현재 이름입니다. | 홈페이지 문의 폼 개선 |
| `target_url` | text | 선택 | 마케터가 수정하거나 검토할 페이지의 선택 주소입니다. | https://orbitcrm.example/features |
| `status` | text | 필수 | 할 일(todo), 진행 중(in_progress), 적용 완료(applied) 중 하나입니다. | in_progress |
| `applied_at` | timestamptz | 선택 | 실제로 변경을 적용한 시각입니다. 적용 완료일 때만 값을 저장합니다. | 2026-10-07 15:00+09 |
| `created_at` | timestamptz | 필수 | 처음 등록한 시각입니다. | 2026-10-07 10:00+09 |
| `updated_at` | timestamptz | 필수 | 마지막으로 작업 내용이나 상태를 바꾼 시각입니다. | 2026-10-07 15:05+09 |

### 12. action_events · 작업 상태는 언제 바뀌었나요?

작업 등록과 최초 이력을 함께 저장합니다. 상태를 바꿀 때도 작업과 이력을 함께 저장해 둘 중 하나만 반영되는 상황을 막습니다. 동일한 등록·상태 변경 요청을 재시도해도 같은 이력이 늘지 않습니다. 작업명 편집은 작업의 수정 시각에 반영합니다.

| 필드 | PostgreSQL 타입 | 연결·필수 여부 | 무엇을 저장하나요? | 예시 |
|---|---|---|---|---|
| `event_id` | uuid | PK · 필수 | 이력 한 건을 구분합니다. | E1 |
| `action_id` | uuid | FK → actions.action_id · 필수 | 어느 작업에서 일어난 일인지 가리킵니다. | W1 |
| `event_type` | text | 필수 | 등록(created)과 상태 변경(status_changed)을 기록합니다. remeasured는 후속 재측정용입니다. | status_changed |
| `from_status` | text | 선택 | 상태를 바꾸기 전 단계입니다. 등록 시에는 비워 둡니다. | in_progress |
| `to_status` | text | 선택 | 등록·상태 변경 직후의 단계입니다. 등록 시에는 todo입니다. | applied |
| `occurred_at` | timestamptz | 필수 | 이력을 기록한 시각입니다. 실제 적용 시각은 작업의 applied_at에 따로 저장합니다. | 2026-10-07 15:05+09 |
| `measurement_analysis_id` | uuid | FK → topic_analyses.analysis_id · 선택 | 향후 적용 후 측정 결과를 연결할 분석 ID입니다. 재측정 이벤트에서만 사용합니다. | 후속 분석의 UUID |

## 근거 스냅샷과 복원

**스냅샷**은 나중에 같은 판단을 다시 설명할 수 있도록 그때 사용한 값을 보관한 기록입니다. 예를 들어 질문의 현재 이름을 읽으면 시간이 지나며 달라질 수 있습니다. VIVI는 수집 시도에 당시 문구를 따로 보관하고, 분석과 추천에는 실제로 비교한 답변의 ID를 기록합니다. 두 회차 모두 과거의 질문 편집 내역이 없으므로 초기 적재에서는 제공된 질문 문구를 각 시도의 당시 문구로 사용합니다.

| 저장 위치 | 나중에 확인할 수 있는 것 |
|---|---|
| `observations.question_snapshot` | 질문의 당시 주제 ID·이름, 질문 문구, 언어와 국가를 확인합니다. 예를 들어 Q068은 리드 관리 주제의 한국어 질문입니다. |
| `topic_analyses.snapshot.scope`, `rule_version` | 주제와 브랜드의 ID·이름, 현재·기준 회차, 채널, 언어, 국가와 판정 규칙 버전(`ko-v1`)을 확인합니다. |
| `snapshot.cache_key`, `billing_month` | 같은 분석을 다시 요청했는지 판별하는 SHA-256 값과 새 추천 세트의 비용을 계산할 월(서울 시각 기준 YYYY-MM)을 보관합니다. 초기 적재·기준 분석·규칙만으로 처리한 분석의 비용 월은 NULL입니다. 같은 키로는 분석이 두 번 저장되지 않습니다. |
| `snapshot.questions[]`, `attempts[]` | 선택한 현재 회차·채널에서 시도한 질문의 ID·문구·언어·국가를 보관합니다. 시도마다 응답 ID, 질문 ID, 채널, 채택 여부, 신호들, 제외 이유, 같은 조합에서 채택한 응답 ID를 기록합니다. 실패만 한 질문도 들어갑니다. |
| `snapshot.totals`, `by_channel` | 현재 회차의 유효 응답 수(`eligible`)와 그중 대상 브랜드가 등장한 응답 수(`mentioned`)를 보관합니다. `totals`는 선택 범위의 값이고, `by_channel`은 이 주제의 세 채널 각각의 값입니다. |
| `snapshot.comparison_pairs[]` | 이전·현재 응답 ID와 공통 질문 ID·문구·채널을 보관합니다. 양쪽의 문구·언어·국가까지 같아야 하며, 첫 회차에는 빈 목록입니다. 비교 쌍이 없으면 API의 변화량(`delta_pp`)은 NULL입니다. |
| `insights.evidence_refs` | 인사이트 전체를 뒷받침하는 이전 회차와 현재 회차의 응답 ID 목록을 각각 `baseline`과 `current`에 보관합니다. |
| `recommended_actions.evidence_refs` | 그중 해당 추천이 사용한 질문·채널·전후 응답 한 쌍과 양쪽에서 고른 인용 ID를 보관합니다. 인용이 없는 쪽의 `citation_ids`는 빈 목록입니다. |

리드 관리의 Perplexity 언급은 두 회차에서 5/5에서 0/5로 감소했습니다. 이전 Q066 답변에는 OrbitCRM 추천이 있고, 최신 답변에는 PicoSales·LeadFlow 추천과 ClientNest 나열이 있습니다. 이 자료로 어떤 브랜드가 언급됐는지는 확인할 수 있습니다. 자사 페이지의 설명이 부족했는지는 마케터가 두 페이지를 대조해 확인할 가설입니다. [분석 저장 코드](../src/domain/analysis.ts) · [표본 비교 코드](../src/domain/topics.ts)

| 선택한 추천 · Perplexity 질문 | 9월 15일 답변 · 첫 인용 → 출처 | 10월 6일 답변 · 첫 인용 → 출처 | 마케터가 만들 결과물 |
|---|---|---|---|
| 웹 문의 자동 등록 설명 대조하기 · Q066 | OBS0393 · C00942 → SRC022 | OBS0396 · C00949 → SRC044 | 리드 수집 가이드의 자동 등록 설명을 인용 자료와 대조한 수정안 |
| 문의 폼 연결 절차 보강하기 · Q068 | OBS0405 · C00975 → SRC022 | OBS0408 · C00983 → SRC042 | 웹 문의에서 CRM 리드가 생성될 때까지의 설정 체크리스트 |
| 리드 관리 체험 안내 점검하기 · Q070 | OBS0417 · C01011 → SRC032 | OBS0420 · C01020 → SRC043 | 체험 페이지에서 리드 수집을 직접 확인하는 시나리오 |

Q068 추천의 근거는 다음과 같이 저장합니다. 이전 회차의 `C00975`와 현재 회차의 `C00983`은 서로 다른 답변에 달린 인용입니다.

```json
{
  "question_id": "Q068",
  "channel": "Perplexity",
  "baseline": { "observation_id": "OBS0405", "citation_ids": ["C00975"] },
  "current": { "observation_id": "OBS0408", "citation_ids": ["C00983"] }
}
```

분석 서비스는 인사이트의 비교 표본에서 추천 근거를 고른 뒤 질문·채널·회차와 응답 ID를 대조합니다. 각 응답에서 인용 순위와 ID 순으로 첫 항목을 선택하고, 인용이 해당 답변에 속하는지도 저장 전에 검사합니다. 이 ID들은 JSON 안에 있어 서비스에서 확인합니다. 작업에서 추천 원안으로 가는 연결은 데이터베이스의 외래 키가 보장합니다. 작업명을 바꾼 뒤에도 원안에서 같은 결과물과 전후 답변을 열 수 있습니다. [추천안 비교](https://www.figma.com/design/XavhMQMv3Kd8Vj4HzJ7zW6/VIVI?node-id=106-291)

작업이 적용 완료되면 실제 적용일을 저장합니다. 제공 자료에는 10월 6일 이후 수집된 답변이 없어 작업 후 변화는 **재측정 대기**로 표시합니다. 향후 새 회차가 생기면 같은 브랜드·질문·채널의 적용 후 유효 응답을 측정 이력에 연결할 수 있도록 설계했습니다. 동일한 작업과 후속 분석의 조합은 한 번만 기록할 수 있습니다.
