# 작업 명세: 일별 입력 (채널별 매출·기타 지출 줄 안 입력, 삭제, 날짜 이동)

관리자가 작성해 tester, implementer, reviewer 에게 동일하게 전달.

## 관련 ID
- 요구사항: REQ-SAL-01-01, REQ-SAL-01-02, REQ-SAL-01-03, REQ-SAL-01-04, REQ-SAL-01-05, REQ-CMN-01-01
- 화면: FIN-04, FIN-07, MOD-FIN-04, CMP-02

## 목표
사장님이 손익의 일별 입력 화면에서 그날 채널별 매출·기타 지출을 줄 안에서 추가·수정하고, 확인 모달을 거쳐 삭제. 그날 매출·지출·순수익은 서버 계산. ← → 와 날짜 제목(CMP-02)으로 날짜 이동.

## 배경
- DailySale(`saleDate`, `channelName`, `amount`, `version`), Expense(`expenseDate`, `name`, `amount`, `version`)는 초기 스키마에 있음 (`apps/api/prisma/schema.prisma`). 실제 삭제 (docs/08). 스키마 변경 없음
- `/stores/:storeId/finance` 자리는 비어 있음 (`apps/web/src/routes.tsx` `element: null`), `apps/api/src/modules/finance/` 빈 폴더
- 공통 `ConfirmDeleteModal`, `DatePicker`(CMP-02), `seoulToday`·`formatMonthDay` (`apps/web/src/lib/date.ts`), 서버 `todayInSeoul` (`apps/api/src/common/today.ts`), 날짜 검사 `isRealDate` (`packages/shared/src/validation/shift.ts`) 재사용
- 월별 손익(6-3), 고정비(6-2)는 이번 범위 밖

## 설계 결정
- 사용자 결정 (2026-12-15): 그날 지출·순수익은 최종적으로 고정비·인건비 포함 (docs/09). 6-1 에서는 기타 지출만 더하고, 고정비를 만드는 6-2 에서 그날 몫의 고정비·인건비를 더함
- API (SessionGuard + StoreOwnerGuard, docs/09 손익 표)
  - `GET …/finance/days/:date` → `FinanceDay`
    - `{ date, sales: SaleRow[], expenses: ExpenseRow[], summary: { salesTotal, expenseTotal, net } }`
    - `SaleRow` = `{ id, channelName, amount, version }`, `ExpenseRow` = `{ id, name, amount, version }`
    - 줄은 createdAt 오름차순 (새 줄이 맨 아래)
    - `salesTotal` = 매출 합, `expenseTotal` = 기타 지출 합 (6-2 에서 고정비·인건비 추가), `net` = salesTotal − expenseTotal (음수 가능)
    - date 가 실제 날짜(YYYY-MM-DD)가 아니면 400
  - `POST …/sales` `{ saleDate, channelName, amount }` → 201 `SaleRow`
  - `PATCH …/sales/:id` `{ channelName, amount, version }` → 200 `SaleRow`, version + 1. 날짜는 바꾸지 않음
  - `DELETE …/sales/:id` → 204, 실제 삭제
  - `POST …/expenses` `{ expenseDate, name, amount }`, `PATCH …/expenses/:id` `{ name, amount, version }`, `DELETE …/expenses/:id` 같은 방식
  - PATCH 는 전체 값 전송 (5-1 품목과 같음, docs/09 의 `?` 제거)
  - version 불일치 409 "다른 곳에서 먼저 바뀌었어요. 최신 내용으로 다시 불러왔어요." (기존 문구)
  - 404: 다른 매장 줄, 없는 줄 (PATCH·DELETE)
  - 같은 날 같은 이름 줄 허용 (중복 검사 없음)
- 입력 검사 (`packages/shared/src/validation/finance.ts`, 서버 400·화면 저장 잠금 공용)
  - `validateSaleInput(input)` → `{ saleDate, channelName, amount }`, `validateExpenseInput(input)` → `{ expenseDate, name, amount }`
  - 수정용은 날짜 없이 이름·금액만 검사 (함수 나누는 방식은 구현 판단)
  - 날짜: `isRealDate` 아니면 "날짜를 골라 주세요."
  - 이름: 앞뒤 공백 제거, 빈 값 "이름을 입력해야 저장할 수 있어요" (FIN-04 문구), 30자 초과 "이름은 30자까지 입력할 수 있어요."
  - 금액: 0~100,000,000 정수 아니면 "금액은 0에서 100,000,000원 사이로 입력해 주세요."
- 합계 계산은 순수 함수로 분리해 단위 테스트 (예: `daySummary(sales, expenses)` — `apps/api/src/modules/finance/`)
- 타입 `packages/shared/src/types/finance.ts`

## 화면
- 경로 `/stores/:storeId/finance/:date` (FIN-04). 상단 메뉴 "손익" 강조
  - `/stores/:storeId/finance` (월별 손익 자리, 6-3 전까지) → 오늘(서울) 일별 입력으로 이동
  - `:date` 가 실제 날짜가 아니면 오늘로 이동
  - `/stores/:storeId/finance/fixed` 는 6-2 자리 (비워 둠, `:date` 로 잡히지 않게)
- 제목 "손익", 탭 "월별 손익"(→ `/finance`) · "고정비"(→ `/finance/fixed`). 지금 탭 "월별 손익" 강조
- 날짜 줄: `‹` (aria-label "전날") · 제목 "12월 10일 (목)" + ▾ · `›` (aria-label "다음날"). 제목을 누르면 CMP-02, 날짜를 고르면 그 날짜로 이동
  - CMP-02 는 공통 `DatePicker` 를 사용 (달력 복제 금지). 날짜 제목을 여는 쪽에 맞게 필요한 prop 추가는 허용, 기존 사용처(근무·추가 근무 모달) 동작은 그대로
- 요약 카드 3개: "오늘 매출", "오늘 지출"(아래 회색 "그날 지출한 돈"), "오늘 순수익"(파란 글자, 음수면 빨간 글자). 금액 "1,038,000원" (서버 summary 값 그대로 표시)
- 카드 2개 나란히: "채널별 매출" + 파란 글자 "+ 채널 추가", "기타 지출" + 파란 글자 "+ 지출 추가"
  - 보기 줄: 이름 굵게, 금액 "648,000원", 회색 글자 "수정"
  - 줄이 없으면 카드 제목과 추가 버튼만 (안내 문구 없음)
- 수정 줄 (FIN-07): 이름 입력, 금액 입력(오른쪽 정렬, 천 단위 쉼표 표시), 빨간 글자 "삭제" → MOD-FIN-04, "취소", 파란 "저장"
- 새 줄: "+ 채널 추가"·"+ 지출 추가" → 그 카드 맨 아래 빈 줄. placeholder "이름을 입력하세요", 금액 placeholder "0". "취소"·"저장"만 (삭제 없음)
- 저장 잠금: 검사 실패 시. 이름이 비면 이름 칸 빨간 테두리(`aria-invalid="true"`) + 줄 아래 "이름을 입력해야 저장할 수 있어요"
- 한 번에 한 줄 (REQ-CMN-01-01): 두 카드 통틀어 한 줄만. 수정 줄·새 줄이 열려 있으면 다른 "수정", "+ 채널 추가", "+ 지출 추가", 날짜 이동(‹ › 제목) 잠금(disabled)
- 서버 400·409 message 는 그 줄 아래 빨간 글자(`role="alert"`). version 409 이면 그날 데이터 다시 불러옴(줄은 열린 채). 수정 중인 줄이 사라지면 수정 상태 해제 (5-1 방식)
- MOD-FIN-04: 공통 ConfirmDeleteModal
  - 제목 "{이름} 매출을 삭제할까요?" / "{이름} 지출을 삭제할까요?"
  - 문구 "{M}월 {D}일 매출 {금액}원이 빠지고, 그날 순수익도 다시 계산돼요." / "… 지출 …"
  - 취소 → 수정 줄 그대로, 삭제 → 모달 닫히고 줄 사라짐, 요약 다시 계산된 값
- 쿼리 키 `['stores', storeId, 'finance', 'days', date]`. 저장·삭제 성공 시 `['stores', storeId]` 접두 invalidate (홈·월별 손익 반영 대비)

## 수정 범위
- tester: `apps/api/test/finance-day.e2e-spec.ts`, `apps/api/src/modules/finance/*.spec.ts`, `packages/shared/src/validation/finance.test.ts`, `apps/web/e2e/finance-day.spec.ts`
- implementer: `apps/api/src/modules/finance/`, `apps/api/src/app.module.ts`, `packages/shared/src/` (types/finance.ts, validation/finance.ts, index.ts), `apps/web/src/` (pages/finance, api/finance.api.ts, hooks/useFinanceDay.ts, routes.tsx, components/common/DatePicker.tsx)

## 성공 기준
api 단위
1. `daySummary`: 매출 [648000, 289000, 101000]·지출 [9000, 15500] → 1,038,000 / 24,500 / 1,013,500. 줄 없음 → 0 / 0 / 0. 매출 0·지출 5,000 → net −5,000

shared 단위
2. 정상 통과, 이름 공백만 실패, 31자 실패, 금액 −1·1.5·100,000,001·문자열 실패, 금액 0 통과, 날짜 "2026-02-30" 실패

api e2e (실제 DB, 사장님 2명)
3. 401, 남의 매장 GET·POST·PATCH·DELETE 404 (sales·expenses 모두)
4. POST sales 3건·expenses 2건 → GET 그날: 줄 만든 순서, summary 1,038,000 / 24,500 / 1,013,500. 다른 날 줄은 안 섞임
5. PATCH 금액 변경 → 200, version + 1, summary 반영. 옛 version 409·값 그대로. 잘못된 입력 400
6. DELETE 204 → GET 에서 빠짐·DB 에 없음. 다시 DELETE·PATCH 404
7. GET 날짜 형식 틀림("2026-13-01", "abc") 400
8. 같은 날 같은 채널 이름 두 줄 201

web (Playwright)
9. `/finance` → 오늘 일별 입력, 제목 오늘 날짜, 상단 메뉴 "손익" 강조
10. "+ 채널 추가" → 새 줄: 이름 비면 저장 잠금·빨간 테두리·"이름을 입력해야 저장할 수 있어요". 입력 후 저장 → 보기 줄, "오늘 매출" 금액 반영
11. "+ 지출 추가" 저장 → "오늘 지출"·"오늘 순수익" 반영 (서버 값)
12. 줄이 열려 있으면 다른 "수정", 두 추가 버튼, ‹ › 날짜 제목 disabled
13. "수정" → 금액 바꿔 저장 → 반영. 새 줄에는 "삭제" 없음
14. 수정 줄 "삭제" → 모달 제목 "배민 매출을 삭제할까요?", 문구 "{M}월 {D}일 매출 289,000원이 빠지고, 그날 순수익도 다시 계산돼요." → "삭제" → 줄 사라짐. "취소"는 수정 줄 그대로
15. ‹ → 전날(URL·제목 바뀜, 그날 줄만), › → 다시 오늘. 날짜 제목 → CMP-02 → 날짜 고르기 → 그 날짜로 이동
16. 캡처: FIN-04(새 줄), FIN-07(수정 줄), MOD-FIN-04

## 실행할 명령
- `pnpm --filter @gagenote/shared build && pnpm --filter @gagenote/shared test`, `pnpm --filter api test`, `pnpm --filter api test:e2e`, 그다음 `pnpm --filter web test:e2e` (동시 실행 금지)
- 회귀: `pnpm lint && pnpm build && pnpm test`

## 금지 사항
- `.env*` 읽기, 의존성 추가, 스키마 변경
- 화면에서 합계·순수익 계산 금지 (서버 summary 표시만)
- 고정비·인건비 합산, 월별 손익 화면 구현 금지 (6-2, 6-3)

## 미확인 사항
- 이름 30자, 금액 0~100,000,000, 검사 문구(이름 빈 값 제외), 같은 이름 허용: 문서에 없음, 관리자 결정
- 날짜와 상관없이 카드 문구 "오늘 매출·지출·순수익" 유지 (FIN-04 문구 그대로, 지난 날짜에서 어색한지는 사용자 확인 전)
- `/finance` 를 오늘 일별 입력으로 보내는 것은 6-3 전까지 임시 (관리자 결정)
