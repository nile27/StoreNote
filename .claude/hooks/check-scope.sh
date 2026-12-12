#!/usr/bin/env bash
# 커밋 전 범위 검사. 관리자가 커밋 직전에 실행.
# 사용법: .claude/hooks/check-scope.sh <red|green>
#   red   : 스테이징 파일 전부 테스트 경로 (재현 테스트 커밋, 승인된 테스트 설정 커밋)
#   green : 테스트 경로, 보호 경로(.claude/ .github/ .env*), package.json·lock 없음 (수정 커밋)
# guard-paths.sh 가 막지 못하는 Bash 쓰기까지 여기서 검출.
set -uo pipefail
root=$(git rev-parse --show-toplevel)
source "$root/.claude/hooks/test-paths.sh"

mode="${1:-}"
if [[ "$mode" != red && "$mode" != green ]]; then
  echo "사용법: check-scope.sh <red|green>" >&2
  exit 2
fi

# -z: 한글·공백 경로를 따옴표 이스케이프 없이 그대로 수신
files=()
while IFS= read -r -d '' f; do files+=("$f"); done < <(git diff --cached --name-only -z)
if [ ${#files[@]} -eq 0 ]; then
  echo "스테이징된 파일 없음." >&2
  exit 1
fi

bad=0
for f in "${files[@]}"; do
  name=$(basename "$f")
  if is_test_path "$f"; then
    [ "$mode" = green ] && { echo "green 커밋에 테스트 파일 포함: $f"; bad=1; }
    continue
  fi
  if [ "$mode" = red ]; then
    echo "red 커밋에 테스트 밖 파일 포함: $f"; bad=1; continue
  fi
  case "$f" in
    .claude/*|.github/*) echo "green 커밋에 보호 경로 포함 (관리자 별도 커밋 대상): $f"; bad=1; continue ;;
  esac
  if [[ "$name" == .env || "$name" == .env.* ]]; then
    echo "green 커밋에 .env 파일 포함: $f"; bad=1; continue
  fi
  case "$name" in
    package.json|pnpm-lock.yaml|pnpm-workspace.yaml) echo "green 커밋에 의존성 파일 포함 (사용자 승인 후 별도 커밋): $f"; bad=1 ;;
  esac
done

[ $bad -eq 0 ] && echo "범위 검사 통과 ($mode): ${#files[@]}개 파일"
exit $bad
