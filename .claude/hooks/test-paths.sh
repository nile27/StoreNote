#!/usr/bin/env bash
# 테스트 경로 정의. guard-paths.sh, check-scope.sh 공용.
# 테스트 위치 변경 시 이 파일 한 곳만 수정.
is_test_path() {
  case "$1" in
    apps/api/src/*.spec.ts|apps/api/test/*) return 0 ;;
    apps/web/src/*.test.ts|apps/web/src/*.test.tsx) return 0 ;;
    packages/shared/src/*.test.ts) return 0 ;;
    apps/web/e2e/*|apps/web/playwright.config.ts) return 0 ;;
    apps/api/vitest.config.ts|apps/api/vitest.config.e2e.ts) return 0 ;;
    *) return 1 ;;
  esac
}
