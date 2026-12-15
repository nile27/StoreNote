# 작업 명세: 재고 필터·검색·페이지

관리자가 작성해 tester, implementer, reviewer 에게 동일하게 전달.

## 관련 ID
- 요구사항: REQ-INV-03-05 (+ 5-2 리뷰 선택 의견 정리)
- 화면: INV-02 (INV-01 과 같은 페이지의 상태)

## 목표
품목이 한 페이지(10개)를 넘으면 표 위에 필터(전체 N / 구매 필요 N)와 이름 검색, 표 아래에 페이지 번호를 보여 주고, 서버가 걸러서 한 페이지씩 돌려줌.

## 배경
- 5-1 `GET …/items` 는 숨기지 않은 품목 전체 배열 (`apps/api/src/modules/inventory/items.service.ts` list)
- 구매 필요 판정 `currentQty < baseQty` 가 `toRow` 와 `purchaseList`(서비스 filter) 두 곳에 있음 (5-2 리뷰)
- 5-2 리뷰 선택 의견: 복사 실패 시 "복사했어요"와 실패 문구 동시 표시, 결과 문구에 스크린리더 알림 없음, shared `types/item.ts` 주석 순서
- 크롬 확인: 수정 줄·새 줄이 열리면 입력칸 때문에 표 칸 너비가 바뀜

## 설계 결정
- 사용자 결정 (2026-12-14)
  - 한 페이지 10개
  - 필터·검색·페이지는 품목이 한 페이지를 넘을 때만 표시 (검색어나 구매 필요 필터가 걸려 있으면 결과가 적어도 계속 표시)
  - 검색은 입력 후 0.3초 뒤 자동, 이름 부분 일치, 영문 대소문자 무시, 검색어·필터가 바뀌면 1페이지
- 관리자 결정 (사용자 부재, 2026-12-15 확인 필요)
  - 필터 개수(전체 N / 구매 필요 N)와 제목 옆 "전체 N개"는 검색어와 상관없이 매장 전체 기준
  - 결과 없음 문구 "조건에 맞는 품목이 없어요." (문서에 없음)
  - 수정 줄·새 줄이 열려 있으면 필터·검색·페이지도 잠금 (한 번에 한 줄 규칙, 다른 페이지로 가면 열린 줄이 사라짐)
  - 품목 추가 저장 후 필터 "전체", 검색어 비움, 마지막 페이지로 이동 (새 품목이 맨 뒤라 바로 보임)
  - 페이지 번호는 전부 나열 (매장 품목 수가 많지 않음, 추정)
- API `GET /api/stores/:storeId/items?filter=all|need&q=&page=` (응답 모양 변경)
  - → `ItemPage` = `{ items: ItemRow[], page, pageSize: 10, total, counts: { all, need } }`
    - `total`: 필터·검색 적용 후 개수 (페이지 수 = ceil(total / 10), 최소 1)
    - `counts.all`, `counts.need`: 숨기지 않은 품목 전체 기준 (검색어 무관)
    - `page` 가 마지막 페이지보다 크면 마지막 페이지로 맞춰 그 페이지와 실제 page 반환
  - 기본값 filter=all, q="", page=1. filter 가 all·need 가 아니거나 page 가 1 이상 정수가 아니면 400
  - q: 앞뒤 공백 제거, 이름 부분 일치 대소문자 무시 (Prisma `contains` + `mode: 'insensitive'`)
  - 정렬은 createdAt 오름차순 그대로
- 구매 필요 판정 한 곳: DB 조건 `currentQty < baseQty` 를 Prisma 필드 참조(`{ currentQty: { lt: prisma.item.fields.baseQty } }`)로 만들어 need 필터, counts.need, purchase-list 가 함께 사용. `toRow` 의 needsPurchase 도 같은 모듈의 함수 하나로
- 타입 `ItemPage` 는 `packages/shared/src/types/item.ts`, 주석 순서 정리 (ItemRow 위에 ItemRow 설명)

## 화면
- 상태 `filter`, `q`(입력값과 0.3초 뒤 반영값), `page`. 쿼리 키 `['stores', storeId, 'items', { filter, q, page }]` (구매 필요 목록 키와 같은 접두 → 기존 invalidate 유지). 페이지 이동 중 이전 데이터 유지(placeholderData)로 표가 깜빡이지 않게
- 표시 조건: `counts.all > 10` 또는 q 있음 또는 filter=need
- 표 위 왼쪽: 필터 버튼 둘 "전체 {counts.all}", "구매 필요 {counts.need}" (선택된 쪽 파란 테두리·연파랑 배경, `aria-pressed`)
- 표 위 오른쪽: 검색 입력 (돋보기 아이콘, placeholder "품목 이름으로 찾기", `aria-label` "품목 이름으로 찾기")
- 표 아래 가운데: 페이지 번호 버튼 (페이지 2개 이상일 때만). 현재 페이지 파란 배경·흰 글자 `aria-current="page"`, 버튼 이름은 번호 그대로
- 결과 0개(필터·검색 때문): 표 머리는 두고 본문에 "조건에 맞는 품목이 없어요."
- 빈 상태(INV-03)는 counts.all = 0 일 때만
- 수정 줄·새 줄이 열려 있으면 필터·검색·페이지 버튼 disabled
- 품목 추가 저장 성공 → filter all, q 비움, page 를 마지막 페이지로 (서버 맞춤 이용 가능)
- 409 후 최신 목록 다시 불러오기(5-1)는 지금 쿼리 키 기준으로
- 표 칸 너비 고정 (`table-fixed` + 칸별 너비) → 수정 줄이 열려도 칸이 움직이지 않음
- 5-2 정리: 복사 실패 시 "복사했어요" 해제, 결과 문구(복사했어요·복사하지 못했어요)에 `role="status"`

## 수정 범위
- tester: `apps/api/test/items.e2e-spec.ts`(GET 응답 모양 변경 반영 + 필터·검색·페이지), `apps/api/test/purchase-list.e2e-spec.ts`(필요 시), `apps/web/e2e/inventory.spec.ts`(기존 테스트가 새 응답에서도 통과하는지), `apps/web/e2e/inventory-page.spec.ts`(새)
- implementer: `apps/api/src/modules/inventory/`, `packages/shared/src/` (types/item.ts, index.ts), `apps/web/src/` (pages/inventory, api/items.api.ts, hooks/useItems.ts)

## 성공 기준
api e2e (실제 DB)
1. 품목 12개(구매 필요 5개) → `GET` 기본: items 10개(만든 순서 1~10), page 1, pageSize 10, total 12, counts { all 12, need 5 }
2. `page=2` → 2개(11~12). `page=9` → page 2 로 맞춰 2개
3. `filter=need` → 구매 필요 5개만, total 5, counts 는 그대로 12·5
4. `q=파` → 이름에 "파" 포함만, 대소문자: "Kimchi" 품목을 `q=kim` 으로 찾음. 앞뒤 공백 무시
5. `filter=need&q=…` 함께 적용
6. 숨긴 품목·남의 매장 품목은 목록·counts 에서 제외
7. 400: `filter=x`, `page=0`, `page=-1`, `page=1.5`, `page=abc`
8. 품목 0개 → items [], total 0, page 1, counts 0·0
9. 기존 5-1 GET 검사는 `body.items` 기준으로 그대로 통과, purchase-list 결과 변화 없음

web (Playwright)
10. 품목 10개 → 필터·검색·페이지 없음. 11개 → 필터 "전체 11"·"구매 필요 N", 검색, 페이지 "1"·"2"
11. "2" → 11번째 품목만, "2" 에 aria-current="page"
12. "구매 필요" → 구매 필요 품목만, aria-pressed, 1페이지로
13. 검색 "파" 입력 → 0.3초 뒤 맞는 품목만, 1페이지로. 결과 없는 검색어 → "조건에 맞는 품목이 없어요."
14. 수정 줄이 열려 있으면 필터·검색·페이지 disabled
15. 2페이지에서 품목 추가 저장 → 필터 전체·검색 비움·마지막 페이지에 새 품목
16. 수정 줄이 열려도 표 머리 칸의 x 위치가 그대로 (열기 전후 boundingBox 비교, 1px 이내)
17. 복사 실패(clipboard 권한 없음 또는 writeText 거부) → "복사하지 못했어요." 만 보이고 "복사했어요" 없음, role="status"
18. 캡처: INV-02 (15개, 구매 필요 12개, 1페이지)

## 실행할 명령
- `pnpm --filter @gagenote/shared build`, `pnpm --filter api test:e2e`, 그다음 `pnpm --filter web test:e2e` (동시 실행 금지)
- 회귀: `pnpm lint && pnpm build && pnpm test`

## 금지 사항
- `.env*` 읽기, 의존성 추가, 스키마 변경
- 화면에서 구매 필요 판정·개수 계산 금지 (서버 counts·total 사용, 페이지 수 계산과 표시 조건만)
- **커밋 금지 (사용자 부재, 내일 일괄 커밋)**

## 미확인 사항
- 위 "관리자 결정" 5개는 사용자 확인 전
- Prisma 필드 참조가 6.19.3 에서 `lt` 에 쓸 수 있는지 구현 시 확인 (추정 가능). 안 되면 `$queryRaw` 대신 보고
