# 가게노트 백엔드 아키텍처 (Backend Architecture)

- 위치: `apps/api` (NestJS 12, ESM, Prisma 6, PostgreSQL 16)
- 정본 규칙: 루트 `CLAUDE.md`. 이 문서는 구조 설명

## 0. 설계 원칙

- **모놀리스 + 기능 모듈:** 서버 하나, 내부는 기능별 모듈로 분리. 1인 개발·단일 DB 라서 MSA 불필요
- **계산은 서버:** 인건비, 고정비 지출, 월 사용량, 합계는 service 에서 계산하고 단위 테스트로 검증 (NFR-01)
- **정합성은 서버:** 프론트 잠금은 UX 용. 검증·트랜잭션·409 로 보장 (NFR-02)
- **저장하지 않고 계산:** 인건비·고정비 지출은 조회 시 계산. 예약 작업(cron) 없음

## 1. 레이어 구조

```
요청 → main.ts (전역 /api 접두사)
     → SessionGuard (로그인 확인)            ← modules/auth
     → StoreOwnerGuard (매장 소유 확인)       ← common/  (2-3 작업에서 추가)
     → Controller (입력 검증·응답 모양만)
     → Service (계산·트랜잭션·DB)
     → PrismaService → PostgreSQL
오류 → 전역 예외 필터 → { code, message }   ← common/
```

- controller 에 계산·DB 접근 금지
- service 끼리 호출 가능, 순환 금지

## 2. 폴더 구조

```
apps/api/src/
├─ main.ts
├─ app.module.ts
├─ common/                 # 가드, 예외 필터, 데코레이터, PrismaService
└─ modules/
   ├─ health/              # GET /api/health
   ├─ auth/                # OAuth, 세션, /api/me, 로그아웃
   ├─ stores/              # 매장, 홈 요약
   ├─ staff/  shifts/  work-changes/
   ├─ inventory/  finance/  schedules/
```

모듈 하나: `<feature>.module.ts`, `.controller.ts`, `.service.ts`, `.service.spec.ts`, `dto/`

## 3. 인증·세션

- OAuth 는 라이브러리 없이 `fetch` 로 직접 처리 (흐름은 [09-API-Spec.md](09-API-Spec.md))
- 세션은 DB `Session` 테이블 + httpOnly 쿠키 `sid`. 로그아웃 시 행 삭제로 즉시 무효화
- 사용자 식별은 요청 본문이 아닌 세션 기준

## 4. 권한

- 매장 안의 API 는 모두 `/api/stores/:storeId/...`
- 가드가 `storeId` 의 `ownerId` 와 로그인 사장님 비교. 남의 매장이면 404 (존재 여부도 숨김)

## 5. 트랜잭션·동시 수정

- 수정 가능한 모델에 `version` 필드. PATCH 는 version 을 받아 불일치 시 409 + 현재 값
- 읽기 → 비교 → 쓰기는 `prisma.$transaction` 하나로 묶음
- 근무(Shift) 수정: 기존 줄 `effectiveTo` 기록 + 새 줄 생성을 한 트랜잭션으로

## 6. 삭제 정책

| 대상 | 방식 | 이유 |
|---|---|---|
| 매장 | 하위 데이터까지 실제 삭제 (Cascade) | 사장님 요청 |
| 직원 | `endedOn` 기록 | 근로기준법 제42조 근로자 명부 3년 보존 |
| 품목 | `hiddenAt` 기록 | 사용량 기록 유지 |
| 고정비 | `endOn` 기록 | 이미 잡힌 지출 유지 |
| 그 외 | 실제 삭제 | |

## 7. 테스트

- 단위: service 옆 `*.spec.ts` (Vitest). 계산 함수는 디자인 예시 숫자로 검증
- e2e: `test/*.e2e-spec.ts`. 실제 DB 사용, 외부 OAuth 는 mock
- CI 에 PostgreSQL 서비스 (2-1 작업에서 추가)
