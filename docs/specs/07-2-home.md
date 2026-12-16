# 작업 명세: 홈 요약

관리자가 작성해 tester, implementer, reviewer 에게 동일하게 전달.

## 관련 ID
- 요구사항: REQ-HOM-01-01
- 화면: HOM-01 (`docs/screens/HOM-01_HomePC.png`), 함께 여는 모달 MOD-SCH-04, MOD-CAL-01

## 목표
매장 홈(`/stores/:storeId`)에서 이번 달·오늘 순수익, 최근 6개월 순수익 막대, 이번 달 번 돈·쓴 돈, 구매 필요 재고, 오늘 근무, 다가오는 일정 3개를 한 화면에 보여 줌. 값은 서버 API 하나(`GET …/home`)가 한 번에 계산해 내려 줌.

## 배경
- 홈 자리는 `apps/web/src/pages/stores/StoreHomePage.tsx` (매장 이름만 표시하는 자리 표시)
- 계산은 이미 있는 서비스 재사용, 새 계산 규칙 없음
  - 월 순수익·번 돈·쓴 돈: `FinanceMonthService` (6-3, 고정비·인건비 포함, 오늘 이후 제외)
  - 오늘 순수익: `FinanceService.getDay(today).summary` (6-1·6-2, 오늘 고정비·인건비 포함)
  - 구매 필요 재고: `ItemsService.purchaseList` (5단계)
  - 오늘 근무: `ScheduleService.day(today)` (4단계)
  - 다가오는 일정: `SchedulesService.list` (7-1)
- docs/09 의 `GET …/home?date=` 는 `date` 없이 서버 오늘(Asia/Seoul) 기준으로 바꿈 (다른 대시보드 API 와 같음)
- 화면설계서에 빈 카드 모양 없음 → 사용자 결정: 안내 한 줄 (아래 문구)

## 설계 결정
- API `GET /api/stores/:storeId/home` (SessionGuard + StoreOwnerGuard, 남의 매장 404)
- 응답 타입 `HomeSummary` (`packages/shared/src/types/home.ts`)
  ```ts
  {
    date: string;                       // 오늘 YYYY-MM-DD
    thisMonth: { net: number; salesTotal: number; expenseTotal: number };
    months: { month: string; label: string; net: number; barRatio: number }[]; // 6개, 오래된 달 → 이번 달
    today: { net: number };
    purchase: { count: number; items: { id: string; name: string; unit: string; needQty: number }[] };
    todayWorkers: { staffId: string; name: string; shifts: { startMinute: number; endMinute: number }[] }[];
    upcoming: ScheduleItem[];           // 최대 3개
  }
  ```
- 값 규칙
  - `thisMonth` = 이번 달 `MonthOverview` 의 net, salesTotal, expenseTotal 그대로
  - `months` = 이번 달 포함 최근 6개월. label "7월" 형식 (해가 바뀌어도 "1월"). net 은 그 달 월별 손익 net (오늘 이후 제외 규칙 그대로)
  - `barRatio` = |net| ÷ (6개월 중 가장 큰 |net|). 모두 0 이면 모두 0. 소수 그대로 (반올림 안 함). 적자 달은 화면에서 빨간 막대 (12/16 크롬 확인 뒤 사용자 결정, 이전: 음수 달 0)
  - `today.net` = 그날 페이지(FIN-04)의 순수익과 같은 값
  - `purchase` = 구매 필요 목록 전체 (개수 제한 없음), 순서는 purchaseList 그대로. count = items 길이
  - `todayWorkers` = 오늘 근무자 중 결근 아닌 사람만, 순서는 `ScheduleService.day` 그대로. shifts 도 그대로
  - `upcoming` = 일정 목록의 today → thisWeek → later 순으로 이어 붙여 앞 3개 (완료된 오늘 줄도 포함)
- 서비스 재사용: 각 모듈이 서비스를 `exports` 로 내보내고 `HomeModule` 이 import. 홈 계산 중 6개월 손익은 FinanceMonthService 에 월 net 을 구하는 메서드를 두고 재사용 (load 로직 복붙 금지)
- 화면 (HOM-01 이미지 기준, 위에서 아래로)
  - 제목 "{매장 이름} 오늘 운영 현황", 아래 "12월 10일 목요일 기준" (date 로 만듦)
  - 오른쪽 위 버튼 "오늘 매출·지출 입력" → `/stores/:storeId/finance/{date}`
  - 카드 "이번 달 순수익": 금액 "6,129,750원", 아래 "매출 − 지출", 막대 6개 (높이 = barRatio, net 이 음수면 빨간색, 아니면 이번 달만 강조색), 막대 아래 label
  - 카드 "오늘 순수익": 금액, 아래 "오늘 매출 − 오늘 지출"
  - 카드 "확인 필요한 항목": "{count}건" (0 이면 회색, 아니면 주황), 아래 "구매가 필요한 재고"
  - 카드 "손익 요약": 링크 "손익 상세" → `/finance`. 줄 "이번 달 번 돈 (매출)" 금액, 줄 "이번 달 쓴 돈 (지출)" 금액은 앞에 "-" 붙여 빨간색 (예 "-3,294,250원", 0 이면 회색 "0원"). 버튼 "오늘 매출·지출 입력" → FIN-04 오늘
  - 카드 "재고 현황": count > 0 이면 제목 옆 배지 "구매 필요". 링크 "재고 관리" → `/inventory`. 줄마다 이름, 오른쪽 "{needQty}{unit} 구매 필요" 빨간색 (예 "14kg 구매 필요"). 버튼 "남은 수량 입력" → `/inventory`. 비면 "구매가 필요한 재고가 없어요."
  - 카드 "오늘 스케줄표": 근무자가 있으면 제목 옆 배지 "{N}명 근무". 링크 "주간 근무표" → `/schedule`. 줄마다 이름, 오른쪽 "10:00 ~ 15:00" (근무가 여러 개면 ", " 로 이음). 버튼 "추가·변경 근무 기록" → 홈에서 MOD-SCH-04(`WorkChangeFormModal`) 열기, 날짜 기본값 오늘. 비면 "오늘 근무자가 없어요."
  - 카드 "다가오는 일정": 링크 "전체 일정" → `/calendar`. 줄마다 체크박스(aria-label "{이름} 완료", 7-1 과 같은 PUT/DELETE done), 이름, 오른쪽 날짜 (7-1 `dateText` 재사용, "12월 10일 (목)"). 완료면 이름에 취소선. 버튼 "일정 추가" → 홈에서 MOD-CAL-01(`ScheduleFormModal`) 열기. 비면 "다가오는 일정이 없어요."
  - 모달 저장·체크 뒤 홈 데이터 다시 불러옴 (해당 쿼리 invalidate)
  - 금액 표시는 기존 원 형식 함수 재사용. 화면에서 합계·비율 계산 금지 (막대 높이는 barRatio 그대로)

## 수정 범위
- tester
  - `apps/api/test/home.e2e-spec.ts` (신규)
  - `apps/api/src/modules/home/*.spec.ts` (barRatio·upcoming 자르기 등 순수 함수를 둘 경우)
  - `apps/web/e2e/home.spec.ts` (신규)
- implementer
  - `packages/shared/src/types/home.ts`, `packages/shared/src/index.ts`
  - `apps/api/src/modules/home/` (module, controller, service, 순수 함수), `apps/api/src/app.module.ts`
  - finance·inventory·schedule·schedules 모듈의 `exports` 추가, FinanceMonthService 월 net 메서드
  - `apps/web/src/api/home.api.ts`, `apps/web/src/hooks/useHome.ts`, `apps/web/src/pages/home/HomePage.tsx` (+ 카드 컴포넌트), `apps/web/src/routes.tsx` (index 를 HomePage 로), `StoreHomePage.tsx` 삭제
  - 일정 체크·모달 저장 시 홈 쿼리 invalidate 를 위해 `useSchedules`·work-changes 훅 수정 가능

## 성공 기준
1. GET home: 남의 매장 404, 로그인 안 하면 401
2. 데이터 없는 새 매장: thisMonth 0·0·0, months 6개 모두 net 0·barRatio 0, today.net 0, purchase.count 0, todayWorkers [], upcoming []
3. 오늘 매출 100,000·지출 30,000 입력 → today.net 은 같은 날 `GET …/finance/days/{today}` 의 summary 순수익과 같음, thisMonth 는 `GET …/finance/overview` 의 thisMonth(net·salesTotal·expenseTotal)와 같음 (고정비·인건비 포함 여부까지 일치)
4. months: 6개, 마지막이 이번 달, label "N월", 이번 달 |net| 최대이면 이번 달 barRatio 1, 순수익이 음수인 달도 |net| 기준 (예: -500,000 이 최대면 1)
5. 구매 필요 품목 2개 → purchase.count 2, items 의 needQty·unit 이 purchase-list 와 같음. 숨긴 품목은 안 나옴
6. 오늘 근무 2명 + 결근 1명 → todayWorkers 2명
7. 일정 5개 → upcoming 3개, 순서 today → thisWeek → later
8. 화면: 제목 "{매장 이름} 오늘 운영 현황", 금액·"N건"·"N명 근무"·"14kg 구매 필요" 형식, 막대 6개
9. 화면: 비면 "구매가 필요한 재고가 없어요." / "오늘 근무자가 없어요." / "다가오는 일정이 없어요.", 배지 "구매 필요"·"N명 근무" 숨김
10. 화면: 버튼·링크 이동 (오늘 매출·지출 입력 → FIN-04 오늘, 손익 상세, 재고 관리, 남은 수량 입력, 주간 근무표, 전체 일정)
11. 화면: "일정 추가" → 모달 저장 → 홈 다가오는 일정에 새 줄. 체크박스 체크 → 취소선, 새로고침 뒤에도 유지
12. 화면: "추가·변경 근무 기록" → MOD-SCH-04 열림, 날짜 오늘

## 실행할 명령
- red/green: `pnpm --filter api test`, `pnpm --filter api test:e2e -- home`, `pnpm --filter web test:e2e -- home`
- 회귀: `pnpm -r test`, api e2e 전체, web e2e 전체 (동시 실행 금지), `pnpm lint`, `pnpm build`

## 금지 사항
- `.env*` 읽기, 의존성 추가, 마이그레이션·스키마 변경
- 기존 계산 로직 복붙 (서비스 재사용)
- 화면에서 금액·비율 계산
- 다른 에이전트와 e2e 동시 실행, Bash 로 파일 쓰기 (Edit/Write 만)

## 전후 결과
- 측정할 것: home 관련 테스트 red → green, 기존 테스트 수 유지
- 기대값: 새 테스트 전부 통과, 기존 shared 88·api 단위 98·api e2e 345·web e2e 116 통과 유지

## 미확인 사항
- 6개월 손익 계산 6번(달마다 load) 의 응답 시간. 지금 규모에서는 문제없음 (추정)
- 화면 이미지 픽셀 단위 일치는 확인 못함
