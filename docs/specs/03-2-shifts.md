# 작업 명세: 근무 추가·수정·삭제, 같은 직원 시간 겹침 409

관리자가 작성해 tester, implementer, reviewer 에게 동일하게 전달.

## 관련 ID
- 요구사항: REQ-SCH-01-04, REQ-SCH-01-05, REQ-SCH-01-09
- 화면: MOD-SCH-01, MOD-SCH-02(CMP-02 날짜 고르기), MOD-SCH-06, SCH-03 오른쪽 "직원"·"<이름> 근무" 목록

## 목표
사장님이 직원의 매주 반복 근무(요일, 시작·종료 30분 단위, 적용 시작일)를 추가·수정·삭제. 지난 기록은 바뀌지 않고, 같은 직원의 시간이 겹치면 서버가 409.

## 배경
- Shift 테이블은 초기 스키마에 있음 (`weekday` 0=일~6=토, `startMinute`, `endMinute`, `effectiveFrom`, `effectiveTo`, `version`)
- 직원 API·정시 스케줄표 탭(`/schedule/weekly`)은 3-1 에서 마련
- 오늘(Asia/Seoul)은 `apps/api/src/common/today.ts` 의 `todayInSeoul()`

## 설계 결정
- **적용 기간 규칙:** 근무 한 줄은 `effectiveFrom ≤ 날짜 < effectiveTo`(effectiveTo 없으면 계속)인 날 적용. 2-3 오늘 근무 집계와 같은 기준
- **적용 시작일은 오늘 이후만** (사용자 결정). 추가·수정 모두 `effectiveFrom ≥ 오늘`, 아니면 400
- API (`/api/stores/:storeId/shifts`, SessionGuard + StoreOwnerGuard)
  - `GET …/shifts` → `ShiftItem[]` = `{ id, staffId, weekday, startMinute, endMinute, effectiveFrom: "YYYY-MM-DD", version }`. 지금 줄(`effectiveTo` 없음)만, 삭제(endedOn)된 직원 근무 제외. 정렬: staffId 무관 weekday(월~일 순) → startMinute. (3-3 의 `?weekStart=` 집계와 별개)
  - `POST …/shifts` 본문 `{ staffId, weekdays: number[], startMinute, endMinute, effectiveFrom }` → 201 `ShiftItem[]` (요일마다 한 줄, 트랜잭션)
  - `PATCH …/shifts/:shiftId` 본문 `{ staffId, weekday, startMinute, endMinute, effectiveFrom, version }` → 200 새 `ShiftItem`. 트랜잭션으로 기존 줄 `effectiveTo = max(effectiveFrom 새 값, 기존 effectiveFrom)` + 새 줄 생성 (기존 줄 내용은 그대로). version 불일치 → 409 CONFLICT "다른 곳에서 먼저 바뀌었어요. 최신 내용으로 다시 불러왔어요."
  - `DELETE …/shifts/:shiftId` → 204. `effectiveTo = max(오늘, 기존 effectiveFrom)` (오늘부터 빠짐, 시작 전 줄은 적용 기간 0일). 행은 남김
  - 다른 매장 근무, 없는 근무, 이미 닫힌 줄(effectiveTo 있음) → 404. staffId 가 다른 매장·삭제된 직원 → 404
  - 수정·삭제는 version·effectiveTo null 조건 `updateMany` 로 한 번에, 0건이면 404/409 구분 (3-1 과 같은 방식)
- **겹침 409** (사용자 결정): 같은 직원, 같은 요일, 시간 구간 `[start, end)` 가 겹치고(끝점 맞닿음은 허용: 10~15시와 15~18시 OK), 적용 기간이 겹침(새 줄은 `[effectiveFrom, ∞)`, 기존 줄은 `effectiveTo` 없음 또는 `effectiveTo > 새 effectiveFrom`). 수정 시 자기 자신(닫힐 기존 줄)은 제외. 409 CONFLICT "이 직원은 그 시간에 이미 근무가 있어요."
- 입력 검사 `validateShiftInput(input: unknown, today: string): ValidationResult<ShiftInput>` (`packages/shared/src/validation/shift.ts`, today 는 "YYYY-MM-DD")
  - staffId: 빈 문자열 아님 → 아니면 "직원을 골라 주세요."
  - weekdays: 0~6 정수 1개 이상, 중복 제거 → 아니면 "요일을 하나 이상 골라 주세요."
  - startMinute·endMinute: 0~1440 정수, 30의 배수 → 아니면 "시간은 30분 단위로 골라 주세요." / end ≤ start → "종료 시간은 시작 시간보다 늦어야 해요."
  - effectiveFrom: "YYYY-MM-DD" 실제 날짜 → 아니면 "적용 시작일을 골라 주세요." / today 보다 앞 → "적용 시작일은 오늘부터 고를 수 있어요."
  - PATCH 는 같은 함수에 `weekdays: [weekday]` 로 검사, weekday 는 1개만
- 타입 `packages/shared/src/types/shift.ts`: `ShiftItem`, `ShiftInput`, `ShiftUpdateInput`
- 밤을 넘기는 근무(종료 < 시작) 미지원

## 화면
- `/schedule/weekly` 에 위 카드 추가 (3-1 의 "직원별 주간 근무 · 시급" 카드 위)
  - 제목 "정시 스케줄표 · 매주 반복", 오른쪽 파란 글자 버튼 "근무 추가" → MOD-SCH-01
  - 왼쪽 시간대 인원 표 자리는 3-3 (지금은 비움)
  - 오른쪽 "직원" 라벨 + 직원 버튼 목록(이름). 누르면 선택(파란 테두리·`bg-primary-soft`), 다시 누르면 해제. "주 N시간" 은 3-3
  - 선택하면 아래 "<이름> 근무" 제목 + 오른쪽 "+ 근무 추가"(그 직원이 미리 골라진 MOD-SCH-01), 월~일 7줄. 줄마다 요일 + 그날 근무 시간들("11~14시 · 18~22시", 30분이면 "10:30~15시"). 근무 없는 요일은 "-". 시간 하나하나가 버튼 → MOD-SCH-06
- MOD-SCH-01 "근무 추가": 라벨 "직원"(select, 지금 직원), "요일"(월~일 7개 토글 버튼, `aria-pressed`, 여러 개), "시작 (30분 단위)"·"종료 (30분 단위)"(select, 00:00~24:00 30분 간격, 기본 10:00·15:00), "적용 시작일"(누르면 CMP-02, 기본 오늘, 표시 "2026년 12월 14일 (월)"), "취소"·"저장". `validateShiftInput` 실패면 저장 잠금. 서버 409·400 message 는 모달 안에 표시
- MOD-SCH-06 "근무 수정": 고른 근무 값 채움(적용 시작일은 기존 값과 오늘 중 늦은 날), 요일은 하나만 선택(다른 요일 누르면 바뀜), 왼쪽 아래 빨간 "이 근무 삭제"(확인창 없음), "취소"·"저장". 409 version 불일치면 3-1 처럼 그때만 최신 version 반영
- CMP-02 공통 날짜 고르기 `components/common/DatePicker.tsx`: 칸 아래 펼침, 제목 "2026년 12월", 이전·다음 달 버튼(aria-label "이전 달"·"다음 달"), 요일 머리 월~일, 오늘 테두리, 고른 날 파란 채움, `minDate` 보다 앞 날짜 비활성, 아래 "선택" 버튼으로 확정
- 쿼리 키 `['stores', storeId, 'shifts']`. 근무 추가·수정·삭제 성공 시 invalidate + `['stores']`(오늘 근무 수). 직원 삭제(3-1) 성공 시에도 shifts invalidate

## 수정 범위
- tester: `apps/api/test/shifts.e2e-spec.ts`, `packages/shared/src/validation/shift.test.ts`, `apps/web/e2e/shifts.spec.ts`
- implementer: `apps/api/src/modules/shifts/`, `apps/api/src/app.module.ts`, `packages/shared/src/`, `apps/web/src/` (pages/schedule, components/common/DatePicker.tsx, api, hooks)

## 성공 기준
api (Vitest e2e, 실제 DB, 시간 고정 `toFake: ['Date']`, 사장님 2명)
1. 로그인 안 함 → 401. 남의 매장 → 404. 다른 매장·삭제된 직원 staffId 로 POST → 404, 생성 0
2. POST 월·수 10:00~15:00 오늘부터 → 201, 2줄(weekday 1, 3), version 1, effectiveFrom 오늘
3. POST 400: 요일 빈 배열, 15분(600→615), 종료 ≤ 시작, 1440 초과, 어제 날짜, 잘못된 날짜 → 각각 VALIDATION_FAILED, 생성 0
4. 겹침: 월 10~15시 있음 → 월 14~18시 409 CONFLICT "이 직원은 그 시간에 이미 근무가 있어요.", 생성 0. 월 15~18시(맞닿음) 201. 다른 직원 월 10~15시 201. 같은 직원 화 10~15시 201. 요일 [월, 화] 중 월만 겹쳐도 409, 둘 다 생성 0
5. GET → 지금 줄만(닫힌 줄 제외), 삭제된 직원 근무 제외, 내 매장만
6. PATCH 월 10~15시 → 월 12~16시, effectiveFrom 다음 주 월요일: 200, 기존 줄 effectiveTo = 그 날, 내용 그대로, 새 줄 생성(version 1). GET 에는 새 줄만. 옛 version → 409, 변경 없음. 수정 결과가 같은 직원 다른 근무와 겹치면 409 겹침 문구, 변경 없음(트랜잭션). 닫힌 줄 PATCH → 404
7. DELETE → 204, 행 남고 effectiveTo = 오늘, GET 에서 빠짐. 내일 시작 줄 DELETE → effectiveTo = 그 effectiveFrom. 다시 DELETE → 404. 남의 매장 근무 → 404
8. 2-3 오늘 근무 수: 오늘 요일 근무 DELETE 뒤 0 (오늘부터 빠짐)

shared (단위)
9. `validateShiftInput`: 정상, 요일 중복 제거, 각 실패 메시지, 0·1440 경계, today 당일 통과·전날 실패, "2026-02-30" 실패

web (Playwright, `loginAsTestOwner`, 매장 정리 후 매장·직원 2명 API 로 생성)
10. "근무 추가" → MOD-SCH-01, 직원 고르고 월·수 토글, 시작 17:00 종료 21:00, 적용 시작일 칸 → 달력 열림(어제 비활성), 날짜 고르고 "선택" → 칸에 "YYYY년 M월 D일 (요일)" → 저장 → 직원 버튼 누르면 "<이름> 근무" 의 월·수 줄에 "17~21시"
11. 같은 직원 월 18:00~20:00 추가 → 모달에 "이 직원은 그 시간에 이미 근무가 있어요." 표시, 모달 유지
12. "17~21시" 누르면 MOD-SCH-06(값 채움) → 종료 22:00 저장 → "17~22시". "이 근무 삭제" → 확인창 없이 닫히고 그 요일 "-"
13. 캡처: 근무 추가 모달, 날짜 고르기 열린 상태, 근무 수정 모달, 직원 선택 근무 목록

## 실행할 명령
- `pnpm --filter @gagenote/shared build && pnpm --filter @gagenote/shared test`, `pnpm --filter api test:e2e`, 그다음 `pnpm --filter web test:e2e` (동시 실행 금지)
- 회귀: `pnpm lint && pnpm build && pnpm test`

## 금지 사항
- `.env*` 읽기, 의존성 추가(날짜 라이브러리 포함), 스키마 변경
- Shift 행 실제 삭제·기존 줄 내용 수정 금지 (effectiveTo 만 채움)
- 화면에서 겹침·집계 계산으로 저장 판단 금지 (서버 409 가 기준, 화면은 입력 형식만 검사)

## 전후 결과
- 측정: shifts e2e, validation 단위, web e2e 통과 수
- 기대: red 에서 새 테스트 전부 실패 → green 에서 전부 통과, 기존 테스트 유지

## 미확인 사항
- 근무 없는 요일 표시 "-": 화면 이미지에 예시 없음, 관리자 결정
- 오류 문구(400·409): 문서에 없음, 관리자 작성 (decisions 기록)
