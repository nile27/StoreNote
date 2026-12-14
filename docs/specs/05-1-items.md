# 작업 명세: 품목 표, 줄 안 추가·수정, 삭제(숨김), 변화 기록, 월 사용량

관리자가 작성해 tester, implementer, reviewer 에게 동일하게 전달.

## 관련 ID
- 요구사항: REQ-INV-01-01, REQ-INV-01-02, REQ-INV-01-03, REQ-INV-01-04, REQ-INV-02-01, REQ-INV-03-01, REQ-CMN-01-01
- 화면: INV-01, INV-03, INV-04, MOD-INV-03

## 목표
사장님이 재고 화면 표에서 품목을 줄 안에서 추가·수정하고, 확인 모달을 거쳐 숨김. 남은 수량을 저장할 때마다 변화량 한 건 기록, 이번 달 줄어든 양 합을 사용량으로 표시. 상태(충분·구매 필요·사야 할 양)와 사용량은 서버 계산.

## 배경
- Item(`name`, `unit`, `baseQty`, `currentQty`, `hiddenAt`, `version`), StockLog(`itemId`, `delta`, `createdAt`)는 초기 스키마에 있음 (`apps/api/prisma/schema.prisma`). 스키마 변경 없음
- `/stores/:storeId/inventory` 자리는 비어 있음 (`apps/web/src/routes.tsx` `element: null`), `apps/api/src/modules/inventory/` 빈 폴더
- 공통 `ConfirmDeleteModal` (`apps/web/src/components/common/ConfirmDeleteModal.tsx`) 재사용
- 구매 필요 카드·전체 보기(5-2), 필터·검색·페이지(5-3)는 이번 범위 밖

## 설계 결정
- 사용자 결정 (2026-12-14)
  - 수량은 정수만 (스키마 Int 그대로)
  - 숨기지 않은 품목끼리 같은 이름(앞뒤 공백 제거 후 완전 일치) 추가·수정 409. 숨긴 품목 이름은 다시 사용 가능
- API (`/api/stores/:storeId/items`, SessionGuard + StoreOwnerGuard)
  - `ItemRow` = `{ id, name, unit, baseQty, currentQty, version, needsPurchase, needQty, monthUsage }`
    - `needsPurchase` = currentQty < baseQty
    - `needQty` = max(0, baseQty − currentQty)
    - `monthUsage` = 이번 달(Asia/Seoul) StockLog 중 delta < 0 인 것의 |delta| 합. 이번 달 = 서울 기준 1일 00:00 ≤ createdAt < 다음 달 1일 00:00
  - `GET …/items` → `ItemRow[]` (hiddenAt 없음만, createdAt 오름차순 → 새 품목이 맨 아래)
  - `POST …/items` 본문 `{ name, unit, baseQty, currentQty }` → 201 `ItemRow`. 생성은 StockLog 없음 (사용량은 감소만 세므로 영향 없음)
  - `PATCH …/items/:id` 본문 `{ name, unit, baseQty, currentQty, version }` → 200 `ItemRow`, version + 1
    - currentQty 가 바뀌면 같은 트랜잭션에서 StockLog 한 줄 (delta = 새 값 − 이전 값). 안 바뀌면 기록 없음
    - version 불일치 409 "다른 곳에서 먼저 바뀌었어요. 최신 내용으로 다시 불러왔어요." (기존 문구)
  - `DELETE …/items/:id` → 204, hiddenAt = 지금. StockLog 그대로
  - 409 이름 중복 "같은 이름의 품목이 있어요." (수정 시 자기 자신 제외)
  - 404: 다른 매장 품목, 없는 품목, 숨긴 품목 (PATCH·DELETE)
  - version 본문 형식 틀림 400 (staff 와 같은 처리)
- 입력 검사 `validateItemInput(input: unknown): ValidationResult<ItemInput>` (`packages/shared/src/validation/item.ts`)
  - name: 앞뒤 공백 제거, 빈 값 "품목 이름을 입력해 주세요.", 30자 초과 "품목 이름은 30자까지 입력할 수 있어요."
  - unit: 선택, 앞뒤 공백 제거, 없으면 "" 저장, 10자 초과 "단위는 10자까지 입력할 수 있어요."
  - baseQty: 0~1,000,000 정수 아니면 "기준 재고는 0에서 1,000,000 사이로 입력해 주세요."
  - currentQty: 0~1,000,000 정수 아니면 "남은 수량은 0에서 1,000,000 사이로 입력해 주세요."
- 이름 중복 검사는 트랜잭션 안에서 확인 → 쓰기. 동시 요청 두 건이 같은 이름으로 들어오는 경합은 허용 (영향 작음, 잠금 없음)
- 사용량 계산은 순수 함수로 분리해 단위 테스트 (예: `seoulMonthRange(now)`, `monthUsage(logs)` — `apps/api/src/modules/inventory/`)
- 타입 `packages/shared/src/types/item.ts`

## 화면
- INV-01 `/stores/:storeId/inventory`, 상단 메뉴 "재고" 강조
  - 제목 "재고"
  - 카드 제목 "품목별 남은 수량" + 회색 "전체 N개", 오른쪽 파란 글자 "품목 추가"
  - 표 머리 "품목 (단위)", "기준 재고", "남은 수량", "상태", "이번 달 사용량", "관리"
  - 보기 줄: 이름 굵게 + 회색 "(단위)" (단위가 비면 생략), 기준 재고, 남은 수량 굵게, 상태 배지(빨강 "구매 필요 · {needQty}{unit}" 또는 초록 "충분"), 사용량 "{monthUsage}{unit}", 파란 글자 "수정"
- 수정 줄 (INV-01 첫 줄)
  - 이름·단위 입력, 기준 재고 입력, 남은 수량 "−"·입력·"+" (aria-label "남은 수량 줄이기"·"남은 수량 늘리기", 1씩, 0 에서 "−" 잠금)
  - 상태·사용량은 저장된 서버 값 그대로 (입력 중 다시 계산하지 않음)
  - 관리: 빨간 글자 "삭제" → MOD-INV-03, "취소", 파란 "저장"
- 새 줄 (INV-04): "품목 추가" → 표 맨 아래 빈 줄. placeholder "품목 이름", "단위", 기준 재고·남은 수량 0. 상태·사용량 "-". 관리 "취소"·"저장"만
- 한 번에 한 줄 (REQ-CMN-01-01): 수정 줄·새 줄이 열려 있으면 다른 줄 "수정"과 "품목 추가" 잠금(disabled). 저장·취소 후 풀림
- 저장 잠금: `validateItemInput` 실패 시. 이름이 비면 이름 칸 빨간 테두리(`aria-invalid="true"`)
- 서버 400·409 message 는 그 줄 아래 빨간 글자. version 409 이면 최신 목록 다시 불러옴(줄은 열린 채, 3-1 방식)
- MOD-INV-03: 공통 ConfirmDeleteModal, 제목 "{이름}{을/를} 삭제할까요?" (마지막 글자 받침 있으면 "을", 없거나 한글 아니면 "를"), 문구 "재고 목록에서 빠져요. 지난 수량 기록은 남아요." 삭제 후 모달 닫히고 줄 사라짐
- INV-03 빈 상태 (숨기지 않은 품목 0개): 상자 아이콘, "등록된 재고 품목이 없어요" (INV-03 이미지, 마침표 없음), "자주 발주하는 품목의 이름, 단위, 기준 재고를 등록해 두세요.", 파란 버튼 "첫 품목 추가하기" → 표와 새 줄 표시
- 쿼리 키 `['stores', storeId, 'items']`. 성공 시 `['stores', storeId]` 접두 invalidate

## 수정 범위
- tester: `apps/api/test/items.e2e-spec.ts`, `apps/api/src/modules/inventory/*.spec.ts`, `packages/shared/src/validation/item.test.ts`, `apps/web/e2e/inventory.spec.ts`
- implementer: `apps/api/src/modules/inventory/`, `apps/api/src/app.module.ts`, `packages/shared/src/` (types/item.ts, validation/item.ts, index.ts), `apps/web/src/` (pages/inventory, api/items.api.ts, hooks/useItems.ts, routes.tsx)

## 성공 기준
api 단위
1. `seoulMonthRange`: 2026-12-31T15:30Z(서울 1월 1일) → 2027-01 범위, 2026-12-14T03:00Z → 2026-11-30T15:00Z ≤ x < 2026-12-31T15:00Z
2. `monthUsage`: delta [−3, +5, −2] → 5, 감소 없음 → 0

shared 단위
3. `validateItemInput`: 정상, 이름 공백만 실패, 31자 실패, 단위 없음 → "", 단위 11자 실패, 수량 −1·1.5·1,000,001 실패, 문자열 수량 실패

api e2e (실제 DB, 사장님 2명)
4. 401, 남의 매장 GET·POST·PATCH·DELETE 404
5. POST → 201, StockLog 0건. needsPurchase·needQty 계산(기준 20, 남은 9 → true·11 / 기준 10, 남은 12 → false·0 / 같으면 false)
6. 이름 중복: 같은 이름 POST 409, 앞뒤 공백만 다른 이름도 409, 다른 매장 같은 이름 201, 숨긴 품목 이름 201, 다른 품목 이름으로 PATCH 409, 자기 이름 그대로 PATCH 200
7. PATCH currentQty 12 → 9 → StockLog 1건 delta −3, monthUsage 3. 이름만 바꾸면 StockLog 증가 없음. +5 는 사용량에 안 들어감
8. 지난달 createdAt StockLog(DB 직접 삽입)는 monthUsage 에서 빠짐
9. PATCH 옛 version 409, 값 안 바뀜·StockLog 안 생김. 잘못된 입력 400
10. DELETE 204 → GET 에서 빠짐, DB 에 hiddenAt 있음·StockLog 남음. 다시 DELETE·PATCH 404
11. GET 순서: 만든 순서

web (Playwright)
12. 품목 0개 → 빈 상태 문구, "첫 품목 추가하기" → 새 줄
13. 새 줄: 이름 비면 저장 잠금·빨간 테두리, 입력 후 저장 → 보기 줄 "(단위)", 상태 배지, "전체 1개"
14. 새 줄·수정 줄이 열려 있으면 다른 "수정"·"품목 추가" disabled
15. "수정" → "−" 세 번 → 저장 → 남은 수량 반영, 사용량 "3{단위}", 상태 배지 바뀜
16. 같은 이름 저장 → 줄 아래 409 문구
17. 수정 줄 "삭제" → 모달 제목 "대파를 삭제할까요?" → "삭제" → 줄 사라짐. "취소"는 그대로
18. 캡처: INV-01(수정 줄), INV-03, INV-04, MOD-INV-03

## 실행할 명령
- `pnpm --filter @gagenote/shared build && pnpm --filter @gagenote/shared test`, `pnpm --filter api test`, `pnpm --filter api test:e2e`, 그다음 `pnpm --filter web test:e2e` (동시 실행 금지)
- 회귀: `pnpm lint && pnpm build && pnpm test`

## 금지 사항
- `.env*` 읽기, 의존성 추가, 스키마 변경
- 화면에서 상태·사야 할 양·사용량 계산 금지 (서버 값 표시만)
- 구매 필요 카드·필터·검색·페이지 구현 금지 (5-2, 5-3)

## 미확인 사항
- 길이·범위 제한(이름 30자, 단위 10자, 수량 1,000,000), 오류 문구, 을/를 처리: 문서에 없음, 관리자 결정
- 이름 중복 동시 요청 경합은 막지 않음 (관리자 결정)
