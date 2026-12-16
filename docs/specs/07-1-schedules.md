# 작업 명세: 일정 추가·수정·삭제·완료, 반복

관리자가 작성해 tester, implementer, reviewer 에게 동일하게 전달.

## 관련 ID
- 요구사항: REQ-CAL-01-01, REQ-CAL-01-02, REQ-CAL-01-03, REQ-CAL-01-04, REQ-CAL-01-05
- 화면: CAL-01, CAL-02, MOD-CAL-01, MOD-CAL-02, MOD-CAL-03, CMP-02

## 목표
사장님이 일정 화면에서 이름·날짜·반복(한 번·매주·매월·매년)으로 일정을 추가·수정하고, 확인 모달을 거쳐 삭제하고, 회차마다 완료를 체크. 다가오는 일정은 오늘·이번 주·이후로 나눠 보여 주고, 위에 오늘 할 일·이번 주 개수 카드. 회차 계산·나누기·개수는 서버.

## 배경
- Schedule(`title`, `startDate`, `repeat` ONCE|WEEKLY|MONTHLY|YEARLY, `version`), ScheduleDone(`scheduleId`, `occurrenceDate`)은 초기 스키마에 있음. 스키마 변경 없음
- `/stores/:storeId/calendar` 자리는 비어 있음 (`apps/web/src/routes.tsx` `element: null`), `apps/api/src/modules/schedules/` 빈 폴더
- 공통 `Modal`, `ConfirmDeleteModal`, `DatePicker`(CMP-02), 을/를 함수 `pages/inventory/josa.ts`, 서버 `todayInSeoul`, 날짜 검사 `isRealDate` 재사용
- 홈 요약(7-2)은 범위 밖. 7-2 의 "다가오는 일정"이 이 API 를 다시 씀
- 알림(REQ-CAL-01-06)은 보류

## 설계 결정
- 회차 규칙 (순수 함수, 단위 테스트)
  - ONCE: startDate 하루. WEEKLY: startDate 부터 7일마다. MONTHLY: startDate 부터 매달 같은 날, 그 달에 그날이 없으면 말일 (6-2 고정비와 같음). YEARLY: 매년 같은 월·일, 2월 29일은 평년에 2월 28일
  - startDate 이전 회차는 없음
- 다가오는 일정 = 일정마다 "오늘 이후(오늘 포함) 첫 회차" 하나. 지난 한 번 일정은 안 나옴
  - 오늘 회차를 완료했어도 오늘은 그 줄을 완료 상태로 보여 줌 (다음 회차는 내일부터 보임)
  - 나누기: 오늘 = 오늘, 이번 주 = 내일~이번 주 일요일 (주는 월~일), 이후 = 그 뒤
  - 같은 묶음 안은 날짜 순, 같으면 만든 순
- 개수 카드: 오늘 할 일 = 오늘 회차 중 완료 안 한 것, 이번 주 = 오늘~일요일 회차 중 완료 안 한 것 (매주 일정은 그 주에 한 번)
- API (`/api/stores/:storeId/schedules`, SessionGuard + StoreOwnerGuard)
  - `GET` → `{ counts: { today, thisWeek }, today: ScheduleItem[], thisWeek: ScheduleItem[], later: ScheduleItem[], hasAny }`
    - `ScheduleItem` = `{ id, title, repeat, startDate, date (그 회차), done, version }`
    - `hasAny` = 일정이 하나라도 있는지 (빈 상태 CAL-02 판단. 지난 한 번 일정만 있어도 true)
  - `POST` `{ title, startDate, repeat }` → 201
  - `PATCH /:id` `{ title, startDate, repeat, version }` → 200, version + 1. 모든 회차에 적용 (완료 기록은 그대로)
  - `DELETE /:id` → 204, 실제 삭제 (완료 기록도 같이 삭제, 스키마 cascade)
  - `PUT /:id/done/:date` → 204 (이미 완료면 그대로 204). `:date` 가 그 일정의 회차가 아니면 400
  - `DELETE /:id/done/:date` → 204 (완료 아니어도 204)
  - version 불일치 409 (기존 문구), 다른 매장·없는 일정 404
- 입력 검사 `validateScheduleInput(input)` (`packages/shared/src/validation/schedule.ts`, 서버 400·화면 저장 잠금 공용)
  - title: 앞뒤 공백 제거, 빈 값 "일정 이름을 입력해 주세요.", 30자 초과 "일정 이름은 30자까지 입력할 수 있어요."
  - startDate: `isRealDate` 아니거나 연도가 2000~2099 밖이면 "날짜를 골라 주세요."
  - repeat: 네 값 외 "반복을 골라 주세요."
- 타입 `packages/shared/src/types/schedule.ts`

## 화면
- CAL-01 `/stores/:storeId/calendar`, 상단 메뉴 "일정" 강조
- 제목 "일정", 오른쪽 파란 버튼 "+ 일정 추가" → MOD-CAL-01
- 카드 2개: "오늘 할 일" "1개", "이번 주" "3개"
- 카드 "다가오는 일정": 소제목 "오늘", "이번 주", "이후" (비어 있는 묶음은 소제목도 숨김)
  - 줄: 체크박스(aria-label "{이름} 완료"), 이름 굵게, 아래 회색 반복 글자, 오른쪽 날짜, 파란 글자 "수정" → MOD-CAL-02
  - 반복 글자: "한 번", "매주 목요일", "매월 12일", "매년". 완료면 뒤에 " · 완료"
  - 날짜: 올해면 "12월 10일 (목)", 다른 해면 "2027년 1월 8일 (금)"
  - 완료 줄: 체크된 체크박스, 이름 회색·취소선, 줄 전체 흐리게
  - 체크박스 누르면 PUT·DELETE done 후 목록·개수 다시 받음
- CAL-02 빈 상태 (`hasAny` false): 달력 아이콘, "등록된 일정이 없어요", "서류 제출, 거래처 연락처럼 잊기 쉬운 일을 등록해 두세요.", 파란 버튼 "첫 일정 추가하기" → MOD-CAL-01
  - 일정은 있는데 다가오는 회차가 없으면(지난 한 번 일정만) 카드는 그대로, 목록 자리에 소제목 없이 비움
- MOD-CAL-01 "일정 추가" / MOD-CAL-02 "일정 수정" (같은 모달, 수정일 때만 왼쪽 아래 빨간 글자 "삭제")
  - "이름" 입력, "날짜" CMP-02 (공통 DatePicker), "반복" select (한 번·매주·매월·매년)
  - 추가 기본값: 날짜 오늘, 반복 한 번
  - 저장 잠금: 검사 실패 시. 서버 400·409 message 는 모달 안 빨간 글자. 409 면 목록 다시 받음
- MOD-CAL-03: 공통 ConfirmDeleteModal, 제목 "{이름}{을/를} 삭제할까요?"
  - 반복이면 "{매주|매월|매년} 반복되는 일정이라 앞으로의 일정이 모두 사라져요." (화면설계서 문구)
  - 한 번이면 "일정 목록에서 사라져요." (관리자 결정, 문서에 없음)
  - 취소 → 수정 모달로, 삭제 → 모달 모두 닫고 목록
- 쿼리 키 `['stores', storeId, 'schedules']`. 성공 시 `['stores', storeId]` 접두 invalidate (홈 반영 대비)

## 수정 범위
- tester: `apps/api/test/schedules.e2e-spec.ts`, `apps/api/src/modules/schedules/*.spec.ts`, `packages/shared/src/validation/schedule.test.ts`, `apps/web/e2e/schedules.spec.ts`
- implementer: `apps/api/src/modules/schedules/`, `apps/api/src/app.module.ts`, `packages/shared/src/` (types/schedule.ts, validation/schedule.ts, index.ts), `apps/web/src/` (pages/calendar, api/, hooks/, routes.tsx, lib/)

## 성공 기준
api 단위 (회차·나누기, today 주입)
1. 다음 회차: ONCE 오늘·내일·어제(없음), WEEKLY 목요일 시작 → 오늘(화) 기준 이번 주 목요일, MONTHLY 31일 시작 → 2027-02-28, YEARLY 2028-02-29 시작 → 2029-02-28
2. 나누기: 오늘·이번 주(일요일까지)·이후. 오늘이 일요일이면 이번 주 비어 있음
3. 개수: 완료한 오늘 회차는 오늘 할 일에서 빠짐, 이번 주는 오늘 포함 미완료
4. 오늘 회차를 완료한 매주 일정은 오늘 묶음에 done true 로 남음

shared 단위
5. 정상, 이름 공백만·31자 실패, 날짜 "2026-02-30" 실패, repeat "DAILY" 실패

api e2e (실제 DB, 사장님 2명)
6. 401, 남의 매장 GET·POST·PATCH·DELETE·PUT done 404
7. POST → GET 묶음·개수 (오늘 한 번, 내일 매주, 다음 달 매월, 지난 한 번은 안 나옴·hasAny true)
8. PUT done 오늘 → done true, 개수 줄어듦. 다시 PUT 204. DELETE done → 되돌림. 회차 아닌 날짜 400
9. PATCH → 반영, version + 1, 옛 version 409, 잘못된 입력 400
10. DELETE 204 → GET 에서 빠짐, 완료 기록도 DB 에서 없음. 다시 DELETE 404

web (Playwright)
11. 일정 0개 → CAL-02, "첫 일정 추가하기" → "일정 추가" 모달 (날짜 오늘, 반복 한 번)
12. 이름 비면 저장 잠금. 저장 → "오늘" 묶음에 줄, 개수 카드 "1개"
13. 매주 일정 추가 → 반복 글자 "매주 {요일}", 날짜 표시
14. 체크박스 → 이름 취소선·" · 완료", "오늘 할 일" 줄어듦. 다시 누르면 되돌림
15. "수정" → "일정 수정" 모달에 값 채워짐, 이름 바꿔 저장 → 반영
16. 수정 모달 "삭제" → MOD-CAL-03 (반복 문구 / 한 번 문구) → "취소" 수정 모달 그대로 → "삭제" → 줄 사라짐
17. 캡처: CAL-01, CAL-02, MOD-CAL-01, MOD-CAL-02, MOD-CAL-03

## 실행할 명령
- `pnpm --filter @gagenote/shared build && pnpm --filter @gagenote/shared test`, `pnpm --filter api test`, `pnpm --filter api test:e2e`, 그다음 `pnpm --filter web test:e2e` (동시 실행 금지. 에이전트 둘이 동시에 e2e 돌리지 않음)
- 회귀: `pnpm lint && pnpm build && pnpm test`

## 금지 사항
- `.env*` 읽기, 의존성 추가, 스키마 변경
- 화면에서 회차·묶음·개수 계산 금지 (서버 값 표시만)
- 홈 요약·알림 구현 금지

## 미확인 사항
- 다가오는 일정을 일정마다 다음 회차 하나로 보여 주기, 이번 주 = 내일~일요일, 개수 규칙: CAL-01 이미지 숫자(오늘 1개, 이번 주 3개)로 맞춘 관리자 해석
- 한 번 일정 삭제 문구 "일정 목록에서 사라져요.", 이름 30자, 검사 문구: 문서에 없음, 관리자 결정
- 반복 일정 수정은 모든 회차에 적용 (고정비처럼 "오늘부터만"으로 나누지 않음, 일정은 돈 기록이 아니라서)
