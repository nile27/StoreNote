# 작업 명세: 직원 추가·수정·삭제

관리자가 작성해 tester, implementer, reviewer 에게 동일하게 전달.

## 관련 ID
- 요구사항: REQ-SCH-01-01, REQ-SCH-01-02, REQ-SCH-01-03
- 화면: MOD-SCH-03, MOD-SCH-05, SCH-02 의 "직원별 주간 근무 · 시급" 카드 (4번 요소)

## 목표
사장님이 정시 스케줄표 탭에서 직원(이름, 시급)을 추가·수정·삭제. 삭제는 기록을 지우지 않고 `endedOn` 만 채움.

## 배경
- Staff 테이블은 초기 스키마에 있음 (`name`, `hourlyWage`, `endedOn`, `version`)
- 매장 안 경로 `/stores/:storeId/schedule` 은 2-3 에서 빈 본문 (`apps/web/src/routes.tsx`)
- 매장 소유 가드 `StoreOwnerGuard`, 입력 검사 방식(`packages/shared/src/validation`)은 2-3 에서 마련

## 설계 결정
- API (`/api/stores/:storeId/staff`, SessionGuard + StoreOwnerGuard)
  - `GET …/staff` → `StaffItem[]` = `{ id, name, hourlyWage, version }`. `endedOn` 이 채워진 직원 제외 (삭제 즉시 목록에서 빠짐, 사용자 결정). 만든 순서
  - `POST …/staff` 본문 `{ name, hourlyWage }` → 201 `StaffItem` (version 1)
  - `PATCH …/staff/:staffId` 본문 `{ name, hourlyWage, version }` → 200 `StaffItem` (version +1). version 불일치 → 409 `{ code: "CONFLICT", message: "다른 곳에서 먼저 바뀌었어요. 최신 내용으로 다시 불러왔어요." }`
  - `DELETE …/staff/:staffId` → 204, `endedOn = 오늘(Asia/Seoul)`. 행·근무 기록은 남김
  - 다른 매장 직원, 없는 직원, 이미 삭제(endedOn 있음)한 직원 → 404 NOT_FOUND
  - 수정·삭제는 `updateMany` (where id + storeId + endedOn null [+ version]) 로 한 번에. 0건이면 존재 확인 후 404 또는 409
- 오늘 근무 집계 기준 통일: 2-3 `StoresService` 의 `todayStaffCount` 를 `endedOn` 이 없거나 **오늘 이후 또는 오늘**(`gte`)인 직원으로 수정 (REQ-SCH-01-03 "오늘까지의 기록은 남는다")
- 입력 검사 `validateStaffInput(input: unknown): ValidationResult<{ name: string; hourlyWage: number }>` (`packages/shared/src/validation/staff.ts`)
  - name: 앞뒤 공백 제거 후 1~30자. 비면 "직원 이름을 입력해 주세요.", 넘으면 "직원 이름은 30자까지 입력할 수 있어요."
  - hourlyWage: 정수 1~1,000,000. 없음·숫자 아님 → "시급을 입력해 주세요.", 범위 밖·정수 아님 → "시급은 1원에서 1,000,000원 사이로 입력해 주세요." (사용자 결정)
  - PATCH 의 `version` 은 controller 에서 정수 확인, 아니면 400
- 타입 `packages/shared/src/types/staff.ts`: `StaffItem`, `StaffInput`, `StaffUpdateInput`

## 화면
- 라우트: `/stores/:storeId/schedule` 은 `SchedulePage` (제목 "스케줄표" + 탭 "대시보드"·"정시 스케줄표"·"특이사항", 탭은 링크, 지금 탭 강조). 대시보드(4-3) 전까지 `/schedule` 은 `/schedule/weekly` 로 이동. 특이사항 탭(`/schedule/notes`)은 빈 본문
- `/schedule/weekly` (SCH-02 일부): 흰 카드 제목 "직원별 주간 근무 · 시급", 오른쪽 파란 글자 버튼 "직원 추가". 줄마다 이름(굵게), "시급 10,500원", 오른쪽 "수정" 버튼. 주 N시간·주급·주 합계, 인원 표, 빈 상태(SCH-05)는 3-3
- MOD-SCH-03: 제목 "직원 추가", 닫기 X, 라벨 "직원 이름"·"시급 (원)", 버튼 "취소"·"저장". 시급 칸은 숫자만, 입력하면 천 단위 쉼표 표시 ("10,500"). `validateStaffInput` 실패면 저장 잠금
- MOD-SCH-05: 제목 "직원 수정", 지금 값 채움, 왼쪽 아래 빨간 글자 "삭제"(확인창 없음, 누르면 바로 삭제 후 닫힘), "취소"·"저장"
- 저장 409 → 모달에 서버 message 표시, 직원 목록 다시 불러오기
- 쿼리 키 `['stores', storeId, 'staff']`. 추가·수정·삭제 성공 시 invalidate, 삭제는 `['stores']` 도 (오늘 근무 수)
- 모달 틀은 공통 `Modal` 재사용

## 수정 범위
- tester: `apps/api/test/staff.e2e-spec.ts`, `apps/api/test/stores.e2e-spec.ts`(오늘 퇴사 직원 집계 케이스 추가), `packages/shared/src/validation/staff.test.ts`, `apps/web/e2e/staff.spec.ts`
- implementer: `apps/api/src/modules/staff/`, `apps/api/src/modules/stores/stores.service.ts`(gte), `apps/api/src/app.module.ts`, `packages/shared/src/`, `apps/web/src/` (pages/schedule, api, hooks, routes)

## 성공 기준
api (Vitest e2e, 실제 DB, 사장님 2명 직접 생성)
1. 로그인 안 함 → staff API 전부 401. 남의 매장 storeId → 404
2. `POST` `{ name: " 김민지 ", hourlyWage: 10500 }` → 201, 이름 공백 제거, version 1
3. `POST` 이름 빈 값·31자, 시급 없음·0·1000001·10.5·"10500"(문자열) → 각각 400 VALIDATION_FAILED, 생성 0
4. `GET` → 내 매장 직원만, 만든 순서, `endedOn` 있는 직원 제외
5. `PATCH` 맞는 version → 200, 값 변경, version 2. 옛 version → 409 CONFLICT, 값 변경 없음. 다른 매장 직원·없는 id → 404
6. `DELETE` → 204, DB 행 남고 `endedOn` = 오늘(Asia/Seoul, 시간 고정). 이후 GET 목록에서 빠짐. 같은 직원 다시 DELETE·PATCH → 404. 다른 매장 직원 → 404, 변경 없음
7. stores 집계: `endedOn` = 오늘인 직원은 오늘 근무 수에 포함, 어제면 제외

shared (단위)
8. `validateStaffInput`: 정상, 공백 제거, 이름 빈 값·30/31자 경계, 시급 1·1000000 통과, 0·1000001·10.5·문자열·없음 실패와 각 메시지

web (Playwright, `loginAsTestOwner`, 시작 전 api 로 매장 정리 후 매장 하나 생성)
9. 메뉴 "스케줄표" → `/schedule/weekly`, 제목 "스케줄표", 탭 3개, "정시 스케줄표" 강조
10. "직원 추가" → 모달, 이름·시급 비면 저장 잠금, "김민지"·10500 입력 시 시급 칸 "10,500" 표시, 저장 → 목록에 "김민지", "시급 10,500원"
11. "수정" → 지금 값 채워진 모달 → 시급 11000 저장 → "시급 11,000원"
12. "수정" → "삭제" → 확인창 없이 닫히고 목록에서 사라짐
13. 캡처: 직원 목록, 직원 추가 모달, 직원 수정 모달

## 실행할 명령
- `pnpm --filter @gagenote/shared build && pnpm --filter @gagenote/shared test`, `pnpm --filter api test:e2e`, `pnpm --filter web test:e2e`
- 회귀: `pnpm lint && pnpm build && pnpm test`

## 금지 사항
- `.env*` 읽기, 의존성 추가, 스키마 변경
- 직원 행 실제 삭제 금지 (`endedOn` 만)
- api e2e 와 web e2e 동시 실행 금지 (같은 DB)

## 전후 결과
- 측정: staff e2e, stores e2e, validation 단위, web e2e 통과 수
- 기대: red 에서 새 테스트 전부 실패(집계 7 은 오늘 퇴사 케이스 실패) → green 에서 전부 통과

## 미확인 사항
- 409 응답의 "현재 값" (docs/06): 응답에 넣지 않고 화면이 목록을 다시 불러오는 방식으로 대신 (docs/07 기준)
