# 작업 명세: 구매 필요 카드, 전체 보기, 복사

관리자가 작성해 tester, implementer, reviewer 에게 동일하게 전달.

## 관련 ID
- 요구사항: REQ-INV-03-02, REQ-INV-03-03, REQ-INV-03-04
- 화면: INV-01, INV-02 (위쪽 카드), MOD-INV-02

## 목표
재고 화면 위쪽에 구매 필요 물품 이름 카드(10개까지 + "외 N개")를 보여 주고, "전체 보기" 모달에서 품목별 남은 수량·기준 재고·사야 할 양을 보고 복사.

## 배경
- 5-1 에서 품목 표와 서버 계산 `needsPurchase`(currentQty < baseQty), `needQty`(max(0, baseQty − currentQty)) 완료 (`apps/api/src/modules/inventory/items.service.ts`)
- 5-3 에서 품목 표에 필터·검색·페이지가 붙어 GET …/items 가 일부만 돌려주게 됨 → 카드·모달은 전체 구매 필요 목록이 따로 필요 (docs/09 `GET …/items/purchase-list`)

## 설계 결정
- 사용자 결정 (2026-12-14)
  - 복사 형식: 한 줄에 품목 하나 `{이름} {사야 할 양}{단위}`, 줄바꿈 `\n` 으로 연결 (예: "깍두기 14kg\n포장 용기 180개")
  - 복사 알림: 버튼 글자 "복사" → "복사했어요" 2초 뒤 원래대로. 실패 시 모달 안 빨간 글자 "복사하지 못했어요."
  - 구매 필요 0개면 카드 숨김
- API `GET /api/stores/:storeId/items/purchase-list` (SessionGuard + StoreOwnerGuard)
  - → `PurchaseItem[]` = `{ id, name, unit, currentQty, baseQty, needQty }`
  - 숨기지 않은 품목 중 currentQty < baseQty 만, createdAt 오름차순 (품목 표와 같은 순서)
  - needQty 는 서버 계산 (5-1 과 같은 식, 한 곳에서 재사용)
- 타입 `PurchaseItem` 은 `packages/shared/src/types/item.ts` 에 추가

## 화면
- INV-01 위쪽 카드 (품목 표 카드 위)
  - 제목 "구매 필요 물품" + 빨간 굵은 "{N}개", 오른쪽 파란 글자 "전체 보기" → MOD-INV-02
  - 이름 칩(연한 빨강 배경, 빨간 굵은 글자) 앞 10개, 11개 이상이면 마지막에 회색 "외 {N−10}개"
  - 구매 필요 0개 또는 품목 0개면 카드 없음
- MOD-INV-02 "구매 필요 물품 {N}개" (공통 Modal, 닫기 X)
  - 표 머리 "품목", "남은 수량", "기준 재고", "사야 할 양". 숫자 칸 오른쪽 정렬, 값에 단위 붙임("6kg"). 기준 재고 회색, 사야 할 양 빨간 굵게
  - 목록이 길면 표 부분만 세로 스크롤 (버튼은 항상 보임)
  - 아래 오른쪽 "복사"(복사 아이콘 + 글자, 흰 버튼) · "닫기"(파란 버튼)
  - 복사: `navigator.clipboard.writeText` 로 위 형식 문자열. 성공 시 버튼 글자 "복사했어요" 2초
- 쿼리 키 `['stores', storeId, 'items', 'purchase-list']` (5-1 의 `['stores', storeId]` 접두 invalidate 로 품목 저장·삭제 후 갱신)

## 수정 범위
- tester: `apps/api/test/purchase-list.e2e-spec.ts`, `apps/web/e2e/purchase-list.spec.ts`
- implementer: `apps/api/src/modules/inventory/`, `packages/shared/src/` (types/item.ts, index.ts), `apps/web/src/` (pages/inventory, api/items.api.ts, hooks/useItems.ts)

## 성공 기준
api e2e (실제 DB, 사장님 2명)
1. 401, 남의 매장 404
2. 품목 4개(기준 20·남은 9, 기준 10·남은 12, 기준 10·남은 10, 기준 5·남은 0) → 2개만, 만든 순서, needQty 11·5, 필드 `{ id, name, unit, currentQty, baseQty, needQty }`
3. 숨긴 품목 제외, 남의 매장 품목 제외
4. PATCH 로 남은 수량을 기준 이상으로 바꾸면 목록에서 빠짐
5. 구매 필요 없음 → `[]`

web (Playwright)
6. 구매 필요 2개 → 카드 "구매 필요 물품", "2개", 칩 이름 2개, "외" 없음
7. 구매 필요 12개 → 칩 10개 + "외 2개"
8. 구매 필요 0개(품목은 있음) → 카드 없음
9. "전체 보기" → 모달 제목 "구매 필요 물품 {N}개", 표 머리 4개, 줄 값("6kg", "20kg", "14kg")
10. "복사" → 클립보드 내용이 "이름 양단위" 줄바꿈 형식과 같음, 버튼 "복사했어요" → 2초 뒤 "복사" (시간 진행은 Playwright clock 또는 대기)
11. "닫기"·X·Esc → 모달 닫힘
12. 품목 표에서 남은 수량을 기준 이상으로 저장 → 카드 개수·칩 즉시 갱신
13. 캡처: INV-02 위쪽 카드(칩 10 + 외 2개), MOD-INV-02

## 실행할 명령
- `pnpm --filter @gagenote/shared build`, `pnpm --filter api test:e2e`, 그다음 `pnpm --filter web test:e2e` (동시 실행 금지)
- 회귀: `pnpm lint && pnpm build && pnpm test`

## 금지 사항
- `.env*` 읽기, 의존성 추가, 스키마 변경
- 화면에서 구매 필요 판정·사야 할 양 계산 금지 (서버 값 표시와 복사 문자열 조립만)
- 필터·검색·페이지 구현 금지 (5-3)

## 미확인 사항
- 칩 순서·모달 순서: 문서에 없음, 품목 표와 같은 만든 순서 (관리자 결정)
- 클립보드 권한 거부 환경(비보안 주소)은 실패 문구로 처리, 대체 복사 방식 없음
