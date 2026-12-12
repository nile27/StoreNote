#!/usr/bin/env bash
# PreToolUse(Bash) 가드. 프로젝트 규칙을 문서가 아닌 실행 단계에서 강제.
#  - .env 파일 내용 출력 금지 (.env.example 은 허용)
#  - main·dev 브랜치 직접 push 금지 (GitHub 브랜치 보호와 이중 방어)
cmd=$(jq -r '.tool_input.command // empty')

deny() {
  jq -n --arg r "$1" '{hookSpecificOutput:{hookEventName:"PreToolUse",permissionDecision:"deny",permissionDecisionReason:$r}}'
  exit 0
}

if grep -qE '(^|[;&|[:space:]])(cat|less|more|head|tail|bat|grep|rg|sed|awk|nl|strings|xxd|od|cp|base64)[[:space:]][^;&|]*\.env(\.[A-Za-z]+)*([[:space:]]|$)' <<<"$cmd" \
  && ! grep -qE '\.env\.example' <<<"$cmd"; then
  deny ".env 파일 값은 읽기·출력 금지. 변수 이름이 필요하면 사용자에게 질문."
fi

# git push ... main|dev (origin main, HEAD:dev, refs/heads/main 포함)
if grep -qE '(^|[;&|[:space:]])git([[:space:]]+-[Cc][[:space:]]+[^[:space:]]+)*[[:space:]]+push([[:space:]]|$)' <<<"$cmd" \
  && grep -qE '([[:space:]:/]|^)(main|dev)([[:space:];&|]|$)' <<<"$cmd"; then
  deny "main·dev 직접 push 금지. 기능 브랜치에 push 후 dev 대상 PR 생성."
fi

exit 0
