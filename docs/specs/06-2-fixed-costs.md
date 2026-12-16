# 작업 명세: 고정비 (줄 안 추가·수정, 삭제, 자동 지출 계산)

관리자가 작성해 tester, implementer, reviewer 에게 동일하게 전달.

## 관련 ID
- 요구사항: REQ-SAL-02-06, REQ-SAL-02-07, REQ-SAL-02-08, REQ-SAL-02-09, REQ-SAL-01-01, REQ-CMN-01-01
- 화면: FIN-05, FIN-06, FIN-08, MOD-FIN-03, FIN-04 (요약 카드)

## 목표
사장님이 손익의 고정비 탭에서 월세·발주처럼 주기마다 나가는 돈을 줄 안에서 추가·수정하고, 확인 모달을 거쳐 삭제. 고정비와 인건비는 발생한 날의 지출로 자동 계산되어 일별 입력(FIN-04)의 그날 지출·순수익에 포함 (서버 계산).

## 배경
- FixedCost(`name`, `amount`, `cycle` MONTHLY|WEEKLY|DAILY, `dueDay`, `startOn`, `endOn`, `version`, `createdAt`)는 초기 스키마에 있음. 스키마 변경 없음
- 6-1 에서 `/finance/fixed` 자리만 비워 둠 (`apps/web/src/routes.tsx`), 일별 요약은 기타 지출만 (`apps/api/src/modules/finance/day-summary.ts`)
- 인건비 계산은 `calculateLabor` (`apps/api/src/modules/payroll/labor.ts`), 스케줄 대시보드가 직원·근무·특이사항을 읽는 방식은 `apps/api/src/modules/schedule/schedule.service.ts`
- 을/를 처리 `apps/web/src/pages/inventory/josa.ts`, 공통 `ConfirmDeleteModal`, 서버 `todayInSeoul`
- 월별 손익(6-3)은 범위 밖

## 설계 결정
- 사용자 결정 (2026-12-15)
  - 그날 지출·순수익에 그날 몫 고정비·인건비 포함 (6-1 에서 정함, 여기서 구현)
  - 고정비 수정은 오늘부터만 적용. 지난 날짜 지출은 그대로
- 발생 규칙 (순수 함수, 단위 테스트)
  - 고정비는 `startOn ≤ 날짜` 이고 (`endOn` 없음 또는 `날짜 ≤ endOn`)인 날에만 잡힘
  - DAILY: 매일. WEEKLY: 요일이 `dueDay` (0=일 … 6=토). MONTHLY: 날짜가 `dueDay`, 그 달에 그날이 없으면 말일 (예: 31일 → 2월 28일, 4월 30일)
  - 금액은 발생한 날 한 번에 전액 (나눠 잡지 않음)
- 그날 인건비 = `calculateLabor({ from: 그날, to: 그날, … }).total.pay` (직원별 그날 근무분 × 시급, 직원별 버림)
- API (`/api/stores/:storeId/fixed-costs`, SessionGuard + StoreOwnerGuard)
  - `FixedCostRow` = `{ id, name, amount, cycle: 'MONTHLY'|'WEEKLY'|'DAILY', dueDay: number|null, version }`
  - `GET` → `FixedCostRow[]`. `endOn` 없는 줄만, createdAt 오름차순. 인건비 금액은 넣지 않음 (화면은 고정 문구 줄)
  - `POST` `{ name, amount, cycle, dueDay }` → 201. `startOn` = 오늘(서울)
  - `PATCH /:id` `{ name, amount, cycle, dueDay, version }` → 200 `FixedCostRow`
    - 그 줄의 `startOn` 이 오늘이면 그 줄을 그대로 수정 (version + 1)
    - 아니면 한 트랜잭션에서 옛 줄 `endOn` = 어제, 새 줄 생성 (`startOn` = 오늘, 같은 `createdAt` 복사해 목록 순서 유지, version 1). 응답은 새 줄
    - version 불일치 409 (기존 문구). 다른 매장·없는 줄·끝난 줄(`endOn` 있음) 404
  - `DELETE /:id` → 204, `endOn` = 오늘 (오늘 발생분까지 남음). 단 오늘 만든 줄(`startOn` = 오늘)은 `endOn` = 어제 (하루도 안 잡힘, 기록은 남김). 다른 매장·없는·끝난 줄 404
- 입력 검사 `validateFixedCostInput(input)` (`packages/shared/src/validation/fixed-cost.ts`, 서버 400·화면 저장 잠금 공용)
  - name: 앞뒤 공백 제거, 빈 값 "항목 이름을 입력해야 저장할 수 있어요" (FIN-05 문구), 30자 초과 "항목 이름은 30자까지 입력할 수 있어요."
  - amount: 0~100,000,000 정수 아니면 "금액은 0에서 100,000,000원 사이로 입력해 주세요." (6-1 과 같음)
  - cycle: 세 값 외 "주기를 골라 주세요."
  - dueDay: MONTHLY 1~31, WEEKLY 0~6 정수, DAILY null 이 아니면 "발생일을 골라 주세요."
- 일별 요약 (`GET …/finance/days/:date`)
  - `summary` 모양은 그대로 `{ salesTotal, expenseTotal, net }`. `expenseTotal` = 기타 지출 + 그날 고정비 + 그날 인건비
  - 응답에 `expenseParts: { other, fixedCost, labor }` 추가 (6-3 지출 내역·비율용)
  - 6-1 테스트는 고치지 않고 통과해야 함 (고정비·직원 없는 매장이라 값 그대로)
- 타입 `packages/shared/src/types/fixed-cost.ts`

## 화면
- FIN-05 `/stores/:storeId/finance/fixed`, 탭 "고정비" 강조
- 탭 밑줄: 활성 탭 아래 파란 밑줄 (FIN-05 이미지). 손익 탭과 스케줄표 탭(`SchedulePage.tsx`)을 같은 모양으로 맞춤 (6-1 리뷰에서 미룬 것)
- 카드 제목 "고정비" + 오른쪽 파란 글자 "고정비 추가"
- 표 머리 "항목", "주기", "발생일", "금액", "관리"
- 보기 줄: 이름 굵게, 주기 배지 "월"·"주"·"일" (파란 배지), 발생일 "매월 25일"·"매주 월요일"·"매일", 금액 "2,200,000원" (오른쪽 정렬), 회색 글자 "수정"
- 맨 아래 인건비 줄 (고정): "인건비", 초록 배지 "자동", "스케줄표 근무일", "근무시간 × 시급", 파란 글자 링크 "스케줄표" → `/stores/:storeId/schedule`. 수정 없음
- 수정 줄: 이름 입력, 주기 select("매월"·"매주"·"매일"), 발생일 select (매월 "1일"~"31일", 매주 "월요일"~"일요일", 매일이면 발생일 select 없음·"매일" 글자), 금액 입력(오른쪽 정렬, 천 단위 쉼표), 빨간 글자 "삭제" → MOD-FIN-03, "취소", 파란 "저장"
  - 주기를 바꾸면 발생일은 기본값 (매월 1일, 매주 월요일)
- 새 줄 (FIN-08): "고정비 추가" → 인건비 줄 바로 위 빈 줄. placeholder "항목 이름을 입력하세요", 매월·1일, 금액 placeholder "0". "취소"·"저장"만
- 저장 잠금: 검사 실패 시. 이름이 비면 빨간 테두리(`aria-invalid="true"`) + 줄 아래 "항목 이름을 입력해야 저장할 수 있어요"
- 한 번에 한 줄: 줄이 열려 있으면 다른 "수정"과 "고정비 추가" 잠금
- 서버 400·409 message 는 줄 아래 빨간 글자(`role="alert"`). 409 이면 목록 다시 불러옴(줄은 열린 채). 수정 중인 줄이 사라지면 수정 상태 해제
  - 수정 저장 뒤 id 가 바뀔 수 있음 (새 줄 생성). 저장 성공이면 줄을 닫고 목록 다시 불러옴
- FIN-06 빈 상태 (고정비 0개): 영수증 아이콘, "등록된 고정비가 없어요", "월세, 발주, 배달 대행비처럼 주기마다 나가는 돈을 등록해 두세요.", 파란 버튼 "첫 고정비 추가하기" → 표(인건비 줄 포함)와 새 줄
- MOD-FIN-03: 공통 ConfirmDeleteModal, 제목 "{이름}{을/를} 삭제할까요?" (을/를은 재고와 같은 함수, 필요하면 `apps/web/src/lib/` 로 옮김), 문구 "앞으로 지출에 자동으로 잡히지 않아요. 이미 잡힌 지출은 남아요."
- FIN-04: "오늘 지출" 카드는 `summary.expenseTotal` 그대로 (고정비·인건비 포함 값). 화면 계산 없음
- 쿼리 키 `['stores', storeId, 'fixed-costs']`. 성공 시 `['stores', storeId]` 접두 invalidate (일별 요약도 다시 받음)

## 수정 범위
- tester: `apps/api/test/fixed-costs.e2e-spec.ts`, `apps/api/test/finance-day.e2e-spec.ts` (고정비·인건비 포함 케이스 추가만, 기존 케이스 수정 금지), `apps/api/src/modules/finance/*.spec.ts`, `packages/shared/src/validation/fixed-cost.test.ts`, `apps/web/e2e/fixed-costs.spec.ts`
- implementer: `apps/api/src/modules/finance/`, `apps/api/src/app.module.ts`, `packages/shared/src/` (types/fixed-cost.ts, types/finance.ts, validation/fixed-cost.ts, index.ts), `apps/web/src/` (pages/finance, pages/schedule/SchedulePage.tsx 탭 모양만, pages/inventory/josa.ts 이동 시 import 수정, lib/, api/, hooks/, routes.tsx)

## 성공 기준
api 단위 (발생 규칙)
1. DAILY 1,000 → 시작일부터 매일 1,000, 시작일 전날 0
2. WEEKLY dueDay 1 → 월요일만
3. MONTHLY dueDay 25 → 25일만. dueDay 31 → 2027-02-28, 2026-04-30, 2026-12-31 에 잡힘, 2026-12-30 에 안 잡힘
4. endOn 2026-12-15 → 12-15 잡힘, 12-16 안 잡힘
5. 여러 고정비 합산

shared 단위
6. 정상(월·주·일), 이름 공백만·31자 실패, 금액 −1·1.5·100,000,001 실패, cycle "YEARLY" 실패, MONTHLY dueDay 0·32·null 실패, WEEKLY 7 실패, DAILY dueDay 3 실패

api e2e (실제 DB, 사장님 2명)
7. 401, 남의 매장 GET·POST·PATCH·DELETE 404
8. POST → 201, DB startOn = 오늘(서울). GET 은 endOn 없는 줄만 만든 순서
9. PATCH: 오늘 만든 줄 → 같은 id·version + 1. startOn 이 지난 줄(DB 로 startOn 과거로 바꿈) → 옛 줄 endOn 어제, 새 줄 startOn 오늘·같은 createdAt, GET 에서 같은 자리에 새 id
10. PATCH 옛 version 409, 잘못된 입력 400, 끝난 줄 404
11. DELETE 204 → GET 에서 빠짐, DB endOn = 오늘. 다시 DELETE 404
12. 일별 요약: 오늘 DAILY 35,000 + 기타 지출 9,000 → expenseTotal 44,000, expenseParts { other 9000, fixedCost 35000, labor 0 }. 시작일 전 날짜에는 고정비 0
13. 일별 요약 인건비: 그날 요일 근무(예: 시급 10,000원, 4시간) 직원 → labor 40,000, expenseTotal 에 포함. 근무 없는 날 0
14. 수정 후 지난 날짜 요약: 지난 startOn 줄 금액을 바꾸면 어제 요약은 옛 금액, 오늘은 새 금액

web (Playwright)
15. 고정비 0개 → FIN-06 빈 상태, "첫 고정비 추가하기" → 새 줄 (인건비 줄 위)
16. 새 줄: 이름 비면 저장 잠금·빨간 테두리·문구. 매주·수요일·금액 입력 후 저장 → 보기 줄 "주" 배지·"매주 수요일"·금액
17. 주기 매일 → 발생일 select 없음. 매월 → "1일" 기본
18. 줄이 열려 있으면 다른 "수정"·"고정비 추가" disabled
19. "수정" → 금액 바꿔 저장 → 반영
20. 수정 줄 "삭제" → 모달 제목 "월세를 삭제할까요?", 문구 → "삭제" → 줄 사라짐
21. 인건비 줄 "스케줄표" → `/schedule`
22. 매일 35,000 고정비 추가 후 오늘 일별 입력 → "오늘 지출" 35,000원
23. 탭 밑줄: 손익·스케줄표 활성 탭에 밑줄 클래스 (aria-current 탭)
24. 캡처: FIN-05(수정 줄), FIN-06, FIN-08, MOD-FIN-03

## 실행할 명령
- `pnpm --filter @gagenote/shared build && pnpm --filter @gagenote/shared test`, `pnpm --filter api test`, `pnpm --filter api test:e2e`, 그다음 `pnpm --filter web test:e2e` (동시 실행 금지)
- 회귀: `pnpm lint && pnpm build && pnpm test`

## 금지 사항
- `.env*` 읽기, 의존성 추가, 스키마 변경
- 화면에서 고정비 발생·인건비·합계 계산 금지
- 월별 손익 화면 구현 금지 (6-3)
- 6-1 테스트 기존 케이스 수정 금지

## 미확인 사항
- 이름 30자, 금액 범위, 주기·발생일 검사 문구, 말일 처리, 발생일 전액, 삭제 시 오늘 발생분 남김 (단 오늘 만든 줄은 endOn = 어제로 닫아 오늘 발생분도 없음, 12/16 사용자 결정), 수정 시 createdAt 복사: 문서에 없음, 관리자 결정
- 인건비를 그날 단위로 직원별 버림하면 한 달 일별 합이 월 계산(직원별 한 달 버림)과 몇 원 다를 수 있음 (6-3 에서 월 합계 기준 정할 때 확인)
