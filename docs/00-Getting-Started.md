# 가게노트 시작 가이드 (Getting Started)

- 저장소: https://github.com/nile27/StoreNote
- 1인 개발 + AI 오케스트레이션 (Claude Code: Opus 관리자, Sonnet 서브에이전트 3개)

## 빠른 시작

```bash
git clone https://github.com/nile27/StoreNote.git && cd StoreNote
npm i -g pnpm
pnpm install
cp .env.example apps/api/.env        # OAuth 키는 직접 입력
pnpm --filter api prisma migrate dev
pnpm dev:api                         # http://localhost:3000/api/health
pnpm dev:web                         # http://localhost:5173
```

## 0. 사전 준비 (한 번만)

| 도구 | 버전 | 확인 |
|---|---|---|
| Node.js | 24 이상 | `node -v` |
| pnpm | 12 | `pnpm -v` |
| PostgreSQL | 16 (Homebrew) | `brew services list` |
| jq | 아무 버전 (훅이 사용) | `jq --version` |
| Claude Code | 최신 | `claude --version` |

PostgreSQL 설치와 계정 생성:

```bash
brew install postgresql@16
brew services start postgresql@16
/opt/homebrew/opt/postgresql@16/bin/psql postgres -c "CREATE USER gagenote WITH PASSWORD 'gagenote' CREATEDB;" -c "CREATE DATABASE gagenote OWNER gagenote;"
```

Docker 를 쓰면 위 대신 `pnpm db:up` (`docker-compose.yml`).

## 1. 환경 변수

`apps/api/.env` 에 직접 입력. 값은 커밋·공유 금지, Claude Code 도 읽지 않음.

| 변수 | 언제 필요 | 발급처 |
|---|---|---|
| `DATABASE_URL` | 처음부터 | `.env.example` 기본값 그대로 |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | 구글 로그인 브라우저 확인 시 | Google Cloud 콘솔 → Google Auth Platform → 클라이언트 |
| `KAKAO_REST_API_KEY`, `KAKAO_CLIENT_SECRET` | 카카오 로그인 작업(2-2) 시 | 카카오 디벨로퍼스 |

리다이렉트 주소는 [09-API-Spec.md](09-API-Spec.md) "인증 흐름" 참고.

## 2. 매일 작업 흐름

```
claude                 # 저장소 루트에서 Claude Code 실행
/next                  # 로드맵의 다음 작업: 명세 → 개발 → PR 초안
  ↳ 승인 필요 항목 질문에 답변, 커밋·push 허락
GitHub 에서 PR 확인 → CI(check) 통과 확인 → 직접 머지
/next                  # 다음 작업
```

- 진행 상태: [roadmap.md](roadmap.md)
- 관리자가 혼자 정한 것: [decisions.md](decisions.md) (가끔 검토)
- 개발 기록: `devlog/` (로컬 전용, GitHub 에 안 올라감)

## 3. 명령

| 명령 | 하는 일 |
|---|---|
| `/next` | 다음 작업 자동 진행 |
| `/spec <REQ ID>` | 명세만 작성 |
| `/feature <명세 파일>` | 명세 하나 개발 |
| `pnpm lint && pnpm build && pnpm test` | CI 와 같은 검사 |
| `pnpm --filter api test:e2e` | API e2e 테스트 |
| `pnpm --filter api prisma studio` | DB 내용 보기 |

## 4. 이미 세팅된 것

- **CI:** `.github/workflows/ci.yml` 의 `check` 잡 (린트 → 빌드 → 단위 → e2e). main 머지 필수 조건
- **main 보호:** GitHub 규칙 + 로컬 훅 이중 차단. 기능 브랜치 → PR 로만 반영
- **`.claude/`:** 에이전트 3개, 훅(비밀값·main push·서브에이전트 커밋 차단), 명령 3개, 명세 템플릿. 자세한 내용은 [10-Agent-Roles.md](10-Agent-Roles.md)
