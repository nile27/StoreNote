# 가게노트

사장님용 매장 관리 웹. 매장, 스케줄표·급여, 재고, 손익, 일정을 한곳에서 관리.

- 1차 범위: PC 웹, 사장님 전용, Google·Kakao 로그인
- 구성: pnpm workspaces 모노레포 (React 19 + Vite 8 / NestJS 12 / PostgreSQL 16 + Prisma 6)
- 저장소: https://github.com/nile27/StoreNote
- 작업 규칙(비밀값, git, 권한 등): `CLAUDE.md`

## 로컬 실행

DB는 Homebrew PostgreSQL 16 기준 (Docker 불필요). Docker 사용 시 `pnpm db:up` 으로 대체 가능.

```bash
# 최초 1회: PostgreSQL 설치와 계정·DB 생성
brew install postgresql@16
brew services start postgresql@16
/opt/homebrew/opt/postgresql@16/bin/psql postgres -c "CREATE USER gagenote WITH PASSWORD 'gagenote' CREATEDB;" -c "CREATE DATABASE gagenote OWNER gagenote;"

# 최초 1회: 의존성과 환경 변수
npm i -g pnpm                             # pnpm 없을 때만
pnpm install
cp .env.example apps/api/.env             # OAuth 키는 직접 입력

# 테이블 생성·갱신
pnpm --filter api prisma migrate dev

# 실행
pnpm dev:api                              # http://localhost:3000/api
pnpm dev:web                              # http://localhost:5173

# 검사 (CI 와 동일)
pnpm lint && pnpm build && pnpm test
```

---

## 컨벤션

모든 텍스트(커밋, PR, 주석, 문서)는 **개조식(명사형 종결)**. "~다", "~요", "~습니다" 종결 금지.
화면에 보이는 문구는 예외 (화면설계서 문구 그대로).

### 1. 커밋 메시지

```
<type>(<scope>): <요약>

- 변경 내용 1
- 변경 내용 2

관련: REQ-INV-01-03, INV-04
```

| type | 용도 |
|---|---|
| `feat` | 기능 추가 |
| `fix` | 버그 수정 |
| `refactor` | 동작 변화 없는 구조 변경 |
| `test` | 테스트 추가·수정만 |
| `docs` | 문서만 |
| `style` | 포맷·세미콜론 등 (로직 변화 없음) |
| `chore` | 설정, 의존성, 빌드 |

- **scope:** `web`, `api`, `db`, `shared` 또는 기능 이름(`auth`, `stores`, `staff`, `shifts`, `inventory`, `finance`, `schedules`). 여러 곳이면 생략
- **요약:** 한국어 개조식, 50자 이내, 끝에 마침표 없음
- **본문:** 무엇을·왜 위주, `-` 목록
- **관련:** 요구사항 ID(`REQ-…`), 화면 ID(`INV-04`, `MOD-…`) 기재. 없으면 생략
- 커밋 하나에 목적 하나. 버그 수정은 ① 재현 테스트 커밋 ② 수정 커밋으로 분리

예시

```
feat(inventory): 재고 줄 안에서 품목 추가

- 표 맨 아래 빈 줄 추가, 이름이 비면 저장 버튼 잠금
- 수정 중인 줄이 있으면 추가 버튼 잠금

관련: REQ-INV-01-01, INV-04
```

```
test(finance): 고정비 매주 반복 시 월 합계 오류 재현
fix(finance): 고정비 매주 반복 시 월 합계 계산 수정
```

### 2. 브랜치와 PR

- **브랜치:** `<type>/<짧은-설명>` 케밥 케이스, 영어. 예: `feat/inventory-inline-add`, `fix/fixed-cost-weekly-sum`
- main 직접 커밋 금지. PR 은 main 대상, 다른 PR 위에 쌓지 않음, 머지는 사람이 직접
- **PR 제목:** 커밋 요약과 같은 형식. 예: `feat(inventory): 재고 줄 안에서 품목 추가`
- **PR 본문:**

```
## 변경
- …

## 확인 방법
- 실행한 명령과 결과
- 화면 변경이면 캡처

## 관련
- REQ-…, 화면 ID

## 확인 못함
- 없으면 "없음"
```

### 3. 폴더 구조

```
StoreNote/
├─ apps/
│  ├─ web/
│  │  └─ src/
│  │     ├─ pages/            # 화면 단위. 캔버스 페이지 01~07과 1:1
│  │     │  ├─ auth/          # AUTH-*
│  │     │  ├─ stores/        # STO-*
│  │     │  ├─ home/          # HOM-*
│  │     │  ├─ schedule/      # SCH-*
│  │     │  ├─ inventory/     # INV-*
│  │     │  ├─ finance/       # FIN-*
│  │     │  └─ calendar/      # CAL-*
│  │     ├─ components/
│  │     │  ├─ common/        # CMP-*, ConfirmDeleteModal 등 여러 화면 공용
│  │     │  └─ <feature>/     # 한 기능 안에서만 쓰는 조각
│  │     ├─ api/              # 서버 호출 함수 (기능별 파일 하나)
│  │     ├─ hooks/            # 공용 훅
│  │     ├─ lib/              # 포맷·날짜 등 순수 함수
│  │     └─ routes.tsx
│  └─ api/
│     ├─ prisma/
│     │  ├─ schema.prisma
│     │  └─ migrations/
│     └─ src/
│        ├─ modules/
│        │  └─ <feature>/
│        │     ├─ <feature>.module.ts
│        │     ├─ <feature>.controller.ts
│        │     ├─ <feature>.service.ts
│        │     ├─ <feature>.service.spec.ts
│        │     └─ dto/
│        ├─ common/           # 가드(매장 소유 확인), 필터(오류 형식), 데코레이터
│        └─ main.ts
├─ packages/
│  └─ shared/
│     └─ src/
│        ├─ types/            # API 요청·응답 타입
│        └─ validation/       # 입력 검증 규칙 (라이브러리 미정)
├─ docker-compose.yml
├─ .env.example
├─ CLAUDE.md
└─ README.md
```

- 기능 폴더 이름은 web·api 동일하게 유지 (`inventory`, `finance` …)
- 한 기능에서만 쓰는 코드는 그 기능 폴더 안. 두 기능 이상에서 쓰기 시작하면 `common/`으로 이동
- 프론트·서버가 같이 쓰는 타입은 `packages/shared`에만 정의 (복사 금지)

### 4. 파일 이름

| 대상 | 규칙 | 예 |
|---|---|---|
| React 컴포넌트 | PascalCase `.tsx` | `InventoryPage.tsx`, `ConfirmDeleteModal.tsx` |
| 훅 | `use` + camelCase `.ts` | `useEditingRow.ts` |
| 그 외 TS (web) | kebab-case `.ts` | `format-won.ts`, `stores.api.ts` |
| NestJS 파일 | kebab-case + 역할 접미사 | `work-changes.controller.ts`, `create-item.dto.ts` |
| 테스트 | api `*.spec.ts`, web `*.test.ts(x)` | `finance.service.spec.ts` |
| 폴더 | kebab-case, 기능 폴더는 복수형 | `work-changes/`, `stores/` |

- 캔버스 보드 이름의 `PC` 접미사는 코드에서 제거. 예: 보드 `InventoryPC` → 파일 `InventoryPage.tsx`
- 화면 컴포넌트는 `<기능>Page`, 모달은 `<기능><동작>Modal`. 예: `CalendarEditModal.tsx`

### 5. 함수·변수 이름

| 대상 | 규칙 | 예 |
|---|---|---|
| 변수·함수 | camelCase | `storeId`, `calcLaborCost()` |
| 컴포넌트·클래스·타입 | PascalCase | `StaffModal`, `FixedCostService`, `CreateItemDto` |
| 상수 | UPPER_SNAKE_CASE | `MAX_ROWS_PER_PAGE` |
| enum 값 | UPPER_SNAKE_CASE | `CostCycle.WEEKLY` |
| 환경 변수 | UPPER_SNAKE_CASE | `DATABASE_URL` |

- **함수:** 동사로 시작. 조회 `get`, 생성 `create`, 수정 `update`, 삭제 `delete`, 계산 `calc`. 예: `getStores`, `createItem`, `calcMonthlyFixedCost`
- **불리언:** `is`, `has`, `can` 접두사. 예: `isEditing`, `hasUnsavedRow`, `canDelete`
- **이벤트:** 컴포넌트 내부 처리 함수는 `handle…`, props 는 `on…`. 예: `onSave={handleSave}`
- **날짜·시간 필드**
  - 날짜만: `…Date` (`saleDate`, `workDate`), 값은 `"YYYY-MM-DD"` 문자열
  - 시각: `…At` (`createdAt`, `hiddenAt`)
  - 종료일: `…On` (`endedOn`, `endOn`) — 스키마 그대로
  - 분 단위: `…Minute` (`startMinute`)
- **금액:** 원 단위 정수(`Int`). 이름은 `amount`, 합계는 `total…` (`totalSales`)
- **약어:** 단어처럼 취급. `storeId`, `apiUrl` (`storeID`, `APIURL` 금지)

### 6. API 경로

- 소문자 kebab-case, 복수 명사, `/api` 접두사
- 매장 하위 자원은 매장 아래에 중첩. 예: `GET /api/stores/:storeId/work-changes`
- 동작은 HTTP 메서드로 표현 (`POST` 생성, `PATCH` 수정, `DELETE` 삭제). 경로에 동사 금지
- 오류 응답 형식: `{ code: string, message: string }`. 버전 불일치는 409

### 7. DB (Prisma)

- 모델 PascalCase 단수 (`Staff`, `FixedCost`), 필드 camelCase
- 수정 가능한 모델에는 `version Int @default(1)`
- 마이그레이션 이름: snake_case 영어. 예: `pnpm prisma migrate dev --name add_item_hidden_at`
