# 가게노트 프론트엔드 아키텍처 (Frontend Architecture)

- 위치: `apps/web` (React 19, Vite 8, TypeScript, React Router, Tailwind CSS 4, TanStack Query, zustand)
- 화면 기준: [04-Screen-Design.md](04-Screen-Design.md), 캡처 [screens/](screens/)

## 0. 원칙

- **화면은 보여 주기만:** 합계·인건비 등 계산값은 서버 응답 그대로 표시
- **프론트 검사는 UX 용:** 빈 이름 저장 막기, 한 번에 한 줄 수정. 최종 검증은 서버
- **화면 ID 1:1:** `pages/<기능>/` 은 캔버스 페이지 01~07 과 대응

## 1. 폴더 구조

```
apps/web/src/
├─ main.tsx  App.tsx  routes.tsx
├─ pages/        auth/ stores/ home/ schedule/ inventory/ finance/ calendar/
├─ components/
│  ├─ common/    TopNav(CMP-01), DatePicker(CMP-02), MonthPicker(CMP-03), ConfirmDeleteModal
│  └─ <feature>/ 한 기능 전용 조각
├─ api/          client.ts (fetch 래퍼) + <feature>.api.ts
├─ hooks/        공용 훅
└─ lib/          포맷·날짜 등 순수 함수
```

## 2. 라우팅 (React Router)

| 경로 | 화면 |
|---|---|
| `/` | AUTH-01 랜딩 |
| `/login` | AUTH-02, 실패 시 `?error=1` → AUTH-04 |
| `/logout` | AUTH-03 |
| `/stores` | STO-01~03 |
| `/stores/:storeId` | HOM-01 |
| `/stores/:storeId/schedule` | SCH-01~05 |
| `/stores/:storeId/inventory` | INV-01~04 |
| `/stores/:storeId/finance` | FIN-01~08 |
| `/stores/:storeId/calendar` | CAL-01, 02 |

로그인 필요 화면은 `/api/me` 401 시 `/login` 으로 이동.

## 3. 서버 호출

- 모든 호출은 `api/client.ts` 의 `request()` 경유. 쿠키 포함(`credentials: 'include'`)
- 오류는 `{ code, message }` 로 throw. 409 는 "다른 곳에서 바뀜" 안내 후 최신 값 다시 불러오기
- `request()` 는 `api/<feature>.api.ts` 의 함수에서만 호출. 화면은 api 함수를 직접 부르지 않고 TanStack Query 훅 경유
  - 조회: `useQuery`, 쿼리 키는 `['me']`, `['stores']`, `['stores', storeId, 'items']` 처럼 경로 순서
  - 저장·삭제: `useMutation`, 성공 시 관련 쿼리 `invalidateQueries`
  - 409 는 해당 쿼리 다시 불러오기

## 3-1. 상태 두는 곳

| 종류 | 두는 곳 | 예 |
|---|---|---|
| 서버 값 | TanStack Query 캐시 | 로그인 사장님(`/api/me`), 매장 목록, 품목 |
| 여러 화면이 함께 쓰는 화면 상태 | zustand (`hooks/use<Name>Store.ts`) | 열려 있는 모달, 선택한 직원 하이라이트 |
| 한 화면 안 상태 | `useState` | 수정 중인 줄 `editingRowId`, 입력 값 |

- 서버 값을 zustand 에 복사하지 않음

## 3-2. 입력 검사

- 검사 함수는 `packages/shared/src/validation`, 요청·응답 타입은 `packages/shared/src/types`
- 반환: `{ ok: true, value }` 또는 `{ ok: false, errors }`
- 화면: 같은 함수 결과로 저장 버튼 잠금·안내 문구 표시
- 서버: controller 에서 같은 함수 호출, 실패 시 400 `{ code: "VALIDATION_FAILED", message }`
- 검사 함수마다 단위 테스트 필수

## 3-3. 스타일

- Tailwind CSS 4. 토큰은 `src/index.css` 의 `@theme` (색 `bg-page`, `text-ink`, `bg-primary` 등, 글자 `text-title`·`text-body`·`text-caption`, 둥글기 `rounded-card`·`rounded-button`)
- 토큰 값은 `docs/screens` 이미지 측정값. 새 색이 필요하면 `@theme` 에 이름 붙여 추가, 화면 코드에 색 값 직접 쓰기 금지

## 3-4. 브라우저 e2e (Playwright)

- 위치: `apps/web/e2e/*.spec.ts`, 설정 `apps/web/playwright.config.ts`. 실행 `pnpm --filter web test:e2e`
- `webServer` 로 api·web 을 함께 띄워 실제 서버로 확인. 외부(Google 등)로 나가는 요청은 `page.route` 로 차단
- web 에서 DB 에 직접 접근하지 않음. 로그인 상태가 필요하면 `page.route` 로 `/api/me` 응답만 대신 (추후 테스트용 로그인 방법 정하면 교체)
- 화면 기준: 성공 기준의 문구·이동. 픽셀 비교는 하지 않음

## 4. 공통 패턴: 줄 안 수정 (REQ-CMN-01-01)

재고·고정비·일별 입력 공통.

- 상태: `editingRowId` 하나 (null 이면 보기 모드). 새 줄은 특별한 id
- 수정 중에는 다른 줄의 수정·삭제와 추가 버튼 잠금
- 이름이 비면 저장 버튼 잠금
- 저장 시 `version` 포함해서 PATCH
- 세 화면이 같은 패턴이지만 공용 컴포넌트화는 리팩터링 단계에서 (결정 기록 12/11)

## 5. 모달

- 추가와 수정은 같은 모달, 수정일 때만 삭제 버튼 (직원, 근무, 추가·변경 근무, 일정)
- 삭제 확인은 `ConfirmDeleteModal` 하나로 통일. 직원 삭제는 확인창 없음
