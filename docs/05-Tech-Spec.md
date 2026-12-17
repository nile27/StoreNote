# 가게노트 기술 설명서 (Tech Spec)

> 2026-12-12 Claude 문서(https://claude.ai/artifact/6B2D3k3u5zpiaj9QAiaQmx)에서 옮김. 이후로는 이 파일이 정본.

Dec 12, 2026 · @임민규

## 읽는 법과 가정

이 문서는 내일 저장소를 만들고 바로 코드를 쓸 수 있게, 기술 스택, 데이터 모델, API, 작업 순서를 한곳에 정리한 문서. 무엇을 만드는지는 [요구사항 시트](https://claude.ai/artifact/Jtzw4amYdfSwg3z3TGrjzX)와 [화면설계서](https://claude.ai/artifact/1k2QKRRGxTYhTwNer851MR)에 정의, 여기서는 어떻게 만드는지만 정리.

자리에 없는 동안 작성한 문서라 미정 항목은 추천안으로 채움. 아래 다섯 개가 그 가정. 변경 시 이 문서의 해당 절도 함께 변경.

| 가정 | 추천안 | 바꾸면 영향받는 곳 |
| --- | --- | --- |
| 서버 | NestJS (TypeScript) | 전부 |
| ORM | Prisma | 데이터 모델, 마이그레이션 |
| 같은 직원 시간 겹침 | 서버에서 차단 (409) | 근무 추가·수정 API |
| 매출 채널 | 고정 목록 없이 이름을 직접 입력 | DailySale 테이블 |
| 배포 | 1차 개발 중에는 정하지 않음, 로컬만 | 체크리스트 |

요구사항 ID(REQ-…)와 화면 ID(SCH-01 등)는 요구사항 시트, 화면설계서와 같은 값 사용.

## 기술 스택과 저장소 구조

프론트·서버 모두 TypeScript, 한 저장소(모노레포)에 배치. 서버는 하나(모놀리스), 내부는 기능별 모듈로 분리. 흐름도는 FigJam 보드의 "가게노트 8. 아키텍처" 섹션.

| 영역 | 선택 | 이유 |
| --- | --- | --- |
| 패키지 관리 | pnpm workspaces | 별도 도구 없이 모노레포 구성 |
| 프론트 | React + Vite + TypeScript | 정의서에서 React로 정함 |
| 라우터 | React Router | 화면 ID 별 경로(`/login`, `/stores/:storeId/…`) 구성 |
| 스타일 | Tailwind CSS 4 | 디자인 토큰(색·글자 크기·둥글기)을 `@theme` 한 곳에서 관리 |
| 서버 상태 | TanStack Query | 서버 응답 캐시, 로딩·오류 상태, 저장 후 다시 불러오기 |
| 화면 상태 | React `useState` | 화면 안 상태만 있음. 여러 화면이 함께 쓰는 상태가 생기면 전역 상태 라이브러리 검토 |
| 서버 | NestJS | 프론트와 같은 언어, 모듈 구조가 기본 |
| DB | PostgreSQL | 결근 처리처럼 여러 줄을 한 번에 바꾸는 트랜잭션 필요 |
| ORM | Prisma | 스키마 파일 하나로 테이블과 타입 동시 생성 |
| 공유 코드 | packages/shared | API 요청·응답 타입, 입력 검사 함수(라이브러리 없이 직접 작성) |
| 쿠키 | cookie-parser | 서버에서 세션 쿠키 `sid` 읽기 |
| 브라우저 테스트 | Playwright | 실제 서버를 띄워 화면 문구·이동 확인 |
| 로컬 DB | Docker로 PostgreSQL 실행 | 설치 없이 실행·삭제 |

```
gagenote/
├─ apps/
│  ├─ web/            React (Vite)
│  └─ api/            NestJS
│     ├─ prisma/      schema.prisma, 마이그레이션
│     └─ src/modules/ auth, stores, staff, shifts, work-changes,
│                     inventory, finance, schedules
├─ packages/
│  └─ shared/         타입, 검증 규칙
├─ docker-compose.yml PostgreSQL
├─ .env.example       환경변수 이름만
├─ CLAUDE.md          작업 규칙
└─ pnpm-workspace.yaml
```

서버 모듈은 요구사항 모듈과 1:1로 맞춘다: auth(REQ-ACC), stores(REQ-STO, REQ-HOM), staff·shifts(REQ-SCH), work-changes(REQ-ATT), inventory(REQ-INV), finance(REQ-SAL), schedules(REQ-CAL).

## 데이터 모델

테이블 12개 요약과 스키마는 [08-ERD.md](08-ERD.md).

## API

엔드포인트 50개와 공통 규약은 [09-API-Spec.md](09-API-Spec.md).

## 개발 순서

진행 상태는 [roadmap.md](roadmap.md). 아래는 원래 계획.

### 작업 목록

로그인·매장 먼저, 다른 모듈이 의존하는 직원·근무가 그다음, 인건비를 쓰는 손익은 뒤로 배치. 단계마다 API와 화면을 함께 완료 후 다음 단계 진행.

1. **뼈대 (내일 오전)**
   - [ ] pnpm 모노레포, apps/web(Vite), apps/api(NestJS), packages/shared 만들기
   - [ ] docker-compose로 PostgreSQL, Prisma 연결, 첫 마이그레이션
   - [ ] CLAUDE.md, .env.example, 공통 오류 형식·입력 검사 파이프
   - [ ] 웹: 라우터, 상단 메뉴(CMP-01), API 호출 함수
2. **로그인·매장**
   - [ ] 구글·카카오 OAuth, 세션 쿠키, /api/me, 로그아웃 (AUTH-01\~04)
   - [ ] 매장 목록·추가·이름 바꾸기·삭제, 매장 권한 가드 (STO-01\~03)
3. **직원·정시 스케줄표**
   - [ ] 직원 추가·수정·삭제 (MOD-SCH-03, 05)
   - [ ] 근무 추가·수정·삭제, 시간 겹침 409 (MOD-SCH-01, 02, 06)
   - [ ] 시간대 인원 표, 직원 하이라이트, 주 합계 (SCH-02, 03, 05)
4. **특이사항·급여**
   - [ ] 추가·변경 근무, 결근 (SCH-04, MOD-SCH-04, 07)
   - [ ] 인건비 계산 함수와 단위 테스트 (디자인 예시 숫자, 주 합계 75시간 · 808,500원 등으로 검증)
   - [ ] 대시보드, 하루 스케줄 (SCH-01, MOD-SCH-08)
5. **재고**
   - [ ] 품목 표, 줄 안 추가·수정, 삭제(숨김), StockLog (INV-01\~04, MOD-INV-03)
   - [ ] 구매 필요 카드·모달·복사 (MOD-INV-02)
6. **손익**
   - [ ] 일별 입력: 매출·기타 지출 줄 안 입력 (FIN-04, 07, MOD-FIN-04)
   - [ ] 고정비와 고정비 지출 계산 (FIN-05, 06, 08, MOD-FIN-03)
   - [ ] 월별 달력·표·지출 내역, 엑셀 내려받기 (FIN-01\~03)
7. **일정·홈**
   - [ ] 일정 추가·수정·삭제·완료, 반복 회차 펼치기 (CAL-01, 02, MOD-CAL-01\~03)
   - [ ] 홈 요약 (HOM-01). 다른 모듈을 모두 쓰므로 마지막

화면은 디자인 캔버스의 페이지 01\~07 그대로. 모바일과 AI 입력(99 보류)은 제외.

## 개발 시작 체크리스트

계정이 필요한 OAuth 등록 두 건은 직접 진행. 나머지는 저장소 생성 후 진행. 포트는 웹 5173(Vite 기본), API 3000(NestJS 기본).

### 직접 해야 하는 것

- [ ] **Google**: Google Cloud 콘솔에서 프로젝트 생성, OAuth 동의 화면 설정 후 웹 애플리케이션용 OAuth 클라이언트 ID 생성. 승인된 리디렉션 URI: `http://localhost:3000/api/auth/google/callback`
- [ ] **Kakao**: 카카오 디벨로퍼스에서 앱 생성, 카카오 로그인 활성화. \[앱\] > \[플랫폼 키\] > \[REST API 키\]의 카카오 로그인 리다이렉트 URI에 `http://localhost:3000/api/auth/kakao/callback` 입력([카카오 디벨로퍼스 FAQ](https://developers.kakao.com/docs/latest/ko/kakaosync/faq)). 동의항목은 닉네임 정도만 활성화
- [ ] 발급 키는 `.env`에만 입력, 저장소에는 `.env.example`(이름만) 커밋

### 로컬 환경

- [ ] Node.js LTS, pnpm, Docker 설치 확인
- [ ] `docker compose up -d`로 PostgreSQL 실행
- [ ] `pnpm --filter api prisma migrate dev`로 테이블 만들기

### 환경변수 이름 (`.env.example`)

| 이름 | 쓰는 곳 |
| --- | --- |
| DATABASE\_URL | Prisma 연결 문자열 |
| SESSION\_SECRET | 세션 쿠키 서명 |
| WEB\_ORIGIN | 로그인 후 돌아갈 웹 주소, CORS (`http://localhost:5173`) |
| GOOGLE\_CLIENT\_ID | 구글 OAuth |
| GOOGLE\_CLIENT\_SECRET | 구글 OAuth |
| GOOGLE\_REDIRECT\_URI | 위 리디렉션 URI와 같은 값 |
| KAKAO\_REST\_API\_KEY | 카카오 OAuth client\_id |
| KAKAO\_CLIENT\_SECRET | 카카오에서 켜 경우만 |
| KAKAO\_REDIRECT\_URI | 위 리다이렉트 URI와 같은 값 |
| ENABLE\_TEST\_LOGIN | `1` 이면 테스트 계정 로그인 허용 (운영에서는 무시) |

함께 보낸 파일: `CLAUDE.md`(작업 규칙 초안), `schema.prisma`(데이터 모델 초안), `.env.example`, `docker-compose.yml`. 저장소 생성 후 그대로 배치. 커밋·파일·이름 컨벤션은 README.md.

## 아직 정하지 않은 것

개발을 막는 항목 없음. 맨 위 가정 표대로 시작, 아래는 해당 단계 전까지만 결정.

| 항목 | 정해야 할 때 | 관련 |
| --- | --- | --- |
| 서버 NestJS 확정 (Spring과 비교 끝) | 내일 뼈대 전 | NFR-04 |
| 같은 직원 시간 겹침을 막을지 | 3단계 전 | REQ-SCH-01-09 |
| 매출 채널을 고정 목록으로 바꿀지 | 6단계 전 | REQ-SAL-01-02 |
| 재고 표 한 페이지 품목 수 | 5단계 중 | REQ-INV-03-05 |
| OAuth 계정을 못 쓸 때 매장 접근 되찾기 | 1차 끝나기 전 | REQ-ACC-01-06 |
| 배포처 (프론트, API, DB) | 1차 기능이 다 돌아갈 때 | - |
| 기존 요구사항 정의서 문서를 시트 링크로 바꿀지 | 언제든 | - |
