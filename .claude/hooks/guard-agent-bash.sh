#!/usr/bin/env bash
# PreToolUse(Bash) 가드. 서브에이전트(tester, implementer, reviewer) frontmatter 의 hooks 에서 호출.
# 커밋·푸시는 관리자 전용. 범위 검사(check-scope.sh)를 거치지 않은 커밋 차단.
cmd=$(jq -r '.tool_input.command // empty')

deny() {
  jq -n --arg r "$1" '{hookSpecificOutput:{hookEventName:"PreToolUse",permissionDecision:"deny",permissionDecisionReason:$r}}'
  exit 0
}

# 따옴표 인자를 토큰 하나(Q)로 치환해 `git -C "my dir" commit` 같은 공백 포함 인자 처리.
s=$(sed -E "s/\"[^\"]*\"/Q/g; s/'[^']*'/Q/g" <<<"$cmd")

# git [전역 옵션...] <commit|push|merge|rebase|reset|tag>. 앞뒤 경계에 ; & | ( ) ` / 따옴표 포함 (`git commit;`, `/usr/bin/git commit`).
# 원문·치환본 모두 검사. 원문 검사는 `bash -c "git commit"` 처럼 따옴표 안의 명령 대응.
re='(^|[;&|(`[:space:]/"'"'"'])git([[:space:]]+(-[Cc][[:space:]]+[^[:space:];&|)]+|--?[A-Za-z-]+(=[^[:space:];&|)]+)?))*[[:space:]]+(commit|push|merge|rebase|reset|tag)([[:space:];&|)`"'"'"']|$)'
if grep -qE "$re" <<<"$cmd" || grep -qE "$re" <<<"$s"; then
  deny "서브에이전트는 커밋·푸시 등 git 기록 변경 금지. 변경은 작업 트리에 두고 관리자에게 보고."
fi
exit 0
