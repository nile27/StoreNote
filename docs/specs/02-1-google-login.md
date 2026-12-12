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

## 선행 작업 (관리자, 사용자 승인 후 별도 커밋)
1. 의존성 추가: web `react-router`, api `cookie-parser` + `@types/cookie-parser`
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
- 세션 쿠키 `sid`: httpOnly, SameSite=Lax, path `/`, 운영 환경에서만 Secure, 유효 14일 (추정, 변경 가능)
- 세션 검사는 `SessionGuard` 하나로 통일, `@CurrentOwner()` 데코레이터로 controller 에 전달
- 오류 응답 `{ code, message }` 를 전역 예외 필터로 통일 (`apps/api/src/common/`)

## 수정 범위
- tester: `apps/api/src/modules/auth/*.spec.ts`, `apps/api/test/auth.e2e-spec.ts`
- implementer:
  - `apps/api/src/modules/auth/` (controller, service, google 클라이언트, guard, decorator)
  - `apps/api/src/common/` (오류 필터)
  - `apps/api/src/main.ts`, `apps/api/src/app.module.ts`
  - `apps/web/src/` (라우터, 로그인 화면, 로그인 필요 화면 처리, api 함수)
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

web (관리자가 브라우저로 직접 확인, web 테스트 도구는 아직 없음)

9. `/login`: 구글 로그인 버튼 → `/api/auth/google` 이동. 문구·배치는 화면 설계서(04) AUTH-02
10. `/login?error=1`: 화면 설계서(04) AUTH-04 실패 문구 표시
11. 로그인 필요 화면(`/stores` 이하)에서 `/api/me` 가 401 → `/login` 으로 이동
12. 상단 메뉴의 로그아웃 → `POST /api/auth/logout` 후 `/login` 이동 (AUTH-03)

## 실행할 명령
- red/green 확인: `pnpm --filter api test`, `pnpm --filter api test:e2e`
- 회귀 확인: `pnpm lint && pnpm build && pnpm test`

## 금지 사항
- `.env*` 읽기, 의존성 추가, 마이그레이션 직접 생성 (CLAUDE.md)
- 토큰·세션 id 를 로그나 응답 본문에 출력 금지
- 테스트에서 실제 Google 서버 호출 금지

## 전후 결과
- 측정할 것: auth 테스트 통과 수
- 기대값: red 단계에서 1~8 전부 실패 → green 단계에서 전부 통과

## 미확인 사항
- 세션 유효 기간 14일: 기획 문서에 근거 없음 (추정)
- 화면 설계서(04) AUTH-02~04 의 정확한 문구: 구현 전 화면설계서에서 확인 필요
