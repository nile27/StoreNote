# 작업 명세: 구글 로그인·세션·로그아웃

관리자가 작성해 tester, implementer, reviewer 에게 동일하게 전달.

## 관련 ID
- 요구사항: REQ-ACC-01-01 (구글 로그인), REQ-ACC-01-03 (로그인 실패 안내), REQ-ACC-01-04 (로그아웃)
- 화면: AUTH-02 (로그인), AUTH-03 (로그아웃), AUTH-04 (로그인 실패)

## 목표
구글 계정으로 로그인 시 DB 세션과 httpOnly 쿠키 발급, `/api/me` 로 로그인한 사장님 조회, 로그아웃 시 세션 삭제.

## 배경
- 현재 인증 없음. `/api/health` 외 API 없음
- 이후 모든 매장 API 가 로그인 사장님 기준으로 동작하므로 가장 먼저 필요
- 카카오 로그인은 다음 명세(02-2)로 분리

## 선행 작업 (관리자, 2026-12-12 사용자 승인, 별도 커밋으로 완료)
1. 의존성 추가: web `react-router`, `tailwindcss`, `@tailwindcss/vite`, `@tanstack/react-query`, `zustand` / api `cookie-parser` + `@types/cookie-parser`. Tailwind 토큰은 `apps/web/src/index.css` `@theme` 에 설정 완료
2. 스키마: `Session` 모델 추가 후 `prisma migrate dev --name add_session`
   ```prisma
   // 로그인 세션. 쿠키 sid 값 = id
   model Session {
     id        String   @id            // 32바이트 난수 hex
     ownerId   String
     owner     Owner    @relation(fields: [ownerId], references: [id], onDelete: Cascade)
     expiresAt DateTime
     createdAt DateTime @default(now())

     @@index([ownerId])
   }
   ```
   `Owner` 에 `sessions Session[]` 추가
3. CI: `check` 잡에 PostgreSQL 16 서비스와 `prisma migrate deploy` 단계 추가 (e2e 가 DB 사용)
4. 사용자: Google Cloud 콘솔 OAuth 클라이언트 등록, `apps/api/.env` 에 `GOOGLE_*` 직접 입력

## 설계 결정
- OAuth 라이브러리(passport 등) 미사용. Google 엔드포인트를 `fetch` 로 직접 호출
  - 인증: `https://accounts.google.com/o/oauth2/v2/auth`, scope `openid email profile`
  - 토큰: `https://oauth2.googleapis.com/token`
  - 사용자 정보: `https://openidconnect.googleapis.com/v1/userinfo` (`sub`, `email`, `name`)
- state: 난수, 10분짜리 httpOnly 쿠키 `oauth_state` 에 저장 후 callback 에서 비교
- 세션 쿠키 `sid`: httpOnly, SameSite=Lax, path `/`, 운영 환경에서만 Secure, 유효 14일 (2026-12-12 사용자 승인)
- 세션 검사는 `SessionGuard` 하나로 통일, `@CurrentOwner()` 데코레이터로 controller 에 전달
- 오류 응답 `{ code, message }` 를 전역 예외 필터로 통일 (`apps/api/src/common/`)
- `PrismaService` 는 `apps/api/src/common/` 에 추가 (06-Backend-Architecture 기준)
- Google 호출은 `GoogleClient` 클래스 하나로 분리, 테스트에서 provider override 로 mock
- 환경변수는 `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`, `WEB_ORIGIN` 사용. 테스트는 `.env` 에 기대지 않고 테스트 안에서 값 지정 (CI 에는 테스트 전용 값 설정됨)
- e2e 는 실제 PostgreSQL 사용. 테스트마다 만든 Owner·Session 정리
- web: `/api/me` 조회는 TanStack Query `useQuery` (키 `['me']`), 로그아웃은 `useMutation` 성공 시 `['me']` 캐시 제거. `QueryClientProvider` 는 `main.tsx`
- web: 로그인·로그아웃 화면 스타일은 Tailwind 토큰(`docs/07` 3-3) 사용, 색 값 직접 쓰기 금지. 레이아웃은 `docs/screens/AUTH-02~04` 이미지 기준 (상단 로고 줄 64px, 가운데 흰 카드 440px)
- `/api/me` 응답 타입 `Me` 는 `packages/shared/src/types` 에 추가 (타입만). 2-1 은 요청 본문이 없어 검사 함수 없음

## 수정 범위
- tester: `apps/api/src/modules/auth/*.spec.ts`, `apps/api/test/auth.e2e-spec.ts`
- implementer:
  - `apps/api/src/modules/auth/` (controller, service, google 클라이언트, guard, decorator)
  - `apps/api/src/common/` (오류 필터, PrismaService)
  - `apps/api/src/main.ts`, `apps/api/src/app.module.ts`
  - `apps/web/src/` (라우터, 로그인·로그아웃 화면, 로그인 필요 화면 처리, api 함수, TopNav 로그아웃)
  - `packages/shared/src/` (`/api/me` 응답 타입, 타입만)
  - 이 밖의 파일은 먼저 보고

## 성공 기준
api (테스트로 확인, Google 호출은 mock)
1. `GET /api/auth/google` → 302, Location 이 Google 인증 주소이고 `client_id`, `redirect_uri`, `response_type=code`, `scope`, `state` 포함. `oauth_state` 쿠키(httpOnly) 설정
2. callback 에 일치하는 state 와 code → Owner 생성(provider `GOOGLE`, providerUserId = `sub`), Session 1개 생성, `sid` 쿠키(httpOnly, SameSite=Lax) 설정, `WEB_ORIGIN/stores` 로 302
3. 같은 `sub` 로 두 번째 로그인 → Owner 수 1 유지, Session 은 새로 생성
4. state 불일치·누락 → `WEB_ORIGIN/login?error=1` 로 302, Session 생성 0
5. Google 이 `error` 파라미터로 돌려보냄(사용자 취소) → 4번과 동일
6. 토큰 교환 실패 → 4번과 동일, 응답·리다이렉트에 Google 오류 내용 노출 없음
7. `GET /api/me`
   - 쿠키 없음 → 401 `{ code: "UNAUTHORIZED", message }`
   - 유효한 세션 → 200 `{ id, name, email, provider }`
   - 만료된 세션 → 401
8. `POST /api/auth/logout` → 해당 Session 삭제, `sid` 쿠키 삭제, 이후 `/api/me` 401

web (Playwright 브라우저 e2e `apps/web/e2e/` 로 확인, 2026-12-12 추가)

9. `/login` (AUTH-02): 제목 "로그인", 안내 "비밀번호 없이, 쓰던 계정으로 들어와요.", 버튼 "Google로 계속하기" → `/api/auth/google` 이동, 약관 문구 "계속하면 이용약관과 개인정보처리방침에 동의하게 돼요." (링크 없음). 카카오 버튼은 2-2 에서 추가
10. `/login?error=1` (AUTH-04): 위 화면 + 오류 알림 "로그인하지 못했어요" / "로그인을 취소했거나 연결이 끊겼어요. 아래 버튼으로 다시 시도해 주세요."
11. 로그인 필요 화면(`/stores` 이하)에서 `/api/me` 가 401 → `/login` 으로 이동. `/stores` 는 매장 목록(2-3) 전까지 TopNav + 빈 본문
12. 상단 메뉴의 "로그아웃" → `POST /api/auth/logout` 후 `/logout` 이동
13. `/logout` (AUTH-03): 제목 "로그아웃했어요", 안내 "저장한 기록은 그대로 남아 있어요.", "다시 로그인" → `/login`, "첫 화면으로" → `/` (랜딩은 2-4, 그 전까지 `/` 는 `/login` 으로 이동)

### web 브라우저 e2e 방식 (Playwright)
- `apps/web/playwright.config.ts` 의 `webServer` 로 api(`pnpm --filter api start`, :3000)와 web(`pnpm --filter web dev`, :5173)을 띄움. api 에는 테스트 값 `GOOGLE_CLIENT_ID=test-client-id`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI=http://localhost:3000/api/auth/google/callback`, `WEB_ORIGIN=http://localhost:5173` 를 env 로 전달. DB 는 로컬 docker / CI 서비스
- 로그인 안 한 흐름(9, 10, 11, 13, Google 이동)은 실제 api 사용
  - 9: Google 버튼 클릭 → `**/api/auth/google` 를 `page.route` 로 잡아 `route.fetch({ maxRedirects: 0 })` 로 실제 api 의 302 Location 을 읽고 `accounts.google.com/o/oauth2/v2/auth?…client_id=test-client-id` 인지 확인. 브라우저에는 빈 응답을 돌려줘 실제 Google 접속은 막음 (서버 302 로 이동하는 요청은 Chromium 에서 `page.route` 에 걸리지 않음)
  - 11: 쿠키 없이 `/stores` → `/login`
- 로그인한 흐름(12)은 web 이 DB 에 접근할 수 없어 `page.route` 로 `/api/me` 200 응답만 대신함. `/api/auth/logout` 은 실제 api 호출
- 실제 Google 계정 로그인은 자동화하지 않음 (사람이 확인)
- 화면 캡처: `/login`, `/login?error=1`, `/logout` 를 `test-results/` 에 저장 (비교용, 자동 비교 아님)

### api 환경변수 읽기
- api 코드에는 `.env` 를 읽는 부분이 없음. 대신 Prisma 6 Client 가 생성될 때 `apps/api/.env` 의 값을 `process.env` 에 채움 (확인함: PrismaClient 생성 전 `GOOGLE_CLIENT_ID` 없음 → 생성 후 있음). 그래서 실제 로그인은 동작
- Prisma 의 부수 효과에 기대는 상태. Prisma 7 은 `.env` 자동 로드 없음 (추정)

## 실행할 명령
- red/green 확인: `pnpm --filter api test`, `pnpm --filter api test:e2e`, `pnpm --filter web test:e2e`
- 회귀 확인: `pnpm lint && pnpm build && pnpm test`

## 금지 사항
- `.env*` 읽기, 의존성 추가, 마이그레이션 직접 생성 (CLAUDE.md)
- 토큰·세션 id 를 로그나 응답 본문에 출력 금지
- 테스트에서 실제 Google 서버 호출 금지

## 전후 결과
- 측정할 것: auth 테스트 통과 수
- 기대값: red 단계에서 1~8 전부 실패 → green 단계에서 전부 통과

## 미확인 사항
- 실제 Google 로그인 동작: 사용자가 OAuth 클라이언트 등록·`.env` 입력 후 브라우저로 확인
