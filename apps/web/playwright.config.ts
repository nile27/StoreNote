import { defineConfig, devices } from '@playwright/test';

const isCI = !!process.env.CI;

export default defineConfig({
  testDir: './e2e',
  retries: isCI ? 1 : 0,
  // 모든 spec 이 같은 테스트 사장님 계정·DB 공유 (매장 정리, test-login upsert 가 서로 간섭) → 파일도 순서 실행
  workers: 1,
  // 병렬 워커의 첫 화면 레이아웃(폰트 초기화)이 1~12초 걸리는 경우가 있어 기본 5초보다 늘림
  expect: { timeout: 20000 },
  reporter: isCI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://localhost:5173',
    viewport: { width: 1280, height: 800 },
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } } }],
  webServer: [
    {
      // api: nest start 가 빌드 후 기동
      command: 'pnpm --filter api start',
      url: 'http://localhost:3000/api/health',
      timeout: 120000,
      reuseExistingServer: !isCI,
      env: {
        ...(process.env as Record<string, string>),
        GOOGLE_CLIENT_ID: 'test-client-id',
        GOOGLE_CLIENT_SECRET: 'test-client-secret',
        GOOGLE_REDIRECT_URI: 'http://localhost:3000/api/auth/google/callback',
        WEB_ORIGIN: 'http://localhost:5173',
        PORT: '3000',
        ENABLE_TEST_LOGIN: '1',
      },
    },
    {
      command: 'pnpm --filter web dev',
      url: 'http://localhost:5173',
      reuseExistingServer: !isCI,
    },
  ],
});
