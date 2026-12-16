# 가게노트 API 명세서 (API Spec)

> 원본: https://claude.ai/artifact/6B2D3k3u5zpiaj9QAiaQmx (개발 준비서) 의 2026-12-12 사본에서 분리. 이후로는 이 파일이 정본.

- 서버: NestJS, 전역 접두사 `/api`, 로컬 `http://localhost:3000/api`
- 데이터 모델: [08-ERD.md](08-ERD.md)

## 엔드포인트

REST API 50개. 매장 안의 요청은 모두 `/api/stores/:storeId/...` 아래에 배치, 서버는 매 요청마다 그 매장이 로그인한 사장님 소유인지 검사. 표의 경로 `…` = `/api/stores/:storeId`.

### 인증·매장·홈

| 메서드 | 경로 | 하는 일 | 요구사항 | 화면 |
| --- | --- | --- | --- | --- |
| GET | /api/auth/google | 구글 로그인 페이지로 보냄 | REQ-ACC-01-01 | AUTH-02 |
| GET | /api/auth/google/callback | 코드 교환, Owner 찾기·만들기, 세션 쿠키 | REQ-ACC-01-01 | AUTH-04(실패) |
| GET | /api/auth/kakao | 카카오 로그인 페이지로 보냄 | REQ-ACC-01-02 | AUTH-02 |
| GET | /api/auth/kakao/callback | 위와 같음 | REQ-ACC-01-02 | AUTH-04(실패) |
| POST | /api/auth/logout | 세션 삭제 | REQ-ACC-01-04 | AUTH-03 |
| POST | /api/auth/test-login | 테스트 사장님으로 로그인. `ENABLE_TEST_LOGIN=1` 이고 운영이 아닐 때만, 그 밖에는 404 | - (개발 도구) | AUTH-02 |
| GET | /api/me | 로그인한 사장님 (없으면 401) | REQ-ACC-01 | 전 화면 |
| GET | /api/stores | 내 매장 목록 + 오늘 근무 인원, 구매 필요 수 | REQ-STO-01-01 | STO-01 |
| POST | /api/stores | 매장 추가 {name, category?} | REQ-STO-01-02 | MOD-STO-01 |
| PATCH | /api/stores/:storeId | 이름 바꾸기 {name, category?} | REQ-STO-01-03 | MOD-STO-03 |
| DELETE | /api/stores/:storeId | 매장과 아래 데이터 삭제 | REQ-STO-01-04 | MOD-STO-02 |
| GET | …/home | 홈 요약 한 번에, 서버 오늘(Asia/Seoul) 기준 `{ date, thisMonth, months(6), today, purchase, todayWorkers, upcoming(3) }` | REQ-HOM-01-01 | HOM-01 |

### 스케줄·특이사항

| 메서드 | 경로 | 하는 일 | 요구사항 | 화면 |
| --- | --- | --- | --- | --- |
| GET | …/staff | 직원 목록 (endedOn 이 채워진 직원 제외, 삭제 즉시 빠짐) | REQ-SCH-01 | SCH-02 |
| POST | …/staff | 직원 추가 {name, hourlyWage} | REQ-SCH-01-01 | MOD-SCH-03 |
| PATCH | …/staff/:id | 직원 수정 {name, hourlyWage, version} | REQ-SCH-01-02 | MOD-SCH-05 |
| DELETE | …/staff/:id | endedOn = 오늘 | REQ-SCH-01-03 | MOD-SCH-05 |
| GET | …/shifts/summary | 지금 반복 근무표 기준 요일 × 시간대(10~21시) 인원, 직원별 주 시간·주급·근무 칸, 주 합계 | REQ-SCH-01-06\~08 | SCH-02, SCH-03 |
| POST | …/shifts | {staffId, weekdays\[\], startMinute, endMinute, effectiveFrom} → 요일마다 한 줄. 겹치면 409 | REQ-SCH-01-04 | MOD-SCH-01 |
| PATCH | …/shifts/:id | 기존 줄 닫고 새 줄 (트랜잭션) | REQ-SCH-01-05 | MOD-SCH-06 |
| GET | …/shifts | 지금 적용 중·예정 근무 목록 (effectiveTo 없음, 삭제된 직원 제외) | REQ-SCH-01-05 | SCH-03 |
| DELETE | …/shifts/:id | effectiveTo = 오늘 (지난 기록 유지) | REQ-SCH-01-05 | MOD-SCH-06 |
| GET | …/schedule/dashboard | 오늘(Asia/Seoul) 기준 이번 주·이번 달: 인건비 카드, 요일 카드 7개, 이번 달 급여 표 | REQ-SCH-04-01, 02, 04 | SCH-01 |
| GET | …/schedule/days/:date | 그날 사람별 근무와 특이사항 | REQ-SCH-04-03 | MOD-SCH-08 |
| GET | …/work-changes?month= | 그 달 추가·변경 근무 목록 | REQ-ATT-01-03 | SCH-04 |
| POST | …/work-changes | {staffId, workDate, minutesDelta, memo?} 또는 {staffId, workDate, isAbsence: true} | REQ-ATT-01-01, 02 | MOD-SCH-04 |
| PATCH | …/work-changes/:id | 기록 수정 {staffId, workDate, minutesDelta?, isAbsence, memo?, version}. 결근 여부는 못 바꿈. 결근한 날 다른 기록·± 있는 날 결근은 409 | REQ-ATT-01-04 | MOD-SCH-07 |
| DELETE | …/work-changes/:id | 기록 삭제 (결근이면 결근 취소) | REQ-ATT-01-04 | MOD-SCH-07 |

### 재고

| 메서드 | 경로 | 하는 일 | 요구사항 | 화면 |
| --- | --- | --- | --- | --- |
| GET | …/items?filter=all\|need&q=&page= | 품목 표 한 페이지 10개 `{ items, page, pageSize, total, counts: { all, need } }` (상태, 이번 달 사용량 포함) | REQ-INV-01-01, REQ-INV-03-05 | INV-01, INV-02 |
| POST | …/items | 품목 추가 {name, unit, baseQty, currentQty} | REQ-INV-01-02 | INV-04 |
| PATCH | …/items/:id | 품목 수정. currentQty가 바뀌면 StockLog 한 줄 (트랜잭션) | REQ-INV-01-03, REQ-INV-02-01 | INV-01 |
| DELETE | …/items/:id | hiddenAt = 지금 | REQ-INV-01-04 | MOD-INV-03 |
| GET | …/items/purchase-list | 구매 필요 품목과 사야 할 양 | REQ-INV-03-02\~04 | MOD-INV-02 |

### 손익

| 메서드 | 경로 | 하는 일 | 요구사항 | 화면 |
| --- | --- | --- | --- | --- |
| GET | …/finance/days/:date | `{ date, sales, expenses, summary: { salesTotal, expenseTotal, net } }`. 줄은 만든 순서. 요약 지출은 기타 지출 + 그날 고정비 + 그날 인건비, `expenseParts: { other, fixedCost, labor }` | REQ-SAL-01-01 | FIN-04 |
| POST | …/sales | {saleDate, channelName, amount} | REQ-SAL-01-02 | FIN-04 |
| PATCH | …/sales/:id | {channelName, amount, version} (날짜는 안 바뀜) | REQ-SAL-01-02 | FIN-07 |
| DELETE | …/sales/:id | 매출 줄 삭제 | REQ-SAL-01-04 | MOD-FIN-04 |
| POST | …/expenses | {expenseDate, name, amount} | REQ-SAL-01-03 | FIN-04 |
| PATCH | …/expenses/:id | {name, amount, version} (날짜는 안 바뀜) | REQ-SAL-01-03 | FIN-07 |
| DELETE | …/expenses/:id | 지출 줄 삭제 | REQ-SAL-01-04 | MOD-FIN-04 |
| GET | …/finance/overview | 이번 달(1일~오늘) 매출·지출·순수익, 채널 비율, 매출 대비 고정비·인건비·기타·순수익 비율, 지난달 비교 | REQ-SAL-02-04 | FIN-01 |
| GET | …/finance/months/:month | `{ month, channels, days, weeks, total }` 값 있는 날·주 소계·합계 (오늘 이후 제외). `:month` 는 2000-01~2099-12, 밖이면 400 | REQ-SAL-02-01, 02 | FIN-01, FIN-02 |
| GET | …/finance/months/:month/expenses | 직접 입력 지출 목록(최근부터), `otherTotal`, `fixedCostTotal`, `laborTotal`, `expenseTotal` | REQ-SAL-02-03 | FIN-03 |
| GET | …/finance/months/:month/export | CSV(UTF-8 BOM) 내려받기, 표와 같은 줄. =·+·-·@ 로 시작하는 글자 칸은 앞에 ' | REQ-SAL-02-02 | FIN-02 |
| GET | …/fixed-costs | 끝나지 않은 고정비 목록, 만든 순서 (인건비 줄은 화면 고정 문구) | REQ-SAL-02-09 | FIN-05 |
| POST | …/fixed-costs | {name, amount, cycle, dueDay} (startOn = 오늘) | REQ-SAL-02-06 | FIN-08 |
| PATCH | …/fixed-costs/:id | {name, amount, cycle, dueDay, version}. 오늘 만든 줄이면 그대로 수정, 아니면 옛 줄 endOn = 어제 + 새 줄(startOn 오늘) | REQ-SAL-02-07 | FIN-05 |
| DELETE | …/fixed-costs/:id | endOn = 오늘 | REQ-SAL-02-08 | MOD-FIN-03 |

### 일정

| 메서드 | 경로 | 하는 일 | 요구사항 | 화면 |
| --- | --- | --- | --- | --- |
| GET | …/schedules | 일정마다 오늘 이후 첫 회차, 오늘·이번 주·이후 묶음, 개수 `{ counts, today, thisWeek, later, hasAny }` | REQ-CAL-01-02 | CAL-01 |
| POST | …/schedules | {title, startDate, repeat} | REQ-CAL-01-01 | MOD-CAL-01 |
| PATCH | …/schedules/:id | {title, startDate, repeat, version} (모든 회차에 적용) | REQ-CAL-01-04 | MOD-CAL-02 |
| DELETE | …/schedules/:id | 일정 삭제 (반복이면 전부) | REQ-CAL-01-05 | MOD-CAL-03 |
| PUT | …/schedules/:id/done/:date | 그 회차 완료 | REQ-CAL-01-03 | CAL-01 |
| DELETE | …/schedules/:id/done/:date | 완료 취소 | REQ-CAL-01-03 | CAL-01 |

## 인증 흐름과 공통 규약

로그인은 서버가 OAuth 직접 처리, 브라우저에는 httpOnly 세션 쿠키만 보관. 토큰은 브라우저 저장소에 저장 금지.

1. 로그인 화면에서 버튼을 누르면 `/api/auth/google`(또는 kakao)로 이동.
2. 서버가 state 값 생성 후 구글·카카오 로그인 화면으로 이동.
3. 돌아온 callback에서 state 확인, 코드를 토큰으로 교환 후 사용자 정보로 Owner 조회 또는 생성.
4. 세션 쿠키 설정 후 웹의 `/stores`로 이동. 실패·취소 시 `/login?error=1`(AUTH-04)로 이동.

카카오는 비즈 앱이 아니면 이메일 필수 동의 불가, 계정에 이메일이 없는 경우도 존재([카카오 디벨로퍼스: 앱 설정](https://developers.kakao.com/docs/latest/app-setting/app), [카카오 데브톡](https://devtalk.kakao.com/t/topic/116691)). 그래서 Owner.email은 빈 값 허용, 사람 구분 값은 provider + providerUserId.

| 규칙 | 내용 |
| --- | --- |
| 권한 | 매장 안 요청은 가드가 storeId의 ownerId를 확인. 남의 매장이면 404 |
| 입력 검사 | packages/shared의 같은 규칙을 프론트·서버 공용. 이름 빈 값 금지, 시간은 30분 단위, 금액은 0 이상 정수 |
| 동시 수정 | PATCH는 version을 함께 보내고, 다르면 409 + 현재 값 |
| 오류 형식 | `{ code, message }`. 400 입력 오류(`VALIDATION_FAILED`), 401 로그인 필요(`UNAUTHORIZED`), 404 없음, 409 충돌·시간 겹침 |
| 날짜·시간 | 날짜는 `YYYY-MM-DD` 문자열, 시각은 0시부터의 분. 기준 시간대 Asia/Seoul |
| 금액 | 원 단위 정수(Int). 소수 없음 |
| 포함 안 하는 것 | 주휴·야간수당, 알림, 배달앱 연동 |
