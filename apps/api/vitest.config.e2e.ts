import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    // 모든 e2e 파일이 같은 DB 사용. 병렬 실행 시 전체 개수 비교(session.count 등)가 서로 간섭해 파일 단위로 순서 실행
    fileParallelism: false,
    // 앱 시작에 필요한 설정값. 실제 키가 아닌 테스트용 가짜 값 (구글 호출은 mock)
    env: {
      GOOGLE_CLIENT_ID: 'test-client-id',
      GOOGLE_CLIENT_SECRET: 'test-client-secret',
      GOOGLE_REDIRECT_URI: 'http://localhost:3000/api/auth/google/callback',
      WEB_ORIGIN: 'http://localhost:5173',
    },
  },
});
