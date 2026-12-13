# 작업 명세: 매장 목록·추가·이름 바꾸기·삭제, 매장 소유 가드, 매장 바꾸기

관리자가 작성해 tester, implementer, reviewer 에게 동일하게 전달.

## 관련 ID
- 요구사항: REQ-STO-01-01 ~ 06
- 화면: STO-01, STO-02, STO-03, MOD-STO-01, MOD-STO-02, MOD-STO-03, CMP-01

## 목표
로그인한 사장님이 자기 매장만 보고 추가·이름 바꾸기·삭제하고, 매장 안 화면의 상단 메뉴(CMP-01)에서 매장을 바꿀 수 있게 함. 이후 모든 매장 API 의 소유 확인 가드 준비.

## 배경
- `/stores` 는 2-1 에서 TopNav + 빈 본문만 있음 (`apps/web/src/pages/stores/StoreListPage.tsx`)
- 매장 API 없음. Store 테이블은 초기 스키마에 있음 (`version` 칸 없음)
- 입력 검사 함수 첫 도입 (docs/07 3-2)

## 선행 작업 (관리자, 별도 커밋)
- `packages/shared`: tsc 로 `dist` 빌드, api·web 모두 dist 사용 (설치 시 prepare 로 빌드). shared 수정 후 `pnpm --filter @gagenote/shared build`. 검사 함수 단위 테스트는 shared 의 vitest (완료)
- `packages/shared/src/validation/result.ts` (완료): `ValidationResult<T> = { ok: true; value: T } | { ok: false; errors: ValidationError[] }`, `ValidationError = { field: string; message: string }`

## 설계 결정
- API (`/api` 접두사, 모두 SessionGuard)
  - `GET /api/stores` → `StoreSummary[]` = `{ id, name, category, todayStaffCount, purchaseNeededCount }`, 만든 순서(오래된 것 먼저)
  - `POST /api/stores` 본문 `{ name, category? }` → 201 `StoreSummary`
  - `GET /api/stores/:storeId` → `{ id, name, category }` (상단 메뉴 매장 이름용)
  - `PATCH /api/stores/:storeId` 본문 `{ name, category? }` → 200 `{ id, name, category }`
  - `DELETE /api/stores/:storeId` → 204. 하위 데이터는 DB cascade
- 매장 소유 가드 `StoreOwnerGuard` (`apps/api/src/common/store-owner.guard.ts`): 경로의 `storeId` 가 없거나 다른 사장님 매장이면 404 `{ code: "NOT_FOUND", message }` (docs/09: 남의 매장이면 404). `:storeId` 가 있는 모든 매장 API 에 사용. 통과 시 `request.store` 에 Store 저장, `@CurrentStore()` 데코레이터
- Store 에 `version` 칸이 없음(ERD 정본). 매장 이름 바꾸기는 409 검사 없이 덮어씀 (decisions 기록)
- 집계는 서버 계산 (CLAUDE.md)
  - `todayStaffCount`: 오늘(Asia/Seoul 날짜) 요일에 적용 중인 Shift(effectiveFrom ≤ 오늘, effectiveTo 없음 또는 > 오늘)가 있는 직원 중 `endedOn` 이 없거나 오늘 이후이고, 오늘 결근(WorkChange isAbsence) 아닌 직원 수 (중복 없이)
  - `purchaseNeededCount`: `hiddenAt` 없는 Item 중 `currentQty < baseQty` 개수 (REQ-INV-03-01)
  - "오늘" 은 서버에서 Asia/Seoul 기준 날짜 계산 (`apps/api/src/common/today.ts` 같은 순수 함수, 테스트에서 고정 날짜 주입 가능하게)
- 입력 검사 `validateStoreInput(input: unknown): ValidationResult<{ name: string; category: string | null }>` (`packages/shared/src/validation/store.ts`)
  - name: 문자열, 앞뒤 공백 제거 후 1~30자. 비면 "매장 이름을 입력해 주세요.", 30자 넘으면 "매장 이름은 30자까지 입력할 수 있어요."
  - category: 없음·빈 문자열·공백 → null. 있으면 앞뒤 공백 제거 후 30자 이하, 넘으면 "업종은 30자까지 입력할 수 있어요."
  - 서버: controller 에서 호출, 실패 시 400 `{ code: "VALIDATION_FAILED", message: 첫 오류 message }`
  - 화면: 같은 함수 결과로 저장 버튼 잠금 (이름이 비면 잠금)
- 요청·응답 타입 `packages/shared/src/types/store.ts`: `StoreSummary`, `StoreDetail`, `StoreInput`

## 화면 (docs/screens 이미지 기준, 문구는 이미지 그대로)
- `/stores` STO-01: 상단 줄은 로고 "가게노트" + 오른쪽 "로그아웃"만 (매장 메뉴 없음). 제목 "매장 선택", 오른쪽 파란 버튼 "+ 매장 추가". 카드 2열 그리드(카드 너비 약 370px): 매장 아이콘 자리 + 이름(굵게), 업종(회색, 없으면 줄 생략), "오늘 근무 N명", "구매 필요 N개"(숫자는 빨강 `text-danger`). 카드 누르면 `/stores/:storeId`
- STO-03: 카드 오른쪽 위 점3개 버튼(aria-label "매장 메뉴") → 메뉴 "이름 바꾸기", "삭제"(빨간 글자). 메뉴 밖 누르기·점3개 다시 누르기로 닫힘. 메뉴 버튼 누르기는 카드 이동으로 번지지 않음
- STO-02 (매장 0개): 흰 카드 가운데 매장 아이콘, "아직 매장이 없어요", "첫 매장을 만들면 근무표, 재고, 손익을 관리할 수 있어요.", 파란 버튼 "첫 매장 만들기" → MOD-STO-01. 이미지대로 제목 "매장 선택"·"+ 매장 추가" 버튼은 표시 안 함 (사용자 결정)
- MOD-STO-01: 제목 "매장 추가", 닫기 X(aria-label "닫기"), 라벨 "매장 이름" 자리표시 "예: 하루국밥 연남점", 라벨 "업종 (선택)" 자리표시 "예: 카페", 버튼 "취소"·"저장". 이름이 비면 저장 잠금. 저장 성공 시 닫히고 목록 갱신
- MOD-STO-03: 제목 "매장 이름 바꾸기", 지금 이름·업종이 채워진 채로 열림, 나머지 MOD-STO-01 과 같음
- MOD-STO-02: 공통 `ConfirmDeleteModal` (`components/common/ConfirmDeleteModal.tsx`, 이후 재고·고정비·일별 항목·일정도 사용). 제목 "매장 삭제", 본문 "<매장 이름>의 근무표, 재고, 손익, 일정 기록이 모두 지워져요. 되돌릴 수 없어요.", 버튼 "취소"·"삭제"(빨강). 삭제 후 목록 갱신
- 공통 모달 틀 `components/common/Modal.tsx`: 회색 배경 덮개, 흰 카드(둥글기 카드), Esc·X·취소로 닫힘, `role="dialog"` + 제목 연결
- 매장 안 레이아웃 `/stores/:storeId/*` (`components/common/StoreLayout.tsx`): CMP-01 상단 메뉴
  - 로고 "가게노트" (누르면 `/stores/:storeId` 홈), 매장 이름 버튼(테두리, 아래 화살표, aria-label "매장 바꾸기") → `/stores`, 메뉴 "홈"·"스케줄표"·"재고"·"손익"·"일정" (각 `/stores/:storeId`, `/schedule`, `/inventory`, `/finance`, `/calendar`), 지금 메뉴 강조(`bg-primary-soft text-primary`), 오른쪽 "로그아웃"
  - 매장 이름은 `GET /api/stores/:storeId`. 404 면 `/stores` 로 이동
  - `/stores/:storeId` 홈 본문은 7-2 전까지 제목 "<매장 이름>" 만 표시. 아직 없는 메뉴 경로(스케줄표 등)는 빈 본문
- 서버 호출은 TanStack Query: 목록 `['stores']`, 매장 `['stores', storeId]`. 추가·수정·삭제 성공 시 `['stores']` invalidate (수정은 `['stores', storeId]` 도)

## 수정 범위
- tester: `apps/api/test/stores.e2e-spec.ts`, `packages/shared/src/validation/store.test.ts`, `apps/api/src/**/*.spec.ts`(today 계산 등 단위), `apps/web/e2e/stores.spec.ts`
- implementer: `apps/api/src/modules/stores/`, `apps/api/src/common/` (가드, 데코레이터, today), `apps/api/src/app.module.ts`, `packages/shared/src/` (타입, 검사 함수), `apps/web/src/` (pages/stores, components/common, api, hooks, routes)

## 성공 기준
api (Vitest e2e, 실제 DB, 테스트 사장님 2명을 DB 에 직접 만들고 세션 쿠키로 요청)
1. 로그인 안 함 → `/api/stores` 계열 전부 401
2. `POST /api/stores` `{ name: "  하루국밥 연남점 ", category: "음식점 · 국밥" }` → 201, 이름 앞뒤 공백 제거되어 저장, `todayStaffCount: 0`, `purchaseNeededCount: 0`
3. `POST` 이름 빈 문자열·공백·31자 → 400 `VALIDATION_FAILED`, 매장 생성 0
4. `GET /api/stores` → 내 매장만, 만든 순서. 다른 사장님 매장 미포함
5. `PATCH` 내 매장 → 200, 이름·업종 변경. 다른 사장님 매장 → 404, 변경 없음. 없는 id → 404
6. `DELETE` 내 매장 → 204, 매장과 하위 데이터(Staff, Item 등 DB 에 직접 만든 것) 삭제. 다른 사장님 매장 → 404, 삭제 없음
7. `GET /api/stores/:storeId` 내 매장 200 `{ id, name, category }`, 남의 매장 404
8. 집계: DB 에 직접 만든 데이터로 `todayStaffCount`(오늘 요일 Shift 2명 중 1명 오늘 결근 → 1, 퇴사(endedOn 어제) 직원 제외, effectiveTo 지난 Shift 제외), `purchaseNeededCount`(currentQty < baseQty 2개, 같음 1개, 숨김 1개 → 2) 확인. 오늘 날짜는 Asia/Seoul 기준 (테스트에서 고정 가능)

shared (Vitest 단위)
9. `validateStoreInput`: 정상, 공백 제거, 빈 이름, 30자 경계(30 통과, 31 실패), category 빈 값 → null, category 31자 실패, name 이 문자열 아님 → 실패

web (Playwright, `loginAsTestOwner` 사용. 시작 전에 테스트 사장님 매장 정리 필요 — e2e 안에서 api 로 목록 조회 후 삭제)
10. 매장 0개 → "아직 매장이 없어요" 빈 상태("+ 매장 추가" 버튼 없음), "첫 매장 만들기" → 매장 추가 모달
11. 모달에서 이름 비면 "저장" 잠금, 입력 후 저장 → 카드 생김(이름, 업종, "오늘 근무 0명", "구매 필요 0개")
12. 점3개 → "이름 바꾸기" → 지금 값 채워진 모달 → 저장 → 카드 이름 변경
13. 점3개 → "삭제" → 확인 모달 문구("<이름>의 근무표, 재고, 손익, 일정 기록이 모두 지워져요. 되돌릴 수 없어요.") → "삭제" → 카드 사라짐
14. 카드 클릭 → `/stores/:id`, 상단 메뉴에 매장 이름·메뉴 5개, "홈" 강조. 매장 이름 버튼 → `/stores`
15. 캡처: 목록, 빈 상태, 추가 모달, 삭제 모달, 매장 안 상단 메뉴

## 실행할 명령
- `pnpm --filter @gagenote/shared test`, `pnpm --filter api test`, `pnpm --filter api test:e2e`, `pnpm --filter web test:e2e`
- 회귀: `pnpm lint && pnpm build && pnpm test`

## 금지 사항
- `.env*` 읽기, 의존성 추가 (선행 작업에서 관리자가 한 것 제외)
- 화면에서 집계 계산 금지 (서버 값만 표시)
- 남의 매장 존재 여부를 응답으로 구분할 수 있게 하는 동작 금지 (없는 매장·남의 매장 모두 404)

## 전후 결과
- 측정: stores e2e, validation 단위, web e2e 통과 수
- 기대: red 에서 전부 실패 → green 에서 전부 통과

## 미확인 사항
- 매장 아이콘: 이미지의 가게 아이콘은 SVG 직접 그림 (아이콘 라이브러리 없음)
