# 작업 명세: 인건비 계산 (서버 함수 + 단위 테스트)

관리자가 작성해 tester, implementer, reviewer 에게 동일하게 전달.

## 관련 ID
- 요구사항: REQ-ATT-01-05, NFR-01
- 화면: 없음 (4-3 대시보드 SCH-01 의 "이번 달 예상 인건비", "이번 달 근무 시간", "직원별 급여" 표가 이 함수를 씀)

## 목표
기간(예: 이번 달 1일~말일) 동안 직원별 근무일, 근무표 시간, 추가·변경 시간, 총 시간, 예상 급여와 합계를 계산하는 순수 함수와 단위 테스트. 화면·API 는 4-3.

## 배경
- 근무 적용 규칙: `scheduledMinutesOn(shifts, date)` (`apps/api/src/modules/work-changes/scheduled-minutes.ts`, 4-1)
- 특이사항: ± 기록은 minutesDelta, 결근은 그날 근무표 시간 전체 제외 (결근한 날은 다른 기록 없음, 4-1 규칙)
- 4단계 사용자 결정: 이번 달 예상 = 1일~말일 전체(지난 날 실제, 남은 날 근무표대로 — 미래 날짜 기록도 반영), 기간 중 퇴사 직원은 endedOn 날까지 포함
- 주휴·야간수당 제외 (CLAUDE.md 제외 범위)

## 설계 결정
- 함수 `calculateLabor(input): LaborResult` (`apps/api/src/modules/payroll/labor.ts`, DB 없음)
  - input
    ```
    {
      from: Date, to: Date,                 // UTC 자정, 둘 다 포함
      staff: { id, name, hourlyWage, endedOn: Date | null }[],   // 결과 순서 유지
      shifts: { staffId, weekday, startMinute, endMinute, effectiveFrom, effectiveTo }[],
      workChanges: { staffId, workDate: Date, minutesDelta, isAbsence }[]
    }
    ```
  - 날짜 d 마다 (from ≤ d ≤ to), 직원마다
    - endedOn 이 있고 d > endedOn 이면 건너뜀 (endedOn 당일은 포함)
    - scheduled = scheduledMinutesOn(그 직원 근무, d)
    - 결근 기록이 있으면 day = 0
    - 아니면 day = max(0, scheduled + 그날 ± 합)
    - change = day − scheduled (결근이면 −scheduled, 0 아래로 잘린 만큼은 change 에 반영)
  - 직원별 결과 `{ staffId, name, hourlyWage, workDays, scheduledMinutes, changeMinutes, totalMinutes, pay }`
    - workDays = day > 0 인 날 수
    - scheduledMinutes = scheduled 합, changeMinutes = change 합, totalMinutes = day 합 (= scheduled + change)
    - pay = floor(totalMinutes × 시급 / 60) (원 미만 버림, 3-3 과 같음)
  - 직원 제외: endedOn < from 인 직원은 결과에서 뺌 (기간 전에 퇴사)
  - 합계 `{ scheduledMinutes, changeMinutes, totalMinutes, pay }` = 직원별 합
  - 기간 밖 기록·근무는 무시
- 직원별 pay 는 총 시간으로 한 번 버림 (4-1 기록별 금액 합과 몇 원 다를 수 있음, 표시 목적이 달라 허용)
- 4-3 에서 쓸 기간 헬퍼 `monthRange(today: Date): { from, to }`, `weekRange(today: Date): { from, to }` (월~일) 도 같은 파일에 두고 테스트 (Asia/Seoul 오늘은 `todayInSeoul()` 이 이미 UTC 자정으로 줌)

## 수정 범위
- tester: `apps/api/src/modules/payroll/labor.spec.ts`
- implementer: `apps/api/src/modules/payroll/labor.ts` (필요하면 `scheduled-minutes.ts` 를 공용 위치로 옮기지 말고 import)

## 성공 기준 (단위 테스트)
1. 근무표만: 월·수 10~15시(5시간) 직원, 2026-12 한 달 → 월 4번(12/7,14,21,28)·수 5번(12/2,9,16,23,30) = 9일, 45시간, 시급 10,500 → 472,500원
2. ± 기록: 근무 있는 날 +90 → 그날 +1.5시간, change +90, 근무 없는 날 +120 → 근무일 1일 늘고 change +120
3. 감소가 근무보다 큼: 5시간 근무일에 −360 → day 0, change −300, 근무일에서 빠짐
4. 결근: 그날 5시간 → day 0, change −300, 근무일에서 빠짐
5. 퇴사: endedOn 12/16 → 12/16 까지 포함, 12/17 부터 제외. endedOn 11/30 → 결과에서 빠짐
6. 기간 밖: 11/30·1/1 의 기록과 근무 무시, effectiveFrom 12/15 시작 근무는 15일부터
7. 버림: 시급 10,333 × 30분 = 5,166. 합계 = 직원별 합
8. 근무 수정 이력: 12/1~12/14 줄(effectiveTo 12/15) 10~15시, 12/15~ 줄 10~12시 → 앞뒤 시간이 각각 반영
9. 여러 직원 순서 유지, 근무 없는 직원은 0일·0분·0원
10. `monthRange`: 2026-12-14 → 12/1~12/31, 2027-02-10 → 2/1~2/28, 2028-02-10 → 2/29 까지. `weekRange`: 2026-12-14(월) → 12/14~12/20, 2026-12-20(일) → 12/14~12/20

## 실행할 명령
- `pnpm --filter api test`
- 회귀: `pnpm lint && pnpm build && pnpm test`

## 금지 사항
- `.env*` 읽기, 의존성 추가(날짜 라이브러리 포함), 스키마 변경
- DB 접근 (순수 함수만)

## 미확인 사항
- 직원별 pay 버림 방식(총 시간 기준 한 번): 관리자 결정
- 하루 근무 0 아래로 내려가지 않음: 관리자 결정
