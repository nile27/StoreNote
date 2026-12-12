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

## 문서

기획·설계 문서는 [docs/](docs/)에 있음.

| # | 문서 | 내용 |
|---|---|---|
| 00 | [시작 가이드](docs/00-Getting-Started.md) | 설치·실행·작업 흐름 |
| 01 | [기획서](docs/01-Proposal.md) | 배경·목표·차별점 |
| 02 | [PRD](docs/02-PRD.md) | 제품 요구사항 |
| 03 | [기능 정의서](docs/03-Feature-Spec.md) | 요구사항 ID 추적표 |
| 04 | [화면 설계서](docs/04-Screen-Design.md) | 화면·인터랙션·유저 플로우 ([screens/](docs/screens)) |
| 05 | [기술 설명서](docs/05-Tech-Spec.md) | 기술 스택·결정·개발 순서 |
| 06 | [백엔드 아키텍처](docs/06-Backend-Architecture.md) | NestJS 모듈·가드·트랜잭션 |
| 07 | [프론트엔드 아키텍처](docs/07-Frontend-Architecture.md) | 화면 구조·서버 호출·줄 안 수정 |
| 08 | [데이터 모델 (ERD)](docs/08-ERD.md) | 테이블 ([.dbml](docs/08-ERD.dbml)) |
| 09 | [API 명세서](docs/09-API-Spec.md) | REST 50개, 인증 흐름, 공통 규약 |
| 10 | [에이전트 역할](docs/10-Agent-Roles.md) | Opus 관리자 + Sonnet 서브에이전트 오케스트레이션 |
| 11 | [컨벤션](docs/11-Conventions.md) | 커밋·브랜치·폴더·이름 규칙 |

진행 상태: [docs/roadmap.md](docs/roadmap.md) · 자율 결정 기록: [docs/decisions.md](docs/decisions.md)
