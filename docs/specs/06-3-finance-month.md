# 작업 명세: 월별 손익 (달력, 표·CSV, 지출 내역, 비율 비교, 달 고르기)

관리자가 작성해 tester, implementer, reviewer 에게 동일하게 전달.

## 관련 ID
- 요구사항: REQ-SAL-02-01, REQ-SAL-02-02, REQ-SAL-02-03, REQ-SAL-02-04, REQ-SAL-02-05
- 화면: FIN-01, FIN-02, FIN-03, CMP-03

## 목표
손익 탭 "월별 손익"에서 이번 달 요약·매출 구성·매출 대비 비율(지난달 비교)을 보고, 고른 달을 달력·표·지출 내역으로 전환해 봄. 표는 CSV 로 내려받음. 모든 금액·비율은 서버 계산.

## 배경
- 일별 계산은 6-1·6-2 에 있음: `daySummary`, `fixedCostOn`, 하루 단위 `calculateLabor` (`apps/api/src/modules/finance/finance.service.ts` `getDay`)
- `/stores/:storeId/finance` 는 6-3 전까지 오늘 일별 입력으로 이동 (6-1 임시). 이번에 월별 손익 화면으로 바꿈
- 달 고르기(CMP-03) 공통 컴포넌트는 아직 없음
- 의존성 추가 없음

## 설계 결정
- 사용자 결정 (2026-12-15)
  - 내려받기는 CSV (의존성 없음, UTF-8 BOM). docs/09 의 .xlsx 를 .csv 로 수정
  - 월 인건비는 일별 인건비의 합 (달력 칸·주 합계·표 합계·상단 카드가 서로 맞음. 스케줄표 대시보드 월 인건비와는 몇 원 차이 가능)
- 하루 값은 6-2 와 같은 규칙: 매출 = 채널별 매출 합, 지출 = 기타 지출 + 그날 고정비 + 그날 인건비, 순수익 = 매출 − 지출
- 날짜 범위
  - 오늘(서울) 이후 날짜는 계산하지 않음 (빈칸). 지난달은 한 달 전체, 이번 달은 1일~오늘, 다음 달 이후는 빈 달
  - "값이 있는 날" = 매출·기타 지출·고정비·인건비 중 하나라도 0 이 아닌 날. 그 외는 빈칸 (FIN-01 "입력 없는 날은 빈칸")
- 주: 월요일~일요일, 그 달에 걸친 부분만. 1일이 든 주가 1주차. 오늘이 든 주는 "진행 중"
- 채널 열 순서: 그 달 채널별 매출 합 큰 순, 같으면 이름 순
- 비율: 매출 대비 %, 소수 첫째 자리 반올림 (`Math.round(x * 1000) / 10`). 매출이 0 이면 null (화면 "—")
- API (SessionGuard + StoreOwnerGuard, `:month` 는 `YYYY-MM`, 아니면 400)
  - `GET …/finance/overview` → 이번 달(1일~오늘)과 지난달(한 달 전체)
    - `{ thisMonth: MonthOverview, lastMonth: MonthOverview, lastMonthLabel: "11월" }`
    - `MonthOverview` = `{ salesTotal, expenseTotal, net, channels: [{ name, amount, ratio }], parts: { fixedCost, labor, other, net } (금액), partRatios: { fixedCost, labor, other, net } (비율|null), fixedCostNames: string[] }`
    - `fixedCostNames`: 그 기간에 한 번이라도 잡힌 고정비 이름, 만든 순서 ("고정비 (배달 대행비 · 정육 발주)" 표시용)
  - `GET …/finance/months/:month` → `{ month, channels: string[], days: MonthDay[], weeks: MonthWeek[], total }`
    - `MonthDay` = `{ date, channelAmounts: number[] (channels 순서), salesTotal, expenseTotal, net }`, 값이 있는 날만, 날짜 순
    - `MonthWeek` = `{ index, from, to, channelAmounts, salesTotal, expenseTotal, net, hasData, inProgress }` (그 달에 걸친 모든 주)
    - `total` = `{ channelAmounts, salesTotal, expenseTotal, net }`
  - `GET …/finance/months/:month/expenses` → `{ items: [{ id, date, name, amount }], otherTotal, fixedCostTotal, laborTotal, expenseTotal }`
    - items 는 그 달 기타 지출(직접 입력분)만, 최근 날짜부터 (같은 날은 나중에 만든 것 먼저)
    - 합계는 위 날짜 범위 규칙 (이번 달은 오늘까지)
  - `GET …/finance/months/:month/export` → `text/csv; charset=utf-8`, 본문 앞 BOM(`﻿`), `Content-Disposition: attachment; filename*=UTF-8''손익-2026-12.csv`
    - 첫 줄 `날짜,{채널…},매출 합,지출,순수익`, 날짜 줄 `2026-12-01,612000,…`, 주가 끝날 때 `1주차 소계,…`, 마지막 `합계,…`. 숫자는 쉼표 없는 정수
    - 쉼표·따옴표가 든 채널 이름은 CSV 규칙대로 따옴표로 감쌈
- 계산은 순수 함수로 분리해 단위 테스트 (예: `buildMonth(input, today)`, `ratio(part, sales)`, `toCsv(month)` — `apps/api/src/modules/finance/`)
- 타입 `packages/shared/src/types/finance.ts` 에 추가

## 화면
- FIN-01~03 `/stores/:storeId/finance` (임시 이동 제거). 탭 "월별 손익" 강조. 고른 달과 보기는 URL 검색값 `?month=2026-12&view=calendar|table|expenses` (없으면 이번 달·달력)
- 상단 카드 3개 (이번 달 고정, 달 이동과 무관)
  - "이번 달 매출" + 회색 "1일부터 오늘까지", "이번 달 지출" + "고정비 · 인건비 · 기타 지출 포함", "순수익"(파란 글자, 음수면 빨간 글자) + "매출 − 지출"
- 비율 카드 2개
  - "매출 구성" + 회색 "이번 달 채널별 비중": 막대(채널별 비율 너비), 줄 "● 매장 (홀)  61.4%  5,785,000", 아래 회색 "11월 한 달: 매장 59.8% · 배민 29.7% · 쿠팡이츠 10.5%"
  - "매출 100원은 어디로" + 회색 "이번 달 매출 대비 비율": 막대, 줄 "고정비 (이름 · 이름)", "인건비", "기타 지출", "순수익" 각 비율·금액, 아래 "11월 한 달: 고정비 41.2% · 인건비 13.8% · 순수익 38.1%"
  - 비율 null 이면 "—". 지난달 매출이 0 이면 "11월 한 달" 줄 숨김. 막대는 음수 부분을 0 으로 두고 양수끼리 너비 나눔
  - 금액 표시는 쉼표, "원" 없음 (FIN-01 이미지)
- 아래 카드 머리: `‹` (aria-label "이전 달") "2026년 12월" ▾ `›` (aria-label "다음 달"). 제목 → CMP-03
  - 보기 전환 버튼 묶음 "달력으로 보기" · "표로 보기" · "지출 내역" (선택된 것 흰 배경, `aria-pressed`)
  - 오른쪽: 달력은 파란 글자 "오늘 입력" → 오늘 FIN-04, 표는 테두리 버튼 "엑셀로 내려받기"(내려받기 아이콘, CSV 링크), 지출 내역은 파란 글자 "지출 추가" → 오늘 FIN-04
- 달력 (FIN-01): 머리 "월"~"일" + "주 합계"
  - 그 달 날짜 칸: 날짜 숫자, 값이 있으면 순수익 굵게(음수 빨강), 회색 "매출 992,000", "지출 232,500". 오늘 칸 파란 테두리. 누르면 그날 FIN-04
  - 그 달 밖 칸은 회색 빈 칸
  - 주 합계 칸: "1주차" + 순수익(파랑), 값 없는 주 "—"
- 표 (FIN-02): 머리 "날짜", 채널 이름들, "매출 합", "지출", "순수익"
  - 날짜 줄 "12월 1일 (화)" 굵게, 숫자 쉼표, 순수익 파랑(음수 빨강). 줄을 누르면 그날 FIN-04
  - 주가 끝나는 곳에 회색 배경 "1주차 소계" (진행 중이면 "2주차 소계 (진행 중)"). 값 없는 주는 소계 줄 없음
  - 마지막 "합계" 줄 굵게
- 지출 내역 (FIN-03): 머리 "지출일", "항목", "금액", 빈 머리
  - 줄 "12월 9일 (수)", 항목 굵게, "67,000원", 회색 글자 "수정" → 그날 FIN-04
  - 아래 두 줄: "직접 입력한 지출" "534,000원" / "고정비·인건비 포함" + 회색 "고정비 1,765,000원 · 인건비 995,250원" + 빨간 "3,294,250원"
- CMP-03 `components/common/MonthPicker.tsx`: 연도 ‹ › (aria-label "이전 연도"·"다음 연도"), "2026년", 1월~12월 칸(고른 달 파란 배경). 누르면 그 달로 바뀌고 닫힘. 바깥 클릭·Esc 닫힘
- 값이 없는 달: 달력은 빈 칸, 표는 머리와 "합계" 0 줄, 지출 내역은 합계 두 줄만 (새 안내 문구 없음)
- 쿼리 키 `['stores', storeId, 'finance', 'overview']`, `['stores', storeId, 'finance', 'months', month]`, `['stores', storeId, 'finance', 'months', month, 'expenses']` (일별 입력 저장 시 `['stores', storeId]` 접두 invalidate 로 함께 갱신)

## 수정 범위
- tester: `apps/api/test/finance-month.e2e-spec.ts`, `apps/api/src/modules/finance/*.spec.ts`, `apps/web/e2e/finance-month.spec.ts`. 6-1 e2e 의 "`/finance` → 오늘 일별 입력" 케이스는 이번 변경으로 의미가 바뀌므로 그 케이스만 "`/finance` → 월별 손익" 으로 수정 허용
- implementer: `apps/api/src/modules/finance/`, `packages/shared/src/` (types/finance.ts, index.ts), `apps/web/src/` (pages/finance, components/common/MonthPicker.tsx, api/, hooks/, routes.tsx, lib/)

## 성공 기준
api 단위
1. `buildMonth`: 2026-11 (지난달, 오늘 2026-12-15): 30일 전부 범위, 값 있는 날만 days. 2026-12 (오늘 12-15): 16일 이후 없음. 2027-01: days 빈 배열
2. 주: 2026-12 는 1주차 12-01(화)~12-06(일), 마지막 주 12-28~12-31. 오늘 든 주 inProgress, 값 없는 주 hasData false
3. 채널 순서: 합 큰 순, 같으면 이름 순. 어떤 날 없는 채널은 0
4. 합계: days 합 = total, 주 합 = total
5. `ratio`: 1,765,000 / 9,424,000 → 18.7, 매출 0 → null
6. `toCsv`: BOM, 머리 줄, 날짜 줄, 소계 줄, 합계 줄, 쉼표 든 채널 이름 따옴표

api e2e (실제 DB, 사장님 2명)
7. 401, 남의 매장 네 경로 404, `:month` "2026-13"·"2026-1"·"abc" 400
8. 지난달(DB 로 날짜 지정) 매출·기타 지출·고정비·인건비 → months: 날짜별 값, 주 소계, total, 채널 순서
9. overview: 이번 달 매출·지출·순수익, 채널 비율, parts·partRatios, fixedCostNames, 지난달 비율
10. expenses: 그 달 기타 지출만, 최근 날짜부터, 합계 네 값 (other + fixedCost + labor = expenseTotal)
11. export: content-type text/csv, BOM, filename 에 월, 줄 수 = 날짜 줄 + 소계 줄 + 머리 + 합계
12. 다른 매장 데이터 안 섞임

web (Playwright)
13. `/finance` → 월별 손익, 탭 강조, 상단 카드 3개 문구
14. 이번 달 매출 입력 후 → 달력 오늘 칸 순수익·매출·지출, 주 합계, 오늘 칸 파란 테두리
15. 달력 칸 클릭 → 그날 FIN-04
16. 보기 전환: "표로 보기" → 표 머리에 채널 이름, 소계 줄, "합계". URL `view=table`. "지출 내역" → 지출 줄, 합계 두 줄
17. ‹ › 달 이동 (URL month 바뀜, 제목 "2026년 11월"). 제목 → CMP-03 → 다른 달 선택 → 이동
18. "오늘 입력"·"지출 추가" → 오늘 FIN-04, 지출 "수정" → 그날 FIN-04
19. "엑셀로 내려받기" → 다운로드 파일 이름 `손익-YYYY-MM.csv`
20. 비율 카드: 채널 비율 줄, "매출 100원은 어디로" 네 줄, 매출 0 이면 "—"
21. 6-1 `/finance` 케이스 수정분 통과
22. 캡처: FIN-01, FIN-02, FIN-03, CMP-03

## 실행할 명령
- `pnpm --filter @gagenote/shared build && pnpm --filter @gagenote/shared test`, `pnpm --filter api test`, `pnpm --filter api test:e2e`, 그다음 `pnpm --filter web test:e2e` (동시 실행 금지. 에이전트 둘이 동시에 e2e 돌리지 않음)
- 회귀: `pnpm lint && pnpm build && pnpm test`

## 금지 사항
- `.env*` 읽기, 의존성 추가, 스키마 변경
- 화면에서 합계·비율·주 소계 계산 금지 (서버 값 표시만, 막대 너비 계산은 표시용이라 허용)
- 6-1·6-2 테스트 수정 금지 (위 `/finance` 케이스 하나 제외)

## 미확인 사항
- 상단 카드·비율 카드를 고른 달과 무관하게 이번 달로 고정 (FIN-01 이미지에서 달 이동이 아래 카드에만 있음, 관리자 판단)
- 지난달 비교 줄에 기타 지출 비율 생략 (FIN-01 이미지 그대로)
- 값이 없는 날·달 처리, 채널 순서, 비율 반올림, 주 구분, 막대의 음수 처리, URL 검색값: 문서에 없음, 관리자 결정
- 일별 인건비 합과 스케줄표 대시보드 월 인건비의 차이 (사용자 결정으로 허용)
