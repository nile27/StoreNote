# 가게노트 데이터 모델 (ERD)

- 정본: `apps/api/prisma/schema.prisma` (코드와 다르면 코드 기준)
- dbml: [08-ERD.dbml](08-ERD.dbml) (dbdiagram.io 에 붙여넣으면 그림)
- 그림: FigJam "가게노트 9. ERD" https://www.figma.com/board/yUtd2Pb60c80k4xicNx5Su

## 테이블 요약

테이블 13개. 매장 삭제 시 매장 아래 데이터 전부 삭제. 직원·품목·고정비는 기록 보존을 위해 삭제 시 날짜 칸만 기록. 그림은 FigJam "가게노트 9. ERD", 코드는 함께 보낸 `schema.prisma` 초안(네트워크 제한으로 `prisma validate` 미실행, 확인 못함).

| 모델 | 담는 것 | 지울 때 | 요구사항 |
| --- | --- | --- | --- |
| Owner | 사장님. provider + providerUserId가 유일 | - | REQ-ACC-01 |
| Session | 로그인 세션. id = 쿠키 sid, 만료 시각 | 로그아웃 = 삭제, 사장님 삭제 시 함께 삭제 | REQ-ACC-01 |
| Store | 매장 이름, 업종 | 아래 데이터까지 실제 삭제 | REQ-STO-01 |
| Staff | 이름, 시급 | endedOn = 삭제한 날 | REQ-SCH-01-01\~03 |
| Shift | 요일, 시작·종료(분), effectiveFrom\~To | 수정 = 기존 줄 닫고 새 줄 | REQ-SCH-01-04\~05 |
| WorkChange | 날짜, ±분, 결근 여부, 메모 | 실제 삭제(결근 취소) | REQ-ATT-01 |
| Item | 품목, 단위, 기준·현재 수량 | hiddenAt = 숨긴 시각 | REQ-INV-01 |
| StockLog | 저장 한 번의 변화량 | - | REQ-INV-02 |
| DailySale | 날짜, 채널 이름, 금액 | 실제 삭제 | REQ-SAL-01 |
| Expense | 날짜, 이름, 금액 | 실제 삭제 | REQ-SAL-01-03 |
| FixedCost | 이름, 금액, 주기, 발생일, 시작일 | endOn = 삭제한 날 | REQ-SAL-02-06\~09 |
| Schedule | 제목, 시작일, 반복 | 실제 삭제(앞으로 전부) | REQ-CAL-01 |
| ScheduleDone | 일정 + 회차 날짜 | 체크 해제 = 삭제 | REQ-CAL-01-03 |

저장하지 않고 계산하는 값 세 가지.

- **인건비**: 그날 적용 중인 Shift 시간 + WorkChange ±분, 결근이면 그날 Shift 전체 제외, × 시급. 주휴·야간수당 없음
- **고정비 지출**: startOn부터 endOn(없으면 조회 끝날)까지 주기에 맞는 날마다 amount
- **월 사용량**: 그 달 StockLog 중 delta가 음수인 것의 합

수정이 있는 테이블에는 `version` 필드. 저장 시 보낸 version이 DB와 다르면 409로 거절(NFR-02). 날짜는 Asia/Seoul 기준 날짜(`@db.Date`)로 저장.
