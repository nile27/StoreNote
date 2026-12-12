---
description: 요구사항 ID 또는 기능 이름으로 작업 명세 초안 작성 (docs/specs/)
argument-hint: <REQ ID 또는 기능 이름> (예: REQ-STO-01, 매장 목록·추가)
---

대상: $ARGUMENTS

관리자(메인 세션)로서 작업 명세 초안 작성. 코드 작성 금지.

1. `docs/README.md` 의 우선순위대로 기준 문서 읽기
   - `docs/03-Feature-Spec.md` 에서 대상 요구사항 행 전부
   - `docs/04-Screen-Design.md` 에서 관련 화면 절, `docs/screens/` 의 해당 이미지
   - `docs/05-Tech-Spec.md` 에서 관련 API·데이터 모델·공통 규칙
   - 현재 코드(`apps/`)에서 이미 있는 것
2. `.claude/templates/task-spec.md` 형식으로 `docs/specs/<단계>-<번호>-<kebab-이름>.md` 작성
   - 단계 번호는 `docs/05-Tech-Spec.md` "개발 순서" 기준 (예: 로그인·매장 = 02)
   - 성공 기준은 테스트로 확인 가능한 문장, 화면 문구는 04-Screen-Design.md 그대로
   - 의존성 추가, 스키마 변경, CI 변경이 필요하면 "선행 작업"으로 분리
   - 문서끼리 어긋나거나 근거 없는 부분은 "미확인 사항"에 기재
3. 사용자에게 보고: 명세 요약, 선행 작업(승인 필요 항목), 미확인 사항
4. 사용자 승인 전에는 `/feature` 진행 금지
