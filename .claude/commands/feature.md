---
description: 승인된 작업 명세 하나를 tester → implementer → reviewer 순서로 개발
argument-hint: <명세 파일> (예: docs/specs/02-1-google-login.md)
---

명세: $ARGUMENTS

관리자(메인 세션)로서 CLAUDE.md "작업 방식"의 흐름대로 진행. 코드는 직접 쓰지 않고 서브에이전트에게 위임.

0. 준비
   - 명세 전체와 `docs/README.md` 읽기. 빈칸·모순이 있으면 시작 전에 질문
   - 명세의 "선행 작업"이 남아 있으면 먼저 처리: 의존성·스키마·CI 변경은 내용 제시 후 사용자 승인, 승인 후 관리자가 직접 적용
   - 단계 브랜치가 없으면 `git fetch` 후 `git switch -c feat/<단계번호>-<단계 이름> origin/dev` (dev 에서 분기), 있으면 그 브랜치 사용. 기준 커밋 기록
1. tester (모드 1): 명세 전달 → red 테스트 작성. 실패 이유가 명세 위반인지 확인
   - `.claude/hooks/check-scope.sh red` 통과 → 커밋 메시지 제시, 사용자 허락 후 커밋
2. implementer: 명세 + red 테스트 전달 → green
   - `pnpm lint && pnpm build && pnpm test` 직접 실행해 확인
   - `.claude/hooks/check-scope.sh green` 통과 → 커밋 메시지 제시, 사용자 허락 후 커밋
3. tester (모드 2): 전체 테스트 재실행, 전후 결과 보고
4. reviewer: 명세 + 기준 커밋 전달 → 검토. "수정 필요"면 2번으로
5. 화면 변경이 있으면 `pnpm dev:api`, `pnpm dev:web` 실행 후 확인 방법 안내 (브라우저 확인은 사용자)
6. 마무리 보고 (개조식)
   - 성공 기준별 결과, 커밋 목록, reviewer 의 "개발자가 답해볼 질문"
   - 단계의 마지막 작업이면 단계 PR 제목·본문 초안 (docs/11-Conventions.md). push 와 PR 생성은 사용자 허락 후

각 단계 끝마다 한 줄로 진행 상황 보고. 오류나 판단이 필요한 곳에서는 멈추고 질문.
