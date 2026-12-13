import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    // 모든 e2e 파일이 같은 DB 사용. 병렬 실행 시 전체 개수 비교(session.count 등)가 서로 간섭해 파일 단위로 순서 실행
    fileParallelism: false,
  },
});
