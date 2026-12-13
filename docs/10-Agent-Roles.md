# 가게노트 에이전트 역할 (Agent Roles)

1인 개발을 AI 에이전트 팀으로 운영하는 구조. 사람은 기획·판단·승인·머지, 코드는 에이전트.

## 0. 구성 한눈에

| 역할 | 누구 | 하는 일 | 못 하는 것 (훅으로 차단) |
|---|---|---|---|
| 사람 (임민규) | 개발자 | 기획, 승인 필요 항목 결정, 커밋·push 허락, PR 머지 | |
| 관리자 | Claude Code 메인 세션 (Opus) | 다음 작업 선택, 명세 작성, 에이전트 지휘, 범위 검사 후 커밋, 최종 검증 | main·dev push, PR 머지, `.env` 읽기 |
| tester | 서브에이전트 (Sonnet) | 명세 → 실패하는 테스트(red), 수정 후 재실행 | 구현 파일 수정, 커밋 |
| implementer | 서브에이전트 (Sonnet) | red → green 구현 | 테스트·의존성·마이그레이션 수정, 커밋 |
| reviewer | 서브에이전트 (Sonnet) | 변경 검토, 코드 설명, 면접 질문 제시 | 모든 파일 쓰기, 커밋 |

## 1. 기능 하나의 흐름 (`/next`)

```
roadmap.md 다음 작업
  → 관리자: 명세 작성 (docs 기준), 승인 필요 항목만 사람에게 질문
  → 기능 브랜치
  → tester: red 테스트          → 관리자: check-scope red → 커밋 (사람 허락)
  → implementer: green 구현      → 관리자: check-scope green → 커밋 (사람 허락)
  → tester: 전체 재실행
  → reviewer: 검토 (수정 필요 시 implementer 로, 최대 2회)
  → 관리자: devlog 작성, roadmap 갱신, PR 초안 (push 는 사람 허락)
  → 사람: CI 확인 후 머지
```

## 2. 왜 역할을 나눴나

- **테스트와 구현 분리:** 같은 에이전트가 둘 다 쓰면 구현에 맞춘 테스트가 나옴. tester 는 명세만 보고 기대값 작성
- **커밋은 관리자만:** 범위 검사(`check-scope.sh`)를 거치지 않은 커밋 방지. red 커밋엔 테스트만, green 커밋엔 구현만
- **reviewer 읽기 전용:** 검토자가 직접 고치면 검토 기록이 사라짐
- **모델 배분:** 판단이 많은 관리자는 Opus, 반복 작업인 작성·검토는 Sonnet

## 3. 강제 장치 (문서가 아닌 실행 단계)

| 장치 | 위치 | 막는 것 |
|---|---|---|
| `guard-bash.sh` | 전체 | `.env` 출력, main·dev 로 push |
| `guard-paths.sh` | tester, implementer | 역할 밖 파일 수정, `.claude/`·`.github/`·`.env` 수정 |
| `guard-agent-bash.sh` | 서브에이전트 | commit, push, merge, rebase, reset, tag |
| `check-scope.sh` | 관리자 커밋 전 | red/green 커밋 범위 위반 |
| `settings.json` deny·ask | 전체 | force push, PR 머지 차단 / 커밋·push 허락 요청 |
| GitHub 규칙 | 원격 | main·dev 직접 push, CI 실패 머지 |

## 4. 자율과 승인의 경계

| 관리자가 스스로 결정 (decisions.md 기록) | 사람 승인 필요 |
|---|---|
| 파일·함수 구조, 내부 구현 방식 | 의존성 추가 |
| 테스트 방법 | 스키마 변경 |
| 문서끼리 사소한 불일치 (최신 기준) | CI·훅 변경 |
| | 요구사항 범위·화면 문구·정책 변경 |
| | 되돌리기 어려운 결정 |
