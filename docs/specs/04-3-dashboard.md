# 작업 명세: 스케줄표 대시보드, 하루 스케줄

관리자가 작성해 tester, implementer, reviewer 에게 동일하게 전달.

## 관련 ID
- 요구사항: REQ-SCH-04-01, REQ-SCH-04-02, REQ-SCH-04-03, REQ-SCH-04-04
- 화면: SCH-01, MOD-SCH-08 (특이사항 작성·수정은 MOD-SCH-04·07 재사용)

## 목표
스케줄표 첫 탭 "대시보드": 인건비 카드 3개, 이번 주 요일 카드 7개, 이번 달 직원별 급여 표. 요일 카드를 누르면 그날 스케줄 모달(사람별 근무, 결근 취소선, 특이사항, 특이사항 작성).

## 배경
- 인건비 계산 `calculateLabor`, `monthRange`, `weekRange` (`apps/api/src/modules/payroll/labor.ts`, 4-2)
- 주 합계 `summarizeWeek` (3-3), 그날 근무 `scheduledMinutesOn` (4-1), 특이사항 API·모달 (4-1)
- 지금 `/schedule` 은 `/schedule/weekly` 로 이동 (대시보드 자리). 이번에 대시보드 페이지로 바꿈
- 4단계 사용자 결정: 이번 달 = 1일~말일 전체, 기간 중 퇴사 직원은 endedOn 날까지 포함

## 설계 결정
- 오늘은 서버 `todayInSeoul()`. 이번 주 = weekRange(오늘) 월~일, 이번 달 = monthRange(오늘)
- API (`/api/stores/:storeId/schedule`, SessionGuard + StoreOwnerGuard)
  - `GET …/schedule/dashboard` → 200
    ```
    {
      today: "YYYY-MM-DD",
      weekLaborCost,            // 주간 예상 인건비 = 지금 반복 근무표 주급 합 (3-3 summarizeWeek totalPay, "정시 스케줄표 기준")
      monthLaborCost, monthMinutes,   // calculateLabor(이번 달).total.pay / totalMinutes
      week: [{ date, staffNames: string[], workerCount, noteCount }] ×7 (월~일),
      payroll: { month: "YYYY-MM", staff: LaborStaffResult[], total }   // calculateLabor(이번 달)
    }
    ```
    - 요일 카드의 근무자 = 그날 근무표 근무가 있는 직원 (결근 포함, 재직 또는 endedOn ≥ 그날), 직원 생성 순. workerCount = 그 수. noteCount = 그날 특이사항 기록 수
    - 직원 목록·근무·특이사항 조회는 매장 범위로 한정 (`staff: { storeId }`)
  - `GET …/schedule/days/:date` (date "YYYY-MM-DD", 틀리면 400) → 200
    ```
    { date, workers: [{ staffId, name, shifts: [{ startMinute, endMinute }], isAbsent }], notes: WorkChangeItem[] }
    ```
    - workers 는 대시보드 요일 카드와 같은 기준, shifts 는 그날 적용 근무 시작 순, isAbsent 는 그날 결근 기록 여부
    - notes 는 4-1 목록과 같은 형태(minutes·amount 포함), 생성 순
  - docs/09 의 `?weekStart=` 는 빼고 위 형태로 수정
- 화면 계산 금지: 금액·시간·인원은 서버 값, 화면은 포맷만 ("808,500원", "326.5시간", "115h", "+1.5시간")

## 화면 (SCH-01, MOD-SCH-08 이미지 기준)
- 라우트: `/stores/:storeId/schedule` index = 대시보드 (redirect 제거). 탭 "대시보드" 강조. 상단 메뉴 "스케줄표" → 대시보드
- 인건비 카드 3개: "주간 예상 인건비" + 값 + "정시 스케줄표 기준", "이번 달 예상 인건비" + 값 + "정시 스케줄표 + 특이사항", "이번 달 근무 시간" + "326.5시간" + "정시 스케줄표 + 특이사항"
- "이번 주 근무 · 12월 7일 ~ 13일" (달이 바뀌면 "12월 28일 ~ 1월 3일"), 오른쪽 "정시 스케줄표" 링크 → `/schedule/weekly`
  - 요일 카드 7개(버튼): "월 12/7", 오늘이면 "· 오늘" + 파란 테두리, 근무자 0명이면 "근무 없음", 1명이면 이름, 2명 이상이면 "김민지 외 1명", "근무 2명", 특이사항 있으면 노란 배지 "특이사항 1건". 누르면 MOD-SCH-08
- "{M}월 직원별 급여" 표, 오른쪽 "근무 시간 × 시급"
  - 열: 직원, 시급, 근무일, 근무표 시간, 추가·변경, 이번 달 시간, 예상 월급
  - 값: "10,500원", "23일", "115h", "+1.5시간"(파랑)·"−8시간"(빨강)·"0시간"(회색), "116.5h", "1,223,250원"(굵게)
  - 합계 줄: "합계", 근무표 시간·추가·변경·이번 달 시간 합, 예상 월급 합(파랑 굵게)
  - 아래 노란 안내: "주휴수당과 야간수당은 포함하지 않은 금액이에요. 주 15시간 이상 일하는 직원은 주휴수당이 따로 생길 수 있어 실제 월급과 다를 수 있어요."
  - 직원 0명이면 표 대신 "등록된 직원이 없어요." (관리자 문구)
- MOD-SCH-08 "{M}월 {D}일 ({요일}) 스케줄"
  - "근무 N명", 줄마다 이름 + 근무 시간("10~15시", 여러 개면 "11~14시 · 18~22시"), 결근이면 이름·시간 취소선(`line-through`)
  - "특이사항 N건" + 오른쪽 "+ 특이사항 작성" → MOD-SCH-04 (날짜 그날로 채움)
  - 특이사항 줄: 배지, 직원 이름, 메모, 오른쪽 "−7시간"(4-1 색). 누르면 MOD-SCH-07
  - 근무·특이사항 둘 다 없으면 "이 날은 근무가 없어요."
  - 특이사항 저장·수정·삭제 후 모달 내용과 대시보드 갱신 (`['stores', storeId]` 접두 invalidate 이미 있음)
- 쿼리 키 `['stores', storeId, 'schedule', 'dashboard']`, `['stores', storeId, 'schedule', 'day', date]`

## 수정 범위
- tester: `apps/api/test/schedule-dashboard.e2e-spec.ts`, `apps/web/e2e/dashboard.spec.ts`, 기존 e2e 중 `/schedule` → weekly 이동을 기대하는 곳 조정 (`apps/web/e2e/staff.spec.ts` 9번 등)
- implementer: `apps/api/src/modules/schedule/`(신규) 또는 payroll 모듈, `apps/api/src/app.module.ts`, `packages/shared/src/types/`, `apps/web/src/` (pages/schedule, api, hooks, routes.tsx, WorkChangeFormModal 에 기본 날짜 prop)

## 성공 기준
api e2e (실제 DB, 시간 고정 2026-12-16 수 01:00 KST, 사장님 2명)
1. 401, 남의 매장 404, days/:date 형식 틀림 400
2. 직원 2명(월·수 10~15시 시급 10,500 / 화·수·토 15~22시 시급 11,000) → weekLaborCost = 주급 합, week 7칸 날짜 12/14~12/20, 수요일 staffNames 2명·workerCount 2
3. 특이사항: 12/15 결근(직원 B), 12/14 +90(직원 A) → week noteCount 반영, payroll 직원별 changeMinutes·totalMinutes·pay 가 calculateLabor 기준 기대값(손 계산), monthLaborCost = payroll.total.pay
4. 12월 중 퇴사(endedOn 12/16) 직원: payroll 포함, 12/17 이후 week 카드에서 빠짐. 11월 퇴사 직원은 payroll 에 없음
5. days/2026-12-15 → workers 에 결근 직원 isAbsent true, shifts 시작 순, notes 1건(minutes −420)
6. 다른 매장 데이터 섞이지 않음

web (Playwright, 실제 오늘 기준)
7. 상단 "스케줄표" → `/schedule`, "대시보드" 탭 강조, 카드 3개 제목·설명, "이번 주 근무 · …"
8. 직원·근무 API 생성 → 오늘 요일 카드에 "· 오늘"·이름·"근무 N명", 급여 표 줄·합계 줄·안내 문구
9. 특이사항 API 생성 → 요일 카드 "특이사항 1건", 표 "추가·변경" 값
10. 요일 카드 클릭 → "{M}월 {D}일 ({요일}) 스케줄" 모달, 근무 줄, 결근 줄 취소선(CSS line-through), 특이사항 줄
11. "+ 특이사항 작성" → MOD-SCH-04 날짜 그날로 채움 → 저장 → 모달 특이사항 수·대시보드 갱신
12. "정시 스케줄표" 링크 → `/schedule/weekly`
13. 캡처: SCH-01, MOD-SCH-08

## 실행할 명령
- `pnpm --filter api test`, `pnpm --filter api test:e2e`, 그다음 `pnpm --filter web test:e2e` (동시 금지)
- 회귀: `pnpm lint && pnpm build && pnpm test`

## 금지 사항
- `.env*` 읽기, 의존성 추가, 스키마 변경
- 화면에서 금액·시간·인원 계산 금지

## 미확인 사항
- "근무 없음", "등록된 직원이 없어요.", "이 날은 근무가 없어요." 문구: 문서에 없음, 관리자 결정
- 요일 카드 근무자에 결근 직원 포함: SCH-01·MOD-SCH-08 이미지(결근 있는 날도 "근무 2명") 기준
