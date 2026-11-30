# 실행 환경과 API 계약

한 Next.js 앱에서 React 화면과 Node.js Route Handler를 제공한다. 작업·상태 이력과 확정된 분석 결과는 PostgreSQL에 저장한다. Drizzle 스키마와 마이그레이션을 두 환경에 같이 적용한다. 작업 조회·등록은 Drizzle 쿼리 빌더와 트랜잭션을 사용하며, 품질 뷰·스냅샷 집계와 행 잠금에는 PostgreSQL SQL과 pg 드라이버를 사용한다.

| 실행 경로 | 앱 | PostgreSQL | 접속 주소 |
|---|---|---|---|
| 평가자 | Compose의 `app` 서비스 | Compose의 `db`, named volume | [앱](http://localhost:3000) · [Scalar](http://localhost:3000/docs) |
| 개발자 | 호스트의 Next.js 개발 서버 | 같은 Compose의 `db` | [앱](http://localhost:3000) · [OpenAPI 3.1](http://localhost:3000/api/openapi.json) |

## 평가자용 실행

Docker Engine과 Docker Compose가 실행 중인 환경에서 저장소 루트로 이동한다. macOS에서 Colima를 사용한다면 `colima start` 후 `docker context show`로 연결 대상을 확인한다.

```sh
cp .env.example .env
docker compose up --build
```

초기 기동은 PostgreSQL 준비 → 마이그레이션 → 원본 적재 및 대표 분석 준비 → 앱 실행 순서다. 첫 빌드는 이미지와 npm 패키지를 다운로드한다. 시연에는 외부 모델 키가 필요하지 않다. 종료는 `docker compose down`, 다시 시작은 `docker compose up -d`를 사용한다. 작업과 이력은 `pgdata` 볼륨에 보존된다.

## 호스트 개발 서버

Node.js 24와 npm을 사용한다. 평가용 앱 컨테이너가 이미 실행 중이면 `docker compose stop app`으로 앱 포트를 비운다.

```sh
cp .env.example .env
docker compose up -d --wait db
npm ci
npm run db:migrate
npm run db:seed
npm run dev
```

예시 파일은 최초 한 번 복사한다. 개발용 `DATABASE_URL`은 루프백 DB 포트를 가리킨다. Compose 안에서 앱은 서비스명 `db`로 접속한다. `DB_PORT` 또는 `POSTGRES_PASSWORD`를 바꿀 때 호스트용 URL에도 같은 값을 반영한다. `APP_PORT`는 컨테이너 앱의 호스트 포트를 정한다. 두 포트 모두 기본적으로 루프백에 바인딩한다.

## 요청과 응답 계약

메서드·경로·상태 코드별 Zod 스키마를 등록한다. Route Handler가 경로 변수·쿼리·본문을 검사하고 서비스 결과도 해당 상태의 응답 스키마로 검사한다. 같은 정의를 `@asteasolutions/zod-to-openapi`에 등록해 OpenAPI 3.1 문서를 만든다. Scalar는 앱에서 직접 제공하는 자산과 스키마를 읽고 같은 오리진의 로컬 API를 호출한다. API별 입력과 응답은 [Scalar](http://localhost:3000/docs)에서 볼 수 있다. [Next.js Route Handlers](https://nextjs.org/docs/app/getting-started/route-handlers) · [Drizzle PostgreSQL](https://orm.drizzle.team/docs/get-started/postgresql-new) · [Zod 기반 OpenAPI 생성기](https://github.com/asteasolutions/zod-to-openapi) · [Scalar Next.js 통합](https://github.com/scalar/scalar/blob/main/documentation/integrations/nextjs.md)

작업 생성은 추천별로 한 번만 성공한다. 등록과 최초 이벤트를 함께 저장하고 이후 같은 추천으로 보내는 요청에는 기존 작업을 반환한다. 서버는 형식 오류, 조회 대상 없음, 허용되지 않은 상태 전이, 저장 오류를 구분한다. 분석 실행의 예산과 캐시 정책은 [비용 검증](costs.md)에 정리했다.

## 이 과제 폴더에서 Compose가 빌드 경로를 다르게 읽을 때

macOS의 한글 원본 작업 경로에서 Compose 5.5.1과 Buildx가 같은 디렉터리를 서로 다른 유니코드 표기로 해석해 `additional privileges requested`를 출력했다. 이 환경에서 기존 DB를 사용하려면 저장소 루트의 Dockerfile을 직접 빌드한 뒤 같은 Compose 서비스를 기동한다. README의 기본 실행 경로는 영문 이름 `vivi-bubbleshare`로 체크아웃한다. Colima를 사용하면서 기본 Docker 컨텍스트가 비어 있으면 현재 터미널에서 `export DOCKER_CONTEXT=colima`로 연결한다.

```sh
docker build -t vivi-bubbleshare-app .
docker compose up -d --no-build
```
