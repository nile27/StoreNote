#!/usr/bin/env bash
# PreToolUse(Edit|Write|NotebookEdit) 경로 가드. 서브에이전트 frontmatter 의 hooks 에서 호출.
# 사용법: guard-paths.sh <tester|implementer>
#   tester      : 테스트 경로만 수정 가능
#   implementer : 테스트 경로, package.json, pnpm-lock.yaml, pnpm-workspace.yaml, prisma/migrations 수정 불가
#   공통        : .claude/, .github/, .env* 수정 불가 (가드·CI 를 스스로 풀지 못하게)
# 저장소 루트는 CLAUDE_PROJECT_DIR 대신 대상 파일 위치에서 git 으로 계산 (worktree 대응).
# 한계: Bash 로 파일을 쓰는 경우(sed -i, echo >)는 차단 불가. 커밋 전 check-scope.sh 로 재확인.
source "$(dirname "$0")/test-paths.sh"

role="$1"
path=$(jq -r '.tool_input.file_path // .tool_input.notebook_path // empty')
[ -z "$path" ] && exit 0

deny() {
  jq -n --arg r "$1" '{hookSpecificOutput:{hookEventName:"PreToolUse",permissionDecision:"deny",permissionDecisionReason:$r}}'
  exit 0
}

case "$path" in
  *..*) deny "경로에 .. 사용 금지: $path" ;;
esac

# 새 파일은 아직 없으므로, 존재하는 가장 가까운 상위 폴더에서 저장소 루트 탐색
dir=$(dirname "$path")
while [ ! -d "$dir" ] && [ "$dir" != "/" ] && [ "$dir" != "." ]; do dir=$(dirname "$dir"); done
root=$(git -C "$dir" rev-parse --show-toplevel 2>/dev/null) || deny "저장소 밖 파일 수정 금지: $path"

# 심볼릭 링크(/tmp → /private/tmp 등)를 풀어 같은 기준으로 비교
real_dir=$(cd "$dir" && pwd -P)
rest="${path#"$dir"}"
abs="$real_dir$rest"
root=$(cd "$root" && pwd -P)
rel="${abs#"$root"/}"
[ "$rel" = "$abs" ] && deny "저장소 밖 파일 수정 금지: $path"

name=$(basename "$rel")
if [[ "$name" == .env || "$name" == .env.* ]] && [[ "$name" != .env.example ]]; then
  deny ".env 파일 수정 금지."
fi
case "$rel" in
  .claude/*|.github/*) deny "에이전트 설정·훅·CI 는 관리자 전용: $rel. 필요하면 보고." ;;
esac

case "$role" in
  tester)
    is_test_path "$rel" || deny "tester 는 테스트 경로만 수정: $rel. 구현 쪽 문제는 보고서에 기재."
    ;;
  implementer)
    is_test_path "$rel" && deny "implementer 는 테스트 수정 금지: $rel. 테스트가 틀렸다고 판단되면 관리자에게 보고."
    case "$name" in
      package.json|pnpm-lock.yaml|pnpm-workspace.yaml) deny "의존성·스크립트 변경은 관리자 승인 필요: $rel. 필요한 이유를 보고." ;;
    esac
    case "$rel" in
      apps/api/prisma/migrations/*) deny "마이그레이션은 관리자가 prisma migrate 로 생성: $rel. 스키마 변경안만 보고." ;;
    esac
    ;;
  *)
    deny "알 수 없는 역할: $role"
    ;;
esac
exit 0
