# 개발 로드맵

`/next` 가 이 파일을 읽고 다음 작업을 고름. 순서는 `05-Tech-Spec.md` "개발 순서" 기준 (로그인·매장 → 직원·근무 → 급여 → 재고 → 손익 → 일정·홈).

- 상태: `[ ]` 할 일, `[~]` 진행 중 (브랜치·PR 기재), `[x]` 머지 완료
- 위에서부터 차례대로. 단계 안에서는 앞 작업이 `[~]`(커밋·검토 완료)면 다음 작업 진행. 다음 단계는 앞 단계 PR 이 dev 에 머지된 뒤 시작
- 명세 파일이 없으면 `/next` 가 먼저 작성
- PR 은 단계마다 하나, `dev` 대상. 그 PR 이 머지되면 단계 안 작업 모두 `[x]`, 이어서 `dev` → `main` PR

## 1. 뼈대

- [x] 1-1 모노레포, NestJS·Vite, Prisma 초기 스키마, CI, 에이전트 설정
- [x] 1-2 문서 체계(docs 00~11), 로드맵, /next·/spec·/feature 명령 — PR #1

## 2. 로그인·매장

- [x] 2-1 구글 로그인, 세션, /api/me, 로그아웃, 공통 오류 필터, 웹 라우터 — REQ-ACC-01-01, 03, 04 / AUTH-02, 03, 04 — `specs/02-1-google-login.md` — PR #2, #3
- [x] 2-2 테스트 계정 로그인 (개발·테스트 전용) — AUTH-02 — `specs/02-2-test-login.md` — PR #5
- [x] 2-3 매장 목록·추가·이름 바꾸기·삭제, 매장 소유 가드, 매장 바꾸기 — REQ-STO-01-01~06 / STO-01~03, MOD-STO-01~03, CMP-01 — `specs/02-3-stores.md` — PR #5
- [x] 2-4 랜딩 — REQ-ACC-01-05 / AUTH-01 — `specs/02-4-landing.md` — PR #5

## 3. 직원·정시 스케줄표

- [x] 3-1 직원 추가·수정·삭제 — REQ-SCH-01-01~03 / MOD-SCH-03, 05 — `specs/03-1-staff.md` — PR #8
- [x] 3-2 근무 추가·수정·삭제, 같은 직원 시간 겹침 409 — REQ-SCH-01-04, 05, 09 / MOD-SCH-01, 02, 06 — `specs/03-2-shifts.md` — PR #8
- [x] 3-3 시간대 인원 표, 직원 하이라이트, 주 합계, 빈 상태 — REQ-SCH-01-06~08 / SCH-02, 03, 05 — `specs/03-3-weekly-summary.md` — PR #8

## 4. 특이사항·급여

- [x] 4-1 추가·변경 근무, 결근, 기록 목록 — REQ-ATT-01-01~04 / SCH-04, MOD-SCH-04, 07 — `specs/04-1-work-changes.md` — PR #10
- [x] 4-2 인건비 계산 (서버 함수 + 단위 테스트) — REQ-ATT-01-05, NFR-01 — `specs/04-2-labor-cost.md` — PR #10
- [x] 4-3 대시보드, 하루 스케줄 — REQ-SCH-04-01~04 / SCH-01, MOD-SCH-08 — `specs/04-3-dashboard.md` — PR #10

## 5. 재고

- [x] 5-1 품목 표, 줄 안 추가·수정, 삭제(숨김), 변화 기록, 월 사용량 — REQ-INV-01-01~04, REQ-INV-02-01, REQ-INV-03-01, REQ-CMN-01-01 / INV-01, 03, 04, MOD-INV-03 — `specs/05-1-items.md` — PR #12
- [x] 5-2 구매 필요 카드·전체 보기·복사 — REQ-INV-03-02~04 / INV-01, 02, MOD-INV-02 — `specs/05-2-purchase-list.md` — PR #12
- [x] 5-3 필터·검색·페이지 — REQ-INV-03-05 / INV-02 — `specs/05-3-filter-search-page.md` — PR #12

## 6. 손익

- [x] 6-1 일별 입력 (매출·지출 줄 안 입력, 삭제, 날짜 이동, 날짜 고르기) — REQ-SAL-01-01~05 / FIN-04, 07, MOD-FIN-04, CMP-02 — `specs/06-1-finance-day.md` — PR #14
- [x] 6-2 고정비 (줄 안 추가·수정, 삭제, 자동 지출 계산) — REQ-SAL-02-06~09 / FIN-05, 06, 08, MOD-FIN-03 — `specs/06-2-fixed-costs.md` — PR #14
- [x] 6-3 월별 손익 (달력, 표·엑셀, 지출 내역, 비율 비교, 달 고르기) — REQ-SAL-02-01~05 / FIN-01~03, CMP-03 — `specs/06-3-finance-month.md` — PR #14

## 7. 일정·홈

- [~] 7-1 일정 추가·수정·삭제·완료, 반복 — REQ-CAL-01-01~05 / CAL-01, 02, MOD-CAL-01~03 — `specs/07-1-schedules.md` — `feat/7-calendar-home`
- [~] 7-2 홈 요약 — REQ-HOM-01-01 / HOM-01 — `specs/07-2-home.md` — `feat/7-calendar-home`

## 보류

- [ ] 카카오 로그인 — REQ-ACC-01-02 / AUTH-02 (2026-12-12 사용자 결정으로 보류)
