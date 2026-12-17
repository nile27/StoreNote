# 가게노트

사장님용 매장 관리 웹. 매장, 스케줄표·급여, 재고, 손익, 일정을 한곳에서 관리. 1차는 PC 웹, 사장님 전용.

| 폴더 | 내용 |
|---|---|
| `apps/web/` | React + Vite + TypeScript. 화면은 디자인 캔버스의 페이지 01~07 |
| `apps/api/` | NestJS 모놀리스. `src/modules/` 아래 기능별 모듈, `prisma/` 스키마 |
| `packages/shared/` | 프론트·서버 공용 타입과 입력 검증 규칙 |

pnpm workspaces 모노레포. 루트에는 `docker-compose.yml`(PostgreSQL), `.env.example`만 위치.

- **NestJS 12는 ESM 전용:** 상대 경로 import 는 `.js` 로 끝냄, `__dirname` 대신 `import.meta.dirname`, 테스트는 Vitest(`vi.fn()`).
- **Prisma 는 6.19.3 고정:** 7 이상은 스키마의 `url`·generator 방식이 달라 현재 `schema.prisma` 와 맞지 않음. 올릴 때는 먼저 질문.
- **공유 패키지:** `@gagenote/shared` 는 tsc 로 `dist` 빌드 후 사용 (api·web 모두 `dist` 를 읽음). `pnpm install` 때 prepare 로 자동 빌드, shared 수정 후에는 `pnpm --filter @gagenote/shared build`. 검사 함수 단위 테스트는 shared 안 `*.test.ts`.

## 기준 문서

모든 기획·설계 문서는 `docs/` (00~12 번호 체계). 작업 전 `docs/README.md` 부터 읽기.

- `docs/03-Feature-Spec.md`: 기능 ID `REQ-…` (무엇을 만드는지, 단계)
- `docs/04-Screen-Design.md` + `docs/screens/`: 화면 ID `AUTH-01`, `SCH-01`, `MOD-…` (버튼, 동작, 문구, 화면 이미지)
- `docs/06`·`07`: 백엔드·프론트엔드 구조, `docs/08`: ERD, `docs/09`: API
- `docs/11-Conventions.md`: 커밋·브랜치·폴더·이름 규칙
- `docs/roadmap.md`: 작업 순서와 상태, `docs/specs/`: 기능별 작업 명세
- 커밋·PR 본문에 관련 요구사항 ID와 화면 ID 기재
- 설계가 바뀌면 해당 docs 도 같은 PR 에서 수정

## 개발 기록 (devlog)

- `devlog/` 는 개발자 개인 학습·포트폴리오용. `.git/info/exclude` 로 제외, **커밋·push 금지** (`git add -f` 포함)
- 작업 하나를 끝낼 때마다 관리자가 `devlog/YYYY-MM-DD-<작업번호>-<이름>.md` 작성, `devlog/devlog.md` 목차에 한 줄 추가
- 형식은 `devlog/devlog.md` 의 "작성 형식"

## 개발 명령

- `/next`: `docs/roadmap.md` 의 다음 작업을 골라 명세 → 개발 → PR 초안까지 자동 진행. 사용자에게는 승인 필요 항목만 모아서 질문
- `/spec <REQ ID 또는 기능 이름>`: 명세만 따로 작성
- `/feature <명세 파일>`: 명세 하나를 개발
- 자율 결정은 `docs/decisions.md` 에 기록

## 로컬 실행

```bash
docker compose up -d                      # PostgreSQL
pnpm install
pnpm --filter api prisma migrate dev      # 테이블
pnpm --filter api dev                     # :3000
pnpm --filter web dev                     # :5173, /api 는 :3000 으로 프록시
pnpm -r test
pnpm --filter web test:e2e               # Playwright (api·web 자동 실행, DB 필요)
```

## 반드시 지킬 규칙

- **컨벤션:** 커밋 메시지, 브랜치·PR, 폴더 구조, 파일 이름, 함수·변수 이름은 `docs/11-Conventions.md` 기준.

- **문서 말투:** 커밋 메시지, PR 제목·본문, 문서, 코드 주석은 개조식(명사형 종결). "~다", "~요", "~습니다" 종결 금지. 사용자와의 대화는 평소 말투(존댓말).
  - 좋은 예: `재고 삭제 확인 모달 추가`, `합계는 서버에서 계산`, `prisma validate 확인 못함`
  - 나쁜 예: `재고 삭제 확인 모달을 추가했다`, `서버에서 계산합니다`
  - 화면에 보이는 문구(버튼, 안내, 모달 문장)는 예외. 화면설계서 문구 그대로 사용.
- **비밀값:** `.env*` 파일의 값은 읽기·출력 금지. 변수 이름만 취급.
- **의존성 추가:** 먼저 질문 후 추가.
- **git:** 기능 브랜치 → `dev` → `main`. main·dev 직접 커밋·push 금지. 로드맵 단계(1~7)마다 dev 에서 브랜치 하나, 작업은 그 브랜치에 기능별 커밋, 단계가 끝나면 dev 대상 PR 하나(`gh pr create --base dev`). 머지는 사람이 직접.
  - dev → main PR 은 로드맵 단계(1~7)가 끝날 때 한 번
  - 커밋·push·PR 생성은 매번 사용자 허락 후 실행 (`.claude/settings.json` 의 ask 규칙). 허락 요청 시 커밋 메시지·대상 브랜치·포함 파일 목록 먼저 제시
  - main·dev 로의 push 는 훅에서 차단, GitHub 브랜치 보호에서 한 번 더 차단
- **CI:** `.github/workflows/ci.yml` 의 `check` 잡(린트, 빌드, 단위·e2e 테스트)이 실패하면 머지 불가. 커밋 전 로컬에서 `pnpm lint && pnpm build && pnpm test` 통과 확인.
- **계산은 서버 담당:** 인건비, 고정비 지출, 월 사용량, 합계는 서버 코드에서 계산하고 테스트로 검증. 화면은 받은 값만 표시.
- **삭제해도 남기는 기록:** 직원은 `endedOn`, 품목은 `hiddenAt`, 고정비는 `endOn`만 채움. 근무(Shift) 수정 시 기존 줄을 닫고 새 줄 생성.
- **권한:** 매장 안의 모든 API 는 그 매장이 로그인한 사장님 소유인지 가드에서 확인.
- **동시 수정:** 수정 API 는 `version` 을 받아 불일치 시 409 반환.
- **제외 범위:** 주휴·야간수당, 알림, 모바일 전용 화면, AI 입력(2차).
- 확인하지 못한 것은 "확인 못함", 추측은 "(추정)" 표기.

## 작업 방식

- **역할 분담:** 메인 세션(Opus)이 관리자. 요구사항 정리, 명세 작성, 설계 판단, 커밋, 최종 검증 담당. 코드는 `.claude/agents/` 의 Sonnet 서브에이전트 3개가 작성.

| 에이전트 | 하는 일 | 수정 가능 | 막힌 것 (훅) |
|---|---|---|---|
| `tester` | 명세 → red 테스트, 수정 후 재실행 | 테스트 경로만 | 구현 파일, 커밋·푸시 |
| `implementer` | red → green 구현 | 구현 파일 | 테스트, package.json·lock, 마이그레이션, 커밋·푸시 |
| `reviewer` | diff 검토, 코드 설명 | 없음 (읽기 전용) | 모든 쓰기, 커밋·푸시 |

- **기능 하나의 흐름:**
  1. 관리자: `.claude/templates/task-spec.md` 로 명세 작성 (REQ ID, 화면 ID 포함), 기능 브랜치 생성
  2. `tester` 모드 1 → red 확인 → 관리자가 `.claude/hooks/check-scope.sh red` 통과 후 재현 테스트 커밋
  3. `implementer` → green → 관리자가 `check-scope.sh green` 통과 후 수정 커밋
  4. `tester` 모드 2 → 전체 테스트 재실행
  5. `reviewer` → 수정 필요 시 3번으로
  6. 관리자가 직접 실행해 확인 후 PR (머지는 사람)
- **공통 경로·설정 변경:** `.claude/`, `.github/`, 의존성, 마이그레이션은 관리자가 별도 커밋.
- **버그 수정 순서:** ① 재현 테스트 커밋(실패 확인) → ② 수정 커밋(통과 확인) → ③ PR 본문에 수정 전후.
- **변경은 작게:** 문제를 완전히 푸는 가장 작은 변경 선택 (`.claude/skills/ponytail`).
- **방어는 계층별로:** 프론트 검사(빈 이름 저장 막기, 한 번에 한 줄 수정)는 UX 용. 정합성은 서버(검증, 트랜잭션, 409)에서 보장.
- **훅:** `.claude/settings.json` 이 `.env` 읽기, force push, PR 머지를 차단. 훅은 `jq` 필요.

## 화면 공통 규칙

- 재고·고정비·일별 입력은 표의 줄 안에서 추가·수정. 한 번에 한 줄만 수정, 수정 중에는 다른 수정·삭제·추가 버튼 잠금. 이름이 비면 저장 잠금.
- 삭제 확인은 공통 `ConfirmDeleteModal` 하나로 통일 (매장, 재고, 고정비, 일별 항목, 일정). 직원 삭제는 확인창 없음.
- 직원, 근무, 추가·변경 근무, 일정은 추가와 수정이 같은 모달. 수정일 때만 삭제 버튼 표시.
- 날짜는 공통 날짜 고르기(CMP-02), 달 이동은 공통 달 고르기(CMP-03) 사용.
