# 작업 명세: 추가·변경 근무, 결근, 기록 목록

관리자가 작성해 tester, implementer, reviewer 에게 동일하게 전달.

## 관련 ID
- 요구사항: REQ-ATT-01-01, REQ-ATT-01-02, REQ-ATT-01-03, REQ-ATT-01-04
- 화면: SCH-04, MOD-SCH-04, MOD-SCH-07 (날짜는 CMP-02)

## 목표
사장님이 특정 날 특정 직원의 근무를 30분 단위로 늘리거나 줄이고(추가·변경), 결근으로 그날 근무를 모두 뺌. 이번 달 기록을 목록으로 보고 수정·삭제. 근무표(Shift)는 바뀌지 않음.

## 배경
- WorkChange 테이블은 초기 스키마에 있음 (`workDate`, `minutesDelta`, `isAbsence`, `memo`, `version`), 삭제는 실제 삭제 (ERD)
- 근무 적용 규칙(3-2): `effectiveFrom ≤ 날짜 < effectiveTo`, 요일 일치. 결근으로 빠지는 시간 = 그날 적용 근무 시간 합
- 스케줄표 탭 `/schedule/notes` 자리는 비어 있음 (3-1)
- 공통 날짜 고르기 `DatePicker`(3-2) 재사용, 이번엔 지난 날짜도 고름

## 설계 결정
- 사용자 결정 (2026-12-14)
  - 기록 날짜 제한 없음 (과거·미래 모두)
  - 결근은 하루 한 건. 같은 직원·같은 날에 결근이 있으면 다른 기록(결근·±) 추가·수정 409, ± 기록이 있는 날에 결근 추가·수정도 409 (양방향)
- API (`/api/stores/:storeId/work-changes`, SessionGuard + StoreOwnerGuard)
  - `GET …/work-changes?month=YYYY-MM` → `WorkChangeItem[]` (그 달 workDate, 정렬 workDate → createdAt). month 형식 틀리면 400. 퇴사 직원 기록도 포함
  - `WorkChangeItem` = `{ id, staffId, staffName, workDate: "YYYY-MM-DD", minutesDelta, isAbsence, memo: string | null, version, minutes, amount, staffWeeklyMinutes }`
    - `minutes`: ± 기록은 minutesDelta, 결근은 −(그날 적용 근무 분 합). 읽을 때마다 근무표로 계산
    - `amount`: 부호 × floor(|minutes| × 시급 / 60). 시급은 직원 현재 시급
    - `staffWeeklyMinutes`: 그 직원 지금 반복 근무표 주 분 (3-3 summarizeWeek 와 같은 기준)
  - `POST …/work-changes` 본문 `{ staffId, workDate, minutesDelta, memo? }` 또는 `{ staffId, workDate, isAbsence: true, memo? }` → 201 `WorkChangeItem`
  - `PATCH …/work-changes/:id` 본문 `{ staffId, workDate, minutesDelta?, isAbsence, memo?, version }` → 200. 결근 여부는 수정으로 바뀌지 않음 (본문 isAbsence 가 기존과 다르면 400)
  - `DELETE …/work-changes/:id` → 204 (실제 삭제, 결근이면 결근 취소)
  - 409
    - 결근 중복·혼합: "이 날은 이미 결근으로 기록돼 있어요." / 결근 추가 시 ± 기록 있음: "이 날은 이미 추가·변경 근무 기록이 있어요." (수정 시 자기 자신 제외)
    - version 불일치: "다른 곳에서 먼저 바뀌었어요. 최신 내용으로 다시 불러왔어요."
  - 404: 다른 매장 기록·없는 기록, staffId 가 다른 매장·삭제된 직원
  - 400: 결근인데 그날 적용 근무 없음 "이 날은 근무표에 근무가 없어요."
  - 검사는 트랜잭션 안에서 (중복 확인 → 생성·수정)
- 입력 검사 `validateWorkChangeInput(input: unknown): ValidationResult<WorkChangeInput>` (`packages/shared/src/validation/work-change.ts`)
  - staffId 빈 값 → "직원을 골라 주세요."
  - workDate "YYYY-MM-DD" 실제 날짜 → 아니면 "날짜를 골라 주세요."
  - isAbsence 아니면 minutesDelta: 0 아닌 30의 배수 정수, −1440~1440 → 아니면 "변경 시간은 30분 단위로 정해 주세요."
  - memo: 선택, 앞뒤 공백 제거 후 빈 값이면 null, 100자 이하 → 넘으면 "메모는 100자까지 쓸 수 있어요."
  - 결근이면 minutesDelta 는 0 으로 저장
- 그날 적용 근무 분 합은 순수 함수 `scheduledMinutesOn(shifts, date)` (`apps/api/src/modules/work-changes/` 또는 공용 위치, 4-2 인건비 계산이 재사용)
- 타입 `packages/shared/src/types/work-change.ts`

## 화면
- SCH-04 `/stores/:storeId/schedule/notes`
  - 카드 제목 "{M}월 추가 및 변경 근무 기록" (이번 달, Asia/Seoul), 오른쪽 파란 글자 "기록 추가" → MOD-SCH-04
  - 달 이동 없음 (이미지 기준, API 는 month 를 받음)
  - 줄: "12월 4일 (금)", 직원 이름, 배지(시간 추가 파랑·시간 감소 노랑·결근 빨강), 시간("+1.5시간"·"−1시간"·"−7시간", 배지 색), "· 메모" (없으면 생략), "(주 25시간 근무)", 오른쪽 금액("+15,750원"·"−77,000원", 검정 굵게), "수정" → MOD-SCH-07
  - 기록 없음: "이번 달 기록이 없어요." (관리자 문구)
  - 시간 표시: 60분 미만은 "+30분"·"−30분", 이상은 시간 단위 소수 한 자리("+1.5시간", "−7시간")
- MOD-SCH-04 "추가·변경 근무"
  - "날짜"(DatePicker, 제한 없음, 기본 오늘) · "직원"(select, 지금 직원, 기본 첫 직원)
  - 안내 상자: "김민지 · 주 25시간 근무 · 이 날만 바뀌고 근무표는 그대로예요" (주 시간은 3-3 요약 값)
  - "변경 시간 · 30분 단위": "−"·"+" 버튼(aria-label "30분 줄이기"·"30분 늘리기"), 가운데 현재 값("+1.5시간", 0 이면 "0시간"). 0 이면 저장 잠금
  - "메모" 입력 (선택)
  - 왼쪽 아래 빨간 "결근 · 이 날 근무 삭제": 확인창 없이 결근 기록 저장 후 닫힘
  - "취소"·"저장". 서버 400·409 message 는 모달 안에 표시
- MOD-SCH-07 "추가·변경 근무 수정": 값 채움, 왼쪽 아래 "기록 삭제"(확인창 없음). 결근 기록이면 변경 시간 칸 대신 "결근 · 이 날 근무 전체" 표시(−/+ 없음), 날짜·직원·메모만 수정. version 409 는 3-1 처럼 그때만 최신 version 반영
- 쿼리 키 `['stores', storeId, 'work-changes', month]`. 성공 시 `['stores', storeId]` 접두 invalidate (4-3 대시보드 반영)

## 수정 범위
- tester: `apps/api/test/work-changes.e2e-spec.ts`, `apps/api/src/modules/work-changes/*.spec.ts`, `packages/shared/src/validation/work-change.test.ts`, `apps/web/e2e/work-changes.spec.ts`
- implementer: `apps/api/src/modules/work-changes/`, `apps/api/src/app.module.ts`, `packages/shared/src/`, `apps/web/src/` (pages/schedule, api, hooks, routes.tsx)

## 성공 기준
api 단위
1. `scheduledMinutesOn`: 수요일 근무 두 줄(10~14, 18~22) → 그 수요일 480. 적용 시작 전 날 0, effectiveTo 날 0(그 전날은 포함), 다른 요일 0

shared 단위
2. `validateWorkChangeInput`: 정상 ±, 결근(minutesDelta 무시), 0·15·1470 실패, 날짜 "2026-02-30" 실패, 메모 공백만 → null, 101자 실패

api e2e (실제 DB, 시간 고정, 사장님 2명)
3. 401, 남의 매장 404, 다른 매장 직원·삭제된 직원 staffId POST 404
4. POST +90 → 201, minutes 90, amount = floor(90 × 시급 / 60), staffWeeklyMinutes 근무표 기준. 지난 날·미래 날 모두 201
5. 결근 POST: 그날 근무 7시간 → minutes −420, amount −(7 × 시급). 근무 없는 날 결근 400 "이 날은 근무표에 근무가 없어요."
6. 결근한 날 같은 직원 ± POST 409, 결근 다시 POST 409. ± 있는 날 결근 POST 409. 다른 직원은 201. 생성 0 확인
7. GET ?month= → 그 달만, 날짜 순, 퇴사 직원 기록 포함. month 형식 틀림 400
8. PATCH: 값 수정 200·version 2, 옛 version 409, 결근 여부 바꾸기 400, 결근 있는 날로 날짜 옮기기 409
9. DELETE 204 후 GET 에서 빠짐, 다시 DELETE 404, 남의 매장 기록 404. 결근 삭제 후 같은 날 ± POST 201 (결근 취소)

web (Playwright)
10. 특이사항 탭 → "{M}월 추가 및 변경 근무 기록", 기록 없음 문구
11. "기록 추가" → 직원 고르기, 안내 상자 "주 N시간 근무", "+" 세 번 → "+1.5시간", 메모 → 저장 → 줄에 배지 "시간 추가", "+1.5시간", 메모, 금액
12. "−" 로 0 이면 저장 잠금
13. 결근: 근무 있는 날 골라 "결근 · 이 날 근무 삭제" → 줄에 "결근", "−N시간". 같은 날 같은 직원 ± 저장 → 모달에 409 문구
14. "수정" → MOD-SCH-07 값 채움 → 메모 바꿔 저장 → 반영. "기록 삭제" → 줄 사라짐
15. 캡처: SCH-04 목록, MOD-SCH-04, MOD-SCH-07

## 실행할 명령
- `pnpm --filter @gagenote/shared build && pnpm --filter @gagenote/shared test`, `pnpm --filter api test`, `pnpm --filter api test:e2e`, 그다음 `pnpm --filter web test:e2e` (동시 실행 금지)
- 회귀: `pnpm lint && pnpm build && pnpm test`

## 금지 사항
- `.env*` 읽기, 의존성 추가, 스키마 변경
- 화면에서 시간·금액 계산 금지 (서버 minutes·amount 표시, 모달의 ± 값 조절과 표시 문자열만)

## 미확인 사항
- 기록 없음 문구, 409·400 문구, 메모 100자: 문서에 없음, 관리자 결정
- 시급 이력 없음: 금액은 현재 시급 기준 (시급을 바꾸면 지난 기록 금액도 바뀜, 추정 허용 범위)
