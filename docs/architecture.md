# 실행 환경과 API 계약

React와 TypeScript로 만든 화면은 Next.js 안의 Node.js API를 호출합니다. PostgreSQL은 제공된 두 회차의 관측 데이터와 앱에서 만든 분석 결과, 작업, 상태 변경 이력을 저장합니다. 화면을 새로 열면 같은 DB에서 작업과 당시의 추천 근거를 다시 읽습니다. [화면 코드](../src/components/) · [API 경로](../src/app/api/) · [DB 관계와 필드](data-model.md)

## 평가자용 실행

Docker Engine과 Docker Compose를 준비하고 저장소 루트에서 실행합니다. 새 체크아웃에서 환경 파일은 처음 한 번 복사합니다. macOS에서 Colima를 사용한다면 먼저 `colima start`를 실행하고 `docker context show`로 연결 대상을 확인합니다.

```sh
cp .env.example .env
docker compose up --build
```

첫 빌드에서 Docker 이미지와 npm 패키지를 내려받습니다. DB가 준비되면 앱 컨테이너가 테이블을 만들고 원본과 대표 추천을 적재한 뒤 서버를 시작합니다. 분석 생성기는 제공 데이터로 동작하므로 모델 API 키 없이 시연할 수 있습니다. [앱 열기](http://localhost:3000) · [Scalar에서 API 실행](http://localhost:3000/docs) · [Compose 설정](../compose.yaml) · [이미지 빌드와 시작 명령](../Dockerfile)

저장된 작업을 확인하려면 작업을 하나 등록한 뒤 `docker compose restart`를 실행합니다. 앱이 다시 열리면 **내 작업**에서 같은 제목과 상태를 확인합니다. 사용을 마칠 때는 `docker compose down`, 다시 시작할 때는 `docker compose up -d`를 사용합니다. DB 파일을 보관하는 `pgdata` 볼륨이 두 실행을 연결합니다.

## 호스트 개발 서버

Node.js 24와 npm을 준비합니다. 앱을 호스트에서 실행하고 PostgreSQL만 Compose에서 실행합니다. 평가용 앱 컨테이너가 이미 실행 중이면 `docker compose stop app`으로 앱 포트를 비웁니다. 새 개발 환경에서는 다음 순서로 시작합니다.

```sh
cp .env.example .env
docker compose up -d --wait db
npm ci
npm run db:migrate
npm run db:seed
npm run dev
```

호스트 앱은 기본적으로 `127.0.0.1:5432`에, 컨테이너 앱은 Compose의 `db:5432`에 연결합니다. 호스트 DB 포트나 암호를 바꾸면 `.env`의 `DB_PORT` 또는 `POSTGRES_PASSWORD`와 호스트용 `DATABASE_URL`을 함께 수정합니다. `APP_PORT`는 컨테이너 앱의 호스트 포트를 정합니다. Compose는 기본적으로 두 포트를 루프백 주소에 연결합니다. [환경 변수 예시](../.env.example)

## 요청과 응답 계약

| 사용자가 하는 일 | API | 서버가 확인하는 내용 |
|---|---|---|
| 주제를 고르고 변화를 확인합니다. | `GET /api/topics`, `GET /api/topics/{topic_id}` | 선택한 회차와 채널의 유효 응답 수를 계산합니다. 두 회차 비교에는 같은 질문·채널에서 양쪽 모두 유효한 응답만 사용합니다. |
| 원문과 인용을 확인합니다. | `GET /api/observations`, `GET /api/observations/{observation_id}`, `GET /api/recommendations/{recommendation_id}` | 회차·수집 상태로 관측을 좁히고, 선택한 추천의 전후 답변과 인용을 조회합니다. |
| 분석을 실행하고 사용량을 확인합니다. | `POST /api/analyses`, `GET /api/usage` | 같은 근거로 만든 결과가 있으면 재사용합니다. 신규 생성 한도에 도달하면 대기 응답을 반환합니다. [원가와 예산 한도](costs.md) |
| 작업을 등록하고 관리합니다. | `POST /api/actions`, `GET /api/actions`, `GET /api/actions/{action_id}`, `PATCH /api/actions/{action_id}` | 추천당 작업을 한 번 등록하고 제목·대상 URL·상태를 저장합니다. 상세 응답에 원안과 상태 이력을 함께 담습니다. |

Zod로 경로 변수, 검색 조건, 요청 본문, 상태 코드별 응답 형식을 정의합니다. 서버는 요청이 들어올 때와 응답을 보낼 때 이 정의를 검사합니다. 같은 정의로 OpenAPI 3.1 문서를 만들고, Scalar는 앱이 제공하는 스크립트와 문서를 사용합니다. 브라우저에서 예시 요청을 실행하면 현재 로컬 서버가 응답합니다. [계약 정의](../src/api/contracts.ts) · [요청 처리](../src/api/handler.ts) · [OpenAPI JSON](http://localhost:3000/api/openapi.json)

작업 목록 조회와 등록에는 Drizzle을 사용합니다. 작업과 첫 이력은 하나의 트랜잭션에서 저장합니다. 같은 추천에 등록 요청이 겹치면 최초 요청은 새 작업과 201을, 나머지는 같은 작업과 200을 받습니다. 상태를 바꿀 때는 PostgreSQL에서 해당 행을 잠그고 상태와 이력을 함께 저장합니다. 입력 형식 오류는 400, 없는 대상은 404, 이미 적용한 작업을 이전 상태로 돌리려는 요청은 409를 반환합니다. DB 오류와 재시도는 실제 HTTP 테스트로 확인합니다. [작업 저장 코드](../src/domain/actions.ts) · [검증 기록](verification.md)

공식 문서에서 사용한 기술의 동작을 확인할 수 있습니다. [Next.js Route Handlers](https://nextjs.org/docs/app/getting-started/route-handlers) · [Drizzle PostgreSQL](https://orm.drizzle.team/docs/get-started/postgresql-new) · [Zod 기반 OpenAPI 생성기](https://github.com/asteasolutions/zod-to-openapi) · [Scalar Next.js 통합](https://github.com/scalar/scalar/blob/main/documentation/integrations/nextjs.md)

## 이 과제 폴더에서 Compose가 빌드 경로를 다르게 읽을 때

macOS의 한글 원본 폴더에서는 Compose 5.5.1과 Buildx가 같은 디렉터리 이름의 유니코드 표기를 다르게 읽어 `additional privileges requested` 오류가 발생했습니다. 영문 이름 `vivi-bubbleshare`로 새로 체크아웃한 환경에서는 [README의 기본 명령](../README.md#로컬-실행)으로 빌드했습니다. 원본 폴더와 기존 DB를 그대로 사용할 때는 저장소 루트에서 이미지를 직접 빌드하고 같은 Compose 서비스를 시작합니다.

```sh
docker build -t vivi-bubbleshare-app .
docker compose up -d --no-build
```

Colima가 실행 중인데 기본 Docker 컨텍스트에서 연결을 찾지 못한다면 현재 터미널에서 `export DOCKER_CONTEXT=colima`를 실행한 뒤 다시 시도합니다.
