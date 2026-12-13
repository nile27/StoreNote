# 작업 명세: 테스트 계정 로그인 (개발·테스트 전용)

관리자가 작성해 tester, implementer, reviewer 에게 동일하게 전달.

## 관련 ID
- 요구사항: 없음 (개발 도구). 기반 REQ-ACC-01-01 (로그인), REQ-ACC-01-04 (로그아웃)
- 화면: AUTH-02 (로그인 화면에 개발 서버 전용 버튼 추가)

## 목표
OAuth 없이 고정 테스트 사장님으로 로그인하는 개발·테스트 전용 경로 추가. 이후 기능의 브라우저 e2e 와 로컬 확인에 사용.

## 배경
- 2026-12-12 사용자 결정: 카카오 로그인은 보류, 구글 로그인은 현재대로 두고 테스트 계정으로 개발 진행
- 현재 web e2e 는 로그인 상태를 `/api/me` 응답 가로채기로 흉내 (`apps/web/e2e/auth.spec.ts` 12번). 매장 등 실제 데이터가 필요한 기능은 이 방식으로 확인 불가

## 설계 결정
- `POST /api/auth/test-login`. 요청 본문 없음
- 켜는 조건(둘 다 만족): `process.env.ENABLE_TEST_LOGIN === '1'` 그리고 `process.env.NODE_ENV !== 'production'`. 요청 시점에 읽음. 꺼져 있으면 404 `{ code: "NOT_FOUND", message }` (엔드포인트가 없는 것처럼)
- 테스트 사장님: 스키마 변경 없이 기존 Owner 사용. `provider: GOOGLE`, `providerUserId: "test-owner"`, `name: "테스트 사장님"`, `email: null`. upsert
- 세션 발급은 구글 로그인과 같은 코드 경로(세션 생성 + `sid` 쿠키 속성 동일, 14일)를 재사용. 응답 200 `Me`
- web: 개발 서버(`import.meta.env.DEV`)일 때만 `/login` 에 "테스트 계정으로 계속하기" 버튼(흰 바탕 테두리 버튼, Google 버튼 아래). 누르면 `POST /api/auth/test-login` → 성공 시 `['me']` 캐시 갱신 → `/stores` 이동. 실패 시 `/login?error=1`
- Playwright: `playwright.config.ts` 의 api env 에 `ENABLE_TEST_LOGIN=1`. 공용 헬퍼 `apps/web/e2e/helpers.ts` 에 `loginAsTestOwner(page)` (`page.request.post('/api/auth/test-login')`, web 프록시 경유로 쿠키가 브라우저 컨텍스트에 저장)
- 기존 e2e 12번(로그아웃)은 `/api/me` 가로채기 대신 실제 테스트 로그인으로 교체

## 수정 범위
- tester: `apps/api/test/test-login.e2e-spec.ts`, `apps/web/e2e/*`, `apps/web/playwright.config.ts`
- implementer: `apps/api/src/modules/auth/` (controller, service), `apps/web/src/pages/auth/LoginPage.tsx`, `apps/web/src/api/auth.api.ts`
- 관리자: `.env.example` (`ENABLE_TEST_LOGIN` 이름만), 문서

## 성공 기준
api (Vitest e2e, 실제 DB)
1. `ENABLE_TEST_LOGIN` 없음 → `POST /api/auth/test-login` 404 `{ code: "NOT_FOUND", message }`, Session 생성 0
2. `ENABLE_TEST_LOGIN=1` + `NODE_ENV=production` → 404, Session 생성 0
3. `ENABLE_TEST_LOGIN=1` (production 아님) → 200 `{ id, name: "테스트 사장님", email: null, provider: "GOOGLE" }`, `sid` 쿠키(HttpOnly, SameSite=Lax), 그 쿠키로 `GET /api/me` 200 같은 id
4. 두 번 호출 → `providerUserId: "test-owner"` Owner 1개 유지, Session 2개

web (Playwright)
5. 개발 서버 `/login` 에 "테스트 계정으로 계속하기" 버튼 표시
6. 버튼 클릭 → `/stores` 이동, 상단 메뉴 "로그아웃" → `/logout`, 이후 `/stores` 접근 → `/login`
7. 기존 e2e 7개 계속 통과 (12번은 실제 테스트 로그인 사용으로 변경)

## 실행할 명령
- `pnpm --filter api test:e2e`, `pnpm --filter web test:e2e`
- 회귀: `pnpm lint && pnpm build && pnpm test`

## 금지 사항
- `.env*` 읽기, 의존성 추가
- 운영(`NODE_ENV=production`)에서 열리는 경로 금지
- 테스트 계정 외의 Owner 를 만들거나 바꾸는 동작 금지

## 전후 결과
- 측정: test-login e2e 통과 수, web e2e 통과 수
- 기대: red 에서 1~6 실패 → green 에서 전부 통과

## 미확인 사항
- 로컬 사용 시 사용자가 `apps/api/.env` 에 `ENABLE_TEST_LOGIN=1` 추가 필요 (관리자는 `.env` 수정하지 않음)
