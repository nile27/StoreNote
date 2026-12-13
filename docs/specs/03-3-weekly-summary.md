# 작업 명세: 시간대 인원 표, 직원 하이라이트, 주 합계, 빈 상태

관리자가 작성해 tester, implementer, reviewer 에게 동일하게 전달.

## 관련 ID
- 요구사항: REQ-SCH-01-06, REQ-SCH-01-07, REQ-SCH-01-08
- 화면: SCH-02, SCH-03, SCH-05

## 목표
정시 스케줄표에 요일 × 시간대(10~21시) 인원 표, 직원 선택 시 그 직원 칸 강조, 직원별 주 N시간 · 주급과 주 합계 표시. 직원이 없으면 빈 상태 카드.

## 배경
- 근무 API(3-2) `GET …/shifts` 는 지금 줄(effectiveTo 없음) 목록, 화면 카드 `ShiftScheduleCard` 왼쪽 자리는 비어 있음
- 직원 카드 "직원별 주간 근무 · 시급"(3-1) 은 이름·시급만
- 계산(시간·주급·합계)은 서버 담당 (CLAUDE.md)

## 설계 결정
- **계산 기준은 지금 반복 근무표** (사용자 결정): effectiveTo 없는 근무 전부(앞으로 시작하는 줄 포함), 삭제된 직원(endedOn) 제외. 날짜별 실제 인건비는 4단계 대시보드
- API `GET /api/stores/:storeId/shifts/summary` (SessionGuard + StoreOwnerGuard) → 200
  ```
  {
    cells: number[7][12],                 // [월..일][10시..21시] 인원 수
    staff: [{ staffId, weeklyMinutes, weeklyPay, cells: boolean[7][12] }],  // 지금 직원 전부(근무 없으면 0), 직원 목록과 같은 순서(createdAt)
    totalMinutes, totalPay
  }
  ```
  - 시간 칸 h(10~21) 는 `[h*60, h*60+60)` 과 근무 `[start, end)` 가 겹치면 그 직원이 일하는 칸. 인원 = 그 칸에서 일하는 서로 다른 직원 수 (같은 직원 근무 두 줄이 한 칸에 걸쳐도 1명)
  - 10시 앞·22시 뒤 근무는 표에 없고 시간·주급에는 포함
  - weeklyMinutes = 근무 길이 합, weeklyPay = floor(weeklyMinutes × 시급 / 60) (원 미만 버림), total 은 직원별 합
  - 계산은 순수 함수 `summarizeWeek` 로 분리해 단위 테스트 (`apps/api/src/modules/shifts/weekly-summary.ts`, 테스트 `weekly-summary.spec.ts`)
  - docs/09 의 `GET …/shifts?weekStart=` 줄을 이 API 로 수정
- 시간 표시 "주 25시간", 30분 단위면 "주 7.5시간". 금액 `toLocaleString('ko-KR')` + "원"

## 화면 (SCH-02, SCH-03, SCH-05 이미지 기준)
- `ShiftScheduleCard` 왼쪽: 머리 줄 월~일, 왼쪽 열 "10시"~"21시", 칸마다 "N명". 크기는 직원 수와 무관하게 고정, 칸은 눌러도 반응 없음(버튼 아님)
  - 색: 0명 흰색(테두리), 1명 가장 옅은 파랑, 2명 중간, 3명 이상 진한 파랑 (기존 primary 계열 토큰)
  - 아래 범례 "시간대별 인원" 0명·1명·2명·3명 이상, 직원 선택 시 "선택한 직원 근무" 추가
  - 직원 선택 시: 그 직원 칸은 primary 채움 + 흰 글자, 나머지는 흐리게. 숫자는 그대로 전체 인원
  - 칸마다 `data-count`(인원), 선택 시 강조 칸에 `data-highlight="true"` (테스트용)
- 오른쪽 직원 버튼: 이름 + 오른쪽 "주 N시간" (이미지처럼 세로 목록 카드). 버튼 접근 이름이 이름만이 아니게 됨 → 3-2 테스트 셀렉터와 맞는지 tester 가 확인
- 직원 카드 줄: 이름, "시급 10,500원", "주 25시간 근무 · 주급 262,500원", 수정. 맨 아래 "주 합계" 줄 "75시간 · 주급 합계 808,500원" (금액 굵게)
- **빈 상태 SCH-05:** 직원 0명이면 두 카드 대신 카드 하나: 아이콘, "등록된 근무표가 없습니다", "먼저 직원과 시급을 추가한 뒤 요일별 근무 시간을 배정하세요.", 버튼 "첫 직원 추가하기" → MOD-SCH-03. 불러오는 중에는 빈 상태를 보이지 않음
- **3-1 에서 미룬 것:**
  - 직원 목록·요약을 못 불러오면 "잠시 후 다시 시도해 주세요." 표시
  - MOD-SCH-03/05 에서 입력이 있는데 검사에 걸리면 칸 아래 이유 문구(validateStaffInput 의 message) 표시. 빈 칸 상태에서는 표시 안 함
- 쿼리 키 `['stores', storeId, 'shifts', 'summary']`. 근무·직원 변경 시 기존 invalidate(`['stores']` 접두)로 갱신

## 수정 범위
- tester: `apps/api/test/shifts-summary.e2e-spec.ts`, `apps/api/src/modules/shifts/weekly-summary.spec.ts`, `apps/web/e2e/weekly-summary.spec.ts`, 기존 e2e 셀렉터 조정 필요 시 `apps/web/e2e/{staff,shifts}.spec.ts`
- implementer: `apps/api/src/modules/shifts/`, `packages/shared/src/types/shift.ts`·`index.ts`, `apps/web/src/` (pages/schedule, api, hooks)

## 성공 기준
api 단위 (계산 함수)
1. 월 11~14시 한 줄 → cells[0] 11·12·13시 1, 나머지 0. 10:30~15시 → 10~14시 칸 포함. 9~11시 → 10시만, 22~23시 → 표 없음, 분은 포함
2. 같은 직원 월 10~12시와 11~13시(가정) → 11시 칸 1명. 두 직원 같은 칸 → 2명
3. 시급 10,500 × 25시간 = 262,500, 시급 10,333 × 30분 = 5,166 (버림), 합계 = 직원별 합

api e2e (실제 DB, 시간 고정)
4. 로그인 안 함 401, 남의 매장 404
5. 직원 2명·근무 여러 줄 → cells·staff·total 이 기대값. 근무 없는 직원은 0분·0원·전부 false
6. 지운 근무(effectiveTo), 삭제된 직원 근무 제외. 다음 주 시작 근무는 포함
7. 다른 매장 근무 섞이지 않음

web (Playwright)
8. 직원 0명 → "등록된 근무표가 없습니다" 카드, "첫 직원 추가하기" → 직원 추가 모달 → 저장하면 빈 상태 사라지고 두 카드 표시
9. 직원 2명·근무 API 생성 → 표 월 11시 칸 "2명" 등 인원 표시(`data-count`), 오른쪽 "주 N시간", 직원 카드 "주 N시간 근무 · 주급 N원", "주 합계" 줄
10. 직원 선택 → 그 직원 칸만 `data-highlight="true"`, 범례 "선택한 직원 근무" 표시, 다시 누르면 해제
11. 근무 추가 후 표·합계 갱신 (새로고침 없이)
12. 직원 수정 모달에서 시급 0 입력 → 이유 문구 표시, 저장 잠금
13. 캡처: 정시 스케줄표(SCH-02), 직원 선택(SCH-03), 빈 상태(SCH-05)

## 실행할 명령
- `pnpm --filter api test`, `pnpm --filter api test:e2e`, 그다음 `pnpm --filter web test:e2e` (동시 실행 금지)
- 회귀: `pnpm lint && pnpm build && pnpm test`

## 금지 사항
- `.env*` 읽기, 의존성 추가, 스키마 변경
- 화면에서 시간·주급·합계·인원 계산 금지 (서버 값 표시만)

## 전후 결과
- 측정: summary e2e·단위, web e2e 통과 수
- 기대: red 에서 새 테스트 실패 → green 에서 전부 통과, 기존 테스트 유지

## 미확인 사항
- 색 단계(1·2·3명 이상) 정확한 색 값: 이미지 근사, 기존 토큰 사용
- 오류 문구 "잠시 후 다시 시도해 주세요.": 기존 NETWORK_ERROR 문구 재사용, 관리자 결정
